
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getLoginUser() {
  const store = await cookies();
  const cookie = store.get("erp-session");

  if (!cookie) {
    return { error: "Tidak login", status: 401 } as const;
  }

  let session: any;

  try {
    session = JSON.parse(cookie.value);
  } catch {
    return { error: "Session tidak valid", status: 401 } as const;
  }

  const id = Number(session?.id ?? session?.user?.id ?? 0);

  if (!Number.isInteger(id) || id <= 0) {
    return { error: "Session tidak valid", status: 401 } as const;
  }

  const user = await prisma.user.findUnique({
    where: { id },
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
  const isAdminPusat = role === "ADMIN";
  const isAdminOutlet =
    role === "ADMIN_OUTLET" || role === "OUTLET_ADMIN";

  if (!isAdminPusat && !isAdminOutlet) {
    return {
      error: "Anda tidak memiliki akses stock opname outlet",
      status: 403,
    } as const;
  }

  if (isAdminOutlet && (!user.outletId || !user.outlet)) {
    return {
      error: "User outlet belum terhubung dengan outlet",
      status: 400,
    } as const;
  }

  return {
    user,
    role,
    isAdminPusat,
    isAdminOutlet,
  } as const;
}

function parseDate(value: unknown): Date | null {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())
  ) {
    return null;
  }

  const [y, m, d] = value.trim().split("-").map(Number);

  const date = new Date(
    Date.UTC(y, m - 1, d, 0, 0, 0, 0)
  );

  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  )
    ? date
    : null;
}

function includeOpname() {
  return {
    outlet: {
      select: {
        id: true,
        code: true,
        name: true,
      },
    },
    items: {
      orderBy: {
        id: "asc" as const,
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
            sellingPrice: true,
          },
        },
      },
    },
  };
}

async function resolveOutlet(login: any, requested: unknown) {
  const id = login.isAdminOutlet
    ? Number(login.user.outletId)
    : Number(requested ?? 0);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Outlet wajib dipilih.");
  }

  if (
    login.isAdminOutlet &&
    Number(requested || id) !== id
  ) {
    throw new Error(
      "Anda tidak dapat membuat stock opname untuk outlet lain."
    );
  }

  const outlet = await prisma.outlet.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      name: true,
      active: true,
    },
  });

  if (!outlet) {
    throw new Error("Outlet tidak ditemukan.");
  }

  if (!outlet.active) {
    throw new Error("Outlet sedang tidak aktif.");
  }

  return outlet;
}

/**
 * Mengambil barang yang benar-benar pernah memiliki transaksi
 * pada outlet tertentu.
 *
 * Hanya ID barang yang dikembalikan agar:
 * - Tidak membuat duplikasi barang.
 * - Tidak bergantung pada saldo stok saat ini.
 * - Barang dengan stok 0 tetap dapat masuk Stock Opname.
 */
