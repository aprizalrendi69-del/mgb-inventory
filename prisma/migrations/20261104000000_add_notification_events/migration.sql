CREATE TABLE "NotificationEvent" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "userId" INTEGER NOT NULL,
  "actorId" INTEGER,
  "type" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "link" TEXT,
  "outletPurchaseId" INTEGER,
  "transferId" INTEGER,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "readAt" DATETIME,
  CONSTRAINT "NotificationEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "NotificationEvent_userId_readAt_createdAt_idx" ON "NotificationEvent"("userId", "readAt", "createdAt");
CREATE INDEX "NotificationEvent_outletPurchaseId_idx" ON "NotificationEvent"("outletPurchaseId");
CREATE INDEX "NotificationEvent_transferId_idx" ON "NotificationEvent"("transferId");
