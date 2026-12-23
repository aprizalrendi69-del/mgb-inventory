
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LogOut, Search, UserRound, X, ChevronDown,
  Moon, Sun, Monitor, Clock3, LayoutGrid,
  ArrowUpRight, Building2, Sparkles, ShieldCheck,
} from "lucide-react";

type User = {
  fullname?: string;
  username?: string;
  role?: string;
  outlet?: { name?: string } | null;
};

type LauncherKind =
  | "dashboard"
  | "discuss"
  | "pesan"
  | "meeting"
  | "settings"
  | "manufacture"
  | "pos";

type App = {
  title: string;
  href: string;
  kind: LauncherKind;
};

type ThemeMode = "light" | "dark" | "system";

const colors = {
  background: "var(--erp-wall-base)",
  wallOne: "var(--erp-wall-one)",
  wallTwo: "var(--erp-wall-two)",
  wallThree: "var(--erp-wall-three)",
  text: "var(--erp-text)",
  muted: "var(--erp-muted)",
  iconBackground: "var(--erp-panel)",
  iconHover: "var(--erp-hover)",
  border: "var(--erp-line)",
  menu: "var(--erp-panel)",
  hover: "var(--erp-hover)",
  input: "var(--erp-panel)",
  toolbar: "var(--erp-toolbar)",
  accent: "var(--erp-accent)",
};

// ======================================================
// ICON APLIKASI — DESAIN ASLI
// ======================================================

function AppIcon({ kind }: { kind: LauncherKind }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className="h-[64px] w-[64px] sm:h-[72px] sm:w-[72px]"
      aria-hidden="true"
    >
      {kind === "discuss" && (
        <>
          <path d="M5 37C5 19 17 6 33 6c15 0 26 11 26 26S47 57 31 57H5Z" fill="#f28c00"/>
          <path d="M5 37C5 22 13 12 23 8c10 6 15 15 15 25 0 10-4 18-10 24H5Z" fill="#e94e18"/>
          <path d="M23 8c10 6 15 15 15 25 0 10-4 18-10 24H5V37C5 23 12 13 23 8Z" fill="#ed6c0a"/>
        </>
      )}

      {kind === "dashboard" && (
        <>
          <rect x="5" y="6" width="23" height="22" rx="2" fill="var(--erp-legacy-925084)"/>
          <rect x="33" y="6" width="26" height="9" rx="2" fill="#ed6570"/>
          <rect x="33" y="19" width="26" height="9" rx="2" fill="#d6445b"/>
          <rect x="5" y="33" width="14" height="25" rx="2" fill="#eb9d2d"/>
          <rect x="24" y="33" width="14" height="25" rx="2" fill="#27a6b3"/>
          <rect x="43" y="33" width="16" height="25" rx="2" fill="#32b9a2"/>
        </>
      )}

      {kind === "pesan" && (
        <>
          <path d="M5 15h54v35H5Z" fill="#36bca9"/>
          <path d="m5 15 27 22 27-22Z" fill="#197e83"/>
          <path d="m5 50 19-19 8 6 8-6 19 19Z" fill="#248c91"/>
          <path d="m5 15 27 22 27-22-27 15Z" fill="#6ed4be"/>
        </>
      )}

      {kind === "meeting" && (
        <>
          <rect x="5" y="13" width="39" height="38" rx="8" fill="#3287bd"/>
          <path d="m42 25 17-10v34L42 39Z" fill="#16618d"/>
          <circle cx="24" cy="32" r="12" fill="#a4d8e8"/>
          <path d="m21 24 12 8-12 8Z" fill="#2477a7"/>
        </>
      )}

      {kind === "settings" && (
        <>
          <path d="m26 4 12 0 2 9 8 4 8-4 6 11-7 6v8l7 6-6 11-9-4-7 4-2 8H26l-2-8-8-4-8 4-6-11 7-6v-8l-7-6 6-11 8 4 8-4Z" fill="var(--erp-legacy-71527e)"/>
          <circle cx="32" cy="34" r="15" fill="var(--erp-legacy-a78bb4)"/>
          <circle cx="32" cy="34" r="8" fill="#f8f6fa"/>
        </>
      )}

      {kind === "manufacture" && (
        <>
          <path d="M5 29 23 19v11l17-11v11l19-11v37H5Z" fill="#e97b29"/>
          <path d="M5 40 23 30v11l17-11v11l19-11v26H5Z" fill="var(--erp-legacy-a4486d)"/>
          <path d="M43 5h11l3 16-14 7Z" fill="#e4a02a"/>
          <path d="M12 44h9v9h-9Zm17 0h9v9h-9Zm17 0h9v9h-9Z" fill="#f9cf83"/>
        </>
      )}

      {kind === "pos" && (
        <>
          <path d="M8 24h48v34H8Z" fill="#e6a62c"/>
          <path d="M5 19 12 7h40l7 12v9H5Z" fill="var(--erp-legacy-794b85)"/>
          <path d="M12 7h10l-4 21H5Zm20 0h10l5 21H31Z" fill="#e35d68"/>
          <path d="M17 36h13v22H17Zm19 0h13v12H36Z" fill="#fff1d7"/>
        </>
      )}
    </svg>
  );
}

