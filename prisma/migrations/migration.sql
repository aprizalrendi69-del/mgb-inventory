-- MGB Inventory: soft-hide notification rows per recipient.
-- Run this migration before deploying the revised notification API.

ALTER TABLE "PurchaseCommentMention" ADD COLUMN "hiddenAt" DATETIME;
ALTER TABLE "OutletTransferCommentMention" ADD COLUMN "hiddenAt" DATETIME;
ALTER TABLE "PayableReminderLog" ADD COLUMN "hiddenAt" DATETIME;
ALTER TABLE "NotificationEvent" ADD COLUMN "hiddenAt" DATETIME;

CREATE INDEX "PurchaseCommentMention_userId_hiddenAt_createdAt_idx"
ON "PurchaseCommentMention"("userId", "hiddenAt", "createdAt");

CREATE INDEX "OutletTransferCommentMention_userId_hiddenAt_createdAt_idx"
ON "OutletTransferCommentMention"("userId", "hiddenAt", "createdAt");

CREATE INDEX "PayableReminderLog_userId_hiddenAt_createdAt_idx"
ON "PayableReminderLog"("userId", "hiddenAt", "createdAt");

CREATE INDEX "NotificationEvent_userId_hiddenAt_createdAt_idx"
ON "NotificationEvent"("userId", "hiddenAt", "createdAt");
