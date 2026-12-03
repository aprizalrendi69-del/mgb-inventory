"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  CreditCard,
  FileClock,
  FileText,
  Landmark,
  LayoutDashboard,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Wallet,
  Receipt,
} from "lucide-react";

type Payable = {
  id: number;
  supplierId: number;
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string | null;
  dueDate: string | null;
  amount: number;
  paidAmount: number;
  outstanding: number;
  status: string;
};

type SupplierSummary = {
  id: number;
  name: string;
  total: number;
  count: number;
};

const money = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);

const number = (value: number) =>
  new Intl.NumberFormat("id-ID").format(Number.isFinite(value) ? value : 0);

const dateFormat = (value: string | null) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
};

const getDateValue = (value: string | null) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const shortMoney = (value: number) => {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `Rp ${(value / 1_000_000_000).toFixed(1)} M`;
  if (abs >= 1_000_000) return `Rp ${(value / 1_000_000).toFixed(1)} jt`;
  if (abs >= 1_000) return `Rp ${(value / 1_000).toFixed(0)} rb`;
  return money(value);
};

export default function FinanceDashboardPage() {
  const [rows, setRows] = useState<Payable[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/purchase-payable", {
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok || !Array.isArray(data)) {
        throw new Error(data?.error || "Gagal memuat data hutang supplier.");
      }

      setRows(data);
      setLastUpdated(new Date());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memuat dashboard."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const summary = useMemo(() => {
    const open = rows.filter((row) => Number(row.outstanding) > 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const overdue = open.filter((row) => {
      const due = getDateValue(row.dueDate);
      return due !== null && due.getTime() < today.getTime();
    });

    const suppliers = new Set(open.map((row) => row.supplierId));
    const totalPayable = rows.reduce(
      (sum, row) => sum + Number(row.amount || 0), 0
    );
    const totalPaid = rows.reduce(
      (sum, row) => sum + Number(row.paidAmount || 0), 0
    );
    const totalOutstanding = open.reduce(
      (sum, row) => sum + Number(row.outstanding || 0), 0
    );
    const overdueAmount = overdue.reduce(
      (sum, row) => sum + Number(row.outstanding || 0), 0
    );
    const settledCount = rows.filter(
      (row) => Number(row.outstanding) <= 0
    ).length;
    const paymentProgress =
      totalPayable > 0 ? Math.min(100, (totalPaid / totalPayable) * 100) : 0;

    return {
      openCount: open.length,
      outstanding: totalOutstanding,
      paid: totalPaid,
      totalPayable,
      overdueCount: overdue.length,
      overdueAmount,
      supplierCount: suppliers.size,
      settledCount,
      paymentProgress,
    };
  }, [rows]);

  const topSuppliers = useMemo<SupplierSummary[]>(() => {
    const map = new Map<number, SupplierSummary>();

    for (const row of rows) {
      const outstanding = Number(row.outstanding || 0);
      if (outstanding <= 0) continue;

      const current = map.get(row.supplierId);
      if (current) {
        current.total += outstanding;
        current.count += 1;
      } else {
        map.set(row.supplierId, {
          id: row.supplierId,
          name: row.supplierName || "Supplier",
          total: outstanding,
          count: 1,
        });
      }
    }

    return [...map.values()].sort((a, b) => b.total - a.total).slice(0, 6);
  }, [rows]);

  const recentPayables = useMemo(() => {
    return rows
      .filter((row) => Number(row.outstanding) > 0)
      .sort((a, b) => {
        const dateA = getDateValue(a.dueDate)?.getTime() || 0;
        const dateB = getDateValue(b.dueDate)?.getTime() || 0;
        if (dateA !== dateB) return dateA - dateB;
        const invoiceA = getDateValue(a.invoiceDate)?.getTime() || 0;
        const invoiceB = getDateValue(b.invoiceDate)?.getTime() || 0;
        return invoiceA - invoiceB;
      })
      .slice(0, 6);
  }, [rows]);

  const todayLabel = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const maxSupplier = Math.max(1, ...topSuppliers.map((item) => item.total));
  const overdueRatio =
    summary.outstanding > 0
      ? Math.min(100, (summary.overdueAmount / summary.outstanding) * 100)
      : 0;
  const menus = [
    { title: "Dashboard", href: "/finance/dashboard", icon: LayoutDashboard },
    { title: "Payable", href: "/purchase-payable", icon: FileClock },
    { title: "Payment", href: "/payment", icon: CreditCard },
    { title: "Supplier", href: "/payment/supplier", icon: Building2 },
    { title: "Pengingat", href: "/pengingat-hutang", icon: CalendarClock },
    { title: "Laporan", href: "/financial-report", icon: FileText },
  ];

  if (loading) {
    return (
      <main className="mgb-finance min-h-screen p-5">
        <style jsx global>{`
          .mgb-finance { --finance-bg: #f3f7f4; --finance-panel: #fff; --finance-panel-alt: #f7faf8; color-scheme: light; }
          :global(html.dark) .mgb-finance { --finance-bg: #061b16; --finance-panel: #0d241e; --finance-panel-alt: #102b23; color-scheme: dark; }
          .mgb-finance { background: var(--finance-bg); color: var(--finance-text, #17352b); }
        `}</style>
        <div className="mx-auto max-w-[1840px] animate-pulse">
          <div className="mb-6 h-12 rounded-xl bg-slate-800/70" />
          <div className="grid gap-3 xl:grid-cols-[.94fr_1.55fr_.82fr_.68fr]">
            <div className="h-[490px] rounded-2xl bg-slate-800/70" />
            <div className="h-[490px] rounded-2xl bg-slate-800/70" />
            <div className="h-[490px] rounded-2xl bg-slate-800/70" />
            <div className="h-[490px] rounded-2xl bg-slate-800/70" />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mgb-finance min-h-screen overflow-x-hidden selection:bg-emerald-300/20">
      <style jsx global>{`
        .mgb-finance {
          --finance-bg: #f3f7f4;
          --finance-panel: #ffffff;
          --finance-panel-alt: #f7faf8;
          --finance-text: #17352b;
          --finance-muted: #718278;
          --finance-border: rgba(23, 71, 52, .12);
          --finance-soft: rgba(23, 71, 52, .045);
          color-scheme: light;
          color: var(--finance-text);
          background: var(--finance-bg);
        }
        :global(html.dark) .mgb-finance {
          --finance-bg: #061b16;
          --finance-panel: #0d241e;
          --finance-panel-alt: #102b23;
          --finance-text: #f1f7f3;
          --finance-muted: #91a69a;
          --finance-border: rgba(167, 211, 187, .12);
          --finance-soft: rgba(255, 255, 255, .035);
          color-scheme: dark;
        }
        .mgb-finance * { scrollbar-width: thin; scrollbar-color: rgba(110,231,183,.22) transparent; }
        .mgb-finance .finance-panel {
          background: linear-gradient(145deg, var(--finance-panel), var(--finance-panel-alt));
          border-color: var(--finance-border);
          box-shadow: 0 18px 50px -34px rgba(11, 47, 31, .32);
        }
        :global(html.dark) .mgb-finance .finance-panel {
          box-shadow: 0 16px 42px -28px rgba(0, 0, 0, .82);
        }
        .mgb-finance .finance-muted { color: var(--finance-muted) !important; }
        .mgb-finance .finance-text { color: var(--finance-text) !important; }
        .mgb-finance .finance-border { border-color: var(--finance-border) !important; }
        /* Light palette: remap fixed dark-surface utility colors without changing layout. */
        :global(html:not(.dark)) .mgb-finance .text-white,
        :global(html:not(.dark)) .mgb-finance .text-slate-100,
        :global(html:not(.dark)) .mgb-finance .text-slate-200 {
          color: #17352b !important;
        }
        :global(html:not(.dark)) .mgb-finance .text-slate-300 { color: #496457 !important; }
        :global(html:not(.dark)) .mgb-finance .text-slate-400 { color: #647b70 !important; }
        :global(html:not(.dark)) .mgb-finance .text-slate-500 { color: #7b8d83 !important; }
        :global(html:not(.dark)) .mgb-finance .border-white\\/10,
        :global(html:not(.dark)) .mgb-finance .border-white\\/\\[\\.065\\],
        :global(html:not(.dark)) .mgb-finance .border-white\\/\\[\\.055\\] {
          border-color: rgba(23, 71, 52, .12) !important;
        }
        :global(html:not(.dark)) .mgb-finance .bg-white\\/\\[\\.04\\],
        :global(html:not(.dark)) .mgb-finance .bg-white\\/\\[\\.035\\],
        :global(html:not(.dark)) .mgb-finance .bg-white\\/\\[\\.015\\],
        :global(html:not(.dark)) .mgb-finance .bg-white\\/\\[\\.06\\] {
          background-color: rgba(23, 71, 52, .045) !important;
        }
        :global(html:not(.dark)) .mgb-finance .bg-white\\/\\[\\.06\\] { background-color: rgba(23, 71, 52, .07) !important; }
        :global(html:not(.dark)) .mgb-finance .finance-panel .border-t,
        :global(html:not(.dark)) .mgb-finance .finance-panel .border-b {
          border-color: var(--finance-border) !important;
        }
        :global(html:not(.dark)) .mgb-finance table tbody tr:hover {
          background: rgba(16, 120, 75, .045) !important;
        }
        .mgb-finance .finance-glow { animation: financeFloat 9s ease-in-out infinite; }
        .mgb-finance .finance-enter { animation: financeEnter .65s cubic-bezier(.2,.75,.25,1) both; }
        .mgb-finance .finance-delay-1 { animation-delay: .08s; }
        .mgb-finance .finance-delay-2 { animation-delay: .16s; }
        .mgb-finance .finance-delay-3 { animation-delay: .24s; }
        @keyframes financeFloat { 0%,100% { transform: translate3d(0,0,0) scale(1); } 50% { transform: translate3d(0,-12px,0) scale(1.04); } }
        @keyframes financeEnter { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
        @media (prefers-reduced-motion: reduce) {
          .mgb-finance *, .mgb-finance *::before, .mgb-finance *::after { animation-duration:.01ms !important; transition-duration:.01ms !important; }
        }
        :global(html:not(.dark)) .mgb-finance .text-emerald-50,
        :global(html:not(.dark)) .mgb-finance .text-emerald-100,
        :global(html:not(.dark)) .mgb-finance .text-emerald-200 { color: #176344 !important; }
        :global(html:not(.dark)) .mgb-finance .text-amber-100,
        :global(html:not(.dark)) .mgb-finance .text-amber-200 { color: #94620b !important; }
        :global(html:not(.dark)) .mgb-finance .text-sky-100,
        :global(html:not(.dark)) .mgb-finance .text-sky-200 { color: #17618e !important; }
        :global(html:not(.dark)) .mgb-finance .text-rose-100,
        :global(html:not(.dark)) .mgb-finance .text-rose-200,
        :global(html:not(.dark)) .mgb-finance .text-rose-300 { color: #a33149 !important; }
        :global(html:not(.dark)) .mgb-finance .text-orange-200 { color: #a84d16 !important; }
        :global(html:not(.dark)) .mgb-finance .text-violet-200 { color: #6843a0 !important; }
      `}</style>

      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="finance-glow absolute -right-36 -top-40 h-[480px] w-[480px] rounded-full bg-emerald-400/[0.09] blur-[120px]" />
        <div className="finance-glow absolute -bottom-40 -left-36 h-[420px] w-[420px] rounded-full bg-teal-400/[0.07] blur-[120px]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_48%_30%,rgba(16,185,129,.10),transparent_42%),radial-gradient(ellipse_at_7%_45%,rgba(45,212,191,.06),transparent_28%)]" />
      </div>

      <div className="relative mx-auto max-w-[1840px] px-3 pb-10 pt-4 sm:px-5 lg:px-8">
        {/* Navigation bar — mengikuti struktur Dashboard Pusat */}
        <header className="mb-6 flex min-h-[54px] items-center justify-between gap-3 rounded-2xl border border-emerald-900/10 bg-white/70 px-3 py-2 shadow-sm backdrop-blur-xl dark:border-emerald-100/10 dark:bg-white/[.025] sm:px-4">
          <Link href="/finance/dashboard" className="flex shrink-0 items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200/30 bg-emerald-300/10 text-[10px] font-black tracking-tight text-emerald-100 shadow-[0_0_18px_rgba(52,211,153,.15)]">
              MGB
            </span>
            <span className="hidden text-[10px] font-bold uppercase tracking-[.17em] text-slate-600 dark:text-slate-300 sm:block">
              PT. Mitra Garam Bogatama
            </span>
          </Link>

          <nav aria-label="Navigasi Finance" className="flex min-w-0 flex-1 items-center justify-center gap-1.5 overflow-x-auto px-1 py-1.5">
            {menus.map((menu, index) => {
              const Icon = menu.icon;
              const active = index === 0;
              return (
                <Link
                  key={menu.title}
                  href={menu.href}
                  aria-current={active ? "page" : undefined}
                  className={`group inline-flex shrink-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-[9px] font-semibold tracking-wide transition-all duration-200 sm:px-3.5 sm:py-2.5 sm:text-[10px] ${
                    active
                      ? "border-emerald-300/45 bg-gradient-to-br from-emerald-300/25 to-teal-400/10 text-emerald-50 shadow-[0_5px_18px_rgba(16,185,129,.16),inset_0_1px_0_rgba(255,255,255,.10)]"
                      : "border-white/10 bg-white/[.035] text-slate-300 shadow-sm hover:-translate-y-0.5 hover:border-emerald-300/35 hover:bg-emerald-300/10 hover:text-emerald-100"
                  }`}
                >
                  <span className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${active ? "bg-emerald-300/20 text-emerald-100" : "bg-white/[.06] text-slate-400 group-hover:bg-emerald-300/15 group-hover:text-emerald-200"}`}>
                    <Icon className="h-4 w-4" strokeWidth={2.1} />
                  </span>
                  <span>{menu.title}</span>
                  {active && <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,.9)]" />}
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="hidden items-center gap-1.5 rounded-full border border-rose-300/20 bg-rose-300/10 px-2 py-1 text-[8px] text-rose-200 sm:flex">
              <Bell className="h-3 w-3" /> Alerts <b>{summary.overdueCount}</b>
            </span>
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={refreshing}
              title="Refresh dashboard"
              className="rounded-lg p-2 text-slate-400 transition hover:bg-white/5 hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            </button>
            <span title="Finance & Accounting" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/25 bg-gradient-to-br from-emerald-200 via-teal-300 to-slate-400 text-[9px] font-black text-slate-950 shadow-[0_2px_12px_rgba(52,211,153,.22)]">
              FA
            </span>
          </div>
        </header>

        {/* Main composition: metric stack / finance analytics / payment status / utility rail */}
        <section className="grid items-stretch gap-4 2xl:grid-cols-[minmax(205px,.94fr)_minmax(380px,1.55fr)_minmax(205px,.82fr)_minmax(180px,.68fr)]">
          {/* Left metric stack */}
          <div className="finance-enter grid content-start gap-3 sm:grid-cols-2 xl:grid-cols-1">
            <Panel glow="amber" className="min-h-[118px] p-4">
              <div className="flex items-center justify-between"><Eyebrow>Total payable</Eyebrow><Landmark className="h-4 w-4 text-amber-200" /></div>
              <div className="mt-3 flex items-end justify-between gap-2">
                <div className="min-w-0"><p className="break-words text-[clamp(20px,1.8vw,29px)] font-semibold leading-tight tracking-tight text-white">{shortMoney(summary.totalPayable)}</p><p className="mt-2 text-[9px] text-amber-200/80">Total kewajiban tercatat</p></div>
                <MiniBars values={[summary.paid, summary.outstanding, summary.overdueAmount]} color="#FBBF24" />
              </div>
            </Panel>
            <Panel className="min-h-[118px] p-4">
              <div className="flex items-center justify-between"><Eyebrow>Payment received</Eyebrow><CheckCircle2 className="h-4 w-4 text-emerald-200" /></div>
              <div className="mt-3 flex items-end justify-between gap-2">
                <div className="min-w-0"><p className="break-words text-[clamp(20px,1.8vw,29px)] font-semibold leading-tight tracking-tight text-white">{shortMoney(summary.paid)}</p><p className="mt-2 text-[9px] text-emerald-100/65">Akumulasi pembayaran</p></div>
                <MiniBars values={[summary.paid * .35, summary.paid * .62, summary.paid]} color="#34D399" />
              </div>
            </Panel>
            <Panel className="min-h-[118px] p-4">
              <div className="flex items-center justify-between"><Eyebrow>Outstanding</Eyebrow><Wallet className="h-4 w-4 text-sky-200" /></div>
              <div className="mt-3 flex items-end justify-between gap-2">
                <div className="min-w-0"><p className="break-words text-[clamp(20px,1.8vw,29px)] font-semibold leading-tight tracking-tight text-white">{shortMoney(summary.outstanding)}</p><p className="mt-2 text-[9px] text-sky-100/70">{number(summary.openCount)} dokumen terbuka</p></div>
                <MiniBars values={[summary.outstanding, summary.outstanding * .7, summary.outstanding * .4]} color="#60A5FA" />
              </div>
            </Panel>
            <Panel glow="amber" className="min-h-[118px] p-4">
              <div className="flex items-center justify-between"><Eyebrow>Overdue exposure</Eyebrow><AlertTriangle className="h-4 w-4 text-rose-200" /></div>
              <div className="mt-3 flex items-end justify-between gap-2">
                <div className="min-w-0"><p className="break-words text-[clamp(20px,1.8vw,29px)] font-semibold leading-tight tracking-tight text-white">{shortMoney(summary.overdueAmount)}</p><p className="mt-2 text-[9px] text-rose-100/75">{number(summary.overdueCount)} dokumen terlambat</p></div>
                <MiniBars values={[summary.overdueAmount * .4, summary.overdueAmount * .7, summary.overdueAmount]} color="#FB7185" />
              </div>
            </Panel>
          </div>

          {/* Central finance analytics */}
          <Panel className="finance-enter finance-delay-1 flex min-h-[490px] flex-col p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Eyebrow>Finance analytics</Eyebrow>
                <h1 className="finance-text mt-1 text-[16px] font-semibold tracking-tight text-white">Supplier payable exposure</h1>
                <p className="finance-muted mt-1 text-[9px] text-slate-400">Distribusi sisa kewajiban berdasarkan supplier</p>
              </div>
              <Link href="/purchase-payable" className="rounded-lg border border-white/10 bg-white/[.04] px-2.5 py-1.5 text-[8px] font-semibold text-emerald-200 transition hover:border-emerald-300/30 hover:bg-emerald-300/10">
                Detail payable <ArrowUpRight className="ml-1 inline h-3 w-3" />
              </Link>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-emerald-300/25 bg-emerald-400/10 px-3 py-1.5 text-[8px] text-emerald-200">Outstanding</span>
              <span className="rounded-full border border-white/10 px-3 py-1.5 text-[8px] text-slate-500">Top {topSuppliers.length} supplier</span>
              <span className="ml-auto text-[8px] text-slate-500">{todayLabel}</span>
            </div>

            <div className="mt-5 flex-1 space-y-5">
              {topSuppliers.length ? topSuppliers.map((supplier, index) => {
                const width = Math.max(2, (supplier.total / maxSupplier) * 100);
                const share = summary.outstanding > 0 ? (supplier.total / summary.outstanding) * 100 : 0;
                return (
                  <div key={supplier.id} className="group">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-300/10 bg-emerald-300/[.07] text-[10px] font-bold text-emerald-100">{String(index + 1).padStart(2, "0")}</span>
                        <div className="min-w-0"><p className="truncate text-[11px] font-semibold text-white">{supplier.name}</p><p className="mt-0.5 text-[8px] text-slate-500">{number(supplier.count)} dokumen terbuka</p></div>
                      </div>
                      <div className="shrink-0 text-right"><p className="text-[10px] font-semibold tabular-nums text-slate-100">{money(supplier.total)}</p><p className="mt-0.5 text-[8px] text-slate-500">{share.toFixed(1)}% dari total</p></div>
                    </div>
                    <div className="ml-11 h-2 overflow-hidden rounded-full bg-white/[.06]">
                      <div className="h-full rounded-full bg-gradient-to-r from-emerald-700 via-emerald-400 to-teal-200 transition-all duration-1000 ease-out group-hover:brightness-125" style={{ width: `${width}%` }} />
                    </div>
                  </div>
                );
              }) : <EmptyState message="Belum ada hutang supplier terbuka." />}
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
              <div><p className="text-[8px] text-slate-500">Supplier aktif</p><p className="mt-1 text-[15px] font-semibold text-emerald-200">{number(summary.supplierCount)}</p></div>
              <div><p className="text-[8px] text-slate-500">Dokumen lunas</p><p className="mt-1 text-[15px] font-semibold text-sky-200">{number(summary.settledCount)}</p></div>
              <div><p className="text-[8px] text-slate-500">Total dokumen</p><p className="mt-1 text-[15px] font-semibold text-white">{number(rows.length)}</p></div>
            </div>
          </Panel>

          {/* Payment status column */}
          <Panel className="finance-enter finance-delay-2 flex min-h-[490px] flex-col p-4">
            <div className="flex items-center justify-between"><Eyebrow>Payment status</Eyebrow><Status>Live</Status></div>
            <div className="mt-3 flex items-center justify-between">
              <div><p className="text-[11px] font-semibold text-white">Payment overview</p><p className="text-[8px] text-slate-500">Paid vs outstanding</p></div>
              <span className="rounded-md border border-white/10 px-2 py-1 text-[8px] text-slate-400">FINANCE</span>
            </div>

            <div className="mt-6 flex items-center justify-center">
              <ProgressRing value={summary.paymentProgress} />
            </div>

            <div className="mt-5 space-y-3 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-[9px] text-slate-400"><span className="h-2 w-2 rounded-full bg-emerald-400" />Sudah dibayarkan</span><strong className="text-[10px] font-semibold text-emerald-200">{shortMoney(summary.paid)}</strong></div>
              <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-[9px] text-slate-400"><span className="h-2 w-2 rounded-full bg-sky-400" />Sisa kewajiban</span><strong className="text-[10px] font-semibold text-sky-200">{shortMoney(summary.outstanding)}</strong></div>
              <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-[9px] text-slate-400"><span className="h-2 w-2 rounded-full bg-rose-400" />Terlambat</span><strong className="text-[10px] font-semibold text-rose-200">{shortMoney(summary.overdueAmount)}</strong></div>
            </div>

            <div className="mt-auto border-t border-white/10 pt-3">
              <div className="flex items-center justify-between"><p className="text-[8px] uppercase tracking-wider text-slate-500">Overdue ratio</p><span className="text-[9px] font-semibold text-rose-200">{overdueRatio.toFixed(1)}%</span></div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-rose-600 to-amber-300 transition-all duration-1000" style={{ width: `${overdueRatio}%` }} /></div>
              <Link href="/payment/supplier" className="mt-4 flex items-center justify-between rounded-xl border border-emerald-300/15 bg-emerald-300/[.07] px-3 py-2.5 text-[9px] font-semibold text-emerald-100 transition hover:bg-emerald-300/[.13]">
                <span className="flex items-center gap-2"><CircleDollarSign className="h-4 w-4" /> Buat pembayaran supplier</span><ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </Panel>

          {/* Utility rail */}
          <div className="finance-enter finance-delay-3 grid content-start gap-3">
            <Panel glow="amber" className="p-4">
              <div className="flex items-center justify-between"><Eyebrow>System alerts</Eyebrow><AlertTriangle className="h-4 w-4 text-amber-300" /></div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div><p className="text-[29px] font-semibold leading-none text-rose-200">{number(summary.overdueCount)}</p><p className="mt-1 text-[8px] text-rose-200/80">Overdue</p></div>
                <div className="border-l border-white/10 pl-3"><p className="text-[29px] font-semibold leading-none text-amber-200">{number(summary.openCount)}</p><p className="mt-1 text-[8px] text-amber-100/75">Open items</p></div>
              </div>
              <p className="mt-3 border-t border-white/10 pt-2 text-[8px] text-slate-500">{money(summary.overdueAmount)} nilai hutang melewati jatuh tempo</p>
            </Panel>

            <Panel className="p-4">
              <Eyebrow>Key performance indicators</Eyebrow>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div><p className="text-[8px] text-slate-400">Payment progress</p><p className="mt-1 text-[27px] font-semibold leading-none text-white">{summary.paymentProgress.toFixed(1)}%</p><p className="mt-1 text-[8px] text-emerald-200">Paid ratio</p></div>
                <div className="border-l border-white/10 pl-3"><p className="text-[8px] text-slate-400">Active suppliers</p><p className="mt-1 text-[27px] font-semibold leading-none text-white">{number(summary.supplierCount)}</p><p className="mt-1 text-[8px] text-emerald-200">With payable</p></div>
              </div>
            </Panel>

            <Panel className="p-4">
              <div className="flex items-center justify-between"><Eyebrow>Task queue</Eyebrow><Receipt className="h-4 w-4 text-emerald-200" /></div>
              <div className="mt-3 space-y-3">
                <QueueRow color="amber" title="Purchase payable" detail={`${number(summary.openCount)} dokumen masih terbuka`} value={summary.openCount} />
                <QueueRow color="rose" title="Overdue payment" detail={`${number(summary.overdueCount)} dokumen perlu ditinjau`} value={summary.overdueCount} />
                <QueueRow color="emerald" title="Settled documents" detail={`${number(summary.settledCount)} dokumen telah lunas`} value={summary.settledCount} />
              </div>
            </Panel>
          </div>
        </section>

        {/* Error feedback */}
        {error && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300/30 bg-rose-400/[.08] px-4 py-3 text-[11px] text-rose-100">
            <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4" />{error}</span>
            <button type="button" onClick={() => void load()} className="font-bold underline underline-offset-4">Coba lagi</button>
          </div>
        )}

        {/* Lower section: priority payable + finance workspace */}
        <section className="mt-4 grid gap-3 xl:grid-cols-[1.35fr_.65fr]">
          <Panel className="finance-enter min-w-0 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><Eyebrow>Outstanding documents</Eyebrow><h2 className="mt-1 text-[15px] font-semibold tracking-tight text-white">Prioritas pembayaran</h2><p className="finance-muted mt-1 text-[9px] text-slate-400">Dokumen dengan sisa hutang, diurutkan berdasarkan jatuh tempo.</p></div>
              <Link href="/purchase-payable" className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[.04] px-3 py-2 text-[9px] font-semibold text-emerald-200 transition hover:border-emerald-300/25 hover:bg-emerald-300/[.08]">Semua dokumen <ChevronRight className="h-3.5 w-3.5" /></Link>
            </div>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[620px] text-left">
                <thead><tr className="border-b border-white/10 text-[8px] font-bold uppercase tracking-[.13em] text-slate-500"><th className="pb-3 pr-3">Supplier / Invoice</th><th className="pb-3 pr-3">Jatuh tempo</th><th className="pb-3 pr-3 text-right">Total</th><th className="pb-3 text-right">Sisa hutang</th></tr></thead>
                <tbody>
                  {recentPayables.length ? recentPayables.map((row) => {
                    const dueDate = getDateValue(row.dueDate);
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const isOverdue = dueDate !== null && dueDate.getTime() < today.getTime();
                    return (
                      <tr key={row.id} className="border-b border-white/[.055] transition hover:bg-emerald-300/[.025]">
                        <td className="py-3 pr-3"><p className="max-w-[220px] truncate text-[10px] font-semibold text-slate-100">{row.supplierName || "Supplier"}</p><p className="mt-1 text-[8px] text-slate-500">{row.invoiceNumber || `Dokumen #${row.id}`}</p></td>
                        <td className="py-3 pr-3"><span className={`inline-flex items-center gap-1.5 text-[9px] font-semibold ${isOverdue ? "text-rose-300" : "text-slate-400"}`}>{isOverdue ? <AlertTriangle className="h-3 w-3" /> : <CalendarClock className="h-3 w-3" />}{dateFormat(row.dueDate)}</span></td>
                        <td className="py-3 pr-3 text-right text-[9px] tabular-nums text-slate-400">{money(Number(row.amount || 0))}</td>
                        <td className="py-3 text-right"><span className="text-[10px] font-semibold tabular-nums text-white">{money(Number(row.outstanding || 0))}</span>{isOverdue && <span className="mt-1 block text-[7px] font-bold tracking-wider text-rose-300">OVERDUE</span>}</td>
                      </tr>
                    );
                  }) : <tr><td colSpan={4} className="py-10"><EmptyState message="Tidak ada dokumen hutang terbuka." /></td></tr>}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel className="finance-enter p-4 sm:p-5">
            <Eyebrow>Finance workspace</Eyebrow>
            <h2 className="mt-1 text-[15px] font-semibold tracking-tight text-white">Akses modul Finance</h2>
            <p className="finance-muted mt-1 text-[9px] text-slate-400">Akses cepat ke aktivitas keuangan perusahaan.</p>
            <div className="mt-4 space-y-2">
              <Action href="/payment/supplier" icon={<CircleDollarSign className="h-4 w-4" />} title="Pembayaran per Supplier" description="Pembayaran gabungan banyak PO dengan alokasi FIFO." tone="emerald" />
              <Action href="/payment" icon={<CreditCard className="h-4 w-4" />} title="Payment & Riwayat" description="Lihat transaksi pembayaran yang tercatat." tone="blue" />
              <Action href="/purchase-payable" icon={<FileClock className="h-4 w-4" />} title="Purchase Payable" description="Pantau sisa hutang setiap dokumen." tone="violet" />
              <Action href="/pengingat-hutang" icon={<CalendarClock className="h-4 w-4" />} title="Pengingat Hutang" description="Pantau jatuh tempo dan rekonsiliasi supplier." tone="amber" />
              <Action href="/petty-cash" icon={<Wallet className="h-4 w-4" />} title="Petty Cash" description="Pengelolaan dan pemantauan kas kecil." tone="orange" />
              <Action href="/financial-report" icon={<TrendingUp className="h-4 w-4" />} title="Financial Report" description="Buka laporan keuangan yang tersedia." tone="rose" />
            </div>
          </Panel>
        </section>

        <footer className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-emerald-100/10 py-4 text-[8px] text-slate-500">
          <div className="flex items-center gap-2"><Activity className="h-3 w-3 text-emerald-300" /><span>MGB ERP · Finance & Accounting Center</span></div>
          <span>Ringkasan hutang menggunakan data PurchasePayable.</span>
          <span className="flex items-center gap-1.5"><ShieldCheck className="h-3 w-3 text-emerald-300" />{lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}` : "Waiting for data"}</span>
        </footer>
      </div>
    </main>
  );
}

function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-[8px] font-bold uppercase tracking-[.19em] text-emerald-800/70 dark:text-emerald-200/65">{children}</p>;
}

function Panel({
  children,
  className = "",
  glow,
}: {
  children: ReactNode;
  className?: string;
  glow?: "amber";
}) {
  return (
    <div className={`finance-panel group/panel relative overflow-hidden rounded-[20px] border border-emerald-900/10 bg-white shadow-[0_14px_40px_-30px_rgba(12,55,34,.28)] dark:border-emerald-100/[.09] dark:bg-[#0b211d] dark:shadow-[0_12px_38px_-26px_rgba(0,0,0,.8)] transition duration-300 hover:border-emerald-200/[.17] hover:shadow-[0_18px_45px_-26px_rgba(0,0,0,.85)] ${className}`}>
      {glow === "amber" && <div className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-amber-300/[.06] blur-3xl transition duration-500 group-hover/panel:bg-amber-300/[.10]" />}
      <div className="relative">{children}</div>
    </div>
  );
}

function Status({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/20 bg-emerald-300/[.07] px-2 py-1 text-[7px] font-semibold uppercase tracking-wider text-emerald-200"><span className="h-1 w-1 animate-pulse rounded-full bg-emerald-300" />{children}</span>;
}

function MiniBars({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(1, ...values);
  return (
    <div className="flex h-8 shrink-0 items-end gap-1 opacity-80" aria-hidden="true">
      {values.map((value, index) => <span key={index} className="w-1.5 rounded-t-sm transition-all duration-700" style={{ height: `${Math.max(12, (value / max) * 100)}%`, backgroundColor: color, opacity: .45 + index * .22 }} />)}
    </div>
  );
}

function ProgressRing({ value }: { value: number }) {
  const radius = 47;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.max(0, Math.min(100, value)) / 100) * circumference;
  return (
    <div className="relative flex h-[142px] w-[142px] items-center justify-center">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={radius} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="8" />
        <circle cx="60" cy="60" r={radius} fill="none" stroke="url(#financeRing)" strokeWidth="8" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset} className="transition-all duration-1000" />
        <defs><linearGradient id="financeRing" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#34D399" /><stop offset="100%" stopColor="#60A5FA" /></linearGradient></defs>
      </svg>
      <div className="absolute text-center"><p className="text-[25px] font-semibold leading-none text-white">{value.toFixed(1)}%</p><p className="mt-1 text-[8px] uppercase tracking-wider text-slate-500">Paid ratio</p></div>
    </div>
  );
}

function QueueRow({
  color,
  title,
  detail,
  value,
}: {
  color: "amber" | "rose" | "emerald";
  title: string;
  detail: string;
  value: number;
}) {
  const styles = {
    amber: "border-amber-300/70 text-amber-200",
    rose: "border-rose-300/70 text-rose-200",
    emerald: "border-emerald-300/70 text-emerald-200",
  };
  return (
    <div className="flex items-start gap-2">
      <span className={`mt-0.5 h-2.5 w-2.5 rounded-[3px] border ${styles[color]}`} />
      <div className="min-w-0 flex-1"><p className="text-[9px] font-medium text-slate-200">{title}</p><p className="mt-0.5 text-[8px] text-slate-500">{detail}</p></div>
      <span className={`text-[10px] font-bold ${styles[color].split(" ").at(-1)}`}>{number(value)}</span>
    </div>
  );
}

function Action({
  href,
  icon,
  title,
  description,
  tone,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  description: string;
  tone: "emerald" | "blue" | "violet" | "amber" | "orange" | "rose";
}) {
  const colors = {
    emerald: "bg-emerald-400/10 text-emerald-200 group-hover:bg-emerald-400/15",
    blue: "bg-sky-400/10 text-sky-200 group-hover:bg-sky-400/15",
    violet: "bg-violet-400/10 text-violet-200 group-hover:bg-violet-400/15",
    amber: "bg-amber-400/10 text-amber-200 group-hover:bg-amber-400/15",
    orange: "bg-orange-400/10 text-orange-200 group-hover:bg-orange-400/15",
    rose: "bg-rose-400/10 text-rose-200 group-hover:bg-rose-400/15",
  };
  return (
    <Link href={href} className="group flex items-center gap-3 rounded-xl border border-white/[.065] bg-white/[.015] p-2.5 transition duration-200 hover:-translate-y-0.5 hover:border-emerald-300/20 hover:bg-emerald-300/[.035]">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${colors[tone]}`}>{icon}</span>
      <span className="min-w-0 flex-1"><strong className="block text-[9px] font-semibold text-slate-100">{title}</strong><span className="mt-1 block text-[8px] leading-relaxed text-slate-500">{description}</span></span>
      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-500 transition duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-emerald-200" />
    </Link>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-8 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-200"><Receipt className="h-4 w-4" /></div>
      <p className="mt-3 text-[9px] font-semibold text-slate-500">{message}</p>
    </div>
  );
}
