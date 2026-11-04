CREATE TABLE "FinancialManualEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" DATETIME NOT NULL,
    "outletId" INTEGER,
    "category" TEXT NOT NULL,
    "accountCode" TEXT,
    "description" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "entryType" TEXT NOT NULL DEFAULT 'EXPENSE',
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FinancialManualEntry_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "FinancialManualEntry_date_idx" ON "FinancialManualEntry"("date");
CREATE INDEX "FinancialManualEntry_outletId_idx" ON "FinancialManualEntry"("outletId");
CREATE INDEX "FinancialManualEntry_entryType_idx" ON "FinancialManualEntry"("entryType");
