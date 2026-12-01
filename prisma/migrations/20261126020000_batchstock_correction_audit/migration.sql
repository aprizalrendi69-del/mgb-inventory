CREATE TABLE "BatchStockCorrection" ("id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT, "batchStockId" INTEGER NOT NULL, "transferNumber" TEXT NOT NULL, "oldBatchNumber" TEXT, "newBatchNumber" TEXT, "oldExpiredDate" DATETIME, "newExpiredDate" DATETIME, "reason" TEXT NOT NULL, "correctedById" INTEGER, "correctedByName" TEXT NOT NULL, "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "BatchStockCorrection_batchStockId_idx" ON "BatchStockCorrection"("batchStockId");
CREATE INDEX "BatchStockCorrection_transferNumber_idx" ON "BatchStockCorrection"("transferNumber");
CREATE INDEX "BatchStockCorrection_createdAt_idx" ON "BatchStockCorrection"("createdAt");
