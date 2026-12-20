import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

/*
 * GET PURCHASE PAYABLE
 *
 * OUTLET_ADMIN hanya dapat melihat payable milik outlet sendiri.
 * User pusat tetap dapat melihat seluruh PurchasePayable.
 * PurchasePayable merupakan source of truth untuk nominal hutang.
 *
 * Tanggal pembayaran diambil dari relasi payments. Pembayaran
 * berstatus APPROVED / PAID / COMPLETED dianggap berhasil.
 * GET ini hanya membaca data dan tidak mengubah database.
 */

async function getCurrentUser() {
  const cookieStore = await cookies();
  const sessionCookie =
    cookieStore.get("erp-session") ?? cookieStore.get("session");

  if (!sessionCookie?.value) return null;

  try {
    let sessionData: any = null;
    try {
      sessionData = JSON.parse(sessionCookie.value);
    } catch {
      // Bisa berupa token session database.
    }

    const userId = Number(
      sessionData?.user?.id ??
        sessionData?.data?.user?.id ??
        sessionData?.data?.id ??
        sessionData?.id ??
        0
    );

    if (Number.isInteger(userId) && userId > 0) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true, active: true, outletId: true },
      });
      if (user) return user;
    }

    const session = await prisma.session.findUnique({
      where: { token: sessionCookie.value },
      select: {
        expiresAt: true,
        user: {
          select: { id: true, role: true, active: true, outletId: true },
        },
      },
    });

    if (
      !session ||
      session.expiresAt < new Date() ||
      !session.user?.active
    ) {
      return null;
    }

    return session.user;
  } catch (error) {
    console.error("GET CURRENT USER ERROR:", error);
    return null;
  }
}

function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function normalizeStatus(value: unknown) {
  return String(value ?? "").trim().toUpperCase();
}

export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    if (user.active === false) {
      return NextResponse.json(
        { error: "User tidak aktif." },
        { status: 403 }
      );
    }

    const role = String(user.role || "").trim().toUpperCase();
    const isOutletUser = role === "OUTLET_ADMIN";

    if (
      isOutletUser &&
      (!user.outletId || Number(user.outletId) <= 0)
    ) {
      return NextResponse.json(
        { error: "User Outlet belum memiliki outlet." },
        { status: 403 }
      );
    }

    const where = isOutletUser
      ? {
          outletPurchaseId: { not: null },
          outletPurchase: { outletId: Number(user.outletId) },
        }
      : undefined;

    const payables = await prisma.purchasePayable.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        supplier: true,
        outlet: true,
        purchase: { include: { supplier: true } },
        outletPurchase: {
          include: { supplier: true, outlet: true },
        },
        payments: {
          orderBy: { paymentDate: "desc" },
        },
      },
    });

    const result = payables.map((payable) => {
      const source = payable.purchase
        ? "PURCHASE"
        : payable.outletPurchase
          ? "OUTLET_PURCHASE"
          : "UNKNOWN";

      const transactionNumber =
        payable.purchase?.number ??
        payable.outletPurchase?.number ??
        payable.invoiceNumber;

      const supplier =
        payable.supplier ??
        payable.purchase?.supplier ??
        payable.outletPurchase?.supplier ??
        null;

      const supplierName = supplier?.name ?? "-";
      const supplierId = supplier?.id ?? payable.supplierId;
      const tempoDays =
        payable.tempoDays != null ? Number(payable.tempoDays) : supplier?.tempoDays != null
          ? Number(supplier.tempoDays)
          : null;

      const outletName =
        payable.outlet?.name ??
        payable.outletPurchase?.outlet?.name ??
        "-";

      const invoiceDate = payable.invoiceDate ?? null;
      let dueDate = payable.dueDate ?? null;
      let dueDateSource: "PAYABLE" | "CALCULATED" | "NONE" = "NONE";

      if (payable.dueDate) {
        dueDateSource = "PAYABLE";
      } else if (
        !payable.tempoBasis &&
        invoiceDate &&
        tempoDays != null &&
        Number.isFinite(tempoDays)
      ) {
        dueDate = addDays(invoiceDate, tempoDays);
        dueDateSource = "CALCULATED";
      }

      const allPayments = payable.payments ?? [];
      const successfulPayments = allPayments.filter((payment) => {
        const status = normalizeStatus(payment.status);
        return (
          status === "APPROVED" ||
          status === "PAID" ||
          status === "COMPLETED"
        );
      });

      const paymentHistory = allPayments.map((payment) => ({
        id: payment.id,
        number: payment.number,
        payableId: payment.payableId,
        purchaseId: payment.purchaseId,
        outletPurchaseId: payment.outletPurchaseId,
        paymentDate: payment.paymentDate,
        amount: Number(payment.amount ?? 0),
        method: payment.method,
        status: payment.status,
        referenceNumber: payment.referenceNumber,
        note: payment.note,
      }));

      const paymentDates = successfulPayments
        .map((payment) => payment.paymentDate)
        .filter((date): date is Date => date instanceof Date)
        .sort((a, b) => b.getTime() - a.getTime());

      const firstPaymentDate =
        paymentDates.length > 0
          ? paymentDates[paymentDates.length - 1]
          : null;
      const lastPaymentDate = paymentDates[0] ?? null;

      const amount = Number(payable.amount ?? 0);
      const paidAmount = Number(payable.paidAmount ?? 0);
      const outstanding = Number(payable.outstanding ?? 0);
      const normalizedPayableStatus = normalizeStatus(payable.status);
      const isPaid =
        outstanding <= 0 ||
        normalizedPayableStatus === "PAID" ||
        normalizedPayableStatus === "LUNAS";

      return {
        ...payable,
        source,
        transactionNumber,
        supplierName,
        supplierId,
        tempoDays,
        invoiceDate,
        dueDate,
        dueDateSource,
        amount,
        paidAmount,
        outstanding,
        status: payable.status,
        isPaid,
        paymentHistory,
        paymentDates,
        firstPaymentDate,
        lastPaymentDate,
        // Alias untuk memudahkan pemakaian di frontend.
        paymentDate: lastPaymentDate,
        outletName,
      };
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("GET PURCHASE PAYABLE ERROR:", error);
    return NextResponse.json(
      { error: "Gagal mengambil data Purchase Payable." },
      { status: 500 }
    );
  }
}
