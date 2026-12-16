/**
 * Shared eligibility filter for barang selectors.
 *
 * A barang is selectable when it has positive current stock or at least one
 * positive-quantity operational transaction. Master-create records alone,
 * empty inventory rows, inactive mappings and zero-quantity rows do not count.
 * Historical records are intentionally retained; this filter never mutates data.
 */
export function barangPernahDipakaiWhere() {
  return {
    OR: [
      { stock: { gt: 0 } },
      { inventory: { is: { stock: { gt: 0 } } } },
      { batchStocks: { some: { qty: { gt: 0 } } } },
      { outletStocks: { some: { stock: { gt: 0 } } } },
      { stockCards: { some: { OR: [{ qtyIn: { gt: 0 } }, { qtyOut: { gt: 0 } }] } } },
      { purchaseItems: { some: { qty: { gt: 0 } } } },
      { outletPurchaseItems: { some: { qty: { gt: 0 } } } },
      { receiptItems: { some: { qty: { gt: 0 } } } },
      { outletReceiptItems: { some: { qty: { gt: 0 } } } },
      { deliveryItems: { some: { qty: { gt: 0 }, voided: false } } },
      { deliveryRequestItems: { some: { qty: { gt: 0 } } } },
      { outletSaleItems: { some: { qty: { gt: 0 } } } },
      { outletStockOuts: { some: { qtyProcessed: { gt: 0 } } } },
      { outletTransferItems: { some: { qty: { gt: 0 }, voided: false } } },
      { outletWarehouseTransferItems: { some: { qty: { gt: 0 } } } },
      { mutationStocks: { some: { qty: { gt: 0 } } } },
      { stockMutations: { some: { qty: { gt: 0 } } } },
      { stockOpnameItems: { some: { OR: [{ systemQty: { gt: 0 } }, { physicalQty: { gt: 0 } }, { difference: { not: 0 } }] } } },
      { adjustmentItems: { some: { qty: { gt: 0 } } } },
      { outletAdjustmentItems: { some: { qty: { gt: 0 } } } },
      { manufactureOrderItems: { some: { OR: [{ plannedQty: { gt: 0 } }, { actualQty: { gt: 0 } }] } } },
      { stockWastes: { some: { OR: [{ qtyProcessed: { gt: 0 } }, { wasteQty: { gt: 0 } }, { netQty: { gt: 0 } }] } } },
      { wasteDocumentItems: { some: { wasteQty: { gt: 0 } } } },
    ],
  };
}
