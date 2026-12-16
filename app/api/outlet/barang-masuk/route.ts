
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";

// =====================================================
// CURRENT USER
// =====================================================

async function getCurrentUser() {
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
// HELPER: NORMALISASI ANGKA
// =====================================================

function toNumber(value: any): number {
  const result = Number(value ?? 0);

  return Number.isFinite(result)
    ? result
    : 0;
}

// =====================================================
// HELPER: HARGA TRANSFER
//
// Prioritas:
// 1. DeliveryItem.price untuk transfer pusat dari Surat Jalan.
// 2. OutletTransferItem.unitPrice yang tersimpan pada dokumen.
// 3. purchasePrice master barang untuk kompatibilitas dokumen lama.
// =====================================================

function getTransferUnitPrice(
  item: any,
  sourceDeliveryItem?: any,
): number {
  // Untuk transfer dari Gudang Pusat yang berasal dari Surat Jalan,
  // harga DeliveryItem adalah harga transaksi yang sama dengan /surat-jalan.
  const deliveryPrice = toNumber(sourceDeliveryItem?.price);
  if (deliveryPrice > 0) return deliveryPrice;

  // Harga transfer yang tersimpan tetap menjadi sumber berikutnya.
  const transferPrice = toNumber(item.unitPrice);
  if (transferPrice > 0) return transferPrice;

  // Kompatibilitas dokumen lama yang belum menyimpan unitPrice.
  return toNumber(item.barang?.purchasePrice);
}

function getSourceDeliveryNumber(transfer: any): string | null {
  if (transfer?.sourceOutletId) return null;

  const number = String(transfer?.number ?? "").trim();
  const remarks = String(transfer?.remarks ?? "").trim();

  const fromRemarks =
    remarks.match(/^pengiriman\s+(.+?)\s+dari\s+gudang(?:\s+pusat)?$/i)?.[1] ??
    remarks.match(/^pengiriman\s+dari\s+gudang(?:\s+pusat)?\s*-\s*(.+)$/i)?.[1];

  if (fromRemarks) return fromRemarks.trim();

  if (/^TRF-DO(?:-DR)?-/i.test(number)) {
    return number.replace(/^TRF-/i, "").trim();
  }

  return null;
}

// =====================================================
// GET OUTLET BARANG MASUK
//
// ADMIN / MANAGER
// -> semua outlet
// -> bisa filter outlet
// -> bisa filter tanggal
//
// OUTLET_ADMIN
// -> hanya outlet sendiri
//
// SUMBER:
// 1. PURCHASE SUPPLIER
// 2. GUDANG / PUSAT -> OUTLET
// 3. OUTLET -> OUTLET
//
// VOID:
// - Transfer tetap tampil
// - Transfer tetap bisa RECEIVED
// - Item void tetap ditampilkan
// - Item void tidak dianggap sebagai received
// - Item void tidak masuk perhitungan received
// - Ditandai hasVoid = true
// - voidItemCount dan voidTotalQty dikirim
//
// INVOICE SUPPLIER:
// - Diambil dari OutletReceipt.invoiceNumber
// - Relasi berdasarkan OutletReceipt.purchaseId
//
// TOTAL HARGA:
// - Purchase = SUM seluruh subtotal item
// - Transfer = SUM (qty × unitPrice)
// - Transfer lama tanpa unitPrice menggunakan purchasePrice
//
// =====================================================

export async function GET(
  request: NextRequest
) {
  try {
    // ===================================================
    // 1. SESSION
    // ===================================================

    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Tidak login",
        },
        {
          status: 401,
        }
      );
    }

    // ===================================================
    // 2. USER AKTIF
    // ===================================================

    if (!user.active) {
      return NextResponse.json(
        {
          success: false,
          message: "User tidak aktif",
        },
        {
          status: 403,
        }
      );
    }

    // ===================================================
    // 3. ROLE
    // ===================================================

    const role = String(
      user.role || ""
    ).toUpperCase();

    if (
      role !== "ADMIN" &&
      role !== "MANAGER" &&
      role !== "OUTLET_ADMIN"
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Tidak memiliki akses barang masuk outlet",
        },
        {
          status: 403,
        }
      );
    }

    // ===================================================
    // 4. QUERY PARAMETER
    // ===================================================

    const { searchParams } =
      new URL(request.url);

    const outletIdParam =
      searchParams.get("outletId");

    const dateFrom =
      searchParams.get("dateFrom");

    const dateTo =
      searchParams.get("dateTo");

    // ===================================================
    // 5. VALIDASI OUTLET ID
    // ===================================================

    let selectedOutletId:
      number | null = null;

    if (outletIdParam) {
      const parsedOutletId =
        Number(outletIdParam);

      if (
        !Number.isInteger(parsedOutletId) ||
        parsedOutletId <= 0
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Outlet ID tidak valid",
          },
          {
            status: 400,
          }
        );
      }

      selectedOutletId = parsedOutletId;
    }

    // ===================================================
    // 6. SECURITY OUTLET
    // ===================================================

    let outletFilter: any = {};

    if (role === "OUTLET_ADMIN") {
      // -------------------------------------------------
      // OUTLET_ADMIN WAJIB MEMILIKI OUTLET
      // -------------------------------------------------

      if (
        !user.outletId ||
        !Number.isInteger(user.outletId) ||
        user.outletId <= 0
      ) {
        return NextResponse.json(
          {
            success: false,
            message:
              "User outlet belum terhubung dengan outlet",
          },
          {
            status: 400,
          }
        );
      }

      // -------------------------------------------------
      // OUTLET_ADMIN TIDAK BOLEH MELIHAT OUTLET LAIN
      // -------------------------------------------------

      if (
        selectedOutletId !== null &&
        selectedOutletId !== user.outletId
      ) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Anda hanya dapat melihat barang masuk outlet sendiri",
          },
          {
            status: 403,
          }
        );
      }

      outletFilter = {
        outletId: user.outletId,
      };
    } else {
      // -------------------------------------------------
      // ADMIN / MANAGER
      // -------------------------------------------------

      if (selectedOutletId !== null) {
        outletFilter = {
          outletId: selectedOutletId,
        };
      }
    }

    // ===================================================
    // 7. FILTER TANGGAL
    // ===================================================

    function buildDateFilter(fieldName: string) {
      const filter: any = {};

      if (dateFrom) {
        const start =
          new Date(`${dateFrom}T00:00:00`);

        if (Number.isNaN(start.getTime())) {
          throw new Error(
            "Tanggal awal tidak valid"
          );
        }

        filter[fieldName] = {
          ...(filter[fieldName] || {}),
          gte: start,
        };
      }

      if (dateTo) {
        const end =
          new Date(`${dateTo}T23:59:59.999`);

        if (Number.isNaN(end.getTime())) {
          throw new Error(
            "Tanggal akhir tidak valid"
          );
        }

        filter[fieldName] = {
          ...(filter[fieldName] || {}),
          lte: end,
        };
      }

      return filter;
    }

    // ===================================================
    // 8. PURCHASE DATE FILTER
    // ===================================================

    const purchaseDateFilter =
      buildDateFilter("purchaseDate");

    // ===================================================
    // 9. PURCHASE OUTLET
    // ===================================================

    const purchases =
      await prisma.outletPurchase.findMany({
        where: {
          ...outletFilter,
          ...purchaseDateFilter,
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
            },
          },

          items: {
            include: {
              barang: true,
            },
          },
        },

        orderBy: {
          purchaseDate: "desc",
        },
      });

    // ===================================================
    // 10. VALIDASI PURCHASE
    //
    // Semua item Purchase harus berasal dari CENTRAL.
    // ===================================================

    const validPurchases =
      purchases.filter((purchase) => {
        if (
          !purchase.outlet ||
          !purchase.outlet.active
        ) {
          return false;
        }

        return purchase.items.every(
          (item) =>
            item.barang &&
            item.barang.source === "CENTRAL"
        );
      });

    // ===================================================
    // 11. AMBIL INVOICE SUPPLIER
    //
    // OutletReceipt.purchaseId
    //          ↓
    // OutletPurchase.id
    //
    // Tidak menggunakan purchase.number sebagai
    // invoice supplier.
    // ===================================================

    const purchaseIds =
      validPurchases.map(
        (purchase) => purchase.id
      );

    const purchaseReceipts =
      purchaseIds.length > 0
        ? await prisma.outletReceipt.findMany({
            where: {
              purchaseId: {
                in: purchaseIds,
              },
            },

            select: {
              purchaseId: true,
              invoiceNumber: true,
            },

            orderBy: {
              id: "desc",
            },
          })
        : [];

    // ===================================================
    // 12. MAP RECEIPT BY PURCHASE ID
    // ===================================================

    const receiptByPurchaseId =
      new Map<number, string | null>();

    for (const receipt of purchaseReceipts) {
      if (
        receiptByPurchaseId.has(
          receipt.purchaseId
        )
      ) {
        continue;
      }

      const invoiceNumber =
        typeof receipt.invoiceNumber === "string"
          ? receipt.invoiceNumber.trim()
          : "";

      receiptByPurchaseId.set(
        receipt.purchaseId,
        invoiceNumber || null
      );
    }

    // ===================================================
    // 13. MAP PURCHASE
    // ===================================================

    const purchaseData =
      validPurchases.map((purchase) => {
        // ------------------------------------------------
        // TOTAL QTY PURCHASE
        // ------------------------------------------------

        const totalItem =
          purchase.items.reduce(
            (total, item) =>
              total + toNumber(item.qty),
            0
          );

        // ------------------------------------------------
        // TOTAL RECEIVED
        // ------------------------------------------------

        const totalReceived =
          purchase.items.reduce(
            (total, item) =>
              total + toNumber(item.receivedQty),
            0
          );

        // ------------------------------------------------
        // TOTAL HARGA PURCHASE
        //
        // SUM seluruh subtotal item.
        //
        // Tidak menghitung ulang dari qty × price
        // karena subtotal merupakan nilai transaksi
        // yang tersimpan pada detail pembelian.
        // ------------------------------------------------

        const totalHarga =
          purchase.items.reduce(
            (total, item) =>
              total + toNumber(item.subtotal),
            0
          );

        // ------------------------------------------------
        // STATUS
        // ------------------------------------------------

        let status =
          String(purchase.status);

        if (
          totalReceived > 0 &&
          totalReceived < totalItem
        ) {
          status = "PARTIAL";
        }

        if (
          totalItem > 0 &&
          totalReceived >= totalItem
        ) {
          status = "RECEIVED";
        }

        // ------------------------------------------------
        // INVOICE SUPPLIER
        // ------------------------------------------------

        const invoiceNumber =
          receiptByPurchaseId.get(
            purchase.id
          ) ?? null;

        return {
          id: `PURCHASE-${purchase.id}`,

          sourceId: purchase.id,

          sumber: "PURCHASE" as const,

          jenisTransfer: null,

          nomor: purchase.number,

          invoiceNumber,

          tanggal: purchase.purchaseDate,

          status,

          totalItem,

          totalReceived,

          // TOTAL HARGA DOKUMEN
          totalHarga,

          // Purchase tidak memiliki void.
          hasVoid: false,

          voidItemCount: 0,

          voidTotalQty: 0,

          // ------------------------------------------------
          // OUTLET
          // ------------------------------------------------

          outletId:
            purchase.outlet?.id ?? null,

          outlet: purchase.outlet
            ? {
                id: purchase.outlet.id,
                code: purchase.outlet.code,
                name: purchase.outlet.name,
              }
            : null,

          sourceOutletId: null,

          sourceOutlet: null,

          destinationOutlet: purchase.outlet
            ? {
                id: purchase.outlet.id,
                code: purchase.outlet.code,
                name: purchase.outlet.name,
              }
            : null,

          // ------------------------------------------------
          // SUPPLIER
          // ------------------------------------------------

          supplier: purchase.supplier
            ? {
                id: purchase.supplier.id,
                code: purchase.supplier.code,
                name: purchase.supplier.name,
              }
            : null,

          // ------------------------------------------------
          // PURCHASE DETAIL
          // ------------------------------------------------

          purchase: {
            id: purchase.id,

            number: purchase.number,

            status: purchase.status,

            purchaseDate: purchase.purchaseDate,

            remarks: purchase.remarks,

            invoiceNumber,

            // TOTAL HARGA DETAIL DOKUMEN
            totalHarga,
          },

          transfer: null,

          // ------------------------------------------------
          // ITEMS
          // ------------------------------------------------

          items: purchase.items.map((item) => ({
            id: item.id,

            barangId: item.barangId,

            qty: toNumber(item.qty),

            receivedQty: toNumber(item.receivedQty),

            price: toNumber(item.price),

            subtotal: toNumber(item.subtotal),

            voided: false,

            voidedAt: null,

            voidReason: null,

            barang: item.barang,
          })),
        };
      });

    // ===================================================
    // 14. TRANSFER DATE FILTER
    // ===================================================

    const transferDateFilter =
      buildDateFilter("transferDate");

    // ===================================================
    // 15. OUTLET TRANSFER
    // ===================================================

    const transfers =
      await prisma.outletTransfer.findMany({
        where: {
          ...outletFilter,
          ...transferDateFilter,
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

          items: {
            include: {
              barang: true,
            },
          },
        },

        orderBy: {
          transferDate: "desc",
        },
      });

    // ---------------------------------------------------
    // HARGA SUMBER SURAT JALAN UNTUK TRANSFER PUSAT
    //
    // OutletTransferItem.unitPrice pada sebagian dokumen lama
    // masih 0. Harga transaksi yang sudah benar berada pada
    // DeliveryItem.price (sumber yang sama dengan /surat-jalan).
    // Ambil seluruh Delivery terkait sekaligus agar tidak N+1 query.
    // ---------------------------------------------------
    const deliveryNumberByTransferId = new Map<number, string>();
    for (const transfer of transfers) {
      const deliveryNumber = getSourceDeliveryNumber(transfer);
      if (deliveryNumber) {
        deliveryNumberByTransferId.set(transfer.id, deliveryNumber);
      }
    }

    const sourceDeliveryNumbers = Array.from(
      new Set(Array.from(deliveryNumberByTransferId.values()))
    );

    const sourceDeliveries = sourceDeliveryNumbers.length > 0
      ? await prisma.delivery.findMany({
          where: { number: { in: sourceDeliveryNumbers } },
          select: {
            number: true,
            items: {
              select: {
                id: true,
                barangId: true,
                qty: true,
                price: true,
                subtotal: true,
              },
            },
          },
        })
      : [];

    const sourceDeliveryItemsByNumber = new Map<string, any[]>();
    for (const delivery of sourceDeliveries) {
      sourceDeliveryItemsByNumber.set(delivery.number, delivery.items);
    }

    // ===================================================
    // 16. VALIDASI TRANSFER
    //
    // Item VOID tetap dianggap valid agar transaksi
    // tetap muncul di halaman Barang Masuk.
    // ===================================================

    const validTransfers =
      transfers.filter((transfer) => {
        if (
          !transfer.outlet ||
          !transfer.outlet.active
        ) {
          return false;
        }

        return transfer.items.every((item) => {
          // ITEM VOID TETAP DITAMPILKAN

          if (item.voided === true) {
            return true;
          }

          // ITEM NON-VOID HARUS CENTRAL

          return (
            item.barang &&
            item.barang.source === "CENTRAL"
          );
        });
      });

    // ===================================================
    // 17. MAP TRANSFER
    // ===================================================

    const transferData =
      validTransfers.map((transfer) => {
        // ------------------------------------------------
        // TOTAL ITEM
        //
        // Tetap memakai seluruh qty, termasuk item VOID.
        // ------------------------------------------------

        const totalItem =
          transfer.items.reduce(
            (total, item) =>
              total + toNumber(item.qty),
            0
          );

        // ------------------------------------------------
        // TOTAL RECEIVED
        //
        // ITEM VOID TIDAK BOLEH MENAMBAH RECEIVED.
        // ------------------------------------------------

        const totalReceived =
          transfer.items.reduce(
            (total, item) => {
              if (item.voided === true) {
                return total;
              }

              return (
                total +
                toNumber(item.receivedQty)
              );
            },
            0
          );

        // ------------------------------------------------
        // VOID
        // ------------------------------------------------

        const voidItems =
          transfer.items.filter(
            (item) => item.voided === true
          );

        const voidItemCount =
          voidItems.length;

        const voidTotalQty =
          voidItems.reduce(
            (total, item) =>
              total + toNumber(item.qty),
            0
          );

        const hasVoid =
          voidItemCount > 0;

        // ------------------------------------------------
        // STATUS
        // ------------------------------------------------

        const activeTotalItem =
          transfer.items.reduce(
            (total, item) => {
              if (item.voided === true) {
                return total;
              }

              return (
                total +
                toNumber(item.qty)
              );
            },
            0
          );

        let status =
          String(transfer.status);

        if (
          activeTotalItem > 0 &&
          totalReceived > 0 &&
          totalReceived < activeTotalItem
        ) {
          status = "PARTIAL";
        }

        if (
          activeTotalItem > 0 &&
          totalReceived >= activeTotalItem
        ) {
          status = "RECEIVED";
        }

        // ------------------------------------------------
        // TRANSAKSI YANG SELURUH ITEM-NYA VOID
        // ------------------------------------------------

        if (
          activeTotalItem <= 0 &&
          hasVoid
        ) {
          status = "VOID";
        }

        // ------------------------------------------------
        // JENIS TRANSFER
        // ------------------------------------------------

        const jenisTransfer =
          transfer.sourceOutletId
            ? "OUTLET_TO_OUTLET"
            : "WAREHOUSE_TO_OUTLET";

        // ------------------------------------------------
        // MAP ITEM TRANSFER
        //
        // Harga DeliveryItem menjadi sumber utama untuk transfer pusat.
        // Jika tidak tersedia, gunakan unitPrice transfer, lalu
        // purchasePrice master barang untuk dokumen lama.
        // ------------------------------------------------

        const sourceDeliveryNumber =
          deliveryNumberByTransferId.get(transfer.id) ?? null;
        const sourceDeliveryItems = sourceDeliveryNumber
          ? sourceDeliveryItemsByNumber.get(sourceDeliveryNumber) ?? []
          : [];

        const mappedItems =
          transfer.items.map((item) => {
            const qty =
              toNumber(item.qty);

            // Cocokkan berdasarkan barang dan kuantitas agar harga
            // dari baris Delivery yang berbeda tidak tertukar.
            const sourceDeliveryItem =
              sourceDeliveryItems.find((deliveryItem) =>
                Number(deliveryItem.barangId) === Number(item.barangId) &&
                Math.abs(toNumber(deliveryItem.qty) - qty) <= 0.000001
              ) ??
              sourceDeliveryItems.find((deliveryItem) =>
                Number(deliveryItem.barangId) === Number(item.barangId)
              );

            const price =
              getTransferUnitPrice(item, sourceDeliveryItem);

            const receivedQty =
              item.voided === true
                ? 0
                : toNumber(item.receivedQty);

            const subtotal =
              qty * price;

            return {
              id: item.id,

              barangId: item.barangId,

              qty,

              receivedQty,

              // VOID INFO
              voided: item.voided === true,

              voidedAt: item.voidedAt,

              voidReason: item.voidReason,

              // HARGA ITEM
              price,

              unitPrice: price,

              // SUBTOTAL ITEM
              subtotal,

              barang: item.barang,
            };
          });

        // ------------------------------------------------
        // TOTAL HARGA TRANSFER
        //
        // SUM (qty × unitPrice) seluruh item.
        //
        // Menggunakan harga yang sama dengan hasil
        // mapping detail agar total dan subtotal
        // selalu konsisten.
        //
        // Item VOID tetap masuk total dokumen karena
        // total ini merepresentasikan nilai seluruh
        // detail transaksi transfer.
        // ------------------------------------------------

        const totalHarga =
          mappedItems.reduce(
            (total, item) =>
              total + item.subtotal,
            0
          );

        return {
          id: `TRANSFER-${transfer.id}`,

          sourceId: transfer.id,

          sumber: "TRANSFER" as const,

          jenisTransfer,

          nomor: transfer.number,

          invoiceNumber: null,

          tanggal: transfer.transferDate,

          status,

          totalItem,

          totalReceived,

          // TOTAL HARGA DOKUMEN
          totalHarga,

          // VOID SUMMARY
          hasVoid,

          voidItemCount,

          voidTotalQty,

          // ------------------------------------------------
          // SOURCE OUTLET
          // ------------------------------------------------

          sourceOutletId:
            transfer.sourceOutletId ?? null,

          sourceOutlet: transfer.sourceOutlet
            ? {
                id: transfer.sourceOutlet.id,
                code: transfer.sourceOutlet.code,
                name: transfer.sourceOutlet.name,
              }
            : null,

          // ------------------------------------------------
          // DESTINATION OUTLET
          // ------------------------------------------------

          outletId:
            transfer.outlet?.id ?? null,

          outlet: transfer.outlet
            ? {
                id: transfer.outlet.id,
                code: transfer.outlet.code,
                name: transfer.outlet.name,
              }
            : null,

          destinationOutlet: transfer.outlet
            ? {
                id: transfer.outlet.id,
                code: transfer.outlet.code,
                name: transfer.outlet.name,
              }
            : null,

          supplier: null,

          purchase: null,

          // ------------------------------------------------
          // TRANSFER DETAIL
          // ------------------------------------------------

          transfer: {
            id: transfer.id,

            number: transfer.number,

            status: transfer.status,

            transferDate: transfer.transferDate,

            remarks: transfer.remarks,

            sourceOutletId:
              transfer.sourceOutletId,

            destinationOutletId:
              transfer.outletId,

            jenisTransfer,

            // TOTAL HARGA DETAIL DOKUMEN
            totalHarga,
          },

          // ------------------------------------------------
          // ITEMS
          // ------------------------------------------------

          items: mappedItems,
        };
      });

    // ===================================================
    // 18. GABUNG PURCHASE + TRANSFER
    // ===================================================

    const data = [
      ...purchaseData,
      ...transferData,
    ].sort(
      (a, b) =>
        new Date(b.tanggal).getTime() -
        new Date(a.tanggal).getTime()
    );

    // ===================================================
    // 19. RESPONSE
    // ===================================================

    return NextResponse.json({
      success: true,

      user: {
        id: user.id,

        fullname: user.fullname,

        role: user.role,

        outletId: user.outletId,
      },

      filters: {
        outletId:
          role === "OUTLET_ADMIN"
            ? user.outletId
            : selectedOutletId,

        dateFrom: dateFrom || null,

        dateTo: dateTo || null,
      },

      data,
    });
  } catch (error: any) {
    console.error(
      "GET OUTLET BARANG MASUK ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,

        message:
          error?.message ||
          "Gagal mengambil data barang masuk outlet",
      },
      {
        status: 500,
      }
    );
  }
}
