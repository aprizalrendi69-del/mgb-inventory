"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function UserActivityTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname) return;
    let alive = true;
    const send = (event: "navigate" | "heartbeat") => {
      if (!alive) return;
      fetch("/api/user-monitoring/activity", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page: pathname, title: document.title || pathname, event }),
        keepalive: true,
      }).catch(() => {});
    };

    send("navigate");
    const timer = window.setInterval(() => send("heartbeat"), 15000);
    const onVisible = () => {
      if (document.visibilityState === "visible") send("heartbeat");
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname]);

  return null;
}
