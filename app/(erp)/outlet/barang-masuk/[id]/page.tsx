"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  PackageCheck,
  RefreshCw,
  CheckCircle2,
  ArrowRight,
  Ban,
  AlertTriangle,
  Store,
  Truck,
  ShoppingCart,
  CalendarDays,
  FileText,
  Package,
  CircleDot,
  ShieldCheck,
  Clock3,
  ChevronRight,
  Info,
  Sparkles,
  LockKeyhole,
  X,
  Check,
  ArrowDownToLine,
  MessageCircle,
  Send,
  ImagePlus,
  AtSign,
  UserRound,
  Loader2,
} from "lucide-react";

type Item = {
  id: number;
  qty: number;
  receivedQty?: number | null;
  price: number;
  subtotal: number;
  voided?: boolean | null;
  /** Qty yang di-VOID sebagian dari qty awal item (satuan transaksi). */
  voidedQty?: number | null;
  voidQty?: number | null;
  quantityVoided?: number | null;
  voided_quantity?: number | null;
  isVoided?: boolean | null;
  voidStatus?: string | null;
  status?: string | null;
  voidedAt?: string | null;
  voidReason?: string | null;
  reason?: string | null;
  is_voided?: boolean | null;
  void_status?: string | null;
  voided_at?: string | null;
  void_reason?: string | null;
  barang: {
    id: number;
    code: string;
    name: string;
    /** Satuan transaksi yang dipakai pada form Qty Diterima. */
    unit: string;
    /** Satuan dasar hanya untuk informasi; konversi stok dilakukan satu kali di API. */
    baseUnit?: string | null;
    conversionRate?: number | null;
  };
};

type OutletInfo = {
  id?: number | null;
  code: string;
  name: string;
  active?: boolean;
};

type PayableInfo = {
  id: number;
  invoiceNumber: string;
  invoiceDate?: string | null;
  dueDate?: string | null;
  amount: number;
  paidAmount: number;
  outstanding: number;
  status: string;
};

type PurchaseInfo = {
  id: number;
  number: string;
  status: string;
  purchaseDate?: string;
  remarks?: string | null;
  paymentMethod?: string | null;
  invoiceNumber?: string | null;
  payable?: PayableInfo | null;
  invoiceRequired?: boolean;
};

type Detail = {
  id: number;
  sourceId: number;
  sumber: "PURCHASE" | "TRANSFER";
  nomor: string;
  tanggal: string;
  status: string;
  remarks?: string | null;

  outlet?: OutletInfo | null;

  supplier?: {
    id?: number;
    code: string;
    name: string;
  } | null;

  sourceOutlet?: OutletInfo | null;

  purchase?: PurchaseInfo | null;

  transfer?: {
    id: number;
    number: string;
    status: string;
    transferDate?: string;
    remarks?: string | null;
    sourceOutlet?: OutletInfo | null;
    destinationOutlet?: OutletInfo | null;
  } | null;

  items: Item[];

  totalQty?: number;
  totalReceivedQty?: number;
  totalValue?: number;
};

type CurrentUser = {
  id?: number;
  role?: string;
  outletId?: number | null;
};

type MentionUser = {
  id: number;
  name: string;
  username?: string | null;
  role?: string | null;
};

type DiscussionComment = {
  id: string | number;
  content: string;
  imageUrl?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  user?: MentionUser | null;
  mentions?: MentionUser[];
};

type CommentImage = {
  url: string;
  name?: string;
};

type FeedbackState = {
  open: boolean;
  type: "success" | "error";
  title: string;
  message: string;
};

