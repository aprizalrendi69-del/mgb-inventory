import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCentralReportAccess } from "@/lib/report-auth";

/**
 * Laporan Purchase Gudang Pusat
 *
 * Tanggal laporan wajib menggunakan Purchase.purchaseDate (tanggal
 * dokumen/transaksi yang dapat diedit), bukan createdAt (waktu record
 * pertama kali dibuat). createdAt hanya metadata audit.
 *
 * Mendukung filter server-side agar konsumen berikutnya tidak perlu
 * mengambil seluruh histori untuk rentang tanggal yang terbatas.
 */
function parseDate(value: string | null, endOfDay = false): Date | null {
  if (!value) return null;
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return null;

  const date = new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00"}+07:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function GET(req: NextRequest) {
  try {
    const access = await requireCentralReportAccess();
    if (access.response) return access.response;

    const params = req.nextUrl.searchParams;
    const dateFrom = parseDate(params.get("dateFrom") ?? params.get("start"));
    const dateTo = parseDate(params.get("dateTo") ?? params.get("end"), true);
    const search = (params.get("search") ?? "").trim();
    const status = (params.get("status") ?? "").trim();

    if (params.has("dateFrom") && params.get("dateFrom") && !dateFrom) {
      return NextResponse.json({ success: false, message: "Format tanggal awal tidak valid" }, { status: 400 });
    }
    if (params.has("dateTo") && params.get("dateTo") && !dateTo) {
      return NextResponse.json({ success: false, message: "Format tanggal akhir tidak valid" }, { status: 400 });
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      return NextResponse.json({ success: false, message: "Rentang tanggal tidak valid" }, { status: 400 });
    }

    const where: any = {};
    if (dateFrom || dateTo) {
      where.purchaseDate = {};
      if (dateFrom) where.purchaseDate.gte = dateFrom;
      if (dateTo) where.purchaseDate.lte = dateTo;
    }
    if (status && status !== "ALL") where.status = status;
    if (search) {
      where.OR = [
        { number: { contains: search } },
        { supplier: { name: { contains: search } } },
      ];
    }

    const purchases = await prisma.purchase.findMany({
      where,
      select: {
        id: true,
        number: true,
        purchaseDate: true,
        createdAt: true,
        status: true,
        total: true,
        supplier: { select: { id: true, name: true } },
        items: {
          select: {
            id: true,
            barangId: true,
            qty: true,
            price: true,
            subtotal: true,
            barang: {
              select: {
                id: true,
                code: true,
                name: true,
                unit: true,
                stock: true,
              },
            },
          },
        },
      },
      orderBy: [{ purchaseDate: "desc" }, { id: "desc" }],
    });

    const data = purchases.map((purchase) => {
      const items = purchase.items.map((row) => ({
        id: row.id,
        barangId: row.barangId,
        kode: row.barang?.code ?? "-",
        nama: row.barang?.name ?? "-",
        satuan: row.barang?.unit ?? "-",
        qty: Number(row.qty ?? 0),
        harga: Number(row.price ?? 0),
        subtotal: Number(row.subtotal ?? 0),
        endingStock: Number(row.barang?.stock ?? 0),
      }));

      const calculatedTotal = items.reduce((sum, row) => sum + row.subtotal, 0);
      const storedTotal = Number(purchase.total ?? 0);

      return {
        id: purchase.id,
        number: purchase.number,
        // Field date dipertahankan untuk kompatibilitas halaman lama.
        date: purchase.purchaseDate,
        purchaseDate: purchase.purchaseDate,
        createdAt: purchase.createdAt,
        supplier: purchase.supplier?.name ?? "-",
        supplierId: purchase.supplier?.id ?? null,
        status: purchase.status,
        total: storedTotal > 0 ? storedTotal : calculatedTotal,
        items,
      };
    });

    return NextResponse.json({
      success: true,
      data,
      meta: {
        count: data.length,
        dateField: "purchaseDate",
        dateFrom: dateFrom?.toISOString() ?? null,
        dateTo: dateTo?.toISOString() ?? null,
      },
    });
  } catch (error) {
    console.error("Gagal mengambil laporan purchase:", error);
    return NextResponse.json(
      { success: false, message: "Gagal mengambil laporan purchase" },
      { status: 500 }
    );
  }
}
