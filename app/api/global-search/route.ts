
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOutletActor } from "@/lib/outlet-access";

type SearchResult = {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  href: string;
  date?: string | null;
};

// Role yang hanya boleh melihat data outlet sendiri.
const OUTLET_ROLES = new Set([
  "OUTLET_ADMIN",
  "ADMIN_OUTLET",
  "STAFF_OUTLET",
]);

function result(
  id: number | string,
  title: string,
  subtitle: string,
  category: string,
  href: string,
  date?: Date | string | null,
): SearchResult {
  return {
    id: `${category}-${id}`,
    title,
    subtitle,
    category,
    href,
    date: date ? new Date(date).toISOString() : null,
  };
}

export async function GET(request: NextRequest) {
  try {
    // =====================================================
    // 1. AUTHENTICATION & ROLE
    // =====================================================

    const actor = await getOutletActor();

    if (!actor || !actor.active) {
      return NextResponse.json(
        {
          success: false,
          message: "Sesi tidak valid atau akun tidak aktif.",
        },
        { status: 401 },
      );
    }

    const role = String(actor.role || "").toUpperCase();
    const isOutletUser = OUTLET_ROLES.has(role);
    const isFinance = role === "FINANCE";

    if (isOutletUser && (!actor.outletId || actor.outletId <= 0)) {
      return NextResponse.json(
        {
          success: false,
          message: "Akun outlet belum terhubung ke outlet.",
        },
        { status: 403 },
      );
    }

    const q = (
      request.nextUrl.searchParams.get("q") || ""
    ).trim();

    if (q.length < 2) {
      return NextResponse.json({
        success: true,
        data: [],
      });
    }

    if (q.length > 100) {
      return NextResponse.json(
        {
          success: false,
          message: "Kata pencarian maksimal 100 karakter.",
        },
        { status: 400 },
      );
    }

    const contains = { contains: q };
    const outletId = actor.outletId ?? -1;

    const tasks: Array<Promise<SearchResult[]>> = [];

    // =====================================================
    // 2. PURCHASE PUSAT
    // ADMIN / MANAGER
    // Detail: /purchase/[id]
    // =====================================================

    if (!isOutletUser) {
      tasks.push(
        prisma.purchase
          .findMany({
            where: {
              OR: [
                { number: contains },
                { remarks: contains },
                { supplier: { name: contains } },
              ],
            },
            select: {
              id: true,
              number: true,
              purchaseDate: true,
              status: true,
              supplier: {
                select: { name: true },
              },
            },
            take: 10,
            orderBy: {
              purchaseDate: "desc",
            },
          })
          .then((rows) =>
            rows.map((x) =>
              result(
                x.id,
                x.number,
                `PO Pusat · ${x.supplier.name} · ${x.status}`,
                "Purchase Pusat",
                `/purchase/${x.id}`,
                x.purchaseDate,
              ),
            ),
          ),
      );
    }

// =====================================================
// 3. PURCHASE OUTLET
//
// FINANCE:
// - Bisa mencari nomor dokumen PO.
// - Bisa membuka daftar Purchase Outlet.
// - Bisa membuka detail Purchase Outlet.
//
// ADMIN / MANAGER:
// - Semua outlet.
//
// OUTLET:
// - Outlet sendiri.
// =====================================================

tasks.push(
  prisma.outletPurchase
    .findMany({
      where: {
        AND: [
          {
            OR: isFinance
              ? [{ number: contains }]
              : [
                  { number: contains },
                  { remarks: contains },
                  { supplier: { name: contains } },
                ],
          },
          ...(isOutletUser ? [{ outletId }] : []),
        ],
      },
      select: {
        id: true,
        number: true,
        purchaseDate: true,
        status: true,
        supplier: {
          select: { name: true },
        },
        outlet: {
          select: { name: true },
        },
      },
      take: 10,
      orderBy: {
        purchaseDate: "desc",
      },
    })
    .then((rows) => {
      const results: SearchResult[] = [];

      if (isFinance && rows.length > 0) {
        results.push(
          result(
            "finance-purchase-list",
            "Daftar Purchase Outlet",
            "Buka halaman Purchase Outlet · Akses pembayaran Finance",
            "Purchase Outlet",
            "/outlet/purchase",
          ),
        );
      }

      for (const x of rows) {
        results.push(
          result(
            x.id,
            x.number,
            `Purchase Outlet · ${x.outlet.name} · ${x.supplier.name} · ${x.status}`,
            "Purchase Outlet",
            `/outlet/purchase/${x.id}`,
            x.purchaseDate,
          ),
        );

        if (!isFinance) {
          results.push(
            result(
              x.id,
              x.number,
              `Barang Masuk Outlet · ${x.outlet.name} · ${x.supplier.name} · ${x.status}`,
              "Barang Masuk Outlet",
              `/outlet/barang-masuk/PURCHASE-${x.id}`,
              x.purchaseDate,
            ),
          );
        }
      }

      return results;
    }),
);

    // =====================================================
    // 4. DELIVERY / DO
    // ADMIN: SEMUA DOKUMEN
    // OUTLET: DOKUMEN OUTLET SENDIRI
    // =====================================================

    tasks.push(
      prisma.delivery
        .findMany({
          where: {
            AND: [
              {
                OR: [
                  { number: contains },
                  { remarks: contains },
                  { customer: { name: contains } },
                  {
                    suratJalan: {
                      is: {
                        number: contains,
                      },
                    },
                  },
                ],
              },
              ...(isOutletUser
                ? [
                    {
                      outletId,
                      status: "RELEASED" as const,
                    },
                  ]
                : []),
            ],
          },
          select: {
            id: true,
            number: true,
            outletId: true,
            deliveryDate: true,
            status: true,
            customer: {
              select: { name: true },
            },
            outlet: {
              select: { name: true },
            },
            suratJalan: {
              select: { number: true },
            },
          },
          take: 12,
          orderBy: {
            deliveryDate: "desc",
          },
        })
        .then(async (rows) => {
          const mapped = await Promise.all(
            rows.map(async (x) => {
              if (isOutletUser) {
                const transfer =
                  await prisma.outletTransfer.findFirst({
                    where: {
                      outletId: x.outletId ?? outletId,
                      remarks: {
                        contains: x.number,
                      },
                    },
                    select: { id: true },
                    orderBy: {
                      createdAt: "desc",
                    },
                  });

                if (!transfer) return null;

                return result(
                  `TRANSFER-${transfer.id}`,
                  x.suratJalan?.number || x.number,
                  `Barang Masuk · ${x.outlet?.name || "Outlet"} · ${x.status}`,
                  "Delivery",
                  `/outlet/barang-masuk/TRANSFER-${transfer.id}`,
                  x.deliveryDate,
                );
              }

              return result(
                x.id,
                x.suratJalan?.number || x.number,
                `Delivery · ${x.outlet?.name || x.customer?.name || "Pengiriman"} · ${x.status}`,
                "Delivery",
                `/barang-keluar/${x.id}`,
                x.deliveryDate,
              );
            }),
          );

          return mapped.filter(
            (item): item is SearchResult => item !== null,
          );
        }),
    );

    // =====================================================
    // 5. DELIVERY REQUEST
    // =====================================================

    tasks.push(
      prisma.deliveryRequest
        .findMany({
          where: {
            AND: [
              {
                OR: [
                  { number: contains },
                  { remarks: contains },
                  { customer: { name: contains } },
                ],
              },
              ...(isOutletUser ? [{ outletId }] : []),
            ],
          },
          select: {
            id: true,
            number: true,
            requestDate: true,
            status: true,
            outlet: {
              select: { name: true },
            },
          },
          take: 8,
          orderBy: {
            requestDate: "desc",
          },
        })
        .then((rows) =>
          rows.map((x) =>
            result(
              x.id,
              x.number,
              `Permintaan Delivery · ${x.outlet.name} · ${x.status}`,
              "Permintaan Delivery",
              `/outlet/delivery-request`,
              x.requestDate,
            ),
          ),
        ),
    );

    // =====================================================
    // 6. TRANSFER OUTLET
    // =====================================================

    tasks.push(
      prisma.outletTransfer
        .findMany({
          where: {
            AND: [
              {
                OR: [
                  { number: contains },
                  { remarks: contains },
                ],
              },
              ...(isOutletUser
                ? [
                    {
                      OR: [
                        { outletId },
                        { sourceOutletId: outletId },
                      ],
                    },
                  ]
                : []),
            ],
          },
          select: {
            id: true,
            number: true,
            transferDate: true,
            status: true,
            outlet: {
              select: { name: true },
            },
            sourceOutlet: {
              select: { name: true },
            },
          },
          take: 8,
          orderBy: {
            transferDate: "desc",
          },
        })
        .then((rows) =>
          rows.map((x) =>
            result(
              x.id,
              x.number,
              `Transfer · ${x.sourceOutlet?.name || "Delivery Order"} → ${x.outlet.name} · ${x.status}`,
              "Delivery",
              `/outlet/barang-masuk/TRANSFER-${x.id}`,
              x.transferDate,
            ),
          ),
        ),
    );

    // =====================================================
    // 7. TRANSFER GUDANG
    // =====================================================

    tasks.push(
      prisma.outletWarehouseTransfer
        .findMany({
          where: {
            AND: [
              {
                OR: [
                  { number: contains },
                  { remarks: contains },
                ],
              },
              ...(isOutletUser ? [{ outletId }] : []),
            ],
          },
          select: {
            id: true,
            number: true,
            transferDate: true,
            status: true,
            outlet: {
              select: { name: true },
            },
          },
          take: 8,
          orderBy: {
            transferDate: "desc",
          },
        })
        .then((rows) =>
          rows.map((x) =>
            result(
              x.id,
              x.number,
              `Transfer Gudang · ${x.outlet.name} · ${x.status}`,
              "Transfer Gudang",
              `/outlet/transfer-gudang`,
              x.transferDate,
            ),
          ),
        ),
    );

    // =====================================================
    // 8. STOCK OPNAME
    // =====================================================

    tasks.push(
      prisma.stockOpname
        .findMany({
          where: {
            AND: [
              { code: contains },
              ...(isOutletUser ? [{ outletId }] : []),
            ],
          },
          select: {
            id: true,
            code: true,
            date: true,
            status: true,
            outlet: {
              select: { name: true },
            },
          },
          take: 8,
          orderBy: {
            date: "desc",
          },
        })
        .then((rows) =>
          rows.map((x) =>
            result(
              x.id,
              x.code,
              `Stock Opname · ${x.outlet?.name || "Gudang Pusat"} · ${x.status}`,
              "Stock Opname",
              isOutletUser
                ? `/outlet/stock-opname`
                : `/laporan/stock-opname/${x.id}`,
              x.date,
            ),
          ),
        ),
    );

    // =====================================================
    // 9. ADJUSTMENT PUSAT
    // =====================================================

    if (!isOutletUser) {
      tasks.push(
        prisma.adjustment
          .findMany({
            where: {
              OR: [
                { number: contains },
                { reason: contains },
                { remarks: contains },
              ],
            },
            select: {
              id: true,
              number: true,
              adjustmentDate: true,
              status: true,
              warehouse: true,
            },
            take: 8,
            orderBy: {
              adjustmentDate: "desc",
            },
          })
          .then((rows) =>
            rows.map((x) =>
              result(
                x.id,
                x.number,
                `Penyesuaian Stok · ${x.warehouse} · ${x.status}`,
                "Adjustment Pusat",
                `/adjustment`,
                x.adjustmentDate,
              ),
            ),
          ),
      );
    }

    // =====================================================
    // 10. ADJUSTMENT OUTLET
    // =====================================================

    tasks.push(
      prisma.outletAdjustment
        .findMany({
          where: {
            AND: [
              {
                OR: [
                  { number: contains },
                  { reason: contains },
                  { remarks: contains },
                ],
              },
              ...(isOutletUser ? [{ outletId }] : []),
            ],
          },
          select: {
            id: true,
            number: true,
            adjustmentDate: true,
            status: true,
            outlet: {
              select: { name: true },
            },
          },
          take: 8,
          orderBy: {
            adjustmentDate: "desc",
          },
        })
        .then((rows) =>
          rows.map((x) =>
            result(
              x.id,
              x.number,
              `Penyesuaian Outlet · ${x.outlet.name} · ${x.status}`,
              "Adjustment Outlet",
              `/outlet/adjustment`,
              x.adjustmentDate,
            ),
          ),
        ),
    );

    // =====================================================
    // 11. MANUFACTURE
    // =====================================================

    tasks.push(
      prisma.manufactureOrder
        .findMany({
          where: {
            AND: [
              {
                OR: [
                  { number: contains },
                  { note: contains },
                ],
              },
              ...(isOutletUser ? [{ outletId }] : []),
            ],
          },
          select: {
            id: true,
            number: true,
            productionDate: true,
            status: true,
            outlet: {
              select: { name: true },
            },
          },
          take: 8,
          orderBy: {
            productionDate: "desc",
          },
        })
        .then((rows) =>
          rows.map((x) =>
            result(
              x.id,
              x.number,
              `Produksi · ${x.outlet?.name || "Pusat"} · ${x.status}`,
              "Manufacture",
              isOutletUser
                ? `/outlet/manufacture`
                : `/manufacture`,
              x.productionDate,
            ),
          ),
        ),
    );

    // =====================================================
    // 12. PAYMENT
    // =====================================================

    tasks.push(
      prisma.payment
        .findMany({
          where: {
            AND: [
              {
                OR: [
                  { number: contains },
                  { referenceNumber: contains },
                  { note: contains },
                  { supplier: { name: contains } },
                ],
              },
              ...(isOutletUser
                ? [
                    {
                      outletPurchase: {
                        is: { outletId },
                      },
                    },
                  ]
                : []),
            ],
          },
          select: {
            id: true,
            number: true,
            paymentDate: true,
            status: true,
            supplier: {
              select: { name: true },
            },
            outletPurchase: {
              select: { outletId: true },
            },
          },
          take: 8,
          orderBy: {
            paymentDate: "desc",
          },
        })
        .then((rows) =>
          rows
            .filter(
              (x) =>
                !isOutletUser ||
                x.outletPurchase?.outletId === outletId,
            )
            .map((x) =>
              result(
                x.id,
                x.number,
                `Pembayaran · ${x.supplier.name} · ${x.status}`,
                "Pembayaran",
                isOutletUser
                  ? `/outlet/purchase`
                  : `/payment`,
                x.paymentDate,
              ),
            ),
        ),
    );

    // =====================================================
    // 13. MASTER BARANG
    // =====================================================

    tasks.push(
      prisma.barang
        .findMany({
          where: {
            OR: [
              { code: contains },
              { barcode: contains },
              { name: contains },
            ],
          },
          select: {
            id: true,
            code: true,
            name: true,
            unit: true,
          },
          take: 8,
          orderBy: {
            name: "asc",
          },
        })
        .then((rows) =>
          rows.map((x) =>
            result(
              x.id,
              `${x.code} · ${x.name}`,
              `Barang · Satuan ${x.unit}`,
              "Barang",
              isOutletUser
                ? `/outlet/master-barang`
                : `/master-barang/${x.id}/edit`,
            ),
          ),
        ),
    );

    // =====================================================
    // 14. SUPPLIER DAN CUSTOMER
    // ADMIN / MANAGER
    // =====================================================

    if (!isOutletUser) {
      tasks.push(
        prisma.supplier
          .findMany({
            where: {
              OR: [
                { code: contains },
                { name: contains },
                { phone: contains },
              ],
            },
            select: {
              id: true,
              code: true,
              name: true,
              phone: true,
            },
            take: 6,
            orderBy: {
              name: "asc",
            },
          })
          .then((rows) =>
            rows.map((x) =>
              result(
                x.id,
                `${x.code} · ${x.name}`,
                `Supplier${x.phone ? ` · ${x.phone}` : ""}`,
                "Supplier",
                `/supplier/${x.id}/edit`,
              ),
            ),
          ),
      );

      tasks.push(
        prisma.customer
          .findMany({
            where: {
              OR: [
                { code: contains },
                { name: contains },
                { phone: contains },
              ],
            },
            select: {
              id: true,
              code: true,
              name: true,
              phone: true,
            },
            take: 6,
            orderBy: {
              name: "asc",
            },
          })
          .then((rows) =>
            rows.map((x) =>
              result(
                x.id,
                `${x.code} · ${x.name}`,
                `Customer${x.phone ? ` · ${x.phone}` : ""}`,
                "Customer",
                `/customer/${x.id}/edit`,
              ),
            ),
          ),
      );
    }

    // =====================================================
    // 15. GABUNGKAN HASIL
    // =====================================================

    const groups = await Promise.all(tasks);

    const data = groups
      .flat()
      .sort((a, b) => {
        const exactA =
          a.title.toLowerCase() === q.toLowerCase() ? 1 : 0;

        const exactB =
          b.title.toLowerCase() === q.toLowerCase() ? 1 : 0;

        return exactB - exactA;
      })
      .slice(0, 30);

    // =====================================================
    // 16. FINAL SECURITY FILTER
    // =====================================================

    const safeData = isOutletUser
      ? data.filter((item) => item.href.startsWith("/outlet/"))
      : data;

    return NextResponse.json(
      {
        success: true,
        data: safeData,
      },
      {
        headers: {
          "Cache-Control": "no-store, private",
        },
      },
    );
  } catch (error) {
    console.error("[GlobalSearch] Search error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Pencarian belum dapat diproses.",
      },
      { status: 500 },
    );
  }
}
