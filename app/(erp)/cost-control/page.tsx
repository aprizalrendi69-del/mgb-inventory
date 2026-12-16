"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  FileDown,
  Printer,
  RefreshCw,
  Store,
  LockKeyhole,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

/*
 * =========================================================
 * HELPERS
 * =========================================================
 */

const money = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(n || 0));

const number = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(Number(n || 0));

const pct = (n: number) =>
  `${Number(n || 0).toFixed(2)}%`;

const COST_CATEGORIES = [
  "VEGETABLES",
  "FRUITS",
  "GROCERIES",
  "PASTRY",
  "FROZEN FOOD",
  "SEAFOOD",
  "CHICKEN & POULTRY",
  "WIP & SOUP",
  "BEVERAGE",
  "MEATS",
  "KITCHEN FUEL",
  "STAFF MEALS",
  "CLEANING SUPPLY",
  "GUEST SUPPLY",
  "PACKAGING",
  "EQUIPMENT",
] as const;

function normalizeCategory(value: any): string {
  const n = String(value ?? "").toUpperCase().trim();
  if (!n) return "";
  if (n.includes("VEGET") || n.includes("SAYUR")) return "VEGETABLES";
  if (n.includes("FRUIT") || n.includes("BUAH")) return "FRUITS";
  if (n.includes("GROC")) return "GROCERIES";
  if (n.includes("PASTR") || n.includes("BAKERY")) return "PASTRY";
  if (n.includes("FROZEN")) return "FROZEN FOOD";
  if (n.includes("SEAFOOD") || n.includes("SEA FOOD")) return "SEAFOOD";
  if (n.includes("CHICKEN") || n.includes("POULTRY") || n.includes("AYAM")) return "CHICKEN & POULTRY";
  if (n.includes("WIP") || n.includes("SOUP")) return "WIP & SOUP";
  if (n.includes("BEVER") || n.includes("MINUM")) return "BEVERAGE";
  if (n.includes("MEAT") || n.includes("DAGING")) return "MEATS";
  if (n.includes("KITCHEN") || n.includes("FUEL") || n.includes("GAS")) return "KITCHEN FUEL";
  if (n.includes("STAFF") || n.includes("KARYAWAN")) return "STAFF MEALS";
  if (n.includes("CLEAN")) return "CLEANING SUPPLY";
  if (n.includes("GUEST")) return "GUEST SUPPLY";
  if (n.includes("PACK")) return "PACKAGING";
  if (n.includes("EQUIP") || n.includes("PERALATAN")) return "EQUIPMENT";
  return n;
}

function normalizeCategoryRows(rows: any[] = []) {
  const map = new Map<string, any>();
  for (const row of rows) {
    const category = normalizeCategory(row?.category);
    if (!category) continue;
    const existing = map.get(category);
    if (!existing) {
      map.set(category, { ...row, category });
    } else {
      // Nilai nominal dari baris dengan kategori sama dijumlahkan.
      // Rasio juga dijumlahkan dari rasio API karena tiap baris sumber
      // sudah memakai denominator laporan yang sama. Jangan menghitung
      // cost / sales untuk Share Cost: itu rasio yang berbeda.
      for (const key of [
        "opening",
        "purchase",
        "received",
        "ending",
        "waste",
        "cost",
        "sales",
        "netSales",
      ]) {
        const current = Number(existing[key] ?? 0);
        const incoming = Number(row?.[key] ?? 0);
        existing[key] = current + (Number.isFinite(incoming) ? incoming : 0);
      }

      // Rasio hanya diagregasi jika memang dikirim API. Jangan membuat
      // nilai 0 palsu karena itu akan dianggap sebagai rasio valid.
      for (const key of ["ratioFoodCost", "ratioToSales"]) {
        const hasIncoming =
          row?.[key] !== null &&
          row?.[key] !== undefined &&
          row?.[key] !== "" &&
          Number.isFinite(Number(row[key]));

        if (hasIncoming) {
          const current = Number(existing[key] ?? 0);
          existing[key] = current + Number(row[key]);
        }
      }

      // Alias foodCost mengikuti rasio Cost / Sales, bukan Share Cost.
      if (existing.ratioToSales !== undefined) {
        existing.foodCost = Number(existing.ratioToSales);
      }
    }
  }

  return COST_CATEGORIES.map((category) =>
    map.get(category) ?? {
      category,
      opening: 0,
      purchase: 0,
      received: 0,
      ending: 0,
      waste: 0,
      cost: 0,
      sales: 0,
      netSales: 0,
      ratioFoodCost: undefined,
      foodCost: undefined,
      ratioToSales: undefined,
    }
  ).concat(
    Array.from(map.entries())
      .filter(([category]) => !(COST_CATEGORIES as readonly string[]).includes(category))
      .map(([, row]) => row)
  );
}

/*
 * =========================================================
 * BENCHMARK
 * =========================================================
 */

function parseBenchmark(value: any): number[] {
  if (Array.isArray(value)) {
    return value.map((item) => {
      const parsed = Number(String(item ?? "").replace("%", "").replace(",", "."));
      return Number.isFinite(parsed) ? parsed : 0;
    });
  }

  if (value === null || value === undefined || value === "") return [];
  const parsed = Number(String(value).replace("%", "").replace(",", ".").trim());
  return Number.isFinite(parsed) && parsed > 0 ? [parsed] : [];
}

function getBenchmark(row: any, outlet: any): number[] {
  const candidates = [
    row?.foodBenchmark,
    row?.benchmark,
    row?.benchmarkValue,
    row?.foodCostBenchmark,
    row?.foodCostTarget,
    outlet?.benchmarks?.food?.[row?.category],
    outlet?.benchmark,
    outlet?.foodCostBenchmark,
    outlet?.foodCostTarget,
  ];

  for (const value of candidates) {
    const parsed = parseBenchmark(value);
    if (parsed.length && parsed.some((item) => item > 0)) return parsed;
  }
  return [];
}

function benchmarkLabel(value: any): string {
  const values = parseBenchmark(value);
  if (!values.length || values.every((item) => item === 0)) return "N/A";
  return values.map((item) => `${item.toFixed(1)}%`).join(" / ");
}

/*
 * =========================================================
 * STATUS
 * =========================================================
 */

type CostStatus =
  | "NORMAL"
  | "WARNING"
  | "OVER";

function getCostStatus(ratioFoodCost: number, benchmark: number[] | number): CostStatus {
  const ratio = Number(ratioFoodCost || 0);
  const thresholds = Array.isArray(benchmark)
    ? benchmark
    : (Number(benchmark) > 0 ? [Number(benchmark)] : []);
  if (!thresholds.length || thresholds.every((value) => value <= 0)) return "NORMAL";

  // Sama persis dengan API: [target, warning, critical].
  // Status ditentukan oleh batas warning dan critical, bukan 90% dari target.
  const warning = Number(thresholds[1] ?? thresholds[0] ?? 0);
  const critical = Number(thresholds[2] ?? thresholds[1] ?? thresholds[0] ?? 0);
  if (critical > 0 && ratio >= critical) return "OVER";
  if (warning > 0 && ratio >= warning) return "WARNING";
  return "NORMAL";
}

function statusClass(status: string) {
  switch (String(status).toUpperCase()) {
    case "OVER":
    case "CRITICAL":
      return "border-red-200 bg-red-100 text-red-700";

    case "WARNING":
      return "border-yellow-200 bg-yellow-100 text-yellow-700";

    case "NORMAL":
    case "AMAN":
      return "border-green-200 bg-green-100 text-green-700";

    default:
      return "border-slate-200 bg-slate-100 text-slate-500";
  }
}

function statusDotClass(status: string) {
  switch (String(status).toUpperCase()) {
    case "OVER":
    case "CRITICAL":
      return "bg-red-500";

    case "WARNING":
      return "bg-yellow-500";

    case "NORMAL":
    case "AMAN":
      return "bg-green-500";

    default:
      return "bg-slate-400";
  }
}

