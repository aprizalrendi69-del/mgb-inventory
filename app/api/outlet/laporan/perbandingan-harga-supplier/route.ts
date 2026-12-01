
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

// ============================================================
// DATE RANGE
// ============================================================

function monthRange(year: number, month: number) {
  return {
    gte: new Date(year, month - 1, 1),
    lt: new Date(year, month, 1),
  };
}

// ============================================================
// SUPPLIER ID PARSER
// Mendukung:
// supplierId=1
// supplierId=1,2,3
// supplierId=1&supplierId=2
// ============================================================

function parseSupplierIds(params: URLSearchParams): number[] {
  const rawValues = [
    ...params.getAll("supplierId"),
    ...params.getAll("supplierIds"),
  ];

  const ids = rawValues
    .flatMap((value) => value.split(","))
    .map((value) => value.trim())
    .filter(Boolean)
    .map(Number);

  if (
    ids.some(
      (id) => !Number.isInteger(id) || id <= 0
    )
  ) {
    throw new Error("ID supplier tidak valid");
  }

  return [...new Set(ids)];
}

// ============================================================
// GET
// ============================================================

export async function GET(req: NextRequest) {
  try {
    // --------------------------------------------------------
    // SESSION
    // --------------------------------------------------------

    const cookieStore = await cookies();

    const session =
      cookieStore.get("erp-session") ||
      cookieStore.get("session");

    if (!session?.value) {
      return NextResponse.json(
        {
          success: false,
          message: "Sesi tidak valid",
        },
        { status: 401 }
      );
    }

    let payload: any;

    try {
      payload = JSON.parse(session.value);
    } catch {
      payload = {
        id: Number(session.value),
      };
    }

    const userId = Number(
      payload?.user?.id ?? payload?.id
    );

    if (
      !Number.isInteger(userId) ||
      userId <= 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Sesi tidak valid",
        },
        { status: 401 }
      );
    }

    // --------------------------------------------------------
    // USER ACCESS
    // --------------------------------------------------------

    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        role: true,
        outletId: true,
        active: true,
      },
    });

    if (
      !user?.active ||
      !["ADMIN", "OUTLET_ADMIN"].includes(user.role)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Tidak memiliki akses",
        },
        { status: 403 }
      );
    }

    // --------------------------------------------------------
    // FILTER PARAMETERS
    // --------------------------------------------------------

    const params = req.nextUrl.searchParams;
    const now = new Date();

    const monthA = Number(
      params.get("monthA") ||
        (now.getMonth() === 0
          ? 12
          : now.getMonth())
    );

    const yearA = Number(
      params.get("yearA") ||
        (now.getMonth() === 0
          ? now.getFullYear() - 1
          : now.getFullYear())
    );

    const monthB = Number(
      params.get("monthB") ||
        now.getMonth() + 1
    );

    const yearB = Number(
      params.get("yearB") ||
        now.getFullYear()
    );

    const requestedOutlet =
      params.get("outletId") || "";

    let supplierIds: number[];

    try {
      supplierIds = parseSupplierIds(params);
    } catch (error) {
      return NextResponse.json(
        {
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Supplier tidak valid",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------------
    // VALIDATE PERIOD
    // --------------------------------------------------------

    if (
      ![monthA, monthB].every(
        (m) =>
          Number.isInteger(m) &&
          m >= 1 &&
          m <= 12
      ) ||
      ![yearA, yearB].every(
        (y) =>
          Number.isInteger(y) &&
          y >= 2000 &&
          y <= 2100
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Filter periode tidak valid",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------------
    // OUTLET FILTER
    // --------------------------------------------------------

    const isOutletAdmin =
      user.role === "OUTLET_ADMIN";

    const isAllOutlets =
      !isOutletAdmin &&
      requestedOutlet === "ALL";

    const requestedOutletId =
      Number(requestedOutlet);

    const outletId = isOutletAdmin
      ? user.outletId || -1
      : requestedOutlet &&
          !isAllOutlets
        ? requestedOutletId
        : 0;

    if (
      !isOutletAdmin &&
      !isAllOutlets &&
      (!Number.isInteger(outletId) ||
        outletId <= 0)
    ) {
      const [outlets, suppliers] =
        await Promise.all([
          prisma.outlet.findMany({
            where: {
              active: true,
            },
            select: {
              id: true,
              name: true,
              code: true,
            },
            orderBy: {
              name: "asc",
            },
          }),

          prisma.supplier.findMany({
            select: {
              id: true,
              name: true,
              code: true,
            },
            orderBy: {
              name: "asc",
            },
          }),
        ]);

      return NextResponse.json({
        success: true,
        requiresOutlet: true,
        outlets,
        suppliers,
        data: null,
      });
    }

    if (
      !isOutletAdmin &&
      !isAllOutlets &&
      (!Number.isInteger(outletId) ||
        outletId <= 0)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Outlet tidak valid",
        },
        { status: 400 }
      );
    }

    if (
      isOutletAdmin &&
      (!user.outletId ||
        user.outletId <= 0)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "User belum memiliki outlet",
        },
        { status: 403 }
      );
    }

    // --------------------------------------------------------
    // MASTER DATA
    // --------------------------------------------------------

    const [outlets, suppliers] =
      await Promise.all([
        user.role === "ADMIN"
          ? prisma.outlet.findMany({
              where: {
                active: true,
              },
              select: {
                id: true,
                name: true,
                code: true,
              },
              orderBy: {
                name: "asc",
              },
            })
          : Promise.resolve([]),

        prisma.supplier.findMany({
          select: {
            id: true,
            name: true,
            code: true,
          },
          orderBy: {
            name: "asc",
          },
        }),
      ]);

    // --------------------------------------------------------
    // VALIDATE SELECTED SUPPLIERS
    // --------------------------------------------------------

    if (supplierIds.length > 0) {
      const validSupplierIds = new Set(
        suppliers.map((s) => s.id)
      );

      const invalidSupplierIds =
        supplierIds.filter(
          (id) => !validSupplierIds.has(id)
        );

      if (invalidSupplierIds.length > 0) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Supplier yang dipilih tidak ditemukan",
          },
          { status: 400 }
        );
      }
    }

    const selectedSuppliers = suppliers.filter(
      (supplier) =>
        supplierIds.includes(supplier.id)
    );

    // --------------------------------------------------------
    // SUPPLIER WHERE
    // --------------------------------------------------------

    const supplierWhere =
      supplierIds.length > 0
        ? {
            supplierId: {
              in: supplierIds,
            },
          }
        : {};

    // --------------------------------------------------------
    // FETCH PERIOD DATA
    // Hanya OutletReceiptItem yang sudah benar-benar diterima.
    // Harga otomatis diambil dari baris penerimaan terbaru per barang.
    // Periode mengikuti OutletPurchase.purchaseDate seperti Laporan Barang Masuk.
    // --------------------------------------------------------

    const fetchPeriod = async (
      year: number,
      month: number
    ) => {
      return prisma.outletReceiptItem.findMany({
        where: {
          receipt: {
            ...(isAllOutlets
              ? {}
              : {
                  outletId,
                }),

            purchase: {
              purchaseDate: monthRange(year, month),
              status: { not: "CANCELLED" },
            },

            ...supplierWhere,
          },
        },

        select: {
          id: true,
          barangId: true,
          qty: true,
          price: true,

          barang: {
            select: {
              id: true,
              code: true,
              name: true,
              unit: true,
            },
          },

          receipt: {
            select: {
              id: true,
              number: true,
              receiptDate: true,
              outletId: true,
              purchase: {
                select: {
                  purchaseDate: true,
                },
              },

              supplier: {
                select: {
                  id: true,
                  name: true,
                },
              },

              outlet: {
                select: {
                  id: true,
                  name: true,
                  code: true,
                },
              },
            },
          },
        },
      });
    };

    // --------------------------------------------------------
    // FETCH BOTH PERIODS
    // --------------------------------------------------------

    const [itemsA, itemsB] =
      await Promise.all([
        fetchPeriod(yearA, monthA),
        fetchPeriod(yearB, monthB),
      ]);

    // --------------------------------------------------------
    // SELECTED OUTLET
    // --------------------------------------------------------

    const selectedOutlet = isAllOutlets
      ? {
          id: 0,
          name: "Semua Outlet",
          code: "ALL",
        }
      : await prisma.outlet.findUnique({
          where: {
            id: outletId,
          },
          select: {
            id: true,
            name: true,
            code: true,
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

    // --------------------------------------------------------
    // AGGREGATE
    // Qty = akumulasi qty yang benar-benar diterima.
    // Harga = harga satuan dari penerimaan TERBARU dalam periode
    // yang dipilih, bukan rata-rata tertimbang dari seluruh transaksi.
    // Sumber tunggal: OutletReceiptItem.price.
    // --------------------------------------------------------

    type Aggregate = {
      barangId: number;
      code: string;
      name: string;
      unit: string;
      qty: number;
      price: number;
      latestDate: number;
      latestReceiptId: number;
      latestItemId: number;
    };

    const aggregate = (items: typeof itemsA) => {
      const map = new Map<number, Aggregate>();

      for (const item of items) {
        const itemQty = Number(item.qty ?? 0);
        const itemPrice = Number(item.price ?? 0);

        // Item tanpa penerimaan aktual atau harga valid tidak menjadi
        // sumber harga otomatis.
        if (!Number.isFinite(itemQty) || itemQty <= 0) continue;
        if (!Number.isFinite(itemPrice) || itemPrice < 0) continue;

        const purchaseDate = item.receipt.purchase?.purchaseDate;
        const transactionTime = purchaseDate
          ? new Date(purchaseDate).getTime()
          : new Date(item.receipt.receiptDate).getTime();
        const receiptId = Number(item.receipt.id || 0);
        const itemId = Number(item.id || 0);

        const current = map.get(item.barangId) || {
          barangId: item.barangId,
          code: item.barang.code,
          name: item.barang.name,
          unit: item.barang.unit,
          qty: 0,
          price: itemPrice,
          latestDate: -1,
          latestReceiptId: -1,
          latestItemId: -1,
        };

        // Qty menjumlah seluruh barang yang benar-benar diterima.
        current.qty += itemQty;

        // Harga diambil dari baris penerimaan paling baru.
        // Tie-breaker: receiptId lalu itemId terbesar.
        const isLatest =
          transactionTime > current.latestDate ||
          (transactionTime === current.latestDate &&
            (receiptId > current.latestReceiptId ||
              (receiptId === current.latestReceiptId &&
                itemId > current.latestItemId)));

        if (isLatest) {
          current.price = itemPrice;
          current.latestDate = transactionTime;
          current.latestReceiptId = receiptId;
          current.latestItemId = itemId;
        }

        map.set(item.barangId, current);
      }

      return map;
    };

    const a = aggregate(itemsA);
    const b = aggregate(itemsB);

    // --------------------------------------------------------
    // BUILD ROWS
    // --------------------------------------------------------

    const ids = new Set([
      ...a.keys(),
      ...b.keys(),
    ]);

    const rows = [...ids]
      .map((id) => {
        const x = a.get(id);
        const y = b.get(id);

        const base = x || y!;

        const qtyA = x?.qty || 0;
        const qtyB = y?.qty || 0;

        const priceA = x?.price || 0;
        const priceB = y?.price || 0;

        const totalA = qtyA * priceA;
        const totalB = qtyB * priceB;

        return {
          barangId: id,
          code: base.code,
          name: base.name,
          unit: base.unit,

          qtyA,
          priceA,
          totalA,

          qtyB,
          priceB,
          totalB,

          priceDiff: priceB - priceA,
          totalDiff: totalB - totalA,
          qtyDiff: qtyB - qtyA,

          priceChangePct: priceA
            ? ((priceB - priceA) /
                priceA) *
              100
            : null,
        };
      })
      .sort(
        (x, y) =>
          Math.abs(y.totalDiff) -
          Math.abs(x.totalDiff)
      );

    // --------------------------------------------------------
    // SUMMARY
    // --------------------------------------------------------

    const totalA = rows.reduce(
      (sum, row) =>
        sum + row.totalA,
      0
    );

    const totalB = rows.reduce(
      (sum, row) =>
        sum + row.totalB,
      0
    );

    const report = {
      outlet: selectedOutlet,

      // Kompatibilitas dengan struktur API sebelumnya.
      // Jika hanya satu supplier, supplier berisi data supplier.
      // Jika beberapa atau semua supplier, supplier = null.
      supplier:
        supplierIds.length === 1
          ? selectedSuppliers[0] || null
          : null,

      // Data supplier multi-select.
      suppliers: selectedSuppliers,

      supplierNames:
        supplierIds.length > 0
          ? selectedSuppliers.map(
              (s) => s.name
            )
          : suppliers.map(
              (s) => s.name
            ),

      periodA: {
        month: monthA,
        year: yearA,
      },

      periodB: {
        month: monthB,
        year: yearB,
      },

      summary: {
        totalA,
        totalB,

        diff: totalB - totalA,

        changePct: totalA
          ? ((totalB - totalA) /
              totalA) *
            100
          : null,

        qtyA: rows.reduce(
          (sum, row) =>
            sum + row.qtyA,
          0
        ),

        qtyB: rows.reduce(
          (sum, row) =>
            sum + row.qtyB,
          0
        ),

        itemCount: rows.length,
      },

      rows,
    };

    // --------------------------------------------------------
    // RESPONSE
    // --------------------------------------------------------

    return NextResponse.json({
      success: true,
      requiresOutlet: false,
      outlets,
      suppliers,
      data: report,
    });
  } catch (error) {
    console.error(
      "PERBANDINGAN HARGA OUTLET ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          "Gagal memuat perbandingan harga supplier outlet",
      },
      { status: 500 }
    );
  }
}
