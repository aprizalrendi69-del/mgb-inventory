
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

import CallMeetingPanel from "@/components/CallMeetingPanel";

import {
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronDown,
  MessageCircle,
  MessagesSquare,
  Minus,
  MoreVertical,
  PhoneMissed,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";

// =====================================================
// TYPES
// =====================================================

type User = {
  id: number;
  username: string;
  fullname: string;
  role: string;
  photo?: string | null;
  outletId?: number | null;
  lastSeen?: string | null;
  online?: boolean;
  outlet?: {
    id: number;
    code: string;
    name: string;
  } | null;
};

type CurrentUser = {
  id: number;
  username: string;
  fullname: string;
  role: string;
  photo?: string | null;
  outletId?: number | null;
};

type CallHistoryEvent = {
  version?: number;
  type: "MISSED_CALL" | "DECLINED_CALL" | "COMPLETED_CALL";
  roomId: string;
  mediaMode: "AUDIO" | "VIDEO" | string;
  callerId: number;
  callerName: string;
  actorName?: string;
  durationSeconds?: number;
  createdAt?: string;
};

type ChatMessage = {
  id: number;
  conversationId: number;
  senderId: number;
  message: string;
  createdAt: string;
  readAt?: string | null;
  sender: {
    id: number;
    username: string;
    fullname: string;
    role: string;
    photo?: string | null;
    outletId?: number | null;
  };
};

type Conversation = {
  id: number;
  createdAt: string;
  updatedAt: string;
  participants: User[];
  lastMessage: {
    id: number;
    message: string;
    createdAt: string;
    readAt?: string | null;
    senderId: number;
    senderName: string;
    senderPhoto?: string | null;
  } | null;
  lastReadAt?: string | null;
};

type UsersResponse = {
  success: boolean;
  currentUser: CurrentUser;
  users: User[];
};

type ConversationsResponse = {
  success: boolean;
  conversations: Conversation[];
};

type MessagesResponse = {
  success: boolean;
  messages: ChatMessage[];
};

// =====================================================
// CONFIGURATION
// =====================================================

const POLLING_INTERVAL = 3000;

const CALL_EVENT_MARKER = "__MGB_CALL_EVENT__:";
const LEGACY_MISSED_CALL_MARKER = "__MGB_CALL_EVENT__:MISSED:";

const EMOJIS = [
  "😀", "😃", "😄", "😁", "😂", "🤣", "😊", "😍",
  "🥰", "😘", "😉", "😎", "🥳", "🤔", "😅", "😭",
  "😴", "🤗", "😇", "😋", "😜", "🤩", "😌", "🙃",
  "👍", "👎", "👌", "✌️", "🤞", "👏", "🙏", "💪",
  "🤝", "👋", "🫶", "❤️", "💚", "💙", "💛", "💜",
  "💔", "💕", "🔥", "✨", "🎉", "💯", "✅", "❌",
  "⚠️", "📌", "📦", "📞", "☎️", "💻", "📱", "🔔",
  "💡", "🚀", "⭐", "🎯", "💰", "📊", "📝", "☕",
];

// =====================================================
// DATA NORMALIZATION
// =====================================================

function uniqueById<T extends { id: number }>(items: T[]): T[] {
  const seen = new Set<number>();
  const result: T[] = [];

  for (const item of items) {
    if (!item || typeof item !== "object") continue;

    const id = Number(item.id);

    if (Number.isSafeInteger(id) && id > 0) {
      if (seen.has(id)) continue;
      seen.add(id);
    }

    result.push(item);
  }

  return result;
}

// =====================================================
// MISSED CALL EVENT HELPERS
// =====================================================

function parseCallHistoryEvent(
  message?: string | null,
): CallHistoryEvent | null {
  if (!message) return null;

  try {
    let type: CallHistoryEvent["type"];
    let rest: string;

    if (message.startsWith(LEGACY_MISSED_CALL_MARKER)) {
      type = "MISSED_CALL";
      rest = message.slice(LEGACY_MISSED_CALL_MARKER.length);
    } else if (message.startsWith(CALL_EVENT_MARKER)) {
      const value = message.slice(CALL_EVENT_MARKER.length);
      const split = value.indexOf(":");

      if (split < 1) return null;

      const rawType = value.slice(0, split);

      if (
        ![
          "MISSED_CALL",
          "DECLINED_CALL",
          "COMPLETED_CALL",
        ].includes(rawType)
      ) {
        return null;
      }

      type = rawType as CallHistoryEvent["type"];
      rest = value.slice(split + 1);
    } else {
      return null;
    }

    const separatorIndex = rest.indexOf(":");

    if (separatorIndex < 1) return null;

    const markerRoomId = rest.slice(0, separatorIndex).trim();

    const data: unknown = JSON.parse(
      rest.slice(separatorIndex + 1),
    );

    if (
      typeof data !== "object" ||
      data === null ||
      Array.isArray(data)
    ) {
      return null;
    }

    const payload = data as Record<string, unknown>;

    const mediaMode =
      String(payload.mediaMode || "AUDIO").toUpperCase() === "VIDEO"
        ? "VIDEO"
        : "AUDIO";

    const callerId = Number(payload.callerId);
    const duration = Number(payload.durationSeconds || 0);

    return {
      version:
        typeof payload.version === "number"
          ? payload.version
          : undefined,
      type,
      roomId: String(payload.roomId ?? markerRoomId),
      mediaMode,
      callerId:
        Number.isSafeInteger(callerId) && callerId > 0
          ? callerId
          : 0,
      callerName:
        typeof payload.callerName === "string" &&
        payload.callerName.trim()
          ? payload.callerName.trim()
          : "Pengguna",
      actorName:
        typeof payload.actorName === "string"
          ? payload.actorName
          : undefined,
      durationSeconds: Number.isFinite(duration)
        ? Math.max(0, duration)
        : 0,
      createdAt:
        typeof payload.createdAt === "string"
          ? payload.createdAt
          : undefined,
    };
  } catch {
    return null;
  }
}

function isCallHistoryMessage(message?: string | null): boolean {
  return Boolean(
    message &&
      (
        message.startsWith(CALL_EVENT_MARKER) ||
        message.startsWith(LEGACY_MISSED_CALL_MARKER)
      ),
  );
}

function formatCallHistoryDuration(seconds = 0): string {
  const safe = Math.max(0, Math.floor(seconds));

  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;

  const pad = (n: number) => String(n).padStart(2, "0");

  return hours
    ? `${pad(hours)}:${pad(minutes)}:${pad(secs)}`
    : `${pad(minutes)}:${pad(secs)}`;
}

function getMessagePreview(message?: string | null): string {
  if (!message) return "";

  const event = parseCallHistoryEvent(message);

  if (!event) return message;

  const media = event.mediaMode === "VIDEO" ? "video" : "suara";

  if (event.type === "MISSED_CALL") {
    return `📞 Panggilan ${media} tidak terjawab`;
  }

  if (event.type === "DECLINED_CALL") {
    return `📵 Panggilan ${media} ditolak`;
  }

  return `📞 Panggilan ${media} · ${formatCallHistoryDuration(
    event.durationSeconds,
  )}`;
}

// =====================================================
// FORMAT HELPERS
// =====================================================

function formatTime(value?: string | null) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatConversationTime(value?: string | null) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();

  if (date.toDateString() === now.toDateString()) {
    return formatTime(value);
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (date.toDateString() === yesterday.toDateString()) {
    return "Kemarin";
  }

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
  });
}

