import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// =====================================================
// CURRENT LOGIN USER
// =====================================================

async function getCurrentUser() {
  const { cookies } = await import("next/headers");

  const cookieStore = await cookies();

  const session = cookieStore.get("erp-session");

  if (!session) {
    return null;
  }

  let sessionData: any;

  try {
    sessionData = JSON.parse(session.value);
  } catch {
    return null;
  }

  const userId = Number(
    sessionData?.id ??
      sessionData?.user?.id
  );

  if (
    !Number.isInteger(userId) ||
    userId <= 0
  ) {
    return null;
  }

  return await prisma.user.findUnique({
    where: {
      id: userId,
    },

    select: {
      id: true,
      username: true,
      fullname: true,
      role: true,
      active: true,
      outletId: true,

      outlet: {
        select: {
          id: true,
          code: true,
          name: true,
          active: true,
        },
      },
    },
  });
}

// =====================================================
// RESPONSE ERROR
// =====================================================

function jsonError(
  message: string,
  status: number
) {
  return NextResponse.json(
    {
      success: false,
      message,
    },
    {
      status,
    }
  );
}

// =====================================================
// NUMBER HELPERS
// =====================================================

function roundMoney(value: number) {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return (
    Math.round(
      (value + Number.EPSILON) * 100
    ) / 100
  );
}

function roundQty(value: number) {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return (
    Math.round(
      (value + Number.EPSILON) * 1000000
    ) / 1000000
  );
}

// =====================================================
// PARSE SOURCE KEY
//
// PURCHASE-123
// TRANSFER-28
//
// Backward compatibility:
//
// 123
// 28
//
// Numeric:
// PURCHASE dahulu
// lalu TRANSFER
// =====================================================

function parseSourceKey(rawId: string) {
  const value = String(rawId || "")
    .trim()
    .toUpperCase();

  if (!value) {
    return null;
  }

  // ===================================================
  // PURCHASE-123
  // ===================================================

  if (
    value.startsWith("PURCHASE-")
  ) {
    const idText = value.substring(
      "PURCHASE-".length
    );

    const id = Number(idText);

    if (
      !Number.isInteger(id) ||
      id <= 0
    ) {
      return null;
    }

    return {
      source: "PURCHASE" as const,
      id,
      sourceKey: `PURCHASE-${id}`,
    };
  }

  // ===================================================
  // TRANSFER-123
  // ===================================================

  if (
    value.startsWith("TRANSFER-")
  ) {
    const idText = value.substring(
      "TRANSFER-".length
    );

    const id = Number(idText);

    if (
      !Number.isInteger(id) ||
      id <= 0
    ) {
      return null;
    }

    return {
      source: "TRANSFER" as const,
      id,
      sourceKey: `TRANSFER-${id}`,
    };
  }

  // ===================================================
  // NUMERIC
  // ===================================================

  const numericId = Number(value);

  if (
    Number.isInteger(numericId) &&
    numericId > 0
  ) {
    return {
      source: "NUMERIC" as const,
      id: numericId,
      sourceKey: String(numericId),
    };
  }

  return null;
}

// =====================================================
// VALIDATE PURCHASE ITEMS
//
// PENTING:
//
// PURCHASE BOLEH:
// PO qty      = 10
// Received    = 15
//
// Jadi TIDAK BOLEH ada validasi:
// receivedQty > qty
//
// Qty Purchase = qty PO
// Received Qty = qty aktual yang diterima
//
// Transfer memiliki aturan berbeda dan tetap dibatasi.
// =====================================================

function validatePurchaseItems(
  items: any[]
) {
  if (
    !Array.isArray(items) ||
    items.length === 0
  ) {
    return "Purchase Order tidak memiliki barang";
  }

  for (const item of items) {
    // =================================================
    // BARANG
    // =================================================

    if (!item.barang) {
      return `Barang ID ${item.barangId} tidak ditemukan`;
    }

    // =================================================
    // MASTER BARANG
    // =================================================

    if (
      item.barang.source !==
      "CENTRAL"
    ) {
      return `Barang ${item.barang.name} bukan berasal dari Master Barang Pusat`;
    }

    // =================================================
    // QTY PO
    // =================================================

    const qty = Number(
      item.qty ?? 0
    );

    if (
      !Number.isFinite(qty) ||
      qty <= 0
    ) {
      return `Qty barang ${item.barang.name} tidak valid`;
    }

    // =================================================
    // RECEIVED QTY
    //
    // PURCHASE:
    //
    // receivedQty BOLEH > qty
    //
    // Contoh:
    //
    // qty          = 10
    // receivedQty  = 15
    //
    // VALID.
    // =================================================

    const receivedQty = Number(
      item.receivedQty ?? 0
    );

    if (
      !Number.isFinite(receivedQty) ||
      receivedQty < 0
    ) {
      return `Received qty barang ${item.barang.name} tidak valid`;
    }

    // =================================================
    // JANGAN VALIDASI:
    //
    // receivedQty > qty
    //
    // Karena Purchase memang boleh menerima lebih banyak
    // daripada qty PO.
    // =================================================
  }

  return null;
}

// =====================================================
// VALIDATE TRANSFER ITEMS
//
// ITEM VOID TETAP DIAMBIL.
// Jangan filter voided:false.
//
// TRANSFER BERBEDA DENGAN PURCHASE.
// receivedQty TIDAK BOLEH MELEBIHI qty transfer.
// =====================================================

function validateTransferItems(
  items: any[]
) {
  if (
    !Array.isArray(items) ||
    items.length === 0
  ) {
    return "Kiriman gudang tidak memiliki barang";
  }

  for (const item of items) {
    // =================================================
    // BARANG
    // =================================================

    if (!item.barang) {
      return `Barang ID ${item.barangId} tidak ditemukan`;
    }

    // =================================================
    // MASTER BARANG
    // =================================================

    if (
      item.barang.source !==
      "CENTRAL"
    ) {
      return `Barang ${item.barang.name} bukan berasal dari Master Barang Pusat`;
    }

    // =================================================
    // QTY
    // =================================================

    const qty = Number(
      item.qty ?? 0
    );

    if (
      !Number.isFinite(qty) ||
      qty <= 0
    ) {
      return `Qty barang ${item.barang.name} tidak valid`;
    }

    // =================================================
    // RECEIVED QTY
    // =================================================

    const rawVoidedQty = Number(item.voidedQty ?? 0);
    const voidedQty = roundQty(
      Math.min(
        qty,
        Math.max(0, rawVoidedQty || (item.voided === true ? qty : 0))
      )
    );
    const activeQty = roundQty(Math.max(0, qty - voidedQty));
    const receivedQty = Number(
      item.receivedQty ?? 0
    );

    if (
      !Number.isFinite(receivedQty) ||
      receivedQty < 0
    ) {
      return `Received qty barang ${item.barang.name} tidak valid`;
    }

    // =================================================
    // TRANSFER TETAP DIBATASI QTY KIRIM
    // =================================================

    if (
      receivedQty > activeQty + 0.000001
    ) {
      return `Received qty barang ${item.barang.name} melebihi qty aktif setelah VOID (${activeQty})`;
    }
  }

  return null;
}

