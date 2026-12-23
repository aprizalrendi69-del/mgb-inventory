export default function LoadingPage() {
  return (
    <main
      className="
        relative isolate flex min-h-[70vh] w-full
        items-center justify-center overflow-hidden
        bg-[#dedde9] px-5 py-12
        dark:bg-[var(--erp-tone-18151e)]
      "
    >
      {/* ODOO STYLE BACKGROUND */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <svg
          viewBox="0 0 1600 1000"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
        >
          <defs>
            <linearGradient
              id="loading-light-bg"
              x1="0"
              y1="0"
              x2="1"
              y2="1"
            >
              <stop offset="0%" stopColor="#d5d4e5" />
              <stop offset="100%" stopColor="#ebeaf0" />
            </linearGradient>

            <linearGradient
              id="loading-dark-bg"
              x1="0"
              y1="0"
              x2="1"
              y2="1"
            >
              <stop offset="0%" stopColor="#211c2a" />
              <stop offset="48%" stopColor="var(--erp-legacy-292332)" />
              <stop offset="100%" stopColor="var(--erp-legacy-2a2330)" />
            </linearGradient>
          </defs>

          {/* LIGHT MODE */}
          <g className="dark:hidden">
            <path
              d="M0 0h1600v1000H0Z"
              fill="url(#loading-light-bg)"
            />

            <path
              d="M0 0h1150L150 1000H0Z"
              fill="#d5d4e5"
              opacity=".55"
            />

            <path
              d="M1150 0h450v200L800 1000H150Z"
              fill="#dedde9"
              opacity=".55"
            />

            <path
              d="M1600 200v800H800Z"
              fill="#ebeaf0"
              opacity=".55"
            />
          </g>

          {/* DARK MODE — PURPLE EMERALD */}
          <g className="hidden dark:block">
            <path
              d="M0 0h1600v1000H0Z"
              fill="url(#loading-dark-bg)"
            />

            <path
              d="M0 0h1150L150 1000H0Z"
              fill="var(--erp-legacy-302939)"
              opacity=".55"
            />

            <path
              d="M1150 0h450v200L800 1000H150Z"
              fill="var(--erp-tone-18151e)"
              opacity=".45"
            />

            <path
              d="M1600 200v800H800Z"
              fill="var(--erp-legacy-382e3f)"
              opacity=".65"
            />

            <path
              d="M1600 500v500h-450Z"
              fill="var(--erp-legacy-4e3d5b)"
              opacity=".2"
            />
          </g>
        </svg>
      </div>

      {/* LOADING CONTENT */}
      <div
        role="status"
        aria-live="polite"
        aria-label="Sedang memuat halaman"
        className="
          relative z-10 flex w-full max-w-sm
          flex-col items-center text-center
        "
      >
        {/* BRAND SYMBOL */}
        <div
          className="
            relative flex h-24 w-24
            items-center justify-center
            rounded-[26px]
            border border-white/70
            bg-white/80
            shadow-[0_12px_40px_rgba(73,56,91,0.12)]
            backdrop-blur-xl
            dark:border-[var(--erp-tone-484052)]
            dark:bg-[var(--erp-tone-302b38)]/90
            dark:shadow-[0_12px_40px_rgba(0,0,0,0.25)]
          "
        >
          <svg
            viewBox="0 0 64 64"
            className="h-14 w-14"
            aria-hidden="true"
          >
            <defs>
              <linearGradient
                id="loading-brand"
                x1="0"
                y1="0"
                x2="1"
                y2="1"
              >
                <stop offset="0%" stopColor="var(--erp-legacy-a78bb4)" />
                <stop offset="50%" stopColor="var(--erp-legacy-80618e)" />
                <stop offset="100%" stopColor="var(--erp-legacy-9e5292)" />
              </linearGradient>
            </defs>

            <path
              d="M32 3 58 18v28L32 61 6 46V18Z"
              fill="url(#loading-brand)"
            />

            <path
              d="m32 11 19 11-19 11-19-11Z"
              fill="var(--erp-legacy-e4d9ec)"
            />

            <path
              d="m13 27 15 9v17l-15-9Z"
              fill="var(--erp-legacy-8c6b9b)"
            />

            <path
              d="m36 36 15-9v17l-15 9Z"
              fill="#68bd94"
            />
          </svg>
        </div>

        {/* BRAND NAME */}
        <h1
          className="
            mt-6 text-3xl font-bold tracking-[-0.045em]
            text-[var(--erp-arb-40354b)]
            dark:text-[var(--erp-arb-f1edf5)]
          "
        >
          MGB ERP
        </h1>

        <p
          className="
            mt-2 text-[11px] font-semibold uppercase
            tracking-[0.22em] text-[var(--erp-arb-756780)]
            dark:text-[var(--erp-arb-b9b1c5)]
          "
        >
          Enterprise Management System
        </p>

        {/* LOADING INDICATOR */}
        <div
          aria-hidden="true"
          className="
            relative mt-9 h-1 w-48
            overflow-hidden rounded-full
            bg-[var(--erp-tone-c9c3d4)]
            dark:bg-[var(--erp-tone-484052)]
          "
        >
          <div
            className="
              absolute inset-y-0 left-0 w-1/2
              rounded-full
              bg-gradient-to-r
              from-[var(--erp-tone-925084)]
              via-[var(--erp-tone-a78bb4)]
              to-[#54b58a]
              motion-safe:animate-pulse
            "
          />
        </div>

        {/* LOADING TEXT */}
        <div className="mt-5 flex items-center gap-2">
          <span
            className="
              text-sm font-medium text-[#656276]
              dark:text-[var(--erp-arb-c7bed2)]
            "
          >
            Memuat halaman
          </span>

          <span
            aria-hidden="true"
            className="flex items-center gap-1"
          >
            {[0, 1, 2].map((index) => (
              <span
                key={index}
                className="
                  h-1.5 w-1.5 rounded-full
                  bg-[var(--erp-tone-80618e)]
                  motion-safe:animate-bounce
                  dark:bg-[#83c9a4]
                "
                style={{
                  animationDelay: `${index * 150}ms`,
                }}
              />
            ))}
          </span>
        </div>

        <p
          className="
            mt-2 text-xs text-[var(--erp-arb-81798b)]
            dark:text-[var(--erp-arb-a69caf)]
          "
        >
          Mohon tunggu sebentar
        </p>
      </div>
    </main>
  );
}