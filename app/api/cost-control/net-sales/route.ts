import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normalizeRole(value: unknown) {
  return String(value ?? "").toUpperCase().trim().replace(/[\s-]+/g, "_");
}

async function currentUser() {
  const store = await cookies();
  const cookie = store.get("erp-session");
  if (!cookie) return null;
  try {
    const value = JSON.parse(cookie.value);
    return value?.user ?? value;
  } catch {
    return null;
  }
}

async function resolveOutletId(user: any) {
  const fromSession = Number(user?.outletId ?? user?.outlet?.id ?? 0);
  if (Number.isInteger(fromSession) && fromSession > 0) return fromSession;
  const userId = Number(user?.id ?? user?.userId ?? 0);
  if (userId <= 0) return 0;
  const dbUser = await prisma.user.findUnique({ where: { id: userId }, select: { outletId: true } });
  return Number(dbUser?.outletId ?? 0);
}

function periodDate(value: unknown) {
  const raw = String(value ?? "");
  if (!/^\d{4}-\d{2}$/.test(raw)) return null;
  const [year, month] = raw.split("-").map(Number);
  if (month < 1 || month > 12) return null;
  return new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
}

export async function GET(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return NextResponse.json({ success: false, message: "Tidak login" }, { status: 401 });
    const role = normalizeRole(user.role);
    const outletAdmin = ["OUTLET_ADMIN", "ADMIN_OUTLET"].includes(role);
    const centralAdmin = ["ADMIN", "CENTRAL_ADMIN", "ADMIN_PUSAT"].includes(role);
    if (!outletAdmin && !centralAdmin) return NextResponse.json({ success: false, message: "Tidak memiliki akses" }, { status: 403 });

    const month = req.nextUrl.searchParams.get("month") ?? "";
    const date = periodDate(month);
    if (!date) return NextResponse.json({ success: false, message: "Periode bulan tidak valid" }, { status: 400 });

    const ownOutletId = outletAdmin ? await resolveOutletId(user) : 0;
    if (outletAdmin && ownOutletId <= 0) return NextResponse.json({ success: false, message: "Akun belum terhubung ke outlet" }, { status: 400 });

    const requested = Number(req.nextUrl.searchParams.get("outletId") ?? 0);
    const where: any = { periodDate: date };
    if (outletAdmin) where.outletId = ownOutletId;
    else if (requested > 0) where.outletId = requested;

    const records = await prisma.netSalesRecord.findMany({
      where,
      include: { outlet: { select: { id: true, name: true } } },
      orderBy: { outlet: { name: "asc" } },
    });
    return NextResponse.json({ success: true, data: records });
  } catch (error) {
    console.error("NET SALES GET ERROR", error);
    return NextResponse.json({ success: false, message: "Gagal membaca Net Sales" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return NextResponse.json({ success: false, message: "Tidak login" }, { status: 401 });
    const role = normalizeRole(user.role);
    const outletAdmin = ["OUTLET_ADMIN", "ADMIN_OUTLET"].includes(role);
    const centralAdmin = ["ADMIN", "CENTRAL_ADMIN", "ADMIN_PUSAT"].includes(role);
    if (!outletAdmin && !centralAdmin) return NextResponse.json({ success: false, message: "Tidak memiliki akses" }, { status: 403 });

    const body = await req.json();
    const date = periodDate(body?.month);
    if (!date) return NextResponse.json({ success: false, message: "Periode bulan tidak valid" }, { status: 400 });
    const ownOutletId = outletAdmin ? await resolveOutletId(user) : 0;
    if (outletAdmin && ownOutletId <= 0) return NextResponse.json({ success: false, message: "Akun belum terhubung ke outlet" }, { status: 400 });

    const entries = Array.isArray(body?.records) ? body.records : [];
    if (!entries.length) return NextResponse.json({ success: false, message: "Tidak ada Net Sales untuk disimpan" }, { status: 400 });
    if (entries.length > 100) return NextResponse.json({ success: false, message: "Jumlah outlet tidak valid" }, { status: 400 });

    const normalized = entries.map((entry: any) => ({
      outletId: outletAdmin ? ownOutletId : Number(entry?.outletId),
      netSales: Number(entry?.netSales),
    }));
    for (const item of normalized) {
      if (!Number.isInteger(item.outletId) || item.outletId <= 0 || !Number.isFinite(item.netSales) || item.netSales < 0) {
        return NextResponse.json({ success: false, message: "Outlet atau nilai Net Sales tidak valid" }, { status: 400 });
      }
    }
    if (new Set(normalized.map((x: any) => x.outletId)).size !== normalized.length) {
      return NextResponse.json({ success: false, message: "Outlet duplikat dalam permintaan" }, { status: 400 });
    }

    const outletIds = normalized.map((x: any) => x.outletId);
    const existingOutlets = await prisma.outlet.findMany({ where: { id: { in: outletIds }, active: true }, select: { id: true } });
    if (existingOutlets.length !== outletIds.length) return NextResponse.json({ success: false, message: "Satu atau lebih outlet tidak ditemukan atau tidak aktif" }, { status: 400 });

    const userId = Number(user?.id ?? user?.userId ?? 0) || null;
    await prisma.$transaction(normalized.map((item: any) => prisma.netSalesRecord.upsert({
      where: { outletId_periodDate: { outletId: item.outletId, periodDate: date } },
      create: { outletId: item.outletId, periodDate: date, netSales: item.netSales, createdBy: userId },
      update: { netSales: item.netSales, createdBy: userId },
    })));

    return NextResponse.json({ success: true, message: "Net Sales berhasil disimpan sesuai periode", saved: normalized.length });
  } catch (error) {
    console.error("NET SALES SAVE ERROR", error);
    return NextResponse.json({ success: false, message: "Gagal menyimpan Net Sales" }, { status: 500 });
  }
}