// =====================================================
// BUILD PURCHASE RESPONSE
//
// PURCHASE:
//
// qty          = Qty PO
// receivedQty  = Qty aktual diterima
//
// receivedQty BOLEH > qty.
//
// Contoh:
//
// qty          = 10
// receivedQty  = 15
//
// remainingQty = 0
// status       = RECEIVED
// =====================================================

// =====================================================
// HARGA TRANSAKSI TERAKHIR DI OUTLET TUJUAN
//
// Jika harga pada dokumen sumber masih 0, gunakan harga transaksi
// masuk terakhir untuk barang yang sama di outlet tujuan.
// StockCard OUTLET_TRANSFER_IN menyimpan warehouse dengan format
// OUTLET:{kode outlet} dan unitPrice sebagai harga transaksi.
//
// Fallback hanya digunakan jika outlet belum memiliki transaksi
// masuk berharga: OutletStock.averageCost, Inventory.averageCost,
// Inventory.lastPurchase, lalu Barang.purchasePrice.
// =====================================================

async function getLatestOutletStoredPrice(
  outletId: number,
  outletCode: string,
  barangId: number,
  excludeReferenceId?: number,
  db: any = prisma,
) {
  const stockCardWhere: any = {
    barangId,
    warehouse: `OUTLET:${outletCode}`,
    qtyIn: { gt: 0 },
    unitPrice: { gt: 0 },
  };

  if (excludeReferenceId) {
    stockCardWhere.NOT = { referenceId: excludeReferenceId };
  }

  const latestCard = await db.stockCard.findFirst({
    where: stockCardWhere,
    orderBy: [
      { trxDate: "desc" },
      { id: "desc" },
    ],
    select: {
      unitPrice: true,
      trxDate: true,
      trxNumber: true,
    },
  });

  if (Number(latestCard?.unitPrice ?? 0) > 0) {
    return roundMoney(Number(latestCard.unitPrice));
  }

  const outletStock = await db.outletStock.findUnique({
    where: {
      outletId_barangId: {
        outletId,
        barangId,
      },
    },
    select: { averageCost: true },
  });

  if (Number(outletStock?.averageCost ?? 0) > 0) {
    return roundMoney(Number(outletStock.averageCost));
  }

  const inventory = await db.inventory.findUnique({
    where: { barangId },
    select: {
      averageCost: true,
      lastPurchase: true,
    },
  });

  if (Number(inventory?.averageCost ?? 0) > 0) {
    return roundMoney(Number(inventory.averageCost));
  }

  if (Number(inventory?.lastPurchase ?? 0) > 0) {
    return roundMoney(Number(inventory.lastPurchase));
  }

  const barang = await db.barang.findUnique({
    where: { id: barangId },
    select: { purchasePrice: true },
  });

  return roundMoney(Number(barang?.purchasePrice ?? 0));
}

async function buildPurchaseItems(
  purchaseItems: any[],
  outlet: { id: number; code: string }
) {
  const builtItems = await Promise.all(
    purchaseItems.map(async (item) => {
      const qty = roundQty(
        Number(item.qty ?? 0)
      );

      const receivedQty = roundQty(
        Number(
          item.receivedQty ?? 0
        )
      );

      const storedPrice = roundMoney(
        Number(item.price ?? 0)
      );

      const price = storedPrice > 0
        ? storedPrice
        : await getLatestOutletStoredPrice(
            outlet.id,
            outlet.code,
            item.barangId,
          );

      // Harga hasil fallback harus ikut menjadi dasar subtotal.
      // Jangan memakai subtotal lama karena dapat masih bernilai 0.
      const subtotal = roundMoney(qty * price);

      // =================================================
      // REMAINING
      //
      // Kalau received > PO:
      //
      // 10 - 15 = -5
      //
      // Tetapi remaining secara bisnis = 0.
      // =================================================

      const remainingQty =
        roundQty(
          Math.max(
            qty - receivedQty,
            0
          )
        );

      // =================================================
      // PURCHASE STATUS
      //
      // receivedQty >= qty:
      // RECEIVED
      //
      // receivedQty > 0:
      // PARTIAL
      //
      // receivedQty = 0:
      // PENDING
      //
      // Jadi:
      //
      // qty 10
      // received 15
      //
      // => RECEIVED
      // =================================================

      const isReceived =
        receivedQty >= qty;

      const isPartial =
        receivedQty > 0 &&
        receivedQty < qty;

      return {
        id: item.id,

        barangId:
          item.barangId,

        qty,

        receivedQty,

        remainingQty,

        price,

        subtotal,

        barang:
          item.barang,

        itemStatus:
          isReceived
            ? "RECEIVED"
            : isPartial
              ? "PARTIAL"
              : "PENDING",

        isReceived,

        isPartial,
      };
    })
  );

  return builtItems;
}

// =====================================================
// BUILD TRANSFER RESPONSE
//
// ITEM VOID TETAP DIKIRIM KE FRONTEND.
// =====================================================

