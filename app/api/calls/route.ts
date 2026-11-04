
import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MISSED_CALL_MARKER = "__MGB_CALL_EVENT__:MISSED";

const roomInclude = {
  participants: {
    include: {
      user: {
        select: {
          id: true,
          fullname: true,
          username: true,
          photo: true,
          role: true,
        },
      },
    },
  },
  host: {
    select: {
      id: true,
      fullname: true,
      username: true,
    },
  },
} as const;

type JsonObject = Record<string, unknown>;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { success: false, error },
    { status }
  );
}

function isObject(value: unknown): value is JsonObject {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

async function readBody(
  request: NextRequest
): Promise<JsonObject | null> {
  try {
    const contentType = request.headers.get("content-type") ?? "";

    if (!contentType.toLowerCase().includes("application/json")) {
      return null;
    }

    const body: unknown = await request.json();

    return isObject(body) ? body : null;
  } catch {
    return null;
  }
}

async function currentUser(request: NextRequest) {
  try {
    const raw = request.cookies.get("erp-session")?.value;

    if (!raw) return null;

    const session: unknown = JSON.parse(raw);

    if (!isObject(session)) return null;

    const id = Number(session.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return null;
    }

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        fullname: true,
        username: true,
        photo: true,
        role: true,
        active: true,
      },
    });

    if (!user || !user.active) return null;

    return user;
  } catch (error) {
    console.error("Autentikasi /api/calls gagal:", error);
    return null;
  }
}

