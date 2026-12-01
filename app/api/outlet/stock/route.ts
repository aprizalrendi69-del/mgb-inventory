
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
============================================================
GET STOCK OUTLET
============================================================

STOCK UTAMA:
- OutletStock.stock
- Menggunakan Barang.unit.
- Tidak dikonversi atau dimutasi oleh endpoint ini.

STOCK KONVERSI:
- Hanya informasi tambahan.
- convertedStockQty = stock * conversionRate.
- Menggunakan Barang.baseUnit.

HARGA:
1. Transaksi barang masuk terbaru per outlet + barang:
   - PURCHASE-000: OutletReceiptItem.price.
   - DELIVERY-000: DeliveryItem.price / StockCard.unitPrice.
   - TRANSFER-000: OutletTransferItem.unitPrice.
2. OutletBarang.harga jika belum ada transaksi masuk.
3. null.

AKSES:
- ADMIN / MANAGER: semua outlet, bisa filter outletId.
- OUTLET_ADMIN / ADMIN_OUTLET / STAFF_OUTLET:
  hanya outlet milik user.outletId.

ENDPOINT INI READ ONLY.
============================================================
*/

type BarangUnitInfo = {
  id: number;
  code: string;
  name: string;
  category: string | null;
  unit: string;
  baseUnit: string | null;
  conversionRate: number;
  barcode: string | null;
  purchasePrice: number;
  sellingPrice: number;
  minimumStock: number;
};

type LatestPriceInfo = {
  barangId: number;
  outletId: number;
  latestPurchasePrice: number | null;
  latestPurchasePriceFormatted: string | null;
  latestTransactionDate: Date | null;
  latestReceiptNumber: string | null;
  latestSupplierId: number | null;
  latestSupplier: {
    id: number;
    code: string | null;
    name: string;
  } | null;
  source:
    | "OutletReceiptItem.price"
    | "DeliveryItem.price"
    | "OutletTransferItem.unitPrice"
    | "OutletBarang.harga"
    | "NO_PRICE";
  hasTransaction: boolean;
};

function getSafeNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function formatRupiah(value: number | null): string | null {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }

  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function normalizeRole(value: unknown): string {
  return String(value || "").trim().toUpperCase();
}

function isOutletScopedRole(role: unknown): boolean {
  return [
    "OUTLET_ADMIN",
    "ADMIN_OUTLET",
    "STAFF_OUTLET",
  ].includes(normalizeRole(role));
}

function isCentralRole(role: unknown): boolean {
  return ["ADMIN", "MANAGER"].includes(normalizeRole(role));
}

function getConversionRate(barang: BarangUnitInfo): number {
  const rate = Number(barang.conversionRate);

  if (!Number.isFinite(rate) || rate <= 0) {
    return 1;
  }

  return rate;
}

function getMainUnit(barang: BarangUnitInfo): string {
  return (
    String(barang.unit || "").trim() ||
    String(barang.baseUnit || "").trim()
  );
}

function getBaseUnit(barang: BarangUnitInfo): string {
  return (
    String(barang.baseUnit || "").trim() ||
    getMainUnit(barang)
  );
}

/*
============================================================
KONVERSI STOCK

Contoh:
stock = 10
unit = BOX
conversionRate = 12
baseUnit = PCS

Hasil:
mainQty = 10 BOX
convertedQty = 120 PCS

Stock utama tetap 10 BOX.
============================================================
*/

function calculateConvertedStock(
  stockQty: number,
  barang: BarangUnitInfo
) {
  const mainUnit = getMainUnit(barang);
  const baseUnit = getBaseUnit(barang);
  const conversionRate = getConversionRate(barang);

  const convertedQty = stockQty * conversionRate;

  return {
    mainQty: stockQty,
    mainUnit,
    convertedQty,
    convertedUnit: baseUnit,
    conversionRate,
    conversionLabel:
      conversionRate !== 1
        ? `1 ${mainUnit} = ${conversionRate} ${baseUnit}`
        : `1 ${mainUnit}`,
  };
}

