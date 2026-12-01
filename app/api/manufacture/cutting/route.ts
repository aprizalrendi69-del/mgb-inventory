import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { changeOutletStock } from "@/lib/outlet-stock-ledger";

export const dynamic = "force-dynamic";

const ALLOWED = ["ADMIN", "ADMIN_PUSAT", "MANAGER", "GUDANG", "OUTLET_ADMIN", "STAFF_OUTLET"];
const ownOutlet = ["OUTLET_ADMIN", "STAFF_OUTLET"];
const LOSS_MARKER_REGEX = /\[\[CUTTING_LOSS:v1;shrinkage=([0-9.eE+-]+);trimming=([0-9.eE+-]+)\]\]/;

const fail = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });
const num = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
const round = (n: number, digits = 6) => Math.round((n + Number.EPSILON) * 10 ** digits) / 10 ** digits;
const normalized = (v: unknown) => String(v ?? "").trim().toLowerCase();
const hasOwn = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key);

function createLossNote(note: string | null, shrinkageQty: number, trimmingQty: number) {
  const marker = `[[CUTTING_LOSS:v1;shrinkage=${shrinkageQty};trimming=${trimmingQty}]]`;
  return [note, marker].filter(Boolean).join("\n");
}

function readLossMetadata(note: string | null | undefined) {
  const value = String(note ?? "");
  const match = value.match(LOSS_MARKER_REGEX);
  if (!match) return { note: value || null, shrinkageQty: 0, trimmingQty: 0 };
  return {
    note: value.replace(LOSS_MARKER_REGEX, "").trim() || null,
    shrinkageQty: round(num(match[1])),
    trimmingQty: round(num(match[2])),
  };
}

function serializeCuttingProcess<T extends { note?: string | null; byproductQty?: number | null }>(process: T) {
  const loss = readLossMetadata(process.note);
  return {
    ...process,
    note: loss.note,
    shrinkageQty: loss.shrinkageQty,
    trimmingQty: loss.trimmingQty,
    totalLossQty: round(loss.shrinkageQty + loss.trimmingQty),
  };
}

async function currentUser() {
  const store = await cookies();
  const cookie = store.get("erp-session") || store.get("session");
  if (!cookie?.value) return null;
  let id = 0;

  try {
    const session = await prisma.session.findUnique({
      where: { token: cookie.value },
      select: { expiresAt: true, user: { select: { id: true } } },
    });
    if (session && session.expiresAt > new Date()) id = session.user.id;
  } catch {
    // Fallback ke format session lama.
  }

  if (!id) {
    try {
      const parsed = JSON.parse(cookie.value);
      id = Number(parsed?.user?.id ?? parsed?.id ?? 0);
    } catch {
      // Cookie bukan JSON.
    }
  }
  if (!Number.isInteger(id) || id <= 0) return null;

  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true, outletId: true, active: true },
  });
  return user?.active ? user : null;
}

/** Stok aktual OutletStock: stock dalam satuan barang, baseStock dalam baseUnit. */
async function getOutletStocks(db: typeof prisma, outletId?: number) {
  const stocks = await db.outletStock.findMany({
    where: outletId ? { outletId } : undefined,
    include: {
      outlet: { select: { id: true, code: true, name: true } },
      barang: {
        select: {
          id: true, code: true, name: true, unit: true, baseUnit: true,
          conversionRate: true, source: true, active: true, purchasePrice: true,
        },
      },
    },
    orderBy: [{ outletId: "asc" }, { barangId: "asc" }],
  });

  return stocks.map((stock) => {
    const baseUnit = normalized(stock.barang.baseUnit || stock.barang.unit);
    const itemUnit = normalized(stock.barang.unit);
    const conversionRate = baseUnit === itemUnit ? 1 : num(stock.barang.conversionRate);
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
      averageCost: num(stock.averageCost) > 0 ? num(stock.averageCost) : num(stock.barang.purchasePrice) / safeRate,
      minimumStock: num(stock.minimumStock),
      source: stock.barang.source,
      active: stock.barang.active,
    };
  });
}

