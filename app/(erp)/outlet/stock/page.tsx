"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  Search,
  RefreshCw,
  Package,
  Warehouse,
  ChevronDown,
  ClipboardCheck,
  LockKeyhole,
  History,
  X,
  CalendarDays,
  ArrowUp,
  ArrowDown,
  Minus,
  ArrowDownCircle,
  ArrowUpCircle,
  Info,
  Boxes,
  TrendingUp,
  TrendingDown,
  Activity,
  ShieldCheck,
  Barcode,
  Scale,
  CircleCheck,
  AlertTriangle,
  CircleX,
  SlidersHorizontal,
  ChevronRight,
  WalletCards,
  ArrowLeftRight,
  Truck,
  Receipt,
  Trash2,
  Wrench,
  ShoppingCart,
  Factory,
  FileCheck2,
  PackagePlus,
  PackageMinus,
} from "lucide-react";

type Outlet = {
  id: number;
  code: string;
  name: string;
};

type CurrentUser = {
  id: number;
  role: string;
  outletId: number | null;
  outlet?: {
    id: number;
    code: string;
    name: string;
  } | null;
};

type LastOpname = {
  opnameId: number;
  code: string;
  date: string;
  status: string;
  systemQty: number;
  physicalQty: number;
  difference: number;
  note: string | null;
};

type BarangCategory = {
  id?: number;
  name?: string | null;
  nama?: string | null;
  code?: string | null;
  kode?: string | null;
};

type Barang = {
  id: number;
  code: string;
  name: string;
  unit: string;

  baseUnit: string | null;
  conversionRate: number;

  barcode: string | null;

  purchasePrice: number;
  sellingPrice: number;
  minimumStock: number;

  /*
   * Support beberapa kemungkinan bentuk response
   * dari API master Barang.
   */
  category?: BarangCategory | null;
  kategori?: BarangCategory | null;
  categoryName?: string | null;
  kategoriName?: string | null;
  categoryId?: number | null;
  kategoriId?: number | null;

  displayUnit?: string;
  conversionLabel?: string;

  stockDisplayQty?: number;
  stockDisplayUnit?: string;

  convertedStockQty?: number;
  convertedStockUnit?: string;

  minimumStockDisplayQty?: number;
  minimumStockDisplayUnit?: string;

  minimumStockConvertedQty?: number;
  minimumStockConvertedUnit?: string;
};

type Stock = {
  id: number;
  outletId: number;
  barangId: number;

  stock: number;

  minimumStock: number;
  averageCost: number;

  /*
   * Harga transaksi IN terakhir yang sudah tercatat/received.
   * Field ini hanya dipakai di frontend dan tidak mengubah DB.
   */
  lastReceivedPrice?: number;
  lastReceivedDate?: string | null;
  lastReceivedSource?: string | null;

  // Harga resmi dari GET /api/outlet/stock.
  // latestPurchasePrice sudah memakai prioritas receipt outlet
  // lalu fallback OutletBarang.harga.
  price?: {
    latestPurchasePrice: number | null;
    latestPurchasePriceFormatted: string | null;
    latestTransactionDate: string | null;
    latestReceiptNumber: string | null;
    latestSupplierId: number | null;
    latestSupplier: {
      id: number;
      code: string | null;
      name: string;
    } | null;
    source: "OutletReceiptItem.price" | "OutletBarang.harga" | "NO_PRICE";
    hasTransaction: boolean;
    masterPurchasePrice: number;
    masterPurchasePriceFormatted: string | null;
  };

  displayQty?: number;
  displayUnit?: string;

  convertedStockQty?: number;
  convertedStockUnit?: string;

  baseQty?: number;
  baseUnit?: string;

  conversionRate?: number;
  conversionLabel?: string;

  minimumStockBaseQty?: number;
  minimumStockDisplayQty?: number;
  minimumStockDisplayUnit?: string;

  minimumStockConvertedQty?: number;
  minimumStockConvertedUnit?: string;

  // Be tolerant if the stock API exposes category at stock level.
  category?: BarangCategory | string | null;
  kategori?: BarangCategory | string | null;
  categoryName?: string | null;
  kategoriName?: string | null;
  categoryId?: number | null;
  kategoriId?: number | null;

  barang: Barang;

  outlet: {
    id: number;
    code: string;
    name: string;
  };

  lastOpname: LastOpname | null;
};

type ApiResponse = {
  success: boolean;
  data: Stock[];

  summary?: {
    totalStockItems?: number;
    totalStockQty?: number;
    totalConvertedStockQty?: number;
    itemsWithOpname?: number;
    itemsWithoutOpname?: number;
  };

  message?: string;
};

type HistoryBarang = {
  id: number;
  code: string;
  name: string;
  unit: string;
  barcode: string | null;
};

type HistoryRow = {
  id: string;

  date: string;

  type: string;

  direction: "IN" | "OUT" | "INFO";

  number: string | null;

  outletId: number | null;

  barangId: number;

  qty: number;

  stockBefore: number | null;

  stockAfter: number | null;

  status: string | null;

  description: string | null;

  source: string;

  /*
   * Harga snapshot transaksi.
   * API history dapat memakai salah satu nama field berikut
   * tergantung source transaksi, sehingga helper di bawah
   * membaca semuanya secara tolerant.
   */
  price?: number | string | null;
  unitPrice?: number | string | null;
  purchasePrice?: number | string | null;
  costPrice?: number | string | null;
  averageCost?: number | string | null;
  harga?: number | string | null;
  hargaBeli?: number | string | null;
  transactionPrice?: number | string | null;
  transactionUnitPrice?: number | string | null;

  barang: HistoryBarang | null;

  user?: {
    id: number;
    name?: string | null;
    username?: string | null;
  } | null;

  outlet?: {
    id: number;
    code: string;
    name: string;
  } | null;

  fromOutlet?: {
    id: number;
    code: string;
    name: string;
  } | null;

  toOutlet?: {
    id: number;
    code: string;
    name: string;
  } | null;
};

type HistoryResponse = {
  success: boolean;

  data: HistoryRow[];

  summary?: {
    total: number;
    stockIn: number;
    stockOut: number;
    informational: number;
  };

  message?: string;
};

