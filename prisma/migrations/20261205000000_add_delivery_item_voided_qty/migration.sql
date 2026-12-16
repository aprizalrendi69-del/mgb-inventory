ALTER TABLE "DeliveryItem" ADD COLUMN "voidedQty" REAL NOT NULL DEFAULT 0;

CREATE TABLE "DeliveryItemVoid" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "deliveryItemId" INTEGER NOT NULL,
  "qty" REAL NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" INTEGER,
  CONSTRAINT "DeliveryItemVoid_deliveryItemId_fkey" FOREIGN KEY ("deliveryItemId") REFERENCES "DeliveryItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "DeliveryItemVoid_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "DeliveryItemVoid_deliveryItemId_idx" ON "DeliveryItemVoid"("deliveryItemId");
CREATE INDEX "DeliveryItemVoid_createdAt_idx" ON "DeliveryItemVoid"("createdAt");
CREATE INDEX "DeliveryItemVoid_userId_idx" ON "DeliveryItemVoid"("userId");
