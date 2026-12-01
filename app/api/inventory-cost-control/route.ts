
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

type Location = {
  id: string;
  name: string;
  outletId: number | null;
  warehouse: string;
};

type Movement = {
  id: number;
  date: string;
  number: string;
  type: string;
  category: string;
  direction: "IN" | "OUT";
  qty: number;
  unitPrice: number;
  totalValue: number;
  note: string;
  barangId: number;
  barangName: string;
  unit: string;
  locationId: string;
  locationName: string;
  isTransfer: boolean;
};

type Running = {
  barangId: number;
  locationId: string;
  opening: number;
  openingCost: number;
  qty: number;
  wac: number;
  incoming: number;
  outgoing: number;
  incomingValue: number;
  outgoingCost: number;
  operationalOut: number;
  operationalCost: number;
  wasteQty: number;
  wasteCost: number;
  transferIn: number;
  transferOut: number;
  adjustmentIn: number;
  adjustmentOut: number;
  opnameQty: number | null;
  opnameCode: string | null;
  movements: Movement[];
  baseline: "PHYSICAL" | "LEDGER" | "NONE";
};

const round = (n: number) =>
  Math.round((Number(n) + Number.EPSILON) * 10000) / 10000;

const upper = (v: unknown) =>
  String(v ?? "").toUpperCase().trim();

function categoryFor(
  type: string,
  direction: "IN" | "OUT",
  note = ""
) {
  const t = upper(type);
  const n = upper(note);

  if (t === "POS_VOID" || t.includes("VOID")) return "POS_VOID";

  if (n.includes("WASTE") || t.includes("WASTE")) return "WASTE";

  if (t.includes("OUTLET_STOCK_OUT")) {
    return n.includes("WASTE") ? "WASTE" : "USAGE";
  }

  if (t.includes("OPNAME")) return "STOCK_OPNAME";

  if (t.includes("TRANSFER") || t.includes("MUTATION")) {
    return direction === "IN" ? "TRANSFER_IN" : "TRANSFER_OUT";
  }

  if (
    t.includes("MANUFACTURE") ||
    t.includes("PRODUCTION") ||
    t.includes("CUTTING")
  ) {
    if (t.includes("OUTPUT") || t.includes("BYPRODUCT")) {
      return "MANUFACTURE_OUTPUT";
    }

    return "MANUFACTURE_USAGE";
  }

  if (t.includes("POS") || t.includes("SALE")) return "POS";

  if (t.includes("ADJUST")) {
    return direction === "IN" ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT";
  }

  if (
    t.includes("RECEIVE") ||
    t.includes("RECEIPT") ||
    t.includes("PURCHASE") ||
    t.includes("GOODS_RECEIPT")
  ) {
    return "PURCHASE";
  }

  if (t.includes("DELIVERY") || t === "OUT") {
    return direction === "IN" ? "OTHER_IN" : "DELIVERY_OUT";
  }

  if (direction === "IN") return "OTHER_IN";

  return "OTHER_OUT";
}

function isTransferCategory(category: string) {
  return (
    category === "TRANSFER_IN" ||
    category === "TRANSFER_OUT"
  );
}

function isOpnameType(type: string) {
  return upper(type).includes("OPNAME");
}

