/**
 * Kriteria riwayat penggunaan barang untuk dropdown.
 *
 * Riwayat transaksi berarti relasi transaksi pernah dibuat, tanpa mensyaratkan
 * qty > 0. Dengan demikian barang historis tidak hilang hanya karena stoknya
 * sudah nol atau transaksi lamanya bernilai koreksi/nol.
 *
 * Barang baru yang belum punya transaksi tetap harus dapat dipilih. Karena itu
 * helper ini hanya dipakai untuk mengenali barang yang punya riwayat, BUKAN
 * sebagai syarat wajib agar barang masuk dropdown.
 */
export function barangPernahDipakaiWhere() {
  return {
    OR: [
      { stockCards: { some: {} } },
      { purchaseItems: { some: {} } },
      { outletPurchaseItems: { some: {} } },
      { receiptItems: { some: {} } },
      { outletReceiptItems: { some: {} } },
      { deliveryItems: { some: {} } },
      { deliveryRequestItems: { some: {} } },
      { outletSaleItems: { some: {} } },
      { outletStockOuts: { some: {} } },
      { outletTransferItems: { some: {} } },
      { outletWarehouseTransferItems: { some: {} } },
      { mutationStocks: { some: {} } },
      { stockMutations: { some: {} } },
      { stockOpnameItems: { some: {} } },
      { adjustmentItems: { some: {} } },
      { outletAdjustmentItems: { some: {} } },
      { manufactureOrderItems: { some: {} } },
      { stockWastes: { some: {} } },
      { wasteDocumentItems: { some: {} } },
    ],
  };
}

import { prisma } from "@/lib/prisma";

type BarangDropdownItem = {
  id: number;
  name?: string | null;
  code?: string | null;
};

/**
 * Untuk grup nama/kode yang bentrok, pertahankan semua record yang pernah
 * dipakai. Record duplikat tanpa riwayat disembunyikan. Barang unik selalu
 * ditampilkan walaupun belum punya transaksi.
 */
export async function filterBarangDropdown<T extends BarangDropdownItem>(
  items: T[],
): Promise<T[]> {
  if (!items.length) return items;

  const used = await prisma.barang.findMany({
    where: {
      id: { in: items.map((item) => item.id) },
      ...barangPernahDipakaiWhere(),
    },
    select: { id: true },
  });
  const usedIds = new Set(used.map((item) => item.id));

  const parent = items.map((_, index) => index);
  const find = (x: number): number => {
    if (parent[x] !== x) parent[x] = find(parent[x]);
    return parent[x];
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const seenName = new Map<string, number>();
  const seenCode = new Map<string, number>();
  items.forEach((item, index) => {
    const name = String(item.name ?? "").trim().toLocaleLowerCase("id-ID");
    const code = String(item.code ?? "").trim().toLocaleLowerCase("id-ID");
    if (name) {
      const previous = seenName.get(name);
      if (previous !== undefined) union(index, previous);
      else seenName.set(name, index);
    }
    if (code) {
      const previous = seenCode.get(code);
      if (previous !== undefined) union(index, previous);
      else seenCode.set(code, index);
    }
  });

  const groups = new Map<number, number[]>();
  items.forEach((_, index) => {
    const key = find(index);
    const group = groups.get(key) ?? [];
    group.push(index);
    groups.set(key, group);
  });

  const keep = new Set<number>();
  for (const indexes of groups.values()) {
    if (indexes.length === 1) {
      keep.add(indexes[0]);
      continue;
    }
    const historical = indexes.filter((index) => usedIds.has(items[index].id));
    if (historical.length) {
      historical.forEach((index) => keep.add(index));
    } else {
      // Jika seluruh duplikat belum pernah dipakai, tampilkan satu master saja.
      const oldest = indexes.reduce((best, index) =>
        items[index].id < items[best].id ? index : best
      , indexes[0]);
      keep.add(oldest);
    }
  }
  return items.filter((_, index) => keep.has(index));
}


/**
 * Menambahkan ringkasan histori transaksi untuk membantu operator
 * membedakan master barang yang namanya mirip.
 */
export async function enrichBarangTransactionStats<T extends BarangDropdownItem>(
  items: T[],
): Promise<Array<T & { transactionCount: number; lastTransactionAt: Date | null }>> {
  if (!items.length) return [];

  const ids = items.map((item) => item.id);
  const counts = await prisma.barang.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      _count: {
        select: {
          stockCards: true,
          purchaseItems: true,
          outletPurchaseItems: true,
          receiptItems: true,
          outletReceiptItems: true,
          deliveryItems: true,
          deliveryRequestItems: true,
          outletSaleItems: true,
          outletStockOuts: true,
          outletTransferItems: true,
          outletWarehouseTransferItems: true,
          mutationStocks: true,
          stockMutations: true,
          stockOpnameItems: true,
          adjustmentItems: true,
          outletAdjustmentItems: true,
          manufactureOrderItems: true,
          stockWastes: true,
          wasteDocumentItems: true,
        },
      },
    },
  });

  const countMap = new Map<number, number>();
  for (const row of counts) {
    countMap.set(row.id, Object.values(row._count).reduce((sum, value) => sum + value, 0));
  }

  const [purchases, outletPurchases, requests, deliveries, transfers, receipts, outletReceipts] =
    await Promise.all([
      prisma.purchaseItem.findMany({ where: { barangId: { in: ids } }, select: { barangId: true, purchase: { select: { purchaseDate: true } } } }),
      prisma.outletPurchaseItem.findMany({ where: { barangId: { in: ids } }, select: { barangId: true, purchase: { select: { purchaseDate: true } } } }),
      prisma.deliveryRequestItem.findMany({ where: { barangId: { in: ids } }, select: { barangId: true, deliveryRequest: { select: { requestDate: true } } } }),
      prisma.deliveryItem.findMany({ where: { barangId: { in: ids } }, select: { barangId: true, delivery: { select: { deliveryDate: true } } } }),
      prisma.outletTransferItem.findMany({ where: { barangId: { in: ids } }, select: { barangId: true, transfer: { select: { transferDate: true } } } }),
      prisma.receiptItem.findMany({ where: { barangId: { in: ids } }, select: { barangId: true, receipt: { select: { receiptDate: true } } } }),
      prisma.outletReceiptItem.findMany({ where: { barangId: { in: ids } }, select: { barangId: true, receipt: { select: { receiptDate: true } } } }),
    ]);

  const latest = new Map<number, Date>();
  const remember = (barangId: number, value?: Date | null) => {
    if (!value) return;
    const previous = latest.get(barangId);
    if (!previous || value > previous) latest.set(barangId, value);
  };

  purchases.forEach((row) => remember(row.barangId, row.purchase.purchaseDate));
  outletPurchases.forEach((row) => remember(row.barangId, row.purchase.purchaseDate));
  requests.forEach((row) => remember(row.barangId, row.deliveryRequest.requestDate));
  deliveries.forEach((row) => remember(row.barangId, row.delivery.deliveryDate));
  transfers.forEach((row) => remember(row.barangId, row.transfer.transferDate));
  receipts.forEach((row) => remember(row.barangId, row.receipt.receiptDate));
  outletReceipts.forEach((row) => remember(row.barangId, row.receipt.receiptDate));

  return items.map((item) => ({
    ...item,
    transactionCount: countMap.get(item.id) ?? 0,
    lastTransactionAt: latest.get(item.id) ?? null,
  }));
}
