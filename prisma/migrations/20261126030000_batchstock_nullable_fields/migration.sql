PRAGMA defer_foreign_keys=ON;
ALTER TABLE "BatchStock" RENAME TO "BatchStock_old";
CREATE TABLE "BatchStock" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "barangId" INTEGER NOT NULL,
  "batchNumber" TEXT,
  "expiredDate" DATETIME,
  "qty" REAL NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  "sourceTransferNumber" TEXT,
  CONSTRAINT "BatchStock_barangId_fkey" FOREIGN KEY ("barangId") REFERENCES "Barang" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "BatchStock" ("id","barangId","batchNumber","expiredDate","qty","createdAt","updatedAt","sourceTransferNumber")
SELECT "id","barangId","batchNumber","expiredDate","qty","createdAt","updatedAt","sourceTransferNumber" FROM "BatchStock_old";
DROP TABLE "BatchStock_old";
CREATE INDEX "BatchStock_barangId_idx" ON "BatchStock"("barangId");
CREATE INDEX "BatchStock_sourceTransferNumber_idx" ON "BatchStock"("sourceTransferNumber");
