import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

async function getFinanceUser() {
  try {
    const store = await cookies();
    const raw = store.get("erp-session")?.value;
    if (!raw) return null;
    const session = JSON.parse(raw);
    const id = Number(session?.user?.id ?? session?.data?.user?.id ?? session?.data?.id ?? session?.id);
    if (!Number.isInteger(id) || id <= 0) return null;
    const user = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true, active: true } });
    if (!user?.active || !["ADMIN", "ADMIN_PUSAT", "FINANCE"].includes(String(user.role).toUpperCase())) return null;
    return user;
  } catch { return null; }
}

export async function GET(req: NextRequest) {
  const user = await getFinanceUser();
  if (!user) return NextResponse.json({ success: false, error: "Akses hanya untuk Admin dan Finance." }, { status: 403 });

  try {
    const params = new URL(req.url).searchParams;
    const from = params.get("from");
    const to = params.get("to");
    const search = (params.get("search") || "").trim();
    const start = from ? new Date(`${from}T00:00:00`) : undefined;
    const end = to ? new Date(`${to}T23:59:59.999`) : undefined;
    const dateWhere: any = {};
    if (start || end) dateWhere.gte = start, dateWhere.lte = end;
    const paymentWhere: any = { status: "PAID" };
    const manualWhere: any = { entryType: "EXPENSE" };
    if (start || end) {
      paymentWhere.paymentDate = { ...(start ? { gte: start } : {}), ...(end ? { lte: end } : {}) };
      manualWhere.date = { ...(start ? { gte: start } : {}), ...(end ? { lte: end } : {}) };
    }

    const [payments, expenses, openPayables, manualPlanItems, pendingManualPlanItems] = await Promise.all([
      prisma.payment.findMany({
        where: paymentWhere,
        orderBy: { paymentDate: "desc" },
        take: 1500,
        include: {
          supplier: { select: { name: true } },
          purchase: { select: { number: true } },
          outletPurchase: { select: { number: true, outlet: { select: { name: true } } } },
          payable: { select: { invoiceNumber: true, purchase: { select: { number: true } }, outletPurchase: { select: { number: true } }, outlet: { select: { name: true } } } },
          account: { select: { name: true } },
        },
      }),
      prisma.financialManualEntry.findMany({
        where: manualWhere,
        orderBy: { date: "desc" },
        take: 1500,
        include: { outlet: { select: { name: true } } },
      }),
      prisma.purchasePayable.findMany({
        where: { outstanding: { gt: 0 } },
        orderBy: [{ dueDate: "asc" }, { invoiceDate: "asc" }],
        take: 1500,
        include: {
          supplier: { select: { name: true } },
          outlet: { select: { name: true } },
          purchase: { select: { number: true } },
          outletPurchase: { select: { number: true, outlet: { select: { name: true } } } },
        },
      }),
      prisma.dailyPaymentPlanItem.findMany({
        where: { sourceType: "MANUAL", status: { in: ["PAID", "PARTIAL"] }, paymentDate: { ...(start ? { gte: start } : {}), ...(end ? { lte: end } : {}) } },
        orderBy: { paymentDate: "desc" },
        take: 1500,
        include: { plan: { select: { planDate: true } } },
      }),
      prisma.dailyPaymentPlanItem.findMany({
        where: { sourceType: "MANUAL", status: { in: ["PLANNED", "PARTIAL"] }, plan: { status: { not: "CANCELLED" } } },
        orderBy: { dueDate: "asc" },
        take: 1500,
        include: { plan: { select: { planDate: true, status: true } } },
      }),
    ]);

    const paymentRows = payments.map((p: any) => ({
      id: `PAY-${p.id}`,
      date: p.paymentDate,
      supplier: p.supplier?.name || "-",
      description: p.payable?.invoiceNumber ? `Pelunasan tagihan ${p.payable.invoiceNumber}` : `Pembayaran ${p.purchase?.number || p.outletPurchase?.number || p.number}`,
      reference: p.payable?.purchase?.number || p.payable?.outletPurchase?.number || p.purchase?.number || p.outletPurchase?.number || p.payable?.invoiceNumber || p.number,
      amount: Number(p.amount || 0),
      method: p.method,
      location: p.outletPurchase?.outlet?.name || p.payable?.outlet?.name || p.payable?.outletPurchase?.outlet?.name || p.account?.name || "Pusat",
      status: "PAID",
      source: p.payableId ? "PEMBAYARAN UTANG" : "PEMBAYARAN PO",
      kind: "PAYMENT",
    }));
    const manualRows = expenses.map((e: any) => ({
      id: `EXP-${e.id}`,
      date: e.date,
      supplier: e.category || "Pengeluaran",
      description: e.description,
      reference: e.accountCode || `EXP-${e.id}`,
      amount: Number(e.amount || 0),
      method: "-",
      location: e.outlet?.name || "Pusat",
      status: "PAID",
      source: "PENGELUARAN MANUAL",
      kind: "EXPENSE",
    }));
    const planRows = manualPlanItems.map((e: any) => ({
      id: `PLAN-${e.id}`,
      date: e.paymentDate,
      supplier: e.supplierName,
      description: e.description,
      reference: e.paymentReference || e.referenceNumber || `PLAN-${e.id}`,
      amount: Number(e.paidAmount || 0),
      method: e.paymentMethod || "-",
      location: "Pusat",
      status: e.status,
      source: "ANGGARAN MANUAL",
      kind: "PLAN",
    }));

    let transactions = [...paymentRows, ...manualRows, ...planRows].sort(
      (a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
    if (search) {
      const q = search.toLowerCase();
      transactions = transactions.filter((r: any) =>
        [r.supplier, r.description, r.reference, r.location, r.source].some((v) => String(v || "").toLowerCase().includes(q))
      );
    }

    const payableRows = openPayables.map((p: any) => ({
      id: p.id,
      supplier: p.supplier?.name || "-",
      reference: p.purchase?.number || p.outletPurchase?.number || p.invoiceNumber,
      invoiceNumber: p.invoiceNumber,
      dueDate: p.dueDate,
      amount: Number(p.amount || 0),
      paidAmount: Number(p.paidAmount || 0),
      outstanding: Number(p.outstanding || 0),
      location: p.outlet?.name || p.outletPurchase?.outlet?.name || "Pusat",
      source: "UTANG SUPPLIER",
    }));
    const pendingManualRows = pendingManualPlanItems.map((item: any) => ({
      id: -item.id,
      supplier: item.supplierName,
      reference: item.referenceNumber || `PLAN-${item.id}`,
      invoiceNumber: item.description,
      dueDate: item.dueDate || item.plan?.planDate || null,
      amount: Number(item.plannedAmount || 0),
      paidAmount: Number(item.paidAmount || 0),
      outstanding: Math.max(0, Number(item.plannedAmount || 0) - Number(item.paidAmount || 0)),
      location: "Rencana Harian",
      source: "ANGGARAN MANUAL",
    }));
    const unpaidRows = [...payableRows, ...pendingManualRows].filter((r: any) =>
      r.outstanding > 0 && (!search || [r.supplier, r.reference, r.invoiceNumber, r.location, r.source].some((v) => String(v || "").toLowerCase().includes(search.toLowerCase())))
    );

    const totalPaid = transactions.reduce((sum: number, row: any) => sum + Number(row.amount || 0), 0);
    const totalOutstanding = unpaidRows.reduce((sum: number, row: any) => sum + row.outstanding, 0);
    return NextResponse.json({
      success: true,
      summary: { totalPaid, totalOutstanding, transactionCount: transactions.length, payableCount: unpaidRows.length },
      transactions,
      payables: unpaidRows,
    });
  } catch (error) {
    console.error("FINANCE REPORTS GET:", error);
    return NextResponse.json({ success: false, error: "Gagal memuat laporan Finance." }, { status: 500 });
  }
}
