import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

interface Params {

  params: Promise<{

    id: string

  }>;

}

export async function GET(

  req: NextRequest,

  { params }: Params

) {

  try {

    const { id } = await params;

    const delivery = await prisma.delivery.findUnique({

      where: {

        id: Number(id)

      },

      include: {

        customer: true,

        items: {

          include: {

            barang: {
              include: {
                priceSummary: true,
              },
            }

          }

        }

      }

    });

    if (!delivery) {

      return NextResponse.json({

        success: false,

        message: "Delivery Order tidak ditemukan"

      });

    }

    const items = delivery.items.map((item: any) => {
      const qty = Math.max(0, Number(item.qty ?? 0));
      const voidedQty = Math.min(
        qty,
        Math.max(0, Number(item.voidedQty ?? 0) || (item.voided ? qty : 0))
      );
      const activeQty = Math.max(0, qty - voidedQty);
      const storedPrice = Number(item.price ?? 0);
      const summaryPrice = Number(item.barang?.priceSummary?.lastPrice ?? 0);
      const price = storedPrice > 0
        ? storedPrice
        : summaryPrice > 0
          ? summaryPrice
          : Number(item.barang?.purchasePrice ?? 0);
      const subtotal = activeQty * price;

      return {
        ...item,
        qty,
        activeQty,
        voidedQty,
        price,
        subtotal,
        originalSubtotal: qty * price,
      };
    });

    const totalQty = items.reduce(
      (sum: number, item: any) => sum + Number(item.activeQty ?? 0),
      0
    );
    const totalValue = items.reduce(
      (sum: number, item: any) => sum + Number(item.subtotal ?? 0),
      0
    );

    return NextResponse.json({

      success: true,

      data: {
        ...delivery,
        items,
        totalQty,
        totalValue,
        activeTotal: totalValue,
      }

    });

  }

  catch (error) {

    console.log(error);

    return NextResponse.json({

      success: false,

      message: "Gagal mengambil Surat Jalan"

    }, {

      status: 500

    });

  }

}