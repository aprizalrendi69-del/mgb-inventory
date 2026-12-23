"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileDown,
  History,
  Plus,
  Package,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from "lucide-react";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

type ExpiredItem = {
  id: number;
  kodeBarang: string;
  namaBarang: string;
  batchNumber: string;
  qty: number;
  expiredDate: string;
  sisaHari: number;
  status: "AMAN" | "WARNING" | "EXPIRED";
};

type StatusFilter = "EXPIRED" | "WARNING" | "AMAN";

const STATUS_META = {
  EXPIRED: {
    label: "Expired",
    description: "Sudah melewati tanggal",
    icon: XCircle,
    badge: "border-red-200 bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-300",
    iconWrap: "bg-red-100 dark:bg-red-900/45 text-red-600 dark:text-red-400",
    accent: "from-red-500 to-rose-600",
    soft: "bg-red-50/70 dark:bg-red-950/30",
    text: "text-red-600 dark:text-red-400",
    active:
      "border-red-300 bg-gradient-to-br from-red-50 to-rose-50 text-red-700 dark:text-red-300 shadow-[0_8px_24px_-12px_rgba(220,38,38,0.45)]",
  },
  WARNING: {
    label: "Warning",
    description: "Mendekati expired",
    icon: AlertTriangle,
    badge: "border-amber-200 bg-amber-50 dark:bg-amber-950/35 text-amber-700 dark:text-amber-300",
    iconWrap: "bg-amber-100 dark:bg-amber-900/45 text-amber-600 dark:text-amber-400",
    accent: "from-amber-400 to-orange-500",
    soft: "bg-amber-50/70 dark:bg-amber-950/30",
    text: "text-amber-600 dark:text-amber-400",
    active:
      "border-amber-300 bg-gradient-to-br from-amber-50 to-orange-50 text-amber-700 dark:text-amber-300 shadow-[0_8px_24px_-12px_rgba(245,158,11,0.45)]",
  },
  AMAN: {
    label: "Aman",
    description: "Masih dalam masa berlaku",
    icon: CheckCircle2,
    badge: "border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300",
    iconWrap: "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400",
    accent: "from-emerald-400 to-teal-600",
    soft: "bg-emerald-50/70 dark:bg-emerald-950/30",
    text: "text-emerald-600 dark:text-emerald-400",
    active:
      "border-emerald-300 bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-700 dark:text-emerald-300 shadow-[0_8px_24px_-12px_rgba(16,185,129,0.45)]",
  },
} as const;

const STATUS_OPTIONS: StatusFilter[] = [
  "EXPIRED",
  "WARNING",
  "AMAN",
];

function formatDate(date: string) {
  if (!date) return "-";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) {
    return "-";
  }

  return parsed.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatLongDate(date: string) {
  if (!date) return "-";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) {
    return "-";
  }

  return parsed.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function formatNumber(value: number) {
  return Number(value || 0).toLocaleString("id-ID");
}

function getExpiryText(item: ExpiredItem) {
  const days = Number(item.sisaHari || 0);

  if (!item.expiredDate) {
    return "Tanggal expired belum diisi";
  }

  if (item.status === "EXPIRED") {
    return `${Math.abs(days)} hari lewat`;
  }

  if (days === 0) {
    return "Hari ini";
  }

  if (days === 1) {
    return "1 hari lagi";
  }

  return `${days} hari lagi`;
}

function getExpiryTone(status: ExpiredItem["status"]) {
  if (status === "EXPIRED") {
    return {
      text: "text-red-600 dark:text-red-400",
      bg: "bg-red-50 dark:bg-red-950/35",
      border: "border-red-100 dark:border-red-900/60",
    };
  }

  if (status === "WARNING") {
    return {
      text: "text-amber-600 dark:text-amber-400",
      bg: "bg-amber-50 dark:bg-amber-950/35",
      border: "border-amber-100 dark:border-amber-900/60",
    };
  }

  return {
    text: "text-emerald-600 dark:text-emerald-400",
    bg: "bg-emerald-50 dark:bg-emerald-950/40",
    border: "border-emerald-100 dark:border-emerald-900/60",
  };
}