async function getTransactedBarangIds(outletId: number) {
  const [
    outletPurchaseItems,
    outletReceiptItems,
    outletSaleItems,
    outletTransferItems,
    outletWarehouseTransferItems,
    outletStockOuts,
    stockMutations,
    deliveryItems,
    deliveryRequestItems,
    outletAdjustmentItems,
    manufactureOrderItems,
    cuttingProcesses,
    cuttingProcessLines,
    stockWastes,
    wasteDocumentItems,
  ] = await Promise.all([
    // Pembelian outlet.
    prisma.outletPurchaseItem.findMany({
      where: {
        purchase: {
          is: { outletId },
        },
      },
      select: {
        barangId: true,
      },
    }),

    // Penerimaan barang dari supplier.
    prisma.outletReceiptItem.findMany({
      where: {
        receipt: {
          is: { outletId },
        },
      },
      select: {
        barangId: true,
      },
    }),

    // Penjualan barang outlet.
    prisma.outletSaleItem.findMany({
      where: {
        sale: {
          is: { outletId },
        },
        barangId: {
          not: null,
        },
      },
      select: {
        barangId: true,
      },
    }),

    // Transfer antar outlet, termasuk barang yang pernah dikirim
    // atau diterima oleh outlet tujuan.
    prisma.outletTransferItem.findMany({
      where: {
        transfer: {
          is: { outletId },
        },
      },
      select: {
        barangId: true,
      },
    }),

    // Transfer dari gudang pusat ke outlet.
    prisma.outletWarehouseTransferItem.findMany({
      where: {
        transfer: {
          is: { outletId },
        },
      },
      select: {
        barangId: true,
      },
    }),

    // Pengeluaran stok outlet.
    prisma.outletStockOut.findMany({
      where: {
        outletId,
      },
      select: {
        barangId: true,
      },
    }),

    // Mutasi stok yang tercatat atas outlet.
    prisma.stockMutation.findMany({
      where: {
        outletId,
      },
      select: {
        barangId: true,
      },
    }),

    // Delivery yang terhubung ke outlet.
    prisma.deliveryItem.findMany({
      where: {
        delivery: {
          is: { outletId },
        },
      },
      select: {
        barangId: true,
      },
    }),

    // Permintaan barang outlet.
    prisma.deliveryRequestItem.findMany({
      where: {
        deliveryRequest: {
          is: { outletId },
        },
      },
      select: {
        barangId: true,
      },
    }),

    // Penyesuaian stok outlet.
    prisma.outletAdjustmentItem.findMany({
      where: {
        adjustment: {
          is: { outletId },
        },
      },
      select: {
        barangId: true,
      },
    }),

    // Pemakaian barang pada proses produksi outlet.
    prisma.manufactureOrderItem.findMany({
      where: {
        order: {
          is: { outletId },
        },
      },
      select: {
        barangId: true,
      },
    }),

    // Barang input pada proses cutting.
    prisma.cuttingProcess.findMany({
      where: {
        outletId,
      },
      select: {
        inputBarangId: true,
      },
    }),

    // Barang hasil/output proses cutting.
    prisma.cuttingProcessLine.findMany({
      where: {
        process: {
          is: { outletId },
        },
      },
      select: {
        barangId: true,
      },
    }),

    // Waste outlet yang dibuat oleh user yang terhubung
    // ke outlet tersebut.
    prisma.stockWaste.findMany({
      where: {
        user: {
          is: { outletId },
        },
      },
      select: {
        barangId: true,
      },
    }),

    // Detail dokumen waste yang terhubung dengan StockWaste
    // milik user outlet.
    prisma.wasteDocumentItem.findMany({
      where: {
        document: {
          is: {
            stockWaste: {
              is: {
                user: {
                  is: { outletId },
                },
              },
            },
          },
        },
      },
      select: {
        barangId: true,
      },
    }),
  ]);

  const ids = new Set<number>();

  for (const item of outletPurchaseItems) {
    ids.add(Number(item.barangId));
  }

  for (const item of outletReceiptItems) {
    ids.add(Number(item.barangId));
  }

  for (const item of outletSaleItems) {
    if (item.barangId != null) {
      ids.add(Number(item.barangId));
    }
  }

  for (const item of outletTransferItems) {
    ids.add(Number(item.barangId));
  }

  for (const item of outletWarehouseTransferItems) {
    ids.add(Number(item.barangId));
  }

  for (const item of outletStockOuts) {
    ids.add(Number(item.barangId));
  }

  for (const item of stockMutations) {
    ids.add(Number(item.barangId));
  }

  for (const item of deliveryItems) {
    ids.add(Number(item.barangId));
  }

  for (const item of deliveryRequestItems) {
    ids.add(Number(item.barangId));
  }

  for (const item of outletAdjustmentItems) {
    ids.add(Number(item.barangId));
  }

  for (const item of manufactureOrderItems) {
    ids.add(Number(item.barangId));
  }

  for (const item of cuttingProcesses) {
    ids.add(Number(item.inputBarangId));
  }

  for (const item of cuttingProcessLines) {
    ids.add(Number(item.barangId));
  }

  for (const item of stockWastes) {
    ids.add(Number(item.barangId));
  }

  for (const item of wasteDocumentItems) {
    ids.add(Number(item.barangId));
  }

  return Array.from(ids).filter(
    (id) => Number.isInteger(id) && id > 0
  );
}

