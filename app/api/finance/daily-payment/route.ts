
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

async function currentUser() {
  try {
    const store = await cookies();
    const raw = store.get("erp-session")?.value;

    if (!raw) return null;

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
        fullname: true,
      },
    });

    if (!user?.active) return null;

    const role = String(user.role).toUpperCase();

    if (!["ADMIN", "ADMIN_PUSAT", "FINANCE"].includes(role)) {
      return null;
    }

    return user;
  } catch {
    return null;
  }
}

const jsonError = (message: string, status = 400) =>
  NextResponse.json(
    { success: false, error: message },
    { status }
  );

function validDate(value: unknown) {
  const date = new Date(String(value ?? ""));

  if (!value || Number.isNaN(date.getTime())) {
    throw new Error("Tanggal tidak valid.");
  }

  return date;
}

function optionalDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  return validDate(value);
}

function optionalOutletId(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const id = Number(value);

  return Number.isInteger(id) && id > 0 ? id : null;
}

function resolvePayableOutlet(payable: any) {
  return {
    outletId:
      payable.outletId ??
      payable.outletPurchase?.outletId ??
      null,
    outletName:
      payable.outlet?.name ||
      payable.outletPurchase?.outlet?.name ||
      "Pusat",
  };
}

// =====================================================
// GET
// =====================================================

