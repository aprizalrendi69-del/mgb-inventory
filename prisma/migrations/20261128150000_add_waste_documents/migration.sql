-- Additive Waste Pusat multi-item support. Existing StockWaste rows are untouched.
CREATE TABLE "WasteDocument" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "number" TEXT NOT NULL,
    "stockWasteId" INTEGER NOT NULL,
    "trxDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "createdBy" INTEGER,
    "approvedBy" INTEGER,
    "approvedAt" DATETIME,
    CONSTRAINT "WasteDocument_stockWasteId_fkey" FOREIGN KEY ("stockWasteId") REFERENCES "StockWaste" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "WasteDocument_number_key" ON "WasteDocument"("number");
CREATE UNIQUE INDEX "WasteDocument_stockWasteId_key" ON "WasteDocument"("stockWasteId");
CREATE INDEX "WasteDocument_trxDate_idx" ON "WasteDocument"("trxDate");
CREATE INDEX "WasteDocument_status_idx" ON "WasteDocument"("status");

CREATE TABLE "WasteDocumentItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "documentId" INTEGER NOT NULL,
    "barangId" INTEGER NOT NULL,
    "wasteQty" REAL NOT NULL,
    "unitCost" REAL NOT NULL DEFAULT 0,
    "totalCost" REAL NOT NULL DEFAULT 0,
    CONSTRAINT "WasteDocumentItem_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "WasteDocument" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WasteDocumentItem_barangId_fkey" FOREIGN KEY ("barangId") REFERENCES "Barang" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "WasteDocumentItem_documentId_idx" ON "WasteDocumentItem"("documentId");
CREATE INDEX "WasteDocumentItem_barangId_idx" ON "WasteDocumentItem"("barangId");
