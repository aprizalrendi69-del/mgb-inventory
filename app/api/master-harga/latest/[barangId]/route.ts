
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{
    barangId?: string;
    id?: string;
  }>;
};

export async function GET(
  _req: NextRequest,
  context: RouteContext
) {
  try {
    // Mendukung nama parameter [barangId] maupun [id]
    const params = await context.params;
    const rawId = params.barangId ?? params.id;

    const id = Number(rawId);

    if (
      !rawId ||
      !Number.isSafeInteger(id) ||
      id <= 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Barang ID tidak valid",
        },
        { status: 400 }
      );
    }

    // Ambil riwayat harga barang berdasarkan ID
    const history = await prisma.masterHarga.findMany({
      where: {
        barangId: id,
      },
      orderBy: [
        {
          createdAt: "desc",
        },
        {
          id: "desc",
        },
      ],
      include: {
        barang: true,
        supplier: true,
      },
    });

    // Belum ada riwayat harga bukan berarti endpoint error
    if (history.length === 0) {
      return NextResponse.json({
        success: true,
        data: null,
        message: "Belum ada riwayat harga untuk barang ini",
      });
    }

    const hargaTerakhir = history[0];

    // Perhitungan harga tertinggi dan terendah
    const hargaTertinggi = Math.max(
      ...history.map((item) => Number(item.hargaBaru))
    );

    const hargaTerendah = Math.min(
      ...history.map((item) => Number(item.hargaBaru))
    );

    // Total kuantitas dan nilai seluruh transaksi
    const totalQty = history.reduce(
      (total, item) => total + Number(item.qty || 0),
      0
    );

    const totalNilai = history.reduce(
      (total, item) => total + Number(item.total || 0),
      0
    );

    // Harga rata-rata tertimbang
    const hargaRata =
      totalQty > 0
        ? totalNilai / totalQty
        : 0;

    return NextResponse.json({
      success: true,
      data: {
        barangId: id,

        barang: hargaTerakhir.barang?.name ?? "-",

        hargaTerakhir: Number(hargaTerakhir.hargaBaru),

        hargaTertinggi,

        hargaTerendah,

        hargaRata,

        supplier: hargaTerakhir.supplier?.name ?? "-",

        tanggalTerima: hargaTerakhir.receiveDate,

        totalQty,

        totalNilai,

        totalRiwayat: history.length,
      },
    });
  } catch (error) {
    console.error(
      "[API MASTER HARGA LATEST] Error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message: "Gagal mengambil riwayat harga terakhir",
      },
      {
        status: 500,
      }
    );
  }
}
