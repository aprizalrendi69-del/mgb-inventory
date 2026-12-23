
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Users,
  ShieldCheck,
  History,
  Search,
  RefreshCw,
  Monitor,
  Clock3,
  MapPin,
  FileJson2,
  CircleDot,
  ChevronDown,
  CalendarDays,
  Filter,
  X,
  ArrowUpRight,
  Radio,
  Eye,
  Database,
  CheckCircle2,
  AlertCircle,
  Layers3,
  Fingerprint,
  Wifi,
  Server,
} from "lucide-react";

type Tab = "live" | "history" | "audit";

type Payload = {
  success: boolean;
  summary: {
    online: number;
    activitiesToday: number;
    auditTotal: number;
    activeUsers: number;
  };
  users: any[];
  outlets: any[];
  onlineUsers: any[];
  activities: any[];
  audits: any[];
  activityCount?: number;
  auditCount?: number;
};

const cls =
  "rounded-2xl border border-slate-200/80 bg-card shadow-sm dark:border-white/[0.07] dark:bg-[#111c2b]";

const inputCls =
  "h-10 w-full rounded-xl border border-slate-200 bg-card px-3 text-xs font-medium text-slate-700 outline-none transition-all placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-white/10 dark:bg-[#0c1725] dark:text-slate-100";

const dateText = (value?: string) => {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
};

const prettyJson = (value: any) => {
  if (value === null || value === undefined || value === "") {
    return "-";
  }

  try {
    const parsed =
      typeof value === "string" ? JSON.parse(value) : value;

    return JSON.stringify(parsed, null, 2);
  } catch {
    return typeof value === "string"
      ? value
      : JSON.stringify(value, null, 2);
  }
};