async function buildTransferItems(
  transferItems: any[],
  outlet: { id: number; code: string },
  transfer: {
    id: number;
    number?: string | null;
    sourceOutletId?: number | null;
    remarks?: string | null;
  }
) {
  // =====================================================
  // HARGA TRANSFER DELIVERY ORDER PUSAT
  //
  // Nomor transfer DO pusat dapat berbentuk:
  // - TRF-DO-DR-...
  // - TRF-DO-...
  //
  // OutletTransferItem.unitPrice pada dokumen lama dapat 0,
  // sedangkan harga resmi tersimpan pada DeliveryItem.price.
  // Untuk transfer pusat, harga DeliveryItem harus menjadi
  // sumber utama agar sama dengan detail Surat Jalan Pusat.
  // Transfer antar outlet TIDAK menggunakan jalur ini.
  // =====================================================
  const transferNumber = String(transfer.number ?? "").trim();
  const transferRemarks = String(transfer.remarks ?? "").trim();

  // Ada dua format remarks yang pernah dibuat oleh alur pengiriman pusat:
  // 1. "Pengiriman {nomor Delivery} dari gudang"
  //    (format yang dibuat api/delivery/create-transfer-by-number)
  // 2. "Pengiriman dari gudang - {nomor Delivery}"
  //    (format lama/alternatif).
  //
  // Keduanya harus dikenali agar harga Barang Masuk Outlet selalu
  // mengambil DeliveryItem.price yang sama dengan Surat Jalan.
  const deliveryNumberFromRemarks =
    transferRemarks.match(
      /^pengiriman\s+(.+?)\s+dari\s+gudang(?:\s+pusat)?$/i
    )?.[1] ??
    transferRemarks.match(
      /^pengiriman\s+dari\s+gudang(?:\s+pusat)?\s*-\s*(.+)$/i
    )?.[1];

  const isCentralDeliveryTransfer =
    !transfer.sourceOutletId &&
    (
      /^TRF-DO-DR-/i.test(transferNumber) ||
      /^TRF-DO-/i.test(transferNumber) ||
      Boolean(deliveryNumberFromRemarks)
    );

  let sourceDeliveryItems: any[] = [];

  if (isCentralDeliveryTransfer) {
    // Remarks menjadi sumber utama karena transfer yang dibuat oleh
    // create-transfer-by-number menyimpan nomor Delivery di tengah kalimat.
    // Nomor transfer hanya menjadi fallback untuk format TRF-DO lama.
    const deliveryNumber = String(
      deliveryNumberFromRemarks ??
        (
          /^TRF-DO(?:-DR)?-/i.test(transferNumber)
            ? transferNumber.replace(/^TRF-/i, "")
            : ""
        )
    ).trim();

    if (deliveryNumber) {
      const sourceDelivery = await prisma.delivery.findFirst({
        where: { number: deliveryNumber },
        select: {
          id: true,
          number: true,
          // Jangan filter voided:false. Item yang sudah di-void sebagian
          // tetap diperlukan untuk mencocokkan harga sumber dengan transfer.
          // Qty aktif dihitung dari qty - voidedQty di bawah.
          items: {
            select: {
              id: true,
              barangId: true,
              qty: true,
              voided: true,
              voidedQty: true,
              price: true,
              subtotal: true,
              barang: {
                select: {
                  purchasePrice: true,
                  priceSummary: { select: { lastPrice: true } },
                  inventory: { select: { lastPurchase: true, averageCost: true } },
                  stockCards: {
                    where: { warehouse: "MAIN", unitPrice: { gt: 0 } },
                    orderBy: [{ trxDate: "desc" }, { id: "desc" }],
                    take: 1,
                    select: { unitPrice: true },
                  },
                },
              },
            },
          },
        },
      });

      sourceDeliveryItems = sourceDelivery?.items ?? [];
    }
  }

  const builtItems = await Promise.all(
    transferItems.map(async (item) => {
      const qty = roundQty(
        Number(item.qty ?? 0)
      );

      const voidedQty = roundQty(
        Math.min(qty, Math.max(0, Number(item.voidedQty ?? 0) || (item.voided === true ? qty : 0)))
      );
      const activeQty = roundQty(Math.max(0, qty - voidedQty));

      const receivedQty = roundQty(
        Number(
          item.receivedQty ?? 0
        )
      );

      const storedPrice = roundMoney(
        Number(item.unitPrice ?? 0)
      );

      // Harga resmi Delivery Order pusat harus mengalahkan
      // OutletTransferItem.unitPrice dan fallback biaya outlet.
      // Cocokkan berdasarkan barangId agar tidak tertukar antar item.
      // Prioritaskan pasangan barang + qty agar item barang yang sama
      // pada Delivery tidak tertukar bila tercatat lebih dari satu baris.
      const sourceDeliveryItem =
        sourceDeliveryItems.find(
          (deliveryItem) =>
            Number(deliveryItem.barangId) === Number(item.barangId) &&
            Math.abs(
              roundQty(Number(deliveryItem.qty ?? 0)) -
              roundQty(Number(item.qty ?? 0))
            ) <= 0.000001
        ) ??
        sourceDeliveryItems.find(
          (deliveryItem) =>
            Number(deliveryItem.barangId) === Number(item.barangId)
        );

      const storedDeliveryPrice = roundMoney(
        Number(sourceDeliveryItem?.price ?? 0)
      );
      const summaryDeliveryPrice = roundMoney(
        Number(sourceDeliveryItem?.barang?.priceSummary?.lastPrice ?? 0)
      );
      const purchaseDeliveryPrice = roundMoney(
        Number(sourceDeliveryItem?.barang?.purchasePrice ?? 0)
      );
      const stockCardDeliveryPrice = roundMoney(
        Number(sourceDeliveryItem?.barang?.stockCards?.[0]?.unitPrice ?? 0)
      );
      const inventoryLastPurchase = roundMoney(
        Number(sourceDeliveryItem?.barang?.inventory?.lastPurchase ?? 0)
      );
      const inventoryAverageCost = roundMoney(
        Number(sourceDeliveryItem?.barang?.inventory?.averageCost ?? 0)
      );
      const deliveryPrice = storedDeliveryPrice > 0 ? storedDeliveryPrice
        : summaryDeliveryPrice > 0 ? summaryDeliveryPrice
        : stockCardDeliveryPrice > 0 ? stockCardDeliveryPrice
        : inventoryLastPurchase > 0 ? inventoryLastPurchase
        : inventoryAverageCost > 0 ? inventoryAverageCost
        : purchaseDeliveryPrice;

      // DeliveryItem.price hanya dipakai sebagai sumber utama jika
      // nilainya benar-benar tersedia (> 0). Pada data transfer lama,
      // DeliveryItem.price dapat 0 meskipun master barang memiliki harga.
      // Jika harga Delivery 0/tidak ditemukan, lanjutkan ke harga transfer,
      // lalu histori biaya outlet dan fallback purchasePrice barang.
      // Transfer antar outlet tetap memakai unitPrice transfer.
      const price =
        isCentralDeliveryTransfer && deliveryPrice > 0
          ? deliveryPrice
          : storedPrice > 0
            ? storedPrice
            : await getLatestOutletStoredPrice(
                outlet.id,
                outlet.code,
                item.barangId,
                transfer.id,
              );

      const subtotal = roundMoney(
        activeQty * price
      );

      const receivedSubtotal =
        roundMoney(
          receivedQty * price
        );

      const voided =
        Boolean(item.voided) || activeQty <= 0;

      return {
        id: item.id,

        barangId:
          item.barangId,

        qty,

        receivedQty,

        voidedQty,
        activeQty,
        remainingQty:
          roundQty(Math.max(activeQty - receivedQty, 0)),

        price,

        subtotal,

        receivedSubtotal,

        barang:
          item.barang,

        // =================================================
        // VOID DATA
        // =================================================

        voided,

        isVoided:
          voided,

        voidedAt:
          item.voidedAt ??
          null,

        voidedById:
          item.voidedById ??
          null,

        voidReason:
          item.voidReason ??
          null,

        // =================================================
        // ITEM STATUS
        // =================================================

        itemStatus:
          activeQty <= 0
            ? "VOID"
            : receivedQty >= activeQty
              ? "RECEIVED"
              : receivedQty > 0
                ? "PARTIAL"
                : "PENDING",

        isReceived:
          activeQty > 0 && receivedQty >= activeQty,

        isPartial:
          activeQty > 0 && receivedQty > 0 && receivedQty < activeQty,
      };
    })
  );

  return builtItems;
}