// ======================================================
// BACKGROUND GEOMETRIS + ANIMASI GARIS DIAGONAL
// ======================================================

function PremiumBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Background geometris asli */}
      <svg
        viewBox="0 0 1600 1000"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id="odooHomeWall" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={colors.wallOne}/>
            <stop offset="100%" stopColor={colors.wallTwo}/>
          </linearGradient>

          <pattern
            id="mgbHomeDots"
            width="18"
            height="18"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="2" cy="2" r="1.4" fill={colors.accent}/>
          </pattern>

          <linearGradient id="mgbHomeFade" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="white" stopOpacity="0"/>
            <stop offset="100%" stopColor="white" stopOpacity="1"/>
          </linearGradient>

          <mask id="mgbHomeDotMask">
            <rect width="1600" height="1000" fill="url(#mgbHomeFade)"/>
          </mask>
        </defs>

        <path d="M0 0h1600v1000H0Z" fill="url(#odooHomeWall)"/>
        <path d="M0 0h1150L150 1000H0Z" fill={colors.wallOne} opacity=".55"/>
        <path d="M1150 0h450v200L800 1000H150Z" fill={colors.background} opacity=".55"/>
        <path d="M1600 200v800H800Z" fill={colors.wallThree} opacity=".55"/>

        <g opacity=".14" mask="url(#mgbHomeDotMask)">
          <path d="M1100 580H1600V1000H900Z" fill="url(#mgbHomeDots)"/>
        </g>

        <g
          fill="none"
          stroke={colors.accent}
          strokeWidth="1.5"
          opacity=".13"
        >
          <path d="M0 735 265 470 420 625 45 1000"/>
          <path d="M0 775 265 510 380 625 5 1000"/>
          <path d="M1250 0 1450 200 1600 50"/>
          <path d="M1290 0 1450 160 1600 10"/>
        </g>

        <g fill={colors.accent} opacity=".07">
          <path d="M0 850 150 700 210 760 0 970Z"/>
          <path d="M1450 0 1600 0 1600 150Z"/>
        </g>
      </svg>

      {/* GARIS BERGERAK DARI ATAS KE BAWAH */}
      <svg
        viewBox="0 0 1600 1000"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <g className="mgb-line-down mgb-line-down-one">
          <path
            d="M-500 -500 L-120 -120 L30 -270 L420 120"
            fill="none"
            stroke={colors.accent}
            strokeWidth="2.5"
            strokeLinejoin="round"
            opacity=".45"
          />
          <path
            d="M-500 -480 L-120 -100 L30 -250 L420 140"
            fill="none"
            stroke={colors.accent}
            strokeWidth="1.2"
            opacity=".25"
          />
          <circle cx="420" cy="120" r="4" fill={colors.accent} opacity=".65"/>
        </g>

        <g className="mgb-line-down mgb-line-down-two">
          <path
            d="M350 -400 L650 -100 L760 -210 L1100 130"
            fill="none"
            stroke={colors.accent}
            strokeWidth="2"
            opacity=".30"
          />
          <circle cx="1100" cy="130" r="3.5" fill={colors.accent} opacity=".5"/>
        </g>

        <g className="mgb-line-down mgb-line-down-three">
          <path
            d="M1000 -450 L1350 -100 L1450 -200 L1850 200"
            fill="none"
            stroke={colors.accent}
            strokeWidth="2"
            opacity=".35"
          />
        </g>
      </svg>

      {/* GARIS BERGERAK DARI BAWAH KE ATAS */}
      <svg
        viewBox="0 0 1600 1000"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <g className="mgb-line-up mgb-line-up-one">
          <path
            d="M-400 1100 L-100 800 L30 930 L400 560"
            fill="none"
            stroke={colors.accent}
            strokeWidth="2.5"
            strokeLinejoin="round"
            opacity=".45"
          />
          <path
            d="M-400 1120 L-100 820 L30 950 L400 580"
            fill="none"
            stroke={colors.accent}
            strokeWidth="1.2"
            opacity=".25"
          />
          <circle cx="400" cy="560" r="4" fill={colors.accent} opacity=".65"/>
        </g>

        <g className="mgb-line-up mgb-line-up-two">
          <path
            d="M350 1350 L700 1000 L810 1110 L1150 770"
            fill="none"
            stroke={colors.accent}
            strokeWidth="2"
            opacity=".35"
          />
          <circle cx="1150" cy="770" r="3.5" fill={colors.accent} opacity=".5"/>
        </g>

        <g className="mgb-line-up mgb-line-up-three">
          <path
            d="M1100 1450 L1450 1100 L1550 1200 L1900 850"
            fill="none"
            stroke={colors.accent}
            strokeWidth="2"
            opacity=".35"
          />
        </g>
      </svg>
    </div>
  );
}

