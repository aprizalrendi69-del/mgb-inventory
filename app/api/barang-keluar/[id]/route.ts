
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type DeliveryItemInput = {
  barangId?: unknown;
  idBarang?: unknown;
  barang?: { id?: unknown } | null;
  qty?: unknown;
  quantity?: unknown;
  jumlah?: unknown;
  price?: unknown;
  harga?: unknown;
};

type DeliveryBody = {
  customerId?: unknown;
  customerID?: unknown;
  customer?: { id?: unknown } | null;
  deliveryDate?: unknown;
  note?: unknown;
  remarks?: unknown;
  keterangan?: unknown;
  items?: unknown;
  detail?: unknown;
  details?: unknown;
  [key: string]: unknown;
};

function jsonError(message: string, status: number) {
  return NextResponse.json(
    {
      success: false,
      message,
    },
    { status },
  );
}

function parsePositiveId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) {
    return null;
  }

  const id = Number(value);

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/**
 * Validasi tanggal YYYY-MM-DD tanpa menggeser tanggal
 * akibat perbedaan zona waktu.
 */
function parseDateOnly(value: unknown): Date | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return null;
  }

  const [year, month, day] = trimmed.split("-").map(Number);

  const date = new Date(
    Date.UTC(year, month - 1, day, 12, 0, 0, 0),
  );

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return date;
}

function parsePositiveNumber(value: unknown): number | null {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    (typeof value === "string" && value.trim() === "")
  ) {
    return null;
  }

  const number = Number(value);

  if (!Number.isFinite(number) || number <= 0) {
    return null;
  }

  return number;
}

function parseNonNegativeNumber(value: unknown): number | null {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    (typeof value === "string" && value.trim() === "")
  ) {
    return null;
  }

  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    return null;
  }

  return number;
}

function normalizePrice(
  incomingPrice: unknown,
  oldPrice: unknown,
  summaryPrice: unknown,
  sellingPrice: unknown,
): number {
  for (const candidate of [
    incomingPrice,
    oldPrice,
    summaryPrice,
    sellingPrice,
  ]) {
    const price = parseNonNegativeNumber(candidate);

    if (price !== null && price > 0) {
      return price;
    }
  }

  return 0;
}

function getCustomerIdFromBody(
  body: DeliveryBody,
  existingCustomerId: number | null,
): { valid: boolean; customerId: number | null } {
  let rawValue: unknown = existingCustomerId;

  if (Object.prototype.hasOwnProperty.call(body, "customerId")) {
    rawValue = body.customerId;
  } else if (
    Object.prototype.hasOwnProperty.call(body, "customerID")
  ) {
    rawValue = body.customerID;
  } else if (
    Object.prototype.hasOwnProperty.call(body, "customer")
  ) {
    rawValue = body.customer?.id ?? null;
  }

  if (
    rawValue === null ||
    rawValue === undefined ||
    rawValue === ""
  ) {
    return { valid: true, customerId: null };
  }

  const customerId = parsePositiveNumber(rawValue);

  if (
    customerId === null ||
    !Number.isSafeInteger(customerId)
  ) {
    return { valid: false, customerId: null };
  }

  return { valid: true, customerId };
}

function getItemsFromBody(body: DeliveryBody): unknown {
  return body.items ?? body.detail ?? body.details ?? [];
}

/**
 * ============================================================
 * GET /api/barang-keluar/[id]
 * ============================================================
 *
 * - Customer boleh NULL untuk delivery outlet.
 * - Outlet tetap dikembalikan.
 * - Tidak mengubah stok.
 */
export async function GET(
  _req: NextRequest,
  { params }: RouteContext,
) {
  try {
    const { id } = await params;
    const deliveryId = parsePositiveId(id);

    if (deliveryId === null) {
      return jsonError("ID Delivery tidak valid", 400);
    }

    const delivery = await prisma.delivery.findUnique({
      where: { id: deliveryId },
      include: {
        customer: true,
        outlet: true,
        items: {
          include: {
            barang: {
              include: {
                priceSummary: true,
              },
            },
          },
          orderBy: { id: "asc" },
        },
      },
    });

    if (!delivery) {
      return jsonError(
        "Data barang keluar tidak ditemukan",
        404,
      );
    }

    const normalizedItems = delivery.items.map((item) => {
      const qty = Number(item.qty ?? 0);

      const price = normalizePrice(
        item.price,
        null,
        item.barang?.priceSummary?.lastPrice,
        item.barang?.sellingPrice,
      );

      return {
        ...item,
        price,
        subtotal: qty * price,
        barang: {
          ...item.barang,
          priceSummary: undefined,
        },
      };
    });

    const isOutletDelivery =
      delivery.customerId == null &&
      delivery.outletId != null;

    return NextResponse.json({
      success: true,
      data: {
        ...delivery,
        items: normalizedItems,
        isOutletDelivery,
        deliveryType: isOutletDelivery
          ? "OUTLET"
          : "CUSTOMER",
      },
    });
  } catch (error: unknown) {
    console.error("GET BARANG KELUAR ERROR:", error);

    return jsonError(
      "Gagal mengambil data barang keluar",
      500,
    );
  }
}

