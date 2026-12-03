import { prisma } from "@/lib/prisma";

type PayableNoticeInput = {
  kind: "CREATED" | "PAYMENT" | "PAID";
  scope: "CENTRAL" | "OUTLET";
  purchaseId: number;
  purchaseNumber: string;
  payableId: number;
  supplierName?: string | null;
  invoiceNumber?: string | null;
  /** For CREATED/PAID this is the payable total; for PAYMENT this is the amount just paid. */
  amount: number;
  /** Remaining payable after the payment. Used for PAYMENT notices. */
  outstanding?: number | null;
  outletId?: number | null;
  outletName?: string | null;
};

/**
 * Create role-targeted notifications without changing payable/payment data.
 * Outlet payable events are delivered only to active OUTLET_ADMIN users
 * belonging to the payable's outlet.
 */
export async function notifyPurchasePayable(input: PayableNoticeInput) {
  if (
    input.scope === "OUTLET" &&
    (!Number.isInteger(input.outletId) || Number(input.outletId) <= 0)
  ) {
    console.error(
      "[notifyPurchasePayable] Outlet notification skipped: invalid outletId",
      input.outletId
    );
    return;
  }

  const isCreated = input.kind === "CREATED";
  const isPayment = input.kind === "PAYMENT";

  const recipients = await prisma.user.findMany({
    where: {
      active: true,
      ...(isCreated
        ? { role: "FINANCE" as any }
        : input.scope === "CENTRAL"
          ? { role: "ADMIN" as any }
          : {
              OR: [
                { role: "ADMIN" as any },
                {
                  role: "OUTLET_ADMIN" as any,
                  outletId: Number(input.outletId),
                },
              ],
            }),
    },
    select: { id: true },
  });

  if (!recipients.length) {
    console.warn(
      "[notifyPurchasePayable] No notification recipients found",
      { kind: input.kind, scope: input.scope, outletId: input.outletId }
    );
    return;
  }

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(Number.isFinite(value) ? value : 0);

  const purchaseLabel =
    input.scope === "CENTRAL"
      ? "Purchase Pusat"
      : `Purchase Outlet${input.outletName ? ` ${input.outletName}` : ""}`;

  let title: string;
  let message: string;

  if (isCreated) {
    title = "Hutang Purchase Baru";
    message = `${purchaseLabel} ${input.purchaseNumber} dari ${input.supplierName ?? "supplier"} tercatat sebagai hutang ${formatCurrency(input.amount)}. Invoice: ${input.invoiceNumber ?? "-"}.`;
  } else if (isPayment) {
    const remaining = Math.max(0, Number(input.outstanding ?? 0));
    title = remaining <= 0.01
      ? "Hutang Purchase Lunas"
      : "Pembayaran Hutang Purchase";
    message = `${purchaseLabel} ${input.purchaseNumber} menerima pembayaran ${formatCurrency(input.amount)}. Sisa hutang: ${formatCurrency(remaining)}. Invoice: ${input.invoiceNumber ?? "-"}.`;
  } else {
    title = "Hutang Purchase Lunas";
    message = `${purchaseLabel} ${input.purchaseNumber} telah dibayar lunas sebesar ${formatCurrency(input.amount)}. Invoice: ${input.invoiceNumber ?? "-"}.`;
  }

  await prisma.notificationEvent.createMany({
    data: recipients.map((user) => ({
      userId: user.id,
      type: "PAYABLE_REMINDER",
      title,
      message,
      link: input.scope === "OUTLET"
        ? `/purchase-payable?outletPurchaseId=${input.purchaseId}`
        : "/purchase-payable",
      ...(input.scope === "OUTLET"
        ? { outletPurchaseId: input.purchaseId }
        : {}),
    })),
  });
}
