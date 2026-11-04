
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_SIGNAL_TYPES = [
  "offer",
  "answer",
  "ice",
  "renegotiate",
  "screen-state",
] as const;

type SignalType = (typeof ALLOWED_SIGNAL_TYPES)[number];

const MAX_PAYLOAD_LENGTH = 1_000_000;
const MAX_REQUEST_BYTES = 1_100_000;

function jsonError(message: string, status: number) {
  return NextResponse.json(
    {
      success: false,
      error: message,
    },
    { status },
  );
}

function parsePositiveInteger(value: unknown): number | null {
  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    return null;
  }

  if (
    typeof value === "string" &&
    !/^[1-9]\d*$/.test(value)
  ) {
    return null;
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return null;
  }

  return parsed;
}

async function currentUser(request: NextRequest) {
  try {
    const raw = request.cookies.get("erp-session")?.value;

    if (!raw) {
      return null;
    }

    const session: unknown = JSON.parse(raw);

    if (
      !session ||
      typeof session !== "object" ||
      Array.isArray(session)
    ) {
      return null;
    }

    const id = parsePositiveInteger(
      (session as Record<string, unknown>).id,
    );

    if (id === null) {
      return null;
    }

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        active: true,
      },
    });

    if (!user || !user.active) {
      return null;
    }

    return user;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    // 1. Pastikan pengguna memiliki sesi yang valid.
    const user = await currentUser(request);

    if (!user) {
      return jsonError(
        "Sesi tidak valid. Silakan login kembali.",
        401,
      );
    }

    // 2. Validasi content type.
    const contentType =
      request.headers.get("content-type") || "";

    if (
      !contentType
        .toLowerCase()
        .includes("application/json")
    ) {
      return jsonError(
        "Content-Type harus application/json.",
        415,
      );
    }

    // 3. Tolak request terlalu besar sebelum membaca body.
    const contentLengthHeader =
      request.headers.get("content-length");

    if (contentLengthHeader !== null) {
      const contentLength = Number(contentLengthHeader);

      if (
        !Number.isFinite(contentLength) ||
        contentLength < 0
      ) {
        return jsonError(
          "Ukuran request tidak valid.",
          400,
        );
      }

      if (contentLength > MAX_REQUEST_BYTES) {
        return jsonError(
          "Ukuran request melebihi batas yang diizinkan.",
          413,
        );
      }
    }

    // 4. Baca body satu kali dan periksa ukuran aktual.
    let rawBody: string;

    try {
      rawBody = await request.text();
    } catch {
      return jsonError(
        "Body request tidak dapat dibaca.",
        400,
      );
    }

    const requestBytes = new TextEncoder().encode(
      rawBody,
    ).byteLength;

    if (requestBytes > MAX_REQUEST_BYTES) {
      return jsonError(
        "Ukuran request melebihi batas yang diizinkan.",
        413,
      );
    }

    if (!rawBody.trim()) {
      return jsonError("Body request kosong.", 400);
    }

    let parsedBody: unknown;

    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      return jsonError("Body JSON tidak valid.", 400);
    }

    if (
      !parsedBody ||
      typeof parsedBody !== "object" ||
      Array.isArray(parsedBody)
    ) {
      return jsonError(
        "Format request tidak valid.",
        400,
      );
    }

    const body = parsedBody as Record<string, unknown>;

    // 5. Validasi room.
    const roomId = parsePositiveInteger(body.roomId);

    if (roomId === null) {
      return jsonError("Room ID tidak valid.", 400);
    }

    // 6. Validasi jenis signal WebRTC.
    if (
      typeof body.type !== "string" ||
      !ALLOWED_SIGNAL_TYPES.includes(
        body.type as SignalType,
      )
    ) {
      return jsonError(
        "Tipe signal tidak valid.",
        400,
      );
    }

    const type = body.type as SignalType;

    // 7. Validasi penerima signal.
    let toUserId: number | null = null;

    if (
      body.toUserId !== undefined &&
      body.toUserId !== null
    ) {
      toUserId = parsePositiveInteger(body.toUserId);

      if (toUserId === null) {
        return jsonError(
          "User tujuan tidak valid.",
          400,
        );
      }

      if (toUserId === user.id) {
        return jsonError(
          "Signal tidak dapat dikirim ke diri sendiri.",
          400,
        );
      }
    }

    // 8. Validasi payload.
    let payload: string;

    try {
      if (typeof body.payload === "string") {
        payload = body.payload;

        // Pastikan string payload merupakan JSON yang valid.
        JSON.parse(payload);
      } else if (
        body.payload !== null &&
        typeof body.payload === "object"
      ) {
        payload = JSON.stringify(body.payload);
      } else {
        return jsonError(
          "Payload signal tidak valid.",
          400,
        );
      }
    } catch {
      return jsonError(
        "Format payload signal tidak valid.",
        400,
      );
    }

    if (
      !payload.trim() ||
      new TextEncoder().encode(payload).byteLength >
        MAX_PAYLOAD_LENGTH
    ) {
      return jsonError(
        "Payload signal kosong atau melebihi batas ukuran.",
        413,
      );
    }

    // 9. Pastikan room masih aktif.
    const room = await prisma.callRoom.findUnique({
      where: { id: roomId },
      select: {
        id: true,
        status: true,
      },
    });

    if (!room || room.status === "ENDED") {
      return jsonError(
        "Room panggilan tidak ditemukan atau sudah berakhir.",
        404,
      );
    }

    // 10. Pastikan pengirim merupakan peserta yang sudah JOINED.
    const sender = await prisma.callParticipant.findUnique({
      where: {
        roomId_userId: {
          roomId,
          userId: user.id,
        },
      },
      select: {
        status: true,
      },
    });

    if (!sender || sender.status !== "JOINED") {
      return jsonError(
        "Anda belum bergabung atau sudah keluar dari panggilan.",
        403,
      );
    }

    // 11. Jika signal ditujukan kepada peserta tertentu,
    // pastikan peserta tersebut juga JOINED di room yang sama.
    if (toUserId !== null) {
      const recipient =
        await prisma.callParticipant.findUnique({
          where: {
            roomId_userId: {
              roomId,
              userId: toUserId,
            },
          },
          select: {
            status: true,
          },
        });

      if (
        !recipient ||
        recipient.status !== "JOINED"
      ) {
        return jsonError(
          "Peserta tujuan belum bergabung atau tidak aktif di room ini.",
          400,
        );
      }
    }

    // 12. Simpan signal untuk diproses oleh peserta tujuan.
    const signal = await prisma.callSignal.create({
      data: {
        roomId,
        fromUserId: user.id,
        toUserId,
        type,
        payload,
      },
      select: {
        id: true,
        roomId: true,
        fromUserId: true,
        toUserId: true,
        type: true,
        payload: true,
        createdAt: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        signal,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error(
      "POST /api/calls/signals:",
      error,
    );

    return jsonError(
      "Terjadi kesalahan saat mengirim signal panggilan.",
      500,
    );
  }
}