export async function GET(req: NextRequest) {
  try {
    // =====================================================
    // 1. SESSION
    // =====================================================

    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("erp-session");

    if (!sessionCookie) {
      return NextResponse.json(
        { success: false, message: "Tidak login" },
        { status: 401 }
      );
    }

    let sessionData: any;

    try {
      sessionData = JSON.parse(sessionCookie.value);
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Session tidak valid",
        },
        { status: 401 }
      );
    }

    const userId = Number(
      sessionData?.id ?? sessionData?.user?.id ?? 0
    );

    if (!Number.isInteger(userId) || userId <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Session tidak valid",
        },
        { status: 401 }
      );
    }

    // =====================================================
    // 2. USER
    // =====================================================

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        fullname: true,
        role: true,
        active: true,
        outletId: true,
        outlet: {
          select: {
            id: true,
            code: true,
            name: true,
            active: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "User tidak ditemukan",
        },
        { status: 404 }
      );
    }

    if (!user.active) {
      return NextResponse.json(
        {
          success: false,
          message: "User tidak aktif",
        },
        { status: 403 }
      );
    }

    // =====================================================
    // 3. ROLE DAN AKSES
    // =====================================================

    const role = normalizeRole(user.role);
    const outletScopedRole = isOutletScopedRole(role);
    const centralRole = isCentralRole(role);

    const allowedRoles = [
      "ADMIN",
      "MANAGER",
      "OUTLET_ADMIN",
      "ADMIN_OUTLET",
      "STAFF_OUTLET",
    ];

    if (!allowedRoles.includes(role)) {
      return NextResponse.json(
        {
          success: false,
          message: "Anda tidak memiliki akses stock outlet",
        },
        { status: 403 }
      );
    }

    // =====================================================
    // 4. RESOLVE OUTLET
    // =====================================================

    const searchParams = new URL(req.url).searchParams;
    const outletIdParam = searchParams.get("outletId");

    let outletId: number | null = null;
    let outletLocked = false;

    if (outletScopedRole) {
      outletLocked = true;

      if (
        user.outletId === null ||
        user.outletId === undefined ||
        !Number.isInteger(user.outletId) ||
        user.outletId <= 0
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "User outlet belum terhubung dengan outlet",
          },
          { status: 400 }
        );
      }

      // Outlet user selalu berasal dari user.outletId.
      // Query outletId dari URL tidak dipercaya.
      outletId = user.outletId;
    } else if (centralRole && outletIdParam !== null) {
      const parsedOutletId = Number(outletIdParam);

      if (
        !Number.isInteger(parsedOutletId) ||
        parsedOutletId <= 0
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Outlet ID tidak valid",
          },
          { status: 400 }
        );
      }

      outletId = parsedOutletId;
    }

    // =====================================================
    // 5. VALIDASI OUTLET
    // =====================================================

    let selectedOutlet: {
      id: number;
      code: string;
      name: string;
      active: boolean;
    } | null = null;

    if (outletId !== null) {
      selectedOutlet = await prisma.outlet.findUnique({
        where: { id: outletId },
        select: {
          id: true,
          code: true,
          name: true,
          active: true,
        },
      });

      if (!selectedOutlet) {
        return NextResponse.json(
          {
            success: false,
            message: "Outlet tidak ditemukan",
          },
          { status: 404 }
        );
      }

      if (!selectedOutlet.active) {
        return NextResponse.json(
          {
            success: false,
            message: "Outlet sedang tidak aktif",
          },
          { status: 400 }
        );
      }

      if (
        outletScopedRole &&
        selectedOutlet.id !== user.outletId
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Anda tidak memiliki akses ke outlet ini",
          },
          { status: 403 }
        );
      }

      if (
        outletScopedRole &&
        (!user.outlet || user.outlet.id !== user.outletId)
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Relasi user dan outlet tidak valid",
          },
          { status: 403 }
        );
      }

      if (
        outletScopedRole &&
        user.outlet &&
        !user.outlet.active
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Outlet user sedang tidak aktif",
          },
          { status: 403 }
        );
      }
    }

    // =====================================================
    // 6. AMBIL OUTLET STOCK
    // =====================================================

    const stockWhere: {
      outletId?: number;
    } = {};

    if (outletId !== null) {
      stockWhere.outletId = outletId;
    }

    const stocks = await prisma.outletStock.findMany({
      where: stockWhere,
      select: {
        id: true,
        outletId: true,
        barangId: true,
        stock: true,
        minimumStock: true,
        averageCost: true,
        outlet: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },
        barang: {
          select: {
            id: true,
            code: true,
            name: true,
            category: true,
            unit: true,
            baseUnit: true,
            conversionRate: true,
            barcode: true,
            purchasePrice: true,
            sellingPrice: true,
            minimumStock: true,
          },
        },
      },
      orderBy: [
        { outlet: { name: "asc" } },
        { barang: { name: "asc" } },
      ],
    });

    const barangIds = Array.from(
      new Set(stocks.map((stock) => stock.barangId))
    );

    // =====================================================
    // 7. HARGA TRANSAKSI BARANG MASUK TERAKHIR
    //
    // Sumber disamakan dengan:
    // /api/outlet/laporan/barang-masuk
    //
    // 1. PURCHASE-000       -> OutletReceiptItem.price
    //    Tanggal: OutletPurchase.purchaseDate
    // 2. DELIVERY-000       -> DeliveryItem.price / StockCard
    //    Tanggal: Delivery.deliveryDate
    // 3. TRANSFER-000       -> OutletTransferItem.unitPrice
    //    Tanggal: OutletTransfer.transferDate
    //
    // Hanya transaksi yang benar-benar diterima yang dihitung.
    // =====================================================

    const outletIdsForPrice = Array.from(
      new Set(stocks.map((item) => item.outletId))
    );

    type PriceCandidate = {
      outletId: number;
      barangId: number;
      price: number;
      date: Date;
      id: number;
      documentNumber: string | null;
      supplierId: number | null;
      supplier: { id: number; code: string | null; name: string } | null;
      source:
        | "OutletReceiptItem.price"
        | "DeliveryItem.price"
        | "OutletTransferItem.unitPrice";
    };

    const priceCandidates: PriceCandidate[] = [];

    const getHistoricalInventoryPrice = async (barangId: number) => {
      const inventory = await prisma.inventory.findUnique({
        where: { barangId },
        select: { averageCost: true, lastPurchase: true },
      });

      const averageCost = Number(inventory?.averageCost ?? 0);
      if (Number.isFinite(averageCost) && averageCost > 0) {
        return averageCost;
      }

      const lastPurchase = Number(inventory?.lastPurchase ?? 0);
      if (Number.isFinite(lastPurchase) && lastPurchase > 0) {
        return lastPurchase;
      }

      const master = await prisma.barang.findUnique({
        where: { id: barangId },
        select: { purchasePrice: true },
      });

      const purchasePrice = Number(master?.purchasePrice ?? 0);
      return Number.isFinite(purchasePrice) && purchasePrice > 0
        ? purchasePrice
        : 0;
    };

    const getDeliveryPrice = async (
      deliveryId: number,
      barangId: number,
      rawPrice: unknown,
      suratJalanNumber?: string | null
    ) => {
      const directPrice = Number(rawPrice ?? 0);
      if (Number.isFinite(directPrice) && directPrice > 0) {
        return directPrice;
      }

      const card = await prisma.stockCard.findFirst({
        where: {
          barangId,
          referenceId: deliveryId,
          qtyOut: { gt: 0 },
          unitPrice: { gt: 0 },
        },
        orderBy: [{ trxDate: "desc" }, { id: "desc" }],
        select: { unitPrice: true },
      });

      const cardPrice = Number(card?.unitPrice ?? 0);
      if (Number.isFinite(cardPrice) && cardPrice > 0) {
        return cardPrice;
      }

      if (suratJalanNumber) {
        const suratCard = await prisma.stockCard.findFirst({
          where: {
            barangId,
            trxNumber: suratJalanNumber,
            qtyOut: { gt: 0 },
            unitPrice: { gt: 0 },
          },
          orderBy: [{ trxDate: "desc" }, { id: "desc" }],
          select: { unitPrice: true },
        });

        const suratPrice = Number(suratCard?.unitPrice ?? 0);
        if (Number.isFinite(suratPrice) && suratPrice > 0) {
          return suratPrice;
        }
      }

      return getHistoricalInventoryPrice(barangId);
    };

    if (barangIds.length > 0 && outletIdsForPrice.length > 0) {
      // PURCHASE-000
      const receiptItems = await prisma.outletReceiptItem.findMany({
        where: {
          barangId: { in: barangIds },
          qty: { gt: 0 },
          receipt: {
            outletId: { in: outletIdsForPrice },
            purchase: { status: { not: "CANCELLED" } },
          },
        },
        select: {
          id: true,
          barangId: true,
          price: true,
          receipt: {
            select: {
              number: true,
              outletId: true,
              supplierId: true,
              supplier: {
                select: { id: true, code: true, name: true },
              },
              purchase: {
                select: { purchaseDate: true },
              },
            },
          },
        },
      });

      for (const item of receiptItems) {
        const transactionDate = item.receipt.purchase?.purchaseDate;
        const price = Number(item.price ?? 0);
        if (
          !transactionDate ||
          !Number.isFinite(price) ||
          price <= 0
        ) continue;

        priceCandidates.push({
          outletId: item.receipt.outletId,
          barangId: item.barangId,
          price,
          date: transactionDate,
          id: item.id,
          documentNumber: item.receipt.number,
          supplierId: item.receipt.supplierId,
          supplier: item.receipt.supplier
            ? {
                id: item.receipt.supplier.id,
                code: item.receipt.supplier.code ?? null,
                name: item.receipt.supplier.name,
              }
            : null,
          source: "OutletReceiptItem.price",
        });
      }

      // DELIVERY-000 (pengiriman Gudang Pusat ke Outlet).
      const deliveries = await prisma.delivery.findMany({
        where: {
          outletId: { in: outletIdsForPrice },
          status: "DELIVERED",
          suratJalan: { isNot: null },
        },
        select: {
          id: true,
          number: true,
          outletId: true,
          deliveryDate: true,
          suratJalan: { select: { number: true, receiveDate: true } },
          items: {
            where: {
              barangId: { in: barangIds },
              qty: { gt: 0 },
              voided: false,
            },
            select: {
              id: true,
              barangId: true,
              price: true,
            },
          },
        },
      });

      for (const delivery of deliveries) {
        if (!delivery.outletId || !delivery.suratJalan?.receiveDate) {
          continue;
        }

        for (const item of delivery.items) {
          const price = await getDeliveryPrice(
            delivery.id,
            item.barangId,
            item.price,
            delivery.suratJalan.number
          );

          if (price <= 0) continue;

          priceCandidates.push({
            outletId: delivery.outletId,
            barangId: item.barangId,
            price,
            date: delivery.deliveryDate,
            id: item.id,
            documentNumber: delivery.number,
            supplierId: null,
            supplier: null,
            source: "DeliveryItem.price",
          });
        }
      }

      // TRANSFER-000 (antar outlet dan transfer Gudang Pusat ke Outlet).
      const transfers = await prisma.outletTransfer.findMany({
        where: {
          outletId: { in: outletIdsForPrice },
        },
        select: {
          id: true,
          number: true,
          outletId: true,
          sourceOutletId: true,
          transferDate: true,
          remarks: true,
          items: {
            where: {
              barangId: { in: barangIds },
              receivedQty: { gt: 0 },
              voided: false,
            },
            select: {
              id: true,
              barangId: true,
              unitPrice: true,
              receivedQty: true,
            },
          },
        },
      });

      const sourceOutletIds = Array.from(
        new Set(
          transfers
            .map((transfer) => transfer.sourceOutletId)
            .filter((id): id is number => id !== null)
        )
      );

      const sourceOutletStocks =
        sourceOutletIds.length > 0
          ? await prisma.outletStock.findMany({
              where: {
                outletId: { in: sourceOutletIds },
                barangId: { in: barangIds },
              },
              select: { outletId: true, barangId: true, averageCost: true },
            })
          : [];

      const sourceAverageCost = new Map<string, number>();
      for (const item of sourceOutletStocks) {
        sourceAverageCost.set(
          `${item.outletId}-${item.barangId}`,
          Number(item.averageCost ?? 0)
        );
      }

      for (const transfer of transfers) {
        for (const item of transfer.items) {
          let price = Number(item.unitPrice ?? 0);

          if (!Number.isFinite(price) || price <= 0) {
            if (transfer.sourceOutletId !== null) {
              // Transfer antar outlet: gunakan averageCost outlet sumber,
              // sama dengan fallback pada laporan Barang Masuk.
              price =
                sourceAverageCost.get(
                  `${transfer.sourceOutletId}-${item.barangId}`
                ) ?? 0;
            } else {
              // Transfer gudang lama: telusuri Delivery asal dari nomor
              // TRF-DO-... atau dari remarks dokumen.
              const transferNumber = String(transfer.number ?? "").trim();
              const fromNumber = transferNumber.replace(/^TRF-/i, "").trim();
              const remarksMatch = String(transfer.remarks ?? "").match(
                /Pengiriman dari gudang\s*-\s*(.+)$/i
              );
              const fromRemarks = remarksMatch?.[1]?.trim() ?? "";
              const deliveryNumbers = Array.from(
                new Set([fromNumber, fromRemarks].filter((value) =>
                  /^(DO-DR|DO-)/i.test(value)
                ))
              );

              for (const deliveryNumber of deliveryNumbers) {
                const originalDelivery = await prisma.delivery.findFirst({
                  where: {
                    number: deliveryNumber,
                    outletId: transfer.outletId,
                  },
                  select: {
                    id: true,
                    suratJalan: { select: { number: true } },
                    items: {
                      where: {
                        barangId: item.barangId,
                        voided: false,
                      },
                      select: { price: true },
                    },
                  },
                });

                if (!originalDelivery) continue;

                const originalItem = originalDelivery.items.find(
                  (row) => Number(row.price ?? 0) > 0
                );

                price = await getDeliveryPrice(
                  originalDelivery.id,
                  item.barangId,
                  originalItem?.price ?? 0,
                  originalDelivery.suratJalan?.number
                );
                break;
              }

              if (price <= 0) {
                price = await getHistoricalInventoryPrice(item.barangId);
              }
            }
          }

          if (!Number.isFinite(price) || price <= 0) continue;

          priceCandidates.push({
            outletId: transfer.outletId,
            barangId: item.barangId,
            price,
            date: transfer.transferDate,
            id: item.id,
            documentNumber: transfer.number,
            supplierId: null,
            supplier: null,
            source: "OutletTransferItem.unitPrice",
          });
        }
      }
    }

    // Ambil satu transaksi masuk paling baru untuk setiap outlet + barang.
    priceCandidates.sort((a, b) => {
      const dateDiff = b.date.getTime() - a.date.getTime();
      if (dateDiff !== 0) return dateDiff;
      return b.id - a.id;
    });

    const latestPriceByOutletBarang =
      new Map<string, LatestPriceInfo>();

    for (const item of priceCandidates) {
      const key = `${item.outletId}-${item.barangId}`;
      if (latestPriceByOutletBarang.has(key)) continue;

      latestPriceByOutletBarang.set(key, {
        barangId: item.barangId,
        outletId: item.outletId,
        latestPurchasePrice: item.price,
        latestPurchasePriceFormatted: formatRupiah(item.price),
        latestTransactionDate: item.date,
        latestReceiptNumber: item.documentNumber,
        latestSupplierId: item.supplierId,
        latestSupplier: item.supplier,
        source: item.source,
        hasTransaction: true,
      });
    }

    // =====================================================
    // 8. OUTLET BARANG MASTER PRICE
    // =====================================================

    const outletBarangList =
      stocks.length > 0
        ? await prisma.outletBarang.findMany({
            where: {
              OR: stocks.map((stock) => ({
                outletId: stock.outletId,
                barangId: stock.barangId,
              })),
            },
            select: {
              id: true,
              outletId: true,
              barangId: true,
              harga: true,
              aktif: true,
            },
          })
        : [];

    const outletBarangPriceByKey =
      new Map<string, number | null>();

    for (const outletBarang of outletBarangList) {
      const key =
        `${outletBarang.outletId}-${outletBarang.barangId}`;

      const rawHarga =
        outletBarang.harga === null ||
        outletBarang.harga === undefined
          ? null
          : Number(outletBarang.harga);

      const safeHarga =
        rawHarga !== null &&
        Number.isFinite(rawHarga)
          ? rawHarga
          : null;

      outletBarangPriceByKey.set(key, safeHarga);
    }

    // =====================================================
    // 9. STOCK OPNAME HISTORY
    // =====================================================

    const opnameWhere: {
      outletId?: number;
    } = {};

    if (outletId !== null) {
      opnameWhere.outletId = outletId;
    }

    const opnameList = await prisma.stockOpname.findMany({
      where: opnameWhere,
      orderBy: [
        { date: "desc" },
        { id: "desc" },
      ],
      select: {
        id: true,
        code: true,
        outletId: true,
        date: true,
        status: true,
        createdAt: true,
        approvedBy: true,
        outlet: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },
        items: {
          select: {
            id: true,
            barangId: true,
            systemQty: true,
            physicalQty: true,
            difference: true,
            note: true,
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
        },
      },
    });

    type OpnameHistoryItem = {
      opnameId: number;
      code: string;
      outletId: number;
      date: Date;
      status: string;
      createdAt: Date;
      approvedBy: number | null;
      systemQty: number;
      physicalQty: number;
      difference: number;
      note: string | null;
      barang: {
        id: number;
        code: string;
        name: string;
        category: string | null;
        unit: string;
        baseUnit: string | null;
        conversionRate: number;
      } | null;
    };

    const opnameHistoryByBarang =
      new Map<string, OpnameHistoryItem[]>();

    for (const opname of opnameList) {
      for (const item of opname.items) {
        const key = `${opname.outletId}-${item.barangId}`;
        const history = opnameHistoryByBarang.get(key) || [];

        const rawRate = Number(
          item.barang?.conversionRate ?? 1
        );

        const safeRate =
          Number.isFinite(rawRate) && rawRate > 0
            ? rawRate
            : 1;

        history.push({
          opnameId: opname.id,
          code: opname.code,
          outletId: opname.outletId!,
          date: opname.date,
          status: String(opname.status),
          createdAt: opname.createdAt,
          approvedBy: opname.approvedBy ?? null,

          // Riwayat opname disimpan dan dibaca
          // menggunakan satuan utama Barang.unit.
          systemQty: getSafeNumber(item.systemQty),
          physicalQty: getSafeNumber(item.physicalQty),
          difference: getSafeNumber(item.difference),

          note: item.note ?? null,

          barang: item.barang
            ? {
                id: item.barang.id,
                code: item.barang.code,
                name: item.barang.name,
                category: item.barang.category ?? null,
                unit: item.barang.unit,
                baseUnit: item.barang.baseUnit,
                conversionRate: safeRate,
              }
            : null,
        });

        opnameHistoryByBarang.set(key, history);
      }
    }

    // =====================================================
    // 10. GABUNGKAN STOCK + HARGA + OPNAME
    // =====================================================

    const data = stocks.map((stock) => {
      const key = `${stock.outletId}-${stock.barangId}`;

      const opnameHistory =
        opnameHistoryByBarang.get(key) || [];

      const lastOpname =
        opnameHistory.length > 0
          ? opnameHistory[0]
          : null;

      const barang = stock.barang as BarangUnitInfo;

      const category =
        String(barang.category ?? "").trim() || null;

      const mainUnit = getMainUnit(barang);
      const baseUnit = getBaseUnit(barang);
      const conversionRate = getConversionRate(barang);

      /*
       * PENTING:
       * stockQty selalu dibaca langsung dari OutletStock.stock.
       * Tidak dikalikan conversionRate.
       */
      const stockQty = getSafeNumber(stock.stock);

      const converted = calculateConvertedStock(
        stockQty,
        barang
      );

      const minimumStock = getSafeNumber(
        stock.minimumStock
      );

      const minimumConvertedQty =
        minimumStock * conversionRate;

      // ---------------------------------------------------
      // HARGA OUTLET
      // ---------------------------------------------------

      const transactionPrice =
        latestPriceByOutletBarang.get(key);

      const outletMasterPrice =
        outletBarangPriceByKey.get(key);

      let price: LatestPriceInfo;

      if (transactionPrice) {
        price = transactionPrice;
      } else if (
        outletMasterPrice !== undefined &&
        outletMasterPrice !== null
      ) {
        price = {
          barangId: stock.barangId,
          outletId: stock.outletId,
          latestPurchasePrice: outletMasterPrice,
          latestPurchasePriceFormatted:
            formatRupiah(outletMasterPrice),
          latestTransactionDate: null,
          latestReceiptNumber: null,
          latestSupplierId: null,
          latestSupplier: null,
          source: "OutletBarang.harga",
          hasTransaction: false,
        };
      } else {
        price = {
          barangId: stock.barangId,
          outletId: stock.outletId,
          latestPurchasePrice: null,
          latestPurchasePriceFormatted: null,
          latestTransactionDate: null,
          latestReceiptNumber: null,
          latestSupplierId: null,
          latestSupplier: null,
          source: "NO_PRICE",
          hasTransaction: false,
        };
      }

      const masterPurchasePrice = getSafeNumber(
        stock.barang.purchasePrice
      );

      return {
        ...stock,

        // =================================================
        // STOCK UTAMA
        // Selalu dalam Barang.unit.
        // =================================================

        stock: stockQty,
        minimumStock,
        averageCost: getSafeNumber(stock.averageCost),

        barang: {
          ...stock.barang,

          category,

          unit: stock.barang.unit,
          baseUnit,
          conversionRate,
          displayUnit: mainUnit,
          conversionLabel: converted.conversionLabel,

          // Stock utama, tidak dikonversi.
          stockDisplayQty: stockQty,
          stockDisplayUnit: mainUnit,

          // Konversi hanya informasi tambahan.
          convertedStockQty: converted.convertedQty,
          convertedStockUnit: converted.convertedUnit,

          minimumStockDisplayQty: minimumStock,
          minimumStockDisplayUnit: mainUnit,

          minimumStockConvertedQty:
            minimumConvertedQty,

          minimumStockConvertedUnit: baseUnit,
        },

        category,

        price: {
          latestPurchasePrice: price.latestPurchasePrice,
          latestPurchasePriceFormatted:
            price.latestPurchasePriceFormatted,
          latestTransactionDate:
            price.latestTransactionDate,
          latestReceiptNumber: price.latestReceiptNumber,
          latestSupplierId: price.latestSupplierId,
          latestSupplier: price.latestSupplier,
          source: price.source,
          hasTransaction: price.hasTransaction,
          masterPurchasePrice,
          masterPurchasePriceFormatted:
            formatRupiah(masterPurchasePrice),
        },

        // =================================================
        // DISPLAY UTAMA
        // =================================================

        displayQty: stockQty,
        displayUnit: mainUnit,

        // =================================================
        // HASIL KONVERSI
        // =================================================

        convertedStockQty: converted.convertedQty,
        convertedStockUnit: converted.convertedUnit,

        /*
         * PERBAIKAN:
         * baseQty sekarang benar-benar menggunakan
         * kuantitas dalam Barang.baseUnit.
         *
         * Sebelumnya baseQty berisi stockQty yang masih
         * menggunakan Barang.unit. Itu tidak konsisten.
         */
        baseQty: converted.convertedQty,
        baseUnit,
        conversionRate,
        conversionLabel: converted.conversionLabel,

        minimumStockBaseQty: minimumConvertedQty,
        minimumStockDisplayQty: minimumStock,
        minimumStockDisplayUnit: mainUnit,
        minimumStockConvertedQty: minimumConvertedQty,
        minimumStockConvertedUnit: baseUnit,

        lastOpname,
        opnameHistory,
      };
    });

    // =====================================================
    // 11. PRICE SUMMARY
    // =====================================================

    const itemsWithLatestPrice = data.filter(
      (item) => item.price?.latestPurchasePrice !== null
    ).length;

    const itemsWithTransactionPrice = data.filter(
      (item) =>
        item.price?.hasTransaction === true
    ).length;

    const itemsWithOutletMasterPrice = data.filter(
      (item) => item.price?.source === "OutletBarang.harga"
    ).length;

    const itemsWithoutLatestPrice = data.filter(
      (item) => item.price?.latestPurchasePrice === null
    ).length;

    // =====================================================
    // 12. STOCK SUMMARY
    // =====================================================

    const totalStockQty = data.reduce(
      (total, item) =>
        total + getSafeNumber(item.stock),
      0
    );

    const totalConvertedStockQty = data.reduce(
      (total, item) =>
        total + getSafeNumber(item.convertedStockQty),
      0
    );

    const itemsWithOpname = data.filter(
      (item) => item.lastOpname !== null
    ).length;

    const itemsWithoutOpname =
      data.length - itemsWithOpname;

    // =====================================================
    // 13. OPNAME SUMMARY
    // =====================================================

    const approvedOpnameCount = opnameList.filter(
      (item) =>
        String(item.status).toUpperCase() === "APPROVED"
    ).length;

    const pendingOpnameCount = opnameList.filter(
      (item) =>
        ["COUNTING", "PENDING", "WAITING"].includes(
          String(item.status).toUpperCase()
        )
    ).length;

    // =====================================================
    // 14. CATEGORY SUMMARY
    // =====================================================

    const categories = Array.from(
      new Set(
        data
          .map((item) => item.category)
          .filter(
            (category): category is string =>
              Boolean(category)
          )
      )
    ).sort((a, b) => a.localeCompare(b, "id-ID"));

    const categorySummary = categories.map((category) => {
      const categoryItems = data.filter(
        (item) => item.category === category
      );

      return {
        category,
        itemCount: categoryItems.length,

        totalStockQty: categoryItems.reduce(
          (total, item) =>
            total + getSafeNumber(item.stock),
          0
        ),

        totalConvertedStockQty: categoryItems.reduce(
          (total, item) =>
            total + getSafeNumber(item.convertedStockQty),
          0
        ),
      };
    });

    // =====================================================
    // 15. RESPONSE
    // =====================================================

    return NextResponse.json({
      success: true,

      scope: {
        role,
        outletId,
        locked: outletLocked,
        canViewAll: centralRole,
        canFilterOutlet: centralRole,
        outletSource: outletScopedRole
          ? "user.outletId"
          : "query-or-all",
        queryOutletId: outletIdParam,
      },

      user: {
        id: user.id,
        username: user.username,
        fullname: user.fullname,
        role,
        outletId: user.outletId,
        outlet: user.outlet,
      },

      selected: {
        outlet: selectedOutlet,
      },

      data,

      categoryTable: {
        source: "Barang.category",
        totalCategories: categories.length,
        categories,
        summary: categorySummary,
      },

      priceTable: {
        source: [
          "OutletReceiptItem.price",
          "DeliveryItem.price",
          "OutletTransferItem.unitPrice",
        ],
        fallbackSource: "OutletBarang.harga",
        dateSource: [
          "OutletPurchase.purchaseDate",
          "Delivery.deliveryDate",
          "OutletTransfer.transferDate",
        ],
        order:
          "transactionDate DESC, transactionItem.id DESC",
        lookupKey: "outletId + barangId",
        description:
          "Harga terakhir dipilih dari PURCHASE, DELIVERY, dan TRANSFER berdasarkan tanggal transaksi masing-masing. Jika belum ada transaksi masuk, digunakan OutletBarang.harga.",
        itemsWithLatestPrice,
        itemsWithTransactionPrice,
        itemsWithOutletMasterPrice,
        itemsWithoutLatestPrice,
        fallbackMasterPrice: "OutletBarang.harga",
        barangPurchasePriceUsedAsFallback: false,
      },

      summary: {
        totalStockItems: data.length,
        totalStockQty,
        totalConvertedStockQty,
        itemsWithOpname,
        itemsWithoutOpname,
        opnameLoaded: opnameList.length,
        approvedOpnameCount,
        pendingOpnameCount,
        itemsWithLatestPrice,
        itemsWithTransactionPrice,
        itemsWithOutletMasterPrice,
        itemsWithoutLatestPrice,
        latestPriceTransactionsLoaded:
          priceCandidates.length,
        outletBarangPriceMappingsLoaded:
          outletBarangList.length,
        totalCategories: categories.length,
      },

      meta: {
        totalStockItems: data.length,
        totalStockQty,
        totalConvertedStockQty,
        itemsWithOpname,
        itemsWithoutOpname,
        opnameLoaded: opnameList.length,
        approvedOpnameCount,
        pendingOpnameCount,

        category: {
          source: "Barang.category",
          type: "scalar",
          relation: false,
          description:
            "Kategori barang berasal langsung dari field Barang.category.",
          totalCategories: categories.length,
          categories,
        },

        price: {
          source: [
            "OutletReceiptItem.price",
            "DeliveryItem.price",
            "OutletTransferItem.unitPrice",
          ],
          transactionSource: [
            "PURCHASE-000",
            "DELIVERY-000",
            "TRANSFER-000",
          ],
          dateField: [
            "OutletPurchase.purchaseDate",
            "Delivery.deliveryDate",
            "OutletTransfer.transferDate",
          ],
          lookupKey: "outletId + barangId",
          latestPriceRule:
            "Harga transaksi barang masuk paling baru dipilih dari PURCHASE, DELIVERY, dan TRANSFER berdasarkan tanggal transaksi masing-masing. Harga dan subtotal mengikuti aturan API outlet/laporan/barang-masuk.",
          outletMasterFallback: "OutletBarang.harga",
          barangPurchasePriceFallback: false,
          transactionPriceIsAuthoritative: true,
          fallbackOrder: [
            "OutletReceiptItem.price",
            "DeliveryItem.price / StockCard.unitPrice",
            "OutletTransferItem.unitPrice",
            "OutletBarang.harga",
            "NO_PRICE",
          ],
        },

        stockSource: "OutletStock.stock",
        stockLocked: true,

        opnameIsInformational: true,
        adjustmentRequiresApproval: true,

        mainUnitSource: "Barang.unit",
        conversionSource: "Barang.conversionRate",
        convertedUnitSource: "Barang.baseUnit",

        unitSystem: {
          mainUnit: "Barang.unit",
          convertedUnit: "Barang.baseUnit",
          conversionRate: "Barang.conversionRate",
          rule:
            "Stock utama, Stock Opname systemQty, physicalQty, dan difference menggunakan Barang.unit. Hasil perkalian conversionRate hanya informasi tambahan dalam Barang.baseUnit.",
          stockFieldUnit: "Barang.unit",
          displayQtyUnit: "Barang.unit",
          baseQtyUnit: "Barang.baseUnit",
          convertedStockQtyUnit: "Barang.baseUnit",
        },

        accessRule: {
          ADMIN:
            "Bisa melihat semua outlet dan filter outlet.",
          MANAGER:
            "Bisa melihat semua outlet dan filter outlet.",
          OUTLET_ADMIN:
            "Hanya bisa melihat outlet miliknya. outletId dari URL diabaikan.",
          ADMIN_OUTLET:
            "Hanya bisa melihat outlet miliknya. outletId dari URL diabaikan.",
          STAFF_OUTLET:
            "Hanya bisa melihat outlet miliknya. outletId dari URL diabaikan.",
        },

        security: {
          outletScopedAuthority: "user.outletId",
          outletAdminAuthority: "user.outletId",
          staffOutletAuthority: "user.outletId",
          queryOutletIdTrusted: false,
          outletAdminCanOverrideOutletId: false,
          staffOutletCanOverrideOutletId: false,
          endpointReadOnly: true,
          outletRelationRequired: true,
          outletRelationMustMatchOutletId: true,
          outletAdminOutletMustBeActive: true,
          staffOutletOutletMustBeActive: true,
        },
      },
    });
  } catch (error: any) {
    console.error("GET OUTLET STOCK ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message:
          error?.message || "Gagal mengambil stock outlet",
      },
      { status: 500 }
    );
  }
}