function getInitials(name?: string) {
  if (!name?.trim()) return "?";

  const words = name.trim().split(/\s+/);

  return words.length === 1
    ? words[0].slice(0, 2).toUpperCase()
    : `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

function getRoleLabel(role?: string) {
  const roles: Record<string, string> = {
    ADMIN: "Admin Pusat",
    MANAGER: "Manager",
    PURCHASING: "Purchasing",
    GUDANG: "Gudang",
    OUTLET_ADMIN: "Admin Outlet",
  };

  return roles[role ?? ""] ?? role ?? "Pengguna";
}

function getAvatarTone(id: number) {
  const tones = [
    "from-emerald-100 to-green-200 text-emerald-900",
    "from-teal-100 to-emerald-200 text-teal-900",
    "from-green-100 to-lime-200 text-green-900",
    "from-cyan-100 to-teal-200 text-cyan-900",
    "from-emerald-100 to-teal-200 text-emerald-900",
  ];

  return tones[Math.abs(id) % tones.length];
}

// =====================================================
// PROFILE FALLBACK
// =====================================================

function getChatUserProfile(
  userId: number,
  users: User[],
  sender?: ChatMessage["sender"],
) {
  const userProfile = users.find(
    (user) => user.id === userId,
  );

  return {
    fullname:
      sender?.fullname ||
      userProfile?.fullname ||
      "Pengguna",
    photo:
      sender?.photo ||
      userProfile?.photo ||
      null,
    role:
      sender?.role ||
      userProfile?.role ||
      "",
    outletId:
      sender?.outletId ??
      userProfile?.outletId ??
      null,
  };
}

// =====================================================
// MISSED CALL SYSTEM CARD
// =====================================================

function CallHistoryCard({
  event,
  createdAt,
}: {
  event: CallHistoryEvent;
  createdAt: string;
}) {
  const isVideo = event.mediaMode?.toUpperCase() === "VIDEO";
  const missed = event.type === "MISSED_CALL";
  const declined = event.type === "DECLINED_CALL";

  const title = missed
    ? "Panggilan tidak terjawab"
    : declined
      ? "Panggilan ditolak"
      : "Panggilan selesai";

  const tone = missed
    ? "rose"
    : declined
      ? "amber"
      : "emerald";

  const eventTime = event.createdAt || createdAt;

  const detail = missed
    ? `Panggilan ${isVideo ? "video" : "suara"} tidak terjawab`
    : declined
      ? `${event.actorName || "Penerima"} menolak panggilan`
      : `Panggilan ${
          isVideo ? "video" : "suara"
        } · ${formatCallHistoryDuration(event.durationSeconds)}`;

  return (
    <div className="flex w-full justify-center py-2">
      <div
        role="status"
        aria-label={title}
        className={`flex w-full max-w-[320px] items-center gap-3 rounded-2xl border bg-white/95 px-3.5 py-3 shadow-[0_3px_12px_rgba(30,50,35,.07)] ${
          tone === "rose"
            ? "border-rose-200"
            : tone === "amber"
              ? "border-amber-200"
              : "border-emerald-200"
        }`}
      >
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
            tone === "rose"
              ? "bg-rose-50 text-rose-600"
              : tone === "amber"
                ? "bg-amber-50 text-amber-600"
                : "bg-emerald-50 text-emerald-700"
          }`}
        >
          {isVideo ? (
            <Video className="h-[19px] w-[19px]" />
          ) : (
            <PhoneMissed className="h-[19px] w-[19px]" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div
            className={`text-[11px] font-extrabold ${
              tone === "rose"
                ? "text-rose-700"
                : tone === "amber"
                  ? "text-amber-700"
                  : "text-emerald-800"
            }`}
          >
            {title}
          </div>

          <div className="mt-1 truncate text-[10px] font-semibold text-[#405D4C]">
            {detail}
          </div>

          <div className="mt-0.5 text-[9px] text-[#789181]">
            {event.callerName || "Pengguna"} · {formatTime(eventTime)}
          </div>
        </div>
      </div>
    </div>
  );
}

// =====================================================
// GLOBAL CHAT STYLES
// =====================================================

function GlobalChatStyles() {
  return (
    <style jsx global>{`
      @keyframes mgb-chat-pop {
        0% {
          transform: scale(.75);
          opacity: .5;
        }
        70% {
          transform: scale(1.12);
        }
        100% {
          transform: scale(1);
          opacity: 1;
        }
      }

      @keyframes mgb-chat-shake {
        0%, 100% {
          transform: rotate(0);
        }
        15% {
          transform: rotate(-5deg);
        }
        30% {
          transform: rotate(5deg);
        }
        45% {
          transform: rotate(-4deg);
        }
        60% {
          transform: rotate(4deg);
        }
        75% {
          transform: rotate(-2deg);
        }
      }

      @keyframes mgb-chat-pulse {
        0% {
          box-shadow: 0 0 0 0 rgba(5, 150, 105, .38);
        }
        70% {
          box-shadow: 0 0 0 10px rgba(5, 150, 105, 0);
        }
        100% {
          box-shadow: 0 0 0 0 rgba(5, 150, 105, 0);
        }
      }

      .mgb-chat-pop {
        animation: mgb-chat-pop .25s ease-out;
      }

      .mgb-chat-shake {
        animation: mgb-chat-shake .8s ease-in-out;
      }

      .mgb-chat-pulse {
        animation: mgb-chat-pulse 1.8s infinite;
      }

      /* =================================================
         WHATSAPP-STYLE ROOM CHAT WALLPAPER
         Hanya memengaruhi area percakapan.
         ================================================= */

      .mgb-chat-wallpaper {
        position: relative;
        isolation: isolate;
        background-color: #efeae2;
        background-image:
          radial-gradient(
            circle at 15% 20%,
            rgba(115, 103, 84, .075) 0 1.2px,
            transparent 1.8px
          ),
          radial-gradient(
            circle at 75% 65%,
            rgba(115, 103, 84, .065) 0 1.4px,
            transparent 2px
          ),
          radial-gradient(
            ellipse at 50% 50%,
            transparent 0 42%,
            rgba(115, 103, 84, .035) 43%,
            transparent 44%
          ),
          repeating-linear-gradient(
            45deg,
            transparent 0,
            transparent 32px,
            rgba(115, 103, 84, .018) 33px,
            transparent 34px
          ),
          repeating-linear-gradient(
            -45deg,
            transparent 0,
            transparent 46px,
            rgba(115, 103, 84, .015) 47px,
            transparent 48px
          );

        background-size:
          37px 37px,
          49px 49px,
          120px 120px,
          68px 68px,
          82px 82px;

        background-position:
          0 0,
          15px 20px,
          center,
          0 0,
          20px 15px;
      }

      .mgb-chat-scroll {
        scrollbar-width: thin;
        scrollbar-color: #A9C5B2 transparent;
      }

      .mgb-chat-scroll::-webkit-scrollbar {
        width: 5px;
      }

      .mgb-chat-scroll::-webkit-scrollbar-thumb {
        border-radius: 999px;
        background: #A9C5B2;
      }

      @media (prefers-reduced-motion: reduce) {
        .mgb-chat-pop,
        .mgb-chat-shake,
        .mgb-chat-pulse {
          animation: none !important;
        }
      }
    `}</style>
  );
}

// =====================================================
// USER AVATAR
// =====================================================

