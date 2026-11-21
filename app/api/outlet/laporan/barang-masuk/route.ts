
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

import { prisma } from "@/lib/prisma";

type SourceType =
  | "PURCHASE_SUPPLIER"
  | "WAREHOUSE_TO_OUTLET"
  | "OUTLET_TO_OUTLET";

type NormalizedItem = {
  barangId: number;
  code: string;
  barcode: string | null;
  name: string;
  category: string | null;
  brand: string | null;
  unit: string;
  baseUnit: string | null;
  conversionRate: number;
  qty: number;
  receivedQty: number;
  price: number;
  subtotal: number;
};

type NormalizedOutlet = {
  id: number;
  code: string;
  name: string;
};

type NormalizedSupplier = {
  id: number;
  code: string;
  name: string;
};

type NormalizedReport = {
  id: string;
  source: SourceType;
  documentNumber: string;
  date: string;
  outletId: number | null;
  outlet: NormalizedOutlet | null;
  sourceOutletId: number | null;
  sourceOutlet: NormalizedOutlet | null;
  supplier: NormalizedSupplier | null;
  invoiceNumber: string | null;
  suratJalanNumber: string | null;
  status: string;
  remarks: string | null;
  receivedAt: string | null;
  items: NormalizedItem[];
  totalItem: number;
  totalQty: number;
  totalReceivedQty: number;
  totalValue: number;
};

/*
============================================================
HELPERS
============================================================
*/

function jsonError(
  message: string,
  status = 400,
  extra: Record<string, unknown> = {},
) {
  return NextResponse.json(
    {
      success: false,
      message,
      ...extra,
    },
    { status },
  );
}

function parseDateStart(value: string | null) {
  if (!value) return null;

  const date = new Date(`${value}T00:00:00`);

  return Number.isNaN(date.getTime()) ? null : date;
}

function parseDateEnd(value: string | null) {
  if (!value) return null;

  const date = new Date(`${value}T23:59:59.999`);

  return Number.isNaN(date.getTime()) ? null : date;
}

function numberValue(value: unknown) {
  const n = Number(value);

  return Number.isFinite(n) ? n : 0;
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function normalizeStatus(value: unknown) {
  return String(value ?? "").trim().toUpperCase();
}

function normalizeRole(value: unknown) {
  return String(value ?? "").trim().toUpperCase();
}

function isAllowedSource(value: string): value is SourceType {
  return (
    value === "PURCHASE_SUPPLIER" ||
    value === "WAREHOUSE_TO_OUTLET" ||
    value === "OUTLET_TO_OUTLET"
  );
}

/*
============================================================
CURRENT USER
============================================================
*/

async function getCurrentUser() {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("erp-session");

    if (!sessionCookie) return null;

    let sessionData: any;

    try {
      sessionData = JSON.parse(sessionCookie.value);
    } catch {
      console.error("ERP SESSION JSON INVALID");
      return null;
    }

    if (!sessionData?.id) return null;

    return await prisma.user.findUnique({
      where: {
        id: Number(sessionData.id),
      },
      include: {
        outlet: true,
      },
    });
  } catch (error) {
    console.error("GET CURRENT USER ERROR:", error);
    return null;
  }
}

/*
============================================================
FALLBACK INVENTORY COST
============================================================
*/

async function getInventoryHistoricalPrice(
  barangId: number,
) {
  const inventory = await prisma.inventory.findUnique({
    where: {
      barangId,
    },
    select: {
      averageCost: true,
      lastPurchase: true,
    },
  });

  if (numberValue(inventory?.averageCost) > 0) {
    return roundMoney(numberValue(inventory?.averageCost));
  }

  if (numberValue(inventory?.lastPurchase) > 0) {
    return roundMoney(numberValue(inventory?.lastPurchase));
  }

  const barang = await prisma.barang.findUnique({
    where: {
      id: barangId,
    },
    select: {
      purchasePrice: true,
    },
  });

  return roundMoney(numberValue(barang?.purchasePrice));
}

