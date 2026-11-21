"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, AlertCircle, AlertTriangle, ArrowDownLeft, ArrowUpRight,
  Bell, Boxes, CheckCircle2, ChevronDown, ChevronRight, Clock3,
  FileText, Gauge, LayoutDashboard, Package, PackageCheck, PackageX,
  RefreshCw, Send, Settings, ShieldCheck, ShoppingCart, Truck, Users,
  Warehouse, Zap, CircleDollarSign, ClipboardList, TrendingUp,
} from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";

type StockAlert = {
  id: number; code: string; name: string; stock: number; minimumStock: number;
  unit: string; percentage: number; shortage: number;
  status: "OUT_OF_STOCK" | "CRITICAL" | "LOW"; priority: number;
};
type OnlineUser = {
  id: number; name?: string | null; fullname?: string | null; username?: string | null;
  role?: string | null; photo?: string | null; isCurrentUser?: boolean;
  outlet?: { id?: number; name?: string | null } | null;
  lastSeen?: string | null; isOnline?: boolean;
};
type DashboardStats = {
  totalBarang: number; totalSupplier: number; totalCustomer: number;
  totalPurchase: number; totalDelivery: number; nilaiPersediaan: number;
  nilaiPersediaanPusat?: number; nilaiPersediaanOutlet?: number;
  nilaiPersediaanTotal?: number;
  nilaiPersediaanOutletBreakdown?: {
    outletId: number; outletCode: string; outletName: string; value: number;
    stockItemCount: number; stockedItemCount: number; zeroStockItemCount: number; totalStockQty: number;
    stockByUnit: { unit: string; qty: number }[];
  }[];
  stockAlertCount: number; stockOutCount: number; stockCriticalCount: number;
  stockLowCount: number; purchaseTrend: number; deliveryTrend: number; stockTrend: number;
  wasteCount?: number; wasteTotalQty?: number; wasteTotalValue?: number;
};
type DashboardData = {
  stats: DashboardStats; stockAlerts: StockAlert[]; expiredItems: any[];
  activities: any[]; purchasePending: any[]; deliveryPending: any[];
  wasteSummary?: { totalTransactions?: number; totalWasteQty?: number; totalWasteValue?: number; pendingCount?: number; approvedCount?: number; rejectedCount?: number };
  wasteRecent?: any[];
  chart: { label: string; masuk: number; keluar: number; waste?: number; wastePusat?: number }[];
};
type Period = "7" | "30" | "90";