export default function OutletStockPage() {
  const [data, setData] = useState<Stock[]>([]);

  // Nilai total resmi dari API Dashboard Outlet untuk memastikan
  // KPI halaman Stock Outlet sama persis dengan Dashboard.
  // null berarti gunakan kalkulasi lokal sebagai fallback.
  const [dashboardStockValue, setDashboardStockValue] =
    useState<number | null>(null);

  const [outlets, setOutlets] =
    useState<Outlet[]>([]);

  const [outletId, setOutletId] =
    useState("");

  const [currentUser, setCurrentUser] =
    useState<CurrentUser | null>(null);

  const [loadingUser, setLoadingUser] =
    useState(true);

  const [search, setSearch] =
    useState("");

  const [categoryFilter, setCategoryFilter] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [loadingOutlet, setLoadingOutlet] =
    useState(true);

  const [error, setError] =
    useState("");

  const [selectedHistory, setSelectedHistory] =
    useState<Stock | null>(null);

  const [historyData, setHistoryData] =
    useState<HistoryRow[]>([]);

  const [historySummary, setHistorySummary] =
    useState({
      total: 0,
      stockIn: 0,
      stockOut: 0,
      informational: 0,
    });

  const [historyLoading, setHistoryLoading] =
    useState(false);

  const [historyError, setHistoryError] =
    useState("");

  // =====================================================
  // ROLE
  // =====================================================

  function normalizeRole(role: unknown) {
    return String(role || "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "_");
  }

  function isOutletAdmin(
    user: CurrentUser | null = currentUser
  ) {
    const role = normalizeRole(user?.role);

    return (
      role === "ADMIN_OUTLET" ||
      role === "OUTLET_ADMIN"
    );
  }

  const lockedOutletId =
    currentUser?.outletId !== null &&
    currentUser?.outletId !== undefined
      ? String(currentUser.outletId)
      : "";

  const outletLocked =
    isOutletAdmin(currentUser) &&
    lockedOutletId !== "";

  // =====================================================
  // FORMAT
  // =====================================================

  function formatNumber(value: number) {
    return Number(value ?? 0).toLocaleString(
      "id-ID",
      {
        maximumFractionDigits: 4,
      }
    );
  }

  function formatCurrency(value: number) {
    return Number(value ?? 0).toLocaleString(
      "id-ID",
      {
        style: "currency",
        currency: "IDR",
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }
    );
  }

  function formatDate(value?: string | null) {
    if (!value) return "-";

    // Tanggal stock movement adalah tanggal kalender transaksi.
    // Hindari pergeseran tanggal akibat parsing UTC midnight.
    const match = String(value).match(/^(\\d{4})-(\\d{2})-(\\d{2})/);
    const date = match
      ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12)
      : new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "-";
    }

    return date.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function formatDateTime(value?: string | null) {
    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "-";
    }

    return date.toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  // =====================================================
  // CATEGORY HELPER
  // =====================================================

  // =====================================================
  // CATEGORY NORMALIZER
  // =====================================================
  //
  // API master Barang pada beberapa versi bisa mengirim
  // kategori dalam bentuk:
  //   1. barang.category.name
  //   2. barang.category.nama
  //   3. barang.kategori.name
  //   4. barang.kategori.nama
  //   5. barang.categoryName / kategoriName
  //   6. category / kategori di level Stock
  //   7. category sebagai string langsung
  //
  // Jangan menganggap hanya satu bentuk response supaya
  // kolom/filter kategori tidak kosong hanya karena serializer
  // API berubah.
  // =====================================================

  function readCategoryName(
    value: unknown
  ): string {
    if (typeof value === "string") {
      return value.trim();
    }

    if (
      value &&
      typeof value === "object"
    ) {
      const row = value as Record<
        string,
        unknown
      >;

      const name =
        row.name ??
        row.nama ??
        row.categoryName ??
        row.kategoriName ??
        row.label ??
        row.title;

      if (
        typeof name === "string" &&
        name.trim()
      ) {
        return name.trim();
      }
    }

    return "";
  }

  function readCategoryCode(
    value: unknown
  ): string {
    if (typeof value === "string") {
      return "";
    }

    if (
      value &&
      typeof value === "object"
    ) {
      const row = value as Record<
        string,
        unknown
      >;

      const code =
        row.code ??
        row.kode ??
        row.categoryCode ??
        row.kategoriCode;

      if (
        typeof code === "string" ||
        typeof code === "number"
      ) {
        return String(code).trim();
      }
    }

    return "";
  }

  function getCategoryName(
    barang?: Barang | null,
    stock?: Stock | null
  ) {
    const candidates: unknown[] = [
      barang?.category,
      barang?.kategori,
      barang?.categoryName,
      barang?.kategoriName,
      // Fallback untuk serializer API yang menaruh kategori
      // langsung pada row stock.
      stock?.category,
      stock?.kategori,
      stock?.categoryName,
      stock?.kategoriName,
    ];

    for (const candidate of candidates) {
      const value =
        readCategoryName(candidate);

      if (value) return value;
    }

    return "Tanpa Kategori";
  }

  function getCategoryCode(
    barang?: Barang | null,
    stock?: Stock | null
  ) {
    const candidates: unknown[] = [
      barang?.category,
      barang?.kategori,
      stock?.category,
      stock?.kategori,
    ];

    for (const candidate of candidates) {
      const value =
        readCategoryCode(candidate);

      if (value) return value;
    }

    return "";
  }

  // =====================================================
  // LOAD CURRENT USER
  // =====================================================

  async function loadCurrentUser() {
    try {
      setLoadingUser(true);

      const res = await fetch("/api/me", {
        cache: "no-store",
      });

      const result = await res.json();

      if (!res.ok) {
        throw new Error(
          result?.message ||
            "Gagal mengambil data user"
        );
      }

      const user =
        result?.user ??
        result?.data?.user ??
        result?.data ??
        result;

      const normalizedUser: CurrentUser = {
        id: Number(user?.id || 0),

        role: String(user?.role || "")
          .trim()
          .toUpperCase()
          .replace(/\s+/g, "_"),

        outletId:
          user?.outletId !== null &&
          user?.outletId !== undefined
            ? Number(user.outletId)
            : null,

        outlet: user?.outlet
          ? {
              id: Number(user.outlet.id),
              code: String(
                user.outlet.code || ""
              ),
              name: String(
                user.outlet.name || ""
              ),
            }
          : null,
      };

      setCurrentUser(normalizedUser);

      const role = normalizeRole(
        normalizedUser.role
      );

      const isAdminOutlet =
        role === "ADMIN_OUTLET" ||
        role === "OUTLET_ADMIN";

      if (
        isAdminOutlet &&
        normalizedUser.outletId !== null &&
        normalizedUser.outletId !== undefined
      ) {
        setOutletId(
          String(normalizedUser.outletId)
        );
      }
    } catch (error) {
      console.error(
        "LOAD CURRENT USER ERROR:",
        error
      );

      setCurrentUser(null);
    } finally {
      setLoadingUser(false);
    }
  }

  // =====================================================
  // LOAD OUTLET
  // =====================================================

  async function loadOutlets() {
    try {
      setLoadingOutlet(true);

      const res = await fetch("/api/outlet", {
        cache: "no-store",
      });

      const result = await res.json();

      if (!res.ok) {
        throw new Error(
          result?.message ||
            "Gagal mengambil data outlet"
        );
      }

      const list = Array.isArray(result)
        ? result
        : Array.isArray(result?.data)
        ? result.data
        : [];

      setOutlets(list);
    } catch (error) {
      console.error(
        "LOAD OUTLET ERROR:",
        error
      );

      setOutlets([]);
    } finally {
      setLoadingOutlet(false);
    }
  }

  // =====================================================
  // HARGA TERAKHIR
  // =====================================================
  /*
   * Harga tidak lagi dihitung dari Stock History. History memuat
   * banyak jenis movement (transfer, delivery, adjustment, dll.)
   * yang dapat membawa averageCost atau snapshot harga berbeda.
   * Sumber harga tunggal mengikuti GET /api/outlet/stock:
   * OutletReceiptItem.price terbaru per outlet + barang, lalu
   * fallback OutletBarang.harga.
   */

  // =====================================================
  // LOAD STOCK
  // =====================================================

  async function loadStock(
    selectedOutlet = outletId
  ) {
    try {
      setLoading(true);
      setError("");
      setDashboardStockValue(null);

      let targetOutlet = selectedOutlet;

      if (
        isOutletAdmin(currentUser) &&
        currentUser?.outletId !== null &&
        currentUser?.outletId !== undefined
      ) {
        targetOutlet = String(
          currentUser.outletId
        );
      }

      const url = targetOutlet
        ? `/api/outlet/stock?outletId=${encodeURIComponent(
            targetOutlet
          )}`
        : "/api/outlet/stock";

      /*
       * ===================================================
       * 1. Ambil current stock
       * ===================================================
       */

      const res = await fetch(url, {
        cache: "no-store",
      });

      const result: ApiResponse =
        await res.json();

      if (!res.ok || !result.success) {
        throw new Error(
          result.message ||
            "Gagal mengambil stock outlet"
        );
      }

      // Untuk ADMIN OUTLET, ambil angka valuasi langsung dari API
      // Dashboard Outlet. Endpoint dashboard dan endpoint stock
      // memakai outlet serta basis OutletStock yang sama.
      // Jika endpoint dashboard tidak tersedia/ditolak, halaman tetap
      // berjalan dengan kalkulasi fallback dari response stock.
      if (isOutletAdmin(currentUser)) {
        try {
          const dashboardRes = await fetch(
            "/api/outlet/dashboard",
            { cache: "no-store" }
          );

          if (dashboardRes.ok) {
            const dashboardResult = await dashboardRes.json();
            const dashboardValue = Number(
              dashboardResult?.data?.totalStockValue
            );

            if (
              dashboardResult?.success === true &&
              Number.isFinite(dashboardValue)
            ) {
              setDashboardStockValue(dashboardValue);
            }
          }
        } catch (dashboardError) {
          console.warn(
            "LOAD OUTLET DASHBOARD STOCK VALUE ERROR:",
            dashboardError
          );
        }
      }

      const stockRows = (
        Array.isArray(result.data)
          ? result.data
          : []
      ).map((row: Stock) => {
        const barang = row?.barang;

        if (!barang) {
          return row;
        }

        // Copy only response aliases; existing DB values are untouched.
        const normalizedBarang: Barang = {
          ...barang,
          category:
            barang.category ??
            row.category ??
            null,
          kategori:
            barang.kategori ??
            row.kategori ??
            null,
          categoryName:
            barang.categoryName ??
            row.categoryName ??
            null,
          kategoriName:
            barang.kategoriName ??
            row.kategoriName ??
            null,
          categoryId:
            barang.categoryId ??
            row.categoryId ??
            null,
          kategoriId:
            barang.kategoriId ??
            row.kategoriId ??
            null,
        };

        return {
          ...row,
          barang: normalizedBarang,
        };
      });

      /*
       * ===================================================
       * 2. Gunakan seluruh baris OutletStock
       * ===================================================
       *
       * Jangan menyaring barang berdasarkan riwayat transaksi.
       * Dashboard menghitung seluruh OutletStock untuk outlet ini.
       * Jika halaman Stock hanya menampilkan barang yang pernah
       * bertransaksi, total nilai Stock akan berbeda dari Dashboard.
       */

      /*
       * ===================================================
       * 3. Gunakan harga resmi dari API stock
       * ===================================================
       *
       * API mengirim price.latestPurchasePrice yang sudah dihitung
       * berdasarkan OutletReceiptItem.price terbaru untuk kombinasi
       * outlet + barang, dengan fallback OutletBarang.harga.
       * Jangan mengambil harga dari Stock History karena history
       * juga berisi transfer, delivery, adjustment, averageCost, dll.
       */
      const stockRowsWithLatestPrice =
        stockRows.map((row) => {
          const apiPrice = row.price;
          const latestPrice =
            apiPrice?.latestPurchasePrice !== null &&
            apiPrice?.latestPurchasePrice !== undefined &&
            Number.isFinite(Number(apiPrice.latestPurchasePrice))
              ? Number(apiPrice.latestPurchasePrice)
              : 0;

          return {
            ...row,
            lastReceivedPrice: latestPrice > 0 ? latestPrice : 0,
            lastReceivedDate:
              apiPrice?.latestTransactionDate || null,
            lastReceivedSource:
              apiPrice?.source || "NO_PRICE",
          };
        });

      /*
       * ===================================================
       * 4. Filter current stock berdasarkan transaksi
       * ===================================================
       *
       * Hanya barang yang mempunyai minimal satu transaksi
       * pada outlet tersebut yang ditampilkan.
       */

      // Seluruh OutletStock ditampilkan agar total qty dan nilai
      // stock pada halaman ini memakai basis data yang sama dengan
      // Dashboard Outlet.
      setData(stockRowsWithLatestPrice);
    } catch (error: any) {
      console.error(
        "LOAD OUTLET STOCK ERROR:",
        error
      );

      setData([]);
      setDashboardStockValue(null);

      setError(
        error?.message ||
          "Gagal mengambil stock outlet"
      );
    } finally {
      setLoading(false);
    }
  }

  // =====================================================
  // INITIAL
  // =====================================================

  useEffect(() => {
    loadCurrentUser();
    loadOutlets();
  }, []);

  // =====================================================
  // LOAD STOCK AFTER USER
  // =====================================================

  useEffect(() => {
    if (loadingUser) return;

    if (
      isOutletAdmin(currentUser) &&
      currentUser?.outletId !== null &&
      currentUser?.outletId !== undefined
    ) {
      const id = String(
        currentUser.outletId
      );

      setOutletId(id);
      loadStock(id);

      return;
    }

    setOutletId("");
    loadStock("");
  }, [
    loadingUser,
    currentUser?.outletId,
    currentUser?.role,
  ]);

  // =====================================================
  // OUTLET CHANGE
  // =====================================================

  function handleOutletChange(
    value: string
  ) {
    if (isOutletAdmin(currentUser)) {
      const accountOutletId =
        currentUser?.outletId;

      if (
        accountOutletId === null ||
        accountOutletId === undefined
      ) {
        setOutletId("");

        setError(
          "Akun outlet tidak memiliki outlet yang terhubung."
        );

        return;
      }

      const lockedId =
        String(accountOutletId);

      setOutletId(lockedId);
      setCategoryFilter("");
      loadStock(lockedId);

      return;
    }

    setOutletId(value);
    setCategoryFilter("");
    loadStock(value);
  }

  // =====================================================
  // CATEGORY OPTIONS
  // =====================================================

  const categoryOptions = useMemo(() => {
    const map = new Map<
      string,
      string
    >();

    for (const item of data) {
      const name =
        getCategoryName(item.barang, item);

      const key = name
        .trim()
        .toLowerCase();

      if (!map.has(key)) {
        map.set(key, name);
      }
    }

    return Array.from(
      map.values()
    ).sort((a, b) =>
      a.localeCompare(
        b,
        "id-ID",
        {
          sensitivity: "base",
        }
      )
    );
  }, [data]);

  // =====================================================
  // SEARCH + CATEGORY
  // =====================================================

  const filteredData = useMemo(() => {
    const keyword = search
      .toLowerCase()
      .trim();

    const selectedCategory =
      categoryFilter
        .toLowerCase()
        .trim();

    return data.filter((item) => {
      const code =
        item.barang?.code?.toLowerCase() ||
        "";

      const name =
        item.barang?.name?.toLowerCase() ||
        "";

      const barcode =
        item.barang?.barcode?.toLowerCase() ||
        "";

      const category =
        getCategoryName(
          item.barang,
          item
        ).toLowerCase();

      const categoryCode =
        getCategoryCode(
          item.barang,
          item
        ).toLowerCase();

      const matchesSearch =
        !keyword ||
        code.includes(keyword) ||
        name.includes(keyword) ||
        barcode.includes(keyword) ||
        category.includes(keyword) ||
        categoryCode.includes(keyword);

      const matchesCategory =
        !selectedCategory ||
        category === selectedCategory;

      return (
        matchesSearch &&
        matchesCategory
      );
    });
  }, [
    data,
    search,
    categoryFilter,
  ]);

  // =====================================================
  // STATUS
  // =====================================================

  function getStatus(
    stock: number,
    minimum: number
  ) {
    if (stock <= 0) {
      return {
        text: "HABIS",
        icon: CircleX,
        className:
          "border-red-200 bg-red-50 text-red-700",
        dot: "bg-red-500",
      };
    }

    if (stock <= minimum) {
      return {
        text: "MINIMUM",
        icon: AlertTriangle,
        className:
          "border-amber-200 bg-amber-50 text-amber-700",
        dot: "bg-amber-500",
      };
    }

    return {
      text: "AMAN",
      icon: CircleCheck,
      className:
        "border-emerald-200 bg-emerald-50 text-emerald-700",
      dot: "bg-emerald-500",
    };
  }

  function getOpnameStatus(
    status?: string
  ) {
    const value = String(status || "")
      .toUpperCase();

    if (value === "APPROVED") {
      return {
        text: "APPROVED",
        className:
          "border-emerald-200 bg-emerald-50 text-emerald-700",
      };
    }

    if (
      value === "COUNTING" ||
      value === "PENDING" ||
      value === "WAITING"
    ) {
      return {
        text: "MENUNGGU",
        className:
          "border-amber-200 bg-amber-50 text-amber-700",
      };
    }

    if (value === "REJECTED") {
      return {
        text: "REJECTED",
        className:
          "border-red-200 bg-red-50 text-red-700",
      };
    }

    return {
      text: value || "-",
      className:
        "border-gray-200 bg-gray-50 text-gray-600",
    };
  }

  // =====================================================
  // ALL HISTORY TYPE
  // =====================================================

  function getHistoryType(type: string) {
    const value = String(type || "")
      .trim()
      .toUpperCase();

    switch (value) {
      case "PURCHASE":
      case "PURCHASE_ORDER":
      case "OUTLET_PURCHASE":
      case "PO":
        return {
          text: "Purchase Order",
          icon: ShoppingCart,
          className:
            "border-indigo-200 bg-indigo-50 text-indigo-700",
        };

      case "GOODS_RECEIPT":
      case "RECEIPT":
      case "OUTLET_RECEIPT":
      case "PURCHASE_RECEIPT":
      case "BARANG_MASUK":
        return {
          text: "Barang Masuk Supplier",
          icon: PackagePlus,
          className:
            "border-emerald-200 bg-emerald-50 text-emerald-700",
        };

      case "WAREHOUSE_TRANSFER_IN":
      case "TRANSFER_FROM_WAREHOUSE":
      case "GUDANG_TRANSFER_IN":
      case "PUSAT_TRANSFER_IN":
        return {
          text: "Masuk dari Gudang Pusat",
          icon: Warehouse,
          className:
            "border-blue-200 bg-blue-50 text-blue-700",
        };

      case "WAREHOUSE_TRANSFER_OUT":
      case "TRANSFER_TO_WAREHOUSE":
      case "GUDANG_TRANSFER_OUT":
      case "PUSAT_TRANSFER_OUT":
        return {
          text: "Keluar ke Gudang Pusat",
          icon: Warehouse,
          className:
            "border-orange-200 bg-orange-50 text-orange-700",
        };

      case "TRANSFER_IN":
      case "OUTLET_TRANSFER_IN":
      case "TRANSFER_ANTAR_OUTLET_IN":
        return {
          text: "Transfer Masuk Antar Outlet",
          icon: ArrowLeftRight,
          className:
            "border-blue-200 bg-blue-50 text-blue-700",
        };

      case "TRANSFER_OUT":
      case "OUTLET_TRANSFER_OUT":
      case "TRANSFER_ANTAR_OUTLET_OUT":
        return {
          text: "Transfer Keluar Antar Outlet",
          icon: ArrowLeftRight,
          className:
            "border-orange-200 bg-orange-50 text-orange-700",
        };

      case "DELIVERY_IN":
      case "DELIVERY_RECEIPT":
      case "DELIVERY_RECEIVED":
        return {
          text: "Delivery Masuk",
          icon: Truck,
          className:
            "border-cyan-200 bg-cyan-50 text-cyan-700",
        };

      case "DELIVERY_OUT":
      case "DELIVERY":
      case "DELIVERY_SENT":
        return {
          text: "Delivery Keluar",
          icon: Truck,
          className:
            "border-orange-200 bg-orange-50 text-orange-700",
        };

      case "ADJUSTMENT_IN":
      case "STOCK_ADJUSTMENT_IN":
        return {
          text: "Adjustment Masuk",
          icon: Wrench,
          className:
            "border-emerald-200 bg-emerald-50 text-emerald-700",
        };

      case "ADJUSTMENT_OUT":
      case "STOCK_ADJUSTMENT_OUT":
        return {
          text: "Adjustment Keluar",
          icon: Wrench,
          className:
            "border-red-200 bg-red-50 text-red-700",
        };

      case "ADJUSTMENT":
      case "STOCK_ADJUSTMENT":
        return {
          text: "Adjustment Stock",
          icon: Wrench,
          className:
            "border-violet-200 bg-violet-50 text-violet-700",
        };

      case "WASTE":
      case "OUTLET_WASTE":
      case "STOCK_WASTE":
        return {
          text: "Waste",
          icon: Trash2,
          className:
            "border-red-200 bg-red-50 text-red-700",
        };

      case "STOCK_OUT":
      case "BARANG_KELUAR":
      case "OUTLET_STOCK_OUT":
      case "TRANSFER_OUTLET":
        return {
          text: "Pemakaian / Barang Keluar",
          icon: PackageMinus,
          className:
            "border-red-200 bg-red-50 text-red-700",
        };

      case "POS_OUT":
      case "POS_SALE":
      case "POS_CONSUMPTION":
      case "POS_CONSUME":
        return {
          text: "Pemakaian POS",
          icon: Receipt,
          className:
            "border-rose-200 bg-rose-50 text-rose-700",
        };

      case "MANUFACTURE_CONSUME":
      case "MANUFACTURING_CONSUME":
        return {
          text: "Konsumsi Manufacture",
          icon: Factory,
          className:
            "border-orange-200 bg-orange-50 text-orange-700",
        };

      case "MANUFACTURE_OUTPUT":
      case "MANUFACTURING_OUTPUT":
        return {
          text: "Hasil Manufacture",
          icon: Factory,
          className:
            "border-emerald-200 bg-emerald-50 text-emerald-700",
        };

      case "STOCK_OPNAME":
        return {
          text: "Stock Opname",
          icon: ClipboardCheck,
          className:
            "border-purple-200 bg-purple-50 text-purple-700",
        };

      case "STOCK_OPNAME_HISTORY":
        return {
          text: "History Stock Opname",
          icon: FileCheck2,
          className:
            "border-purple-200 bg-purple-50 text-purple-700",
        };

      case "STOCK_IN":
        return {
          text: "Stock Masuk",
          icon: ArrowDownCircle,
          className:
            "border-emerald-200 bg-emerald-50 text-emerald-700",
        };

      case "STOCK_MOVEMENT":
      case "INVENTORY_MOVEMENT":
        return {
          text: "Pergerakan Stock",
          icon: Activity,
          className:
            "border-slate-200 bg-slate-50 text-slate-700",
        };

      case "PURCHASE_RECEIVED":
      case "PURCHASE_IN":
      case "RECEIVE_PURCHASE":
      case "OUTLET_PURCHASE_RECEIVED":
      case "PURCHASE_RECEIPT_IN":
        return {
          text: "Barang Masuk Purchase / Receipt",
          icon: PackagePlus,
          className:
            "border-emerald-200 bg-emerald-50 text-emerald-700",
        };

      case "USAGE":
      case "PEMAKAIAN":
      case "CONSUMPTION":
      case "WASTE_OUT":
        return {
          text: "Pemakaian / Waste",
          icon: PackageMinus,
          className:
            "border-red-200 bg-red-50 text-red-700",
        };

      default:
        return {
          text:
            value
              .replace(/_/g, " ")
              .replace(/\b\w/g, (char) =>
                char.toUpperCase()
              ) || "-",
          icon: History,
          className:
            "border-gray-200 bg-gray-50 text-gray-600",
        };
    }
  }

  // =====================================================
  // HISTORY SOURCE LABEL
  // =====================================================

  function getHistorySourceLabel(
    source?: string | null
  ) {
    const value = String(source || "")
      .trim()
      .toUpperCase();

    if (!value) return "SYSTEM";

    switch (value) {
      case "PURCHASE":
      case "PURCHASE_ORDER":
        return "PURCHASE";

      case "GOODS_RECEIPT":
      case "RECEIPT":
        return "GOODS RECEIPT";

      case "WAREHOUSE":
      case "GUDANG":
      case "CENTRAL":
      case "PUSAT":
        return "GUDANG PUSAT";

      case "TRANSFER":
      case "OUTLET_TRANSFER":
        return "TRANSFER OUTLET";

      case "DELIVERY":
        return "DELIVERY";

      case "ADJUSTMENT":
        return "ADJUSTMENT";

      case "WASTE":
        return "WASTE";

      case "POS":
        return "POS";

      case "MANUFACTURE":
        return "MANUFACTURE";

      case "STOCK_OPNAME":
        return "STOCK OPNAME";

      case "SYSTEM":
        return "SYSTEM";

      default:
        return value.replace(/_/g, " ");
    }
  }

  // =====================================================
  // SUMMARY
  // =====================================================

  const totalStock = useMemo(() => {
    return data.reduce(
      (total, item) =>
        total + Number(item.stock || 0),
      0
    );
  }, [data]);

  const totalConvertedStock = useMemo(() => {
    return data.reduce(
      (total, item) =>
        total +
        Number(
          item.convertedStockQty || 0
        ),
      0
    );
  }, [data]);

  const totalStockValue = useMemo(() => {
    // KPI memakai angka API Dashboard agar tidak terjadi selisih
    // akibat perhitungan ulang di sisi frontend.
    if (
      dashboardStockValue !== null &&
      Number.isFinite(dashboardStockValue)
    ) {
      return dashboardStockValue;
    }

    // Fallback untuk role pusat atau ketika API Dashboard gagal.
    return data.reduce(
      (total, item) => {
        const stock = Number(item.stock || 0);
        const latestPrice = Number(
          item.lastReceivedPrice ??
            item.price?.latestPurchasePrice ??
            0
        );

        return (
          total +
          stock *
            (Number.isFinite(latestPrice) && latestPrice > 0
              ? latestPrice
              : 0)
        );
      },
      0
    );
  }, [data, dashboardStockValue]);

  const totalWithOpname = useMemo(() => {
    return filteredData.filter(
      (item) =>
        item.lastOpname !== null
    ).length;
  }, [filteredData]);

  const totalWithoutOpname =
    Math.max(
      filteredData.length -
        totalWithOpname,
      0
    );

  const totalDifference = useMemo(() => {
    return filteredData.reduce(
      (total, item) =>
        total +
        Number(
          item.lastOpname?.difference ||
            0
        ),
      0
    );
  }, [filteredData]);

  const stockSafeCount = useMemo(() => {
    return filteredData.filter(
      (item) =>
        Number(item.stock || 0) >
        Number(item.minimumStock || 0)
    ).length;
  }, [filteredData]);

  const stockMinimumCount = useMemo(() => {
    return filteredData.filter(
      (item) => {
        const stock = Number(
          item.stock || 0
        );

        const minimum = Number(
          item.minimumStock || 0
        );

        return (
          stock > 0 &&
          stock <= minimum
        );
      }
    ).length;
  }, [filteredData]);

  const stockEmptyCount = useMemo(() => {
    return filteredData.filter(
      (item) =>
        Number(item.stock || 0) <= 0
    ).length;
  }, [filteredData]);

  // =====================================================
  // SELECTED OUTLET
  // =====================================================

  const selectedOutlet = outlets.find(
    (item) =>
      String(item.id) === outletId
  );

  const userOutlet =
    outlets.find(
      (item) =>
        String(item.id) ===
        lockedOutletId
    ) ||
    currentUser?.outlet ||
    null;

  // =====================================================
  // ALL STOCK HISTORY
  // =====================================================

  async function openHistory(
    stock: Stock
  ) {
    try {
      setSelectedHistory(stock);

      setHistoryData([]);

      setHistoryError("");

      setHistorySummary({
        total: 0,
        stockIn: 0,
        stockOut: 0,
        informational: 0,
      });

      setHistoryLoading(true);

      const targetOutletId =
        isOutletAdmin(currentUser) &&
        currentUser?.outletId !== null &&
        currentUser?.outletId !== undefined
          ? String(
              currentUser.outletId
            )
          : outletId ||
            String(stock.outletId);

      /*
       * =====================================================
       * HISTORY MODAL — SELURUH STOCK CARD OUTLET
       * =====================================================
       *
       * Tampilkan semua movement yang tercatat pada history
       * StockCard untuk barang dan outlet yang sedang dibuka.
       *
       * Tidak membatasi type/source agar transaksi berikut tetap
       * terbaca selama memang tercatat di StockCard:
       * - barang masuk / receipt / transfer masuk
       * - barang keluar / pemakaian
       * - manufacture consume dan output
       * - POS
       * - waste
       * - adjustment dan movement lainnya
       *
       * Request dibatasi dengan outletId + barangId. Jika response
       * menyertakan outletId, dilakukan validasi ulang di frontend
       * agar movement outlet lain tidak ikut tampil.
       */

      async function fetchHistory(
        extraParams: Record<string, string>
      ): Promise<HistoryResponse> {
        const params = new URLSearchParams();

        params.set("outletId", targetOutletId);
        params.set("barangId", String(stock.barangId));
        params.set("scope", "ALL");
        params.set("includeAll", "true");
        params.set("includeAllSources", "true");
        params.set("includeAllTypes", "true");
        params.set("direction", "ALL");
        params.set("limit", "10000");

        for (const [key, value] of Object.entries(extraParams)) {
          params.set(key, value);
        }

        const res = await fetch(
          `/api/outlet/stock/history?${params.toString()}`,
          { cache: "no-store" }
        );

        const result: HistoryResponse = await res.json();

        if (!res.ok || !result?.success || !Array.isArray(result?.data)) {
          throw new Error(
            result?.message || "Gagal mengambil seluruh history StockCard outlet"
          );
        }

        return result;
      }

      const historyResult = await fetchHistory({});
      const requestedOutletId = Number(targetOutletId);

      const filteredRows = historyResult.data.filter((row) => {
        if (Number(row?.barangId || 0) !== Number(stock.barangId)) {
          return false;
        }

        const rowOutletId = Number(
          row?.outletId ??
            row?.outlet?.id ??
            0
        );

        // Jika outletId tersedia, pastikan benar-benar milik outlet terpilih.
        // Jika kosong, gunakan filter outlet dari endpoint sebagai sumber utama.
        if (
          requestedOutletId > 0 &&
          rowOutletId > 0 &&
          rowOutletId !== requestedOutletId
        ) {
          return false;
        }

        return true;
      });

      const rowMap = new Map<string, HistoryRow>();

      for (const row of filteredRows) {
        const key = String(
          row?.id ??
            `${row?.date}-${row?.type}-${row?.number}-${row?.barangId}-${row?.qty}`
        );

        if (!rowMap.has(key)) {
          rowMap.set(key, row);
        }
      }

      const sortedRows = Array.from(rowMap.values()).sort((a, b) => {
        const dateA = new Date(a.date).getTime();
        const dateB = new Date(b.date).getTime();
        return dateB - dateA;
      });

      const stockIn = sortedRows.reduce(
        (total, row) =>
          total +
          (String(row.direction || "").toUpperCase() === "IN"
            ? Number(row.qty || 0)
            : 0),
        0
      );

      const stockOut = sortedRows.reduce(
        (total, row) =>
          total +
          (String(row.direction || "").toUpperCase() === "OUT"
            ? Number(row.qty || 0)
            : 0),
        0
      );

      const informational = sortedRows.filter(
        (row) =>
          String(row.direction || "").toUpperCase() !== "IN" &&
          String(row.direction || "").toUpperCase() !== "OUT"
      ).length;

      setHistoryData(sortedRows);

      setHistorySummary({
        total: sortedRows.length,
        stockIn,
        stockOut,
        informational,
      });
    } catch (error: any) {
      console.error(
        "LOAD FILTERED STOCK HISTORY ERROR:",
        error
      );

      setHistoryData([]);

      setHistoryError(
        error?.message ||
          "Gagal mengambil seluruh history StockCard outlet"
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  function closeHistory() {
    setSelectedHistory(null);

    setHistoryData([]);

    setHistoryError("");

    setHistoryLoading(false);

    setHistorySummary({
      total: 0,
      stockIn: 0,
      stockOut: 0,
      informational: 0,
    });
  }

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <div className="min-h-full bg-[var(--erp-panel-tone-f5f4f6)] p-4 md:p-6 lg:p-8">

      {/* PREMIUM BACKGROUND */}

      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">

        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-[var(--erp-tone-7a4e73)]/10 blur-3xl" />

        <div className="absolute -bottom-40 -left-32 h-96 w-96 rounded-full bg-[var(--erp-tone-281d30)]/5 blur-3xl" />

      </div>

      {/* =================================================
          TOP HEADER
      ================================================= */}

      <div className="mb-6 overflow-hidden rounded-[28px] border border-[var(--erp-tone-e1dde4)] bg-[var(--erp-tone-2a1f33)] shadow-[0_18px_55px_rgba(24,53,45,0.14)]">

        <div className="relative px-5 py-5 md:px-7 md:py-6">

          <div className="absolute right-0 top-0 h-48 w-48 rounded-full bg-white/5 blur-3xl" />

          <div className="relative flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">

            <div className="flex items-center gap-4">

              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15 backdrop-blur">

                <Warehouse
                  size={27}
                  className="text-white"
                />

              </div>

              <div>

                <div className="flex flex-wrap items-center gap-2">

                  <h1 className="text-xl font-bold tracking-tight text-white md:text-2xl">
                    Stock Outlet
                  </h1>

                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-200">

                    <Activity size={11} />

                    Inventory Live

                  </span>

                </div>

                <p className="mt-1.5 max-w-2xl text-xs leading-5 text-white/60 md:text-sm">
                  Monitoring persediaan outlet,
                  hanya menampilkan barang yang
                  memiliki transaksi stock aktif,
                  stock opname, konversi satuan,
                  harga terakhir, nilai persediaan,
                  dan seluruh pergerakan stock.
                </p>

              </div>

            </div>

            <div className="flex flex-wrap items-center gap-3">

              <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 backdrop-blur">

                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10">

                  <ShieldCheck
                    size={15}
                    className="text-emerald-300"
                  />

                </div>

                <div>

                  <p className="text-[9px] font-bold uppercase tracking-wider text-white/40">
                    Access
                  </p>

                  <p className="text-xs font-semibold text-white">
                    {outletLocked
                      ? "Outlet Restricted"
                      : "Central Access"}
                  </p>

                </div>

              </div>

              <button
                type="button"
                onClick={() =>
                  loadStock(
                    outletLocked
                      ? lockedOutletId
                      : outletId
                  )
                }
                disabled={
                  loading ||
                  loadingUser
                }
                className="
                  inline-flex
                  items-center
                  justify-center
                  gap-2
                  rounded-2xl
                  border
                  border-white/10
                  bg-card
                  px-4
                  py-3
                  text-xs
                  font-bold
                  text-[var(--erp-arb-2a1f33)]
                  shadow-lg
                  transition
                  hover:bg-emerald-50
                  active:scale-[0.98]
                  disabled:cursor-not-allowed
                  disabled:opacity-60
                "
              >

                <RefreshCw
                  size={15}
                  className={
                    loading
                      ? "animate-spin"
                      : ""
                  }
                />

                {loading
                  ? "Memuat..."
                  : "Refresh Data"}

              </button>

            </div>

          </div>

          {/* MINI STATUS BAR */}

          <div className="relative mt-5 grid grid-cols-2 gap-2 md:grid-cols-5">

            <div className="rounded-2xl border border-white/10 bg-black/10 px-4 py-3">

              <p className="text-[9px] font-bold uppercase tracking-wider text-white/35">
                Barang Aktif
              </p>

              <p className="mt-1 text-lg font-bold text-white">
                {formatNumber(
                  filteredData.length
                )}
              </p>

            </div>

            <div className="rounded-2xl border border-white/10 bg-black/10 px-4 py-3">

              <p className="text-[9px] font-bold uppercase tracking-wider text-white/35">
                Stock Aman
              </p>

              <p className="mt-1 text-lg font-bold text-emerald-300">
                {formatNumber(
                  stockSafeCount
                )}
              </p>

            </div>

            <div className="rounded-2xl border border-white/10 bg-black/10 px-4 py-3">

              <p className="text-[9px] font-bold uppercase tracking-wider text-white/35">
                Perlu Perhatian
              </p>

              <p className="mt-1 text-lg font-bold text-amber-300">
                {formatNumber(
                  stockMinimumCount
                )}
              </p>

            </div>

            <div className="rounded-2xl border border-white/10 bg-black/10 px-4 py-3">

              <p className="text-[9px] font-bold uppercase tracking-wider text-white/35">
                Habis
              </p>

              <p className="mt-1 text-lg font-bold text-red-300">
                {formatNumber(
                  stockEmptyCount
                )}
              </p>

            </div>

            <div className="col-span-2 rounded-2xl border border-emerald-300/15 bg-emerald-400/10 px-4 py-3 md:col-span-1">

              <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-200/50">
                Nilai Stock
              </p>

              <p className="mt-1 truncate text-sm font-black text-emerald-200">
                {formatCurrency(
                  totalStockValue
                )}
              </p>

            </div>

          </div>

        </div>

      </div>

      {/* =================================================
          ACCESS INFO
      ================================================= */}

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">

        <div className="relative overflow-hidden rounded-2xl border border-[var(--erp-tone-dad4de)] bg-gradient-to-br from-[var(--erp-tone-f2f0f3)] to-white p-5 shadow-sm">

          <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-[var(--erp-tone-7a4e73)]/10" />

          <div className="relative flex items-start gap-3">

            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-e5e1e8)] text-[var(--erp-legacy-7a4e73)]">

              {outletLocked ? (
                <LockKeyhole size={18} />
              ) : (
                <ShieldCheck size={18} />
              )}

            </div>

            <div className="min-w-0">

              <div className="flex flex-wrap items-center gap-2">

                <p className="text-sm font-bold text-[var(--erp-arb-3f304b)]">
                  {outletLocked
                    ? "Outlet akun terkunci"
                    : "Stock sistem terkunci"}
                </p>

                <span className="rounded-full bg-card px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--erp-legacy-7a4e73)] shadow-sm">
                  Protected
                </span>

              </div>

              <p className="mt-1 text-xs leading-5 text-[var(--erp-arb-73596f)]">
                {outletLocked
                  ? "Akun Admin Outlet hanya dapat melihat stock dari outlet yang terhubung dengan akun."
                  : "Stock utama menggunakan satuan Master Barang. Harga terakhir mengikuti transaksi Barang Masuk outlet terbaru (OutletReceiptItem.price), dengan fallback OutletBarang.harga."}
              </p>

              {userOutlet && (
                <div className="mt-3 inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-dfdbe3)] bg-card px-3 py-2 text-xs font-bold text-[var(--erp-legacy-7a4e73)] shadow-sm">

                  <Warehouse size={13} />

                  {userOutlet.code} —{" "}
                  {userOutlet.name}

                </div>
              )}

            </div>

          </div>

        </div>

        <div className="rounded-2xl border border-[var(--erp-tone-e2dee5)] bg-card p-5 shadow-sm">

          <div className="flex items-start gap-3">

            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f3f2f4)] text-[var(--erp-legacy-7a4e73)]">
              <Scale size={18} />
            </div>

            <div>

              <p className="text-sm font-bold text-[var(--erp-arb-281d30)]">
                Kontrol satuan & nilai
              </p>

              <p className="mt-1 text-xs leading-5 text-gray-500">
                Qty utama tetap mengikuti
                satuan barang. Harga terakhir
                digunakan untuk menghitung
                estimasi nilai persediaan.
              </p>

              <div className="mt-3 flex flex-wrap gap-2">

                <span className="rounded-lg bg-[var(--erp-panel-tone-f7f6f7)] px-2.5 py-1 text-[10px] font-semibold text-[var(--erp-arb-73596f)]">
                  Stock Utama
                </span>

                <span className="rounded-lg bg-[var(--erp-panel-tone-f7f6f7)] px-2.5 py-1 text-[10px] font-semibold text-[var(--erp-arb-73596f)]">
                  Konversi
                </span>

                <span className="rounded-lg bg-[var(--erp-panel-tone-f7f6f7)] px-2.5 py-1 text-[10px] font-semibold text-[var(--erp-arb-73596f)]">
                  Harga Terakhir
                </span>

                <span className="rounded-lg bg-[var(--erp-panel-tone-f7f6f7)] px-2.5 py-1 text-[10px] font-semibold text-[var(--erp-arb-73596f)]">
                  Nilai Stock
                </span>

              </div>

            </div>

          </div>

        </div>

      </div>

      {/* ERROR */}

      {error && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700 shadow-sm">

          <CircleX
            size={19}
            className="mt-0.5 shrink-0"
          />

          <div>

            <p className="font-bold">
              Gagal memuat stock
            </p>

            <p className="mt-0.5 text-xs text-red-600">
              {error}
            </p>

          </div>

        </div>
      )}

      {/* =================================================
          FILTER BAR
      ================================================= */}

      <div className="mb-6 rounded-[24px] border border-[var(--erp-tone-e2dfe5)] bg-card p-4 shadow-[0_8px_30px_rgba(24,53,45,0.05)] md:p-5">

        <div className="mb-4 flex items-center justify-between">

          <div className="flex items-center gap-3">

            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
              <SlidersHorizontal size={17} />
            </div>

            <div>

              <h2 className="text-sm font-bold text-[var(--erp-arb-281d30)]">
                Filter Persediaan
              </h2>

              <p className="text-[11px] text-gray-400">
                Atur outlet, kategori, dan pencarian barang
              </p>

            </div>

          </div>

          {(search ||
            categoryFilter) && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setCategoryFilter("");
              }}
              className="hidden rounded-lg px-2 py-1.5 text-[11px] font-semibold text-gray-400 transition hover:bg-gray-100 hover:text-gray-600 md:block"
            >
              Reset filter
            </button>
          )}

        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[0.75fr_0.85fr_1.4fr]">

          {/* OUTLET */}

          <div>

            <div className="mb-1.5 flex items-center justify-between">

              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Outlet
              </label>

              {outletLocked && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[var(--erp-tone-e2dfe5)] bg-[var(--erp-panel-tone-f6f5f7)] px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-[var(--erp-legacy-7a4e73)]">

                  <LockKeyhole size={10} />

                  Terkunci

                </span>
              )}

            </div>

            <div className="relative">

              <Warehouse
                size={16}
                className={`pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 ${
                  outletLocked
                    ? "text-gray-400"
                    : "text-[var(--erp-legacy-7a4e73)]"
                }`}
              />

              {outletLocked ? (

                <div
                  aria-disabled="true"
                  className="
                    w-full
                    select-none
                    rounded-xl
                    border
                    border-[var(--erp-tone-e1dee3)]
                    bg-[var(--erp-panel-tone-f3f2f4)]
                    px-4
                    py-3
                    pl-10
                    pr-10
                    text-sm
                    font-semibold
                    text-[var(--erp-arb-6e5a6b)]
                    shadow-inner
                    cursor-default
                  "
                >
                  {userOutlet
                    ? `${userOutlet.code} — ${userOutlet.name}`
                    : "Outlet Anda"}
                </div>

              ) : (

                <select
                  value={outletId}
                  onChange={(e) =>
                    handleOutletChange(
                      e.target.value
                    )
                  }
                  disabled={
                    loadingOutlet ||
                    loadingUser
                  }
                  className="
                    w-full
                    appearance-none
                    rounded-xl
                    border
                    border-[var(--erp-tone-ddd9e1)]
                    bg-[var(--erp-panel-tone-faf9fb)]
                    px-4
                    py-3
                    pl-10
                    pr-10
                    text-sm
                    font-semibold
                    text-[var(--erp-arb-473b50)]
                    outline-none
                    transition
                    focus:border-[var(--erp-tone-7a4e73)]
                    focus:bg-white
                    focus:ring-4
                    focus:ring-[var(--erp-legacy-7a4e73)]/10
                    disabled:cursor-not-allowed
                    disabled:opacity-60
                  "
                >

                  <option value="">
                    Semua Outlet
                  </option>

                  {outlets.map(
                    (outlet) => (
                      <option
                        key={outlet.id}
                        value={String(
                          outlet.id
                        )}
                      >
                        {outlet.code} —{" "}
                        {outlet.name}
                      </option>
                    )
                  )}

                </select>

              )}

              {outletLocked ? (

                <LockKeyhole
                  size={15}
                  className="
                    pointer-events-none
                    absolute
                    right-3.5
                    top-1/2
                    -translate-y-1/2
                    text-gray-400
                  "
                />

              ) : (

                <ChevronDown
                  size={16}
                  className="
                    pointer-events-none
                    absolute
                    right-3.5
                    top-1/2
                    -translate-y-1/2
                    text-gray-400
                  "
                />

              )}

            </div>

            {outletLocked ? (

              <div className="mt-1.5 flex items-center gap-1.5 text-[10px] font-medium text-gray-400">

                <ShieldCheck size={11} />

                Outlet dikunci sesuai outlet akun login

              </div>

            ) : (

              <div className="mt-1.5 text-[10px] font-medium text-gray-400">
                Admin pusat dapat memilih outlet
              </div>

            )}

          </div>

          {/* CATEGORY */}

          <div>

            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-gray-400">
              Kategori Barang
            </label>

            <div className="relative">

              <Boxes
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-[var(--erp-legacy-7a4e73)]"
              />

              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(
                    e.target.value
                  )
                }
                disabled={
                  loading ||
                  data.length === 0
                }
                className="
                  w-full
                  appearance-none
                  rounded-xl
                  border
                  border-[var(--erp-tone-ddd9e1)]
                  bg-[var(--erp-panel-tone-faf9fb)]
                  px-4
                  py-3
                  pl-10
                  pr-10
                  text-sm
                  font-semibold
                  text-[var(--erp-arb-473b50)]
                  outline-none
                  transition
                  focus:border-[var(--erp-tone-7a4e73)]
                  focus:bg-white
                  focus:ring-4
                  focus:ring-[var(--erp-legacy-7a4e73)]/10
                  disabled:cursor-not-allowed
                  disabled:opacity-60
                "
              >

                <option value="">
                  Semua Kategori
                </option>

                {categoryOptions.map(
                  (category) => (
                    <option
                      key={category}
                      value={category}
                    >
                      {category}
                    </option>
                  )
                )}

              </select>

              <ChevronDown
                size={16}
                className="
                  pointer-events-none
                  absolute
                  right-3.5
                  top-1/2
                  -translate-y-1/2
                  text-gray-400
                "
              />

            </div>

            <div className="mt-1.5 text-[10px] font-medium text-gray-400">
              Filter berdasarkan kategori master barang
            </div>

          </div>

          {/* SEARCH */}

          <div>

            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-gray-400">
              Cari Barang
            </label>

            <div className="relative">

              <Search
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--erp-legacy-7a4e73)]"
              />

              <input
                type="text"
                placeholder="Cari kode, barcode, nama, atau kategori..."
                value={search}
                onChange={(e) =>
                  setSearch(
                    e.target.value
                  )
                }
                className="
                  w-full
                  rounded-xl
                  border
                  border-[var(--erp-tone-ddd9e1)]
                  bg-[var(--erp-panel-tone-faf9fb)]
                  py-3
                  pl-10
                  pr-4
                  text-sm
                  font-medium
                  text-[var(--erp-arb-281d30)]
                  outline-none
                  transition
                  placeholder:text-gray-400
                  focus:border-[var(--erp-tone-7a4e73)]
                  focus:bg-white
                  focus:ring-4
                  focus:ring-[var(--erp-legacy-7a4e73)]/10
                "
              />

              {!search && (
                <span className="pointer-events-none absolute right-3.5 top-1/2 hidden -translate-y-1/2 rounded-md bg-card px-2 py-1 text-[9px] font-bold text-gray-300 shadow-sm ring-1 ring-gray-100 md:block">
                  SEARCH
                </span>
              )}

            </div>

          </div>

        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--erp-tone-f1eff2)] pt-4">

          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
            View:
          </span>

          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--erp-tone-e3dfe6)] bg-[var(--erp-panel-tone-f7f5f8)] px-2.5 py-1.5 text-[10px] font-bold text-[var(--erp-legacy-7a4e73)]">

            <Warehouse size={11} />

            {outletLocked
              ? userOutlet
                ? `${userOutlet.code} — ${userOutlet.name}`
                : "Outlet Anda"
              : selectedOutlet
              ? `${selectedOutlet.code} — ${selectedOutlet.name}`
              : "Semua Outlet"}

          </span>

          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-100 bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold text-emerald-700">

            <Activity size={10} />

            Hanya barang bertransaksi

          </span>

          {outletLocked && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-[10px] font-semibold text-gray-500">

              <LockKeyhole size={10} />

              Restricted

            </span>
          )}

          {categoryFilter && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-purple-100 bg-purple-50 px-2.5 py-1.5 text-[10px] font-semibold text-purple-600">

              <Boxes size={10} />

              {categoryFilter}

            </span>
          )}

          {search && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-blue-100 bg-blue-50 px-2.5 py-1.5 text-[10px] font-semibold text-blue-600">

              <Search size={10} />

              "{search}"

            </span>
          )}

          <span className="ml-auto text-[10px] font-medium text-gray-400">

            {formatNumber(
              filteredData.length
            )}{" "}
            barang

          </span>

        </div>

      </div>

      {/* =================================================
          KPI
      ================================================= */}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">

        <div className="group relative overflow-hidden rounded-2xl border border-[var(--erp-tone-e2dfe5)] bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md md:p-5">

          <div className="relative flex items-start justify-between">

            <div>

              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                Barang Aktif
              </p>

              <p className="mt-2 text-2xl font-black tracking-tight text-[var(--erp-arb-281d30)]">
                {formatNumber(
                  filteredData.length
                )}
              </p>

              <p className="mt-1 text-[10px] text-gray-400">
                memiliki transaksi
              </p>

            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
              <Boxes size={19} />
            </div>

          </div>

        </div>

        <div className="group relative overflow-hidden rounded-2xl border border-[var(--erp-tone-e2dfe5)] bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md md:p-5">

          <div className="relative flex items-start justify-between">

            <div>

              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                Total Stock
              </p>

              <p className="mt-2 text-2xl font-black tracking-tight text-[var(--erp-arb-281d30)]">
                {formatNumber(
                  totalStock
                )}
              </p>

              <p className="mt-1 text-[10px] text-gray-400">
                qty satuan utama
              </p>

            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f2f0f3)] text-[var(--erp-legacy-7a4e73)]">
              <Warehouse size={19} />
            </div>

          </div>

        </div>

        <div className="group relative overflow-hidden rounded-2xl border border-[var(--erp-tone-e2dfe5)] bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md md:p-5">

          <div className="relative flex items-start justify-between">

            <div>

              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                Stock Opname
              </p>

              <p className="mt-2 text-2xl font-black tracking-tight text-[var(--erp-arb-281d30)]">
                {formatNumber(
                  totalWithOpname
                )}
              </p>

              <p className="mt-1 text-[10px] text-gray-400">
                {formatNumber(
                  totalWithoutOpname
                )}{" "}
                belum SO
              </p>

            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <ClipboardCheck size={19} />
            </div>

          </div>

        </div>

        <div className="group relative overflow-hidden rounded-2xl border border-[var(--erp-tone-e2dfe5)] bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md md:p-5">

          <div className="relative flex items-start justify-between">

            <div>

              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                Selisih SO
              </p>

              <p
                className={`mt-2 text-2xl font-black tracking-tight ${
                  totalDifference > 0
                    ? "text-emerald-600"
                    : totalDifference < 0
                    ? "text-red-600"
                    : "text-[var(--erp-arb-281d30)]"
                }`}
              >

                {totalDifference > 0
                  ? "+"
                  : ""}

                {formatNumber(
                  totalDifference
                )}

              </p>

              <p className="mt-1 text-[10px] text-gray-400">
                hasil opname terakhir
              </p>

            </div>

            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                totalDifference > 0
                  ? "bg-emerald-50 text-emerald-600"
                  : totalDifference < 0
                  ? "bg-red-50 text-red-600"
                  : "bg-gray-50 text-gray-500"
              }`}
            >

              {totalDifference > 0 ? (
                <TrendingUp size={19} />
              ) : totalDifference < 0 ? (
                <TrendingDown size={19} />
              ) : (
                <Minus size={19} />
              )}

            </div>

          </div>

        </div>

        <div className="group relative col-span-2 overflow-hidden rounded-2xl border border-[var(--erp-tone-dad4de)] bg-gradient-to-br from-[var(--erp-tone-2a1f33)] to-[var(--erp-tone-3e2e4a)] p-4 shadow-[0_10px_30px_rgba(23,59,49,0.15)] transition hover:-translate-y-0.5 hover:shadow-lg lg:col-span-1 md:p-5">

          <div className="relative flex items-start justify-between">

            <div className="min-w-0">

              <p className="text-[10px] font-bold uppercase tracking-widest text-white/45">
                Total Nilai Stock
              </p>

              <p className="mt-2 truncate text-xl font-black tracking-tight text-white md:text-2xl">
                {formatCurrency(
                  totalStockValue
                )}
              </p>

              <p className="mt-1 text-[10px] text-white/45">
                stock × harga terakhir
              </p>

            </div>

            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-emerald-200">
              <WalletCards size={19} />
            </div>

          </div>

        </div>

      </div>

      {/* =================================================
          MAIN INVENTORY
      ================================================= */}

      <div className="overflow-hidden rounded-[26px] border border-[var(--erp-tone-e2dfe5)] bg-card shadow-[0_12px_40px_rgba(24,53,45,0.06)]">

        <div className="flex flex-col gap-4 border-b border-[var(--erp-tone-eceaed)] bg-gradient-to-r from-white to-[var(--erp-tone-faf9fa)] px-5 py-5 md:flex-row md:items-center md:justify-between md:px-6">

          <div className="flex items-center gap-3">

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-tone-2a1f33)] text-white shadow-sm">
              <Package size={18} />
            </div>

            <div>

              <div className="flex items-center gap-2">

                <h2 className="text-sm font-bold text-[var(--erp-arb-281d30)] md:text-base">
                  Persediaan Outlet
                </h2>

                <span className="rounded-full bg-[var(--erp-panel-tone-efedf0)] px-2 py-0.5 text-[9px] font-bold text-[var(--erp-legacy-7a4e73)]">
                  LIVE
                </span>

              </div>

              <p className="mt-0.5 text-[11px] text-gray-400">
                Hanya barang aktif yang memiliki
                transaksi stock pada outlet ini
              </p>

            </div>

          </div>

          <div className="flex flex-wrap items-center gap-2">

            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f9f8fa)] px-3 py-2 text-[10px] font-semibold text-gray-500">
              <LockKeyhole size={12} />
              Read Only
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f9f8fa)] px-3 py-2 text-[10px] font-semibold text-gray-500">
              <Scale size={12} />
              Base Unit
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f9f8fa)] px-3 py-2 text-[10px] font-semibold text-gray-500">
              <WalletCards size={12} />
              Nilai Stock
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f9f8fa)] px-3 py-2 text-[10px] font-semibold text-gray-500">
              <Activity size={12} />
              Full Audit
            </span>

          </div>

        </div>

        <div className="overflow-x-auto">

          <table className="min-w-[1900px] w-full text-sm">

            <thead className="bg-[var(--erp-panel-tone-f9f8f9)]">

              <tr className="border-b border-[var(--erp-tone-e8e6ea)]">

                {[
                  "No",
                  "Barang",
                  "Kategori",
                  "Satuan",
                  "Stock Sistem",
                  "Konversi",
                  "Harga Terakhir",
                  "Total",
                  "SO Terakhir",
                  "Fisik",
                  "Selisih",
                  "Status SO",
                  "Minimum",
                  "Status Stock",
                  "History",
                ].map((header) => (
                  <th
                    key={header}
                    className={`px-5 py-3.5 text-left text-[10px] font-black uppercase tracking-wider text-[var(--erp-arb-6e5a6b)] ${
                      [
                        "Stock Sistem",
                        "Konversi",
                        "Harga Terakhir",
                        "Total",
                        "SO Terakhir",
                        "Fisik",
                        "Selisih",
                        "Minimum",
                      ].includes(header)
                        ? "text-right"
                        : ""
                    } ${
                      [
                        "Status SO",
                        "Status Stock",
                        "History",
                      ].includes(header)
                        ? "text-center"
                        : ""
                    }`}
                  >
                    {header}
                  </th>
                ))}

              </tr>

            </thead>

            <tbody>

              {loading ? (

                <tr>

                  <td
                    colSpan={15}
                    className="px-5 py-20 text-center"
                  >

                    <div className="mx-auto flex max-w-xs flex-col items-center">

                      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-efedf0)]">

                        <RefreshCw
                          size={24}
                          className="animate-spin text-[var(--erp-legacy-7a4e73)]"
                        />

                      </div>

                      <p className="text-sm font-bold text-[var(--erp-arb-473b50)]">
                        Memuat persediaan aktif
                      </p>

                      <p className="mt-1 text-xs text-gray-400">
                        Mengambil stock dan memeriksa
                        transaksi outlet...
                      </p>

                    </div>

                  </td>

                </tr>

              ) : filteredData.length === 0 ? (

                <tr>

                  <td
                    colSpan={15}
                    className="px-5 py-20 text-center"
                  >

                    <div className="mx-auto flex max-w-sm flex-col items-center">

                      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-f3f2f4)] text-gray-300">
                        <Package size={30} />
                      </div>

                      <p className="font-bold text-gray-500">
                        Tidak ada barang aktif
                      </p>

                      <p className="mt-1 text-xs leading-5 text-gray-400">
                        Tidak ditemukan barang yang
                        memiliki transaksi stock pada
                        outlet ini sesuai filter.
                      </p>

                    </div>

                  </td>

                </tr>

              ) : (

                filteredData.map(
                  (item, index) => {

                    const stockStatus =
                      getStatus(
                        Number(item.stock),
                        Number(
                          item.minimumStock
                        )
                      );

                    const lastOpname =
                      item.lastOpname;

                    const difference =
                      Number(
                        lastOpname?.difference ||
                          0
                      );

                    const opnameStatus =
                      getOpnameStatus(
                        lastOpname?.status
                      );

                    const mainUnit =
                      item.barang?.unit ||
                      item.displayUnit ||
                      "-";

                    const convertedQty =
                      Number(
                        item.convertedStockQty ||
                          0
                      );

                    const convertedUnit =
                      item.convertedStockUnit ||
                      item.barang?.baseUnit ||
                      "";

                    const conversionRate =
                      Number(
                        item.conversionRate ||
                          item.barang
                            ?.conversionRate ||
                          1
                      );

                    const transactionPrice =
                      Number(
                        item.lastReceivedPrice ||
                          0
                      );

                    /*
                     * Gunakan harga yang sama persis dengan API stock.
                     * Jika API menyatakan NO_PRICE, tampilkan 0 dan
                     * jangan menggantinya dengan Barang.purchasePrice.
                     */
                    const lastPurchasePrice =
                      transactionPrice > 0
                        ? transactionPrice
                        : Number(
                            item.price?.latestPurchasePrice || 0
                          );

                    const stockValue =
                      Number(
                        item.stock || 0
                      ) *
                      lastPurchasePrice;

                    const categoryName =
                      getCategoryName(
                        item.barang
                      );

                    const categoryCode =
                      getCategoryCode(
                        item.barang
                      );

                    const StatusIcon =
                      stockStatus.icon;

                    return (
                      <tr
                        key={item.id}
                        className="
                          group
                          border-b
                          border-[var(--erp-tone-f0eef1)]
                          transition
                          hover:bg-[#FBFBFB]
                        "
                      >

                        {/* NO */}

                        <td className="px-5 py-4 text-xs font-semibold text-gray-400">
                          {String(
                            index + 1
                          ).padStart(
                            2,
                            "0"
                          )}
                        </td>

                        {/* BARANG */}

                        <td className="px-5 py-4">

                          <div className="min-w-[220px]">

                            <div className="flex items-center gap-2">

                              <span className="font-black text-[var(--erp-arb-473b50)]">
                                {item.barang
                                  ?.code ||
                                  "-"}
                              </span>

                              {item.barang
                                ?.barcode && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-1.5 py-0.5 text-[9px] font-medium text-gray-400">
                                  <Barcode size={9} />
                                  Barcode
                                </span>
                              )}

                            </div>

                            <div className="mt-1 font-medium text-[var(--erp-arb-281d30)]">
                              {item.barang
                                ?.name ||
                                "-"}
                            </div>

                            {item.barang
                              ?.barcode && (
                              <div className="mt-0.5 font-mono text-[10px] text-gray-400">
                                {
                                  item.barang
                                    .barcode
                                }
                              </div>
                            )}

                          </div>

                        </td>

                        {/* KATEGORI */}

                        <td className="px-5 py-4">

                          <div className="min-w-[130px]">

                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f7f5f8)] px-2.5 py-1.5 text-[10px] font-bold text-[var(--erp-legacy-7a4e73)]">

                              <Boxes size={11} />

                              {categoryName}

                            </span>

                            {categoryCode && (
                              <div className="mt-1 font-mono text-[9px] font-semibold uppercase text-gray-400">
                                {categoryCode}
                              </div>
                            )}

                          </div>

                        </td>

                        {/* SATUAN */}

                        <td className="px-5 py-4">

                          <div className="font-bold text-[var(--erp-arb-473b50)]">
                            {mainUnit}
                          </div>

                          {conversionRate !==
                            1 &&
                            item.barang
                              ?.baseUnit && (
                              <div className="mt-1 rounded-md bg-[var(--erp-panel-tone-f7f6f7)] px-2 py-1 text-[9px] font-medium text-gray-400">
                                1 {mainUnit} ={" "}
                                {
                                  conversionRate
                                }{" "}
                                {
                                  item.barang
                                    .baseUnit
                                }
                              </div>
                            )}

                        </td>

                        {/* STOCK */}

                        <td className="px-5 py-4 text-right">

                          <div className="inline-flex flex-col items-end">

                            <div className="flex items-center gap-1.5">

                              <LockKeyhole
                                size={11}
                                className="text-gray-300"
                              />

                              <span className="text-base font-black text-[var(--erp-arb-281d30)]">
                                {formatNumber(
                                  Number(
                                    item.stock
                                  )
                                )}
                              </span>

                            </div>

                            <span className="text-[9px] font-semibold uppercase text-gray-400">
                              {mainUnit}
                            </span>

                          </div>

                        </td>

                        {/* KONVERSI */}

                        <td className="px-5 py-4 text-right">

                          {conversionRate !==
                            1 &&
                          convertedUnit ? (

                            <div>

                              <div className="font-black text-[var(--erp-legacy-7a4e73)]">
                                {formatNumber(
                                  convertedQty
                                )}
                              </div>

                              <div className="text-[9px] font-semibold uppercase text-gray-400">
                                {convertedUnit}
                              </div>

                            </div>

                          ) : (

                            <span className="text-xs text-gray-300">
                              —
                            </span>

                          )}

                        </td>

                        {/* PRICE */}

                        <td className="px-5 py-4 text-right">

                          {lastPurchasePrice >
                          0 ? (

                            <div className="inline-flex flex-col items-end">

                              <div className="font-black text-[var(--erp-arb-473b50)]">
                                {formatCurrency(
                                  lastPurchasePrice
                                )}
                              </div>

                              <div className="mt-0.5 text-[9px] font-semibold uppercase tracking-wide text-gray-400">
                                / {mainUnit}
                              </div>

                              {transactionPrice > 0 ? (
                                <div className="mt-1 text-[8px] font-bold uppercase tracking-wide text-[var(--erp-legacy-7a4e73)]">
                                  Transaksi Received Terakhir
                                </div>
                              ) : (
                                <div className="mt-1 text-[8px] font-bold uppercase tracking-wide text-gray-400">
                                  Harga Master Fallback
                                </div>
                              )}

                            </div>

                          ) : (

                            <span className="rounded-lg bg-gray-50 px-2.5 py-1.5 text-[10px] font-bold text-gray-400">
                              Belum ada harga
                            </span>

                          )}

                        </td>

                        {/* TOTAL VALUE */}

                        <td className="px-5 py-4 text-right">

                          <div className="inline-flex flex-col items-end">

                            <div className="flex items-center gap-1.5">

                              <WalletCards
                                size={11}
                                className="text-[var(--erp-legacy-7a4e73)]"
                              />

                              <span className="font-black text-[var(--erp-arb-2a1f33)]">
                                {formatCurrency(
                                  stockValue
                                )}
                              </span>

                            </div>

                            <div className="mt-0.5 text-[9px] font-medium text-gray-400">
                              {formatNumber(
                                Number(
                                  item.stock || 0
                                )
                              )}{" "}
                              ×{" "}
                              {formatCurrency(
                                lastPurchasePrice
                              )}
                            </div>

                          </div>

                        </td>

                        {/* SO TERAKHIR */}

                        <td className="px-5 py-4 text-right">

                          {lastOpname ? (

                            <div>

                              <div className="font-bold text-[var(--erp-arb-473b50)]">
                                {formatDate(
                                  lastOpname.date
                                )}
                              </div>

                              <div className="mt-0.5 font-mono text-[9px] text-gray-400">
                                {
                                  lastOpname.code
                                }
                              </div>

                            </div>

                          ) : (

                            <span className="rounded-lg bg-gray-50 px-2.5 py-1.5 text-[10px] font-semibold text-gray-400">
                              Belum SO
                            </span>

                          )}

                        </td>

                        {/* FISIK */}

                        <td className="px-5 py-4 text-right">

                          {lastOpname ? (

                            <div>

                              <span className="font-black text-[var(--erp-arb-281d30)]">
                                {formatNumber(
                                  Number(
                                    lastOpname.physicalQty
                                  )
                                )}
                              </span>

                              <div className="text-[9px] uppercase text-gray-400">
                                {mainUnit}
                              </div>

                            </div>

                          ) : (

                            <span className="text-gray-300">
                              —
                            </span>

                          )}

                        </td>

                        {/* DIFFERENCE */}

                        <td className="px-5 py-4 text-right">

                          {!lastOpname ? (

                            <span className="text-gray-300">
                              —
                            </span>

                          ) : difference > 0 ? (

                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 font-black text-emerald-700">

                              <ArrowUp size={12} />

                              +
                              {formatNumber(
                                difference
                              )}

                            </span>

                          ) : difference < 0 ? (

                            <span className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1.5 font-black text-red-700">

                              <ArrowDown size={12} />

                              {formatNumber(
                                difference
                              )}

                            </span>

                          ) : (

                            <span className="inline-flex items-center gap-1 rounded-lg bg-gray-50 px-2.5 py-1.5 font-bold text-gray-500">

                              <Minus size={12} />

                              0

                            </span>

                          )}

                        </td>

                        {/* STATUS SO */}

                        <td className="px-5 py-4 text-center">

                          {lastOpname ? (

                            <span
                              className={`
                                inline-flex
                                rounded-lg
                                border
                                px-2.5
                                py-1.5
                                text-[9px]
                                font-black
                                tracking-wide
                                ${opnameStatus.className}
                              `}
                            >
                              {
                                opnameStatus.text
                              }
                            </span>

                          ) : (

                            <span className="text-gray-300">
                              —
                            </span>

                          )}

                        </td>

                        {/* MINIMUM */}

                        <td className="px-5 py-4 text-right">

                          <div className="font-bold text-gray-600">
                            {formatNumber(
                              Number(
                                item.minimumStock
                              )
                            )}
                          </div>

                          <div className="text-[9px] uppercase text-gray-400">
                            {mainUnit}
                          </div>

                          {conversionRate !==
                            1 &&
                            item.minimumStockConvertedQty !==
                              undefined &&
                            item.barang
                              ?.baseUnit && (
                              <div className="mt-1 text-[9px] text-gray-400">
                                ≈{" "}
                                {formatNumber(
                                  Number(
                                    item.minimumStockConvertedQty
                                  )
                                )}{" "}
                                {
                                  item.barang
                                    .baseUnit
                                }
                              </div>
                            )}

                        </td>

                        {/* STATUS STOCK */}

                        <td className="px-5 py-4 text-center">

                          <span
                            className={`
                              inline-flex
                              items-center
                              gap-1.5
                              rounded-lg
                              border
                              px-2.5
                              py-1.5
                              text-[9px]
                              font-black
                              tracking-wide
                              ${stockStatus.className}
                            `}
                          >

                            <span
                              className={`h-1.5 w-1.5 rounded-full ${stockStatus.dot}`}
                            />

                            <StatusIcon
                              size={11}
                            />

                            {
                              stockStatus.text
                            }

                          </span>

                        </td>

                        {/* HISTORY */}

                        <td className="px-5 py-4 text-center">

                          <button
                            type="button"
                            onClick={() =>
                              openHistory(
                                item
                              )
                            }
                            className="
                              group/history
                              inline-flex
                              items-center
                              gap-1.5
                              rounded-xl
                              border
                              border-[var(--erp-tone-d9d4dd)]
                              bg-gradient-to-r
                              from-[var(--erp-tone-f7f6f8)]
                              to-[var(--erp-tone-f1eff3)]
                              px-3
                              py-2
                              text-[10px]
                              font-black
                              text-[var(--erp-legacy-7a4e73)]
                              shadow-sm
                              transition
                              hover:border-[var(--erp-tone-7a4e73)]
                              hover:bg-[var(--erp-tone-7a4e73)]
                              hover:text-white
                              hover:shadow-md
                              active:scale-95
                            "
                          >

                            <History
                              size={13}
                            />

                            Semua History

                            <ChevronRight
                              size={11}
                              className="transition group-hover/history:translate-x-0.5"
                            />

                          </button>

                        </td>

                      </tr>
                    );
                  }
                )

              )}

            </tbody>

          </table>

        </div>

        {!loading &&
          filteredData.length > 0 && (

            <div className="flex flex-col gap-3 border-t border-[var(--erp-tone-eceaed)] bg-[#FBFBFB] px-5 py-3.5 text-[10px] text-gray-400 md:flex-row md:items-center md:justify-between md:px-6">

              <div className="flex flex-wrap items-center gap-2">

                <div className="flex items-center gap-2">

                  <Activity
                    size={12}
                    className="text-[var(--erp-legacy-7a4e73)]"
                  />

                  Menampilkan{" "}

                  <strong className="text-gray-600">
                    {formatNumber(
                      filteredData.length
                    )}
                  </strong>{" "}

                  barang aktif

                </div>

                <span className="hidden h-3 w-px bg-gray-300 md:block" />

                <div className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--erp-tone-e3dfe6)] bg-card px-2.5 py-1.5">

                  <WalletCards
                    size={11}
                    className="text-[var(--erp-legacy-7a4e73)]"
                  />

                  <span>
                    Total Nilai:
                  </span>

                  <strong className="font-black text-[var(--erp-arb-2a1f33)]">
                    {formatCurrency(
                      totalStockValue
                    )}
                  </strong>

                </div>

              </div>

              <div className="flex flex-wrap items-center gap-3">

                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Aman{" "}
                  {stockSafeCount}
                </span>

                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  Minimum{" "}
                  {stockMinimumCount}
                </span>

                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                  Habis{" "}
                  {stockEmptyCount}
                </span>

              </div>

            </div>

          )}

      </div>

      {/* =================================================
          FULL STOCK HISTORY MODAL
      ================================================= */}

      {selectedHistory && (

        <div
          className="
            fixed
            inset-0
            z-50
            flex
            items-center
            justify-center
            bg-[var(--erp-tone-1b1421)]/75
            p-3
            backdrop-blur-md
            md:p-6
          "
          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              closeHistory();
            }
          }}
        >

          <div className="flex max-h-[94vh] w-full max-w-[1500px] flex-col overflow-hidden rounded-[28px] border border-white/20 bg-card shadow-[0_30px_100px_rgba(0,0,0,0.30)]">

            {/* MODAL HEADER */}

            <div className="relative overflow-hidden border-b border-[var(--erp-tone-e8e5ea)] bg-[var(--erp-tone-2a1f33)] px-5 py-5 text-white md:px-7 md:py-6">

              <div className="absolute -right-20 -top-20 h-56 w-56 rounded-full bg-white/5 blur-3xl" />

              <div className="relative flex items-start justify-between gap-4">

                <div className="min-w-0">

                  <div className="flex items-center gap-3">

                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/10">
                      <History size={20} />
                    </div>

                    <div className="min-w-0">

                      <div className="flex flex-wrap items-center gap-2">

                        <h2 className="text-lg font-black tracking-tight md:text-xl">
                          History Pergerakan Stock
                        </h2>

                        <span className="rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-emerald-200">
                          SELECTED MOVEMENTS
                        </span>

                        <span className="rounded-full border border-white/10 bg-white/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white/60">
                          Stock Movement
                        </span>

                      </div>

                      <p className="mt-0.5 truncate text-xs text-white/55 md:text-sm">
                        {
                          selectedHistory
                            .barang.name
                        }
                      </p>

                    </div>

                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">

                    <span className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[10px] font-bold text-white">

                      {
                        selectedHistory
                          .barang.code
                      }

                    </span>

                    <span className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[10px] font-semibold text-white/70">

                      Kategori:{" "}
                      {
                        getCategoryName(
                          selectedHistory.barang
                        )
                      }

                    </span>

                    <span className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[10px] font-semibold text-white/70">

                      Unit:{" "}
                      {
                        selectedHistory
                          .barang.unit
                      }

                    </span>

                    <span className="rounded-lg bg-emerald-400/10 px-2.5 py-1.5 text-[10px] font-bold text-emerald-200">

                      Stock:{" "}

                      {formatNumber(
                        Number(
                          selectedHistory.stock
                        )
                      )}{" "}

                      {
                        selectedHistory
                          .barang.unit
                      }

                    </span>

                    {Number(
                      selectedHistory
                        .conversionRate ||
                        selectedHistory
                          .barang
                          .conversionRate ||
                        1
                    ) !== 1 &&
                      selectedHistory
                        .barang
                        .baseUnit && (

                        <span className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[10px] font-semibold text-white/70">

                          Konversi:{" "}

                          {formatNumber(
                            Number(
                              selectedHistory.convertedStockQty ||
                                0
                            )
                          )}{" "}

                          {
                            selectedHistory
                              .barang
                              .baseUnit
                          }

                        </span>

                      )}

                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-[10px] font-semibold text-white/70">

                      <WalletCards size={11} />

                      Harga:{" "}

                      {formatCurrency(
                        Number(
                          selectedHistory.lastReceivedPrice ??
                            selectedHistory.price?.latestPurchasePrice ??
                            0
                        )
                      )}

                    </span>

                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-[10px] font-semibold text-white/70">

                      <Warehouse size={11} />

                      Outlet:{" "}

                      {
                        selectedHistory
                          .outlet.name
                      }

                    </span>

                  </div>

                </div>

                <button
                  type="button"
                  onClick={closeHistory}
                  aria-label="Tutup history"
                  className="
                    flex
                    h-10
                    w-10
                    shrink-0
                    items-center
                    justify-center
                    rounded-xl
                    bg-white/10
                    text-white/60
                    ring-1
                    ring-white/10
                    transition
                    hover:bg-white/15
                    hover:text-white
                  "
                >
                  <X size={19} />
                </button>

              </div>

            </div>

            {/* HISTORY KPI */}

            <div className="grid grid-cols-2 gap-3 border-b border-[var(--erp-tone-eae8ec)] bg-[var(--erp-panel-tone-f9f8fa)] p-4 md:grid-cols-4 md:p-5">

              <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-4 shadow-sm">

                <div className="flex items-center gap-2 text-gray-400">

                  <History
                    size={14}
                    className="text-[var(--erp-legacy-7a4e73)]"
                  />

                  <span className="text-[9px] font-black uppercase tracking-wider">
                    Total Movement
                  </span>

                </div>

                <p className="mt-2 text-xl font-black text-[var(--erp-arb-281d30)]">
                  {formatNumber(
                    historySummary.total
                  )}
                </p>

                <p className="mt-0.5 text-[9px] text-gray-400">
                  transaksi terpilih
                </p>

              </div>

              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">

                <div className="flex items-center gap-2 text-emerald-600">

                  <ArrowDownCircle size={14} />

                  <span className="text-[9px] font-black uppercase tracking-wider">
                    Stock In
                  </span>

                </div>

                <p className="mt-2 text-xl font-black text-emerald-700">

                  +
                  {formatNumber(
                    historySummary.stockIn
                  )}

                </p>

                <p className="mt-0.5 text-[9px] text-emerald-600/60">
                  barang masuk semua sumber
                </p>

              </div>

              <div className="rounded-2xl border border-red-100 bg-red-50/60 p-4">

                <div className="flex items-center gap-2 text-red-600">

                  <ArrowUpCircle size={14} />

                  <span className="text-[9px] font-black uppercase tracking-wider">
                    Stock Out
                  </span>

                </div>

                <p className="mt-2 text-xl font-black text-red-700">

                  -
                  {formatNumber(
                    historySummary.stockOut
                  )}

                </p>

                <p className="mt-0.5 text-[9px] text-red-600/60">
                  barang keluar semua sumber
                </p>

              </div>

              <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4">

                <div className="flex items-center gap-2 text-blue-600">

                  <Info size={14} />

                  <span className="text-[9px] font-black uppercase tracking-wider">
                    Informasi
                  </span>

                </div>

                <p className="mt-2 text-xl font-black text-blue-700">
                  {formatNumber(
                    historySummary.informational
                  )}
                </p>

                <p className="mt-0.5 text-[9px] text-blue-600/60">
                  stock opname APPROVED / info
                </p>

              </div>

            </div>

            {/* BODY */}

            <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">

              {historyLoading ? (

                <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-[#FBFBFB]">

                  <div className="text-center">

                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-efedf0)]">

                      <RefreshCw
                        size={25}
                        className="animate-spin text-[var(--erp-legacy-7a4e73)]"
                      />

                    </div>

                    <p className="text-sm font-bold text-[var(--erp-arb-473b50)]">
                      Memuat history stock
                    </p>

                    <p className="mt-1 max-w-md text-xs leading-5 text-gray-400">
                      Mengambil seluruh transaksi StockCard outlet,
                      termasuk barang masuk, pemakaian, manufacture,
                      POS, waste, adjustment, dan movement lainnya.
                    </p>

                  </div>

                </div>

              ) : historyError ? (

                <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-red-100 bg-red-50/50">

                  <div className="max-w-sm text-center">

                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-red-500">

                      <CircleX size={26} />

                    </div>

                    <p className="font-bold text-red-700">
                      Gagal mengambil history
                    </p>

                    <p className="mt-1 text-xs leading-5 text-red-600">
                      {historyError}
                    </p>

                    <button
                      type="button"
                      onClick={() =>
                        openHistory(
                          selectedHistory
                        )
                      }
                      className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[var(--erp-tone-2a1f33)] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--erp-tone-3e2e4a)]"
                    >

                      <RefreshCw size={13} />

                      Coba Lagi

                    </button>

                  </div>

                </div>

              ) : historyData.length === 0 ? (

                <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-dashed border-[var(--erp-tone-e3e0e6)] bg-[#FBFBFB]">

                  <div className="max-w-md text-center">

                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-f3f2f4)] text-gray-300">

                      <History size={30} />

                    </div>

                    <p className="font-bold text-gray-500">
                      Belum ada pergerakan stock
                    </p>

                    <p className="mt-1 text-xs leading-5 text-gray-400">
                      Barang ini belum memiliki
                      riwayat barang masuk, barang keluar,
                      atau stock opname APPROVED pada outlet ini.
                    </p>

                  </div>

                </div>

              ) : (

                <div className="overflow-hidden rounded-2xl border border-[var(--erp-tone-e3e0e6)]">

                  <div className="overflow-x-auto">

                    <table className="min-w-[1650px] w-full text-sm">

                      <thead className="bg-[var(--erp-panel-tone-f8f7f8)]">

                        <tr className="border-b border-[var(--erp-tone-e8e5ea)]">

                          {[
                            "No",
                            "Tanggal",
                            "Jenis Transaksi",
                            "Source",
                            "No. Transaksi",
                            "Masuk",
                            "Keluar",
                            "Stock Sebelum",
                            "Stock Sesudah",
                            "Status",
                            "User",
                            "Keterangan",
                          ].map(
                            (header) => (

                              <th
                                key={header}
                                className={`px-4 py-3 text-left text-[9px] font-black uppercase tracking-wider text-[var(--erp-arb-6e5a6b)] ${
                                  [
                                    "Masuk",
                                    "Keluar",
                                    "Stock Sebelum",
                                    "Stock Sesudah",
                                  ].includes(
                                    header
                                  )
                                    ? "text-right"
                                    : ""
                                } ${
                                  header ===
                                    "Status" ||
                                  header ===
                                    "User"
                                    ? "text-center"
                                    : ""
                                }`}
                              >
                                {header}
                              </th>

                            )
                          )}

                        </tr>

                      </thead>

                      <tbody>

                        {historyData.map(
                          (
                            history,
                            index
                          ) => {

                            const type =
                              getHistoryType(
                                history.type
                              );

                            const TypeIcon =
                              type.icon;

                            const isIn =
                              history.direction ===
                              "IN";

                            const isOut =
                              history.direction ===
                              "OUT";

                            const source =
                              getHistorySourceLabel(
                                history.source
                              );

                            const userName =
                              history.user
                                ?.name ||
                              history.user
                                ?.username ||
                              "-";

                            return (

                              <tr
                                key={
                                  history.id
                                }
                                className="
                                  border-b
                                  border-[var(--erp-tone-f0eef1)]
                                  last:border-b-0
                                  transition
                                  hover:bg-[#FBFBFB]
                                "
                              >

                                <td className="px-4 py-4 text-[10px] font-bold text-gray-400">

                                  {String(
                                    index + 1
                                  ).padStart(
                                    2,
                                    "0"
                                  )}

                                </td>

                                <td className="px-4 py-4">

                                  <div className="flex items-center gap-2.5">

                                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f3f2f4)] text-gray-400">

                                      <CalendarDays
                                        size={13}
                                      />

                                    </div>

                                    <div>

                                      <div className="font-bold text-[var(--erp-arb-473b50)]">

                                        {formatDate(
                                          history.date
                                        )}

                                      </div>

                                      <div className="mt-0.5 text-[9px] text-gray-400">

                                        {formatDateTime(
                                          history.date
                                        ).split(
                                          ", "
                                        )[1] ||
                                          ""}

                                      </div>

                                    </div>

                                  </div>

                                </td>

                                <td className="px-4 py-4">

                                  <span
                                    className={`
                                      inline-flex
                                      items-center
                                      gap-1.5
                                      rounded-lg
                                      border
                                      px-2.5
                                      py-1.5
                                      text-[9px]
                                      font-black
                                      ${type.className}
                                    `}
                                  >

                                    <TypeIcon
                                      size={12}
                                    />

                                    {
                                      type.text
                                    }

                                  </span>

                                </td>

                                <td className="px-4 py-4">

                                  <span className="inline-flex rounded-lg border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f9f8f9)] px-2.5 py-1.5 text-[9px] font-black uppercase tracking-wide text-[var(--erp-arb-6e5a6b)]">

                                    {
                                      source
                                    }

                                  </span>

                                </td>

                                <td className="px-4 py-4">

                                  <span className="rounded-lg bg-[var(--erp-panel-tone-f7f6f7)] px-2.5 py-1.5 font-mono text-[10px] font-bold text-[var(--erp-arb-473b50)]">

                                    {history.number ||
                                      "-"}

                                  </span>

                                </td>

                                <td className="px-4 py-4 text-right">

                                  {isIn ? (

                                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[10px] font-black text-emerald-700">

                                      <ArrowDownCircle
                                        size={12}
                                      />

                                      +
                                      {formatNumber(
                                        Number(
                                          history.qty
                                        )
                                      )}

                                    </span>

                                  ) : (

                                    <span className="text-gray-200">
                                      —
                                    </span>

                                  )}

                                </td>

                                <td className="px-4 py-4 text-right">

                                  {isOut ? (

                                    <span className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1.5 text-[10px] font-black text-red-700">

                                      <ArrowUpCircle
                                        size={12}
                                      />

                                      -
                                      {formatNumber(
                                        Number(
                                          history.qty
                                        )
                                      )}

                                    </span>

                                  ) : (

                                    <span className="text-gray-200">
                                      —
                                    </span>

                                  )}

                                </td>

                                <td className="px-4 py-4 text-right">

                                  {history.stockBefore !==
                                  null ? (

                                    <span className="font-black text-gray-600">

                                      {formatNumber(
                                        Number(
                                          history.stockBefore
                                        )
                                      )}

                                    </span>

                                  ) : (

                                    <span className="text-gray-300">
                                      —
                                    </span>

                                  )}

                                </td>

                                <td className="px-4 py-4 text-right">

                                  {history.stockAfter !==
                                  null ? (

                                    <span className="font-black text-[var(--erp-legacy-7a4e73)]">

                                      {formatNumber(
                                        Number(
                                          history.stockAfter
                                        )
                                      )}

                                    </span>

                                  ) : (

                                    <span className="text-gray-300">
                                      —
                                    </span>

                                  )}

                                </td>

                                <td className="px-4 py-4 text-center">

                                  {history.status ? (

                                    <span className="inline-flex rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-[9px] font-bold uppercase text-gray-600">

                                      {
                                        history.status
                                      }

                                    </span>

                                  ) : (

                                    <span className="text-gray-200">
                                      —
                                    </span>

                                  )}

                                </td>

                                <td className="px-4 py-4 text-center">

                                  {userName !==
                                  "-" ? (

                                    <div className="inline-flex max-w-[130px] items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f6f5f7)] px-2.5 py-1.5">

                                      <span className="truncate text-[9px] font-bold text-[var(--erp-legacy-7a4e73)]">

                                        {
                                          userName
                                        }

                                      </span>

                                    </div>

                                  ) : (

                                    <span className="text-[9px] text-gray-300">
                                      SYSTEM
                                    </span>

                                  )}

                                </td>

                                <td className="px-4 py-4">

                                  <div className="max-w-[420px]">

                                    <p className="text-xs font-medium leading-5 text-gray-600">

                                      {
                                        history.description ||
                                        "-"
                                      }

                                    </p>

                                    {(history.fromOutlet ||
                                      history.toOutlet) && (

                                      <div className="mt-2 flex flex-wrap items-center gap-1.5">

                                        {history.fromOutlet && (
                                          <span className="rounded-md bg-orange-50 px-2 py-1 text-[9px] font-bold text-orange-600">

                                            {
                                              history
                                                .fromOutlet
                                                .code
                                            }

                                          </span>
                                        )}

                                        {history.fromOutlet &&
                                          history.toOutlet && (
                                            <ChevronRight
                                              size={11}
                                              className="text-gray-300"
                                            />
                                          )}

                                        {history.toOutlet && (
                                          <span className="rounded-md bg-blue-50 px-2 py-1 text-[9px] font-bold text-blue-600">

                                            {
                                              history
                                                .toOutlet
                                                .code
                                            }

                                          </span>
                                        )}

                                      </div>
                                    )}

                                    {(history.stockBefore !==
                                      null ||
                                      history.stockAfter !==
                                        null) && (

                                      <div className="mt-2 inline-flex items-center gap-2 rounded-lg bg-[var(--erp-panel-tone-f9f8f9)] px-2.5 py-1.5 text-[9px] font-semibold text-gray-400">

                                        <span>
                                          Saldo
                                        </span>

                                        <span className="font-bold text-gray-600">

                                          {history.stockBefore !==
                                          null
                                            ? formatNumber(
                                                Number(
                                                  history.stockBefore
                                                )
                                              )
                                            : "-"}

                                        </span>

                                        <ChevronRight
                                          size={10}
                                        />

                                        <span className="font-bold text-[var(--erp-legacy-7a4e73)]">

                                          {history.stockAfter !==
                                          null
                                            ? formatNumber(
                                                Number(
                                                  history.stockAfter
                                                )
                                              )
                                            : "-"}

                                        </span>

                                      </div>

                                    )}

                                  </div>

                                </td>

                              </tr>

                            );

                          }
                        )}

                      </tbody>

                    </table>

                  </div>

                </div>

              )}

            </div>

            {/* FOOTER */}

            <div className="flex flex-col gap-3 border-t border-[var(--erp-tone-e8e6ea)] bg-[var(--erp-panel-tone-f9f8fa)] px-5 py-4 md:flex-row md:items-center md:justify-between md:px-6">

              <div className="flex flex-wrap items-center gap-2 text-[10px] font-medium text-gray-400">

                <ShieldCheck
                  size={13}
                  className="text-[var(--erp-legacy-7a4e73)]"
                />

                <span>
                  History movement bersifat
                  read-only.
                </span>

                <span className="hidden h-3 w-px bg-gray-300 md:block" />

                <span>
                  Semua transaksi yang tercatat pada StockCard outlet ditampilkan.
                </span>

              </div>

              <button
                type="button"
                onClick={closeHistory}
                className="
                  inline-flex
                  items-center
                  justify-center
                  rounded-xl
                  bg-[var(--erp-tone-2a1f33)]
                  px-5
                  py-2.5
                  text-xs
                  font-bold
                  text-white
                  shadow-sm
                  transition
                  hover:bg-[var(--erp-tone-3e2e4a)]
                  active:scale-[0.98]
                "
              >
                Tutup History
              </button>

            </div>

          </div>

        </div>

      )}

    </div>
  );
}