CREATE TABLE "NetSalesRecord" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "outletId" INTEGER NOT NULL,
    "periodDate" DATETIME NOT NULL,
    "netSales" REAL NOT NULL DEFAULT 0,
    "note" TEXT,
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "NetSalesRecord_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "NetSalesRecord_outletId_periodDate_key" ON "NetSalesRecord"("outletId", "periodDate");
CREATE INDEX "NetSalesRecord_periodDate_idx" ON "NetSalesRecord"("periodDate");
