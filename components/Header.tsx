"use client";

import {
  ArrowLeft,
  Bell,
  CalendarDays,
  Check,
  ChevronRight,
  Clock,
  ExternalLink,
  Filter,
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
  Sparkles,
  CheckCheck,
  CircleDot,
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

function isDeliveryNotification(item: NotificationItem): boolean {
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

function normalizeNotification(item: NotificationItem): NotificationItem {
  if (!isDeliveryNotification(item)) return item;

  return {
    ...item,
    type: "DELIVERY_RELEASED",
    title: "Pengiriman dari Gudang Pusat",
    message:
      item.message?.trim() ||
      "Pengiriman dari Gudang Pusat telah direlease dan siap diterima.",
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

function getNotificationLink(item: NotificationItem): string | null {
  if (isDeliveryNotification(item) || isTransferNotification(item)) {
    const transferId = item.transferId ?? item.transfer?.id;

    if (transferId !== null && transferId !== undefined) {
      return `/outlet/barang-masuk/${encodeURIComponent(
        normalizeTransferId(transferId)
      )}`;
    }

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

function getTodayInputValue(): string {
  const now = new Date();

  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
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
  const [isUserOnline, setIsUserOnline] = useState(false);

  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(null);
  const [profileDisplayName, setProfileDisplayName] = useState("User");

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
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const seenNotificationIdsRef = useRef<Set<string> | null>(null);

  // Aktivitas Status dipantau terpisah agar badge dan popup berada
  // langsung pada tombol Status di tengah header.
  const [statusPopupOpen, setStatusPopupOpen] = useState(false);
  const [statusActivities, setStatusActivities] = useState<StatusActivity[]>([]);
  const [statusUnreadIds, setStatusUnreadIds] = useState<Set<string>>(
    () => new Set()
  );
  const statusSnapshotRef = useRef<Set<string> | null>(null);
  const statusPollingRef = useRef(false);
  const statusClickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Bersihkan timer klik tunggal saat Header dilepas dari halaman.
  useEffect(() => {
    return () => {
      if (statusClickTimerRef.current) {
        clearTimeout(statusClickTimerRef.current);
        statusClickTimerRef.current = null;
      }
    };
  }, []);

  const [pushNotification, setPushNotification] =
    useState<NotificationItem | null>(null);

  const [filterOpen, setFilterOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");

  const [currentDateTime, setCurrentDateTime] = useState<Date | null>(null);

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
    }, 1000);

    return () => window.clearInterval(interval);
  }, []);

  const digitalTime = currentDateTime
    ? new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(currentDateTime)
    : "--:--:--";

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

        const photoCandidate =
          user?.avatarUrl ??
          user?.avatar ??
          user?.profileImageUrl ??
          user?.profileImage ??
          user?.photoUrl ??
          user?.photo ??
          user?.imageUrl ??
          user?.image ??
          user?.picture ??
          null;

        const photo =
          typeof photoCandidate === "string" && photoCandidate.trim()
            ? photoCandidate.trim()
            : null;

        const displayName = String(
          user?.fullname ??
            user?.fullName ??
            user?.name ??
            user?.username ??
            "User"
        ).trim();

        if (!cancelled) {
          setUserRole(role || null);
          setProfilePhotoUrl(photo);
          setProfileDisplayName(displayName || "User");
        }
      } catch (error) {
        console.error("[Header] Gagal mengambil data user:", error);

        if (!cancelled) {
          setUserRole(null);
          setProfilePhotoUrl(null);
          setProfileDisplayName("User");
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

    const sendHeartbeat = async () => {
      if (cancelled || requestInProgress) return;

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setIsUserOnline(false);
        return;
      }

      requestInProgress = true;

      const controller = new AbortController();

      const timeout = window.setTimeout(
        () => controller.abort(),
        10_000
      );

      try {
        const response = await fetch("/api/me/heartbeat", {
          method: "POST",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });

        if (!response.ok) {
          if (!cancelled) setIsUserOnline(false);
          return;
        }

        let payload: {
          success?: boolean;
          online?: boolean;
          user?: { active?: boolean };
        } | null = null;

        const contentType = response.headers.get("content-type") ?? "";

        if (contentType.includes("application/json")) {
          payload = await response.json();
        }

        const confirmedOnline =
          payload?.success !== false &&
          payload?.online !== false &&
          payload?.user?.active !== false;

        if (!cancelled) setIsUserOnline(confirmedOnline);
      } catch {
        if (!cancelled) setIsUserOnline(false);
      } finally {
        window.clearTimeout(timeout);
        requestInProgress = false;
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void sendHeartbeat();
      }
    };

    const onOnline = () => void sendHeartbeat();
    const onOffline = () => setIsUserOnline(false);

    void sendHeartbeat();

    const interval = window.setInterval(() => {
      void sendHeartbeat();
    }, 15_000);

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    return () => {
      cancelled = true;

      window.clearInterval(interval);

      document.removeEventListener(
        "visibilitychange",
        onVisibilityChange
      );

      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // =========================================================
  // ONLINE USERS
  // =========================================================

  useEffect(() => {
    let cancelled = false;
    let requestInProgress = false;

    const loadOnlineUsers = async () => {
      if (cancelled || requestInProgress) return;

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setOnlineUsers([]);
        setOnlineUsersLoading(false);
        return;
      }

      requestInProgress = true;

      const controller = new AbortController();

      const timeout = window.setTimeout(
        () => controller.abort(),
        10_000
      );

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

        const currentlyOnline = payload.users.filter(
          (user) => user && user.online === true
        );

        if (!cancelled) setOnlineUsers(currentlyOnline);
      } catch (error) {
        if (!cancelled) setOnlineUsers([]);

        console.error("[Header] Gagal memuat user online:", error);
      } finally {
        window.clearTimeout(timeout);
        requestInProgress = false;

        if (!cancelled) setOnlineUsersLoading(false);
      }
    };

    void loadOnlineUsers();

    const interval = window.setInterval(() => {
      void loadOnlineUsers();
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

      document.removeEventListener(
        "visibilitychange",
        onVisibilityChange
      );

      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // =========================================================
  // ACCESS & BACK BUTTON
  // =========================================================

  const isStaffOutlet = userRole === "STAFF_OUTLET";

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

        const recentDelivery = nextNotifications.find((item) => {
          if (!isDeliveryNotification(item)) return false;

          if (item.read === true || item.readAt) return false;

          const createdAt = new Date(item.createdAt).getTime();

          return (
            Number.isFinite(createdAt) &&
            Date.now() - createdAt <= 2 * 60 * 1000
          );
        });

        if (recentDelivery) {
          setPushNotification(recentDelivery);
        }
      } else {
        const fresh = nextNotifications.find(
          (item) =>
            !seen.has(String(item.id)) &&
            item.read !== true &&
            !item.readAt
        );

        nextNotifications.forEach((item) => {
          seen.add(String(item.id));
        });

        if (fresh) setPushNotification(fresh);
      }

      setNotifications(nextNotifications);
    } catch {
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
  // STATUS ACTIVITY (POST / COMMENT / LIKE)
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
        if (payload?.success !== true || !Array.isArray(payload.statuses)) return;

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
              message: String(post?.content ?? "").trim() || "Membagikan foto pada Status.",
              actor: String(post?.author?.fullname || post?.author?.username || "User"),
              createdAt: postCreatedAt,
              postId,
            });
          }

          const comments = Array.isArray(post?.comments) ? post.comments : [];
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
                message: String(comment?.content ?? "").trim() || "Mengirim komentar pada postingan.",
                actor: String(comment?.author?.fullname || comment?.author?.username || "User"),
                createdAt: comment?.createdAt
                  ? new Date(comment.createdAt).toISOString()
                  : new Date().toISOString(),
                postId,
              });
            }
          }

          const likes = Array.isArray(post?.likes) ? post.likes : [];
          for (const like of likes) {
            // Mendukung beberapa bentuk relasi Prisma/API:
            // { userId }, { user: { id } }, atau { author: { id } }.
            const liker = like?.user ?? like?.author ?? like?.liker ?? null;
            const likerId = String(
              like?.userId ?? like?.authorId ?? like?.likerId ?? liker?.id ?? ""
            );
            if (!likerId) continue;

            // ID like diprioritaskan agar unlike lalu like kembali tetap
            // dianggap aktivitas baru, bukan aktivitas lama yang sama.
            const likeIdentity = String(like?.id ?? likerId);
            const likeKey = `status-like-${postId}-${likeIdentity}`;
            nextSnapshot.add(likeKey);

            // Notifikasi like hanya ditujukan kepada pemilik status.
            if (authorId && authorId === currentUserId && likerId !== currentUserId) {
              detected.push({
                id: likeKey,
                kind: "LIKE",
                title: "Status mendapatkan like",
                message: "Menyukai postingan status Anda.",
                actor: String(
                  liker?.fullname || liker?.name || liker?.username ||
                  like?.fullname || like?.username || "Pengguna"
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

          // Buka popup Status secara otomatis setiap ada aktivitas baru
          // dari pengguna lain (postingan, komentar, atau like).
          setStatusPopupOpen(true);
        }
      } catch (error) {
        console.error("[HEADER_STATUS_ACTIVITY]", error);
      } finally {
        statusPollingRef.current = false;
      }
    };

    void pollStatusActivity();
    const interval = window.setInterval(() => {
      void pollStatusActivity();
    }, 5_000);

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
    if (!pushNotification) return;

    const timeout = window.setTimeout(() => {
      setPushNotification(null);
    }, 10_000);

    return () => window.clearTimeout(timeout);
  }, [pushNotification]);

  const openPushNotification = () => {
    if (!pushNotification) return;

    void openNotification(pushNotification);

    setPushNotification(null);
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
      startDate = startOfDay(
        new Date(`${customStartDate}T00:00:00`)
      );
    }

    if (dateFilter === "custom" && customEndDate) {
      endDate = endOfDay(
        new Date(`${customEndDate}T00:00:00`)
      );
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

      if (!response.ok || payload?.ok === false) {
        throw new Error(
          payload?.message || `HTTP ${response.status}`
        );
      }

      setNotifications([]);
      setPushNotification(null);
      setSearchQuery("");
      setDateFilter("all");
      setCustomStartDate("");
      setCustomEndDate("");

      await loadNotifications(true);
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
  // OPEN NOTIFICATION
  // =========================================================

  const openNotification = async (item: NotificationItem) => {
    const link = getNotificationLink(item);

    const notificationId = String(item.id);

    const alreadyRead =
      item.read === true || Boolean(item.readAt);

    const optimisticReadAt =
      item.readAt ?? new Date().toISOString();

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
        throw new Error(
          "API gagal menandai notifikasi sebagai dibaca"
        );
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
      <header className="sticky top-0 z-40 h-[74px] w-full bg-transparent">
        <div className="relative flex h-full items-center justify-between gap-2 px-3 md:px-6">

          {/* ================================================= */}
          {/* LEFT SIDE */}
          {/* ================================================= */}

          <div className="flex min-w-0 items-center gap-2.5 md:gap-3">

            {/* BACK */}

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
                "group flex h-10 w-10 shrink-0 items-center justify-center",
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
                      : "cursor-not-allowed border-white/20 bg-white/10 text-slate-300 dark:border-white/10 dark:bg-slate-900/20"
              ].join(" ")}
            >
              <ArrowLeft
                size={18}
                strokeWidth={2.5}
                className="transition-transform group-hover:-translate-x-0.5"
              />
            </button>

            {/* MENU */}

            <button
              type="button"
              onClick={onMenuClick}
              aria-label="Buka menu"
              title="Menu"
              className="group flex h-10 w-10 shrink-0 items-center justify-center rounded-[15px] border border-white/40 bg-white/25 text-emerald-700 shadow-[0_4px_18px_rgba(15,23,42,0.04)] backdrop-blur-2xl transition-all duration-300 hover:border-emerald-300 hover:bg-white/50 active:scale-95 dark:border-white/10 dark:bg-slate-900/25 dark:text-emerald-400 dark:hover:bg-slate-800/60"
            >
              <Menu
                size={19}
                strokeWidth={2.5}
                className="transition-transform duration-300 group-hover:rotate-90"
              />
            </button>

            {/* COMPANY BRAND */}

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
          </div>

          {/* ================================================= */}
          {/* CENTER STATUS BUTTON */}
          {/* ================================================= */}

          <button
            type="button"
            onClick={(event) => {
              // Klik pertama membuka popup notifikasi setelah jeda singkat.
              // Jika klik kedua datang (double click), timer dibatalkan dan
              // pengguna langsung diarahkan ke halaman Status.
              if (event.detail >= 2) {
                if (statusClickTimerRef.current) {
                  clearTimeout(statusClickTimerRef.current);
                  statusClickTimerRef.current = null;
                }
                setStatusPopupOpen(false);
                router.push("/status");
                return;
              }

              if (statusClickTimerRef.current) {
                clearTimeout(statusClickTimerRef.current);
              }

              statusClickTimerRef.current = setTimeout(() => {
                setStatusPopupOpen(true);
                statusClickTimerRef.current = null;
              }, 260);
            }}
            aria-expanded={statusPopupOpen}
            aria-haspopup="dialog"
            aria-label={`Notifikasi Status${statusUnreadIds.size ? `, ${statusUnreadIds.size} belum dibaca` : ""}`}

            title="Status"
            className={[
              "group absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2",
              "flex h-10 items-center justify-center gap-2 rounded-[15px]",
              "border border-emerald-300/50 bg-white/35 px-3",
              "text-emerald-700 shadow-[0_4px_18px_rgba(15,23,42,0.05)]",
              "backdrop-blur-2xl transition-all duration-300",
              "hover:border-emerald-400 hover:bg-emerald-50/70 hover:shadow-[0_8px_24px_rgba(16,185,129,0.14)]",
              "active:scale-95 dark:border-emerald-500/25 dark:bg-slate-900/35",
              "dark:text-emerald-400 dark:hover:bg-emerald-500/10",
            ].join(" ")}
          >
            {statusUnreadIds.size > 0 && (
              <span className="absolute -right-1.5 -top-1.5 z-20 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-rose-600 px-1 text-[9px] font-black leading-none text-white shadow-lg shadow-rose-900/20 dark:border-slate-950">
                {statusUnreadIds.size > 99 ? "99+" : statusUnreadIds.size}
              </span>
            )}

            {/* PREMIUM DASHED STATUS ICON */}

            <span className="relative flex h-[27px] w-[27px] shrink-0 items-center justify-center">

              {/* Soft outer glow */}

              <span className="absolute inset-[1px] rounded-full bg-emerald-400/15 opacity-70 blur-[5px] transition-all duration-500 group-hover:bg-emerald-400/30 group-hover:blur-[7px]" />

              {/* Rotating dashed ring */}

              <svg
                viewBox="0 0 36 36"
                fill="none"
                className="absolute inset-0 h-full w-full transition-transform duration-700 group-hover:rotate-45"
                aria-hidden="true"
              >
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeDasharray="2.5 3.2"
                  strokeLinecap="round"
                  className="opacity-55"
                />

                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  stroke="url(#statusRingGradient)"
                  strokeWidth="2"
                  strokeDasharray="13 82"
                  strokeLinecap="round"
                  className="origin-center -rotate-45 opacity-90 transition-all duration-700 group-hover:stroke-[2.5px]"
                />

                <defs>
                  <linearGradient
                    id="statusRingGradient"
                    x1="3"
                    y1="3"
                    x2="33"
                    y2="33"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#34D399" />
                    <stop offset="0.55" stopColor="#059669" />
                    <stop offset="1" stopColor="#0D9488" />
                  </linearGradient>
                </defs>
              </svg>

              {/* Inner premium glass circle */}

              <span className="relative flex h-[19px] w-[19px] items-center justify-center rounded-full border border-emerald-400/30 bg-gradient-to-br from-white via-emerald-50 to-emerald-100 shadow-[0_2px_7px_rgba(16,185,129,0.18)] transition-all duration-300 group-hover:scale-110 group-hover:from-emerald-50 group-hover:to-emerald-200 dark:from-slate-800 dark:via-emerald-950 dark:to-emerald-900">
                <MessageCircle
                  size={11}
                  strokeWidth={2.7}
                  className="relative z-10 text-emerald-700 transition-transform duration-300 group-hover:scale-110 dark:text-emerald-300"
                />
              </span>

              {/* Live indicator */}

              <span className="absolute right-[1px] top-[1px] h-[6px] w-[6px] rounded-full border-[1.5px] border-white bg-emerald-500 shadow-[0_0_7px_rgba(16,185,129,0.8)] dark:border-slate-900">
                <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400 opacity-60" />
              </span>
            </span>

            <span className="text-[11px] font-black tracking-wide">
              
            </span>
          </button>

          {statusPopupOpen && (
            <div
              role="dialog"
              aria-label="Aktivitas Status"
              className="absolute left-1/2 top-[calc(100%+12px)] z-[90] w-[min(92vw,390px)] -translate-x-1/2 overflow-hidden rounded-[22px] border border-slate-200/80 bg-white shadow-[0_22px_70px_rgba(15,23,42,0.22)] dark:border-slate-700 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2 text-[13px] font-black text-slate-800 dark:text-slate-100">
                    <MessageCircle size={15} className="text-emerald-600 dark:text-emerald-400" />
                    Aktivitas Status
                    {statusUnreadIds.size > 0 && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[9px] font-black text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                        {statusUnreadIds.size} baru
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                    Postingan, komentar, dan like terbaru
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {statusUnreadIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusUnreadIds(new Set());
                        setStatusActivities([]);
                        setStatusPopupOpen(false);
                      }}
                      className="rounded-lg px-2 py-1.5 text-[9px] font-bold text-emerald-700 transition hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/50"
                    >
                      Tandai dibaca
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStatusPopupOpen(false)}
                    aria-label="Tutup aktivitas status"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>

              <div className="max-h-[min(62vh,430px)] overflow-y-auto p-2">
                {statusActivities.length === 0 ? (
                  <div className="flex flex-col items-center px-5 py-10 text-center">
                    <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                      <MessageCircle size={21} />
                    </span>
                    <p className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                      Belum ada aktivitas baru
                    </p>
                    <p className="mt-1 text-[10px] text-slate-400">
                      Notifikasi postingan, komentar, dan like akan muncul di sini.
                    </p>
                  </div>
                ) : (
                  statusActivities.map((activity) => {
                    const unread = statusUnreadIds.has(activity.id);
                    const ActivityIcon =
                      activity.kind === "LIKE"
                        ? Sparkles
                        : activity.kind === "COMMENT"
                          ? MessageCircle
                          : CircleDot;

                    return (
                      <button
                        key={activity.id}
                        type="button"
                        onClick={() => {
                          setStatusUnreadIds((previous) => {
                            const next = new Set(previous);
                            next.delete(activity.id);
                            return next;
                          });
                          // Setelah notifikasi dibuka, hapus dari riwayat popup.
                          setStatusActivities((previous) =>
                            previous.filter((item) => item.id !== activity.id)
                          );
                          setStatusPopupOpen(false);
                          router.push(`/status?post=${activity.postId}`);
                        }}
                        className={[
                          "mb-1 flex w-full items-start gap-3 rounded-[15px] px-3 py-3 text-left transition",
                          unread
                            ? "bg-emerald-50/80 hover:bg-emerald-100/80 dark:bg-emerald-950/35 dark:hover:bg-emerald-950/60"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/70",
                        ].join(" ")}
                      >
                        <span className={[
                          "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                          activity.kind === "LIKE"
                            ? "bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400"
                            : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400",
                        ].join(" ")}>
                          <ActivityIcon size={16} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-black text-slate-800 dark:text-slate-100">
                              {activity.title}
                            </span>
                            {unread && <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />}
                          </span>
                          <span className="mt-1 block text-[10px] font-bold text-slate-600 dark:text-slate-300">
                            {activity.actor}
                          </span>
                          <span className="mt-0.5 block line-clamp-2 break-words text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                            {activity.message}
                          </span>
                          <span className="mt-1.5 block text-[9px] font-semibold text-slate-400">
                            {formatRelativeTime(activity.createdAt)}
                          </span>
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="border-t border-slate-100 bg-slate-50/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
                <button
                  type="button"
                  onClick={() => {
                    setStatusPopupOpen(false);
                    router.push("/status");
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-[10px] font-black text-white transition hover:bg-emerald-700"
                >
                  Buka halaman Status
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>
          )}

          {/* ================================================= */}
          {/* RIGHT SIDE */}
          {/* ================================================= */}

          <div className="flex min-w-0 shrink-0 items-center gap-2">

            {/* DIGITAL CLOCK */}

            <div
              className="hidden items-center gap-2.5 px-1 sm:flex"
              aria-label={`Jam ${digitalTime} WIB, ${digitalDate}`}
              title={`${digitalDate} — Waktu Indonesia Barat`}
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-[13px] border border-white/30 bg-white/15 text-emerald-700 backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/20 dark:text-emerald-400">
                <Clock size={16} />
              </div>

              <div className="flex min-w-0 flex-col justify-center gap-0.5">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-[15px] font-black tabular-nums tracking-tight text-slate-800 dark:text-slate-100">
                    {digitalTime}
                  </span>

                  <span className="text-[9px] font-black uppercase text-emerald-700 dark:text-emerald-400">
                    WIB
                  </span>
                </div>

                <span className="hidden max-w-[190px] truncate text-[9px] font-medium capitalize text-slate-500 dark:text-slate-400 xl:block">
                  {digitalDate}
                </span>
              </div>

              <span className="ml-1 hidden h-7 w-px bg-slate-300/40 dark:bg-white/10 xl:block" />
            </div>

            {/* ONLINE USERS */}

            <div
              className="flex max-w-[min(44vw,330px)] items-center gap-2 rounded-[17px] border border-white/35 bg-white/20 px-2 py-1.5 shadow-[0_8px_25px_rgba(15,118,110,0.07)] backdrop-blur-2xl transition-all duration-300 hover:bg-white/30 sm:px-3 dark:border-white/10 dark:bg-slate-900/25 dark:hover:bg-slate-800/40"
              title="User lain yang sedang online"
            >
              <div className="hidden items-center gap-1.5 text-emerald-700 dark:text-emerald-400 sm:flex">
                <Users size={14} />

                <span className="whitespace-nowrap text-[9px] font-black uppercase tracking-[0.1em]">
                  Online
                </span>
              </div>

              <div className="flex min-w-0 items-center">
                {onlineUsersLoading ? (
                  <span className="px-1.5 text-[10px] font-semibold text-slate-400">
                    Memuat...
                  </span>
                ) : onlineUsers.length === 0 ? (
                  <span className="whitespace-nowrap px-1.5 text-[10px] font-semibold text-slate-400">
                    Tidak ada user lain
                  </span>
                ) : (
                  <>
                    <div className="flex items-center -space-x-2">
                      {onlineUsers.slice(0, 5).map((user) => {
                        const name = getUserName(user);

                        return (
                          <div
                            key={String(user.id)}
                            className="group relative shrink-0"
                            title={`${name} — Online${
                              user.outlet?.name
                                ? ` • ${user.outlet.name}`
                                : ""
                            }`}
                          >
                            <div className="h-8 w-8 rounded-full bg-white p-[2px] shadow-[0_0_12px_rgba(16,185,129,0.15)] ring-2 ring-emerald-500 ring-offset-1 ring-offset-white transition-transform duration-300 group-hover:z-10 group-hover:scale-110 dark:bg-slate-900 dark:ring-offset-slate-950">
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
                                <div className="flex h-full w-full items-center justify-center rounded-full bg-emerald-100 text-[10px] font-black text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-300">
                                  {getUserInitials(user)}
                                </div>
                              )}
                            </div>

                            <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-950" />
                          </div>
                        );
                      })}
                    </div>

                    {onlineUsers.length > 5 && (
                      <span className="ml-2 whitespace-nowrap rounded-full bg-emerald-100 px-2 py-1 text-[9px] font-black text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-300">
                        +{onlineUsers.length - 5}
                      </span>
                    )}

                    <span className="ml-2 whitespace-nowrap text-[10px] font-black tabular-nums text-emerald-700 dark:text-emerald-400">
                      {onlineUsers.length}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* PROFILE PHOTO */}

            {isUserOnline && profilePhotoUrl && (
              <div
                className="relative hidden h-10 w-10 shrink-0 rounded-full bg-white p-[2px] shadow-[0_0_18px_rgba(16,185,129,0.2)] ring-2 ring-emerald-500 ring-offset-2 ring-offset-white transition-all duration-300 sm:flex dark:bg-slate-900 dark:ring-offset-slate-950"
                title={`${profileDisplayName} — Online`}
                aria-label={`${profileDisplayName} sedang online`}
              >
                <img
                  src={profilePhotoUrl}
                  alt={`Foto profil ${profileDisplayName}`}
                  className="h-full w-full rounded-full object-cover"
                  referrerPolicy="no-referrer"
                  onError={() => setProfilePhotoUrl(null)}
                />

                <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-950" />
              </div>
            )}

            {/* LOGIN STATUS */}

            <div
              aria-live="polite"
              aria-label={isUserOnline ? "User online" : "User offline"}
              title={
                isUserOnline
                  ? "Koneksi user aktif"
                  : "Koneksi user tidak aktif"
              }
              className={[
                "hidden items-center gap-2 rounded-full px-3 py-2 transition-all duration-300 lg:flex",
                isUserOnline
                  ? "border border-emerald-300/60 bg-emerald-50/50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-400/10 dark:text-emerald-300"
                  : "border border-transparent bg-transparent text-slate-400 dark:text-slate-500",
              ].join(" ")}
            >
              <span
                className={[
                  "h-2 w-2 rounded-full",
                  isUserOnline
                    ? "bg-emerald-500 shadow-[0_0_9px_rgba(16,185,129,0.65)]"
                    : "bg-slate-300 dark:bg-slate-600",
                ].join(" ")}
              />

              <span className="text-[9px] font-black uppercase tracking-[0.13em]">
                {isUserOnline ? "Online" : "Offline"}
              </span>
            </div>

            {/* SECURITY */}

            <div className="hidden h-9 w-9 items-center justify-center rounded-[13px] border border-white/30 bg-white/15 text-emerald-600 backdrop-blur-xl xl:flex dark:border-white/10 dark:bg-slate-900/20 dark:text-emerald-400">
              <ShieldCheck size={16} />
            </div>

            {/* ================================================= */}
            {/* NOTIFICATION CENTER */}
            {/* ================================================= */}

            <div ref={notificationRef} className="relative">

              <button
                ref={notificationButtonRef}
                type="button"
                onClick={() => {
                  const nextOpen = !notificationOpen;

                  setNotificationOpen(nextOpen);

                  if (nextOpen) {
                    void loadNotifications(true);
                  }
                }}
                aria-label="Pemberitahuan"
                aria-expanded={notificationOpen}
                aria-haspopup="dialog"
                title={
                  hasUnread
                    ? `${unreadCount} pemberitahuan belum dibaca`
                    : "Pemberitahuan"
                }
                className={[
                  "group relative flex h-11 w-11 items-center justify-center",
                  "rounded-[16px] border backdrop-blur-2xl",
                  "transition-all duration-300 active:scale-95",
                  notificationOpen || hasUnread
                    ? "border-emerald-300/70 bg-emerald-50/50 text-emerald-700 shadow-[0_8px_30px_rgba(16,185,129,0.16)] dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-400"
                    : "border-white/35 bg-white/20 text-slate-600 hover:border-emerald-300/60 hover:bg-white/40 hover:text-emerald-700 dark:border-white/10 dark:bg-slate-900/25 dark:text-slate-300 dark:hover:bg-slate-800/50 dark:hover:text-emerald-400",
                ].join(" ")}
              >
                <Bell
                  size={20}
                  strokeWidth={2.2}
                  className="transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-12"
                />

                {hasUnread && (
                  <>
                    <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900" />

                    <span className="absolute -right-2 -top-2 flex min-w-[22px] items-center justify-center rounded-full border-2 border-white bg-emerald-600 px-1.5 py-1 text-[9px] font-black text-white shadow-lg dark:border-slate-950">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  </>
                )}
              </button>

              {/* NOTIFICATION PANEL */}

              {notificationOpen && (
                <div
                  role="dialog"
                  aria-label="Pemberitahuan"
                  className="absolute right-0 top-[calc(100%+13px)] z-[90] flex max-h-[min(760px,calc(100dvh-100px))] w-[min(510px,calc(100vw-24px))] flex-col overflow-hidden rounded-[25px] border border-white/80 bg-white/95 text-slate-800 shadow-[0_30px_100px_rgba(6,78,59,0.22)] backdrop-blur-3xl animate-in fade-in slide-in-from-top-2 zoom-in-[0.98] duration-200 dark:border-slate-700/80 dark:bg-slate-950/95 dark:text-slate-100 dark:shadow-[0_30px_100px_rgba(0,0,0,0.55)]"
                >

                  {/* PANEL HEADER */}

                  <div className="relative shrink-0 overflow-hidden bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#022C22] px-5 pb-5 pt-5 text-white">

                    <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-emerald-300/10 blur-3xl" />

                    <div className="pointer-events-none absolute -bottom-16 left-20 h-40 w-40 rounded-full bg-teal-300/10 blur-3xl" />

                    <div className="relative flex items-start justify-between gap-3">

                      <div className="flex items-center gap-3">

                        <div className="flex h-12 w-12 items-center justify-center rounded-[17px] border border-white/15 bg-white/10 shadow-inner backdrop-blur-xl">
                          <Bell size={22} />
                        </div>

                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="text-[16px] font-black tracking-tight">
                              Pemberitahuan
                            </h2>

                            <span className="rounded-full border border-emerald-300/25 bg-emerald-400/15 px-2 py-0.5 text-[8px] font-black tracking-widest text-emerald-100">
                              LIVE
                            </span>
                          </div>

                          <div className="mt-1 text-[9px] font-bold uppercase tracking-[0.17em] text-emerald-100/65">
                            MGB ERP Notification Center
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setNotificationOpen(false);
                          setFilterOpen(false);
                        }}
                        aria-label="Tutup pemberitahuan"
                        className="flex h-9 w-9 items-center justify-center rounded-[13px] border border-white/10 bg-white/5 text-white/70 transition hover:border-white/20 hover:bg-white/15 hover:text-white active:scale-95"
                      >
                        <X size={17} />
                      </button>
                    </div>

                    {/* STATISTICS */}

                    <div className="relative mt-5 grid grid-cols-3 gap-2">

                      <div className="rounded-[15px] border border-white/10 bg-white/[0.07] px-3 py-3 backdrop-blur-md">
                        <div className="flex items-center gap-1.5 text-emerald-100/60">
                          <CircleDot size={11} />

                          <p className="text-[8px] font-bold uppercase tracking-wider">
                            Status
                          </p>
                        </div>

                        <p className="mt-1.5 text-[13px] font-black tracking-wide">
                          LIVE
                        </p>
                      </div>

                      <div className="rounded-[15px] border border-white/10 bg-white/[0.07] px-3 py-3 backdrop-blur-md">
                        <div className="flex items-center gap-1.5 text-emerald-100/60">
                          <Bell size={11} />

                          <p className="text-[8px] font-bold uppercase tracking-wider">
                            Belum dibaca
                          </p>
                        </div>

                        <p className="mt-1 text-[18px] font-black tabular-nums">
                          {unreadCount}
                        </p>
                      </div>

                      <div className="rounded-[15px] border border-white/10 bg-white/[0.07] px-3 py-3 backdrop-blur-md">
                        <div className="flex items-center gap-1.5 text-emerald-100/60">
                          <PackageCheck size={11} />

                          <p className="text-[8px] font-bold uppercase tracking-wider">
                            Ditampilkan
                          </p>
                        </div>

                        <p className="mt-1 text-[18px] font-black tabular-nums">
                          {filteredNotifications.length}
                        </p>
                      </div>
                    </div>

                    {/* HEADER ACTIONS */}

                    <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2">

                      <span className="text-[9px] font-semibold text-emerald-50/75">
                        {unreadCount > 0
                          ? `${unreadCount} notifikasi menunggu perhatian`
                          : "Semua notifikasi sudah dibaca"}
                      </span>

                      <div className="flex items-center gap-1.5">

                        <button
                          type="button"
                          onClick={() => setClearConfirmOpen(true)}
                          disabled={
                            clearingNotifications ||
                            notifications.length === 0
                          }
                          className="flex items-center gap-1.5 rounded-[11px] border border-rose-200/20 bg-rose-400/10 px-3 py-2 text-[9px] font-extrabold text-rose-50 transition hover:border-rose-100/40 hover:bg-rose-400/20 disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <Trash2 size={12} />

                          Bersihkan
                        </button>

                        <button
                          type="button"
                          onClick={markAllAsRead}
                          disabled={markingRead || unreadCount === 0}
                          className="flex items-center gap-1.5 rounded-[11px] border border-white/15 bg-white/10 px-3 py-2 text-[9px] font-extrabold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <CheckCheck size={12} />

                          {markingRead ? "Memproses..." : "Baca semua"}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* SEARCH & FILTER */}

                  <div className="shrink-0 border-b border-slate-200/70 bg-white/80 px-4 py-4 dark:border-slate-800 dark:bg-slate-900/90">

                    <div className="flex items-center gap-2">

                      <div className="group relative min-w-0 flex-1">

                        <Search
                          size={15}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 transition group-focus-within:text-emerald-500"
                        />

                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(event) =>
                            setSearchQuery(event.target.value)
                          }
                          placeholder="Cari pemberitahuan..."
                          className="h-11 w-full rounded-[14px] border border-slate-200 bg-slate-50/80 pl-10 pr-3 text-[11px] font-semibold text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800 dark:focus:ring-emerald-500/10"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setFilterOpen((current) => !current)
                        }
                        aria-expanded={filterOpen}
                        className={[
                          "flex h-11 shrink-0 items-center gap-2 rounded-[14px] border px-3 transition-all duration-200 active:scale-95",
                          filterOpen || hasActiveFilters
                            ? "border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-500/50 dark:bg-emerald-500/10 dark:text-emerald-400"
                            : "border-slate-200 bg-slate-50 text-slate-500 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-emerald-500/50",
                        ].join(" ")}
                      >
                        <SlidersHorizontal size={14} />

                        <span className="text-[10px] font-black">
                          Filter
                        </span>

                        {hasActiveFilters && (
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        )}
                      </button>
                    </div>

                    {/* FILTER PANEL */}

                    {filterOpen && (
                      <div className="mt-3 rounded-[17px] border border-emerald-100 bg-emerald-50/60 p-3 animate-in fade-in slide-in-from-top-1 duration-200 dark:border-emerald-900/60 dark:bg-emerald-950/25">

                        <div className="mb-3 flex items-center gap-2">
                          <div className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-400">
                            <Filter size={13} />
                          </div>

                          <span className="text-[10px] font-black text-slate-700 dark:text-slate-200">
                            Filter tanggal
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {[
                            { value: "all" as const, label: "Semua" },
                            { value: "today" as const, label: "Hari ini" },
                            { value: "7days" as const, label: "7 Hari" },
                            { value: "30days" as const, label: "30 Hari" },
                          ].map((option) => (
                            <button
                              key={option.value}
                              type="button"
                              onClick={() => setDateFilter(option.value)}
                              className={[
                                "rounded-[11px] border px-2 py-2.5 text-[9px] font-extrabold transition active:scale-95",
                                dateFilter === option.value
                                  ? "border-emerald-600 bg-emerald-600 text-white shadow-md shadow-emerald-900/10"
                                  : "border-slate-200 bg-white text-slate-500 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-emerald-500/50",
                              ].join(" ")}
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => setDateFilter("custom")}
                          className={[
                            "mt-2 flex w-full items-center gap-2 rounded-[11px] border px-3 py-2.5 text-left text-[10px] font-bold transition",
                            dateFilter === "custom"
                              ? "border-emerald-400 bg-white text-emerald-700 dark:border-emerald-500/50 dark:bg-slate-800 dark:text-emerald-400"
                              : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
                          ].join(" ")}
                        >
                          <CalendarDays size={13} />

                          Rentang tanggal custom

                          <ChevronRight
                            size={13}
                            className="ml-auto"
                          />
                        </button>

                        {dateFilter === "custom" && (
                          <div className="mt-2 grid grid-cols-2 gap-2">

                            <label className="rounded-[11px] border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-800">
                              <span className="mb-1.5 block text-[8px] font-black uppercase tracking-wider text-slate-400">
                                Dari
                              </span>

                              <input
                                type="date"
                                value={customStartDate}
                                max={
                                  customEndDate ||
                                  getTodayInputValue()
                                }
                                onChange={(event) =>
                                  setCustomStartDate(event.target.value)
                                }
                                className="w-full bg-transparent text-[10px] font-semibold text-slate-700 outline-none dark:text-slate-200 dark:[color-scheme:dark]"
                              />
                            </label>

                            <label className="rounded-[11px] border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-800">
                              <span className="mb-1.5 block text-[8px] font-black uppercase tracking-wider text-slate-400">
                                Sampai
                              </span>

                              <input
                                type="date"
                                value={customEndDate}
                                min={customStartDate || undefined}
                                max={getTodayInputValue()}
                                onChange={(event) =>
                                  setCustomEndDate(event.target.value)
                                }
                                className="w-full bg-transparent text-[10px] font-semibold text-slate-700 outline-none dark:text-slate-200 dark:[color-scheme:dark]"
                              />
                            </label>
                          </div>
                        )}

                        <div className="mt-3 flex items-center justify-between gap-2">
                          <span className="text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                            {dateFilterLabel}
                          </span>

                          <button
                            type="button"
                            onClick={resetFilters}
                            className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[9px] font-extrabold text-emerald-700 transition hover:bg-emerald-100 dark:text-emerald-400 dark:hover:bg-emerald-900/40"
                          >
                            <RotateCcw size={11} />
                            Reset
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* NOTIFICATION LIST */}

                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#F8FBF9] dark:bg-slate-950">

                    {notificationLoading &&
                    notifications.length === 0 ? (
                      <div className="flex min-h-[200px] flex-col items-center justify-center gap-3 px-6 text-center">
                        <div className="flex h-12 w-12 animate-pulse items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400">
                          <Bell size={20} />
                        </div>

                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                          Memuat pemberitahuan...
                        </p>
                      </div>
                    ) : notificationError &&
                      notifications.length === 0 ? (
                      <div className="flex min-h-[200px] flex-col items-center justify-center gap-3 px-6 text-center">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-500 dark:bg-rose-950/40 dark:text-rose-400">
                          <X size={20} />
                        </div>

                        <p className="max-w-[260px] text-xs font-semibold text-rose-500">
                          {notificationError}
                        </p>

                        <button
                          type="button"
                          onClick={() => void loadNotifications(false)}
                          className="rounded-[11px] bg-emerald-600 px-4 py-2.5 text-[10px] font-extrabold text-white transition hover:bg-emerald-700"
                        >
                          Coba Lagi
                        </button>
                      </div>
                    ) : filteredNotifications.length === 0 ? (
                      <div className="flex min-h-[220px] flex-col items-center justify-center px-6 text-center">

                        <div className="relative flex h-16 w-16 items-center justify-center rounded-[22px] border border-emerald-100 bg-white text-emerald-600 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-emerald-400">
                          <Bell size={25} />

                          <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#F8FBF9] bg-emerald-500 text-white dark:border-slate-950">
                            <Check size={12} />
                          </span>
                        </div>

                        <p className="mt-4 text-sm font-black text-slate-700 dark:text-slate-200">
                          Tidak ada hasil
                        </p>

                        <p className="mt-1 max-w-[260px] text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
                          {searchQuery
                            ? `Tidak ditemukan pemberitahuan untuk "${searchQuery}".`
                            : "Tidak ada pemberitahuan pada periode yang dipilih."}
                        </p>

                        {hasActiveFilters && (
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="mt-4 flex items-center gap-2 rounded-[11px] border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[9px] font-extrabold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400 dark:hover:bg-emerald-900/50"
                          >
                            <RotateCcw size={12} />
                            Reset filter
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100/80 dark:divide-slate-800/80">

                        {filteredNotifications.map((item) => {
                          const actor = getNotificationActor(item);

                          const purchaseLabel = getPurchaseLabel(item);
                          const transferLabel = getTransferLabel(item);

                          const link = getNotificationLink(item);

                          const isDelivery = isDeliveryNotification(item);
                          const isTransfer = isTransferNotification(item);

                          const title =
                            item.title ||
                            item.type ||
                            "Pemberitahuan baru";

                          const message =
                            item.message ||
                            item.description ||
                            "Ada aktivitas baru di MGB ERP.";

                          const isUnread =
                            item.read !== true && !item.readAt;

                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => void openNotification(item)}
                              className={[
                                "group relative flex w-full gap-3 px-4 py-4 text-left transition-all duration-200",
                                isUnread
                                  ? "bg-emerald-50/65 hover:bg-emerald-50 dark:bg-emerald-950/25 dark:hover:bg-emerald-950/45"
                                  : "bg-white hover:bg-slate-50 dark:bg-slate-950 dark:hover:bg-slate-900",
                              ].join(" ")}
                            >
                              {/* UNREAD INDICATOR */}

                              {isUnread && (
                                <>
                                  <span className="absolute bottom-0 left-0 top-0 w-[3px] bg-emerald-500" />

                                  <span className="absolute right-4 top-4 h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
                                </>
                              )}

                              {/* ICON */}

                              <div
                                className={[
                                  "mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] border transition-all duration-300 group-hover:scale-105",
                                  isUnread
                                    ? "border-emerald-200 bg-white text-emerald-600 shadow-sm dark:border-emerald-800/70 dark:bg-slate-900 dark:text-emerald-400"
                                    : "border-slate-100 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500",
                                ].join(" ")}
                              >
                                {isDelivery || isTransfer ? (
                                  <PackageCheck size={19} />
                                ) : (
                                  <MessageCircle size={19} />
                                )}
                              </div>

                              {/* CONTENT */}

                              <div className="min-w-0 flex-1 pr-2">

                                <div className="flex items-start justify-between gap-2">

                                  <div
                                    className={[
                                      "line-clamp-2 text-[12px] leading-snug",
                                      isUnread
                                        ? "font-black text-slate-800 dark:text-slate-100"
                                        : "font-bold text-slate-600 dark:text-slate-300",
                                    ].join(" ")}
                                  >
                                    {title}
                                  </div>

                                  {link && (
                                    <ExternalLink
                                      size={13}
                                      className="mt-0.5 shrink-0 text-slate-300 transition-colors group-hover:text-emerald-500 dark:text-slate-600 dark:group-hover:text-emerald-400"
                                    />
                                  )}
                                </div>

                                <p className="mt-1.5 line-clamp-3 text-[11px] leading-[1.7] text-slate-500 dark:text-slate-400">
                                  {message}
                                </p>

                                {/* METADATA */}

                                <div className="mt-3 flex flex-wrap items-center gap-2 text-[9px]">

                                  <span className="font-extrabold text-sky-600 dark:text-sky-400">
                                    {actor}
                                  </span>

                                  {purchaseLabel && (
                                    <span className="rounded-[6px] border border-emerald-100 bg-emerald-50 px-2 py-1 font-bold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-400">
                                      {purchaseLabel}
                                    </span>
                                  )}

                                  {transferLabel && (
                                    <span className="rounded-[6px] border border-emerald-100 bg-emerald-50 px-2 py-1 font-bold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-400">
                                      {transferLabel}
                                    </span>
                                  )}

                                  <span className="text-slate-400 dark:text-slate-500">
                                    {formatRelativeTime(item.createdAt)}
                                  </span>
                                </div>
                              </div>

                              {/* ARROW */}

                              <div className="flex shrink-0 items-center">
                                <ChevronRight
                                  size={16}
                                  className="text-slate-300 transition-all duration-200 group-hover:translate-x-1 group-hover:text-emerald-500 dark:text-slate-600 dark:group-hover:text-emerald-400"
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* PANEL FOOTER */}

                  <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200/70 bg-white/90 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/95">

                    <div className="flex items-center gap-2">
                      <span className="relative flex h-2 w-2">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                      </span>

                      <span className="text-[9px] font-black uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                        Notification Center
                      </span>
                    </div>

                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[8px] font-black tracking-wider text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                      SYNC 15S
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* DIVIDER */}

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
          data-modal="true"
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-md animate-in fade-in duration-200"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setClearConfirmOpen(false);
            }
          }}
        >
          <div className="relative w-full max-w-[400px] overflow-hidden rounded-[27px] border border-white/80 bg-white shadow-[0_30px_100px_rgba(2,44,34,0.28)] animate-in fade-in zoom-in-95 slide-in-from-bottom-3 duration-300 dark:border-slate-700 dark:bg-slate-900 dark:shadow-[0_30px_100px_rgba(0,0,0,0.65)]">

            {/* MODAL TOP */}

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

            {/* MODAL BODY */}

            <div className="p-5">

              <div className="mb-4 flex items-start gap-3 rounded-[15px] border border-amber-200/70 bg-amber-50/70 p-3 dark:border-amber-500/20 dark:bg-amber-500/5">
                <ShieldCheck
                  size={17}
                  className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400"
                />

                <p className="text-[10px] leading-relaxed text-amber-800 dark:text-amber-300">
                  Tindakan ini hanya membersihkan tampilan notifikasi
                  Anda, bukan menghapus riwayat aktivitas sistem.
                </p>
              </div>

              <div className="flex gap-2.5">

                <button
                  type="button"
                  onClick={() => setClearConfirmOpen(false)}
                  className="h-11 flex-1 rounded-[13px] border border-slate-200 bg-white text-[11px] font-extrabold text-slate-600 transition hover:bg-slate-50 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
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
      {/* PREMIUM PUSH NOTIFICATION */}
      {/* ===================================================== */}

      {pushNotification && (
        <div className="fixed right-4 top-[88px] z-[100] w-[min(390px,calc(100vw-2rem))] animate-in slide-in-from-right-5 fade-in duration-300">

          <div className="overflow-hidden rounded-[22px] border border-white/80 bg-white/95 shadow-[0_20px_70px_rgba(15,23,42,0.18)] backdrop-blur-2xl dark:border-slate-700/80 dark:bg-slate-900/95 dark:shadow-[0_20px_70px_rgba(0,0,0,0.55)]">

            {/* TOAST HEADER */}

            <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">

              <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] border border-emerald-100 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-400">
                {isDeliveryNotification(pushNotification) ? (
                  <PackageCheck size={19} />
                ) : (
                  <Bell size={19} />
                )}

                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900" />
              </div>

              <div className="min-w-0 flex-1">

                <p className="text-[9px] font-black uppercase tracking-[0.15em] text-emerald-700 dark:text-emerald-400">
                  MGB Inventory
                </p>

                <p className="mt-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  Pemberitahuan baru
                </p>
              </div>

              <button
                type="button"
                onClick={() => setPushNotification(null)}
                aria-label="Tutup pemberitahuan"
                className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            {/* TOAST CONTENT */}

            <button
              type="button"
              onClick={openPushNotification}
              className="block w-full px-4 py-4 text-left transition hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20"
            >
              <p className="text-[13px] font-black text-slate-900 dark:text-slate-100">
                {pushNotification.title || "Pemberitahuan baru"}
              </p>

              <p className="mt-1.5 line-clamp-3 text-[11px] leading-[1.8] text-slate-600 dark:text-slate-400">
                {pushNotification.message ||
                  pushNotification.description ||
                  "Ada aktivitas baru pada sistem."}
              </p>

              <div className="mt-4 flex items-center justify-between">

                <span className="text-[9px] font-semibold text-slate-400 dark:text-slate-500">
                  Ketuk untuk melihat detail
                </span>

                <span className="flex items-center gap-1.5 rounded-[10px] bg-emerald-50 px-3 py-2 text-[10px] font-extrabold text-emerald-700 transition hover:bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-400 dark:hover:bg-emerald-900/70">
                  Buka

                  <ChevronRight size={13} />
                </span>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* ===================================================== */}
      {/* GLOBAL ANIMATIONS */}
      {/* ===================================================== */}

      <style jsx global>{`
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