function validId(value: unknown): number | null {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const id = Number(value);

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validAfter(value: string | null): number | null {
  if (value === null || value === "") return 0;

  if (!/^\d+$/.test(value)) return null;

  const after = Number(value);

  return Number.isSafeInteger(after) && after >= 0
    ? after
    : null;
}

async function getRoomForMember(
  roomId: number,
  userId: number
) {
  const participant = await prisma.callParticipant.findUnique({
    where: {
      roomId_userId: {
        roomId,
        userId,
      },
    },
  });

  if (!participant) return null;

  const room = await prisma.callRoom.findUnique({
    where: { id: roomId },
    include: roomInclude,
  });

  if (!room) return null;

  return { participant, room };
}

/**
 * Membuat event panggilan tak terjawab di ruang chat.
 *
 * Aturan:
 * - Hanya berlaku untuk panggilan DIRECT.
 * - Hanya caller/host yang mengakhiri panggilan.
 * - Penerima harus masih berstatus RINGING.
 * - Decline tidak membuat event missed call.
 * - Satu room hanya menghasilkan satu event.
 *
 * Event disimpan sebagai ChatMessage agar tetap tersedia
 * setelah halaman chat ditutup atau dimuat ulang.
 * Tidak membutuhkan tabel baru atau perubahan schema.
 */
async function createMissedCallEvent(
  tx: Prisma.TransactionClient,
  room: {
    id: number;
    kind: string;
    conversationId: number | null;
    mediaMode: string;
    hostId: number;
  },
  caller: {
    id: number;
    fullname: string | null;
    username: string;
  },
  now: Date
) {
  if (
    room.kind !== "DIRECT" ||
    !room.conversationId ||
    room.hostId !== caller.id
  ) {
    return;
  }

  // Cari penerima yang belum menjawab panggilan.
  const waitingRecipients = await tx.callParticipant.findMany({
    where: {
      roomId: room.id,
      userId: { not: caller.id },
      status: "RINGING",
    },
    select: {
      userId: true,
    },
  });

  // Tidak ada penerima yang masih menunggu.
  // Artinya tidak ada missed call yang perlu dicatat.
  if (waitingRecipients.length === 0) {
    return;
  }

  // Marker unik berdasarkan ID room untuk mencegah duplikasi.
  const markerPrefix = `${MISSED_CALL_MARKER}:${room.id}:`;

  const existingEvent = await tx.chatMessage.findFirst({
    where: {
      conversationId: room.conversationId,
      message: {
        startsWith: markerPrefix,
      },
    },
    select: {
      id: true,
    },
  });

  if (existingEvent) {
    return;
  }

  const callerName =
    caller.fullname?.trim() ||
    caller.username ||
    "Pengguna";

  const payload = {
    version: 1,
    type: "MISSED_CALL",
    roomId: room.id,
    mediaMode: room.mediaMode,
    callerId: caller.id,
    callerName,
    createdAt: now.toISOString(),
  };

  const message =
    `${markerPrefix}${JSON.stringify(payload)}`;

  await tx.chatMessage.create({
    data: {
      conversationId: room.conversationId,
      senderId: caller.id,
      message,
      createdAt: now,
    },
  });
}

export async function GET(request: NextRequest) {
  const user = await currentUser(request);

  if (!user) {
    return jsonError(
      "Sesi tidak valid. Silakan login kembali.",
      401
    );
  }

  try {
    const url = new URL(request.url);
    const roomIdParam = url.searchParams.get("roomId");
    const afterParam = url.searchParams.get("after");

    if (roomIdParam !== null) {
      const roomId = validId(roomIdParam);

      if (roomId === null) {
        return jsonError("ID panggilan tidak valid.", 400);
      }

      const after = validAfter(afterParam);

      if (after === null) {
        return jsonError(
          "Parameter after tidak valid.",
          400
        );
      }

      const membership = await getRoomForMember(
        roomId,
        user.id
      );

      if (!membership) {
        return jsonError(
          "Panggilan tidak ditemukan atau Anda bukan pesertanya.",
          404
        );
      }

      const { participant, room } = membership;

      if (
        participant.status === "LEFT" &&
        room.status !== "ENDED"
      ) {
        return jsonError(
          "Anda sudah meninggalkan panggilan ini.",
          403
        );
      }

      const signals =
        room.status === "ENDED"
          ? []
          : await prisma.callSignal.findMany({
              where: {
                roomId,
                id: { gt: after },
                fromUserId: { not: user.id },
                OR: [
                  { toUserId: null },
                  { toUserId: user.id },
                ],
              },
              orderBy: { id: "asc" },
              take: 100,
            });

      return NextResponse.json({
        success: true,
        room,
        signals,
      });
    }

    const rooms = await prisma.callRoom.findMany({
      where: {
        status: {
          in: ["RINGING", "ACTIVE"],
        },
        participants: {
          some: {
            userId: user.id,
            status: {
              in: ["RINGING", "JOINED"],
            },
          },
        },
      },
      include: roomInclude,
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    return NextResponse.json({
      success: true,
      rooms,
    });
  } catch (error) {
    console.error("GET /api/calls:", error);

    return jsonError(
      "Gagal mengambil data panggilan.",
      500
    );
  }
}

export async function POST(request: NextRequest) {
  const user = await currentUser(request);

  if (!user) {
    return jsonError(
      "Sesi tidak valid. Silakan login kembali.",
      401
    );
  }

  const body = await readBody(request);

  if (!body) {
    return jsonError(
      "Body JSON tidak valid. Pastikan Content-Type adalah application/json.",
      400
    );
  }

  try {
    const action = String(body.action ?? "").trim();

    if (action === "create") {
      const kind =
        body.kind === "MEETING" ? "MEETING" : "DIRECT";

      const mediaMode =
        body.mediaMode === "AUDIO" ? "AUDIO" : "VIDEO";

      let userIds: number[] = [user.id];
      let conversationId: number | null = null;

      if (kind === "DIRECT") {
        const parsedConversationId = validId(
          body.conversationId
        );

        if (parsedConversationId === null) {
          return jsonError(
            "ID percakapan tidak valid untuk panggilan pribadi.",
            400
          );
        }

        conversationId = parsedConversationId;

        const chatParticipants =
          await prisma.chatParticipant.findMany({
            where: { conversationId },
            select: { userId: true },
          });

        const participantIds = [
          ...new Set(
            chatParticipants.map(
              (participant) => participant.userId
            )
          ),
        ];

        if (!participantIds.includes(user.id)) {
          return jsonError(
            "Anda bukan peserta percakapan ini.",
            403
          );
        }

        if (participantIds.length < 2) {
          return jsonError(
            "Percakapan ini belum memiliki lawan bicara.",
            400
          );
        }

        userIds = participantIds;
      }

      // Meeting dapat dibuat dari halaman awal chat tanpa conversationId.
      // Panggilan DIRECT tetap wajib memiliki percakapan yang valid.
      const roomCode = randomBytes(6)
        .toString("hex")
        .toUpperCase();

      const now = new Date();

      const room = await prisma.callRoom.create({
        data: {
          roomCode,
          kind,
          mediaMode,
          status:
            kind === "MEETING" ? "ACTIVE" : "RINGING",
          hostId: user.id,
          conversationId,
          participants: {
            create: userIds.map((userId) => ({
              userId,
              status:
                userId === user.id ? "JOINED" : "RINGING",
              joinedAt:
                userId === user.id ? now : null,
            })),
          },
        },
        include: roomInclude,
      });

      return NextResponse.json(
        {
          success: true,
          message:
            kind === "MEETING"
              ? "Meeting berhasil dibuat."
              : "Panggilan berhasil dibuat.",
          room,
        },
        { status: 201 }
      );
    }

    if (action === "join-code") {
      const roomCode = String(body.roomCode ?? "")
        .trim()
        .toUpperCase();

      if (!roomCode || roomCode.length > 32) {
        return jsonError(
          "Kode meeting tidak valid.",
          400
        );
      }

      const room = await prisma.callRoom.findUnique({
        where: { roomCode },
      });

      if (!room || room.kind !== "MEETING") {
        return jsonError(
          "Kode meeting tidak ditemukan. Periksa kembali kode yang dimasukkan.",
          404
        );
      }

      if (room.status === "ENDED") {
        return jsonError(
          "Meeting ini sudah berakhir. Minta host membuat meeting baru.",
          410
        );
      }

      const existingParticipant =
        await prisma.callParticipant.findUnique({
          where: {
            roomId_userId: {
              roomId: room.id,
              userId: user.id,
            },
          },
        });

      if (existingParticipant?.status === "LEFT") {
        return jsonError(
          "Anda sudah meninggalkan meeting ini dan tidak dapat masuk kembali dengan kode yang sama.",
          403
        );
      }

      const now = new Date();

      await prisma.callParticipant.upsert({
        where: {
          roomId_userId: {
            roomId: room.id,
            userId: user.id,
          },
        },
        create: {
          roomId: room.id,
          userId: user.id,
          status: "JOINED",
          joinedAt: now,
          leftAt: null,
        },
        update: {
          status: "JOINED",
          joinedAt: now,
          leftAt: null,
        },
      });

      const updatedRoom = await prisma.callRoom.update({
        where: { id: room.id },
        data: { status: "ACTIVE" },
        include: roomInclude,
      });

      return NextResponse.json({
        success: true,
        message: "Berhasil bergabung ke meeting.",
        room: updatedRoom,
      });
    }

    return jsonError(
      `Action "${action || "(kosong)"}" tidak dikenal. Gunakan "create" atau "join-code".`,
      400
    );
  } catch (error) {
    console.error("POST /api/calls:", error);

    return jsonError(
      "Gagal memproses panggilan. Periksa log server untuk detail kesalahan.",
      500
    );
  }
}

export async function PATCH(request: NextRequest) {
  const user = await currentUser(request);

  if (!user) {
    return jsonError(
      "Sesi tidak valid. Silakan login kembali.",
      401
    );
  }

  const body = await readBody(request);

  if (!body) {
    return jsonError("Body JSON tidak valid.", 400);
  }

  const roomId = validId(body.roomId);

  if (roomId === null) {
    return jsonError("ID panggilan tidak valid.", 400);
  }

  const action = String(body.action ?? "").trim();

  const allowedActions = [
    "accept",
    "join",
    "decline",
    "leave",
    "end",
  ];

  if (!allowedActions.includes(action)) {
    return jsonError("Action tidak dikenal.", 400);
  }

  try {
    const membership = await getRoomForMember(
      roomId,
      user.id
    );

    if (!membership) {
      return jsonError(
        "Panggilan tidak ditemukan atau Anda bukan pesertanya.",
        404
      );
    }

    const { participant, room } = membership;

    if (room.status === "ENDED") {
      return jsonError(
        "Panggilan ini sudah berakhir.",
        410
      );
    }

    const now = new Date();

    if (action === "accept" || action === "join") {
      if (participant.status === "LEFT") {
        return jsonError(
          "Anda sudah meninggalkan panggilan ini.",
          403
        );
      }

      if (
        action === "accept" &&
        participant.status !== "RINGING"
      ) {
        return jsonError(
          "Panggilan ini tidak sedang menunggu jawaban Anda.",
          400
        );
      }

      if (
        action === "join" &&
        room.kind !== "MEETING" &&
        participant.status !== "RINGING" &&
        participant.status !== "JOINED"
      ) {
        return jsonError(
          "Anda tidak dapat bergabung ke panggilan ini.",
          403
        );
      }

      await prisma.$transaction(async (tx) => {
        await tx.callParticipant.update({
          where: { id: participant.id },
          data: {
            status: "JOINED",
            joinedAt: now,
            leftAt: null,
          },
        });

        await tx.callRoom.update({
          where: { id: roomId },
          data: { status: "ACTIVE" },
        });
      });
    } else if (
      action === "decline" ||
      action === "leave"
    ) {
      if (participant.status === "LEFT") {
        return NextResponse.json({
          success: true,
          message: "Anda sudah meninggalkan panggilan.",
          room,
        });
      }

      await prisma.$transaction(async (tx) => {
        /*
         * Jika caller menutup panggilan pribadi ketika
         * penerima masih RINGING, simpan event missed call.
         *
         * Sengaja tidak dijalankan pada action "decline".
         */
        if (
          action === "leave" &&
          room.kind === "DIRECT" &&
          room.hostId === user.id
        ) {
          await createMissedCallEvent(
            tx,
            room,
            user,
            now
          );
        }

        await tx.callParticipant.update({
          where: { id: participant.id },
          data: {
            status: "LEFT",
            leftAt: now,
          },
        });

        if (room.kind === "DIRECT") {
          if (action === "leave") {
            await tx.callRoom.update({
              where: { id: roomId },
              data: {
                status: "ENDED",
                endedAt: now,
              },
            });

            await tx.callParticipant.updateMany({
              where: {
                roomId,
                status: {
                  in: ["JOINED", "RINGING"],
                },
              },
              data: {
                status: "LEFT",
                leftAt: now,
              },
            });
          } else {
            const remainingRinging =
              await tx.callParticipant.count({
                where: {
                  roomId,
                  status: "RINGING",
                },
              });

            const remainingJoined =
              await tx.callParticipant.count({
                where: {
                  roomId,
                  status: "JOINED",
                },
              });

            if (
              remainingRinging === 0 &&
              remainingJoined === 0
            ) {
              await tx.callRoom.update({
                where: { id: roomId },
                data: {
                  status: "ENDED",
                  endedAt: now,
                },
              });
            }
          }
        } else if (action === "leave") {
          const remainingJoined =
            await tx.callParticipant.count({
              where: {
                roomId,
                status: "JOINED",
              },
            });

          if (remainingJoined === 0) {
            await tx.callRoom.update({
              where: { id: roomId },
              data: {
                status: "ENDED",
                endedAt: now,
              },
            });

            await tx.callParticipant.updateMany({
              where: {
                roomId,
                status: "RINGING",
              },
              data: {
                status: "LEFT",
                leftAt: now,
              },
            });
          }
        }
      });
    } else if (action === "end") {
      if (room.hostId !== user.id) {
        return jsonError(
          "Hanya host yang dapat mengakhiri panggilan untuk semua peserta.",
          403
        );
      }

      await prisma.$transaction(async (tx) => {
        // Catat missed call sebelum status peserta diubah menjadi LEFT.
        await createMissedCallEvent(
          tx,
          room,
          user,
          now
        );

        await tx.callRoom.update({
          where: { id: roomId },
          data: {
            status: "ENDED",
            endedAt: now,
          },
        });

        await tx.callParticipant.updateMany({
          where: {
            roomId,
            status: {
              in: ["JOINED", "RINGING"],
            },
          },
          data: {
            status: "LEFT",
            leftAt: now,
          },
        });
      });
    }

    const updatedRoom = await prisma.callRoom.findUnique({
      where: { id: roomId },
      include: roomInclude,
    });

    return NextResponse.json({
      success: true,
      message: "Status panggilan berhasil diperbarui.",
      room: updatedRoom,
    });
  } catch (error) {
    console.error("PATCH /api/calls:", error);

    return jsonError(
      "Gagal memperbarui status panggilan.",
      500
    );
  }
}
