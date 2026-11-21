import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * Ringkasan Barang Masuk Pusat.
 *
 * Kolom `tanggal` adalah tanggal transaksi sumber (tanggal PO).
 * `receivedAt` adalah tanggal penerimaan/pencatatan aktual.
 * Keduanya sengaja dipisahkan agar tanggal input terlambat tidak
 * menggeser transaksi ke periode laporan yang salah.
 */
export async function GET() {
  try {
    const receipts = await prisma.receipt.findMany({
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

    const data = receipts.map((receipt, index) => {
      const jumlahItem = receipt.items.reduce(
        (total, item) => total + Number(item.qty ?? 0),
        0,
      );

      return {
        id: receipt.id,
        number: receipt.number,
        no: index + 1,

        // Tanggal barang masuk mengikuti tanggal PO.
        tanggal: receipt.purchase.purchaseDate,
        transactionDate: receipt.purchase.purchaseDate,

        // Tanggal tim benar-benar melakukan penerimaan.
        receivedAt: receipt.receiptDate,

        noPO: receipt.purchase?.number ?? "-",
        supplier: receipt.supplier?.name ?? "-",
        supplierInvoiceNo: receipt.invoiceNumber ?? "-",
        jumlahItem,

        items: receipt.items.map((item) => ({
          barang: item.barang.name,
          qty: item.qty,
          harga: item.price,
        })),
      };
    });

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("GET BARANG MASUK ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Gagal mengambil barang masuk",
      },
      { status: 500 },
    );
  }
}
