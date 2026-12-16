
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  DeliveryStatus,
  DeliveryRequestStatus,
  OutletTransferStatus,
  HistoryType,
} from "@prisma/client";

// ============================================================
// TYPES
// ============================================================

type SessionUser = {
  id: number;
  username: string;
  fullname: string;
  role: string;
  active: boolean;
  outletId: number | null;
};

// ============================================================
// CURRENT USER
//
// Database adalah sumber otoritatif untuk user dan role.
// Tidak menggunakan role dari JSON cookie sebagai fallback.
// ============================================================

async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();

  const sessionCookie =
    cookieStore.get("erp-session") ??
    cookieStore.get("session");

  if (!sessionCookie?.value) {
    return null;
  }

  try {
    const parsed = JSON.parse(sessionCookie.value);

    const userId = Number(
      parsed?.user?.id ??
        parsed?.data?.user?.id ??
        parsed?.data?.id ??
        parsed?.id
    );

    if (!Number.isInteger(userId) || userId <= 0) {
      return null;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        fullname: true,
        role: true,
        active: true,
        outletId: true,
      },
    });

    if (!user) {
      return null;
    }

    return {
      id: user.id,
      username: user.username,
      fullname: user.fullname,
      role: String(user.role ?? ""),
      active: Boolean(user.active),
      outletId: user.outletId ?? null,
    };
  } catch (error) {
    console.error("GET CURRENT USER ERROR:", error);
    return null;
  }
}

// ============================================================
// RESPONSE HELPERS
// ============================================================

function unauthorized(message = "Tidak login") {
  return NextResponse.json(
    { success: false, message },
    { status: 401 }
  );
}

function forbidden(message = "Anda tidak memiliki akses") {
  return NextResponse.json(
    { success: false, message },
    { status: 403 }
  );
}

function badRequest(message: string) {
  return NextResponse.json(
    { success: false, message },
    { status: 400 }
  );
}

// ============================================================
// DOCUMENT PRICE
//
// Sumber harga tunggal:
// DeliveryItem.price
//
// Tidak menggunakan harga master barang sebagai fallback.
// ============================================================

function getDocumentUnitPrice(value: unknown): number {
  const price = Number(value);

  if (!Number.isFinite(price) || price < 0) {
    throw new Error(
      "Harga pada item Delivery tidak valid"
    );
  }

  return price;
}

// ============================================================
// NUMBER COMPARISON
// ============================================================

function isSameQty(a: unknown, b: unknown): boolean {
  const first = Number(a);
  const second = Number(b);

  if (
    !Number.isFinite(first) ||
    !Number.isFinite(second)
  ) {
    return false;
  }

  return Math.abs(first - second) < 0.000001;
}

// ============================================================
// POST RELEASE DELIVERY
// ============================================================

