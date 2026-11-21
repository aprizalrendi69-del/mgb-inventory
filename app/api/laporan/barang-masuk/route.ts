import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCentralReportAccess } from "@/lib/report-auth";

/**
 * LAPORAN BARANG MASUK PUSAT
 *
 * TANGGAL TRANSAKSI:
 * - Mengikuti tanggal PO (Purchase.purchaseDate).
 *
 * TANGGAL PENERIMAAN AKTUAL:
 * - Tetap disimpan pada Receipt.receiptDate.
 * - Hanya untuk jejak kapan tim benar-benar mencatat/menerima barang.
 *
 * Dengan pemisahan ini, PO bertanggal 31 Oktober yang baru dicatat
 * penerimaannya pada 2 November tetap masuk laporan periode Oktober.
 */
export async function GET(req: NextRequest) {
  try {
    const access = await requireCentralReportAccess();
    if (access.response) return access.response;

    const { searchParams } = new URL(req.url);
    const start = searchParams.get("start");
    const end = searchParams.get("end");

    const purchaseDateFilter: any = {};

    if (start) {
      const date = new Date(`${start}T00:00:00.000+07:00`);
      if (!Number.isNaN(date.getTime())) {
        purchaseDateFilter.gte = date;
      }
    }

    if (end) {
      const date = new Date(`${end}T23:59:59.999+07:00`);
      if (!Number.isNaN(date.getTime())) {
        purchaseDateFilter.lte = date;
      }
    }

    const data = await prisma.receipt.findMany({
      where:
        Object.keys(purchaseDateFilter).length > 0
          ? {
              purchase: {
                purchaseDate: purchaseDateFilter,
              },
            }
          : undefined,
      orderBy: {
        purchase: {
          purchaseDate: "desc",
        },
      },
      include: {
        supplier: true,
        purchase: {
          select: {
            id: true,
            number: true,
            purchaseDate: true,
          },
        },
        items: {
          include: {
            barang: true,
          },
        },
      },
    });

    let totalQty = 0;
    let totalNominal = 0;

    for (const receipt of data) {
      for (const item of receipt.items) {
        totalQty += Number(item.qty ?? 0);
        totalNominal += Number(item.subtotal ?? 0);
      }
    }

    const normalizedData = data.map((receipt) => ({
      ...receipt,
      // Tanggal yang dipakai sebagai tanggal transaksi laporan.
      transactionDate: receipt.purchase.purchaseDate,
      // Tanggal pencatatan penerimaan aktual, bukan tanggal transaksi.
      receivedAt: receipt.receiptDate,
    }));

    return NextResponse.json({
      success: true,
      totalTransaksi: data.length,
      totalQty,
      totalNominal,
      data: normalizedData,
    });
  } catch (error) {
    console.error("GET LAPORAN BARANG MASUK PUSAT ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Gagal mengambil laporan barang masuk",
      },
      { status: 500 },
    );
  }
}
