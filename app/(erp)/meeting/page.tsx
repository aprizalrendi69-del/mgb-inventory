"use client";

import { useState } from "react";
import {
  Video, Users, KeyRound, ArrowRight, Radio, ShieldCheck, Sparkles,
  Headphones, Check, MonitorUp,
} from "lucide-react";

// Menggunakan token global ERP; tidak mengunci warna ke tema tertentu.
const theme = {
  text: "var(--erp-text)", muted: "var(--erp-muted)",
  accent: "var(--erp-accent)", panel: "var(--erp-panel)",
  line: "var(--erp-line)", hover: "var(--erp-hover)",
  base: "var(--erp-wall-base)", wall: "var(--erp-wall-one)",
  wallTwo: "var(--erp-wall-two)",
};
const tint = (percent: number) => `color-mix(in srgb, ${theme.accent} ${percent}%, ${theme.panel})`;
const panelStyle = { backgroundColor: theme.panel, borderColor: theme.line, color: theme.text };
const softStyle = { backgroundColor: tint(8), borderColor: theme.line, color: theme.text };
const accentStyle = { backgroundColor: tint(15), color: theme.accent, borderColor: tint(28) };
const primaryStyle = { backgroundColor: theme.accent, color: "#fff" };

export default function MeetingPage() {
  const [code, setCode] = useState("");

  function open(join = false) {
    window.dispatchEvent(new CustomEvent("mgb:open-meeting", {
      detail: { code: join ? code : "" },
    }));
  }

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6 pb-10 sm:space-y-8" style={{ color: theme.text }}>
      {/* Hero mengikuti token tema dan mode aktif dari ERP. */}
      <div className="relative isolate overflow-hidden rounded-[28px] border shadow-sm" style={{ borderColor: theme.line, background: `linear-gradient(120deg, ${theme.panel}, ${tint(12)} 58%, ${theme.wall})` }}>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute -right-20 -top-24 h-72 w-72 rounded-[56px] border-[30px] opacity-25" style={{ borderColor: theme.accent, transform: "rotate(35deg)" }} />
          <div className="absolute -bottom-28 right-20 h-64 w-64 rounded-[48px] border opacity-30" style={{ borderColor: theme.accent, transform: "rotate(35deg)" }} />
        </div>
        <div className="relative flex flex-col gap-6 px-6 py-8 sm:px-9 sm:py-10 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold tracking-wide" style={accentStyle}>
              <Radio size={14} /> MGB Collaboration
            </div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl" style={{ color: theme.text }}>Meeting Center</h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed sm:text-base" style={{ color: theme.muted }}>
              Pusat ruang meeting internal MGB ERP. Buat ruang diskusi baru atau bergabung dengan meeting tim menggunakan kode meeting.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium" style={softStyle}><Video size={15} style={{ color: theme.accent }} /> Video Meeting</span>
              <span className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium" style={softStyle}><Users size={15} style={{ color: theme.accent }} /> Kolaborasi Tim</span>
            </div>
          </div>
          <div className="hidden shrink-0 pr-5 lg:flex">
            <div className="relative flex h-32 w-32 items-center justify-center rounded-[34px] border shadow-lg" style={{ ...accentStyle, background: `linear-gradient(145deg, ${theme.panel}, ${tint(22)})` }}>
              <div className="absolute inset-2 rounded-[27px] border" style={{ borderColor: theme.line }} />
              <Video size={58} strokeWidth={1.4} />
              <div className="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-xl border shadow-md" style={accentStyle}><Sparkles size={18} /></div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="h-10 w-1 rounded-full" style={{ backgroundColor: theme.accent }} />
        <div>
          <h2 className="text-xl font-bold tracking-tight">Akses Meeting</h2>
          <p className="mt-0.5 text-sm" style={{ color: theme.muted }}>Pilih tindakan untuk memulai meeting.</p>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <article className="relative flex flex-col overflow-hidden rounded-[24px] border p-6 shadow-sm transition-shadow hover:shadow-md sm:p-7" style={panelStyle}>
          <div className="absolute inset-x-0 top-0 h-1" style={{ background: `linear-gradient(90deg, ${theme.accent}, ${tint(25)})` }} />
          <div className="mb-6 flex items-start justify-between gap-3">
            <div className="flex h-16 w-16 items-center justify-center rounded-[20px] border shadow-sm" style={accentStyle}><Video size={32} strokeWidth={1.7} /></div>
            <span className="rounded-full border px-3 py-1 text-[11px] font-semibold" style={accentStyle}>Ruang Baru</span>
          </div>
          <h3 className="text-2xl font-bold tracking-tight">Buat Meeting</h3>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: theme.muted }}>Mulai meeting baru untuk berdiskusi, melakukan koordinasi, dan berkolaborasi bersama tim.</p>
          <div className="my-6 space-y-3 rounded-2xl border p-4" style={softStyle}>
            <div className="flex items-center gap-3 text-sm font-medium"><Check size={17} style={{ color: theme.accent }} /> Buat ruang meeting baru</div>
            <div className="flex items-center gap-3 text-sm font-medium"><Check size={17} style={{ color: theme.accent }} /> Bagikan kode kepada anggota tim</div>
          </div>
          <button type="button" onClick={() => open()} style={primaryStyle} className="mt-auto flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold shadow-sm transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 active:scale-[0.98]">
            <Video size={18} /> Buat Meeting Baru <ArrowRight size={17} />
          </button>
        </article>

        <article className="relative flex flex-col overflow-hidden rounded-[24px] border p-6 shadow-sm transition-shadow hover:shadow-md sm:p-7" style={panelStyle}>
          <div className="absolute inset-x-0 top-0 h-1" style={{ background: `linear-gradient(90deg, ${tint(40)}, ${theme.accent})` }} />
          <div className="mb-6 flex items-start justify-between gap-3">
            <div className="flex h-16 w-16 items-center justify-center rounded-[20px] border shadow-sm" style={accentStyle}><Users size={32} strokeWidth={1.7} /></div>
            <span className="rounded-full border px-3 py-1 text-[11px] font-semibold" style={accentStyle}>Join Room</span>
          </div>
          <h3 className="text-2xl font-bold tracking-tight">Gabung Meeting</h3>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: theme.muted }}>Masukkan kode meeting yang diberikan oleh rekan kerja untuk bergabung ke ruang meeting.</p>
          <div className="my-6">
            <label htmlFor="meeting-code" className="mb-2 flex items-center gap-2 text-sm font-semibold"><KeyRound size={16} style={{ color: theme.accent }} /> Kode Meeting</label>
            <input id="meeting-code" value={code} onChange={event => setCode(event.target.value.toUpperCase().replace(/[^A-F0-9]/g, "").slice(0, 12))}
              onKeyDown={event => { if (event.key === "Enter" && code.length >= 8) open(true); }}
              placeholder="Masukkan kode meeting" autoComplete="off" spellCheck={false}
              className="w-full rounded-xl border px-4 py-3.5 font-mono text-base font-semibold tracking-widest outline-none transition-shadow focus:ring-2 placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal"
              style={{ backgroundColor: theme.base, borderColor: theme.line, color: theme.text, outlineColor: theme.accent }} />
            <p className="mt-2 text-xs" style={{ color: theme.muted }}>Masukkan kode meeting 8–12 karakter.</p>
          </div>
          <button type="button" disabled={code.length < 8} onClick={() => open(true)} style={primaryStyle}
            className="mt-auto flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold shadow-sm transition-opacity enabled:hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-4 active:scale-[0.98]">
            Gabung Meeting <ArrowRight size={17} />
          </button>
        </article>
      </div>

      <div className="grid gap-3 rounded-[22px] border p-4 sm:grid-cols-3 sm:p-5" style={softStyle}>
        {[
          { icon: Video, title: "Video Meeting", description: "Ruang komunikasi tim" },
          { icon: Headphones, title: "Audio Meeting", description: "Koordinasi internal" },
          { icon: ShieldCheck, title: "MGB Internal", description: "Kolaborasi perusahaan" },
        ].map(({ icon: Icon, title, description }) => (
          <div key={title} className="flex items-center gap-3 rounded-xl px-2 py-2">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border" style={accentStyle}><Icon size={21} strokeWidth={1.8} /></div>
            <div><p className="text-sm font-bold">{title}</p><p className="text-xs" style={{ color: theme.muted }}>{description}</p></div>
          </div>
        ))}
      </div>
    </section>
  );
}
