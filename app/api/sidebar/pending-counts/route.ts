
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

// =====================================================
// ROLE
// =====================================================

type Role =
  | "ADMIN"
  | "MANAGER"
  | "PURCHASING"
  | "GUDANG"
  | "OUTLET_ADMIN"
  | "KASIR";

type CurrentUser = {
  id: number;
  role: string;
  active: boolean;
  outletId: number | null;
};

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
// 1. Cookie erp-session
// 2. Cookie session sebagai fallback
// 3. JSON session { id }
// 4. JSON session { user: { id } }
// 5. Database session menggunakan token
//
// User tetap wajib aktif.
// =====================================================

async function getCurrentUser(): Promise<CurrentUser | null> {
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
    // HELPER: GET USER BY ID
    // -------------------------------------------------

    const getUserById = async (
      value: unknown
    ): Promise<CurrentUser | null> => {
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
          role: true,
          active: true,
          outletId: true,
        },
      });

      if (!user || user.active === false) {
        return null;
      }

      return user as CurrentUser;
    };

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

      // Jika JSON memiliki token, coba validasi token DB.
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
      "[SIDEBAR] CURRENT USER ERROR:",
      error
    );

    return null;
  }
}

// =====================================================
// DATABASE SESSION VALIDATION
// =====================================================

async function getUserBySessionToken(
  token: string
): Promise<CurrentUser | null> {
  try {
    if (!token) return null;

    // Gunakan delegate Session dari Prisma.
    // Cast any agar helper tetap fleksibel terhadap
    // generated Prisma Client.

    const sessionModel = (prisma as any).session;

    if (!sessionModel?.findFirst) {
      console.error(
        "[SIDEBAR] Prisma session model tidak ditemukan."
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
        role: true,
        active: true,
        outletId: true,
      },
    });

    if (!user || user.active === false) {
      return null;
    }

    return user as CurrentUser;

  } catch (error) {
    console.error(
      "[SIDEBAR] DATABASE SESSION ERROR:",
      error
    );

    return null;
  }
}

// =====================================================
// SAFE COUNT
// =====================================================

