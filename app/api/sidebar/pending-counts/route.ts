
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

// =====================================================
// ROLE
// =====================================================

type Role =
  | "ADMIN"
  | "ADMIN_PUSAT"
  | "MANAGER"
  | "PURCHASING"
  | "FINANCE"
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
// EMPTY COUNTS
// =====================================================

const EMPTY_COUNTS = {
  approvalPurchase: 0,
  purchasePayment: 0,
  barangMasuk: 0,
  deliveryOrder: 0,
  suratJalan: 0,
  deliveryRequest: 0,
  barangKeluarPusat: 0,
  approvalWastePusat: 0,
  barangMasukOutlet: 0,
  approvalWasteOutlet: 0,
  barangKeluar: 0,
  approvalStockOpname: 0,
  transferOutlet: 0,
  transferGudang: 0,
};

// =====================================================
// DATABASE SESSION
// =====================================================

async function getUserBySessionToken(
  token: string
): Promise<CurrentUser | null> {
  try {
    if (!token) return null;

    const user = await prisma.user.findFirst({
      where: {
        sessions: {
          some: {
            token,
            expiresAt: {
              gt: new Date(),
            },
          },
        },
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
// CURRENT USER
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

    const getUserById = async (
      value: unknown
    ): Promise<CurrentUser | null> => {
      const userId = Number(value);

      if (
        !Number.isSafeInteger(userId) ||
        userId <= 0
      ) {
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

    // JSON SESSION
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

    // DATABASE SESSION TOKEN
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
// SAFE COUNT
// =====================================================

async function safeCount(
  label: string,
  callback: () => Promise<number>
): Promise<number> {
  try {
    const result = await callback();

    if (
      !Number.isFinite(result) ||
      result <= 0
    ) {
      return 0;
    }

    return Math.floor(result);
  } catch (error) {
    console.error(
      `[SIDEBAR] COUNT QUERY ERROR: ${label}`,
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
// GET PENDING COUNTS
// =====================================================

export async function GET() {
  try {
    // =================================================
    // AUTHENTICATION
    // =================================================

    const user = await getCurrentUser();

    if (!user) {
      return unauthorizedResponse();
    }

    const rawRole = String(user.role || "")
      .trim()
      .toUpperCase();

    const role = (
      rawRole === "ADMIN_OUTLET"
        ? "OUTLET_ADMIN"
        : rawRole
    ) as Role;

    const isAdmin =
      role === "ADMIN" ||
      role === "ADMIN_PUSAT";

    const isOutletAdmin =
      role === "OUTLET_ADMIN";

    // =================================================
    // CENTRAL ACCESS
    //
    // Mengikuti hak akses menu Barang Keluar Pusat.
    // ADMIN / ADMIN_PUSAT / GUDANG.
    // =================================================

    const canAccessCentralDelivery =
      isAdmin || role === "GUDANG";

    // =================================================
    // OUTLET VALIDATION
    // =================================================

    if (
      isOutletAdmin &&
      (!user.outletId || user.outletId <= 0)
    ) {
      console.error(
        "[SIDEBAR] OUTLET ADMIN WITHOUT OUTLET:",
        {
          userId: user.id,
          role,
          outletId: user.outletId,
        }
      );

      return NextResponse.json(
        {
          success: false,
          message:
            "Akun Outlet Admin belum terhubung ke outlet.",
          counts: {
            ...EMPTY_COUNTS,
          },
        },
        {
          status: 400,
          headers: NO_CACHE_HEADERS,
        }
      );
    }

    // =================================================
    // DEFAULT COUNTS
    // =================================================

    let approvalPurchase = 0;
    let purchasePayment = 0;
    let barangMasuk = 0;
    let deliveryOrder = 0;
    let suratJalan = 0;
    let deliveryRequest = 0;

    // COUNTER BARANG KELUAR GUDANG PUSAT
    let barangKeluarPusat = 0;

    let approvalWastePusat = 0;
    let barangMasukOutlet = 0;
    let approvalWasteOutlet = 0;
    let barangKeluar = 0;
    let approvalStockOpname = 0;
    let transferOutlet = 0;
    let transferGudang = 0;

    // =================================================
    // PAYMENT PURCHASE PUSAT
    // FINANCE: PO yang masih perlu ditindaklanjuti pembayarannya.
    // Status COMPLETED otomatis tidak masuk hitungan.
    // =================================================

    if (role === "FINANCE") {
      purchasePayment = await safeCount(
        "purchasePayment",
        () =>
          prisma.purchase.count({
            where: {
              status: { in: ["APPROVED", "RECEIVED"] },
              OR: [
                {
                  paymentMethod: "TEMPO",
                  OR: [
                    { payable: null },
                    { payable: { is: { status: "OUTSTANDING" } } },
                  ],
                },
                {
                  paymentMethod: { not: "TEMPO" },
                  payments: { none: { status: "PAID" } },
                },
              ],
            },
          })
      );
    }

    // =================================================
    // APPROVAL PURCHASE
    // ADMIN / MANAGER / PURCHASING
    // =================================================

    if (
      role === "ADMIN" ||
      role === "ADMIN_PUSAT" ||
      role === "MANAGER" ||
      role === "PURCHASING"
    ) {
      approvalPurchase = await safeCount(
        "approvalPurchase",
        () =>
          prisma.purchase.count({
            where: {
              status: "DRAFT",
            },
          })
      );
    }

    // =================================================
    // BARANG MASUK PUSAT
    // ADMIN / GUDANG
    // =================================================

    if (isAdmin || role === "GUDANG") {
      barangMasuk = await safeCount(
        "barangMasuk",
        () =>
          prisma.purchase.count({
            where: {
              status: "APPROVED",
            },
          })
      );
    }

    // =================================================
    // DELIVERY ORDER
    // ADMIN
    //
    // COUNTER LAMA DIPERTAHANKAN.
    // =================================================

    if (isAdmin) {
      deliveryOrder = await safeCount(
        "deliveryOrder",
        () =>
          prisma.delivery.count({
            where: {
              status: "DRAFT",
            },
          })
      );
    }

    // =================================================
    // COUNTER BARANG KELUAR GUDANG PUSAT
    //
    // Sumber yang benar adalah DeliveryRequest yang masih
    // menunggu diproses oleh Gudang Pusat, bukan Delivery DRAFT.
    // Delivery DRAFT dihitung tersendiri pada badge Delivery Order.
    // Request yang sudah PROCESSING / COMPLETED tidak dihitung.
    //
    // ADMIN / ADMIN_PUSAT / GUDANG dapat melihat counter ini.
    // =================================================

    if (canAccessCentralDelivery) {
      barangKeluarPusat = await safeCount(
        "barangKeluarPusat",
        () =>
          prisma.deliveryRequest.count({
            where: {
              status: {
                in: ["PENDING", "APPROVED"],
              },
              deliveryId: null,
            },
          })
      );
    }    // =================================================
    // SURAT JALAN
    // ADMIN / GUDANG
    // =================================================

    if (isAdmin || role === "GUDANG") {
      suratJalan = await safeCount(
        "suratJalan",
        () =>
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

    // =================================================
    // DELIVERY REQUEST DARI OUTLET
    // ADMIN / ADMIN_PUSAT / GUDANG
    //
    // COUNTER LAMA DIPERTAHANKAN.
    // =================================================

    if (
      role === "ADMIN" ||
      role === "ADMIN_PUSAT" ||
      role === "GUDANG"
    ) {
      deliveryRequest = await safeCount(
        "deliveryRequest",
        () =>
          prisma.deliveryRequest.count({
            where: {
              status: "APPROVED",
            },
          })
      );
    }

    // =================================================
    // APPROVAL WASTE PUSAT
    // ADMIN / MANAGER
    // =================================================

    if (isAdmin || role === "MANAGER") {
      approvalWastePusat = await safeCount(
        "approvalWastePusat",
        () =>
          prisma.stockWaste.count({
            where: {
              status: "PENDING",
            },
          })
      );
    }

    // =================================================
    // BARANG MASUK OUTLET
    //
    // SUMBER 1:
    // OutletPurchase.status = APPROVED
    //
    // SUMBER 2:
    // OutletTransfer:
    // - sourceOutletId = null
    // - status = SENT
    //
    // sourceOutletId null:
    // Kiriman dari Gudang Pusat.
    //
    // Tidak menggunakan Delivery.status = RELEASED
    // sebagai sumber badge.
    //
    // ADMIN:
    // Semua outlet.
    //
    // OUTLET_ADMIN:
    // Hanya outlet miliknya.
    //
    // PARTIAL / RECEIVED tidak dihitung.
    // =================================================

    if (isAdmin) {
      const [
        purchaseCount,
        centralTransferCount,
      ] = await Promise.all([
        safeCount(
          "barangMasukOutlet.purchase",
          () =>
            prisma.outletPurchase.count({
              where: {
                status: "APPROVED",
              },
            })
        ),

        safeCount(
          "barangMasukOutlet.centralTransfer",
          () =>
            prisma.outletTransfer.count({
              where: {
                // outletId bertipe Int wajib (non-null) di schema Prisma,
                // jadi tidak perlu filter NOT/null untuk field ini.
                // sourceOutletId null menandakan transfer dari Gudang Pusat.
                sourceOutletId: null,
                status: "SENT",
              },
            })
        ),
      ]);

      barangMasukOutlet =
        purchaseCount + centralTransferCount;
    }

    if (isOutletAdmin && user.outletId) {
      const outletId = user.outletId;

      const [
        purchaseCount,
        centralTransferCount,
      ] = await Promise.all([
        safeCount(
          "barangMasukOutlet.purchase",
          () =>
            prisma.outletPurchase.count({
              where: {
                outletId,
                status: "APPROVED",
              },
            })
        ),

        safeCount(
          "barangMasukOutlet.centralTransfer",
          () =>
            prisma.outletTransfer.count({
              where: {
                outletId,
                sourceOutletId: null,
                status: "SENT",
              },
            })
        ),
      ]);

      barangMasukOutlet =
        purchaseCount + centralTransferCount;
    }

    // =================================================
    // APPROVAL WASTE OUTLET
    // ADMIN / MANAGER
    // =================================================

    if (isAdmin || role === "MANAGER") {
      approvalWasteOutlet = await safeCount(
        "approvalWasteOutlet",
        () =>
          prisma.outletStockOut.count({
            where: {
              status: "PENDING",
            },
          })
      );
    }

    // =================================================
    // BARANG KELUAR OUTLET
    //
    // MENUNGGU PROSES = OutletStockOut.status PENDING.
    //
    // ADMIN / ADMIN_PUSAT / MANAGER:
    // Seluruh pengajuan.
    //
    // OUTLET_ADMIN:
    // Hanya outlet miliknya.
    //
    // APPROVED dan REJECTED tidak dihitung.
    // =================================================

    if (isAdmin || role === "MANAGER") {
      barangKeluar = await safeCount(
        "barangKeluar",
        () =>
          prisma.outletStockOut.count({
            where: {
              status: "PENDING",
            },
          })
      );
    }

    if (isOutletAdmin && user.outletId) {
      barangKeluar = await safeCount(
        "barangKeluar",
        () =>
          prisma.outletStockOut.count({
            where: {
              outletId: user.outletId!,
              status: "PENDING",
            },
          })
      );
    }

    // =================================================
    // APPROVAL STOCK OPNAME
    // =================================================

    if (isAdmin) {
      approvalStockOpname = await safeCount(
        "approvalStockOpname",
        () =>
          prisma.stockOpname.count({
            where: {
              outletId: {
                not: null,
              },
              status: "COUNTING",
            },
          })
      );
    }

    if (isOutletAdmin && user.outletId) {
      approvalStockOpname = await safeCount(
        "approvalStockOpname",
        () =>
          prisma.stockOpname.count({
            where: {
              outletId: user.outletId!,
              status: "COUNTING",
            },
          })
      );
    }

    // =================================================
    // TRANSFER ANTAR OUTLET
    //
    // HANYA STATUS SENT YANG DIHITUNG.
    //
    // ADMIN / ADMIN_PUSAT / MANAGER:
    // Semua transfer antar outlet.
    //
    // OUTLET_ADMIN:
    // Hanya transfer masuk ke outlet miliknya.
    //
    // sourceOutletId NOT NULL:
    // Memastikan sumbernya outlet lain,
    // bukan Gudang Pusat.
    //
    // PARTIAL DAN RECEIVED TIDAK DIHITUNG.
    // =================================================

    if (isAdmin || role === "MANAGER") {
      transferOutlet = await safeCount(
        "transferOutlet",
        () =>
          prisma.outletTransfer.count({
            where: {
              sourceOutletId: {
                not: null,
              },
              status: "SENT",
            },
          })
      );
    }

    if (isOutletAdmin && user.outletId) {
      transferOutlet = await safeCount(
        "transferOutlet",
        () =>
          prisma.outletTransfer.count({
            where: {
              outletId: user.outletId!,
              sourceOutletId: {
                not: null,
              },
              status: "SENT",
            },
          })
      );
    }

    // =================================================
    // TRANSFER OUTLET KE GUDANG
    //
    // LOGIKA LAMA DIPERTAHANKAN.
    // =================================================

    if (isOutletAdmin && user.outletId) {
      transferGudang = await safeCount(
        "transferGudang",
        () =>
          prisma.outletWarehouseTransfer.count({
            where: {
              outletId: user.outletId!,
              status: {
                in: ["SENT", "PARTIAL"],
              },
            },
          })
      );
    }

    if (
      isAdmin ||
      role === "MANAGER" ||
      role === "GUDANG"
    ) {
      transferGudang = await safeCount(
        "transferGudang",
        () =>
          prisma.outletWarehouseTransfer.count({
            where: {
              status: {
                in: ["SENT", "PARTIAL"],
              },
            },
          })
      );
    }

    // =================================================
    // DEBUG LOG
    // =================================================

    console.info("[SIDEBAR] PENDING COUNTS:", {
      userId: user.id,
      role,
      outletId: user.outletId,
      counts: {
        approvalPurchase,
        purchasePayment,
        barangMasuk,
        deliveryOrder,
        suratJalan,
        deliveryRequest,
        barangKeluarPusat,
        approvalWastePusat,
        barangMasukOutlet,
        approvalWasteOutlet,
        barangKeluar,
        approvalStockOpname,
        transferOutlet,
        transferGudang,
      },
    });

    // =================================================
    // SUCCESS RESPONSE
    // =================================================

    return NextResponse.json(
      {
        success: true,
        counts: {
          approvalPurchase,
          purchasePayment,
          barangMasuk,
          deliveryOrder,
          suratJalan,
          deliveryRequest,
          barangKeluarPusat,
          approvalWastePusat,
          barangMasukOutlet,
          approvalWasteOutlet,
          barangKeluar,
          approvalStockOpname,
          transferOutlet,
          transferGudang,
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
          ...EMPTY_COUNTS,
        },
      },
      {
        status: 500,
        headers: NO_CACHE_HEADERS,
      }
    );
  }
}