// GET: daftar dokumen + stok master outlet aktif + detail dokumen terpilih.
export async function GET(req: NextRequest) {
  try {
    const login = await getLoginUser();

    if ("error" in login) {
      return NextResponse.json(
        {
          success: false,
          message: login.error,
        },
        { status: login.status }
      );
    }

    const params = new URL(req.url).searchParams;

    const requestedOutletId = Number(
      params.get("outletId") ?? 0
    );

    const opnameId = Number(
      params.get("opnameId") ?? 0
    );

    const outletId = login.isAdminOutlet
      ? Number(login.user.outletId)
      : requestedOutletId;

    const stockWhere: any = {};
    const masterWhere: any = { aktif: true };

    if (outletId > 0) {
      stockWhere.outletId = outletId;
      masterWhere.outletId = outletId;
    } else if (login.isAdminOutlet) {
      stockWhere.outletId = Number(login.user.outletId);
      masterWhere.outletId = Number(login.user.outletId);
    }

    const masters = await prisma.outletBarang.findMany({
      where: masterWhere,
      select: {
        outletId: true,
        barangId: true,
      },
    });

    const masterSet = new Set(
      masters.map(
        (x) => `${x.outletId}:${x.barangId}`
      )
    );

    const stocks = await prisma.outletStock.findMany({
      where: stockWhere,
      include: {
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
            purchasePrice: true,
            sellingPrice: true,
          },
        },
      },
      orderBy: [
        { outlet: { name: "asc" } },
        { barang: { name: "asc" } },
      ],
    });

    const filteredStocks = stocks.filter((s) =>
      masterSet.has(`${s.outletId}:${s.barangId}`)
    );

    // Halaman Stock Opname Outlet tidak boleh membaca dokumen pusat
    // yang outletId-nya NULL.
    const opnameWhere: any = {
      outletId: { not: null },
    };

    if (outletId > 0) {
      opnameWhere.outletId = outletId;
    } else if (login.isAdminOutlet) {
      opnameWhere.outletId = Number(login.user.outletId);
    }

    const opnames = await prisma.stockOpname.findMany({
      where: opnameWhere,
      include: includeOpname(),
      orderBy: [
        { createdAt: "desc" },
        { id: "desc" },
      ],
    });

    let selectedOpname = null;

    if (opnameId > 0) {
      selectedOpname = await prisma.stockOpname.findFirst({
        where: {
          id: opnameId,
          outletId:
            outletId > 0
              ? outletId
              : { not: null },
        },
        include: includeOpname(),
      });

      if (
        selectedOpname &&
        login.isAdminOutlet &&
        Number(selectedOpname.outletId) !==
          Number(login.user.outletId)
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Akses dokumen ditolak.",
          },
          { status: 403 }
        );
      }
    }

    const activeOutlet =
      outletId > 0
        ? await prisma.outlet.findUnique({
            where: { id: outletId },
            select: {
              id: true,
              code: true,
              name: true,
            },
          })
        : null;

    return NextResponse.json({
      success: true,
      user: {
        id: login.user.id,
        fullname: login.user.fullname,
        role: login.role,
        outletId: login.user.outletId,
      },
      outlet: activeOutlet ?? login.user.outlet ?? null,
      data: filteredStocks,
      opnames,
      opname: selectedOpname,
    });
  } catch (error: any) {
    console.error(
      "GET OUTLET STOCK OPNAME ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          error?.message ||
          "Gagal mengambil data stock opname.",
      },
      { status: 500 }
    );
  }
}

