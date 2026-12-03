"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  CheckCircle2, Clock3, Package, Plus, RefreshCw, Search, Send, Truck, X,
  ArrowRight, MapPin, FileText, Layers3, Sparkles, Trash2, Eye, Receipt,
  CalendarDays, Building2, CircleDollarSign, Info, AlertTriangle, FileDown, Printer,
} from "lucide-react";

// =====================================================
// TYPES
// =====================================================

type Outlet = {
  id: number;
  code: string;
  name: string;
  active?: boolean;
};

type Barang = {
  id: number;
  code: string;
  name: string;
  unit: string;
  barcode?: string | null;
  purchasePrice?: number | null;
  sellingPrice?: number | null;
};

type OutletStock = {
  id: number;
  outletId: number;
  barangId: number;
  stock: number;
  minimumStock: number;
  averageCost: number;
  outlet: Outlet;
  barang: Barang;
};

type TransferItem = {
  id: number;
  transferId: number;
  barangId: number;
  qty: number;
  receivedQty: number;
  remainingQty?: number;
  remaining?: number;
  unitPrice?: number | null;
  price?: number | null;
  totalPrice?: number | null;
  barang: {
    id: number;
    code: string;
    name: string;
    unit: string;
    source?: string;
    purchasePrice?: number;
  };
};

type Transfer = {
  id: number;
  number: string;
  sourceOutletId: number;
  outletId: number;
  sourceOutlet: Outlet | null;
  destinationOutlet?: Outlet | null;
  outlet?: Outlet | null;
  transferDate: string;
  status: "SENT" | "PARTIAL" | "RECEIVED" | string;
  remarks?: string | null;
  createdAt?: string;
  updatedAt?: string;
  totalQty: number;
  totalReceived: number;
  remainingQty: number;
  totalValue?: number | null;
  totalPrice?: number | null;
  items: TransferItem[];
};

type CurrentUser = {
  id: number;
  fullname?: string | null;
  role: string;
  outletId?: number | null;
};

type SelectedItem = {
  barangId: number;
  qty: number;
  unitPrice: number;
  priceSource: "OUTLET" | "MASTER" | "MANUAL";
};

// =====================================================
// HELPERS
// =====================================================

function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
}

function getLocalDateInputValue() {
  const now = new Date();

  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function getMonthRange(monthValue: string) {
  const [yearText, monthText] = monthValue.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  if (!year || !month || month < 1 || month > 12) return getCurrentMonthRange();

  return {
    from: `${year}-${String(month).padStart(2, "0")}-01`,
    to: `${year}-${String(new Date(year, month, 0).getDate()).padStart(2, "0")}`,
  };
}

function getCurrentMonthValue() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function getMonthOptions() {
  const now = new Date();
  return Array.from({ length: 36 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - index, 1);
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const label = new Intl.DateTimeFormat("id-ID", {
      month: "long",
      year: "numeric",
    }).format(date);
    return { value, label };
  });
}

function getCurrentMonthRange() {
  return getMonthRange(getCurrentMonthValue());
}

/**
 * Ambil bagian tanggal lokal dari nilai ISO/date API.
 * Perbandingan YYYY-MM-DD secara leksikografis aman untuk format ini.
 */
function getTransferDateKey(value: string) {
  if (!value) return "";
  const match = String(value).match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : "";
}

