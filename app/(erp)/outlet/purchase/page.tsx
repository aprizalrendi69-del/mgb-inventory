"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import PurchaseOutletPaymentModal from "@/components/outlet/PurchaseOutletPaymentModal";
import {
  Plus,
  Search,
  RefreshCw,
  ShoppingCart,
  Eye,
  Pencil,
  ChevronDown,
  CreditCard,
  Store,
  Truck,
  Package,
  CheckCircle2,
  Clock3,
  CircleDollarSign,
  FileText,
  Sparkles,
  ArrowUpRight,
  CalendarDays,
  Database,
  RotateCcw,
  WalletCards,
  Filter,
} from "lucide-react";

type Outlet = {
  id: number;
  code: string;
  name: string;
};

type Supplier = {
  id: number;
  code: string;
  name: string;
};

type Barang = {
  id: number;
  code: string;
  name: string;
  unit: string;
};

type PurchaseItem = {
  id: number;
  barangId: number;
  qty: number;
  receivedQty?: number;
  price: number;
  subtotal: number;
  barang: Barang;
};

type OutletPurchase = {
  id: number;
  number: string;
  outletId: number;
  supplierId: number;
  total: number;
  status: "DRAFT" | "APPROVED" | "RECEIVED";
  paymentMethod?: string | null;
  paymentStatus?: string | null;
  paidAmount?: number | null;
  outstanding?: number | null;
  payable?: {
    amount?: number | null;
    paidAmount?: number | null;
    outstanding?: number | null;
    status?: string | null;
  } | null;
  purchaseDate?: string;
  createdAt?: string;
  remarks: string | null;
  outlet: Outlet;
  supplier: Supplier;
  items: PurchaseItem[];
};

type UserInfo = {
  id: number;
  fullname?: string;
  role: string;
  outletId?: number | null;
};

/* =========================================================
   DATE HELPERS
   ========================================================= */

function getCurrentMonthValue() {
  const now = new Date();

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");

  return `${year}-${month}`;
}

function getMonthStart(monthValue: string) {
  if (!monthValue) {
    return "";
  }

  const [year, month] = monthValue.split("-").map(Number);

  if (!year || !month) {
    return "";
  }

  return `${year}-${String(month).padStart(2, "0")}-01`;
}

function getMonthEnd(monthValue: string) {
  if (!monthValue) {
    return "";
  }

  const [year, month] = monthValue.split("-").map(Number);

  if (!year || !month) {
    return "";
  }

  const lastDay = new Date(year, month, 0).getDate();

  return `${year}-${String(month).padStart(2, "0")}-${String(
    lastDay
  ).padStart(2, "0")}`;
}

function getMonthLabel(monthValue: string) {
  if (!monthValue) {
    return "";
  }

  const [year, month] = monthValue.split("-").map(Number);

  if (!year || !month) {
    return "";
  }

  return new Date(year, month - 1, 1).toLocaleDateString(
    "id-ID",
    {
      month: "long",
      year: "numeric",
    }
  );
}

function buildMonthOptions() {
  const now = new Date();
  const currentYear = now.getFullYear();

  return Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;

    return {
      value: `${currentYear}-${String(month).padStart(
        2,
        "0"
      )}`,
      label: new Date(
        currentYear,
        month - 1,
        1
      ).toLocaleDateString("id-ID", {
        month: "long",
        year: "numeric",
      }),
    };
  });
}

