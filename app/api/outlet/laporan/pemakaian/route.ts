
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type UserSession = {
  id: number;
  fullname: string | null;
  role: string;
  active: boolean;
  outletId: number | null;
};

type BarangUnit = {
  unit: string;
  baseUnit: string | null;
  conversionRate: number;
};

const allowedRoles = ["ADMIN", "MANAGER", "OUTLET_ADMIN", "STAFF_OUTLET"];

function fail(message: string, status = 400) {
  return NextResponse.json(
    { success: false, message },
    { status }
  );
}

function toBaseQty(
  qty: number,
  barang: BarangUnit
): number {
  const quantity = Number(qty || 0);
  const rate = Number(barang.conversionRate || 1);

  if (!Number.isFinite(quantity)) return 0;

  if (
    barang.baseUnit &&
    barang.baseUnit.trim() &&
    barang.baseUnit !== barang.unit &&
    Number.isFinite(rate) &&
    rate > 0
  ) {
    return quantity * rate;
  }

  return quantity;
}

function dateRange(year: number, month: number) {
  const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

  return {
    start: new Date(
      Date.UTC(year, month - 1, 1) - WIB_OFFSET_MS
    ),
    end: new Date(
      Date.UTC(year, month, 1) - WIB_OFFSET_MS
    ),
  };
}

function getJakartaYearMonth(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "numeric",
  }).formatToParts(date);

  return {
    year: Number(
      parts.find((part) => part.type === "year")?.value
    ),
    month: Number(
      parts.find((part) => part.type === "month")?.value
    ),
  };
}

function addQty(
  map: Map<number, number>,
  barangId: number,
  qty: number
) {
  const value = Number(qty || 0);

  if (!Number.isFinite(value)) return;

  map.set(
    barangId,
    (map.get(barangId) ?? 0) + value
  );
}

