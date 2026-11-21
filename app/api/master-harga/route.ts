
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// ============================================
// HELPER
// ============================================

function toNumber(value: unknown, fallback = 0): number {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  const result = Number(value);

  return Number.isFinite(result) ? result : NaN;
}

function validOptionalId(value: unknown): number | null | undefined {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const result = Number(value);

  if (!Number.isSafeInteger(result) || result <= 0) {
    return undefined;
  }

  return result;
}

// ============================================
// POST - SIMPAN MASTER HARGA
// ============================================

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        {
          success: false,
          message: "Format data tidak valid.",
        },
        { status: 400 },
      );
    }

    const {
      barangId,
      supplierId,
      purchaseId,
      purchaseItemId,
      poNumber,
      hargaLama,
      hargaBaru,
      qty,
      status,
      receiveDate,
    } = body;

    // Validasi ID barang dan supplier
    const barangIdNum = Number(barangId);
    const supplierIdNum = Number(supplierId);

    if (
      !Number.isSafeInteger(barangIdNum) ||
      barangIdNum <= 0 ||
      !Number.isSafeInteger(supplierIdNum) ||
      supplierIdNum <= 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Barang dan supplier wajib dipilih.",
        },
        { status: 400 },
      );
    }

    // Validasi purchase ID
    const purchaseIdNum = validOptionalId(purchaseId);
    const purchaseItemIdNum = validOptionalId(purchaseItemId);

    if (
      purchaseIdNum === undefined ||
      purchaseItemIdNum === undefined
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Purchase ID atau Purchase Item ID tidak valid.",
        },
        { status: 400 },
      );
    }

    // Validasi nominal
    const hargaLamaNum = toNumber(hargaLama);
    const hargaBaruNum = toNumber(hargaBaru);
    const qtyNum = toNumber(qty);

    if (
      !Number.isFinite(hargaLamaNum) ||
      !Number.isFinite(hargaBaruNum) ||
      !Number.isFinite(qtyNum) ||
      hargaLamaNum < 0 ||
      hargaBaruNum < 0 ||
      qtyNum < 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Harga dan jumlah harus berupa angka valid dan tidak boleh negatif.",
        },
        { status: 400 },
      );
    }

    // Validasi tanggal penerimaan
    let receiveDateValue: Date | null = null;

    if (receiveDate) {
      receiveDateValue = new Date(receiveDate);

      if (Number.isNaN(receiveDateValue.getTime())) {
        return NextResponse.json(
          {
            success: false,
            message: "Tanggal penerimaan tidak valid.",
          },
          { status: 400 },
        );
      }
    }

    // Perhitungan perubahan harga
    const selisihHarga = hargaBaruNum - hargaLamaNum;

    const persenNaik =
      hargaLamaNum > 0
        ? (selisihHarga / hargaLamaNum) * 100
        : 0;

    // Perhitungan total
    const total = hargaBaruNum * qtyNum;

    if (!Number.isFinite(total)) {
      return NextResponse.json(
        {
          success: false,
          message: "Total harga terlalu besar atau tidak valid.",
        },
        { status: 400 },
      );
    }

    // Simpan histori harga
    const masterHarga = await prisma.masterHarga.create({
      data: {
        barangId: barangIdNum,
        supplierId: supplierIdNum,

        purchaseId: purchaseIdNum,
        purchaseItemId: purchaseItemIdNum,

        poNumber: poNumber
          ? String(poNumber).trim()
          : null,

        hargaLama: hargaLamaNum,
        hargaBaru: hargaBaruNum,

        selisihHarga,
        persenNaik,

        qty: qtyNum,
        total,
        akumulasi: total,

        status: status
          ? String(status)
          : "ACTIVE",

        receiveDate: receiveDateValue,
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Histori master harga berhasil disimpan.",
        data: masterHarga,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("CREATE MASTER HARGA ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Gagal menyimpan histori master harga.",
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

// ============================================
// GET - AMBIL HISTORI MASTER HARGA
// ============================================

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);

    const search = (
      searchParams.get("search") || ""
    ).trim();

    const supplierId = searchParams.get("supplierId");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    // Validasi supplier
    let supplierIdNum: number | undefined;

    if (supplierId) {
      supplierIdNum = Number(supplierId);

      if (
        !Number.isSafeInteger(supplierIdNum) ||
        supplierIdNum <= 0
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Supplier ID tidak valid.",
          },
          { status: 400 },
        );
      }
    }

    // Validasi rentang tanggal
    let startDateValue: Date | undefined;
    let endDateValue: Date | undefined;

    if (startDate) {
      startDateValue = new Date(`${startDate}T00:00:00`);

      if (Number.isNaN(startDateValue.getTime())) {
        return NextResponse.json(
          {
            success: false,
            message: "Tanggal mulai tidak valid.",
          },
          { status: 400 },
        );
      }
    }

    if (endDate) {
      endDateValue = new Date(`${endDate}T23:59:59.999`);

      if (Number.isNaN(endDateValue.getTime())) {
        return NextResponse.json(
          {
            success: false,
            message: "Tanggal akhir tidak valid.",
          },
          { status: 400 },
        );
      }
    }

    if (
      startDateValue &&
      endDateValue &&
      startDateValue > endDateValue
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Tanggal mulai tidak boleh melebihi tanggal akhir.",
        },
        { status: 400 },
      );
    }

    // Susun filter Prisma
    const where: Prisma.MasterHargaWhereInput = {
      ...(search
        ? {
            barang: {
              is: {
                name: {
                  contains: search,
                },
              },
            },
          }
        : {}),

      ...(supplierIdNum
        ? {
            supplierId: supplierIdNum,
          }
        : {}),

      ...(startDateValue || endDateValue
        ? {
            createdAt: {
              ...(startDateValue
                ? { gte: startDateValue }
                : {}),

              ...(endDateValue
                ? { lte: endDateValue }
                : {}),
            },
          }
        : {}),
    };

    // Ambil histori harga
    const data = await prisma.masterHarga.findMany({
      where,

      orderBy: {
        createdAt: "desc",
      },

      include: {
        barang: true,
        supplier: true,
      },
    });

    return NextResponse.json({
      success: true,
      data,
      total: data.length,
    });
  } catch (error) {
    console.error("GET MASTER HARGA ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Gagal mengambil histori master harga.",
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