// =====================================================
// GET DETAIL OUTLET BARANG MASUK
//
// Supported:
//
// PURCHASE-{id}
// TRANSFER-{id}
// {id}
//
// =====================================================

export async function GET(
  req: NextRequest,
  context: {
    params: Promise<{
      id: string;
    }>;
  }
) {
  try {
    // =================================================
    // 1. CURRENT USER
    // =================================================

    const user =
      await getCurrentUser();

    if (!user) {
      return jsonError(
        "Tidak login",
        401
      );
    }

    // =================================================
    // 2. USER ACTIVE
    // =================================================

    if (!user.active) {
      return jsonError(
        "User tidak aktif",
        403
      );
    }

    // =================================================
    // 3. ROLE
    // =================================================

    const role =
      String(
        user.role || ""
      ).toUpperCase();

    if (
      role !== "ADMIN" &&
      role !== "MANAGER" &&
      role !== "OUTLET_ADMIN"
    ) {
      return jsonError(
        "Tidak memiliki akses melihat detail barang masuk outlet",
        403
      );
    }

    // =================================================
    // 4. PARAMETER
    // =================================================

    const params =
      await context.params;

    const rawId = String(
      params?.id || ""
    ).trim();

    if (!rawId) {
      return jsonError(
        "ID barang masuk tidak valid",
        400
      );
    }

    // =================================================
    // 5. PARSE SOURCE KEY
    // =================================================

    const parsed =
      parseSourceKey(rawId);

    if (!parsed) {
      return jsonError(
        "ID barang masuk tidak valid",
        400
      );
    }

    // =================================================
    // 6. SECURITY OUTLET
    //
    // ADMIN / MANAGER
    // -> semua outlet
    //
    // OUTLET_ADMIN
    // -> outlet sendiri
    // =================================================

    let outletFilter:
      | {
          outletId: number;
        }
      | Record<string, never> = {};

    if (
      role ===
      "OUTLET_ADMIN"
    ) {
      if (
        !user.outletId ||
        !Number.isInteger(
          user.outletId
        ) ||
        user.outletId <= 0
      ) {
        return jsonError(
          "User outlet belum terhubung dengan outlet",
          400
        );
      }

      outletFilter = {
        outletId:
          user.outletId,
      };
    }

    // =====================================================
    // INTERNAL FUNCTION:
    // GET PURCHASE
    // =====================================================

    async function getPurchase(
      purchaseId: number
    ) {
      return await prisma.outletPurchase.findFirst(
        {
          where: {
            id: purchaseId,
            ...outletFilter,
          },

          include: {
            outlet: {
              select: {
                id: true,
                code: true,
                name: true,
                active: true,
              },
            },

            supplier: {
              select: {
                id: true,
                code: true,
                name: true,
                tempoDays: true,
              },
            },

            items: {
              include: {
                // Ambil hanya field master barang yang dipakai halaman
                // penerimaan. Menghindari serialisasi seluruh kolom Barang.
                barang: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                    unit: true,
                    baseUnit: true,
                    conversionRate: true,
                    purchasePrice: true,
                    source: true,
                  },
                },
              },
            },

            // =================================================
            // PENTING:
            // Payable hanya dibaca.
            //
            // Tidak membuat / mengubah hutang di GET.
            // =================================================

            payable: true,

            // =================================================
            // RECEIPT
            //
            // invoiceNumber WAJIB ikut diambil.
            //
            // Invoice supplier disimpan di:
            // OutletReceipt.invoiceNumber
            // =================================================

            receipts: {
              select: {
                id: true,
                number: true,
                receiptDate: true,
                invoiceNumber: true,
                remarks: true,
                createdAt: true,
              },

              orderBy: {
                receiptDate: "desc",
              },
            },
          },
        }
      );
    }

    // =====================================================
    // INTERNAL FUNCTION:
    // GET TRANSFER
    // =====================================================

    async function getTransfer(
      transferId: number
    ) {
      return await prisma.outletTransfer.findFirst(
        {
          where: {
            id: transferId,
            ...outletFilter,
          },

          include: {
            sourceOutlet: {
              select: {
                id: true,
                code: true,
                name: true,
                active: true,
              },
            },

            outlet: {
              select: {
                id: true,
                code: true,
                name: true,
                active: true,
              },
            },

            // =================================================
            // JANGAN FILTER voided:false
            //
            // ITEM VOID HARUS TETAP TERLIHAT
            // =================================================

            items: {
              include: {
                // Ambil hanya field master barang yang dipakai halaman
                // penerimaan. Menghindari serialisasi seluruh kolom Barang.
                barang: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                    unit: true,
                    baseUnit: true,
                    conversionRate: true,
                    purchasePrice: true,
                    source: true,
                  },
                },
              },
            },
          },
        }
      );
    }

    // =====================================================
    // INTERNAL FUNCTION:
    // BUILD PURCHASE RESPONSE
    // =====================================================

