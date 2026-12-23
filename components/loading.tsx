"use client";

import { useId } from "react";

interface LoadingProps {
  text?: string;
  fullscreen?: boolean;
  compact?: boolean;
}

export default function Loading({
  text = "Memuat data...",
  fullscreen = false,
  compact = false,
}: LoadingProps) {
  const id = useId();

  const gradientId = `mgb-loading-gradient-${id}`;
  const logoGradientId = `mgb-loading-logo-${id}`;

  /* =====================================================
     COMPACT LOADING
     ===================================================== */

  if (compact) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="
          flex items-center justify-center gap-2.5
          py-6
        "
      >
        <div
          className="
            relative flex h-7 w-7
            items-center justify-center
          "
        >
          <span
            className="
              absolute inset-0 rounded-full
              bg-[var(--erp-tone-925084)]/10 blur-md
              dark:bg-[#83c9a4]/15
            "
          />

          <svg
            viewBox="0 0 32 32"
            className="
              relative h-6 w-6
              motion-safe:animate-spin
            "
            aria-hidden="true"
          >
            <defs>
              <linearGradient
                id={gradientId}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="var(--erp-legacy-925084)" />
                <stop offset="50%" stopColor="var(--erp-legacy-a78bb4)" />
                <stop offset="100%" stopColor="#54b58a" />
              </linearGradient>
            </defs>

            <circle
              cx="16"
              cy="16"
              r="12"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              className="text-[#ded8e5] dark:text-[#484052]"
            />

            <circle
              cx="16"
              cy="16"
              r="12"
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="24 76"
              pathLength="100"
              transform="rotate(-90 16 16)"
            />
          </svg>
        </div>

        <span
          className="
            text-xs font-medium tracking-wide
            text-[#656276]
            dark:text-[#b9b1c5]
          "
        >
          {text}
        </span>
      </div>
    );
  }

  /* =====================================================
     MAIN LOADING CONTENT
     ===================================================== */

  const content = (
    <div
      role="status"
      aria-live="polite"
      className="
        relative isolate
        flex w-full flex-col
        items-center justify-center
        overflow-hidden
        rounded-[24px]
        border border-[var(--erp-tone-d7d6df)]
        bg-[var(--erp-panel-tone-faf9fc)]
        px-8 py-10
        shadow-[0_12px_40px_rgba(65,48,80,0.08)]
        transition-colors duration-300

        dark:border-[var(--erp-tone-484052)]
        dark:bg-[var(--erp-tone-292332)]
        dark:shadow-[0_12px_40px_rgba(0,0,0,0.20)]

        sm:px-10 sm:py-12
      "
    >
      {/* =================================================
          BACKGROUND ATMOSPHERE
          ================================================= */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none absolute inset-0 -z-10
          overflow-hidden
        "
      >
        <div
          className="
            absolute -left-20 -top-20
            h-56 w-56 rounded-full
            bg-[var(--erp-tone-925084)]/[0.08]
            blur-[70px]

            dark:bg-[var(--erp-tone-925084)]/[0.16]
          "
        />

        <div
          className="
            absolute -bottom-24 -right-20
            h-56 w-56 rounded-full
            bg-[#54b58a]/[0.10]
            blur-[80px]

            dark:bg-[var(--erp-tone-9e5292)]/[0.14]
          "
        />

        {/* Subtle geometric decoration */}

        <svg
          viewBox="0 0 400 300"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 h-full w-full"
        >
          <path
            d="M0 0H290L40 300H0Z"
            className="fill-[#e9e3ef] dark:fill-[var(--erp-legacy-302939)]"
            opacity=".45"
          />

          <path
            d="M400 90V300H190Z"
            className="fill-[#E1DDE4] dark:fill-[#382E3F]"
            opacity=".45"
          />
        </svg>
      </div>

      {/* =================================================
          TOP ACCENT
          ================================================= */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute inset-x-8 top-0 h-px
          bg-gradient-to-r
          from-transparent
          via-[var(--erp-tone-a78bb4)]
          to-transparent

          dark:via-[#83c9a4]/50
        "
      />

      {/* =================================================
          LOADING SYMBOL
          ================================================= */}

      <div
        aria-hidden="true"
        className="
          relative flex h-24 w-24
          items-center justify-center
        "
      >
        {/* Soft glow */}

        <div
          className="
            absolute inset-2 rounded-full
            bg-[var(--erp-tone-a78bb4)]/10 blur-xl
            motion-safe:animate-pulse

            dark:bg-[#83c9a4]/10
          "
        />

        {/* Outer static ring */}

        <div
          className="
            absolute inset-0 rounded-full
            border border-[var(--erp-tone-ded8e5)]
            dark:border-[var(--erp-tone-484052)]
          "
        />

        {/* Rotating ring */}

        <svg
          viewBox="0 0 96 96"
          className="
            absolute inset-0 h-full w-full
            motion-safe:animate-spin
          "
          style={{
            animationDuration: "1.8s",
          }}
        >
          <defs>
            <linearGradient
              id={gradientId}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor="var(--erp-legacy-925084)" />
              <stop offset="45%" stopColor="var(--erp-legacy-a78bb4)" />
              <stop offset="100%" stopColor="#54b58a" />
            </linearGradient>
          </defs>

          <circle
            cx="48"
            cy="48"
            r="42"
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray="35 65"
            pathLength="100"
            transform="rotate(-90 48 48)"
          />
        </svg>

        {/* Inner ring */}

        <div
          className="
            absolute inset-[10px] rounded-full
            border border-[var(--erp-tone-ded8e5)]/70
            dark:border-[var(--erp-tone-484052)]/70
          "
        />

        {/* Center brand symbol */}

        <div
          className="
            relative flex h-14 w-14
            items-center justify-center
            rounded-[17px]
            border border-[var(--erp-tone-d7cce0)]
            bg-white/80
            shadow-sm
            backdrop-blur-sm

            dark:border-[var(--erp-tone-51445c)]
            dark:bg-[var(--erp-tone-302b38)]
          "
        >
          <svg
            viewBox="0 0 64 64"
            className="h-9 w-9"
          >
            <defs>
              <linearGradient
                id={logoGradientId}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="var(--erp-legacy-a78bb4)" />
                <stop offset="50%" stopColor="var(--erp-legacy-80618e)" />
                <stop offset="100%" stopColor="var(--erp-legacy-9e5292)" />
              </linearGradient>
            </defs>

            <path
              d="M32 3 58 18v28L32 61 6 46V18Z"
              fill={`url(#${logoGradientId})`}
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
      </div>

      {/* =================================================
          BRAND NAME
          ================================================= */}

      <div className="relative mt-6 text-center">
        <h2
          className="
            text-xl font-bold tracking-tight
            text-[#40354b]
            dark:text-[#f1edf5]
          "
        >
          MGB ERP
        </h2>

        <p
          className="
            mt-1 text-[10px] font-semibold
            uppercase tracking-[0.20em]
            text-[var(--erp-legacy-80618e)]
            dark:text-[#b9b1c5]
          "
        >
          Enterprise Management System
        </p>
      </div>

      {/* =================================================
          DIVIDER
          ================================================= */}

      <div
        aria-hidden="true"
        className="
          mt-6 h-px w-32
          bg-gradient-to-r
          from-transparent
          via-[var(--erp-tone-b9a5c6)]
          to-transparent

          dark:via-[#83c9a4]/40
        "
      />

      {/* =================================================
          LOADING TEXT
          ================================================= */}

      <div className="relative mt-5 text-center">
        <p
          className="
            text-sm font-semibold
            text-[#40354b]
            dark:text-[#f1edf5]
          "
        >
          {text}
        </p>

        <p
          className="
            mt-1.5 text-xs
            text-[#81798b]
            dark:text-[#a69caf]
          "
        >
          Mohon tunggu sebentar
        </p>
      </div>

      {/* =================================================
          LOADING INDICATOR
          ================================================= */}

      <div
        aria-hidden="true"
        className="
          mt-6 flex items-center justify-center gap-1.5
        "
      >
        {[0, 1, 2].map((index) => (
          <span
            key={index}
            className="
              h-2 w-2 rounded-full
              bg-[var(--erp-tone-925084)]
              motion-safe:animate-bounce
              dark:bg-[#83c9a4]
            "
            style={{
              animationDelay: `${index * 150}ms`,
              animationDuration: "1.2s",
            }}
          />
        ))}
      </div>

      {/* =================================================
          BOTTOM BRAND ACCENT
          ================================================= */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute inset-x-0 bottom-0 h-[3px]
          bg-gradient-to-r
          from-[var(--erp-tone-925084)]
          via-[var(--erp-tone-a78bb4)]
          to-[#54b58a]
        "
      />
    </div>
  );

  /* =====================================================
     FULLSCREEN LOADING
     ===================================================== */

  if (fullscreen) {
    return (
      <div
        className="
          fixed inset-0 z-[9999]
          isolate flex items-center justify-center
          overflow-hidden
          bg-[#dedde9]
          px-5 py-6
          transition-colors duration-300

          dark:bg-[var(--erp-tone-18151e)]
        "
      >
        {/* Odoo style geometric background */}

        <div
          aria-hidden="true"
          className="
            pointer-events-none
            absolute inset-0 -z-10
            overflow-hidden
          "
        >
          <svg
            viewBox="0 0 1600 1000"
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full"
          >
            {/* Light mode */}

            <g className="dark:hidden">
              <path
                d="M0 0h1600v1000H0Z"
                fill="#dedde9"
              />

              <path
                d="M0 0h1150L150 1000H0Z"
                fill="#d5d4e5"
              />

              <path
                d="M1150 0h450v200L800 1000H150Z"
                fill="#e2e0eb"
              />

              <path
                d="M1600 200v800H800Z"
                fill="#ebeaf0"
              />
            </g>

            {/* Dark mode — Purple Emerald */}

            <g className="hidden dark:block">
              <path
                d="M0 0h1600v1000H0Z"
                fill="var(--erp-tone-18151e)"
              />

              <path
                d="M0 0h1150L150 1000H0Z"
                fill="var(--erp-legacy-302939)"
              />

              <path
                d="M1150 0h450v200L800 1000H150Z"
                fill="#252535"
              />

              <path
                d="M1600 200v800H800Z"
                fill="var(--erp-legacy-2a2330)"
              />

              <path
                d="M1600 500v500h-450Z"
                fill="var(--erp-legacy-382e3f)"
                opacity=".65"
              />
            </g>
          </svg>
        </div>

        <div className="relative w-full max-w-[380px]">
          {content}
        </div>
      </div>
    );
  }

  /* =====================================================
     DEFAULT LOADING
     ===================================================== */

  return content;
}