export default function ExpiredPage() {
  const [data, setData] = useState<ExpiredItem[]>([]);
  const [search, setSearch] = useState("");

  // Multi-select status.
  // Empty array = Semua Status.
  const [statusFilters, setStatusFilters] = useState<
    StatusFilter[]
  >([]);

  const [loading, setLoading] = useState(true);

  const [historyData, setHistoryData] = useState<ExpiredItem[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [restoreItem, setRestoreItem] = useState<ExpiredItem | null>(null);
  const [restoreQty, setRestoreQty] = useState("1");
  const [restoreLoading, setRestoreLoading] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editLoading, setEditLoading] = useState(false);

  const [deleteLoading, setDeleteLoading] = useState<number | null>(
    null
  );

  const [editData, setEditData] = useState({
    id: 0,
    batchNumber: "",
    qty: "",
    expiredDate: "",
  });

  async function load() {
    try {
      setLoading(true);

      const res = await fetch("/api/barang-batch", {
        cache: "no-store",
      });

      const json = await res.json();

      if (json.success) {
        // Batch dengan qty positif tampil pada daftar expired.
        // Batch qty nol tetap disimpan di Catatan Transaksi dan tidak dihapus.
        const allBatches = (json.data ?? []) as ExpiredItem[];
        setData(allBatches.filter((item) => Number(item.qty ?? 0) > 0));
        setHistoryData(allBatches.filter((item) => Number(item.qty ?? 0) <= 0));
      } else {
        setData([]);
        setHistoryData([]);
      }
    } catch (error) {
      console.error("Gagal mengambil data expired:", error);
      setData([]);
      setHistoryData([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function toggleStatus(statusValue: StatusFilter) {
    setStatusFilters((prev) => {
      if (prev.includes(statusValue)) {
        return prev.filter((item) => item !== statusValue);
      }

      return [...prev, statusValue];
    });
  }

  function resetFilters() {
    setSearch("");
    setStatusFilters([]);
  }

  const filtered = useMemo(() => {
    const keyword = search.toLowerCase().trim();

    return data.filter((item) => {
      const cocokSearch =
        !keyword ||
        item.namaBarang?.toLowerCase().includes(keyword) ||
        item.kodeBarang?.toLowerCase().includes(keyword) ||
        item.batchNumber?.toLowerCase().includes(keyword);

      const cocokStatus =
        statusFilters.length === 0 ||
        statusFilters.includes(item.status);

      return cocokSearch && cocokStatus;
    });
  }, [data, search, statusFilters]);

  const summary = useMemo(() => {
    const expired = data.filter(
      (item) => item.status === "EXPIRED"
    ).length;

    const warning = data.filter(
      (item) => item.status === "WARNING"
    ).length;

    const aman = data.filter(
      (item) => item.status === "AMAN"
    ).length;

    const totalQty = data.reduce(
      (sum, item) => sum + Number(item.qty || 0),
      0
    );

    const filteredQty = filtered.reduce(
      (sum, item) => sum + Number(item.qty || 0),
      0
    );

    return {
      total: data.length,
      expired,
      warning,
      aman,
      totalQty,
      filteredQty,
    };
  }, [data, filtered]);

  function renderStatus(itemStatus: ExpiredItem["status"]) {
    const meta = STATUS_META[itemStatus];
    const Icon = meta.icon;

    return (
      <span
        className={[
          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5",
          "text-[11px] font-bold uppercase tracking-[0.04em]",
          meta.badge,
        ].join(" ")}
      >
        <Icon className="h-3.5 w-3.5" />
        {meta.label}
      </span>
    );
  }

  async function exportPDF() {
    if (filtered.length === 0) {
      alert("Tidak ada data sesuai filter untuk diexport.");
      return;
    }

    try {
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const now = new Date();
      const margin = 15;
      const contentWidth = pageWidth - margin * 2;

      const C = {
        forest: [24, 53, 45] as [number, number, number],
        forest2: [43, 87, 72] as [number, number, number],
        ink: [31, 41, 37] as [number, number, number],
        muted: [112, 122, 116] as [number, number, number],
        line: [222, 228, 223] as [number, number, number],
        paper: [250, 251, 249] as [number, number, number],
        white: [255, 255, 255] as [number, number, number],
        gold: [190, 153, 91] as [number, number, number],
        red: [177, 54, 54] as [number, number, number],
        redSoft: [253, 241, 239] as [number, number, number],
        amber: [166, 111, 31] as [number, number, number],
        amberSoft: [252, 247, 235] as [number, number, number],
        green: [35, 119, 83] as [number, number, number],
        greenSoft: [237, 247, 240] as [number, number, number],
      };

      const countExpired = filtered.filter((x) => x.status === "EXPIRED").length;
      const countWarning = filtered.filter((x) => x.status === "WARNING").length;
      const countSafe = filtered.filter((x) => x.status === "AMAN").length;
      const totalQty = filtered.reduce((sum, x) => sum + Number(x.qty || 0), 0);
      const riskQty = filtered
        .filter((x) => x.status !== "AMAN")
        .reduce((sum, x) => sum + Number(x.qty || 0), 0);

      const statusLabel =
        statusFilters.length === 0
          ? "Semua Status"
          : statusFilters.map((x) => STATUS_META[x].label).join(" / ");

      const searchLabel = search.trim() || "Semua Barang";
      const reportNumber = `INV-EXP-${now.getFullYear()}${String(
        now.getMonth() + 1
      ).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-${String(
        now.getHours()
      ).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;

      const dateText = now.toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      });
      const timeText = now.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      });

      const moneyLikeNumber = (value: number) =>
        Number(value || 0).toLocaleString("id-ID", {
          maximumFractionDigits: 2,
        });

      const drawDottedLine = (y: number) => {
        pdf.setDrawColor(...C.line);
        pdf.setLineWidth(0.25);
        for (let x = margin; x < pageWidth - margin; x += 2.2) {
          pdf.line(x, y, Math.min(x + 0.9, pageWidth - margin), y);
        }
      };

      const drawPageFooter = (page: number, total: number) => {
        const y = pageHeight - 12;
        pdf.setDrawColor(...C.line);
        pdf.setLineWidth(0.25);
        pdf.line(margin, y - 4, pageWidth - margin, y - 4);

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(7);
        pdf.setTextColor(...C.forest);
        pdf.text("PT. MITRA GARAM BOGATAMA", margin, y);

        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(6.5);
        pdf.setTextColor(...C.muted);
        pdf.text("Dokumen internal • MGB ERP Inventory Control", margin, y + 4);

        pdf.text(`Halaman ${page} dari ${total}`, pageWidth - margin, y + 4, {
          align: "right",
        });
      };

      // HEADER DOKUMEN — gaya nota / bukti transaksi yang bersih dan mudah dicetak.
      pdf.setFillColor(...C.forest);
      pdf.roundedRect(margin, 13, contentWidth, 36, 3, 3, "F");

      pdf.setFillColor(...C.gold);
      pdf.roundedRect(margin + 6, 19, 1.3, 23, 0.6, 0.6, "F");

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(220, 231, 222);
      pdf.text("PT. MITRA GARAM BOGATAMA", margin + 12, 21);

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(17);
      pdf.setTextColor(...C.white);
      pdf.text("LAPORAN BARANG EXPIRED", margin + 12, 30);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      pdf.setTextColor(220, 231, 222);
      pdf.text("INVENTORY CONTROL  /  BATCH MONITORING", margin + 12, 37);

      pdf.setDrawColor(111, 145, 128);
      pdf.setLineWidth(0.25);
      pdf.line(pageWidth - 68, 19, pageWidth - 68, 43);

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6);
      pdf.setTextColor(205, 220, 209);
      pdf.text("NOMOR DOKUMEN", pageWidth - 62, 22);

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(...C.white);
      pdf.text(reportNumber, pageWidth - 62, 27);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6);
      pdf.setTextColor(205, 220, 209);
      pdf.text("TANGGAL CETAK", pageWidth - 62, 34);

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.setTextColor(...C.white);
      pdf.text(`${dateText} • ${timeText}`, pageWidth - 62, 39);

      // RINGKASAN DOKUMEN
      let y = 57;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(...C.ink);
      pdf.text("RINGKASAN LAPORAN", margin, y);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6.5);
      pdf.setTextColor(...C.muted);
      pdf.text("Rekap batch berdasarkan filter yang sedang diterapkan pada halaman", margin, y + 4);

      const cardY = 66;
      const cardGap = 3;
      const cardW = (contentWidth - cardGap * 3) / 4;
      const cards = [
        { label: "TOTAL BATCH", value: String(filtered.length), detail: `${moneyLikeNumber(totalQty)} qty`, color: C.forest, tint: [242, 246, 242] as [number, number, number] },
        { label: "EXPIRED", value: String(countExpired), detail: "Perlu tindakan", color: C.red, tint: C.redSoft },
        { label: "WARNING", value: String(countWarning), detail: "Perlu dipantau", color: C.amber, tint: C.amberSoft },
        { label: "AMAN", value: String(countSafe), detail: "Masih berlaku", color: C.green, tint: C.greenSoft },
      ];

      cards.forEach((card, index) => {
        const x = margin + index * (cardW + cardGap);
        pdf.setFillColor(...card.tint);
        pdf.setDrawColor(...C.line);
        pdf.roundedRect(x, cardY, cardW, 20, 2, 2, "FD");

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(5.8);
        pdf.setTextColor(...C.muted);
        pdf.text(card.label, x + 3, cardY + 5.5);

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(13);
        pdf.setTextColor(...card.color);
        pdf.text(card.value, x + 3, cardY + 13);

        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(5.8);
        pdf.setTextColor(...C.muted);
        pdf.text(card.detail, x + 3, cardY + 17);
      });

      // INFORMASI FILTER — disusun seperti detail transaksi pada nota.
      const infoY = 93;
      pdf.setFillColor(...C.paper);
      pdf.setDrawColor(...C.line);
      pdf.roundedRect(margin, infoY, contentWidth, 22, 2, 2, "FD");

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6);
      pdf.setTextColor(...C.muted);
      pdf.text("PARAMETER LAPORAN", margin + 4, infoY + 5);

      const metaColumns = [
        { label: "STATUS", value: statusLabel, x: margin + 4 },
        { label: "PENCARIAN", value: searchLabel, x: margin + 65 },
        { label: "TOTAL QTY", value: moneyLikeNumber(totalQty), x: margin + 132 },
      ];

      metaColumns.forEach((item) => {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(5.8);
        pdf.setTextColor(...C.muted);
        pdf.text(item.label, item.x, infoY + 11);

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(7);
        pdf.setTextColor(...C.ink);
        const maxWidth = item.label === "PENCARIAN" ? 60 : 58;
        pdf.text(pdf.splitTextToSize(item.value, maxWidth).slice(0, 1), item.x, infoY + 16);
      });

      // DETAIL ITEM
      const tableStartY = 123;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(...C.ink);
      pdf.text("RINCIAN BATCH", margin, 119);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6.2);
      pdf.setTextColor(...C.muted);
      pdf.text(`${filtered.length} baris data tercantum dalam dokumen ini`, pageWidth - margin, 119, {
        align: "right",
      });

      autoTable(pdf, {
        startY: tableStartY,
        head: [[
          "NO",
          "KODE",
          "NAMA BARANG",
          "NOMOR BATCH",
          "QTY",
          "TGL. EXPIRED",
          "SISA MASA",
          "STATUS",
        ]],
        body: filtered.map((item, index) => [
          String(index + 1).padStart(2, "0"),
          item.kodeBarang || "-",
          item.namaBarang || "-",
          item.batchNumber || "-",
          moneyLikeNumber(Number(item.qty || 0)),
          formatDate(item.expiredDate),
          !item.expiredDate
            ? "Belum diisi"
            : item.status === "EXPIRED"
              ? `${Math.abs(Number(item.sisaHari || 0))} hari lewat`
              : Number(item.sisaHari || 0) === 0
                ? "Hari ini"
                : `${Number(item.sisaHari || 0)} hari lagi`,
          item.status,
        ]),
        theme: "plain",
        margin: { left: margin, right: margin, bottom: 25, top: 13 },
        styles: {
          font: "helvetica",
          fontSize: 7,
          textColor: C.ink,
          lineColor: C.line,
          lineWidth: 0.18,
          cellPadding: { top: 3.2, right: 2.2, bottom: 3.2, left: 2.2 },
          valign: "middle",
          overflow: "linebreak",
        },
        headStyles: {
          fillColor: C.forest,
          textColor: C.white,
          fontStyle: "bold",
          fontSize: 6.2,
          halign: "center",
          cellPadding: { top: 3.5, right: 2, bottom: 3.5, left: 2 },
        },
        alternateRowStyles: { fillColor: [248, 250, 248] },
        columnStyles: {
          0: { cellWidth: 8, halign: "center" },
          1: { cellWidth: 21, fontStyle: "bold" },
          2: { cellWidth: 39, fontStyle: "bold" },
          3: { cellWidth: 27 },
          4: { cellWidth: 13, halign: "right", fontStyle: "bold" },
          5: { cellWidth: 23, halign: "center" },
          6: { cellWidth: 27, halign: "center" },
          7: { cellWidth: 22, halign: "center", fontStyle: "bold" },
        },
        didParseCell: (hook) => {
          if (hook.section !== "body") return;
          const item = filtered[hook.row.index];
          if (!item) return;

          if (hook.column.index === 7) {
            hook.cell.styles.textColor =
              item.status === "EXPIRED"
                ? C.red
                : item.status === "WARNING"
                  ? C.amber
                  : C.green;
            hook.cell.styles.fillColor =
              item.status === "EXPIRED"
                ? C.redSoft
                : item.status === "WARNING"
                  ? C.amberSoft
                  : C.greenSoft;
            hook.cell.styles.fontStyle = "bold";
          }

          if (hook.column.index === 6) {
            hook.cell.styles.textColor =
              item.status === "EXPIRED"
                ? C.red
                : item.status === "WARNING"
                  ? C.amber
                  : C.green;
            hook.cell.styles.fontStyle = "bold";
          }
        },
        didDrawPage: (hook) => {
          const page = pdf.getCurrentPageInfo().pageNumber;
          if (page > 1) {
            pdf.setFillColor(...C.forest);
            pdf.rect(0, 0, pageWidth, 8, "F");
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(7);
            pdf.setTextColor(...C.white);
            pdf.text("MGB ERP  /  LAPORAN BARANG EXPIRED", margin, 5.3);
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(6);
            pdf.text(reportNumber, pageWidth - margin, 5.3, { align: "right" });
          }
        },
      });

      // TOTAL / PENUTUP DOKUMEN
      const finalY = (pdf as any).lastAutoTable?.finalY ?? tableStartY + 10;
      let closingY = finalY + 9;

      if (closingY + 39 > pageHeight - 18) {
        pdf.addPage();
        closingY = 22;
      }

      drawDottedLine(closingY);
      closingY += 7;

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.setTextColor(...C.muted);
      pdf.text("REKAPITULASI AKHIR", margin, closingY);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      pdf.setTextColor(...C.ink);
      pdf.text("Jumlah batch", margin, closingY + 6);
      pdf.text("Total quantity", margin, closingY + 11);
      pdf.text("Qty berstatus expired / warning", margin, closingY + 16);

      pdf.setFont("helvetica", "bold");
      pdf.text(String(filtered.length), pageWidth - margin, closingY + 6, { align: "right" });
      pdf.text(moneyLikeNumber(totalQty), pageWidth - margin, closingY + 11, { align: "right" });
      pdf.setTextColor(...(riskQty > 0 ? C.red : C.green));
      pdf.text(moneyLikeNumber(riskQty), pageWidth - margin, closingY + 16, { align: "right" });

      const signY = closingY + 25;
      pdf.setDrawColor(...C.line);
      pdf.line(pageWidth - 66, signY + 12, pageWidth - margin, signY + 12);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6.5);
      pdf.setTextColor(...C.muted);
      pdf.text("Dicetak melalui MGB ERP", pageWidth - 66, signY + 16);
      pdf.text("Dokumen sistem / tidak memerlukan tanda tangan basah", margin, signY + 16);

      const totalPages = pdf.getNumberOfPages();
      for (let page = 1; page <= totalPages; page++) {
        pdf.setPage(page);
        drawPageFooter(page, totalPages);
      }

      const safeSearch = search
        .trim()
        .replace(/[^a-zA-Z0-9-_]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 35);
      const safeStatus = statusFilters.length === 0 ? "SEMUA" : statusFilters.join("-");
      const filename = [
        "MGB-Laporan-Barang-Expired",
        safeStatus,
        safeSearch || null,
        now.toISOString().slice(0, 10),
      ].filter(Boolean).join("-") + ".pdf";

      pdf.save(filename);
    } catch (error) {
      console.error("Gagal export PDF expired:", error);
      alert("Gagal membuat PDF. Pastikan package jspdf dan jspdf-autotable tersedia.");
    }
  }

  function openEdit(item: ExpiredItem) {
    setEditData({
      id: item.id,
      batchNumber: item.batchNumber ?? "",
      qty: String(item.qty ?? ""),
      expiredDate: item.expiredDate
        ? new Date(item.expiredDate)
            .toISOString()
            .split("T")[0]
        : "",
    });

    setEditOpen(true);
  }

  async function handleUpdate() {
    if (!editData.id) return;

    if (
      editData.qty === "" ||
      Number(editData.qty) < 0
    ) {
      alert("Qty tidak valid.");
      return;
    }

    if (!editData.expiredDate) {
      alert("Tanggal expired wajib diisi.");
      return;
    }

    try {
      setEditLoading(true);

      const res = await fetch(
        `/api/barang-batch/${editData.id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            batchNumber: editData.batchNumber,
            qty: Number(editData.qty),
            expiredDate: editData.expiredDate,
          }),
        }
      );

      const json = await res.json();

      if (!res.ok || !json.success) {
        throw new Error(
          json.message ||
            "Gagal mengubah data batch."
        );
      }

      setEditOpen(false);
      await load();

      alert("Data batch berhasil diperbarui.");
    } catch (error: any) {
      console.error(
        "Gagal update batch:",
        error
      );

      alert(
        error?.message ||
          "Terjadi kesalahan saat mengubah data."
      );
    } finally {
      setEditLoading(false);
    }
  }

  function openRestore(item: ExpiredItem) {
    setRestoreItem(item);
    setRestoreQty("1");
  }

  async function handleRestore() {
    if (!restoreItem) return;
    const amount = Number(restoreQty);
    if (!Number.isFinite(amount) || amount <= 0) {
      alert("Jumlah barang yang ditambahkan harus lebih dari 0.");
      return;
    }

    try {
      setRestoreLoading(true);
      const res = await fetch(`/api/barang-batch/${restoreItem.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchNumber: restoreItem.batchNumber ?? "",
          qty: Number(restoreItem.qty || 0) + amount,
          expiredDate: restoreItem.expiredDate
            ? new Date(restoreItem.expiredDate).toISOString().split("T")[0]
            : "",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Gagal menambahkan stok barang.");
      }

      setRestoreItem(null);
      await load();
      alert("Stok berhasil ditambahkan. Batch kembali ke daftar monitoring expired.");
    } catch (error: any) {
      console.error("Gagal menambahkan stok dari catatan transaksi:", error);
      alert(error?.message || "Terjadi kesalahan saat menambahkan stok.");
    } finally {
      setRestoreLoading(false);
    }
  }

  async function handleDelete(item: ExpiredItem) {
    const yakin = window.confirm(
      `Hapus batch "${
        item.batchNumber || "-"
      }" dari barang "${item.namaBarang}"?\n\nData yang dihapus tidak dapat dikembalikan.`
    );

    if (!yakin) return;

    try {
      setDeleteLoading(item.id);

      const res = await fetch(
        `/api/barang-batch/${item.id}`,
        {
          method: "DELETE",
        }
      );

      const json = await res.json();

      if (!res.ok || !json.success) {
        throw new Error(
          json.message ||
            "Gagal menghapus batch."
        );
      }

      await load();

      alert("Batch berhasil dihapus.");
    } catch (error: any) {
      console.error(
        "Gagal menghapus batch:",
        error
      );

      alert(
        error?.message ||
          "Terjadi kesalahan saat menghapus data."
      );
    } finally {
      setDeleteLoading(null);
    }
  }

  const hasFilter =
    search.trim() !== "" ||
    statusFilters.length > 0;

  const statusFilterLabel =
    statusFilters.length === 0
      ? "Semua Status"
      : statusFilters.length === 3
      ? "Semua Status"
      : statusFilters
          .map((item) => STATUS_META[item].label)
          .join(" + ");

  return (
    <div className="min-h-screen bg-[var(--erp-panel-tone-f5f4f5)] text-slate-800 transition-colors duration-300 dark:bg-[var(--erp-tone-0e0b10)] dark:text-slate-100">
      {/* =====================================================
          BACKGROUND DECORATION
      ====================================================== */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-emerald-100/40 blur-3xl" />
        <div className="absolute -left-32 top-[45%] h-96 w-96 rounded-full bg-slate-200/40 blur-3xl" />
      </div>

      <main className="relative mx-auto max-w-[1680px] px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
        {/* =====================================================
            PREMIUM HEADER
        ====================================================== */}
        <section className="relative mb-6 overflow-hidden rounded-[28px] border border-slate-200/80 dark:border-[var(--erp-tone-332d38)] dark:border-[var(--erp-tone-332d38)] bg-card dark:bg-[var(--erp-tone-17131a)] shadow-[0_12px_45px_-20px_rgba(15,23,42,0.22)]">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_90%_20%,rgba(73,127,112,0.12),transparent_30%)]" />

          <div className="relative flex flex-col gap-6 p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <div className="relative shrink-0">
                <div className="absolute inset-0 rounded-2xl bg-emerald-500/20 blur-xl" />

                <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--erp-tone-7a4e73)] to-[var(--erp-tone-281d30)] text-white shadow-lg shadow-emerald-900/20">
                  <Package className="h-7 w-7" />
                </div>
              </div>

              <div className="min-w-0">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-100 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-700 dark:text-emerald-300">
                    <ShieldCheck className="h-3 w-3" />
                    Inventory Control
                  </span>

                  <span className="hidden text-slate-300 dark:text-slate-600 sm:inline">
                    /
                  </span>

                  <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    Batch Monitoring
                  </span>
                </div>

                <h1 className="text-2xl font-black tracking-tight text-slate-950 dark:text-slate-50 sm:text-3xl">
                  Monitoring Barang Expired
                </h1>

                <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                  Pantau masa berlaku seluruh batch,
                  identifikasi risiko expired, dan
                  kelola data batch dari satu dashboard.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-4 text-sm font-bold text-amber-800 dark:text-amber-300 shadow-sm transition hover:bg-amber-100 dark:hover:bg-amber-900/40"
              >
                <History className="h-4 w-4" />
                Catatan Transaksi Barang
                <span className="rounded-full bg-amber-200/80 dark:bg-amber-900/70 px-2 py-0.5 text-[10px] font-black text-amber-900 dark:text-amber-200">
                  {historyData.length}
                </span>
              </button>

              <button
                type="button"
                onClick={load}
                disabled={loading}
                className="group inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-[var(--erp-tone-332d38)] bg-card dark:bg-[var(--erp-tone-17131a)] px-4 text-sm font-bold text-slate-700 dark:text-slate-300 shadow-sm transition-all hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-[var(--erp-tone-231e27)] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 transition-transform ${
                    loading
                      ? "animate-spin"
                      : "group-hover:rotate-90"
                  }`}
                />
                Refresh
              </button>

              <button
                type="button"
                onClick={exportPDF}
                disabled={
                  loading || filtered.length === 0
                }
                className="group inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-281d30)] px-4 text-sm font-bold text-white shadow-lg shadow-[var(--erp-arb-281d30)]/15 transition-all hover:-translate-y-0.5 hover:bg-[var(--erp-tone-362841)] hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
              >
                <FileDown className="h-4 w-4 transition-transform group-hover:-translate-y-0.5" />
                Export PDF
              </button>
            </div>
          </div>
        </section>

        {/* =====================================================
            KPI CARDS
        ====================================================== */}
        <section className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {/* TOTAL */}
          <div className="group relative overflow-hidden rounded-[22px] border border-slate-200/80 dark:border-[var(--erp-tone-332d38)] dark:border-[var(--erp-tone-332d38)] bg-card dark:bg-[var(--erp-tone-17131a)] p-5 shadow-[0_8px_30px_-18px_rgba(15,23,42,0.3)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl">
            <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-slate-100 dark:bg-[var(--erp-tone-2a252e)] opacity-70 transition-transform duration-500 group-hover:scale-125" />

            <div className="relative flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                  Total Batch
                </p>

                <p className="mt-2 text-3xl font-black tracking-tight text-slate-900 dark:text-slate-100">
                  {summary.total}
                </p>

                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  {formatNumber(summary.totalQty)} total
                  qty
                </p>
              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 dark:bg-[var(--erp-tone-2a252e)] text-slate-600 dark:text-slate-300 transition-transform group-hover:scale-105">
                <Package className="h-5 w-5" />
              </div>
            </div>

            <div className="relative mt-4 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-[var(--erp-tone-2a252e)]">
              <div className="h-full w-full rounded-full bg-slate-300" />
            </div>
          </div>

          {/* EXPIRED */}
          <div className="group relative overflow-hidden rounded-[22px] border border-red-100 dark:border-red-900/60 bg-card dark:bg-[var(--erp-tone-17131a)] p-5 shadow-[0_8px_30px_-18px_rgba(127,29,29,0.25)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl">
            <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-red-50 dark:bg-red-950/35 transition-transform duration-500 group-hover:scale-125" />

            <div className="relative flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                  Expired
                </p>

                <p className="mt-2 text-3xl font-black tracking-tight text-red-600 dark:text-red-400">
                  {summary.expired}
                </p>

                <p className="mt-1 text-xs text-red-500/70 dark:text-red-300/80">
                  Perlu tindakan
                </p>
              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-950/35 text-red-600 dark:text-red-400 transition-transform group-hover:scale-105">
                <XCircle className="h-5 w-5" />
              </div>
            </div>

            <div className="relative mt-4 h-1 overflow-hidden rounded-full bg-red-50 dark:bg-red-950/35">
              <div
                className="h-full rounded-full bg-gradient-to-r from-red-500 to-rose-500 transition-all"
                style={{
                  width:
                    summary.total > 0
                      ? `${Math.max(
                          4,
                          (summary.expired /
                            summary.total) *
                            100
                        )}%`
                      : "0%",
                }}
              />
            </div>
          </div>

          {/* WARNING */}
          <div className="group relative overflow-hidden rounded-[22px] border border-amber-100 dark:border-amber-900/60 bg-card dark:bg-[var(--erp-tone-17131a)] p-5 shadow-[0_8px_30px_-18px_rgba(146,64,14,0.25)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl">
            <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-amber-50 dark:bg-amber-950/35 transition-transform duration-500 group-hover:scale-125" />

            <div className="relative flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                  Warning
                </p>

                <p className="mt-2 text-3xl font-black tracking-tight text-amber-600 dark:text-amber-400">
                  {summary.warning}
                </p>

                <p className="mt-1 text-xs text-amber-500/70 dark:text-amber-300/80">
                  Mendekati expired
                </p>
              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 dark:bg-amber-950/35 text-amber-600 dark:text-amber-400 transition-transform group-hover:scale-105">
                <AlertTriangle className="h-5 w-5" />
              </div>
            </div>

            <div className="relative mt-4 h-1 overflow-hidden rounded-full bg-amber-50 dark:bg-amber-950/35">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all"
                style={{
                  width:
                    summary.total > 0
                      ? `${Math.max(
                          4,
                          (summary.warning /
                            summary.total) *
                            100
                        )}%`
                      : "0%",
                }}
              />
            </div>
          </div>

          {/* AMAN */}
          <div className="group relative overflow-hidden rounded-[22px] border border-emerald-100 dark:border-emerald-900/60 bg-card dark:bg-[var(--erp-tone-17131a)] p-5 shadow-[0_8px_30px_-18px_rgba(6,78,59,0.25)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl">
            <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-emerald-50 dark:bg-emerald-950/40 transition-transform duration-500 group-hover:scale-125" />

            <div className="relative flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                  Aman
                </p>

                <p className="mt-2 text-3xl font-black tracking-tight text-emerald-600 dark:text-emerald-400">
                  {summary.aman}
                </p>

                <p className="mt-1 text-xs text-emerald-500/70 dark:text-emerald-300/80">
                  Dalam masa berlaku
                </p>
              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 transition-transform group-hover:scale-105">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </div>

            <div className="relative mt-4 h-1 overflow-hidden rounded-full bg-emerald-50 dark:bg-emerald-950/40">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-600 transition-all"
                style={{
                  width:
                    summary.total > 0
                      ? `${Math.max(
                          4,
                          (summary.aman /
                            summary.total) *
                            100
                        )}%`
                      : "0%",
                }}
              />
            </div>
          </div>
        </section>

        {/* =====================================================
            PREMIUM FILTER / CONTROL BAR
        ====================================================== */}
        <section className="mb-5 overflow-hidden rounded-[22px] border border-slate-200/80 dark:border-[var(--erp-tone-332d38)] dark:border-[var(--erp-tone-332d38)] bg-card dark:bg-[var(--erp-tone-17131a)] shadow-[0_8px_30px_-20px_rgba(15,23,42,0.3)]">
          <div className="p-3 sm:p-4">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center">
              {/* SEARCH */}
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400 dark:text-slate-500" />

                <input
                  type="text"
                  placeholder="Cari kode barang, nama barang, atau nomor batch..."
                  value={search}
                  onChange={(e) =>
                    setSearch(e.target.value)
                  }
                  className="h-12 w-full rounded-xl border border-slate-200 dark:border-[var(--erp-tone-332d38)] bg-slate-50/80 dark:bg-[var(--erp-tone-1d1921)] pl-11 pr-11 text-sm font-medium text-slate-800 dark:text-slate-200 outline-none transition-all placeholder:text-slate-400 dark:placeholder:text-slate-500 hover:border-slate-300 focus:border-[var(--erp-tone-7a4e73)] focus:bg-white dark:focus:bg-[var(--erp-tone-17131a)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                />

                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 dark:text-slate-500 transition hover:bg-slate-100 dark:hover:bg-[var(--erp-tone-2f2934)] hover:text-slate-700 dark:hover:text-slate-100"
                    aria-label="Hapus pencarian"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* STATUS MULTI SELECT */}
              <div className="w-full xl:w-auto">
                <div className="flex h-12 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[var(--erp-tone-332d38)] bg-slate-50/80 dark:bg-[var(--erp-tone-1d1921)] p-1.5 shadow-inner">
                  {/* ALL */}
                  <button
                    type="button"
                    onClick={() =>
                      setStatusFilters([])
                    }
                    className={[
                      "inline-flex h-9 items-center justify-center rounded-lg px-3.5 text-xs font-black transition-all",
                      statusFilters.length === 0
                        ? "bg-[var(--erp-tone-281d30)] text-white shadow-md shadow-[var(--erp-arb-281d30)]/15"
                        : "text-slate-500 dark:text-slate-400 hover:bg-white hover:text-slate-700 dark:hover:text-slate-100",
                    ].join(" ")}
                  >
                    Semua
                  </button>

                  {STATUS_OPTIONS.map(
                    (statusOption) => {
                      const meta =
                        STATUS_META[
                          statusOption
                        ];

                      const Icon = meta.icon;

                      const active =
                        statusFilters.includes(
                          statusOption
                        );

                      return (
                        <button
                          key={statusOption}
                          type="button"
                          onClick={() =>
                            toggleStatus(
                              statusOption
                            )
                          }
                          aria-pressed={active}
                          title={
                            meta.description
                          }
                          className={[
                            "group inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-black transition-all",
                            active
                              ? meta.active
                              : "text-slate-500 dark:text-slate-400 hover:bg-white hover:text-slate-700 dark:hover:text-slate-100",
                          ].join(" ")}
                        >
                          <Icon
                            className={[
                              "h-3.5 w-3.5 transition-transform",
                              active
                                ? "scale-105"
                                : "text-slate-400 dark:text-slate-500 group-hover:text-slate-600",
                            ].join(" ")}
                          />

                          {meta.label}

                          {active && (
                            <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-white/80 px-1 text-[9px] font-black">
                              ✓
                            </span>
                          )}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* RESET */}
              {hasFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-[var(--erp-tone-332d38)] bg-card dark:bg-[var(--erp-tone-17131a)] px-4 text-sm font-bold text-slate-600 dark:text-slate-300 transition hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-[var(--erp-tone-231e27)]"
                >
                  <X className="h-4 w-4" />
                  Reset
                </button>
              )}
            </div>

            {/* ACTIVE FILTER SUMMARY */}
            <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 dark:border-[var(--erp-tone-2e2832)] pt-3 text-xs sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-400 dark:text-slate-500">
                <span className="font-medium">
                  Menampilkan
                </span>

                <span className="font-black text-slate-700 dark:text-slate-300">
                  {filtered.length}
                </span>

                <span>dari</span>

                <span className="font-black text-slate-700 dark:text-slate-300">
                  {data.length}
                </span>

                <span>batch</span>

                {hasFilter && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600">
                      •
                    </span>

                    <span className="font-semibold text-[var(--erp-legacy-7a4e73)]">
                      Filter aktif
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {statusFilters.length > 0 && (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-[var(--erp-tone-332d38)] bg-slate-50 dark:bg-[var(--erp-tone-1d1921)] px-2.5 py-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    <span>Status:</span>

                    <span className="font-black text-slate-700 dark:text-slate-300">
                      {statusFilterLabel}
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-2 text-slate-400 dark:text-slate-500">
                  <Package className="h-3.5 w-3.5" />

                  <span>
                    Qty hasil:{" "}
                    <strong className="text-slate-700 dark:text-slate-300">
                      {formatNumber(
                        summary.filteredQty
                      )}
                    </strong>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================
            DATA TABLE
        ====================================================== */}
        <section className="overflow-hidden rounded-[24px] border border-slate-200/80 dark:border-[var(--erp-tone-332d38)] dark:border-[var(--erp-tone-332d38)] bg-card dark:bg-[var(--erp-tone-17131a)] shadow-[0_10px_40px_-22px_rgba(15,23,42,0.35)]">
          <div className="flex flex-col gap-3 border-b border-slate-100 dark:border-[var(--erp-tone-2e2832)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-slate-100">
                Daftar Batch
              </h2>

              <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
                Detail masa berlaku dan status inventory
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs font-medium text-slate-400 dark:text-slate-500">
              <CalendarDays className="h-4 w-4" />
              Data batch
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1120px]">
              <thead>
                <tr className="border-b border-slate-100 dark:border-[var(--erp-tone-2e2832)] bg-slate-50/80 dark:bg-[var(--erp-tone-1d1921)]">
                  <th className="w-[180px] px-5 py-4 text-left text-[10px] font-black uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                    Barang
                  </th>

                  <th className="w-[180px] px-5 py-4 text-left text-[10px] font-black uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                    Batch
                  </th>

                  <th className="w-[110px] px-5 py-4 text-right text-[10px] font-black uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                    Qty
                  </th>

                  <th className="w-[170px] px-5 py-4 text-center text-[10px] font-black uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                    Tanggal Expired
                  </th>

                  <th className="w-[170px] px-5 py-4 text-center text-[10px] font-black uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                    Sisa Masa Berlaku
                  </th>

                  <th className="w-[150px] px-5 py-4 text-center text-[10px] font-black uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                    Status
                  </th>

                  <th className="w-[190px] px-5 py-4 text-center text-[10px] font-black uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                    Aksi
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-[var(--erp-arb-2e2832)]">
                {loading ? (
                  <>
                    {[1, 2, 3, 4, 5].map(
                      (row) => (
                        <tr key={row}>
                          <td
                            colSpan={7}
                            className="px-5 py-4"
                          >
                            <div className="flex animate-pulse items-center gap-4">
                              <div className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-[var(--erp-tone-2a252e)]" />

                              <div className="flex-1 space-y-2">
                                <div className="h-3 w-36 rounded-full bg-slate-100 dark:bg-[var(--erp-tone-2a252e)]" />
                                <div className="h-2.5 w-24 rounded-full bg-slate-50 dark:bg-[var(--erp-tone-1d1921)]" />
                              </div>

                              <div className="hidden h-3 w-28 rounded-full bg-slate-100 dark:bg-[var(--erp-tone-2a252e)] sm:block" />
                              <div className="hidden h-8 w-20 rounded-lg bg-slate-100 dark:bg-[var(--erp-tone-2a252e)] md:block" />
                            </div>
                          </td>
                        </tr>
                      )
                    )}
                  </>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-20 text-center"
                    >
                      <div className="mx-auto flex max-w-sm flex-col items-center">
                        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-[22px] bg-slate-100 dark:bg-[var(--erp-tone-2a252e)]">
                          <Package className="h-7 w-7 text-slate-300 dark:text-slate-600" />
                        </div>

                        <h3 className="text-base font-black text-slate-700 dark:text-slate-300">
                          Tidak ada data
                        </h3>

                        <p className="mt-1.5 text-sm leading-6 text-slate-400 dark:text-slate-500">
                          Tidak ditemukan batch yang
                          sesuai dengan filter saat ini.
                        </p>

                        {hasFilter && (
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[var(--erp-tone-281d30)] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[var(--erp-tone-362841)]"
                          >
                            <X className="h-3.5 w-3.5" />
                            Reset Filter
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filtered.map((item) => {
                    const expiryTone =
                      getExpiryTone(item.status);

                    return (
                      <tr
                        key={item.id}
                        className="group transition-colors hover:bg-slate-50/70"
                      >
                        {/* BARANG */}
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-[var(--erp-tone-2a252e)] text-slate-500 dark:text-slate-400 transition-colors group-hover:bg-[var(--erp-tone-7a4e73)]/10 group-hover:text-[var(--erp-legacy-7a4e73)]">
                              <Package className="h-4.5 w-4.5" />
                            </div>

                            <div className="min-w-0">
                              <p
                                className="truncate text-sm font-bold text-slate-800 dark:text-slate-200"
                                title={
                                  item.namaBarang
                                }
                              >
                                {item.namaBarang}
                              </p>

                              <p className="mt-0.5 font-mono text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                                {item.kodeBarang ||
                                  "-"}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* BATCH */}
                        <td className="px-5 py-4">
                          <div className="inline-flex max-w-[170px] items-center rounded-xl border border-slate-200 dark:border-[var(--erp-tone-332d38)] bg-slate-50 dark:bg-[var(--erp-tone-1d1921)] px-3 py-2">
                            <span
                              className="truncate font-mono text-xs font-bold text-slate-600 dark:text-slate-300"
                              title={
                                item.batchNumber ||
                                "-"
                              }
                            >
                              {item.batchNumber ||
                                "-"}
                            </span>
                          </div>
                        </td>

                        {/* QTY */}
                        <td className="px-5 py-4 text-right">
                          <div className="inline-flex flex-col items-end">
                            <span className="text-sm font-black tabular-nums text-slate-800 dark:text-slate-200">
                              {formatNumber(
                                item.qty
                              )}
                            </span>

                            <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
                              Quantity
                            </span>
                          </div>
                        </td>

                        {/* EXPIRED DATE */}
                        <td className="px-5 py-4 text-center">
                          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-100 dark:border-[var(--erp-tone-2e2832)] bg-slate-50/70 dark:bg-[var(--erp-tone-1d1921)] px-3 py-2">
                            <CalendarDays className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />

                            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                              {formatDate(
                                item.expiredDate
                              )}
                            </span>
                          </div>
                        </td>

                        {/* SISA */}
                        <td className="px-5 py-4 text-center">
                          <div
                            className={`inline-flex min-w-[125px] items-center justify-center gap-2 rounded-xl border px-3 py-2 ${expiryTone.bg} ${expiryTone.border}`}
                          >
                            <Clock3
                              className={`h-3.5 w-3.5 ${expiryTone.text}`}
                            />

                            <div className="text-left">
                              <p
                                className={`text-xs font-black ${expiryTone.text}`}
                              >
                                {getExpiryText(
                                  item
                                )}
                              </p>

                              <p className="text-[9px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
                                masa berlaku
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* STATUS */}
                        <td className="px-5 py-4 text-center">
                          {renderStatus(
                            item.status
                          )}
                        </td>

                        {/* AKSI */}
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                openEdit(item)
                              }
                              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-100 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/35 px-3 text-xs font-bold text-blue-700 dark:text-blue-300 transition-all hover:border-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/40 hover:shadow-sm"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleDelete(item)
                              }
                              disabled={
                                deleteLoading ===
                                item.id
                              }
                              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-red-100 dark:border-red-900/60 bg-red-50 dark:bg-red-950/35 px-3 text-xs font-bold text-red-700 dark:text-red-300 transition-all hover:border-red-200 hover:bg-red-100 hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {deleteLoading ===
                              item.id ? (
                                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}

                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {!loading && filtered.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-slate-100 dark:border-[var(--erp-tone-2e2832)] bg-slate-50/50 dark:bg-[var(--erp-tone-1a161e)] px-5 py-3 text-xs text-slate-400 dark:text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <span>
                Menampilkan{" "}
                <strong className="text-slate-600 dark:text-slate-300">
                  {filtered.length}
                </strong>{" "}
                batch
              </span>

              <span>
                Total qty{" "}
                <strong className="text-slate-600 dark:text-slate-300">
                  {formatNumber(
                    summary.filteredQty
                  )}
                </strong>
              </span>
            </div>
          )}
        </section>
      </main>

      {/* =====================================================
          CATATAN TRANSAKSI BARANG QTY NOL
      ====================================================== */}
      {historyOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) setHistoryOpen(false); }}>
          <section className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-[26px] border border-slate-200 dark:border-[var(--erp-tone-3d3444)] bg-card dark:bg-[var(--erp-tone-16121a)] shadow-2xl">
            <header className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-[var(--erp-tone-342d3a)] bg-slate-50 dark:bg-[var(--erp-tone-1e1822)] px-5 py-5 sm:px-7">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300"><History className="h-5 w-5" /></div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.14em] text-amber-700 dark:text-amber-300">Inventory History</p>
                  <h2 className="mt-1 text-lg font-black text-slate-900 dark:text-white sm:text-xl">Catatan Transaksi Barang</h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Batch yang stoknya sudah nol disimpan di sini. Tambahkan stok untuk mengembalikannya ke daftar expired.</p>
                </div>
              </div>
              <button type="button" onClick={() => setHistoryOpen(false)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-[var(--erp-tone-312937)]" aria-label="Tutup catatan"><X className="h-5 w-5" /></button>
            </header>

            <div className="overflow-auto p-4 sm:p-6">
              {historyData.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 dark:border-[var(--erp-tone-3d3444)] bg-slate-50 dark:bg-[var(--erp-tone-1c1720)] px-5 py-14 text-center">
                  <Package className="h-9 w-9 text-slate-300 dark:text-slate-600" />
                  <h3 className="mt-3 text-sm font-black text-slate-800 dark:text-slate-100">Belum ada catatan barang kosong</h3>
                  <p className="mt-1 max-w-md text-xs leading-5 text-slate-500 dark:text-slate-400">Batch akan otomatis masuk ke catatan ini ketika quantity pada batch menjadi nol.</p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-[var(--erp-tone-3d3444)]">
                  <table className="w-full min-w-[760px] text-left">
                    <thead className="bg-slate-100 dark:bg-[var(--erp-tone-261f2c)]">
                      <tr className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-300">
                        <th className="px-4 py-3">Barang</th><th className="px-4 py-3">Batch</th><th className="px-4 py-3 text-right">Qty</th><th className="px-4 py-3">Tanggal Expired</th><th className="px-4 py-3 text-center">Status</th><th className="px-4 py-3 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[var(--erp-arb-342d3a)]">
                      {historyData.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-[var(--erp-tone-211a26)]">
                          <td className="px-4 py-4"><p className="text-sm font-bold text-slate-800 dark:text-slate-100">{item.namaBarang}</p><p className="mt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400">{item.kodeBarang || "-"}</p></td>
                          <td className="px-4 py-4 font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">{item.batchNumber || "-"}</td>
                          <td className="px-4 py-4 text-right text-sm font-black tabular-nums text-amber-700 dark:text-amber-300">{formatNumber(item.qty)}</td>
                          <td className="px-4 py-4 text-xs font-semibold text-slate-600 dark:text-slate-300">{formatDate(item.expiredDate)}</td>
                          <td className="px-4 py-4 text-center"><span className="inline-flex rounded-full border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 text-[10px] font-black text-amber-700 dark:text-amber-300">STOK KOSONG</span></td>
                          <td className="px-4 py-4 text-center"><button type="button" onClick={() => openRestore(item)} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--erp-tone-281d30)] px-3 text-xs font-bold text-white transition hover:bg-[var(--erp-tone-3f304b)]"><Plus className="h-3.5 w-3.5" /> Tambah Barang</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <footer className="flex items-center justify-between gap-3 border-t border-slate-100 dark:border-[var(--erp-tone-342d3a)] bg-slate-50 dark:bg-[var(--erp-tone-1e1822)] px-5 py-4">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total batch tersimpan: <strong className="text-slate-800 dark:text-slate-100">{historyData.length}</strong></p>
              <button type="button" onClick={() => setHistoryOpen(false)} className="h-10 rounded-xl border border-slate-200 dark:border-[var(--erp-tone-3d3444)] bg-card dark:bg-[var(--erp-tone-231d28)] px-4 text-xs font-bold text-slate-700 dark:text-slate-200">Tutup</button>
            </footer>
          </section>
        </div>
      )}

      {restoreItem && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget && !restoreLoading) setRestoreItem(null); }}>
          <section className="w-full max-w-md overflow-hidden rounded-[24px] border border-slate-200 dark:border-[var(--erp-tone-3d3444)] bg-card dark:bg-[var(--erp-tone-16121a)] shadow-2xl">
            <header className="flex items-start justify-between border-b border-slate-100 dark:border-[var(--erp-tone-342d3a)] bg-slate-50 dark:bg-[var(--erp-tone-1e1822)] p-5">
              <div><p className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Tambah Stok Batch</p><h3 className="mt-1 text-lg font-black text-slate-900 dark:text-white">Kembalikan ke Monitoring</h3></div>
              <button type="button" disabled={restoreLoading} onClick={() => setRestoreItem(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-[var(--erp-tone-312937)]"><X className="h-5 w-5" /></button>
            </header>
            <div className="space-y-4 p-5">
              <div className="rounded-xl border border-slate-200 dark:border-[var(--erp-tone-3d3444)] bg-slate-50 dark:bg-[var(--erp-tone-211a26)] p-4">
                <p className="text-sm font-black text-slate-800 dark:text-slate-100">{restoreItem.namaBarang}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Kode: {restoreItem.kodeBarang || "-"} · Batch: {restoreItem.batchNumber || "-"}</p>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Tanggal expired: <strong className="text-slate-700 dark:text-slate-200">{formatDate(restoreItem.expiredDate)}</strong></p>
              </div>
              <div><label className="mb-2 block text-xs font-black uppercase tracking-wide text-slate-600 dark:text-slate-300">Jumlah barang yang ditambahkan</label><input autoFocus type="number" min="0.0001" step="any" value={restoreQty} onChange={(e) => setRestoreQty(e.target.value)} disabled={restoreLoading} className="h-12 w-full rounded-xl border border-slate-200 dark:border-[var(--erp-tone-453b4c)] bg-card dark:bg-[var(--erp-tone-211a26)] px-4 text-base font-black text-slate-900 dark:text-white outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/15" placeholder="Masukkan qty" /></div>
              <p className="text-[11px] leading-5 text-slate-500 dark:text-slate-400">Qty akan ditambahkan ke batch yang sama. Data batch dan tanggal expired tetap dipertahankan. Setelah berhasil, batch otomatis muncul kembali pada daftar monitoring.</p>
            </div>
            <footer className="flex justify-end gap-2 border-t border-slate-100 dark:border-[var(--erp-tone-342d3a)] bg-slate-50 dark:bg-[var(--erp-tone-1e1822)] p-4">
              <button type="button" disabled={restoreLoading} onClick={() => setRestoreItem(null)} className="h-10 rounded-xl border border-slate-200 dark:border-[var(--erp-tone-3d3444)] bg-card dark:bg-[var(--erp-tone-231d28)] px-4 text-xs font-bold text-slate-700 dark:text-slate-200">Batal</button>
              <button type="button" disabled={restoreLoading || !Number.isFinite(Number(restoreQty)) || Number(restoreQty) <= 0} onClick={handleRestore} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--erp-tone-281d30)] px-5 text-xs font-bold text-white hover:bg-[var(--erp-tone-3f304b)] disabled:cursor-not-allowed disabled:opacity-50">{restoreLoading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}{restoreLoading ? "Menyimpan..." : "Tambah Stok"}</button>
            </footer>
          </section>
        </div>
      )}

      {/* =====================================================
          EDIT MODAL
      ====================================================== */}
      {editOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-md"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !editLoading
            ) {
              setEditOpen(false);
            }
          }}
        >
          <div className="w-full max-w-xl overflow-hidden rounded-[28px] border border-white/60 dark:border-[var(--erp-tone-3b3440)] bg-card dark:bg-[var(--erp-tone-17131a)] shadow-[0_30px_100px_-25px_rgba(15,23,42,0.5)]">
            {/* MODAL HEADER */}
            <div className="relative overflow-hidden border-b border-slate-100 dark:border-[var(--erp-tone-2e2832)] px-6 py-6 sm:px-7">
              <div className="absolute -right-12 -top-12 h-36 w-36 rounded-full bg-emerald-50 dark:bg-emerald-950/40 blur-2xl" />

              <div className="relative flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--erp-tone-281d30)] text-white shadow-lg shadow-[var(--erp-arb-281d30)]/15">
                    <Pencil className="h-5 w-5" />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center gap-2">
                      <span className="text-[10px] font-black uppercase tracking-[0.12em] text-emerald-600 dark:text-emerald-400">
                        Batch Management
                      </span>
                    </div>

                    <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-slate-100">
                      Edit Batch Barang
                    </h2>

                    <p className="mt-1 text-xs leading-5 text-slate-400 dark:text-slate-500">
                      Perbarui informasi batch,
                      quantity, dan tanggal expired.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setEditOpen(false)
                  }
                  disabled={editLoading}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 dark:text-slate-500 transition hover:bg-slate-100 dark:hover:bg-[var(--erp-tone-2f2934)] hover:text-slate-700 dark:hover:text-slate-100 disabled:opacity-50"
                  aria-label="Tutup"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* MODAL BODY */}
            <div className="space-y-5 px-6 py-6 sm:px-7">
              {/* BATCH */}
              <div>
                <label className="mb-2 flex items-center justify-between text-xs font-black uppercase tracking-[0.08em] text-slate-600 dark:text-slate-300">
                  <span>Nomor Batch</span>

                  <span className="font-medium normal-case tracking-normal text-slate-400 dark:text-slate-500">
                    Identitas batch
                  </span>
                </label>

                <input
                  type="text"
                  value={
                    editData.batchNumber
                  }
                  onChange={(e) =>
                    setEditData((prev) => ({
                      ...prev,
                      batchNumber:
                        e.target.value,
                    }))
                  }
                  disabled={editLoading}
                  placeholder="Contoh: BATCH-2026-001"
                  className="h-12 w-full rounded-xl border border-slate-200 dark:border-[var(--erp-tone-332d38)] bg-slate-50/70 dark:bg-[var(--erp-tone-1d1921)] px-4 text-sm font-semibold text-slate-800 dark:text-slate-200 outline-none transition-all placeholder:font-normal placeholder:text-slate-400 dark:placeholder:text-slate-500 hover:border-slate-300 focus:border-[var(--erp-tone-7a4e73)] focus:bg-white dark:focus:bg-[var(--erp-tone-17131a)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10 disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {/* QTY */}
                <div>
                  <label className="mb-2 block text-xs font-black uppercase tracking-[0.08em] text-slate-600 dark:text-slate-300">
                    Quantity
                  </label>

                  <div className="relative">
                    <Package className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />

                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={editData.qty}
                      onChange={(e) =>
                        setEditData(
                          (prev) => ({
                            ...prev,
                            qty: e.target.value,
                          })
                        )
                      }
                      disabled={editLoading}
                      placeholder="0"
                      className="h-12 w-full rounded-xl border border-slate-200 dark:border-[var(--erp-tone-332d38)] bg-slate-50/70 dark:bg-[var(--erp-tone-1d1921)] pl-11 pr-4 text-sm font-bold tabular-nums text-slate-800 dark:text-slate-200 outline-none transition-all placeholder:font-normal placeholder:text-slate-400 dark:placeholder:text-slate-500 hover:border-slate-300 focus:border-[var(--erp-tone-7a4e73)] focus:bg-white dark:focus:bg-[var(--erp-tone-17131a)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10 disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </div>
                </div>

                {/* DATE */}
                <div>
                  <label className="mb-2 block text-xs font-black uppercase tracking-[0.08em] text-slate-600 dark:text-slate-300">
                    Tanggal Expired
                  </label>

                  <div className="relative">
                    <CalendarDays className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />

                    <input
                      type="date"
                      value={
                        editData.expiredDate
                      }
                      onChange={(e) =>
                        setEditData(
                          (prev) => ({
                            ...prev,
                            expiredDate:
                              e.target.value,
                          })
                        )
                      }
                      disabled={editLoading}
                      className="h-12 w-full rounded-xl border border-slate-200 dark:border-[var(--erp-tone-332d38)] bg-slate-50/70 dark:bg-[var(--erp-tone-1d1921)] pl-11 pr-4 text-sm font-semibold text-slate-800 dark:text-slate-200 outline-none transition-all hover:border-slate-300 focus:border-[var(--erp-tone-7a4e73)] focus:bg-white dark:focus:bg-[var(--erp-tone-17131a)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10 disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </div>
                </div>
              </div>

              {/* PREVIEW */}
              <div className="rounded-2xl border border-slate-100 dark:border-[var(--erp-tone-2e2832)] bg-slate-50/80 dark:bg-[var(--erp-tone-1d1921)] p-4">
                <div className="mb-3 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[var(--erp-legacy-7a4e73)]" />

                  <span className="text-xs font-black text-slate-700 dark:text-slate-300">
                    Preview Data
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                      Batch
                    </p>

                    <p className="mt-1 truncate font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                      {editData.batchNumber ||
                        "-"}
                    </p>
                  </div>

                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                      Qty
                    </p>

                    <p className="mt-1 text-xs font-black tabular-nums text-slate-700 dark:text-slate-300">
                      {formatNumber(
                        Number(
                          editData.qty || 0
                        )
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                      Expired
                    </p>

                    <p className="mt-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                      {editData.expiredDate
                        ? formatLongDate(
                            editData.expiredDate
                          )
                        : "-"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* MODAL FOOTER */}
            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 dark:border-[var(--erp-tone-2e2832)] bg-slate-50/70 dark:bg-[var(--erp-tone-1d1921)] px-6 py-4 sm:flex-row sm:justify-end sm:px-7">
              <button
                type="button"
                onClick={() =>
                  setEditOpen(false)
                }
                disabled={editLoading}
                className="h-11 rounded-xl border border-slate-200 dark:border-[var(--erp-tone-332d38)] bg-card dark:bg-[var(--erp-tone-17131a)] px-5 text-sm font-bold text-slate-600 dark:text-slate-300 transition hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-[var(--erp-tone-231e27)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                Batal
              </button>

              <button
                type="button"
                onClick={handleUpdate}
                disabled={editLoading}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-281d30)] px-6 text-sm font-bold text-white shadow-lg shadow-[var(--erp-arb-281d30)]/15 transition hover:bg-[var(--erp-tone-362841)] hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60"
              >
                {editLoading && (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                )}

                {editLoading
                  ? "Menyimpan..."
                  : "Simpan Perubahan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