function isKg(item: { baseUnit?: string | null; unit?: string | null }) {
  return normalized(item.baseUnit || item.unit) === "kg";
}

function getConversionRate(item: { baseUnit?: string | null; unit?: string | null; conversionRate?: number | null }) {
  const sameUnit = normalized(item.baseUnit || item.unit) === normalized(item.unit);
  return sameUnit ? 1 : num(item.conversionRate);
}

/** GET histori Cutting Process dan stok outlet. User outlet dibatasi ke outlet sesi login. */
export async function GET(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return fail("Sesi login tidak ditemukan atau sudah kedaluwarsa. Silakan login ulang.", 401);

    const role = String(user.role ?? "").toUpperCase();
    if (!ALLOWED.includes(role)) return fail(`Role ${role || "(kosong)"} tidak memiliki akses ke Cutting Process.`, 403);

    const requestedOutletId = req.nextUrl.searchParams.get("outletId");
    let outletId: number | undefined;
    if (ownOutlet.includes(role)) {
      if (!user.outletId) return fail("Akun outlet belum terhubung ke outlet. Hubungi administrator.", 400);
      outletId = user.outletId;
    } else if (requestedOutletId) {
      outletId = Number(requestedOutletId);
      if (!Number.isInteger(outletId) || outletId <= 0) return fail("Outlet ID tidak valid.", 400);
    }

    const where = outletId ? { outletId } : {};
    const [historyResult, stockResult] = await Promise.allSettled([
      prisma.cuttingProcess.findMany({
        where,
        include: {
          outlet: { select: { id: true, code: true, name: true } },
          inputBarang: { select: { id: true, code: true, name: true, unit: true, baseUnit: true } },
          lines: {
            include: { barang: { select: { id: true, code: true, name: true, unit: true, baseUnit: true } } },
            orderBy: { id: "asc" },
          },
        },
        orderBy: [{ processDate: "desc" }, { id: "desc" }],
        take: 100,
      }),
      getOutletStocks(prisma, outletId),
    ]);

    if (historyResult.status === "rejected") {
      console.error("GET CUTTING HISTORY FAILED:", historyResult.reason);
      const detail = historyResult.reason instanceof Error ? historyResult.reason.message : String(historyResult.reason ?? "Unknown database error");
      return NextResponse.json({
        success: false,
        message: "Gagal mengambil histori Cutting Process.",
        detail: process.env.NODE_ENV === "development" ? detail : undefined,
      }, { status: 500 });
    }

    const data = historyResult.value.map((item) => serializeCuttingProcess(item));
    let stocks: Awaited<ReturnType<typeof getOutletStocks>> = [];
    let stockWarning: string | undefined;
    if (stockResult.status === "fulfilled") {
      stocks = stockResult.value;
    } else {
      console.error("GET CUTTING STOCK FAILED:", stockResult.reason);
      stockWarning = stockResult.reason instanceof Error ? stockResult.reason.message : "Gagal mengambil stok outlet.";
    }

    return NextResponse.json({
      success: true,
      data,
      history: data,
      stocks,
      outletStocks: stocks,
      stockWarning: process.env.NODE_ENV === "development" ? stockWarning : undefined,
      user: { id: user.id, role: user.role, outletId: user.outletId },
    });
  } catch (error) {
    console.error("GET CUTTING PROCESS:", error);
    const detail = error instanceof Error ? error.message : String(error ?? "Unknown error");
    return NextResponse.json({
      success: false,
      message: "Gagal memuat data Cutting Process.",
      detail: process.env.NODE_ENV === "development" ? detail : undefined,
    }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return fail("Tidak login.", 401);

    const role = String(user.role).toUpperCase();
    if (!ALLOWED.includes(role)) return fail("Tidak memiliki akses.", 403);

    let body: Record<string, unknown>;
    try {
      const parsed = await req.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fail("Format data request tidak valid.");
      body = parsed as Record<string, unknown>;
    } catch {
      return fail("Format data request tidak valid.");
    }

    const outletId = ownOutlet.includes(role) ? Number(user.outletId) : Number(body.outletId);
    const inputBarangId = Number(body.inputBarangId);

    // Barang hasil cutting opsional. ID wajib hanya jika qty hasil > 0.
    const rawManisBarangId = body.manisBarangId;
    const rawPedasBarangId = body.pedasBarangId;
    const manisBarangId = rawManisBarangId !== undefined && rawManisBarangId !== null && String(rawManisBarangId).trim() !== "" ? Number(rawManisBarangId) : null;
    const pedasBarangId = rawPedasBarangId !== undefined && rawPedasBarangId !== null && String(rawPedasBarangId).trim() !== "" ? Number(rawPedasBarangId) : null;

    const newLossMode = hasOwn(body, "shrinkageQty");
    const shrinkageQty = newLossMode ? num(body.shrinkageQty) : 0;
    const legacyByproductBarangId = body.byproductBarangId ? Number(body.byproductBarangId) : null;
    const legacyByproductQty = num(body.byproductQty);
    const inputQty = num(body.inputQty);
    const manisQty = num(body.manisQty);
    const pedasQty = num(body.pedasQty);
    const processDate = body.processDate ? new Date(`${String(body.processDate).slice(0, 10)}T12:00:00`) : new Date();
    const userNote = String(body.note ?? "").trim() || null;

    if (!Number.isInteger(outletId) || outletId <= 0 || !Number.isInteger(inputBarangId) || inputBarangId <= 0) {
      return fail("Outlet dan bahan baku wajib dipilih.");
    }
    if (!Number.isFinite(inputQty) || inputQty <= 0) return fail("Qty bahan baku harus lebih dari 0.");
    if (!Number.isFinite(manisQty) || !Number.isFinite(pedasQty) || manisQty < 0 || pedasQty < 0) {
      return fail("Qty Daging Manis dan Daging Pedas tidak valid.");
    }
    if (manisQty <= 0 && pedasQty <= 0) {
      return fail("Isi minimal salah satu hasil cutting: Daging Manis atau Daging Pedas.");
    }
    if (manisQty > 0 && (!manisBarangId || !Number.isInteger(manisBarangId) || manisBarangId <= 0)) {
      return fail("Pilih barang Daging Manis karena qty-nya diisi.");
    }
    if (pedasQty > 0 && (!pedasBarangId || !Number.isInteger(pedasBarangId) || pedasBarangId <= 0)) {
      return fail("Pilih barang Daging Pedas karena qty-nya diisi.");
    }

    if (newLossMode && (!Number.isFinite(shrinkageQty) || shrinkageQty < 0)) return fail("Qty penyusutan tidak valid dan tidak boleh negatif.");
    if (!newLossMode && (!Number.isFinite(legacyByproductQty) || legacyByproductQty < 0)) return fail("Qty byproduct tidak valid dan tidak boleh negatif.");
    if (legacyByproductBarangId !== null && (!Number.isInteger(legacyByproductBarangId) || legacyByproductBarangId <= 0)) return fail("Barang byproduct tidak valid.");
    if (!newLossMode && legacyByproductQty > 0 && !legacyByproductBarangId) return fail("Pilih barang byproduct jika qty byproduct diisi.");
    if (!Number.isFinite(processDate.getTime())) return fail("Tanggal cutting tidak valid.");
    if (ownOutlet.includes(role) && !user.outletId) return fail("Akun belum terhubung ke outlet.");

    const outputIds = [
      ...(manisQty > 0 && manisBarangId ? [manisBarangId] : []),
      ...(pedasQty > 0 && pedasBarangId ? [pedasBarangId] : []),
    ];
    const ids = [inputBarangId, ...outputIds, ...(!newLossMode && legacyByproductBarangId ? [legacyByproductBarangId] : [])];
    if (new Set(ids).size !== ids.length) return fail("Barang bahan baku, hasil cutting, dan byproduct harus berbeda.");

    const totalMainQty = round(manisQty + pedasQty);
    let trimmingQty = 0;
    if (newLossMode) {
      const allocatedQty = round(totalMainQty + shrinkageQty);
      if (allocatedQty > inputQty + 0.000001) return fail("Total hasil utama dan penyusutan tidak boleh melebihi qty bahan baku.");
      trimmingQty = round(inputQty - allocatedQty);
      if (trimmingQty < 0 && trimmingQty > -0.000001) trimmingQty = 0;
    } else {
      const legacyAllocated = round(totalMainQty + legacyByproductQty);
      if (legacyAllocated > inputQty + 0.000001) return fail("Total hasil utama dan byproduct tidak boleh melebihi qty bahan baku.");
    }

    const result = await prisma.$transaction(async (tx) => {
      const outlet = await tx.outlet.findUnique({
        where: { id: outletId },
        select: { id: true, code: true, name: true, active: true },
      });
      if (!outlet?.active) throw new Error("Outlet tidak ditemukan atau tidak aktif.");

      const products = await tx.barang.findMany({ where: { id: { in: ids }, active: true } });
      if (products.length !== ids.length) throw new Error("Salah satu barang tidak ditemukan atau tidak aktif.");
      const byId = new Map(products.map((product) => [product.id, product]));
      const input = byId.get(inputBarangId)!;
      const manis = manisQty > 0 && manisBarangId ? byId.get(manisBarangId)! : null;
      const pedas = pedasQty > 0 && pedasBarangId ? byId.get(pedasBarangId)! : null;
      const legacyByproduct = !newLossMode && legacyByproductBarangId ? byId.get(legacyByproductBarangId)! : null;

      const allItems = [input, ...(manis ? [manis] : []), ...(pedas ? [pedas] : []), ...(legacyByproduct ? [legacyByproduct] : [])];
      if (!allItems.every(isKg)) throw new Error("Cutting Process CK hanya menerima barang dengan Base Unit kg agar perhitungan HPP konsisten.");

      const producedItems = [...(manis ? [manis] : []), ...(pedas ? [pedas] : []), ...(legacyByproduct ? [legacyByproduct] : [])];
      if (producedItems.some((item) => item.source !== "CENTRAL")) {
        throw new Error("Barang hasil cutting harus menggunakan sumber CENTRAL agar dapat diproses melalui Transfer Antar Outlet.");
      }

      const inputStock = await tx.outletStock.findUnique({
        where: { outletId_barangId: { outletId, barangId: inputBarangId } },
      });
      if (!inputStock) throw new Error(`Stok bahan baku ${input.name} belum terdaftar di outlet ${outlet.name}.`);

      const inputRate = getConversionRate(input);
      if (!Number.isFinite(inputRate) || inputRate <= 0) throw new Error(`Conversion Rate bahan ${input.name} tidak valid.`);
      const availableBase = round(num(inputStock.stock) * inputRate);
      if (availableBase + 0.000001 < inputQty) throw new Error(`Stok ${input.name} di ${outlet.name} tidak cukup. Tersedia ${availableBase} kg.`);

      const storedAverageCost = num(inputStock.averageCost);
      const costPerKg = storedAverageCost > 0 ? storedAverageCost : num(input.purchasePrice) / inputRate;
      if (!Number.isFinite(costPerKg) || costPerKg < 0) throw new Error("HPP bahan baku tidak valid.");

      const totalInputCost = round(inputQty * costPerKg, 2);
      const saleableQty = totalMainQty;
      if (saleableQty <= 0) throw new Error("Total hasil utama tidak valid.");

      // Seluruh biaya dibebankan ke hasil utama yang benar-benar diproduksi.
      const equalCostPerKg = round(totalInputCost / saleableQty, 2);
      const count = await tx.cuttingProcess.count();
      const number = `CK-${Date.now()}-${String(count + 1).padStart(3, "0")}`;
      const savedNote = newLossMode ? createLossNote(userNote, shrinkageQty, trimmingQty) : userNote;

      const process = await tx.cuttingProcess.create({
        data: {
          number,
          outletId,
          inputBarangId,
          inputQty,
          inputUnitCost: costPerKg,
          saleableQty,
          unitCostPerKg: equalCostPerKg,
          byproductQty: newLossMode ? 0 : legacyByproductQty,
          processDate,
          note: savedNote,
          createdBy: user.id,
        },
      });

      const inputMovement = await changeOutletStock(tx, {
        outletId,
        barangId: inputBarangId,
        deltaBaseQty: -inputQty,
        reference: number,
        description: `Cutting CK - konsumsi bahan baku ${input.name}`,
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
          balance: round(inputMovement.stockAfter * inputRate),
          unitPrice: costPerKg,
          totalValue: totalInputCost,
          note: `Cutting CK ${number} • konsumsi ${input.name} • ${inputQty} kg`,
        },
      });

      const outputLines = [
        ...(manis && manisBarangId && manisQty > 0 ? [{ barangId: manisBarangId, outputType: "DAGING_MANIS", qty: manisQty, cost: equalCostPerKg }] : []),
        ...(pedas && pedasBarangId && pedasQty > 0 ? [{ barangId: pedasBarangId, outputType: "DAGING_PEDAS", qty: pedasQty, cost: equalCostPerKg }] : []),
        ...(!newLossMode && legacyByproduct && legacyByproductQty > 0 ? [{ barangId: legacyByproduct.id, outputType: "BYPRODUCT", qty: legacyByproductQty, cost: 0 }] : []),
      ];

      for (const line of outputLines) {
        const isLegacyByproduct = line.outputType === "BYPRODUCT";
        const movement = await changeOutletStock(tx, {
          outletId,
          barangId: line.barangId,
          deltaBaseQty: line.qty,
          reference: number,
          description: isLegacyByproduct
            ? `Cutting CK - byproduct ${legacyByproduct!.name}`
            : `Cutting CK - hasil ${line.outputType === "DAGING_MANIS" ? "Daging Manis" : "Daging Pedas"}`,
          unitCostBase: line.cost,
        });

        const product = byId.get(line.barangId)!;
        const conversion = getConversionRate(product);
        if (!Number.isFinite(conversion) || conversion <= 0) throw new Error(`Conversion Rate barang ${product.name} tidak valid.`);

        await tx.stockCard.create({
          data: {
            barangId: line.barangId,
            trxDate: processDate,
            trxType: isLegacyByproduct ? "CUTTING_BYPRODUCT" : "CUTTING_OUTPUT",
            trxNumber: number,
            referenceId: process.id,
            warehouse: `OUTLET:${outlet.code}`,
            qtyIn: line.qty,
            qtyOut: 0,
            balance: round(movement.stockAfter * conversion),
            unitPrice: line.cost,
            totalValue: round(line.qty * line.cost, 2),
            note: `Cutting CK ${number} • ${line.outputType} • ${line.qty} kg`,
          },
        });

        await tx.cuttingProcessLine.create({
          data: {
            processId: process.id,
            barangId: line.barangId,
            outputType: line.outputType,
            qty: line.qty,
            unitCostPerBase: line.cost,
            totalCost: round(line.qty * line.cost, 2),
          },
        });
      }

      const updatedStocks = await getOutletStocks(tx, outletId);
      const savedProcess = await tx.cuttingProcess.findUnique({
        where: { id: process.id },
        include: {
          outlet: true,
          inputBarang: true,
          lines: { include: { barang: true } },
        },
      });

      return {
        process: savedProcess ? serializeCuttingProcess(savedProcess) : null,
        stocks: updatedStocks,
      };
    }, { maxWait: 10000, timeout: 30000 });

    return NextResponse.json({
      success: true,
      message: "Cutting Process berhasil disimpan. Stok hanya bertambah untuk hasil utama yang diproduksi.",
      data: result.process,
      stocks: result.stocks,
      outletStocks: result.stocks,
    }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal menyimpan Cutting Process CK.";
    console.error("CREATE CUTTING PROCESS:", error);
    return fail(message, 400);
  }
}
