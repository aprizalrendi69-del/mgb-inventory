
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Activity,
  ArrowUpRight,
  Bookmark,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Heart,
  Home,
  ImagePlus,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";

/* =========================================================
   MGB CORPORATE COMMUNITY
   Premium Social Experience
   Forest Green / Emerald / Warm Grey / Gold
   Automatic browser color scheme
========================================================= */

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
  likedUsers?: Person[];
};

type ThemeItem = {
  id: string;
  label: string;
  className: string;
  preview: string;
};

const THEMES: ThemeItem[] = [
  {
    id: "emerald",
    label: "Emerald",
    className: "from-emerald-500 via-teal-500 to-green-700",
    preview: "bg-gradient-to-br from-emerald-500 to-green-700",
  },
  {
    id: "violet",
    label: "Violet",
    className: "from-violet-600 via-purple-600 to-fuchsia-600",
    preview: "bg-gradient-to-br from-violet-600 to-fuchsia-600",
  },
  {
    id: "sunset",
    label: "Sunset",
    className: "from-orange-500 via-rose-500 to-pink-600",
    preview: "bg-gradient-to-br from-orange-500 to-pink-600",
  },
  {
    id: "ocean",
    label: "Ocean",
    className: "from-sky-500 via-blue-600 to-indigo-700",
    preview: "bg-gradient-to-br from-sky-500 to-indigo-700",
  },
  {
    id: "rose",
    label: "Rose",
    className: "from-rose-500 via-pink-500 to-red-600",
    preview: "bg-gradient-to-br from-rose-500 to-red-600",
  },
  {
    id: "midnight",
    label: "Forest",
    className: "from-[var(--erp-tone-2b2033)] via-[var(--erp-tone-1d1623)] to-[var(--erp-tone-0e0b11)]",
    preview: "bg-gradient-to-br from-[var(--erp-tone-2b2033)] to-[var(--erp-tone-0e0b11)]",
  },
];

const UI = {
  light: {
    page: "bg-[#f5f7f4] text-[var(--erp-arb-2b2431)]",
    surface: "border-[#e8ede7] bg-card",
    muted: "text-[#849489]",
    subtle: "bg-[#f5f8f5]",
    hover: "hover:bg-[#eef4ef]",
    border: "border-[#e8ede7]",
    accent: "text-[var(--erp-arb-523c63)]",
    accentBg: "bg-[var(--erp-tone-523c63)]",
    input: "bg-[#f3f6f2]",
    card: "shadow-[0_5px_25px_rgba(25,65,40,0.035)]",
    divider: "border-[#edf0eb]",
    soft: "bg-[#edf5ee]",
  },
  dark: {
    page: "bg-[var(--erp-tone-100c13)] text-[#e9f1eb]",
    surface: "border-[var(--erp-tone-312a37)] bg-[var(--erp-tone-1c1620)]",
    muted: "text-[#8a9b8e]",
    subtle: "bg-[var(--erp-tone-231c28)]",
    hover: "hover:bg-[var(--erp-tone-2d2633)]",
    border: "border-[var(--erp-tone-312a37)]",
    accent: "text-[#70d49a]",
    accentBg: "bg-[var(--erp-tone-553f66)]",
    input: "bg-[var(--erp-tone-231c28)]",
    card: "shadow-[0_8px_30px_rgba(0,0,0,0.12)]",
    divider: "border-[var(--erp-tone-312a37)]",
    soft: "bg-[var(--erp-tone-2c2433)]",
  },
};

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

function formatNumber(value: number) {
  return Number(value || 0).toLocaleString("id-ID");
}

