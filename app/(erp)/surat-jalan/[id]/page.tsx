
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, BadgeCheck, Building2, CalendarDays, CheckCircle2,
  ChevronRight, Clock3, Copy, Download, FileSpreadsheet, FileText,
  Hash, Info, Loader2, MapPin, Package, PackageCheck, Printer,
  RefreshCw, Send, ShieldCheck, Truck, UserRound, Users, X,
  XCircle, Zap,
} from "lucide-react";
import { useParams, useRouter } from "next/navigation";

import { exportSuratJalanPDF } from "@/lib/exportSuratJalanPdf";
import { exportSuratJalanExcel } from "@/lib/exportSuratJalanExcel";

/* =========================================================
   TYPES
========================================================= */

type Barang = {
  id: number;
  code?: string | null;
  barcode?: string | null;
  name?: string | null;
  unit?: string | null;
  sellingPrice?: number | null;
  purchasePrice?: number | null;
};

type Customer = {
  id: number;
  code?: string | null;
  name?: string | null;
};

type Outlet = {
  id: number;
  code?: string | null;
  name?: string | null;
};

type SuratJalan = {
  id: number;
  number: string;
  driver?: string | null;
  vehicleNumber?: string | null;
  expedition?: string | null;
  receiver?: string | null;
  receiveDate?: string | null;
};

type VoidHistoryEntry = {
  id: number;
  deliveryItemId?: number;
  qty: number;
  reason: string;
  userId?: number | null;
  createdAt?: string | null;
  user?: {
    id?: number;
    username?: string | null;
    fullname?: string | null;
  } | null;
  voidedBy?: {
    id?: number;
    username?: string | null;
    fullname?: string | null;
  } | null;
};

type DeliveryItem = {
  id: number;
  barangId: number;

  // Qty awal dokumen
  qty: number;

  // Qty awal jika dikirim API secara eksplisit
  originalQty?: number | null;

  // Qty yang masih aktif setelah partial void
  activeQty?: number | null;

  // Akumulasi qty yang sudah di-void
  voidedQty?: number | null;

  // Kompatibilitas dengan API lama
  alreadyVoidedQty?: number | null;
  cumulativeVoidedQty?: number | null;
  remainingItemQty?: number | null;

  price?: number | null;
  subtotal?: number | null;
  originalSubtotal?: number | null;
  note?: string | null;

  voided?: boolean;
  voidedAt?: string | null;
  voidedById?: number | null;
  voidReason?: string | null;

  isVoided?: boolean;
  isReceived?: boolean;
  isPartial?: boolean;
  fullyVoided?: boolean;

  voidHistory?: VoidHistoryEntry[];

  barang?: Barang | null;
};

type Delivery = {
  id: number;
  number: string;
  deliveryDate: string;
  status: string;
  remarks?: string | null;
  totalQty?: number | null;
  total?: number | null;
  activeTotal?: number | null;
  totalValue?: number | null;

  customer?: Customer | null;
  outlet?: Outlet | null;
  outletTransfer?: {
    id: number;
    number: string;
    status: string;
  } | null;
  suratJalan?: SuratJalan | null;

  items: DeliveryItem[];

  createdAt?: string | null;
  updatedAt?: string | null;

  releasedAt?: string | null;
  releasedBy?: {
    id?: number;
    username?: string | null;
    fullname?: string | null;
  } | null;

  receivedAt?: string | null;
  receivedBy?: {
    id?: number;
    username?: string | null;
    fullname?: string | null;
  } | null;

  deliveryStatus?: string | null;
};

/* =========================================================
   HELPERS
========================================================= */

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function formatNumber(value: unknown): string {
  return num(value).toLocaleString("id-ID", {
    maximumFractionDigits: 2,
  });
}

function formatCurrency(value: unknown): string {
  return `Rp ${num(value).toLocaleString("id-ID", {
    maximumFractionDigits: 0,
  })}`;
}

