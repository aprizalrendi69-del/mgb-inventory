"use client";

import { useState } from "react";
import { Check, Loader2, PackagePlus, Barcode, Layers3, Ruler } from "lucide-react";

type BarangFormProps = {
  reload?: () => void | Promise<void>;
};

const initialForm = {
  code: "",
  barcode: "",
  name: "",
  category: "",
  unit: "",
  baseUnit: "",
  conversionRate: 1,
  hasExpired: false,
};

export default function BarangForm({ reload }: BarangFormProps) {
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(false);

  function update(field: keyof typeof initialForm, value: string | number | boolean) {
    setForm((old) => ({ ...old, [field]: value }));
  }

  async function simpan() {
    if (!form.code.trim() || !form.name.trim()) {
      alert("Kode Barang dan Nama Barang wajib diisi");
      return;
    }
    if (!form.unit.trim() || !form.baseUnit.trim()) {
      alert("Satuan transaksi dan satuan dasar wajib diisi");
      return;
    }
    if (!Number.isFinite(Number(form.conversionRate)) || Number(form.conversionRate) <= 0) {
      alert("Konversi harus lebih besar dari 0");
      return;
    }

    try {
      setLoading(true);
      const res = await fetch("/api/barang", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        alert(json?.message || "Gagal menyimpan barang");
        return;
      }
      setForm(initialForm);
      await reload?.();
      alert("Barang berhasil disimpan");
    } catch (error) {
      console.error("SIMPAN MASTER BARANG:", error);
      alert("Terjadi kesalahan server");
    } finally {
      setLoading(false);
    }
  }

  const fieldClass = "w-full rounded-xl border border-slate-200 bg-card px-4 py-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";
  const labelClass = "mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500";

  return (
    <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-card shadow-[0_18px_55px_rgba(15,45,35,0.08)]">
      <div className="relative overflow-hidden bg-gradient-to-r from-[var(--erp-tone-1f1726)] via-[var(--erp-tone-31243b)] to-[var(--erp-tone-503b61)] px-6 py-5 text-white sm:px-8">
        <div className="absolute -right-12 -top-20 h-52 w-52 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-center gap-4">
          <div className="rounded-2xl border border-white/15 bg-white/10 p-3 shadow-inner"><PackagePlus size={23} /></div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-emerald-100">Master Data · Inventory</p>
            <h2 className="mt-1 text-xl font-bold sm:text-2xl">Tambah Master Barang</h2>
            <p className="mt-1 text-xs text-emerald-50/75">Lengkapi identitas dan satuan barang untuk digunakan di seluruh transaksi.</p>
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-8">
        <div className="mb-5 flex items-center gap-2 text-sm font-bold text-slate-700"><Layers3 size={17} className="text-emerald-700" /> Informasi Barang</div>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <label><span className={labelClass}>Kode Barang *</span><input className={fieldClass} placeholder="Contoh: BRG-0001" value={form.code} onChange={(e) => update("code", e.target.value)} /></label>
          <label><span className={labelClass}>Barcode</span><div className="relative"><Barcode size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className={`${fieldClass} pl-10`} placeholder="Masukkan barcode" value={form.barcode} onChange={(e) => update("barcode", e.target.value)} /></div></label>
          <label><span className={labelClass}>Nama Barang *</span><input className={fieldClass} placeholder="Nama barang" value={form.name} onChange={(e) => update("name", e.target.value)} /></label>
          <label><span className={labelClass}>Kategori</span><input className={fieldClass} placeholder="Contoh: Bahan Baku" value={form.category} onChange={(e) => update("category", e.target.value)} /></label>
        </div>

        <div className="mb-5 mt-8 flex items-center gap-2 border-t border-slate-100 pt-6 text-sm font-bold text-slate-700"><Ruler size={17} className="text-emerald-700" /> Satuan & Konversi</div>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <label><span className={labelClass}>Satuan Transaksi *</span><input className={fieldClass} placeholder="Contoh: Dus" value={form.unit} onChange={(e) => update("unit", e.target.value)} /></label>
          <label><span className={labelClass}>Satuan Dasar *</span><input className={fieldClass} placeholder="Contoh: PCS" value={form.baseUnit} onChange={(e) => update("baseUnit", e.target.value)} /></label>
          <label className="md:col-span-2"><span className={labelClass}>Nilai Konversi *</span>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2">
              <span className="min-w-0 flex-1 truncate px-2 text-sm font-semibold text-slate-600">1 {form.unit || "Satuan"}</span>
              <span className="text-sm font-bold text-slate-400">=</span>
              <input type="number" min="0.01" step="0.01" className="w-28 rounded-lg border border-slate-200 bg-card px-3 py-2.5 text-center text-sm font-bold text-slate-800 outline-none focus:border-emerald-600" value={form.conversionRate} onChange={(e) => update("conversionRate", Number(e.target.value))} />
              <span className="min-w-0 flex-1 truncate px-2 text-right text-sm font-semibold text-slate-600">{form.baseUnit || "Dasar"}</span>
            </div>
            <span className="mt-1.5 block text-xs text-slate-400">Contoh: 1 Dus = 24 PCS.</span>
          </label>
        </div>

        <div className="mt-5 flex flex-col gap-4 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="text-sm font-bold text-emerald-950">Pengelolaan expired</p><p className="mt-0.5 text-xs text-emerald-800/70">Aktifkan jika barang memiliki tanggal kedaluwarsa.</p></div>
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-emerald-900"><input type="checkbox" checked={form.hasExpired} onChange={(e) => update("hasExpired", e.target.checked)} className="h-4 w-4 accent-emerald-700" /> Memiliki tanggal expired</label>
        </div>

        <div className="mt-7 flex justify-end">
          <button type="button" disabled={loading} onClick={simpan} className="inline-flex min-w-44 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--erp-tone-31243b)] to-[var(--erp-tone-503b61)] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-900/15 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60">
            {loading ? <Loader2 size={17} className="animate-spin" /> : <Check size={17} />}
            {loading ? "Menyimpan..." : "Simpan Barang"}
          </button>
        </div>
      </div>
    </section>
  );
}