export default function OutletPurchasePage() {
  const router = useRouter();

  // =====================================================
  // DATA
  // =====================================================

  const [data, setData] = useState<OutletPurchase[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  // =====================================================
  // FILTER
  // =====================================================

  const currentMonth = getCurrentMonthValue();

  const [selectedOutlet, setSelectedOutlet] =
    useState<string>("ALL");

  // Mode periode:
  // MONTH = Bulan & Tahun
  // CUSTOM = tanggal manual
  const [periodMode, setPeriodMode] =
    useState<"MONTH" | "CUSTOM">("MONTH");

  const [selectedMonth, setSelectedMonth] =
    useState<string>(currentMonth);

  // Tanggal transaksi: FROM - TO
  const [tanggalDari, setTanggalDari] = useState(
    getMonthStart(currentMonth)
  );

  const [tanggalSampai, setTanggalSampai] = useState(
    getMonthEnd(currentMonth)
  );

  // Status
  const [selectedStatus, setSelectedStatus] =
    useState<string>("ALL");

  // =====================================================
  // USER
  // =====================================================

  const [user, setUser] = useState<UserInfo | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [paymentPurchase, setPaymentPurchase] = useState<OutletPurchase | null>(null);

  // =====================================================
  // MONTH OPTIONS
  // =====================================================

  const monthOptions = useMemo(() => {
    return buildMonthOptions();
  }, []);

  // =====================================================
  // LOAD USER
  // =====================================================

  async function loadUser() {
    try {
      setLoadingUser(true);

      const res = await fetch("/api/me", {
        cache: "no-store",
      });

      const json = await res.json();

      if (!res.ok) {
        setUser(null);
        return;
      }

      const currentUser =
        json?.user ?? json?.data ?? json;

      if (currentUser?.id) {
        setUser(currentUser);
      } else {
        setUser(null);
      }
    } catch (error) {
      console.error(
        "LOAD CURRENT USER ERROR:",
        error
      );
      setUser(null);
    } finally {
      setLoadingUser(false);
    }
  }

  // =====================================================
  // LOAD PURCHASE
  // =====================================================

  async function loadPurchase() {
    try {
      setLoading(true);

      const res = await fetch(
        "/api/outlet/purchase",
        {
          cache: "no-store",
        }
      );

      const json = await res.json();

      if (!res.ok || !json.success) {
        throw new Error(
          json.message ||
            "Gagal mengambil Purchase Outlet"
        );
      }

      setData(
        Array.isArray(json.data)
          ? json.data
          : []
      );
    } catch (error) {
      console.error(
        "LOAD OUTLET PURCHASE ERROR:",
        error
      );
      setData([]);
    } finally {
      setLoading(false);
    }
  }

  // =====================================================
  // INITIAL LOAD
  // =====================================================

  useEffect(() => {
    loadUser();
    loadPurchase();
  }, []);

  // =====================================================
  // ROLE
  // =====================================================

  const role = String(
    user?.role || ""
  ).toUpperCase();

  /**
   * ADMIN = ADMIN PUSAT
   *
   * Hanya role ini yang boleh
   * melihat tombol Payment dan filter Outlet.
   */
  const isAdminPusat = role === "ADMIN";
  const isFinance = role === "FINANCE";
  const canPayPurchase = isAdminPusat || isFinance;

  // =====================================================
  // DAFTAR OUTLET
  // =====================================================

  const outletOptions = useMemo(() => {
    const map = new Map<number, Outlet>();

    data.forEach((item) => {
      if (!item.outlet) {
        return;
      }

      if (!map.has(item.outlet.id)) {
        map.set(item.outlet.id, item.outlet);
      }
    });

    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [data]);

  // =====================================================
  // CHANGE MONTH
  // =====================================================

  function handleMonthChange(
    value: string
  ) {
    if (value === "CUSTOM") {
      setPeriodMode("CUSTOM");
      setSelectedMonth("");
      setTanggalDari("");
      setTanggalSampai("");
      return;
    }

    setPeriodMode("MONTH");
    setSelectedMonth(value);
    setTanggalDari(
      getMonthStart(value)
    );
    setTanggalSampai(
      getMonthEnd(value)
    );
  }

  // =====================================================
  // CHANGE CUSTOM DATE
  // =====================================================

  function handleTanggalDariChange(
    value: string
  ) {
    setPeriodMode("CUSTOM");
    setSelectedMonth("");

    setTanggalDari(value);

    if (
      tanggalSampai &&
      value &&
      tanggalSampai < value
    ) {
      setTanggalSampai(value);
    }
  }

  function handleTanggalSampaiChange(
    value: string
  ) {
    setPeriodMode("CUSTOM");
    setSelectedMonth("");

    setTanggalSampai(value);

    if (
      tanggalDari &&
      value &&
      value < tanggalDari
    ) {
      setTanggalDari(value);
    }
  }

  // =====================================================
  // FILTER DATA
  // =====================================================

  const filteredData = useMemo(() => {
    const keyword = search
      .toLowerCase()
      .trim();

    return data.filter((item) => {
      // ---------------------------------------------------
      // SEARCH
      // ---------------------------------------------------

      const matchesSearch =
        !keyword ||
        item.number
          ?.toLowerCase()
          .includes(keyword) ||
        item.outlet?.code
          ?.toLowerCase()
          .includes(keyword) ||
        item.outlet?.name
          ?.toLowerCase()
          .includes(keyword) ||
        item.supplier?.code
          ?.toLowerCase()
          .includes(keyword) ||
        item.supplier?.name
          ?.toLowerCase()
          .includes(keyword) ||
        item.status
          ?.toLowerCase()
          .includes(keyword) ||
        item.paymentMethod
          ?.toLowerCase()
          .includes(keyword);

      if (!matchesSearch) {
        return false;
      }

      // ---------------------------------------------------
      // FILTER OUTLET
      // ---------------------------------------------------

      if (
        isAdminPusat &&
        selectedOutlet !== "ALL"
      ) {
        if (
          String(item.outletId) !==
          selectedOutlet
        ) {
          return false;
        }
      }

      // ---------------------------------------------------
      // FILTER STATUS
      // ---------------------------------------------------

      if (selectedStatus !== "ALL") {
        if (
          item.status !== selectedStatus
        ) {
          return false;
        }
      }

      // ---------------------------------------------------
      // FILTER TANGGAL
      //
      // Selalu menggunakan purchaseDate.
      // ---------------------------------------------------

      const dateValue =
        item.purchaseDate;

      if (
        tanggalDari ||
        tanggalSampai
      ) {
        if (!dateValue) {
          return false;
        }

        const itemDate =
          new Date(dateValue);

        if (
          Number.isNaN(
            itemDate.getTime()
          )
        ) {
          return false;
        }

        const year =
          itemDate.getFullYear();

        const month = String(
          itemDate.getMonth() + 1
        ).padStart(2, "0");

        const day = String(
          itemDate.getDate()
        ).padStart(2, "0");

        const itemDateOnly =
          `${year}-${month}-${day}`;

        if (
          tanggalDari &&
          itemDateOnly < tanggalDari
        ) {
          return false;
        }

        if (
          tanggalSampai &&
          itemDateOnly > tanggalSampai
        ) {
          return false;
        }
      }

      return true;
    });
  }, [
    data,
    search,
    selectedOutlet,
    selectedStatus,
    tanggalDari,
    tanggalSampai,
    isAdminPusat,
  ]);

  // =====================================================
  // SUMMARY
  // =====================================================

  const totalPurchase =
    filteredData.length;

  const totalDraft =
    filteredData.filter(
      (item) =>
        item.status === "DRAFT"
    ).length;

  const totalApproved =
    filteredData.filter(
      (item) =>
        item.status === "APPROVED"
    ).length;

  const totalReceived =
    filteredData.filter(
      (item) =>
        item.status === "RECEIVED"
    ).length;

  const totalValue =
    filteredData.reduce(
      (sum, item) =>
        sum + Number(item.total || 0),
      0
    );

  const totalItems =
    filteredData.reduce(
      (sum, item) =>
        sum +
        (item.items?.length || 0),
      0
    );

  // =====================================================
  // FORMAT RUPIAH
  // =====================================================

  function formatRupiah(value: number) {
    return Number(
      value || 0
    ).toLocaleString("id-ID");
  }

  // =====================================================
  // FORMAT DATE
  // =====================================================

  function formatDate(
    value?: string
  ) {
    if (!value) {
      return "-";
    }

    const date = new Date(value);

    if (
      Number.isNaN(
        date.getTime()
      )
    ) {
      return "-";
    }

    return date.toLocaleDateString(
      "id-ID",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }
    );
  }

  // =====================================================
  // PAYMENT METHOD DISPLAY
  // =====================================================

  function normalizePaymentMethod(
    value?: string | null
  ) {
    if (!value) {
      return "-";
    }

    const normalized = String(value)
      .trim()
      .toUpperCase();

    const labels: Record<
      string,
      string
    > = {
      CASH: "Cash",
      TRANSFER: "Transfer",
      COD: "COD",
      CBD: "CBD",
      TEMPO: "Tempo",
      CREDIT: "Credit",
      DEBIT: "Debit",
      QRIS: "QRIS",
    };

    return (
      labels[normalized] ||
      normalized
    );
  }

  function renderPaymentMethod(
    value?: string | null
  ) {
    if (!value) {
      return (
        <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <WalletCards
            size={14}
            className="text-slate-400"
          />

          <span className="text-[10px] font-bold text-slate-400">
            -
          </span>
        </div>
      );
    }

    const normalized = String(value)
      .trim()
      .toUpperCase();

    let iconClass =
      "bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)] border-[var(--erp-tone-e2dfe5)]";

    if (
      normalized === "TRANSFER"
    ) {
      iconClass =
        "bg-blue-50 text-blue-600 border-blue-100";
    }

    if (normalized === "CASH") {
      iconClass =
        "bg-emerald-50 text-emerald-600 border-emerald-100";
    }

    if (
      normalized === "TEMPO" ||
      normalized === "COD" ||
      normalized === "CBD"
    ) {
      iconClass =
        "bg-amber-50 text-amber-600 border-amber-100";
    }

    if (
      normalized === "CREDIT" ||
      normalized === "DEBIT"
    ) {
      iconClass =
        "bg-violet-50 text-violet-600 border-violet-100";
    }

    if (normalized === "QRIS") {
      iconClass =
        "bg-indigo-50 text-indigo-600 border-indigo-100";
    }

    return (
      <div
        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 ${iconClass}`}
      >
        <CreditCard size={14} />

        <span className="text-[10px] font-extrabold uppercase tracking-wide">
          {normalizePaymentMethod(
            value
          )}
        </span>
      </div>
    );
  }

  // =====================================================
  // STATUS
  // =====================================================

  function renderStatus(
    status: OutletPurchase["status"]
  ) {
    if (status === "APPROVED") {
      return (
        <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wide text-blue-700 shadow-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shadow-[0_0_0_3px_rgba(59,130,246,0.10)]" />
          Approved
        </span>
      );
    }

    if (status === "RECEIVED") {
      return (
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wide text-emerald-700 shadow-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.10)]" />
          Received
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-700 shadow-sm">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shadow-[0_0_0_3px_rgba(245,158,11,0.10)]" />
        Draft
      </span>
    );
  }

  // =====================================================
  // RESET FILTER
  // =====================================================

  function resetFilter() {
    const month =
      getCurrentMonthValue();

    setSearch("");
    setSelectedOutlet("ALL");
    setSelectedStatus("ALL");

    setPeriodMode("MONTH");
    setSelectedMonth(month);
    setTanggalDari(
      getMonthStart(month)
    );
    setTanggalSampai(
      getMonthEnd(month)
    );
  }

  // =====================================================
  // CHECK ACTIVE FILTER
  // =====================================================

  const hasActiveFilter =
    Boolean(search) ||
    selectedOutlet !== "ALL" ||
    selectedStatus !== "ALL" ||
    periodMode === "CUSTOM" ||
    selectedMonth !== currentMonth;

  // =====================================================
  // DELIVERY REQUEST
  // =====================================================

  function handleNewDeliveryRequest() {
    router.push(
      "/outlet/delivery-request/new"
    );
  }

  // =====================================================
  // NEW PURCHASE
  // =====================================================

  function handleNewPurchase() {
    router.push(
      "/outlet/purchase/new"
    );
  }

  // =====================================================
  // PAYMENT
  // =====================================================

  function handlePayment(
    purchaseId: number
  ) {
    if (!canPayPurchase) return;
    const selected = data.find((item) => item.id === purchaseId);
    if (selected) setPaymentPurchase(selected);
  }

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <div className="min-h-full bg-[var(--erp-panel-tone-f5f4f6)] p-4 md:p-6 lg:p-8">

      {/* =================================================
          HERO HEADER
      ================================================= */}

      <div className="relative mb-6 overflow-hidden rounded-[30px] border border-[var(--erp-tone-e0dce4)] bg-card shadow-[0_16px_50px_rgba(24,53,45,0.08)]">

        <div className="absolute -right-20 -top-28 h-72 w-72 rounded-full bg-[var(--erp-tone-7a4e73)]/10 blur-3xl" />

        <div className="absolute -bottom-28 left-[38%] h-60 w-60 rounded-full bg-emerald-100/50 blur-3xl" />

        <div className="pointer-events-none absolute right-0 top-0 h-full w-[35%] bg-gradient-to-l from-[var(--erp-tone-f9f8fa)]/80 to-transparent" />

        <div className="relative px-5 py-6 md:px-7 md:py-7">

          <div className="flex flex-col gap-7 xl:flex-row xl:items-center xl:justify-between">

            <div className="flex items-center gap-4">

              <div className="relative">

                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--erp-tone-7a4e73)] via-[var(--erp-tone-574565)] to-[var(--erp-tone-493956)] text-white shadow-[0_12px_30px_rgba(73,127,112,0.28)] ring-4 ring-[var(--erp-tone-efedf0)]">
                  <ShoppingCart
                    size={25}
                    strokeWidth={2}
                  />
                </div>

                <div className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-emerald-500 text-white shadow-sm">
                  <Sparkles size={9} />
                </div>

              </div>

              <div>

                <div className="mb-1.5 flex items-center gap-2">

                  <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[var(--erp-legacy-7a4e73)]">
                    Procurement
                  </span>

                  <span className="h-1 w-1 rounded-full bg-[#B6C9C1]" />

                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Outlet Management
                  </span>

                </div>

                <h1 className="text-2xl font-black tracking-tight text-[var(--erp-arb-281d30)] md:text-3xl">
                  Purchase Outlet
                </h1>

                <p className="mt-1.5 max-w-2xl text-sm leading-6 text-gray-500">
                  Kelola Purchase Order outlet,
                  supplier, penerimaan barang,
                  metode pembayaran, dan
                  pembayaran dalam satu
                  dashboard terintegrasi.
                </p>

              </div>

            </div>

            {/* =================================================
                HERO ACTIONS
            ================================================= */}

            <div className="flex flex-wrap items-center gap-2.5">

              <div className="hidden items-center gap-2 rounded-xl border border-[var(--erp-tone-e4e0e7)] bg-[var(--erp-panel-tone-f9f8f9)] px-3.5 py-2.5 shadow-sm sm:flex">

                <Database
                  size={15}
                  className="text-[var(--erp-legacy-7a4e73)]"
                />

                <span className="text-xs font-bold text-[var(--erp-arb-705b6d)]">
                  {data.length} Purchase
                </span>

              </div>

              {/* REFRESH */}

              <button
                type="button"
                onClick={loadPurchase}
                disabled={loading}
                className="group inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-4 text-xs font-extrabold text-[var(--erp-arb-705b6d)] shadow-[0_4px_14px_rgba(24,53,45,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#BFD4CB] hover:bg-[var(--erp-panel-tone-f8f7f9)] hover:text-[var(--erp-legacy-7a4e73)] hover:shadow-[0_8px_20px_rgba(24,53,45,0.08)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw
                  size={15}
                  className={`transition-transform ${
                    loading
                      ? "animate-spin"
                      : "group-hover:rotate-90"
                  }`}
                />

                Refresh
              </button>

              {/* DELIVERY REQUEST - khusus user operasional, bukan FINANCE */}

              {!isFinance && (
              <button
                type="button"
                onClick={
                  handleNewDeliveryRequest
                }
                className="group relative inline-flex h-11 items-center justify-center gap-2 overflow-hidden rounded-xl border border-blue-500/30 bg-gradient-to-r from-[#2563EB] via-[#1D4ED8] to-[#1E40AF] px-4 text-xs font-extrabold text-white shadow-[0_10px_24px_rgba(37,99,235,0.22)] transition-all duration-200 hover:-translate-y-0.5 hover:from-[#1D4ED8] hover:via-[#1E40AF] hover:to-[#1E3A8A] hover:shadow-[0_14px_30px_rgba(37,99,235,0.30)] active:translate-y-0"
              >
                <span className="absolute inset-x-0 top-0 h-px bg-white/40" />

                <span className="absolute -right-6 -top-8 h-20 w-20 rounded-full bg-white/10 blur-xl transition-transform duration-300 group-hover:scale-150" />

                <Truck
                  size={16}
                  strokeWidth={2.4}
                  className="relative transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                />

                <span className="relative">
                  Delivery Request New
                </span>

                <ArrowUpRight
                  size={14}
                  className="relative opacity-80 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                />
              </button>
              )}

              {/* PURCHASE BARU */}

              {!isFinance && (
              <button
                type="button"
                onClick={
                  handleNewPurchase
                }
                className="group relative inline-flex h-11 items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-[var(--erp-tone-7a4e73)] via-[var(--erp-tone-574565)] to-[var(--erp-tone-493956)] px-4 text-xs font-extrabold text-white shadow-[0_10px_24px_rgba(73,127,112,0.24)] transition-all duration-200 hover:-translate-y-0.5 hover:from-[var(--erp-tone-574565)] hover:via-[var(--erp-tone-493956)] hover:to-[var(--erp-tone-3b2e46)] hover:shadow-[0_14px_30px_rgba(73,127,112,0.30)] active:translate-y-0"
              >
                <span className="absolute inset-x-0 top-0 h-px bg-white/30" />

                <Plus
                  size={16}
                  strokeWidth={2.5}
                  className="relative transition-transform duration-200 group-hover:rotate-90"
                />

                <span className="relative">
                  Purchase Baru
                </span>

                <ArrowUpRight
                  size={14}
                  className="relative opacity-70 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                />
              </button>
              )}

            </div>

          </div>

        </div>

      </div>

      {/* =================================================
          KPI
      ================================================= */}

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

        {/* TOTAL */}

        <div className="group relative overflow-hidden rounded-2xl border border-[var(--erp-tone-e2dfe5)] bg-card p-5 shadow-[0_5px_24px_rgba(24,53,45,0.045)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(24,53,45,0.08)]">

          <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-[var(--erp-tone-7a4e73)]/5 transition-transform duration-300 group-hover:scale-125" />

          <div className="relative flex items-start justify-between">

            <div>

              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-gray-400">
                Total Purchase
              </p>

              <p className="mt-2 text-3xl font-black tracking-tight text-[var(--erp-arb-281d30)]">
                {totalPurchase}
              </p>

              <p className="mt-1 text-xs font-medium text-gray-400">
                PO sesuai filter
              </p>

            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
              <FileText size={19} />
            </div>

          </div>

        </div>

        {/* DRAFT */}

        <div className="group relative overflow-hidden rounded-2xl border border-[#F1E3BD] bg-card p-5 shadow-[0_5px_24px_rgba(24,53,45,0.045)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(24,53,45,0.08)]">

          <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-amber-400/5 transition-transform duration-300 group-hover:scale-125" />

          <div className="relative flex items-start justify-between">

            <div>

              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-gray-400">
                Draft
              </p>

              <p className="mt-2 text-3xl font-black tracking-tight text-amber-600">
                {totalDraft}
              </p>

              <p className="mt-1 text-xs font-medium text-gray-400">
                Menunggu approval
              </p>

            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Clock3 size={19} />
            </div>

          </div>

        </div>

        {/* APPROVED */}

        <div className="group relative overflow-hidden rounded-2xl border border-blue-100 bg-card p-5 shadow-[0_5px_24px_rgba(24,53,45,0.045)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(24,53,45,0.08)]">

          <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-blue-500/5 transition-transform duration-300 group-hover:scale-125" />

          <div className="relative flex items-start justify-between">

            <div>

              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-gray-400">
                Approved
              </p>

              <p className="mt-2 text-3xl font-black tracking-tight text-blue-600">
                {totalApproved}
              </p>

              <p className="mt-1 text-xs font-medium text-gray-400">
                Siap diproses
              </p>

            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <CheckCircle2 size={19} />
            </div>

          </div>

        </div>

        {/* RECEIVED */}

        <div className="group relative overflow-hidden rounded-2xl border border-emerald-100 bg-card p-5 shadow-[0_5px_24px_rgba(24,53,45,0.045)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(24,53,45,0.08)]">

          <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-emerald-500/5 transition-transform duration-300 group-hover:scale-125" />

          <div className="relative flex items-start justify-between">

            <div>

              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-gray-400">
                Received
              </p>

              <p className="mt-2 text-3xl font-black tracking-tight text-emerald-600">
                {totalReceived}
              </p>

              <p className="mt-1 text-xs font-medium text-gray-400">
                Barang sudah diterima
              </p>

            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Package size={19} />
            </div>

          </div>

        </div>

      </div>

      {/* =================================================
          VALUE SUMMARY
      ================================================= */}

      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">

        <div className="relative overflow-hidden rounded-2xl border border-[var(--erp-tone-e2dfe5)] bg-card p-5 shadow-[0_5px_24px_rgba(24,53,45,0.045)]">

          <div className="absolute -right-12 -top-12 h-32 w-32 rounded-full bg-[var(--erp-tone-7a4e73)]/5 blur-xl" />

          <div className="relative flex items-center gap-4">

            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
              <CircleDollarSign size={21} />
            </div>

            <div className="min-w-0">

              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-gray-400">
                Total Nilai Purchase
              </p>

              <p className="mt-1 truncate text-2xl font-black tracking-tight text-[var(--erp-arb-281d30)]">
                Rp{" "}
                {formatRupiah(
                  totalValue
                )}
              </p>

              <p className="mt-1 text-xs text-gray-400">
                Nilai seluruh PO yang tampil
              </p>

            </div>

          </div>

        </div>

        <div className="relative overflow-hidden rounded-2xl border border-[var(--erp-tone-e2dfe5)] bg-card p-5 shadow-[0_5px_24px_rgba(24,53,45,0.045)]">

          <div className="absolute -right-12 -top-12 h-32 w-32 rounded-full bg-blue-500/5 blur-xl" />

          <div className="relative flex items-center gap-4">

            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Package size={21} />
            </div>

            <div>

              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-gray-400">
                Total Line Item
              </p>

              <p className="mt-1 text-2xl font-black tracking-tight text-[var(--erp-arb-281d30)]">
                {totalItems}
              </p>

              <p className="mt-1 text-xs text-gray-400">
                Total jenis barang pada PO
              </p>

            </div>

          </div>

        </div>

      </div>

      {/* =================================================
          MAIN TABLE CARD
      ================================================= */}

      <div className="overflow-hidden rounded-[26px] border border-[var(--erp-tone-e2dfe5)] bg-card shadow-[0_10px_35px_rgba(24,53,45,0.055)]">

        {/* =================================================
            TABLE HEADER
        ================================================= */}

        <div className="border-b border-[var(--erp-tone-ebe9ec)] px-5 py-5 md:px-6">

          <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">

            <div>

              <div className="flex items-center gap-3">

                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)] shadow-sm">
                  <ShoppingCart size={17} />
                </div>

                <div>

                  <h2 className="text-base font-black text-[var(--erp-arb-281d30)]">
                    Daftar Purchase Outlet
                  </h2>

                  <p className="mt-0.5 text-xs text-gray-400">
                    Monitoring Purchase Order outlet
                    secara terpusat.
                  </p>

                </div>

              </div>

            </div>

            <div className="flex items-center gap-2">

              <div className="hidden rounded-xl border border-[var(--erp-tone-e5e2e8)] bg-[var(--erp-panel-tone-f9f8f9)] px-3 py-2 text-[11px] font-bold text-gray-500 shadow-sm sm:block">
                {filteredData.length} ditampilkan
              </div>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={
                    resetFilter
                  }
                  className="group inline-flex items-center gap-1.5 rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card px-3 py-2 text-[11px] font-bold text-[var(--erp-legacy-7a4e73)] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#BFD4CB] hover:bg-[var(--erp-panel-tone-f7f6f8)] hover:shadow-md"
                >
                  <RotateCcw
                    size={13}
                    className="transition-transform group-hover:-rotate-45"
                  />
                  Reset
                </button>
              )}

            </div>

          </div>

          {/* =================================================
              FILTER
          ================================================= */}

          <div className="rounded-2xl border border-[var(--erp-tone-e6e3e9)] bg-[var(--erp-panel-tone-f9f8fa)] p-3.5 shadow-inner">

            <div
              className={`grid gap-3 ${
                isAdminPusat
                  ? "grid-cols-1 md:grid-cols-2 xl:grid-cols-6"
                  : "grid-cols-1 md:grid-cols-2 xl:grid-cols-5"
              }`}
            >

              {/* SEARCH */}

              <div
                className={
                  isAdminPusat
                    ? "xl:col-span-1"
                    : "md:col-span-2 xl:col-span-1"
                }
              >

                <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--erp-arb-836f80)]">
                  <Search size={11} />
                  Pencarian
                </label>

                <div className="relative">

                  <Search
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                  />

                  <input
                    type="text"
                    value={search}
                    onChange={(e) =>
                      setSearch(
                        e.target.value
                      )
                    }
                    placeholder="Cari nomor PO, supplier..."
                    className="w-full rounded-xl border border-[var(--erp-tone-dfdce2)] bg-card py-2.5 pl-10 pr-4 text-xs font-medium text-[var(--erp-arb-473b50)] outline-none transition-all placeholder:text-gray-400 focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                  />

                </div>

              </div>

              {/* OUTLET */}

              {isAdminPusat && (
                <div>

                  <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--erp-arb-836f80)]">
                    <Store size={11} />
                    Outlet
                  </label>

                  <div className="relative">

                    <select
                      value={
                        selectedOutlet
                      }
                      onChange={(e) =>
                        setSelectedOutlet(
                          e.target.value
                        )
                      }
                      className="w-full appearance-none rounded-xl border border-[var(--erp-tone-dfdce2)] bg-card px-3.5 py-2.5 pr-10 text-xs font-semibold text-gray-700 outline-none transition-all hover:border-[#BFD4CB] focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                    >

                      <option value="ALL">
                        Semua Outlet
                      </option>

                      {outletOptions.map(
                        (outlet) => (
                          <option
                            key={
                              outlet.id
                            }
                            value={String(
                              outlet.id
                            )}
                          >
                            {outlet.code} -{" "}
                            {outlet.name}
                          </option>
                        )
                      )}

                    </select>

                    <ChevronDown
                      size={15}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />

                  </div>

                </div>
              )}

              {/* BULAN & TAHUN */}

              <div>

                <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--erp-arb-836f80)]">
                  <CalendarDays size={11} />
                  Bulan & Tahun
                </label>

                <div className="relative">

                  <CalendarDays
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--erp-legacy-7a4e73)]"
                  />

                  <select
                    value={
                      periodMode ===
                      "CUSTOM"
                        ? "CUSTOM"
                        : selectedMonth
                    }
                    onChange={(e) =>
                      handleMonthChange(
                        e.target.value
                      )
                    }
                    className="w-full appearance-none rounded-xl border border-[var(--erp-tone-dfdce2)] bg-card py-2.5 pl-9 pr-10 text-xs font-semibold text-gray-700 outline-none transition-all hover:border-[#BFD4CB] focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                  >

                    {monthOptions.map(
                      (month) => (
                        <option
                          key={
                            month.value
                          }
                          value={
                            month.value
                          }
                        >
                          {month.label}
                        </option>
                      )
                    )}

                    <option value="CUSTOM">
                      Periode Custom
                    </option>

                  </select>

                  <ChevronDown
                    size={15}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                  />

                </div>

                {periodMode ===
                  "MONTH" &&
                  selectedMonth && (
                    <p className="mt-1.5 text-[9px] font-semibold text-[var(--erp-legacy-7a4e73)]">
                      {getMonthStart(
                        selectedMonth
                      )}{" "}
                      →{" "}
                      {getMonthEnd(
                        selectedMonth
                      )}
                    </p>
                  )}

              </div>

              {/* TANGGAL DARI */}

              <div>

                <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--erp-arb-836f80)]">
                  <CalendarDays size={11} />
                  Tanggal Dari
                </label>

                <div className="relative">

                  <CalendarDays
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                  />

                  <input
                    type="date"
                    value={
                      tanggalDari
                    }
                    max={
                      tanggalSampai ||
                      undefined
                    }
                    disabled={
                      periodMode ===
                      "MONTH"
                    }
                    onChange={(e) =>
                      handleTanggalDariChange(
                        e.target.value
                      )
                    }
                    className={`w-full rounded-xl border border-[var(--erp-tone-dfdce2)] py-2.5 pl-9 pr-3 text-xs font-medium outline-none transition-all focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10 ${
                      periodMode ===
                      "MONTH"
                        ? "cursor-not-allowed bg-[var(--erp-panel-tone-f3f2f4)] text-gray-400"
                        : "bg-card text-gray-700"
                    }`}
                  />

                </div>

                {periodMode ===
                  "MONTH" && (
                  <p className="mt-1.5 text-[9px] font-medium text-gray-400">
                    Otomatis dari bulan
                  </p>
                )}

              </div>

              {/* TANGGAL SAMPAI */}

              <div>

                <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--erp-arb-836f80)]">
                  <CalendarDays size={11} />
                  Tanggal Sampai
                </label>

                <div className="relative">

                  <CalendarDays
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                  />

                  <input
                    type="date"
                    value={
                      tanggalSampai
                    }
                    min={
                      tanggalDari ||
                      undefined
                    }
                    disabled={
                      periodMode ===
                      "MONTH"
                    }
                    onChange={(e) =>
                      handleTanggalSampaiChange(
                        e.target.value
                      )
                    }
                    className={`w-full rounded-xl border border-[var(--erp-tone-dfdce2)] py-2.5 pl-9 pr-3 text-xs font-medium outline-none transition-all focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10 ${
                      periodMode ===
                      "MONTH"
                        ? "cursor-not-allowed bg-[var(--erp-panel-tone-f3f2f4)] text-gray-400"
                        : "bg-card text-gray-700"
                    }`}
                  />

                </div>

                {periodMode ===
                  "MONTH" && (
                  <p className="mt-1.5 text-[9px] font-medium text-gray-400">
                    Otomatis akhir bulan
                  </p>
                )}

              </div>

              {/* STATUS */}

              <div>

                <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--erp-arb-836f80)]">
                  <Filter size={11} />
                  Status
                </label>

                <div className="relative">

                  <select
                    value={
                      selectedStatus
                    }
                    onChange={(e) =>
                      setSelectedStatus(
                        e.target.value
                      )
                    }
                    className="w-full appearance-none rounded-xl border border-[var(--erp-tone-dfdce2)] bg-card px-3.5 py-2.5 pr-10 text-xs font-semibold text-gray-700 outline-none transition-all hover:border-[#BFD4CB] focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                  >

                    <option value="ALL">
                      Semua Status
                    </option>

                    <option value="DRAFT">
                      Draft
                    </option>

                    <option value="APPROVED">
                      Approved
                    </option>

                    <option value="RECEIVED">
                      Received
                    </option>

                  </select>

                  <ChevronDown
                    size={15}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                  />

                </div>

              </div>

            </div>

          </div>

          {/* =================================================
              ACTIVE FILTER INFO
          ================================================= */}

          <div className="mt-4 flex flex-col gap-3 text-xs lg:flex-row lg:items-center lg:justify-between">

            <div className="flex flex-wrap items-center gap-2 text-gray-400">

              <span>
                Menampilkan
              </span>

              <span className="rounded-lg bg-[var(--erp-panel-tone-efedf0)] px-2 py-1 font-extrabold text-[var(--erp-legacy-7a4e73)]">
                {filteredData.length}
              </span>

              <span>
                dari
              </span>

              <span className="font-extrabold text-[var(--erp-arb-473b50)]">
                {data.length}
              </span>

              <span>
                Purchase Outlet
              </span>

            </div>

            <div className="flex flex-wrap items-center gap-2">

              {isAdminPusat && (
                <div className="flex items-center gap-2 rounded-lg bg-[var(--erp-panel-tone-f9f8f9)] px-2.5 py-1.5 text-[10px] font-semibold text-gray-400">

                  <Store
                    size={12}
                    className="text-[var(--erp-legacy-7a4e73)]"
                  />

                  <span>
                    {selectedOutlet ===
                    "ALL"
                      ? "Semua outlet"
                      : "Filter outlet aktif"}
                  </span>

                </div>
              )}

              {periodMode ===
                "MONTH" &&
                selectedMonth && (
                  <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold text-emerald-700">

                    <CalendarDays size={12} />

                    {getMonthLabel(
                      selectedMonth
                    )}

                  </div>
                )}

              {periodMode ===
                "CUSTOM" && (
                <div className="flex items-center gap-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[10px] font-bold text-amber-700">

                  <CalendarDays size={12} />

                  Custom:{" "}
                  {tanggalDari ||
                    "Awal"}
                  {" → "}
                  {tanggalSampai ||
                    "Akhir"}

                </div>
              )}

              {selectedStatus !==
                "ALL" && (
                <div className="flex items-center gap-2 rounded-lg bg-blue-50 px-2.5 py-1.5 text-[10px] font-bold text-blue-700">

                  <Filter size={12} />

                  Status:{" "}
                  {selectedStatus ===
                  "DRAFT"
                    ? "Draft"
                    : selectedStatus ===
                      "APPROVED"
                    ? "Approved"
                    : "Received"}

                </div>
              )}

            </div>

          </div>

        </div>

        {/* =================================================
            TABLE
        ================================================= */}

        <div className="overflow-x-auto">

          <table className="min-w-[1480px] w-full text-sm">

            <thead>

              <tr className="border-b border-[var(--erp-tone-e9e7ea)] bg-[var(--erp-panel-tone-f8f7f9)]">

                <th className="w-16 px-5 py-4 text-left text-[10px] font-extrabold uppercase tracking-[0.12em] text-gray-400">
                  No
                </th>

                <th className="px-5 py-4 text-left text-[10px] font-extrabold uppercase tracking-[0.12em] text-gray-400">
                  Purchase Order
                </th>

                <th className="px-5 py-4 text-left text-[10px] font-extrabold uppercase tracking-[0.12em] text-gray-400">
                  Outlet
                </th>

                <th className="px-5 py-4 text-left text-[10px] font-extrabold uppercase tracking-[0.12em] text-gray-400">
                  Supplier
                </th>

                <th className="px-5 py-4 text-center text-[10px] font-extrabold uppercase tracking-[0.12em] text-gray-400">
                  Item
                </th>

                <th className="px-5 py-4 text-right text-[10px] font-extrabold uppercase tracking-[0.12em] text-gray-400">
                  Total
                </th>

                <th className="px-5 py-4 text-center text-[10px] font-extrabold uppercase tracking-[0.12em] text-gray-400">
                  Metode Pembayaran
                </th>

                <th className="px-5 py-4 text-center text-[10px] font-extrabold uppercase tracking-[0.12em] text-gray-400">
                  Status
                </th>

                <th className="px-5 py-4 text-center text-[10px] font-extrabold uppercase tracking-[0.12em] text-gray-400">
                  Tanggal
                </th>

                <th className="px-5 py-4 text-center text-[10px] font-extrabold uppercase tracking-[0.12em] text-gray-400">
                  Aksi
                </th>

              </tr>

            </thead>

            <tbody>

              {/* LOADING */}

              {loading ||
              loadingUser ? (
                <tr>

                  <td
                    colSpan={10}
                    className="px-5 py-20 text-center"
                  >

                    <div className="flex flex-col items-center">

                      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)] shadow-sm">
                        <RefreshCw
                          size={23}
                          className="animate-spin"
                        />
                      </div>

                      <p className="font-bold text-[var(--erp-arb-473b50)]">
                        Memuat Purchase Outlet
                      </p>

                      <p className="mt-1 text-xs text-gray-400">
                        Mengambil transaksi terbaru...
                      </p>

                    </div>

                  </td>

                </tr>
              ) : filteredData.length ===
                0 ? (
                <tr>

                  <td
                    colSpan={10}
                    className="px-5 py-20 text-center"
                  >

                    <div className="flex flex-col items-center">

                      <div className="relative mb-5">

                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)] shadow-sm">
                          <ShoppingCart
                            size={27}
                          />
                        </div>

                        <div className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-gray-100 text-gray-400">
                          <Search size={11} />
                        </div>

                      </div>

                      <p className="font-bold text-[var(--erp-arb-473b50)]">
                        Belum ada Purchase Outlet
                      </p>

                      <p className="mt-1 max-w-sm text-xs leading-5 text-gray-400">
                        Tidak ada Purchase Order
                        yang sesuai dengan
                        filter yang dipilih.
                      </p>

                      {hasActiveFilter && (
                        <button
                          type="button"
                          onClick={
                            resetFilter
                          }
                          className="group mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[var(--erp-tone-7a4e73)] to-[var(--erp-tone-493956)] px-4 py-2.5 text-xs font-bold text-white shadow-[0_8px_18px_rgba(73,127,112,0.18)] transition-all hover:-translate-y-0.5 hover:shadow-[0_12px_22px_rgba(73,127,112,0.24)]"
                        >
                          <RotateCcw
                            size={13}
                            className="transition-transform group-hover:-rotate-45"
                          />
                          Reset Filter
                        </button>
                      )}

                    </div>

                  </td>

                </tr>
              ) : (
                filteredData.map(
                  (item, index) => (
                    <tr
                      key={item.id}
                      className="group border-b border-[var(--erp-tone-f0eef1)] transition-colors duration-150 hover:bg-[#FBFBFB]"
                    >

                      {/* NO */}

                      <td className="px-5 py-4">

                        <span className="text-xs font-bold text-gray-400">
                          {String(
                            index + 1
                          ).padStart(
                            2,
                            "0"
                          )}
                        </span>

                      </td>

                      {/* NOMOR PO */}

                      <td className="px-5 py-4">

                        <button
                          type="button"
                          onClick={() =>
                            router.push(
                              `/outlet/purchase/${item.id}`
                            )
                          }
                          className="group/po flex items-center gap-3 text-left"
                        >

                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)] transition-all duration-200 group-hover/po:bg-[var(--erp-panel-tone-e4e0e7)] group-hover/po:shadow-sm">
                            <FileText size={16} />
                          </div>

                          <div className="min-w-0">

                            <div className="font-extrabold text-[var(--erp-arb-281d30)] transition-colors group-hover/po:text-[var(--erp-legacy-7a4e73)]">
                              {item.number}
                            </div>

                            <div className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-gray-400">
                              Purchase Outlet
                            </div>

                          </div>

                        </button>

                      </td>

                      {/* OUTLET */}

                      <td className="px-5 py-4">

                        <div className="flex items-center gap-3">

                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                            <Store size={16} />
                          </div>

                          <div className="min-w-0">

                            <div className="max-w-[190px] truncate font-bold text-gray-700">
                              {item.outlet?.name ||
                                "-"}
                            </div>

                            <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                              {item.outlet?.code ||
                                "-"}
                            </div>

                          </div>

                        </div>

                      </td>

                      {/* SUPPLIER */}

                      <td className="px-5 py-4">

                        <div className="flex items-center gap-3">

                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f4f3f5)] text-[var(--erp-legacy-7a4e73)]">
                            <Truck size={16} />
                          </div>

                          <div className="min-w-0">

                            <div className="max-w-[190px] truncate font-bold text-gray-700">
                              {item.supplier?.name ||
                                "-"}
                            </div>

                            <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                              {item.supplier?.code ||
                                "-"}
                            </div>

                          </div>

                        </div>

                      </td>

                      {/* ITEM */}

                      <td className="px-5 py-4 text-center">

                        <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-e2dfe5)] bg-[var(--erp-panel-tone-f9f8f9)] px-3 py-2">

                          <Package
                            size={14}
                            className="text-[var(--erp-legacy-7a4e73)]"
                          />

                          <span className="text-xs font-extrabold text-[var(--erp-arb-473b50)]">
                            {item.items
                              ?.length ||
                              0}
                          </span>

                          <span className="text-[10px] font-medium text-gray-400">
                            item
                          </span>

                        </div>

                      </td>

                      {/* TOTAL */}

                      <td className="px-5 py-4 text-right">

                        <div className="font-black tracking-tight text-[var(--erp-arb-281d30)]">
                          Rp{" "}
                          {formatRupiah(
                            item.total
                          )}
                        </div>

                        <div className="mt-0.5 text-[9px] font-semibold uppercase tracking-wide text-gray-400">
                          Total Purchase
                        </div>

                      </td>

                      {/* METODE PEMBAYARAN */}

                      <td className="px-5 py-4 text-center">
                        {renderPaymentMethod(
                          item.paymentMethod
                        )}
                      </td>

                      {/* STATUS */}

                      <td className="px-5 py-4 text-center">
                        {renderStatus(
                          item.status
                        )}
                      </td>

                      {/* TANGGAL */}

                      <td className="px-5 py-4 text-center">

                        <div className="inline-flex items-center gap-2 rounded-lg bg-[var(--erp-panel-tone-f8f7f9)] px-2.5 py-2 text-xs font-semibold text-gray-600">

                          <CalendarDays
                            size={13}
                            className="text-[var(--erp-legacy-7a4e73)]"
                          />

                          {formatDate(
                            item.purchaseDate
                          )}

                        </div>

                      </td>

                      {/* AKSI */}

                      <td className="px-5 py-4">

                        <div className="flex items-center justify-center gap-2">

                          {/* DETAIL */}

                          <button
                            type="button"
                            onClick={() =>
                              router.push(
                                `/outlet/purchase/${item.id}`
                              )
                            }
                            className="group/action inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--erp-tone-e2dfe5)] bg-card px-3 text-[10px] font-extrabold text-[var(--erp-legacy-7a4e73)] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#AFCBC0] hover:bg-[var(--erp-panel-tone-efedf0)] hover:shadow-md"
                            title="Lihat Detail"
                          >

                            <Eye
                              size={14}
                              className="transition-transform group-hover/action:scale-110"
                            />

                            <span>
                              Detail
                            </span>

                          </button>

                          {/* EDIT PURCHASE: DRAFT / APPROVED */}

                          {!isFinance &&
                            (item.status === "DRAFT" ||
                              (role !== "OUTLET_ADMIN" && role !== "ADMIN_OUTLET" &&
                                item.status === "APPROVED")) && (
                            <button
                              type="button"
                              onClick={() =>
                                router.push(
                                  `/outlet/purchase/${item.id}/edit?source=OUTLET`
                                )
                              }
                              className="group/action inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--erp-tone-d3cdd8)] bg-[var(--erp-panel-tone-efedf0)] px-3 text-[10px] font-extrabold text-[var(--erp-arb-443352)] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#91B9A8] hover:bg-[var(--erp-panel-tone-e4e1e7)] hover:shadow-md dark:border-[var(--erp-tone-483854)] dark:bg-[var(--erp-tone-281d30)] dark:text-[var(--erp-arb-dbd6df)] dark:hover:bg-[var(--erp-tone-362841)]"
                              title={
                                item.status === "APPROVED"
                                  ? "Edit qty dan harga Purchase Approved"
                                  : "Edit Purchase Draft"
                              }
                            >
                              <Pencil size={14} className="transition-transform group-hover/action:scale-110" />
                              <span>Edit</span>
                            </button>
                          )}

                          {/* PAYMENT */}

                          {(() => {
                            const payable = item.payable ?? null;
                            const payableStatus = String(
                              payable?.status ?? item.paymentStatus ?? ""
                            ).trim().toUpperCase();
                            const outstanding = Number(
                              payable?.outstanding ??
                              item.outstanding ??
                              (
                                Number(payable?.amount ?? item.total ?? 0) -
                                Number(payable?.paidAmount ?? item.paidAmount ?? 0)
                              )
                            );
                            const isPaid =
                              ["PAID", "LUNAS", "SETTLED", "COMPLETED"].includes(payableStatus) ||
                              outstanding <= 0.01;

                            return canPayPurchase &&
                              item.status === "RECEIVED" &&
                              String(item.paymentMethod || "").trim().toUpperCase() === "TEMPO" &&
                              !!payable &&
                              !isPaid &&
                              outstanding > 0.01;
                          })() && (
                              <button
                                type="button"
                                onClick={() =>
                                  handlePayment(
                                    item.id
                                  )
                                }
                                className="group/action relative inline-flex h-9 items-center gap-1.5 overflow-hidden rounded-lg bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-3 text-[10px] font-extrabold text-white shadow-[0_6px_16px_rgba(37,99,235,0.18)] transition-all hover:-translate-y-0.5 hover:from-[#1D4ED8] hover:to-[#1E40AF] hover:shadow-[0_9px_20px_rgba(37,99,235,0.25)]"
                                title="Payment Purchase Outlet"
                              >

                                <span className="absolute inset-x-0 top-0 h-px bg-white/40" />

                                <CreditCard
                                  size={14}
                                  className="relative transition-transform group-hover/action:scale-110"
                                />

                                <span className="relative">
                                  Payment
                                </span>

                              </button>
                            )}

                        </div>

                      </td>

                    </tr>
                  )
                )
              )}

            </tbody>

            {/* =================================================
                FOOTER
            ================================================= */}

            {!loading &&
              !loadingUser &&
              filteredData.length >
                0 && (
                <tfoot>

                  <tr className="border-t border-[var(--erp-tone-e2dfe5)] bg-[var(--erp-panel-tone-f9f8f9)]">

                    <td
                      colSpan={5}
                      className="px-5 py-4 text-right"
                    >

                      <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-gray-400">
                        Ringkasan
                      </div>

                      <div className="mt-0.5 text-xs font-bold text-[var(--erp-arb-473b50)]">
                        {filteredData.length}{" "}
                        Purchase Order
                      </div>

                    </td>

                    <td className="px-5 py-4 text-right">

                      <div className="text-[9px] font-extrabold uppercase tracking-wider text-gray-400">
                        Total Nilai
                      </div>

                      <div className="mt-1 font-black tracking-tight text-[var(--erp-arb-281d30)]">
                        Rp{" "}
                        {formatRupiah(
                          filteredData.reduce(
                            (
                              sum,
                              item
                            ) =>
                              sum +
                              Number(
                                item.total ||
                                  0
                              ),
                            0
                          )
                        )}
                      </div>

                    </td>

                    <td className="px-5 py-4 text-center">

                      <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-e2dfe5)] bg-card px-3 py-2 shadow-sm">

                        <WalletCards
                          size={14}
                          className="text-[var(--erp-legacy-7a4e73)]"
                        />

                        <span className="text-[10px] font-extrabold text-[var(--erp-arb-473b50)]">
                          Payment
                        </span>

                      </div>

                    </td>

                    <td
                      colSpan={3}
                      className="px-5 py-4"
                    >

                      <div className="flex items-center justify-end gap-2 text-[10px] font-semibold text-gray-400">

                        <CheckCircle2
                          size={14}
                          className="text-emerald-500"
                        />

                        Data Purchase Outlet
                        berhasil dimuat

                      </div>

                    </td>

                  </tr>

                </tfoot>
              )}

          </table>

        </div>

        {/* =================================================
            BOTTOM BAR
        ================================================= */}

        {!loading &&
          !loadingUser &&
          filteredData.length >
            0 && (
            <div className="flex flex-col gap-3 border-t border-[var(--erp-tone-ebe9ec)] bg-card px-5 py-4 md:flex-row md:items-center md:justify-between md:px-6">

              <div className="flex items-center gap-2">

                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <CheckCircle2 size={14} />
                </div>

                <div>

                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    System Status
                  </p>

                  <p className="text-xs font-semibold text-[var(--erp-arb-473b50)]">
                    Data Purchase Outlet
                    tersinkronisasi
                  </p>

                </div>

              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">

                <div className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />

                  <span className="font-bold">
                    {totalDraft} Draft
                  </span>
                </div>

                <div className="flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-blue-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />

                  <span className="font-bold">
                    {totalApproved}{" "}
                    Approved
                  </span>
                </div>

                <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />

                  <span className="font-bold">
                    {totalReceived}{" "}
                    Received
                  </span>
                </div>

              </div>

            </div>
          )}

      </div>

      {paymentPurchase && (
        <PurchaseOutletPaymentModal
          purchaseId={paymentPurchase.id}
          purchaseNumber={paymentPurchase.number}
          onClose={() => setPaymentPurchase(null)}
          onSuccess={() => {
            setPaymentPurchase(null);
            loadPurchase();
          }}
        />
      )}

    </div>
  );
}