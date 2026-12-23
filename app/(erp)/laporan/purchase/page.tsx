
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  FileText,
  Search,
  FileDown,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  ShoppingCart,
  CheckCircle2,
  Clock3,
  XCircle,
  CalendarDays,
  X,
  Package,
  TrendingUp,
  ReceiptText,
  ChevronRight,
  MessageCircle,
  Copy,
  Check,
  CalendarRange,
  RotateCcw,
  SlidersHorizontal,
  Filter,
  ClipboardList,
} from "lucide-react";

import { exportPurchaseReportPdf } from "@/lib/exportReportPdf";
import { exportReportExcel } from "@/lib/exportReportExcel";
import { printTable } from "@/lib/print";

// =====================================================
// TYPES
// =====================================================

type PurchaseItem = {
  id: number;
  barangId: number | null;
  kode: string;
  nama: string;
  satuan: string;
  qty: number;
  harga: number;
  subtotal: number;
  endingStock?: number | null;
  stock?: number | null;
  currentStock?: number | null;
  remainingStock?: number | null;
};

type Purchase = {
  id: number;
  number: string;
  date: string;
  supplier: string;
  status: string;
  total: number;
  items: PurchaseItem[];
};

type DatePreset =
  | "TODAY"
  | "LAST_7_DAYS"
  | "THIS_MONTH"
  | "ALL"
  | "CUSTOM";

// =====================================================
// DATE HELPERS
// =====================================================

const REPORT_TIME_ZONE = "Asia/Jakarta";

function getJakartaDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: REPORT_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    year: values.year ?? "",
    month: values.month ?? "",
    day: values.day ?? "",
  };
}

function getLocalDateString(date = new Date()) {
  const { year, month, day } = getJakartaDateParts(date);
  return `${year}-${month}-${day}`;
}

/**
 * Menghasilkan tanggal kalender untuk laporan berdasarkan WIB.
 *
 * Nilai date-only (YYYY-MM-DD) dipertahankan apa adanya.
 * Timestamp ISO dikonversi ke tanggal Asia/Jakarta terlebih dahulu.
 * Contoh: 2026-12-15T17:00:00.000Z adalah 2026-12-16 pukul 00:00 WIB,
 * bukan tanggal 15 Desember.
 */
function getDateKey(value?: string | null) {
  if (!value) return "";

  const raw = String(value).trim();
  const dateOnlyMatch = raw.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (dateOnlyMatch) return dateOnlyMatch[1];

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "";

  return getLocalDateString(parsed);
}

function formatJakartaDate(value: string, month: "short" | "long" = "short") {
  if (!value) return "-";

  // Date-only dibuat sebagai UTC supaya tidak bergeser ke hari sebelumnya.
  const dateOnly = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const parsed = dateOnly
    ? new Date(Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]), 12))
    : new Date(value);

  if (Number.isNaN(parsed.getTime())) return "-";

  return parsed.toLocaleDateString("id-ID", {
    timeZone: REPORT_TIME_ZONE,
    day: "2-digit",
    month,
    year: "numeric",
  });
}

function getStartOfMonth(date = new Date()) {
  const { year, month } = getJakartaDateParts(date);
  return `${year}-${month}-01`;
}

function getPresetDates(preset: DatePreset) {
  const today = new Date();
  const todayString = getLocalDateString(today);

  if (preset === "TODAY") {
    return { start: todayString, end: todayString };
  }

  if (preset === "LAST_7_DAYS") {
    // Manipulasi kalender menggunakan UTC agar tidak bergantung timezone browser.
    const start = new Date(`${todayString}T12:00:00.000Z`);
    start.setUTCDate(start.getUTCDate() - 6);

    return {
      start: start.toISOString().slice(0, 10),
      end: todayString,
    };
  }

  if (preset === "THIS_MONTH") {
    return {
      start: getStartOfMonth(today),
      end: todayString,
    };
  }

  return { start: "", end: "" };
}

// =====================================================
// COMPONENT
// =====================================================

