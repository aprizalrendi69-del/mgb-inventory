import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { changeOutletStock } from "@/lib/outlet-stock-ledger";

export const dynamic = "force-dynamic";

const ALLOWED = [
  "ADMIN",
  "ADMIN_PUSAT",
  "MANAGER",
  "GUDANG",
  "OUTLET_ADMIN",
  "STAFF_OUTLET",
];

const ownOutlet = ["OUTLET_ADMIN", "STAFF_OUTLET"];

const fail = (message: string, status = 400) =>
  NextResponse.json({ success: false, message }, { status });

const num = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const round = (n: number, digits = 6) =>
  Math.round((n + Number.EPSILON) * 10 ** digits) / 10 ** digits;

const normalized = (v: unknown) =>
  String(v ?? "").trim().toLowerCase();

async function currentUser() {
  const store = await cookies();
  const cookie =
    store.get("erp-session") || store.get("session");

  if (!cookie?.value) return null;

  let id = 0;

  try {
    const session = await prisma.session.findUnique({
      where: { token: cookie.value },
      select: {
        expiresAt: true,
        user: { select: { id: true } },
      },
    });

    if (session && session.expiresAt > new Date()) {
      id = session.user.id;
    }
  } catch {}

  if (!id) {
    try {
      const parsed = JSON.parse(cookie.value);
      id = Number(parsed?.user?.id ?? parsed?.id ?? 0);
    } catch {}
  }

  if (!Number.isInteger(id) || id <= 0) return null;

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      role: true,
      outletId: true,
      active: true,
    },
  });

  return user?.active ? user : null;
}

/**
 * Mengambil stok aktual dari OutletStock.
 *
 * stock        = stok sesuai unit barang
 * baseStock    = stok setelah dikonversi ke baseUnit
 * averageCost  = harga rata-rata yang tersimpan di OutletStock
 *
 * Data ini dikirim ke frontend agar stok CK bisa langsung ditampilkan.
 */
async function getOutletStocks(
  db: typeof prisma,
  outletId?: number,
) {
  const stocks = await db.outletStock.findMany({
    where: outletId ? { outletId } : undefined,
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
          unit: true,
          baseUnit: true,
          conversionRate: true,
          source: true,
          active: true,
        },
      },
    },
    orderBy: [
      { outletId: "asc" },
      { barangId: "asc" },
    ],
  });

  return stocks.map((stock) => {
    const unit = normalized(stock.barang.baseUnit || stock.barang.unit);
    const itemUnit = normalized(stock.barang.unit);

    const conversionRate =
      unit === itemUnit
        ? 1
        : num(stock.barang.conversionRate);

    const safeRate = conversionRate > 0 ? conversionRate : 1;

    return {
      outletId: stock.outletId,
      outlet: stock.outlet,
      barangId: stock.barangId,
      barang: stock.barang,
      stock: num(stock.stock),
      baseStock: round(num(stock.stock) * safeRate),
      unit: stock.barang.unit,
      baseUnit: stock.barang.baseUnit || stock.barang.unit,
      conversionRate: safeRate,
      averageCost: num(stock.averageCost),
      minimumStock: num(stock.minimumStock),
      source: stock.barang.source,
      active: stock.barang.active,
    };
  });
}

