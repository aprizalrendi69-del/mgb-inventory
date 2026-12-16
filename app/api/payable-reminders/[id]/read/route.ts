
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

const ALLOWED_ROLES = [
  "ADMIN",
  "MANAGER",
  "PURCHASING",
  "FINANCE",
] as const;

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const store = await cookies();

    const token =
      store.get("erp-session")?.value ??
      store.get("session")?.value;

    if (!token) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    let userId = 0;
    let userRole = "";

    try {
      const session = await prisma.session.findUnique({
        where: { token },
        select: {
          expiresAt: true,
          user: {
            select: {
              id: true,
              active: true,
              role: true,
            },
          },
        },
      });

      if (session) {
        if (
          session.expiresAt <= new Date() ||
          !session.user.active
        ) {
          return NextResponse.json(
            { error: "Unauthorized" },
            { status: 401 }
          );
        }

        userId = session.user.id;
        userRole = session.user.role;
      } else {
        const parsed = JSON.parse(
          decodeURIComponent(token)
        );

        userId = Number(
          parsed?.user?.id ??
          parsed?.data?.user?.id ??
          parsed?.id
        );

        if (!Number.isInteger(userId) || userId <= 0) {
          return NextResponse.json(
            { error: "Unauthorized" },
            { status: 401 }
          );
        }

        // Ambil role dan status aktif terbaru dari database.
        const fallbackUser = await prisma.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            active: true,
            role: true,
          },
        });

        if (!fallbackUser?.active) {
          return NextResponse.json(
            { error: "Unauthorized" },
            { status: 401 }
          );
        }

        userId = fallbackUser.id;
        userRole = fallbackUser.role;
      }
    } catch {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (
      !ALLOWED_ROLES.includes(
        userRole as (typeof ALLOWED_ROLES)[number]
      )
    ) {
      return NextResponse.json(
        { error: "Akses ditolak." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const reminderId = Number(id);

    if (
      !Number.isInteger(reminderId) ||
      reminderId <= 0 ||
      !userId
    ) {
      return NextResponse.json(
        { error: "ID tidak valid." },
        { status: 400 }
      );
    }

    // User hanya dapat menandai pengingat miliknya sendiri.
    const result = await prisma.payableReminderLog.updateMany({
      where: {
        id: reminderId,
        userId,
        readAt: null,
      },
      data: {
        readAt: new Date(),
      },
    });

    return NextResponse.json({
      ok: true,
      updated: result.count,
    });
  } catch (error) {
    console.error(
      "[PATCH /api/payable-reminders/[id]/read]",
      error
    );

    return NextResponse.json(
      { error: "Gagal memperbarui status pengingat." },
      { status: 500 }
    );
  }
}