/**
 * ============================================================
 * PUT /api/barang-keluar/[id]
 * ============================================================
 *
 * Hanya DRAFT yang boleh diedit.
 *
 * Tidak mengubah:
 * - outletId
 * - requestId
 * - stok
 * - StockCard / riwayat pergerakan stok
 *
 * Stok ditangani oleh proses RELEASE yang sudah ada.
 */
export async function PUT(
  req: NextRequest,
  { params }: RouteContext,
) {
  try {
    const { id } = await params;
    const deliveryId = parsePositiveId(id);

    if (deliveryId === null) {
      return jsonError("ID Delivery tidak valid", 400);
    }

    let body: DeliveryBody;

    try {
      body = (await req.json()) as DeliveryBody;
    } catch {
      return jsonError("Format request JSON tidak valid", 400);
    }

    if (
      body === null ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return jsonError("Format data transaksi tidak valid", 400);
    }

    const rawItems = getItemsFromBody(body);

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return jsonError("Minimal harus ada 1 barang", 400);
    }

    const result = await prisma.$transaction(async (tx) => {
      // Periksa kembali status di dalam transaksi.
      const existingDelivery = await tx.delivery.findUnique({
        where: { id: deliveryId },
        include: {
          items: {
            orderBy: { id: "asc" },
          },
        },
      });

      if (!existingDelivery) {
        return {
          ok: false as const,
          status: 404,
          message: "Data barang keluar tidak ditemukan",
        };
      }

      if (existingDelivery.status !== "DRAFT") {
        return {
          ok: false as const,
          status: 400,
          message:
            "Delivery Order yang sudah RELEASED tidak dapat diedit",
        };
      }

      const isOutletDelivery =
        existingDelivery.customerId == null &&
        existingDelivery.outletId != null;

      let customerId: number | null =
        existingDelivery.customerId;

      // Delivery outlet harus tetap tanpa customer.
      if (isOutletDelivery) {
        customerId = null;
      } else {
        const parsedCustomer = getCustomerIdFromBody(
          body,
          existingDelivery.customerId,
        );

        if (!parsedCustomer.valid) {
          return {
            ok: false as const,
            status: 400,
            message: "Customer tidak valid",
          };
        }

        customerId = parsedCustomer.customerId;

        if (customerId !== null) {
          const customer = await tx.customer.findUnique({
            where: { id: customerId },
            select: { id: true },
          });

          if (!customer) {
            return {
              ok: false as const,
              status: 400,
              message: "Customer tidak ditemukan",
            };
          }
        }
      }

      let deliveryDate = existingDelivery.deliveryDate;

      if (body.deliveryDate !== undefined) {
        if (
          body.deliveryDate === null ||
          body.deliveryDate === ""
        ) {
          // Input tanggal kosong berarti pertahankan tanggal lama.
        } else {
          const parsedDate = parseDateOnly(body.deliveryDate);

          if (!parsedDate) {
            return {
              ok: false as const,
              status: 400,
              message:
                "Tanggal barang keluar tidak valid. Gunakan format YYYY-MM-DD",
            };
          }

          deliveryDate = parsedDate;
        }
      }

      let remarks = existingDelivery.remarks;

      if (body.remarks !== undefined) {
        remarks =
          typeof body.remarks === "string"
            ? body.remarks.trim() || null
            : body.remarks === null
              ? null
              : existingDelivery.remarks;
      } else if (body.note !== undefined) {
        remarks =
          typeof body.note === "string"
            ? body.note.trim() || null
            : body.note === null
              ? null
              : existingDelivery.remarks;
      } else if (body.keterangan !== undefined) {
        remarks =
          typeof body.keterangan === "string"
            ? body.keterangan.trim() || null
            : body.keterangan === null
              ? null
              : existingDelivery.remarks;
      }

      const oldItemsByBarangId = new Map<
        number,
        (typeof existingDelivery.items)[number]
      >();

      for (const oldItem of existingDelivery.items) {
        if (!oldItemsByBarangId.has(oldItem.barangId)) {
          oldItemsByBarangId.set(oldItem.barangId, oldItem);
        }
      }

      const normalizedItems: Array<{
        barangId: number;
        qty: number;
        price: number;
        subtotal: number;
      }> = [];

      let totalQty = 0;

      for (let index = 0; index < rawItems.length; index++) {
        const rawItem = rawItems[index] as DeliveryItemInput;

        if (
          rawItem === null ||
          typeof rawItem !== "object" ||
          Array.isArray(rawItem)
        ) {
          return {
            ok: false as const,
            status: 400,
            message: `Format item ke-${index + 1} tidak valid`,
          };
        }

        const barangId = parsePositiveNumber(
          rawItem.barangId ??
            rawItem.barang?.id ??
            rawItem.idBarang,
        );

        const qty = parsePositiveNumber(
          rawItem.qty ??
            rawItem.quantity ??
            rawItem.jumlah,
        );

        if (
          barangId === null ||
          !Number.isSafeInteger(barangId)
        ) {
          return {
            ok: false as const,
            status: 400,
            message: `Barang pada item ke-${index + 1} tidak valid`,
          };
        }

        if (qty === null) {
          return {
            ok: false as const,
            status: 400,
            message: `Qty pada item ke-${index + 1} harus lebih dari 0`,
          };
        }

        const barang = await tx.barang.findUnique({
          where: { id: barangId },
          include: {
            priceSummary: true,
          },
        });

        if (!barang) {
          return {
            ok: false as const,
            status: 400,
            message: `Barang dengan ID ${barangId} tidak ditemukan`,
          };
        }

        // Validasi stok saja. Tidak ada perubahan stok di PUT.
        if (Number(barang.stock) < qty) {
          return {
            ok: false as const,
            status: 400,
            message:
              `Stock ${barang.name} tidak cukup. Stock tersedia: ${barang.stock}`,
          };
        }

        const oldItem = oldItemsByBarangId.get(barangId);

        const incomingPrice =
          rawItem.price !== undefined
            ? rawItem.price
            : rawItem.harga;

        const price = normalizePrice(
          incomingPrice,
          oldItem?.price,
          barang.priceSummary?.lastPrice,
          barang.sellingPrice,
        );

        normalizedItems.push({
          barangId,
          qty,
          price,
          subtotal: qty * price,
        });

        totalQty += qty;
      }

      // Semua item divalidasi sebelum data lama diubah.
      await tx.deliveryItem.deleteMany({
        where: { deliveryId },
      });

      for (const item of normalizedItems) {
        await tx.deliveryItem.create({
          data: {
            deliveryId,
            barangId: item.barangId,
            qty: item.qty,
            price: item.price,
            subtotal: item.subtotal,
          },
        });
      }

      // Jangan mengubah outletId atau requestId.
      const updatedDelivery = await tx.delivery.update({
        where: { id: deliveryId },
        data: {
          customerId,
          deliveryDate,
          remarks,
          totalQty,
          status: "DRAFT",
        },
        include: {
          customer: true,
          outlet: true,
          items: {
            include: {
              barang: true,
            },
            orderBy: { id: "asc" },
          },
        },
      });

      const subtotal = normalizedItems.reduce(
        (total, item) => total + item.subtotal,
        0,
      );

      const updatedIsOutletDelivery =
        updatedDelivery.customerId == null &&
        updatedDelivery.outletId != null;

      return {
        ok: true as const,
        data: {
          ...updatedDelivery,
          subtotal,
          isOutletDelivery: updatedIsOutletDelivery,
          deliveryType: updatedIsOutletDelivery
            ? "OUTLET"
            : "CUSTOMER",
        },
      };
    });

    if (!result.ok) {
      return jsonError(result.message, result.status);
    }

    return NextResponse.json({
      success: true,
      message: "Barang keluar berhasil disimpan",
      data: result.data,
    });
  } catch (error: unknown) {
    console.error("PUT BARANG KELUAR ERROR:", error);

    return jsonError(
      "Gagal menyimpan perubahan barang keluar",
      500,
    );
  }
}

