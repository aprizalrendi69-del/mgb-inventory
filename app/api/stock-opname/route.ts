import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * =========================================================
 * CURRENT USER
 * =========================================================
 */

async function getCurrentUser() {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get("erp-session");

    if (!session) return null;

    let sessionData: { id?: number | string };

    try {
      sessionData = JSON.parse(session.value);
    } catch {
      return null;
    }

    if (!sessionData?.id) return null;

    const user = await prisma.user.findUnique({
      where: { id: Number(sessionData.id) },
    });

    return user?.active ? user : null;
  } catch (error) {
    console.error("GET CURRENT USER ERROR:", error);
    return null;
  }
}

/*
 * Stock Opname Pusat hanya untuk user yang tidak terikat outlet.
 */
function isPusatUser(user: any) {
  return Boolean(user) && (user.outletId === null || user.outletId === undefined);
}

/*
 * =========================================================
 * GENERATE STOCK OPNAME CODE
 * =========================================================
 * Format: SO-YYYY-0001
 */

async function generateStockOpnameCode(tx: any, year: number) {
  const prefix = `SO-${year}-`;

  const existing = await tx.stockOpname.findMany({
    where: {
      code: { startsWith: prefix },
    },
    select: { code: true },
  });

  let nextNumber = 1;

  for (const item of existing) {
    const match = String(item.code).match(
      new RegExp(`^SO-${year}-(\\d+)$`)
    );

    if (!match) continue;

    const currentNumber = Number(match[1]);

    if (Number.isSafeInteger(currentNumber) && currentNumber >= nextNumber) {
      nextNumber = currentNumber + 1;
    }
  }

  return `${prefix}${String(nextNumber).padStart(4, "0")}`;
}

function parseDateOnly(value: unknown): Date | null {
  const input = String(value ?? "").trim();
  const match = input.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return date;
}

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { success: false, message },
    { status }
  );
}

/*
 * =========================================================
 * GET - STOCK OPNAME PUSAT
 * =========================================================
 */

export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return jsonError("Session user tidak ditemukan", 401);
    }

    if (!isPusatUser(user)) {
      return jsonError(
        "Stock Opname Pusat hanya dapat diakses oleh user Pusat",
        403
      );
    }

    const data = await prisma.stockOpname.findMany({
      where: { outletId: null },
      include: {
        items: {
          include: { barang: true },
        },
      },
      orderBy: { id: "desc" },
    });

    const result = data.map((item) => ({
      id: item.id,
      code: item.code,
      date: item.date,
      type: item.type,
      status: item.status,
      outletId: null,
      totalItem: item.items.length,
      totalDifference: item.items.reduce(
        (total, detail) => total + Number(detail.difference || 0),
        0
      ),
      items: item.items.map((detail) => ({
        id: detail.id,
        barangId: detail.barangId,
        code: detail.barang.code,
        barcode: detail.barang.barcode,
        name: detail.barang.name,
        unit: detail.barang.unit,
        systemQty: detail.systemQty,
        physicalQty: detail.physicalQty,
        difference: detail.difference,
        note: detail.note,
      })),
    }));

    return NextResponse.json({
      success: true,
      data: result,
      meta: {
        warehouse: "MAIN",
        outletId: null,
        scope: "PUSAT",
        total: result.length,
      },
    });
  } catch (error) {
    console.error("GET STOCK OPNAME PUSAT ERROR:", error);
    return jsonError("Gagal mengambil Stock Opname Pusat", 500);
  }
}