export default function LaporanPurchase() {
  const today = getLocalDateString();

  const [data, setData] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [datePreset, setDatePreset] = useState<DatePreset>("TODAY");

  // =====================================================
  // LOAD DATA
  // =====================================================

  const loadData = useCallback(async () => {
    try {
      setLoading(true);

      const response = await fetch("/api/laporan/purchase", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(
          `Gagal memuat laporan purchase (${response.status})`
        );
      }

      const result = await response.json();

      if (!result?.success || !Array.isArray(result.data)) {
        throw new Error(
          result?.message || "Format data laporan purchase tidak valid"
        );
      }

      const normalizedData: Purchase[] = result.data.map(
        (purchase: any) => ({
          ...purchase,
          date: purchase.purchaseDate ?? purchase.date,
          total: Number(purchase.total ?? 0),
          items: (purchase.items ?? []).map((item: any) => ({
            ...item,
            endingStock: Number(
              item.endingStock ??
                item.stock ??
                item.currentStock ??
                item.remainingStock ??
                0
            ),
            qty: Number(item.qty ?? 0),
            harga: Number(item.harga ?? 0),
            subtotal: Number(item.subtotal ?? 0),
          })),
        })
      );

      setData(normalizedData);
    } catch (error) {
      console.error("Gagal mengambil laporan purchase:", error);
      setData([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // =====================================================
  // FORMAT
  // =====================================================

  function formatNumber(value: unknown) {
    return Number(value ?? 0).toLocaleString("id-ID");
  }

  function formatCurrency(value: unknown) {
    return `Rp ${formatNumber(value)}`;
  }

  function formatDate(value: string) {
    return formatJakartaDate(value, "short");
  }

  function formatDateLong(value: string) {
    return formatJakartaDate(value, "long");
  }

  function formatDateWhatsApp(value: string) {
    return formatJakartaDate(value, "short");
  }

  // =====================================================
  // ENDING STOCK
  // =====================================================

  function getEndingStock(item: PurchaseItem) {
    const source = item as PurchaseItem & {
      barang?: Record<string, unknown> | null;
      Barang?: Record<string, unknown> | null;
      inventory?: Record<string, unknown> | null;
      Inventory?: Record<string, unknown> | null;
      item?: Record<string, unknown> | null;
    };

    const candidates: unknown[] = [
      source.endingStock,
      source.stock,
      source.currentStock,
      source.remainingStock,

      source.barang?.endingStock,
      source.barang?.stock,
      source.barang?.currentStock,
      source.barang?.remainingStock,

      source.Barang?.endingStock,
      source.Barang?.stock,
      source.Barang?.currentStock,
      source.Barang?.remainingStock,

      source.inventory?.endingStock,
      source.inventory?.stock,
      source.inventory?.currentStock,
      source.inventory?.remainingStock,

      source.Inventory?.endingStock,
      source.Inventory?.stock,
      source.Inventory?.currentStock,
      source.Inventory?.remainingStock,

      source.item?.endingStock,
      source.item?.stock,
      source.item?.currentStock,
      source.item?.remainingStock,
    ];

    const valid = candidates.find(
      (value) =>
        value !== null &&
        value !== undefined &&
        value !== "" &&
        Number.isFinite(Number(value))
    );

    return valid === undefined ? 0 : Number(valid);
  }

  // =====================================================
  // STATUS
  // =====================================================

  function getStatusValue(status: string) {
    return String(status ?? "").toUpperCase();
  }

  function getStatusLabel(status: string) {
    switch (getStatusValue(status)) {
      case "DRAFT":
        return "Draft";
      case "APPROVED":
        return "Approved";
      case "RECEIVED":
        return "Received";
      case "CANCELLED":
        return "Cancelled";
      default:
        return status || "-";
    }
  }

  function getStatusClass(status: string) {
    switch (getStatusValue(status)) {
      case "APPROVED":
        return "border-blue-200 bg-blue-50 text-blue-700";
      case "RECEIVED":
        return "border-emerald-200 bg-emerald-50 text-emerald-700";
      case "DRAFT":
        return "border-slate-200 bg-slate-50 text-slate-600";
      case "CANCELLED":
        return "border-red-200 bg-red-50 text-red-700";
      default:
        return "border-slate-200 bg-slate-50 text-slate-600";
    }
  }

  function getStatusIcon(status: string) {
    switch (getStatusValue(status)) {
      case "APPROVED":
      case "RECEIVED":
        return <CheckCircle2 size={13} />;
      case "DRAFT":
        return <Clock3 size={13} />;
      case "CANCELLED":
        return <XCircle size={13} />;
      default:
        return <Clock3 size={13} />;
    }
  }

  // =====================================================
  // DATE PRESET
  // =====================================================

  function applyDatePreset(preset: DatePreset) {
    const dates = getPresetDates(preset);

    setDatePreset(preset);
    setStartDate(dates.start);
    setEndDate(dates.end);
  }

  function handleStartDateChange(value: string) {
    setStartDate(value);
    setDatePreset("CUSTOM");
  }

  function handleEndDateChange(value: string) {
    setEndDate(value);
    setDatePreset("CUSTOM");
  }

  function resetFilter() {
    setSearch("");
    setStatusFilter("ALL");
    applyDatePreset("TODAY");
  }

  // =====================================================
  // FILTER
  // =====================================================

  const filteredData = useMemo(() => {
    const keyword = search.toLowerCase().trim();

    return data.filter((item) => {
      const matchesSearch =
        !keyword ||
        item.number?.toLowerCase().includes(keyword) ||
        item.supplier?.toLowerCase().includes(keyword) ||
        item.items?.some(
          (barang) =>
            barang.kode?.toLowerCase().includes(keyword) ||
            barang.nama?.toLowerCase().includes(keyword)
        );

      const matchesStatus =
        statusFilter === "ALL" ||
        getStatusValue(item.status) === statusFilter;

      const itemDate = getDateKey(item.date);

      const matchesStart = !startDate || itemDate >= startDate;
      const matchesEnd = !endDate || itemDate <= endDate;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesStart &&
        matchesEnd
      );
    });
  }, [data, search, statusFilter, startDate, endDate]);

  // =====================================================
  // SUMMARY
  // =====================================================

  const totalPurchase = useMemo(
    () =>
      filteredData.reduce(
        (sum, item) => sum + Number(item.total ?? 0),
        0
      ),
    [filteredData]
  );

  const totalDraft = useMemo(
    () =>
      filteredData.filter(
        (item) => getStatusValue(item.status) === "DRAFT"
      ).length,
    [filteredData]
  );

  const totalApproved = useMemo(
    () =>
      filteredData.filter(
        (item) => getStatusValue(item.status) === "APPROVED"
      ).length,
    [filteredData]
  );

  const totalReceived = useMemo(
    () =>
      filteredData.filter(
        (item) => getStatusValue(item.status) === "RECEIVED"
      ).length,
    [filteredData]
  );

  const totalItems = useMemo(
    () =>
      filteredData.reduce(
        (sum, purchase) =>
          sum +
          (purchase.items ?? []).reduce(
            (itemSum, item) => itemSum + Number(item.qty ?? 0),
            0
          ),
        0
      ),
    [filteredData]
  );

  const totalJenisBarang = useMemo(
    () =>
      filteredData.reduce(
        (sum, purchase) => sum + (purchase.items?.length ?? 0),
        0
      ),
    [filteredData]
  );

  // =====================================================
  // DATE LABEL
  // =====================================================

  const dateFilterLabel = useMemo(() => {
    if (datePreset === "TODAY") return "Hari Ini";
    if (datePreset === "LAST_7_DAYS") return "7 Hari Terakhir";
    if (datePreset === "THIS_MONTH") return "Bulan Ini";
    if (datePreset === "ALL") return "Semua Tanggal";

    if (startDate && endDate) {
      return `${formatDate(startDate)} - ${formatDate(endDate)}`;
    }

    if (startDate) return `Mulai ${formatDate(startDate)}`;
    if (endDate) return `Sampai ${formatDate(endDate)}`;

    return "Tanggal Khusus";
  }, [datePreset, startDate, endDate]);

  // =====================================================
  // WHATSAPP MESSAGE
  // =====================================================

  const whatsappMessage = useMemo(() => {
    if (filteredData.length === 0) return "";

    let reportDate = "";

    if (startDate && endDate) {
      const startText = formatDateWhatsApp(startDate);
      const endText = formatDateWhatsApp(endDate);

      reportDate =
        startDate === endDate
          ? startText
          : `${startText} - ${endText}`;
    } else if (startDate) {
      reportDate = `Mulai ${formatDateWhatsApp(startDate)}`;
    } else if (endDate) {
      reportDate = `Sampai ${formatDateWhatsApp(endDate)}`;
    } else if (filteredData.length === 1) {
      reportDate = formatDateWhatsApp(filteredData[0].date);
    } else {
      reportDate = new Date().toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }

    const lines: string[] = [];

    lines.push("✨ *PT.MITRA GARAM BOGATAMA*");
    lines.push("");
    lines.push("Berikut Pengajuan List Purchase Order Supplier");
    lines.push(`_*${reportDate}*_`);
    lines.push("");

    filteredData.forEach((purchase, purchaseIndex) => {
      const supplier =
        purchase.supplier?.trim() || "Supplier Tidak Diketahui";

      const poNumber = purchase.number?.trim() || "-";

      lines.push(
        `${purchaseIndex + 1}. *${supplier}* → _*(${poNumber})*_`
      );

      const items = purchase.items ?? [];

      if (items.length === 0) {
        lines.push("• Tidak ada detail barang");
      } else {
        items.forEach((barang) => {
          const nama = barang.nama?.trim() || "-";
          const qty = formatNumber(barang.qty);
          const satuan = barang.satuan?.trim() || "";
          const endingStock = formatNumber(getEndingStock(barang));

          const quantityText = satuan ? `${qty} ${satuan}` : qty;

          lines.push(
            `• ${nama} : ${quantityText} (${endingStock})`
          );
        });
      }

      lines.push(
        `> *TOTAL* : _*${formatCurrency(purchase.total)}*_`
      );

      if (purchaseIndex < filteredData.length - 1) {
        lines.push("");
      }
    });

    lines.push("");
    lines.push(
      `💰 *ESTIMASI SUBTOTAL* : *${formatCurrency(totalPurchase)}*`
    );
    lines.push("");
    lines.push("☑️ : DONE PO");
    lines.push("✅ : BARANG SUDAH DITERIMA");
    lines.push("‼️ : PO HOLD");
    lines.push("");
    lines.push("Terimakasih 🙏🏻");

    return lines.join("\n");
  }, [filteredData, totalPurchase, startDate, endDate]);

  // =====================================================
  // WHATSAPP ACTIONS
  // =====================================================

  function handleWhatsApp() {
    if (!whatsappMessage) return;

    const encodedMessage = encodeURIComponent(whatsappMessage);

    window.open(
      `https://wa.me/?text=${encodedMessage}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  async function handleCopyWhatsApp() {
    if (!whatsappMessage) return;

    try {
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard?.writeText
      ) {
        await navigator.clipboard.writeText(whatsappMessage);
      } else {
        const textarea = document.createElement("textarea");

        textarea.value = whatsappMessage;
        textarea.style.position = "fixed";
        textarea.style.left = "-9999px";
        textarea.style.top = "0";

        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();

        const copiedSuccessfully = document.execCommand("copy");

        document.body.removeChild(textarea);

        if (!copiedSuccessfully) {
          throw new Error("Gagal menyalin pesan.");
        }
      }

      setCopied(true);

      window.setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error("Gagal menyalin pesan WhatsApp:", error);
    }
  }

  // =====================================================
  // EXPORT
  // =====================================================

  const columns = [
    "No",
    "No PO",
    "Tanggal",
    "Supplier",
    "Status",
    "Kode Barang",
    "Nama Barang",
    "Satuan",
    "Qty",
    "Harga",
    "Subtotal",
  ];

  const purchaseRows = useMemo(() => {
    const result: any[][] = [];

    filteredData.forEach((purchase) => {
      const items = purchase.items ?? [];

      if (items.length === 0) {
        result.push([
          1,
          purchase.number ?? "-",
          formatDate(purchase.date),
          purchase.supplier ?? "-",
          getStatusLabel(purchase.status),
          "-",
          "Tidak ada detail barang",
          "-",
          0,
          0,
          0,
        ]);

        return;
      }

      items.forEach((barang, index) => {
        result.push([
          index + 1,
          purchase.number ?? "-",
          formatDate(purchase.date),
          purchase.supplier ?? "-",
          getStatusLabel(purchase.status),
          barang.kode ?? "-",
          barang.nama ?? "-",
          barang.satuan ?? "-",
          Number(barang.qty ?? 0),
          Number(barang.harga ?? 0),
          Number(barang.subtotal ?? 0),
        ]);
      });
    });

    return result;
  }, [filteredData]);

  const summaryRows = useMemo(
    () =>
      filteredData.map((item, index) => [
        index + 1,
        item.number ?? "-",
        formatDate(item.date),
        item.supplier ?? "-",
        getStatusLabel(item.status),
        formatCurrency(item.total),
      ]),
    [filteredData]
  );

  function handleExportPdf() {
    if (purchaseRows.length === 0) return;

    exportPurchaseReportPdf(
      "Laporan Purchase Order",
      columns,
      purchaseRows
    );
  }

  function handleExportExcel() {
    if (summaryRows.length === 0) return;

    exportReportExcel(
      "Laporan Purchase Order",
      ["No", "No PO", "Tanggal", "Supplier", "Status", "Total"],
      summaryRows
    );
  }

  function handlePrint() {
    if (summaryRows.length === 0) return;

    printTable(
      ["No", "No PO", "Tanggal", "Supplier", "Status", "Total"],
      summaryRows
    );
  }

  // =====================================================
  // LOADING
  // =====================================================

  if (loading) {
    return (
      <div className="purchase-report flex min-h-[65vh] items-center justify-center">
        <div className="flex flex-col items-center">
          <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--erp-tone-281d30)] text-white shadow-xl">
            <span className="absolute inset-0 rounded-2xl border border-[var(--erp-tone-7a4e73)]/30" />
            <RefreshCw size={25} className="animate-spin" />
          </div>

          <p className="mt-4 text-sm font-semibold text-[var(--erp-arb-281d30)]">
            Memuat laporan purchase
          </p>

          <p className="mt-1 text-xs text-gray-400">
            Menyiapkan data transaksi...
          </p>
        </div>

        <PurchaseThemeStyles />
      </div>
    );
  }

  // =====================================================
  // PAGE
  // =====================================================

  return (
    <div className="purchase-report min-h-full space-y-6 pb-10">
      <PurchaseThemeStyles />

      {/* PREMIUM HERO */}

      <section className="relative overflow-hidden rounded-3xl bg-[var(--erp-tone-281d30)] px-6 py-7 shadow-[0_18px_50px_rgba(24,53,45,0.16)] md:px-8 md:py-8">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full border-[35px] border-white/5" />
        <div className="pointer-events-none absolute -bottom-28 right-24 h-48 w-48 rounded-full bg-[var(--erp-tone-7a4e73)]/20 blur-3xl" />

        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-white ring-1 ring-white/15 backdrop-blur-sm">
              <ReceiptText size={27} />
            </div>

            <div>
              <div className="mb-1 flex items-center gap-2">
                <span className="rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#BFDCD2]">
                  MGB ERP
                </span>
                <span className="text-xs text-white/40">/</span>
                <span className="text-xs font-medium text-white/55">
                  Procurement
                </span>
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">
                Laporan Purchase
              </h1>

              <p className="mt-1.5 max-w-2xl text-sm leading-6 text-white/60">
                Monitoring Purchase Order, supplier, detail barang,
                status, dan nilai pembelian secara terpusat.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-right backdrop-blur-sm sm:block">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/40">
                Purchase Ditampilkan
              </p>
              <p className="mt-1 text-lg font-bold text-white">
                {formatNumber(filteredData.length)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-card px-4 py-3 text-sm font-bold text-[var(--erp-arb-281d30)] shadow-lg transition hover:-translate-y-0.5 hover:bg-[var(--erp-panel-tone-f8f7f8)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw size={16} />
              Refresh
            </button>
          </div>
        </div>
      </section>

      {/* KPI */}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="group relative overflow-hidden rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="absolute right-0 top-0 h-24 w-24 rounded-full bg-[var(--erp-panel-tone-efedf0)] blur-2xl" />

          <div className="relative">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Total Purchase
                </p>
                <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--erp-arb-281d30)]">
                  {formatNumber(filteredData.length)}
                </p>
                <p className="mt-1 text-xs text-gray-400">
                  Purchase Order
                </p>
              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)] transition group-hover:scale-105">
                <ShoppingCart size={20} />
              </div>
            </div>

            <div className="mt-5 flex items-end justify-between border-t border-[var(--erp-tone-f0eef1)] pt-4">
              <div>
                <p className="text-[11px] text-gray-400">
                  Nilai pembelian
                </p>
                <p className="mt-1 text-sm font-bold text-[var(--erp-legacy-7a4e73)]">
                  {formatCurrency(totalPurchase)}
                </p>
              </div>
              <TrendingUp size={16} className="text-[var(--erp-legacy-7a4e73)]" />
            </div>
          </div>
        </div>

        <div className="group rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Draft
              </p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--erp-arb-281d30)]">
                {formatNumber(totalDraft)}
              </p>
              <p className="mt-1 text-xs text-gray-400">
                Belum disetujui
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
              <Clock3 size={20} />
            </div>
          </div>

          <div className="mt-5 border-t border-[var(--erp-tone-f0eef1)] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-gray-400">Status</span>
              <span className="rounded-full bg-slate-50 px-2.5 py-1 text-[10px] font-bold text-slate-500">
                DRAFT
              </span>
            </div>
          </div>
        </div>

        <div className="group rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Approved
              </p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--erp-arb-281d30)]">
                {formatNumber(totalApproved)}
              </p>
              <p className="mt-1 text-xs text-gray-400">
                Purchase disetujui
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <CheckCircle2 size={20} />
            </div>
          </div>

          <div className="mt-5 border-t border-[var(--erp-tone-f0eef1)] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-gray-400">Status</span>
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-600">
                APPROVED
              </span>
            </div>
          </div>
        </div>

        <div className="group rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Received
              </p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--erp-arb-281d30)]">
                {formatNumber(totalReceived)}
              </p>
              <p className="mt-1 text-xs text-gray-400">
                Barang sudah diterima
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 size={20} />
            </div>
          </div>

          <div className="mt-5 border-t border-[var(--erp-tone-f0eef1)] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-gray-400">Total Qty</span>
              <span className="font-bold text-[var(--erp-legacy-7a4e73)]">
                {formatNumber(totalItems)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* FILTER + EXPORT */}

      <section className="overflow-hidden rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card shadow-sm">
        <div className="border-b border-[var(--erp-tone-f0eef1)] px-5 py-5 md:px-6">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                <SlidersHorizontal size={18} />
              </div>

              <div>
                <h2 className="font-bold text-[var(--erp-arb-281d30)]">
                  Filter Laporan
                </h2>
                <p className="mt-0.5 text-xs text-gray-400">
                  Atur periode, status, dan pencarian purchase
                </p>
              </div>
            </div>

            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[var(--erp-tone-dad5de)] bg-[var(--erp-panel-tone-f4f3f5)] px-3 py-1.5 text-xs font-bold text-[var(--erp-arb-59436a)]">
              <CalendarDays size={14} />
              Periode: {dateFilterLabel}
            </div>
          </div>

          {/* DATE PRESET */}

          <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-gradient-to-br from-[#F8FCF9] to-white p-4 md:p-5">
            <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <CalendarRange size={16} className="text-[var(--erp-legacy-7a4e73)]" />
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--erp-arb-473b50)]">
                  Periode Laporan
                </p>
              </div>

              <p className="text-[11px] text-gray-400">
                Default menampilkan transaksi hari ini
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                {
                  id: "TODAY" as const,
                  label: "Hari Ini",
                  icon: <CalendarDays size={14} />,
                },
                {
                  id: "LAST_7_DAYS" as const,
                  label: "7 Hari Terakhir",
                  icon: <Clock3 size={14} />,
                },
                {
                  id: "THIS_MONTH" as const,
                  label: "Bulan Ini",
                  icon: <CalendarRange size={14} />,
                },
                {
                  id: "ALL" as const,
                  label: "Semua Tanggal",
                  icon: <ClipboardList size={14} />,
                },
              ].map((preset) => {
                const active = datePreset === preset.id;

                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyDatePreset(preset.id)}
                    className={`
                      inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition
                      ${
                        active
                          ? "border-[var(--erp-tone-493956)] bg-[var(--erp-tone-281d30)] text-white shadow-md shadow-[var(--erp-arb-281d30)]/15"
                          : "border-[var(--erp-tone-e3e0e6)] bg-card text-[var(--erp-arb-6e586b)] hover:border-[#91B9A7] hover:bg-[var(--erp-panel-tone-f4f2f5)]"
                      }
                    `}
                  >
                    {preset.icon}
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="my-4 border-t border-dashed border-[var(--erp-tone-e3e0e6)]" />

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-2 flex items-center gap-2 text-xs font-bold text-[var(--erp-arb-473b50)]">
                  <CalendarDays size={14} className="text-[var(--erp-legacy-7a4e73)]" />
                  Dari Tanggal
                </label>

                <input
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(e) => handleStartDateChange(e.target.value)}
                  className="h-12 w-full rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-4 text-sm font-semibold text-[var(--erp-arb-473b50)] outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                />
              </div>

              <div>
                <label className="mb-2 flex items-center gap-2 text-xs font-bold text-[var(--erp-arb-473b50)]">
                  <CalendarDays size={14} className="text-[var(--erp-legacy-7a4e73)]" />
                  Sampai Tanggal
                </label>

                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => handleEndDateChange(e.target.value)}
                  className="h-12 w-full rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-4 text-sm font-semibold text-[var(--erp-arb-473b50)] outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] leading-5 text-gray-400">
                Pilih tanggal mulai dan tanggal akhir untuk melihat
                laporan pada periode tertentu.
              </p>

              <button
                type="button"
                onClick={() => applyDatePreset("TODAY")}
                className="inline-flex shrink-0 items-center gap-1.5 text-xs font-bold text-[var(--erp-legacy-7a4e73)] transition hover:text-[var(--erp-arb-281d30)]"
              >
                <RotateCcw size={13} />
                Kembali ke Hari Ini
              </button>
            </div>
          </div>

          {/* SEARCH + STATUS */}

          <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(220px,0.6fr)]">
            <div>
              <label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--erp-arb-473b50)]">
                <Search size={15} className="text-[var(--erp-legacy-7a4e73)]" />
                Pencarian
              </label>

              <div className="relative">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari No PO, supplier, kode atau nama barang..."
                  className="h-12 w-full rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-[#FBFBFB] pl-11 pr-11 text-sm font-medium text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/5"
                />

                <Search
                  size={17}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
                />

                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-gray-400 transition hover:bg-[var(--erp-panel-tone-efedf0)] hover:text-[var(--erp-legacy-7a4e73)]"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--erp-arb-473b50)]">
                <Filter size={15} className="text-[var(--erp-legacy-7a4e73)]" />
                Status Purchase
              </label>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-12 w-full rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-[#FBFBFB] px-4 text-sm font-semibold text-gray-700 outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/5"
              >
                <option value="ALL">Semua Status</option>
                <option value="DRAFT">Draft</option>
                <option value="APPROVED">Approved</option>
                <option value="RECEIVED">Received</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
          </div>

          {/* EXPORT BUTTONS */}

          <div className="mt-5 flex flex-col gap-3 border-t border-[var(--erp-tone-f0eef1)] pt-5 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--erp-arb-473b50)]">
                Export Laporan
              </p>
              <p className="mt-1 text-[11px] text-gray-400">
                Hasil export mengikuti filter yang sedang aktif.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleWhatsApp}
                disabled={filteredData.length === 0}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#20BD5B] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40"
                title="Kirim hasil filter ke WhatsApp"
              >
                <MessageCircle size={17} />
                WhatsApp
              </button>

              <button
                type="button"
                onClick={handleCopyWhatsApp}
                disabled={filteredData.length === 0}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-4 text-sm font-bold text-[var(--erp-arb-473b50)] shadow-sm transition hover:-translate-y-0.5 hover:bg-[var(--erp-panel-tone-f7f6f7)] disabled:cursor-not-allowed disabled:opacity-40"
                title="Salin pesan WhatsApp"
              >
                {copied ? <Check size={17} /> : <Copy size={17} />}
                {copied ? "Tersalin" : "Salin"}
              </button>

              <button
                type="button"
                onClick={handleExportPdf}
                disabled={purchaseRows.length === 0}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-281d30)] px-4 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[var(--erp-tone-382a43)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <FileDown size={17} />
                PDF
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                disabled={summaryRows.length === 0}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-4 text-sm font-bold text-[var(--erp-arb-473b50)] transition hover:-translate-y-0.5 hover:bg-[var(--erp-panel-tone-f7f6f7)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <FileSpreadsheet size={17} />
                Excel
              </button>

              <button
                type="button"
                onClick={handlePrint}
                disabled={summaryRows.length === 0}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-4 text-sm font-bold text-[var(--erp-arb-473b50)] transition hover:-translate-y-0.5 hover:bg-[var(--erp-panel-tone-f7f6f7)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Printer size={17} />
                Print
              </button>
            </div>
          </div>

          {/* FILTER INFO */}

          <div className="mt-5 flex flex-col gap-3 border-t border-[var(--erp-tone-f0eef1)] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
              <span>Menampilkan</span>

              <span className="rounded-full bg-[var(--erp-panel-tone-efedf0)] px-2.5 py-1 font-bold text-[var(--erp-legacy-7a4e73)]">
                {formatNumber(filteredData.length)}
              </span>

              <span>dari {formatNumber(data.length)} purchase</span>

              <span className="hidden text-gray-300 sm:inline">•</span>

              <span>
                {formatNumber(totalJenisBarang)} detail barang
              </span>
            </div>

            <button
              type="button"
              onClick={resetFilter}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--erp-legacy-7a4e73)] transition hover:text-[var(--erp-arb-281d30)]"
            >
              <RotateCcw size={13} />
              Reset Filter
            </button>
          </div>
        </div>
      </section>

      {/* PURCHASE LIST */}

      <section className="overflow-hidden rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b border-[var(--erp-tone-e9e7ea)] px-5 py-5 md:flex-row md:items-center md:justify-between md:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
              <FileText size={18} />
            </div>

            <div>
              <h2 className="font-bold text-[var(--erp-arb-281d30)]">
                Daftar Purchase Order
              </h2>
              <p className="mt-0.5 text-xs text-gray-400">
                Purchase Order beserta detail barang
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f9f8fa)] px-3 py-1.5 text-xs font-bold text-[var(--erp-legacy-7a4e73)]">
              {formatNumber(filteredData.length)} PO
            </span>
            <span className="rounded-full border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f9f8fa)] px-3 py-1.5 text-xs font-bold text-gray-500">
              {formatNumber(totalItems)} Qty
            </span>
          </div>
        </div>

        {filteredData.length === 0 ? (
          <div className="px-5 py-20 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
              <FileText size={27} />
            </div>

            <p className="mt-4 font-bold text-[var(--erp-arb-281d30)]">
              Tidak ada data purchase
            </p>

            <p className="mt-1 text-sm text-gray-400">
              Tidak ditemukan transaksi pada periode atau filter ini.
            </p>

            <button
              type="button"
              onClick={resetFilter}
              className="mt-5 rounded-xl bg-[var(--erp-tone-281d30)] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[var(--erp-tone-382a43)]"
            >
              Kembali ke Hari Ini
            </button>
          </div>
        ) : (
          <div>
            {filteredData.map((item, index) => (
              <article
                key={item.id}
                className="border-b border-[var(--erp-tone-e9e7ea)] last:border-b-0"
              >
                {/* PO HEADER */}

                <div className="bg-card px-5 py-5 transition hover:bg-[#FCFDFC] md:px-6">
                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-[48px_minmax(220px,1.35fr)_160px_minmax(200px,1fr)_150px_200px] lg:items-center">
                    <div className="hidden lg:block">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f6f5f6)] text-xs font-bold text-gray-400">
                        {String(index + 1).padStart(2, "0")}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-tone-281d30)] text-white shadow-sm">
                        <ShoppingCart size={18} />
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate font-bold text-[var(--erp-arb-281d30)]">
                            {item.number ?? "-"}
                          </p>
                          <ChevronRight size={13} className="text-gray-300" />
                        </div>

                        <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wider text-gray-400">
                          Purchase Order
                        </p>
                      </div>
                    </div>

                    <div>
                      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        Tanggal
                      </p>
                      <p className="text-sm font-semibold text-[var(--erp-arb-473b50)]">
                        {formatDateLong(item.date)}
                      </p>
                    </div>

                    <div>
                      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        Supplier
                      </p>
                      <p className="truncate font-bold text-[var(--erp-arb-281d30)]">
                        {item.supplier ?? "-"}
                      </p>
                    </div>

                    <div>
                      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400 lg:text-center">
                        Status
                      </p>
                      <div className="lg:text-center">
                        <span
                          className={`
                            inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold
                            ${getStatusClass(item.status)}
                          `}
                        >
                          {getStatusIcon(item.status)}
                          {getStatusLabel(item.status)}
                        </span>
                      </div>
                    </div>

                    <div className="lg:text-right">
                      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        Total PO
                      </p>
                      <p className="text-lg font-bold tracking-tight text-[var(--erp-legacy-7a4e73)]">
                        {formatCurrency(item.total)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* DETAIL */}

                <div className="bg-[var(--erp-panel-tone-f9f8f9)] px-5 pb-5 md:px-6">
                  <div className="overflow-hidden rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card">
                    <div className="flex flex-col gap-3 border-b border-[var(--erp-tone-e9e7ea)] bg-[var(--erp-panel-tone-faf9fb)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                          <Package size={15} />
                        </div>

                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-[var(--erp-arb-473b50)]">
                            Detail Barang
                          </p>
                          <p className="mt-0.5 text-[11px] text-gray-400">
                            Item pada purchase order
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[var(--erp-panel-tone-efedf0)] px-2.5 py-1 text-[10px] font-bold text-[var(--erp-legacy-7a4e73)]">
                          {item.items?.length ?? 0} jenis
                        </span>

                        <span className="rounded-full bg-card px-2.5 py-1 text-[10px] font-bold text-gray-500 ring-1 ring-[var(--erp-tone-e3e0e6)]">
                          {formatNumber(
                            (item.items ?? []).reduce(
                              (sum, row) => sum + Number(row.qty ?? 0),
                              0
                            )
                          )}{" "}
                          qty
                        </span>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="min-w-[900px] w-full text-sm">
                        <thead>
                          <tr className="border-b border-[var(--erp-tone-e9e7ea)] bg-card">
                            <th className="w-14 px-4 py-3.5 text-center text-[10px] font-bold uppercase tracking-wider text-gray-400">
                              No
                            </th>
                            <th className="px-4 py-3.5 text-left text-[10px] font-bold uppercase tracking-wider text-gray-400">
                              Kode Barang
                            </th>
                            <th className="px-4 py-3.5 text-left text-[10px] font-bold uppercase tracking-wider text-gray-400">
                              Nama Barang
                            </th>
                            <th className="px-4 py-3.5 text-center text-[10px] font-bold uppercase tracking-wider text-gray-400">
                              Satuan
                            </th>
                            <th className="px-4 py-3.5 text-right text-[10px] font-bold uppercase tracking-wider text-gray-400">
                              Qty
                            </th>
                            <th className="px-4 py-3.5 text-right text-[10px] font-bold uppercase tracking-wider text-gray-400">
                              Harga
                            </th>
                            <th className="px-4 py-3.5 text-right text-[10px] font-bold uppercase tracking-wider text-gray-400">
                              Subtotal
                            </th>
                          </tr>
                        </thead>

                        <tbody>
                          {!item.items || item.items.length === 0 ? (
                            <tr>
                              <td
                                colSpan={7}
                                className="px-4 py-8 text-center text-sm text-gray-400"
                              >
                                Tidak ada detail barang
                              </td>
                            </tr>
                          ) : (
                            item.items.map((barang, barangIndex) => (
                              <tr
                                key={barang.id}
                                className="border-b border-[var(--erp-tone-f0eef1)] transition last:border-b-0 hover:bg-[#FBFBFB]"
                              >
                                <td className="px-4 py-3.5 text-center text-xs font-medium text-gray-400">
                                  {String(barangIndex + 1).padStart(2, "0")}
                                </td>

                                <td className="px-4 py-3.5">
                                  <span className="inline-flex rounded-lg border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f6f4f7)] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[var(--erp-legacy-7a4e73)]">
                                    {barang.kode ?? "-"}
                                  </span>
                                </td>

                                <td className="px-4 py-3.5">
                                  <p className="font-semibold text-[var(--erp-arb-281d30)]">
                                    {barang.nama ?? "-"}
                                  </p>
                                </td>

                                <td className="px-4 py-3.5 text-center">
                                  <span className="text-xs font-medium text-gray-500">
                                    {barang.satuan ?? "-"}
                                  </span>
                                </td>

                                <td className="px-4 py-3.5 text-right">
                                  <span className="font-bold text-[var(--erp-arb-473b50)]">
                                    {formatNumber(barang.qty)}
                                  </span>
                                </td>

                                <td className="whitespace-nowrap px-4 py-3.5 text-right text-xs font-medium text-gray-600">
                                  {formatCurrency(barang.harga)}
                                </td>

                                <td className="whitespace-nowrap px-4 py-3.5 text-right">
                                  <span className="font-bold text-[var(--erp-legacy-7a4e73)]">
                                    {formatCurrency(barang.subtotal)}
                                  </span>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    {item.items && item.items.length > 0 && (
                      <div className="flex flex-col gap-3 border-t border-[var(--erp-tone-e9e7ea)] bg-[var(--erp-panel-tone-f9f8fa)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="text-xs text-gray-500">
                          <span className="font-semibold text-[var(--erp-arb-473b50)]">
                            {item.items.length}
                          </span>{" "}
                          jenis barang dalam PO ini
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-xs text-gray-400">
                            Total PO
                          </span>
                          <span className="text-sm font-bold text-[var(--erp-legacy-7a4e73)]">
                            {formatCurrency(item.total)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* FOOTER */}

        <div className="border-t border-[var(--erp-tone-e9e7ea)] bg-[var(--erp-panel-tone-f7f6f7)] px-5 py-5 md:px-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Purchase
              </p>
              <p className="mt-1 text-sm font-bold text-[var(--erp-arb-473b50)]">
                {formatNumber(filteredData.length)} PO
              </p>
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Total Quantity
              </p>
              <p className="mt-1 text-sm font-bold text-[var(--erp-arb-473b50)]">
                {formatNumber(totalItems)} Qty
              </p>
            </div>

            <div className="sm:text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Total Purchase
              </p>
              <p className="mt-1 text-lg font-bold tracking-tight text-[var(--erp-legacy-7a4e73)]">
                {formatCurrency(totalPurchase)}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

// =====================================================
// THEME STYLES
// =====================================================

function PurchaseThemeStyles() {
  return (
    <style jsx global>{`
      /*
       * Dark mode:
       * 1. Mengikuti html.dark jika aplikasi menggunakan class theme.
       * 2. Mengikuti preferensi browser/OS jika tidak ada pilihan
       *    tema eksplisit pada elemen html.
       */

      html.dark .purchase-report,
      @media (prefers-color-scheme: dark) {
        html:not(.light):not([data-theme="light"]) .purchase-report {
          color-scheme: dark;
        }
      }

      html.dark .purchase-report {
        color-scheme: dark;
      }

      @media (prefers-color-scheme: dark) {
        html:not(.light):not([data-theme="light"]) .purchase-report {
          color-scheme: dark;
        }
      }

      html.dark .purchase-report,
      @media (prefers-color-scheme: dark) {
        html:not(.light):not([data-theme="light"]) .purchase-report {
          --purchase-surface: var(--erp-legacy-1d1722);
          --purchase-surface-soft: var(--erp-legacy-251d2b);
          --purchase-surface-muted: var(--erp-legacy-2e2535);
          --purchase-border: var(--erp-legacy-3c3144);
          --purchase-text: var(--erp-legacy-e8e5eb);
          --purchase-text-secondary: #b1c8bc;
          --purchase-text-muted: #8da99a;
          --purchase-accent: #8bc5a8;
        }
      }

      html.dark .purchase-report {
        --purchase-surface: var(--erp-legacy-1d1722);
        --purchase-surface-soft: var(--erp-legacy-251d2b);
        --purchase-surface-muted: var(--erp-legacy-2e2535);
        --purchase-border: var(--erp-legacy-3c3144);
        --purchase-text: var(--erp-legacy-e8e5eb);
        --purchase-text-secondary: #b1c8bc;
        --purchase-text-muted: #8da99a;
        --purchase-accent: #8bc5a8;
      }

      @media (prefers-color-scheme: dark) {
        html:not(.light):not([data-theme="light"]) .purchase-report {
          --purchase-surface: var(--erp-legacy-1d1722);
          --purchase-surface-soft: var(--erp-legacy-251d2b);
          --purchase-surface-muted: var(--erp-legacy-2e2535);
          --purchase-border: var(--erp-legacy-3c3144);
          --purchase-text: var(--erp-legacy-e8e5eb);
          --purchase-text-secondary: #b1c8bc;
          --purchase-text-muted: #8da99a;
          --purchase-accent: #8bc5a8;
        }
      }

      /* Panel dan kartu putih */
      html.dark .purchase-report [class*="bg-card"],
      html.dark .purchase-report [class*="bg-[#FA"],
      html.dark .purchase-report [class*="bg-[#FC"],
      html.dark .purchase-report [class*="bg-[#F9"],
      html.dark .purchase-report [class*="bg-[#F8"],
      html.dark .purchase-report [class*="bg-[#F7"],
      html.dark .purchase-report [class*="bg-[#F5"],
      html.dark .purchase-report [class*="bg-[#F4"],
      html.dark .purchase-report [class*="bg-[#F3"] {
        background-color: var(--purchase-surface) !important;
      }

      /* Area emerald muda */
      html.dark .purchase-report [class*="bg-[#EAF"],
      html.dark .purchase-report [class*="bg-[#F0"],
      html.dark .purchase-report [class*="bg-[#F3F8"],
      html.dark .purchase-report [class*="bg-[#F5F8"] {
        background-color: var(--purchase-surface-muted) !important;
      }

      /* Border */
      html.dark .purchase-report [class*="border-[#"],
      html.dark .purchase-report [class*="border-white"] {
        border-color: var(--purchase-border) !important;
      }

      /* Teks warna brand */
      html.dark .purchase-report [class*="text-[#183"],
      html.dark .purchase-report [class*="text-[#355"],
      html.dark .purchase-report [class*="text-[#397"],
      html.dark .purchase-report [class*="text-[#497"],
      html.dark .purchase-report [class*="text-[#557"] {
        color: var(--purchase-accent) !important;
      }

      /* Teks abu-abu */
      html.dark .purchase-report [class*="text-gray-700"],
      html.dark .purchase-report [class*="text-gray-600"],
      html.dark .purchase-report [class*="text-gray-500"],
      html.dark .purchase-report [class*="text-gray-400"] {
        color: var(--purchase-text-muted) !important;
      }

      /* Input, select, dan area pencarian */
      html.dark .purchase-report input,
      html.dark .purchase-report select {
        color-scheme: dark;
        background-color: var(--erp-legacy-221b28) !important;
        color: var(--purchase-text) !important;
        border-color: var(--purchase-border) !important;
      }

      html.dark .purchase-report input::placeholder {
        color: #829b8e !important;
      }

      html.dark .purchase-report option {
        background: var(--erp-legacy-221b28);
        color: var(--erp-legacy-e8e5eb);
      }

      /* Tabel */
      html.dark .purchase-report table {
        color: var(--purchase-text);
      }

      html.dark .purchase-report tbody tr:hover {
        background-color: var(--erp-legacy-292031) !important;
      }

      html.dark .purchase-report thead tr {
        background-color: var(--erp-legacy-251d2b) !important;
      }

      /* Garis pemisah */
      html.dark .purchase-report [class*="border-t"],
      html.dark .purchase-report [class*="border-b"] {
        border-color: var(--purchase-border);
      }

      /* Hover tombol netral */
      html.dark .purchase-report button[class*="bg-card"]:hover {
        background-color: var(--erp-legacy-392e41) !important;
      }

      html.dark .purchase-report button[class*="hover:bg-[#F"] {
        --tw-bg-opacity: 1;
      }

      /* Badge dan status tetap memiliki pembeda warna */
      html.dark .purchase-report .bg-blue-50 {
        background-color: #1d3550 !important;
      }

      html.dark .purchase-report .text-blue-600,
      html.dark .purchase-report .text-blue-700 {
        color: #9bc7f5 !important;
      }

      html.dark .purchase-report .bg-emerald-50 {
        background-color: var(--erp-legacy-2c2035) !important;
      }

      html.dark .purchase-report .text-emerald-600,
      html.dark .purchase-report .text-emerald-700 {
        color: #8dd7ae !important;
      }

      html.dark .purchase-report .bg-red-50 {
        background-color: #472626 !important;
      }

      html.dark .purchase-report .text-red-700 {
        color: #ffaaaa !important;
      }

      html.dark .purchase-report .bg-slate-50,
      html.dark .purchase-report .bg-slate-100 {
        background-color: var(--erp-legacy-312c35) !important;
      }

      html.dark .purchase-report .text-slate-500,
      html.dark .purchase-report .text-slate-600 {
        color: #bdcbc3 !important;
      }

      /* Tema browser/OS tanpa tema eksplisit */
      @media (prefers-color-scheme: dark) {
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="bg-card"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="bg-[#FA"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="bg-[#FC"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="bg-[#F9"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="bg-[#F8"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="bg-[#F7"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="bg-[#F5"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="bg-[#F4"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="bg-[#F3"] {
          background-color: var(--purchase-surface) !important;
        }

        html:not(.light):not([data-theme="light"]) .purchase-report [class*="bg-[#EAF"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="bg-[#F0"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="bg-[#F3F8"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="bg-[#F5F8"] {
          background-color: var(--purchase-surface-muted) !important;
        }

        html:not(.light):not([data-theme="light"]) .purchase-report [class*="border-[#"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="border-white"] {
          border-color: var(--purchase-border) !important;
        }

        html:not(.light):not([data-theme="light"]) .purchase-report [class*="text-[#183"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="text-[#355"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="text-[#397"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="text-[#497"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="text-[#557"] {
          color: var(--purchase-accent) !important;
        }

        html:not(.light):not([data-theme="light"]) .purchase-report [class*="text-gray-700"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="text-gray-600"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="text-gray-500"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="text-gray-400"] {
          color: var(--purchase-text-muted) !important;
        }

        html:not(.light):not([data-theme="light"]) .purchase-report input,
        html:not(.light):not([data-theme="light"]) .purchase-report select {
          color-scheme: dark;
          background-color: var(--erp-legacy-221b28) !important;
          color: var(--purchase-text) !important;
          border-color: var(--purchase-border) !important;
        }

        html:not(.light):not([data-theme="light"]) .purchase-report input::placeholder {
          color: #829b8e !important;
        }

        html:not(.light):not([data-theme="light"]) .purchase-report option {
          background: var(--erp-legacy-221b28);
          color: var(--erp-legacy-e8e5eb);
        }

        html:not(.light):not([data-theme="light"]) .purchase-report tbody tr:hover {
          background-color: var(--erp-legacy-292031) !important;
        }

        html:not(.light):not([data-theme="light"]) .purchase-report thead tr {
          background-color: var(--erp-legacy-251d2b) !important;
        }

        html:not(.light):not([data-theme="light"]) .purchase-report [class*="border-t"],
        html:not(.light):not([data-theme="light"]) .purchase-report [class*="border-b"] {
          border-color: var(--purchase-border);
        }

        html:not(.light):not([data-theme="light"]) .purchase-report .bg-blue-50 {
          background-color: #1d3550 !important;
        }

        html:not(.light):not([data-theme="light"]) .purchase-report .text-blue-600,
        html:not(.light):not([data-theme="light"]) .purchase-report .text-blue-700 {
          color: #9bc7f5 !important;
        }

        html:not(.light):not([data-theme="light"]) .purchase-report .bg-emerald-50 {
          background-color: var(--erp-legacy-2c2035) !important;
        }

        html:not(.light):not([data-theme="light"]) .purchase-report .text-emerald-600,
        html:not(.light):not([data-theme="light"]) .purchase-report .text-emerald-700 {
          color: #8dd7ae !important;
        }

        html:not(.light):not([data-theme="light"]) .purchase-report .bg-red-50 {
          background-color: #472626 !important;
        }

        html:not(.light):not([data-theme="light"]) .purchase-report .text-red-700 {
          color: #ffaaaa !important;
        }

        html:not(.light):not([data-theme="light"]) .purchase-report .bg-slate-50,
        html:not(.light):not([data-theme="light"]) .purchase-report .bg-slate-100 {
          background-color: var(--erp-legacy-312c35) !important;
        }

        html:not(.light):not([data-theme="light"]) .purchase-report .text-slate-500,
        html:not(.light):not([data-theme="light"]) .purchase-report .text-slate-600 {
          color: #bdcbc3 !important;
        }
      }
    `}</style>
  );
}
