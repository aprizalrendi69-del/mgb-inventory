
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

  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [accessChecking, setAccessChecking] = useState(true);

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
  // Menggunakan konfigurasi menu Sidebar sebagai sumber
  // utama izin akses halaman.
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

    // -----------------------------------------------------
    // STAFF OUTLET
    // Hanya Manufacture dan Status.
    // -----------------------------------------------------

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

    // -----------------------------------------------------
    // FINANCE
    // Finance hanya mengakses dashboard dan modul keuangan.
    // -----------------------------------------------------

    if (role === "FINANCE") {
      const allowed = canAccessMenuPath(role, pathname);

      if (!allowed) {
        router.replace("/finance/dashboard");
        return;
      }

      setAccessChecking(false);
      return;
    }

    // -----------------------------------------------------
    // OUTLET ADMIN
    // Izin mengikuti menu Sidebar secara langsung.
    // Tidak menggunakan allowedPrefixes terpisah.
    // -----------------------------------------------------

    if (role === "OUTLET_ADMIN") {
      const allowed = canAccessMenuPath(
        role,
        pathname
      );

      if (!allowed) {
        router.replace("/outlet/dashboard");
        return;
      }

      setAccessChecking(false);
      return;
    }

    // -----------------------------------------------------
    // ROLE LAIN
    // Tetap mengikuti mekanisme akses sebelumnya.
    // -----------------------------------------------------

    setAccessChecking(false);

  }, [user, pathname, router]);

  // =====================================================
  // GLOBAL MODAL DETECTION
  // =====================================================

  useEffect(() => {
    if (typeof document === "undefined") return;

    const syncModalState = () => {
      const isOpen =
        document.body.dataset.modalOpen === "true";

      setModalOpen(isOpen);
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
  // CLOSE SIDEBAR WHEN ROUTE CHANGES
  // =====================================================

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  // =====================================================
  // CLOSE SIDEBAR WHEN MODAL OPENS
  // =====================================================

  useEffect(() => {
    if (modalOpen) {
      setSidebarOpen(false);
    }
  }, [modalOpen]);

  // =====================================================
  // LOCK BODY SCROLL
  // =====================================================

  useEffect(() => {
    if (typeof document === "undefined") return;

    const previousOverflow = document.body.style.overflow;

    if (modalOpen || sidebarOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [modalOpen, sidebarOpen]);

  // =====================================================
  // LOADING SCREEN
  // =====================================================

  if (loading || accessChecking) {
    return (
      <div
        className="
          relative flex min-h-screen
          items-center justify-center
          overflow-hidden
          bg-slate-50
          text-slate-900
          transition-colors duration-300
          dark:bg-[#080f1e]
          dark:text-white
        "
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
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
              rounded-3xl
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
                  flex h-14 w-14 items-center justify-center
                  rounded-2xl
                  border border-emerald-100
                  bg-gradient-to-br from-blue-50 to-emerald-50
                  dark:border-slate-600
                  dark:from-blue-500/15
                  dark:to-emerald-500/15
                "
              >
                <div
                  className="
                    h-6 w-6 rounded-full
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
                  mt-5 text-xl font-bold tracking-tight
                  text-slate-800
                  dark:text-white
                "
              >
                MGB ERP
              </h2>

              <p
                className="
                  mt-1 text-[10px] font-semibold
                  uppercase tracking-[0.2em]
                  text-slate-400
                  dark:text-slate-500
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
                  text-slate-400
                  dark:text-slate-500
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
  // RENDER APPLICATION
  // =====================================================

  return (
    <div
      className="
        relative min-h-screen w-full
        overflow-x-clip
        bg-slate-50 text-slate-900
        transition-colors duration-300
        dark:bg-[#080f1e] dark:text-slate-100
      "
    >
      <GlobalDialogHost />
      <OnlineHeartbeat />
      <UserActivityTracker />

      {/* BACKGROUND DECORATION */}

      <div
        className="
          pointer-events-none fixed inset-0 z-0
          overflow-hidden
        "
      >
        <div
          className="
            absolute -right-40 -top-40
            h-[420px] w-[420px]
            rounded-full bg-blue-400/[0.035]
            blur-[120px]
            dark:bg-blue-500/[0.045]
          "
        />

        <div
          className="
            absolute -bottom-40 -left-40
            h-[420px] w-[420px]
            rounded-full bg-emerald-400/[0.035]
            blur-[120px]
            dark:bg-emerald-500/[0.045]
          "
        />
      </div>

      {/* SIDEBAR */}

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

      {/* MAIN APPLICATION */}

      <main
        className="
          relative z-10
          min-h-screen w-full
          bg-transparent
          transition-colors duration-300
        "
      >
        <div
          className="
            relative mx-auto
            min-h-screen w-full
            p-3
            sm:p-4
            lg:p-6
          "
        >
          {/* HEADER */}

          {!modalOpen && (
            <div
              className="
                sticky top-0 z-[100]
                mb-5
                transition-all duration-300 ease-in-out
              "
            >
              <Header
                onMenuClick={() =>
                  setSidebarOpen((current) => !current)
                }
              />
            </div>
          )}

          {/* PAGE CONTENT */}

          <div
            className="
              relative z-0
              min-h-[calc(100vh-100px)]
              w-full
              text-slate-800
              transition-colors duration-300
              dark:text-slate-100
            "
          >
            {children}
          </div>
        </div>
      </main>

      {/* GLOBAL CHAT */}

      <div
        className="
          pointer-events-none
          fixed inset-0
          z-[9990]
        "
      >
        <div className="pointer-events-auto">
          <GlobalChat currentUser={user} />
        </div>
      </div>
    </div>
  );
}