// POST: buat dokumen DRAFT.
// Hanya barang Master Outlet aktif yang pernah bertransaksi
// yang akan dimasukkan ke snapshot dokumen.
export async function POST(req: NextRequest) {
  try {
    const login = await getLoginUser();

    if ("error" in login) {
      return NextResponse.json(
        {
          success: false,
          message: login.error,
        },
        { status: login.status }
      );
    }

    const body = await req.json().catch(() => null);

    if (!body) {
      return NextResponse.json(
        {
          success: false,
          message: "Body request tidak valid.",
        },
        { status: 400 }
      );
    }

    const type = String(body.type ?? "").toUpperCase();

    if (type !== "WEEKLY" && type !== "MONTHLY") {
      return NextResponse.json(
        {
          success: false,
          message: "Pilih jenis Weekly atau Monthly.",
        },
        { status: 400 }
      );
    }

    const date = parseDate(body.date);

    if (!date) {
      return NextResponse.json(
        {
          success: false,
          message: "Tanggal stock opname tidak valid.",
        },
        { status: 400 }
      );
    }

    const outlet = await resolveOutlet(
      login as any,
      body.outletId
    );

    // Batas hari UTC sesuai parseDate().
    const dayEnd = new Date(date);
    dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

    const duplicate = await prisma.stockOpname.findFirst({
      where: {
        outletId: outlet.id,
        type: type as any,
        date: {
          gte: date,
          lt: dayEnd,
        },
        status: {
          not: "REJECTED",
        },
      },
      select: {
        id: true,
        code: true,
        status: true,
      },
    });

    if (duplicate) {
      return NextResponse.json(
        {
          success: false,
          message: `Dokumen ${duplicate.code} untuk jenis dan tanggal tersebut sudah ada.`,
          data: duplicate,
        },
        { status: 409 }
      );
    }

    // Ambil Master Barang Outlet aktif.
    const masters = await prisma.outletBarang.findMany({
      where: {
        outletId: outlet.id,
        aktif: true,
      },
      select: {
        barangId: true,
      },
    });

    const masterBarangIds = Array.from(
      new Set(
        masters
          .map((x) => Number(x.barangId))
          .filter(
            (id) => Number.isInteger(id) && id > 0
          )
      )
    );

    if (!masterBarangIds.length) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Master Barang Outlet aktif masih kosong. Tambahkan barang terlebih dahulu.",
        },
        { status: 400 }
      );
    }

    // Ambil seluruh barang yang pernah memiliki transaksi outlet.
    const transactedBarangIds =
      await getTransactedBarangIds(outlet.id);

    const transactedSet = new Set(
      transactedBarangIds
    );

    // Irisan Master Outlet aktif dengan barang yang pernah bertransaksi.
    const validBarangIds = masterBarangIds
      .filter((id) => transactedSet.has(id))
      .sort((a, b) => a - b);

    if (!validBarangIds.length) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Belum ada barang Master Outlet aktif yang memiliki riwayat transaksi. Barang yang belum pernah bertransaksi tidak dimasukkan ke Stock Opname.",
          meta: {
            masterBarangCount: masterBarangIds.length,
            transactedBarangCount:
              transactedBarangIds.length,
            itemCount: 0,
          },
        },
        { status: 400 }
      );
    }

    // Ambil stok saat ini. Jika record OutletStock tidak ada,
    // systemQty menggunakan 0. Riwayat transaksi tetap membuat
    // barang tersebut masuk ke dokumen.
    const stocks = await prisma.outletStock.findMany({
      where: {
        outletId: outlet.id,
        barangId: {
          in: validBarangIds,
        },
      },
      select: {
        id: true,
        barangId: true,
        stock: true,
      },
    });

    const stockByBarang = new Map<number, number>(
      stocks.map((x) => [
        Number(x.barangId),
        Number(x.stock ?? 0),
      ])
    );

    const last = await prisma.stockOpname.findFirst({
      orderBy: {
        id: "desc",
      },
      select: {
        id: true,
      },
    });

    const code = `SO-${String(
      (last?.id ?? 0) + 1
    ).padStart(5, "0")}`;

    const created = await prisma.stockOpname.create({
      data: {
        code,
        outletId: outlet.id,
        date,
        type: type as any,
        status: "DRAFT",
        createdBy: login.user.id,
        items: {
          create: validBarangIds.map((barangId) => {
            const systemQty =
              stockByBarang.get(barangId) ?? 0;

            return {
              barangId,
              systemQty,
              physicalQty: systemQty,
              difference: 0,
              note: null,
            };
          }),
        },
      },
      include: includeOpname(),
    });

    return NextResponse.json(
      {
        success: true,
        message:
          "Dokumen Stock Opname berhasil dibuat. Barang yang dimasukkan hanya barang yang memiliki riwayat transaksi.",
        data: created,
        meta: {
          status: "DRAFT",
          masterBarangCount: masterBarangIds.length,
          transactedBarangCount:
            transactedBarangIds.length,
          itemCount: created.items.length,
          stockChanged: false,
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error(
      "CREATE OUTLET STOCK OPNAME ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          error?.message ||
          "Gagal membuat dokumen stock opname.",
      },
      { status: 500 }
    );
  }
}

