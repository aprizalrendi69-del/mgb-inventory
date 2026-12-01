import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

async function currentUser() {
  const jar = await cookies();
  const session = jar.get("erp-session") || jar.get("session");
  if (!session?.value) return null;
  const db = await prisma.user.findFirst({
    where: { sessions: { some: { token: session.value, expiresAt: { gt: new Date() } } } },
    include: { outlet: true },
  });
  if (db?.active) return db;
  try {
    const parsed = JSON.parse(session.value);
    const id = Number(parsed?.user?.id ?? parsed?.id);
    if (!Number.isInteger(id) || id <= 0) return null;
    const user = await prisma.user.findUnique({ where: { id }, include: { outlet: true } });
    return user?.active ? user : null;
  } catch { return null; }
}
const fail = (message: string, status = 400) =>
  NextResponse.json({ success: false, message }, { status });
const central = (r: string) => ["ADMIN","ADMIN_PUSAT","MANAGER","GUDANG"].includes(r);
const outletRole = (r: string) => ["OUTLET_ADMIN", "ADMIN_OUTLET"].includes(r);

export async function GET(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return fail("Tidak login", 401);
    const role = String(user.role).toUpperCase();
    if (!central(role) && !outletRole(role)) return fail("Akses ditolak", 403);
    if (outletRole(role) && !user.outletId) return fail("Akun belum terhubung ke outlet", 400);

    const where = outletRole(role) ? { outletId: user.outletId! } : {};
    const { searchParams } = new URL(req.url);
    const requestedOutlet = Number(searchParams.get("outletId") || 0);
    const stockOutletId = outletRole(role) ? Number(user.outletId) : (Number.isInteger(requestedOutlet) && requestedOutlet > 0 ? requestedOutlet : 0);
    const [transfers, outlets, stocks] = await Promise.all([
      prisma.outletWarehouseTransfer.findMany({
        where,
        include: {
          outlet: { select: { id: true, code: true, name: true } },
          items: { include: { barang: { select: { id: true, code: true, name: true, unit: true } } } },
          createdBy: { select: { fullname: true } },
          receivedBy: { select: { fullname: true } },
        },
        orderBy: [{ transferDate: "desc" }, { id: "desc" }],
      }),
      central(role) ? prisma.outlet.findMany({ where: { active: true }, select: { id: true, code: true, name: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
      stockOutletId > 0
        ? prisma.outletStock.findMany({
            where: { outletId: stockOutletId, stock: { gt: 0 }, barang: { active: true } },
            include: { barang: { select: { id: true, code: true, name: true, unit: true, purchasePrice: true } } },
            orderBy: { barang: { name: "asc" } },
          })
        : Promise.resolve([]),
    ]);
    return NextResponse.json({
      success: true, role, currentOutletId: user.outletId ?? null, outlets,
      stocks: stocks.map(s => ({
        id: s.id, barangId: s.barangId, stock: Number(s.stock), averageCost: Number(s.averageCost),
        barang: s.barang,
      })),
      data: transfers.map(t => ({
        ...t,
        totalQty: t.items.reduce((a, i) => a + i.qty, 0),
        totalReceived: t.items.reduce((a, i) => a + i.receivedQty, 0),
        items: t.items.map(i => ({ ...i, remainingQty: Math.max(0, i.qty - i.receivedQty) })),
      })),
    });
  } catch (e: any) {
    console.error("OUTLET WAREHOUSE TRANSFER GET:", e);
    return fail(e?.message || "Gagal mengambil transfer outlet ke gudang", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return fail("Tidak login", 401);
    const role = String(user.role).toUpperCase();
    if (!central(role) && !outletRole(role)) return fail("Akses membuat transfer ditolak", 403);
    const body = await req.json();
    const outletId = outletRole(role) ? Number(user.outletId) : Number(body.outletId);
    if (!Number.isInteger(outletId) || outletId <= 0) return fail("Outlet asal tidak valid");
    if (outletRole(role) && outletId !== Number(user.outletId)) return fail("Tidak boleh membuat transfer dari outlet lain", 403);
    const transferDate = typeof body.transferDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.transferDate)
      ? new Date(`${body.transferDate}T12:00:00.000Z`) : new Date();
    if (!Array.isArray(body.items) || body.items.length === 0) return fail("Pilih minimal satu barang");
    const outlet = await prisma.outlet.findUnique({ where: { id: outletId } });
    if (!outlet?.active) return fail("Outlet tidak ditemukan atau tidak aktif");

    const aggregated = new Map<number, number>();
    for (const raw of body.items) {
      const barangId = Number(raw?.barangId), qty = Number(raw?.qty);
      if (!Number.isInteger(barangId) || barangId <= 0 || !Number.isFinite(qty) || qty <= 0) return fail("Barang atau qty transfer tidak valid");
      aggregated.set(barangId, (aggregated.get(barangId) || 0) + qty);
    }
    const ids = [...aggregated.keys()];
    const result = await prisma.$transaction(async tx => {
      const stocks = await tx.outletStock.findMany({ where: { outletId, barangId: { in: ids } }, include: { barang: true } });
      const stockMap = new Map(stocks.map(s => [s.barangId, s]));
      const rows: { barangId: number; qty: number; unitPrice: number }[] = [];
      for (const [barangId, qty] of aggregated) {
        const stock = stockMap.get(barangId);
        if (!stock || Number(stock.stock) + 1e-9 < qty) throw new Error(`Stok ${stock?.barang.name || `barang #${barangId}`} tidak cukup`);
        if (!stock.barang.active) throw new Error(`${stock.barang.name} tidak aktif`);
        const price = Number(stock.averageCost) > 0 ? Number(stock.averageCost) : Number(stock.barang.purchasePrice || 0);
        rows.push({ barangId, qty, unitPrice: price });
      }
      const existing = await tx.outletWarehouseTransfer.findMany({ select: { number: true } });
      let max = 0;
      for (const x of existing) { const m = x.number.match(/^TOG-(\d+)$/); if (m) max = Math.max(max, Number(m[1])); }
      const number = `TOG-${String(max + 1).padStart(5, "0")}`;
      const transfer = await tx.outletWarehouseTransfer.create({
        data: {
          number, outletId, transferDate, remarks: String(body.remarks || "").trim() || null,
          createdById: user.id,
          items: { create: rows },
        },
      });
      for (const row of rows) {
        const stock = stockMap.get(row.barangId)!;
        const updated = await tx.outletStock.updateMany({
          where: { outletId, barangId: row.barangId, stock: { gte: row.qty } },
          data: { stock: { decrement: row.qty } },
        });
        if (updated.count !== 1) throw new Error(`Stok ${stock.barang.name} berubah. Muat ulang sebelum mengirim.`);
        const after = Number(stock.stock) - row.qty;
        await tx.stockMutation.create({
          data: { outletId, barangId: row.barangId, type: "TRANSFER_OUT", qty: row.qty, stockBefore: Number(stock.stock), stockAfter: after, reference: number, description: `Transfer outlet ke gudang pusat ${number}`, trxDate: transferDate },
        });
        await tx.stockCard.create({
          data: { barangId: row.barangId, trxDate: transferDate, trxType: "OUTLET_TRANSFER_OUT", trxNumber: number, referenceId: transfer.id, warehouse: `OUTLET:${outlet.code}`, qtyOut: row.qty, balance: after, unitPrice: row.unitPrice, totalValue: row.qty * row.unitPrice, note: `Dikirim ke gudang pusat dari ${outlet.name}` },
        });
      }
      return transfer;
    });
    return NextResponse.json({ success: true, message: `Transfer ${result.number} berhasil dikirim. Stok outlet sudah dikurangi dan menunggu penerimaan gudang.`, data: result });
  } catch (e: any) {
    console.error("OUTLET WAREHOUSE TRANSFER POST:", e);
    return fail(e?.message || "Gagal membuat transfer", 400);
  }
}