// ======================================================
// LOGO PORTAL
// ======================================================

function PortalLogo() {
  return (
    <svg viewBox="0 0 40 40" className="h-9 w-9" aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="10" fill={colors.accent}/>
      <path d="M8 23 20 8l12 15-12-6Z" fill="#fff" opacity=".95"/>
      <path d="m8 25 12-6 12 6-12 8Z" fill="#fff" opacity=".72"/>
    </svg>
  );
}

// ======================================================
// HOME PAGE
// ======================================================

export default function HomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [accountOpen, setAccountOpen] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>("system");
  const [isDark, setIsDark] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [now, setNow] = useState<Date | null>(null);

  const accountRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    let active = true;

    async function loadUser() {
      try {
        const response = await fetch("/api/me", {
          cache: "no-store",
        });

        if (!response.ok) {
          if (active) router.replace("/login");
          return;
        }

        const data = await response.json();

        if (active) setUser(data.user || null);
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadUser();

    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem("mgb-home-theme");

      if (
        savedTheme === "light" ||
        savedTheme === "dark" ||
        savedTheme === "system"
      ) {
        setThemeMode(savedTheme);
      }
    } catch {
      // Storage tidak tersedia.
    }
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");

    function updateTheme() {
      setIsDark(
        themeMode === "dark" ||
        (themeMode === "system" && media.matches)
      );
    }

    updateTheme();
    media.addEventListener("change", updateTheme);

    return () => media.removeEventListener("change", updateTheme);
  }, [themeMode]);

  function changeTheme(mode: ThemeMode) {
    setThemeMode(mode);

    try {
      localStorage.setItem("mgb-home-theme", mode);
    } catch {
      // Storage tidak tersedia.
    }

    window.dispatchEvent(new Event("mgb-appearance-updated"));
  }

  useEffect(() => {
    const update = () => setNow(new Date());

    update();

    // Jam hanya menampilkan menit, tidak perlu render setiap detik.
    const timer = window.setInterval(update, 60000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    function outside(event: MouseEvent) {
      if (
        accountRef.current &&
        !accountRef.current.contains(event.target as Node)
      ) {
        setAccountOpen(false);
      }
    }

    function keyboard(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setAccountOpen(false);
        setSearchOpen(false);
        setQuery("");
      }
    }

    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", keyboard);

    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", keyboard);
    };
  }, []);

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  const role = String(user?.role || "").toUpperCase();
  const apps: App[] = [];

  if (role) {
    if (role === "STAFF_OUTLET") {
      apps.push({
        title: "Manufacture",
        href: "/manufacture",
        kind: "manufacture",
      });
    } else if (role === "KASIR") {
      apps.push({
        title: "POS",
        href: "/outlet/pos",
        kind: "pos",
      });
    } else if (role === "OUTLET_ADMIN" || role === "ADMIN_OUTLET") {
      apps.push({
        title: "Dashboard",
        href: "/outlet/dashboard",
        kind: "dashboard",
      });
    } else if (role === "FINANCE") {
      apps.push({
        title: "Dashboard",
        href: "/finance/dashboard",
        kind: "dashboard",
      });
    } else {
      apps.push({
        title: "Dashboard",
        href: "/dashboard",
        kind: "dashboard",
      });
    }

    apps.push(
      { title: "Discuss", href: "/discuss", kind: "discuss" },
      { title: "Pesan", href: "/pesan", kind: "pesan" },
      { title: "Meeting", href: "/meeting", kind: "meeting" }
    );

    if (["ADMIN", "ADMIN_PUSAT"].includes(role)) {
      apps.push({
        title: "Pengaturan",
        href: "/pengaturan",
        kind: "settings",
      });
    }
  }

  useEffect(() => {
    try {
      const stored = JSON.parse(
        localStorage.getItem("mgb-home-recent") || "[]"
      );

      if (Array.isArray(stored)) {
        setRecent(stored.filter((v): v is string => typeof v === "string"));
      }
    } catch {
      // Storage tidak tersedia.
    }
  }, []);

  function rememberApp(href: string) {
    const next = [
      href,
      ...recent.filter(item => item !== href),
    ].slice(0, 4);

    setRecent(next);

    try {
      localStorage.setItem("mgb-home-recent", JSON.stringify(next));
    } catch {
      // Storage tidak tersedia.
    }
  }

  const recentApps = recent.flatMap(href => {
    const app = apps.find(item => item.href === href);
    return app ? [app] : [];
  });

  const filteredApps = apps.filter(app =>
    app.title.toLowerCase().includes(query.trim().toLowerCase())
  );

  async function logout() {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } catch {
      setLoggingOut(false);
    }
  }

  const displayName = user?.fullname || user?.username || "Pengguna";

  const dateLabel = now?.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });

  const timeLabel = now?.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });

  const jakartaHour = now
    ? Number(now.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        hourCycle: "h23",
        timeZone: "Asia/Jakarta",
      }))
    : 12;

  const greeting =
    jakartaHour < 11 ? "Selamat pagi" :
    jakartaHour < 15 ? "Selamat siang" :
    jakartaHour < 18 ? "Selamat sore" :
    "Selamat malam";

  return (
    <main
      className="mgb-home relative isolate flex min-h-[100dvh] w-full flex-col overflow-x-hidden transition-colors duration-300"
      style={{
        backgroundColor: colors.background,
        color: colors.text,
        colorScheme: isDark ? "dark" : "light",
      }}
    >
      {/* ==============================================
          CSS ANIMASI DIAGONAL
          Bergerak otomatis tanpa JavaScript animation loop.
      ============================================== */}

      <style jsx global>{`
        @keyframes mgbDiagonalDown {
          0% {
            transform: translate3d(-18%, -25%, 0);
            opacity: 0;
          }
          12% {
            opacity: 1;
          }
          85% {
            opacity: 1;
          }
          100% {
            transform: translate3d(75%, 115%, 0);
            opacity: 0;
          }
        }

        @keyframes mgbDiagonalUp {
          0% {
            transform: translate3d(20%, 25%, 0);
            opacity: 0;
          }
          12% {
            opacity: 1;
          }
          85% {
            opacity: 1;
          }
          100% {
            transform: translate3d(-70%, -110%, 0);
            opacity: 0;
          }
        }

        .mgb-home .mgb-line-down {
          animation-name: mgbDiagonalDown;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
          transform-box: view-box;
          will-change: transform, opacity;
          pointer-events: none;
        }

        .mgb-home .mgb-line-up {
          animation-name: mgbDiagonalUp;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
          transform-box: view-box;
          will-change: transform, opacity;
          pointer-events: none;
        }

        .mgb-home .mgb-line-down-one {
          animation-duration: 12s;
          animation-delay: -4s;
        }

        .mgb-home .mgb-line-down-two {
          animation-duration: 17s;
          animation-delay: -9s;
        }

        .mgb-home .mgb-line-down-three {
          animation-duration: 14s;
          animation-delay: -6s;
        }

        .mgb-home .mgb-line-up-one {
          animation-duration: 13s;
          animation-delay: -7s;
        }

        .mgb-home .mgb-line-up-two {
          animation-duration: 18s;
          animation-delay: -3s;
        }

        .mgb-home .mgb-line-up-three {
          animation-duration: 15s;
          animation-delay: -10s;
        }

        @keyframes mgbHomeFadeUp {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .mgb-home .mgb-home-intro {
          animation: mgbHomeFadeUp 450ms ease-out both;
        }

        .mgb-home .mgb-home-launcher {
          animation: mgbHomeFadeUp 400ms ease-out both;
        }

        .mgb-home .mgb-home-panel {
          animation: mgbHomeFadeUp 500ms ease-out both;
          animation-delay: 150ms;
        }

        .mgb-home .mgb-home-account {
          animation: mgbHomeFadeUp 150ms ease-out both;
        }

        .mgb-home .mgb-home-app-tile {
          position: relative;
          overflow: hidden;
        }

        .mgb-home .mgb-home-app-tile::after {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: inherit;
          pointer-events: none;
          background: linear-gradient(
            135deg,
            rgba(255, 255, 255, .18),
            transparent 48%
          );
          opacity: 0;
          transition: opacity 180ms ease;
        }

        .mgb-home .mgb-home-app-link:hover .mgb-home-app-tile::after {
          opacity: 1;
        }

        @media (prefers-reduced-motion: reduce) {
          .mgb-home .mgb-line-down,
          .mgb-home .mgb-line-up {
            animation: none !important;
            opacity: .6;
            will-change: auto;
          }

          .mgb-home .mgb-home-intro,
          .mgb-home .mgb-home-launcher,
          .mgb-home .mgb-home-panel,
          .mgb-home .mgb-home-account {
            animation: none !important;
          }
        }
      `}</style>

      <PremiumBackground/>

      {/* BRAND HEADER */}
      <header
        className="absolute left-4 top-3 z-20 flex items-center gap-2.5 sm:left-6 sm:top-4"
        style={{ color: colors.toolbar }}
      >
        <PortalLogo/>

        <div className="hidden sm:block">
          <p className="text-sm font-semibold leading-4">MGB ERP</p>
          <p className="mt-0.5 text-[10px] tracking-wide" style={{ color: colors.muted }}>
            Enterprise Portal
          </p>
        </div>
      </header>

      {/* SEARCH & ACCOUNT */}
      <div className="absolute right-4 top-3 z-30 flex items-center gap-2 sm:right-6 sm:top-4">
        <button
          type="button"
          aria-label="Cari aplikasi"
          title="Cari aplikasi"
          onClick={() => {
            setSearchOpen(!searchOpen);
            setQuery("");
            setAccountOpen(false);
          }}
          className="flex h-10 w-10 items-center justify-center rounded-lg transition-colors"
          style={{ color: colors.toolbar }}
          onMouseEnter={e => { e.currentTarget.style.backgroundColor = colors.hover; }}
          onMouseLeave={e => { e.currentTarget.style.backgroundColor = "transparent"; }}
        >
          {searchOpen ? <X size={21}/> : <Search size={21}/>}
        </button>

        <div ref={accountRef} className="relative">
          <button
            type="button"
            aria-label="Menu akun"
            aria-expanded={accountOpen}
            onClick={() => {
              setAccountOpen(!accountOpen);
              setSearchOpen(false);
              setQuery("");
            }}
            className="flex h-10 items-center justify-center gap-1 rounded-lg px-2 transition-colors"
            style={{ color: colors.toolbar }}
            onMouseEnter={e => { e.currentTarget.style.backgroundColor = colors.hover; }}
            onMouseLeave={e => { e.currentTarget.style.backgroundColor = "transparent"; }}
          >
            <UserRound size={22}/>
            <ChevronDown size={13}/>
          </button>

          {accountOpen && (
            <div
              className="mgb-home-account absolute right-0 top-full mt-2 w-64 overflow-hidden rounded-xl border p-2 shadow-xl"
              style={{ backgroundColor: colors.menu, borderColor: colors.border }}
            >
              <div className="border-b px-3 py-3" style={{ borderColor: colors.border }}>
                <p className="text-sm font-semibold">{displayName}</p>
                <p className="mt-1 text-xs" style={{ color: colors.muted }}>{role}</p>

                {user?.outlet?.name && (
                  <p className="mt-1 text-xs" style={{ color: colors.muted }}>
                    {user.outlet.name}
                  </p>
                )}
              </div>

              <div className="px-2 py-3">
                <p className="mb-2 text-xs font-medium" style={{ color: colors.muted }}>
                  Tampilan
                </p>

                <div className="grid grid-cols-3 gap-1">
                  {([
                    { mode: "light", label: "Terang", icon: Sun },
                    { mode: "dark", label: "Gelap", icon: Moon },
                    { mode: "system", label: "Sistem", icon: Monitor },
                  ] as const).map(({ mode, label, icon: Icon }) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => changeTheme(mode)}
                      className="flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-xs transition-colors"
                      style={{
                        backgroundColor: themeMode === mode ? colors.hover : "transparent",
                        borderColor: themeMode === mode ? colors.accent : colors.border,
                      }}
                    >
                      <Icon size={17}/>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={logout}
                disabled={loggingOut}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors disabled:opacity-50"
                style={{ color: colors.text }}
                onMouseEnter={e => { e.currentTarget.style.backgroundColor = colors.hover; }}
                onMouseLeave={e => { e.currentTarget.style.backgroundColor = "transparent"; }}
              >
                <LogOut size={17}/>
                {loggingOut ? "Keluar..." : "Keluar"}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* MAIN LAUNCHER */}
      <section className="flex min-h-[100dvh] w-full flex-1 items-center justify-center px-5 py-24 sm:px-8">
        <div className="w-full max-w-[960px]">
          {loading ? (
            <div
              role="status"
              aria-label="Memuat aplikasi"
              className="mx-auto h-10 w-10 animate-spin rounded-full border-[3px]"
              style={{ borderColor: colors.border, borderTopColor: colors.accent }}
            />
          ) : (
            <>
              {/* WELCOME */}
              <div className="mgb-home-intro mb-9 text-center sm:mb-12">
                <div
                  className="mb-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] sm:text-[11px]"
                  style={{
                    borderColor: colors.border,
                    color: colors.muted,
                    backgroundColor: colors.iconBackground,
                  }}
                >
                  <Sparkles size={12} style={{ color: colors.accent }}/>
                  Enterprise Management Portal
                </div>

                <p className="text-lg font-semibold sm:text-xl" style={{ color: colors.text }}>
                  {greeting}, {displayName}
                </p>

                <p className="mt-1 text-xs sm:text-sm" style={{ color: colors.muted }}>
                  Selamat datang di MGB ERP. Pilih aplikasi untuk melanjutkan.
                </p>

                <div
                  aria-hidden="true"
                  className="mx-auto mt-3 flex w-12 items-center gap-1"
                >
                  <span className="h-0.5 flex-1 rounded-full" style={{ backgroundColor: colors.accent, opacity: .65 }}/>
                  <span className="h-1 w-1 rounded-full" style={{ backgroundColor: colors.accent }}/>
                  <span className="h-0.5 flex-1 rounded-full" style={{ backgroundColor: colors.accent, opacity: .35 }}/>
                </div>
              </div>

              {/* SEARCH */}
              {searchOpen && (
                <div
                  className="mgb-home-intro mx-auto mb-10 flex w-full max-w-[420px] items-center gap-3 rounded-xl border px-4 py-3 shadow-sm"
                  style={{ backgroundColor: colors.input, borderColor: colors.border }}
                >
                  <Search size={20} style={{ color: colors.muted }}/>

                  <input
                    ref={searchRef}
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Cari aplikasi..."
                    aria-label="Cari aplikasi"
                    className="w-full bg-transparent text-base outline-none"
                    style={{ color: colors.text }}
                  />

                  {query && (
                    <button type="button" aria-label="Hapus pencarian" onClick={() => setQuery("")}>
                      <X size={18}/>
                    </button>
                  )}
                </div>
              )}

              {/* LAUNCHER APLIKASI */}
              <div className="mx-auto grid w-full grid-cols-3 justify-items-center gap-x-5 gap-y-10 sm:gap-x-8 md:flex md:flex-wrap md:items-start md:justify-center md:gap-x-10 md:gap-y-12 lg:gap-x-12">
                {filteredApps.map((app, index) => (
                  <Link
                    key={app.href}
                    href={app.href}
                    prefetch={false}
                    onClick={() => rememberApp(app.href)}
                    className="mgb-home-launcher mgb-home-app-link group flex min-w-0 flex-col items-center gap-3 text-center outline-offset-8 focus-visible:outline-2 md:w-[116px]"
                    style={{
                      outlineColor: colors.accent,
                      animationDelay: `${index * 65}ms`,
                    }}
                  >
                    <span
                      className="mgb-home-app-tile flex h-[80px] w-[80px] items-center justify-center rounded-[8px] border shadow-[0_2px_5px_rgba(45,39,60,0.12)] transition-all duration-200 ease-out group-hover:-translate-y-1 group-hover:shadow-[0_6px_16px_rgba(45,39,60,0.20)] sm:h-[96px] sm:w-[96px] sm:rounded-[10px]"
                      style={{
                        backgroundColor: colors.iconBackground,
                        borderColor: colors.border,
                      }}
                      onMouseEnter={e => {
                        e.currentTarget.style.backgroundColor = colors.iconHover;
                        e.currentTarget.style.borderColor = colors.accent;
                      }}
                      onMouseLeave={e => {
                        e.currentTarget.style.backgroundColor = colors.iconBackground;
                        e.currentTarget.style.borderColor = colors.border;
                      }}
                    >
                      <AppIcon kind={app.kind}/>
                    </span>

                    <span
                      className="max-w-full truncate px-1 text-[13px] font-medium leading-5 sm:text-[15px]"
                      style={{ color: colors.text }}
                    >
                      {app.title}
                    </span>
                  </Link>
                ))}
              </div>

              {filteredApps.length === 0 && (
                <p className="mt-8 text-center text-sm" style={{ color: colors.muted }}>
                  Aplikasi tidak ditemukan.
                </p>
              )}

              {/* WORKSPACE & RECENT */}
              {!searchOpen && (
                <div className="mgb-home-panel mx-auto mt-12 w-full max-w-[680px] sm:mt-16">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div
                      className="rounded-xl border p-4"
                      style={{
                        borderColor: colors.border,
                        backgroundColor: colors.iconBackground,
                      }}
                    >
                      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                        <Clock3 size={16} style={{ color: colors.accent }}/>
                        Akses terakhir
                      </div>

                      {recentApps.length ? (
                        <div className="flex flex-wrap gap-2">
                          {recentApps.map(app => (
                            <Link
                              key={app.href}
                              href={app.href}
                              prefetch={false}
                              onClick={() => rememberApp(app.href)}
                              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition-opacity hover:opacity-70"
                              style={{ borderColor: colors.border }}
                            >
                              {app.title}
                              <ArrowUpRight size={12}/>
                            </Link>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs leading-5" style={{ color: colors.muted }}>
                          Aplikasi yang Anda buka akan muncul di sini.
                        </p>
                      )}
                    </div>

                    <div
                      className="rounded-xl border p-4"
                      style={{
                        borderColor: colors.border,
                        backgroundColor: colors.iconBackground,
                      }}
                    >
                      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                        <Building2 size={16} style={{ color: colors.accent }}/>
                        Workspace
                      </div>

                      <p className="text-sm font-medium">
                        {user?.outlet?.name || "Kantor Pusat"}
                      </p>

                      <p className="mt-1 flex items-center gap-1.5 text-xs" style={{ color: colors.muted }}>
                        <LayoutGrid size={13}/>
                        {apps.length} aplikasi tersedia · {role.replace(/_/g, " ")}
                      </p>
                    </div>
                  </div>

                  <div
                    className="mt-5 flex items-center justify-center gap-1.5 text-[11px]"
                    style={{ color: colors.muted }}
                  >
                    <ShieldCheck size={13} style={{ color: colors.accent }}/>
                    <span>Akses aplikasi berdasarkan hak akses pengguna</span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* FOOTER */}
      <footer
        className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 px-5 pb-5 text-[11px] sm:px-6 sm:pb-6 sm:text-xs"
        style={{ color: colors.muted }}
      >
        <div className="flex items-center gap-2">
          <span>PT. Mitra Garam Bogatama</span>

          <span
            className="hidden h-1 w-1 rounded-full sm:inline-block"
            style={{ backgroundColor: colors.accent, opacity: .7 }}
          />

          <span className="hidden sm:inline">Enterprise Resource Planning</span>
        </div>

        {now && (
          <span className="tabular-nums">
            {dateLabel} · {timeLabel} WIB
          </span>
        )}
      </footer>
    </main>
  );
}
