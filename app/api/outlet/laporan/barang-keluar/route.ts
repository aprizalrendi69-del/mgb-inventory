
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type ReportRow = {
  id: string;
  date: string;
  number: string;
  outletId: number | null;
  outletCode: string;
  outletName: string;
  source: string;
  sourceLabel: string;
  type: string;
  typeLabel: string;
  barangId: number;
  barangCode: string;
  barcode: string | null;
  barangName: string;
  unit: string;
  qtyOut: number;
  unitCost: number;
  totalCost: number;
  referenceId: number | null;
  reference: string | null;
  status: string | null;
  userName: string | null;
  note: string | null;
};

async function getLoginUser() {
  const cookieStore = await cookies();
  const session =
    cookieStore.get("erp-session") ??
    cookieStore.get("session");

  if (!session?.value) {
    return { error: "Tidak login", status: 401 } as const;
  }

  let sessionData: any;

  try {
    sessionData = JSON.parse(session.value);
  } catch {
    return { error: "Session tidak valid", status: 401 } as const;
  }

  const userId = Number(
    sessionData?.id ?? sessionData?.user?.id ?? 0
  );

  if (!Number.isInteger(userId) || userId <= 0) {
    return { error: "Session tidak valid", status: 401 } as const;
  }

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
        },
      },
    },
  });

  if (!user) {
    return { error: "User tidak ditemukan", status: 404 } as const;
  }

  if (!user.active) {
    return { error: "User tidak aktif", status: 403 } as const;
  }

  const role = String(user.role).toUpperCase();

  if (!["ADMIN", "MANAGER", "OUTLET_ADMIN"].includes(role)) {
    return {
      error: "Anda tidak memiliki akses laporan barang keluar outlet",
      status: 403,
    } as const;
  }

  const isOutletAdmin = role === "OUTLET_ADMIN";

  if (isOutletAdmin && (!user.outletId || !user.outlet)) {
    return {
      error: "User outlet belum terhubung dengan outlet",
      status: 400,
    } as const;
  }

  return { user, role, isOutletAdmin } as const;
}

function safeNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function normalizeText(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

function getSourceFromTrxType(trxType: string) {
  switch (String(trxType).toUpperCase()) {
    case "OUTLET_STOCK_OUT":
      return {
        source: "BARANG_KELUAR",
        sourceLabel: "Barang Keluar",
      };

    case "POS_OUT":
      return {
        source: "POS",
        sourceLabel: "POS / BOM",
      };

    case "MANUFACTURE_CONSUME":
      return {
        source: "MANUFACTURE",
        sourceLabel: "Manufacture / Produksi",
      };

    case "OUTLET_TRANSFER_OUT":
      return {
        source: "TRANSFER",
        sourceLabel: "Transfer Antar Outlet",
      };

    case "STOCK_OPNAME_OUT":
      return {
        source: "STOCK_OPNAME",
        sourceLabel: "Stock Opname",
      };

    default:
      return null;
  }
}

function getTypeLabel(trxType: string): string {
  switch (String(trxType).toUpperCase()) {
    case "OUTLET_STOCK_OUT":
      return "Barang Keluar";
    case "POS_OUT":
      return "POS / BOM";
    case "MANUFACTURE_CONSUME":
      return "Manufacture";
    case "OUTLET_TRANSFER_OUT":
      return "Transfer Outlet";
    case "STOCK_OPNAME_OUT":
      return "Stock Opname";
    case "ADJUSTMENT_OUT":
      return "Adjustment MINUS";
    default:
      return trxType;
  }
}

function parseDate(value: string, endOfDay = false): Date | undefined {
  if (!value) return undefined;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return undefined;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(
    year,
    month - 1,
    day,
    endOfDay ? 23 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 999 : 0
  );

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return undefined;
  }

  return date;
}

function getMonthStartDate() {
  const now = new Date();
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    1,
    0,
    0,
    0,
    0
  );
}

function getTodayEndDate() {
  const now = new Date();
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999
  );
}

