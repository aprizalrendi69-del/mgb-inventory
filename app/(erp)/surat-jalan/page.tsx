
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Truck,
  Search,
  RefreshCw,
  Eye,
  FileText,
  CheckCircle2,
  Clock3,
  PackageCheck,
  ArrowUpRight,
  ChevronRight,
  Filter,
  X,
  CalendarDays,
  Users,
  Activity,
  Sparkles,
  Package,
  Wallet,
} from "lucide-react";

export default function SuratJalanPage() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("SEMUA");

  // =========================================================
  // DATE FILTER
  // Default = bulan berjalan
  // =========================================================

  function getCurrentMonthValue() {
    const now = new Date();

    return `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}`;
  }

  function getMonthStart(monthValue: string) {
    const [year, month] = monthValue.split("-").map(Number);

    if (!year || !month) return "";

    return `${year}-${String(month).padStart(2, "0")}-01`;
  }

  function getMonthEnd(monthValue: string) {
    const [year, month] = monthValue.split("-").map(Number);

    if (!year || !month) return "";

    const lastDay = new Date(year, month, 0).getDate();

    return `${year}-${String(month).padStart(2, "0")}-${String(
      lastDay
    ).padStart(2, "0")}`;
  }

  const currentMonth = getCurrentMonthValue();

  const [dateMode, setDateMode] = useState<
    "MONTH" | "CUSTOM"
  >("MONTH");

  const [selectedMonth, setSelectedMonth] =
    useState(currentMonth);

  const [startDate, setStartDate] = useState(
    getMonthStart(currentMonth)
  );

  const [endDate, setEndDate] = useState(
    getMonthEnd(currentMonth)
  );

  // =========================================================
  // HELPERS
  // =========================================================

  function toNumber(value: any): number {
    const result = Number(value ?? 0);

    return Number.isFinite(result) ? result : 0;
  }

  function formatRupiah(value: any) {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(toNumber(value));
  }

  // =========================================================
  // QTY DOCUMENT
  // =========================================================

  function getDocumentQty(item: any) {
    if (Array.isArray(item.items)) {
      return item.items.reduce(
        (total: number, detail: any) =>
          total + toNumber(detail.qty),
        0
      );
    }

    return toNumber(
      item.totalQty ??
      item.totalItem ??
      item.qty ??
      0
    );
  }

  // =========================================================
  // TOTAL HARGA DOCUMENT
  //
  // Prioritas:
  // 1. totalHarga dari API.
  // 2. totalAmount dari API.
  // 3. SUM subtotal item.
  // 4. SUM qty × price item.
  // =========================================================

  function getDocumentTotal(item: any) {
    if (
      item.totalHarga !== null &&
      item.totalHarga !== undefined &&
      Number.isFinite(Number(item.totalHarga))
    ) {
      return Number(item.totalHarga);
    }

    if (
      item.totalAmount !== null &&
      item.totalAmount !== undefined &&
      Number.isFinite(Number(item.totalAmount))
    ) {
      return Number(item.totalAmount);
    }

    if (Array.isArray(item.items)) {
      return item.items.reduce(
        (total: number, detail: any) => {
          if (
            detail.subtotal !== null &&
            detail.subtotal !== undefined &&
            Number.isFinite(Number(detail.subtotal))
          ) {
            return total + toNumber(detail.subtotal);
          }

          return (
            total +
            toNumber(detail.qty) *
              toNumber(
                detail.unitPrice ??
                detail.price
              )
          );
        },
        0
      );
    }

    return 0;
  }

  // =========================================================
  // LOAD DATA
  // =========================================================

  async function loadData() {
    try {
      setLoading(true);

      const res = await fetch("/api/delivery", {
        cache: "no-store",
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const json = await res.json();

      const result = Array.isArray(json)
        ? json
        : Array.isArray(json?.data)
        ? json.data
        : [];

      setData(result);
    } catch (err) {
      console.error("Load surat jalan error:", err);
      setData([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  // =========================================================
  // MONTH OPTIONS
  // =========================================================

  const monthOptions = useMemo(() => {
    const now = new Date();

    const result: {
      value: string;
      label: string;
    }[] = [];

    for (let month = 0; month <= now.getMonth(); month++) {
      const value = `${now.getFullYear()}-${String(
        month + 1
      ).padStart(2, "0")}`;

      const date = new Date(now.getFullYear(), month, 1);

      result.push({
        value,
        label: date.toLocaleDateString("id-ID", {
          month: "long",
          year: "numeric",
        }),
      });
    }

    return result.reverse();
  }, []);

  // =========================================================
  // MONTH CHANGE
  // =========================================================

  function handleMonthChange(value: string) {
    setDateMode("MONTH");
    setSelectedMonth(value);

    setStartDate(getMonthStart(value));
    setEndDate(getMonthEnd(value));
  }

  // =========================================================
  // CUSTOM DATE CHANGE
  // =========================================================

  function handleStartDateChange(value: string) {
    setDateMode("CUSTOM");
    setStartDate(value);

    if (endDate && value > endDate) {
      setEndDate(value);
    }
  }

  function handleEndDateChange(value: string) {
    setDateMode("CUSTOM");
    setEndDate(value);

    if (startDate && value < startDate) {
      setStartDate(value);
    }
  }

  // =========================================================
  // RESET FILTER
  // =========================================================

  function resetFilters() {
    const month = getCurrentMonthValue();

    setSearch("");
    setStatus("SEMUA");

    setDateMode("MONTH");
    setSelectedMonth(month);
    setStartDate(getMonthStart(month));
    setEndDate(getMonthEnd(month));
  }

  // =========================================================
  // DATE HELPER
  // =========================================================

  function getDateKey(value: any) {
    if (!value) return "";

    const raw = String(value);

    const match = raw.match(
      /^(\d{4})-(\d{2})-(\d{2})/
    );

    if (match) {
      return `${match[1]}-${match[2]}-${match[3]}`;
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "";
    }

    const year = date.getFullYear();
    const month = String(
      date.getMonth() + 1
    ).padStart(2, "0");
    const day = String(
      date.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  // =========================================================
  // FILTER
  // =========================================================

  const filteredData = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return data.filter((item: any) => {
      const nomor = String(
        item.number ?? ""
      ).toLowerCase();

      const customer = String(
        item.customer?.name ?? ""
      ).toLowerCase();

      const customerCode = String(
        item.customer?.code ?? ""
      ).toLowerCase();

      const itemStatus = String(
        item.status ?? ""
      ).toLowerCase();

      const deliveryDate = getDateKey(
        item.deliveryDate
      );

      const cocokSearch =
        !keyword ||
        nomor.includes(keyword) ||
        customer.includes(keyword) ||
        customerCode.includes(keyword) ||
        itemStatus.includes(keyword);

      const cocokStatus =
        status === "SEMUA" ||
        String(item.status ?? "").toUpperCase() === status;

      const cocokTanggal =
        !startDate ||
        !endDate ||
        (deliveryDate >= startDate &&
          deliveryDate <= endDate);

      return (
        cocokSearch &&
        cocokStatus &&
        cocokTanggal
      );
    });
  }, [
    data,
    search,
    status,
    startDate,
    endDate,
  ]);

  // =========================================================
  // SUMMARY
  // =========================================================

  const totalData = filteredData.length;

  const totalPending = filteredData.filter(
    (item: any) =>
      [
        "PENDING",
        "PROCESS",
        "PROCESSING",
        "DIKIRIM",
        "RELEASED",
        "PARTIAL",
      ].includes(String(item.status ?? "").toUpperCase())
  ).length;

  const totalDelivered = filteredData.filter(
    (item: any) =>
      [
        "DELIVERED",
        "RECEIVED",
        "SELESAI",
      ].includes(String(item.status ?? "").toUpperCase())
  ).length;

  const totalCustomer = useMemo(() => {
    const customers = filteredData
      .map(
        (item: any) =>
          item.customer?.id ??
          item.customer?.name
      )
      .filter(Boolean);

    return new Set(customers).size;
  }, [filteredData]);

  // =========================================================
  // TOTAL QTY & TOTAL VALUE
  // =========================================================

  const totalQty = useMemo(() => {
    return filteredData.reduce(
      (total, item) =>
        total + getDocumentQty(item),
      0
    );
  }, [filteredData]);

  const totalHarga = useMemo(() => {
    return filteredData.reduce(
      (total, item) =>
        total + getDocumentTotal(item),
      0
    );
  }, [filteredData]);

  const completionRate =
    totalData > 0
      ? Math.round(
          (totalDelivered / totalData) * 100
        )
      : 0;

  // =========================================================
  // ACTIVE FILTER STATE
  // =========================================================

  const hasActiveFilter =
    search !== "" ||
    status !== "SEMUA" ||
    dateMode !== "MONTH" ||
    selectedMonth !== currentMonth;

  // =========================================================
  // HELPERS
  // =========================================================

  function formatDate(value: any) {
    if (!value) return "-";

    const raw = String(value);
    const match = raw.match(
      /^(\d{4})-(\d{2})-(\d{2})/
    );

    if (match) {
      const date = new Date(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3])
      );

      return date.toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "-";
    }

    return date.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function getStatusLabel(value: any) {
    const current = String(value || "").toUpperCase();

    if (current === "RELEASED") return "Dalam Pengiriman";
    if (current === "PARTIAL") return "Diterima Sebagian";
    if (current === "DELIVERED") return "Diterima";
    if (current === "RECEIVED") return "Diterima";
    if (current === "SELESAI") return "Selesai";
    if (current === "PENDING") return "Pending";
    if (current === "PROCESS") return "Process";
    if (current === "PROCESSING") return "Processing";
    if (current === "DIKIRIM") return "Dikirim";

    return value || "Unknown";
  }

  // =========================================================
  // STATUS BADGE
  // =========================================================

  function StatusBadge({
    value,
  }: {
    value: string;
  }) {
    const current = String(value || "").toUpperCase();

    if (
      ["DELIVERED", "RECEIVED", "SELESAI"].includes(current)
    ) {
      return (
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-3 py-1.5 text-[10px] font-bold tracking-wide text-emerald-700 shadow-sm">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100">
            <CheckCircle2 className="h-3 w-3" />
          </span>

          {getStatusLabel(value)}
        </span>
      );
    }

    if (
      [
        "PENDING",
        "PROCESS",
        "PROCESSING",
        "DIKIRIM",
        "RELEASED",
        "PARTIAL",
      ].includes(current)
    ) {
      return (
        <span className="inline-flex items-center gap-2 rounded-full border border-amber-200/80 bg-amber-50/80 px-3 py-1.5 text-[10px] font-bold tracking-wide text-amber-700 shadow-sm">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-100">
            <Clock3 className="h-3 w-3" />
          </span>

          {getStatusLabel(value)}
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[10px] font-bold tracking-wide text-slate-600">
        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />

        {getStatusLabel(value)}
      </span>
    );
  }

  // =========================================================
  // KPI CARD
  // =========================================================

  function SummaryCard({
    title,
    value,
    description,
    icon,
    iconClass,
    iconBg,
    valueClass,
    percentage,
  }: {
    title: string;
    value: string | number;
    description: string;
    icon: React.ReactNode;
    iconClass: string;
    iconBg: string;
    valueClass: string;
    percentage?: number;
  }) {
    return (
      <div className="group relative overflow-hidden rounded-[22px] border border-slate-200/80 bg-card px-5 py-5 shadow-[0_4px_18px_rgba(15,23,42,0.035)] transition-all duration-300 hover:-translate-y-1 hover:border-slate-300 hover:shadow-[0_16px_38px_rgba(15,23,42,0.075)]">
        <div className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-slate-100/70 blur-3xl transition duration-500 group-hover:scale-150" />

        <div className="relative">
          <div className="flex items-start justify-between">
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-[15px] ${iconBg} ${iconClass} ring-1 ring-inset ring-black/[0.025]`}
            >
              {icon}
            </div>

            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-50 text-slate-300 transition group-hover:bg-slate-100 group-hover:text-slate-500">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </div>
          </div>

          <div className="mt-5">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              {title}
            </p>

            <div className="mt-1 flex items-end gap-2">
              <p
                className={`text-[29px] font-bold tracking-[-0.04em] ${valueClass}`}
              >
                {value}
              </p>

              {percentage !== undefined && (
                <span className="mb-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-600">
                  {percentage}%
                </span>
              )}
            </div>

            <p className="mt-1 text-[11px] font-medium text-slate-400">
              {description}
            </p>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================
  // PAGE
  // =========================================================

  return (
    <div className="min-h-full bg-[var(--erp-panel-tone-f6f5f6)]">
      <div className="mx-auto w-full max-w-[1680px] p-4 md:p-6 lg:p-8">

        {/* HERO HEADER */}

        <section className="relative mb-7 overflow-hidden rounded-[28px] bg-[var(--erp-tone-271c2f)] shadow-[0_18px_50px_rgba(22,53,45,0.13)]">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute -right-24 -top-32 h-80 w-80 rounded-full bg-[var(--erp-tone-7a4e73)]/25 blur-3xl" />
            <div className="absolute -bottom-40 left-1/3 h-80 w-80 rounded-full bg-[var(--erp-tone-7a4e73)]/10 blur-3xl" />
            <div className="absolute right-10 top-8 h-36 w-36 rounded-full border border-white/5" />
            <div className="absolute right-20 top-18 h-24 w-24 rounded-full border border-white/5" />
          </div>

          <div className="relative flex flex-col gap-7 px-6 py-7 md:px-8 md:py-8 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[18px] border border-white/10 bg-white/10 shadow-lg backdrop-blur-sm">
                <div className="absolute inset-0 bg-gradient-to-br from-[var(--erp-tone-8c6085)]/60 to-transparent" />
                <Truck className="relative h-6 w-6 text-white" />
              </div>

              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.15em] text-[var(--erp-arb-dfdbe3)] backdrop-blur-sm">
                    <Sparkles className="h-3 w-3" />
                    Logistics
                  </span>

                  <ChevronRight className="h-3 w-3 text-white/30" />

                  <span className="text-[9px] font-bold uppercase tracking-[0.15em] text-white/45">
                    Delivery Management
                  </span>
                </div>

                <h1 className="text-[27px] font-bold tracking-[-0.035em] text-white md:text-[32px]">
                  Surat Jalan
                </h1>

                <p className="mt-1.5 max-w-xl text-sm leading-6 text-white/55">
                  Monitor, lacak, dan kelola seluruh dokumen
                  pengiriman barang secara terpusat.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3 rounded-[20px] border border-white/10 bg-white/[0.07] px-4 py-3 backdrop-blur-md">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-tone-7a4e73)]/30">
                <Activity className="h-4 w-4 text-[#A9D0C3]" />
              </div>

              <div>
                <p className="text-[8px] font-bold uppercase tracking-[0.15em] text-white/35">
                  System Status
                </p>

                <div className="mt-0.5 flex items-center gap-2">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  <p className="text-xs font-semibold text-white/80">
                    Pengiriman Aktif
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* KPI */}

        <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            title="Total Surat Jalan"
            value={totalData.toLocaleString("id-ID")}
            description="Sesuai periode filter"
            icon={<FileText className="h-5 w-5" />}
            iconClass="text-[var(--erp-legacy-7a4e73)]"
            iconBg="bg-[var(--erp-panel-tone-f2f0f4)]"
            valueClass="text-[var(--erp-arb-281d30)]"
          />

          <SummaryCard
            title="Dalam Proses"
            value={totalPending.toLocaleString("id-ID")}
            description="Pengiriman belum selesai"
            icon={<Clock3 className="h-5 w-5" />}
            iconClass="text-amber-600"
            iconBg="bg-amber-50"
            valueClass="text-amber-600"
          />

          <SummaryCard
            title="Total Qty"
            value={totalQty.toLocaleString("id-ID", {
              maximumFractionDigits: 3,
            })}
            description="Akumulasi seluruh barang"
            icon={<Package className="h-5 w-5" />}
            iconClass="text-blue-600"
            iconBg="bg-blue-50"
            valueClass="text-blue-600"
          />

          <SummaryCard
            title="Total Nilai Barang"
            value={formatRupiah(totalHarga)}
            description={`${totalDelivered} dokumen selesai`}
            icon={<Wallet className="h-5 w-5" />}
            iconClass="text-emerald-600"
            iconBg="bg-emerald-50"
            valueClass="text-emerald-600"
          />
        </div>

        {/* MAIN CARD */}

        <section className="overflow-hidden rounded-[28px] border border-slate-200/80 bg-card shadow-[0_5px_25px_rgba(15,23,42,0.045)]">

          {/* CARD HEADER */}

          <div className="border-b border-slate-100">
            <div className="flex flex-col gap-5 px-5 py-5 lg:px-6">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f2f0f4)] text-[var(--erp-legacy-7a4e73)]">
                    <PackageCheck className="h-4.5 w-4.5" />
                  </div>

                  <div>
                    <h2 className="text-sm font-bold text-[var(--erp-arb-281d30)]">
                      Daftar Surat Jalan
                    </h2>

                    <p className="mt-0.5 text-[10px] font-medium text-slate-400">
                      Data pengiriman dan status terbaru
                    </p>
                  </div>
                </div>
              </div>

              {/* TOOLBAR */}

              <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-[minmax(260px,1fr)_190px_190px_190px_110px]">

                {/* SEARCH */}

                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nomor SJ atau customer..."
                    className="h-11 w-full rounded-xl border border-slate-200 bg-[var(--erp-panel-tone-f9f8fa)] pl-10 pr-10 text-xs font-medium text-slate-700 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                  />

                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* MONTH */}

                <div className="relative">
                  <CalendarDays className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />

                  <select
                    value={
                      dateMode === "MONTH"
                        ? selectedMonth
                        : ""
                    }
                    onChange={(e) => {
                      const value = e.target.value;

                      if (value) {
                        handleMonthChange(value);
                      }
                    }}
                    className="h-11 w-full appearance-none rounded-xl border border-slate-200 bg-[var(--erp-panel-tone-f9f8fa)] pl-9 pr-9 text-xs font-semibold text-slate-600 outline-none transition hover:border-slate-300 focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                  >
                    {dateMode === "CUSTOM" && (
                      <option value="">
                        Periode Custom
                      </option>
                    )}

                    {monthOptions.map((month) => (
                      <option
                        key={month.value}
                        value={month.value}
                      >
                        {month.label}
                      </option>
                    ))}
                  </select>

                  <ChevronRight className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rotate-90 text-slate-400" />
                </div>

                {/* START DATE */}

                <div className="relative">
                  <CalendarDays className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />

                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) =>
                      handleStartDateChange(e.target.value)
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 bg-[var(--erp-panel-tone-f9f8fa)] pl-9 pr-3 text-xs font-semibold text-slate-600 outline-none transition hover:border-slate-300 focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                    title="Tanggal mulai"
                  />
                </div>

                {/* END DATE */}

                <div className="relative">
                  <CalendarDays className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />

                  <input
                    type="date"
                    value={endDate}
                    min={startDate || undefined}
                    onChange={(e) =>
                      handleEndDateChange(e.target.value)
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 bg-[var(--erp-panel-tone-f9f8fa)] pl-9 pr-3 text-xs font-semibold text-slate-600 outline-none transition hover:border-slate-300 focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                    title="Tanggal akhir"
                  />
                </div>

                {/* STATUS */}

                <div className="relative">
                  <Filter className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />

                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="h-11 w-full appearance-none rounded-xl border border-slate-200 bg-[var(--erp-panel-tone-f9f8fa)] pl-9 pr-9 text-xs font-semibold text-slate-600 outline-none transition hover:border-slate-300 focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                  >
                    <option value="SEMUA">Semua Status</option>
                    <option value="PENDING">Pending</option>
                    <option value="PROCESS">Process</option>
                    <option value="PROCESSING">Processing</option>
                    <option value="DIKIRIM">Dikirim</option>
                    <option value="DELIVERED">Delivered</option>
                    <option value="RECEIVED">Received</option>
                    <option value="SELESAI">Selesai</option>
                  </select>

                  <ChevronRight className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rotate-90 text-slate-400" />
                </div>

                {/* REFRESH */}

                <button
                  type="button"
                  onClick={loadData}
                  disabled={loading}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-card px-4 text-xs font-bold text-slate-600 shadow-sm transition hover:border-[#C7DAD3] hover:bg-[var(--erp-panel-tone-f9f8fa)] hover:text-[var(--erp-arb-281d30)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      loading ? "animate-spin" : ""
                    }`}
                  />
                  Refresh
                </button>
              </div>
            </div>

            {/* PERIOD INFO */}

            <div className="flex flex-col gap-2 border-t border-slate-100 bg-[#FBFBFB] px-5 py-3 lg:flex-row lg:items-center lg:justify-between lg:px-6">
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-medium text-slate-400">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--erp-tone-7a4e73)]" />

                Periode

                <span className="rounded-lg border border-[var(--erp-tone-e3dfe6)] bg-card px-2 py-1 font-bold text-[var(--erp-arb-281d30)]">
                  {dateMode === "MONTH"
                    ? monthOptions.find(
                        (item) => item.value === selectedMonth
                      )?.label ?? selectedMonth
                    : `${startDate || "-"} s/d ${endDate || "-"}`}
                </span>

                <span className="text-slate-300">•</span>

                Menampilkan

                <span className="font-bold text-slate-700">
                  {filteredData.length.toLocaleString("id-ID")}
                </span>

                dari

                <span className="font-bold text-slate-700">
                  {data.length.toLocaleString("id-ID")}
                </span>

                dokumen
              </div>

              <div className="flex items-center gap-4">
                <div className="hidden items-center gap-1.5 text-[10px] font-medium text-slate-400 sm:flex">
                  <CalendarDays className="h-3.5 w-3.5" />
                  Filter berdasarkan deliveryDate
                </div>

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[var(--erp-legacy-7a4e73)] transition hover:text-[var(--erp-arb-281d30)]"
                  >
                    <X className="h-3 w-3" />
                    Reset filter
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* TABLE */}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1250px]">
              <thead>
                <tr className="border-b border-slate-100 bg-[var(--erp-panel-tone-faf9fb)]">
                  <th className="w-16 px-6 py-4 text-left text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">
                    No
                  </th>

                  <th className="px-5 py-4 text-left text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">
                    Dokumen
                  </th>

                  <th className="px-5 py-4 text-left text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">
                    Tanggal
                  </th>

                  <th className="px-5 py-4 text-left text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">
                    Customer
                  </th>

                  <th className="px-5 py-4 text-center text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">
                    Total Qty
                  </th>

                  <th className="px-5 py-4 text-right text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">
                    Total Harga
                  </th>

                  <th className="px-5 py-4 text-center text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">
                    Status
                  </th>

                  <th className="w-36 px-6 py-4 text-center text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  Array.from({ length: 5 }).map((_, index) => (
                    <tr key={index}>
                      <td colSpan={8} className="px-6 py-5">
                        <div className="flex animate-pulse items-center gap-4">
                          <div className="h-8 w-8 rounded-lg bg-slate-100" />
                          <div className="h-4 w-36 rounded bg-slate-100" />
                          <div className="h-4 w-24 rounded bg-slate-100" />
                          <div className="h-4 w-40 rounded bg-slate-100" />
                          <div className="ml-auto h-7 w-24 rounded-full bg-slate-100" />
                        </div>
                      </td>
                    </tr>
                  ))
                ) : filteredData.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-24 text-center">
                      <div className="mx-auto flex max-w-sm flex-col items-center">
                        <div className="relative flex h-20 w-20 items-center justify-center rounded-[26px] border border-[var(--erp-tone-e3dfe6)] bg-[var(--erp-panel-tone-f2f0f4)]">
                          <div className="absolute inset-2 rounded-[20px] border border-[var(--erp-tone-e3dfe6)]" />
                          <Truck className="relative h-7 w-7 text-[var(--erp-legacy-7a4e73)]" />
                        </div>

                        <p className="mt-6 text-sm font-bold text-slate-700">
                          Tidak ada surat jalan
                        </p>

                        <p className="mt-1.5 text-xs leading-5 text-slate-400">
                          Tidak ditemukan dokumen yang sesuai
                          dengan periode, pencarian, atau filter saat ini.
                        </p>

                        {hasActiveFilter && (
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[var(--erp-tone-281d30)] px-4 py-2.5 text-[11px] font-bold text-white shadow-lg shadow-[var(--erp-arb-281d30)]/10 transition hover:-translate-y-0.5 hover:bg-[var(--erp-tone-372a42)]"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Reset Filter
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredData.map((item: any, index: number) => {
                    const qty = getDocumentQty(item);
                    const harga = getDocumentTotal(item);

                    return (
                      <tr
                        key={item.id}
                        className="group transition-colors duration-200 hover:bg-[#FCFCFC]"
                      >
                        {/* NO */}

                        <td className="px-6 py-5">
                          <span className="font-mono text-[10px] font-bold text-slate-300">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                        </td>

                        {/* DOCUMENT */}

                        <td className="px-5 py-5">
                          <div className="flex items-center gap-3">
                            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--erp-tone-e3dfe6)] bg-[var(--erp-panel-tone-f2f0f4)] transition-all duration-200 group-hover:border-[#BCD5CA] group-hover:bg-[var(--erp-panel-tone-ece9ee)]">
                              <FileText className="h-4 w-4 text-[var(--erp-legacy-7a4e73)]" />
                            </div>

                            <div className="min-w-0">
                              <p className="font-mono text-[13px] font-bold tracking-tight text-[var(--erp-arb-281d30)]">
                                {item.number || "-"}
                              </p>

                              <div className="mt-1 flex items-center gap-1.5">
                                <span className="h-1 w-1 rounded-full bg-[var(--erp-tone-7a4e73)]" />

                                <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                                  Delivery Document
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* DATE */}

                        <td className="px-5 py-5">
                          <div className="flex items-center gap-2.5">
                            <div className="hidden h-8 w-8 items-center justify-center rounded-lg bg-slate-50 text-slate-400 sm:flex">
                              <CalendarDays className="h-3.5 w-3.5" />
                            </div>

                            <div>
                              <p className="text-xs font-bold text-slate-700">
                                {formatDate(item.deliveryDate)}
                              </p>

                              <p className="mt-0.5 text-[9px] font-medium text-slate-400">
                                Tanggal pengiriman
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* CUSTOMER */}

                        <td className="px-5 py-5">
                          <div className="flex items-center gap-3">
                            <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-400 sm:flex">
                              <Users className="h-3.5 w-3.5" />
                            </div>

                            <div className="min-w-0 max-w-[250px]">
                              <p className="truncate text-xs font-bold text-slate-700">
                                {item.customer?.name || "-"}
                              </p>

                              {item.customer?.code ? (
                                <span className="mt-1 inline-flex rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[8px] font-bold tracking-wide text-slate-400">
                                  {item.customer.code}
                                </span>
                              ) : (
                                <p className="mt-1 text-[9px] text-slate-400">
                                  Customer
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* TOTAL QTY */}

                        <td className="px-5 py-5 text-center">
                          <div className="inline-flex min-w-[90px] flex-col items-center rounded-xl border border-blue-100 bg-blue-50/70 px-3 py-2">
                            <span className="text-[13px] font-bold tabular-nums text-blue-700">
                              {qty.toLocaleString("id-ID", {
                                maximumFractionDigits: 3,
                              })}
                            </span>

                            <span className="mt-0.5 text-[8px] font-bold uppercase tracking-[0.12em] text-blue-400">
                              Total Barang
                            </span>
                          </div>
                        </td>

                        {/* TOTAL HARGA */}

                        <td className="px-5 py-5 text-right">
                          <div className="inline-flex min-w-[150px] flex-col items-end rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2">
                            <span className="text-[12px] font-bold tabular-nums text-emerald-700">
                              {formatRupiah(harga)}
                            </span>

                            <span className="mt-0.5 text-[8px] font-bold uppercase tracking-[0.12em] text-emerald-500">
                              Nilai Dokumen
                            </span>
                          </div>
                        </td>

                        {/* STATUS */}

                        <td className="px-5 py-5 text-center">
                          <StatusBadge value={item.status} />
                        </td>

                        {/* ACTION */}

                        <td className="px-6 py-5">
                          <div className="flex justify-center">
                            <Link
                              href={`/surat-jalan/${item.id}`}
                              className="group/detail inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--erp-tone-e3dfe6)] bg-[var(--erp-panel-tone-f5f3f6)] px-3.5 text-[10px] font-bold text-[var(--erp-legacy-7a4e73)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--erp-tone-281d30)] hover:bg-[var(--erp-tone-281d30)] hover:text-white hover:shadow-lg hover:shadow-[var(--erp-arb-281d30)]/10"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Detail
                              <ChevronRight className="h-3 w-3 transition-transform duration-200 group-hover/detail:translate-x-0.5" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* TABLE FOOTER */}

          {!loading && filteredData.length > 0 && (
            <div className="flex flex-col gap-4 border-t border-slate-100 bg-[#FBFBFB] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f2f0f4)]">
                  <Truck className="h-3 w-3 text-[var(--erp-legacy-7a4e73)]" />
                </div>

                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-slate-400">
                    Delivery Management
                  </p>

                  <p className="text-[10px] font-semibold text-slate-500">
                    {filteredData.length.toLocaleString("id-ID")} dokumen ditampilkan
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="rounded-xl border border-blue-100 bg-blue-50 px-3 py-2">
                  <p className="text-[8px] font-bold uppercase tracking-wider text-blue-400">
                    Total Qty
                  </p>

                  <p className="mt-0.5 text-xs font-bold text-blue-700">
                    {totalQty.toLocaleString("id-ID", {
                      maximumFractionDigits: 3,
                    })}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2">
                  <p className="text-[8px] font-bold uppercase tracking-wider text-emerald-500">
                    Total Harga
                  </p>

                  <p className="mt-0.5 text-xs font-bold text-emerald-700">
                    {formatRupiah(totalHarga)}
                  </p>
                </div>

                <div className="flex items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1.5">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />

                  <span className="text-[9px] font-bold uppercase tracking-[0.1em] text-emerald-700">
                    Sistem Aktif
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* BOTTOM MICRO FOOTER */}

        <div className="mt-5 flex flex-col items-center justify-between gap-2 px-2 text-[9px] font-medium text-slate-400 sm:flex-row">
          <p>
            MGB Inventory System • Logistics Management
          </p>

          <p>
            Data pengiriman terintegrasi
          </p>
        </div>
      </div>
    </div>
  );
}
