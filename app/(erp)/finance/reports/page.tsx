"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock3,
  FileBarChart,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  TrendingDown,
  AlertTriangle,
  ReceiptText,
  Wallet,
  Building2,
  SlidersHorizontal,
  X,
} from "lucide-react";

type Transaction = {
  id: string;
  date: string;
  supplier: string;
  description: string;
  reference: string;
  amount: number;
  method: string;
  location: string;
  status: string;
  source: string;
  kind: string;
};

type Payable = {
  id: number;
  supplier: string;
  reference: string;
  invoiceNumber: string;
  dueDate: string | null;
  amount: number;
  paidAmount: number;
  outstanding: number;
  location: string;
  source?: string;
};

type Summary = {
  totalPaid: number;
  totalOutstanding: number;
  transactionCount: number;
  payableCount: number;
};

const EMPTY_SUMMARY: Summary = {
  totalPaid: 0,
  totalOutstanding: 0,
  transactionCount: 0,
  payableCount: 0,
};

const money = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const numberValue = (value: number) =>
  new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(
    Number(value || 0),
  );

const dateValue = (value: string | null | undefined) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
};

const dateRangeLabel = (from: string, to: string) => {
  if (from && to) return `${dateValue(from)} – ${dateValue(to)}`;
  if (from) return `Mulai ${dateValue(from)}`;
  if (to) return `Sampai ${dateValue(to)}`;
  return "Seluruh periode";
};

const inputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-card px-3.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-white/10 dark:bg-[var(--erp-tone-17121b)] dark:text-slate-100 dark:placeholder:text-slate-500";

const panelClass =
  "rounded-2xl border border-slate-200/80 bg-card shadow-[0_12px_35px_rgba(15,23,42,0.045)] dark:border-white/[0.07] dark:bg-[var(--erp-tone-16121a)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.18)]";

