import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCentralReportAccess } from "@/lib/report-auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function GET(req: NextRequest) {
  try {
    const access = await requireCentralReportAccess();
    if (access.response) return access.response;

    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category")?.trim();

    const where = category
      ? {
          category: {
            equals: category,
          },
        }
      : {};

    // Ambil master barang tanpa menggabungkan stok outlet.
    const barangs = await prisma.barang.findMany({
      where,
      select: {
        id: true,
        code: true,
        barcode: true,
        name: true,
        category: true,
        brand: true,
        unit: true,
        baseUnit: true,
        conversionRate: true,
        stock: true,
        minimumStock: true,
        purchasePrice: true,
        active: true,
        source: true,
        sourceOutletId: true,
      },
      orderBy: {
        name: "asc",
      },
    });

    // Ambil kartu stok gudang pusat MAIN.
    // Urutan terbaru digunakan agar saldo berjalan tidak dijumlahkan.
    const stockCards = await prisma.stockCard.findMany({
      where: {
        warehouse: "MAIN",
      },
      select: {
        id: true,
        barangId: true,
        trxDate: true,
        balance: true,
      },
      orderBy: [
        { trxDate: "desc" },
        { id: "desc" },
      ],
    });

    // Simpan saldo kartu stok terbaru untuk setiap barang.
    const latestCentralBalance = new Map<number, number>();

    for (const card of stockCards) {
      const barangId = Number(card.barangId);

      if (!latestCentralBalance.has(barangId)) {
        latestCentralBalance.set(
          barangId,
          Number(card.balance ?? 0),
        );
      }
    }

    let totalStock = 0;
    let totalAsset = 0;
    let lowStock = 0;

    const data = barangs.map((item) => {
      const hasCentralCard =
        latestCentralBalance.has(item.id);

      // Sumber utama: saldo terakhir kartu stok pusat MAIN.
      // Fallback: Barang.stock bila belum ada kartu stok MAIN.
      const centralStock = hasCentralCard
        ? Number(latestCentralBalance.get(item.id) ?? 0)
        : Number(item.stock ?? 0);

      const minimumStock = Number(
        item.minimumStock ?? 0,
      );

      const purchasePrice = Number(
        item.purchasePrice ?? 0,
      );

      const asset = centralStock * purchasePrice;

      totalStock += centralStock;
      totalAsset += asset;

      if (centralStock <= minimumStock) {
        lowStock++;
      }

      return {
        id: item.id,
        code: item.code,
        barcode: item.barcode,
        name: item.name,
        category: item.category,
        brand: item.brand,
        unit: item.unit,
        baseUnit: item.baseUnit,
        conversionRate: item.conversionRate,

        // Field utama untuk tampilan Laporan Inventory Pusat.
        stock: centralStock,
        centralStock,
        minimumStock,
        purchasePrice,
        asset,

        // Informasi audit.
        barangStock: Number(item.stock ?? 0),
        stockSource: hasCentralCard
          ? "STOCK_CARD_MAIN"
          : "BARANG_FALLBACK",

        active: item.active,
        source: item.source,
        sourceOutletId: item.sourceOutletId,
      };
    });

    return NextResponse.json(
      {
        success: true,
        totalItem: data.length,
        totalStock,
        totalAsset,
        lowStock,
        data,
      },
      {
        status: 200,
        headers: {
          "Cache-Control":
            "no-store, no-cache, must-revalidate, max-age=0",
          Pragma: "no-cache",
          Expires: "0",
        },
      },
    );
  } catch (error) {
    console.error(
      "[API INVENTORY PUSAT] Gagal mengambil data:",
      error,
    );

    return NextResponse.json(
      {
        success: false,
        message: "Gagal mengambil laporan inventory pusat",
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }
}