// PUT: simpan hitungan hanya selama dokumen masih DRAFT.
export async function PUT(req: NextRequest) {
  try {
    const login = await getLoginUser();

    if ("error" in login) {
      return NextResponse.json(
        {
          success: false,
          message: login.error,
        },
        { status: login.status }
      );
    }

    const body = await req.json().catch(() => null);

    const opnameId = Number(
      body?.opnameId ?? body?.id ?? 0
    );

    if (!Number.isInteger(opnameId) || opnameId <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: "ID dokumen tidak valid.",
        },
        { status: 400 }
      );
    }

    if (!Array.isArray(body?.items)) {
      return NextResponse.json(
        {
          success: false,
          message: "Daftar barang tidak valid.",
        },
        { status: 400 }
      );
    }

    const opname = await prisma.stockOpname.findUnique({
      where: { id: opnameId },
      select: {
        id: true,
        outletId: true,
        status: true,
        code: true,
      },
    });

    if (!opname) {
      return NextResponse.json(
        {
          success: false,
          message: "Dokumen tidak ditemukan.",
        },
        { status: 404 }
      );
    }

    if (
      login.isAdminOutlet &&
      Number(opname.outletId) !==
        Number(login.user.outletId)
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Anda tidak dapat mengubah dokumen outlet lain.",
        },
        { status: 403 }
      );
    }

    if (
      String(opname.status).toUpperCase() !== "DRAFT"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: `Dokumen ${opname.code} terkunci karena status ${opname.status}.`,
        },
        { status: 409 }
      );
    }

    const parsed = body.items.map(
      (item: any, index: number) => ({
        itemId: Number(item.itemId ?? item.id ?? 0),
        physicalQty: Number(item.physicalQty),
        note:
          item.note === undefined
            ? undefined
            : String(item.note ?? "").trim(),
        index,
      })
    );

    const invalid = parsed.find(
      (x) =>
        !Number.isInteger(x.itemId) ||
        x.itemId <= 0 ||
        !Number.isFinite(x.physicalQty) ||
        x.physicalQty < 0
    );

    if (invalid) {
      return NextResponse.json(
        {
          success: false,
          message: `Data barang pada baris ${invalid.index + 1} tidak valid.`,
        },
        { status: 400 }
      );
    }

    if (
      new Set(parsed.map((x) => x.itemId)).size !==
      parsed.length
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Ada item yang dikirim lebih dari satu kali.",
        },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(
      async (tx) => {
        const existing =
          await tx.stockOpnameItem.findMany({
            where: { opnameId },
            select: {
              id: true,
              systemQty: true,
            },
          });

        const allowed = new Map<number, any>(
          existing.map((x: any) => [
            Number(x.id),
            x,
          ])
        );

        for (const item of parsed) {
          const target = allowed.get(item.itemId);

          if (!target) {
            throw new Error(
              `Item ${item.itemId} bukan bagian dari dokumen ini.`
            );
          }

          const physicalQty = item.physicalQty;

          await tx.stockOpnameItem.update({
            where: {
              id: item.itemId,
            },
            data: {
              physicalQty,
              difference:
                physicalQty -
                Number(target.systemQty),
              ...(item.note !== undefined
                ? {
                    note: item.note || null,
                  }
                : {}),
            },
          });
        }

        return tx.stockOpname.findUnique({
          where: { id: opnameId },
          include: includeOpname(),
        });
      }
    );

    return NextResponse.json({
      success: true,
      message: "Draft Stock Opname berhasil disimpan.",
      data: result,
    });
  } catch (error: any) {
    console.error(
      "SAVE OUTLET STOCK OPNAME DRAFT ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          error?.message ||
          "Gagal menyimpan Draft.",
      },
      { status: 500 }
    );
  }
}

