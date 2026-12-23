"use client";

import Sidebar, { canAccessMenuPath } from "@/components/Sidebar";
import Header from "@/components/Header";
import GlobalChat from "@/components/GlobalChat";
import Loading from "@/components/loading";
import UserActivityTracker from "@/components/UserActivityTracker";
import OnlineHeartbeat from "@/components/OnlineHeartbeat";
import GlobalDialogHost from "@/components/GlobalDialogHost";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

import {
  ArrowLeft,
  Home,
  MessageCircle,
  MessagesSquare,
  Video,
  Settings2,
} from "lucide-react";

type CurrentUser = {
  id?: number | string;
  role?: string;
  outletId?: number | string | null;
  [key: string]: any;
};

export default function ERPLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();

  // =====================================================
  // ROUTE CONFIGURATION
  // =====================================================

  const standalonePaths = [
    "/discuss",
    "/pesan",
    "/meeting",
    "/pengaturan",
  ];

  const hideHeader = standalonePaths.some(
    (path) =>
      pathname === path ||
      pathname.startsWith(`${path}/`)
  );

  const isPesan =
    pathname === "/pesan" ||
    pathname.startsWith("/pesan/");

  const isMeeting =
    pathname === "/meeting" ||
    pathname.startsWith("/meeting/");

  const isDiscuss =
    pathname === "/discuss" ||
    pathname.startsWith("/discuss/");

  const isPengaturan =
    pathname === "/pengaturan" ||
    pathname.startsWith("/pengaturan/");

  const isHome = pathname === "/home";

  const hideSidebar = isPesan;

  // =====================================================
  // WORKSPACE CONFIGURATION
  // =====================================================

  const workspace = isPesan
    ? {
        title: "Pesan",
        subtitle: "Global Chat",
        icon: MessageCircle,
      }
    : isMeeting
      ? {
          title: "Meeting",
          subtitle: "Meeting Workspace",
          icon: Video,
        }
      : isDiscuss
        ? {
            title: "Discuss",
            subtitle: "Discussion Workspace",
            icon: MessagesSquare,
          }
        : isPengaturan
          ? {
              title: "Pengaturan",
              subtitle: "System Settings",
              icon: Settings2,
            }
          : {
              title: "Workspace",
              subtitle: "MGB ERP",
              icon: Home,
            };

  const WorkspaceIcon = workspace.icon;

  // =====================================================
  // APPLICATION STATE
  // =====================================================

  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [accessChecking, setAccessChecking] = useState(true);

  const [wallTheme, setWallTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => {
      let mode: string | null = null;
      try { mode = localStorage.getItem("mgb-home-theme"); } catch { /* storage unavailable */ }
      setWallTheme(mode === "dark" || (mode !== "light" && media.matches) ? "dark" : "light");
    };
    sync();
    media.addEventListener("change", sync);
    window.addEventListener("storage", sync);
    window.addEventListener("focus", sync);
    return () => {
      media.removeEventListener("change", sync);
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);

  // =====================================================
  // LOAD CURRENT USER
  // =====================================================

  useEffect(() => {
    let active = true;

    async function loadUser() {
      try {
        setLoading(true);

        const res = await fetch("/api/me", {
          cache: "no-store",
        });

        const data = await res.json();

        if (!active) return;

        if (!res.ok || !data.success || !data.user) {
          router.replace("/login");
          return;
        }

        setUser(data.user);
      } catch (error) {
        console.error("Gagal mengambil data user:", error);

        if (active) {
          router.replace("/login");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadUser();

    return () => {
      active = false;
    };
  }, [router]);

  // =====================================================
  // ROLE ACCESS CONTROL
  // =====================================================

  useEffect(() => {
    if (!user) {
      setAccessChecking(false);
      return;
    }

    setAccessChecking(true);

    const role = String(user.role || "")
      .trim()
      .toUpperCase();

    // GLOBAL PAGES

    if (
      [
        "/home",
        "/pesan",
        "/discuss",
        "/meeting",
      ].includes(pathname)
    ) {
      setAccessChecking(false);
      return;
    }

    // STAFF OUTLET

    if (role === "STAFF_OUTLET") {
      const isStatus =
        pathname === "/status" ||
        pathname.startsWith("/status/");

      const isManufacture = canAccessMenuPath(
        role,
        pathname
      );

      if (!isStatus && !isManufacture) {
        router.replace("/manufacture");
        return;
      }

      setAccessChecking(false);
      return;
    }

    // FINANCE

    if (role === "FINANCE") {
      const allowed = canAccessMenuPath(role, pathname);

      if (!allowed) {
        router.replace("/finance/dashboard");
        return;
      }

      setAccessChecking(false);
      return;
    }

    // OUTLET ADMIN

    if (role === "OUTLET_ADMIN") {
      const allowed = canAccessMenuPath(role, pathname);

      if (!allowed) {
        router.replace("/outlet/dashboard");
        return;
      }

      setAccessChecking(false);
      return;
    }

    setAccessChecking(false);
  }, [user, pathname, router]);

  // =====================================================
  // GLOBAL MODAL DETECTION
  // =====================================================

  useEffect(() => {
    if (typeof document === "undefined") return;

    const syncModalState = () => {
      setModalOpen(
        document.body.dataset.modalOpen === "true"
      );
    };

    syncModalState();

    const observer = new MutationObserver(syncModalState);

    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["data-modal-open"],
    });

    return () => {
      observer.disconnect();
    };
  }, []);

  // =====================================================
  // CLOSE SIDEBAR
  // =====================================================

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (modalOpen) {
      setSidebarOpen(false);
    }
  }, [modalOpen]);

  // =====================================================
  // BODY SCROLL LOCK
  // =====================================================

  useEffect(() => {
    if (typeof document === "undefined") return;

    const previousOverflow = document.body.style.overflow;

    if (modalOpen || sidebarOpen || isPesan) {
      document.body.style.overflow = "hidden";
    }

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [modalOpen, sidebarOpen, isPesan]);

  // =====================================================
  // LOADING SCREEN
  // ORIGINAL THEME COLORS
  // =====================================================

  if (loading || accessChecking) {
    return (
      <div
        className="
          relative flex min-h-[100dvh]
          items-center justify-center
          overflow-hidden
          bg-slate-50 text-slate-900
          dark:bg-[#080f1e] dark:text-white
        "
      >
        <div
          className="
            pointer-events-none absolute inset-0
            overflow-hidden
          "
        >
          <div
            className="
              absolute -left-32 -top-32
              h-80 w-80 rounded-full
              bg-blue-400/10 blur-[110px]
              dark:bg-blue-500/10
            "
          />

          <div
            className="
              absolute -bottom-32 -right-32
              h-80 w-80 rounded-full
              bg-emerald-400/10 blur-[110px]
              dark:bg-emerald-500/10
            "
          />
        </div>

        <div className="relative z-10 w-full max-w-md px-6">
          <div
            className="
              overflow-hidden rounded-[28px]
              border border-slate-200/80
              bg-white/90
              px-7 py-10
              shadow-2xl shadow-slate-200/40
              backdrop-blur-xl
              dark:border-slate-700/60
              dark:bg-[#111c30]/90
              dark:shadow-black/20
            "
          >
            <div className="mb-7 flex flex-col items-center">
              <div
                className="
                  flex h-16 w-16
                  items-center justify-center
                  rounded-2xl
                  border border-emerald-100
                  bg-gradient-to-br
                  from-blue-50 to-emerald-50
                  dark:border-slate-600
                  dark:from-blue-500/15
                  dark:to-emerald-500/15
                "
              >
                <div
                  className="
                    h-7 w-7 rounded-full
                    border-[3px] border-slate-200
                    border-t-emerald-600
                    animate-spin
                    dark:border-slate-600
                    dark:border-t-emerald-400
                  "
                />
              </div>

              <h2
                className="
                  mt-5 text-xl font-bold
                  tracking-tight text-slate-800
                  dark:text-white
                "
              >
                MGB ERP
              </h2>

              <p
                className="
                  mt-1 text-[10px] font-semibold
                  uppercase tracking-[0.2em]
                  text-slate-400 dark:text-slate-500
                "
              >
                Enterprise Management System
              </p>
            </div>

            <Loading text="Memuat aplikasi..." />

            <div
              className="
                mt-7 border-t border-slate-100 pt-5
                dark:border-slate-700/60
              "
            >
              <p
                className="
                  text-center text-[11px] font-medium
                  text-slate-400 dark:text-slate-500
                "
              >
                Mohon tunggu, sedang menyiapkan sistem...
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =====================================================
  // NO USER
  // =====================================================

  if (!user) {
    return null;
  }

  // =====================================================
  // HOME
  // =====================================================

  if (isHome) {
    return (
      <>
        <GlobalDialogHost />
        <OnlineHeartbeat />
        <UserActivityTracker />

        {children}

        <GlobalChat
          currentUser={user}
          launcherMode="hidden"
        />
      </>
    );
  }

  // =====================================================
  // FULLSCREEN PESAN WORKSPACE
  // Layout only — original theme preserved.
  // =====================================================

  if (isPesan) {
    return (
      <div
        className="
          relative flex h-[100dvh] w-full
          min-h-0 flex-col overflow-hidden
          bg-slate-50 text-slate-900
          dark:bg-[#080f1e] dark:text-slate-100
        "
      >
        <GlobalDialogHost />
        <OnlineHeartbeat />
        <UserActivityTracker />

        {/* COMPACT WORKSPACE NAVIGATION */}

        {!modalOpen && (
          <nav
            aria-label="Navigasi Pesan"
            className="
              relative z-[110] flex shrink-0
              items-center justify-between
              gap-3 border-b
              border-slate-200/80
              bg-white/95
              px-3 py-2
              backdrop-blur-xl
              sm:px-5
              lg:px-6
              dark:border-slate-700/60
              dark:bg-[#101b2c]/95
            "
          >
            <div
              className="
                flex min-w-0 items-center gap-3
              "
            >
              <button
                type="button"
                onClick={() => router.push("/home")}
                aria-label="Kembali ke Home"
                title="Kembali ke Home"
                className="
                  group inline-flex shrink-0
                  items-center justify-center gap-2
                  rounded-xl border
                  border-slate-200
                  bg-slate-50
                  px-3 py-2
                  text-sm font-semibold
                  text-slate-700
                  shadow-sm
                  transition-all duration-200
                  hover:bg-slate-100
                  hover:shadow-md
                  active:scale-[0.97]
                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-emerald-500
                  dark:border-slate-700
                  dark:bg-slate-800
                  dark:text-slate-200
                  dark:hover:bg-slate-700
                "
              >
                <ArrowLeft
                  size={17}
                  strokeWidth={2}
                  className="
                    transition-transform duration-200
                    group-hover:-translate-x-0.5
                  "
                />

                <span className="hidden sm:inline">
                  Home
                </span>
              </button>

              <div
                className="
                  h-8 w-px shrink-0
                  bg-slate-200 dark:bg-slate-700
                "
              />

              <div
                className="
                  flex min-w-0 items-center gap-3
                "
              >
                <div
                  className="
                    flex h-10 w-10 shrink-0
                    items-center justify-center
                    rounded-xl
                    border border-emerald-200
                    bg-emerald-50
                    text-emerald-700
                    dark:border-emerald-500/25
                    dark:bg-emerald-500/10
                    dark:text-emerald-300
                  "
                >
                  <MessageCircle
                    size={21}
                    strokeWidth={1.8}
                  />
                </div>

                <div className="min-w-0">
                  <h1
                    className="
                      truncate text-base font-bold
                      leading-tight tracking-tight
                      text-slate-800
                      dark:text-slate-100
                    "
                  >
                    Pesan
                  </h1>

                  <p
                    className="
                      mt-0.5 text-[11px]
                      font-medium text-slate-500
                      dark:text-slate-400
                    "
                  >
                    Global Chat
                  </p>
                </div>
              </div>
            </div>

            <div
              className="
                hidden items-center gap-2
                rounded-full border
                border-slate-200
                bg-slate-50
                px-3 py-1.5
                text-xs font-medium
                text-slate-600
                md:flex
                dark:border-slate-700
                dark:bg-slate-800
                dark:text-slate-300
              "
            >
              <Home size={14} strokeWidth={1.8} />
              MGB Workspace
            </div>
          </nav>
        )}

        {/* FULLSCREEN CHAT AREA */}

        <main
          className="
            relative flex min-h-0 w-full
            flex-1 flex-col overflow-hidden
          "
        >
          <GlobalChat
            currentUser={user}
            launcherMode="pesan"
          />
        </main>
      </div>
    );
  }

  // =====================================================
  // MAIN APPLICATION
  // ORIGINAL THEME COLORS
  // =====================================================

  return (
    <div
      data-wall-theme={wallTheme}
      className="
        relative min-h-screen w-full
        overflow-x-clip
        mgb-workspace-shell text-slate-900
        transition-colors duration-300
        dark:text-slate-100
      "
    >
      <GlobalDialogHost />
      <OnlineHeartbeat />
      <UserActivityTracker />

      {/* Home-style workspace wall. Keep the Home page itself unchanged. */}
      {!isHome && (
        <div aria-hidden="true" className="mgb-workspace-wall pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
            <defs>
              <linearGradient id="mgbWorkspaceWall" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--wall-one)" />
                <stop offset="100%" stopColor="var(--wall-two)" />
              </linearGradient>
            </defs>
            <path d="M0 0h1600v1000H0Z" fill="url(#mgbWorkspaceWall)" />
            <path d="M0 0h1150L150 1000H0Z" fill="var(--wall-one)" opacity=".55" />
            <path d="M1150 0h450v200L800 1000H150Z" fill="var(--wall-base)" opacity=".55" />
            <path d="M1600 200v800H800Z" fill="var(--wall-three)" opacity=".55" />
          </svg>
        </div>
      )}

      {/* SIDEBAR */}

      {!hideSidebar && (
        <div
          className={`
            relative z-[200]
            transition-all duration-300 ease-in-out
            ${
              modalOpen
                ? "pointer-events-none invisible opacity-0"
                : "visible opacity-100"
            }
          `}
        >
          <Sidebar
            user={user}
            open={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
          />
        </div>
      )}

      {/* MAIN CONTENT */}

      <main
        className="
          relative z-10 min-h-screen
          w-full bg-transparent
        "
      >
        <div
          className={`
            relative mx-auto min-h-screen w-full
            ${
              hideHeader
                ? "p-0"
                : "p-3 sm:p-4 lg:p-6"
            }
          `}
        >
          {/* ERP HEADER */}

          {!modalOpen && !hideHeader && (
            <div
              className="
                sticky top-0 z-[100] mb-5
                transition-all duration-300
              "
            >
              <Header
                onMenuClick={() =>
                  setSidebarOpen((current) => !current)
                }
              />
            </div>
          )}

          {/* STANDALONE WORKSPACE NAVIGATION */}

          {hideHeader && !modalOpen && (
            <nav
              className="
                relative z-[110] shrink-0
                border-b border-slate-200/80
                bg-white/95
                px-4 py-3
                backdrop-blur-xl
                sm:px-6
                dark:border-slate-700/60
                dark:bg-[#101b2c]/95
              "
            >
              <div
                className="
                  flex min-w-0 items-center
                  justify-between gap-3
                "
              >
                <div
                  className="
                    flex min-w-0 items-center gap-3
                  "
                >
                  <button
                    type="button"
                    onClick={() => router.push("/home")}
                    aria-label="Kembali ke Home"
                    className="
                      group inline-flex shrink-0
                      items-center gap-2
                      rounded-xl border
                      border-emerald-200
                      bg-emerald-50
                      px-3.5 py-2
                      text-sm font-semibold
                      text-emerald-800
                      shadow-sm
                      transition-all duration-200
                      hover:bg-emerald-100
                      active:scale-[0.98]
                      dark:border-emerald-500/25
                      dark:bg-emerald-500/10
                      dark:text-emerald-300
                      dark:hover:bg-emerald-500/20
                    "
                  >
                    <ArrowLeft size={17} />

                    <span className="hidden sm:inline">
                      Home
                    </span>
                  </button>

                  <div
                    className="
                      h-8 w-px shrink-0
                      bg-slate-200 dark:bg-slate-700
                    "
                  />

                  <div
                    className="
                      flex min-w-0 items-center gap-3
                    "
                  >
                    <div
                      className="
                        flex h-10 w-10 shrink-0
                        items-center justify-center
                        rounded-xl
                        bg-emerald-50 text-emerald-700
                        dark:bg-emerald-500/10
                        dark:text-emerald-300
                      "
                    >
                      <WorkspaceIcon
                        size={20}
                        strokeWidth={1.8}
                      />
                    </div>

                    <div className="min-w-0">
                      <h1
                        className="
                          truncate text-base font-bold
                          tracking-tight text-slate-800
                          dark:text-slate-100
                        "
                      >
                        {workspace.title}
                      </h1>

                      <p
                        className="
                          text-xs text-slate-500
                          dark:text-slate-400
                        "
                      >
                        {workspace.subtitle}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </nav>
          )}

          {/* PAGE CONTENT */}

          <div
            className={`
              mgb-workspace-content relative z-0 w-full
              text-slate-800
              transition-colors duration-300
              dark:text-slate-100
              ${
                hideHeader
                  ? "min-h-screen"
                  : "min-h-[calc(100vh-100px)]"
              }
            `}
          >
            {children}
          </div>
        </div>
      </main>

      {/* GLOBAL CHAT MODAL AND FLOATING LAUNCHER */}

      <div
        className="
          pointer-events-none fixed inset-0 z-[9990]
        "
      >
        <div className="pointer-events-auto">
          <GlobalChat
            currentUser={user}
            launcherMode={
              isMeeting ? "hidden" : "floating"
            }
          />
        </div>
      </div>
    </div>
  );
}