const fmt = (v: number) => Number(v || 0).toLocaleString("id-ID");
function money(v: number) {
  const n = Number(v || 0);
  if (n >= 1e12) return `Rp ${(n / 1e12).toFixed(2).replace(".", ",")} T`;
  if (n >= 1e9) return `Rp ${(n / 1e9).toFixed(2).replace(".", ",")} M`;
  if (n >= 1e6) return `Rp ${(n / 1e6).toFixed(1).replace(".", ",")} jt`;
  if (n >= 1e3) return `Rp ${(n / 1e3).toFixed(1).replace(".", ",")} rb`;
  return `Rp ${fmt(n)}`;
}
function initials(value?: string | null) {
  const parts = (value || "User").trim().split(/\s+/).filter(Boolean);
  return parts.length > 1 ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase() : (parts[0] || "U").slice(0, 2).toUpperCase();
}
function normalizeOnlineUser(user: any, index: number): OnlineUser {
  const name = user?.fullname?.trim() || user?.name?.trim() || user?.username?.trim() || "User";
  const id = Number(user?.id);
  return {
    id: Number.isFinite(id) && id > 0 ? id : -(index + 1),
    name, fullname: user?.fullname || null, username: user?.username || null,
    role: user?.role || null, photo: user?.photo || user?.avatar || user?.avatarUrl || user?.photoUrl || user?.image || null,
    isCurrentUser: Boolean(user?.isCurrentUser || user?.isMe || user?.current),
    outlet: user?.outlet && typeof user.outlet === "object" ? { id: Number(user.outlet.id) || undefined, name: user.outlet.name || null } : null,
    lastSeen: user?.lastSeen || null, isOnline: user?.isOnline !== false,
  };
}
function Panel({ children, className = "", glow = "emerald" }: { children: React.ReactNode; className?: string; glow?: "emerald" | "amber" | "plain" }) {
  const border = glow === "amber" ? "border-amber-300/35 shadow-[0_0_24px_rgba(245,158,11,.09),inset_0_0_22px_rgba(245,158,11,.035)]" : glow === "emerald" ? "border-emerald-300/25 shadow-[0_0_22px_rgba(16,185,129,.075),inset_0_0_20px_rgba(16,185,129,.025)]" : "border-white/10";
  return <section className={`relative min-w-0 overflow-hidden rounded-[18px] border bg-[linear-gradient(145deg,rgba(25,68,53,.97),rgba(8,35,27,.99))] ${border} ${className}`}>{children}</section>;
}
function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="text-[9px] font-semibold uppercase tracking-[.12em] text-slate-300/85">{children}</p>;
}
function TinySpark({ values, color = "#60A5FA" }: { values: number[]; color?: string }) {
  const data = values.map((v, i) => ({ i, v }));
  return <div className="h-9 w-[92px] shrink-0"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data}><defs><linearGradient id={`spark-${color.replace("#", "")}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity=".28"/><stop offset="100%" stopColor={color} stopOpacity="0"/></linearGradient></defs><Area dataKey="v" type="monotone" stroke={color} strokeWidth={2.1} fill={`url(#spark-${color.replace("#", "")})`} dot={false}/></AreaChart></ResponsiveContainer></div>;
}
function ChartTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-xl border border-emerald-200/20 bg-[#08251c]/95 px-3 py-2 shadow-2xl"><p className="mb-1 text-[9px] text-slate-400">{label}</p>{payload.map((p: any) => <p key={p.dataKey} className="text-[10px] font-semibold" style={{ color: p.color }}>{p.name}: {fmt(Number(p.value || 0))}</p>)}</div>;
}
function Status({ children, tone = "cyan" }: { children: React.ReactNode; tone?: "cyan" | "amber" | "rose" | "green" }) {
  const c = { cyan: "border-emerald-300/20 bg-emerald-300/10 text-emerald-200", amber: "border-amber-300/20 bg-amber-300/10 text-amber-200", rose: "border-rose-300/20 bg-rose-300/10 text-rose-200", green: "border-emerald-300/20 bg-emerald-300/10 text-emerald-200" }[tone];
  return <span className={`inline-flex rounded-md border px-2 py-1 text-[8px] font-bold uppercase tracking-wide ${c}`}>{children}</span>;
}

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<Period>("7");
  const [refreshing, setRefreshing] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [onlineLoading, setOnlineLoading] = useState(true);
  const [onlineRefreshing, setOnlineRefreshing] = useState(false);
  const [currentProfile, setCurrentProfile] = useState<OnlineUser | null>(null);

  const loadDashboard = useCallback(async (selectedPeriod: Period = "7", showRefresh = false) => {
    try {
      if (showRefresh) setRefreshing(true);
      const response = await fetch(`/api/dashboard?period=${selectedPeriod}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Dashboard gagal dimuat");
      const json = await response.json();
      if (json.success) setData(json.data);
    } catch (error) { console.error("DASHBOARD ERROR", error); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  const loadOnlineUsers = useCallback(async (showRefresh = false) => {
    try {
      if (showRefresh) setOnlineRefreshing(true);
      const response = await fetch("/api/me/online-users", { cache: "no-store" });
      if (!response.ok) throw new Error("Data user online gagal dimuat");
      const json = await response.json();
      if (json.success) {
        const users = Array.isArray(json.data) ? json.data : Array.isArray(json.users) ? json.users : Array.isArray(json.data?.users) ? json.data.users : [];
        setOnlineUsers(users.map((user: any, index: number) => normalizeOnlineUser(user, index)));
        const ownUser = json.currentUser || json.me || json.user || json.data?.currentUser || json.data?.me || users.find((user: any) => user?.isCurrentUser || user?.isMe || user?.current);
        if (ownUser && typeof ownUser === "object") setCurrentProfile(normalizeOnlineUser(ownUser, -1));
      } else setOnlineUsers([]);
    } catch (error) { console.error("ONLINE USERS ERROR", error); }
    finally { setOnlineLoading(false); setOnlineRefreshing(false); }
  }, []);
  const loadCurrentProfile = useCallback(async () => {
    try {
      for (const endpoint of ["/api/me", "/api/auth/me"]) {
        const response = await fetch(endpoint, { cache: "no-store" });
        if (!response.ok) continue;
        const json = await response.json();
        const candidate = json?.user || json?.profile || json?.data?.user || json?.data?.profile || json?.data || json;
        if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
          setCurrentProfile(normalizeOnlineUser(candidate, -1));
          return;
        }
      }
    } catch (error) {
      // Foto profil bersifat tambahan; dashboard tetap berjalan dengan inisial.
      console.debug("CURRENT PROFILE NOT AVAILABLE", error);
    }
  }, []);
  useEffect(() => {
    void loadDashboard("7"); void loadOnlineUsers(); void loadCurrentProfile();
    const interval = window.setInterval(() => void loadOnlineUsers(), 15_000);
    return () => window.clearInterval(interval);
  }, [loadDashboard, loadOnlineUsers, loadCurrentProfile]);


  const chartData = useMemo(() => (data?.chart || []).map((item) => ({
    label: item.label, masuk: Number(item.masuk || 0), keluar: Number(item.keluar || 0),
    waste: Number(item.wastePusat ?? item.waste ?? 0),
  })), [data]);
  const chartSummary = useMemo(() => chartData.reduce((s, x) => ({
    masuk: s.masuk + x.masuk, keluar: s.keluar + x.keluar, waste: s.waste + x.waste,
  }), { masuk: 0, keluar: 0, waste: 0 }), [chartData]);

  const stats = data?.stats;
  const stockAlertCount = Number(stats?.stockAlertCount ?? data?.stockAlerts?.length ?? 0);
  const stockOutCount = Number(stats?.stockOutCount ?? 0);
  const stockCriticalCount = Number(stats?.stockCriticalCount ?? 0);
  const stockLowCount = Number(stats?.stockLowCount ?? 0);
  const inventoryValuePusat = Number(stats?.nilaiPersediaanPusat ?? 0);
  const inventoryValueOutlet = Number(stats?.nilaiPersediaanOutlet ?? 0);
  const legacyInventoryValue = Number(stats?.nilaiPersediaan ?? 0);
  const inventoryValueTotal = stats?.nilaiPersediaanTotal != null ? Number(stats.nilaiPersediaanTotal) :
    inventoryValuePusat + inventoryValueOutlet > 0 ? inventoryValuePusat + inventoryValueOutlet : legacyInventoryValue;
  const outletStockBreakdown = stats?.nilaiPersediaanOutletBreakdown || [];
  const outletStockRows = outletStockBreakdown.reduce((sum, outlet) => sum + Number(outlet.stockItemCount || 0), 0);
  const outletStockedRows = outletStockBreakdown.reduce((sum, outlet) => sum + Number(outlet.stockedItemCount || 0), 0);
  const wasteTotalQty = Number(data?.wasteSummary?.totalWasteQty ?? stats?.wasteTotalQty ?? 0);
  const wasteTotalValue = Number(data?.wasteSummary?.totalWasteValue ?? stats?.wasteTotalValue ?? 0);
  const wasteTransactionCount = Number(data?.wasteSummary?.totalTransactions ?? stats?.wasteCount ?? 0);
  const stockHealth = Math.max(0, 100 - Math.min(100, stockAlertCount * 8));
  const stockHealthLabel = stockHealth >= 90 ? "Excellent" : stockHealth >= 75 ? "Healthy" : stockHealth >= 50 ? "Attention" : "Critical";
  const today = new Date().toLocaleDateString("id-ID", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  const maxFlow = Math.max(1, ...chartData.flatMap((x) => [x.masuk, x.keluar, x.waste]));
  const alertRows = (data?.stockAlerts || []).slice(0, 5);
  const menus = [
    { title: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { title: "Delivery", href: "/surat-jalan", icon: Truck },
    { title: "Stock", href: "/stock", icon: Boxes },
    { title: "Finance", href: "/purchase-payable", icon: CircleDollarSign },
    { title: "Purchase", href: "/purchase", icon: ShoppingCart },
    { title: "Reports", href: "/laporan/owner", icon: FileText },
  ];

  if (loading) return <main className="mgb-dashboard min-h-screen bg-[#061b16] p-5 text-white"><style jsx global>{`@media (prefers-color-scheme: light) { .mgb-dashboard { background:#edf6f1 !important; color:#17352b !important; } .mgb-dashboard .bg-slate-800\/70 { background:#dcebe2 !important; } }`}</style><div className="mx-auto max-w-[1680px] animate-pulse"><div className="mb-6 h-12 rounded-xl bg-slate-800/70"/><div className="grid gap-4 xl:grid-cols-[1fr_1.4fr_.8fr_.65fr]"><div className="h-[490px] rounded-2xl bg-slate-800/70"/><div className="h-[490px] rounded-2xl bg-slate-800/70"/><div className="h-[490px] rounded-2xl bg-slate-800/70"/><div className="h-[490px] rounded-2xl bg-slate-800/70"/></div></div></main>;

  return (
    <main className="mgb-dashboard min-h-screen overflow-x-hidden bg-[#061b16] text-slate-100 selection:bg-emerald-300/20">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_48%_30%,rgba(16,185,129,.14),transparent_42%),radial-gradient(ellipse_at_7%_45%,rgba(45,212,191,.07),transparent_28%)]"/>
      <div className="relative mx-auto max-w-[1840px] px-3 pb-8 pt-3 sm:px-5 lg:px-7">
        {/* Thin navigation bar inspired by the supplied reference */}
        <header className="mb-5 flex min-h-[48px] items-center justify-between gap-4 border-b border-emerald-100/10 px-1 pb-3">
          <Link href="/dashboard" className="flex shrink-0 items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200/30 bg-emerald-300/10 text-[10px] font-black tracking-tight text-emerald-100 shadow-[0_0_18px_rgba(52,211,153,.15)]">MGB</span>
            <span className="hidden text-[10px] font-bold uppercase tracking-[.17em] text-slate-300 sm:block">PT.Mitra Garam Bogatama</span>
          </Link>
          <nav aria-label="Navigasi utama" className="flex min-w-0 flex-1 items-center justify-center gap-2 overflow-x-auto px-1 py-1.5 scrollbar-thin">
            {menus.map((m, i) => {
              const Icon = m.icon;
              const isActive = i === 0;
              return (
                <Link
                  key={m.title}
                  href={m.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`group inline-flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[10px] font-semibold tracking-wide transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#061b16] ${
                    isActive
                      ? "border-emerald-300/45 bg-gradient-to-br from-emerald-300/25 to-teal-400/10 text-emerald-50 shadow-[0_5px_18px_rgba(16,185,129,.16),inset_0_1px_0_rgba(255,255,255,.10)]"
                      : "border-white/10 bg-white/[.035] text-slate-300 shadow-sm hover:-translate-y-0.5 hover:border-emerald-300/35 hover:bg-emerald-300/10 hover:text-emerald-100 hover:shadow-[0_5px_16px_rgba(16,185,129,.10)]"
                  }`}
                >
                  <span className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                    isActive
                      ? "bg-emerald-300/20 text-emerald-100"
                      : "bg-white/[.06] text-slate-400 group-hover:bg-emerald-300/15 group-hover:text-emerald-200"
                  }`}>
                    <Icon className="h-4 w-4" strokeWidth={2.1} />
                  </span>
                  <span>{m.title}</span>
                  {isActive && <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,.9)]" />}
                </Link>
              );
            })}
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-rose-300/20 bg-rose-300/10 px-2 py-1 text-[8px] text-rose-200 sm:flex"><Bell className="h-3 w-3"/> Alerts <b>{stockAlertCount}</b></span>
            <button onClick={() => void loadOnlineUsers(true)} disabled={onlineRefreshing} title="Refresh user online" className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white"><Users className={`h-4 w-4 ${onlineRefreshing ? "animate-spin" : ""}`}/></button>
            <button onClick={() => void loadDashboard(period, true)} disabled={refreshing} title="Refresh dashboard" className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white"><RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}/></button>
            <span title={currentProfile?.name || currentProfile?.fullname || "Profil saya"} className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/25 bg-gradient-to-br from-violet-300 via-blue-300 to-slate-400 text-[9px] font-bold text-slate-950 shadow-[0_2px_12px_rgba(96,165,250,.22)]">
              {currentProfile?.photo
                ? <img src={currentProfile.photo} alt={`Foto profil ${currentProfile.name || "pengguna"}`} className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                : initials(currentProfile?.name || currentProfile?.fullname || currentProfile?.username || "MGB")}
            </span>
          </div>
        </header>

        {/* Reference composition: metric stack / hero analytics / supply / utility rail */}
        <section className="grid items-stretch gap-3 xl:grid-cols-[minmax(205px,.94fr)_minmax(380px,1.55fr)_minmax(205px,.82fr)_minmax(180px,.68fr)]">
          {/* Left metric stack */}
          <div className="grid content-start gap-3 sm:grid-cols-2 xl:grid-cols-1">
            <Panel glow="amber" className="min-h-[118px] p-4">
              <div className="flex items-center justify-between"><Eyebrow>Inventory value</Eyebrow><CircleDollarSign className="h-4 w-4 text-amber-200"/></div>
              <div className="mt-3 flex items-end justify-between gap-2"><div><p className="text-[clamp(22px,2vw,31px)] font-semibold leading-none tracking-tight text-white">{money(inventoryValueTotal)}</p><p className="mt-2 text-[9px] text-amber-200/80">Pusat + seluruh outlet</p></div><TinySpark values={chartData.map(x=>x.masuk)} color="#60A5FA"/></div>
            </Panel>
            <Panel className="min-h-[118px] p-4">
              <div className="flex items-center justify-between"><Eyebrow>Master barang</Eyebrow><Package className="h-4 w-4 text-emerald-200"/></div>
              <div className="mt-3 flex items-end justify-between gap-2"><div><p className="text-[32px] font-semibold leading-none tracking-tight text-white">{fmt(stats?.totalBarang || 0)}</p><p className="mt-2 text-[9px] text-emerald-100/65">Item terdaftar</p></div><TinySpark values={chartData.map(x=>x.keluar)} color="#1b7650"/></div>
            </Panel>
            <Panel className="min-h-[118px] p-4">
              <div className="flex items-center justify-between"><Eyebrow>Purchase orders</Eyebrow><ShoppingCart className="h-4 w-4 text-emerald-200"/></div>
              <div className="mt-3 flex items-end justify-between gap-2"><div><p className="text-[32px] font-semibold leading-none tracking-tight text-white">{fmt(stats?.totalPurchase || 0)}</p><p className="mt-2 text-[9px] text-emerald-100/65">Dokumen pembelian</p></div><TinySpark values={chartData.map(x=>x.masuk)} color="#F59E0B"/></div>
            </Panel>
            <Panel glow="amber" className="min-h-[118px] p-4">
              <div className="flex items-center justify-between"><Eyebrow>Operational efficiency</Eyebrow><Gauge className="h-4 w-4 text-amber-200"/></div>
              <div className="mt-3 flex items-end justify-between gap-2"><div><p className="text-[32px] font-semibold leading-none tracking-tight text-white">{stockHealth}%</p><p className="mt-2 text-[9px] text-amber-100/75">{stockHealthLabel} · {stockAlertCount} alert stok</p></div><TinySpark values={chartData.map(x=>x.waste)} color="#FB7185"/></div>
            </Panel>
          </div>

          {/* Central production / inventory analytics */}
          <Panel className="flex min-h-[490px] flex-col p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3"><div><Eyebrow>Production analytics</Eyebrow><h1 className="mt-1 text-[16px] font-semibold tracking-tight text-white">Inventory movement</h1><p className="mt-1 text-[9px] text-slate-400">Barang masuk, keluar, dan waste tercatat</p></div><div className="flex items-center gap-2"><div className="hidden rounded-lg border border-white/10 bg-white/[.04] p-1 sm:flex">{(["7","30","90"] as Period[]).map(v=><button key={v} onClick={()=>{setPeriod(v);void loadDashboard(v)}} className={`rounded-md px-2 py-1 text-[8px] ${period===v?"bg-emerald-300/15 text-emerald-100":"text-slate-500 hover:text-white"}`}>{v}D</button>)}</div><button onClick={()=>void loadDashboard(period,true)} className="rounded-md p-1 text-slate-500 hover:text-white"><ChevronDown className="h-4 w-4"/></button></div></div>
            <div className="mt-5 flex flex-wrap items-center gap-2"><span className="rounded-full border border-blue-300/25 bg-blue-400/10 px-3 py-1.5 text-[8px] text-blue-200">Inventory</span><span className="rounded-full border border-white/10 px-3 py-1.5 text-[8px] text-slate-500">Period {period} days</span><span className="ml-auto text-[8px] text-slate-500">{today}</span></div>
            <div className="mt-2 min-h-[280px] flex-1">
              {chartData.length ? <ResponsiveContainer width="100%" height="100%" minHeight={280}><AreaChart data={chartData} margin={{top:18,right:8,left:-18,bottom:0}}>
                <defs><linearGradient id="movementIn" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#60A5FA" stopOpacity=".32"/><stop offset="95%" stopColor="#60A5FA" stopOpacity="0"/></linearGradient><linearGradient id="movementOut" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#1b7650" stopOpacity=".2"/><stop offset="100%" stopColor="#1b7650" stopOpacity="0"/></linearGradient></defs>
                <CartesianGrid stroke="rgba(148,163,184,.18)" vertical={false} strokeDasharray="3 7"/>
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{fill:"#8DA4B5",fontSize:9}} dy={9}/>
                <YAxis axisLine={false} tickLine={false} tick={{fill:"#94A3B8",fontSize:9}}/>
                <Tooltip content={<ChartTip/>}/>
                <Area type="monotone" dataKey="masuk" name="Barang masuk" stroke="#60A5FA" strokeWidth={2.7} fill="url(#movementIn)" activeDot={{r:5,fill:"#FFB36E",stroke:"#FFF0D6",strokeWidth:2}}/>
                <Area type="monotone" dataKey="keluar" name="Barang keluar" stroke="#1b7650" strokeWidth={2.1} fill="url(#movementOut)" activeDot={{r:4,fill:"#1b7650",stroke:"#FFF0D6",strokeWidth:1.5}}/>
              </AreaChart></ResponsiveContainer> : <div className="flex h-full min-h-[280px] items-center justify-center text-center text-[10px] text-slate-500">Belum ada transaksi inventory pada periode ini.</div>}
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
              <div><p className="text-[8px] text-slate-500">Barang masuk</p><p className="mt-1 text-[15px] font-semibold text-blue-300">{fmt(chartSummary.masuk)}</p></div>
              <div><p className="text-[8px] text-slate-500">Barang keluar</p><p className="mt-1 text-[15px] font-semibold text-violet-300">{fmt(chartSummary.keluar)}</p></div>
              <div><p className="text-[8px] text-slate-500">Waste pusat</p><p className="mt-1 text-[15px] font-semibold text-rose-200">{fmt(chartSummary.waste)}</p></div>
            </div>
          </Panel>

          {/* Supply chain status column */}
          <Panel className="flex min-h-[490px] flex-col p-4">
            <div className="flex items-center justify-between"><Eyebrow>Supply chain status</Eyebrow><Status>Live</Status></div>
            <div className="mt-3 flex items-center justify-between"><div><p className="text-[11px] font-semibold text-white">Movement overview</p><p className="text-[8px] text-slate-500">Inbound vs outbound</p></div><span className="rounded-md border border-white/10 px-2 py-1 text-[8px] text-slate-400">{period}D <ChevronDown className="ml-1 inline h-3 w-3"/></span></div>
            <div className="mt-3 h-[205px]">
              {chartData.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={chartData.slice(-6)} barGap={4} margin={{top:8,right:0,left:-25,bottom:0}}><CartesianGrid stroke="rgba(148,163,184,.16)" vertical={false} strokeDasharray="3 6"/><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{fill:"#94A3B8",fontSize:8}}/><YAxis axisLine={false} tickLine={false} tick={{fill:"#94A3B8",fontSize:8}}/><Tooltip content={<ChartTip/>}/><Bar dataKey="masuk" name="Masuk" fill="#60A5FA" radius={[3,3,0,0]} maxBarSize={12}/><Bar dataKey="keluar" name="Keluar" fill="#1b7650" radius={[3,3,0,0]} maxBarSize={12}/></BarChart></ResponsiveContainer> : <div className="flex h-full items-center justify-center text-[9px] text-slate-600">Belum ada data.</div>}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/10 pt-3">
              <div><p className="text-[8px] text-slate-500">Inbound total</p><p className="mt-1 text-[17px] font-semibold text-blue-300">{fmt(chartSummary.masuk)}</p><div className="mt-2 h-1 rounded-full bg-white/10"><div className="h-full rounded-full bg-blue-400" style={{width:`${Math.min(100,chartSummary.masuk/maxFlow*100)}%`}}/></div></div>
              <div><p className="text-[8px] text-slate-500">Outbound total</p><p className="mt-1 text-[17px] font-semibold text-violet-300">{fmt(chartSummary.keluar)}</p><div className="mt-2 h-1 rounded-full bg-white/10"><div className="h-full rounded-full bg-violet-400" style={{width:`${Math.min(100,chartSummary.keluar/maxFlow*100)}%`}}/></div></div>
            </div>
            <div className="mt-auto border-t border-white/10 pt-3"><p className="text-[8px] uppercase tracking-wider text-slate-500">Inventory value</p><div className="mt-1 flex items-baseline justify-between"><span className="text-[19px] font-semibold text-white">{money(inventoryValueTotal)}</span><span className="text-[8px] text-slate-500">Total</span></div><div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-white/10"><span className="bg-amber-400" style={{width:`${inventoryValueTotal>0?inventoryValuePusat/inventoryValueTotal*100:50}%`}}/><span className="bg-violet-400" style={{width:`${inventoryValueTotal>0?inventoryValueOutlet/inventoryValueTotal*100:50}%`}}/></div><div className="mt-2 flex justify-between text-[8px] text-slate-500"><span>Pusat {money(inventoryValuePusat)}</span><span>Outlet {money(inventoryValueOutlet)}</span></div></div>
          </Panel>

          {/* Right utility rail: alerts, KPI, task queue */}
          <div className="grid content-start gap-3">
            <Panel glow="amber" className="p-4">
              <div className="flex items-center justify-between"><Eyebrow>System alerts</Eyebrow><AlertTriangle className="h-4 w-4 text-amber-300"/></div>
              <div className="mt-3 grid grid-cols-2 gap-2"><div><p className="text-[29px] font-semibold leading-none text-teal-200">{fmt(stockOutCount+stockCriticalCount)}</p><p className="mt-1 text-[8px] text-teal-200/80">Critical</p></div><div className="border-l border-white/10 pl-3"><p className="text-[29px] font-semibold leading-none text-amber-300">{fmt(stockLowCount)}</p><p className="mt-1 text-[8px] text-amber-100/75">Warnings</p></div></div>
              <p className="mt-3 border-t border-white/10 pt-2 text-[8px] text-slate-500">{stockAlertCount} total alert stok aktif</p>
            </Panel>
            <Panel className="p-4">
              <Eyebrow>Key performance indicators</Eyebrow>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div><p className="text-[8px] text-slate-400">Stock health</p><p className="mt-1 text-[27px] font-semibold leading-none text-white">{stockHealth}%</p><p className="mt-1 text-[8px] text-emerald-200">{stockHealthLabel}</p></div>
                <div className="border-l border-white/10 pl-3"><p className="text-[8px] text-slate-400">Active users</p><p className="mt-1 text-[27px] font-semibold leading-none text-white">{onlineUsers.length}</p><p className="mt-1 text-[8px] text-emerald-200">Online now</p></div>
              </div>
            </Panel>
            <Panel className="p-4">
              <div className="flex items-center justify-between"><Eyebrow>Task queue</Eyebrow><ClipboardList className="h-4 w-4 text-emerald-200"/></div>
              <div className="mt-3 space-y-3">
                <div className="flex items-start gap-2"><span className="mt-0.5 h-2.5 w-2.5 rounded-[3px] border border-amber-300/70"/><div className="min-w-0 flex-1"><p className="text-[9px] font-medium text-slate-200">Purchase pending</p><p className="mt-0.5 text-[8px] text-slate-500">{data?.purchasePending?.length || 0} dokumen menunggu proses</p></div><span className="text-[10px] font-bold text-amber-200">{data?.purchasePending?.length || 0}</span></div>
                <div className="flex items-start gap-2"><span className="mt-0.5 h-2.5 w-2.5 rounded-[3px] border border-emerald-300/70"/><div className="min-w-0 flex-1"><p className="text-[9px] font-medium text-slate-200">Delivery pending</p><p className="mt-0.5 text-[8px] text-slate-500">{data?.deliveryPending?.length || 0} pengiriman berjalan</p></div><span className="text-[10px] font-bold text-emerald-200">{data?.deliveryPending?.length || 0}</span></div>
                <div className="flex items-start gap-2"><span className="mt-0.5 h-2.5 w-2.5 rounded-[3px] border border-rose-300/70"/><div className="min-w-0 flex-1"><p className="text-[9px] font-medium text-slate-200">Expired monitoring</p><p className="mt-0.5 text-[8px] text-slate-500">{data?.expiredItems?.length || 0} item perlu diperiksa</p></div><span className="text-[10px] font-bold text-rose-200">{data?.expiredItems?.length || 0}</span></div>
              </div>
            </Panel>
            <Panel className="p-4">
              <div className="flex items-center justify-between"><Eyebrow>Online team</Eyebrow><span className="flex items-center gap-1 text-[8px] text-emerald-200"><i className="h-1.5 w-1.5 rounded-full bg-emerald-300"/> Live</span></div>
              <div className="mt-3 flex items-center -space-x-2">{onlineUsers.slice(0,5).map((u)=> <span key={u.id} title={u.name || u.fullname || "User"} className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full border-2 border-[#102b22] bg-slate-600 text-[8px] font-bold text-white">{u.photo?<img src={u.photo} alt="" className="h-full w-full object-cover"/>:initials(u.name || u.fullname)}</span>)}{onlineUsers.length>5&&<span className="ml-3 text-[8px] text-slate-400">+{onlineUsers.length-5}</span>}{onlineLoading&&<span className="text-[8px] text-slate-500">Loading...</span>}</div>
              <p className="mt-2 text-[8px] text-slate-500">{onlineUsers.length} pengguna aktif di sistem</p>
            </Panel>
          </div>
        </section>

        {/* Outlet stock overview — data sourced directly from /api/dashboard */}
        <section className="mt-4">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div><Eyebrow>Network inventory</Eyebrow><h2 className="mt-1 text-[15px] font-semibold text-white">Stock masing-masing outlet</h2><p className="mt-1 text-[9px] text-slate-500">Qty stok dikelompokkan berdasarkan satuan barang, plus nilai persediaan dari API dashboard</p></div>
            <Status tone="green">{outletStockBreakdown.length} outlet terdata</Status>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {outletStockBreakdown.length ? outletStockBreakdown.map((outlet) => {
              const stocked = Number(outlet.stockedItemCount || 0);
              const totalRows = Number(outlet.stockItemCount || 0);
              const zeroRows = Number(outlet.zeroStockItemCount || 0);
              const fill = totalRows > 0 ? Math.min(100, stocked / totalRows * 100) : 0;
              return <Panel key={outlet.outletId} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><p className="text-[8px] font-bold uppercase tracking-[.14em] text-emerald-200">{outlet.outletCode}</p><h3 className="mt-1 truncate text-[12px] font-semibold text-white">{outlet.outletName}</h3></div>
                  <span className="rounded-lg border border-emerald-200/20 bg-emerald-300/10 p-2 text-emerald-200"><Warehouse className="h-4 w-4"/></span>
                </div>
                <p className="mt-4 text-[19px] font-semibold tracking-tight text-white">{money(Number(outlet.value || 0))}</p>
                <p className="mt-0.5 text-[8px] text-slate-500">Estimasi nilai persediaan outlet</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(outlet.stockByUnit || []).length ? outlet.stockByUnit.map((unitRow) => <span key={unitRow.unit} className="rounded-md border border-emerald-200/15 bg-emerald-300/[.06] px-2 py-1 text-[8px] text-emerald-100">{fmt(Number(unitRow.qty || 0))} {unitRow.unit}</span>) : <span className="text-[8px] text-slate-500">Rincian qty belum tersedia</span>}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-white/[.07] bg-white/[.03] p-2"><p className="text-[7px] text-slate-500">Record stok</p><p className="mt-1 text-[14px] font-semibold text-white">{fmt(totalRows)}</p></div>
                  <div className="rounded-lg border border-emerald-200/10 bg-emerald-300/[.05] p-2"><p className="text-[7px] text-slate-500">Ada stok</p><p className="mt-1 text-[14px] font-semibold text-emerald-200">{fmt(stocked)}</p></div>
                  <div className="rounded-lg border border-amber-200/10 bg-amber-300/[.04] p-2"><p className="text-[7px] text-slate-500">Stok 0</p><p className="mt-1 text-[14px] font-semibold text-amber-200">{fmt(zeroRows)}</p></div>
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-400" style={{width:`${fill}%`}}/></div>
                <div className="mt-1.5 flex justify-between text-[7px] text-slate-500"><span>Record dengan stok tersedia</span><span>{Math.round(fill)}%</span></div>
              </Panel>;
            }) : <Panel className="col-span-full p-6 text-center"><Warehouse className="mx-auto h-6 w-6 text-emerald-200"/><p className="mt-2 text-[10px] font-semibold text-white">Belum ada data stok outlet</p><p className="mt-1 text-[8px] text-slate-500">API belum mengembalikan baris OutletStock untuk ditampilkan.</p></Panel>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-4 rounded-xl border border-emerald-200/10 bg-emerald-300/[.035] px-4 py-3 text-[8px] text-slate-400">
            <span><b className="text-white">{fmt(outletStockRows)}</b> total record stok</span>
            <span><b className="text-emerald-200">{fmt(outletStockedRows)}</b> record dengan stok di atas 0</span>
            <span><b className="text-white">{money(inventoryValueOutlet)}</b> total nilai persediaan outlet</span>
          </div>
        </section>

        {/* Supporting operational details below the reference-style command dashboard */}
        <section className="mt-4 grid gap-3 lg:grid-cols-[1.1fr_.9fr]">
          <Panel className="p-4">
            <div className="flex items-center justify-between"><div><Eyebrow>Attention center</Eyebrow><h2 className="mt-1 text-[13px] font-semibold text-white">Stock alert detail</h2></div><Status tone={stockAlertCount ? "rose" : "green"}>{stockAlertCount} alerts</Status></div>
            <div className="mt-3 divide-y divide-white/[.07]">{alertRows.length ? alertRows.map((item) => <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_70px_70px_68px] items-center gap-2 py-2.5"><div className="min-w-0"><p className="truncate text-[9px] font-semibold text-slate-200">{item.name}</p><p className="mt-0.5 text-[8px] text-slate-500">{item.code}</p></div><div className="text-right"><p className="text-[9px] text-white">{fmt(item.stock)}</p><p className="text-[7px] text-slate-500">{item.unit}</p></div><div className="text-right"><p className="text-[9px] text-slate-300">{fmt(item.minimumStock)}</p><p className="text-[7px] text-slate-500">Minimum</p></div><div className="text-right"><Status tone={item.status==="OUT_OF_STOCK"?"rose":item.status==="CRITICAL"?"amber":"cyan"}>{item.status==="OUT_OF_STOCK"?"Habis":item.status==="CRITICAL"?"Kritis":"Rendah"}</Status></div></div>) : <p className="py-5 text-center text-[9px] text-slate-500">Tidak ada barang di bawah minimum stok.</p>}</div>
          </Panel>
          <Panel className="p-4">
            <div className="flex items-center justify-between"><div><Eyebrow>Operational feed</Eyebrow><h2 className="mt-1 text-[13px] font-semibold text-white">Aktivitas terbaru</h2></div><Activity className="h-4 w-4 text-emerald-200"/></div>
            <div className="mt-3 divide-y divide-white/[.07]">{data?.activities?.length ? data.activities.slice(0,5).map((item:any)=><div key={item.id} className="flex items-center gap-3 py-2.5"><span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${item.type==="delivery"?"bg-teal-300/10 text-teal-200":"bg-emerald-300/10 text-emerald-200"}`}>{item.type==="delivery"?<Send className="h-3.5 w-3.5"/>:<ShoppingCart className="h-3.5 w-3.5"/>}</span><div className="min-w-0 flex-1"><p className="truncate text-[9px] font-semibold text-slate-200">{item.title}</p><p className="mt-0.5 truncate text-[8px] text-slate-500">{item.description}</p></div><ChevronRight className="h-3 w-3 text-slate-600"/></div>) : <p className="py-5 text-center text-[9px] text-slate-500">Belum ada aktivitas.</p>}</div>
          </Panel>
        </section>

        <section className="mt-4 grid gap-3 lg:grid-cols-3">
          <Panel className="p-4"><div className="flex items-center justify-between"><Eyebrow>Procurement queue</Eyebrow><ShoppingCart className="h-4 w-4 text-amber-200"/></div><h2 className="mt-1 text-[13px] font-semibold text-white">Purchase pending</h2><div className="mt-2 divide-y divide-white/[.07]">{data?.purchasePending?.length?data.purchasePending.slice(0,4).map((x:any)=><div key={x.id} className="flex items-center justify-between gap-2 py-2"><div className="min-w-0"><p className="truncate text-[9px] text-slate-200">{x.number??"-"}</p><p className="truncate text-[8px] text-slate-500">{x.supplier?.name??"-"}</p></div><Status tone="amber">{x.status??"PENDING"}</Status></div>):<p className="py-3 text-[9px] text-slate-500">Tidak ada PO pending.</p>}</div></Panel>
          <Panel className="p-4"><div className="flex items-center justify-between"><Eyebrow>Logistics queue</Eyebrow><Truck className="h-4 w-4 text-emerald-200"/></div><h2 className="mt-1 text-[13px] font-semibold text-white">Delivery pending</h2><div className="mt-2 divide-y divide-white/[.07]">{data?.deliveryPending?.length?data.deliveryPending.slice(0,4).map((x:any)=><div key={x.id} className="flex items-center justify-between gap-2 py-2"><div className="min-w-0"><p className="truncate text-[9px] text-slate-200">{x.number??"-"}</p><p className="truncate text-[8px] text-slate-500">{x.customer?.name??"-"}</p></div><Status tone="cyan">{x.status??"PENDING"}</Status></div>):<p className="py-3 text-[9px] text-slate-500">Tidak ada delivery pending.</p>}</div></Panel>
          <Panel className="p-4"><div className="flex items-center justify-between"><Eyebrow>Quality control</Eyebrow><PackageX className="h-4 w-4 text-rose-200"/></div><h2 className="mt-1 text-[13px] font-semibold text-white">Expired monitoring</h2><div className="mt-2 divide-y divide-white/[.07]">{data?.expiredItems?.length?data.expiredItems.slice(0,4).map((x:any)=><div key={x.id} className="py-2"><div className="flex items-center justify-between gap-2"><p className="truncate text-[9px] text-slate-200">{x.name}</p><Status tone={x.status==="EXPIRED"?"rose":"amber"}>{x.status==="EXPIRED"?"Expired":"Warning"}</Status></div><p className="mt-1 text-[8px] text-slate-500">Batch {x.batch??"-"} · Qty {x.qty??0} · {x.expired?new Date(x.expired).toLocaleDateString("id-ID"):"-"}</p></div>):<p className="py-3 text-[9px] text-slate-500">Tidak ada barang expired.</p>}</div></Panel>
        </section>

        <Panel className="mt-4 grid gap-0 md:grid-cols-[1fr_1fr_1fr]">
          <div className="p-4"><Eyebrow>Waste monitoring · Quantity</Eyebrow><p className="mt-2 text-[22px] font-semibold text-white">{fmt(wasteTotalQty)}</p><p className="mt-1 text-[8px] text-slate-500">Total qty waste tercatat</p></div>
          <div className="border-t border-white/10 p-4 md:border-l md:border-t-0"><Eyebrow>Waste value</Eyebrow><p className="mt-2 text-[22px] font-semibold text-teal-200">{money(wasteTotalValue)}</p><p className="mt-1 text-[8px] text-slate-500">{wasteTransactionCount} transaksi waste</p></div>
          <div className="border-t border-white/10 p-4 md:border-l md:border-t-0"><Eyebrow>Waste status</Eyebrow><div className="mt-3 flex flex-wrap gap-2"><Status tone="amber">Pending {fmt(data?.wasteSummary?.pendingCount || 0)}</Status><Status tone="green">Approved {fmt(data?.wasteSummary?.approvedCount || 0)}</Status><Status tone="rose">Rejected {fmt(data?.wasteSummary?.rejectedCount || 0)}</Status></div></div>
        </Panel>

        <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 py-4 text-[8px] text-slate-600"><span className="font-semibold uppercase tracking-[.16em]">PT. Mitra Garam Bogatama · MGB ERP</span><span className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300"/> System operational · {today}</span></footer>
      </div>
      <style jsx global>{`
        /* Tema mengikuti preferensi sistem operasi/browser secara otomatis. */
        .mgb-dashboard { color-scheme: dark; }
        @media (prefers-color-scheme: light) {
          .mgb-dashboard { background: #edf6f1 !important; color: #17352b !important; color-scheme: light; }
          .mgb-dashboard > div:first-child {
            background: radial-gradient(ellipse at 48% 25%, rgba(16,185,129,.13), transparent 43%), radial-gradient(ellipse at 8% 45%, rgba(45,212,191,.11), transparent 30%) !important;
          }
          .mgb-dashboard section {
            background: linear-gradient(145deg, #ffffff 0%, #f3faf6 100%) !important;
            border-color: rgba(5,150,105,.20) !important;
            box-shadow: 0 8px 26px rgba(15,75,53,.07), inset 0 1px 0 rgba(255,255,255,.95) !important;
          }
          .mgb-dashboard [class*="text-white"],
          .mgb-dashboard [class*="text-slate-100"],
          .mgb-dashboard [class*="text-slate-200"],
          .mgb-dashboard [class*="text-slate-300"] { color: #17352b !important; }
          .mgb-dashboard [class*="text-slate-400"] { color: #526f62 !important; }
          .mgb-dashboard [class*="text-slate-500"],
          .mgb-dashboard [class*="text-slate-600"] { color: #617b6f !important; }
          .mgb-dashboard [class*="text-emerald-100"],
          .mgb-dashboard [class*="text-emerald-200"] { color: #08734f !important; }
          .mgb-dashboard [class*="text-teal-100"],
          .mgb-dashboard [class*="text-teal-200"] { color: #087c78 !important; }
          .mgb-dashboard [class*="text-amber-100"],
          .mgb-dashboard [class*="text-amber-200"],
          .mgb-dashboard [class*="text-amber-300"] { color: #985b08 !important; }
          .mgb-dashboard [class*="text-rose-100"],
          .mgb-dashboard [class*="text-rose-200"] { color: #b4233d !important; }
          .mgb-dashboard [class*="border-white"] { border-color: rgba(31,91,68,.15) !important; }
          .mgb-dashboard [class*="bg-white/"] { background-color: rgba(16,100,69,.055) !important; }
          .mgb-dashboard header, .mgb-dashboard footer { border-color: rgba(31,91,68,.16) !important; }
          .mgb-dashboard footer { color: #617b6f !important; }
          .mgb-dashboard button:hover { background-color: rgba(16,185,129,.10); }
        }
      `}</style>
    </main>
  );
}
