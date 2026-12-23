
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Beef,
  Boxes,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Factory,
  FileText,
  History,
  Loader2,
  MapPin,
  Package,
  Printer,
  RefreshCw,
  Search,
  Scissors,
  Sparkles,
  TrendingUp,
  Warehouse,
  Weight,
  AlertTriangle,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

// =====================================================
// TYPES
// =====================================================

type Outlet = {
  id: number;
  code: string;
  name: string;
  active?: boolean | null;
};

type Barang = {
  id: number;
  code: string;
  name: string;
  unit: string;
  baseUnit?: string | null;
  conversionRate?: number;
  source?: string;
};

type OutletStock = {
  outletId: number;
  barangId: number;
  barang?: Barang;
  stock: number;
  baseStock: number;
  unit: string;
  baseUnit: string;
  conversionRate: number;
  averageCost: number;
  minimumStock: number;
  source?: string;
  active?: boolean;
};

type Line = {
  id: number;
  outputType: string;
  qty: number;
  unitCostPerBase: number;
  totalCost: number;
  barang: Barang;
};

type Process = {
  id: number;
  number: string;
  processDate: string;
  inputQty: number;
  inputUnitCost: number;
  saleableQty: number;
  unitCostPerKg: number;
  byproductQty: number;
  shrinkageQty?: number;
  trimmingQty?: number;
  note?: string | null;
  outlet: Outlet;
  inputBarang: Barang;
  lines: Line[];
};

type Me = {
  id: number;
  role: string;
  outletId?: number | null;
};

type SelectOption = {
  value: string;
  label: string;
  description?: string;
  stock?: number;
  hasStockRecord?: boolean;
};

// =====================================================
// HELPERS
// =====================================================

const today = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);

const money = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0);

const qty = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 3,
  }).format(value || 0);

const dateFormat = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

const dateTimeFormat = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const number = (value: unknown) => {
  const result = Number(value);

  return Number.isFinite(result) ? result : 0;
};

const inputClass =
  "w-full min-w-0 rounded-xl border border-[var(--erp-tone-e2dee5)] dark:border-slate-700 bg-card dark:bg-slate-900 px-3.5 py-3 text-sm font-medium text-[var(--erp-arb-463b4f)] dark:text-slate-100 outline-none transition placeholder:text-[#AAB6AF] placeholder:dark:text-slate-500 focus:border-[#6D9A82] focus:ring-4 focus:ring-[#6D9A82]/10 disabled:bg-[var(--erp-panel-tone-f6f5f6)] disabled:dark:bg-slate-800";

const outputLabel = (type: string) => {
  if (type === "DAGING_MANIS") return "Daging Manis";
  if (type === "DAGING_PEDAS") return "Daging Pedas";

  return type.replaceAll("_", " ");
};

/**
 * Parsing JSON dibuat terpisah supaya API yang mengembalikan
 * response non-JSON tidak menyebabkan error yang tidak jelas.
 */
async function readJson(response: Response): Promise<any> {
  const text = await response.text();

  if (!text) {
    return {};
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      `Respons API tidak valid (HTTP ${response.status}).`,
    );
  }
}

/**
 * Mengambil array dari struktur response API.
 */
function extractArray<T>(
  json: any,
  keys: string[] = [],
): T[] {
  if (Array.isArray(json)) {
    return json;
  }

  if (Array.isArray(json?.data)) {
    return json.data;
  }

  if (json?.data && typeof json.data === "object") {
    for (const key of keys) {
      if (Array.isArray(json.data[key])) {
        return json.data[key];
      }
    }
  }

  for (const key of keys) {
    if (Array.isArray(json?.[key])) {
      return json[key];
    }
  }

  return [];
}

// =====================================================
// MAIN PAGE
// =====================================================

