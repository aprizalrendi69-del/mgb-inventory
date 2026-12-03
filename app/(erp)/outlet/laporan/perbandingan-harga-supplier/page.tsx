
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
  ChevronDown,
  Check,
  X,
  CheckCheck,
  Copy,
  MessageCircle,
  ClipboardCheck,
} from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

type Outlet = { id: number; name: string; code: string };
type Supplier = { id: number; name: string; code: string };

type ApiRow = {
  barangId: number;
  code: string;
  name: string;
  unit: string;
  qtyA: number;
  priceA: number;
  totalA: number;
  qtyB: number;
  priceB: number;
  totalB: number;
  priceDiff: number;
  totalDiff: number;
  qtyDiff: number;
  priceChangePct: number | null;
};

type Report = {
  outlet: Outlet;
  supplier: Supplier | null;
  periodA: { month: number; year: number };
  periodB: { month: number; year: number };
  summary: {
    totalA: number;
    totalB: number;
    diff: number;
    changePct: number | null;
    qtyA: number;
    qtyB: number;
    itemCount: number;
  };
  rows: ApiRow[];
};

type Row = {
  barangId: number;
  code: string;
  name: string;
  unit: string;
  qtyRef: number;
  priceA: number;
  totalA: number;
  priceB: number;
  totalB: number;
  diff: number;
};

const MONTHS = [
  "Januari", "Februari", "Maret", "April",
  "Mei", "Juni", "Juli", "Agustus",
  "September", "Oktober", "November", "Desember",
];

const now = new Date();
const monthNow = now.getMonth() + 1;
const yearNow = now.getFullYear();

const money = (v: number) =>
  new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(Number(v) || 0);

const qty = (v: number) =>
  new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(Number(v) || 0);

const rupiah = (v: number) => `Rp ${money(v)}`;

const periodLabel = (m: number, y: number) =>
  `${MONTHS[m - 1]} ${y}`;

const n = (v: unknown) =>
  Number.isFinite(Number(v)) ? Number(v) : 0;

