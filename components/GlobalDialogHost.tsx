"use client";

import { useEffect, useState } from "react";

type ToastItem = {
  id: number;
  message: string;
  tone: "success" | "error" | "info";
};

declare global {
  interface Window {
    __mgbAlertInstalled?: boolean;
    __mgbConfirmInstalled?: boolean;
  }
}

function normalizeMessage(value: unknown) {
  const message = String(value ?? "").trim();
  if (!message) return "";

  const replacements: Array<[RegExp, string]> = [
    [/^Pilih barang terlebih dahulu\.?$/i, "Silakan pilih barang dari daftar sebelum melanjutkan."],
    [/^Barang tidak ditemukan\.?$/i, "Data barang tidak ditemukan. Silakan periksa kembali pilihan Anda."],
    [/^Qty tidak valid\.?$/i, "Jumlah barang belum valid. Periksa kembali kuantitas yang dimasukkan."],
    [/^Gagal mengambil master barang outlet\.?$/i, "Data master barang outlet belum berhasil dimuat. Silakan coba kembali."],
    [/^Outlet belum ditentukan\.?$/i, "Outlet tujuan belum dipilih. Tentukan outlet terlebih dahulu."],
  ];

  const match = replacements.find(([pattern]) => pattern.test(message));
  return match ? match[1] : message;
}

function getTone(message: string): ToastItem["tone"] {
  if (/(berhasil|tersimpan|sukses|selesai|diterima|disetujui)/i.test(message)) return "success";
  if (/(gagal|error|tidak valid|tidak ditemukan|wajib|harus|belum|kurang|habis|kesalahan)/i.test(message)) return "error";
  return "info";
}

export default function GlobalDialogHost() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const eventName = "mgb:toast";
    const onToast = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      const message = normalizeMessage(detail?.message);
      if (!message) return;

      const id = Date.now() + Math.floor(Math.random() * 1000);
      setItems((current) => [...current.slice(-3), { id, message, tone: getTone(message) }]);
      window.setTimeout(() => {
        setItems((current) => current.filter((item) => item.id !== id));
      }, 4600);
    };

    window.addEventListener(eventName, onToast);

    const originalAlert = window.alert.bind(window);
    const originalConfirm = window.confirm.bind(window);
    const previousAlertInstalled = window.__mgbAlertInstalled;
    const previousConfirmInstalled = window.__mgbConfirmInstalled;

    // Alert tetap memakai notifikasi global MGB.
    window.alert = (message?: unknown) => {
      window.dispatchEvent(new CustomEvent(eventName, {
        detail: { message: String(message ?? "") },
      }));
    };
    window.__mgbAlertInstalled = true;

    // Nonaktifkan popup confirm bawaan browser untuk seluruh halaman ERP.
    // Semua aksi yang sebelumnya menunggu confirm akan langsung dilanjutkan.
    window.confirm = () => true;
    window.__mgbConfirmInstalled = true;

    return () => {
      window.removeEventListener(eventName, onToast);
      if (!previousAlertInstalled) {
        window.alert = originalAlert;
        window.__mgbAlertInstalled = false;
      }
      if (!previousConfirmInstalled) {
        window.confirm = originalConfirm;
        window.__mgbConfirmInstalled = false;
      }
    };
  }, []);

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed right-4 top-4 z-[10000] flex w-[min(92vw,420px)] flex-col gap-3"
    >
      {items.map((item) => {
        const palette = item.tone === "success"
          ? { icon: "✓", border: "border-emerald-200/80 dark:border-emerald-800/70", iconBg: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/70 dark:text-emerald-300", title: "Berhasil" }
          : item.tone === "error"
            ? { icon: "!", border: "border-rose-200/80 dark:border-rose-900/70", iconBg: "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300", title: "Perlu Perhatian" }
            : { icon: "i", border: "border-slate-200 dark:border-slate-700", iconBg: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200", title: "Informasi" };

        return (
          <div
            key={item.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 rounded-2xl border ${palette.border} bg-white/95 px-4 py-3.5 text-sm text-slate-800 shadow-[0_18px_55px_rgba(15,40,30,0.16)] backdrop-blur-xl animate-in slide-in-from-top-2 dark:bg-[var(--erp-tone-1b1421)]/96 dark:text-emerald-50`}
          >
            <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-sm font-black ${palette.iconBg}`}>
              {palette.icon}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-emerald-300/80">
                {palette.title}
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words text-[13px] font-medium leading-5">
                {item.message}
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup notifikasi"
              onClick={() => setItems((current) => current.filter((x) => x.id !== item.id))}
              className="rounded-lg px-1.5 py-0.5 text-lg leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