/* =========================================================
   AVATAR
========================================================= */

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
    xs: "h-7 w-7 text-[9px]",
    sm: "h-9 w-9 text-[10px]",
    md: "h-11 w-11 text-xs",
    lg: "h-[62px] w-[62px] text-sm",
    xl: "h-[76px] w-[76px] text-base",
  }[size];

  return (
    <div
      className={`relative shrink-0 rounded-full ${
        ring
          ? "bg-gradient-to-tr from-[#d6a94d] via-[#e6bd6a] to-[var(--erp-tone-7e4174)] p-[2.5px]"
          : "bg-[#e5f0e7] dark:bg-[var(--erp-tone-392e42)]"
      } ${dimensions} ${className}`}
    >
      <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-[2px] border-white bg-[#e8f2e9] font-bold text-[var(--erp-arb-483557)] dark:border-[var(--erp-tone-1c1620)] dark:bg-[var(--erp-tone-392e42)] dark:text-[var(--erp-arb-d4ced8)]">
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

/* =========================================================
   REUSABLE COMPONENTS
========================================================= */

function IconButton({
  children,
  onClick,
  title,
  active = false,
  className = "",
  disabled = false,
}: {
  children: ReactNode;
  onClick?: () => void;
  title?: string;
  active?: boolean;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-all duration-200 active:scale-90 disabled:opacity-40 ${
        active
          ? "bg-[#e7f2e9] text-[var(--erp-arb-523c63)] dark:bg-[var(--erp-tone-35293e)] dark:text-[#75d69c]"
          : "text-[#829187] hover:bg-[#edf4ee] hover:text-[var(--erp-arb-523c63)] dark:text-[#9aafa0] dark:hover:bg-[var(--erp-tone-322a39)] dark:hover:text-[#80dda3]"
      } ${className}`}
    >
      {children}
    </button>
  );
}

function SectionHeading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex items-center justify-between gap-3">
      <div>
        <h2 className="text-[15px] font-extrabold tracking-tight">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-1 text-[11px] text-[#89988d]">{subtitle}</p>
        )}
      </div>
      {action}
    </div>
  );
}

/* =========================================================
   MAIN PAGE
========================================================= */

export default function StatusPage() {
  const [statuses, setStatuses] = useState<StatusItem[]>([]);
  const [currentUser, setCurrentUser] = useState<Person | null>(null);

  // Theme mengikuti sistem operasi/browser secara otomatis.
  const [darkMode, setDarkMode] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [storyIndex, setStoryIndex] = useState<number | null>(null);
  const [likesFor, setLikesFor] = useState<StatusItem | null>(null);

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

  const [commentDrafts, setCommentDrafts] = useState<
    Record<number, string>
  >({});
  const [expandedComments, setExpandedComments] = useState<number[]>([]);

  const [error, setError] = useState("");
  const [composerError, setComposerError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const requestInFlight = useRef(false);
  const mountedRef = useRef(true);
  const deletedStatusIdsRef = useRef<Set<number>>(new Set());

  const t = darkMode ? UI.dark : UI.light;

  /* -------------------------------------------------------
     AUTOMATIC SYSTEM THEME
  ------------------------------------------------------- */

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setDarkMode(root.dataset.theme === "dark");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  /* -------------------------------------------------------
     LOAD DATA
  ------------------------------------------------------- */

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
          (item: StatusItem) =>
            !deletedStatusIdsRef.current.has(item.id)
        )
      );

      setLastUpdated(new Date());
      setError("");
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error
            ? err.message
            : "Gagal memuat postingan."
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
    }, 10000);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void loadStatuses(true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      mountedRef.current = false;
      window.clearInterval(interval);
      document.removeEventListener(
        "visibilitychange",
        handleVisibility
      );
    };
  }, [loadStatuses]);

  /* -------------------------------------------------------
     PHOTO PREVIEW
  ------------------------------------------------------- */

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

  /* -------------------------------------------------------
     COMPOSER
  ------------------------------------------------------- */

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

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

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
      setComposerError(
        "Tulis sesuatu atau tambahkan foto terlebih dahulu."
      );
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
          throw new Error(
            uploadData.message || "Foto gagal diunggah."
          );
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
        throw new Error(
          data.message || "Postingan gagal dibuat."
        );
      }

      setComposerOpen(false);
      resetComposer();
      await loadStatuses(true);
    } catch (err) {
      setComposerError(
        err instanceof Error
          ? err.message
          : "Postingan gagal dibuat."
      );
    } finally {
      setSaving(false);
    }
  };

  /* -------------------------------------------------------
     LIKE
  ------------------------------------------------------- */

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
      const response = await fetch(
        `/api/status/${status.id}/like`,
        {
          method: "POST",
          credentials: "include",
        }
      );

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

      setError(
        err instanceof Error ? err.message : "Like gagal."
      );
    } finally {
      setBusyLike(null);
    }
  };

  /* -------------------------------------------------------
     COMMENTS
  ------------------------------------------------------- */

  const sendComment = async (status: StatusItem) => {
    const text = (commentDrafts[status.id] || "").trim();

    if (
      !text ||
      text.length > 500 ||
      sendingComment === status.id
    ) {
      return;
    }

    setSendingComment(status.id);

    try {
      const response = await fetch(
        `/api/status/${status.id}/comments`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ content: text }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success || !data.comment) {
        throw new Error(
          data.message || "Komentar gagal dikirim."
        );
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
        current.includes(status.id)
          ? current
          : [...current, status.id]
      );

      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Komentar gagal dikirim."
      );
    } finally {
      setSendingComment(null);
    }
  };

  const toggleComments = (statusId: number) => {
    setExpandedComments((current) =>
      current.includes(statusId)
        ? current.filter((id) => id !== statusId)
        : [...current, statusId]
    );
  };

  /* -------------------------------------------------------
     DELETE
  ------------------------------------------------------- */

  const deleteStatus = async (status: StatusItem) => {
    if (deletingStatus === status.id) return;

    if (
      !status.isMine ||
      status.author.id !== currentUser?.id
    ) {
      return;
    }

    const statusId = status.id;

    const confirmed = window.confirm(
      "Apakah Anda yakin ingin menghapus postingan ini?"
    );

    if (!confirmed) return;

    setDeletingStatus(statusId);
    setError("");

    deletedStatusIdsRef.current.add(statusId);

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
      const response = await fetch(
        `/api/status?id=${statusId}`,
        {
          method: "DELETE",
          credentials: "include",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Postingan gagal dihapus."
        );
      }

      setError("");
    } catch (err) {
      deletedStatusIdsRef.current.delete(statusId);

      setError(
        err instanceof Error
          ? err.message
          : "Postingan gagal dihapus."
      );

      void loadStatuses(true);
    } finally {
      setDeletingStatus(null);
    }
  };

  /* -------------------------------------------------------
     DERIVED DATA
  ------------------------------------------------------- */

  const stories = useMemo(() => {
    return statuses.reduce<StatusItem[]>((items, item) => {
      if (
        !items.some(
          (entry) => entry.author.id === item.author.id
        )
      ) {
        items.push(item);
      }

      return items;
    }, []);
  }, [statuses]);

  const activeStory =
    storyIndex === null ? null : stories[storyIndex] || null;

  const filteredStatuses = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    if (!query) return statuses;

    return statuses.filter((status) => {
      return (
        status.content.toLowerCase().includes(query) ||
        status.author.fullname.toLowerCase().includes(query) ||
        status.author.username.toLowerCase().includes(query) ||
        (status.author.outlet?.name || "")
          .toLowerCase()
          .includes(query)
      );
    });
  }, [statuses, searchQuery]);

  const otherMembers = stories.filter(
    (story) => story.author.id !== currentUser?.id
  );

  const totalLikes = statuses.reduce(
    (total, item) => total + item.likeCount,
    0
  );

  const goTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div
      className={`min-h-screen w-full overflow-x-hidden pb-20 transition-colors duration-300 lg:pb-0 ${t.page}`}
    >
      {/* =====================================================
          TOP NAVIGATION — NO LEFT SIDEBAR
      ===================================================== */}

      <header
        className={`sticky top-0 z-50 border-b backdrop-blur-2xl ${t.border} ${
          darkMode ? "bg-[var(--erp-tone-17121b)]/95" : "bg-white/95"
        }`}
      >
        <div className="mx-auto flex h-[76px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-7 lg:px-10">
          {/* Brand */}

          <button
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="flex shrink-0 items-center gap-3 text-left"
          >
            <div className="relative grid h-11 w-11 place-items-center overflow-hidden rounded-[15px] bg-gradient-to-br from-[var(--erp-tone-7c3c72)] via-[var(--erp-tone-4f3a5f)] to-[var(--erp-tone-291e32)] text-white shadow-lg shadow-emerald-950/15">
              <div className="absolute -right-3 -top-3 h-8 w-8 rounded-full border border-white/20" />
              <Sparkles size={21} strokeWidth={1.8} />
            </div>

            <div>
              <p className="text-[19px] font-black leading-none tracking-tight">
                MGB
              </p>
              <p className="mt-1 text-[8px] font-bold tracking-[0.28em] text-[#8b9a8e]">
                CORPORATE COMMUNITY
              </p>
            </div>
          </button>

          {/* Desktop Navigation */}

          <nav className="hidden items-center gap-1 xl:flex">
            {[
              { label: "Beranda", icon: Home, target: "top" },
              { label: "Stories", icon: Compass, target: "community-stories" },
              { label: "Community", icon: Users, target: "community-feed" },
              { label: "Aktivitas", icon: Activity, target: "community-feed" },
            ].map((item, index) => {
              const Icon = item.icon;

              return (
                <button
                  key={item.label}
                  onClick={() =>
                    item.target === "top"
                      ? window.scrollTo({ top: 0, behavior: "smooth" })
                      : goTo(item.target)
                  }
                  className={`flex h-10 items-center gap-2 rounded-xl px-4 text-[12px] font-semibold transition ${
                    index === 0
                      ? "bg-[#eaf3eb] text-[var(--erp-arb-543e65)] dark:bg-[var(--erp-tone-35293e)] dark:text-[#8cdaa6]"
                      : "text-[#829187] hover:bg-[#f0f5f0] hover:text-[var(--erp-arb-543e65)] dark:hover:bg-[var(--erp-tone-2b2431)]"
                  }`}
                >
                  <Icon size={16} />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Search */}

          <div className="hidden max-w-[320px] flex-1 lg:block">
            <div
              className={`flex h-10 items-center gap-3 rounded-xl border border-transparent px-4 transition focus-within:border-[#8cba99] ${t.input}`}
            >
              <Search size={17} className="shrink-0 text-[#91a096]" />
              <input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Cari postingan, anggota, outlet..."
                className="w-full bg-transparent text-[12px] outline-none placeholder:text-[#91a096]"
              />

              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="text-[#8a9c8f]"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          {/* Actions */}

          <div className="flex shrink-0 items-center gap-2">
            <IconButton
              title="Muat ulang"
              onClick={() => void loadStatuses(true)}
              className="hidden sm:grid"
            >
              <RefreshCw
                size={18}
                className={refreshing ? "animate-spin" : ""}
              />
            </IconButton>

            <button
              onClick={openComposer}
              className="flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[var(--erp-tone-553f66)] to-[var(--erp-tone-443252)] px-4 text-[11px] font-bold text-white shadow-lg shadow-emerald-950/10 transition hover:brightness-110 active:scale-95 sm:px-5"
            >
              <Plus size={17} />
              <span className="hidden sm:inline">Buat postingan</span>
              <span className="sm:hidden">Buat</span>
            </button>

            <div className="hidden sm:block">
              <Avatar person={currentUser} size="sm" />
            </div>
          </div>
        </div>
      </header>

      {/* =====================================================
          MAIN LAYOUT
      ===================================================== */}

      <main
        id="top"
        className="mx-auto grid w-full max-w-[1440px] grid-cols-1 gap-8 px-0 pb-10 pt-6 sm:px-5 sm:pt-8 lg:px-9 2xl:grid-cols-[minmax(0,790px)_minmax(280px,320px)] 2xl:gap-10 2xl:px-12"
      >
        {/* =================================================
            FEED COLUMN
        ================================================= */}

        <div className="mx-auto min-w-0 w-full max-w-[790px]">
          {/* Mobile Search */}

          <div className="mb-5 px-4 lg:hidden">
            <div
              className={`flex h-11 items-center gap-3 rounded-xl px-4 ${t.input}`}
            >
              <Search size={17} className="text-[#8a9c8f]" />
              <input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Cari di MGB Community..."
                className="w-full bg-transparent text-sm outline-none placeholder:text-[#91a096]"
              />

              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="text-[#8a9c8f]"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          {/* Error */}

          {error && (
            <div className="mx-4 mb-5 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200 sm:mx-0">
              <span>{error}</span>
              <button
                onClick={() => setError("")}
                className="shrink-0"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* =================================================
              HERO BANNER
          ================================================= */}

          <section className="relative mx-3 mb-7 min-h-[270px] overflow-hidden rounded-[27px] bg-gradient-to-br from-[var(--erp-tone-281e30)] via-[var(--erp-tone-423150)] to-[var(--erp-tone-7c3c72)] p-6 text-white shadow-[0_18px_50px_rgba(18,65,40,0.16)] sm:mx-0 sm:min-h-[290px] sm:p-9">
            {/* Decorative elements */}

            <div className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full border-[1px] border-white/10" />
            <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full border-[1px] border-white/10" />
            <div className="pointer-events-none absolute -bottom-36 right-24 h-80 w-80 rounded-full bg-emerald-300/10 blur-3xl" />

            <div className="pointer-events-none absolute bottom-0 right-0 hidden h-full w-[42%] items-center justify-center sm:flex">
              <div className="relative grid h-48 w-48 place-items-center rounded-[55px] border border-white/15 bg-white/[0.06] shadow-2xl backdrop-blur-xl">
                <div className="absolute inset-4 rounded-[40px] border border-white/10" />
                <div className="absolute inset-8 rounded-[30px] border border-white/10" />
                <Sparkles
                  size={76}
                  strokeWidth={0.8}
                  className="text-[#d5bd7d]"
                />
                <div className="absolute -right-5 top-7 h-10 w-10 rounded-2xl border border-white/15 bg-white/10 backdrop-blur-xl" />
                <div className="absolute -bottom-4 left-1 h-8 w-8 rounded-full bg-[#d8b66b]/80 shadow-lg" />
              </div>
            </div>

            <div className="relative z-10 max-w-[480px]">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[9px] font-bold tracking-[0.16em] text-[#e5d5a8] backdrop-blur-md">
                <span className="h-1.5 w-1.5 rounded-full bg-[#e2c477]" />
                MGB PEOPLE & CULTURE
              </div>

              <h1 className="text-[29px] font-black leading-[1.15] tracking-tight sm:text-[39px]">
                One family.
                <br />
                <span className="text-[#d7c28b]">
                  One community.
                </span>
              </h1>

              <p className="mt-3 max-w-[370px] text-[11px] leading-6 text-white/75 sm:text-[13px]">
                Ruang untuk terhubung, berbagi cerita, memberikan apresiasi,
                dan tumbuh bersama seluruh keluarga besar MGB.
              </p>

              <button
                onClick={openComposer}
                className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-[#e5d19b] px-5 text-[11px] font-extrabold text-[#29452f] shadow-lg transition hover:bg-[#f0dfb1] active:scale-95"
              >
                <Plus size={17} />
                Bagikan cerita
                <ArrowUpRight size={15} />
              </button>
            </div>

            <div className="absolute bottom-5 right-6 hidden items-center gap-2 text-[9px] font-bold tracking-[0.18em] text-white/45 sm:flex">
              <span className="h-px w-7 bg-white/30" />
              GROW TOGETHER
            </div>
          </section>

          {/* =================================================
              STORIES
          ================================================= */}

          <section
            id="community-stories"
            className={`mx-3 mb-6 rounded-[23px] border p-5 sm:mx-0 sm:p-6 ${t.surface} ${t.card}`}
          >
            <SectionHeading
              title="Stories"
              subtitle="Momen terbaru dari keluarga besar MGB"
              action={
                <span className="rounded-full bg-[#edf5ee] px-3 py-1.5 text-[9px] font-bold text-[#7C4072] dark:bg-[var(--erp-tone-35293e)] dark:text-[#9ae0b1]">
                  {stories.length} anggota
                </span>
              }
            />

            <div className="flex gap-5 overflow-x-auto pb-2 pt-1 [scrollbar-width:thin]">
              {/* Add Story */}

              <button
                onClick={openComposer}
                className="group flex w-[76px] shrink-0 flex-col items-center gap-2"
              >
                <div className="relative rounded-full border-2 border-dashed border-[#b8cbbd] p-[3px] transition group-hover:border-[var(--erp-tone-7c3b71)] dark:border-[var(--erp-tone-574c5f)]">
                  <Avatar person={currentUser} size="lg" />

                  <span className="absolute bottom-0 right-0 grid h-6 w-6 place-items-center rounded-full border-[2px] border-white bg-[var(--erp-tone-564068)] text-white shadow-md dark:border-[var(--erp-tone-1c1620)]">
                    <Plus size={13} />
                  </span>
                </div>

                <span className="max-w-full truncate text-[10px] font-bold">
                  Cerita Anda
                </span>
              </button>

              {stories.map((story, index) => (
                <button
                  key={story.id}
                  onClick={() => setStoryIndex(index)}
                  className="group flex w-[76px] shrink-0 flex-col items-center gap-2"
                >
                  <div className="rounded-full bg-gradient-to-tr from-[#d6a94d] via-[#e6bd6a] to-[var(--erp-tone-7e4174)] p-[2.5px] transition duration-300 group-hover:scale-105">
                    <div className="rounded-full border-[3px] border-white bg-card p-[1px] dark:border-[var(--erp-tone-1c1620)] dark:bg-[var(--erp-tone-1c1620)]">
                      <Avatar person={story.author} size="lg" />
                    </div>
                  </div>

                  <span className="max-w-full truncate text-[10px] font-semibold">
                    {story.author.id === currentUser?.id
                      ? "Cerita Anda"
                      : story.author.fullname.split(" ")[0]}
                  </span>
                </button>
              ))}

              {!loading && stories.length === 0 && (
                <p className="self-center py-5 text-xs text-[#87978b]">
                  Belum ada cerita. Jadilah yang pertama!
                </p>
              )}
            </div>
          </section>

          {/* =================================================
              QUICK COMPOSER
          ================================================= */}

          <section
            className={`mx-3 mb-8 rounded-[23px] border p-4 sm:mx-0 sm:p-5 ${t.surface} ${t.card}`}
          >
            <div className="flex items-center gap-3">
              <Avatar person={currentUser} size="md" />

              <button
                onClick={openComposer}
                className={`flex h-12 min-w-0 flex-1 items-center rounded-xl px-4 text-left text-xs transition hover:ring-1 hover:ring-[#8bc5a0] sm:text-sm ${t.input} ${t.muted}`}
              >
                Apa yang ingin kamu bagikan hari ini?
              </button>

              <IconButton
                onClick={openComposer}
                title="Tambahkan foto"
                className="hidden sm:grid"
              >
                <ImagePlus size={21} />
              </IconButton>
            </div>

            <div className={`mt-4 flex items-center gap-2 border-t pt-3 ${t.divider}`}>
              <button
                onClick={openComposer}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-[10px] font-bold text-[#7c9282] transition hover:bg-[#edf5ee] hover:text-[var(--erp-arb-543e66)] dark:hover:bg-[var(--erp-tone-2b2431)] sm:text-[11px]"
              >
                <ImagePlus size={17} />
                Foto
              </button>

              <div className={`h-5 w-px ${t.border} border-l`} />

              <button
                onClick={openComposer}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-[10px] font-bold text-[#7c9282] transition hover:bg-[#edf5ee] hover:text-[var(--erp-arb-543e66)] dark:hover:bg-[var(--erp-tone-2b2431)] sm:text-[11px]"
              >
                <Sparkles size={17} />
                Cerita
              </button>

              <div className={`h-5 w-px ${t.border} border-l`} />

              <button
                onClick={openComposer}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-[10px] font-bold text-[#7c9282] transition hover:bg-[#edf5ee] hover:text-[var(--erp-arb-543e66)] dark:hover:bg-[var(--erp-tone-2b2431)] sm:text-[11px]"
              >
                <Users size={17} />
                Komunitas
              </button>
            </div>
          </section>

          {/* =================================================
              FEED HEADER
          ================================================= */}

          <div
            id="community-feed"
            className="mb-5 flex scroll-mt-24 items-center justify-between px-4 sm:px-1"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="h-5 w-1 rounded-full bg-[var(--erp-tone-7c3c72)]" />
                <h2 className="text-[19px] font-black tracking-tight">
                  Community Feed
                </h2>
              </div>

              <p className="mt-1.5 pl-3 text-[10px] text-[#87978b]">
                Cerita dan aktivitas terbaru dari seluruh tim MGB
              </p>
            </div>

            <button
              onClick={() => void loadStatuses(true)}
              className="flex items-center gap-2 rounded-xl border border-[#e5ebe5] px-3 py-2.5 text-[10px] font-bold text-[#7E3C73] transition hover:bg-[#e9f3eb] dark:border-[var(--erp-tone-312a37)] dark:hover:bg-[var(--erp-tone-2b2431)]"
            >
              <RefreshCw
                size={13}
                className={refreshing ? "animate-spin" : ""}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>

          {/* =================================================
              LOADING
          ================================================= */}

          {loading ? (
            <div
              className={`mx-3 flex min-h-[300px] flex-col items-center justify-center rounded-[23px] border sm:mx-0 ${t.surface}`}
            >
              <div className="grid h-14 w-14 place-items-center rounded-2xl bg-[#e9f4eb] dark:bg-[var(--erp-tone-35293e)]">
                <Loader2
                  size={26}
                  className="animate-spin text-[var(--erp-arb-7a3b70)]"
                />
              </div>

              <p className="mt-4 text-sm font-bold">
                Menyiapkan community...
              </p>

              <p className="mt-1 text-xs text-[#87978b]">
                Memuat cerita terbaru dari tim MGB
              </p>
            </div>
          ) : filteredStatuses.length === 0 ? (
            <div
              className={`mx-3 rounded-[23px] border px-6 py-20 text-center sm:mx-0 ${t.surface}`}
            >
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-[22px] bg-[#e9f4eb] text-[var(--erp-arb-7e3e74)] dark:bg-[var(--erp-tone-35293e)] dark:text-[#91d9a7]">
                {searchQuery ? (
                  <Search size={29} />
                ) : (
                  <Camera size={29} />
                )}
              </div>

              <h3 className="mt-5 text-base font-extrabold">
                {searchQuery
                  ? "Tidak ada hasil ditemukan"
                  : "Belum ada postingan"}
              </h3>

              <p className="mx-auto mt-2 max-w-[290px] text-xs leading-6 text-[#87978b]">
                {searchQuery
                  ? "Coba gunakan kata kunci lain untuk mencari postingan."
                  : "Jadilah anggota pertama yang membagikan cerita di MGB Community."}
              </p>

              <button
                onClick={() =>
                  searchQuery ? setSearchQuery("") : openComposer()
                }
                className="mt-5 rounded-xl bg-[var(--erp-tone-543e66)] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[var(--erp-tone-453353)]"
              >
                {searchQuery ? "Hapus pencarian" : "Buat postingan"}
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {filteredStatuses.map((status) => {
                const commentsOpen = expandedComments.includes(
                  status.id
                );

                const canDelete =
                  status.isMine &&
                  status.author.id === currentUser?.id;

                return (
                  <article
                    key={status.id}
                    className={`group overflow-hidden rounded-none border-y transition-all duration-300 sm:rounded-[23px] sm:border ${t.surface} ${t.card}`}
                  >
                    {/* POST HEADER */}

                    <div className="flex items-center gap-3 px-4 py-4 sm:px-5">
                      <Avatar person={status.author} size="md" ring />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-[13px] font-extrabold">
                            {status.author.fullname}
                          </p>

                          {status.author.id === currentUser?.id && (
                            <span className="rounded-full bg-[#e9f4eb] px-2 py-0.5 text-[9px] font-bold text-[var(--erp-arb-7a3b70)] dark:bg-[var(--erp-tone-35293e)] dark:text-[#91d9a7]">
                              Anda
                            </span>
                          )}
                        </div>

                        <p className="mt-1 truncate text-[10px] text-[#87978b]">
                          {status.author.outlet?.name ||
                            status.author.role ||
                            "Tim MGB"}
                          <span className="mx-1.5">·</span>
                          {timeAgo(status.createdAt)}
                        </p>
                      </div>

                      {canDelete && (
                        <button
                          onClick={() => void deleteStatus(status)}
                          disabled={deletingStatus === status.id}
                          title="Hapus postingan"
                          className="grid h-9 w-9 place-items-center rounded-full text-[#829489] transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                        >
                          {deletingStatus === status.id ? (
                            <Loader2
                              size={17}
                              className="animate-spin"
                            />
                          ) : (
                            <MoreHorizontal size={21} />
                          )}
                        </button>
                      )}
                    </div>

                    {/* POST CONTENT */}

                    {status.content && (
                      <div className="px-4 pb-4 sm:px-5">
                        <p className="whitespace-pre-wrap break-words text-[13px] leading-[1.9] sm:text-sm">
                          {status.content}
                        </p>
                      </div>
                    )}

                    {/* POST IMAGE */}

                    {status.imageUrl ? (
                      <div className="relative overflow-hidden bg-[#edf1ed] dark:bg-[var(--erp-tone-110d14)]">
                        <img
                          src={status.imageUrl}
                          alt={`Postingan ${status.author.fullname}`}
                          loading="lazy"
                          className="mx-auto max-h-[750px] w-full object-contain transition duration-500 group-hover:scale-[1.005]"
                        />
                      </div>
                    ) : status.content ? (
                      <div
                        className={`mx-3 mb-3 flex min-h-[300px] items-center justify-center overflow-hidden rounded-[20px] bg-gradient-to-br ${getTheme(status.theme).className} p-8 text-center text-white sm:min-h-[360px]`}
                      >
                        <div className="max-w-[500px]">
                          <Sparkles
                            size={24}
                            className="mx-auto mb-5 opacity-70"
                          />

                          <p className="whitespace-pre-wrap break-words text-xl font-extrabold leading-relaxed sm:text-[27px]">
                            {status.content}
                          </p>

                          <p className="mt-7 text-[9px] font-bold tracking-[0.3em] opacity-60">
                            MGB COMMUNITY
                          </p>
                        </div>
                      </div>
                    ) : null}

                    {/* ACTIONS */}

                    <div className="flex items-center justify-between px-4 pt-3 sm:px-5">
                      <div className="flex items-center gap-1">
                        <button
                          disabled={busyLike === status.id}
                          onClick={() => void toggleLike(status)}
                          aria-label="Suka"
                          className={`flex h-10 items-center gap-2 rounded-xl px-2 transition active:scale-90 ${
                            status.likedByMe
                              ? "text-rose-500"
                              : "text-[var(--erp-arb-7f717d)] hover:bg-[#f0f5f0] hover:text-rose-500 dark:hover:bg-[var(--erp-tone-2b2431)]"
                          }`}
                        >
                          <Heart
                            size={23}
                            fill={
                              status.likedByMe
                                ? "currentColor"
                                : "none"
                            }
                            strokeWidth={1.9}
                          />
                        </button>

                        <button
                          onClick={() => toggleComments(status.id)}
                          aria-label="Komentar"
                          className="flex h-10 items-center gap-2 rounded-xl px-2 text-[var(--erp-arb-7f717d)] transition hover:bg-[#f0f5f0] hover:text-[var(--erp-arb-543e66)] dark:hover:bg-[var(--erp-tone-2b2431)]"
                        >
                          <MessageCircle
                            size={22}
                            strokeWidth={1.9}
                          />
                        </button>

                        <button
                          onClick={() => toggleComments(status.id)}
                          aria-label="Kirim komentar"
                          className="flex h-10 items-center gap-2 rounded-xl px-2 text-[var(--erp-arb-7f717d)] transition hover:bg-[#f0f5f0] hover:text-[var(--erp-arb-543e66)] dark:hover:bg-[var(--erp-tone-2b2431)]"
                        >
                          <Send size={20} strokeWidth={1.9} />
                        </button>
                      </div>

                      <button
                        type="button"
                        title="Simpan"
                        aria-label="Simpan"
                        className="grid h-10 w-10 place-items-center rounded-xl text-[var(--erp-arb-7f717d)] transition hover:bg-[#f0f5f0] hover:text-[var(--erp-arb-543e66)] dark:hover:bg-[var(--erp-tone-2b2431)]"
                      >
                        <Bookmark
                          size={21}
                          strokeWidth={1.9}
                        />
                      </button>
                    </div>

                    {/* ENGAGEMENT */}

                    <div className="px-5 pb-4 pt-1">
                      <button
                        onClick={() => setLikesFor(status)}
                        className="text-[12px] font-extrabold transition hover:text-[var(--erp-arb-7a3b70)]"
                      >
                        {formatNumber(status.likeCount)} suka
                      </button>

                      {status.content && (
                        <p className="mt-2 line-clamp-2 text-[12px] leading-6">
                          <span className="mr-2 font-extrabold">
                            {status.author.fullname}
                          </span>
                          {status.content}
                        </p>
                      )}

                      {status.commentCount > 0 && (
                        <button
                          onClick={() => toggleComments(status.id)}
                          className="mt-2 text-[11px] text-[#87978b] transition hover:text-[var(--erp-arb-7a3b70)]"
                        >
                          {commentsOpen
                            ? "Sembunyikan komentar"
                            : `Lihat semua ${status.commentCount} komentar`}
                        </button>
                      )}

                      <p className="mt-2 text-[9px] font-semibold uppercase tracking-[0.15em] text-[#9aa99e]">
                        {new Date(
                          status.createdAt
                        ).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                      </p>
                    </div>

                    {/* COMMENTS */}

                    {commentsOpen && (
                      <div
                        className={`border-t ${t.divider} px-4 py-5 sm:px-5`}
                        style={{
                          background: darkMode
                            ? "#17121B"
                            : "#fafcf9",
                        }}
                      >
                        <div className="mb-4 flex items-center justify-between">
                          <h4 className="text-xs font-extrabold">
                            Percakapan
                          </h4>

                          <span className="text-[10px] text-[#87978b]">
                            {status.commentCount} komentar
                          </span>
                        </div>

                        <div className="max-h-80 space-y-4 overflow-y-auto">
                          {status.comments.map((comment) => (
                            <div
                              key={comment.id}
                              className="flex items-start gap-2.5"
                            >
                              <Avatar
                                person={comment.author}
                                size="sm"
                              />

                              <div className="min-w-0 flex-1">
                                <div
                                  className={`rounded-2xl rounded-tl-sm px-3 py-2.5 ${
                                    darkMode
                                      ? "bg-[var(--erp-tone-27202c)]"
                                      : "bg-card"
                                  }`}
                                >
                                  <p className="text-[11px] font-extrabold">
                                    {comment.author.fullname}
                                  </p>

                                  <p className="mt-1 whitespace-pre-wrap break-words text-[12px] leading-5">
                                    {comment.content}
                                  </p>
                                </div>

                                <p className="ml-2 mt-1 text-[9px] text-[#87978b]">
                                  {timeAgo(comment.createdAt)}
                                </p>
                              </div>
                            </div>
                          ))}

                          {status.comments.length === 0 && (
                            <div className="py-5 text-center">
                              <MessageCircle
                                size={24}
                                className="mx-auto text-[#a0b0a4]"
                              />
                              <p className="mt-2 text-xs text-[#87978b]">
                                Belum ada komentar.
                              </p>
                            </div>
                          )}
                        </div>

                        <form
                          onSubmit={(event) => {
                            event.preventDefault();
                            void sendComment(status);
                          }}
                          className={`mt-5 flex items-center gap-2 border-t pt-4 ${t.divider}`}
                        >
                          <Avatar person={currentUser} size="sm" />

                          <div
                            className={`flex h-10 min-w-0 flex-1 items-center rounded-xl px-3 ${t.input}`}
                          >
                            <input
                              value={
                                commentDrafts[status.id] || ""
                              }
                              onChange={(event) =>
                                setCommentDrafts((current) => ({
                                  ...current,
                                  [status.id]: event.target.value,
                                }))
                              }
                              maxLength={500}
                              placeholder="Tulis komentar..."
                              className="w-full bg-transparent text-[11px] outline-none placeholder:text-[#9aa99e]"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={
                              !(commentDrafts[status.id] || "").trim() ||
                              sendingComment === status.id
                            }
                            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--erp-tone-543e66)] text-white transition hover:bg-[var(--erp-tone-453353)] disabled:opacity-40"
                          >
                            {sendingComment === status.id ? (
                              <Loader2
                                size={16}
                                className="animate-spin"
                              />
                            ) : (
                              <Send size={16} />
                            )}
                          </button>
                        </form>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {/* END OF FEED */}

          {!loading && filteredStatuses.length > 0 && (
            <div className="py-10 text-center">
              <div className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-2xl border border-[#e4eae3] bg-card text-[#7E4174] dark:border-[var(--erp-tone-312a37)] dark:bg-[var(--erp-tone-1c1620)] dark:text-[#91d9a7]">
                <Check size={17} />
              </div>

              <p className="text-[11px] font-bold text-[#7c9282]">
                Kamu sudah melihat postingan terbaru
              </p>

              <p className="mt-1 text-[9px] tracking-wide text-[#a0ada3]">
                MGB COMMUNITY · GROW TOGETHER
              </p>
            </div>
          )}
        </div>

        {/* =================================================
            RIGHT SIDEBAR — COMMUNITY INSIGHTS
        ================================================= */}

        <aside className="hidden 2xl:block">
          <div className="sticky top-[100px] space-y-5">
            {/* PROFILE */}

            <section
              className={`overflow-hidden rounded-[23px] border ${t.surface} ${t.card}`}
            >
              <div className="relative h-[105px] overflow-hidden bg-gradient-to-r from-[var(--erp-tone-2f2338)] via-[var(--erp-tone-553f66)] to-[var(--erp-tone-9a548f)]">
                <div className="absolute -right-8 -top-16 h-48 w-48 rounded-full border border-white/15" />
                <div className="absolute right-8 top-4 h-28 w-28 rounded-full border border-white/15" />
                <Sparkles
                  size={29}
                  className="absolute right-7 top-7 text-[#e2c477]"
                />

                <span className="absolute bottom-4 left-5 text-[9px] font-bold tracking-[0.2em] text-white/65">
                  MEMBER PROFILE
                </span>
              </div>

              <div className="px-5 pb-5">
                <div className="-mt-9 flex items-end justify-between">
                  <div className="rounded-full border-[4px] border-white dark:border-[var(--erp-tone-1c1620)]">
                    <Avatar person={currentUser} size="xl" />
                  </div>

                  <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#edf5ee] px-3 py-1.5 text-[9px] font-bold text-[#7C4072] dark:bg-[var(--erp-tone-35293e)] dark:text-[#9ae0b1]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--erp-tone-964889)]" />
                    MGB Member
                  </span>
                </div>

                <h3 className="mt-3 truncate text-sm font-extrabold">
                  {currentUser?.fullname || "Pengguna MGB"}
                </h3>

                <p className="mt-1 text-[10px] text-[#87978b]">
                  {currentUser?.username
                    ? `@${currentUser.username}`
                    : currentUser?.role || "Member MGB"}
                </p>

                {currentUser?.outlet?.name && (
                  <p className="mt-1 text-[10px] text-[#87978b]">
                    {currentUser.outlet.name}
                  </p>
                )}

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className={`rounded-2xl p-3.5 ${t.subtle}`}>
                    <p className="text-xl font-black">
                      {statuses.filter(
                        (item) => item.author.id === currentUser?.id
                      ).length}
                    </p>
                    <p className="mt-1 text-[9px] font-semibold text-[#87978b]">
                      Postingan saya
                    </p>
                  </div>

                  <div className={`rounded-2xl p-3.5 ${t.subtle}`}>
                    <p className="text-xl font-black">
                      {formatNumber(totalLikes)}
                    </p>
                    <p className="mt-1 text-[9px] font-semibold text-[#87978b]">
                      Total likes
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* PEOPLE */}

            <section
              className={`rounded-[23px] border p-5 ${t.surface} ${t.card}`}
            >
              <SectionHeading
                title="Anggota komunitas"
                subtitle="Kenali rekan satu tim"
                action={
                  <span className="text-[10px] font-bold text-[var(--erp-arb-7a3b70)]">
                    {otherMembers.length}
                  </span>
                }
              />

              <div className="space-y-4">
                {otherMembers.slice(0, 6).map((story) => (
                  <div
                    key={story.author.id}
                    className="flex items-center gap-3"
                  >
                    <Avatar person={story.author} size="sm" />

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-extrabold">
                        {story.author.fullname}
                      </p>

                      <p className="mt-1 truncate text-[9px] text-[#87978b]">
                        {story.author.outlet?.name ||
                          story.author.role ||
                          "Komunitas MGB"}
                      </p>
                    </div>

                    <button
                      onClick={() =>
                        setStoryIndex(
                          stories.findIndex(
                            (item) =>
                              item.author.id === story.author.id
                          )
                        )
                      }
                      className="rounded-lg px-2.5 py-1.5 text-[10px] font-bold text-[var(--erp-arb-7a3b70)] transition hover:bg-[#edf5ee] dark:hover:bg-[var(--erp-tone-2b2431)]"
                    >
                      Lihat
                    </button>
                  </div>
                ))}

                {otherMembers.length === 0 && (
                  <p className="py-5 text-center text-xs text-[#87978b]">
                    Belum ada anggota lain yang aktif.
                  </p>
                )}
              </div>
            </section>

            {/* COMMUNITY BRAND CARD */}

            <section
              className={`relative overflow-hidden rounded-[23px] border p-5 ${t.surface} ${t.card}`}
            >
              <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[#d9b86b]/10 blur-2xl" />

              <div className="relative flex items-center gap-3">
                <div className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-[var(--erp-tone-543e65)] to-[var(--erp-tone-3a2b46)] text-white shadow-lg">
                  <Sparkles size={20} />
                </div>

                <div>
                  <p className="text-xs font-extrabold">
                    MGB Community
                  </p>
                  <p className="mt-1 text-[9px] text-[#87978b]">
                    Together we grow
                  </p>
                </div>
              </div>

              <p className="relative mt-4 border-t pt-4 text-[10px] leading-6 text-[#87978b] dark:border-[var(--erp-tone-312a37)]">
                Ruang digital untuk berbagi informasi, momen,
                pengalaman, dan inspirasi seluruh keluarga besar
                PT. MITRA GARAM BOGATAMA.
              </p>

              <div className="mt-4 flex items-center gap-2 text-[9px] text-[#87978b]">
                <span className="h-2 w-2 rounded-full bg-[var(--erp-tone-944888)]" />
                Sinkronisasi otomatis aktif
              </div>

              {lastUpdated && (
                <p className="mt-2 text-[9px] text-[#9aa99e]">
                  Update terakhir{" "}
                  {lastUpdated.toLocaleTimeString("id-ID")}
                </p>
              )}

              <p className="mt-5 border-t pt-4 text-[9px] tracking-wide text-[#9aa99e] dark:border-[var(--erp-tone-312a37)]">
                © {new Date().getFullYear()} MGB COMMUNITY
              </p>
            </section>
          </div>
        </aside>
      </main>

      {/* =====================================================
          MOBILE BOTTOM NAVIGATION
      ===================================================== */}

      <nav
        className={`fixed inset-x-0 bottom-0 z-40 flex h-[68px] items-center justify-around border-t px-3 backdrop-blur-2xl lg:hidden ${
          t.surface
        } ${
          darkMode ? "bg-[var(--erp-tone-1c1620)]/95" : "bg-white/95"
        }`}
      >
        {[
          {
            label: "Beranda",
            icon: Home,
            action: () =>
              window.scrollTo({ top: 0, behavior: "smooth" }),
            active: true,
          },
          {
            label: "Cari",
            icon: Search,
            action: () => goTo("community-feed"),
          },
          {
            label: "Buat",
            icon: Plus,
            action: openComposer,
          },
          {
            label: "Stories",
            icon: Compass,
            action: () => goTo("community-stories"),
          },
          {
            label: "Profil",
            icon: UserRound,
            action: () => window.scrollTo({ top: 0, behavior: "smooth" }),
          },
        ].map((item) => {
          const Icon = item.icon;

          return (
            <button
              key={item.label}
              onClick={item.action}
              className={`flex min-w-[55px] flex-col items-center justify-center gap-1 ${
                item.active
                  ? "text-[var(--erp-arb-543e66)] dark:text-[#86d9a1]"
                  : "text-[#87978b]"
              }`}
            >
              <div
                className={`grid h-9 w-10 place-items-center rounded-xl ${
                  item.label === "Buat"
                    ? "bg-[var(--erp-tone-543e66)] text-white shadow-lg shadow-emerald-900/20"
                    : ""
                }`}
              >
                <Icon size={item.label === "Buat" ? 22 : 21} />
              </div>

              <span className="text-[9px] font-semibold">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* =====================================================
          STORY VIEWER
      ===================================================== */}

      {activeStory && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/95 p-0 backdrop-blur-xl sm:p-5"
          onClick={() => setStoryIndex(null)}
        >
          <div
            className="relative flex h-full w-full max-w-[490px] flex-col overflow-hidden bg-[var(--erp-tone-151218)] sm:h-[min(92vh,850px)] sm:rounded-[25px] sm:border sm:border-white/10"
            onClick={(event) => event.stopPropagation()}
          >
            {/* Progress */}

            <div className="absolute left-3 right-3 top-3 z-30 flex gap-1">
              {stories.map((_, index) => (
                <span
                  key={index}
                  className={`h-[3px] flex-1 rounded-full ${
                    index <= (storyIndex ?? 0)
                      ? "bg-card"
                      : "bg-white/30"
                  }`}
                />
              ))}
            </div>

            {/* User */}

            <div className="absolute left-4 right-4 top-8 z-30 flex items-center gap-3 text-white">
              <Avatar person={activeStory.author} size="sm" />

              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold">
                  {activeStory.author.fullname}
                </p>

                <p className="mt-0.5 text-[10px] text-white/60">
                  {timeAgo(activeStory.createdAt)}
                </p>
              </div>

              <button
                onClick={() => setStoryIndex(null)}
                className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white backdrop-blur-md"
              >
                <X size={20} />
              </button>
            </div>

            {/* Story Content */}

            <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-gradient-to-br from-[var(--erp-tone-27202c)] to-black">
              {activeStory.imageUrl ? (
                <img
                  src={activeStory.imageUrl}
                  alt="Cerita komunitas"
                  className="max-h-full w-full object-contain"
                />
              ) : (
                <div
                  className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${getTheme(activeStory.theme).className} p-10 text-center text-white`}
                >
                  <p className="whitespace-pre-wrap break-words text-2xl font-black leading-relaxed">
                    {activeStory.content || "Momen komunitas MGB"}
                  </p>
                </div>
              )}

              <button
                onClick={() =>
                  setStoryIndex((index) =>
                    Math.max(0, (index ?? 0) - 1)
                  )
                }
                disabled={storyIndex === 0}
                className="absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/35 text-white backdrop-blur-md disabled:opacity-20"
              >
                <ChevronLeft size={23} />
              </button>

              <button
                onClick={() =>
                  setStoryIndex((index) =>
                    Math.min(
                      stories.length - 1,
                      (index ?? 0) + 1
                    )
                  )
                }
                disabled={(storyIndex ?? 0) >= stories.length - 1}
                className="absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/35 text-white backdrop-blur-md disabled:opacity-20"
              >
                <ChevronRight size={23} />
              </button>
            </div>

            <div className="flex items-center gap-3 bg-[var(--erp-tone-151218)] px-5 py-4 text-white">
              <span className="flex-1 text-xs text-white/60">
                Cerita dari komunitas MGB
              </span>
              <Heart size={20} />
              <Send size={19} />
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          LIKED USERS MODAL
      ===================================================== */}

      {likesFor && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setLikesFor(null);
            }
          }}
        >
          <section
            className={`w-full max-w-[430px] overflow-hidden rounded-[24px] border shadow-2xl ${t.surface}`}
          >
            <header
              className={`flex items-center justify-between border-b px-5 py-4 ${t.border}`}
            >
              <div>
                <h3 className="text-sm font-extrabold">
                  Disukai oleh
                </h3>

                <p className="mt-1 text-[10px] text-[#87978b]">
                  {formatNumber(likesFor.likeCount)} orang menyukai
                  postingan ini
                </p>
              </div>

              <IconButton onClick={() => setLikesFor(null)}>
                <X size={19} />
              </IconButton>
            </header>

            <div className="max-h-[55vh] overflow-y-auto p-5">
              {likesFor.likedUsers?.length ? (
                likesFor.likedUsers.map((person) => (
                  <div
                    key={person.id}
                    className="mb-4 flex items-center gap-3"
                  >
                    <Avatar person={person} size="md" />

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold">
                        {person.fullname}
                      </p>

                      <p className="mt-1 truncate text-[10px] text-[#87978b]">
                        {person.username
                          ? `@${person.username}`
                          : person.outlet?.name ||
                            person.role ||
                            "Anggota MGB"}
                      </p>
                    </div>

                    <Heart
                      size={17}
                      className="text-rose-500"
                      fill="currentColor"
                    />
                  </div>
                ))
              ) : (
                <div className="py-10 text-center">
                  <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#e9f4eb] text-[var(--erp-arb-7a3b70)] dark:bg-[var(--erp-tone-35293e)] dark:text-[#91d9a7]">
                    <Heart size={25} />
                  </div>

                  <p className="mt-4 text-sm font-extrabold">
                    Daftar akun belum tersedia
                  </p>

                  <p className="mx-auto mt-2 max-w-[270px] text-[11px] leading-6 text-[#87978b]">
                    API /api/status perlu mengirim properti likedUsers
                    berisi data pengguna yang memberi like.
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* =====================================================
          CREATE POST MODAL
      ===================================================== */}

      {composerOpen && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/60 p-3 backdrop-blur-md"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !saving
            ) {
              closeComposer();
            }
          }}
        >
          <form
            onSubmit={createStatus}
            className={`max-h-[94vh] w-full max-w-[590px] overflow-y-auto rounded-[25px] border shadow-2xl ${t.surface}`}
          >
            {/* Header */}

            <header
              className={`sticky top-0 z-20 flex items-center justify-between border-b px-5 py-4 backdrop-blur-xl sm:px-6 ${
                darkMode
                  ? "border-[var(--erp-tone-312a37)] bg-[var(--erp-tone-1c1620)]/95"
                  : "border-[#e6ece7] bg-white/95"
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#e9f4eb] text-[var(--erp-arb-7a3b70)] dark:bg-[var(--erp-tone-35293e)] dark:text-[#91d9a7]">
                    <Sparkles size={16} />
                  </span>

                  <h2 className="text-[15px] font-extrabold">
                    Buat postingan
                  </h2>
                </div>

                <p className="mt-1 text-[10px] text-[#87978b]">
                  Bagikan momen bersama keluarga MGB
                </p>
              </div>

              <IconButton
                onClick={closeComposer}
                disabled={saving}
              >
                <X size={20} />
              </IconButton>
            </header>

            <div className="space-y-5 p-5 sm:p-6">
              {/* Author */}

              <div className="flex items-center gap-3">
                <Avatar person={currentUser} size="md" />

                <div className="min-w-0">
                  <p className="text-xs font-extrabold">
                    {currentUser?.fullname || "Pengguna MGB"}
                  </p>

                  <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-[#edf5ee] px-2 py-1 text-[9px] font-bold text-[var(--erp-arb-7a3b70)] dark:bg-[var(--erp-tone-35293e)] dark:text-[#91d9a7]">
                    <Users size={10} />
                    Komunitas MGB
                  </div>
                </div>
              </div>

              {/* Text */}

              <div>
                <textarea
                  ref={textareaRef}
                  value={content}
                  onChange={(event) => {
                    setContent(event.target.value);

                    if (composerError) {
                      setComposerError("");
                    }
                  }}
                  maxLength={1500}
                  rows={5}
                  placeholder="Apa yang ingin kamu bagikan hari ini?"
                  className="w-full resize-none bg-transparent text-[15px] leading-7 outline-none placeholder:text-[#a0ada3]"
                />

                <div className="flex justify-end text-[10px] text-[#87978b]">
                  {content.length}/1500 karakter
                </div>
              </div>

              {/* Themes */}

              <div className={`rounded-2xl border p-4 ${t.border}`}>
                <div className="mb-3 flex items-center gap-2">
                  <Sparkles
                    size={15}
                    className="text-[var(--erp-arb-7a3b70)]"
                  />
                  <p className="text-xs font-extrabold">
                    Pilih gaya postingan
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  {THEMES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      onClick={() => setTheme(item.id)}
                      className={`relative h-9 w-9 rounded-full transition hover:scale-110 ${item.preview} ${
                        theme === item.id
                          ? "ring-[3px] ring-[var(--erp-arb-7a3b70)] ring-offset-[3px] ring-offset-white dark:ring-offset-[var(--erp-arb-1c1620)]"
                          : ""
                      }`}
                    >
                      {theme === item.id && (
                        <Check
                          size={16}
                          className="absolute inset-0 m-auto text-white"
                        />
                      )}
                    </button>
                  ))}
                </div>

                <p className="mt-3 text-[10px] text-[#87978b]">
                  Tema aktif: {getTheme(theme).label}
                </p>
              </div>

              {/* Image Upload */}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhoto}
                className="hidden"
              />

              {photoPreview ? (
                <div
                  className={`relative overflow-hidden rounded-2xl border bg-[#f0f5f0] dark:bg-[var(--erp-tone-120e15)] ${t.border}`}
                >
                  <img
                    src={photoPreview}
                    alt="Pratinjau postingan"
                    className="max-h-[370px] w-full object-contain"
                  />

                  <div className="absolute right-3 top-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        fileInputRef.current?.click()
                      }
                      className="grid h-9 w-9 place-items-center rounded-xl bg-black/60 text-white backdrop-blur-md transition hover:bg-black/80"
                    >
                      <Camera size={16} />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPhotoFile(null);

                        if (fileInputRef.current) {
                          fileInputRef.current.value = "";
                        }
                      }}
                      className="grid h-9 w-9 place-items-center rounded-xl bg-black/60 text-white backdrop-blur-md transition hover:bg-rose-600"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>

                  <div className="absolute bottom-3 left-3 rounded-lg bg-black/60 px-3 py-1.5 text-[9px] font-bold text-white backdrop-blur-md">
                    PREVIEW FOTO
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    fileInputRef.current?.click()
                  }
                  className="group flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#cbdccf] bg-[#f8faf8] py-9 transition hover:border-[var(--erp-tone-834178)] hover:bg-[#eff7f0] dark:border-[var(--erp-tone-483d51)] dark:bg-[var(--erp-tone-17121b)] dark:hover:bg-[var(--erp-tone-27202c)]"
                >
                  <div className="grid h-14 w-14 place-items-center rounded-2xl bg-[#e6f2e8] text-[var(--erp-arb-7a3b70)] transition group-hover:scale-105 dark:bg-[var(--erp-tone-35293e)] dark:text-[#91d9a7]">
                    <ImagePlus size={25} />
                  </div>

                  <p className="mt-4 text-xs font-extrabold">
                    Tambahkan foto
                  </p>

                  <p className="mt-1 text-[10px] text-[#87978b]">
                    JPG, PNG, atau WEBP · Maksimal 8 MB
                  </p>
                </button>
              )}

              {/* Error */}

              {composerError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
                  {composerError}
                </div>
              )}

              {/* Footer */}

              <div
                className={`flex items-center justify-between gap-3 border-t pt-5 ${t.divider}`}
              >
                <button
                  type="button"
                  onClick={closeComposer}
                  disabled={saving}
                  className="rounded-xl px-4 py-3 text-xs font-bold text-[#87978b] transition hover:bg-[#f0f5f0] dark:hover:bg-[var(--erp-tone-2b2431)]"
                >
                  Batal
                </button>

                <button
                  type="submit"
                  disabled={
                    saving ||
                    (!content.trim() && !photoFile)
                  }
                  className="flex min-w-[155px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--erp-tone-553f67)] to-[var(--erp-tone-453354)] px-5 py-3 text-xs font-extrabold text-white shadow-lg shadow-emerald-900/15 transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {saving ? (
                    <>
                      <Loader2
                        size={16}
                        className="animate-spin"
                      />
                      Menerbitkan...
                    </>
                  ) : (
                    <>
                      <Send size={15} />
                      Bagikan postingan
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
