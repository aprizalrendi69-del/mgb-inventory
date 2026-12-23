"use client";

import Link from "next/link";

import {
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  Factory,
  Scissors,
  Plus,
  RefreshCw,
  ClipboardList,
  CheckCircle2,
  X,
  Trash2,
  Search,
  Package,
  Boxes,
  ClipboardCheck,
  Store,
  Pencil,
  ChevronDown,
  SlidersHorizontal,
  PackageCheck,
  Clock3,
  AlertCircle,
  Layers3,
  Sparkles,
  ArrowUpRight,
  Hash,
  CalendarDays,
  CircleDot,
  Loader2,
  FileSpreadsheet,
  Eye,
  FileDown,
  MessageCircle,
  Copy,
  Check,
} from "lucide-react";
import toast from "react-hot-toast";

/* =========================================================
 * TYPES
 * ========================================================= */

type Outlet = {
  id: number;
  name: string;
  code?: string | null;
  active?: boolean;
};

type Barang = {
  id: number;
  code: string;
  name: string;
  unit: string;
  baseUnit?: string | null;
  conversionRate?: number;
  stock?: number;
};

type OutletStock = {
  id?: number;
  outletId: number;
  barangId: number;
  stock: number;
  minimumStock?: number;
  averageCost?: number;
  barang?: Barang;
};

type RecipeItem = {
  id: number;
  qty: number;
  unit?: string | null;
  itemType?: "STOCK" | "UTILITY";
  name?: string | null;
  barang?: Barang | null;
};

type Recipe = {
  id: number;
  code: string;
  name: string;
  outputQty: number;
  outputBarang: Barang;
  items: RecipeItem[];
};

type OrderItem = {
  id?: number;
  plannedQty: number;
  actualQty: number;
  barang?: Barang | null;
  name?: string | null;
  unit?: string | null;
  itemType?: "STOCK" | "UTILITY";
};

type Order = {
  id: number;
  number: string;
  plannedQty: number;
  producedQty: number;
  status: string;
  productionDate: string;
  outletId?: number | null;
  outlet?: Outlet | null;
  recipe: {
    id?: number;
    name: string;
    outputQty?: number;
    outputBarang: Barang;
  };
  items: OrderItem[];
};

type RecipeForm = {
  code: string;
  name: string;
  outputBarangId: string;
  outputQty: string;
  notes: string;
};

type RecipeItemForm = {
  itemType: "STOCK" | "UTILITY";
  barangId: string;
  name: string;
  qty: string;
  unit: string;
};

type OrderForm = {
  recipeId: string;
  plannedQty: string;
  productionDate: string;
  note: string;
};

type CurrentUser = {
  id: number;
  role?: string | null;
  outletId?: number | null;
  outlet?: Outlet | null;
};

/* =========================================================
 * HELPERS
 * ========================================================= */

function normalizeRole(role?: string | null) {
  return String(role ?? "")
    .trim()
    .toUpperCase();
}

function isAdminRole(role?: string | null) {
  return normalizeRole(role) === "ADMIN";
}

function isCentralRole(role?: string | null) {
  const normalized = normalizeRole(role);

  return (
    normalized === "ADMIN" ||
    normalized === "ADMIN_PUSAT" ||
    normalized === "MANAGER"
  );
}

function isOutletRole(role?: string | null) {
  const normalized = normalizeRole(role);

  return (
    normalized === "OUTLET_ADMIN" ||
    normalized === "ADMIN_OUTLET" ||
    (normalized === "STAFF_MANUFACTURE" ||
    normalized === "STAFF_OUTLET")
  );
}

function canAccessOutlet(
  user: CurrentUser | null,
  outletId?: number | null
) {
  if (!user) return false;

  if (isCentralRole(user.role)) {
    return true;
  }

  if (isOutletRole(user.role)) {
    return (
      outletId != null &&
      Number(outletId) === Number(user.outletId)
    );
  }

  return false;
}

function normalizeStatus(status?: string | null) {
  return String(status ?? "")
    .trim()
    .toUpperCase();
}

/**
 * Normalize floating-point arithmetic used for production quantities.
 * Values such as 4.9999999989 are binary floating-point artifacts and
 * should be treated as 5 for inventory quantities. Keep up to 4 decimals
 * to preserve legitimate fractional quantities.
 */
function normalizeQty(value: number | string | null | undefined, decimals = 4) {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return 0;
  const factor = 10 ** decimals;
  return Math.round((n + Number.EPSILON) * factor) / factor;
}

function formatNumber(
  value: number | string | null | undefined
) {
  const n = normalizeQty(value);

  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 4,
  }).format(n);
}

function getBarangBaseUnit(barang?: Barang | null) {
  return barang?.baseUnit?.trim() || barang?.unit?.trim() || "";
}

function getBarangPurchaseUnit(barang?: Barang | null) {
  return barang?.unit?.trim() || "";
}

