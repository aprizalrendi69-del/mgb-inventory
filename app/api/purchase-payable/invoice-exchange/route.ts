import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { addCalendarDays, parseCalendarDate } from "@/lib/outlet-payable-terms";
import { notifyPurchasePayable } from "@/lib/purchase-payable-notifications";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const token = (await cookies()).get("erp-session")?.value ??
      (await cookies()).get("session")?.value;
    const session = token ? await prisma.session.findUnique({
      where: { token }, include: { user: true },
    }) : null;
    if (!session || session.expiresAt < new Date() || !session.user.active)
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    const user = session.user;
    const id = Number((await params).id);
    const body = await req.json().catch(() => ({}));
    const date = parseCalendarDate(body?.invoiceExchangeDate);
    if (!Number.isInteger(id) || id <= 0 || !date)
      return NextResponse.json({ error: "Tanggal tukar faktur tidak valid." }, { status: 400 });

    const result = await prisma.$transaction(async (tx) => {
      const p = await tx.purchasePayable.findUnique({
        where: { id }, include: { outletPurchase: { include: { supplier: true, outlet: true } } },
      });
      if (!p?.outletPurchase) return { error: "Payable outlet tidak ditemukan.", status: 404 } as const;
      const role = String(user.role).toUpperCase();
      if (!(role === "OUTLET_ADMIN" && user.outletId === p.outletPurchase.outletId) &&
          !["ADMIN", "ADMIN_PUSAT", "FINANCE"].includes(role))
        return { error: "Tidak memiliki akses.", status: 403 } as const;
      if (p.tempoBasis !== "INVOICE_EXCHANGE_DATE" || p.invoiceExchangeDate || p.dueDate ||
          p.paidAmount > 0 || p.outstanding <= 0)
        return { error: "Faktur tidak dalam status menunggu tukar faktur.", status: 409 } as const;
      const days = p.tempoDays;
      if (days == null || !Number.isInteger(days) || days < 0)
        return { error: "Jangka waktu tempo tidak valid.", status: 400 } as const;
      const dueDate = addCalendarDays(date, days);
      const updated = await tx.purchasePayable.updateMany({
        where: { id, invoiceExchangeDate: null, dueDate: null, paidAmount: 0 },
        data: { invoiceExchangeDate: date, dueDate },
      });
      if (!updated.count) return { error: "Faktur sudah diperbarui.", status: 409 } as const;
      return { p, dueDate } as const;
    });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    const p = result.p;
    await notifyPurchasePayable({
      kind: "EXCHANGE", scope: "OUTLET", purchaseId: p.outletPurchase!.id,
      purchaseNumber: p.outletPurchase!.number, payableId: p.id,
      supplierName: p.outletPurchase!.supplier?.name, invoiceNumber: p.invoiceNumber,
      amount: p.amount, invoiceExchangeDate: date, dueDate: result.dueDate, outletId: p.outletPurchase!.outletId, outletName: p.outletPurchase!.outlet?.name,
    });
    return NextResponse.json({ success: true, dueDate: result.dueDate });
  } catch (error) {
    console.error("INVOICE EXCHANGE", error);
    return NextResponse.json({ error: "Gagal mencatat tukar faktur." }, { status: 500 });
  }
}
