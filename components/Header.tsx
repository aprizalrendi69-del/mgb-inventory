"use client";

import {
  LayoutGrid,
  ArrowLeft,
  Bell,
  Check,
  ChevronRight,
  Clock,
  LogOut,
  Menu,
  MessageCircle,
  PackageCheck,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
  CheckCheck,
} from "lucide-react";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { usePathname, useRouter } from "next/navigation";

interface HeaderProps {
  onMenuClick?: () => void;
}

interface OnlineUser {
  id: number | string;
  username?: string | null;
  fullname?: string | null;
  photo?: string | null;
  role?: string | null;
  outletId?: number | null;
  online?: boolean;
  outlet?: {
    id: number;
    code?: string | null;
    name?: string | null;
  } | null;
}

interface OnlineUsersResponse {
  success?: boolean;
  users?: OnlineUser[];
  currentUser?: OnlineUser;
}

interface NotificationItem {
  id: number | string;
  mentionId?: number | string | null;
  type?: string | null;
  title?: string | null;
  message?: string | null;
  description?: string | null;
  createdAt: string;
  read?: boolean | null;
  readAt?: string | null;
  link?: string | null;
  href?: string | null;
  purchaseId?: number | string | null;
  outletPurchaseId?: number | string | null;
  transferId?: number | string | null;
  transferNumber?: string | null;
  commentId?: number | string | null;
  user?: {
    id?: number | string | null;
    name?: string | null;
    fullname?: string | null;
    username?: string | null;
  } | null;
  actor?: {
    id?: number | string | null;
    name?: string | null;
    fullname?: string | null;
    username?: string | null;
  } | null;
  purchase?: {
    id?: number | string | null;
    poNumber?: string | null;
    number?: string | null;
    code?: string | null;
  } | null;
  outletPurchase?: {
    id?: number | string | null;
    poNumber?: string | null;
    number?: string | null;
    code?: string | null;
  } | null;
  transfer?: {
    id?: number | string | null;
    number?: string | null;
    transferDate?: string | null;
    status?: string | null;
  } | null;
}

interface NotificationsResponse {
  notifications?: NotificationItem[];
  data?: NotificationItem[];
  unreadCount?: number;
  count?: number;
}

interface StatusActivity {
  id: string;
  kind: "POST" | "COMMENT" | "LIKE";
  title: string;
  message: string;
  actor: string;
  createdAt: string;
  postId: number;
}

type DateFilter = "all" | "today" | "7days" | "30days" | "custom";

// =========================================================
// NOTIFICATION HELPERS
// =========================================================

// Request baru dari outlet adalah pekerjaan Gudang Pusat, bukan penerimaan outlet.
function isDeliveryRequestCreatedNotification(item: NotificationItem): boolean {
  const type = String(item.type ?? "").trim().toUpperCase();
  if (type === "DELIVERY_REQUEST_CREATED") return true;
  // Kompatibilitas notifikasi lama yang belum memiliki tipe event khusus.
  const title = String(item.title ?? "").trim().toLowerCase();
  return (type === "DELIVERY_REQUEST" || type === "") &&
    (title.includes("delivery request baru") || title.includes("permintaan delivery baru"));
}

function isDeliveryNotification(item: NotificationItem): boolean {
  if (isDeliveryRequestCreatedNotification(item)) return false;
  const type = String(item.type ?? "").trim().toUpperCase();
  const title = String(item.title ?? "").trim().toLowerCase();
  const message = String(item.message ?? item.description ?? "")
    .trim()
    .toLowerCase();

  const deliveryTypes = [
    "DELIVERY_RELEASED",
    "DELIVERY_RELEASE",
    "DELIVERY",
    "DO_RELEASED",
    "DELIVERY_ORDER_RELEASED",
    "SHIPMENT_RELEASED",
  ];

  if (deliveryTypes.some((value) => type.includes(value))) return true;

  const combined = `${title} ${message}`;

  return (
    combined.includes("delivery") ||
    combined.includes("surat jalan") ||
    combined.includes("pengiriman dari gudang pusat") ||
    combined.includes("pengiriman gudang pusat") ||
    combined.includes("barang dari gudang pusat")
  );
}

function isTransferNotification(item: NotificationItem): boolean {
  const type = String(item.type ?? "").trim().toUpperCase();
  const title = String(item.title ?? "").trim().toLowerCase();
  const message = String(item.message ?? item.description ?? "")
    .trim()
    .toLowerCase();

  if (
    item.transferId !== null &&
    item.transferId !== undefined &&
    String(item.transferId).trim() !== ""
  ) {
    return true;
  }

  if (item.transfer?.id !== null && item.transfer?.id !== undefined) {
    return true;
  }

  if (type.includes("TRANSFER")) return true;

  const combined = `${title} ${message}`;

  return (
    combined.includes("transfer barang") ||
    combined.includes("transfer stok") ||
    combined.includes("transfer stock") ||
    combined.includes("penerimaan transfer")
  );
}

function normalizeTransferId(value: number | string): string {
  const id = String(value).trim();

  return id.toUpperCase().startsWith("TRANSFER-")
    ? id
    : `TRANSFER-${id}`;
}


function getProfessionalNotificationCopy(
  item: NotificationItem
): Pick<NotificationItem, "title" | "message"> {
  const type = String(item.type ?? "").trim().toUpperCase();
  const originalTitle = String(item.title ?? "").trim();
  const originalMessage = String(item.message ?? item.description ?? "").trim();
  switch (type) {
    case "PURCHASE_COMMENT_MENTION":
      return {
        title: "Anda Disebut dalam Diskusi Purchase",
        message: originalMessage
          ? `Ada komentar baru yang menyebut Anda pada ${getPurchaseLabel(item) || "dokumen Purchase"}. ${originalMessage}`
          : `Silakan tinjau diskusi pada ${getPurchaseLabel(item) || "dokumen Purchase"}.`,
      };

    case "TRANSFER_COMMENT_MENTION":
      return {
        title: "Anda Disebut dalam Diskusi Transfer",
        message: originalMessage
          ? `Ada komentar baru yang menyebut Anda pada ${getTransferLabel(item) || "dokumen Transfer"}. ${originalMessage}`
          : `Silakan tinjau diskusi pada ${getTransferLabel(item) || "dokumen Transfer"}.`,
      };

    case "DELIVERY_RELEASED":
    case "DELIVERY_RELEASE":
    case "DO_RELEASED":
    case "DELIVERY_ORDER_RELEASED":
    case "SHIPMENT_RELEASED":
      return {
        title: "Pengiriman Gudang Pusat Siap Diterima",
        message: originalMessage
          ? `Pengiriman dari Gudang Pusat telah diselesaikan dan siap diproses penerimaannya. ${originalMessage}`
          : "Pengiriman dari Gudang Pusat telah disiapkan dan menunggu proses penerimaan di outlet.",
      };

    case "DELIVERY_RECEIVED":
      return {
        title: "Pengiriman Telah Diterima",
        message: originalMessage
          ? `Penerimaan pengiriman telah berhasil dicatat. ${originalMessage}`
          : "Barang dari pengiriman telah diterima dan tercatat pada sistem persediaan.",
      };

    case "DELIVERY_PARTIALLY_RECEIVED":
      return {
        title: "Penerimaan Pengiriman Sebagian",
        message: originalMessage
          ? `Penerimaan barang telah dicatat sebagian. ${originalMessage}`
          : "Sebagian barang telah diterima. Silakan periksa jumlah penerimaan dan sisa barang yang masih dalam proses.",
      };

    case "TRANSFER_RELEASED":
      return {
        title: "Transfer Antar Outlet Dikirim",
        message: originalMessage
          ? `Transfer barang telah dikirim dan menunggu konfirmasi penerimaan outlet tujuan. ${originalMessage}`
          : "Transfer barang telah dikirim. Silakan lakukan pemeriksaan dan konfirmasi penerimaan.",
      };

    case "OUTLET_PURCHASE_APPROVED":
      return {
        title: "Purchase Outlet Telah Disetujui",
        message: originalMessage
          ? `Permintaan Purchase Outlet telah memperoleh persetujuan dan dapat dilanjutkan ke proses berikutnya. ${originalMessage}`
          : "Purchase Outlet telah disetujui dan siap diproses lebih lanjut.",
      };

    case "PAYABLE_REMINDER": {
      const lowerTitle = originalTitle.toLowerCase();
      const reminderTitle = lowerTitle.includes("terlambat") || lowerTitle.includes("overdue") || lowerTitle.includes("lewat")
        ? "Peringatan: Pembayaran Telah Melewati Jatuh Tempo"
        : lowerTitle.includes("hari ini") || lowerTitle.includes("due")
          ? "Pengingat: Pembayaran Jatuh Tempo Hari Ini"
          : "Pengingat Pembayaran Purchase";
      return {
        title: reminderTitle,
        message: originalMessage
          ? `Mohon tinjau kewajiban pembayaran berikut dan tindak lanjuti sesuai jadwal. ${originalMessage}`
          : "Terdapat kewajiban pembayaran yang perlu ditinjau. Silakan periksa detail Purchase dan tanggal jatuh temponya.",
      };
    }

    case "PAYABLE_PAYMENT":
    case "PAYABLE_SETTLEMENT":
      return {
        title: "Pembayaran Purchase Berhasil Dicatat",
        message: originalMessage
          ? `Pembayaran kewajiban Purchase telah tercatat pada sistem. ${originalMessage}`
          : "Pembayaran utang Purchase telah berhasil dicatat.",
      };

    case "INITIAL_PO_PAYMENT":
      return {
        title: "Pembayaran Awal Purchase Telah Dicatat",
        message: originalMessage
          ? `Pembayaran awal untuk dokumen Purchase telah tercatat. ${originalMessage}`
          : "Pembayaran awal Purchase telah berhasil dicatat.",
      };

    case "PAYMENT":
      return {
        title: "Transaksi Pembayaran Diperbarui",
        message: originalMessage
          ? `Terdapat pembaruan pada transaksi pembayaran. ${originalMessage}`
          : "Transaksi pembayaran telah diperbarui pada sistem.",
      };

    case "STOCK_OPNAME":
      return {
        title: "Aktivitas Stock Opname",
        message: originalMessage
          ? `Terdapat pembaruan proses pemeriksaan persediaan. ${originalMessage}`
          : "Terdapat aktivitas baru pada proses Stock Opname.",
      };

    case "STOCK_MUTATION":
      return {
        title: "Mutasi Persediaan Tercatat",
        message: originalMessage
          ? `Perubahan persediaan telah tercatat pada sistem. ${originalMessage}`
          : "Terdapat transaksi mutasi persediaan yang tercatat pada sistem.",
      };

    case "WASTE":
    case "WASTE_CENTRAL":
    case "WASTE_OUT":
    case "WASTE_REJECT_IN":
      return {
        title: "Pembaruan Transaksi Waste",
        message: originalMessage
          ? `Terdapat pembaruan pada pencatatan Waste. ${originalMessage}`
          : "Transaksi Waste telah mengalami pembaruan.",
      };

    default:
      // Event lain tetap mempertahankan konteks asli agar informasi
      // transaksi tidak berubah atau hilang.
      return {
        title: originalTitle || "Pembaruan Aktivitas ERP",
        message: originalMessage || "Terdapat pembaruan aktivitas pada sistem ERP MGB.",
      };
  }
}

