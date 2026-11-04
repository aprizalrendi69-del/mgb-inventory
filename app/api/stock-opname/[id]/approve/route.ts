import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

type AuthUser = {
  id: number;
  role: string;
  outletId: number | null;
  active: boolean;
};

async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get("erp-session");
    if (!session) return null;

    let sessionData: { id?: number | string };
    try {
      sessionData = JSON.parse(session.value);
    } catch {
      return null;
    }

    const userId = Number(sessionData?.id);
    if (!Number.isInteger(userId) || userId <= 0) return null;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, outletId: true, active: true },
    });

    return user;
  } catch (error) {
    console.error("STOCK OPNAME APPROVAL AUTH ERROR:", error);
    return null;
  }
}

function jsonError(message: string, status: number) {
  return NextResponse.json({ success: false, message }, { status });
}

function canApprove(user: AuthUser | null): user is AuthUser {
  return Boolean(
    user &&
    user.active &&
    user.outletId === null &&
    ["ADMIN", "MANAGER"].includes(String(user.role).trim().toUpperCase())
  );
}

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return jsonError("Session user tidak ditemukan atau sudah tidak aktif. Silakan login kembali.", 401);
    }

    if (!canApprove(user)) {
      return jsonError(
        "Hanya ADMIN atau MANAGER Pusat yang dapat approve Stock Opname Pusat.",
        403
      );
    }

    const { id: rawId } = await context.params;
    const id = Number(rawId);

    if (!Number.isInteger(id) || id <= 0) {
      return jsonError("ID Stock Opname tidak valid.", 400);
    }

    const approvedAt = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const opname = await tx.stockOpname.findFirst({
        where: { id, outletId: null },
        include: {
          items: {
            include: { barang: true },
            orderBy: { id: "asc" },
          },
        },
      });

      if (!opname) {
        throw new Error("NOT_FOUND:Stock Opname Pusat tidak ditemukan.");
      }

      if (opname.status === "APPROVED" || opname.status === "CLOSED") {
        throw new Error("CONFLICT:Stock Opname ini sudah pernah disetujui.");
      }

      if (opname.status !== "COUNTING" && opname.status !== "OPEN") {
        throw new Error(`CONFLICT:Status ${opname.status} tidak dapat di-approve.`);
      }

      if (!opname.items.length) {
        throw new Error("INVALID:Stock Opname tidak memiliki rincian barang.");
      }

      // Ubah status secara kondisional di transaksi yang sama.
      // Jika dua pengguna menekan approve bersamaan, hanya satu yang lolos.
      const locked = await tx.stockOpname.updateMany({
        where: { id: opname.id, outletId: null, status: opname.status },
        data: { status: "APPROVING" },
      });

      if (locked.count !== 1) {
        throw new Error("CONFLICT:Stock Opname sedang diproses oleh pengguna lain.");
      }

      let adjustedCount = 0;
      let totalIn = 0;
      let totalOut = 0;

      const historyRows: Array<{
        opnameId: number;
        barangId: number;
        systemQty: number;
        physicalQty: number;
        difference: number;
        createdBy: number;
      }> = [];

      for (const item of opname.items) {
        const currentBarang = await tx.barang.findUnique({
          where: { id: item.barangId },
          include: {
            inventory: {
              select: {
                id: true,
                reservedStock: true,
              },
            },
          },
        });

        if (
          !currentBarang ||
          currentBarang.source !== "CENTRAL" ||
          !currentBarang.active
        ) {
          throw new Error(
            `INVALID:Barang ${item.barang?.name ?? item.barangId} bukan barang Pusat aktif.`
          );
        }

        const before = Number(currentBarang.stock ?? 0);
        const after = Number(item.physicalQty);

        if (!Number.isFinite(after) || after < 0) {
          throw new Error(`INVALID:Jumlah fisik barang ${currentBarang.name} tidak valid.`);
        }

        const difference = after - before;
        const unitCost = Number(currentBarang.purchasePrice ?? 0);
        const reservedStock = Number(currentBarang.inventory?.reservedStock ?? 0);

        if (difference !== 0) {
          await tx.barang.update({
            where: { id: currentBarang.id },
            data: { stock: after },
          });

          // TotalValue pada StockCard adalah nilai movement, bukan nilai
          // seluruh saldo setelah opname.
          await tx.stockCard.create({
            data: {
              barangId: currentBarang.id,
              trxDate: approvedAt,
              trxType: "STOCK_OPNAME",
              trxNumber: opname.code,
              referenceId: opname.id,
              warehouse: "MAIN",
              qtyIn: difference > 0 ? difference : 0,
              qtyOut: difference < 0 ? Math.abs(difference) : 0,
              balance: after,
              unitPrice: unitCost,
              totalValue: Math.abs(difference) * unitCost,
              note: `Approval Stock Opname ${opname.code}`,
            },
          });

          await tx.stockMutation.create({
            data: {
              barangId: currentBarang.id,
              type: "STOCK_OPNAME",
              qty: Math.abs(difference),
              stockBefore: before,
              stockAfter: after,
              reference: opname.code,
              description: `Penyesuaian hasil Stock Opname Pusat ${opname.code}`,
            },
          });

          adjustedCount += 1;
          if (difference > 0) totalIn += difference;
          else totalOut += Math.abs(difference);
        }

        // Sinkronkan Inventory juga ketika selisih nol, karena Inventory
        // mungkin belum ada atau nilainya tertinggal dari Barang.stock.
        await tx.inventory.upsert({
          where: { barangId: currentBarang.id },
          update: {
            warehouse: "MAIN",
            stock: after,
            availableStock: Math.max(0, after - reservedStock),
            minimumStock: currentBarang.minimumStock,
          },
          create: {
            barangId: currentBarang.id,
            warehouse: "MAIN",
            stock: after,
            reservedStock: 0,
            availableStock: after,
            minimumStock: currentBarang.minimumStock,
          },
        });

        historyRows.push({
          opnameId: opname.id,
          barangId: currentBarang.id,
          systemQty: Number(item.systemQty ?? 0),
          physicalQty: after,
          difference: after - Number(item.systemQty ?? 0),
          createdBy: user.id,
        });
      }

      // Simpan snapshot audit per barang. Riwayat ini tidak mengubah stok.
      await tx.stockOpnameHistory.createMany({ data: historyRows });

      await tx.stockOpname.update({
        where: { id: opname.id },
        data: {
          status: "APPROVED",
          approvedBy: user.id,
        },
      });

      return {
        code: opname.code,
        totalItem: opname.items.length,
        adjustedCount,
        totalIn,
        totalOut,
      };
    });

    return NextResponse.json({
      success: true,
      message: `Stock Opname ${result.code} berhasil di-approve. ${result.adjustedCount} barang disesuaikan dan stok Gudang Pusat (MAIN) telah diperbarui.`,
      data: result,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "";

    if (message.startsWith("NOT_FOUND:")) {
      return jsonError(message.replace("NOT_FOUND:", ""), 404);
    }
    if (message.startsWith("CONFLICT:")) {
      return jsonError(message.replace("CONFLICT:", ""), 409);
    }
    if (message.startsWith("INVALID:")) {
      return jsonError(message.replace("INVALID:", ""), 400);
    }

    console.error("APPROVE STOCK OPNAME PUSAT ERROR:", error);
    return jsonError("Gagal approve Stock Opname. Tidak ada perubahan yang disimpan.", 500);
  }
}
