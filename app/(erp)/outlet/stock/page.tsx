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
  // LOAD ALL ACTIVE TRANSACTION IDS
  // =====================================================
  /*
   * Barang dianggap AKTIF apabila barang tersebut mempunyai
   * minimal satu history/transaksi pada outlet yang sedang
   * ditampilkan.
   *
   * Jadi bukan berdasarkan:
   *   stock > 0
   *
   * Karena barang yang pernah transaksi lalu stock menjadi 0
   * tetap harus tampil sebagai barang aktif/transaksional.
   *
   * History diambil SATU KALI untuk seluruh outlet,
   * kemudian barangId-nya dibuat Set.
   */

  async function loadActiveTransactionBarangIds(
    targetOutlet: string
  ): Promise<Set<number>> {
    const activeIds = new Set<number>();

    try {
      const params =
        new URLSearchParams();

      if (targetOutlet) {
        params.set(
          "outletId",
          targetOutlet
        );
      }

      params.set(
        "scope",
        "ALL"
      );

      params.set(
        "includeAll",
        "true"
      );

      params.set(
        "includeAllSources",
        "true"
      );

      params.set(
        "includeAllTypes",
        "true"
      );

      params.set(
        "direction",
        "ALL"
      );

      /*
       * Ambil cukup besar karena ini dipakai untuk
       * menentukan barang aktif pada outlet.
       */
      params.set(
        "limit",
        "10000"
      );

      const res = await fetch(
        `/api/outlet/stock/history?${params.toString()}`,
        {
          cache: "no-store",
        }
      );

      if (!res.ok) {
        throw new Error(
          "Gagal mengambil daftar transaksi stock outlet"
        );
      }

      const result: HistoryResponse =
        await res.json();

      if (
        !result?.success ||
        !Array.isArray(result?.data)
      ) {
        throw new Error(
          result?.message ||
            "Response history stock tidak valid"
        );
      }

      for (const row of result.data) {
        const barangId =
          Number(row?.barangId || 0);

        if (barangId > 0) {
          activeIds.add(barangId);
        }
      }
    } catch (error) {
      console.error(
        "LOAD ACTIVE TRANSACTION BARANG ERROR:",
        error
      );

      /*
       * Jangan diam-diam menganggap semua barang aktif.
       * Jika audit history gagal, loadStock akan menampilkan
       * error sehingga user tidak melihat data yang misleading.
       */
      throw error;
    }

    return activeIds;
  }

  // =====================================================
  // LAST RECEIVED TRANSACTION PRICE
  // =====================================================
  /*
   * Harga yang ditampilkan di tabel bukan lagi semata-mata
   * Barang.purchasePrice.
   *
   * Prioritas:
   *   1. Harga transaksi IN terakhir yang sudah committed/received
   *      dari SEMUA source history.
   *   2. Jika transaksi tersebut tidak membawa field harga,
   *      lanjut mencari transaksi IN berikutnya yang memiliki harga.
   *   3. Jika tidak ada harga transaksi sama sekali, caller
   *      menggunakan harga master Barang sebagai fallback.
   *
   * History API sengaja dibaca dengan includeAllSources=true
   * agar Purchase/Receipt, transfer, delivery, manufacture,
   * adjustment, dan source lain yang memang mengirim harga
   * tidak terlewat hanya karena source tertentu difilter.
   */

  function readTransactionPrice(
    row: HistoryRow
  ): number {
    const candidateRow =
      row as HistoryRow & Record<string, unknown>;

    const candidates: unknown[] = [
      candidateRow.transactionUnitPrice,
      candidateRow.unitPrice,
      candidateRow.price,
      candidateRow.purchasePrice,
      candidateRow.costPrice,
      candidateRow.averageCost,
      candidateRow.hargaBeli,
      candidateRow.harga,
      candidateRow.transactionPrice,
      (candidateRow as any).itemPrice,
      (candidateRow as any).receiptPrice,
      (candidateRow as any).cost,
      (candidateRow as any).unitCost,
      (candidateRow as any).purchase?.price,
      (candidateRow as any).receiptItem?.price,
      (candidateRow as any).purchaseItem?.price,
      (candidateRow as any).transferItem?.price,
      (candidateRow as any).deliveryItem?.price,
      (candidateRow as any).manufactureItem?.price,
      (candidateRow as any).item?.price,
    ];

    for (const candidate of candidates) {
      if (
        candidate === null ||
        candidate === undefined ||
        candidate === ""
      ) {
        continue;
      }

      const value = Number(candidate);

      if (
        Number.isFinite(value) &&
        value > 0
      ) {
        return value;
      }
    }

    return 0;
  }

  function isCommittedReceivedMovement(
    row: HistoryRow
  ): boolean {
    const direction = String(
      row?.direction || ""
    )
      .trim()
      .toUpperCase();

    if (direction !== "IN") {
      return false;
    }

    const status = String(
      row?.status || ""
    )
      .trim()
      .toUpperCase();

    /*
     * Jika status eksplisit masih draft/pending/cancelled/rejected,
     * jangan pernah dipakai sebagai harga terakhir.
     * Status kosong dianggap committed karena row tersebut sudah
     * menjadi movement IN pada history stock.
     */
    if (
      [
        "DRAFT",
        "PENDING",
        "WAITING",
        "WAITING_APPROVAL",
        "CANCELLED",
        "CANCELED",
        "REJECTED",
        "VOID",
      ].includes(status)
    ) {
      return false;
    }

    return true;
  }

  async function loadLatestReceivedTransactionPrices(
    targetOutlet: string
  ): Promise<Map<number, {
    price: number;
    date: string;
    source: string;
  }>> {
    const latest = new Map<
      number,
      {
        price: number;
        date: string;
        source: string;
      }
    >();

    const params =
      new URLSearchParams();

    if (targetOutlet) {
      params.set(
        "outletId",
        targetOutlet
      );
    }

    params.set(
      "scope",
      "ALL"
    );
    params.set(
      "includeAll",
      "true"
    );
    params.set(
      "includeAllSources",
      "true"
    );
    params.set(
      "includeAllTypes",
      "true"
    );
    params.set(
      "direction",
      "IN"
    );
    params.set(
      "limit",
      "10000"
    );

    const res = await fetch(
      `/api/outlet/stock/history?${params.toString()}`,
      {
        cache: "no-store",
      }
    );

    const result: HistoryResponse =
      await res.json();

    if (
      !res.ok ||
      !result?.success ||
      !Array.isArray(result?.data)
    ) {
      throw new Error(
        result?.message ||
          "Gagal mengambil harga transaksi received outlet"
      );
    }

    for (const row of result.data) {
      if (!isCommittedReceivedMovement(row)) {
        continue;
      }

      const barangId = Number(
        row?.barangId || 0
      );

      if (barangId <= 0) {
        continue;
      }

      const price =
        readTransactionPrice(row);

      /*
       * Tidak semua source mempunyai harga.
       * Contoh transfer/delivery bisa hanya membawa qty.
       * Row tanpa harga dilewati agar tidak menimpa harga
       * transaksi terakhir yang valid.
       */
      if (price <= 0) {
        continue;
      }

      const date = String(
        row?.date || ""
      );
      const existing =
        latest.get(barangId);

      if (
        !existing ||
        new Date(date).getTime() >
          new Date(existing.date).getTime()
      ) {
        latest.set(barangId, {
          price,
          date,
          source: String(
            row?.source ||
              row?.type ||
              "SYSTEM"
          ),
        });
      }
    }

    return latest;
  }

  // =====================================================
  // LOAD STOCK
  // =====================================================

  async function loadStock(
    selectedOutlet = outletId
  ) {
    try {
      setLoading(true);
      setError("");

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
       * 2. Ambil seluruh barang yang pernah bertransaksi
       * ===================================================
       */

      const activeBarangIds =
        await loadActiveTransactionBarangIds(
          targetOutlet
        );

      /*
       * ===================================================
       * 3. Ambil harga transaksi IN terakhir
       * ===================================================
       *
       * Harga dicari dari history yang sudah menjadi movement
       * IN/received dan mencakup SEMUA source.
       */
      let latestReceivedPrices =
        new Map<number, {
          price: number;
          date: string;
          source: string;
        }>();

      try {
        latestReceivedPrices =
          await loadLatestReceivedTransactionPrices(
            targetOutlet
          );
      } catch (priceError) {
        /*
         * Kegagalan lookup harga tidak boleh menghilangkan
         * stock yang valid. Tabel tetap memakai harga master
         * sebagai fallback.
         */
        console.error(
          "LOAD LATEST RECEIVED PRICE ERROR:",
          priceError
        );
      }

      const stockRowsWithLatestPrice =
        stockRows.map((row) => {
          const latest =
            latestReceivedPrices.get(
              Number(row.barangId)
            );

          return {
            ...row,
            lastReceivedPrice:
              latest?.price || 0,
            lastReceivedDate:
              latest?.date || null,
            lastReceivedSource:
              latest?.source || null,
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

      const activeStockRows =
        stockRowsWithLatestPrice.filter(
          (item) =>
            activeBarangIds.has(
              Number(item.barangId)
            )
        );

      setData(activeStockRows);
    } catch (error: any) {
      console.error(
        "LOAD OUTLET STOCK ERROR:",
        error
      );

      setData([]);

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
    return filteredData.reduce(
      (total, item) =>
        total + Number(item.stock || 0),
      0
    );
  }, [filteredData]);

  const totalConvertedStock = useMemo(() => {
    return filteredData.reduce(
      (total, item) =>
        total +
        Number(
          item.convertedStockQty || 0
        ),
      0
    );
  }, [filteredData]);

  const totalStockValue = useMemo(() => {
    return filteredData.reduce(
      (total, item) => {
        const stock = Number(
          item.stock || 0
        );

        const purchasePrice = Number(
          item.barang?.purchasePrice || 0
        );

        return (
          total +
          stock * purchasePrice
        );
      },
      0
    );
  }, [filteredData]);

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
       * HISTORY MODAL — ONLY REQUIRED BUSINESS MOVEMENTS
       * =====================================================
       *
       * Modal TIDAK lagi meminta seluruh audit trail.
       *
       * Yang dibaca hanya:
       *   1. BARANG MASUK  -> semua source
       *   2. BARANG KELUAR -> semua source
       *   3. STOCK OPNAME  -> hanya APPROVED
       *
       * Dengan pemisahan request berdasarkan direction/type,
       * API hanya mengembalikan data yang memang dibutuhkan
       * modal sehingga transaksi POS, manufacture, adjustment,
       * waste, draft/pending, purchase order, dan aktivitas
       * informational lainnya tidak ikut dibaca sebagai history.
       *
       * Semua request tetap dibatasi:
       *   outletId + barangId
       *
       * Jadi data history tetap konsisten dengan stock outlet
       * dan barang yang sedang dibuka.
       */

      async function fetchHistory(
        extraParams: Record<string, string>
      ): Promise<HistoryResponse> {
        const params =
          new URLSearchParams();

        params.set(
          "outletId",
          targetOutletId
        );

        params.set(
          "barangId",
          String(stock.barangId)
        );

        /*
         * Scope tetap outlet karena history modal
         * hanya untuk barang pada outlet yang dipilih.
         */
        params.set(
          "scope",
          "ALL"
        );

        /*
         * Semua source tetap diizinkan.
         * Pembatasan dilakukan pada direction/type/status,
         * bukan pada source tertentu.
         */
        params.set(
          "includeAllSources",
          "true"
        );

        /*
         * Jangan meminta seluruh type.
         * Type hanya ditambahkan oleh caller yang memang
         * membutuhkan Stock Opname.
         */
        params.set(
          "includeAll",
          "false"
        );

        for (
          const [key, value]
          of Object.entries(
            extraParams
          )
        ) {
          params.set(key, value);
        }

        const res = await fetch(
          `/api/outlet/stock/history?${params.toString()}`,
          {
            cache: "no-store",
          }
        );

        const result: HistoryResponse =
          await res.json();

        if (
          !res.ok ||
          !result.success
        ) {
          throw new Error(
            result.message ||
              "Gagal mengambil history stock"
          );
        }

        return result;
      }

      /*
       * =====================================================
       * 1. BARANG MASUK
       * =====================================================
       *
       * Semua source yang menghasilkan movement IN.
       */
      const incomingResult =
        await fetchHistory({
          direction: "IN",
          limit: "1000",
        });

      /*
       * =====================================================
       * 2. BARANG KELUAR
       * =====================================================
       *
       * Semua source yang menghasilkan movement OUT.
       */
      const outgoingResult =
        await fetchHistory({
          direction: "OUT",
          limit: "1000",
        });

      /*
       * =====================================================
       * 3. STOCK OPNAME APPROVED
       * =====================================================
       *
       * Stock opname yang belum APPROVED tidak masuk
       * history final karena belum menjadi hasil stock
       * yang sah.
       *
       * Type dibatasi STOCK_OPNAME dan status APPROVED.
       */
      const opnameResult =
        await fetchHistory({
          type: "STOCK_OPNAME",
          status: "APPROVED",
          limit: "1000",
        });

      const incomingRows =
        Array.isArray(
          incomingResult.data
        )
          ? incomingResult.data
          : [];

      const outgoingRows =
        Array.isArray(
          outgoingResult.data
        )
          ? outgoingResult.data
          : [];

      const opnameRows =
        Array.isArray(
          opnameResult.data
        )
          ? opnameResult.data.filter(
              (row) =>
                String(
                  row?.type || ""
                )
                  .trim()
                  .toUpperCase() ===
                  "STOCK_OPNAME" &&
                String(
                  row?.status || ""
                )
                  .trim()
                  .toUpperCase() ===
                  "APPROVED"
            )
          : [];

      /*
       * Gabungkan hanya tiga kelompok yang diizinkan.
       *
       * Deduplicate berdasarkan id supaya apabila API
       * mengembalikan row yang sama pada lebih dari satu
       * query, row tidak tampil dua kali.
       */
      const rowMap =
        new Map<
          string,
          HistoryRow
        >();

      for (
        const row of [
          ...incomingRows,
          ...outgoingRows,
          ...opnameRows,
        ]
      ) {
        const key =
          String(
            row?.id ??
              `${row?.date}-${row?.type}-${row?.number}-${row?.barangId}-${row?.qty}`
          );

        if (!rowMap.has(key)) {
          rowMap.set(
            key,
            row
          );
        }
      }

      const sortedRows =
        Array.from(
          rowMap.values()
        ).sort((a, b) => {
          const dateA =
            new Date(
              a.date
            ).getTime();

          const dateB =
            new Date(
              b.date
            ).getTime();

          return (
            dateB - dateA
          );
        });

      /*
       * Summary dihitung dari hasil tiga kelompok final,
       * bukan dari summary API yang masih bisa mengandung
       * transaksi lain.
       */
      const stockIn =
        sortedRows.reduce(
          (total, row) =>
            total +
            (
              row.direction ===
              "IN"
                ? Number(
                    row.qty || 0
                  )
                : 0
            ),
          0
        );

      const stockOut =
        sortedRows.reduce(
          (total, row) =>
            total +
            (
              row.direction ===
              "OUT"
                ? Number(
                    row.qty || 0
                  )
                : 0
            ),
          0
        );

      const informational =
        sortedRows.filter(
          (row) =>
            row.direction ===
            "INFO"
        ).length;

      setHistoryData(
        sortedRows
      );

      setHistorySummary({
        total:
          sortedRows.length,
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
          "Gagal mengambil history stock masuk, stock keluar, dan stock opname approved"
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
    <div className="min-h-full bg-[#F3F7F5] p-4 md:p-6 lg:p-8">

      {/* PREMIUM BACKGROUND */}

      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">

        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-[#497F70]/10 blur-3xl" />

        <div className="absolute -bottom-40 -left-32 h-96 w-96 rounded-full bg-[#18352D]/5 blur-3xl" />

      </div>

      {/* =================================================
          TOP HEADER
      ================================================= */}

      <div className="mb-6 overflow-hidden rounded-[28px] border border-[#D9E8E2] bg-[#173B31] shadow-[0_18px_55px_rgba(24,53,45,0.14)]">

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
                  bg-white
                  px-4
                  py-3
                  text-xs
                  font-bold
                  text-[#173B31]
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

        <div className="relative overflow-hidden rounded-2xl border border-[#CFE3DA] bg-gradient-to-br from-[#ECF7F2] to-white p-5 shadow-sm">

          <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-[#497F70]/10" />

          <div className="relative flex items-start gap-3">

            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DCEDE5] text-[#497F70]">

              {outletLocked ? (
                <LockKeyhole size={18} />
              ) : (
                <ShieldCheck size={18} />
              )}

            </div>

            <div className="min-w-0">

              <div className="flex flex-wrap items-center gap-2">

                <p className="text-sm font-bold text-[#285346]">
                  {outletLocked
                    ? "Outlet akun terkunci"
                    : "Stock sistem terkunci"}
                </p>

                <span className="rounded-full bg-white px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#497F70] shadow-sm">
                  Protected
                </span>

              </div>

              <p className="mt-1 text-xs leading-5 text-[#56766B]">
                {outletLocked
                  ? "Akun Admin Outlet hanya dapat melihat stock dari outlet yang terhubung dengan akun."
                  : "Stock utama menggunakan satuan Master Barang. Harga terakhir dihitung berdasarkan purchase price Master Barang."}
              </p>

              {userOutlet && (
                <div className="mt-3 inline-flex items-center gap-2 rounded-xl border border-[#D7E7E0] bg-white px-3 py-2 text-xs font-bold text-[#497F70] shadow-sm">

                  <Warehouse size={13} />

                  {userOutlet.code} —{" "}
                  {userOutlet.name}

                </div>
              )}

            </div>

          </div>

        </div>

        <div className="rounded-2xl border border-[#DCE7E2] bg-white p-5 shadow-sm">

          <div className="flex items-start gap-3">

            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F3] text-[#497F70]">
              <Scale size={18} />
            </div>

            <div>

              <p className="text-sm font-bold text-[#18352D]">
                Kontrol satuan & nilai
              </p>

              <p className="mt-1 text-xs leading-5 text-gray-500">
                Qty utama tetap mengikuti
                satuan barang. Harga terakhir
                digunakan untuk menghitung
                estimasi nilai persediaan.
              </p>

              <div className="mt-3 flex flex-wrap gap-2">

                <span className="rounded-lg bg-[#F5F8F6] px-2.5 py-1 text-[10px] font-semibold text-[#56766B]">
                  Stock Utama
                </span>

                <span className="rounded-lg bg-[#F5F8F6] px-2.5 py-1 text-[10px] font-semibold text-[#56766B]">
                  Konversi
                </span>

                <span className="rounded-lg bg-[#F5F8F6] px-2.5 py-1 text-[10px] font-semibold text-[#56766B]">
                  Harga Terakhir
                </span>

                <span className="rounded-lg bg-[#F5F8F6] px-2.5 py-1 text-[10px] font-semibold text-[#56766B]">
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

      <div className="mb-6 rounded-[24px] border border-[#DCE8E3] bg-white p-4 shadow-[0_8px_30px_rgba(24,53,45,0.05)] md:p-5">

        <div className="mb-4 flex items-center justify-between">

          <div className="flex items-center gap-3">

            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF3EF] text-[#497F70]">
              <SlidersHorizontal size={17} />
            </div>

            <div>

              <h2 className="text-sm font-bold text-[#18352D]">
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
                <span className="inline-flex items-center gap-1 rounded-md border border-[#DCE8E3] bg-[#F4F8F6] px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-[#497F70]">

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
                    : "text-[#497F70]"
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
                    border-[#DCE5E1]
                    bg-[#F1F5F3]
                    px-4
                    py-3
                    pl-10
                    pr-10
                    text-sm
                    font-semibold
                    text-[#587168]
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
                    border-[#D6E4DE]
                    bg-[#F9FBFA]
                    px-4
                    py-3
                    pl-10
                    pr-10
                    text-sm
                    font-semibold
                    text-[#35564C]
                    outline-none
                    transition
                    focus:border-[#497F70]
                    focus:bg-white
                    focus:ring-4
                    focus:ring-[#497F70]/10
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
                className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-[#497F70]"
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
                  border-[#D6E4DE]
                  bg-[#F9FBFA]
                  px-4
                  py-3
                  pl-10
                  pr-10
                  text-sm
                  font-semibold
                  text-[#35564C]
                  outline-none
                  transition
                  focus:border-[#497F70]
                  focus:bg-white
                  focus:ring-4
                  focus:ring-[#497F70]/10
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
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#497F70]"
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
                  border-[#D6E4DE]
                  bg-[#F9FBFA]
                  py-3
                  pl-10
                  pr-4
                  text-sm
                  font-medium
                  text-[#18352D]
                  outline-none
                  transition
                  placeholder:text-gray-400
                  focus:border-[#497F70]
                  focus:bg-white
                  focus:ring-4
                  focus:ring-[#497F70]/10
                "
              />

              {!search && (
                <span className="pointer-events-none absolute right-3.5 top-1/2 hidden -translate-y-1/2 rounded-md bg-white px-2 py-1 text-[9px] font-bold text-gray-300 shadow-sm ring-1 ring-gray-100 md:block">
                  SEARCH
                </span>
              )}

            </div>

          </div>

        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#EEF3F0] pt-4">

          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
            View:
          </span>

          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE9E3] bg-[#F4F9F7] px-2.5 py-1.5 text-[10px] font-bold text-[#497F70]">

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

        <div className="group relative overflow-hidden rounded-2xl border border-[#DCE8E3] bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md md:p-5">

          <div className="relative flex items-start justify-between">

            <div>

              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                Barang Aktif
              </p>

              <p className="mt-2 text-2xl font-black tracking-tight text-[#18352D]">
                {formatNumber(
                  filteredData.length
                )}
              </p>

              <p className="mt-1 text-[10px] text-gray-400">
                memiliki transaksi
              </p>

            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF3EF] text-[#497F70]">
              <Boxes size={19} />
            </div>

          </div>

        </div>

        <div className="group relative overflow-hidden rounded-2xl border border-[#DCE8E3] bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md md:p-5">

          <div className="relative flex items-start justify-between">

            <div>

              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                Total Stock
              </p>

              <p className="mt-2 text-2xl font-black tracking-tight text-[#18352D]">
                {formatNumber(
                  totalStock
                )}
              </p>

              <p className="mt-1 text-[10px] text-gray-400">
                qty satuan utama
              </p>

            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EDF6F1] text-[#497F70]">
              <Warehouse size={19} />
            </div>

          </div>

        </div>

        <div className="group relative overflow-hidden rounded-2xl border border-[#DCE8E3] bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md md:p-5">

          <div className="relative flex items-start justify-between">

            <div>

              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                Stock Opname
              </p>

              <p className="mt-2 text-2xl font-black tracking-tight text-[#18352D]">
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

        <div className="group relative overflow-hidden rounded-2xl border border-[#DCE8E3] bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md md:p-5">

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
                    : "text-[#18352D]"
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

        <div className="group relative col-span-2 overflow-hidden rounded-2xl border border-[#CFE3DA] bg-gradient-to-br from-[#173B31] to-[#245447] p-4 shadow-[0_10px_30px_rgba(23,59,49,0.15)] transition hover:-translate-y-0.5 hover:shadow-lg lg:col-span-1 md:p-5">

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

      <div className="overflow-hidden rounded-[26px] border border-[#DCE8E3] bg-white shadow-[0_12px_40px_rgba(24,53,45,0.06)]">

        <div className="flex flex-col gap-4 border-b border-[#E8EFEC] bg-gradient-to-r from-white to-[#F8FBF9] px-5 py-5 md:flex-row md:items-center md:justify-between md:px-6">

          <div className="flex items-center gap-3">

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#173B31] text-white shadow-sm">
              <Package size={18} />
            </div>

            <div>

              <div className="flex items-center gap-2">

                <h2 className="text-sm font-bold text-[#18352D] md:text-base">
                  Persediaan Outlet
                </h2>

                <span className="rounded-full bg-[#EAF3EF] px-2 py-0.5 text-[9px] font-bold text-[#497F70]">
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

            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE9E4] bg-[#F8FAF9] px-3 py-2 text-[10px] font-semibold text-gray-500">
              <LockKeyhole size={12} />
              Read Only
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE9E4] bg-[#F8FAF9] px-3 py-2 text-[10px] font-semibold text-gray-500">
              <Scale size={12} />
              Base Unit
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE9E4] bg-[#F8FAF9] px-3 py-2 text-[10px] font-semibold text-gray-500">
              <WalletCards size={12} />
              Nilai Stock
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE9E4] bg-[#F8FAF9] px-3 py-2 text-[10px] font-semibold text-gray-500">
              <Activity size={12} />
              Full Audit
            </span>

          </div>

        </div>

        <div className="overflow-x-auto">

          <table className="min-w-[1900px] w-full text-sm">

            <thead className="bg-[#F7FAF8]">

              <tr className="border-b border-[#E4ECE8]">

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
                    className={`px-5 py-3.5 text-left text-[10px] font-black uppercase tracking-wider text-[#587168] ${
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

                      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF3EF]">

                        <RefreshCw
                          size={24}
                          className="animate-spin text-[#497F70]"
                        />

                      </div>

                      <p className="text-sm font-bold text-[#35564C]">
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

                      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F1F5F3] text-gray-300">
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
                     * Harga transaksi received terakhir adalah
                     * prioritas. Jika source history tidak membawa
                     * harga atau memang belum ada transaksi berharga,
                     * fallback ke harga master Barang yang terhubung
                     * dengan outlet.
                     */
                    const lastPurchasePrice =
                      transactionPrice > 0
                        ? transactionPrice
                        : Number(
                            item.barang
                              ?.purchasePrice ||
                              0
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
                          border-[#EDF2EF]
                          transition
                          hover:bg-[#FAFCFB]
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

                              <span className="font-black text-[#35564C]">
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

                            <div className="mt-1 font-medium text-[#18352D]">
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

                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE9E4] bg-[#F4F9F7] px-2.5 py-1.5 text-[10px] font-bold text-[#497F70]">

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

                          <div className="font-bold text-[#35564C]">
                            {mainUnit}
                          </div>

                          {conversionRate !==
                            1 &&
                            item.barang
                              ?.baseUnit && (
                              <div className="mt-1 rounded-md bg-[#F5F8F6] px-2 py-1 text-[9px] font-medium text-gray-400">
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

                              <span className="text-base font-black text-[#18352D]">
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

                              <div className="font-black text-[#497F70]">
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

                              <div className="font-black text-[#35564C]">
                                {formatCurrency(
                                  lastPurchasePrice
                                )}
                              </div>

                              <div className="mt-0.5 text-[9px] font-semibold uppercase tracking-wide text-gray-400">
                                / {mainUnit}
                              </div>

                              {transactionPrice > 0 ? (
                                <div className="mt-1 text-[8px] font-bold uppercase tracking-wide text-[#497F70]">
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
                                className="text-[#497F70]"
                              />

                              <span className="font-black text-[#173B31]">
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

                              <div className="font-bold text-[#35564C]">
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

                              <span className="font-black text-[#18352D]">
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
                              border-[#CFE2D9]
                              bg-gradient-to-r
                              from-[#F4FAF7]
                              to-[#ECF6F1]
                              px-3
                              py-2
                              text-[10px]
                              font-black
                              text-[#497F70]
                              shadow-sm
                              transition
                              hover:border-[#497F70]
                              hover:bg-[#497F70]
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

            <div className="flex flex-col gap-3 border-t border-[#E8EFEC] bg-[#FAFCFB] px-5 py-3.5 text-[10px] text-gray-400 md:flex-row md:items-center md:justify-between md:px-6">

              <div className="flex flex-wrap items-center gap-2">

                <div className="flex items-center gap-2">

                  <Activity
                    size={12}
                    className="text-[#497F70]"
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

                <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE9E3] bg-white px-2.5 py-1.5">

                  <WalletCards
                    size={11}
                    className="text-[#497F70]"
                  />

                  <span>
                    Total Nilai:
                  </span>

                  <strong className="font-black text-[#173B31]">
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
            bg-[#10251F]/75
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

          <div className="flex max-h-[94vh] w-full max-w-[1500px] flex-col overflow-hidden rounded-[28px] border border-white/20 bg-white shadow-[0_30px_100px_rgba(0,0,0,0.30)]">

            {/* MODAL HEADER */}

            <div className="relative overflow-hidden border-b border-[#E3ECE8] bg-[#173B31] px-5 py-5 text-white md:px-7 md:py-6">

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
                          selectedHistory
                            .lastReceivedPrice ||
                            selectedHistory
                              .barang
                              .purchasePrice ||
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

            <div className="grid grid-cols-2 gap-3 border-b border-[#E6EEEA] bg-[#F8FAF9] p-4 md:grid-cols-4 md:p-5">

              <div className="rounded-2xl border border-[#DDE9E4] bg-white p-4 shadow-sm">

                <div className="flex items-center gap-2 text-gray-400">

                  <History
                    size={14}
                    className="text-[#497F70]"
                  />

                  <span className="text-[9px] font-black uppercase tracking-wider">
                    Total Movement
                  </span>

                </div>

                <p className="mt-2 text-xl font-black text-[#18352D]">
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

                <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-[#DDE9E4] bg-[#FAFCFB]">

                  <div className="text-center">

                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF3EF]">

                      <RefreshCw
                        size={25}
                        className="animate-spin text-[#497F70]"
                      />

                    </div>

                    <p className="text-sm font-bold text-[#35564C]">
                      Memuat history stock
                    </p>

                    <p className="mt-1 max-w-md text-xs leading-5 text-gray-400">
                      Mengambil hanya barang masuk semua sumber,
                      barang keluar semua sumber, dan stock opname
                      yang sudah APPROVED agar data history konsisten.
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
                      className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#173B31] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#245447]"
                    >

                      <RefreshCw size={13} />

                      Coba Lagi

                    </button>

                  </div>

                </div>

              ) : historyData.length === 0 ? (

                <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-dashed border-[#DDE9E4] bg-[#FAFCFB]">

                  <div className="max-w-md text-center">

                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F1F5F3] text-gray-300">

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

                <div className="overflow-hidden rounded-2xl border border-[#DDE9E4]">

                  <div className="overflow-x-auto">

                    <table className="min-w-[1650px] w-full text-sm">

                      <thead className="bg-[#F6F9F7]">

                        <tr className="border-b border-[#E3ECE8]">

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
                                className={`px-4 py-3 text-left text-[9px] font-black uppercase tracking-wider text-[#587168] ${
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
                                  border-[#EDF2EF]
                                  last:border-b-0
                                  transition
                                  hover:bg-[#FAFCFB]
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

                                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F1F5F3] text-gray-400">

                                      <CalendarDays
                                        size={13}
                                      />

                                    </div>

                                    <div>

                                      <div className="font-bold text-[#35564C]">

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

                                  <span className="inline-flex rounded-lg border border-[#DDE9E4] bg-[#F7FAF8] px-2.5 py-1.5 text-[9px] font-black uppercase tracking-wide text-[#587168]">

                                    {
                                      source
                                    }

                                  </span>

                                </td>

                                <td className="px-4 py-4">

                                  <span className="rounded-lg bg-[#F5F8F6] px-2.5 py-1.5 font-mono text-[10px] font-bold text-[#35564C]">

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

                                    <span className="font-black text-[#497F70]">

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

                                    <div className="inline-flex max-w-[130px] items-center justify-center rounded-lg bg-[#F4F8F6] px-2.5 py-1.5">

                                      <span className="truncate text-[9px] font-bold text-[#497F70]">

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

                                      <div className="mt-2 inline-flex items-center gap-2 rounded-lg bg-[#F7FAF8] px-2.5 py-1.5 text-[9px] font-semibold text-gray-400">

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

                                        <span className="font-bold text-[#497F70]">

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

            <div className="flex flex-col gap-3 border-t border-[#E4ECE8] bg-[#F8FAF9] px-5 py-4 md:flex-row md:items-center md:justify-between md:px-6">

              <div className="flex flex-wrap items-center gap-2 text-[10px] font-medium text-gray-400">

                <ShieldCheck
                  size={13}
                  className="text-[#497F70]"
                />

                <span>
                  History movement bersifat
                  read-only.
                </span>

                <span className="hidden h-3 w-px bg-gray-300 md:block" />

                <span>
                  Hanya barang masuk semua sumber, barang keluar semua sumber,
                  dan stock opname APPROVED yang ditampilkan.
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
                  bg-[#173B31]
                  px-5
                  py-2.5
                  text-xs
                  font-bold
                  text-white
                  shadow-sm
                  transition
                  hover:bg-[#245447]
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