export async function GET() {
  const user = await currentUser();

  if (!user) {
    return jsonError("Akses hanya untuk Admin dan Finance.", 403);
  }

  try {
    const [plans, payables] = await Promise.all([
      prisma.dailyPaymentPlan.findMany({
        orderBy: [
          { planDate: "desc" },
          { id: "desc" },
        ],
        include: {
          items: {
            orderBy: { createdAt: "asc" },
          },
        },
      }),

      prisma.purchasePayable.findMany({
        where: {
          outstanding: { gt: 0 },
        },
        orderBy: [
          { dueDate: "asc" },
          { invoiceDate: "asc" },
        ],
        include: {
          supplier: {
            select: {
              id: true,
              name: true,
            },
          },
          outlet: {
            select: {
              id: true,
              name: true,
            },
          },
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
      }),
    ]);

    // =================================================
    // AMBIL DATA PAYABLE UNTUK ITEM RENCANA LAMA
    // =================================================

    const payableIds = Array.from(
      new Set(
        plans
          .flatMap((plan: any) => plan.items)
          .filter(
            (item: any) =>
              item.payableId &&
              item.sourceType === "PAYABLE"
          )
          .map((item: any) => Number(item.payableId))
          .filter(
            (id: number) =>
              Number.isInteger(id) && id > 0
          )
      )
    );

    const planPayables = payableIds.length
      ? await prisma.purchasePayable.findMany({
          where: {
            id: { in: payableIds },
          },
          select: {
            id: true,
            invoiceDate: true,
            outletId: true,
            outlet: {
              select: {
                name: true,
              },
            },
            outletPurchase: {
              select: {
                outletId: true,
                outlet: {
                  select: {
                    name: true,
                  },
                },
              },
            },
          },
        })
      : [];

    const payableMap = new Map(
      planPayables.map((payable: any) => [
        payable.id,
        payable,
      ])
    );

    // =================================================
    // AMBIL REALISASI PEMBAYARAN
    // =================================================

    const plansWithProgress = plans.map((plan: any) => ({
      ...plan,

      items: plan.items.map((item: any) => {
        const payable =
          item.sourceType === "PAYABLE" && item.payableId
            ? payableMap.get(Number(item.payableId))
            : null;

        const payableOutlet = payable
          ? resolvePayableOutlet(payable)
          : {
              outletId: null,
              outletName: null,
            };

        let paidAmount = Number(item.paidAmount || 0);
        let status = item.status;

        // Progress berasal dari realisasi item ini, bukan semua pembayaran
        // supplier setelah tanggal rencana (bisa milik transaksi lain).

        return {
          ...item,

          outletId:
            item.outletId ??
            payableOutlet.outletId ??
            null,

          outletName:
            item.outletName ||
            payableOutlet.outletName ||
            "-",

          invoiceDate:
            item.invoiceDate ??
            payable?.invoiceDate ??
            null,

          // KET dikirim dari field tersendiri.
          // Tidak mengambil atau mengubah description.
          paymentNote: item.paymentNote || "",

          paidAmount,
          status,
        };
      }),
    }));

    // =================================================
    // RESPONSE
    // =================================================

    return NextResponse.json({
      success: true,

      role: user.role,
      plans: plansWithProgress,

      payables: payables.map((row: any) => {
        const outlet = resolvePayableOutlet(row);

        return {
          id: row.id,
          supplierId: row.supplierId,
          supplierName: row.supplier?.name || "-",
          invoiceNumber: row.invoiceNumber,
          invoiceDate: row.invoiceDate,
          dueDate: row.dueDate,

          outletId: outlet.outletId,
          outletName: outlet.outletName,

          amount: Number(row.amount || 0),
          paidAmount: Number(row.paidAmount || 0),
          outstanding: Number(row.outstanding || 0),
          status: row.status,

          source: row.outletId ? "OUTLET" : "PUSAT",

          transactionNumber:
            row.purchase?.number ||
            row.outletPurchase?.number ||
            row.invoiceNumber,
        };
      }),
    });
  } catch (error) {
    console.error("FINANCE DAILY PAYMENT GET:", error);

    return jsonError(
      "Gagal memuat anggaran pembayaran harian.",
      500
    );
  }
}

// =====================================================
// POST
// =====================================================

export async function POST(req: NextRequest) {
  const user = await currentUser();

  if (!user) {
    return jsonError("Akses hanya untuk Admin dan Finance.", 403);
  }

  try {
    const body = await req.json();
    const planDate = validDate(body.planDate);
    const items = Array.isArray(body.items) ? body.items : [];

    if (!items.length) {
      return jsonError(
        "Tambahkan minimal satu rencana pembayaran."
      );
    }

    if (items.length > 100) {
      return jsonError(
        "Maksimal 100 item dalam satu rencana."
      );
    }

    const seenPayables = new Set<number>();
    const prepared: any[] = [];

    for (const item of items) {
      const paymentNote = String(item.paymentNote || "").trim().slice(0, 500) || null;
      const amount = Number(item.plannedAmount);

      if (!Number.isFinite(amount) || amount <= 0) {
        return jsonError(
          "Nominal rencana pembayaran harus lebih dari nol."
        );
      }

      // =================================================
      // ITEM DARI PURCHASE PAYABLE
      // =================================================

      if (
        item.sourceType === "PAYABLE" &&
        item.payableId
      ) {
        const payableId = Number(item.payableId);

        if (!Number.isInteger(payableId) || payableId <= 0) {
          return jsonError("Referensi utang tidak valid.");
        }

        if (seenPayables.has(payableId)) {
          return jsonError(
            "Utang yang sama tidak boleh dimasukkan dua kali dalam satu rencana."
          );
        }

        seenPayables.add(payableId);

        const payable = await prisma.purchasePayable.findUnique({
          where: { id: payableId },
          include: {
            supplier: true,
            purchase: true,
            outlet: true,
            outletPurchase: {
              include: {
                outlet: true,
              },
            },
          },
        });

        if (
          !payable ||
          Number(payable.outstanding) <= 0
        ) {
          return jsonError(
            "Tagihan sudah lunas atau tidak ditemukan."
          );
        }

        if (
          amount >
          Number(payable.outstanding) + 0.01
        ) {
          return jsonError(
            `Nominal rencana melebihi sisa utang ${payable.invoiceNumber}.`
          );
        }

        const existingItems =
          await prisma.dailyPaymentPlanItem.findMany({
            where: {
              payableId,
              plan: {
                status: { not: "CANCELLED" },
              },
            },
            include: {
              plan: {
                select: {
                  createdAt: true,
                },
              },
            },
          });

        const reserved = existingItems.reduce((sum: number, existing: any) =>
          sum + Math.max(0, Number(existing.plannedAmount || 0) - Number(existing.paidAmount || 0)), 0);

        if (
          reserved + amount >
          Number(payable.outstanding) + 0.01
        ) {
          return jsonError(
            `Tagihan ${payable.invoiceNumber} sudah memiliki rencana pembayaran sebesar ${reserved.toLocaleString("id-ID")}. Sisa yang belum dijadwalkan tidak mencukupi.`
          );
        }

        const outlet = resolvePayableOutlet(payable);

        prepared.push({
          paymentNote,
          payableId,

          sourceType: "PAYABLE",

          supplierName:
            payable.supplier?.name || "Supplier",

          description:
            `Pembayaran tagihan ${payable.invoiceNumber}`,

          referenceNumber:
            payable.purchase?.number ||
            payable.outletPurchase?.number ||
            payable.invoiceNumber,

          invoiceDate: payable.invoiceDate,
          dueDate: payable.dueDate,

          outletId: outlet.outletId,
          outletName: outlet.outletName,

          plannedAmount: amount,
          status: "PLANNED",
        });
      } else {
        // =================================================
        // ITEM MANUAL
        // =================================================

        const supplierName = String(
          item.supplierName || ""
        ).trim();

        const description = String(
          item.description || ""
        ).trim();

        if (!supplierName || !description) {
          return jsonError(
            "Nama penerima dan keterangan wajib diisi untuk item manual."
          );
        }

        const invoiceDate = optionalDate(item.invoiceDate);
        const dueDate = optionalDate(item.dueDate);

        const outletId = optionalOutletId(item.outletId);

        const outletName = String(
          item.outletName || ""
        )
          .trim()
          .slice(0, 160);

        prepared.push({
          paymentNote,
          sourceType: "MANUAL",

          supplierName: supplierName.slice(0, 160),

          description: description.slice(0, 500),

          referenceNumber:
            String(item.referenceNumber || "")
              .trim()
              .slice(0, 100) || null,

          invoiceDate,
          dueDate,

          outletId,
          outletName: outletName || null,

          plannedAmount: amount,
          status: "PLANNED",
        });
      }
    }

    // =================================================
    // BUAT RENCANA PEMBAYARAN
    // =================================================

    const plan = await prisma.dailyPaymentPlan.create({
      data: {
        planDate,

        title: String(
          body.title || "Rencana Pembayaran Harian"
        )
          .trim()
          .slice(0, 160),

        note:
          String(body.note || "")
            .trim()
            .slice(0, 1000) || null,

        createdBy: user.id,
        status: "DRAFT",

        items: {
          create: prepared,
        },
      },

      include: {
        items: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        plan,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("FINANCE DAILY PAYMENT POST:", error);

    return jsonError(
      error instanceof Error
        ? error.message
        : "Gagal menyimpan rencana pembayaran.",
      500
    );
  }
}

// =====================================================
// PATCH
// =====================================================

export async function PATCH(req: NextRequest) {
  const user = await currentUser();

  if (!user) {
    return jsonError("Akses hanya untuk Admin dan Finance.", 403);
  }

  try {
    const body = await req.json();

    if (body.action === "update-plan-note") {
      const id = Number(body.planId);
      if (!Number.isInteger(id) || id <= 0 || typeof body.note !== "string") {
        return jsonError("Catatan atau pengajuan tidak valid.");
      }
      const plan = await prisma.dailyPaymentPlan.findUnique({ where: { id } });
      if (!plan) return jsonError("Rencana pembayaran tidak ditemukan.", 404);
      if (plan.status === "CANCELLED") return jsonError("Pengajuan yang dibatalkan tidak dapat diubah.");
      const updated = await prisma.dailyPaymentPlan.update({
        where: { id },
        data: { note: body.note.trim().slice(0, 1000) || null },
      });
      return NextResponse.json({ success: true, item: updated });
    }

    // =================================================
    // UPDATE KET
    // KET DISIMPAN TERPISAH DARI DESCRIPTION / PRODUK
    // =================================================

    if (body.action === "update-ket") {
      const id = Number(body.itemId);

      if (!Number.isInteger(id) || id <= 0) {
        return jsonError("Item rencana pembayaran tidak valid.");
      }

      if (typeof body.ket !== "string") {
        return jsonError("Keterangan tidak valid.");
      }

      const item =
        await prisma.dailyPaymentPlanItem.findUnique({
          where: { id },
          include: {
            plan: {
              select: {
                id: true,
                status: true,
              },
            },
          },
        });

      if (!item) {
        return jsonError(
          "Item rencana pembayaran tidak ditemukan.",
          404
        );
      }

      if (item.plan.status === "CANCELLED") {
        return jsonError(
          "Keterangan pada rencana yang sudah dibatalkan tidak dapat diubah."
        );
      }

      const ket = body.ket.trim().slice(0, 500);

      // Hanya paymentNote yang diubah.
      // supplierName, description, referenceNumber,
      // payableId, dan plannedAmount tetap tidak berubah.
      const updated =
        await prisma.dailyPaymentPlanItem.update({
          where: { id },
          data: {
            paymentNote: ket || null,
          },
        });

      return NextResponse.json({
        success: true,
        message: "Keterangan berhasil disimpan.",
        item: updated,
      });
    }

    // =================================================
    // APPROVE PLAN
    // =================================================

    if (body.action === "approve-plan") {
      const id = Number(body.planId);

      if (!Number.isInteger(id) || id <= 0) {
        return jsonError("Rencana tidak valid.");
      }

      const plan = await prisma.dailyPaymentPlan.update({
        where: { id },

        data: {
          status: "APPROVED",
          approvedBy: user.id,
          approvedAt: new Date(),
        },

        include: {
          items: true,
        },
      });

      return NextResponse.json({
        success: true,
        plan,
      });
    }

    // Kembalikan realisasi MANUAL ke rencana. Tidak mengubah Purchase Payable.
    if (body.action === "uncheck-manual-paid") {
      const id = Number(body.itemId);
      if (!Number.isInteger(id) || id <= 0) return jsonError("Item tidak valid.");
      const item = await prisma.dailyPaymentPlanItem.findUnique({
        where: { id }, include: { plan: true },
      });
      if (!item) return jsonError("Item tidak ditemukan.", 404);
      if (item.plan.status === "CANCELLED") return jsonError("Rencana sudah dibatalkan.");
      const updated = await prisma.$transaction(async (tx) => {
        if (item.sourceType === "PAYABLE" && item.payableId) {
          const marker = `DAILY_PAYMENT_ITEM:${item.id}`;
          const linked = await tx.payment.findMany({ where: { payableId: item.payableId, status: "PAID", note: marker } });
          const total = linked.reduce((sum, p) => sum + p.amount, 0);
          if (Math.abs(total - Number(item.paidAmount || 0)) > 0.01 || total <= 0) {
            throw new Error("Realisasi lama tidak dapat dipastikan keterkaitannya. Koreksi melalui Purchase Payable terlebih dahulu.");
          }
          const payable = await tx.purchasePayable.findUniqueOrThrow({ where: { id: item.payableId } });
          const paidAmount = Math.max(0, Number(payable.paidAmount) - total);
          const outstanding = Math.max(0, Number(payable.amount) - paidAmount);
          await tx.payment.updateMany({ where: { payableId: item.payableId, status: "PAID", note: marker }, data: { status: "CANCELLED" } });
          await tx.purchasePayable.update({ where: { id: payable.id }, data: { paidAmount, outstanding, status: outstanding <= 0 ? "PAID" : "OUTSTANDING" } });
        }
        return tx.dailyPaymentPlanItem.update({ where: { id }, data: {
          paidAmount: 0, status: "PLANNED", paymentDate: null,
          paymentMethod: null, paymentReference: null,
        } });
      });
      return NextResponse.json({ success: true, item: updated });
    }

    // =================================================
    // MARK MANUAL PAID
    // =================================================

    if (body.action === "mark-manual-paid") {
      const id = Number(body.itemId);
      const amount = Number(body.paidAmount);

      if (
        !Number.isInteger(id) ||
        id <= 0 ||
        !Number.isFinite(amount) ||
        amount <= 0
      ) {
        return jsonError(
          "Data pembayaran tidak valid."
        );
      }

      const item =
        await prisma.dailyPaymentPlanItem.findUnique({
          where: { id },
          include: {
            plan: true,
          },
        });

      if (
        !item
      ) {
        return jsonError(
          "Item rencana tidak ditemukan."
        );
      }

      if (item.plan.status === "CANCELLED") {
        return jsonError(
          "Rencana sudah dibatalkan."
        );
      }

      const nextPaidAmount =
        Number(item.paidAmount || 0) + amount;

      if (
        nextPaidAmount >
        Number(item.plannedAmount) + 0.01
      ) {
        return jsonError(
          "Total realisasi tidak boleh melebihi anggaran item."
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        const fresh = await tx.dailyPaymentPlanItem.findUniqueOrThrow({ where: { id }, include: { plan: true } });
        if (fresh.plan.status === "CANCELLED") throw new Error("Rencana sudah dibatalkan.");
        const next = Number(fresh.paidAmount || 0) + amount;
        if (next > Number(fresh.plannedAmount) + 0.01) throw new Error("Realisasi melebihi anggaran.");
        const date = validDate(body.paymentDate || new Date().toISOString());
        const method = String(body.paymentMethod || "TRANSFER");
        if (fresh.sourceType === "PAYABLE" && fresh.payableId) {
          const payable = await tx.purchasePayable.findUniqueOrThrow({ where: { id: fresh.payableId } });
          if (amount > Number(payable.outstanding) + 0.01) throw new Error("Nominal melebihi sisa hutang.");
          const methods = ["CASH", "TRANSFER", "TRANSFER_FINANCE", "TRANSFER_CREDIT_CARD", "TRANSFER_PETTY_CASH_CENTER", "COD", "CBD"] as const;
          const paymentMethod = methods.find(m => m === method);
          if (!paymentMethod) throw new Error("Metode pembayaran tidak valid.");
          const paidAmount = Number(payable.paidAmount) + amount;
          const outstanding = Math.max(0, Number(payable.amount) - paidAmount);
          await tx.payment.create({ data: {
            number: `DP-${crypto.randomUUID()}`, payableId: payable.id,
            purchaseId: payable.purchaseId, outletPurchaseId: payable.outletPurchaseId,
            supplierId: payable.supplierId, amount, paymentDate: date, method: paymentMethod,
            status: "PAID", note: `DAILY_PAYMENT_ITEM:${id}`,
            referenceNumber: String(body.paymentReference || "").trim().slice(0, 120) || null,
            createdBy: user.id, approvedBy: user.id, approvedAt: new Date(),
          } });
          await tx.purchasePayable.update({ where: { id: payable.id }, data: {
            paidAmount, outstanding, status: outstanding <= 0 ? "PAID" : "OUTSTANDING",
          } });
        }
        return tx.dailyPaymentPlanItem.update({ where: { id }, data: {
          paidAmount: next, status: next >= Number(fresh.plannedAmount) ? "PAID" : "PARTIAL",
          paymentDate: date, paymentMethod: method.slice(0, 60),
          paymentReference: String(body.paymentReference || "").trim().slice(0, 120) || null,
          paymentNote: body.paymentNote !== undefined ? String(body.paymentNote || "").trim().slice(0, 500) || null : fresh.paymentNote,
        } });
      });
      return NextResponse.json({
        success: true,
        item: updated,
      });
    }

    // =================================================
    // CANCEL PLAN
    // =================================================

    if (body.action === "cancel-plan") {
      const id = Number(body.planId);

      const plan =
        await prisma.dailyPaymentPlan.findUnique({
          where: { id },
          include: {
            items: true,
          },
        });

      if (!plan) {
        return jsonError(
          "Rencana tidak ditemukan.",
          404
        );
      }

      if (
        plan.items.some(
          (item: any) =>
            Number(item.paidAmount) > 0
        )
      ) {
        return jsonError(
          "Rencana dengan realisasi pembayaran tidak dapat dibatalkan."
        );
      }

      const updated =
        await prisma.dailyPaymentPlan.update({
          where: { id },
          data: {
            status: "CANCELLED",
          },
        });

      return NextResponse.json({
        success: true,
        plan: updated,
      });
    }

    return jsonError("Aksi tidak dikenali.");
  } catch (error) {
    console.error("FINANCE DAILY PAYMENT PATCH:", error);

    return jsonError(
      error instanceof Error
        ? error.message
        : "Gagal memperbarui rencana pembayaran.",
      500
    );
  }
}

// =====================================================
// DELETE
// =====================================================

/**
 * Payload:
 * { "itemId": 123 } -> hapus satu item
 * { "planId": 123 } -> hapus satu rencana beserta itemnya
 *
 * Tidak menerima itemId dan planId sekaligus.
 */
export async function DELETE(req: NextRequest) {
  const user = await currentUser();

  if (!user) {
    return jsonError(
      "Akses hanya untuk Admin dan Finance.",
      403
    );
  }

  try {
    let body: any = {};

    try {
      body = await req.json();
    } catch {
      body = {};
    }

    const url = new URL(req.url);

    const itemId = Number(
      body.itemId ?? url.searchParams.get("itemId")
    );

    const planId = Number(
      body.planId ?? url.searchParams.get("planId")
    );

    const hasItemId =
      Number.isInteger(itemId) && itemId > 0;

    const hasPlanId =
      Number.isInteger(planId) && planId > 0;

    if (hasItemId === hasPlanId) {
      return jsonError(
        "Tentukan salah satu: itemId atau planId."
      );
    }

    // =================================================
    // HAPUS SATU ITEM
    // =================================================

    if (hasItemId) {
      const item =
        await prisma.dailyPaymentPlanItem.findUnique({
          where: { id: itemId },
          include: {
            plan: {
              select: {
                id: true,
                status: true,
              },
            },
          },
        });

      if (!item) {
        return jsonError(
          "Item rencana pembayaran tidak ditemukan.",
          404
        );
      }

      // Admin dan Finance boleh menghapus rencana, bukan transaksi hutang.
      // Pembayaran Purchase Payable tidak dihapus atau diubah.
      await prisma.$transaction(async (tx: any) => {
        await tx.dailyPaymentPlanItem.delete({
          where: { id: itemId },
        });
      });

      return NextResponse.json({
        success: true,
        message: "Item rencana pembayaran berhasil dihapus.",
        itemId,
        planId: item.planId,
      });
    }

    // =================================================
    // HAPUS SATU RENCANA BESERTA SELURUH ITEM
    // =================================================

    const plan =
      await prisma.dailyPaymentPlan.findUnique({
        where: { id: planId },
        include: {
          items: true,
        },
      });

    if (!plan) {
      return jsonError(
        "Rencana pembayaran tidak ditemukan.",
        404
      );
    }

    // Hanya menghapus rencana harian; transaksi Purchase Payable tetap utuh.
    await prisma.$transaction(async (tx: any) => {
      await tx.dailyPaymentPlanItem.deleteMany({
        where: {
          planId,
        },
      });

      await tx.dailyPaymentPlan.delete({
        where: {
          id: planId,
        },
      });
    });

    return NextResponse.json({
      success: true,
      message:
        "Rencana pembayaran dan seluruh item berhasil dihapus.",
      planId,
    });
  } catch (error) {
    console.error("FINANCE DAILY PAYMENT DELETE:", error);

    return jsonError(
      error instanceof Error
        ? error.message
        : "Gagal menghapus rencana pembayaran.",
      500
    );
  }
}
