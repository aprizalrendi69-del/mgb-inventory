import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const today = new Date();

    const batches = await prisma.batchStock.findMany({
      include: {
        barang: true,
      },
      orderBy: {
        expiredDate: "asc",
      },
    });

    const data = batches.map((batch) => {

      // expiredDate nullable pada schema. Batch lama/koreksi transfer
      // yang belum memiliki tanggal tetap ditampilkan dan tidak boleh
      // membuat seluruh endpoint gagal.
      const hasExpiredDate =
        batch.expiredDate instanceof Date &&
        !Number.isNaN(batch.expiredDate.getTime());

      const sisaHari = hasExpiredDate
        ? Math.ceil(
            (batch.expiredDate!.getTime() - today.getTime()) /
              (1000 * 60 * 60 * 24)
          )
        : 0;

      let status = "AMAN";

      if (!hasExpiredDate) {
        // WARNING menandai batch yang perlu dilengkapi tanggal expired.
        status = "WARNING";
      } else if (sisaHari < 0) {
        status = "EXPIRED";
      } else if (
        sisaHari <= (batch.barang.expiredWarning ?? 30)
      ) {
        status = "WARNING";
      }

      return {

        id: batch.id,

        barangId: batch.barangId,

        namaBarang: batch.barang.name,

        kodeBarang: batch.barang.code,

        batchNumber: batch.batchNumber,

        qty: batch.qty,

        expiredDate: hasExpiredDate ? batch.expiredDate!.toISOString() : "",

        sisaHari,

        status,

      };

    });

    return NextResponse.json({
      success: true,
      data,
    });

  } catch (error) {

    console.error(error);

    return NextResponse.json(
      {
        success: false,
        message: "Gagal mengambil data batch",
      },
      {
        status: 500,
      }
    );
  }
}