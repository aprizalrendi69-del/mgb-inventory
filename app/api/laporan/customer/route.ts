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

    const where: any = { status: { in: ["RELEASED", "DELIVERED"] }, voidedAt: null };

    if (start || end) {
      where.deliveryDate = {
        ...(start ? { gte: new Date(`${start}T00:00:00.000+07:00`) } : {}),
        ...(end ? { lte: new Date(`${end}T23:59:59.999+07:00`) } : {}),
      };
    }

    const customers = await prisma.customer.findMany({
      where: { deliveries: { some: where } },
      include: {
        deliveries: {
          where,

          include: {
            items: {
              include: {
                barang: true,
              },
            },
          },
        },
      },
    });

    const data = customers.map((customer) => {
      let qty = 0;

      let nominal = 0;

      customer.deliveries.forEach((delivery) => {
        delivery.items.forEach((item) => {
          const itemQty = Number(item.qty ?? 0);

          const hargaTransaksi = Number(item.price ?? 0);
          const subtotalTersimpan = Number(item.subtotal ?? 0);
          // Jangan memakai harga master/PriceSummary terkini untuk transaksi lama.
          // Jika subtotal lama kosong, fallback hanya boleh memakai harga transaksi.
          const subtotal =
            subtotalTersimpan > 0
              ? subtotalTersimpan
              : itemQty > 0 && hargaTransaksi > 0
                ? itemQty * hargaTransaksi
                : 0;

          qty += itemQty;

          nominal += subtotal;
        });
      });

      return {
        id: customer.id,

        name: customer.name,

        pic: customer.contactPerson ?? "-",

        transaksi: customer.deliveries.length,

        qty,

        nominal,
      };
    });

    return NextResponse.json({
      success: true,

      data,
    });
  } catch (error: any) {
    console.error("LAPORAN CUSTOMER ERROR:", error);

    return NextResponse.json(
      {
        success: false,

        message:
          error?.message ??
          "Gagal mengambil laporan customer",
      },
      {
        status: 500,
      }
    );
  }
}