export default function OutletBarangMasukDetailPage() {
  const params = useParams();
  const router = useRouter();

  const id = String(params.id);

  const [data, setData] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [receiving, setReceiving] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const [role, setRole] = useState("");
  const [userOutletId, setUserOutletId] =
    useState<number | null>(null);

  const [currentUser, setCurrentUser] =
    useState<CurrentUser & { name?: string; username?: string } | null>(null);

  // =====================================================
  // DISCUSSION / COMMENTS
  // =====================================================

  const [comments, setComments] = useState<DiscussionComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentSending, setCommentSending] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [mentionUsers, setMentionUsers] = useState<MentionUser[]>([]);
  const [mentionLoading, setMentionLoading] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionOpen, setMentionOpen] = useState(false);
  const [selectedMentionUserIds, setSelectedMentionUserIds] = useState<number[]>([]);
  const [commentImage, setCommentImage] = useState<CommentImage | null>(null);
  const [commentImageLoading, setCommentImageLoading] = useState(false);
  const [imageViewerUrl, setImageViewerUrl] = useState<string | null>(null);
  const commentImageInputRef = useRef<HTMLInputElement | null>(null);

  const [receivedQty, setReceivedQty] =
    useState<Record<number, number>>({});

  // Harga penerimaan hanya dapat diubah Admin Pusat setelah item diterima.
  const [priceDrafts, setPriceDrafts] =
    useState<Record<number, string>>({});
  const [savingPriceId, setSavingPriceId] =
    useState<number | null>(null);

  const [invoiceNumber, setInvoiceNumber] =
    useState("");
  const [tempoBasis, setTempoBasis] = useState<"PO_DATE" | "INVOICE_EXCHANGE_DATE">("PO_DATE");
  const [invoiceExchangeDate, setInvoiceExchangeDate] = useState("");

  // =====================================================
  // CUSTOM MODAL
  // =====================================================

  const [confirmOpen, setConfirmOpen] = useState(false);

  const [feedback, setFeedback] =
    useState<FeedbackState>({
      open: false,
      type: "success",
      title: "",
      message: "",
    });

  // =====================================================
  // HELPERS
  // =====================================================

  const normalizeStatus = (
    value?: string | null
  ) =>
    String(value || "")
      .trim()
      .toUpperCase();

  const normalizePaymentMethod = (
    value?: string | null
  ) =>
    String(value || "")
      .trim()
      .toUpperCase();

  const formatNumber = (value: number) =>
    new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 2,
    }).format(Number(value || 0));

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Number(value || 0));

  const formatDate = (
    value?: string | null
  ) => {
    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "-";
    }

    return date.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  };

  const formatDateTime = (
    value?: string | null
  ) => {
    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "-";
    }

    return date.toLocaleString("id-ID", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  /**
   * Qty VOID parsial dibaca terpisah dari qty transaksi.
   * Backend dapat mengirim salah satu nama field berikut agar tetap
   * kompatibel dengan beberapa versi API.
   */
  const getItemVoidedQty = (item: Item) => {
    const raw =
      item.voidedQty ??
      item.voidQty ??
      item.quantityVoided ??
      item.voided_quantity;
    const value = Number(raw ?? 0);
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  };

  const getItemActiveQty = (item: Item) => {
    const orderedQty = Math.max(0, Number(item.qty || 0));
    const voidedQty = Math.min(orderedQty, getItemVoidedQty(item));
    return Math.max(0, orderedQty - voidedQty);
  };

  const isItemPartiallyVoided = (item: Item) => {
    const orderedQty = Math.max(0, Number(item.qty || 0));
    const voidedQty = getItemVoidedQty(item);
    if (voidedQty > 0 && voidedQty < orderedQty) return true;

    const status = normalizeStatus(
      item.voidStatus ?? item.void_status ?? item.status
    );
    return ["PARTIAL_VOID", "VOID_PARTIAL", "PARTIALLY_VOIDED"].includes(status);
  };

  const isItemVoided = (item: Item) => {
    const orderedQty = Math.max(0, Number(item.qty || 0));
    const voidedQty = getItemVoidedQty(item);

    // Void sebagian tidak boleh memblokir sisa qty yang masih aktif.
    if (voidedQty > 0 && voidedQty < orderedQty) return false;
    if (orderedQty > 0 && voidedQty >= orderedQty) return true;

    const status = normalizeStatus(
      item.voidStatus ?? item.void_status ?? item.status
    );
    if (["PARTIAL_VOID", "VOID_PARTIAL", "PARTIALLY_VOIDED"].includes(status)) {
      return false;
    }

    if (
      item.voided === true ||
      item.isVoided === true ||
      item.is_voided === true ||
      ["VOID", "VOIDED", "CANCELLED", "CANCELED"].includes(status)
    ) {
      return true;
    }

    // Metadata void tanpa qty parsial tetap dianggap VOID penuh (legacy API).
    if (item.voidedAt || item.voided_at || item.voidReason || item.void_reason) {
      return true;
    }
    return false;
  };

  const getVoidReason = (
    item: Item
  ) =>
    item.voidReason ??
    item.void_reason ??
    item.reason ??
    null;

  const showFeedback = (
    type: "success" | "error",
    title: string,
    message: string
  ) => {
    setFeedback({
      open: true,
      type,
      title,
      message,
    });
  };

  const closeFeedback = () => {
    setFeedback((prev) => ({
      ...prev,
      open: false,
    }));
  };

  // =====================================================
  // LOAD CURRENT USER
  // =====================================================

  const loadCurrentUser = async () => {
    try {
      const response = await fetch(
        "/api/me",
        {
          cache: "no-store",
        }
      );

      if (!response.ok) return;

      const result = await response.json();

      const user: CurrentUser =
        result?.user ??
        result?.data ??
        result ??
        {};

      setCurrentUser(user as CurrentUser & {
        name?: string;
        username?: string;
      });

      setRole(
        String(user.role || "")
          .trim()
          .toUpperCase()
      );

      setUserOutletId(
        user.outletId == null
          ? null
          : Number(user.outletId)
      );
    } catch (error) {
      console.error(
        "LOAD CURRENT USER ERROR:",
        error
      );
    }
  };


  // =====================================================
  // DISCUSSION HELPERS
  // =====================================================

  const commentsEndpoint = `/api/outlet/barang-masuk/${encodeURIComponent(
    id
  )}/comments`;

  const normalizeComments = (result: any): DiscussionComment[] => {
    const raw = Array.isArray(result)
      ? result
      : Array.isArray(result?.comments)
      ? result.comments
      : Array.isArray(result?.data)
      ? result.data
      : [];

    return raw.map((item: any, index: number) => ({
      id: item?.id ?? `comment-${index}`,
      content: String(
        item?.content ??
          item?.message ??
          item?.text ??
          ""
      ),
      imageUrl:
        item?.imageUrl ??
        item?.image_url ??
        item?.attachmentUrl ??
        item?.attachment_url ??
        null,
      createdAt:
        item?.createdAt ??
        item?.created_at ??
        item?.createdAt,
      updatedAt:
        item?.updatedAt ??
        item?.updated_at ??
        null,
      user: item?.user
        ? {
            id: Number(item.user.id),
            name: String(
              item.user.name ??
                item.user.fullName ??
                item.user.username ??
                "User"
            ),
            username:
              item.user.username ??
              null,
            role:
              item.user.role ??
              null,
          }
        : null,
      mentions: Array.isArray(item?.mentions)
        ? item.mentions
            .map((mention: any) => {
              const source = mention?.user ?? mention ?? {};
              const mentionId = Number(
                source?.id ??
                  source?.userId ??
                  source?._id
              );

              const mentionUsername = String(
                source?.username ??
                  source?.userName ??
                  source?.login ??
                  ""
              ).trim();

              const mentionName = String(
                source?.name ??
                  source?.fullname ??
                  source?.fullName ??
                  mentionUsername ??
                  ""
              ).trim();

              return {
                id: mentionId,
                name:
                  mentionName ||
                  mentionUsername ||
                  `User ${mentionId}`,
                username:
                  mentionUsername || null,
                role:
                  source?.role ??
                  source?.roleName ??
                  null,
              } satisfies MentionUser;
            })
            .filter(
              (mention: MentionUser) =>
                Number.isInteger(mention.id) &&
                mention.id > 0
            )
        : [],
    }));
  };

  const loadComments = async () => {
    try {
      setCommentsLoading(true);

      const response = await fetch(
        commentsEndpoint,
        {
          cache: "no-store",
        }
      );

      if (!response.ok) {
        if (response.status === 404) {
          setComments([]);
          return;
        }

        throw new Error(
          "Gagal memuat diskusi transaksi."
        );
      }

      const result = await response.json();
      setComments(normalizeComments(result));
    } catch (error) {
      console.error(
        "LOAD BARANG MASUK COMMENTS ERROR:",
        error
      );
    } finally {
      setCommentsLoading(false);
    }
  };

  const loadMentionUsers = async () => {
    // Endpoint khusus mention. Jangan gunakan /api/master/user karena
    // endpoint tersebut memang memiliki permission Master User yang ketat.
    try {
      setMentionLoading(true);

      const response = await fetch(
        "/api/outlet/barang-masuk/mention-users",
        {
          method: "GET",
          cache: "no-store",
          headers: {
            Accept: "application/json",
          },
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result?.message ||
            "Gagal mengambil daftar user untuk mention."
        );
      }

      const raw = Array.isArray(result?.data)
        ? result.data
        : Array.isArray(result?.users)
        ? result.users
        : Array.isArray(result)
        ? result
        : [];

      const normalized = raw
        .map((item: any) => {
          const source = item?.user ?? item ?? {};
          const id = Number(
            source?.id ?? source?.userId ?? source?._id
          );
          const username = String(
            source?.username ??
              source?.userName ??
              source?.login ??
              ""
          ).trim();
          const name = String(
            source?.fullname ??
              source?.fullName ??
              source?.name ??
              username ??
              ""
          ).trim();
          const role = String(
            source?.role ?? source?.roleName ?? ""
          ).trim();

          return {
            id,
            name: name || username || `User ${id}`,
            username: username || null,
            role: role || null,
          } satisfies MentionUser;
        })
        .filter(
          (user: MentionUser) =>
            Number.isInteger(user.id) && user.id > 0
        );

      // Deduplicate agar user tidak muncul dua kali di dropdown.
      const uniqueUsers = Array.from(
        new Map(
          normalized.map((user: MentionUser) => [user.id, user])
        ).values()
      );

      setMentionUsers(uniqueUsers);
    } catch (error) {
      console.error(
        "LOAD MENTION USERS ERROR:",
        error
      );
      setMentionUsers([]);
    } finally {
      setMentionLoading(false);
    }
  };

  const getMentionToken = (value: string) => {
    const atIndex = value.lastIndexOf("@");

    if (atIndex < 0) return null;

    // "@" harus berada di awal teks atau setelah whitespace.
    if (
      atIndex > 0 &&
      !/\s/.test(value.charAt(atIndex - 1))
    ) {
      return null;
    }

    const token = value.slice(atIndex + 1);

    // Jika mention yang baru dipilih sudah diikuti teks biasa,
    // jangan buka dropdown lagi.
    const lowerToken = token.toLowerCase();

    const hasCompletedMention = selectedMentionUserIds.some(
      (userId) => {
        const user = mentionUsers.find(
          (candidate) => Number(candidate.id) === Number(userId)
        );

        if (!user) return false;

        const name = String(user.name || "").trim();
        if (!name) return false;

        const lowerName = name.toLowerCase();

        return (
          lowerToken === lowerName ||
          lowerToken.startsWith(`${lowerName} `)
        );
      }
    );

    if (hasCompletedMention) return null;

    return token;
  };

  const filteredMentionUsers = useMemo(() => {
    const query = mentionQuery.trim().toLowerCase();

    if (!query) {
      return mentionUsers.slice(0, 8);
    }

    return mentionUsers
      .filter((user) =>
        [
          user.name,
          user.username || "",
          user.role || "",
        ]
          .join(" ")
          .toLowerCase()
          .includes(query)
      )
      .slice(0, 8);
  }, [mentionUsers, mentionQuery]);

  // Mention menggunakan NAMA user sebagai label yang terlihat.
  // Username hanya dipakai sebagai fallback jika nama kosong.
  const getMentionHandle = (user: MentionUser) =>
    String(
      user.name?.trim() ||
        user.username?.trim() ||
        `User ${user.id}`
    ).trim();

  const handleCommentChange = (value: string) => {
    setCommentText(value);

    // Hapus ID mention yang sudah tidak lagi ada di teks.
    setSelectedMentionUserIds((current) =>
      current.filter((userId) => {
        const user = mentionUsers.find(
          (candidate) => Number(candidate.id) === Number(userId)
        );
        if (!user) return false;
        return value
          .toLowerCase()
          .includes(`@${getMentionHandle(user).toLowerCase()}`);
      })
    );

    const token = getMentionToken(value);

    if (token !== null) {
      setMentionQuery(token);
      setMentionOpen(true);
      if (!mentionUsers.length) void loadMentionUsers();
      return;
    }

    setMentionOpen(false);
    setMentionQuery("");
  };

  const insertMention = (user: MentionUser) => {
    const atIndex = commentText.lastIndexOf("@");

    if (atIndex < 0) return;

    if (
      atIndex > 0 &&
      !/\s/.test(commentText.charAt(atIndex - 1))
    ) {
      return;
    }

    const before = commentText.slice(0, atIndex);
    const mentionLabel = `@${getMentionHandle(user)}`;
    const nextText = `${before}${mentionLabel} `;

    setCommentText(nextText);
    setSelectedMentionUserIds((current) =>
      current.includes(Number(user.id))
        ? current
        : [...current, Number(user.id)]
    );
    setMentionOpen(false);
    setMentionQuery("");
  };

  const openMentionPicker = () => {
    if (!mentionUsers.length) void loadMentionUsers();

    const token = getMentionToken(commentText);
    if (token === null) {
      const separator =
        commentText.length > 0 && !/\s$/.test(commentText) ? " " : "";
      setCommentText(`${commentText}${separator}@`);
      setMentionQuery("");
    } else {
      setMentionQuery(token);
    }
    setMentionOpen(true);
  };

  // =====================================================
  // COMMENT IMAGE / ATTACHMENT HELPERS
  // =====================================================
  //
  // FOTO DIPISAH DARI TEKS KOMENTAR.
  //
  // - Teks komentar maksimal 500 karakter.
  // - Foto di-upload terpisah sebagai multipart/form-data.
  // - Database komentar hanya menerima imageUrl/path foto.
  // - Foto boleh dikirim tanpa teks komentar.
  // - Mention tetap dikirim melalui comment API.
  //
  // Komentar lama yang masih menggunakan marker base64/path
  // tetap dibaca melalui extractCommentImage() agar backward
  // compatible.
  //

  const COMMENT_MAX_LENGTH = 500;

  const COMMENT_IMAGE_START = "\n\n<!--COMMENT_IMAGE:";
  const COMMENT_IMAGE_END = "-->";

  const extractCommentImage = (content: string) => {
    const start = content.indexOf(COMMENT_IMAGE_START);

    if (start < 0) {
      return {
        text: content,
        imageUrl: null as string | null,
      };
    }

    const urlStart = start + COMMENT_IMAGE_START.length;
    const end = content.indexOf(COMMENT_IMAGE_END, urlStart);

    if (end < 0) {
      return {
        text: content,
        imageUrl: null as string | null,
      };
    }

    return {
      text: content.slice(0, start).trimEnd(),
      imageUrl: content.slice(urlStart, end).trim() || null,
    };
  };

  const compressCommentImage = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      throw new Error("File yang dipilih harus berupa gambar.");
    }

    const maxDimension = 1600;
    const quality = 0.82;

    const bitmap = await createImageBitmap(file);

    const scale = Math.min(
      1,
      maxDimension / Math.max(bitmap.width, bitmap.height)
    );

    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");

    if (!context) {
      bitmap.close();
      throw new Error("Browser tidak mendukung pemrosesan gambar.");
    }

    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    // Semua foto dikonversi ke JPEG agar ukuran upload lebih ringan.
    const dataUrl = canvas.toDataURL("image/jpeg", quality);

    canvas.width = 1;
    canvas.height = 1;

    const response = await fetch(dataUrl);
    const blob = await response.blob();

    return new File(
      [blob],
      file.name.replace(/\.[^.]+$/, "") + ".jpg",
      {
        type: "image/jpeg",
      }
    );
  };

  const uploadCommentImage = async (file: File) => {
    const compressedFile = await compressCommentImage(file);

    const formData = new FormData();
    formData.append("file", compressedFile);

    const response = await fetch(
      `/api/outlet/barang-masuk/${encodeURIComponent(id)}/comments/image`,
      {
        method: "POST",
        body: formData,
      }
    );

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result?.message ||
          result?.error ||
          "Gagal meng-upload foto komentar."
      );
    }

    const imageUrl =
      result?.url ??
      result?.imageUrl ??
      result?.path ??
      result?.data?.url ??
      result?.data?.imageUrl ??
      result?.data?.path ??
      null;

    if (!imageUrl || typeof imageUrl !== "string") {
      throw new Error(
        "Server upload tidak mengembalikan URL/path foto yang valid."
      );
    }

    return imageUrl;
  };

  const handleCommentImageChange = async (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];

    // Reset value agar foto yang sama bisa dipilih lagi.
    event.target.value = "";

    if (!file) return;

    try {
      setCommentImageLoading(true);

      const imageUrl = await uploadCommentImage(file);

      setCommentImage({
        url: imageUrl,
        name: file.name,
      });
    } catch (error) {
      console.error("COMMENT IMAGE UPLOAD ERROR:", error);

      showFeedback(
        "error",
        "Foto Tidak Dapat Dikirim",
        error instanceof Error
          ? error.message
          : "Gagal meng-upload foto komentar."
      );
    } finally {
      setCommentImageLoading(false);
    }
  };

  const removeCommentImage = () => {
    setCommentImage(null);

    if (commentImageInputRef.current) {
      commentImageInputRef.current.value = "";
    }
  };

  const openCommentImagePicker = () => {
    if (commentSending || commentImageLoading) return;
    commentImageInputRef.current?.click();
  };

  // =====================================================
  // COMMENT IMAGE URL
  // =====================================================
  // API bisa mengembalikan path foto dalam beberapa bentuk:
  // /uploads/..., uploads/..., \uploads\..., atau URL absolut.
  // Normalisasi di client supaya foto komentar konsisten tampil
  // baik untuk ADMIN maupun OUTLET_ADMIN.
  const normalizeCommentImageUrl = (value?: string | null) => {
    if (!value || typeof value !== "string") return null;

    let url = value.trim();
    if (!url) return null;

    // JSON/API lama kadang menyimpan escaped slash/backslash.
    url = url.replace(/\\/g, "/").replace(/\\\//g, "/");

    // Jangan mengubah data URL atau URL absolut.
    if (/^(data:|blob:|https?:\/\/)/i.test(url)) {
      return url;
    }

    // Path filesystem yang mungkin ikut tersimpan jangan dikirim sebagai
    // C:\... atau /public/... ke browser. Ambil bagian public/uploads.
    const publicUploadsIndex = url.toLowerCase().lastIndexOf("/public/uploads/");
    if (publicUploadsIndex >= 0) {
      url = url.slice(publicUploadsIndex + "/public".length);
    }

    const uploadsIndex = url.toLowerCase().indexOf("/uploads/");
    if (uploadsIndex >= 0) {
      url = url.slice(uploadsIndex);
    } else if (url.toLowerCase().startsWith("uploads/")) {
      url = `/${url}`;
    }

    // Path yang bukan absolute browser path dianggap relative ke root.
    if (!url.startsWith("/")) {
      url = `/${url}`;
    }

    return url;
  };

  const openImageViewer = (imageUrl: string) => {
    const normalizedUrl = normalizeCommentImageUrl(imageUrl);
    if (normalizedUrl) setImageViewerUrl(normalizedUrl);
  };

  const closeImageViewer = () => {
    setImageViewerUrl(null);
  };

  useEffect(() => {
    if (!imageViewerUrl) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setImageViewerUrl(null);
      }
    };

    document.addEventListener("keydown", handleEscape);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [imageViewerUrl]);

  const submitComment = async () => {
    const textContent = commentText.trim();

    if (textContent.length > COMMENT_MAX_LENGTH) {
      showFeedback(
        "error",
        "Komentar Terlalu Panjang",
        `Komentar maksimal ${COMMENT_MAX_LENGTH} karakter.`
      );
      return;
    }

    const imageUrl = commentImage?.url ?? null;

    // FOTO BOLEH DIKIRIM TANPA TEKS.
    if (!textContent && !imageUrl) return;

    if (commentSending || commentImageLoading) return;

    try {
      setCommentSending(true);

      const validMentionUserIds = selectedMentionUserIds.filter(
        (userId) => {
          const user = mentionUsers.find(
            (candidate) => Number(candidate.id) === Number(userId)
          );

          if (!user) return false;

          return textContent
            .toLowerCase()
            .includes(`@${getMentionHandle(user).toLowerCase()}`);
        }
      );

      const response = await fetch(
        commentsEndpoint,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            // IMPORTANT:
            // content hanya teks, sehingga batas 500 karakter
            // tidak tercampur dengan URL/path foto.
            content: textContent,
            imageUrl,
            mentionUserIds: validMentionUserIds,
          }),
        }
      );

      const result =
        await response.json().catch(
          () => ({})
        );

      if (!response.ok) {
        throw new Error(
          result?.message ||
            result?.error ||
            "Gagal mengirim komentar."
        );
      }

      setCommentText("");
      setCommentImage(null);

      if (commentImageInputRef.current) {
        commentImageInputRef.current.value = "";
      }

      setMentionOpen(false);
      setMentionQuery("");
      setSelectedMentionUserIds([]);

      const created =
        result?.comment ??
        result?.data ??
        result;

      if (created?.content !== undefined || created?.imageUrl) {
        setComments((prev) => [
          ...prev,
          normalizeComments([created])[0],
        ]);
      } else {
        await loadComments();
      }
    } catch (error) {
      showFeedback(
        "error",
        "Komentar Gagal Dikirim",
        error instanceof Error
          ? error.message
          : "Gagal mengirim komentar/diskusi."
      );
    } finally {
      setCommentSending(false);
    }
  };

  const formatCommentTime = (
    value?: string | null
  ) => {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "";
    }

    return date.toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const highlightMentions = (
    content: string,
    mentions: MentionUser[] = []
  ) => {
    const { text: visibleContent } = extractCommentImage(content);
    const mentionNames = Array.from(
      new Set(
        mentions
          .map((mention) =>
            String(
              mention?.name ||
                mention?.username ||
                ""
            ).trim()
          )
          .filter(Boolean)
      )
    ).sort((a, b) => b.length - a.length);

    // Fallback untuk komentar lama yang belum mengembalikan
    // relation mentions dari API.
    if (mentionNames.length === 0) {
      return visibleContent
        .split(/(@[^\s@]+(?:\s[^\s@]+)*)/g)
        .map((part, index) =>
          part.startsWith("@") ? (
            <span
              key={`${part}-${index}`}
              className="font-extrabold text-[var(--erp-legacy-7a4e73)]"
            >
              {part}
            </span>
          ) : (
            <span key={`${part}-${index}`}>
              {part}
            </span>
          )
        );
    }

    const escapedNames = mentionNames.map((name) =>
      name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    );

    const mentionRegex = new RegExp(
      `(@(?:${escapedNames.join("|")}))(?=\\s|$)`,
      "gi"
    );

    const parts = visibleContent.split(mentionRegex);

    return parts.map((part, index) => {
      const isMention = mentionNames.some(
        (name) =>
          part.toLowerCase() ===
          `@${name}`.toLowerCase()
      );

      return isMention ? (
        <span
          key={`${part}-${index}`}
          className="font-extrabold text-[var(--erp-legacy-7a4e73)]"
        >
          {part}
        </span>
      ) : (
        <span key={`${part}-${index}`}>
          {part}
        </span>
      );
    });
  };

  // =====================================================
  // LOAD DETAIL
  // =====================================================

  const loadData = async () => {
    try {
      setLoading(true);

      const response = await fetch(
        `/api/outlet/barang-masuk/${encodeURIComponent(
          id
        )}`,
        {
          cache: "no-store",
        }
      );

      if (!response.ok) {
        setData(null);
        return;
      }

      const result = await response.json();

      const detail: Detail =
        result?.data ?? result;

      if (!detail) {
        setData(null);
        return;
      }

      const normalizedItems = Array.isArray(
        detail.items
      )
        ? detail.items.map(
            (item: Item) => {
              const raw = item as any;

              // API lama/berbeda versi bisa mengirim nama field
              // received dengan bentuk yang berbeda. Satukan semuanya
              // menjadi receivedQty supaya angka penerimaan tidak hilang.
              const normalizedReceivedQty = Math.max(
                0,
                Number(
                  raw.receivedQty ??
                    raw.received ??
                    raw.qtyReceived ??
                    raw.received_quantity ??
                    0
                )
              );

              return {
                ...item,
                receivedQty: normalizedReceivedQty,
                voidedQty: Math.max(0, Number(
                  raw.voidedQty ?? raw.voidQty ?? raw.quantityVoided ?? raw.voided_quantity ?? 0
                )),
                voided:
                  item.voided ??
                  item.isVoided ??
                  item.is_voided ??
                  false,
              };
            }
          )
        : [];

      const normalizedDetail: Detail = {
        ...detail,
        items: normalizedItems,
      };

      setData(normalizedDetail);
      setPriceDrafts(
        Object.fromEntries(
          normalizedItems.map((item: Item) => [
            item.id,
            String(Number(item.price || 0)),
          ])
        )
      );

      const initialReceived: Record<
        number,
        number
      > = {};

      const detailStatus = normalizeStatus(
        normalizedDetail.status
      );

      const detailPurchaseStatus =
        normalizeStatus(
          normalizedDetail.purchase?.status
        );

      const detailAlreadyReceived =
        detailStatus === "RECEIVED" ||
        detailStatus === "SELESAI" ||
        detailPurchaseStatus === "RECEIVED";

      normalizedItems.forEach(
        (item: Item) => {
          if (isItemVoided(item)) {
            initialReceived[item.id] = 0;
            return;
          }

          const orderedQty = getItemActiveQty(item);

          // PURCHASE: Qty Diterima boleh melebihi Qty PO.
          // TRANSFER: tetap dibatasi maksimal Qty Kirim.
          const rawPersistedReceivedQty = Math.max(
            0,
            Number(item.receivedQty ?? 0)
          );

          const persistedReceivedQty =
            normalizedDetail.sumber === "TRANSFER"
              ? Math.min(
                  orderedQty,
                  rawPersistedReceivedQty
                )
              : rawPersistedReceivedQty;

          if (detailAlreadyReceived) {
            /*
             * SETELAH RECEIVE BERHASIL: tampilkan TOTAL QTY YANG
             * BENAR-BENAR SUDAH DITERIMA.
             *
             * Bug sebelumnya untuk PURCHASE memakai:
             *   orderedQty - previouslyReceived
             *
             * Jadi kalau qty kirim 10 dan receivedQty tersimpan 10,
             * UI menghitung 10 - 10 = 0. Akibatnya setelah receive
             * berhasil halaman reload dan Qty Diterima kembali 0.
             *
             * Untuk transaksi RECEIVED, receivedQty adalah angka
             * authoritative dari server. Jika API lama belum mengirim
             * field tersebut, fallback ke qty order agar data yang sudah
             * selesai diterima tetap tampil benar.
             */
            initialReceived[item.id] =
              persistedReceivedQty > 0
                ? persistedReceivedQty
                : orderedQty;
            return;
          }

          if (
            normalizedDetail.sumber ===
            "TRANSFER"
          ) {
            // Transfer memakai total receivedQty yang sudah tersimpan.
            initialReceived[item.id] =
              persistedReceivedQty;
            return;
          }

          /*
           * PURCHASE yang belum selesai: field input adalah QTY YANG
           * AKAN DITERIMA SEKARANG, jadi tampilkan sisa yang belum
           * diterima sebagai nilai awal.
           *
           * Setelah itu user boleh mengubah Qty Diterima melebihi
           * Qty PO. Nilai receivedQty dari server tetap ditampilkan
           * apa adanya untuk PURCHASE.
           */
          initialReceived[item.id] = Math.max(
            0,
            orderedQty - persistedReceivedQty
          );
        }
      );

      setReceivedQty(initialReceived);

      const storedInvoice =
        normalizedDetail.purchase
          ?.invoiceNumber ??
        normalizedDetail.purchase
          ?.payable?.invoiceNumber ??
        "";

      setInvoiceNumber(
        String(storedInvoice || "")
      );
    } catch (error) {
      console.error(
        "LOAD BARANG MASUK DETAIL ERROR:",
        error
      );

      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCurrentUser();
    loadData();
    loadComments();
    void loadMentionUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // =====================================================
  // DERIVED STATUS
  // =====================================================

  const normalizedStatus = normalizeStatus(
    data?.status
  );

  const purchaseStatus = normalizeStatus(
    data?.purchase?.status
  );

  const purchasePaymentMethod =
    normalizePaymentMethod(
      data?.purchase?.paymentMethod
    );

  const purchasePayable =
    data?.purchase?.payable ?? null;

  const isPurchase =
    data?.sumber === "PURCHASE";

  const isTransfer =
    data?.sumber === "TRANSFER";

  const isTempoPurchase =
    isPurchase &&
    purchasePaymentMethod === "TEMPO";

  const invoiceNumberTrimmed =
    invoiceNumber.trim();

  const isCancelledPurchase =
    isPurchase &&
    (purchaseStatus === "CANCELLED" ||
      purchaseStatus === "CANCELED" ||
      normalizedStatus === "CANCELLED" ||
      normalizedStatus === "CANCELED");

  const canCancelPurchase =
    isPurchase &&
    role === "ADMIN" &&
    purchaseStatus === "RECEIVED" &&
    !isCancelledPurchase;

  const invoiceRequired =
    isTempoPurchase && !purchasePayable;

  const invoiceNumberValid =
    !invoiceRequired ||
    invoiceNumberTrimmed.length > 0;

  const alreadyReceived =
    !isCancelledPurchase &&
    ((isPurchase &&
      purchaseStatus === "RECEIVED") ||
      normalizedStatus === "RECEIVED" ||
      normalizedStatus === "SELESAI");

  const isPartial =
    normalizedStatus === "PARTIAL";

  const isWaiting =
    normalizedStatus === "SENT" ||
    normalizedStatus === "PENDING";

  // =====================================================
  // OUTLET
  // =====================================================

  const destinationOutlet =
    data?.transfer?.destinationOutlet ??
    data?.outlet ??
    null;

  const sourceOutlet =
    data?.transfer?.sourceOutlet ??
    data?.sourceOutlet ??
    null;

  const isOutletUser =
    role === "OUTLET_ADMIN" ||
    role === "ADMIN_OUTLET";

  const destinationOutletId =
    destinationOutlet?.id == null
      ? null
      : Number(destinationOutlet.id);

  const outletOwnershipValid =
    !isOutletUser ||
    destinationOutletId == null ||
    userOutletId == null ||
    destinationOutletId === userOutletId;

  // =====================================================
  // ITEMS
  // =====================================================

  const receivableItems = useMemo(
    () =>
      (data?.items ?? []).filter(
        (item) => !isItemVoided(item)
      ),
    [data?.items]
  );

  const voidedItems = useMemo(
    () =>
      (data?.items ?? []).filter(
        (item) => isItemVoided(item)
      ),
    [data?.items]
  );

  const hasReceivableItems =
    receivableItems.length > 0;

  // =====================================================
  // TOTALS
  // =====================================================

  const totalQty = useMemo(
    () =>
      receivableItems.reduce(
        (sum, item) => sum + getItemActiveQty(item),
        0
      ),
    [receivableItems]
  );

  const totalVoidQty = useMemo(
    () =>
      voidedItems.reduce(
        (sum, item) =>
          sum + Number(item.qty || 0),
        0
      ),
    [voidedItems]
  );

  const totalReceivedQty = useMemo(
    () =>
      receivableItems.reduce(
        (sum, item) => {
          if (isTransfer) {
            return (
              sum +
              Number(
                receivedQty[item.id] ?? 0
              )
            );
          }

          return (
            sum +
            Number(receivedQty[item.id] ?? 0)
          );
        },
        0
      ),
    [
      receivableItems,
      receivedQty,
      isTransfer,
    ]
  );

  const totalValue = useMemo(
    () =>
      receivableItems.reduce(
        (sum, item) =>
          sum +
          getItemActiveQty(item) *
            Number(item.price || 0),
        0
      ),
    [receivableItems]
  );

  const totalReceivedValue = useMemo(
    () =>
      receivableItems.reduce(
        (sum, item) => {
          const qty = Number(
            receivedQty[item.id] ?? 0
          );

          return (
            sum +
            qty *
              Number(item.price || 0)
          );
        },
        0
      ),
    [
      receivableItems,
      receivedQty,
      isTransfer,
    ]
  );

  const totalVoidValue = useMemo(
    () =>
      voidedItems.reduce(
        (sum, item) =>
          sum +
          Number(item.qty || 0) *
            Number(item.price || 0),
        0
      ),
    [voidedItems]
  );

  const totalRemainingQty = isPurchase
    ? Math.max(
        0,
        totalQty - totalReceivedQty
      )
    : Math.max(
        0,
        totalQty - totalReceivedQty
      );

  // Untuk PURCHASE, progress boleh mencapai >100% karena Qty
  // Diterima memang diperbolehkan melebihi Qty PO.
  // Untuk TRANSFER, progress tetap dibatasi 100%.
  const receiveProgress =
    totalQty > 0
      ? isPurchase
        ? Math.round(
            (totalReceivedQty /
              totalQty) *
              100
          )
        : Math.min(
            100,
            Math.round(
              (totalReceivedQty /
                totalQty) *
                100
            )
          )
      : 0;

  // =====================================================
  // TRANSFER VALIDATION
  // =====================================================

  // PURCHASE:
  // Qty Diterima boleh melebihi Qty Purchase Order.
  //
  // TRANSFER:
  // Qty Diterima tetap tidak boleh melebihi Qty Kirim.
  const receiveQtyValid = useMemo(() => {
    return receivableItems.every((item) => {
      const qtyKirim = getItemActiveQty(item);
      const qtyDiterima = Number(receivedQty[item.id] ?? 0);

      if (!Number.isFinite(qtyDiterima) || qtyDiterima < 0) {
        return false;
      }

      if (isPurchase) {
        return true;
      }

      return qtyDiterima <= qtyKirim;
    });
  }, [receivableItems, receivedQty, isPurchase]);

  const totalInputReceived = useMemo(
    () =>
      receivableItems.reduce(
        (sum, item) =>
          sum + Number(receivedQty[item.id] ?? 0),
        0
      ),
    [receivableItems, receivedQty]
  );

  const canReceive =
    Boolean(data) &&
    !alreadyReceived &&
    hasReceivableItems &&
    outletOwnershipValid &&
    receiveQtyValid &&
    totalInputReceived > 0 &&
    (isPurchase
      ? (purchaseStatus === "APPROVED" ||
          purchaseStatus === "PARTIAL") &&
        invoiceNumberValid
      : isTransfer
      ? true
      : false);

  // =====================================================
  // EDIT HARGA PENERIMAAN (ADMIN PUSAT)
  // =====================================================

  const handlePriceDraftChange = (
    itemId: number,
    value: string
  ) => {
    setPriceDrafts((prev) => ({
      ...prev,
      [itemId]: value,
    }));
  };

  const saveItemPrice = async (item: Item) => {
    if (role !== "ADMIN") {
      showFeedback(
        "error",
        "Akses Ditolak",
        "Hanya Admin Pusat yang dapat mengubah harga penerimaan."
      );
      return;
    }

    if (isItemVoided(item) || Number(item.receivedQty || 0) <= 0) {
      showFeedback(
        "error",
        "Item Belum Diterima",
        "Harga hanya dapat diubah untuk item yang sudah diterima dan tidak VOID."
      );
      return;
    }

    const rawPrice = String(priceDrafts[item.id] ?? "").trim();
    const price = Number(rawPrice);

    if (rawPrice === "" || !Number.isFinite(price) || price < 0) {
      showFeedback(
        "error",
        "Harga Tidak Valid",
        "Masukkan harga berupa angka nol atau lebih."
      );
      return;
    }

    try {
      setSavingPriceId(item.id);

      const response = await fetch(
        `/api/outlet/barang-masuk/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            itemId: item.id,
            price,
          }),
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok || result?.success === false) {
        throw new Error(
          result?.message || "Gagal menyimpan harga penerimaan."
        );
      }

      const savedPrice = Number(result?.price ?? price);
      const savedSubtotal = Number(
        result?.subtotal ?? Number(item.receivedQty || 0) * savedPrice
      );

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((current) =>
            current.id === item.id
              ? {
                  ...current,
                  price: savedPrice,
                  subtotal: savedSubtotal,
                }
              : current
          ),
        };
      });
      setPriceDrafts((prev) => ({
        ...prev,
        [item.id]: String(savedPrice),
      }));

      showFeedback(
        "success",
        "Harga Berhasil Disimpan",
        "Harga penerimaan telah diperbarui pada sumber transaksi dan nilai laporan terkait."
      );
    } catch (error) {
      showFeedback(
        "error",
        "Gagal Menyimpan Harga",
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat menyimpan harga."
      );
    } finally {
      setSavingPriceId(null);
    }
  };

  // =====================================================
  // QTY CHANGE
  // =====================================================

  const handleQtyChange = (
    item: Item,
    value: string
  ) => {
    let qty = Number(value);

    if (!Number.isFinite(qty)) {
      qty = 0;
    }

    // PURCHASE boleh menerima lebih dari Qty PO.
    // TRANSFER tetap dibatasi maksimal Qty Kirim.
    if (isTransfer) {
      const maxQty = getItemActiveQty(item);

      qty = Math.min(
        qty,
        maxQty
      );
    }

    qty = Math.max(0, qty);

    setReceivedQty(
      (prev) => ({
        ...prev,
        [item.id]: qty,
      })
    );
  };

  // =====================================================
  // PRE-RECEIVE VALIDATION
  // =====================================================

  const validateBeforeReceive = () => {
    if (!data || receiving) return false;

    if (alreadyReceived) {
      showFeedback(
        "error",
        "Transaksi Sudah Diterima",
        "Transaksi ini sudah selesai diproses dan tidak dapat diterima kembali."
      );
      return false;
    }

    if (!outletOwnershipValid) {
      showFeedback(
        "error",
        "Akses Outlet Tidak Valid",
        "Transaksi ini bukan untuk outlet Anda."
      );
      return false;
    }

    if (!hasReceivableItems) {
      showFeedback(
        "error",
        "Tidak Ada Item",
        "Tidak ada item yang dapat diterima pada transaksi ini."
      );
      return false;
    }

    if (
      isPurchase &&
      purchaseStatus !== "APPROVED"
    ) {
      showFeedback(
        "error",
        "Purchase Belum Di-approve",
        "Purchase Order belum di-approve sehingga barang belum dapat diterima."
      );
      return false;
    }

    if (
      isPurchase &&
      invoiceRequired &&
      !invoiceNumberTrimmed
    ) {
      showFeedback(
        "error",
        "Invoice Supplier Wajib",
        "Nomor invoice supplier wajib diisi untuk Purchase dengan pembayaran TEMPO."
      );
      return false;
    }

    if (!receiveQtyValid) {
      showFeedback(
        "error",
        "Qty Tidak Valid",
        isPurchase
          ? "Qty Diterima tidak valid. Pastikan nilainya tidak negatif."
          : "Qty Diterima tidak valid. Untuk transfer, Qty Diterima tidak boleh melebihi Qty Kirim."
      );
      return false;
    }

    if (totalInputReceived <= 0) {
      showFeedback(
        "error",
        "Qty Belum Diisi",
        "Isi minimal satu Qty Diterima sebelum melakukan penerimaan."
      );
      return false;
    }

    return true;
  };

  // =====================================================
  // OPEN CONFIRMATION MODAL
  // =====================================================

  const handleReceive = () => {
    if (!validateBeforeReceive()) {
      return;
    }

    setConfirmOpen(true);
  };

  // =====================================================
  // RECEIVE QTY PAYLOAD
  // =====================================================
  // Nilai Qty Diterima dari form selalu dikirim dalam satuan transaksi
  // (barang.unit), tanpa konversi di halaman ini.
  // Contoh: unit = "kg" dan baseUnit = "kg", input 5 dikirim sebagai 5.
  // API penerimaan menjadi satu-satunya tempat untuk mengonversi ke base
  // unit bila memang berbeda. Dengan demikian konversi tidak dilakukan
  // dua kali di frontend dan backend.
  const getReceiveQtyForApi = (item: Item): number => {
    const qty = Number(receivedQty[item.id] ?? 0);
    return Number.isFinite(qty) && qty >= 0 ? qty : 0;
  };

  // =====================================================
  // EXECUTE RECEIVE
  // =====================================================

  const executeReceive = async () => {
    if (!data || receiving) return;

    try {
      setReceiving(true);

      let response: Response;

      if (isTransfer) {
        response = await fetch(
          `/api/outlet/barang-masuk/${encodeURIComponent(
            id
          )}/receive`,
          {
            method: "POST",
            headers: {
              "Content-Type":
                "application/json",
            },
            body: JSON.stringify({
              items:
                receivableItems.map(
                  (item) => ({
                    id: item.id,
                    receivedQty: getReceiveQtyForApi(item),
                  })
                ),
            }),
          }
        );
      } else {
        response = await fetch(
          "/api/outlet/barang-masuk/receive",
          {
            method: "POST",
            headers: {
              "Content-Type":
                "application/json",
            },
            body: JSON.stringify({
              purchaseId: data.sourceId,
              tempoBasis,
              invoiceExchangeDate: tempoBasis === "INVOICE_EXCHANGE_DATE" ? invoiceExchangeDate || null : null,
              invoiceNumber:
                invoiceNumberTrimmed || null,
              items: receivableItems.map((item) => ({
                id: item.id,
                receivedQty: getReceiveQtyForApi(item),
              })),
            }),
          }
        );
      }

      const result =
        await response.json().catch(
          () => ({})
        );

      if (!response.ok) {
        throw new Error(
          result?.message ||
            result?.error ||
            "Gagal memproses penerimaan barang."
        );
      }

      setConfirmOpen(false);

      showFeedback(
        "success",
        "Penerimaan Berhasil",
        result?.message ||
          "Barang berhasil diterima dan stok outlet telah diperbarui."
      );

      await loadData();
    } catch (error) {
      console.error(
        "RECEIVE BARANG MASUK ERROR:",
        error
      );

      setConfirmOpen(false);

      showFeedback(
        "error",
        "Penerimaan Gagal",
        error instanceof Error
          ? error.message
          : "Gagal memproses penerimaan barang."
      );
    } finally {
      setReceiving(false);
    }
  };

  // =====================================================
  // CANCEL PURCHASE SUPPLIER
  // =====================================================

  const executeCancelPurchase = async () => {
    if (!data || cancelling || !canCancelPurchase) return;

    const confirmed = window.confirm(
      `Batalkan Purchase Supplier ${data.nomor}?\n\n` +
        "Transaksi sudah RECEIVED. API cancellation akan melakukan reversal stock outlet, mengembalikan receivedQty menjadi 0, dan mencatat StockMutation serta History.\n\n" +
        "Data Purchase, Receipt, ReceiptItem, dan Payment tidak akan dihapus."
    );

    if (!confirmed) return;

    try {
      setCancelling(true);

      const response = await fetch(
        `/api/outlet/purchase/${encodeURIComponent(
          String(data.sourceId)
        )}/cancel`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            source: "PURCHASE",
          }),
        }
      );

      const result = await response
        .json()
        .catch(() => ({}));

      if (!response.ok || result?.success !== true) {
        throw new Error(
          result?.message ||
            "Gagal membatalkan Purchase Supplier."
        );
      }

      showFeedback(
        "success",
        "Purchase Berhasil Di-cancel",
        result?.message ||
          "Purchase Supplier berhasil dibatalkan dan stock outlet berhasil direversal."
      );

      await loadData();
    } catch (error) {
      console.error(
        "CANCEL PURCHASE SUPPLIER ERROR:",
        error
      );

      showFeedback(
        "error",
        "Cancel Purchase Gagal",
        error instanceof Error
          ? error.message
          : "Gagal membatalkan Purchase Supplier."
      );
    } finally {
      setCancelling(false);
    }
  };

  // =====================================================
  // PREMIUM RECEIVE BUTTON
  // =====================================================

  const receiveButtonLabel = receiving
    ? "Memproses Penerimaan..."
    : isTransfer
    ? isPartial
      ? "Terima Sisa Barang"
      : "Terima Barang"
    : "Terima Barang";

  const renderPremiumReceiveButton = (
    variant: "hero" | "bottom"
  ) => {
    if (!canReceive) return null;

    if (variant === "hero") {
      return (
        <button
          type="button"
          onClick={handleReceive}
          disabled={receiving}
          className="group relative inline-flex min-w-[210px] items-center justify-center gap-3 overflow-hidden rounded-2xl border border-white/20 bg-card px-5 py-3.5 text-left text-[var(--erp-arb-281d30)] shadow-[0_12px_30px_rgba(0,0,0,0.16)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[var(--erp-panel-tone-faf9fb)] hover:shadow-[0_16px_38px_rgba(0,0,0,0.22)] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0"
        >
          <span className="absolute inset-0 bg-gradient-to-r from-transparent via-[var(--erp-tone-7a4e73)]/5 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-tone-7a4e73)] text-white shadow-sm transition-transform duration-300 group-hover:scale-105">
            {receiving ? (
              <RefreshCw
                size={18}
                className="animate-spin"
              />
            ) : (
              <PackageCheck size={19} />
            )}
          </span>

          <span className="relative min-w-0">
            <span className="block text-[9px] font-extrabold uppercase tracking-[0.16em] text-[var(--erp-legacy-7a4e73)]">
              {receiving
                ? "Sedang diproses"
                : "Penerimaan barang"}
            </span>

            <span className="mt-0.5 block whitespace-nowrap text-sm font-extrabold">
              {receiveButtonLabel}
            </span>
          </span>

          {!receiving && (
            <span className="relative ml-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f1eff3)] text-[var(--erp-legacy-7a4e73)] transition-transform duration-300 group-hover:translate-x-0.5">
              <ArrowRight size={15} />
            </span>
          )}
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={handleReceive}
        disabled={receiving}
        className="group relative inline-flex min-w-[205px] items-center justify-center gap-2.5 overflow-hidden rounded-xl bg-gradient-to-r from-[var(--erp-tone-7a4e73)] to-[var(--erp-tone-584666)] px-5 py-3 text-sm font-extrabold text-white shadow-[0_8px_22px_rgba(73,127,112,0.22)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(73,127,112,0.3)] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
      >
        <span className="absolute inset-0 bg-white/10 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

        {receiving ? (
          <RefreshCw
            size={17}
            className="relative animate-spin"
          />
        ) : (
          <CheckCircle2
            size={17}
            className="relative"
          />
        )}

        <span className="relative">
          {receiveButtonLabel}
        </span>

        {!receiving && (
          <ArrowRight
            size={15}
            className="relative transition-transform duration-300 group-hover:translate-x-0.5"
          />
        )}
      </button>
    );
  };

  // =====================================================
  // BADGES
  // =====================================================

  const sourceBadge = () => {
    if (data?.sumber === "PURCHASE") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-700">
          <ShoppingCart size={12} />
          Purchase Supplier
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-blue-700">
        <Truck size={12} />
        Transfer Outlet
      </span>
    );
  };

  const statusBadge = () => {
    if (
      isCancelledPurchase ||
      normalizedStatus === "CANCELLED" ||
      normalizedStatus === "CANCELED"
    ) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-red-700">
          <Ban size={12} />
          CANCELLED
        </span>
      );
    }

    if (
      normalizedStatus ===
        "RECEIVED" ||
      normalizedStatus ===
        "SELESAI"
    ) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
          <CheckCircle2 size={12} />
          DITERIMA
        </span>
      );
    }

    if (normalizedStatus === "PARTIAL") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-orange-700">
          <Clock3 size={12} />
          PARTIAL
        </span>
      );
    }

    if (
      normalizedStatus === "SENT" ||
      normalizedStatus === "PENDING"
    ) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-blue-700">
          <Truck size={12} />
          MENUNGGU PENERIMAAN
        </span>
      );
    }

    if (normalizedStatus === "APPROVED") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
          <ShieldCheck size={12} />
          APPROVED
        </span>
      );
    }

    if (normalizedStatus === "DRAFT") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-gray-600">
          DRAFT
        </span>
      );
    }

    return (
      <span className="inline-flex items-center rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-gray-600">
        {normalizedStatus ||
          "UNKNOWN"}
      </span>
    );
  };

  const purchaseStatusBadge = () => {
    if (
      purchaseStatus === "CANCELLED" ||
      purchaseStatus === "CANCELED"
    ) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider text-red-700">
          <Ban size={11} />
          CANCELLED
        </span>
      );
    }

    if (
      purchaseStatus === "APPROVED"
    ) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider text-emerald-700">
          <CheckCircle2 size={11} />
          APPROVED
        </span>
      );
    }

    if (
      purchaseStatus === "RECEIVED"
    ) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider text-blue-700">
          <CheckCircle2 size={11} />
          RECEIVED
        </span>
      );
    }

    if (purchaseStatus === "DRAFT") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider text-gray-600">
          DRAFT
        </span>
      );
    }

    return (
      <span className="inline-flex rounded-full bg-gray-100 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider text-gray-600">
        {purchaseStatus || "-"}
      </span>
    );
  };

  const voidBadge = (
    item: Item
  ) => {
    if (!isItemVoided(item)) {
      return null;
    }

    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-1 text-[9px] font-extrabold uppercase tracking-wider text-white">
        <Ban size={10} />
        VOID
      </span>
    );
  };

  // =====================================================
  // LOADING
  // =====================================================

  if (loading) {
    return (
      <div className="min-h-[80vh] bg-[var(--erp-panel-tone-f7f6f7)] p-6 md:p-8">
        <div className="mx-auto max-w-[1600px]">
          <div className="mb-6 h-8 w-64 animate-pulse rounded-lg bg-gray-200" />

          <div className="grid gap-4 md:grid-cols-4">
            {Array.from({
              length: 4,
            }).map((_, index) => (
              <div
                key={index}
                className="h-28 animate-pulse rounded-2xl border border-gray-200 bg-card"
              />
            ))}
          </div>

          <div className="mt-6 h-96 animate-pulse rounded-2xl border border-gray-200 bg-card" />

          <div className="mt-6 flex items-center justify-center gap-3 text-sm text-gray-500">
            <RefreshCw
              size={17}
              className="animate-spin text-[var(--erp-legacy-7a4e73)]"
            />
            Memuat detail barang masuk...
          </div>
        </div>
      </div>
    );
  }

  // =====================================================
  // NOT FOUND
  // =====================================================

  if (!data) {
    return (
      <div className="min-h-screen bg-[var(--erp-panel-tone-f7f6f7)] p-6 md:p-8">
        <div className="mx-auto max-w-[900px]">
          <button
            type="button"
            onClick={() =>
              router.push(
                "/outlet/barang-masuk"
              )
            }
            className="mb-5 inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold text-[var(--erp-legacy-7a4e73)] transition hover:bg-white"
          >
            <ArrowLeft size={17} />
            Kembali
          </button>

          <div className="overflow-hidden rounded-3xl border border-[var(--erp-tone-e3e0e6)] bg-card shadow-sm">
            <div className="bg-gradient-to-br from-[var(--erp-tone-f2f0f3)] to-white px-6 py-14 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--erp-tone-7a4e73)]/10">
                <PackageCheck
                  size={30}
                  className="text-[var(--erp-legacy-7a4e73)]"
                />
              </div>

              <h2 className="mt-5 text-xl font-extrabold text-[var(--erp-arb-281d30)]">
                Data barang masuk tidak
                ditemukan
              </h2>

              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500">
                Transaksi mungkin sudah
                dihapus atau Anda tidak
                memiliki akses untuk melihat
                data ini.
              </p>

              <button
                type="button"
                onClick={() =>
                  router.push(
                    "/outlet/barang-masuk"
                  )
                }
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[var(--erp-tone-7a4e73)] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--erp-tone-584666)]"
              >
                Kembali ke Barang Masuk
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <div className="min-h-screen bg-[var(--erp-panel-tone-f7f6f7)]">
      <div className="mx-auto max-w-[1600px] p-5 md:p-7 lg:p-8">

        {/* BREADCRUMB */}
        <div className="mb-5 flex items-center gap-2 text-xs font-semibold text-gray-400">
          <button
            type="button"
            onClick={() =>
              router.push(
                "/outlet/barang-masuk"
              )
            }
            className="transition hover:text-[var(--erp-legacy-7a4e73)]"
          >
            Barang Masuk
          </button>

          <ChevronRight size={13} />

          <span className="text-[var(--erp-legacy-7a4e73)]">
            Detail
          </span>
        </div>

        {/* HERO HEADER */}
        <div className="mb-6 overflow-hidden rounded-3xl border border-[var(--erp-tone-e3dfe6)] bg-card shadow-[0_8px_30px_rgba(38,73,58,0.06)]">

          <div className="relative overflow-hidden bg-gradient-to-br from-[var(--erp-tone-3a2e43)] via-[var(--erp-tone-4c3c58)] to-[var(--erp-tone-7a4e73)] px-6 py-7 text-white md:px-8 md:py-8">

            <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-white/5" />
            <div className="absolute -bottom-32 right-24 h-72 w-72 rounded-full bg-white/5" />

            <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">

              <div className="flex items-start gap-4">

                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      "/outlet/barang-masuk"
                    )
                  }
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white backdrop-blur transition hover:bg-white/20"
                  title="Kembali"
                >
                  <ArrowLeft size={19} />
                </button>

                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 shadow-inner backdrop-blur">
                  <PackageCheck size={24} />
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">
                      Detail Barang Masuk
                    </h1>

                    <span className="hidden rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/80 sm:inline-flex">
                      ERP
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm text-white/75">
                      {data.nomor}
                    </span>

                    <span className="text-white/30">
                      •
                    </span>

                    <span className="text-sm text-white/70">
                      {formatDate(
                        data.tanggal
                      )}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {sourceBadge()}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {renderPremiumReceiveButton(
                  "hero"
                )}

                {canCancelPurchase && (
                  <button
                    type="button"
                    onClick={executeCancelPurchase}
                    disabled={cancelling || receiving}
                    className="group relative inline-flex min-w-[190px] items-center justify-center gap-3 overflow-hidden rounded-2xl border border-red-200 bg-card px-5 py-3.5 text-left text-red-700 shadow-[0_12px_30px_rgba(0,0,0,0.12)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-red-50 hover:shadow-[0_16px_38px_rgba(0,0,0,0.16)] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
                  >
                    <span className="absolute inset-0 bg-gradient-to-r from-transparent via-red-500/5 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
                      {cancelling ? (
                        <RefreshCw
                          size={18}
                          className="animate-spin"
                        />
                      ) : (
                        <Ban size={18} />
                      )}
                    </span>
                    <span className="relative min-w-0">
                      <span className="block text-sm font-extrabold">
                        {cancelling
                          ? "Membatalkan..."
                          : "Cancel Purchase"}
                      </span>
                      <span className="mt-0.5 block text-[10px] font-semibold text-red-400">
                        Admin Pusat · RECEIVED
                      </span>
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={loadData}
                  disabled={
                    loading ||
                    receiving ||
                    cancelling
                  }
                  className="inline-flex h-[66px] items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 text-sm font-bold text-white backdrop-blur transition-all duration-300 hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw
                    size={17}
                    className={
                      loading
                        ? "animate-spin"
                        : ""
                    }
                  />
                  <span className="hidden sm:inline">
                    Refresh
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* HERO META */}
          <div className="grid divide-y border-t border-[var(--erp-tone-eceaed)] md:grid-cols-4 md:divide-x md:divide-y-0">

            <div className="flex items-center gap-3 px-6 py-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)]">
                <CalendarDays
                  size={17}
                  className="text-[var(--erp-legacy-7a4e73)]"
                />
              </div>

              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  Tanggal Transaksi
                </p>

                <p className="mt-0.5 text-sm font-bold text-[var(--erp-arb-281d30)]">
                  {formatDate(
                    data.tanggal
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 px-6 py-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)]">
                <Store
                  size={17}
                  className="text-[var(--erp-legacy-7a4e73)]"
                />
              </div>

              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  Outlet Tujuan
                </p>

                <p className="mt-0.5 truncate text-sm font-bold text-[var(--erp-arb-281d30)]">
                  {destinationOutlet?.name ||
                    "-"}
                </p>

                <p className="text-[11px] text-gray-400">
                  {destinationOutlet?.code ||
                    "-"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 px-6 py-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)]">
                {data.sumber ===
                "PURCHASE" ? (
                  <ShoppingCart
                    size={17}
                    className="text-[var(--erp-legacy-7a4e73)]"
                  />
                ) : (
                  <Truck
                    size={17}
                    className="text-[var(--erp-legacy-7a4e73)]"
                  />
                )}
              </div>

              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  {data.sumber ===
                  "PURCHASE"
                    ? "Supplier"
                    : "Outlet Asal"}
                </p>

                <p className="mt-0.5 truncate text-sm font-bold text-[var(--erp-arb-281d30)]">
                  {data.sumber ===
                  "PURCHASE"
                    ? data.supplier?.name ||
                      "-"
                    : sourceOutlet?.name ||
                      "-"}
                </p>

                <p className="text-[11px] text-gray-400">
                  {data.sumber ===
                  "PURCHASE"
                    ? data.supplier?.code ||
                      "-"
                    : sourceOutlet?.code ||
                      "-"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 px-6 py-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)]">
                <ShieldCheck
                  size={17}
                  className="text-[var(--erp-legacy-7a4e73)]"
                />
              </div>

              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  Status
                </p>

                <div className="mt-1">
                  {statusBadge()}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* SECURITY WARNING */}
        {!outletOwnershipValid && (
          <div className="mb-6 overflow-hidden rounded-2xl border border-red-200 bg-card shadow-sm">
            <div className="flex items-start gap-4 border-l-4 border-red-500 bg-red-50 p-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100">
                <AlertTriangle
                  size={19}
                  className="text-red-600"
                />
              </div>

              <div>
                <p className="font-extrabold text-red-800">
                  Transaksi bukan untuk outlet Anda
                </p>

                <p className="mt-1 text-sm leading-6 text-red-700">
                  Transaksi ini ditujukan ke{" "}
                  <strong>
                    {destinationOutlet?.name ||
                      "-"}
                  </strong>
                  . Anda tidak dapat
                  melakukan penerimaan
                  barang untuk transaksi ini.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* SUMMARY CARDS */}
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">

          <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
                Qty Aktif
              </span>

              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)]">
                <Package
                  size={17}
                  className="text-[var(--erp-legacy-7a4e73)]"
                />
              </div>
            </div>

            <p className="mt-4 text-2xl font-extrabold tracking-tight text-[var(--erp-arb-281d30)]">
              {formatNumber(totalQty)}
            </p>

            <p className="mt-1 text-xs text-gray-400">
              Total qty yang dikirim
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-100 bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
                Diterima
              </span>

              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50">
                <CheckCircle2
                  size={17}
                  className="text-emerald-600"
                />
              </div>
            </div>

            <p className="mt-4 text-2xl font-extrabold tracking-tight text-emerald-700">
              {formatNumber(
                totalReceivedQty
              )}
            </p>

            <p className="mt-1 text-xs text-gray-400">
              {receiveProgress}% dari total
            </p>
          </div>

          <div className="rounded-2xl border border-orange-100 bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
                Sisa
              </span>

              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50">
                <Clock3
                  size={17}
                  className="text-orange-500"
                />
              </div>
            </div>

            <p className="mt-4 text-2xl font-extrabold tracking-tight text-orange-600">
              {formatNumber(
                totalRemainingQty
              )}
            </p>

            <p className="mt-1 text-xs text-gray-400">
              Belum diterima
            </p>
          </div>

          <div className="rounded-2xl border border-red-100 bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
                Qty VOID
              </span>

              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50">
                <Ban
                  size={17}
                  className="text-red-600"
                />
              </div>
            </div>

            <p className="mt-4 text-2xl font-extrabold tracking-tight text-red-700">
              {formatNumber(
                totalVoidQty
              )}
            </p>

            <p className="mt-1 text-xs text-gray-400">
              {voidedItems.length} item VOID
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm sm:col-span-2 xl:col-span-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
                Nilai Diterima
              </span>

              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)]">
                <CircleDot
                  size={17}
                  className="text-[var(--erp-legacy-7a4e73)]"
                />
              </div>
            </div>

            <p className="mt-4 truncate text-xl font-extrabold tracking-tight text-[var(--erp-arb-281d30)]">
              {formatCurrency(
                totalReceivedValue
              )}
            </p>

            <p className="mt-1 text-xs text-gray-400">
              Nilai barang aktif
            </p>
          </div>
        </div>

        {/* PROGRESS */}
        <div className="mb-6 rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm md:p-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f1eff3)]">
                  <PackageCheck
                    size={16}
                    className="text-[var(--erp-legacy-7a4e73)]"
                  />
                </div>

                <h2 className="font-extrabold text-[var(--erp-arb-281d30)]">
                  Progress Penerimaan
                </h2>
              </div>

              <p className="mt-2 text-sm text-gray-400">
                Perbandingan jumlah barang yang
                sudah diterima terhadap qty aktif
                yang dikirim.
              </p>
            </div>

            <div className="text-left md:text-right">
              <p className="text-2xl font-extrabold text-[var(--erp-legacy-7a4e73)]">
                {receiveProgress}%
              </p>

              <p className="text-xs text-gray-400">
                {formatNumber(
                  totalReceivedQty
                )}{" "}
                /{" "}
                {formatNumber(totalQty)}
              </p>
            </div>
          </div>

          <div className="mt-5 h-3 overflow-hidden rounded-full bg-[var(--erp-panel-tone-edebef)]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[var(--erp-tone-7a4e73)] to-[#6A9C8B] transition-all duration-500"
              style={{
                width: `${receiveProgress}%`,
              }}
            />
          </div>

          <div className="mt-3 flex justify-between text-[11px] font-semibold text-gray-400">
            <span>0%</span>

            <span>
              {formatNumber(
                totalRemainingQty
              )}{" "}
              qty tersisa
            </span>

            <span>100%</span>
          </div>
        </div>

        {/* SOURCE / DESTINATION */}
        {data.sumber === "TRANSFER" && (
          <div className="mb-6 rounded-2xl border border-blue-100 bg-card p-5 shadow-sm md:p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-blue-500">
                  Transfer Barang
                </p>

                <h2 className="mt-1 text-lg font-extrabold text-[var(--erp-arb-281d30)]">
                  Alur Distribusi
                </h2>
              </div>

              {data.transfer?.number && (
                <div className="hidden rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-right sm:block">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-blue-400">
                    Nomor Transfer
                  </p>

                  <p className="mt-0.5 font-mono text-xs font-bold text-blue-700">
                    {data.transfer.number}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3 md:flex-row md:items-stretch">
              <div className="flex-1 rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-[#FBFBFB] p-5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400">
                  <Truck size={14} />
                  Outlet Asal
                </div>

                <p className="mt-3 text-lg font-extrabold text-[var(--erp-arb-281d30)]">
                  {sourceOutlet?.name ||
                    "-"}
                </p>

                <p className="mt-1 text-xs font-medium text-gray-400">
                  {sourceOutlet?.code ||
                    "-"}
                </p>
              </div>

              <div className="flex items-center justify-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-blue-200 bg-blue-50">
                  <ArrowRight
                    size={18}
                    className="text-blue-600"
                  />
                </div>
              </div>

              <div className="flex-1 rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-[#FBFBFB] p-5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400">
                  <Store size={14} />
                  Outlet Tujuan
                </div>

                <p className="mt-3 text-lg font-extrabold text-[var(--erp-arb-281d30)]">
                  {destinationOutlet?.name ||
                    "-"}
                </p>

                <p className="mt-1 text-xs font-medium text-gray-400">
                  {destinationOutlet?.code ||
                    "-"}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* STATUS INFORMATION */}
        <div className="mb-6 grid gap-4 lg:grid-cols-2">
          {data.sumber === "PURCHASE" && (
            <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-50">
                  <ShoppingCart
                    size={19}
                    className="text-purple-600"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
                    Purchase Order
                  </p>

                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <p className="font-extrabold text-[var(--erp-arb-281d30)]">
                      {data.purchase
                        ?.number || "-"}
                    </p>

                    {purchaseStatusBadge()}
                  </div>

                  {data.purchase
                    ?.purchaseDate && (
                    <p className="mt-2 text-xs text-gray-400">
                      Tanggal PO:{" "}
                      {formatDate(
                        data.purchase
                          .purchaseDate
                      )}
                    </p>
                  )}

                  {purchasePaymentMethod && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-700">
                        Pembayaran:{" "}
                        {purchasePaymentMethod}
                      </span>

                      {isTempoPurchase && (
                        <span className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-orange-700">
                          TEMPO
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)]">
                {alreadyReceived ? (
                  <CheckCircle2
                    size={19}
                    className="text-emerald-600"
                  />
                ) : (
                  <Clock3
                    size={19}
                    className="text-[var(--erp-legacy-7a4e73)]"
                  />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
                  Status Transaksi
                </p>

                <div className="mt-2">
                  {statusBadge()}
                </div>

                <p className="mt-2 text-xs leading-5 text-gray-400">
                  {alreadyReceived
                    ? "Transaksi sudah selesai dan tidak dapat diterima kembali."
                    : isPartial
                    ? "Sebagian barang sudah diterima. Anda masih dapat memproses sisa penerimaan."
                    : isWaiting
                    ? "Barang sedang menunggu proses penerimaan oleh outlet tujuan."
                    : "Periksa detail transaksi sebelum melakukan penerimaan."}
                </p>
              </div>
            </div>
          </div>
        </div>

        {data.sumber === "PURCHASE" && !alreadyReceived && isTempoPurchase && (
          <section className="mb-6 rounded-2xl border border-emerald-200 bg-card p-5 shadow-sm dark:border-emerald-900 dark:bg-[var(--erp-tone-1d1623)]">
            <h2 className="text-lg font-bold text-emerald-900 dark:text-emerald-100">Dasar Penghitungan Tempo</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-emerald-200">Tanggal input penerimaan tidak digunakan sebagai awal tempo.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {(["PO_DATE", "INVOICE_EXCHANGE_DATE"] as const).map((basis) => (
                <button key={basis} type="button" disabled={receiving} onClick={() => setTempoBasis(basis)}
                  className={`rounded-xl border p-4 text-left transition ${tempoBasis === basis ? "border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500 dark:bg-emerald-950" : "border-slate-200 dark:border-emerald-900"}`}>
                  <span className="block font-bold">{basis === "PO_DATE" ? "Sesuai Tanggal PO Outlet" : "Sesuai Tukar Faktur"}</span>
                  <span className="mt-1 block text-xs text-slate-600 dark:text-emerald-200">{basis === "PO_DATE" ? "Jatuh tempo dihitung dari tanggal dokumen PO." : "Jatuh tempo dihitung dari tanggal tukar faktur."}</span>
                </button>
              ))}
            </div>
            {tempoBasis === "INVOICE_EXCHANGE_DATE" && (
              <label className="mt-4 block text-sm font-semibold">
                Tanggal Tukar Faktur (opsional)
                <input type="date" value={invoiceExchangeDate} onChange={(e) => setInvoiceExchangeDate(e.target.value)}
                  className="mt-2 block rounded-xl border border-emerald-300 bg-card p-3 text-slate-900 dark:border-emerald-800 dark:bg-[var(--erp-tone-110d15)] dark:text-emerald-100" />
                <span className="mt-1 block text-xs font-normal">Jika belum ditukar, catat kemudian melalui Purchase Payable.</span>
              </label>
            )}
          </section>
        )}

        {/* INVOICE SUPPLIER */}
        {data.sumber === "PURCHASE" &&
          !alreadyReceived && (
            <div className="mb-6 overflow-hidden rounded-2xl border border-purple-200 bg-card shadow-sm">
              <div className="border-l-4 border-purple-500 bg-gradient-to-r from-purple-50 to-white p-5 md:p-6">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-100">
                      <FileText
                        size={19}
                        className="text-purple-600"
                      />
                    </div>

                    <div className="min-w-0">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-purple-500">
                        Invoice Supplier
                      </p>

                      <h3 className="mt-1 text-base font-extrabold text-[var(--erp-arb-281d30)]">
                        Nomor Invoice Supplier
                      </h3>

                      <p className="mt-1 max-w-2xl text-sm leading-6 text-gray-500">
                        Masukkan nomor invoice yang
                        tercantum pada dokumen invoice
                        dari supplier.
                        {isTempoPurchase ? (
                          <>
                            {" "}
                            Karena Purchase ini
                            menggunakan pembayaran{" "}
                            <strong>TEMPO</strong>,
                            nomor invoice wajib
                            dicatat dan akan menjadi
                            referensi hutang supplier.
                          </>
                        ) : (
                          <>
                            {" "}
                            Untuk pembayaran{" "}
                            <strong>
                              {purchasePaymentMethod ||
                                "non-TEMPO"}
                            </strong>
                            , nomor invoice bersifat
                            opsional tetapi tetap
                            dapat dicatat sebagai
                            referensi transaksi.
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="w-full lg:max-w-md">
                    <label
                      htmlFor="supplier-invoice-number"
                      className="mb-2 block text-xs font-extrabold uppercase tracking-wider text-gray-500"
                    >
                      No. Invoice Supplier

                      {isTempoPurchase && (
                        <span className="ml-1 text-red-500">
                          *
                        </span>
                      )}
                    </label>

                    <input
                      id="supplier-invoice-number"
                      type="text"
                      value={invoiceNumber}
                      onChange={(e) =>
                        setInvoiceNumber(
                          e.target.value
                        )
                      }
                      disabled={
                        receiving ||
                        purchaseStatus !==
                          "APPROVED"
                      }
                      placeholder="Contoh: INV/ABC/2026/00123"
                      maxLength={100}
                      className="w-full rounded-xl border border-purple-200 bg-card px-4 py-3 text-sm font-bold text-[var(--erp-arb-281d30)] shadow-sm outline-none transition placeholder:text-gray-300 focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10 disabled:cursor-not-allowed disabled:bg-gray-100"
                    />

                    <div className="mt-2 flex items-start gap-1.5">
                      <Info
                        size={12}
                        className="mt-0.5 shrink-0 text-gray-400"
                      />

                      <p className="text-[11px] text-gray-400">
                        {isTempoPurchase
                          ? "Wajib diisi untuk Purchase dengan pembayaran TEMPO."
                          : "Opsional. Jika tersedia, nomor invoice akan disimpan sebagai referensi penerimaan supplier."}
                      </p>
                    </div>

                    {isTempoPurchase &&
                      !invoiceNumberTrimmed &&
                      purchaseStatus ===
                        "APPROVED" && (
                        <p className="mt-2 text-[11px] font-semibold text-red-500">
                          No. Invoice Supplier belum
                          diisi.
                        </p>
                      )}
                  </div>
                </div>
              </div>
            </div>
          )}

        {/* STORED INVOICE */}
        {data.sumber === "PURCHASE" &&
          alreadyReceived &&
          invoiceNumberTrimmed && (
            <div className="mb-6 overflow-hidden rounded-2xl border border-purple-200 bg-card shadow-sm">
              <div className="border-l-4 border-purple-500 bg-gradient-to-r from-purple-50 to-white p-5 md:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-100">
                      <FileText
                        size={19}
                        className="text-purple-600"
                      />
                    </div>

                    <div>
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-purple-500">
                        Invoice Supplier
                      </p>

                      <h3 className="mt-1 text-base font-extrabold text-[var(--erp-arb-281d30)]">
                        Invoice sudah tercatat
                      </h3>

                      <p className="mt-1 text-sm text-gray-500">
                        Nomor invoice tersimpan pada
                        transaksi penerimaan supplier.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-purple-100 bg-card px-4 py-3">
                    <p className="text-[9px] font-extrabold uppercase tracking-wider text-gray-400">
                      No. Invoice
                    </p>

                    <p className="mt-1 break-all font-mono text-sm font-extrabold text-[var(--erp-arb-281d30)]">
                      {invoiceNumberTrimmed}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

        {/* TEMPO PAYABLE */}
        {data.sumber === "PURCHASE" &&
          isTempoPurchase &&
          purchasePayable && (
            <div className="mb-6 overflow-hidden rounded-2xl border border-orange-200 bg-card shadow-sm">
              <div className="border-l-4 border-orange-500 bg-gradient-to-r from-orange-50 to-white p-5 md:p-6">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-100">
                      <FileText
                        size={19}
                        className="text-orange-600"
                      />
                    </div>

                    <div className="min-w-0">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-orange-500">
                        Hutang Supplier
                      </p>

                      <h3 className="mt-1 text-base font-extrabold text-[var(--erp-arb-281d30)]">
                        Invoice Supplier
                      </h3>

                      <p className="mt-1 text-sm leading-6 text-gray-500">
                        Invoice supplier sudah
                        tercatat pada Purchase
                        Payable dan menjadi
                        referensi hutang transaksi
                        ini.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:min-w-[520px]">
                    <div className="rounded-xl border border-orange-100 bg-card p-4">
                      <p className="text-[9px] font-extrabold uppercase tracking-wider text-gray-400">
                        No. Invoice
                      </p>

                      <p className="mt-1 break-all font-mono text-sm font-extrabold text-[var(--erp-arb-281d30)]">
                        {
                          purchasePayable.invoiceNumber
                        }
                      </p>
                    </div>

                    <div className="rounded-xl border border-orange-100 bg-card p-4">
                      <p className="text-[9px] font-extrabold uppercase tracking-wider text-gray-400">
                        Status Hutang
                      </p>

                      <p className="mt-1 text-sm font-extrabold text-orange-700">
                        {purchasePayable.status ||
                          "-"}
                      </p>
                    </div>

                    <div className="rounded-xl border border-orange-100 bg-card p-4">
                      <p className="text-[9px] font-extrabold uppercase tracking-wider text-gray-400">
                        Nilai Hutang
                      </p>

                      <p className="mt-1 text-sm font-extrabold text-[var(--erp-arb-281d30)]">
                        {formatCurrency(
                          purchasePayable.amount
                        )}
                      </p>
                    </div>

                    <div className="rounded-xl border border-orange-100 bg-card p-4">
                      <p className="text-[9px] font-extrabold uppercase tracking-wider text-gray-400">
                        Outstanding
                      </p>

                      <p className="mt-1 text-sm font-extrabold text-red-700">
                        {formatCurrency(
                          purchasePayable.outstanding
                        )}
                      </p>
                    </div>

                    {purchasePayable.dueDate && (
                      <div className="rounded-xl border border-orange-100 bg-card p-4 sm:col-span-2">
                        <p className="text-[9px] font-extrabold uppercase tracking-wider text-gray-400">
                          Jatuh Tempo
                        </p>

                        <p className="mt-1 text-sm font-extrabold text-[var(--erp-arb-281d30)]">
                          {formatDate(
                            purchasePayable.dueDate
                          )}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

        {/* VOID WARNING */}
        {voidedItems.length > 0 && (
          <div className="mb-6 overflow-hidden rounded-2xl border border-red-200 bg-card shadow-sm">
            <div className="flex items-start gap-4 border-l-4 border-red-500 bg-gradient-to-r from-red-50 to-white p-5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-100">
                <Ban
                  size={19}
                  className="text-red-600"
                />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-extrabold uppercase tracking-wide text-red-800">
                    Item VOID Terdeteksi
                  </h3>

                  <span className="rounded-full bg-red-600 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider text-white">
                    {voidedItems.length} Item
                  </span>
                </div>

                <p className="mt-2 max-w-4xl text-sm leading-6 text-red-700">
                  Item yang sudah di-void tetap
                  ditampilkan sebagai riwayat
                  transaksi. Item tersebut tidak
                  dapat diterima dan tidak menambah
                  stok outlet.
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="rounded-lg border border-red-200 bg-card px-3 py-1.5 text-xs font-bold text-red-700">
                    Qty VOID:{" "}
                    {formatNumber(
                      totalVoidQty
                    )}
                  </span>

                  <span className="rounded-lg border border-red-200 bg-card px-3 py-1.5 text-xs font-bold text-red-700">
                    Nilai VOID:{" "}
                    {formatCurrency(
                      totalVoidValue
                    )}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ACTION INFO */}
        {data.sumber === "PURCHASE" &&
          purchaseStatus !== "APPROVED" &&
          !alreadyReceived && (
            <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <div className="flex items-start gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100">
                  <AlertTriangle
                    size={18}
                    className="text-amber-600"
                  />
                </div>

                <div>
                  <p className="font-extrabold text-amber-800">
                    Barang belum dapat diterima
                  </p>

                  <p className="mt-1 text-sm leading-6 text-amber-700">
                    Purchase Order masih
                    berstatus{" "}
                    <strong>
                      {data.purchase?.status ||
                        "DRAFT"}
                    </strong>
                    . Barang hanya dapat
                    diterima setelah Purchase
                    Order di-approve.
                  </p>
                </div>
              </div>
            </div>
          )}

        {data.sumber === "PURCHASE" &&
          purchaseStatus === "APPROVED" &&
          isTempoPurchase &&
          !purchasePayable &&
          !alreadyReceived &&
          !invoiceNumberTrimmed && (
            <div className="mb-6 rounded-2xl border border-purple-200 bg-purple-50 p-5">
              <div className="flex items-start gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-100">
                  <FileText
                    size={18}
                    className="text-purple-600"
                  />
                </div>

                <div>
                  <p className="font-extrabold text-purple-800">
                    Invoice Supplier diperlukan
                  </p>

                  <p className="mt-1 text-sm leading-6 text-purple-700">
                    Purchase menggunakan
                    pembayaran TEMPO. Isi nomor
                    invoice supplier terlebih dahulu
                    sebelum melakukan penerimaan
                    barang.
                  </p>
                </div>
              </div>
            </div>
          )}

        {data.sumber === "TRANSFER" &&
          !alreadyReceived &&
          hasReceivableItems &&
          outletOwnershipValid && (
            <div className="mb-6 rounded-2xl border border-blue-200 bg-blue-50 p-5">
              <div className="flex items-start gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100">
                  <PackageCheck
                    size={18}
                    className="text-blue-600"
                  />
                </div>

                <div>
                  <p className="font-extrabold text-blue-800">
                    {isPartial
                      ? "Penerimaan sebagian"
                      : "Transfer belum diterima"}
                  </p>

                  <p className="mt-1 text-sm leading-6 text-blue-700">
                    Periksa barang yang benar-benar
                    diterima outlet. Isi Qty Diterima
                    sesuai jumlah fisik, lalu klik{" "}
                    <strong>Terima Barang</strong>.
                  </p>
                </div>
              </div>
            </div>
          )}

        {alreadyReceived && (
          <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100">
                <CheckCircle2
                  size={18}
                  className="text-emerald-600"
                />
              </div>

              <div>
                <p className="font-extrabold text-emerald-800">
                  Barang sudah diterima
                </p>

                <p className="mt-1 text-sm leading-6 text-emerald-700">
                  Transaksi ini sudah selesai
                  diproses dan tidak dapat diterima
                  kembali.
                </p>
              </div>
            </div>
          </div>
        )}

        {isCancelledPurchase && (
          <div className="mb-6 rounded-[22px] border border-red-200 bg-red-50/80 p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
                <Ban size={19} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-red-800">
                  Purchase Supplier dibatalkan
                </p>
                <p className="mt-1 text-xs leading-5 text-red-700/80">
                  Purchase ini berstatus CANCELLED. Proses penerimaan tidak dapat dilanjutkan. Receipt dan riwayat transaksi tetap dipertahankan sesuai data sistem.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ITEMS */}
        <div className="overflow-hidden rounded-3xl border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_8px_30px_rgba(38,73,58,0.05)]">
          <div className="border-b border-[var(--erp-tone-ebe9ec)] px-5 py-5 md:px-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)]">
                    <Package
                      size={17}
                      className="text-[var(--erp-legacy-7a4e73)]"
                    />
                  </div>

                  <h2 className="font-extrabold text-[var(--erp-arb-281d30)]">
                    Detail Barang
                  </h2>
                </div>

                <p className="mt-2 text-sm text-gray-400">
                  {data.sumber ===
                  "TRANSFER"
                    ? "Qty Diterima dapat disesuaikan berdasarkan kondisi fisik barang."
                    : "Daftar barang pada transaksi penerimaan outlet."}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f9f8fa)] px-3 py-2 text-xs font-bold text-gray-600">
                  {data.items.length} total item
                </span>

                {voidedItems.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                    <Ban size={13} />
                    {voidedItems.length} VOID
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1150px] text-sm">
              <thead className="sticky top-0 z-10 bg-[var(--erp-panel-tone-f7f6f7)]">
                <tr className="border-b border-[var(--erp-tone-e6e3e9)]">
                  <th className="px-5 py-4 text-left text-[11px] font-extrabold uppercase tracking-wider text-[#6D5569]">
                    No
                  </th>

                  <th className="px-5 py-4 text-left text-[11px] font-extrabold uppercase tracking-wider text-[#6D5569]">
                    Barang
                  </th>

                  <th className="px-5 py-4 text-center text-[11px] font-extrabold uppercase tracking-wider text-[#6D5569]">
                    Qty Kirim
                  </th>

                  <th className="px-5 py-4 text-center text-[11px] font-extrabold uppercase tracking-wider text-[#6D5569]">
                    Qty Diterima
                  </th>

                  <th className="px-5 py-4 text-right text-[11px] font-extrabold uppercase tracking-wider text-[#6D5569]">
                    Harga
                  </th>

                  <th className="px-5 py-4 text-right text-[11px] font-extrabold uppercase tracking-wider text-[#6D5569]">
                    Subtotal
                  </th>
                </tr>
              </thead>

              <tbody>
                {data.items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-16 text-center"
                    >
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-100">
                        <Package
                          size={21}
                          className="text-gray-400"
                        />
                      </div>

                      <p className="mt-3 font-bold text-gray-600">
                        Tidak ada barang
                      </p>

                      <p className="mt-1 text-xs text-gray-400">
                        Belum ada item pada transaksi
                        ini.
                      </p>
                    </td>
                  </tr>
                ) : (
                  data.items.map(
                    (item, index) => {
                      const isVoided =
                        isItemVoided(item);

                      const qtyAwal = Math.max(0, Number(item.qty || 0));
                      const qtyVoid = Math.min(qtyAwal, getItemVoidedQty(item));
                      const qtyKirim = getItemActiveQty(item);
                      const isPartialVoid = isItemPartiallyVoided(item);

                      const qtyDiterima =
                        isVoided
                          ? 0
                          : Number(
                              receivedQty[item.id] ?? 0
                            );

                      const subtotal =
                        isVoided
                          ? 0
                          : qtyKirim *
                            Number(
                              item.price || 0
                            );

                      const remaining =
                        Math.max(
                          0,
                          qtyKirim -
                            qtyDiterima
                        );

                      const voidReason =
                        getVoidReason(item);

                      return (
                        <tr
                          key={item.id}
                          className={
                            isVoided
                              ? "border-b border-red-200 bg-red-50/80"
                              : "border-b border-[var(--erp-tone-f0eef1)] transition hover:bg-[#FBFBFB]"
                          }
                        >
                          <td className="px-5 py-5 align-top">
                            <span
                              className={
                                isVoided
                                  ? "font-extrabold text-red-500"
                                  : "font-semibold text-gray-400"
                              }
                            >
                              {String(
                                index + 1
                              ).padStart(
                                2,
                                "0"
                              )}
                            </span>
                          </td>

                          <td className="px-5 py-5 align-top">
                            <div className="flex items-start gap-3">
                              <div
                                className={
                                  isVoided
                                    ? "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600"
                                    : "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)] text-[var(--erp-legacy-7a4e73)]"
                                }
                              >
                                {isVoided ? (
                                  <Ban
                                    size={17}
                                  />
                                ) : (
                                  <Package
                                    size={17}
                                  />
                                )}
                              </div>

                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={
                                      isVoided
                                        ? "font-extrabold text-red-700 line-through"
                                        : "font-extrabold text-[var(--erp-arb-281d30)]"
                                    }
                                  >
                                    {
                                      item.barang
                                        .name
                                    }
                                  </span>

                                  {voidBadge(
                                    item
                                  )}
                                </div>

                                <div className="mt-1 flex flex-wrap items-center gap-2">
                                  <span
                                    className={
                                      isVoided
                                        ? "font-mono text-xs font-bold text-red-500 line-through"
                                        : "font-mono text-xs font-semibold text-[var(--erp-legacy-7a4e73)]"
                                    }
                                  >
                                    {
                                      item.barang
                                        .code
                                    }
                                  </span>

                                  <span className="text-gray-300">
                                    •
                                  </span>

                                  <span
                                    className={
                                      isVoided
                                        ? "text-xs font-medium text-red-400"
                                        : "text-xs text-gray-400"
                                    }
                                  >
                                    {
                                      item.barang
                                        .unit
                                    }
                                  </span>
                                </div>

                                {isVoided && (
                                  <div className="mt-3 max-w-md rounded-xl border border-red-200 bg-card p-3">
                                    <div className="flex items-center gap-2">
                                      <Ban
                                        size={14}
                                        className="text-red-600"
                                      />

                                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-red-700">
                                        Item sudah di-void
                                      </span>
                                    </div>

                                    <p className="mt-2 text-[11px] leading-5 text-red-600">
                                      Barang ini tidak
                                      dapat diterima
                                      oleh outlet dan
                                      tidak menambah
                                      stok outlet.
                                    </p>

                                    {voidReason && (
                                      <div className="mt-2 rounded-lg bg-red-50 px-3 py-2">
                                        <p className="text-[9px] font-extrabold uppercase tracking-wider text-red-500">
                                          Alasan VOID
                                        </p>

                                        <p className="mt-1 text-[11px] font-semibold text-red-700">
                                          {
                                            voidReason
                                          }
                                        </p>
                                      </div>
                                    )}

                                    {(item.voidedAt ||
                                      item.voided_at) && (
                                      <p className="mt-2 text-[10px] text-red-400">
                                        Di-void:{" "}
                                        {formatDateTime(
                                          item.voidedAt ??
                                            item.voided_at
                                        )}
                                      </p>
                                    )}
                                  </div>
                                )}

                                {isPartialVoid && !isVoided && (
                                  <div className="mt-3 max-w-md rounded-xl border border-amber-200 bg-amber-50 p-3">
                                    <div className="flex items-center gap-2">
                                      <AlertTriangle size={14} className="text-amber-600" />
                                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
                                        VOID Sebagian
                                      </span>
                                    </div>
                                    <p className="mt-1 text-[11px] leading-5 text-amber-700">
                                      Qty {formatNumber(qtyVoid)} di-void. Sisa {formatNumber(qtyKirim)} masih dapat diterima.
                                    </p>
                                    {voidReason && <p className="mt-2 text-[10px] font-semibold text-amber-800">Alasan: {voidReason}</p>}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="px-5 py-5 text-center align-top">
                            <span
                              className={
                                isVoided
                                  ? "font-extrabold text-red-600 line-through"
                                  : "font-extrabold text-[var(--erp-arb-281d30)]"
                              }
                            >
                              {formatNumber(
                                isVoided ? qtyAwal : qtyKirim
                              )}
                            </span>

                            {isPartialVoid && !isVoided && (
                              <div className="mt-1 text-[10px] font-bold text-amber-700">
                                Dari {formatNumber(qtyAwal)} · VOID {formatNumber(qtyVoid)}
                              </div>
                            )}

                            {isVoided && (
                              <div className="mt-1">
                                <span className="rounded-md bg-red-600 px-2 py-1 text-[9px] font-extrabold uppercase tracking-wider text-white">
                                  VOID
                                </span>
                              </div>
                            )}
                          </td>

                          <td className="px-5 py-5 text-center align-top">
                              {isVoided ? (
                                <div className="flex flex-col items-center gap-2">
                                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-100 px-3 py-2 text-[10px] font-extrabold text-red-700">
                                    <Ban
                                      size={13}
                                    />
                                    TIDAK DITERIMA
                                  </span>
                                </div>
                              ) : alreadyReceived ? (
                                <div className="flex flex-col items-center gap-1">
                                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-700">
                                    <CheckCircle2
                                      size={13}
                                    />
                                    {formatNumber(
                                      qtyDiterima
                                    )}
                                  </span>
                                </div>
                              ) : !outletOwnershipValid ? (
                                <span className="inline-flex rounded-xl bg-gray-100 px-3 py-2 text-[10px] font-bold text-gray-500">
                                  Tidak dapat
                                  menerima
                                </span>
                              ) : (
                                <div className="flex flex-col items-center">
                                  <div className="relative">
                                    <input
                                      type="number"
                                      min={0}
                                      max={
                                        isTransfer
                                          ? qtyKirim
                                          : undefined
                                      }
                                      step="any"
                                      value={
                                        receivedQty[
                                          item.id
                                        ] ?? 0
                                      }
                                      onChange={(
                                        e
                                      ) =>
                                        handleQtyChange(
                                          item,
                                          e
                                            .target
                                            .value
                                        )
                                      }
                                      disabled={
                                        receiving
                                      }
                                      className="w-28 rounded-xl border border-[var(--erp-tone-d8d3dc)] bg-card px-3 py-2.5 text-center font-extrabold text-[var(--erp-arb-281d30)] shadow-sm outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10 disabled:cursor-not-allowed disabled:bg-gray-100"
                                    />
                                  </div>

                                  <div className="mt-1.5 text-[10px] font-medium text-gray-400">
                                    {isPurchase
                                      ? "Purchase Order: "
                                      : "Maks. "}
                                    {formatNumber(qtyKirim)}
                                    {isPurchase && " · Boleh lebih"}
                                  </div>

                                  {qtyDiterima >
                                    0 &&
                                    qtyDiterima <
                                      qtyKirim &&
                                    isTransfer && (
                                      <div className="mt-1 rounded-md bg-orange-50 px-2 py-1 text-[10px] font-bold text-orange-600">
                                        Sisa{" "}
                                        {formatNumber(
                                          remaining
                                        )}
                                      </div>
                                    )}
                                </div>
                              )}
                          </td>

                          <td
                            className={
                              isVoided
                                ? "px-5 py-5 text-right align-top text-red-400 line-through"
                                : "px-5 py-5 text-right align-top text-gray-600"
                            }
                          >
                            {role === "ADMIN" &&
                            !isVoided &&
                            Number(item.receivedQty || 0) > 0 ? (
                              <div className="ml-auto flex w-52 flex-col items-end gap-2">
                                <div className="relative w-full">
                                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#789187]">
                                    Rp
                                  </span>
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    inputMode="numeric"
                                    value={priceDrafts[item.id] ?? String(Number(item.price || 0))}
                                    onChange={(event) =>
                                      handlePriceDraftChange(item.id, event.target.value)
                                    }
                                    disabled={savingPriceId === item.id}
                                    aria-label={`Harga ${item.barang.name}`}
                                    className="w-full rounded-xl border border-[var(--erp-tone-d8d3dc)] bg-card py-2.5 pl-9 pr-3 text-right text-xs font-extrabold text-[var(--erp-arb-281d30)] outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10 disabled:bg-gray-100"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => saveItemPrice(item)}
                                  disabled={savingPriceId === item.id}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--erp-tone-281d30)] px-3 py-2 text-[10px] font-extrabold text-white shadow-sm transition hover:bg-[var(--erp-tone-7a4e73)] disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  {savingPriceId === item.id ? (
                                    <Loader2 size={12} className="animate-spin" />
                                  ) : (
                                    <Check size={12} />
                                  )}
                                  {savingPriceId === item.id ? "Menyimpan..." : "Simpan Harga"}
                                </button>
                              </div>
                            ) : (
                              formatCurrency(Number(item.price || 0))
                            )}
                          </td>

                          <td className="px-5 py-5 text-right align-top">
                            {isVoided ? (
                              <div className="flex flex-col items-end gap-1.5">
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-[10px] font-extrabold text-red-700">
                                  <Ban
                                    size={11}
                                  />
                                  VOID
                                </span>

                                <span className="text-[9px] font-semibold text-red-400">
                                  Tidak masuk
                                  perhitungan
                                </span>
                              </div>
                            ) : (
                              <span className="font-extrabold text-[var(--erp-arb-281d30)]">
                                {formatCurrency(
                                  subtotal
                                )}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    }
                  )
                )}
              </tbody>

              <tfoot>
                <tr className="bg-[var(--erp-panel-tone-f7f6f7)]">
                  <td
                    colSpan={2}
                    className="px-5 py-5 text-right text-xs font-extrabold uppercase tracking-wider text-[#6D5569]"
                  >
                    Total Barang Aktif
                  </td>

                  <td className="px-5 py-5 text-center font-extrabold text-[var(--erp-arb-281d30)]">
                    {formatNumber(totalQty)}
                  </td>

                  <td className="px-5 py-5 text-center font-extrabold text-emerald-700">
                    {formatNumber(totalReceivedQty)}
                  </td>

                  <td className="px-5 py-5 text-right text-gray-400">
                    —
                  </td>

                  <td className="px-5 py-5 text-right font-extrabold text-[var(--erp-arb-281d30)]">
                    {formatCurrency(
                      totalValue
                    )}
                  </td>
                </tr>

                {voidedItems.length > 0 && (
                  <tr className="border-t border-red-200 bg-red-50">
                    <td
                      colSpan={
                        data.sumber ===
                        "TRANSFER"
                          ? 4
                          : 3
                      }
                      className="px-5 py-4"
                    >
                      <div className="flex items-center justify-end gap-2 text-[10px] font-extrabold uppercase tracking-wider text-red-700">
                        <Ban size={13} />
                        Total Item VOID
                      </div>
                    </td>

                    <td className="px-5 py-4 text-center text-xs font-extrabold text-red-700">
                      {voidedItems.length} item
                    </td>

                    <td
                      colSpan={1}
                      className="px-5 py-4 text-right text-xs font-extrabold text-red-700"
                    >
                      Qty{" "}
                      {formatNumber(
                        totalVoidQty
                      )}
                    </td>
                  </tr>
                )}
              </tfoot>
            </table>
          </div>
        </div>

        {/* FINANCIAL SUMMARY */}
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
              Nilai Barang Aktif
            </p>

            <p className="mt-2 text-xl font-extrabold text-[var(--erp-arb-281d30)]">
              {formatCurrency(
                totalValue
              )}
            </p>

            <p className="mt-1 text-xs text-gray-400">
              Tidak termasuk item VOID.
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-100 bg-card p-5 shadow-sm">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
              Nilai Barang Diterima
            </p>

            <p className="mt-2 text-xl font-extrabold text-emerald-700">
              {formatCurrency(
                totalReceivedValue
              )}
            </p>

            <p className="mt-1 text-xs text-gray-400">
              Berdasarkan qty penerimaan aktif.
            </p>
          </div>

          <div className="rounded-2xl border border-red-100 bg-card p-5 shadow-sm">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
              Nilai Item VOID
            </p>

            <p className="mt-2 text-xl font-extrabold text-red-700">
              {formatCurrency(
                totalVoidValue
              )}
            </p>

            <p className="mt-1 text-xs text-gray-400">
              Tidak masuk nilai barang aktif.
            </p>
          </div>
        </div>


        {/* =====================================================
            PREMIUM DISCUSSION
            ===================================================== */}
        <section className="mb-6 overflow-hidden rounded-[26px] border border-emerald-100/80 bg-card shadow-[0_18px_55px_rgba(15,55,39,0.07)] transition-colors dark:border-emerald-900/60 dark:bg-[var(--erp-tone-161219)] dark:shadow-[0_18px_55px_rgba(0,0,0,0.22)]">
          {/* Discussion header */}
          <div className="relative isolate overflow-hidden border-b border-emerald-100/80 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.13),transparent_38%),linear-gradient(135deg,#F7FCF9_0%,#FFFFFF_52%,#EFF8F3_100%)] px-5 py-5 dark:border-emerald-900/60 dark:bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.13),transparent_38%),linear-gradient(135deg,#14251E_0%,#101B17_55%,#14271F_100%)] md:px-7 md:py-6">
            <div className="pointer-events-none absolute -right-12 -top-20 h-52 w-52 rounded-full border border-emerald-600/10 dark:border-emerald-300/10" />
            <div className="pointer-events-none absolute -right-2 -top-10 h-36 w-36 rounded-full bg-emerald-400/10 blur-2xl dark:bg-emerald-400/10" />

            <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-800 text-white shadow-lg shadow-emerald-900/15 ring-1 ring-white/60 dark:from-emerald-500 dark:to-emerald-800 dark:ring-emerald-300/10">
                  <MessageCircle size={21} strokeWidth={2.2} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-black tracking-tight text-[var(--erp-arb-281d30)] dark:text-emerald-50 md:text-lg">
                      Diskusi Transaksi
                    </h2>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white/90 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.12em] text-emerald-800 shadow-sm dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <AtSign size={11} /> Mention aktif
                    </span>
                  </div>
                  <p className="mt-1 max-w-xl text-xs leading-5 text-slate-500 dark:text-slate-400">
                    Ruang koordinasi untuk catatan, lampiran foto, dan komunikasi tim pada transaksi ini.
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 self-start rounded-xl border border-emerald-100 bg-white/80 px-3 py-2 dark:border-emerald-900/70 dark:bg-[var(--erp-tone-201a25)]/90">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                  <MessageCircle size={14} />
                </span>
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">Total diskusi</p>
                  <p className="text-xs font-black tabular-nums text-[var(--erp-arb-372a42)] dark:text-emerald-100">{comments.length} komentar</p>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-5 p-4 sm:p-5 md:p-7">
            {/* Conversation timeline */}
            <div className="max-h-[480px] min-h-[150px] space-y-4 overflow-y-auto rounded-2xl bg-slate-50/75 p-3 dark:bg-[var(--erp-tone-100d12)]/70 sm:p-4">
              {commentsLoading ? (
                <div className="flex min-h-[150px] flex-col items-center justify-center gap-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-card text-emerald-700 shadow-sm dark:bg-[var(--erp-tone-201a25)] dark:text-emerald-300">
                    <Loader2 size={18} className="animate-spin" />
                  </span>
                  Memuat percakapan...
                </div>
              ) : comments.length === 0 ? (
                <div className="flex min-h-[210px] flex-col items-center justify-center rounded-xl border border-dashed border-emerald-200/90 bg-white/80 px-5 py-9 text-center dark:border-emerald-900/80 dark:bg-[var(--erp-tone-18131c)]/80">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900/70">
                    <MessageCircle size={23} />
                  </div>
                  <p className="mt-4 text-sm font-extrabold text-slate-800 dark:text-slate-100">Belum ada diskusi</p>
                  <p className="mt-1 max-w-md text-xs leading-5 text-slate-500 dark:text-slate-400">
                    Mulai percakapan untuk transaksi <span className="font-bold text-emerald-800 dark:text-emerald-300">{data.nomor}</span>. Gunakan <strong className="text-emerald-700 dark:text-emerald-300">@mention</strong> untuk melibatkan rekan tim.
                  </p>
                </div>
              ) : (
                comments.map((comment) => {
                  const isMine =
                    currentUser?.id != null &&
                    comment.user?.id != null &&
                    Number(currentUser.id) === Number(comment.user.id);

                  const displayName = comment.user?.name || "User";
                  const initials = displayName
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part.charAt(0).toUpperCase())
                    .join("") || "U";

                  return (
                    <div
                      key={comment.id}
                      className={`group flex w-full items-end gap-2.5 sm:gap-3 ${isMine ? "justify-end" : "justify-start"}`}
                    >
                      {!isMine && (
                        <div className="mb-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-100 to-teal-100 text-[10px] font-black text-emerald-800 ring-1 ring-emerald-200/70 dark:from-emerald-950 dark:to-[var(--erp-tone-291e32)] dark:text-emerald-300 dark:ring-emerald-900">
                          {initials}
                        </div>
                      )}

                      <div className={`min-w-0 max-w-[min(780px,88%)] overflow-hidden rounded-[20px] border shadow-sm transition-colors ${
                        isMine
                          ? "rounded-br-md border-emerald-200 bg-gradient-to-br from-emerald-50 to-white dark:border-emerald-800/80 dark:from-[var(--erp-tone-281d30)] dark:to-[var(--erp-tone-1d1722)]"
                          : "rounded-bl-md border-slate-200 bg-card dark:border-[var(--erp-tone-332c38)] dark:bg-[var(--erp-tone-1d1920)]"
                      }`}>
                        <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 border-b px-3.5 py-2.5 sm:px-4 ${isMine ? "border-emerald-100/80 dark:border-emerald-900/70" : "border-slate-100 dark:border-[var(--erp-tone-2f2934)]"}`}>
                          <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">{displayName}</span>
                          {comment.user?.role && (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[8px] font-extrabold uppercase tracking-[0.1em] text-slate-500 dark:bg-[var(--erp-tone-2f2934)] dark:text-slate-300">
                              {comment.user.role}
                            </span>
                          )}
                          {comment.createdAt && (
                            <span className="ml-auto text-[9px] font-medium text-slate-400 dark:text-slate-500">
                              {formatCommentTime(comment.createdAt)}
                            </span>
                          )}
                        </div>

                        <div className="px-3.5 py-3 sm:px-4">
                          {(() => {
                            const legacyContent = extractCommentImage(comment.content);
                            const visibleContent = legacyContent.text;
                            const imageUrl = normalizeCommentImageUrl(comment.imageUrl || legacyContent.imageUrl);

                            return (
                              <>
                                {visibleContent && (
                                  <p className="whitespace-pre-wrap break-words text-[12px] leading-[1.8] text-slate-700 dark:text-slate-200 sm:text-[13px]">
                                    {highlightMentions(visibleContent, comment.mentions || [])}
                                  </p>
                                )}
                                {imageUrl && (
                                  <button
                                    type="button"
                                    onClick={() => openImageViewer(imageUrl)}
                                    className="group/image mt-3 block max-w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-left shadow-sm transition hover:border-emerald-300 hover:shadow-md dark:border-[var(--erp-tone-3f3845)] dark:bg-[var(--erp-tone-120f15)] dark:hover:border-emerald-700"
                                    title="Klik untuk memperbesar foto"
                                  >
                                    <img
                                      src={imageUrl}
                                      alt="Lampiran komentar"
                                      loading="lazy"
                                      decoding="async"
                                      referrerPolicy="no-referrer"
                                      onError={(event) => {
                                        // Hindari broken-image icon jika path lama memang sudah tidak tersedia.
                                        event.currentTarget.style.display = "none";
                                      }}
                                      className="max-h-[300px] max-w-full object-contain transition-transform duration-300 group-hover/image:scale-[1.015]"
                                    />
                                    <span className="flex items-center gap-1.5 border-t border-slate-200 bg-white/90 px-3 py-2 text-[9px] font-bold text-slate-500 dark:border-[var(--erp-tone-3f3845)] dark:bg-[var(--erp-tone-1d1920)] dark:text-slate-400">
                                      <ImagePlus size={11} className="text-emerald-600 dark:text-emerald-400" /> Lihat lampiran
                                    </span>
                                  </button>
                                )}
                              </>
                            );
                          })()}
                        </div>
                      </div>

                      {isMine && (
                        <div className="mb-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-800 text-[10px] font-black text-white shadow-sm shadow-emerald-900/15 ring-1 ring-emerald-300/50 dark:ring-emerald-700/60">
                          {initials}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Composer and mention picker */}
            <div className="relative">
              {mentionOpen && (
                <div className="absolute bottom-[calc(100%+12px)] left-0 z-30 w-full max-w-[440px] overflow-hidden rounded-2xl border border-emerald-200 bg-card shadow-[0_22px_60px_rgba(15,55,39,0.18)] dark:border-emerald-900 dark:bg-[var(--erp-tone-1d1921)] dark:shadow-[0_22px_60px_rgba(0,0,0,0.48)]">
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/90 px-4 py-3 dark:border-[var(--erp-tone-342d39)] dark:bg-[var(--erp-tone-241f28)]">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300"><AtSign size={13} /></span>
                      <span className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-300">Pilih anggota tim</span>
                    </div>
                    {mentionLoading && <Loader2 size={14} className="animate-spin text-emerald-600 dark:text-emerald-400" />}
                  </div>
                  <div className="max-h-64 overflow-y-auto p-1.5">
                    {mentionLoading && filteredMentionUsers.length === 0 ? (
                      <div className="flex items-center gap-2 px-3 py-4 text-xs text-slate-500 dark:text-slate-400"><Loader2 size={14} className="animate-spin text-emerald-600" /> Memuat anggota...</div>
                    ) : filteredMentionUsers.length === 0 ? (
                      <div className="px-3 py-5 text-center text-xs text-slate-500 dark:text-slate-400">Tidak ada anggota yang cocok.</div>
                    ) : (
                      filteredMentionUsers.map((user) => (
                        <button
                          key={user.id}
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => insertMention(user)}
                          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-emerald-50 focus:bg-emerald-50 focus:outline-none dark:hover:bg-emerald-950/50 dark:focus:bg-emerald-950/50"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300"><UserRound size={15} /></span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-extrabold text-slate-800 dark:text-slate-100">{user.name}</span>
                            <span className="mt-0.5 block truncate text-[10px] text-slate-400 dark:text-slate-500">
                              @{user.username || user.name.replace(/\s+/g, "_")}{user.role ? ` · ${user.role}` : ""}
                            </span>
                          </span>
                          <AtSign size={13} className="text-emerald-600 dark:text-emerald-400" />
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}

              <div className="overflow-hidden rounded-[22px] border border-slate-200 bg-card shadow-[0_8px_28px_rgba(15,55,39,0.05)] transition focus-within:border-emerald-400 focus-within:ring-4 focus-within:ring-emerald-500/10 dark:border-[var(--erp-tone-3f3844)] dark:bg-[var(--erp-tone-19151d)] dark:shadow-[0_8px_28px_rgba(0,0,0,0.2)] dark:focus-within:border-emerald-700 dark:focus-within:ring-emerald-500/10">
                <input
                  ref={commentImageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCommentImageChange}
                  className="hidden"
                />

                {commentImage && (
                  <div className="border-b border-slate-100 bg-slate-50/80 p-3 dark:border-[var(--erp-tone-352e3a)] dark:bg-[var(--erp-tone-211b25)]">
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => openImageViewer(commentImage.url)}
                        className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-card dark:border-[var(--erp-tone-463e4d)] dark:bg-[var(--erp-tone-120f15)]"
                        title="Klik untuk memperbesar foto"
                      >
                        <img src={commentImage.url} alt="Foto yang akan dikirim" className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105" />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-emerald-700 dark:text-emerald-400">Lampiran siap dikirim</p>
                            <p className="mt-1 truncate text-xs font-semibold text-slate-700 dark:text-slate-200">{commentImage.name || "Foto"}</p>
                          </div>
                          <button
                            type="button"
                            onClick={removeCommentImage}
                            disabled={commentSending}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-card text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[var(--erp-tone-463e4d)] dark:bg-[var(--erp-tone-241f28)] dark:text-slate-400 dark:hover:border-red-900 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                            title="Hapus foto"
                          ><X size={14} /></button>
                        </div>
                        <p className="mt-2 text-[10px] leading-4 text-slate-500 dark:text-slate-400">Foto dapat dikirim dengan atau tanpa teks komentar.</p>
                      </div>
                    </div>
                  </div>
                )}

                <textarea
                  value={commentText}
                  maxLength={COMMENT_MAX_LENGTH}
                  onChange={(event) => handleCommentChange(event.target.value)}
                  onFocus={() => {
                    if (!mentionUsers.length) void loadMentionUsers();
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      if (mentionOpen && filteredMentionUsers.length > 0) {
                        event.preventDefault();
                        insertMention(filteredMentionUsers[0]);
                        return;
                      }
                      event.preventDefault();
                      void submitComment();
                    }
                    if (event.key === "Escape") setMentionOpen(false);
                  }}
                  placeholder="Tulis pesan untuk tim... gunakan @ untuk mention"
                  rows={3}
                  className="block min-h-[112px] w-full resize-y border-0 bg-transparent px-4 py-4 text-[13px] leading-6 text-slate-800 outline-none placeholder:text-slate-400 focus:ring-0 dark:text-slate-100 dark:placeholder:text-slate-500"
                />

                <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/75 px-3 py-3 dark:border-[var(--erp-tone-352e3a)] dark:bg-[var(--erp-tone-211b25)]/80 sm:flex-row sm:items-center sm:justify-between sm:px-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={openMentionPicker}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-card px-3 text-[10px] font-extrabold text-emerald-800 shadow-sm transition hover:border-emerald-400 hover:bg-emerald-50 dark:border-emerald-900 dark:bg-[var(--erp-tone-241e29)] dark:text-emerald-300 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/50"
                    ><AtSign size={13} /> Mention</button>
                    <button
                      type="button"
                      onClick={openCommentImagePicker}
                      disabled={commentSending || commentImageLoading}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-card px-3 text-[10px] font-extrabold text-slate-600 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[var(--erp-tone-463e4d)] dark:bg-[var(--erp-tone-241e29)] dark:text-slate-300 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-300"
                    >
                      {commentImageLoading ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />}
                      {commentImageLoading ? "Memproses..." : "Lampirkan foto"}
                    </button>
                    <span className="px-1 text-[9px] font-medium text-slate-400 dark:text-slate-500">Enter kirim · Shift + Enter baris baru</span>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span className={`text-[10px] font-semibold tabular-nums ${commentText.length >= COMMENT_MAX_LENGTH ? "text-amber-600 dark:text-amber-400" : "text-slate-400 dark:text-slate-500"}`}>
                      {commentText.length}/{COMMENT_MAX_LENGTH}
                    </span>
                    <button
                      type="button"
                      onClick={() => void submitComment()}
                      disabled={(!commentText.trim() && !commentImage) || commentSending || commentImageLoading}
                      className="group inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-800 px-5 text-xs font-extrabold text-white shadow-lg shadow-emerald-900/15 transition duration-200 hover:-translate-y-0.5 hover:from-emerald-500 hover:to-emerald-700 hover:shadow-emerald-900/25 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0"
                    >
                      {commentSending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} className="transition-transform group-hover:translate-x-0.5" />}
                      {commentSending ? "Mengirim..." : "Kirim pesan"}
                    </button>
                  </div>
                </div>
              </div>
              <p className="mt-2 px-1 text-[10px] leading-4 text-slate-400 dark:text-slate-500">
                Diskusi tersimpan pada transaksi ini. Hindari membagikan informasi sensitif yang tidak diperlukan.
              </p>
            </div>
          </div>
        </section>

        {/* REMARKS */}
        {data.remarks && (
          <div className="mt-6 overflow-hidden rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card shadow-sm">
            <div className="flex items-start gap-4 p-5 md:p-6">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)]">
                <FileText
                  size={18}
                  className="text-[var(--erp-legacy-7a4e73)]"
                />
              </div>

              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
                  Catatan Transaksi
                </p>

                <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-gray-600">
                  {data.remarks}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* BOTTOM ACTION */}
        <div className="mt-6 overflow-hidden rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card shadow-sm">
          <div className="flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between md:p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)]">
                <Info
                  size={16}
                  className="text-[var(--erp-legacy-7a4e73)]"
                />
              </div>

              <div>
                <p className="text-xs font-bold text-[var(--erp-arb-473b50)]">
                  Informasi transaksi
                </p>

                <p className="text-[11px] text-gray-400">
                  Data ditampilkan berdasarkan
                  transaksi terbaru dari server.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() =>
                  router.push(
                    "/outlet/barang-masuk"
                  )
                }
                disabled={receiving}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-4 py-3 text-sm font-bold text-[var(--erp-arb-4d4454)] transition-all duration-200 hover:border-[#BFD4CA] hover:bg-[var(--erp-panel-tone-f7f6f7)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ArrowLeft size={16} />
                Kembali
              </button>

              {renderPremiumReceiveButton(
                "bottom"
              )}
            </div>
          </div>

          {canReceive && !receiving && (
            <div className="border-t border-[var(--erp-tone-eceaed)] bg-gradient-to-r from-[var(--erp-tone-f7f5f8)] via-white to-[var(--erp-tone-f7f5f8)] px-5 py-3">
              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-[10px] font-semibold text-[#7F6D7C]">
                <Sparkles
                  size={12}
                  className="text-[var(--erp-legacy-7a4e73)]"
                />

                <span>
                  Data penerimaan siap diproses
                </span>

                <span className="text-[#C4D2CC]">
                  •
                </span>

                <span>
                  {formatNumber(
                    totalReceivedQty
                  )}{" "}
                  qty akan diterima
                </span>

                <span className="text-[#C4D2CC]">
                  •
                </span>

                <span className="text-[var(--erp-legacy-7a4e73)]">
                  Pastikan kondisi fisik sesuai
                </span>
              </div>
            </div>
          )}

          {receiving && (
            <div className="border-t border-[var(--erp-tone-eceaed)] bg-[var(--erp-panel-tone-faf9fa)] px-5 py-3">
              <div className="flex items-center justify-center gap-2 text-[10px] font-bold text-[var(--erp-legacy-7a4e73)]">
                <RefreshCw
                  size={12}
                  className="animate-spin"
                />
                Sistem sedang memproses penerimaan
                dan memperbarui stok outlet...
              </div>
            </div>
          )}

          {!canReceive &&
            !alreadyReceived &&
            outletOwnershipValid &&
            hasReceivableItems && (
              <div className="border-t border-[var(--erp-tone-eceaed)] bg-[#FBFBFB] px-5 py-3">
                <div className="flex items-center justify-center gap-2 text-[10px] font-semibold text-gray-400">
                  <LockKeyhole size={12} />
                  Tombol penerimaan akan aktif
                  setelah seluruh persyaratan
                  transaksi terpenuhi.
                </div>
              </div>
            )}
        </div>
      </div>

      {/* =====================================================
          PREMIUM CONFIRMATION MODAL
          ===================================================== */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-[var(--erp-tone-1b1421)]/70 p-4 backdrop-blur-md sm:p-6"
          onMouseDown={(event) => {
            if (
              event.target ===
                event.currentTarget &&
              !receiving
            ) {
              setConfirmOpen(false);
            }
          }}
        >
          <div
            className="relative my-auto w-full max-w-[620px] overflow-hidden rounded-[28px] border border-white/60 bg-card shadow-[0_30px_100px_rgba(15,45,35,0.32)]"
            onMouseDown={(event) =>
              event.stopPropagation()
            }
          >
            {/* MODAL HEADER */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[var(--erp-tone-3a2e43)] via-[var(--erp-tone-4c3c58)] to-[var(--erp-tone-7a4e73)] px-6 pb-7 pt-6 text-white sm:px-7">
              <div className="absolute -right-16 -top-20 h-52 w-52 rounded-full bg-white/5" />
              <div className="absolute -bottom-24 left-24 h-48 w-48 rounded-full bg-white/5" />

              <button
                type="button"
                onClick={() =>
                  !receiving &&
                  setConfirmOpen(false)
                }
                disabled={receiving}
                className="absolute right-5 top-5 z-10 flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white/80 backdrop-blur transition hover:bg-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Tutup"
              >
                <X size={17} />
              </button>

              <div className="relative">
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 shadow-inner ring-1 ring-white/10 backdrop-blur">
                    <PackageCheck
                      size={27}
                      className="text-white"
                    />
                  </div>

                  <div className="min-w-0 pr-8">
                    <div className="mb-1 flex items-center gap-2">
                      <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.16em] text-white/75">
                        Konfirmasi
                      </span>

                      <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.16em] text-emerald-100">
                        FINAL CHECK
                      </span>
                    </div>

                    <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                      Konfirmasi Penerimaan Barang
                    </h2>

                    <p className="mt-1.5 text-xs leading-5 text-white/65">
                      Pastikan seluruh data penerimaan
                      sudah sesuai dengan kondisi fisik
                      barang sebelum stok diperbarui.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* MODAL BODY */}
            <div className="max-h-[68vh] overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">

              {/* FLOW */}
              <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f9f8f9)] p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
                  <div className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-[var(--erp-tone-e5e2e8)] bg-card p-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)]">
                      {isPurchase ? (
                        <ShoppingCart
                          size={17}
                          className="text-[var(--erp-legacy-7a4e73)]"
                        />
                      ) : (
                        <Truck
                          size={17}
                          className="text-[var(--erp-legacy-7a4e73)]"
                        />
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-gray-400">
                        {isPurchase
                          ? "Supplier"
                          : "Outlet Asal"}
                      </p>

                      <p className="mt-0.5 truncate text-sm font-extrabold text-[var(--erp-arb-281d30)]">
                        {isPurchase
                          ? data.supplier?.name ||
                            "Supplier"
                          : sourceOutlet?.name ||
                            "Outlet Asal"}
                      </p>

                      <p className="truncate text-[10px] text-gray-400">
                        {isPurchase
                          ? data.supplier?.code ||
                            "-"
                          : sourceOutlet?.code ||
                            "-"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-center">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--erp-tone-7a4e73)] text-white shadow-sm">
                      <ArrowRight size={14} />
                    </div>
                  </div>

                  <div className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-[var(--erp-tone-e3dfe6)] bg-card p-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)]">
                      <Store
                        size={17}
                        className="text-[var(--erp-legacy-7a4e73)]"
                      />
                    </div>

                    <div className="min-w-0">
                      <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-gray-400">
                        Outlet Tujuan
                      </p>

                      <p className="mt-0.5 truncate text-sm font-extrabold text-[var(--erp-arb-281d30)]">
                        {destinationOutlet?.name ||
                          "Outlet Tujuan"}
                      </p>

                      <p className="truncate text-[10px] text-gray-400">
                        {destinationOutlet?.code ||
                          "-"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* TRANSACTION INFO */}
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-[var(--erp-tone-e5e2e8)] bg-card p-4">
                  <div className="flex items-center gap-2">
                    <FileText
                      size={15}
                      className="text-[var(--erp-legacy-7a4e73)]"
                    />

                    <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-gray-400">
                      Nomor Transaksi
                    </p>
                  </div>

                  <p className="mt-2 break-all font-mono text-sm font-extrabold text-[var(--erp-arb-281d30)]">
                    {data.nomor}
                  </p>
                </div>

                <div className="rounded-2xl border border-[var(--erp-tone-e5e2e8)] bg-card p-4">
                  <div className="flex items-center gap-2">
                    <CalendarDays
                      size={15}
                      className="text-[var(--erp-legacy-7a4e73)]"
                    />

                    <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-gray-400">
                      Tanggal
                    </p>
                  </div>

                  <p className="mt-2 text-sm font-extrabold text-[var(--erp-arb-281d30)]">
                    {formatDate(
                      data.tanggal
                    )}
                  </p>
                </div>
              </div>

              {/* QTY SUMMARY */}
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f9f8fa)] p-4">
                  <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-gray-400">
                    Qty Aktif
                  </p>

                  <p className="mt-2 text-xl font-extrabold text-[var(--erp-arb-281d30)]">
                    {formatNumber(
                      totalQty
                    )}
                  </p>

                  <p className="mt-0.5 text-[10px] text-gray-400">
                    Total barang
                  </p>
                </div>

                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
                  <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-emerald-600">
                    Qty Diterima
                  </p>

                  <p className="mt-2 text-xl font-extrabold text-emerald-700">
                    {formatNumber(
                      totalReceivedQty
                    )}
                  </p>

                  <p className="mt-0.5 text-[10px] text-emerald-600/70">
                    Akan masuk stok
                  </p>
                </div>

                <div className="rounded-2xl border border-orange-100 bg-orange-50/70 p-4">
                  <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-orange-600">
                    Sisa
                  </p>

                  <p className="mt-2 text-xl font-extrabold text-orange-700">
                    {formatNumber(
                      Math.max(
                        0,
                        totalQty -
                          totalReceivedQty
                      )
                    )}
                  </p>

                  <p className="mt-0.5 text-[10px] text-orange-600/70">
                    Belum diterima
                  </p>
                </div>
              </div>

              {/* PURCHASE INVOICE */}
              {isPurchase &&
                invoiceNumberTrimmed && (
                  <div className="mt-4 rounded-2xl border border-purple-200 bg-purple-50/60 p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-100">
                        <FileText
                          size={16}
                          className="text-purple-600"
                        />
                      </div>

                      <div className="min-w-0">
                        <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-purple-500">
                          Invoice Supplier
                        </p>

                        <p className="mt-1 break-all font-mono text-sm font-extrabold text-[var(--erp-arb-281d30)]">
                          {invoiceNumberTrimmed}
                        </p>

                        {isTempoPurchase && (
                          <p className="mt-1 text-[10px] font-semibold text-purple-600">
                            Invoice akan menjadi referensi
                            hutang supplier.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

              {/* VOID INFO */}
              {voidedItems.length > 0 && (
                <div className="mt-4 rounded-2xl border border-red-200 bg-red-50/70 p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100">
                      <Ban
                        size={16}
                        className="text-red-600"
                      />
                    </div>

                    <div className="min-w-0">
                      <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-red-500">
                        Item VOID
                      </p>

                      <p className="mt-1 text-sm font-extrabold text-red-800">
                        {voidedItems.length} item
                        {" · "}
                        Qty{" "}
                        {formatNumber(
                          totalVoidQty
                        )}
                      </p>

                      <p className="mt-1 text-[10px] leading-5 text-red-600">
                        Item VOID tidak akan diterima
                        dan tidak menambah stok outlet.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* IMPORTANT WARNING */}
              <div className="mt-4 overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50">
                <div className="flex items-start gap-3 border-l-4 border-amber-500 p-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100">
                    <AlertTriangle
                      size={17}
                      className="text-amber-600"
                    />
                  </div>

                  <div>
                    <p className="text-sm font-extrabold text-amber-900">
                      Pastikan data sudah sesuai
                    </p>

                    <p className="mt-1 text-[11px] leading-5 text-amber-700">
                      Setelah penerimaan diproses, sistem
                      akan memperbarui stok outlet
                      berdasarkan qty yang diterima.
                      Pastikan jumlah fisik barang dan
                      dokumen transaksi sudah benar.
                    </p>
                  </div>
                </div>
              </div>

              {/* SECURITY CHECK */}
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f9f8fa)] px-4 py-3">
                <ShieldCheck
                  size={15}
                  className="shrink-0 text-[var(--erp-legacy-7a4e73)]"
                />

                <p className="text-[10px] font-semibold leading-5 text-[var(--erp-arb-756272)]">
                  Transaksi akan dicatat ke sistem dan
                  perubahan stok dilakukan melalui proses
                  penerimaan resmi.
                </p>
              </div>
            </div>

            {/* MODAL FOOTER */}
            <div className="border-t border-[var(--erp-tone-e9e7ea)] bg-[#FBFBFB] p-4 sm:p-5">
              <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() =>
                    !receiving &&
                    setConfirmOpen(false)
                  }
                  disabled={receiving}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-dbd7df)] bg-card px-5 text-sm font-extrabold text-[var(--erp-arb-564d5d)] transition-all duration-200 hover:border-[#B9CEC3] hover:bg-[var(--erp-panel-tone-f7f6f7)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <X size={16} />
                  Batalkan
                </button>

                <button
                  type="button"
                  onClick={executeReceive}
                  disabled={receiving}
                  className="group relative inline-flex min-h-[48px] items-center justify-center gap-2.5 overflow-hidden rounded-xl bg-gradient-to-r from-[var(--erp-tone-7a4e73)] to-[var(--erp-tone-4c3c58)] px-6 text-sm font-extrabold text-white shadow-[0_8px_24px_rgba(73,127,112,0.25)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(73,127,112,0.32)] disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0"
                >
                  <span className="absolute inset-0 bg-white/10 opacity-0 transition-opacity group-hover:opacity-100" />

                  {receiving ? (
                    <>
                      <RefreshCw
                        size={17}
                        className="relative animate-spin"
                      />

                      <span className="relative">
                        Memproses Penerimaan...
                      </span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2
                        size={17}
                        className="relative"
                      />

                      <span className="relative">
                        Terima Barang
                      </span>

                      <ArrowRight
                        size={15}
                        className="relative transition-transform group-hover:translate-x-0.5"
                      />
                    </>
                  )}
                </button>
              </div>

              {receiving && (
                <div className="mt-3 flex items-center justify-center gap-2 text-[10px] font-semibold text-[var(--erp-legacy-7a4e73)]">
                  <ArrowDownToLine
                    size={12}
                    className="animate-bounce"
                  />
                  Sistem sedang memperbarui stok outlet...
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          IMAGE VIEWER
          ===================================================== */}
      {imageViewerUrl && (
        <div
          className="fixed inset-0 z-[11000] flex items-center justify-center bg-[var(--erp-tone-0f0b13)]/90 p-3 backdrop-blur-md sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Preview foto"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeImageViewer();
            }
          }}
        >
          <button
            type="button"
            onClick={closeImageViewer}
            className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur transition hover:bg-white/20 sm:right-6 sm:top-6"
            title="Tutup"
            aria-label="Tutup preview foto"
          >
            <X size={20} />
          </button>

          <div className="relative flex max-h-[94vh] max-w-[96vw] items-center justify-center">
            <img
              src={imageViewerUrl}
              alt="Foto komentar"
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              className="max-h-[92vh] max-w-[94vw] rounded-2xl object-contain shadow-[0_30px_100px_rgba(0,0,0,0.45)] sm:rounded-3xl"
            />
          </div>
        </div>
      )}

      {/* =====================================================
          FEEDBACK MODAL
          ===================================================== */}
      {feedback.open && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-[var(--erp-tone-1b1421)]/60 p-4 backdrop-blur-md">
          <div className="w-full max-w-[440px] overflow-hidden rounded-[28px] border border-white/70 bg-card shadow-[0_30px_100px_rgba(15,45,35,0.3)]">

            <div
              className={
                feedback.type ===
                "success"
                  ? "bg-gradient-to-br from-[var(--erp-tone-3a2e43)] via-[var(--erp-tone-4c3c58)] to-[var(--erp-tone-7a4e73)] px-6 py-7 text-white"
                  : "bg-gradient-to-br from-[#7F2929] via-[#A53C3C] to-[#C65353] px-6 py-7 text-white"
              }
            >
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 shadow-inner">
                  {feedback.type ===
                  "success" ? (
                    <CheckCircle2
                      size={28}
                    />
                  ) : (
                    <AlertTriangle
                      size={28}
                    />
                  )}
                </div>

                <div className="min-w-0">
                  <p className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-white/65">
                    {feedback.type ===
                    "success"
                      ? "Berhasil"
                      : "Terjadi Kesalahan"}
                  </p>

                  <h3 className="mt-1 text-xl font-extrabold tracking-tight">
                    {feedback.title}
                  </h3>
                </div>
              </div>
            </div>

            <div className="px-6 py-6">
              <p className="text-sm leading-6 text-gray-600">
                {feedback.message}
              </p>

              <button
                type="button"
                onClick={closeFeedback}
                className={
                  feedback.type ===
                  "success"
                    ? "mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-7a4e73)] px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[var(--erp-tone-584666)]"
                    : "mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#A53C3C] px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#8F3030]"
                }
              >
                <Check size={16} />
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}