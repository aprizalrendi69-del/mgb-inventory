
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOutletActor } from "@/lib/outlet-access";

export async function GET(req: NextRequest) {
  try {
    const actor = await getOutletActor();

    if (!actor?.active) {
      return NextResponse.json(
        {
          success: false,
          message: "Sesi tidak valid. Silakan login kembali.",
        },
        { status: 401 }
      );
    }

    // =====================================================
    // PERIOD GRAFIK
    // =====================================================

    const { searchParams } = new URL(req.url);
    const periodParam = searchParams.get("period");

    const period =
      periodParam === "30" || periodParam === "90"
        ? Number(periodParam)
        : 7;

    // =====================================================
    // 1. MASTER DATA
    // =====================================================

    const [
      totalBarang,
      totalSupplier,
      totalCustomer,
      totalPurchase,
      totalDelivery,
    ] = await Promise.all([
      prisma.barang.count({
        where: { active: true },
      }),
      prisma.supplier.count(),
      prisma.customer.count(),
      prisma.purchase.count(),
      prisma.delivery.count(),
    ]);

    // =====================================================
    // 2. NILAI PERSEDIAAN PUSAT
    // =====================================================

    const inventories = await prisma.inventory.findMany({
      select: {
        barangId: true,
        stock: true,
      },
    });

    // Samakan sumber harga dengan halaman Stock Pusat:
    // MasterHarga terbaru berdasarkan receiveDate (fallback createdAt).
    // Inventory.averageCost tidak dipakai untuk nilai dashboard karena
    // halaman Stock Pusat menilai persediaan memakai harga transaksi terbaru.
    const centralBarangIds = Array.from(
      new Set(inventories.map((item) => item.barangId))
    );

    const masterHargaRows =
      centralBarangIds.length > 0
        ? await prisma.masterHarga.findMany({
            where: {
              barangId: { in: centralBarangIds },
            },
            select: {
              id: true,
              barangId: true,
              hargaBaru: true,
              receiveDate: true,
              createdAt: true,
            },
          })
        : [];

    const latestCentralPriceMap = new Map<number, number>();
    masterHargaRows.sort((a, b) => {
      const dateA = new Date(
        a.receiveDate ?? a.createdAt ?? 0
      ).getTime();
      const dateB = new Date(
        b.receiveDate ?? b.createdAt ?? 0
      ).getTime();

      if (dateB !== dateA) return dateB - dateA;
      return Number(b.id) - Number(a.id);
    });

    for (const row of masterHargaRows) {
      if (latestCentralPriceMap.has(row.barangId)) continue;
      const price = Number(row.hargaBaru ?? 0);
      latestCentralPriceMap.set(
        row.barangId,
        Number.isFinite(price) && price > 0 ? price : 0
      );
    }

    const nilaiPersediaanPusat = inventories.reduce(
      (total, item) => {
        const stock = Number(item.stock || 0);
        const price = latestCentralPriceMap.get(item.barangId) ?? 0;
        return total + stock * price;
      },
      0
    );

    // =====================================================
    // 2B. AMBIL SELURUH STOK OUTLET
    // =====================================================

    const outletStocks = await prisma.outletStock.findMany({
      select: {
        outletId: true,
        barangId: true,
        stock: true,

        outlet: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },

        barang: {
          select: {
            unit: true,
          },
        },
      },
    });

    // =====================================================
    // 2C. AMBIL HARGA PENERIMAAN OUTLET TERAKHIR
    //
    // ATURAN HARUS SAMA DENGAN API STOCK:
    //
    // 1. Qty penerimaan harus > 0.
    // 2. Purchase tidak boleh CANCELLED.
    // 3. Outlet harus sesuai.
    // 4. Harga terbaru berdasarkan OutletPurchase.purchaseDate,
    //    sama dengan tanggal transaksi pada laporan Barang Masuk.
    // 5. Jika tanggal sama, gunakan ID item terbaru.
    // =====================================================

    const outletIds = Array.from(
      new Set(
        outletStocks
          .map((item) => item.outletId)
          .filter((id): id is number => id !== null && id !== undefined)
      )
    );

    const barangIds = Array.from(
      new Set(
        outletStocks
          .map((item) => item.barangId)
          .filter((id): id is number => id !== null && id !== undefined)
      )
    );

    type OutletPriceRecord = {
      outletId: number;
      barangId: number;
      price: number;
    };

    const latestOutletPriceMap = new Map<string, OutletPriceRecord>();

    if (outletIds.length > 0 && barangIds.length > 0) {
      const receiptItems = await prisma.outletReceiptItem.findMany({
        where: {
          outletId: undefined,
          barangId: {
            in: barangIds,
          },
          qty: {
            gt: 0,
          },
          receipt: {
            outletId: {
              in: outletIds,
            },
            purchase: {
              status: {
                not: "CANCELLED",
              },
            },
          },
        },

        select: {
          id: true,
          barangId: true,
          price: true,

          receipt: {
            select: {
              outletId: true,
            },
          },
        },

        orderBy: [
          {
            receipt: {
              purchase: {
                purchaseDate: "desc",
              },
            },
          },
          {
            id: "desc",
          },
        ],
      });

      for (const item of receiptItems) {
        const outletId = item.receipt?.outletId;
        const barangId = item.barangId;

        if (
          outletId === null ||
          outletId === undefined ||
          barangId === null ||
          barangId === undefined
        ) {
          continue;
        }

        const key = `${outletId}:${barangId}`;

        // Karena data sudah diurutkan terbaru,
        // data pertama adalah harga terakhir yang valid.
        if (!latestOutletPriceMap.has(key)) {
          latestOutletPriceMap.set(key, {
            outletId,
            barangId,
            price: Number(item.price || 0),
          });
        }
      }
    }

    // =====================================================
    // 2D. FALLBACK HARGA OUTLET
    //
    // Jika belum memiliki penerimaan valid,
    // gunakan OutletBarang.harga.
    //
    // Jangan gunakan averageCost sebagai pengganti
    // karena halaman Stock menggunakan harga OutletBarang.
    // =====================================================

    const outletBarangPriceMap = new Map<string, number>();

    if (outletIds.length > 0 && barangIds.length > 0) {
      const outletBarangPrices = await prisma.outletBarang.findMany({
        where: {
          outletId: {
            in: outletIds,
          },
          barangId: {
            in: barangIds,
          },
        },

        select: {
          outletId: true,
          barangId: true,
          harga: true,
        },
      });

      for (const item of outletBarangPrices) {
        const key = `${item.outletId}:${item.barangId}`;

        outletBarangPriceMap.set(
          key,
          Number(item.harga || 0)
        );
      }
    }

    // =====================================================
    // 2E. BREAKDOWN NILAI PERSEDIAAN PER OUTLET
    // =====================================================

    type OutletInventoryBreakdown = {
      outletId: number;
      outletCode: string;
      outletName: string;
      value: number;
      stockItemCount: number;
      stockedItemCount: number;
      zeroStockItemCount: number;
      totalStockQty: number;
      stockByUnit: Record<string, number>;
    };

    const outletInventoryMap =
      new Map<number, OutletInventoryBreakdown>();

    for (const item of outletStocks) {
      const stock = Number(item.stock || 0);

      if (!item.outlet) {
        continue;
      }

      const outletId = item.outlet.id;
      const barangId = item.barangId;
      const key = `${outletId}:${barangId}`;

      // Prioritas harga:
      // 1. Harga penerimaan terakhir yang valid.
      // 2. OutletBarang.harga.
      const latestReceiptPrice =
        latestOutletPriceMap.get(key)?.price;

      const fallbackPrice =
        outletBarangPriceMap.get(key);

      const price =
        latestReceiptPrice !== undefined
          ? latestReceiptPrice
          : Number(fallbackPrice || 0);

      const value = stock * price;

      const unit = item.barang?.unit || "Unit";

      const existing = outletInventoryMap.get(outletId);

      if (existing) {
        existing.value += value;
        existing.stockItemCount += 1;
        existing.totalStockQty += stock;

        existing.stockByUnit[unit] =
          (existing.stockByUnit[unit] || 0) + stock;

        if (stock > 0) {
          existing.stockedItemCount += 1;
        } else {
          existing.zeroStockItemCount += 1;
        }
      } else {
        outletInventoryMap.set(outletId, {
          outletId,

          outletCode:
            item.outlet.code || `OUTLET-${outletId}`,

          outletName:
            item.outlet.name || `Outlet ${outletId}`,

          value,
          stockItemCount: 1,
          stockedItemCount: stock > 0 ? 1 : 0,
          zeroStockItemCount: stock > 0 ? 0 : 1,
          totalStockQty: stock,
          stockByUnit: {
            [unit]: stock,
          },
        });
      }
    }

    const nilaiPersediaanOutletBreakdown =
      Array.from(outletInventoryMap.values())
        .map((outlet) => ({
          ...outlet,
          stockByUnit: Object.entries(outlet.stockByUnit).map(
            ([unit, qty]) => ({
              unit,
              qty,
            })
          ),
        }))
        .sort((a, b) =>
          a.outletName.localeCompare(b.outletName, "id")
        );

    const nilaiPersediaanOutlet =
      nilaiPersediaanOutletBreakdown.reduce(
        (total, outlet) => total + outlet.value,
        0
      );

    // =====================================================
    // 2F. TOTAL SELURUH PERSEDIAAN
    // =====================================================

    const nilaiPersediaanTotal =
      nilaiPersediaanPusat + nilaiPersediaanOutlet;

    // =====================================================
    // 3. STOCK ALERT
    // =====================================================

    const stockData = await prisma.barang.findMany({
      where: {
        active: true,
        minimumStock: {
          gt: 0,
        },
      },

      select: {
        id: true,
        code: true,
        name: true,
        stock: true,
        minimumStock: true,
        unit: true,
      },

      orderBy: {
        stock: "asc",
      },

      take: 100,
    });

    const stockAlerts = stockData
      .map((item) => {
        const stock = Number(item.stock || 0);
        const minimumStock = Number(item.minimumStock || 0);

        const percentage =
          minimumStock > 0
            ? (stock / minimumStock) * 100
            : 100;

        let status: "OUT_OF_STOCK" | "CRITICAL" | "LOW";
        let priority = 3;

        if (stock <= 0) {
          status = "OUT_OF_STOCK";
          priority = 1;
        } else if (stock <= minimumStock * 0.5) {
          status = "CRITICAL";
          priority = 2;
        } else {
          status = "LOW";
          priority = 3;
        }

        return {
          id: item.id,
          code: item.code,
          name: item.name,
          stock,
          minimumStock,
          unit: item.unit,

          percentage: Math.min(
            Math.max(percentage, 0),
            100
          ),

          shortage: Math.max(minimumStock - stock, 0),
          status,
          priority,
        };
      })
      .filter((item) => item.stock <= item.minimumStock)
      .sort((a, b) => {
        if (a.priority !== b.priority) {
          return a.priority - b.priority;
        }

        return a.stock - b.stock;
      })
      .slice(0, 20);

    // =====================================================
    // 4. PURCHASE PENDING
    // =====================================================

    const purchasePending = await prisma.purchase.findMany({
      where: {
        status: {
          in: ["DRAFT", "APPROVED"],
        },
      },

      include: {
        supplier: true,
      },

      orderBy: {
        createdAt: "desc",
      },

      take: 10,
    });

    // =====================================================
    // 5. DELIVERY PENDING
    // =====================================================

    const deliveryPending = await prisma.delivery.findMany({
      where: {
        status: {
          in: ["DRAFT", "RELEASED"],
        },
      },

      include: {
        customer: true,
      },

      orderBy: {
        createdAt: "desc",
      },

      take: 10,
    });

    // =====================================================
    // 6. BARANG EXPIRED
    // =====================================================

    const batchStocks = await prisma.batchStock.findMany({
      where: {
        qty: {
          gt: 0,
        },
      },

      include: {
        barang: {
          select: {
            id: true,
            code: true,
            name: true,
            unit: true,
            expiredWarning: true,
            hasExpired: true,
          },
        },
      },

      orderBy: {
        expiredDate: "asc",
      },

      take: 100,
    });

    const now = new Date();

    const expiredItems = batchStocks
      .map((item) => {
        const expiredDate = new Date(item.expiredDate);

        const diffMs = expiredDate.getTime() - now.getTime();

        const sisaHari = Math.ceil(
          diffMs / (1000 * 60 * 60 * 24)
        );

        const warningDays = Number(
          item.barang.expiredWarning || 30
        );

        let status: "EXPIRED" | "WARNING" | "SAFE";

        if (sisaHari < 0) {
          status = "EXPIRED";
        } else if (sisaHari <= warningDays) {
          status = "WARNING";
        } else {
          status = "SAFE";
        }

        return {
          id: item.id,
          barangId: item.barang.id,
          code: item.barang.code,
          name: item.barang.name,
          unit: item.barang.unit,
          batch: item.batchNumber,
          qty: Number(item.qty || 0),
          expired: item.expiredDate,
          sisaHari,
          status,
          expiredWarning: warningDays,
        };
      })
      .filter(
        (item) =>
          item.status === "EXPIRED" ||
          item.status === "WARNING"
      )
      .sort((a, b) => a.sisaHari - b.sisaHari)
      .slice(0, 10);

    // =====================================================
    // 7. AKTIVITAS TERBARU
    // =====================================================

    const purchases = await prisma.purchase.findMany({
      select: {
        id: true,
        number: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },

      orderBy: {
        createdAt: "desc",
      },

      take: 10,
    });

    const deliveries = await prisma.delivery.findMany({
      select: {
        id: true,
        number: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },

      orderBy: {
        createdAt: "desc",
      },

      take: 10,
    });

    const activities = [
      ...purchases.map((item) => ({
        id: `purchase-${item.id}`,
        type: "purchase",
        title: item.number || `PO #${item.id}`,
        description: `Purchase Order • ${item.status}`,
        createdAt: item.updatedAt || item.createdAt,
      })),

      ...deliveries.map((item) => ({
        id: `delivery-${item.id}`,
        type: "delivery",
        title: item.number || `Delivery #${item.id}`,
        description: `Delivery Order • ${item.status}`,
        createdAt: item.updatedAt || item.createdAt,
      })),
    ]
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() -
          new Date(a.createdAt).getTime()
      )
      .slice(0, 10);

    // =====================================================
    // 8. PERIODE GRAFIK
    // =====================================================

    const startDate = new Date();

    startDate.setHours(0, 0, 0, 0);
    startDate.setDate(startDate.getDate() - (period - 1));

    // =====================================================
    // 8A. STOCK CARD
    // =====================================================

    const stockCards = await prisma.stockCard.findMany({
      where: {
        trxDate: {
          gte: startDate,
        },
      },

      select: {
        trxDate: true,
        qtyIn: true,
        qtyOut: true,
      },

      orderBy: {
        trxDate: "asc",
      },
    });

    // =====================================================
    // 8B. WASTE PUSAT
    // =====================================================

    const wastePusatData = await prisma.stockWaste.findMany({
      where: {
        trxDate: {
          gte: startDate,
        },
        status: "APPROVED",
      },

      select: {
        trxDate: true,
        wasteQty: true,
        unitCost: true,
        totalCost: true,
      },

      orderBy: {
        trxDate: "asc",
      },
    });

    // =====================================================
    // TOTAL WASTE PUSAT PERIODE
    // =====================================================

    const getWasteValue = (item: {
      totalCost: unknown;
      wasteQty: unknown;
      unitCost: unknown;
    }) => {
      const storedTotalCost = Number(item.totalCost || 0);

      const calculatedTotalCost =
        Number(item.wasteQty || 0) *
        Number(item.unitCost || 0);

      return storedTotalCost !== 0
        ? storedTotalCost
        : calculatedTotalCost;
    };

    const wastePusat = wastePusatData.reduce(
      (total, item) => total + getWasteValue(item),
      0
    );

    // =====================================================
    // 8C. CHART MAP
    // =====================================================

    const chartMap = new Map<
      string,
      {
        masuk: number;
        keluar: number;
        waste: number;
        wastePusat: number;
        date: Date;
      }
    >();

    for (let i = 0; i < period; i++) {
      const date = new Date(startDate);

      date.setDate(startDate.getDate() + i);

      const key =
        `${date.getFullYear()}-${String(
          date.getMonth() + 1
        ).padStart(2, "0")}-${String(
          date.getDate()
        ).padStart(2, "0")}`;

      chartMap.set(key, {
        masuk: 0,
        keluar: 0,
        waste: 0,
        wastePusat: 0,
        date,
      });
    }

    // =====================================================
    // 8D. MASUKKAN DATA STOCK CARD
    // =====================================================

    for (const card of stockCards) {
      const date = new Date(card.trxDate);

      if (Number.isNaN(date.getTime())) {
        continue;
      }

      const key =
        `${date.getFullYear()}-${String(
          date.getMonth() + 1
        ).padStart(2, "0")}-${String(
          date.getDate()
        ).padStart(2, "0")}`;

      const current = chartMap.get(key);

      if (!current) {
        continue;
      }

      current.masuk += Number(card.qtyIn || 0);
      current.keluar += Number(card.qtyOut || 0);
    }

    // =====================================================
    // 8E. MASUKKAN DATA WASTE PUSAT KE CHART
    // =====================================================

    for (const wasteItem of wastePusatData) {
      const date = new Date(wasteItem.trxDate);

      if (Number.isNaN(date.getTime())) {
        continue;
      }

      const key =
        `${date.getFullYear()}-${String(
          date.getMonth() + 1
        ).padStart(2, "0")}-${String(
          date.getDate()
        ).padStart(2, "0")}`;

      const current = chartMap.get(key);

      if (!current) {
        continue;
      }

      const wasteValue = getWasteValue(wasteItem);

      current.wastePusat += wasteValue;
      current.waste += wasteValue;
    }

    // =====================================================
    // 8F. FORMAT CHART
    // =====================================================

    const chart = Array.from(chartMap.entries()).map(
      ([dateKey, value]) => ({
        id: dateKey,
        date: dateKey,

        label: value.date.toLocaleDateString("id-ID", {
          day: "2-digit",
          month: period <= 7 ? "short" : undefined,
        }),

        masuk: value.masuk,
        keluar: value.keluar,
        waste: value.waste,
        wastePusat: value.wastePusat,
      })
    );

    // =====================================================
    // 9. USER ONLINE
    // =====================================================

    const onlineThreshold = new Date(
      Date.now() - 2 * 60 * 1000
    );

    const onlineUsers = await prisma.user.findMany({
      where: {
        active: true,
        lastSeen: {
          gte: onlineThreshold,
        },
      },

      select: {
        id: true,
        username: true,
        fullname: true,
        role: true,
        lastSeen: true,

        outlet: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },
      },

      orderBy: {
        lastSeen: "desc",
      },
    });

    // =====================================================
    // FORMAT USER ONLINE
    // =====================================================

    const formattedOnlineUsers = onlineUsers.map((user) => ({
      id: user.id,
      username: user.username,
      fullname: user.fullname || user.username,
      role: user.role,

      outlet: user.outlet
        ? {
            id: user.outlet.id,
            code: user.outlet.code,
            name: user.outlet.name,
          }
        : null,

      lastSeen: user.lastSeen,
      status: "ONLINE" as const,
    }));

    // =====================================================
    // 10. RESPONSE
    // =====================================================

    return NextResponse.json({
      success: true,

      data: {
        stats: {
          totalBarang,
          totalSupplier,
          totalCustomer,
          totalPurchase,
          totalDelivery,

          // BACKWARD COMPATIBILITY
          nilaiPersediaan: nilaiPersediaanPusat,

          // INVENTORY PUSAT
          nilaiPersediaanPusat,

          // INVENTORY SELURUH OUTLET
          nilaiPersediaanOutlet,

          // BREAKDOWN INVENTORY PER OUTLET
          nilaiPersediaanOutletBreakdown,

          // INVENTORY PUSAT + SELURUH OUTLET
          nilaiPersediaanTotal,

          stockAlertCount: stockAlerts.length,

          stockOutCount: stockAlerts.filter(
            (item) => item.status === "OUT_OF_STOCK"
          ).length,

          stockCriticalCount: stockAlerts.filter(
            (item) => item.status === "CRITICAL"
          ).length,

          stockLowCount: stockAlerts.filter(
            (item) => item.status === "LOW"
          ).length,

          purchaseTrend: 0,
          deliveryTrend: 0,
          stockTrend: 0,

          // WASTE PUSAT
          wastePusat,
          waste: wastePusat,

          // USER ONLINE
          onlineUserCount: formattedOnlineUsers.length,
        },

        onlineUsers: formattedOnlineUsers,
        stockAlerts,
        expiredItems,
        activities,
        purchasePending,
        deliveryPending,
        chart,
      },
    });
  } catch (error) {
    console.error("DASHBOARD ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Gagal mengambil dashboard",
        error:
          error instanceof Error
            ? error.message
            : "Unknown error",
      },
      {
        status: 500,
      }
    );
  }
}