// PATCH: submit dokumen.
// COUNTING merupakan status antrean Approval.
export async function PATCH(req: NextRequest) {
  try {
    const login = await getLoginUser();

    if ("error" in login) {
      return NextResponse.json(
        {
          success: false,
          message: login.error,
        },
        { status: login.status }
      );
    }

    const body = await req.json().catch(() => null);

    const opnameId = Number(
      body?.opnameId ?? body?.id ?? 0
    );

    if (!Number.isInteger(opnameId) || opnameId <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: "ID dokumen tidak valid.",
        },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(
      async (tx) => {
        const opname =
          await tx.stockOpname.findUnique({
            where: { id: opnameId },
            include: {
              items: {
                select: {
                  id: true,
                  physicalQty: true,
                },
              },
            },
          });

        if (!opname) {
          throw new Error("Dokumen tidak ditemukan.");
        }

        if (
          login.isAdminOutlet &&
          Number(opname.outletId) !==
            Number(login.user.outletId)
        ) {
          throw new Error(
            "Anda tidak dapat mengirim dokumen outlet lain."
          );
        }

        if (
          String(opname.status).toUpperCase() !== "DRAFT"
        ) {
          throw new Error(
            "Dokumen sudah dikirim atau sudah diproses."
          );
        }

        if (!opname.items.length) {
          throw new Error(
            "Dokumen tidak memiliki barang."
          );
        }

        return tx.stockOpname.update({
          where: { id: opnameId },
          data: {
            status: "COUNTING",
          },
          include: includeOpname(),
        });
      }
    );

    return NextResponse.json({
      success: true,
      message:
        "Stock Opname berhasil dikirim ke halaman Approval.",
      data: result,
      meta: {
        status: "COUNTING",
        requiresApproval: true,
        stockChanged: false,
      },
    });
  } catch (error: any) {
    console.error(
      "SUBMIT OUTLET STOCK OPNAME ERROR:",
      error
    );

    const message =
      error?.message ||
      "Gagal mengirim Stock Opname.";

    return NextResponse.json(
      {
        success: false,
        message,
      },
      {
        status: message.includes("tidak ditemukan")
          ? 404
          : 409,
      }
    );
  }
}

// DELETE: hanya Draft yang boleh dihapus.
export async function DELETE(req: NextRequest) {
  try {
    const login = await getLoginUser();

    if ("error" in login) {
      return NextResponse.json(
        {
          success: false,
          message: login.error,
        },
        { status: login.status }
      );
    }

    const params = new URL(req.url).searchParams;
    const body = await req.json().catch(() => ({}));

    const opnameId = Number(
      params.get("opnameId") ??
        body?.opnameId ??
        body?.id ??
        0
    );

    if (!Number.isInteger(opnameId) || opnameId <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: "ID dokumen tidak valid.",
        },
        { status: 400 }
      );
    }

    const opname = await prisma.stockOpname.findUnique({
      where: { id: opnameId },
      select: {
        id: true,
        code: true,
        outletId: true,
        status: true,
      },
    });

    if (!opname) {
      return NextResponse.json(
        {
          success: false,
          message: "Dokumen tidak ditemukan.",
        },
        { status: 404 }
      );
    }

    if (
      login.isAdminOutlet &&
      Number(opname.outletId) !==
        Number(login.user.outletId)
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Anda tidak dapat menghapus dokumen outlet lain.",
        },
        { status: 403 }
      );
    }

    if (
      String(opname.status).toUpperCase() !== "DRAFT"
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Dokumen yang sudah dikirim ke Approval tidak dapat dihapus.",
        },
        { status: 409 }
      );
    }

    await prisma.stockOpname.delete({
      where: { id: opnameId },
    });

    return NextResponse.json({
      success: true,
      message: `Dokumen ${opname.code} berhasil dihapus.`,
    });
  } catch (error: any) {
    console.error(
      "DELETE OUTLET STOCK OPNAME ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          error?.message ||
          "Gagal menghapus dokumen.",
      },
      { status: 500 }
    );
  }
}
