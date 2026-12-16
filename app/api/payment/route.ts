import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

import { prisma } from "@/lib/prisma";

import {
  PaymentMethod,
  PaymentStatus,
  PettyCashStatus,
  PettyCashType,
  Role,
} from "@prisma/client";

/*
===========================================================
PAYMENT API
===========================================================

FLOW FINAL MGB ERP

A. INITIAL PAYMENT PO
-----------------------------------------------------------

POST /api/payment

{
  purchaseId / outletPurchaseId,
  amount,
  method
}

                    ↓

              Payment PENDING
                    ↓
        /api/payment/[id]/approve
                    ↓

CASH / COD / CBD
    → Payment PAID
    → Petty Cash OUT

TRANSFER
    → Payment PAID
    → tidak ada Petty Cash

TEMPO
    → Payment APPROVED
    → tidak ada Petty Cash
    → TIDAK membuat PurchasePayable


===========================================================
B. PURCHASE RECEIPT
===========================================================

PO APPROVED
    ↓
Goods Receipt
    ↓
Supplier Invoice Number disimpan di Receipt
    ↓
Jika paymentMethod = TEMPO
    ↓
PurchasePayable dibuat


===========================================================
C. PAYABLE SETTLEMENT
===========================================================

POST /api/payment

{
  payableId,
  amount,
  method
}

                    ↓

CASH / COD / CBD
    → Payment PAID
    → Petty Cash OUT
    → payable.paidAmount bertambah

TRANSFER
    → Payment PAID
    → tidak ada Petty Cash
    → payable.paidAmount bertambah

TEMPO
    → TIDAK BOLEH


===========================================================
IMPORTANT BUSINESS RULE
===========================================================

PurchasePayable HANYA dibuat oleh:

1. Goods Receipt
2. Outlet Receipt

Payment API TIDAK BOLEH membuat PurchasePayable.


===========================================================
INVOICE SOURCE
===========================================================

Untuk PAYMENT:

TEMPO / settlement:
    PurchasePayable.invoiceNumber
        ↓
    Receipt.invoiceNumber fallback

NON TEMPO:
    Purchase Pusat
        ↓
    Receipt.invoiceNumber

Purchase Outlet
        ↓
    OutletReceipt.invoiceNumber


===========================================================
PAYABLE SOURCE OF TRUTH
===========================================================

Jika settlement:

payableId
    ↓
PurchasePayable
    ↓
purchase / outletPurchase
    ↓
supplier
    ↓
outlet
    ↓
amount
    ↓
outstanding


Settlement TIDAK mempercayai:

purchaseId
outletPurchaseId
supplierId
outletId
total

yang dikirim dari frontend.


===========================================================
INITIAL PAYMENT SOURCE OF TRUTH
===========================================================

Purchase.paymentMethod
atau
OutletPurchase.paymentMethod

adalah source of truth.


===========================================================
OUTLET SECURITY
===========================================================

ADMIN
MANAGER
    → seluruh transaksi

OUTLET_ADMIN
    → hanya PO outlet miliknya
    → tidak boleh PO pusat
    → tidak boleh outlet lain
    → settlement hanya payable outlet miliknya


===========================================================
PAYMENT STATUS
===========================================================

INITIAL:

PENDING
    ↓
approve

CASH / COD / CBD / TRANSFER
    ↓
PAID

TEMPO
    ↓
APPROVED


SETTLEMENT:

langsung PAID

karena settlement dibuat sebagai transaksi pembayaran
yang sudah dilakukan.
===========================================================
*/


/*
===========================================================
CURRENT USER
===========================================================
*/

async function getCurrentUser() {
  try {
    const cookieStore = await cookies();

    const session = cookieStore.get("erp-session");

    if (!session?.value) {
      return null;
    }

    let sessionData: any;

    try {
      sessionData = JSON.parse(session.value);
    } catch {
      return null;
    }

    const sessionUser =
      sessionData?.user ??
      sessionData?.data?.user ??
      sessionData?.data ??
      sessionData;

    const userId = Number(sessionUser?.id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return null;
    }

    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        username: true,
        fullname: true,
        role: true,
        active: true,
        outletId: true,
      },
    });

    if (!user || !user.active) {
      return null;
    }

    return user;
  } catch (error) {
    console.error("GET CURRENT USER PAYMENT ERROR:", error);
    return null;
  }
}


/*
===========================================================
HELPERS
===========================================================
*/

function normalizePaymentMethod(
  value: unknown
): PaymentMethod | null {
  const method = String(value ?? "").trim().toUpperCase();

  if (method === "PETTY_CASH") {
    return PaymentMethod.CASH;
  }

  if (
    !Object.values(PaymentMethod).includes(
      method as PaymentMethod
    )
  ) {
    return null;
  }

  return method as PaymentMethod;
}


function normalizeDate(value: unknown): Date {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return new Date();
  }

  const date = new Date(String(value));

  if (Number.isNaN(date.getTime())) {
    throw new Error("INVALID_PAYMENT_DATE");
  }

  return date;
}


function roundMoney(value: number) {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return (
    Math.round(
      (value + Number.EPSILON) * 100
    ) / 100
  );
}


function isValidPaymentMethod(method: PaymentMethod) {
  return (
    method === PaymentMethod.CASH ||
    method === PaymentMethod.COD ||
    method === PaymentMethod.CBD ||
    method === PaymentMethod.TRANSFER ||
    method === PaymentMethod.TEMPO
  );
}


function isSettlementMethod(method: PaymentMethod) {
  return (
    method === PaymentMethod.CASH ||
    method === PaymentMethod.COD ||
    method === PaymentMethod.CBD ||
    method === PaymentMethod.TRANSFER
  );
}


function isPettyCashMethod(method: PaymentMethod) {
  return (
    method === PaymentMethod.CASH ||
    method === PaymentMethod.COD ||
    method === PaymentMethod.CBD
  );
}


function isOutletAdmin(user: { role: Role }) {
  return user.role === Role.OUTLET_ADMIN;
}


function getErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : String(error ?? "");
}


function normalizeInvoiceNumber(
  value: unknown
): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const invoice = String(value).trim();

  return invoice !== "" ? invoice : null;
}


/*
===========================================================
GENERATE PAYMENT NUMBER
===========================================================
*/

