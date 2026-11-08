
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCentralReportAccess } from "@/lib/report-auth";

// ============================================================
// DATE HELPERS
// ============================================================

// Zona waktu operasional MGB: Asia/Jakarta (UTC+7).
function isValidDateString(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);

  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function jakartaDateStart(value: string) {
  return new Date(`${value}T00:00:00.000+07:00`);
}

function jakartaDateEndExclusive(value: string) {
  const [year, month, day] = value.split("-").map(Number);

  const nextDay = new Date(
    Date.UTC(year, month - 1, day + 1)
  );

  const nextDate = [
    nextDay.getUTCFullYear(),
    String(nextDay.getUTCMonth() + 1).padStart(2, "0"),
    String(nextDay.getUTCDate()).padStart(2, "0"),
  ].join("-");

  return new Date(`${nextDate}T00:00:00.000+07:00`);
}

// ============================================================
// API GET
// ============================================================

export async function GET(req: NextRequest) {
  const startedAt = Date.now();

  try {
    const access = await requireCentralReportAccess();
    if (access.response) return access.response;

    const { searchParams } = new URL(req.url);

    const start = searchParams.get("start")?.trim() || "";
    const end = searchParams.get("end")?.trim() || "";

    const customerIdParam =
      searchParams.get("customerId")?.trim() || "";

    // ========================================================
    // VALIDASI TANGGAL
    // ========================================================

    if (start && !isValidDateString(start)) {
      return NextResponse.json(
        {
          success: false,
          message: "Format tanggal awal tidak valid.",
        },
        { status: 400 }
      );
    }

    if (end && !isValidDateString(end)) {
      return NextResponse.json(
        {
          success: false,
          message: "Format tanggal akhir tidak valid.",
        },
        { status: 400 }
      );
    }

    if (start && end && start > end) {
      return NextResponse.json(
        {
          success: false,
          message: "Tanggal awal tidak boleh melebihi tanggal akhir.",
        },
        { status: 400 }
      );
    }

    // ========================================================
    // VALIDASI CUSTOMER
    // ========================================================

    let customerId: number | undefined;

    if (
      customerIdParam &&
      customerIdParam !== "ALL"
    ) {
      customerId = Number(customerIdParam);

      if (
        !Number.isSafeInteger(customerId) ||
        customerId <= 0
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Customer ID tidak valid.",
          },
          { status: 400 }
        );
      }
    }

    // ========================================================
    // DATABASE FILTER
    // ========================================================

    const where = {
      status: { in: ["RELEASED", "DELIVERED"] },
      voidedAt: null,
      ...(customerId
        ? { customerId }
        : {}),

      // Filter tanggal tetap berjalan meskipun hanya
      // tanggal awal atau tanggal akhir yang diisi.
      ...(start || end
        ? {
            deliveryDate: {
              ...(start
                ? {
                    gte: jakartaDateStart(start),
                  }
                : {}),

              ...(end
                ? {
                    lt: jakartaDateEndExclusive(end),
                  }
                : {}),
            },
          }
        : {}),
    };

    // ========================================================
    // AMBIL DELIVERY
    // ========================================================

    // Jangan mengambil seluruh kolom relasi.
    // Hanya ambil data yang benar-benar dipakai laporan.

    const deliveries = await prisma.delivery.findMany({
      where,

      orderBy: [
        {
          deliveryDate: "desc",
        },
        {
          id: "desc",
        },
      ],

      select: {
        id: true,
        number: true,
        deliveryDate: true,
        status: true,

        customer: {
          select: {
            id: true,
            name: true,
          },
        },

        items: {
          select: {
            id: true,
            barangId: true,
            qty: true,
            price: true,
            subtotal: true,

            barang: {
              select: {
                code: true,
                name: true,
                unit: true,
                sellingPrice: true,
              },
            },
          },
        },
      },
    });

    // ========================================================
    // IDENTIFIKASI BARANG YANG MEMBUTUHKAN HARGA FALLBACK
    // ========================================================

    // Jika harga transaksi sudah tersedia, tidak perlu
    // mengambil PriceSummary untuk barang tersebut.

    const missingPriceIds = new Set<number>();

    for (const delivery of deliveries) {
      for (const item of delivery.items) {
        const transactionPrice = Number(item.price ?? 0);

        if (
          transactionPrice <= 0 &&
          Number.isSafeInteger(item.barangId) &&
          item.barangId > 0
        ) {
          missingPriceIds.add(item.barangId);
        }
      }
    }

    // ========================================================
    // AMBIL PRICE SUMMARY YANG DIPERLUKAN SAJA
    // ========================================================

    const priceSummaries =
      missingPriceIds.size > 0
        ? await prisma.priceSummary.findMany({
            where: {
              barangId: {
                in: Array.from(missingPriceIds),
              },
            },

            select: {
              barangId: true,
              lastPrice: true,
            },
          })
        : [];

    // ========================================================
    // PRICE MAP
    // ========================================================

    const priceMap = new Map<number, number>();

    for (const summary of priceSummaries) {
      priceMap.set(
        summary.barangId,
        Number(summary.lastPrice ?? 0)
      );
    }

    // ========================================================
    // FORMAT DATA
    // ========================================================

    let totalQty = 0;
    let totalNominal = 0;

    const result = deliveries.map((delivery) => {
      let deliveryTotalQty = 0;
      let deliveryTotalNominal = 0;

      const items = delivery.items.map((item) => {
        const qty = Number(item.qty ?? 0);

        const transactionPrice = Number(
          item.price ?? 0
        );

        const summaryPrice = Number(
          priceMap.get(item.barangId) ?? 0
        );

        const sellingPrice = Number(
          item.barang?.sellingPrice ?? 0
        );

        // ====================================================
        // HARGA PRIORITAS
        // ====================================================
        // 1. Harga transaksi Delivery
        // 2. PriceSummary.lastPrice
        // 3. Harga jual master barang

        const harga =
          transactionPrice > 0
            ? transactionPrice
            : summaryPrice > 0
              ? summaryPrice
              : sellingPrice;

        // ====================================================
        // SUBTOTAL
        // ====================================================

        const originalSubtotal = Number(
          item.subtotal ?? 0
        );

        const subtotal =
          transactionPrice > 0 &&
          originalSubtotal > 0
            ? originalSubtotal
            : qty * harga;

        deliveryTotalQty += qty;
        deliveryTotalNominal += subtotal;

        return {
          id: item.id,

          barangId: item.barangId,

          code: item.barang?.code ?? "-",

          name: item.barang?.name ?? "-",

          unit: item.barang?.unit ?? "-",

          qty,

          price: harga,

          subtotal,
        };
      });

      totalQty += deliveryTotalQty;
      totalNominal += deliveryTotalNominal;

      return {
        id: delivery.id,

        number: delivery.number,

        deliveryDate: delivery.deliveryDate,

        status: delivery.status,

        customer: {
          id: delivery.customer?.id ?? null,

          name: delivery.customer?.name ?? "-",
        },

        totalQty: deliveryTotalQty,

        totalNominal: deliveryTotalNominal,

        items,
      };
    });

    // ========================================================
    // CUSTOMER FILTER INFO
    // ========================================================

    let selectedCustomer = null;

    if (customerId) {
      const customer = deliveries.find(
        (delivery) =>
          delivery.customer?.id === customerId
      )?.customer;

      if (customer) {
        selectedCustomer = {
          id: customer.id,
          name: customer.name,
        };
      }
    }

    // ========================================================
    // RESPONSE
    // ========================================================

    const duration = Date.now() - startedAt;

    return NextResponse.json(
      {
        success: true,

        totalTransaksi: result.length,

        totalQty,

        totalNominal,

        filter: {
          start: start || null,

          end: end || null,

          customerId: customerId ?? null,

          customerName:
            selectedCustomer?.name ?? "Semua Customer",
        },

        data: result,

        meta: {
          durationMs: duration,
          totalDelivery: result.length,
          totalItems: result.reduce(
            (sum, delivery) =>
              sum + delivery.items.length,
            0
          ),
        },
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "LAPORAN BARANG KELUAR ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,

        message:
          "Gagal mengambil laporan barang keluar.",
      },
      {
        status: 500,
      }
    );
  }
}