/**
 * GET
 *
 * Mengembalikan:
 * - Histori Cutting Process
 * - OutletStock aktual
 * - Informasi user
 *
 * Untuk ADMIN/PUSAT:
 * /api/cutting-process?outletId=ID
 *
 * Untuk OUTLET_ADMIN/STAFF_OUTLET:
 * otomatis menggunakan outlet milik user.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await currentUser();

    if (!user) return fail("Tidak login.", 401);

    const role = String(user.role).toUpperCase();

    if (!ALLOWED.includes(role)) {
      return fail("Tidak memiliki akses.", 403);
    }

    const params = req.nextUrl.searchParams;

    const requestedOutletId = params.get("outletId");

    let outletId: number | undefined;

    if (ownOutlet.includes(role)) {
      if (!user.outletId) {
        return fail("Akun belum terhubung ke outlet.", 400);
      }

      outletId = user.outletId;
    } else if (requestedOutletId) {
      outletId = Number(requestedOutletId);

      if (!Number.isInteger(outletId) || outletId <= 0) {
        return fail("Outlet ID tidak valid.");
      }
    }

    const where = outletId ? { outletId } : {};

    const [data, stocks] = await Promise.all([
      prisma.cuttingProcess.findMany({
        where,
        include: {
          outlet: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },
          inputBarang: {
            select: {
              id: true,
              code: true,
              name: true,
              unit: true,
              baseUnit: true,
            },
          },
          lines: {
            include: {
              barang: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  unit: true,
                  baseUnit: true,
                },
              },
            },
            orderBy: { id: "asc" },
          },
        },
        orderBy: [
          { processDate: "desc" },
          { id: "desc" },
        ],
        take: 100,
      }),
      getOutletStocks(prisma, outletId),
    ]);

    return NextResponse.json({
      success: true,
      data,
      stocks,
      outletStocks: stocks,
      user: {
        id: user.id,
        role: user.role,
        outletId: user.outletId,
      },
    });
  } catch (error) {
    console.error("GET CUTTING PROCESS:", error);

    return fail(
      "Gagal mengambil histori dan stok Cutting Process.",
      500,
    );
  }
}

/**
 * POST
 *
 * Proses:
 * 1. Validasi outlet CK.
 * 2. Validasi barang dan satuan KG.
 * 3. Kurangi bahan baku dari OutletStock CK.
 * 4. Tambahkan hasil cutting ke OutletStock CK.
 * 5. Simpan StockCard.
 * 6. Simpan CuttingProcess dan CuttingProcessLine.
 *
 * Seluruh proses menggunakan satu transaksi database.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();

    if (!user) return fail("Tidak login.", 401);

    const role = String(user.role).toUpperCase();

    if (!ALLOWED.includes(role)) {
      return fail("Tidak memiliki akses.", 403);
    }

    const body = await req.json();

    const outletId = ownOutlet.includes(role)
      ? Number(user.outletId)
      : Number(body.outletId);

    const inputBarangId = Number(body.inputBarangId);
    const manisBarangId = Number(body.manisBarangId);
    const pedasBarangId = Number(body.pedasBarangId);

    const byproductBarangId = body.byproductBarangId
      ? Number(body.byproductBarangId)
      : null;

    const inputQty = num(body.inputQty);
    const manisQty = num(body.manisQty);
    const pedasQty = num(body.pedasQty);
    const byproductQty = num(body.byproductQty);

    const processDate = body.processDate
      ? new Date(
          `${String(body.processDate).slice(0, 10)}T12:00:00`,
        )
      : new Date();

    const note = String(body.note ?? "").trim() || null;

    if (
      ![
        outletId,
        inputBarangId,
        manisBarangId,
        pedasBarangId,
      ].every(
        (v) => Number.isInteger(v) && v > 0,
      )
    ) {
      return fail(
        "Outlet, bahan baku, Daging Manis, dan Daging Pedas wajib dipilih.",
      );
    }

    if (
      byproductBarangId !== null &&
      (!Number.isInteger(byproductBarangId) ||
        byproductBarangId <= 0)
    ) {
      return fail("Barang byproduct tidak valid.");
    }

    const ids = [
      inputBarangId,
      manisBarangId,
      pedasBarangId,
      ...(byproductBarangId ? [byproductBarangId] : []),
    ];

    if (new Set(ids).size !== ids.length) {
      return fail(
        "Barang bahan baku, hasil cutting, dan byproduct harus berbeda.",
      );
    }

    if (
      inputQty <= 0 ||
      manisQty <= 0 ||
      pedasQty <= 0 ||
      byproductQty < 0
    ) {
      return fail(
        "Qty input, Daging Manis, dan Daging Pedas harus lebih dari 0. Byproduct tidak boleh negatif.",
      );
    }

    if (
      manisQty + pedasQty + byproductQty >
      inputQty + 0.000001
    ) {
      return fail(
        "Total hasil utama dan byproduct tidak boleh melebihi qty bahan baku.",
      );
    }

    if (byproductQty > 0 && !byproductBarangId) {
      return fail(
        "Pilih barang byproduct jika qty byproduct diisi.",
      );
    }

    if (!Number.isFinite(processDate.getTime())) {
      return fail("Tanggal cutting tidak valid.");
    }

    if (
      ownOutlet.includes(role) &&
      !user.outletId
    ) {
      return fail("Akun belum terhubung ke outlet.");
    }

    const result = await prisma.$transaction(
      async (tx) => {
        const outlet = await tx.outlet.findUnique({
          where: { id: outletId },
          select: {
            id: true,
            code: true,
            name: true,
            active: true,
          },
        });

        if (!outlet?.active) {
          throw new Error(
            "Outlet tidak ditemukan atau tidak aktif.",
          );
        }

        const products = await tx.barang.findMany({
          where: {
            id: { in: ids },
            active: true,
          },
        });

        if (products.length !== ids.length) {
          throw new Error(
            "Salah satu barang tidak ditemukan atau tidak aktif.",
          );
        }

        const byId = new Map(
          products.map((p) => [p.id, p]),
        );

        const input = byId.get(inputBarangId)!;
        const manis = byId.get(manisBarangId)!;
        const pedas = byId.get(pedasBarangId)!;

        const byproduct = byproductBarangId
          ? byId.get(byproductBarangId)!
          : null;

        const kg = (p: typeof input) =>
          normalized(p.baseUnit || p.unit) === "kg";

        if (
          ![
            input,
            manis,
            pedas,
            ...(byproduct ? [byproduct] : []),
          ].every(kg)
        ) {
          throw new Error(
            "Cutting Process CK hanya menerima barang dengan Base Unit kg agar HPP per kg konsisten.",
          );
        }

        if (
          [
            manis,
            pedas,
            ...(byproduct ? [byproduct] : []),
          ].some(
            (item) => item.source !== "CENTRAL",
          )
        ) {
          throw new Error(
            "Barang hasil cutting harus menggunakan sumber CENTRAL agar dapat diproses melalui Transfer Antar Outlet.",
          );
        }

        // ==========================================
        // CEK STOK BAHAN BAKU CK
        // ==========================================

        const inputStock =
          await tx.outletStock.findUnique({
            where: {
              outletId_barangId: {
                outletId,
                barangId: inputBarangId,
              },
            },
          });

        if (!inputStock) {
          throw new Error(
            `Stok bahan baku ${input.name} belum terdaftar di outlet ${outlet.name}.`,
          );
        }

        const inputRate =
          normalized(input.baseUnit || input.unit) ===
          normalized(input.unit)
            ? 1
            : num(input.conversionRate);

        if (inputRate <= 0) {
          throw new Error(
            `Conversion Rate bahan ${input.name} tidak valid.`,
          );
        }

        const availableBase =
          num(inputStock.stock) * inputRate;

        if (
          availableBase + 0.000001 <
          inputQty
        ) {
          throw new Error(
            `Stok ${input.name} di ${outlet.name} tidak cukup. Tersedia ${round(availableBase)} kg.`,
          );
        }

        // ==========================================
        // HITUNG HPP
        // ==========================================

        const costPerKg =
          num(inputStock.averageCost) > 0
            ? num(inputStock.averageCost) / inputRate
            : num(input.purchasePrice) / inputRate;

        if (
          !Number.isFinite(costPerKg) ||
          costPerKg < 0
        ) {
          throw new Error(
            "HPP bahan baku tidak valid.",
          );
        }

        const totalInputCost = round(
          inputQty * costPerKg,
          2,
        );

        const saleableQty = round(
          manisQty + pedasQty,
          6,
        );

        const equalCostPerKg =
          saleableQty > 0
            ? round(
                totalInputCost / saleableQty,
                2,
              )
            : 0;

        // ==========================================
        // NOMOR TRANSAKSI
        // ==========================================

        const count =
          await tx.cuttingProcess.count();

        const number =
          `CK-${Date.now()}-${String(
            count + 1,
          ).padStart(3, "0")}`;

        // ==========================================
        // SIMPAN HEADER CUTTING
        // ==========================================

        const process =
          await tx.cuttingProcess.create({
            data: {
              number,
              outletId,
              inputBarangId,
              inputQty,
              inputUnitCost: costPerKg,
              saleableQty,
              unitCostPerKg: equalCostPerKg,
              byproductQty,
              processDate,
              note,
              createdBy: user.id,
            },
          });

        // ==========================================
        // KURANGI STOK BAHAN BAKU CK
        // ==========================================

        const inputMovement =
          await changeOutletStock(tx, {
            outletId,
            barangId: inputBarangId,
            deltaBaseQty: -inputQty,
            reference: number,
            description:
              `Cutting CK - konsumsi bahan baku ${input.name}`,
          });

        await tx.stockCard.create({
          data: {
            barangId: inputBarangId,
            trxDate: processDate,
            trxType: "CUTTING_CONSUME",
            trxNumber: number,
            referenceId: process.id,
            warehouse: `OUTLET:${outlet.code}`,
            qtyIn: 0,
            qtyOut: inputQty,
            balance: round(
              inputMovement.stockAfter * inputRate,
            ),
            unitPrice: costPerKg,
            totalValue: totalInputCost,
            note:
              `Cutting CK ${number} • konsumsi ${input.name} • ${inputQty} kg`,
          },
        });

        // ==========================================
        // HASIL CUTTING
        // ==========================================

        const outputLines = [
          {
            barangId: manisBarangId,
            outputType: "DAGING_MANIS",
            qty: manisQty,
            cost: equalCostPerKg,
          },
          {
            barangId: pedasBarangId,
            outputType: "DAGING_PEDAS",
            qty: pedasQty,
            cost: equalCostPerKg,
          },
          ...(byproduct && byproductQty > 0
            ? [
                {
                  barangId: byproduct.id,
                  outputType: "BYPRODUCT",
                  qty: byproductQty,
                  cost: 0,
                },
              ]
            : []),
        ];

        for (const line of outputLines) {
          const movement =
            await changeOutletStock(tx, {
              outletId,
              barangId: line.barangId,
              deltaBaseQty: line.qty,
              reference: number,
              description:
                line.outputType === "BYPRODUCT"
                  ? `Cutting CK - byproduct ${byproduct!.name}`
                  : `Cutting CK - hasil ${
                      line.outputType === "DAGING_MANIS"
                        ? "Daging Manis"
                        : "Daging Pedas"
                    }`,
              unitCostBase: line.cost,
            });

          const product = byId.get(line.barangId)!;

          const conversion =
            normalized(
              product.baseUnit || product.unit,
            ) === normalized(product.unit)
              ? 1
              : num(product.conversionRate);

          if (conversion <= 0) {
            throw new Error(
              `Conversion Rate barang ${product.name} tidak valid.`,
            );
          }

          await tx.stockCard.create({
            data: {
              barangId: line.barangId,
              trxDate: processDate,
              trxType:
                line.outputType === "BYPRODUCT"
                  ? "CUTTING_BYPRODUCT"
                  : "CUTTING_OUTPUT",
              trxNumber: number,
              referenceId: process.id,
              warehouse: `OUTLET:${outlet.code}`,
              qtyIn: line.qty,
              qtyOut: 0,
              balance: round(
                movement.stockAfter * conversion,
              ),
              unitPrice: line.cost,
              totalValue: round(
                line.qty * line.cost,
                2,
              ),
              note:
                `Cutting CK ${number} • ${line.outputType} • ${line.qty} kg`,
            },
          });

          await tx.cuttingProcessLine.create({
            data: {
              processId: process.id,
              barangId: line.barangId,
              outputType: line.outputType,
              qty: line.qty,
              unitCostPerBase: line.cost,
              totalCost: round(
                line.qty * line.cost,
                2,
              ),
            },
          });
        }

        // ==========================================
        // AMBIL ULANG STOK SETELAH CUTTING
        // ==========================================

        const updatedStocks = await getOutletStocks(
          tx,
          outletId,
        );

        const savedProcess =
          await tx.cuttingProcess.findUnique({
            where: { id: process.id },
            include: {
              outlet: true,
              inputBarang: true,
              lines: {
                include: {
                  barang: true,
                },
              },
            },
          });

        return {
          process: savedProcess,
          stocks: updatedStocks,
        };
      },
      {
        maxWait: 10000,
        timeout: 30000,
      },
    );

    return NextResponse.json(
      {
        success: true,
        message:
          "Cutting Process berhasil disimpan dan stok CK telah diperbarui.",
        data: result.process,
        stocks: result.stocks,
        outletStocks: result.stocks,
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal menyimpan Cutting Process CK.";

    console.error(
      "CREATE CUTTING PROCESS:",
      error,
    );

    return fail(message, 400);
  }
}