/**
 * ============================================================
 * DELETE /api/barang-keluar/[id]
 * ============================================================
 *
 * Hanya DRAFT yang boleh dihapus.
 *
 * Tidak mengurangi atau menambah stok.
 * Tidak mengubah outletId/requestId pada transaksi lain.
 */
export async function DELETE(
  _req: NextRequest,
  { params }: RouteContext,
) {
  try {
    const { id } = await params;
    const deliveryId = parsePositiveId(id);

    if (deliveryId === null) {
      return jsonError("ID Delivery tidak valid", 400);
    }

    const result = await prisma.$transaction(async (tx) => {
      const delivery = await tx.delivery.findUnique({
        where: { id: deliveryId },
        select: {
          id: true,
          status: true,
        },
      });

      if (!delivery) {
        return {
          ok: false as const,
          status: 404,
          message: "Data barang keluar tidak ditemukan",
        };
      }

      if (delivery.status !== "DRAFT") {
        return {
          ok: false as const,
          status: 400,
          message:
            "Delivery Order yang sudah RELEASED tidak dapat dihapus",
        };
      }

      await tx.deliveryItem.deleteMany({
        where: { deliveryId },
      });

      await tx.suratJalan.deleteMany({
        where: { deliveryId },
      });

      await tx.delivery.delete({
        where: { id: deliveryId },
      });

      return { ok: true as const };
    });

    if (!result.ok) {
      return jsonError(result.message, result.status);
    }

    return NextResponse.json({
      success: true,
      message: "Draft barang keluar berhasil dihapus",
    });
  } catch (error: unknown) {
    console.error("DELETE BARANG KELUAR ERROR:", error);

    return jsonError(
      "Gagal menghapus draft barang keluar",
      500,
    );
  }
}