function normalizeNotification(item: NotificationItem): NotificationItem {
  const delivery = isDeliveryNotification(item);
  const normalized = delivery
    ? {
        ...item,
        type: "DELIVERY_RELEASED",
      }
    : item;

  const copy = getProfessionalNotificationCopy(normalized);

  return {
    ...normalized,
    title: copy.title,
    message: copy.message,
  };
}

function normalizeNotifications(
  payload: NotificationsResponse | NotificationItem[] | null | undefined
): NotificationItem[] {
  if (Array.isArray(payload)) {
    return payload
      .filter(Boolean)
      .map((item, index) =>
        normalizeNotification({
          ...item,
          id: item.id ?? `notification-${index}`,
        })
      );
  }

  const items = payload?.notifications ?? payload?.data ?? [];

  return Array.isArray(items)
    ? items
        .filter(Boolean)
        .map((item, index) =>
          normalizeNotification({
            ...item,
            id: item.id ?? `notification-${index}`,
          })
        )
    : [];
}

function getNotificationActor(item: NotificationItem): string {
  if (isDeliveryNotification(item)) return "Gudang Pusat";

  return (
    item.actor?.fullname ||
    item.actor?.name ||
    item.actor?.username ||
    item.user?.fullname ||
    item.user?.name ||
    item.user?.username ||
    "User"
  );
}

function getPurchaseLabel(item: NotificationItem): string | null {
  const purchase = item.purchase ?? item.outletPurchase ?? null;
  const number = purchase?.poNumber || purchase?.number || purchase?.code;

  if (!number) return null;

  if (item.outletPurchaseId || item.outletPurchase)
    return `PO Outlet ${number}`;

  if (item.purchaseId || item.purchase)
    return `PO Pusat ${number}`;

  return number;
}

function getTransferLabel(item: NotificationItem): string | null {
  if (isDeliveryNotification(item)) return null;

  const number = item.transferNumber || item.transfer?.number;

  if (number) return `Transfer ${number}`;
  if (item.transferId) return `Transfer #${item.transferId}`;

  return null;
}

function isDeliveryReceivedNotification(item: NotificationItem): boolean {
  const type = String(item.type ?? "").trim().toUpperCase();
  return type === "DELIVERY_RECEIVED" || type === "DELIVERY_PARTIALLY_RECEIVED";
}

