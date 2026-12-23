
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ShoppingCart,
  AlertTriangle,
  ClipboardList,
  RefreshCw,
  Boxes,
  ChevronRight,
  Warehouse,
  CircleAlert,
  Users,
  Activity,
  CircleDollarSign,
  LayoutDashboard,
  Wallet,
} from "lucide-react";

// ============================================================
// TYPES
// ============================================================

type MovementTrend = {
  month: string;
  stockIn: number;
  stockOut: number;
  waste: number;
  net: number;
};

type MovementSummary = {
  stockIn: number;
  stockOut: number;
  waste: number;
  net: number;
};

type DashboardData = {
  totalPurchase: number;
  totalDraft: number;
  totalApproved: number;
  totalReceived: number;
  totalReceipt: number;
  totalStock: number;
  totalStockValue?: number;
  totalStockItem?: number;
  lowStock: number;

  percentages?: {
    approved?: number;
    received?: number;
    draft?: number;
  };

  stockHealth?: {
    totalItem?: number;
    totalStock?: number;
    lowStock?: number;
    healthyItem?: number;
    lowStockPercentage?: number;
    totalStockValue?: number;
  };

  charts?: {
    stockMovementTrend?: MovementTrend[];
    stockMovementSummary?: MovementSummary;
    purchaseTrend?: {
      month: string;
      total: number;
      count: number;
    }[];
    purchaseStatus?: {
      name: string;
      value: number;
    }[];
    lowStockChart?: unknown[];
    transferTrend?: {
      month: string;
      sent: number;
      partial: number;
      received: number;
    }[];
  };

  recentPurchase: {
    id: number;
    number: string;
    purchaseDate: string;
    status: string;
    total: number;
    supplier: {
      code: string;
      name: string;
    };
  }[];
};

type UserData = {
  id: number;
  username: string;
  fullname: string;
  photo?: string | null;
  outlet?: {
    id: number;
    code: string;
    name: string;
  } | null;
};

type OnlineUser = {
  id?: number | string;
  username?: string;
  fullname?: string;
  name?: string;
  role?: string;
  lastSeen?: string;
  updatedAt?: string;
  online?: boolean;
  photo?: string | null;
  outlet?: {
    id?: number;
    code?: string;
    name?: string;
  } | null;
  outletName?: string | null;
  outletCode?: string | null;
};

// ============================================================
// HELPERS
// ============================================================

function cleanNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function formatNumber(value: unknown): string {
  return new Intl.NumberFormat("id-ID").format(cleanNumber(value));
}

function formatCurrency(value: unknown): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(cleanNumber(value));
}

function formatDate(value: string): string {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .map((part) => part.charAt(0).toUpperCase())
      .slice(0, 2)
      .join("") || "U"
  );
}

function getStatusStyle(status: string, dark: boolean) {
  const normalized = String(status || "").toUpperCase();

  const styles: Record<string, string> = {
    APPROVED: dark
      ? "bg-purple-400/10 text-purple-300 border-purple-400/20"
      : "bg-purple-50 text-purple-700 border-purple-200",
    RECEIVED: dark
      ? "bg-purple-400/10 text-purple-300 border-purple-400/20"
      : "bg-purple-50 text-purple-700 border-purple-200",
    COMPLETED: dark
      ? "bg-purple-400/10 text-purple-300 border-purple-400/20"
      : "bg-purple-50 text-purple-700 border-purple-200",
    DRAFT: dark
      ? "bg-amber-400/10 text-amber-300 border-amber-400/20"
      : "bg-amber-50 text-amber-700 border-amber-200",
    PENDING: dark
      ? "bg-amber-400/10 text-amber-300 border-amber-400/20"
      : "bg-amber-50 text-amber-700 border-amber-200",
    SUBMITTED: dark
      ? "bg-blue-400/10 text-blue-300 border-blue-400/20"
      : "bg-blue-50 text-blue-700 border-blue-200",
    PROCESSING: dark
      ? "bg-blue-400/10 text-blue-300 border-blue-400/20"
      : "bg-blue-50 text-blue-700 border-blue-200",
    CANCELLED: dark
      ? "bg-red-400/10 text-red-300 border-red-400/20"
      : "bg-red-50 text-red-700 border-red-200",
    CANCELED: dark
      ? "bg-red-400/10 text-red-300 border-red-400/20"
      : "bg-red-50 text-red-700 border-red-200",
    VOID: dark
      ? "bg-red-400/10 text-red-300 border-red-400/20"
      : "bg-red-50 text-red-700 border-red-200",
    REJECTED: dark
      ? "bg-red-400/10 text-red-300 border-red-400/20"
      : "bg-red-50 text-red-700 border-red-200",
  };

  return (
    styles[normalized] ||
    (dark
      ? "bg-[var(--erp-tone-302939)] text-slate-300 border-[var(--erp-tone-51445a)]"
      : "bg-slate-100 text-slate-600 border-slate-200")
  );
}

// ============================================================
// THEME
// ============================================================

function useDashboardTheme() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    const colorScheme = window.matchMedia("(prefers-color-scheme: dark)");

    const updateTheme = (systemPreferenceChanged = false) => {
      const rootTheme = (
        root.getAttribute("data-theme") ||
        root.getAttribute("data-mode") ||
        body.getAttribute("data-theme") ||
        body.getAttribute("data-mode") ||
        ""
      ).toLowerCase();

      // Explicit data-theme/data-mode is treated as an intentional app override.
      // Otherwise the browser/OS preference is the source of truth. Do not use
      // the .dark/.light class here: theme classes can remain stale after the
      // browser appearance changes and prevent the page from switching back.
      const explicitTheme =
        rootTheme === "dark"
          ? true
          : rootTheme === "light"
            ? false
            : null;

      const inlineColorScheme =
        root.style.colorScheme || body.style.colorScheme || "";

      const explicitInlineTheme =
        inlineColorScheme === "dark"
          ? true
          : inlineColorScheme === "light"
            ? false
            : null;

      const nextDark =
        explicitTheme !== null
          ? explicitTheme
          : explicitInlineTheme !== null
            ? explicitInlineTheme
            : colorScheme.matches;

      setDark((current) => (current === nextDark ? current : nextDark));
    };

    updateTheme();

    const observer = new MutationObserver(() => updateTheme());
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-theme", "data-mode", "style"],
    });
    observer.observe(body, {
      attributes: true,
      attributeFilter: ["data-theme", "data-mode", "style"],
    });

    // React immediately when the browser switches either direction:
    // dark -> light and light -> dark, without requiring a page refresh.
    const handleColorSchemeChange = () => updateTheme(true);

    if (typeof colorScheme.addEventListener === "function") {
      colorScheme.addEventListener("change", handleColorSchemeChange);
    } else {
      colorScheme.addListener(handleColorSchemeChange);
    }

    return () => {
      observer.disconnect();

      if (typeof colorScheme.removeEventListener === "function") {
        colorScheme.removeEventListener("change", handleColorSchemeChange);
      } else {
        colorScheme.removeListener(handleColorSchemeChange);
      }
    };
  }, []);

  return dark;
}

// ============================================================
// THEME TOKENS
// ============================================================

function getTheme(dark: boolean) {
  return {
    page: dark
      ? "bg-[var(--erp-tone-18151e)] text-slate-100"
      : "bg-[var(--erp-panel-tone-f5f3f6)] text-slate-900",

    header: dark
      ? "border-[var(--erp-tone-514158)]"
      : "border-slate-200",

    muted: dark
      ? "text-slate-400"
      : "text-slate-500",

    secondary: dark
      ? "text-slate-300"
      : "text-slate-600",

    panel: dark
      ? "border-[var(--erp-tone-514158)] bg-[linear-gradient(145deg,var(--erp-legacy-302939),var(--erp-legacy-292332))] shadow-[0_12px_35px_rgba(0,0,0,.32)]"
      : "border-slate-200 bg-card shadow-[0_8px_30px_rgba(15,23,42,.045)]",

    panelAlt: dark
      ? "border-[var(--erp-tone-514158)] bg-[var(--erp-tone-292332)]"
      : "border-slate-100 bg-slate-50",

    heading: dark
      ? "text-slate-100"
      : "text-slate-900",

    line: dark
      ? "border-[var(--erp-tone-514158)]"
      : "border-slate-200",

    subtle: dark
      ? "bg-[var(--erp-tone-292332)]"
      : "bg-slate-50",

    input: dark
      ? "border-[var(--erp-tone-5d4a64)] bg-[var(--erp-tone-292332)] text-slate-100"
      : "border-slate-200 bg-card text-slate-800",
  };
}