/*
============================================================
HARGA DELIVERY GUDANG -> OUTLET
============================================================

PRIORITAS SUMBER HARGA:

1. DeliveryItem.price (harga yang diedit Admin Pusat
   melalui halaman detail Barang Masuk).
2. StockCard.unitPrice berdasarkan Delivery ID.
3. StockCard.unitPrice berdasarkan Surat Jalan.
4. Inventory.averageCost.
5. Inventory.lastPurchase.
6. Barang.purchasePrice.

PENTING:
PATCH halaman detail Barang Masuk menyimpan harga ke
DeliveryItem.price dan menyinkronkan StockCard. Karena itu
DeliveryItem.price harus menjadi sumber utama agar laporan
selalu membaca harga hasil edit, bukan nilai StockCard lama.

Tidak menggunakan sellingPrice.
============================================================
*/

async function getDeliveryHistoricalPrice(
  deliveryId: number,
  suratJalanNumber: string | null,
  barangId: number,
  deliveryItemPrice: number,
) {
  // Prioritas pertama: harga yang disimpan langsung pada
  // DeliveryItem oleh fitur edit harga Barang Masuk.
  if (deliveryItemPrice > 0) {
    return roundMoney(deliveryItemPrice);
  }

  const stockCard = await prisma.stockCard.findFirst({
    where: {
      barangId,
      referenceId: deliveryId,
      qtyOut: {
        gt: 0,
      },
      unitPrice: {
        gt: 0,
      },
    },
    orderBy: [
      { trxDate: "desc" },
      { id: "desc" },
    ],
  });

  if (numberValue(stockCard?.unitPrice) > 0) {
    return roundMoney(numberValue(stockCard.unitPrice));
  }

  if (suratJalanNumber) {
    const suratJalanStockCard =
      await prisma.stockCard.findFirst({
        where: {
          barangId,
          trxNumber: suratJalanNumber,
          qtyOut: {
            gt: 0,
          },
          unitPrice: {
            gt: 0,
          },
        },
        orderBy: [
          { trxDate: "desc" },
          { id: "desc" },
        ],
      });

    if (numberValue(suratJalanStockCard?.unitPrice) > 0) {
      return roundMoney(
        numberValue(suratJalanStockCard.unitPrice),
      );
    }
  }

  return getInventoryHistoricalPrice(barangId);
}

/*
============================================================
HISTORICAL COST TRANSFER GUDANG -> OUTLET
============================================================

PRIORITAS:

1. OutletTransferItem.unitPrice.
2. StockCard berdasarkan Delivery ID.
3. StockCard berdasarkan Surat Jalan.
4. Inventory.averageCost.
5. Inventory.lastPurchase.
6. Barang.purchasePrice.

unitPrice adalah harga historis yang tersimpan pada
saat transfer dibuat.

Tidak menggunakan sellingPrice.
============================================================
*/

async function getWarehouseHistoricalPrice(
  transfer: {
    outletId: number;
    remarks: string | null;
  },
  barangId: number,
) {
  let deliveryId: number | null = null;
  let suratJalanNumber: string | null = null;

  const remarks = String(transfer.remarks ?? "").trim();

  const deliveryNumberMatch = remarks.match(
    /Pengiriman dari gudang\s*-\s*(.+)$/i,
  );

  if (deliveryNumberMatch?.[1]) {
    const deliveryNumber = deliveryNumberMatch[1].trim();

    const delivery = await prisma.delivery.findFirst({
      where: {
        number: deliveryNumber,
        outletId: transfer.outletId,
      },
      select: {
        id: true,
        suratJalan: {
          select: {
            number: true,
          },
        },
      },
    });

    if (delivery) {
      deliveryId = delivery.id;
      suratJalanNumber = delivery.suratJalan?.number ?? null;
    }
  }

  if (deliveryId) {
    const stockCard = await prisma.stockCard.findFirst({
      where: {
        barangId,
        referenceId: deliveryId,
        qtyOut: {
          gt: 0,
        },
        unitPrice: {
          gt: 0,
        },
      },
      orderBy: [
        { trxDate: "desc" },
        { id: "desc" },
      ],
    });

    if (numberValue(stockCard?.unitPrice) > 0) {
      return roundMoney(numberValue(stockCard?.unitPrice));
    }
  }

  if (suratJalanNumber) {
    const stockCard = await prisma.stockCard.findFirst({
      where: {
        barangId,
        trxNumber: suratJalanNumber,
        qtyOut: {
          gt: 0,
        },
        unitPrice: {
          gt: 0,
        },
      },
      orderBy: [
        { trxDate: "desc" },
        { id: "desc" },
      ],
    });

    if (numberValue(stockCard?.unitPrice) > 0) {
      return roundMoney(numberValue(stockCard.unitPrice));
    }
  }

  return getInventoryHistoricalPrice(barangId);
}

