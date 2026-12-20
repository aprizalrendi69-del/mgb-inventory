import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

type CurrentUser = {
  id: number;
  username?: string | null;
  fullname?: string | null;
  role?: string | null;
  outletId?: number | null;
};

type NotificationBody = {
  mentionId?: number | string;
  notificationId?: number | string;
};

type NotificationType =
  | "PURCHASE"
  | "TRANSFER"
  | "PAYABLE_REMINDER"
  | "EVENT";

// =========================================================
// CURRENT USER
// =========================================================

async function getCurrentUser(): Promise<CurrentUser | null> {
  const cookieStore = await cookies();

  const sessionToken =
    cookieStore.get("erp-session")?.value ??
    cookieStore.get("session")?.value;

  if (!sessionToken) return null;

  // SESSION MODEL
  try {
    const session = await prisma.session.findUnique({
      where: { token: sessionToken },
      include: { user: true },
    });

    if (session?.user) {
      return {
        id: session.user.id,
        username: session.user.username,
        fullname: session.user.fullname,
        role: session.user.role,
        outletId: session.user.outletId,
      };
    }
  } catch {
    // Fallback ke cookie JSON.
  }

  // FALLBACK COOKIE JSON
  try {
    const parsed = JSON.parse(sessionToken);

    const userId = Number(
      parsed?.userId ?? parsed?.id ?? parsed?.user?.id
    );

    if (!Number.isFinite(userId) || userId <= 0) {
      return null;
    }

    return await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        fullname: true,
        role: true,
        outletId: true,
      },
    });
  } catch {
    return null;
  }
}

// =========================================================
// HELPERS
// =========================================================

function formatNotificationMessage(
  comment: string,
  fallback = "Anda disebut dalam komentar."
) {
  const clean = String(comment ?? "").trim();
  return clean || fallback;
}

function parsePositiveId(value: unknown): number | null {
  const id = Number(value);

  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  return id;
}

function getNotificationId(
  body: NotificationBody
): number | string | undefined {
  return body.notificationId ?? body.mentionId;
}

function getNotificationTypeAndId(
  value: number | string
): {
  type: NotificationType;
  id: number;
} | null {
  if (typeof value === "string") {
    if (value.startsWith("event-notification-")) {
      const id = parsePositiveId(
        value.replace("event-notification-", "")
      );

      return id ? { type: "EVENT", id } : null;
    }

    if (value.startsWith("purchase-comment-mention-")) {
      const id = parsePositiveId(
        value.replace("purchase-comment-mention-", "")
      );

      return id ? { type: "PURCHASE", id } : null;
    }

    if (value.startsWith("transfer-comment-mention-")) {
      const id = parsePositiveId(
        value.replace("transfer-comment-mention-", "")
      );

      return id ? { type: "TRANSFER", id } : null;
    }

    if (value.startsWith("payable-reminder-")) {
      const id = parsePositiveId(
        value.replace("payable-reminder-", "")
      );

      return id ? { type: "PAYABLE_REMINDER", id } : null;
    }
  }

  // ID numerik tanpa prefix dianggap purchase mention
  // untuk kompatibilitas dengan frontend lama.
  const id = parsePositiveId(value);

  return id ? { type: "PURCHASE", id } : null;
}

// =========================================================
// NEW: RESOLVE PURCHASE PAYMENT NOTIFICATION LINK
//
// Purchase Pusat:
//   /purchase/{id}
//
// Purchase Outlet:
//   /outlet/purchase/{id}
//
// Pengingat pembayaran tidak lagi diarahkan ke
// halaman daftar Purchase Payable apabila ID sumber ada.
// =========================================================

function getPurchasePaymentLink(
  purchaseId?: number | null,
  outletPurchaseId?: number | null
): string {
  if (outletPurchaseId && outletPurchaseId > 0) {
    return `/outlet/purchase/${outletPurchaseId}`;
  }

  if (purchaseId && purchaseId > 0) {
    return `/purchase/${purchaseId}`;
  }

  // Fallback apabila dokumen sumber tidak tersedia.
  return "/purchase-payable";
}

// =========================================================
// NEW: RESOLVE PAYABLE EVENT LINK
//
// Mendukung notifikasi lama yang masih menggunakan
// link /purchase-payable?payableId=...
// =========================================================