function statusLabel(status: string) {
  switch (String(status).toUpperCase()) {
    case "OVER":
    case "CRITICAL":
      return "OVER";

    case "WARNING":
      return "WARNING";

    case "NORMAL":
    case "AMAN":
      return "NORMAL";

    default:
      return "NORMAL";
  }
}

function StatusBadge({
  status,
}: {
  status: string;
}) {
  const normalized = statusLabel(status);

  return (
    <span
      className={`
        inline-flex
        items-center
        justify-center
        gap-1.5
        rounded-lg
        border
        px-2.5
        py-1
        text-[10px]
        font-bold
        ${statusClass(normalized)}
      `}
    >
      <span
        className={`
          h-1.5
          w-1.5
          rounded-full
          ${statusDotClass(normalized)}
        `}
      />

      {normalized}
    </span>
  );
}

/*
 * =========================================================
 * CATEGORY GROUP
 * =========================================================
 */

function getCategoryGroup(
  row: any
): "FOOD COST" | "OTHERS" {
  const group = String(
    row?.group ??
      row?.section ??
      row?.type ??
      row?.categoryGroup ??
      ""
  )
    .trim()
    .toUpperCase();

  if (
    group === "OTHERS" ||
    group === "OTHER"
  ) {
    return "OTHERS";
  }

  const category = String(
    row?.category ?? ""
  )
    .trim()
    .toUpperCase();

  if (
    category === "OTHERS" ||
    category === "OTHER" ||
    category === "EQUIPMENT" ||
    category.includes("EQUIP") ||
    category.includes("PERALATAN")
  ) {
    return "OTHERS";
  }

  return "FOOD COST";
}

function groupRows(rows: any[]) {
  rows = normalizeCategoryRows(rows || []);
  const foodCost: any[] = [];
  const others: any[] = [];

  for (const row of rows || []) {
    if (
      getCategoryGroup(row) ===
      "OTHERS"
    ) {
      others.push(row);
    } else {
      foodCost.push(row);
    }
  }

  return {
    foodCost,
    others,
  };
}

/*
 * =========================================================
 * SUM ROWS
 * =========================================================
 */

function sumRows(rows: any[], denominatorRows: any[] = rows) {
  const opening = rows.reduce(
    (sum, row) =>
      sum + Number(row.opening || 0),
    0
  );

  const purchase = rows.reduce(
    (sum, row) =>
      sum + Number(row.purchase || 0),
    0
  );

  const ending = rows.reduce(
    (sum, row) =>
      sum + Number(row.ending || 0),
    0
  );

  const waste = rows.reduce(
    (sum, row) =>
      sum + Number(row.waste || 0),
    0
  );

  const cost = rows.reduce(
    (sum, row) =>
      sum + Number(row.cost || 0),
    0
  );

  const sales = rows.reduce(
    (sum, row) =>
      sum +
      Number(
        row.sales ??
          row.netSales ??
          0
      ),
    0
  );

  // Dua rasio ini memiliki denominator yang berbeda:
  // - ratioFoodCost = cost kategori / total cost seluruh kategori x 100 (Share Cost).
  // - ratioToSales = cost kategori / Net Sales x 100 (Cost / Sales).
  // Untuk subtotal, jumlahkan rasio API per kategori agar denominator laporan
  // tetap sama. Jika API tidak mengirim rasio sama sekali, gunakan fallback
  // nominal; jangan memakai satu rasio untuk mengisi kedua kolom.
  const hasShareCostRatio = rows.some(
    (row) => row?.ratioFoodCost !== null &&
      row?.ratioFoodCost !== undefined &&
      row?.ratioFoodCost !== "" &&
      Number.isFinite(Number(row.ratioFoodCost))
  );
  const hasCostSalesRatio = rows.some(
    (row) => row?.ratioToSales !== null &&
      row?.ratioToSales !== undefined &&
      row?.ratioToSales !== "" &&
      Number.isFinite(Number(row.ratioToSales))
  );

  const denominatorTotalCost = denominatorRows.reduce(
    (sum, row) => sum + Number(row?.cost || 0),
    0
  );

  const ratioFoodCost = hasShareCostRatio
    ? rows.reduce((sum, row) => sum + Number(row?.ratioFoodCost ?? 0), 0)
    : (denominatorTotalCost > 0
        ? (cost / denominatorTotalCost) * 100
        : 0);

  const ratioToSales = hasCostSalesRatio
    ? rows.reduce((sum, row) => sum + Number(row?.ratioToSales ?? 0), 0)
    : (sales > 0 ? (cost / sales) * 100 : 0);

  return {
    opening,
    purchase,
    ending,
    waste,
    cost,
    sales,
    ratioFoodCost,
    foodCost: ratioToSales,
    ratioToSales,
  };
}

function getTotalStatus(
  rows: any[],
  outlet: any,
  denominatorRows: any[] = rows
) {
  const totals = sumRows(rows, denominatorRows);
  return {
    ...totals,
    benchmark: [],
    status: "NORMAL" as CostStatus,
  };
}

/*
 * =========================================================
 * MONTH / DATE
 * =========================================================
 */

function monthLabel(month: string) {
  if (!month) return "";

  const date = new Date(
    `${month}-01T00:00:00`
  );

  return date.toLocaleDateString(
    "id-ID",
    {
      month: "long",
      year: "numeric",
    }
  );
}

function dateLabel(date: string) {
  if (!date) return "-";

  return new Date(
    date
  ).toLocaleDateString(
    "id-ID",
    {
      day: "2-digit",
      month: "long",
      year: "numeric",
    }
  );
}

/*
 * =========================================================
 * PAGE
 * =========================================================
 */

