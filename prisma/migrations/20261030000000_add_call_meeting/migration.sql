-- MGB Inventory: internal voice/video calls and meeting rooms
CREATE TABLE "CallRoom" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "roomCode" TEXT NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'DIRECT',
  "mediaMode" TEXT NOT NULL DEFAULT 'VIDEO',
  "status" TEXT NOT NULL DEFAULT 'RINGING',
  "conversationId" INTEGER,
  "hostId" INTEGER NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  "endedAt" DATETIME,
  CONSTRAINT "CallRoom_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CallRoom_roomCode_key" ON "CallRoom"("roomCode");
CREATE INDEX "CallRoom_status_createdAt_idx" ON "CallRoom"("status", "createdAt");
CREATE INDEX "CallRoom_conversationId_idx" ON "CallRoom"("conversationId");

CREATE TABLE "CallParticipant" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "roomId" INTEGER NOT NULL,
  "userId" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'RINGING',
  "joinedAt" DATETIME,
  "leftAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CallParticipant_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "CallRoom" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CallParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CallParticipant_roomId_userId_key" ON "CallParticipant"("roomId", "userId");
CREATE INDEX "CallParticipant_userId_status_idx" ON "CallParticipant"("userId", "status");
CREATE INDEX "CallParticipant_roomId_status_idx" ON "CallParticipant"("roomId", "status");

CREATE TABLE "CallSignal" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "roomId" INTEGER NOT NULL,
  "fromUserId" INTEGER NOT NULL,
  "toUserId" INTEGER,
  "type" TEXT NOT NULL,
  "payload" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CallSignal_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "CallRoom" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CallSignal_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CallSignal_roomId_id_idx" ON "CallSignal"("roomId", "id");
CREATE INDEX "CallSignal_toUserId_id_idx" ON "CallSignal"("toUserId", "id");
