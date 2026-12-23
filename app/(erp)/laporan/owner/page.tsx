"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Activity, ArrowDownRight, ArrowUpRight, Banknote, Boxes, CalendarDays,
  CircleAlert, ClipboardList, Copy, Download, FileText, MessageCircle,
  Package, RefreshCw, Search, ShoppingCart, Store, TrendingUp, Truck, Wallet,
} from "lucide-react";

type AnyRow = Record<string, any>;
type Dataset = { rows: AnyRow[]; payload?: any; error?: string };
type SectionKey = "overview" | "sales" | "profit" | "cash" | "purchases" | "inventory" | "outlets";
type OwnerPayload = {
  success: boolean; message?: string; summary?: AnyRow; outlets?: AnyRow[];
  trend?: AnyRow[]; notes?: string[]; profit?: AnyRow; finance?: AnyRow;
  dataAvailability?: AnyRow; details?: AnyRow;
};
type DataState = {
  owner: OwnerPayload | null; purchases: Dataset; receipts: Dataset; deliveries: Dataset;
  inventory: Dataset; suppliers: Dataset; customers: Dataset; attendance: Dataset;
  opname: Dataset; petty: Dataset; accounts: Dataset; payments: Dataset; payables: Dataset;
  manufacture: Dataset; manufactureOrders: Dataset;
};

const money = (v: unknown) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(v ?? 0) || 0);
const number = (v: unknown) => new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(Number(v ?? 0) || 0);
const dateText = (v: unknown) => {
  if (!v) return "—";
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
};
const today = new Date();
const localISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const initialFrom = localISO(new Date(today.getFullYear(), today.getMonth(), 1));
const initialTo = localISO(today);
const blank: Dataset = { rows: [] };

const sections: { key: SectionKey; title: string; subtitle: string; icon: typeof Activity }[] = [
  { key: "overview", title: "Ringkasan", subtitle: "Ikhtisar kondisi perusahaan", icon: Activity },
  { key: "sales", title: "Penjualan", subtitle: "Omzet POS dan tren penjualan", icon: ShoppingCart },
  { key: "profit", title: "Laba rugi", subtitle: "Pendapatan dan indikator biaya", icon: TrendingUp },
  { key: "cash", title: "Kas & keuangan", subtitle: "Petty cash, pembayaran, dan utang", icon: Wallet },
  { key: "purchases", title: "Pembelian & utang", subtitle: "PO, penerimaan, pembayaran, dan tagihan", icon: ClipboardList },
  { key: "inventory", title: "Stok & produksi", subtitle: "Persediaan, mutasi, opname, produksi", icon: Boxes },
  { key: "outlets", title: "Performa outlet", subtitle: "Penjualan, pembelian, stok, dan waste", icon: Store },
];

async function readEndpoint(url: string): Promise<Dataset> {
  try {
    const response = await fetch(url, { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok || payload?.success === false) throw new Error(payload?.message || payload?.error || `HTTP ${response.status}`);
    const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.items) ? payload.items : [];
    return { rows, payload };
  } catch (e) { return { rows: [], error: e instanceof Error ? e.message : "Gagal mengambil data" }; }
}

function Metric({ title, value, note, icon: Icon, tone = "slate" }: {
  title: string; value: string; note: string; icon: typeof Activity; tone?: "slate" | "green" | "amber" | "red";
}) {
  const tones = {
    slate: "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200",
    green: "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300",
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300",
    red: "bg-rose-50 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300",
  };
  return <article className="group min-w-0 rounded-[22px] border border-slate-200/80 bg-card p-5 shadow-[0_12px_34px_-24px_rgba(15,23,42,.32)] transition duration-200 hover:-translate-y-1 hover:border-emerald-300 hover:shadow-[0_20px_42px_-24px_rgba(6,78,59,.28)] dark:border-emerald-900/70 dark:bg-[var(--erp-tone-16101b)]">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[.12em] text-slate-500 dark:text-emerald-100/55">{title}</p>
        <p className="mt-3 break-words text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-[1.75rem]">{value}</p></div>
      <span className={`rounded-xl p-3 ${tones[tone]}`}><Icon size={19} /></span>
    </div>
    <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-emerald-100/55">{note}</p>
  </article>;
}