async function createPurchaseResponse(
  purchase: any
) {
      if (!purchase.outlet) {
        return {
          error: jsonError(
            "Outlet tujuan tidak ditemukan",
            404
          ),
        };
      }

      if (
        !purchase.outlet.active
      ) {
        return {
          error: jsonError(
            "Outlet tujuan tidak aktif",
            400
          ),
        };
      }

      // =================================================
      // VALIDASI PURCHASE
      //
      // TIDAK ADA LAGI VALIDASI:
      //
      // receivedQty > qty
      //
      // Purchase boleh menerima qty lebih banyak.
      // =================================================

      const validationError =
        validatePurchaseItems(
          purchase.items
        );

      if (validationError) {
        return {
          error: jsonError(
            validationError,
            400
          ),
        };
      }

      const items =
        await buildPurchaseItems(
          purchase.items,
          {
            id: purchase.outlet.id,
            code: purchase.outlet.code,
          }
        );

      // =================================================
      // TOTAL QTY PO
      // =================================================

      const totalQty =
        roundQty(
          items.reduce(
            (
              total,
              item
            ) =>
              total +
              item.qty,
            0
          )
        );

      // =================================================
      // TOTAL RECEIVED
      //
      // PENTING:
      //
      // Tidak diclamp ke totalQty.
      //
      // Contoh:
      //
      // PO = 10
      // Terima = 15
      //
      // totalReceivedQty = 15
      // =================================================

      const totalReceivedQty =
        roundQty(
          items.reduce(
            (
              total,
              item
            ) =>
              total +
              item.receivedQty,
            0
          )
        );

      // =================================================
      // TOTAL REMAINING
      //
      // Tidak boleh negatif.
      // =================================================

      const totalRemainingQty =
        roundQty(
          Math.max(
            totalQty -
              totalReceivedQty,
            0
          )
        );

      // =================================================
      // TOTAL VALUE
      //
      // Nilai PO tetap berdasarkan qty PO.
      // =================================================

      const totalValue =
        roundMoney(
          items.reduce(
            (
              total,
              item
            ) =>
              total +
              item.subtotal,
            0
          )
        );

      // =================================================
      // PAYMENT METHOD
      // =================================================

      const paymentMethod =
        String(
          purchase.paymentMethod ||
            "CASH"
        ).toUpperCase();

      const isTempo =
        paymentMethod ===
        "TEMPO";

      // =================================================
      // PAYABLE
      // =================================================

      const payable =
        purchase.payable
          ? {
              id:
                purchase.payable.id,

              invoiceNumber:
                purchase.payable
                  .invoiceNumber,

              invoiceDate:
                purchase.payable
                  .invoiceDate,

              dueDate:
                purchase.payable
                  .dueDate ??
                null,

              amount:
                roundMoney(
                  Number(
                    purchase.payable
                      .amount ?? 0
                  )
                ),

              paidAmount:
                roundMoney(
                  Number(
                    purchase.payable
                      .paidAmount ??
                      0
                  )
                ),

              outstanding:
                roundMoney(
                  Number(
                    purchase.payable
                      .outstanding ??
                      0
                  )
                ),

              status:
                purchase.payable
                  .status,

              supplierId:
                purchase.payable
                  .supplierId,

              outletId:
                purchase.payable
                  .outletId ??
                null,
            }
          : null;

      // =================================================
      // RECEIPTS
      // =================================================

      const receipts =
        Array.isArray(
          purchase.receipts
        )
          ? purchase.receipts.map(
              (receipt: any) => ({
                id:
                  receipt.id,

                number:
                  receipt.number,

                receiptDate:
                  receipt.receiptDate,

                invoiceNumber:
                  receipt.invoiceNumber ??
                  null,

                remarks:
                  receipt.remarks ??
                  null,

                createdAt:
                  receipt.createdAt,
              })
            )
          : [];

      // =================================================
      // CARI RECEIPT TERBARU YANG MEMILIKI INVOICE
      // =================================================

      const invoiceReceipt =
        receipts.find(
          (receipt: any) =>
            String(
              receipt.invoiceNumber ??
                ""
            ).trim() !== ""
        ) ?? null;

      // =================================================
      // NORMALIZE INVOICE NUMBER
      // =================================================

      const receiptInvoiceNumber =
        invoiceReceipt?.invoiceNumber
          ? String(
              invoiceReceipt.invoiceNumber
            ).trim()
          : null;

      const payableInvoiceNumber =
        payable?.invoiceNumber
          ? String(
              payable.invoiceNumber
            ).trim()
          : null;

      // =================================================
      // INVOICE NUMBER
      //
      // PRIORITY:
      //
      // 1. OutletReceipt.invoiceNumber
      // 2. PurchasePayable.invoiceNumber
      // =================================================

      const invoiceNumber =
        receiptInvoiceNumber ||
        payableInvoiceNumber ||
        null;

      // =================================================
      // SUPPLIER INVOICE
      // =================================================

      const supplierInvoice =
        invoiceNumber
          ? {
              invoiceNumber,

              invoiceDate:
                payableInvoiceNumber ===
                invoiceNumber
                  ? payable?.invoiceDate ??
                    null
                  : null,

              dueDate:
                isTempo
                  ? payable?.dueDate ??
                    null
                  : null,

              tempoDays:
                isTempo
                  ? (
                      purchase
                        .supplier
                        ?.tempoDays ??
                      null
                    )
                  : null,

              amount:
                isTempo &&
                payable
                  ? payable.amount
                  : null,

              paidAmount:
                isTempo &&
                payable
                  ? payable.paidAmount
                  : null,

              outstanding:
                isTempo &&
                payable
                  ? payable.outstanding
                  : null,

              status:
                isTempo &&
                payable
                  ? payable.status
                  : null,

              receiptId:
                invoiceReceipt?.id ??
                null,

              receiptNumber:
                invoiceReceipt?.number ??
                null,

              receiptDate:
                invoiceReceipt?.receiptDate ??
                null,
            }
          : null;

      // =================================================
      // ALREADY RECEIVED
      // =================================================

      const alreadyReceived =
        totalReceivedQty > 0 ||
        purchase.status ===
          "RECEIVED";

      // =================================================
      // RESPONSE
      // =================================================

      return {
        data: {
          id:
            purchase.id,

          sourceId:
            purchase.id,

          sourceKey:
            `PURCHASE-${purchase.id}`,

          sumber:
            "PURCHASE",

          nomor:
            purchase.number,

          tanggal:
            purchase.purchaseDate,

          status:
            purchase.status,

          remarks:
            purchase.remarks ??
            null,

          // =================================================
          // OUTLET
          // =================================================

          outlet: {
            id:
              purchase.outlet.id,

            code:
              purchase.outlet.code,

            name:
              purchase.outlet.name,
          },

          // =================================================
          // SUPPLIER
          // =================================================

          supplier:
            purchase.supplier
              ? {
                  id:
                    purchase
                      .supplier.id,

                  code:
                    purchase
                      .supplier.code,

                  name:
                    purchase
                      .supplier.name,

                  tempoDays:
                    purchase
                      .supplier
                      .tempoDays ??
                    null,
                }
              : null,

          sourceOutlet:
            null,

          // =================================================
          // PURCHASE DETAIL
          // =================================================

          purchase: {
            id:
              purchase.id,

            number:
              purchase.number,

            status:
              purchase.status,

            purchaseDate:
              purchase.purchaseDate,

            remarks:
              purchase.remarks ??
              null,

            paymentMethod,

            isTempo,

            alreadyReceived,

            invoiceNumber,

            invoiceDate:
              supplierInvoice
                ?.invoiceDate ??
              null,

            dueDate:
              supplierInvoice
                ?.dueDate ??
              null,

            tempoDays:
              supplierInvoice
                ?.tempoDays ??
              (
                isTempo
                  ? (
                      purchase
                        .supplier
                        ?.tempoDays ??
                      null
                    )
                  : null
              ),

            payable,

            supplierInvoice,

            receipts,

            receiptCount:
              receipts.length,
          },

          transfer:
            null,

          // =================================================
          // ITEMS
          // =================================================

          items,

          // =================================================
          // TOTAL
          // =================================================

          totalQty,

          totalReceivedQty,

          totalRemainingQty,

          totalValue,

          // =================================================
          // STATUS FLAGS
          //
          // receivedQty >= totalQty tetap dianggap
          // fully received.
          //
          // Jadi 15 / 10 = fully received.
          // =================================================

          isFullyReceived:
            totalReceivedQty >=
              totalQty &&
            totalQty > 0,

          isPartiallyReceived:
            totalReceivedQty > 0 &&
            totalReceivedQty <
              totalQty,

          isPending:
            totalReceivedQty ===
            0,

          // =================================================
          // FINANCIAL
          // =================================================

          paymentMethod,

          isTempo,

          payable,

          supplierInvoice,

          // =================================================
          // RECEIVING
          // =================================================

          receiving: {
            alreadyReceived,

            receiptCount:
              receipts.length,

            lastReceipt:
              receipts.length > 0
                ? receipts[0]
                : null,

            invoiceNumber,

            invoiceReceipt:
              invoiceReceipt
                ? {
                    id:
                      invoiceReceipt.id,

                    number:
                      invoiceReceipt.number,

                    invoiceNumber:
                      invoiceReceipt
                        .invoiceNumber,

                    receiptDate:
                      invoiceReceipt
                        .receiptDate,

                    remarks:
                      invoiceReceipt
                        .remarks ??
                      null,

                    createdAt:
                      invoiceReceipt
                        .createdAt,
                  }
                : null,
          },
        },
      };
    }

    // =====================================================
    // INTERNAL FUNCTION:
    // BUILD TRANSFER RESPONSE
    // =====================================================

