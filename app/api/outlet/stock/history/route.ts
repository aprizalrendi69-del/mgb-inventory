
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";

type HistoryDirection = "IN" | "OUT";

type PriceSource =
  | "OUTLET_RECEIPT"
  | "MANUFACTURE_OUTPUT"
  | "OUTLET_ADJUSTMENT"
  | "OUTLET_BARANG"
  | "BARANG_MASTER"
  | null;

type BarangUnitInfo = {
  id: number;
  code: string;
  name: string;
  unit: string;
  baseUnit: string | null;
  conversionRate: number;
  barcode: string | null;
};

type HistoryRow = {
  id: string;
  date: Date;
  type: string;
  direction: HistoryDirection;
  number: string | null;
  outletId: number | null;
  barangId: number;
  qty: number;
  transactionQty: number | null;
  transactionUnit: string | null;
  stockBefore: number | null;
  stockAfter: number | null;
  status: string | null;
  description: string | null;
  source: string;
  price?: number | null;
};

type PriceSnapshot = {
  price: number;
  date: Date;
  source: Exclude<PriceSource, null>;
  referenceId: number;
};

type OutletInfo = {
  id: number;
  code: string;
  name: string;
  active: boolean;
};

function getConversionRate(barang: BarangUnitInfo): number {
  const rate = Number(barang.conversionRate);
  return Number.isFinite(rate) && rate > 0 ? rate : 1;
}

function getTransactionUnit(barang: BarangUnitInfo): string {
  return barang.unit?.trim() || barang.baseUnit?.trim() || "";
}

function getBaseUnit(barang: BarangUnitInfo): string {
  return barang.baseUnit?.trim() || barang.unit?.trim() || "";
}

function toBaseQty(qty: number, barang: BarangUnitInfo): number {
  const value = Number(qty);
  if (!Number.isFinite(value)) return 0;
  return value * getConversionRate(barang);
}

function fromBaseQty(qty: number, barang: BarangUnitInfo): number {
  const value = Number(qty);
  if (!Number.isFinite(value)) return 0;
  return value / getConversionRate(barang);
}

function roundQty(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000;
}