// ID dokumen harus berasal dari relasi Purchase, bukan ID notifikasi/payable.
function getPurchaseDetailLink(item: NotificationItem): string | null {
  const validId = (value: unknown): string | null => {
    const id = String(value ?? "").trim();
    return /^[1-9]\d*$/.test(id) ? id : null;
  };
  const outletId = validId(item.outletPurchaseId) ?? validId(item.outletPurchase?.id);
  const centralId = validId(item.purchaseId) ?? validId(item.purchase?.id);
  if (outletId) return `/outlet/purchase/${outletId}`;
  if (centralId) return `/purchase/${centralId}`;

  // Hanya terima link detail Purchase yang valid dari API.
  for (const raw of [item.link, item.href]) {
    const link = String(raw ?? "").trim();
    const match = link.match(/^\/(outlet\/purchase|purchase)\/([1-9]\d*)\/?(?:[?#].*)?$/i);
    if (match) return `/${match[1].toLowerCase()}/${match[2]}`;
  }
  return null;
}

function isPayableReminderNotification(item: NotificationItem): boolean {
  return String(item.type ?? "").trim().toUpperCase() === "PAYABLE_REMINDER";
}

function isPayablePaymentNotification(item: NotificationItem): boolean {
  const type = String(item.type ?? "").trim().toUpperCase();
  return type === "PAYABLE_PAYMENT" || type === "PAYABLE_SETTLEMENT";
}

function isPayableNotification(item: NotificationItem): boolean {
  return isPayableReminderNotification(item) || isPayablePaymentNotification(item);
}

function getNotificationDestination(item: NotificationItem): string | null {
  const link = getNotificationLink(item);
  if (!link) return null;
  if (isDeliveryRequestCreatedNotification(item)) return "Barang Keluar Pusat";
  if (/^\/outlet\/purchase\/\d+/.test(link)) return "Detail Purchase Outlet";
  if (/^\/purchase\/\d+/.test(link)) return "Detail Purchase Pusat";
  if (link.startsWith("/outlet/barang-masuk")) return "Barang Masuk Outlet";
  if (link.startsWith("/purchase-payable")) return "Purchase Payable • Dokumen terkait";
  return "Halaman terkait";
}

function getNotificationLink(item: NotificationItem): string | null {
  // Berlaku juga untuk notifikasi lama yang tersimpan dengan link outlet.
  if (isDeliveryRequestCreatedNotification(item)) return "/barang-keluar";
  // Pengingat jatuh tempo membuka detail Purchase sumber (OP ke outlet,
  // PO ke pusat). Notifikasi pembayaran berhasil justru membuka Purchase
  // Payable dan mempertahankan filter payableId dokumen yang dibayar.
  if (isPayableReminderNotification(item)) {
    const detail = getPurchaseDetailLink(item);
    if (detail) return detail;
    return null;
  }

  if (isPayablePaymentNotification(item)) {
    for (const raw of [item.link, item.href]) {
      const link = String(raw ?? "").trim();
      const match = link.match(/^\/purchase-payable\?payableId=([1-9]\d*)(?:&|$)/i);
      if (match) return `/purchase-payable?payableId=${match[1]}`;
      if (link === "/purchase-payable") return link;
    }
    return getPurchaseDetailLink(item);
  }

  // Notifikasi penerimaan harus membuka DETAIL transfer, bukan daftar.
  // Link lama seperti /surat-jalan/{deliveryId} sengaja tidak dipakai
  // karena ID Delivery berbeda dengan ID OutletTransfer.
  if (isDeliveryReceivedNotification(item)) {
    const explicitDetailLink = String(item.link ?? item.href ?? "").trim();

    if (/^\/outlet\/barang-masuk\/TRANSFER-\d+$/i.test(explicitDetailLink)) {
      return explicitDetailLink;
    }

    const transferId = item.transferId ?? item.transfer?.id;
    if (transferId !== null && transferId !== undefined && String(transferId).trim() !== "") {
      return `/outlet/barang-masuk/${encodeURIComponent(
        normalizeTransferId(transferId)
      )}`;
    }

    // Jangan fallback ke halaman daftar. Jika ID transfer belum tersedia,
    // lebih aman tidak melakukan navigasi daripada membuka halaman yang salah.
    return null;
  }

  if (isDeliveryNotification(item) || isTransferNotification(item)) {
    const transferId = item.transferId ?? item.transfer?.id;

    if (transferId !== null && transferId !== undefined) {
      return `/outlet/barang-masuk/${encodeURIComponent(
        normalizeTransferId(transferId)
      )}`;
    }

    if (item.link) return item.link;
    if (item.href) return item.href;
    return "/outlet/barang-masuk";
  }

  if (item.link) return item.link;
  if (item.href) return item.href;

  if (item.outletPurchaseId) {
    return `/outlet/purchase/${encodeURIComponent(
      String(item.outletPurchaseId)
    )}`;
  }

  if (item.purchaseId) {
    return `/purchase/${encodeURIComponent(String(item.purchaseId))}`;
  }

  return null;
}

// =========================================================
// DATE HELPERS
// =========================================================

function formatRelativeTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const diff = Date.now() - date.getTime();

  if (diff < 60_000) return "Baru saja";

  const minutes = Math.floor(diff / 60_000);

  if (minutes < 60) return `${minutes} menit lalu`;

  const hours = Math.floor(minutes / 60);

  if (hours < 24) return `${hours} jam lalu`;

  const days = Math.floor(hours / 24);

  if (days < 7) return `${days} hari lalu`;

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateLabel(value: string): string {
  if (!value) return "-";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function startOfDay(date: Date): Date {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

function endOfDay(date: Date): Date {
  const result = new Date(date);
  result.setHours(23, 59, 59, 999);
  return result;
}

function getUserName(user: OnlineUser): string {
  return user.fullname?.trim() || user.username?.trim() || "User";
}

function getUserInitials(user: OnlineUser): string {
  return (
    getUserName(user)
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "U"
  );
}

// =========================================================
// MAIN HEADER
// =========================================================

export default function Header({ onMenuClick }: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();

  const notificationRef = useRef<HTMLDivElement | null>(null);
  const notificationButtonRef = useRef<HTMLButtonElement | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [canGoBack, setCanGoBack] = useState(false);

  const [userRole, setUserRole] = useState<string | null>(null);
  const [userRoleLoading, setUserRoleLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const currentUserIdRef = useRef<string | null>(null);

  const [companyBrand, setCompanyBrand] = useState<{
    name: string;
    logo: string | null;
  }>({
    name: "PT. Mitra Garam Bogatama",
    logo: null,
  });

  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [onlineUsersLoading, setOnlineUsersLoading] = useState(true);

  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationError, setNotificationError] = useState("");

  const [markingRead, setMarkingRead] = useState(false);
  const [clearingNotifications, setClearingNotifications] = useState(false);
  const [deletingNotificationId, setDeletingNotificationId] = useState<string | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const seenNotificationIdsRef = useRef<Set<string> | null>(null);

  const [statusActivities, setStatusActivities] = useState<StatusActivity[]>([]);
  const [statusUnreadIds, setStatusUnreadIds] = useState<Set<string>>(
    () => new Set()
  );
  const statusSnapshotRef = useRef<Set<string> | null>(null);
  const statusPollingRef = useRef(false);

  const [pushNotification, setPushNotification] =
    useState<NotificationItem | null>(null);

  const [islandAlertExpanded, setIslandAlertExpanded] = useState(false);
  const [islandHovered, setIslandHovered] = useState(false);

  const islandExpanded =
    islandAlertExpanded || islandHovered || notificationOpen;

  const [filterOpen, setFilterOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // GLOBAL DOCUMENT SEARCH
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const [globalSearchResults, setGlobalSearchResults] = useState<
    Array<{
      id: string;
      title: string;
      subtitle: string;
      category: string;
      href: string;
      date?: string | null;
    }>
  >([]);
  const [globalSearchLoading, setGlobalSearchLoading] = useState(false);
  const [globalSearchError, setGlobalSearchError] = useState("");
  const globalSearchRef = useRef<HTMLDivElement | null>(null);
  const globalSearchInputRef = useRef<HTMLInputElement | null>(null);


  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");

  const [currentDateTime, setCurrentDateTime] = useState<Date | null>(null);


  // =========================================================
  // GLOBAL SEARCH
  // =========================================================

  useEffect(() => {
    if (!globalSearchOpen) return;
    const timer = window.setTimeout(() => globalSearchInputRef.current?.focus(), 80);
    return () => window.clearTimeout(timer);
  }, [globalSearchOpen]);

  useEffect(() => {
    const query = globalSearchQuery.trim();
    if (!globalSearchOpen || query.length < 2) {
      setGlobalSearchResults([]);
      setGlobalSearchLoading(false);
      setGlobalSearchError("");
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setGlobalSearchLoading(true);
      setGlobalSearchError("");
      try {
        const response = await fetch(
          `/api/global-search?q=${encodeURIComponent(query)}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            headers: { Accept: "application/json" },
            signal: controller.signal,
          }
        );
        const payload = await response.json();
        if (!response.ok || payload?.success !== true) {
          throw new Error(payload?.message || "Pencarian gagal.");
        }
        setGlobalSearchResults(Array.isArray(payload.data) ? payload.data : []);
      } catch (error) {
        if ((error as Error)?.name !== "AbortError") {
          setGlobalSearchError("Pencarian gagal dimuat. Coba lagi.");
          setGlobalSearchResults([]);
        }
      } finally {
        if (!controller.signal.aborted) setGlobalSearchLoading(false);
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [globalSearchQuery, globalSearchOpen]);

  useEffect(() => {
    if (!globalSearchOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        globalSearchRef.current &&
        !globalSearchRef.current.contains(event.target as Node)
      ) {
        setGlobalSearchOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setGlobalSearchOpen(false);
        setGlobalSearchQuery("");
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [globalSearchOpen]);

  const openGlobalSearchResult = (href: string) => {
    setGlobalSearchOpen(false);
    setGlobalSearchQuery("");
    setGlobalSearchResults([]);
    router.push(href);
  };

  // =========================================================
  // COMPANY BRAND
  // =========================================================

  useEffect(() => {
    let cancelled = false;

    const loadCompanyBrand = async () => {
      try {
        const response = await fetch("/api/company", {
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
        });

        if (!response.ok) return;

        const payload = await response.json();
        const company = payload?.data;

        if (!cancelled && payload?.success && company) {
          setCompanyBrand({
            name:
              typeof company.name === "string" && company.name.trim()
                ? company.name.trim()
                : "PT. Mitra Garam Bogatama",
            logo:
              typeof company.logo === "string" && company.logo.trim()
                ? company.logo.trim()
                : null,
          });
        }
      } catch (error) {
        console.error("[Header] Gagal memuat identitas perusahaan:", error);
      }
    };

    void loadCompanyBrand();

    return () => {
      cancelled = true;
    };
  }, []);

  // =========================================================
  // DIGITAL CLOCK
  // =========================================================

  useEffect(() => {
    setCurrentDateTime(new Date());

    const interval = window.setInterval(() => {
      setCurrentDateTime(new Date());
    }, 15_000);

    return () => window.clearInterval(interval);
  }, []);

  const digitalTime = currentDateTime
    ? new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(currentDateTime)
    : "--:--";

  const digitalDate = currentDateTime
    ? new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric",
      }).format(currentDateTime)
    : "Memuat tanggal...";

  // =========================================================
  // CURRENT USER
  // =========================================================

  useEffect(() => {
    let cancelled = false;

    const loadCurrentUser = async () => {
      try {
        setUserRoleLoading(true);

        const response = await fetch("/api/me", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
        });

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const payload = await response.json();

        const user =
          payload?.user ??
          payload?.data?.user ??
          payload?.data ??
          payload ??
          {};

        const role = String(user?.role ?? payload?.role ?? "")
          .trim()
          .toUpperCase();

        const currentId =
          user?.id !== null && user?.id !== undefined
            ? String(user.id).trim()
            : null;

        if (!cancelled) {
          setUserRole(role || null);
          currentUserIdRef.current = currentId || null;
          setCurrentUserId(currentId || null);
        }
      } catch (error) {
        console.error("[Header] Gagal mengambil data user:", error);

        if (!cancelled) {
          setUserRole(null);
          currentUserIdRef.current = null;
          setCurrentUserId(null);
        }
      } finally {
        if (!cancelled) setUserRoleLoading(false);
      }
    };

    void loadCurrentUser();

    return () => {
      cancelled = true;
    };
  }, []);

  // =========================================================
  // HEARTBEAT
  // =========================================================

  useEffect(() => {
    let cancelled = false;
    let requestInProgress = false;
    let activeController: AbortController | null = null;

    const sendHeartbeat = async () => {
      if (cancelled || requestInProgress) return;

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return;
      }

      requestInProgress = true;
      const controller = new AbortController();
      activeController = controller;
      const timeout = window.setTimeout(() => controller.abort(), 10_000);

      try {
        const response = await fetch("/api/me/heartbeat", {
          method: "POST",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`Heartbeat gagal: HTTP ${response.status}`);
        }
      } catch (error) {
        const isAbort =
          controller.signal.aborted ||
          (error instanceof Error && error.name === "AbortError");

        if (!cancelled && !isAbort) {
          console.error("[Header] Gagal mengirim heartbeat:", error);
        }
      } finally {
        window.clearTimeout(timeout);
        if (activeController === controller) activeController = null;
        requestInProgress = false;
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void sendHeartbeat();
      }
    };

    const onOnline = () => void sendHeartbeat();

    void sendHeartbeat();

    const interval = window.setInterval(() => {
      void sendHeartbeat();
    }, 15_000);

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      activeController?.abort();
      activeController = null;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  // =========================================================
  // ONLINE USERS
  // =========================================================

  useEffect(() => {
    let cancelled = false;
    let requestInProgress = false;
    let activeController: AbortController | null = null;

    const loadOnlineUsers = async () => {
      if (cancelled || requestInProgress) return;

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setOnlineUsers([]);
        setOnlineUsersLoading(false);
        return;
      }

      requestInProgress = true;
      const controller = new AbortController();
      activeController = controller;
      let timedOut = false;

      const timeout = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 10_000);

      try {
        const response = await fetch("/api/chat/users", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const payload = (await response.json()) as OnlineUsersResponse;

        if (payload?.success === false || !Array.isArray(payload?.users)) {
          throw new Error("Format respons /api/chat/users tidak sesuai");
        }

        const apiCurrentUserId =
          payload.currentUser?.id !== null &&
          payload.currentUser?.id !== undefined
            ? String(payload.currentUser.id).trim()
            : "";

        const ownId =
          apiCurrentUserId || currentUserIdRef.current || currentUserId || "";

        const ownUsername = String(
          payload.currentUser?.username ?? ""
        )
          .trim()
          .toLowerCase();

        const currentlyOnline = payload.users.filter((user) => {
          if (!user || user.online !== true) return false;

          const onlineUserId = String(user.id ?? "").trim();
          const onlineUsername = String(user.username ?? "")
            .trim()
            .toLowerCase();

          if (ownId && onlineUserId && onlineUserId === ownId) return false;

          if (
            !ownId &&
            ownUsername &&
            onlineUsername &&
            onlineUsername === ownUsername
          ) {
            return false;
          }

          return true;
        });

        if (!cancelled) setOnlineUsers(currentlyOnline);
      } catch (error) {
        const isAbort =
          controller.signal.aborted ||
          (error instanceof Error && error.name === "AbortError");

        // Abort karena timeout/unmount bukan kegagalan aplikasi.
        // Pertahankan daftar online terakhir agar UI tidak berkedip kosong.
        if (!isAbort) {
          if (!cancelled) setOnlineUsers([]);
          console.error("[Header] Gagal memuat user online:", error);
        } else if (timedOut && !cancelled) {
          // Timeout ditangani diam-diam; polling berikutnya akan mencoba lagi.
        }
      } finally {
        window.clearTimeout(timeout);
        if (activeController === controller) activeController = null;
        requestInProgress = false;
        if (!cancelled) setOnlineUsersLoading(false);
      }
    };

    void loadOnlineUsers();

    const interval = window.setInterval(() => {
      if (!document.hidden && navigator.onLine) void loadOnlineUsers();
    }, 15_000);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void loadOnlineUsers();
      }
    };

    const onOnline = () => void loadOnlineUsers();

    const onOffline = () => {
      setOnlineUsers([]);
      setOnlineUsersLoading(false);
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      activeController?.abort();
      activeController = null;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // =========================================================
  // ACCESS & BACK BUTTON
  // =========================================================

  const isStaffOutlet = userRole === "STAFF_OUTLET";

  useEffect(() => {
    if (!isStaffOutlet) return;
    setGlobalSearchOpen(false);
    setGlobalSearchQuery("");
    setGlobalSearchResults([]);
    setNotificationOpen(false);
    setFilterOpen(false);
    setPushNotification(null);
    setIslandAlertExpanded(false);
  }, [isStaffOutlet]);

  const isStaffOutletAtManufacture =
    isStaffOutlet && pathname === "/manufacture";

  const backButtonDisabled =
    userRoleLoading ||
    userRole === null ||
    isStaffOutletAtManufacture ||
    (!isStaffOutlet && !canGoBack);

  useEffect(() => {
    const syncModalState = () => {
      const body = document.body;

      const isOpen =
        body.dataset.modalOpen === "true" ||
        Boolean(
          document.querySelector(
            '[data-modal="true"], [role="dialog"][aria-modal="true"]'
          )
        );

      setModalOpen(isOpen);
    };

    syncModalState();

    const observer = new MutationObserver(syncModalState);

    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["data-modal-open", "class"],
      childList: true,
      subtree: true,
    });

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const syncHistoryState = () => {
      setCanGoBack(window.history.length > 1);
    };

    syncHistoryState();

    window.addEventListener("popstate", syncHistoryState);
    window.addEventListener("pushstate", syncHistoryState as EventListener);
    window.addEventListener(
      "replacestate",
      syncHistoryState as EventListener
    );

    return () => {
      window.removeEventListener("popstate", syncHistoryState);
      window.removeEventListener(
        "pushstate",
        syncHistoryState as EventListener
      );
      window.removeEventListener(
        "replacestate",
        syncHistoryState as EventListener
      );
    };
  }, [pathname]);

  const goBack = () => {
    if (userRoleLoading || userRole === null) return;

    if (isStaffOutlet) {
      if (pathname !== "/manufacture") {
        router.replace("/manufacture");
      }
      return;
    }

    if (canGoBack) {
      router.back();
      return;
    }

    router.push("/outlet/dashboard");
  };

  // =========================================================
  // LOAD NOTIFICATIONS
  // =========================================================

  const loadNotifications = useCallback(async (silent = false) => {
    if (!silent) setNotificationLoading(true);

    setNotificationError("");

    try {
      const response = await fetch("/api/notifications", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const payload = (await response.json()) as
        | NotificationsResponse
        | NotificationItem[];

      const nextNotifications = normalizeNotifications(payload);
      const seen = seenNotificationIdsRef.current;

      if (seen === null) {
        const nextSeen = new Set(
          nextNotifications.map((item) => String(item.id))
        );

        seenNotificationIdsRef.current = nextSeen;

        const recentNotification = nextNotifications
          .filter((item) => {
            if (item.read === true || item.readAt) return false;

            const createdAt = new Date(item.createdAt).getTime();

            return (
              Number.isFinite(createdAt) &&
              Date.now() - createdAt >= 0 &&
              Date.now() - createdAt <= 2 * 60 * 1000
            );
          })
          .sort(
            (a, b) =>
              new Date(b.createdAt).getTime() -
              new Date(a.createdAt).getTime()
          )[0];

        if (recentNotification) {
          setPushNotification(recentNotification);
        }
      } else {
        const fresh = nextNotifications
          .filter(
            (item) =>
              !seen.has(String(item.id)) &&
              item.read !== true &&
              !item.readAt
          )
          .sort(
            (a, b) =>
              new Date(b.createdAt).getTime() -
              new Date(a.createdAt).getTime()
          );

        nextNotifications.forEach((item) => {
          seen.add(String(item.id));
        });

        if (fresh.length > 0) {
          setPushNotification(fresh[0]);
        }
      }

      setNotifications(nextNotifications);
    } catch (error) {
      console.error("[Header] Gagal memuat notifikasi:", error);

      if (!silent) {
        setNotificationError(
          "Pemberitahuan gagal dimuat. Silakan coba lagi."
        );
      }
    } finally {
      if (!silent) setNotificationLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications(true);

    const interval = window.setInterval(() => {
      void loadNotifications(true);
    }, 15_000);

    return () => window.clearInterval(interval);
  }, [loadNotifications]);

  // =========================================================
  // STATUS ACTIVITY
  // =========================================================

  useEffect(() => {
    let cancelled = false;

    const pollStatusActivity = async () => {
      if (statusPollingRef.current) return;
      statusPollingRef.current = true;

      try {
        const response = await fetch("/api/status", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
        });

        if (!response.ok) return;

        const payload = await response.json();

        if (payload?.success !== true || !Array.isArray(payload.statuses)) {
          return;
        }

        const currentUserId = String(payload.currentUser?.id ?? "");
        const nextSnapshot = new Set<string>();
        const detected: StatusActivity[] = [];

        for (const post of payload.statuses) {
          const postId = Number(post?.id);
          if (!Number.isSafeInteger(postId) || postId <= 0) continue;

          const authorId = String(post?.author?.id ?? "");
          const postKey = `status-post-${postId}`;
          nextSnapshot.add(postKey);

          const postCreatedAt = post?.createdAt
            ? new Date(post.createdAt).toISOString()
            : new Date().toISOString();

          if (authorId && authorId !== currentUserId) {
            detected.push({
              id: postKey,
              kind: "POST",
              title: "Postingan status baru",
              message:
                String(post?.content ?? "").trim() ||
                "Membagikan foto pada Status.",
              actor: String(
                post?.author?.fullname || post?.author?.username || "User"
              ),
              createdAt: postCreatedAt,
              postId,
            });
          }

          const comments = Array.isArray(post?.comments)
            ? post.comments
            : [];

          for (const comment of comments) {
            const commentId = String(comment?.id ?? "");
            if (!commentId) continue;

            const commentKey = `status-comment-${commentId}`;
            nextSnapshot.add(commentKey);

            const commentAuthorId = String(comment?.author?.id ?? "");

            if (commentAuthorId && commentAuthorId !== currentUserId) {
              detected.push({
                id: commentKey,
                kind: "COMMENT",
                title: "Komentar status baru",
                message:
                  String(comment?.content ?? "").trim() ||
                  "Mengirim komentar pada postingan.",
                actor: String(
                  comment?.author?.fullname ||
                    comment?.author?.username ||
                    "User"
                ),
                createdAt: comment?.createdAt
                  ? new Date(comment.createdAt).toISOString()
                  : new Date().toISOString(),
                postId,
              });
            }
          }

          const likes = Array.isArray(post?.likes) ? post.likes : [];

          for (const like of likes) {
            const liker =
              like?.user ?? like?.author ?? like?.liker ?? null;

            const likerId = String(
              like?.userId ??
                like?.authorId ??
                like?.likerId ??
                liker?.id ??
                ""
            );

            if (!likerId) continue;

            const likeIdentity = String(like?.id ?? likerId);
            const likeKey = `status-like-${postId}-${likeIdentity}`;
            nextSnapshot.add(likeKey);

            if (
              authorId &&
              authorId === currentUserId &&
              likerId !== currentUserId
            ) {
              detected.push({
                id: likeKey,
                kind: "LIKE",
                title: "Status mendapatkan like",
                message: "Menyukai postingan status Anda.",
                actor: String(
                  liker?.fullname ||
                    liker?.name ||
                    liker?.username ||
                    like?.fullname ||
                    like?.username ||
                    "Pengguna"
                ),
                createdAt: like?.createdAt
                  ? new Date(like.createdAt).toISOString()
                  : postCreatedAt,
                postId,
              });
            }
          }
        }

        if (cancelled) return;

        const previousSnapshot = statusSnapshotRef.current;

        if (previousSnapshot === null) {
          statusSnapshotRef.current = nextSnapshot;
          return;
        }

        const fresh = detected
          .filter((activity) => !previousSnapshot.has(activity.id))
          .sort(
            (a, b) =>
              new Date(b.createdAt).getTime() -
              new Date(a.createdAt).getTime()
          );

        statusSnapshotRef.current = nextSnapshot;

        if (fresh.length > 0) {
          setStatusActivities((previous) => {
            const existing = new Set(previous.map((item) => item.id));

            return [
              ...fresh.filter((item) => !existing.has(item.id)),
              ...previous,
            ].slice(0, 50);
          });

          setStatusUnreadIds((previous) => {
            const next = new Set(previous);
            fresh.forEach((item) => next.add(item.id));
            return next;
          });

          const latestActivity = fresh[0];

          setPushNotification({
            id: latestActivity.id,
            type: "STATUS_ACTIVITY",
            title: latestActivity.title,
            message: `${latestActivity.actor}: ${latestActivity.message}`,
            createdAt: latestActivity.createdAt,
            read: false,
            link: `/status?post=${latestActivity.postId}`,
          });
        }
      } catch (error) {
        console.error("[HEADER_STATUS_ACTIVITY]", error);
      } finally {
        statusPollingRef.current = false;
      }
    };

    void pollStatusActivity();

    const interval = window.setInterval(() => {
      if (!document.hidden && navigator.onLine) void pollStatusActivity();
    }, 15_000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, []);

  // =========================================================
  // NOTIFICATION INTERACTIONS
  // =========================================================

  useEffect(() => {
    if (!notificationOpen) return;

    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;

      if (
        notificationRef.current &&
        target &&
        !notificationRef.current.contains(target)
      ) {
        setNotificationOpen(false);
        setFilterOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNotificationOpen(false);
        setFilterOpen(false);
        notificationButtonRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [notificationOpen]);

  useEffect(() => {
    if (!pushNotification) {
      setIslandAlertExpanded(false);
      return;
    }

    setIslandAlertExpanded(true);

    const timeout = window.setTimeout(() => {
      setIslandAlertExpanded(false);
      setPushNotification(null);
    }, 7_000);

    return () => window.clearTimeout(timeout);
  }, [pushNotification]);

  const openPushNotification = () => {
    if (!pushNotification) return;

    const notification = pushNotification;

    setPushNotification(null);
    setIslandAlertExpanded(false);

    if (notification.type === "STATUS_ACTIVITY") {
      const activityId = String(notification.id);

      setStatusUnreadIds((previous) => {
        const next = new Set(previous);
        next.delete(activityId);
        return next;
      });

      if (notification.link) {
        router.push(notification.link);
      } else {
        router.push("/status");
      }

      return;
    }

    void openNotification(notification);
  };

  const unreadCount = useMemo(
    () =>
      notifications.filter(
        (item) => item.read !== true && !item.readAt
      ).length,
    [notifications]
  );

  const hasUnread = unreadCount > 0;

  // =========================================================
  // FILTER NOTIFICATIONS
  // =========================================================

  const filteredNotifications = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    let startDate: Date | null = null;
    let endDate: Date | null = null;

    const now = new Date();

    if (dateFilter === "today") {
      startDate = startOfDay(now);
      endDate = endOfDay(now);
    }

    if (dateFilter === "7days") {
      const date = new Date(now);
      date.setDate(date.getDate() - 6);
      startDate = startOfDay(date);
      endDate = endOfDay(now);
    }

    if (dateFilter === "30days") {
      const date = new Date(now);
      date.setDate(date.getDate() - 29);
      startDate = startOfDay(date);
      endDate = endOfDay(now);
    }

    if (dateFilter === "custom" && customStartDate) {
      startDate = startOfDay(new Date(`${customStartDate}T00:00:00`));
    }

    if (dateFilter === "custom" && customEndDate) {
      endDate = endOfDay(new Date(`${customEndDate}T00:00:00`));
    }

    return notifications.filter((item) => {
      const searchableText = [
        item.title,
        item.message,
        item.description,
        item.type,
        getNotificationActor(item),
        getPurchaseLabel(item),
        getTransferLabel(item),
        item.transferNumber,
        item.purchase?.poNumber,
        item.outletPurchase?.poNumber,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (query && !searchableText.includes(query)) return false;
      if (!startDate && !endDate) return true;

      const createdAt = new Date(item.createdAt);

      if (Number.isNaN(createdAt.getTime())) return false;
      if (startDate && createdAt < startDate) return false;
      if (endDate && createdAt > endDate) return false;

      return true;
    });
  }, [
    notifications,
    searchQuery,
    dateFilter,
    customStartDate,
    customEndDate,
  ]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || dateFilter !== "all";

  const resetFilters = () => {
    setSearchQuery("");
    setDateFilter("all");
    setCustomStartDate("");
    setCustomEndDate("");
  };

  const dateFilterLabel = useMemo(() => {
    switch (dateFilter) {
      case "today":
        return "Hari ini";
      case "7days":
        return "7 hari";
      case "30days":
        return "30 hari";
      case "custom":
        if (customStartDate && customEndDate) {
          return `${formatDateLabel(customStartDate)} — ${formatDateLabel(
            customEndDate
          )}`;
        }
        if (customStartDate) {
          return `Mulai ${formatDateLabel(customStartDate)}`;
        }
        if (customEndDate) {
          return `Sampai ${formatDateLabel(customEndDate)}`;
        }
        return "Custom";
      default:
        return "Semua tanggal";
    }
  }, [dateFilter, customStartDate, customEndDate]);

  // =========================================================
  // MARK ALL AS READ
  // =========================================================

  const markAllAsRead = async () => {
    if (markingRead || unreadCount === 0) return;

    setMarkingRead(true);

    try {
      const response = await fetch("/api/notifications/read-all", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const now = new Date().toISOString();

      setNotifications((current) =>
        current.map((item) => ({
          ...item,
          read: true,
          readAt: item.readAt ?? now,
        }))
      );
    } catch {
      setNotificationError(
        "Gagal menandai semua pemberitahuan sebagai dibaca."
      );
    } finally {
      setMarkingRead(false);
    }
  };

  // =========================================================
  // CLEAR NOTIFICATIONS
  // =========================================================

  const clearNotifications = async () => {
    if (clearingNotifications || notifications.length === 0) return;

    setClearConfirmOpen(false);
    setClearingNotifications(true);
    setNotificationError("");

    try {
      const response = await fetch("/api/notifications", {
        method: "DELETE",
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });

      const payload = await response.json().catch(() => ({}));

      if (
        !response.ok ||
        payload?.ok === false ||
        payload?.success === false
      ) {
        throw new Error(
          payload?.message ||
            payload?.error ||
            `HTTP ${response.status}`
        );
      }

      setNotifications([]);
      setStatusActivities([]);
      setStatusUnreadIds(new Set());
      seenNotificationIdsRef.current = new Set();
      setPushNotification(null);
      setIslandAlertExpanded(false);
      setSearchQuery("");
      setDateFilter("all");
      setCustomStartDate("");
      setCustomEndDate("");
    } catch (error) {
      setNotificationError(
        error instanceof Error
          ? error.message
          : "Gagal membersihkan notifikasi."
      );
    } finally {
      setClearingNotifications(false);
    }
  };

  // =========================================================
  // DELETE SINGLE NOTIFICATION
  // =========================================================

  const deleteNotification = async (item: NotificationItem) => {
    const notificationId = String(item.id);

    if (!notificationId || deletingNotificationId !== null) return;

    setDeletingNotificationId(notificationId);
    setNotificationError("");

    try {
      const response = await fetch("/api/notifications", {
        method: "DELETE",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ notificationId: item.id }),
      });

      const payload = await response.json().catch(() => ({}));

      if (
        !response.ok ||
        payload?.ok === false ||
        payload?.success === false
      ) {
        throw new Error(
          payload?.message ||
            payload?.error ||
            `Gagal menghapus notifikasi (HTTP ${response.status})`
        );
      }

      setNotifications((current) =>
        current.filter((notification) => String(notification.id) !== notificationId)
      );

      setStatusActivities((current) =>
        current.filter((activity) => activity.id !== notificationId)
      );
      setStatusUnreadIds((current) => {
        const next = new Set(current);
        next.delete(notificationId);
        return next;
      });

      if (pushNotification && String(pushNotification.id) === notificationId) {
        setPushNotification(null);
        setIslandAlertExpanded(false);
      }

      seenNotificationIdsRef.current?.add(notificationId);
    } catch (error) {
      setNotificationError(
        error instanceof Error
          ? error.message
          : "Gagal menghapus notifikasi."
      );
    } finally {
      setDeletingNotificationId(null);
    }
  };

  // =========================================================
  // OPEN NOTIFICATION
  // =========================================================

  const openNotification = async (item: NotificationItem) => {
    const link = getNotificationLink(item);
    const notificationId = String(item.id);

    const alreadyRead = item.read === true || Boolean(item.readAt);
    const optimisticReadAt = item.readAt ?? new Date().toISOString();

    setNotificationOpen(false);
    setFilterOpen(false);
    setNotificationError("");

    if (alreadyRead) {
      if (link) router.push(link);
      return;
    }

    setNotifications((current) =>
      current.map((notification) =>
        String(notification.id) === notificationId
          ? {
              ...notification,
              read: true,
              readAt: optimisticReadAt,
            }
          : notification
      )
    );

    try {
      const response = await fetch("/api/notifications", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          notificationId: item.id,
        }),
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      let payload: {
        readAt?: string | null;
        success?: boolean;
      } = {};

      try {
        payload = await response.json();
      } catch {
        // Respons kosong tetap dianggap berhasil jika HTTP OK.
      }

      if (payload.success === false) {
        throw new Error("API gagal menandai notifikasi sebagai dibaca");
      }

      const readAt = payload.readAt ?? optimisticReadAt;

      setNotifications((current) =>
        current.map((notification) =>
          String(notification.id) === notificationId
            ? {
                ...notification,
                read: true,
                readAt,
              }
            : notification
        )
      );
    } catch (error) {
      console.error(
        "[Header] Gagal menandai notifikasi sebagai dibaca:",
        error
      );
    } finally {
      if (link) router.push(link);
    }
  };

  // =========================================================
  // LOGOUT
  // =========================================================

  const handleLogout = async () => {
    try {
      await fetch("/api/logout", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      });
    } catch {
      // Tetap arahkan ke login.
    } finally {
      window.location.href = "/login";
    }
  };

  if (modalOpen) return null;

  // =========================================================
  // RENDER
  // =========================================================

  return (
    <>
      <header className="mgb-app-header sticky top-0 z-40 h-[74px] w-full bg-transparent">
        <div className="relative flex h-full items-center justify-between gap-2 px-3 md:px-6">
          {/* LEFT SIDE */}
          <div className="flex min-w-0 items-center gap-2.5 md:gap-3">
            <button
              type="button"
              onClick={goBack}
              disabled={backButtonDisabled}
              aria-label="Kembali"
              title={
                userRoleLoading
                  ? "Memeriksa akses..."
                  : userRole === null
                    ? "Akses belum tersedia"
                    : isStaffOutlet
                      ? pathname === "/manufacture"
                        ? "Sudah di halaman utama Manufacture"
                        : "Kembali ke Manufacture"
                      : canGoBack
                        ? "Kembali"
                        : "Tidak ada halaman sebelumnya"
              }
              className={[
                "mgb-header-control group flex h-10 w-10 shrink-0 items-center justify-center",
                "rounded-[15px] border backdrop-blur-2xl",
                "shadow-[0_4px_18px_rgba(15,23,42,0.04)]",
                "transition-all duration-300 active:scale-95",
                userRoleLoading || userRole === null
                  ? "cursor-wait border-white/20 bg-white/10 text-slate-300 dark:border-white/10 dark:bg-slate-900/20 dark:text-slate-600"
                  : isStaffOutlet
                    ? pathname === "/manufacture"
                      ? "cursor-not-allowed border-white/20 bg-white/10 text-slate-300 dark:border-white/10 dark:bg-slate-900/20"
                      : "border-white/40 bg-white/25 text-emerald-700 hover:border-emerald-300 hover:bg-white/50 dark:border-white/10 dark:bg-slate-900/25 dark:text-emerald-400 dark:hover:bg-slate-800/60"
                    : canGoBack
                      ? "border-white/40 bg-white/25 text-emerald-700 hover:border-emerald-300 hover:bg-white/50 dark:border-white/10 dark:bg-slate-900/25 dark:text-emerald-400 dark:hover:bg-slate-800/60"
                      : "cursor-not-allowed border-white/20 bg-white/10 text-slate-300 dark:border-white/10 dark:bg-slate-900/20",
              ].join(" ")}
            >
              <ArrowLeft
                size={18}
                strokeWidth={2.5}
                className="transition-transform group-hover:-translate-x-0.5"
              />
            </button>

            <button
              type="button"
              onClick={() => router.push("/home")}
              aria-label="Portal aplikasi"
              title="Portal aplikasi"
              className="mgb-header-control flex h-10 w-10 shrink-0 items-center justify-center rounded-[15px] border border-white/40 bg-white/25 text-emerald-700 transition hover:bg-white/60 dark:border-white/10 dark:bg-slate-900/25 dark:text-emerald-400"
            >
              <LayoutGrid size={19} />
            </button>

            <button
              type="button"
              onClick={onMenuClick}
              aria-label="Buka menu"
              title="Menu"
              className="mgb-header-control group flex h-10 w-10 shrink-0 items-center justify-center rounded-[15px] border border-white/40 bg-white/25 text-emerald-700 shadow-[0_4px_18px_rgba(15,23,42,0.04)] backdrop-blur-2xl transition-all duration-300 hover:border-emerald-300 hover:bg-white/50 active:scale-95 dark:border-white/10 dark:bg-slate-900/25 dark:text-emerald-400 dark:hover:bg-slate-800/60"
            >
              <Menu
                size={19}
                strokeWidth={2.5}
                className="transition-transform duration-300 group-hover:rotate-90"
              />
            </button>

            <div className="hidden items-center gap-3 sm:flex">
              <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[15px] border border-white/50 bg-white/35 p-1.5 shadow-[0_5px_20px_rgba(15,23,42,0.06)] backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/40">
                {companyBrand.logo ? (
                  <img
                    src={companyBrand.logo}
                    alt={`Logo ${companyBrand.name}`}
                    className="h-full w-full object-contain"
                    onError={() =>
                      setCompanyBrand((current) => ({
                        ...current,
                        logo: null,
                      }))
                    }
                  />
                ) : (
                  <span className="text-xs font-black tracking-tight text-emerald-800 dark:text-emerald-400">
                    MGB
                  </span>
                )}
              </div>

              <div className="hidden min-w-0 md:block">
                <div className="max-w-[230px] truncate text-[13px] font-black tracking-tight text-slate-800 dark:text-slate-100">
                  {companyBrand.name}
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  </span>
                  <span className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">
                    ERP Dashboard
                  </span>
                </div>
              </div>
            </div>
          {/* GLOBAL SEARCH — tidak tersedia untuk STAFF_OUTLET */}
          {!userRoleLoading && !isStaffOutlet && (
          <div
            ref={globalSearchRef}
            className="relative z-[120] shrink-0"
          >
            <div
              className={[
                "relative flex h-10 items-center overflow-visible rounded-2xl",
                "border border-white/50 bg-white/45 shadow-[0_5px_24px_rgba(15,23,42,0.07)]",
                "backdrop-blur-2xl transition-[width,background,box-shadow] duration-300",
                "dark:border-white/10 dark:bg-slate-900/45",
                globalSearchOpen
                  ? "w-[min(56vw,360px)] sm:w-[min(34vw,420px)]"
                  : "w-10",
              ].join(" ")}
            >
              <button
                type="button"
                aria-label={globalSearchOpen ? "Tutup pencarian global" : "Buka pencarian global"}
                title="Cari dokumen"
                onClick={() => {
                  if (globalSearchOpen) {
                    setGlobalSearchOpen(false);
                    setGlobalSearchQuery("");
                    setGlobalSearchResults([]);
                  } else {
                    setGlobalSearchOpen(true);
                  }
                }}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-emerald-700 transition-colors hover:bg-emerald-500/10 dark:text-emerald-400"
              >
                {globalSearchOpen ? <X size={18} /> : <Search size={19} strokeWidth={2.4} />}
              </button>

              <div
                className={[
                  "min-w-0 flex-1 transition-all duration-300",
                  globalSearchOpen ? "mr-3 opacity-100" : "pointer-events-none w-0 opacity-0",
                ].join(" ")}
              >
                <input
                  ref={globalSearchInputRef}
                  value={globalSearchQuery}
                  onChange={(event) => setGlobalSearchQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && globalSearchResults[0]) {
                      openGlobalSearchResult(globalSearchResults[0].href);
                    }
                  }}
                  placeholder="Cari kode atau nama dokumen..."
                  aria-label="Pencarian global dokumen"
                  tabIndex={globalSearchOpen ? 0 : -1}
                  className="h-9 w-full min-w-0 bg-transparent text-[12px] font-semibold text-slate-800 outline-none placeholder:font-medium placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            {globalSearchOpen && globalSearchQuery.trim().length >= 2 && (
              <div className="absolute left-0 top-[calc(100%+10px)] z-[300] max-h-[min(68vh,520px)] w-[min(86vw,420px)] overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-[0_22px_70px_rgba(15,23,42,0.18)] backdrop-blur-2xl dark:border-slate-700/80 dark:bg-[#101a2b]/95">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-700/70">
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.13em] text-slate-700 dark:text-slate-200">Hasil pencarian</p>
                    <p className="mt-0.5 text-[10px] text-slate-400">Dokumen dan data di MGB ERP</p>
                  </div>
                  {globalSearchLoading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-500/25 border-t-emerald-600" />}
                </div>

                <div className="max-h-[420px] overflow-y-auto p-2">
                  {globalSearchLoading && globalSearchResults.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-slate-400">Sedang mencari data...</div>
                  ) : globalSearchError ? (
                    <div className="px-4 py-8 text-center text-xs text-rose-500">{globalSearchError}</div>
                  ) : globalSearchResults.length === 0 ? (
                    <div className="px-4 py-8 text-center">
                      <Search size={22} className="mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Tidak ada hasil yang cocok</p>
                      <p className="mt-1 text-[10px] text-slate-400">Coba kode dokumen atau kata kunci lain.</p>
                    </div>
                  ) : (
                    globalSearchResults.map((result) => (
                      <button
                        type="button"
                        key={result.id}
                        onClick={() => openGlobalSearchResult(result.href)}
                        className="group flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-emerald-50 dark:hover:bg-emerald-500/10"
                      >
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                          <Search size={15} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12px] font-bold text-slate-800 group-hover:text-emerald-700 dark:text-slate-100 dark:group-hover:text-emerald-300">{result.title}</span>
                          <span className="mt-1 block truncate text-[10px] text-slate-500 dark:text-slate-400">{result.subtitle}</span>
                          <span className="mt-1.5 inline-flex rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-400">{result.category}</span>
                        </span>
                        <ChevronRight size={15} className="mt-2 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-600" />
                      </button>
                    ))
                  )}
                </div>
                {globalSearchResults.length > 0 && (
                  <div className="border-t border-slate-100 px-4 py-2 text-[9px] text-slate-400 dark:border-slate-700/70">
                    Menampilkan maksimal 30 hasil · Tekan Enter untuk membuka hasil pertama
                  </div>
                )}
              </div>
            )}
          </div>
          )}

          </div>

          {/* CENTER — DYNAMIC ISLAND / NOTIFICATION CENTER */}
          {!userRoleLoading && !isStaffOutlet && (
          <div
            ref={notificationRef}
            className="absolute left-1/2 top-1/2 z-[80] -translate-x-1/2 -translate-y-1/2"
            onMouseEnter={() => setIslandHovered(true)}
            onMouseLeave={() => setIslandHovered(false)}
          >
            <div className="relative flex items-center justify-center">
              <button
                ref={notificationButtonRef}
                type="button"
                onClick={(event) => {
                  if (event.detail >= 2) {
                    setNotificationOpen(false);
                    setFilterOpen(false);
                    setPushNotification(null);
                    setIslandAlertExpanded(false);
                    router.push("/status");
                    return;
                  }

                  setNotificationOpen((current) => !current);
                  setFilterOpen(false);

                  if (!notificationOpen) {
                    void loadNotifications(true);
                  }
                }}
                aria-expanded={notificationOpen || islandAlertExpanded}
                aria-haspopup="dialog"
                aria-live="polite"
                aria-label="Dynamic Island. Klik untuk membuka pemberitahuan."
                title="Klik untuk pemberitahuan • Klik dua kali untuk Status"
                className={[
                  "mgb-dynamic-island relative isolate flex items-center justify-center overflow-hidden",
                  "rounded-full border border-white/[0.07]",
                  "bg-[var(--erp-tone-040305)] text-white",
                  "shadow-[0_8px_28px_rgba(0,0,0,0.32),inset_0_1px_1px_rgba(255,255,255,0.09)]",
                  "ring-1 ring-black/20 transition-[width,height,border-radius,box-shadow] duration-500",
                  "ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96]",
                  "focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70",
                  islandAlertExpanded && pushNotification
                    ? "h-[68px] w-[min(520px,calc(100vw-28px))] rounded-[26px] px-5"
                    : notificationOpen
                      ? "h-[46px] w-[min(284px,calc(100vw-28px))] px-4"
                      : islandHovered
                        ? "h-[44px] w-[min(258px,calc(100vw-28px))] px-4"
                        : "h-[36px] w-[116px] px-3",
                ].join(" ")}
              >
                <span className="pointer-events-none absolute inset-[2px] rounded-full bg-gradient-to-b from-white/[0.045] via-transparent to-transparent" />

                {!islandAlertExpanded && (
                  <span
                    className={[
                      "absolute right-[14px] top-1/2 flex -translate-y-1/2 items-center justify-center rounded-full",
                      "mgb-island-lens bg-[var(--erp-tone-131115)] shadow-[inset_0_1px_3px_rgba(0,0,0,0.9)]",
                      "transition-all duration-500",
                      islandExpanded ? "h-[26px] w-[26px]" : "h-[21px] w-[21px]",
                    ].join(" ")}
                  >
                    <span className="relative h-[11px] w-[11px] rounded-full bg-[var(--erp-tone-0b090c)] ring-1 ring-white/[0.04]">
                      <span className="absolute left-[2px] top-[2px] h-[3px] w-[3px] rounded-full bg-[var(--erp-tone-3a2e43)]/80 blur-[0.3px]" />
                      <span className="absolute bottom-[1px] right-[1px] h-[3px] w-[3px] rounded-full bg-emerald-300/20" />
                    </span>
                  </span>
                )}

                {!islandAlertExpanded && (islandHovered || notificationOpen) && (
                  <span className="absolute left-[18px] top-1/2 flex -translate-y-1/2 items-center gap-2.5 animate-in fade-in slide-in-from-left-1 duration-300">
                    <span className="flex items-center gap-[4px]">
                      <span className="h-[5px] w-[5px] rounded-full bg-emerald-300 shadow-[0_0_7px_rgba(110,231,183,0.9)]" />
                      <span className="h-[5px] w-[5px] rounded-full bg-emerald-300/55" />
                      <span className="h-[5px] w-[5px] rounded-full bg-emerald-300/25" />
                    </span>
                    <span className="text-[9px] font-black uppercase tracking-[0.16em] text-emerald-300">
                      {notificationOpen ? "NOTIFICATIONS" : "MGB ERP"}
                    </span>
                  </span>
                )}

                {islandAlertExpanded && pushNotification && (
                  <span className="relative flex w-full min-w-0 items-center gap-3 animate-in fade-in zoom-in-[0.98] duration-300">
                    <span className="relative flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[13px] border border-emerald-200/20 bg-gradient-to-br from-emerald-300 to-emerald-700 shadow-[0_2px_12px_rgba(16,185,129,0.3)]">
                      <Bell size={17} className="text-white" />
                      <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-[var(--erp-tone-040305)] bg-emerald-300" />
                    </span>

                    <span className="min-w-0 flex-1 text-left">
                      <span className="flex items-center gap-1.5">
                        <span className="block truncate text-[10px] font-black text-emerald-300">
                          {pushNotification.title ||
                            pushNotification.type ||
                            "Pemberitahuan baru"}
                        </span>
                        <span className="shrink-0 rounded-full bg-emerald-400/15 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-wider text-emerald-300">
                          Baru
                        </span>
                      </span>
                      <span className="mt-1 block truncate text-[10px] font-medium text-white/65">
                        {pushNotification.message ||
                          pushNotification.description ||
                          "Ada aktivitas baru di MGB ERP."}
                      </span>
                    </span>

                    <span className="relative flex h-2 w-2 shrink-0">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                    </span>
                  </span>
                )}
              </button>

              {unreadCount + statusUnreadIds.size > 0 &&
                !islandAlertExpanded && (
                  <span className="pointer-events-none absolute -right-[13px] -top-[9px] z-30 flex h-[19px] min-w-[19px] items-center justify-center rounded-full border-[1.5px] border-[var(--erp-tone-040305)] bg-gradient-to-b from-white to-slate-200 px-[5px] text-[9px] font-black tabular-nums text-emerald-800 shadow-[0_2px_8px_rgba(0,0,0,0.25)] ring-1 ring-white/40 animate-in zoom-in duration-300">
                    {unreadCount + statusUnreadIds.size > 99
                      ? "99+"
                      : unreadCount + statusUnreadIds.size}
                  </span>
                )}
            </div>

            {/* PANEL ARROW */}
            {notificationOpen && (
              <div className="pointer-events-none absolute left-1/2 top-[calc(100%+0px)] z-[89] h-4 w-4 -translate-x-1/2 rotate-45 border-l border-t border-slate-200 bg-card dark:border-slate-700 dark:bg-[#111D29]" />
            )}

            {/* ================================================= */}
            {/* PREMIUM NOTIFICATION CENTER */}
            {/* ================================================= */}

            {notificationOpen && (
              <div
                role="dialog"
                aria-label="Pemberitahuan"
                aria-modal="false"
                onClick={(event) => event.stopPropagation()}
                className={[
                  "absolute left-1/2 top-[calc(100%+15px)] z-[90]",
                  "flex max-h-[min(680px,calc(100dvh-90px))]",
                  "w-[min(540px,calc(100vw-20px))] -translate-x-1/2",
                  "flex-col overflow-hidden rounded-[28px]",
                  "mgb-header-popover border border-slate-200/90 bg-[#F8FAFC] text-slate-800",
                  "shadow-[0_28px_90px_rgba(15,23,42,0.22)]",
                  "backdrop-blur-3xl animate-in fade-in slide-in-from-top-2 zoom-in-[0.98] duration-200",
                  "dark:border-slate-700/80 dark:bg-[#101923] dark:text-slate-100",
                  "dark:shadow-[0_30px_100px_rgba(0,0,0,0.55)]",
                ].join(" ")}
              >
                {/* PANEL HEADER */}
                <div className="relative shrink-0 overflow-hidden border-b border-slate-200/80 bg-card px-5 pb-5 pt-5 dark:border-slate-700/80 dark:bg-[#14212D] sm:px-6">
                  <div className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-emerald-300/20 blur-3xl dark:bg-emerald-400/10" />
                  <div className="pointer-events-none absolute -bottom-16 left-20 h-32 w-32 rounded-full bg-cyan-200/30 blur-3xl dark:bg-cyan-400/5" />

                  <div className="relative flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-[17px] bg-gradient-to-br from-[#0F766E] via-emerald-600 to-[#064E3B] text-white shadow-[0_8px_20px_rgba(5,150,105,0.24)]">
                        <Bell size={21} strokeWidth={2.2} />
                        {unreadCount + statusUnreadIds.size > 0 && (
                          <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-[2.5px] border-white bg-rose-500 dark:border-[#14212D]" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[15px] font-black tracking-tight text-slate-900 dark:text-white">
                            Notification Center
                          </h3>
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[8px] font-black uppercase tracking-[0.13em] text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                            MGB ERP
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          Pantau aktivitas dan pembaruan sistem Anda
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setNotificationOpen(false);
                        setFilterOpen(false);
                      }}
                      aria-label="Tutup pemberitahuan"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 transition-all hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 active:scale-95 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-400 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                    >
                      <X size={17} />
                    </button>
                  </div>
                </div>

                {/* SEARCH & FILTER AREA */}
                <div className="shrink-0 border-b border-slate-200/80 bg-white/90 px-5 py-4 dark:border-slate-700/80 dark:bg-[#111D29] sm:px-6">
                  <div className="group flex h-11 items-center gap-2.5 rounded-[14px] border border-slate-200 bg-slate-50 px-3.5 transition-all focus-within:border-emerald-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-500/10 dark:border-slate-700 dark:bg-[#0D1721] dark:focus-within:border-emerald-500/60 dark:focus-within:bg-[#101D29] dark:focus-within:ring-emerald-500/10">
                    <Search
                      size={16}
                      className="shrink-0 text-slate-400 transition-colors group-focus-within:text-emerald-600 dark:group-focus-within:text-emerald-400"
                    />
                    <input
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder="Cari aktivitas, nama, atau nomor transaksi..."
                      className="h-full min-w-0 flex-1 bg-transparent text-[11px] font-medium text-slate-700 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        aria-label="Hapus pencarian"
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/10"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <SlidersHorizontal
                        size={12}
                        className="shrink-0 text-slate-400"
                      />
                      <span className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-slate-400">
                        Filter waktu
                      </span>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="ml-1 shrink-0 text-[9px] font-bold text-rose-500 transition hover:text-rose-600 dark:text-rose-400"
                        >
                          Reset
                        </button>
                      )}
                    </div>

                    <div className="ml-auto flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={markingRead || unreadCount === 0}
                        onClick={() => void markAllAsRead()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[9px] font-extrabold text-emerald-800 transition-all hover:border-emerald-300 hover:bg-emerald-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
                      >
                        <CheckCheck size={12} />
                        {markingRead ? "Memproses..." : "Tandai dibaca"}
                      </button>

                      <button
                        type="button"
                        disabled={
                          notifications.length + statusActivities.length === 0 ||
                          clearingNotifications
                        }
                        onClick={() => setClearConfirmOpen(true)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-100 bg-rose-50/80 px-2.5 text-[9px] font-extrabold text-rose-600 transition-all hover:border-rose-200 hover:bg-rose-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 dark:border-rose-500/15 dark:bg-rose-500/5 dark:text-rose-400 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10"
                      >
                        <Trash2 size={12} />
                        {clearingNotifications ? "Membersihkan..." : "Bersihkan"}
                      </button>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1">
                    {(
                      [
                        ["all", "Semua"],
                        ["today", "Hari ini"],
                        ["7days", "7 hari"],
                        ["30days", "30 hari"],
                        ["custom", "Pilih tanggal"],
                      ] as [DateFilter, string][]
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setDateFilter(value)}
                        className={[
                          "shrink-0 rounded-xl border px-3 py-2 text-[9px] font-extrabold transition-all",
                          dateFilter === value
                            ? "border-emerald-700 bg-emerald-700 text-white shadow-[0_4px_12px_rgba(4,120,87,0.18)] dark:border-emerald-500 dark:bg-emerald-600 dark:text-white"
                            : "border-slate-200 bg-card text-slate-500 hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400 dark:hover:border-emerald-500/30 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300",
                        ].join(" ")}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {dateFilter === "custom" && (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <label className="min-w-0">
                        <span className="mb-1 block text-[9px] font-bold text-slate-500 dark:text-slate-400">
                          Dari tanggal
                        </span>
                        <input
                          type="date"
                          value={customStartDate}
                          onChange={(event) =>
                            setCustomStartDate(event.target.value)
                          }
                          className="h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-[10px] font-semibold text-slate-700 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-[#0D1721] dark:text-slate-200"
                        />
                      </label>
                      <label className="min-w-0">
                        <span className="mb-1 block text-[9px] font-bold text-slate-500 dark:text-slate-400">
                          Sampai tanggal
                        </span>
                        <input
                          type="date"
                          value={customEndDate}
                          onChange={(event) =>
                            setCustomEndDate(event.target.value)
                          }
                          className="h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-[10px] font-semibold text-slate-700 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-[#0D1721] dark:text-slate-200"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* ERROR MESSAGE */}
                {notificationError && (
                  <div className="mx-5 mt-3 flex shrink-0 items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-[10px] leading-relaxed text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300 sm:mx-6">
                    <X size={14} className="mt-0.5 shrink-0" />
                    <span>{notificationError}</span>
                  </div>
                )}

                {/* NOTIFICATION LIST */}
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#F8FAFC] px-5 py-4 dark:bg-[#101923] sm:px-6">
                  {/* BAGIAN INI TETAP DIAM */}
                  <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-700 dark:text-slate-200">
                        Aktivitas terbaru
                      </p>
                      <p className="mt-0.5 text-[9px] text-slate-400">
                        {filteredNotifications.length + statusActivities.length}{" "}
                        aktivitas ditampilkan
                      </p>
                    </div>
                    <span className="rounded-lg border border-slate-200 bg-card px-2 py-1 text-[9px] font-bold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                      {dateFilterLabel}
                    </span>
                  </div>

                  {notificationLoading ? (
                    <div className="flex min-h-0 flex-1 flex-col items-center justify-center py-14">
                      <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-500/10">
                        <RotateCcw
                          size={21}
                          className="animate-spin text-emerald-600 dark:text-emerald-400"
                        />
                      </div>
                      <p className="mt-3 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        Memuat pemberitahuan
                      </p>
                      <p className="mt-1 text-[9px] text-slate-400">
                        Mengambil aktivitas terbaru...
                      </p>
                    </div>
                  ) : filteredNotifications.length === 0 &&
                    statusActivities.length === 0 ? (
                    <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-[22px] border border-dashed border-slate-300 bg-white/70 px-5 py-12 text-center dark:border-slate-700 dark:bg-slate-900/30">
                      <div className="relative flex h-[68px] w-[68px] items-center justify-center rounded-[23px] border border-slate-200 bg-gradient-to-br from-white to-slate-100 text-slate-400 shadow-sm dark:border-slate-700 dark:from-slate-800 dark:to-slate-900 dark:text-slate-500">
                        <Bell size={27} strokeWidth={1.7} />
                        <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-emerald-100 text-emerald-700 dark:border-slate-900 dark:bg-emerald-500/20 dark:text-emerald-300">
                          <Check size={12} />
                        </span>
                      </div>
                      <p className="mt-4 text-[12px] font-black text-slate-800 dark:text-slate-100">
                        Tidak ada pemberitahuan
                      </p>
                      <p className="mt-1 max-w-[230px] text-[10px] leading-relaxed text-slate-400">
                        {hasActiveFilters
                          ? "Tidak ditemukan aktivitas yang sesuai dengan pencarian atau filter."
                          : "Semua aktivitas terbaru akan muncul di bagian ini."}
                      </p>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="mt-4 rounded-xl bg-emerald-700 px-4 py-2 text-[10px] font-bold text-white transition hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                        >
                          Hapus filter
                        </button>
                      )}
                    </div>
                  ) : (
                    /* HANYA DAFTAR KARTU YANG BISA DI-SCROLL */
                    <div className="min-h-0 max-h-[300px] flex-1 overflow-y-auto overscroll-contain pr-1">
                      <div className="space-y-2.5 pb-1">
                        {filteredNotifications.map((item) => {
                          const isUnread = item.read !== true && !item.readAt;
                          const transferLabel = getTransferLabel(item);
                          const purchaseLabel = getPurchaseLabel(item);
                          const destination = getNotificationDestination(item);

                          return (
                            <div
                              key={`notification-${item.id}`}
                              role="group"
                              onClick={() => void openNotification(item)}
                              className={[
                                "group relative flex w-full items-start gap-3 overflow-hidden rounded-[18px] border p-3.5 text-left",
                                "transition-all duration-200 hover:-translate-y-[1px]",
                                "hover:border-emerald-300 hover:shadow-[0_8px_22px_rgba(15,118,110,0.08)]",
                                "focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50",
                                isUnread
                                  ? "border-emerald-200/90 bg-gradient-to-r from-emerald-50/90 to-white dark:border-emerald-500/25 dark:from-emerald-500/[0.09] dark:to-[#172431]"
                                  : "border-slate-200/80 bg-card hover:bg-slate-50 dark:border-slate-700/80 dark:bg-[#172431] dark:hover:bg-[#1B2B3A]",
                              ].join(" ")}
                            >
                              {isUnread && (
                                <span className="absolute bottom-3 left-0 top-3 w-[3px] rounded-r-full bg-emerald-500" />
                              )}

                              <div
                                className={[
                                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border",
                                  isDeliveryNotification(item)
                                    ? "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-300"
                                    : isTransferNotification(item)
                                      ? "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/20 dark:bg-violet-500/10 dark:text-violet-300"
                                      : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300",
                                ].join(" ")}
                              >
                                {isDeliveryNotification(item) ? (
                                  <PackageCheck size={19} />
                                ) : isTransferNotification(item) ? (
                                  <RotateCcw size={18} />
                                ) : (
                                  <Bell size={18} />
                                )}
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <p className="min-w-0 flex-1 text-[11px] font-black leading-relaxed text-slate-800 dark:text-slate-100">
                                    {item.title || "Pemberitahuan"}
                                  </p>
                                  {isUnread ? (
                                    <span className="mt-1 flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-1 text-[8px] font-black uppercase tracking-wider text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                      Baru
                                    </span>
                                  ) : (
                                    <span className="mt-1 shrink-0 text-[8px] font-semibold text-slate-400">
                                      Dibaca
                                    </span>
                                  )}
                                </div>

                                <p className="mt-1.5 line-clamp-2 text-[10px] leading-[1.7] text-slate-500 dark:text-slate-400">
                                  {item.message || item.description || "-"}
                                </p>

                                <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                                  <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-[9px] font-bold text-emerald-700 dark:text-emerald-400">
                                    <Users size={11} className="shrink-0" />
                                    <span className="truncate">
                                      {getNotificationActor(item)}
                                    </span>
                                  </span>
                                  <span className="inline-flex shrink-0 items-center gap-1 text-[9px] font-medium text-slate-400">
                                    <Clock size={10} />
                                    {formatRelativeTime(item.createdAt)}
                                  </span>
                                </div>

                                {destination && (
                                  <p className="mt-2 inline-flex items-center gap-1.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                    <ChevronRight size={12} />
                                    Buka {destination}
                                  </p>
                                )}
                                {!destination && isPayableNotification(item) && (
                                  <p className="mt-2 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                    Detail Purchase belum tersedia. ID dokumen belum dikirim oleh sistem.
                                  </p>
                                )}

                                {(transferLabel || purchaseLabel) && (
                                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                                    {transferLabel && (
                                      <span className="inline-flex items-center rounded-lg border border-violet-100 bg-violet-50 px-2 py-1 text-[8px] font-bold text-violet-700 dark:border-violet-500/20 dark:bg-violet-500/10 dark:text-violet-300">
                                        {transferLabel}
                                      </span>
                                    )}
                                    {purchaseLabel && (
                                      <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 px-2 py-1 text-[8px] font-bold text-slate-600 dark:border-slate-600 dark:bg-slate-700/70 dark:text-slate-300">
                                        {purchaseLabel}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>

                              <button
                                type="button"
                                aria-label={`Hapus notifikasi ${item.title || "Pemberitahuan"}`}
                                title="Hapus notifikasi ini"
                                disabled={deletingNotificationId !== null}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  void deleteNotification(item);
                                }}
                                className="mt-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-500 transition hover:border-rose-300 hover:bg-rose-100 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
                              >
                                {deletingNotificationId === String(item.id) ? (
                                  <RotateCcw size={14} className="animate-spin" />
                                ) : (
                                  <Trash2 size={14} />
                                )}
                              </button>
                              <ChevronRight
                                size={16}
                                className="mt-3 shrink-0 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-emerald-600 dark:text-slate-600 dark:group-hover:text-emerald-400"
                              />
                            </div>
                          );
                        })}

                        {/* STATUS ACTIVITIES */}
                        {statusActivities.map((activity) => (
                          <button
                            key={activity.id}
                            type="button"
                            onClick={() => {
                              setStatusUnreadIds((previous) => {
                                const next = new Set(previous);
                                next.delete(activity.id);
                                return next;
                              });

                              setNotificationOpen(false);
                              router.push(`/status?post=${activity.postId}`);
                            }}
                            className={[
                              "group flex w-full items-start gap-3 rounded-[18px] border p-3.5 text-left",
                              "border-violet-200/80 bg-gradient-to-r from-violet-50/80 to-white",
                              "transition-all duration-200 hover:-translate-y-[1px] hover:border-violet-300 hover:shadow-[0_8px_22px_rgba(124,58,237,0.07)]",
                              "dark:border-violet-500/20 dark:from-violet-500/[0.08] dark:to-[#172431] dark:hover:border-violet-500/40",
                            ].join(" ")}
                          >
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-violet-200 bg-violet-100 text-violet-700 dark:border-violet-500/20 dark:bg-violet-500/15 dark:text-violet-300">
                              <MessageCircle size={18} />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-[11px] font-black text-slate-800 dark:text-slate-100">
                                  {activity.title}
                                </p>
                                {statusUnreadIds.has(activity.id) && (
                                  <span className="rounded-full bg-violet-100 px-2 py-1 text-[8px] font-black uppercase tracking-wider text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                                    Baru
                                  </span>
                                )}
                              </div>

                              <p className="mt-1.5 line-clamp-2 text-[10px] leading-[1.7] text-slate-500 dark:text-slate-400">
                                {activity.actor}: {activity.message}
                              </p>

                              <p className="mt-3 inline-flex items-center gap-1 text-[9px] font-medium text-slate-400">
                                <Clock size={10} />
                                {formatRelativeTime(activity.createdAt)}
                              </p>
                            </div>

                            <ChevronRight
                              size={16}
                              className="mt-3 shrink-0 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-violet-600 dark:text-slate-600 dark:group-hover:text-violet-400"
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* PANEL FOOTER */}
                <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200/80 bg-card px-5 py-3.5 dark:border-slate-700/80 dark:bg-[#14212D] sm:px-6">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <Clock size={13} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[9px] font-bold text-slate-600 dark:text-slate-300">
                        Rentang waktu
                      </p>
                      <p className="truncate text-[9px] text-slate-400">
                        {dateFilterLabel}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void loadNotifications(false)}
                    disabled={notificationLoading}
                    className="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-[9px] font-extrabold text-emerald-800 transition-all hover:border-emerald-300 hover:bg-emerald-100 active:scale-[0.97] disabled:opacity-50 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
                  >
                    <RotateCcw
                      size={12}
                      className={notificationLoading ? "animate-spin" : ""}
                    />
                    Perbarui
                  </button>
                </div>
              </div>
            )}
          </div>
          )}

          {/* RIGHT SIDE */}
          <div className="flex min-w-0 shrink-0 items-center gap-2">
            {/* JAM & TANGGAL */}
            <div
              className="hidden items-center gap-3 rounded-2xl border border-emerald-200/70 bg-white/65 px-3 py-2 shadow-[0_8px_24px_rgba(15,118,110,0.07)] backdrop-blur-xl sm:flex dark:border-emerald-500/15 dark:bg-slate-900/45"
              aria-label={`Jam ${digitalTime} WIB, ${digitalDate}`}
              title={`${digitalDate} — Waktu Indonesia Barat`}
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-[0_5px_14px_rgba(16,185,129,0.25)]">
                <Clock size={17} strokeWidth={2.2} />
              </div>
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[19px] font-extrabold leading-none tracking-tight text-slate-800 tabular-nums dark:text-slate-100">
                    {digitalTime}
                  </span>
                  <span className="rounded-md bg-emerald-100 px-1.5 py-1 text-[8px] font-black tracking-wide text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                    WIB
                  </span>
                </div>
                <span className="max-w-[150px] truncate text-[9px] font-semibold capitalize text-slate-500 dark:text-slate-400">
                  {digitalDate}
                </span>
              </div>
            </div>

            {/* ANGGOTA YANG SEDANG AKTIF */}
            <div
              className="flex min-w-0 max-w-[min(48vw,310px)] items-center gap-2.5 rounded-2xl border border-emerald-200/70 bg-white/65 px-2.5 py-2 shadow-[0_8px_24px_rgba(15,118,110,0.07)] backdrop-blur-xl transition-all duration-300 hover:border-emerald-300 hover:bg-white/85 sm:px-3 dark:border-emerald-500/15 dark:bg-slate-900/45 dark:hover:border-emerald-500/30 dark:hover:bg-slate-900/70"
              title="Anggota lain yang sedang aktif di ERP"
              aria-label={`${onlineUsers.length} anggota lain sedang aktif`}
            >
              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                <Users size={17} strokeWidth={2.1} />
                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900">
                  <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400 opacity-50" />
                </span>
              </div>

              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex items-center gap-1.5">
                  <span className="whitespace-nowrap text-[9px] font-extrabold uppercase tracking-[0.11em] text-slate-500 dark:text-slate-400">
                    Tim aktif
                  </span>
                  <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-black leading-none tabular-nums text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                    {onlineUsersLoading ? "…" : onlineUsers.length}
                  </span>
                </div>

                {onlineUsersLoading ? (
                  <span className="text-[10px] font-medium text-slate-400">
                    Memuat anggota...
                  </span>
                ) : onlineUsers.length === 0 ? (
                  <span className="whitespace-nowrap text-[10px] font-medium text-slate-400">
                    Belum ada anggota lain
                  </span>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <div className="flex items-center -space-x-2">
                      {onlineUsers.slice(0, 4).map((user) => {
                        const name = getUserName(user);

                        return (
                          <div
                            key={String(user.id)}
                            className="group relative h-6 w-6 shrink-0 rounded-full bg-card p-[1.5px] ring-1 ring-emerald-300 ring-offset-1 ring-offset-white transition-all duration-200 hover:z-10 hover:scale-110 dark:bg-slate-900 dark:ring-emerald-500/60 dark:ring-offset-slate-900"
                            title={`${name}${user.outlet?.name ? ` • ${user.outlet.name}` : ""}`}
                          >
                            {user.photo ? (
                              <img
                                src={user.photo}
                                alt={name}
                                className="h-full w-full rounded-full object-cover"
                                referrerPolicy="no-referrer"
                                onError={(event) => {
                                  event.currentTarget.style.display = "none";
                                }}
                              />
                            ) : (
                              <span className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-emerald-100 to-teal-200 text-[8px] font-extrabold text-emerald-900 dark:from-emerald-900 dark:to-teal-800 dark:text-emerald-100">
                                {getUserInitials(user)}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {onlineUsers.length > 4 && (
                      <span className="whitespace-nowrap text-[9px] font-bold text-slate-500 dark:text-slate-400">
                        +{onlineUsers.length - 4} lainnya
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* SECURITY */}
            <div className="hidden h-9 w-9 items-center justify-center rounded-[13px] border border-white/30 bg-white/15 text-emerald-600 backdrop-blur-xl xl:flex dark:border-white/10 dark:bg-slate-900/20 dark:text-emerald-400">
              <ShieldCheck size={16} />
            </div>

            <div className="hidden h-9 w-px bg-slate-300/40 sm:block dark:bg-white/10" />

            {/* LOGOUT */}
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Keluar"
              title="Keluar"
              className="group flex h-11 items-center gap-2 rounded-[15px] border border-red-200/40 bg-white/20 px-3 text-red-500 shadow-[0_4px_15px_rgba(15,23,42,0.03)] backdrop-blur-2xl transition-all duration-300 hover:border-red-300/60 hover:bg-red-50/60 active:scale-95 dark:border-red-500/20 dark:bg-slate-900/25 dark:text-red-400 dark:hover:border-red-500/40 dark:hover:bg-red-950/30"
            >
              <LogOut
                size={18}
                strokeWidth={2.3}
                className="transition-transform duration-200 group-hover:translate-x-0.5"
              />
              <span className="hidden text-[10px] font-extrabold uppercase tracking-[0.08em] sm:inline">
                Log Out
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* ===================================================== */}
      {/* PREMIUM CLEAR NOTIFICATIONS MODAL */}
      {/* ===================================================== */}

      {clearConfirmOpen && (
        <div
          data-notification-clear-modal="true"
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-md animate-in fade-in duration-200"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setClearConfirmOpen(false);
            }
          }}
        >
          <div className="relative w-full max-w-[410px] overflow-hidden rounded-[28px] border border-white/80 bg-card shadow-[0_30px_100px_rgba(2,44,34,0.28)] animate-in fade-in zoom-in-95 slide-in-from-bottom-3 duration-300 dark:border-slate-700 dark:bg-[#14212D] dark:shadow-[0_30px_100px_rgba(0,0,0,0.65)]">
            <div className="relative overflow-hidden bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#022C22] px-6 pb-7 pt-7 text-white">
              <div className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/10 blur-2xl" />
              <div className="pointer-events-none absolute -bottom-12 left-10 h-32 w-32 rounded-full bg-emerald-300/10 blur-2xl" />

              <button
                type="button"
                onClick={() => setClearConfirmOpen(false)}
                aria-label="Tutup"
                className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/70 transition hover:bg-white/15 hover:text-white"
              >
                <X size={16} />
              </button>

              <div className="relative flex h-[54px] w-[54px] items-center justify-center rounded-[19px] border border-white/15 bg-white/10 shadow-inner backdrop-blur-xl">
                <Trash2 size={23} />
              </div>

              <h3 className="relative mt-5 text-[19px] font-black tracking-tight">
                Bersihkan notifikasi?
              </h3>

              <p className="relative mt-2 text-[11px] leading-[1.8] text-emerald-50/80">
                Semua notifikasi akan disembunyikan dari daftar Anda.
                Riwayat aslinya tetap tersimpan dan tidak dihapus dari
                database.
              </p>
            </div>

            <div className="p-5">
              <div className="mb-4 flex items-start gap-3 rounded-[15px] border border-amber-200/70 bg-amber-50/70 p-3 dark:border-amber-500/20 dark:bg-amber-500/5">
                <ShieldCheck
                  size={17}
                  className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400"
                />
                <p className="text-[10px] leading-relaxed text-amber-800 dark:text-amber-300">
                  Tindakan ini hanya membersihkan tampilan notifikasi Anda,
                  bukan menghapus riwayat aktivitas sistem.
                </p>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setClearConfirmOpen(false)}
                  className="h-11 flex-1 rounded-[13px] border border-slate-200 bg-card text-[11px] font-extrabold text-slate-600 transition hover:bg-slate-50 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  Batal
                </button>

                <button
                  type="button"
                  onClick={() => void clearNotifications()}
                  disabled={clearingNotifications}
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-[13px] bg-gradient-to-r from-rose-600 to-red-600 text-[11px] font-extrabold text-white shadow-lg shadow-rose-900/15 transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Trash2 size={14} />
                  {clearingNotifications
                    ? "Membersihkan..."
                    : "Ya, bersihkan"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================== */}
      {/* GLOBAL ANIMATIONS */}
      {/* ===================================================== */}

      <style jsx global>{`
        @keyframes islandPulse {
          0%,
          100% {
            box-shadow: 0 0 0 0 rgba(52, 211, 153, 0);
          }

          50% {
            box-shadow: 0 0 0 7px rgba(52, 211, 153, 0.1);
          }
        }

        @keyframes notificationShake {
          0%,
          18%,
          100% {
            transform: rotate(0deg);
          }

          3% {
            transform: rotate(12deg);
          }

          6% {
            transform: rotate(-12deg);
          }

          9% {
            transform: rotate(9deg);
          }

          12% {
            transform: rotate(-7deg);
          }

          15% {
            transform: rotate(4deg);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          header *,
          [role="dialog"] *,
          .animate-in {
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            scroll-behavior: auto !important;
            transition-duration: 0.01ms !important;
          }
        }

        [role="dialog"]::-webkit-scrollbar,
        [role="dialog"] *::-webkit-scrollbar {
          width: 5px;
        }

        [role="dialog"]::-webkit-scrollbar-track,
        [role="dialog"] *::-webkit-scrollbar-track {
          background: transparent;
        }

        [role="dialog"]::-webkit-scrollbar-thumb,
        [role="dialog"] *::-webkit-scrollbar-thumb {
          border-radius: 20px;
          background: rgba(100, 116, 139, 0.25);
        }

        [role="dialog"]::-webkit-scrollbar-thumb:hover,
        [role="dialog"] *::-webkit-scrollbar-thumb:hover {
          background: rgba(16, 185, 129, 0.5);
        }
      `}</style>
    </>
  );
}