async function resolvePayableEventLink(event: {
  type: string;
  link: string | null;
  message: string;
  outletPurchaseId: number | null;
}): Promise<string> {
  const link = String(event.link ?? "").trim();
  const match = link.match(/[?&]payableId=(\d+)(?:[&#]|$)/i);
  if (match && parsePositiveId(match[1])) {
    return `/purchase-payable?payableId=${match[1]}`;
  }
  const outletMatch = link.match(/[?&]outletPurchaseId=(\d+)(?:[&#]|$)/i)
    || link.match(/^\/outlet\/purchase\/(\d+)(?:[/?#]|$)/i);
  const outletId = event.outletPurchaseId || (outletMatch ? parsePositiveId(outletMatch[1]) : null);
  const centralMatch = link.match(/^\/purchase\/(\d+)(?:[/?#]|$)/i);
  const centralId = centralMatch ? parsePositiveId(centralMatch[1]) : null;
  if (outletId || centralId) {
    const payable = await prisma.purchasePayable.findFirst({
      where: outletId ? { outletPurchaseId: outletId } : { purchaseId: centralId! },
      select: { id: true }, orderBy: { id: "desc" },
    });
    if (payable) return `/purchase-payable?payableId=${payable.id}`;
  }
  const parts = String(event.message ?? "").split(" • ");
  const centralNumber = String(event.message ?? "").match(/^Purchase Pusat (.+?) dari /)?.[1];
  const number = centralNumber || (parts.length >= 2 ? parts[1].trim() : "");
  if (number && !outletId) {
    const purchase = await prisma.purchase.findUnique({ where: { number }, select: { id: true } });
    if (purchase) {
      const payable = await prisma.purchasePayable.findFirst({
        where: { purchaseId: purchase.id }, select: { id: true }, orderBy: { id: "desc" },
      });
      if (payable) return `/purchase-payable?payableId=${payable.id}`;
    }
  }
  return link.startsWith("/purchase-payable") ? link : "/purchase-payable";
}

async function resolvePayableReminderLink(event: {
  type: string;
  link: string | null;
  message: string;
  outletPurchaseId: number | null;
}): Promise<string> {
  const eventLink = String(event.link ?? "").trim();

  // PRIORITAS 1:
  // Purchase Outlet dari relasi langsung.
  if (event.outletPurchaseId) {
    return `/outlet/purchase/${event.outletPurchaseId}`;
  }

  // PRIORITAS 2:
  // Link yang sudah mengarah ke detail Purchase Outlet.
  const outletMatch = eventLink.match(
    /^\/outlet\/purchase\/(\d+)(?:[/?#]|$)/i
  );

  if (outletMatch) {
    return `/outlet/purchase/${outletMatch[1]}`;
  }

  // PRIORITAS 3:
  // Link yang sudah mengarah ke detail Purchase Pusat.
  const centralMatch = eventLink.match(
    /^\/purchase\/(\d+)(?:[/?#]|$)/i
  );

  if (centralMatch) {
    return `/purchase/${centralMatch[1]}`;
  }

  // PRIORITAS 4:
  // Cari dokumen sumber melalui payableId.
  const payableMatch = eventLink.match(
    /[?&]payableId=(\d+)/i
  );

  if (payableMatch) {
    const payableId = parsePositiveId(payableMatch[1]);

    if (payableId) {
      const payable = await prisma.purchasePayable.findUnique({
        where: { id: payableId },
        select: {
          purchaseId: true,
          outletPurchaseId: true,
        },
      });

      if (payable) {
        return getPurchasePaymentLink(
          payable.purchaseId,
          payable.outletPurchaseId
        );
      }
    }
  }

  // PRIORITAS 5:
  // Kompatibilitas notifikasi lama yang tidak menyimpan payableId
  // maupun purchaseId. Notifikasi pusat dari proses pembayaran awal
  // memuat nomor PO di dalam kalimat, bukan format "• PO-...".
  const messageText = `${String(event.title ?? "")} ${String(event.message ?? "")}`;
  const parts = String(event.message ?? "").split("•");
  const legacyNumber = parts.length >= 2 ? parts[1].trim() : "";
  const purchaseNumber =
    legacyNumber ||
    messageText.match(/\bPO[-/]?[A-Z0-9._/-]+\b/i)?.[0] ||
    messageText.match(/\bPurchase\s+Pusat\s+([A-Z0-9._/-]+)\b/i)?.[1] ||
    "";

  if (purchaseNumber) {
    const sourcePurchase = await prisma.purchase.findUnique({
      where: { number: purchaseNumber },
      select: { id: true },
    });

    if (sourcePurchase?.id) {
      return `/purchase/${sourcePurchase.id}`;
    }
  }

  // Fallback jika dokumen sumber tidak ditemukan.
  if (payableMatch) {
    return `/purchase-payable?payableId=${payableMatch[1]}`;
  }

  return "/purchase-payable";
}

async function getUnreadCount(userId: number): Promise<number> {
  const [
    unreadPurchaseCount,
    unreadTransferCount,
    unreadPayableCount,
    unreadEventCount,
  ] = await Promise.all([
    prisma.purchaseCommentMention.count({
      where: {
        userId,
        hiddenAt: null,
        readAt: null,
      },
    }),
    prisma.outletTransferCommentMention.count({
      where: {
        userId,
        hiddenAt: null,
        readAt: null,
      },
    }),
    prisma.payableReminderLog.count({
      where: {
        userId,
        hiddenAt: null,
        readAt: null,
      },
    }),
    prisma.notificationEvent.count({
      where: {
        userId,
        hiddenAt: null,
        readAt: null,
      },
    }),
  ]);

  return (
    unreadPurchaseCount +
    unreadTransferCount +
    unreadPayableCount +
    unreadEventCount
  );
}

function unauthorizedResponse() {
  return NextResponse.json(
    {
      ok: false,
      message: "Unauthorized",
    },
    { status: 401 }
  );
}

// =========================================================
// GET NOTIFICATIONS
//
// Menggabungkan:
// 1. PurchaseCommentMention
// 2. OutletTransferCommentMention
// 3. PayableReminderLog
// 4. NotificationEvent
//
// Tidak menggunakan batas jumlah notifikasi.
// =========================================================

export async function GET() {
  try {
    const currentUser = await getCurrentUser();

    if (!currentUser) {
      return unauthorizedResponse();
    }

    const [
      purchaseMentions,
      transferMentions,
      payableReminders,
      eventNotifications,
    ] = await Promise.all([
      // -----------------------------------------------------
      // PURCHASE COMMENT MENTIONS
      // -----------------------------------------------------

      prisma.purchaseCommentMention.findMany({
        where: {
          userId: currentUser.id,
          hiddenAt: null,
        },
        orderBy: {
          createdAt: "desc",
        },
        select: {
          id: true,
          userId: true,
          createdAt: true,
          readAt: true,
          comment: {
            select: {
              id: true,
              comment: true,
              createdAt: true,
              userId: true,
              user: {
                select: {
                  id: true,
                  fullname: true,
                  username: true,
                },
              },
              purchaseId: true,
              outletPurchaseId: true,
              purchase: {
                select: {
                  id: true,
                  purchaseDate: true,
                  status: true,
                  paymentMethod: true,
                  total: true,
                },
              },
              outletPurchase: {
                select: {
                  id: true,
                  outlet: {
                    select: {
                      id: true,
                      name: true,
                    },
                  },
                },
              },
            },
          },
        },
      }),

      // -----------------------------------------------------
      // OUTLET TRANSFER COMMENT MENTIONS
      // -----------------------------------------------------

      prisma.outletTransferCommentMention.findMany({
        where: {
          userId: currentUser.id,
          hiddenAt: null,
        },
        orderBy: {
          createdAt: "desc",
        },
        select: {
          id: true,
          userId: true,
          createdAt: true,
          readAt: true,
          comment: {
            select: {
              id: true,
              comment: true,
              createdAt: true,
              userId: true,
              user: {
                select: {
                  id: true,
                  fullname: true,
                  username: true,
                },
              },
              transferId: true,
              transfer: {
                select: {
                  id: true,
                  number: true,
                  transferDate: true,
                  status: true,
                  sourceOutlet: {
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
                },
              },
            },
          },
        },
      }),

      // -----------------------------------------------------
      // PAYABLE REMINDERS
      // -----------------------------------------------------

      prisma.payableReminderLog.findMany({
        where: {
          userId: currentUser.id,
          hiddenAt: null,
        },
        orderBy: {
          createdAt: "desc",
        },
        select: {
          id: true,
          stage: true,
          supplierName: true,
          invoiceNumber: true,
          outstanding: true,
          dueDate: true,
          source: true,
          message: true,
          createdAt: true,
          readAt: true,
          whatsappStatus: true,
          payable: {
            select: {
              id: true,
              purchaseId: true,
              outletPurchaseId: true,
            },
          },
        },
      }),

      // -----------------------------------------------------
      // NOTIFICATION EVENTS
      // -----------------------------------------------------

      prisma.notificationEvent.findMany({
        where: {
          userId: currentUser.id,
          hiddenAt: null,
        },
        orderBy: {
          createdAt: "desc",
        },
      }),
    ]);

    // =======================================================
    // TRANSFORM PURCHASE NOTIFICATIONS
    // =======================================================

    const purchaseNotifications = purchaseMentions.map(
      (mention) => {
        const comment = mention.comment;

        const actorName =
          comment.user?.fullname ||
          comment.user?.username ||
          "User";

        const isOutletPurchase = Boolean(
          comment.outletPurchaseId
        );

        const purchase = comment.purchase;
        const outletPurchase = comment.outletPurchase;

        let context = "Purchase";

        if (isOutletPurchase) {
          context = outletPurchase?.outlet?.name
            ? `Purchase Outlet • ${outletPurchase.outlet.name}`
            : "Purchase Outlet";
        } else if (purchase) {
          context = "Purchase Pusat";
        }

        let link = "/purchase";

        if (outletPurchase?.id) {
          link = `/outlet/purchase/${outletPurchase.id}`;
        } else if (purchase?.id) {
          link = `/purchase/${purchase.id}`;
        }

        return {
          id: `purchase-comment-mention-${mention.id}`,
          mentionId: mention.id,
          type: "PURCHASE_COMMENT_MENTION",
          title: `${actorName} menyebut Anda`,
          message: formatNotificationMessage(
            comment.comment,
            "Anda disebut dalam komentar purchase."
          ),
          description: context,
          createdAt: mention.createdAt,
          read: Boolean(mention.readAt),
          readAt: mention.readAt,
          commentId: comment.id,
          purchaseId: comment.purchaseId,
          outletPurchaseId: comment.outletPurchaseId,
          link,
          actor: {
            id: comment.user?.id ?? comment.userId,
            fullname: comment.user?.fullname ?? null,
            username: comment.user?.username ?? null,
          },
          purchase: purchase
            ? {
                id: purchase.id,
                purchaseDate: purchase.purchaseDate,
                status: purchase.status,
                paymentMethod: purchase.paymentMethod,
                total: purchase.total,
              }
            : null,
          outletPurchase: outletPurchase
            ? {
                id: outletPurchase.id,
                outlet: outletPurchase.outlet,
              }
            : null,
          meta: {
            context,
            source: "PURCHASE_COMMENT_MENTION",
          },
        };
      }
    );

    // =======================================================
    // TRANSFORM TRANSFER NOTIFICATIONS
    // =======================================================

    const transferNotifications = transferMentions.map(
      (mention) => {
        const comment = mention.comment;
        const transfer = comment.transfer;

        const actorName =
          comment.user?.fullname ||
          comment.user?.username ||
          "User";

        const transferNumber =
          transfer?.number ||
          `TRANSFER-${comment.transferId}`;

        let context = `Transfer • ${transferNumber}`;

        if (
          transfer?.sourceOutlet?.name &&
          transfer?.outlet?.name
        ) {
          context =
            `Transfer • ${transferNumber} • ` +
            `${transfer.sourceOutlet.name} → ${transfer.outlet.name}`;
        } else if (transfer?.outlet?.name) {
          context =
            `Transfer • ${transferNumber} • ${transfer.outlet.name}`;
        }

        return {
          id: `transfer-comment-mention-${mention.id}`,
          mentionId: mention.id,
          type: "TRANSFER_COMMENT_MENTION",
          title: `${actorName} menyebut Anda`,
          message: formatNotificationMessage(
            comment.comment,
            "Anda disebut dalam komentar transfer."
          ),
          description: context,
          createdAt: mention.createdAt,
          read: Boolean(mention.readAt),
          readAt: mention.readAt,
          commentId: comment.id,
          transferId: comment.transferId,
          transferNumber,
          link: `/outlet/barang-masuk/TRANSFER-${comment.transferId}`,
          actor: {
            id: comment.user?.id ?? comment.userId,
            fullname: comment.user?.fullname ?? null,
            username: comment.user?.username ?? null,
          },
          transfer: transfer
            ? {
                id: transfer.id,
                number: transfer.number,
                transferDate: transfer.transferDate,
                status: transfer.status,
              }
            : {
                id: comment.transferId,
                number: transferNumber,
                transferDate: null,
                status: null,
              },
          meta: {
            context,
            source: "OUTLET_TRANSFER_COMMENT_MENTION",
            sourceOutlet: transfer?.sourceOutlet
              ? {
                  id: transfer.sourceOutlet.id,
                  name: transfer.sourceOutlet.name,
                }
              : null,
            destinationOutlet: transfer?.outlet
              ? {
                  id: transfer.outlet.id,
                  name: transfer.outlet.name,
                }
              : null,
          },
        };
      }
    );

    // =======================================================
    // TRANSFORM PAYABLE REMINDERS
    //
    // REVISI:
    // Pengingat pembayaran Purchase Pusat:
    //   /purchase/{purchaseId}
    //
    // Pengingat pembayaran Purchase Outlet:
    //   /outlet/purchase/{outletPurchaseId}
    // =======================================================

    const payableReminderNotifications =
      payableReminders.map((reminder) => ({
        id: `payable-reminder-${reminder.id}`,
        mentionId: reminder.id,
        type: "PAYABLE_REMINDER",
        title:
          reminder.stage === "OVERDUE"
            ? "Hutang terlambat dibayar"
            : reminder.stage === "DUE"
              ? "Hutang jatuh tempo hari ini"
              : `Pengingat pembayaran hutang ${reminder.stage}`,
        message: reminder.message,
        description:
          `${reminder.supplierName} • ${reminder.invoiceNumber}`,
        createdAt: reminder.createdAt,
        read: Boolean(reminder.readAt),
        readAt: reminder.readAt,

        // NEW: Langsung menuju detail PO sumber.
        link: getPurchasePaymentLink(
          reminder.payable?.purchaseId,
          reminder.payable?.outletPurchaseId
        ),

        purchaseId: reminder.payable?.purchaseId ?? null,
        outletPurchaseId:
          reminder.payable?.outletPurchaseId ?? null,
        meta: {
          source: "PAYABLE_REMINDER",
          reminderId: reminder.id,
          payableId: reminder.payable?.id ?? null,
          purchaseId: reminder.payable?.purchaseId ?? null,
          outletPurchaseId:
            reminder.payable?.outletPurchaseId ?? null,
          stage: reminder.stage,
          outstanding: reminder.outstanding,
          dueDate: reminder.dueDate,
          outletOrSource: reminder.source,
          whatsappStatus: reminder.whatsappStatus,
        },
      }));

    // =======================================================
    // TRANSFORM EVENT NOTIFICATIONS
    // =======================================================

    const eventNotificationItems = await Promise.all(
      eventNotifications.map(async (event) => {
        let resolvedTransferId = event.transferId;
        let resolvedLink = event.link;

        const storedEventType = String(event.type ?? "").toUpperCase();
        // Kompatibilitas pembayaran pusat lama yang tersimpan sebagai reminder.
        const legacyPayment = storedEventType === "PAYABLE_REMINDER" &&
          /^(Hutang Purchase Pusat Lunas|Pembayaran Hutang Purchase Pusat)$/i.test(event.title ?? "");
        const eventType = legacyPayment ? "PAYABLE_PAYMENT" : storedEventType;

        // ---------------------------------------------------
        // PURCHASE OUTLET APPROVED
        //
        // Purchase Outlet yang sudah disetujui harus membuka:
        // /outlet/barang-masuk/PURCHASE-{id}
        //
        // Hanya berlaku untuk event persetujuan Purchase.
        // ---------------------------------------------------

        const isOutletPurchaseApproval =
          Boolean(event.outletPurchaseId) &&
          eventType.includes("PURCHASE") &&
          (
            eventType.includes("APPROV") ||
            eventType.includes("APPROVE")
          );

        if (isOutletPurchaseApproval) {
          resolvedLink =
            `/outlet/barang-masuk/PURCHASE-${event.outletPurchaseId}`;
        }

        // ---------------------------------------------------
        // PAYABLE PAYMENT
        //
        // Notifikasi pembayaran hutang membuka PO sumber.
        // ---------------------------------------------------

        if (eventType === "PAYABLE_PAYMENT" || eventType === "PAYABLE_SETTLEMENT") {
          resolvedLink = await resolvePayableEventLink(event);
        }

        // ---------------------------------------------------
        // DELIVERY RECEIVED
        //
        // Kompatibilitas notifikasi lama yang belum memiliki
        // transferId.
        // ---------------------------------------------------

        if (
          eventType === "DELIVERY_RECEIVED" &&
          !resolvedTransferId
        ) {
          let delivery: {
            id: number;
            number: string;
            outletId: number | null;
          } | null = null;

          const oldSuratJalanMatch = String(
            event.link ?? ""
          ).match(
            /^\/surat-jalan\/(\d+)(?:[/?#]|$)/i
          );

          if (oldSuratJalanMatch) {
            const deliveryId = Number(
              oldSuratJalanMatch[1]
            );

            if (
              Number.isInteger(deliveryId) &&
              deliveryId > 0
            ) {
              delivery = await prisma.delivery.findUnique({
                where: {
                  id: deliveryId,
                },
                select: {
                  id: true,
                  number: true,
                  outletId: true,
                },
              });
            }
          }

          // Fallback kedua: cari nomor Delivery dari pesan.
          if (!delivery) {
            const deliveryNumberMatch = String(
              event.message ?? ""
            ).match(
              /\bDelivery\s+([A-Za-z0-9._/-]+?)(?:\s|\.|,|$)/i
            );

            const deliveryNumber =
              deliveryNumberMatch?.[1]?.trim();

            if (deliveryNumber) {
              delivery = await prisma.delivery.findFirst({
                where: {
                  number: deliveryNumber,
                },
                select: {
                  id: true,
                  number: true,
                  outletId: true,
                },
              });
            }
          }

          if (delivery?.outletId) {
            const linkedTransfer =
              await prisma.outletTransfer.findFirst({
                where: {
                  number: `TRF-${delivery.number}`,
                  outletId: delivery.outletId,
                },
                select: {
                  id: true,
                },
              });

            if (linkedTransfer) {
              resolvedTransferId = linkedTransfer.id;

              resolvedLink =
                `/outlet/barang-masuk/TRANSFER-${linkedTransfer.id}`;
            }
          }
        }

        // ---------------------------------------------------
        // PAYABLE EVENTS
        //
        // REVISI:
        // Semua event terkait hutang diarahkan ke detail PO.
        //
        // Purchase Pusat:
        //   /purchase/{id}
        //
        // Purchase Outlet:
        //   /outlet/purchase/{id}
        //
        // Termasuk notifikasi lama yang sebelumnya membuka
        // halaman Purchase Payable.
        // ---------------------------------------------------

        if (eventType.startsWith("PAYABLE") && eventType !== "PAYABLE_PAYMENT" && eventType !== "PAYABLE_SETTLEMENT") {
          resolvedLink = await resolvePayableReminderLink(event);
        }

        // ---------------------------------------------------
        // RETURN EVENT NOTIFICATION
        // ---------------------------------------------------

        return {
          id: `event-notification-${event.id}`,
          mentionId: `event-notification-${event.id}`,
          notificationId: `event-notification-${event.id}`,
          type: eventType,
          title: event.title,
          message: event.message,
          description: event.message,
          createdAt: event.createdAt,
          read: Boolean(event.readAt),
          readAt: event.readAt,
          link: resolvedLink,
          outletPurchaseId: event.outletPurchaseId,
          transferId: resolvedTransferId,
          meta: {
            source: "NOTIFICATION_EVENT",
            eventType,
          },
          actor: event.actorId
            ? {
                id: event.actorId,
              }
            : null,
        };
      })
    );

    // =======================================================
    // MERGE ALL NOTIFICATIONS
    //
    // Tidak ada pembatas jumlah notifikasi.
    // =======================================================

    const notifications = [
      ...purchaseNotifications,
      ...transferNotifications,
      ...payableReminderNotifications,
      ...eventNotificationItems,
    ].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() -
        new Date(a.createdAt).getTime()
    );

    const unreadCount = await getUnreadCount(
      currentUser.id
    );

    return NextResponse.json({
      ok: true,
      notifications,
      unreadCount,
      total: notifications.length,
    });
  } catch (error) {
    console.error(
      "[GET /api/notifications] Error:",
      error
    );

    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : "Gagal mengambil pemberitahuan.",
        notifications: [],
        unreadCount: 0,
      },
      { status: 500 }
    );
  }
}

// =========================================================
// POST - MARK ONE NOTIFICATION AS READ
// =========================================================

export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser();

    if (!currentUser) {
      return unauthorizedResponse();
    }

    let body: NotificationBody;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          ok: false,
          message: "Body request tidak valid.",
        },
        { status: 400 }
      );
    }

    const rawNotificationId = getNotificationId(body);

    if (
      rawNotificationId === undefined ||
      rawNotificationId === null ||
      rawNotificationId === ""
    ) {
      return NextResponse.json(
        {
          ok: false,
          message: "ID notifikasi wajib diisi.",
        },
        { status: 400 }
      );
    }

    const parsedNotification =
      getNotificationTypeAndId(rawNotificationId);

    if (!parsedNotification) {
      return NextResponse.json(
        {
          ok: false,
          message: "ID notifikasi tidak valid.",
        },
        { status: 400 }
      );
    }

    const { type, id } = parsedNotification;
    const readAt = new Date();

    // =======================================================
    // MARK EVENT NOTIFICATION AS READ
    // =======================================================

    if (type === "EVENT") {
      const existing =
        await prisma.notificationEvent.findFirst({
          where: {
            id,
            userId: currentUser.id,
            hiddenAt: null,
          },
          select: {
            id: true,
            readAt: true,
          },
        });

      if (!existing) {
        return NextResponse.json(
          {
            ok: false,
            message: "Notifikasi event tidak ditemukan.",
          },
          { status: 404 }
        );
      }

      if (!existing.readAt) {
        await prisma.notificationEvent.updateMany({
          where: {
            id,
            userId: currentUser.id,
            hiddenAt: null,
            readAt: null,
          },
          data: {
            readAt,
          },
        });
      }

      const unreadCount = await getUnreadCount(
        currentUser.id
      );

      return NextResponse.json({
        ok: true,
        alreadyRead: Boolean(existing.readAt),
        readAt: existing.readAt ?? readAt,
        notificationId: `event-notification-${id}`,
        notificationType: "EVENT",
        unreadCount,
      });
    }

    // =======================================================
    // MARK PAYABLE REMINDER AS READ
    // =======================================================

    if (type === "PAYABLE_REMINDER") {
      const existing =
        await prisma.payableReminderLog.findFirst({
          where: {
            id,
            userId: currentUser.id,
            hiddenAt: null,
          },
          select: {
            id: true,
            readAt: true,
          },
        });

      if (!existing) {
        return NextResponse.json(
          {
            ok: false,
            message: "Pengingat pembayaran tidak ditemukan.",
          },
          { status: 404 }
        );
      }

      if (!existing.readAt) {
        await prisma.payableReminderLog.updateMany({
          where: {
            id,
            userId: currentUser.id,
            hiddenAt: null,
            readAt: null,
          },
          data: {
            readAt,
          },
        });
      }

      const unreadCount = await getUnreadCount(
        currentUser.id
      );

      return NextResponse.json({
        ok: true,
        alreadyRead: Boolean(existing.readAt),
        readAt: existing.readAt ?? readAt,
        notificationId: `payable-reminder-${id}`,
        notificationType: "PAYABLE_REMINDER",
        unreadCount,
      });
    }

    // =======================================================
    // MARK TRANSFER COMMENT MENTION AS READ
    // =======================================================

    if (type === "TRANSFER") {
      const existing =
        await prisma.outletTransferCommentMention.findFirst({
          where: {
            id,
            userId: currentUser.id,
            hiddenAt: null,
          },
          select: {
            id: true,
            readAt: true,
          },
        });

      if (!existing) {
        return NextResponse.json(
          {
            ok: false,
            message: "Notifikasi transfer tidak ditemukan.",
          },
          { status: 404 }
        );
      }

      if (!existing.readAt) {
        await prisma.outletTransferCommentMention.updateMany({
          where: {
            id,
            userId: currentUser.id,
            hiddenAt: null,
            readAt: null,
          },
          data: {
            readAt,
          },
        });
      }

      const unreadCount = await getUnreadCount(
        currentUser.id
      );

      return NextResponse.json({
        ok: true,
        alreadyRead: Boolean(existing.readAt),
        readAt: existing.readAt ?? readAt,
        mentionId: id,
        notificationId: `transfer-comment-mention-${id}`,
        notificationType: "TRANSFER",
        unreadCount,
      });
    }

    // =======================================================
    // MARK PURCHASE COMMENT MENTION AS READ
    // =======================================================

    const existing =
      await prisma.purchaseCommentMention.findFirst({
        where: {
          id,
          userId: currentUser.id,
          hiddenAt: null,
        },
        select: {
          id: true,
          readAt: true,
        },
      });

    if (!existing) {
      return NextResponse.json(
        {
          ok: false,
          message: "Notifikasi purchase tidak ditemukan.",
        },
        { status: 404 }
      );
    }

    if (!existing.readAt) {
      await prisma.purchaseCommentMention.updateMany({
        where: {
          id,
          userId: currentUser.id,
          hiddenAt: null,
          readAt: null,
        },
        data: {
          readAt,
        },
      });
    }

    const unreadCount = await getUnreadCount(
      currentUser.id
    );

    return NextResponse.json({
      ok: true,
      alreadyRead: Boolean(existing.readAt),
      readAt: existing.readAt ?? readAt,
      mentionId: id,
      notificationId: `purchase-comment-mention-${id}`,
      notificationType: "PURCHASE",
      unreadCount,
    });
  } catch (error) {
    console.error(
      "[POST /api/notifications] Error:",
      error
    );

    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : "Gagal menandai notifikasi sebagai dibaca.",
      },
      { status: 500 }
    );
  }
}

// =========================================================
// DELETE - HIDE ONE OR ALL NOTIFICATIONS
//
// Dengan notificationId:
//   Hanya menyembunyikan satu notifikasi milik user.
//
// Tanpa body:
//   Menyembunyikan semua notifikasi milik user.
//
// Soft-hide:
//   Data dan riwayat tetap tersimpan di database.
// =========================================================

export async function DELETE(request: Request) {
  try {
    const currentUser = await getCurrentUser();

    if (!currentUser) {
      return unauthorizedResponse();
    }

    // -------------------------------------------------------
    // BACA BODY
    // -------------------------------------------------------

    const rawBody = await request.text();

    let body: NotificationBody = {};

    if (rawBody.trim()) {
      try {
        body = JSON.parse(rawBody) as NotificationBody;
      } catch {
        return NextResponse.json(
          {
            ok: false,
            message: "Body request tidak valid.",
          },
          { status: 400 }
        );
      }
    }

    const rawNotificationId = getNotificationId(body);

    // =======================================================
    // DELETE ONE NOTIFICATION
    // =======================================================

    if (
      rawNotificationId !== undefined &&
      rawNotificationId !== null &&
      rawNotificationId !== ""
    ) {
      const parsedNotification =
        getNotificationTypeAndId(rawNotificationId);

      if (!parsedNotification) {
        return NextResponse.json(
          {
            ok: false,
            message: "ID notifikasi tidak valid.",
          },
          { status: 400 }
        );
      }

      const { type, id } = parsedNotification;
      const hiddenAt = new Date();

      let result: { count: number };

      // EVENT
      if (type === "EVENT") {
        result = await prisma.notificationEvent.updateMany({
          where: {
            id,
            userId: currentUser.id,
            hiddenAt: null,
          },
          data: {
            hiddenAt,
          },
        });
      }

      // PAYABLE REMINDER
      else if (type === "PAYABLE_REMINDER") {
        result = await prisma.payableReminderLog.updateMany({
          where: {
            id,
            userId: currentUser.id,
            hiddenAt: null,
          },
          data: {
            hiddenAt,
          },
        });
      }

      // TRANSFER COMMENT MENTION
      else if (type === "TRANSFER") {
        result =
          await prisma.outletTransferCommentMention.updateMany({
            where: {
              id,
              userId: currentUser.id,
              hiddenAt: null,
            },
            data: {
              hiddenAt,
            },
          });
      }

      // PURCHASE COMMENT MENTION
      else {
        result = await prisma.purchaseCommentMention.updateMany({
          where: {
            id,
            userId: currentUser.id,
            hiddenAt: null,
          },
          data: {
            hiddenAt,
          },
        });
      }

      // VALIDASI HASIL
      if (result.count === 0) {
        return NextResponse.json(
          {
            ok: false,
            message:
              "Notifikasi tidak ditemukan atau sudah disembunyikan.",
          },
          { status: 404 }
        );
      }

      return NextResponse.json({
        ok: true,
        hiddenCount: result.count,
        notificationId: rawNotificationId,
        notificationType: type,
        unreadCount: await getUnreadCount(currentUser.id),
        message: "Notifikasi berhasil dihapus.",
      });
    }

    // =======================================================
    // DELETE ALL NOTIFICATIONS
    // =======================================================

    const hiddenAt = new Date();

    const results = await prisma.$transaction([
      prisma.purchaseCommentMention.updateMany({
        where: {
          userId: currentUser.id,
          hiddenAt: null,
        },
        data: {
          hiddenAt,
        },
      }),
      prisma.outletTransferCommentMention.updateMany({
        where: {
          userId: currentUser.id,
          hiddenAt: null,
        },
        data: {
          hiddenAt,
        },
      }),
      prisma.payableReminderLog.updateMany({
        where: {
          userId: currentUser.id,
          hiddenAt: null,
        },
        data: {
          hiddenAt,
        },
      }),
      prisma.notificationEvent.updateMany({
        where: {
          userId: currentUser.id,
          hiddenAt: null,
        },
        data: {
          hiddenAt,
        },
      }),
    ]);

    const hiddenCount = results.reduce(
      (sum, result) => sum + result.count,
      0
    );

    return NextResponse.json({
      ok: true,
      hiddenCount,
      unreadCount: await getUnreadCount(currentUser.id),
      message: "Semua notifikasi berhasil dibersihkan.",
    });
  } catch (error) {
    console.error(
      "[DELETE /api/notifications] Error:",
      error
    );

    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : "Gagal menghapus notifikasi.",
      },
      { status: 500 }
    );
  }
}