/*
============================================================
HISTORICAL COST TRANSFER ANTAR OUTLET
============================================================

PRIORITAS:

1. OutletTransferItem.unitPrice.
2. OutletStock.averageCost outlet sumber.
3. Inventory.averageCost.
4. Inventory.lastPurchase.
5. Barang.purchasePrice.

Tidak menggunakan sellingPrice.
============================================================
*/

async function getOutletTransferPrice(
  sourceOutletId: number | null,
  barangId: number,
) {
  if (sourceOutletId) {
    const sourceStock = await prisma.outletStock.findUnique({
      where: {
        outletId_barangId: {
          outletId: sourceOutletId,
          barangId,
        },
      },
      select: {
        averageCost: true,
      },
    });

    if (numberValue(sourceStock?.averageCost) > 0) {
      return roundMoney(
        numberValue(sourceStock.averageCost),
      );
    }
  }

  return getInventoryHistoricalPrice(barangId);
}

/*
============================================================
GET
============================================================
*/

export async function GET(request: NextRequest) {
  try {
    /*
    ========================================================
    1. CURRENT USER
    ========================================================
    */

    const user = await getCurrentUser();

    if (!user) {
      return jsonError("Anda harus login", 401);
    }

    if (user.active === false) {
      return jsonError("User tidak aktif", 403);
    }

    /*
    ========================================================
    2. ROLE
    ========================================================
    */

    const role = normalizeRole(user.role);

    const isAdminPusat =
      role === "ADMIN" ||
      role === "MANAGER";

    const isOutletAdmin =
      role === "OUTLET_ADMIN" ||
      role === "ADMIN_OUTLET";

    if (!isAdminPusat && !isOutletAdmin) {
      return jsonError(
        "Anda tidak memiliki akses ke laporan barang masuk outlet",
        403,
      );
    }

    /*
    ========================================================
    3. QUERY PARAMS
    ========================================================
    */

    const { searchParams } = new URL(request.url);

    const dateFromParam =
      searchParams.get("dateFrom")?.trim() || "";

    const dateToParam =
      searchParams.get("dateTo")?.trim() || "";

    const outletIdParam =
      searchParams.get("outletId")?.trim() || "";

    const sourceParam =
      searchParams.get("source")?.trim().toUpperCase() || "ALL";

    const statusParam =
      searchParams.get("status")?.trim().toUpperCase() || "ALL";

    /*
    ========================================================
    4. VALIDATE DATE
    ========================================================
    */

    let dateFrom: Date | null = null;
    let dateTo: Date | null = null;

    if (dateFromParam) {
      dateFrom = parseDateStart(dateFromParam);

      if (!dateFrom) {
        return jsonError(
          "Format dateFrom tidak valid. Gunakan YYYY-MM-DD",
          400,
        );
      }
    }

    if (dateToParam) {
      dateTo = parseDateEnd(dateToParam);

      if (!dateTo) {
        return jsonError(
          "Format dateTo tidak valid. Gunakan YYYY-MM-DD",
          400,
        );
      }
    }

    if (dateFrom && dateTo && dateFrom > dateTo) {
      return jsonError(
        "dateFrom tidak boleh lebih besar dari dateTo",
        400,
      );
    }

    /*
    ========================================================
    5. VALIDATE SOURCE
    ========================================================
    */

    if (
      sourceParam !== "ALL" &&
      !isAllowedSource(sourceParam)
    ) {
      return jsonError(
        "Source tidak valid",
        400,
        {
          allowedSources: [
            "ALL",
            "PURCHASE_SUPPLIER",
            "WAREHOUSE_TO_OUTLET",
            "OUTLET_TO_OUTLET",
          ],
        },
      );
    }

    /*
    ========================================================
    6. VALIDATE STATUS
    ========================================================
    */

    const allowedStatuses = new Set([
      "ALL",
      "RECEIVED",
      "DELIVERED",
      "PARTIAL",
    ]);

    if (!allowedStatuses.has(statusParam)) {
      return jsonError(
        "Status tidak valid. Laporan hanya menerima status RECEIVED, DELIVERED, atau PARTIAL.",
        400,
        {
          allowedStatuses: Array.from(allowedStatuses),
        },
      );
    }

    /*
    ========================================================
    7. OUTLET FILTER
    ========================================================
    */

    let requestedOutletId: number | null = null;

    if (outletIdParam) {
      const parsed = Number(outletIdParam);

      if (!Number.isInteger(parsed) || parsed <= 0) {
        return jsonError("outletId tidak valid", 400);
      }

      requestedOutletId = parsed;
    }

    /*
    ========================================================
    8. OUTLET ADMIN SECURITY
    ========================================================
    */

    if (isOutletAdmin) {
      if (
        user.outletId === null ||
        user.outletId === undefined
      ) {
        return jsonError(
          "User outlet belum memiliki outlet",
          403,
        );
      }

      if (
        requestedOutletId !== null &&
        requestedOutletId !== user.outletId
      ) {
        return jsonError(
          "Anda tidak boleh melihat laporan outlet lain",
          403,
        );
      }

      requestedOutletId = user.outletId;
    }

    /*
    ========================================================
    9. RESULT
    ========================================================
    */

    const result: NormalizedReport[] = [];

    /*
    ========================================================
    10. PURCHASE SUPPLIER
    ========================================================

    TANGGAL:
    OutletPurchase.purchaseDate

    HARGA:
    OutletReceiptItem.price
    ========================================================
    */

    const shouldLoadPurchase =
      sourceParam === "ALL" ||
      sourceParam === "PURCHASE_SUPPLIER";

    if (shouldLoadPurchase) {
      const purchaseReceipts =
        await prisma.outletReceipt.findMany({
          where: {
            ...(requestedOutletId !== null
              ? {
                  outletId: requestedOutletId,
                }
              : {}),

            purchase: {
              // Pembelian yang dibatalkan tidak boleh masuk laporan.
              status: {
                not: "CANCELLED",
              },
              ...(dateFrom || dateTo
                ? {
                    purchaseDate: {
                      gte: dateFrom ?? undefined,
                      lte: dateTo ?? undefined,
                    },
                  }
                : {}),
            },
          },

          include: {
            supplier: {
              select: {
                id: true,
                code: true,
                name: true,
              },
            },

            outlet: {
              select: {
                id: true,
                code: true,
                name: true,
              },
            },

            purchase: {
              select: {
                id: true,
                number: true,
                status: true,
                total: true,
                purchaseDate: true,
              },
            },

            items: {
              include: {
                barang: {
                  select: {
                    id: true,
                    code: true,
                    barcode: true,
                    name: true,
                    category: true,
                    brand: true,
                    unit: true,
                    baseUnit: true,
                    conversionRate: true,
                  },
                },
              },
            },
          },

          orderBy: [
            { receiptDate: "desc" },
            { id: "desc" },
          ],
        });

      for (const receipt of purchaseReceipts) {
        const items: NormalizedItem[] =
          receipt.items
            .map((item) => {
              const qty = numberValue(item.qty);
              const price = numberValue(item.price);

              // Selalu hitung ulang dari harga satuan terbaru.
              // OutletReceiptItem.price diperbarui oleh PATCH pada
              // halaman detail Barang Masuk, sehingga subtotal lama
              // tidak boleh mengalahkan harga hasil edit.
              const subtotal = roundMoney(qty * price);

              return {
                barangId: item.barang.id,
                code: item.barang.code,
                barcode: item.barang.barcode,
                name: item.barang.name,
                category: item.barang.category,
                brand: item.barang.brand,
                unit: item.barang.unit,
                baseUnit: item.barang.baseUnit,
                conversionRate:
                  numberValue(item.barang.conversionRate) || 1,
                qty,
                receivedQty: qty,
                price,
                subtotal,
              };
            })
            .filter((item) => item.receivedQty > 0);

        if (items.length === 0) continue;

        const totalQty = items.reduce(
          (sum, item) => sum + item.qty,
          0,
        );

        const totalReceivedQty = items.reduce(
          (sum, item) => sum + item.receivedQty,
          0,
        );

        const totalValue = items.reduce(
          (sum, item) => sum + item.subtotal,
          0,
        );

        const transactionDate =
          receipt.purchase?.purchaseDate ??
          receipt.receiptDate;

        result.push({
          id: `PURCHASE-${receipt.id}`,
          source: "PURCHASE_SUPPLIER",
          documentNumber: receipt.number,
          date: transactionDate.toISOString(),
          outletId: receipt.outletId,
          outlet: receipt.outlet,
          sourceOutletId: null,
          sourceOutlet: null,
          supplier: receipt.supplier,
          invoiceNumber: receipt.invoiceNumber,
          suratJalanNumber: null,
          status: "RECEIVED",
          remarks: receipt.remarks,
          receivedAt: receipt.receiptDate.toISOString(),
          items,
          totalItem: items.length,
          totalQty,
          totalReceivedQty,
          totalValue: roundMoney(totalValue),
        });
      }
    }

    /*
    ========================================================
    11. DELIVERY GUDANG -> OUTLET
    ========================================================

    SYARAT:
    - Delivery.status DELIVERED
    - SuratJalan.receiveDate tersedia

    TANGGAL:
    Delivery.deliveryDate

    HARGA:
    Historical StockCard.
    ========================================================
    */

    const shouldLoadWarehouse =
      sourceParam === "ALL" ||
      sourceParam === "WAREHOUSE_TO_OUTLET";

    if (shouldLoadWarehouse) {
      const deliveries = await prisma.delivery.findMany({
        where: {
          outletId: {
            not: null,
          },

          status: "DELIVERED",

          ...(requestedOutletId !== null
            ? {
                outletId: requestedOutletId,
              }
            : {}),

          ...(dateFrom || dateTo
            ? {
                deliveryDate: {
                  gte: dateFrom ?? undefined,
                  lte: dateTo ?? undefined,
                },
              }
            : {}),
        },

        include: {
          outlet: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },

          suratJalan: {
            select: {
              id: true,
              number: true,
              receiveDate: true,
              receiver: true,
              driver: true,
              vehicleNumber: true,
            },
          },

          items: {
            where: {
              voided: false,
            },

            include: {
              barang: {
                select: {
                  id: true,
                  code: true,
                  barcode: true,
                  name: true,
                  category: true,
                  brand: true,
                  unit: true,
                  baseUnit: true,
                  conversionRate: true,
                },
              },
            },
          },
        },

        orderBy: [
          { deliveryDate: "desc" },
          { id: "desc" },
        ],
      });

      for (const delivery of deliveries) {
        if (!delivery.suratJalan?.receiveDate) {
          continue;
        }

        if (delivery.outletId === null) {
          continue;
        }

        const items: NormalizedItem[] = [];

        for (const item of delivery.items) {
          const qty = numberValue(item.qty);

          if (qty <= 0) continue;

          const price = await getDeliveryHistoricalPrice(
            delivery.id,
            delivery.suratJalan.number,
            item.barangId,
            numberValue(item.price),
          );

          const subtotal = roundMoney(qty * price);

          items.push({
            barangId: item.barang.id,
            code: item.barang.code,
            barcode: item.barang.barcode,
            name: item.barang.name,
            category: item.barang.category,
            brand: item.barang.brand,
            unit: item.barang.unit,
            baseUnit: item.barang.baseUnit,
            conversionRate:
              numberValue(item.barang.conversionRate) || 1,
            qty,
            receivedQty: qty,
            price,
            subtotal,
          });
        }

        if (items.length === 0) continue;

        const totalQty = items.reduce(
          (sum, item) => sum + item.qty,
          0,
        );

        const totalReceivedQty = items.reduce(
          (sum, item) => sum + item.receivedQty,
          0,
        );

        const totalValue = items.reduce(
          (sum, item) => sum + item.subtotal,
          0,
        );

        result.push({
          id: `DELIVERY-${delivery.id}`,
          source: "WAREHOUSE_TO_OUTLET",
          documentNumber: delivery.number,
          date: delivery.deliveryDate.toISOString(),
          outletId: delivery.outletId,
          outlet: delivery.outlet,
          sourceOutletId: null,
          sourceOutlet: null,
          supplier: null,
          invoiceNumber: null,
          suratJalanNumber:
            delivery.suratJalan.number,
          status: "DELIVERED",
          remarks: delivery.remarks,
          receivedAt:
            delivery.suratJalan.receiveDate.toISOString(),
          items,
          totalItem: items.length,
          totalQty,
          totalReceivedQty,
          totalValue: roundMoney(totalValue),
        });
      }
    }

    /*
    ========================================================
    12. OUTLET TRANSFER
    ========================================================

    SUMBER:
    OutletTransfer
    OutletTransferItem

    HANYA ITEM:
    - receivedQty > 0
    - voided = false

    HARGA UTAMA:
    OutletTransferItem.unitPrice

    Ini merupakan perbaikan utama agar harga transfer
    tidak lagi hilang karena API sebelumnya tidak
    membaca field unitPrice.
    ========================================================
    */

    const shouldLoadTransfer =
      sourceParam === "ALL" ||
      sourceParam === "WAREHOUSE_TO_OUTLET" ||
      sourceParam === "OUTLET_TO_OUTLET";

    if (shouldLoadTransfer) {
      const transferWhere: any = {
        ...(requestedOutletId !== null
          ? {
              outletId: requestedOutletId,
            }
          : {}),

        ...(dateFrom || dateTo
          ? {
              transferDate: {
                gte: dateFrom ?? undefined,
                lte: dateTo ?? undefined,
              },
            }
          : {}),
      };

      if (sourceParam === "OUTLET_TO_OUTLET") {
        transferWhere.sourceOutletId = {
          not: null,
        };
      }

      if (sourceParam === "WAREHOUSE_TO_OUTLET") {
        transferWhere.sourceOutletId = null;
      }

      const outletTransfers =
        await prisma.outletTransfer.findMany({
          where: transferWhere,

          include: {
            outlet: {
              select: {
                id: true,
                code: true,
                name: true,
              },
            },

            sourceOutlet: {
              select: {
                id: true,
                code: true,
                name: true,
              },
            },

            items: {
              where: {
                voided: false,
              },
              include: {
                barang: {
                  select: {
                    id: true,
                    code: true,
                    barcode: true,
                    name: true,
                    category: true,
                    brand: true,
                    unit: true,
                    baseUnit: true,
                    conversionRate: true,
                  },
                },
              },
            },
          },

          orderBy: [
            { transferDate: "desc" },
            { id: "desc" },
          ],
        });

      for (const transfer of outletTransfers) {
        /*
        ------------------------------------------------------
        TENTUKAN SUMBER TRANSFER
        ------------------------------------------------------
        */

        const normalizedSource: SourceType =
          transfer.sourceOutletId !== null
            ? "OUTLET_TO_OUTLET"
            : "WAREHOUSE_TO_OUTLET";

        if (
          sourceParam !== "ALL" &&
          normalizedSource !== sourceParam
        ) {
          continue;
        }

        /*
        ------------------------------------------------------
        FILTER ITEM DITERIMA
        ------------------------------------------------------
        */

        const receivedItems = transfer.items.filter(
          (item) =>
            item.voided !== true &&
            numberValue(item.receivedQty) > 0,
        );

        if (receivedItems.length === 0) {
          continue;
        }

        /*
        ------------------------------------------------------
        HITUNG HARGA DAN SUBTOTAL
        ------------------------------------------------------
        */

        const items: NormalizedItem[] = [];

        for (const item of receivedItems) {
          const receivedQty = numberValue(item.receivedQty);

          if (receivedQty <= 0) continue;

          /*
          ====================================================
          PERBAIKAN UTAMA HARGA TRANSFER
          ====================================================

          Baca OutletTransferItem.unitPrice terlebih dahulu.

          Field ini memang tersedia di schema.prisma:

          model OutletTransferItem {
            unitPrice Float @default(0)
          }

          Harga ini merupakan harga yang disimpan
          pada item transfer.

          Jangan menggantinya dengan sellingPrice.
          ====================================================
          */

          const storedUnitPrice = numberValue(item.unitPrice);

          let price = 0;

          if (storedUnitPrice > 0) {
            /*
            --------------------------------------------------
            PRIORITAS 1: HISTORICAL UNIT PRICE
            --------------------------------------------------
            */

            price = roundMoney(storedUnitPrice);
          } else if (
            normalizedSource === "WAREHOUSE_TO_OUTLET"
          ) {
            /*
            --------------------------------------------------
            PRIORITAS 2: HISTORICAL STOCK CARD GUDANG
            --------------------------------------------------
            */

            price = await getWarehouseHistoricalPrice(
              {
                outletId: transfer.outletId,
                remarks: transfer.remarks,
              },
              item.barangId,
            );
          } else {
            /*
            --------------------------------------------------
            PRIORITAS 2: OUTLET STOCK AVERAGE COST
            --------------------------------------------------
            */

            price = await getOutletTransferPrice(
              transfer.sourceOutletId,
              item.barangId,
            );
          }

          /*
          ----------------------------------------------------
          QTY LAPORAN = QTY YANG BENAR-BENAR DITERIMA
          ----------------------------------------------------
          */

          const qty = receivedQty;

          /*
          ----------------------------------------------------
          SUBTOTAL
          ----------------------------------------------------

          Jangan menggunakan subtotal pengiriman lama.

          Gunakan qty diterima dikali harga satuan.
          ----------------------------------------------------
          */

          const subtotal = roundMoney(qty * price);

          items.push({
            barangId: item.barang.id,
            code: item.barang.code,
            barcode: item.barang.barcode,
            name: item.barang.name,
            category: item.barang.category,
            brand: item.barang.brand,
            unit: item.barang.unit,
            baseUnit: item.barang.baseUnit,
            conversionRate:
              numberValue(item.barang.conversionRate) || 1,
            qty,
            receivedQty,
            price,
            subtotal,
          });
        }

        if (items.length === 0) {
          continue;
        }

        /*
        ------------------------------------------------------
        TOTAL QTY DAN VALUE
        ------------------------------------------------------
        */

        const totalQty = items.reduce(
          (sum, item) => sum + item.qty,
          0,
        );

        const totalReceivedQty = items.reduce(
          (sum, item) => sum + item.receivedQty,
          0,
        );

        const totalValue = items.reduce(
          (sum, item) => sum + item.subtotal,
          0,
        );

        /*
        ------------------------------------------------------
        ORIGINAL TRANSFER QTY
        ------------------------------------------------------
        */

        const originalTotalQty = transfer.items.reduce(
          (sum, item) => {
            if (item.voided === true) return sum;

            return sum + numberValue(item.qty);
          },
          0,
        );

        const originalReceivedQty =
          transfer.items.reduce(
            (sum, item) => {
              if (item.voided === true) return sum;

              return sum + numberValue(item.receivedQty);
            },
            0,
          );

        /*
        ------------------------------------------------------
        NORMALIZE STATUS
        ------------------------------------------------------
        */

        let normalizedStatus = "RECEIVED";

        if (
          originalTotalQty > 0 &&
          originalReceivedQty < originalTotalQty
        ) {
          normalizedStatus = "PARTIAL";
        }

        /*
        ------------------------------------------------------
        PUSH RESULT
        ------------------------------------------------------
        */

        result.push({
          id: `TRANSFER-${transfer.id}`,
          source: normalizedSource,
          documentNumber: transfer.number,

          /*
          DATE = TANGGAL TRANSAKSI TRANSFER
          */

          date: transfer.transferDate.toISOString(),

          outletId: transfer.outletId,
          outlet: transfer.outlet,

          sourceOutletId: transfer.sourceOutletId,
          sourceOutlet: transfer.sourceOutlet,

          supplier: null,
          invoiceNumber: null,
          suratJalanNumber: null,

          status: normalizedStatus,
          remarks: transfer.remarks,

          /*
          OutletTransfer belum mempunyai receivedAt khusus.
          */

          receivedAt: null,

          items,
          totalItem: items.length,
          totalQty,
          totalReceivedQty,
          totalValue: roundMoney(totalValue),
        });
      }
    }

    /*
    ========================================================
    13. DEDUPLIKASI DOKUMEN
    ========================================================
    */

    const uniqueMap = new Map<string, NormalizedReport>();

    for (const row of result) {
      if (!uniqueMap.has(row.id)) {
        uniqueMap.set(row.id, row);
      }
    }

    let filteredResult = Array.from(uniqueMap.values());

    /*
    ========================================================
    14. STATUS FILTER
    ========================================================
    */

    if (statusParam !== "ALL") {
      filteredResult = filteredResult.filter(
        (row) =>
          normalizeStatus(row.status) === statusParam,
      );
    }

    /*
    ========================================================
    15. GLOBAL SORT
    ========================================================

    Urut berdasarkan TANGGAL TRANSAKSI.
    ========================================================
    */

    filteredResult.sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();

      if (dateB !== dateA) {
        return dateB - dateA;
      }

      return a.documentNumber.localeCompare(
        b.documentNumber,
      );
    });

    /*
    ========================================================
    16. SUMMARY
    ========================================================
    */

    const summary = {
      totalTransaction: filteredResult.length,

      totalItem: filteredResult.reduce(
        (sum, row) => sum + row.totalItem,
        0,
      ),

      totalQty: filteredResult.reduce(
        (sum, row) => sum + row.totalQty,
        0,
      ),

      totalReceivedQty: filteredResult.reduce(
        (sum, row) => sum + row.totalReceivedQty,
        0,
      ),

      totalValue: roundMoney(
        filteredResult.reduce(
          (sum, row) => sum + row.totalValue,
          0,
        ),
      ),

      purchaseSupplier: filteredResult.filter(
        (row) => row.source === "PURCHASE_SUPPLIER",
      ).length,

      warehouseToOutlet: filteredResult.filter(
        (row) => row.source === "WAREHOUSE_TO_OUTLET",
      ).length,

      outletToOutlet: filteredResult.filter(
        (row) => row.source === "OUTLET_TO_OUTLET",
      ).length,

      received: filteredResult.filter(
        (row) => row.status === "RECEIVED",
      ).length,

      partial: filteredResult.filter(
        (row) => row.status === "PARTIAL",
      ).length,

      waiting: 0,
      void: 0,
    };

    /*
    ========================================================
    17. RESPONSE
    ========================================================
    */

    return NextResponse.json({
      success: true,

      filters: {
        dateFrom: dateFromParam || null,
        dateTo: dateToParam || null,
        outletId: requestedOutletId,
        source: sourceParam,
        status: statusParam,
      },

      summary,

      data: filteredResult,

      meta: {
        total: filteredResult.length,
        generatedAt: new Date().toISOString(),
        role,
        outletId: user.outletId ?? null,
        onlyReceived: true,

        dateMeaning: "Tanggal transaksi awal",

        receivedAtMeaning:
          "Tanggal/waktu penerimaan barang",

        priceMeaning:
          "Harga penerimaan yang disimpan pada item transaksi hasil edit Admin Pusat; subtotal dihitung ulang dari qty x harga satuan",

        pricePriority: [
          "PURCHASE_SUPPLIER: OutletReceiptItem.price",
          "WAREHOUSE_TO_OUTLET (Delivery): DeliveryItem.price",
          "WAREHOUSE_TO_OUTLET / OUTLET_TO_OUTLET (Transfer): OutletTransferItem.unitPrice",
          "StockCard.unitPrice",
          "OutletStock.averageCost",
          "Inventory.averageCost",
          "Inventory.lastPurchase",
          "Barang.purchasePrice",
        ],
      },
    });
  } catch (error) {
    console.error(
      "GET /api/outlet/laporan/barang-masuk ERROR:",
      error,
    );

    return NextResponse.json(
      {
        success: false,

        message:
          "Gagal mengambil laporan barang masuk outlet",

        error:
          error instanceof Error
            ? error.message
            : "Unknown error",
      },
      {
        status: 500,
      },
    );
  }
}
