
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";

import {
  Camera,
  Heart,
  ImagePlus,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  X,
  Smile,
  Users,
  Image as ImageIcon,
  CheckCircle2,
  Globe2,
  Clock3,
  MessageSquare,
} from "lucide-react";

type Person = {
  id: number;
  fullname: string;
  username: string;
  photo?: string | null;
  role?: string;
  outlet?: { name: string } | null;
};

type StatusComment = {
  id: number;
  content: string;
  createdAt: string;
  author: Person;
};

type StatusItem = {
  id: number;
  content: string;
  imageUrl: string | null;
  theme: string;
  createdAt: string;
  author: Person;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  comments: StatusComment[];
  isMine: boolean;
};

type ThemeItem = {
  id: string;
  label: string;
  className: string;
  softClassName: string;
};

const THEMES: ThemeItem[] = [
  {
    id: "emerald",
    label: "Emerald",
    className: "from-emerald-500 via-teal-500 to-cyan-600",
    softClassName:
      "from-emerald-50 via-teal-50 to-cyan-50 dark:from-emerald-950/40 dark:via-teal-950/30 dark:to-cyan-950/30",
  },
  {
    id: "violet",
    label: "Violet",
    className: "from-violet-600 via-purple-600 to-fuchsia-600",
    softClassName:
      "from-violet-50 via-purple-50 to-fuchsia-50 dark:from-violet-950/40 dark:via-purple-950/30 dark:to-fuchsia-950/30",
  },
  {
    id: "sunset",
    label: "Sunset",
    className: "from-orange-500 via-rose-500 to-pink-600",
    softClassName:
      "from-orange-50 via-rose-50 to-pink-50 dark:from-orange-950/40 dark:via-rose-950/30 dark:to-pink-950/30",
  },
  {
    id: "ocean",
    label: "Ocean",
    className: "from-sky-500 via-blue-600 to-indigo-700",
    softClassName:
      "from-sky-50 via-blue-50 to-indigo-50 dark:from-sky-950/40 dark:via-blue-950/30 dark:to-indigo-950/30",
  },
  {
    id: "rose",
    label: "Rose",
    className: "from-rose-500 via-pink-500 to-red-600",
    softClassName:
      "from-rose-50 via-pink-50 to-red-50 dark:from-rose-950/40 dark:via-pink-950/30 dark:to-red-950/30",
  },
  {
    id: "midnight",
    label: "Midnight",
    className: "from-slate-700 via-slate-800 to-black",
    softClassName:
      "from-slate-100 via-slate-200 to-slate-300 dark:from-slate-800 dark:via-slate-900 dark:to-slate-950",
  },
];

function initials(name?: string) {
  return (name || "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function timeAgo(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const diff = Math.max(0, Date.now() - date.getTime());
  const minutes = Math.floor(diff / 60000);

  if (minutes < 1) return "Baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;

  const hours = Math.floor(minutes / 60);

  if (hours < 24) return `${hours} jam lalu`;

  const days = Math.floor(hours / 24);

  if (days < 7) return `${days} hari lalu`;

  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year:
      date.getFullYear() !== new Date().getFullYear()
        ? "numeric"
        : undefined,
  });
}

function getTheme(themeId: string) {
  return THEMES.find((item) => item.id === themeId) || THEMES[0];
}