async function generatePaymentNumber(
  tx: any,
  paymentDate: Date
) {
  const year = paymentDate.getFullYear();

  const month = String(
    paymentDate.getMonth() + 1
  ).padStart(2, "0");

  const period = `${year}${month}`;

  const document = await tx.documentNumber.upsert({
    where: {
      type_period: {
        type: "PAYMENT",
        period,
      },
    },

    create: {
      type: "PAYMENT",
      prefix: "PAY",
      period,
      lastNumber: 1,
    },

    update: {
      lastNumber: {
        increment: 1,
      },
    },
  });

  return (
    `${document.prefix}-${period}-` +
    String(document.lastNumber).padStart(5, "0")
  );
}


/*
===========================================================
GENERATE PETTY CASH NUMBER
===========================================================
*/

async function generatePettyCashNumber(
  tx: any,
  trxDate: Date
) {
  const year = trxDate.getFullYear();

  const month = String(
    trxDate.getMonth() + 1
  ).padStart(2, "0");

  const period = `${year}${month}`;

  const document = await tx.documentNumber.upsert({
    where: {
      type_period: {
        type: "PETTY_CASH",
        period,
      },
    },

    create: {
      type: "PETTY_CASH",
      prefix: `PC-${period}`,
      period,
      lastNumber: 1,
    },

    update: {
      lastNumber: {
        increment: 1,
      },
    },
  });

  return (
    `${document.prefix}-` +
    String(document.lastNumber).padStart(5, "0")
  );
}


/*
===========================================================
GET PAYMENT
===========================================================
*/

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        {
          status: 401,
        }
      );
    }

    const { searchParams } = new URL(req.url);

    const statusParam = searchParams.get("status");
    const supplierIdParam = searchParams.get("supplierId");
    const purchaseIdParam = searchParams.get("purchaseId");
    const outletPurchaseIdParam =
      searchParams.get("outletPurchaseId");
    const payableIdParam = searchParams.get("payableId");
    const methodParam = searchParams.get("method");

    const where: any = {};

    if (statusParam) {
      const status = String(statusParam)
        .trim()
        .toUpperCase();

      if (
        Object.values(PaymentStatus).includes(
          status as PaymentStatus
        )
      ) {
        where.status = status as PaymentStatus;
      }
    }

    if (methodParam) {
      const method = normalizePaymentMethod(methodParam);

      if (method) {
        where.method = method;
      }
    }

    if (supplierIdParam) {
      const supplierId = Number(supplierIdParam);

      if (
        Number.isInteger(supplierId) &&
        supplierId > 0
      ) {
        where.supplierId = supplierId;
      }
    }

    if (purchaseIdParam) {
      const purchaseId = Number(purchaseIdParam);

      if (
        Number.isInteger(purchaseId) &&
        purchaseId > 0
      ) {
        where.purchaseId = purchaseId;
      }
    }

    if (outletPurchaseIdParam) {
      const outletPurchaseId = Number(
        outletPurchaseIdParam
      );

      if (
        Number.isInteger(outletPurchaseId) &&
        outletPurchaseId > 0
      ) {
        where.outletPurchaseId = outletPurchaseId;
      }
    }

    if (payableIdParam) {
      const payableId = Number(payableIdParam);

      if (
        Number.isInteger(payableId) &&
        payableId > 0
      ) {
        where.OR = [
          { payableId },
          {
            purchase: {
              payable: {
                id: payableId,
              },
            },
          },
          {
            outletPurchase: {
              payable: {
                id: payableId,
              },
            },
          },
        ];
      }
    }

    /*
    ========================================================
    OUTLET ADMIN SECURITY
    ========================================================
    */

    if (isOutletAdmin(user)) {
      if (!user.outletId) {
        return NextResponse.json({
          success: true,
          data: [],
          meta: {
            role: user.role,
            outletId: null,
          },
        });
      }

      where.outletPurchase = {
        outletId: user.outletId,
      };
    }

    const payments = await prisma.payment.findMany({
      where,

      include: {
        supplier: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },

        payable: {
          select: {
            id: true,
            invoiceNumber: true,
            invoiceDate: true,
            dueDate: true,
            amount: true,
            paidAmount: true,
            outstanding: true,
            status: true,
            purchaseId: true,
            outletPurchaseId: true,
          },
        },

        purchase: {
          select: {
            id: true,
            number: true,
            purchaseDate: true,
            status: true,
            total: true,
            paymentMethod: true,

            payable: {
              select: {
                id: true,
                invoiceNumber: true,
                invoiceDate: true,
                dueDate: true,
                amount: true,
                paidAmount: true,
                outstanding: true,
                status: true,
              },
            },

            receipts: {
              select: {
                id: true,
                number: true,
                receiptDate: true,
                invoiceNumber: true,
              },

              orderBy: {
                receiptDate: "desc",
              },

              take: 1,
            },
          },
        },

        outletPurchase: {
          select: {
            id: true,
            number: true,
            purchaseDate: true,
            status: true,
            total: true,
            paymentMethod: true,

            outlet: {
              select: {
                id: true,
                code: true,
                name: true,
              },
            },

            payable: {
              select: {
                id: true,
                invoiceNumber: true,
                invoiceDate: true,
                dueDate: true,
                amount: true,
                paidAmount: true,
                outstanding: true,
                status: true,
              },
            },

            receipts: {
              select: {
                id: true,
                number: true,
                receiptDate: true,
                invoiceNumber: true,
              },

              orderBy: {
                receiptDate: "desc",
              },

              take: 1,
            },
          },
        },

        account: {
          select: {
            id: true,
            code: true,
            name: true,
            outletId: true,
          },
        },
      },

      orderBy: [
        {
          paymentDate: "desc",
        },
        {
          id: "desc",
        },
      ],
    });

    return NextResponse.json({
      success: true,

      data: payments.map((payment) => {
        const payable =
          payment.payable ??
          payment.purchase?.payable ??
          payment.outletPurchase?.payable ??
          null;

        const receipt = payment.purchase
          ? payment.purchase.receipts?.[0] ?? null
          : payment.outletPurchase
            ? payment.outletPurchase.receipts?.[0] ?? null
            : null;

        const invoiceNumber =
          normalizeInvoiceNumber(payable?.invoiceNumber) ??
          normalizeInvoiceNumber(receipt?.invoiceNumber) ??
          null;

        const invoiceDate =
          payable?.invoiceDate ??
          receipt?.receiptDate ??
          null;

        const source = payment.purchase
          ? "PURCHASE"
          : payment.outletPurchase
            ? "OUTLET_PURCHASE"
            : "UNKNOWN";

        const transactionNumber =
          payment.purchase?.number ??
          payment.outletPurchase?.number ??
          "-";

        const paymentType = payable
          ? "PAYABLE_SETTLEMENT"
          : "INITIAL_PAYMENT";

        return {
          ...payment,

          invoiceNumber,
          invoiceDate,

          payableId:
            payment.payableId ??
            payable?.id ??
            null,

          source,
          paymentType,
          transactionNumber,

          supplierName:
            payment.supplier?.name ?? "-",

          outletName:
            payment.outletPurchase?.outlet?.name ?? "-",

          payableStatus:
            payable?.status ?? null,

          payableOutstanding:
            payable?.outstanding ?? null,

          payableInvoiceNumber:
            normalizeInvoiceNumber(
              payable?.invoiceNumber
            ) ?? invoiceNumber,

          payableInvoiceDate:
            payable?.invoiceDate ?? invoiceDate,

          payableDueDate:
            payable?.dueDate ?? null,

          receiptNumber:
            receipt?.number ?? null,

          receiptDate:
            receipt?.receiptDate ?? null,
        };
      }),

      meta: {
        role: user.role,
        outletId: user.outletId,

        paymentFlow:
          "Initial Payment PO dibuat PENDING dan diproses melalui approval.",

        settlementFlow:
          "Settlement Purchase Payable menggunakan payableId sebagai source of truth.",

        invoiceFlow:
          "Invoice supplier Purchase Pusat diambil dari PurchasePayable.invoiceNumber atau Receipt.invoiceNumber. Invoice Purchase Outlet diambil dari PurchasePayable.invoiceNumber atau OutletReceipt.invoiceNumber.",

        pettyCashFlow:
          "CASH/COD/CBD mengurangi Petty Cash ketika payment disetujui atau settlement dilakukan.",

        transferFlow:
          "TRANSFER tidak mengurangi Petty Cash.",

        tempoFlow:
          "TEMPO tidak membuat PurchasePayable pada Payment API. Payable dibuat saat barang diterima melalui Receipt.",

        outletSecurity:
          "OUTLET_ADMIN hanya dapat melihat payment Purchase Outlet miliknya.",
      },
    });
  } catch (error) {
    console.error("GET PAYMENT ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Gagal mengambil data payment",
      },
      {
        status: 500,
      }
    );
  }
}