export default function CuttingProcessPage() {
  const [me, setMe] = useState<Me | null>(null);

  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [barangs, setBarangs] = useState<Barang[]>([]);
  const [history, setHistory] = useState<Process[]>([]);
  const [stocks, setStocks] = useState<OutletStock[]>([]);

  // Default bulan histori selalu bulan berjalan.
  const [selectedHistoryMonth, setSelectedHistoryMonth] = useState(
    today().slice(0, 7),
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // =====================================================
  // FORM
  // =====================================================

  const [outletId, setOutletId] = useState("");
  const [inputBarangId, setInputBarangId] = useState("");
  const [hasil1BarangId, setHasil1BarangId] = useState("");
  const [hasil2BarangId, setHasil2BarangId] = useState("");

  const [inputQty, setInputQty] = useState("");
  const [hasil1Qty, setHasil1Qty] = useState("");
  const [hasil2Qty, setHasil2Qty] = useState("");
  const [shrinkageQty, setShrinkageQty] = useState("0");

  const [processDate, setProcessDate] = useState(today());
  const [note, setNote] = useState("");

  // =====================================================
  // LOAD DATA
  // =====================================================

  const load = useCallback(async () => {
    setLoading(true);

    try {
      const [meRes, outletRes, barangRes] = await Promise.all([
        fetch("/api/manufacture/cutting", {
          method: "GET",
          cache: "no-store",
          headers: {
            Accept: "application/json",
          },
        }),

        fetch("/api/outlet", {
          method: "GET",
          cache: "no-store",
          headers: {
            Accept: "application/json",
          },
        }),

        fetch("/api/barang", {
          method: "GET",
          cache: "no-store",
          headers: {
            Accept: "application/json",
          },
        }),
      ]);

      const [meJson, outletJson, barangJson] = await Promise.all([
        readJson(meRes),
        readJson(outletRes),
        readJson(barangRes),
      ]);

      if (!meRes.ok || meJson.success === false) {
        const detail = String(meJson.detail || "").trim();
        const message = String(
          meJson.message || "Gagal mengambil data Cutting Process.",
        );

        throw new Error(
          `${message} (HTTP ${meRes.status})${detail ? `: ${detail}` : ""}`,
        );
      }

      if (!outletRes.ok || outletJson.success === false) {
        throw new Error(
          outletJson.message || "Gagal mengambil daftar outlet.",
        );
      }

      if (!barangRes.ok || barangJson.success === false) {
        throw new Error(
          barangJson.message || "Gagal mengambil daftar barang.",
        );
      }

      const current = meJson.user as Me | undefined;

      if (!current) {
        throw new Error(
          "Data user session tidak ditemukan dari API Cutting.",
        );
      }

      setMe(current);

      const rawOutlets = extractArray<Outlet>(
        outletJson,
        ["outlets", "items"],
      );

      const normalizedOutlets = rawOutlets
        .filter((item) => {
          return (
            item &&
            Number.isInteger(Number(item.id)) &&
            Number(item.id) > 0
          );
        })
        .map((item) => ({
          ...item,
          id: Number(item.id),
          code: String(item.code ?? ""),
          name: String(item.name ?? `Outlet ${item.id}`),
        }))
        .sort((a, b) => {
          const aActive = a.active === true ? 1 : 0;
          const bActive = b.active === true ? 1 : 0;

          return (
            bActive - aActive ||
            String(a.name).localeCompare(String(b.name))
          );
        });

      setOutlets(normalizedOutlets);

      const rawBarangs = extractArray<Barang>(
        barangJson,
        ["barangs", "items"],
      );

      const normalizedBarangs = rawBarangs.filter(
        (item) =>
          item &&
          Number.isInteger(Number(item.id)) &&
          Number(item.id) > 0 &&
          (
            String(item.baseUnit ?? "").trim().toLowerCase() === "kg" ||
            String(item.unit ?? "").trim().toLowerCase() === "kg"
          ),
      );

      setBarangs(normalizedBarangs);

      const historyData = Array.isArray(meJson.data)
        ? meJson.data
        : Array.isArray(meJson.history)
          ? meJson.history
          : [];

      setHistory(historyData);

      const stockData =
        meJson.stocks ??
        meJson.outletStocks ??
        meJson.data?.stocks ??
        [];

      setStocks(
        Array.isArray(stockData)
          ? stockData
          : [],
      );

      if (meJson.stockWarning) {
        console.error("CUTTING STOCK WARNING:", meJson.stockWarning);
        toast.error(
          "Histori berhasil dimuat, tetapi stok outlet gagal dimuat.",
        );
      }

      if (current.outletId) {
        const sessionOutletId = String(current.outletId);

        setOutletId(sessionOutletId);

        if (
          !normalizedOutlets.some(
            (item) => String(item.id) === sessionOutletId,
          )
        ) {
          console.warn(
            "Outlet session tidak ditemukan dalam daftar /api/outlet:",
            current.outletId,
            normalizedOutlets,
          );
        }
      } else {
        setOutletId((previous) => {
          if (
            previous &&
            normalizedOutlets.some(
              (item) => String(item.id) === previous,
            )
          ) {
            return previous;
          }

          const firstActive = normalizedOutlets.find(
            (item) => item.active === true,
          );

          return String(
            firstActive?.id ??
              normalizedOutlets[0]?.id ??
              "",
          );
        });
      }
    } catch (error) {
      console.error("LOAD CUTTING PROCESS:", error);

      toast.error(
        error instanceof Error
          ? error.message
          : "Gagal memuat data Cutting Process.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // =====================================================
  // INITIAL LOAD
  // =====================================================

  useEffect(() => {
    // Setiap halaman Cutting dibuka, pilih bulan berjalan.
    setSelectedHistoryMonth(today().slice(0, 7));

    void load();
  }, [load]);

  // =====================================================
  // PREMIUM PDF RECEIPT
  // =====================================================

  const downloadTransactions = useCallback((items: Process[]) => {
    if (!items.length) {
      toast.error("Tidak ada histori yang dapat diunduh.");
      return;
    }

    try {
      const width = 80;

      const pageHeights = items.map((item) => {
        const lines = item.lines || [];
        const note = String(item.note || "");
        const noteLineCount = note
          ? Math.max(1, Math.ceil(note.length / 38))
          : 0;

        const outputLineCount = lines.reduce((total, line) => {
          const name = String(
            line.barang?.name || outputLabel(line.outputType),
          );

          return total + Math.max(1, Math.ceil(name.length / 34));
        }, 0);

        return Math.max(
          210,
          205 +
            outputLineCount * 8 +
            lines.length * 4 +
            noteLineCount * 4,
        );
      });

      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: [width, pageHeights[0]],
        compress: true,
      });

      items.forEach((item, index) => {
        if (index > 0) {
          doc.addPage([width, pageHeights[index]], "portrait");
        }

        const margin = 5;
        const contentWidth = width - margin * 2;
        const lines = item.lines || [];
        const note = String(item.note || "");

        const green = [35, 83, 59] as [number, number, number];
        const ink = [35, 39, 36] as [number, number, number];
        const muted = [112, 119, 113] as [number, number, number];
        const rule = [190, 197, 191] as [number, number, number];
        const amber = [143, 96, 42] as [number, number, number];

        const inputQtyValue = number(item.inputQty);
        const mainTotal = number(item.saleableQty);
        const shrinkage = number(item.shrinkageQty);
        const trimming = number(item.trimmingQty);
        const lossTotal = shrinkage + trimming;
        const allocated = mainTotal + lossTotal;
        const inputCost = inputQtyValue * number(item.inputUnitCost);
        const yieldRate =
          inputQtyValue > 0
            ? (mainTotal / inputQtyValue) * 100
            : 0;

        let y = 8;

        const text = (
          value: string,
          x: number,
          yPos: number,
          size = 8,
          style: "normal" | "bold" = "normal",
          color: [number, number, number] = ink,
          options: Record<string, unknown> = {},
        ) => {
          doc.setFont("helvetica", style);
          doc.setFontSize(size);
          doc.setTextColor(...color);
          doc.text(value, x, yPos, options as any);
        };

        const separator = (yPos: number, dashed = false) => {
          doc.setDrawColor(...rule);
          doc.setLineWidth(0.25);
          doc.setLineDashPattern(dashed ? [1, 1] : [], 0);
          doc.line(margin, yPos, width - margin, yPos);
          doc.setLineDashPattern([], 0);
        };

        const pair = (
          label: string,
          value: string,
          yPos: number,
          valueSize = 8,
        ) => {
          text(label, margin, yPos, 7, "normal", muted);
          text(
            value,
            width - margin,
            yPos,
            valueSize,
            "bold",
            ink,
            { align: "right" },
          );
        };

        const section = (
          label: string,
          yPos: number,
          color = green,
        ) => text(label, margin, yPos, 7, "bold", color);

        const fmtQty = (value: number) => `${qty(value)} kg`;

        text("MGB INVENTORY", width / 2, y, 14, "bold", green, {
          align: "center",
        });
        y += 5;

        text(
          "CENTRAL KITCHEN  •  MANUFACTURING",
          width / 2,
          y,
          6.5,
          "bold",
          muted,
          { align: "center" },
        );
        y += 4;

        text("BUKTI PROSES CUTTING", width / 2, y, 9, "bold", ink, {
          align: "center",
        });
        y += 4;

        separator(y, true);
        y += 5;

        text("NO. TRANSAKSI", margin, y, 6.5, "bold", muted);
        y += 4;

        text(item.number || "-", margin, y, 10, "bold", green);
        y += 6;

        pair("Tanggal", dateFormat(item.processDate), y);
        y += 4;

        const outletLines = doc.splitTextToSize(
          String(item.outlet?.name || "-"),
          contentWidth - 19,
        );

        text("Outlet", margin, y, 7, "normal", muted);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.5);
        doc.setTextColor(...ink);
        doc.text(outletLines, width - margin, y, {
          align: "right",
        });

        y += Math.max(4, outletLines.length * 3.5);

        pair("Status", "SELESAI / POSTED", y);
        y += 5;

        separator(y);
        y += 5;

        section("BAHAN BAKU", y);
        y += 4;

        const inputNameLines = doc.splitTextToSize(
          String(item.inputBarang?.name || "Bahan baku"),
          contentWidth,
        );

        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(...ink);
        doc.text(inputNameLines, margin, y);

        y += inputNameLines.length * 3.8 + 1;

        pair("Jumlah masuk", fmtQty(inputQtyValue), y);
        y += 4;

        pair("Nilai bahan", money(inputCost), y);
        y += 5;

        separator(y, true);
        y += 5;

        section("HASIL PRODUKSI", y);
        y += 5;

        autoTable(doc, {
          startY: y,
          margin: { left: margin, right: margin },
          tableWidth: contentWidth,
          head: [["PRODUK / KATEGORI", "QTY", "TOTAL"]],
          body: lines.length
            ? lines.map((line) => [
                `${String(
                  line.barang?.name || outputLabel(line.outputType),
                )}\n${outputLabel(line.outputType)}`,
                fmtQty(number(line.qty)),
                money(number(line.totalCost)),
              ])
            : [["Tidak ada rincian hasil", "-", "-"]],
          theme: "plain",
          styles: {
            font: "helvetica",
            fontSize: 6.6,
            cellPadding: {
              top: 2,
              right: 0.7,
              bottom: 2,
              left: 0.7,
            },
            textColor: ink,
            lineColor: rule,
            lineWidth: 0.15,
            overflow: "linebreak",
            valign: "middle",
          },
          headStyles: {
            fillColor: [239, 244, 240],
            textColor: green,
            fontStyle: "bold",
            fontSize: 6,
          },
          columnStyles: {
            0: { cellWidth: 33 },
            1: { cellWidth: 15, halign: "right" },
            2: { cellWidth: 17, halign: "right" },
          },
          didParseCell: (data: any) => {
            if (
              data.section === "body" &&
              data.column.index === 0
            ) {
              data.cell.styles.fontStyle = "bold";
            }
          },
        });

        y = (doc as any).lastAutoTable.finalY + 5;

        pair("Total hasil utama", fmtQty(mainTotal), y);
        y += 5;

        separator(y, true);
        y += 5;

        section("KEHILANGAN / SUSUT", y, amber);
        y += 5;

        pair("Penyusutan", fmtQty(shrinkage), y);
        y += 4;

        pair("Trimming", fmtQty(trimming), y);
        y += 4;

        pair("Total kehilangan", fmtQty(lossTotal), y);
        y += 5;

        separator(y);
        y += 5;

        doc.setFillColor(239, 244, 240);
        doc.roundedRect(
          margin,
          y - 1,
          contentWidth,
          35,
          1.5,
          1.5,
          "F",
        );

        text("RINGKASAN PRODUKSI", margin + 3, y + 4, 7, "bold", green);

        text("Yield", margin + 3, y + 10, 7, "normal", muted);
        text(
          `${qty(yieldRate)}%`,
          width - margin - 3,
          y + 10,
          8,
          "bold",
          ink,
          { align: "right" },
        );

        text(
          "Rekonsiliasi berat",
          margin + 3,
          y + 16,
          7,
          "normal",
          muted,
        );
        text(
          fmtQty(allocated),
          width - margin - 3,
          y + 16,
          8,
          "bold",
          ink,
          { align: "right" },
        );

        text(
          "HPP hasil / kg",
          margin + 3,
          y + 22,
          7,
          "normal",
          muted,
        );
        text(
          money(number(item.unitCostPerKg)),
          width - margin - 3,
          y + 22,
          8,
          "bold",
          green,
          { align: "right" },
        );

        text(
          "Nilai bahan baku",
          margin + 3,
          y + 28,
          7,
          "normal",
          muted,
        );
        text(
          money(inputCost),
          width - margin - 3,
          y + 28,
          8,
          "bold",
          ink,
          { align: "right" },
        );

        y += 40;

        if (note) {
          separator(y, true);
          y += 5;

          section("CATATAN", y);
          y += 4;

          const noteLines = doc.splitTextToSize(note, contentWidth);

          doc.setFont("helvetica", "normal");
          doc.setFontSize(7);
          doc.setTextColor(...ink);
          doc.text(noteLines, margin, y);

          y += noteLines.length * 3.5 + 4;
        }

        separator(y, true);
        y += 6;

        text("Terima kasih", width / 2, y, 8, "bold", green, {
          align: "center",
        });
        y += 4;

        text(
          "Dokumen internal • MGB Inventory",
          width / 2,
          y,
          6,
          "normal",
          muted,
          { align: "center" },
        );
        y += 4;

        text(
          "Simpan struk ini sebagai bukti proses produksi",
          width / 2,
          y,
          5.5,
          "normal",
          muted,
          { align: "center" },
        );
      });

      const safeName = (
        items.length === 1
          ? String(items[0].number || "CUTTING")
          : "CUTTING-HISTORY"
      )
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "");

      doc.save(`Struk-Cutting-80mm-${safeName || "MGB"}.pdf`);

      toast.success(
        `${items.length} struk ukuran 80 mm berhasil diunduh sebagai PDF.`,
      );
    } catch (error) {
      console.error("DOWNLOAD CUTTING PDF:", error);

      toast.error(
        "Gagal membuat PDF. Pastikan jspdf dan jspdf-autotable sudah terpasang.",
      );
    }
  }, []);

  // =====================================================
  // COMPUTED DATA
  // =====================================================

  const ownOutlet = [
    "OUTLET_ADMIN",
    "STAFF_OUTLET",
  ].includes(String(me?.role).toUpperCase());

  // =====================================================
  // HISTORY MONTH OPTIONS
  // =====================================================

  const historyMonthOptions = useMemo(() => {
    // Bulan berjalan selalu tersedia, termasuk jika belum ada transaksi.
    const currentMonth = today().slice(0, 7);
    const months = new Set<string>([currentMonth]);

    history.forEach((item) => {
      const month = String(item.processDate || "").slice(0, 7);

      // Validasi format YYYY-MM dan bulan 01 sampai 12.
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
        months.add(month);
      }
    });

    return Array.from(months)
      .sort((a, b) => b.localeCompare(a))
      .map((value) => {
        const [year, month] = value.split("-").map(Number);

        const label = new Date(year, month - 1, 1).toLocaleDateString(
          "id-ID",
          {
            month: "long",
            year: "numeric",
          },
        );

        return {
          value,
          label,
        };
      });
  }, [history]);

  // =====================================================
  // FILTER HISTORY BY SELECTED MONTH
  // =====================================================

  const filteredHistory = useMemo(
    () =>
      history
        .filter(
          (item) =>
            String(item.processDate || "").slice(0, 7) ===
            selectedHistoryMonth,
        )
        .sort(
          (a, b) =>
            new Date(b.processDate).getTime() -
            new Date(a.processDate).getTime(),
        ),
    [history, selectedHistoryMonth],
  );

  const outletStocks = useMemo(
    () =>
      stocks.filter(
        (stock) => String(stock.outletId) === outletId,
      ),
    [stocks, outletId],
  );

  const stockMap = useMemo(
    () =>
      new Map(
        outletStocks.map((stock) => [
          Number(stock.barangId),
          stock,
        ]),
      ),
    [outletStocks],
  );

  const selectedInput = barangs.find(
    (item) => String(item.id) === inputBarangId,
  );

  const selectedInputStock = inputBarangId
    ? stockMap.get(Number(inputBarangId))
    : undefined;

  const availableInputKg = selectedInputStock
    ? number(selectedInputStock.baseStock)
    : 0;

  const inputRequested = number(inputQty);
  const manisRequested = number(hasil1Qty);

  // Hasil Cutting 2 hanya dihitung jika barangnya dipilih.
  const pedasRequested = hasil2BarangId
    ? number(hasil2Qty)
    : 0;

  const shrinkageRequested = number(shrinkageQty);

  const saleableQty =
    manisRequested + pedasRequested;

  const rawTrimmingQty =
    inputRequested -
    saleableQty -
    shrinkageRequested;

  const trimmingQty = Math.max(0, rawTrimmingQty);

  const yieldPercent =
    inputRequested > 0
      ? (saleableQty / inputRequested) * 100
      : 0;

  const shrinkagePercent =
    inputRequested > 0
      ? (shrinkageRequested / inputRequested) * 100
      : 0;

  const inputStockInsufficient =
    !!inputBarangId &&
    inputRequested > 0 &&
    (
      !selectedInputStock ||
      inputRequested > availableInputKg + 0.000001
    );

  const overAllocated =
    rawTrimmingQty < -0.000001;

  // -----------------------------------------------------
  // HPP
  // -----------------------------------------------------

  /**
   * averageCost OutletStock sudah merupakan biaya per
   * base unit (KG).
   *
   * JANGAN dibagi conversionRate lagi.
   */
  const inputAverageCostPerKg = selectedInputStock
    ? number(selectedInputStock.averageCost)
    : 0;

  const totalInputCost =
    inputRequested * inputAverageCostPerKg;

  const estimatedHppPerKg =
    saleableQty > 0
      ? totalInputCost / saleableQty
      : 0;

  // =====================================================
  // DROPDOWN OPTIONS
  // =====================================================

  const inputOptions: SelectOption[] = useMemo(
    () =>
      barangs.map((barang) => {
        const stock = stockMap.get(barang.id);
        const available = number(stock?.baseStock);

        return {
          value: String(barang.id),
          label: `${barang.code} — ${barang.name}`,
          description: stock
            ? `Stok tersedia: ${qty(available)} KG`
            : "Stok tersedia: 0 KG · Belum ada saldo stok",
          stock: available,
          hasStockRecord: !!stock,
        };
      }),
    [barangs, stockMap],
  );

  const outputOptions: SelectOption[] = useMemo(
    () =>
      barangs
        .filter(
          (barang) => barang.id !== Number(inputBarangId),
        )
        .map((barang) => {
          const stock = stockMap.get(barang.id);
          const available = number(stock?.baseStock);

          return {
            value: String(barang.id),
            label: `${barang.code} — ${barang.name}`,
            description: stock
              ? `Stok saat ini: ${qty(available)} KG`
              : "Stok saat ini: 0 KG · Belum ada saldo stok",
            stock: available,
            hasStockRecord: !!stock,
          };
        }),
    [barangs, inputBarangId, stockMap],
  );

  const outletOptions: SelectOption[] = useMemo(
    () =>
      outlets.map((item) => ({
        value: String(item.id),
        label: `${item.code} — ${item.name}`,
        description:
          item.active === true
            ? "Outlet aktif · Lokasi proses cutting"
            : "Outlet · Lokasi proses cutting",
      })),
    [outlets],
  );

  const hasil1Options = outputOptions;

  const hasil2Options = outputOptions.filter(
    (item) => item.value !== hasil1BarangId,
  );

  // =====================================================
  // SUBMIT
  // =====================================================

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    // Hasil 1 wajib, Hasil 2 tidak wajib.
    if (
      !outletId ||
      !inputBarangId ||
      !hasil1BarangId ||
      !inputQty ||
      !hasil1Qty
    ) {
      toast.error(
        "Lengkapi outlet, bahan baku, Hasil Cutting 1, dan qty-nya.",
      );
      return;
    }

    // Jika Hasil 2 dipilih, qty Hasil 2 wajib diisi.
    if (hasil2BarangId && !hasil2Qty) {
      toast.error(
        "Qty Hasil Cutting 2 wajib diisi jika barang hasil 2 dipilih.",
      );
      return;
    }

    if (
      (hasil2BarangId &&
        hasil1BarangId === hasil2BarangId) ||
      inputBarangId === hasil1BarangId ||
      (hasil2BarangId &&
        inputBarangId === hasil2BarangId)
    ) {
      toast.error(
        "Barang bahan baku dan hasil cutting harus berbeda.",
      );
      return;
    }

    if (
      ![
        inputRequested,
        manisRequested,
        pedasRequested,
        shrinkageRequested,
      ].every(Number.isFinite) ||
      inputRequested <= 0 ||
      manisRequested <= 0 ||
      (hasil2BarangId && pedasRequested <= 0) ||
      shrinkageRequested < 0
    ) {
      toast.error(
        "Qty input dan hasil cutting harus valid. Qty Hasil 2 hanya wajib jika barangnya dipilih.",
      );
      return;
    }

    if (overAllocated) {
      toast.error(
        "Hasil utama dan penyusutan melebihi bahan baku. Periksa kembali qty.",
      );
      return;
    }

    if (!selectedInputStock) {
      toast.error(
        "Stok bahan baku belum terdaftar pada OutletStock CK.",
      );
      return;
    }

    if (inputStockInsufficient) {
      toast.error(
        `Stok tidak cukup. Tersedia ${qty(availableInputKg)} kg.`,
      );
      return;
    }

    if (!processDate) {
      toast.error("Tanggal cutting wajib diisi.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(
        "/api/manufacture/cutting",
        {
          method: "POST",
          cache: "no-store",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            outletId: Number(outletId),
            inputBarangId: Number(inputBarangId),
            manisBarangId: Number(hasil1BarangId),

            // Hasil 2 opsional.
            // Jika tidak dipilih, kirim null dan qty 0.
            pedasBarangId: hasil2BarangId
              ? Number(hasil2BarangId)
              : null,

            inputQty: inputRequested,
            manisQty: manisRequested,
            pedasQty: hasil2BarangId
              ? pedasRequested
              : 0,

            shrinkageQty: shrinkageRequested,

            // Trimming dihitung ulang oleh API.
            // Tidak mengirim byproductQty.
            processDate,
            note: note.trim(),
          }),
        },
      );

      const json = await readJson(response);

      if (!response.ok || !json.success) {
        throw new Error(
          json.message || "Gagal menyimpan cutting.",
        );
      }

      toast.success(
        `Cutting ${json.data?.number ?? ""} berhasil diposting. Hanya hasil utama yang masuk stok.`,
      );

      setInputQty("");
      setHasil1Qty("");
      setHasil2Qty("");
      setShrinkageQty("0");
      setNote("");

      await load();
    } catch (error) {
      console.error("SUBMIT CUTTING:", error);

      toast.error(
        error instanceof Error
          ? error.message
          : "Gagal menyimpan cutting.",
      );
    } finally {
      setSaving(false);
    }
  }

  // =====================================================
  // LOADING
  // =====================================================

  if (loading && !me) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--erp-panel-tone-f6f5f6)] dark:bg-slate-950">
        <div className="flex flex-col items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--erp-tone-443252)] text-white shadow-xl">
            <Scissors size={30} />
          </div>

          <Loader2
            size={23}
            className="animate-spin text-[var(--erp-legacy-7a4e73)]"
          />

          <p className="text-sm font-semibold text-[#71847A] dark:text-slate-100">
            Menyiapkan Cutting Process...
          </p>
        </div>
      </main>
    );
  }

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <>
      <main className="cutting-screen min-h-screen bg-[#F3F7F4] dark:bg-slate-950 px-3 py-5 text-[var(--erp-arb-2f2536)] dark:text-slate-100 sm:px-5 md:px-8 md:py-8">
        <div className="mx-auto max-w-[1500px] space-y-6">

          {/* HEADER */}

          <header className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[var(--erp-tone-2c2135)] via-[var(--erp-tone-443252)] to-[var(--erp-tone-7a4e73)] p-6 text-white shadow-[0_20px_60px_rgba(30,75,55,.18)] md:p-8">
            <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full border-[35px] border-white/5" />

            <div className="pointer-events-none absolute -bottom-32 right-40 h-64 w-64 rounded-full bg-white/[0.04] blur-2xl" />

            <div className="relative z-10 flex flex-wrap items-center justify-between gap-5">
              <div className="flex items-start gap-4">
                <Link
                  href="/manufacture"
                  className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 transition hover:bg-white/20"
                >
                  <ArrowLeft size={20} />
                </Link>

                <div>
                  <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.22em] text-[#C2DFCE] sm:text-xs">
                    <Factory size={14} />
                    Central Kitchen / Manufacture
                  </div>

                  <h1 className="text-2xl font-black tracking-tight sm:text-3xl md:text-4xl">
                    Cutting Process CK
                  </h1>

                  <p className="mt-2 max-w-xl text-xs leading-relaxed text-white/75 sm:text-sm">
                    Pemotongan bahan baku, pencatatan hasil utama,
                    kehilangan bahan, perhitungan HPP, dan pembaruan
                    OutletStock Central Kitchen.
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <HeaderTag icon={<CheckCircle2 size={12} />}>
                      Stock Integrated
                    </HeaderTag>

                    <HeaderTag icon={<TrendingUp size={12} />}>
                      HPP Calculation
                    </HeaderTag>

                    <HeaderTag icon={<Warehouse size={12} />}>
                      OutletStock CK
                    </HeaderTag>

                    <HeaderTag icon={<Printer size={12} />}>
                      Premium PDF Receipt
                    </HeaderTag>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void load()}
                disabled={loading || saving}
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-50"
              >
                <RefreshCw
                  size={15}
                  className={loading ? "animate-spin" : ""}
                />
                Refresh Data
              </button>
            </div>
          </header>

          {/* SUMMARY */}

          <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SummaryCard
              icon={<ClipboardList size={19} />}
              label="Total Transaksi"
              value={String(history.length)}
              description="Histori cutting tercatat"
            />

            <SummaryCard
              icon={<Boxes size={19} />}
              label="Total Hasil Utama"
              value={`${qty(
                history.reduce(
                  (sum, item) =>
                    sum + number(item.saleableQty),
                  0,
                ),
              )} kg`}
              description="Akumulasi produk yang masuk stok"
            />

            <SummaryCard
              icon={<Weight size={19} />}
              label="Total Bahan Diproses"
              value={`${qty(
                history.reduce(
                  (sum, item) =>
                    sum + number(item.inputQty),
                  0,
                ),
              )} kg`}
              description="Akumulasi bahan baku"
            />
          </section>

          {/* FORM + SIDEBAR */}

          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(350px,.75fr)]">

            {/* FORM */}

            <form
              onSubmit={submit}
              className="overflow-visible rounded-[26px] border border-[var(--erp-tone-e3dfe6)] dark:border-slate-700 bg-card dark:bg-slate-900 shadow-[0_15px_50px_rgba(29,65,49,.055)]"
            >
              <div className="flex items-center gap-3 rounded-t-[26px] border-b border-[var(--erp-tone-edebef)] dark:border-slate-700 px-5 py-5 md:px-7">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--erp-tone-443252)] to-[var(--erp-tone-7a4e73)] text-white shadow-lg">
                  <Scissors size={23} />
                </div>

                <div className="min-w-0 flex-1">
                  <h2 className="font-extrabold text-[var(--erp-arb-392c44)] dark:text-slate-100">
                    Buat proses cutting baru
                  </h2>

                  <p className="mt-1 text-[11px] text-[#89988F] dark:text-slate-300">
                    Input bahan baku, hasil utama, dan penyusutan.
                  </p>
                </div>

                <span className="rounded-full bg-[var(--erp-panel-tone-efedf1)] dark:bg-slate-800 px-3 py-1.5 text-[10px] font-bold text-[#6F4B69] dark:text-slate-200">
                  NEW PROCESS
                </span>
              </div>

              <div className="space-y-6 p-5 md:p-7">

                {/* STEP 01 */}

                <FormSection
                  number="01"
                  title="Informasi Proses"
                  description="Tentukan lokasi dan tanggal pelaksanaan."
                  icon={<CalendarDays size={17} />}
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <SearchableSelect
                      label="Outlet / lokasi proses"
                      placeholder="Cari outlet..."
                      searchPlaceholder="Ketik kode atau nama outlet..."
                      options={outletOptions}
                      value={outletId}
                      onChange={setOutletId}
                      disabled={ownOutlet}
                      required
                    />

                    <Field label="Tanggal Cutting">
                      <div className="relative">
                        <CalendarDays
                          size={17}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#83A08F]"
                        />

                        <input
                          required
                          type="date"
                          value={processDate}
                          onChange={(event) =>
                            setProcessDate(event.target.value)
                          }
                          className={`${inputClass} pl-10`}
                        />
                      </div>
                    </Field>
                  </div>
                </FormSection>

                {/* STEP 02 */}

                <FormSection
                  number="02"
                  title="Bahan Baku Masuk"
                  description="Pilih bahan baku dari saldo OutletStock CK."
                  icon={<Beef size={17} />}
                >
                  <div className="rounded-2xl border border-[var(--erp-tone-e9e6eb)] dark:border-slate-700 bg-[var(--erp-panel-tone-faf9fa)] dark:bg-slate-800 p-4">
                    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_170px]">
                      <SearchableSelect
                        label="Barang bahan baku"
                        placeholder="Pilih bahan baku..."
                        searchPlaceholder="Ketik kode atau nama barang..."
                        options={inputOptions}
                        value={inputBarangId}
                        onChange={(value) => {
                          setInputBarangId(value);

                          if (value === hasil1BarangId) {
                            setHasil1BarangId("");
                            setHasil1Qty("");
                          }

                          if (value === hasil2BarangId) {
                            setHasil2BarangId("");
                            setHasil2Qty("");
                          }
                        }}
                        required
                      />

                      <Field label="Qty Input (KG)">
                        <input
                          required
                          min="0.001"
                          step="0.001"
                          type="number"
                          value={inputQty}
                          onChange={(event) =>
                            setInputQty(event.target.value)
                          }
                          placeholder="0.000"
                          className={inputClass}
                        />
                      </Field>
                    </div>

                    {selectedInput && (
                      <div className="mt-3 rounded-xl border border-[var(--erp-tone-e4e1e7)] dark:border-slate-700 bg-card dark:bg-slate-900 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <CheckCircle2
                              size={15}
                              className="text-[#85537D]"
                            />

                            <span className="text-[11px] font-semibold text-[#70857A] dark:text-slate-200">
                              {selectedInput.name}
                            </span>
                          </div>

                          <span className="rounded-lg bg-[#EDF6EF] dark:bg-slate-800 px-2.5 py-1 text-[10px] font-bold text-[#477653] dark:text-slate-200">
                            {selectedInput.baseUnit ||
                              selectedInput.unit}
                          </span>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-3">
                          <div>
                            <p className="text-[9px] font-bold uppercase text-[#9AA79F] dark:text-slate-400">
                              Stok tersedia
                            </p>

                            <p
                              className={`mt-1 text-lg font-black ${
                                selectedInputStock
                                  ? "text-[var(--erp-arb-523e62)] dark:text-emerald-300"
                                  : "text-red-500"
                              }`}
                            >
                              {selectedInputStock
                                ? `${qty(availableInputKg)} kg`
                                : "Tidak tersedia"}
                            </p>
                          </div>

                          <div>
                            <p className="text-[9px] font-bold uppercase text-[#9AA79F] dark:text-slate-400">
                              Estimasi stok setelah
                            </p>

                            <p className="mt-1 text-lg font-black text-[var(--erp-arb-584963)] dark:text-slate-200">
                              {qty(
                                Math.max(
                                  0,
                                  availableInputKg -
                                    inputRequested,
                                ),
                              )} kg
                            </p>
                          </div>
                        </div>

                        {inputStockInsufficient && (
                          <div className="mt-3 flex items-center gap-2 rounded-lg bg-red-50 dark:bg-red-950 p-2.5 text-[10px] font-semibold text-red-600 dark:text-red-300">
                            <AlertTriangle size={14} />
                            Stok bahan baku tidak mencukupi.
                          </div>
                        )}
                      </div>
                    )}

                    <p className="mt-3 flex items-start gap-2 text-[10px] leading-relaxed text-[#8A9A90] dark:text-slate-300">
                      <Sparkles size={13} className="mt-0.5 shrink-0" />
                      HPP bahan dihitung dari average cost OutletStock
                      saat transaksi diposting.
                    </p>
                  </div>
                </FormSection>

                {/* STEP 03 */}

                <FormSection
                  number="03"
                  title="Hasil Utama Cutting"
                  description="Hasil Cutting 1 wajib. Hasil Cutting 2 opsional. Hanya hasil yang dipilih yang menambah stok CK."
                  icon={<Boxes size={17} />}
                >
                  <div className="grid gap-3 lg:grid-cols-2">
                    <OutputInput
                      title="Hasil Cutting 1"
                      subtitle="Produk utama 01 · Wajib"
                      options={hasil1Options}
                      value={hasil1BarangId}
                      onChange={setHasil1BarangId}
                      qtyValue={hasil1Qty}
                      onQtyChange={setHasil1Qty}
                      placeholder="Pilih barang hasil 1..."
                    />

                    <OutputInput
                      title="Hasil Cutting 2"
                      subtitle="Produk utama 02 · Opsional"
                      options={hasil2Options}
                      value={hasil2BarangId}
                      onChange={(value) => {
                        setHasil2BarangId(value);

                        if (!value) {
                          setHasil2Qty("");
                        }
                      }}
                      qtyValue={hasil2Qty}
                      onQtyChange={setHasil2Qty}
                      placeholder="Pilih barang hasil 2..."
                      optional
                    />
                  </div>
                </FormSection>

                {/* STEP 04 */}

                <FormSection
                  number="04"
                  title="Penyusutan dan Trimming"
                  description="Keduanya merupakan kehilangan bahan dan tidak masuk stok."
                  icon={<Weight size={17} />}
                >
                  <div className="grid gap-3 md:grid-cols-2">

                    {/* SHRINKAGE */}

                    <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-4">
                      <div className="flex items-center gap-2">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-200">
                          <TrendingUp size={17} />
                        </div>

                        <div>
                          <p className="text-sm font-extrabold text-amber-900 dark:text-amber-200">
                            Penyusutan
                          </p>

                          <p className="text-[10px] text-amber-700 dark:text-amber-300">
                            Input manual · KG
                          </p>
                        </div>
                      </div>

                      <div className="mt-4">
                        <Field label="Qty Penyusutan (KG)">
                          <input
                            min="0"
                            step="0.001"
                            type="number"
                            value={shrinkageQty}
                            onChange={(event) =>
                              setShrinkageQty(event.target.value)
                            }
                            className={inputClass}
                          />
                        </Field>
                      </div>

                      <p className="mt-3 text-[10px] leading-relaxed text-amber-800 dark:text-amber-200">
                        Dicatat sebagai kehilangan proses. Tidak
                        membuat saldo stok atau barang masuk.
                      </p>
                    </div>

                    {/* TRIMMING */}

                    <div className="rounded-2xl border border-orange-200 dark:border-orange-900 bg-orange-50/70 dark:bg-orange-950/30 p-4">
                      <div className="flex items-center gap-2">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 dark:bg-orange-900 text-orange-700 dark:text-orange-200">
                          <Scissors size={17} />
                        </div>

                        <div>
                          <p className="text-sm font-extrabold text-orange-900 dark:text-orange-200">
                            Trimming Bonesaw
                          </p>

                          <p className="text-[10px] text-orange-700 dark:text-orange-300">
                            Dihitung otomatis · KG
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 rounded-xl border border-orange-200 dark:border-orange-900 bg-white/80 dark:bg-slate-900 px-4 py-4">
                        <p className="text-[9px] font-bold uppercase tracking-wide text-orange-700 dark:text-orange-300">
                          Sisa otomatis
                        </p>

                        <p className="mt-1 text-3xl font-black text-orange-900 dark:text-orange-200">
                          {qty(trimmingQty)} kg
                        </p>
                      </div>

                      <p className="mt-3 text-[10px] leading-relaxed text-orange-800 dark:text-orange-200">
                        Dihitung dari bahan baku dikurangi hasil utama
                        dan penyusutan. Tidak masuk stok.
                      </p>
                    </div>
                  </div>

                  {overAllocated && (
                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950 p-3 text-[11px] font-semibold text-red-700 dark:text-red-300">
                      <AlertTriangle
                        size={15}
                        className="mt-0.5 shrink-0"
                      />

                      Total hasil utama dan penyusutan melebihi bahan
                      baku. Kurangi qty sebelum posting.
                    </div>
                  )}
                </FormSection>

                {/* STEP 05 */}

                <FormSection
                  number="05"
                  title="Catatan Proses"
                  description="Tambahkan informasi operator atau kondisi bahan."
                  icon={<FileText size={17} />}
                >
                  <Field label="Catatan (Opsional)">
                    <textarea
                      rows={3}
                      value={note}
                      onChange={(event) =>
                        setNote(event.target.value)
                      }
                      placeholder="Catatan hasil cutting, operator, kondisi bahan..."
                      className={`${inputClass} resize-none`}
                    />
                  </Field>
                </FormSection>

                {/* RECONCILIATION */}

                <section className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] dark:border-slate-700 bg-gradient-to-br from-[#F2F8F3] to-[#FAFCFA] dark:from-slate-800 dark:to-slate-900 p-4 md:p-5">
                  <div className="mb-4 flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-tone-443252)] text-white">
                      <TrendingUp size={17} />
                    </div>

                    <div>
                      <h3 className="text-sm font-extrabold text-[var(--erp-arb-4a3c55)] dark:text-slate-100">
                        Rekonsiliasi Berat Cutting
                      </h3>

                      <p className="text-[10px] text-[#8A9B90] dark:text-slate-300">
                        Total input harus sama dengan hasil dan kehilangan.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                    <Metric
                      label="Bahan Baku"
                      value={`${qty(inputRequested)} kg`}
                      color="blue"
                    />

                    <Metric
                      label="Hasil Utama"
                      value={`${qty(saleableQty)} kg`}
                      color="green"
                    />

                    <Metric
                      label="Penyusutan"
                      value={`${qty(shrinkageRequested)} kg`}
                      color="orange"
                    />

                    <Metric
                      label="Trimming"
                      value={`${qty(trimmingQty)} kg`}
                      color="orange"
                    />

                    <Metric
                      label="Yield Produk"
                      value={`${qty(yieldPercent)}%`}
                      color="green"
                    />

                    <Metric
                      label="Total Kehilangan"
                      value={`${qty(
                        shrinkageRequested + trimmingQty,
                      )} kg`}
                      color="orange"
                    />
                  </div>

                  <div className="mt-4 rounded-xl border border-[#DDE9E0] dark:border-slate-700 bg-card dark:bg-slate-900 p-3">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#789084] dark:text-slate-300">
                        Distribusi bahan
                      </span>

                      <b className="text-[var(--erp-arb-584864)] dark:text-slate-100">
                        {qty(yieldPercent)}% hasil utama
                      </b>
                    </div>

                    <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-[#DDE8E0] dark:bg-slate-700">
                      <div
                        className="h-full bg-emerald-600"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(
                              0,
                              inputRequested > 0
                                ? (saleableQty / inputRequested) * 100
                                : 0,
                            ),
                          )}%`,
                        }}
                      />

                      <div
                        className="h-full bg-amber-500"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(
                              0,
                              inputRequested > 0
                                ? (shrinkageRequested /
                                    inputRequested) *
                                  100
                                : 0,
                            ),
                          )}%`,
                        }}
                      />

                      <div
                        className="h-full bg-orange-500"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(
                              0,
                              inputRequested > 0
                                ? (trimmingQty / inputRequested) *
                                  100
                                : 0,
                            ),
                          )}%`,
                        }}
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-[9px] text-[#829187] dark:text-slate-300">
                      <Legend
                        color="bg-emerald-600"
                        label="Hasil utama"
                      />

                      <Legend
                        color="bg-amber-500"
                        label="Penyusutan"
                      />

                      <Legend
                        color="bg-orange-500"
                        label="Trimming"
                      />
                    </div>

                    <div className="mt-4 border-t border-dashed border-[#DDE8E0] dark:border-slate-700 pt-3">
                      <div className="flex justify-between text-xs">
                        <span className="text-[#829187] dark:text-slate-300">
                          Total teralokasi
                        </span>

                        <b className="text-[var(--erp-arb-453850)] dark:text-slate-100">
                          {qty(
                            saleableQty +
                              shrinkageRequested +
                              trimmingQty,
                          )} kg
                        </b>
                      </div>

                      <div className="mt-1 flex justify-between text-xs">
                        <span className="text-[#829187] dark:text-slate-300">
                          Selisih rekonsiliasi
                        </span>

                        <b
                          className={
                            overAllocated
                              ? "text-red-600"
                              : "text-emerald-700 dark:text-emerald-300"
                          }
                        >
                          {qty(
                            inputRequested -
                              saleableQty -
                              shrinkageRequested -
                              trimmingQty,
                          )} kg
                        </b>
                      </div>
                    </div>
                  </div>

                  {inputRequested > 0 && !overAllocated && (
                    <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#D6E9DB] dark:border-slate-700 bg-[#EDF7EF] dark:bg-slate-900 p-3 text-[10px] font-semibold text-[#764C6F] dark:text-emerald-300">
                      <CheckCircle2 size={14} />

                      Berat sudah seimbang. Trimming otomatis dihitung
                      sebagai kehilangan, bukan stok.
                    </div>
                  )}
                </section>

                {/* SUBMIT */}

                <button
                  type="submit"
                  disabled={
                    saving ||
                    loading ||
                    !selectedInputStock ||
                    inputStockInsufficient ||
                    overAllocated
                  }
                  className="group flex w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-[var(--erp-tone-443252)] to-[var(--erp-tone-723f6a)] px-5 py-4 text-sm font-extrabold text-white shadow-lg shadow-[var(--erp-arb-443252)]/20 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
                >
                  {saving ? (
                    <Loader2
                      size={19}
                      className="animate-spin"
                    />
                  ) : (
                    <CheckCircle2 size={19} />
                  )}

                  {saving
                    ? "Memproses Stok..."
                    : "Posting Cutting & Perbarui Stok"}
                </button>

                <p className="text-center text-[10px] leading-relaxed text-[#98A59D] dark:text-slate-300">
                  Posting mengurangi bahan baku dan menambahkan hasil
                  utama yang dipilih ke OutletStock CK. Hasil Cutting 2
                  opsional. Penyusutan dan trimming hanya masuk histori
                  kehilangan.
                </p>
              </div>
            </form>

            {/* SIDEBAR */}

            <aside className="space-y-5">

              {/* HPP */}

              <section className="overflow-hidden rounded-[25px] border border-[var(--erp-tone-e3dfe6)] dark:border-slate-700 bg-card dark:bg-slate-900 shadow-[0_15px_45px_rgba(29,65,49,.05)]">
                <div className="flex items-center gap-3 border-b border-[var(--erp-tone-edebef)] dark:border-slate-700 p-5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f3f1f4)] dark:bg-slate-800 text-[#7E5A78]">
                    <Sparkles size={19} />
                  </div>

                  <div>
                    <h2 className="text-sm font-extrabold text-[var(--erp-arb-453850)] dark:text-slate-100">
                      Kalkulasi HPP
                    </h2>

                    <p className="text-[10px] text-[#94A098] dark:text-slate-300">
                      Biaya produksi hasil utama
                    </p>
                  </div>
                </div>

                <div className="space-y-4 p-5">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#9AA79F] dark:text-slate-400">
                      Bahan Baku
                    </p>

                    <p className="mt-1 text-sm font-bold text-[var(--erp-arb-493c54)] dark:text-slate-100">
                      {selectedInput?.name || "Belum dipilih"}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <CostTile
                      label="Qty Input"
                      value={`${qty(inputRequested)} kg`}
                    />

                    <CostTile
                      label="Total Output"
                      value={`${qty(saleableQty)} kg`}
                    />
                  </div>

                  <div className="rounded-xl border border-[#DDE9E0] dark:border-slate-700 bg-[#F0F7F1] dark:bg-slate-800 p-3">
                    <p className="text-[11px] font-bold text-[#73566E] dark:text-slate-200">
                      Estimasi Nilai Bahan Baku
                    </p>

                    <p className="mt-1 text-lg font-black text-[var(--erp-arb-524061)] dark:text-emerald-300">
                      {money(totalInputCost)}
                    </p>

                    <p className="mt-1 text-[10px] leading-relaxed text-[#799080] dark:text-slate-300">
                      Estimasi berdasarkan average cost OutletStock
                      per KG.
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#DDE9E0] dark:border-slate-700 bg-[#F0F7F1] dark:bg-slate-800 p-3">
                    <p className="text-[11px] font-bold text-[#73566E] dark:text-slate-200">
                      Estimasi HPP per KG
                    </p>

                    <p className="mt-1 text-lg font-black text-[var(--erp-arb-524061)] dark:text-emerald-300">
                      {money(estimatedHppPerKg)}
                    </p>

                    <p className="mt-1 text-[10px] leading-relaxed text-[#799080] dark:text-slate-300">
                      Total biaya bahan baku dibagi total hasil utama.
                      Biaya kehilangan diserap oleh hasil utama.
                    </p>
                  </div>
                </div>
              </section>

              {/* HISTORY */}

              <section className="overflow-hidden rounded-[25px] border border-[var(--erp-tone-e3dfe6)] dark:border-slate-700 bg-card dark:bg-slate-900 shadow-[0_15px_45px_rgba(29,65,49,.05)]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--erp-tone-edebef)] dark:border-slate-700 p-5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f3f1f4)] dark:bg-slate-800 text-[#7E5A78]">
                      <History size={19} />
                    </div>

                    <div>
                      <h2 className="text-sm font-extrabold text-[var(--erp-arb-453850)] dark:text-slate-100">
                        Histori Cutting
                      </h2>

                      <p className="text-[10px] text-[#94A098] dark:text-slate-300">
                        Riwayat transaksi produksi
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <CalendarDays
                        size={14}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#789282]"
                      />

                      <select
                        value={selectedHistoryMonth}
                        onChange={(event) =>
                          setSelectedHistoryMonth(event.target.value)
                        }
                        aria-label="Pilih bulan histori cutting"
                        className="min-w-[170px] appearance-none rounded-xl border border-[var(--erp-tone-e2dfe5)] dark:border-slate-700 bg-card dark:bg-slate-800 py-2.5 pl-9 pr-9 text-[10px] font-bold text-[var(--erp-arb-54485d)] dark:text-slate-100 outline-none transition focus:border-[#6D9A82] focus:ring-4 focus:ring-[#6D9A82]/10"
                      >
                        {historyMonthOptions.map((month) => (
                          <option key={month.value} value={month.value}>
                            {month.label}
                          </option>
                        ))}
                      </select>

                      <ChevronDown
                        size={14}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#789282]"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={!filteredHistory.length}
                      onClick={() =>
                        downloadTransactions(filteredHistory)
                      }
                      className="inline-flex items-center gap-2 rounded-xl bg-[var(--erp-tone-443252)] px-3 py-2.5 text-[10px] font-extrabold text-white transition hover:bg-[var(--erp-tone-723f6a)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Printer size={14} />
                      Unduh PDF Bulan Terpilih
                    </button>
                  </div>
                </div>

                <div className="p-4">
                  {loading ? (
                    <div className="flex justify-center py-12">
                      <Loader2
                        className="animate-spin text-[#6D927E]"
                        size={24}
                      />
                    </div>
                  ) : history.length === 0 ? (
                    <div className="py-12 text-center">
                      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F1F6F2] dark:bg-slate-800 text-[#8AA594]">
                        <ClipboardList size={25} />
                      </div>

                      <p className="mt-3 text-sm font-bold text-[var(--erp-arb-705b6d)] dark:text-slate-100">
                        Belum Ada Histori
                      </p>

                      <p className="mt-1 text-[10px] text-[#A0AAA4] dark:text-slate-300">
                        Transaksi cutting yang diposting akan tampil
                        di sini.
                      </p>
                    </div>
                  ) : filteredHistory.length === 0 ? (
                    <div className="py-12 text-center">
                      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F1F6F2] dark:bg-slate-800 text-[#8AA594]">
                        <CalendarDays size={25} />
                      </div>

                      <p className="mt-3 text-sm font-bold text-[var(--erp-arb-705b6d)] dark:text-slate-100">
                        Belum Ada Cutting pada Bulan Ini
                      </p>

                      <p className="mt-1 text-[10px] text-[#A0AAA4] dark:text-slate-300">
                        Tidak ada transaksi cutting pada{" "}
                        {historyMonthOptions.find(
                          (month) => month.value === selectedHistoryMonth,
                        )?.label || selectedHistoryMonth}.
                        Pilih bulan lain untuk melihat histori.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                        <p className="text-[10px] font-semibold text-[#82958A] dark:text-slate-300">
                          Menampilkan {filteredHistory.length} transaksi
                        </p>

                        <p className="text-[10px] font-bold capitalize text-[var(--erp-arb-71576d)] dark:text-emerald-300">
                          {historyMonthOptions.find(
                            (month) => month.value === selectedHistoryMonth,
                          )?.label || selectedHistoryMonth}
                        </p>
                      </div>

                      <div className="max-h-[900px] space-y-3 overflow-y-auto pr-1">
                        {filteredHistory.map((item) => (
                          <HistoryCard
                            key={item.id}
                            item={item}
                            onDownload={() =>
                              downloadTransactions([item])
                            }
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </aside>
          </div>

          <footer className="pb-3 text-center text-[10px] text-[#A0ADA4] dark:text-slate-400">
            MGB INVENTORY · CENTRAL KITCHEN · CUTTING PROCESS
          </footer>
        </div>
      </main>

      <style jsx global>{`
        .cutting-screen {
          background-image:
            radial-gradient(circle at 8% 4%, rgba(89, 139, 105, .08), transparent 26rem),
            radial-gradient(circle at 96% 18%, rgba(166, 190, 171, .12), transparent 30rem);
        }

        .cutting-screen input,
        .cutting-screen textarea,
        .cutting-screen button {
          -webkit-tap-highlight-color: transparent;
        }

        .cutting-screen button:focus-visible,
        .cutting-screen input:focus-visible,
        .cutting-screen textarea:focus-visible {
          outline: 3px solid rgba(89, 139, 105, .22);
          outline-offset: 2px;
        }

        @media (prefers-reduced-motion: no-preference) {
          .cutting-screen section,
          .cutting-screen article,
          .cutting-screen form {
            transition: box-shadow .2s ease, border-color .2s ease;
          }
        }
      `}</style>
    </>
  );
}

// =====================================================
// HEADER TAG
// =====================================================

function HeaderTag({
  icon,
  children,
}: {
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10px] font-semibold text-white/90">
      {icon}
      {children}
    </span>
  );
}

// =====================================================
// OUTPUT INPUT
// =====================================================

function OutputInput({
  title,
  subtitle,
  options,
  value,
  onChange,
  qtyValue,
  onQtyChange,
  placeholder,
  optional = false,
}: {
  title: string;
  subtitle: string;
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  qtyValue: string;
  onQtyChange: (value: string) => void;
  placeholder: string;
  optional?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-[#E6ECE7] dark:border-slate-700 bg-card dark:bg-slate-900 p-4 transition hover:border-[#A9CBB3]">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf1)] dark:bg-slate-800 text-[#764C6F]">
          <Beef size={19} />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold text-[var(--erp-arb-4a3c55)] dark:text-slate-100">
            {title}
          </p>

          <p className="text-[10px] text-[#91A098] dark:text-slate-400">
            {subtitle}
          </p>
        </div>

        {optional && (
          <span className="shrink-0 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[9px] font-bold text-slate-500 dark:text-slate-300">
            OPSIONAL
          </span>
        )}
      </div>

      <div className="space-y-3">
        <SearchableSelect
          label="Barang"
          placeholder={placeholder}
          searchPlaceholder="Cari barang..."
          options={options}
          value={value}
          onChange={onChange}
          required={!optional}
        />

        {optional && value && (
          <button
            type="button"
            onClick={() => {
              onChange("");
              onQtyChange("");
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-[10px] font-bold text-red-600 dark:text-red-300 transition hover:bg-red-100 dark:hover:bg-red-950"
          >
            <X size={13} />
            Hapus pilihan Hasil 2
          </button>
        )}

        <Field label="Hasil (KG)">
          <input
            required={!!value}
            disabled={optional && !value}
            min="0.001"
            step="0.001"
            type="number"
            value={qtyValue}
            onChange={(event) =>
              onQtyChange(event.target.value)
            }
            placeholder={optional && !value ? "Pilih barang terlebih dahulu" : "0.000"}
            className={inputClass}
          />
        </Field>

        {optional && !value && (
          <p className="text-[10px] leading-relaxed text-[#96A39A] dark:text-slate-400">
            Tidak perlu memilih barang atau mengisi qty jika proses
            cutting hanya menghasilkan satu produk utama.
          </p>
        )}
      </div>
    </div>
  );
}

// =====================================================
// SEARCHABLE DROPDOWN
// =====================================================

function SearchableSelect({
  label,
  placeholder = "Pilih...",
  searchPlaceholder = "Ketik untuk mencari...",
  options,
  value,
  onChange,
  disabled = false,
  required = false,
}: {
  label: string;
  placeholder?: string;
  searchPlaceholder?: string;
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selected = options.find(
    (option) => option.value === value,
  );

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) return options;

    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(keyword) ||
        option.value.toLowerCase().includes(keyword) ||
        (option.description || "")
          .toLowerCase()
          .includes(keyword),
    );
  }, [options, search]);

  useEffect(() => {
    if (!open) {
      setSearch("");
    }
  }, [open]);

  return (
    <div className="relative min-w-0">
      <label className="mb-1.5 block text-xs font-bold text-[#71847A] dark:text-slate-200">
        {label}

        {required && (
          <span className="ml-1 text-red-500">*</span>
        )}
      </label>

      <div className="relative">
        <button
          type="button"
          disabled={disabled}
          aria-expanded={open}
          onClick={() => {
            if (!disabled) {
              setOpen((previous) => !previous);
              setSearch("");
            }
          }}
          className={`flex min-h-[46px] w-full items-center gap-2 rounded-xl border bg-card dark:bg-slate-900 px-3.5 py-3 text-left text-sm outline-none transition ${
            open
              ? "border-[#6D9A82] ring-4 ring-[#6D9A82]/10"
              : "border-[var(--erp-tone-e2dee5)] dark:border-slate-700 hover:border-[#A7C3B1]"
          } ${
            disabled
              ? "cursor-not-allowed bg-[var(--erp-panel-tone-f6f5f6)] dark:bg-slate-950 opacity-70"
              : ""
          }`}
        >
          <span
            className={`min-w-0 flex-1 truncate font-medium ${
              selected
                ? "text-[var(--erp-arb-463b4f)] dark:text-slate-100"
                : "text-[#AAB6AF] dark:text-slate-400"
            }`}
          >
            {selected?.label || placeholder}
          </span>

          <ChevronDown
            size={17}
            className={`shrink-0 text-[#81988A] transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>

        {open && (
          <>
            <button
              type="button"
              aria-label="Tutup dropdown"
              className="fixed inset-0 z-30 cursor-default"
              onClick={() => setOpen(false)}
            />

            <div className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-2xl border border-[var(--erp-tone-e2dfe5)] dark:border-slate-700 bg-card dark:bg-slate-900 shadow-[0_18px_55px_rgba(24,55,39,.18)]">
              <div className="border-b border-[#EDF1EE] dark:border-slate-700 bg-[#FAFCFA] dark:bg-slate-800 p-3">
                <div className="relative">
                  <Search
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8CA294]"
                  />

                  <input
                    autoFocus
                    type="text"
                    value={search}
                    onChange={(event) =>
                      setSearch(event.target.value)
                    }
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        setOpen(false);
                      }

                      if (
                        event.key === "Enter" &&
                        filtered.length === 1
                      ) {
                        event.preventDefault();
                        onChange(filtered[0].value);
                        setOpen(false);
                      }
                    }}
                    placeholder={searchPlaceholder}
                    className="w-full rounded-xl border border-[var(--erp-tone-e2dee5)] dark:border-slate-700 bg-card dark:bg-slate-900 py-3 pl-10 pr-4 text-xs font-medium text-[var(--erp-arb-463b4f)] dark:text-slate-100 outline-none focus:border-[#6D9A82]"
                  />
                </div>

                <div className="mt-2 flex items-center justify-between px-1">
                  <span className="text-[10px] text-[#94A098] dark:text-slate-400">
                    Ketik kode atau nama barang
                  </span>

                  <span className="text-[10px] font-bold text-[#82677D] dark:text-emerald-300">
                    {filtered.length} hasil
                  </span>
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto p-2">
                {filtered.length === 0 ? (
                  <div className="px-3 py-8 text-center">
                    <Search
                      size={22}
                      className="mx-auto text-[#C1CDC5]"
                    />

                    <p className="mt-2 text-xs font-bold text-[#75887D] dark:text-slate-200">
                      Data tidak ditemukan
                    </p>
                  </div>
                ) : (
                  filtered.map((option) => {
                    const active = option.value === value;
                    const hasStock =
                      option.hasStockRecord ?? false;
                    const stockAmount = number(option.stock);

                    return (
                      <button
                        type="button"
                        key={option.value}
                        onMouseDown={(event) =>
                          event.preventDefault()
                        }
                        onClick={() => {
                          onChange(option.value);
                          setOpen(false);
                          setSearch("");
                        }}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ${
                          active
                            ? "bg-[#EDF6EF] dark:bg-slate-800"
                            : "hover:bg-[#F5F8F5] dark:hover:bg-slate-800"
                        }`}
                      >
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            active
                              ? "bg-[var(--erp-panel-tone-e1dde5)] dark:bg-slate-700 text-[var(--erp-arb-574366)]"
                              : "bg-[#F0F4F1] dark:bg-slate-800 text-[#82958A]"
                          }`}
                        >
                          {active ? (
                            <Check size={16} />
                          ) : (
                            <Package size={15} />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-[var(--erp-arb-4f4556)] dark:text-slate-100">
                            {option.label}
                          </p>

                          {option.description && (
                            <p
                              className={`mt-1 truncate text-[10px] font-medium ${
                                hasStock && stockAmount > 0
                                  ? "text-[#7C5876] dark:text-emerald-300"
                                  : option.hasStockRecord === false
                                    ? "text-red-500"
                                    : "text-[#97A39B] dark:text-slate-400"
                              }`}
                            >
                              {option.description}
                            </p>
                          )}
                        </div>

                        {option.stock !== undefined && (
                          <div
                            className={`shrink-0 rounded-lg px-2 py-1 text-[9px] font-extrabold ${
                              stockAmount > 0
                                ? "bg-[var(--erp-panel-tone-efedf1)] dark:bg-slate-700 text-[#477653] dark:text-emerald-300"
                                : "bg-red-50 dark:bg-red-950 text-red-500"
                            }`}
                          >
                            {qty(stockAmount)} KG
                          </div>
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="border-t border-[#EDF1EE] dark:border-slate-700 bg-[#FAFCFA] dark:bg-slate-800 px-4 py-2.5">
                <p className="text-center text-[9px] text-[#A0ADA4] dark:text-slate-400">
                  Saldo stok mengikuti outlet yang dipilih.
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// =====================================================
// FORM SECTION
// =====================================================

function FormSection({
  number: stepNumber,
  title,
  description,
  icon,
  children,
}: {
  number: string;
  title: string;
  description: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f3f1f4)] dark:bg-slate-800 text-[#7E5A78]">
          {icon}
        </div>

        <div className="min-w-0 flex-1">
          <span className="text-[9px] font-extrabold tracking-wider text-[#8DA797]">
            STEP {stepNumber}
          </span>

          <h3 className="mt-0.5 text-sm font-extrabold text-[var(--erp-arb-4a3c55)] dark:text-slate-100">
            {title}
          </h3>

          <p className="mt-1 text-[10px] text-[#91A098] dark:text-slate-400">
            {description}
          </p>
        </div>
      </div>

      <div>{children}</div>
    </section>
  );
}

// =====================================================
// SUMMARY CARD
// =====================================================

function SummaryCard({
  icon,
  label,
  value,
  description,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  description: string;
}) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-[var(--erp-tone-e3dfe6)] dark:border-slate-700 bg-card dark:bg-slate-900 p-4 shadow-[0_8px_25px_rgba(29,65,49,.035)]">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f3f1f4)] dark:bg-slate-800 text-[#7E5A78]">
        {icon}
      </div>

      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C9B92] dark:text-slate-400">
          {label}
        </p>

        <p className="mt-1 truncate text-xl font-black text-[var(--erp-arb-483854)] dark:text-slate-100">
          {value}
        </p>

        <p className="mt-0.5 text-[10px] text-[#A0AAA4] dark:text-slate-400">
          {description}
        </p>
      </div>
    </div>
  );
}

// =====================================================
// METRIC
// =====================================================

function Metric({
  label,
  value,
  color = "green",
}: {
  label: string;
  value: string;
  color?: "green" | "blue" | "orange";
}) {
  const styles = {
    green:
      "bg-[var(--erp-panel-tone-efedf1)] dark:bg-slate-800 text-[var(--erp-arb-71496b)] dark:text-emerald-300",
    blue:
      "bg-[#EDF3F9] dark:bg-slate-800 text-[#557A9C] dark:text-sky-300",
    orange:
      "bg-[#FFF4E9] dark:bg-slate-800 text-[#A77849] dark:text-orange-300",
  };

  return (
    <div className="rounded-xl border border-[var(--erp-tone-eae8ec)] dark:border-slate-700 bg-card dark:bg-slate-900 p-3">
      <p className="text-[9px] font-bold uppercase tracking-wide text-[#92A098] dark:text-slate-400">
        {label}
      </p>

      <p className="mt-2 text-sm font-extrabold text-[var(--erp-arb-584864)] dark:text-slate-100">
        {value}
      </p>

      <div
        className={`mt-2 inline-flex rounded-full px-2 py-1 text-[9px] font-bold ${styles[color]}`}
      >
        Live Calculation
      </div>
    </div>
  );
}

// =====================================================
// HISTORY CARD
// =====================================================

function HistoryCard({
  item,
  onDownload,
}: {
  item: Process;
  onDownload: () => void;
}) {
  const shrinkage = number(item.shrinkageQty);
  const trimming = number(item.trimmingQty);

  return (
    <article className="overflow-hidden rounded-2xl border border-[var(--erp-tone-eae8eb)] dark:border-slate-700 bg-card dark:bg-slate-900 transition hover:border-[#BDD5C4] hover:shadow-md">
      <div className="border-b border-[#EEF2EF] dark:border-slate-700 bg-[#FAFCFA] dark:bg-slate-800 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-extrabold text-[var(--erp-arb-453850)] dark:text-slate-100">
              {item.number}
            </p>

            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#89998F] dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <CalendarDays size={12} />
                {dateFormat(item.processDate)}
              </span>

              <span className="inline-flex items-center gap-1">
                <MapPin size={12} />
                {item.outlet?.name || "-"}
              </span>
            </div>
          </div>

          <span className="shrink-0 rounded-full border border-[#D8EBDD] dark:border-slate-700 bg-[#EDF7EF] dark:bg-slate-800 px-2.5 py-1 text-[9px] font-extrabold text-[var(--erp-arb-7b4f74)] dark:text-emerald-300">
            <CheckCircle2
              size={10}
              className="mr-1 inline"
            />
            POSTED
          </span>
        </div>
      </div>

      <div className="space-y-3 p-4">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[var(--erp-panel-tone-f8f7f8)] dark:bg-slate-800 p-3">
            <p className="text-[9px] font-bold uppercase tracking-wide text-[#94A098] dark:text-slate-400">
              Bahan Baku
            </p>

            <p className="mt-1 line-clamp-2 text-[11px] font-bold text-[var(--erp-arb-664a62)] dark:text-slate-100">
              {item.inputBarang?.name || "-"}
            </p>

            <p className="mt-1 text-xs font-extrabold text-[var(--erp-arb-4b3c57)] dark:text-slate-100">
              {qty(item.inputQty)} kg
            </p>
          </div>

          <div className="rounded-xl bg-[var(--erp-panel-tone-f3f1f4)] dark:bg-slate-800 p-3">
            <p className="text-[9px] font-bold uppercase tracking-wide text-[#82978A] dark:text-slate-400">
              HPP / KG
            </p>

            <p className="mt-2 text-sm font-extrabold text-[var(--erp-arb-524061)] dark:text-slate-100">
              {money(item.unitCostPerKg)}
            </p>

            <p className="mt-1 text-[9px] text-[#91A098] dark:text-slate-400">
              HPP hasil utama
            </p>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center gap-2">
            <Boxes
              size={13}
              className="text-[#72917D]"
            />

            <p className="text-[10px] font-extrabold text-[var(--erp-arb-7d697a)] dark:text-slate-300">
              Hasil Utama · Masuk Stok
            </p>
          </div>

          <div className="space-y-2">
            {(item.lines || []).map((line) => (
              <div
                key={line.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-[#EDF1EE] dark:border-slate-700 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-[9px] font-bold uppercase tracking-wide text-[#94A098] dark:text-slate-400">
                    {outputLabel(line.outputType)}
                  </p>

                  <p className="mt-0.5 truncate text-[11px] font-semibold text-[var(--erp-arb-664a62)] dark:text-slate-100">
                    {line.barang?.name || "-"}
                  </p>
                </div>

                <p className="shrink-0 text-xs font-extrabold text-[var(--erp-arb-574565)] dark:text-slate-100">
                  {qty(line.qty)} kg
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/20 p-3">
          <div className="mb-2 flex items-center gap-2">
            <AlertTriangle
              size={13}
              className="text-amber-700 dark:text-amber-300"
            />

            <p className="text-[10px] font-extrabold text-amber-800 dark:text-amber-200">
              Kehilangan · Tidak Masuk Stok
            </p>
          </div>

          <div className="flex justify-between text-[10px] text-amber-900 dark:text-amber-200">
            <span>Penyusutan</span>
            <b>{qty(shrinkage)} kg</b>
          </div>

          <div className="mt-1 flex justify-between text-[10px] text-amber-900 dark:text-amber-200">
            <span>Trimming Bonesaw</span>
            <b>{qty(trimming)} kg</b>
          </div>
        </div>

        {item.note && (
          <div className="flex items-start gap-2 border-t border-[#EEF2EF] dark:border-slate-700 pt-3">
            <FileText
              size={13}
              className="mt-0.5 shrink-0 text-[#A0ACA4]"
            />

            <p className="text-[10px] leading-relaxed text-[#87958D] dark:text-slate-300">
              {item.note}
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onDownload}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-e2dfe5)] dark:border-slate-700 bg-[var(--erp-panel-tone-faf9fa)] dark:bg-slate-800 px-3 py-2.5 text-[10px] font-extrabold text-[#6F4B69] dark:text-slate-200 transition hover:bg-[#EDF6EF] dark:hover:bg-slate-700"
        >
          <Printer size={14} />
          Unduh Struk PDF
        </button>
      </div>
    </article>
  );
}

// =====================================================
// SMALL COMPONENTS
// =====================================================

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-bold text-[#71847A] dark:text-slate-200">
        {label}
      </span>

      {children}
    </label>
  );
}

function CostTile({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl bg-[var(--erp-panel-tone-f8f7f8)] dark:bg-slate-800 p-3">
      <p className="text-[10px] text-[#8D9B92] dark:text-slate-400">
        {label}
      </p>

      <p className="mt-1 text-sm font-extrabold text-[var(--erp-arb-584864)] dark:text-slate-100">
        {value}
      </p>
    </div>
  );
}

function Legend({
  color,
  label,
}: {
  color: string;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2 w-2 rounded-full ${color}`} />
      {label}
    </span>
  );
}
