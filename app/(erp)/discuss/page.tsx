"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronRight, Clock3, FileText, Loader2, MessageCircle, MessagesSquare, Plus, RefreshCw, Search, Send, Sparkles, X } from "lucide-react";

type Reply = { id: number; author: string; body: string; createdAt: string };
type Discussion = Reply & { title: string; replies: Reply[] };

const dateFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormat.format(date);
}
function initials(name: string) {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "U";
}
function Avatar({ name, small = false }: { name: string; small?: boolean }) {
  return <span aria-hidden="true" className={`discuss-avatar inline-flex shrink-0 items-center justify-center rounded-xl font-bold ${small ? "h-8 w-8 text-[11px]" : "h-10 w-10 text-sm"}`}>{initials(name)}</span>;
}

const field = "discuss-field w-full rounded-xl border px-4 py-3 text-sm outline-none transition";
const primary = "discuss-primary inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-45";
const secondary = "discuss-secondary inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition disabled:opacity-45";

export default function DiscussPage() {
  const [items, setItems] = useState<Discussion[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [compose, setCompose] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [mobileDetail, setMobileDetail] = useState(false);
  const [notice, setNotice] = useState("");
  const titleRef = useRef<HTMLInputElement>(null);
  const replyRef = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/discuss", { cache: "no-store" });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.message || "Gagal memuat diskusi");
      setItems(Array.isArray(d.discussions) ? d.discussions.map((item: Discussion) => ({ ...item, replies: Array.isArray(item.replies) ? item.replies : [] })) : []);
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal memuat diskusi"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (compose) titleRef.current?.focus(); }, [compose]);
  const current = items.find(x => x.id === selected);
  const filtered = items.filter(d => `${d.title} ${d.author} ${d.body}`.toLowerCase().includes(query.trim().toLowerCase()));
  const replyCount = items.reduce((sum, d) => sum + d.replies.length, 0);

  function startCompose() {
    if (busy) return;
    setCompose(true); setSelected(null); setBody(""); setTitle(""); setError(""); setNotice(""); setMobileDetail(true);
  }
  function openDiscussion(id: number) {
    if (busy) return;
    setSelected(id); setCompose(false); setBody(""); setTitle(""); setError(""); setNotice(""); setMobileDetail(true);
  }
  function cancelCompose() {
    setCompose(false); setTitle(""); setBody(""); setMobileDetail(false); setError("");
  }
  async function refresh() {
    if (refreshing || busy) return;
    setRefreshing(true); await load(); setRefreshing(false);
  }
  async function submit() {
    if (busy || !body.trim() || (compose && !title.trim()) || (!compose && !current)) return;
    setBusy(true); setError(""); setNotice("");
    const creating = compose;
    try {
      const r = await fetch("/api/discuss", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(creating ? { title: title.trim(), body: body.trim() } : { discussionId: selected, body: body.trim() }) });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.message || "Gagal menyimpan");
      setBody(""); setTitle(""); setCompose(false);
      if (creating) { setSelected(null); setMobileDetail(false); }
      setNotice(creating ? "Diskusi berhasil dibuat." : "Balasan berhasil dikirim.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan"); }
    finally { setBusy(false); }
  }

  return (
    <section className="discuss-page mx-auto w-full max-w-[1440px] space-y-5">
      <style>{`
        .discuss-page {
          --dc-bg: var(--erp-wall-base, Canvas);
          --dc-panel: var(--erp-panel, Canvas);
          --dc-text: var(--erp-text, CanvasText);
          --dc-muted: var(--erp-muted, GrayText);
          --dc-line: var(--erp-line, color-mix(in srgb, CanvasText 15%, Canvas));
          --dc-accent: var(--erp-accent, #64748b);
          --dc-hover: var(--erp-hover, color-mix(in srgb, var(--dc-accent) 10%, var(--dc-panel)));
          --dc-soft: color-mix(in srgb, var(--dc-accent) 9%, var(--dc-panel));
          color: var(--dc-text);
        }
        .discuss-page .dc-panel { background: var(--dc-panel); border-color: var(--dc-line); }
        .discuss-page .dc-soft { background: var(--dc-soft); border-color: var(--dc-line); }
        .discuss-page .dc-muted { color: var(--dc-muted); }
        .discuss-page .dc-accent { color: var(--dc-accent); }
        .discuss-page .dc-hero {
          background: linear-gradient(115deg, var(--dc-panel), var(--dc-soft));
          border-color: var(--dc-line);
          box-shadow: 0 8px 28px color-mix(in srgb, var(--dc-accent) 9%, transparent);
        }
        .discuss-page .dc-hero::before {
          content: ""; position: absolute; inset: 0; pointer-events: none;
          background: radial-gradient(ellipse at 92% 0%, color-mix(in srgb, var(--dc-accent) 18%, transparent), transparent 55%);
        }
        .discuss-page .discuss-field, .discuss-page .discuss-secondary {
          background: var(--dc-panel); border-color: var(--dc-line); color: var(--dc-text);
        }
        .discuss-page .discuss-field::placeholder { color: var(--dc-muted); }
        .discuss-page .discuss-field:focus { border-color: var(--dc-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dc-accent) 18%, transparent); }
        .discuss-page .discuss-primary { background: var(--primary, var(--dc-accent)); color: var(--primary-foreground, white); }
        .discuss-page .discuss-primary:hover:not(:disabled) { filter: brightness(.93); }
        .discuss-page .discuss-secondary:hover:not(:disabled), .discuss-page .dc-item:hover { background: var(--dc-hover); }
        .discuss-page .discuss-avatar { background: var(--dc-soft); color: var(--dc-accent); border: 1px solid var(--dc-line); }
        .discuss-page .dc-item { border-color: transparent; }
        .discuss-page .dc-item[aria-pressed="true"] { background: var(--dc-soft); border-color: var(--dc-accent); }
      `}</style>
      <div className="dc-hero relative overflow-hidden rounded-3xl border p-5 sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-16 h-48 w-48 rounded-full border-[22px] opacity-30" style={{ borderColor: "var(--dc-accent)" }} />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="dc-soft dc-accent flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border shadow-sm sm:h-16 sm:w-16"><MessagesSquare size={30} strokeWidth={1.7} /></div>
            <div><div className="dc-accent mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.22em]"><Sparkles size={12} /> Collaboration</div><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Discuss</h1><p className="dc-muted mt-1 text-sm">Ruang diskusi internal perusahaan</p></div>
          </div>
          <button type="button" onClick={startCompose} disabled={busy} className={primary}><Plus size={18} /> Diskusi baru</button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
        <span className="dc-soft dc-accent inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5"><MessagesSquare size={14} /> {items.length} diskusi</span>
        <span className="dc-panel dc-muted inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5"><MessageCircle size={14} /> {replyCount} balasan</span>
      </div>
      {error && <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Tutup error"><X size={16} /></button></div>}
      {notice && <div role="status" className="flex items-center gap-2 rounded-xl border dc-soft dc-accent p-3 text-sm"><Check size={16} /> {notice}<button type="button" className="ml-auto" onClick={() => setNotice("")} aria-label="Tutup pemberitahuan"><X size={16} /></button></div>}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(280px,340px)_minmax(0,1fr)]">
        <aside className={`${mobileDetail ? "hidden lg:block" : "block"} overflow-hidden rounded-2xl border dc-panel shadow-sm`}>
          <div className="space-y-3 border-b border-[var(--dc-line)] p-4 ">
            <div className="flex items-center justify-between gap-2"><h2 className="font-bold tracking-tight">Daftar diskusi</h2><button type="button" onClick={() => void refresh()} disabled={refreshing || busy} className={secondary} aria-label="Muat ulang diskusi" title="Muat ulang"><RefreshCw size={15} className={refreshing ? "animate-spin" : ""} /></button></div>
            <div className="relative"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 dc-muted" /><input aria-label="Cari diskusi" value={query} onChange={e => setQuery(e.target.value)} placeholder="Cari diskusi..." className={`${field} pl-9 py-2.5`} /></div>
          </div>
          <div className="max-h-[65vh] space-y-1 overflow-y-auto p-2">
            {loading && <div className="flex items-center justify-center gap-2 p-6 text-sm dc-muted"><Loader2 size={16} className="animate-spin" /> Memuat diskusi...</div>}
            {!loading && filtered.length === 0 && <p className="p-5 text-center text-sm dc-muted">{query ? "Diskusi tidak ditemukan." : "Belum ada diskusi."}</p>}
            {filtered.map(d => <button key={d.id} type="button" disabled={busy} onClick={() => openDiscussion(d.id)} aria-pressed={selected === d.id && !compose} className="dc-item flex w-full items-start gap-3 rounded-xl border p-3 text-left transition">
              <Avatar name={d.author} small /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{d.title}</span><span className="mt-1 block truncate text-xs dc-muted">{d.author}</span><span className="mt-2 flex flex-wrap items-center gap-2 text-[11px] dc-muted"><span className="inline-flex items-center gap-1"><MessageCircle size={12} /> {d.replies.length}</span><span>·</span><span>{dateLabel(d.createdAt)}</span></span></span><ChevronRight size={15} className="mt-1 shrink-0 dc-muted" />
            </button>)}
          </div>
        </aside>

        <article className={`${!mobileDetail ? "hidden lg:block" : "block"} min-w-0 overflow-hidden rounded-2xl border dc-panel shadow-sm`}>
          <div className="flex items-center justify-between gap-3 border-b border-[var(--dc-line)] px-5 py-4 ">
            <div className="flex items-center gap-2"><button type="button" onClick={() => setMobileDetail(false)} className={`${secondary} lg:hidden`} aria-label="Kembali ke daftar"><ArrowLeft size={16} /></button><FileText size={18} className="dc-accent" /><h2 className="font-bold">{compose ? "Diskusi baru" : "Detail diskusi"}</h2></div>
            {compose && <button type="button" onClick={cancelCompose} disabled={busy} className={secondary}><X size={15} /> Batal</button>}
          </div>
          <div className="space-y-5 p-5 sm:p-6">
            {compose ? <>
              <div className="space-y-2"><label htmlFor="discuss-title" className="text-sm font-semibold">Judul diskusi</label><input ref={titleRef} id="discuss-title" className={field} maxLength={160} value={title} onChange={e => setTitle(e.target.value)} placeholder="Masukkan judul diskusi" /></div>
              <div className="space-y-2"><label htmlFor="discuss-body" className="text-sm font-semibold">Isi diskusi</label><textarea id="discuss-body" className={`${field} min-h-36 resize-y`} maxLength={5000} value={body} onChange={e => setBody(e.target.value)} placeholder="Tulis isi diskusi..." /><p className="text-right text-xs dc-muted">{body.length}/5000</p></div>
            </> : current ? <>
              <div className="space-y-3"><h3 className="break-words text-xl font-bold tracking-tight sm:text-2xl">{current.title}</h3><div className="flex items-center gap-3"><Avatar name={current.author} /><div><p className="text-sm font-semibold">{current.author}</p><p className="flex items-center gap-1.5 text-xs dc-muted"><Clock3 size={12} /> {dateLabel(current.createdAt)}</p></div></div></div>
              <div className="rounded-2xl border dc-soft p-4"><p className="whitespace-pre-wrap break-words text-sm leading-7">{current.body}</p></div>
              <div className="space-y-3"><div className="flex items-center gap-2 border-b border-[var(--dc-line)] pb-3 "><MessageCircle size={17} className="dc-accent" /><h3 className="text-sm font-bold">Balasan</h3><span className="rounded-full dc-soft dc-accent px-2 py-0.5 text-xs font-semibold">{current.replies.length}</span></div>
                {!current.replies.length && <p className="py-2 text-sm dc-muted">Belum ada balasan. Jadilah yang pertama membalas.</p>}
                {current.replies.map(r => <div key={r.id} className="flex gap-3 rounded-xl dc-soft border p-3"><Avatar name={r.author} small /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-x-2"><span className="text-sm font-semibold">{r.author}</span><span className="text-xs dc-muted">{dateLabel(r.createdAt)}</span></div><p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6">{r.body}</p></div></div>)}
              </div>
              <div className="space-y-2"><label htmlFor="reply-body" className="text-sm font-semibold">Tulis balasan</label><textarea ref={replyRef} id="reply-body" className={`${field} min-h-28 resize-y`} maxLength={5000} value={body} onChange={e => setBody(e.target.value)} placeholder="Tulis balasan Anda..." /></div>
            </> : <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-center"><div className="flex h-16 w-16 items-center justify-center rounded-2xl dc-soft dc-accent"><MessagesSquare size={30} /></div><h3 className="font-bold">Pilih diskusi</h3><p className="max-w-xs text-sm dc-muted">Pilih topik di sebelah kiri atau buat diskusi baru untuk memulai.</p><button type="button" onClick={startCompose} className={secondary}><Plus size={16} /> Diskusi baru</button></div>}
            {(compose || current) && <div className="flex justify-end border-t border-[var(--dc-line)] pt-4 "><button type="button" onClick={() => void submit()} disabled={busy || !body.trim() || (compose && !title.trim())} className={primary}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}{busy ? "Menyimpan..." : compose ? "Publikasikan diskusi" : "Kirim balasan"}</button></div>}
          </div>
        </article>
      </div>
    </section>
  );
}
