import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

const ALLOWED_ROLES = ["ADMIN", "ADMIN_PUSAT", "MANAGER"];
const EPSILON = 1e-9;
const roundQty = (value: number) => Math.round(value * 1_000_000) / 1_000_000;

async function currentUser() {
  const jar = await cookies();
  const session = jar.get("erp-session") || jar.get("session");
  if (!session?.value) return null;

  const found = await prisma.user.findFirst({
    where: {
      sessions: {
        some: { token: session.value, expiresAt: { gt: new Date() } },
      },
    },
  });
  if (found?.active) return found;

  try {
    const data = JSON.parse(session.value);
    const id = Number(data?.user?.id ?? data?.id);
    if (!Number.isInteger(id) || id <= 0) return null;
    const user = await prisma.user.findUnique({ where: { id } });
    return user?.active ? user : null;
  } catch {
    return null;
  }
}

const fail = (message: string, status = 400) =>
  NextResponse.json({ success: false, message }, { status });

function parseExpiredDate(raw: unknown): Date | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("Tanggal expired harus berformat YYYY-MM-DD");
  }
  const parsed = new Date(`${value}T12:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new Error("Tanggal expired tidak valid");
  }
  return parsed;
}

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const user = await currentUser();
    if (!user) return fail("Tidak login", 401);

    const transferId = Number((await ctx.params).id);
    if (!Number.isInteger(transferId) || transferId <= 0) {
      return fail("ID transfer tidak valid");
    }

    const transfer = await prisma.outletWarehouseTransfer.findUnique({
      where: { id: transferId },
      include: {
        items: {
          include: {
            barang: { select: { id: true, name: true, code: true, unit: true } },
          },
        },
      },
    });
    if (!transfer) return fail("Dokumen transfer tidak ditemukan", 404);

    const [linkedBatches, history] = await Promise.all([
      prisma.batchStock.findMany({
        where: { sourceTransferNumber: transfer.number },
        include: {
          barang: { select: { id: true, name: true, code: true, unit: true } },
        },
        orderBy: [{ barangId: "asc" }, { expiredDate: "asc" }, { id: "asc" }],
      }),
      prisma.batchStockCorrection.findMany({
        where: { transferNumber: transfer.number },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    // Batch lama yang benar-benar sudah tercatat tetap ditampilkan apa adanya.
    const batches: any[] = linkedBatches.map((batch) => ({
      ...batch,
      isVirtual: false,
      rowKey: `batch-${batch.id}`,
    }));

    // PENTING: Dokumen lama bisa sudah receivedQty > 0 tetapi tidak mempunyai
    // BatchStock (misalnya penerimaan lama hanya mencatat qty). Buat baris virtual
    // dari selisih receivedQty dengan jumlah BatchStock yang sudah tertaut.
    // Baris virtual ini bukan stok baru dan belum menulis apa pun ke database.
    for (const item of transfer.items) {
      const allocatedQty = linkedBatches
        .filter((batch) => batch.barangId === item.barangId)
        .reduce((sum, batch) => sum + Number(batch.qty || 0), 0);
      const missingQty = roundQty(Number(item.receivedQty || 0) - allocatedQty);

      if (missingQty > EPSILON) {
        batches.push({
          id: null,
          rowKey: `missing-${item.id}`,
          isVirtual: true,
          transferItemId: item.id,
          barangId: item.barangId,
          barang: item.barang,
          batchNumber: null,
          expiredDate: null,
          qty: missingQty,
          sourceTransferNumber: transfer.number,
        });
      }
    }

    return NextResponse.json({
      success: true,
      transfer: {
        id: transfer.id,
        number: transfer.number,
        status: transfer.status,
      },
      batches,
      history,
      canCorrect: ALLOWED_ROLES.includes(String(user.role).toUpperCase()),
    });
  } catch (error) {
    console.error("GET BATCH CORRECTION:", error);
    return fail("Gagal memuat batch transfer", 500);
  }
}

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const user = await currentUser();
    if (!user) return fail("Tidak login", 401);
    if (!ALLOWED_ROLES.includes(String(user.role).toUpperCase())) {
      return fail("Hanya ADMIN, ADMIN_PUSAT, dan MANAGER yang dapat mengoreksi batch", 403);
    }

    const transferId = Number((await ctx.params).id);
    if (!Number.isInteger(transferId) || transferId <= 0) {
      return fail("ID transfer tidak valid");
    }

    const body = await req.json();
    const batchStockId = body?.batchStockId == null ? null : Number(body.batchStockId);
    const transferItemId = body?.transferItemId == null ? null : Number(body.transferItemId);
    const batchNumber = String(body?.batchNumber ?? "").trim();
    const expiredDate = parseExpiredDate(body?.expiredDate);
    const reason = String(body?.reason ?? "").trim();

    if (batchNumber.length > 100) return fail("Nomor batch maksimal 100 karakter");
    if (!batchNumber && !expiredDate) {
      return fail("Isi minimal nomor batch atau tanggal expired");
    }
    if (reason.length < 3) return fail("Alasan koreksi / pelengkapan wajib diisi minimal 3 karakter");
    if (reason.length > 500) return fail("Alasan koreksi maksimal 500 karakter");

    if (batchStockId !== null && (!Number.isInteger(batchStockId) || batchStockId <= 0)) {
      return fail("ID BatchStock tidak valid");
    }
    if (batchStockId === null && (!Number.isInteger(transferItemId) || Number(transferItemId) <= 0)) {
      return fail("Detail barang transfer tidak valid");
    }

    const saved = await prisma.$transaction(async (tx) => {
      const transfer = await tx.outletWarehouseTransfer.findUnique({
        where: { id: transferId },
      });
      if (!transfer) throw new Error("Dokumen transfer tidak ditemukan");

      if (batchStockId !== null) {
        // Koreksi batch yang memang sudah ada: hanya metadata, qty tetap.
        const batch = await tx.batchStock.findFirst({
          where: { id: batchStockId, sourceTransferNumber: transfer.number },
        });
        if (!batch) throw new Error("Batch tidak ditemukan pada dokumen transfer ini");

        if (batchNumber) {
          const duplicate = await tx.batchStock.findFirst({
            where: {
              barangId: batch.barangId,
              batchNumber,
              id: { not: batch.id },
            },
            select: { id: true },
          });
          if (duplicate) throw new Error(`Nomor batch ${batchNumber} sudah digunakan pada barang ini`);
        }

        const updated = await tx.batchStock.update({
          where: { id: batch.id },
          data: { batchNumber: batchNumber || null, expiredDate },
        });

        await tx.batchStockCorrection.create({
          data: {
            batchStockId: batch.id,
            transferNumber: transfer.number,
            oldBatchNumber: batch.batchNumber,
            newBatchNumber: batchNumber || null,
            oldExpiredDate: batch.expiredDate,
            newExpiredDate: expiredDate,
            reason,
            correctedById: user.id,
            correctedByName: user.fullname || user.username,
          },
        });

        return { ...updated, createdNow: false };
      }

      // PELENGKAPAN UNTUK DOKUMEN LAMA:
      // Jika receivedQty sudah tercatat tetapi BatchStock belum pernah dibuat,
      // buat record batch sejumlah qty yang sudah diterima. Ini TIDAK menyentuh
      // Inventory, Barang.stock, receivedQty, StockMutation, maupun StockCard.
      const item = await tx.outletWarehouseTransferItem.findFirst({
        where: { id: Number(transferItemId), transferId: transfer.id },
        include: { barang: { select: { id: true, name: true } } },
      });
      if (!item) throw new Error("Barang tidak ditemukan pada dokumen transfer ini");

      const linked = await tx.batchStock.findMany({
        where: { sourceTransferNumber: transfer.number, barangId: item.barangId },
        select: { qty: true, batchNumber: true },
      });
      const allocatedQty = linked.reduce((sum, row) => sum + Number(row.qty || 0), 0);
      const missingQty = roundQty(Number(item.receivedQty || 0) - allocatedQty);

      if (missingQty <= EPSILON) {
        throw new Error("Qty penerimaan barang ini sudah seluruhnya memiliki BatchStock. Muat ulang modal koreksi.");
      }

      const requestedMissingQty = body?.missingQty == null ? missingQty : Number(body.missingQty);
      if (!Number.isFinite(requestedMissingQty) || Math.abs(requestedMissingQty - missingQty) > 0.000001) {
        throw new Error("Qty batch belum lengkap sudah berubah. Muat ulang modal sebelum menyimpan.");
      }

      if (batchNumber) {
        const duplicate = await tx.batchStock.findFirst({
          where: { barangId: item.barangId, batchNumber },
          select: { id: true },
        });
        if (duplicate) throw new Error(`Nomor batch ${batchNumber} sudah digunakan untuk barang ${item.barang.name}`);
      }

      const created = await tx.batchStock.create({
        data: {
          barangId: item.barangId,
          batchNumber: batchNumber || null,
          expiredDate,
          qty: missingQty,
          sourceTransferNumber: transfer.number,
        },
      });

      await tx.batchStockCorrection.create({
        data: {
          batchStockId: created.id,
          transferNumber: transfer.number,
          oldBatchNumber: null,
          newBatchNumber: batchNumber || null,
          oldExpiredDate: null,
          newExpiredDate: expiredDate,
          reason: `Pelengkapan batch penerimaan lama: ${reason}`,
          correctedById: user.id,
          correctedByName: user.fullname || user.username,
        },
      });

      return { ...created, createdNow: true };
    });

    return NextResponse.json({
      success: true,
      message: saved.createdNow
        ? "Batch untuk qty penerimaan lama berhasil dibuat. Stok dan transaksi penerimaan tidak berubah."
        : "Nomor batch / tanggal expired berhasil dikoreksi. Qty dan stok tidak berubah.",
      data: saved,
    });
  } catch (error) {
    console.error("PATCH BATCH CORRECTION:", error);
    return fail(error instanceof Error ? error.message : "Gagal menyimpan koreksi batch");
  }
}
