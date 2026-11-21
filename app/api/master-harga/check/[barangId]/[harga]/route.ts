
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: {
    params: Promise<{
      barangId: string;
      harga: string;
    }>;
  },
) {
  try {
    const { barangId, harga } = await context.params;

    const id = Number(barangId);
    const hargaBaru = Number(harga);

    // Validasi parameter
    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      !Number.isFinite(hargaBaru) ||
      hargaBaru < 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Parameter barang atau harga tidak valid.",
        },
        { status: 400 },
      );
    }

    // Ambil histori harga terakhir
    const last = await prisma.masterHarga.findFirst({
      where: {
        barangId: id,
      },
      orderBy: {
        createdAt: "desc",
      },
      include: {
        supplier: true,
      },
    });

    // Belum ada histori harga sebelumnya
    if (!last) {
      return NextResponse.json({
        success: true,
        data: null,
        message: "Belum ada histori harga sebelumnya.",
      });
    }

    // Perhitungan perubahan harga
    const hargaLama = Number(last.hargaBaru);
    const selisih = hargaBaru - hargaLama;

    const persen =
      hargaLama > 0
        ? (selisih / hargaLama) * 100
        : 0;

    return NextResponse.json({
      success: true,
      data: {
        barangId: id,
        hargaLama,
        hargaBaru,
        selisih,
        persen,
        supplier: last.supplier?.name ?? "-",
        createdAt: last.createdAt,
      },
    });
  } catch (error) {
    console.error("CHECK MASTER HARGA ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Gagal memeriksa histori perubahan harga.",
        error:
          process.env.NODE_ENV === "development" &&
          error instanceof Error
            ? error.message
            : undefined,
      },
      { status: 500 },
    );
  }
}
