"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Activity, AlertCircle, ArrowDownToLine, ArrowRight, CheckCircle2, Clock3, Cloud, Database, ExternalLink, FileSpreadsheet, Loader2, Play, Search, ShieldCheck, Table2, Wifi, WifiOff } from "lucide-react";

type Dataset = { table: string; sheet: string; label: string };
type Config = { configured: boolean; spreadsheetId: string; serviceAccountEmail: string; missing: string[]; intervalMinutes: number };
type Notice = { type: "success" | "error"; text: string } | null;

export default function GoogleSheetsIntegrationPage() {
  const [config, setConfig] = useState<Config | null>(null);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [lastResult, setLastResult] = useState<any>(null);
  const [filter, setFilter] = useState("");

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/integrations/google-sheets/status", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "Gagal membaca status integrasi.");
      setConfig(data.config); setDatasets(data.datasets || []);
    } catch (error) { setNotice({ type: "error", text: error instanceof Error ? error.message : "Gagal membaca status integrasi." }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void loadStatus(); }, [loadStatus]);

  const testConnection = async () => {
    setTesting(true); setNotice(null);
    try {
      const response = await fetch("/api/integrations/google-sheets/test", { method: "POST" });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "Koneksi gagal.");
      setNotice({ type: "success", text: `Terhubung ke spreadsheet “${data.spreadsheetTitle}”.` });
    } catch (error) { setNotice({ type: "error", text: error instanceof Error ? error.message : "Uji koneksi gagal." }); }
    finally { setTesting(false); }
  };
  const runSync = async () => {
    if (!window.confirm("Jalankan sinkronisasi seluruh data ERP ke Google Sheets sekarang? Tab integrasi akan diperbarui dari database MGB.")) return;
    setSyncing(true); setNotice(null);
    try {
      const response = await fetch("/api/integrations/google-sheets/sync", { method: "POST" });
      const data = await response.json(); setLastResult(data);
      if (data.busy) throw new Error(data.message || "Sinkronisasi sedang berjalan.");
      if (!response.ok && response.status !== 207) throw new Error(data.message || "Sinkronisasi gagal.");
      setNotice(data.success ? { type: "success", text: `Selesai: ${data.syncedTables} tab, ${Number(data.totalRows || 0).toLocaleString("id-ID")} baris data.` } : { type: "error", text: `Sinkronisasi sebagian: ${data.syncedTables} tab berhasil, ${data.failedTables} tab gagal. Periksa detail di bawah.` });
    } catch (error) { setNotice({ type: "error", text: error instanceof Error ? error.message : "Sinkronisasi gagal." }); }
    finally { setSyncing(false); }
  };
  const filtered = useMemo(() => { const q = filter.trim().toLowerCase(); return q ? datasets.filter((item) => `${item.label} ${item.sheet} ${item.table}`.toLowerCase().includes(q)) : datasets; }, [datasets, filter]);
  const sheetUrl = config?.spreadsheetId ? `https://docs.google.com/spreadsheets/d/${config.spreadsheetId}/edit` : "";

  return (
    <main className="min-h-screen bg-[#f3f7f4] px-3 py-5 text-slate-900 dark:bg-[var(--erp-tone-0e0b11)] dark:text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <section className="relative overflow-hidden rounded-[28px] border border-emerald-950/10 bg-gradient-to-br from-[var(--erp-tone-2a1f33)] via-[var(--erp-tone-34273f)] to-[var(--erp-tone-1f1725)] p-6 text-white shadow-[0_24px_70px_-38px_rgba(10,50,35,.75)] sm:p-8">
          <div className="pointer-events-none absolute -right-12 -top-24 h-72 w-72 rounded-full bg-emerald-300/10 blur-3xl" />
          <div className="relative flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
            <div className="max-w-2xl"><div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.2em] text-emerald-100"><Activity size={13} /> MGB Integration Center</div><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Google Sheets Sync</h1><p className="mt-3 max-w-xl text-sm leading-6 text-emerald-50/75">Satu pusat laporan untuk seluruh operasional MGB. Database ERP tetap menjadi sumber data utama; Google Sheets menerima salinan snapshot secara otomatis.</p></div>
            <div className="flex flex-wrap gap-2"><button onClick={testConnection} disabled={!config?.configured || testing || syncing} className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/20 bg-white/[0.08] px-4 text-xs font-semibold text-white transition hover:bg-white/[0.15] disabled:opacity-45">{testing ? <Loader2 size={15} className="animate-spin" /> : <Wifi size={15} />} Uji koneksi</button><button onClick={runSync} disabled={!config?.configured || testing || syncing} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--erp-panel-tone-e4e1e7)] px-4 text-xs font-bold text-[#281D30] shadow-lg transition hover:bg-white disabled:opacity-45">{syncing ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} fill="currentColor" />} {syncing ? "Menyinkronkan..." : "Sinkronkan sekarang"}</button></div>
          </div>
          <div className="relative mt-8 grid gap-3 sm:grid-cols-3"><Metric icon={<Table2 size={13} />} label="Dataset terdaftar" value={loading ? "—" : String(datasets.length)} foot="Tab operasional ERP" /><Metric icon={config?.configured ? <Wifi size={13} /> : <WifiOff size={13} />} label="Konfigurasi" value={loading ? "Memeriksa..." : config?.configured ? "Siap dihubungkan" : "Belum diatur"} foot="Kredensial tersimpan di server" /><Metric icon={<Clock3 size={13} />} label="Interval worker" value={`${config?.intervalMinutes ?? 5} menit`} foot="Otomatis setelah worker aktif" /></div>
        </section>

        {notice && <div className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm ${notice.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200" : "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200"}`}>{notice.type === "success" ? <CheckCircle2 size={18} className="mt-0.5 shrink-0" /> : <AlertCircle size={18} className="mt-0.5 shrink-0" />}<span>{notice.text}</span></div>}

        <div className="grid gap-5 xl:grid-cols-[1.1fr_.9fr]">
          <section className="rounded-[24px] border border-slate-200/80 bg-card p-5 shadow-sm dark:border-white/[0.08] dark:bg-[var(--erp-tone-17121b)] sm:p-6"><div className="flex items-start justify-between gap-4"><div><div className="text-[10px] font-bold uppercase tracking-[.18em] text-emerald-700 dark:text-emerald-300">Connection</div><h2 className="mt-1 text-lg font-semibold">Koneksi spreadsheet</h2><p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">Private key hanya dibaca server dan tidak pernah dikirim ke browser.</p></div><div className="rounded-2xl bg-emerald-50 p-3 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"><FileSpreadsheet size={22} /></div></div><div className="mt-5 space-y-3"><Info label="Spreadsheet ID" value={config?.spreadsheetId || "Belum diatur"} />{sheetUrl && <a href={sheetUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300">Buka Google Sheets <ExternalLink size={12} /></a>}<Info label="Service account" value={config?.serviceAccountEmail || "Belum diatur"} />{config?.missing?.length ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/25 dark:text-amber-200"><strong>Environment belum lengkap:</strong><ul className="mt-1 list-inside list-disc">{config.missing.map((item) => <li key={item}>{item}</li>)}</ul></div> : <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/25 dark:text-emerald-200"><ShieldCheck size={16} /> Kredensial tersedia di server.</div>}</div></section>
          <section className="rounded-[24px] border border-slate-200/80 bg-card p-5 shadow-sm dark:border-white/[0.08] dark:bg-[var(--erp-tone-17121b)] sm:p-6"><div className="text-[10px] font-bold uppercase tracking-[.18em] text-emerald-700 dark:text-emerald-300">How it works</div><h2 className="mt-1 text-lg font-semibold">Alur sinkronisasi aman</h2><div className="mt-5 space-y-4">{[{ icon: Database, title: "MGB ERP / SQLite", desc: "Database ERP tetap menjadi sumber data utama." }, { icon: ArrowDownToLine, title: "Read-only snapshot", desc: "Worker membaca 61 tabel operasional yang diizinkan." }, { icon: Cloud, title: "Google Sheets API", desc: "Data dikirim sebagai RAW values, bukan formula." }, { icon: ShieldCheck, title: "Owner reporting", desc: "Tab rapi, filter aktif, header hijau emerald, dan baris pertama dibekukan." }].map((step, i) => { const Icon = step.icon; return <div key={step.title} className="flex gap-3"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"><Icon size={17} /></div><div className="min-w-0 flex-1"><div className="text-sm font-semibold">{step.title}</div><p className="mt-0.5 text-xs leading-5 text-slate-500 dark:text-slate-400">{step.desc}</p></div>{i < 3 && <ArrowRight size={14} className="mt-3 text-slate-300 dark:text-slate-700" />}</div>; })}</div></section>
        </div>

        <section className="overflow-hidden rounded-[24px] border border-slate-200/80 bg-card shadow-sm dark:border-white/[0.08] dark:bg-[var(--erp-tone-17121b)]"><div className="flex flex-col gap-3 border-b border-slate-100 p-5 dark:border-white/[0.07] sm:flex-row sm:items-end sm:justify-between sm:px-6"><div><div className="text-[10px] font-bold uppercase tracking-[.18em] text-emerald-700 dark:text-emerald-300">Data coverage</div><h2 className="mt-1 text-lg font-semibold">Daftar tab spreadsheet</h2><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Tab terpisah per domain operasional agar mudah difilter.</p></div><div className="relative"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Cari modul atau tab..." className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 dark:border-white/10 dark:bg-white/[0.04] sm:w-64" /></div></div><div className="grid gap-px bg-slate-100 sm:grid-cols-2 lg:grid-cols-3 dark:bg-white/[0.06]">{filtered.map((item) => <div key={item.sheet} className="flex min-w-0 items-center gap-3 bg-card px-5 py-3.5 dark:bg-[var(--erp-tone-17121b)]"><div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"><Table2 size={15} /></div><div className="min-w-0 flex-1"><div className="truncate text-xs font-semibold">{item.label}</div><div className="truncate font-mono text-[9px] tracking-wide text-slate-400">{item.sheet}</div></div><CheckCircle2 size={15} className="shrink-0 text-emerald-500" /></div>)}</div>{!filtered.length && <div className="p-8 text-center text-xs text-slate-500">Tidak ada dataset yang cocok.</div>}<div className="border-t border-slate-100 px-5 py-3 text-[10px] text-slate-400 dark:border-white/[0.07]">{filtered.length} dari {datasets.length} dataset ditampilkan.</div></section>

        {lastResult && <section className="rounded-[24px] border border-slate-200/80 bg-card p-5 shadow-sm dark:border-white/[0.08] dark:bg-[var(--erp-tone-17121b)]"><h2 className="font-semibold">Hasil sinkronisasi terakhir</h2><div className="mt-3 grid gap-3 sm:grid-cols-3"><ResultMetric label="Tab berhasil" value={lastResult.syncedTables ?? 0} /><ResultMetric label="Tab gagal" value={lastResult.failedTables ?? 0} /><ResultMetric label="Total baris" value={Number(lastResult.totalRows || 0).toLocaleString("id-ID")} /></div>{!!lastResult.errors?.length && <div className="mt-4 space-y-2">{lastResult.errors.map((item: any) => <div key={item.sheet} className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:bg-rose-950/30 dark:text-rose-200"><strong>{item.sheet}:</strong> {item.error}</div>)}</div>}</section>}
        <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 text-[11px] leading-5 text-slate-500 dark:border-white/[0.07] dark:bg-white/[0.025] dark:text-slate-400"><strong>Catatan:</strong> Sinkronisasi memakai full snapshot read-only. Jangan edit tab data secara manual karena isi tab akan diperbarui dari ERP pada siklus berikutnya. Buat tab analisis owner terpisah untuk rumus dan pivot.</div>
      </div>
    </main>
  );
}
function Metric({ icon, label, value, foot }: { icon: ReactNode; label: string; value: string; foot: string }) { return <div className="rounded-2xl border border-white/10 bg-black/10 p-4 backdrop-blur-sm"><div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-emerald-100/65">{icon}{label}</div><div className="mt-2 text-2xl font-semibold tabular-nums">{value}</div><div className="mt-1 text-[11px] text-emerald-50/55">{foot}</div></div>; }
function Info({ label, value }: { label: string; value: string }) { return <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/[0.07] dark:bg-white/[0.025]"><div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</div><div className="mt-1 break-all font-mono text-xs text-slate-700 dark:text-slate-200">{value}</div></div>; }
function ResultMetric({ label, value }: { label: string; value: string | number }) { return <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/[0.04]"><div className="text-[10px] text-slate-400">{label}</div><div className="mt-1 text-xl font-semibold">{value}</div></div>; }