export async function GET(req: NextRequest) {
  try {
    const login = await getLoginUser();

    if ("error" in login) {
      return NextResponse.json(
        { success: false, message: login.error },
        { status: login.status }
      );
    }

    const { user, role, isOutletAdmin } = login;
    const { searchParams } = new URL(req.url);

    const requestedOutletId = Number(
      searchParams.get("outletId") ?? 0
    );

    const dateFrom = searchParams.get("dateFrom")?.trim() || "";
    const dateTo = searchParams.get("dateTo")?.trim() || "";
    const source = searchParams.get("source")?.trim().toUpperCase() || "";
    const search = searchParams.get("search")?.trim() || "";

    // Default bulan berjalan.
    const fromDate = dateFrom
      ? parseDate(dateFrom)
      : getMonthStartDate();

    const toDate = dateTo
      ? parseDate(dateTo, true)
      : getTodayEndDate();

    if (dateFrom && !fromDate) {
      return NextResponse.json(
        { success: false, message: "Tanggal awal tidak valid" },
        { status: 400 }
      );
    }

    if (dateTo && !toDate) {
      return NextResponse.json(
        { success: false, message: "Tanggal akhir tidak valid" },
        { status: 400 }
      );
    }

    if (fromDate && toDate && fromDate > toDate) {
      return NextResponse.json(
        { success: false, message: "Rentang tanggal tidak valid" },
        { status: 400 }
      );
    }

    // =================================================
    // OUTLET ACCESS
    // =================================================

    const outletRows = await prisma.outlet.findMany({
      select: {
        id: true,
        code: true,
        name: true,
        active: true,
      },
      orderBy: { name: "asc" },
    });

    const allowedOutletIds = isOutletAdmin
      ? [Number(user.outletId)]
      : outletRows
          .filter((outlet) => outlet.active)
          .map((outlet) => outlet.id);

    let selectedOutletIds = allowedOutletIds;

    if (requestedOutletId > 0) {
      if (
        !Number.isInteger(requestedOutletId) ||
        !allowedOutletIds.includes(requestedOutletId)
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Anda tidak memiliki akses ke outlet tersebut",
          },
          { status: 403 }
        );
      }

      selectedOutletIds = [requestedOutletId];
    }

    // =================================================
    // STOCK CARD
    // =================================================

    const stockCardWhere: any = {
      trxType: {
        in: [
          "OUTLET_STOCK_OUT",
          "POS_OUT",
          "MANUFACTURE_CONSUME",
          "OUTLET_TRANSFER_OUT",
          "STOCK_OPNAME_OUT",
        ],
      },
      qtyOut: { gt: 0 },
    };

    // Transaksi biasa difilter memakai tanggal StockCard.
    // Stock Opname sengaja diambil tanpa filter trxDate karena tanggal
    // jurnal lama bisa mengikuti waktu approval/edit; tanggal yang benar
    // akan diambil dari StockOpname.date setelah dokumen dipetakan.
    stockCardWhere.OR = [
      {
        trxType: { not: "STOCK_OPNAME_OUT" },
        trxDate: {
          ...(fromDate ? { gte: fromDate } : {}),
          ...(toDate ? { lte: toDate } : {}),
        },
      },
      { trxType: "STOCK_OPNAME_OUT" },
    ];

    const stockCards = await prisma.stockCard.findMany({
      where: stockCardWhere,
      include: {
        barang: {
          select: {
            id: true,
            code: true,
            barcode: true,
            name: true,
            unit: true,
          },
        },
      },
      orderBy: [
        { trxDate: "desc" },
        { id: "desc" },
      ],
    });

    // Pemetaan dokumen Stock Opname untuk memperbaiki tanggal histori,
    // termasuk jurnal edit yang nomor transaksinya memakai akhiran -EDIT.
    const stockOpnameReferenceIds = Array.from(
      new Set(
        stockCards
          .filter((card) => card.trxType === "STOCK_OPNAME_OUT")
          .map((card) => card.referenceId)
          .filter((id): id is number => id !== null && id !== undefined)
      )
    );

    const stockOpnameCodes = Array.from(
      new Set(
        stockCards
          .filter((card) => card.trxType === "STOCK_OPNAME_OUT")
          .map((card) => String(card.trxNumber ?? "").trim().replace(/-EDIT$/i, ""))
          .filter(Boolean)
      )
    );

    const stockOpnameWhere: any[] = [];
    if (stockOpnameReferenceIds.length) {
      stockOpnameWhere.push({ id: { in: stockOpnameReferenceIds } });
    }
    if (stockOpnameCodes.length) {
      stockOpnameWhere.push({ code: { in: stockOpnameCodes } });
    }

    const stockOpnames = stockOpnameWhere.length
      ? await prisma.stockOpname.findMany({
          where: { OR: stockOpnameWhere },
          select: { id: true, code: true, date: true },
        })
      : [];

    const stockOpnameById = new Map(
      stockOpnames.map((opname) => [opname.id, opname])
    );
    const stockOpnameByCode = new Map(
      stockOpnames.map((opname) => [String(opname.code).toUpperCase(), opname])
    );
    const stockOpnameCodeSet = new Set(
      stockOpnames.map((opname) => String(opname.code).toUpperCase())
    );

    // =================================================
    // OUTLET MAP
    // =================================================

    const outletByWarehouse = new Map<
      string,
      (typeof outletRows)[number]
    >();

    for (const outlet of outletRows) {
      outletByWarehouse.set(
        `OUTLET:${outlet.code}`.toUpperCase(),
        outlet
      );
    }

    // =================================================
    // TRANSFER VALIDATION
    //
    // Transfer yang dibatalkan:
    // - Parent OutletTransfer dihapus.
    // - StockCard OUT lama tetap ada.
    // - StockCard IN pembalik dibuat dengan referenceId
    //   dan warehouse yang sama.
    //
    // Jangan menghapus atau mengubah histori.
    // Cukup keluarkan pasangan transaksi yang dibatalkan.
    // =================================================

    const transferCards = stockCards.filter(
      (card) => card.trxType === "OUTLET_TRANSFER_OUT"
    );

    const transferReferenceIds = Array.from(
      new Set(
        transferCards
          .map((card) => card.referenceId)
          .filter(
            (id): id is number =>
              id !== null && id !== undefined
          )
      )
    );

    const [transferReversals, existingTransfers] =
      await Promise.all([
        transferReferenceIds.length
          ? prisma.stockCard.findMany({
              where: {
                trxType: "OUTLET_TRANSFER_IN",
                qtyIn: { gt: 0 },
                referenceId: { in: transferReferenceIds },
              },
              select: {
                referenceId: true,
                warehouse: true,
              },
            })
          : Promise.resolve([]),

        transferReferenceIds.length
          ? prisma.outletTransfer.findMany({
              where: {
                id: { in: transferReferenceIds },
              },
              select: {
                id: true,
                status: true,
              },
            })
          : Promise.resolve([]),
      ]);

    const reversedTransferKeys = new Set(
      transferReversals.map(
        (item) =>
          `${item.referenceId}:${String(item.warehouse ?? "").toUpperCase()}`
      )
    );

    const transferStatusById = new Map(
      existingTransfers.map((transfer) => [
        transfer.id,
        String(transfer.status).toUpperCase(),
      ])
    );

    // =================================================
    // STOCK MUTATION
    // =================================================

    // StockMutation ADJUSTMENT_OUT tetap dibaca untuk adjustment biasa.
    // Pasangan jurnal Stock Opname akan dikecualikan saat membangun rows.
    const mutationWhere: any = {
      type: "ADJUSTMENT_OUT",
      qty: { gt: 0 },
      outletId: { in: selectedOutletIds },
      trxDate: {
        ...(fromDate ? { gte: fromDate } : {}),
        ...(toDate ? { lte: toDate } : {}),
      },
    };

    const mutations = await prisma.stockMutation.findMany({
      where: mutationWhere,
      include: {
        barang: {
          select: {
            id: true,
            code: true,
            barcode: true,
            name: true,
            unit: true,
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
      orderBy: [
        { trxDate: "desc" },
        { id: "desc" },
      ],
    });

    // =================================================
    // BUILD STOCK CARD ROWS
    // =================================================

    const rows: ReportRow[] = [];

    for (const card of stockCards) {
      const sourceInfo = getSourceFromTrxType(card.trxType);
      if (!sourceInfo) continue;

      const warehouse = String(card.warehouse ?? "").toUpperCase();
      const outlet = outletByWarehouse.get(warehouse);

      if (!outlet) continue;
      if (!selectedOutletIds.includes(outlet.id)) continue;

      // Transfer harus lolos validasi pembatalan.
      if (card.trxType === "OUTLET_TRANSFER_OUT") {
        const reversalKey = `${card.referenceId}:${warehouse}`;

        // Ada jurnal pembalik pada outlet asal:
        // transfer sudah dibatalkan.
        if (reversedTransferKeys.has(reversalKey)) {
          continue;
        }

        // Jika parent masih ada, hanya status transfer
        // yang benar-benar sudah dikirim/diterima yang valid.
        if (card.referenceId !== null) {
          const transferStatus = transferStatusById.get(
            card.referenceId
          );

          if (
            transferStatus &&
            !["SENT", "PARTIAL", "RECEIVED"].includes(
              transferStatus
            )
          ) {
            continue;
          }
        }
      }

      if (search) {
        const needle = normalizeText(search);
        const haystack = normalizeText(
          [
            card.trxNumber,
            card.barang?.code,
            card.barang?.barcode,
            card.barang?.name,
            card.note,
            outlet.code,
            outlet.name,
          ].join(" ")
        );

        if (!haystack.includes(needle)) continue;
      }

      if (source && source !== sourceInfo.source) continue;

      // Tanggal Stock Opname selalu mengikuti tanggal dokumen,
      // bukan trxDate jurnal saat approval atau edit dilakukan.
      let effectiveTrxDate = card.trxDate;
      if (card.trxType === "STOCK_OPNAME_OUT") {
        const cardCode = String(card.trxNumber ?? "")
          .trim()
          .replace(/-EDIT$/i, "")
          .toUpperCase();
        const opname =
          (card.referenceId != null
            ? stockOpnameById.get(card.referenceId)
            : undefined) ?? stockOpnameByCode.get(cardCode);

        if (opname?.date) {
          effectiveTrxDate = opname.date;
        }

        // Filter periode dilakukan setelah tanggal dokumen ditemukan.
        if (fromDate && effectiveTrxDate < fromDate) continue;
        if (toDate && effectiveTrxDate > toDate) continue;
      }

      const qtyOut = Math.abs(safeNumber(card.qtyOut));
      if (qtyOut <= 0) continue;

      const unitCost = safeNumber(card.unitPrice);
      const storedTotal = safeNumber(card.totalValue);

      const totalCost =
        storedTotal !== 0
          ? Math.abs(storedTotal)
          : qtyOut * unitCost;

      rows.push({
        id: `SC-${card.id}`,
        date: effectiveTrxDate.toISOString(),
        number: card.trxNumber,
        outletId: outlet.id,
        outletCode: outlet.code,
        outletName: outlet.name,
        source: sourceInfo.source,
        sourceLabel: sourceInfo.sourceLabel,
        type: String(card.trxType),
        typeLabel: getTypeLabel(card.trxType),
        barangId: card.barang.id,
        barangCode: card.barang.code,
        barcode: card.barang.barcode,
        barangName: card.barang.name,
        unit: card.barang.unit,
        qtyOut,
        unitCost,
        totalCost,
        referenceId: card.referenceId ?? null,
        reference: card.trxNumber,
        status: null,
        userName: null,
        note: card.note ?? null,
      });
    }

    // =================================================
    // BUILD ADJUSTMENT ROWS
    // =================================================

    for (const mutation of mutations) {
      if (!mutation.outlet) continue;

      // Stock Opname dan koreksi editnya sudah direpresentasikan oleh
      // STOCK_OPNAME_OUT pada StockCard. StockMutation pasangannya tidak
      // boleh ditampilkan lagi sebagai Adjustment MINUS (double count).
      const mutationReference = String(mutation.reference ?? "")
        .trim()
        .toUpperCase();
      const baseMutationReference = mutationReference.replace(/-EDIT$/i, "");
      const isStockOpnameMutation =
        stockOpnameCodeSet.has(baseMutationReference) ||
        /stock\s*opname/i.test(String(mutation.description ?? ""));
      if (isStockOpnameMutation) continue;

      if (!selectedOutletIds.includes(mutation.outlet.id)) {
        continue;
      }

      if (search) {
        const needle = normalizeText(search);
        const haystack = normalizeText(
          [
            mutation.reference,
            mutation.description,
            mutation.barang?.code,
            mutation.barang?.barcode,
            mutation.barang?.name,
            mutation.outlet.code,
            mutation.outlet.name,
          ].join(" ")
        );

        if (!haystack.includes(needle)) continue;
      }

      if (source && source !== "ADJUSTMENT") continue;

      const qtyOut = Math.abs(safeNumber(mutation.qty));
      if (qtyOut <= 0) continue;

      const outletStock = await prisma.outletStock.findUnique({
        where: {
          outletId_barangId: {
            outletId: mutation.outlet.id,
            barangId: mutation.barang.id,
          },
        },
        select: { averageCost: true },
      });

      const unitCost = safeNumber(outletStock?.averageCost);
      const totalCost = qtyOut * unitCost;

      rows.push({
        id: `SM-${mutation.id}`,
        date: mutation.trxDate.toISOString(),
        number: mutation.reference || `ADJ-${mutation.id}`,
        outletId: mutation.outlet.id,
        outletCode: mutation.outlet.code,
        outletName: mutation.outlet.name,
        source: "ADJUSTMENT",
        sourceLabel: "Adjustment MINUS",
        type: "ADJUSTMENT_OUT",
        typeLabel: "Adjustment MINUS",
        barangId: mutation.barang.id,
        barangCode: mutation.barang.code,
        barcode: mutation.barang.barcode,
        barangName: mutation.barang.name,
        unit: mutation.barang.unit,
        qtyOut,
        unitCost,
        totalCost,
        referenceId: mutation.id,
        reference: mutation.reference ?? null,
        status: "APPROVED",
        userName: null,
        note: mutation.description ?? null,
      });
    }

    // =================================================
    // FINAL SORT
    // =================================================

    rows.sort((a, b) => {
      const dateDiff =
        new Date(b.date).getTime() -
        new Date(a.date).getTime();

      if (dateDiff !== 0) return dateDiff;

      return b.id.localeCompare(a.id);
    });

    // =================================================
    // SUMMARY - SELURUH DATA, BUKAN PER HALAMAN
    // =================================================

    const summary = {
      totalTransactions: rows.length,

      totalQtyOut: rows.reduce(
        (sum, row) => sum + safeNumber(row.qtyOut),
        0
      ),

      totalCost: rows.reduce(
        (sum, row) => sum + safeNumber(row.totalCost),
        0
      ),

      barangKeluar: rows.filter(
        (row) => row.source === "BARANG_KELUAR"
      ).length,

      pos: rows.filter(
        (row) => row.source === "POS"
      ).length,

      manufacture: rows.filter(
        (row) => row.source === "MANUFACTURE"
      ).length,

      transfer: rows.filter(
        (row) => row.source === "TRANSFER"
      ).length,

      stockOpname: rows.filter(
        (row) => row.source === "STOCK_OPNAME"
      ).length,

      adjustment: rows.filter(
        (row) => row.source === "ADJUSTMENT"
      ).length,
    };

    return NextResponse.json({
      success: true,
      data: rows,

      outlets: isOutletAdmin
        ? user.outlet
          ? [user.outlet]
          : []
        : outletRows.filter((outlet) => outlet.active),

      user: {
        id: user.id,
        fullname: user.fullname,
        role,
        outletId: user.outletId,
      },

      pagination: {
        page: 1,
        pageSize: rows.length,
        total: rows.length,
        totalPages: 1,
      },

      summary,

      meta: {
        report: "SEMUA_BARANG_KELUAR_OUTLET",
        period: {
          dateFrom: fromDate?.toISOString() ?? null,
          dateTo: toDate?.toISOString() ?? null,
        },
        deliveryIncluded: false,
        authoritativeLedger: [
          "STOCKCARD",
          "STOCKMUTATION_ADJUSTMENT_OUT",
        ],
        stockCardTypes: [
          "OUTLET_STOCK_OUT",
          "POS_OUT",
          "MANUFACTURE_CONSUME",
          "OUTLET_TRANSFER_OUT",
          "STOCK_OPNAME_OUT",
        ],
        stockMutationTypes: ["ADJUSTMENT_OUT"],
        cancelledTransferExcluded: true,
        doubleCountProtection: true,
        stockOpnameDateSource: "StockOpname.date",
        stockOpnameMutationExcluded: true,
        paginationDisabled: true,
      },
    });
  } catch (error: any) {
    console.error(
      "GET LAPORAN SEMUA BARANG KELUAR OUTLET ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          error?.message ||
          "Gagal mengambil laporan semua barang keluar outlet",
      },
      { status: 500 }
    );
  }
}
