
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { PaymentMethod, PaymentStatus } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

async function currentUser() {
  const store = await cookies();
  const raw = store.get("erp-session")?.value;

  if (!raw) return null;

  try {
    const session = JSON.parse(raw);
    const id = Number(
      session?.user?.id ??
      session?.data?.user?.id ??
      session?.data?.id ??
      session?.id
    );

    if (!Number.isInteger(id) || id <= 0) return null;

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        role: true,
        active: true,
      },
    });

    return user?.active ? user : null;
  } catch {
    return null;
  }
}

function getPaymentPeriod(date: Date) {
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}`;
}

type AllocationPlan = {
  payable: any;
  allocation: number;
  newPaidAmount: number;
  newOutstanding: number;
  status: string;
};

/**
 * Pembayaran gabungan per supplier.
 *
 * Aturan:
 * - FIFO berdasarkan invoiceDate, createdAt, dan id.
 * - Nominal dialokasikan ke hutang tertua terlebih dahulu.
 * - Setiap invoice menghasilkan satu Payment.
 * - Nomor pembayaran dialokasikan sekaligus dalam satu blok.
 * - Semua perubahan dilakukan dalam satu transaksi.
 *
 * Notifikasi:
 * - Purchase Pusat: ADMIN pusat.
 * - Purchase Outlet: ADMIN pusat dan OUTLET_ADMIN outlet terkait.
 * - OUTLET_ADMIN outlet lain tidak menerima notifikasi.
 *
 * Catatan:
 * - Tidak menggunakan compound selector type_period.
 * - Tidak membaca ulang payable yang sudah diambil.
 */
export async function POST(req: NextRequest) {
  try {
    // =====================================================
    // AUTHENTICATION
    // =====================================================

    const user = await currentUser();

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized.",
        },
        { status: 401 }
      );
    }

    if (!["ADMIN", "MANAGER", "FINANCE"].includes(String(user.role))) {
      return NextResponse.json(
        {
          success: false,
          message: "Tidak memiliki akses pembayaran supplier.",
        },
        { status: 403 }
      );
    }

    // =====================================================
    // VALIDASI REQUEST
    // =====================================================

    const body = await req.json();

    const supplierId = Number(body?.supplierId);
    const amount = roundMoney(Number(body?.amount));

    const paymentDate = body?.paymentDate
      ? new Date(body.paymentDate)
      : new Date();

    const referenceNumber =
      String(body?.referenceNumber ?? "").trim() || null;

    const note =
      String(body?.note ?? "").trim() ||
      "Pembayaran gabungan hutang supplier (FIFO)";

    if (!Number.isInteger(supplierId) || supplierId <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Supplier tidak valid.",
        },
        { status: 400 }
      );
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Nominal pembayaran harus lebih dari nol.",
        },
        { status: 400 }
      );
    }

    if (Number.isNaN(paymentDate.getTime())) {
      return NextResponse.json(
        {
          success: false,
          message: "Tanggal pembayaran tidak valid.",
        },
        { status: 400 }
      );
    }

    // =====================================================
    // AMBIL SUPPLIER DI LUAR TRANSAKSI
    // =====================================================

    const supplier = await prisma.supplier.findUnique({
      where: { id: supplierId },
      select: {
        id: true,
        name: true,
      },
    });

    if (!supplier) {
      return NextResponse.json(
        {
          success: false,
          message: "Supplier tidak ditemukan.",
        },
        { status: 404 }
      );
    }

    // =====================================================
    // TRANSAKSI PEMBAYARAN FIFO
    // =====================================================

    const result = await prisma.$transaction(
      async (tx) => {
        // -------------------------------------------------
        // 1. AMBIL SEMUA HUTANG TERBUKA
        // -------------------------------------------------

        const payables = await tx.purchasePayable.findMany({
          where: {
            supplierId,
            outstanding: {
              gt: 0,
            },
            status: {
              not: "PAID",
            },
          },
          orderBy: [
            { invoiceDate: "asc" },
            { createdAt: "asc" },
            { id: "asc" },
          ],
          include: {
            purchase: {
              select: {
                id: true,
                number: true,
              },
            },
            outletPurchase: {
              select: {
                id: true,
                number: true,
                outletId: true,
                outlet: {
                  select: {
                    name: true,
                  },
                },
              },
            },
          },
        });

        const totalOutstanding = roundMoney(
          payables.reduce(
            (sum, row) =>
              sum + Math.max(0, Number(row.outstanding || 0)),
            0
          )
        );

        if (!payables.length || totalOutstanding <= 0) {
          throw new Error("SUPPLIER_NO_OUTSTANDING");
        }

        if (amount > totalOutstanding) {
          throw new Error(`AMOUNT_EXCEEDS_TOTAL:${totalOutstanding}`);
        }

        // -------------------------------------------------
        // 2. HITUNG ALOKASI FIFO DI MEMORI
        // -------------------------------------------------

        let remaining = amount;

        const allocationPlans: AllocationPlan[] = [];

        for (const payable of payables) {
          if (remaining <= 0) break;

          const outstanding = roundMoney(
            Math.max(0, Number(payable.outstanding || 0))
          );

          if (outstanding <= 0) continue;

          const allocation = roundMoney(
            Math.min(remaining, outstanding)
          );

          if (allocation <= 0) continue;

          const newPaidAmount = roundMoney(
            Number(payable.paidAmount || 0) + allocation
          );

          const newOutstanding = roundMoney(
            Math.max(
              0,
              Number(payable.amount || 0) - newPaidAmount
            )
          );

          const status =
            newOutstanding <= 0 ? "PAID" : "OUTSTANDING";

          allocationPlans.push({
            payable,
            allocation,
            newPaidAmount,
            newOutstanding,
            status,
          });

          remaining = roundMoney(remaining - allocation);
        }

        if (remaining > 0) {
          throw new Error("ALLOCATION_INCOMPLETE");
        }

        if (!allocationPlans.length) {
          throw new Error("SUPPLIER_NO_OUTSTANDING");
        }

        // -------------------------------------------------
        // 3. ALOKASIKAN NOMOR PEMBAYARAN SEKALIGUS
        // -------------------------------------------------

        const period = getPaymentPeriod(paymentDate);
        const numberCount = allocationPlans.length;

        const documentNumber = await tx.documentNumber.findFirst({
          where: {
            type: "PAYMENT",
            period,
          },
          orderBy: {
            id: "asc",
          },
        });

        let firstNumber: number;
        let numberPrefix = "PAY";

        if (documentNumber) {
          numberPrefix = documentNumber.prefix || "PAY";

          const updatedNumber = await tx.documentNumber.update({
            where: {
              id: documentNumber.id,
            },
            data: {
              lastNumber: {
                increment: numberCount,
              },
            },
            select: {
              lastNumber: true,
            },
          });

          firstNumber = updatedNumber.lastNumber - numberCount + 1;
        } else {
          const createdNumber = await tx.documentNumber.create({
            data: {
              type: "PAYMENT",
              prefix: "PAY",
              period,
              lastNumber: numberCount,
            },
            select: {
              lastNumber: true,
              prefix: true,
            },
          });

          numberPrefix = createdNumber.prefix || "PAY";
          firstNumber = createdNumber.lastNumber - numberCount + 1;
        }

        // -------------------------------------------------
        // 4. BUAT SELURUH PEMBAYARAN
        // -------------------------------------------------

        const allocations: any[] = [];
        const approvedAt = new Date();

        for (let index = 0; index < allocationPlans.length; index++) {
          const plan = allocationPlans[index];

          const payable = plan.payable;

          const paymentNumber =
            `${numberPrefix}-${period}-${String(firstNumber + index).padStart(5, "0")}`;

          const payment = await tx.payment.create({
            data: {
              number: paymentNumber,

              purchaseId: payable.purchaseId,
              outletPurchaseId: payable.outletPurchaseId,

              payableId: payable.id,
              supplierId,

              paymentDate,
              amount: plan.allocation,

              method: PaymentMethod.TRANSFER,
              status: PaymentStatus.PAID,

              referenceNumber,

              note: `${note} | ${payable.invoiceNumber}`,

              createdBy: user.id,
              approvedBy: user.id,
              approvedAt,
            },
          });

          // -----------------------------------------------
          // 5. UPDATE HUTANG
          // -----------------------------------------------

          const updatedPayable = await tx.purchasePayable.update({
            where: {
              id: payable.id,
            },
            data: {
              paidAmount: plan.newPaidAmount,
              outstanding: plan.newOutstanding,
              status: plan.status,
            },
            select: {
              id: true,
              status: true,
              paidAmount: true,
              outstanding: true,
            },
          });

          // -------------------------------------------------
          // 6. NOTIFIKASI PEMBAYARAN HUTANG
          // -------------------------------------------------
          //
          // PURCHASE PUSAT:
          // - ADMIN pusat menerima notifikasi.
          // - OUTLET_ADMIN tidak menerima notifikasi.
          //
          // PURCHASE OUTLET:
          // - ADMIN pusat menerima notifikasi.
          // - OUTLET_ADMIN outlet terkait menerima notifikasi.
          // - OUTLET_ADMIN outlet lain tidak menerima.
          //
          // Notifikasi dibuat per invoice yang menerima alokasi.
          // -------------------------------------------------

          const isOutletPurchase = Boolean(payable.outletPurchase);
          const isCentralPurchase = Boolean(payable.purchase);

          if (isOutletPurchase || isCentralPurchase) {
            const targetOutletId =
              payable.outletPurchase?.outletId ?? null;

            const notificationRecipients = await tx.user.findMany({
              where: {
                active: true,
                OR: isOutletPurchase
                  ? [
                      { role: "ADMIN" },
                      {
                        role: "OUTLET_ADMIN",
                        outletId: targetOutletId!,
                      },
                    ]
                  : [
                      { role: "ADMIN" },
                    ],
              },
              select: {
                id: true,
              },
            });

            if (notificationRecipients.length > 0) {
              const supplierName = supplier.name;

              const purchaseNumber =
                payable.outletPurchase?.number ??
                payable.purchase?.number ??
                `PO-${payable.id}`;

              const invoiceNumber =
                payable.invoiceNumber ?? purchaseNumber;

              const isPaid = plan.newOutstanding <= 0;

              const currency = (value: number) =>
                new Intl.NumberFormat("id-ID", {
                  style: "currency",
                  currency: "IDR",
                  maximumFractionDigits: 0,
                }).format(value);

              const outletName =
                payable.outletPurchase?.outlet?.name ?? null;

              const sourceLabel = isOutletPurchase
                ? `Purchase Outlet${outletName ? ` ${outletName}` : ""}`
                : "Purchase Pusat";

              const title = isPaid
                ? `Hutang ${sourceLabel} Lunas`
                : `Pembayaran Hutang ${sourceLabel}`;

              const message =
                `${supplierName} • ${purchaseNumber} • Invoice ${invoiceNumber}. ` +
                `Pembayaran ${currency(plan.allocation)} berhasil dicatat. ` +
                `Sisa hutang ${currency(plan.newOutstanding)}.`;

              const notificationLink = isOutletPurchase
                ? `/purchase-payable?outletPurchaseId=${payable.outletPurchase.id}`
                : "/purchase-payable";

              await tx.notificationEvent.createMany({
                data: notificationRecipients.map((recipient) => ({
                  userId: recipient.id,
                  actorId: user.id,
                  type: "PAYABLE_PAYMENT",
                  title,
                  message,
                  link: notificationLink,

                  ...(isOutletPurchase
                    ? {
                        outletPurchaseId: payable.outletPurchase.id,
                      }
                    : {}),
                })),
              });
            }
          }

          // -----------------------------------------------
          // 7. RIWAYAT PEMBAYARAN
          // -----------------------------------------------

          const sourceNumber =
            payable.purchase?.number ??
            payable.outletPurchase?.number ??
            payable.invoiceNumber;

          const outletName =
            payable.outletPurchase?.outlet?.name ?? null;

          const outletLabel = outletName
            ? ` (${outletName})`
            : "";

          await tx.history.create({
            data: {
              transactionType: "PURCHASE",
              referenceNumber: payment.number,
              description:
                `Pembayaran gabungan supplier ${supplier.name}: ` +
                `invoice ${payable.invoiceNumber} / PO ${sourceNumber}` +
                `${outletLabel}, dialokasikan ${plan.allocation}. ` +
                `Sisa hutang ${plan.newOutstanding}.`,
              userId: user.id,
            },
          });

          // -----------------------------------------------
          // 8. HASIL ALOKASI
          // -----------------------------------------------

          allocations.push({
            payableId: updatedPayable.id,
            invoiceNumber: payable.invoiceNumber,
            purchaseNumber: sourceNumber,
            outletName,
            allocatedAmount: plan.allocation,
            paidAmount: updatedPayable.paidAmount,
            outstanding: updatedPayable.outstanding,
            status: updatedPayable.status,
            paymentNumber: payment.number,
          });
        }

        return {
          supplier,
          amount,
          allocations,
          invoiceCount: allocations.length,
        };
      },
      {
        maxWait: 15000,
        timeout: 30000,
      }
    );

    // =====================================================
    // RESPONSE
    // =====================================================

    return NextResponse.json({
      success: true,
      message:
        `Pembayaran ${supplier.name} berhasil dialokasikan ` +
        `ke ${result.invoiceCount} dokumen secara FIFO.`,
      data: result,
    });
  } catch (error: any) {
    const message = String(error?.message ?? error);

    if (message === "SUPPLIER_NO_OUTSTANDING") {
      return NextResponse.json(
        {
          success: false,
          message: "Supplier tidak memiliki hutang terbuka.",
        },
        { status: 400 }
      );
    }

    if (message.startsWith("AMOUNT_EXCEEDS_TOTAL:")) {
      const total = Number(message.split(":")[1] || 0);

      return NextResponse.json(
        {
          success: false,
          message:
            `Nominal pembayaran melebihi total hutang supplier ` +
            `(${total.toLocaleString("id-ID")}).`,
          totalOutstanding: total,
        },
        { status: 400 }
      );
    }

    if (message === "ALLOCATION_INCOMPLETE") {
      return NextResponse.json(
        {
          success: false,
          message:
            "Alokasi pembayaran tidak lengkap. Silakan muat ulang data hutang supplier.",
        },
        { status: 409 }
      );
    }

    console.error("SUPPLIER BATCH SETTLEMENT ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message:
          message || "Gagal memproses pembayaran supplier.",
      },
      { status: 500 }
    );
  }
}
