CREATE TABLE "CuttingProcess" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "number" TEXT NOT NULL,
    "outletId" INTEGER NOT NULL,
    "inputBarangId" INTEGER NOT NULL,
    "inputQty" REAL NOT NULL,
    "inputUnitCost" REAL NOT NULL DEFAULT 0,
    "saleableQty" REAL NOT NULL DEFAULT 0,
    "unitCostPerKg" REAL NOT NULL DEFAULT 0,
    "byproductQty" REAL NOT NULL DEFAULT 0,
    "processDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CuttingProcess_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CuttingProcess_inputBarangId_fkey" FOREIGN KEY ("inputBarangId") REFERENCES "Barang" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CuttingProcess_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CuttingProcess_number_key" ON "CuttingProcess"("number");
CREATE INDEX "CuttingProcess_outletId_processDate_idx" ON "CuttingProcess"("outletId", "processDate");
CREATE INDEX "CuttingProcess_inputBarangId_idx" ON "CuttingProcess"("inputBarangId");

CREATE TABLE "CuttingProcessLine" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "processId" INTEGER NOT NULL,
    "barangId" INTEGER NOT NULL,
    "outputType" TEXT NOT NULL,
    "qty" REAL NOT NULL,
    "unitCostPerBase" REAL NOT NULL DEFAULT 0,
    "totalCost" REAL NOT NULL DEFAULT 0,
    CONSTRAINT "CuttingProcessLine_processId_fkey" FOREIGN KEY ("processId") REFERENCES "CuttingProcess" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CuttingProcessLine_barangId_fkey" FOREIGN KEY ("barangId") REFERENCES "Barang" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "CuttingProcessLine_processId_idx" ON "CuttingProcessLine"("processId");
CREATE INDEX "CuttingProcessLine_barangId_idx" ON "CuttingProcessLine"("barangId");
