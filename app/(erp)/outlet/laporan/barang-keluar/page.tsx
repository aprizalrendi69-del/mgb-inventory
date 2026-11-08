
"use client";

import {
  Activity,
  ArrowDown,
  ArrowDownCircle,
  Boxes,
  CalendarDays,
  ClipboardMinus,
  Factory,
  FileDown,
  Filter,
  PackageMinus,
  RefreshCw,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Truck,
  X,
} from "lucide-react";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

// =====================================================
// TYPES
// =====================================================

type Outlet = {
  id: number;
  code: string;
  name: string;
};

type ReportRow = {
  id: string;
  date: string;
  number: string;
  outletId: number | null;
  outletCode: string;
  outletName: string;
  source: string;
  sourceLabel: string;
  type: string;
  typeLabel: string;
  barangId: number;
  barangCode: string;
  barcode: string | null;
  barangName: string;
  unit: string;
  qtyOut: number;
  unitCost: number;
  totalCost: number;
  referenceId: number | null;
  reference: string | null;
  status: string | null;
  userName: string | null;
  note: string | null;
};

type Summary = {
  totalTransactions: number;
  totalQtyOut: number;
  totalCost: number;
  barangKeluar: number;
  pos: number;
  manufacture: number;
  transfer: number;
  stockOpname: number;
  adjustment: number;
};

// =====================================================
// HELPERS
// =====================================================

function formatNumber(
  value: number,
  maximumFractionDigits = 3
) {
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  }).format(
    Number.isFinite(value) ? value : 0
  );
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(
    Number.isFinite(value) ? value : 0
  );
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function getToday() {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function getMonthStart() {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    "01",
  ].join("-");
}

function formatPeriod(from: string, to: string) {
  const format = (value: string) => {
    if (!value) return "-";

    const date = new Date(`${value}T00:00:00`);

    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(date);
  };

  return `${format(from)} - ${format(to)}`;
}

function emptySummary(): Summary {
  return {
    totalTransactions: 0,
    totalQtyOut: 0,
    totalCost: 0,
    barangKeluar: 0,
    pos: 0,
    manufacture: 0,
    transfer: 0,
    stockOpname: 0,
    adjustment: 0,
  };
}

// =====================================================
// SOURCE CONFIG
// =====================================================

const SOURCE_OPTIONS = [
  { value: "", label: "Semua Sumber" },
  { value: "BARANG_KELUAR", label: "Barang Keluar" },
  { value: "POS", label: "POS / BOM" },
  { value: "MANUFACTURE", label: "Manufacture" },
  { value: "TRANSFER", label: "Transfer Outlet" },
  { value: "STOCK_OPNAME", label: "Stock Opname" },
  { value: "ADJUSTMENT", label: "Adjustment MINUS" },
];

// =====================================================
// BADGE
// =====================================================

function SourceBadge({
  source,
  label,
}: {
  source: string;
  label: string;
}) {
  const base =
    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap";

  const config: Record<
    string,
    { className: string; icon: React.ReactNode }
  > = {
    BARANG_KELUAR: {
      className:
        "border-emerald-200 bg-emerald-50 text-emerald-700",
      icon: <PackageMinus size={12} />,
    },
    POS: {
      className:
        "border-blue-200 bg-blue-50 text-blue-700",
      icon: <ShoppingCart size={12} />,
    },
    MANUFACTURE: {
      className:
        "border-purple-200 bg-purple-50 text-purple-700",
      icon: <Factory size={12} />,
    },
    TRANSFER: {
      className:
        "border-orange-200 bg-orange-50 text-orange-700",
      icon: <Truck size={12} />,
    },
    STOCK_OPNAME: {
      className:
        "border-red-200 bg-red-50 text-red-700",
      icon: <ClipboardMinus size={12} />,
    },
    ADJUSTMENT: {
      className:
        "border-rose-200 bg-rose-50 text-rose-700",
      icon: <SlidersHorizontal size={12} />,
    },
  };

  const selected = config[source];

  return (
    <span
      className={`${base} ${
        selected?.className ??
        "border-slate-200 bg-slate-50 text-slate-700"
      }`}
    >
      {selected?.icon}
      {label}
    </span>
  );
}