export default function PerbandinganHargaSupplierOutletPage() {
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  const [outletId, setOutletId] = useState("");
  const [supplierIds, setSupplierIds] = useState<string[]>([]);
  const [supplierSearch, setSupplierSearch] = useState("");
  const [supplierOpen, setSupplierOpen] = useState(false);

  const [monthA, setMonthA] = useState(
    String(monthNow === 1 ? 12 : monthNow - 1)
  );

  const [yearA, setYearA] = useState(
    String(monthNow === 1 ? yearNow - 1 : yearNow)
  );

  const [monthB, setMonthB] = useState(String(monthNow));
  const [yearB, setYearB] = useState(String(yearNow));

  const [report, setReport] = useState<Report | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [requiresOutlet, setRequiresOutlet] = useState(true);

  // Harga manual masing-masing periode.
  const [manualPrices, setManualPrices] = useState<
    Record<number, { a?: string; b?: string }>
  >({});

  // Qty acuan manual per barang.
  const [manualQtys, setManualQtys] = useState<
    Record<number, string>
  >({});

  // Status tombol salin pesan.
  const [messageCopied, setMessageCopied] = useState(false);

  const setManualPrice = (
    barangId: number,
    period: "a" | "b",
    value: string
  ) => {
    setManualPrices((prev) => ({
      ...prev,
      [barangId]: {
        ...prev[barangId],
        [period]: value,
      },
    }));
  };

  const setManualQty = (barangId: number, value: string) => {
    setManualQtys((prev) => ({
      ...prev,
      [barangId]: value,
    }));
  };

  const supplierParam = supplierIds.join(",");

  const filteredSuppliers = useMemo(() => {
    const q = supplierSearch.trim().toLowerCase();

    if (!q) return suppliers;

    return suppliers.filter((s) =>
      `${s.name} ${s.code || ""}`.toLowerCase().includes(q)
    );
  }, [suppliers, supplierSearch]);

  const toggleSupplier = (id: string) => {
    setSupplierIds((prev) =>
      prev.includes(id)
        ? prev.filter((v) => v !== id)
        : [...prev, id]
    );
  };

  const selectAllSuppliers = () => {
    const visibleIds = filteredSuppliers.map((s) => String(s.id));

    setSupplierIds((prev) =>
      Array.from(new Set([...prev, ...visibleIds]))
    );
  };

  const clearSuppliers = () => {
    setSupplierIds([]);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        monthA,
        yearA,
        monthB,
        yearB,
        supplierId: supplierParam,
        outletId,
      });

      const res = await fetch(
        `/api/outlet/laporan/perbandingan-harga-supplier?${params}`,
        { cache: "no-store" }
      );

      const json = await res.json();

      if (!res.ok || !json.success) {
        throw new Error(
          json.message || "Gagal memuat data perbandingan"
        );
      }

      setOutlets(json.outlets || []);
      setSuppliers(json.suppliers || []);
      setRequiresOutlet(Boolean(json.requiresOutlet));
      setReport(json.data || null);

      // Reset perubahan manual saat filter laporan berubah.
      setManualPrices({});
      setManualQtys({});
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Terjadi kesalahan"
      );
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, [
    monthA,
    yearA,
    monthB,
    yearB,
    supplierParam,
    outletId,
  ]);

  useEffect(() => {
    load();
  }, [load]);

  // =========================================================
  // DATA PERBANDINGAN
  // Qty bisa menggunakan nilai manual.
  // Jika kosong, otomatis menggunakan Qty B atau Qty A.
  // =========================================================

  const allRows = useMemo<Row[]>(
    () =>
      (report?.rows || []).map((r) => {
        const defaultQty =
          n(r.qtyB) > 0 ? n(r.qtyB) : n(r.qtyA);

        const manual = manualPrices[r.barangId];
        const manualQty = manualQtys[r.barangId];

        const qtyRef =
          manualQty !== undefined && manualQty.trim() !== ""
            ? Math.max(0, n(manualQty))
            : defaultQty;

        const priceA =
          manual?.a !== undefined && manual.a.trim() !== ""
            ? Math.max(0, n(manual.a))
            : n(r.priceA);

        const priceB =
          manual?.b !== undefined && manual.b.trim() !== ""
            ? Math.max(0, n(manual.b))
            : n(r.priceB);

        const totalA = qtyRef * priceA;
        const totalB = qtyRef * priceB;

        return {
          barangId: r.barangId,
          code: r.code || "",
          name: r.name || "-",
          unit: r.unit || "-",
          qtyRef,
          priceA,
          totalA,
          priceB,
          totalB,
          diff: totalB - totalA,
        };
      }),
    [report, manualPrices, manualQtys]
  );

  const summary = useMemo(() => {
    const t = allRows.reduce(
      (a, r) => ({
        qtyRef: a.qtyRef + r.qtyRef,
        totalA: a.totalA + r.totalA,
        totalB: a.totalB + r.totalB,
      }),
      {
        qtyRef: 0,
        totalA: 0,
        totalB: 0,
      }
    );

    const diff = t.totalB - t.totalA;

    return {
      ...t,
      diff,
      changePct:
        t.totalA === 0
          ? null
          : ((t.totalB - t.totalA) / t.totalA) * 100,
      itemCount: allRows.length,
    };
  }, [allRows]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();

    return q
      ? allRows.filter((r) =>
          `${r.name} ${r.code}`.toLowerCase().includes(q)
        )
      : allRows;
  }, [allRows, search]);

  // =========================================================
  // PESAN WHATSAPP PREMIUM
  // Hanya menyalin pesan ke clipboard.
  // =========================================================

  const whatsappMessage = useMemo(() => {
    if (!report) return "";

    const a = periodLabel(
      report.periodA.month,
      report.periodA.year
    );

    const b = periodLabel(
      report.periodB.month,
      report.periodB.year
    );

    const supplierLabel = supplierIds.length
      ? suppliers
          .filter((s) => supplierIds.includes(String(s.id)))
          .map((s) => s.name)
          .join(", ")
      : "Semua Supplier";

    const outletLabel =
      report.outlet.code === "ALL"
        ? "Mitra Garam Bogatama - Semua Outlet termasuk Central Kitchen"
        : `${report.outlet.name} (${report.outlet.code})`;

    const status =
      summary.diff > 0
        ? "🔴 NAIK / LEBIH MAHAL"
        : summary.diff < 0
          ? "🟢 TURUN / LEBIH MURAH"
          : "⚪ TIDAK ADA PERUBAHAN";

    const detailRows = allRows.map((r, i) => {
      const itemStatus =
        r.diff > 0
          ? "🔴 Naik"
          : r.diff < 0
            ? "🟢 Turun"
            : "⚪ Tetap";

      return [
        `${i + 1}. *${r.name}*`,
        `   Kode: ${r.code || "-"}`,
        `   Qty: ${qty(r.qtyRef)} ${r.unit}`,
        `   Harga ${a}: ${rupiah(r.priceA)}`,
        `   Harga ${b}: ${rupiah(r.priceB)}`,
        `   Total ${a}: ${rupiah(r.totalA)}`,
        `   Total ${b}: ${rupiah(r.totalB)}`,
        `   Selisih: ${r.diff > 0 ? "+" : r.diff < 0 ? "-" : ""}${rupiah(Math.abs(r.diff))}`,
        `   Status: ${itemStatus}`,
      ].join("\n");
    });

    return [
      "━━━━━━━━━━━━━━━━━━━━━━",
      "📊 *MGB INVENTORY*",
      "*LAPORAN PERBANDINGAN PRICELIST*",
      "━━━━━━━━━━━━━━━━━━━━━━",
      "",
      "🏢 *INFORMASI LAPORAN*",
      `Outlet: ${outletLabel}`,
      `Supplier: ${supplierLabel}`,
      `Periode A: ${a}`,
      `Periode B: ${b}`,
      "",
      "━━━━━━━━━━━━━━━━━━━━━━",
      "💰 *RINGKASAN PERBANDINGAN*",
      "━━━━━━━━━━━━━━━━━━━━━━",
      `Total Periode ${a}: *${rupiah(summary.totalA)}*`,
      `Total Periode ${b}: *${rupiah(summary.totalB)}*`,
      `Total Selisih: *${summary.diff > 0 ? "+" : summary.diff < 0 ? "-" : ""}${rupiah(Math.abs(summary.diff))}*`,
      `Perubahan: *${summary.changePct === null ? "—" : `${summary.changePct > 0 ? "+" : ""}${summary.changePct.toFixed(2)}%`}*`,
      `Status: ${status}`,
      "",
      `Total Qty Acuan: *${qty(summary.qtyRef)}*`,
      `Jumlah Jenis Barang: *${summary.itemCount}*`,
      "",
      "━━━━━━━━━━━━━━━━━━━━━━",
      "📦 *RINCIAN PER BARANG*",
      "━━━━━━━━━━━━━━━━━━━━━━",
      "",
      detailRows.length
        ? detailRows.join("\n\n")
        : "Tidak ada data barang.",
      "",
      "━━━━━━━━━━━━━━━━━━━━━━",
      "📝 *KETERANGAN PERHITUNGAN*",
      "━━━━━━━━━━━━━━━━━━━━━━",
      "• Qty acuan dapat disesuaikan secara manual.",
      "• Total A = Qty Acuan × Harga A.",
      "• Total B = Qty Acuan × Harga B.",
      "• Selisih = Total B − Total A.",
      "",
      "_Laporan dibuat melalui MGB Inventory._",
      "_Data mengikuti filter dan penyesuaian manual pada halaman laporan._",
      "━━━━━━━━━━━━━━━━━━━━━━",
    ].join("\n");
  }, [
    report,
    suppliers,
    supplierIds,
    allRows,
    summary,
  ]);

  const copyWhatsAppMessage = async () => {
    if (!whatsappMessage) return;

    try {
      await navigator.clipboard.writeText(whatsappMessage);
      setMessageCopied(true);
      window.setTimeout(() => setMessageCopied(false), 2500);
    } catch {
      // Fallback untuk browser yang tidak mendukung Clipboard API.
      const textarea = document.createElement("textarea");

      textarea.value = whatsappMessage;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      textarea.style.left = "-9999px";

      document.body.appendChild(textarea);
      textarea.select();

      const success = document.execCommand("copy");
      document.body.removeChild(textarea);

      if (success) {
        setMessageCopied(true);
        window.setTimeout(() => setMessageCopied(false), 2500);
      } else {
        setError("Gagal menyalin pesan. Silakan coba kembali.");
      }
    }
  };

  // =========================================================
  // EXPORT EXCEL
  // =========================================================

  const exportExcel = () => {
    if (!report) return;

    const a = periodLabel(
      report.periodA.month,
      report.periodA.year
    );

    const b = periodLabel(
      report.periodB.month,
      report.periodB.year
    );

    const data = [
      [
        "No",
        "Kode Barang",
        "Nama Barang",
        "Unit",
        `Qty Acuan (${b})`,
        `Harga ${a}`,
        `Total ${a}`,
        `Harga ${b}`,
        `Total ${b}`,
        "Selisih",
      ],
      ...rows.map((r, i) => [
        i + 1,
        r.code,
        r.name,
        r.unit,
        r.qtyRef,
        r.priceA,
        r.totalA,
        r.priceB,
        r.totalB,
        r.diff,
      ]),
      [
        "",
        "",
        "GRAND TOTAL",
        "",
        summary.qtyRef,
        "",
        summary.totalA,
        "",
        summary.totalB,
        summary.diff,
      ],
    ];

    const csv =
      "\uFEFF" +
      data
        .map((line) =>
          line
            .map(
              (v) =>
                `"${String(v ?? "").replace(/"/g, '""')}"`
            )
            .join(";")
        )
        .join("\r\n");

    const url = URL.createObjectURL(
      new Blob([csv], {
        type: "text/csv;charset=utf-8;",
      })
    );

    const aEl = document.createElement("a");

    aEl.href = url;
    aEl.download = `perbandingan-harga-${report.outlet.code || "OUTLET"}-${report.periodA.month}-${report.periodB.month}.csv`;

    aEl.click();
    URL.revokeObjectURL(url);
  };

  // =========================================================
  // EXPORT PDF
  // =========================================================

  const exportPdf = () => {
    if (!report) return;

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
      compress: true,
    });

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();

    const left = 8;
    const right = 8;
    const tableW = pageW - left - right;

    const a = periodLabel(
      report.periodA.month,
      report.periodA.year
    );

    const b = periodLabel(
      report.periodB.month,
      report.periodB.year
    );

    const supplierLabel = supplierIds.length
      ? suppliers
          .filter((s) => supplierIds.includes(String(s.id)))
          .map((s) => s.name)
          .join(", ")
      : "Semua Supplier";

    const outletLabel =
      report.outlet.code === "ALL"
        ? "Mitra Garam Bogatama (All Outlet include Central Kitchen)"
        : `${report.outlet.name} (${report.outlet.code})`;

    const C = {
      black: [25, 35, 30],
      green: [27, 91, 57],
      greenDark: [17, 76, 47],
      greenLight: [226, 239, 224],
      line: [115, 145, 119],
      gray: [110, 110, 110],
      grayLight: [245, 245, 245],
      red: [210, 35, 35],
      redBg: [255, 239, 235],
      good: [25, 125, 65],
      goodBg: [234, 246, 233],
      yellow: [255, 245, 194],
      white: [255, 255, 255],
    };

    const setFill = (color: number[]) =>
      doc.setFillColor(color[0], color[1], color[2]);

    const setText = (color: number[]) =>
      doc.setTextColor(color[0], color[1], color[2]);

    const setDraw = (color: number[]) =>
      doc.setDrawColor(color[0], color[1], color[2]);

    // Negatif = periode B lebih mahal.
    // Positif = periode B lebih murah.
    const pdfDiff = (r: Row) => r.totalA - r.totalB;

    const fmtDiff = (v: number) =>
      v < 0
        ? `-${money(Math.abs(v))}`
        : v > 0
          ? money(v)
          : "0";

    const direction = (v: number): "up" | "down" | "flat" =>
      v > 0 ? "up" : v < 0 ? "down" : "flat";

    const directionColor = (v: number) =>
      v > 0 ? C.red : v < 0 ? C.good : C.gray;

    const drawArrow = (
      x: number,
      y: number,
      dir: "up" | "down" | "flat",
      color: number[],
      size = 1.7
    ) => {
      setDraw(color);
      doc.setLineWidth(0.45);

      if (dir === "flat") {
        doc.line(x - size, y, x + size, y);
        doc.line(x + size - 0.7, y - 0.65, x + size, y);
        doc.line(x + size - 0.7, y + 0.65, x + size, y);
        return;
      }

      if (dir === "up") {
        doc.line(x, y + size, x, y - size);
        doc.line(x, y - size, x - 0.9, y - size + 0.9);
        doc.line(x, y - size, x + 0.9, y - size + 0.9);
      } else {
        doc.line(x, y - size, x, y + size);
        doc.line(x, y + size, x - 0.9, y + size - 0.9);
        doc.line(x, y + size, x + 0.9, y + size - 0.9);
      }
    };

    // HEADER
    setText(C.black);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("Perbandingan Pricelist", left, 12);

    doc.setFontSize(9);
    doc.text(`Periode: ${a} & ${b}`, left, 18);

    doc.setFontSize(7.5);
    doc.text(outletLabel, left, 26);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    setText(C.gray);
    doc.text(`Supplier: ${supplierLabel}`, left, 30);

    // SUMMARY BOX
    const boxW = 72;
    const boxH = 16;
    const boxX = pageW - right - boxW;
    const boxY = 5;

    const summaryPct = summary.changePct ?? 0;

    const summaryLabel =
      summary.diff > 0
        ? `${b} lebih mahal`
        : summary.diff < 0
          ? `${b} lebih murah`
          : "Tidak ada perubahan";

    setFill(C.white);
    setDraw(C.black);
    doc.setLineWidth(0.3);
    doc.rect(boxX, boxY, boxW, boxH, "FD");

    setFill(C.greenLight);
    doc.rect(boxX, boxY, boxW, 4, "F");

    setText(C.black);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6);
    doc.text("Rincian:", boxX + boxW - 2, boxY + 2.8, {
      align: "right",
    });

    setDraw(C.black);
    doc.line(boxX, boxY + 4, boxX + boxW, boxY + 4);
    doc.line(boxX, boxY + 10, boxX + boxW, boxY + 10);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6);
    doc.text("Selisih (nominal)", boxX + 2, boxY + 8);
    doc.text(summaryLabel, boxX + 2, boxY + 14);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.text(money(Math.abs(summary.diff)), boxX + boxW - 2, boxY + 8, {
      align: "right",
    });

    setText(
      summary.diff > 0
        ? C.red
        : summary.diff < 0
          ? C.good
          : C.gray
    );

    doc.text(
      `${summaryPct > 0 ? "+" : ""}${summaryPct.toFixed(2)}%`,
      boxX + boxW - 2,
      boxY + 14,
      { align: "right" }
    );

    // GRAND TOTAL
    const totalY = 36;
    const halfW = tableW / 2;

    setFill(C.greenLight);
    setDraw(C.line);
    doc.setLineWidth(0.25);

    doc.rect(left, totalY, halfW, 7, "FD");
    doc.rect(left + halfW, totalY, halfW, 7, "FD");

    setText(C.greenDark);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);

    doc.text(`Grand Total ${a}:`, left + 3, totalY + 4.6);
    doc.text(money(summary.totalA), left + halfW - 3, totalY + 4.6, {
      align: "right",
    });

    doc.text(`Grand Total ${b}:`, left + halfW + 3, totalY + 4.6);
    doc.text(money(summary.totalB), pageW - right - 3, totalY + 4.6, {
      align: "right",
    });

    setText(C.red);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(5.8);

    doc.text(
      "* Quantity acuan mengikuti nilai Qty yang ditampilkan dan dapat diedit secara manual.",
      left,
      46
    );

    // TABLE HEADER
    const head = [
      [
        {
          content: "No.",
          rowSpan: 2,
          styles: { halign: "center", valign: "middle" },
        },
        {
          content: "Nama Barang",
          rowSpan: 2,
          styles: { halign: "left", valign: "middle" },
        },
        {
          content: "Qty Acuan",
          rowSpan: 2,
          styles: { halign: "right", valign: "middle" },
        },
        {
          content: "Unit",
          rowSpan: 2,
          styles: { halign: "center", valign: "middle" },
        },
        {
          content: a.toUpperCase(),
          colSpan: 2,
          styles: { halign: "center", valign: "middle" },
        },
        {
          content: b.toUpperCase(),
          colSpan: 2,
          styles: { halign: "center", valign: "middle" },
        },
        {
          content: "Selisih",
          rowSpan: 2,
          styles: {
            halign: "center",
            valign: "middle",
            fillColor: C.yellow,
            textColor: C.black,
          },
        },
      ],
      ["Harga", "Total", "Harga", "Total"],
    ];

    // PDF menggunakan seluruh barang dan nilai Qty/Harga terbaru.
    const pdfRows = allRows;

    const body = pdfRows.map((r, i) => [
      String(i + 1),
      r.name,
      qty(r.qtyRef),
      r.unit,
      money(r.priceA),
      money(r.totalA),
      money(r.priceB),
      money(r.totalB),
      fmtDiff(pdfDiff(r)),
    ]);

    const grandDiff = summary.totalA - summary.totalB;

    const foot = [
      [
        {
          content: "GRAND TOTAL",
          colSpan: 2,
          styles: { halign: "left", fontStyle: "bold" },
        },
        {
          content: qty(summary.qtyRef),
          styles: { halign: "right", fontStyle: "bold" },
        },
        { content: "" },
        { content: "" },
        {
          content: money(summary.totalA),
          styles: { halign: "right", fontStyle: "bold" },
        },
        { content: "" },
        {
          content: money(summary.totalB),
          styles: { halign: "right", fontStyle: "bold" },
        },
        {
          content: fmtDiff(grandDiff),
          styles: { halign: "right", fontStyle: "bold" },
        },
      ],
    ];

    const widths = [8, 64, 17, 12, 25, 31, 25, 31, 30];
    const widthsTotal = widths.reduce((sum, value) => sum + value, 0);

    const columnStyles = Object.fromEntries(
      widths.map((value, i) => [
        i,
        {
          cellWidth: (value / widthsTotal) * tableW,
          halign:
            i === 0 || i === 3
              ? "center"
              : i === 1
                ? "left"
                : "right",
        },
      ])
    );

    autoTable(doc, {
      startY: 49,
      head,
      body,
      foot,
      showFoot: "lastPage",
      showHead: "everyPage",
      theme: "grid",
      tableWidth: tableW,

      margin: {
        left,
        right,
        top: 8,
        bottom: 13,
      },

      styles: {
        font: "helvetica",
        fontSize: 6.4,
        cellPadding: {
          top: 1.15,
          right: 1.3,
          bottom: 1.15,
          left: 1.3,
        },
        textColor: C.black,
        lineColor: C.line,
        lineWidth: 0.12,
        valign: "middle",
        overflow: "ellipsize",
        minCellHeight: 4.8,
      },

      headStyles: {
        fillColor: C.green,
        textColor: C.white,
        fontStyle: "bold",
        fontSize: 6.2,
        halign: "center",
        valign: "middle",
        minCellHeight: 5.5,
      },

      footStyles: {
        fillColor: C.greenLight,
        textColor: C.black,
        lineColor: C.green,
        lineWidth: 0.25,
        minCellHeight: 6,
      },

      alternateRowStyles: {
        fillColor: C.grayLight,
      },

      columnStyles,

      didParseCell: (data) => {
        if (data.section === "head") {
          if ([4, 5, 6, 7].includes(data.column.index)) {
            data.cell.styles.fillColor = C.greenLight;
            data.cell.styles.textColor = C.greenDark;
            data.cell.styles.fontStyle = "bold";
          }

          if (data.column.index === 8) {
            data.cell.styles.fillColor = C.yellow;
            data.cell.styles.textColor = C.black;
          }
        }

        if (
          data.section === "body" &&
          data.column.index === 8
        ) {
          const r = pdfRows[data.row.index];
          const difference = pdfDiff(r);

          data.cell.styles.fillColor =
            difference < 0
              ? C.redBg
              : difference > 0
                ? C.goodBg
                : C.white;

          data.cell.styles.textColor =
            difference < 0
              ? C.red
              : difference > 0
                ? C.good
                : C.gray;

          data.cell.styles.fontStyle = "bold";
          data.cell.styles.halign = "right";
          data.cell.styles.cellPadding = {
            top: 1.15,
            right: 5,
            bottom: 1.15,
            left: 1,
          };
        }

        if (
          data.section === "foot" &&
          data.column.index === 8
        ) {
          data.cell.styles.fillColor =
            grandDiff < 0
              ? C.redBg
              : grandDiff > 0
                ? C.goodBg
                : C.greenLight;

          data.cell.styles.textColor =
            grandDiff < 0
              ? C.red
              : grandDiff > 0
                ? C.good
                : C.black;

          data.cell.styles.fontStyle = "bold";
        }
      },

      didDrawCell: (data) => {
        if (
          data.section === "body" &&
          data.column.index === 8
        ) {
          const r = pdfRows[data.row.index];

          drawArrow(
            data.cell.x + 2.5,
            data.cell.y + data.cell.height / 2,
            direction(r.diff),
            directionColor(r.diff),
            1.5
          );
        }

        if (
          data.section === "foot" &&
          data.column.index === 8
        ) {
          drawArrow(
            data.cell.x + 2.5,
            data.cell.y + data.cell.height / 2,
            direction(summary.diff),
            directionColor(summary.diff),
            1.6
          );
        }
      },

      didDrawPage: () => {
        setDraw(C.line);
        doc.setLineWidth(0.2);

        doc.line(left, pageH - 9, pageW - right, pageH - 9);

        setText(C.gray);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6);

        doc.text("MGB INVENTORY", left, pageH - 4.5);

        doc.text(
          "PERBANDINGAN PRICELIST",
          pageW / 2,
          pageH - 4.5,
          { align: "center" }
        );

        doc.text(
          `Halaman ${doc.getNumberOfPages()}`,
          pageW - right,
          pageH - 4.5,
          { align: "right" }
        );
      },
    });

    const outletFile = (
      report.outlet.code || "OUTLET"
    ).replace(/[^a-z0-9-_]/gi, "-");

    doc.save(
      `Perbandingan-Pricelist-${outletFile}-${report.periodA.month}-${report.periodB.month}.pdf`
    );
  };

  // =========================================================
  // STYLE
  // =========================================================

  const selectClass =
    "mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-800 outline-none transition focus:border-emerald-500 dark:border-[#245446] dark:bg-[#071b17] dark:text-white";

  const cardClass =
    "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#245446] dark:bg-[#0d2821]";

  // =========================================================
  // UI
  // =========================================================

  return (
    <main className="min-h-screen bg-[#f4f7f5] px-3 py-5 text-slate-800 dark:bg-[#071b17] dark:text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1600px] space-y-5">

        {/* HEADER */}
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
              <ArrowLeftRight size={14} />
              OUTLET PROCUREMENT ANALYTICS
            </div>

            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
              Perbandingan Harga Supplier
            </h1>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Bandingkan harga penerimaan supplier dengan penyesuaian
              Qty dan harga secara manual. Seluruh perhitungan,
              ringkasan, dan export mengikuti nilai terbaru.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 print:hidden">
            <button
              onClick={load}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold shadow-sm hover:bg-slate-50 dark:border-[#245446] dark:bg-[#0d2821]"
            >
              <RefreshCw size={16} />
              Refresh
            </button>

            <button
              onClick={copyWhatsAppMessage}
              disabled={!report || loading}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${
                messageCopied
                  ? "bg-emerald-600"
                  : "bg-[#16734b] hover:bg-[#125d3d]"
              }`}
            >
              {messageCopied ? (
                <ClipboardCheck size={17} />
              ) : (
                <Copy size={17} />
              )}
              {messageCopied ? "Pesan Tersalin" : "Salin Pesan"}
            </button>

            <button
              onClick={exportExcel}
              disabled={!report}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-40"
            >
              <FileSpreadsheet size={16} />
              Export Excel
            </button>

            <button
              onClick={exportPdf}
              disabled={!report}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-40 dark:bg-emerald-950"
            >
              <FileText size={16} />
              Download PDF
            </button>
          </div>
        </div>

        {/* FILTER */}
        <section className={`${cardClass} print:hidden`}>
          <div className="mb-3 flex items-center gap-2 font-bold">
            <span className="h-5 w-1 rounded-full bg-emerald-500" />
            Filter Perbandingan
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">

            {/* OUTLET */}
            <label className="text-xs font-semibold text-slate-500">
              Outlet

              <select
                value={outletId}
                onChange={(e) => setOutletId(e.target.value)}
                className={selectClass}
              >
                <option value="">
                  Pilih outlet terlebih dahulu
                </option>

                {outlets.length > 0 && (
                  <option value="ALL">
                    Semua Outlet (termasuk Central Kitchen)
                  </option>
                )}

                {outlets.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>

            {/* MULTI SELECT SUPPLIER */}
            <div className="relative text-xs font-semibold text-slate-500">
              Supplier

              <button
                type="button"
                onClick={() => setSupplierOpen((v) => !v)}
                className={`${selectClass} flex items-center justify-between gap-2 text-left`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate">
                    {supplierIds.length === 0
                      ? "Semua Supplier"
                      : `${supplierIds.length} Supplier Dipilih`}
                  </span>

                  {supplierIds.length > 0 && (
                    <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      {supplierIds.length}
                    </span>
                  )}
                </span>

                <ChevronDown
                  size={16}
                  className={`shrink-0 transition-transform ${
                    supplierOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {supplierOpen && (
                <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#245446] dark:bg-[#0d2821]">

                  <div className="border-b border-slate-100 p-3 dark:border-[#245446]">
                    <div className="relative">
                      <Search
                        size={16}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                      />

                      <input
                        type="text"
                        value={supplierSearch}
                        onChange={(e) =>
                          setSupplierSearch(e.target.value)
                        }
                        onClick={(e) => e.stopPropagation()}
                        placeholder="Cari nama supplier..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-9 text-sm font-normal text-slate-800 outline-none focus:border-emerald-500 dark:border-[#245446] dark:bg-[#071b17] dark:text-white"
                      />

                      {supplierSearch && (
                        <button
                          type="button"
                          onClick={() => setSupplierSearch("")}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500"
                        >
                          <X size={15} />
                        </button>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-400">
                        {filteredSuppliers.length} supplier ditemukan
                      </span>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={selectAllSuppliers}
                          disabled={!filteredSuppliers.length}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-40 dark:bg-emerald-950 dark:text-emerald-300"
                        >
                          <CheckCheck size={12} />
                          Pilih Semua
                        </button>

                        <button
                          type="button"
                          onClick={clearSuppliers}
                          disabled={!supplierIds.length}
                          className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[10px] font-bold text-rose-600 hover:bg-rose-100 disabled:opacity-40 dark:bg-rose-950/40 dark:text-rose-300"
                        >
                          Hapus Pilihan
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="max-h-64 overflow-y-auto p-2">
                    {filteredSuppliers.length > 0 ? (
                      filteredSuppliers.map((s) => {
                        const id = String(s.id);
                        const checked = supplierIds.includes(id);

                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => toggleSupplier(id)}
                            className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ${
                              checked
                                ? "bg-emerald-50 dark:bg-emerald-950/40"
                                : "hover:bg-slate-50 dark:hover:bg-[#123a30]"
                            }`}
                          >
                            <span
                              className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${
                                checked
                                  ? "border-emerald-600 bg-emerald-600 text-white"
                                  : "border-slate-300 bg-white dark:border-[#477366] dark:bg-[#071b17]"
                              }`}
                            >
                              {checked && <Check size={13} />}
                            </span>

                            <span className="min-w-0 flex-1">
                              <span
                                className={`block truncate text-sm font-semibold ${
                                  checked
                                    ? "text-emerald-700 dark:text-emerald-300"
                                    : "text-slate-700 dark:text-slate-200"
                                }`}
                              >
                                {s.name}
                              </span>

                              {s.code && (
                                <span className="mt-0.5 block text-[10px] font-normal text-slate-400">
                                  {s.code}
                                </span>
                              )}
                            </span>

                            {checked && (
                              <Check
                                size={16}
                                className="shrink-0 text-emerald-600"
                              />
                            )}
                          </button>
                        );
                      })
                    ) : (
                      <div className="p-8 text-center">
                        <Search
                          size={22}
                          className="mx-auto mb-2 text-slate-300"
                        />

                        <p className="text-xs font-semibold text-slate-500">
                          Supplier tidak ditemukan
                        </p>

                        <p className="mt-1 text-[10px] font-normal text-slate-400">
                          Coba gunakan kata kunci lain.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 p-3 dark:border-[#245446] dark:bg-[#071b17]">
                    <span className="text-[11px] font-medium text-slate-500">
                      {supplierIds.length === 0
                        ? "Semua supplier ditampilkan"
                        : `${supplierIds.length} supplier dipilih`}
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        setSupplierOpen(false);
                        setSupplierSearch("");
                      }}
                      className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600"
                    >
                      Selesai
                    </button>
                  </div>
                </div>
              )}

              {supplierIds.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {suppliers
                    .filter((s) =>
                      supplierIds.includes(String(s.id))
                    )
                    .slice(0, 3)
                    .map((s) => (
                      <span
                        key={s.id}
                        className="inline-flex max-w-full items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                      >
                        <span className="truncate">{s.name}</span>

                        <button
                          type="button"
                          onClick={() =>
                            toggleSupplier(String(s.id))
                          }
                          className="shrink-0 hover:text-rose-500"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}

                  {supplierIds.length > 3 && (
                    <span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-500 dark:bg-[#071b17]">
                      +{supplierIds.length - 3} lainnya
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* PERIODE A */}
            <div className="rounded-xl bg-slate-50 p-2 dark:bg-[#071b17]">
              <div className="mb-1 text-xs font-semibold text-slate-500">
                Periode Sebelumnya
              </div>

              <div className="flex gap-2">
                <select
                  value={monthA}
                  onChange={(e) => setMonthA(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm dark:border-[#245446] dark:bg-[#0d2821]"
                >
                  {MONTHS.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>

                <select
                  value={yearA}
                  onChange={(e) => setYearA(e.target.value)}
                  className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm dark:border-[#245446] dark:bg-[#0d2821]"
                >
                  {[yearNow - 2, yearNow - 1, yearNow, yearNow + 1].map(
                    (y) => (
                      <option key={y}>{y}</option>
                    )
                  )}
                </select>
              </div>
            </div>

            {/* PERIODE B */}
            <div className="rounded-xl bg-slate-50 p-2 dark:bg-[#071b17]">
              <div className="mb-1 text-xs font-semibold text-slate-500">
                Periode Pembanding
              </div>

              <div className="flex gap-2">
                <select
                  value={monthB}
                  onChange={(e) => setMonthB(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm dark:border-[#245446] dark:bg-[#0d2821]"
                >
                  {MONTHS.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>

                <select
                  value={yearB}
                  onChange={(e) => setYearB(e.target.value)}
                  className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm dark:border-[#245446] dark:bg-[#0d2821]"
                >
                  {[yearNow - 2, yearNow - 1, yearNow, yearNow + 1].map(
                    (y) => (
                      <option key={y}>{y}</option>
                    )
                  )}
                </select>
              </div>
            </div>

            {/* SEARCH BARANG */}
            <label className="text-xs font-semibold text-slate-500">
              Cari Barang

              <div className="relative mt-1">
                <Search
                  className="absolute left-3 top-3 text-slate-400"
                  size={16}
                />

                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Nama / kode barang"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-9 pr-3 text-sm outline-none focus:border-emerald-500 dark:border-[#245446] dark:bg-[#071b17]"
                />
              </div>
            </label>
          </div>

          <p className="mt-3 text-xs text-slate-400">
            Qty acuan otomatis mengikuti Qty periode pembanding.
            Anda dapat mengubah Qty secara manual pada tabel.
            Kedua total akan menggunakan Qty yang sama.
          </p>
        </section>

        {/* ERROR */}
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* LOADING */}
        {loading && (
          <div
            className={`${cardClass} p-10 text-center text-sm text-slate-500`}
          >
            <RefreshCw className="mx-auto mb-2 animate-spin" />
            Memuat data perbandingan...
          </div>
        )}

        {/* PILIH OUTLET */}
        {!loading && requiresOutlet && (
          <div className="rounded-2xl border border-dashed border-emerald-300 bg-white p-12 text-center dark:border-emerald-900 dark:bg-[#0d2821]">
            <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950">
              <ArrowLeftRight />
            </div>

            <h2 className="font-bold">
              Pilih Outlet atau Semua Outlet
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Pilih satu outlet atau gabungkan seluruh transaksi
              outlet untuk melihat ringkasan pembelian.
            </p>
          </div>
        )}

        {/* REPORT */}
        {!loading && report && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold">
                  {report.outlet.name}
                </h2>

                <p className="text-sm text-slate-500">
                  {supplierIds.length
                    ? `${supplierIds.length} Supplier Dipilih`
                    : "Semua Supplier"}
                  {" · "}
                  {periodLabel(
                    report.periodA.month,
                    report.periodA.year
                  )}
                  {" vs "}
                  {periodLabel(
                    report.periodB.month,
                    report.periodB.year
                  )}
                </p>
              </div>

              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                KHUSUS OUTLET
              </span>
            </div>

            {/* SUMMARY */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  label: `Total ${MONTHS[report.periodA.month - 1]} (Qty Acuan ${MONTHS[report.periodB.month - 1]})`,
                  value: rupiah(summary.totalA),
                  sub: `Qty acuan ${qty(summary.qtyRef)}`,
                },
                {
                  label: `Total ${MONTHS[report.periodB.month - 1]}`,
                  value: rupiah(summary.totalB),
                  sub: `Qty acuan ${qty(summary.qtyRef)}`,
                },
                {
                  label: "Selisih Pengeluaran",
                  value: rupiah(Math.abs(summary.diff)),
                  sub:
                    summary.diff > 0
                      ? `${MONTHS[report.periodB.month - 1]} naik / lebih mahal`
                      : summary.diff < 0
                        ? `${MONTHS[report.periodB.month - 1]} turun / lebih murah`
                        : "Tidak ada perubahan",
                  tone:
                    summary.diff > 0
                      ? "text-rose-600"
                      : summary.diff < 0
                        ? "text-emerald-600"
                        : "",
                  icon:
                    summary.diff > 0
                      ? TrendingUp
                      : summary.diff < 0
                        ? TrendingDown
                        : undefined,
                },
                {
                  label: "Perubahan Harga",
                  value:
                    summary.changePct === null
                      ? "—"
                      : `${summary.changePct > 0 ? "+" : ""}${summary.changePct.toFixed(2)}%`,
                  sub: `${summary.itemCount} jenis barang`,
                  tone:
                    summary.changePct !== null &&
                    summary.changePct > 0
                      ? "text-rose-600"
                      : "text-emerald-600",
                },
              ].map((c, i) => (
                <div key={i} className={cardClass}>
                  <div className="text-xs font-semibold text-slate-500">
                    {c.label}
                  </div>

                  <div
                    className={`mt-2 flex items-center gap-2 text-xl font-black tracking-tight ${c.tone || ""}`}
                  >
                    {c.value}
                    {c.icon && <c.icon size={18} />}
                  </div>

                  <div className="mt-1 text-xs text-slate-400">
                    {c.sub}
                  </div>
                </div>
              ))}
            </div>

            {/* DETAIL TABLE */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-[#245446] dark:bg-[#0d2821]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4 dark:border-[#245446]">
                <div>
                  <h3 className="font-extrabold">
                    Rincian Perbandingan per Barang
                  </h3>

                  <p className="text-xs text-slate-500">
                    Qty dan harga dapat diedit. Semua total dan
                    selisih langsung dihitung ulang.
                  </p>
                </div>

                <div className="text-xs text-slate-500">
                  {rows.length} dari {allRows.length} barang
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[1250px] border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-100 text-[11px] uppercase tracking-wide text-slate-600 dark:bg-[#123a30] dark:text-slate-300">
                      <th rowSpan={2} className="px-3 py-3 text-center">
                        No.
                      </th>

                      <th rowSpan={2} className="px-3 py-3 text-left">
                        Nama Barang
                      </th>

                      <th rowSpan={2} className="px-3 py-3">
                        Unit
                      </th>

                      <th
                        rowSpan={2}
                        className="border-l border-slate-200 px-3 py-3 text-center dark:border-[#245446]"
                      >
                        Qty Acuan
                      </th>

                      <th
                        colSpan={2}
                        className="border-l border-slate-200 px-3 py-2 text-center dark:border-[#245446]"
                      >
                        {periodLabel(
                          report.periodA.month,
                          report.periodA.year
                        )}
                      </th>

                      <th
                        colSpan={2}
                        className="border-l border-slate-200 px-3 py-2 text-center dark:border-[#245446]"
                      >
                        {periodLabel(
                          report.periodB.month,
                          report.periodB.year
                        )}
                      </th>

                      <th
                        rowSpan={2}
                        className="border-l border-slate-200 px-3 py-3 text-right dark:border-[#245446]"
                      >
                        Arah & Perubahan Total
                      </th>
                    </tr>

                    <tr className="bg-slate-50 text-[11px] font-bold text-slate-500 dark:bg-[#0a211b]">
                      {["Harga", "Total", "Harga", "Total"].map(
                        (v, i) => (
                          <th
                            key={i}
                            className="px-3 py-2 text-right"
                          >
                            {v}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>

                  <tbody>
                    {rows.map((r, i) => (
                      <tr
                        key={r.barangId}
                        className="border-t border-slate-100 hover:bg-emerald-50/50 dark:border-[#245446] dark:hover:bg-emerald-950/20"
                      >
                        <td className="px-3 py-3 text-center text-slate-400">
                          {i + 1}
                        </td>

                        <td className="px-3 py-3">
                          <div className="font-semibold">
                            {r.name}
                          </div>

                          <div className="text-[10px] text-slate-400">
                            {r.code}
                          </div>
                        </td>

                        <td className="px-3 py-3 text-center text-slate-500">
                          {r.unit}
                        </td>

                        {/* QTY EDITABLE */}
                        <td className="border-l border-slate-100 px-3 py-2 text-right dark:border-[#245446]">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={
                              manualQtys[r.barangId] ??
                              String(
                                n(r.qtyRef)
                              )
                            }
                            onChange={(e) =>
                              setManualQty(
                                r.barangId,
                                e.target.value
                              )
                            }
                            className="w-28 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-2 text-right text-xs font-bold text-emerald-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 dark:border-emerald-800 dark:bg-[#071b17] dark:text-emerald-300"
                            aria-label={`Qty acuan ${r.name}`}
                          />

                          <div className="mt-1 text-center text-[9px] text-emerald-600 dark:text-emerald-400">
                            Editable
                          </div>
                        </td>

                        {/* HARGA A */}
                        <td className="px-3 py-2 text-right tabular-nums">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={
                              manualPrices[r.barangId]?.a ??
                              String(
                                report.rows.find(
                                  (x) => x.barangId === r.barangId
                                )?.priceA ?? 0
                              )
                            }
                            onChange={(e) =>
                              setManualPrice(
                                r.barangId,
                                "a",
                                e.target.value
                              )
                            }
                            className="w-32 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-right text-xs outline-none focus:border-emerald-500 dark:border-[#245446] dark:bg-[#071b17]"
                            aria-label={`Harga periode ${periodLabel(report.periodA.month, report.periodA.year)} ${r.name}`}
                          />

                          <div className="mt-1 text-[9px] text-slate-400">
                            Otomatis / manual
                          </div>
                        </td>

                        <td className="px-3 py-3 text-right font-medium tabular-nums">
                          {money(r.totalA)}
                        </td>

                        {/* HARGA B */}
                        <td className="border-l border-slate-100 px-3 py-2 text-right tabular-nums dark:border-[#245446]">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={
                              manualPrices[r.barangId]?.b ??
                              String(
                                report.rows.find(
                                  (x) => x.barangId === r.barangId
                                )?.priceB ?? 0
                              )
                            }
                            onChange={(e) =>
                              setManualPrice(
                                r.barangId,
                                "b",
                                e.target.value
                              )
                            }
                            className="w-32 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-right text-xs outline-none focus:border-emerald-500 dark:border-[#245446] dark:bg-[#071b17]"
                            aria-label={`Harga periode ${periodLabel(report.periodB.month, report.periodB.year)} ${r.name}`}
                          />

                          <div className="mt-1 text-[9px] text-slate-400">
                            Otomatis / manual
                          </div>
                        </td>

                        <td className="px-3 py-3 text-right font-medium tabular-nums">
                          {money(r.totalB)}
                        </td>

                        {/* SELISIH */}
                        <td
                          className={`border-l border-slate-100 px-3 py-3 text-right font-bold tabular-nums dark:border-[#245446] ${
                            r.diff > 0
                              ? "text-rose-600"
                              : r.diff < 0
                                ? "text-emerald-600"
                                : "text-slate-500"
                          }`}
                        >
                          {r.diff > 0
                            ? "+"
                            : r.diff < 0
                              ? "-"
                              : ""}
                          {money(Math.abs(r.diff))}
                        </td>
                      </tr>
                    ))}

                    {!rows.length && (
                      <tr>
                        <td
                          colSpan={9}
                          className="p-10 text-center text-slate-400"
                        >
                          Tidak ada data pembelian pada periode ini.
                        </td>
                      </tr>
                    )}
                  </tbody>

                  <tfoot className="bg-slate-100 font-extrabold dark:bg-[#123a30]">
                    <tr>
                      <td colSpan={3} className="px-3 py-3">
                        GRAND TOTAL
                      </td>

                      <td className="px-3 py-3 text-right">
                        {qty(summary.qtyRef)}
                      </td>

                      <td />

                      <td className="px-3 py-3 text-right">
                        {money(summary.totalA)}
                      </td>

                      <td />

                      <td className="px-3 py-3 text-right">
                        {money(summary.totalB)}
                      </td>

                      <td className="px-3 py-3 text-right">
                        {summary.diff > 0 ? "+" : summary.diff < 0 ? "-" : ""}
                        {money(Math.abs(summary.diff))}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* WHATSAPP MESSAGE PREVIEW */}
            <section className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm dark:border-[#245446] dark:bg-[#0d2821]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 bg-emerald-50/70 p-4 dark:border-[#245446] dark:bg-[#123a30]">
                <div className="flex items-center gap-3">
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-600 text-white shadow-sm">
                    <MessageCircle size={21} />
                  </div>

                  <div>
                    <h3 className="font-extrabold">
                      Pesan Laporan WhatsApp
                    </h3>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Pesan profesional siap dibagikan.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={copyWhatsAppMessage}
                  disabled={!whatsappMessage}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-sm transition disabled:opacity-40 ${
                    messageCopied
                      ? "bg-emerald-600"
                      : "bg-[#16734b] hover:bg-[#125d3d]"
                  }`}
                >
                  {messageCopied ? (
                    <ClipboardCheck size={16} />
                  ) : (
                    <Copy size={16} />
                  )}
                  {messageCopied ? "Berhasil Disalin" : "Salin Pesan"}
                </button>
              </div>

              <div className="p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Preview Pesan
                  </span>

                  <span className="text-[10px] text-slate-400">
                    {allRows.length} item · Mengikuti data terbaru
                  </span>
                </div>

                <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 p-4 font-sans text-xs leading-relaxed text-slate-700 dark:border-[#245446] dark:bg-[#071b17] dark:text-slate-300">
                  {whatsappMessage}
                </pre>

                <p className="mt-3 flex items-center gap-2 text-[11px] text-slate-400">
                  <CheckCheck size={14} className="text-emerald-500" />
                  Pesan mengikuti Qty dan harga yang sudah Anda edit,
                  termasuk seluruh rincian barang.
                </p>
              </div>
            </section>

            <p className="text-xs text-slate-400">
              Rumus: Total A = Qty acuan × Harga A. Total B =
              Qty acuan × Harga B. Perubahan = Total B − Total A.
              Qty acuan dapat diubah secara manual dan otomatis
              memperbarui seluruh perhitungan serta hasil export.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