const actionStyle = (action: string) => {
  const styles: Record<string, string> = {
    CREATE:
      "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    UPDATE:
      "bg-blue-500/10 text-blue-700 dark:text-blue-300",
    DELETE:
      "bg-rose-500/10 text-rose-700 dark:text-rose-300",
    APPROVE:
      "bg-violet-500/10 text-violet-700 dark:text-violet-300",
    REJECT:
      "bg-orange-500/10 text-orange-700 dark:text-orange-300",
    NAVIGATE:
      "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  };

  return styles[action] ||
    "bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-300";
};

const actionLabel = (action: string) => {
  const labels: Record<string, string> = {
    CREATE: "Membuat data",
    UPDATE: "Mengubah data",
    DELETE: "Menghapus data",
    APPROVE: "Menyetujui",
    REJECT: "Menolak",
    NAVIGATE: "Navigasi",
  };

  return labels[action] || action || "-";
};

function StatCard({
  label,
  value,
  icon: Icon,
  color,
  description,
}: any) {
  return (
    <div className={`${cls} group relative overflow-hidden p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg`}>
      <div className={`absolute -right-8 -top-8 h-28 w-28 rounded-full opacity-[0.07] blur-2xl ${color}`} />

      <div className="relative flex items-center justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[.12em] text-slate-400">
            {label}
          </p>

          <p className="mt-3 text-3xl font-black tracking-tight text-slate-900 dark:text-white">
            {Number(value || 0).toLocaleString("id-ID")}
          </p>

          <p className="mt-1 text-[10px] font-medium text-slate-400">
            {description}
          </p>
        </div>

        <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${color} bg-opacity-10`}>
          <Icon size={22} />
        </div>
      </div>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
}: any) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-slate-100 text-slate-400 dark:bg-white/5 dark:text-slate-500">
        <Icon size={27} />
      </div>

      <h3 className="mt-5 text-sm font-bold text-slate-800 dark:text-white">
        {title}
      </h3>

      <p className="mt-2 max-w-sm text-xs leading-6 text-slate-400">
        {description}
      </p>
    </div>
  );
}

function Snapshot({
  title,
  value,
  type,
}: {
  title: string;
  value: any;
  type: "before" | "after";
}) {
  const content = prettyJson(value);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10">
      <div className={`flex items-center justify-between px-4 py-3 ${
        type === "before"
          ? "bg-rose-50 dark:bg-rose-500/[0.07]"
          : "bg-emerald-50 dark:bg-emerald-500/[0.07]"
      }`}>
        <div className="flex items-center gap-2">
          <div className={`h-2 w-2 rounded-full ${
            type === "before" ? "bg-rose-500" : "bg-emerald-500"
          }`} />

          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
            {title}
          </span>
        </div>

        <FileJson2 size={14} className="text-slate-400" />
      </div>

      <pre className="max-h-[320px] overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-4 font-mono text-[10px] leading-6 text-slate-600 dark:bg-[#0a1421] dark:text-slate-300">
        {content}
      </pre>
    </div>
  );
}

export default function UserMonitoringPage() {
  const [tab, setTab] = useState<Tab>("live");

  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [userId, setUserId] = useState("");
  const [outletId, setOutletId] = useState("");
  const [moduleName, setModuleName] = useState("");
  const [action, setAction] = useState("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [selectedAudit, setSelectedAudit] = useState<any>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);

    try {
      const params = new URLSearchParams();

      if (userId) params.set("userId", userId);
      if (outletId) params.set("outletId", outletId);
      if (moduleName) params.set("module", moduleName);
      if (action) params.set("action", action);
      if (q.trim()) params.set("q", q.trim());
      if (from) params.set("from", from);
      if (to) params.set("to", to);

      const response = await fetch(
        `/api/user-monitoring?${params.toString()}`,
        {
          cache: "no-store",
          credentials: "include",
          headers: {
            Accept: "application/json",
          },
        }
      );

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(
          json.message || "Tidak dapat memuat monitoring."
        );
      }

      // Normalisasi respons agar kompatibel dengan beberapa
      // kemungkinan nama properti dari API.
      const normalized: Payload = {
        ...json,
        summary: {
          online: json.summary?.online ?? 0,
          activitiesToday: json.summary?.activitiesToday ?? 0,
          auditTotal: json.summary?.auditTotal ?? json.auditCount ?? 0,
          activeUsers: json.summary?.activeUsers ?? 0,
        },
        users: Array.isArray(json.users) ? json.users : [],
        outlets: Array.isArray(json.outlets) ? json.outlets : [],
        onlineUsers: Array.isArray(json.onlineUsers)
          ? json.onlineUsers
          : [],
        activities: Array.isArray(json.activities)
          ? json.activities
          : [],
        audits: Array.isArray(json.audits)
          ? json.audits
          : Array.isArray(json.auditLogs)
            ? json.auditLogs
            : Array.isArray(json.auditTrail)
              ? json.auditTrail
              : [],
      };

      setData(normalized);
      setLastUpdated(new Date());
      setError("");
    } catch (e: any) {
      setError(e?.message || "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  }, [
    userId,
    outletId,
    moduleName,
    action,
    q,
    from,
    to,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void load(true);
    }, 15000);

    return () => window.clearInterval(timer);
  }, [load]);

  const moduleOptions = useMemo(
    () =>
      Array.from(
        new Set(
          [
            ...(data?.activities || []),
            ...(data?.audits || []),
          ]
            .map((x: any) => x.module)
            .filter(Boolean)
        )
      ).sort(),
    [data]
  );

  const rows =
    tab === "audit"
      ? data?.audits || []
      : data?.activities || [];

  const clearFilters = () => {
    setUserId("");
    setOutletId("");
    setModuleName("");
    setAction("");
    setQ("");
    setFrom("");
    setTo("");
  };

  const onlineUsers = data?.onlineUsers || [];
  const audits = data?.audits || [];

  return (
    <div className="mx-auto w-full max-w-[1700px] space-y-6 pb-12">

      {/* PREMIUM HEADER */}
      <section className="relative isolate overflow-hidden rounded-[30px] border border-emerald-900/20 bg-gradient-to-br from-[var(--erp-tone-2b2034)] via-[var(--erp-tone-362841)] to-[#102b2b] p-6 text-white shadow-xl shadow-emerald-950/10 sm:p-8">

        <div className="pointer-events-none absolute -right-24 -top-28 h-96 w-96 rounded-full bg-emerald-300/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 left-1/3 h-80 w-80 rounded-full bg-teal-300/[0.08] blur-3xl" />

        <div className="relative flex flex-col justify-between gap-6 xl:flex-row xl:items-end">
          <div>
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-200/20 bg-white/[0.08] px-3 py-1.5">
              <Radio size={13} className="animate-pulse text-emerald-300" />
              <span className="text-[9px] font-black uppercase tracking-[.22em] text-emerald-100">
                Central Control System
              </span>
              <span className="h-1 w-1 rounded-full bg-emerald-300" />
              <span className="text-[9px] font-bold text-emerald-100/70">
                LIVE
              </span>
            </div>

            <h1 className="text-2xl font-black tracking-tight sm:text-4xl">
              User Activity Monitoring
            </h1>

            <p className="mt-3 max-w-2xl text-xs leading-6 text-emerald-50/65 sm:text-sm">
              Pusat kendali aktivitas pengguna MGB Inventory.
              Pantau kehadiran, navigasi halaman, perubahan transaksi,
              dan seluruh jejak audit dalam satu dashboard.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3 text-[10px] font-medium text-emerald-100/70">
              <span className="flex items-center gap-1.5">
                <ShieldCheck size={13} />
                ADMIN PUSAT
              </span>
              <span className="h-1 w-1 rounded-full bg-emerald-100/30" />
              <span className="flex items-center gap-1.5">
                <Database size={13} />
                Activity Database
              </span>
              <span className="h-1 w-1 rounded-full bg-emerald-100/30" />
              <span className="flex items-center gap-1.5">
                <Wifi size={13} />
                Auto Sync 15s
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-white/10 bg-white/[0.07] px-4 py-2.5">
              <p className="text-[9px] font-bold uppercase tracking-widest text-emerald-100/50">
                Terakhir diperbarui
              </p>
              <p className="mt-1 text-xs font-bold text-white">
                {lastUpdated
                  ? lastUpdated.toLocaleTimeString("id-ID")
                  : "Memuat..."}
              </p>
            </div>

            <button
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.10] px-5 text-xs font-bold text-white shadow-lg transition hover:bg-white/[0.18] disabled:opacity-50"
            >
              <RefreshCw
                size={14}
                className={loading ? "animate-spin" : ""}
              />
              Refresh Data
            </button>
          </div>
        </div>
      </section>

      {/* ERROR */}
      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-700 dark:border-rose-400/20 dark:bg-rose-500/[0.08] dark:text-rose-200">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="text-xs font-bold">Gagal memuat data monitoring</p>
            <p className="mt-1 text-xs opacity-80">{error}</p>
          </div>
        </div>
      )}

      {/* STATISTICS */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="User Online"
          value={data?.summary.online}
          icon={Users}
          color="text-emerald-600 bg-emerald-500"
          description="Pengguna aktif saat ini"
        />

        <StatCard
          label="Aktivitas Hari Ini"
          value={data?.summary.activitiesToday}
          icon={Activity}
          color="text-sky-600 bg-sky-500"
          description="Total aktivitas tercatat"
        />

        <StatCard
          label="Total Audit Trail"
          value={data?.summary.auditTotal}
          icon={ShieldCheck}
          color="text-violet-600 bg-violet-500"
          description="Riwayat perubahan data"
        />

        <StatCard
          label="User Aktif"
          value={data?.summary.activeUsers}
          icon={Monitor}
          color="text-amber-600 bg-amber-500"
          description="Pengguna terdeteksi aktif"
        />
      </div>

      {/* MAIN CONTENT */}
      <section className={`${cls} overflow-hidden`}>

        {/* TABS */}
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200/80 p-4 dark:border-white/[0.07] sm:flex-row sm:items-center sm:px-5">
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              Monitoring Center
            </h2>
            <p className="mt-1 text-[10px] text-slate-400">
              Informasi aktivitas seluruh pengguna ERP
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5 rounded-2xl bg-slate-100 p-1 dark:bg-[#0a1421]">
            {([
              ["live", "Live Monitoring", Monitor],
              ["history", "Activity History", History],
              ["audit", "Audit Trail", ShieldCheck],
            ] as const).map(([key, label, Icon]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-[10px] font-bold transition-all ${
                  tab === key
                    ? "bg-card text-emerald-800 shadow-sm dark:bg-[#1c2b3b] dark:text-emerald-300"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                <Icon size={14} />
                {label}
                {key === "audit" && (
                  <span className={`rounded-md px-1.5 py-0.5 text-[9px] ${
                    tab === key
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                      : "bg-slate-200 text-slate-500 dark:bg-white/10"
                  }`}>
                    {data?.summary.auditTotal ?? 0}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* FILTERS */}
        <div className="border-b border-slate-200/80 bg-slate-50/70 p-4 dark:border-white/[0.07] dark:bg-white/[0.015] sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Filter size={14} className="text-emerald-600" />
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">
                Filter & Pencarian
              </span>
            </div>

            <button
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 text-[10px] font-bold text-rose-500 hover:text-rose-600"
            >
              <X size={12} />
              Reset Filter
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <select
              className={inputCls}
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
            >
              <option value="">Semua User</option>
              {(data?.users || []).map((u: any) => (
                <option key={u.id} value={u.id}>
                  {u.fullname} · {u.role}
                </option>
              ))}
            </select>

            <select
              className={inputCls}
              value={outletId}
              onChange={(e) => setOutletId(e.target.value)}
            >
              <option value="">Semua Outlet</option>
              {(data?.outlets || []).map((o: any) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>

            <select
              className={inputCls}
              value={moduleName}
              onChange={(e) => setModuleName(e.target.value)}
            >
              <option value="">Semua Modul</option>
              {moduleOptions.map((m: any) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <select
              className={inputCls}
              value={action}
              onChange={(e) => setAction(e.target.value)}
            >
              <option value="">Semua Aktivitas</option>
              <option value="NAVIGATE">Navigasi Halaman</option>
              <option value="CREATE">Create</option>
              <option value="UPDATE">Update</option>
              <option value="DELETE">Delete</option>
              <option value="APPROVE">Approve</option>
              <option value="REJECT">Reject</option>
            </select>

            <div className="relative">
              <CalendarDays size={13} className="absolute left-3 top-3 text-slate-400" />
              <input
                type="date"
                className={`${inputCls} pl-9`}
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                aria-label="Dari tanggal"
              />
            </div>

            <div className="relative">
              <CalendarDays size={13} className="absolute left-3 top-3 text-slate-400" />
              <input
                type="date"
                className={`${inputCls} pl-9`}
                value={to}
                onChange={(e) => setTo(e.target.value)}
                aria-label="Sampai tanggal"
              />
            </div>
          </div>

          <div className="relative mt-3">
            <Search size={15} className="absolute left-3 top-3 text-slate-400" />
            <input
              className={`${inputCls} h-11 pl-9`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama user, username, deskripsi, nomor dokumen..."
            />
          </div>
        </div>

        {/* LIVE MONITORING */}
        {tab === "live" && (
          <div className="p-4 sm:p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Pengguna Sedang Online
                  </h3>
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                </div>
                <p className="mt-1 text-[10px] text-slate-400">
                  Heartbeat diterima dalam 45 detik terakhir.
                </p>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 dark:border-emerald-500/20 dark:bg-emerald-500/[0.07]">
                <span className="text-xs font-black text-emerald-700 dark:text-emerald-300">
                  {onlineUsers.length} ONLINE
                </span>
              </div>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              {onlineUsers.map((u: any) => (
                <div
                  key={u.id}
                  className="group rounded-2xl border border-slate-200/80 bg-card p-4 transition-all hover:border-emerald-500/40 hover:shadow-lg dark:border-white/[0.07] dark:bg-white/[0.015]"
                >
                  <div className="flex items-start gap-3">
                    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-800 text-sm font-black text-white shadow-lg shadow-emerald-900/10">
                      {(u.fullname || u.username || "US")
                        .slice(0, 2)
                        .toUpperCase()}

                      <span className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full border-[3px] border-white bg-emerald-500 dark:border-[#111c2b]" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="truncate text-sm font-black text-slate-900 dark:text-white">
                          {u.fullname || u.username}
                        </p>

                        <span className="rounded-lg bg-emerald-500/10 px-2 py-1 text-[9px] font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                          {u.role}
                        </span>
                      </div>

                      <p className="mt-1 text-[10px] text-slate-400">
                        @{u.username} · {u.outlet?.name || "Pusat"}
                      </p>

                      <div className="mt-4 rounded-xl bg-slate-50 p-3 dark:bg-[#0a1421]">
                        <p className="mb-1 text-[9px] font-bold uppercase tracking-widest text-slate-400">
                          Halaman Aktif
                        </p>

                        <div className="flex items-center gap-2">
                          <MapPin size={13} className="shrink-0 text-emerald-600" />
                          <span className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {u.presence?.currentPath || "Belum terdeteksi"}
                          </span>
                          <ArrowUpRight size={12} className="ml-auto shrink-0 text-slate-400" />
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[10px] text-slate-400">
                          <Clock3 size={12} />
                          {dateText(u.presence?.lastHeartbeat)}
                        </span>

                        <span className="flex items-center gap-1 text-[9px] font-bold text-emerald-600">
                          <Wifi size={12} />
                          CONNECTED
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {!loading && !onlineUsers.length && (
                <div className="col-span-full">
                  <EmptyState
                    icon={Users}
                    title="Belum ada pengguna online"
                    description="Pengguna yang mengakses ERP dan mengirim heartbeat akan muncul di bagian ini."
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* ACTIVITY HISTORY */}
        {tab === "history" && (
          <div className="overflow-x-auto">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-white/[0.06]">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Riwayat Aktivitas
                </h3>
                <p className="mt-1 text-[10px] text-slate-400">
                  Catatan navigasi dan tindakan pengguna.
                </p>
              </div>
              <History size={19} className="text-slate-300" />
            </div>

            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="bg-slate-50 text-[9px] uppercase tracking-widest text-slate-400 dark:bg-white/[0.025]">
                <tr>
                  {[
                    "Waktu",
                    "Pengguna",
                    "Outlet",
                    "Modul / Halaman",
                    "Aktivitas",
                    "Keterangan",
                    "Status",
                  ].map((x) => (
                    <th key={x} className="px-4 py-4 font-black">
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                {(data?.activities || []).map((r: any) => (
                  <tr
                    key={r.id}
                    className="transition hover:bg-slate-50/80 dark:hover:bg-white/[0.02]"
                  >
                    <td className="whitespace-nowrap px-4 py-4 text-[10px] text-slate-500">
                      {dateText(r.createdAt)}
                    </td>

                    <td className="px-4 py-4">
                      <p className="font-bold text-slate-800 dark:text-slate-100">
                        {r.fullname || "-"}
                      </p>
                      <p className="mt-1 text-[9px] text-slate-400">
                        {r.username || "-"} · {r.role || "-"}
                      </p>
                    </td>

                    <td className="px-4 py-4 text-slate-600 dark:text-slate-300">
                      {r.outletName || "Pusat"}
                    </td>

                    <td className="px-4 py-4">
                      <p className="font-bold text-slate-700 dark:text-slate-200">
                        {r.module || "-"}
                      </p>
                      <p className="mt-1 max-w-[170px] truncate text-[9px] text-slate-400">
                        {r.page || r.entityType || "-"}
                      </p>
                    </td>

                    <td className="px-4 py-4">
                      <span className={`inline-flex whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[9px] font-black ${actionStyle(r.action)}`}>
                        {actionLabel(r.action)}
                      </span>
                    </td>

                    <td className="max-w-[250px] px-4 py-4 text-[10px] leading-5 text-slate-500 dark:text-slate-400">
                      {r.description || "-"}
                    </td>

                    <td className="px-4 py-4">
                      <span className={`rounded-full px-2.5 py-1 text-[9px] font-bold ${
                        r.status === "SUCCESS"
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-500/10 text-rose-700"
                      }`}>
                        {r.status || "-"}
                      </span>
                    </td>
                  </tr>
                ))}

                {!loading && !(data?.activities || []).length && (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState
                        icon={History}
                        title="Belum ada riwayat aktivitas"
                        description="Belum ada aktivitas yang sesuai dengan filter yang dipilih."
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* AUDIT TRAIL */}
        {tab === "audit" && (
          <div className="p-4 sm:p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Audit Trail & Data Changes
                  </h3>
                  <Fingerprint size={16} className="text-violet-500" />
                </div>

                <p className="mt-1 text-[10px] text-slate-400">
                  Riwayat perubahan database sebelum dan sesudah tindakan.
                </p>
              </div>

              <div className="rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 dark:border-violet-500/20 dark:bg-violet-500/[0.07]">
                <span className="text-xs font-black text-violet-700 dark:text-violet-300">
                  {audits.length} RECORD DITERIMA
                </span>
              </div>
            </div>

            {!loading && !audits.length ? (
              <EmptyState
                icon={ShieldCheck}
                title="Belum ada data Audit Trail"
                description="Audit Trail otomatis mencatat perubahan data yang dilakukan melalui Prisma. Record baru akan muncul setelah ada transaksi CREATE, UPDATE, DELETE, atau UPSERT melalui API ERP."
              />
            ) : (
              <div className="space-y-3">
                {audits.map((r: any) => (
                  <div
                    key={r.id}
                    className="overflow-hidden rounded-2xl border border-slate-200/80 bg-card transition-all hover:border-violet-300 hover:shadow-md dark:border-white/[0.07] dark:bg-white/[0.015]"
                  >
                    <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-500/10 text-violet-600 dark:text-violet-300">
                          <ShieldCheck size={21} />
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-black text-slate-900 dark:text-white">
                              {r.fullname || "Pengguna"}
                            </p>

                            <span className={`rounded-lg px-2 py-1 text-[9px] font-black ${actionStyle(r.action)}`}>
                              {actionLabel(r.action)}
                            </span>
                          </div>

                          <p className="mt-1 text-[10px] text-slate-400">
                            {r.username || "-"} · {r.role || "-"} · {r.outletName || "Pusat"}
                          </p>

                          <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {r.description || r.entityType || "Perubahan data"}
                          </p>

                          <p className="mt-1 text-[10px] text-slate-400">
                            {r.module || "-"} · {r.page || r.entityType || "-"}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-3 sm:flex-col sm:items-end">
                        <span className="flex items-center gap-1.5 text-[10px] text-slate-400">
                          <Clock3 size={12} />
                          {dateText(r.createdAt)}
                        </span>

                        <button
                          onClick={() =>
                            setSelectedAudit(
                              selectedAudit?.id === r.id ? null : r
                            )
                          }
                          className="inline-flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-[10px] font-black text-violet-700 transition hover:bg-violet-100 dark:border-violet-500/20 dark:bg-violet-500/[0.08] dark:text-violet-300"
                        >
                          <Eye size={13} />
                          {selectedAudit?.id === r.id
                            ? "Tutup Detail"
                            : "Lihat Detail"}
                          <ChevronDown
                            size={12}
                            className={`transition-transform ${
                              selectedAudit?.id === r.id
                                ? "rotate-180"
                                : ""
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {selectedAudit?.id === r.id && (
                      <div className="border-t border-slate-200 bg-slate-50/70 p-4 dark:border-white/[0.07] dark:bg-[#0a1421]/60">
                        <div className="mb-4 grid gap-3 sm:grid-cols-3">
                          <div className="rounded-xl border border-slate-200 bg-card p-3 dark:border-white/10 dark:bg-white/[0.02]">
                            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
                              Record ID
                            </p>
                            <p className="mt-2 break-all font-mono text-[10px] font-bold text-slate-700 dark:text-slate-200">
                              {r.id}
                            </p>
                          </div>

                          <div className="rounded-xl border border-slate-200 bg-card p-3 dark:border-white/10 dark:bg-white/[0.02]">
                            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
                              Entity Type
                            </p>
                            <p className="mt-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                              {r.entityType || "-"}
                            </p>
                          </div>

                          <div className="rounded-xl border border-slate-200 bg-card p-3 dark:border-white/10 dark:bg-white/[0.02]">
                            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
                              Entity ID
                            </p>
                            <p className="mt-2 break-all font-mono text-[10px] font-bold text-slate-700 dark:text-slate-200">
                              {r.entityId || "-"}
                            </p>
                          </div>
                        </div>

                        <div className="grid gap-3 xl:grid-cols-2">
                          <Snapshot
                            title="DATA SEBELUM PERUBAHAN"
                            value={r.beforeData}
                            type="before"
                          />

                          <Snapshot
                            title="DATA SESUDAH PERUBAHAN"
                            value={r.afterData}
                            type="after"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* FOOTER */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 bg-slate-50/50 px-4 py-3 dark:border-white/[0.07] dark:bg-white/[0.015] sm:px-5">
          <span className="flex items-center gap-2 text-[10px] font-medium text-slate-400">
            <CircleDot size={12} className="text-emerald-500" />
            Auto refresh setiap 15 detik
          </span>

          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
            {tab === "audit"
              ? `${data?.auditCount ?? audits.length} catatan audit`
              : tab === "history"
                ? `${data?.activityCount ?? data?.activities.length ?? 0} aktivitas`
                : `${onlineUsers.length} pengguna online`}
          </span>
        </div>
      </section>

      <div className="flex items-start gap-2 rounded-2xl border border-slate-200/80 bg-white/60 p-4 dark:border-white/[0.06] dark:bg-white/[0.015]">
        <Server size={15} className="mt-0.5 shrink-0 text-emerald-600" />
        <p className="text-[10px] leading-6 text-slate-400">
          Monitoring menggunakan heartbeat dan pencatatan aktivitas dari
          server. Audit Trail harus berasal dari database melalui API transaksi.
          Data sebelum dan sesudah perubahan ditampilkan berdasarkan snapshot
          yang benar-benar tersimpan di server.
        </p>
      </div>
    </div>
  );
}