function roundPrice(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function baseUnitPriceToTransactionUnitPrice(
  price: number,
  barang: BarangUnitInfo
): number {
  const value = Number(price);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return roundPrice(value * getConversionRate(barang));
}

function makePriceKey(outletId: number | null, barangId: number): string {
  return `${outletId ?? "NULL"}:${barangId}`;
}

function isValidPrice(value: unknown): boolean {
  const price = Number(value);
  return Number.isFinite(price) && price > 0;
}

function getPriceSourcePriority(source: Exclude<PriceSource, null>): number {
  switch (source) {
    case "OUTLET_RECEIPT":
      return 3;
    case "MANUFACTURE_OUTPUT":
      return 2;
    case "OUTLET_ADJUSTMENT":
      return 1;
    default:
      return 0;
  }
}

function setLatestPrice(
  map: Map<string, PriceSnapshot>,
  outletId: number | null,
  barangId: number,
  price: number,
  date: Date,
  source: Exclude<PriceSource, null>,
  referenceId: number
) {
  if (!isValidPrice(price)) return;
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return;

  const key = makePriceKey(outletId, barangId);

  const next: PriceSnapshot = {
    price: roundPrice(Number(price)),
    date,
    source,
    referenceId,
  };

  const existing = map.get(key);

  if (!existing) {
    map.set(key, next);
    return;
  }

  const nextTime = next.date.getTime();
  const existingTime = existing.date.getTime();

  if (nextTime > existingTime) {
    map.set(key, next);
    return;
  }

  if (nextTime < existingTime) return;

  if (next.referenceId > existing.referenceId) {
    map.set(key, next);
    return;
  }

  if (
    next.referenceId === existing.referenceId &&
    getPriceSourcePriority(next.source) >
      getPriceSourcePriority(existing.source)
  ) {
    map.set(key, next);
  }
}

function normalizeFilter(value: string | null): string | null {
  if (value === null) return null;

  const normalized = value.trim().toUpperCase();

  if (!normalized || normalized === "ALL") return null;

  return normalized;
}

function isApproved(value: unknown): boolean {
  return String(value ?? "").trim().toUpperCase() === "APPROVED";
}

function isReceivedTransferStatus(value: unknown): boolean {
  return ["PARTIAL", "RECEIVED"].includes(
    String(value ?? "").trim().toUpperCase()
  );
}

function isVoidedStatus(value: unknown): boolean {
  return ["VOID", "VOIDED", "CANCELLED", "CANCELED"].includes(
    String(value ?? "").trim().toUpperCase()
  );
}

function isValidDate(value: Date): boolean {
  return value instanceof Date && Number.isFinite(value.getTime());
}

export async function GET(req: NextRequest) {
  try {
    // =====================================================
    // 1. SESSION
    // =====================================================

    const cookieStore = await cookies();

    const session =
      cookieStore.get("erp-session") ||
      cookieStore.get("session");

    if (!session?.value) {
      return NextResponse.json(
        { success: false, message: "Tidak login" },
        { status: 401 }
      );
    }

    let sessionData: any;

    try {
      sessionData = JSON.parse(session.value);
    } catch {
      return NextResponse.json(
        { success: false, message: "Session tidak valid" },
        { status: 401 }
      );
    }

    const userId = Number(sessionData?.id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return NextResponse.json(
        { success: false, message: "Session tidak valid" },
        { status: 401 }
      );
    }

    // =====================================================
    // 2. USER DAN ROLE
    // =====================================================

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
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
        { success: false, message: "User tidak ditemukan" },
        { status: 404 }
      );
    }

    if (!user.active) {
      return NextResponse.json(
        { success: false, message: "User tidak aktif" },
        { status: 403 }
      );
    }

    const allowedRoles = ["ADMIN", "MANAGER", "OUTLET_ADMIN"];

    if (!allowedRoles.includes(user.role)) {
      return NextResponse.json(
        {
          success: false,
          message: "Anda tidak memiliki akses history stock outlet",
        },
        { status: 403 }
      );
    }

    // =====================================================
    // 3. QUERY PARAMETER
    // =====================================================

    const { searchParams } = new URL(req.url);

    const outletIdParam = searchParams.get("outletId");
    const barangIdParam = searchParams.get("barangId");
    const limitParam = searchParams.get("limit");

    const directionFilter = normalizeFilter(
      searchParams.get("direction")
    );

    const typeFilter = normalizeFilter(searchParams.get("type"));
    const statusFilter = normalizeFilter(searchParams.get("status"));

    const scopeParam = searchParams.get("scope");
    const includeAll = searchParams.get("includeAll");
    const includeAllSources = searchParams.get("includeAllSources");
    const includeAllTypes = searchParams.get("includeAllTypes");

    let barangId: number | null = null;

    if (barangIdParam !== null) {
      const parsed = Number(barangIdParam);

      if (!Number.isInteger(parsed) || parsed <= 0) {
        return NextResponse.json(
          { success: false, message: "Barang ID tidak valid" },
          { status: 400 }
        );
      }

      barangId = parsed;
    }

    let limit = 500;

    if (limitParam !== null) {
      const parsed = Number(limitParam);

      if (!Number.isInteger(parsed) || parsed <= 0) {
        return NextResponse.json(
          { success: false, message: "Limit tidak valid" },
          { status: 400 }
        );
      }

      limit = Math.min(parsed, 10000);
    }

    if (
      directionFilter !== null &&
      directionFilter !== "IN" &&
      directionFilter !== "OUT"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Direction tidak valid. Gunakan IN, OUT, atau ALL",
        },
        { status: 400 }
      );
    }

    // =====================================================
    // 4. OUTLET SCOPE
    // =====================================================

    let outletId: number | null = null;

    if (user.role === "OUTLET_ADMIN") {
      // OUTLET_ADMIN selalu mengikuti outlet dari database.
      // Parameter outletId dari browser tidak boleh mengambil
      // data outlet lain.
      if (
        !user.outletId ||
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

      outletId = user.outletId;
    }

    if (user.role === "ADMIN" || user.role === "MANAGER") {
      if (outletIdParam !== null) {
        const parsed = Number(outletIdParam);

        if (!Number.isInteger(parsed) || parsed <= 0) {
          return NextResponse.json(
            { success: false, message: "Outlet ID tidak valid" },
            { status: 400 }
          );
        }

        outletId = parsed;
      }
    }

    let selectedOutlet: OutletInfo | null = null;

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
          { success: false, message: "Outlet tidak ditemukan" },
          { status: 404 }
        );
      }

      if (!selectedOutlet.active) {
        return NextResponse.json(
          { success: false, message: "Outlet sedang tidak aktif" },
          { status: 400 }
        );
      }
    }

    // Semua outlet diperlukan untuk pemetaan warehouse StockCard.
    // Outlet tidak aktif tetap disertakan agar transaksi historis
    // outlet lama tidak hilang dari laporan ADMIN/MANAGER.
    const outletsForWarehouse: OutletInfo[] =
      outletId !== null && selectedOutlet
        ? [selectedOutlet]
        : await prisma.outlet.findMany({
            select: {
              id: true,
              code: true,
              name: true,
              active: true,
            },
          });

    const outletById = new Map(
      outletsForWarehouse.map((outlet) => [outlet.id, outlet])
    );

    const outletIdByWarehouse = new Map<string, number>();

    for (const outlet of outletsForWarehouse) {
      if (!outlet.code?.trim()) continue;

      outletIdByWarehouse.set(
        `OUTLET:${outlet.code.trim()}`,
        outlet.id
      );
    }

    const outletWarehouseKeys = Array.from(
      outletIdByWarehouse.keys()
    );

    // =====================================================
    // 5. VALIDATE BARANG
    // =====================================================

    let selectedBarang: BarangUnitInfo | null = null;

    if (barangId !== null) {
      selectedBarang = await prisma.barang.findUnique({
        where: { id: barangId },
        select: {
          id: true,
          code: true,
          name: true,
          unit: true,
          baseUnit: true,
          conversionRate: true,
          barcode: true,
        },
      });

      if (!selectedBarang) {
        return NextResponse.json(
          { success: false, message: "Barang tidak ditemukan" },
          { status: 404 }
        );
      }
    }

    // =====================================================
    // 6. HISTORY ARRAY
    // =====================================================

    const history: HistoryRow[] = [];

    // =====================================================
    // 7. OUTLET RECEIPT
    // Supplier -> Outlet
    // =====================================================

    const shouldLoadReceipt =
      !typeFilter || typeFilter === "OUTLET_RECEIPT";

    const receiptWhere: any = {
      receipt: {
        purchase: {
          status: "RECEIVED",
        },
      },
    };

    if (outletId !== null) {
      receiptWhere.receipt.outletId = outletId;
    }

    if (barangId !== null) {
      receiptWhere.barangId = barangId;
    }

    const receiptItems = shouldLoadReceipt
      ? await prisma.outletReceiptItem.findMany({
          where: receiptWhere,
          select: {
            id: true,
            barangId: true,
            qty: true,
            price: true,
            receipt: {
              select: {
                id: true,
                number: true,
                receiptDate: true,
                remarks: true,
                purchase: {
                  select: {
                    id: true,
                    number: true,
                    status: true,
                  },
                },
                outlet: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                  },
                },
                supplier: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                  },
                },
              },
            },
            barang: {
              select: {
                id: true,
                code: true,
                name: true,
                unit: true,
                baseUnit: true,
                conversionRate: true,
                barcode: true,
              },
            },
          },
          orderBy: {
            receipt: {
              receiptDate: "desc",
            },
          },
        })
      : [];

    for (const item of receiptItems) {
      if (
        String(item.receipt.purchase.status).toUpperCase() !==
        "RECEIVED"
      ) {
        continue;
      }

      const barang = item.barang as BarangUnitInfo;
      const transactionQty = Number(item.qty);
      const baseQty = toBaseQty(transactionQty, barang);

      if (baseQty <= 0) continue;

      history.push({
        id: `OUTLET_RECEIPT-${item.id}`,
        date: item.receipt.receiptDate,
        type: "OUTLET_RECEIPT",
        direction: "IN",
        number: item.receipt.number,
        outletId: item.receipt.outlet.id,
        barangId: item.barangId,
        qty: baseQty,
        transactionQty,
        transactionUnit: getTransactionUnit(barang),
        stockBefore: null,
        stockAfter: null,
        status: "RECEIVED",
        description: item.receipt.supplier
          ? `Barang masuk dari supplier ${item.receipt.supplier.name}`
          : "Barang masuk dari supplier",
        source: "OutletReceiptItem",
        price: isValidPrice(item.price)
          ? roundPrice(Number(item.price))
          : null,
      });
    }

    // =====================================================
    // 8. TRANSFER PUSAT / OUTLET -> OUTLET
    // Gudang Pusat atau Outlet asal -> Outlet tujuan
    // =====================================================

    const shouldLoadTransferIn =
      !typeFilter || typeFilter === "TRANSFER_IN";

    const shouldLoadOutletTransferOut =
      !typeFilter || typeFilter === "TRANSFER_OUT";

    const transferWhere: any = {};

    if (outletId !== null) {
      transferWhere.transfer = { outletId };
    }

    if (barangId !== null) {
      transferWhere.barangId = barangId;
    }

    const transferItems = shouldLoadTransferIn
      ? await prisma.outletTransferItem.findMany({
          where: transferWhere,
          select: {
            id: true,
            barangId: true,
            qty: true,
            receivedQty: true,
            voided: true,
            voidedQty: true,
            transfer: {
              select: {
                id: true,
                number: true,
                sourceOutletId: true,
                transferDate: true,
                status: true,
                remarks: true,
                sourceOutlet: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                  },
                },
                outlet: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                  },
                },
              },
            },
            barang: {
              select: {
                id: true,
                code: true,
                name: true,
                unit: true,
                baseUnit: true,
                conversionRate: true,
                barcode: true,
              },
            },
          },
          orderBy: {
            transfer: {
              transferDate: "desc",
            },
          },
        })
      : [];

    for (const item of transferItems) {
      if (item.voided) continue;

      if (!isReceivedTransferStatus(item.transfer.status)) {
        continue;
      }

      const receivedQty = Number(item.receivedQty);

      // Jangan menggunakan qty kirim.
      // Yang masuk ke stok outlet hanya receivedQty.
      if (!Number.isFinite(receivedQty) || receivedQty <= 0) {
        continue;
      }

      const barang = item.barang as BarangUnitInfo;
      const baseQty = toBaseQty(receivedQty, barang);

      if (baseQty <= 0) continue;

      const sourceName =
        item.transfer.sourceOutlet?.name || "Gudang Pusat";

      history.push({
        id: `TRANSFER-${item.id}`,
        date: item.transfer.transferDate,
        type: "TRANSFER_IN",
        direction: "IN",
        number: item.transfer.number,
        outletId: item.transfer.outlet.id,
        barangId: item.barangId,
        qty: baseQty,
        transactionQty: receivedQty,
        transactionUnit: getTransactionUnit(barang),
        stockBefore: null,
        stockAfter: null,
        status: item.transfer.status,
        description: `Barang masuk dari ${sourceName}`,
        source: "OutletTransferItem",
      });
    }

    // -----------------------------------------------------
    // 8A. OUTLET ASAL -> OUTLET TUJUAN (BARANG KELUAR)
    // Pengeluaran terjadi saat transfer dikirim, sehingga
    // gunakan qty dokumen transfer (dikurangi void parsial).
    // Tanggal selalu transfer.transferDate, bukan createdAt.
    // -----------------------------------------------------

    const outletTransferOutWhere: any = {
      transfer: {
        sourceOutletId: outletId !== null ? outletId : { not: null },
      },
    };

    if (barangId !== null) {
      outletTransferOutWhere.barangId = barangId;
    }

    const outletTransferOutItems = shouldLoadOutletTransferOut
      ? await prisma.outletTransferItem.findMany({
          where: outletTransferOutWhere,
          select: {
            id: true,
            barangId: true,
            qty: true,
            voided: true,
            voidedQty: true,
            transfer: {
              select: {
                id: true,
                number: true,
                sourceOutletId: true,
                outletId: true,
                transferDate: true,
                status: true,
                sourceOutlet: {
                  select: { id: true, code: true, name: true },
                },
                outlet: {
                  select: { id: true, code: true, name: true },
                },
              },
            },
            barang: {
              select: {
                id: true,
                code: true,
                name: true,
                unit: true,
                baseUnit: true,
                conversionRate: true,
                barcode: true,
              },
            },
          },
          orderBy: { transfer: { transferDate: "desc" } },
        })
      : [];

    for (const item of outletTransferOutItems) {
      const sourceOutlet = item.transfer.sourceOutlet;
      if (!sourceOutlet) continue;
      if (outletId !== null && sourceOutlet.id !== outletId) continue;
      if (item.transfer.outletId === sourceOutlet.id) continue;

      const status = String(item.transfer.status ?? "")
        .trim()
        .toUpperCase();
      if (["VOID", "VOIDED", "CANCELLED", "CANCELED"].includes(status)) {
        continue;
      }

      const originalQty = Number(item.qty);
      const voidedQty = item.voided
        ? Math.max(Number(item.voidedQty) || 0, originalQty)
        : Math.max(0, Number(item.voidedQty) || 0);
      const outgoingQty = Math.max(0, originalQty - voidedQty);
      if (!Number.isFinite(outgoingQty) || outgoingQty <= 0) continue;

      const barang = item.barang as BarangUnitInfo;
      const baseQty = toBaseQty(outgoingQty, barang);
      if (baseQty <= 0) continue;

      history.push({
        id: `TRANSFER-OUT-${item.id}`,
        date: item.transfer.transferDate,
        type: "TRANSFER_OUT",
        direction: "OUT",
        number: item.transfer.number,
        outletId: sourceOutlet.id,
        barangId: item.barangId,
        qty: baseQty,
        transactionQty: outgoingQty,
        transactionUnit: getTransactionUnit(barang),
        stockBefore: null,
        stockAfter: null,
        status: item.transfer.status,
        description: `Barang keluar ke ${item.transfer.outlet.name}`,
        source: "OutletTransferItem",
      });
    }

    // =====================================================
    // 9. OUTLET -> GUDANG PUSAT
    // OutletWarehouseTransferItem
    // =====================================================

    const shouldLoadTransferOut =
      !typeFilter || typeFilter === "TRANSFER_OUT_TO_MAIN";

    const warehouseTransferWhere: any = {};

    if (outletId !== null) {
      warehouseTransferWhere.transfer = { outletId };
    }

    if (barangId !== null) {
      warehouseTransferWhere.barangId = barangId;
    }

    const warehouseTransferItems = shouldLoadTransferOut
      ? await prisma.outletWarehouseTransferItem.findMany({
          where: warehouseTransferWhere,
          select: {
            id: true,
            barangId: true,
            qty: true,
            receivedQty: true,
            transfer: {
              select: {
                id: true,
                number: true,
                outletId: true,
                transferDate: true,
                status: true,
                receivedAt: true,
                outlet: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                  },
                },
              },
            },
            barang: {
              select: {
                id: true,
                code: true,
                name: true,
                unit: true,
                baseUnit: true,
                conversionRate: true,
                barcode: true,
              },
            },
          },
          orderBy: {
            transfer: {
              transferDate: "desc",
            },
          },
        })
      : [];

    for (const item of warehouseTransferItems) {
      if (!isReceivedTransferStatus(item.transfer.status)) {
        continue;
      }

      // receivedQty = jumlah yang benar-benar diterima Gudang Pusat.
      // Qty yang baru dikirim tetapi belum diterima tidak dihitung
      // sebagai pengeluaran stok outlet.
      const receivedQty = Number(item.receivedQty);

      if (!Number.isFinite(receivedQty) || receivedQty <= 0) {
        continue;
      }

      const barang = item.barang as BarangUnitInfo;
      const baseQty = toBaseQty(receivedQty, barang);

      if (baseQty <= 0) continue;

      history.push({
        id: `WAREHOUSE-TRANSFER-OUT-${item.id}`,
        date: item.transfer.transferDate,
        type: "TRANSFER_OUT_TO_MAIN",
        direction: "OUT",
        number: item.transfer.number,
        outletId: item.transfer.outletId,
        barangId: item.barangId,
        qty: baseQty,
        transactionQty: receivedQty,
        transactionUnit: getTransactionUnit(barang),
        stockBefore: null,
        stockAfter: null,
        status: item.transfer.status,
        description: "Barang keluar menuju Gudang Pusat",
        source: "OutletWarehouseTransferItem",
      });
    }

    // =====================================================
    // 10. STOCK CARD OUTLET
    // POS_OUT, MANUFACTURE_CONSUME, MANUFACTURE_OUTPUT
    //
    // PENTING:
    // StockCard tidak memiliki outletId.
    // Karena itu wajib filter berdasarkan warehouse:
    // OUTLET:<kode outlet>
    // =====================================================

    const stockCardTypes = [
      "POS_OUT",
      "MANUFACTURE_CONSUME",
      "MANUFACTURE_OUTPUT",
    ];

    const shouldLoadStockCard =
      (!typeFilter || stockCardTypes.includes(typeFilter)) &&
      outletWarehouseKeys.length > 0;

    const stockCardWhere: any = {
      trxType: {
        in:
          typeFilter && stockCardTypes.includes(typeFilter)
            ? [typeFilter]
            : stockCardTypes,
      },
      warehouse: {
        in: outletWarehouseKeys,
      },
    };

    if (barangId !== null) {
      stockCardWhere.barangId = barangId;
    }

    const stockCards = shouldLoadStockCard
      ? await prisma.stockCard.findMany({
          where: stockCardWhere,
          select: {
            id: true,
            barangId: true,
            trxDate: true,
            trxType: true,
            trxNumber: true,
            referenceId: true,
            warehouse: true,
            qtyIn: true,
            qtyOut: true,
            balance: true,
            unitPrice: true,
            totalValue: true,
            note: true,
            barang: {
              select: {
                id: true,
                code: true,
                name: true,
                unit: true,
                baseUnit: true,
                conversionRate: true,
                barcode: true,
              },
            },
          },
          orderBy: {
            trxDate: "desc",
          },
        })
      : [];

    const posNumbers = [
      ...new Set(
        stockCards
          .filter((card) => card.trxType === "POS_OUT")
          .map((card) => card.trxNumber)
          .filter(Boolean)
      ),
    ];

    const manufactureNumbers = [
      ...new Set(
        stockCards
          .filter(
            (card) =>
              card.trxType === "MANUFACTURE_CONSUME" ||
              card.trxType === "MANUFACTURE_OUTPUT"
          )
          .map((card) => card.trxNumber)
          .filter(Boolean)
      ),
    ];

    // =====================================================
    // 10A. POS TRANSACTIONS
    // =====================================================

    const outletSales =
      posNumbers.length > 0
        ? await prisma.outletSale.findMany({
            where: {
              number: {
                in: posNumbers,
              },
              ...(outletId !== null ? { outletId } : {}),
            },
            select: {
              id: true,
              number: true,
              outletId: true,
              saleDate: true,
              status: true,
              voidedAt: true,
              voidReason: true,
              outlet: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                },
              },
            },
          })
        : [];

    const outletSaleMap = new Map(
      outletSales.map((sale) => [sale.number, sale])
    );

    // =====================================================
    // 10B. MANUFACTURE TRANSACTIONS
    // =====================================================

    const manufactureOrders =
      manufactureNumbers.length > 0
        ? await prisma.manufactureOrder.findMany({
            where: {
              number: {
                in: manufactureNumbers,
              },
              outletId: {
                not: null,
              },
              ...(outletId !== null ? { outletId } : {}),
            },
            select: {
              id: true,
              number: true,
              outletId: true,
              plannedQty: true,
              producedQty: true,
              status: true,
              productionDate: true,
              note: true,
              outlet: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                },
              },
              recipe: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  outputQty: true,
                  outputBarang: {
                    select: {
                      id: true,
                      code: true,
                      name: true,
                    },
                  },
                },
              },
            },
          })
        : [];

    const manufactureMap = new Map(
      manufactureOrders.map((order) => [order.number, order])
    );

    // =====================================================
    // 10C. FORMAT STOCK CARD
    // =====================================================

    for (const card of stockCards) {
      const trxType = String(card.trxType || "")
        .trim()
        .toUpperCase();

      const warehouse = String(card.warehouse || "").trim();

      // Validasi ulang hubungan warehouse dengan outlet.
      const warehouseOutletId =
        outletIdByWarehouse.get(warehouse);

      if (warehouseOutletId === undefined) continue;

      // ---------------------------------------------------
      // POS OUT
      // ---------------------------------------------------

      if (trxType === "POS_OUT") {
        const sale = outletSaleMap.get(card.trxNumber);

        if (!sale) continue;

        // Pastikan outlet POS sama dengan outlet warehouse.
        if (sale.outletId !== warehouseOutletId) continue;

        const saleStatus = String(sale.status || "")
          .trim()
          .toUpperCase();

        if (
          sale.voidedAt ||
          isVoidedStatus(saleStatus)
        ) {
          continue;
        }

        const qtyOut = Number(card.qtyOut);

        if (qtyOut <= 0) continue;

        const barang = card.barang as BarangUnitInfo;

        history.push({
          id: `STOCKCARD-POS-${card.id}`,
          // Tanggal laporan mengikuti tanggal transaksi POS.
          date: sale.saleDate,
          type: "POS_OUT",
          direction: "OUT",
          number: card.trxNumber,
          outletId: sale.outletId,
          barangId: card.barangId,
          qty: toBaseQty(qtyOut, barang),
          transactionQty: roundQty(qtyOut),
          transactionUnit: getTransactionUnit(barang),
          stockBefore: null,
          stockAfter: null,
          status: sale.status,
          description: card.note || `Pemakaian POS ${sale.number}`,
          source: "StockCard",
          price: null,
        });

        continue;
      }

      // ---------------------------------------------------
      // MANUFACTURE
      // ---------------------------------------------------

      if (
        trxType !== "MANUFACTURE_CONSUME" &&
        trxType !== "MANUFACTURE_OUTPUT"
      ) {
        continue;
      }

      const order = manufactureMap.get(card.trxNumber);

      if (!order || order.outletId === null) continue;

      // Pastikan warehouse dan manufacture order milik outlet sama.
      if (order.outletId !== warehouseOutletId) continue;

      const barang = card.barang as BarangUnitInfo;

      const legacyBaseStockCard =
        String(card.note ?? "").includes(" • Stock ") &&
        !String(card.note ?? "").includes("(ekuivalen ");

      if (trxType === "MANUFACTURE_CONSUME") {
        const qtyOut = Number(card.qtyOut);

        if (qtyOut <= 0) continue;

        const baseQty = legacyBaseStockCard
          ? qtyOut
          : toBaseQty(qtyOut, barang);

        const transactionQty = legacyBaseStockCard
          ? fromBaseQty(qtyOut, barang)
          : qtyOut;

        history.push({
          id: `STOCKCARD-MANUFACTURE-CONSUME-${card.id}`,
          // Tanggal laporan mengikuti tanggal dokumen produksi.
          date: order.productionDate,
          type: "MANUFACTURE_CONSUME",
          direction: "OUT",
          number: card.trxNumber,
          outletId: order.outletId,
          barangId: card.barangId,
          qty: baseQty,
          transactionQty: roundQty(transactionQty),
          transactionUnit: getTransactionUnit(barang),
          stockBefore: null,
          stockAfter: null,
          status: order.status,
          description:
            card.note ||
            `Konsumsi bahan manufacture ${order.number}`,
          source: "StockCard",
          price: null,
        });

        continue;
      }

      if (trxType === "MANUFACTURE_OUTPUT") {
        const qtyIn = Number(card.qtyIn);

        if (qtyIn <= 0) continue;

        const baseQty = legacyBaseStockCard
          ? qtyIn
          : toBaseQty(qtyIn, barang);

        const transactionQty = legacyBaseStockCard
          ? fromBaseQty(qtyIn, barang)
          : qtyIn;

        const stockCardPrice = Number(card.unitPrice);

        history.push({
          id: `STOCKCARD-MANUFACTURE-OUTPUT-${card.id}`,
          // Tanggal laporan mengikuti tanggal dokumen produksi.
          date: order.productionDate,
          type: "MANUFACTURE_OUTPUT",
          direction: "IN",
          number: card.trxNumber,
          outletId: order.outletId,
          barangId: card.barangId,
          qty: baseQty,
          transactionQty: roundQty(transactionQty),
          transactionUnit: getTransactionUnit(barang),
          stockBefore: null,
          stockAfter: null,
          status: order.status,
          description:
            card.note ||
            `Hasil manufacture ${order.number}`,
          source: "StockCard",
          price: isValidPrice(stockCardPrice)
            ? legacyBaseStockCard
              ? baseUnitPriceToTransactionUnitPrice(
                  stockCardPrice,
                  barang
                )
              : roundPrice(stockCardPrice)
            : null,
        });
      }
    }

    // =====================================================
    // 11. OUTLET STOCK OUT
    // =====================================================

    const shouldLoadStockOut =
      !typeFilter || typeFilter === "STOCK_OUT";

    const stockOutWhere: any = {};

    if (outletId !== null) {
      stockOutWhere.outletId = outletId;
    }

    if (barangId !== null) {
      stockOutWhere.barangId = barangId;
    }

    const stockOuts = shouldLoadStockOut
      ? await prisma.outletStockOut.findMany({
          where: stockOutWhere,
          select: {
            id: true,
            number: true,
            barangId: true,
            trxDate: true,
            type: true,
            status: true,
            qtyProcessed: true,
            wasteQty: true,
            netQty: true,
            unitCost: true,
            totalCost: true,
            note: true,
            outletId: true,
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
                unit: true,
                baseUnit: true,
                conversionRate: true,
                barcode: true,
              },
            },
            user: {
              select: {
                id: true,
                fullname: true,
              },
            },
          },
          orderBy: {
            trxDate: "desc",
          },
        })
      : [];

    for (const item of stockOuts) {
      if (!isApproved(item.status)) continue;

      const transactionQty =
        Number(item.netQty) > 0
          ? Number(item.netQty)
          : Number(item.qtyProcessed);

      if (!Number.isFinite(transactionQty) || transactionQty <= 0) {
        continue;
      }

      const barang = item.barang as BarangUnitInfo;
      const baseQty = toBaseQty(transactionQty, barang);

      if (baseQty <= 0) continue;

      history.push({
        id: `STOCK_OUT-${item.id}`,
        date: item.trxDate,
        type: "STOCK_OUT",
        direction: "OUT",
        number: item.number,
        outletId: item.outletId,
        barangId: item.barangId,
        qty: baseQty,
        transactionQty,
        transactionUnit: getTransactionUnit(barang),
        stockBefore: null,
        stockAfter: null,
        status: "APPROVED",
        description: item.note || `Pemakaian / ${item.type}`,
        source: "OutletStockOut",
        price: null,
      });
    }

    // =====================================================
    // 12. OUTLET ADJUSTMENT
    // =====================================================

    const shouldLoadAdjustment =
      !typeFilter || typeFilter === "OUTLET_ADJUSTMENT";

    const adjustmentItemWhere: any = {
      adjustment: {
        status: "APPROVED",
      },
    };

    if (outletId !== null) {
      adjustmentItemWhere.adjustment.outletId = outletId;
    }

    if (barangId !== null) {
      adjustmentItemWhere.barangId = barangId;
    }

    const adjustmentItems = shouldLoadAdjustment
      ? await prisma.outletAdjustmentItem.findMany({
          where: adjustmentItemWhere,
          select: {
            id: true,
            outletAdjustmentId: true,
            barangId: true,
            qty: true,
            price: true,
            type: true,
            adjustment: {
              select: {
                id: true,
                number: true,
                outletId: true,
                adjustmentDate: true,
                type: true,
                reason: true,
                remarks: true,
                status: true,
                outlet: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                  },
                },
              },
            },
            barang: {
              select: {
                id: true,
                code: true,
                name: true,
                unit: true,
                baseUnit: true,
                conversionRate: true,
                barcode: true,
              },
            },
          },
          orderBy: {
            adjustment: {
              adjustmentDate: "desc",
            },
          },
        })
      : [];

    for (const item of adjustmentItems) {
      if (!isApproved(item.adjustment.status)) continue;

      const transactionQty = Number(item.qty);

      if (!Number.isFinite(transactionQty) || transactionQty <= 0) {
        continue;
      }

      const barang = item.barang as BarangUnitInfo;
      const baseQty = toBaseQty(transactionQty, barang);

      const adjustmentType = String(
        item.type || item.adjustment.type || ""
      )
        .trim()
        .toUpperCase();

      if (adjustmentType !== "IN" && adjustmentType !== "OUT") {
        continue;
      }

      const direction: HistoryDirection =
        adjustmentType === "IN" ? "IN" : "OUT";

      const reason = item.adjustment.reason?.trim();
      const remarks = item.adjustment.remarks?.trim();

      let description =
        direction === "IN"
          ? "Adjustment penambahan stock outlet"
          : "Adjustment pengurangan stock outlet";

      if (reason) description += ` - ${reason}`;
      if (remarks) description += ` (${remarks})`;

      const adjustmentPrice =
        direction === "IN" && isValidPrice(item.price)
          ? roundPrice(Number(item.price))
          : null;

      history.push({
        id: `OUTLET-ADJUSTMENT-${item.id}`,
        date: item.adjustment.adjustmentDate,
        type: "OUTLET_ADJUSTMENT",
        direction,
        number: item.adjustment.number,
        outletId: item.adjustment.outletId,
        barangId: item.barangId,
        qty: baseQty,
        transactionQty: roundQty(transactionQty),
        transactionUnit: getTransactionUnit(barang),
        stockBefore: null,
        stockAfter: null,
        status: "APPROVED",
        description,
        source: "OutletAdjustmentItem",
        price: adjustmentPrice,
      });
    }

    // =====================================================
    // 13. STOCK OPNAME
    // =====================================================

    const shouldLoadOpname =
      !typeFilter || typeFilter === "STOCK_OPNAME";

    const opnameItemWhere: any = {
      opname: {
        status: "APPROVED",
      },
    };

    if (outletId !== null) {
      opnameItemWhere.opname.outletId = outletId;
    }

    if (barangId !== null) {
      opnameItemWhere.barangId = barangId;
    }

    const opnameItems = shouldLoadOpname
      ? await prisma.stockOpnameItem.findMany({
          where: opnameItemWhere,
          select: {
            id: true,
            opnameId: true,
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
                unit: true,
                baseUnit: true,
                conversionRate: true,
                barcode: true,
              },
            },
            opname: {
              select: {
                id: true,
                code: true,
                date: true,
                status: true,
                outletId: true,
                outlet: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                  },
                },
              },
            },
          },
          orderBy: {
            opname: {
              date: "desc",
            },
          },
        })
      : [];

    for (const item of opnameItems) {
      if (!isApproved(item.opname.status)) continue;

      const systemQty = Number(item.systemQty);
      const physicalQty = Number(item.physicalQty);
      const difference = Number(item.difference);

      if (!Number.isFinite(difference) || difference === 0) {
        continue;
      }

      const barang = item.barang as BarangUnitInfo;
      const baseUnit = getBaseUnit(barang);
      const transactionQty = Math.abs(difference);
      const baseQty = toBaseQty(transactionQty, barang);

      const direction: HistoryDirection =
        difference > 0 ? "IN" : "OUT";

      history.push({
        id: `STOCK_OPNAME-${item.id}`,
        date: item.opname.date,
        type: "STOCK_OPNAME",
        direction,
        number: item.opname.code,
        outletId: item.opname.outletId,
        barangId: item.barangId,
        qty: baseQty,
        transactionQty: roundQty(transactionQty),
        transactionUnit: getTransactionUnit(barang),
        stockBefore: systemQty,
        stockAfter: physicalQty,
        status: "APPROVED",
        description:
          item.note ||
          (direction === "IN"
            ? `Stock opname menambah ${transactionQty} ${getTransactionUnit(
                barang
              )} (ekuivalen ${baseQty} ${baseUnit}): sistem ${systemQty}, fisik ${physicalQty}`
            : `Stock opname mengurangi ${transactionQty} ${getTransactionUnit(
                barang
              )} (ekuivalen ${baseQty} ${baseUnit}): sistem ${systemQty}, fisik ${physicalQty}`),
        source: "StockOpnameItem",
        price: null,
      });
    }

    // =====================================================
    // 14. FILTER SERVER-SIDE
    // =====================================================

    let filteredHistory = history;

    if (directionFilter !== null) {
      filteredHistory = filteredHistory.filter(
        (item) => item.direction === directionFilter
      );
    }

    if (typeFilter !== null) {
      filteredHistory = filteredHistory.filter(
        (item) => item.type === typeFilter
      );
    }

    if (statusFilter !== null) {
      filteredHistory = filteredHistory.filter(
        (item) =>
          String(item.status || "")
            .trim()
            .toUpperCase() === statusFilter
      );
    }

    filteredHistory.sort((a, b) => {
      const dateDiff = b.date.getTime() - a.date.getTime();

      if (dateDiff !== 0) return dateDiff;

      return b.id.localeCompare(a.id);
    });

    const totalBeforeLimit = filteredHistory.length;

    // =====================================================
    // 15. BARANG UNTUK PRICE LOOKUP
    // Menggunakan seluruh history sebelum LIMIT.
    // =====================================================

    const priceBarangIds = [
      ...new Set(filteredHistory.map((item) => item.barangId)),
    ];

    const barangList =
      priceBarangIds.length > 0
        ? await prisma.barang.findMany({
            where: {
              id: {
                in: priceBarangIds,
              },
            },
            select: {
              id: true,
              code: true,
              name: true,
              unit: true,
              baseUnit: true,
              conversionRate: true,
              barcode: true,
              purchasePrice: true,
            },
          })
        : [];

    const barangMap = new Map<number, BarangUnitInfo>(
      barangList.map((barang) => [
        barang.id,
        barang as BarangUnitInfo,
      ])
    );

    const barangPurchasePriceMap = new Map<number, number>(
      barangList.map((barang) => [
        barang.id,
        Number(barang.purchasePrice),
      ])
    );

    // =====================================================
    // 16. LATEST PRICE DARI SEMUA TRANSAKSI MASUK BERHARGA
    // =====================================================

    const latestTransactionPriceMap = new Map<
      string,
      PriceSnapshot
    >();

    // -----------------------------------------------------
    // 16A. RECEIPT PRICE
    // -----------------------------------------------------

    const priceReceiptWhere: any = {
      receipt: {
        purchase: {
          status: "RECEIVED",
        },
      },
      barangId: {
        in: priceBarangIds,
      },
    };

    if (outletId !== null) {
      priceReceiptWhere.receipt.outletId = outletId;
    }

    const priceReceiptItems =
      priceBarangIds.length > 0
        ? await prisma.outletReceiptItem.findMany({
            where: priceReceiptWhere,
            select: {
              id: true,
              barangId: true,
              price: true,
              receipt: {
                select: {
                  receiptDate: true,
                  outletId: true,
                  purchase: {
                    select: {
                      status: true,
                    },
                  },
                },
              },
            },
            orderBy: {
              receipt: {
                receiptDate: "desc",
              },
            },
          })
        : [];

    for (const item of priceReceiptItems) {
      if (
        String(item.receipt.purchase.status)
          .trim()
          .toUpperCase() !== "RECEIVED"
      ) {
        continue;
      }

      const price = Number(item.price);

      if (!isValidPrice(price)) continue;

      setLatestPrice(
        latestTransactionPriceMap,
        item.receipt.outletId,
        item.barangId,
        price,
        item.receipt.receiptDate,
        "OUTLET_RECEIPT",
        item.id
      );
    }

    // -----------------------------------------------------
    // 16B. ADJUSTMENT PRICE
    // -----------------------------------------------------

    const priceAdjustmentWhere: any = {
      adjustment: {
        status: "APPROVED",
      },
      barangId: {
        in: priceBarangIds,
      },
    };

    if (outletId !== null) {
      priceAdjustmentWhere.adjustment.outletId = outletId;
    }

    const priceAdjustmentItems =
      priceBarangIds.length > 0
        ? await prisma.outletAdjustmentItem.findMany({
            where: priceAdjustmentWhere,
            select: {
              id: true,
              barangId: true,
              price: true,
              type: true,
              adjustment: {
                select: {
                  outletId: true,
                  adjustmentDate: true,
                  status: true,
                  type: true,
                },
              },
            },
            orderBy: {
              adjustment: {
                adjustmentDate: "desc",
              },
            },
          })
        : [];

    for (const item of priceAdjustmentItems) {
      if (!isApproved(item.adjustment.status)) continue;

      const effectiveType = String(
        item.type || item.adjustment.type || ""
      )
        .trim()
        .toUpperCase();

      if (effectiveType !== "IN") continue;

      const transactionPrice = Number(item.price);

      if (!isValidPrice(transactionPrice)) continue;

      setLatestPrice(
        latestTransactionPriceMap,
        item.adjustment.outletId,
        item.barangId,
        transactionPrice,
        item.adjustment.adjustmentDate,
        "OUTLET_ADJUSTMENT",
        item.id
      );
    }

    // -----------------------------------------------------
    // 16C. MANUFACTURE OUTPUT PRICE
    // -----------------------------------------------------

    if (priceBarangIds.length > 0 && outletWarehouseKeys.length > 0) {
      const manufacturePriceCards =
        await prisma.stockCard.findMany({
          where: {
            trxType: "MANUFACTURE_OUTPUT",
            barangId: {
              in: priceBarangIds,
            },
            warehouse: {
              in: outletWarehouseKeys,
            },
          },
          select: {
            id: true,
            barangId: true,
            trxDate: true,
            trxNumber: true,
            warehouse: true,
            unitPrice: true,
            qtyIn: true,
            note: true,
            barang: {
              select: {
                id: true,
                code: true,
                name: true,
                unit: true,
                baseUnit: true,
                conversionRate: true,
                barcode: true,
              },
            },
          },
          orderBy: {
            trxDate: "desc",
          },
        });

      const manufacturePriceNumbers = [
        ...new Set(
          manufacturePriceCards
            .map((card) => card.trxNumber)
            .filter(Boolean)
        ),
      ];

      if (manufacturePriceNumbers.length > 0) {
        const manufacturePriceOrders =
          await prisma.manufactureOrder.findMany({
            where: {
              number: {
                in: manufacturePriceNumbers,
              },
              outletId: {
                not: null,
              },
              ...(outletId !== null ? { outletId } : {}),
            },
            select: {
              number: true,
              outletId: true,
              status: true,
            },
          });

        const manufacturePriceOrderMap = new Map(
          manufacturePriceOrders.map((order) => [
            order.number,
            order,
          ])
        );

        for (const card of manufacturePriceCards) {
          const order = manufacturePriceOrderMap.get(
            card.trxNumber
          );

          if (!order || order.outletId === null) continue;

          const warehouseOutletId =
            outletIdByWarehouse.get(
              String(card.warehouse || "").trim()
            );

          if (warehouseOutletId !== order.outletId) continue;

          const qtyIn = Number(card.qtyIn);

          if (qtyIn <= 0) continue;

          const barang = card.barang as BarangUnitInfo;
          const stockCardPrice = Number(card.unitPrice);

          if (!isValidPrice(stockCardPrice)) continue;

          const legacyBaseStockCard =
            String(card.note ?? "").includes(" • Stock ") &&
            !String(card.note ?? "").includes("(ekuivalen ");

          const transactionPrice = legacyBaseStockCard
            ? baseUnitPriceToTransactionUnitPrice(
                stockCardPrice,
                barang
              )
            : roundPrice(stockCardPrice);

          if (!isValidPrice(transactionPrice)) continue;

          setLatestPrice(
            latestTransactionPriceMap,
            order.outletId,
            card.barangId,
            transactionPrice,
            card.trxDate,
            "MANUFACTURE_OUTPUT",
            card.id
          );
        }
      }
    }

    // =====================================================
    // 17. OUTLET MASTER PRICE (FALLBACK)
    // =====================================================

    const outletPriceWhere: any = {
      barangId: {
        in: priceBarangIds,
      },
      aktif: true,
    };

    if (outletId !== null) {
      outletPriceWhere.outletId = outletId;
    }

    const outletBarangPrices =
      priceBarangIds.length > 0
        ? await prisma.outletBarang.findMany({
            where: outletPriceWhere,
            select: {
              outletId: true,
              barangId: true,
              harga: true,
              aktif: true,
              updatedAt: true,
            },
          })
        : [];

    const outletPriceMap = new Map<string, number>();

    for (const item of outletBarangPrices) {
      const harga = Number(item.harga);

      if (!isValidPrice(harga)) continue;

      outletPriceMap.set(
        makePriceKey(item.outletId, item.barangId),
        roundPrice(harga)
      );
    }

    // =====================================================
    // 18. PRICE RESOLVER
    // =====================================================

    function resolvePrice(
      outletIdValue: number | null,
      barangIdValue: number
    ) {
      const key = makePriceKey(outletIdValue, barangIdValue);

      const transactionPrice =
        latestTransactionPriceMap.get(key);

      if (
        transactionPrice &&
        isValidPrice(transactionPrice.price)
      ) {
        return {
          price: transactionPrice.price,
          source: transactionPrice.source as PriceSource,
          date: transactionPrice.date,
          referenceId: transactionPrice.referenceId,
        };
      }

      const outletMasterPrice = outletPriceMap.get(key);

      if (isValidPrice(outletMasterPrice)) {
        return {
          price: roundPrice(outletMasterPrice),
          source: "OUTLET_BARANG" as PriceSource,
          date: null as Date | null,
          referenceId: null as number | null,
        };
      }

      const masterPrice = barangPurchasePriceMap.get(
        barangIdValue
      );

      if (isValidPrice(masterPrice)) {
        return {
          price: roundPrice(masterPrice),
          source: "BARANG_MASTER" as PriceSource,
          date: null as Date | null,
          referenceId: null as number | null,
        };
      }

      return {
        price: null as number | null,
        source: null as PriceSource,
        date: null as Date | null,
        referenceId: null as number | null,
      };
    }

    // =====================================================
    // 19. LIMIT HISTORY
    // =====================================================

    const limitedHistory = filteredHistory.slice(0, limit);

    // =====================================================
    // 20. FORMAT DATA
    // =====================================================

    const data = limitedHistory.map((item) => {
      const barang = barangMap.get(item.barangId) || null;

      const conversionRate = barang
        ? getConversionRate(barang)
        : 1;

      const transactionUnit = barang
        ? getTransactionUnit(barang)
        : item.transactionUnit;

      const baseUnit = barang
        ? getBaseUnit(barang)
        : null;

      const resolvedPrice = resolvePrice(
        item.outletId,
        item.barangId
      );

      const rowTransactionPrice = isValidPrice(item.price)
        ? roundPrice(Number(item.price))
        : null;

      return {
        id: item.id,
        date: item.date,
        type: item.type,
        direction: item.direction,
        number: item.number,
        outletId: item.outletId,
        barangId: item.barangId,
        barang,

        qty: Number(item.qty),
        baseQty: Number(item.qty),
        baseUnit,

        transactionQty:
          item.transactionQty !== null
            ? Number(item.transactionQty)
            : null,

        transactionUnit,

        conversionRate,

        conversionLabel:
          barang && conversionRate !== 1
            ? `1 ${transactionUnit} = ${conversionRate} ${baseUnit}`
            : `1 ${transactionUnit}`,

        stockBefore:
          item.stockBefore === null
            ? null
            : Number(item.stockBefore),

        stockAfter:
          item.stockAfter === null
            ? null
            : Number(item.stockAfter),

        status: item.status,
        description: item.description,
        source: item.source,

        lastPurchasePrice: resolvedPrice.price,

        // Alias kompatibilitas frontend.
        price: resolvedPrice.price,
        unitPrice: resolvedPrice.price,
        purchasePrice: resolvedPrice.price,
        costPrice: resolvedPrice.price,
        transactionPrice: resolvedPrice.price,

        rowTransactionPrice,

        priceSource: resolvedPrice.source,
        lastPurchaseDate: resolvedPrice.date,
        priceReferenceId: resolvedPrice.referenceId,
        priceUnit: transactionUnit,
        priceIsPerTransactionUnit: true,
      };
    });

    // =====================================================
    // 21. SUMMARY STOCK
    // =====================================================

    const stockIn = data
      .filter((item) => item.direction === "IN")
      .reduce((total, item) => total + Number(item.baseQty), 0);

    const stockOut = data
      .filter((item) => item.direction === "OUT")
      .reduce((total, item) => total + Number(item.baseQty), 0);

    // =====================================================
    // 22. BY TYPE
    // =====================================================

    const byType: Record<string, number> = {};

    for (const item of data) {
      byType[item.type] = (byType[item.type] || 0) + 1;
    }

    // =====================================================
    // 23. PRICE SUMMARY
    // Menggunakan seluruh filteredHistory, bukan data LIMIT.
    // =====================================================

    const priceSummary: Record<
      string,
      {
        outletId: number | null;
        barangId: number;
        lastPurchasePrice: number | null;
        price: number | null;
        unitPrice: number | null;
        purchasePrice: number | null;
        costPrice: number | null;
        transactionPrice: number | null;
        priceSource: PriceSource;
        lastPurchaseDate: Date | null;
        priceReferenceId: number | null;
        priceUnit: string | null;
        priceIsPerTransactionUnit: boolean;
      }
    > = {};

    const uniquePriceKeys = new Map<
      string,
      {
        outletId: number | null;
        barangId: number;
      }
    >();

    for (const item of filteredHistory) {
      const key = makePriceKey(item.outletId, item.barangId);

      if (!uniquePriceKeys.has(key)) {
        uniquePriceKeys.set(key, {
          outletId: item.outletId,
          barangId: item.barangId,
        });
      }
    }

    for (const [key, item] of uniquePriceKeys) {
      const resolvedPrice = resolvePrice(
        item.outletId,
        item.barangId
      );

      const barang = barangMap.get(item.barangId);

      const priceUnit = barang
        ? getTransactionUnit(barang)
        : null;

      priceSummary[key] = {
        outletId: item.outletId,
        barangId: item.barangId,

        lastPurchasePrice: resolvedPrice.price,
        price: resolvedPrice.price,
        unitPrice: resolvedPrice.price,
        purchasePrice: resolvedPrice.price,
        costPrice: resolvedPrice.price,
        transactionPrice: resolvedPrice.price,

        priceSource: resolvedPrice.source,
        lastPurchaseDate: resolvedPrice.date,
        priceReferenceId: resolvedPrice.referenceId,

        priceUnit,
        priceIsPerTransactionUnit: true,
      };
    }

    // =====================================================
    // 24. RESPONSE
    // =====================================================

    return NextResponse.json({
      success: true,

      scope: {
        role: user.role,
        outletId,
      },

      user: {
        id: user.id,
        fullname: user.fullname,
        role: user.role,
        outletId: user.outletId,
        outlet: user.outlet,
      },

      filter: {
        outletId,
        barangId,
        direction: directionFilter || "ALL",
        type: typeFilter || "ALL",
        status: statusFilter || "ALL",
        limit,

        scope: scopeParam || "ALL",
        includeAll: includeAll === "true",
        includeAllSources: includeAllSources === "true",
        includeAllTypes: includeAllTypes === "true",
      },

      selected: {
        outlet: selectedOutlet,
        barang: selectedBarang,
      },

      data,

      priceSummary,

      summary: {
        total: data.length,
        totalBeforeLimit,
        stockIn,
        stockOut,
        netMovement: stockIn - stockOut,
        byType,

        priceMode:
          "LATEST_INCOMING_PRICED_TRANSACTION_WITH_MASTER_FALLBACK",

        priceFallbackOrder: [
          "LATEST_INCOMING_PRICED_TRANSACTION",
          "OutletBarang.harga",
          "Barang.purchasePrice",
        ],
      },

      meta: {
        limit,
        hasMore: totalBeforeLimit > limit,
        movementOnly: true,
        informational: false,

        priceSystem: {
          field: "lastPurchasePrice",

          aliases: [
            "price",
            "unitPrice",
            "purchasePrice",
            "costPrice",
            "transactionPrice",
          ],

          unit: "Barang.unit",

          selectionRule: [
            "Tanggal transaksi terbaru",
            "Jika tanggal sama: ID item terbesar",
            "Jika tanggal dan ID sama: prioritas sumber",
          ],

          incomingTransactionSources: [
            "OutletReceiptItem",
            "StockCard:MANUFACTURE_OUTPUT",
            "OutletAdjustmentItem:IN",
          ],

          fallbackSources: [
            "OutletBarang.harga",
            "Barang.purchasePrice",
          ],

          excludedPriceSources: [
            "OutletTransferItem",
            "OutletWarehouseTransferItem",
            "StockCard:POS_OUT",
            "StockCard:MANUFACTURE_CONSUME",
            "OutletStockOut",
            "StockOpnameItem",
          ],

          note:
            "Harga terakhir berasal dari transaksi masuk berharga terbaru berdasarkan tanggal transaksi. Receipt hanya dihitung jika Purchase berstatus RECEIVED. Manufacture Output hanya dari ManufactureOrder outlet dan StockCard warehouse outlet. Adjustment hanya APPROVED dan bertipe IN. Jika tidak ada transaksi masuk berharga, gunakan harga master outlet lalu master barang. Harga ditampilkan per Barang.unit.",
        },

        unitSystem: {
          stockStorageUnit: "BARANG_UNIT",
          stockCardUnit: "BARANG_UNIT",
          outletAdjustmentUnit: "BARANG_UNIT",
          stockOpnameUnit: "BARANG_UNIT",
          transactionUnit: "BARANG_UNIT",
          baseUnit: "Barang.baseUnit",
          conversionRate: "Barang.conversionRate",
          outletStockPriceUnit: "BARANG_UNIT",
        },

        sources: [
          "OutletReceiptItem",
          "OutletTransferItem",
          "OutletWarehouseTransferItem",
          "StockCard",
          "OutletStockOut",
          "OutletAdjustmentItem",
          "StockOpnameItem",
        ],

        stockInSources: [
          "OutletReceiptItem",
          "OutletTransferItem",
          "StockCard:MANUFACTURE_OUTPUT",
          "OutletAdjustmentItem:IN",
          "StockOpnameItem:difference>0",
        ],

        stockOutSources: [
          "StockCard:POS_OUT",
          "StockCard:MANUFACTURE_CONSUME",
          "OutletStockOut",
          "OutletAdjustmentItem:OUT",
          "StockOpnameItem:difference<0",
          "OutletWarehouseTransferItem",
        ],

        stockCardTypes,

        excludedSources: [
          "OutletPurchaseItem",
          "DeliveryItem",
          "StockMutation",
          "MutationStock",
          "StockOpnameHistory",
          "StockWaste",
        ],

        excludedTransactions: [
          "Transfer VOID",
          "Transfer belum received",
          "Transfer item voided",
          "Transfer dengan receivedQty <= 0",
          "Transfer Outlet -> Pusat yang belum diterima",
          "StockOut selain APPROVED",
          "Adjustment selain APPROVED",
          "Opname selain APPROVED",
          "Opname difference = 0",
          "POS VOID/CANCELLED",
          "Manufacture pusat",
          "StockCard MAIN",
          "Purchase Order yang belum RECEIVED",
        ],

        outletIsolation: {
          stockCard:
            "StockCard difilter berdasarkan warehouse OUTLET:<kode outlet>. POS_OUT dicocokkan melalui OutletSale.number dan outletId. MANUFACTURE dicocokkan melalui ManufactureOrder.number, outletId, dan warehouse.",

          centralStock:
            "StockCard MAIN tidak dimasukkan ke history outlet.",

          transferIn:
            "OutletTransferItem hanya dihitung jika item tidak voided, status transfer PARTIAL/RECEIVED, dan receivedQty lebih dari nol.",

          transferOut:
            "OutletWarehouseTransferItem mencatat barang keluar outlet menuju Gudang Pusat. Jumlah menggunakan receivedQty yang benar-benar diterima Pusat, bukan qty pengiriman.",

          adjustment:
            "OutletAdjustmentItem hanya APPROVED. Harga adjustment IN digunakan sebagai sumber harga transaksi masuk.",

          opname:
            "StockOpnameItem hanya APPROVED dan hanya dicatat jika difference tidak sama dengan nol.",

          delivery:
            "DeliveryItem tidak dimasukkan karena history ini khusus perubahan stock outlet.",

          price:
            "Harga dibatasi berdasarkan outlet dan barang. OUTLET_ADMIN selalu menggunakan outlet dari database session. ADMIN/MANAGER dapat melihat harga masing-masing outlet.",
        },

        filterMode: "SERVER_SIDE",

        note:
          "History Stock Outlet menggabungkan transaksi penerimaan supplier, transfer masuk, transfer keluar antar outlet, transfer keluar menuju Gudang Pusat, POS, manufacture, stock out, adjustment, dan stock opname. StockCard dibatasi ke warehouse outlet agar transaksi Gudang Pusat tidak tercampur. POS VOID/CANCELLED dan transaksi yang belum menyebabkan perubahan stock dikecualikan. Harga terakhir dihitung dari seluruh transaksi masuk berharga sebelum limit history.",
      },
    });
  } catch (error: any) {
    console.error("GET OUTLET STOCK HISTORY ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message:
          error?.message ||
          "Gagal mengambil history stock outlet",
      },
      { status: 500 }
    );
  }
}
