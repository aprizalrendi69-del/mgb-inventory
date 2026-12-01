CREATE TABLE "OutletWarehouseTransfer" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "number" TEXT NOT NULL,
  "outletId" INTEGER NOT NULL,
  "transferDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" TEXT NOT NULL DEFAULT 'SENT',
  "remarks" TEXT,
  "createdById" INTEGER,
  "receivedById" INTEGER,
  "receivedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "OutletWarehouseTransfer_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OutletWarehouseTransfer_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "OutletWarehouseTransfer_receivedById_fkey" FOREIGN KEY ("receivedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "OutletWarehouseTransfer_number_key" ON "OutletWarehouseTransfer"("number");
CREATE INDEX "OutletWarehouseTransfer_outletId_idx" ON "OutletWarehouseTransfer"("outletId");
CREATE INDEX "OutletWarehouseTransfer_status_idx" ON "OutletWarehouseTransfer"("status");
CREATE INDEX "OutletWarehouseTransfer_transferDate_idx" ON "OutletWarehouseTransfer"("transferDate");

CREATE TABLE "OutletWarehouseTransferItem" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "transferId" INTEGER NOT NULL,
  "barangId" INTEGER NOT NULL,
  "qty" REAL NOT NULL,
  "receivedQty" REAL NOT NULL DEFAULT 0,
  "unitPrice" REAL NOT NULL DEFAULT 0,
  CONSTRAINT "OutletWarehouseTransferItem_transferId_fkey" FOREIGN KEY ("transferId") REFERENCES "OutletWarehouseTransfer" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OutletWarehouseTransferItem_barangId_fkey" FOREIGN KEY ("barangId") REFERENCES "Barang" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "OutletWarehouseTransferItem_transferId_idx" ON "OutletWarehouseTransferItem"("transferId");
CREATE INDEX "OutletWarehouseTransferItem_barangId_idx" ON "OutletWarehouseTransferItem"("barangId");
