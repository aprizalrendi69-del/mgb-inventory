"use client";

import { useEffect, useState } from "react";
import { X, CreditCard, Loader2, Wallet, CalendarDays, FileText, CheckCircle2 } from "lucide-react";

type Props = {
  purchaseId: number;
  purchaseNumber?: string;
  onClose: () => void;
  onSuccess: () => void;
};

const money = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0);

export default function PurchaseOutletPaymentModal({
  purchaseId,
  purchaseNumber,
  onClose,
  onSuccess,
}: Props) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("TRANSFER");
  const [paymentDate, setPaymentDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [reference, setReference] = useState("");
  const [remarks, setRemarks] = useState("");
  const [outstanding, setOutstanding] = useState(0);
  const [supplierName, setSupplierName] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await fetch(`/api/outlet/purchase/${purchaseId}`, { cache: "no-store" });
        const json = await response.json();
        if (!response.ok || json?.success === false) {
          throw new Error(json?.message || "Gagal memuat data Purchase.");
        }
        const purchase = json?.data ?? json?.purchase ?? json;
        const payable = purchase?.payable ?? purchase?.purchasePayable ?? purchase?.PurchasePayable ?? null;
        const total = Number(payable?.outstanding ?? (Number(payable?.amount ?? purchase?.total ?? 0) - Number(payable?.paidAmount ?? payable?.paid ?? 0)));
        if (!active) return;
        setOutstanding(Math.max(0, total));
        setAmount(String(Math.max(0, total)));
        setSupplierName(purchase?.supplier?.name ?? "");
        if (String(purchase?.paymentMethod || "").toUpperCase() !== "TEMPO") {
          setError("Pembayaran hanya tersedia untuk Purchase dengan metode TEMPO.");
        } else if (String(purchase?.status || "").toUpperCase() !== "RECEIVED") {
          setError("Purchase harus berstatus RECEIVED sebelum dapat dibayar.");
        } else if (total <= 0.01) {
          setError("Purchase ini sudah lunas atau tidak memiliki tagihan.");
        }
      } catch (e: any) {
        if (active) setError(e?.message || "Gagal memuat data pembayaran.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [purchaseId]);

  async function submit() {
    const value = Number(String(amount).replace(/,/g, ""));
    if (!Number.isFinite(value) || value <= 0) return setError("Nominal pembayaran harus lebih dari 0.");
    if (value - outstanding > 0.000001) return setError(`Nominal tidak boleh melebihi ${money(outstanding)}.`);
    if (!paymentDate) return setError("Tanggal pembayaran wajib diisi.");
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/outlet/purchase/${purchaseId}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: value,
          method,
          paymentDate,
          referenceNumber: reference.trim() || undefined,
          remarks: remarks.trim() || undefined,
        }),
      });
      const json = await response.json();
      if (!response.ok || json?.success === false) {
        throw new Error(json?.message || "Pembayaran gagal diproses.");
      }
      onSuccess();
      onClose();
    } catch (e: any) {
      setError(e?.message || "Pembayaran gagal diproses.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) onClose(); }}>
      <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between bg-gradient-to-r from-[#063B35] via-[#087A68] to-[#0D9488] px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white/15 p-3"><CreditCard size={22} /></div>
            <div><h2 className="text-lg font-extrabold">Pembayaran Purchase</h2><p className="mt-0.5 text-xs text-white/75">{purchaseNumber || `PO #${purchaseId}`} {supplierName ? `· ${supplierName}` : ""}</p></div>
          </div>
          <button onClick={onClose} disabled={saving} className="rounded-xl p-2 transition hover:bg-white/15 disabled:opacity-50"><X size={20} /></button>
        </div>
        <div className="space-y-5 p-6">
          {loading ? <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500"><Loader2 className="animate-spin" size={18}/> Memuat tagihan...</div> : <>
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Sisa tagihan</p>
              <p className="mt-1 text-2xl font-black text-emerald-800 dark:text-emerald-200">{money(outstanding)}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">Nominal pembayaran
                <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-bold text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" placeholder="Masukkan nominal"/>
              </label>
              <label className="space-y-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">Metode pembayaran
                <select value={method} onChange={(e) => setMethod(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                  <option value="TRANSFER">TRANSFER</option><option value="CASH">CASH</option><option value="COD">COD</option><option value="CBD">CBD</option>
                </select>
              </label>
              <label className="space-y-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">Tanggal pembayaran
                <input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"/>
              </label>
              <label className="space-y-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">Nomor referensi
                <input value={reference} onChange={(e) => setReference(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" placeholder="Opsional"/>
              </label>
            </div>
            <label className="block space-y-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">Catatan pembayaran
              <textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={3} className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" placeholder="Tambahkan catatan jika diperlukan"/>
            </label>
          </>}
          {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">{error}</div>}
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end dark:border-slate-800">
            <button onClick={onClose} disabled={saving} className="rounded-xl border border-slate-200 px-5 py-3 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Batal</button>
            <button onClick={submit} disabled={loading || saving || outstanding <= 0.01 || !!error} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#087A68] to-[#0D9488] px-5 py-3 text-xs font-extrabold text-white shadow-lg shadow-emerald-900/15 transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50">
              {saving ? <Loader2 size={15} className="animate-spin"/> : <CheckCircle2 size={15}/>} {saving ? "Memproses..." : "Simpan Pembayaran"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
