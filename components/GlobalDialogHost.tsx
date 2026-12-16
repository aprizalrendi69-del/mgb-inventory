"use client";

import { useEffect, useState } from "react";

type ToastItem = {
  id: number;
  message: string;
};

declare global {
  interface Window {
    __mgbAlertInstalled?: boolean;
  }
}

/**
 * Global MGB alert replacement.
 *
 * Existing window.alert()/alert() calls across ERP pages are intercepted
 * without changing their business logic or API requests.
 * Confirm/prompt are intentionally not monkey-patched because their
 * synchronous return contract cannot safely be replaced by an async React modal.
 */
export default function GlobalDialogHost() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const eventName = "mgb:toast";
    const onToast = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      const message = String(detail?.message ?? "").trim();
      if (!message) return;

      const id = Date.now() + Math.floor(Math.random() * 1000);
      setItems((current) => [...current.slice(-3), { id, message }]);
      window.setTimeout(() => {
        setItems((current) => current.filter((item) => item.id !== id));
      }, 4200);
    };

    window.addEventListener(eventName, onToast);

    const originalAlert = window.alert.bind(window);
    const previousInstalled = window.__mgbAlertInstalled;

    window.alert = (message?: unknown) => {
      window.dispatchEvent(
        new CustomEvent(eventName, {
          detail: { message: String(message ?? "") },
        })
      );
    };
    window.__mgbAlertInstalled = true;

    return () => {
      window.removeEventListener(eventName, onToast);
      if (!previousInstalled) {
        window.alert = originalAlert;
        window.__mgbAlertInstalled = false;
      }
    };
  }, []);

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed right-4 top-4 z-[10000] flex w-[min(92vw,420px)] flex-col gap-2"
    >
      {items.map((item) => (
        <div
          key={item.id}
          role="status"
          className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-emerald-200/80 bg-white/95 px-4 py-3 text-sm text-slate-800 shadow-xl shadow-emerald-950/10 backdrop-blur-xl animate-in slide-in-from-top-2 dark:border-emerald-800/70 dark:bg-[#10251f]/95 dark:text-emerald-50"
        >
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/70 dark:text-emerald-300">
            ✓
          </span>
          <p className="min-w-0 flex-1 whitespace-pre-wrap break-words leading-5">
            {item.message}
          </p>
          <button
            type="button"
            aria-label="Tutup notifikasi"
            onClick={() =>
              setItems((current) => current.filter((x) => x.id !== item.id))
            }
            className="rounded-lg px-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
