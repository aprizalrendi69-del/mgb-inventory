import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type EntryType =
  | "NET_SALES"
  | "SERVICE_CHARGE"
  | "PB1"
  | "REVENUE"
  | "EXPENSE";

const ENTRY_TYPES: EntryType[] = [
  "NET_SALES",
  "SERVICE_CHARGE",
  "PB1",
  "REVENUE",
  "EXPENSE",
];

async function currentUser() {
  const store = await cookies();
  const cookie = store.get("erp-session") || store.get("session");
  if (!cookie) return null;

  let id = 0;

  try {
    const session = await prisma.session.findUnique({
      where: { token: cookie.value },
      select: { expiresAt: true, user: { select: { id: true } } },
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

  if (!id) return null;

  return prisma.user
    .findUnique({
      where: { id },
      select: { id: true, role: true, active: true, outletId: true },
    })
    .then((user) => (user?.active ? user : null));
}

const fail = (message: string, status = 400) =>
  NextResponse.json({ success: false, message }, { status });

const allowed = (user: any) =>
  ["ADMIN", "ADMIN_PUSAT", "MANAGER", "PURCHASING", "FINANCE"].includes(
    String(user?.role).toUpperCase()
  );

const parseDate = (value: string, end = false) =>
  new Date(
    `${value}T${end ? "23:59:59.999" : "00:00:00.000"}+07:00`
  );

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function normalizeEntry(body: any) {
  const date = String(body?.date ?? "");
  const description =
    typeof body?.description === "string" ? body.description.trim() : "";
  const category =
    typeof body?.category === "string" ? body.category.trim() : "";
  const accountCode =
    typeof body?.accountCode === "string" ? body.accountCode.trim() : "";
  const amount = Number(body?.amount);
  const entryType = String(body?.entryType ?? "EXPENSE").toUpperCase() as EntryType;
  const outletId = Number(body?.outletId);

  if (!validDate(date)) return { error: "Tanggal tidak valid." };
  if (!description) return { error: "Deskripsi wajib diisi." };
  if (!category) return { error: "Kategori wajib diisi." };
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: "Nominal harus lebih besar dari 0." };
  }
  if (!Number.isInteger(outletId) || outletId <= 0) {
    return { error: "Pilih outlet yang valid." };
  }
  if (!ENTRY_TYPES.includes(entryType)) {
    return { error: "Jenis entry tidak valid." };
  }

  return {
    data: {
      date: parseDate(date),
      outletId,
      category,
      accountCode: accountCode || null,
      description,
      amount,
      entryType,
    },
  };
}

async function assertOutlet(outletId: number) {
  return prisma.outlet.findUnique({
    where: { id: outletId },
    select: { id: true, name: true, code: true, active: true },
  });
}

async function authorize(user: any) {
  if (!user) return fail("Sesi login tidak valid.", 401);

  if (!allowed(user) && String(user.role).toUpperCase() !== "OUTLET_ADMIN") {
    return fail("Akses laporan financial ditolak.", 403);
  }

  return null;
}

export async function GET(req: NextRequest) {
  try {
    const user = await currentUser();
    const authError = await authorize(user);
    if (authError) return authError;

    const role = String(user.role).toUpperCase();
    const query = req.nextUrl.searchParams;
    const today = new Date().toLocaleDateString("en-CA", {
      timeZone: "Asia/Jakarta",
    });

    const from = query.get("from") || `${today.slice(0, 7)}-01`;
    const to = query.get("to") || today;

    if (!validDate(from) || !validDate(to) || from > to) {
      return fail("Periode tanggal tidak valid.");
    }

    const requestedOutlet = Number(query.get("outletId") || 0);
    const outletId =
      role === "OUTLET_ADMIN" ? Number(user.outletId || 0) : requestedOutlet;

    if (role === "OUTLET_ADMIN" && !outletId) {
      return fail("Akun ini belum terhubung ke outlet.", 403);
    }

    const date = {
      gte: parseDate(from),
      lte: parseDate(to, true),
    };
    const outletWhere = outletId ? { outletId } : {};

    const [
      outlets,
      outletPurchases,
      sales,
      wastes,
      opnames,
      manualEntries,
    ] = await Promise.all([
      prisma.outlet.findMany({
        where: {
          active: true,
          ...(outletId ? { id: outletId } : {}),
        },
        select: { id: true, code: true, name: true },
        orderBy: { name: "asc" },
      }),

      prisma.outletPurchase.findMany({
        where: {
          purchaseDate: date,
          ...outletWhere,
          status: { in: ["APPROVED", "RECEIVED"] },
        },
        include: {
          items: {
            include: {
              barang: { select: { purchasePrice: true } },
            },
          },
          outlet: { select: { id: true, name: true, code: true } },
        },
      }),

      prisma.outletSale.findMany({
        where: {
          saleDate: date,
          status: "PAID",
          voidedAt: null,
          ...outletWhere,
        },
        select: {
          outletId: true,
          subtotal: true,
          discount: true,
          serviceCharge: true,
          ppn: true,
          total: true,
          saleDate: true,
        },
      }),

      prisma.outletStockOut.findMany({
        where: {
          trxDate: date,
          type: "WASTE",
          status: "APPROVED",
          wasteQty: { gt: 0 },
          ...(outletId ? { outletId } : {}),
        },
        select: {
          outletId: true,
          wasteQty: true,
          unitCost: true,
          totalCost: true,
          outlet: { select: { id: true, name: true, code: true } },
        },
      }),

      prisma.stockOpname.findMany({
        where: {
          date,
          status: { in: ["APPROVED", "CLOSED", "FINISHED"] },
          outletId: outletId || { not: null },
        },
        include: {
          items: {
            include: {
              barang: { select: { purchasePrice: true } },
            },
          },
          outlet: { select: { id: true, name: true, code: true } },
        },
      }),

      prisma.financialManualEntry.findMany({
        where: {
          date,
          outletId: outletId || { not: null },
        },
        include: {
          outlet: { select: { id: true, name: true, code: true } },
        },
        orderBy: { date: "desc" },
      }),
    ]);

    const byOutlet = new Map<number, any>();

    const ensure = (id: number, name: string, code = "") => {
      if (!byOutlet.has(id)) {
        byOutlet.set(id, {
          outletId: id,
          outletName: name,
          outletCode: code,
          netSales: 0,
          serviceCharge: 0,
          pb1: 0,
          purchases: 0,
          waste: 0,
          stockAdjustment: 0,
          manualRevenue: 0,
          manualExpense: 0,
          pb1Expense: 0,
          manualEntries: [],
        });
      }

      return byOutlet.get(id);
    };

    outlets.forEach((outlet) => ensure(outlet.id, outlet.name, outlet.code));

    for (const purchase of outletPurchases) {
      ensure(
        purchase.outletId,
        purchase.outlet.name,
        purchase.outlet.code
      ).purchases += Number(purchase.total || 0);
    }

    for (const sale of sales) {
      const outlet = outlets.find((item) => item.id === sale.outletId);
      const row = ensure(
        sale.outletId,
        outlet?.name || `Outlet ${sale.outletId}`,
        outlet?.code || ""
      );

      row.netSales += Math.max(
        0,
        Number(sale.subtotal || 0) - Number(sale.discount || 0)
      );
      row.serviceCharge += Number(sale.serviceCharge || 0);
      row.pb1 += Number(sale.ppn || 0);
    }

    for (const waste of wastes) {
      const id = waste.outletId;
      if (!id) continue;

      const outlet = waste.outlet || outlets.find((item) => item.id === id);
      const amount =
        Number(waste.totalCost || 0) ||
        Number(waste.wasteQty || 0) * Number(waste.unitCost || 0);

      ensure(
        id,
        outlet?.name || `Outlet ${id}`,
        outlet?.code || ""
      ).waste += amount;
    }

    for (const opname of opnames) {
      const id = opname.outletId;
      if (!id) continue;

      const outlet = outlets.find((item) => item.id === id);
      const value = opname.items.reduce(
        (sum, item) =>
          sum +
          Number(item.difference || 0) *
            Number(item.barang?.purchasePrice || 0),
        0
      );

      ensure(
        id,
        opname.outlet?.name || outlet?.name || `Outlet ${id}`,
        opname.outlet?.code || outlet?.code || ""
      ).stockAdjustment += value;
    }

    // Special manual entries are returned to the client and layered over
    // the automatic POS values there. Only REVENUE/EXPENSE are aggregated here.
    for (const entry of manualEntries) {
      const id = entry.outletId;
      if (!id) continue;

      const outlet = outlets.find((item) => item.id === id);
      const row = ensure(
        id,
        entry.outlet?.name || outlet?.name || `Outlet ${id}`,
        entry.outlet?.code || outlet?.code || ""
      );

      row.manualEntries.push(entry);

      if (entry.entryType === "REVENUE") {
        row.manualRevenue += Number(entry.amount || 0);
      } else if (entry.entryType === "EXPENSE") {
        row.manualExpense += Number(entry.amount || 0);
      } else if (entry.entryType === "PB1") {
        // Manual PB1 is an expense/liability, not revenue.
        row.pb1Expense += Number(entry.amount || 0);
      }
    }

    const rows = [...byOutlet.values()].map((row) => {
      const revenue =
        row.netSales + row.serviceCharge + row.manualRevenue;
      const cogs = row.purchases;
      const grossProfit = revenue - cogs;
      const expenses =
        row.waste +
        row.manualExpense +
        row.pb1 +
        row.pb1Expense -
        row.stockAdjustment;

      return {
        ...row,
        revenue,
        cogs,
        grossProfit,
        cogsPercent: revenue ? (cogs / revenue) * 100 : 0,
        grossMarginPercent: revenue
          ? (grossProfit / revenue) * 100
          : 0,
        expenses,
        netProfit: grossProfit - expenses,
      };
    });

    const total = rows.reduce(
      (acc, row) => {
        for (const key of [
          "netSales",
          "serviceCharge",
          "pb1",
          "purchases",
          "waste",
          "stockAdjustment",
          "manualRevenue",
          "manualExpense",
          "revenue",
          "cogs",
          "grossProfit",
          "expenses",
          "netProfit",
        ] as const) {
          acc[key] += Number(row[key] || 0);
        }

        return acc;
      },
      {
        netSales: 0,
        serviceCharge: 0,
        pb1: 0,
        purchases: 0,
        waste: 0,
        stockAdjustment: 0,
        manualRevenue: 0,
        manualExpense: 0,
        revenue: 0,
        cogs: 0,
        grossProfit: 0,
        expenses: 0,
        netProfit: 0,
      }
    );

    total.cogsPercent = total.revenue
      ? (total.cogs / total.revenue) * 100
      : 0;
    total.grossMarginPercent = total.revenue
      ? (total.grossProfit / total.revenue) * 100
      : 0;

    return NextResponse.json({
      success: true,
      period: { from, to },
      outlets,
      rows,
      total,
      sources: {
        sales: sales.length,
        outletPurchases: outletPurchases.length,
        approvedWaste: wastes.length,
        stockOpname: opnames.length,
      },
      manualEntries,
    });
  } catch (error: any) {
    console.error("FINANCIAL REPORT GET", error);
    return fail(error?.message || "Gagal memuat laporan financial.", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return fail("Sesi login tidak valid.", 401);
    if (!allowed(user)) {
      return fail(
        "Hanya Finance/Admin yang dapat menambahkan penyesuaian manual.",
        403
      );
    }

    const body = await req.json();
    const normalized = normalizeEntry(body);
    if ("error" in normalized) return fail(normalized.error);

    const outlet = await assertOutlet(normalized.data.outletId);
    if (!outlet || !outlet.active) {
      return fail("Outlet tidak ditemukan atau tidak aktif.");
    }

    const entry = await prisma.financialManualEntry.create({
      data: {
        ...normalized.data,
        createdBy: user.id,
      },
      include: {
        outlet: { select: { id: true, name: true, code: true } },
      },
    });

    return NextResponse.json({ success: true, data: entry }, { status: 201 });
  } catch (error: any) {
    console.error("FINANCIAL REPORT POST", error);
    return fail(error?.message || "Gagal menyimpan entry manual.", 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return fail("Sesi login tidak valid.", 401);
    if (!allowed(user)) return fail("Akses ditolak.", 403);

    const body = await req.json().catch(() => ({}));
    const id = Number(
      req.nextUrl.searchParams.get("id") || body?.id || 0
    );

    if (!Number.isInteger(id) || id <= 0) {
      return fail("ID entry tidak valid.");
    }

    const existing = await prisma.financialManualEntry.findUnique({
      where: { id },
      select: { id: true, outletId: true },
    });

    if (!existing) return fail("Entry manual tidak ditemukan.", 404);
    if (!existing.outletId) return fail("Entry bukan milik outlet.");

    const normalized = normalizeEntry(body);
    if ("error" in normalized) return fail(normalized.error);

    const outlet = await assertOutlet(normalized.data.outletId);
    if (!outlet || !outlet.active) {
      return fail("Outlet tidak ditemukan atau tidak aktif.");
    }

    const updated = await prisma.financialManualEntry.update({
      where: { id },
      data: normalized.data,
      include: {
        outlet: { select: { id: true, name: true, code: true } },
      },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    console.error("FINANCIAL REPORT PUT", error);
    return fail(error?.message || "Gagal memperbarui entry manual.", 500);
  }
}

export async function PATCH(req: NextRequest) {
  return PUT(req);
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return fail("Sesi login tidak valid.", 401);
    if (!allowed(user)) return fail("Akses ditolak.", 403);

    const id = Number(req.nextUrl.searchParams.get("id") || 0);
    if (!Number.isInteger(id) || id <= 0) return fail("ID tidak valid.");

    const entry = await prisma.financialManualEntry.findUnique({
      where: { id },
      select: { id: true, outletId: true },
    });

    if (!entry) return fail("Entry tidak ditemukan.", 404);
    if (!entry.outletId) return fail("Entry ini bukan milik outlet.");

    await prisma.financialManualEntry.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("FINANCIAL REPORT DELETE", error);
    return fail(error?.message || "Gagal menghapus entry.", 500);
  }
}