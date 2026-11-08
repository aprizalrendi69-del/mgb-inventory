-- CreateTable
CREATE TABLE "StatusPost" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "authorId" INTEGER NOT NULL,
    "content" TEXT NOT NULL DEFAULT '',
    "imageUrl" TEXT,
    "theme" TEXT NOT NULL DEFAULT 'emerald',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    CONSTRAINT "StatusPost_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StatusLike" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "postId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StatusLike_postId_fkey" FOREIGN KEY ("postId") REFERENCES "StatusPost" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StatusLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StatusComment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "postId" INTEGER NOT NULL,
    "authorId" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StatusComment_postId_fkey" FOREIGN KEY ("postId") REFERENCES "StatusPost" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StatusComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "StatusPost_expiresAt_createdAt_idx" ON "StatusPost"("expiresAt", "createdAt");
CREATE INDEX "StatusPost_authorId_createdAt_idx" ON "StatusPost"("authorId", "createdAt");
CREATE UNIQUE INDEX "StatusLike_postId_userId_key" ON "StatusLike"("postId", "userId");
CREATE INDEX "StatusLike_userId_createdAt_idx" ON "StatusLike"("userId", "createdAt");
CREATE INDEX "StatusComment_postId_createdAt_idx" ON "StatusComment"("postId", "createdAt");
CREATE INDEX "StatusComment_authorId_createdAt_idx" ON "StatusComment"("authorId", "createdAt");
