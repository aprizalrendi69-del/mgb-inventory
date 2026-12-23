"use client";

import {
  FormEvent,
  KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AtSign,
  Check,
  MessageSquare,
  RefreshCw,
  Send,
  Trash2,
  UserRound,
  X,
  AlertCircle,
  Clock3,
} from "lucide-react";

type MentionUser = {
  id: number;
  fullname: string;
  role: string;
  outletId: number | null;
  active?: boolean;
};

type PurchaseCommentMention = {
  id: number;
  userId: number;
  createdAt: string;
  user: MentionUser;
};

type PurchaseComment = {
  id: number;
  comment: string;
  createdAt: string;
  user: {
    id: number;
    fullname: string;
    role: string;
    outletId: number | null;
  };
  mentions?: PurchaseCommentMention[];
};

type SelectedMention = {
  id: number;
  fullname: string;
  token: string;
};

type PurchaseCommentsProps = {
  purchaseId: number | string;
  source: "PUSAT" | "OUTLET";
};

type UserApiResponse = {
  id?: number;
  fullname?: string;
  name?: string;
  username?: string;
  role?: string;
  outletId?: number | null;
  active?: boolean;
};

type MeUser = {
  id?: number;
  fullname?: string;
  name?: string;
  username?: string;
  role?: string;
  outletId?: number | null;
};

type MeApiResponse = {
  success?: boolean;
  data?: MeUser;
  user?: MeUser;
  id?: number;
  fullname?: string;
  name?: string;
  username?: string;
  role?: string;
  outletId?: number | null;
};

type Feedback = { type: "success" | "error"; message: string } | null;

const panelClass =
  "overflow-hidden rounded-[24px] border border-slate-200/80 bg-card shadow-[0_16px_48px_rgba(15,45,34,0.07)] dark:border-white/[0.09] dark:bg-[var(--erp-tone-161318)] dark:shadow-[0_18px_55px_rgba(0,0,0,0.24)]";
const mutedText = "text-slate-500 dark:text-slate-400";
const subtleSurface =
  "border border-slate-200/80 bg-slate-50/90 dark:border-white/[0.08] dark:bg-white/[0.035]";

function initials(value?: string) {
  const name = (value || "User").trim();
  return name ? name.charAt(0).toUpperCase() : "U";
}