/*
 * =========================================================
 * POST - CREATE STOCK OPNAME PUSAT
 * =========================================================
 * Hanya barang CENTRAL, aktif, dan pernah memiliki StockCard
 * pada warehouse MAIN yang dimasukkan ke opname.
 */

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return jsonError("Session user tidak ditemukan", 401);
    }

    if (!isPusatUser(user)) {
      return jsonError(
        "Stock Opname Pusat hanya dapat dibuat oleh user Pusat",
        403
      );
    }

    let body: any;

    try {
      body = await req.json();
    } catch {
      return jsonError("Body request tidak valid", 400);
    }

    const scope = String(body?.scope ?? "PUSAT").trim().toUpperCase();

    if (scope !== "PUSAT") {
      return jsonError(
        "Stock Opname API ini khusus untuk scope PUSAT",
        400
      );
    }

    if (body?.onlyWithTransactions === false) {
      return jsonError(
        "Stock Opname Pusat wajib menggunakan barang yang memiliki transaksi Pusat",
        400
      );
    }

    /*
     * Default MONTHLY agar pembuatan dari frontend yang tidak
     * mengirim type tetap menjadi opname bulanan.
     */
    const requestedType = String(body?.type ?? "MONTHLY")
      .trim()
      .toUpperCase();

    if (requestedType !== "MONTHLY" && requestedType !== "WEEKLY") {
      return jsonError(
        "Tipe Stock Opname tidak valid. Gunakan MONTHLY atau WEEKLY",
        400
      );
    }

    const type = requestedType;
    const opnameDate = parseDateOnly(body?.date);

    if (!opnameDate) {
      return jsonError(
        "Tanggal Stock Opname wajib valid dengan format YYYY-MM-DD",
        400
      );
    }

    const year = opnameDate.getUTCFullYear();
    const MAX_RETRY = 5;
    let opname: any = null;

    for (let attempt = 1; attempt <= MAX_RETRY; attempt++) {
      try {
        opname = await prisma.$transaction(async (tx) => {
          const code = await generateStockOpnameCode(tx, year);

          const centralTransactions = await tx.stockCard.findMany({
            where: { warehouse: "MAIN" },
            select: { barangId: true },
            distinct: ["barangId"],
          });

          const transactionBarangIds = centralTransactions
            .map((transaction) => transaction.barangId)
            .filter(
              (barangId: unknown): barangId is number =>
                typeof barangId === "number" && Number.isFinite(barangId)
            );

          if (transactionBarangIds.length === 0) {
            throw new Error(
              "Belum ada transaksi barang di Pusat. Stock Opname tidak dapat dibuat."
            );
          }

          const barang = await tx.barang.findMany({
            where: {
              source: "CENTRAL",
              active: true,
              id: { in: transactionBarangIds },
            },
            orderBy: { name: "asc" },
          });

          if (barang.length === 0) {
            throw new Error(
              "Tidak ditemukan barang Pusat yang memiliki transaksi."
            );
          }

          const created = await tx.stockOpname.create({
            data: {
              code,
              date: opnameDate,
              type,
              status: "COUNTING",
              createdBy: user.id,
              outletId: null,
            },
          });

          await tx.stockOpnameItem.createMany({
            data: barang.map((item) => ({
              opnameId: created.id,
              barangId: item.id,
              systemQty: Number(item.stock || 0),
              physicalQty: Number(item.stock || 0),
              difference: 0,
            })),
          });

          return tx.stockOpname.findUnique({
            where: { id: created.id },
            include: {
              items: {
                include: { barang: true },
              },
            },
          });
        });

        break;
      } catch (error: any) {
        const isCodeCollision =
          error?.code === "P2002" &&
          Array.isArray(error?.meta?.target) &&
          error.meta.target.includes("code");

        if (!isCodeCollision || attempt === MAX_RETRY) {
          throw error;
        }

        console.warn(
          `Stock Opname code collision. Retry ${attempt}/${MAX_RETRY}`
        );

        await new Promise((resolve) => setTimeout(resolve, 50 * attempt));
      }
    }

    if (!opname) {
      throw new Error(
        "Stock Opname gagal dibuat setelah beberapa percobaan"
      );
    }

    return NextResponse.json({
      success: true,
      message:
        `Stock Opname ${type === "MONTHLY" ? "Bulanan" : "Mingguan"} Pusat berhasil dibuat dari barang yang memiliki transaksi Pusat`,
      data: {
        ...opname,
        warehouse: "MAIN",
        scope: "PUSAT",
        outletId: null,
        onlyWithTransactions: true,
        totalItem: Array.isArray(opname.items) ? opname.items.length : 0,
      },
    });
  } catch (error: any) {
    console.error("CREATE STOCK OPNAME PUSAT ERROR:", error);

    const message =
      typeof error?.message === "string" && error.message
        ? error.message
        : "Gagal membuat Stock Opname Pusat";

    /*
     * Kesalahan business-rule dari proses pembuatan (misalnya
     * tidak ada transaksi) dikembalikan sebagai 400, bukan 500.
     */
    if (
      message.includes("Belum ada transaksi") ||
      message.includes("Tidak ditemukan barang Pusat")
    ) {
      return jsonError(message, 400);
    }

    return jsonError("Gagal membuat Stock Opname Pusat", 500);
  }
}
