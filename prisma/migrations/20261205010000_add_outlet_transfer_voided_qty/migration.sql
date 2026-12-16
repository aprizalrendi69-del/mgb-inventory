-- Preserve the original transfer quantity and store partial void separately.
ALTER TABLE "OutletTransferItem" ADD COLUMN "voidedQty" REAL NOT NULL DEFAULT 0;

-- Backfill from DeliveryItem for central Delivery -> OutletTransfer records.
-- This also repairs records created by the earlier partial-void implementation,
-- which reduced OutletTransferItem.qty instead of preserving the original qty.
UPDATE "OutletTransferItem"
SET
  "qty" = COALESCE((
    SELECT di."qty"
    FROM "OutletTransfer" ot
    INNER JOIN "Delivery" d ON ot."number" = ('TRF-' || d."number")
    INNER JOIN "DeliveryItem" di ON di."deliveryId" = d."id"
    WHERE ot."id" = "OutletTransferItem"."transferId"
      AND di."barangId" = "OutletTransferItem"."barangId"
    ORDER BY di."id" ASC
    LIMIT 1
  ), "qty"),
  "voidedQty" = COALESCE((
    SELECT di."voidedQty"
    FROM "OutletTransfer" ot
    INNER JOIN "Delivery" d ON ot."number" = ('TRF-' || d."number")
    INNER JOIN "DeliveryItem" di ON di."deliveryId" = d."id"
    WHERE ot."id" = "OutletTransferItem"."transferId"
      AND di."barangId" = "OutletTransferItem"."barangId"
    ORDER BY di."id" ASC
    LIMIT 1
  ), 0)
WHERE EXISTS (
  SELECT 1
  FROM "OutletTransfer" ot
  INNER JOIN "Delivery" d ON ot."number" = ('TRF-' || d."number")
  INNER JOIN "DeliveryItem" di ON di."deliveryId" = d."id"
  WHERE ot."id" = "OutletTransferItem"."transferId"
    AND di."barangId" = "OutletTransferItem"."barangId"
);

UPDATE "OutletTransferItem"
SET "voided" = CASE
  WHEN "voidedQty" >= "qty" - 0.000001 THEN 1
  ELSE 0
END
WHERE "voidedQty" > 0;