function Panel({ title, subtitle, children, className = "" }: { title: string; subtitle?: string; children: ReactNode; className?: string }) {
  return <section className={`min-w-0 rounded-2xl border border-slate-200/80 bg-card p-4 shadow-sm dark:border-emerald-900/70 dark:bg-[var(--erp-tone-18121d)] sm:p-5 ${className}`}>
    <div className="mb-4 flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold tracking-tight text-slate-950 dark:text-white">{title}</h3>
      {subtitle && <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-emerald-100/55">{subtitle}</p>}</div></div>{children}
  </section>;
}

function DataTable({ rows, columns, empty = "Belum ada data untuk ditampilkan." }: {
  rows: AnyRow[]; columns: { key: string; label: string; kind?: "money" | "number" | "date" }[]; empty?: string;
}) {
  if (!rows.length) return <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500 dark:border-emerald-900 dark:text-emerald-100/50">{empty}</div>;
  const valueAt = (row: AnyRow, key: string) => key.split(".").reduce((a: any, k) => a?.[k], row);
  const render = (row: AnyRow, col: typeof columns[number]) => {
    const v = valueAt(row, col.key);
    if (col.kind === "money") return money(v);
    if (col.kind === "number") return number(v);
    if (col.kind === "date") return dateText(v);
    if (v == null || v === "") return "—";
    if (typeof v === "object") return v.name ?? v.fullname ?? v.code ?? JSON.stringify(v);
    return String(v);
  };
  return <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-emerald-900/70">
    <table className="w-full min-w-[680px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-[.12em] text-slate-500 dark:bg-[var(--erp-tone-201827)] dark:text-emerald-100/55"><tr>
      {columns.map(c => <th key={c.key} className="whitespace-nowrap px-4 py-3 font-bold">{c.label}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">{rows.map((row, i) => <tr key={String(row.id ?? row.number ?? row.code ?? i)} className="transition hover:bg-emerald-50/50 dark:hover:bg-emerald-900/15">
        {columns.map(c => <td key={c.key} className="max-w-[360px] px-4 py-3 align-top text-slate-700 dark:text-emerald-50/85">{render(row, c)}</td>)}</tr>)}</tbody></table></div>;
}


function SalesCurveChart({ rows }: { rows: AnyRow[] }) {
  const data = [...rows].sort((a, b) => String(a.date ?? "").localeCompare(String(b.date ?? "")));
  if (!data.length) {
    return <div className="flex min-h-[250px] items-center justify-center rounded-2xl border border-dashed border-slate-200 text-sm text-slate-500 dark:border-emerald-900 dark:text-emerald-100/50">Belum ada penjualan pada periode ini.</div>;
  }

  const width = 920, height = 290;
  const left = 18, right = 18, top = 24, bottom = 42;
  const plotW = width - left - right, plotH = height - top - bottom;
  const values = data.map(row => Math.max(0, Number(row.sales ?? 0)));
  const max = Math.max(1, ...values);
  const points = values.map((value, index) => ({
    x: left + (data.length === 1 ? plotW / 2 : (index / (data.length - 1)) * plotW),
    y: top + plotH - (value / max) * plotH,
    value,
    date: data[index].date,
  }));
  const linePath = points.length === 1
    ? `M ${points[0].x} ${points[0].y} l 0.01 0`
    : points.reduce((path, point, index) => {
        if (index === 0) return `M ${point.x} ${point.y}`;
        const previous = points[index - 1];
        const control = (point.x - previous.x) / 2;
        return `${path} C ${previous.x + control} ${previous.y}, ${point.x - control} ${point.y}, ${point.x} ${point.y}`;
      }, "");
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${top + plotH} L ${points[0].x} ${top + plotH} Z`;
  const labelIndexes = [...new Set([0, Math.floor((data.length - 1) / 3), Math.floor(((data.length - 1) * 2) / 3), data.length - 1])];

  return <div className="w-full">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs font-semibold uppercase tracking-[.14em] text-slate-500 dark:text-emerald-100/50">Akumulasi per hari</p><p className="mt-1 text-lg font-bold tracking-tight text-slate-950 dark:text-white">{money(values.reduce((sum, value) => sum + value, 0))}</p></div>
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-emerald-100/55"><span className="h-2 w-2 rounded-full bg-emerald-500"/>Penjualan POS · PAID</div>
    </div>
    <div className="overflow-hidden rounded-2xl bg-gradient-to-b from-emerald-50/80 to-white px-2 pt-3 dark:from-emerald-950/35 dark:to-[var(--erp-tone-18121d)] sm:px-4">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Grafik kurva penjualan harian" className="h-auto w-full overflow-visible">
        <defs>
          <linearGradient id="ownerSalesArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#10b981" stopOpacity=".28"/><stop offset="100%" stopColor="#10b981" stopOpacity="0"/></linearGradient>
          <filter id="ownerSalesGlow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        {[0, 1, 2, 3].map(i => {
          const y = top + (plotH / 3) * i;
          return <g key={i}><line x1={left} x2={width - right} y1={y} y2={y} stroke="currentColor" opacity=".10" strokeDasharray="4 7"/><text x={left} y={y - 7} fill="currentColor" opacity=".48" fontSize="11">{money(max * (1 - i / 3)).replace(",00", "")}</text></g>;
        })}
        <path d={areaPath} fill="url(#ownerSalesArea)"/>
        <path d={linePath} fill="none" stroke="#059669" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" filter="url(#ownerSalesGlow)"/>
        {points.map((point, index) => <g key={`${point.date}-${index}`}><title>{`${dateText(point.date)}: ${money(point.value)}`}</title><circle cx={point.x} cy={point.y} r={data.length > 35 ? 2.8 : 4.2} fill="#064e3b" stroke="#a7f3d0" strokeWidth="2"/></g>)}
        {labelIndexes.map(index => <text key={index} x={points[index].x} y={height - 12} textAnchor={index === 0 ? "start" : index === data.length - 1 ? "end" : "middle"} fill="currentColor" opacity=".58" fontSize="11">{dateText(data[index].date)}</text>)}
      </svg>
    </div>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-emerald-100/50"><span>{data.length} hari dalam data tren</span><span>Nilai tertinggi harian: <strong className="text-slate-800 dark:text-emerald-100">{money(max)}</strong></span></div>
  </div>;
}

function DataNotice({ text }: { text: string }) {
  return <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/25 dark:text-amber-200"><CircleAlert size={16} className="mt-0.5 shrink-0" />{text}</div>;
}

export default function OwnerReportPage() {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [section, setSection] = useState<SectionKey>("overview");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const [state, setState] = useState<DataState>({
    owner: null, purchases: blank, receipts: blank, deliveries: blank, inventory: blank,
    suppliers: blank, customers: blank, attendance: blank, opname: blank, petty: blank,
    accounts: blank, payments: blank, payables: blank, manufacture: blank, manufactureOrders: blank,
  });

  const load = useCallback(async () => {
    if (!from || !to || from > to) { setError("Rentang tanggal tidak valid. Periksa tanggal awal dan akhir."); return; }
    setLoading(true); setError("");
    const month = Number(to.slice(5, 7)), year = Number(to.slice(0, 4));
    const query = `?start=${encodeURIComponent(from)}&end=${encodeURIComponent(to)}`;
    const [ownerResult, purchases, receipts, deliveries, inventory, suppliers, customers, attendance, opname, petty, accounts, payments, payables, manufacture, manufactureOrders] = await Promise.all([
      fetch(`/api/laporan/owner?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { cache: "no-store" }).then(async r => {
        const p = await r.json(); if (!r.ok || !p.success) throw new Error(p.message || "Laporan owner gagal dimuat"); return p as OwnerPayload;
      }).catch(e => e instanceof Error ? e : new Error("Laporan owner gagal dimuat")),
      readEndpoint("/api/laporan/purchase"), readEndpoint(`/api/laporan/barang-masuk${query}`),
      readEndpoint(`/api/laporan/barang-keluar${query}`), readEndpoint("/api/laporan/inventory"),
      readEndpoint("/api/laporan/supplier"), readEndpoint(`/api/laporan/customer${query}`),
      readEndpoint(`/api/laporan/attendance?month=${month}&year=${year}`), readEndpoint("/api/laporan/stock-opname"),
      readEndpoint("/api/petty-cash"), readEndpoint("/api/petty-cash/accounts"), readEndpoint("/api/payment"),
      readEndpoint("/api/purchase-payable"), readEndpoint("/api/manufacture"), readEndpoint("/api/manufacture/orders"),
    ]);
    if (ownerResult instanceof Error) { setError(ownerResult.message); setLoading(false); return; }
    setState({ owner: ownerResult, purchases, receipts, deliveries, inventory, suppliers, customers, attendance, opname, petty, accounts, payments, payables, manufacture, manufactureOrders });
    setUpdatedAt(new Date()); setLoading(false);
  }, [from, to]);

  useEffect(() => { void load(); }, [load]);

  const summary = state.owner?.summary ?? {};
  const outlets = state.owner?.outlets ?? [];
  const trend = state.owner?.trend ?? [];
  const salesRows: AnyRow[] = Array.isArray(state.owner?.details?.sales) ? state.owner!.details!.sales : [];
  const salesItemRows = salesRows.flatMap((sale: AnyRow) => (Array.isArray(sale.items) ? sale.items : []).map((item: AnyRow) => ({
    receiptNumber: sale.number ?? sale.saleNumber ?? sale.invoiceNumber ?? `POS-${sale.id ?? "—"}`,
    saleDate: sale.saleDate ?? sale.createdAt, outletName: sale.outlet?.name ?? "—",
    cashierName: sale.user?.fullname ?? sale.user?.username ?? "—",
    itemName: item.menu?.name ?? item.barang?.name ?? item.name ?? "Item tidak bernama",
    qty: item.qty ?? item.quantity ?? 0, price: item.price ?? item.unitPrice ?? 0,
    total: item.total ?? item.subtotal ?? Number(item.qty ?? item.quantity ?? 0) * Number(item.price ?? item.unitPrice ?? 0),
  })));

  const filterRows = useCallback((rows: AnyRow[]) => {
    const q = search.trim().toLocaleLowerCase("id");
    return q ? rows.filter(row => JSON.stringify(row).toLocaleLowerCase("id").includes(q)) : rows;
  }, [search]);

  const purchases = useMemo(() => state.purchases.rows.filter(row => {
    const d = String(row.date ?? row.purchaseDate ?? row.createdAt ?? "").slice(0, 10);
    return !d || (d >= from && d <= to);
  }), [state.purchases.rows, from, to]);
  const cashRows = state.petty.rows.filter(row => {
    const d = String(row.trxDate ?? row.createdAt ?? "").slice(0, 10); return !d || (d >= from && d <= to);
  });
  const paymentRows = state.payments.rows.filter(row => {
    const d = String(row.paymentDate ?? row.createdAt ?? "").slice(0, 10); return !d || (d >= from && d <= to);
  });
  const payableRows = state.payables.rows;
  const pettyIn = cashRows.filter(r => String(r.type).toUpperCase() === "IN" && String(r.status).toUpperCase() === "APPROVED").reduce((s, r) => s + Number(r.amount ?? 0), 0);
  const pettyOut = cashRows.filter(r => String(r.type).toUpperCase() === "OUT" && String(r.status).toUpperCase() === "APPROVED").reduce((s, r) => s + Number(r.amount ?? 0), 0);
  const currentSection = sections.find(s => s.key === section) ?? sections[0];
  const totalPayable = payableRows.reduce((s, r) => s + Math.max(0, Number(r.outstanding ?? 0)), 0);
  const pendingCount = Number(summary.pendingPayments ?? 0) + Number(summary.pendingPettyCash ?? 0) + Number(summary.lowStockCount ?? 0);

  const buildWhatsAppMessage = () => {
    const profit = state.owner?.profit ?? {};
    const overdue = payableRows.filter(r => r.dueDate && String(r.dueDate).slice(0, 10) < initialTo && Number(r.outstanding ?? 0) > 0).length;
    return [
      "*LAPORAN OWNER | PT. MITRA GARAM BOGATAMA*", "━━━━━━━━━━━━━━━━━━━━",
      `📅 *Periode:* ${dateText(from)} – ${dateText(to)}`,
      `🛒 *Penjualan POS:* ${money(summary.salesTotal)}`,
      `🧾 *Transaksi PAID:* ${number(summary.salesTransactions)}`,
      `🏷️ *Diskon POS:* ${money(profit.discount ?? summary.salesDiscountTotal)}`,
      `📦 *Estimasi HPP:* ${profit.costOfGoodsSold == null ? "Belum tersedia" : money(profit.costOfGoodsSold)}`,
      `📈 *Estimasi laba kotor:* ${profit.grossProfit == null ? "Belum tersedia" : money(profit.grossProfit)}`,
      `🔎 *Cakupan HPP:* ${number(profit.costCoveragePercentage)}%`,
      `🧺 *Total pembelian:* ${money(summary.totalPurchase)}`,
      `💳 *Sisa utang supplier:* ${money(totalPayable)}`,
      `⏰ *Tagihan lewat jatuh tempo:* ${number(overdue)}`,
      `🏦 *Saldo petty cash:* ${money(state.petty.payload?.summary?.currentBalance ?? state.owner?.finance?.pettyCashCurrentBalance)}`,
      `📊 *Nilai stok saat ini:* ${money(summary.totalInventoryValue)}`,
      `🏬 *Outlet aktif:* ${number(summary.activeOutlets)}`,
      `⚠️ *Indikator perhatian:* ${number(pendingCount)}`,
      "━━━━━━━━━━━━━━━━━━━━",
      "*Catatan:* Laba kotor adalah estimasi berdasarkan BOM aktif dan biaya bahan saat ini, bukan HPP historis. Laba bersih belum disajikan karena biaya operasional dan retur belum lengkap. Nilai stok, saldo kas, dan utang merupakan posisi saat laporan dibuka.",
      "", "Laporan dibuat otomatis dari MGB ERP.",
    ].join("\n");
  };

  const copyWhatsAppMessage = async () => {
    const message = buildWhatsAppMessage();
    try { await navigator.clipboard.writeText(message); setCopyStatus("Pesan berhasil disalin."); }
    catch {
      const el = document.createElement("textarea"); el.value = message; el.style.position = "fixed"; el.style.opacity = "0";
      document.body.appendChild(el); el.select(); const copied = document.execCommand("copy"); el.remove();
      setCopyStatus(copied ? "Pesan berhasil disalin." : "Tidak dapat menyalin otomatis. Gunakan tombol WhatsApp Web.");
    }
    window.setTimeout(() => setCopyStatus(""), 3500);
  };
  const exportWhatsApp = () => window.open(`https://web.whatsapp.com/send?text=${encodeURIComponent(buildWhatsAppMessage())}`, "_blank", "noopener,noreferrer");

  const exportCsv = () => {
    const rows: (string | number)[][] = [
      ["LAPORAN OWNER - PT. MITRA GARAM BOGATAMA"], ["Periode", from, "s/d", to], [], ["Indikator", "Nilai"],
      ["Penjualan POS", Number(summary.salesTotal ?? 0)], ["Jumlah transaksi POS", Number(summary.salesTransactions ?? 0)],
      ["Pembelian pusat", Number(summary.centralPurchaseTotal ?? 0)], ["Pembelian outlet", Number(summary.outletPurchaseTotal ?? 0)],
      ["Total pembelian", Number(summary.totalPurchase ?? 0)], ["Persediaan pusat (snapshot)", Number(summary.centralInventoryValue ?? 0)],
      ["Persediaan outlet (snapshot)", Number(summary.outletInventoryValue ?? 0)], ["Utang supplier (snapshot)", Number(summary.outstandingPayables ?? 0)],
      ["Waste disetujui", Number(summary.approvedWasteValue ?? 0)], [], ["PERFORMA OUTLET", "KODE", "PENJUALAN", "PEMBELIAN", "NILAI STOK", "WASTE"],
      ...outlets.map((o: AnyRow) => [o.name ?? "-", o.code ?? "-", Number(o.sales ?? 0), Number(o.purchases ?? 0), Number(o.inventoryValue ?? 0), Number(o.wasteValue ?? 0)]),
    ];
    const csv = rows.map(row => row.map(cell => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a"); a.href = url; a.download = `laporan-owner-${from}-${to}.csv`; a.click(); URL.revokeObjectURL(url);
  };

  const exportPdf = async () => {
    if (!state.owner) return;
    setExportingPdf(true);
    try {
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const w = pdf.internal.pageSize.getWidth(), margin = 12;
      const green = [6, 78, 59] as [number, number, number];
      pdf.setFillColor(...green); pdf.rect(0, 0, w, 31, "F");
      pdf.setTextColor(255, 255, 255); pdf.setFont("helvetica", "bold"); pdf.setFontSize(18); pdf.text("LAPORAN OWNER", margin, 12);
      pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.text("PT. MITRA GARAM BOGATAMA", margin, 19); pdf.text(`Periode: ${from} s/d ${to}`, margin, 25);
      pdf.setTextColor(30, 41, 59); pdf.setFont("helvetica", "bold"); pdf.setFontSize(11); pdf.text("Ringkasan untuk Owner", margin, 39);
      autoTable(pdf, { startY: 42, head: [["Indikator", "Nilai", "Keterangan"]], body: [
        ["Penjualan POS", money(summary.salesTotal), `${number(summary.salesTransactions)} transaksi PAID`],
        ["Diskon POS", money(state.owner?.profit?.discount ?? summary.salesDiscountTotal), "Diskon tercatat pada POS"],
        ["Estimasi HPP", state.owner?.profit?.costOfGoodsSold == null ? "Belum tersedia" : money(state.owner?.profit?.costOfGoodsSold), "BOM aktif + biaya bahan saat ini"],
        ["Estimasi laba kotor", state.owner?.profit?.grossProfit == null ? "Belum tersedia" : money(state.owner?.profit?.grossProfit), `${number(state.owner?.profit?.costCoveragePercentage)}% cakupan HPP`],
        ["Total pembelian", money(summary.totalPurchase), `Pusat ${money(summary.centralPurchaseTotal)} / Outlet ${money(summary.outletPurchaseTotal)}`],
        ["Sisa utang supplier", money(totalPayable), "Posisi saat laporan dibuka"],
        ["Petty cash", money(state.petty.payload?.summary?.currentBalance ?? state.owner?.finance?.pettyCashCurrentBalance), "Saldo sesuai API petty cash"],
        ["Nilai persediaan", money(summary.totalInventoryValue), "Snapshot stok saat ini"],
        ["Waste disetujui", money(summary.approvedWasteValue), "Pusat + outlet"],
        ["Stok nol/negatif", number(summary.lowStockCount), "Gabungan gudang pusat dan outlet"],
      ], theme: "grid", headStyles: { fillColor: green, textColor: 255 }, alternateRowStyles: { fillColor: [245, 250, 247] }, styles: { font: "helvetica", fontSize: 8, cellPadding: 2.5 }, margin: { left: margin, right: margin } });
      let y = (pdf as any).lastAutoTable?.finalY + 8 || 105;
      const add = (title: string, head: string[], body: (string | number)[][]) => {
        if (y > 175) { pdf.addPage(); y = 16; }
        pdf.setTextColor(...green); pdf.setFont("helvetica", "bold"); pdf.setFontSize(11); pdf.text(title, margin, y);
        autoTable(pdf, { startY: y + 2, head: [head], body: body.length ? body : [["Tidak ada data", ...Array(Math.max(0, head.length - 1)).fill("—")]], theme: "grid", headStyles: { fillColor: green, textColor: 255 }, alternateRowStyles: { fillColor: [220, 252, 231] }, styles: { font: "helvetica", fontSize: 7, cellPadding: 2 }, margin: { left: margin, right: margin } });
        y = ((pdf as any).lastAutoTable?.finalY ?? y + 10) + 8;
      };
      add("Performa Outlet", ["Outlet", "Kode", "Penjualan", "Pembelian", "Nilai stok", "Waste"], outlets.map(o => [String(o.name ?? "—"), String(o.code ?? "—"), money(o.sales), money(o.purchases), money(o.inventoryValue), money(o.wasteValue)]));
      add("Rincian Struk Penjualan", ["No. struk", "Tanggal", "Outlet", "Kasir", "Total"], salesRows.map(s => [String(s.number ?? s.saleNumber ?? s.invoiceNumber ?? `POS-${s.id ?? "—"}`), dateText(s.saleDate ?? s.createdAt), String(s.outlet?.name ?? "—"), String(s.user?.fullname ?? s.user?.username ?? "—"), money(s.total)]));
      add("Rincian Item Penjualan", ["No. struk", "Item", "Qty", "Harga", "Total"], salesItemRows.map(i => [String(i.receiptNumber), String(i.itemName), number(i.qty), money(i.price), money(i.total)]));
      add("Purchase Order", ["No. PO", "Tanggal", "Supplier", "Status", "Total"], purchases.map(r => [String(r.number ?? "—"), dateText(r.date ?? r.purchaseDate ?? r.createdAt), String(r.supplier?.name ?? r.supplier ?? "—"), String(r.status ?? "—"), money(r.total)]));
      add("Utang Supplier", ["No. transaksi", "Invoice", "Supplier", "Jatuh tempo", "Nilai", "Dibayar", "Sisa"], payableRows.map(r => [String(r.transactionNumber ?? "—"), String(r.invoiceNumber ?? "—"), String(r.supplierName ?? r.supplier?.name ?? "—"), dateText(r.dueDate), money(r.amount), money(r.paidAmount), money(r.outstanding)]));
      add("Mutasi Petty Cash", ["Nomor", "Tanggal", "Jenis", "Kategori", "Keterangan", "Nominal", "Status"], cashRows.map(r => [String(r.number ?? "—"), dateText(r.trxDate ?? r.createdAt), String(r.type ?? "—"), String(r.category ?? "—"), String(r.description ?? "—"), money(r.amount), String(r.status ?? "—")]));
      add("Persediaan", ["Kode", "Barang", "Kategori", "Satuan", "Stok", "Harga beli", "Harga jual"], state.inventory.rows.map(r => [String(r.code ?? "—"), String(r.name ?? "—"), String(r.category ?? "—"), String(r.unit ?? "—"), number(r.stock), money(r.purchasePrice), money(r.sellingPrice)]));
      add("Penerimaan Barang", ["Nomor", "Tanggal", "Supplier", "Invoice", "Status"], state.receipts.rows.map(r => [String(r.number ?? "—"), dateText(r.receiptDate), String(r.supplier?.name ?? "—"), String(r.invoiceNumber ?? "—"), String(r.status ?? "—")]));
      add("Barang Keluar / Delivery", ["Nomor", "Tanggal", "Customer", "Status", "Nominal"], state.deliveries.rows.map(r => [String(r.number ?? "—"), dateText(r.deliveryDate), String(r.customer?.name ?? "—"), String(r.status ?? "—"), money(r.totalNominal)]));
      add("Produksi", ["Nomor order", "Tanggal", "Outlet", "Status", "Baris item"], (state.manufactureOrders.rows.length ? state.manufactureOrders.rows : state.manufacture.rows).map(r => [String(r.number ?? "—"), dateText(r.createdAt ?? r.productionDate), String(r.outlet?.name ?? "—"), String(r.status ?? "—"), number(r.items?.length ?? 0)]));
      add("Pembayaran Supplier", ["No. pembayaran", "Tanggal", "Supplier", "Metode", "Nominal", "Status"], paymentRows.map(r => [String(r.number ?? "—"), dateText(r.paymentDate ?? r.createdAt), String(r.supplier?.name ?? r.supplierName ?? "—"), String(r.method ?? "—"), money(r.amount), String(r.status ?? "—")]));
      add("Akun Petty Cash", ["Kode", "Akun", "Outlet", "Saldo awal", "Saldo sekarang"], (state.accounts.rows.length ? state.accounts.rows : state.petty.payload?.accounts ?? []).map(r => [String(r.code ?? "—"), String(r.name ?? "—"), String(r.outlet?.name ?? "Pusat"), money(r.openingBalance), money(r.currentBalance)]));
      add("Stock Opname", ["Kode", "Tanggal", "Outlet", "Status", "Jumlah item", "Selisih"], state.opname.rows.map(r => [String(r.code ?? "—"), dateText(r.date), String(r.outlet?.name ?? "Pusat"), String(r.status ?? "—"), number(r.totalItem ?? r.items?.length ?? 0), number(r.totalDifference ?? 0)]));
      add("Supplier", ["Supplier", "Kota", "Jumlah PO", "Nilai PO", "Transaksi terakhir"], state.suppliers.rows.map(r => [String(r.name ?? "—"), String(r.city ?? "—"), number(r.totalPO), money(r.totalValue), dateText(r.lastTransaction)]));
      add("Customer & Delivery", ["Customer", "Kota", "Jumlah delivery", "Total qty", "Nominal"], state.customers.rows.map(r => [String(r.name ?? "—"), String(r.city ?? "—"), number(r.totalDelivery), number(r.totalQty), money(r.totalNominal)]));
      add("Kehadiran Karyawan", ["NIK", "Nama", "Departemen", "Hadir", "Checkout", "Belum pulang"], state.attendance.rows.map(r => [String(r.nik ?? "—"), String(r.name ?? "—"), String(r.department ?? "—"), number(r.totalHadir), number(r.totalSelesai), number(r.totalBelumPulang)]));
      const pages = pdf.getNumberOfPages();
      for (let p = 1; p <= pages; p++) { pdf.setPage(p); const h = pdf.internal.pageSize.getHeight(); pdf.setDrawColor(167, 243, 208); pdf.line(margin, h - 10, w - margin, h - 10); pdf.setFontSize(7); pdf.setTextColor(100, 116, 139); pdf.text("MGB ERP • Laporan Owner • Stok/utang/kas merupakan posisi saat laporan dibuka", margin, h - 5); pdf.text(`${p}/${pages}`, w - margin, h - 5, { align: "right" }); }
      pdf.save(`laporan-owner-${from}-${to}.pdf`);
    } catch (e) { console.error("Gagal ekspor PDF laporan owner", e); alert("PDF gagal dibuat. Pastikan package jspdf dan jspdf-autotable terpasang (npm install jspdf jspdf-autotable)."); }
    finally { setExportingPdf(false); }
  };

  const table = (rows: AnyRow[], cols: { key: string; label: string; kind?: "money" | "number" | "date" }[], err?: string) => <>
    {err && <DataNotice text={`Sumber data belum berhasil dimuat: ${err}. Periksa akses API dan sesi login.`} />}
    <DataTable rows={filterRows(rows)} columns={cols} />
  </>;

  return <main className="owner-report-page min-h-screen bg-[#f2f6f3] px-3 py-4 text-slate-900 dark:bg-[#04130e] dark:text-emerald-50 sm:px-6 sm:py-7 lg:px-8">
    <style jsx global>{`
      html.dark .owner-report-page { background:var(--erp-legacy-0f0b12)!important; color:#ecfdf5!important; }
      html.dark .owner-report-page input { color-scheme:dark; }
      @media print { .owner-report-page { background:#fff!important; color:#111827!important; } .no-print { display:none!important; } }
    `}</style>
    <div className="mx-auto max-w-[1600px] space-y-5">
      <header className="relative isolate overflow-hidden rounded-[30px] bg-[#06271d] p-5 text-white shadow-[0_28px_80px_-30px_rgba(6,78,59,.72)] ring-1 ring-emerald-900/10 sm:p-8 lg:p-10">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_82%_8%,rgba(52,211,153,.32),transparent_34%),radial-gradient(ellipse_at_10%_100%,rgba(180,138,64,.16),transparent_35%),linear-gradient(125deg,#061b14_0%,#064e3b_58%,#087653_100%)]" />
        <div className="pointer-events-none absolute -right-20 -top-28 -z-10 h-80 w-80 rounded-full border border-emerald-200/10" />
        <div className="flex flex-col justify-between gap-7 xl:flex-row xl:items-end">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200/20 bg-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[.18em] text-emerald-200"><Activity size={14}/> Executive intelligence</div>
            <p className="mt-5 text-xs font-semibold uppercase tracking-[.2em] text-emerald-100/65">PT. MITRA GARAM BOGATAMA</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-.05em] sm:text-5xl lg:text-[3.5rem]">Laporan Owner</h1>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-emerald-50/70">Pusat kendali performa perusahaan. Pantau penjualan, profitabilitas, arus kas, pembelian, persediaan, dan kinerja outlet dalam satu tampilan.</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-emerald-100/65">
              <span className="inline-flex items-center gap-2"><CalendarDays size={14}/> {dateText(from)} – {dateText(to)}</span>
              {updatedAt && <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300"/> Diperbarui {updatedAt.toLocaleTimeString("id-ID", { hour:"2-digit", minute:"2-digit" })}</span>}
            </div>
          </div>
          <div className="no-print flex flex-wrap gap-2">
            <button onClick={() => void load()} disabled={loading} className="rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-semibold transition hover:bg-white/15 disabled:opacity-50"><RefreshCw size={15} className={`mr-2 inline ${loading ? "animate-spin" : ""}`}/>{loading ? "Memuat..." : "Perbarui"}</button>
            <button onClick={exportCsv} disabled={!state.owner} className="rounded-xl bg-emerald-300 px-4 py-2.5 text-sm font-bold text-emerald-950 transition hover:bg-emerald-200 disabled:opacity-50"><Download size={15} className="mr-2 inline"/>CSV</button>
            <button onClick={() => void exportPdf()} disabled={!state.owner || exportingPdf} className="rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-semibold transition hover:bg-white/15 disabled:opacity-50"><FileText size={15} className="mr-2 inline"/>{exportingPdf ? "Membuat PDF..." : "PDF"}</button>
            <button onClick={exportWhatsApp} disabled={!state.owner} className="rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-bold text-[#063b25] transition hover:bg-[#4be384] disabled:opacity-50"><MessageCircle size={15} className="mr-2 inline"/>WhatsApp</button>
            <button onClick={() => void copyWhatsAppMessage()} disabled={!state.owner} className="rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-semibold transition hover:bg-white/15 disabled:opacity-50"><Copy size={15} className="mr-2 inline"/>Salin</button>
            <button onClick={() => window.print()} className="rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-semibold transition hover:bg-white/15">Cetak</button>
          </div>
        </div>
      </header>

      {copyStatus && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">{copyStatus}</div>}
      <section className="no-print rounded-2xl border border-slate-200/80 bg-card p-4 shadow-sm dark:border-emerald-900/70 dark:bg-[var(--erp-tone-18121d)]">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end">
          <div className="flex items-center gap-2 text-sm font-bold"><CalendarDays size={18} className="text-emerald-600"/> Periode laporan</div>
          <div className="grid flex-1 gap-3 sm:grid-cols-2 xl:max-w-xl">
            <label className="grid gap-1.5 text-xs font-semibold text-slate-500 dark:text-emerald-100/55">Dari tanggal<input type="date" value={from} max={to} onChange={e=>setFrom(e.target.value)} className="rounded-xl border border-slate-200 bg-card px-3 py-2.5 text-sm text-slate-900 dark:border-emerald-900 dark:bg-[var(--erp-tone-130e16)] dark:text-white"/></label>
            <label className="grid gap-1.5 text-xs font-semibold text-slate-500 dark:text-emerald-100/55">Sampai tanggal<input type="date" value={to} min={from} max={initialTo} onChange={e=>setTo(e.target.value)} className="rounded-xl border border-slate-200 bg-card px-3 py-2.5 text-sm text-slate-900 dark:border-emerald-900 dark:bg-[var(--erp-tone-130e16)] dark:text-white"/></label>
          </div>
          <label className="relative block xl:ml-auto xl:w-72"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari pada bagian aktif..." className="w-full rounded-xl border border-slate-200 bg-card py-2.5 pl-9 pr-3 text-sm dark:border-emerald-900 dark:bg-[var(--erp-tone-130e16)]"/></label>
          <button onClick={()=>void load()} disabled={loading} className="rounded-xl bg-[#0b3b2c] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#126044] disabled:opacity-50">Terapkan</button>
        </div>
      </section>

      {error && <DataNotice text={error}/>}
      {loading && !state.owner && <Panel title="Memuat laporan"><div className="flex items-center justify-center gap-3 py-8 text-sm text-slate-500"><RefreshCw size={18} className="animate-spin"/> Mengambil data laporan perusahaan...</div></Panel>}
      {state.owner && <>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric title="Penjualan POS" value={money(summary.salesTotal)} note={`${number(summary.salesTransactions)} transaksi PAID pada periode`} icon={ArrowUpRight} tone="green"/>
          <Metric title="Total pembelian" value={money(summary.totalPurchase)} note={`Pusat ${money(summary.centralPurchaseTotal)} · Outlet ${money(summary.outletPurchaseTotal)}`} icon={ShoppingCart}/>
          <Metric title="Nilai persediaan" value={money(summary.totalInventoryValue)} note="Snapshot stok saat laporan diambil" icon={Boxes}/>
          <Metric title="Utang supplier" value={money(summary.outstandingPayables)} note="Outstanding dari PurchasePayable saat ini" icon={Wallet} tone={Number(summary.outstandingPayables)>0?"amber":"green"}/>
        </section>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric title="Barang aktif" value={number(summary.activeItems)} note="Master barang aktif" icon={Package}/>
          <Metric title="Supplier" value={number(summary.suppliers)} note="Jumlah supplier terdaftar" icon={Truck}/>
          <Metric title="Outlet aktif" value={number(summary.activeOutlets)} note="Outlet aktif di master" icon={Store}/>
          <Metric title="Indikator perhatian" value={number(pendingCount)} note={`${number(summary.pendingPayments)} pembayaran · ${number(summary.pendingPettyCash)} petty cash · ${number(summary.lowStockCount)} stok nol/negatif`} icon={CircleAlert} tone="amber"/>
        </section>

        <section className="grid items-start gap-4 xl:grid-cols-[290px_minmax(0,1fr)]">
          <Panel title="Navigasi laporan" subtitle="Pilih area untuk melihat rincian.">
            <nav className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">{sections.map(item=>{const Icon=item.icon, active=item.key===section; return <button key={item.key} onClick={()=>setSection(item.key)} className={`group flex items-start gap-3 rounded-xl border p-3 text-left transition ${active?"border-emerald-600 bg-emerald-50 shadow-sm dark:border-emerald-500 dark:bg-emerald-400/10":"border-slate-200 hover:border-emerald-300 hover:bg-slate-50 dark:border-emerald-950 dark:hover:bg-emerald-900/20"}`}>
              <span className={`rounded-lg p-2 ${active?"bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200":"bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-emerald-100/60"}`}><Icon size={17}/></span>
              <span className="min-w-0"><span className="block text-sm font-bold text-slate-900 dark:text-white">{item.title}</span><span className="mt-1 block text-xs leading-5 text-slate-500 dark:text-emerald-100/50">{item.subtitle}</span></span>
            </button>})}</nav>
          </Panel>
          <Panel title={currentSection.title} subtitle={currentSection.subtitle}>
            {section==="overview" && <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-slate-50 p-4 dark:bg-white/5"><p className="text-xs text-slate-500 dark:text-emerald-100/50">Gudang pusat</p><p className="mt-1 text-lg font-bold">{money(summary.centralInventoryValue)}</p></div><div className="rounded-xl bg-slate-50 p-4 dark:bg-white/5"><p className="text-xs text-slate-500 dark:text-emerald-100/50">Seluruh outlet</p><p className="mt-1 text-lg font-bold">{money(summary.outletInventoryValue)}</p></div><div className="rounded-xl bg-slate-50 p-4 dark:bg-white/5"><p className="text-xs text-slate-500 dark:text-emerald-100/50">Waste disetujui</p><p className="mt-1 text-lg font-bold">{money(summary.approvedWasteValue)}</p></div></div>
              <Panel title="Tren penjualan" subtitle="Kurva penjualan harian berdasarkan transaksi POS berstatus PAID."><SalesCurveChart rows={trend}/></Panel>
              <Panel title="Performa outlet"><DataTable rows={filterRows(outlets)} columns={[{key:"name",label:"Outlet"},{key:"code",label:"Kode"},{key:"sales",label:"Penjualan",kind:"money"},{key:"purchases",label:"Pembelian",kind:"money"},{key:"inventoryValue",label:"Nilai stok",kind:"money"},{key:"wasteValue",label:"Waste",kind:"money"}]}/></Panel>
            </div>}
            {section==="sales" && <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2"><Metric title="Penjualan POS" value={money(summary.salesTotal)} note="Hanya transaksi PAID dalam periode" icon={ShoppingCart} tone="green"/><Metric title="Jumlah transaksi" value={number(summary.salesTransactions)} note="Transaksi POS yang dihitung API" icon={ClipboardList}/></div>
              <Panel title="Penjualan harian"><DataTable rows={filterRows(trend)} columns={[{key:"date",label:"Tanggal",kind:"date"},{key:"sales",label:"Penjualan",kind:"money"}]}/></Panel>
              <Panel title="Rincian nomor struk" subtitle="Transaksi PAID yang dikembalikan API owner."><DataTable rows={filterRows(salesRows)} columns={[{key:"number",label:"No. struk"},{key:"saleDate",label:"Tanggal",kind:"date"},{key:"outlet.name",label:"Outlet"},{key:"user.fullname",label:"Kasir"},{key:"items.length",label:"Jenis item",kind:"number"},{key:"subtotal",label:"Subtotal",kind:"money"},{key:"discount",label:"Diskon",kind:"money"},{key:"total",label:"Total",kind:"money"}]} empty={state.owner?.dataAvailability?.sales?.available?"Tidak ada struk PAID pada periode ini.":"API belum menyediakan rincian struk."}/></Panel>
              <Panel title="Rincian item per struk"><DataTable rows={filterRows(salesItemRows)} columns={[{key:"receiptNumber",label:"No. struk"},{key:"saleDate",label:"Tanggal",kind:"date"},{key:"outletName",label:"Outlet"},{key:"cashierName",label:"Kasir"},{key:"itemName",label:"Menu / barang"},{key:"qty",label:"Qty",kind:"number"},{key:"price",label:"Harga",kind:"money"},{key:"total",label:"Total",kind:"money"}]}/></Panel>
            </div>}
            {section==="profit" && <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <Metric title="Penjualan bersih" value={money(state.owner?.profit?.netSales??summary.salesTotal)} note="POS PAID setelah diskon" icon={TrendingUp} tone="green"/>
                <Metric title="Estimasi HPP terjual" value={state.owner?.profit?.costOfGoodsSold==null?"Belum tersedia":money(state.owner?.profit?.costOfGoodsSold)} note="BOM aktif + averageCost saat ini; bukan HPP historis" icon={Boxes}/>
                <Metric title="Estimasi laba kotor" value={state.owner?.profit?.grossProfit==null?"Belum tersedia":money(state.owner?.profit?.grossProfit)} note="Penjualan bersih dikurangi estimasi HPP" icon={ArrowUpRight} tone={Number(state.owner?.profit?.grossProfit??0)>=0?"green":"red"}/>
                <Metric title="Diskon POS" value={money(state.owner?.profit?.discount??summary.salesDiscountTotal)} note="Diskon yang tercatat" icon={ArrowDownRight} tone="amber"/>
                <Metric title="Cakupan HPP" value={`${number(state.owner?.profit?.costCoveragePercentage)}%`} note={`${number(state.owner?.profit?.costedSalesItemCount)} item dihitung · ${number(state.owner?.profit?.uncostedSalesItemCount)} belum ada biaya`} icon={Activity}/>
                <Metric title="Laba bersih" value="Belum tersedia" note="Biaya operasional, retur, dan biaya non-stok belum lengkap" icon={CircleAlert} tone="amber"/>
              </div>
              <DataNotice text={String(state.owner?.profit?.explanation??"Estimasi laba kotor menggunakan averageCost stok saat ini atau harga beli master sebagai fallback. Angka ini bukan laporan laba rugi final.")}/>
              <Panel title="Rincian transaksi pembelian" subtitle="Pembelian bukan HPP langsung; pembelian dapat menambah persediaan dan belum tentu seluruhnya terjual pada periode yang sama."><DataTable rows={filterRows(purchases)} columns={[{key:"number",label:"No. PO"},{key:"date",label:"Tanggal",kind:"date"},{key:"supplier",label:"Supplier"},{key:"status",label:"Status"},{key:"total",label:"Nilai",kind:"money"}]}/></Panel>
            </div>}
            {section==="cash" && <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric title="Saldo petty cash" value={money(state.petty.payload?.summary?.currentBalance??state.owner?.finance?.pettyCashCurrentBalance)} note="Saldo menurut API petty cash" icon={Wallet} tone="green"/><Metric title="Petty cash masuk" value={money(pettyIn)} note="IN berstatus APPROVED pada periode" icon={ArrowUpRight} tone="green"/><Metric title="Petty cash keluar" value={money(pettyOut)} note="OUT berstatus APPROVED pada periode" icon={ArrowDownRight} tone="red"/><Metric title="Pembayaran tercatat" value={number(paymentRows.length)} note="Payment pada periode terpilih" icon={Banknote}/></div>
              <Panel title="Saldo setiap akun petty cash">{table(state.accounts.rows.length?state.accounts.rows:state.petty.payload?.accounts??[],[{key:"code",label:"Kode"},{key:"name",label:"Akun"},{key:"outlet.name",label:"Outlet"},{key:"openingBalance",label:"Saldo awal",kind:"money"},{key:"currentBalance",label:"Saldo sekarang",kind:"money"}],state.accounts.error)}</Panel>
              <Panel title="Mutasi petty cash"><DataTable rows={filterRows(cashRows)} columns={[{key:"number",label:"Nomor"},{key:"trxDate",label:"Tanggal",kind:"date"},{key:"outlet.name",label:"Outlet"},{key:"type",label:"Jenis"},{key:"category",label:"Kategori"},{key:"description",label:"Keterangan"},{key:"amount",label:"Nominal",kind:"money"},{key:"status",label:"Status"}]}/></Panel>
              <Panel title="Pembayaran supplier"><DataTable rows={filterRows(paymentRows)} columns={[{key:"number",label:"No. pembayaran"},{key:"paymentDate",label:"Tanggal",kind:"date"},{key:"supplier.name",label:"Supplier"},{key:"method",label:"Metode"},{key:"amount",label:"Nominal",kind:"money"},{key:"status",label:"Status"},{key:"referenceNumber",label:"Referensi"}]}/></Panel>
              <DataNotice text="Saldo rekening bank tidak ditampilkan karena sumber data tidak menyediakan model rekening bank/mutasi bank yang dapat dijadikan sumber saldo. Penjualan juga tidak dianggap sebagai saldo kas."/>
            </div>}
            {section==="purchases" && <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><Metric title="Total pembelian" value={money(summary.totalPurchase)} note="Pusat + outlet dari ringkasan API owner" icon={ShoppingCart}/><Metric title="Utang supplier" value={money(totalPayable)} note="Outstanding dari PurchasePayable" icon={Wallet} tone="amber"/><Metric title="Tagihan jatuh tempo" value={number(payableRows.filter(r=>r.dueDate&&String(r.dueDate).slice(0,10)<initialTo&&Number(r.outstanding??0)>0).length)} note="Outstanding positif dan lewat jatuh tempo" icon={CircleAlert} tone="red"/></div>
              <Panel title="Purchase Order pusat & outlet">{table(purchases,[{key:"number",label:"No. PO"},{key:"date",label:"Tanggal",kind:"date"},{key:"supplier",label:"Supplier"},{key:"status",label:"Status"},{key:"total",label:"Total",kind:"money"}],state.purchases.error)}</Panel>
              <Panel title="Penerimaan barang pusat"><DataTable rows={filterRows(state.receipts.rows)} columns={[{key:"number",label:"No. penerimaan"},{key:"receiptDate",label:"Tanggal",kind:"date"},{key:"supplier.name",label:"Supplier"},{key:"invoiceNumber",label:"No. invoice"},{key:"status",label:"Status"},{key:"items.length",label:"Jumlah baris",kind:"number"}]}/></Panel>
              <Panel title="Tagihan / utang supplier"><DataTable rows={filterRows(payableRows)} columns={[{key:"transactionNumber",label:"No. transaksi"},{key:"invoiceNumber",label:"No. invoice"},{key:"supplierName",label:"Supplier"},{key:"outletName",label:"Outlet"},{key:"invoiceDate",label:"Tanggal invoice",kind:"date"},{key:"dueDate",label:"Jatuh tempo",kind:"date"},{key:"amount",label:"Nilai tagihan",kind:"money"},{key:"paidAmount",label:"Dibayar",kind:"money"},{key:"outstanding",label:"Sisa utang",kind:"money"},{key:"status",label:"Status"}]}/></Panel>
              <Panel title="Pembayaran supplier"><DataTable rows={filterRows(paymentRows)} columns={[{key:"number",label:"No. pembayaran"},{key:"paymentDate",label:"Tanggal",kind:"date"},{key:"supplier.name",label:"Supplier"},{key:"method",label:"Metode"},{key:"amount",label:"Nominal",kind:"money"},{key:"status",label:"Status"}]}/></Panel>
            </div>}
            {section==="inventory" && <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><Metric title="Nilai stok pusat" value={money(summary.centralInventoryValue)} note="Snapshot Inventory stock × averageCost" icon={Boxes}/><Metric title="Nilai stok outlet" value={money(summary.outletInventoryValue)} note="Snapshot OutletStock stock × averageCost" icon={Store}/><Metric title="Stok nol/negatif" value={number(summary.lowStockCount)} note="Gabungan gudang pusat dan outlet" icon={CircleAlert} tone="amber"/></div>
              <Panel title="Master barang & stok">{table(state.inventory.rows,[{key:"code",label:"Kode"},{key:"name",label:"Nama barang"},{key:"category",label:"Kategori"},{key:"unit",label:"Satuan"},{key:"stock",label:"Stok master",kind:"number"},{key:"purchasePrice",label:"Harga beli",kind:"money"},{key:"sellingPrice",label:"Harga jual",kind:"money"}],state.inventory.error)}</Panel>
              <Panel title="Barang masuk"><DataTable rows={filterRows(state.receipts.rows)} columns={[{key:"number",label:"Nomor"},{key:"receiptDate",label:"Tanggal",kind:"date"},{key:"supplier.name",label:"Supplier"},{key:"purchase.number",label:"No. PO"},{key:"items.length",label:"Baris item",kind:"number"},{key:"status",label:"Status"}]}/></Panel>
              <Panel title="Barang keluar / delivery"><DataTable rows={filterRows(state.deliveries.rows)} columns={[{key:"number",label:"No. delivery"},{key:"deliveryDate",label:"Tanggal",kind:"date"},{key:"customer.name",label:"Customer"},{key:"status",label:"Status"},{key:"totalNominal",label:"Nilai",kind:"money"}]}/></Panel>
              <Panel title="Stock opname"><DataTable rows={filterRows(state.opname.rows)} columns={[{key:"code",label:"Kode opname"},{key:"date",label:"Tanggal",kind:"date"},{key:"status",label:"Status"},{key:"totalItem",label:"Jumlah item",kind:"number"},{key:"totalDifference",label:"Selisih absolut",kind:"number"}]}/></Panel>
              <Panel title="Order produksi / manufacture"><DataTable rows={filterRows(state.manufactureOrders.rows.length?state.manufactureOrders.rows:state.manufacture.rows)} columns={[{key:"number",label:"Nomor order"},{key:"createdAt",label:"Dibuat",kind:"date"},{key:"outlet.name",label:"Outlet"},{key:"status",label:"Status"},{key:"items.length",label:"Baris bahan/produk",kind:"number"}]}/></Panel>
              <DataNotice text="Nilai aset stok adalah snapshot saat ini, bukan histori persediaan pada akhir periode. Endpoint manufacture membatasi data berdasarkan hak akses akun."/>
            </div>}
            {section==="outlets" && <div className="space-y-4">
              <Panel title="Perbandingan performa outlet" subtitle="Penjualan dan pembelian mengikuti periode; nilai stok adalah snapshot terkini."><DataTable rows={filterRows(outlets)} columns={[{key:"name",label:"Outlet"},{key:"code",label:"Kode"},{key:"sales",label:"Penjualan POS",kind:"money"},{key:"purchases",label:"Pembelian",kind:"money"},{key:"inventoryValue",label:"Nilai stok",kind:"money"},{key:"wasteValue",label:"Waste disetujui",kind:"money"}]}/></Panel>
              <Panel title="Customer & delivery"><DataTable rows={filterRows(state.customers.rows)} columns={[{key:"name",label:"Customer"},{key:"city",label:"Kota"},{key:"totalDelivery",label:"Jumlah delivery",kind:"number"},{key:"totalQty",label:"Total qty",kind:"number"},{key:"totalNominal",label:"Nominal",kind:"money"}]}/></Panel>
              <Panel title="Supplier"><DataTable rows={filterRows(state.suppliers.rows)} columns={[{key:"name",label:"Supplier"},{key:"city",label:"Kota"},{key:"totalPO",label:"Jumlah PO",kind:"number"},{key:"totalValue",label:"Nilai PO",kind:"money"},{key:"lastTransaction",label:"Transaksi terakhir",kind:"date"}]}/></Panel>
              <Panel title="Kehadiran karyawan"><DataTable rows={filterRows(state.attendance.rows)} columns={[{key:"nik",label:"NIK"},{key:"name",label:"Nama"},{key:"department",label:"Departemen"},{key:"totalHadir",label:"Hadir",kind:"number"},{key:"totalSelesai",label:"Sudah checkout",kind:"number"},{key:"totalBelumPulang",label:"Belum checkout",kind:"number"}]}/></Panel>
            </div>}
          </Panel>
        </section>
        <footer className="pb-4 text-center text-xs text-slate-400">MGB ERP · Laporan Owner Terpadu · Data ditampilkan dari endpoint yang tersedia di proyek.</footer>
      </>}
    </div>
  </main>;
}