function UserAvatar({
  id,
  fullname,
  photo,
  size = "h-12 w-12",
  rounded = "rounded-full",
}: {
  id: number;
  fullname?: string;
  photo?: string | null;
  size?: string;
  rounded?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [photo]);

  const validPhoto = Boolean(photo?.trim()) && !failed;

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden ${size} ${rounded} ${
        validPhoto
          ? "bg-[#E6F0E9]"
          : `bg-gradient-to-br ${getAvatarTone(id)}`
      } text-xs font-black`}
    >
      {validPhoto ? (
        <img
          src={photo!}
          alt={fullname || "Pengguna"}
          className="absolute inset-0 h-full w-full object-cover"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        getInitials(fullname)
      )}
    </div>
  );
}

// =====================================================
// SECTION LABEL
// =====================================================

function SectionLabel({
  children,
  count,
}: {
  children: React.ReactNode;
  count?: number;
}) {
  return (
    <div className="flex items-center justify-between px-4 pb-2 pt-5">
      <span className="text-[10px] font-extrabold uppercase tracking-[.14em] text-[#527563] dark:text-emerald-300/80">
        {children}
      </span>

      {count !== undefined && (
        <span className="rounded-full bg-[#E1EFE5] px-2 py-1 text-[10px] font-bold text-[#176344] dark:bg-emerald-950/70 dark:text-emerald-300">
          {count}
        </span>
      )}
    </div>
  );
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function GlobalChat() {
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);

  const [currentUser, setCurrentUser] =
    useState<CurrentUser | null>(null);

  const [users, setUsers] = useState<User[]>([]);

  const [conversations, setConversations] =
    useState<Conversation[]>([]);

  const [selectedConversationId, setSelectedConversationId] =
    useState<number | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);

  const [deletingMessageId, setDeletingMessageId] =
    useState<number | null>(null);

  const [clearingChat, setClearingChat] = useState(false);

  const [messageInput, setMessageInput] = useState("");
  const [search, setSearch] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [newMessagePulse, setNewMessagePulse] = useState(false);

  const [incomingMessagePopup, setIncomingMessagePopup] =
    useState<{
      conversationId: number;
      senderName: string;
      preview: string;
      messageId: number;
    } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const requestGenerationRef = useRef(0);
  const conversationIdRef = useRef<number | null>(null);

  const previousLatestRef = useRef<Record<number, number>>({});
  const initializedLatestRef = useRef(false);

  const usersRequestInFlightRef = useRef(false);
  const conversationsRequestInFlightRef = useRef(false);

  const currentUserIdRef = useRef<number | null>(null);
  const conversationsRef = useRef<Conversation[]>([]);

  currentUserIdRef.current = currentUser?.id ?? null;
  conversationsRef.current = conversations;

  const selectedConversation = useMemo(
    () =>
      conversations.find(
        (item) => item.id === selectedConversationId,
      ) ?? null,
    [conversations, selectedConversationId],
  );

  // ===================================================
  // SELECTED USER PROFILE WITH PHOTO FALLBACK
  // ===================================================

  const selectedUser = useMemo(() => {
    const participant =
      selectedConversation?.participants?.find(
        (item) => item.id !== currentUser?.id,
      );

    if (!participant) return null;

    const userProfile = users.find(
      (item) => item.id === participant.id,
    );

    return {
      ...userProfile,
      ...participant,
      photo:
        participant.photo ||
        userProfile?.photo ||
        null,
      fullname:
        participant.fullname ||
        userProfile?.fullname ||
        "Pengguna",
      username:
        participant.username ||
        userProfile?.username ||
        "",
      role:
        participant.role ||
        userProfile?.role ||
        "",
      online:
        participant.online ??
        userProfile?.online ??
        false,
      outlet:
        participant.outlet ||
        userProfile?.outlet ||
        null,
    } as User;
  }, [
    selectedConversation,
    currentUser?.id,
    users,
  ]);

  const onlineCount = useMemo(
    () => users.filter((user) => user.online).length,
    [users],
  );

  const totalUnread = useMemo(() => {
    if (!currentUser) return 0;

    return conversations.filter((conversation) => {
      const last = conversation.lastMessage;

      return Boolean(
        last &&
          last.senderId !== currentUser.id &&
          !last.readAt,
      );
    }).length;
  }, [conversations, currentUser]);

  const filteredUsers = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return users.filter((user) => {
      if (user.id === currentUser?.id) return false;
      if (!keyword) return true;

      return [
        user.fullname,
        user.username,
        user.role,
        user.outlet?.name ?? "",
      ].some((value) =>
        value.toLowerCase().includes(keyword),
      );
    });
  }, [users, search, currentUser?.id]);

  const filteredConversations = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return conversations.filter((conversation) => {
      if (!keyword) return true;

      const person = conversation.participants.find(
        (participant) => participant.id !== currentUser?.id,
      );

      const lastMessagePreview = getMessagePreview(
        conversation.lastMessage?.message,
      );

      return [
        person?.fullname ?? "",
        person?.username ?? "",
        person?.role ?? "",
        lastMessagePreview,
      ].some((value) =>
        value.toLowerCase().includes(keyword),
      );
    });
  }, [conversations, currentUser?.id, search]);

  // ===================================================
  // SCROLL
  // ===================================================

  const scrollToBottom = useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      window.requestAnimationFrame(() => {
        messagesEndRef.current?.scrollIntoView({ behavior });
      });
    },
    [],
  );

  // ===================================================
  // LOAD USERS
  // ===================================================

  const loadUsers = useCallback(async (silent = false) => {
    if (usersRequestInFlightRef.current) return;

    usersRequestInFlightRef.current = true;

    try {
      if (!silent) setLoadingUsers(true);

      const response = await fetch("/api/chat/users", {
        method: "GET",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Gagal mengambil daftar pengguna.");
      }

      const data = (await response.json()) as UsersResponse;

      if (data.currentUser) {
        setCurrentUser(data.currentUser);
      }

      setUsers(
        uniqueById(
          Array.isArray(data.users) ? data.users : [],
        ),
      );

      if (!silent) setError("");
    } catch (err) {
      console.error("loadUsers:", err);

      if (!silent) {
        setError("Gagal mengambil daftar pengguna.");
      }
    } finally {
      usersRequestInFlightRef.current = false;

      if (!silent) {
        setLoadingUsers(false);
      }
    }
  }, []);

  // ===================================================
  // LOAD CONVERSATIONS
  // ===================================================

  const loadConversations = useCallback(
    async (silent = false) => {
      if (conversationsRequestInFlightRef.current) return;

      conversationsRequestInFlightRef.current = true;

      try {
        const response = await fetch(
          "/api/chat/conversations",
          {
            method: "GET",
            cache: "no-store",
          },
        );

        if (!response.ok) {
          throw new Error("Gagal mengambil percakapan.");
        }

        const data =
          (await response.json()) as ConversationsResponse;

        const next = uniqueById(
          Array.isArray(data.conversations)
            ? data.conversations
            : [],
        );

        setConversations(next);

        const nextLatest: Record<number, number> = {};

        for (const conversation of next) {
          if (conversation.lastMessage) {
            nextLatest[conversation.id] =
              conversation.lastMessage.id;
          }
        }

        if (initializedLatestRef.current) {
          const incomingConversation = next
            .filter((conversation) => {
              const last = conversation.lastMessage;

              const previousId =
                previousLatestRef.current[conversation.id];

              return Boolean(
                last &&
                  previousId !== undefined &&
                  last.id > previousId &&
                  last.senderId !== currentUserIdRef.current &&
                  conversation.id !== conversationIdRef.current,
              );
            })
            .sort(
              (a, b) =>
                new Date(
                  b.lastMessage?.createdAt ?? 0,
                ).getTime() -
                new Date(
                  a.lastMessage?.createdAt ?? 0,
                ).getTime(),
            )[0];

          if (incomingConversation?.lastMessage) {
            const last = incomingConversation.lastMessage;

            setIncomingMessagePopup({
              conversationId: incomingConversation.id,
              senderName: last.senderName || "Pesan baru",
              preview: getMessagePreview(last.message).slice(
                0,
                140,
              ),
              messageId: last.id,
            });

            setNewMessagePulse(true);

            window.setTimeout(
              () => setNewMessagePulse(false),
              1200,
            );
          }
        } else {
          initializedLatestRef.current = true;
        }

        previousLatestRef.current = nextLatest;

        if (!silent) setError("");
      } catch (err) {
        console.error("loadConversations:", err);

        if (!silent) {
          setError("Gagal mengambil percakapan.");
        }
      } finally {
        conversationsRequestInFlightRef.current = false;
      }
    },
    [],
  );

  // ===================================================
  // MARK AS READ
  // ===================================================

  const markAsRead = useCallback(
    async (conversationId: number) => {
      const conversation = conversationsRef.current.find(
        (item) => item.id === conversationId,
      );

      const last = conversation?.lastMessage;

      if (
        !last ||
        last.senderId === currentUserIdRef.current ||
        last.readAt
      ) {
        return;
      }

      try {
        const response = await fetch("/api/chat/read", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ conversationId }),
        });

        if (!response.ok) return;

        const readAt = new Date().toISOString();

        setConversations((previous) => {
          const next = previous.map((item) => {
            if (item.id !== conversationId) {
              return item;
            }

            const latestMessage = item.lastMessage;

            if (
              !latestMessage ||
              latestMessage.senderId === currentUserIdRef.current
            ) {
              return item;
            }

            return {
              ...item,
              lastMessage: {
                ...latestMessage,
                readAt,
              },
            };
          });

          conversationsRef.current = next;

          return next;
        });
      } catch (err) {
        console.error("markAsRead:", err);
      }
    },
    [],
  );

  // ===================================================
  // LOAD MESSAGES
  // ===================================================

  const loadMessages = useCallback(
    async (
      conversationId: number,
      silent = false,
    ) => {
      const generation =
        ++requestGenerationRef.current;

      try {
        if (!silent) setLoadingMessages(true);

        const response = await fetch(
          `/api/chat/messages?conversationId=${conversationId}`,
          {
            method: "GET",
            cache: "no-store",
          },
        );

        if (!response.ok) {
          throw new Error("Gagal mengambil pesan.");
        }

        const data =
          (await response.json()) as MessagesResponse;

        if (
          generation !== requestGenerationRef.current ||
          conversationId !== conversationIdRef.current
        ) {
          return;
        }

        setMessages(
          uniqueById(
            Array.isArray(data.messages)
              ? data.messages
              : [],
          ),
        );

        if (!silent) {
          window.setTimeout(
            () => scrollToBottom("auto"),
            50,
          );
        }
      } catch (err) {
        console.error("loadMessages:", err);

        if (!silent) {
          setError("Gagal mengambil pesan.");
        }
      } finally {
        if (
          generation === requestGenerationRef.current &&
          !silent
        ) {
          setLoadingMessages(false);
        }
      }
    },
    [scrollToBottom],
  );

  // ===================================================
  // OPEN CONVERSATION
  // ===================================================

  const openConversation = useCallback(
    async (conversationId: number) => {
      const generation =
        ++requestGenerationRef.current;

      conversationIdRef.current = conversationId;

      setSelectedConversationId(conversationId);
      setMessages([]);
      setShowEmojiPicker(false);
      setMenuOpen(false);
      setError("");

      try {
        setLoadingMessages(true);

        const response = await fetch(
          `/api/chat/messages?conversationId=${conversationId}`,
          {
            method: "GET",
            cache: "no-store",
          },
        );

        if (!response.ok) {
          throw new Error("Gagal membuka percakapan.");
        }

        const data =
          (await response.json()) as MessagesResponse;

        if (
          generation !== requestGenerationRef.current ||
          conversationId !== conversationIdRef.current
        ) {
          return;
        }

        setMessages(
          uniqueById(
            Array.isArray(data.messages)
              ? data.messages
              : [],
          ),
        );

        window.setTimeout(
          () => scrollToBottom("auto"),
          50,
        );

        await markAsRead(conversationId);

        if (
          generation === requestGenerationRef.current &&
          conversationId === conversationIdRef.current
        ) {
          window.setTimeout(
            () => inputRef.current?.focus(),
            120,
          );
        }
      } catch (err) {
        console.error("openConversation:", err);

        if (
          generation === requestGenerationRef.current &&
          conversationId === conversationIdRef.current
        ) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal membuka percakapan.",
          );
        }
      } finally {
        if (
          generation === requestGenerationRef.current &&
          conversationId === conversationIdRef.current
        ) {
          setLoadingMessages(false);
        }
      }
    },
    [markAsRead, scrollToBottom],
  );

  // ===================================================
  // START CONVERSATION
  // ===================================================

  const startConversation = useCallback(
    async (userId: number) => {
      try {
        setError("");

        const existing = conversations.find(
          (conversation) =>
            conversation.participants.some(
              (participant) => participant.id === userId,
            ),
        );

        if (existing) {
          await openConversation(existing.id);
          return;
        }

        const response = await fetch(
          "/api/chat/conversations",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ userId }),
          },
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data?.error || "Gagal membuat percakapan.",
          );
        }

        const conversation =
          data.conversation as Conversation;

        if (!conversation?.id) {
          throw new Error("Data percakapan tidak valid.");
        }

        setConversations((previous) => {
          const next = uniqueById([
            conversation,
            ...previous.filter(
              (item) => item.id !== conversation.id,
            ),
          ]);

          conversationsRef.current = next;

          return next;
        });

        await loadConversations(true);
        await openConversation(conversation.id);
      } catch (err) {
        console.error("startConversation:", err);

        setError(
          err instanceof Error
            ? err.message
            : "Gagal membuat percakapan.",
        );
      }
    },
    [conversations, loadConversations, openConversation],
  );

  // ===================================================
  // SEND MESSAGE
  // ===================================================

  const sendMessage = useCallback(async () => {
    const message = messageInput.trim();
    const conversationId = selectedConversationId;

    if (!message || !conversationId || sending) return;

    try {
      setSending(true);
      setError("");

      const response = await fetch("/api/chat/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          conversationId,
          message,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.error || "Gagal mengirim pesan.",
        );
      }

      if (
        conversationIdRef.current !== conversationId
      ) {
        return;
      }

      const newMessage = data.message as ChatMessage;

      if (!newMessage?.id) {
        throw new Error("Respons pesan tidak valid.");
      }

      setMessages((previous) => {
        if (
          previous.some(
            (item) => item.id === newMessage.id,
          )
        ) {
          return previous;
        }

        return [...previous, newMessage];
      });

      setMessageInput("");
      setShowEmojiPicker(false);

      await loadConversations(true);

      window.setTimeout(() => scrollToBottom(), 30);
    } catch (err) {
      console.error("sendMessage:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengirim pesan.",
      );
    } finally {
      setSending(false);
    }
  }, [
    messageInput,
    selectedConversationId,
    sending,
    loadConversations,
    scrollToBottom,
  ]);

  // ===================================================
  // DELETE MESSAGE
  // ===================================================

  const deleteMessage = useCallback(
    async (message: ChatMessage) => {
      const conversationId = selectedConversationId;

      if (!conversationId || deletingMessageId !== null) {
        return;
      }

      if (isCallHistoryMessage(message.message)) {
        setError(
          "Riwayat panggilan tak terjawab tidak dapat dihapus.",
        );
        return;
      }

      if (message.senderId !== currentUser?.id) {
        setError(
          "Kamu hanya dapat menghapus pesan yang kamu kirim.",
        );
        return;
      }

      if (
        !window.confirm(
          "Hapus pesan ini? Tindakan ini tidak dapat dibatalkan.",
        )
      ) {
        return;
      }

      try {
        setDeletingMessageId(message.id);
        setError("");

        const response = await fetch(
          `/api/chat/messages?messageId=${message.id}&conversationId=${conversationId}`,
          {
            method: "DELETE",
            cache: "no-store",
          },
        );

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            data?.error || "Gagal menghapus pesan.",
          );
        }

        setMessages((previous) =>
          previous.filter((item) => item.id !== message.id),
        );

        await loadConversations(true);
      } catch (err) {
        console.error("deleteMessage:", err);

        setError(
          err instanceof Error
            ? err.message
            : "Gagal menghapus pesan.",
        );
      } finally {
        setDeletingMessageId(null);
      }
    },
    [
      selectedConversationId,
      deletingMessageId,
      currentUser?.id,
      loadConversations,
    ],
  );

  // ===================================================
  // CLEAR CONVERSATION
  // ===================================================

  const clearConversation = useCallback(async () => {
    const conversationId = selectedConversationId;

    if (
      !conversationId ||
      clearingChat ||
      messages.length === 0
    ) {
      return;
    }

    if (
      !window.confirm(
        "Bersihkan semua pesan biasa di percakapan ini? Riwayat panggilan tak terjawab akan tetap disimpan.",
      )
    ) {
      return;
    }

    try {
      setClearingChat(true);
      setError("");

      const response = await fetch(
        `/api/chat/messages?conversationId=${conversationId}&clear=true`,
        {
          method: "DELETE",
          cache: "no-store",
        },
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data?.error || "Gagal membersihkan percakapan.",
        );
      }

      await loadMessages(conversationId, false);

      setMenuOpen(false);

      await loadConversations(true);
    } catch (err) {
      console.error("clearConversation:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Gagal membersihkan percakapan.",
      );
    } finally {
      setClearingChat(false);
    }
  }, [
    selectedConversationId,
    clearingChat,
    messages.length,
    loadMessages,
    loadConversations,
  ]);

  // ===================================================
  // CLOSE DETAIL
  // ===================================================

  const closeDetail = useCallback(() => {
    requestGenerationRef.current++;
    conversationIdRef.current = null;

    setSelectedConversationId(null);
    setMessages([]);
    setMessageInput("");
    setShowEmojiPicker(false);
    setMenuOpen(false);
    setError("");
  }, []);

  // ===================================================
  // INITIAL LOAD
  // ===================================================

  useEffect(() => {
    void loadUsers();
    void loadConversations();
  }, [loadUsers, loadConversations]);

  // ===================================================
  // GLOBAL POLLING
  // ===================================================

  useEffect(() => {
    let active = true;

    let timeout: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      if (!active) return;

      if (document.visibilityState === "visible") {
        await Promise.all([
          loadUsers(true),
          loadConversations(true),
        ]);
      }

      if (active) {
        timeout = setTimeout(poll, POLLING_INTERVAL);
      }
    };

    timeout = setTimeout(poll, POLLING_INTERVAL);

    return () => {
      active = false;

      if (timeout) {
        clearTimeout(timeout);
      }
    };
  }, [loadUsers, loadConversations]);

  // ===================================================
  // INCOMING MESSAGE POPUP TIMEOUT
  // ===================================================

  useEffect(() => {
    if (!incomingMessagePopup) return;

    const timeout = window.setTimeout(
      () => setIncomingMessagePopup(null),
      12000,
    );

    return () => window.clearTimeout(timeout);
  }, [incomingMessagePopup]);

  // ===================================================
  // MESSAGE POLLING
  // ===================================================

  useEffect(() => {
    if (!open || !selectedConversationId) return;

    let active = true;

    let timeout: ReturnType<typeof setTimeout> | null = null;

    const conversationId = selectedConversationId;

    const poll = async () => {
      if (!active) return;

      if (
        document.visibilityState === "visible" &&
        conversationIdRef.current === conversationId
      ) {
        await loadMessages(conversationId, true);

        if (
          active &&
          conversationIdRef.current === conversationId
        ) {
          await markAsRead(conversationId);
        }
      }

      if (active) {
        timeout = setTimeout(poll, POLLING_INTERVAL);
      }
    };

    timeout = setTimeout(poll, POLLING_INTERVAL);

    return () => {
      active = false;

      if (timeout) {
        clearTimeout(timeout);
      }
    };
  }, [
    open,
    selectedConversationId,
    loadMessages,
    markAsRead,
  ]);

  // ===================================================
  // RESET WHEN CLOSED
  // ===================================================

  useEffect(() => {
    if (!open) {
      requestGenerationRef.current++;
      conversationIdRef.current = null;

      setSelectedConversationId(null);
      setMessages([]);
      setMessageInput("");
      setSearch("");
      setShowEmojiPicker(false);
      setMenuOpen(false);
      setError("");
    }
  }, [open]);

  // ===================================================
  // AUTO SCROLL
  // ===================================================

  useEffect(() => {
    if (selectedConversationId) {
      scrollToBottom("auto");
    }
  }, [selectedConversationId, scrollToBottom]);

  // ===================================================
  // ESCAPE KEY
  // ===================================================

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        if (showEmojiPicker) {
          setShowEmojiPicker(false);
        } else if (menuOpen) {
          setMenuOpen(false);
        } else if (open) {
          setOpen(false);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () =>
      window.removeEventListener("keydown", onKeyDown);
  }, [open, showEmojiPicker, menuOpen]);

  // ===================================================
  // INPUT HANDLER
  // ===================================================

  const handleMessageKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  const unread = totalUnread > 0;

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <>
      <GlobalChatStyles />

      {incomingMessagePopup && (
        <div className="fixed right-4 top-4 z-[10020] w-[min(380px,calc(100vw-2rem))] animate-in slide-in-from-top-3 duration-300">
          <button
            type="button"
            onClick={() => {
              const conversationId =
                incomingMessagePopup.conversationId;

              setIncomingMessagePopup(null);
              setOpen(true);
              setMinimized(false);

              void openConversation(conversationId);
            }}
            className="flex w-full items-center gap-3 rounded-2xl border border-emerald-200 bg-white/95 p-4 text-left shadow-[0_18px_55px_rgba(6,78,59,.22)] backdrop-blur-xl transition hover:-translate-y-0.5 hover:shadow-[0_22px_60px_rgba(6,78,59,.28)] dark:border-emerald-800 dark:bg-[#10251B]/95"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-300">
              <MessageCircle className="h-5 w-5" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                  Pesan baru
                </span>

                <span className="text-[10px] font-semibold text-slate-400">
                  Sekarang
                </span>
              </div>

              <div className="mt-1 truncate text-sm font-bold text-slate-800 dark:text-white">
                {incomingMessagePopup.senderName}
              </div>

              <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-300">
                {incomingMessagePopup.preview || "Mengirim pesan..."}
              </div>

              <div className="mt-2 text-[10px] font-extrabold text-emerald-800 dark:text-emerald-300">
                Klik untuk membuka room chat →
              </div>
            </div>

            <span
              role="button"
              aria-label="Tutup notifikasi"
              onClick={(event) => {
                event.stopPropagation();
                setIncomingMessagePopup(null);
              }}
              className="self-start rounded-full p-1 text-slate-400 hover:bg-emerald-50 dark:hover:bg-emerald-950"
            >
              <X className="h-4 w-4" />
            </span>
          </button>
        </div>
      )}

      {!open && (
        <CallMeetingPanel
          currentUserId={currentUser?.id ?? null}
          conversationId={null}
          hideControls
        />
      )}

      {!open && (
        <div className="fixed bottom-5 right-5 z-[9999] sm:bottom-6 sm:right-6">
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setMinimized(false);
            }}
            aria-label="Buka MGB Chat"
            className={`mgb-chat-pulse relative flex h-[60px] w-[60px] items-center justify-center rounded-full bg-gradient-to-br from-[#065F46] via-[#047857] to-[#059669] text-white shadow-[0_8px_28px_rgba(6,78,59,.38)] transition hover:scale-105 hover:from-[#064E3B] hover:via-[#065F46] hover:to-[#047857] active:scale-95 ${
              newMessagePulse ? "mgb-chat-shake" : ""
            }`}
          >
            <MessagesSquare className="h-6 w-6" />

            {unread && (
              <span className="mgb-chat-pop absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-white bg-[#E53935] px-1 text-[10px] font-black text-white">
                {totalUnread > 99 ? "99+" : totalUnread}
              </span>
            )}
          </button>
        </div>
      )}

      {open && minimized && (
        <div className="fixed bottom-5 right-5 z-[9999] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="flex h-[56px] items-center gap-3 rounded-full border border-[#C8DED0] bg-white px-3 pr-5 shadow-[0_8px_32px_rgba(6,78,59,.18)] transition hover:-translate-y-0.5"
          >
            <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#065F46] via-[#047857] to-[#059669] text-white">
              <MessagesSquare className="h-5 w-5" />

              {unread && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[8px] font-black text-white">
                  {totalUnread > 9 ? "9+" : totalUnread}
                </span>
              )}
            </span>

            <span className="text-left">
              <span className="block text-xs font-bold text-[#123D2C]">
                MGB Chat
              </span>

              <span className="mt-0.5 block text-[10px] text-[#6C8A78]">
                {unread
                  ? `${totalUnread} pesan belum dibaca`
                  : "Komunikasi internal"}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Tutup chat"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#527563] shadow-md transition hover:bg-rose-50 hover:text-rose-600"
          >
            <X className="h-4 w-4" />
          </button>

          <CallMeetingPanel
            currentUserId={currentUser?.id ?? null}
            conversationId={null}
            hideControls
          />
        </div>
      )}

      {open && !minimized && (
        <section
          aria-label="MGB Chat"
          className={`fixed bottom-0 left-0 right-0 z-[9999] flex h-[min(820px,100dvh)] flex-col overflow-hidden border border-[#C8DED0] bg-white shadow-[0_15px_70px_rgba(6,78,59,.24)] sm:bottom-5 sm:left-auto sm:right-5 sm:h-[min(760px,calc(100dvh-40px))] sm:w-[440px] sm:max-w-[calc(100vw-40px)] sm:rounded-[18px] ${
            selectedConversationId
              ? ""
              : "dark:border-emerald-950 dark:bg-[#0D1D14] dark:text-emerald-50"
          }`}
        >
          <header className="relative z-20 flex shrink-0 items-center justify-between gap-2 bg-gradient-to-r from-[#064E3B] via-[#065F46] to-[#047857] px-3 py-3 text-white sm:px-4">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              {selectedConversationId ? (
                <>
                  <button
                    type="button"
                    onClick={closeDetail}
                    aria-label="Kembali"
                    className="flex h-9 w-8 shrink-0 items-center justify-center rounded-full transition hover:bg-white/10"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>

                  <div className="relative shrink-0">
                    <UserAvatar
                      id={selectedUser?.id ?? 0}
                      fullname={selectedUser?.fullname}
                      photo={selectedUser?.photo}
                      size="h-10 w-10"
                    />

                    <span
                      className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[#064E3B] ${
                        selectedUser?.online
                          ? "bg-[#34D399]"
                          : "bg-slate-300"
                      }`}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-bold">
                      {selectedUser?.fullname || "Percakapan"}
                    </div>

                    <div className="mt-0.5 truncate text-[10px] text-white/75">
                      {selectedUser?.online
                        ? "online"
                        : selectedUser?.outlet?.name ||
                          getRoleLabel(selectedUser?.role)}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10">
                    <MessagesSquare className="h-5 w-5" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[14px] font-bold">
                      MGB Chat
                      <Sparkles className="h-3.5 w-3.5 text-emerald-200" />
                    </div>

                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-white/75">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                      {onlineCount} pengguna online
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <CallMeetingPanel
                currentUserId={currentUser?.id ?? null}
                conversationId={selectedConversationId}
                targetUserId={selectedUser?.id}
                targetUserName={selectedUser?.fullname}
              />

              {selectedConversationId && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setMenuOpen((value) => !value)
                    }
                    aria-label="Menu percakapan"
                    aria-expanded={menuOpen}
                    className="flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/10"
                  >
                    <MoreVertical className="h-5 w-5" />
                  </button>

                  {menuOpen && (
                    <div className="absolute right-0 top-10 z-50 w-48 overflow-hidden rounded-xl border border-[#D5E6DA] bg-white py-1 text-[#234B35] shadow-[0_10px_35px_rgba(6,78,59,.2)]">
                      <button
                        type="button"
                        disabled={
                          clearingChat ||
                          messages.length === 0
                        }
                        onClick={() =>
                          void clearConversation()
                        }
                        className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-xs transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                      >
                        {clearingChat ? (
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-rose-200 border-t-rose-600" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}

                        Bersihkan percakapan
                      </button>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setMinimized(true)}
                aria-label="Minimalkan chat"
                className="flex h-9 w-9 items-center justify-center rounded-full text-white/85 transition hover:bg-white/10"
              >
                <Minus className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup chat"
                className="flex h-9 w-9 items-center justify-center rounded-full text-white/85 transition hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </header>

          {error && (
            <div
              role="alert"
              className="flex shrink-0 items-center gap-2 border-b border-rose-100 bg-rose-50 px-3 py-2.5 text-[11px] text-rose-700"
            >
              <span className="min-w-0 flex-1">{error}</span>

              <button
                type="button"
                onClick={() => setError("")}
                aria-label="Tutup pesan error"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {selectedConversationId ? (
            <>
              <div className="mgb-chat-wallpaper mgb-chat-scroll relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-4">
                <div className="sticky top-0 z-10 mb-4 flex justify-center">
                  <span className="rounded-lg border border-[#E4DCCF] bg-[#F8F4EC]/95 px-3 py-1.5 text-center text-[9px] leading-4 text-[#756B5C] shadow-sm backdrop-blur-sm">
                    <ShieldCheck className="mr-1 inline h-3 w-3" />
                    Pesan komunikasi internal MGB
                  </span>
                </div>

                {loadingMessages && messages.length === 0 && (
                  <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-[#527563]">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/80 shadow-sm">
                      <MessagesSquare className="h-5 w-5 animate-pulse text-[#047857]" />
                    </span>

                    <span className="text-xs">
                      Memuat percakapan...
                    </span>
                  </div>
                )}

                {!loadingMessages && messages.length === 0 && (
                  <div className="flex min-h-52 flex-col items-center justify-center px-5 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/85 text-[#047857] shadow-sm">
                      <MessageCircle className="h-6 w-6" />
                    </div>

                    <div className="mt-3 text-sm font-bold text-[#234B35]">
                      Mulai percakapan
                    </div>

                    <p className="mt-1 max-w-[240px] text-[11px] leading-5 text-[#668171]">
                      Kirim pesan pertama kepada{" "}
                      {selectedUser?.fullname || "rekan kerja"}.
                    </p>
                  </div>
                )}

                <div className="relative space-y-2.5">
                  {messages.map((message) => {
                    const callEvent = parseCallHistoryEvent(
                      message.message,
                    );

                    if (callEvent) {
                      return (
                        <CallHistoryCard
                          key={message.id}
                          event={callEvent}
                          createdAt={message.createdAt}
                        />
                      );
                    }

                    if (isCallHistoryMessage(message.message)) {
                      return null;
                    }

                    const mine =
                      message.senderId === currentUser?.id;

                    const senderProfile = getChatUserProfile(
                      message.senderId,
                      users,
                      message.sender,
                    );

                    return (
                      <div
                        key={message.id}
                        className={`group flex items-end gap-1.5 ${
                          mine
                            ? "justify-end"
                            : "justify-start"
                        }`}
                      >
                        {!mine && (
                          <UserAvatar
                            id={message.senderId}
                            fullname={senderProfile.fullname}
                            photo={senderProfile.photo}
                            size="h-7 w-7"
                          />
                        )}

                        <div
                          className={`flex max-w-[86%] flex-col ${
                            mine
                              ? "items-end"
                              : "items-start"
                          }`}
                        >
                          {!mine && (
                            <span className="mb-1 ml-2 text-[10px] font-bold text-[#28664A]">
                              {senderProfile.fullname}
                            </span>
                          )}

                          <div
                            className={`relative min-w-[78px] rounded-[10px] px-2.5 pb-1.5 pt-2 shadow-[0_2px_5px_rgba(15,50,30,.10)] ${
                              mine
                                ? "rounded-br-[3px] border border-emerald-300/30 bg-gradient-to-br from-[#065F46] via-[#047857] to-[#059669] text-white shadow-[0_3px_10px_rgba(6,78,59,.24)]"
                                : "rounded-bl-[3px] border border-[#E8E3DA] bg-[#FFFCF7] text-[#193D2B]"
                            }`}
                          >
                            {mine && (
                              <button
                                type="button"
                                onClick={() =>
                                  void deleteMessage(message)
                                }
                                disabled={
                                  deletingMessageId === message.id
                                }
                                title="Hapus pesan"
                                aria-label="Hapus pesan ini"
                                className="absolute -right-1.5 -top-2 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-[#D5E6DA] bg-white text-rose-500 opacity-100 shadow-sm transition hover:bg-rose-50 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                              >
                                {deletingMessageId === message.id ? (
                                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-rose-200 border-t-rose-500" />
                                ) : (
                                  <Trash2 className="h-3 w-3" />
                                )}
                              </button>
                            )}

                            <div className="whitespace-pre-wrap break-words text-[12px] leading-[1.6]">
                              {message.message}
                            </div>

                            <div className="mt-1 flex items-center justify-end gap-1 pl-3">
                              <span
                                className={`text-[9px] ${
                                  mine
                                    ? "text-white/75"
                                    : "text-[#718C7C]"
                                }`}
                              >
                                {formatTime(message.createdAt)}
                              </span>

                              {mine &&
                                (message.readAt ? (
                                  <CheckCheck className="h-3.5 w-3.5 text-emerald-200" />
                                ) : (
                                  <Check className="h-3.5 w-3.5 text-white/80" />
                                ))}
                            </div>
                          </div>

                          {mine && message.readAt && (
                            <span className="mt-0.5 mr-1 text-[9px] text-[#477A5C]">
                              Sudah dibaca
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div ref={messagesEndRef} />
              </div>

              <footer className="relative z-20 shrink-0 border-t border-[#D5E5D9] bg-[#EDF4EF] px-2.5 py-2.5 pb-[calc(.625rem+env(safe-area-inset-bottom))] sm:px-3">
                {showEmojiPicker && (
                  <div className="mb-2 rounded-2xl border border-[#D1E3D6] bg-white p-3 shadow-[0_8px_25px_rgba(6,78,59,.12)]">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#35664B]">
                        Pilih emoji
                      </span>

                      <button
                        type="button"
                        onClick={() => setShowEmojiPicker(false)}
                        className="rounded-full p-1 text-[#789181] hover:bg-[#EAF3EC]"
                        aria-label="Tutup emoji"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mgb-chat-scroll grid max-h-36 grid-cols-8 gap-1 overflow-y-auto">
                      {EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            setMessageInput(
                              (previous) => previous + emoji,
                            );

                            inputRef.current?.focus();
                          }}
                          className="flex h-8 items-center justify-center rounded-lg text-lg transition hover:bg-[#E4F2E8] active:scale-90"
                          aria-label={`Tambah emoji ${emoji}`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setShowEmojiPicker((value) => !value)
                    }
                    aria-label="Pilih emoji"
                    aria-expanded={showEmojiPicker}
                    className={`mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${
                      showEmojiPicker
                        ? "bg-[#D6EBDD] text-[#065F46]"
                        : "text-[#527563] hover:bg-white/70"
                    }`}
                  >
                    <Smile className="h-[23px] w-[23px]" />
                  </button>

                  <div className="flex min-h-11 min-w-0 flex-1 items-center rounded-[24px] border border-[#D4E3D8] bg-white px-3 shadow-[0_1px_2px_rgba(0,0,0,.04)] focus-within:border-[#7DB494]">
                    <input
                      ref={inputRef}
                      value={messageInput}
                      onChange={(event) =>
                        setMessageInput(event.target.value)
                      }
                      onKeyDown={handleMessageKeyDown}
                      placeholder="Ketik pesan"
                      maxLength={5000}
                      disabled={sending}
                      className="min-w-0 flex-1 bg-transparent py-2.5 text-xs text-[#193D2B] outline-none placeholder:text-[#829A89]"
                    />

                    {messageInput.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setMessageInput("")}
                        aria-label="Hapus teks"
                        className="ml-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#789181] hover:bg-[#EAF3EC]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void sendMessage()}
                    disabled={
                      sending || !messageInput.trim()
                    }
                    aria-label="Kirim pesan"
                    className="mb-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#065F46] via-[#047857] to-[#059669] text-white shadow-[0_4px_12px_rgba(6,78,59,.25)] transition hover:from-[#064E3B] hover:via-[#065F46] hover:to-[#047857] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {sending ? (
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    ) : (
                      <Send className="h-[18px] w-[18px]" />
                    )}
                  </button>
                </div>

                <div className="mt-1.5 flex items-center justify-between px-2 text-[9px] text-[#789181]">
                  <span>Enter untuk mengirim</span>
                  <span>{messageInput.length}/5000</span>
                </div>
              </footer>
            </>
          ) : (
            <>
              <div className="shrink-0 border-b border-[#DCE9DF] bg-white px-3 py-3 dark:border-emerald-900/60 dark:bg-[#0D1D14]">
                <div className="flex items-center gap-2.5 rounded-full border border-[#D5E5D9] bg-[#F1F7F2] px-3.5 py-2.5 transition focus-within:border-[#91BFA1] focus-within:bg-white dark:border-emerald-900/70 dark:bg-[#14291D] dark:focus-within:border-emerald-600 dark:focus-within:bg-[#193524]">
                  <Search className="h-[17px] w-[17px] shrink-0 text-[#648472] dark:text-emerald-300/70" />

                  <input
                    value={search}
                    onChange={(event) =>
                      setSearch(event.target.value)
                    }
                    placeholder="Cari nama atau pesan..."
                    className="min-w-0 flex-1 bg-transparent text-xs text-[#234B35] outline-none placeholder:text-[#829A89] dark:text-emerald-50 dark:placeholder:text-emerald-200/40"
                  />

                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      aria-label="Hapus pencarian"
                    >
                      <X className="h-4 w-4 text-[#648472] dark:text-emerald-300/70" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mgb-chat-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain bg-white dark:bg-[#0D1D14]">
                {filteredConversations.length > 0 && (
                  <section>
                    <SectionLabel
                      count={filteredConversations.length}
                    >
                      Percakapan
                    </SectionLabel>

                    {filteredConversations.map((conversation) => {
                      const person =
                        conversation.participants.find(
                          (participant) =>
                            participant.id !== currentUser?.id,
                        );

                      if (!person) return null;

                      const personProfile = users.find(
                        (user) => user.id === person.id,
                      );

                      const personPhoto =
                      person.photo ||
                      personProfile?.photo ||
                      (
                      conversation.lastMessage?.senderId === person.id
                      ? conversation.lastMessage.senderPhoto
                      : null
                      ) ||
                      null;

                      const last = conversation.lastMessage;

                      const isUnread = Boolean(
                        last &&
                          last.senderId !== currentUser?.id &&
                          !last.readAt,
                      );

                      const lastPreview = getMessagePreview(
                        last?.message,
                      );

                      return (
                        <button
                          key={conversation.id}
                          type="button"
                          onClick={() =>
                            void openConversation(conversation.id)
                          }
                          className={`flex w-full items-center gap-3 px-3.5 py-3 text-left transition hover:bg-[#EFF7F1] active:bg-[#E3F1E7] dark:hover:bg-emerald-900/25 dark:active:bg-emerald-900/40 ${
                            isUnread
                              ? "bg-[#F5FAF6] dark:bg-emerald-950/35"
                              : ""
                          }`}
                        >
                          <div className="relative shrink-0">
                            <UserAvatar
                              id={person.id}
                              fullname={
                                person.fullname ||
                                personProfile?.fullname
                              }
                              photo={personPhoto}
                              size="h-[49px] w-[49px]"
                            />

                            <span
                              className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white dark:border-[#0D1D14] ${
                                person.online
                                  ? "bg-[#34D399]"
                                  : "bg-[#B8C9BD]"
                              }`}
                            />
                          </div>

                          <div className="min-w-0 flex-1 border-b border-[#E5EEE7] pb-3 dark:border-emerald-900/50">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`truncate text-[12px] ${
                                  isUnread
                                    ? "font-extrabold text-[#123D2C] dark:text-emerald-50"
                                    : "font-bold text-[#355B43] dark:text-emerald-100/90"
                                }`}
                              >
                                {person.fullname ||
                                  personProfile?.fullname ||
                                  "Pengguna"}
                              </span>

                              <span
                                className={`shrink-0 text-[9px] ${
                                  isUnread
                                    ? "font-bold text-[#047857] dark:text-emerald-300"
                                    : "text-[#829A89] dark:text-emerald-200/50"
                                }`}
                              >
                                {formatConversationTime(
                                  last?.createdAt,
                                )}
                              </span>
                            </div>

                            <div className="mt-1.5 flex items-center gap-1.5">
                              {last?.senderId === currentUser?.id &&
                                (last.readAt ? (
                                  <CheckCheck className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                                ) : (
                                  <Check className="h-3.5 w-3.5 shrink-0 text-[#789181] dark:text-emerald-300/60" />
                                ))}

                              <span
                                className={`min-w-0 flex-1 truncate text-[10px] ${
                                  isUnread
                                    ? "font-bold text-[#456650] dark:text-emerald-100/90"
                                    : "text-[#829A89] dark:text-emerald-200/55"
                                }`}
                              >
                                {last
                                  ? `${
                                      last.senderId === currentUser?.id
                                        ? "Anda: "
                                        : ""
                                    }${lastPreview}`
                                  : "Mulai percakapan"}
                              </span>

                              {isUnread && (
                                <span className="mgb-chat-pop flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#065F46] to-[#059669] px-1 text-[9px] font-extrabold text-white shadow-sm">
                                  1
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </section>
                )}

                <section>
                  <SectionLabel count={filteredUsers.length}>
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5" />
                      Semua pengguna
                    </span>
                  </SectionLabel>

                  {loadingUsers && users.length === 0 && (
                    <div className="space-y-4 px-4 py-3">
                      {[1, 2, 3].map((item) => (
                        <div
                          key={item}
                          className="flex animate-pulse items-center gap-3"
                        >
                          <div className="h-12 w-12 rounded-full bg-[#E5EEE7] dark:bg-emerald-950/80" />

                          <div className="flex-1 space-y-2">
                            <div className="h-3 w-28 rounded-full bg-[#E5EEE7] dark:bg-emerald-950/80" />
                            <div className="h-2 w-20 rounded-full bg-[#EDF4EF] dark:bg-emerald-950/60" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {!loadingUsers &&
                    filteredUsers.length === 0 && (
                      <div className="px-5 py-10 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EDF5EF] text-[#648472] dark:bg-emerald-950/70 dark:text-emerald-300/60">
                          <Search className="h-5 w-5" />
                        </div>

                        <p className="mt-3 text-xs font-bold text-[#355B43] dark:text-emerald-100">
                          Pengguna tidak ditemukan
                        </p>

                        <p className="mt-1 text-[10px] text-[#829A89] dark:text-emerald-200/50">
                          Coba kata pencarian yang lain.
                        </p>
                      </div>
                    )}

                  {filteredUsers.map((user) => (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() =>
                        void startConversation(user.id)
                      }
                      className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition hover:bg-[#EFF7F1] active:bg-[#E3F1E7] dark:hover:bg-emerald-900/25 dark:active:bg-emerald-900/40"
                    >
                      <div className="relative shrink-0">
                        <UserAvatar
                          id={user.id}
                          fullname={user.fullname}
                          photo={user.photo}
                          size="h-[47px] w-[47px]"
                        />

                        <span
                          className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white dark:border-[#0D1D14] ${
                            user.online
                              ? "bg-[#34D399]"
                              : "bg-[#B8C9BD]"
                          }`}
                        />
                      </div>

                      <div className="min-w-0 flex-1 border-b border-[#E5EEE7] pb-3 dark:border-emerald-900/50">
                        <div className="truncate text-xs font-bold text-[#234B35] dark:text-emerald-50">
                          {user.fullname}
                        </div>

                        <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[10px] text-[#829A89] dark:text-emerald-200/55">
                          <span className="truncate">
                            {getRoleLabel(user.role)}
                          </span>

                          {user.outlet?.name && (
                            <>
                              <span>·</span>

                              <span className="truncate">
                                {user.outlet.name}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-full px-2 py-1 text-[8px] font-extrabold ${
                          user.online
                            ? "bg-[#DDF4E5] text-[#087443] dark:bg-emerald-900/60 dark:text-emerald-300"
                            : "bg-[#EDF2EE] text-[#829187] dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        {user.online ? "ONLINE" : "OFFLINE"}
                      </span>
                    </button>
                  ))}
                </section>
              </div>

              <footer className="flex shrink-0 items-center justify-between border-t border-[#DCE9DF] bg-[#F1F7F2] px-4 py-3 dark:border-emerald-900/60 dark:bg-[#10251B]">
                <div className="flex items-center gap-2 text-[9px] text-[#648472] dark:text-emerald-200/60">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#047857] dark:text-emerald-400" />
                  MGB ERP Internal Chat
                </div>

                <div className="flex items-center gap-1.5 text-[9px] font-bold text-[#087443] dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                  Aktif
                  <ChevronDown className="ml-0.5 h-3.5 w-3.5 text-[#829A89] dark:text-emerald-200/50" />
                </div>
              </footer>
            </>
          )}
        </section>
      )}
    </>
  );
}
