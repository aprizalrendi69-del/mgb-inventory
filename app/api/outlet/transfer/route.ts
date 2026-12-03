
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

// =====================================================
// CURRENT USER
// =====================================================
async function getCurrentUser() {
  const cookieStore = await cookies();
  const session =
    cookieStore.get("erp-session") ||
    cookieStore.get("session");

  if (!session?.value) return null;

  const userBySession = await prisma.user.findFirst({
    where: {
      sessions: {
        some: {
          token: session.value,
          expiresAt: { gt: new Date() },
        },
      },
    },
    include: { outlet: true },
  });

  if (userBySession?.active) return userBySession;

  try {
    const sessionData = JSON.parse(session.value);
    const userId = Number(sessionData?.user?.id ?? sessionData?.id);
    if (!Number.isInteger(userId) || userId <= 0) return null;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { outlet: true },
    });
    return user?.active ? user : null;
  } catch {
    return null;
  }
}

function fail(message: string, status = 400) {
  return NextResponse.json({ success: false, message }, { status });
}

function isCentralRole(role: string) {
  return role === "ADMIN" || role === "MANAGER";
}

function parseTransferDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;

  const input = value.trim();
  let year: number;
  let month: number;
  let day: number;

  const isoMatch = input.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  const localMatch = input.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);

  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else if (localMatch) {
    day = Number(localMatch[1]);
    month = Number(localMatch[2]);
    year = Number(localMatch[3]);
  } else {
    return null;
  }

  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return date;
}

// =====================================================
// GET - TRANSFER ANTAR OUTLET
// ADMIN/MANAGER: seluruh transfer antar outlet
// OUTLET_ADMIN: transfer masuk ATAU keluar outlet sendiri
// Transfer pusat (sourceOutletId null) tidak termasuk.
// =====================================================
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("Tidak login", 401);

    const role = String(user.role ?? "").toUpperCase();
    const isOutletAdmin = role === "OUTLET_ADMIN";

    if (!isCentralRole(role) && !isOutletAdmin) {
      return fail("Akses transfer ditolak", 403);
    }

    if (isOutletAdmin && !user.outletId) {
      return fail("User belum terhubung ke outlet", 400);
    }

    const where = isOutletAdmin
      ? {
          sourceOutletId: { not: null },
          OR: [
            { sourceOutletId: Number(user.outletId) },
            { outletId: Number(user.outletId) },
          ],
        }
      : { sourceOutletId: { not: null } };

    const transfers = await prisma.outletTransfer.findMany({
      where,
      include: {
        sourceOutlet: {
          select: { id: true, code: true, name: true, active: true },
        },
        outlet: {
          select: { id: true, code: true, name: true, active: true },
        },
        items: {
          include: {
            barang: {
              select: {
                id: true,
                code: true,
                name: true,
                unit: true,
                source: true,
                purchasePrice: true,
              },
            },
          },
        },
      },
      orderBy: [{ transferDate: "desc" }, { id: "desc" }],
    });

    return NextResponse.json({
      success: true,
      data: transfers.map((transfer) => {
        const totalQty = transfer.items.reduce(
          (sum, item) => sum + Number(item.qty || 0),
          0,
        );

        const totalReceived = transfer.items.reduce(
          (sum, item) => sum + Number(item.receivedQty || 0),
          0,
        );

        let status = transfer.status;

        if (totalReceived > 0 && totalReceived < totalQty) {
          status = "PARTIAL";
        }

        if (totalQty > 0 && totalReceived >= totalQty) {
          status = "RECEIVED";
        }

        const sourceOutlet = transfer.sourceOutlet
          ? {
              id: transfer.sourceOutlet.id,
              code: transfer.sourceOutlet.code,
              name: transfer.sourceOutlet.name,
              active: transfer.sourceOutlet.active,
            }
          : null;

        const destinationOutlet = transfer.outlet
          ? {
              id: transfer.outlet.id,
              code: transfer.outlet.code,
              name: transfer.outlet.name,
              active: transfer.outlet.active,
            }
          : null;

        return {
          id: transfer.id,
          number: transfer.number,
          sourceOutletId: transfer.sourceOutletId,
          outletId: transfer.outletId,
          sourceOutlet,
          destinationOutlet,

          // Alias kompatibilitas frontend lama
          outlet: destinationOutlet
            ? {
                id: destinationOutlet.id,
                code: destinationOutlet.code,
                name: destinationOutlet.name,
              }
            : null,

          transferDate: transfer.transferDate,
          status,
          remarks: transfer.remarks,
          createdAt: transfer.createdAt,
          updatedAt: transfer.updatedAt,
          totalQty,
          totalReceived,
          remainingQty: Math.max(0, totalQty - totalReceived),

          items: transfer.items.map((item) => ({
            id: item.id,
            transferId: item.transferId,
            barangId: item.barangId,
            qty: Number(item.qty),
            unitPrice: Number(item.unitPrice || 0),
            receivedQty: Number(item.receivedQty),
            remainingQty: Math.max(
              0,
              Number(item.qty) - Number(item.receivedQty),
            ),
            barang: item.barang,
          })),
        };
      }),
    });
  } catch (error) {
    console.error("GET OUTLET TRANSFER ERROR:", error);
    return fail("Gagal mengambil data transfer", 500);
  }
}