// ============================================================
// PANEL
// ============================================================

function Panel({
  children,
  dark,
  className = "",
}: {
  children: React.ReactNode;
  dark: boolean;
  className?: string;
}) {
  const t = getTheme(dark);

  return (
    <section
      className={`rounded-[20px] border p-4 transition-colors duration-300 sm:p-5 ${t.panel} ${className}`}
    >
      {children}
    </section>
  );
}

// ============================================================
// PROFILE AVATAR
// ============================================================

function ProfileAvatar({
  name,
  photo,
  online = false,
}: {
  name: string;
  photo?: string | null;
  online?: boolean;
}) {
  const [imageError, setImageError] = useState(false);

  return (
    <div className="relative shrink-0">
      <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 border-purple-400/30 bg-gradient-to-br from-[var(--erp-tone-80618e)] to-[var(--erp-tone-302939)] text-[10px] font-black text-white shadow-lg">
        {photo && !imageError ? (
          <img
            src={photo}
            alt={name}
            className="h-full w-full object-cover"
            onError={() => setImageError(true)}
          />
        ) : (
          getInitials(name)
        )}
      </div>

      {online && (
        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[var(--erp-tone-302939)] bg-[var(--erp-tone-b995c7)] shadow-[0_0_10px_rgba(185,149,199,.5)]" />
      )}
    </div>
  );
}

// ============================================================
// MINI SPARKLINE
// ============================================================

function Sparkline({
  color,
  variant = 0,
}: {
  color: string;
  variant?: number;
}) {
  const paths = [
    "M2 27 C14 27 16 17 26 20 S39 29 49 16 S64 22 74 10 S88 15 98 3",
    "M2 28 C14 23 18 25 27 16 S42 25 51 15 S65 17 75 8 S90 11 98 4",
    "M2 25 C12 26 17 12 27 17 S40 25 49 14 S62 18 72 9 S86 17 98 4",
    "M2 27 C12 23 17 26 27 15 S40 19 49 12 S62 18 72 8 S87 13 98 3",
  ];

  return (
    <svg viewBox="0 0 100 34" className="h-9 w-[78px]">
      <path
        d={paths[variant % paths.length]}
        fill="none"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

// ============================================================
// KPI CARD
// ============================================================

function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color,
  dark,
  variant = 0,
  highlighted = false,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: any;
  color: "emerald" | "teal" | "blue" | "amber";
  dark: boolean;
  variant?: number;
  highlighted?: boolean;
}) {
  const palette = {
    emerald: {
      border: dark ? "border-[var(--erp-tone-916b9c)]" : "border-purple-200",
      icon: dark
        ? "bg-purple-300/10 text-purple-200"
        : "bg-purple-50 text-purple-700",
      value: dark ? "text-purple-200" : "text-purple-800",
      line: dark ? "#FFD84D" : "var(--erp-legacy-c5a8d0)",
    },
    teal: {
      border: dark ? "border-[var(--erp-tone-916b9c)]" : "border-teal-200",
      icon: dark
        ? "bg-teal-300/10 text-teal-200"
        : "bg-teal-50 text-teal-700",
      value: dark ? "text-teal-200" : "text-teal-800",
      line: dark ? "#60A5FA" : "#5EEAD4",
    },
    blue: {
      border: dark ? "border-[var(--erp-tone-916b9c)]" : "border-blue-200",
      icon: dark
        ? "bg-blue-300/10 text-blue-200"
        : "bg-blue-50 text-blue-700",
      value: dark ? "text-blue-200" : "text-blue-800",
      line: dark ? "#38BDF8" : "#93C5FD",
    },
    amber: {
      border: dark ? "border-[var(--erp-tone-916b9c)]" : "border-amber-200",
      icon: dark
        ? "bg-amber-300/10 text-amber-200"
        : "bg-amber-50 text-amber-700",
      value: dark ? "text-amber-200" : "text-amber-800",
      line: dark ? "#FBBF24" : "#FCD34D",
    },
  };

  const p = palette[color];

  return (
    <section
      className={`group relative min-h-[122px] overflow-hidden rounded-[19px] border p-4 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${p.border} ${
  highlighted
    ? dark
      ? "bg-[linear-gradient(145deg,var(--erp-legacy-48384f),var(--erp-legacy-292332))] shadow-[0_0_24px_rgba(128,97,142,.15)]"
      : "bg-gradient-to-br from-purple-50 to-white shadow-[0_8px_28px_rgba(128,97,142,.08)]"
    : dark
      ? "bg-[linear-gradient(145deg,var(--erp-legacy-302939),var(--erp-legacy-292332))] shadow-[0_12px_30px_rgba(0,0,0,.24)]"
      : "bg-card shadow-[0_6px_22px_rgba(15,23,42,.035)]"
}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p
          className={`text-[9px] font-bold uppercase tracking-[.13em] ${
            dark ? "text-slate-300" : "text-slate-500"
          }`}
        >
          {title}
        </p>

        <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${p.icon}`}>
          <Icon size={16} />
        </span>
      </div>

      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className={`break-words text-[clamp(21px,2vw,30px)] font-bold leading-none tracking-tight ${p.value}`}>
            {value}
          </p>

          <p
            className={`mt-2 text-[9px] font-medium ${
              dark ? "text-slate-400" : "text-slate-500"
            }`}
          >
            {subtitle}
          </p>
        </div>

        <Sparkline color={p.line} variant={variant} />
      </div>
    </section>
  );
}

// ============================================================
// MOVEMENT CHART
// ============================================================

