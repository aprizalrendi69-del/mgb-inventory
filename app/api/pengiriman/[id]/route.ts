import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const QTY_EPSILON = 0.000001;

export async function GET(
  req: NextRequest,
  context: {
    params: Promise<{ id: string }>;
  }
) {
  try {
    const { id } = await context.params;

    const pengirimanId = Number(id);

    if (!Number.isInteger(pengirimanId) || pengirimanId <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: "ID pengiriman tidak valid",
        },
        {
          status: 400,
        }
      );
    }

    const data = await prisma.delivery.findUnique({
      where: {
        id: pengirimanId,
      },

      include: {
        customer: true,

        outlet: true,

        suratJalan: true,

        items: {
          orderBy: {
            id: "asc",
          },

          include: {
            barang: true,

            voidedBy: {
              select: {
                id: true,
                username: true,
                fullname: true,
              },
            },
          },
        },
      },
    });

    if (!data) {
      return NextResponse.json(
        {
          success: false,
          message: "Data pengiriman tidak ditemukan",
        },
        {
          status: 404,
        }
      );
    }

    /*
     * ============================================================
     * HITUNG QTY AKTIF DAN QTY VOID
     * ============================================================
     *
     * Item TIDAK dihapus ketika VOID.
     *
     * Contoh:
     *
     * Qty awal 10
     * -> VOID 3
     *
     * tetap tampil di histori:
     * Qty awal 10 | Aktif 7 | VOID 3
     *
     * Jika seluruh qty di-VOID:
     * Qty awal 10 | Aktif 0 | VOID 10
     *
     * Catatan kompatibilitas:
     * - Data baru menggunakan field voidedQty.
     * - Data lama yang hanya memiliki voided=true tetap dianggap
     *   VOID seluruhnya.
     * - voided tetap dikirim sebagai boolean "fully voided" agar
     *   konsumen API lama tidak salah menganggap partial VOID
     *   sebagai VOID penuh.
     */

    let totalQtyAktif = 0;
    let totalQtyVoid = 0;

    const items = data.items.map((item) => {
      const qty = Math.max(0, Number(item.qty) || 0);

      /*
       * Ambil jumlah VOID sebagian dari database.
       * Fallback untuk record lama:
       * jika voided=true dan belum ada voidedQty, berarti
       * seluruh qty lama memang sudah di-VOID.
       */
      const rawVoidedQty = Number(
        (item as any).voidedQty ??
          (item as any).voided_qty ??
          (item as any).quantityVoided ??
          (item as any).voidQty ??
          0
      );

      const normalizedVoidedQty =
        Number.isFinite(rawVoidedQty) && rawVoidedQty > 0
          ? rawVoidedQty
          : 0;

      const voidedQty = Math.min(
        qty,
        item.voided && normalizedVoidedQty <= QTY_EPSILON
          ? qty
          : normalizedVoidedQty
      );

      const activeQty = Math.max(0, qty - voidedQty);

      const price = Number(item.price) || 0;
      const activeSubtotal = activeQty * price;
      const voidedSubtotal = voidedQty * price;

      const isFullyVoided = activeQty <= QTY_EPSILON;
      const isPartiallyVoided =
        voidedQty > QTY_EPSILON && !isFullyVoided;

      totalQtyAktif += activeQty;
      totalQtyVoid += voidedQty;

      return {
        id: item.id,

        deliveryId: item.deliveryId,

        barangId: item.barangId,

        barang: item.barang,

        // Qty asli pada dokumen pengiriman tetap dipertahankan.
        qty,

        // Qty yang masih dapat diterima dan qty yang sudah VOID.
        activeQty,
        voidedQty,

        price,

        // Subtotal penerimaan hanya berdasarkan qty aktif.
        subtotal: activeSubtotal,

        note: item.note,

        /*
         * ========================================================
         * STATUS VOID
         * ========================================================
         */

        // Boolean ini berarti VOID penuh, bukan sekadar pernah VOID.
        voided: isFullyVoided,

        // Penanda tambahan agar frontend dapat mendeteksi partial VOID.
        hasVoid: voidedQty > QTY_EPSILON,

        isPartiallyVoided,

        voidedAt: item.voidedAt,

        voidedById: item.voidedById,

        voidReason: item.voidReason,

        voidedBy: item.voidedBy
          ? {
              id: item.voidedBy.id,
              username: item.voidedBy.username,
              fullname: item.voidedBy.fullname,
            }
          : null,

        /*
         * ========================================================
         * FIELD FRONTEND
         * ========================================================
         */

        status: isFullyVoided
          ? "VOID"
          : isPartiallyVoided
            ? "PARTIAL_VOID"
            : "ACTIVE",

        activeSubtotal,

        voidedSubtotal,
      };
    });

    /*
     * ============================================================
     * RESPONSE
     * ============================================================
     */

    const totalItemsAktif = items.filter(
      (item) => item.activeQty > QTY_EPSILON
    ).length;

    const totalItemsVoid = items.filter(
      (item) => item.voidedQty > QTY_EPSILON
    ).length;

    const hasActiveItems = items.some(
      (item) => item.activeQty > QTY_EPSILON
    );

    const allItemsVoided =
      items.length > 0 &&
      items.every(
        (item) => item.activeQty <= QTY_EPSILON
      );

    return NextResponse.json({
      success: true,

      data: {
        ...data,

        /*
         * Jangan kirim items mentah.
         * Gunakan items yang sudah dinormalisasi
         * agar frontend langsung bisa membedakan
         * ACTIVE / PARTIAL_VOID / VOID.
         */

        items,

        /*
         * Ringkasan.
         */

        totalQtyAktif,

        totalQtyVoid,

        totalItemsAktif,

        // Menghitung item yang memiliki VOID, termasuk partial VOID.
        totalItemsVoid,

        hasActiveItems,

        allItemsVoided,
      },
    });
  } catch (error) {
    console.error(
      "DETAIL PENGIRIMAN ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Gagal mengambil detail pengiriman",
      },
      {
        status: 500,
      }
    );
  }
}
