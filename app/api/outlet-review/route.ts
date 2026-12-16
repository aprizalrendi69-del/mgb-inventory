
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { GET as getCostControl } from "@/app/api/cost-control/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normalizeRole(value: unknown) {
  return String(value ?? "").toUpperCase().trim().replace(/[\s-]+/g, "_");
}

function normalizeDocumentNumber(value: unknown) {
  return String(value ?? "").trim().toUpperCase();
}

function normalizeText(value: unknown) {
  return String(value ?? "").trim().toLowerCase();
}

async function currentUser() {
  const store = await cookies();
  const cookie = store.get("erp-session") ?? store.get("session");

  if (!cookie?.value) return null;

  try {
    const data = JSON.parse(cookie.value);
    const id = Number(data?.user?.id ?? data?.id ?? data?.userId);

    if (id > 0) {
      const dbUser = await prisma.user.findUnique({
        where: { id },
        select: {
          id: true,
          role: true,
          active: true,
          outletId: true,
        },
      });

      if (dbUser?.active) return dbUser;
      return null;
    }

    return null;
  } catch {
    return null;
  }
}

function monthRange(month: string) {
  if (!/^\d{4}-\d{2}$/.test(month)) return null;

  const [y, m] = month.split("-").map(Number);

  if (m < 1 || m > 12 || y < 2000 || y > 2200) {
    return null;
  }

  // Kalender WIB disimpan sebagai UTC.
  return {
    start: new Date(Date.UTC(y, m - 1, 1) - 7 * 3600000),
    end: new Date(Date.UTC(y, m, 1) - 7 * 3600000),
    previousStart: new Date(Date.UTC(y, m - 2, 1) - 7 * 3600000),
  };
}

const n = (v: any) =>
  Number.isFinite(Number(v)) ? Number(v) : 0;

const money = (v: number) => Math.round(v);

function inRange(date: Date, start: Date, end: Date) {
  const time = new Date(date).getTime();

  return (
    Number.isFinite(time) &&
    time >= start.getTime() &&
    time < end.getTime()
  );
}

function getSourceFromTrxType(trxType: string) {
  switch (String(trxType).toUpperCase()) {
    case "OUTLET_STOCK_OUT":
      return {
        source: "BARANG_KELUAR",
        sourceLabel: "Barang Keluar",
      };

    case "POS_OUT":
      return {
        source: "POS",
        sourceLabel: "POS / BOM",
      };

    case "MANUFACTURE_CONSUME":
      return {
        source: "MANUFACTURE",
        sourceLabel: "Manufacture / Produksi",
      };

    case "OUTLET_TRANSFER_OUT":
      return {
        source: "TRANSFER",
        sourceLabel: "Transfer Antar Outlet",
      };

    case "STOCK_OPNAME_OUT":
      return {
        source: "STOCK_OPNAME",
        sourceLabel: "Stock Opname",
      };

    default:
      return null;
  }
}

function getTypeLabel(trxType: string) {
  switch (String(trxType).toUpperCase()) {
    case "OUTLET_STOCK_OUT":
      return "Barang Keluar";
    case "POS_OUT":
      return "POS / BOM";
    case "MANUFACTURE_CONSUME":
      return "Manufacture";
    case "OUTLET_TRANSFER_OUT":
      return "Transfer Outlet";
    case "STOCK_OPNAME_OUT":
      return "Stock Opname";
    case "ADJUSTMENT_OUT":
      return "Adjustment MINUS";
    default:
      return trxType;
  }
}

function getOpnameBaseCode(value: unknown) {
  return normalizeDocumentNumber(value).replace(/-EDIT$/i, "");
}