function formatDate(value: string) {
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

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export default function PurchaseComments({
  purchaseId,
  source,
}: PurchaseCommentsProps) {
  const [comments, setComments] = useState<PurchaseComment[]>([]);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [users, setUsers] = useState<MentionUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionStart, setMentionStart] = useState<number | null>(null);
  const [selectedMentions, setSelectedMentions] = useState<SelectedMention[]>([]);
  const [activeMentionIndex, setActiveMentionIndex] = useState(0);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [loadingCurrentUser, setLoadingCurrentUser] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<PurchaseComment | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const commentsEndRef = useRef<HTMLDivElement | null>(null);

  const apiUrl = useMemo(() => {
    const id = encodeURIComponent(String(purchaseId));
    return source === "PUSAT"
      ? `/api/purchase/${id}/comment`
      : `/api/outlet/purchase/${id}/comment`;
  }, [purchaseId, source]);

  async function loadCurrentUser() {
    try {
      setLoadingCurrentUser(true);
      const res = await fetch("/api/me", {
        method: "GET",
        cache: "no-store",
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        setCurrentUserId(null);
        return;
      }
      const json = (await res.json()) as MeApiResponse;
      const user = json.data || json.user || json;
      const id = Number(user?.id);
      setCurrentUserId(Number.isInteger(id) && id > 0 ? id : null);
    } catch (error) {
      console.error("LOAD CURRENT USER ERROR:", error);
      setCurrentUserId(null);
    } finally {
      setLoadingCurrentUser(false);
    }
  }

  async function loadComments(showLoading = true) {
    try {
      if (showLoading) setLoading(true);
      const res = await fetch(apiUrl, {
        method: "GET",
        cache: "no-store",
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Gagal mengambil komentar.");
      }
      setComments(Array.isArray(json.data) ? (json.data as PurchaseComment[]) : []);
      setFeedback(null);
    } catch (error) {
      console.error("LOAD PURCHASE COMMENTS ERROR:", error);
      setFeedback({
        type: "error",
        message: error instanceof Error ? error.message : "Gagal memuat komentar.",
      });
    } finally {
      if (showLoading) setLoading(false);
    }
  }

  async function loadMentionUsers() {
    try {
      setLoadingUsers(true);
      const res = await fetch("/api/user/online", {
        method: "GET",
        cache: "no-store",
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Gagal mengambil daftar user.");
      }
      const rawUsers = Array.isArray(json.data)
        ? json.data
        : Array.isArray(json.users)
          ? json.users
          : [];
      const normalized = rawUsers
        .map((item: UserApiResponse): MentionUser | null => {
          const id = Number(item?.id);
          const fullname = String(item?.fullname || item?.name || item?.username || "").trim();
          if (!Number.isInteger(id) || id <= 0 || !fullname) return null;
          return {
            id,
            fullname,
            role: String(item?.role || "-"),
            outletId: item?.outletId ?? null,
            active: item?.active !== false,
          };
        })
        .filter((item: MentionUser | null): item is MentionUser => item !== null);
      setUsers(Array.from(new Map(normalized.map((item) => [item.id, item])).values()));
    } catch (error) {
      console.error("LOAD MENTION USERS ERROR:", error);
    } finally {
      setLoadingUsers(false);
    }
  }

  useEffect(() => {
    void loadComments();
  }, [apiUrl]);

  useEffect(() => {
    void loadMentionUsers();
    void loadCurrentUser();
  }, []);

  useEffect(() => {
    if (comments.length > 0) {
      commentsEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [comments.length]);

  const filteredMentionUsers = useMemo(() => {
    const query = mentionQuery.trim().toLowerCase();
    const selectedIds = new Set(selectedMentions.map((item) => item.id));
    return users
      .filter((user) => user.active !== false)
      .filter((user) => !selectedIds.has(user.id))
      .filter((user) => !query || user.fullname.toLowerCase().includes(query) || user.role.toLowerCase().includes(query))
      .slice(0, 8);
  }, [users, mentionQuery, selectedMentions]);

  function detectMention(value: string, cursorPosition: number) {
    const beforeCursor = value.slice(0, cursorPosition);
    const match = beforeCursor.match(/(^|\s)@([^\s@]*)$/);
    if (!match) {
      setMentionOpen(false);
      setMentionStart(null);
      setMentionQuery("");
      return;
    }
    const atIndex = beforeCursor.lastIndexOf("@");
    if (atIndex < 0) return;
    setMentionStart(atIndex);
    setMentionQuery(beforeCursor.slice(atIndex + 1));
    setMentionOpen(true);
    setActiveMentionIndex(0);
  }

  function handleCommentChange(value: string) {
    setComment(value);
    const textarea = textareaRef.current;
    if (textarea) detectMention(value, textarea.selectionStart);
  }

  function handleTextareaClick() {
    const textarea = textareaRef.current;
    if (textarea) detectMention(textarea.value, textarea.selectionStart);
  }

  function handleTextareaKeyUp(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (["ArrowUp", "ArrowDown", "Enter", "Escape"].includes(e.key)) return;
    const textarea = textareaRef.current;
    if (textarea) detectMention(textarea.value, textarea.selectionStart);
  }

  function selectMention(user: MentionUser) {
    const textarea = textareaRef.current;
    if (!textarea || mentionStart === null) return;
    const cursorPosition = textarea.selectionStart;
    const before = comment.slice(0, mentionStart);
    const after = comment.slice(cursorPosition);
    const token = `@${user.fullname}`;
    const newComment = `${before}${token} ${after}`;
    const nextCursor = before.length + token.length + 1;
    setComment(newComment);
    setSelectedMentions((current) =>
      current.some((item) => item.id === user.id)
        ? current
        : [...current, { id: user.id, fullname: user.fullname, token }],
    );
    setMentionOpen(false);
    setMentionStart(null);
    setMentionQuery("");
    setActiveMentionIndex(0);
    requestAnimationFrame(() => {
      const element = textareaRef.current;
      if (!element) return;
      element.focus();
      element.selectionStart = nextCursor;
      element.selectionEnd = nextCursor;
    });
  }

  function handleMentionKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (!mentionOpen || filteredMentionUsers.length === 0) {
      if (e.key === "Escape" && mentionOpen) {
        e.preventDefault();
        setMentionOpen(false);
        setMentionStart(null);
        setMentionQuery("");
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveMentionIndex((current) => (current + 1) % filteredMentionUsers.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveMentionIndex((current) =>
        current - 1 < 0 ? filteredMentionUsers.length - 1 : current - 1,
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const user = filteredMentionUsers[activeMentionIndex];
      if (user) selectMention(user);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setMentionOpen(false);
      setMentionStart(null);
      setMentionQuery("");
      setActiveMentionIndex(0);
    }
  }

  function getValidMentionIds(text: string) {
    return selectedMentions
      .filter((mention) => text.includes(mention.token))
      .map((mention) => mention.id);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = comment.trim();
    if (!text || sending) return;
    if (text.length > 2000) {
      setFeedback({ type: "error", message: "Komentar maksimal 2000 karakter." });
      return;
    }
    try {
      setSending(true);
      setFeedback(null);
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        credentials: "include",
        body: JSON.stringify({
          comment: text,
          mentionedUserIds: getValidMentionIds(text),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Gagal menambahkan komentar.");
      }
      setComment("");
      setSelectedMentions([]);
      setMentionOpen(false);
      setMentionStart(null);
      setMentionQuery("");
      setActiveMentionIndex(0);
      if (json.data) {
        setComments((current) => [...current, json.data as PurchaseComment]);
      } else {
        await loadComments(false);
      }
      setFeedback({ type: "success", message: "Komentar berhasil dikirim." });
    } catch (error) {
      console.error("POST PURCHASE COMMENT ERROR:", error);
      setFeedback({
        type: "error",
        message: error instanceof Error ? error.message : "Terjadi kesalahan saat mengirim komentar.",
      });
    } finally {
      setSending(false);
    }
  }

  async function handleDeleteComment(item: PurchaseComment) {
    if (loadingCurrentUser) {
      setFeedback({ type: "error", message: "Data user sedang dimuat. Coba lagi sebentar." });
      return;
    }
    if (currentUserId === null) {
      setFeedback({ type: "error", message: "Data user belum tersedia. Silakan login ulang." });
      return;
    }
    if (Number(item.user?.id) !== Number(currentUserId)) {
      setFeedback({ type: "error", message: "Anda hanya dapat menghapus komentar yang Anda buat." });
      return;
    }
    try {
      setDeletingCommentId(item.id);
      const deleteUrl = `${apiUrl}/${encodeURIComponent(String(item.id))}`;
      const res = await fetch(deleteUrl, {
        method: "DELETE",
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message || "Gagal menghapus komentar.");
      }
      setComments((current) => current.filter((commentItem) => commentItem.id !== item.id));
      setFeedback({ type: "success", message: "Komentar berhasil dihapus." });
      setConfirmDelete(null);
    } catch (error) {
      console.error("DELETE PURCHASE COMMENT ERROR:", error);
      setFeedback({
        type: "error",
        message: error instanceof Error ? error.message : "Gagal menghapus komentar.",
      });
    } finally {
      setDeletingCommentId(null);
    }
  }

  function renderCommentText(text: string, mentions?: PurchaseCommentMention[]) {
    const mentionNames = (mentions || [])
      .map((mention) => mention.user?.fullname)
      .filter((name): name is string => Boolean(name?.trim()));
    if (mentionNames.length === 0) return text;
    const uniqueNames = Array.from(new Set(mentionNames));
    const escapedNames = uniqueNames.sort((a, b) => b.length - a.length).map(escapeRegExp);
    if (escapedNames.length === 0) return text;
    const regex = new RegExp(`(@(?:${escapedNames.join("|")}))`, "gi");
    return text.split(regex).map((part, index) => {
      const isMention = uniqueNames.some((name) => part.toLowerCase() === `@${name.toLowerCase()}`);
      return isMention ? (
        <span
          key={`${part}-${index}`}
          className="rounded-md bg-emerald-100 px-1 py-0.5 font-bold text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300"
        >
          {part}
        </span>
      ) : (
        <span key={`${part}-${index}`}>{part}</span>
      );
    });
  }

  const visibleSelectedMentions = selectedMentions.filter((mention) => comment.includes(mention.token));

  function removeSelectedMention(mention: SelectedMention) {
    const index = comment.indexOf(mention.token);
    if (index < 0) return;
    const next = `${comment.slice(0, index)}${comment.slice(index + mention.token.length)}`
      .replace(/ {2,}/g, " ")
      .trimStart();
    setComment(next);
    setSelectedMentions((current) => current.filter((item) => item.id !== mention.id));
    requestAnimationFrame(() => textareaRef.current?.focus());
  }

  return (
    <section className={panelClass}>
      <div className="h-[3px] bg-gradient-to-r from-emerald-200 via-emerald-500 to-teal-400 dark:from-emerald-950 dark:via-emerald-500 dark:to-teal-400" />

      <header className="flex items-center justify-between gap-3 border-b border-slate-200/80 bg-gradient-to-r from-white via-emerald-50/50 to-white px-4 py-4 sm:px-5 dark:border-white/[0.08] dark:from-[var(--erp-tone-19151c)] dark:via-[var(--erp-tone-1d1722)] dark:to-[var(--erp-tone-161318)]">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-700 shadow-sm dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300">
            <MessageSquare size={19} strokeWidth={1.8} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                Komentar PO
              </h2>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300">
                Diskusi
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold tabular-nums text-slate-600 dark:bg-white/[0.07] dark:text-slate-300">
                {comments.length}
              </span>
            </div>
            <p className={`mt-1 text-[11px] ${mutedText}`}>
              Catatan dan komunikasi terkait Purchase Order
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadComments()}
          disabled={loading}
          title="Muat ulang komentar"
          aria-label="Muat ulang komentar"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-card text-slate-600 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:border-emerald-400/30 dark:hover:bg-emerald-400/10 dark:hover:text-emerald-300"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
        </button>
      </header>

      {feedback && (
        <div
          role="status"
          className={`mx-4 mt-4 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs sm:mx-5 ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-300"
          }`}
        >
          <AlertCircle size={14} className="mt-0.5 shrink-0" />
          <span className="flex-1 leading-relaxed">{feedback.message}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Tutup pesan">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="max-h-[460px] space-y-3 overflow-y-auto bg-slate-50/70 p-4 sm:p-5 dark:bg-[var(--erp-tone-110e14)]">
        {loading ? (
          <div className={`flex flex-col items-center justify-center rounded-2xl ${subtleSurface} py-12`}>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">
              <RefreshCw size={18} className="animate-spin" />
            </div>
            <p className="mt-3 text-xs font-bold text-slate-700 dark:text-slate-200">Memuat komentar...</p>
            <p className={`mt-1 text-[10px] ${mutedText}`}>Menyiapkan percakapan PO</p>
          </div>
        ) : comments.length === 0 ? (
          <div className={`rounded-2xl border border-dashed border-slate-300 bg-card px-5 py-12 text-center dark:border-white/10 dark:bg-white/[0.02]`}>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-300">
              <MessageSquare size={23} strokeWidth={1.7} />
            </div>
            <p className="mt-4 text-sm font-extrabold text-slate-800 dark:text-slate-100">Belum ada komentar</p>
            <p className={`mx-auto mt-1.5 max-w-[280px] text-[11px] leading-relaxed ${mutedText}`}>
              Mulai diskusi pada Purchase Order ini. Ketik <b className="text-emerald-700 dark:text-emerald-300">@</b> untuk mention user.
            </p>
          </div>
        ) : (
          comments.map((item) => {
            const isOwnComment =
              currentUserId !== null &&
              Number.isInteger(Number(item.user?.id)) &&
              Number(item.user?.id) === Number(currentUserId);
            const isDeleting = deletingCommentId === item.id;
            return (
              <article
                key={item.id}
                className="group rounded-2xl border border-slate-200/90 bg-card p-4 shadow-[0_4px_18px_rgba(15,45,34,0.035)] transition duration-200 hover:border-emerald-200 hover:shadow-[0_10px_28px_rgba(15,45,34,0.07)] dark:border-white/[0.08] dark:bg-[var(--erp-tone-1a161d)] dark:shadow-none dark:hover:border-emerald-400/25"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-100 text-xs font-black text-emerald-800 dark:border-emerald-400/20 dark:from-emerald-400/15 dark:to-teal-400/10 dark:text-emerald-300">
                      {initials(item.user?.fullname)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-xs font-extrabold text-slate-900 dark:text-slate-100">
                          {item.user?.fullname || "User"}
                        </p>
                        {isOwnComment && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-bold text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300">
                            Anda
                          </span>
                        )}
                      </div>
                      <div className={`mt-1 flex flex-wrap items-center gap-1.5 text-[10px] ${mutedText}`}>
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-semibold dark:bg-white/[0.06]">
                          {item.user?.role || "-"}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">•</span>
                        <Clock3 size={11} />
                        <span>{formatDate(item.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                  {isOwnComment && (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(item)}
                      disabled={isDeleting}
                      title="Hapus komentar"
                      aria-label="Hapus komentar"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 opacity-100 transition hover:border-rose-300 hover:bg-rose-100 disabled:opacity-50 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 dark:border-rose-400/15 dark:bg-rose-400/[0.07] dark:text-rose-300 dark:hover:bg-rose-400/15"
                    >
                      {isDeleting ? <RefreshCw size={14} className="animate-spin" /> : <Trash2 size={14} />}
                    </button>
                  )}
                </div>

                <div className="mt-3 whitespace-pre-wrap break-words rounded-xl border border-slate-100 bg-slate-50/90 px-3.5 py-3 text-xs leading-[1.75] text-slate-700 dark:border-white/[0.05] dark:bg-[var(--erp-tone-131015)] dark:text-slate-300">
                  {renderCommentText(item.comment, item.mentions)}
                </div>

                {!!item.mentions?.length && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {item.mentions.map((mention) => (
                      <span
                        key={mention.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/[0.08] dark:text-emerald-300"
                      >
                        <AtSign size={10} />
                        {mention.user?.fullname || "User"}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            );
          })
        )}
        <div ref={commentsEndRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        className="relative border-t border-slate-200/80 bg-card p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[var(--erp-tone-161318)]"
      >
        <div className="relative">
          {mentionOpen && (
            <div
              className="absolute bottom-full left-0 right-0 z-[10020] mb-3 overflow-hidden rounded-2xl border border-slate-200 bg-card shadow-[0_20px_55px_rgba(15,45,34,0.18)] dark:border-white/10 dark:bg-[var(--erp-tone-1d1921)] dark:shadow-[0_20px_55px_rgba(0,0,0,0.45)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3 dark:border-white/[0.07] dark:bg-white/[0.035]">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">
                    <AtSign size={15} />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">Mention user</p>
                    <p className={`mt-0.5 text-[10px] ${mutedText}`}>Pilih user yang ingin diberi mention</p>
                  </div>
                </div>
                {!!mentionQuery && (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300">
                    @{mentionQuery}
                  </span>
                )}
              </div>
              <div className="max-h-[260px] overflow-y-auto p-2">
                {loadingUsers ? (
                  <div className={`flex items-center justify-center gap-2 px-4 py-8 text-xs ${mutedText}`}>
                    <RefreshCw size={14} className="animate-spin" /> Memuat user...
                  </div>
                ) : filteredMentionUsers.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <UserRound size={22} className="mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200">User tidak ditemukan</p>
                    <p className={`mt-1 text-[10px] ${mutedText}`}>Coba gunakan nama user lain.</p>
                  </div>
                ) : (
                  filteredMentionUsers.map((user, index) => {
                    const active = index === activeMentionIndex;
                    return (
                      <button
                        key={user.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          selectMention(user);
                        }}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                          active
                            ? "bg-emerald-50 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-400/10 dark:ring-emerald-400/20"
                            : "hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                        }`}
                      >
                        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-black ${
                          active
                            ? "bg-emerald-600 text-white dark:bg-emerald-500"
                            : "bg-slate-100 text-slate-600 dark:bg-white/[0.07] dark:text-slate-300"
                        }`}>
                          {initials(user.fullname)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">{user.fullname}</p>
                          <p className={`mt-0.5 truncate text-[10px] ${mutedText}`}>{user.role}</p>
                        </div>
                        {active && <Check size={14} className="text-emerald-700 dark:text-emerald-300" />}
                      </button>
                    );
                  })
                )}
              </div>
              {!loadingUsers && filteredMentionUsers.length > 0 && (
                <div className="border-t border-slate-100 bg-slate-50 px-4 py-2 text-[9px] text-slate-500 dark:border-white/[0.07] dark:bg-white/[0.025] dark:text-slate-400">
                  ↑ ↓ pilih <b>Enter</b> gunakan <b>Esc</b> tutup
                </div>
              )}
            </div>
          )}

          <div className="flex items-end gap-2.5 sm:gap-3">
            <div className="relative min-w-0 flex-1">
              <textarea
                ref={textareaRef}
                value={comment}
                onChange={(e) => handleCommentChange(e.target.value)}
                onClick={handleTextareaClick}
                onKeyUp={handleTextareaKeyUp}
                onKeyDown={handleMentionKeyDown}
                maxLength={2000}
                rows={3}
                placeholder="Tulis komentar... ketik @ untuk mention user"
                disabled={sending}
                className="min-h-[88px] w-full resize-none rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 pb-8 text-xs font-medium leading-6 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-[var(--erp-tone-110e14)] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-[var(--erp-tone-161219)] dark:focus:ring-emerald-400/10"
              />
              <div className="pointer-events-none absolute bottom-2.5 left-4 flex items-center gap-1.5 text-[9px] font-semibold text-slate-400 dark:text-slate-500">
                <AtSign size={11} /> Ketik @ untuk mention
              </div>
            </div>
            <button
              type="submit"
              disabled={sending || !comment.trim()}
              className="group flex h-[88px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-800 px-4 text-xs font-extrabold text-white shadow-[0_8px_20px_rgba(5,150,105,0.2)] transition hover:-translate-y-0.5 hover:from-emerald-500 hover:to-emerald-700 hover:shadow-[0_12px_25px_rgba(5,150,105,0.25)] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none sm:px-5 dark:from-emerald-600 dark:to-[#07543d] dark:hover:from-emerald-500 dark:hover:to-emerald-700"
            >
              {sending ? <RefreshCw size={16} className="animate-spin" /> : <Send size={16} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />}
              <span className="hidden sm:inline">{sending ? "Mengirim..." : "Kirim"}</span>
            </button>
          </div>
        </div>

        {visibleSelectedMentions.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2.5 dark:border-emerald-400/15 dark:bg-emerald-400/[0.06]">
            <span className="text-[9px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">Mention:</span>
            {visibleSelectedMentions.map((mention) => (
              <button
                key={mention.id}
                type="button"
                onClick={() => removeSelectedMention(mention)}
                className="group inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-card px-2.5 py-1 text-[10px] font-semibold text-emerald-800 transition hover:border-rose-200 hover:text-rose-600 dark:border-emerald-400/20 dark:bg-white/[0.04] dark:text-emerald-300 dark:hover:border-rose-400/20 dark:hover:text-rose-300"
                title="Hapus mention"
              >
                <AtSign size={10} />
                {mention.fullname}
                <X size={10} className="opacity-60 group-hover:opacity-100" />
              </button>
            ))}
          </div>
        )}

        <div className="mt-2.5 flex items-center justify-between gap-3 text-[10px] text-slate-400 dark:text-slate-500">
          <span>Mention akan dikirim bersama komentar.</span>
          <span className={`shrink-0 font-bold tabular-nums ${comment.length > 1800 ? "text-amber-600 dark:text-amber-400" : ""}`}>
            {comment.length}/2000
          </span>
        </div>
      </form>

      {confirmDelete && (
        <div className="fixed inset-0 z-[11000] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-comment-title"
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-card p-5 shadow-2xl dark:border-white/10 dark:bg-[var(--erp-tone-1d1921)]"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-400/10 dark:text-rose-300">
              <Trash2 size={19} />
            </div>
            <h3 id="delete-comment-title" className="mt-4 text-sm font-extrabold text-slate-900 dark:text-slate-100">
              Hapus komentar?
            </h3>
            <p className={`mt-1.5 text-xs leading-relaxed ${mutedText}`}>
              Komentar ini akan dihapus dan tidak dapat dikembalikan.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                disabled={deletingCommentId !== null}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.05]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteComment(confirmDelete)}
                disabled={deletingCommentId !== null}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-rose-700 disabled:opacity-60"
              >
                {deletingCommentId !== null && <RefreshCw size={13} className="animate-spin" />}
                Hapus komentar
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