async function getUser() {
  const jar = await cookies();

  const cookie =
    jar.get("erp-session") ??
    jar.get("session");

  if (!cookie) return null;

  try {
    const raw = JSON.parse(cookie.value);

    const id = Number(
      raw?.user?.id ??
      raw?.id ??
      raw?.userId ??
      0
    );

    if (!id) return null;

    return await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        role: true,
        outletId: true,
        active: true,
      },
    });
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  try {
    // =====================================================
    // 1. AUTHENTICATION
    // =====================================================

    const user = await getUser();

    if (!user || !user.active) {
      return NextResponse.json(
        {
          success: false,
          message: "Sesi tidak valid. Silakan login kembali.",
        },
        { status: 401 }
      );
    }

    const role = upper(user.role);

    const isOutletAdmin =
      role === "OUTLET_ADMIN" ||
      role === "ADMIN_OUTLET";

    const allowedRoles = [
      "ADMIN",
      "ADMIN_PUSAT",
      "MANAGER",
      "PURCHASING",
      "GUDANG",
      "OUTLET_ADMIN",
      "ADMIN_OUTLET",
    ];

    if (!allowedRoles.includes(role)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Anda tidak memiliki akses ke Inventory & Cost Control.",
        },
        { status: 403 }
      );
    }

    if (isOutletAdmin && !user.outletId) {
      return NextResponse.json(
        {
          success: false,
          message: "Akun outlet belum terhubung ke outlet.",
        },
        { status: 403 }
      );
    }

    // =====================================================
    // 2. REQUEST MODE
    // =====================================================

    const params = req.nextUrl.searchParams;

    const mode = params.get("mode");

    if (mode !== "locations" && mode !== "report") {
      return NextResponse.json(
        {
          success: false,
          message:
            "Mode tidak valid. Gunakan mode=locations atau mode=report.",
        },
        { status: 400 }
      );
    }

    // =====================================================
    // 3. LOCATIONS MODE
    //
    // GET /api/inventory-cost-control?mode=locations
    //
    // Hanya mengambil daftar lokasi.
    // Tidak menjalankan kalkulasi laporan.
    // =====================================================

    if (mode === "locations") {
      const outlets = await prisma.outlet.findMany({
        where: {
          active: true,
          ...(isOutletAdmin
            ? { id: user.outletId! }
            : {}),
        },
        select: {
          id: true,
          code: true,
          name: true,
        },
        orderBy: {
          name: "asc",
        },
      });

      const locations: Location[] = [
        ...(
          isOutletAdmin
            ? []
            : [
                {
                  id: "MAIN",
                  name: "Gudang Pusat",
                  outletId: null,
                  warehouse: "MAIN",
                },
              ]
        ),

        ...outlets.map((outlet) => ({
          id: String(outlet.id),
          name: outlet.name,
          outletId: outlet.id,
          warehouse: `OUTLET:${outlet.code}`,
        })),
      ];

      return NextResponse.json({
        success: true,
        data: {
          locations: locations.map(
            ({ id, name, outletId }) => ({
              id,
              name,
              outletId,
            })
          ),
        },
      });
    }

    // =====================================================
    // 4. REPORT MODE
    //
    // GET /api/inventory-cost-control
    //   ?mode=report
    //   &month=YYYY-MM
    //   &outletId=MAIN / ID OUTLET
    //
    // Hanya menghitung satu lokasi.
    // =====================================================

    const month = params.get("month");

    const selectedOutlet = params.get("outletId");

    if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return NextResponse.json(
        {
          success: false,
          message: "Format periode harus YYYY-MM.",
        },
        { status: 400 }
      );
    }

    if (!selectedOutlet) {
      return NextResponse.json(
        {
          success: false,
          message: "outletId wajib diisi untuk mode report.",
        },
        { status: 400 }
      );
    }

    // =====================================================
    // 5. PERIOD
    // =====================================================

    const [year, monthNumber] = month.split("-").map(Number);

    // Asia/Jakarta UTC+7.
    const start = new Date(
      `${month}-01T00:00:00+07:00`
    );

    const nextMonthStart = new Date(
      Date.UTC(year, monthNumber, 1) -
      7 * 60 * 60 * 1000
    );

    const end = new Date(
      nextMonthStart.getTime() - 1
    );

    // =====================================================
    // 6. VALIDATE AND LOAD SELECTED LOCATION
    // =====================================================

    const outlets = await prisma.outlet.findMany({
      where: {
        active: true,
        ...(isOutletAdmin
          ? { id: user.outletId! }
          : {}),
      },
      select: {
        id: true,
        code: true,
        name: true,
      },
      orderBy: {
        name: "asc",
      },
    });

    let locations: Location[] = [];

    if (selectedOutlet === "MAIN") {
      if (isOutletAdmin) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Anda hanya dapat mengakses outlet sendiri.",
          },
          { status: 403 }
        );
      }

      locations = [
        {
          id: "MAIN",
          name: "Gudang Pusat",
          outletId: null,
          warehouse: "MAIN",
        },
      ];
    } else {
      const outlet = outlets.find(
        (item) => String(item.id) === selectedOutlet
      );

      if (!outlet) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Outlet tidak ditemukan atau tidak aktif.",
          },
          { status: 404 }
        );
      }

      if (
        isOutletAdmin &&
        outlet.id !== user.outletId
      ) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Anda hanya dapat mengakses outlet sendiri.",
          },
          { status: 403 }
        );
      }

      locations = [
        {
          id: String(outlet.id),
          name: outlet.name,
          outletId: outlet.id,
          warehouse: `OUTLET:${outlet.code}`,
        },
      ];
    }

    const location = locations[0];

    const locationByWarehouse = new Map(
      locations.map((loc) => [
        upper(loc.warehouse),
        loc,
      ])
    );

    // =====================================================
    // 7. STOCK CARD
    //
    // StockCard menjadi sumber utama ledger.
    // StockMutation tidak dijumlahkan ulang.
    // =====================================================

    const cards = await prisma.stockCard.findMany({
      where: {
        trxDate: {
          lte: end,
        },
        OR: [
          {
            warehouse: {
              in: locations.map((loc) => loc.warehouse),
            },
          },
          ...(
            locations.some((loc) => loc.id === "MAIN")
              ? [{ warehouse: null }]
              : []
          ),
        ],
      },

      include: {
        barang: {
          select: {
            id: true,
            code: true,
            name: true,
            unit: true,
            baseUnit: true,
            conversionRate: true,
            category: true,
          },
        },
      },

      orderBy: [
        { trxDate: "asc" },
        { id: "asc" },
      ],
    });

    // =====================================================
    // 8. MUTATION FALLBACK
    //
    // Hanya untuk transaksi outlet yang belum memiliki
    // StockCard dengan referensi dan barang yang sama.
    // =====================================================

    const outletIds = locations
      .filter((loc) => loc.outletId != null)
      .map((loc) => loc.outletId!);

    const mutations = outletIds.length
      ? await prisma.stockMutation.findMany({
          where: {
            outletId: {
              in: outletIds,
            },
            trxDate: {
              lte: end,
            },
          },
          orderBy: [
            { trxDate: "asc" },
            { id: "asc" },
          ],
        })
      : [];

    const [
      outletReceipts,
      outletAdjustments,
    ] = await Promise.all([
      outletIds.length
        ? prisma.outletReceipt.findMany({
            where: {
              outletId: {
                in: outletIds,
              },
              receiptDate: {
                lte: end,
              },
            },
            include: {
              items: {
                select: {
                  barangId: true,
                  price: true,
                },
              },
            },
          })
        : Promise.resolve([]),

      outletIds.length
        ? prisma.outletAdjustment.findMany({
            where: {
              outletId: {
                in: outletIds,
              },
              adjustmentDate: {
                lte: end,
              },
            },
            include: {
              items: {
                select: {
                  barangId: true,
                  price: true,
                },
              },
            },
          })
        : Promise.resolve([]),
    ]);

    const fallbackPriceByReference =
      new Map<string, number>();

    for (const receipt of outletReceipts) {
      for (const item of receipt.items) {
        fallbackPriceByReference.set(
          `${receipt.number}:${item.barangId}`,
          Number(item.price || 0)
        );
      }
    }

    for (const adjustment of outletAdjustments) {
      for (const item of adjustment.items) {
        fallbackPriceByReference.set(
          `${adjustment.number}:${item.barangId}`,
          Number(item.price || 0)
        );
      }
    }

    const mutationFallback = mutations.filter(
      (mutation) => {
        const loc = locations.find(
          (item) => item.outletId === mutation.outletId
        );

        if (!loc) return false;

        return !cards.some(
          (card) =>
            upper(card.warehouse || "MAIN") ===
              upper(loc.warehouse) &&
            card.barangId === mutation.barangId &&
            String(card.trxNumber || "") ===
              String(mutation.reference || "")
        );
      }
    );

    // =====================================================
    // 9. STOCK OPNAME
    // =====================================================

    const opnameSessions =
      await prisma.stockOpname.findMany({
        where: {
          status: {
            in: [
              "FINISHED",
              "APPROVED",
              "CLOSED",
            ],
          },

          date: {
            lte: end,
          },

          ...(isOutletAdmin
            ? { outletId: user.outletId! }
            : {}),

          ...(location.outletId === null
            ? { outletId: null }
            : { outletId: location.outletId }),
        },

        include: {
          items: {
            include: {
              barang: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  unit: true,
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
      });

    const latestOpnameByLocation = new Map<
      string,
      (typeof opnameSessions)[number]
    >();

    for (const session of opnameSessions) {
      const locId =
        session.outletId == null
          ? "MAIN"
          : String(session.outletId);

      if (!latestOpnameByLocation.has(locId)) {
        latestOpnameByLocation.set(locId, session);
      }
    }

    // =====================================================
    // 10. BARANG MASTER
    // =====================================================

    const allBarang = await prisma.barang.findMany({
      where: {
        active: true,
      },

      select: {
        id: true,
        code: true,
        name: true,
        unit: true,
        baseUnit: true,
        conversionRate: true,
        category: true,
        source: true,
      },

      orderBy: {
        name: "asc",
      },
    });

    const barangById = new Map(
      allBarang.map((barang) => [
        barang.id,
        barang,
      ])
    );

    const running = new Map<string, Running>();

    const keyOf = (
      locationId: string,
      barangId: number
    ) => `${locationId}:${barangId}`;

    // =====================================================
    // 11. OPENING BALANCE
    //
    // Prioritas:
    // 1. Stock Opname fisik terakhir sebelum periode.
    // 2. Saldo StockCard terakhir sebelum periode.
    // 3. Nol jika belum memiliki histori.
    // =====================================================

    for (const loc of locations) {
      const prior = opnameSessions.find(
        (session) =>
          (session.outletId == null
            ? "MAIN"
            : String(session.outletId)) === loc.id &&
          session.date < start
      );

      const priorItems = new Map(
        (prior?.items ?? []).map((item) => [
          item.barangId,
          item,
        ])
      );

      const previousCards = cards.filter(
        (card) =>
          upper(card.warehouse || "MAIN") ===
            upper(loc.warehouse) &&
          card.trxDate < start
      );

      const lastCardByBarang = new Map<
        number,
        {
          date: Date;
          balance: number;
          unitPrice: number;
        }
      >();

      for (const card of previousCards) {
        const existing = lastCardByBarang.get(
          card.barangId
        );

        lastCardByBarang.set(card.barangId, {
          date: card.trxDate,

          balance: Number(card.balance || 0),

          unitPrice: isOpnameType(card.trxType)
            ? Number(
                existing?.unitPrice ||
                card.unitPrice ||
                0
              )
            : Number(
                card.unitPrice ||
                existing?.unitPrice ||
                0
              ),
        });
      }

      for (const mutation of mutationFallback) {
        if (mutation.outletId !== loc.outletId) {
          continue;
        }

        if (mutation.trxDate >= start) continue;

        const existing = lastCardByBarang.get(
          mutation.barangId
        );

        if (
          !existing ||
          mutation.trxDate > existing.date
        ) {
          lastCardByBarang.set(
            mutation.barangId,
            {
              date: mutation.trxDate,

              balance: Number(
                mutation.stockAfter || 0
              ),

              unitPrice: Number(
                fallbackPriceByReference.get(
                  `${mutation.reference || ""}:${mutation.barangId}`
                ) ||
                existing?.unitPrice ||
                0
              ),
            }
          );
        }
      }

      for (const barang of allBarang) {
        const opnameItem = priorItems.get(
          barang.id
        );

        const lastCard = lastCardByBarang.get(
          barang.id
        );

        const baseline: Running["baseline"] =
          opnameItem
            ? "PHYSICAL"
            : lastCard
              ? "LEDGER"
              : "NONE";

        const opening = opnameItem
          ? Number(opnameItem.physicalQty || 0)
          : lastCard
            ? Number(lastCard.balance || 0)
            : 0;

        const wac = Number(
          lastCard?.unitPrice || 0
        );

        running.set(
          keyOf(loc.id, barang.id),
          {
            barangId: barang.id,
            locationId: loc.id,

            opening,
            openingCost: wac,

            qty: opening,
            wac,

            incoming: 0,
            outgoing: 0,
            incomingValue: 0,
            outgoingCost: 0,

            operationalOut: 0,
            operationalCost: 0,

            wasteQty: 0,
            wasteCost: 0,

            transferIn: 0,
            transferOut: 0,

            adjustmentIn: 0,
            adjustmentOut: 0,

            opnameQty: null,
            opnameCode: null,

            movements: [],

            baseline,
          }
        );
      }
    }

    // =====================================================
    // 12. BUILD LEDGER EVENTS
    // =====================================================

    const movements: Movement[] = [];

    const ledgerEvents: any[] = [
      ...cards.map((card) => ({
        id: card.id,
        trxDate: card.trxDate,
        warehouse: card.warehouse || "MAIN",

        barangId: card.barangId,

        type: card.trxType,
        number: card.trxNumber,

        qtyIn: Number(card.qtyIn || 0),
        qtyOut: Number(card.qtyOut || 0),

        unitPrice: Number(card.unitPrice || 0),
        totalValue: Number(card.totalValue || 0),

        balance: Number(card.balance || 0),

        note: card.note || "",
        source: "CARD",
      })),

      ...mutationFallback.map((mutation) => {
        const loc = locations.find(
          (item) =>
            item.outletId === mutation.outletId
        )!;

        const delta =
          Number(mutation.stockAfter || 0) -
          Number(mutation.stockBefore || 0);

        const direction =
          delta >= 0 ? "IN" : "OUT";

        const qty =
          Math.abs(delta) ||
          Number(mutation.qty || 0);

        const price = Number(
          fallbackPriceByReference.get(
            `${mutation.reference || ""}:${mutation.barangId}`
          ) || 0
        );

        return {
          id: -mutation.id,

          trxDate: mutation.trxDate,
          warehouse: loc.warehouse,

          barangId: mutation.barangId,

          type: mutation.type,
          number: mutation.reference || "",

          qtyIn:
            direction === "IN" ? qty : 0,

          qtyOut:
            direction === "OUT" ? qty : 0,

          unitPrice: price,
          totalValue: qty * price,

          balance: Number(
            mutation.stockAfter || 0
          ),

          note: mutation.description || "",
          source: "MUTATION_FALLBACK",
        };
      }),
    ].sort(
      (a, b) =>
        a.trxDate.getTime() - b.trxDate.getTime() ||
        a.id - b.id
    );

    // =====================================================
    // 13. CALCULATE MOVEMENTS AND MOVING WAC
    // =====================================================

    for (const card of ledgerEvents) {
      if (card.trxDate < start) continue;

      const loc = locationByWarehouse.get(
        upper(card.warehouse || "MAIN")
      );

      if (!loc) continue;

      const type = upper(card.type);

      // Stock Opname hanya pembanding fisik.
      if (isOpnameType(type)) continue;

      const qtyIn = Math.max(
        0,
        Number(card.qtyIn || 0)
      );

      const qtyOut = Math.max(
        0,
        Number(card.qtyOut || 0)
      );

      if (qtyIn <= 0 && qtyOut <= 0) {
        continue;
      }

      const direction: "IN" | "OUT" =
        qtyIn > 0 ? "IN" : "OUT";

      const qty =
        direction === "IN" ? qtyIn : qtyOut;

      const category = categoryFor(
        type,
        direction,
        card.note
      );

      const item = barangById.get(
        card.barangId
      );

      if (!item) continue;

      const transfer =
        isTransferCategory(category);

      const unitPrice = Number(
        card.unitPrice || 0
      );

      const movement: Movement = {
        id: card.id,

        date: card.trxDate.toISOString(),

        number: card.number,

        type,
        category,
        direction,

        qty,
        unitPrice,

        totalValue: Number(
          card.totalValue ||
          qty * unitPrice
        ),

        note: card.note || "",

        barangId: card.barangId,
        barangName: item.name,
        unit: item.unit,

        locationId: loc.id,
        locationName: loc.name,

        isTransfer: transfer,
      };

      movements.push(movement);

      const state = running.get(
        keyOf(loc.id, card.barangId)
      );

      if (!state) continue;

      if (direction === "IN") {
        const value =
          qty * (unitPrice || state.wac || 0);

        const newQty = state.qty + qty;

        if (newQty > 0) {
          state.wac =
            (
              state.qty * state.wac +
              value
            ) / newQty;
        }

        state.qty = newQty;

        state.incoming += qty;
        state.incomingValue += value;

        if (category === "TRANSFER_IN") {
          state.transferIn += qty;
        }

        if (category === "ADJUSTMENT_IN") {
          state.adjustmentIn += qty;
        }
      } else {
        const cost =
          qty * (state.wac || unitPrice || 0);

        state.qty -= qty;

        state.outgoing += qty;
        state.outgoingCost += cost;

        if (category === "TRANSFER_OUT") {
          state.transferOut += qty;
        } else {
          state.operationalOut += qty;
          state.operationalCost += cost;
        }

        if (category === "WASTE") {
          state.wasteQty += qty;
          state.wasteCost += cost;
        }

        if (category === "ADJUSTMENT_OUT") {
          state.adjustmentOut += qty;
        }
      }

      state.movements.push(movement);
    }

    // =====================================================
    // 14. FINAL STOCK OPNAME IN CURRENT PERIOD
    // =====================================================

    const currentFinalByLocation = new Map<
      string,
      (typeof opnameSessions)[number]
    >();

    for (const session of opnameSessions) {
      if (session.date < start) continue;

      const locId =
        session.outletId == null
          ? "MAIN"
          : String(session.outletId);

      if (!currentFinalByLocation.has(locId)) {
        currentFinalByLocation.set(
          locId,
          session
        );
      }
    }

    for (const [locId, session] of currentFinalByLocation) {
      for (const item of session.items) {
        const state = running.get(
          keyOf(locId, item.barangId)
        );

        if (!state) continue;

        state.opnameQty = Number(
          item.physicalQty || 0
        );

        state.opnameCode = session.code;
      }
    }

    // =====================================================
    // 15. BUILD ITEM REPORT
    // =====================================================

    const itemRows = Array.from(
      running.values()
    )
      .map((state) => {
        const barang = barangById.get(
          state.barangId
        )!;

        const ending = round(state.qty);

        const physical = state.opnameQty;

        const variance =
          physical == null
            ? null
            : round(physical - ending);

        const openingValue =
          state.opening * state.openingCost;

        const endingValue =
          ending * state.wac;

        return {
          barangId: state.barangId,

          code: barang.code,
          name: barang.name,

          category: barang.category || "-",
          unit: barang.unit,

          locationId: state.locationId,

          locationName:
            locations.find(
              (loc) => loc.id === state.locationId
            )?.name || "-",

          opening: round(state.opening),
          openingCost: round(state.openingCost),
          openingValue: round(openingValue),

          incoming: round(state.incoming),
          incomingValue: round(state.incomingValue),

          outgoing: round(state.outgoing),
          outgoingCost: round(state.outgoingCost),

          operationalOut: round(
            state.operationalOut
          ),

          operationalCost: round(
            state.operationalCost
          ),

          wasteQty: round(state.wasteQty),
          wasteCost: round(state.wasteCost),

          transferIn: round(state.transferIn),
          transferOut: round(state.transferOut),

          adjustmentIn: round(
            state.adjustmentIn
          ),

          adjustmentOut: round(
            state.adjustmentOut
          ),

          endingSystem: ending,
          endingCost: round(state.wac),
          endingValue: round(endingValue),

          physical,
          variance,

          varianceValue:
            variance == null
              ? null
              : round(variance * state.wac),

          opnameCode: state.opnameCode,

          baseline: state.baseline,

          movementCount: state.movements.length,
        };
      })
      .filter(
        (row) =>
          row.opening !== 0 ||
          row.incoming !== 0 ||
          row.outgoing !== 0 ||
          row.physical !== null ||
          row.endingSystem !== 0
      );

    // =====================================================
    // 16. FILTERED MOVEMENTS
    //
    // Report hanya memiliki satu lokasi.
    // =====================================================

    const filteredItems = itemRows.filter(
      (row) => row.locationId === selectedOutlet
    );

    const filteredMovements = movements
      .filter(
        (movement) =>
          movement.locationId === selectedOutlet
      )
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.id - a.id
      );

    // =====================================================
    // 17. SUMMARY
    // =====================================================

    const sum = (
      key: keyof (typeof itemRows)[number]
    ) =>
      filteredItems.reduce(
        (total, row) =>
          total + Number(row[key] ?? 0),
        0
      );

    const summary = {
      opening: round(sum("opening")),

      incoming: round(sum("incoming")),
      incomingValue: round(sum("incomingValue")),

      outgoing: round(sum("outgoing")),
      outgoingCost: round(sum("outgoingCost")),

      operationalOut: round(
        sum("operationalOut")
      ),

      operationalCost: round(
        sum("operationalCost")
      ),

      wasteQty: round(sum("wasteQty")),
      wasteCost: round(sum("wasteCost")),

      transferIn: round(sum("transferIn")),
      transferOut: round(sum("transferOut")),

      endingSystem: round(sum("endingSystem")),
      endingValue: round(sum("endingValue")),

      physical:
        filteredItems.length > 0 &&
        filteredItems.every(
          (row) => row.physical !== null
        )
          ? round(sum("physical"))
          : null,

      variance:
        filteredItems.length > 0 &&
        filteredItems.every(
          (row) => row.variance !== null
        )
          ? round(sum("variance"))
          : null,

      varianceValue:
        filteredItems.length > 0 &&
        filteredItems.every(
          (row) => row.variance !== null
        )
          ? round(sum("varianceValue"))
          : null,

      items: filteredItems.length,

      movementCount: filteredMovements.length,
    };

    // =====================================================
    // 18. OPNAME STATUS
    // =====================================================

    const currentFinalized = locations.map(
      (loc) => {
        const session =
          currentFinalByLocation.get(loc.id);

        return {
          locationId: loc.id,
          locationName: loc.name,

          finalized: Boolean(session),

          code: session?.code || null,
          date: session?.date || null,
        };
      }
    );

    const priorBaselines = locations.map(
      (loc) => {
        const session =
          latestOpnameByLocation.get(loc.id);

        return {
          locationId: loc.id,
          locationName: loc.name,

          code: session?.code || null,
          date: session?.date || null,
        };
      }
    );

    // =====================================================
    // 19. RESPONSE
    // =====================================================

    return NextResponse.json({
      success: true,

      data: {
        month,

        start: start.toISOString(),
        end: end.toISOString(),

        locations: locations.map(
          ({ id, name, outletId }) => ({
            id,
            name,
            outletId,
          })
        ),

        summary,

        items: filteredItems,

        movements: filteredMovements,

        currentFinalized,

        priorBaselines,

        methodology: {
          quantitySource:
            "StockCard per warehouse; StockMutation outlet hanya menjadi fallback jika transaksi tersebut belum memiliki StockCard, untuk menghindari penghitungan ganda.",

          openingSource:
            "Stock Opname final terakhir sebelum periode; jika belum tersedia memakai saldo StockCard terakhir dan diberi penanda LEDGER.",

          costMethod:
            "Moving Weighted Average dihitung berurutan dari opening cost dan nilai qtyIn pada StockCard.",

          limitations: [
            "Kualitas hasil bergantung pada kelengkapan StockCard untuk setiap transaksi dan keseragaman satuan pada histori sumber.",

            "Opening WAC memakai unitPrice ledger terakhir sebelum periode; untuk penerimaan outlet yang hanya memiliki StockMutation, harga diambil dari detail OutletReceipt jika referensinya cocok.",

            "Stock opname periode berjalan hanya ditampilkan sebagai pembanding dan tidak mengubah ending sistem laporan.",

            "Transaksi transfer ditampilkan per lokasi; untuk konsolidasi perusahaan, transfer internal harus dieliminasi dari cost operasional.",
          ],
        },
      },
    });
  } catch (error) {
    console.error(
      "INVENTORY COST CONTROL GET ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,

        message:
          error instanceof Error
            ? error.message
            : "Gagal memuat Inventory & Cost Control.",
      },
      { status: 500 }
    );
  }
}
