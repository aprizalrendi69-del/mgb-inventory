import { prisma } from "@/lib/prisma";

type PayableNoticeInput = {
  kind: "CREATED" | "PAYMENT" | "PAID" | "EXCHANGE";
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
  invoiceExchangeDate?: Date | null;
  dueDate?: Date | null;
};

/**
 * Membuat notifikasi hutang Purchase kepada user sesuai scope dan role.
 *
 * CENTRAL:
 * - CREATED -> FINANCE dan ADMIN aktif.
 * - PAYMENT / PAID -> ADMIN aktif.
 *
 * OUTLET:
 * - CREATED -> FINANCE dan ADMIN aktif.
 * - PAYMENT / PAID -> ADMIN aktif dan OUTLET_ADMIN aktif milik outlet terkait.
 *
 * Fungsi ini hanya membuat notificationEvent. Tidak mengubah Purchase,
 * PurchasePayable, pembayaran, maupun saldo hutang.
 */
export async function notifyPurchasePayable(
  input: PayableNoticeInput
): Promise<void> {
  try {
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

    if (
      !Number.isInteger(input.purchaseId) ||
      input.purchaseId <= 0 ||
      !Number.isInteger(input.payableId) ||
      input.payableId <= 0
    ) {
      console.error("[notifyPurchasePayable] Invalid purchase/payable ID", {
        purchaseId: input.purchaseId,
        payableId: input.payableId,
      });
      return;
    }

    const isCreated = input.kind === "CREATED";
    const isPayment = input.kind === "PAYMENT";

    // Hutang baru pusat/outlet harus diketahui FINANCE dan ADMIN.
    // Pembayaran pusat diketahui ADMIN; pembayaran outlet juga diketahui
    // OUTLET_ADMIN milik outlet yang bersangkutan.
    const recipientWhere: any = {
      active: true,
      ...((isCreated || input.kind === "EXCHANGE")
        ? { role: { in: ["FINANCE", "ADMIN"] } }
        : input.scope === "CENTRAL"
          ? { role: "ADMIN" }
          : {
              OR: [
                { role: "ADMIN" },
                {
                  role: "OUTLET_ADMIN",
                  outletId: Number(input.outletId),
                },
              ],
            }),
    };

    const recipients = await prisma.user.findMany({
      where: recipientWhere,
      select: { id: true },
    });

    if (recipients.length === 0) {
      console.warn(
        "[notifyPurchasePayable] No active notification recipients found",
        {
          kind: input.kind,
          scope: input.scope,
          outletId: input.outletId ?? null,
        }
      );
      return;
    }

    const formatCurrency = (value: number) =>
      new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0,
      }).format(Number.isFinite(Number(value)) ? Number(value) : 0);

    const purchaseLabel =
      input.scope === "CENTRAL"
        ? "Purchase Pusat"
        : `Purchase Outlet${input.outletName ? ` ${input.outletName}` : ""}`;

    let title: string;
    let message: string;

    if (input.kind === "EXCHANGE") {
      title = "Tukar Faktur Purchase Outlet Dicatat";
      const dateLabel = (date?: Date | null) => date
        ? new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "long" }).format(date) : "-";
      message = `${purchaseLabel} ${input.purchaseNumber}: tukar faktur ${dateLabel(input.invoiceExchangeDate)}. ` +
        `Jatuh tempo ${dateLabel(input.dueDate)}. Invoice: ${input.invoiceNumber ?? "-"}. Hutang ${formatCurrency(input.amount)}.`;
    } else if (isCreated) {
      title = "Hutang Purchase Baru";
      message =
        `${purchaseLabel} ${input.purchaseNumber} dari ` +
        `${input.supplierName ?? "supplier"} tercatat sebagai hutang ` +
        `${formatCurrency(input.amount)}. ` +
        `Invoice: ${input.invoiceNumber ?? "-"}.`;
    } else if (isPayment) {
      const remaining = Math.max(0, Number(input.outstanding ?? 0));

      title =
        remaining <= 0.01
          ? "Hutang Purchase Lunas"
          : "Pembayaran Hutang Purchase";

      message =
        `${purchaseLabel} ${input.purchaseNumber} menerima pembayaran ` +
        `${formatCurrency(input.amount)}. ` +
        `Sisa hutang: ${formatCurrency(remaining)}. ` +
        `Invoice: ${input.invoiceNumber ?? "-"}.`;
    } else {
      title = "Hutang Purchase Lunas";
      message =
        `${purchaseLabel} ${input.purchaseNumber} telah dibayar lunas ` +
        `sebesar ${formatCurrency(input.amount)}. ` +
        `Invoice: ${input.invoiceNumber ?? "-"}.`;
    }

    const link = `/purchase-payable?payableId=${input.payableId}`;

    await prisma.notificationEvent.createMany({
      data: recipients.map((user) => ({
        userId: user.id,
        type: input.kind === "PAYMENT" || input.kind === "PAID"
          ? "PAYABLE_PAYMENT"
          : "PAYABLE_REMINDER",
        title,
        message,
        link,
        ...(input.scope === "OUTLET"
          ? { outletPurchaseId: input.purchaseId }
          : {}),
      })),
    });

    console.info("[notifyPurchasePayable] Notifications created", {
      kind: input.kind,
      scope: input.scope,
      purchaseId: input.purchaseId,
      payableId: input.payableId,
      recipientCount: recipients.length,
    });
  } catch (error) {
    // Penerimaan/pembayaran sudah dapat berhasil commit sebelum fungsi ini
    // dipanggil. Error notifikasi tidak boleh membuat user mengira transaksi
    // utamanya gagal atau mengulang transaksi yang sudah tersimpan.
    console.error("[notifyPurchasePayable] Failed to create notifications", {
      kind: input.kind,
      scope: input.scope,
      purchaseId: input.purchaseId,
      payableId: input.payableId,
      error,
    });
  }
}
