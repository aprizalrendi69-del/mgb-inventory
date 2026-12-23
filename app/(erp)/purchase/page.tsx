"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import {
  ShoppingCart,
  Plus,
  Search,
  RefreshCw,
  FileText,
  CheckCircle2,
  PackageCheck,
  Clock3,
  Eye,
  Printer,
  Truck,
  Store,
  Trash2,
  ArrowUpRight,
  Layers3,
  CircleDollarSign,
  ChevronDown,
  Database,
  Sparkles,
  CreditCard,
  Banknote,
  WalletCards,
  Landmark,
  ReceiptText,
  ShieldCheck,
  Activity,
  X,
  SlidersHorizontal,
  TrendingUp,
  PackageOpen,
  Building2,
  CalendarDays,
} from "lucide-react";

type PaymentMethod =
  | "CASH"
  | "TRANSFER"
  | "QRIS"
  | "CARD"
  | "DEBIT"
  | "CREDIT"
  | "COD"
  | "CBD"
  | "TEMPO"
  | string;

type PurchaseRow = {
  id: number;
  number: string;
  purchaseDate?: string;
  total: number;
  status: string;

  supplier?: {
    id: number;
    code?: string;
    name: string;
  };

  outlet?: {
    id: number;
    code?: string;
    name: string;
  };

  outletId?: number | null;
  supplierId?: number;

  source?: "PUSAT" | "OUTLET" | string;

  destinationType?: "PUSAT" | "OUTLET";
  destinationId?: number | null;
  destinationName?: string;
  destinationCode?: string | null;

  paymentMethod?: PaymentMethod | null;
  payment_method?: PaymentMethod | null;
  paymentType?: PaymentMethod | null;
  payment?: PaymentMethod | null;

  payments?: {
    amount: number;
    status?: string;
  }[];

  payable?: {
    id?: number | null;
    invoiceNumber?: string | null;
    number?: string | null;
    total?: number | null;
    paid?: number | null;
    outstanding?: number | null;
    status?: string | null;
  } | null;
};

const STATUS_CONFIG: Record<
  string,
  {
    label: string;
    dot: string;
    bg: string;
    text: string;
    border: string;
  }
> = {
  DRAFT: {
    label: "Draft",
    dot: "bg-amber-500",
    bg: "bg-amber-50",
    text: "text-amber-700",
    border: "border-amber-200",
  },
  APPROVED: {
    label: "Approved",
    dot: "bg-blue-500",
    bg: "bg-blue-50",
    text: "text-blue-700",
    border: "border-blue-200",
  },
  RECEIVED: {
    label: "Received",
    dot: "bg-emerald-500",
    bg: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-200",
  },
  COMPLETED: {
    label: "Completed",
    dot: "bg-purple-500",
    bg: "bg-purple-50",
    text: "text-purple-700",
    border: "border-purple-200",
  },
  CANCELLED: {
    label: "Cancelled",
    dot: "bg-red-500",
    bg: "bg-red-50",
    text: "text-red-700",
    border: "border-red-200",
  },
};

const MONTH_OPTIONS: [string, string][] = [
  ["01", "Januari"],
  ["02", "Februari"],
  ["03", "Maret"],
  ["04", "April"],
  ["05", "Mei"],
  ["06", "Juni"],
  ["07", "Juli"],
  ["08", "Agustus"],
  ["09", "September"],
  ["10", "Oktober"],
  ["11", "November"],
  ["12", "Desember"],
];

function getCurrentMonth() {
  return String(new Date().getMonth() + 1).padStart(2, "0");
}

function getCurrentYear() {
  return String(new Date().getFullYear());
}

function getPurchaseDateParts(value: any) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return {
    month: String(date.getMonth() + 1).padStart(2, "0"),
    year: String(date.getFullYear()),
  };
}