function formatDate(value: string) {
  if (!value) return "-";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getItemPrice(item: TransferItem) {
  const value = item.unitPrice ?? item.price;
  return value == null ? null : Number(value);
}

function getItemTotal(item: TransferItem) {
  const price = getItemPrice(item);

  if (price === null || !Number.isFinite(price)) {
    return null;
  }

  return price * Number(item.qty || 0);
}

function getTransferValue(transfer: Transfer) {
  const values = transfer.items.map(getItemTotal);

  if (values.some((value) => value === null)) {
    return null;
  }

  return values.reduce((sum, value) => sum + (value || 0), 0);
}

/**
 * Menghitung sisa qty berdasarkan rincian setiap item.
 * Tidak hanya mengandalkan transfer.remainingQty dari API.
 */
function getTransferRemainingQty(transfer: Transfer) {
  return transfer.items.reduce((sum, item) => {
    const remaining = Math.max(
      0,
      Number(item.qty || 0) - Number(item.receivedQty || 0)
    );

    return sum + remaining;
  }, 0);
}

function getStatusLabel(status: string) {
  if (status === "SENT") return "DIKIRIM";
  if (status === "PARTIAL") return "SEBAGIAN";
  if (status === "RECEIVED") return "DITERIMA";
  return status;
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// =====================================================
// UI COMPONENTS
// =====================================================

function StatusBadge({ status }: { status: string }) {
  const config = {
    SENT: {
      icon: Clock3,
      style: "border-blue-200 bg-blue-50 text-blue-700",
    },
    PARTIAL: {
      icon: Truck,
      style: "border-amber-200 bg-amber-50 text-amber-700",
    },
    RECEIVED: {
      icon: CheckCircle2,
      style: "border-emerald-200 bg-emerald-50 text-emerald-700",
    },
  }[status] || {
    icon: Info,
    style: "border-slate-200 bg-slate-50 text-slate-600",
  };

  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-extrabold tracking-wide ${config.style}`}
    >
      <Icon size={13} />
      {getStatusLabel(status)}
    </span>
  );
}

function SummaryCard({
  label,
  value,
  icon,
  color,
  description,
}: {
  label: string;
  value: number;
  icon: ReactNode;
  color: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            {label}
          </div>
          <div className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
            {formatNumber(value)}
          </div>
          <div className="mt-1 text-[10px] text-slate-400">
            {description}
          </div>
        </div>

        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${color}`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}

function ModalHeader({
  icon,
  title,
  subtitle,
  onClose,
  color = "emerald",
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  onClose: () => void;
  color?: "emerald" | "navy";
}) {
  return (
    <div
      className={`relative shrink-0 overflow-hidden px-6 py-5 text-white ${
        color === "navy"
          ? "bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950"
          : "bg-gradient-to-r from-emerald-700 to-emerald-950"
      }`}
    >
      <div className="absolute -right-16 -top-24 h-64 w-64 rounded-full bg-white/10 blur-3xl" />

      <div className="relative flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
            {icon}
          </div>

          <div className="min-w-0">
            <h2 className="text-lg font-extrabold">{title}</h2>
            <p className="mt-0.5 text-xs text-white/70">{subtitle}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-xl p-2 text-white/70 transition hover:bg-white/10 hover:text-white"
        >
          <X size={20} />
        </button>
      </div>
    </div>
  );
}

// =====================================================
// PAGE
// =====================================================

export default function OutletTransferPage() {
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [stocks, setStocks] = useState<OutletStock[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);

  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [saving, setSaving] = useState(false);
  const [receivingId, setReceivingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [outletFilter, setOutletFilter] = useState<number | "ALL">("ALL");

  // Filter tanggal default otomatis mengikuti bulan berjalan; dropdown dapat memilih bulan lain.
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthValue);
  const [dateRange, setDateRange] = useState(getCurrentMonthRange);

  const [showCreate, setShowCreate] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [detailTransfer, setDetailTransfer] = useState<Transfer | null>(null);

  const [showReceive, setShowReceive] = useState(false);
  const [receiveTransfer, setReceiveTransfer] = useState<Transfer | null>(null);

  const [destinationOutletId, setDestinationOutletId] = useState<number | "">("");
  const [transferDate, setTransferDate] = useState(getLocalDateInputValue);
  const [remarks, setRemarks] = useState("");
  const [itemSearch, setItemSearch] = useState("");
  const [selectedItems, setSelectedItems] = useState<SelectedItem[]>([]);

  const [receiveItems, setReceiveItems] = useState<
    { itemId: number; receivedQty: number }[]
  >([]);

  // ===================================================
  // DESTINATION AUTHORIZATION
  // ===================================================

  /**
   * Penerimaan hanya boleh dilakukan oleh outlet tujuan.
   *
   * Transfer.outletId adalah ID outlet tujuan.
   * Transfer.sourceOutletId adalah ID outlet asal.
   *
   * Tidak memberikan akses otomatis kepada ADMIN/MANAGER.
   * Akun harus memiliki outletId yang sama dengan outlet tujuan.
   */
  function isDestinationOutlet(transfer: Transfer | null | undefined) {
    if (!transfer || currentUser?.outletId == null) {
      return false;
    }

    return Number(currentUser.outletId) === Number(transfer.outletId);
  }

  function canReceiveTransfer(transfer: Transfer | null | undefined) {
    if (!transfer) return false;

    return (
      isDestinationOutlet(transfer) &&
      transfer.status !== "RECEIVED" &&
      getTransferRemainingQty(transfer) > 0
    );
  }

  // ===================================================
  // LOAD DATA
  // ===================================================

  async function loadData() {
    try {
      setLoading(true);

      const [transferRes, stockRes, outletRes] = await Promise.all([
        fetch("/api/outlet/transfer", { cache: "no-store" }),
        fetch("/api/outlet/stock", { cache: "no-store" }),
        fetch("/api/outlet", { cache: "no-store" }),
      ]);

      const [transferJson, stockJson, outletJson] = await Promise.all([
        transferRes.json(),
        stockRes.json(),
        outletRes.json(),
      ]);

      if (!transferRes.ok || !transferJson.success) {
        throw new Error(
          transferJson.message || "Gagal mengambil data transfer"
        );
      }

      if (!stockRes.ok || !stockJson.success) {
        throw new Error(stockJson.message || "Gagal mengambil stok outlet");
      }

      if (!outletRes.ok || !outletJson.success) {
        throw new Error(outletJson.message || "Gagal mengambil data outlet");
      }

      const nextTransfers: Transfer[] = Array.isArray(transferJson.data)
        ? transferJson.data
        : [];

      setTransfers(nextTransfers);
      setStocks(Array.isArray(stockJson.data) ? stockJson.data : []);

      setOutlets(
        Array.isArray(outletJson.data)
          ? outletJson.data.filter((x: Outlet) => x.active !== false)
          : []
      );

      setCurrentUser(
        stockJson.user
          ? {
              id: Number(stockJson.user.id),
              fullname: stockJson.user.fullname,
              role: stockJson.user.role,
              outletId: stockJson.user.outletId,
            }
          : null
      );

      // Sinkronkan modal dengan data terbaru setelah penerimaan.
      setDetailTransfer((prev) =>
        prev ? nextTransfers.find((x) => x.id === prev.id) || null : null
      );

    } catch (error) {
      console.error(error);
      alert(error instanceof Error ? error.message : "Gagal mengambil data");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  // ===================================================
  // DERIVED DATA
  // ===================================================

  const sourceOutlet = useMemo(
    () => outlets.find((x) => x.id === currentUser?.outletId) || null,
    [outlets, currentUser]
  );

  const destinationOptions = useMemo(
    () => outlets.filter((x) => x.id !== currentUser?.outletId),
    [outlets, currentUser]
  );

  const sourceStocks = useMemo(
    () => stocks.filter((x) => x.outletId === currentUser?.outletId),
    [stocks, currentUser]
  );

  const filteredStocks = useMemo(() => {
    const keyword = itemSearch.trim().toLowerCase();

    return sourceStocks
      .filter((stock) => {
        if (!keyword) return true;

        return (
          stock.barang.code.toLowerCase().includes(keyword) ||
          stock.barang.name.toLowerCase().includes(keyword) ||
          String(stock.barang.barcode || "").toLowerCase().includes(keyword)
        );
      })
      .sort((a, b) => a.barang.name.localeCompare(b.barang.name));
  }, [sourceStocks, itemSearch]);

  const filteredTransfers = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return transfers.filter((transfer) => {
      const destination =
        transfer.destinationOutlet || transfer.outlet;

      const matchesSearch =
        !keyword ||
        transfer.number.toLowerCase().includes(keyword) ||
        (transfer.sourceOutlet?.name || "").toLowerCase().includes(keyword) ||
        (destination?.name || "").toLowerCase().includes(keyword);

      const matchesStatus =
        statusFilter === "ALL" || transfer.status === statusFilter;

      const transferDateKey = getTransferDateKey(transfer.transferDate);
      const matchesDate =
        (!dateRange.from || (transferDateKey && transferDateKey >= dateRange.from)) &&
        (!dateRange.to || (transferDateKey && transferDateKey <= dateRange.to));

      const matchesOutlet =
        currentUser?.role !== "ADMIN" ||
        outletFilter === "ALL" ||
        transfer.sourceOutletId === Number(outletFilter);

      return matchesSearch && matchesStatus && matchesOutlet && matchesDate;
    });
  }, [transfers, search, statusFilter, outletFilter, currentUser, dateRange]);

  const summary = useMemo(
    () => ({
      total: filteredTransfers.length,
      sent: filteredTransfers.filter((x) => x.status === "SENT").length,
      partial: filteredTransfers.filter((x) => x.status === "PARTIAL").length,
      received: filteredTransfers.filter((x) => x.status === "RECEIVED").length,
      pending: filteredTransfers.filter(
        (x) => x.status === "SENT" || x.status === "PARTIAL"
      ).length,
    }),
    [filteredTransfers]
  );


  // ===================================================
  // THERMAL RECEIPT 80 MM
  // ===================================================

  async function downloadThermalReceipts(targetTransfers: Transfer[], mode: "single" | "bulk") {
    if (exportingPdf || targetTransfers.length === 0) return;

    try {
      setExportingPdf(true);
      const [{ jsPDF }, autoTableModule] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);
      const autoTable = autoTableModule.default;
      const generatedAt = new Date().toLocaleString("id-ID", {
        day: "2-digit", month: "long", year: "numeric",
        hour: "2-digit", minute: "2-digit",
      });
      const safeName = (value: string) => value
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");

      let doc: any = null;

      targetTransfers.forEach((transfer, index) => {
        const destination = transfer.destinationOutlet || transfer.outlet;
        const remarksText = String(transfer.remarks || "-");
        const estimatedRemarkLines = Math.max(1, Math.ceil(remarksText.length / 42));
        const estimatedItemHeight = transfer.items.reduce((sum, item) => {
          const nameLines = Math.max(1, Math.ceil(String(item.barang?.name || "").length / 36));
          return sum + nameLines * 3.5 + 5.5;
        }, 0);
        const pageHeight = Math.max(225, Math.ceil(205 + estimatedItemHeight + estimatedRemarkLines * 4));

        if (!doc) {
          doc = new jsPDF({ orientation: "portrait", unit: "mm", format: [80, pageHeight], compress: true });
        } else {
          doc.addPage([80, pageHeight], "portrait");
        }

        const pdf = doc!;
        const width = 80;
        const center = width / 2;
        const left = 5;
        const right = 75;
        const money = (value: number | null) => value === null ? "-" : formatCurrency(value);
        const statusColor: [number, number, number] = transfer.status === "RECEIVED"
          ? [22, 101, 52] : transfer.status === "PARTIAL" ? [180, 83, 9] : [29, 78, 216];

        pdf.setFillColor(24, 53, 45);
        pdf.rect(0, 0, width, 29, "F");
        pdf.setTextColor(255, 255, 255);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(13);
        pdf.text("MGB INVENTORY", center, 10, { align: "center" });
        pdf.setFontSize(7);
        pdf.setFont("helvetica", "normal");
        pdf.text("STRUK TRANSFER OUTLET", center, 16, { align: "center" });
        pdf.setTextColor(208, 229, 219);
        pdf.setFontSize(6);
        pdf.text("DOKUMEN PERPINDAHAN BARANG ANTAR OUTLET", center, 22, { align: "center" });

        pdf.setTextColor(24, 53, 45);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(8);
        pdf.text(String(transfer.number || "-"), center, 36, { align: "center" });
        pdf.setDrawColor(24, 53, 45);
        pdf.setLineWidth(0.35);
        pdf.line(left, 40, right, 40);

        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(6.5);
        pdf.setTextColor(75, 85, 80);
        pdf.text("TANGGAL", left, 46);
        pdf.text(formatDate(transfer.transferDate), right, 46, { align: "right" });
        pdf.text("DICETAK", left, 51);
        pdf.text(generatedAt, right, 51, { align: "right" });

        pdf.setFont("helvetica", "bold");
        pdf.setTextColor(24, 53, 45);
        pdf.text("ASAL", left, 60);
        pdf.text("TUJUAN", left, 73);
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(51, 65, 60);
        const sourceName = transfer.sourceOutlet?.name || "-";
        const destinationName = destination?.name || "-";
        pdf.text(pdf.splitTextToSize(sourceName, 65), left, 64);
        pdf.text(pdf.splitTextToSize(destinationName, 65), left, 77);

        pdf.setDrawColor(205, 216, 210);
        pdf.setLineDashPattern([1, 1], 0);
        pdf.line(left, 83, right, 83);
        pdf.setLineDashPattern([], 0);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(7);
        pdf.setTextColor(24, 53, 45);
        pdf.text("RINCIAN BARANG", left, 89);

        const rows = transfer.items.length ? transfer.items.map((item, itemIndex) => {
          const price = getItemPrice(item);
          const total = getItemTotal(item);
          return [
            `${itemIndex + 1}. ${item.barang.name}\n${item.barang.code} · ${item.barang.unit}`,
            formatNumber(item.qty),
            money(price),
            money(total),
          ];
        }) : [["Tidak ada rincian barang", "0", "-", "-"]];

        autoTable(pdf, {
          startY: 93,
          margin: { left, right: 5, top: 4, bottom: 4 },
          head: [["BARANG", "QTY", "HARGA", "TOTAL"]],
          body: rows,
          theme: "plain",
          styles: {
            font: "helvetica", fontSize: 5.6, cellPadding: 1.35,
            textColor: [51, 65, 60], overflow: "linebreak", valign: "middle",
            lineColor: [220, 228, 223], lineWidth: 0.12,
          },
          headStyles: {
            fillColor: [24, 53, 45], textColor: [255, 255, 255],
            fontStyle: "bold", fontSize: 5.3, cellPadding: 1.8,
          },
          columnStyles: {
            0: { cellWidth: 31 },
            1: { cellWidth: 8, halign: "right" },
            2: { cellWidth: 13, halign: "right" },
            3: { cellWidth: 13, halign: "right", fontStyle: "bold" },
          },
          didDrawPage: () => {},
        });

        const finalY = (pdf as any).lastAutoTable?.finalY || 100;
        let y = finalY + 5;
        pdf.setDrawColor(24, 53, 45);
        pdf.setLineWidth(0.3);
        pdf.line(left, y, right, y);
        y += 6;
        const totalValue = getTransferValue(transfer);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(7);
        pdf.setTextColor(24, 53, 45);
        pdf.text("TOTAL NILAI", left, y);
        pdf.setFontSize(8);
        pdf.text(money(totalValue), right, y, { align: "right" });
        y += 7;

        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(6.2);
        pdf.setTextColor(75, 85, 80);
        pdf.text(`Qty transfer : ${formatNumber(transfer.totalQty)}`, left, y); y += 4.5;
        pdf.text(`Qty diterima : ${formatNumber(transfer.totalReceived)}`, left, y); y += 4.5;
        pdf.text(`Sisa barang  : ${formatNumber(getTransferRemainingQty(transfer))}`, left, y); y += 6;

        pdf.setFillColor(245, 248, 246);
        pdf.roundedRect(left, y - 3.5, 70, 10, 1.5, 1.5, "F");
        pdf.setTextColor(...statusColor);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(7);
        pdf.text(`STATUS: ${getStatusLabel(transfer.status)}`, center, y + 2.5, { align: "center" });
        y += 13;

        pdf.setTextColor(75, 85, 80);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(6);
        pdf.text("KETERANGAN", left, y); y += 4;
        pdf.setFont("helvetica", "normal");
        const remarkLines = pdf.splitTextToSize(remarksText, 69);
        pdf.text(remarkLines, left, y);
        y += remarkLines.length * 3.2 + 7;

        pdf.setDrawColor(175, 190, 181);
        pdf.setLineWidth(0.2);
        pdf.line(left, y + 10, 35, y + 10);
        pdf.line(45, y + 10, right, y + 10);
        pdf.setFontSize(5.8);
        pdf.setTextColor(90, 105, 96);
        pdf.text("PENGIRIM", 20, y + 14, { align: "center" });
        pdf.text("PENERIMA", 60, y + 14, { align: "center" });
        pdf.setFontSize(5.2);
        pdf.text("Tanda tangan / nama jelas", 20, y + 18, { align: "center" });
        pdf.text("Tanda tangan / nama jelas", 60, y + 18, { align: "center" });
        y += 24;

        pdf.setDrawColor(205, 216, 210);
        pdf.setLineDashPattern([1, 1], 0);
        pdf.line(left, y, right, y);
        pdf.setLineDashPattern([], 0);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(5.5);
        pdf.setTextColor(125, 137, 130);
        pdf.text("MGB INVENTORY · Dokumen internal", center, y + 5, { align: "center" });
        pdf.text(`${index + 1} / ${targetTransfers.length}`, center, y + 9, { align: "center" });
      });

      if (!doc) return;
      const fileName = mode === "single"
        ? `Struk-Transfer-${safeName(targetTransfers[0].number)}-80mm.pdf`
        : `Semua-Struk-Transfer-${safeName(selectedMonth === "CUSTOM" ? `${dateRange.from || "semua"}-${dateRange.to || "tanggal"}` : selectedMonth)}.pdf`;
      doc.save(fileName);
    } catch (error) {
      console.error("Gagal membuat struk thermal:", error);
      alert("Struk thermal gagal dibuat. Pastikan jspdf dan jspdf-autotable sudah terpasang.");
    } finally {
      setExportingPdf(false);
    }
  }

  // ===================================================
  // EXPORT PDF - MENGIKUTI FILTER YANG SEDANG AKTIF
  // ===================================================

  async function downloadTransferPdf() {
    if (exportingPdf || filteredTransfers.length === 0) return;

    try {
      setExportingPdf(true);
      const [{ jsPDF }, autoTableModule] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);
      const autoTable = autoTableModule.default;
      const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 12;
      const generatedAt = new Date().toLocaleString("id-ID", {
        day: "2-digit", month: "long", year: "numeric",
        hour: "2-digit", minute: "2-digit",
      });
      const periodLabel = dateRange.from || dateRange.to
        ? `${dateRange.from || "Awal"} s/d ${dateRange.to || "Sekarang"}`
        : "Semua tanggal";
      const outletLabel = currentUser?.role === "ADMIN"
        ? (outletFilter === "ALL"
          ? "Semua Outlet Asal"
          : outlets.find((x) => x.id === Number(outletFilter))?.name || "Outlet terpilih")
        : sourceOutlet?.name || "Outlet aktif";

      const detailRows: (string | number)[][] = [];
      filteredTransfers.forEach((transfer) => {
        const destination = transfer.destinationOutlet || transfer.outlet;
        if (!transfer.items.length) {
          detailRows.push([
            transfer.number, formatDate(transfer.transferDate),
            transfer.sourceOutlet?.name || "-", destination?.name || "-",
            "-", "-", 0, 0, 0, "-", "-", getStatusLabel(transfer.status),
          ]);
          return;
        }
        transfer.items.forEach((item) => {
          const price = getItemPrice(item);
          const remaining = Math.max(0, Number(item.qty || 0) - Number(item.receivedQty || 0));
          const lineTotal = getItemTotal(item);
          detailRows.push([
            transfer.number, formatDate(transfer.transferDate),
            transfer.sourceOutlet?.name || "-", destination?.name || "-",
            item.barang.code || "-", item.barang.name || "-",
            formatNumber(Number(item.qty || 0)),
            formatNumber(Number(item.receivedQty || 0)),
            formatNumber(remaining),
            price === null ? "-" : formatCurrency(price),
            lineTotal === null ? "-" : formatCurrency(lineTotal),
            getStatusLabel(transfer.status),
          ]);
        });
      });

      const totalQty = filteredTransfers.reduce((sum, x) => sum + Number(x.totalQty || 0), 0);
      const totalReceived = filteredTransfers.reduce((sum, x) => sum + Number(x.totalReceived || 0), 0);
      const totalRemaining = filteredTransfers.reduce((sum, x) => sum + getTransferRemainingQty(x), 0);
      const knownValues = filteredTransfers.map(getTransferValue);
      const totalValue = knownValues.every((x) => x !== null)
        ? knownValues.reduce((sum, x) => sum + Number(x || 0), 0)
        : null;

      doc.setProperties({
        title: "Laporan Transfer Outlet",
        subject: `Laporan transfer ${periodLabel}`,
        author: "MGB Inventory",
        creator: "MGB Inventory",
      });
      doc.setFillColor(24, 53, 45);
      doc.rect(0, 0, pageWidth, 39, "F");
      doc.setFillColor(73, 127, 112);
      doc.rect(0, 36, pageWidth, 3, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(17);
      doc.text("MGB INVENTORY", margin, 14);
      doc.setFontSize(11);
      doc.text("LAPORAN TRANSFER OUTLET", margin, 22);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(220, 235, 229);
      doc.text(`Periode: ${periodLabel}   |   ${outletLabel}`, margin, 30);
      doc.text(`Dicetak: ${generatedAt}`, pageWidth - margin, 30, { align: "right" });

      const cardY = 46;
      const cardGap = 4;
      const cardW = (pageWidth - margin * 2 - cardGap * 3) / 4;
      const cards = [
        { label: "TOTAL TRANSAKSI", value: String(filteredTransfers.length) },
        { label: "TOTAL QTY TRANSFER", value: formatNumber(totalQty) },
        { label: "TOTAL QTY DITERIMA", value: formatNumber(totalReceived) },
        { label: "SISA QTY", value: formatNumber(totalRemaining) },
      ];
      cards.forEach((card, index) => {
        const x = margin + index * (cardW + cardGap);
        doc.setFillColor(246, 249, 247);
        doc.roundedRect(x, cardY, cardW, 19, 2, 2, "F");
        doc.setDrawColor(220, 231, 225);
        doc.roundedRect(x, cardY, cardW, 19, 2, 2, "S");
        doc.setTextColor(100, 116, 110);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.text(card.label, x + 4, cardY + 6);
        doc.setTextColor(24, 53, 45);
        doc.setFontSize(13);
        doc.text(card.value, x + 4, cardY + 14.5);
      });
      doc.setTextColor(70, 82, 76);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.text(
        `Status: ${summary.sent} Dikirim  |  ${summary.partial} Sebagian  |  ${summary.received} Diterima`,
        margin, 72
      );
      doc.text(
        `Total nilai transfer: ${totalValue === null ? "Tidak tersedia (sebagian harga belum ada)" : formatCurrency(totalValue)}`,
        pageWidth - margin, 72, { align: "right" }
      );

      autoTable(doc, {
        startY: 77,
        margin: { left: margin, right: margin, top: 13, bottom: 16 },
        head: [[
          "No. Transfer", "Tanggal", "Outlet Asal", "Outlet Tujuan",
          "Kode", "Nama Barang", "Qty Transfer", "Qty Diterima",
          "Sisa", "Harga Satuan", "Total Nilai", "Status",
        ]],
        body: detailRows,
        theme: "grid",
        styles: {
          font: "helvetica", fontSize: 7, cellPadding: 2.2,
          textColor: [51, 65, 60], lineColor: [226, 232, 229],
          lineWidth: 0.15, overflow: "linebreak", valign: "middle",
        },
        headStyles: {
          fillColor: [24, 53, 45], textColor: [255, 255, 255],
          fontStyle: "bold", fontSize: 7, cellPadding: 3,
        },
        alternateRowStyles: { fillColor: [246, 249, 247] },
        columnStyles: {
          0: { cellWidth: 25, fontStyle: "bold" },
          1: { cellWidth: 23 }, 2: { cellWidth: 27 }, 3: { cellWidth: 27 },
          4: { cellWidth: 17 }, 5: { cellWidth: 37 },
          6: { halign: "right", cellWidth: 17 },
          7: { halign: "right", cellWidth: 17 },
          8: { halign: "right", cellWidth: 14 },
          9: { halign: "right", cellWidth: 24 },
          10: { halign: "right", cellWidth: 25 },
          11: { cellWidth: 20, fontStyle: "bold" },
        },
        didDrawPage: () => {
          const pageNumber = doc.getNumberOfPages();
          doc.setDrawColor(220, 228, 223);
          doc.line(margin, pageHeight - 11, pageWidth - margin, pageHeight - 11);
          doc.setFont("helvetica", "normal");
          doc.setFontSize(7);
          doc.setTextColor(120, 133, 126);
          doc.text("MGB INVENTORY  •  Dokumen Internal & Rahasia", margin, pageHeight - 6);
          doc.text(`Halaman ${pageNumber}`, pageWidth - margin, pageHeight - 6, { align: "right" });
        },
      });

      const safeOutlet = outletLabel.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
      const safePeriod = (selectedMonth === "CUSTOM"
        ? `${dateRange.from || "all"}-${dateRange.to || "all"}`
        : selectedMonth).replace(/[^a-z0-9-]/gi, "");
      doc.save(`Laporan-Transfer-Outlet-${safeOutlet}-${safePeriod}.pdf`);
    } catch (error) {
      console.error("Gagal membuat PDF transfer:", error);
      alert("PDF gagal dibuat. Pastikan jspdf dan jspdf-autotable sudah terpasang.");
    } finally {
      setExportingPdf(false);
    }
  }


  const createTotalQty = selectedItems.reduce(
    (sum, item) => sum + Number(item.qty || 0),
    0
  );

  const createTotalValue = selectedItems.reduce(
    (sum, item) => sum + Number(item.qty || 0) * Number(item.unitPrice || 0),
    0
  );

  // ===================================================
  // CREATE ITEM
  // ===================================================

  function addItem(barangId: number) {
    const stock = sourceStocks.find((x) => x.barangId === barangId);

    if (!stock || Number(stock.stock) <= 0) {
      alert("Stok barang kosong.");
      return;
    }

    if (selectedItems.some((x) => x.barangId === barangId)) return;

    // Harga transfer mengikuti MASTER BARANG terlebih dahulu.
    // purchasePrice adalah harga yang diatur pada data master barang.
    // averageCost outlet hanya menjadi fallback jika harga master belum diisi.
    const masterPrice = Number(stock.barang.purchasePrice ?? 0);
    const outletPrice = Number(stock.averageCost ?? 0);

    const hasMasterPrice =
      Number.isFinite(masterPrice) && masterPrice > 0;
    const hasOutletPrice =
      Number.isFinite(outletPrice) && outletPrice > 0;

    const unitPrice = hasMasterPrice
      ? masterPrice
      : hasOutletPrice
        ? outletPrice
        : 0;

    const priceSource = hasMasterPrice
      ? "MASTER"
      : hasOutletPrice
        ? "OUTLET"
        : "MANUAL";

    setSelectedItems((prev) => [
      ...prev,
      {
        barangId,
        qty: 1,
        unitPrice,
        priceSource,
      },
    ]);
  }

  function changeQty(barangId: number, value: string) {
    const stock = sourceStocks.find((x) => x.barangId === barangId);
    const maxStock = Number(stock?.stock || 0);

    let qty = value.trim() === "" ? 0 : Number(value);
    if (!Number.isFinite(qty)) qty = 0;

    qty = Math.max(0, Math.min(qty, maxStock));

    setSelectedItems((prev) =>
      prev.map((item) =>
        item.barangId === barangId ? { ...item, qty } : item
      )
    );
  }

  function changeUnitPrice(barangId: number, value: string) {
    const price = value.trim() === "" ? 0 : Number(value);

    setSelectedItems((prev) =>
      prev.map((item) =>
        item.barangId === barangId
          ? {
              ...item,
              unitPrice: Number.isFinite(price) && price >= 0 ? price : 0,
              priceSource: "MANUAL",
            }
          : item
      )
    );
  }

  function removeItem(barangId: number) {
    setSelectedItems((prev) =>
      prev.filter((x) => x.barangId !== barangId)
    );
  }

  function resetCreateForm() {
    setDestinationOutletId("");
    setTransferDate(getLocalDateInputValue());
    setRemarks("");
    setItemSearch("");
    setSelectedItems([]);
  }

  // ===================================================
  // CREATE TRANSFER
  // ===================================================

  async function createTransfer() {
    if (saving) return;

    if (!currentUser?.outletId) {
      alert("User belum terhubung dengan outlet.");
      return;
    }

    if (!isValidDate(transferDate)) {
      alert("Tanggal transfer tidak valid.");
      return;
    }

    if (!destinationOutletId || Number(destinationOutletId) <= 0) {
      alert("Silakan pilih outlet tujuan.");
      return;
    }

    if (Number(destinationOutletId) === Number(currentUser.outletId)) {
      alert("Outlet tujuan tidak boleh sama dengan outlet asal.");
      return;
    }

    const validItems = selectedItems.filter((x) => Number(x.qty) > 0);

    if (validItems.length === 0) {
      alert("Minimal satu barang harus dipilih.");
      return;
    }

    for (const item of validItems) {
      const stock = sourceStocks.find((x) => x.barangId === item.barangId);

      if (!stock) {
        alert("Barang tidak ditemukan di stok outlet.");
        return;
      }

      if (item.qty > Number(stock.stock)) {
        alert(`Stok ${stock.barang.name} tidak mencukupi.`);
        return;
      }

      if (!Number.isFinite(item.unitPrice) || item.unitPrice <= 0) {
        alert(`Harga ${stock.barang.name} belum diisi.`);
        return;
      }
    }

    try {
      setSaving(true);

      const response = await fetch("/api/outlet/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destinationOutletId: Number(destinationOutletId),
          transferDate,
          remarks: remarks.trim() || null,
          items: validItems.map((item) => ({
            barangId: item.barangId,
            qty: Number(item.qty),
            unitPrice: Number(item.unitPrice),
          })),
        }),
      });

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal membuat transfer");
      }

      alert(json.message || "Transfer berhasil dibuat.");

      resetCreateForm();
      setShowCreate(false);
      await loadData();

    } catch (error) {
      console.error(error);
      alert(error instanceof Error ? error.message : "Gagal membuat transfer");
    } finally {
      setSaving(false);
    }
  }

  // ===================================================
  // DETAIL MODAL
  // ===================================================

  function openDetail(transfer: Transfer) {
    setDetailTransfer(transfer);
    setShowDetail(true);
  }

  // ===================================================
  // DELETE TRANSFER
  // ===================================================

  async function deleteTransfer(transfer: Transfer) {
    if (deletingId !== null) return;

    if (
      transfer.status !== "SENT" ||
      Number(transfer.totalReceived || 0) > 0
    ) {
      alert("Transfer yang sudah menerima barang tidak dapat dihapus.");
      return;
    }

    const confirmed = window.confirm(
      `Hapus transfer ${transfer.number}? Stok dan riwayat transaksi akan mengikuti aturan penghapusan pada API.`
    );

    if (!confirmed) return;

    try {
      setDeletingId(transfer.id);

      const response = await fetch(`/api/outlet/transfer/${transfer.id}`, {
        method: "DELETE",
        cache: "no-store",
      });

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal menghapus transfer");
      }

      setShowDetail(false);
      setDetailTransfer(null);

      alert(json.message || "Transfer berhasil dihapus.");
      await loadData();

    } catch (error) {
      console.error(error);
      alert(error instanceof Error ? error.message : "Gagal menghapus transfer");
    } finally {
      setDeletingId(null);
    }
  }

  // ===================================================
  // RECEIVE TRANSFER
  // ===================================================

  function openReceive(transfer: Transfer) {
    // Pemeriksaan utama: hanya outlet tujuan yang boleh menerima.
    if (!isDestinationOutlet(transfer)) {
      alert("Hanya outlet tujuan yang dapat menerima transfer ini.");
      return;
    }

    if (transfer.status === "RECEIVED") {
      alert("Transfer ini sudah selesai diterima.");
      return;
    }

    const items = transfer.items
      .filter((item) => Number(item.qty) > Number(item.receivedQty || 0))
      .map((item) => ({
        itemId: item.id,
        receivedQty: Math.max(
          0,
          Number(item.qty) - Number(item.receivedQty || 0)
        ),
      }));

    if (items.length === 0) {
      alert("Tidak ada sisa barang yang dapat diterima.");
      return;
    }

    setReceiveTransfer(transfer);
    setReceiveItems(items);
    setShowReceive(true);
  }

  function changeReceiveQty(itemId: number, value: string) {
    if (!receiveTransfer) return;

    // Cegah perubahan qty jika modal bukan milik outlet tujuan.
    if (!isDestinationOutlet(receiveTransfer)) {
      alert("Hanya outlet tujuan yang dapat menerima transfer ini.");
      setShowReceive(false);
      return;
    }

    const item = receiveTransfer.items.find((x) => x.id === itemId);
    if (!item) return;

    const remaining = Math.max(
      0,
      Number(item.qty) - Number(item.receivedQty || 0)
    );

    let qty = value.trim() === "" ? 0 : Number(value);

    if (!Number.isFinite(qty)) qty = 0;
    qty = Math.max(0, Math.min(qty, remaining));

    setReceiveItems((prev) =>
      prev.map((x) =>
        x.itemId === itemId ? { ...x, receivedQty: qty } : x
      )
    );
  }

  async function receiveTransferSubmit() {
    if (!receiveTransfer || receivingId !== null) return;

    // Pemeriksaan ulang tepat sebelum request ke API.
    if (!isDestinationOutlet(receiveTransfer)) {
      alert("Penerimaan ditolak. Hanya outlet tujuan yang dapat menerima transfer ini.");
      setShowReceive(false);
      setReceiveTransfer(null);
      setReceiveItems([]);
      return;
    }

    if (receiveTransfer.status === "RECEIVED") {
      alert("Transfer ini sudah selesai diterima.");
      setShowReceive(false);
      return;
    }

    const validItems = receiveItems.filter(
      (x) => Number(x.receivedQty) > 0
    );

    if (validItems.length === 0) {
      alert("Masukkan qty barang yang akan diterima.");
      return;
    }

    // Validasi ulang qty agar tidak melebihi sisa barang.
    for (const receiveItem of validItems) {
      const transferItem = receiveTransfer.items.find(
        (item) => item.id === receiveItem.itemId
      );

      if (!transferItem) {
        alert("Rincian barang transfer tidak ditemukan.");
        return;
      }

      const remaining = Math.max(
        0,
        Number(transferItem.qty) - Number(transferItem.receivedQty || 0)
      );

      if (
        !Number.isFinite(Number(receiveItem.receivedQty)) ||
        Number(receiveItem.receivedQty) <= 0 ||
        Number(receiveItem.receivedQty) > remaining
      ) {
        alert(`Qty penerimaan ${transferItem.barang.name} tidak valid.`);
        return;
      }
    }

    try {
      setReceivingId(receiveTransfer.id);

      const response = await fetch(
        `/api/outlet/transfer/${receiveTransfer.id}/receive`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: validItems.map((item) => ({
              itemId: item.itemId,
              receivedQty: Number(item.receivedQty),
            })),
          }),
        }
      );

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal menerima transfer");
      }

      alert(json.message || "Penerimaan transfer berhasil.");

      setShowReceive(false);
      setReceiveTransfer(null);
      setReceiveItems([]);

      await loadData();

    } catch (error) {
      console.error(error);
      alert(error instanceof Error ? error.message : "Gagal menerima transfer");
    } finally {
      setReceivingId(null);
    }
  }

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="min-h-screen bg-[#f6f8fb]">
      <div className="mx-auto max-w-[1700px] px-4 py-6 sm:px-6 lg:px-8">

        {/* HEADER */}

        <div className="mb-6 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
          <div className="relative px-6 py-7 sm:px-8">
            <div className="absolute -right-16 -top-24 h-64 w-64 rounded-full bg-emerald-100/70 blur-3xl" />

            <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-800 text-white shadow-lg shadow-emerald-100">
                  <Truck size={27} />
                </div>

                <div>
                  <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                    <Sparkles size={11} />
                    Inventory Flow
                  </div>

                  <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                    Transfer Outlet
                  </h1>

                  <p className="mt-1.5 text-sm text-slate-500">
                    Kelola perpindahan stok, nilai barang, dan penerimaan antar outlet.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadThermalReceipts(filteredTransfers, "bulk")}
                  disabled={exportingPdf || loading || filteredTransfers.length === 0}
                  title="Gabungkan semua struk sesuai filter aktif menjadi satu PDF thermal 80 mm"
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-4 text-sm font-extrabold text-white shadow-lg shadow-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {exportingPdf ? <RefreshCw size={16} className="animate-spin" /> : <Printer size={16} />}
                  Download Semua Struk
                  <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px]">80 MM</span>
                </button>
                <button
                  type="button"
                  onClick={downloadTransferPdf}
                  disabled={exportingPdf || loading || filteredTransfers.length === 0}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-sm font-extrabold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {exportingPdf ? (
                    <RefreshCw size={16} className="animate-spin" />
                  ) : (
                    <FileDown size={16} />
                  )}
                  {exportingPdf ? "Menyiapkan PDF..." : "Download PDF"}
                </button>
                <button
                  type="button"
                  onClick={loadData}
                  disabled={loading}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw
                    size={16}
                    className={loading ? "animate-spin" : ""}
                  />
                  Refresh
                </button>

                <button
                  type="button"
                  onClick={() => setShowCreate(true)}
                  disabled={!currentUser?.outletId}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-extrabold text-white shadow-lg shadow-emerald-100 transition hover:bg-emerald-800 disabled:opacity-50"
                >
                  <Plus size={17} />
                  Buat Transfer
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* OUTLET CONTEXT */}

        <div className="mb-6 flex flex-col justify-between gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-white p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <MapPin size={19} />
            </div>

            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600">
                Outlet Aktif
              </div>

              <div className="font-extrabold text-emerald-950">
                {sourceOutlet
                  ? `${sourceOutlet.code} - ${sourceOutlet.name}`
                  : "Belum terhubung ke outlet"}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-100 bg-white px-4 py-2.5 text-xs font-bold text-emerald-800">
            {currentUser?.fullname || "-"} · {currentUser?.role || "-"}
          </div>
        </div>

        {/* SUMMARY */}

        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <SummaryCard
            label="Total Transfer"
            value={summary.total}
            icon={<Package size={19} />}
            color="bg-slate-100 text-slate-600"
            description="Seluruh transaksi"
          />

          <SummaryCard
            label="Dikirim"
            value={summary.sent}
            icon={<Send size={19} />}
            color="bg-blue-50 text-blue-600"
            description="Menunggu penerimaan"
          />

          <SummaryCard
            label="Sebagian"
            value={summary.partial}
            icon={<Truck size={19} />}
            color="bg-amber-50 text-amber-600"
            description="Belum lengkap"
          />

          <SummaryCard
            label="Diterima"
            value={summary.received}
            icon={<CheckCircle2 size={19} />}
            color="bg-emerald-50 text-emerald-600"
            description="Transaksi selesai"
          />

          <SummaryCard
            label="Belum Selesai"
            value={summary.pending}
            icon={<Clock3 size={19} />}
            color="bg-violet-50 text-violet-600"
            description="Perlu ditindaklanjuti"
          />
        </div>

        {/* FILTER */}

        <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <Search size={17} className="text-slate-500" />
            <div className="text-sm font-extrabold text-slate-800">
              Filter Transfer
            </div>
          </div>

          <div className="mb-3 flex flex-col gap-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
              <div className="min-w-0 flex-1">
                <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  Pencarian
                </label>
                <div className="relative">
                  <Search
                    size={17}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />

                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nomor transfer atau outlet..."
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm outline-none focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-50"
                  />
                </div>
              </div>

              {currentUser?.role === "ADMIN" && (
                <div className="lg:w-56">
                  <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Outlet Asal
                  </label>
                  <select
                    value={outletFilter}
                    onChange={(e) =>
                      setOutletFilter(
                        e.target.value === "ALL" ? "ALL" : Number(e.target.value)
                      )
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-400"
                  >
                    <option value="ALL">Semua Outlet</option>
                    {outlets.map((outlet) => (
                      <option key={outlet.id} value={outlet.id}>
                        {outlet.code} - {outlet.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="lg:w-48">
                <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-400"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="SENT">Dikirim</option>
                  <option value="PARTIAL">Sebagian</option>
                  <option value="RECEIVED">Diterima</option>
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-slate-800">
                    Periode Transfer
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    Otomatis bulan berjalan, atau tentukan tanggal awal dan akhir secara manual.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Pilih bulan transfer"
                    value={selectedMonth}
                    onChange={(e) => {
                      const value = e.target.value;
                      setSelectedMonth(value);
                      if (value === "CUSTOM") return;
                      setDateRange(getMonthRange(value));
                    }}
                    className="h-9 min-w-[170px] rounded-lg border border-emerald-200 bg-white px-3 text-[11px] font-extrabold capitalize text-emerald-900 outline-none focus:border-emerald-400"
                  >
                    {getMonthOptions().map((month) => (
                      <option key={month.value} value={month.value} className="capitalize">
                        {month.label}
                      </option>
                    ))}
                    <option value="CUSTOM">Rentang manual</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMonth(getCurrentMonthValue());
                      setDateRange(getCurrentMonthRange());
                    }}
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 text-[11px] font-extrabold text-emerald-800 transition hover:bg-emerald-100"
                  >
                    <CalendarDays size={14} />
                    Bulan berjalan
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
                <div>
                  <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Dari tanggal
                  </label>
                  <input
                    type="date"
                    value={dateRange.from}
                    max={dateRange.to || undefined}
                    onChange={(e) => {
                      setSelectedMonth("CUSTOM");
                      setDateRange((prev) => ({ ...prev, from: e.target.value }));
                    }}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-50"
                  />
                </div>
                <div className="hidden pb-3 text-xs font-bold text-slate-400 sm:block">
                  SAMPAI
                </div>
                <div>
                  <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Sampai tanggal
                  </label>
                  <input
                    type="date"
                    value={dateRange.to}
                    min={dateRange.from || undefined}
                    onChange={(e) => {
                      setSelectedMonth("CUSTOM");
                      setDateRange((prev) => ({ ...prev, to: e.target.value }));
                    }}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-50"
                  />
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-medium text-slate-500">
                  {dateRange.from && dateRange.to
                    ? `Menampilkan ${dateRange.from} sampai ${dateRange.to}`
                    : "Tanggal awal atau akhir yang kosong tidak membatasi periode."}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMonth("CUSTOM");
                    setDateRange({ from: "", to: "" });
                  }}
                  className="text-[10px] font-bold text-slate-500 underline decoration-dotted underline-offset-2 hover:text-emerald-700"
                >
                  Semua tanggal
                </button>
              </div>
            </div>
          </div>

        </div>

        {/* TRANSFER TABLE */}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
                <Layers3 size={17} />
              </div>

              <div>
                <div className="text-sm font-extrabold text-slate-800">
                  Daftar Transfer
                </div>
                <div className="text-[11px] text-slate-400">
                  {filteredTransfers.length} transaksi ditampilkan
                </div>
              </div>
            </div>

            <div className="inline-flex items-center gap-2 self-start rounded-full bg-slate-50 px-3 py-1.5 text-[10px] font-bold text-slate-500">
              <CircleDollarSign size={14} />
              Nilai transaksi berdasarkan harga transfer
            </div>
          </div>

          {loading ? (
            <div className="flex min-h-[300px] items-center justify-center">
              <RefreshCw
                className="animate-spin text-emerald-600"
                size={26}
              />
            </div>
          ) : filteredTransfers.length === 0 ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center px-6 text-center">
              <Package size={36} className="mb-3 text-slate-300" />

              <div className="font-extrabold text-slate-700">
                Belum ada transfer
              </div>

              <div className="mt-1 text-sm text-slate-400">
                Tidak ada transaksi yang sesuai dengan filter.
              </div>

              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("ALL");
                  setOutletFilter("ALL");
                  setSelectedMonth(getCurrentMonthValue());
                  setDateRange(getCurrentMonthRange());
                }}
                className="mt-4 text-xs font-bold text-emerald-700"
              >
                Reset filter
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1250px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left">
                    {[
                      "Transfer",
                      "Outlet Asal",
                      "Outlet Tujuan",
                      "Total Qty",
                      "Nilai Transfer",
                      "Diterima",
                      "Sisa",
                      "Status",
                      "Aksi",
                    ].map((label) => (
                      <th
                        key={label}
                        className="px-4 py-4 text-[10px] font-extrabold uppercase tracking-wider text-slate-500"
                      >
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {filteredTransfers.map((transfer) => {
                    const destination =
                      transfer.destinationOutlet || transfer.outlet;

                    const value = getTransferValue(transfer);
                    const remainingQty = getTransferRemainingQty(transfer);

                    // Tombol Terima hanya untuk outlet tujuan.
                    const canReceive = canReceiveTransfer(transfer);

                    const canDelete =
                      transfer.status === "SENT" &&
                      Number(transfer.totalReceived || 0) === 0;

                    return (
                      <tr
                        key={transfer.id}
                        className="border-b border-slate-100 transition hover:bg-slate-50/70"
                      >
                        <td className="px-4 py-4">
                          <div className="font-extrabold text-slate-800">
                            {transfer.number}
                          </div>
                          <div className="mt-1 text-[11px] text-slate-400">
                            {formatDate(transfer.transferDate)}
                          </div>
                        </td>

                        <td className="px-4 py-4">
                          <div className="font-bold text-slate-700">
                            {transfer.sourceOutlet?.code || "-"}
                          </div>
                          <div className="text-xs text-slate-400">
                            {transfer.sourceOutlet?.name || "-"}
                          </div>
                        </td>

                        <td className="px-4 py-4">
                          <div className="font-bold text-slate-700">
                            {destination?.code || "-"}
                          </div>
                          <div className="text-xs text-slate-400">
                            {destination?.name || "-"}
                          </div>
                        </td>

                        <td className="px-4 py-4 font-extrabold text-slate-700">
                          {formatNumber(transfer.totalQty)}
                        </td>

                        <td className="px-4 py-4">
                          <div className="font-extrabold text-slate-900">
                            {value === null ? "-" : formatCurrency(value)}
                          </div>
                          <div className="mt-1 text-[10px] text-slate-400">
                            {value === null
                              ? "Harga belum tersedia dari API"
                              : `${transfer.items.length} jenis barang`}
                          </div>
                        </td>

                        <td className="px-4 py-4 font-extrabold text-emerald-700">
                          {formatNumber(transfer.totalReceived)}
                        </td>

                        <td className="px-4 py-4 font-extrabold text-amber-600">
                          {formatNumber(remainingQty)}
                        </td>

                        <td className="px-4 py-4">
                          <StatusBadge status={transfer.status} />
                        </td>

                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openDetail(transfer)}
                              title="Lihat detail"
                              className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                            >
                              <Eye size={15} />
                              Detail
                            </button>

                            {canReceive && (
                              <button
                                type="button"
                                onClick={() => openReceive(transfer)}
                                disabled={receivingId === transfer.id}
                                className="inline-flex h-9 items-center gap-2 rounded-xl bg-emerald-700 px-3 text-xs font-extrabold text-white transition hover:bg-emerald-800 disabled:opacity-50"
                              >
                                <CheckCircle2 size={15} />
                                Terima
                              </button>
                            )}

                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => deleteTransfer(transfer)}
                                disabled={deletingId === transfer.id}
                                title="Hapus transfer yang belum diterima"
                                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 transition hover:bg-red-100 disabled:opacity-50"
                              >
                                {deletingId === transfer.id ? (
                                  <RefreshCw
                                    size={15}
                                    className="animate-spin"
                                  />
                                ) : (
                                  <Trash2 size={15} />
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ===================================================
          DETAIL MODAL
      =================================================== */}

      {showDetail && detailTransfer && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-5">
          <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-white/30 bg-white shadow-[0_30px_100px_rgba(15,23,42,.35)]">
            <ModalHeader
              icon={<Receipt size={21} />}
              title="Detail Transfer Outlet"
              subtitle={`${detailTransfer.number} · ${formatDate(detailTransfer.transferDate)}`}
              onClose={() => setShowDetail(false)}
              color="navy"
            />

            <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/80 p-4 sm:p-6">
              {(() => {
                const destination =
                  detailTransfer.destinationOutlet || detailTransfer.outlet;

                const value = getTransferValue(detailTransfer);

                return (
                  <>
                    {/* HERO */}

                    <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-2xl border border-slate-200 bg-white p-4">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          Total Qty
                        </div>
                        <div className="mt-2 text-xl font-extrabold text-slate-900">
                          {formatNumber(detailTransfer.totalQty)}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-emerald-200 bg-white p-4">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600">
                          Total Nilai Transfer
                        </div>
                        <div className="mt-2 text-lg font-extrabold text-emerald-800">
                          {value === null ? "-" : formatCurrency(value)}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-emerald-200 bg-white p-4">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600">
                          Sudah Diterima
                        </div>
                        <div className="mt-2 text-xl font-extrabold text-emerald-700">
                          {formatNumber(detailTransfer.totalReceived)}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-amber-200 bg-white p-4">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-600">
                          Belum Diterima
                        </div>
                        <div className="mt-2 text-xl font-extrabold text-amber-700">
                          {formatNumber(getTransferRemainingQty(detailTransfer))}
                        </div>
                      </div>
                    </div>

                    {/* ROUTE */}

                    <div className="mb-5 grid gap-3 md:grid-cols-[1fr_auto_1fr]">
                      <div className="rounded-2xl border border-slate-200 bg-white p-4">
                        <div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          <Building2 size={13} />
                          Outlet Asal
                        </div>

                        <div className="font-extrabold text-slate-800">
                          {detailTransfer.sourceOutlet?.name || "-"}
                        </div>

                        <div className="mt-1 text-xs text-slate-400">
                          {detailTransfer.sourceOutlet?.code || "-"}
                        </div>
                      </div>

                      <div className="hidden items-center justify-center md:flex">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                          <ArrowRight size={20} />
                        </div>
                      </div>

                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                        <div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider text-emerald-600">
                          <MapPin size={13} />
                          Outlet Tujuan
                        </div>

                        <div className="font-extrabold text-emerald-900">
                          {destination?.name || "-"}
                        </div>

                        <div className="mt-1 text-xs text-emerald-700">
                          {destination?.code || "-"}
                        </div>
                      </div>
                    </div>

                    {/* STATUS */}

                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                      <div>
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          Status Transfer
                        </div>
                        <div className="mt-2">
                          <StatusBadge status={detailTransfer.status} />
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          Tanggal Transfer
                        </div>
                        <div className="mt-2 flex items-center gap-2 text-sm font-bold text-slate-700">
                          <CalendarDays size={15} />
                          {formatDate(detailTransfer.transferDate)}
                        </div>
                      </div>
                    </div>

                    {/* ITEMS */}

                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                        <div>
                          <div className="text-sm font-extrabold text-slate-800">
                            Rincian Barang Transfer
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            Harga satuan dan nilai transaksi setiap barang
                          </div>
                        </div>

                        <span className="rounded-full bg-slate-100 px-3 py-1.5 text-[10px] font-extrabold text-slate-600">
                          {detailTransfer.items.length} ITEM
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[850px] text-sm">
                          <thead>
                            <tr className="bg-slate-50 text-left">
                              <th className="px-5 py-3 text-[10px] font-extrabold uppercase text-slate-500">
                                Barang
                              </th>
                              <th className="px-4 py-3 text-center text-[10px] font-extrabold uppercase text-slate-500">
                                Qty Transfer
                              </th>
                              <th className="px-4 py-3 text-right text-[10px] font-extrabold uppercase text-slate-500">
                                Harga Satuan
                              </th>
                              <th className="px-4 py-3 text-right text-[10px] font-extrabold uppercase text-slate-500">
                                Total Nilai
                              </th>
                              <th className="px-4 py-3 text-center text-[10px] font-extrabold uppercase text-slate-500">
                                Diterima
                              </th>
                              <th className="px-4 py-3 text-center text-[10px] font-extrabold uppercase text-slate-500">
                                Sisa
                              </th>
                            </tr>
                          </thead>

                          <tbody>
                            {detailTransfer.items.map((item) => {
                              const price = getItemPrice(item);
                              const total = getItemTotal(item);

                              const remaining = Math.max(
                                0,
                                Number(item.qty) - Number(item.receivedQty || 0)
                              );

                              return (
                                <tr
                                  key={item.id}
                                  className="border-t border-slate-100 hover:bg-slate-50/70"
                                >
                                  <td className="px-5 py-4">
                                    <div className="font-extrabold text-slate-800">
                                      {item.barang.name}
                                    </div>
                                    <div className="mt-1 text-[10px] text-slate-400">
                                      {item.barang.code} · {item.barang.unit}
                                    </div>
                                  </td>

                                  <td className="px-4 py-4 text-center font-bold text-slate-700">
                                    {formatNumber(item.qty)}
                                  </td>

                                  <td className="px-4 py-4 text-right font-semibold text-slate-700">
                                    {price === null ? "-" : formatCurrency(price)}
                                  </td>

                                  <td className="px-4 py-4 text-right font-extrabold text-slate-900">
                                    {total === null ? "-" : formatCurrency(total)}
                                  </td>

                                  <td className="px-4 py-4 text-center font-extrabold text-emerald-700">
                                    {formatNumber(item.receivedQty)}
                                  </td>

                                  <td className="px-4 py-4 text-center font-extrabold text-amber-700">
                                    {formatNumber(remaining)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-5 py-4">
                        <div className="text-xs font-semibold text-slate-500">
                          Total nilai seluruh barang
                        </div>

                        <div className="text-lg font-extrabold text-emerald-800">
                          {value === null
                            ? "Harga belum lengkap"
                            : formatCurrency(value)}
                        </div>
                      </div>
                    </div>

                    {/* REMARKS */}

                    {detailTransfer.remarks && (
                      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
                        <div className="mb-2 flex items-center gap-2 text-xs font-extrabold text-slate-700">
                          <FileText size={15} />
                          Keterangan Transfer
                        </div>

                        <p className="text-sm leading-6 text-slate-600">
                          {detailTransfer.remarks}
                        </p>
                      </div>
                    )}

                    {/* INFO PENERIMAAN */}

                    {!isDestinationOutlet(detailTransfer) &&
                      detailTransfer.status !== "RECEIVED" &&
                      getTransferRemainingQty(detailTransfer) > 0 && (
                        <div className="mt-4 flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs leading-5 text-blue-800">
                          <Info size={16} className="mt-0.5 shrink-0" />
                          Penerimaan transfer ini hanya dapat dilakukan oleh
                          outlet tujuan. Outlet asal hanya dapat melihat detail
                          dan status transfer.
                        </div>
                      )}
                  </>
                );
              })()}
            </div>

            {/* FOOTER */}

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-7">
              <div className="text-[11px] text-slate-400">
                Detail transaksi · {detailTransfer.number}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadThermalReceipts([detailTransfer], "single")}
                  disabled={exportingPdf}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-900 px-4 text-xs font-extrabold text-white shadow-lg shadow-emerald-100 transition hover:from-emerald-800 hover:to-emerald-950 disabled:opacity-50"
                >
                  {exportingPdf ? <RefreshCw size={15} className="animate-spin" /> : <Printer size={15} />}
                  Cetak / Download Struk 80 mm
                </button>
                {detailTransfer.status === "SENT" &&
                  Number(detailTransfer.totalReceived || 0) === 0 && (
                    <button
                      type="button"
                      onClick={() => deleteTransfer(detailTransfer)}
                      disabled={deletingId !== null}
                      className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 text-xs font-bold text-red-600 hover:bg-red-100 disabled:opacity-50"
                    >
                      <Trash2 size={15} />
                      Hapus
                    </button>
                  )}

                {/* Tombol ini hanya tampil di halaman outlet tujuan. */}
                {canReceiveTransfer(detailTransfer) && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDetail(false);
                      openReceive(detailTransfer);
                    }}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-xs font-extrabold text-white shadow-md shadow-emerald-100 hover:bg-emerald-800"
                  >
                    <CheckCircle2 size={15} />
                    Terima Barang
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowDetail(false)}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================
          CREATE MODAL
      =================================================== */}

      {showCreate && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-5">
          <div className="flex max-h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-3xl border border-white/30 bg-white shadow-2xl">
            <ModalHeader
              icon={<Send size={20} />}
              title="Buat Transfer Outlet"
              subtitle="Tentukan outlet tujuan dan rincian barang yang dikirim"
              onClose={() => {
                if (!saving) {
                  resetCreateForm();
                  setShowCreate(false);
                }
              }}
              color="navy"
            />

            <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/80 p-4 sm:p-6">
              <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">

                {/* LEFT */}

                <div className="space-y-5">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <div className="mb-5 flex items-center gap-3">
                      <FileText className="text-emerald-700" size={19} />
                      <div>
                        <div className="text-sm font-extrabold text-slate-800">
                          Informasi Transfer
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Data transaksi dan tujuan
                        </div>
                      </div>
                    </div>

                    <label className="mb-4 block">
                      <span className="mb-2 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                        Outlet Asal
                      </span>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-700">
                        {sourceOutlet
                          ? `${sourceOutlet.code} - ${sourceOutlet.name}`
                          : "-"}
                      </div>
                    </label>

                    <label className="mb-4 block">
                      <span className="mb-2 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                        Tanggal Transfer *
                      </span>

                      <input
                        type="date"
                        value={transferDate}
                        onChange={(e) => setTransferDate(e.target.value)}
                        className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-semibold outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-50"
                      />
                    </label>

                    <label className="mb-4 block">
                      <span className="mb-2 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                        Outlet Tujuan *
                      </span>

                      <select
                        value={destinationOutletId}
                        onChange={(e) =>
                          setDestinationOutletId(
                            e.target.value ? Number(e.target.value) : ""
                          )
                        }
                        className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold outline-none focus:border-emerald-400"
                      >
                        <option value="">Pilih outlet tujuan</option>

                        {destinationOptions.map((outlet) => (
                          <option key={outlet.id} value={outlet.id}>
                            {outlet.code} - {outlet.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="mb-2 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                        Keterangan
                      </span>

                      <textarea
                        rows={3}
                        value={remarks}
                        onChange={(e) => setRemarks(e.target.value)}
                        placeholder="Keterangan transfer..."
                        className="w-full resize-none rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-emerald-400"
                      />
                    </label>
                  </div>

                  {/* SELECTED ITEMS */}

                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between border-b border-slate-100 p-4">
                      <div>
                        <div className="text-sm font-extrabold text-slate-800">
                          Barang Transfer
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Harga otomatis mengikuti Master Barang; HPP outlet menjadi fallback jika harga master kosong
                        </div>
                      </div>

                      <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-[10px] font-extrabold text-emerald-700">
                        {selectedItems.length} BARANG
                      </span>
                    </div>

                    {selectedItems.length === 0 ? (
                      <div className="px-5 py-10 text-center text-sm text-slate-400">
                        <Package size={28} className="mx-auto mb-2 text-slate-300" />
                        Belum ada barang dipilih
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {selectedItems.map((item) => {
                          const stock = sourceStocks.find(
                            (x) => x.barangId === item.barangId
                          );

                          if (!stock) return null;

                          return (
                            <div key={item.barangId} className="p-4">
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="font-extrabold text-slate-800">
                                    {stock.barang.name}
                                  </div>
                                  <div className="mt-1 text-[10px] text-slate-400">
                                    {stock.barang.code} · Stok{" "}
                                    {formatNumber(stock.stock)} {stock.barang.unit}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => removeItem(item.barangId)}
                                  className="rounded-lg p-2 text-red-500 hover:bg-red-50"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>

                              <div className="mt-3 grid grid-cols-2 gap-3">
                                <label>
                                  <span className="mb-1 block text-[10px] font-bold text-slate-500">
                                    Qty Transfer
                                  </span>

                                  <input
                                    type="number"
                                    min="0"
                                    max={stock.stock}
                                    step="any"
                                    value={item.qty}
                                    onChange={(e) =>
                                      changeQty(item.barangId, e.target.value)
                                    }
                                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-bold outline-none focus:border-emerald-400"
                                  />
                                </label>

                                <label>
                                  <span className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-500">
                                    Harga / {stock.barang.unit}

                                    <span
                                      className={`rounded-full px-2 py-0.5 ${
                                        item.priceSource === "MANUAL"
                                          ? "bg-amber-50 text-amber-700"
                                          : "bg-emerald-50 text-emerald-700"
                                      }`}
                                    >
                                      {item.priceSource === "MASTER"
                                        ? "Master Barang"
                                        : item.priceSource === "OUTLET"
                                          ? "HPP Outlet"
                                          : "Manual"}
                                    </span>
                                  </span>

                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={item.unitPrice}
                                    onChange={(e) =>
                                      changeUnitPrice(
                                        item.barangId,
                                        e.target.value
                                      )
                                    }
                                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-bold outline-none focus:border-emerald-400"
                                  />
                                </label>
                              </div>

                              <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                                <span className="text-[10px] font-bold uppercase text-slate-400">
                                  Total Nilai
                                </span>

                                <span className="text-sm font-extrabold text-emerald-800">
                                  {formatCurrency(item.qty * item.unitPrice)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* RIGHT */}

                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <div className="border-b border-slate-100 p-5">
                    <div className="mb-3 flex items-center gap-3">
                      <Search size={18} className="text-emerald-700" />

                      <div>
                        <div className="text-sm font-extrabold text-slate-800">
                          Pilih Barang
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Stok outlet asal
                        </div>
                      </div>
                    </div>

                    <input
                      value={itemSearch}
                      onChange={(e) => setItemSearch(e.target.value)}
                      placeholder="Cari kode, nama atau barcode..."
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm outline-none focus:border-emerald-400"
                    />
                  </div>

                  <div className="max-h-[600px] overflow-y-auto">
                    {filteredStocks.map((stock) => {
                      const selected = selectedItems.some(
                        (x) => x.barangId === stock.barangId
                      );

                      const empty = Number(stock.stock) <= 0;

                      return (
                        <button
                          key={stock.id}
                          type="button"
                          disabled={selected || empty}
                          onClick={() => addItem(stock.barangId)}
                          className={`flex w-full items-center gap-3 border-b border-slate-100 px-5 py-4 text-left transition ${
                            selected ? "bg-emerald-50" : "hover:bg-slate-50"
                          } disabled:opacity-50`}
                        >
                          <div
                            className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                              selected
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {selected ? (
                              <CheckCircle2 size={18} />
                            ) : (
                              <Package size={18} />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-bold text-slate-800">
                              {stock.barang.name}
                            </div>
                            <div className="mt-1 text-[10px] text-slate-400">
                              {stock.barang.code}
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="font-extrabold text-slate-800">
                              {formatNumber(stock.stock)}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {stock.barang.unit}
                            </div>
                          </div>

                          <ArrowRight size={15} className="text-slate-300" />
                        </button>
                      );
                    })}

                    {filteredStocks.length === 0 && (
                      <div className="p-10 text-center text-sm text-slate-400">
                        Barang tidak ditemukan.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* CREATE FOOTER */}

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-t border-slate-200 bg-white px-5 py-4 sm:px-7">
              <div className="grid grid-cols-2 gap-5">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    Total Qty
                  </div>
                  <div className="text-lg font-extrabold text-slate-900">
                    {formatNumber(createTotalQty)}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    Total Nilai
                  </div>
                  <div className="text-lg font-extrabold text-emerald-800">
                    {formatCurrency(createTotalValue)}
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    resetCreateForm();
                    setShowCreate(false);
                  }}
                  className="h-11 rounded-xl border border-slate-200 px-5 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Batal
                </button>

                <button
                  type="button"
                  disabled={
                    saving ||
                    !destinationOutletId ||
                    selectedItems.length === 0
                  }
                  onClick={createTransfer}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-6 text-sm font-extrabold text-white shadow-lg shadow-emerald-100 hover:bg-emerald-800 disabled:bg-slate-400"
                >
                  {saving ? (
                    <RefreshCw size={16} className="animate-spin" />
                  ) : (
                    <Send size={16} />
                  )}

                  {saving ? "Menyimpan..." : "Buat Transfer"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================
          RECEIVE MODAL
      =================================================== */}

      {showReceive && receiveTransfer && isDestinationOutlet(receiveTransfer) && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-5">
          <div className="flex max-h-[93vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/30 bg-white shadow-2xl">
            <ModalHeader
              icon={<CheckCircle2 size={21} />}
              title="Terima Transfer"
              subtitle={receiveTransfer.number}
              onClose={() => {
                if (receivingId === null) {
                  setShowReceive(false);
                  setReceiveTransfer(null);
                  setReceiveItems([]);
                }
              }}
            />

            <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/80 p-4 sm:p-6">
              <div className="mb-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-[10px] font-extrabold uppercase text-slate-400">
                    Outlet Asal
                  </div>
                  <div className="mt-2 font-extrabold text-slate-800">
                    {receiveTransfer.sourceOutlet?.name || "-"}
                  </div>
                </div>

                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                  <div className="text-[10px] font-extrabold uppercase text-emerald-600">
                    Outlet Tujuan
                  </div>
                  <div className="mt-2 font-extrabold text-emerald-900">
                    {(receiveTransfer.destinationOutlet || receiveTransfer.outlet)?.name || "-"}
                  </div>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                  <div>
                    <div className="text-sm font-extrabold text-slate-800">
                      Rincian Penerimaan
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Masukkan jumlah fisik yang benar-benar diterima
                    </div>
                  </div>

                  <span className="rounded-full bg-amber-50 px-3 py-1.5 text-[10px] font-extrabold text-amber-700">
                    Sisa {formatNumber(getTransferRemainingQty(receiveTransfer))}
                  </span>
                </div>

                <div className="max-h-[48vh] overflow-auto">
                  <table className="w-full min-w-[650px] text-sm">
                    <thead className="sticky top-0 z-10 bg-slate-50">
                      <tr>
                        <th className="px-5 py-3 text-left text-[10px] font-extrabold uppercase text-slate-500">
                          Barang
                        </th>
                        <th className="px-3 py-3 text-center text-[10px] font-extrabold uppercase text-slate-500">
                          Transfer
                        </th>
                        <th className="px-3 py-3 text-center text-[10px] font-extrabold uppercase text-slate-500">
                          Diterima
                        </th>
                        <th className="px-3 py-3 text-center text-[10px] font-extrabold uppercase text-slate-500">
                          Sisa
                        </th>
                        <th className="px-5 py-3 text-center text-[10px] font-extrabold uppercase text-slate-500">
                          Qty Terima
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {receiveTransfer.items
                        .filter(
                          (item) =>
                            Number(item.qty) > Number(item.receivedQty || 0)
                        )
                        .map((item) => {
                          const remaining = Math.max(
                            0,
                            Number(item.qty) - Number(item.receivedQty || 0)
                          );

                          const receiveValue =
                            receiveItems.find((x) => x.itemId === item.id)
                              ?.receivedQty ?? 0;

                          return (
                            <tr key={item.id} className="border-t border-slate-100">
                              <td className="px-5 py-4">
                                <div className="font-bold text-slate-800">
                                  {item.barang.name}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {item.barang.code}
                                </div>
                              </td>

                              <td className="px-3 py-4 text-center font-bold">
                                {formatNumber(item.qty)}
                              </td>

                              <td className="px-3 py-4 text-center font-bold text-emerald-700">
                                {formatNumber(item.receivedQty)}
                              </td>

                              <td className="px-3 py-4 text-center font-bold text-amber-700">
                                {formatNumber(remaining)}
                              </td>

                              <td className="px-5 py-4">
                                <input
                                  type="number"
                                  min="0"
                                  max={remaining}
                                  step="any"
                                  value={receiveValue}
                                  onChange={(e) =>
                                    changeReceiveQty(item.id, e.target.value)
                                  }
                                  className="h-10 w-28 rounded-xl border border-slate-200 bg-slate-50 px-2 text-center text-sm font-extrabold outline-none focus:border-emerald-400 focus:bg-white"
                                />
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                Pastikan jumlah penerimaan sesuai barang fisik. Penerimaan sebagian akan menyisakan qty yang belum diterima.
              </div>
            </div>

            <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-white px-5 py-4">
              <button
                type="button"
                disabled={receivingId !== null}
                onClick={() => {
                  setShowReceive(false);
                  setReceiveTransfer(null);
                  setReceiveItems([]);
                }}
                className="h-11 rounded-xl border border-slate-200 px-5 text-sm font-bold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={receivingId !== null || !canReceiveTransfer(receiveTransfer)}
                onClick={receiveTransferSubmit}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-6 text-sm font-extrabold text-white hover:bg-emerald-800 disabled:bg-slate-400"
              >
                {receivingId !== null ? (
                  <RefreshCw size={16} className="animate-spin" />
                ) : (
                  <CheckCircle2 size={16} />
                )}

                {receivingId !== null
                  ? "Memproses..."
                  : "Konfirmasi Penerimaan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}