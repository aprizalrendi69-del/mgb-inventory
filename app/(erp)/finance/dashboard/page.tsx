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
  new Intl.NumberFormat("id-ID").format(
    Number.isFinite(value) ? value : 0
  );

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

  if (abs >= 1_000_000_000) {
    return `Rp ${(value / 1_000_000_000).toFixed(1)} M`;
  }

  if (abs >= 1_000_000) {
    return `Rp ${(value / 1_000_000).toFixed(1)} jt`;
  }

  if (abs >= 1_000) {
    return `Rp ${(value / 1_000).toFixed(0)} rb`;
  }

  return money(value);
};

export default function FinanceDashboardPage() {
  const [rows, setRows] = useState<Payable[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isDarkTheme, setIsDarkTheme] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [profileName, setProfileName] = useState("Finance & Accounting");
  const [photoFailed, setPhotoFailed] = useState(false);

  /*
   * THEME SYNC
   * Urutan prioritas:
   * 1. Marker tema aktif pada HTML/BODY (data-theme, data-mode, class).
   * 2. Inline color-scheme yang dipasang oleh theme provider.
   * 3. Preferensi OS/browser (prefers-color-scheme).
   *
   * localStorage sengaja tidak dipakai sebagai sumber utama karena
   * nilainya bisa tertinggal dan membuat halaman berbeda dari tema ERP.
   */
  useEffect(() => {
    const normalizeTheme = (value: string | null | undefined) => {
      const normalized = String(value || "").toLowerCase().trim();

      if (
        ["dark", "dark-mode", "theme-dark", "emerald-dark"].includes(
          normalized
        )
      ) return "dark";

      if (
        ["light", "light-mode", "theme-light", "emerald-light"].includes(
          normalized
        )
      ) return "light";

      return null;
    };

    const readTheme = () => {
      const root = document.documentElement;
      const body = document.body;

      const rootTheme =
        normalizeTheme(root.getAttribute("data-theme")) ||
        normalizeTheme(root.getAttribute("data-mode"));
      const bodyTheme =
        normalizeTheme(body.getAttribute("data-theme")) ||
        normalizeTheme(body.getAttribute("data-mode"));

      const rootClassDark = ["dark", "dark-mode", "theme-dark"].some((name) =>
        root.classList.contains(name)
      );
      const bodyClassDark = ["dark", "dark-mode", "theme-dark"].some((name) =>
        body.classList.contains(name)
      );
      const rootClassLight = ["light", "light-mode", "theme-light"].some((name) =>
        root.classList.contains(name)
      );
      const bodyClassLight = ["light", "light-mode", "theme-light"].some((name) =>
        body.classList.contains(name)
      );

      const inlineScheme =
        normalizeTheme(root.style.colorScheme) ||
        normalizeTheme(body.style.colorScheme);

      if (
        rootClassDark ||
        bodyClassDark ||
        rootTheme === "dark" ||
        bodyTheme === "dark" ||
        inlineScheme === "dark"
      ) {
        setIsDarkTheme(true);
        return;
      }

      if (
        rootClassLight ||
        bodyClassLight ||
        rootTheme === "light" ||
        bodyTheme === "light" ||
        inlineScheme === "light"
      ) {
        setIsDarkTheme(false);
        return;
      }

      setIsDarkTheme(Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches));
    };

    readTheme();

    const observer = new MutationObserver(readTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "data-mode", "style"],
    });
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "data-mode", "style"],
    });

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleMediaChange = () => readTheme();
    media.addEventListener?.("change", handleMediaChange);
    window.addEventListener("storage", readTheme);
    window.addEventListener("focus", readTheme);

    return () => {
      observer.disconnect();
      media.removeEventListener?.("change", handleMediaChange);
      window.removeEventListener("storage", readTheme);
      window.removeEventListener("focus", readTheme);
    };
  }, []);

  /*
   * Ambil foto dan nama pengguna dari endpoint profil ERP.
   * Jika endpoint tidak mengirim foto, avatar otomatis memakai inisial.
   */
  useEffect(() => {
    let active = true;

    const loadProfile = async () => {
      try {
        const response = await fetch("/api/me", { cache: "no-store" });
        if (!response.ok) return;

        const payload = await response.json();
        const user = payload?.user ?? payload?.data?.user ?? payload?.data ?? payload;
        if (!active || !user || typeof user !== "object") return;

        const photo =
          user.photo ??
          user.photoUrl ??
          user.avatar ??
          user.avatarUrl ??
          user.image ??
          user.imageUrl ??
          null;
        const name =
          user.fullname ??
          user.fullName ??
          user.name ??
          user.username ??
          "Finance & Accounting";

        setProfilePhoto(typeof photo === "string" && photo.trim() ? photo : null);
        setProfileName(String(name));
      } catch {
        // Dashboard tetap berjalan dengan avatar inisial jika profil gagal dimuat.
      }
    };

    void loadProfile();
    return () => {
      active = false;
    };
  }, []);

  /*
   * =========================================================
   * LOAD PURCHASE PAYABLE
   * =========================================================
   */

  const load = useCallback(async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const response = await fetch("/api/purchase-payable", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || !Array.isArray(data)) {
        throw new Error(
          data?.error || "Gagal memuat data hutang supplier."
        );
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

  /*
   * =========================================================
   * SUMMARY
   * =========================================================
   */

  const summary = useMemo(() => {
    const open = rows.filter(
      (row) => Number(row.outstanding) > 0
    );

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const overdue = open.filter((row) => {
      const due = getDateValue(row.dueDate);

      return (
        due !== null &&
        due.getTime() < today.getTime()
      );
    });

    const suppliers = new Set(
      open.map((row) => row.supplierId)
    );

    const totalPayable = rows.reduce(
      (sum, row) => sum + Number(row.amount || 0),
      0
    );

    const totalPaid = rows.reduce(
      (sum, row) => sum + Number(row.paidAmount || 0),
      0
    );

    const totalOutstanding = open.reduce(
      (sum, row) => sum + Number(row.outstanding || 0),
      0
    );

    const overdueAmount = overdue.reduce(
      (sum, row) => sum + Number(row.outstanding || 0),
      0
    );

    const settledCount = rows.filter(
      (row) => Number(row.outstanding) <= 0
    ).length;

    const paymentProgress =
      totalPayable > 0
        ? Math.min(100, (totalPaid / totalPayable) * 100)
        : 0;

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

  /*
   * =========================================================
   * TOP SUPPLIERS
   * =========================================================
   */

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

    return [...map.values()]
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
  }, [rows]);

  /*
   * =========================================================
   * RECENT PAYABLES
   * =========================================================
   */

  const recentPayables = useMemo(() => {
    return rows
      .filter((row) => Number(row.outstanding) > 0)
      .sort((a, b) => {
        const dateA =
          getDateValue(a.dueDate)?.getTime() || 0;

        const dateB =
          getDateValue(b.dueDate)?.getTime() || 0;

        if (dateA !== dateB) {
          return dateA - dateB;
        }

        const invoiceA =
          getDateValue(a.invoiceDate)?.getTime() || 0;

        const invoiceB =
          getDateValue(b.invoiceDate)?.getTime() || 0;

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

  const maxSupplier = Math.max(
    1,
    ...topSuppliers.map((item) => item.total)
  );

  const overdueRatio =
    summary.outstanding > 0
      ? Math.min(
          100,
          (summary.overdueAmount / summary.outstanding) * 100
        )
      : 0;

  const menus = [
    {
      title: "Dashboard",
      href: "/finance/dashboard",
      icon: LayoutDashboard,
    },
    {
      title: "Payable",
      href: "/purchase-payable",
      icon: FileClock,
    },
    {
      title: "Payment",
      href: "/payment",
      icon: CreditCard,
    },
    {
      title: "Supplier",
      href: "/payment/supplier",
      icon: Building2,
    },
    {
      title: "Pengingat",
      href: "/pengingat-hutang",
      icon: CalendarClock,
    },
    {
      title: "Laporan",
      href: "/finance/reports",
      icon: FileText,
    },
  ];

  /*
   * =========================================================
   * LOADING
   * =========================================================
   */

  if (loading) {
    return (
      <main
        data-finance-theme={isDarkTheme ? "dark" : "light"}
        className="mgb-finance min-h-screen p-5"
      >
        <FinanceThemeStyles />

        <div className="mx-auto max-w-[1840px] animate-pulse">
          <div className="finance-skeleton mb-6 h-12 rounded-xl" />

          <div className="grid gap-3 xl:grid-cols-[.94fr_1.55fr_.82fr_.68fr]">
            <div className="finance-skeleton h-[490px] rounded-2xl" />
            <div className="finance-skeleton h-[490px] rounded-2xl" />
            <div className="finance-skeleton h-[490px] rounded-2xl" />
            <div className="finance-skeleton h-[490px] rounded-2xl" />
          </div>
        </div>
      </main>
    );
  }

  /*
   * =========================================================
   * MAIN DASHBOARD
   * =========================================================
   */

  return (
    <main
      data-finance-theme={isDarkTheme ? "dark" : "light"}
      className="mgb-finance min-h-screen overflow-x-hidden selection:bg-purple-300/20"
    >
      <FinanceThemeStyles />

      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="finance-glow absolute -right-36 -top-40 h-[480px] w-[480px] rounded-full bg-purple-400/[0.09] blur-[120px]" />

        <div className="finance-glow absolute -bottom-40 -left-36 h-[420px] w-[420px] rounded-full bg-purple-400/[0.07] blur-[120px]" />

        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_48%_30%,rgba(128,97,142,.10),transparent_42%),radial-gradient(ellipse_at_7%_45%,rgba(185,149,199,.06),transparent_28%)]" />
      </div>

      <div className="relative mx-auto max-w-[1840px] px-3 pb-10 pt-4 sm:px-5 lg:px-8">
        {/* NAVIGATION */}

        <header className="finance-navbar mb-6 flex min-h-[54px] items-center justify-between gap-3 rounded-2xl border border-purple-900/10 bg-white/70 px-3 py-2 shadow-sm backdrop-blur-xl dark:border-purple-100/10 dark:bg-white/[.025] sm:px-4">
          <Link
            href="/finance/dashboard"
            className="flex shrink-0 items-center gap-2.5"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-purple-200/30 bg-purple-300/10 text-[10px] font-black tracking-tight text-purple-100 shadow-[0_0_18px_rgba(185,149,199,.15)]">
              MGB
            </span>

            <span className="hidden text-[10px] font-bold uppercase tracking-[.17em] text-slate-600 dark:text-slate-300 sm:block">
              PT. Mitra Garam Bogatama
            </span>
          </Link>

          <nav
            aria-label="Navigasi Finance"
            className="flex min-w-0 flex-1 items-center justify-center gap-1.5 overflow-x-auto px-1 py-1.5"
          >
            {menus.map((menu, index) => {
              const Icon = menu.icon;
              const active = index === 0;

              return (
                <Link
                  key={menu.title}
                  href={menu.href}
                  aria-current={active ? "page" : undefined}
                  className={`finance-nav-link group inline-flex shrink-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-[9px] font-semibold tracking-wide transition-all duration-200 sm:px-3.5 sm:py-2.5 sm:text-[10px] ${
                    active
                      ? "finance-nav-active border-purple-300/45 bg-gradient-to-br from-purple-300/25 to-purple-400/10 text-purple-50 shadow-[0_5px_18px_rgba(128,97,142,.16),inset_0_1px_0_rgba(255,255,255,.10)]"
                      : "border-white/10 bg-white/[.035] text-slate-300 shadow-sm hover:-translate-y-0.5 hover:border-purple-300/35 hover:bg-purple-300/10 hover:text-purple-100"
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                      active
                        ? "bg-purple-300/20 text-purple-100"
                        : "bg-white/[.06] text-slate-400 group-hover:bg-purple-300/15 group-hover:text-purple-200"
                    }`}
                  >
                    <Icon
                      className="h-4 w-4"
                      strokeWidth={2.1}
                    />
                  </span>

                  <span>{menu.title}</span>

                  {active && (
                    <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-purple-300 shadow-[0_0_8px_rgba(197,168,208,.9)]" />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="hidden items-center gap-1.5 rounded-full border border-rose-300/20 bg-rose-300/10 px-2 py-1 text-[8px] text-rose-200 sm:flex">
              <Bell className="h-3 w-3" />
              Alerts <b>{summary.overdueCount}</b>
            </span>

            <button
              type="button"
              onClick={() => void load(true)}
              disabled={refreshing}
              title="Refresh dashboard"
              className="finance-refresh rounded-lg p-2 text-slate-400 transition hover:bg-white/5 hover:text-white disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  refreshing ? "animate-spin" : ""
                }`}
              />
            </button>

            <div
              title={profileName}
              aria-label={`Profil ${profileName}`}
              className="finance-profile-ring relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full p-[2px]"
            >
              <div className="finance-profile-inner flex h-full w-full items-center justify-center overflow-hidden rounded-full">
                {profilePhoto && !photoFailed ? (
                  <img
                    src={profilePhoto}
                    alt={`Foto ${profileName}`}
                    className="h-full w-full rounded-full object-cover"
                    referrerPolicy="no-referrer"
                    onError={() => setPhotoFailed(true)}
                  />
                ) : (
                  <span className="finance-profile-initials flex h-full w-full items-center justify-center rounded-full text-[10px] font-extrabold tracking-wide">
                    {profileName
                      .trim()
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((part) => part[0]?.toUpperCase())
                      .join("") || "FA"}
                  </span>
                )}
              </div>
              <span
                className="finance-profile-online absolute bottom-0 right-0 h-[11px] w-[11px] rounded-full border-2"
                title="Online"
                aria-label="Online"
              />
            </div>
          </div>
        </header>

        {/* MAIN ANALYTICS */}

        <section className="grid items-stretch gap-4 2xl:grid-cols-[minmax(205px,.94fr)_minmax(380px,1.55fr)_minmax(205px,.82fr)_minmax(180px,.68fr)]">
          {/* LEFT METRIC STACK */}

          <div className="finance-enter grid content-start gap-3 sm:grid-cols-2 xl:grid-cols-1">
            <Panel glow="amber" className="min-h-[118px] p-4">
              <div className="flex items-center justify-between">
                <Eyebrow>Total payable</Eyebrow>
                <Landmark className="h-4 w-4 text-amber-200" />
              </div>

              <div className="mt-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words text-[clamp(20px,1.8vw,29px)] font-semibold leading-tight tracking-tight text-white">
                    {shortMoney(summary.totalPayable)}
                  </p>

                  <p className="mt-2 text-[9px] text-amber-200/80">
                    Total kewajiban tercatat
                  </p>
                </div>

                <MiniBars
                  values={[
                    summary.paid,
                    summary.outstanding,
                    summary.overdueAmount,
                  ]}
                  color="#FBBF24"
                />
              </div>
            </Panel>

            <Panel className="min-h-[118px] p-4">
              <div className="flex items-center justify-between">
                <Eyebrow>Payment received</Eyebrow>
                <CheckCircle2 className="h-4 w-4 text-purple-200" />
              </div>

              <div className="mt-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words text-[clamp(20px,1.8vw,29px)] font-semibold leading-tight tracking-tight text-white">
                    {shortMoney(summary.paid)}
                  </p>

                  <p className="mt-2 text-[9px] text-purple-100/65">
                    Akumulasi pembayaran
                  </p>
                </div>

                <MiniBars
                  values={[
                    summary.paid * 0.35,
                    summary.paid * 0.62,
                    summary.paid,
                  ]}
                  color="var(--erp-legacy-b995c7)"
                />
              </div>
            </Panel>

            <Panel className="min-h-[118px] p-4">
              <div className="flex items-center justify-between">
                <Eyebrow>Outstanding</Eyebrow>
                <Wallet className="h-4 w-4 text-sky-200" />
              </div>

              <div className="mt-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words text-[clamp(20px,1.8vw,29px)] font-semibold leading-tight tracking-tight text-white">
                    {shortMoney(summary.outstanding)}
                  </p>

                  <p className="mt-2 text-[9px] text-sky-100/70">
                    {number(summary.openCount)} dokumen terbuka
                  </p>
                </div>

                <MiniBars
                  values={[
                    summary.outstanding,
                    summary.outstanding * 0.7,
                    summary.outstanding * 0.4,
                  ]}
                  color="#60A5FA"
                />
              </div>
            </Panel>

            <Panel glow="amber" className="min-h-[118px] p-4">
              <div className="flex items-center justify-between">
                <Eyebrow>Overdue exposure</Eyebrow>
                <AlertTriangle className="h-4 w-4 text-rose-200" />
              </div>

              <div className="mt-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words text-[clamp(20px,1.8vw,29px)] font-semibold leading-tight tracking-tight text-white">
                    {shortMoney(summary.overdueAmount)}
                  </p>

                  <p className="mt-2 text-[9px] text-rose-100/75">
                    {number(summary.overdueCount)} dokumen terlambat
                  </p>
                </div>

                <MiniBars
                  values={[
                    summary.overdueAmount * 0.4,
                    summary.overdueAmount * 0.7,
                    summary.overdueAmount,
                  ]}
                  color="#FB7185"
                />
              </div>
            </Panel>
          </div>

          {/* CENTRAL FINANCE ANALYTICS */}

          <Panel className="finance-enter finance-delay-1 flex min-h-[490px] flex-col p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Eyebrow>Finance analytics</Eyebrow>
                <h1 className="finance-text mt-1 text-[16px] font-semibold tracking-tight text-white">
                  Supplier payable exposure
                </h1>
                <p className="finance-muted mt-1 text-[10px] text-slate-400">
                  Distribusi sisa kewajiban berdasarkan supplier
                </p>
              </div>
              <Link
                href="/purchase-payable"
                className="finance-action-link shrink-0 rounded-lg border border-white/10 bg-white/[.04] px-2.5 py-1.5 text-[9px] font-semibold text-purple-200 transition hover:border-purple-300/30 hover:bg-purple-300/10"
              >
                Detail payable <ArrowUpRight className="ml-1 inline h-3 w-3" />
              </Link>
            </div>

            <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-medium text-slate-400">Total outstanding</p>
                <p className="mt-1 text-[clamp(23px,2.1vw,34px)] font-bold leading-tight tracking-tight text-purple-200">
                  {shortMoney(summary.outstanding)}
                </p>
              </div>
              <div className="text-right">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold text-purple-200">
                  <span className="h-2 w-2 rounded-full bg-purple-400 shadow-[0_0_10px_var(--erp-legacy-b995c7)]" />
                  Outstanding
                </p>
                <p className="mt-1 text-[9px] text-slate-500">{todayLabel}</p>
              </div>
            </div>

            <div className="mt-4 flex flex-1 flex-col justify-center rounded-2xl border border-purple-300/15 bg-purple-400/[.035] p-3">
              {topSuppliers.length ? (() => {
                const chartSuppliers = [...topSuppliers].sort((a, b) => a.name.localeCompare(b.name, "id"));
                const points = chartSuppliers.map((supplier, index) => ({
                  x: topSuppliers.length === 1 ? 180 : 28 + index * 304 / (topSuppliers.length - 1),
                  y: 130 - (supplier.total / maxSupplier) * 108,
                }));
                const line = points.reduce((path, point, index) => {
                  if (!index) return `M ${point.x} ${point.y}`;
                  const prev = points[index - 1];
                  const mid = (prev.x + point.x) / 2;
                  return `${path} C ${mid} ${prev.y}, ${mid} ${point.y}, ${point.x} ${point.y}`;
                }, "");
                const area = `${line} L ${points[points.length - 1].x} 140 L ${points[0].x} 140 Z`;
                return (
                  <>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[10px] font-semibold text-purple-200">Supplier exposure</span>
                      <span className="text-[9px] text-slate-500">Top {topSuppliers.length} supplier</span>
                    </div>
                    <svg viewBox="0 0 360 162" className="w-full overflow-visible" role="img" aria-label="Kurva outstanding per supplier, diurutkan berdasarkan nama; nomor sesuai peringkat">
                      <defs>
                        <linearGradient id="financeExposureArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--erp-legacy-b995c7)" stopOpacity=".42" />
                          <stop offset="100%" stopColor="var(--erp-legacy-80618e)" stopOpacity=".025" />
                        </linearGradient>
                        <linearGradient id="financeExposureLine" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="var(--erp-legacy-714b67)" />
                          <stop offset="55%" stopColor="var(--erp-legacy-b995c7)" />
                          <stop offset="100%" stopColor="var(--erp-legacy-5eead4)" />
                        </linearGradient>
                      </defs>
                      {[22, 58, 94, 130].map((y) => (
                        <line key={y} x1="12" x2="348" y1={y} y2={y} stroke="var(--erp-legacy-80618e)" strokeOpacity=".19" strokeDasharray="3 5" />
                      ))}
                      {points.length > 1 && <>
                        <path d={area} fill="url(#financeExposureArea)" />
                        <path d={line} fill="none" stroke="var(--erp-legacy-b995c7)" strokeWidth="7" opacity=".13" strokeLinecap="round" />
                        <path d={line} fill="none" stroke="url(#financeExposureLine)" strokeWidth="3" strokeLinecap="round" />
                      </>}
                      {points.map((point, index) => (
                        <g key={chartSuppliers[index].id}>
                          <title>{chartSuppliers[index].name}: {money(chartSuppliers[index].total)}</title>
                          <circle cx={point.x} cy={point.y} r="6" fill="var(--erp-legacy-80618e)" opacity=".2" />
                          <circle cx={point.x} cy={point.y} r="3.5" fill="var(--erp-legacy-c5a8d0)" stroke="var(--erp-legacy-714b67)" strokeWidth="1.5" />
                          <text x={point.x} y="157" textAnchor="middle" fontSize="9" fill="currentColor" opacity=".7">{String(topSuppliers.findIndex((s) => s.id === chartSuppliers[index].id) + 1).padStart(2, "0")}</text>
                        </g>
                      ))}
                    </svg>
                  </>
                );
              })() : <EmptyState message="Belum ada hutang supplier terbuka." />}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
              {topSuppliers.map((supplier, index) => (
                <div key={supplier.id} className="flex min-w-0 items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-purple-300/20 bg-purple-400/10 text-[9px] font-bold text-purple-200">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[10px] font-semibold text-white" title={supplier.name}>{supplier.name}</p>
                    <p className="text-[9px] text-slate-400">{shortMoney(supplier.total)} · {summary.outstanding > 0 ? (supplier.total / summary.outstanding * 100).toFixed(1) : "0"}%</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="finance-divider mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
              <div>
                <p className="text-[8px] text-slate-500">Supplier aktif</p>
                <p className="mt-1 text-[15px] font-semibold text-purple-200">{number(summary.supplierCount)}</p>
              </div>
              <div>
                <p className="text-[8px] text-slate-500">Dokumen lunas</p>
                <p className="mt-1 text-[15px] font-semibold text-sky-200">{number(summary.settledCount)}</p>
              </div>
              <div>
                <p className="text-[8px] text-slate-500">Total dokumen</p>
                <p className="mt-1 text-[15px] font-semibold text-white">{number(rows.length)}</p>
              </div>
            </div>
          </Panel>

          {/* PAYMENT STATUS */}

          <Panel className="finance-enter finance-delay-2 flex min-h-[490px] flex-col p-4">
            <div className="flex items-center justify-between">
              <Eyebrow>Payment status</Eyebrow>
              <Status>Live</Status>
            </div>

            <div className="mt-3 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-white">
                  Payment overview
                </p>

                <p className="text-[8px] text-slate-500">
                  Paid vs outstanding
                </p>
              </div>

              <span className="rounded-md border border-white/10 px-2 py-1 text-[8px] text-slate-400">
                FINANCE
              </span>
            </div>

            <div className="mt-6 flex items-center justify-center">
              <ProgressRing value={summary.paymentProgress} />
            </div>

            <div className="finance-divider mt-5 space-y-3 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[9px] text-slate-400">
                  <span className="h-2 w-2 rounded-full bg-purple-400" />
                  Sudah dibayarkan
                </span>

                <strong className="text-[10px] font-semibold text-purple-200">
                  {shortMoney(summary.paid)}
                </strong>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[9px] text-slate-400">
                  <span className="h-2 w-2 rounded-full bg-sky-400" />
                  Sisa kewajiban
                </span>

                <strong className="text-[10px] font-semibold text-sky-200">
                  {shortMoney(summary.outstanding)}
                </strong>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[9px] text-slate-400">
                  <span className="h-2 w-2 rounded-full bg-rose-400" />
                  Terlambat
                </span>

                <strong className="text-[10px] font-semibold text-rose-200">
                  {shortMoney(summary.overdueAmount)}
                </strong>
              </div>
            </div>

            <div className="mt-auto border-t border-white/10 pt-3">
              <div className="flex items-center justify-between">
                <p className="text-[8px] uppercase tracking-wider text-slate-500">
                  Overdue ratio
                </p>

                <span className="text-[9px] font-semibold text-rose-200">
                  {overdueRatio.toFixed(1)}%
                </span>
              </div>

              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rose-600 to-amber-300 transition-all duration-1000"
                  style={{ width: `${overdueRatio}%` }}
                />
              </div>

              <Link
                href="/payment/supplier"
                className="mt-4 flex items-center justify-between rounded-xl border border-purple-300/15 bg-purple-300/[.07] px-3 py-2.5 text-[9px] font-semibold text-purple-100 transition hover:bg-purple-300/[.13]"
              >
                <span className="flex items-center gap-2">
                  <CircleDollarSign className="h-4 w-4" />
                  Buat pembayaran supplier
                </span>

                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </Panel>

          {/* UTILITY RAIL */}

          <div className="finance-enter finance-delay-3 grid content-start gap-3">
            <Panel glow="amber" className="p-4">
              <div className="flex items-center justify-between">
                <Eyebrow>System alerts</Eyebrow>
                <AlertTriangle className="h-4 w-4 text-amber-300" />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <div>
                  <p className="text-[29px] font-semibold leading-none text-rose-200">
                    {number(summary.overdueCount)}
                  </p>

                  <p className="mt-1 text-[8px] text-rose-200/80">
                    Overdue
                  </p>
                </div>

                <div className="border-l border-white/10 pl-3">
                  <p className="text-[29px] font-semibold leading-none text-amber-200">
                    {number(summary.openCount)}
                  </p>

                  <p className="mt-1 text-[8px] text-amber-100/75">
                    Open items
                  </p>
                </div>
              </div>

              <p className="mt-3 border-t border-white/10 pt-2 text-[8px] text-slate-500">
                {money(summary.overdueAmount)} nilai hutang melewati jatuh tempo
              </p>
            </Panel>

            <Panel className="p-4">
              <Eyebrow>Key performance indicators</Eyebrow>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div>
                  <p className="text-[8px] text-slate-400">
                    Payment progress
                  </p>

                  <p className="mt-1 text-[27px] font-semibold leading-none text-white">
                    {summary.paymentProgress.toFixed(1)}%
                  </p>

                  <p className="mt-1 text-[8px] text-purple-200">
                    Paid ratio
                  </p>
                </div>

                <div className="border-l border-white/10 pl-3">
                  <p className="text-[8px] text-slate-400">
                    Active suppliers
                  </p>

                  <p className="mt-1 text-[27px] font-semibold leading-none text-white">
                    {number(summary.supplierCount)}
                  </p>

                  <p className="mt-1 text-[8px] text-purple-200">
                    With payable
                  </p>
                </div>
              </div>
            </Panel>

            <Panel className="p-4">
              <div className="flex items-center justify-between">
                <Eyebrow>Task queue</Eyebrow>
                <Receipt className="h-4 w-4 text-purple-200" />
              </div>

              <div className="mt-3 space-y-3">
                <QueueRow
                  color="amber"
                  title="Purchase payable"
                  detail={`${number(summary.openCount)} dokumen masih terbuka`}
                  value={summary.openCount}
                />

                <QueueRow
                  color="rose"
                  title="Overdue payment"
                  detail={`${number(summary.overdueCount)} dokumen perlu ditinjau`}
                  value={summary.overdueCount}
                />

                <QueueRow
                  color="emerald"
                  title="Settled documents"
                  detail={`${number(summary.settledCount)} dokumen telah lunas`}
                  value={summary.settledCount}
                />
              </div>
            </Panel>
          </div>
        </section>

        {/* ERROR FEEDBACK */}

        {error && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300/30 bg-rose-400/[.08] px-4 py-3 text-[11px] text-rose-100">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              {error}
            </span>

            <button
              type="button"
              onClick={() => void load()}
              className="font-bold underline underline-offset-4"
            >
              Coba lagi
            </button>
          </div>
        )}

        {/* LOWER SECTION */}

        <section className="mt-4 grid gap-3 xl:grid-cols-[1.35fr_.65fr]">
          {/* PRIORITY PAYABLE */}

          <Panel className="finance-enter min-w-0 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Eyebrow>Outstanding documents</Eyebrow>

                <h2 className="mt-1 text-[15px] font-semibold tracking-tight text-white">
                  Prioritas pembayaran
                </h2>

                <p className="finance-muted mt-1 text-[9px] text-slate-400">
                  Dokumen dengan sisa hutang, diurutkan berdasarkan jatuh tempo.
                </p>
              </div>

              <Link
                href="/purchase-payable"
                className="finance-action-link inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[.04] px-3 py-2 text-[9px] font-semibold text-purple-200 transition hover:border-purple-300/25 hover:bg-purple-300/[.08]"
              >
                Semua dokumen
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-5 overflow-x-auto">
              <table className="finance-table w-full min-w-[620px] text-left">
                <thead>
                  <tr className="border-b border-white/10 text-[8px] font-bold uppercase tracking-[.13em] text-slate-500">
                    <th className="pb-3 pr-3">
                      Supplier / Invoice
                    </th>

                    <th className="pb-3 pr-3">
                      Jatuh tempo
                    </th>

                    <th className="pb-3 pr-3 text-right">
                      Total
                    </th>

                    <th className="pb-3 text-right">
                      Sisa hutang
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {recentPayables.length ? (
                    recentPayables.map((row) => {
                      const dueDate = getDateValue(row.dueDate);

                      const today = new Date();
                      today.setHours(0, 0, 0, 0);

                      const isOverdue =
                        dueDate !== null &&
                        dueDate.getTime() < today.getTime();

                      return (
                        <tr
                          key={row.id}
                          className="finance-table-row border-b border-white/[.055] transition hover:bg-purple-300/[.025]"
                        >
                          <td className="py-3 pr-3">
                            <p className="max-w-[220px] truncate text-[10px] font-semibold text-slate-100">
                              {row.supplierName || "Supplier"}
                            </p>

                            <p className="mt-1 text-[8px] text-slate-500">
                              {row.invoiceNumber || `Dokumen #${row.id}`}
                            </p>
                          </td>

                          <td className="py-3 pr-3">
                            <span
                              className={`inline-flex items-center gap-1.5 text-[9px] font-semibold ${
                                isOverdue
                                  ? "text-rose-300"
                                  : "text-slate-400"
                              }`}
                            >
                              {isOverdue ? (
                                <AlertTriangle className="h-3 w-3" />
                              ) : (
                                <CalendarClock className="h-3 w-3" />
                              )}

                              {dateFormat(row.dueDate)}
                            </span>
                          </td>

                          <td className="py-3 pr-3 text-right text-[9px] tabular-nums text-slate-400">
                            {money(Number(row.amount || 0))}
                          </td>

                          <td className="py-3 text-right">
                            <span className="text-[10px] font-semibold tabular-nums text-white">
                              {money(Number(row.outstanding || 0))}
                            </span>

                            {isOverdue && (
                              <span className="mt-1 block text-[7px] font-bold tracking-wider text-rose-300">
                                OVERDUE
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={4} className="py-10">
                        <EmptyState message="Tidak ada dokumen hutang terbuka." />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Panel>

          {/* FINANCE WORKSPACE */}

          <Panel className="finance-enter p-4 sm:p-5">
            <Eyebrow>Finance workspace</Eyebrow>

            <h2 className="mt-1 text-[15px] font-semibold tracking-tight text-white">
              Akses modul Finance
            </h2>

            <p className="finance-muted mt-1 text-[9px] text-slate-400">
              Akses cepat ke aktivitas keuangan perusahaan.
            </p>

            <div className="mt-4 space-y-2">
              <Action
                href="/finance/daily-payment"
                icon={<CalendarClock className="h-4 w-4" />}
                title="Anggaran Pembayaran Harian"
                description="Susun rencana pembayaran dari utang supplier atau input manual."
                tone="emerald"
              />

              <Action
                href="/finance/reports"
                icon={<FileText className="h-4 w-4" />}
                title="Laporan Finance"
                description="Cari pembayaran yang sudah dilakukan dan pantau tagihan belum lunas."
                tone="blue"
              />

              <Action
                href="/payment/supplier"
                icon={<CircleDollarSign className="h-4 w-4" />}
                title="Pembayaran per Supplier"
                description="Pembayaran gabungan banyak PO dengan alokasi FIFO."
                tone="emerald"
              />

              <Action
                href="/payment"
                icon={<CreditCard className="h-4 w-4" />}
                title="Payment & Riwayat"
                description="Lihat transaksi pembayaran yang tercatat."
                tone="blue"
              />

              <Action
                href="/purchase-payable"
                icon={<FileClock className="h-4 w-4" />}
                title="Purchase Payable"
                description="Pantau sisa hutang setiap dokumen."
                tone="violet"
              />

              <Action
                href="/pengingat-hutang"
                icon={<CalendarClock className="h-4 w-4" />}
                title="Pengingat Hutang"
                description="Pantau jatuh tempo dan rekonsiliasi supplier."
                tone="amber"
              />

              <Action
                href="/petty-cash"
                icon={<Wallet className="h-4 w-4" />}
                title="Petty Cash"
                description="Pengelolaan dan pemantauan kas kecil."
                tone="orange"
              />

              <Action
                href="/financial-report"
                icon={<TrendingUp className="h-4 w-4" />}
                title="Financial Report"
                description="Buka laporan keuangan yang tersedia."
                tone="rose"
              />
            </div>
          </Panel>
        </section>

        {/* FOOTER */}

        <footer className="finance-footer mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-purple-100/10 py-4 text-[8px] text-slate-500">
          <div className="flex items-center gap-2">
            <Activity className="h-3 w-3 text-purple-300" />
            <span>MGB ERP · Finance & Accounting Center</span>
          </div>

          <span>
            Ringkasan hutang menggunakan data PurchasePayable.
          </span>

          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-3 w-3 text-purple-300" />
            {lastUpdated
              ? `Updated ${lastUpdated.toLocaleTimeString("id-ID", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}`
              : "Waiting for data"}
          </span>
        </footer>
      </div>
    </main>
  );
}

/*
 * =========================================================
 * THEME STYLES
 * =========================================================
 *
 * Seluruh selector dark mode dibatasi di dalam:
 * .mgb-finance[data-finance-theme="dark"]
 *
 * Dengan begitu style halaman lain tidak ikut terpengaruh.
 */

function FinanceThemeStyles() {
  return (
    <style jsx global>{`
      .mgb-finance {
        --finance-bg: #F5F3F6;
        --finance-panel: #ffffff;
        --finance-panel-alt: #F8F6F9;
        --finance-text: var(--erp-legacy-302939);
        --finance-muted: var(--erp-legacy-746a7a);
        --finance-border: rgba(113, 75, 103, 0.12);
        --finance-soft: rgba(113, 75, 103, 0.045);

        position: relative;
        isolation: isolate;
        color: var(--finance-text);
        background: var(--finance-bg);
        color-scheme: light;
        transition:
          background-color 0.25s ease,
          color 0.25s ease;
      }

      /* LIGHT MODE */

      .mgb-finance[data-finance-theme="light"] {
        --finance-bg: #F5F3F6;
        --finance-panel: #ffffff;
        --finance-panel-alt: #F8F6F9;
        --finance-text: var(--erp-legacy-302939);
        --finance-muted: var(--erp-legacy-746a7a);
        --finance-border: rgba(113, 75, 103, 0.12);
        --finance-soft: rgba(113, 75, 103, 0.045);

        color: var(--erp-legacy-302939);
        background: #F5F3F6;
        color-scheme: light;
      }

      .mgb-finance[data-finance-theme="light"] .finance-panel {
        background: linear-gradient(
          145deg,
          #ffffff,
          #F8F6F9
        ) !important;
        border-color: rgba(113, 75, 103, 0.12) !important;
        color: var(--erp-legacy-302939);
      }

      .mgb-finance[data-finance-theme="light"] .finance-navbar {
        background: rgba(255, 255, 255, 0.82) !important;
        border-color: rgba(113, 75, 103, 0.12) !important;
      }

      .mgb-finance[data-finance-theme="light"] .text-white,
      .mgb-finance[data-finance-theme="light"] .text-slate-100,
      .mgb-finance[data-finance-theme="light"] .text-slate-200 {
        color: var(--erp-legacy-302939) !important;
      }

      .mgb-finance[data-finance-theme="light"] .text-slate-300 {
        color: var(--erp-legacy-514658) !important;
      }

      .mgb-finance[data-finance-theme="light"] .text-slate-400 {
        color: var(--erp-legacy-625969) !important;
      }

      .mgb-finance[data-finance-theme="light"] .text-slate-500 {
        color: var(--erp-legacy-827489) !important;
      }

      .mgb-finance[data-finance-theme="light"] .finance-nav-link:not(.finance-nav-active) {
        background: rgba(113, 75, 103, 0.035) !important;
        border-color: rgba(113, 75, 103, 0.1) !important;
        color: var(--erp-legacy-514658) !important;
      }

      .mgb-finance[data-finance-theme="light"] .finance-action-link,
      .mgb-finance[data-finance-theme="light"] .finance-refresh {
        color: var(--erp-legacy-714b67);
      }

      .mgb-finance[data-finance-theme="light"] .finance-table-row:hover {
        background: rgba(113, 75, 103, 0.045) !important;
      }

      .mgb-finance[data-finance-theme="light"] .finance-divider {
        border-color: rgba(113, 75, 103, 0.12) !important;
      }

      .mgb-finance[data-finance-theme="light"] .finance-skeleton {
        background: var(--erp-legacy-e9e2ec);
      }

      .mgb-finance[data-finance-theme="light"] .text-purple-50,
      .mgb-finance[data-finance-theme="light"] .text-purple-100 {
        color: var(--erp-legacy-714b67) !important;
      }

      .mgb-finance[data-finance-theme="light"] .text-purple-200 {
        color: var(--erp-legacy-714b67) !important;
      }

      .mgb-finance[data-finance-theme="light"] .text-amber-100,
      .mgb-finance[data-finance-theme="light"] .text-amber-200 {
        color: #98600b !important;
      }

      .mgb-finance[data-finance-theme="light"] .text-sky-100,
      .mgb-finance[data-finance-theme="light"] .text-sky-200 {
        color: #17618a !important;
      }

      .mgb-finance[data-finance-theme="light"] .text-rose-100,
      .mgb-finance[data-finance-theme="light"] .text-rose-200,
      .mgb-finance[data-finance-theme="light"] .text-rose-300 {
        color: #b42345 !important;
      }

      .mgb-finance[data-finance-theme="light"] .text-violet-200 {
        color: var(--erp-legacy-6941a5) !important;
      }

      .mgb-finance[data-finance-theme="light"] .finance-profile-ring {
        background: linear-gradient(135deg, var(--erp-legacy-714b67), var(--erp-legacy-b995c7) 52%, var(--erp-legacy-d9c4dc));
        box-shadow: 0 0 0 1px rgba(113, 75, 103, .14), 0 3px 14px rgba(113, 75, 103, .18);
      }

      .mgb-finance[data-finance-theme="light"] .finance-profile-inner {
        background: #ffffff;
        border: 2px solid #ffffff;
      }

      .mgb-finance[data-finance-theme="light"] .finance-profile-initials {
        color: var(--erp-legacy-714b67);
        background: linear-gradient(145deg, #F6EFF6, var(--erp-legacy-e6d5e9));
      }

      .mgb-finance[data-finance-theme="light"] .finance-profile-online {
        border-color: #ffffff;
        background: var(--erp-legacy-80618e);
        box-shadow: 0 0 0 2px rgba(128, 97, 142, .13);
      }

      /* DARK MODE - PREMIUM EMERALD */

      .mgb-finance[data-finance-theme="dark"] {
        --finance-bg: var(--erp-tone-18151e);
        --finance-panel: var(--erp-legacy-292332);
        --finance-panel-alt: var(--erp-legacy-302939);
        --finance-text: #F7F2F8;
        --finance-muted: var(--erp-legacy-b8afbf);
        --finance-border: rgba(197, 168, 208, 0.18);
        --finance-soft: rgba(185, 149, 199, 0.075);

        color: #F7F2F8 !important;
        background: var(--erp-tone-18151e) !important;
        color-scheme: dark !important;
      }

      /*
       * Paksa semua panel utama menggunakan emerald dark.
       */

      .mgb-finance[data-finance-theme="dark"] .finance-panel {
        background: linear-gradient(
          145deg,
          var(--erp-legacy-292332) 0%,
          var(--erp-legacy-302939) 100%
        ) !important;

        border-color: rgba(197, 168, 208, 0.18) !important;

        color: #F7F2F8 !important;

        box-shadow:
          0 18px 46px -28px rgba(0, 12, 7, 0.78),
          inset 0 1px 0 rgba(197, 168, 208, 0.045) !important;
      }

      /*
       * Navbar sebelumnya menggunakan bg-white/70.
       * Sekarang dipaksa menjadi emerald translucent.
       */

      .mgb-finance[data-finance-theme="dark"] .finance-navbar {
        background: rgba(41, 35, 50, 0.94) !important;
        border-color: rgba(197, 168, 208, 0.18) !important;

        box-shadow:
          0 12px 32px rgba(0, 12, 7, 0.2),
          inset 0 1px 0 rgba(197, 168, 208, 0.05) !important;
      }

      /*
       * PENTING:
       * Menangkap seluruh utility class yang mengandung bg-card,
       * termasuk bg-white/70, bg-white/[.04], bg-white/[.015],
       * dan variasi opacity lainnya.
       */

      .mgb-finance[data-finance-theme="dark"] [class*="bg-card"] {
        background-color: rgba(65, 49, 73, 0.48) !important;
      }

      .mgb-finance[data-finance-theme="dark"] .finance-panel[class*="bg-card"] {
        background: linear-gradient(
          145deg,
          var(--erp-legacy-292332),
          var(--erp-legacy-302939)
        ) !important;
      }

      .mgb-finance[data-finance-theme="dark"] .finance-navbar[class*="bg-card"] {
        background: rgba(41, 35, 50, 0.94) !important;
      }

      /*
       * Utility class background slate juga tidak boleh
       * menghasilkan bidang abu-abu atau putih.
       */

      .mgb-finance[data-finance-theme="dark"] [class*="bg-slate-50"],
      .mgb-finance[data-finance-theme="dark"] [class*="bg-slate-100"],
      .mgb-finance[data-finance-theme="dark"] [class*="bg-slate-200"],
      .mgb-finance[data-finance-theme="dark"] [class*="bg-gray-50"],
      .mgb-finance[data-finance-theme="dark"] [class*="bg-gray-100"],
      .mgb-finance[data-finance-theme="dark"] [class*="bg-neutral-50"],
      .mgb-finance[data-finance-theme="dark"] [class*="bg-neutral-100"] {
        background-color: var(--erp-legacy-302939) !important;
      }

      /*
       * Warna teks dasar.
       */

      .mgb-finance[data-finance-theme="dark"] .text-white,
      .mgb-finance[data-finance-theme="dark"] .text-slate-50,
      .mgb-finance[data-finance-theme="dark"] .text-slate-100,
      .mgb-finance[data-finance-theme="dark"] .text-slate-200 {
        color: #F7F2F8 !important;
      }

      .mgb-finance[data-finance-theme="dark"] .text-slate-300 {
        color: var(--erp-legacy-e6d5e9) !important;
      }

      .mgb-finance[data-finance-theme="dark"] .text-slate-400 {
        color: var(--erp-legacy-b8afbf) !important;
      }

      .mgb-finance[data-finance-theme="dark"] .text-slate-500 {
        color: #83ad96 !important;
      }

      .mgb-finance[data-finance-theme="dark"] .text-slate-600 {
        color: #719b84 !important;
      }

      /*
       * Border putih diganti border emerald.
       */

      .mgb-finance[data-finance-theme="dark"] [class*="border-white"] {
        border-color: rgba(197, 168, 208, 0.16) !important;
      }

      .mgb-finance[data-finance-theme="dark"] [class*="border-slate-100"],
      .mgb-finance[data-finance-theme="dark"] [class*="border-slate-200"],
      .mgb-finance[data-finance-theme="dark"] [class*="border-gray-100"],
      .mgb-finance[data-finance-theme="dark"] [class*="border-gray-200"] {
        border-color: rgba(197, 168, 208, 0.16) !important;
      }

      /*
       * Elemen header, tabel dan baris.
       */

      .mgb-finance[data-finance-theme="dark"] header {
        background-color: rgba(41, 35, 50, 0.94) !important;
        border-color: rgba(197, 168, 208, 0.18) !important;
      }

      .mgb-finance[data-finance-theme="dark"] .finance-table thead {
        background: transparent !important;
      }

      .mgb-finance[data-finance-theme="dark"] .finance-table-row {
        border-color: rgba(197, 168, 208, 0.1) !important;
      }

      .mgb-finance[data-finance-theme="dark"] .finance-table-row:hover {
        background: rgba(185, 149, 199, 0.055) !important;
      }

      .mgb-finance[data-finance-theme="dark"] .finance-divider {
        border-color: rgba(197, 168, 208, 0.16) !important;
      }

      .mgb-finance[data-finance-theme="dark"] .finance-progress-track {
        background: rgba(255, 255, 255, 0.08) !important;
      }

      .mgb-finance[data-finance-theme="dark"] .finance-skeleton {
        background: linear-gradient(
          110deg,
          var(--erp-legacy-292332) 8%,
          var(--erp-legacy-48384f) 18%,
          var(--erp-legacy-292332) 33%
        );

        background-size: 200% 100%;
        animation: financeSkeleton 1.5s linear infinite;
      }

      .mgb-finance[data-finance-theme="dark"] .finance-footer {
        border-color: rgba(197, 168, 208, 0.16) !important;
        color: #83ad96 !important;
      }

      /*
       * Navigasi nonaktif.
       */

      .mgb-finance[data-finance-theme="dark"] .finance-nav-link:not(.finance-nav-active) {
        background: rgba(65, 49, 73, 0.5) !important;
        border-color: rgba(197, 168, 208, 0.13) !important;
        color: var(--erp-legacy-e6d5e9) !important;
      }

      .mgb-finance[data-finance-theme="dark"] .finance-nav-link:not(.finance-nav-active):hover {
        background: rgba(185, 149, 199, 0.12) !important;
        border-color: rgba(197, 168, 208, 0.28) !important;
        color: #F7F2F8 !important;
      }

      .mgb-finance[data-finance-theme="dark"] .finance-nav-active {
        background: linear-gradient(
          135deg,
          rgba(185, 149, 199, 0.22),
          rgba(128, 97, 142, 0.1)
        ) !important;

        border-color: rgba(197, 168, 208, 0.32) !important;
        color: #F7F2F8 !important;
      }

      /*
       * Tombol dan link aksi.
       */

      .mgb-finance[data-finance-theme="dark"] .finance-action-link {
        background: rgba(65, 49, 73, 0.55) !important;
        border-color: rgba(197, 168, 208, 0.16) !important;
        color: var(--erp-legacy-d9c4dc) !important;
      }

      .mgb-finance[data-finance-theme="dark"] .finance-action-link:hover {
        background: rgba(185, 149, 199, 0.12) !important;
        border-color: rgba(197, 168, 208, 0.3) !important;
      }

      .mgb-finance[data-finance-theme="dark"] .finance-refresh:hover {
        background: rgba(185, 149, 199, 0.1) !important;
        color: #F7F2F8 !important;
      }

      .mgb-finance[data-finance-theme="dark"] .finance-profile-ring {
        background: linear-gradient(135deg, var(--erp-legacy-b995c7), var(--erp-legacy-714b67) 52%, var(--erp-legacy-d9c4dc));
        box-shadow: 0 0 0 1px rgba(197, 168, 208, .22), 0 0 18px rgba(128, 97, 142, .2);
      }

      .mgb-finance[data-finance-theme="dark"] .finance-profile-inner {
        background: var(--erp-legacy-211c29);
        border: 2px solid var(--erp-legacy-211c29);
      }

      .mgb-finance[data-finance-theme="dark"] .finance-profile-initials {
        color: #d1fae5;
        background: linear-gradient(145deg, var(--erp-legacy-48384f), var(--erp-legacy-292332));
      }

      .mgb-finance[data-finance-theme="dark"] .finance-profile-online {
        border-color: var(--erp-legacy-211c29);
        background: var(--erp-legacy-b995c7);
        box-shadow: 0 0 0 2px rgba(185, 149, 199, .14);
      }

      /*
       * Aksen warna tetap dipertahankan.
       */

      .mgb-finance[data-finance-theme="dark"] .text-purple-50,
      .mgb-finance[data-finance-theme="dark"] .text-purple-100 {
        color: #d1fae5 !important;
      }

      .mgb-finance[data-finance-theme="dark"] .text-purple-200 {
        color: var(--erp-legacy-d9c4dc) !important;
      }

      .mgb-finance[data-finance-theme="dark"] .text-amber-100,
      .mgb-finance[data-finance-theme="dark"] .text-amber-200 {
        color: #fde68a !important;
      }

      .mgb-finance[data-finance-theme="dark"] .text-sky-100,
      .mgb-finance[data-finance-theme="dark"] .text-sky-200 {
        color: #bae6fd !important;
      }

      .mgb-finance[data-finance-theme="dark"] .text-rose-100,
      .mgb-finance[data-finance-theme="dark"] .text-rose-200,
      .mgb-finance[data-finance-theme="dark"] .text-rose-300 {
        color: #fecdd3 !important;
      }

      .mgb-finance[data-finance-theme="dark"] .text-orange-200 {
        color: #fed7aa !important;
      }

      .mgb-finance[data-finance-theme="dark"] .text-violet-200 {
        color: #ddd6fe !important;
      }

      /*
       * Base styling.
       */

      .mgb-finance .finance-profile-ring {
        transition: box-shadow 0.25s ease, background 0.25s ease;
      }

      .mgb-finance .finance-profile-inner {
        min-width: 0;
        min-height: 0;
      }

      .mgb-finance .finance-profile-online {
        z-index: 2;
      }

      .mgb-finance .finance-panel {
        border-color: var(--finance-border);
        background: linear-gradient(
          145deg,
          var(--finance-panel),
          var(--finance-panel-alt)
        );

        box-shadow: 0 18px 50px -34px rgba(11, 47, 31, 0.32);

        transition:
          background 0.25s ease,
          border-color 0.25s ease,
          box-shadow 0.25s ease,
          transform 0.25s ease;
      }

      .mgb-finance .finance-panel:hover {
        transform: translateY(-1px);
      }

      .mgb-finance .finance-muted {
        color: var(--finance-muted) !important;
      }

      .mgb-finance .finance-text {
        color: var(--finance-text) !important;
      }

      .mgb-finance .finance-border {
        border-color: var(--finance-border) !important;
      }

      .mgb-finance * {
        scrollbar-width: thin;
        scrollbar-color: rgba(197, 168, 208, 0.22) transparent;
      }

      .mgb-finance .finance-glow {
        animation: financeFloat 9s ease-in-out infinite;
      }

      .mgb-finance .finance-enter {
        animation: financeEnter 0.65s cubic-bezier(0.2, 0.75, 0.25, 1) both;
      }

      .mgb-finance .finance-delay-1 {
        animation-delay: 0.08s;
      }

      .mgb-finance .finance-delay-2 {
        animation-delay: 0.16s;
      }

      .mgb-finance .finance-delay-3 {
        animation-delay: 0.24s;
      }

      @keyframes financeFloat {
        0%,
        100% {
          transform: translate3d(0, 0, 0) scale(1);
        }

        50% {
          transform: translate3d(0, -12px, 0) scale(1.04);
        }
      }

      @keyframes financeEnter {
        from {
          opacity: 0;
          transform: translateY(12px);
        }

        to {
          opacity: 1;
          transform: translateY(0);
        }
      }

      @keyframes financeSkeleton {
        to {
          background-position-x: -200%;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .mgb-finance *,
        .mgb-finance *::before,
        .mgb-finance *::after {
          animation-duration: 0.01ms !important;
          transition-duration: 0.01ms !important;
        }
      }
    `}</style>
  );
}

/*
 * =========================================================
 * REUSABLE COMPONENTS
 * =========================================================
 */

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="text-[8px] font-bold uppercase tracking-[.19em] text-purple-800/70 dark:text-purple-200/65">
      {children}
    </p>
  );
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
    <div
      className={`finance-panel group/panel relative overflow-hidden rounded-[20px] border border-purple-900/10 bg-card shadow-[0_14px_40px_-30px_rgba(74,49,70,.28)] dark:border-purple-100/[.09] dark:bg-[var(--erp-tone-292332)] dark:shadow-[0_12px_38px_-26px_rgba(0,0,0,.8)] transition duration-300 hover:border-purple-200/[.17] hover:shadow-[0_18px_45px_-26px_rgba(0,0,0,.85)] ${className}`}
    >
      {glow === "amber" && (
        <div className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-amber-300/[.06] blur-3xl transition duration-500 group-hover/panel:bg-amber-300/[.10]" />
      )}

      <div className="relative">{children}</div>
    </div>
  );
}

function Status({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-300/20 bg-purple-300/[.07] px-2 py-1 text-[7px] font-semibold uppercase tracking-wider text-purple-200">
      <span className="h-1 w-1 animate-pulse rounded-full bg-purple-300" />
      {children}
    </span>
  );
}

function MiniBars({
  values,
  color,
}: {
  values: number[];
  color: string;
}) {
  const max = Math.max(1, ...values);

  return (
    <div
      className="flex h-8 shrink-0 items-end gap-1 opacity-80"
      aria-hidden="true"
    >
      {values.map((value, index) => (
        <span
          key={index}
          className="w-1.5 rounded-t-sm transition-all duration-700"
          style={{
            height: `${Math.max(12, (value / max) * 100)}%`,
            backgroundColor: color,
            opacity: 0.45 + index * 0.22,
          }}
        />
      ))}
    </div>
  );
}

function ProgressRing({ value }: { value: number }) {
  const radius = 47;
  const circumference = 2 * Math.PI * radius;

  const offset =
    circumference -
    (Math.max(0, Math.min(100, value)) / 100) * circumference;

  return (
    <div className="relative flex h-[142px] w-[142px] items-center justify-center">
      <svg
        viewBox="0 0 120 120"
        className="h-full w-full -rotate-90"
      >
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,.07)"
          strokeWidth="8"
        />

        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="url(#financeRing)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-1000"
        />

        <defs>
          <linearGradient
            id="financeRing"
            x1="0"
            y1="0"
            x2="1"
            y2="1"
          >
            <stop offset="0%" stopColor="var(--erp-legacy-b995c7)" />
            <stop offset="100%" stopColor="var(--erp-legacy-60a5fa)" />
          </linearGradient>
        </defs>
      </svg>

      <div className="absolute text-center">
        <p className="text-[25px] font-semibold leading-none text-white">
          {value.toFixed(1)}%
        </p>

        <p className="mt-1 text-[8px] uppercase tracking-wider text-slate-500">
          Paid ratio
        </p>
      </div>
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
    emerald: "border-purple-300/70 text-purple-200",
  };

  return (
    <div className="flex items-start gap-2">
      <span
        className={`mt-0.5 h-2.5 w-2.5 rounded-[3px] border ${styles[color]}`}
      />

      <div className="min-w-0 flex-1">
        <p className="text-[9px] font-medium text-slate-200">
          {title}
        </p>

        <p className="mt-0.5 text-[8px] text-slate-500">
          {detail}
        </p>
      </div>

      <span
        className={`text-[10px] font-bold ${
          styles[color].split(" ").at(-1)
        }`}
      >
        {number(value)}
      </span>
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
    emerald:
      "bg-purple-400/10 text-purple-200 group-hover:bg-purple-400/15",
    blue:
      "bg-sky-400/10 text-sky-200 group-hover:bg-sky-400/15",
    violet:
      "bg-violet-400/10 text-violet-200 group-hover:bg-violet-400/15",
    amber:
      "bg-amber-400/10 text-amber-200 group-hover:bg-amber-400/15",
    orange:
      "bg-orange-400/10 text-orange-200 group-hover:bg-orange-400/15",
    rose:
      "bg-rose-400/10 text-rose-200 group-hover:bg-rose-400/15",
  };

  return (
    <Link
      href={href}
      className="finance-workspace-action group flex items-center gap-3 rounded-xl border border-white/[.065] bg-white/[.015] p-2.5 transition duration-200 hover:-translate-y-0.5 hover:border-purple-300/20 hover:bg-purple-300/[.035]"
    >
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${colors[tone]}`}
      >
        {icon}
      </span>

      <span className="min-w-0 flex-1">
        <strong className="block text-[9px] font-semibold text-slate-100">
          {title}
        </strong>

        <span className="mt-1 block text-[8px] leading-relaxed text-slate-500">
          {description}
        </span>
      </span>

      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-500 transition duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-purple-200" />
    </Link>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-8 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-400/10 text-purple-200">
        <Receipt className="h-4 w-4" />
      </div>

      <p className="mt-3 text-[9px] font-semibold text-slate-500">
        {message}
      </p>
    </div>
  );
}