export default function PurchasePage() {
  const [purchase, setPurchase] = useState<PurchaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFinance, setIsFinance] = useState(false);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("SEMUA");

  // Admin masuk langsung ke tampilan Purchase Pusat.
  const [source, setSource] = useState("PUSAT");
  const [paymentFilter, setPaymentFilter] = useState("SEMUA");

  // Modal pembayaran tempo langsung dari halaman daftar Purchase.
  const [paymentTarget, setPaymentTarget] = useState<PurchaseRow | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("TRANSFER");
  const [paymentDate, setPaymentDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentRemarks, setPaymentRemarks] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState("");

  /*
   * =========================================================
   * FILTER PERIODE
   *
   * Default selalu bulan + tahun berjalan.
   * Contoh:
   * 2 Oktober 2026 -> Oktober 2026
   * =========================================================
   */
  const [selectedMonth, setSelectedMonth] =
    useState(getCurrentMonth());

  const [selectedYear, setSelectedYear] =
    useState(getCurrentYear());

  useEffect(() => {
    loadPurchase();
    loadCurrentUser();
  }, []);

  async function loadCurrentUser() {
    try {
      const response = await fetch("/api/me", { cache: "no-store" });
      const json = await response.json();
      setIsFinance(String(json?.user?.role ?? "").toUpperCase() === "FINANCE");
    } catch {
      setIsFinance(false);
    }
  }

  async function loadPurchase() {
    try {
      setLoading(true);

      const res = await fetch("/api/purchase", {
        cache: "no-store",
      });

      const json = await res.json();

      if (!json.success || !Array.isArray(json.data)) {
        setPurchase([]);
        return;
      }

      const normalized: PurchaseRow[] = json.data.map(
        (item: any) => ({
          ...item,

          source:
            item.source === "OUTLET" ||
            (item.outletId !== null &&
              item.outletId !== undefined)
              ? "OUTLET"
              : "PUSAT",

          paymentMethod:
            item.paymentMethod ??
            item.payment_method ??
            item.paymentType ??
            item.payment ??
            null,
        })
      );

      setPurchase(normalized);
    } catch (error) {
      console.error("PURCHASE ERROR:", error);
      setPurchase([]);
    } finally {
      setLoading(false);
    }
  }

  function getPaymentMethod(item: PurchaseRow) {
    const raw =
      item.paymentMethod ??
      item.payment_method ??
      item.paymentType ??
      item.payment;

    if (!raw) return null;

    return String(raw).trim().toUpperCase();
  }

  function paymentLabel(value: string | null) {
    if (!value) return "Belum Ditentukan";

    const labels: Record<string, string> = {
      CASH: "Cash",
      TRANSFER: "Transfer",
      QRIS: "QRIS",
      CARD: "Card",
      DEBIT: "Debit",
      CREDIT: "Credit",
      COD: "COD",
      CBD: "CBD",
      TEMPO: "Tempo",
    };

    return labels[value] || value;
  }

  function PaymentBadge({
    method,
  }: {
    method: string | null;
  }) {
    if (!method) {
      return (
        <span className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[10px] font-bold text-slate-400">
          <ReceiptText size={12} />
          Belum Ditentukan
        </span>
      );
    }

    const normalized = method.toUpperCase();

    let icon = <WalletCards size={12} />;
    let className =
      "border-slate-200 bg-slate-50 text-slate-600";

    if (normalized === "CASH") {
      icon = <Banknote size={12} />;
      className =
        "border-emerald-100 bg-emerald-50 text-emerald-700";
    } else if (normalized === "TRANSFER") {
      icon = <Landmark size={12} />;
      className =
        "border-blue-100 bg-blue-50 text-blue-700";
    } else if (normalized === "QRIS") {
      icon = <CreditCard size={12} />;
      className =
        "border-purple-100 bg-purple-50 text-purple-700";
    } else if (
      normalized === "CARD" ||
      normalized === "DEBIT" ||
      normalized === "CREDIT"
    ) {
      icon = <CreditCard size={12} />;
      className =
        "border-indigo-100 bg-indigo-50 text-indigo-700";
    } else if (
      normalized === "COD" ||
      normalized === "CBD"
    ) {
      icon = <WalletCards size={12} />;
      className =
        "border-amber-100 bg-amber-50 text-amber-700";
    } else if (normalized === "TEMPO") {
      icon = <Clock3 size={12} />;
      className =
        "border-orange-100 bg-orange-50 text-orange-700";
    }

    return (
      <span
        className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[10px] font-bold ${className}`}
      >
        {icon}
        {paymentLabel(normalized)}
      </span>
    );
  }

  function openPaymentModal(item: PurchaseRow) {
    const outstanding = Number(item.payable?.outstanding ?? item.total ?? 0);

    setPaymentTarget(item);
    setPaymentAmount(String(Math.max(0, outstanding)));
    setPaymentMethod("TRANSFER");
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setPaymentReference("");
    setPaymentRemarks("");
    setPaymentError("");
  }

  function closePaymentModal() {
    if (savingPayment) return;
    setPaymentTarget(null);
    setPaymentError("");
  }

  async function submitPayment() {
    if (!paymentTarget || savingPayment) return;

    const payableId = Number(paymentTarget.payable?.id);
    const amount = Number(paymentAmount);
    const outstanding = Number(paymentTarget.payable?.outstanding ?? 0);

    if (!Number.isInteger(payableId) || payableId <= 0) {
      setPaymentError(
        "Data invoice/payable belum tersedia untuk Purchase ini. Refresh data atau periksa data PurchasePayable."
      );
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setPaymentError("Nominal pembayaran harus lebih dari 0.");
      return;
    }

    if (outstanding <= 0) {
      setPaymentError("Purchase ini sudah lunas.");
      return;
    }

    if (amount - outstanding > 0.000001) {
      setPaymentError(
        `Nominal pembayaran tidak boleh melebihi sisa hutang Rp ${formatRupiah(outstanding)}.`
      );
      return;
    }

    if (!paymentMethod) {
      setPaymentError("Pilih metode pembayaran.");
      return;
    }

    if (paymentMethod === "TEMPO") {
      setPaymentError("Metode TEMPO tidak dapat digunakan untuk membayar hutang.");
      return;
    }

    try {
      setSavingPayment(true);
      setPaymentError("");

      const response = await fetch("/api/payment", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          payableId,
          purchaseId: paymentTarget.id,
          amount,
          method: paymentMethod,
          paymentDate: paymentDate || undefined,
          referenceNumber: paymentReference.trim() || undefined,
          remarks: paymentRemarks.trim() || undefined,
        }),
      });

      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        const responseText = await response.text();
        throw new Error(
          `Server mengembalikan response bukan JSON (${response.status}). ${responseText.slice(0, 160)}`
        );
      }

      const json = await response.json();

      if (!response.ok || json?.success === false) {
        throw new Error(
          json?.message || json?.error || "Gagal menyimpan pembayaran."
        );
      }

      setPaymentTarget(null);
      setPaymentError("");
      await loadPurchase();
      window.alert("Pembayaran berhasil disimpan.");
    } catch (error) {
      console.error("SUBMIT PURCHASE PAYMENT ERROR:", error);
      setPaymentError(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat menyimpan pembayaran."
      );
    } finally {
      setSavingPayment(false);
    }
  }

  async function deletePurchase(
    id: number,
    number: string,
    purchaseSource: "PUSAT" | "OUTLET"
  ) {
    const sourceLabel =
      purchaseSource === "OUTLET"
        ? "Purchase Order Outlet"
        : "Purchase Order Pusat";

    const ok = window.confirm(
      `Hapus ${sourceLabel} ${number || ""}?\n\nPurchase Order yang masih DRAFT akan dihapus permanen.`
    );

    if (!ok) return;

    try {
      const res = await fetch(
        `/api/purchase/${id}?source=${purchaseSource}`,
        {
          method: "DELETE",
        }
      );

      const json = await res.json();

      if (json.success) {
        window.alert(
          json.message ||
            `${sourceLabel} berhasil dihapus.`
        );

        await loadPurchase();
      } else {
        window.alert(
          json.message ||
            `Gagal menghapus ${sourceLabel}.`
        );
      }
    } catch (error) {
      console.error(
        "DELETE PURCHASE ERROR:",
        error
      );

      window.alert(
        `Terjadi kesalahan saat menghapus ${sourceLabel}.`
      );
    }
  }

  /*
   * =========================================================
   * PURCHASE BERDASARKAN PERIODE
   *
   * Filter bulan + tahun diterapkan terlebih dahulu.
   * Jadi seluruh tampilan Purchase mengikuti periode aktif.
   * =========================================================
   */
  const periodPurchase = useMemo(() => {
    return purchase.filter((item) => {
      const parts = getPurchaseDateParts(
        item.purchaseDate
      );

      if (!parts) return false;

      return (
        parts.month === selectedMonth &&
        parts.year === selectedYear
      );
    });
  }, [
    purchase,
    selectedMonth,
    selectedYear,
  ]);

  const filteredPurchase = useMemo(() => {
    const keyword = search.toLowerCase().trim();

    return periodPurchase.filter((item) => {
      const itemSource =
        item.source === "OUTLET"
          ? "OUTLET"
          : "PUSAT";

      const paymentMethod =
        getPaymentMethod(item);

      const cocokSearch =
        !keyword ||
        item.number
          ?.toLowerCase()
          .includes(keyword) ||
        item.supplier?.name
          ?.toLowerCase()
          .includes(keyword) ||
        item.supplier?.code
          ?.toLowerCase()
          .includes(keyword) ||
        item.outlet?.name
          ?.toLowerCase()
          .includes(keyword) ||
        item.outlet?.code
          ?.toLowerCase()
          .includes(keyword) ||
        paymentMethod
          ?.toLowerCase()
          .includes(keyword);

      const cocokStatus =
        status === "SEMUA" ||
        item.status === status;

      const cocokSource =
        source === "SEMUA" ||
        itemSource === source;

      const cocokPayment =
        paymentFilter === "SEMUA" ||
        paymentMethod === paymentFilter;

      return (
        cocokSearch &&
        cocokStatus &&
        cocokSource &&
        cocokPayment
      );
    });
  }, [
    periodPurchase,
    search,
    status,
    source,
    paymentFilter,
  ]);

  /*
   * =========================================================
   * KPI
   *
   * Semua KPI sekarang mengikuti bulan + tahun terpilih.
   * =========================================================
   */

  const totalPurchase = periodPurchase.length;

  const totalPusat = periodPurchase.filter(
    (item) => item.source !== "OUTLET"
  ).length;

  const totalOutlet = periodPurchase.filter(
    (item) => item.source === "OUTLET"
  ).length;

  const totalDraft = periodPurchase.filter(
    (item) => item.status === "DRAFT"
  ).length;

  const totalApproved = periodPurchase.filter(
    (item) => item.status === "APPROVED"
  ).length;

  const totalReceived = periodPurchase.filter(
    (item) =>
      item.status === "RECEIVED" ||
      item.status === "COMPLETED"
  ).length;

  const totalValue = periodPurchase.reduce(
    (total, item) =>
      total + Number(item.total || 0),
    0
  );

  const paymentSummary = useMemo(() => {
    const summary: Record<string, number> = {};

    periodPurchase.forEach((item) => {
      const method =
        getPaymentMethod(item) || "UNSET";

      summary[method] =
        (summary[method] || 0) + 1;
    });

    return summary;
  }, [periodPurchase]);

  const availablePaymentMethods = useMemo(() => {
    const methods = new Set<string>();

    purchase.forEach((item) => {
      const method = getPaymentMethod(item);

      if (method) methods.add(method);
    });

    return Array.from(methods).sort();
  }, [purchase]);

  function formatRupiah(value: any) {
    return Number(value || 0).toLocaleString(
      "id-ID"
    );
  }

  function formatDate(value: any) {
    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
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

  function getSelectedMonthLabel() {
    return (
      MONTH_OPTIONS.find(
        ([value]) => value === selectedMonth
      )?.[1] || selectedMonth
    );
  }

  function StatusBadge({
    status,
  }: {
    status: string;
  }) {
    const config =
      STATUS_CONFIG[status] ||
      {
        label: status || "Unknown",
        dot: "bg-slate-400",
        bg: "bg-slate-50",
        text: "text-slate-600",
        border: "border-slate-200",
      };

    return (
      <span
        className={`inline-flex items-center gap-2 rounded-lg border ${config.border} ${config.bg} px-2.5 py-1.5 text-[10px] font-extrabold ${config.text}`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${config.dot}`}
        />
        {config.label}
      </span>
    );
  }

  const hasFilter =
    !!search ||
    status !== "SEMUA" ||
    source !== "PUSAT" ||
    paymentFilter !== "SEMUA" ||
    selectedMonth !== getCurrentMonth() ||
    selectedYear !== getCurrentYear();

  function resetFilter() {
    setSearch("");
    setStatus("SEMUA");
    setSource("PUSAT");
    setPaymentFilter("SEMUA");

    // Reset kembali ke bulan berjalan.
    setSelectedMonth(getCurrentMonth());
    setSelectedYear(getCurrentYear());
  }

  /*
   * Tahun filter dibuat dinamis dari data Purchase,
   * tetapi tahun berjalan selalu tersedia.
   */
  const availableYears = useMemo(() => {
    const years = new Set<number>();

    years.add(Number(getCurrentYear()));

    purchase.forEach((item) => {
      const parts = getPurchaseDateParts(
        item.purchaseDate
      );

      if (parts) {
        years.add(Number(parts.year));
      }
    });

    return Array.from(years).sort(
      (a, b) => b - a
    );
  }, [purchase]);

  return (
    <div className="min-h-full bg-[var(--erp-panel-tone-f6f5f6)] p-4 md:p-6 lg:p-8">

      {/* =====================================================
          HERO
      ===================================================== */}

      <section className="relative mb-6 overflow-hidden rounded-[30px] border border-[var(--erp-tone-e0dce3)] bg-card shadow-[0_18px_55px_rgba(24,53,45,0.07)]">

        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute -right-20 -top-32 h-[330px] w-[330px] rounded-full bg-[var(--erp-tone-7a4e73)]/10 blur-3xl" />
          <div className="absolute -bottom-32 left-[35%] h-[260px] w-[260px] rounded-full bg-emerald-100/50 blur-3xl" />

          <div className="absolute right-0 top-0 h-full w-[45%] opacity-40 [background-image:linear-gradient(rgba(73,127,112,0.08)_1px,transparent_1px),linear-gradient(90deg,rgba(73,127,112,0.08)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:linear-gradient(to_left,black,transparent)]" />
        </div>

        <div className="relative px-5 py-6 md:px-8 md:py-8">

          <div className="flex flex-col gap-7 xl:flex-row xl:items-end xl:justify-between">

            <div className="flex items-start gap-4">

              <div className="relative shrink-0">

                <div className="flex h-[68px] w-[68px] items-center justify-center rounded-[22px] bg-gradient-to-br from-[var(--erp-tone-7a4e73)] via-[var(--erp-tone-564464)] to-[var(--erp-tone-281d30)] text-white shadow-[0_16px_34px_rgba(73,127,112,0.28)]">
                  <ShoppingCart
                    size={29}
                    strokeWidth={1.7}
                  />
                </div>

                <div className="absolute -bottom-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full border-[3px] border-white bg-emerald-500 text-white shadow-sm">
                  <Sparkles size={10} />
                </div>

              </div>

              <div className="min-w-0">

                <div className="mb-2 flex flex-wrap items-center gap-2">

                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--erp-tone-ddd8e1)] bg-[var(--erp-panel-tone-f3f2f4)] px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.18em] text-[var(--erp-legacy-7a4e73)]">
                    <Activity size={10} />
                    Procurement
                  </span>

                  <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-gray-400">
                    ERP / Purchase Management
                  </span>

                </div>

                <h1 className="text-[27px] font-black tracking-[-0.045em] text-[var(--erp-text)] md:text-[34px]">
                  Purchase Order
                </h1>

                <p className="mt-2 max-w-2xl text-[13px] leading-6 text-gray-500">
                  Pusat kontrol procurement untuk memantau
                  Purchase Order pusat dan outlet, supplier,
                  tujuan pembelian, pembayaran, nilai transaksi,
                  hingga proses penerimaan barang.
                </p>

              </div>

            </div>

            <div className="flex flex-col gap-3 sm:flex-row">

              <div className="flex items-center gap-3 rounded-2xl border border-[var(--erp-tone-e2dfe5)] bg-[var(--erp-panel-tone-faf9fa)] px-4 py-3">

                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-card text-[var(--erp-legacy-7a4e73)] shadow-sm">
                  <Database size={16} />
                </div>

                <div>
                  <p className="text-[8px] font-black uppercase tracking-[0.16em] text-gray-400">
                    Procurement Database
                  </p>

                  <p className="mt-0.5 text-sm font-black text-[var(--erp-text)]">
                    {totalPurchase}
                    <span className="ml-1.5 text-xs font-semibold text-gray-400">
                      dokumen
                    </span>
                  </p>
                </div>

              </div>

              {!isFinance && (
                <Link
                  href="/purchase/new"
                  className="group inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--erp-tone-7a4e73)] px-5 py-3.5 text-sm font-black text-white shadow-[0_12px_28px_rgba(73,127,112,0.23)] transition-all hover:-translate-y-0.5 hover:bg-[var(--erp-tone-574565)] hover:shadow-[0_16px_34px_rgba(73,127,112,0.28)]"
                >
                  <Plus
                    size={17}
                    className="transition-transform duration-300 group-hover:rotate-90"
                  />
                  Purchase Baru
                  <ArrowUpRight
                    size={14}
                    className="opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  />
                </Link>
              )}

            </div>

          </div>

          {/* MINI METRICS */}

          <div className="mt-7 border-t border-[var(--erp-tone-ebe9ed)] pt-5">

            <div className="mb-4 flex flex-wrap items-center gap-2">

              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--erp-tone-ddd8e1)] bg-[var(--erp-panel-tone-f3f2f4)] px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.14em] text-[var(--erp-legacy-7a4e73)]">
                <CalendarDays size={10} />
                Periode Aktif
              </span>

              <span className="text-xs font-black text-[var(--erp-text)]">
                {getSelectedMonthLabel()}{" "}
                {selectedYear}
              </span>

              <span className="text-[9px] font-semibold text-gray-400">
                • Transaksi berdasarkan tanggal Purchase Order
              </span>

            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">

              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                  <ShoppingCart size={14} />
                </div>
                <div>
                  <p className="text-[8px] font-black uppercase tracking-wider text-gray-400">
                    Pusat
                  </p>
                  <p className="text-sm font-black text-[var(--erp-text)]">
                    {totalPusat}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Store size={14} />
                </div>
                <div>
                  <p className="text-[8px] font-black uppercase tracking-wider text-gray-400">
                    Outlet
                  </p>
                  <p className="text-sm font-black text-[var(--erp-text)]">
                    {totalOutlet}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                  <Clock3 size={14} />
                </div>
                <div>
                  <p className="text-[8px] font-black uppercase tracking-wider text-gray-400">
                    Draft
                  </p>
                  <p className="text-sm font-black text-[var(--erp-text)]">
                    {totalDraft}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <PackageCheck size={14} />
                </div>
                <div>
                  <p className="text-[8px] font-black uppercase tracking-wider text-gray-400">
                    Received
                  </p>
                  <p className="text-sm font-black text-[var(--erp-text)]">
                    {totalReceived}
                  </p>
                </div>
              </div>

            </div>

          </div>

        </div>

      </section>

      {/* =====================================================
          DRAFT ALERT
      ===================================================== */}

      {totalDraft > 0 && (
        <button
          type="button"
          onClick={() => {
            setStatus("DRAFT");
            setPaymentFilter("SEMUA");
          }}
          className="group mb-6 flex w-full items-center gap-4 overflow-hidden rounded-[23px] border border-amber-200 bg-gradient-to-r from-amber-50 via-white to-[var(--erp-tone-faf9fa)] p-4 text-left shadow-[0_8px_28px_rgba(180,130,30,0.07)] transition-all hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-[0_14px_35px_rgba(180,130,30,0.11)] md:p-5"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 shadow-sm">
            <Clock3 size={21} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-black text-[var(--erp-text)]">
                Ada {totalDraft} Purchase yang masih Draft
              </p>

              <span className="rounded-full border border-amber-200 bg-amber-100 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-700">
                Perlu perhatian
              </span>
            </div>

            <p className="mt-1 text-xs leading-5 text-gray-500">
              Purchase berstatus Draft pada periode{" "}
              <strong>
                {getSelectedMonthLabel()}{" "}
                {selectedYear}
              </strong>{" "}
              belum masuk tahap approval. Klik informasi ini
              untuk langsung menampilkan daftar Draft.
            </p>
          </div>

          <ArrowUpRight
            size={18}
            className="shrink-0 text-amber-600 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          />
        </button>
      )}

      {/* =====================================================
          KPI GRID
      ===================================================== */}

      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

        <div className="group relative overflow-hidden rounded-[23px] border border-[var(--erp-tone-e2dfe5)] bg-card p-5 shadow-[0_7px_28px_rgba(24,53,45,0.045)] transition-all hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(24,53,45,0.09)]">

          <div className="absolute -right-10 -top-10 h-28 w-28 rounded-full bg-[var(--erp-tone-7a4e73)]/5 transition-transform duration-500 group-hover:scale-150" />

          <div className="relative flex items-start justify-between">

            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.15em] text-gray-400">
                Total Purchase
              </p>

              <p className="mt-2 text-3xl font-black tracking-[-0.05em] text-[var(--erp-text)]">
                {totalPurchase}
              </p>

              <div className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold text-gray-400">
                <TrendingUp
                  size={11}
                  className="text-emerald-500"
                />
                {getSelectedMonthLabel()} {selectedYear}
              </div>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
              <FileText size={20} strokeWidth={1.8} />
            </div>

          </div>

        </div>

        <div className="group relative overflow-hidden rounded-[23px] border border-[var(--erp-tone-e2dfe5)] bg-card p-5 shadow-[0_7px_28px_rgba(24,53,45,0.045)] transition-all hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(24,53,45,0.09)]">

          <div className="absolute -right-10 -top-10 h-28 w-28 rounded-full bg-blue-500/5 transition-transform duration-500 group-hover:scale-150" />

          <div className="relative flex items-start justify-between">

            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.15em] text-gray-400">
                Purchase Pusat
              </p>

              <p className="mt-2 text-3xl font-black tracking-[-0.05em] text-blue-600">
                {totalPusat}
              </p>

              <p className="mt-2 text-[10px] font-semibold text-gray-400">
                Procurement gudang pusat
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Building2 size={20} strokeWidth={1.8} />
            </div>

          </div>

        </div>

        <div className="group relative overflow-hidden rounded-[23px] border border-[var(--erp-tone-e2dfe5)] bg-card p-5 shadow-[0_7px_28px_rgba(24,53,45,0.045)] transition-all hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(24,53,45,0.09)]">

          <div className="absolute -right-10 -top-10 h-28 w-28 rounded-full bg-indigo-500/5 transition-transform duration-500 group-hover:scale-150" />

          <div className="relative flex items-start justify-between">

            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.15em] text-gray-400">
                Purchase Outlet
              </p>

              <p className="mt-2 text-3xl font-black tracking-[-0.05em] text-indigo-600">
                {totalOutlet}
              </p>

              <p className="mt-2 text-[10px] font-semibold text-gray-400">
                Procurement langsung outlet
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Store size={20} strokeWidth={1.8} />
            </div>

          </div>

        </div>

        <div className="relative overflow-hidden rounded-[23px] border border-[var(--erp-tone-281d30)] bg-gradient-to-br from-[var(--erp-tone-281d30)] via-[var(--erp-tone-3a2b46)] to-[var(--erp-tone-7a4e73)] p-5 text-white shadow-[0_12px_35px_rgba(24,53,45,0.16)]">

          <div className="absolute -right-10 -top-10 h-28 w-28 rounded-full bg-white/10 blur-sm" />

          <div className="relative flex items-start justify-between">

            <div className="min-w-0">
              <p className="text-[9px] font-black uppercase tracking-[0.15em] text-white/50">
                Total Nilai Purchase
              </p>

              <p className="mt-2 truncate text-[22px] font-black tracking-[-0.04em]">
                Rp {formatRupiah(totalValue)}
              </p>

              <p className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold text-white/55">
                <CircleDollarSign size={11} />
                Nilai {getSelectedMonthLabel()}{" "}
                {selectedYear}
              </p>
            </div>

            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10">
              <CircleDollarSign size={20} />
            </div>

          </div>

        </div>

      </section>

      {/* =====================================================
          WORKFLOW SUMMARY
      ===================================================== */}

      <section className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">

        <div className="rounded-[23px] border border-[var(--erp-tone-e2dfe5)] bg-card p-5 shadow-[0_7px_28px_rgba(24,53,45,0.04)]">

          <div className="flex items-center justify-between">

            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Clock3 size={18} />
              </div>

              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.14em] text-gray-400">
                  Menunggu Approval
                </p>

                <p className="mt-0.5 text-xl font-black text-[var(--erp-text)]">
                  {totalDraft}
                  <span className="ml-1.5 text-[10px] font-bold text-gray-400">
                    PO
                  </span>
                </p>
              </div>
            </div>

            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[9px] font-black text-amber-600">
              DRAFT
            </span>

          </div>

          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-amber-400 transition-all"
              style={{
                width:
                  totalPurchase > 0
                    ? `${Math.min(
                        100,
                        (totalDraft /
                          totalPurchase) *
                          100
                      )}%`
                    : "0%",
              }}
            />
          </div>

        </div>

        <div className="rounded-[23px] border border-[var(--erp-tone-e2dfe5)] bg-card p-5 shadow-[0_7px_28px_rgba(24,53,45,0.04)]">

          <div className="flex items-center justify-between">

            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <CheckCircle2 size={18} />
              </div>

              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.14em] text-gray-400">
                  Siap Diterima
                </p>

                <p className="mt-0.5 text-xl font-black text-[var(--erp-text)]">
                  {totalApproved}
                  <span className="ml-1.5 text-[10px] font-bold text-gray-400">
                    PO
                  </span>
                </p>
              </div>
            </div>

            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[9px] font-black text-blue-600">
              APPROVED
            </span>

          </div>

          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-blue-500 transition-all"
              style={{
                width:
                  totalPurchase > 0
                    ? `${Math.min(
                        100,
                        (totalApproved /
                          totalPurchase) *
                          100
                      )}%`
                    : "0%",
              }}
            />
          </div>

        </div>

        <div className="rounded-[23px] border border-[var(--erp-tone-e2dfe5)] bg-card p-5 shadow-[0_7px_28px_rgba(24,53,45,0.04)]">

          <div className="flex items-center justify-between">

            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <PackageOpen size={18} />
              </div>

              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.14em] text-gray-400">
                  Sudah Diterima
                </p>

                <p className="mt-0.5 text-xl font-black text-[var(--erp-text)]">
                  {totalReceived}
                  <span className="ml-1.5 text-[10px] font-bold text-gray-400">
                    PO
                  </span>
                </p>
              </div>
            </div>

            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[9px] font-black text-emerald-600">
              RECEIVED
            </span>

          </div>

          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{
                width:
                  totalPurchase > 0
                    ? `${Math.min(
                        100,
                        (totalReceived /
                          totalPurchase) *
                          100
                      )}%`
                    : "0%",
              }}
            />
          </div>

        </div>

      </section>

      {/* =====================================================
          MAIN CONTENT
      ===================================================== */}

      <section className="overflow-hidden rounded-[28px] border border-[var(--erp-tone-e2dfe5)] bg-card shadow-[0_14px_48px_rgba(24,53,45,0.06)]">

        {/* HEADER */}

        <div className="border-b border-[var(--erp-tone-ebe9ec)] px-5 py-5 md:px-6">

          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">

            <div className="flex items-center gap-3">

              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                <Layers3 size={18} />
              </div>

              <div>
                <h2 className="text-base font-black tracking-tight text-[var(--erp-text)]">
                  Purchase Order
                </h2>

                <p className="mt-0.5 text-[10px] text-gray-400">
                  Daftar procurement periode{" "}
                  <strong className="text-[var(--erp-legacy-7a4e73)]">
                    {getSelectedMonthLabel()}{" "}
                    {selectedYear}
                  </strong>
                </p>
              </div>

            </div>

            <div className="flex items-center gap-2">

              <div className="hidden items-center gap-2 rounded-xl bg-[var(--erp-panel-tone-f9f8f9)] px-3 py-2 sm:flex">
                <Activity
                  size={13}
                  className="text-[var(--erp-legacy-7a4e73)]"
                />
                <span className="text-[10px] font-bold text-gray-500">
                  {filteredPurchase.length} ditampilkan
                </span>
              </div>

              <button
                type="button"
                onClick={loadPurchase}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-e2dfe5)] bg-card px-3.5 py-2.5 text-xs font-black text-gray-600 transition-all hover:border-[#BFD4CB] hover:bg-[var(--erp-panel-tone-f9f8f9)] hover:text-[var(--erp-legacy-7a4e73)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw
                  size={14}
                  className={
                    loading
                      ? "animate-spin"
                      : ""
                  }
                />
                Refresh
              </button>

            </div>

          </div>

          {/* FILTER */}

          <div className="mt-5 rounded-[20px] border border-[var(--erp-tone-e7e4e9)] bg-[var(--erp-panel-tone-f9f8f9)] p-3">

            <div className="mb-3 flex items-center justify-between">

              <div className="flex items-center gap-2">
                <SlidersHorizontal
                  size={14}
                  className="text-[var(--erp-legacy-7a4e73)]"
                />

                <span className="text-[9px] font-black uppercase tracking-[0.15em] text-gray-500">
                  Filter & Search
                </span>
              </div>

              {hasFilter && (
                <button
                  type="button"
                  onClick={resetFilter}
                  className="inline-flex items-center gap-1 text-[9px] font-black text-[var(--erp-legacy-7a4e73)] hover:text-[var(--erp-text)]"
                >
                  <X size={11} />
                  Reset
                </button>
              )}

            </div>

            <div className="flex flex-col gap-2.5">

              {/* =================================================
                  PERIODE BULAN + TAHUN
              ================================================= */}

              <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(220px,1fr)_minmax(180px,220px)]">

                <div className="relative">

                  <CalendarDays
                    size={15}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--erp-legacy-7a4e73)]"
                  />

                  <select
                    value={selectedMonth}
                    onChange={(e) =>
                      setSelectedMonth(
                        e.target.value
                      )
                    }
                    className="w-full appearance-none rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card py-2.5 pl-10 pr-10 text-sm font-bold text-[var(--erp-text)] outline-none transition-all hover:border-[#BFD4CB] focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                  >
                    {MONTH_OPTIONS.map(
                      ([value, label]) => (
                        <option
                          key={value}
                          value={value}
                        >
                          {label}
                        </option>
                      )
                    )}
                  </select>

                  <ChevronDown
                    size={14}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                  />

                </div>

                <div className="relative">

                  <CalendarDays
                    size={15}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--erp-legacy-7a4e73)]"
                  />

                  <select
                    value={selectedYear}
                    onChange={(e) =>
                      setSelectedYear(
                        e.target.value
                      )
                    }
                    className="w-full appearance-none rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card py-2.5 pl-10 pr-10 text-sm font-bold text-[var(--erp-text)] outline-none transition-all hover:border-[#BFD4CB] focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                  >
                    {availableYears.map(
                      (year) => (
                        <option
                          key={year}
                          value={String(year)}
                        >
                          Tahun {year}
                        </option>
                      )
                    )}
                  </select>

                  <ChevronDown
                    size={14}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                  />

                </div>

              </div>

              <div className="flex flex-col gap-2.5 xl:flex-row">

                <div className="relative min-w-0 flex-1">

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
                    placeholder="Cari No PO, supplier, outlet, metode pembayaran..."
                    className="w-full rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card py-2.5 pl-10 pr-4 text-sm font-medium text-[var(--erp-text)] outline-none transition-all placeholder:text-gray-400 focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                  />

                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 xl:flex">

                  {/* SOURCE */}

                  <div className="flex min-w-0 flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--erp-tone-e2dee5)] bg-card p-1.5 shadow-sm xl:min-w-[430px]">

                    {[
                      {
                        value: "PUSAT",
                        label: "Purchase Pusat",
                        shortLabel: "Pusat",
                        icon: Building2,
                        count: totalPusat,
                      },
                      {
                        value: "OUTLET",
                        label: "Purchase Outlet",
                        shortLabel: "Outlet",
                        icon: Store,
                        count: totalOutlet,
                      },
                      {
                        value: "SEMUA",
                        label: "Semua Purchase",
                        shortLabel: "Semua",
                        icon: Layers3,
                        count: totalPurchase,
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      const active =
                        source === item.value;

                      return (
                        <button
                          key={item.value}
                          type="button"
                          onClick={() =>
                            setSource(
                              item.value
                            )
                          }
                          className={`group inline-flex min-w-[112px] flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-black transition-all duration-200 ${
                            active
                              ? "bg-[var(--erp-tone-281d30)] text-white shadow-[0_7px_18px_rgba(24,53,45,0.18)]"
                              : "text-[var(--erp-muted)] hover:bg-[var(--erp-panel-tone-f4f3f5)] hover:text-[var(--erp-text)]"
                          }`}
                        >
                          <span
                            className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                              active
                                ? "bg-white/12 text-emerald-200"
                                : "bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)] group-hover:bg-white"
                            }`}
                          >
                            <Icon size={14} />
                          </span>

                          <span className="hidden sm:inline">
                            {item.label}
                          </span>

                          <span className="sm:hidden">
                            {item.shortLabel}
                          </span>

                          <span
                            className={`rounded-full px-2 py-0.5 text-[9px] font-black ${
                              active
                                ? "bg-white/12 text-white"
                                : "bg-[var(--erp-panel-tone-f4f2f5)] text-[var(--erp-muted)]"
                            }`}
                          >
                            {item.count}
                          </span>
                        </button>
                      );
                    })}

                  </div>

                  <FilterSelect
                    value={status}
                    onChange={setStatus}
                    options={[
                      ["SEMUA", "Semua Status"],
                      ["DRAFT", "Draft"],
                      ["APPROVED", "Approved"],
                      ["RECEIVED", "Received"],
                      ["COMPLETED", "Completed"],
                      ["CANCELLED", "Cancelled"],
                    ]}
                  />

                  <FilterSelect
                    value={paymentFilter}
                    onChange={setPaymentFilter}
                    options={[
                      [
                        "SEMUA",
                        "Semua Pembayaran",
                      ],
                      ...availablePaymentMethods.map(
                        (method) =>
                          [
                            method,
                            paymentLabel(
                              method
                            ),
                          ] as [
                            string,
                            string
                          ]
                      ),
                    ]}
                  />

                </div>

              </div>

            </div>

          </div>

          <div className="mt-4 flex flex-col gap-2 text-xs sm:flex-row sm:items-center sm:justify-between">

            <div className="flex flex-wrap items-center gap-2 text-gray-400">

              <span>Periode</span>

              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--erp-panel-tone-efedf0)] px-2 py-1 font-black text-[var(--erp-legacy-7a4e73)]">
                <CalendarDays size={11} />
                {getSelectedMonthLabel()}{" "}
                {selectedYear}
              </span>

              <span>• Menampilkan</span>

              <span className="rounded-lg bg-[var(--erp-panel-tone-efedf0)] px-2 py-1 font-black text-[var(--erp-legacy-7a4e73)]">
                {filteredPurchase.length}
              </span>

              <span>dari</span>

              <strong className="text-[var(--erp-text)]">
                {periodPurchase.length}
              </strong>

              <span>Purchase Order</span>

            </div>

            {hasFilter && (
              <button
                type="button"
                onClick={resetFilter}
                className="font-black text-[var(--erp-legacy-7a4e73)] transition hover:text-[var(--erp-text)]"
              >
                Reset semua filter
              </button>
            )}

          </div>

        </div>

        {/* TABLE */}

        <div className="overflow-x-auto">

          <table className="mgb-purchase-table min-w-[1450px] w-full text-sm">

            <thead>
              <tr className="border-b border-[var(--erp-tone-e8e6ea)] bg-[var(--erp-panel-tone-f9f8fa)]">

                {[
                  ["No", "text-left"],
                  ["Purchase Order", "text-left"],
                  ["Jenis", "text-center"],
                  ["Tanggal", "text-left"],
                  ["Supplier", "text-left"],
                  ["Tujuan", "text-left"],
                  ["Pembayaran", "text-left"],
                  ["Total", "text-right"],
                  ["Status", "text-center"],
                  ["Aksi", "text-center"],
                ].map(([label, align]) => (
                  <th
                    key={label}
                    className={`px-5 py-3.5 ${align} text-[8px] font-black uppercase tracking-[0.16em] text-gray-400`}
                  >
                    {label}
                  </th>
                ))}

              </tr>
            </thead>

            <tbody>

              {loading ? (

                <tr>
                  <td
                    colSpan={10}
                    className="px-5 py-24 text-center"
                  >
                    <div className="flex flex-col items-center">

                      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-[20px] bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                        <RefreshCw
                          size={24}
                          className="animate-spin"
                        />
                      </div>

                      <p className="font-black text-[var(--erp-text)]">
                        Memuat Purchase Order
                      </p>

                      <p className="mt-1 text-xs text-gray-400">
                        Mengambil data procurement terbaru...
                      </p>

                    </div>
                  </td>
                </tr>

              ) : filteredPurchase.length === 0 ? (

                <tr>
                  <td
                    colSpan={10}
                    className="px-5 py-24 text-center"
                  >
                    <div className="flex flex-col items-center">

                      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-[20px] bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                        <ShoppingCart size={27} />
                      </div>

                      <p className="font-black text-[var(--erp-text)]">
                        Tidak ada Purchase Order
                      </p>

                      <p className="mt-1 max-w-sm text-xs leading-5 text-gray-400">
                        Tidak ditemukan Purchase Order
                        pada periode{" "}
                        <strong>
                          {getSelectedMonthLabel()}{" "}
                          {selectedYear}
                        </strong>{" "}
                        yang sesuai dengan pencarian
                        atau filter yang dipilih.
                      </p>

                      {hasFilter && (
                        <button
                          type="button"
                          onClick={resetFilter}
                          className="mt-4 rounded-xl bg-[var(--erp-tone-7a4e73)] px-4 py-2.5 text-xs font-black text-white shadow-lg shadow-[var(--erp-legacy-7a4e73)]/15 transition hover:bg-[var(--erp-tone-574565)]"
                        >
                          Reset Filter
                        </button>
                      )}

                    </div>
                  </td>
                </tr>

              ) : (

                filteredPurchase.map(
                  (item, index) => {

                    const isOutlet =
                      item.source === "OUTLET";

                    const purchaseSource:
                      | "PUSAT"
                      | "OUTLET" =
                      isOutlet
                        ? "OUTLET"
                        : "PUSAT";

                    const paymentMethod =
                      getPaymentMethod(item);

                    const detailHref =
                      isOutlet
                        ? `/outlet/purchase/${item.id}`
                        : `/purchase/${item.id}`;

                    const receiveHref =
                      isOutlet
                        ? "/outlet/barang-masuk"
                        : "/barang-masuk";

                    return (
                      <tr
                        key={`${purchaseSource}-${item.id}`}
                        className="group border-b border-[var(--erp-tone-f0eef1)] transition-colors hover:bg-[var(--erp-hover)]"
                      >

                        {/* NO */}

                        <td className="px-5 py-4">
                          <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f5f4f5)] px-2 text-[9px] font-black text-gray-400">
                            {String(
                              index + 1
                            ).padStart(2, "0")}
                          </span>
                        </td>

                        {/* PO */}

                        <td className="px-5 py-4">

                          <Link
                            href={detailHref}
                            className="group/po flex w-fit items-center gap-3"
                          >

                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)] transition-all group-hover/po:bg-[var(--erp-panel-tone-e5e1e8)] group-hover/po:shadow-sm">
                              <FileText size={16} />
                            </div>

                            <div>
                              <p className="font-black text-[var(--erp-text)] transition-colors group-hover/po:text-[var(--erp-legacy-7a4e73)]">
                                {item.number || "-"}
                              </p>

                              <div className="mt-0.5 flex items-center gap-1 text-[8px] font-bold uppercase tracking-[0.12em] text-gray-400">
                                <ReceiptText size={9} />
                                Purchase Order
                              </div>
                            </div>

                          </Link>

                        </td>

                        {/* JENIS */}

                        <td className="px-5 py-4 text-center">

                          {isOutlet ? (
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-blue-100 bg-blue-50 px-2.5 py-1.5 text-[9px] font-black uppercase tracking-wide text-blue-700">
                              <Store size={11} />
                              Outlet
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--erp-tone-e1dde4)] bg-[var(--erp-panel-tone-efedf0)] px-2.5 py-1.5 text-[9px] font-black uppercase tracking-wide text-[var(--erp-legacy-7a4e73)]">
                              <Building2 size={11} />
                              Pusat
                            </span>
                          )}

                        </td>

                        {/* DATE */}

                        <td className="px-5 py-4">

                          <div className="flex items-center gap-2">

                            <CalendarDays
                              size={14}
                              className="text-gray-300"
                            />

                            <span className="font-semibold text-gray-600">
                              {formatDate(
                                item.purchaseDate
                              )}
                            </span>

                          </div>

                        </td>

                        {/* SUPPLIER */}

                        <td className="px-5 py-4">

                          <div className="flex items-center gap-3">

                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f4f3f5)] text-[var(--erp-legacy-7a4e73)]">
                              <Truck size={15} />
                            </div>

                            <div className="min-w-0">

                              <div className="max-w-[190px] truncate font-bold text-gray-700">
                                {item.supplier?.name ||
                                  "-"}
                              </div>

                              {item.supplier?.code && (
                                <div className="mt-0.5 text-[8px] font-black uppercase tracking-[0.12em] text-gray-400">
                                  {item.supplier.code}
                                </div>
                              )}

                            </div>

                          </div>

                        </td>

                        {/* DESTINATION */}

                        <td className="px-5 py-4">

                          {isOutlet ? (

                            <div className="flex items-center gap-3">

                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                                <Store size={15} />
                              </div>

                              <div className="min-w-0">

                                <div className="max-w-[180px] truncate font-bold text-gray-700">
                                  {item.outlet?.name ||
                                    item.destinationName ||
                                    "-"}
                                </div>

                                {(item.outlet?.code ||
                                  item.destinationCode) && (
                                  <div className="mt-0.5 text-[8px] font-black uppercase tracking-[0.12em] text-gray-400">
                                    {item.outlet?.code ||
                                      item.destinationCode}
                                  </div>
                                )}

                              </div>

                            </div>

                          ) : (

                            <div className="flex items-center gap-2">

                              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f5f4f5)] text-gray-400">
                                <Database size={13} />
                              </div>

                              <span className="text-xs font-bold text-gray-500">
                                Gudang Pusat
                              </span>

                            </div>

                          )}

                        </td>

                        {/* PAYMENT */}

                        <td className="px-5 py-4">
                          <PaymentBadge
                            method={paymentMethod}
                          />
                        </td>

                        {/* TOTAL */}

                        <td className="px-5 py-4 text-right">

                          <div className="font-black tracking-tight text-[var(--erp-text)]">
                            Rp{" "}
                            {formatRupiah(
                              item.total
                            )}
                          </div>

                          <div className="mt-0.5 text-[8px] font-bold uppercase tracking-wider text-gray-400">
                            Nilai PO
                          </div>

                        </td>

                        {/* STATUS */}

                        <td className="px-5 py-4 text-center">
                          <StatusBadge
                            status={item.status}
                          />
                        </td>

                        {/* ACTION */}

                        <td className="px-5 py-4">

                          <div className="flex items-center justify-center gap-1.5">

                            <Link
                              href={detailHref}
                              title="Detail Purchase"
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--erp-tone-e2dfe5)] bg-card px-2.5 text-[9px] font-black text-[var(--erp-legacy-7a4e73)] shadow-sm transition hover:border-[#BFD4CB] hover:bg-[var(--erp-panel-tone-efedf0)]"
                            >
                              <Eye size={12} />
                              Detail
                            </Link>

                            {!isOutlet &&
                              String(paymentMethod || "").toUpperCase() === "TEMPO" &&
                              !["DRAFT", "COMPLETED", "CANCELLED"].includes(String(item.status).toUpperCase()) &&
                              (
                                !item.payable ||
                                Number(item.payable.outstanding ?? 0) > 0.01
                              ) && (
                                <button
                                  type="button"
                                  onClick={() => openPaymentModal(item)}
                                  title="Proses pembayaran Purchase Pusat"
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[9px] font-black text-emerald-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-100"
                                >
                                  <CreditCard size={12} />
                                  Payment
                                </button>
                              )}

                            {item.status ===
                              "APPROVED" && (
                              <Link
                                href={receiveHref}
                                title={
                                  isOutlet
                                    ? "Barang Masuk Outlet"
                                    : "Barang Masuk Pusat"
                                }
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 text-[9px] font-black text-white shadow-sm transition hover:bg-emerald-700"
                              >
                                <PackageCheck
                                  size={12}
                                />
                                Receive
                              </Link>
                            )}

                            {!isFinance && item.status ===
                              "DRAFT" && (
                              <button
                                type="button"
                                onClick={() =>
                                  deletePurchase(
                                    item.id,
                                    item.number,
                                    purchaseSource
                                  )
                                }
                                title="Hapus Purchase Draft"
                                className="inline-flex h-8 items-center justify-center rounded-lg bg-red-500 px-2.5 text-[9px] font-black text-white shadow-sm transition hover:bg-red-600"
                              >
                                <Trash2 size={12} />
                              </button>
                            )}

                            <a
                              href={
                                isOutlet
                                  ? `/outlet/purchase/print?id=${item.id}`
                                  : `/purchase/print?id=${item.id}`
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Print Purchase Order"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--erp-tone-e2dfe5)] bg-card text-gray-500 shadow-sm transition hover:border-[#BFD4CB] hover:bg-[var(--erp-panel-tone-f7f6f7)] hover:text-[var(--erp-legacy-7a4e73)]"
                            >
                              <Printer size={12} />
                            </a>

                          </div>

                        </td>

                      </tr>
                    );
                  }
                )

              )}

            </tbody>

          </table>

        </div>

        {/* FOOTER */}

        {!loading &&
          filteredPurchase.length > 0 && (
            <div className="mgb-purchase-footer flex flex-col gap-3 border-t border-[var(--erp-tone-ebe9ec)] bg-[var(--erp-soft)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between md:px-6">

              <div className="flex items-center gap-2">

                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-500">
                  <ShieldCheck size={13} />
                </div>

                <span className="text-[10px] font-semibold text-gray-400">
                  Data Purchase Order periode{" "}
                  <strong className="text-[var(--erp-legacy-7a4e73)]">
                    {getSelectedMonthLabel()}{" "}
                    {selectedYear}
                  </strong>{" "}
                  berhasil dimuat
                </span>

              </div>

              <div className="flex flex-wrap items-center gap-4 text-[10px]">

                <span className="text-gray-400">
                  Total{" "}
                  <strong className="text-[var(--erp-text)]">
                    {filteredPurchase.length}
                  </strong>
                </span>

                <span className="hidden h-4 w-px bg-[var(--erp-panel-tone-e2dee5)] sm:block" />

                <span className="font-black text-[var(--erp-legacy-7a4e73)]">
                  Rp{" "}
                  {formatRupiah(
                    filteredPurchase.reduce(
                      (sum, item) =>
                        sum +
                        Number(
                          item.total || 0
                        ),
                      0
                    )
                  )}
                </span>

                <span className="hidden h-4 w-px bg-[var(--erp-panel-tone-e2dee5)] sm:block" />

                <span className="flex items-center gap-1.5 font-semibold text-gray-400">
                  <CreditCard size={12} />
                  {
                    filteredPurchase.filter(
                      (item) =>
                        !!getPaymentMethod(item)
                    ).length
                  }{" "}
                  dengan pembayaran
                </span>

              </div>

            </div>
          )}

      </section>

      {/* =====================================================
          PAYMENT MODAL - TETAP DI HALAMAN PURCHASE
      ===================================================== */}
      {paymentTarget && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[var(--erp-tone-1b1421)]/55 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closePaymentModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="purchase-payment-title"
            className="my-auto w-full max-w-xl overflow-hidden rounded-[26px] border border-[var(--erp-tone-e2dfe5)] bg-card shadow-[0_28px_90px_rgba(10,35,27,0.28)]"
          >
            <div className="relative overflow-hidden bg-gradient-to-br from-[var(--erp-tone-281d30)] via-[var(--erp-tone-41304f)] to-[var(--erp-tone-7a4e73)] px-6 py-5 text-white">
              <div className="absolute -right-8 -top-12 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
              <div className="relative flex items-start justify-between gap-4">
                <div>
                  <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[9px] font-black uppercase tracking-[0.16em] text-emerald-100">
                    <CreditCard size={12} />
                    Finance / Pembayaran
                  </div>
                  <h2 id="purchase-payment-title" className="text-xl font-black tracking-tight">
                    Pembayaran Purchase
                  </h2>
                  <p className="mt-1 text-xs text-white/65">
                    Catat pembayaran invoice langsung tanpa membuka halaman detail.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closePaymentModal}
                  disabled={savingPayment}
                  aria-label="Tutup modal"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-50"
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            <div className="space-y-5 p-5 md:p-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-[var(--erp-tone-e7e4e9)] bg-[var(--erp-panel-tone-f9f8f9)] p-4">
                  <p className="text-[9px] font-black uppercase tracking-[0.14em] text-gray-400">
                    Nomor Purchase
                  </p>
                  <p className="mt-1 break-all text-sm font-black text-[var(--erp-text)]">
                    {paymentTarget.number}
                  </p>
                  <p className="mt-1 text-[10px] text-gray-500">
                    {paymentTarget.supplier?.name || "Supplier tidak tersedia"}
                  </p>
                </div>
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
                  <p className="text-[9px] font-black uppercase tracking-[0.14em] text-emerald-700/70">
                    Sisa Hutang
                  </p>
                  <p className="mt-1 text-xl font-black tracking-tight text-[var(--erp-text)]">
                    Rp {formatRupiah(paymentTarget.payable?.outstanding ?? 0)}
                  </p>
                  <p className="mt-1 text-[10px] text-emerald-800/60">
                    Total PO Rp {formatRupiah(paymentTarget.total)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-gray-500">
                    Nominal Pembayaran *
                  </span>
                  <div className="flex items-center rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card px-3 focus-within:border-[var(--erp-tone-7a4e73)] focus-within:ring-4 focus-within:ring-[var(--erp-tone-7a4e73)]/10">
                    <span className="mr-2 text-xs font-black text-gray-400">Rp</span>
                    <input
                      type="number"
                      min="1"
                      max={Number(paymentTarget.payable?.outstanding ?? 0)}
                      step="any"
                      value={paymentAmount}
                      onChange={(event) => setPaymentAmount(event.target.value)}
                      className="w-full border-0 bg-transparent py-3 text-sm font-bold text-[var(--erp-text)] outline-none"
                      placeholder="Masukkan nominal"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setPaymentAmount(String(Number(paymentTarget.payable?.outstanding ?? 0)))}
                    className="mt-1.5 text-[10px] font-bold text-[var(--erp-legacy-7a4e73)] hover:text-[var(--erp-text)]"
                  >
                    Bayar seluruh sisa hutang
                  </button>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-gray-500">
                    Metode Pembayaran *
                  </span>
                  <select
                    value={paymentMethod}
                    onChange={(event) => setPaymentMethod(event.target.value)}
                    className="w-full rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card px-3 py-3 text-sm font-bold text-[var(--erp-text)] outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                  >
                    <option value="TRANSFER">Transfer Bank</option>
                    <option value="CASH">Cash</option>
                    <option value="QRIS">QRIS</option>
                    <option value="DEBIT">Debit</option>
                    <option value="CREDIT">Credit</option>
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-gray-500">
                    Tanggal Pembayaran *
                  </span>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(event) => setPaymentDate(event.target.value)}
                    className="w-full rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card px-3 py-3 text-sm font-semibold text-[var(--erp-text)] outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-gray-500">
                    Nomor Referensi
                  </span>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(event) => setPaymentReference(event.target.value)}
                    placeholder="No. bukti transfer / referensi"
                    className="w-full rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card px-3 py-3 text-sm font-semibold text-[var(--erp-text)] outline-none placeholder:font-normal placeholder:text-gray-400 focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-gray-500">
                    Catatan
                  </span>
                  <textarea
                    rows={3}
                    value={paymentRemarks}
                    onChange={(event) => setPaymentRemarks(event.target.value)}
                    placeholder="Tambahkan catatan pembayaran jika diperlukan..."
                    className="w-full resize-y rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card px-3 py-3 text-sm font-medium text-[var(--erp-text)] outline-none placeholder:text-gray-400 focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                  />
                </label>
              </div>

              {paymentError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-semibold leading-5 text-red-700">
                  <ShieldCheck size={15} className="mt-0.5 shrink-0" />
                  {paymentError}
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 border-t border-[var(--erp-tone-eceaed)] pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closePaymentModal}
                  disabled={savingPayment}
                  className="rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card px-5 py-3 text-xs font-black text-gray-600 transition hover:bg-[var(--erp-panel-tone-f9f8f9)] disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={submitPayment}
                  disabled={savingPayment || !paymentTarget.payable?.id}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-503b61)] px-5 py-3 text-xs font-black text-white shadow-lg shadow-emerald-900/10 transition hover:bg-[var(--erp-tone-41304e)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingPayment ? (
                    <RefreshCw size={14} className="animate-spin" />
                  ) : (
                    <CheckCircle2 size={14} />
                  )}
                  {savingPayment ? "Menyimpan..." : "Simpan Pembayaran"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

/* =========================================================
   FILTER SELECT
========================================================= */

function FilterSelect({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: [string, string][];
}) {
  return (
    <div className="relative">

      <select
        value={value}
        onChange={(e) =>
          onChange(e.target.value)
        }
        className="w-full min-w-[155px] appearance-none rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card px-4 py-2.5 pr-10 text-sm font-semibold text-gray-600 outline-none transition-all hover:border-[#BFD4CB] focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
      >
        {options.map(
          ([optionValue, label]) => (
            <option
              key={optionValue}
              value={optionValue}
            >
              {label}
            </option>
          )
        )}
      </select>

      <ChevronDown
        size={14}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
      />

    </div>
  );
}