function getConversionRate(barang?: Barang | null) {
  const rate = Number(barang?.conversionRate ?? 0);
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

/**
 * Canonical Master Barang ID.
 * Recipe STOCK selalu menggunakan Barang.id dari Master Barang.
 */
function getMasterBarangId(barang?: Barang | null) {
  const id = Number(barang?.id ?? 0);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function getStockUnitLabel(barang?: Barang | null) {
  // Manufacture menampilkan kebutuhan bahan dalam baseUnit.
  // OutletStock sendiri tetap menyimpan stock dalam Barang.unit.
  return getBarangBaseUnit(barang);
}

function getStockInBaseUnit(
  stock: unknown,
  barang?: Barang | null
) {
  const rawStock = Number(stock ?? 0);

  if (!Number.isFinite(rawStock)) {
    return 0;
  }

  const baseUnit = getBarangBaseUnit(barang);
  const purchaseUnit = getBarangPurchaseUnit(barang);
  const rate = getConversionRate(barang);

  // Jika unit master sudah sama dengan baseUnit, tidak perlu konversi.
  if (
    !rate ||
    !purchaseUnit ||
    !baseUnit ||
    purchaseUnit.trim().toLowerCase() ===
      baseUnit.trim().toLowerCase()
  ) {
    return rawStock;
  }

  // Kebijakan unit saat ini:
  // OutletStock.stock menyimpan Barang.unit.
  // Manufacture membutuhkan stock bahan dalam baseUnit.
  //
  // Contoh:
  // 4,3 Jerigen × 13.000 gram/Jerigen = 55.900 gram.
  return rawStock * rate;
}

function getConversionDescription(barang?: Barang | null) {
  if (!barang) return "Barang belum dipilih";

  const purchaseUnit = getBarangPurchaseUnit(barang);
  const baseUnit = getBarangBaseUnit(barang);
  const rate = getConversionRate(barang);

  if (!purchaseUnit || !baseUnit || !rate) {
    return "Faktor konversi belum dikonfigurasi. Stock tidak boleh diasumsikan sebagai base unit.";
  }

  return `1 ${purchaseUnit} = ${formatNumber(rate)} ${baseUnit}`;
}

function formatDate(value?: string | null) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const ORDER_MONTH_OPTIONS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/* =========================================================
 * PAGE
 * ========================================================= */

export default function ManufacturePage() {
  const [user, setUser] =
    useState<CurrentUser | null>(null);

  const [loadingUser, setLoadingUser] =
    useState(true);

  const [tab, setTab] =
    useState<"orders" | "recipes">("orders");

  const [recipes, setRecipes] =
    useState<Recipe[]>([]);

  const [orders, setOrders] =
    useState<Order[]>([]);

  const [barangs, setBarangs] =
    useState<Barang[]>([]);

  const [outlets, setOutlets] =
    useState<Outlet[]>([]);

  const [outletStocks, setOutletStocks] =
    useState<OutletStock[]>([]);

  const [loadedStockOutletId, setLoadedStockOutletId] =
    useState<string>("");

  const [selectedOutletId, setSelectedOutletId] =
    useState<string>("");

  const [loading, setLoading] =
    useState(false);

  const [loadingOutletStock, setLoadingOutletStock] =
    useState(false);

  const [showRecipe, setShowRecipe] =
    useState(false);

  const [showOrder, setShowOrder] =
    useState(false);

  const [detailOrder, setDetailOrder] =
    useState<Order | null>(null);

  const [exportingPdf, setExportingPdf] =
    useState(false);

  const [exportingRecipeId, setExportingRecipeId] =
    useState<number | null>(null);

  const [savingRecipe, setSavingRecipe] =
    useState(false);

  const [savingOrder, setSavingOrder] =
    useState(false);

  const [completeDialog, setCompleteDialog] =
    useState<{
      id: number;
      number: string;
      outletId: string;
      outletName: string;
      outputUnit: string;
      standardProducedQty: number;
      producedQty: string;
      materials: Array<{
        itemId: number;
        barangId: number | null;
        itemType: "STOCK" | "UTILITY";
        name: string;
        plannedQty: number;
        actualQty: string;
        availableQty: number;
        unit: string;
      }>;
    } | null>(null);

  const [completingOrder, setCompletingOrder] =
    useState(false);

  const [importingBom, setImportingBom] =
    useState(false);

  const [editingRecipeId, setEditingRecipeId] =
    useState<number | null>(null);

  const [recipeSearch, setRecipeSearch] =
    useState("");

  const [orderSearch, setOrderSearch] =
    useState("");

  const [orderStatusFilter, setOrderStatusFilter] =
    useState("ALL");

  // Dokumen produksi otomatis dibatasi ke bulan berjalan.
  const [orderDateFrom, setOrderDateFrom] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [orderDateTo, setOrderDateTo] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()).padStart(2, "0")}`;
  });
  const [selectedOrderMonth, setSelectedOrderMonth] = useState<number | null>(() => new Date().getMonth());
  const [selectedOrderYear, setSelectedOrderYear] = useState(() => new Date().getFullYear());

  function applyOrderMonth(monthIndex: number, year = selectedOrderYear) {
    if (!Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) return;
    const month = String(monthIndex + 1).padStart(2, "0");
    const lastDay = new Date(year, monthIndex + 1, 0).getDate();
    setSelectedOrderMonth(monthIndex);
    setSelectedOrderYear(year);
    setOrderDateFrom(`${year}-${month}-01`);
    setOrderDateTo(`${year}-${month}-${String(lastDay).padStart(2, "0")}`);
  }

  const [recipe, setRecipe] =
    useState<RecipeForm>({
      code: "",
      name: "",
      outputBarangId: "",
      outputQty: "1",
      notes: "",
    });

  const [recipeItems, setRecipeItems] =
    useState<RecipeItemForm[]>([]);

  // Form pemilihan komponen berada di atas daftar komponen BOM.
  const [draftItemType, setDraftItemType] =
    useState<"STOCK" | "UTILITY">("STOCK");
  const [draftBarangId, setDraftBarangId] = useState("");
  const [draftItemName, setDraftItemName] = useState("");
  const [draftItemQty, setDraftItemQty] = useState("");
  const [draftItemUnit, setDraftItemUnit] = useState("");

  const [order, setOrder] =
    useState<OrderForm>({
      recipeId: "",
      plannedQty: "",
      productionDate: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10),
      note: "",
    });
  const [orderRecipeSearch, setOrderRecipeSearch] = useState("");
  const [showOrderRecipeOptions, setShowOrderRecipeOptions] = useState(false);

  /* =========================================================
   * LOAD USER
   * ========================================================= */

  async function loadUser() {
    try {
      const res = await fetch("/api/me", {
        cache: "no-store",
      });

      const json = await res.json();

      const currentUser =
        json?.user ??
        json?.data ??
        json;

      if (res.ok && currentUser?.id) {
        const normalizedUser: CurrentUser = {
          id: Number(currentUser.id),

          role:
            currentUser.role ??
            null,

          outletId:
            currentUser.outletId != null
              ? Number(currentUser.outletId)
              : currentUser.outlet?.id != null
              ? Number(currentUser.outlet.id)
              : null,

          outlet:
            currentUser.outlet ??
            null,
        };

        setUser(normalizedUser);

        return normalizedUser;
      }
    } catch (error) {
      console.error(
        "LOAD USER ERROR:",
        error
      );
    } finally {
      setLoadingUser(false);
    }

    return null;
  }

  /* =========================================================
   * LOAD OUTLETS
   * ========================================================= */

  async function loadOutlets(
    currentUser?: CurrentUser | null
  ) {
    if (!isCentralRole(currentUser?.role)) {
      if (isOutletRole(currentUser?.role)) {
        const outletId =
          currentUser?.outletId;

        if (outletId != null) {
          setSelectedOutletId(
            String(outletId)
          );

          if (currentUser?.outlet) {
            setOutlets([
              currentUser.outlet,
            ]);
          }
        }
      }

      return;
    }

    try {
      const res = await fetch(
        "/api/outlet",
        {
          cache: "no-store",
        }
      );

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(
          data.message ||
            "Gagal mengambil outlet"
        );
      }

      const raw =
        data.data?.data ??
        data.data ??
        [];

      const list: Outlet[] =
        Array.isArray(raw)
          ? raw
              .map((x: any) => ({
                id: Number(x.id),

                name:
                  x.name ??
                  x.nama ??
                  `Outlet ${x.id}`,

                code:
                  x.code ??
                  x.kode ??
                  null,

                active:
                  x.active !== false,
              }))
              .filter(
                (x: Outlet) =>
                  Number.isInteger(
                    x.id
                  ) &&
                  x.id > 0 &&
                  x.active !== false
              )
          : [];

      setOutlets(list);

      setSelectedOutletId(
        (current) => {
          if (
            current &&
            list.some(
              (x) =>
                String(x.id) ===
                String(current)
            )
          ) {
            return current;
          }

          return list.length
            ? String(list[0].id)
            : "";
        }
      );
    } catch (error) {
      console.error(
        "LOAD OUTLETS ERROR:",
        error
      );

      toast.error(
        "Gagal memuat daftar outlet"
      );
    }
  }

  /* =========================================================
   * LOAD OUTLET STOCK
   * ========================================================= */

  async function loadOutletStock(
    outletId: string
  ) {
    if (!outletId) {
      setOutletStocks([]);
      setLoadedStockOutletId("");
      return;
    }

    setLoadingOutletStock(true);
    setLoadedStockOutletId("");

    try {
      const res = await fetch(
        `/api/outlet/stock?outletId=${encodeURIComponent(
          outletId
        )}`,
        {
          cache: "no-store",
        }
      );

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(
          data.message ||
            "Gagal mengambil stock outlet"
        );
      }

      const raw =
        data.data?.data ??
        data.data ??
        [];

      const list: OutletStock[] =
        Array.isArray(raw)
          ? raw
              .map((x: any) => ({
                id: x.id,

                outletId: Number(
                  x.outletId ??
                    outletId
                ),

                barangId: Number(
                  x.barangId ??
                    x.barang?.id
                ),

                stock: (() => {
                  /*
                   * OutletStock tetap disimpan dalam Barang.unit.
                   * Manufacture membutuhkan nilai stock dalam baseUnit.
                   *
                   * Jika backend menyediakan field stockBaseUnit /
                   * convertedStock, gunakan nilai tersebut. Jika tidak,
                   * konversi stock Barang.unit -> baseUnit di UI.
                   *
                   * Contoh:
                   * 4,3 Jerigen × 13.000 gram/Jerigen
                   * = 55.900 gram.
                   */
                  const explicitBaseStock =
                    x.stockBaseUnit ??
                    x.baseUnitStock ??
                    x.convertedStock ??
                    x.stockInBaseUnit;

                  if (
                    explicitBaseStock != null &&
                    Number.isFinite(
                      Number(explicitBaseStock)
                    )
                  ) {
                    return Number(
                      explicitBaseStock
                    );
                  }

                  return getStockInBaseUnit(
                    x.stock,
                    x.barang
                  );
                })(),

                minimumStock:
                  x.minimumStock != null
                    ? Number(
                        x.minimumStock
                      )
                    : undefined,

                averageCost:
                  x.averageCost != null
                    ? Number(
                        x.averageCost
                      )
                    : undefined,

                barang:
                  x.barang ??
                  undefined,
              }))
              .filter(
                (x: OutletStock) =>
                  Number.isInteger(
                    x.barangId
                  ) &&
                  x.barangId > 0
              )
          : [];

      setOutletStocks(list);
      // Empty list is a valid, loaded stock state (all components may be at zero).
      setLoadedStockOutletId(String(outletId));
    } catch (error) {
      console.error(
        "LOAD OUTLET STOCK ERROR:",
        error
      );

      setOutletStocks([]);
      setLoadedStockOutletId("");

      toast.error(
        "Gagal memuat stock outlet"
      );
    } finally {
      setLoadingOutletStock(false);
    }
  }

  /* =========================================================
   * LOAD MAIN DATA
   * ========================================================= */

  async function load() {
    setLoading(true);

    try {
      const [
        recipesRes,
        ordersRes,
        barangRes,
      ] = await Promise.all([
        fetch(
          "/api/manufacture/recipes",
          {
            cache: "no-store",
          }
        ).then((x) => x.json()),

        fetch(
          "/api/manufacture/orders",
          {
            cache: "no-store",
          }
        ).then((x) => x.json()),

        fetch(
          "/api/master/barang?usedOnly=1",
          {
            cache: "no-store",
          }
        )
          .then((x) => x.json())
          .catch(() => ({
            success: false,
          })),
      ]);

      if (recipesRes.success) {
        setRecipes(
          Array.isArray(
            recipesRes.data
          )
            ? recipesRes.data
            : []
        );
      }

      if (ordersRes.success) {
        setOrders(
          Array.isArray(
            ordersRes.data
          )
            ? ordersRes.data
            : []
        );
      }

      if (barangRes.success) {
        const raw =
          barangRes.data?.data ??
          barangRes.data ??
          [];

        const masterBarangList: Barang[] =
          Array.isArray(raw)
            ? raw
                .map((x: any) => {
                  const id = Number(x?.id);

                  if (!Number.isInteger(id) || id <= 0) {
                    return null;
                  }

                  return {
                    id,
                    code: String(
                      x?.code ??
                        x?.kode ??
                        ""
                    ),
                    name: String(
                      x?.name ??
                        x?.nama ??
                        ""
                    ),
                    unit: String(
                      x?.unit ??
                        ""
                    ),
                    baseUnit:
                      x?.baseUnit ??
                      x?.base_unit ??
                      null,
                    conversionRate:
                      x?.conversionRate != null
                        ? Number(x.conversionRate)
                        : undefined,
                    stock:
                      x?.stock != null
                        ? Number(x.stock)
                        : undefined,
                  } satisfies Barang;
                })
                .filter(
                  (
                    x: Barang | null
                  ): x is Barang =>
                    x !== null &&
                    x.id > 0 &&
                    Boolean(x.name)
                )
            : [];

        setBarangs(masterBarangList);
      }
    } catch (error) {
      console.error(
        "LOAD MANUFACTURE ERROR:",
        error
      );

      toast.error(
        "Gagal memuat data manufacture"
      );
    } finally {
      setLoading(false);
    }
  }

  /* =========================================================
   * INITIAL LOAD
   * ========================================================= */

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      const currentUser =
        await loadUser();

      if (cancelled) {
        return;
      }

      await Promise.all([
        loadOutlets(
          currentUser
        ),
        load(),
      ]);
    }

    initialize();

    return () => {
      cancelled = true;
    };
  }, []);

  /* =========================================================
   * OUTLET CHANGE
   * ========================================================= */

  useEffect(() => {
    if (
      loadingUser ||
      !user
    ) {
      return;
    }

    if (selectedOutletId) {
      loadOutletStock(
        selectedOutletId
      );
    } else {
      setOutletStocks([]);
    }
  }, [
    selectedOutletId,
    loadingUser,
    user,
  ]);

  /* =========================================================
   * STOCK MAP
   * ========================================================= */

  const outletStockMap = useMemo(() => {
    const map = new Map<
      number,
      number
    >();

    for (const item of outletStocks) {
      map.set(
        Number(item.barangId),
        Number(item.stock ?? 0)
      );
    }

    return map;
  }, [outletStocks]);

  function getOutletStock(
    barangId: number
  ) {
    return Number(
      outletStockMap.get(
        Number(barangId)
      ) ?? 0
    );
  }

  // Validasi realisasi bahan pada modal selesai. Hanya komponen STOCK
  // yang dibandingkan dengan OutletStock; UTILITY tidak mengurangi stok.
  const completionMaterialChecks = (completeDialog?.materials ?? []).map((material) => {
    const parsed = Number(String(material.actualQty).trim().replace(",", "."));
    const actualQty = Number.isFinite(parsed) ? normalizeQty(parsed, 4) : 0;
    const isStock = material.itemType === "STOCK" && material.barangId != null;
    const availableQty = isStock ? getOutletStock(material.barangId as number) : Infinity;
    return {
      itemId: material.itemId,
      actualQty,
      isStock,
      availableQty,
      missing: actualQty <= 0 || (material.itemType === "STOCK" && material.barangId == null),
      invalidStockReference: material.itemType === "STOCK" && material.barangId == null,
      insufficient: isStock && actualQty > availableQty,
      remainingQty: isStock ? normalizeQty(availableQty - actualQty, 4) : 0,
    };
  });
  const completionStockLoaded = Boolean(
    completeDialog &&
    loadedStockOutletId === String(completeDialog.outletId) &&
    !loadingOutletStock
  );
  const completionHasMissingQty = completionMaterialChecks.some((item) => item.missing);
  const completionHasStockShortage = completionMaterialChecks.some((item) => item.insufficient);
  const completionProducedQty = normalizeQty(
    String(completeDialog?.producedQty ?? "").trim().replace(",", "."),
    4
  );
  const canConfirmCompletion = Boolean(
    completeDialog &&
    completionStockLoaded &&
    completionProducedQty > 0 &&
    !completionHasMissingQty &&
    !completionHasStockShortage
  );

  /* =========================================================
   * COMPUTED DATA
   * ========================================================= */

  const outputOptions = useMemo(
    () =>
      barangs.filter(
        (b) => b.id
      ),
    [barangs]
  );

  /*
   * SCOPE ORDER BERDASARKAN OUTLET AKTIF.
   *
   * Admin pusat memang boleh mengakses seluruh outlet, tetapi daftar
   * dokumen/order yang ditampilkan tetap harus mengikuti outlet yang
   * sedang dipilih pada selector. Tanpa outlet terpilih, jangan tampilkan
   * gabungan seluruh dokumen.
   *
   * Role outlet tetap dikunci ke outlet milik user dan tidak mengikuti
   * pilihan outlet dari client.
   */
  const scopedOrders = useMemo(() => {
    if (!user) return [];

    if (isCentralRole(user.role)) {
      if (!selectedOutletId) return [];

      const activeOutletId = Number(selectedOutletId);
      if (!Number.isInteger(activeOutletId) || activeOutletId <= 0) {
        return [];
      }

      return orders.filter(
        (item) => Number(item.outletId) === activeOutletId
      );
    }

    if (isOutletRole(user.role)) {
      const ownOutletId = Number(user.outletId ?? 0);
      if (!Number.isInteger(ownOutletId) || ownOutletId <= 0) {
        return [];
      }

      return orders.filter(
        (item) => Number(item.outletId) === ownOutletId
      );
    }

    return [];
  }, [orders, user, selectedOutletId]);

  const completedOrders =
    useMemo(
      () =>
        scopedOrders.filter(
          (x) =>
            normalizeStatus(
              x.status
            ) === "COMPLETED"
        ).length,
      [scopedOrders]
    );

  const pendingOrders =
    useMemo(
      () =>
        scopedOrders.filter(
          (x) =>
            ![
              "COMPLETED",
              "CANCELLED",
            ].includes(
              normalizeStatus(
                x.status
              )
            )
        ).length,
      [scopedOrders]
    );

  const cancelledOrders =
    useMemo(
      () =>
        scopedOrders.filter(
          (x) =>
            normalizeStatus(
              x.status
            ) === "CANCELLED"
        ).length,
      [scopedOrders]
    );

  const selectedOutlet =
    useMemo(
      () =>
        outlets.find(
          (x) =>
            String(x.id) ===
            String(
              selectedOutletId
            )
        ),
      [
        outlets,
        selectedOutletId,
      ]
    );

  const isCentralAdmin =
    isCentralRole(user?.role);

  const isAdmin =
    isAdminRole(user?.role);

  const isOutletAdmin =
    isOutletRole(user?.role);

  const isManufactureStaff =
    normalizeRole(user?.role) === "STAFF_MANUFACTURE" ||
    normalizeRole(user?.role) === "STAFF_OUTLET";

  // STAFF_OUTLET hanya boleh melihat BOM/resep, bukan membuat atau mengedit.
  const isStaffOutlet =
    normalizeRole(user?.role) === "STAFF_OUTLET";

  /* =========================================================
   * BROWSER BACK GUARD - STAFF OUTLET
   *
   * KHUSUS STAFF_OUTLET:
   * /manufacture -> klik Back browser -> tetap /manufacture.
   *
   * Guard ini hanya bekerja pada browser history. Tidak ada
   * perubahan pada API login, session, API manufacture, maupun
   * logic manufacture lainnya.
   *
   * Polanya:
   * 1. Tambahkan satu history entry tambahan dengan URL
   *    /manufacture.
   * 2. Saat Back ditekan, browser akan berpindah ke entry
   *    sebelumnya yang masih berada di /manufacture.
   * 3. Kembalikan pointer history ke entry guard menggunakan
   *    history.forward(), sehingga dashboard outlet tidak
   *    menjadi tujuan Back.
   *
   * Role selain STAFF_OUTLET tidak disentuh dan tetap memakai
   * browser history normal.
   * ========================================================= */
  useEffect(() => {
    if (
      normalizeRole(user?.role) !==
      "STAFF_OUTLET"
    ) {
      return;
    }

    const guardedUrl =
      `${window.location.pathname}${window.location.search}${window.location.hash}`;

    const guardState = {
      ...(window.history.state ?? {}),
      __mgbManufactureBackGuard: true,
    };

    /*
     * Buat satu entry tambahan di posisi /manufacture.
     * Entry sebelumnya juga /manufacture setelah user masuk
     * ke halaman ini, sehingga tombol Back tidak langsung
     * menuju /outlet/dashboard.
     */
    window.history.pushState(
      guardState,
      "",
      guardedUrl
    );

    let restoringHistory = false;

    const handlePopState = () => {
      /*
       * Back sudah diproses browser. Jangan pushState lagi
       * karena itu akan terus menambah entry history.
       *
       * Kembalikan pointer ke entry guard yang tadi ditinggalkan.
       * Dengan demikian URL tetap /manufacture dan halaman
       * dashboard outlet tidak menjadi tujuan.
       */
      if (restoringHistory) {
        return;
      }

      restoringHistory = true;

      window.history.forward();

      window.setTimeout(() => {
        restoringHistory = false;
      }, 0);
    };

    window.addEventListener(
      "popstate",
      handlePopState
    );

    return () => {
      window.removeEventListener(
        "popstate",
        handlePopState
      );
    };
  }, [user?.role]);

  const filteredOrders =
    useMemo(() => {
      const keyword =
        orderSearch
          .trim()
          .toLowerCase();

      return scopedOrders.filter(
        (item) => {
          const productionDate = String(item.productionDate ?? "").slice(0, 10);
          if (orderDateFrom && productionDate < orderDateFrom) return false;
          if (orderDateTo && productionDate > orderDateTo) return false;

          const status =
            normalizeStatus(
              item.status
            );

          if (
            orderStatusFilter !==
              "ALL" &&
            status !==
              orderStatusFilter
          ) {
            return false;
          }

          if (!keyword) {
            return true;
          }

          return [
            item.number,
            item.recipe?.name,
            item.recipe
              ?.outputBarang
              ?.name,
            item.outlet?.name,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(keyword);
        }
      );
    }, [
      scopedOrders,
      orderSearch,
      orderStatusFilter,
      orderDateFrom,
      orderDateTo,
    ]);

  const filteredRecipes =
    useMemo(() => {
      const keyword =
        recipeSearch
          .trim()
          .toLowerCase();

      if (!keyword) {
        return recipes;
      }

      return recipes.filter(
        (item) =>
          [
            item.code,
            item.name,
            item.outputBarang
              ?.name,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(keyword)
      );
    }, [
      recipes,
      recipeSearch,
    ]);

  /* =========================================================
   * RECIPE ITEMS
   * ========================================================= */

  function updateRecipeItem(
    index: number,
    patch: Partial<RecipeItemForm>
  ) {
    setRecipeItems(
      (prev) =>
        prev.map(
          (item, i) =>
            i === index
              ? {
                  ...item,
                  ...patch,
                }
              : item
        )
    );
  }

  function resetDraftRecipeItem() {
    setDraftItemType("STOCK");
    setDraftBarangId("");
    setDraftItemName("");
    setDraftItemQty("");
    setDraftItemUnit("");
  }

  function addRecipeItem() {
    const qty = Number(draftItemQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error("Qty komponen harus lebih dari 0");
      return;
    }

    if (draftItemType === "STOCK") {
      const barang = barangs.find(
        (candidate) => String(candidate.id) === String(draftBarangId)
      );

      if (!barang) {
        toast.error("Pilih barang dari daftar Master Barang");
        return;
      }

      const unit = getBarangBaseUnit(barang);
      if (!unit) {
        toast.error(`Unit dasar untuk ${barang.name} belum dikonfigurasi`);
        return;
      }

      setRecipeItems((prev) => [
        ...prev,
        {
          itemType: "STOCK",
          barangId: String(barang.id),
          name: "",
          qty: String(qty),
          unit,
        },
      ]);
    } else {
      const name = draftItemName.trim();
      const unit = draftItemUnit.trim();

      if (!name) {
        toast.error("Nama utility wajib diisi");
        return;
      }
      if (!unit) {
        toast.error("Unit utility wajib diisi");
        return;
      }

      setRecipeItems((prev) => [
        ...prev,
        {
          itemType: "UTILITY",
          barangId: "",
          name,
          qty: String(qty),
          unit,
        },
      ]);
    }

    resetDraftRecipeItem();
    toast.success("Komponen ditambahkan ke daftar BOM");
  }

  function removeRecipeItem(
    index: number
  ) {
    setRecipeItems(
      (prev) =>
        prev.filter(
          (_, i) =>
            i !== index
        )
    );
  }

  /* =========================================================
   * RESET RECIPE
   * ========================================================= */

  function resetRecipe() {
    setEditingRecipeId(null);

    setRecipe({
      code: "",
      name: "",
      outputBarangId: "",
      outputQty: "1",
      notes: "",
    });

    setRecipeItems([]);
    resetDraftRecipeItem();
  }

  function openNewRecipe() {
    if (normalizeRole(user?.role) === "STAFF_OUTLET") {
      toast.error("Staff outlet hanya dapat melihat BOM / resep");
      return;
    }

    if (!selectedOutletId) {
      toast.error(
        "Pilih outlet terlebih dahulu sebelum membuat BOM"
      );
      return;
    }

    resetRecipe();
    setShowRecipe(true);
  }

  function openEditRecipe(
    selectedRecipe: Recipe
  ) {
    if (normalizeRole(user?.role) === "STAFF_OUTLET") {
      toast.error("Staff outlet tidak memiliki akses untuk mengedit BOM / resep");
      return;
    }

    setEditingRecipeId(
      selectedRecipe.id
    );

    setRecipe({
      code:
        selectedRecipe.code ??
        "",

      name:
        selectedRecipe.name ??
        "",

      outputBarangId:
        selectedRecipe
          .outputBarang?.id
          ? String(
              selectedRecipe
                .outputBarang.id
            )
          : "",

      outputQty: String(
        selectedRecipe.outputQty ??
          1
      ),

      notes: "",
    });

    const items =
      selectedRecipe.items ?? [];

    setRecipeItems(
      items.length
        ? items.map(
            (item) => ({
              itemType:
                item.itemType ===
                "UTILITY"
                  ? "UTILITY"
                  : "STOCK",

              barangId:
                item.itemType ===
                "UTILITY"
                  ? ""
                  : String(
                      item.barang?.id ??
                        ""
                    ),

              name:
                item.itemType ===
                "UTILITY"
                  ? item.name ??
                    ""
                  : "",

              qty:
                item.qty != null
                  ? String(
                      item.qty
                    )
                  : "",

              unit:
                item.unit ??
                item.barang
                  ?.baseUnit ??
                item.barang?.unit ??
                "",
            })
          )
        : []
    );

    resetDraftRecipeItem();
    setShowRecipe(true);
  }

  /* =========================================================
   * SAVE RECIPE
   *
   * STOCK item selalu menggunakan Master Barang.id.
   * ========================================================= */

  async function saveRecipe() {
    if (normalizeRole(user?.role) === "STAFF_OUTLET") {
      return toast.error("Staff outlet tidak memiliki akses untuk membuat atau mengedit BOM / resep");
    }

    if (!selectedOutletId) {
      return toast.error(
        "Outlet wajib dipilih sebelum menyimpan BOM"
      );
    }

    if (!recipe.code.trim()) {
      return toast.error(
        "Kode BOM wajib diisi"
      );
    }

    if (!recipe.name.trim()) {
      return toast.error(
        "Nama resep wajib diisi"
      );
    }

    const outputBarangId = Number(
      recipe.outputBarangId
    );

    if (
      !Number.isInteger(outputBarangId) ||
      outputBarangId <= 0
    ) {
      return toast.error(
        "Produk hasil wajib dipilih"
      );
    }

    const outputBarang = barangs.find(
      (candidate) =>
        getMasterBarangId(candidate) ===
        outputBarangId
    );

    if (!outputBarang) {
      return toast.error(
        "Produk hasil tidak ditemukan pada Master Barang"
      );
    }

    const outputQty =
      Number(
        recipe.outputQty
      );

    if (
      !Number.isFinite(outputQty) ||
      outputQty <= 0
    ) {
      return toast.error(
        "Qty hasil tidak valid"
      );
    }

    let normalizedItems: Array<{
      itemType: "STOCK" | "UTILITY";
      barangId: number | null;
      name: string | null;
      qty: number;
      unit: string;
    }>;

    try {
      normalizedItems =
        recipeItems.map(
          (item, index) => {
            const qty =
              Number(item.qty);

            if (
              !Number.isFinite(qty) ||
              qty <= 0
            ) {
              throw new Error(
                `Qty pada item ke-${index + 1} harus lebih dari 0.`
              );
            }

            if (
              item.itemType ===
              "UTILITY"
            ) {
              const name =
                item.name.trim();
              const unit =
                item.unit.trim();

              if (!name) {
                throw new Error(
                  `Nama utility pada item ke-${index + 1} wajib diisi.`
                );
              }

              if (!unit) {
                throw new Error(
                  `Unit utility pada item ke-${index + 1} wajib diisi.`
                );
              }

              return {
                itemType:
                  "UTILITY" as const,
                barangId: null,
                name,
                qty,
                unit,
              };
            }

            /*
             * STOCK:
             * item.barangId hanya dipakai sebagai referensi pencarian
             * ke `barangs`, yaitu daftar yang berasal dari
             * /api/master/barang.
             *
             * ID yang dikirim ke API diambil ulang dari Master Barang.id,
             * sehingga ID OutletStock atau ID object lain tidak ikut
             * tersimpan sebagai barangId recipe.
             */
            const selectedId =
              Number(
                item.barangId
              );

            if (
              !Number.isInteger(selectedId) ||
              selectedId <= 0
            ) {
              throw new Error(
                `Barang pada item ke-${index + 1} wajib dipilih.`
              );
            }

            const masterBarang =
              barangs.find(
                (candidate) =>
                  getMasterBarangId(
                    candidate
                  ) === selectedId
              );

            if (!masterBarang) {
              throw new Error(
                `Master Barang pada item ke-${index + 1} tidak ditemukan. Silakan pilih ulang barang dari daftar Master Barang.`
              );
            }

            const masterBarangId =
              getMasterBarangId(
                masterBarang
              );

            if (
              masterBarangId ===
              null
            ) {
              throw new Error(
                `ID Master Barang pada item ke-${index + 1} tidak valid.`
              );
            }

            const baseUnit =
              getBarangBaseUnit(
                masterBarang
              );

            if (!baseUnit) {
              throw new Error(
                `Base unit untuk ${masterBarang.name} belum dikonfigurasi.`
              );
            }

            return {
              itemType:
                "STOCK" as const,
              barangId:
                masterBarangId,
              name: null,
              qty,
              unit: baseUnit,
            };
          }
        );
    } catch (error: any) {
      return toast.error(
        error?.message ||
          "Data bahan BOM tidak valid"
      );
    }

    if (
      !normalizedItems.length
    ) {
      return toast.error(
        "Minimal satu komponen STOCK atau UTILITY harus diisi"
      );
    }

    /*
     * Final guard sebelum POST/PUT.
     * Setiap STOCK harus benar-benar memiliki ID yang ada
     * pada daftar Master Barang yang sedang digunakan UI.
     */
    for (
      let index = 0;
      index < normalizedItems.length;
      index += 1
    ) {
      const item =
        normalizedItems[index];

      if (
        item.itemType === "STOCK" &&
        (!Number.isInteger(
          Number(item.barangId)
        ) ||
          !barangs.some(
            (barang) =>
              getMasterBarangId(
                barang
              ) ===
              Number(
                item.barangId
              )
          ))
      ) {
        return toast.error(
          `ID Master Barang pada item ke-${index + 1} tidak valid.`
        );
      }
    }

    setSavingRecipe(true);

    try {
      const payload = {
        outletId:
          Number(
            selectedOutletId
          ),

        code:
          recipe.code.trim(),

        name:
          recipe.name.trim(),

        // Selalu Master Barang.id.
        outputBarangId,

        outputQty,

        notes:
          recipe.notes.trim(),

        items:
          normalizedItems,
      };

      const isEdit =
        editingRecipeId !==
        null;

      const url = isEdit
        ? `/api/manufacture/recipes/${editingRecipeId}`
        : "/api/manufacture/recipes";

      const method = isEdit
        ? "PUT"
        : "POST";

      const res =
        await fetch(url, {
          method,

          headers: {
            "Content-Type":
              "application/json",
          },

          body:
            JSON.stringify(
              payload
            ),
        });

      const data =
        await res.json();

      if (
        !res.ok ||
        !data.success
      ) {
        return toast.error(
          data.message ||
            (isEdit
              ? "Gagal mengubah BOM"
              : "Gagal menyimpan BOM")
        );
      }

      toast.success(
        isEdit
          ? "BOM berhasil diperbarui"
          : "BOM / resep berhasil disimpan"
      );

      setShowRecipe(false);

      resetRecipe();

      await load();
    } catch (error: any) {
      console.error(
        "SAVE RECIPE ERROR:",
        error
      );

      toast.error(
        error?.message ||
          (editingRecipeId !==
          null
            ? "Gagal mengubah BOM"
            : "Gagal menyimpan BOM")
      );
    } finally {
      setSavingRecipe(false);
    }
  }

  /* =========================================================
   * IMPORT BOM EXCEL
   *
   * HANYA ADMIN
   * ========================================================= */

  async function importBomExcel(
    file: File | undefined
  ) {
    if (!file) {
      return;
    }

    /*
     * SECURITY UI GUARD:
     * Hanya role ADMIN yang boleh
     * menjalankan import BOM.
     */
    if (!isAdmin) {
      toast.error(
        "Hanya ADMIN yang dapat mengimpor BOM"
      );
      return;
    }

    if (!selectedOutletId) {
      toast.error(
        "Pilih outlet terlebih dahulu sebelum import BOM"
      );
      return;
    }

    const allowedExtensions = [
      ".xlsx",
      ".xls",
      ".csv",
    ];

    const lowerName =
      file.name.toLowerCase();

    const validFile =
      allowedExtensions.some(
        (extension) =>
          lowerName.endsWith(
            extension
          )
      );

    if (!validFile) {
      toast.error(
        "File harus berformat Excel (.xlsx/.xls) atau CSV"
      );
      return;
    }

    const formData =
      new FormData();

    formData.append(
      "file",
      file
    );

    formData.append(
      "outletId",
      String(
        selectedOutletId
      )
    );

    setImportingBom(true);

    try {
      const res =
        await fetch(
          "/api/manufacture/recipes/import",
          {
            method: "POST",
            body: formData,
          }
        );

      const data =
        await res
          .json()
          .catch(
            () => ({})
          );

      if (
        !res.ok ||
        !data.success
      ) {
        throw new Error(
          data.message ||
            "Gagal mengimpor BOM dari Excel"
        );
      }

      toast.success(
        data.message ||
          "BOM berhasil diimpor dari Excel"
      );

      await load();
    } catch (error: any) {
      console.error(
        "IMPORT BOM EXCEL ERROR:",
        error
      );

      toast.error(
        error?.message ||
          "Gagal mengimpor BOM dari Excel"
      );
    } finally {
      setImportingBom(false);
    }
  }

  /* =========================================================
   * CREATE ORDER
   * ========================================================= */

  async function createOrder() {
    if (!selectedOutletId) return toast.error("Outlet wajib dipilih");
    if (!order.recipeId) return toast.error("BOM / resep wajib dipilih");

    /*
     * FORM menerima QTY HASIL PRODUKSI.
     * Backend ManufactureOrder.plannedQty menerima JUMLAH BATCH.
     *
     * Contoh BOM:
     *   1 batch = 39,92 kg hasil
     *   1 batch = 8,4 liter Monggo Jin Soy Sauce
     *
     * Request 39,92 kg => 39,92 / 39,92 = 1 batch
     * => kebutuhan Soy Sauce = 8,4 × 1 = 8,4 liter.
     *
     * Request 79,84 kg => 2 batch
     * => kebutuhan Soy Sauce = 8,4 × 2 = 16,8 liter.
     *
     * RecipeItem.qty sudah merupakan kebutuhan untuk 1 batch.
     * Jangan kalikan RecipeItem.qty dengan conversionRate di sini.
     */
    const requestedOutputQty = Number(order.plannedQty);

    if (!Number.isFinite(requestedOutputQty) || requestedOutputQty <= 0) {
      return toast.error("Qty hasil produksi tidak valid");
    }

    const selectedRecipe = recipes.find(
      (item) => String(item.id) === String(order.recipeId)
    );

    if (!selectedRecipe) {
      return toast.error("BOM / resep tidak ditemukan. Silakan pilih ulang.");
    }

    const outputPerBatch = Number(selectedRecipe.outputQty);

    if (!Number.isFinite(outputPerBatch) || outputPerBatch <= 0) {
      return toast.error("Hasil per Batch pada BOM tidak valid");
    }

    const batchQty = Number(
      (requestedOutputQty / outputPerBatch).toFixed(10)
    );

    if (!Number.isFinite(batchQty) || batchQty <= 0) {
      return toast.error("Jumlah batch hasil perhitungan tidak valid");
    }

    const totalOutput = batchQty * outputPerBatch;
    const tolerance = Math.max(0.0000001, Math.abs(requestedOutputQty) * 0.0000001);

    if (Math.abs(totalOutput - requestedOutputQty) > tolerance) {
      return toast.error("Qty hasil produksi tidak dapat dikonversi dengan BOM yang dipilih");
    }

    setSavingOrder(true);

    try {
      const res = await fetch("/api/manufacture/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...order,
          recipeId: Number(order.recipeId),
          // Tanggal produksi dikirim sesuai input pengguna (format YYYY-MM-DD).
          productionDate: order.productionDate,
          // Backend menerima multiplier BOM = jumlah batch.
          plannedQty: batchQty,
          outletId: Number(
            isOutletAdmin ? user?.outletId : selectedOutletId
          ),
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        return toast.error(data.message || "Gagal membuat order");
      }

      toast.success(
        `Order ${data.data?.number ?? ""} berhasil dibuat • Request ${formatNumber(
          requestedOutputQty
        )} ${getBarangBaseUnit(selectedRecipe.outputBarang)} = ${formatNumber(
          batchQty
        )} batch`
      );

      setShowOrder(false);
      setOrder({ recipeId: "", plannedQty: "", productionDate: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), note: "" });
      await load();
    } catch (error) {
      console.error("CREATE ORDER ERROR:", error);
      toast.error("Gagal membuat order produksi");
    } finally {
      setSavingOrder(false);
    }
  }


  /* =========================================================
   * COMPLETE
   * ========================================================= */

  async function complete(id: number) {
    const target = orders.find((x) => Number(x.id) === Number(id));
    if (!target) {
      toast.error("Order produksi tidak ditemukan");
      return;
    }

    const targetOutletId = target.outletId
      ? String(target.outletId)
      : selectedOutletId;

    if (
      isOutletAdmin &&
      Number(targetOutletId) !== Number(user?.outletId)
    ) {
      toast.error("Anda hanya dapat mengakses outlet milik sendiri");
      return;
    }

    if (!targetOutletId) {
      toast.error("Outlet produksi belum ditentukan");
      return;
    }

    if (loadedStockOutletId !== String(targetOutletId) || loadingOutletStock) {
      toast("Sedang memuat ketersediaan stok outlet. Silakan coba lagi sebentar.");
      if (!loadingOutletStock) void loadOutletStock(String(targetOutletId));
      return;
    }

    const targetRecipe = recipes.find(
      (recipe) =>
        (target.recipe?.id != null &&
          Number(recipe.id) === Number(target.recipe.id)) ||
        (recipe.name === target.recipe?.name &&
          Number(recipe.outputBarang?.id) ===
            Number(target.recipe?.outputBarang?.id))
    );
    const outputPerBatch = Number(
      target.recipe?.outputQty ?? targetRecipe?.outputQty ?? 0
    );

    if (!Number.isFinite(outputPerBatch) || outputPerBatch <= 0) {
      toast.error("Hasil per Batch pada BOM tidak ditemukan");
      return;
    }

    // Stok tidak dicek memakai angka BOM di sini. Pemakaian aktual
    // dimasukkan operator pada dialog dan divalidasi server terhadap stok outlet.

    const defaultProducedQty = normalizeQty(
      normalizeQty(target.plannedQty, 8) *
        normalizeQty(outputPerBatch, 8),
      4
    );
    const outletName =
      outlets.find((x) => String(x.id) === String(targetOutletId))?.name ??
      target.outlet?.name ??
      "Outlet";

    // Dialog React menghindari dialog browser yang dapat diblokir.
    setCompleteDialog({
      id: target.id,
      number: target.number,
      outletId: String(targetOutletId),
      outletName,
      outputUnit: getOrderOutputUnit(target),
      standardProducedQty: defaultProducedQty,
      // Isi otomatis dengan angka standar, tetapi tetap editable oleh operator.
      producedQty: String(defaultProducedQty),
      materials: (target.items || []).map((item) => {
        const itemType = item.itemType === "UTILITY" ? "UTILITY" : "STOCK";
        const barangId = item.barang?.id ? Number(item.barang.id) : null;
        return {
          itemId: Number(item.id || 0),
          barangId,
          itemType,
          name: item.barang?.name || item.name || "Bahan produksi",
          plannedQty: normalizeQty(item.plannedQty, 4),
          // Pemakaian aktual diawali angka standar BOM; operator boleh mengubahnya.
          actualQty: String(normalizeQty(item.plannedQty, 4)),
          availableQty: itemType === "STOCK" && barangId ? getOutletStock(barangId) : 0,
          unit: item.barang?.baseUnit || item.barang?.unit || item.unit || "",
        };
      }),
    });
  }

  async function confirmComplete() {
    if (!completeDialog || completingOrder) return;

    const parsedQty = Number(
      String(completeDialog.producedQty).trim().replace(",", ".")
    );
    const producedQty = normalizeQty(parsedQty, 4);

    if (!Number.isFinite(parsedQty) || parsedQty <= 0 || producedQty <= 0) {
      toast.error("Qty hasil produksi aktual harus lebih besar dari 0");
      return;
    }

    const materials = completeDialog.materials.map((item) => ({
      itemId: Number(item.itemId),
      actualQty: normalizeQty(String(item.actualQty).trim().replace(",", "."), 4),
    }));
    if (materials.some((item) => !Number.isInteger(item.itemId) || item.itemId <= 0 || !Number.isFinite(item.actualQty) || item.actualQty <= 0)) {
      toast.error("Isi pemakaian aktual semua bahan dengan angka lebih besar dari 0");
      return;
    }

    if (loadedStockOutletId !== String(completeDialog.outletId) || loadingOutletStock) {
      toast.error("Ketersediaan stok belum berhasil dimuat. Refresh stok outlet terlebih dahulu.");
      return;
    }

    const invalidStockReference = completeDialog.materials.find(
      (material) => material.itemType === "STOCK" && material.barangId == null
    );
    if (invalidStockReference) {
      toast.error(`Referensi Master Barang untuk ${invalidStockReference.name} tidak ditemukan. Periksa kembali BOM.`);
      return;
    }

    const stockShortage = completeDialog.materials.find((material) => {
      if (material.itemType !== "STOCK" || material.barangId == null) return false;
      const actual = materials.find((entry) => entry.itemId === material.itemId)?.actualQty ?? 0;
      return actual > getOutletStock(material.barangId);
    });
    if (stockShortage) {
      toast.error(`Stok ${stockShortage.name} tidak mencukupi. Tersedia ${formatNumber(getOutletStock(stockShortage.barangId as number))} ${stockShortage.unit}.`);
      return;
    }

    setCompletingOrder(true);
    try {
      const res = await fetch(
        `/api/manufacture/orders/${completeDialog.id}/complete`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            producedQty,
            materials,
            outletId: Number(completeDialog.outletId),
          }),
        }
      );
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        toast.error(
          data.message || `Gagal menyelesaikan produksi (${res.status})`
        );
        return;
      }

      toast.success("Produksi berhasil diselesaikan");
      const outletId = completeDialog.outletId;
      setCompleteDialog(null);
      await Promise.all([load(), loadOutletStock(outletId)]);
    } catch (error) {
      console.error("COMPLETE ORDER ERROR:", error);
      toast.error(
        error instanceof Error
          ? `Gagal menyelesaikan produksi: ${error.message}`
          : "Gagal menyelesaikan produksi"
      );
    } finally {
      setCompletingOrder(false);
    }
  }

  /* =========================================================
   * DELETE ORDER - ADMIN ONLY
   *
   * Hanya order yang BELUM SELESAI yang boleh dihapus.
   * COMPLETED dan CANCELLED tidak dapat dihapus dari UI.
   * ========================================================= */

  async function deleteOrder(id: number) {
    if (!isAdmin) {
      return toast.error(
        "Hanya ADMIN yang dapat menghapus order produksi"
      );
    }

    const target = orders.find(
      (item) => Number(item.id) === Number(id)
    );

    if (!target) {
      return toast.error(
        "Order produksi tidak ditemukan"
      );
    }

    const status = normalizeStatus(target.status);

    if (
      status === "COMPLETED" ||
      status === "CANCELLED"
    ) {
      return toast.error(
        "Order yang sudah selesai atau dibatalkan tidak dapat dihapus"
      );
    }

    const confirmed = window.confirm(
      `Hapus order produksi ${target.number}?\\n\\nOrder yang belum selesai akan dihapus permanen beserta detail ordernya. Tindakan ini tidak dapat dibatalkan.`
    );

    if (!confirmed) {
      return;
    }

    try {
      const res = await fetch(
        `/api/manufacture/orders/${id}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      const data = await res
        .json()
        .catch(() => ({}));

      if (!res.ok || !data.success) {
        return toast.error(
          data.message ||
            "Gagal menghapus order produksi"
        );
      }

      toast.success(
        `Order ${target.number} berhasil dihapus`
      );

      await load();
    } catch (error) {
      console.error(
        "DELETE ORDER ERROR:",
        error
      );

      toast.error(
        "Gagal menghapus order produksi"
      );
    }
  }

  /* =========================================================
   * DELETE BOM / RECIPE - ADMIN ONLY
   *
   * Delete dilakukan melalui endpoint DELETE.
   * Backend tetap wajib melakukan validasi relasi/order.
   * ========================================================= */

  async function deleteRecipe(id: number) {
    if (!isAdmin) {
      return toast.error(
        "Hanya ADMIN yang dapat menghapus BOM / resep"
      );
    }

    const target = recipes.find(
      (item) => Number(item.id) === Number(id)
    );

    if (!target) {
      return toast.error(
        "BOM / resep tidak ditemukan"
      );
    }

    const confirmed = window.confirm(
      `Hapus BOM / resep "${target.code} — ${target.name}"?\\n\\nBOM beserta komponennya akan dihapus permanen. Pastikan BOM tidak lagi digunakan oleh order produksi. Tindakan ini tidak dapat dibatalkan.`
    );

    if (!confirmed) {
      return;
    }

    try {
      const res = await fetch(
        `/api/manufacture/recipes/${id}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      const data = await res
        .json()
        .catch(() => ({}));

      if (!res.ok || !data.success) {
        return toast.error(
          data.message ||
            "Gagal menghapus BOM / resep"
        );
      }

      toast.success(
        `BOM ${target.code} berhasil dihapus`
      );

      if (
        String(order.recipeId) ===
        String(id)
      ) {
        setOrder((prev) => ({
          ...prev,
          recipeId: "",
        }));
      }

      await load();
    } catch (error) {
      console.error(
        "DELETE RECIPE ERROR:",
        error
      );

      toast.error(
        "Gagal menghapus BOM / resep"
      );
    }
  }

  /* =========================================================
   * OPEN NEW ORDER
   * ========================================================= */

  function openNewOrder() {
    if (!selectedOutletId) {
      toast.error(
        "Pilih outlet terlebih dahulu"
      );

      return;
    }

    setOrder({
      recipeId: "",
      plannedQty: "",
      productionDate: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10),
      note: "",
    });
    setOrderRecipeSearch("");
    setShowOrderRecipeOptions(false);

    setShowOrder(true);
  }

  /* =========================================================
   * REFRESH
   * ========================================================= */

  async function refreshAll() {
    await Promise.all([
      load(),

      selectedOutletId
        ? loadOutletStock(
            selectedOutletId
          )
        : Promise.resolve(),
    ]);
  }

  /* =========================================================
   * DETAIL ORDER, PDF, WHATSAPP
   * Hanya memakai order COMPLETED yang dapat diakses user.
   * ========================================================= */

  const completedOrderRows = useMemo(
    () => scopedOrders
      .filter((item) => {
        if (normalizeStatus(item.status) !== "COMPLETED") return false;
        const productionDate = String(item.productionDate ?? "").slice(0, 10);
        if (orderDateFrom && productionDate < orderDateFrom) return false;
        if (orderDateTo && productionDate > orderDateTo) return false;
        return true;
      })
      .sort((a, b) => {
        const dateDiff = new Date(b.productionDate).getTime() - new Date(a.productionDate).getTime();
        return (Number.isFinite(dateDiff) ? dateDiff : 0) || String(b.number).localeCompare(String(a.number));
      }),
    [scopedOrders, orderDateFrom, orderDateTo]
  );

  function getOrderOutputUnit(item: Order) {
    return item.recipe?.outputBarang?.baseUnit || item.recipe?.outputBarang?.unit || "unit";
  }

  function getOrderPlannedOutput(item: Order) {
    const recipeMatch = recipes.find((recipe) =>
      (item.recipe?.id != null && Number(recipe.id) === Number(item.recipe.id)) ||
      (recipe.name === item.recipe?.name && Number(recipe.outputBarang?.id) === Number(item.recipe?.outputBarang?.id))
    );
    const outputPerBatch = Number(item.recipe?.outputQty ?? recipeMatch?.outputQty ?? 0);
    return normalizeQty(
      normalizeQty(item.plannedQty, 8) *
        (Number.isFinite(outputPerBatch) ? normalizeQty(outputPerBatch, 8) : 0),
      4
    );
  }

  type MaterialReportRow = {
    name: string;
    plannedQty: number;
    actualQty: number | null;
    unit: string;
    source: "ACTUAL" | "BOM_ESTIMATE";
  };

  function getOrderMaterials(item: Order): MaterialReportRow[] {
    const recordedItems = Array.isArray(item.items) ? item.items : [];
    if (recordedItems.length) {
      return recordedItems.map((material) => ({
        name: material.barang?.name || material.name || "Bahan tidak tersedia",
        plannedQty: Number(material.plannedQty ?? 0),
        actualQty: material.actualQty != null && Number.isFinite(Number(material.actualQty)) ? Number(material.actualQty) : null,
        unit: material.barang?.baseUnit || material.barang?.unit || material.unit || "-",
        source: "ACTUAL" as const,
      }));
    }

    // Jika API order belum mengembalikan snapshot bahan, tampilkan BOM sebagai estimasi.
    // Jangan mengklaim nilai BOM sebagai pemakaian aktual.
    const recipe = recipes.find((candidate) =>
      (item.recipe?.id != null && Number(candidate.id) === Number(item.recipe.id)) ||
      (candidate.name === item.recipe?.name && Number(candidate.outputBarang?.id) === Number(item.recipe?.outputBarang?.id))
    );
    if (!recipe?.items?.length) return [];
    const batches = Number(item.plannedQty || 0);
    return recipe.items.map((material) => ({
      name: material.itemType === "UTILITY" ? (material.name || "Utility") : (material.barang?.name || "Bahan tidak tersedia"),
      plannedQty: Number(material.qty || 0) * batches,
      actualQty: null,
      unit: material.unit || material.barang?.baseUnit || material.barang?.unit || "-",
      source: "BOM_ESTIMATE" as const,
    }));
  }

  function getOrderOutletName(item: Order) {
    return item.outlet?.name || outlets.find((x) => Number(x.id) === Number(item.outletId))?.name || (item.outletId ? `Outlet ${item.outletId}` : "Outlet belum ditentukan");
  }

  function buildCompletedOrdersMessage() {
    const now = new Date().toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" });
    const grouped = new Map<string, Order[]>();
    completedOrderRows.forEach((item) => {
      const outletName = getOrderOutletName(item);
      grouped.set(outletName, [...(grouped.get(outletName) || []), item]);
    });

    const lines = [
      "*LAPORAN ORDER PRODUKSI SELESAI*",
      "*PT. MITRA GARAM BOGATAMA · MGB ERP*",
      `Dibuat: ${now} WIB`,
      "━━━━━━━━━━━━━━━━━━━━",
      `Total order selesai: *${completedOrderRows.length} order*`,
      "Rincian bahan ditampilkan dari data pemakaian order. Jika pemakaian aktual belum tersedia, angka ditandai sebagai estimasi BOM.",
      "",
    ];

    if (!grouped.size) lines.push("Belum ada order produksi selesai pada data yang dapat diakses.");
    let groupNo = 0;
    for (const [outletName, items] of grouped) {
      groupNo += 1;
      lines.push(`*${groupNo}. OUTLET ${outletName.toUpperCase()}*`, "────────────────────");
      items.forEach((item, index) => {
        const materials = getOrderMaterials(item);
        lines.push(
          `*${groupNo}.${index + 1} ${item.number}*`,
          `Produk hasil: *${item.recipe?.outputBarang?.name || item.recipe?.name || "Produk"}*`,
          `Hasil aktual: *${formatNumber(item.producedQty)} ${getOrderOutputUnit(item)}*`,
          `Rencana hasil: ${formatNumber(getOrderPlannedOutput(item))} ${getOrderOutputUnit(item)}`,
          `Tanggal produksi: ${formatDate(item.productionDate)}`,
          `BOM / resep: ${item.recipe?.name || "-"}`,
          "Bahan yang digunakan / direncanakan:"
        );
        if (!materials.length) {
          lines.push("  • Rincian bahan tidak tersedia dari API order maupun BOM.");
        } else {
          materials.forEach((material, materialIndex) => {
            const used = material.actualQty == null ? "belum tercatat" : `${formatNumber(material.actualQty)} ${material.unit}`;
            const prefix = material.source === "BOM_ESTIMATE" ? "ESTIMASI BOM" : "Pemakaian";
            lines.push(`  ${materialIndex + 1}. ${material.name}`, `     Rencana: ${formatNumber(material.plannedQty)} ${material.unit} | ${prefix}: ${used}`);
          });
          if (materials.some((material) => material.source === "BOM_ESTIMATE")) {
            lines.push("  _Catatan: rincian bahan di atas adalah estimasi berdasarkan BOM, bukan catatan pemakaian aktual._");
          }
        }
        lines.push("");
      });
      lines.push("");
    }
    lines.push("━━━━━━━━━━━━━━━━━━━━", "Laporan internal MGB ERP.", "Mohon verifikasi angka pemakaian aktual apabila sistem belum menyimpan rincian bahan pada order.");
    return lines.join("\n");
  }

  async function copyCompletedOrdersMessage() {
    if (!completedOrderRows.length) {
      toast.error("Belum ada order produksi selesai untuk dibagikan");
      return;
    }
    try {
      await navigator.clipboard.writeText(buildCompletedOrdersMessage());
      toast.success("Pesan WhatsApp order selesai berhasil disalin");
    } catch (error) {
      console.error("COPY WHATSAPP MESSAGE ERROR:", error);
      toast.error("Gagal menyalin pesan. Pastikan akses clipboard diizinkan browser.");
    }
  }

  function openCompletedOrdersWhatsApp() {
    if (!completedOrderRows.length) {
      toast.error("Belum ada order produksi selesai untuk dibagikan");
      return;
    }
    const url = `https://web.whatsapp.com/send?text=${encodeURIComponent(buildCompletedOrdersMessage())}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function downloadCompletedOrdersPdf() {
    if (!completedOrderRows.length) {
      toast.error("Belum ada order produksi selesai untuk diekspor");
      return;
    }
    setExportingPdf(true);
    try {
      const jsPDFModule: any = await import("jspdf");
      const autoTableModule: any = await import("jspdf-autotable");
      const JsPDF = jsPDFModule.default;
      const doc: any = new JsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const autoTable = autoTableModule.default || autoTableModule.autoTable;
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const generatedAt = new Date().toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });
      doc.setFillColor(12, 31, 27);
      doc.rect(0, 0, pageWidth, 36, "F");
      doc.setFillColor(40, 103, 78);
      doc.rect(0, 34, pageWidth, 2, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(17);
      doc.text("LAPORAN ORDER PRODUKSI SELESAI", 14, 14);
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.text("PT. MITRA GARAM BOGATAMA  |  MGB ERP", 14, 21);
      doc.setTextColor(204, 226, 214);
      doc.text(`Dicetak ${generatedAt} WIB`, 14, 28);
      doc.setTextColor(34, 55, 46);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text(`Ringkasan: ${completedOrderRows.length} order selesai`, 14, 44);
      const actualMaterialsCount = completedOrderRows.reduce((sum, item) => sum + getOrderMaterials(item).filter((material) => material.source === "ACTUAL").length, 0);
      const estimatedMaterialsCount = completedOrderRows.reduce((sum, item) => sum + getOrderMaterials(item).filter((material) => material.source === "BOM_ESTIMATE").length, 0);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(95, 112, 102);
      doc.text(`Komponen pemakaian tercatat: ${actualMaterialsCount}  |  Komponen estimasi BOM: ${estimatedMaterialsCount}`, 14, 50);

      const rows: string[][] = [];
      completedOrderRows.forEach((item, index) => {
        const outlet = getOrderOutletName(item);
        const product = item.recipe?.outputBarang?.name || item.recipe?.name || "-";
        const materials = getOrderMaterials(item);
        if (!materials.length) {
          rows.push([
            String(index + 1), item.number || "-", outlet, formatDate(item.productionDate), product,
            `${formatNumber(getOrderPlannedOutput(item))} ${getOrderOutputUnit(item)}`,
            `${formatNumber(item.producedQty)} ${getOrderOutputUnit(item)}`,
            "Rincian bahan tidak tersedia", "-", "-", "Tidak tersedia",
          ]);
          return;
        }
        materials.forEach((material, materialIndex) => {
          rows.push([
            materialIndex === 0 ? String(index + 1) : "",
            materialIndex === 0 ? (item.number || "-") : "",
            materialIndex === 0 ? outlet : "",
            materialIndex === 0 ? formatDate(item.productionDate) : "",
            materialIndex === 0 ? product : "",
            materialIndex === 0 ? `${formatNumber(getOrderPlannedOutput(item))} ${getOrderOutputUnit(item)}` : "",
            materialIndex === 0 ? `${formatNumber(item.producedQty)} ${getOrderOutputUnit(item)}` : "",
            material.name,
            `${formatNumber(material.plannedQty)} ${material.unit}`,
            material.actualQty == null ? "Belum tercatat" : `${formatNumber(material.actualQty)} ${material.unit}`,
            material.source === "ACTUAL" ? "Pemakaian tercatat" : "Estimasi BOM",
          ]);
        });
      });

      autoTable(doc, {
        startY: 56,
        head: [["No", "Nomor Order", "Outlet", "Tanggal", "Produk Hasil", "Rencana Hasil", "Hasil Aktual", "Item Bahan / Utility", "Rencana Bahan", "Pemakaian Aktual", "Sumber Data"]],
        body: rows,
        theme: "grid",
        // Kunci lebar tabel ke area cetak A4 landscape:
        // A4 landscape = 297 mm; margin kiri 10 mm + kanan 10 mm.
        // Area tabel = 277 mm, sehingga tepi kiri dan kanan simetris.
        tableWidth: pageWidth - 20,
        margin: { left: 10, right: 10, bottom: 15 },
        styles: { font: "helvetica", fontSize: 7, cellPadding: 2.2, textColor: [43, 57, 50], lineColor: [219, 230, 223], lineWidth: 0.15, overflow: "linebreak", valign: "middle" },
        headStyles: { fillColor: [25, 67, 52], textColor: [255, 255, 255], fontStyle: "bold", halign: "left" },
        alternateRowStyles: { fillColor: [246, 249, 247] },
        // Total lebar kolom = 277 mm, sama persis dengan area cetak.
        // Mencegah tabel berhenti lebih cepat di kanan atau tampak tidak simetris.
        columnStyles: {
          0: { cellWidth: 9 },
          1: { cellWidth: 26 },
          2: { cellWidth: 27 },
          3: { cellWidth: 21 },
          4: { cellWidth: 30 },
          5: { cellWidth: 25 },
          6: { cellWidth: 25 },
          7: { cellWidth: 39 },
          8: { cellWidth: 25 },
          9: { cellWidth: 27 },
          10: { cellWidth: 23 },
        },
        didParseCell: (data: any) => {
          if (data.section === "body" && data.column.index === 10 && String(data.cell.raw).includes("Estimasi")) {
            data.cell.styles.textColor = [153, 100, 28];
          }
        },
        didDrawPage: () => {
          doc.setFontSize(7.5);
          doc.setTextColor(112, 126, 117);
          doc.text("Dokumen internal • MGB ERP • Rincian bahan dibedakan antara aktual dan estimasi BOM", 10, pageHeight - 7);
          doc.text(`Halaman ${doc.internal.getNumberOfPages()}`, pageWidth - 10, pageHeight - 7, { align: "right" });
        },
      });
      const stamp = new Date().toISOString().slice(0, 10);
      doc.save(`MGB-Laporan-Order-Produksi-Selesai-Rinci-${stamp}.pdf`);
      toast.success("PDF rinci order dan bahan produksi berhasil dibuat");
    } catch (error) {
      console.error("EXPORT COMPLETED ORDERS PDF ERROR:", error);
      toast.error("Gagal membuat PDF. Pastikan paket jspdf dan jspdf-autotable sudah terpasang.");
    } finally {
      setExportingPdf(false);
    }
  }

  async function downloadRecipeReceipt(selectedRecipe: Recipe) {
    if (!selectedRecipe) return;

    setExportingRecipeId(selectedRecipe.id);
    try {
      const jsPDFModule: any = await import("jspdf");
      const autoTableModule: any = await import("jspdf-autotable");
      const JsPDF = jsPDFModule.default;
      const autoTable = autoTableModule.default || autoTableModule.autoTable;

      const items = Array.isArray(selectedRecipe.items) ? selectedRecipe.items : [];
      const outletName =
        outlets.find((item) => Number(item.id) === Number(selectedOutletId))?.name ||
        user?.outlet?.name ||
        "Semua Outlet";
      const outputBarang = selectedRecipe.outputBarang;
      const outputUnit = getBarangBaseUnit(outputBarang) || getBarangPurchaseUnit(outputBarang) || "";
      const generatedAt = new Date().toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta",
      });

      // Struk thermal 80 mm. Tinggi dihitung mengikuti jumlah komponen
      // agar seluruh bahan tetap berada dalam satu dokumen yang utuh.
      const pageWidth = 80;
      const estimatedHeight = Math.max(150, 112 + items.length * 12);
      const doc: any = new JsPDF({
        orientation: "portrait",
        unit: "mm",
        format: [pageWidth, estimatedHeight],
        compress: true,
      });

      const centerX = pageWidth / 2;
      const left = 5;
      const right = pageWidth - 5;
      const line = (y: number) => {
        doc.setDrawColor(190, 204, 196);
        doc.setLineWidth(0.2);
        doc.setLineDashPattern([1, 1], 0);
        doc.line(left, y, right, y);
        doc.setLineDashPattern([], 0);
      };

      doc.setFillColor(18, 48, 39);
      doc.roundedRect(3, 3, pageWidth - 6, 27, 2, 2, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text("MGB INVENTORY", centerX, 11, { align: "center" });
      doc.setFontSize(7);
      doc.setFont("helvetica", "normal");
      doc.text("PT. MITRA GARAM BOGATAMA", centerX, 16, { align: "center" });
      doc.setTextColor(211, 231, 220);
      doc.setFontSize(6);
      doc.text("BILL OF MATERIALS  •  RECIPE", centerX, 23, { align: "center" });

      let y = 37;
      doc.setTextColor(35, 58, 48);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text("STRUK BOM / RESEP", centerX, y, { align: "center" });
      y += 6;
      line(y);
      y += 6;

      const labelValue = (label: string, value: string, valueBold = false) => {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(111, 127, 117);
        doc.text(label, left, y);
        doc.setFont("helvetica", valueBold ? "bold" : "normal");
        doc.setFontSize(7);
        doc.setTextColor(39, 62, 51);
        const lines = doc.splitTextToSize(value || "-", 43);
        doc.text(lines, right, y, { align: "right" });
        y += Math.max(5, lines.length * 3.3);
      };

      labelValue("KODE BOM", selectedRecipe.code || "-", true);
      labelValue("NAMA RESEP", selectedRecipe.name || "-", true);
      labelValue("OUTLET", outletName);
      labelValue("DICETAK", `${generatedAt} WIB`);
      y += 1;
      line(y);
      y += 6;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(57, 103, 81);
      doc.text("PRODUK HASIL", left, y);
      y += 5;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(35, 58, 48);
      const outputNameLines = doc.splitTextToSize(outputBarang?.name || "-", 68);
      doc.text(outputNameLines, left, y);
      y += outputNameLines.length * 3.8 + 1;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(78, 96, 85);
      doc.text(
        `Hasil per batch: ${formatNumber(selectedRecipe.outputQty)} ${outputUnit}`.trim(),
        left,
        y
      );
      y += 6;
      line(y);
      y += 5;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(35, 58, 48);
      doc.text(`DAFTAR KOMPONEN (${items.length})`, left, y);
      y += 2;

      const rows = items.map((item, index) => {
        const isUtility = item.itemType === "UTILITY";
        const name = isUtility
          ? item.name || "Utility"
          : item.barang?.name || item.name || "Barang tidak ditemukan";
        const code = !isUtility && item.barang?.code ? item.barang.code : isUtility ? "UTILITY / NON-STOCK" : "STOCK";
        const unit = item.unit || getBarangBaseUnit(item.barang) || getBarangPurchaseUnit(item.barang);
        return [
          `${index + 1}. ${name}\n${code}`,
          `${formatNumber(item.qty)} ${unit}`.trim(),
        ];
      });

      autoTable(doc, {
        startY: y,
        head: [["BAHAN / UTILITY", "QTY / BATCH"]],
        body: rows.length ? rows : [["Belum ada komponen", "-"]],
        theme: "plain",
        tableWidth: pageWidth - 10,
        margin: { left, right: 5 },
        styles: {
          font: "helvetica",
          fontSize: 6.5,
          cellPadding: { top: 2.5, right: 1, bottom: 2.5, left: 1 },
          textColor: [47, 66, 55],
          lineColor: [220, 229, 222],
          lineWidth: 0.15,
          overflow: "linebreak",
          valign: "middle",
        },
        headStyles: {
          fillColor: [232, 242, 236],
          textColor: [42, 91, 68],
          fontStyle: "bold",
          fontSize: 6,
        },
        columnStyles: {
          0: { cellWidth: 48 },
          1: { cellWidth: 22, halign: "right", fontStyle: "bold" },
        },
        alternateRowStyles: { fillColor: [248, 251, 249] },
      });

      y = (doc.lastAutoTable?.finalY || y + 10) + 7;
      line(y);
      y += 6;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.5);
      doc.setTextColor(47, 83, 64);
      doc.text("CATATAN", centerX, y, { align: "center" });
      y += 4;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6);
      doc.setTextColor(112, 126, 116);
      doc.text("Qty bahan merupakan kebutuhan untuk 1 batch resep.", centerX, y, { align: "center" });
      y += 4;
      doc.text("Dokumen internal • MGB ERP", centerX, y, { align: "center" });
      y += 4;
      doc.setFont("helvetica", "bold");
      doc.setTextColor(44, 87, 65);
      doc.text("TERIMA KASIH", centerX, y, { align: "center" });

      const safeCode = String(selectedRecipe.code || "BOM").replace(/[^a-zA-Z0-9-_]/g, "-");
      doc.save(`MGB-Struk-BOM-${safeCode}.pdf`);
      toast.success("Struk BOM / resep berhasil diunduh");
    } catch (error) {
      console.error("DOWNLOAD RECIPE RECEIPT ERROR:", error);
      toast.error("Gagal membuat struk BOM. Pastikan jspdf dan jspdf-autotable sudah terpasang.");
    } finally {
      setExportingRecipeId(null);
    }
  }

  /* =========================================================
   * RENDER
   * ========================================================= */

  return (
    <div className="mgb-manufacture-page min-h-screen bg-[var(--erp-panel-tone-f6f5f7)] text-[#2E2734] transition-colors duration-300 dark:bg-[#0B1220] dark:text-slate-100">
      <style jsx global>{`
        .dark .mgb-manufacture-page { background-color: #0b1220 !important; color: #e5edf5 !important; color-scheme: dark; }
        .dark .mgb-manufacture-page [class*="bg-card"],
        .dark .mgb-manufacture-page [class*="bg-[#FB"],
        .dark .mgb-manufacture-page [class*="bg-[#FA"],
        .dark .mgb-manufacture-page [class*="bg-[#F8"],
        .dark .mgb-manufacture-page [class*="bg-[#F7"],
        .dark .mgb-manufacture-page [class*="bg-[#F5"],
        .dark .mgb-manufacture-page [class*="bg-[#F4"],
        .dark .mgb-manufacture-page [class*="bg-[#EFF"],
        .dark .mgb-manufacture-page [class*="bg-[#EAF"],
        .dark .mgb-manufacture-page [class*="bg-[#E2"],
        .dark .mgb-manufacture-page [class*="bg-[#D"] { background-color: #151f2e !important; }
        .dark .mgb-manufacture-page [class*="border-[#D"],
        .dark .mgb-manufacture-page [class*="border-[#E"],
        .dark .mgb-manufacture-page [class*="border-white"] { border-color: #2b394b !important; }
        .dark .mgb-manufacture-page [class*="text-[#2"],
        .dark .mgb-manufacture-page [class*="text-[#3"],
        .dark .mgb-manufacture-page [class*="text-[#4"],
        .dark .mgb-manufacture-page [class*="text-[#5"],
        .dark .mgb-manufacture-page [class*="text-[#6"],
        .dark .mgb-manufacture-page [class*="text-[#7"],
        .dark .mgb-manufacture-page [class*="text-[#8"] { color: #d3deea !important; }
        .dark .mgb-manufacture-page input,
        .dark .mgb-manufacture-page select,
        .dark .mgb-manufacture-page textarea { background-color: #111b29 !important; color: #f1f5f9 !important; border-color: #3a4a5e !important; }
        .dark .mgb-manufacture-page option { background: #111b29; color: #f1f5f9; }
        .dark .mgb-manufacture-page table thead { background-color: #111b29 !important; }
        .dark .mgb-manufacture-page table tbody tr { border-color: #2b394b !important; }
        .dark .mgb-manufacture-page table tbody tr:hover { background-color: #1c2939 !important; }
        .dark .mgb-manufacture-page [role="dialog"] { background-color: #111b29; color: #e5edf5; border-color: #334155; }
        .dark .mgb-manufacture-page [role="dialog"] header { color: #fff; }
        .dark .mgb-manufacture-page [role="dialog"] footer { background-color: #111b29 !important; border-color: #334155 !important; }
        .dark .mgb-manufacture-page button:focus-visible,
        .dark .mgb-manufacture-page input:focus-visible,
        .dark .mgb-manufacture-page select:focus-visible { outline: 2px solid #6ee7b7; outline-offset: 2px; }
        .dark .mgb-manufacture-page [class*="shadow-"] { --tw-shadow-color: rgb(0 0 0 / 0.22); }
        .dark .mgb-manufacture-page [class*="from-white"],
        .dark .mgb-manufacture-page [class*="to-white"],
        .dark .mgb-manufacture-page [class*="from-[#FB"],
        .dark .mgb-manufacture-page [class*="to-[#F"] { --tw-gradient-from: #151f2e var(--tw-gradient-from-position) !important; --tw-gradient-to: rgb(21 31 46 / 0) var(--tw-gradient-to-position) !important; }
        .dark .mgb-manufacture-page [class*="hover:bg-[#F"]:hover { background-color: #243247 !important; }
        .dark .mgb-manufacture-page input::placeholder,
        .dark .mgb-manufacture-page textarea::placeholder { color: #94a3b8 !important; }
        .dark .mgb-manufacture-page label { color: inherit; }
      `}</style>
      {/* TOP ACCENT */}
      <div className="h-1 w-full bg-gradient-to-r from-[var(--erp-tone-4d395c)] via-[var(--erp-tone-8d6486)] to-[#C89A52]" />

      <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8 xl:px-10">
        {/* ===================================================
            HEADER
           =================================================== */}

        <section className="relative mb-7 overflow-hidden rounded-[28px] border border-[var(--erp-tone-e2dee5)] bg-card shadow-[0_18px_55px_rgba(35,56,47,0.07)] dark:border-slate-700 dark:bg-slate-900">
          <div className="absolute right-0 top-0 h-48 w-48 rounded-full bg-[var(--erp-panel-tone-efedf0)] blur-3xl dark:bg-slate-800" />
          <div className="absolute bottom-0 left-1/3 h-24 w-24 rounded-full bg-[#F4EBDD] blur-3xl dark:bg-slate-800" />

          <div className="relative flex flex-col gap-6 p-6 lg:flex-row lg:items-center lg:justify-between lg:p-8">
            <div className="flex min-w-0 items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--erp-tone-4a3957)] to-[var(--erp-tone-886082)] text-white shadow-lg shadow-[#4A3957]/20">
                <Factory size={27} />
              </div>

              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--erp-panel-tone-efedf0)] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#6F4368] dark:bg-slate-800 dark:text-slate-200">
                    <Sparkles size={12} />
                    Production Center
                  </span>

                  {isManufactureStaff && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--erp-tone-e5e3e7)] bg-card px-3 py-1 text-[11px] font-semibold text-[#746672] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      <ClipboardCheck
                        size={12}
                      />
                      Staff Manufacture
                    </span>
                  )}

                  {selectedOutlet && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--erp-tone-e5e3e7)] bg-card px-3 py-1 text-[11px] font-semibold text-[#746672] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      <Store size={12} />
                      {selectedOutlet.code
                        ? `${selectedOutlet.code} · `
                        : ""}
                      {selectedOutlet.name}
                    </span>
                  )}
                </div>

                <h1 className="text-2xl font-black tracking-tight text-[#33293A] sm:text-3xl dark:text-slate-200">
                  Manufacture
                </h1>

                <p className="mt-2 max-w-2xl text-sm leading-6 text-[#80747E] dark:text-slate-200">
                  Kelola BOM, rencana produksi,
                  pemakaian bahan baku, utility,
                  dan hasil produksi secara
                  terintegrasi dengan stock outlet.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={
                  refreshAll
                }
                disabled={
                  loading ||
                  loadingOutletStock
                }
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-dfdce2)] bg-card px-3.5 py-2.5 text-sm font-bold text-[#574C60] shadow-sm transition hover:border-[#BDD2C8] hover:bg-[var(--erp-panel-tone-f9f8f9)] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700"
              >
                <RefreshCw
                  size={16}
                  className={
                    loading ||
                    loadingOutletStock
                      ? "animate-spin"
                      : ""
                  }
                />
                Refresh
              </button>

              {!isStaffOutlet && (
                <button
                  type="button"
                  onClick={openNewRecipe}
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-d8d3dc)] bg-card px-4 py-2.5 text-sm font-bold text-[#483954] shadow-sm transition hover:-translate-y-0.5 hover:bg-[var(--erp-panel-tone-f7f6f8)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Plus size={17} />
                  Buat BOM
                </button>
              )}

              <button
                type="button"
                onClick={
                  openNewOrder
                }
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[var(--erp-tone-4a3957)] to-[var(--erp-tone-7b5375)] px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-[#4A3957]/20 transition hover:-translate-y-0.5 hover:shadow-xl"
              >
                <Plus size={17} />
                Order Produksi
              </button>
            </div>
          </div>
        </section>

        {/* ===================================================
            OUTLET SELECTOR
           =================================================== */}

        {isCentralAdmin && (
          <section className="mb-6 overflow-hidden rounded-[22px] border border-[var(--erp-tone-e2dee5)] bg-card shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[#6E4267] dark:bg-slate-800 dark:text-slate-200">
                  <Store size={20} />
                </div>

                <div>
                  <div className="text-[10px] font-black uppercase tracking-[0.15em] text-[#8A9992] dark:text-slate-200">
                    Production Outlet
                  </div>

                  <div className="mt-0.5 text-sm font-bold text-[#392E42] dark:text-slate-200">
                    Pilih outlet untuk melihat dokumen dan stock
                  </div>
                </div>
              </div>

              <div className="relative w-full lg:max-w-[420px]">
                <select
                  value={
                    selectedOutletId
                  }
                  onChange={(e) =>
                    setSelectedOutletId(
                      e.target.value
                    )
                  }
                  className="w-full appearance-none rounded-xl border border-[var(--erp-tone-dddae0)] bg-[#FBFCFB] px-4 py-3 pr-10 text-sm font-bold text-[#392E42] outline-none transition focus:border-[var(--erp-tone-886082)] focus:ring-4 focus:ring-[var(--erp-tone-886082)]/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-emerald-500"
                >
                  <option value="">
                    Pilih Outlet
                  </option>

                  {outlets.map(
                    (outlet) => (
                      <option
                        key={
                          outlet.id
                        }
                        value={
                          outlet.id
                        }
                      >
                        {outlet.code
                          ? `${outlet.code} — `
                          : ""}
                        {
                          outlet.name
                        }
                      </option>
                    )
                  )}
                </select>

                <ChevronDown
                  size={17}
                  className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#819089] dark:text-slate-200"
                />
              </div>
            </div>

            {selectedOutletId && (
              <div className="flex flex-wrap items-center gap-3 border-t border-[var(--erp-tone-f0eef1)] bg-[#FBFBFB] px-5 py-3 dark:border-slate-700 dark:bg-slate-800">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--erp-panel-tone-efedf0)] px-2.5 py-1.5 text-xs font-bold text-[#6F4468] dark:bg-slate-800 dark:text-slate-200">
                  <CircleDot
                    size={11}
                    className="fill-current"
                  />
                  Outlet aktif
                </span>

                <span className="text-xs font-semibold text-[#655462] dark:text-slate-200">
                  {selectedOutlet?.name ??
                    `Outlet ${selectedOutletId}`}
                </span>

                <span className="h-1 w-1 rounded-full bg-[#B6C4BD] dark:bg-slate-800" />

                {loadingOutletStock ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#7D8B85] dark:text-slate-200">
                    <Loader2
                      size={13}
                      className="animate-spin"
                    />
                    Membaca stock...
                  </span>
                ) : (
                  <span className="text-xs text-[#7D8B85] dark:text-slate-200">
                    {
                      outletStocks.length
                    }{" "}
                    item stock
                    terdaftar
                  </span>
                )}
              </div>
            )}
          </section>
        )}

        {/* ===================================================
            SUMMARY
           =================================================== */}

        <section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            icon={
              <ClipboardList size={20} />
            }
            label="Total Order"
            value={
              scopedOrders.length
            }
            description="Semua order produksi"
          />

          <SummaryCard
            icon={
              <Clock3 size={20} />
            }
            label="Berjalan"
            value={
              pendingOrders
            }
            description="Menunggu penyelesaian"
            accent="amber"
          />

          <SummaryCard
            icon={
              <PackageCheck size={20} />
            }
            label="Selesai"
            value={
              completedOrders
            }
            description="Produksi completed"
            accent="green"
          />

          <SummaryCard
            icon={
              <AlertCircle size={20} />
            }
            label="Dibatalkan"
            value={
              cancelledOrders
            }
            description="Order cancelled"
            accent="red"
          />
        </section>

        {/* ===================================================
            NAVIGATION
           =================================================== */}

        <section className="mb-5 flex flex-col gap-3 rounded-[22px] border border-[var(--erp-tone-e2dee5)] bg-card p-2 shadow-sm sm:flex-row dark:border-slate-700 dark:bg-slate-900">
          <Link
            href="/manufacture/cutting"
            className="flex items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-443252)] px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[var(--erp-tone-372942)] dark:hover:bg-slate-700"
          >
            <Scissors size={17} />
            Cutting Process
          </Link>
          <button
            type="button"
            onClick={() =>
              setTab("orders")
            }
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${
              tab === "orders"
                ? "bg-[var(--erp-panel-tone-efedf0)] text-[#4D395C] shadow-sm"
                : "text-[#7A8982] hover:bg-[var(--erp-panel-tone-f9f8f9)] hover:text-[#574C60]"
            }`}
          >
            <ClipboardList size={17} />
            Order Produksi

            <span
              className={`rounded-full px-2 py-0.5 text-[10px] ${
                tab === "orders"
                  ? "bg-card text-[#6E4267]"
                  : "bg-[var(--erp-panel-tone-f3f2f3)] text-[#84918B]"
              }`}
            >
              {
                scopedOrders.length
              }
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              setTab("recipes")
            }
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${
              tab === "recipes"
                ? "bg-[var(--erp-panel-tone-efedf0)] text-[#4D395C] shadow-sm"
                : "text-[#7A8982] hover:bg-[var(--erp-panel-tone-f9f8f9)] hover:text-[#574C60]"
            }`}
          >
            <Layers3 size={17} />
            BOM / Resep

            <span
              className={`rounded-full px-2 py-0.5 text-[10px] ${
                tab === "recipes"
                  ? "bg-card text-[#6E4267]"
                  : "bg-[var(--erp-panel-tone-f3f2f3)] text-[#84918B]"
              }`}
            >
              {
                recipes.length
              }
            </span>
          </button>

          <button
            type="button"
            onClick={
              refreshAll
            }
            disabled={
              loading ||
              loadingOutletStock
            }
            className="hidden rounded-xl px-3 py-3 text-[#71576D] transition hover:bg-[var(--erp-panel-tone-f6f5f7)] disabled:opacity-50 sm:block dark:text-slate-200 dark:hover:bg-slate-700"
            title="Refresh data"
          >
            <RefreshCw
              size={17}
              className={
                loading ||
                loadingOutletStock
                  ? "animate-spin"
                  : ""
              }
            />
          </button>
        </section>

        {/* ===================================================
            ORDERS
           =================================================== */}

        {tab === "orders" && (
          <section className="overflow-hidden rounded-[24px] border border-[var(--erp-tone-e2dee5)] bg-card shadow-[0_12px_35px_rgba(35,56,47,0.05)] dark:border-slate-700 dark:bg-slate-900">
            <div className="border-b border-[var(--erp-tone-edebef)] p-5 lg:p-6 dark:border-slate-700">
              <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[#6F4368] dark:bg-slate-800 dark:text-slate-200">
                    <ClipboardList size={19} />
                  </div>

                  <div>
                    <h2 className="font-black text-[#392E42] dark:text-slate-200">
                      Order Produksi
                    </h2>

                    <p className="mt-0.5 text-xs text-[#84918B] dark:text-slate-200">
                      Monitoring pekerjaan produksi
                      dan status penyelesaiannya.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative min-w-0 sm:w-[280px]">
                    <Search
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#97A59F] dark:text-slate-200"
                    />

                    <input
                      value={
                        orderSearch
                      }
                      onChange={(e) =>
                        setOrderSearch(
                          e.target
                            .value
                        )
                      }
                      placeholder="Cari order, produk, outlet..."
                      className="w-full rounded-xl border border-[var(--erp-tone-e2dee5)] bg-[#FBFCFB] py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-[var(--erp-tone-886082)] focus:ring-4 focus:ring-[var(--erp-tone-886082)]/10 dark:border-slate-700 dark:bg-slate-800 dark:focus:border-emerald-500"
                    />
                  </div>

                  <div className="relative">
                    <SlidersHorizontal
                      size={15}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8B9992] dark:text-slate-200"
                    />

                    <select
                      value={
                        orderStatusFilter
                      }
                      onChange={(e) =>
                        setOrderStatusFilter(
                          e.target
                            .value
                        )
                      }
                      className="w-full appearance-none rounded-xl border border-[var(--erp-tone-e2dee5)] bg-[#FBFCFB] py-2.5 pl-9 pr-8 text-sm font-semibold text-[#604F5D] outline-none focus:border-[var(--erp-tone-886082)] sm:w-[150px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-emerald-500"
                    >
                      <option value="ALL">
                        Semua Status
                      </option>

                      <option value="PLANNED">
                        Planned
                      </option>

                      <option value="PROCESSING">
                        Processing
                      </option>

                      <option value="COMPLETED">
                        Completed
                      </option>

                      <option value="CANCELLED">
                        Cancelled
                      </option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-3 rounded-2xl border border-[var(--erp-tone-e2dee5)] bg-[#FBFBFB] p-3 dark:border-slate-700 dark:bg-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-black text-[#655462] dark:text-slate-200">
                    <CalendarDays size={15} />
                    Filter bulan dokumen
                  </div>
                  <label className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#84918B] dark:text-slate-300">
                    Tahun
                    <select
                      value={selectedOrderYear}
                      onChange={(e) => {
                        const nextYear = Number(e.target.value);
                        setSelectedOrderYear(nextYear);
                        if (selectedOrderMonth !== null) applyOrderMonth(selectedOrderMonth, nextYear);
                      }}
                      className="rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card px-3 py-2 text-xs font-bold text-[#4F4556] outline-none focus:border-[var(--erp-tone-886082)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {Array.from({ length: 12 }, (_, index) => new Date().getFullYear() - 10 + index).map((year) => (
                        <option key={year} value={year}>{year}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12">
                  {ORDER_MONTH_OPTIONS.map((month, index) => {
                    const active = selectedOrderMonth === index;
                    return (
                      <button
                        key={month}
                        type="button"
                        aria-pressed={active}
                        onClick={() => applyOrderMonth(index)}
                        className={`rounded-xl border px-2 py-2.5 text-[11px] font-bold transition ${
                          active
                            ? "border-[var(--erp-tone-483954)] bg-[var(--erp-tone-483954)] text-white shadow-sm"
                            : "border-[var(--erp-tone-e2dee5)] bg-card text-[#655462] hover:border-[#8EAA9C] hover:bg-[var(--erp-panel-tone-f3f1f4)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                        }`}
                      >
                        {month}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-3 border-t border-[var(--erp-tone-e7e5e9)] pt-3 sm:flex-row sm:items-end dark:border-slate-700">
                  <div className="flex items-center gap-2 text-xs font-black text-[#655462] dark:text-slate-200">
                    <CalendarDays size={15} />
                    Rentang tanggal otomatis
                  </div>
                  <label className="flex flex-1 flex-col gap-1 text-[10px] font-bold uppercase tracking-wider text-[#84918B] dark:text-slate-300">
                    Dari tanggal
                    <input
                      type="date"
                      value={orderDateFrom}
                      max={orderDateTo || undefined}
                      onChange={(e) => {
                        setSelectedOrderMonth(null);
                        setOrderDateFrom(e.target.value);
                      }}
                      className="w-full rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card px-3 py-2 text-xs font-semibold text-[#4F4556] outline-none focus:border-[var(--erp-tone-886082)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="flex flex-1 flex-col gap-1 text-[10px] font-bold uppercase tracking-wider text-[#84918B] dark:text-slate-300">
                    Sampai tanggal
                    <input
                      type="date"
                      value={orderDateTo}
                      min={orderDateFrom || undefined}
                      onChange={(e) => {
                        setSelectedOrderMonth(null);
                        setOrderDateTo(e.target.value);
                      }}
                      className="w-full rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card px-3 py-2 text-xs font-semibold text-[#4F4556] outline-none focus:border-[var(--erp-tone-886082)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      applyOrderMonth(now.getMonth(), now.getFullYear());
                    }}
                    className="rounded-xl border border-[var(--erp-tone-dbd7df)] bg-card px-3 py-2.5 text-xs font-bold text-[#483954] transition hover:bg-[var(--erp-panel-tone-f3f1f4)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    Bulan berjalan
                  </button>
                </div>
              </div>
            </div>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--erp-tone-e2dee5)] bg-gradient-to-r from-white to-[#F4F8F5] p-4 shadow-sm dark:border-slate-700 dark:from-slate-900 dark:to-slate-800">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-e9e6ec)] text-[#483556] dark:bg-slate-800 dark:text-slate-200"><CheckCircle2 size={19} /></div>
                <div><p className="text-sm font-black text-[#392E42] dark:text-slate-200">Laporan produksi selesai</p><p className="mt-0.5 text-xs text-[#7F737D] dark:text-slate-200">{completedOrderRows.length} order selesai • data sesuai outlet yang dapat Anda akses</p></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void downloadCompletedOrdersPdf()} disabled={exportingPdf || !completedOrderRows.length} className="inline-flex items-center gap-2 rounded-xl bg-[var(--erp-tone-2a1f33)] px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--erp-tone-3f2f4c)] disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-slate-700"><FileDown size={15} />{exportingPdf ? "Menyiapkan PDF…" : "Download PDF"}</button>
                <button type="button" onClick={() => void copyCompletedOrdersMessage()} disabled={!completedOrderRows.length} className="inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-dbd7df)] bg-card px-3.5 py-2.5 text-xs font-bold text-[#483954] transition hover:bg-[var(--erp-panel-tone-f3f1f4)] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"><Copy size={15} />Salin Pesan WA</button>
                <button type="button" onClick={openCompletedOrdersWhatsApp} disabled={!completedOrderRows.length} className="inline-flex items-center gap-2 rounded-xl bg-[#16845B] px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#116C49] disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-slate-700"><MessageCircle size={15} />WhatsApp Web</button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1180px]">
                <thead>
                  <tr className="border-b border-[var(--erp-tone-edebef)] bg-[var(--erp-panel-tone-f9f8fa)] dark:border-slate-700 dark:bg-slate-800">
                    {[
                      "#",
                      "Order",
                      "Outlet",
                      "Tanggal",
                      "Produk",
                      "Rencana",
                      "Hasil",
                      "Status",
                      "Aksi",
                    ].map(
                      (label) => (
                        <th
                          key={
                            label
                          }
                          className="px-5 py-4 text-left text-[10px] font-black uppercase tracking-[0.12em] text-[#83918B] dark:text-slate-200"
                        >
                          {label}
                        </th>
                      )
                    )}
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    <OrderLoadingRows />
                  ) : filteredOrders.length ? (
                    filteredOrders.map(
                      (
                        item,
                        index
                      ) => {
                        const status =
                          normalizeStatus(
                            item.status
                          );

                        const completed =
                          status ===
                          "COMPLETED";

                        const cancelled =
                          status ===
                          "CANCELLED";

                        return (
                          <tr
                            key={
                              item.id
                            }
                            className="border-b border-[var(--erp-tone-f1eff2)] last:border-0 transition hover:bg-[#FCFCFC] dark:border-slate-700 dark:hover:bg-slate-700"
                          >
                            <td className="px-5 py-4 text-xs font-semibold text-[#9AA7A1] dark:text-slate-200">
                              {index +
                                1}
                            </td>

                            <td className="px-5 py-4">
                              <div className="flex items-center gap-2.5">
                                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f4f2f5)] text-[#755670] dark:bg-slate-800 dark:text-slate-200">
                                  <Hash
                                    size={
                                      15
                                    }
                                  />
                                </div>

                                <div>
                                  <div className="font-bold text-[#392E42] dark:text-slate-200">
                                    {
                                      item.number
                                    }
                                  </div>

                                  <div className="mt-0.5 text-[10px] text-[#96A39D] dark:text-slate-200">
                                    Manufacture
                                    Order
                                  </div>
                                  {!completed && !cancelled && (() => {
                                    const stockItems = (item.items || []).filter((part) => part.itemType !== "UTILITY" && part.barang?.id);
                                    const outletKey = String(item.outletId ?? selectedOutletId);
                                    const stockIsReady = loadedStockOutletId === outletKey && !loadingOutletStock;
                                    const shortages = stockItems.filter((part) => getOutletStock(Number(part.barang?.id)) < normalizeQty(part.plannedQty, 4));
                                    return (
                                      <div className="mt-2 max-w-[360px] rounded-xl border border-[var(--erp-tone-e2dee5)] bg-[var(--erp-panel-tone-f8f7f9)] px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800">
                                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                                          <div className="flex items-center gap-1.5 text-[10px] font-black text-[#7F717D] dark:text-slate-300">
                                            <Boxes size={12} /> Ketersediaan stok bahan
                                          </div>
                                          <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-black ${!stockIsReady ? "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-200" : shortages.length ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"}`}>
                                            {!stockIsReady ? (loadingOutletStock ? "Memuat stok…" : "Stok belum dimuat") : shortages.length ? `${shortages.length} kurang` : "Standar tersedia"}
                                          </span>
                                        </div>
                                        <p className="mt-1 text-[10px] leading-4 text-[#84938B] dark:text-slate-400">
                                          {!stockIsReady ? "Ketersediaan stok sedang diperbarui." : stockItems.length === 0 ? "Tidak ada komponen stok pada BOM." : `${stockItems.length - shortages.length}/${stockItems.length} bahan memenuhi kebutuhan standar BOM.`}
                                        </p>
                                        {stockIsReady && shortages.length > 0 && (
                                          <p className="mt-1 text-[10px] leading-4 font-semibold text-amber-700 dark:text-amber-300">
                                            Kurang: {shortages.slice(0, 2).map((part) => `${part.barang?.name}: ${formatNumber(Math.max(0, normalizeQty(part.plannedQty, 4) - getOutletStock(Number(part.barang?.id))))} ${getBarangBaseUnit(part.barang)}`).join(" • ")}{shortages.length > 2 ? ` • +${shortages.length - 2} bahan` : ""}
                                          </p>
                                        )}
                                        <p className="mt-1 text-[10px] leading-4 text-[#84938B] dark:text-slate-400">Stok final tetap dicek berdasarkan qty aktual di modal.</p>
                                      </div>
                                    );
                                  })()}
                                </div>
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              <div className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--erp-panel-tone-f4f2f5)] px-2.5 py-1.5 text-xs font-bold text-[#755670] dark:bg-slate-800 dark:text-slate-200">
                                <Store
                                  size={
                                    12
                                  }
                                />

                                {item
                                  .outlet
                                  ?.name ??
                                  (item.outletId
                                    ? `Outlet ${item.outletId}`
                                    : "Belum ditentukan")}
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              <div className="flex items-center gap-2 text-xs font-semibold text-[#746672] dark:text-slate-200">
                                <CalendarDays
                                  size={
                                    14
                                  }
                                  className="text-[#90A099] dark:text-slate-200"
                                />

                                {formatDate(
                                  item.productionDate
                                )}
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              <div className="max-w-[240px]">
                                <div className="truncate font-bold text-[#392E42] dark:text-slate-200">
                                  {
                                    item
                                      .recipe
                                      ?.outputBarang
                                      ?.name
                                  }
                                </div>

                                <div className="mt-1 truncate text-xs text-[#87948E] dark:text-slate-200">
                                  {
                                    item
                                      .recipe
                                      ?.name
                                  }
                                </div>
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              <div className="font-black text-[#4F4556] dark:text-slate-200">
                                {formatNumber(
                                  Number(item.plannedQty) *
                                    Number(
                                      item.recipe?.outputQty ??
                                        recipes.find(
                                          (recipe) =>
                                            recipe.name ===
                                            item.recipe?.name &&
                                            Number(recipe.outputBarang?.id) ===
                                              Number(item.recipe?.outputBarang?.id)
                                        )?.outputQty ??
                                      0
                                    )
                                )}
                              </div>

                              <div className="mt-0.5 text-[10px] font-semibold uppercase text-[#98A49F] dark:text-slate-200">
                                {item
                                  .recipe
                                  ?.outputBarang
                                  ?.baseUnit ||
                                  item
                                    .recipe
                                    ?.outputBarang
                                    ?.unit ||
                                  "unit"}
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              <div
                                className={`font-black ${
                                  completed
                                    ? "text-[#59436A]"
                                    : "text-[#7B8982]"
                                }`}
                              >
                                {formatNumber(
                                  item.producedQty
                                )}
                              </div>

                              <div className="mt-0.5 text-[10px] font-semibold uppercase text-[#98A49F] dark:text-slate-200">
                                {item
                                  .recipe
                                  ?.outputBarang
                                  ?.baseUnit ||
                                  item
                                    .recipe
                                    ?.outputBarang
                                    ?.unit ||
                                  "unit"}
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              <StatusBadge
                                status={
                                  item.status
                                }
                              />
                            </td>

                            <td className="px-5 py-4">
                              <div className="flex flex-wrap items-center gap-2">
                                <button type="button" onClick={() => setDetailOrder(item)} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--erp-tone-dedae1)] bg-card px-3 py-2 text-xs font-bold text-[#483954] shadow-sm transition hover:border-[#9CBBA9] hover:bg-[var(--erp-panel-tone-f4f2f5)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700" title="Lihat detail order produksi"><Eye size={14} /></button>
                                {!completed &&
                                !cancelled && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      complete(
                                        item.id
                                      )
                                    }
                                    title="Masukkan pemakaian dan hasil produksi aktual"
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--erp-tone-6f4368)] px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--erp-tone-4a3957)] hover:shadow-md disabled:cursor-not-allowed disabled:bg-[#AAB9B1] disabled:shadow-none dark:hover:bg-slate-700 dark:disabled:bg-slate-600"
                                  >
                                    <CheckCircle2
                                      size={
                                        14
                                      }
                                    />
                                    Selesai
                                  </button>
                                )}

                                {isAdmin &&
                                !completed &&
                                !cancelled && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void deleteOrder(
                                        item.id
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#F0D7D7] bg-[#FFF8F8] px-3 py-2 text-xs font-bold text-[#B55B5B] shadow-sm transition hover:border-[#E7BABA] hover:bg-[#FFF0F0] hover:shadow-md dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700"
                                    title="Hapus order produksi"
                                  >
                                    <Trash2
                                      size={
                                        14
                                      }
                                    />
                                  </button>
                                )}

                                {completed && (
                                  <span className="text-xs font-semibold text-[#98A49F] dark:text-slate-200">
                                    Sudah selesai
                                  </span>
                                )}

                                {cancelled && (
                                  <span className="text-xs font-semibold text-[#98A49F] dark:text-slate-200">
                                    Tidak tersedia
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      }
                    )
                  ) : (
                    <tr>
                      <td
                        colSpan={
                          9
                        }
                        className="px-6 py-20 text-center"
                      >
                        <EmptyState
                          icon={
                            <ClipboardList
                              size={
                                25
                              }
                            />
                          }
                          title={
                            orderSearch ||
                            orderStatusFilter !==
                              "ALL"
                              ? "Order tidak ditemukan"
                              : "Belum ada order produksi"
                          }
                          description={
                            orderSearch ||
                            orderStatusFilter !==
                              "ALL"
                              ? "Coba ubah kata pencarian atau filter status."
                              : "Order produksi yang dibuat akan tampil di halaman ini."
                          }
                          action={
                            !orderSearch &&
                            orderStatusFilter ===
                              "ALL"
                              ? {
                                  label:
                                    "Buat Order Produksi",
                                  onClick:
                                    openNewOrder,
                                }
                              : undefined
                          }
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {!loading &&
              filteredOrders.length >
                0 && (
                <div className="flex items-center justify-between border-t border-[var(--erp-tone-edebef)] bg-[#FBFCFB] px-5 py-3 dark:border-slate-700 dark:bg-slate-800">
                  <span className="text-[11px] font-semibold text-[#89968F] dark:text-slate-200">
                    Menampilkan{" "}
                    <b className="text-[#655462] dark:text-slate-200">
                      {
                        filteredOrders.length
                      }
                    </b>{" "}
                    dari{" "}
                    <b className="text-[#655462] dark:text-slate-200">
                      {
                        scopedOrders.length
                      }
                    </b>{" "}
                    order
                  </span>

                  <span className="hidden text-[11px] font-semibold text-[#A0ABA6] sm:block dark:text-slate-200">
                    Stock source:
                    OutletStock
                  </span>
                </div>
              )}
          </section>
        )}

        {/* ===================================================
            RECIPES
           =================================================== */}

        {tab === "recipes" && (
          <section>
            <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[#6F4368] dark:bg-slate-800 dark:text-slate-200">
                    <Layers3 size={19} />
                  </div>

                  <div>
                    <h2 className="font-black text-[#392E42] dark:text-slate-200">
                      BOM / Resep
                    </h2>

                    <p className="mt-0.5 text-xs text-[#84918B] dark:text-slate-200">
                      Definisi bahan baku dan hasil
                      produksi.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                {/* =================================================
                    IMPORT EXCEL
                    HANYA TAMPIL UNTUK ADMIN
                   ================================================= */}

                {isAdmin && (
                  <label
                    className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-d8d3dc)] bg-card px-4 py-2.5 text-sm font-bold text-[#483954] shadow-sm transition hover:-translate-y-0.5 hover:bg-[var(--erp-panel-tone-f7f6f8)] ${
                      importingBom
                        ? "pointer-events-none opacity-60"
                        : ""
                    }`}
                  >
                    {importingBom ? (
                      <Loader2
                        size={17}
                        className="animate-spin"
                      />
                    ) : (
                      <FileSpreadsheet
                        size={17}
                      />
                    )}

                    {importingBom
                      ? "Mengimpor..."
                      : "Import Excel BOM"}

                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      className="hidden"
                      disabled={
                        importingBom
                      }
                      onChange={(
                        event
                      ) => {
                        const file =
                          event
                            .currentTarget
                            .files?.[0];

                        event.currentTarget.value =
                          "";

                        void importBomExcel(
                          file
                        );
                      }}
                    />
                  </label>
                )}

                <div className="relative w-full sm:w-[300px]">
                  <Search
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#97A59F] dark:text-slate-200"
                  />

                  <input
                    value={
                      recipeSearch
                    }
                    onChange={(e) =>
                      setRecipeSearch(
                        e.target
                          .value
                      )
                    }
                    placeholder="Cari kode atau nama BOM..."
                    className="w-full rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card py-2.5 pl-10 pr-3 text-sm outline-none shadow-sm transition focus:border-[var(--erp-tone-886082)] focus:ring-4 focus:ring-[var(--erp-tone-886082)]/10 dark:border-slate-700 dark:bg-slate-900 dark:focus:border-emerald-500"
                  />
                </div>
              </div>
            </div>

            {loading ? (
              <RecipeLoadingGrid />
            ) : filteredRecipes.length ? (
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {filteredRecipes.map(
                  (item) => (
                    <RecipeCard
                      key={
                        item.id
                      }
                      recipe={
                        item
                      }
                      selectedOutletId={
                        selectedOutletId
                      }
                      getOutletStock={
                        getOutletStock
                      }
                      onEdit={openEditRecipe}
                      onDelete={deleteRecipe}
                      onDownloadReceipt={downloadRecipeReceipt}
                      exportingReceipt={exportingRecipeId === item.id}
                      canEdit={!isStaffOutlet}
                      canDelete={isAdmin}
                    />
                  )
                )}
              </div>
            ) : (
              <div className="rounded-[24px] border border-dashed border-[var(--erp-tone-d4cfd8)] bg-card px-6 py-20 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900">
                <EmptyState
                  icon={
                    <Package
                      size={25}
                    />
                  }
                  title={
                    recipeSearch
                      ? "BOM tidak ditemukan"
                      : "Belum ada BOM / resep"
                  }
                  description={
                    recipeSearch
                      ? "Coba gunakan kata kunci lain."
                      : "Buat BOM pertama untuk mulai menjalankan proses manufacture."
                  }
                  action={
                    !recipeSearch && !isStaffOutlet
                      ? {
                          label: "Buat BOM / Resep",
                          onClick: openNewRecipe,
                        }
                      : undefined
                  }
                />
              </div>
            )}
          </section>
        )}
      </main>

      {/* =====================================================
          RECIPE MODAL
         ===================================================== */}

      {showRecipe && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[var(--erp-tone-201a24)]/45 p-3 backdrop-blur-sm sm:p-5">
          <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-[28px] border border-white/50 bg-card shadow-[0_30px_100px_rgba(15,35,27,0.25)] dark:border-slate-700 dark:bg-slate-900">
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--erp-tone-ebe9ec)] bg-card px-5 py-4 sm:px-7 sm:py-5 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[#6F4368] dark:bg-slate-800 dark:text-slate-200">
                  <Boxes size={20} />
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-black text-[#392E42] sm:text-xl dark:text-slate-200">
                      {editingRecipeId !==
                      null
                        ? "Edit BOM / Resep"
                        : "Buat BOM / Resep"}
                    </h2>

                    <span className="rounded-full bg-[var(--erp-panel-tone-f4f3f5)] px-2 py-1 text-[9px] font-black uppercase tracking-wider text-[#789087] dark:bg-slate-800 dark:text-slate-200">
                      BOM
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-[#84918B] dark:text-slate-200">
                    Definisikan produk hasil dan
                    kebutuhan produksinya.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (
                    savingRecipe
                  ) {
                    return;
                  }

                  setShowRecipe(
                    false
                  );

                  resetRecipe();
                }}
                className="rounded-xl p-2.5 text-[#7C8B84] transition hover:bg-[var(--erp-panel-tone-f5f4f6)] hover:text-[#4F4458] dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-slate-100"
              >
                <X size={19} />
              </button>
            </div>

            <div className="overflow-y-auto p-5 sm:p-7">
              <div className="mb-6 rounded-2xl border border-[var(--erp-tone-e3dfe6)] bg-gradient-to-br from-[var(--erp-tone-faf9fa)] to-[var(--erp-tone-f2f0f4)] p-4 dark:border-slate-700 dark:from-slate-900 dark:to-slate-800">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card text-[#7B5274] shadow-sm dark:bg-slate-900 dark:text-slate-200">
                    <Sparkles size={16} />
                  </div>

                  <div>
                    <div className="text-xs font-black text-[#493C54] dark:text-slate-200">
                      Struktur BOM
                    </div>

                    <p className="mt-1 text-xs leading-5 text-[#81737F] dark:text-slate-200">
                      STOCK akan menggunakan master
                      Barang dan menjadi komponen yang
                      memengaruhi stock outlet saat
                      produksi. UTILITY dicatat sebagai
                      kebutuhan non-stock.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <Field
                  label="Kode BOM"
                  required
                >
                  <input
                    value={
                      recipe.code
                    }
                    onChange={(e) =>
                      setRecipe({
                        ...recipe,
                        code: e.target
                          .value,
                      })
                    }
                    placeholder="Contoh: BOM-001"
                  />
                </Field>

                <Field
                  label="Nama Resep"
                  required
                >
                  <input
                    value={
                      recipe.name
                    }
                    onChange={(e) =>
                      setRecipe({
                        ...recipe,
                        name: e.target
                          .value,
                      })
                    }
                    placeholder="Contoh: Saus Sambal"
                  />
                </Field>

                <Field
                  label="Produk Hasil"
                  required
                >
                  <SearchableBarangSelect
                    value={
                      recipe.outputBarangId
                    }
                    onChange={(
                      value
                    ) =>
                      setRecipe({
                        ...recipe,
                        outputBarangId:
                          value,
                      })
                    }
                    barangs={
                      outputOptions
                    }
                    outletStockMap={
                      outletStockMap
                    }
                    placeholder="Cari produk hasil..."
                  />
                </Field>

                <Field
                  label="Hasil per Batch"
                  required
                >
                  <input
                    type="number"
                    min="0.0001"
                    step="any"
                    value={
                      recipe.outputQty
                    }
                    onChange={(e) =>
                      setRecipe({
                        ...recipe,
                        outputQty:
                          e.target
                            .value,
                      })
                    }
                    placeholder="1"
                  />
                </Field>
              </div>

              <div className="my-7 h-px bg-[var(--erp-panel-tone-eceaed)] dark:bg-slate-800" />

              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-black text-[#392E42] dark:text-slate-200">
                    Bahan Baku & Utility
                  </h3>
                  <span className="rounded-full bg-[var(--erp-panel-tone-f4f3f5)] px-2 py-1 text-[9px] font-black text-[#75857D] dark:bg-slate-800 dark:text-slate-200">
                    {recipeItems.length} ITEM
                  </span>
                </div>
                <p className="mt-1 max-w-2xl text-xs leading-5 text-[#84918B] dark:text-slate-200">
                  Cari dan pilih barang di bagian ini, isi Qty, lalu klik Tambah Komponen.
                  Komponen yang ditambahkan akan muncul di kotak daftar bawah dan masih bisa diedit.
                </p>
              </div>

              <div className="mt-4 rounded-2xl border border-[var(--erp-tone-e3dfe6)] bg-[var(--erp-panel-tone-faf9fa)] p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-800">
                <div className="mb-4 flex rounded-xl bg-[var(--erp-panel-tone-eeecef)] p-1 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftItemType("STOCK");
                      setDraftItemName("");
                      setDraftItemUnit("");
                    }}
                    className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-black transition ${
                      draftItemType === "STOCK"
                        ? "bg-card text-[#6F4368] shadow-sm"
                        : "text-[#83918B]"
                    }`}
                  >
                    <Package size={14} />
                    Bahan Baku
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftItemType("UTILITY");
                      setDraftBarangId("");
                      setDraftItemName("");
                      setDraftItemUnit("");
                    }}
                    className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-black transition ${
                      draftItemType === "UTILITY"
                        ? "bg-card text-[#A87932] shadow-sm"
                        : "text-[#83918B]"
                    }`}
                  >
                    <CircleDot size={14} />
                    Utility
                  </button>
                </div>

                {draftItemType === "STOCK" ? (
                  <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_130px_130px]">
                    <div>
                      <label className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-[#8B9992] dark:text-slate-200">
                        Cari Barang
                      </label>
                      <SearchableBarangSelect
                        value={draftBarangId}
                        onChange={(value) => {
                          const barang = barangs.find(
                            (candidate) => String(candidate.id) === String(value)
                          );
                          setDraftBarangId(value);
                          setDraftItemUnit(
                            barang ? getBarangBaseUnit(barang) : ""
                          );
                        }}
                        barangs={barangs}
                        outletStockMap={outletStockMap}
                        placeholder="Ketik kode atau nama barang..."
                      />
                      {draftBarangId && (() => {
                        const selected = barangs.find(
                          (barang) => String(barang.id) === String(draftBarangId)
                        );
                        if (!selected) return null;
                        return (
                          <p className="mt-2 text-[10px] text-[#81737F] dark:text-slate-200">
                            {selected.code ? `${selected.code} · ` : ""}
                            Unit otomatis: <strong>{getBarangBaseUnit(selected) || "Belum diatur"}</strong>
                            {getConversionRate(selected)
                              ? ` · ${getConversionDescription(selected)}`
                              : ""}
                          </p>
                        );
                      })()}
                    </div>
                    <Field label="Qty" required>
                      <input
                        type="number"
                        min="0.0001"
                        step="any"
                        value={draftItemQty}
                        onChange={(e) => setDraftItemQty(e.target.value)}
                        placeholder="Masukkan qty"
                      />
                    </Field>
                    <div>
                      <label className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-[#8B9992] dark:text-slate-200">
                        Unit Otomatis
                      </label>
                      <div className="flex min-h-[46px] items-center justify-center rounded-xl border border-[var(--erp-tone-e2dee5)] bg-[var(--erp-panel-tone-f2f0f4)] px-3 text-xs font-black text-[#73516D] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {draftItemUnit || "Pilih barang"}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_130px_130px]">
                    <Field label="Nama Utility" required>
                      <input
                        value={draftItemName}
                        onChange={(e) => setDraftItemName(e.target.value)}
                        placeholder="Contoh: AIR RO"
                      />
                    </Field>
                    <Field label="Qty" required>
                      <input
                        type="number"
                        min="0.0001"
                        step="any"
                        value={draftItemQty}
                        onChange={(e) => setDraftItemQty(e.target.value)}
                        placeholder="Masukkan qty"
                      />
                    </Field>
                    <Field label="Unit" required>
                      <input
                        value={draftItemUnit}
                        onChange={(e) => setDraftItemUnit(e.target.value)}
                        placeholder="Liter, kWh, dll."
                      />
                    </Field>
                  </div>
                )}

                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={addRecipeItem}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-6f4368)] px-4 py-3 text-xs font-black text-white shadow-sm transition hover:bg-[var(--erp-tone-4a3957)] dark:hover:bg-slate-700"
                  >
                    <Plus size={15} />
                    Tambah Komponen
                  </button>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-3">
                <h4 className="text-sm font-black text-[#392E42] dark:text-slate-200">
                  Daftar Komponen BOM
                </h4>
                <span className="text-[10px] font-semibold text-[#84918B] dark:text-slate-200">
                  {recipeItems.length} komponen
                </span>
              </div>

              <div className="mt-3 space-y-3">
                {recipeItems.length === 0 && (
                  <div className="rounded-2xl border border-dashed border-[var(--erp-tone-d4cfd8)] bg-card px-4 py-8 text-center dark:border-slate-700 dark:bg-slate-900">
                    <Boxes size={24} className="mx-auto text-[#A0B4AA] dark:text-slate-200" />
                    <p className="mt-2 text-xs font-bold text-[#756472] dark:text-slate-200">
                      Belum ada komponen
                    </p>
                    <p className="mt-1 text-[11px] text-[#8B9992] dark:text-slate-200">
                      Pilih bahan baku atau utility di atas, lalu klik Tambah Komponen.
                    </p>
                  </div>
                )}
                {recipeItems.map(
                  (
                    item,
                    index
                  ) => (
                    <div
                      key={
                        index
                      }
                      className="rounded-2xl border border-[var(--erp-tone-e5e2e8)] bg-[#FBFCFB] p-4 transition hover:border-[var(--erp-tone-d3cdd7)] dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-600"
                    >
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f1eff2)] text-[10px] font-black text-[#72576D] dark:bg-slate-800 dark:text-slate-200">
                            {String(
                              index +
                                1
                            ).padStart(
                              2,
                              "0"
                            )}
                          </span>

                          <span className="text-xs font-black uppercase tracking-wider text-[#7E727C] dark:text-slate-200">
                            Komponen
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            removeRecipeItem(
                              index
                            )
                          }
                          className="rounded-lg p-2 text-[#B56B6B] transition hover:bg-[#FFF1F1] dark:text-slate-200 dark:hover:bg-slate-700"
                          title="Hapus item"
                        >
                          <Trash2
                            size={15}
                          />
                        </button>
                      </div>

                      <div className="mb-4 flex rounded-xl bg-[var(--erp-panel-tone-f2f1f3)] p-1 dark:bg-slate-800">
                        <button
                          type="button"
                          onClick={() =>
                            updateRecipeItem(
                              index,
                              {
                                itemType:
                                  "STOCK",
                                name: "",
                                unit:
                                  "",
                              }
                            )
                          }
                          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-black transition ${
                            item.itemType ===
                            "STOCK"
                              ? "bg-card text-[#6F4368] shadow-sm"
                              : "text-[#83918B]"
                          }`}
                        >
                          <Package
                            size={
                              13
                            }
                          />
                          STOCK
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            updateRecipeItem(
                              index,
                              {
                                itemType:
                                  "UTILITY",
                                barangId:
                                  "",
                              }
                            )
                          }
                          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-black transition ${
                            item.itemType ===
                            "UTILITY"
                              ? "bg-card text-[#A87932] shadow-sm"
                              : "text-[#83918B]"
                          }`}
                        >
                          <CircleDot
                            size={
                              13
                            }
                          />
                          UTILITY
                        </button>
                      </div>

                      {item.itemType ===
                      "STOCK" ? (
                        <div className="grid gap-3 md:grid-cols-[1fr_130px_110px]">
                          <div>
                            <label className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-[#8B9992] dark:text-slate-200">
                              Barang
                            </label>

                            <SearchableBarangSelect
                              value={
                                item.barangId
                              }
                              onChange={(
                                value
                              ) => {
                                const barang =
                                  barangs.find(
                                    (b) =>
                                      String(
                                        b.id
                                      ) ===
                                      String(
                                        value
                                      )
                                  );

                                updateRecipeItem(
                                  index,
                                  {
                                    barangId:
                                      value,
                                    unit:
                                      barang?.baseUnit ||
                                      barang?.unit ||
                                      "",
                                  }
                                );
                              }}
                              barangs={
                                barangs
                              }
                              outletStockMap={
                                outletStockMap
                              }
                              placeholder="Cari bahan baku..."
                            />
                          

                             {item.barangId && (() => {
                               const selectedBarang = barangs.find(
                                 (barang) =>
                                   String(barang.id) === String(item.barangId)
                               );

                               if (!selectedBarang) return null;

                               const rate = getConversionRate(selectedBarang);

                               return (
                                 <div className="mt-2 rounded-lg border border-[var(--erp-tone-e9e7ea)] bg-[var(--erp-panel-tone-f9f8f9)] px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800">
                                   <div className="flex items-center justify-between gap-3 text-[10px]">
                                     <span className="font-semibold text-[#8A9992] dark:text-slate-200">
                                       Unit BOM
                                     </span>
                                     <span className="font-black text-[#73516D] dark:text-slate-200">
                                       {getBarangBaseUnit(selectedBarang)}
                                     </span>
                                   </div>

                                   <div className="mt-1 text-[9px] leading-4 text-[#8A9992] dark:text-slate-200">
                                     {rate
                                       ? getConversionDescription(selectedBarang)
                                       : "Faktor konversi belum ada. Sistem tidak akan mengubah angka stock secara otomatis."}
                                   </div>
                                 </div>
                               );
                             })()}
                           </div>

                          <Field label="Qty">
                            <input
                              type="number"
                              min="0.0001"
                              step="any"
                              placeholder="Qty"
                              value={
                                item.qty
                              }
                              onChange={(
                                e
                              ) =>
                                updateRecipeItem(
                                  index,
                                  {
                                    qty:
                                      e
                                        .target
                                        .value,
                                  }
                                )
                              }
                            />
                          </Field>

                          <div>
                            <label className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-[#8B9992] dark:text-slate-200">
                              Unit
                            </label>

                            <div className="flex min-h-[46px] items-center justify-center rounded-xl border border-[var(--erp-tone-e2dee5)] bg-[var(--erp-panel-tone-f2f0f4)] px-3 text-xs font-black text-[#73516D] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                              {item.unit ||
                                "BASE"}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="rounded-xl border border-[#E9DCC5] bg-[#FFF9EF] px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800">
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                              <div>
                                <div className="text-[10px] font-black uppercase tracking-[0.12em] text-[#A87932] dark:text-slate-200">
                                  Utility Non-Stock
                                </div>
                                <div className="mt-0.5 text-[10px] leading-4 text-[#8E7A5D] dark:text-slate-200">
                                  Tidak perlu terdaftar di Master Barang dan tidak mengurangi stock outlet.
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  updateRecipeItem(
                                    index,
                                    {
                                      itemType: "UTILITY",
                                      barangId: "",
                                      name: "AIR RO",
                                      unit: "Liter",
                                    }
                                  )
                                }
                                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#E2CDA9] bg-card px-3 py-2 text-[10px] font-black text-[#A87932] transition hover:bg-[#FFF4DE] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <CircleDot size={12} />
                                Gunakan AIR RO
                              </button>
                            </div>
                          </div>

                          <div className="grid gap-3 md:grid-cols-[1fr_130px_130px]">
                            <Field label="Nama Utility">

                            <input
                              value={
                                item.name
                              }
                              onChange={(
                                e
                              ) =>
                                updateRecipeItem(
                                  index,
                                  {
                                    name:
                                      e
                                        .target
                                        .value,
                                  }
                                )
                              }
                              placeholder="Contoh: AIR RO"
                            />
                          </Field>

                          <Field label="Qty">
                            <input
                              type="number"
                              min="0.0001"
                              step="any"
                              value={
                                item.qty
                              }
                              onChange={(
                                e
                              ) =>
                                updateRecipeItem(
                                  index,
                                  {
                                    qty:
                                      e
                                        .target
                                        .value,
                                  }
                                )
                              }
                              placeholder="Qty"
                            />
                          </Field>

                          <Field label="Unit">
                            <input
                              value={
                                item.unit
                              }
                              onChange={(
                                e
                              ) =>
                                updateRecipeItem(
                                  index,
                                  {
                                    unit:
                                      e
                                        .target
                                        .value,
                                  }
                                )
                              }
                              placeholder="Liter"
                            />
                          </Field>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                )}
              </div>

              <div className="mt-7 flex flex-col-reverse gap-2 border-t border-[var(--erp-tone-eceaed)] pt-5 sm:flex-row sm:justify-end dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => {
                    if (
                      savingRecipe
                    ) {
                      return;
                    }

                    setShowRecipe(
                      false
                    );

                    resetRecipe();
                  }}
                  disabled={
                    savingRecipe
                  }
                  className="rounded-xl border border-[var(--erp-tone-dedae1)] bg-card px-5 py-2.5 text-sm font-bold text-[#6A5867] transition hover:bg-[var(--erp-panel-tone-f8f7f9)] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Batal
                </button>

                <button
                  type="button"
                  onClick={
                    saveRecipe
                  }
                  disabled={
                    savingRecipe
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--erp-tone-4a3957)] to-[var(--erp-tone-7b5375)] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-[#4A3957]/15 transition hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingRecipe ? (
                    <>
                      <Loader2
                        size={
                          15
                        }
                        className="animate-spin"
                      />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      <CheckCircle2
                        size={
                          15
                        }
                      />

                      {editingRecipeId !==
                      null
                        ? "Simpan Perubahan"
                        : "Simpan BOM"}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          DETAIL ORDER PRODUKSI MODAL
         ===================================================== */}
      {detailOrder && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[var(--erp-tone-17111b)]/65 p-3 backdrop-blur-md sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetailOrder(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="production-detail-title" className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-[26px] border border-white/20 bg-card shadow-[0_35px_120px_rgba(0,0,0,0.35)] dark:bg-slate-900">
            <header className="relative overflow-hidden bg-gradient-to-br from-[var(--erp-tone-281d30)] via-[var(--erp-tone-382943)] to-[var(--erp-tone-513c61)] px-6 py-6 text-white sm:px-8">
              <div className="absolute -right-8 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
              <div className="relative flex items-start justify-between gap-4">
                <div className="flex items-start gap-3"><div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10"><ClipboardCheck size={23} /></div><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-100/80">MGB ERP · Production record</p><h2 id="production-detail-title" className="mt-1 text-xl font-black sm:text-2xl">Detail Order Produksi</h2><p className="mt-1 text-sm text-white/75">{detailOrder.number}</p></div></div>
                <button type="button" onClick={() => setDetailOrder(null)} aria-label="Tutup detail" className="rounded-xl border border-white/20 bg-white/10 p-2 text-white transition hover:bg-white/20 dark:hover:bg-slate-700"><X size={19} /></button>
              </div>
              <div className="relative mt-5 flex flex-wrap gap-2"><span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-bold">{detailOrder.outlet?.name || outlets.find((x) => Number(x.id) === Number(detailOrder.outletId))?.name || (detailOrder.outletId ? `Outlet ${detailOrder.outletId}` : "Outlet belum ditentukan")}</span><span className="rounded-full border border-emerald-200/25 bg-emerald-300/15 px-3 py-1 text-xs font-bold text-emerald-50 dark:bg-slate-800">{normalizeStatus(detailOrder.status) === "COMPLETED" ? "Selesai" : normalizeStatus(detailOrder.status) === "CANCELLED" ? "Dibatalkan" : normalizeStatus(detailOrder.status) === "PROCESSING" ? "Dalam proses" : "Direncanakan"}</span></div>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-8">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded-2xl border border-[var(--erp-tone-e7e4e9)] bg-[var(--erp-panel-tone-f9f8f9)] p-4 dark:border-slate-700 dark:bg-slate-800"><p className="text-[10px] font-bold uppercase tracking-wider text-[#809087] dark:text-slate-200">Tanggal produksi</p><p className="mt-2 text-sm font-black text-[#312839] dark:text-slate-200">{formatDate(detailOrder.productionDate)}</p></div>
                <div className="rounded-2xl border border-[var(--erp-tone-e7e4e9)] bg-[var(--erp-panel-tone-f9f8f9)] p-4 dark:border-slate-700 dark:bg-slate-800"><p className="text-[10px] font-bold uppercase tracking-wider text-[#809087] dark:text-slate-200">Produk hasil</p><p className="mt-2 text-sm font-black text-[#312839] dark:text-slate-200">{detailOrder.recipe?.outputBarang?.name || detailOrder.recipe?.name || "-"}</p></div>
                <div className="rounded-2xl border border-[var(--erp-tone-dedae2)] bg-[#F0F8F2] p-4 dark:border-slate-700 dark:bg-slate-800"><p className="text-[10px] font-bold uppercase tracking-wider text-[#7F697C] dark:text-slate-200">Hasil aktual</p><p className="mt-2 text-xl font-black text-[#453353] dark:text-slate-200">{formatNumber(detailOrder.producedQty)} <span className="text-xs font-bold">{getOrderOutputUnit(detailOrder)}</span></p></div>
                <div className="rounded-2xl border border-[var(--erp-tone-e7e4e9)] bg-card p-4 dark:border-slate-700 dark:bg-slate-900"><p className="text-[10px] font-bold uppercase tracking-wider text-[#809087] dark:text-slate-200">Rencana produksi</p><p className="mt-2 text-sm font-black text-[#312839] dark:text-slate-200">{formatNumber(getOrderPlannedOutput(detailOrder))} {getOrderOutputUnit(detailOrder)}</p></div>
                <div className="rounded-2xl border border-[var(--erp-tone-e7e4e9)] bg-card p-4 dark:border-slate-700 dark:bg-slate-900"><p className="text-[10px] font-bold uppercase tracking-wider text-[#809087] dark:text-slate-200">BOM / resep</p><p className="mt-2 text-sm font-black text-[#312839] dark:text-slate-200">{detailOrder.recipe?.name || "-"}</p></div>
                <div className="rounded-2xl border border-[var(--erp-tone-e7e4e9)] bg-card p-4 dark:border-slate-700 dark:bg-slate-900"><p className="text-[10px] font-bold uppercase tracking-wider text-[#809087] dark:text-slate-200">Jumlah bahan tercatat</p><p className="mt-2 text-sm font-black text-[#312839] dark:text-slate-200">{detailOrder.items?.length || 0} komponen</p></div>
              </div>
              <div className="mt-6 overflow-hidden rounded-2xl border border-[var(--erp-tone-e5e2e7)] dark:border-slate-700"><div className="flex items-center justify-between bg-[var(--erp-panel-tone-f7f6f7)] px-4 py-3 dark:bg-slate-800"><div><h3 className="text-sm font-black text-[#392E42] dark:text-slate-200">Rincian bahan produksi</h3><p className="mt-0.5 text-xs text-[#819087] dark:text-slate-200">Kebutuhan dan pemakaian yang dikembalikan API order</p></div><Package size={18} className="text-[#83667E] dark:text-slate-200" /></div><div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left"><thead className="border-y border-[var(--erp-tone-eae8ec)] bg-card dark:border-slate-700 dark:bg-slate-900"><tr>{["Bahan", "Rencana", "Aktual", "Satuan"].map((label) => <th key={label} className="px-4 py-3 text-[10px] font-black uppercase tracking-wider text-[#809087] dark:text-slate-200">{label}</th>)}</tr></thead><tbody>{detailOrder.items?.length ? detailOrder.items.map((item, index) => <tr key={`${detailOrder.id}-${item.barang?.id ?? index}`} className="border-b border-[#EDF2EE] last:border-0 dark:border-slate-700"><td className="px-4 py-3 text-sm font-bold text-[#393041] dark:text-slate-200">{item.barang?.name || "Bahan tidak tersedia"}</td><td className="px-4 py-3 text-sm font-semibold text-[#655462] dark:text-slate-200">{formatNumber(item.plannedQty)}</td><td className="px-4 py-3 text-sm font-semibold text-[#655462] dark:text-slate-200">{formatNumber(item.actualQty)}</td><td className="px-4 py-3 text-xs font-bold text-[#7A8B81] dark:text-slate-200">{item.barang?.baseUnit || item.barang?.unit || "-"}</td></tr>) : <tr><td colSpan={4} className="px-4 py-8 text-center text-sm text-[#819087] dark:text-slate-200">API tidak mengembalikan rincian bahan untuk order ini.</td></tr>}</tbody></table></div></div>
              <p className="mt-4 rounded-xl border border-[var(--erp-tone-e9e7eb)] bg-[#FAFCFA] px-4 py-3 text-xs leading-5 text-[#7F737D] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">Catatan: rincian mengikuti data yang tersedia dari API order produksi. Halaman ini tidak mengubah status maupun stok.</p>
            </div>
            <footer className="flex justify-end border-t border-[var(--erp-tone-e9e7eb)] bg-[#FBFCFB] px-5 py-4 sm:px-8 dark:border-slate-700 dark:bg-slate-800"><button type="button" onClick={() => setDetailOrder(null)} className="rounded-xl bg-[var(--erp-tone-2c2035)] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--erp-tone-433251)] dark:hover:bg-slate-700">Tutup detail</button></footer>
          </section>
        </div>
      )}

      {/* =====================================================
          ORDER MODAL
         ===================================================== */}

      {showOrder && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[var(--erp-tone-201a24)]/45 p-3 backdrop-blur-sm sm:p-5">
          <div className="flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-[24px] border border-white/50 bg-card shadow-[0_30px_100px_rgba(15,35,27,0.25)] sm:rounded-[28px] dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[var(--erp-tone-ebe9ec)] px-5 py-4 sm:px-7 sm:py-5 dark:border-slate-700">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[#6F4368] dark:bg-slate-800 dark:text-slate-200">
                  <Factory size={20} />
                </div>

                <div>
                  <h2 className="text-lg font-black text-[#392E42] sm:text-xl dark:text-slate-200">
                    Order Produksi
                  </h2>

                  <p className="mt-1 text-xs text-[#84918B] dark:text-slate-200">
                    Buat pekerjaan produksi dari BOM
                    yang tersedia.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  setShowOrder(
                    false
                  )
                }
                className="rounded-xl p-2.5 text-[#7C8B84] transition hover:bg-[var(--erp-panel-tone-f5f4f6)] dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <X size={19} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
              <div className="mb-4 rounded-2xl border border-[var(--erp-tone-e3dfe6)] bg-gradient-to-br from-[var(--erp-tone-f9f8fa)] to-[var(--erp-tone-f2f0f3)] p-4 dark:border-slate-700 dark:from-slate-900 dark:to-slate-800">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-card text-[#7B5274] shadow-sm dark:bg-slate-900 dark:text-slate-200">
                    <Store size={17} />
                  </div>

                  <div>
                    <div className="text-[10px] font-black uppercase tracking-[0.13em] text-[#8B9992] dark:text-slate-200">
                      Outlet Produksi
                    </div>

                    <div className="mt-1 font-black text-[#392E42] dark:text-slate-200">
                      {selectedOutlet?.name ??
                        "Belum dipilih"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Tanggal Manufacture" required>
                  <input
                    type="date"
                    required
                    value={order.productionDate}
                    onChange={(e) =>
                      setOrder((prev) => ({
                        ...prev,
                        productionDate: e.target.value,
                      }))
                    }
                  />
                </Field>
                <div className="flex items-end">
                  <div className="w-full rounded-xl border border-[var(--erp-tone-e9e7eb)] bg-[#FBFBFB] px-3 py-3 dark:border-slate-700 dark:bg-slate-800">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#8B9992] dark:text-slate-200">Tanggal tersimpan</div>
                    <div className="mt-1 text-sm font-bold text-[#392E42] dark:text-slate-200">
                      {order.productionDate ? formatDate(`${order.productionDate}T12:00:00`) : "Pilih tanggal"}
                    </div>
                  </div>
                </div>
              </div>

              <Field
                label="BOM / Resep"
                required
              >
                <div className="relative">
                  <input
                    type="text"
                    value={orderRecipeSearch}
                    placeholder="Ketik kode atau nama BOM..."
                    autoComplete="off"
                    onFocus={() => setShowOrderRecipeOptions(true)}
                    onChange={(e) => {
                      const value = e.target.value;
                      setOrderRecipeSearch(value);
                      setOrder((prev) => ({ ...prev, recipeId: "" }));
                      setShowOrderRecipeOptions(true);
                    }}
                    className="w-full"
                  />

                  {showOrderRecipeOptions && (
                    <div className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card shadow-xl dark:border-slate-700 dark:bg-slate-900">
                      {recipes
                        .filter((item) =>
                          [
                            item.code,
                            item.name,
                            item.outputBarang?.name,
                          ]
                            .filter(Boolean)
                            .join(" ")
                            .toLowerCase()
                            .includes(orderRecipeSearch.trim().toLowerCase())
                        )
                        .map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setOrder((prev) => ({
                                ...prev,
                                recipeId: String(item.id),
                              }));
                              setOrderRecipeSearch(
                                `${item.code} — ${item.name} (${item.outputBarang?.name ?? "Produk"})`
                              );
                              setShowOrderRecipeOptions(false);
                            }}
                            className="block w-full border-b border-[#EEF2EF] px-3 py-2.5 text-left text-sm text-[#392E42] transition hover:bg-[var(--erp-panel-tone-f4f3f5)] last:border-b-0 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            <span className="block font-bold">{item.code} — {item.name}</span>
                            <span className="mt-0.5 block text-xs text-[#7E727D] dark:text-slate-200">
                              Produk hasil: {item.outputBarang?.name ?? "-"}
                            </span>
                          </button>
                        ))}

                      {recipes.filter((item) =>
                        [
                          item.code,
                          item.name,
                          item.outputBarang?.name,
                        ]
                          .filter(Boolean)
                          .join(" ")
                          .toLowerCase()
                          .includes(orderRecipeSearch.trim().toLowerCase())
                      ).length === 0 && (
                        <div className="px-3 py-3 text-sm text-[#87938D] dark:text-slate-200">
                          BOM tidak ditemukan.
                        </div>
                      )}
                    </div>
                  )}
                </div>
                {order.recipeId && (
                  <p className="mt-1.5 text-xs text-emerald-700">
                    BOM berhasil dipilih.
                  </p>
                )}
              </Field>

              {order.recipeId && (
                <div className="mt-3 rounded-xl border border-[var(--erp-tone-e9e7eb)] bg-[#FBFBFB] p-3 dark:border-slate-700 dark:bg-slate-800">
                  {(() => {
                    const selectedRecipe =
                      recipes.find(
                        (x) =>
                          String(
                            x.id
                          ) ===
                          String(
                            order.recipeId
                          )
                      );

                    if (
                      !selectedRecipe
                    ) {
                      return null;
                    }

                    return (
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-efedf0)] text-[#6F4368] dark:bg-slate-800 dark:text-slate-200">
                          <Package
                            size={
                              16
                            }
                          />
                        </div>

                        <div className="min-w-0">
                          <div className="truncate text-xs font-black text-[#4F4358] dark:text-slate-200">
                            Hasil produksi
                          </div>

                          <div className="truncate text-sm font-bold text-[#392E42] dark:text-slate-200">
                            {
                              selectedRecipe
                                .outputBarang
                                ?.name
                            }
                          </div>
                        </div>

                        <div className="ml-auto shrink-0 text-right">
                          <div className="text-[10px] font-semibold uppercase text-[#95A19B] dark:text-slate-200">
                            Per Batch
                          </div>

                          <div className="text-xs font-black text-[#73506D] dark:text-slate-200">
                            {formatNumber(
                              selectedRecipe.outputQty
                            )}{" "}
                            {
                              selectedRecipe
                                .outputBarang
                                ?.baseUnit
                            }
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              <div className="mt-4">
                <Field
                  label="Qty Hasil Produksi"
                  required
                >
                  <input
                    type="number"
                    min="0.0001"
                    step="any"
                    value={order.plannedQty}
                    onChange={(e) =>
                      setOrder({
                        ...order,
                        plannedQty: e.target.value,
                      })
                    }
                    placeholder="Contoh: 39.92"
                  />

                  {order.plannedQty && (() => {
                    const selectedRecipe = recipes.find(
                      (x) => String(x.id) === String(order.recipeId)
                    );

                    if (!selectedRecipe) return null;

                    const requestedOutputQty = Number(order.plannedQty);
                    const outputPerBatch = Number(selectedRecipe.outputQty);

                    if (
                      !Number.isFinite(requestedOutputQty) ||
                      requestedOutputQty <= 0 ||
                      !Number.isFinite(outputPerBatch) ||
                      outputPerBatch <= 0
                    ) {
                      return null;
                    }

                    const batchQty = requestedOutputQty / outputPerBatch;

                    return (
                      <div className="mt-2 rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f7f5f8)] px-3 py-2.5 text-xs text-[#6D596A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>Request hasil</span>
                          <strong className="text-[#4A3957] dark:text-slate-200">
                            {formatNumber(requestedOutputQty)} {getBarangBaseUnit(selectedRecipe.outputBarang)}
                          </strong>
                        </div>

                        <div className="mt-1 text-[11px] text-[#7B8C84] dark:text-slate-200">
                          = {formatNumber(batchQty)} batch × {formatNumber(outputPerBatch)} {getBarangBaseUnit(selectedRecipe.outputBarang)} per batch
                        </div>

                        <div className="mt-2 border-t border-[var(--erp-tone-e3e0e6)] pt-2 dark:border-slate-700">
                          <div className="mb-1 text-[10px] font-black uppercase tracking-[0.08em] text-[#71857B] dark:text-slate-200">
                            Kebutuhan sesuai BOM
                          </div>

                          <div className="space-y-1.5">
                            {(selectedRecipe.items ?? []).map((item) => {
                              const itemQty = Number(item.qty);
                              if (!Number.isFinite(itemQty) || itemQty <= 0) return null;

                              const requiredQty = itemQty * batchQty;
                              const itemName =
                                item.itemType === "UTILITY"
                                  ? item.name || "Utility"
                                  : item.barang?.name || "Bahan";
                              const itemUnit =
                                item.unit ||
                                item.barang?.baseUnit ||
                                item.barang?.unit ||
                                "";

                              return (
                                <div
                                  key={item.id}
                                  className="flex items-center justify-between gap-3 rounded-lg bg-white/70 px-2.5 py-1.5 dark:bg-slate-900/80"
                                >
                                  <span className="min-w-0 truncate font-semibold text-[#634F60] dark:text-slate-200">
                                    {itemName}
                                  </span>
                                  <span className="shrink-0 font-black text-[#4A3957] dark:text-slate-200">
                                    {formatNumber(requiredQty)} {itemUnit}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </Field>
              </div>

              <div className="mt-3">
                <Field label="Catatan">
                  <textarea
                    rows={2}
                    value={
                      order.note
                    }
                    onChange={(e) =>
                      setOrder({
                        ...order,
                        note:
                          e.target
                            .value,
                      })
                    }
                    placeholder="Catatan produksi, batch, atau instruksi..."
                  />
                </Field>
              </div>

              <div className="mt-6 flex flex-col-reverse gap-2 border-t border-[var(--erp-tone-eceaed)] pt-5 sm:flex-row sm:justify-end dark:border-slate-700">
                <button
                  type="button"
                  onClick={() =>
                    setShowOrder(
                      false
                    )
                  }
                  disabled={
                    savingOrder
                  }
                  className="rounded-xl border border-[var(--erp-tone-dedae1)] bg-card px-5 py-2.5 text-sm font-bold text-[#6A5867] transition hover:bg-[var(--erp-panel-tone-f8f7f9)] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Batal
                </button>

                <button
                  type="button"
                  onClick={
                    createOrder
                  }
                  disabled={
                    savingOrder
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--erp-tone-4a3957)] to-[var(--erp-tone-7b5375)] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-[#4A3957]/15 transition hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingOrder ? (
                    <>
                      <Loader2
                        size={
                          15
                        }
                        className="animate-spin"
                      />
                      Membuat...
                    </>
                  ) : (
                    <>
                      <Factory
                        size={
                          15
                        }
                      />
                      Buat Order
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {completeDialog && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[var(--erp-tone-1b1421)]/65 p-3 backdrop-blur-sm sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="complete-manufacture-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !completingOrder) {
              setCompleteDialog(null);
            }
          }}
        >
          <div className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[var(--erp-tone-e2dee5)] bg-card shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:max-h-[calc(100dvh-2.5rem)]">
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--erp-tone-eceaed)] bg-[var(--erp-panel-tone-faf9fa)] p-5 dark:border-slate-700 dark:bg-slate-800">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-e9e6ec)] text-[#483556] dark:bg-slate-800 dark:text-slate-200">
                  <CheckCircle2 size={21} />
                </div>
                <div>
                  <h2 id="complete-manufacture-title" className="text-base font-black text-[#392E42] dark:text-slate-200">
                    Selesaikan produksi
                  </h2>
                  <p className="mt-1 text-xs text-[#7F737D] dark:text-slate-200">
                    Order {completeDialog.number} • {completeDialog.outletName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCompleteDialog(null)}
                disabled={completingOrder}
                className="rounded-xl p-2 text-[#829189] transition hover:bg-[var(--erp-panel-tone-eeecef)] disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-700"
                aria-label="Tutup dialog"
              >
                <X size={18} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-5">
              <label className="block">
                <span className="mb-2 block text-xs font-black text-[#665463] dark:text-slate-200">
                  Hasil produksi aktual
                </span>
                <span className="mb-2 block text-[11px] text-[#84938B] dark:text-slate-400">
                  Standar Recipe/BOM: {formatNumber(completeDialog.standardProducedQty)} {completeDialog.outputUnit}
                </span>
                <input
                  autoFocus
                  type="text"
                  inputMode="decimal"
                  value={completeDialog.producedQty}
                  onChange={(event) =>
                    setCompleteDialog((current) =>
                      current
                        ? { ...current, producedQty: event.target.value }
                        : current
                    )
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void confirmComplete();
                    if (event.key === "Escape" && !completingOrder) {
                      setCompleteDialog(null);
                    }
                  }}
                  className="w-full rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card px-4 py-3 text-lg font-black text-[#392E42] outline-none transition focus:border-[var(--erp-tone-886082)] focus:ring-4 focus:ring-[var(--erp-tone-886082)]/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-emerald-500"
                  placeholder="Masukkan jumlah"
                />
              </label>
              <div className="space-y-3 rounded-2xl border border-[var(--erp-tone-e2dee5)] bg-[var(--erp-panel-tone-faf9fa)] p-4 dark:border-slate-700 dark:bg-slate-800">
                <div>
                  <p className="text-xs font-black text-[#392E42] dark:text-slate-100">Pemakaian bahan aktual</p>
                  <p className="mt-1 text-[11px] leading-5 text-[#7D8B84] dark:text-slate-300">Angka rencana dari BOM ditampilkan sebagai acuan. Ubah sesuai berat bahan yang benar-benar digunakan.</p>
                </div>
                {completeDialog.materials.map((material, index) => {
                  const check = completionMaterialChecks[index];
                  const isStock = material.itemType === "STOCK" && material.barangId != null;
                  return (
                    <label key={`${material.itemId}-${index}`} className="block rounded-xl border border-[var(--erp-tone-e8e6ea)] bg-card p-3 dark:border-slate-700 dark:bg-slate-900">
                      <span className="mb-2 flex flex-wrap items-start justify-between gap-2 text-xs font-bold text-[#665463] dark:text-slate-200">
                        <span>{material.name}{!isStock && <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[9px] font-black text-amber-700 dark:bg-amber-950 dark:text-amber-200">UTILITY</span>}</span>
                        <span className="font-medium text-[#84938B] dark:text-slate-400">Standar: {formatNumber(material.plannedQty)} {material.unit}</span>
                      </span>
                      {isStock && (
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                          <span className="text-[#7F737D] dark:text-slate-300">Stok tersedia: <strong className="text-[#392E42] dark:text-slate-100">{formatNumber(material.availableQty)} {material.unit}</strong></span>
                          {!completionStockLoaded ? (
                            <span className="font-bold text-slate-500">Memuat stok…</span>
                          ) : check?.insufficient ? (
                            <span className="font-bold text-red-600 dark:text-red-300">Kurang {formatNumber(Math.abs(check.remainingQty))} {material.unit}</span>
                          ) : check?.actualQty > 0 ? (
                            <span className="font-bold text-emerald-700 dark:text-emerald-300">Stok mencukupi</span>
                          ) : (
                            <span className="font-semibold text-[#84938B] dark:text-slate-400">Isi pemakaian aktual</span>
                          )}
                        </div>
                      )}
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={material.actualQty}
                          onChange={(event) => setCompleteDialog((current) => current ? ({
                            ...current,
                            materials: current.materials.map((entry, entryIndex) => entryIndex === index ? { ...entry, actualQty: event.target.value } : entry),
                          }) : current)}
                          className={`w-full rounded-xl border bg-card px-4 py-3 pr-16 text-sm font-black text-[#392E42] outline-none transition focus:border-[var(--erp-tone-886082)] focus:ring-4 focus:ring-[var(--erp-tone-886082)]/10 dark:bg-slate-900 dark:text-slate-100 ${check?.insufficient ? "border-red-400 dark:border-red-500" : "border-[var(--erp-tone-e2dee5)] dark:border-slate-600"}`}
                          placeholder="Pemakaian aktual"
                        />
                        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-[#819087] dark:text-slate-400">{material.unit}</span>
                      </div>
                      {check?.insufficient && (
                        <p className="mt-1.5 text-[10px] font-semibold text-red-600 dark:text-red-300">Pemakaian aktual melebihi stok tersedia.</p>
                      )}
                    </label>
                  );
                })}
              </div>
              <div className={`rounded-xl border px-3 py-2.5 text-xs leading-5 ${!completionStockLoaded ? "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300" : completionHasStockShortage ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200" : completionHasMissingQty || completionProducedQty <= 0 ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200" : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"}`}>
                {!completionStockLoaded ? "Ketersediaan stok outlet belum siap. Tombol konfirmasi akan aktif setelah stok berhasil dimuat." : completionHasStockShortage ? "Stok tidak mencukupi untuk pemakaian aktual yang dimasukkan. Kurangi qty atau tambahkan stok sebelum konfirmasi." : completionHasMissingQty ? "Lengkapi pemakaian aktual seluruh komponen terlebih dahulu." : completionProducedQty <= 0 ? "Masukkan hasil produksi aktual lebih besar dari 0." : "Stok mencukupi. Produksi siap dikonfirmasi."}
              </div>
              <p className="text-xs leading-5 text-[#7D8B84] dark:text-slate-200">
                Setelah dikonfirmasi, stok bahan baku berkurang sesuai pemakaian aktual dan stok produk hasil bertambah sesuai hasil aktual. Standar Recipe/BOM tidak diubah.
              </p>
            </div>

            <div className="flex shrink-0 justify-end gap-2 border-t border-[var(--erp-tone-eceaed)] bg-[#FBFBFB] p-4 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setCompleteDialog(null)}
                disabled={completingOrder}
                className="rounded-xl border border-[var(--erp-tone-ddd9e0)] bg-card px-4 py-2.5 text-xs font-bold text-[#665463] transition hover:bg-[var(--erp-panel-tone-f5f3f6)] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void confirmComplete()}
                disabled={completingOrder || !canConfirmCompletion}
                title={!completionStockLoaded ? "Menunggu data stok outlet" : completionHasStockShortage ? "Stok bahan tidak mencukupi" : completionHasMissingQty ? "Lengkapi pemakaian aktual semua bahan" : completionProducedQty <= 0 ? "Masukkan hasil produksi aktual" : "Konfirmasi produksi"}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--erp-tone-6f4368)] px-4 py-2.5 text-xs font-black text-white shadow-sm transition hover:bg-[var(--erp-tone-4a3957)] disabled:cursor-not-allowed disabled:bg-[#AAB9B1] disabled:opacity-70 dark:hover:bg-slate-700 dark:disabled:bg-slate-600"
              >
                {completingOrder ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Memproses...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={14} />
                    Konfirmasi Produksi
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ===========================================================
 * RECIPE CARD
 * =========================================================== */

function RecipeCard({
  recipe,
  selectedOutletId,
  getOutletStock,
  onEdit,
  onDelete,
  onDownloadReceipt,
  exportingReceipt,
  canEdit,
  canDelete,
}: {
  recipe: Recipe;
  selectedOutletId: string;
  getOutletStock: (
    barangId: number
  ) => number;
  onEdit: (
    recipe: Recipe
  ) => void;
  onDelete: (
    id: number
  ) => void;
  onDownloadReceipt: (recipe: Recipe) => void;
  exportingReceipt: boolean;
  canEdit: boolean;
  canDelete: boolean;
}) {
  return (
    <article className="group overflow-hidden rounded-[24px] border border-[var(--erp-tone-e2dee5)] bg-card shadow-[0_10px_30px_rgba(35,56,47,0.045)] transition duration-300 hover:-translate-y-1 hover:border-[#C8DAD2] hover:shadow-[0_20px_45px_rgba(35,56,47,0.09)] dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600">
      <div className="border-b border-[var(--erp-tone-f0eef1)] bg-gradient-to-br from-[#FCFCFC] to-[var(--erp-tone-f7f6f8)] p-5 dark:border-slate-700 dark:from-slate-900 dark:to-slate-800">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[#6F4368] dark:bg-slate-800 dark:text-slate-200">
              <Package size={18} />
            </div>

            <div className="min-w-0">
              <div className="mb-1 text-[10px] font-black uppercase tracking-[0.14em] text-[#7B5274] dark:text-slate-200">
                {
                  recipe.code
                }
              </div>

              <h3 className="truncate text-base font-black text-[#392E42] dark:text-slate-200">
                {
                  recipe.name
                }
              </h3>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onDownloadReceipt(recipe)}
              disabled={exportingReceipt}
              title="Download struk BOM / resep"
              className="flex items-center gap-1.5 rounded-lg border border-[var(--erp-tone-d9d3dd)] bg-[var(--erp-panel-tone-f2f0f3)] px-2.5 py-2 text-[11px] font-bold text-[#523E62] shadow-sm transition hover:border-[#AFCDBB] hover:bg-[var(--erp-panel-tone-e9e6eb)] disabled:cursor-wait disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300 dark:hover:bg-slate-700"
            >
              {exportingReceipt ? <Loader2 size={12} className="animate-spin" /> : <FileDown size={12} />}
              {exportingReceipt ? "PDF..." : "Struk BOM"}
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => onEdit(recipe)}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--erp-tone-ddd9e0)] bg-card px-2.5 py-2 text-[11px] font-bold text-[#72566D] shadow-sm transition hover:border-[#BFD4C9] hover:bg-[var(--erp-panel-tone-f7f6f8)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700"
              >
                <Pencil size={12} />
                Edit
              </button>
            )}

            {canDelete && (
              <button
                type="button"
                onClick={() =>
                  onDelete(recipe.id)
                }
                className="flex items-center gap-1.5 rounded-lg border border-[#F0D7D7] bg-[#FFF8F8] px-2.5 py-2 text-[11px] font-bold text-[#B55B5B] shadow-sm transition hover:border-[#E7BABA] hover:bg-[#FFF0F0] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700"
                title="Hapus BOM / resep"
              >
                <Trash2 size={12} />
                Hapus
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="p-5">
        <div className="rounded-2xl border border-[var(--erp-tone-e7e4e9)] bg-[#FBFBFB] p-4 dark:border-slate-700 dark:bg-slate-800">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-[0.13em] text-[#95A19B] dark:text-slate-200">
              Produk Hasil
            </span>

            <ArrowUpRight
              size={14}
              className="text-[#9BA9A2] dark:text-slate-200"
            />
          </div>

          <div className="font-black text-[#392E42] dark:text-slate-200">
            {
              recipe.outputBarang
                ?.name
            }
          </div>

          <div className="mt-1 text-xs font-semibold text-[#788881] dark:text-slate-200">
            {formatNumber(
              recipe.outputQty
            )}{" "}
            {recipe
              .outputBarang
              ?.baseUnit ||
              recipe
                .outputBarang
                ?.unit}
            {" / batch"}
          </div>

          {selectedOutletId &&
            recipe.outputBarang && (
              <div className="mt-4 flex items-center justify-between rounded-xl border border-[var(--erp-tone-eae8ec)] bg-card px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900">
                <div className="flex items-center gap-2">
                  <PackageCheck
                    size={14}
                    className="text-[#7B5074] dark:text-slate-200"
                  />

                  <span className="text-[11px] font-semibold text-[#788881] dark:text-slate-200">
                    Stock outlet
                  </span>
                </div>

                <span className="text-sm font-black text-[#6F4368] dark:text-slate-200">
                  {formatNumber(
                    getOutletStock(
                      recipe
                        .outputBarang
                        .id
                    )
                  )}{" "}
                  {recipe
                    .outputBarang
                    .baseUnit ||
                    recipe
                      .outputBarang
                      .unit}
                </span>
              </div>
            )}
        </div>

        <div className="mt-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f3f1f4)] text-[#785F74] dark:bg-slate-800 dark:text-slate-200">
              <Boxes size={14} />
            </div>

            <span className="text-[10px] font-black uppercase tracking-[0.13em] text-[#84918B] dark:text-slate-200">
              Komponen
            </span>
          </div>

          <span className="rounded-full bg-[var(--erp-panel-tone-f5f4f5)] px-2 py-1 text-[10px] font-black text-[#76847E] dark:bg-slate-800 dark:text-slate-200">
            {
              recipe.items
                ?.length ??
              0
            }
          </span>
        </div>

        <div className="mt-3 space-y-2">
          {recipe.items?.map(
            (item) => {
              const utility =
                item.itemType ===
                "UTILITY";

              const stock =
                item.barang
                  ? getOutletStock(
                      item.barang
                        .id
                    )
                  : 0;

              const required =
                Number(
                  item.qty ?? 0
                );

              const stockUnit =
                getStockUnitLabel(item.barang);

              const bomUnit =
                item.unit ||
                getBarangBaseUnit(item.barang);

              const comparableUnits =
                utility ||
                !item.barang ||
                stockUnit.toLowerCase() ===
                  bomUnit.toLowerCase();

              const insufficient =
                !utility &&
                Boolean(item.barang) &&
                comparableUnits &&
                stock < required;

              return (
                <div
                  key={
                    item.id
                  }
                  className="rounded-xl border border-[var(--erp-tone-f0eef1)] bg-[#FCFDFC] px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-[#524959] dark:text-slate-200">
                        {utility
                          ? item.name
                          : item
                              .barang
                              ?.name}
                      </div>

                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[#98A49F] dark:text-slate-200">
                        {utility ? (
                          <>
                            <span className="rounded bg-[#FBF3E7] px-1.5 py-0.5 font-bold text-[#A87932] dark:bg-slate-800 dark:text-slate-200">
                              UTILITY
                            </span>

                            <span>
                              Non-stock
                            </span>
                          </>
                        ) : (
                          <span>
                            {
                              item
                                .barang
                                ?.code
                            }
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <div className="text-xs font-black text-[#4F4556] dark:text-slate-200">
                        {formatNumber(
                          item.qty
                        )}{" "}
                        {item.unit ||
                          item
                            .barang
                            ?.baseUnit ||
                          item
                            .barang
                            ?.unit}
                      </div>
                    </div>
                  </div>

                  {!utility &&
                    selectedOutletId && (
                      <div className="mt-2 flex items-center justify-between border-t border-[var(--erp-tone-f1eff2)] pt-2 dark:border-slate-700">
                        <span className="text-[10px] font-semibold text-[#9AA6A0] dark:text-slate-200">
                          Stock outlet
                        </span>

                        <span
                          className={`text-[11px] font-black ${
                            insufficient
                              ? "text-[#C35C5C]"
                              : "text-[#7B5074]"
                          }`}
                        >
                          {formatNumber(
                            stock
                          )}{" "}
                          {item
                            .barang
                            ?.baseUnit ||
                            item
                              .barang
                              ?.unit}
                        </span>
                      </div>
                    )}

                  {utility && (
                    <div className="mt-2 border-t border-[var(--erp-tone-f1eff2)] pt-2 text-right text-[9px] font-bold uppercase tracking-wider text-[#B1884B] dark:border-slate-700 dark:text-slate-200">
                      Tidak mengurangi
                      stock
                    </div>
                  )}
                </div>
              );
            }
          )}
        </div>
      </div>
    </article>
  );
}

/* ===========================================================
 * SEARCHABLE BARANG SELECT
 * =========================================================== */

function SearchableBarangSelect({
  value,
  onChange,
  barangs,
  outletStockMap,
  placeholder = "Pilih barang...",
}: {
  value: string;

  onChange: (
    value: string
  ) => void;

  barangs: Barang[];

  outletStockMap?: Map<
    number,
    number
  >;

  placeholder?: string;
}) {
  const [open, setOpen] =
    useState(false);

  const [search, setSearch] =
    useState("");

  const selected =
    barangs.find(
      (b) =>
        String(b.id) ===
        String(value)
    );

  const getStock = (
    barangId: number
  ) =>
    Number(
      outletStockMap?.get(
        Number(barangId)
      ) ?? 0
    );

  const filtered =
    useMemo(() => {
      const keyword =
        search
          .trim()
          .toLowerCase();

      if (!keyword) {
        return barangs;
      }

      return barangs.filter(
        (barang) =>
          barang.code
            .toLowerCase()
            .includes(
              keyword
            ) ||
          barang.name
            .toLowerCase()
            .includes(
              keyword
            )
      );
    }, [
      barangs,
      search,
    ]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen(
            (current) =>
              !current
          );

          setSearch("");
        }}
        className={`flex min-h-[46px] w-full items-center justify-between rounded-xl border bg-card px-3.5 text-left outline-none transition ${
          open
            ? "border-[var(--erp-tone-886082)] ring-4 ring-[var(--erp-tone-886082)]/10"
            : "border-[var(--erp-tone-e2dee5)] hover:border-[#C4D7CD]"
        }`}
      >
        {selected ? (
          <div className="min-w-0">
            <div className="truncate text-xs font-black text-[#483A53] dark:text-slate-200">
              {
                selected.code
              }
            </div>

            <div className="mt-0.5 truncate text-xs text-[#7C8B84] dark:text-slate-200">
              {
                selected.name
              }
            </div>
          </div>
        ) : (
          <span className="text-xs text-[#A0AAA5] dark:text-slate-200">
            {
              placeholder
            }
          </span>
        )}

        <ChevronDown
          size={16}
          className={`ml-3 shrink-0 text-[#83918B] transition ${
            open
              ? "rotate-180"
              : ""
          }`}
        />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() =>
              setOpen(false)
            }
          />

          <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-[var(--erp-tone-dedbe1)] bg-card shadow-[0_20px_50px_rgba(25,45,36,0.16)] dark:border-slate-700 dark:bg-slate-900">
            <div className="border-b border-[var(--erp-tone-eceaed)] bg-[#FBFBFB] p-3 dark:border-slate-700 dark:bg-slate-800">
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9BA7A1] dark:text-slate-200"
                />

                <input
                  autoFocus
                  value={
                    search
                  }
                  onChange={(e) =>
                    setSearch(
                      e.target
                        .value
                    )
                  }
                  onClick={(e) =>
                    e.stopPropagation()
                  }
                  placeholder="Cari kode atau nama barang..."
                  className="w-full rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card py-2.5 pl-9 pr-3 text-xs outline-none focus:border-[var(--erp-tone-886082)] focus:ring-4 focus:ring-[var(--erp-tone-886082)]/10 dark:border-slate-700 dark:bg-slate-900 dark:focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto">
              {filtered.length ? (
                filtered.map(
                  (
                    barang
                  ) => {
                    const isSelected =
                      String(
                        barang.id
                      ) ===
                      String(
                        value
                      );

                    const stock =
                      getStock(
                        barang.id
                      );

                    return (
                      <button
                        key={
                          barang.id
                        }
                        type="button"
                        onClick={() => {
                          onChange(
                            String(
                              barang.id
                            )
                          );

                          setOpen(
                            false
                          );

                          setSearch(
                            ""
                          );
                        }}
                        className={`w-full border-b border-[var(--erp-tone-f2f1f3)] px-3.5 py-3 text-left transition last:border-0 ${
                          isSelected
                            ? "bg-[var(--erp-panel-tone-efedf0)]"
                            : "bg-card hover:bg-[var(--erp-panel-tone-f9f8f9)]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="truncate text-xs font-black text-[#483A53] dark:text-slate-200">
                              {
                                barang.code
                              }
                            </div>

                            <div className="mt-0.5 truncate text-xs text-[#756773] dark:text-slate-200">
                              {
                                barang.name
                              }
                            </div>
                          </div>

                          <div
                            className={`shrink-0 rounded-lg px-2 py-1 text-[9px] font-black ${
                              stock >
                              0
                                ? "bg-[var(--erp-panel-tone-f1eff3)] text-[#7B5074]"
                                : "bg-[#FFF0F0] text-[#B55B5B]"
                            }`}
                          >
                            {formatNumber(
                              stock
                            )}{" "}
                            {getStockUnitLabel(
                              barang
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  }
                )
              ) : (
                <div className="px-6 py-10 text-center">
                  <Search
                    size={22}
                    className="mx-auto text-[#B1BDB7] dark:text-slate-200"
                  />

                  <div className="mt-2 text-xs font-bold text-[#786A76] dark:text-slate-200">
                    Barang tidak
                    ditemukan
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-[var(--erp-tone-eceaed)] bg-[#FBFBFB] px-3.5 py-2 text-[10px] font-semibold text-[#98A49F] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              Menampilkan{" "}
              {
                filtered.length
              }{" "}
              dari{" "}
              {
                barangs.length
              }{" "}
              barang
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ===========================================================
 * FIELD
 * =========================================================== */

function Field({
  label,
  children,
  required = false,
}: {
  label: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <label className="block">
      <div className="mb-1.5 flex items-center gap-1 text-[10px] font-black uppercase tracking-[0.12em] text-[#84918B] dark:text-slate-200">
        {label}

        {required && (
          <span className="text-[#B85E5E] dark:text-slate-200">
            *
          </span>
        )}
      </div>

      <div className="[&>input]:w-full [&>input]:rounded-xl [&>input]:border [&>input]:border-[var(--erp-tone-e2dee5)] [&>input]:bg-white [&>input]:px-3.5 [&>input]:py-2.5 [&>input]:text-sm [&>input]:outline-none [&>input]:transition [&>input]:focus:border-[var(--erp-tone-886082)] [&>input]:focus:ring-4 [&>input]:focus:ring-[var(--erp-tone-886082)]/10 [&>select]:w-full [&>select]:rounded-xl [&>select]:border [&>select]:border-[var(--erp-tone-e2dee5)] [&>select]:bg-white [&>select]:px-3.5 [&>select]:py-2.5 [&>select]:text-sm [&>select]:outline-none [&>select]:focus:border-[var(--erp-tone-886082)] [&>select]:focus:ring-4 [&>select]:focus:ring-[var(--erp-tone-886082)]/10 [&>textarea]:w-full [&>textarea]:resize-none [&>textarea]:rounded-xl [&>textarea]:border [&>textarea]:border-[var(--erp-tone-e2dee5)] [&>textarea]:bg-white [&>textarea]:px-3.5 [&>textarea]:py-2.5 [&>textarea]:text-sm [&>textarea]:outline-none [&>textarea]:focus:border-[var(--erp-tone-886082)] [&>textarea]:focus:ring-4 [&>textarea]:focus:ring-[var(--erp-tone-886082)]/10 [&>input]:dark:border-slate-700 [&>input]:dark:bg-slate-900 [&>select]:dark:border-slate-700 [&>select]:dark:bg-slate-900 [&>textarea]:dark:border-slate-700 [&>textarea]:dark:bg-slate-900">
        {children}
      </div>
    </label>
  );
}

/* ===========================================================
 * SUMMARY CARD
 * =========================================================== */

function SummaryCard({
  icon,
  label,
  value,
  description,
  accent = "green",
}: {
  icon: ReactNode;
  label: string;
  value: number;
  description: string;
  accent?:
    | "green"
    | "amber"
    | "red";
}) {
  const styles = {
    green: {
      icon: "bg-[var(--erp-panel-tone-efedf0)] text-[#6F4368] dark:bg-slate-800 dark:text-slate-200",
      dot: "bg-[var(--erp-tone-7b5375)]",
    },

    amber: {
      icon: "bg-[#FBF3E7] text-[#A87932] dark:bg-slate-800 dark:text-slate-200",
      dot: "bg-[#C28D42]",
    },

    red: {
      icon: "bg-[#FFF0F0] text-[#B55B5B] dark:bg-slate-800 dark:text-slate-200",
      dot: "bg-[#C76B6B]",
    },
  };

  return (
    <div className="group rounded-[22px] border border-[var(--erp-tone-e2dee5)] bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${styles[accent].icon}`}
        >
          {icon}
        </div>

        <span
          className={`mt-1 h-2 w-2 rounded-full ${styles[accent].dot}`}
        />
      </div>

      <div className="mt-4">
        <div className="text-[10px] font-black uppercase tracking-[0.13em] text-[#8B9992] dark:text-slate-200">
          {label}
        </div>

        <div className="mt-1 text-2xl font-black tracking-tight text-[#392E42] dark:text-slate-200">
          {formatNumber(
            value
          )}
        </div>

        <div className="mt-1 text-[11px] font-medium text-[#98A49F] dark:text-slate-200">
          {description}
        </div>
      </div>
    </div>
  );
}

/* ===========================================================
 * STATUS BADGE
 * =========================================================== */

function StatusBadge({
  status,
}: {
  status: string;
}) {
  const normalized =
    normalizeStatus(
      status
    );

  const config: Record<
    string,
    {
      label: string;
      className: string;
      dot: string;
    }
  > = {
    COMPLETED: {
      label: "COMPLETED",
      className:
        "bg-[var(--erp-panel-tone-f0eef1)] text-[#59436A] border-[var(--erp-tone-ded9e2)] dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700",
      dot: "bg-[var(--erp-tone-7b5375)]",
    },

    CANCELLED: {
      label: "CANCELLED",
      className:
        "bg-[#FFF0F0] text-[#B55B5B] border-[#F1D6D6] dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700",
      dot: "bg-[#C76B6B]",
    },

    PROCESSING: {
      label: "PROCESSING",
      className:
        "bg-[#EEF4FA] text-[#52759A] border-[#D8E5F0] dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700",
      dot: "bg-[#678CAF]",
    },

    PLANNED: {
      label: "PLANNED",
      className:
        "bg-[#FBF3E7] text-[#A87932] border-[#F0DFC2] dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700",
      dot: "bg-[#C18C41]",
    },
  };

  const item =
    config[normalized] ?? {
      label:
        status ||
        "UNKNOWN",

      className:
        "bg-[var(--erp-panel-tone-f3f2f4)] text-[#7A6F78] border-[var(--erp-tone-e3e1e4)] dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700",

      dot: "bg-[#8B9992]",
    };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[9px] font-black tracking-[0.08em] ${item.className}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${item.dot}`}
      />

      {item.label}
    </span>
  );
}

/* ===========================================================
 * EMPTY STATE
 * =========================================================== */

function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}) {
  return (
    <div className="mx-auto max-w-md">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-f3f1f4)] text-[#71857B] dark:bg-slate-800 dark:text-slate-200">
        {icon}
      </div>

      <div className="mt-4 text-sm font-black text-[#574E5E] dark:text-slate-200">
        {title}
      </div>

      <div className="mx-auto mt-1 max-w-sm text-xs leading-5 text-[#98A49F] dark:text-slate-200">
        {description}
      </div>

      {action && (
        <button
          type="button"
          onClick={
            action.onClick
          }
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[var(--erp-tone-6f4368)] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--erp-tone-4a3957)] dark:hover:bg-slate-700"
        >
          <Plus size={14} />
          {
            action.label
          }
        </button>
      )}
    </div>
  );
}

/* ===========================================================
 * ORDER LOADING
 * =========================================================== */

function OrderLoadingRows() {
  return (
    <>
      {Array.from({
        length: 5,
      }).map((_, index) => (
        <tr
          key={index}
          className="border-b border-[var(--erp-tone-f1eff2)] dark:border-slate-700"
        >
          {Array.from({
            length: 9,
          }).map(
            (_, column) => (
              <td
                key={column}
                className="px-5 py-5"
              >
                <div className="h-4 animate-pulse rounded-lg bg-[var(--erp-panel-tone-f0eef1)] dark:bg-slate-800" />
              </td>
            )
          )}
        </tr>
      ))}
    </>
  );
}

/* ===========================================================
 * RECIPE LOADING
 * =========================================================== */

function RecipeLoadingGrid() {
  return (
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({
        length: 6,
      }).map((_, index) => (
        <div
          key={index}
          className="overflow-hidden rounded-[24px] border border-[var(--erp-tone-e2dee5)] bg-card dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="h-28 animate-pulse bg-[var(--erp-panel-tone-f2f1f3)] dark:bg-slate-800" />

          <div className="space-y-3 p-5">
            <div className="h-20 animate-pulse rounded-2xl bg-[var(--erp-panel-tone-f4f3f4)] dark:bg-slate-800" />

            <div className="h-4 w-1/2 animate-pulse rounded bg-[var(--erp-panel-tone-f0eef1)] dark:bg-slate-800" />

            <div className="h-10 animate-pulse rounded-xl bg-[var(--erp-panel-tone-f4f3f4)] dark:bg-slate-800" />

            <div className="h-10 animate-pulse rounded-xl bg-[var(--erp-panel-tone-f4f3f4)] dark:bg-slate-800" />
          </div>
        </div>
      ))}
    </div>
  );
}