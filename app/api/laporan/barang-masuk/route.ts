import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCentralReportAccess } from "@/lib/report-auth";

export async function GET(req: NextRequest) {

  try {
    const access = await requireCentralReportAccess();
    if (access.response) return access.response;


    const { searchParams } = new URL(req.url);

    const start = searchParams.get("start");
    const end = searchParams.get("end");

    const where: any = {};

    if (start || end) {
      where.receiptDate = {
        ...(start ? { gte: new Date(`${start}T00:00:00.000+07:00`) } : {}),
        ...(end ? { lte: new Date(`${end}T23:59:59.999+07:00`) } : {}),
      };
    }

    const data = await prisma.receipt.findMany({

      where,

      orderBy: {

        receiptDate: "desc"

      },

      include: {

        supplier: true,

        purchase: true,

        items: {

          include: {

            barang: true

          }

        }

      }

    });

    let totalQty = 0;
    let totalNominal = 0;

    data.forEach((receipt) => {

      receipt.items.forEach((item) => {

        totalQty += item.qty;
        totalNominal += item.subtotal;

      });

    });

    return NextResponse.json({

      success: true,

      totalTransaksi: data.length,

      totalQty,

      totalNominal,

      data

    });

  } catch (error) {

    console.log(error);

    return NextResponse.json({

      success: false,

      message: "Gagal mengambil laporan barang masuk"

    }, {

      status: 500

    });

  }

}