"use client";
import { useEffect, useState } from "react";
import { themes, type ThemeId } from "@/lib/erp-theme";
export default function ThemePage() {
  const [selected, setSelected] = useState<ThemeId>("odoo");
  const [saved, setSaved] = useState<ThemeId>("odoo");
  const [admin, setAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => { let active = true;
    Promise.all([fetch("/api/me", {cache:"no-store"}).then(r=>r.json()), fetch("/api/settings/global-theme", {cache:"no-store"}).then(r=>r.json())])
      .then(([me, data]) => { if (!active) return; setAdmin(me.user?.role === "ADMIN"); const t = themes.find(x=>x.id===data.theme); if(t) {setSelected(t.id);setSaved(t.id);} })
      .catch(()=>{if(active)setMessage("Gagal memuat pengaturan.");}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  }, []);
  async function save() {
    setBusy(true);setMessage("");
    try { const r=await fetch("/api/settings/global-theme", {method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({theme:selected})});
      const data=await r.json(); if(!r.ok) throw new Error(data.message || "Gagal menyimpan tema.");
      setSaved(selected);document.documentElement.dataset.erpTheme=selected;window.dispatchEvent(new Event("mgb-theme-updated"));setMessage("Tema global berhasil disimpan.");
    } catch(e) {setMessage(e instanceof Error ? e.message : "Gagal menyimpan tema.");} finally {setBusy(false);}
  }
  return <main className="min-h-screen p-4 sm:p-8"><div className="mx-auto max-w-6xl space-y-6">
    <section className="rounded-3xl border border-border bg-card p-6 text-card-foreground shadow-sm"><h1 className="text-3xl font-bold">Tema Global ERP</h1><p className="mt-2 text-sm text-muted-foreground">Pilih palet warna untuk seluruh pengguna. Mode terang dan gelap tetap mengikuti preferensi tampilan masing-masing.</p></section>
    {loading ? <p>Memuat tema...</p> : !admin ? <p>Hanya ADMIN yang dapat mengubah tema global.</p> : <>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{themes.map(t=><button key={t.id} type="button" onClick={()=>{setSelected(t.id);setMessage("");}} aria-pressed={selected===t.id} className="overflow-hidden rounded-2xl border bg-card p-3 text-left text-card-foreground" style={{borderColor:selected===t.id?t.primary:"var(--border)",outline:selected===t.id?`2px solid ${t.primary}`:undefined}}>
      <div className="grid h-24 grid-cols-2 overflow-hidden rounded-xl"><div className="flex items-end p-3" style={{background:`linear-gradient(135deg, white, ${t.primary}55)`}}><span className="h-5 w-12 rounded" style={{background:t.primary}}/></div><div className="flex items-end p-3" style={{background:`linear-gradient(135deg, #191720, ${t.primary})`}}><span className="h-5 w-12 rounded" style={{background:t.light}}/></div></div>
      <div className="mt-3 flex items-center justify-between gap-2"><strong>{t.name}</strong>{saved===t.id&&<span className="text-xs">Aktif</span>}</div><p className="mt-1 text-xs text-muted-foreground">Light &amp; Dark</p>
    </button>)}</div>
    <div className="flex flex-wrap items-center gap-4"><button type="button" disabled={busy||selected===saved} onClick={save} className="rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground disabled:opacity-50">{busy?"Menyimpan...":"Terapkan untuk semua user"}</button><span role="status" className="text-sm">{message}</span></div></>}
  </div></main>;
}