/*
===========================================================
POST PAYMENT
===========================================================
*/

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        {
          status: 401,
        }
      );
    }

    let body: any;

    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Request body tidak valid",
        },
        {
          status: 400,
        }
      );
    }

    const purchaseIdRaw = body?.purchaseId;
    const outletPurchaseIdRaw = body?.outletPurchaseId;
    const payableIdRaw = body?.payableId;

    const purchaseId =
      purchaseIdRaw !== undefined &&
      purchaseIdRaw !== null &&
      purchaseIdRaw !== ""
        ? Number(purchaseIdRaw)
        : null;

    const outletPurchaseId =
      outletPurchaseIdRaw !== undefined &&
      outletPurchaseIdRaw !== null &&
      outletPurchaseIdRaw !== ""
        ? Number(outletPurchaseIdRaw)
        : null;

    const payableId =
      payableIdRaw !== undefined &&
      payableIdRaw !== null &&
      payableIdRaw !== ""
        ? Number(payableIdRaw)
        : null;

    const hasPayable = payableId !== null;

    if (String(user.role) === "FINANCE" && !hasPayable) {
      return NextResponse.json(
        {
          success: false,
          message:
            "User FINANCE hanya dapat memproses pembayaran atas dokumen hutang yang sudah terbentuk.",
        },
        { status: 403 }
      );
    }

    /*
    ========================================================
    SETTLEMENT
    ========================================================
    */

    if (hasPayable) {
      if (
        !Number.isInteger(payableId) ||
        payableId! <= 0
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Purchase Payable ID tidak valid.",
          },
          {
            status: 400,
          }
        );
      }

      const settlementMethod =
        normalizePaymentMethod(body?.method);

      if (!settlementMethod) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Metode pembayaran settlement wajib dipilih.",
          },
          {
            status: 400,
          }
        );
      }

      if (!isSettlementMethod(settlementMethod)) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Settlement hutang hanya dapat menggunakan CASH, COD, CBD, atau TRANSFER. TEMPO tidak dapat digunakan untuk settlement.",
          },
          {
            status: 400,
          }
        );
      }

      const settlementAmount = roundMoney(
        Number(body?.amount)
      );

      if (
        !Number.isFinite(settlementAmount) ||
        settlementAmount <= 0
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Jumlah pembayaran harus lebih dari 0.",
          },
          {
            status: 400,
          }
        );
      }

      let settlementPaymentDate: Date;

      try {
        settlementPaymentDate = normalizeDate(
          body?.paymentDate
        );
      } catch {
        return NextResponse.json(
          {
            success: false,
            message: "Tanggal pembayaran tidak valid.",
          },
          {
            status: 400,
          }
        );
      }

      const referenceNumber =
        body?.referenceNumber !== undefined &&
        body?.referenceNumber !== null &&
        String(body.referenceNumber).trim() !== ""
          ? String(body.referenceNumber).trim()
          : null;

      const noteSource = body?.note ?? body?.remarks;

      const note =
        noteSource !== undefined &&
        noteSource !== null &&
        String(noteSource).trim() !== ""
          ? String(noteSource).trim()
          : null;

      const result = await prisma.$transaction(
        async (tx) => {
          const currentPayable =
            await tx.purchasePayable.findUnique({
              where: {
                id: payableId!,
              },

              include: {
                purchase: {
                  include: {
                    supplier: true,
                  },
                },

                outletPurchase: {
                  include: {
                    supplier: true,
                    outlet: true,
                  },
                },
              },
            });

          if (!currentPayable) {
            throw new Error("PAYABLE_NOT_FOUND");
          }

          const hasPurchaseSource =
            !!currentPayable.purchase;

          const hasOutletSource =
            !!currentPayable.outletPurchase;

          if (!hasPurchaseSource && !hasOutletSource) {
            throw new Error("PAYABLE_SOURCE_INVALID");
          }

          if (hasPurchaseSource && hasOutletSource) {
            throw new Error("PAYABLE_SOURCE_MULTIPLE");
          }

          /*
          ------------------------------------------------
          OUTLET SECURITY
          ------------------------------------------------
          */

          if (isOutletAdmin(user)) {
            if (!user.outletId) {
              throw new Error("OUTLET_ACCESS_DENIED");
            }

            if (!currentPayable.outletPurchase) {
              throw new Error("OUTLET_ACCESS_DENIED");
            }

            if (
              currentPayable.outletPurchase.outletId !==
              user.outletId
            ) {
              throw new Error("OUTLET_ACCESS_DENIED");
            }
          }

          const payableAmount = roundMoney(
            Number(currentPayable.amount ?? 0)
          );

          const paidAmount = roundMoney(
            Number(currentPayable.paidAmount ?? 0)
          );

          const outstanding = roundMoney(
            Math.max(0, payableAmount - paidAmount)
          );

          if (outstanding <= 0) {
            throw new Error("PAYABLE_ALREADY_PAID");
          }

          if (settlementAmount > outstanding) {
            throw new Error(
              `SETTLEMENT_EXCEEDS_OUTSTANDING:${outstanding}`
            );
          }

          /*
          =================================================
          PETTY CASH ACCOUNT
          =================================================
          */

          let accountId: number | null = null;

          if (isPettyCashMethod(settlementMethod)) {
            const requestedAccountId =
              body?.accountId !== undefined &&
              body?.accountId !== null &&
              body?.accountId !== ""
                ? Number(body.accountId)
                : null;

            if (
              requestedAccountId !== null &&
              (
                !Number.isInteger(requestedAccountId) ||
                requestedAccountId <= 0
              )
            ) {
              throw new Error("INVALID_ACCOUNT");
            }

            let targetOutletId: number | null = null;

            if (currentPayable.outletPurchase) {
              targetOutletId =
                currentPayable.outletPurchase.outletId;
            }

            if (currentPayable.purchase) {
              targetOutletId = null;
            }

            if (isOutletAdmin(user)) {
              targetOutletId = user.outletId;
            }

            if (requestedAccountId !== null) {
              const account =
                await tx.pettyCashAccount.findUnique({
                  where: {
                    id: requestedAccountId,
                  },
                });

              if (!account) {
                throw new Error("ACCOUNT_NOT_FOUND");
              }

              if (
                isOutletAdmin(user) &&
                account.outletId !== user.outletId
              ) {
                throw new Error("ACCOUNT_ACCESS_DENIED");
              }

              if (
                currentPayable.outletPurchase &&
                account.outletId !==
                  currentPayable.outletPurchase.outletId
              ) {
                throw new Error("ACCOUNT_OUTLET_MISMATCH");
              }

              if (
                currentPayable.purchase &&
                !currentPayable.outletPurchase &&
                account.outletId !== null
              ) {
                throw new Error("ACCOUNT_MUST_BE_CENTRAL");
              }

              accountId = account.id;
            } else {
              const account =
                await tx.pettyCashAccount.findFirst({
                  where: {
                    outletId: targetOutletId,
                    isActive: true,
                  },

                  orderBy: {
                    id: "asc",
                  },
                });

              if (!account) {
                throw new Error("ACCOUNT_NOT_FOUND");
              }

              accountId = account.id;
            }

            const account =
              await tx.pettyCashAccount.findUnique({
                where: {
                  id: accountId!,
                },
              });

            if (!account) {
              throw new Error("ACCOUNT_NOT_FOUND");
            }

            const currentBalance = roundMoney(
              Number(account.currentBalance ?? 0)
            );

            if (settlementAmount > currentBalance) {
              throw new Error(
                `INSUFFICIENT_PETTY_CASH:${currentBalance}`
              );
            }
          }

          /*
          =================================================
          GENERATE PAYMENT NUMBER
          =================================================
          */

          const number = await generatePaymentNumber(
            tx,
            settlementPaymentDate
          );

          /*
          =================================================
          CREATE SETTLEMENT PAYMENT
          =================================================
          */

          const payment = await tx.payment.create({
            data: {
              number,

              purchaseId:
                currentPayable.purchaseId ?? null,

              outletPurchaseId:
                currentPayable.outletPurchaseId ?? null,

              payableId: currentPayable.id,

              supplierId:
                currentPayable.purchase?.supplierId ??
                currentPayable.outletPurchase?.supplierId ??
                null,

              paymentDate: settlementPaymentDate,
              amount: settlementAmount,
              method: settlementMethod,
              status: PaymentStatus.PAID,
              accountId,
              referenceNumber,
              note,
              createdBy: user.id,
              approvedBy: user.id,
              approvedAt: new Date(),
            },

            include: {
              supplier: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                },
              },

              payable: {
                select: {
                  id: true,
                  invoiceNumber: true,
                  invoiceDate: true,
                  dueDate: true,
                  amount: true,
                  paidAmount: true,
                  outstanding: true,
                  status: true,
                },
              },
            },
          });

          /*
          =================================================
          UPDATE PAYABLE
          =================================================
          */

          const newPaidAmount = roundMoney(
            paidAmount + settlementAmount
          );

          const newOutstanding = roundMoney(
            Math.max(
              0,
              payableAmount - newPaidAmount
            )
          );

          const newPayableStatus =
            newOutstanding === 0
              ? "PAID"
              : "OUTSTANDING";

          const updatedPayable =
            await tx.purchasePayable.update({
              where: {
                id: currentPayable.id,
              },

              data: {
                paidAmount: newPaidAmount,
                outstanding: newOutstanding,
                status: newPayableStatus,
              },
            });

          /*
          =================================================
          NOTIFIKASI PEMBAYARAN HUTANG PURCHASE
          =================================================

          ADMIN:
            - menerima Purchase Pusat
            - menerima seluruh Purchase Outlet

          OUTLET_ADMIN:
            - hanya menerima Purchase Outlet milik outletnya

          MANAGER dan FINANCE:
            - tidak menjadi penerima notifikasi di blok ini

          Notifikasi dibuat dalam transaksi yang sama dengan
          pembayaran agar tidak ada notifikasi pembayaran
          yang tercatat jika settlement gagal.
          =================================================
          */

          const isCentralPurchase =
            Boolean(currentPayable.purchase);

          const isOutletPurchase =
            Boolean(currentPayable.outletPurchase);

          const targetOutletId =
            currentPayable.outletPurchase?.outletId ?? null;

          /*
          ------------------------------------------------
          RECIPIENTS
          ------------------------------------------------

          Purchase Pusat:
            ADMIN saja.

          Purchase Outlet:
            ADMIN global + OUTLET_ADMIN outlet terkait.
          ------------------------------------------------
          */

          if (isCentralPurchase || isOutletPurchase) {
            const recipientConditions: any[] = [
              {
                role: Role.ADMIN,
              },
            ];

            if (
              isOutletPurchase &&
              targetOutletId !== null
            ) {
              recipientConditions.push({
                role: Role.OUTLET_ADMIN,
                outletId: targetOutletId,
              });
            }

            const notificationRecipients =
              await tx.user.findMany({
                where: {
                  active: true,
                  OR: recipientConditions,
                },

                select: {
                  id: true,
                },
              });

            if (notificationRecipients.length > 0) {
              const purchaseSource =
                currentPayable.purchase ??
                currentPayable.outletPurchase;

              const purchaseNumber =
                purchaseSource?.number ??
                `PO-${currentPayable.id}`;

              const supplierName =
                currentPayable.purchase?.supplier?.name ??
                currentPayable.outletPurchase?.supplier?.name ??
                "Supplier";

              const outletName =
                currentPayable.outletPurchase?.outlet?.name ??
                null;

              const invoiceNumber =
                currentPayable.invoiceNumber ??
                purchaseNumber;

              const isPaid =
                newOutstanding === 0;

              const currency = (value: number) =>
                new Intl.NumberFormat("id-ID", {
                  style: "currency",
                  currency: "IDR",
                  maximumFractionDigits: 0,
                }).format(value);

              const sourceLabel = isCentralPurchase
                ? "Purchase Pusat"
                : `Purchase Outlet${outletName ? ` ${outletName}` : ""}`;

              const notificationLink = isOutletPurchase
                ? `/outlet/purchase/${currentPayable.outletPurchase!.id}`
                : `/purchase/${currentPayable.purchase!.id}`;

              await tx.notificationEvent.createMany({
                data: notificationRecipients.map(
                  (recipient) => ({
                    userId: recipient.id,
                    actorId: user.id,
                    type: "PAYABLE_PAYMENT",

                    title: isPaid
                      ? `Hutang ${sourceLabel} Lunas`
                      : `Pembayaran Hutang ${sourceLabel}`,

                    message:
                      `${supplierName} • ${purchaseNumber} • Invoice ${invoiceNumber}. ` +
                      `Pembayaran ${currency(settlementAmount)} berhasil dicatat. ` +
                      `Sisa hutang ${currency(newOutstanding)}.`,

                    link: notificationLink,

                    ...(isOutletPurchase
                      ? {
                          outletPurchaseId:
                            currentPayable.outletPurchase!.id,
                        }
                      : {}),
                  })
                ),
              });
            }
          }

          /*
          =================================================
          PETTY CASH
          =================================================
          */

          if (
            isPettyCashMethod(settlementMethod) &&
            accountId
          ) {
            const account =
              await tx.pettyCashAccount.findUnique({
                where: {
                  id: accountId,
                },
              });

            if (!account) {
              throw new Error("ACCOUNT_NOT_FOUND");
            }

            const currentBalance = roundMoney(
              Number(account.currentBalance ?? 0)
            );

            if (settlementAmount > currentBalance) {
              throw new Error(
                `INSUFFICIENT_PETTY_CASH:${currentBalance}`
              );
            }

            const newBalance = roundMoney(
              currentBalance - settlementAmount
            );

            await tx.pettyCashAccount.update({
              where: {
                id: account.id,
              },

              data: {
                currentBalance: newBalance,
              },
            });

            const pettyCashNumber =
              await generatePettyCashNumber(
                tx,
                settlementPaymentDate
              );

            const sourceNumber =
              currentPayable.purchase?.number ??
              currentPayable.outletPurchase?.number ??
              currentPayable.invoiceNumber ??
              "-";

            const invoiceLabel =
              currentPayable.invoiceNumber ??
              sourceNumber;

            const supplierName =
              currentPayable.purchase?.supplier?.name ??
              currentPayable.outletPurchase?.supplier?.name ??
              "Supplier";

            await tx.pettyCash.create({
              data: {
                number: pettyCashNumber,
                trxDate: settlementPaymentDate,
                type: PettyCashType.OUT,
                category: "PEMBAYARAN SUPPLIER",

                description:
                  `Pembayaran supplier ${supplierName}; referensi ${invoiceLabel}; Payment ${payment.number}; metode ${settlementMethod}.`,

                amount: settlementAmount,
                balanceBefore: currentBalance,
                balanceAfter: newBalance,
                accountId: account.id,
                paymentId: payment.id,
                outletId: account.outletId,
                createdBy: user.id,
                approvedBy: user.id,
                status: PettyCashStatus.APPROVED,
                approvedAt: new Date(),
              },
            });
          }

          /*
          =================================================
          HISTORY
          =================================================
          */

          const sourceNumber =
            currentPayable.purchase?.number ??
            currentPayable.outletPurchase?.number ??
            currentPayable.invoiceNumber ??
            "-";

          await tx.history.create({
            data: {
              transactionType: "PURCHASE",
              referenceNumber: payment.number,

              description:
                `Settlement Payment ${payment.number} untuk hutang ${
                  currentPayable.invoiceNumber ?? sourceNumber
                } sebesar ${settlementAmount} dengan metode ${settlementMethod}. Paid Amount menjadi ${newPaidAmount}, outstanding menjadi ${newOutstanding}.`,

              userId: user.id,
            },
          });

          return {
            payment,
            payable: updatedPayable,
            accountId,
            settlementMethod,

            pettyCashReduced:
              isPettyCashMethod(settlementMethod),
          };
        },
        {
          maxWait: 5000,
          timeout: 10000,
        }
      );

      return NextResponse.json(
        {
          success: true,

          message:
            result.payable.status === "PAID"
              ? "Pembayaran hutang berhasil. Hutang sudah lunas."
              : "Pembayaran hutang berhasil.",

          data: {
            payment: result.payment,
            payable: result.payable,

            invoiceNumber:
              result.payable.invoiceNumber ?? null,

            flow: {
              type: "PAYABLE_SETTLEMENT",
              status: PaymentStatus.PAID,
              method: result.settlementMethod,

              pettyCash: result.pettyCashReduced
                ? "Saldo Petty Cash berkurang."
                : "Tidak mengurangi Petty Cash.",

              outstanding: result.payable.outstanding,
              payableStatus: result.payable.status,
            },
          },
        },
        {
          status: 201,
        }
      );
    }

    /*
    ========================================================
    INITIAL PAYMENT PO
    ========================================================
    */

    const canCreateCentral =
      user.role === Role.ADMIN ||
      user.role === Role.MANAGER;

    const canCreateOutlet =
      user.role === Role.ADMIN ||
      user.role === Role.MANAGER ||
      user.role === Role.OUTLET_ADMIN;

    const hasCentral = purchaseId !== null;
    const hasOutlet = outletPurchaseId !== null;

    const sourceCount =
      Number(hasCentral) +
      Number(hasOutlet);

    if (sourceCount === 0) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Payment harus terkait PO pusat atau PO outlet.",
        },
        {
          status: 400,
        }
      );
    }

    if (sourceCount > 1) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Payment hanya boleh memiliki satu sumber transaksi.",
        },
        {
          status: 400,
        }
      );
    }

    if (
      hasCentral &&
      (
        !Number.isInteger(purchaseId) ||
        purchaseId! <= 0
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Purchase ID tidak valid.",
        },
        {
          status: 400,
        }
      );
    }

    if (
      hasOutlet &&
      (
        !Number.isInteger(outletPurchaseId) ||
        outletPurchaseId! <= 0
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Purchase Outlet ID tidak valid.",
        },
        {
          status: 400,
        }
      );
    }

    const method = normalizePaymentMethod(body?.method);

    if (!method) {
      return NextResponse.json(
        {
          success: false,
          message: "Metode pembayaran wajib dipilih.",
        },
        {
          status: 400,
        }
      );
    }

    if (!isValidPaymentMethod(method)) {
      return NextResponse.json(
        {
          success: false,
          message: "Metode pembayaran tidak valid.",
        },
        {
          status: 400,
        }
      );
    }

    const amount = roundMoney(Number(body?.amount));

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Jumlah pembayaran harus lebih dari 0.",
        },
        {
          status: 400,
        }
      );
    }

    let paymentDate: Date;

    try {
      paymentDate = normalizeDate(body?.paymentDate);
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Tanggal pembayaran tidak valid.",
        },
        {
          status: 400,
        }
      );
    }

    const referenceNumber =
      body?.referenceNumber !== undefined &&
      body?.referenceNumber !== null &&
      String(body.referenceNumber).trim() !== ""
        ? String(body.referenceNumber).trim()
        : null;

    const noteSource = body?.note ?? body?.remarks;

    const note =
      noteSource !== undefined &&
      noteSource !== null &&
      String(noteSource).trim() !== ""
        ? String(noteSource).trim()
        : null;

    let purchase: any = null;
    let outletPurchase: any = null;

    /*
    ========================================================
    CENTRAL PURCHASE
    ========================================================
    */

    if (hasCentral) {
      purchase = await prisma.purchase.findUnique({
        where: {
          id: purchaseId!,
        },

        include: {
          supplier: true,
          payable: true,
        },
      });

      if (!purchase) {
        return NextResponse.json(
          {
            success: false,
            message: "Purchase Order Pusat tidak ditemukan.",
          },
          {
            status: 404,
          }
        );
      }

      if (!canCreateCentral) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Anda tidak memiliki akses membuat payment untuk Purchase Pusat.",
          },
          {
            status: 403,
          }
        );
      }

      if (purchase.status === "DRAFT") {
        return NextResponse.json(
          {
            success: false,
            message:
              "PO masih DRAFT. Payment belum dapat dibuat.",
          },
          {
            status: 400,
          }
        );
      }

      const poMethod =
        normalizePaymentMethod(purchase.paymentMethod);

      if (!poMethod) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Metode pembayaran pada PO belum ditentukan.",
          },
          {
            status: 400,
          }
        );
      }

      if (poMethod !== method) {
        return NextResponse.json(
          {
            success: false,
            message:
              `Metode payment harus mengikuti metode PO. Metode PO: ${poMethod}.`,
          },
          {
            status: 400,
          }
        );
      }
    }

    /*
    ========================================================
    OUTLET PURCHASE
    ========================================================
    */

    if (hasOutlet) {
      outletPurchase =
        await prisma.outletPurchase.findUnique({
          where: {
            id: outletPurchaseId!,
          },

          include: {
            supplier: true,
            outlet: true,
            payable: true,
          },
        });

      if (!outletPurchase) {
        return NextResponse.json(
          {
            success: false,
            message: "Purchase Order Outlet tidak ditemukan.",
          },
          {
            status: 404,
          }
        );
      }

      if (!canCreateOutlet) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Anda tidak memiliki akses membuat payment Purchase Outlet.",
          },
          {
            status: 403,
          }
        );
      }

      if (isOutletAdmin(user)) {
        if (!user.outletId) {
          return NextResponse.json(
            {
              success: false,
              message: "User belum memiliki outlet.",
            },
            {
              status: 403,
            }
          );
        }

        if (outletPurchase.outletId !== user.outletId) {
          return NextResponse.json(
            {
              success: false,
              message:
                "Anda tidak dapat membuat payment untuk outlet lain.",
            },
            {
              status: 403,
            }
          );
        }
      }

      if (outletPurchase.status === "DRAFT") {
        return NextResponse.json(
          {
            success: false,
            message:
              "PO Outlet masih DRAFT. Payment belum dapat dibuat.",
          },
          {
            status: 400,
          }
        );
      }

      const poMethod =
        normalizePaymentMethod(
          outletPurchase.paymentMethod
        );

      if (!poMethod) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Metode pembayaran pada PO Outlet belum ditentukan.",
          },
          {
            status: 400,
          }
        );
      }

      if (poMethod !== method) {
        return NextResponse.json(
          {
            success: false,
            message:
              `Metode payment harus mengikuti metode PO. Metode PO: ${poMethod}.`,
          },
          {
            status: 400,
          }
        );
      }
    }

    /*
    ========================================================
    SOURCE DATA
    ========================================================
    */

    const supplierId = Number(
      purchase?.supplierId ??
      outletPurchase?.supplierId ??
      0
    );

    const poTotal = roundMoney(
      Number(
        purchase?.total ??
        outletPurchase?.total ??
        0
      )
    );

    const poNumber =
      purchase?.number ??
      outletPurchase?.number ??
      "-";

    if (
      !Number.isInteger(supplierId) ||
      supplierId <= 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Supplier pada PO tidak valid.",
        },
        {
          status: 400,
        }
      );
    }

    if (!Number.isFinite(poTotal) || poTotal <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Total PO tidak valid.",
        },
        {
          status: 400,
        }
      );
    }

    const existingPayable =
      purchase?.payable ??
      outletPurchase?.payable ??
      null;

    if (
      method === PaymentMethod.TEMPO &&
      existingPayable
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Purchase Payable untuk PO ini sudah tersedia. Gunakan menu Bayar Hutang untuk melakukan settlement.",
        },
        {
          status: 400,
        }
      );
    }

    const existingAggregate =
      await prisma.payment.aggregate({
        where: {
          ...(hasCentral
            ? {
                purchaseId: purchaseId!,
              }
            : {
                outletPurchaseId: outletPurchaseId!,
              }),

          status: {
            in: [
              PaymentStatus.PENDING,
              PaymentStatus.APPROVED,
              PaymentStatus.PAID,
            ],
          },

          payableId: null,
        },

        _sum: {
          amount: true,
        },
      });

    const existingAmount = roundMoney(
      Number(existingAggregate._sum.amount ?? 0)
    );

    const remaining = roundMoney(
      Math.max(0, poTotal - existingAmount)
    );

    if (amount > remaining) {
      return NextResponse.json(
        {
          success: false,
          message:
            `Jumlah payment melebihi sisa PO. Sisa yang dapat diproses: Rp ${remaining.toLocaleString(
              "id-ID"
            )}.`,
          remaining,
        },
        {
          status: 400,
        }
      );
    }

    if (method !== PaymentMethod.TEMPO) {
      if (amount !== remaining) {
        return NextResponse.json(
          {
            success: false,
            message:
              `Payment ${method} harus sebesar sisa PO. Sisa PO: Rp ${remaining.toLocaleString(
                "id-ID"
              )}.`,
            remaining,
          },
          {
            status: 400,
          }
        );
      }
    }

    if (method === PaymentMethod.TEMPO) {
      if (amount !== poTotal) {
        return NextResponse.json(
          {
            success: false,
            message:
              `Payment TEMPO awal harus sebesar total PO: Rp ${poTotal.toLocaleString(
                "id-ID"
              )}.`,
          },
          {
            status: 400,
          }
        );
      }
    }

    /*
    ========================================================
    TRANSACTION
    ========================================================
    */

    const result = await prisma.$transaction(
      async (tx) => {
        if (hasCentral) {
          const currentPurchase =
            await tx.purchase.findUnique({
              where: {
                id: purchaseId!,
              },

              include: {
                supplier: true,
                payable: true,
              },
            });

          if (!currentPurchase) {
            throw new Error("PURCHASE_NOT_FOUND");
          }

          if (currentPurchase.status === "DRAFT") {
            throw new Error("PURCHASE_DRAFT");
          }

          const currentMethod =
            normalizePaymentMethod(
              currentPurchase.paymentMethod
            );

          if (!currentMethod) {
            throw new Error("PO_PAYMENT_METHOD_MISSING");
          }

          if (currentMethod !== method) {
            throw new Error("PAYMENT_METHOD_MISMATCH");
          }

          if (
            method === PaymentMethod.TEMPO &&
            currentPurchase.payable
          ) {
            throw new Error("PAYABLE_ALREADY_EXISTS");
          }
        }

        if (hasOutlet) {
          const currentOutletPurchase =
            await tx.outletPurchase.findUnique({
              where: {
                id: outletPurchaseId!,
              },

              include: {
                supplier: true,
                payable: true,
              },
            });

          if (!currentOutletPurchase) {
            throw new Error("OUTLET_PURCHASE_NOT_FOUND");
          }

          if (currentOutletPurchase.status === "DRAFT") {
            throw new Error("OUTLET_PURCHASE_DRAFT");
          }

          if (isOutletAdmin(user)) {
            if (
              !user.outletId ||
              currentOutletPurchase.outletId !== user.outletId
            ) {
              throw new Error("OUTLET_ACCESS_DENIED");
            }
          }

          const currentMethod =
            normalizePaymentMethod(
              currentOutletPurchase.paymentMethod
            );

          if (!currentMethod) {
            throw new Error("PO_PAYMENT_METHOD_MISSING");
          }

          if (currentMethod !== method) {
            throw new Error("PAYMENT_METHOD_MISMATCH");
          }

          if (
            method === PaymentMethod.TEMPO &&
            currentOutletPurchase.payable
          ) {
            throw new Error("PAYABLE_ALREADY_EXISTS");
          }
        }

        const aggregate =
          await tx.payment.aggregate({
            where: {
              ...(hasCentral
                ? {
                    purchaseId: purchaseId!,
                  }
                : {
                    outletPurchaseId: outletPurchaseId!,
                  }),

              status: {
                in: [
                  PaymentStatus.PENDING,
                  PaymentStatus.APPROVED,
                  PaymentStatus.PAID,
                ],
              },

              payableId: null,
            },

            _sum: {
              amount: true,
            },
          });

        const reservedAmount = roundMoney(
          Number(aggregate._sum.amount ?? 0)
        );

        const currentRemaining = roundMoney(
          Math.max(0, poTotal - reservedAmount)
        );

        if (amount > currentRemaining) {
          throw new Error(
            `PAYMENT_EXCEEDS_PO:${currentRemaining}`
          );
        }

        if (method !== PaymentMethod.TEMPO) {
          if (amount !== currentRemaining) {
            throw new Error(
              `PAYMENT_NOT_FULL_REMAINING:${currentRemaining}`
            );
          }
        }

        if (method === PaymentMethod.TEMPO) {
          if (amount !== poTotal) {
            throw new Error("TEMPO_MUST_FULL_PO");
          }

          const currentPayable = hasCentral
            ? await tx.purchasePayable.findFirst({
                where: {
                  purchaseId: purchaseId!,
                },
              })
            : await tx.purchasePayable.findFirst({
                where: {
                  outletPurchaseId: outletPurchaseId!,
                },
              });

          if (currentPayable) {
            throw new Error("PAYABLE_ALREADY_EXISTS");
          }
        }

        const number = await generatePaymentNumber(
          tx,
          paymentDate
        );

        const payment = await tx.payment.create({
          data: {
            number,

            purchaseId: hasCentral
              ? purchaseId!
              : null,

            outletPurchaseId: hasOutlet
              ? outletPurchaseId!
              : null,

            payableId: null,
            supplierId,
            paymentDate,
            amount,
            method,
            status: PaymentStatus.PENDING,
            accountId: null,
            referenceNumber,
            note,
            createdBy: user.id,
            approvedBy: null,
            approvedAt: null,
          },

          include: {
            supplier: {
              select: {
                id: true,
                code: true,
                name: true,
              },
            },

            purchase: {
              select: {
                id: true,
                number: true,
                total: true,
                paymentMethod: true,
                status: true,
              },
            },

            outletPurchase: {
              select: {
                id: true,
                number: true,
                total: true,
                paymentMethod: true,
                status: true,

                outlet: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                  },
                },
              },
            },
          },
        });

        await tx.history.create({
          data: {
            transactionType: "PURCHASE",
            referenceNumber: payment.number,

            description:
              `Payment ${payment.number} dibuat untuk PO ${poNumber} sebesar ${amount} dengan metode ${method}. Status PENDING menunggu approval.`,

            userId: user.id,
          },
        });

        return payment;
      },
      {
        maxWait: 5000,
        timeout: 10000,
      }
    );

    return NextResponse.json(
      {
        success: true,
        message:
          "Payment berhasil dibuat dan menunggu approval.",

        data: {
          payment: result,

          flow: {
            type: "INITIAL_PO_PAYMENT",
            status: PaymentStatus.PENDING,
            nextStep: "APPROVE",

            approvalEndpoint:
              `/api/payment/${result.id}/approve`,

            pettyCash:
              "Belum dipotong. Akan diproses saat approval untuk CASH/COD/CBD.",

            payable:
              method === PaymentMethod.TEMPO
                ? "Tidak dibuat pada Payment API. Purchase Payable akan dibuat saat barang diterima melalui Receipt."
                : "Tidak dibuat oleh initial payment.",
          },
        },
      },
      {
        status: 201,
      }
    );
  } catch (error: any) {
    console.error("POST PAYMENT ERROR:", error);

    const message = getErrorMessage(error);

    const simpleErrors: Record<
      string,
      {
        status: number;
        message: string;
      }
    > = {
      PAYABLE_NOT_FOUND: {
        status: 404,
        message: "Purchase Payable tidak ditemukan.",
      },

      PAYABLE_SOURCE_INVALID: {
        status: 400,
        message:
          "Purchase Payable tidak memiliki sumber PO yang valid.",
      },

      PAYABLE_SOURCE_MULTIPLE: {
        status: 400,
        message:
          "Purchase Payable memiliki lebih dari satu sumber PO.",
      },

      PAYABLE_ALREADY_PAID: {
        status: 400,
        message: "Hutang ini sudah lunas.",
      },

      OUTLET_ACCESS_DENIED: {
        status: 403,
        message:
          "Anda tidak memiliki akses ke transaksi outlet tersebut.",
      },

      INVALID_ACCOUNT: {
        status: 400,
        message: "Petty Cash Account tidak valid.",
      },

      ACCOUNT_NOT_FOUND: {
        status: 400,
        message:
          "Petty Cash Account tidak ditemukan atau tidak aktif.",
      },

      ACCOUNT_ACCESS_DENIED: {
        status: 403,
        message:
          "Anda tidak memiliki akses ke Petty Cash Account tersebut.",
      },

      ACCOUNT_OUTLET_MISMATCH: {
        status: 400,
        message:
          "Petty Cash Account harus milik outlet yang sama dengan hutang.",
      },

      ACCOUNT_MUST_BE_CENTRAL: {
        status: 400,
        message:
          "Pembayaran hutang Pusat harus menggunakan Petty Cash Account Pusat.",
      },

      PURCHASE_NOT_FOUND: {
        status: 404,
        message: "Purchase Order Pusat tidak ditemukan.",
      },

      OUTLET_PURCHASE_NOT_FOUND: {
        status: 404,
        message: "Purchase Order Outlet tidak ditemukan.",
      },

      PURCHASE_DRAFT: {
        status: 400,
        message: "PO Pusat masih DRAFT.",
      },

      OUTLET_PURCHASE_DRAFT: {
        status: 400,
        message: "PO Outlet masih DRAFT.",
      },

      PO_PAYMENT_METHOD_MISSING: {
        status: 400,
        message:
          "Metode pembayaran pada PO belum ditentukan.",
      },

      PAYMENT_METHOD_MISMATCH: {
        status: 400,
        message:
          "Metode Payment harus sama dengan metode pembayaran pada PO.",
      },

      PAYABLE_ALREADY_EXISTS: {
        status: 400,
        message:
          "Purchase Payable untuk PO ini sudah tersedia. Gunakan menu Bayar Hutang untuk melakukan settlement.",
      },

      TEMPO_MUST_FULL_PO: {
        status: 400,
        message:
          "Payment TEMPO awal harus sebesar total PO.",
      },
    };

    const simple = simpleErrors[message];

    if (simple) {
      return NextResponse.json(
        {
          success: false,
          message: simple.message,
        },
        {
          status: simple.status,
        }
      );
    }

    if (
      message.startsWith(
        "INSUFFICIENT_PETTY_CASH:"
      )
    ) {
      const balance = Number(
        message.split(":")[1]
      );

      return NextResponse.json(
        {
          success: false,

          message:
            `Saldo Petty Cash tidak mencukupi. Saldo tersedia: Rp ${balance.toLocaleString(
              "id-ID"
            )}.`,

          balance,
        },
        {
          status: 400,
        }
      );
    }

    if (
      message.startsWith(
        "SETTLEMENT_EXCEEDS_OUTSTANDING:"
      )
    ) {
      const outstanding = Number(
        message.split(":")[1]
      );

      return NextResponse.json(
        {
          success: false,

          message:
            `Jumlah pembayaran melebihi outstanding hutang. Outstanding: Rp ${outstanding.toLocaleString(
              "id-ID"
            )}.`,

          outstanding,
        },
        {
          status: 400,
        }
      );
    }

    if (
      message.startsWith(
        "PAYMENT_EXCEEDS_PO:"
      )
    ) {
      const remaining = Number(
        message.split(":")[1]
      );

      return NextResponse.json(
        {
          success: false,

          message:
            `Jumlah payment melebihi sisa PO. Sisa yang dapat diproses: Rp ${remaining.toLocaleString(
              "id-ID"
            )}.`,

          remaining,
        },
        {
          status: 400,
        }
      );
    }

    if (
      message.startsWith(
        "PAYMENT_NOT_FULL_REMAINING:"
      )
    ) {
      const remaining = Number(
        message.split(":")[1]
      );

      return NextResponse.json(
        {
          success: false,

          message:
            `Payment harus sebesar sisa PO. Sisa yang dapat diproses: Rp ${remaining.toLocaleString(
              "id-ID"
            )}.`,

          remaining,
        },
        {
          status: 400,
        }
      );
    }

    if (message === "INVALID_PAYMENT_DATE") {
      return NextResponse.json(
        {
          success: false,
          message: "Tanggal pembayaran tidak valid.",
        },
        {
          status: 400,
        }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Gagal membuat payment.",

        error:
          process.env.NODE_ENV === "development"
            ? message
            : undefined,
      },
      {
        status: 500,
      }
    );
  }
}