async function safeCount(
  callback: () => Promise<number>
): Promise<number> {
  try {
    const result = await callback();

    if (!Number.isFinite(result) || result <= 0) {
      return 0;
    }

    return Math.floor(result);

  } catch (error) {
    console.error(
      "[SIDEBAR] COUNT QUERY ERROR:",
      error
    );

    return 0;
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
// GET
// =====================================================

export async function GET() {
  try {
    // -------------------------------------------------
    // AUTHENTICATION
    // -------------------------------------------------

    const user = await getCurrentUser();

    if (!user) {
      return unauthorizedResponse();
    }

    const role = String(user.role) as Role;

    // -------------------------------------------------
    // DEFAULT COUNTS
    // -------------------------------------------------

    let approvalPurchase = 0;
    let barangMasuk = 0;
    let deliveryOrder = 0;
    let suratJalan = 0;
    let approvalWastePusat = 0;
    let deliveryRequest = 0;
    let barangMasukOutlet = 0;
    let approvalWasteOutlet = 0;
    let approvalStockOpname = 0;

    // -------------------------------------------------
    // APPROVAL PURCHASE
    // ADMIN / MANAGER / PURCHASING
    // -------------------------------------------------

    if (
      role === "ADMIN" ||
      role === "MANAGER" ||
      role === "PURCHASING"
    ) {
      approvalPurchase = await safeCount(() =>
        prisma.purchase.count({
          where: {
            status: "DRAFT",
          },
        })
      );
    }

    // -------------------------------------------------
    // BARANG MASUK PUSAT
    // ADMIN / GUDANG
    // -------------------------------------------------

    if (role === "ADMIN" || role === "GUDANG") {
      barangMasuk = await safeCount(() =>
        prisma.purchase.count({
          where: {
            status: "APPROVED",
          },
        })
      );
    }

    // -------------------------------------------------
    // DELIVERY ORDER
    // ADMIN
    // -------------------------------------------------

    if (role === "ADMIN") {
      deliveryOrder = await safeCount(() =>
        prisma.delivery.count({
          where: {
            status: "DRAFT",
          },
        })
      );
    }

    // -------------------------------------------------
    // SURAT JALAN
    // ADMIN / GUDANG
    // -------------------------------------------------

    if (role === "ADMIN" || role === "GUDANG") {
      suratJalan = await safeCount(() =>
        prisma.delivery.count({
          where: {
            status: "RELEASED",
            suratJalan: {
              is: null,
            },
          },
        })
      );
    }

    // -------------------------------------------------
    // DELIVERY REQUEST OUTLET
    // ADMIN / GUDANG
    // -------------------------------------------------

    if (role === "ADMIN" || role === "GUDANG") {
      deliveryRequest = await safeCount(() =>
        prisma.deliveryRequest.count({
          where: {
            status: "PENDING",
          },
        })
      );
    }

    // -------------------------------------------------
    // APPROVAL WASTE PUSAT
    // ADMIN / MANAGER
    // -------------------------------------------------

    if (role === "ADMIN" || role === "MANAGER") {
      approvalWastePusat = await safeCount(() =>
        prisma.stockWaste.count({
          where: {
            status: "PENDING",
          },
        })
      );
    }

    // -------------------------------------------------
    // BARANG MASUK OUTLET
    // -------------------------------------------------

    if (role === "ADMIN") {
      barangMasukOutlet = await safeCount(() =>
        prisma.outletPurchase.count({
          where: {
            status: "APPROVED",
          },
        })
      );
    }

    if (role === "OUTLET_ADMIN" && user.outletId) {
      barangMasukOutlet = await safeCount(() =>
        prisma.outletPurchase.count({
          where: {
            outletId: user.outletId!,
            status: "APPROVED",
          },
        })
      );
    }

    // -------------------------------------------------
    // APPROVAL WASTE OUTLET
    // ADMIN / MANAGER
    // -------------------------------------------------

    if (role === "ADMIN" || role === "MANAGER") {
      approvalWasteOutlet = await safeCount(() =>
        prisma.outletStockOut.count({
          where: {
            status: "PENDING",
          },
        })
      );
    }

    // -------------------------------------------------
    // APPROVAL STOCK OPNAME
    // -------------------------------------------------

    if (role === "ADMIN") {
      approvalStockOpname = await safeCount(() =>
        prisma.stockOpname.count({
          where: {
            status: "COUNTING",
          },
        })
      );
    }

    if (role === "OUTLET_ADMIN" && user.outletId) {
      approvalStockOpname = await safeCount(() =>
        prisma.stockOpname.count({
          where: {
            outletId: user.outletId!,
            status: "COUNTING",
          },
        })
      );
    }

    // -------------------------------------------------
    // SUCCESS RESPONSE
    // -------------------------------------------------

    return NextResponse.json(
      {
        success: true,
        counts: {
          approvalPurchase,
          barangMasuk,
          deliveryOrder,
          suratJalan,
          deliveryRequest,
          approvalWastePusat,
          barangMasukOutlet,
          approvalWasteOutlet,
          approvalStockOpname,
        },
      },
      {
        status: 200,
        headers: NO_CACHE_HEADERS,
      }
    );

  } catch (error) {
    console.error(
      "[SIDEBAR] PENDING COUNTS ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message: "Gagal mengambil jumlah pending sidebar.",
        counts: {
          approvalPurchase: 0,
          barangMasuk: 0,
          deliveryOrder: 0,
          suratJalan: 0,
          deliveryRequest: 0,
          approvalWastePusat: 0,
          barangMasukOutlet: 0,
          approvalWasteOutlet: 0,
          approvalStockOpname: 0,
        },
      },
      {
        status: 500,
        headers: NO_CACHE_HEADERS,
      }
    );
  }
}