function formatDate(value?: string | null): string {
  if (!value) return "-";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function formatDateTime(value?: string | null): string {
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

function getOriginalQty(item: DeliveryItem): number {
  return Math.max(
    0,
    num(item.originalQty ?? item.qty)
  );
}

function getVoidedQty(item: DeliveryItem): number {
  const value =
    item.cumulativeVoidedQty ??
    item.voidedQty ??
    item.alreadyVoidedQty;

  if (value !== undefined && value !== null) {
    return Math.max(0, num(value));
  }

  // Kompatibilitas data lama yang hanya mengenal full void.
  return getItemVoided(item) ? getOriginalQty(item) : 0;
}

function getRemainingQty(item: DeliveryItem): number {
  const original = getOriginalQty(item);
  const voided = getVoidedQty(item);

  const remaining =
    item.remainingItemQty ??
    item.activeQty;

  if (remaining !== undefined && remaining !== null) {
    return Math.max(0, Math.min(original, num(remaining)));
  }

  return Math.max(0, original - voided);
}

function getItemVoided(item: DeliveryItem): boolean {
  return Boolean(
    item.fullyVoided ||
    item.voided ||
    item.isVoided
  );
}

function isFullyVoided(item: DeliveryItem): boolean {
  if (item.fullyVoided !== undefined) {
    return Boolean(item.fullyVoided);
  }

  const original = getOriginalQty(item);
  const remaining = getRemainingQty(item);

  return (
    getItemVoided(item) ||
    (original > 0 && remaining <= 0)
  );
}

function hasVoidHistory(item: DeliveryItem): boolean {
  return (
    getVoidedQty(item) > 0 ||
    Boolean(item.voidHistory?.length) ||
    getItemVoided(item)
  );
}

function getItemStatus(item: DeliveryItem): string {
  if (isFullyVoided(item)) return "VOID";

  if (hasVoidHistory(item)) return "PARTIAL_VOID";

  if (item.isReceived) return "RECEIVED";

  return "ACTIVE";
}

function getStatusLabel(status?: string | null): string {
  const value = String(status || "").toUpperCase();

  switch (value) {
    case "DRAFT": return "Draft";
    case "APPROVED": return "Approved";
    case "RELEASED": return "Dalam Pengiriman";
    case "DELIVERED": return "Diterima";
    case "RECEIVED": return "Diterima";
    case "PARTIAL": return "Diterima Sebagian";
    case "SELESAI": return "Selesai";
    case "CANCELLED": return "Cancelled";
    default: return value || "-";
  }
}

function getStatusConfig(status?: string | null) {
  const value = String(status || "").toUpperCase();

  switch (value) {
    case "DRAFT":
      return {
        label: "DRAFT",
        icon: Clock3,
        wrapper: "border-slate-300 bg-slate-100 text-slate-700",
        dot: "bg-slate-500",
        description: "Dokumen masih berupa draft dan menunggu diproses",
      };

    case "APPROVED":
      return {
        label: "APPROVED",
        icon: BadgeCheck,
        wrapper: "border-violet-200 bg-violet-50 text-violet-700",
        dot: "bg-violet-500",
        description: "Dokumen telah disetujui",
      };

    case "RELEASED":
      return {
        label: "DALAM PENGIRIMAN",
        icon: Send,
        wrapper: "border-sky-200 bg-sky-50 text-sky-700",
        dot: "bg-sky-500",
        description: "Barang telah keluar dari gudang dan sedang dalam perjalanan",
      };

    case "DELIVERED":
    case "RECEIVED":
      return {
        label: "DITERIMA",
        icon: PackageCheck,
        wrapper: "border-emerald-200 bg-emerald-50 text-emerald-700",
        dot: "bg-emerald-500",
        description: "Barang telah diterima oleh outlet",
      };

    case "PARTIAL":
      return {
        label: "DITERIMA SEBAGIAN",
        icon: PackageCheck,
        wrapper: "border-orange-200 bg-orange-50 text-orange-700",
        dot: "bg-orange-500",
        description: "Outlet telah menerima sebagian barang dan masih ada sisa pengiriman",
      };

    case "SELESAI":
      return {
        label: "SELESAI",
        icon: CheckCircle2,
        wrapper: "border-teal-200 bg-teal-50 text-teal-700",
        dot: "bg-teal-500",
        description: "Proses pengiriman selesai",
      };

    case "CANCELLED":
      return {
        label: "CANCELLED",
        icon: XCircle,
        wrapper: "border-red-200 bg-red-50 text-red-700",
        dot: "bg-red-500",
        description: "Dokumen dibatalkan",
      };

    default:
      return {
        label: value || "UNKNOWN",
        icon: Info,
        wrapper: "border-slate-200 bg-slate-50 text-slate-600",
        dot: "bg-slate-400",
        description: "Status dokumen",
      };
  }
}

/* =========================================================
   PAGE
========================================================= */

export default function SuratJalanDetailPage() {
  const params = useParams();
  const router = useRouter();

  const id = String(params?.id ?? "");

  const [data, setData] = useState<Delivery | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  const [voidingItemId, setVoidingItemId] =
    useState<number | null>(null);

  const [selectedVoidItem, setSelectedVoidItem] =
    useState<DeliveryItem | null>(null);

  const [voidQty, setVoidQty] = useState("");
  const [voidReason, setVoidReason] = useState("");

  const [showReleaseModal, setShowReleaseModal] =
    useState(false);

  const [copyingWhatsApp, setCopyingWhatsApp] =
    useState(false);

  /* =======================================================
     LOAD DETAIL
  ======================================================= */

  const load = useCallback(async () => {
    if (!id) return;

    try {
      setLoading(true);

      const res = await fetch(
        `/api/delivery-order/${id}`,
        { cache: "no-store" }
      );

      const json = await res.json().catch(() => ({}));

      if (!res.ok || !json.success) {
        throw new Error(
          json.message ||
          "Gagal mengambil detail Delivery Order."
        );
      }

      setData(json.data);
    } catch (error: any) {
      console.error("LOAD DELIVERY DETAIL ERROR:", error);

      alert(
        error?.message ||
        "Gagal mengambil detail Delivery Order."
      );

      router.push("/surat-jalan");
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  useEffect(() => {
    load();
  }, [load]);

  /* =======================================================
     CALCULATIONS
  ======================================================= */

  // Item yang masih mempunyai qty aktif.
  // Partial void tetap masuk ke daftar item aktif.
  const activeItems = useMemo(() => {
    return (
      data?.items?.filter(
        (item) => getRemainingQty(item) > 0
      ) ?? []
    );
  }, [data]);

  // Semua item yang pernah mengalami void.
  const voidedItems = useMemo(() => {
    return (
      data?.items?.filter(
        (item) => hasVoidHistory(item)
      ) ?? []
    );
  }, [data]);

  const totalQty = useMemo(() => {
    return activeItems.reduce(
      (total, item) =>
        total + getRemainingQty(item),
      0
    );
  }, [activeItems]);

  const totalAllQty = useMemo(() => {
    return (
      data?.items?.reduce(
        (total, item) =>
          total + getOriginalQty(item),
        0
      ) ?? 0
    );
  }, [data]);

  const totalValue = useMemo(() => {
    // Gunakan total aktif dari API agar angka ringkasan, detail item,
    // dan dokumen ekspor selalu berasal dari perhitungan yang sama.
    const apiTotal = data?.activeTotal ?? data?.totalValue;
    if (apiTotal !== undefined && apiTotal !== null && Number.isFinite(Number(apiTotal))) {
      return num(apiTotal);
    }

    return activeItems.reduce(
      (total, item) =>
        total +
        getRemainingQty(item) *
        num(item.price),
      0
    );
  }, [data?.activeTotal, data?.totalValue, activeItems]);

  const voidedQty = useMemo(() => {
    return voidedItems.reduce(
      (total, item) =>
        total + getVoidedQty(item),
      0
    );
  }, [voidedItems]);

  const isDraft = data?.status === "DRAFT";
  const isReleased = ["RELEASED", "PARTIAL", "RECEIVED", "DELIVERED"].includes(
    String(data?.status ?? "").toUpperCase()
  );
  const isReceived = ["RECEIVED", "DELIVERED", "SELESAI"].includes(
    String(data?.status ?? "").toUpperCase()
  );

  const statusConfig = getStatusConfig(data?.status);
  const StatusIcon = statusConfig.icon;

  /* =======================================================
     RELEASE DELIVERY
  ======================================================= */

  async function processDelivery() {
    if (!data || processing) return;

    if (data.status !== "DRAFT") {
      alert("Delivery Order ini sudah diproses.");
      return;
    }

    if (!data.items?.length) {
      alert("Delivery Order tidak memiliki item.");
      return;
    }

    setShowReleaseModal(false);

    try {
      setProcessing(true);

      const res = await fetch(
        `/api/delivery-order/${data.id}/approve`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      const json = await res.json().catch(() => ({}));

      if (!res.ok || !json.success) {
        throw new Error(
          json.message ||
          "Gagal memproses pengiriman."
        );
      }

      alert(
        json.message ||
        "Delivery Order berhasil direlease."
      );

      await load();
    } catch (error: any) {
      console.error("PROCESS DELIVERY ERROR:", error);

      alert(
        error?.message ||
        "Gagal memproses pengiriman."
      );
    } finally {
      setProcessing(false);
    }
  }

  /* =======================================================
     OPEN PARTIAL VOID MODAL
  ======================================================= */

  function openVoidModal(item: DeliveryItem) {
    if (!data || data.status !== "RELEASED") return;

    if (getRemainingQty(item) <= 0) {
      alert("Item ini sudah di-void seluruhnya.");
      return;
    }

    setSelectedVoidItem(item);
    setVoidQty("");
    setVoidReason("");
  }

  function closeVoidModal() {
    if (voidingItemId !== null) return;

    setSelectedVoidItem(null);
    setVoidQty("");
    setVoidReason("");
  }

  /* =======================================================
     PROCESS PARTIAL VOID
  ======================================================= */

  async function processVoidItem() {
    if (!data || !selectedVoidItem) return;

    const item = selectedVoidItem;

    if (
      data.status !== "RELEASED" ||
      voidingItemId !== null
    ) {
      return;
    }

    const remainingQty = getRemainingQty(item);
    const qtyToVoid = Number(voidQty);

    const cleanReason = voidReason.trim();

    if (
      !Number.isFinite(qtyToVoid) ||
      qtyToVoid <= 0
    ) {
      alert("Qty Void harus lebih besar dari 0.");
      return;
    }

    if (qtyToVoid > remainingQty + 0.0000001) {
      alert(
        `Qty Void melebihi sisa qty yang tersedia (${formatNumber(remainingQty)}).`
      );
      return;
    }

    if (cleanReason.length < 3) {
      alert("Alasan Void wajib diisi minimal 3 karakter.");
      return;
    }

    const itemName = item.barang?.name || "barang";

    const confirmed = window.confirm(
      `Konfirmasi Partial Void\n\n` +
      `Barang: ${itemName}\n` +
      `Qty awal: ${formatNumber(getOriginalQty(item))}\n` +
      `Sudah di-void: ${formatNumber(getVoidedQty(item))}\n` +
      `Sisa sebelum void: ${formatNumber(remainingQty)}\n` +
      `Qty yang di-void sekarang: ${formatNumber(qtyToVoid)}\n` +
      `Sisa setelah void: ${formatNumber(remainingQty - qtyToVoid)}\n\n` +
      `Alasan: ${cleanReason}\n\n` +
      `Lanjutkan proses Void?`
    );

    if (!confirmed) return;

    try {
      setVoidingItemId(item.id);

      const res = await fetch(
        `/api/delivery/${data.id}/items/${item.id}/void`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            qty: qtyToVoid,
            reason: cleanReason,
          }),
        }
      );

      const json = await res.json().catch(() => ({}));

      if (!res.ok || !json.success) {
        throw new Error(
          json.message ||
          "Gagal melakukan Partial Void."
        );
      }

      setSelectedVoidItem(null);
      setVoidQty("");
      setVoidReason("");

      alert(
        json.message ||
        `Berhasil melakukan Void sebanyak ${formatNumber(qtyToVoid)}.`
      );

      // Ambil data terbaru dari backend agar seluruh
      // perhitungan dan histori mengikuti database.
      await load();
    } catch (error: any) {
      console.error("PARTIAL VOID ERROR:", error);

      alert(
        error?.message ||
        "Gagal melakukan Partial Void."
      );
    } finally {
      setVoidingItemId(null);
    }
  }

  /* =======================================================
     WHATSAPP
  ======================================================= */

  function buildWhatsAppMessage() {
    if (!data) return "";

    const suratJalanNumber =
      data.suratJalan?.number || data.number;

    const destination =
      data.outlet?.name ||
      data.customer?.name ||
      "-";

    const destinationCode =
      data.outlet?.code ||
      data.customer?.code ||
      "";

    const status = getStatusLabel(data.status);

    const lines: string[] = [];

    lines.push("🏢 *PT. MITRA GARAM BOGATAMA*");
    lines.push("━━━━━━━━━━━━━━━━━━━━");
    lines.push("");
    lines.push("> 🚚 *SURAT JALAN PENGIRIMAN*");
    lines.push("");
    lines.push(`No. Surat Jalan : *${suratJalanNumber}*`);
    lines.push(`Delivery Order  : *${data.number}*`);
    lines.push(`Tanggal         : *${formatDate(data.deliveryDate)}*`);
    lines.push(`Tujuan          : *${destination}*`);

    if (destinationCode) {
      lines.push(`Kode Outlet     : *${destinationCode}*`);
    }

    lines.push("");
    lines.push("> 📦 *DETAIL BARANG*");
    lines.push("━━━━━━━━━━━━━━━━━━━━");

    if (activeItems.length === 0) {
      lines.push("Tidak terdapat barang aktif.");
    } else {
      activeItems.forEach((item, index) => {
        lines.push(
          `${String(index + 1).padStart(2, "0")}. *${item.barang?.name || "-"}* — *${formatNumber(getRemainingQty(item))} ${item.barang?.unit || "unit"}*`
        );
      });
    }

    lines.push("");
    lines.push("> 💰 *RINGKASAN TRANSAKSI*");
    lines.push("━━━━━━━━━━━━━━━━━━━━");
    lines.push(`Jenis Barang    : *${activeItems.length} jenis*`);
    lines.push(`Total Quantity  : *${formatNumber(totalQty)}*`);
    lines.push(`Total Void      : *${formatNumber(voidedQty)}*`);
    lines.push(`Grand Total     : *${formatCurrency(totalValue)}*`);
    lines.push(`Status          : *${status}*`);
    lines.push("");
    lines.push("━━━━━━━━━━━━━━━━━━━━");
    lines.push("");
    lines.push("_Mohon dilakukan pengecekan jumlah dan kondisi barang pada saat penerimaan._");
    lines.push("");
    lines.push("_Terima kasih_ atas kerjasamanya.");
    lines.push("");
    lines.push("🏢 *PT. MITRA GARAM BOGATAMA*");
    lines.push("_Referensi transaksi resmi MGB Inventory._");

    return lines.join("\n");
  }

  async function copyWhatsAppMessage() {
    const message = buildWhatsAppMessage();

    if (!message) {
      alert("Isi pesan WhatsApp tidak tersedia.");
      return;
    }

    try {
      setCopyingWhatsApp(true);

      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        window.isSecureContext
      ) {
        await navigator.clipboard.writeText(message);
      } else {
        const textarea = document.createElement("textarea");

        textarea.value = message;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.left = "-9999px";
        textarea.style.top = "0";
        textarea.style.opacity = "0";

        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();

        const copied = document.execCommand("copy");
        textarea.remove();

        if (!copied) {
          throw new Error(
            "Browser tidak mengizinkan penyalinan otomatis."
          );
        }
      }
    } catch (error) {
      console.error("COPY WHATSAPP MESSAGE ERROR:", error);

      alert(
        "Gagal menyalin pesan WhatsApp. Silakan coba lagi atau salin secara manual."
      );
    } finally {
      setCopyingWhatsApp(false);
    }
  }

  function shareWhatsApp() {
    const message = buildWhatsAppMessage();

    const url =
      `https://web.whatsapp.com/send?text=${encodeURIComponent(message)}`;

    window.open(url, "_blank", "noopener,noreferrer");
  }

  /* =======================================================
     PRINT
  ======================================================= */

  function printSuratJalan() {
    if (!data) return;

    window.open(
      `/surat-jalan/print?id=${data.id}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  /* =======================================================
     EXPORT PDF
  ======================================================= */

  function handleExportPDF() {
    if (!data) return;

    try {
      exportSuratJalanPDF(data);
    } catch (error) {
      console.error("EXPORT PDF ERROR:", error);
      alert("Gagal membuat PDF Surat Jalan.");
    }
  }

  /* =======================================================
     EXPORT EXCEL
  ======================================================= */

  function handleExportExcel() {
    if (!data) return;

    try {
      exportSuratJalanExcel(data);
    } catch (error) {
      console.error("EXPORT EXCEL ERROR:", error);
      alert("Gagal membuat Excel Surat Jalan.");
    }
  }

  /* =======================================================
     LOADING
  ======================================================= */

  if (loading) {
    return (
      <div className="min-h-full bg-[var(--erp-panel-tone-f7f6f7)]">
        <div className="mx-auto max-w-[1500px] p-5 md:p-8">
          <div className="mb-6 h-6 w-28 animate-pulse rounded-lg bg-slate-200" />

          <div className="overflow-hidden rounded-[28px] border border-[var(--erp-tone-e2dfe5)] bg-card shadow-[0_20px_60px_rgba(31,61,49,0.07)]">
            <div className="h-56 animate-pulse bg-gradient-to-br from-[var(--erp-tone-e3e0e6)] via-[var(--erp-tone-efedf0)] to-white" />

            <div className="space-y-5 p-7">
              <div className="h-7 w-72 animate-pulse rounded-lg bg-slate-200" />
              <div className="h-4 w-96 max-w-full animate-pulse rounded-lg bg-slate-100" />

              <div className="grid gap-4 md:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="h-28 animate-pulse rounded-2xl bg-slate-100" />
                ))}
              </div>
            </div>
          </div>

          <div className="flex min-h-[220px] items-center justify-center">
            <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
              <RefreshCw className="h-5 w-5 animate-spin text-[var(--erp-legacy-7a4e73)]" />
              Memuat detail Surat Jalan...
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* =======================================================
     DATA NOT FOUND
  ======================================================= */

  if (!data) {
    return (
      <div className="flex min-h-[500px] items-center justify-center bg-[var(--erp-panel-tone-f7f6f7)] p-6">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-card shadow-sm">
            <FileText className="h-7 w-7 text-slate-400" />
          </div>

          <h2 className="text-lg font-bold text-slate-800">
            Dokumen tidak ditemukan
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Delivery Order yang diminta tidak tersedia.
          </p>

          <button
            type="button"
            onClick={() => router.push("/surat-jalan")}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[var(--erp-tone-3a2e43)] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-[var(--erp-arb-3a2e43)]/15 transition hover:-translate-y-0.5 hover:bg-[var(--erp-tone-2f2537)]"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Surat Jalan
          </button>
        </div>
      </div>
    );
  }

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div className="min-h-full bg-[var(--erp-panel-tone-f4f3f4)]">
      <div className="mx-auto max-w-[1720px] p-4 md:p-6 2xl:px-9 2xl:py-8">

        {/* TOP NAV */}

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => router.push("/surat-jalan")}
            className="group inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-dfdce2)] bg-card px-4 py-2.5 text-sm font-semibold text-[var(--erp-arb-473b50)] shadow-sm transition hover:-translate-y-0.5 hover:border-[#BFD3CA] hover:bg-[#FCFCFC]"
          >
            <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
            Surat Jalan
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={load}
              disabled={loading}
              title="Refresh"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--erp-tone-dfdce2)] bg-card text-[var(--erp-legacy-7a4e73)] shadow-sm transition hover:bg-[var(--erp-panel-tone-f8f7f8)] disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>

            <div className="hidden h-5 w-px bg-[var(--erp-panel-tone-e2dfe5)] md:block" />

            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
              Delivery Management
            </span>
          </div>
        </div>

        {/* DOCUMENT COMMAND CENTER */}
        <section className="mb-6 overflow-hidden rounded-[26px] border border-[var(--erp-tone-2d2136)] bg-[var(--erp-tone-201827)] text-white shadow-[0_24px_70px_rgba(16,47,38,0.18)]">
          <div className="grid lg:grid-cols-[minmax(0,1fr)_330px]">
            <div className="relative overflow-hidden px-6 py-7 md:px-9 md:py-9">
              <div className="pointer-events-none absolute -right-24 -top-32 h-96 w-96 rounded-full border-[48px] border-white/[0.035]" />
              <div className="pointer-events-none absolute bottom-[-120px] left-[38%] h-64 w-64 rounded-full bg-emerald-300/10 blur-3xl" />
              <div className="relative">
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-emerald-200/75">
                  <span className="inline-flex items-center gap-2"><FileText className="h-3.5 w-3.5" /> MGB / LOGISTICS</span>
                  <span className="h-1 w-1 rounded-full bg-emerald-200/50" />
                  <span>Shipment document</span>
                </div>
                <div className="mt-7 flex flex-wrap items-end gap-x-4 gap-y-3">
                  <div className="min-w-0">
                    <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-100/55">Nomor surat jalan</div>
                    <h1 className="break-all text-3xl font-black leading-none tracking-[-0.04em] md:text-4xl xl:text-[46px]">
                      {data.suratJalan?.number || data.number}
                    </h1>
                  </div>
                  <div className={`mb-0.5 inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-extrabold ${statusConfig.wrapper}`}>
                    <span className={`h-2 w-2 rounded-full ${statusConfig.dot}`} />
                    <StatusIcon className="h-4 w-4" />
                    {statusConfig.label}
                  </div>
                </div>
                <p className="mt-5 max-w-2xl text-sm leading-6 text-emerald-50/65">{statusConfig.description}. Dokumen ini menjadi referensi utama proses pengeluaran barang dari gudang pusat menuju tujuan pengiriman.</p>
                <div className="mt-7 grid max-w-2xl grid-cols-1 gap-4 border-t border-white/10 pt-5 sm:grid-cols-3">
                  <div><div className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-emerald-100/45">Delivery order</div><div className="mt-1.5 break-all text-sm font-bold text-white">{data.number}</div></div>
                  <div><div className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-emerald-100/45">Tanggal pengiriman</div><div className="mt-1.5 text-sm font-bold text-white">{formatDate(data.deliveryDate)}</div></div>
                  <div><div className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-emerald-100/45">Tujuan</div><div className="mt-1.5 truncate text-sm font-bold text-white">{data.outlet?.name || data.customer?.name || "-"}</div></div>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between border-t border-white/10 bg-[var(--erp-tone-2b2034)] p-5 md:p-6 lg:border-l lg:border-t-0">
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-100/55">Document actions</div>
                <div className="mt-1 text-lg font-black text-white">Kelola dokumen</div>
                <p className="mt-1 text-xs leading-5 text-emerald-50/55">Akses cepat untuk proses dan distribusi dokumen.</p>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-2">
                {isDraft && <button type="button" onClick={() => setShowReleaseModal(true)} disabled={processing} className="col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-300 px-4 py-3.5 text-sm font-black text-[var(--erp-arb-241b2b)] shadow-lg shadow-black/10 transition hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-60">{processing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{processing ? "Memproses..." : "Proses Pengiriman"}</button>}
                <button type="button" onClick={printSuratJalan} className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-3 text-xs font-bold text-white transition hover:bg-white/10"><Printer className="h-4 w-4" /> Print</button>
                <button type="button" onClick={copyWhatsAppMessage} disabled={copyingWhatsApp} className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-3 text-xs font-bold text-white transition hover:bg-white/10 disabled:opacity-50">{copyingWhatsApp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />}{copyingWhatsApp ? "Menyalin" : "Salin"}</button>
                <button type="button" onClick={shareWhatsApp} className="col-span-2 inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200/20 bg-emerald-200/10 px-3 py-3 text-xs font-bold text-emerald-100 transition hover:bg-emerald-200/15"><Send className="h-4 w-4" /> Bagikan melalui WhatsApp</button>
              </div>
              <button type="button" onClick={load} disabled={loading} className="mt-4 inline-flex items-center justify-center gap-2 self-start text-xs font-semibold text-emerald-100/60 transition hover:text-white disabled:opacity-40"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Perbarui data</button>
            </div>
          </div>
          <div className="grid gap-3 border-t border-white/10 bg-[var(--erp-tone-1b1421)]/70 px-5 py-4 md:grid-cols-[180px_minmax(0,1fr)] md:items-center md:px-8">
            <div><div className="text-[9px] font-black uppercase tracking-[0.18em] text-emerald-100/45">Workflow status</div><div className="mt-1 text-sm font-bold text-white">Progress pengiriman</div></div>
            <div className="grid grid-cols-3 gap-2">
              <div className={`rounded-xl border px-3 py-2.5 transition ${data.status === "DRAFT" ? "border-slate-300/60 bg-slate-400/15 ring-1 ring-slate-300/20" : "border-white/10 bg-white/[0.035]"}`}><div className="flex items-center gap-2"><span className={`flex h-7 w-7 items-center justify-center rounded-lg ${data.status === "DRAFT" ? "bg-slate-300/20 text-slate-200" : "bg-white/5 text-slate-400"}`}><FileText className="h-4 w-4"/></span><span className="text-xs font-bold text-white">Draft</span></div><div className="mt-2 text-[9px] text-emerald-100/55">{data.status === "DRAFT" ? "Status saat ini" : "Dokumen dibuat"}</div></div>
              <div className={`rounded-xl border px-3 py-2.5 transition ${isReleased ? "border-sky-300/60 bg-sky-400/15 ring-1 ring-sky-300/20" : "border-white/10 bg-white/[0.035]"}`}><div className="flex items-center gap-2"><span className={`flex h-7 w-7 items-center justify-center rounded-lg ${isReleased ? "bg-sky-300/20 text-sky-200" : "bg-white/5 text-slate-400"}`}><Send className="h-4 w-4"/></span><span className="text-xs font-bold text-white">Released</span></div><div className="mt-2 text-[9px] text-emerald-100/55">{isReleased ? "Barang dalam proses" : "Menunggu proses"}</div></div>
              <div className={`rounded-xl border px-3 py-2.5 transition ${isReceived ? "border-emerald-300/60 bg-emerald-400/15 ring-1 ring-emerald-300/20" : data.status === "PARTIAL" ? "border-orange-300/60 bg-orange-400/15 ring-1 ring-orange-300/20" : "border-white/10 bg-white/[0.035]"}`}><div className="flex items-center gap-2"><span className={`flex h-7 w-7 items-center justify-center rounded-lg ${isReceived ? "bg-emerald-300/20 text-emerald-200" : data.status === "PARTIAL" ? "bg-orange-300/20 text-orange-200" : "bg-white/5 text-slate-400"}`}><PackageCheck className="h-4 w-4"/></span><span className="text-xs font-bold text-white">Received</span></div><div className="mt-2 text-[9px] text-emerald-100/55">{isReceived ? "Sudah diterima" : data.status === "PARTIAL" ? "Diterima sebagian" : "Menunggu outlet"}</div></div>
            </div>
          </div>
        </section>

        {/* SUMMARY CARDS */}

        <section className="mb-6 grid overflow-hidden rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card shadow-sm grid-cols-2 xl:grid-cols-4 divide-x divide-y xl:divide-y-0 divide-[var(--erp-arb-eceaed)]">
          <SummaryCard
            icon={<Package className="h-5 w-5" />}
            label="Jenis Barang Aktif"
            value={formatNumber(activeItems.length)}
            tag="Items"
          />

          <SummaryCard
            icon={<BoxesIcon />}
            label="Total Quantity Aktif"
            value={formatNumber(totalQty)}
            tag="Qty"
          />

          <SummaryCard
            icon={<Hash className="h-5 w-5" />}
            label="Nilai Barang Aktif"
            value={formatCurrency(totalValue)}
            tag="Value"
          />

          <SummaryCard
            icon={<XCircle className="h-5 w-5" />}
            label="Qty Item Di-void"
            value={formatNumber(voidedQty)}
            tag="Void"
            danger
          />
        </section>

        {/* MAIN GRID */}

        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_370px]">
          <div className="min-w-0 space-y-6">

            {/* DOCUMENT INFO */}

            <section className="overflow-hidden rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card shadow-sm">
              <div className="border-b border-[var(--erp-tone-eceaed)] px-5 py-5 md:px-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#78938A]">
                      Document Overview
                    </div>
                    <h2 className="mt-1 text-lg font-black text-[var(--erp-arb-281d30)]">
                      Informasi Pengiriman
                    </h2>
                  </div>

                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                    <Truck className="h-5 w-5" />
                  </div>
                </div>
              </div>

              <div className="grid gap-px bg-[var(--erp-panel-tone-eceaed)] sm:grid-cols-2 2xl:grid-cols-4">
                <InfoCell icon={<FileText className="h-4 w-4" />} label="Delivery Order" value={data.number} />
                <InfoCell icon={<CalendarDays className="h-4 w-4" />} label="Tanggal Pengiriman" value={formatDate(data.deliveryDate)} />
                <InfoCell icon={<Building2 className="h-4 w-4" />} label="Tujuan Outlet" value={data.outlet?.name || "-"} secondary={data.outlet?.code || undefined} />
                <InfoCell icon={<Users className="h-4 w-4" />} label="Customer" value={data.customer?.name || "-"} secondary={data.customer?.code || undefined} />
                <InfoCell icon={<Truck className="h-4 w-4" />} label="Nomor Surat Jalan" value={data.suratJalan?.number || "-"} />
                <InfoCell icon={<UserRound className="h-4 w-4" />} label="Driver" value={data.suratJalan?.driver || "-"} />
                <InfoCell icon={<Truck className="h-4 w-4" />} label="Kendaraan" value={data.suratJalan?.vehicleNumber || "-"} />
                <InfoCell icon={<Send className="h-4 w-4" />} label="Ekspedisi" value={data.suratJalan?.expedition || "-"} />
              </div>
            </section>

  

            {/* ITEM TABLE */}

            <section className="overflow-hidden rounded-[26px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_12px_35px_rgba(35,70,55,0.05)]">
              <div className="flex flex-col gap-4 border-b border-[var(--erp-tone-eceaed)] px-5 py-5 md:flex-row md:items-center md:justify-between md:px-6">
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#78938A]">
                    Shipment Items
                  </div>
                  <h2 className="mt-1 text-lg font-black text-[var(--erp-arb-281d30)]">
                    Detail Barang
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-faf9fa)] px-3 py-1.5 text-xs font-bold text-[var(--erp-legacy-7a4e73)]">
                    <Package className="h-3.5 w-3.5" />
                    {formatNumber(activeItems.length)} item aktif
                  </span>

                  {voidedItems.length > 0 && (
                    <span className="inline-flex items-center gap-2 rounded-full border border-red-100 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600">
                      <XCircle className="h-3.5 w-3.5" />
                      {formatNumber(voidedItems.length)} item pernah void
                    </span>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] table-auto border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--erp-tone-e8e6ea)] bg-[var(--erp-panel-tone-f9f8fa)]">
                      <th className="w-14 px-5 py-4 text-center text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#78938A]">No</th>
                      <th className="min-w-[340px] px-5 py-4 text-left text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#78938A]">Barang</th>
                      <th className="w-28 px-4 py-4 text-right text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#78938A]">Qty Awal</th>
                      <th className="w-28 px-4 py-4 text-right text-[10px] font-extrabold uppercase tracking-[0.14em] text-red-500">Qty Void</th>
                      <th className="w-28 px-4 py-4 text-right text-[10px] font-extrabold uppercase tracking-[0.14em] text-[var(--erp-legacy-7a4e73)]">Sisa Qty</th>
                      <th className="w-36 px-4 py-4 text-right text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#78938A]">Harga</th>
                      <th className="w-40 px-4 py-4 text-right text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#78938A]">Subtotal</th>
                      <th className="w-36 px-4 py-4 text-center text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#78938A]">Status</th>
                      {isReleased && (
                        <th className="w-28 px-4 py-4 text-center text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#78938A]">Action</th>
                      )}
                    </tr>
                  </thead>

                  <tbody>
                    {data.items.length === 0 ? (
                      <tr>
                        <td colSpan={isReleased ? 9 : 8} className="px-6 py-16 text-center">
                          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-f3f2f4)] text-slate-400">
                            <Package className="h-6 w-6" />
                          </div>
                          <div className="mt-3 text-sm font-bold text-slate-600">
                            Belum ada barang
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            Delivery Order tidak memiliki detail item.
                          </div>
                        </td>
                      </tr>
                    ) : (
                      data.items.map((item, index) => {
                        const originalQty = getOriginalQty(item);
                        const itemVoidedQty = getVoidedQty(item);
                        const remainingQty = getRemainingQty(item);
                        const price = num(item.price);
                        const subtotal = remainingQty * price;
                        const fullyVoided = isFullyVoided(item);
                        const itemStatus = getItemStatus(item);
                        const isVoiding = voidingItemId === item.id;

                        return (
                          <tr
                            key={item.id}
                            className={`border-b border-[var(--erp-tone-f0eef1)] transition last:border-b-0 ${
                              fullyVoided
                                ? "bg-red-50/40"
                                : itemVoidedQty > 0
                                  ? "bg-amber-50/20"
                                  : "hover:bg-[#FBFBFB]"
                            }`}
                          >
                            <td className="px-5 py-5 text-center align-top">
                              <span className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold ${
                                fullyVoided
                                  ? "bg-red-100 text-red-500"
                                  : "bg-[var(--erp-panel-tone-f3f1f4)] text-[var(--erp-legacy-7a4e73)]"
                              }`}>
                                {index + 1}
                              </span>
                            </td>

                            <td className="px-5 py-5 align-top">
                              <div className={fullyVoided ? "opacity-60" : ""}>
                                <div className="flex items-start gap-3">
                                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                                    <Package className="h-4 w-4" />
                                  </div>

                                  <div className="min-w-0 flex-1">
                                    <div className={`break-words leading-6 font-bold ${
                                      fullyVoided
                                        ? "text-slate-500 line-through"
                                        : "text-[var(--erp-arb-281d30)]"
                                    }`}>
                                      {item.barang?.name || "-"}
                                    </div>

                                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                                      <span className="font-semibold">
                                        {item.barang?.code || "-"}
                                      </span>

                                      {item.barang?.barcode && (
                                        <>
                                          <span>•</span>
                                          <span>{item.barang.barcode}</span>
                                        </>
                                      )}
                                    </div>

                                    {item.note && (
                                      <div className="mt-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs leading-5 text-slate-500">
                                        {item.note}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-5 text-right align-top">
                              <div className="font-black text-[var(--erp-arb-3a2e43)]">
                                {formatNumber(originalQty)}
                              </div>
                              <div className="mt-1 text-xs text-slate-400">
                                {item.barang?.unit || "unit"}
                              </div>
                            </td>

                            <td className="px-4 py-5 text-right align-top">
                              <div className={`font-black ${
                                itemVoidedQty > 0
                                  ? "text-red-600"
                                  : "text-slate-300"
                              }`}>
                                {formatNumber(itemVoidedQty)}
                              </div>
                              <div className="mt-1 text-xs text-slate-400">
                                {item.barang?.unit || "unit"}
                              </div>
                            </td>

                            <td className="px-4 py-5 text-right align-top">
                              <div className={`font-black ${
                                remainingQty > 0
                                  ? "text-[var(--erp-arb-3a2e43)]"
                                  : "text-red-500"
                              }`}>
                                {formatNumber(remainingQty)}
                              </div>
                              <div className="mt-1 text-xs text-slate-400">
                                {item.barang?.unit || "unit"}
                              </div>
                            </td>

                            <td className="px-4 py-5 text-right align-top">
                              <div className="font-semibold text-slate-600">
                                {formatCurrency(price)}
                              </div>
                            </td>

                            <td className="px-4 py-5 text-right align-top">
                              <div className="font-black text-[var(--erp-arb-281d30)]">
                                {formatCurrency(subtotal)}
                              </div>
                              {itemVoidedQty > 0 && (
                                <div className="mt-1 text-[10px] text-slate-400">
                                  Setelah void
                                </div>
                              )}
                            </td>

                            <td className="px-4 py-5 text-center align-top">
                              {fullyVoided ? (
                                <StatusBadge type="void">
                                  <XCircle className="h-3.5 w-3.5" />
                                  VOID
                                </StatusBadge>
                              ) : itemVoidedQty > 0 ? (
                                <StatusBadge type="partial">
                                  <Info className="h-3.5 w-3.5" />
                                  PARTIAL
                                </StatusBadge>
                              ) : item.isReceived ? (
                                <StatusBadge type="received">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  RECEIVED
                                </StatusBadge>
                              ) : (
                                <StatusBadge type="active">
                                  <Send className="h-3.5 w-3.5" />
                                  AKTIF
                                </StatusBadge>
                              )}
                            </td>

                            {isReleased && (
                              <td className="px-4 py-5 text-center align-top">
                                {!fullyVoided && remainingQty > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => openVoidModal(item)}
                                    disabled={isVoiding || processing}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-100 bg-card px-3 py-2 text-xs font-bold text-red-600 shadow-sm transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    {isVoiding ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <XCircle className="h-3.5 w-3.5" />
                                    )}
                                    {isVoiding ? "..." : "Void"}
                                  </button>
                                )}

                                {fullyVoided && (
                                  <span className="text-[10px] font-bold text-red-400">
                                    Selesai
                                  </span>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-[var(--erp-tone-eae8ec)] bg-[#FBFBFB] px-5 py-4 md:px-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-xs text-slate-400">
                    Qty awal dokumen:{" "}
                    <strong className="text-slate-600">
                      {formatNumber(totalAllQty)}
                    </strong>
                    {" "}qty
                  </div>

                  <div className="flex flex-wrap items-center gap-5">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        Qty Aktif
                      </div>
                      <div className="mt-0.5 text-lg font-black text-[var(--erp-arb-3a2e43)]">
                        {formatNumber(totalQty)}
                      </div>
                    </div>

                    <div className="h-9 w-px bg-slate-200" />

                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wide text-red-400">
                        Qty Void
                      </div>
                      <div className="mt-0.5 text-lg font-black text-red-600">
                        {formatNumber(voidedQty)}
                      </div>
                    </div>

                    <div className="h-9 w-px bg-slate-200" />

                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        Nilai Aktif
                      </div>
                      <div className="mt-0.5 text-lg font-black text-[var(--erp-arb-3a2e43)]">
                        {formatCurrency(totalValue)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* REMARKS */}

            {data.remarks && (
              <section className="rounded-[26px] border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-[0_12px_35px_rgba(35,70,55,0.05)] md:p-6">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                    <FileText className="h-5 w-5" />
                  </div>

                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#78938A]">
                      Remarks
                    </div>
                    <h2 className="mt-1 text-base font-black text-[var(--erp-arb-281d30)]">
                      Keterangan Pengiriman
                    </h2>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-500">
                      {data.remarks}
                    </p>
                  </div>
                </div>
              </section>
            )}

            {/* VOID HISTORY */}

            {voidedItems.length > 0 && (
              <section className="overflow-hidden rounded-[26px] border border-red-100 bg-card shadow-[0_12px_35px_rgba(127,29,29,0.04)]">
                <div className="border-b border-red-100 bg-red-50/60 px-5 py-5 md:px-6">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-600">
                      <XCircle className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-red-400">
                        Adjustment History
                      </div>
                      <h2 className="mt-1 text-base font-black text-red-800">
                        Riwayat Void Item
                      </h2>
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-red-50">
                  {voidedItems.map((item) => {
                    const history = item.voidHistory || [];

                    return (
                      <div key={item.id} className="px-5 py-5 md:px-6">
                        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div>
                            <div className="font-bold text-slate-700">
                              {item.barang?.name || "-"}
                            </div>
                            <div className="mt-1 text-xs text-slate-400">
                              {item.barang?.code || "-"}
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <HistoryMetric
                              label="Qty Awal"
                              value={formatNumber(getOriginalQty(item))}
                            />
                            <HistoryMetric
                              label="Total Void"
                              value={formatNumber(getVoidedQty(item))}
                              danger
                            />
                            <HistoryMetric
                              label="Sisa"
                              value={formatNumber(getRemainingQty(item))}
                            />
                          </div>
                        </div>

                        {history.length > 0 ? (
                          <div className="space-y-3">
                            {history.map((entry, historyIndex) => {
                              const actor =
                                entry.user?.fullname ||
                                entry.user?.username ||
                                entry.voidedBy?.fullname ||
                                entry.voidedBy?.username ||
                                "Pengguna";

                              return (
                                <div
                                  key={entry.id ?? historyIndex}
                                  className="relative rounded-xl border border-red-100 bg-red-50/50 p-4"
                                >
                                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="inline-flex rounded-lg bg-red-100 px-2.5 py-1 text-xs font-black text-red-700">
                                          -{formatNumber(entry.qty)} {item.barang?.unit || "unit"}
                                        </span>
                                        <span className="text-[10px] font-bold uppercase tracking-wide text-red-400">
                                          Void #{historyIndex + 1}
                                        </span>
                                      </div>

                                      <div className="mt-3 text-xs font-bold text-red-700">
                                        Alasan Void
                                      </div>
                                      <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-red-600/90">
                                        {entry.reason || "Tidak ada alasan."}
                                      </p>
                                    </div>

                                    <div className="shrink-0 text-left sm:text-right">
                                      <div className="text-xs font-bold text-slate-600">
                                        {actor}
                                      </div>
                                      <div className="mt-1 text-[10px] text-slate-400">
                                        {formatDateTime(entry.createdAt)}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3">
                            <div className="text-xs font-bold text-red-700">
                              Riwayat Void
                            </div>
                            <div className="mt-1 text-xs leading-5 text-red-600/80">
                              {item.voidReason || "Tidak ada alasan void."}
                            </div>
                            {item.voidedAt && (
                              <div className="mt-1 text-[10px] text-red-500/70">
                                {formatDateTime(item.voidedAt)}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          <aside className="min-w-0 space-y-4 xl:sticky xl:top-5">
            <div className="mb-1 flex items-center justify-between px-1">
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.18em] text-[#78938A]">Operational panel</div>
                <div className="mt-1 text-sm font-black text-[var(--erp-arb-281d30)]">Ringkasan operasional</div>
              </div>
              <span className="rounded-full bg-[var(--erp-panel-tone-efedf0)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--erp-legacy-7a4e73)]">LIVE DATA</span>
            </div>
                      {/* SUMMARY PANELS — moved above the item detail */}

          {/* QUICK INFORMATION PANELS */}

          <div className="grid min-w-0 gap-4">

            {/* DESTINATION */}

            <section className="overflow-hidden rounded-[26px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_12px_35px_rgba(35,70,55,0.05)]">
              <div className="relative overflow-hidden bg-[var(--erp-tone-3a2e43)] px-5 py-6">
                <div className="absolute -right-12 -top-20 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
                <div className="relative">
                  <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#BFD8CE]">
                    <MapPin className="h-3.5 w-3.5" />
                    Destination
                  </div>
                  <div className="mt-3 text-xl font-black text-white">
                    {data.outlet?.name || data.customer?.name || "Tujuan Pengiriman"}
                  </div>
                  {data.outlet?.code && (
                    <div className="mt-1 text-sm font-medium text-[var(--erp-arb-d3cdd7)]">
                      {data.outlet.code}
                    </div>
                  )}
                </div>
              </div>

              <div className="p-5">
                <div className="space-y-4">
                  <SidebarRow icon={<Building2 className="h-4 w-4" />} label="Outlet" value={data.outlet?.name || "-"} />
                  <SidebarRow icon={<Users className="h-4 w-4" />} label="Customer" value={data.customer?.name || "-"} />
                  <SidebarRow icon={<CalendarDays className="h-4 w-4" />} label="Tanggal" value={formatDate(data.deliveryDate)} />
                </div>
              </div>
            </section>

            {/* STOCK IMPACT */}

            <section className="rounded-[26px] border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-[0_12px_35px_rgba(35,70,55,0.05)]">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#78938A]">
                    Stock Flow
                  </div>
                  <h3 className="mt-1 text-base font-black text-[var(--erp-arb-281d30)]">
                    Dampak Transaksi
                  </h3>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                  <Zap className="h-5 w-5" />
                </div>
              </div>

              <div className="mt-5 space-y-1">
                <FlowStep number="01" title="Gudang Pusat" description="Stock utama" active />
                <div className="ml-[18px] h-5 w-px bg-[var(--erp-panel-tone-e2dfe5)]" />
                <FlowStep number="02" title="Release" description={isReleased ? "Stock sudah keluar" : "Menunggu proses"} active={isReleased} />
                <div className="ml-[18px] h-5 w-px bg-[var(--erp-panel-tone-e2dfe5)]" />
                <FlowStep
                  number="03"
                  title="Outlet Transfer"
                  description={
                    data.outletTransfer?.status === "RECEIVED"
                      ? "Transfer diterima"
                      : data.outletTransfer?.status === "PARTIAL"
                        ? "Diterima sebagian"
                        : isReleased
                          ? "Transfer SENT"
                          : "Belum dibuat"
                  }
                  active={isReleased}
                />
                <div className="ml-[18px] h-5 w-px bg-[var(--erp-panel-tone-e2dfe5)]" />
                <FlowStep
                  number="04"
                  title="Penerimaan"
                  description={isReceived ? "Barang diterima" : data.status === "PARTIAL" ? "Diterima sebagian" : "Menunggu outlet"}
                  active={isReceived || data.status === "PARTIAL"}
                />
              </div>
            </section>

            {/* RECEIVING INFO */}

            <section className="rounded-[26px] border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-[0_12px_35px_rgba(35,70,55,0.05)]">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                  <PackageCheck className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#78938A]">
                    Receiving
                  </div>
                  <h3 className="mt-1 text-base font-black text-[var(--erp-arb-281d30)]">
                    Informasi Penerimaan
                  </h3>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <SidebarRow icon={<CheckCircle2 className="h-4 w-4" />} label="Status" value={data.deliveryStatus || getStatusLabel(data.status)} />
                <SidebarRow
                  icon={<CalendarDays className="h-4 w-4" />}
                  label="Tanggal Terima"
                  value={
                    data.receivedAt
                      ? formatDateTime(data.receivedAt)
                      : data.suratJalan?.receiveDate
                        ? formatDateTime(data.suratJalan.receiveDate)
                        : "Belum diterima"
                  }
                />
                <SidebarRow
                  icon={<UserRound className="h-4 w-4" />}
                  label="Diterima Oleh"
                  value={
                    data.receivedBy?.fullname ||
                    data.receivedBy?.username ||
                    data.suratJalan?.receiver ||
                    "Belum ada"
                  }
                />
              </div>
            </section>

            {/* EXPORT */}

            <section className="rounded-[26px] border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-[0_12px_35px_rgba(35,70,55,0.05)]">
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#78938A]">
                  Document Tools
                </div>
                <h3 className="mt-1 text-base font-black text-[var(--erp-arb-281d30)]">
                  Export Dokumen
                </h3>
              </div>

              <div className="mt-4 grid gap-2">
                <button
                  type="button"
                  onClick={handleExportPDF}
                  className="group flex items-center justify-between rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-[#FBFBFB] px-3.5 py-3 text-left transition hover:border-[#C5DAD0] hover:bg-[var(--erp-panel-tone-f7f5f8)]"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-500">
                      <FileText className="h-4 w-4" />
                    </span>
                    <span>
                      <span className="block text-xs font-bold text-[var(--erp-arb-473b50)]">Export PDF</span>
                      <span className="block text-[10px] text-slate-400">Surat Jalan</span>
                    </span>
                  </span>
                  <Download className="h-4 w-4 text-slate-300 transition group-hover:text-[var(--erp-legacy-7a4e73)]" />
                </button>

                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="group flex items-center justify-between rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-[#FBFBFB] px-3.5 py-3 text-left transition hover:border-[#C5DAD0] hover:bg-[var(--erp-panel-tone-f7f5f8)]"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-green-50 text-green-600">
                      <FileSpreadsheet className="h-4 w-4" />
                    </span>
                    <span>
                      <span className="block text-xs font-bold text-[var(--erp-arb-473b50)]">Export Excel</span>
                      <span className="block text-[10px] text-slate-400">Data transaksi</span>
                    </span>
                  </span>
                  <Download className="h-4 w-4 text-slate-300 transition group-hover:text-[var(--erp-legacy-7a4e73)]" />
                </button>
              </div>
            </section>
          </div>
          </aside>
        </div>

        {/* FOOTER */}

        <footer className="mt-8 flex flex-col gap-3 border-t border-[var(--erp-tone-e2dee5)] pt-5 text-xs text-slate-400 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#719287]" />
            <span>
              Dokumen ini merupakan bagian dari workflow inventory MGB.
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span>
              ID: <strong className="text-slate-500">#{data.id}</strong>
            </span>
            <span className="h-1 w-1 rounded-full bg-slate-300" />
            <span>{formatDateTime(data.updatedAt || data.createdAt)}</span>
          </div>
        </footer>
      </div>

      {/* =====================================================
          PARTIAL VOID MODAL
      ===================================================== */}

      {selectedVoidItem && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-[var(--erp-tone-1a1320)]/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeVoidModal();
            }
          }}
        >
          <div className="my-auto w-full max-w-xl overflow-hidden rounded-[28px] border border-white/60 bg-card shadow-[0_30px_100px_rgba(16,35,28,0.30)]">

            <div className="relative overflow-hidden bg-gradient-to-br from-[#6B2929] via-[#8F3030] to-[#632424] px-6 py-6 text-white">
              <div className="absolute -right-16 -top-20 h-48 w-48 rounded-full bg-white/10 blur-2xl" />

              <div className="relative flex items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
                    <XCircle className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-red-100">
                      Stock Adjustment
                    </div>
                    <h3 className="mt-1 text-xl font-black">
                      Partial Void Item
                    </h3>
                    <p className="mt-1 text-xs text-red-100/80">
                      Void sebagian atau seluruh sisa quantity.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={closeVoidModal}
                  disabled={voidingItemId !== null}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white/70 transition hover:bg-white/20 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-5 p-6">

              {/* ITEM INFO */}

              <div className="rounded-2xl border border-[var(--erp-tone-e6e3e9)] bg-[var(--erp-panel-tone-faf9fa)] p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                    <Package className="h-5 w-5" />
                  </div>

                  <div className="min-w-0">
                    <div className="text-sm font-black text-[var(--erp-arb-3a2e43)]">
                      {selectedVoidItem.barang?.name || "-"}
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      {selectedVoidItem.barang?.code || "-"}
                    </div>
                  </div>
                </div>
              </div>

              {/* QTY INFORMATION */}

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-[var(--erp-tone-e7e5e9)] bg-card p-3">
                  <div className="text-[9px] font-extrabold uppercase tracking-wide text-slate-400">
                    Qty Awal
                  </div>
                  <div className="mt-2 text-lg font-black text-[var(--erp-arb-3a2e43)]">
                    {formatNumber(getOriginalQty(selectedVoidItem))}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {selectedVoidItem.barang?.unit || "unit"}
                  </div>
                </div>

                <div className="rounded-xl border border-red-100 bg-red-50/60 p-3">
                  <div className="text-[9px] font-extrabold uppercase tracking-wide text-red-400">
                    Sudah Void
                  </div>
                  <div className="mt-2 text-lg font-black text-red-600">
                    {formatNumber(getVoidedQty(selectedVoidItem))}
                  </div>
                  <div className="text-[10px] text-red-400">
                    {selectedVoidItem.barang?.unit || "unit"}
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
                  <div className="text-[9px] font-extrabold uppercase tracking-wide text-emerald-600">
                    Sisa Qty
                  </div>
                  <div className="mt-2 text-lg font-black text-emerald-700">
                    {formatNumber(getRemainingQty(selectedVoidItem))}
                  </div>
                  <div className="text-[10px] text-emerald-600">
                    {selectedVoidItem.barang?.unit || "unit"}
                  </div>
                </div>
              </div>

              {/* QTY INPUT */}

              <div>
                <label
                  htmlFor="partial-void-qty"
                  className="mb-2 block text-xs font-extrabold uppercase tracking-wide text-[var(--erp-arb-473b50)]"
                >
                  Quantity yang akan di-void
                  <span className="ml-1 text-red-500">*</span>
                </label>

                <div className="relative">
                  <input
                    id="partial-void-qty"
                    type="number"
                    min="0"
                    max={getRemainingQty(selectedVoidItem)}
                    step="any"
                    value={voidQty}
                    onChange={(event) => setVoidQty(event.target.value)}
                    placeholder="Masukkan jumlah qty"
                    disabled={voidingItemId !== null}
                    className="w-full rounded-xl border border-[var(--erp-tone-dfdce2)] bg-card px-4 py-3.5 pr-20 text-lg font-bold text-[var(--erp-arb-3a2e43)] outline-none transition placeholder:text-sm placeholder:font-normal placeholder:text-slate-300 focus:border-red-300 focus:ring-4 focus:ring-red-50 disabled:bg-slate-50"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    {selectedVoidItem.barang?.unit || "unit"}
                  </span>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>Maksimal sesuai sisa quantity.</span>
                  <button
                    type="button"
                    onClick={() => setVoidQty(String(getRemainingQty(selectedVoidItem)))}
                    disabled={voidingItemId !== null}
                    className="font-bold text-red-600 transition hover:text-red-800"
                  >
                    Void seluruh sisa
                  </button>
                </div>

                {voidQty !== "" && (
                  <div className={`mt-3 rounded-xl border px-3 py-3 ${
                    Number(voidQty) > 0 &&
                    Number(voidQty) <= getRemainingQty(selectedVoidItem)
                      ? "border-emerald-100 bg-emerald-50"
                      : "border-red-100 bg-red-50"
                  }`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-500">
                        Sisa setelah Void
                      </span>
                      <strong className={`text-sm ${
                        Number(voidQty) > 0 &&
                        Number(voidQty) <= getRemainingQty(selectedVoidItem)
                          ? "text-emerald-700"
                          : "text-red-600"
                      }`}>
                        {formatNumber(
                          getRemainingQty(selectedVoidItem) - num(voidQty)
                        )}{" "}
                        {selectedVoidItem.barang?.unit || "unit"}
                      </strong>
                    </div>
                  </div>
                )}
              </div>

              {/* REASON INPUT */}

              <div>
                <label
                  htmlFor="partial-void-reason"
                  className="mb-2 block text-xs font-extrabold uppercase tracking-wide text-[var(--erp-arb-473b50)]"
                >
                  Alasan Void
                  <span className="ml-1 text-red-500">*</span>
                </label>

                <textarea
                  id="partial-void-reason"
                  value={voidReason}
                  onChange={(event) => setVoidReason(event.target.value)}
                  rows={3}
                  maxLength={1000}
                  disabled={voidingItemId !== null}
                  placeholder="Tuliskan alasan pembatalan quantity barang..."
                  className="w-full resize-y rounded-xl border border-[var(--erp-tone-dfdce2)] bg-card px-4 py-3 text-sm text-[var(--erp-arb-3a2e43)] outline-none transition placeholder:text-slate-300 focus:border-red-300 focus:ring-4 focus:ring-red-50 disabled:bg-slate-50"
                />

                <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                  <span>Minimal 3 karakter. Wajib diisi.</span>
                  <span>{voidReason.length}/1000</span>
                </div>
              </div>

              {/* WARNING */}

              <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <p className="text-xs leading-5 text-amber-700">
                    Proses Void akan mengembalikan stock sesuai quantity yang dibatalkan melalui mekanisme backend. Histori dan alasan setiap tindakan akan tetap tersimpan.
                  </p>
                </div>
              </div>

              {/* ACTIONS */}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeVoidModal}
                  disabled={voidingItemId !== null}
                  className="rounded-xl border border-[var(--erp-tone-dfdce2)] bg-card px-5 py-3 text-sm font-bold text-[var(--erp-arb-473b50)] transition hover:bg-[var(--erp-panel-tone-f9f8f9)] disabled:opacity-50"
                >
                  Batal
                </button>

                <button
                  type="button"
                  onClick={processVoidItem}
                  disabled={
                    voidingItemId !== null ||
                    !voidQty ||
                    !Number.isFinite(Number(voidQty)) ||
                    Number(voidQty) <= 0 ||
                    Number(voidQty) > getRemainingQty(selectedVoidItem) ||
                    voidReason.trim().length < 3
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-red-600/15 transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {voidingItemId !== null ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Memproses Void...
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4" />
                      Konfirmasi Void
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          RELEASE CONFIRMATION MODAL
      ===================================================== */}

      {showReleaseModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[var(--erp-tone-1a1320)]/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl overflow-hidden rounded-[28px] border border-white/60 bg-card shadow-[0_30px_100px_rgba(16,35,28,0.28)]">
            <div className="relative overflow-hidden bg-[var(--erp-tone-3a2e43)] px-6 py-6 text-white">
              <div className="absolute -right-16 -top-20 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
              <div className="relative flex items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
                    <Send className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#BFD8CE]">
                      Release Transaction
                    </div>
                    <h3 className="mt-1 text-xl font-black">
                      Proses Pengiriman
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowReleaseModal(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white/70 transition hover:bg-white/20 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-6">
              <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-faf9fa)] p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                    <Info className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[var(--erp-arb-3a2e43)]">
                      Anda akan me-release dokumen ini
                    </div>
                    <div className="mt-1 text-xs leading-5 text-slate-500">
                      {data.number} → {data.outlet?.name || data.customer?.name || "Tujuan pengiriman"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 space-y-3">
                <ReleaseImpact
                  icon={<Package className="h-4 w-4" />}
                  title="Stock pusat berkurang"
                  description={`${formatNumber(totalQty)} qty barang aktif akan dikeluarkan dari stock pusat.`}
                />
                <ReleaseImpact
                  icon={<Zap className="h-4 w-4" />}
                  title="FEFO diproses"
                  description="Barang dengan batch/expired akan menggunakan mekanisme FEFO sesuai API release."
                />
                <ReleaseImpact
                  icon={<FileText className="h-4 w-4" />}
                  title="Surat Jalan dibuat"
                  description="Sistem akan membuat nomor Surat Jalan untuk transaksi ini."
                />
                <ReleaseImpact
                  icon={<Send className="h-4 w-4" />}
                  title="Outlet Transfer dibuat"
                  description="Transfer ke outlet akan dibuat dengan status SENT."
                />
              </div>

              <div className="mt-5 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <p className="text-xs leading-5 text-amber-700">
                    Pastikan barang dan quantity sudah benar. Setelah release, dokumen tidak lagi berstatus DRAFT dan perubahan stock akan dicatat ke histori transaksi.
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowReleaseModal(false)}
                  className="rounded-xl border border-[var(--erp-tone-dfdce2)] bg-card px-5 py-3 text-sm font-bold text-[var(--erp-arb-473b50)] transition hover:bg-[var(--erp-panel-tone-f9f8f9)]"
                >
                  Batal
                </button>

                <button
                  type="button"
                  onClick={processDelivery}
                  disabled={processing}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-3a2e43)] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-[var(--erp-arb-3a2e43)]/15 transition hover:bg-[var(--erp-tone-2f2537)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {processing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Memproses...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Ya, Proses Pengiriman
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   SUMMARY CARD
========================================================= */

function SummaryCard({
  icon,
  label,
  value,
  tag,
  danger = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tag: string;
  danger?: boolean;
}) {
  return (
    <div className="group relative min-w-0 overflow-hidden bg-card p-4 transition hover:bg-[var(--erp-panel-tone-faf9fa)] md:p-5">
      <div className={`absolute -right-7 -top-7 h-24 w-24 rounded-full blur-2xl transition group-hover:scale-125 ${danger ? "bg-red-50" : "bg-[var(--erp-panel-tone-efedf0)]"}`} />
      <div className="relative">
        <div className="flex items-start justify-between">
          <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${danger ? "bg-red-50 text-red-500" : "bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]"}`}>
            {icon}
          </div>
          <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${danger ? "bg-red-50 text-red-500" : "bg-[var(--erp-panel-tone-f6f5f7)] text-[#719287]"}`}>
            {tag}
          </span>
        </div>

        <div className="mt-5">
          <div className="truncate text-2xl font-black tracking-tight text-[var(--erp-arb-281d30)]">
            {value}
          </div>
          <div className="mt-1 text-xs font-semibold text-slate-400">
            {label}
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   STATUS BADGE
========================================================= */

function StatusBadge({
  type,
  children,
}: {
  type: "void" | "partial" | "received" | "active";
  children: React.ReactNode;
}) {
  const styles = {
    void: "border-rose-200 bg-rose-50 text-rose-700",
    partial: "border-orange-200 bg-orange-50 text-orange-700",
    received: "border-emerald-200 bg-emerald-50 text-emerald-700",
    active: "border-sky-200 bg-sky-50 text-sky-700",
  };

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wide ${styles[type]}`}>
      {children}
    </span>
  );
}

/* =========================================================
   HISTORY METRIC
========================================================= */

function HistoryMetric({
  label,
  value,
  danger = false,
}: {
  label: string;
  value: string;
  danger?: boolean;
}) {
  return (
    <div className={`rounded-lg border px-3 py-2 ${
      danger
        ? "border-red-100 bg-red-50"
        : "border-[var(--erp-tone-e6e3e9)] bg-card"
    }`}>
      <div className="text-[9px] font-bold uppercase tracking-wide text-slate-400">
        {label}
      </div>
      <div className={`mt-1 text-sm font-black ${
        danger ? "text-red-600" : "text-[var(--erp-arb-3a2e43)]"
      }`}>
        {value}
      </div>
    </div>
  );
}

/* =========================================================
   INFO CELL
========================================================= */

function InfoCell({
  icon,
  label,
  value,
  secondary,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  secondary?: string;
}) {
  return (
    <div className="bg-card px-5 py-5">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f3f1f4)] text-[var(--erp-legacy-7a4e73)]">
          {icon}
        </div>

        <div className="min-w-0">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-400">
            {label}
          </div>
          <div className="mt-1 truncate text-sm font-bold text-[var(--erp-arb-473b50)]">
            {value}
          </div>
          {secondary && (
            <div className="mt-0.5 text-xs font-medium text-slate-400">
              {secondary}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   SIDEBAR ROW
========================================================= */

function SidebarRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f3f1f4)] text-[var(--erp-legacy-7a4e73)]">
        {icon}
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-400">
          {label}
        </div>
        <div className="mt-1 break-words text-sm font-bold text-[var(--erp-arb-473b50)]">
          {value}
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   FLOW STEP
========================================================= */

function FlowStep({
  number,
  title,
  description,
  active,
}: {
  number: string;
  title: string;
  description: string;
  active: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[10px] font-black ${
        active
          ? "bg-[var(--erp-tone-3a2e43)] text-white shadow-sm"
          : "bg-[var(--erp-panel-tone-f3f1f4)] text-[#719287]"
      }`}>
        {active ? <CheckCircle2 className="h-4 w-4" /> : number}
      </div>

      <div className="min-w-0">
        <div className="text-xs font-bold text-[var(--erp-arb-473b50)]">
          {title}
        </div>
        <div className="mt-0.5 text-[10px] text-slate-400">
          {description}
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   RELEASE IMPACT
========================================================= */

function ReleaseImpact({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-[var(--erp-tone-e6e3e9)] bg-card p-3.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
        {icon}
      </div>

      <div className="min-w-0">
        <div className="text-xs font-bold text-[var(--erp-arb-473b50)]">
          {title}
        </div>
        <div className="mt-1 text-xs leading-5 text-slate-400">
          {description}
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   ICON HELPER
========================================================= */

function BoxesIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d="m21 8-9-5-9 5 9 5 9-5Z" />
      <path d="m3 8 9 5 9-5" />
      <path d="M3 8v8l9 5 9-5V8" />
      <path d="M12 13v8" />
    </svg>
  );
}