function Avatar({
  person,
  size = "md",
  ring = false,
  className = "",
}: {
  person?: Person | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  ring?: boolean;
  className?: string;
}) {
  const dimensions = {
    xs: "h-7 w-7",
    sm: "h-9 w-9",
    md: "h-11 w-11",
    lg: "h-14 w-14",
    xl: "h-[72px] w-[72px]",
  }[size];

  return (
    <div
      className={`shrink-0 rounded-full ${
        ring
          ? "bg-gradient-to-tr from-amber-400 via-rose-500 to-violet-600 p-[2.5px]"
          : "bg-emerald-100 dark:bg-emerald-900/50"
      } ${dimensions} ${className}`}
    >
      <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-white bg-emerald-50 text-xs font-bold text-emerald-800 dark:border-[#142b25] dark:bg-[#193a30] dark:text-emerald-100">
        {person?.photo ? (
          <img
            src={person.photo}
            alt={person.fullname}
            className="h-full w-full object-cover"
          />
        ) : (
          initials(person?.fullname)
        )}
      </div>
    </div>
  );
}

export default function StatusPage() {
  const [statuses, setStatuses] = useState<StatusItem[]>([]);
  const [currentUser, setCurrentUser] = useState<Person | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [composerOpen, setComposerOpen] = useState(false);
  const [content, setContent] = useState("");
  const [theme, setTheme] = useState("emerald");

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [busyLike, setBusyLike] = useState<number | null>(null);
  const [sendingComment, setSendingComment] = useState<number | null>(null);
  const [deletingStatus, setDeletingStatus] = useState<number | null>(null);

  const [commentDrafts, setCommentDrafts] = useState<Record<number, string>>({});
  const [expandedComments, setExpandedComments] = useState<number[]>([]);

  const [error, setError] = useState("");
  const [composerError, setComposerError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const requestInFlight = useRef(false);
  const mountedRef = useRef(true);

  // Mencegah hasil GET lama memunculkan kembali postingan yang sedang dihapus.
  const deletedStatusIdsRef = useRef<Set<number>>(new Set());

  const loadStatuses = useCallback(async (quiet = false) => {
    if (requestInFlight.current) return;

    requestInFlight.current = true;

    if (quiet) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const response = await fetch("/api/status", {
        cache: "no-store",
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Gagal memuat postingan.");
      }

      if (!mountedRef.current) return;

      setCurrentUser(data.currentUser || null);

      setStatuses(
        (Array.isArray(data.statuses) ? data.statuses : []).filter(
          (item: StatusItem) => !deletedStatusIdsRef.current.has(item.id)
        )
      );

      setLastUpdated(new Date());
      setError("");
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error ? err.message : "Gagal memuat postingan."
        );
      }
    } finally {
      requestInFlight.current = false;

      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    void loadStatuses();

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadStatuses(true);
      }
    }, 3000);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void loadStatuses(true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      mountedRef.current = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [loadStatuses]);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreview(null);
      return;
    }

    const url = URL.createObjectURL(photoFile);
    setPhotoPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  useEffect(() => {
    if (!composerOpen) return;

    const timeout = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 100);

    return () => window.clearTimeout(timeout);
  }, [composerOpen]);

  const openComposer = () => {
    setError("");
    setComposerError("");
    setComposerOpen(true);
  };

  const resetComposer = () => {
    setContent("");
    setTheme("emerald");
    setPhotoFile(null);
    setComposerError("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const closeComposer = () => {
    if (saving) return;

    setComposerOpen(false);
    resetComposer();
  };

  const handlePhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null;

    if (!file) return;

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (!allowedTypes.includes(file.type)) {
      setComposerError("Foto harus berformat JPG, PNG, atau WEBP.");
      event.target.value = "";
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      setComposerError("Ukuran foto maksimal 8 MB.");
      event.target.value = "";
      return;
    }

    setComposerError("");
    setPhotoFile(file);
  };

  const createStatus = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (saving) return;

    const trimmedContent = content.trim();

    if (!trimmedContent && !photoFile) {
      setComposerError("Tulis sesuatu atau tambahkan foto terlebih dahulu.");
      return;
    }

    if (trimmedContent.length > 1500) {
      setComposerError("Teks status maksimal 1.500 karakter.");
      return;
    }

    setSaving(true);
    setComposerError("");

    try {
      let imageUrl = "";

      if (photoFile) {
        const form = new FormData();
        form.append("file", photoFile);

        const uploadResponse = await fetch("/api/status/upload", {
          method: "POST",
          body: form,
          credentials: "include",
        });

        const uploadData = await uploadResponse.json();

        if (
          !uploadResponse.ok ||
          !uploadData.success ||
          typeof uploadData.url !== "string" ||
          !uploadData.url
        ) {
          throw new Error(uploadData.message || "Foto gagal diunggah.");
        }

        imageUrl = uploadData.url;
      }

      const response = await fetch("/api/status", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content: trimmedContent,
          imageUrl,
          theme,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Postingan gagal dibuat.");
      }

      setComposerOpen(false);
      resetComposer();
      await loadStatuses(true);
    } catch (err) {
      setComposerError(
        err instanceof Error ? err.message : "Postingan gagal dibuat."
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleLike = async (status: StatusItem) => {
    if (busyLike === status.id) return;

    setBusyLike(status.id);

    const previousLiked = status.likedByMe;
    const previousCount = status.likeCount;

    setStatuses((current) =>
      current.map((item) =>
        item.id === status.id
          ? {
              ...item,
              likedByMe: !previousLiked,
              likeCount: Math.max(
                0,
                previousCount + (previousLiked ? -1 : 1)
              ),
            }
          : item
      )
    );

    try {
      const response = await fetch(`/api/status/${status.id}/like`, {
        method: "POST",
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Like gagal.");
      }

      setStatuses((current) =>
        current.map((item) =>
          item.id === status.id
            ? {
                ...item,
                likedByMe: Boolean(data.liked),
                likeCount: Number(data.likeCount) || 0,
              }
            : item
        )
      );
    } catch (err) {
      setStatuses((current) =>
        current.map((item) =>
          item.id === status.id
            ? {
                ...item,
                likedByMe: previousLiked,
                likeCount: previousCount,
              }
            : item
        )
      );

      setError(err instanceof Error ? err.message : "Like gagal.");
    } finally {
      setBusyLike(null);
    }
  };

  const sendComment = async (status: StatusItem) => {
    const text = (commentDrafts[status.id] || "").trim();

    if (!text || text.length > 500 || sendingComment === status.id) {
      return;
    }

    setSendingComment(status.id);

    try {
      const response = await fetch(`/api/status/${status.id}/comments`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ content: text }),
      });

      const data = await response.json();

      if (!response.ok || !data.success || !data.comment) {
        throw new Error(data.message || "Komentar gagal dikirim.");
      }

      setStatuses((current) =>
        current.map((item) =>
          item.id === status.id
            ? {
                ...item,
                comments: [...item.comments, data.comment],
                commentCount:
                  typeof data.commentCount === "number"
                    ? data.commentCount
                    : item.commentCount + 1,
              }
            : item
        )
      );

      setCommentDrafts((current) => ({
        ...current,
        [status.id]: "",
      }));

      setExpandedComments((current) =>
        current.includes(status.id) ? current : [...current, status.id]
      );

      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Komentar gagal dikirim."
      );
    } finally {
      setSendingComment(null);
    }
  };

  // DELETE: langsung hilangkan dari tampilan tanpa konfirmasi browser.
  const deleteStatus = async (status: StatusItem) => {
    if (deletingStatus === status.id) return;

    // Pengamanan tambahan di sisi frontend.
    if (
      !status.isMine ||
      status.author.id !== currentUser?.id
    ) {
      return;
    }

    const statusId = status.id;

    setDeletingStatus(statusId);
    setError("");

    // Simpan ID agar auto-refresh tidak memunculkan postingan lama kembali.
    deletedStatusIdsRef.current.add(statusId);

    // Optimistic delete: postingan langsung hilang saat tombol ditekan.
    setStatuses((current) =>
      current.filter((item) => item.id !== statusId)
    );

    setExpandedComments((current) =>
      current.filter((id) => id !== statusId)
    );

    setCommentDrafts((current) => {
      const next = { ...current };
      delete next[statusId];
      return next;
    });

    try {
      // API menerima ID melalui query parameter.
      const response = await fetch(`/api/status?id=${statusId}`, {
        method: "DELETE",
        credentials: "include",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Postingan gagal dihapus.");
      }

      // Postingan sudah terhapus secara permanen dari database.
      // ID tetap disimpan selama halaman terbuka untuk menghindari
      // respons GET lama memunculkan postingan kembali.
      setError("");
    } catch (err) {
      // Jika gagal, izinkan postingan muncul kembali saat refresh.
      deletedStatusIdsRef.current.delete(statusId);

      setError(
        err instanceof Error
          ? err.message
          : "Postingan gagal dihapus. Silakan coba kembali."
      );

      // Ambil ulang data agar tampilan kembali sesuai database.
      void loadStatuses(true);
    } finally {
      setDeletingStatus(null);
    }
  };

  const toggleComments = (statusId: number) => {
    setExpandedComments((current) =>
      current.includes(statusId)
        ? current.filter((id) => id !== statusId)
        : [...current, statusId]
    );
  };

  const totalLikes = statuses.reduce(
    (total, item) => total + item.likeCount,
    0
  );

  const totalComments = statuses.reduce(
    (total, item) => total + item.commentCount,
    0
  );

  const myPosts = statuses.filter((item) => item.isMine).length;

  const surface =
    "border border-emerald-100 bg-white shadow-sm dark:border-[#29473b] dark:bg-[#142b25]";

  const mutedSurface =
    "bg-emerald-50/70 dark:bg-[#19372e]";

  const textMain = "text-slate-900 dark:text-[#f0f8f3]";
  const textMuted = "text-slate-500 dark:text-[#a6c1b3]";
  const divider = "border-emerald-100 dark:border-[#29473b]";

  return (
    <div className="min-h-full bg-[#f1f7f3] pb-12 text-slate-900 transition-colors duration-300 dark:bg-[#10251f] dark:text-[#f0f8f3]">

      {/* NAVIGATION */}
      <div className="sticky top-0 z-40 -mx-3 mb-6 border-b border-emerald-100/80 bg-white/95 backdrop-blur-2xl dark:border-[#29473b] dark:bg-[#142b25]/95 sm:-mx-5 lg:-mx-7">
        <div className="mx-auto flex h-[66px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-7">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-lg shadow-emerald-600/20">
              <Sparkles size={20} />
            </div>

            <div>
              <h1 className={`text-[17px] font-black tracking-tight ${textMain}`}>
                MGB<span className="text-emerald-600">.</span>
              </h1>
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-emerald-700/60 dark:text-emerald-300/70">
                Community
              </p>
            </div>
          </div>

          <div className={`hidden items-center gap-2 rounded-full px-4 py-2 text-xs font-medium sm:flex ${mutedSurface} ${textMuted}`}>
            <Globe2 size={14} className="text-emerald-600 dark:text-emerald-400" />
            Ruang berbagi seluruh tim
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => void loadStatuses(true)}
              disabled={refreshing}
              title="Refresh timeline"
              className="flex h-10 w-10 items-center justify-center rounded-full text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50 dark:text-emerald-300 dark:hover:bg-[#214538]"
            >
              <RefreshCw size={18} className={refreshing ? "animate-spin" : ""} />
            </button>

            <button
              onClick={openComposer}
              className="flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 px-4 text-xs font-extrabold text-white shadow-lg shadow-emerald-600/20 transition hover:-translate-y-0.5"
            >
              <Plus size={16} />
              <span className="hidden sm:inline">Buat Postingan</span>
              <span className="sm:hidden">Buat</span>
            </button>

            <Avatar person={currentUser} size="sm" ring />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl space-y-6">

        {/* INTRO */}
        <section className="relative overflow-hidden rounded-[30px] border border-emerald-800/10 bg-gradient-to-br from-[#07513c] via-[#08775a] to-[#087c85] px-6 py-7 text-white shadow-xl shadow-emerald-950/10 sm:px-9 sm:py-9">
          <div className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-36 left-1/3 h-72 w-72 rounded-full bg-cyan-300/15 blur-3xl" />
          <div className="pointer-events-none absolute right-[25%] top-10 h-32 w-32 rounded-full border border-white/10" />

          <div className="relative flex flex-col justify-between gap-7 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-[10px] font-extrabold tracking-[0.18em] text-emerald-50 backdrop-blur-md">
                <Sparkles size={13} />
                ONE TEAM · ONE COMMUNITY
              </div>

              <h2 className="text-3xl font-black tracking-tight sm:text-4xl lg:text-[42px]">
                Cerita Tim, <span className="text-emerald-200">Satu Ruang.</span>
              </h2>

              <p className="mt-3 max-w-xl text-sm leading-7 text-emerald-50/80 sm:text-[15px]">
                Tempat berbagi momen, pencapaian, cerita,
                dan inspirasi dari seluruh keluarga besar MGB.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  onClick={openComposer}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-extrabold text-emerald-950 shadow-lg transition hover:-translate-y-0.5 hover:bg-emerald-50"
                >
                  <Plus size={18} />
                  Bagikan Cerita
                </button>

                <div className="flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-3 text-xs font-semibold text-white/80 backdrop-blur-md">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />
                  Live community feed
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:min-w-[290px] sm:gap-3">
              {[
                { label: "Postingan", value: statuses.length, icon: Users },
                { label: "Total suka", value: totalLikes, icon: Heart },
                { label: "Komentar", value: totalComments, icon: MessageCircle },
              ].map((item) => {
                const Icon = item.icon;

                return (
                  <div
                    key={item.label}
                    className="rounded-2xl border border-white/10 bg-white/[0.08] p-3.5 backdrop-blur-md sm:p-4"
                  >
                    <Icon size={17} className="mb-3 text-emerald-200" />
                    <p className="text-2xl font-black tabular-nums">{item.value}</p>
                    <p className="mt-1 text-[10px] font-semibold text-white/60 sm:text-xs">
                      {item.label}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ERROR */}
        {error && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-[#422321] dark:text-rose-200">
            <span>{error}</span>
            <button
              onClick={() => setError("")}
              aria-label="Tutup pesan"
              className="rounded-lg p-1 hover:bg-rose-100 dark:hover:bg-rose-900/40"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">

          {/* MAIN FEED */}
          <main className="min-w-0 space-y-5">

            {/* QUICK CREATE */}
            <section className={`rounded-[26px] p-5 ${surface}`}>
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <h3 className={`text-sm font-extrabold ${textMain}`}>
                    Bagikan Momen
                  </h3>
                  <p className={`mt-1 text-[11px] ${textMuted}`}>
                    Cerita kecil, semangat besar.
                  </p>
                </div>

                <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-[9px] font-extrabold tracking-wider text-emerald-700 dark:bg-[#214538] dark:text-emerald-300">
                  COMMUNITY
                </span>
              </div>

              <div className="flex items-center gap-3">
                <Avatar person={currentUser} size="lg" ring />

                <button
                  onClick={openComposer}
                  className="flex min-h-[49px] min-w-0 flex-1 items-center rounded-full border border-emerald-100 px-5 text-left text-sm text-slate-400 transition hover:border-emerald-300 hover:bg-emerald-50/50 dark:border-[#355a49] dark:bg-[#19372e] dark:text-emerald-200/50 dark:hover:border-emerald-600"
                >
                  Apa yang ingin kamu bagikan hari ini?
                </button>

                <button
                  onClick={openComposer}
                  title="Tambah foto"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 transition hover:bg-emerald-100 dark:bg-[#214538] dark:text-emerald-300 dark:hover:bg-[#285743]"
                >
                  <ImagePlus size={19} />
                </button>
              </div>
            </section>

            {/* FEED TITLE */}
            <div className="flex items-center justify-between px-1">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className={`text-lg font-black tracking-tight ${textMain}`}>
                    Timeline Tim
                  </h2>
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                </div>
                <p className={`mt-1 text-[11px] ${textMuted}`}>
                  Aktivitas terbaru komunitas MGB
                </p>
              </div>

              <div className="text-right">
                <span className={`rounded-full border px-3 py-1.5 text-[11px] font-bold ${surface} ${textMuted}`}>
                  {statuses.length} postingan
                </span>
                <p className={`mt-2 flex items-center justify-end gap-1 text-[9px] ${textMuted}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${refreshing ? "animate-pulse bg-amber-400" : "bg-emerald-500"}`} />
                  Auto-sync 3 detik
                </p>
              </div>
            </div>

            {/* LOADING */}
            {loading ? (
              <div className={`flex flex-col items-center justify-center rounded-[26px] py-20 ${surface}`}>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-[#214538] dark:text-emerald-300">
                  <Loader2 size={23} className="animate-spin" />
                </div>
                <p className={`mt-4 text-sm font-bold ${textMain}`}>
                  Menyiapkan timeline...
                </p>
                <p className={`mt-1 text-xs ${textMuted}`}>
                  Mengambil postingan terbaru
                </p>
              </div>
            ) : statuses.length === 0 ? (
              <div className={`overflow-hidden rounded-[26px] border border-dashed border-emerald-200 px-6 py-16 text-center dark:border-[#355a49] ${surface}`}>
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[22px] bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-600/20">
                  <Camera size={27} />
                </div>
                <h3 className={`mt-5 text-lg font-extrabold ${textMain}`}>
                  Timeline masih kosong
                </h3>
                <p className={`mx-auto mt-2 max-w-sm text-sm leading-6 ${textMuted}`}>
                  Belum ada yang membagikan cerita. Jadilah orang pertama
                  yang menghidupkan komunitas MGB.
                </p>
                <button
                  onClick={openComposer}
                  className="mt-6 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-700"
                >
                  <Plus size={17} />
                  Buat Postingan Pertama
                </button>
              </div>
            ) : (
              statuses.map((status) => {
                const postTheme = getTheme(status.theme);
                const commentsOpen = expandedComments.includes(status.id);

                // Tombol hapus hanya untuk pemilik postingan.
                const canDelete =
                  status.isMine &&
                  status.author.id === currentUser?.id;

                return (
                  <article
                    key={status.id}
                    className={`group overflow-hidden rounded-[26px] transition duration-300 hover:shadow-lg hover:shadow-emerald-950/5 dark:hover:shadow-black/10 ${surface}`}
                  >
                    {/* POST HEADER */}
                    <div className="flex items-center gap-3 px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
                      <Avatar person={status.author} size="md" ring />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className={`truncate text-[13px] font-extrabold ${textMain}`}>
                            {status.author.fullname}
                          </h3>

                          {status.author.id === currentUser?.id && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-emerald-700 dark:bg-[#214538] dark:text-emerald-300">
                              <CheckCircle2 size={10} />
                              Anda
                            </span>
                          )}
                        </div>

                        <div className={`mt-1 flex flex-wrap items-center gap-1.5 text-[10px] ${textMuted}`}>
                          <span className="font-semibold">
                            {status.author.outlet?.name || status.author.role || "Tim MGB"}
                          </span>
                          <span>·</span>
                          <Clock3 size={10} />
                          <span>{timeAgo(status.createdAt)}</span>
                          <span>·</span>
                          <Globe2 size={10} />
                        </div>
                      </div>

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => void deleteStatus(status)}
                          disabled={deletingStatus === status.id}
                          title="Hapus postingan"
                          aria-label="Hapus postingan"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 active:scale-90 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                        >
                          {deletingStatus === status.id ? (
                            <Loader2 size={17} className="animate-spin" />
                          ) : (
                            <Trash2 size={17} />
                          )}
                        </button>
                      )}
                    </div>

                    {/* POST TEXT */}
                    {status.content && (
                      <div className="px-4 pb-4 sm:px-5">
                        <p className={`whitespace-pre-wrap break-words text-[13px] leading-7 ${textMain}`}>
                          {status.content}
                        </p>
                      </div>
                    )}

                    {/* POST IMAGE */}
                    {status.imageUrl && (
                      <div className="relative overflow-hidden border-y border-emerald-100 bg-emerald-50/50 dark:border-[#29473b] dark:bg-[#10251f]">
                        <img
                          src={status.imageUrl}
                          alt={`Postingan dari ${status.author.fullname}`}
                          className="mx-auto max-h-[680px] w-full object-contain"
                          loading="lazy"
                        />
                      </div>
                    )}

                    {/* TEXT THEME */}
                    {!status.imageUrl && status.content && (
                      <div className={`mx-4 mb-3 overflow-hidden rounded-2xl bg-gradient-to-br ${postTheme.softClassName} p-4 sm:mx-5`}>
                        <div className={`flex items-center gap-2 text-[10px] font-bold tracking-wider ${textMuted}`}>
                          <Sparkles size={13} />
                          MGB COMMUNITY
                        </div>
                        <div className={`mt-3 h-1 w-12 rounded-full bg-gradient-to-r ${postTheme.className}`} />
                      </div>
                    )}

                    {/* REACTION COUNTS */}
                    <div className="flex items-center justify-between px-5 pb-3 pt-3">
                      <div className="flex items-center gap-2">
                        {status.likeCount > 0 && (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-white shadow-sm">
                            <Heart size={11} fill="currentColor" />
                          </span>
                        )}

                        <span className={`text-[11px] font-medium ${textMuted}`}>
                          {status.likeCount > 0 ? `${status.likeCount} suka` : "Belum ada suka"}
                        </span>
                      </div>

                      <button
                        onClick={() => toggleComments(status.id)}
                        className={`text-[11px] font-medium transition hover:text-emerald-600 dark:hover:text-emerald-300 ${textMuted}`}
                      >
                        {status.commentCount} komentar
                      </button>
                    </div>

                    <div className={`mx-4 border-t sm:mx-5 ${divider}`} />

                    {/* ACTIONS */}
                    <div className="grid grid-cols-2 gap-2 px-3 py-2">
                      <button
                        disabled={busyLike === status.id}
                        onClick={() => void toggleLike(status)}
                        className={`flex items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold transition active:scale-[0.98] disabled:opacity-50 ${
                          status.likedByMe
                            ? "bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300"
                            : `${textMuted} hover:bg-emerald-50 dark:hover:bg-[#19372e]`
                        }`}
                      >
                        <Heart
                          size={18}
                          fill={status.likedByMe ? "currentColor" : "none"}
                          className={status.likedByMe ? "animate-pulse" : ""}
                        />
                        {status.likedByMe ? "Disukai" : "Suka"}
                      </button>

                      <button
                        onClick={() => toggleComments(status.id)}
                        className={`flex items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold transition active:scale-[0.98] ${
                          commentsOpen
                            ? "bg-emerald-50 text-emerald-700 dark:bg-[#214538] dark:text-emerald-300"
                            : `${textMuted} hover:bg-emerald-50 dark:hover:bg-[#19372e]`
                        }`}
                      >
                        <MessageCircle size={18} />
                        Komentar
                      </button>
                    </div>

                    {/* COMMENTS */}
                    {commentsOpen && (
                      <div className={`space-y-4 border-t px-4 py-4 sm:px-5 ${divider} bg-emerald-50/50 dark:bg-[#10251f]`}>
                        <div className="flex items-center justify-between">
                          <h4 className={`text-[10px] font-extrabold uppercase tracking-wider ${textMuted}`}>
                            Percakapan
                          </h4>
                          <span className={`text-[10px] ${textMuted}`}>
                            {status.commentCount} komentar
                          </span>
                        </div>

                        {status.comments.map((comment) => (
                          <div key={comment.id} className="flex items-start gap-2.5">
                            <Avatar person={comment.author} size="sm" />

                            <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-emerald-100 bg-white px-3.5 py-2.5 dark:border-[#29473b] dark:bg-[#19372e]">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className={`text-xs font-extrabold ${textMain}`}>
                                  {comment.author.fullname}
                                </p>
                                <p className={`text-[10px] ${textMuted}`}>
                                  {timeAgo(comment.createdAt)}
                                </p>
                              </div>

                              <p className={`mt-1 whitespace-pre-wrap break-words text-[13px] leading-6 ${textMuted}`}>
                                {comment.content}
                              </p>
                            </div>
                          </div>
                        ))}

                        {status.comments.length === 0 && (
                          <div className={`rounded-2xl border border-dashed py-6 text-center ${divider}`}>
                            <MessageCircle size={21} className="mx-auto text-emerald-300 dark:text-emerald-800" />
                            <p className={`mt-2 text-xs font-medium ${textMuted}`}>
                              Belum ada komentar.
                            </p>
                            <p className={`mt-1 text-[11px] ${textMuted}`}>
                              Jadilah yang pertama memulai percakapan.
                            </p>
                          </div>
                        )}

                        {/* COMMENT INPUT */}
                        <form
                          onSubmit={(event) => {
                            event.preventDefault();
                            void sendComment(status);
                          }}
                          className="flex items-center gap-2"
                        >
                          <Avatar person={currentUser} size="sm" />

                          <input
                            value={commentDrafts[status.id] || ""}
                            onChange={(event) =>
                              setCommentDrafts((current) => ({
                                ...current,
                                [status.id]: event.target.value,
                              }))
                            }
                            maxLength={500}
                            placeholder="Tulis komentar..."
                            className="h-11 min-w-0 flex-1 rounded-full border border-emerald-100 bg-white px-4 text-xs text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/10 dark:border-[#355a49] dark:bg-[#19372e] dark:text-white dark:placeholder:text-emerald-200/40 dark:focus:border-emerald-500"
                          />

                          <button
                            type="submit"
                            disabled={!(commentDrafts[status.id] || "").trim() || sendingComment === status.id}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {sendingComment === status.id ? (
                              <Loader2 size={16} className="animate-spin" />
                            ) : (
                              <Send size={16} />
                            )}
                          </button>
                        </form>
                      </div>
                    )}
                  </article>
                );
              })
            )}

            {!loading && statuses.length > 0 && (
              <div className="py-7 text-center">
                <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-[#214538] dark:text-emerald-300">
                  <CheckCircle2 size={17} />
                </div>
                <p className={`text-[11px] font-semibold ${textMuted}`}>
                  Kamu sudah melihat semua postingan.
                </p>
              </div>
            )}
          </main>

          {/* SIDEBAR */}
          <aside className="space-y-5 lg:sticky lg:top-[90px]">

            {/* PROFILE */}
            <section className={`overflow-hidden rounded-[26px] ${surface}`}>
              <div className="relative h-24 overflow-hidden bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-700">
                <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full border border-white/15" />
                <div className="absolute -bottom-12 left-10 h-28 w-28 rounded-full bg-white/10 blur-2xl" />
                <div className="absolute left-5 top-5 text-[9px] font-extrabold tracking-[0.2em] text-white/70">
                  MGB COMMUNITY
                </div>
              </div>

              <div className="px-5 pb-5">
                <div className="flex items-center justify-between pt-4">
                  <Avatar
                    person={currentUser}
                    size="xl"
                    className="border-[3px] border-white dark:border-[#142b25]"
                  />

                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[9px] font-extrabold text-emerald-700 dark:bg-[#214538] dark:text-emerald-300">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                    AKTIF
                  </span>
                </div>

                <div className="mt-3">
                  <h3 className={`text-[15px] font-extrabold ${textMain}`}>
                    {currentUser?.fullname || "Pengguna MGB"}
                  </h3>

                  <p className={`mt-1 text-[11px] ${textMuted}`}>
                    {currentUser?.role || "Member Community"}
                  </p>

                  {currentUser?.outlet?.name && (
                    <p className={`mt-1 text-[10px] ${textMuted}`}>
                      {currentUser.outlet.name}
                    </p>
                  )}
                </div>

                <div className="mt-5 grid grid-cols-2 gap-2">
                  <div className={`rounded-2xl p-3 ${mutedSurface}`}>
                    <p className={`text-xl font-black ${textMain}`}>{myPosts}</p>
                    <p className={`mt-0.5 text-[10px] font-semibold ${textMuted}`}>
                      Postingan saya
                    </p>
                  </div>

                  <div className={`rounded-2xl p-3 ${mutedSurface}`}>
                    <p className={`text-xl font-black ${textMain}`}>
                      {statuses.filter((item) => item.likedByMe).length}
                    </p>
                    <p className={`mt-0.5 text-[10px] font-semibold ${textMuted}`}>
                      Disukai saya
                    </p>
                  </div>
                </div>

                <button
                  onClick={openComposer}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-3 text-xs font-extrabold text-white shadow-md shadow-emerald-600/15 transition hover:-translate-y-0.5 hover:shadow-lg"
                >
                  <Plus size={16} />
                  Buat Postingan
                </button>
              </div>
            </section>

            {/* COMMUNITY STATISTICS */}
            <section className={`rounded-[26px] p-5 ${surface}`}>
              <div className="flex items-center justify-between">
                <h3 className={`text-[13px] font-extrabold ${textMain}`}>
                  Community Insights
                </h3>
                <Sparkles size={16} className="text-emerald-500" />
              </div>

              <p className={`mt-1 text-[10px] ${textMuted}`}>
                Aktivitas komunitas saat ini
              </p>

              <div className="mt-5 space-y-4">
                {[
                  {
                    icon: Camera,
                    label: "Total postingan",
                    value: statuses.length,
                    color: "bg-emerald-50 text-emerald-600 dark:bg-[#214538] dark:text-emerald-300",
                  },
                  {
                    icon: Heart,
                    label: "Total apresiasi",
                    value: totalLikes,
                    color: "bg-rose-50 text-rose-600 dark:bg-[#472d32] dark:text-rose-300",
                  },
                  {
                    icon: MessageCircle,
                    label: "Total percakapan",
                    value: totalComments,
                    color: "bg-sky-50 text-sky-600 dark:bg-[#203c40] dark:text-sky-300",
                  },
                ].map((item) => {
                  const Icon = item.icon;

                  return (
                    <div key={item.label} className="flex items-center gap-3">
                      <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.color}`}>
                        <Icon size={16} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className={`text-[11px] font-semibold ${textMuted}`}>
                          {item.label}
                        </p>
                      </div>

                      <p className={`text-sm font-black tabular-nums ${textMain}`}>
                        {item.value}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* COMMUNITY INFO */}
            <section className={`rounded-[26px] p-5 ${surface}`}>
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md">
                  <Users size={19} />
                </div>

                <div>
                  <h3 className={`text-[13px] font-extrabold ${textMain}`}>
                    Komunitas MGB
                  </h3>
                  <p className={`mt-0.5 text-[9px] font-medium ${textMuted}`}>
                    One team, one community
                  </p>
                </div>
              </div>

              <p className={`mt-4 text-[11px] leading-6 ${textMuted}`}>
                Ruang bersama untuk membagikan kabar tim,
                pencapaian, pengumuman, dokumentasi kegiatan,
                dan informasi antar-outlet maupun kantor pusat.
              </p>

              <div className={`mt-4 space-y-3 border-t pt-4 ${divider}`}>
                {[
                  { icon: Camera, label: "Postingan komunitas" },
                  { icon: Heart, label: "Like dari tim" },
                  { icon: MessageSquare, label: "Diskusi dan komentar" },
                  { icon: Globe2, label: "Terhubung seluruh MGB" },
                ].map((item, index) => {
                  const Icon = item.icon;

                  return (
                    <div key={item.label} className="flex items-center gap-2.5">
                      <div
                        className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                          index === 1
                            ? "bg-rose-50 text-rose-600 dark:bg-[#472d32] dark:text-rose-300"
                            : index === 2
                              ? "bg-sky-50 text-sky-600 dark:bg-[#203c40] dark:text-sky-300"
                              : "bg-emerald-50 text-emerald-600 dark:bg-[#214538] dark:text-emerald-300"
                        }`}
                      >
                        <Icon size={14} />
                      </div>

                      <span className={`text-[11px] font-medium ${textMuted}`}>
                        {item.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* COMMUNITY TIP */}
            <section className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-700 p-5 text-white shadow-lg shadow-emerald-900/10">
              <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10 blur-2xl" />

              <div className="relative">
                <div className="flex items-center gap-2 text-emerald-100">
                  <Sparkles size={16} />
                  <span className="text-[9px] font-extrabold uppercase tracking-[0.18em]">
                    Community tip
                  </span>
                </div>

                <p className="mt-4 text-lg font-extrabold leading-7">
                  Satu kabar baik bisa menjadi semangat untuk seluruh tim.
                </p>

                <p className="mt-2 text-[11px] leading-5 text-white/70">
                  Bagikan hal positif dan jadikan setiap momen berarti.
                </p>

                <button
                  onClick={openComposer}
                  className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2.5 text-[11px] font-bold text-white backdrop-blur-md transition hover:bg-white/25"
                >
                  Bagikan cerita
                  <Send size={13} />
                </button>
              </div>
            </section>

            {/* FOOTER */}
            <div className={`space-y-1 px-2 text-[9px] leading-5 ${textMuted}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span>Tentang</span>
                <span>·</span>
                <span>Komunitas</span>
                <span>·</span>
                <span>Panduan</span>
                <span>·</span>
                <span>Privasi</span>
              </div>
              <p>MGB Community © {new Date().getFullYear()}</p>
              <p className="flex items-center gap-1">
                <RefreshCw size={9} />
                Pembaruan otomatis setiap 3 detik
              </p>
              {lastUpdated && (
                <p>
                  Sinkronisasi terakhir:{" "}
                  {lastUpdated.toLocaleTimeString("id-ID")}
                </p>
              )}
            </div>
          </aside>
        </div>
      </div>

      {/* COMPOSER MODAL */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-md sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              closeComposer();
            }
          }}
        >
          <form
            onSubmit={createStatus}
            className="max-h-[94vh] w-full max-w-[590px] overflow-y-auto rounded-[28px] border border-emerald-100 bg-white shadow-2xl dark:border-[#355a49] dark:bg-[#142b25]"
          >
            {/* MODAL HEADER */}
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-emerald-100 bg-white/95 px-5 py-4 backdrop-blur-xl dark:border-[#29473b] dark:bg-[#142b25]/95 sm:px-6">
              <div>
                <h2 className={`text-lg font-black tracking-tight ${textMain}`}>
                  Buat postingan
                </h2>
                <p className={`mt-0.5 text-[11px] ${textMuted}`}>
                  Bagikan sesuatu kepada komunitas MGB.
                </p>
              </div>

              <button
                type="button"
                onClick={closeComposer}
                disabled={saving}
                aria-label="Tutup"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-40 dark:bg-[#214538] dark:text-emerald-300 dark:hover:bg-[#285743]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-5 p-5 sm:p-6">

              {/* AUTHOR */}
              <div className="flex items-center gap-3">
                <Avatar person={currentUser} size="lg" ring />

                <div className="min-w-0 flex-1">
                  <p className={`truncate text-sm font-extrabold ${textMain}`}>
                    {currentUser?.fullname || "Pengguna"}
                  </p>

                  <div className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:bg-[#214538] dark:text-emerald-300">
                    <Globe2 size={11} />
                    Dibagikan ke seluruh user MGB
                  </div>
                </div>
              </div>

              {/* TEXT INPUT */}
              <div className="overflow-hidden rounded-2xl border border-emerald-100 bg-emerald-50/60 transition focus-within:border-emerald-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-500/5 dark:border-[#355a49] dark:bg-[#19372e] dark:focus-within:bg-[#19372e]">
                <textarea
                  ref={textareaRef}
                  value={content}
                  onChange={(event) => {
                    setContent(event.target.value);
                    if (composerError) setComposerError("");
                  }}
                  maxLength={1500}
                  rows={5}
                  placeholder="Apa yang ingin kamu bagikan hari ini?"
                  className="w-full resize-none bg-transparent p-4 text-[15px] leading-7 text-slate-800 outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-emerald-200/40"
                />

                <div className={`flex items-center justify-between border-t px-4 py-2.5 ${divider}`}>
                  <div className={`flex items-center gap-2 text-[11px] ${textMuted}`}>
                    <Smile size={14} />
                    Ceritakan momenmu
                  </div>

                  <span className={`text-[11px] font-semibold ${content.length >= 1450 ? "text-rose-500" : textMuted}`}>
                    {content.length}/1500
                  </span>
                </div>
              </div>

              {/* THEME SELECTOR */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <span className={`text-xs font-extrabold ${textMain}`}>
                    Gaya postingan
                  </span>
                  <span className={`text-[10px] ${textMuted}`}>
                    Pilih tema warna
                  </span>
                </div>

                <div className="flex flex-wrap gap-3">
                  {THEMES.map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setTheme(item.id)}
                      title={item.label}
                      aria-label={`Pilih tema ${item.label}`}
                      aria-pressed={theme === item.id}
                      className={`relative h-9 w-9 rounded-full bg-gradient-to-br ${item.className} transition hover:scale-110 ${
                        theme === item.id
                          ? "ring-[3px] ring-emerald-500 ring-offset-[3px] dark:ring-offset-[#142b25]"
                          : "opacity-75 hover:opacity-100"
                      }`}
                    >
                      {theme === item.id && (
                        <CheckCircle2
                          size={15}
                          className="absolute inset-0 m-auto text-white drop-shadow"
                        />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* IMAGE UPLOAD */}
              <div className={`overflow-hidden rounded-2xl border ${divider}`}>
                <div className={`flex items-center justify-between border-b px-4 py-3 ${divider}`}>
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-[#214538] dark:text-emerald-300">
                      <ImageIcon size={16} />
                    </div>

                    <div>
                      <p className={`text-xs font-extrabold ${textMain}`}>
                        Foto dan media
                      </p>
                      <p className={`text-[10px] ${textMuted}`}>
                        JPG, PNG, WEBP · Maksimal 8 MB
                      </p>
                    </div>
                  </div>

                  {!photoPreview && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-lg bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-100 dark:bg-[#214538] dark:text-emerald-300 dark:hover:bg-[#285743]"
                    >
                      Tambah foto
                    </button>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhoto}
                  className="hidden"
                />

                {photoPreview ? (
                  <div className="relative bg-emerald-50 dark:bg-[#10251f]">
                    <img
                      src={photoPreview}
                      alt="Pratinjau foto postingan"
                      className="max-h-[330px] w-full object-contain"
                    />

                    <div className="absolute left-3 top-3 rounded-full bg-slate-950/65 px-3 py-1.5 text-[10px] font-bold text-white backdrop-blur">
                      Pratinjau foto
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setPhotoFile(null);
                        if (fileInputRef.current) {
                          fileInputRef.current.value = "";
                        }
                      }}
                      className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/70 text-white transition hover:bg-rose-600"
                      title="Hapus foto"
                      aria-label="Hapus foto"
                    >
                      <X size={17} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full flex-col items-center justify-center px-4 py-8 text-center transition hover:bg-emerald-50 dark:hover:bg-[#19372e]"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-[#214538] dark:text-emerald-300">
                      <ImagePlus size={22} />
                    </div>

                    <p className={`mt-3 text-xs font-bold ${textMain}`}>
                      Klik untuk menambahkan foto
                    </p>
                    <p className={`mt-1 text-[10px] ${textMuted}`}>
                      Pilih foto terbaik untuk postinganmu
                    </p>
                  </button>
                )}
              </div>

              {/* ERROR */}
              {composerError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-700 dark:border-rose-800 dark:bg-[#422321] dark:text-rose-200">
                  <X size={15} className="mt-0.5 shrink-0" />
                  {composerError}
                </div>
              )}

              {/* FOOTER */}
              <div className={`flex flex-col-reverse gap-2 border-t pt-4 dark:border-[#29473b] sm:flex-row sm:justify-end ${divider}`}>
                <button
                  type="button"
                  onClick={closeComposer}
                  disabled={saving}
                  className={`rounded-xl border px-5 py-3 text-sm font-bold transition hover:bg-emerald-50 disabled:opacity-50 dark:hover:bg-[#19372e] ${divider} ${textMuted}`}
                >
                  Batal
                </button>

                <button
                  type="submit"
                  disabled={saving || (!content.trim() && !photoFile)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-emerald-600/20 transition hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <Loader2 size={17} className="animate-spin" />
                      Menerbitkan...
                    </>
                  ) : (
                    <>
                      <Send size={16} />
                      Bagikan Postingan
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