async function createTransferResponse(
  transfer: any
) {
      if (!transfer.outlet) {
        return {
          error: jsonError(
            "Outlet tujuan tidak ditemukan",
            404
          ),
        };
      }

      if (
        !transfer.outlet.active
      ) {
        return {
          error: jsonError(
            "Outlet tujuan tidak aktif",
            400
          ),
        };
      }

      if (
        transfer.sourceOutlet &&
        !transfer.sourceOutlet.active
      ) {
        return {
          error: jsonError(
            "Outlet sumber kiriman tidak aktif",
            400
          ),
        };
      }

      const validationError =
        validateTransferItems(
          transfer.items
        );

      if (validationError) {
        return {
          error: jsonError(
            validationError,
            400
          ),
        };
      }

      const items =
        await buildTransferItems(
          transfer.items,
          {
            id: transfer.outlet.id,
            code: transfer.outlet.code,
          },
          {
            id: transfer.id,
            number: transfer.number,
            sourceOutletId: transfer.sourceOutletId,
            remarks: transfer.remarks,
          }
        );

      // =================================================
      // Qty aktif = qty asli dikurangi qty void parsial.
      const totalOriginalQty = roundQty(items.reduce((total, item) => total + item.qty, 0));
      const totalQty = roundQty(items.reduce((total, item) => total + Math.max(0, item.activeQty ?? item.qty), 0));
      const totalReceivedQty = roundQty(items.reduce((total, item) => total + (item.activeQty <= 0 ? 0 : item.receivedQty), 0));
      const totalRemainingQty = roundQty(items.reduce((total, item) => total + Math.max(0, (item.activeQty ?? item.qty) - item.receivedQty), 0));
      const totalValue = roundMoney(items.reduce((total, item) => total + item.subtotal, 0));
      const totalReceivedValue = roundMoney(items.reduce((total, item) => total + (item.activeQty <= 0 ? 0 : item.receivedSubtotal), 0));
      const totalVoidedItems = items.filter((item) => Number(item.voidedQty || 0) > 0).length;
      const totalVoidedQty = roundQty(items.reduce((total, item) => total + Number(item.voidedQty || 0), 0));

      const activeItems = items.filter((item) => Number(item.activeQty ?? item.qty) > 0);

      const fullyReceived =
        activeItems.length >
          0 &&
        activeItems.every(
          (item) =>
            item.receivedQty >=
            Number(item.activeQty ?? item.qty)
        );

      const partiallyReceived =
        activeItems.some(
          (item) =>
            item.receivedQty > 0
        ) &&
        !fullyReceived;

      const pending =
        activeItems.length >
          0 &&
        activeItems.every(
          (item) =>
            item.receivedQty ===
            0
        );

      return {
        data: {
          id:
            transfer.id,

          sourceId:
            transfer.id,

          sourceKey:
            `TRANSFER-${transfer.id}`,

          sumber:
            "TRANSFER",

          nomor:
            transfer.number,

          tanggal:
            transfer.transferDate,

          status:
            transfer.status,

          remarks:
            transfer.remarks ??
            null,

          // =================================================
          // SOURCE OUTLET
          // =================================================

          sourceOutlet:
            transfer.sourceOutlet
              ? {
                  id:
                    transfer
                      .sourceOutlet.id,

                  code:
                    transfer
                      .sourceOutlet.code,

                  name:
                    transfer
                      .sourceOutlet.name,
                }
              : null,

          // =================================================
          // DESTINATION
          // =================================================

          outlet: {
            id:
              transfer.outlet.id,

            code:
              transfer.outlet.code,

            name:
              transfer.outlet.name,
          },

          supplier:
            null,

          purchase:
            null,

          // =================================================
          // TRANSFER DETAIL
          // =================================================

          transfer: {
            id:
              transfer.id,

            number:
              transfer.number,

            status:
              transfer.status,

            transferDate:
              transfer.transferDate,

            remarks:
              transfer.remarks ??
              null,

            sourceOutlet:
              transfer.sourceOutlet
                ? {
                    id:
                      transfer
                        .sourceOutlet.id,

                    code:
                      transfer
                        .sourceOutlet.code,

                    name:
                      transfer
                        .sourceOutlet.name,
                  }
                : null,

            destinationOutlet: {
              id:
                transfer.outlet.id,

              code:
                transfer.outlet.code,

              name:
                transfer.outlet.name,
            },

            hasVoidedItems:
              totalVoidedItems >
              0,

            totalVoidedItems,

            totalVoidedQty,

            paymentMethod:
              null,

            isTempo:
              false,

            payable:
              null,

            supplierInvoice:
              null,
          },

          // =================================================
          // ITEMS
          //
          // SEMUA ITEM TERMASUK VOID
          // =================================================

          items,

          // =================================================
          // TOTAL
          // =================================================

          totalOriginalQty,

          totalQty,

          totalReceivedQty,

          totalRemainingQty,

          totalValue,

          totalReceivedValue,

          totalVoidedItems,

          totalVoidedQty,

          // =================================================
          // STATUS FLAGS
          // =================================================

          isFullyReceived:
            fullyReceived,

          isPartiallyReceived:
            partiallyReceived,

          isPending:
            pending,

          // =================================================
          // FINANCIAL
          // =================================================

          paymentMethod:
            null,

          isTempo:
            false,

          payable:
            null,

          supplierInvoice:
            null,

          // =================================================
          // RECEIVING
          // =================================================

          receiving: {
            alreadyReceived:
              totalReceivedQty >
              0,

            fullyReceived,

            partiallyReceived,

            pending,
          },
        },
      };
    }

    // =====================================================
    // EXPLICIT PURCHASE
    // =====================================================

    if (
      parsed.source ===
      "PURCHASE"
    ) {
      const purchase =
        await getPurchase(
          parsed.id
        );

      if (!purchase) {
        return jsonError(
          "Purchase Order tidak ditemukan",
          404
        );
      }

const result =
  await createPurchaseResponse(
    purchase
  );

      if (result.error) {
        return result.error;
      }

      return NextResponse.json({
        success: true,
        data: result.data,
      });
    }

    // =====================================================
    // EXPLICIT TRANSFER
    // =====================================================

    if (
      parsed.source ===
      "TRANSFER"
    ) {
      const transfer =
        await getTransfer(
          parsed.id
        );

      if (!transfer) {
        return jsonError(
          "Data kiriman gudang tidak ditemukan",
          404
        );
      }

const result =
  await createTransferResponse(
    transfer
  );

      if (result.error) {
        return result.error;
      }

      return NextResponse.json({
        success: true,
        data: result.data,
      });
    }

    // =====================================================
    // NUMERIC ID
    //
    // PURCHASE dahulu.
    // Jika tidak ada -> TRANSFER.
    // =====================================================

    if (
      parsed.source ===
      "NUMERIC"
    ) {
      // =================================================
      // COBA PURCHASE
      // =================================================

      const purchase =
        await getPurchase(
          parsed.id
        );

      if (purchase) {
const result =
  createPurchaseResponse(
    purchase
  );

        if (result.error) {
          return result.error;
        }

        return NextResponse.json({
          success: true,
          data: result.data,
        });
      }

      // =================================================
      // COBA TRANSFER
      // =================================================

      const transfer =
        await getTransfer(
          parsed.id
        );

      if (transfer) {
const result =
  await createTransferResponse(
    transfer
  );

        if (result.error) {
          return result.error;
        }

        return NextResponse.json({
          success: true,
          data: result.data,
        });
      }

      return jsonError(
        "Purchase Order atau Kiriman Gudang tidak ditemukan",
        404
      );
    }

    // =====================================================
    // FALLBACK
    // =====================================================

    return jsonError(
      "Sumber barang masuk tidak dikenali",
      400
    );
  } catch (error: any) {
    console.error(
      "GET DETAIL OUTLET BARANG MASUK ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          error?.message ||
          "Gagal mengambil detail barang masuk outlet",
      },
      {
        status: 500,
      }
    );
  }
}
// =====================================================
// PATCH HARGA ITEM BARANG MASUK
//
// Hanya ADMIN (Admin Pusat) yang dapat mengubah harga.
// Harga disimpan ke sumber transaksi aslinya agar dibaca
// kembali oleh detail dan laporan yang menggunakan sumber itu.
// Qty, saldo stok, dan status penerimaan tidak diubah.
// =====================================================

