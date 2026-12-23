-- Additive migration: does not modify existing ERP or chat data.
CREATE TABLE "InternalDiscussion" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "authorId" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "InternalDiscussionReply" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "discussionId" INTEGER NOT NULL,
  "authorId" INTEGER NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InternalDiscussionReply_discussionId_fkey" FOREIGN KEY ("discussionId") REFERENCES "InternalDiscussion" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "InternalDiscussion_createdAt_idx" ON "InternalDiscussion"("createdAt");
CREATE INDEX "InternalDiscussionReply_discussionId_idx" ON "InternalDiscussionReply"("discussionId");
