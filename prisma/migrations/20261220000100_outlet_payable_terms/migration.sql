-- Additive only: existing payables and due dates are not rewritten.
ALTER TABLE "PurchasePayable" ADD COLUMN "tempoBasis" TEXT;
ALTER TABLE "PurchasePayable" ADD COLUMN "tempoDays" INTEGER;
ALTER TABLE "PurchasePayable" ADD COLUMN "invoiceExchangeDate" DATETIME;
