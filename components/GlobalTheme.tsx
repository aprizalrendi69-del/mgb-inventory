"use client";
import { useEffect, type ReactNode } from "react";
import { isTheme } from "@/lib/erp-theme";

export default function GlobalTheme({ children }: { children: ReactNode }) {
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const syncAppearance = () => {
      let mode: string | null = null;
      try { mode = localStorage.getItem("mgb-home-theme"); } catch { /* storage unavailable */ }
      const dark = mode === "dark" || (mode !== "light" && media.matches);
      root.dataset.theme = dark ? "dark" : "light";
      root.classList.toggle("dark", dark);
      root.classList.toggle("light", !dark);
      root.style.colorScheme = dark ? "dark" : "light";
    };
    syncAppearance();
    media.addEventListener("change", syncAppearance);
    window.addEventListener("storage", syncAppearance);
    window.addEventListener("mgb-appearance-updated", syncAppearance);
    window.addEventListener("focus", syncAppearance);
    let alive = true;
    let busy = false;
    const sync = async () => {
      if (busy) return;
      busy = true;
      try {
        const r = await fetch("/api/settings/global-theme", { cache: "no-store" });
        if (!r.ok) return;
        const data = await r.json();
        if (alive && isTheme(data.theme)) root.dataset.erpTheme = data.theme;
      } catch { /* keep last applied theme while offline */ }
      finally { busy = false; }
    };
    root.dataset.erpTheme ||= "odoo";
    void sync();
    const timer = window.setInterval(() => { if (!document.hidden && navigator.onLine) void sync(); }, 60000);
    const onVisible = () => { if (!document.hidden) { syncAppearance(); void sync(); } };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("mgb-theme-updated", onVisible);
    return () => {
      alive = false; clearInterval(timer);
      media.removeEventListener("change", syncAppearance);
      window.removeEventListener("storage", syncAppearance);
      window.removeEventListener("mgb-appearance-updated", syncAppearance);
      window.removeEventListener("focus", syncAppearance);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("mgb-theme-updated", onVisible);
    };
  }, []);
  return children;
}