export default function CostControlPage() {
  const [outlets, setOutlets] =
    useState<any[]>([]);

  const [outletId, setOutletId] =
    useState("");

  const [userRole, setUserRole] =
    useState("");

  const [userReady, setUserReady] =
    useState(false);

  const isOutletAdmin =
    userRole === "OUTLET_ADMIN" ||
    userRole === "ADMIN_OUTLET";

  const [month, setMonth] =
    useState(
      new Date()
        .toISOString()
        .slice(0, 7)
    );

  const [salesByOutlet, setSalesByOutlet] =
    useState<Record<string, string>>({});

  const [data, setData] =
    useState<any>(null);

  const [loading, setLoading] =
    useState(false);

  const [exporting, setExporting] =
    useState(false);

  const [exportError, setExportError] =
    useState("");

  const [savingSales, setSavingSales] =
    useState(false);

  const [salesSaveMessage, setSalesSaveMessage] =
    useState("");

  /*
   * =======================================================
   * INIT
   * =======================================================
   */

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        // Resolve role FIRST so an outlet admin never renders
        // the global outlet selector while /api/outlet loads.
        const meResponse = await fetch(
          "/api/me",
          { cache: "no-store" }
        );

        const meJson = await meResponse.json();
        const meUser = meJson?.user ?? null;

        if (!meUser) return;

        const role = String(
          meUser?.role ?? ""
        ).toUpperCase().trim();

        const outletAdmin =
          role === "OUTLET_ADMIN" ||
          role === "ADMIN_OUTLET";

        const ownOutletId = Number(
          meUser?.outletId ??
            meUser?.outlet?.id ??
            0
        );

        if (cancelled) return;

        setUserRole(role);

        if (outletAdmin && ownOutletId > 0) {
          setOutletId(String(ownOutletId));
        }

        const outletResponse = await fetch(
          "/api/outlet",
          { cache: "no-store" }
        );

        const outletJson = await outletResponse.json();
        const outletData = Array.isArray(outletJson?.data)
          ? outletJson.data
          : [];

        if (cancelled) return;

        setOutlets(
          outletAdmin
            ? outletData.filter(
                (outlet: any) =>
                  Number(outlet.id) === ownOutletId
              )
            : outletData
        );
      } catch (error) {
        console.error(
          "INIT COST CONTROL ERROR:",
          error
        );
      } finally {
        if (!cancelled) setUserReady(true);
      }
    }

    init();

    return () => {
      cancelled = true;
    };
  }, []);

  /*
   * =======================================================
   * LOAD WHEN FILTER CHANGES
   * =======================================================
   */

  useEffect(() => {
    if (!userReady) return;
    load();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outletId, month, userReady]);

  /*
   * =======================================================
   * LOAD DATA
   * =======================================================
   */

  async function load(
    salesOverride?: Record<
      string,
      string
    >
  ) {
    setLoading(true);

    try {
      const q =
        new URLSearchParams();

      q.set("month", month);

      if (outletId) {
        q.set(
          "outletId",
          outletId
        );
      }

      const currentSales =
        salesOverride ??
        salesByOutlet;

      q.set(
        "salesByOutlet",
        JSON.stringify(
          currentSales
        )
      );

      const response =
        await fetch(
          `/api/cost-control?${q.toString()}`,
          {
            cache: "no-store",
          }
        );

      const json =
        await response.json();

      if (json?.success) {
        setData(json.data);
        setSalesByOutlet((previous) => {
          const next = { ...previous };
          for (const result of json.data?.outlets ?? []) {
            const id = String(result?.outlet?.id ?? "");
            if (id && (next[id] === undefined || next[id] === "")) {
              next[id] = String(Number(result?.monthly?.netSales ?? 0) || "");
            }
          }
          return next;
        });
      } else {
        console.error(
          "COST CONTROL API:",
          json?.message
        );

        setData(null);
      }
    } catch (error) {
      console.error(
        "LOAD COST CONTROL ERROR:",
        error
      );

      setData(null);
    } finally {
      setLoading(false);
    }
  }

  /*
   * =======================================================
   * SALES
   * =======================================================
   */

  function updateSales(
    id: number,
    value: string
  ) {
    setSalesByOutlet(
      (prev) => ({
        ...prev,
        [String(id)]: value,
      })
    );
  }

  async function saveNetSales() {
    if (!data?.outlets?.length) return;
    setSavingSales(true);
    setSalesSaveMessage("");
    try {
      const records = data.outlets.map((result: any) => {
        const id = Number(result?.outlet?.id);
        const raw = salesByOutlet[String(id)];
        const value = raw === undefined
          ? Number(result?.monthly?.netSales ?? 0)
          : (raw === "" ? 0 : Number(raw));
        return { outletId: id, netSales: value };
      });
      const response = await fetch("/api/cost-control/net-sales", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month, records }),
      });
      const json = await response.json();
      if (!response.ok || !json?.success) {
        throw new Error(json?.message || "Net Sales gagal disimpan");
      }
      setSalesSaveMessage(`Net Sales periode ${monthLabel(month)} berhasil disimpan (${json.saved} outlet).`);
      await load(salesByOutlet);
    } catch (error) {
      setSalesSaveMessage(error instanceof Error ? error.message : "Gagal menyimpan Net Sales.");
    } finally {
      setSavingSales(false);
    }
  }

  function calculateFoodCost() {
    load(salesByOutlet);
  }

  /*
   * =======================================================
   * EXPORT PDF
   * =======================================================
   */

  async function exportPDF() {
    if (!data) return;

    setExporting(true);
    setExportError("");

    try {
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a3",
        compress: true,
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const marginX = 13;
      const contentWidth = pageWidth - marginX * 2;
      const selectedOutlet = outletId
        ? outlets.find((item) => String(item.id) === String(outletId))
        : null;
      const reportTitle = selectedOutlet?.name || "SEMUA OUTLET";
      const reportMonth = monthLabel(data.month || month);
      const generatedAt = new Date().toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
      });

      const C = {
        forest: [24, 53, 45] as [number, number, number],
        forest2: [37, 83, 69] as [number, number, number],
        emerald: [63, 126, 103] as [number, number, number],
        mint: [232, 242, 236] as [number, number, number],
        pale: [247, 250, 248] as [number, number, number],
        line: [218, 229, 222] as [number, number, number],
        ink: [39, 53, 46] as [number, number, number],
        muted: [105, 121, 112] as [number, number, number],
        red: [184, 60, 60] as [number, number, number],
        amber: [177, 126, 35] as [number, number, number],
        green: [38, 128, 83] as [number, number, number],
      };

      const safeNumber = (value: any) => {
        const parsed = Number(value ?? 0);
        return Number.isFinite(parsed) ? parsed : 0;
      };
      const moneyPdf = (value: any) =>
        `Rp ${new Intl.NumberFormat("id-ID", {
          maximumFractionDigits: 0,
        }).format(safeNumber(value))}`;
      const pctPdf = (value: any) => `${safeNumber(value).toFixed(2)}%`;
      const cleanText = (value: any) =>
        String(value ?? "-").replace(/[•→]/g, "-");
      const statusColor = (status: any): [number, number, number] => {
        const normalized = String(status ?? "").toUpperCase();
        if (["OVER", "CRITICAL"].includes(normalized)) return C.red;
        if (normalized === "WARNING") return C.amber;
        if (["NORMAL", "AMAN"].includes(normalized)) return C.green;
        return C.muted;
      };
      const resolveStatus = (row: any, ratioKey: string, benchmarkKey: string, statusKey: string) => {
        const apiStatus = row?.[statusKey];
        return String(
          apiStatus || getCostStatus(safeNumber(row?.[ratioKey]), parseBenchmark(row?.[benchmarkKey]))
        ).toUpperCase();
      };

      // Running header/footer is drawn on every page, including pages
      // automatically created by jspdf-autotable when a table overflows.
      const drawPageChrome = (pageNo: number) => {
        pdf.setFillColor(...C.forest);
        pdf.rect(0, 0, pageWidth, 13, "F");
        pdf.setTextColor(255, 255, 255);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(7.5);
        pdf.text("MGB  /  INVENTORY & COST MANAGEMENT", marginX, 8.5);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7);
        pdf.text(`COST CONTROL  |  ${reportMonth.toUpperCase()}`, pageWidth - marginX, 8.5, {
          align: "right",
        });

        pdf.setDrawColor(...C.line);
        pdf.setLineWidth(0.25);
        pdf.line(marginX, pageHeight - 12, pageWidth - marginX, pageHeight - 12);
        pdf.setTextColor(...C.muted);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(6.8);
        pdf.text("CONFIDENTIAL BUSINESS REPORT  •  INTERNAL USE ONLY", marginX, pageHeight - 7);
        pdf.text(`PAGE ${pageNo}`, pageWidth - marginX, pageHeight - 7, { align: "right" });
      };

      const drawSectionTitle = (title: string, subtitle?: string, y = 0) => {
        pdf.setFillColor(...C.mint);
        pdf.roundedRect(marginX, y, contentWidth, 8, 1.5, 1.5, "F");
        pdf.setTextColor(...C.forest);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(8);
        pdf.text(title.toUpperCase(), marginX + 3, y + 5.2);
        if (subtitle) {
          pdf.setTextColor(...C.muted);
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(6.5);
          pdf.text(subtitle, pageWidth - marginX - 3, y + 5.2, { align: "right" });
        }
      };

      const drawKpiCard = (x: number, y: number, w: number, label: string, value: string, accent = false) => {
        pdf.setFillColor(...(accent ? C.mint : C.pale));
        pdf.setDrawColor(...C.line);
        pdf.setLineWidth(0.2);
        pdf.roundedRect(x, y, w, 19, 2, 2, "FD");
        pdf.setFillColor(...(accent ? C.emerald : C.line));
        pdf.roundedRect(x, y, 1.3, 19, 0.5, 0.5, "F");
        pdf.setTextColor(...C.muted);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(5.8);
        pdf.text(label.toUpperCase(), x + 3.5, y + 6);
        pdf.setTextColor(...(accent ? C.forest : C.ink));
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(value.length > 18 ? 7 : 8.2);
        pdf.text(value, x + 3.5, y + 13.5, { maxWidth: w - 6 });
      };

      const tableBase = {
        theme: "grid" as const,
        margin: { left: marginX, right: marginX, top: 21, bottom: 16 },
        styles: {
          font: "helvetica",
          fontSize: 7.2,
          cellPadding: { top: 2.4, right: 2.2, bottom: 2.4, left: 2.2 },
          textColor: C.ink,
          lineColor: C.line,
          lineWidth: 0.15,
          overflow: "linebreak" as const,
          valign: "middle" as const,
        },
        headStyles: {
          fillColor: C.forest,
          textColor: [255, 255, 255] as [number, number, number],
          fontStyle: "bold" as const,
          fontSize: 6.8,
          cellPadding: 2.5,
        },
        alternateRowStyles: { fillColor: [249, 251, 249] as [number, number, number] },
        didDrawPage: () => drawPageChrome(pdf.getNumberOfPages()),
      };

      // PAGE 1 — executive summary.
      pdf.setFillColor(...C.forest);
      pdf.rect(0, 13, pageWidth, 42, "F");
      pdf.setTextColor(193, 220, 207);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.text("MONTHLY PERFORMANCE REPORT", marginX, 23);
      pdf.setTextColor(255, 255, 255);
      pdf.setFontSize(21);
      pdf.text("COST CONTROL", marginX, 34);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.text(`${cleanText(reportTitle)}  |  ${reportMonth}`, marginX, 42);
      pdf.setTextColor(215, 231, 222);
      pdf.setFontSize(6.5);
      pdf.text(`Generated ${generatedAt}`, pageWidth - marginX, 49, { align: "right" });

      const summary = data.monthly || {};
      const summaryCards = [
        ["STOCK AWAL", moneyPdf(summary.opening)],
        ["PEMBELIAN", moneyPdf(summary.purchase)],
        ["STOCK AKHIR", moneyPdf(summary.ending)],
        ["WASTE / SPOILAGE", moneyPdf(summary.waste)],
        ["COST OF SALE", moneyPdf(summary.cost)],
        ["NET SALES", moneyPdf(summary.netSales)],
        ["FOOD COST", pctPdf(summary.foodCost)],
      ];
      const kpiGap = 2;
      const kpiW = (contentWidth - kpiGap * 6) / 7;
      summaryCards.forEach(([label, value], index) => {
        drawKpiCard(marginX + index * (kpiW + kpiGap), 61, kpiW, label, value, index === 6);
      });

      let overviewY = 88;
      drawSectionTitle("Executive overview", "Monthly consolidated figures", overviewY);
      overviewY += 11;

      const outletOverview = (data.outlets || []).map((outlet: any) => {
        const monthly = outlet.monthly || {};
        const rows = normalizeCategoryRows(monthly.rows || []).filter((row: any) =>
          [row.opening, row.received ?? row.purchase, row.ending, row.waste, row.cost]
            .some((value) => safeNumber(value) !== 0)
        );
        const statuses = rows.flatMap((row: any) => [
          resolveStatus(row, "ratioFoodCost", "foodBenchmark", "foodStatus"),
          resolveStatus(row, "ratioToSales", "salesBenchmark", "salesStatus"),
        ]);
        const overallStatus = statuses.includes("OVER") || statuses.includes("CRITICAL")
          ? "OVER"
          : statuses.includes("WARNING") ? "WARNING" : "NORMAL";
        return [
          cleanText(outlet?.outlet?.name || "Outlet"),
          moneyPdf(monthly.netSales),
          moneyPdf(monthly.cost),
          pctPdf(monthly.foodCost),
          String(outlet.opnameCount ?? 0),
          overallStatus,
        ];
      });

      autoTable(pdf, {
        ...tableBase,
        tableWidth: contentWidth,
        startY: overviewY,
        head: [["OUTLET", "NET SALES", "COST OF SALE", "FOOD COST", "SO APPROVED", "INDICATOR"]],
        body: outletOverview.length ? outletOverview : [["Tidak ada data outlet", "-", "-", "-", "-", "-"]],
        columnStyles: {
          0: { cellWidth: 100, fontStyle: "bold" },
          1: { halign: "right", cellWidth: 85 },
          2: { halign: "right", cellWidth: 85 },
          3: { halign: "right", cellWidth: 42 },
          4: { halign: "center", cellWidth: 36 },
          5: { halign: "center", cellWidth: 46, fontStyle: "bold" },
        },
        didParseCell: (hook: any) => {
          if (hook.section === "body" && hook.column.index === 5) {
            hook.cell.styles.textColor = statusColor(hook.cell.raw);
            hook.cell.styles.fontStyle = "bold";
          }
        },
      });

      const overviewFinalY = (pdf as any).lastAutoTable?.finalY || overviewY + 15;
      const monthlyNoteY = Math.min(overviewFinalY + 9, pageHeight - 29);
      pdf.setTextColor(...C.muted);
      pdf.setFont("helvetica", "italic");
      pdf.setFontSize(6.5);
      pdf.text(
        "Catatan: indikator outlet merangkum status benchmark kategori yang tersedia pada data API. Nilai Food Cost outlet tetap menggunakan rasio total Cost of Sale terhadap Net Sales.",
        marginX,
        monthlyNoteY,
        { maxWidth: contentWidth }
      );

      // DETAIL — each outlet begins on a fresh page for a clean report hierarchy.
      for (let outletIndex = 0; outletIndex < (data.outlets || []).length; outletIndex++) {
        const outlet = data.outlets[outletIndex];
        pdf.addPage();

        const outletName = cleanText(outlet?.outlet?.name || `OUTLET ${outletIndex + 1}`);
        const monthly = outlet?.monthly || {};
        const monthlyRows = normalizeCategoryRows(monthly.rows || []).filter((row: any) =>
          [row.opening, row.received ?? row.purchase, row.ending, row.waste, row.cost]
            .some((value) => safeNumber(value) !== 0)
        );

        pdf.setTextColor(...C.forest);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(15);
        pdf.text(outletName, marginX, 26);
        pdf.setTextColor(...C.muted);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7);
        pdf.text(`MONTHLY COST CONTROL  /  ${reportMonth}`, marginX, 32);
        pdf.text(`Stock Opname Approved: ${outlet.opnameCount ?? 0}`, pageWidth - marginX, 32, { align: "right" });

        const detailCards = [
          ["OPENING STOCK", moneyPdf(monthly.opening)],
          ["PURCHASE / RECEIVED", moneyPdf(monthly.purchase)],
          ["ENDING STOCK", moneyPdf(monthly.ending)],
          ["WASTE", moneyPdf(monthly.waste)],
          ["COST OF SALE", moneyPdf(monthly.cost)],
          ["NET SALES", moneyPdf(monthly.netSales)],
          ["FOOD COST", pctPdf(monthly.foodCost)],
        ];
        detailCards.forEach(([label, value], index) => {
          drawKpiCard(marginX + index * (kpiW + kpiGap), 38, kpiW, label, value, index === 6);
        });

        drawSectionTitle("Monthly category performance", "Source: API monthly.rows", 62);
        const monthlyBody = monthlyRows.map((row: any) => {
          const foodStatus = resolveStatus(row, "ratioFoodCost", "foodBenchmark", "foodStatus");
          const salesStatus = resolveStatus(row, "ratioToSales", "salesBenchmark", "salesStatus");
          return [
            cleanText(row.category),
            moneyPdf(row.opening),
            moneyPdf(row.received ?? row.purchase),
            moneyPdf(row.ending),
            moneyPdf(row.waste),
            moneyPdf(row.cost),
            pctPdf(row.ratioFoodCost),
            pctPdf(row.ratioToSales),
            benchmarkLabel(row.foodBenchmark),
            benchmarkLabel(row.salesBenchmark),
            foodStatus,
            salesStatus,
          ];
        });

        const monthlyTotals = {
          opening: safeNumber(monthly.opening),
          purchase: safeNumber(monthly.purchase),
          ending: safeNumber(monthly.ending),
          waste: safeNumber(monthly.waste),
          cost: safeNumber(monthly.cost),
        };
        monthlyBody.push([
          "TOTAL MONTHLY",
          moneyPdf(monthlyTotals.opening),
          moneyPdf(monthlyTotals.purchase),
          moneyPdf(monthlyTotals.ending),
          moneyPdf(monthlyTotals.waste),
          moneyPdf(monthlyTotals.cost),
          "100.00%",
          pctPdf(monthly.foodCost),
          "—",
          "—",
          "—",
          "—",
        ]);

        autoTable(pdf, {
          ...tableBase,
          tableWidth: contentWidth,
          startY: 73,
          head: [[
            "CATEGORY", "OPENING", "RECEIVED", "ENDING", "WASTE", "COST",
            "SHARE COST", "COST / SALES", "FOOD BENCH.", "SALES BENCH.", "FOOD STATUS", "SALES STATUS",
          ]],
          body: monthlyBody.length > 1
            ? monthlyBody
            : [["No monthly category data", "-", "-", "-", "-", "-", "-", "-", "-", "-", "-", "-"]],
          styles: { ...tableBase.styles, fontSize: 7, cellPadding: 2.1 },
          headStyles: { ...tableBase.headStyles, fontSize: 6.4 },
          columnStyles: {
            0: { cellWidth: 54, fontStyle: "bold" },
            1: { cellWidth: 32, halign: "right" },
            2: { cellWidth: 32, halign: "right" },
            3: { cellWidth: 32, halign: "right" },
            4: { cellWidth: 32, halign: "right" },
            5: { cellWidth: 32, halign: "right", fontStyle: "bold" },
            6: { cellWidth: 25, halign: "right" },
            7: { cellWidth: 25, halign: "right" },
            8: { cellWidth: 31, halign: "center" },
            9: { cellWidth: 31, halign: "center" },
            10: { cellWidth: 34, halign: "center" },
            11: { cellWidth: 34, halign: "center" },
          },
          didParseCell: (hook: any) => {
            if (hook.section !== "body") return;
            if (hook.row.index === monthlyBody.length - 1 && monthlyBody.length > 1) {
              hook.cell.styles.fillColor = C.mint;
              hook.cell.styles.textColor = C.forest;
              hook.cell.styles.fontStyle = "bold";
            }
            if (hook.column.index === 10 || hook.column.index === 11) {
              hook.cell.styles.textColor = statusColor(hook.cell.raw);
              hook.cell.styles.fontStyle = "bold";
            }
          },
        });

        let detailY = ((pdf as any).lastAutoTable?.finalY || 80) + 9;

        // Weekly source rows remain available as supporting detail below the monthly recap.
        if ((outlet.weeks || []).length) {
          if (detailY > pageHeight - 42) {
            pdf.addPage();
            detailY = 23;
          }
          drawSectionTitle("Weekly supporting detail", "Approved stock opname by week", detailY);
          detailY += 10;

          for (let weekIndex = 0; weekIndex < outlet.weeks.length; weekIndex++) {
            const week = outlet.weeks[weekIndex];
            const weekRows = normalizeCategoryRows(week.rows || []).filter((row: any) =>
              [row.opening, row.purchase, row.ending, row.waste, row.cost]
                .some((value) => safeNumber(value) !== 0)
            );
            if (!weekRows.length) continue;

            if (detailY > pageHeight - 35) {
              pdf.addPage();
              detailY = 23;
            }

            pdf.setTextColor(...C.forest2);
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(7.2);
            pdf.text(
              `WEEK ${weekIndex + 1}  /  ${cleanText(week.code)}  /  ${dateLabel(week.date)}`,
              marginX,
              detailY + 1
            );

            const weekBody = weekRows.map((row: any) => {
              const foodStatus = resolveStatus(row, "ratioFoodCost", "foodBenchmark", "foodStatus");
              return [
                cleanText(row.category),
                moneyPdf(row.opening),
                moneyPdf(row.purchase),
                moneyPdf(row.ending),
                moneyPdf(row.waste),
                moneyPdf(row.cost),
                pctPdf(row.ratioFoodCost),
                pctPdf(row.ratioToSales),
                benchmarkLabel(row.foodBenchmark),
                foodStatus,
              ];
            });

            autoTable(pdf, {
              ...tableBase,
              tableWidth: contentWidth,
              startY: detailY + 3,
              head: [["CATEGORY", "OPENING", "PURCHASE", "ENDING", "WASTE", "COST", "SHARE COST", "COST / SALES", "BENCHMARK", "STATUS"]],
              body: weekBody,
              styles: { ...tableBase.styles, fontSize: 7.1, cellPadding: 2.1 },
              headStyles: { ...tableBase.headStyles, fontSize: 6.5 },
              columnStyles: {
                0: { cellWidth: 58, fontStyle: "bold" },
                1: { cellWidth: 38, halign: "right" },
                2: { cellWidth: 38, halign: "right" },
                3: { cellWidth: 38, halign: "right" },
                4: { cellWidth: 38, halign: "right" },
                5: { cellWidth: 38, halign: "right", fontStyle: "bold" },
                6: { cellWidth: 27, halign: "right" },
                7: { cellWidth: 27, halign: "right" },
                8: { cellWidth: 42, halign: "center" },
                9: { cellWidth: 50, halign: "center", fontStyle: "bold" },
              },
              didParseCell: (hook: any) => {
                if (hook.section === "body" && hook.column.index === 9) {
                  hook.cell.styles.textColor = statusColor(hook.cell.raw);
                  hook.cell.styles.fontStyle = "bold";
                }
              },
            });
            detailY = ((pdf as any).lastAutoTable?.finalY || detailY + 12) + 6;
          }
        } else {
          pdf.setTextColor(...C.muted);
          pdf.setFont("helvetica", "italic");
          pdf.setFontSize(7);
          pdf.text("Tidak ada data Stock Opname APPROVED untuk periode ini.", marginX, detailY + 2);
        }
      }

      // Repaint page number/footer after all autoTable pages have been created.
      const totalPages = pdf.getNumberOfPages();
      for (let page = 1; page <= totalPages; page++) {
        pdf.setPage(page);
        drawPageChrome(page);
        pdf.setTextColor(...C.muted);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(6.5);
        pdf.text(`PAGE ${page} OF ${totalPages}`, pageWidth - marginX, pageHeight - 7, { align: "right" });
      }

      const safeOutletName = selectedOutlet
        ? `-${String(selectedOutlet.name).replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}`
        : "-All-Outlets";
      pdf.save(`MGB-Cost-Control-${data.month || month}${safeOutletName}.pdf`);
    } catch (error) {
      console.error("EXPORT PDF ERROR:", error);
      setExportError("PDF gagal dibuat. Silakan refresh data dan coba kembali.");
    } finally {
      setExporting(false);
    }
  }

  /*
   * =======================================================
   * RENDER
   * =======================================================
   */

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-6 lg:p-8">
      {/* HEADER */}

      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100">
            <TrendingUp
              size={22}
              className="text-emerald-600"
            />
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
              Inventory & Cost Management
            </div>

            <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
              Cost Control
            </h1>

            <p className="mt-0.5 text-sm text-slate-500">
              Weekly Stock Opname → Monthly Recap
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              window.print()
            }
            className="
              inline-flex
              items-center
              justify-center
              gap-2
              rounded-xl
              border
              border-slate-200
              bg-white
              px-4
              py-2.5
              text-sm
              font-semibold
              text-slate-700
              shadow-sm
              transition
              hover:bg-slate-50
            "
          >
            <Printer size={16} />
            PRINT
          </button>

          <button
            type="button"
            onClick={exportPDF}
            disabled={
              exporting ||
              !data
            }
            className="
              inline-flex
              items-center
              justify-center
              gap-2
              rounded-xl
              bg-emerald-600
              px-5
              py-2.5
              text-sm
              font-bold
              text-white
              shadow-sm
              transition
              hover:bg-emerald-700
              disabled:cursor-not-allowed
              disabled:opacity-50
            "
          >
            <FileDown size={16} />

            {exporting
              ? "MEMBUAT PDF..."
              : "EXPORT PDF"}
          </button>
        </div>
      </div>

      {exportError && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {exportError}
        </div>
      )}

      {/* FILTER */}

      <section className="relative mb-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_18px_55px_rgba(15,23,42,0.07)]">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-300" />
        <div className="border-b border-slate-100 px-5 py-5 md:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="mb-1 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-emerald-600">
                <ShieldCheck size={14} />
                Report Control
              </div>
              <h2 className="text-base font-bold text-slate-900">
                Filter Cost Control
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Pilih periode laporan dan outlet yang ingin dianalisis.
              </p>
            </div>
            {isOutletAdmin && (
              <div className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
                <LockKeyhole size={13} />
                Outlet terkunci ke akun Anda
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 px-5 py-5 md:grid-cols-2 md:px-6 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-600">
              Outlet
            </label>

            <select
              value={outletId}
              disabled={!userReady || isOutletAdmin}
              onChange={(e) => {
                if (!isOutletAdmin) {
                  setOutletId(e.target.value);
                }
              }}
              className={`
                w-full
                rounded-xl
                border
                border-slate-300
                bg-white
                px-4
                py-3
                text-sm
                text-slate-700
                outline-none
                transition
                focus:border-emerald-400
                focus:ring-2
                focus:ring-emerald-100
                ${
                  isOutletAdmin
                    ? "cursor-not-allowed border-emerald-200 bg-emerald-50/70 text-emerald-800"
                    : ""
                }
              `}
            >
              {!isOutletAdmin && (
                <option value="">
                  SEMUA OUTLET
                </option>
              )}

              {outlets.map(
                (outlet) => (
                  <option
                    key={outlet.id}
                    value={outlet.id}
                  >
                    {outlet.name}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-600">
              Bulan
            </label>

            <input
              type="month"
              value={month}
              onChange={(e) =>
                setMonth(
                  e.target.value
                )
              }
              className="
                w-full
                rounded-xl
                border
                border-slate-300
                bg-white
                px-4
                py-3
                text-sm
                text-slate-700
                outline-none
                transition
                focus:border-emerald-400
                focus:ring-2
                focus:ring-emerald-100
              "
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() =>
                load()
              }
              disabled={loading}
              className="
                inline-flex
                w-full
                items-center
                justify-center
                gap-2
                rounded-xl
                bg-slate-800
                px-4
                py-3
                text-sm
                font-semibold
                text-white
                shadow-sm
                transition
                hover:bg-slate-900
                disabled:cursor-not-allowed
                disabled:opacity-50
              "
            >
              <RefreshCw
                size={16}
                className={
                  loading
                    ? "animate-spin"
                    : ""
                }
              />

              {loading
                ? "MEMUAT..."
                : "REFRESH DATA"}
            </button>
          </div>
        </div>
      </section>

      {/* SALES */}

      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-slate-800">
              Net Sales Per Outlet
            </h2>

            <p className="mt-0.5 text-sm text-slate-500">
              Masukkan Net Sales masing-masing outlet untuk menghitung Food Cost.
            </p>
          </div>

          <div className="rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-700">
            SALES BASE
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {outlets.map(
            (outlet) => {
              const visible =
                !outletId ||
                String(
                  outlet.id
                ) ===
                  String(
                    outletId
                  );

              if (!visible) {
                return null;
              }

              const outletResult =
                data?.outlets?.find(
                  (x: any) =>
                    Number(
                      x.outlet.id
                    ) ===
                    Number(
                      outlet.id
                    )
                );

              return (
                <div
                  key={outlet.id}
                  className="
                    rounded-xl
                    border
                    border-slate-200
                    bg-slate-50
                    p-4
                  "
                >
                  <div className="mb-3 flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100">
                      <Store
                        size={15}
                        className="text-emerald-600"
                      />
                    </div>

                    <div className="text-sm font-bold text-slate-700">
                      {outlet.name}
                    </div>
                  </div>

                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                      Rp
                    </span>

                    <input
                      type="number"
                      min="0"
                      value={
                        salesByOutlet[
                          String(
                            outlet.id
                          )
                        ] || ""
                      }
                      onChange={(e) =>
                        updateSales(
                          outlet.id,
                          e.target.value
                        )
                      }
                      placeholder="Masukkan Net Sales"
                      className="
                        w-full
                        rounded-xl
                        border
                        border-slate-300
                        bg-white
                        py-3
                        pl-10
                        pr-3
                        text-sm
                        font-semibold
                        outline-none
                        transition
                        focus:border-emerald-400
                        focus:ring-2
                        focus:ring-emerald-100
                      "
                    />
                  </div>

                  {outletResult && (
                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase text-slate-400">
                        Food Cost
                      </span>

                      <span className="text-sm font-bold text-emerald-700">
                        {pct(
                          outletResult
                            ?.monthly
                            ?.foodCost
                        )}
                      </span>
                    </div>
                  )}
                </div>
              );
            }
          )}
        </div>

        <div className="mt-4 flex flex-col items-end gap-3">
          {salesSaveMessage && (
            <p className="w-full text-right text-xs font-semibold text-emerald-700">
              {salesSaveMessage}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={saveNetSales}
            disabled={savingSales || loading || !data?.outlets?.length}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white px-5 py-2.5 text-sm font-bold text-emerald-800 shadow-sm transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {savingSales ? "MENYIMPAN..." : "SIMPAN NET SALES"}
          </button>
          <button
            type="button"
            onClick={
              calculateFoodCost
            }
            disabled={loading}
            className="
              inline-flex
              items-center
              justify-center
              gap-2
              rounded-xl
              bg-emerald-600
              px-5
              py-2.5
              text-sm
              font-bold
              text-white
              shadow-sm
              transition
              hover:bg-emerald-700
              disabled:cursor-not-allowed
              disabled:opacity-50
            "
          >
            <TrendingUp size={16} />

            {loading
              ? "MENGHITUNG..."
              : "HITUNG FOOD COST"}
          </button>
          </div>
        </div>
      </section>

      {/* LEGEND */}

      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Status Benchmark
          </span>

          <StatusBadge status="NORMAL" />

          <span className="text-xs text-slate-400">
            Di bawah batas warning
          </span>

          <StatusBadge status="WARNING" />

          <span className="text-xs text-slate-400">
            Mencapai batas warning
          </span>

          <StatusBadge status="OVER" />

          <span className="text-xs text-slate-400">
            Mencapai batas critical
          </span>
        </div>
      </section>

      {/* LOADING */}

      {!userReady && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm font-semibold text-slate-600 shadow-sm">
          <RefreshCw size={18} className="animate-spin text-emerald-600" />
          Memverifikasi akses Cost Control...
        </div>
      )}

      {loading && userReady && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-sm font-semibold text-emerald-700">
          <RefreshCw
            size={18}
            className="animate-spin"
          />

          Memuat data Cost Control...
        </div>
      )}

      {/* DATA */}

      {data && userReady && (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Recap Keseluruhan
              </h2>

              <p className="mt-0.5 text-sm text-slate-500">
                {monthLabel(
                  data.month
                )}
              </p>
            </div>

            <div className="rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-700">
              {data.outlets.length}{" "}
              OUTLET
            </div>
          </div>

          {/* SUMMARY */}

          <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            <SummaryCard
              title="Stock Awal"
              value={money(
                data.monthly
                  .opening
              )}
            />

            <SummaryCard
              title="Pembelian"
              value={money(
                data.monthly
                  .purchase
              )}
            />

            <SummaryCard
              title="Stock Akhir"
              value={money(
                data.monthly
                  .ending
              )}
            />

            <SummaryCard
              title="Waste / Spoilage"
              value={money(
                data.monthly
                  .waste
              )}
            />

            <SummaryCard
              title="Cost of Sale"
              value={money(
                data.monthly
                  .cost
              )}
            />

            <SummaryCard
              title="Net Sales"
              value={money(
                data.monthly
                  .netSales
              )}
            />

            <SummaryCard
              title="Food Cost"
              value={pct(
                data.monthly
                  .foodCost
              )}
              highlight
            />
          </section>

          {/* OUTLETS */}

          <div className="space-y-6">
            {data.outlets.map(
              (outlet: any) => {
                const allOutletRows =
                  outlet.weeks.flatMap(
                    (week: any) =>
                      week.rows || []
                  );

                const outletBenchmark =
                  getBenchmark(
                    outlet?.monthly?.rows?.[0] || allOutletRows?.[0],
                    outlet
                  );

                return (
                  <section
                    key={
                      outlet
                        .outlet
                        .id
                    }
                    className="
                      overflow-hidden
                      rounded-2xl
                      border
                      border-slate-200
                      bg-white
                      shadow-sm
                    "
                  >
                    {/* OUTLET HEADER */}

                    <div className="border-b border-slate-200 px-5 py-5">
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100">
                            <Store
                              size={21}
                              className="text-emerald-600"
                            />
                          </div>

                          <div>
                            <h2 className="text-xl font-bold text-slate-900">
                              {
                                outlet
                                  .outlet
                                  .name
                              }
                            </h2>

                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              <span className="text-xs text-slate-500">
                                Benchmark:
                              </span>

                              <span className="text-xs font-bold text-slate-700">
                                {benchmarkLabel(
                                  outletBenchmark
                                )}
                              </span>

                              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-bold text-slate-600">
                                BENCHMARK PER KATEGORI
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <InfoBadge
                            label="NET SALES"
                            value={money(
                              outlet
                                .monthly
                                .netSales
                            )}
                          />

                          <InfoBadge
                            label="SO APPROVED"
                            value={
                              outlet
                                .opnameCount
                            }
                          />

                          <InfoBadge
                            label="COST"
                            value={money(
                              outlet
                                .monthly
                                .cost
                            )}
                          />

                          <InfoBadge
                            label="FOOD COST"
                            value={pct(
                              outlet
                                .monthly
                                .foodCost
                            )}
                          />

                          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-bold text-slate-600">
                            TOTAL COST / NET SALES
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* OUTLET SUMMARY */}

                    <div className="grid grid-cols-2 gap-px border-b border-slate-200 bg-slate-200 md:grid-cols-5">
                      <MiniCard
                        label="Stock Awal"
                        value={money(
                          outlet
                            .monthly
                            .opening
                        )}
                      />

                      <MiniCard
                        label="Pembelian"
                        value={money(
                          outlet
                            .monthly
                            .purchase
                        )}
                      />

                      <MiniCard
                        label="Stock Akhir"
                        value={money(
                          outlet
                            .monthly
                            .ending
                        )}
                      />

                      <MiniCard
                        label="Waste"
                        value={money(
                          outlet
                            .monthly
                            .waste
                        )}
                      />

                      <MiniCard
                        label="Cost"
                        value={money(
                          outlet
                            .monthly
                            .cost
                        )}
                      />
                    </div>

                    {/* MONTHLY CATEGORY RECAP */}

                    <div className="mb-8">
                      <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                          <h3 className="text-base font-bold text-slate-900">Hasil Stock Opname — Recap Bulanan</h3>
                          <p className="mt-0.5 text-xs text-slate-500">Kategori dihitung langsung dari data Stock Opname dan transaksi Cost Control.</p>
                        </div>
                        <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-600">VEGETABLES • MEATS • DLL</span>
                      </div>
                      <CostGroupTable
                        title="MONTHLY COST CONTROL"
                        rows={normalizeCategoryRows(outlet.monthly?.rows || [])}
                        outlet={outlet}
                        total={getTotalStatus(normalizeCategoryRows(outlet.monthly?.rows || []), outlet)}
                      />
                    </div>

                    {/* WEEKLY */}

                    <div className="p-5">
                      {outlet.weeks.length ===
                      0 ? (
                        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100">
                            <AlertTriangle
                              size={22}
                              className="text-slate-400"
                            />
                          </div>

                          <div className="mt-3 text-sm font-bold text-slate-700">
                            Belum ada Stock Opname APPROVED
                          </div>

                          <div className="mt-1 text-xs text-slate-500">
                            pada bulan{" "}
                            {monthLabel(
                              data.month
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-8">
                          {outlet.weeks.map(
                            (
                              week: any,
                              index: number
                            ) => {
                              const grouped =
                                groupRows(
                                  week.rows ||
                                    []
                                );

                              const foodTotal =
                                getTotalStatus(
                                  grouped.foodCost,
                                  outlet,
                                  week.rows || []
                                );

                              const othersTotal =
                                getTotalStatus(
                                  grouped.others,
                                  outlet,
                                  week.rows || []
                                );

                              const subtotal =
                                getTotalStatus(
                                  week.rows ||
                                    [],
                                  outlet
                                );

                              return (
                                <div
                                  key={
                                    week.id ??
                                    `${outlet.outlet.id}-${index}`
                                  }
                                >
                                  {/* WEEK HEADER */}

                                  <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                                    <div>
                                      <h3 className="font-bold text-slate-900">
                                        Week{" "}
                                        {index +
                                          1}{" "}
                                        <span className="font-normal text-slate-400">
                                          •
                                        </span>{" "}
                                        {
                                          week.code
                                        }
                                      </h3>

                                      <p className="mt-0.5 text-xs text-slate-500">
                                        {dateLabel(
                                          week.date
                                        )}
                                      </p>
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                      <InfoBadge
                                        label="COST"
                                        value={money(
                                          week
                                            .totals
                                            .cost
                                        )}
                                      />

                                      <InfoBadge
                                        label="FOOD COST"
                                        value={pct(
                                          week
                                            .totals
                                            .foodCost
                                        )}
                                      />

                                      <span className="text-[10px] font-semibold text-slate-500">
                                        RATIO TOTAL MINGGUAN
                                      </span>
                                    </div>
                                  </div>

                                  {/* FOOD COST */}

                                  {grouped
                                    .foodCost
                                    .length >
                                    0 && (
                                    <CostGroupTable
                                      title="FOOD COST"
                                      rows={
                                        grouped.foodCost
                                      }
                                      outlet={
                                        outlet
                                      }
                                      total={
                                        foodTotal
                                      }
                                    />
                                  )}

                                  {/* OTHERS */}

                                  {grouped
                                    .others
                                    .length >
                                    0 && (
                                    <div className="mt-5">
                                      <CostGroupTable
                                        title="OTHERS"
                                        rows={
                                          grouped.others
                                        }
                                        outlet={
                                          outlet
                                        }
                                        total={
                                          othersTotal
                                        }
                                      />
                                    </div>
                                  )}

                                  {/* SUB TOTAL */}

                                  <div className="mt-5 overflow-x-auto rounded-xl border-2 border-slate-300">
                                    <table className="w-full min-w-[1100px] text-xs">
                                      <thead>
                                        <tr className="border-b border-slate-300 bg-slate-100 text-left text-[10px] font-bold uppercase tracking-wide text-slate-700">
                                          <th className="px-3 py-3">
                                            SUB TOTAL
                                          </th>

                                          <th className="px-3 py-3 text-right">
                                            Stock Awal
                                          </th>

                                          <th className="px-3 py-3 text-right">
                                            Pembelian
                                          </th>

                                          <th className="px-3 py-3 text-right">
                                            Stock Akhir
                                          </th>

                                          <th className="px-3 py-3 text-right">
                                            Waste
                                          </th>

                                          <th className="px-3 py-3 text-right">
                                            Cost of Sale
                                          </th>

                                          <th className="px-3 py-3 text-right">
                                            Share Cost %
                                          </th>

                                          <th className="px-3 py-3 text-right">
                                            Cost / Sales %
                                          </th>

                                          <th className="px-3 py-3 text-center">
                                            Status
                                          </th>
                                        </tr>
                                      </thead>

                                      <tbody>
                                        <tr className="bg-slate-50 font-bold">
                                          <td className="px-3 py-3 text-slate-800">
                                            SUB TOTAL
                                          </td>

                                          <td className="px-3 py-3 text-right text-slate-700">
                                            {money(
                                              subtotal.opening
                                            )}
                                          </td>

                                          <td className="px-3 py-3 text-right text-slate-700">
                                            {money(
                                              subtotal.purchase
                                            )}
                                          </td>

                                          <td className="px-3 py-3 text-right text-slate-700">
                                            {money(
                                              subtotal.ending
                                            )}
                                          </td>

                                          <td className="px-3 py-3 text-right text-slate-700">
                                            {money(
                                              subtotal.waste
                                            )}
                                          </td>

                                          <td className="px-3 py-3 text-right text-slate-900">
                                            {money(
                                              subtotal.cost
                                            )}
                                          </td>

                                          <td className="px-3 py-3 text-right text-slate-800">
                                            {pct(
                                              subtotal.ratioFoodCost
                                            )}
                                          </td>

                                          <td className="px-3 py-3 text-right text-slate-800">
                                            {pct(
                                              subtotal.ratioToSales
                                            )}
                                          </td>

                                          <td className="px-3 py-3 text-center">
                                            <StatusBadge
                                              status={
                                                subtotal.status
                                              }
                                            />
                                          </td>
                                        </tr>
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              );
                            }
                          )}
                        </div>
                      )}
                    </div>
                  </section>
                );
              }
            )}
          </div>
        </>
      )}

      {/* EMPTY */}

      {userReady && !data &&
        !loading && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
              <Boxes
                size={27}
                className="text-slate-400"
              />
            </div>

            <div className="mt-4 font-semibold text-slate-700">
              Belum ada data Cost Control
            </div>

            <div className="mt-1 text-sm text-slate-500">
              Pilih outlet dan periode kemudian refresh data.
            </div>
          </div>
        )}
    </main>
  );
}

/*
 * =========================================================
 * COST GROUP TABLE
 * =========================================================
 */

function CostGroupTable({
  title,
  rows,
  outlet,
  total,
}: {
  title: string;
  rows: any[];
  outlet: any;
  total: any;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-emerald-500" />

          <span className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
            {title}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-semibold text-slate-400">
            TOTAL RATIO
          </span>

          <span className="text-xs font-bold text-slate-700">
            {pct(
              total.ratioFoodCost
            )}
          </span>

          <StatusBadge
            status={
              total.status
            }
          />
        </div>
      </div>

      <table className="w-full min-w-[1100px] text-xs">
        <thead>
          <tr className="border-b border-slate-200 bg-white text-left text-[10px] font-bold uppercase tracking-wide text-slate-500">
            <th className="px-3 py-3">
              Category
            </th>

            <th className="px-3 py-3 text-right">
              Stock Awal
            </th>

            <th className="px-3 py-3 text-right">
              Pembelian
            </th>

            <th className="px-3 py-3 text-right">
              Stock Akhir
            </th>

            <th className="px-3 py-3 text-right">
              Waste
            </th>

            <th className="px-3 py-3 text-right">
              Cost of Sale
            </th>

            <th className="px-3 py-3 text-right">
              Share Cost %
            </th>

            <th className="px-3 py-3 text-right">
              Cost / Sales %
            </th>

            <th className="px-3 py-3 text-center">
              Status
            </th>
          </tr>
        </thead>

        <tbody>
          {rows.map(
            (
              row: any,
              index: number
            ) => {
              const benchmark =
                getBenchmark(
                  row,
                  outlet
                );

              const status =
                row.foodStatus ||
                getCostStatus(row.ratioFoodCost, benchmark);

              return (
                <tr
                  key={`${row.category}-${index}`}
                  className="
                    border-b
                    border-slate-100
                    transition
                    hover:bg-slate-50
                  "
                >
                  <td className="px-3 py-3 font-semibold text-slate-700">
                    {row.category}
                  </td>

                  <td className="px-3 py-3 text-right text-slate-600">
                    {money(
                      row.opening
                    )}
                  </td>

                  <td className="px-3 py-3 text-right text-slate-600">
                    {money(
                      row.purchase
                    )}
                  </td>

                  <td className="px-3 py-3 text-right text-slate-600">
                    {money(
                      row.ending
                    )}
                  </td>

                  <td className="px-3 py-3 text-right text-slate-600">
                    {money(
                      row.waste
                    )}
                  </td>

                  <td className="px-3 py-3 text-right font-bold text-slate-800">
                    {money(
                      row.cost
                    )}
                  </td>

                  <td className="px-3 py-3 text-right font-semibold text-slate-700">
                    {pct(
                      row.ratioFoodCost
                    )}
                  </td>

                  <td className="px-3 py-3 text-right font-semibold text-slate-700">
                    {pct(
                      row.ratioToSales
                    )}
                  </td>

                  <td className="px-3 py-3 text-center">
                    <StatusBadge
                      status={
                        status
                      }
                    />
                  </td>
                </tr>
              );
            }
          )}
        </tbody>

        <tfoot>
          <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold">
            <td className="px-3 py-3 text-slate-800">
              TOTAL {title}
            </td>

            <td className="px-3 py-3 text-right">
              {money(
                total.opening
              )}
            </td>

            <td className="px-3 py-3 text-right">
              {money(
                total.purchase
              )}
            </td>

            <td className="px-3 py-3 text-right">
              {money(
                total.ending
              )}
            </td>

            <td className="px-3 py-3 text-right">
              {money(
                total.waste
              )}
            </td>

            <td className="px-3 py-3 text-right">
              {money(
                total.cost
              )}
            </td>

            <td className="px-3 py-3 text-right">
              {pct(
                total.ratioFoodCost
              )}
            </td>

            <td className="px-3 py-3 text-right">
              {pct(
                total.ratioToSales
              )}
            </td>

            <td className="px-3 py-3 text-center">
              <StatusBadge
                status={
                  total.status
                }
              />
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/*
 * =========================================================
 * SUMMARY CARD
 * =========================================================
 */

function SummaryCard({
  title,
  value,
  highlight = false,
}: {
  title: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`
        rounded-2xl
        border
        p-5
        shadow-sm
        ${
          highlight
            ? "border-emerald-200 bg-emerald-50"
            : "border-slate-200 bg-white"
        }
      `}
    >
      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
        {title}
      </div>

      <div
        className={`
          mt-2
          text-lg
          font-bold
          ${
            highlight
              ? "text-emerald-700"
              : "text-slate-900"
          }
        `}
      >
        {value}
      </div>
    </div>
  );
}

/*
 * =========================================================
 * MINI CARD
 * =========================================================
 */

function MiniCard({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="bg-white p-4">
      <div className="text-[10px] font-bold uppercase text-slate-400">
        {label}
      </div>

      <div className="mt-1 text-sm font-bold text-slate-800">
        {value}
      </div>
    </div>
  );
}

/*
 * =========================================================
 * INFO BADGE
 * =========================================================
 */

function InfoBadge({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm">
      <div className="text-[9px] font-bold uppercase text-slate-400">
        {label}
      </div>

      <div className="text-xs font-bold text-slate-700">
        {value}
      </div>
    </div>
  );
}