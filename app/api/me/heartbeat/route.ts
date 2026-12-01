import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";

// =====================================================
// CACHE CONTROL
// =====================================================

const NO_CACHE_HEADERS = {
  "Cache-Control":
    "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

// =====================================================
// GET USER BY ID
// =====================================================

async function getUserById(value: unknown) {
  const userId = Number(value);

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    select: {
      id: true,
      active: true,
    },
  });

  if (!user || user.active === false) {
    return null;
  }

  return user;
}

// =====================================================
// GET USER BY DATABASE SESSION TOKEN
// =====================================================

async function getUserBySessionToken(token: string) {
  try {
    if (!token) return null;

    const sessionModel = (prisma as any).session;

    if (!sessionModel?.findFirst) {
      console.error(
        "[HEARTBEAT] Prisma session model tidak ditemukan."
      );
      return null;
    }

    const session = await sessionModel.findFirst({
      where: {
        token,
        expiresAt: {
          gt: new Date(),
        },
      },
      select: {
        userId: true,
      },
    });

    if (!session?.userId) {
      return null;
    }

    return await getUserById(session.userId);

  } catch (error) {
    console.error(
      "[HEARTBEAT] SESSION VALIDATION ERROR:",
      error
    );

    return null;
  }
}

// =====================================================
// CURRENT USER
//
// Mendukung:
// 1. erp-session
// 2. session fallback
// 3. JSON { id }
// 4. JSON { user: { id } }
// 5. JSON { data: { id } }
// 6. Database session token
// =====================================================

async function getCurrentUser() {
  try {
    const cookieStore = await cookies();

    const sessionCookie =
      cookieStore.get("erp-session") ||
      cookieStore.get("session");

    if (!sessionCookie?.value) {
      return null;
    }

    const rawSession = sessionCookie.value.trim();

    if (!rawSession) {
      return null;
    }

    // -------------------------------------------------
    // 1. TRY JSON SESSION
    // -------------------------------------------------

    let sessionData: any = null;

    try {
      sessionData = JSON.parse(rawSession);
    } catch {
      sessionData = null;
    }

    if (
      sessionData &&
      typeof sessionData === "object"
    ) {
      const userId =
        sessionData?.user?.id ??
        sessionData?.data?.user?.id ??
        sessionData?.data?.id ??
        sessionData?.id;

      if (userId !== undefined && userId !== null) {
        const user = await getUserById(userId);

        if (user) {
          return user;
        }
      }

      // -------------------------------------------------
      // JSON SESSION YANG BERISI TOKEN
      // -------------------------------------------------

      const embeddedToken =
        sessionData?.token ??
        sessionData?.sessionToken;

      if (
        typeof embeddedToken === "string" &&
        embeddedToken.trim()
      ) {
        const user = await getUserBySessionToken(
          embeddedToken.trim()
        );

        if (user) {
          return user;
        }
      }
    }

    // -------------------------------------------------
    // 2. TRY DATABASE SESSION TOKEN
    // -------------------------------------------------

    return await getUserBySessionToken(rawSession);

  } catch (error) {
    console.error(
      "[HEARTBEAT] AUTH ERROR:",
      error
    );

    return null;
  }
}

// =====================================================
// RESPONSE HELPER
// =====================================================

function unauthorizedResponse() {
  return NextResponse.json(
    {
      success: false,
      message: "Unauthorized.",
    },
    {
      status: 401,
      headers: NO_CACHE_HEADERS,
    }
  );
}

// =====================================================
// POST HEARTBEAT
// =====================================================

export async function POST() {
  try {
    // -------------------------------------------------
    // AUTHENTICATION
    // -------------------------------------------------

    const user = await getCurrentUser();

    if (!user) {
      return unauthorizedResponse();
    }

    // -------------------------------------------------
    // UPDATE LAST SEEN
    // -------------------------------------------------

    const updatedUser = await prisma.user.updateMany({
      where: {
        id: user.id,
        active: true,
      },
      data: {
        lastSeen: new Date(),
      },
    });

    if (updatedUser.count === 0) {
      return unauthorizedResponse();
    }

    // Presence untuk Live Monitoring ADMIN PUSAT.
    const presenceModel = (prisma as any).userPresence;
    if (presenceModel?.upsert) {
      const now = new Date();
      await presenceModel.upsert({
        where: { userId: user.id },
        create: { userId: user.id, lastHeartbeat: now, lastActivity: now },
        update: { lastHeartbeat: now },
      });
    }

    // -------------------------------------------------
    // SUCCESS
    // -------------------------------------------------

    return NextResponse.json(
      {
        success: true,
        message: "Heartbeat berhasil diperbarui.",
      },
      {
        status: 200,
        headers: NO_CACHE_HEADERS,
      }
    );

  } catch (error) {
    console.error(
      "[HEARTBEAT] UPDATE ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message: "Gagal update status online.",
      },
      {
        status: 500,
        headers: NO_CACHE_HEADERS,
      }
    );
  }
}
