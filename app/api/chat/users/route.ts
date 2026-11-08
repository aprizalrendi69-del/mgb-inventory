
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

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
// CURRENT USER
//
// Mendukung:
// 1. erp-session
// 2. session sebagai fallback
// 3. JSON { id }
// 4. JSON { user: { id } }
// 5. JSON { data: { id } }
// 6. Database session token
// =====================================================

async function getCurrentUser(request: NextRequest) {
  try {
    const sessionCookie =
      request.cookies.get("erp-session") ||
      request.cookies.get("session");

    if (!sessionCookie?.value) {
      return null;
    }

    const rawSession = sessionCookie.value.trim();

    if (!rawSession) {
      return null;
    }

    // -------------------------------------------------
    // HELPER: FIND USER BY ID
    // -------------------------------------------------

    const getUserById = async (value: unknown) => {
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
          username: true,
          fullname: true,
          photo: true,
          role: true,
          outletId: true,
          active: true,
        },
      });

      if (!user || user.active === false) {
        return null;
      }

      return user;
    };

    // -------------------------------------------------
    // 1. PARSE JSON SESSION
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
      // JSON SESSION DENGAN TOKEN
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
    // 2. DATABASE SESSION TOKEN
    // -------------------------------------------------

    return await getUserBySessionToken(rawSession);

  } catch (error) {
    console.error(
      "[CHAT USERS] AUTH ERROR:",
      error
    );

    return null;
  }
}

// =====================================================
// DATABASE SESSION TOKEN
// =====================================================

async function getUserBySessionToken(token: string) {
  try {
    if (!token) {
      return null;
    }

    const sessionModel = (prisma as any).session;

    if (!sessionModel?.findFirst) {
      console.error(
        "[CHAT USERS] Prisma session model tidak ditemukan."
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

    const user = await prisma.user.findUnique({
      where: {
        id: Number(session.userId),
      },
      select: {
        id: true,
        username: true,
        fullname: true,
        photo: true,
        role: true,
        outletId: true,
        active: true,
      },
    });

    if (!user || user.active === false) {
      return null;
    }

    return user;

  } catch (error) {
    console.error(
      "[CHAT USERS] DATABASE SESSION ERROR:",
      error
    );

    return null;
  }
}

// =====================================================
// GET USERS
// =====================================================

export async function GET(request: NextRequest) {
  try {
    // -------------------------------------------------
    // AUTHENTICATION
    // -------------------------------------------------

    const currentUser = await getCurrentUser(request);

    if (!currentUser) {
      return NextResponse.json(
        {
          success: false,
          error: "Unauthorized",
        },
        {
          status: 401,
          headers: NO_CACHE_HEADERS,
        }
      );
    }

    // -------------------------------------------------
    // GET ACTIVE USERS
    // -------------------------------------------------

    const users = await prisma.user.findMany({
      where: {
        active: true,
        id: {
          not: currentUser.id,
        },
      },

      select: {
        id: true,
        username: true,
        fullname: true,
        photo: true,
        role: true,
        outletId: true,
        lastSeen: true,

        outlet: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },
      },

      orderBy: {
        fullname: "asc",
      },
    });

    // -------------------------------------------------
    // ONLINE STATUS
    //
    // User dianggap online jika heartbeat / lastSeen
    // diperbarui dalam 60 detik terakhir.
    // -------------------------------------------------

    const now = Date.now();

    const result = users.map((user) => {
      const lastSeen = user.lastSeen?.getTime() ?? 0;

      const online =
        lastSeen > 0 &&
        now - lastSeen <= 60 * 1000;

      return {
        ...user,
        online,
      };
    });

    // -------------------------------------------------
    // RESPONSE
    // -------------------------------------------------

    return NextResponse.json(
      {
        success: true,

        currentUser: {
          id: currentUser.id,
          username: currentUser.username,
          fullname: currentUser.fullname,
          photo: currentUser.photo,
          role: currentUser.role,
          outletId: currentUser.outletId,
        },

        users: result,
      },
      {
        status: 200,
        headers: NO_CACHE_HEADERS,
      }
    );

  } catch (error) {
    console.error(
      "[CHAT USERS] GET ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        error: "Gagal mengambil daftar user",
      },
      {
        status: 500,
        headers: NO_CACHE_HEADERS,
      }
    );
  }
}
