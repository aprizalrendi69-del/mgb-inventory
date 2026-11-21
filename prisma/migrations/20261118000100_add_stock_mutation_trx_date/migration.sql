
-- Preserve createdAt as actual audit/entry time.
-- trxDate initially uses createdAt for existing records.

ALTER TABLE "StockMutation"
ADD COLUMN "trxDate" DATETIME;

UPDATE "StockMutation"
SET "trxDate" = "createdAt"
WHERE "trxDate" IS NULL;