async function getCurrentUser(): Promise<UserSession | null> {
  const cookieStore = await cookies();

  const session =
    cookieStore.get("erp-session") ??
    cookieStore.get("session");

  if (!session?.value) return null;

  try {
    const byToken = await prisma.user.findFirst({
      where: {
        sessions: {
          some: {
            token: session.value,
            expiresAt: { gt: new Date() },
          },
        },
      },
      select: {
        id: true,
        fullname: true,
        role: true,
        active: true,
        outletId: true,
      },
    });

    if (byToken?.active) {
      return byToken as UserSession;
    }
  } catch (error) {
    console.error(
      "GET OUTLET PEMAKAIAN SESSION TOKEN ERROR:",
      error
    );
  }

  try {
    const data = JSON.parse(session.value);

    const userId = Number(
      data?.user?.id ??
        data?.data?.user?.id ??
        data?.data?.id ??
        data?.id
    );

    if (
      !Number.isInteger(userId) ||
      userId <= 0
    ) {
      return null;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullname: true,
        role: true,
        active: true,
        outletId: true,
      },
    });

    return user?.active
      ? (user as UserSession)
      : null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  try {
    // =====================================================
    // 1. AUTHENTICATION & ROLE
    // =====================================================

    const user = await getCurrentUser();

    if (!user) {
      return fail("Tidak login.", 401);
    }

    const role = String(user.role).toUpperCase();

    if (!allowedRoles.includes(role)) {
      return fail(
        "Akses laporan pemakaian bahan ditolak.",
        403
      );
    }

    if (
      ["OUTLET_ADMIN", "STAFF_OUTLET"].includes(role) &&
      !user.outletId
    ) {
      return fail(
        "Akun belum terhubung ke outlet.",
        400
      );
    }

    // =====================================================
    // 2. VALIDASI PERIODE
    // =====================================================

    const params = req.nextUrl.searchParams;
    const jakartaNow = getJakartaYearMonth();

    const year = Number(
      params.get("year") ?? jakartaNow.year
    );

    const month = Number(
      params.get("month") ?? jakartaNow.month
    );

    if (
      !Number.isInteger(year) ||
      year < 2000 ||
      year > 2200 ||
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12
    ) {
      return fail(
        "Periode bulan/tahun tidak valid.",
        400
      );
    }

    // =====================================================
    // 3. DAFTAR OUTLET SESUAI AKSES USER
    // =====================================================

    const availableOutlets =
      ["OUTLET_ADMIN", "STAFF_OUTLET"].includes(role)
        ? await prisma.outlet.findMany({
            where: {
              id: Number(user.outletId),
              active: true,
            },
            select: {
              id: true,
              code: true,
              name: true,
              active: true,
            },
            orderBy: { name: "asc" },
          })
        : await prisma.outlet.findMany({
            where: { active: true },
            select: {
              id: true,
              code: true,
              name: true,
              active: true,
            },
            orderBy: { name: "asc" },
          });

    let outletId = Number(
      params.get("outletId") ?? 0
    );

    if (["OUTLET_ADMIN", "STAFF_OUTLET"].includes(role)) {
      outletId = Number(user.outletId);
    }

    if (
      !Number.isInteger(outletId) ||
      outletId <= 0
    ) {
      return NextResponse.json({
        success: true,
        requiresOutletSelection: true,
        outlets: availableOutlets,
        period: { year, month },
        rows: [],
        summary: {
          itemCount: 0,
          calculatedItemCount: 0,
          pendingItemCount: 0,
          incomingQty: 0,
          wasteQty: 0,
          usageQty: 0,
          usageCost: 0,
        },
      });
    }

    const outlet = await prisma.outlet.findFirst({
      where: {
        id: outletId,
        active: true,
      },
      select: {
        id: true,
        code: true,
        name: true,
        active: true,
      },
    });

    if (!outlet) {
      return fail(
        "Outlet tidak ditemukan atau tidak aktif.",
        404
      );
    }

    // =====================================================
    // 4. PERIODE LAPORAN
    // =====================================================

    const { start, end } = dateRange(year, month);

    const isCurrentPeriod =
      year === jakartaNow.year &&
      month === jakartaNow.month;

    // =====================================================
    // 5. STOCK OPNAME AWAL
    // =====================================================

    const previousOpname =
      await prisma.stockOpname.findFirst({
        where: {
          outletId,
          type: "MONTHLY",
          status: "APPROVED",
          date: { lt: start },
        },
        orderBy: [
          { date: "desc" },
          { id: "desc" },
        ],
        include: {
          items: {
            include: {
              barang: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  unit: true,
                  baseUnit: true,
                  conversionRate: true,
                  category: true,
                },
              },
            },
          },
        },
      });

    // =====================================================
    // 6. STOCK OPNAME AKHIR
    // =====================================================

    const endingOpname =
      await prisma.stockOpname.findFirst({
        where: {
          outletId,
          type: "MONTHLY",
          status: "APPROVED",
          date: {
            gte: start,
            lt: end,
          },
        },
        orderBy: [
          { date: "desc" },
          { id: "desc" },
        ],
        include: {
          items: {
            include: {
              barang: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  unit: true,
                  baseUnit: true,
                  conversionRate: true,
                  category: true,
                },
              },
            },
          },
        },
      });

    // =====================================================
    // 7. MASTER BARANG OUTLET
    // =====================================================

    const master = await prisma.outletBarang.findMany({
      where: {
        outletId,
        aktif: true,
        barang: { active: true },
      },
      include: {
        barang: {
          select: {
            id: true,
            code: true,
            name: true,
            category: true,
            unit: true,
            baseUnit: true,
            conversionRate: true,
            purchasePrice: true,
            active: true,
          },
        },
      },
      orderBy: {
        barang: { name: "asc" },
      },
    });

    // =====================================================
    // 8. MAP STOCK OPNAME
    // =====================================================

    const openingMap = new Map<number, number>();
    const endingMap = new Map<number, number>();

    for (const item of previousOpname?.items ?? []) {
      openingMap.set(
        item.barangId,
        toBaseQty(Number(item.physicalQty || 0), item.barang)
      );
    }

    for (const item of endingOpname?.items ?? []) {
      endingMap.set(
        item.barangId,
        toBaseQty(Number(item.physicalQty || 0), item.barang)
      );
    }

    // =====================================================
    // 9. BARANG MASUK DARI PO
    //
    // OutletReceipt merupakan catatan penerimaan PO outlet.
    // Qty receipt dikonversi satu kali ke baseUnit.
    // Tidak membaca PurchaseOrder karena PO dibuat belum
    // tentu barang sudah diterima outlet.
    // =====================================================

    const receipts =
      await prisma.outletReceipt.findMany({
        where: {
          outletId,
          receiptDate: {
            gte: start,
            lt: end,
          },
        },
        include: {
          items: {
            include: {
              barang: {
                select: {
                  unit: true,
                  baseUnit: true,
                  conversionRate: true,
                },
              },
            },
          },
        },
      });

    const incomingMap = new Map<number, number>();

    for (const receipt of receipts) {
      for (const item of receipt.items) {
        const qty = toBaseQty(
          Number(item.qty || 0),
          item.barang
        );

        addQty(
          incomingMap,
          item.barangId,
          qty
        );
      }
    }

    // =====================================================
    // 10. TRANSFER MASUK & DELIVERY PUSAT
    //
    // PENTING:
    // Transfer dari outlet lain:
    //   sourceOutletId terisi.
    //
    // Delivery dari gudang pusat:
    //   sourceOutletId null.
    //
    // Release Delivery pusat membuat OutletTransfer SENT.
    // Release belum menambah stok outlet.
    // Stok outlet baru bertambah saat penerimaan transfer.
    //
    // Karena itu, sumber angka masuk Delivery adalah
    // OutletTransfer.items.receivedQty, bukan Delivery.items.
    //
    // SENT tidak dihitung.
    // PARTIAL/RECEIVED dihitung berdasarkan receivedQty.
    // =====================================================

    const receivedTransfers =
      await prisma.outletTransfer.findMany({
        where: {
          outletId,
          transferDate: {
            gte: start,
            lt: end,
          },
          status: {
            in: ["PARTIAL", "RECEIVED"],
          },
        },
        include: {
          items: {
            where: {
              voided: false,
            },
            include: {
              barang: {
                select: {
                  unit: true,
                  baseUnit: true,
                  conversionRate: true,
                },
              },
            },
          },
        },
      });

    const transferInMap =
      new Map<number, number>();

    const deliveryInMap =
      new Map<number, number>();

    for (const transfer of receivedTransfers) {
      const isCentralDelivery =
        transfer.sourceOutletId === null;

      for (const item of transfer.items) {
        // receivedQty tersimpan dalam satuan stok utama Barang.unit.
        // Laporan memakai baseUnit agar seluruh sumber konsisten.
        const receivedQty = toBaseQty(
          Number(item.receivedQty || 0),
          item.barang
        );

        if (
          !Number.isFinite(receivedQty) ||
          receivedQty <= 0
        ) {
          continue;
        }

        if (isCentralDelivery) {
          addQty(
            deliveryInMap,
            item.barangId,
            receivedQty
          );
        } else {
          addQty(
            transferInMap,
            item.barangId,
            receivedQty
          );
        }
      }
    }

    // =====================================================
    // 11. ADJUSTMENT STOK YANG SUDAH DISETUJUI
    // =====================================================

    const adjustments =
      await prisma.outletAdjustment.findMany({
        where: {
          outletId,
          adjustmentDate: {
            gte: start,
            lt: end,
          },
          // Hanya approval final yang dihitung sebagai mutasi stok.
          status: "APPROVED",
        },
        include: {
          items: {
            include: {
              barang: {
                select: {
                  unit: true,
                  baseUnit: true,
                  conversionRate: true,
                },
              },
            },
          },
        },
      });

    const adjustmentInMap =
      new Map<number, number>();

    const adjustmentOutMap =
      new Map<number, number>();

    for (const adjustment of adjustments) {
      for (const item of adjustment.items) {
        const direction = String(
          item.type || adjustment.type || "IN"
        ).toUpperCase();

        if (
          direction === "IN" ||
          direction === "PLUS"
        ) {
          // OutletAdjustmentItem.qty sudah BASE UNIT sesuai API adjustment outlet.
          addQty(adjustmentInMap, item.barangId, Number(item.qty || 0));
        } else {
          // OutletAdjustmentItem.qty sudah BASE UNIT sesuai API adjustment outlet.
          addQty(adjustmentOutMap, item.barangId, Number(item.qty || 0));
        }
      }
    }

    // =====================================================
    // 12. WASTE DAN BARANG KELUAR
    // =====================================================

    const stockOuts =
      await prisma.outletStockOut.findMany({
        where: {
          outletId,
          trxDate: {
            gte: start,
            lt: end,
          },
          status: "APPROVED",
        },
        include: {
          barang: {
            select: {
              id: true,
              code: true,
              name: true,
              category: true,
              unit: true,
              baseUnit: true,
              conversionRate: true,
            },
          },
          user: {
            select: { id: true, fullname: true, username: true },
          },
        },
      });

    const wasteMap = new Map<number, number>();
    const otherOutMap = new Map<number, number>();
    const manualUsageMap = new Map<number, number>();
    const manualUsageCostMap = new Map<number, number>();
    const usageHistory: Array<{
      id: string;
      date: string;
      type: string;
      number: string;
      barangId: number;
      code: string;
      name: string;
      unit: string;
      qty: number;
      cost: number;
      status: string;
      description: string | null;
      actor: string | null;
    }> = [];

    for (const item of stockOuts) {
      const type = String(item.type || "").toUpperCase();
      const processedBase = toBaseQty(Number(item.qtyProcessed || 0), item.barang);
      const wasteBase = toBaseQty(Number(item.wasteQty || 0), item.barang);
      const netBase = toBaseQty(Number(item.netQty || 0), item.barang);

      if (type === "WASTE" || type === "RUSAK") {
        const qty = processedBase > 0 ? processedBase : wasteBase;
        addQty(wasteMap, item.barangId, qty);
        usageHistory.push({
          id: `OUTLET-STOCK-OUT-${item.id}`,
          date: item.trxDate.toISOString(),
          type: "WASTE",
          number: item.number,
          barangId: item.barangId,
          code: item.barang.code,
          name: item.barang.name,
          unit: item.barang.baseUnit || item.barang.unit,
          qty,
          cost: Number(item.totalCost || 0),
          status: String(item.status),
          description: item.note,
          actor: item.user?.fullname || item.user?.username || null,
        });
        continue;
      }

      if (wasteBase > 0) addQty(wasteMap, item.barangId, wasteBase);

      if (type === "PEMAKAIAN") {
        const qty = Math.max(0, netBase);
        addQty(manualUsageMap, item.barangId, qty);
        const cost = Math.max(0, Number(item.totalCost || 0) - (Number(item.unitCost || 0) * Number(item.wasteQty || 0)));
        manualUsageCostMap.set(item.barangId, (manualUsageCostMap.get(item.barangId) ?? 0) + cost);
        if (cost > 0) addQty(historicalPricedQtyMap, item.barangId, qty);
        usageHistory.push({
          id: `OUTLET-STOCK-OUT-${item.id}`,
          date: item.trxDate.toISOString(),
          type: "PEMAKAIAN",
          number: item.number,
          barangId: item.barangId,
          code: item.barang.code,
          name: item.barang.name,
          unit: item.barang.baseUnit || item.barang.unit,
          qty,
          cost,
          status: String(item.status),
          description: item.note,
          actor: item.user?.fullname || item.user?.username || null,
        });
      } else {
        addQty(otherOutMap, item.barangId, processedBase);
        usageHistory.push({
          id: `OUTLET-STOCK-OUT-${item.id}`,
          date: item.trxDate.toISOString(),
          type,
          number: item.number,
          barangId: item.barangId,
          code: item.barang.code,
          name: item.barang.name,
          unit: item.barang.baseUnit || item.barang.unit,
          qty: processedBase,
          cost: Number(item.totalCost || 0),
          status: String(item.status),
          description: item.note,
          actor: item.user?.fullname || item.user?.username || null,
        });
      }
    }

    // =====================================================
    // 12B. RIWAYAT PEMAKAIAN POS DAN MANUFACTURE
    // StockCard tidak memiliki outletId. Karena itu setiap
    // transaksi harus dicocokkan ke dokumen induk outlet.
    // =====================================================

    const periodStockCards = await prisma.stockCard.findMany({
      where: {
        trxDate: { gte: start, lt: end },
        trxType: { in: ["POS_OUT", "MANUFACTURE_CONSUME"] },
        qtyOut: { gt: 0 },
      },
      include: {
        barang: {
          select: {
            id: true,
            code: true,
            name: true,
            category: true,
            unit: true,
            baseUnit: true,
            conversionRate: true,
          },
        },
      },
      orderBy: [{ trxDate: "asc" }, { id: "asc" }],
    });

    const posNumbers = Array.from(new Set(
      periodStockCards.filter((card) => card.trxType === "POS_OUT").map((card) => card.trxNumber).filter(Boolean)
    ));

    const [manufactureOrders, posSales] = await Promise.all([
      prisma.manufactureOrder.findMany({
            where: {
              outletId,
              productionDate: { gte: start, lt: end },
            },
            select: {
              id: true,
              number: true,
              outletId: true,
              productionDate: true,
              status: true,
              plannedQty: true,
              producedQty: true,
              note: true,
              recipe: { select: { id: true, code: true, name: true } },
              items: {
                include: {
                  barang: {
                    select: {
                      id: true, code: true, name: true, category: true,
                      unit: true, baseUnit: true, conversionRate: true,
                    },
                  },
                },
                orderBy: { id: "asc" },
              },
              creator: { select: { fullname: true, username: true } },
            },
            orderBy: [{ productionDate: "asc" }, { id: "asc" }],
          }),
      posNumbers.length
        ? prisma.outletSale.findMany({
            where: {
              number: { in: posNumbers },
              outletId,
              status: { not: "VOID" },
            },
            select: {
              id: true, number: true, outletId: true,
              saleDate: true, status: true, customerName: true,
              user: { select: { fullname: true, username: true } },
            },
          })
        : Promise.resolve([]),
    ]);

    const manufactureMap = new Map(manufactureOrders.map((order) => [order.number, order]));
    const posMap = new Map(posSales.map((sale) => [sale.number, sale]));
    const manufactureQtyMap = new Map<number, number>();
    const manufactureCostMap = new Map<number, number>();
    const posQtyMap = new Map<number, number>();
    const posCostMap = new Map<number, number>();
    const historicalPricedQtyMap = new Map<number, number>();
    const manufactureLedgerQtyMap = new Map<string, number>();

    for (const card of periodStockCards) {
      const rawQty = Number(card.qtyOut || 0);
      const qty = card.trxType === "POS_OUT"
        ? toBaseQty(rawQty, card.barang)
        : rawQty; // Manufacture menulis BASE UNIT; POS menulis Barang.unit.
      if (!Number.isFinite(qty) || qty <= 0) continue;
      const cost = Number(card.totalValue || (rawQty * Number(card.unitPrice || 0)) || 0);
      const barang = card.barang;

      if (card.trxType === "MANUFACTURE_CONSUME") {
        const order = manufactureMap.get(card.trxNumber);
        if (!order || String(order.status).toUpperCase() !== "COMPLETED") continue;
        addQty(manufactureQtyMap, card.barangId, qty);
        const ledgerKey = `${order.number}:${card.barangId}`;
        manufactureLedgerQtyMap.set(ledgerKey, (manufactureLedgerQtyMap.get(ledgerKey) ?? 0) + qty);
        manufactureCostMap.set(card.barangId, (manufactureCostMap.get(card.barangId) ?? 0) + cost);
        if (cost > 0) addQty(historicalPricedQtyMap, card.barangId, qty);
        usageHistory.push({
          id: `MANUFACTURE-CONSUME-${card.id}`,
          date: card.trxDate.toISOString(),
          type: "MANUFACTURE",
          number: order.number,
          barangId: card.barangId,
          code: barang.code,
          name: barang.name,
          unit: barang.baseUnit || barang.unit,
          qty,
          cost,
          status: String(order.status),
          description: `${order.recipe?.name || "Manufacture"}${order.note ? ` • ${order.note}` : ""}`,
          actor: order.creator?.fullname || order.creator?.username || null,
        });
      } else {
        const sale = posMap.get(card.trxNumber);
        if (!sale) continue; // Abaikan POS pusat, transaksi VOID, dan dokumen yang sudah tidak ada.
        addQty(posQtyMap, card.barangId, qty);
        posCostMap.set(card.barangId, (posCostMap.get(card.barangId) ?? 0) + cost);
        if (cost > 0) addQty(historicalPricedQtyMap, card.barangId, qty);
        usageHistory.push({
          id: `POS-CONSUME-${card.id}`,
          date: card.trxDate.toISOString(),
          type: "POS",
          number: sale.number,
          barangId: card.barangId,
          code: barang.code,
          name: barang.name,
          unit: barang.baseUnit || barang.unit,
          qty,
          cost,
          status: String(sale.status),
          description: sale.customerName ? `Penjualan POS • ${sale.customerName}` : "Pemakaian bahan dari penjualan POS",
          actor: sale.user?.fullname || sale.user?.username || null,
        });
      }
    }

    // Jika data lama menyimpan actualQty pada item order tetapi StockCard
    // belum tersedia, gunakan actualQty sebagai histori fallback yang eksplisit.
    // Bila StockCard tersedia, ledger tetap menjadi sumber kuantitas utama.
    for (const order of manufactureOrders) {
      if (String(order.status).toUpperCase() !== "COMPLETED") continue;
      for (const item of order.items) {
        const hasLedger = manufactureLedgerQtyMap.has(`${order.number}:${item.barangId}`);
        const actualQty = Number(item.actualQty || 0);
        if (hasLedger || actualQty <= 0) continue;
        addQty(manufactureQtyMap, item.barangId, actualQty);
        usageHistory.push({
          id: `MANUFACTURE-ITEM-${order.id}-${item.id}`,
          date: order.productionDate.toISOString(),
          type: "MANUFACTURE",
          number: order.number,
          barangId: item.barangId,
          code: item.barang.code,
          name: item.barang.name,
          unit: item.barang.baseUnit || item.barang.unit,
          qty: actualQty,
          cost: 0,
          status: String(order.status),
          description: `${order.recipe?.name || "Manufacture"} • Kuantitas dari ManufactureOrderItem.actualQty (ledger StockCard tidak ditemukan)`,
          actor: order.creator?.fullname || order.creator?.username || null,
        });
      }
    }

    // Riwayat Manufacture lengkap per order, termasuk rincian planned/actual.
    const manufactureHistory = manufactureOrders.map((order) => ({
      id: order.id,
      number: order.number,
      date: order.productionDate.toISOString(),
      status: String(order.status),
      recipe: order.recipe?.name || "Resep tidak tersedia",
      recipeCode: order.recipe?.code || "",
      plannedQty: Number(order.plannedQty || 0),
      producedQty: Number(order.producedQty || 0),
      note: order.note,
      actor: order.creator?.fullname || order.creator?.username || null,
      items: order.items.map((item) => ({
        barangId: item.barangId,
        code: item.barang.code,
        name: item.barang.name,
        unit: item.barang.baseUnit || item.barang.unit,
        plannedQty: Number(item.plannedQty || 0),
        actualQty: Number(item.actualQty || 0),
        ledgerQty: Number(manufactureLedgerQtyMap.get(`${order.number}:${item.barangId}`) ?? 0),
      })),
    }));

    // =====================================================
    // 13. TRANSFER KELUAR
    // =====================================================

    const transfersOut =
      await prisma.outletTransfer.findMany({
        where: {
          sourceOutletId: outletId,
          transferDate: {
            gte: start,
            lt: end,
          },
          status: {
            in: ["SENT", "PARTIAL", "RECEIVED"],
          },
        },
        include: {
          items: {
            where: { voided: false },
            include: {
              barang: {
                select: {
                  unit: true,
                  baseUnit: true,
                  conversionRate: true,
                },
              },
            },
          },
        },
      });

    const transferOutMap =
      new Map<number, number>();

    for (const transfer of transfersOut) {
      for (const item of transfer.items) {
        addQty(
          transferOutMap,
          item.barangId,
          toBaseQty(Number(item.qty || 0), item.barang)
        );
      }
    }

    // =====================================================
    // 14. STOK SISTEM SAAT INI
    // =====================================================

    const liveStocks =
      await prisma.outletStock.findMany({
        where: { outletId },
        select: {
          barangId: true,
          stock: true,
          averageCost: true,
        },
      });

    const liveStockMap = new Map(
      liveStocks.map((stock) => [
        stock.barangId,
        {
          stock: Number(stock.stock || 0),
          averageCost: Number(
            stock.averageCost || 0
          ),
        },
      ])
    );

    // =====================================================
    // 15. MASTER HISTORIS + PERHITUNGAN PER BARANG
    // Jangan hanya memakai OutletBarang aktif. Barang yang
    // sudah dinonaktifkan tetap muncul jika punya transaksi.
    // =====================================================

    const allBarangIds = new Set<number>([
      ...master.map(({ barang }) => barang.id),
      ...openingMap.keys(), ...endingMap.keys(),
      ...incomingMap.keys(), ...transferInMap.keys(),
      ...deliveryInMap.keys(), ...adjustmentInMap.keys(),
      ...adjustmentOutMap.keys(), ...wasteMap.keys(),
      ...otherOutMap.keys(), ...transferOutMap.keys(),
      ...manufactureQtyMap.keys(), ...posQtyMap.keys(),
      ...manualUsageMap.keys(),
      ...manufactureOrders.flatMap((order) => order.items.map((item) => item.barangId)),
    ]);
    const masterBarangMap = new Map(master.map(({ barang }) => [barang.id, barang]));
    const missingBarangIds = Array.from(allBarangIds).filter((id) => !masterBarangMap.has(id));
    if (missingBarangIds.length) {
      const historicalBarangs = await prisma.barang.findMany({
        where: { id: { in: missingBarangIds } },
        select: {
          id: true, code: true, name: true, category: true,
          unit: true, baseUnit: true, conversionRate: true,
          purchasePrice: true, active: true,
        },
      });
      for (const barang of historicalBarangs) masterBarangMap.set(barang.id, barang as typeof master[number]["barang"]);
    }

    const usageHistoryCountMap = new Map<number, number>();
    for (const item of usageHistory) {
      if (!["MANUFACTURE", "POS", "PEMAKAIAN"].includes(item.type)) continue;
      usageHistoryCountMap.set(item.barangId, (usageHistoryCountMap.get(item.barangId) ?? 0) + 1);
    }

    const rows = Array.from(allBarangIds)
      .map((id) => masterBarangMap.get(id))
      .filter((barang): barang is NonNullable<typeof barang> => Boolean(barang))
      .sort((a, b) => a.name.localeCompare(b.name, "id"))
      .map((barang) => {
        const id = barang.id;
        const opening = openingMap.get(id);
        const ending = endingMap.get(id);
        const incomingPurchase = incomingMap.get(id) ?? 0;
        const incomingTransfer = transferInMap.get(id) ?? 0;
        const incomingDelivery = deliveryInMap.get(id) ?? 0;
        const adjustmentIn = adjustmentInMap.get(id) ?? 0;
        const totalIncoming = incomingPurchase + incomingTransfer + incomingDelivery + adjustmentIn;
        const waste = wasteMap.get(id) ?? 0;
        const otherOut = (otherOutMap.get(id) ?? 0) + (transferOutMap.get(id) ?? 0) + (adjustmentOutMap.get(id) ?? 0);
        const live = liveStockMap.get(id);
        const endingValue = ending !== undefined
          ? ending
          : isCurrentPeriod && live
            ? toBaseQty(live.stock, barang)
            : undefined;
        const openingValue = opening !== undefined ? opening : undefined;
        const canReconcile = openingValue !== undefined && endingValue !== undefined;
        const rawOut = canReconcile ? openingValue! + totalIncoming - endingValue! : null;
        const reconciledUsage = rawOut === null ? null : rawOut - waste - otherOut;

        const manufactureQty = manufactureQtyMap.get(id) ?? 0;
        const posQty = posQtyMap.get(id) ?? 0;
        const manualUsageQty = manualUsageMap.get(id) ?? 0;
        const usageQty = manufactureQty + posQty + manualUsageQty;
        const historicalCost = (manufactureCostMap.get(id) ?? 0) + (posCostMap.get(id) ?? 0) + (manualUsageCostMap.get(id) ?? 0);
        const hasHistory = usageQty > 0;
        const rawStockUnitCost = Number(live?.averageCost || barang.purchasePrice || 0);
        const conversionRate = Number(barang.conversionRate || 1);
        const fallbackUnitCost = barang.baseUnit && barang.baseUnit !== barang.unit && Number.isFinite(conversionRate) && conversionRate > 0
          ? rawStockUnitCost / conversionRate
          : rawStockUnitCost;
        const pricedQty = historicalPricedQtyMap.get(id) ?? 0;
        const unpricedQty = Math.max(0, usageQty - pricedQty);
        const usageCost = hasHistory ? historicalCost + (unpricedQty * fallbackUnitCost) : 0;
        const unitCost = hasHistory ? usageCost / usageQty : fallbackUnitCost;
        const discrepancyQty = reconciledUsage === null ? 0 : reconciledUsage - usageQty;
        const historyCount = usageHistoryCountMap.get(id) ?? 0;

        return {
          barangId: id,
          code: barang.code,
          name: barang.name,
          category: barang.category,
          unit: barang.baseUnit || barang.unit,
          openingStock: openingValue ?? null,
          purchaseIncoming: incomingPurchase,
          transferIncoming: incomingTransfer,
          deliveryIncoming: incomingDelivery,
          adjustmentIncoming: adjustmentIn,
          incomingQty: totalIncoming,
          endingStock: endingValue ?? null,
          endingSource: ending !== undefined ? "STOCK_OPNAME_APPROVED" : isCurrentPeriod && live ? "STOK_SISTEM_SEMENTARA" : "BELUM_ADA_STOCK_OPNAME",
          wasteQty: waste,
          otherOutQty: otherOut,
          grossStockOut: rawOut,
          manufactureQty,
          posQty,
          manualUsageQty,
          usageHistoryCount: historyCount,
          usageQty,
          usageCost,
          discrepancyQty,
          reconciledUsageQty: reconciledUsage,
          unclassifiedUsageQty: reconciledUsage === null ? null : reconciledUsage - usageQty,
          unitCost,
          canCalculate: hasHistory || canReconcile,
        };
      });

    usageHistory.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    // =====================================================
    // 16. SUMMARY
    // =====================================================

    const calculated = rows.filter(
      (row) => row.canCalculate
    );

    const sum = (
      key:
        | "usageQty"
        | "usageCost"
        | "wasteQty"
        | "incomingQty"
    ) =>
      rows.reduce(
        (total, row) =>
          total + Number(row[key] ?? 0),
        0
      );

    // =====================================================
    // 17. RESPONS API
    // =====================================================

    return NextResponse.json({
      success: true,

      period: {
        year,
        month,
        start: start.toISOString(),
        end: new Date(
          end.getTime() - 1
        ).toISOString(),
      },

      outlet,
      outlets: availableOutlets,

      opname: {
        opening: previousOpname
          ? {
              id: previousOpname.id,
              code: previousOpname.code,
              date: previousOpname.date,
              status: previousOpname.status,
            }
          : null,

        ending: endingOpname
          ? {
              id: endingOpname.id,
              code: endingOpname.code,
              date: endingOpname.date,
              status: endingOpname.status,
            }
          : null,

        isProvisional:
          !endingOpname && isCurrentPeriod,
      },

      summary: {
        itemCount: rows.length,
        calculatedItemCount: calculated.length,
        pendingItemCount:
          rows.length - calculated.length,

        incomingQty: sum("incomingQty"),
        wasteQty: sum("wasteQty"),
        usageQty: sum("usageQty"),
        usageCost: sum("usageCost"),
        manufactureQty: rows.reduce((total, row) => total + Number(row.manufactureQty || 0), 0),
        posQty: rows.reduce((total, row) => total + Number(row.posQty || 0), 0),
        manualUsageQty: rows.reduce((total, row) => total + Number(row.manualUsageQty || 0), 0),
        historyCount: usageHistory.length,
      },

      rows,
      usageHistory,
      manufactureHistory,
    });
  } catch (error: unknown) {
    console.error(
      "GET OUTLET PEMAKAIAN REPORT ERROR:",
      error
    );

    const message =
      error instanceof Error
        ? error.message
        : "Gagal memuat laporan pemakaian bahan outlet.";

    return NextResponse.json(
      {
        success: false,
        message,
      },
      { status: 500 }
    );
  }
}