// =====================================================
// SUMMARY CARD
// =====================================================

function SummaryCard({
  title,
  value,
  icon,
  description,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
  description: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="absolute -right-7 -top-7 h-20 w-20 rounded-full bg-emerald-50" />

      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
            {title}
          </p>

          <p className="mt-2 break-words text-xl font-black tracking-tight text-slate-900">
            {value}
          </p>

          <p className="mt-1 text-xs font-medium text-slate-500">
            {description}
          </p>
        </div>

        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
          {icon}
        </div>
      </div>
    </div>
  );
}

// =====================================================
// PAGE
// =====================================================

export default function BarangKeluarOutletPage() {
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [summary, setSummary] = useState<Summary>(emptySummary());

  const [role, setRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  const [outletId, setOutletId] = useState("");
  const [source, setSource] = useState("");

  const [dateFrom, setDateFrom] = useState(getMonthStart());
  const [dateTo, setDateTo] = useState(getToday());

  const [showFilters, setShowFilters] = useState(false);

  // ===================================================
  // FETCH ALL DATA
  // ===================================================

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams();

      if (search) params.set("search", search);
      if (outletId) params.set("outletId", outletId);
      if (source) params.set("source", source);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);

      const response = await fetch(
        `/api/outlet/laporan/barang-keluar?${params.toString()}`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const json = await response.json();

      if (!response.ok || !json?.success) {
        throw new Error(
          json?.message || "Gagal mengambil laporan"
        );
      }

      setRows(
        Array.isArray(json.data) ? json.data : []
      );

      setOutlets(
        Array.isArray(json.outlets) ? json.outlets : []
      );

      setSummary({
        ...emptySummary(),
        ...(json.summary || {}),
      });

      setRole(String(json?.user?.role || ""));
    } catch (err: any) {
      console.error(err);

      setError(
        err?.message || "Gagal mengambil laporan barang keluar"
      );

      setRows([]);
      setSummary(emptySummary());
    } finally {
      setLoading(false);
    }
  }, [search, outletId, source, dateFrom, dateTo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ===================================================
  // SEARCH
  // ===================================================

  function submitSearch() {
    setSearch(searchInput.trim());
  }

  function clearSearch() {
    setSearchInput("");
    setSearch("");
  }

  // ===================================================
  // RESET FILTER
  // ===================================================

  function resetFilters() {
    setSearchInput("");
    setSearch("");
    setOutletId("");
    setSource("");
    setDateFrom(getMonthStart());
    setDateTo(getToday());
  }

  // ===================================================
  // FILTER COUNT
  // ===================================================

  const activeFilterCount = useMemo(() => {
    let count = 0;

    if (outletId) count++;
    if (source) count++;
    if (dateFrom) count++;
    if (dateTo) count++;
    if (search) count++;

    return count;
  }, [outletId, source, dateFrom, dateTo, search]);

  // ===================================================
  // PDF EXPORT
  // ===================================================

  async function exportPDF() {
    if (loading || exporting || rows.length === 0) return;

    try {
      setExporting(true);

      const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      const pageWidth = doc.internal.pageSize.getWidth();

      const left = 13;
      const right = pageWidth - 13;

      // HEADER
      doc.setFillColor(15, 39, 67);
      doc.rect(0, 0, pageWidth, 37, "F");

      doc.setFillColor(16, 150, 105);
      doc.rect(0, 37, pageWidth, 2, "F");

      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(17);

      doc.text("MGB ERP", left, 13);

      doc.setFontSize(12);
      doc.text("LAPORAN SEMUA BARANG KELUAR OUTLET", left, 22);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);

      doc.text(
        "Unified Stock Out Ledger",
        left,
        29
      );

      doc.setFontSize(8);
      doc.text(
        `Dicetak: ${new Date().toLocaleString("id-ID")}`,
        right,
        13,
        { align: "right" }
      );

      doc.text(
        `Periode: ${formatPeriod(dateFrom, dateTo)}`,
        right,
        20,
        { align: "right" }
      );

      doc.text(
        `Outlet: ${
          outletId
            ? outlets.find((item) => String(item.id) === outletId)?.name || "-"
            : "Semua Outlet"
        }`,
        right,
        27,
        { align: "right" }
      );

      // SUMMARY
      const summaryY = 47;
      const gap = 4;
      const cardWidth = (pageWidth - 26 - gap * 2) / 3;
      const cardHeight = 20;

      const pdfCards = [
        {
          title: "TOTAL TRANSAKSI",
          value: formatNumber(summary.totalTransactions, 0),
        },
        {
          title: "TOTAL QTY KELUAR",
          value: formatNumber(summary.totalQtyOut),
        },
        {
          title: "TOTAL COST",
          value: formatCurrency(summary.totalCost),
        },
      ];

      pdfCards.forEach((card, index) => {
        const x = left + index * (cardWidth + gap);

        doc.setDrawColor(220, 228, 235);
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(
          x,
          summaryY,
          cardWidth,
          cardHeight,
          2,
          2,
          "FD"
        );

        doc.setTextColor(100, 116, 139);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.text(card.title, x + 4, summaryY + 7);

        doc.setTextColor(15, 39, 67);
        doc.setFontSize(12);
        doc.text(card.value, x + 4, summaryY + 15);
      });

      // SOURCE SUMMARY
      const sourceY = summaryY + cardHeight + 8;

      doc.setTextColor(15, 39, 67);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text("RINGKASAN SUMBER TRANSAKSI", left, sourceY);

      const sourceSummary = [
        ["Barang Keluar", summary.barangKeluar],
        ["POS / BOM", summary.pos],
        ["Manufacture", summary.manufacture],
        ["Transfer", summary.transfer],
        ["Stock Opname", summary.stockOpname],
        ["Adjustment", summary.adjustment],
      ];

      const sourceWidth = (pageWidth - 26) / 6;

      sourceSummary.forEach(([label, value], index) => {
        const x = left + index * sourceWidth;

        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(
          x,
          sourceY + 4,
          sourceWidth - 2,
          13,
          1.5,
          1.5,
          "S"
        );

        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(100, 116, 139);
        doc.text(String(label), x + 2, sourceY + 9);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.setTextColor(15, 39, 67);
        doc.text(
          formatNumber(Number(value), 0),
          x + 2,
          sourceY + 14.5
        );
      });

      // DETAIL TABLE
      const tableRows = rows.map((row, index) => [
        String(index + 1),
        formatDate(row.date),
        row.number || "-",
        `${row.outletName}\n${row.outletCode}`,
        row.sourceLabel,
        `${row.barangName}\n${row.barangCode}`,
        `${formatNumber(row.qtyOut)} ${row.unit}`,
        formatCurrency(row.unitCost),
        formatCurrency(row.totalCost),
        row.note || "-",
      ]);

      autoTable(doc, {
        startY: sourceY + 23,

        head: [[
          "No",
          "Tanggal",
          "No. Transaksi",
          "Outlet",
          "Sumber",
          "Barang",
          "Qty Keluar",
          "Unit Cost",
          "Total Cost",
          "Keterangan",
        ]],

        body: tableRows,

        theme: "grid",

        margin: {
          left,
          right: 13,
          top: 12,
          bottom: 16,
        },

        styles: {
          font: "helvetica",
          fontSize: 7,
          cellPadding: 2.5,
          textColor: [51, 65, 85],
          lineColor: [226, 232, 240],
          lineWidth: 0.15,
          valign: "middle",
          overflow: "linebreak",
        },

        headStyles: {
          fillColor: [15, 39, 67],
          textColor: [255, 255, 255],
          fontStyle: "bold",
          fontSize: 7,
          halign: "center",
        },

        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },

        columnStyles: {
          0: { cellWidth: 9, halign: "center" },
          1: { cellWidth: 27 },
          2: { cellWidth: 31 },
          3: { cellWidth: 31 },
          4: { cellWidth: 26 },
          5: { cellWidth: 38 },
          6: { cellWidth: 24, halign: "right" },
          7: { cellWidth: 27, halign: "right" },
          8: { cellWidth: 29, halign: "right" },
          9: { cellWidth: "auto" },
        },

        didDrawPage: () => {
          const pageHeight = doc.internal.pageSize.getHeight();

          doc.setDrawColor(226, 232, 240);
          doc.line(
            left,
            pageHeight - 11,
            right,
            pageHeight - 11
          );

          doc.setFont("helvetica", "normal");
          doc.setFontSize(7);
          doc.setTextColor(100, 116, 139);

          doc.text(
            "MGB ERP | Unified Stock Out Ledger | Dokumen Laporan Internal",
            left,
            pageHeight - 6
          );

          doc.text(
            `Halaman ${doc.internal.getCurrentPageInfo().pageNumber}`,
            right,
            pageHeight - 6,
            { align: "right" }
          );
        },
      });

      // GRAND TOTAL
      const finalY =
        (doc as any).lastAutoTable?.finalY || 80;

      if (finalY + 15 < doc.internal.pageSize.getHeight() - 16) {
        doc.setFillColor(240, 253, 244);
        doc.roundedRect(
          left,
          finalY + 5,
          pageWidth - 26,
          12,
          2,
          2,
          "F"
        );

        doc.setTextColor(15, 39, 67);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);

        doc.text(
          `TOTAL QTY KELUAR: ${formatNumber(summary.totalQtyOut)}`,
          left + 4,
          finalY + 12.5
        );

        doc.text(
          `TOTAL COST: ${formatCurrency(summary.totalCost)}`,
          right - 4,
          finalY + 12.5,
          { align: "right" }
        );
      }

      const filename =
        `Laporan-Barang-Keluar-Outlet-${dateFrom}-${dateTo}.pdf`;

      doc.save(filename);
    } catch (err) {
      console.error("EXPORT PDF ERROR:", err);
      window.alert("Gagal membuat PDF. Silakan coba kembali.");
    } finally {
      setExporting(false);
    }
  }

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="min-h-screen bg-slate-50">

      {/* HEADER */}

      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-[1800px] px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">

            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/20">
                <ArrowDownCircle size={25} strokeWidth={2.4} />
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl">
                    Semua Barang Keluar Outlet
                  </h1>

                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-700">
                    Unified Ledger
                  </span>
                </div>

                <p className="mt-1 max-w-3xl text-sm font-medium leading-6 text-slate-500">
                  Seluruh transaksi yang benar-benar mengurangi
                  stok outlet dalam satu laporan terpusat.
                </p>

                <p className="mt-1 text-xs font-bold text-emerald-700">
                  Periode: {formatPeriod(dateFrom, dateTo)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">

              <button
                type="button"
                onClick={() => setShowFilters((value) => !value)}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
              >
                <Filter size={16} />
                Filter

                {activeFilterCount > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[10px] font-black text-white">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={loadData}
                disabled={loading}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-50"
              >
                <RefreshCw
                  size={16}
                  className={loading ? "animate-spin" : ""}
                />
                Refresh
              </button>

              <button
                type="button"
                onClick={exportPDF}
                disabled={loading || exporting || rows.length === 0}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-black text-white shadow-md shadow-emerald-700/20 transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FileDown
                  size={16}
                  className={exporting ? "animate-pulse" : ""}
                />

                {exporting ? "Membuat PDF..." : "Download PDF"}
              </button>
            </div>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-[1800px] px-4 py-5 sm:px-6 lg:px-8">

        {/* SUMMARY */}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryCard
            title="Total Transaksi"
            value={formatNumber(summary.totalTransactions, 0)}
            description="Semua sumber outbound"
            icon={<Activity size={20} />}
          />

          <SummaryCard
            title="Total Qty Keluar"
            value={formatNumber(summary.totalQtyOut)}
            description="Akumulasi barang keluar"
            icon={<Boxes size={20} />}
          />

          <SummaryCard
            title="Total Cost"
            value={formatCurrency(summary.totalCost)}
            description="Estimasi nilai stok keluar"
            icon={<ArrowDown size={20} />}
          />

          <SummaryCard
            title="Adjustment / Opname"
            value={formatNumber(
              summary.adjustment + summary.stockOpname,
              0
            )}
            description="Penyesuaian stok minus"
            icon={<ClipboardMinus size={20} />}
          />
        </div>

        {/* SOURCE SUMMARY */}

        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            {
              title: "Barang Keluar",
              value: summary.barangKeluar,
              color: "text-emerald-700",
            },
            {
              title: "POS / BOM",
              value: summary.pos,
              color: "text-blue-700",
            },
            {
              title: "Manufacture",
              value: summary.manufacture,
              color: "text-purple-700",
            },
            {
              title: "Transfer",
              value: summary.transfer,
              color: "text-orange-700",
            },
            {
              title: "Stock Opname",
              value: summary.stockOpname,
              color: "text-red-700",
            },
            {
              title: "Adjustment",
              value: summary.adjustment,
              color: "text-rose-700",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-slate-200 bg-white px-3 py-3"
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {item.title}
              </p>

              <p className={`mt-1 text-lg font-black ${item.color}`}>
                {formatNumber(item.value, 0)}
              </p>
            </div>
          ))}
        </div>

        {/* FILTER PANEL */}

        {showFilters && (
          <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal
                    size={17}
                    className="text-emerald-600"
                  />

                  <h2 className="text-sm font-black text-slate-900">
                    Filter Laporan
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-bold text-slate-500 transition hover:text-emerald-700"
                >
                  Reset Filter
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-4">

              <div className="xl:col-span-2">
                <label className="mb-1.5 block text-xs font-bold text-slate-600">
                  Cari Barang / Transaksi
                </label>

                <div className="relative">
                  <Search
                    size={17}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />

                  <input
                    value={searchInput}
                    onChange={(event) =>
                      setSearchInput(event.target.value)
                    }
                    onKeyDown={(event) => {
                      if (event.key === "Enter") submitSearch();
                    }}
                    placeholder="Kode barang, nama barang, nomor transaksi..."
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-10 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:ring-4 focus:ring-emerald-500/10"
                  />

                  {searchInput && (
                    <button
                      type="button"
                      onClick={clearSearch}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              </div>

              {role !== "OUTLET_ADMIN" && (
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-600">
                    Outlet
                  </label>

                  <select
                    value={outletId}
                    onChange={(event) =>
                      setOutletId(event.target.value)
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-emerald-400"
                  >
                    <option value="">Semua Outlet</option>

                    {outlets.map((outlet) => (
                      <option
                        key={outlet.id}
                        value={outlet.id}
                      >
                        {outlet.name} — {outlet.code}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-600">
                  Sumber Transaksi
                </label>

                <select
                  value={source}
                  onChange={(event) =>
                    setSource(event.target.value)
                  }
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-emerald-400"
                >
                  {SOURCE_OPTIONS.map((option) => (
                    <option
                      key={option.value}
                      value={option.value}
                    >
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-600">
                  Dari Tanggal
                </label>

                <div className="relative">
                  <CalendarDays
                    size={16}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />

                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(event) =>
                      setDateFrom(event.target.value)
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-600">
                  Sampai Tanggal
                </label>

                <div className="relative">
                  <CalendarDays
                    size={16}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />

                  <input
                    type="date"
                    value={dateTo}
                    onChange={(event) =>
                      setDateTo(event.target.value)
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              <div className="flex items-end xl:col-span-2">
                <button
                  type="button"
                  onClick={loadData}
                  disabled={loading}
                  className="h-10 w-full rounded-xl bg-emerald-700 px-4 text-sm font-black text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-50"
                >
                  Terapkan Filter
                </button>
              </div>
            </div>
          </div>
        )}

        {/* QUICK SEARCH */}

        {!showFilters && (
          <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
            <div className="relative flex-1">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                value={searchInput}
                onChange={(event) =>
                  setSearchInput(event.target.value)
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") submitSearch();
                }}
                placeholder="Cari kode barang, nama barang, nomor transaksi..."
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white"
              />
            </div>

            <button
              type="button"
              onClick={submitSearch}
              className="h-10 rounded-xl bg-slate-900 px-5 text-sm font-black text-white transition hover:bg-emerald-700"
            >
              Cari
            </button>
          </div>
        )}

        {/* ERROR */}

        {error && (
          <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-black text-red-800">
                  Gagal memuat laporan
                </p>

                <p className="mt-1 text-sm font-medium text-red-700">
                  {error}
                </p>
              </div>

              <button
                type="button"
                onClick={loadData}
                className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-red-700 shadow-sm"
              >
                Coba Lagi
              </button>
            </div>
          </div>
        )}

        {/* TABLE */}

        <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

          <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                  <ArrowDown size={16} />
                </div>

                <h2 className="text-sm font-black text-slate-900">
                  Detail Barang Keluar
                </h2>
              </div>

              <p className="mt-1 pl-10 text-xs font-medium text-slate-500">
                {loading
                  ? "Memuat transaksi..."
                  : `Menampilkan seluruh ${formatNumber(
                      rows.length,
                      0
                    )} transaksi sesuai filter`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {search && (
                <button
                  type="button"
                  onClick={clearSearch}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Search: "{search}"
                  <X size={13} />
                </button>
              )}

              <span className="inline-flex rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
                {formatNumber(summary.totalQtyOut)} qty keluar
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-[1250px] w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  {[
                    "Tanggal",
                    "Transaksi",
                    "Outlet",
                    "Sumber",
                    "Barang",
                    "Qty Keluar",
                    "Unit Cost",
                    "Total Cost",
                    "Keterangan",
                  ].map((heading, index) => (
                    <th
                      key={heading}
                      className={`px-4 py-3 text-[10px] font-black uppercase tracking-wider text-slate-500 ${
                        [5, 6, 7].includes(index)
                          ? "text-right"
                          : "text-left"
                      }`}
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  Array.from({ length: 8 }).map((_, index) => (
                    <tr key={index}>
                      {Array.from({ length: 9 }).map(
                        (__, cellIndex) => (
                          <td
                            key={cellIndex}
                            className="px-4 py-4"
                          >
                            <div className="h-4 animate-pulse rounded bg-slate-100" />
                          </td>
                        )
                      )}
                    </tr>
                  ))
                ) : rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-6 py-16 text-center"
                    >
                      <div className="mx-auto flex max-w-md flex-col items-center">
                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                          <PackageMinus size={25} />
                        </div>

                        <p className="mt-4 text-sm font-black text-slate-800">
                          Tidak ada barang keluar
                        </p>

                        <p className="mt-1 text-xs font-medium leading-5 text-slate-500">
                          Tidak ditemukan transaksi outbound
                          sesuai filter yang dipilih.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr
                      key={row.id}
                      className="group transition hover:bg-emerald-50/30"
                    >
                      <td className="whitespace-nowrap px-4 py-4 align-top">
                        <p className="text-xs font-bold text-slate-800">
                          {formatDate(row.date)}
                        </p>
                      </td>

                      <td className="px-4 py-4 align-top">
                        <p className="font-mono text-xs font-black text-slate-900">
                          {row.number}
                        </p>

                        {row.reference &&
                          row.reference !== row.number && (
                            <p className="mt-1 text-[10px] font-medium text-slate-400">
                              Ref: {row.reference}
                            </p>
                          )}
                      </td>

                      <td className="px-4 py-4 align-top">
                        <p className="text-xs font-black text-slate-800">
                          {row.outletName}
                        </p>

                        <p className="mt-0.5 font-mono text-[10px] font-bold text-slate-400">
                          {row.outletCode}
                        </p>
                      </td>

                      <td className="px-4 py-4 align-top">
                        <SourceBadge
                          source={row.source}
                          label={row.sourceLabel}
                        />

                        {row.status && (
                          <p className="mt-1.5 text-[10px] font-bold text-slate-400">
                            {row.status}
                          </p>
                        )}
                      </td>

                      <td className="min-w-[260px] px-4 py-4 align-top">
                        <p className="text-sm font-black text-slate-900">
                          {row.barangName}
                        </p>

                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[10px] font-bold text-emerald-700">
                            {row.barangCode}
                          </span>

                          {row.barcode && (
                            <>
                              <span className="text-slate-300">
                                •
                              </span>

                              <span className="font-mono text-[10px] font-medium text-slate-400">
                                {row.barcode}
                              </span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-4 text-right align-top">
                        <div className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-2.5 py-1.5">
                          <ArrowDown
                            size={12}
                            className="text-red-600"
                          />

                          <span className="text-sm font-black text-red-700">
                            -{formatNumber(row.qtyOut)}
                          </span>

                          <span className="text-[10px] font-bold text-red-500">
                            {row.unit}
                          </span>
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-right align-top">
                        <p className="text-xs font-bold text-slate-700">
                          {formatCurrency(row.unitCost)}
                        </p>
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-right align-top">
                        <p className="text-sm font-black text-slate-900">
                          {formatCurrency(row.totalCost)}
                        </p>
                      </td>

                      <td className="max-w-[300px] px-4 py-4 align-top">
                        <p
                          className="truncate text-xs font-medium text-slate-500"
                          title={row.note || ""}
                        >
                          {row.note || "—"}
                        </p>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>

              {!loading && rows.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-slate-200 bg-slate-50">
                    <td
                      colSpan={5}
                      className="px-4 py-4 text-right text-xs font-black uppercase tracking-wider text-slate-500"
                    >
                      Total Seluruh Transaksi
                    </td>

                    <td className="px-4 py-4 text-right">
                      <span className="text-sm font-black text-red-700">
                        -{formatNumber(summary.totalQtyOut)}
                      </span>
                    </td>

                    <td />

                    <td className="px-4 py-4 text-right">
                      <span className="text-sm font-black text-slate-900">
                        {formatCurrency(summary.totalCost)}
                      </span>
                    </td>

                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {!loading && rows.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-slate-200 bg-slate-50/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs font-bold text-slate-600">
                <span className="text-emerald-700">
                  {formatNumber(rows.length, 0)} transaksi
                </span>{" "}
                ditampilkan seluruhnya
              </p>

              <p className="text-[11px] font-medium text-slate-400">
                Unified Stock Out Ledger · Tanpa pagination
              </p>
            </div>
          )}
        </div>

        {/* LEDGER INFO */}

        <div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 shadow-sm">
              <Activity size={17} />
            </div>

            <div>
              <p className="text-xs font-black text-emerald-900">
                Unified Stock Out Ledger
              </p>

              <p className="mt-1 max-w-4xl text-xs font-medium leading-5 text-emerald-800/80">
                Laporan menggunakan StockCard sebagai ledger utama
                dan StockMutation untuk Adjustment MINUS. Transfer
                yang dibatalkan dikecualikan melalui pencocokan
                jurnal pembalik. Dokumen turunan tidak dijumlahkan
                kembali sehingga transaksi tidak terhitung dua kali.
                Seluruh transaksi yang sesuai filter ditampilkan
                tanpa pagination.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
