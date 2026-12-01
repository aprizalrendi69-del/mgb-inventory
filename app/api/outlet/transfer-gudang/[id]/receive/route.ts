import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

async function currentUser() {
  const jar = await cookies();
  const session = jar.get("erp-session") || jar.get("session");
  if (!session?.value) return null;

  const found = await prisma.user.findFirst({
    where: {
      sessions: {
        some: {
          token: session.value,
          expiresAt: { gt: new Date() },
        },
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

const roundQty = (value: number) => Math.round(value * 1_000_000) / 1_000_000;

type ReceiveBatchInput = {
  batchNumber?: string;
  expiredDate?: string;
  qty: number;
};

type ReceiveItemInput = {
  transferItemId: number;
  batches: ReceiveBatchInput[];
};

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const user = await currentUser();
    if (!user) return fail("Tidak login", 401);

    const role = String(user.role).toUpperCase();
    if (!["ADMIN", "ADMIN_PUSAT", "MANAGER", "GUDANG"].includes(role)) {
      return fail("Hanya petugas Gudang Pusat yang dapat menerima transfer", 403);
    }

    const { id: rawId } = await ctx.params;
    const transferId = Number(rawId);
    if (!Number.isInteger(transferId) || transferId <= 0) {
      return fail("ID transfer tidak valid");
    }

    const body = await req.json();
    if (!Array.isArray(body?.items) || body.items.length === 0) {
      return fail("Isi minimal satu barang dan batch penerimaan");
    }

    const inputItems = body.items as ReceiveItemInput[];
    const seenItemIds = new Set<number>();

    for (const input of inputItems) {
      const transferItemId = Number(input?.transferItemId);
      if (!Number.isInteger(transferItemId) || transferItemId <= 0) {
        return fail("Detail barang transfer tidak valid");
      }
      if (seenItemIds.has(transferItemId)) {
        return fail("Detail barang transfer dikirim lebih dari satu kali");
      }
      seenItemIds.add(transferItemId);

      if (!Array.isArray(input?.batches) || input.batches.length === 0) {
        return fail("Setiap barang yang diterima wajib memiliki minimal satu batch");
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const transfer = await tx.outletWarehouseTransfer.findUnique({
        where: { id: transferId },
        include: {
          outlet: true,
          items: { include: { barang: true } },
        },
      });

      if (!transfer) throw new Error("Dokumen transfer tidak ditemukan");
      if (transfer.status === "RECEIVED") throw new Error("Transfer sudah diterima seluruhnya");
      if (!transfer.items.length) throw new Error("Dokumen transfer tidak memiliki barang");

      const now = new Date();
      const itemMap = new Map(transfer.items.map((item) => [item.id, item]));
      const processed: Array<{ barang: string; qty: number; batches: number }> = [];

      for (const input of inputItems) {
        const transferItemId = Number(input.transferItemId);
        const item = itemMap.get(transferItemId);
        if (!item) throw new Error("Barang tidak termasuk dalam dokumen transfer ini");

        const remaining = roundQty(Number(item.qty) - Number(item.receivedQty));
        if (remaining <= 1e-9) {
          throw new Error(`${item.barang.name} sudah diterima seluruhnya`);
        }

        let receivedQty = 0;
        const batchNumbers = new Set<string>();
        const normalizedBatches: Array<{
          batchNumber: string | null;
          expiredDate: Date | null;
          qty: number;
        }> = [];

        for (const rawBatch of input.batches) {
          const batchNumber = String(rawBatch?.batchNumber || "").trim();
          const qty = Number(rawBatch?.qty);
          const expiredRaw = String(rawBatch?.expiredDate || "").trim();

          if (batchNumber.length > 100) throw new Error(`Nomor batch ${item.barang.name} maksimal 100 karakter`);
          if (!Number.isFinite(qty) || qty <= 0) throw new Error(`Qty batch ${item.barang.name} harus lebih besar dari 0`);
          let expiredDate: Date | null = null;
          if (expiredRaw) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(expiredRaw)) throw new Error(`Tanggal expired batch ${batchNumber || item.barang.name} tidak valid`);
            const parsed = new Date(`${expiredRaw}T12:00:00.000Z`);
            if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== expiredRaw) throw new Error(`Tanggal expired batch ${batchNumber || item.barang.name} tidak valid`);
            expiredDate = parsed;
          }

          if (batchNumber) {
            const normalizedBatchKey = batchNumber.toLocaleLowerCase("id-ID");
            if (batchNumbers.has(normalizedBatchKey)) throw new Error(`Nomor batch ${batchNumber} terduplikasi pada ${item.barang.name}`);
            batchNumbers.add(normalizedBatchKey);
            const duplicate = await tx.batchStock.findFirst({ where: { barangId: item.barangId, batchNumber }, select: { id: true } });
            if (duplicate) throw new Error(`Batch ${batchNumber} sudah terdaftar untuk barang ${item.barang.name}. Gunakan nomor batch yang berbeda.`);
          }
          receivedQty += qty;
          normalizedBatches.push({ batchNumber: batchNumber || null, expiredDate, qty: roundQty(qty) });
        }

        receivedQty = roundQty(receivedQty);
        if (receivedQty > remaining + 1e-9) {
          throw new Error(`Total qty batch ${item.barang.name} (${receivedQty}) melebihi sisa transfer (${remaining})`);
        }

        // Buat BatchStock baru sesuai nomor batch dan tanggal expired manual.
        // Batch boleh diterima tanpa nomor/expired; petugas dapat melengkapinya lewat Koreksi Batch.
        // sourceTransferNumber menjaga jejak asal batch tanpa mengubah histori batch lama.
        for (const batch of normalizedBatches) {
          await tx.batchStock.create({
            data: {
              barangId: item.barangId,
              batchNumber: batch.batchNumber,
              expiredDate: batch.expiredDate,
              qty: batch.qty,
              sourceTransferNumber: transfer.number,
            },
          });
        }

        // Update stok pusat hanya sebesar qty yang benar-benar diterima sekarang.
        const currentInventory = await tx.inventory.findUnique({
          where: { barangId: item.barangId },
        });
        const before = Number(currentInventory?.stock ?? item.barang.stock ?? 0);
        const oldCost = Number(currentInventory?.averageCost || item.barang.purchasePrice || 0);
        const price = Number(item.unitPrice || 0);
        const nextStock = roundQty(before + receivedQty);
        const nextCost = nextStock > 0
          ? ((before * oldCost) + (receivedQty * price)) / nextStock
          : price;

        if (currentInventory) {
          await tx.inventory.update({
            where: { barangId: item.barangId },
            data: {
              stock: nextStock,
              availableStock: Math.max(0, nextStock - Number(currentInventory.reservedStock || 0)),
              averageCost: nextCost,
            },
          });
        } else {
          await tx.inventory.create({
            data: {
              barangId: item.barangId,
              warehouse: "MAIN",
              stock: nextStock,
              availableStock: nextStock,
              averageCost: price,
            },
          });
        }

        await tx.barang.update({
          where: { id: item.barangId },
          data: { stock: { increment: receivedQty } },
        });

        await tx.stockMutation.create({
          data: {
            outletId: null,
            barangId: item.barangId,
            type: "TRANSFER_IN",
            qty: receivedQty,
            stockBefore: before,
            stockAfter: nextStock,
            reference: transfer.number,
            description: `Penerimaan transfer dari outlet ${transfer.outlet.name}; batch dibuat manual (${transfer.number})`,
            trxDate: now,
          },
        });

        await tx.stockCard.create({
          data: {
            barangId: item.barangId,
            trxDate: now,
            trxType: "OUTLET_TRANSFER_IN",
            trxNumber: transfer.number,
            referenceId: transfer.id,
            warehouse: "MAIN",
            qtyIn: receivedQty,
            balance: nextStock,
            unitPrice: price,
            totalValue: receivedQty * price,
            note: `Diterima dari outlet ${transfer.outlet.name}; ${normalizedBatches.length} batch baru`,
          },
        });

        const receiptUpdate = await tx.outletWarehouseTransferItem.updateMany({
          where: { id: item.id, receivedQty: item.receivedQty },
          data: { receivedQty: { increment: receivedQty } },
        });
        if (receiptUpdate.count !== 1) {
          throw new Error(`Data penerimaan ${item.barang.name} berubah karena diproses bersamaan. Muat ulang dokumen.`);
        }

        processed.push({ barang: item.barang.name, qty: receivedQty, batches: normalizedBatches.length });
      }

      const freshItems = await tx.outletWarehouseTransferItem.findMany({
        where: { transferId },
        select: { qty: true, receivedQty: true },
      });
      const hasReceived = freshItems.some((item) => Number(item.receivedQty) > 1e-9);
      const isComplete = freshItems.every((item) => Number(item.receivedQty) + 1e-9 >= Number(item.qty));
      const status = isComplete ? "RECEIVED" : hasReceived ? "PARTIAL" : "SENT";

      const updated = await tx.outletWarehouseTransfer.update({
        where: { id: transferId },
        data: {
          status,
          receivedById: user.id,
          receivedAt: isComplete ? now : null,
        },
        include: {
          outlet: true,
          items: { include: { barang: true } },
        },
      });

      return { transfer: updated, processed, status };
    });

    const statusText = result.status === "RECEIVED"
      ? "seluruh transfer sudah diterima"
      : "penerimaan tersimpan sebagian; sisa barang masih menunggu";
    const detail = result.processed
      .map((item) => `${item.barang}: ${item.qty} (${item.batches} batch)`)
      .join(", ");

    return NextResponse.json({
      success: true,
      message: `Transfer ${result.transfer.number} berhasil diproses; ${statusText}. ${detail}`,
      data: result.transfer,
    });
  } catch (error: unknown) {
    console.error("RECEIVE OUTLET WAREHOUSE TRANSFER:", error);
    return fail(error instanceof Error ? error.message : "Gagal menerima transfer", 400);
  }
}