export async function GET(req: NextRequest) {
  try {
    const user = await currentUser();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Tidak login" },
        { status: 401 },
      );
    }

    const role = normalizeRole(user.role);

    const central = [
      "ADMIN",
      "MANAGER",
      "CENTRAL_ADMIN",
      "ADMIN_PUSAT",
    ].includes(role);

    const outletUser = [
      "OUTLET_ADMIN",
      "ADMIN_OUTLET",
      "STAFF_OUTLET",
    ].includes(role);

    if (!central && !outletUser) {
      return NextResponse.json(
        {
          success: false,
          message: "Akses review outlet ditolak",
        },
        { status: 403 },
      );
    }

    const month = req.nextUrl.searchParams.get("month") ?? "";
    const range = monthRange(month);

    if (!range) {
      return NextResponse.json(
        {
          success: false,
          message: "Periode tidak valid. Gunakan YYYY-MM.",
        },
        { status: 400 },
      );
    }

    const requestedOutlet = Number(
      req.nextUrl.searchParams.get("outletId") ?? 0,
    );

    const ownOutletId = Number(user.outletId ?? 0);

    if (outletUser && ownOutletId <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Akun belum terhubung ke outlet.",
        },
        { status: 400 },
      );
    }

    // =================================================
    // OUTLET ACCESS
    // =================================================

    const whereOutlet: any = { active: true };

    if (outletUser) {
      // User outlet tidak boleh mengganti outlet melalui query parameter.
      whereOutlet.id = ownOutletId;
    } else if (requestedOutlet > 0) {
      whereOutlet.id = requestedOutlet;
    }

    const outlets = await prisma.outlet.findMany({
      where: whereOutlet,
      select: {
        id: true,
        code: true,
        name: true,
        address: true,
        active: true,
      },
      orderBy: { name: "asc" },
    });

    // =================================================
    // COST CONTROL AS THE SINGLE SOURCE OF RECONCILIATION
    //
    // Outlet Review must use the exact monthly calculation from
    // /api/cost-control (opening + received - ending - waste).
    // This avoids re-valuing the monthly result from StockCard
    // expenses or Barang.purchasePrice in a different way.
    // =================================================

    let costControlByOutlet = new Map<number, any>();

    try {
      const costControlUrl = new URL(req.url);
      costControlUrl.searchParams.set("month", month);
      if (requestedOutlet > 0) {
        costControlUrl.searchParams.set("outletId", String(requestedOutlet));
      } else {
        costControlUrl.searchParams.delete("outletId");
      }

      const costControlRequest = new NextRequest(costControlUrl, {
        method: "GET",
        headers: req.headers,
      });
      const costControlResponse = await getCostControl(costControlRequest);
      if (costControlResponse.ok) {
        const costControlPayload: any = await costControlResponse.json();
        const costControlOutlets = costControlPayload?.data?.outlets;
        if (Array.isArray(costControlOutlets)) {
          costControlByOutlet = new Map(
            costControlOutlets.map((item: any) => [
              Number(item?.outlet?.id),
              item,
            ]),
          );
        }
      }
    } catch (costControlError) {
      // Keep Outlet Review available for roles that do not have
      // Cost Control access. Reconciliation is marked unavailable.
      console.error("OUTLET REVIEW COST CONTROL SYNC ERROR:", costControlError);
    }

    const reviews = await Promise.all(
      outlets.map(async (outlet) => {
        // =================================================
        // DATA UTAMA
        // =================================================

        const [
          monthlyOpnames,
          previousOpname,
          wastes,
          stockCards,
          mutations,
          manufactureOrders,
          cuttingProcesses,
          salesRecord,
        ] = await Promise.all([
          // Stock Opname closing periode.
          prisma.stockOpname.findMany({
            where: {
              outletId: outlet.id,
              type: "MONTHLY",
              status: "APPROVED",
              date: {
                gte: range.start,
                lt: range.end,
              },
            },
            include: {
              items: {
                include: {
                  barang: {
                    select: {
                      id: true,
                      name: true,
                      code: true,
                      unit: true,
                      purchasePrice: true,
                      category: true,
                    },
                  },
                },
              },
            },
            orderBy: [
              { date: "desc" },
              { id: "desc" },
            ],
          }),

          // Stock Opname terakhir sebelum periode.
          prisma.stockOpname.findFirst({
            where: {
              outletId: outlet.id,
              type: "MONTHLY",
              status: "APPROVED",
              date: {
                lt: range.start,
              },
            },
            include: {
              items: {
                include: {
                  barang: {
                    select: {
                      purchasePrice: true,
                    },
                  },
                },
              },
            },
            orderBy: [
              { date: "desc" },
              { id: "desc" },
            ],
          }),

          // Waste tetap memakai tabel transaksi Waste.
          prisma.outletStockOut.findMany({
            where: {
              outletId: outlet.id,
              type: "WASTE",
              status: "APPROVED",
              trxDate: {
                gte: range.start,
                lt: range.end,
              },
            },
            include: {
              barang: {
                select: {
                  name: true,
                  code: true,
                  unit: true,
                },
              },
            },
            orderBy: {
              trxDate: "asc",
            },
          }),

          // =================================================
          // STOCK CARD
          //
          // Mengikuti sumber resmi Laporan Barang Keluar Outlet.
          //
          // ADJUSTMENT_OUT tidak dijadikan sumber Adjustment
          // karena sumber Adjustment resmi adalah StockMutation.
          //
          // STOCK_OPNAME_OUT sengaja diambil tanpa batas trxDate.
          // Tanggal akan dicocokkan ke StockOpname.date.
          // =================================================

          prisma.stockCard.findMany({
            where: {
              warehouse: `OUTLET:${outlet.code}`,
              qtyOut: {
                gt: 0,
              },
              trxType: {
                in: [
                  "OUTLET_STOCK_OUT",
                  "POS_OUT",
                  "MANUFACTURE_CONSUME",
                  "OUTLET_TRANSFER_OUT",
                  "STOCK_OPNAME_OUT",
                ],
              },
              OR: [
                {
                  trxType: {
                    not: "STOCK_OPNAME_OUT",
                  },
                  trxDate: {
                    gte: range.start,
                    lt: range.end,
                  },
                },
                {
                  trxType: "STOCK_OPNAME_OUT",
                },
              ],
            },
            include: {
              barang: {
                select: {
                  id: true,
                  name: true,
                  code: true,
                  unit: true,
                },
              },
            },
            orderBy: [
              { trxDate: "asc" },
              { id: "asc" },
            ],
          }),

          // =================================================
          // STOCK MUTATION
          //
          // Adjustment minus dibaca dari StockMutation,
          // mengikuti Laporan Semua Barang Keluar Outlet.
          // =================================================

          prisma.stockMutation.findMany({
            where: {
              type: "ADJUSTMENT_OUT",
              qty: {
                gt: 0,
              },
              outletId: outlet.id,
              trxDate: {
                gte: range.start,
                lt: range.end,
              },
            },
            include: {
              barang: {
                select: {
                  id: true,
                  code: true,
                  barcode: true,
                  name: true,
                  unit: true,
                },
              },
              outlet: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                },
              },
            },
            orderBy: [
              { trxDate: "asc" },
              { id: "asc" },
            ],
          }),

          // Manufacture tetap menggunakan data produksi.
          prisma.manufactureOrder.findMany({
            where: {
              outletId: outlet.id,
              status: "COMPLETED",
              productionDate: {
                gte: range.start,
                lt: range.end,
              },
            },
            include: {
              recipe: {
                select: {
                  name: true,
                },
              },
              items: {
                include: {
                  barang: {
                    select: {
                      name: true,
                      unit: true,
                    },
                  },
                },
              },
            },
            orderBy: {
              productionDate: "asc",
            },
          }),

          // Cutting tetap mengikuti tanggal proses.
          prisma.cuttingProcess.findMany({
            where: {
              outletId: outlet.id,
              processDate: {
                gte: range.start,
                lt: range.end,
              },
            },
            include: {
              inputBarang: {
                select: {
                  name: true,
                  unit: true,
                },
              },
              lines: {
                include: {
                  barang: {
                    select: {
                      name: true,
                      unit: true,
                    },
                  },
                },
              },
            },
            orderBy: {
              processDate: "asc",
            },
          }),

          // Net Sales Cost Control.
          prisma.netSalesRecord.findUnique({
            where: {
              outletId_periodDate: {
                outletId: outlet.id,
                periodDate: new Date(
                  Date.UTC(
                    Number(month.slice(0, 4)),
                    Number(month.slice(5, 7)) - 1,
                    1,
                  ),
                ),
              },
            },
            select: {
              netSales: true,
              updatedAt: true,
            },
          }),
        ]);

        // =================================================
        // STOCK OPNAME DOCUMENT MAPPING
        //
        // StockCard.trxNumber dicocokkan dengan StockOpname.code.
        // Mendukung nomor dokumen dengan akhiran -EDIT.
        // =================================================

        const opnameNumbers = Array.from(
          new Set(
            stockCards
              .filter(
                (row: any) =>
                  String(row.trxType).toUpperCase() ===
                  "STOCK_OPNAME_OUT",
              )
              .map((row: any) =>
                getOpnameBaseCode(row.trxNumber),
              )
              .filter(Boolean),
          ),
        );

        const stockOpnameDocuments = opnameNumbers.length
          ? await prisma.stockOpname.findMany({
              where: {
                outletId: outlet.id,
                code: {
                  in: opnameNumbers,
                },
              },
              select: {
                id: true,
                code: true,
                date: true,
              },
            })
          : [];

        const opnameDateByCode = new Map(
          stockOpnameDocuments.map((row: any) => [
            normalizeDocumentNumber(row.code),
            row.date,
          ]),
        );

        const opnameCodeSet = new Set(
          stockOpnameDocuments.map((row: any) =>
            normalizeDocumentNumber(row.code),
          ),
        );

        // =================================================
        // STOCK OPNAME SUMMARY
        // =================================================

        const closing = monthlyOpnames[0] ?? null;
        const openingItems = previousOpname?.items ?? [];
        const closingItems = closing?.items ?? [];

        // Selisih Review Outlet harus identik dengan hasil Stock Opname:
        // hitung dari snapshot systemQty dan hasil hitung physicalQty.
        // Jangan bergantung pada kolom difference yang mungkin tidak sinkron.
        const getOpnameDifference = (item: any) =>
          n(item?.physicalQty) - n(item?.systemQty);

        const varianceItems = closingItems
          .map((item: any) => ({
            ...item,
            calculatedDifference: getOpnameDifference(item),
          }))
          .filter(
            (item: any) =>
              Math.abs(item.calculatedDifference) > 0.0000001,
          );

        const varianceQty = varianceItems.reduce(
          (sum: number, item: any) =>
            sum + Math.abs(n(item.calculatedDifference)),
          0,
        );

        const varianceValue = varianceItems.reduce(
          (sum: number, item: any) =>
            sum +
            Math.abs(n(item.calculatedDifference)) *
              n(item.barang?.purchasePrice),
          0,
        );

        // =================================================
        // WASTE SUMMARY
        // =================================================

        const wasteQty = wastes.reduce(
          (sum: number, item: any) =>
            sum + n(item.wasteQty),
          0,
        );

        const wasteCost = wastes.reduce(
          (sum: number, item: any) =>
            sum + n(item.totalCost),
          0,
        );

        const wasteNumbers = new Set(
          wastes.map((item: any) =>
            normalizeDocumentNumber(item.number),
          ),
        );

        // =================================================
        // TRANSFER VALIDATION
        //
        // Mengikuti laporan Barang Keluar Outlet:
        // transfer yang sudah dibatalkan tidak dihitung.
        // =================================================

        const transferCards = stockCards.filter(
          (card: any) =>
            card.trxType === "OUTLET_TRANSFER_OUT",
        );

        const transferReferenceIds = Array.from(
          new Set(
            transferCards
              .map((card: any) => card.referenceId)
              .filter(
                (id: any) =>
                  id !== null && id !== undefined,
              ),
          ),
        );

        const [transferReversals, existingTransfers] =
          await Promise.all([
            transferReferenceIds.length
              ? prisma.stockCard.findMany({
                  where: {
                    trxType: "OUTLET_TRANSFER_IN",
                    qtyIn: {
                      gt: 0,
                    },
                    referenceId: {
                      in: transferReferenceIds,
                    },
                  },
                  select: {
                    referenceId: true,
                    warehouse: true,
                  },
                })
              : Promise.resolve([]),

            transferReferenceIds.length
              ? prisma.outletTransfer.findMany({
                  where: {
                    id: {
                      in: transferReferenceIds,
                    },
                  },
                  select: {
                    id: true,
                    status: true,
                  },
                })
              : Promise.resolve([]),
          ]);

        const reversedTransferKeys = new Set(
          transferReversals.map(
            (item: any) =>
              `${item.referenceId}:${String(
                item.warehouse ?? "",
              ).toUpperCase()}`,
          ),
        );

        const transferStatusById = new Map(
          existingTransfers.map((transfer: any) => [
            transfer.id,
            String(transfer.status).toUpperCase(),
          ]),
        );

        // =================================================
        // BUILD STOCK CARD EXPENSES
        // =================================================

        const expenseItems: any[] = [];

        for (const card of stockCards as any[]) {
          const type = String(
            card.trxType ?? "",
          ).toUpperCase();

          const sourceInfo = getSourceFromTrxType(type);

          if (!sourceInfo) continue;

          // Validasi outlet berdasarkan warehouse.
          const warehouse = String(
            card.warehouse ?? "",
          ).toUpperCase();

          if (
            warehouse !==
            `OUTLET:${outlet.code}`.toUpperCase()
          ) {
            continue;
          }

          // Transfer dibatalkan tidak boleh dihitung.
          if (type === "OUTLET_TRANSFER_OUT") {
            const reversalKey =
              `${card.referenceId}:${warehouse}`;

            if (
              reversedTransferKeys.has(reversalKey)
            ) {
              continue;
            }

            if (card.referenceId !== null) {
              const transferStatus =
                transferStatusById.get(
                  card.referenceId,
                );

              if (
                transferStatus &&
                ![
                  "SENT",
                  "PARTIAL",
                  "RECEIVED",
                ].includes(transferStatus)
              ) {
                continue;
              }
            }
          }

          // Tanggal transaksi biasa mengikuti StockCard.trxDate.
          let effectiveDate = card.trxDate;

          // Stock Opname selalu mengikuti tanggal dokumen.
          if (type === "STOCK_OPNAME_OUT") {
            const documentCode =
              getOpnameBaseCode(card.trxNumber);

            const documentDate =
              opnameDateByCode.get(documentCode);

            if (documentDate) {
              effectiveDate = documentDate;
            }

            if (
              !inRange(
                new Date(effectiveDate),
                range.start,
                range.end,
              )
            ) {
              continue;
            }
          }

          // Waste sudah memiliki sumber tabel tersendiri.
          const documentNumber =
            normalizeDocumentNumber(card.trxNumber);

          const isWaste =
            wasteNumbers.has(documentNumber) ||
            type.includes("WASTE");

          const qtyOut = Math.abs(n(card.qtyOut));

          if (qtyOut <= 0) continue;

          const unitCost = Math.abs(
            n(card.unitPrice),
          );

          const storedTotal = n(card.totalValue);

          const totalCost =
            Math.abs(storedTotal) ||
            qtyOut * unitCost;

          expenseItems.push({
            number: card.trxNumber,
            date: new Date(effectiveDate),
            type,
            source: sourceInfo.source,
            name:
              card.barang?.name ??
              "Barang tidak ditemukan",
            code: card.barang?.code ?? null,
            barangId:
              card.barangId ??
              card.barang?.id ??
              null,
            qty: qtyOut,
            unit: card.barang?.unit ?? "",
            unitCost,
            cost: money(totalCost),
            isWaste,
            referenceId: card.referenceId ?? null,
          });
        }

        // =================================================
        // BUILD STOCK MUTATION ADJUSTMENT
        //
        // Adjustment Minus mengikuti StockMutation,
        // bukan mengambil ADJUSTMENT_OUT dari StockCard.
        //
        // Koreksi Stock Opname tidak boleh dihitung ulang.
        // =================================================

        for (const mutation of mutations as any[]) {
          if (!mutation.outlet) continue;

          if (mutation.outlet.id !== outlet.id) {
            continue;
          }

          const mutationReference =
            normalizeDocumentNumber(
              mutation.reference,
            );

          const baseReference =
            getOpnameBaseCode(mutationReference);

          const isStockOpnameMutation =
            opnameCodeSet.has(baseReference) ||
            /stock\s*opname/i.test(
              String(mutation.description ?? ""),
            );

          if (isStockOpnameMutation) {
            continue;
          }

          const qtyOut = Math.abs(
            n(mutation.qty),
          );

          if (qtyOut <= 0) continue;

          // Mengikuti metode biaya laporan Barang Keluar Outlet.
          const outletStock =
            await prisma.outletStock.findUnique({
              where: {
                outletId_barangId: {
                  outletId: outlet.id,
                  barangId: mutation.barang.id,
                },
              },
              select: {
                averageCost: true,
              },
            });

          const unitCost = n(
            outletStock?.averageCost,
          );

          const totalCost = qtyOut * unitCost;

          expenseItems.push({
            number:
              mutation.reference ||
              `ADJ-${mutation.id}`,
            date: new Date(mutation.trxDate),
            type: "ADJUSTMENT_OUT",
            source: "ADJUSTMENT",
            name:
              mutation.barang?.name ??
              "Barang tidak ditemukan",
            code: mutation.barang?.code ?? null,
            barangId: mutation.barang?.id ?? null,
            qty: qtyOut,
            unit: mutation.barang?.unit ?? "",
            unitCost,
            cost: money(totalCost),
            isWaste: false,
            referenceId: mutation.id,
          });
        }

        // =================================================
        // FINAL EXPENSE FILTER
        // =================================================

        expenseItems.sort(
          (a: any, b: any) =>
            new Date(a.date).getTime() -
            new Date(b.date).getTime(),
        );

        // Waste dipisahkan dari Pemakaian.
        // Namun Waste tetap masuk total pengeluaran.
        const usageItems = expenseItems.filter(
          (item: any) => !item.isWaste,
        );

        const expenseQty = expenseItems.reduce(
          (sum: number, item: any) =>
            sum + n(item.qty),
          0,
        );

        const expenseCost = expenseItems.reduce(
          (sum: number, item: any) =>
            sum + n(item.cost),
          0,
        );

        const usageQty = usageItems.reduce(
          (sum: number, item: any) =>
            sum + n(item.qty),
          0,
        );

        const usageCost = usageItems.reduce(
          (sum: number, item: any) =>
            sum + n(item.cost),
          0,
        );

        const usageByType = Object.entries(
          usageItems.reduce(
            (acc: any, item: any) => {
              const key =
                item.type || "BARANG_KELUAR";

              if (!acc[key]) {
                acc[key] = {
                  count: 0,
                  qty: 0,
                  cost: 0,
                };
              }

              acc[key].count += 1;
              acc[key].qty += n(item.qty);
              acc[key].cost += n(item.cost);

              return acc;
            },
            {},
          ),
        ).map(([type, value]: [string, any]) => ({
          type,
          count: value.count,
          qty: value.qty,
          cost: money(n(value.cost)),
        }));

        // =================================================
        // MANUFACTURE SUMMARY
        // =================================================

        const manufactureQty =
          manufactureOrders.reduce(
            (sum: number, order: any) =>
              sum + n(order.producedQty),
            0,
          );

        const manufactureInputQty =
          manufactureOrders.reduce(
            (sum: number, order: any) =>
              sum +
              (order.items ?? []).reduce(
                (s: number, item: any) =>
                  s + n(item.actualQty),
                0,
              ),
            0,
          );

        // =================================================
        // CUTTING SUMMARY
        //
        // Cutting merupakan informasi proses produksi.
        // Tidak ditambahkan lagi ke expenseItems karena
        // pemakaian stok sudah dibaca dari StockCard.
        // =================================================

        const cuttingInputQty =
          cuttingProcesses.reduce(
            (sum: number, row: any) =>
              sum + n(row.inputQty),
            0,
          );

        const cuttingOutputQty =
          cuttingProcesses.reduce(
            (sum: number, row: any) =>
              sum + n(row.saleableQty),
            0,
          );

        const cuttingWasteQty =
          cuttingProcesses.reduce(
            (sum: number, row: any) =>
              sum +
              n(row.shrinkageQty) +
              n(row.trimmingQty) +
              n(row.byproductQty),
            0,
          );

        // =================================================
        // FINANCIAL
        // =================================================

        const netSales = salesRecord
          ? n(salesRecord.netSales)
          : null;

        const costControlOutlet = costControlByOutlet.get(outlet.id) ?? null;
        const costControlMonthly = costControlOutlet?.monthly ?? null;

        // These values come from the same Cost Control API calculation,
        // including its receipt/transfer/delivery price priority and
        // its monthly approved-opname snapshot.
        const costControlOpening = costControlMonthly
          ? n(costControlMonthly.opening)
          : null;
        const costControlReceived = costControlMonthly
          ? n(costControlMonthly.received)
          : null;
        const costControlEnding = costControlMonthly
          ? n(costControlMonthly.ending)
          : null;
        const costControlWaste = costControlMonthly
          ? n(costControlMonthly.waste)
          : null;
        const costControlCost = costControlMonthly
          ? n(costControlMonthly.cost)
          : expenseCost;

        const inventoryDifference =
          costControlMonthly
            ? money(
                costControlOpening +
                costControlReceived -
                costControlEnding,
              )
            : null;
        const expectedUsageAndWaste =
          costControlMonthly
            ? money(costControlWaste + costControlCost)
            : null;
        const reconciliationDifference =
          inventoryDifference !== null && expectedUsageAndWaste !== null
            ? money(inventoryDifference - expectedUsageAndWaste)
            : null;

        // Cost of Sales turunan dari pergerakan stok Stock Opname:
        // Opening + Barang Masuk - Ending Fisik - Waste.
        const stockOpnameBasedCostOfSales =
          inventoryDifference !== null && costControlWaste !== null
            ? money(inventoryDifference - costControlWaste)
            : null;

        const stockOpnameVsCostOfSalesDifference =
          stockOpnameBasedCostOfSales !== null && costControlCost !== null
            ? money(stockOpnameBasedCostOfSales - costControlCost)
            : null;

        const foodCost =
          netSales !== null && netSales > 0
            ? (costControlCost / netSales) * 100
            : null;

        // =================================================
        // FINDINGS
        // =================================================

        const findings: {
          level: string;
          title: string;
          detail: string;
        }[] = [];

        if (!closing) {
          findings.push({
            level: "HIGH",
            title:
              "Stock opname bulanan belum disetujui",
            detail:
              "Tidak ditemukan Stock Opname MONTHLY berstatus APPROVED pada periode ini. Evaluasi nilai persediaan akhir belum dapat dipastikan.",
          });
        }

        if (
          closing &&
          varianceItems.length > 0
        ) {
          findings.push({
            level: "HIGH",
            title: "Terdapat selisih stock opname",
            detail:
              `${varianceItems.length} item memiliki selisih fisik terhadap sistem, total selisih absolut ${varianceQty.toLocaleString("id-ID")} unit dengan estimasi nilai ${money(varianceValue).toLocaleString("id-ID")}.`,
          });
        }

        if (wastes.length > 0) {
          findings.push({
            level: "MEDIUM",
            title: "Terdapat transaksi waste",
            detail:
              `${wastes.length} transaksi waste disetujui dengan kuantitas ${wasteQty.toLocaleString("id-ID")} dan nilai ${money(costControlWaste ?? wasteCost).toLocaleString("id-ID")}. Periksa penyebab dan item dominan.`,
          });
        }

        if (usageItems.length > 0) {
          findings.push({
            level: "INFO",
            title:
              "Terdapat transaksi barang keluar/pemakaian",
            detail:
              `${usageItems.length} baris transaksi barang keluar tercatat dengan kuantitas ${usageQty.toLocaleString("id-ID")} dan nilai ${money(usageCost).toLocaleString("id-ID")}.`,
          });
        }

        if (netSales === null) {
          findings.push({
            level: "MEDIUM",
            title: "Net Sales belum tersimpan",
            detail:
              "Food Cost terhadap Net Sales tidak dapat dinilai sampai Net Sales periode ini disimpan pada Cost Control.",
          });
        }

        if (
          manufactureOrders.length === 0 &&
          cuttingProcesses.length === 0
        ) {
          findings.push({
            level: "INFO",
            title: "Tidak ada catatan produksi",
            detail:
              "Tidak ditemukan Manufacture Order selesai maupun proses Cutting pada periode ini. Jika outlet tidak melakukan produksi, kondisi ini bersifat informatif.",
          });
        }

        if (findings.length === 0) {
          findings.push({
            level: "GOOD",
            title:
              "Tidak ada temuan utama dari indikator yang tersedia",
            detail:
              "Data yang diperiksa tidak menunjukkan selisih opname atau waste yang tercatat. Tetap lakukan verifikasi dokumen dan transaksi pendukung.",
          });
        }

        const high = findings.filter(
          (x) => x.level === "HIGH",
        ).length;

        const medium = findings.filter(
          (x) => x.level === "MEDIUM",
        ).length;

        const status =
          high > 0
            ? "PERLU TINDAKAN"
            : medium > 0
              ? "PERLU PERHATIAN"
              : "TERKENDALI";

        // =================================================
        // RESPONSE
        // =================================================

        return {
          outlet,
          period: month,
          status,
          findings,

          stockOpname: {
            openingCode:
              previousOpname?.code ?? null,
            openingDate:
              previousOpname?.date ?? null,
            openingItemCount:
              openingItems.length,

            closingCode:
              closing?.code ?? null,
            closingDate:
              closing?.date ?? null,
            closingStatus:
              closing?.status ?? null,
            closingItemCount:
              closingItems.length,

            varianceItemCount:
              varianceItems.length,
            varianceQty,
            varianceValue:
              money(varianceValue),

            // Kirim SEMUA item selisih. Jangan dibatasi 20 item,
            // karena varianceItemCount menghitung seluruh item yang berbeda.
            varianceItems: varianceItems.map(
              (item: any) => ({
                name: item.barang?.name,
                code: item.barang?.code,
                unit: item.barang?.unit,
                systemQty: n(item.systemQty),
                physicalQty: n(item.physicalQty),
                difference: n(item.calculatedDifference),
              }),
            ),

            opnameCount:
              monthlyOpnames.length,
          },

          waste: {
            count: wastes.length,
            qty: wasteQty,
            // Total mengikuti valuasi Waste dari Cost Control.
            // legacyCost disimpan untuk audit perbedaan nilai sumber lama.
            cost: money(costControlWaste ?? wasteCost),
            legacyCost: money(wasteCost),

            items: wastes.map((x: any) => ({
              number: x.number,
              date: x.trxDate,
              name: x.barang?.name,
              qty: n(x.wasteQty),
              cost: money(n(x.totalCost)),
              note: x.note,
            })),
          },

          expense: {
            count: expenseItems.length,
            qty: expenseQty,
            cost: money(expenseCost),
            items: expenseItems.map(
              (item: any) => ({
                ...item,
                date: item.date,
              }),
            ),

            byType: Object.entries(
              expenseItems.reduce(
                (acc: any, item: any) => {
                  const key =
                    item.type || "BARANG_KELUAR";

                  if (!acc[key]) {
                    acc[key] = {
                      count: 0,
                      qty: 0,
                      cost: 0,
                    };
                  }

                  acc[key].count += 1;
                  acc[key].qty += n(item.qty);
                  acc[key].cost += n(item.cost);

                  return acc;
                },
                {},
              ),
            ).map(
              ([type, value]: [string, any]) => ({
                type,
                count: value.count,
                qty: value.qty,
                cost: money(n(value.cost)),
              }),
            ),
          },

          usage: {
            count: usageItems.length,
            qty: usageQty,
            cost: money(usageCost),
            byType: usageByType,
            items: usageItems.map(
              (item: any) => ({
                ...item,
                date: item.date,
              }),
            ),
          },

          production: {
            manufactureCount:
              manufactureOrders.length,
            manufactureQty,
            manufactureInputQty,

            manufactureOrders:
              manufactureOrders.map((x: any) => ({
                number: x.number,
                date: x.productionDate,
                recipe: x.recipe?.name,
                plannedQty: n(x.plannedQty),
                producedQty: n(x.producedQty),

                items: x.items.map(
                  (i: any) => ({
                    name: i.barang?.name,
                    plannedQty: n(i.plannedQty),
                    actualQty: n(i.actualQty),
                  }),
                ),
              })),

            cuttingCount:
              cuttingProcesses.length,
            cuttingInputQty,
            cuttingOutputQty,
            cuttingWasteQty,

            cuttingProcesses:
              cuttingProcesses.map(
                (x: any) => ({
                  number: x.number,
                  date: x.processDate,
                  input: x.inputBarang?.name,
                  inputQty: n(x.inputQty),
                  saleableQty: n(x.saleableQty),
                  shrinkageQty: n(x.shrinkageQty),
                  trimmingQty: n(x.trimmingQty),
                  byproductQty: n(x.byproductQty),
                }),
              ),
          },

          costControl: {
            available: Boolean(costControlMonthly),
            opening: costControlOpening,
            received: costControlReceived,
            ending: costControlEnding,
            waste: costControlWaste,
            costOfSales: costControlMonthly
              ? money(costControlCost)
              : null,
            inventoryDifference,
            wastePlusCostOfSales: expectedUsageAndWaste,
            stockOpnameBasedCostOfSales,
            stockOpnameVsCostOfSalesDifference,
            reconciliationDifference,
            reconciled:
              reconciliationDifference !== null
                ? Math.abs(reconciliationDifference) <= 1
                : null,
            rows: Array.isArray(costControlMonthly?.rows)
              ? costControlMonthly.rows
              : [],
          },

          financial: {
            netSales,
            netSalesSavedAt:
              salesRecord?.updatedAt ?? null,
            recordedUsageAndWasteCost:
              money(expectedUsageAndWaste ?? costControlCost),
            foodCost,
          },
        };
      }),
    );

    return NextResponse.json({
      success: true,
      data: {
        month,
        outlets: reviews,
      },
    });
  } catch (error) {
    console.error(
      "OUTLET REVIEW ERROR",
      error,
    );

    return NextResponse.json(
      {
        success: false,
        message: "Gagal menyusun review outlet",
        error:
          error instanceof Error
            ? error.message
            : String(error),
      },
      { status: 500 },
    );
  }
}