export default function FinanceReportsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [payables, setPayables] = useState<Payable[]>([]);
  const [summary, setSummary] = useState<Summary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [tab, setTab] = useState<"all" | "payments" | "expenses" | "unpaid">(
    "all",
  );
  const [isDark, setIsDark] = useState(false);

  // Ikuti preferensi tampilan browser/OS tanpa mengubah tema global aplikasi.
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const syncTheme = () => setIsDark(media.matches);
    syncTheme();
    media.addEventListener?.("change", syncTheme);
    return () => media.removeEventListener?.("change", syncTheme);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams();
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (search.trim()) params.set("search", search.trim());

      const response = await fetch(
        `/api/finance/reports?${params.toString()}`,
        { cache: "no-store" },
      );
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Gagal memuat laporan.");
      }

      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      setPayables(Array.isArray(data.payables) ? data.payables : []);
      setSummary({ ...EMPTY_SUMMARY, ...(data.summary || {}) });
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Gagal memuat laporan.",
      );
    } finally {
      setLoading(false);
    }
  }, [from, to, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleTransactions = useMemo(() => {
    return transactions.filter((row) => {
      if (tab === "payments") return row.kind === "PAYMENT";
      if (tab === "expenses")
        return row.kind === "EXPENSE" || row.kind === "PLAN";
      return tab !== "unpaid";
    });
  }, [transactions, tab]);

  const isUnpaid = tab === "unpaid";
  const displayedCount = isUnpaid
    ? payables.length
    : visibleTransactions.length;
  const unpaidTotal = payables.reduce(
    (total, item) => total + Number(item.outstanding || 0),
    0,
  );
  const transactionTotal = visibleTransactions.reduce(
    (total, item) => total + Number(item.amount || 0),
    0,
  );

  function exportCsv() {
    const rows: Record<string, string | number>[] = isUnpaid
      ? payables.map((item) => ({
          tanggal_jatuh_tempo: item.dueDate || "",
          supplier: item.supplier,
          nomor_invoice: item.invoiceNumber,
          referensi: item.reference,
          lokasi: item.location,
          total_tagihan: item.amount,
          sudah_dibayar: item.paidAmount,
          sisa_utang: item.outstanding,
          sumber: item.source || "UTANG SUPPLIER",
        }))
      : visibleTransactions.map((item) => ({
          tanggal: item.date,
          supplier: item.supplier,
          referensi: item.reference,
          keterangan: item.description,
          nominal: item.amount,
          metode: item.method,
          status: item.status,
          sumber: item.source,
          lokasi: item.location,
        }));

    if (!rows.length) {
      setError("Tidak ada data pada filter ini untuk diekspor.");
      return;
    }

    const headers = Object.keys(rows[0]);
    const csv = [
      headers.join(","),
      ...rows.map((row) =>
        headers
          .map(
            (header) =>
              `"${String(row[header] ?? "").replace(/"/g, '""')}"`,
          )
          .join(","),
      ),
    ].join("\r\n");

    const blob = new Blob(["\ufeff" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `laporan-finance-${tab}-${from || "semua"}-${to || "periode"}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  async function exportPdf() {
    if (pdfLoading) return;
    if (!displayedCount) {
      setError("Tidak ada data pada filter ini untuk dibuat PDF.");
      return;
    }

    setPdfLoading(true);
    setError("");

    try {
      const [{ jsPDF }, autoTableModule] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);
      const autoTable = autoTableModule.default;
      const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 13;
      const reportTitle = isUnpaid
        ? "LAPORAN UTANG SUPPLIER"
        : tab === "payments"
          ? "LAPORAN PEMBAYARAN SUPPLIER"
          : tab === "expenses"
            ? "LAPORAN PENGELUARAN"
            : "LAPORAN TRANSAKSI KEUANGAN";
      const period = dateRangeLabel(from, to);
      const generatedAt = new Intl.DateTimeFormat("id-ID", {
        dateStyle: "long",
        timeStyle: "short",
      }).format(new Date());

      doc.setProperties({
        title: reportTitle,
        subject: `Laporan Finance MGB - ${period}`,
        author: "MGB Finance & Accounting",
        creator: "MGB ERP",
      });

      const drawPageHeader = () => {
        doc.setFillColor(8, 75, 52);
        doc.rect(0, 0, pageWidth, 34, "F");
        doc.setFillColor(16, 125, 83);
        doc.rect(0, 31, pageWidth, 3, "F");

        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text("MGB  |  FINANCE & ACCOUNTING", margin, 11);

        doc.setFontSize(17);
        doc.text(reportTitle, margin, 21);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(218, 241, 229);
        doc.text(`Periode: ${period}`, pageWidth - margin, 12, {
          align: "right",
        });
        doc.text(`Dicetak: ${generatedAt}`, pageWidth - margin, 19, {
          align: "right",
        });
      };

      drawPageHeader();

      const metricY = 42;
      const metricGap = 4;
      const metricWidth = (pageWidth - margin * 2 - metricGap * 2) / 3;
      const metrics = isUnpaid
        ? [
            { label: "TOTAL TAGIHAN", value: money(payables.reduce((s, p) => s + Number(p.amount || 0), 0)) },
            { label: "SUDAH DIBAYAR", value: money(payables.reduce((s, p) => s + Number(p.paidAmount || 0), 0)) },
            { label: "SISA UTANG", value: money(unpaidTotal) },
          ]
        : [
            { label: "TOTAL PEMBAYARAN & PENGELUARAN", value: money(summary.totalPaid) },
            { label: "JUMLAH TRANSAKSI", value: numberValue(summary.transactionCount) },
            { label: "DATA DALAM LAPORAN INI", value: numberValue(visibleTransactions.length) },
          ];

      metrics.forEach((metric, index) => {
        const x = margin + index * (metricWidth + metricGap);
        doc.setFillColor(242, 248, 244);
        doc.roundedRect(x, metricY, metricWidth, 18, 2, 2, "F");
        doc.setDrawColor(218, 232, 222);
        doc.roundedRect(x, metricY, metricWidth, 18, 2, 2, "S");
        doc.setTextColor(91, 111, 99);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(6.5);
        doc.text(metric.label, x + 4, metricY + 6);
        doc.setTextColor(8, 75, 52);
        doc.setFontSize(10);
        doc.text(metric.value, x + 4, metricY + 13.5);
      });

      const head = isUnpaid
        ? [[
            "NO",
            "SUPPLIER",
            "NO. INVOICE / PO",
            "REFERENSI",
            "JATUH TEMPO",
            "LOKASI",
            "TOTAL TAGIHAN",
            "SUDAH DIBAYAR",
            "SISA UTANG",
          ]]
        : [[
            "NO",
            "TANGGAL",
            "SUPPLIER / KATEGORI",
            "KETERANGAN",
            "REFERENSI",
            "LOKASI",
            "METODE",
            "NOMINAL",
            "STATUS",
          ]];

      const body = isUnpaid
        ? payables.map((item, index) => [
            String(index + 1),
            item.supplier || "-",
            item.invoiceNumber || "-",
            item.reference || "-",
            dateValue(item.dueDate),
            item.location || "-",
            money(item.amount),
            money(item.paidAmount),
            money(item.outstanding),
          ])
        : visibleTransactions.map((item, index) => [
            String(index + 1),
            dateValue(item.date),
            `${item.supplier || "-"}${item.source ? `\n${item.source}` : ""}`,
            item.description || "-",
            item.reference || "-",
            item.location || "-",
            item.method || "-",
            money(item.amount),
            item.status || "TERCATAT",
          ]);

      autoTable(doc, {
        head,
        body,
        startY: 65,
        margin: { left: margin, right: margin, top: 40, bottom: 17 },
        theme: "grid",
        styles: {
          font: "helvetica",
          fontSize: 7,
          cellPadding: 3,
          textColor: [48, 62, 54],
          lineColor: [226, 234, 228],
          lineWidth: 0.15,
          overflow: "linebreak",
          valign: "middle",
        },
        headStyles: {
          fillColor: [8, 75, 52],
          textColor: [255, 255, 255],
          fontStyle: "bold",
          fontSize: 6.5,
          cellPadding: 3.2,
          lineColor: [8, 75, 52],
        },
        alternateRowStyles: {
          fillColor: [246, 250, 247],
        },
        columnStyles: isUnpaid
          ? {
              0: { cellWidth: 9, halign: "center" },
              1: { cellWidth: 37 },
              2: { cellWidth: 31 },
              3: { cellWidth: 28 },
              4: { cellWidth: 22 },
              5: { cellWidth: 25 },
              6: { cellWidth: 35, halign: "right" },
              7: { cellWidth: 35, halign: "right" },
              8: { cellWidth: 35, halign: "right", textColor: [180, 55, 65], fontStyle: "bold" },
            }
          : {
              0: { cellWidth: 8, halign: "center" },
              1: { cellWidth: 22 },
              2: { cellWidth: 35 },
              3: { cellWidth: 48 },
              4: { cellWidth: 30 },
              5: { cellWidth: 25 },
              6: { cellWidth: 20 },
              7: { cellWidth: 35, halign: "right", fontStyle: "bold" },
              8: { cellWidth: 20, halign: "center" },
            },
        didDrawPage: () => {
          drawPageHeader();
          const currentPage = doc.getNumberOfPages();
          doc.setDrawColor(215, 228, 218);
          doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
          doc.setFont("helvetica", "normal");
          doc.setFontSize(7);
          doc.setTextColor(110, 125, 115);
          doc.text("Dokumen dihasilkan secara otomatis melalui MGB ERP.", margin, pageHeight - 7);
          doc.text(
            `Halaman ${currentPage}`,
            pageWidth - margin,
            pageHeight - 7,
            { align: "right" },
          );
        },
      });

      const finalY = (doc as any).lastAutoTable?.finalY ?? 65;
      if (finalY < pageHeight - 25) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(8, 75, 52);
        const totalLabel = isUnpaid ? "TOTAL SISA UTANG" : "TOTAL NOMINAL DATA";
        const totalValue = isUnpaid ? money(unpaidTotal) : money(transactionTotal);
        doc.text(`${totalLabel}: ${totalValue}`, pageWidth - margin, finalY + 9, {
          align: "right",
        });
      }

      doc.save(
        `laporan-finance-${tab}-${from || "semua"}-${to || "periode"}.pdf`,
      );
    } catch (caught) {
      console.error("Gagal membuat PDF laporan finance:", caught);
      setError(
        "PDF gagal dibuat. Pastikan package jspdf dan jspdf-autotable sudah terpasang.",
      );
    } finally {
      setPdfLoading(false);
    }
  }

  const tabs = [
    { key: "all", label: "Semua transaksi", icon: ReceiptText },
    { key: "payments", label: "Pembayaran supplier", icon: Wallet },
    { key: "expenses", label: "Pengeluaran manual", icon: TrendingDown },
    { key: "unpaid", label: "Belum lunas", icon: Clock3 },
  ] as const;

  const cards = [
    {
      label: "Total pembayaran & pengeluaran",
      value: money(summary.totalPaid),
      note: "Akumulasi transaksi tercatat",
      icon: TrendingDown,
      tone: "text-emerald-700 bg-emerald-500/10 dark:text-emerald-300",
      accent: "from-emerald-500 to-teal-600",
    },
    {
      label: "Sisa utang supplier",
      value: money(summary.totalOutstanding),
      note: "Kewajiban yang belum diselesaikan",
      icon: Clock3,
      tone: "text-amber-700 bg-amber-500/10 dark:text-amber-300",
      accent: "from-amber-400 to-orange-500",
    },
    {
      label: "Transaksi tercatat",
      value: numberValue(summary.transactionCount),
      note: "Pembayaran dan pengeluaran",
      icon: ReceiptText,
      tone: "text-sky-700 bg-sky-500/10 dark:text-sky-300",
      accent: "from-sky-500 to-cyan-500",
    },
    {
      label: "Tagihan belum lunas",
      value: numberValue(summary.payableCount),
      note: "Invoice yang masih memiliki saldo",
      icon: AlertTriangle,
      tone: "text-rose-700 bg-rose-500/10 dark:text-rose-300",
      accent: "from-rose-500 to-pink-500",
    },
  ];

  return (
    <main
      className={`min-h-screen px-4 py-6 transition-colors duration-300 sm:px-6 sm:py-8 lg:px-8 ${
        isDark
          ? "dark bg-[var(--erp-tone-0e0a11)] text-slate-100"
          : "bg-[#f4f8f5] text-slate-900"
      }`}
    >
      <div className="mx-auto max-w-[1680px] space-y-6">
        <section className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-br from-[#073d2b] via-[#07543a] to-[#087b50] px-5 py-6 text-white shadow-[0_22px_60px_rgba(5,75,49,0.20)] sm:px-8 sm:py-8">
          <div className="pointer-events-none absolute -right-16 -top-24 -z-10 h-72 w-72 rounded-full border-[35px] border-white/[0.045]" />
          <div className="pointer-events-none absolute -bottom-36 right-1/4 -z-10 h-72 w-72 rounded-full bg-emerald-300/[0.08] blur-3xl" />
          <div className="relative flex flex-col justify-between gap-6 xl:flex-row xl:items-end">
            <div className="max-w-3xl">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.09] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.22em] text-emerald-100">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,0.9)]" />
                Finance & Accounting
              </div>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl lg:text-[42px]">
                Laporan Finance
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-50/80 sm:text-[15px]">
                Pusat monitoring pembayaran, pengeluaran operasional, dan
                kewajiban supplier dalam satu tampilan yang terstruktur.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-emerald-100/80">
                <span className="inline-flex items-center gap-2">
                  <CalendarDays size={14} />
                  {dateRangeLabel(from, to)}
                </span>
                <span className="inline-flex items-center gap-2">
                  <Building2 size={14} />
                  MGB ERP
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                href="/finance/dashboard"
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/20 bg-white/[0.08] px-4 text-sm font-semibold text-white transition hover:bg-white/[0.16]"
              >
                <ArrowLeft size={16} />
                Dashboard
              </Link>
              <Link
                href="/finance/daily-payment"
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-card px-4 text-sm font-bold text-emerald-900 shadow-lg shadow-black/10 transition hover:-translate-y-0.5 hover:bg-emerald-50"
              >
                <CalendarRange size={16} />
                Anggaran Harian
              </Link>
            </div>
          </div>
        </section>

        {error && (
          <div className="flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-400/20 dark:bg-rose-950/30 dark:text-rose-200">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Tutup pesan"
              className="rounded-lg p-1 transition hover:bg-rose-100 dark:hover:bg-rose-900/40"
            >
              <X size={15} />
            </button>
          </div>
        )}

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <article
                key={card.label}
                className={`${panelClass} group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-1 hover:shadow-lg`}
              >
                <div
                  className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${card.accent}`}
                />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold leading-5 text-slate-500 dark:text-slate-400">
                      {card.label}
                    </p>
                    <p className="mt-3 break-words text-[clamp(1.25rem,2vw,1.65rem)] font-black tracking-tight text-slate-900 dark:text-white">
                      {card.value}
                    </p>
                    <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                      {card.note}
                    </p>
                  </div>
                  <span className={`rounded-2xl p-3 ${card.tone}`}>
                    <Icon size={20} strokeWidth={2.1} />
                  </span>
                </div>
              </article>
            );
          })}
        </section>

        <section className={`${panelClass} overflow-hidden`}>
          <div className="border-b border-slate-100 p-5 dark:border-white/[0.07] sm:p-6">
            <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-xl bg-emerald-500/10 p-2 text-emerald-700 dark:text-emerald-300">
                    <FileBarChart size={19} />
                  </span>
                  <div>
                    <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                      Monitoring Transaksi Keuangan
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Cari supplier, PO, invoice, atau nomor pembayaran.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={exportCsv}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-card px-3.5 text-xs font-bold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-200"
                >
                  <FileSpreadsheet size={15} />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => void exportPdf()}
                  disabled={pdfLoading || loading}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#08784e] to-[#079765] px-4 text-xs font-bold text-white shadow-lg shadow-emerald-700/20 transition hover:-translate-y-0.5 hover:from-[#066642] hover:to-[#078456] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {pdfLoading ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <FileText size={15} />
                  )}
                  {pdfLoading ? "Menyiapkan PDF..." : "Export PDF"}
                </button>
                <button
                  type="button"
                  onClick={() => void load()}
                  disabled={loading}
                  aria-label="Muat ulang laporan"
                  title="Muat ulang laporan"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-card text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:bg-white/[0.08]"
                >
                  <RefreshCw
                    size={16}
                    className={loading ? "animate-spin" : ""}
                  />
                </button>
              </div>
            </div>

            <div className="mt-5 grid gap-3 lg:grid-cols-[minmax(260px,1fr)_190px_190px]">
              <label className="relative block">
                <span className="sr-only">Cari transaksi</span>
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari supplier / PO / referensi..."
                  className={`${inputClass} pl-10`}
                />
              </label>
              <label className="relative block">
                <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Dari tanggal
                </span>
                <input
                  type="date"
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="relative block">
                <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Sampai tanggal
                </span>
                <input
                  type="date"
                  min={from || undefined}
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                  className={inputClass}
                />
              </label>
            </div>

            <div className="mt-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex flex-wrap gap-2">
                {tabs.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setTab(item.key)}
                      className={`inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-xs font-bold transition ${
                        active
                          ? "bg-[#07583b] text-white shadow-md shadow-emerald-900/15 dark:bg-emerald-600"
                          : "bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-800 dark:bg-white/[0.045] dark:text-slate-300 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-200"
                      }`}
                    >
                      <Icon size={14} />
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <SlidersHorizontal size={13} />
                {numberValue(displayedCount)} data ditampilkan
              </div>
            </div>
          </div>

          <div className="min-h-[280px]">
            {loading ? (
              <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
                <span className="rounded-2xl bg-emerald-500/10 p-3 text-emerald-700 dark:text-emerald-300">
                  <Loader2 size={22} className="animate-spin" />
                </span>
                <span className="font-medium">Memuat laporan Finance...</span>
              </div>
            ) : isUnpaid ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1050px] text-left text-sm">
                  <thead className="bg-slate-50/90 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:bg-[var(--erp-tone-110d15)] dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-4">Supplier</th>
                      <th className="px-5 py-4">No. Invoice / PO</th>
                      <th className="px-5 py-4">Jatuh Tempo</th>
                      <th className="px-5 py-4">Lokasi</th>
                      <th className="px-5 py-4 text-right">Total Tagihan</th>
                      <th className="px-5 py-4 text-right">Sudah Dibayar</th>
                      <th className="px-5 py-4 text-right">Sisa Utang</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.055]">
                    {payables.map((item) => (
                      <tr
                        key={item.id}
                        className="transition hover:bg-emerald-50/50 dark:hover:bg-emerald-500/[0.045]"
                      >
                        <td className="px-5 py-4 font-bold text-slate-800 dark:text-slate-100">
                          {item.supplier}
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-semibold text-slate-700 dark:text-slate-200">
                            {item.invoiceNumber || "-"}
                          </div>
                          <div className="mt-1 text-[10px] text-slate-400">
                            {item.reference || "-"}
                          </div>
                          <div className="mt-1.5 inline-flex rounded-md bg-emerald-50 px-2 py-1 text-[9px] font-extrabold uppercase tracking-wide text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                            {item.source || "UTANG SUPPLIER"}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-slate-600 dark:text-slate-300">
                          {dateValue(item.dueDate)}
                        </td>
                        <td className="px-5 py-4 text-slate-600 dark:text-slate-300">
                          {item.location}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right tabular-nums text-slate-700 dark:text-slate-200">
                          {money(item.amount)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right tabular-nums text-slate-600 dark:text-slate-300">
                          {money(item.paidAmount)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right font-extrabold tabular-nums text-rose-600 dark:text-rose-300">
                          {money(item.outstanding)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {payables.length === 0 && (
                  <EmptyState message="Tidak ada tagihan yang belum lunas pada filter ini." />
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1120px] text-left text-sm">
                  <thead className="bg-slate-50/90 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:bg-[var(--erp-tone-110d15)] dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-4">Tanggal</th>
                      <th className="px-5 py-4">Supplier / Kategori</th>
                      <th className="px-5 py-4">Keterangan</th>
                      <th className="px-5 py-4">Referensi</th>
                      <th className="px-5 py-4">Lokasi</th>
                      <th className="px-5 py-4">Metode</th>
                      <th className="px-5 py-4 text-right">Nominal</th>
                      <th className="px-5 py-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.055]">
                    {visibleTransactions.map((item) => (
                      <tr
                        key={item.id}
                        className="transition hover:bg-emerald-50/50 dark:hover:bg-emerald-500/[0.045]"
                      >
                        <td className="whitespace-nowrap px-5 py-4 text-slate-600 dark:text-slate-300">
                          {dateValue(item.date)}
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-bold text-slate-800 dark:text-slate-100">
                            {item.supplier}
                          </div>
                          <div className="mt-1 text-[10px] font-medium text-slate-400">
                            {item.source || "-"}
                          </div>
                        </td>
                        <td className="max-w-[280px] px-5 py-4 text-slate-600 dark:text-slate-300">
                          <div className="line-clamp-2">{item.description || "-"}</div>
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-600 dark:text-slate-300">
                          {item.reference || "-"}
                        </td>
                        <td className="px-5 py-4 text-slate-600 dark:text-slate-300">
                          {item.location || "-"}
                        </td>
                        <td className="px-5 py-4 text-slate-600 dark:text-slate-300">
                          {item.method || "-"}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right font-extrabold tabular-nums text-slate-800 dark:text-white">
                          {money(item.amount)}
                        </td>
                        <td className="px-5 py-4">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:border-emerald-400/15 dark:bg-emerald-500/10 dark:text-emerald-300">
                            <CheckCircle2 size={12} />
                            Tercatat
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {visibleTransactions.length === 0 && (
                  <EmptyState message="Tidak ada transaksi pada filter ini." />
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-4 text-[11px] text-slate-500 dark:border-white/[0.07] dark:bg-[var(--erp-tone-120e15)] dark:text-slate-400 sm:flex-row sm:items-center sm:px-6">
            <span>
              Data pembayaran bersumber dari Payment berstatus PAID. Utang
              belum lunas ditampilkan secara terpisah.
            </span>
            <span className="font-bold text-slate-700 dark:text-slate-200">
              {isUnpaid
                ? `Total sisa utang: ${money(unpaidTotal)}`
                : `Total nominal pada tampilan: ${money(transactionTotal)}`}
            </span>
          </div>
        </section>

        <div className="flex flex-col items-center justify-between gap-2 px-1 text-[10px] text-slate-400 dark:text-slate-500 sm:flex-row">
          <span>MGB ERP · Finance & Accounting</span>
          <span>Ringkasan laporan mengikuti filter dan kategori yang dipilih.</span>
        </div>
      </div>
    </main>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex min-h-[230px] flex-col items-center justify-center px-6 text-center">
      <span className="rounded-2xl bg-slate-100 p-4 text-slate-400 dark:bg-white/[0.05] dark:text-slate-500">
        <FileBarChart size={25} />
      </span>
      <p className="mt-3 text-sm font-semibold text-slate-600 dark:text-slate-300">
        Belum ada data
      </p>
      <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
        {message}
      </p>
    </div>
  );
}