// =====================================================
// POST - BUAT TRANSFER ANTAR OUTLET
//
// PRIORITAS HARGA:
// 1. Barang.purchasePrice (MASTER BARANG PUSAT)
// 2. item.unitPrice (FRONTEND)
// 3. OutletStock.averageCost
// 4. 0
// =====================================================
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("Tidak login", 401);

    const role = String(user.role ?? "").toUpperCase();

    if (!isCentralRole(role) && role !== "OUTLET_ADMIN") {
      return fail("Anda tidak memiliki akses membuat transfer", 403);
    }

    if (!user.outletId) {
      return fail("User tidak memiliki outlet asal", 400);
    }

    const sourceOutletId = Number(user.outletId);

    if (!Number.isInteger(sourceOutletId) || sourceOutletId <= 0) {
      return fail("Outlet asal tidak valid", 400);
    }

    const body = await req.json();
    const destinationOutletId = Number(body.destinationOutletId);
    const items: unknown[] = Array.isArray(body.items) ? body.items : [];
    const remarks =
      typeof body.remarks === "string" ? body.remarks.trim() : null;

    const transferDate = parseTransferDate(body?.transferDate);

    if (!transferDate) {
      return fail(
        "Tanggal transfer wajib diisi dengan tanggal yang valid (format YYYY-MM-DD)",
        400,
      );
    }

    if (!Number.isInteger(destinationOutletId) || destinationOutletId <= 0) {
      return fail("Outlet tujuan wajib dipilih", 400);
    }

    if (items.length === 0) {
      return fail("Barang transfer wajib diisi", 400);
    }

    if (sourceOutletId === destinationOutletId) {
      return fail("Outlet tujuan tidak boleh sama dengan outlet asal", 400);
    }

    const [sourceOutlet, destinationOutlet] = await Promise.all([
      prisma.outlet.findUnique({
        where: { id: sourceOutletId },
        select: { id: true, code: true, name: true, active: true },
      }),
      prisma.outlet.findUnique({
        where: { id: destinationOutletId },
        select: { id: true, code: true, name: true, active: true },
      }),
    ]);

    if (!sourceOutlet?.active) {
      return fail("Outlet asal tidak ditemukan atau tidak aktif", 400);
    }

    if (!destinationOutlet?.active) {
      return fail("Outlet tujuan tidak ditemukan atau tidak aktif", 404);
    }

    const validatedItems: {
      barangId: number;
      qty: number;
      unitPrice?: number;
    }[] = [];

    for (const raw of items) {
      const item = raw as {
        barangId?: unknown;
        qty?: unknown;
        unitPrice?: unknown;
      };

      const barangId = Number(item?.barangId);
      const qty = Number(item?.qty);

      if (!Number.isInteger(barangId) || barangId <= 0) {
        return fail("Barang tidak valid", 400);
      }

      if (!Number.isFinite(qty) || qty <= 0) {
        return fail("Qty barang harus lebih dari 0", 400);
      }

      const rawPrice = item.unitPrice;

      const unitPrice =
        rawPrice === undefined || rawPrice === null || rawPrice === ""
          ? undefined
          : Number(rawPrice);

      if (
        unitPrice !== undefined &&
        (!Number.isFinite(unitPrice) || unitPrice < 0)
      ) {
        return fail("Harga barang harus berupa angka nol atau lebih", 400);
      }

      validatedItems.push({
        barangId,
        qty,
        unitPrice,
      });
    }

    const finalItems = validatedItems.map((item) => ({
      barangId: item.barangId,
      qty: item.qty,
      unitPrice: item.unitPrice,
    }));

    const result = await prisma.$transaction(async (tx) => {
      const now = new Date();

      const stockData: {
        barangId: number;
        qty: number;
        stockId: number;
        stockBefore: number;
        stockAfter: number;
        averageCost: number;
        barangName: string;
        unit: string;
      }[] = [];

      for (const item of finalItems) {
        const stock = await tx.outletStock.findUnique({
          where: {
            outletId_barangId: {
              outletId: sourceOutletId,
              barangId: item.barangId,
            },
          },
          include: {
            barang: {
              select: {
                id: true,
                code: true,
                name: true,
                unit: true,
                source: true,
                active: true,
                purchasePrice: true,
              },
            },
          },
        });

        if (!stock) {
          throw new Error(
            `Barang ID ${item.barangId} tidak tersedia di outlet ${sourceOutlet.name}`,
          );
        }

        if (!stock.barang.active) {
          throw new Error(`Barang ${stock.barang.name} sudah tidak aktif`);
        }

        if (stock.barang.source !== "CENTRAL") {
          throw new Error(
            `Barang ${stock.barang.name} bukan barang CENTRAL dan tidak dapat ditransfer`,
          );
        }

        const stockBefore = Number(stock.stock);

        if (stockBefore < item.qty) {
          throw new Error(
            `Stok ${stock.barang.name} tidak mencukupi. Tersedia: ${stockBefore} ${stock.barang.unit}, transfer: ${item.qty} ${stock.barang.unit}`,
          );
        }

        // =====================================================
        // REVISI UTAMA: PRIORITAS HARGA MASTER BARANG PUSAT
        // =====================================================

        const masterPurchasePrice = Number(
          stock.barang.purchasePrice ?? 0,
        );

        const frontendPrice =
          item.unitPrice !== undefined
            ? Number(item.unitPrice)
            : 0;

        const outletAverageCost = Number(
          stock.averageCost ?? 0,
        );

        // Harga Master Barang Pusat selalu menjadi prioritas.
        // Harga frontend dan averageCost hanya fallback jika
        // harga Master Barang Pusat belum tersedia (> 0).
        const finalUnitPrice =
          masterPurchasePrice > 0
            ? masterPurchasePrice
            : frontendPrice > 0
              ? frontendPrice
              : outletAverageCost > 0
                ? outletAverageCost
                : 0;

        stockData.push({
          barangId: item.barangId,
          qty: item.qty,
          stockId: stock.id,
          stockBefore,
          stockAfter: stockBefore - item.qty,
          barangName: stock.barang.name,
          unit: stock.barang.unit,

          // Harga yang digunakan seluruh proses transfer.
          averageCost: finalUnitPrice,
        });
      }

      const period = `${now.getFullYear()}${String(
        now.getMonth() + 1,
      ).padStart(2, "0")}`;

      const counter = await tx.documentNumber.upsert({
        where: {
          type_period: {
            type: "OUTLET_TRANSFER",
            period,
          },
        },
        update: {
          lastNumber: { increment: 1 },
        },
        create: {
          type: "OUTLET_TRANSFER",
          prefix: "OT",
          period,
          lastNumber: 1,
        },
      });

      const number = `${counter.prefix}-${period}-${String(
        counter.lastNumber,
      ).padStart(4, "0")}`;

      const transfer = await tx.outletTransfer.create({
        data: {
          number,
          sourceOutletId,
          outletId: destinationOutletId,
          transferDate,
          status: "SENT",
          remarks,

          items: {
            create: finalItems.map((item, index) => ({
              barangId: item.barangId,
              qty: item.qty,

              // Snapshot harga Master Barang Pusat.
              unitPrice: stockData[index]?.averageCost ?? 0,

              receivedQty: 0,
            })),
          },
        },
        include: {
          items: {
            include: {
              barang: true,
            },
          },
          sourceOutlet: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },
          outlet: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },
        },
      });

      for (const item of stockData) {
        await tx.outletStock.update({
          where: { id: item.stockId },
          data: {
            stock: item.stockAfter,
          },
        });

        await tx.stockMutation.create({
          data: {
            outletId: sourceOutlet.id,
            barangId: item.barangId,
            type: "OUTLET_TRANSFER_OUT",
            qty: item.qty,
            stockBefore: item.stockBefore,
            stockAfter: item.stockAfter,
            reference: number,
            description: `Transfer keluar ${number}: ${sourceOutlet.name} → ${destinationOutlet.name}`,
          },
        });

        // StockCard menggunakan harga Master Barang Pusat.
        await tx.stockCard.create({
          data: {
            barangId: item.barangId,
            trxDate: transferDate,
            trxType: "OUTLET_TRANSFER_OUT",
            trxNumber: number,
            referenceId: transfer.id,
            warehouse: `OUTLET:${sourceOutlet.code}`,
            qtyIn: 0,
            qtyOut: item.qty,
            balance: item.stockAfter,
            unitPrice: item.averageCost,
            totalValue: item.qty * item.averageCost,
            note: `Transfer ${sourceOutlet.name} → ${destinationOutlet.name}`,
          },
        });
      }

      const totalQty = finalItems.reduce(
        (sum, item) => sum + item.qty,
        0,
      );

      await tx.history.create({
        data: {
          transactionType: "STOCK_OUT",
          referenceNumber: number,
          userId: user.id,
          description: `Transfer antar outlet ${number}: ${sourceOutlet.name} → ${destinationOutlet.name}. Total ${totalQty} item.`,
        },
      });

      return {
        transfer,
        totalQty,
      };
    });

    // =====================================================
    // NOTIFIKASI PENERIMA
    // =====================================================
    const recipients = await prisma.user.findMany({
      where: {
        outletId: result.transfer.outletId,
        active: true,
        id: { not: user.id },
      },
      select: {
        id: true,
      },
    });

    if (recipients.length) {
      await prisma.notificationEvent.createMany({
        data: recipients.map((recipient) => ({
          userId: recipient.id,
          actorId: user.id,
          type: "TRANSFER_RELEASED",
          title: "Transfer barang dikirim",
          message: `${result.transfer.number} • ${
            result.transfer.sourceOutlet?.name ?? "Outlet asal"
          } → ${result.transfer.outlet.name}`,
          link: `/outlet/barang-masuk/TRANSFER-${result.transfer.id}`,
          transferId: result.transfer.id,
        })),
      });
    }

    const totalQty = result.totalQty;

    return NextResponse.json(
      {
        success: true,
        message: "Transfer antar outlet berhasil dibuat",

        data: {
          id: result.transfer.id,
          number: result.transfer.number,
          sourceOutletId: result.transfer.sourceOutletId,
          destinationOutletId: result.transfer.outletId,
          sourceOutlet: result.transfer.sourceOutlet,
          destinationOutlet: result.transfer.outlet,
          status: result.transfer.status,
          transferDate: result.transfer.transferDate,
          remarks: result.transfer.remarks,
          totalQty,
          totalReceived: 0,
          remainingQty: totalQty,

          items: result.transfer.items.map((item) => ({
            id: item.id,
            transferId: item.transferId,
            barangId: item.barangId,
            qty: Number(item.qty),
            unitPrice: Number(item.unitPrice || 0),
            receivedQty: Number(item.receivedQty),
            remainingQty: Math.max(
              0,
              Number(item.qty) - Number(item.receivedQty),
            ),
            barang: {
              id: item.barang.id,
              code: item.barang.code,
              name: item.barang.name,
              unit: item.barang.unit,
            },
          })),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST OUTLET TRANSFER ERROR:", error);

    return fail(
      error instanceof Error
        ? error.message
        : "Gagal membuat transfer antar outlet",
      500,
    );
  }
}

// =====================================================
// DELETE - BATALKAN TRANSFER YANG BELUM DITERIMA
// Hanya transfer SENT dengan receivedQty seluruh item = 0.
// Stok asal dipulihkan dan jurnal pembalik ditambahkan.
// =====================================================
export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("Tidak login", 401);

    const role = String(user.role ?? "").toUpperCase();
    const isOutletAdmin = role === "OUTLET_ADMIN";

    if (!isCentralRole(role) && !isOutletAdmin) {
      return fail("Akses hapus transfer ditolak", 403);
    }

    const pathId =
      req.nextUrl.pathname.split("/").filter(Boolean).at(-1) ?? "";

    const rawId = (
      req.nextUrl.searchParams.get("id") ?? pathId
    ).trim();

    const transferId = Number(
      rawId.replace(/^TRANSFER-/i, ""),
    );

    if (!Number.isInteger(transferId) || transferId <= 0) {
      return fail("ID transfer tidak valid", 400);
    }

    const result = await prisma.$transaction(async (tx) => {
      const transfer = await tx.outletTransfer.findUnique({
        where: { id: transferId },
        include: {
          sourceOutlet: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },
          outlet: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },
          items: {
            include: {
              barang: {
                select: {
                  id: true,
                  name: true,
                  unit: true,
                },
              },
            },
          },
        },
      });

      if (!transfer) {
        throw new Error("Transfer tidak ditemukan");
      }

      if (!transfer.sourceOutletId || !transfer.sourceOutlet) {
        throw new Error("Transfer ini bukan transfer antar outlet");
      }

      if (
        isOutletAdmin &&
        Number(user.outletId) !== transfer.sourceOutletId
      ) {
        throw new Error(
          "Anda hanya dapat menghapus transfer yang dibuat dari outlet Anda",
        );
      }

      if (String(transfer.status).toUpperCase() !== "SENT") {
        throw new Error(
          "Hanya transfer berstatus SENT yang dapat dihapus",
        );
      }

      if (
        transfer.items.some(
          (item) => Number(item.receivedQty || 0) !== 0,
        )
      ) {
        throw new Error(
          "Transfer sudah diterima sebagian/seluruhnya dan tidak dapat dihapus",
        );
      }

      const reversalRows: {
        barangId: number;
        qty: number;
        stockBefore: number;
        stockAfter: number;
        unitCost: number;
      }[] = [];

      for (const item of transfer.items) {
        const qty = Number(item.qty);

        if (!Number.isFinite(qty) || qty <= 0) {
          throw new Error(
            `Qty transfer untuk ${item.barang.name} tidak valid`,
          );
        }

        const stock = await tx.outletStock.findUnique({
          where: {
            outletId_barangId: {
              outletId: transfer.sourceOutletId,
              barangId: item.barangId,
            },
          },
        });

        if (!stock) {
          throw new Error(
            `Stok ${item.barang.name} tidak ditemukan di outlet asal; pembatalan dihentikan`,
          );
        }

        const stockBefore = Number(stock.stock || 0);
        const stockAfter = stockBefore + qty;
        const unitCost = Number(stock.averageCost || 0);

        await tx.outletStock.update({
          where: { id: stock.id },
          data: {
            stock: stockAfter,
          },
        });

        await tx.stockMutation.create({
          data: {
            outletId: transfer.sourceOutletId,
            barangId: item.barangId,
            type: "OUTLET_TRANSFER_IN",
            qty,
            stockBefore,
            stockAfter,
            reference: transfer.number,
            description: `Pembatalan transfer ${transfer.number}; stok dikembalikan ke ${transfer.sourceOutlet.name}`,
          },
        });

        await tx.stockCard.create({
          data: {
            barangId: item.barangId,
            trxDate: new Date(),
            trxType: "OUTLET_TRANSFER_IN",
            trxNumber: transfer.number,
            referenceId: transfer.id,
            warehouse: `OUTLET:${transfer.sourceOutlet.code}`,
            qtyIn: qty,
            qtyOut: 0,
            balance: stockAfter,
            unitPrice: unitCost,
            totalValue: qty * unitCost,
            note: `Pembatalan transfer ${transfer.number}; ${transfer.sourceOutlet.name} → ${transfer.outlet.name}`,
          },
        });

        reversalRows.push({
          barangId: item.barangId,
          qty,
          stockBefore,
          stockAfter,
          unitCost,
        });
      }

      // Hapus notifikasi terkait sebelum parent untuk menghindari FK restrict.
      await tx.notificationEvent.deleteMany({
        where: { transferId: transfer.id },
      });

      await tx.outletTransferItem.deleteMany({
        where: { transferId: transfer.id },
      });

      await tx.outletTransfer.delete({
        where: { id: transfer.id },
      });

      await tx.history.create({
        data: {
          transactionType: "STOCK_IN",
          referenceNumber: transfer.number,
          userId: user.id,
          description: `Transfer ${transfer.number} dibatalkan oleh user ${user.id}. Stok dikembalikan ke outlet ${transfer.sourceOutlet.name}.`,
        },
      });

      return {
        number: transfer.number,
        sourceOutlet: transfer.sourceOutlet.name,
        reversedItems: reversalRows.length,
      };
    });

    return NextResponse.json({
      success: true,
      message: `Transfer ${result.number} berhasil dihapus dan stok outlet asal dipulihkan`,
      data: result,
    });
  } catch (error) {
    console.error("DELETE OUTLET TRANSFER ERROR:", error);

    return fail(
      error instanceof Error
        ? error.message
        : "Gagal menghapus transfer",
      400,
    );
  }
}
