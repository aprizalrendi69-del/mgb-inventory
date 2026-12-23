import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { addCalendarDays, parseCalendarDate } from "@/lib/outlet-payable-terms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Explicitly set central terms only. Never modify payments or stock history.
export async function POST(req: Request) {
  try {
    const jar = await cookies();
    const token = jar.get("erp-session")?.value ?? jar.get("session")?.value;
    const session = token ? await prisma.session.findUnique({
      where: { token }, include: { user: true },
    }) : null;
    if (!session || session.expiresAt < new Date() || !session.user.active)
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    if (!["ADMIN", "ADMIN_PUSAT", "FINANCE"].includes(String(session.user.role).toUpperCase()))
      return NextResponse.json({ error: "Tidak memiliki akses." }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const id = Number(body.payableId);
    const basis = body.basis;
    if (!Number.isInteger(id) || id <= 0 || !["PO_DATE", "INVOICE_EXCHANGE_DATE"].includes(basis))
      return NextResponse.json({ error: "Dasar tempo tidak valid." }, { status: 400 });
    const exchange = basis === "INVOICE_EXCHANGE_DATE" && body.invoiceExchangeDate
      ? parseCalendarDate(body.invoiceExchangeDate) : null;
    if (basis === "INVOICE_EXCHANGE_DATE" && body.invoiceExchangeDate && !exchange)
      return NextResponse.json({ error: "Tanggal tukar faktur tidak valid." }, { status: 400 });

    const result = await prisma.$transaction(async tx => {
      const p = await tx.purchasePayable.findUnique({
        where: { id }, include: { purchase: { include: { supplier: true } }, payments: true },
      });
      if (!p?.purchase || p.outletPurchaseId || p.purchase.paymentMethod !== "TEMPO")
        return { error: "Purchase pusat TEMPO tidak ditemukan.", status: 404 } as const;
      if (p.paidAmount > 0 || p.outstanding <= 0 || p.payments.length > 0)
        return { error: "Tempo tidak dapat diubah setelah ada pembayaran.", status: 409 } as const;
      const days = p.tempoDays ?? p.purchase.supplier.tempoDays;
      if (days == null || !Number.isInteger(days) || days < 0 || days > 36500)
        return { error: "Jangka waktu tempo supplier tidak valid.", status: 400 } as const;
      const base = basis === "PO_DATE" ? p.purchase.purchaseDate : exchange;
      const dueDate = base ? addCalendarDays(base, days) : null;
      const updated = await tx.purchasePayable.updateMany({
        where: { id, paidAmount: 0, outstanding: { gt: 0 }, payments: { none: {} } },
        data: { tempoBasis: basis, tempoDays: days, invoiceExchangeDate: exchange, dueDate },
      });
      if (!updated.count) return { error: "Data sudah berubah. Muat ulang halaman.", status: 409 } as const;
      return { dueDate } as const;
    });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ success: true, dueDate: result.dueDate });
  } catch (error) {
    console.error("CENTRAL_PAYABLE_TERMS", error);
    return NextResponse.json({ error: "Gagal menyimpan penghitungan tempo." }, { status: 500 });
  }
}