function MovementChart({
  data,
  dark,
}: {
  data: MovementTrend[];
  dark: boolean;
}) {
  const width = 1100;
  const height = 350;

  const left = 65;
  const right = 28;
  const top = 30;
  const bottom = 52;

  const chartWidth = width - left - right;
  const chartHeight = height - top - bottom;

  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const normalized = data.length
    ? data
    : Array.from({ length: 6 }, (_, i) => ({
        month: `Bulan ${i + 1}`,
        stockIn: 0,
        stockOut: 0,
        waste: 0,
        net: 0,
      }));

  const maxValue = Math.max(
    1,
    ...normalized.flatMap((item) => [
      cleanNumber(item.stockIn),
      cleanNumber(item.stockOut),
      cleanNumber(item.waste),
    ])
  );

  const step =
    maxValue <= 10
      ? 2
      : maxValue <= 50
        ? 10
        : maxValue <= 100
          ? 20
          : maxValue <= 500
            ? 100
            : Math.pow(
                10,
                Math.max(0, Math.floor(Math.log10(maxValue)) - 1)
              ) * 2;

  const max = Math.max(step, Math.ceil(maxValue / step) * step);

  const getX = (index: number) =>
    normalized.length === 1
      ? left + chartWidth / 2
      : left + (index / (normalized.length - 1)) * chartWidth;

  const getY = (value: number) =>
    top +
    chartHeight -
    (Math.max(0, cleanNumber(value)) / max) * chartHeight;

  const smoothPath = (
    key: "stockIn" | "stockOut" | "waste"
  ) => {
    const points = normalized.map((item, index) => ({
      x: getX(index),
      y: getY(item[key]),
    }));

    if (!points.length) return "";

    if (points.length === 1) {
      return `M ${points[0].x} ${points[0].y}`;
    }

    let path = `M ${points[0].x} ${points[0].y}`;

    for (let i = 0; i < points.length - 1; i++) {
      const current = points[i];
      const next = points[i + 1];
      const middle = (current.x + next.x) / 2;

      path += ` C ${middle} ${current.y}, ${middle} ${next.y}, ${next.x} ${next.y}`;
    }

    return path;
  };

  const areaPath = (key: "stockIn" | "stockOut") => {
    const points = normalized.map((item, index) => ({
      x: getX(index),
      y: getY(item[key]),
    }));

    if (!points.length) return "";

    return [
      smoothPath(key),
      `L ${points[points.length - 1].x} ${top + chartHeight}`,
      `L ${points[0].x} ${top + chartHeight}`,
      "Z",
    ].join(" ");
  };

  const gridColor = dark ? "#62536B" : "#e2e8f0";
  const labelColor = dark ? "#A7C4B8" : "#64748b";
  const stockInColor = "var(--chart-1)";
  const stockOutColor = dark ? "#F6C66A" : "#3b82f6";
  const wasteColor = dark ? "#FB8295" : "#ef4444";
  const tooltipBg = "var(--erp-panel)";
  const tooltipBorder = "var(--erp-line)";
  const tooltipText = dark ? "#f1f5f9" : "var(--erp-tone-18151e)";
  const tooltipMuted = dark ? "#94a3b8" : "#64748b";

  const hovered =
    hoveredIndex !== null ? normalized[hoveredIndex] : null;

  const hoveredX =
    hoveredIndex !== null ? getX(hoveredIndex) : null;

  return (
    <div className="w-full">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className={`text-[10px] font-bold uppercase tracking-[.14em] ${dark ? "text-purple-300" : "text-purple-700"}`}>
            Movement Trend
          </p>
          <p className={`mt-1 text-xs font-semibold ${dark ? "text-slate-300" : "text-slate-600"}`}>
            Volume pergerakan inventory
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          {[
            { label: "Masuk", color: stockInColor },
            { label: "Keluar", color: stockOutColor },
            { label: "Waste", color: wasteColor },
          ].map((item) => (
            <span
              key={item.label}
              className={`flex items-center gap-1.5 text-[9px] font-bold ${
                dark ? "text-slate-300" : "text-slate-600"
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      <div
        className={`overflow-x-auto rounded-[17px] border p-2 sm:p-3 ${
          dark
            ? "border-[var(--erp-tone-51445a)] bg-[var(--erp-tone-18151e)]"
            : "border-slate-200 bg-gradient-to-b from-slate-50 to-white"
        }`}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[650px]"
          preserveAspectRatio="none"
          onMouseLeave={() => setHoveredIndex(null)}
        >
          <defs>
            <linearGradient id="movementInGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stockInColor} stopOpacity={dark ? "0.28" : "0.20"} />
              <stop offset="100%" stopColor={stockInColor} stopOpacity="0" />
            </linearGradient>

            <linearGradient id="movementOutGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stockOutColor} stopOpacity={dark ? "0.24" : "0.15"} />
              <stop offset="100%" stopColor={stockOutColor} stopOpacity="0" />
            </linearGradient>

            <filter id="movementGlow">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <filter id="movementShadow">
              <feDropShadow dx="0" dy="2" stdDeviation="3" floodOpacity="0.2" />
            </filter>
          </defs>

          {Array.from({ length: 6 }, (_, index) => {
            const y = top + chartHeight - (index / 5) * chartHeight;
            const value = (index / 5) * max;

            return (
              <g key={index}>
                <line
                  x1={left}
                  y1={y}
                  x2={width - right}
                  y2={y}
                  stroke={gridColor}
                  strokeWidth="1"
                  strokeDasharray={index === 0 ? undefined : "4 6"}
                />

                <text
                  x={left - 12}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fontWeight="700"
                  fill={labelColor}
                >
                  {formatNumber(value)}
                </text>
              </g>
            );
          })}

          {normalized.map((item, index) => (
            <line
              key={`vertical-${index}`}
              x1={getX(index)}
              y1={top}
              x2={getX(index)}
              y2={top + chartHeight}
              stroke={gridColor}
              opacity=".35"
            />
          ))}

          <path d={areaPath("stockIn")} fill="url(#movementInGradient)" />
          <path d={areaPath("stockOut")} fill="url(#movementOutGradient)" />

          <path
            d={smoothPath("stockIn")}
            fill="none"
            stroke={stockInColor}
            strokeWidth="8"
            strokeLinecap="round"
            opacity=".13"
            filter="url(#movementGlow)"
          />

          <path
            d={smoothPath("stockOut")}
            fill="none"
            stroke={stockOutColor}
            strokeWidth="8"
            strokeLinecap="round"
            opacity=".12"
            filter="url(#movementGlow)"
          />

          <path
            d={smoothPath("waste")}
            fill="none"
            stroke={wasteColor}
            strokeWidth="2.5"
            strokeDasharray="7 6"
            strokeLinecap="round"
          />

          <path
            d={smoothPath("stockIn")}
            fill="none"
            stroke={stockInColor}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <path
            d={smoothPath("stockOut")}
            fill="none"
            stroke={stockOutColor}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {normalized.map((item, index) => {
            const x = getX(index);
            const active = hoveredIndex === index;

            return (
              <g
                key={`points-${index}`}
                className="cursor-crosshair"
                onMouseEnter={() => setHoveredIndex(index)}
              >
                <rect
                  x={x - 32}
                  y={top}
                  width="64"
                  height={chartHeight}
                  fill="transparent"
                />

                {active && (
                  <line
                    x1={x}
                    y1={top}
                    x2={x}
                    y2={top + chartHeight}
                    stroke={labelColor}
                    strokeDasharray="4 5"
                  />
                )}

                {[
                  { value: item.stockIn, color: stockInColor },
                  { value: item.stockOut, color: stockOutColor },
                  { value: item.waste, color: wasteColor },
                ].map((point, i) => (
                  <circle
                    key={i}
                    cx={x}
                    cy={getY(point.value)}
                    r={active ? 6 : 4}
                    fill={dark ? "var(--erp-legacy-292332)" : "#ffffff"}
                    stroke={point.color}
                    strokeWidth={active ? 3 : 2.5}
                    filter={active ? "url(#movementShadow)" : undefined}
                  />
                ))}
              </g>
            );
          })}

          {normalized.map((item, index) => (
            <text
              key={`label-${index}`}
              x={getX(index)}
              y={height - 16}
              textAnchor="middle"
              fontSize="10"
              fontWeight="800"
              fill={hoveredIndex === index ? tooltipText : labelColor}
            >
              {item.month}
            </text>
          ))}

          {hovered && hoveredX !== null && (
            <g
              pointerEvents="none"
              transform={`translate(${
                hoveredX > width - 230
                  ? hoveredX - 218
                  : hoveredX + 14
              }, ${top + 8})`}
            >
              <rect
                width="204"
                height="132"
                rx="13"
                fill={tooltipBg}
                stroke={tooltipBorder}
                strokeWidth="1"
                filter="url(#movementShadow)"
              />

              <text
                x="14"
                y="22"
                fontSize="10"
                fontWeight="900"
                fill={tooltipText}
              >
                {hovered.month}
              </text>

              <line
                x1="14"
                y1="32"
                x2="190"
                y2="32"
                stroke={tooltipBorder}
              />

              {[
                { label: "Barang Masuk", value: hovered.stockIn, color: stockInColor },
                { label: "Barang Keluar", value: hovered.stockOut, color: stockOutColor },
                { label: "Waste", value: hovered.waste, color: wasteColor },
              ].map((item, index) => (
                <g key={item.label}>
                  <circle cx="19" cy={51 + index * 26} r="4" fill={item.color} />
                  <text
                    x="30"
                    y={55 + index * 26}
                    fontSize="9"
                    fontWeight="700"
                    fill={tooltipMuted}
                  >
                    {item.label}
                  </text>
                  <text
                    x="188"
                    y={55 + index * 26}
                    textAnchor="end"
                    fontSize="10"
                    fontWeight="900"
                    fill={item.color}
                  >
                    {formatNumber(item.value)}
                  </text>
                </g>
              ))}
            </g>
          )}
        </svg>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {[
          {
            label: "Periode Terakhir",
            value: normalized[normalized.length - 1].stockIn,
            suffix: "masuk",
            color: dark ? "text-purple-200" : "text-purple-800",
            box: dark ? "border-purple-400/20 bg-purple-400/[.07]" : "border-purple-100 bg-purple-50/70",
          },
          {
            label: "Barang Keluar",
            value: normalized[normalized.length - 1].stockOut,
            suffix: "keluar",
            color: dark ? "text-amber-200" : "text-blue-800",
            box: dark ? "border-amber-300/25 bg-amber-300/[.08]" : "border-blue-100 bg-blue-50/70",
          },
          {
            label: "Waste",
            value: normalized[normalized.length - 1].waste,
            suffix: "waste",
            color: dark ? "text-red-200" : "text-red-800",
            box: dark ? "border-red-400/20 bg-red-400/[.07]" : "border-red-100 bg-red-50/70",
          },
        ].map((item) => (
          <div key={item.label} className={`rounded-xl border px-3 py-3 ${item.box}`}>
            <p className={`text-[9px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>
              {item.label}
            </p>
            <p className={`mt-1 text-sm font-black ${item.color}`}>
              {formatNumber(item.value)} {item.suffix}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// PURCHASE CHART
// ============================================================

function PurchaseChart({
  data,
  dark,
}: {
  data: { month: string; total: number; count: number }[];
  dark: boolean;
}) {
  const items = data.slice(-7);
  const max = Math.max(1, ...items.map((item) => cleanNumber(item.total)));

  return (
    <div>
      <div className={`flex h-[190px] items-end gap-2 overflow-hidden rounded-b-lg border-b border-l px-2 pb-2 pt-3 ${
        dark ? "border-[var(--erp-tone-5b4c63)]" : "border-slate-300/20"
      }`}>
        {items.length ? (
          items.map((item, index) => {
            const percentage = cleanNumber(item.total) / max * 100;

            return (
              <div
                key={`${item.month}-${index}`}
                className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
              >
                <div className="flex h-full w-full items-end justify-center">
                  <div
                    title={`${item.month}: ${formatCurrency(item.total)} · ${formatNumber(item.count)} transaksi`}
                    className="relative w-[min(30px,78%)] rounded-t-lg bg-gradient-to-t from-purple-700 via-purple-500 to-teal-300 shadow-[0_0_14px_rgba(128,97,142,.15)] transition-all duration-300 group-hover:brightness-110"
                    style={{
                      height: `${Math.max(3, percentage)}%`,
                    }}
                  />
                </div>

                <span className={`max-w-full truncate text-[8px] font-semibold ${
                  dark ? "text-slate-400" : "text-slate-500"
                }`}>
                  {item.month}
                </span>
              </div>
            );
          })
        ) : (
          <div className={`w-full pb-16 text-center text-[10px] ${
            dark ? "text-slate-500" : "text-slate-400"
          }`}>
            Belum ada data pembelian
          </div>
        )}
      </div>

      {items.length > 0 && (
        <div className={`mt-3 flex items-center justify-between text-[9px] ${
          dark ? "text-slate-400" : "text-slate-500"
        }`}>
          <span>Periode pembelian</span>
          <span>{formatNumber(items.reduce((sum, item) => sum + item.count, 0))} transaksi</span>
        </div>
      )}
    </div>
  );
}

// ============================================================
// MAIN DASHBOARD
// ============================================================

export default function OutletDashboardPage() {
  const dark = useDashboardTheme();
  const theme = getTheme(dark);

  const [data, setData] = useState<DashboardData | null>(null);
  const [user, setUser] = useState<UserData | null>(null);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // ==========================================================
  // LOAD DASHBOARD
  // ==========================================================

  async function loadDashboard(showRefresh = false) {
    try {
      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await fetch("/api/outlet/dashboard", {
        cache: "no-store",
      });

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(
          json.message || "Gagal memuat dashboard outlet."
        );
      }

      setData(json.data || null);
      setUser(json.user || null);
    } catch (err: any) {
      console.error("OUTLET DASHBOARD ERROR:", err);

      setError(
        err?.message || "Terjadi kesalahan saat memuat dashboard."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  // ==========================================================
  // LOAD ONLINE USERS
  // ==========================================================

  async function loadOnlineUsers() {
    try {
      setOnlineLoading(true);

      const response = await fetch("/api/me/online-users", {
        cache: "no-store",
      });

      if (!response.ok) return;

      const json = await response.json();

      if (!json?.success) return;

      const users =
        json.users ??
        json.data ??
        json.onlineUsers ??
        [];

      if (Array.isArray(users)) {
        setOnlineUsers(users);
      }
    } catch (err) {
      console.error("OUTLET ONLINE USERS ERROR:", err);
    } finally {
      setOnlineLoading(false);
    }
  }

  // ==========================================================
  // INITIAL LOAD
  // ==========================================================

  useEffect(() => {
    loadDashboard();
    loadOnlineUsers();

    const interval = window.setInterval(() => {
      loadOnlineUsers();
    }, 15000);

    return () => window.clearInterval(interval);
  }, []);

  // ==========================================================
  // TODAY
  // ==========================================================

  const today = useMemo(() => {
    return new Date().toLocaleDateString("id-ID", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  }, []);

  // ==========================================================
  // NORMALIZED DATA
  // ==========================================================

  const recentPurchases = Array.isArray(data?.recentPurchase)
    ? data.recentPurchase
    : [];

  const totalPurchase = cleanNumber(data?.totalPurchase);
  const totalDraft = cleanNumber(data?.totalDraft);
  const totalApproved = cleanNumber(data?.totalApproved);
  const totalReceived = cleanNumber(data?.totalReceived);
  const totalReceipt = cleanNumber(data?.totalReceipt);
  const totalStock = cleanNumber(data?.totalStock);
  const lowStock = cleanNumber(data?.lowStock);

  const totalStockValue = cleanNumber(
    data?.totalStockValue ??
      data?.stockHealth?.totalStockValue
  );

  const movementTrend = Array.isArray(
    data?.charts?.stockMovementTrend
  )
    ? data.charts.stockMovementTrend
    : [];

  const movementSummary = data?.charts?.stockMovementSummary;

  const stockIn = cleanNumber(
    movementSummary?.stockIn ??
      movementTrend.reduce(
        (sum, item) => sum + cleanNumber(item.stockIn),
        0
      )
  );

  const stockOut = cleanNumber(
    movementSummary?.stockOut ??
      movementTrend.reduce(
        (sum, item) => sum + cleanNumber(item.stockOut),
        0
      )
  );

  const waste = cleanNumber(
    movementSummary?.waste ??
      movementTrend.reduce(
        (sum, item) => sum + cleanNumber(item.waste),
        0
      )
  );

  const netMovement = cleanNumber(
    movementSummary?.net ?? stockIn - stockOut - waste
  );

  // ==========================================================
  // USER
  // ==========================================================

  const outletName = user?.outlet?.name || "Outlet";
  const outletCode = user?.outlet?.code || "-";
  const displayName = user?.fullname || user?.username || "User";

  const currentOnlineUser = user?.id
    ? onlineUsers.find(
        (onlineUser) =>
          String(onlineUser.id) === String(user.id)
      )
    : undefined;

  const currentUserPhoto =
    user?.photo || currentOnlineUser?.photo || null;

  // ==========================================================
  // ANALYTICS
  // ==========================================================

  const purchaseChart = Array.isArray(data?.charts?.purchaseTrend)
    ? data.charts.purchaseTrend
    : [];

  const transferChart = Array.isArray(data?.charts?.transferTrend)
    ? data.charts.transferTrend
    : [];

  const stockHealthPercent = data?.stockHealth?.totalItem
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round(
            (cleanNumber(data.stockHealth.healthyItem) /
              Math.max(1, cleanNumber(data.stockHealth.totalItem))) *
              100
          )
        )
      )
    : Math.max(0, Math.min(100, 100 - lowStock * 8));

  const purchaseCompletion =
    totalPurchase > 0
      ? Math.min(100, (totalReceived / totalPurchase) * 100)
      : 0;

  // ==========================================================
  // LOADING
  // ==========================================================

  if (loading && !data) {
    return (
      <div className={`min-h-screen p-4 transition-colors duration-300 ${theme.page}`}>
        <div className="mx-auto max-w-[1840px]">
          <div className={`h-16 animate-pulse rounded-2xl ${dark ? "bg-[var(--erp-tone-302939)]" : "bg-slate-200"}`} />

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className={`h-[125px] animate-pulse rounded-2xl ${dark ? "bg-[var(--erp-tone-302939)]" : "bg-slate-200"}`}
              />
            ))}
          </div>

          <div className="mt-5 grid gap-4 xl:grid-cols-3">
            <div className={`h-[480px] animate-pulse rounded-2xl xl:col-span-2 ${dark ? "bg-[var(--erp-tone-302939)]" : "bg-slate-200"}`} />
            <div className={`h-[480px] animate-pulse rounded-2xl ${dark ? "bg-[var(--erp-tone-302939)]" : "bg-slate-200"}`} />
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================
  // ERROR
  // ==========================================================

  if (error && !data) {
    return (
      <div className={`min-h-screen px-4 py-12 ${theme.page}`}>
        <div className="mx-auto max-w-xl">
          <Panel dark={dark}>
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/10 text-red-500">
              <CircleAlert size={28} />
            </div>

            <h1 className={`mt-5 text-xl font-black ${theme.heading}`}>
              Dashboard tidak dapat dimuat
            </h1>

            <p className={`mt-2 text-sm ${theme.muted}`}>
              {error}
            </p>

            <button
              type="button"
              onClick={() => loadDashboard(true)}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-purple-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-purple-700"
            >
              <RefreshCw size={16} />
              Coba Lagi
            </button>
          </Panel>
        </div>
      </div>
    );
  }

  // ==========================================================
  // DASHBOARD
  // ==========================================================

  return (
    <main
      data-dashboard-theme={dark ? "dark" : "light"}
      className={`relative min-h-screen overflow-x-hidden transition-colors duration-300 ${theme.page}`}
    >
      <div
        className={`pointer-events-none fixed inset-0 ${
          dark
            ? "bg-[radial-gradient(ellipse_at_48%_26%,rgba(128,97,142,.12),transparent_42%),radial-gradient(ellipse_at_5%_45%,rgba(185,149,199,.07),transparent_30%)]"
            : "bg-[radial-gradient(ellipse_at_48%_0%,rgba(128,97,142,.07),transparent_45%)]"
        }`}
      />

      <div className="relative mx-auto max-w-[1840px] px-3 pb-7 pt-3 sm:px-5 lg:px-7">

        {/* HEADER */}

        <header
          className={`mb-5 flex min-h-[52px] flex-wrap items-center justify-between gap-3 border-b px-1 pb-3 ${theme.header}`}
        >
          <Link
            href="/dashboard"
            className="flex shrink-0 items-center gap-2.5"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-purple-400/30 bg-purple-500/10 text-[10px] font-black tracking-tight text-purple-500 shadow-[0_0_18px_rgba(128,97,142,.12)]">
              MGB
            </span>

            <div>
              <p className={`text-[10px] font-black uppercase tracking-[.16em] ${theme.heading}`}>
                PT. Mitra Garam Bogatama
              </p>
              <p className={`text-[8px] ${theme.muted}`}>
                Outlet Management System
              </p>
            </div>
          </Link>

          <nav
            aria-label="Navigasi outlet"
            className="order-3 flex w-full items-center gap-2 overflow-x-auto py-1 sm:order-none sm:w-auto sm:flex-1 sm:justify-center"
          >
            {[
              { label: "Dashboard", href: "/outlet/dashboard", icon: LayoutDashboard },
              { label: "Barang Masuk", href: "/outlet/barang-masuk", icon: Warehouse },
              { label: "Stock", href: "/outlet/stock", icon: Boxes },
              { label: "Purchase", href: "/outlet/purchase", icon: ShoppingCart },
              { label: "Petty Cash", href: "/petty-cash", icon: Wallet },
            ].map((item, index) => {
              const Icon = item.icon;
              const active = index === 0;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label={item.label}
                  aria-current={active ? "page" : undefined}
                  className={`group relative inline-flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[10px] font-bold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-2 ${
                    active
                      ? dark
                        ? "border-purple-400/40 bg-gradient-to-br from-purple-400/20 to-teal-400/10 text-purple-100 shadow-[0_5px_18px_rgba(128,97,142,.12)]"
                        : "border-purple-300 bg-gradient-to-br from-purple-50 to-teal-50 text-purple-800 shadow-[0_5px_18px_rgba(128,97,142,.10)]"
                      : dark
                        ? "border-[var(--erp-tone-5d4a64)] bg-[var(--erp-tone-292332)]/80 text-slate-300 shadow-sm hover:-translate-y-0.5 hover:border-purple-400/50 hover:bg-[var(--erp-tone-3b3043)] hover:text-purple-100 hover:shadow-[0_7px_18px_rgba(0,0,0,.2)]"
                        : "border-slate-200 bg-card text-slate-600 shadow-sm hover:-translate-y-0.5 hover:border-purple-300 hover:bg-purple-50/70 hover:text-purple-800 hover:shadow-[0_7px_18px_rgba(15,23,42,.08)]"
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
                      active
                        ? dark
                          ? "bg-purple-300/15 text-purple-200"
                          : "bg-purple-100 text-purple-700"
                        : dark
                          ? "bg-[var(--erp-tone-3b3043)] text-slate-400 group-hover:bg-purple-400/10 group-hover:text-purple-200"
                          : "bg-slate-100 text-slate-500 group-hover:bg-purple-100 group-hover:text-purple-700"
                    }`}
                  >
                    <Icon size={15} strokeWidth={2.2} />
                  </span>
                  <span>{item.label}</span>
                  {active && (
                    <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-purple-500 shadow-[0_0_8px_rgba(128,97,142,.65)]" />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[9px] font-bold sm:flex ${
                dark
                  ? "border-amber-300/20 bg-amber-300/10 text-amber-200"
                  : "border-amber-200 bg-amber-50 text-amber-700"
              }`}
            >
              <AlertTriangle size={12} />
              Alerts {formatNumber(lowStock)}
            </span>

            <button
              type="button"
              onClick={loadOnlineUsers}
              disabled={onlineLoading}
              title="Refresh user online"
              className={`rounded-lg p-2 transition ${
                dark
                  ? "text-slate-400 hover:bg-[var(--erp-tone-3b3043)] hover:text-purple-200"
                  : "text-slate-500 hover:bg-slate-100 hover:text-purple-700"
              }`}
            >
              <Users className={`h-4 w-4 ${onlineLoading ? "animate-pulse" : ""}`} />
            </button>

            <button
              type="button"
              onClick={() => loadDashboard(true)}
              disabled={refreshing}
              title="Refresh dashboard"
              className={`rounded-lg p-2 transition ${
                dark
                  ? "text-slate-400 hover:bg-[var(--erp-tone-3b3043)] hover:text-purple-200"
                  : "text-slate-500 hover:bg-slate-100 hover:text-purple-700"
              }`}
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            </button>

            <ProfileAvatar
              name={displayName}
              photo={currentUserPhoto}
            />
          </div>
        </header>

        {/* FOUR COLUMN COMMAND DASHBOARD */}

        <section className="grid items-stretch gap-3 xl:grid-cols-[minmax(205px,.94fr)_minmax(380px,1.55fr)_minmax(205px,.82fr)_minmax(180px,.68fr)]">

          {/* LEFT METRICS */}

          <div className="grid content-start gap-3 sm:grid-cols-2 xl:grid-cols-1">
            <MetricCard
              title="Inventory Value"
              value={formatCurrency(totalStockValue)}
              subtitle={outletName}
              icon={CircleDollarSign}
              color="emerald"
              dark={dark}
              highlighted
            />

            <MetricCard
              title="Total Stock"
              value={formatNumber(totalStock)}
              subtitle="Unit stok tersedia"
              icon={Boxes}
              color="teal"
              dark={dark}
              variant={1}
            />

            <MetricCard
              title="Purchase Orders"
              value={formatNumber(totalPurchase)}
              subtitle={`${formatNumber(totalReceived)} received`}
              icon={ShoppingCart}
              color="emerald"
              dark={dark}
              variant={2}
            />

            <MetricCard
              title="Operational Efficiency"
              value={`${stockHealthPercent}%`}
              subtitle={`${formatNumber(lowStock)} low stock items`}
              icon={Activity}
              color="teal"
              dark={dark}
              variant={3}
            />
          </div>

          {/* CENTER MOVEMENT ANALYTICS */}

          <Panel dark={dark} className="flex min-h-[490px] min-w-0 flex-col">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className={`text-[9px] font-black uppercase tracking-[.15em] ${dark ? "text-purple-300" : "text-purple-700"}`}>
                  Production Analytics
                </p>

                <h1 className={`mt-1 text-lg font-bold tracking-tight ${theme.heading}`}>
                  Inventory Movement
                </h1>

                <p className={`mt-1 text-[10px] ${theme.muted}`}>
                  Pergerakan barang masuk, keluar, dan waste
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className={`hidden rounded-lg border px-2 py-1 text-[9px] font-bold sm:inline-flex ${
                  dark
                    ? "border-[var(--erp-tone-5b4c63)] bg-[var(--erp-tone-292332)] text-purple-200"
                    : "border-slate-200 bg-slate-50 text-slate-600"
                }`}>
                  {outletCode}
                </span>

                <button
                  type="button"
                  onClick={() => loadDashboard(true)}
                  title="Refresh"
                  className={`rounded-lg p-2 transition ${
                    dark
                      ? "text-slate-400 hover:bg-[var(--erp-tone-3b3043)] hover:text-purple-200"
                      : "text-slate-500 hover:bg-slate-100 hover:text-purple-700"
                  }`}
                >
                  <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className={`rounded-full border px-3 py-1.5 text-[9px] font-semibold ${
                dark
                  ? "border-purple-400/20 bg-purple-400/10 text-purple-200"
                  : "border-purple-200 bg-purple-50 text-purple-800"
              }`}>
                Outlet Inventory
              </span>

              <span className={`rounded-full border px-3 py-1.5 text-[9px] ${
                dark
                  ? "border-[var(--erp-tone-5b4c63)] text-slate-400"
                  : "border-slate-200 text-slate-500"
              }`}>
                {today}
              </span>

              <span className={`ml-auto text-[9px] ${theme.muted}`}>
                {movementTrend.length} data point
              </span>
            </div>

            <div className="mt-4 min-w-0 flex-1">
              <MovementChart
                data={movementTrend}
                dark={dark}
              />
            </div>

            <div className={`mt-4 grid grid-cols-2 gap-3 border-t pt-4 sm:grid-cols-4 ${theme.line}`}>
              {[
                {
                  label: "Stock In",
                  value: stockIn,
                  color: dark ? "text-purple-200" : "text-purple-700",
                },
                {
                  label: "Stock Out",
                  value: stockOut,
                  color: dark ? "text-blue-200" : "text-blue-700",
                },
                {
                  label: "Waste",
                  value: waste,
                  color: dark ? "text-rose-200" : "text-rose-700",
                },
                {
                  label: "Net Movement",
                  value: netMovement,
                  color: theme.heading,
                },
              ].map((item) => (
                <div key={item.label}>
                  <p className={`text-[8px] font-semibold ${theme.muted}`}>
                    {item.label}
                  </p>
                  <p className={`mt-1 text-[16px] font-black ${item.color}`}>
                    {formatNumber(item.value)}
                  </p>
                </div>
              ))}
            </div>
          </Panel>

          {/* PURCHASE ANALYTICS */}

          <Panel dark={dark} className="flex min-h-[490px] min-w-0 flex-col">
            <div className="flex items-center justify-between">
              <p className={`text-[9px] font-black uppercase tracking-[.13em] ${dark ? "text-purple-300" : "text-purple-700"}`}>
                Supply Chain Status
              </p>

              <span className={`rounded-md border px-2 py-1 text-[8px] font-black ${
                dark
                  ? "border-purple-400/20 bg-purple-400/10 text-purple-200"
                  : "border-purple-200 bg-purple-50 text-purple-700"
              }`}>
                LIVE
              </span>
            </div>

            <div className="mt-4">
              <h2 className={`text-sm font-bold ${theme.heading}`}>
                Purchase Analytics
              </h2>
              <p className={`mt-1 text-[9px] ${theme.muted}`}>
                Nilai pembelian per periode
              </p>
            </div>

            <div className="mt-4">
              <PurchaseChart
                data={purchaseChart}
                dark={dark}
              />
            </div>

            <div className={`mt-4 grid grid-cols-2 gap-3 border-b pb-4 ${theme.line}`}>
              <div>
                <p className={`text-[9px] ${theme.muted}`}>
                  Total Purchase
                </p>
                <p className={`mt-1 text-lg font-black ${dark ? "text-purple-200" : "text-purple-700"}`}>
                  {formatNumber(totalPurchase)}
                </p>
              </div>

              <div>
                <p className={`text-[9px] ${theme.muted}`}>
                  Received
                </p>
                <p className={`mt-1 text-lg font-black ${dark ? "text-teal-200" : "text-teal-700"}`}>
                  {formatNumber(totalReceived)}
                </p>
              </div>
            </div>

            <div className="mt-auto pt-4">
              <div className="flex items-center justify-between">
                <p className={`text-[9px] font-bold uppercase tracking-wider ${theme.muted}`}>
                  Purchase Completion
                </p>
                <p className={`text-[10px] font-black ${dark ? "text-purple-200" : "text-purple-700"}`}>
                  {purchaseCompletion.toFixed(1)}%
                </p>
              </div>

              <div className={`mt-2 h-2 overflow-hidden rounded-full ${dark ? "bg-[var(--erp-tone-483d50)]" : "bg-slate-100"}`}>
                <div
                  className="h-full rounded-full bg-gradient-to-r from-purple-500 to-teal-300 transition-all duration-500"
                  style={{ width: `${purchaseCompletion}%` }}
                />
              </div>

              <div className={`mt-3 flex flex-wrap justify-between gap-2 text-[8px] ${theme.muted}`}>
                <span>Draft {formatNumber(totalDraft)}</span>
                <span>Approved {formatNumber(totalApproved)}</span>
                <span>Receipt {formatNumber(totalReceipt)}</span>
              </div>
            </div>
          </Panel>

          {/* RIGHT UTILITY RAIL */}

          <div className="grid content-start gap-3">

            {/* ALERTS */}

            <section className={`rounded-[19px] border p-4 transition-colors ${
              dark
                ? "border-amber-400/20 bg-[linear-gradient(145deg,#382d20,#242333)] shadow-[0_0_22px_rgba(245,158,11,.06)]"
                : "border-amber-200 bg-gradient-to-br from-amber-50 to-white shadow-[0_6px_24px_rgba(245,158,11,.06)]"
            }`}>
              <div className="flex items-center justify-between">
                <p className={`text-[9px] font-black uppercase tracking-[.13em] ${
                  dark ? "text-amber-200" : "text-amber-800"
                }`}>
                  System Alerts
                </p>
                <AlertTriangle className={dark ? "text-amber-300" : "text-amber-600"} size={17} />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <div>
                  <p className={`text-[29px] font-black leading-none ${dark ? "text-orange-300" : "text-orange-600"}`}>
                    {formatNumber(lowStock)}
                  </p>
                  <p className={`mt-1 text-[9px] ${dark ? "text-orange-200/70" : "text-orange-700"}`}>
                    Low Stock
                  </p>
                </div>

                <div className={`border-l pl-3 ${dark ? "border-[#51433b]" : "border-amber-200"}`}>
                  <p className={`text-[29px] font-black leading-none ${dark ? "text-amber-200" : "text-amber-700"}`}>
                    {formatNumber(totalDraft)}
                  </p>
                  <p className={`mt-1 text-[9px] ${dark ? "text-amber-200/70" : "text-amber-700"}`}>
                    Pending PO
                  </p>
                </div>
              </div>

              <p className={`mt-3 border-t pt-2 text-[8px] ${
                dark ? "border-[#51433b] text-amber-100/50" : "border-amber-200 text-amber-700/70"
              }`}>
                Perlu perhatian operasional
              </p>
            </section>

            {/* KPI */}

            <Panel dark={dark}>
              <p className={`text-[9px] font-black uppercase tracking-[.13em] ${theme.secondary}`}>
                Key Performance Indicators
              </p>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div>
                  <p className={`text-[8px] ${theme.muted}`}>
                    Stock Health
                  </p>
                  <p className={`mt-1 text-[27px] font-black leading-none ${theme.heading}`}>
                    {stockHealthPercent}%
                  </p>
                  <p className={`mt-1 text-[8px] ${dark ? "text-purple-300" : "text-purple-700"}`}>
                    Healthy Items
                  </p>
                </div>

                <div className={`border-l pl-3 ${theme.line}`}>
                  <p className={`text-[8px] ${theme.muted}`}>
                    Active Users
                  </p>
                  <p className={`mt-1 text-[27px] font-black leading-none ${theme.heading}`}>
                    {onlineUsers.length}
                  </p>
                  <p className={`mt-1 text-[8px] ${dark ? "text-teal-300" : "text-teal-700"}`}>
                    Online Now
                  </p>
                </div>
              </div>
            </Panel>

            {/* TASK QUEUE */}

            <Panel dark={dark}>
              <div className="flex items-center justify-between">
                <p className={`text-[9px] font-black uppercase tracking-[.13em] ${theme.secondary}`}>
                  Task Queue
                </p>
                <ClipboardList size={16} className={dark ? "text-purple-200" : "text-purple-700"} />
              </div>

              <div className="mt-4 space-y-4">
                {[
                  {
                    label: "Purchase Draft",
                    count: totalDraft,
                    color: dark ? "text-amber-200" : "text-amber-700",
                    border: "border-amber-400",
                  },
                  {
                    label: "Approved Purchase",
                    count: totalApproved,
                    color: dark ? "text-teal-200" : "text-teal-700",
                    border: "border-teal-400",
                  },
                  {
                    label: "Goods Received",
                    count: totalReceipt,
                    color: dark ? "text-purple-200" : "text-purple-700",
                    border: "border-purple-400",
                  },
                ].map((item) => (
                  <div key={item.label} className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-[3px] border-2 ${item.border}`} />

                    <div className="min-w-0 flex-1">
                      <p className={`text-[9px] font-semibold ${theme.secondary}`}>
                        {item.label}
                      </p>
                      <p className={`text-[8px] ${theme.muted}`}>
                        Status proses procurement
                      </p>
                    </div>

                    <span className={`text-[12px] font-black ${item.color}`}>
                      {formatNumber(item.count)}
                    </span>
                  </div>
                ))}
              </div>
            </Panel>

            {/* ONLINE TEAM */}

            <Panel dark={dark}>
              <div className="flex items-center justify-between">
                <p className={`text-[9px] font-black uppercase tracking-[.13em] ${theme.secondary}`}>
                  Online Team
                </p>

                <span className={`flex items-center gap-1 text-[8px] font-bold ${
                  dark ? "text-purple-200" : "text-purple-700"
                }`}>
                  <i className="h-1.5 w-1.5 animate-pulse rounded-full bg-purple-400" />
                  LIVE
                </span>
              </div>

              <div className="mt-4 flex items-center -space-x-2">
                {onlineUsers.slice(0, 5).map((onlineUser, index) => {
                  const name =
                    onlineUser.fullname ||
                    onlineUser.name ||
                    onlineUser.username ||
                    "User";

                  return (
                    <div
                      key={onlineUser.id ?? `${name}-${index}`}
                      title={name}
                    >
                      <ProfileAvatar
                        name={name}
                        photo={onlineUser.photo}
                        online
                      />
                    </div>
                  );
                })}

                {onlineUsers.length > 5 && (
                  <span className={`ml-3 text-[9px] font-bold ${theme.muted}`}>
                    +{onlineUsers.length - 5}
                  </span>
                )}
              </div>

              <p className={`mt-3 text-[8px] ${theme.muted}`}>
                {onlineLoading
                  ? "Memperbarui status pengguna..."
                  : `${onlineUsers.length} pengguna aktif di sistem`}
              </p>
            </Panel>
          </div>
        </section>

        {/* LOWER OPERATIONAL AREA */}

        <section className="mt-4 grid gap-3 xl:grid-cols-[1.35fr_.85fr]">

          {/* RECENT PURCHASE */}

          <Panel dark={dark} className="min-w-0">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className={`text-[9px] font-black uppercase tracking-[.13em] ${theme.muted}`}>
                  Procurement Activity
                </p>
                <h2 className={`mt-1 text-sm font-bold ${theme.heading}`}>
                  Recent Purchase Orders
                </h2>
              </div>

              <Link
                href="/purchase"
                className={`text-[9px] font-bold transition ${
                  dark
                    ? "text-purple-300 hover:text-purple-100"
                    : "text-purple-700 hover:text-purple-900"
                }`}
              >
                View All <ChevronRight className="inline h-3 w-3" />
              </Link>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[560px] text-left">
                <thead>
                  <tr className={`border-b text-[8px] uppercase tracking-wider ${
                    dark
                      ? "border-[var(--erp-tone-5b4c63)] text-slate-400"
                      : "border-slate-200 text-slate-500"
                  }`}>
                    <th className="pb-3 font-bold">Document</th>
                    <th className="pb-3 font-bold">Supplier</th>
                    <th className="pb-3 font-bold">Date</th>
                    <th className="pb-3 text-right font-bold">Amount</th>
                    <th className="pb-3 text-right font-bold">Status</th>
                  </tr>
                </thead>

                <tbody>
                  {recentPurchases.slice(0, 5).map((purchase) => (
                    <tr
                      key={purchase.id}
                      className={`border-b transition last:border-0 ${
                        dark
                          ? "border-[var(--erp-tone-483d50)] hover:bg-[var(--erp-tone-3b3043)]"
                          : "border-slate-100 hover:bg-purple-50/50"
                      }`}
                    >
                      <td className="py-3 pr-3">
                        <p className={`text-[10px] font-bold ${theme.heading}`}>
                          {purchase.number}
                        </p>
                      </td>

                      <td className="py-3 pr-3">
                        <p className={`max-w-[150px] truncate text-[9px] font-semibold ${theme.secondary}`}>
                          {purchase.supplier?.name || "-"}
                        </p>
                        <p className={`text-[8px] ${theme.muted}`}>
                          {purchase.supplier?.code || ""}
                        </p>
                      </td>

                      <td className={`py-3 text-[9px] ${theme.secondary}`}>
                        {formatDate(purchase.purchaseDate)}
                      </td>

                      <td className={`py-3 text-right text-[10px] font-bold ${
                        dark ? "text-purple-200" : "text-purple-800"
                      }`}>
                        {formatCurrency(purchase.total)}
                      </td>

                      <td className="py-3 text-right">
                        <span
                          className={`inline-flex rounded-full border px-2 py-1 text-[8px] font-bold uppercase ${getStatusStyle(purchase.status, dark)}`}
                        >
                          {purchase.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {!recentPurchases.length && (
                <div className={`py-10 text-center text-[10px] ${theme.muted}`}>
                  Belum ada purchase order.
                </div>
              )}
            </div>
          </Panel>

          {/* INVENTORY CONTROL */}

          <Panel dark={dark}>
            <div className="flex items-center justify-between">
              <div>
                <p className={`text-[9px] font-black uppercase tracking-[.13em] ${theme.muted}`}>
                  Inventory Control
                </p>
                <h2 className={`mt-1 text-sm font-bold ${theme.heading}`}>
                  Stock & Transfer Status
                </h2>
              </div>

              <Warehouse
                size={19}
                className={dark ? "text-purple-300" : "text-purple-700"}
              />
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between">
                <span className={`text-[9px] font-semibold ${theme.secondary}`}>
                  Healthy Stock
                </span>
                <span className={`text-[10px] font-black ${
                  dark ? "text-purple-200" : "text-purple-700"
                }`}>
                  {stockHealthPercent}%
                </span>
              </div>

              <div className={`mt-2 h-2.5 overflow-hidden rounded-full ${
                dark ? "bg-[var(--erp-tone-483d50)]" : "bg-slate-100"
              }`}>
                <div
                  className="h-full rounded-full bg-gradient-to-r from-purple-600 via-purple-400 to-teal-300 transition-all duration-700"
                  style={{ width: `${stockHealthPercent}%` }}
                />
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className={`rounded-xl border p-3 ${
                dark
                  ? "border-amber-400/15 bg-amber-400/[.07]"
                  : "border-amber-100 bg-amber-50"
              }`}>
                <p className={`text-[8px] font-semibold ${dark ? "text-amber-200/70" : "text-amber-800"}`}>
                  Low Stock
                </p>
                <p className={`mt-1 text-xl font-black ${
                  dark ? "text-amber-200" : "text-amber-700"
                }`}>
                  {formatNumber(lowStock)}
                </p>
              </div>

              <div className={`rounded-xl border p-3 ${
                dark
                  ? "border-purple-400/15 bg-purple-400/[.07]"
                  : "border-purple-100 bg-purple-50"
              }`}>
                <p className={`text-[8px] font-semibold ${dark ? "text-purple-200/70" : "text-purple-800"}`}>
                  Total Stock
                </p>
                <p className={`mt-1 text-xl font-black ${
                  dark ? "text-purple-200" : "text-purple-800"
                }`}>
                  {formatNumber(totalStock)}
                </p>
              </div>
            </div>

            {transferChart.length > 0 && (
              <div className={`mt-5 border-t pt-4 ${theme.line}`}>
                <p className={`mb-3 text-[8px] font-black uppercase tracking-wider ${theme.muted}`}>
                  Transfer Trend
                </p>

                <div className="space-y-3">
                  {transferChart.slice(-3).map((item, index) => (
                    <div key={`${item.month}-${index}`}>
                      <p className={`mb-2 text-[9px] font-bold ${theme.heading}`}>
                        {item.month}
                      </p>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <p className={`text-[8px] ${theme.muted}`}>
                            Sent
                          </p>
                          <p className={`mt-0.5 text-[10px] font-bold ${
                            dark ? "text-purple-200" : "text-purple-700"
                          }`}>
                            {formatNumber(item.sent)}
                          </p>
                        </div>

                        <div>
                          <p className={`text-[8px] ${theme.muted}`}>
                            Partial
                          </p>
                          <p className={`mt-0.5 text-[10px] font-bold ${
                            dark ? "text-amber-200" : "text-amber-700"
                          }`}>
                            {formatNumber(item.partial)}
                          </p>
                        </div>

                        <div>
                          <p className={`text-[8px] ${theme.muted}`}>
                            Received
                          </p>
                          <p className={`mt-0.5 text-[10px] font-bold ${
                            dark ? "text-teal-200" : "text-teal-700"
                          }`}>
                            {formatNumber(item.received)}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Panel>
        </section>

        {/* FOOTER */}

        <footer
          className={`mt-6 flex flex-wrap items-center justify-between gap-2 border-t py-4 text-[8px] ${
            dark
              ? "border-[var(--erp-tone-483d50)] text-slate-500"
              : "border-slate-200 text-slate-500"
          }`}
        >
          <span className="font-bold uppercase tracking-[.16em]">
            PT. Mitra Garam Bogatama · MGB ERP
          </span>

          <span className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-purple-500" />
            {outletName} ({outletCode}) · Operational Dashboard · {today}
          </span>
        </footer>
      </div>


      {/* ======================================================
          DARK MODE SAFETY NET
          GLOBAL DARK OVERRIDE
          Mencegah background putih pada seluruh dashboard.
          Tidak mengubah tampilan Light Mode.
      ====================================================== */}

<style jsx global>{`
  /* ==========================================
     GLOBAL DARK MODE - PAGE ROOT
  ========================================== */

  html:has([data-dashboard-theme="dark"]),
  body:has([data-dashboard-theme="dark"]) {
    background: var(--erp-tone-18151e) !important;
    color: #f1f5f9 !important;
    color-scheme: dark !important;
  }

  body:has([data-dashboard-theme="dark"]) > * {
    background-color: var(--erp-tone-18151e);
  }

  [data-dashboard-theme="dark"] {
    background-color: var(--erp-tone-18151e) !important;
    color: #f1f5f9 !important;
    color-scheme: dark !important;
    isolation: isolate;
    min-height: 100vh;
  }

  /* ==========================================
     LIGHT BACKGROUND OVERRIDE
  ========================================== */

  [data-dashboard-theme="dark"] .bg-card,
  [data-dashboard-theme="dark"] .bg-slate-50,
  [data-dashboard-theme="dark"] .bg-slate-100,
  [data-dashboard-theme="dark"] .bg-gray-50,
  [data-dashboard-theme="dark"] .bg-gray-100,
  [data-dashboard-theme="dark"] .bg-neutral-50,
  [data-dashboard-theme="dark"] .bg-neutral-100,
  [data-dashboard-theme="dark"] .bg-zinc-50,
  [data-dashboard-theme="dark"] .bg-zinc-100 {
    background-color: var(--erp-legacy-292332) !important;
    background-image: none;
  }

  /* Transparan putih */
  [data-dashboard-theme="dark"] [class*="bg-white/"],
  [data-dashboard-theme="dark"] [class*="bg-card\\/"] {
    background-color: rgb(41 35 50 / 85%) !important;
  }

  /* ==========================================
     GRADIENT OVERRIDE
  ========================================== */

  [data-dashboard-theme="dark"] .from-white,
  [data-dashboard-theme="dark"] .from-slate-50,
  [data-dashboard-theme="dark"] .from-slate-100,
  [data-dashboard-theme="dark"] .from-gray-50,
  [data-dashboard-theme="dark"] .from-gray-100,
  [data-dashboard-theme="dark"] .from-neutral-50,
  [data-dashboard-theme="dark"] .from-zinc-50 {
    --tw-gradient-from: var(--erp-legacy-302939) var(--tw-gradient-from-position) !important;
    --tw-gradient-to: rgb(48 41 57 / 0%) var(--tw-gradient-to-position) !important;
  }

  [data-dashboard-theme="dark"] .via-white,
  [data-dashboard-theme="dark"] .via-slate-50,
  [data-dashboard-theme="dark"] .via-gray-50 {
    --tw-gradient-via: var(--erp-legacy-302939) var(--tw-gradient-via-position) !important;
  }

  [data-dashboard-theme="dark"] .to-white,
  [data-dashboard-theme="dark"] .to-slate-50,
  [data-dashboard-theme="dark"] .to-slate-100,
  [data-dashboard-theme="dark"] .to-gray-50,
  [data-dashboard-theme="dark"] .to-gray-100,
  [data-dashboard-theme="dark"] .to-neutral-50,
  [data-dashboard-theme="dark"] .to-zinc-50 {
    --tw-gradient-to: var(--erp-legacy-211c29) var(--tw-gradient-to-position) !important;
  }

  /* ==========================================
     BORDER
  ========================================== */

  [data-dashboard-theme="dark"] .border-white,
  [data-dashboard-theme="dark"] .border-slate-50,
  [data-dashboard-theme="dark"] .border-slate-100,
  [data-dashboard-theme="dark"] .border-slate-200,
  [data-dashboard-theme="dark"] .border-slate-300,
  [data-dashboard-theme="dark"] .border-gray-100,
  [data-dashboard-theme="dark"] .border-gray-200,
  [data-dashboard-theme="dark"] .border-neutral-100,
  [data-dashboard-theme="dark"] .border-zinc-100 {
    border-color: var(--erp-legacy-483d50) !important;
  }

  /* ==========================================
     TEXT
  ========================================== */

  [data-dashboard-theme="dark"] .text-slate-900,
  [data-dashboard-theme="dark"] .text-gray-900,
  [data-dashboard-theme="dark"] .text-neutral-900,
  [data-dashboard-theme="dark"] .text-zinc-900 {
    color: #f1f5f9 !important;
  }

  [data-dashboard-theme="dark"] .text-slate-800,
  [data-dashboard-theme="dark"] .text-gray-800,
  [data-dashboard-theme="dark"] .text-neutral-800 {
    color: #e2e8f0 !important;
  }

  [data-dashboard-theme="dark"] .text-slate-700,
  [data-dashboard-theme="dark"] .text-slate-600,
  [data-dashboard-theme="dark"] .text-gray-700,
  [data-dashboard-theme="dark"] .text-gray-600 {
    color: #cbd5e1 !important;
  }

  [data-dashboard-theme="dark"] .text-slate-500,
  [data-dashboard-theme="dark"] .text-slate-400,
  [data-dashboard-theme="dark"] .text-gray-500,
  [data-dashboard-theme="dark"] .text-gray-400 {
    color: #94a3b8 !important;
  }

  /* ==========================================
     TABLE
  ========================================== */

  [data-dashboard-theme="dark"] table {
    color: #e2e8f0 !important;
    background-color: transparent !important;
  }

  [data-dashboard-theme="dark"] table thead,
  [data-dashboard-theme="dark"] table tbody,
  [data-dashboard-theme="dark"] table tr {
    background-color: transparent !important;
  }

  [data-dashboard-theme="dark"] table th,
  [data-dashboard-theme="dark"] table td {
    border-color: var(--erp-legacy-483d50) !important;
  }

  [data-dashboard-theme="dark"] table tbody tr:hover {
    background-color: var(--erp-legacy-3b3043) !important;
  }

  /* ==========================================
     FORM ELEMENTS
  ========================================== */

  [data-dashboard-theme="dark"] input,
  [data-dashboard-theme="dark"] select,
  [data-dashboard-theme="dark"] textarea {
    color-scheme: dark;
    background-color: var(--erp-legacy-292332) !important;
    color: #f1f5f9 !important;
    border-color: var(--erp-legacy-5b4c63) !important;
  }

  [data-dashboard-theme="dark"] input::placeholder,
  [data-dashboard-theme="dark"] textarea::placeholder {
    color: #64748b !important;
  }

  /* ==========================================
     SCROLLBAR
  ========================================== */

  [data-dashboard-theme="dark"] * {
    scrollbar-color: var(--erp-legacy-5b4c63) var(--erp-tone-18151e);
  }

  [data-dashboard-theme="dark"] *::-webkit-scrollbar {
    width: 7px;
    height: 7px;
  }

  [data-dashboard-theme="dark"] *::-webkit-scrollbar-track {
    background: var(--erp-tone-18151e);
  }

  [data-dashboard-theme="dark"] *::-webkit-scrollbar-thumb {
    background: var(--erp-legacy-5b4c63);
    border-radius: 20px;
  }

  [data-dashboard-theme="dark"] *::-webkit-scrollbar-thumb:hover {
    background: var(--erp-legacy-806d89);
  }

  /* ==========================================
     MEDIA
  ========================================== */

  [data-dashboard-theme="dark"] img {
    background-color: transparent;
  }

  /* ==========================================
     SELECTION
  ========================================== */

  [data-dashboard-theme="dark"] ::selection {
    background-color: rgba(128, 97, 142, 0.3);
    color: #ffffff;
  }
`}</style>
</main>
  );
}