export async function PATCH(
  request: NextRequest,
  context: {
    params: Promise<{ id: string }>;
  }
) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return jsonError("Tidak login", 401);
    }

    if (!user.active) {
      return jsonError("User tidak aktif", 403);
    }

    const role = String(user.role || "").trim().toUpperCase();
    if (role !== "ADMIN") {
      return jsonError(
        "Hanya Admin Pusat yang dapat mengubah harga barang masuk.",
        403
      );
    }

    const params = await context.params;
    const parsed = parseSourceKey(String(params?.id || ""));
    if (!parsed) {
      return jsonError("ID barang masuk tidak valid", 400);
    }

    const body = await request.json().catch(() => null);
    const itemId = Number(body?.itemId);
    const rawPrice = body?.price;
    const price = Number(rawPrice);

    if (!Number.isInteger(itemId) || itemId <= 0) {
      return jsonError("ID item penerimaan tidak valid", 400);
    }

    if (
      rawPrice === null ||
      rawPrice === undefined ||
      String(rawPrice).trim() === "" ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      return jsonError("Harga harus berupa angka nol atau lebih", 400);
    }

    const normalizedPrice = roundMoney(price);

    const result = await prisma.$transaction(async (tx) => {
      // Harga 0 pada input berarti gunakan harga transaksi terakhir
      // yang sudah tersimpan di outlet tujuan. Nilai efektif ini kemudian
      // disimpan ke item sumber agar laporan ikut membaca harga yang sama.
      const resolvePriceForOutlet = async (
        outletId: number,
        barangId: number,
        excludeReferenceId?: number,
      ) => {
        const outlet = await tx.outlet.findUnique({
          where: { id: outletId },
          select: { id: true, code: true },
        });
        if (!outlet) {
          throw new Error("Outlet tujuan tidak ditemukan.");
        }
        if (normalizedPrice > 0) return normalizedPrice;
        return await getLatestOutletStoredPrice(
          outlet.id,
          outlet.code,
          barangId,
          excludeReferenceId,
          tx,
        );
      };
      // -------------------------------------------------
      // PURCHASE SUPPLIER
      // -------------------------------------------------
      const updatePurchasePrice = async (purchaseId: number) => {
        const item = await tx.outletPurchaseItem.findFirst({
          where: {
            id: itemId,
            purchaseId,
          },
          include: {
            purchase: {
              select: {
                id: true,
                status: true,
                outletId: true,
              },
            },
          },
        });

        if (!item) return null;
        if (Number(item.receivedQty || 0) <= 0) {
          throw new Error("Harga hanya dapat diubah untuk item yang sudah diterima.");
        }

        const effectivePrice = await resolvePriceForOutlet(
          item.purchase.outletId,
          item.barangId,
        );

        const receipt = await tx.outletReceipt.findFirst({
          where: { purchaseId },
          orderBy: { receiptDate: "desc" },
          select: { id: true, number: true },
        });

        if (!receipt) {
          throw new Error("Dokumen Receipt untuk Purchase ini tidak ditemukan.");
        }

        const purchaseSubtotal = roundMoney(
          Number(item.qty || 0) * effectivePrice
        );
        const receiptItems = await tx.outletReceiptItem.findMany({
          where: {
            receiptId: receipt.id,
            barangId: item.barangId,
          },
          orderBy: { id: "asc" },
        });
        const matchedReceiptItem =
          receiptItems.find(
            (receiptItem) =>
              Math.abs(
                Number(receiptItem.qty || 0) -
                Number(item.receivedQty || 0)
              ) <= 0.000001
          ) ?? receiptItems[0];

        if (!matchedReceiptItem) {
          throw new Error("Receipt Item untuk barang ini tidak ditemukan.");
        }

        await tx.outletPurchaseItem.update({
          where: { id: item.id },
          data: {
            price: effectivePrice,
            subtotal: purchaseSubtotal,
          },
        });

        const receiptSubtotal = roundMoney(
          Number(matchedReceiptItem.qty || 0) * effectivePrice
        );
        await tx.outletReceiptItem.update({
          where: { id: matchedReceiptItem.id },
          data: {
            price: effectivePrice,
            subtotal: receiptSubtotal,
          },
        });

        // Sinkronkan total PO supaya laporan yang membaca total
        // transaksi tidak tetap menggunakan nilai sebelum koreksi.
        const allPurchaseItems = await tx.outletPurchaseItem.findMany({
          where: { purchaseId },
          select: { subtotal: true },
        });
        const purchaseTotal = roundMoney(
          allPurchaseItems.reduce(
            (sum, current) => sum + Number(current.subtotal || 0),
            0
          )
        );
        await tx.outletPurchase.update({
          where: { id: purchaseId },
          data: { total: purchaseTotal },
        });

        return {
          price: effectivePrice,
          subtotal: receiptSubtotal,
          source: "PURCHASE" as const,
          receiptNumber: receipt.number,
        };
      };

      if (parsed.source === "PURCHASE") {
        const updated = await updatePurchasePrice(parsed.id);
        if (!updated) throw new Error("Item Purchase tidak ditemukan.");
        return updated;
      }

      if (parsed.source === "NUMERIC") {
        const purchaseItem = await tx.outletPurchaseItem.findFirst({
          where: { id: itemId, purchaseId: parsed.id },
          select: { id: true },
        });
        if (purchaseItem) {
          return await updatePurchasePrice(parsed.id);
        }
      }

      // -------------------------------------------------
      // TRANSFER GUDANG -> OUTLET / ANTAR OUTLET
      // -------------------------------------------------
      const transferId = parsed.id;
      const transferItem = await tx.outletTransferItem.findFirst({
        where: {
          id: itemId,
          transferId,
        },
        include: {
          transfer: {
            select: {
              id: true,
              number: true,
              status: true,
              outletId: true,
              sourceOutletId: true,
              remarks: true,
            },
          },
        },
      });

      if (!transferItem) {
        throw new Error("Item transfer tidak ditemukan.");
      }
      if (transferItem.voided) {
        throw new Error("Harga item VOID tidak dapat diubah.");
      }
      if (Number(transferItem.receivedQty || 0) <= 0) {
        throw new Error("Harga hanya dapat diubah untuk item yang sudah diterima.");
      }

      const effectivePrice = await resolvePriceForOutlet(
        transferItem.transfer.outletId,
        transferItem.barangId,
        transferId,
      );

      await tx.outletTransferItem.update({
        where: { id: transferItem.id },
        data: { unitPrice: effectivePrice },
      });

      const transferSubtotal = roundMoney(
        Number(transferItem.receivedQty || 0) * effectivePrice
      );

      // StockCard penerimaan outlet: hanya nilai harga yang diperbarui.
      const inboundCards = await tx.stockCard.findMany({
        where: {
          referenceId: transferId,
          barangId: transferItem.barangId,
          qtyIn: { gt: 0 },
          trxType: "OUTLET_TRANSFER_IN",
        },
        select: { id: true, qtyIn: true },
      });
      for (const card of inboundCards) {
        await tx.stockCard.update({
          where: { id: card.id },
          data: {
            unitPrice: effectivePrice,
            totalValue: roundMoney(Number(card.qtyIn || 0) * effectivePrice),
          },
        });
      }

      // Untuk kiriman Gudang Pusat, transfer juga mereferensikan
      // dokumen Delivery melalui remarks. Sinkronkan sumber DeliveryItem
      // dan StockCard gudang agar laporan yang membaca Delivery ikut benar.
      let deliveryNumber: string | null = null;
      const remarks = String(transferItem.transfer.remarks || "").trim();

      // Dukung format aktual dari create-transfer-by-number:
      // "Pengiriman {nomor Delivery} dari gudang",
      // sekaligus format lama:
      // "Pengiriman dari gudang - {nomor Delivery}".
      const deliveryMatch =
        remarks.match(
          /^Pengiriman\s+(.+?)\s+dari\s+gudang(?:\s+pusat)?$/i
        ) ??
        remarks.match(
          /^Pengiriman\s+dari\s+gudang(?:\s+pusat)?\s*-\s*(.+)$/i
        );

      if (!transferItem.transfer.sourceOutletId && deliveryMatch?.[1]) {
        deliveryNumber = deliveryMatch[1].trim();
      }

      if (deliveryNumber) {
        const delivery = await tx.delivery.findFirst({
          where: {
            number: deliveryNumber,
            outletId: transferItem.transfer.outletId,
          },
          select: { id: true },
        });

        if (delivery) {
          const deliveryItems = await tx.deliveryItem.findMany({
            where: {
              deliveryId: delivery.id,
              barangId: transferItem.barangId,
            },
            orderBy: { id: "asc" },
            select: { id: true, qty: true },
          });

          // Cocokkan baris berdasarkan barang + qty agar item barang
          // yang sama pada dokumen tidak ikut berubah seluruhnya.
          const matchedDeliveryItem =
            deliveryItems.find(
              (deliveryItem) =>
                Math.abs(
                  roundQty(Number(deliveryItem.qty || 0)) -
                  roundQty(Number(transferItem.qty || 0))
                ) <= 0.000001
            ) ?? deliveryItems[0];

          if (matchedDeliveryItem) {
            await tx.deliveryItem.update({
              where: { id: matchedDeliveryItem.id },
              data: {
                price: effectivePrice,
                subtotal: roundMoney(Number(matchedDeliveryItem.qty || 0) * effectivePrice),
              },
            });
          }

          const outboundCards = await tx.stockCard.findMany({
            where: {
              referenceId: delivery.id,
              barangId: transferItem.barangId,
              qtyOut: { gt: 0 },
              ...(matchedDeliveryItem
                ? { qtyOut: matchedDeliveryItem.qty }
                : {}),
            },
            select: { id: true, qtyOut: true },
          });
          for (const card of outboundCards) {
            await tx.stockCard.update({
              where: { id: card.id },
              data: {
                unitPrice: effectivePrice,
                totalValue: roundMoney(Number(card.qtyOut || 0) * effectivePrice),
              },
            });
          }
        }
      }

      return {
        price: effectivePrice,
        subtotal: transferSubtotal,
        source: "TRANSFER" as const,
        transferNumber: transferItem.transfer.number,
      };
    });

    return NextResponse.json({
      success: true,
      message: "Harga barang masuk berhasil diperbarui. Jika harga yang dikirim 0, sistem menggunakan harga transaksi terakhir outlet tujuan.",
      ...result,
    });
  } catch (error: any) {
    console.error("PATCH HARGA BARANG MASUK ERROR:", error);
    return jsonError(
      error?.message || "Gagal menyimpan harga barang masuk.",
      400
    );
  }
}