export async function POST(
  req: NextRequest,
  {
    params,
  }: {
    params: Promise<{
      id: string;
    }>;
  }
) {
  try {
    // ========================================================
    // 1. CURRENT USER
    // ========================================================

    const user = await getCurrentUser();

    if (!user) {
      return unauthorized();
    }

    if (!user.active) {
      return forbidden("User tidak aktif");
    }

    // ========================================================
    // 2. ROLE
    // ========================================================

    const role = String(user.role ?? "")
      .trim()
      .toUpperCase();

    const allowedRoles = [
      "ADMIN",
      "MANAGER",
      "GUDANG",
    ];

    if (!allowedRoles.includes(role)) {
      return forbidden(
        "Anda tidak memiliki akses untuk release Delivery"
      );
    }

    // ========================================================
    // 3. PARAMETER
    // ========================================================

    const { id } = await params;

    const deliveryId = Number(
      String(id ?? "").trim()
    );

    if (
      !Number.isInteger(deliveryId) ||
      deliveryId <= 0
    ) {
      return badRequest("ID Delivery tidak valid");
    }

    // ========================================================
    // 4. LOAD DELIVERY
    // ========================================================

    const delivery = await prisma.delivery.findUnique({
      where: {
        id: deliveryId,
      },

      include: {
        outlet: {
          select: {
            id: true,
            code: true,
            name: true,
            active: true,
          },
        },

        items: {
          include: {
            barang: {
              include: {
                stockCards: {
                  where: { warehouse: "MAIN", unitPrice: { gt: 0 } },
                  orderBy: [{ trxDate: "desc" }, { id: "desc" }],
                  take: 1,
                  select: { unitPrice: true },
                },
              },
            },
          },
          orderBy: {
            id: "asc",
          },
        },

        suratJalan: true,

        deliveryRequest: {
          select: {
            id: true,
            number: true,
            status: true,
            outletId: true,
          },
        },
      },
    });

    if (!delivery) {
      return NextResponse.json(
        {
          success: false,
          message: "Delivery tidak ditemukan",
        },
        { status: 404 }
      );
    }

    // ========================================================
    // 5. EARLY STATUS CHECK
    // ========================================================

    if (delivery.status !== DeliveryStatus.DRAFT) {
      return badRequest(
        `Delivery tidak dapat di-release karena status saat ini ${delivery.status}`
      );
    }

    // ========================================================
    // 6. ITEMS
    // ========================================================

    if (!delivery.items || delivery.items.length === 0) {
      return badRequest(
        "Delivery tidak memiliki barang"
      );
    }

    // ========================================================
    // 7. OUTLET
    // ========================================================

    if (!delivery.outletId || !delivery.outlet) {
      return badRequest(
        "Delivery belum memiliki outlet tujuan"
      );
    }

    if (delivery.outlet.active === false) {
      return badRequest(
        "Outlet tujuan tidak aktif"
      );
    }

    // ========================================================
    // 8. TRANSACTION
    // ========================================================

    const result = await prisma.$transaction(
      async (tx) => {
        // ====================================================
        // 8A. RELOAD DELIVERY DI DALAM TRANSACTION
        // ====================================================

        const currentDelivery =
          await tx.delivery.findUnique({
            where: {
              id: deliveryId,
            },

            select: {
              id: true,
              number: true,
              status: true,
              outletId: true,
              deliveryDate: true,
              remarks: true,

              deliveryRequest: {
                select: {
                  id: true,
                  number: true,
                  status: true,
                  outletId: true,
                },
              },

              items: {
                select: {
                  id: true,
                  barangId: true,
                  qty: true,
                  price: true,
                  subtotal: true,
                  note: true,
                  voided: true,

                  barang: {
                    select: {
                      id: true,
                      code: true,
                      name: true,
                      stock: true,
                      purchasePrice: true,
                      sellingPrice: true,
                      hasExpired: true,
                      priceSummary: {
                        select: { lastPrice: true },
                      },
                    },
                  },
                },

                orderBy: {
                  id: "asc",
                },
              },
            },
          });

        if (!currentDelivery) {
          throw new Error(
            "Delivery tidak ditemukan"
          );
        }

        // ====================================================
        // 8B. STATUS RECHECK
        // ====================================================

        if (
          currentDelivery.status !==
          DeliveryStatus.DRAFT
        ) {
          throw new Error(
            `Delivery sudah diproses. Status saat ini ${currentDelivery.status}`
          );
        }

        // ====================================================
        // 8C. OUTLET RECHECK
        // ====================================================

        if (!currentDelivery.outletId) {
          throw new Error(
            "Delivery belum memiliki outlet tujuan"
          );
        }

        const targetOutlet =
          await tx.outlet.findUnique({
            where: {
              id: currentDelivery.outletId,
            },

            select: {
              id: true,
              code: true,
              name: true,
              active: true,
            },
          });

        if (!targetOutlet) {
          throw new Error(
            "Outlet tujuan tidak ditemukan"
          );
        }

        if (targetOutlet.active === false) {
          throw new Error(
            "Outlet tujuan tidak aktif"
          );
        }

        // ====================================================
        // 8D. DELIVERY REQUEST SECURITY
        // ====================================================

        if (currentDelivery.deliveryRequest) {
          if (
            currentDelivery.deliveryRequest.outletId !==
            currentDelivery.outletId
          ) {
            throw new Error(
              "Outlet Delivery tidak sesuai dengan Delivery Request"
            );
          }

          if (
            currentDelivery.deliveryRequest.status !==
            DeliveryRequestStatus.PROCESSING
          ) {
            throw new Error(
              `Delivery Request ${currentDelivery.deliveryRequest.number} tidak dapat diselesaikan karena statusnya ${currentDelivery.deliveryRequest.status}`
            );
          }
        }

        // ====================================================
        // 8E. ACTIVE ITEMS
        // ====================================================

        const activeItems =
          currentDelivery.items
            .filter((item) => item.voided !== true)
            .map((item) => {
              const storedPrice = Number(item.price ?? 0);
              const latestMainStockCost = Number(
                item.barang?.stockCards?.[0]?.unitPrice ?? 0
              );
              // Harga lama yang kosong hanya boleh dipulihkan dari biaya historis
              // stok gudang pusat, bukan harga jual atau master barang.
              const resolvedPrice = storedPrice > 0
                ? storedPrice
                : latestMainStockCost > 0
                  ? latestMainStockCost
                  : storedPrice;

              return { ...item, storedPrice, price: resolvedPrice };
            });

        if (activeItems.length === 0) {
          throw new Error(
            "Tidak ada barang aktif yang dapat di-release"
          );
        }

        // ====================================================
        // 8F. VALIDASI QTY DAN HARGA DOKUMEN
        // ====================================================

        for (const item of activeItems) {
          if (!item.barang) {
            throw new Error(
              `Barang ID ${item.barangId} tidak ditemukan`
            );
          }

          const qty = Number(item.qty);

          if (!Number.isFinite(qty) || qty <= 0) {
            throw new Error(
              `Qty ${item.barang.name} tidak valid`
            );
          }

          // Harga historis dokumen dipertahankan jika tersedia.
          // Untuk data lama yang tersimpan 0, pulihkan dari histori harga
          // barang, lalu harga beli dan harga jual sebagai fallback.
          getDocumentUnitPrice(item.price);

          if (Number(item.storedPrice ?? 0) <= 0 && Number(item.price ?? 0) > 0) {
            await tx.deliveryItem.update({
              where: { id: item.id },
              data: {
                price: Number(item.price),
                subtotal: Number(item.qty) * Number(item.price),
              },
            });
          }
        }

        // ====================================================
        // 8G. ATOMIC RELEASE CLAIM
        //
        // Mencegah dua request release memproses Delivery
        // yang sama secara bersamaan.
        //
        // Jika proses berikutnya gagal, transaction rollback.
        // ====================================================

        const releaseClaim =
          await tx.delivery.updateMany({
            where: {
              id: currentDelivery.id,
              status: DeliveryStatus.DRAFT,
            },

            data: {
              status: DeliveryStatus.RELEASED,
            },
          });

        if (releaseClaim.count !== 1) {
          throw new Error(
            "Delivery sudah diproses oleh request lain"
          );
        }

        // ====================================================
        // TRACKING
        // ====================================================

        const releasedItems: Array<{
          itemId: number;
          barangId: number;
          barang: string;
          qty: number;
          stockBefore: number;
          stockAfter: number;
          unitPrice: number;
          totalValue: number;
        }> = [];

        let totalQty = 0;

        // ====================================================
        // 9. PROCESS ITEMS
        // ====================================================

        for (const item of activeItems) {
          // --------------------------------------------------
          // BARANG
          // --------------------------------------------------

          if (!item.barang) {
            throw new Error(
              `Barang ID ${item.barangId} tidak ditemukan`
            );
          }

          const qty = Number(item.qty);

          totalQty += qty;

          // --------------------------------------------------
          // RELOAD BARANG
          // --------------------------------------------------

          const currentBarang =
            await tx.barang.findUnique({
              where: {
                id: item.barangId,
              },

              select: {
                id: true,
                code: true,
                name: true,
                stock: true,
                purchasePrice: true,
                sellingPrice: true,
                hasExpired: true,
              },
            });

          if (!currentBarang) {
            throw new Error(
              `Barang ${item.barangId} tidak ditemukan`
            );
          }

          // --------------------------------------------------
          // STOCK BEFORE
          // --------------------------------------------------

          const stockBefore = Number(
            currentBarang.stock ?? 0
          );

          if (
            !Number.isFinite(stockBefore) ||
            stockBefore < 0
          ) {
            throw new Error(
              `Stock ${currentBarang.name} tidak valid`
            );
          }

          // --------------------------------------------------
          // STOCK CHECK
          // --------------------------------------------------

          if (stockBefore < qty) {
            throw new Error(
              `Stock ${currentBarang.name} tidak cukup. Stock tersedia ${stockBefore}, kebutuhan ${qty}`
            );
          }

          // --------------------------------------------------
          // STOCK AFTER
          // --------------------------------------------------

          const stockAfter = stockBefore - qty;

          // --------------------------------------------------
          // FEFO
          // --------------------------------------------------

          if (currentBarang.hasExpired === true) {
            const batches =
              await tx.batchStock.findMany({
                where: {
                  barangId: item.barangId,
                  qty: {
                    gt: 0,
                  },
                },

                orderBy: [
                  {
                    expiredDate: "asc",
                  },
                  {
                    id: "asc",
                  },
                ],
              });

            if (!batches || batches.length === 0) {
              throw new Error(
                `Batch stock ${currentBarang.name} tidak ditemukan`
              );
            }

            let remainingQty = qty;
            let totalBatchQty = 0;

            for (const batch of batches) {
              const batchQty = Number(batch.qty ?? 0);

              if (
                Number.isFinite(batchQty) &&
                batchQty > 0
              ) {
                totalBatchQty += batchQty;
              }
            }

            if (totalBatchQty < qty) {
              throw new Error(
                `Batch stock ${currentBarang.name} tidak cukup untuk FEFO`
              );
            }

            for (const batch of batches) {
              if (remainingQty <= 0.000001) {
                break;
              }

              const batchQty = Number(
                batch.qty ?? 0
              );

              if (
                !Number.isFinite(batchQty) ||
                batchQty <= 0
              ) {
                continue;
              }

              const takeQty = Math.min(
                batchQty,
                remainingQty
              );

              await tx.batchStock.update({
                where: {
                  id: batch.id,
                },

                data: {
                  qty: batchQty - takeQty,
                },
              });

              remainingQty -= takeQty;
            }

            if (remainingQty > 0.000001) {
              throw new Error(
                `Gagal mengurangi batch FEFO ${currentBarang.name}`
              );
            }
          }

          // --------------------------------------------------
          // UPDATE BARANG STOCK PUSAT
          // --------------------------------------------------

          const updatedBarang =
            await tx.barang.update({
              where: {
                id: item.barangId,
              },

              data: {
                stock: stockAfter,
              },
            });

          // --------------------------------------------------
          // INVENTORY
          // --------------------------------------------------

          await tx.inventory.upsert({
            where: {
              barangId: item.barangId,
            },

            create: {
              barangId: item.barangId,
              stock: stockAfter,
              availableStock: stockAfter,
              minimumStock: 0,
            },

            update: {
              stock: stockAfter,
              availableStock: stockAfter,
            },
          });

          // --------------------------------------------------
          // DOCUMENT UNIT PRICE
          //
          // HARGA DIAMBIL DARI DeliveryItem.price.
          // --------------------------------------------------

          const safeUnitPrice =
            getDocumentUnitPrice(item.price);

          const totalValue =
            qty * safeUnitPrice;

          // --------------------------------------------------
          // STOCK CARD
          // --------------------------------------------------

          await tx.stockCard.create({
            data: {
              barangId: item.barangId,

              trxDate:
                currentDelivery.deliveryDate,

              trxType: "DELIVERY",

              trxNumber:
                currentDelivery.number,

              referenceId:
                currentDelivery.id,

              warehouse: "MAIN",

              qtyIn: 0,
              qtyOut: qty,

              balance: updatedBarang.stock,

              unitPrice: safeUnitPrice,
              totalValue,

              note:
                currentDelivery.remarks ??
                `Release Delivery ${currentDelivery.number}`,
            },
          });

          // --------------------------------------------------
          // STOCK MUTATION
          // --------------------------------------------------

          await tx.stockMutation.create({
            data: {
              barangId: item.barangId,

              type: "OUT",

              qty,

              stockBefore,
              stockAfter,

              reference: currentDelivery.number,

              description:
                `Release Delivery Order ${currentDelivery.number}`,
            },
          });

          // --------------------------------------------------
          // TRACKING
          // --------------------------------------------------

          releasedItems.push({
            itemId: item.id,
            barangId: item.barangId,
            barang: currentBarang.name,
            qty,
            stockBefore,
            stockAfter,
            unitPrice: safeUnitPrice,
            totalValue,
          });
        }

        // ====================================================
        // 10. TOTAL QTY VALIDATION
        // ====================================================

        if (totalQty <= 0) {
          throw new Error(
            "Tidak ada barang aktif yang dapat di-release"
          );
        }

        // ====================================================
        // 11. UPDATE DELIVERY TOTAL
        //
        // Status sudah diklaim RELEASED di awal transaction.
        // ====================================================

        const releasedDelivery =
          await tx.delivery.update({
            where: {
              id: currentDelivery.id,
            },

            data: {
              status: DeliveryStatus.RELEASED,
              totalQty,
            },

            select: {
              id: true,
              number: true,
              status: true,
              outletId: true,
              deliveryDate: true,
              totalQty: true,
            },
          });

        // ====================================================
        // 12. SURAT JALAN
        // ====================================================

        const suratJalanNumber =
          `SJ-${currentDelivery.number}`;

        let suratJalan =
          await tx.suratJalan.findUnique({
            where: {
              deliveryId: currentDelivery.id,
            },
          });

        if (!suratJalan) {
          suratJalan =
            await tx.suratJalan.create({
              data: {
                deliveryId: currentDelivery.id,
                number: suratJalanNumber,
              },
            });
        }

        // ====================================================
        // 13. OUTLET TRANSFER
        //
        // CENTRAL -> OUTLET
        //
        // Harga transfer wajib mengikuti DeliveryItem.price.
        // OutletStock tidak ditambah saat release.
        // ====================================================

        const transferNumber =
          `TRF-${currentDelivery.number}`;

        let outletTransfer =
          await tx.outletTransfer.findUnique({
            where: {
              number: transferNumber,
            },

            include: {
              items: true,
            },
          });

        // ----------------------------------------------------
        // 13A. CREATE TRANSFER BARU
        // ----------------------------------------------------

        if (!outletTransfer) {
          outletTransfer =
            await tx.outletTransfer.create({
              data: {
                number: transferNumber,

                sourceOutletId: null,

                outletId: currentDelivery.outletId,

                transferDate:
                  currentDelivery.deliveryDate,

                status: OutletTransferStatus.SENT,

                remarks:
                  `Pengiriman dari gudang pusat - ${currentDelivery.number}`,

                items: {
                  create: activeItems.map((item) => ({
                    barangId: item.barangId,

                    qty: Number(item.qty),

                    receivedQty: 0,

                    // Harga asli dari dokumen Delivery.
                    unitPrice:
                      getDocumentUnitPrice(item.price),
                  })),
                },
              },

              include: {
                items: true,
              },
            });
        } else {
          // --------------------------------------------------
          // 13B. TRANSFER SUDAH ADA
          // --------------------------------------------------

          if (
            outletTransfer.status !==
            OutletTransferStatus.DRAFT
          ) {
            throw new Error(
              `Transfer ${transferNumber} sudah berstatus ${outletTransfer.status}. Release dibatalkan agar transaksi transfer yang sudah berjalan tidak ditimpa.`
            );
          }

          // --------------------------------------------------
          // 13C. VALIDASI ITEM TRANSFER DRAFT
          //
          // Jangan mengubah transfer jika daftar barang atau
          // qty berbeda dari dokumen Delivery.
          // --------------------------------------------------

          if (
            outletTransfer.items.length !==
            activeItems.length
          ) {
            throw new Error(
              `Item Transfer ${transferNumber} tidak sesuai dengan item Delivery. Periksa transfer DRAFT tersebut terlebih dahulu.`
            );
          }

          const unmatchedTransferItems = [
            ...outletTransfer.items,
          ];

          const matchedItems: Array<{
            transferItemId: number;
            deliveryItem: (typeof activeItems)[number];
          }> = [];

          for (const deliveryItem of activeItems) {
            const transferIndex =
              unmatchedTransferItems.findIndex(
                (transferItem) =>
                  transferItem.barangId ===
                    deliveryItem.barangId &&
                  isSameQty(
                    transferItem.qty,
                    deliveryItem.qty
                  )
              );

            if (transferIndex < 0) {
              throw new Error(
                `Barang atau qty pada Transfer ${transferNumber} tidak sesuai dengan Delivery. Barang: ${deliveryItem.barang?.name ?? deliveryItem.barangId}.`
              );
            }

            const matchedTransferItem =
              unmatchedTransferItems.splice(
                transferIndex,
                1
              )[0];

            if (
              Number(
                matchedTransferItem.receivedQty ?? 0
              ) > 0
            ) {
              throw new Error(
                `Transfer ${transferNumber} sudah memiliki qty diterima. Transfer tidak boleh ditimpa.`
              );
            }

            matchedItems.push({
              transferItemId: matchedTransferItem.id,
              deliveryItem,
            });
          }

          if (unmatchedTransferItems.length > 0) {
            throw new Error(
              `Terdapat item tambahan pada Transfer ${transferNumber} yang tidak terdapat pada Delivery.`
            );
          }

          // --------------------------------------------------
          // 13D. SINKRONISASI HARGA TRANSFER
          //
          // Ini perbaikan utama:
          // unitPrice transfer DRAFT diperbarui berdasarkan
          // DeliveryItem.price, bukan harga master barang.
          // --------------------------------------------------

          for (const matched of matchedItems) {
            const unitPrice =
              getDocumentUnitPrice(
                matched.deliveryItem.price
              );

            await tx.outletTransferItem.update({
              where: {
                id: matched.transferItemId,
              },

              data: {
                unitPrice,
              },
            });
          }

          // --------------------------------------------------
          // 13E. UBAH TRANSFER MENJADI SENT
          // --------------------------------------------------

          outletTransfer =
            await tx.outletTransfer.update({
              where: {
                id: outletTransfer.id,
              },

              data: {
                status: OutletTransferStatus.SENT,

                transferDate:
                  currentDelivery.deliveryDate,

                remarks:
                  `Pengiriman dari gudang pusat - ${currentDelivery.number}`,
              },

              include: {
                items: true,
              },
            });
        }

        // ====================================================
        // 14. DELIVERY REQUEST -> PROCESSING
        // Request baru selesai setelah seluruh qty transfer diterima outlet.
        // ====================================================

        let completedDeliveryRequest:
          | {
              id: number;
              number: string;
              status: DeliveryRequestStatus;
            }
          | null = null;

        if (currentDelivery.deliveryRequest) {
          const updatedRequest =
            await tx.deliveryRequest.update({
              where: {
                id: currentDelivery.deliveryRequest.id,
              },

              data: {
                status:
                  DeliveryRequestStatus.PROCESSING,
              },

              select: {
                id: true,
                number: true,
                status: true,
              },
            });

          completedDeliveryRequest = updatedRequest;
        }

        // ====================================================
        // 15. HISTORY
        // ====================================================

        await tx.history.create({
          data: {
            transactionType: HistoryType.DELIVERY,

            userId: user.id,

            referenceNumber:
              currentDelivery.number,

            description:
              currentDelivery.deliveryRequest
                ? `Release Delivery ${currentDelivery.number} dari Delivery Request ${currentDelivery.deliveryRequest.number}. Stock pusat berkurang dan transfer dikirim ke outlet ${targetOutlet.name}.`
                : `Release Delivery ${currentDelivery.number}. Stock pusat berkurang dan transfer dikirim ke outlet ${targetOutlet.name}.`,
          },
        });

        // ====================================================
        // 16. RESULT
        // ====================================================

        return {
          delivery: releasedDelivery,

          outlet: {
            id: targetOutlet.id,
            code: targetOutlet.code,
            name: targetOutlet.name,
          },

          suratJalan: {
            id: suratJalan.id,
            number: suratJalan.number,
          },

          outletTransfer: {
            id: outletTransfer.id,
            number: outletTransfer.number,
            status: outletTransfer.status,
          },

          deliveryRequest:
            completedDeliveryRequest,

          totalQty,

          releasedItems,
        };
      }
    );

    // ========================================================
    // 17. NOTIFICATION
    //
    // Kegagalan notifikasi tidak membatalkan release.
    // ========================================================

    try {
      const recipientUsers =
        await prisma.user.findMany({
          where: {
            active: true,
            outletId: result.outlet.id,
            id: {
              not: user.id,
            },
          },

          select: {
            id: true,
          },
        });

      if (recipientUsers.length > 0) {
        await prisma.notificationEvent.createMany({
          data: recipientUsers.map((recipient) => ({
            userId: recipient.id,

            actorId: user.id,

            type: "DELIVERY_RELEASED",

            title: "Pengiriman dari Pusat Dilepas",

            message:
              `Delivery ${result.delivery.number} telah dilepas dari gudang pusat menuju ${result.outlet.name}. Transfer ${result.outletTransfer.number} siap diterima.`,

            // Halaman detail Surat Jalan memakai Delivery ID sebagai parameter
            // untuk mengambil relasi Delivery + SuratJalan yang benar.
            link:
              `/surat-jalan/${result.delivery.id}`,

            transferId:
              result.outletTransfer.id,
          })),
        });
      }
    } catch (notificationError) {
      console.error(
        "DELIVERY RELEASE NOTIFICATION ERROR:",
        notificationError
      );
    }

    // ========================================================
    // 18. SUCCESS RESPONSE
    // ========================================================

    return NextResponse.json({
      success: true,

      message: result.deliveryRequest
        ? `Delivery ${result.delivery.number} berhasil di-release dan Delivery Request ${result.deliveryRequest.number} selesai`
        : `Delivery ${result.delivery.number} berhasil di-release`,

      data: {
        deliveryId: result.delivery.id,

        deliveryNumber:
          result.delivery.number,

        deliveryStatus:
          result.delivery.status,

        totalQty: result.totalQty,

        outlet: result.outlet,

        suratJalan: result.suratJalan,

        outletTransfer:
          result.outletTransfer,

        deliveryRequest:
          result.deliveryRequest,

        releasedItems:
          result.releasedItems,
      },
    });
  } catch (error: any) {
    // ========================================================
    // ERROR LOG
    // ========================================================

    console.error(
      "RELEASE DELIVERY ERROR:",
      error
    );

    const message =
      error instanceof Error
        ? error.message
        : "Gagal release Delivery";

    // ========================================================
    // BUSINESS ERROR
    // ========================================================

    const businessPatterns = [
      "Delivery tidak ditemukan",
      "Delivery sudah diproses",
      "Delivery tidak dapat",
      "Delivery tidak memiliki",
      "Delivery belum",
      "Outlet tujuan",
      "Outlet Delivery",
      "Delivery Request",
      "Stock ",
      "Barang ",
      "Qty ",
      "Batch ",
      "Gagal mengurangi batch",
      "Tidak ada barang aktif",
      "Harga pada item Delivery",
      "Transfer ",
      "Terdapat item",
      "User",
    ];

    const isBusinessError =
      businessPatterns.some((pattern) =>
        message.startsWith(pattern)
      );

    return NextResponse.json(
      {
        success: false,
        message,
      },

      {
        status: isBusinessError ? 400 : 500,
      }
    );
  }
}
