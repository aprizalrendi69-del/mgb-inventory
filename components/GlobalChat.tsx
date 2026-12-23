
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

function getAvatarTone(_id: number) {
  return "mgb-chat-avatar-fallback";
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

function CallHistoryCard({ event, createdAt, mine }: {
  event: CallHistoryEvent;
  createdAt: string;
  mine: boolean;
}) {
  const video = event.mediaMode?.toUpperCase() === "VIDEO";
  const missed = event.type === "MISSED_CALL";
  const declined = event.type === "DECLINED_CALL";
  const title = missed ? "Panggilan tidak terjawab" : declined ? "Panggilan ditolak" : "Panggilan selesai";
  const detail = missed ? `Panggilan ${video ? "video" : "suara"} tidak terjawab`
    : declined ? `${event.actorName || "Penerima"} menolak panggilan`
    : `Panggilan ${video ? "video" : "suara"} · ${formatCallHistoryDuration(event.durationSeconds)}`;
  return (
    <div className={`mgb-call-row flex w-full ${mine ? "justify-end" : "justify-start"}`}>
      <div role="status" aria-label={title} className="mgb-call-bubble flex items-center gap-3 rounded-xl px-3 py-2.5">
        <span className={`mgb-call-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${missed ? "mgb-call-missed" : ""}`}>
          {video ? <Video className="h-5 w-5" /> : <PhoneMissed className="h-5 w-5" />}
        </span>
        <div className="min-w-0">
          <div className="text-sm font-semibold">{title}</div>
          <div className="mgb-call-detail text-xs">{detail}</div>
          <div className="mgb-call-detail mt-1 text-[10px]">{formatTime(event.createdAt || createdAt)}</div>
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
      @keyframes mgb-chat-pop { from { transform: scale(.8); opacity: .4; } to { transform: scale(1); opacity: 1; } }
      @keyframes mgb-chat-shake { 0%,100% { transform: rotate(0); } 25%,75% { transform: rotate(-5deg); } 50% { transform: rotate(5deg); } }
      @keyframes mgb-chat-pulse { 0%,100% { box-shadow: 0 6px 22px color-mix(in srgb, var(--erp-brand, #047857) 28%, transparent); } 50% { box-shadow: 0 6px 28px color-mix(in srgb, var(--erp-brand, #047857) 42%, transparent); } }
      .mgb-chat-pop { animation: mgb-chat-pop .22s ease-out; }
      .mgb-chat-shake { animation: mgb-chat-shake .65s ease-in-out; }
      .mgb-chat-pulse { animation: mgb-chat-pulse 2.4s infinite; }
      .mgb-chat-theme, .mgb-chat-launcher, .mgb-chat-notice {
        --chat-panel: var(--erp-panel, #ffffff);
        --chat-text: var(--erp-text, #252b29);
        --chat-muted: var(--erp-muted, #64736b);
        --chat-line: var(--erp-line, #dce5df);
        --chat-hover: var(--erp-hover, #e9f2ec);
        --chat-accent: var(--erp-accent, #047857);
        --chat-brand: var(--erp-brand, #047857);
        color: var(--chat-text);
      }
      .mgb-chat-theme { background: var(--chat-panel); border-color: var(--chat-line); }
      .mgb-chat-theme .mgb-chat-wallpaper {
        position: relative; isolation: isolate;
        background-color: var(--erp-wall-base, #e8f0e9);
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='144' height='144' viewBox='0 0 144 144' fill='none' stroke='%237c8b83' stroke-opacity='.16' stroke-width='1.3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M14 18q-5-8-10 0t10 0z M49 13l7 7-7 7-7-7z M88 10q9 0 9 8t-9 8-9-8 9-8z M116 36l8-5 8 5-8 5z M19 56q9-9 18 0v12H19z M57 47l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z M94 54q-9 3-7 12t12 7l5-4-2-11z M119 87l13-13m-13 0 13 13 M10 102q7-9 14 0t14 0 M49 92h18v14H49z M49 92l9 8 9-8 M88 103q8-9 16 0l-8 9z M121 119q-5-8-10 0t10 0z M27 130l5-5 5 5-5 5z M72 124q-4 5 0 10t8-5-8-5z'/%3E%3C/svg%3E");
        background-size: 144px 144px;
      }
      .mgb-chat-theme .mgb-chat-scroll { scrollbar-width: thin; scrollbar-color: var(--chat-line) transparent; }
      .mgb-chat-theme .mgb-chat-scroll::-webkit-scrollbar { width: 6px; }
      .mgb-chat-theme .mgb-chat-scroll::-webkit-scrollbar-thumb { background: var(--chat-line); border-radius: 99px; }
      .mgb-chat-theme .mgb-chat-header, .mgb-chat-launcher .mgb-chat-brand {
        background: linear-gradient(125deg, color-mix(in srgb, var(--chat-brand) 85%, #101814), var(--chat-brand));
        color: #fff;
      }
      .mgb-chat-theme .mgb-chat-sidebar, .mgb-chat-theme .mgb-chat-composer,
      .mgb-chat-theme .mgb-chat-list, .mgb-chat-theme .mgb-chat-search,
      .mgb-chat-theme .mgb-chat-list-footer, .mgb-chat-theme .mgb-chat-popover,
      .mgb-chat-theme .mgb-chat-empty { background: var(--chat-panel); color: var(--chat-text); border-color: var(--chat-line); }
      .mgb-chat-theme .mgb-chat-field { background: var(--chat-hover); border-color: var(--chat-line); color: var(--chat-text); }
      .mgb-chat-theme .mgb-chat-field input { color: var(--chat-text); }
      .mgb-chat-theme .mgb-chat-field input::placeholder { color: var(--chat-muted); }
      .mgb-chat-theme .mgb-chat-incoming { background: var(--chat-panel); color: var(--chat-text); border-color: var(--chat-line); }
      .mgb-chat-theme .mgb-chat-outgoing, .mgb-chat-theme .mgb-chat-send {
        background: linear-gradient(135deg, color-mix(in srgb, var(--chat-brand) 82%, #111b17), var(--chat-brand)); color: white; border-color: transparent;
      }
      .mgb-chat-theme .mgb-chat-name { color: var(--chat-text); }
      .mgb-chat-theme .mgb-chat-muted { color: var(--chat-muted); }
      .mgb-chat-theme .mgb-chat-row { color: var(--chat-text); border-color: var(--chat-line); }
      .mgb-chat-theme .mgb-chat-row:hover, .mgb-chat-theme .mgb-chat-row[aria-current="true"] { background: var(--chat-hover); }
      .mgb-chat-theme .mgb-chat-chip { background: var(--chat-hover); color: var(--chat-text); border-color: var(--chat-line); }
      .mgb-chat-theme .mgb-chat-system-label > span { background: var(--chat-panel); color: var(--chat-muted); border-color: var(--chat-line); }
      .mgb-chat-notice { background: var(--chat-panel); border-color: var(--chat-line); }
      .mgb-chat-theme .mgb-chat-accent { color: var(--chat-accent); }
      .mgb-chat-theme .mgb-chat-row { border-radius: 10px; margin: 2px 6px; width: calc(100% - 12px); }
      .mgb-chat-theme .mgb-chat-row > div:nth-child(2) { border-color: var(--chat-line); }
      .mgb-chat-theme .mgb-chat-composer { box-shadow: 0 -2px 12px color-mix(in srgb, var(--chat-brand) 7%, transparent); }
      .mgb-chat-theme .mgb-chat-incoming { box-shadow: 0 1px 3px rgba(0,0,0,.12); }
      .mgb-chat-theme .mgb-chat-popover button { color: var(--chat-text); }
      .mgb-chat-theme .mgb-chat-system-label { background: transparent; }
      .mgb-chat-theme .mgb-chat-system-label > span { border-color: var(--chat-line); }
      .mgb-chat-launcher > button { border-color: var(--chat-line); }
      .mgb-chat-launcher > button:not(.mgb-chat-brand) { background: var(--chat-panel); }
      .mgb-chat-launcher > button > span:first-child { background: var(--chat-brand); }

      @media (min-width: 768px) {
        .mgb-chat-standalone:has(.mgb-pesan-sidebar) { flex-direction: row; }
        .mgb-pesan-sidebar { width: clamp(300px, 30vw, 410px); }
      }
      .mgb-pesan-room .mgb-chat-wallpaper { padding-left: clamp(16px, 4vw, 72px); padding-right: clamp(16px, 4vw, 72px); }
      /* WhatsApp-style conversation surfaces. Theme tokens are resolved at the
         document root, so changing ERP theme or dark mode updates immediately. */
      .mgb-chat-theme, .mgb-chat-launcher, .mgb-chat-notice {
        --chat-out: var(--erp-brand, #303030);
        --chat-out-ink: #fff;
        --chat-out-muted: rgba(255,255,255,.78);
        --chat-out-check: rgba(255,255,255,.85);
      }
      html[data-theme="dark"] .mgb-chat-theme,
      html.dark .mgb-chat-theme {
        --chat-out: var(--erp-brand-light, #e5e5e5);
        --chat-out-ink: #171717;
        --chat-out-muted: rgba(0,0,0,.65);
        --chat-out-check: rgba(0,0,0,.72);
      }
      .mgb-chat-theme .mgb-chat-header {
        background: var(--chat-panel) !important; color: var(--chat-text) !important;
        border-bottom: 1px solid var(--chat-line); min-height: 64px;
      }
      .mgb-chat-theme .mgb-chat-header button { color: var(--chat-text); }
      .mgb-chat-theme .mgb-chat-header button:hover { background: var(--chat-hover); }
      .mgb-chat-theme .mgb-chat-header .mgb-header-muted { color: var(--chat-muted) !important; }
      .mgb-chat-theme .mgb-chat-wallpaper {
        background-color: var(--erp-wall-base, var(--chat-hover));
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180' fill='none' stroke='%23888888' stroke-opacity='.19' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 18q7-9 14 0t-14 0z M51 9l8 7-8 7-8-7z M92 12q10 0 10 9t-10 9-10-9 10-9z M139 14l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z M16 58h20v15H16z M16 58l10 8 10-8 M61 50q-8 8 0 16t16 0 M105 55l11-6 11 6-11 6z M150 64l12 12m-12 0 12-12 M9 105q9-10 18 0t18 0 M56 94h19v16H56z M60 99h11 M60 104h7 M100 98q-8 9 0 17t16 0 M143 101l6-10 6 10-6 10z M23 143q-7-8-13 0t13 0z M55 135l9 8-9 8-9-8z M94 140q8-10 16 0l-8 10z M139 138h17v13h-17z M139 138l8 7 9-7 M170 166l5 5 M77 169l4-5'/%3E%3C/svg%3E") !important;
        background-size: 180px 180px !important;
      }
      .mgb-chat-theme .mgb-chat-outgoing {
        background: var(--chat-out) !important; color: var(--chat-out-ink) !important;
        border: 0 !important; border-radius: 9px 2px 9px 9px;
        box-shadow: 0 1px 2px rgba(0,0,0,.16) !important;
      }
      .mgb-chat-theme .mgb-chat-outgoing .mgb-message-time { color: var(--chat-out-muted) !important; }
      .mgb-chat-theme .mgb-chat-outgoing .mgb-message-check { color: var(--chat-out-check) !important; }
      .mgb-chat-theme .mgb-chat-incoming {
        background: var(--chat-panel) !important; color: var(--chat-text) !important;
        border: 0 !important; border-radius: 2px 9px 9px 9px;
        box-shadow: 0 1px 2px rgba(0,0,0,.13) !important;
      }
      .mgb-chat-theme .mgb-pesan-bubble { font-size: 14px; }
      .mgb-chat-theme .mgb-call-row { padding: 3px 0; }
      .mgb-chat-theme .mgb-call-bubble {
        max-width: min(320px, 85%); background: var(--chat-panel); color: var(--chat-text);
        box-shadow: 0 1px 2px rgba(0,0,0,.15); border: 1px solid var(--chat-line);
      }
      .mgb-chat-theme .mgb-call-icon { background: var(--chat-hover); color: var(--chat-accent); }
      .mgb-chat-theme .mgb-call-missed { color: #dc5656; }
      .mgb-chat-theme .mgb-call-detail { color: var(--chat-muted); }
      .mgb-chat-theme .mgb-chat-composer { background: var(--chat-panel) !important; border-color: var(--chat-line) !important; }
      .mgb-chat-theme .mgb-chat-composer input { color: var(--chat-text) !important; }
      .mgb-chat-theme .mgb-chat-composer input::placeholder { color: var(--chat-muted) !important; }
      .mgb-chat-theme .mgb-chat-send, .mgb-chat-launcher .mgb-chat-brand {
        background: var(--chat-out) !important; color: var(--chat-out-ink) !important;
      }
      .mgb-chat-theme .mgb-chat-system-label { position: static; }
      .mgb-chat-theme .mgb-chat-row[aria-current="true"] { background: var(--chat-hover) !important; }
      .mgb-chat-theme .mgb-chat-row { border-radius: 0; margin: 0; width: 100%; }
      .mgb-chat-theme .mgb-chat-row:hover { background: var(--chat-hover) !important; }
      .mgb-chat-theme .mgb-chat-header .mgb-header-muted { color: var(--chat-muted) !important; }
      .mgb-chat-theme .mgb-chat-field { background: var(--chat-hover) !important; border-color: var(--chat-line) !important; }
      .mgb-chat-theme .mgb-chat-field:focus-within { border-color: var(--chat-accent) !important; }
      .mgb-chat-theme .mgb-chat-field input { font-size: 14px; }
      .mgb-chat-theme .mgb-chat-list .mgb-chat-row { color: var(--chat-text); }
      .mgb-chat-theme .mgb-chat-list .mgb-chat-row > div:nth-child(2) { border-color: var(--chat-line) !important; }
      .mgb-chat-theme .mgb-chat-list .mgb-chat-row span { color: var(--chat-muted); }
      .mgb-chat-theme .mgb-chat-list .mgb-chat-row .mgb-chat-name { color: var(--chat-text); }
      .mgb-chat-theme .mgb-chat-list .mgb-chat-row[aria-current="true"] { background: var(--chat-hover) !important; }
      .mgb-chat-theme .mgb-pesan-bubble > div:first-of-type { font-size: 14px; line-height: 1.45; }
      .mgb-chat-theme .mgb-chat-wallpaper { padding-top: 16px; padding-bottom: 16px; }
      .mgb-chat-theme .mgb-chat-system-label { margin-bottom: 12px; }
      .mgb-chat-theme .mgb-chat-system-label > span { box-shadow: none; }
      .mgb-chat-theme .mgb-chat-composer { padding: 10px 16px; }
      .mgb-chat-theme .mgb-chat-header .mgb-header-muted { color: var(--chat-muted) !important; }
      .mgb-chat-theme .mgb-chat-header .text-emerald-200 { color: var(--chat-accent) !important; }
      .mgb-chat-theme .mgb-chat-outgoing .mgb-message-time { color: var(--chat-out-muted) !important; }
      .mgb-chat-theme .mgb-chat-avatar-fallback {
        background: var(--chat-hover); color: var(--chat-accent);
      }
      .mgb-chat-theme .mgb-unread { background: var(--chat-out); color: var(--chat-out-ink); }
      .mgb-chat-theme .mgb-chat-header [class*="bg-white/10"] { background: var(--chat-hover); }
      .mgb-chat-theme .mgb-chat-header [class*="border-[#064E3B]"] { border-color: var(--chat-panel); }
      .mgb-chat-theme .mgb-chat-header button { color: var(--chat-text); }
      .mgb-chat-theme .mgb-chat-header button svg { color: inherit; }
      .mgb-chat-theme .mgb-chat-header button:hover { background: var(--chat-hover); }
      @media (prefers-reduced-motion: reduce) { .mgb-chat-pop,.mgb-chat-shake,.mgb-chat-pulse { animation: none !important; } }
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
          ? "bg-[var(--erp-panel-tone-ebe9ed)]"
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
      <span className="text-[10px] font-extrabold uppercase tracking-[.14em] text-[var(--erp-muted)]">
        {children}
      </span>

      {count !== undefined && (
        <span className="rounded-full bg-[var(--erp-hover)] px-2 py-1 text-[10px] font-bold text-[var(--erp-text)]">
          {count}
        </span>
      )}
    </div>
  );
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function GlobalChat({
  launcherMode = "floating",
}: {
  currentUser?: unknown;
  launcherMode?: "floating" | "hidden" | "pesan" | "discuss";
}) {
  const standalone = launcherMode === "pesan" || launcherMode === "discuss";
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

  useEffect(() => {
    setOpen(standalone);
    setMinimized(false);
  }, [standalone, launcherMode]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const requestGenerationRef = useRef(0);
  const conversationIdRef = useRef<number | null>(null);

  const previousLatestRef = useRef<Record<number, number>>({});
  const initializedLatestRef = useRef(false);

  // Chat requests share a lifetime. A 401 means the session has ended
  // (including logout in another tab); stop all chat polling and requests.
  const chatSessionEndedRef = useRef(false);
  const chatControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    chatControllerRef.current = controller;
    chatSessionEndedRef.current = false;

    const stop = () => {
      chatSessionEndedRef.current = true;
      controller.abort();
    };

    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, []);

  const chatFetch = useCallback(async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const controller = chatControllerRef.current;
    if (chatSessionEndedRef.current || !controller || controller.signal.aborted) {
      throw new DOMException("Chat session ended", "AbortError");
    }

    const response = await fetch(input, { ...init, signal: controller.signal });
    if (response.status === 401) {
      chatSessionEndedRef.current = true;
      controller.abort();
      throw new DOMException("Chat session ended", "AbortError");
    }
    return response;
  }, []);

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

      const response = await chatFetch("/api/chat/users", {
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
      if (chatSessionEndedRef.current || (err instanceof Error && err.name === "AbortError")) return;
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
  }, [chatFetch]);

  // ===================================================
  // LOAD CONVERSATIONS
  // ===================================================

  const loadConversations = useCallback(
    async (silent = false) => {
      if (conversationsRequestInFlightRef.current) return;

      conversationsRequestInFlightRef.current = true;

      try {
        const response = await chatFetch(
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
        if (chatSessionEndedRef.current || (err instanceof Error && err.name === "AbortError")) return;
        console.error("loadConversations:", err);

        if (!silent) {
          setError("Gagal mengambil percakapan.");
        }
      } finally {
        conversationsRequestInFlightRef.current = false;
      }
    },
    [chatFetch],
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
        const response = await chatFetch("/api/chat/read", {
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
        if (chatSessionEndedRef.current || (err instanceof Error && err.name === "AbortError")) return;
        console.error("markAsRead:", err);
      }
    },
    [chatFetch],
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

        const response = await chatFetch(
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
        if (chatSessionEndedRef.current || (err instanceof Error && err.name === "AbortError")) return;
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
    [chatFetch, scrollToBottom],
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

        const response = await chatFetch(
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
        if (chatSessionEndedRef.current || (err instanceof Error && err.name === "AbortError")) return;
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
    [chatFetch, markAsRead, scrollToBottom],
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

        const response = await chatFetch(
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
        if (chatSessionEndedRef.current || (err instanceof Error && err.name === "AbortError")) return;
        console.error("startConversation:", err);

        setError(
          err instanceof Error
            ? err.message
            : "Gagal membuat percakapan.",
        );
      }
    },
    [chatFetch, conversations, loadConversations, openConversation],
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

      const response = await chatFetch("/api/chat/messages", {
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
      if (chatSessionEndedRef.current || (err instanceof Error && err.name === "AbortError")) return;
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
      chatFetch,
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

        const response = await chatFetch(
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
        if (chatSessionEndedRef.current || (err instanceof Error && err.name === "AbortError")) return;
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
      chatFetch,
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

      const response = await chatFetch(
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
      if (chatSessionEndedRef.current || (err instanceof Error && err.name === "AbortError")) return;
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
      chatFetch,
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
      if (!active || chatSessionEndedRef.current) return;

      if (document.visibilityState === "visible") {
        await Promise.all([
          loadUsers(true),
          loadConversations(true),
        ]);
      }

      if (active && !chatSessionEndedRef.current) {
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
      if (!active || chatSessionEndedRef.current) return;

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

      if (active && !chatSessionEndedRef.current) {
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
        } else if (open && !standalone) {
          setOpen(false);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () =>
      window.removeEventListener("keydown", onKeyDown);
  }, [open, showEmojiPicker, menuOpen, standalone]);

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

  const conversationList = (
    <>
              <div className="mgb-chat-search shrink-0 border-b border-[#DCE9DF] bg-card px-3 py-3 dark:border-emerald-900/60 dark:bg-[var(--erp-tone-16101a)]">
                <div className="mgb-chat-field flex items-center gap-2.5 rounded-full border border-[#D5E5D9] bg-[#F1F7F2] px-3.5 py-2.5 transition focus-within:border-[#91BFA1] focus-within:bg-white dark:border-emerald-900/70 dark:bg-[var(--erp-tone-1f1825)] dark:focus-within:border-emerald-600 dark:focus-within:bg-[var(--erp-tone-281e30)]">
                  <Search className="h-[17px] w-[17px] shrink-0 text-[var(--erp-muted)]" />

                  <input
                    value={search}
                    onChange={(event) =>
                      setSearch(event.target.value)
                    }
                    placeholder="Cari nama atau pesan..."
                    className="min-w-0 flex-1 bg-transparent text-xs mgb-chat-name outline-none placeholder:text-[var(--erp-muted)] dark:text-emerald-50 dark:placeholder:text-emerald-200/40"
                  />

                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      aria-label="Hapus pencarian"
                    >
                      <X className="h-4 w-4 text-[var(--erp-muted)]" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mgb-chat-list mgb-chat-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain bg-card dark:bg-[var(--erp-tone-16101a)]">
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
                          aria-current={selectedConversationId === conversation.id ? "true" : undefined}
                          className={`mgb-chat-row flex w-full items-center gap-3 px-3.5 py-3 text-left transition ${
                            launcherMode === "pesan" && selectedConversationId === conversation.id
                              ? "bg-[var(--erp-hover)]"
                              : isUnread
                              ? "bg-[var(--erp-hover)]"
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
                              className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white dark:border-[var(--erp-tone-16101a)] ${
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
                                    ? "font-extrabold mgb-chat-name"
                                    : "font-bold mgb-chat-name"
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
                                    : "mgb-chat-muted"
                                }`}
                              >
                                {formatConversationTime(
                                  last?.createdAt,
                                )}
                              </span>
                            </div>

                            <div className="mt-1.5 flex items-center gap-1.5">
                              {last != null &&
  currentUser?.id != null &&
  last.senderId === currentUser.id &&
  (last.readAt ? (
                                  <CheckCheck className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                                ) : (
                                  <Check className="h-3.5 w-3.5 shrink-0 text-[var(--erp-muted)] dark:text-emerald-300/60" />
                                ))}

                              <span
                                className={`min-w-0 flex-1 truncate text-[10px] ${
                                  isUnread
                                    ? "font-bold text-[var(--erp-text)]"
                                    : "mgb-chat-muted"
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
                                <span className="mgb-chat-pop mgb-unread flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full px-1 text-[9px] font-extrabold shadow-sm">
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
                            <div className="h-2 w-20 rounded-full bg-[var(--erp-panel-tone-f1eff2)] dark:bg-emerald-950/60" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {!loadingUsers &&
                    filteredUsers.length === 0 && (
                      <div className="px-5 py-10 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EDF5EF] text-[#81677D] dark:bg-emerald-950/70 dark:text-emerald-300/60">
                          <Search className="h-5 w-5" />
                        </div>

                        <p className="mt-3 text-xs font-bold text-[var(--erp-text)]">
                          Pengguna tidak ditemukan
                        </p>

                        <p className="mt-1 text-[10px] mgb-chat-muted">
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
                      className="mgb-chat-row flex w-full items-center gap-3 px-3.5 py-3 text-left transition hover:bg-[#EFF7F1] active:bg-[var(--erp-panel-tone-eae7ed)] dark:hover:bg-emerald-900/25 dark:active:bg-emerald-900/40"
                    >
                      <div className="relative shrink-0">
                        <UserAvatar
                          id={user.id}
                          fullname={user.fullname}
                          photo={user.photo}
                          size="h-[47px] w-[47px]"
                        />

                        <span
                          className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white dark:border-[var(--erp-tone-16101a)] ${
                            user.online
                              ? "bg-[#34D399]"
                              : "bg-[#B8C9BD]"
                          }`}
                        />
                      </div>

                      <div className="min-w-0 flex-1 border-b border-[#E5EEE7] pb-3 dark:border-emerald-900/50">
                        <div className="truncate mgb-chat-name text-xs font-bold">
                          {user.fullname}
                        </div>

                        <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[10px] mgb-chat-muted">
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
                            ? "bg-[var(--erp-panel-tone-e9e6eb)] text-[#087443] dark:bg-emerald-900/60 dark:text-emerald-300"
                            : "bg-[#EDF2EE] text-[#829187] dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        {user.online ? "ONLINE" : "OFFLINE"}
                      </span>
                    </button>
                  ))}
                </section>
              </div>

              <footer className="mgb-chat-list-footer flex shrink-0 items-center justify-between border-t border-[#DCE9DF] bg-[#F1F7F2] px-4 py-3 dark:border-emerald-900/60 dark:bg-[var(--erp-tone-1b1421)]">
                <div className="flex items-center gap-2 text-[9px] text-[var(--erp-muted)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#047857] dark:text-emerald-400" />
                  MGB ERP Internal Chat
                </div>

                <div className="flex items-center gap-1.5 text-[9px] font-bold text-[var(--erp-accent)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                  Aktif
                  <ChevronDown className="ml-0.5 h-3.5 w-3.5 mgb-chat-muted" />
                </div>
              </footer>
            </>
  );

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <>
      <GlobalChatStyles />

      {incomingMessagePopup && (
        <div className="mgb-chat-notice fixed right-4 top-4 z-[10020] w-[min(380px,calc(100vw-2rem))] animate-in slide-in-from-top-3 duration-300">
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
            className="flex w-full items-center gap-3 rounded-2xl border border-emerald-200 bg-white/95 p-4 text-left shadow-[0_18px_55px_rgba(6,78,59,.22)] backdrop-blur-xl transition hover:-translate-y-0.5 hover:shadow-[0_22px_60px_rgba(6,78,59,.28)] dark:border-emerald-800 dark:bg-[var(--erp-tone-1b1421)]/95"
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

      {!open && launcherMode === "floating" && (
        <div className="mgb-chat-launcher fixed bottom-5 right-5 z-[9999] sm:bottom-6 sm:right-6">
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setMinimized(false);
            }}
            aria-label="Buka MGB Chat"
            className={`mgb-chat-brand mgb-chat-pulse relative flex h-[60px] w-[60px] items-center justify-center rounded-full shadow-[0_8px_28px_rgba(6,78,59,.38)] transition hover:scale-105 hover:from-[#064E3B] hover:via-[#065F46] hover:to-[#047857] active:scale-95 ${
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
        <div className="mgb-chat-launcher fixed bottom-5 right-5 z-[9999] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="flex h-[56px] items-center gap-3 rounded-full border border-[var(--erp-tone-d4ced8)] bg-card px-3 pr-5 shadow-[0_8px_32px_rgba(6,78,59,.18)] transition hover:-translate-y-0.5"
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
              <span className="block text-xs font-bold text-[var(--erp-text)]">
                MGB Chat
              </span>

              <span className="mt-0.5 block text-[10px] text-[var(--erp-muted)]">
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
            className="flex h-9 w-9 items-center justify-center rounded-full bg-card text-[var(--erp-muted)] shadow-md transition hover:bg-rose-50 hover:text-rose-600"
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
          className={standalone ? "mgb-chat-theme mgb-chat-standalone relative z-10 flex h-full min-h-0 w-full flex-col overflow-hidden bg-card dark:bg-[var(--erp-tone-211c2a)] dark:text-[#f1edf4]" : `mgb-chat-theme fixed bottom-0 left-0 right-0 z-[9999] flex h-[min(820px,100dvh)] flex-col overflow-hidden border border-[var(--erp-tone-d4ced8)] bg-card shadow-[0_15px_70px_rgba(6,78,59,.24)] sm:bottom-5 sm:left-auto sm:right-5 sm:h-[min(760px,calc(100dvh-40px))] sm:w-[440px] sm:max-w-[calc(100vw-40px)] sm:rounded-[18px] ${
            selectedConversationId
              ? ""
              : "dark:border-emerald-950 dark:bg-[var(--erp-tone-16101a)] dark:text-emerald-50"
          }`}
        >
          {launcherMode === "pesan" && (
            <aside className="mgb-chat-sidebar mgb-pesan-sidebar hidden min-h-0 shrink-0 flex-col border-r border-[#d9dee1] dark:border-[var(--erp-tone-403848)] md:flex">
              <div className="flex shrink-0 items-center gap-3 border-b border-[#d9dee1] bg-[var(--erp-panel)] px-4 py-3 dark:border-[var(--erp-tone-403848)] dark:bg-[var(--erp-panel)]">
                <UserAvatar id={currentUser?.id ?? 0} fullname={currentUser?.fullname} photo={currentUser?.photo} size="h-10 w-10" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold mgb-chat-name">{currentUser?.fullname || "MGB Chat"}</div>
                  <div className="text-xs mgb-chat-muted">Pesan internal</div>
                </div>
                <MessagesSquare className="h-5 w-5 mgb-chat-muted" />
              </div>
              {conversationList}
            </aside>
          )}
          <div className={launcherMode === "pesan" ? "mgb-pesan-room flex min-h-0 min-w-0 flex-1 flex-col" : "flex min-h-0 min-w-0 flex-1 flex-col"}>
          <header className={launcherMode === "pesan" && !selectedConversationId ? "mgb-chat-header relative z-20 flex shrink-0 items-center justify-between gap-2 px-3 py-3 sm:px-4 md:hidden" : "mgb-chat-header relative z-20 flex shrink-0 items-center justify-between gap-2 px-3 py-3 sm:px-4"}>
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

                    <div className="mt-0.5 truncate text-[10px] mgb-header-muted">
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
                      {standalone ? (launcherMode === "discuss" ? "Discuss" : "Pesan") : "MGB Chat"}
                      <Sparkles className="h-3.5 w-3.5 text-emerald-200" />
                    </div>

                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] mgb-header-muted">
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
                hideMeetingButton={standalone}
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
                    <div className="mgb-chat-popover absolute right-0 top-10 z-50 w-48 overflow-hidden rounded-xl border border-[var(--erp-tone-ded9e2)] bg-card py-1 text-[var(--erp-text)] shadow-[0_10px_35px_rgba(6,78,59,.2)]">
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

              {!standalone && <button
                type="button"
                onClick={() => setMinimized(true)}
                aria-label="Minimalkan chat"
                className="flex h-9 w-9 items-center justify-center rounded-full mgb-header-muted transition hover:bg-white/10"
              >
                <Minus className="h-5 w-5" />
              </button>}

              {!standalone && <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup chat"
                className="flex h-9 w-9 items-center justify-center rounded-full mgb-header-muted transition hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>}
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
                <div className="mgb-chat-system-label sticky top-0 z-10 mb-4 flex justify-center">
                  <span className="rounded-lg border border-[#E4DCCF] bg-[var(--erp-panel)] px-3 py-1.5 text-center text-[9px] leading-4 text-[var(--erp-muted)] shadow-sm backdrop-blur-sm">
                    <ShieldCheck className="mr-1 inline h-3 w-3" />
                    Pesan komunikasi internal MGB
                  </span>
                </div>

                {loadingMessages && messages.length === 0 && (
                  <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-[var(--erp-muted)]">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--erp-panel)] shadow-sm">
                      <MessagesSquare className="h-5 w-5 animate-pulse text-[#047857]" />
                    </span>

                    <span className="text-xs">
                      Memuat percakapan...
                    </span>
                  </div>
                )}

                {!loadingMessages && messages.length === 0 && (
                  <div className="flex min-h-52 flex-col items-center justify-center px-5 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--erp-panel)] text-[var(--erp-accent)] shadow-sm">
                      <MessageCircle className="h-6 w-6" />
                    </div>

                    <div className="mt-3 text-sm font-bold text-[var(--erp-text)]">
                      Mulai percakapan
                    </div>

                    <p className="mt-1 max-w-[240px] text-[11px] leading-5 text-[var(--erp-muted)]">
                      Kirim pesan pertama kepada{" "}
                      {selectedUser?.fullname || "rekan kerja"}.
                    </p>
                  </div>
                )}

                <div className="relative space-y-2">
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
                          mine={message.senderId === currentUser?.id}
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
                            <span className="mb-1 ml-2 text-[10px] font-bold mgb-chat-accent">
                              {senderProfile.fullname}
                            </span>
                          )}

                          <div
                            className={`mgb-pesan-bubble relative min-w-[78px] rounded-[10px] px-2.5 pb-1.5 pt-2 shadow-[0_2px_5px_rgba(15,50,30,.10)] ${
                              mine
                                ? "mgb-chat-outgoing rounded-br-[3px]"
                                : "mgb-chat-incoming mgb-pesan-incoming rounded-bl-[3px] border border-[#E8E3DA] bg-[#FFFCF7] text-[#2C2135]"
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
                                className="absolute -right-1.5 -top-2 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-[var(--erp-tone-ded9e2)] bg-card text-rose-500 opacity-100 shadow-sm transition hover:bg-rose-50 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                              >
                                {deletingMessageId === message.id ? (
                                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-rose-200 border-t-rose-500" />
                                ) : (
                                  <Trash2 className="h-3 w-3" />
                                )}
                              </button>
                            )}

                            <div className="whitespace-pre-wrap break-words text-[14px] leading-[1.45]">
                              {message.message}
                            </div>

                            <div className="mt-1 flex items-center justify-end gap-1 pl-3">
                              <span
                                className={`mgb-message-time text-[9px] ${
                                  mine
                                    ? ""
                                    : "mgb-chat-muted"
                                }`}
                              >
                                {formatTime(message.createdAt)}
                              </span>

                              {mine &&
                                (message.readAt ? (
                                  <CheckCheck className="mgb-message-check h-3.5 w-3.5" />
                                ) : (
                                  <Check className="mgb-message-check h-3.5 w-3.5" />
                                ))}
                            </div>
                          </div>


                        </div>
                      </div>
                    );
                  })}
                </div>

                <div ref={messagesEndRef} />
              </div>

              <footer className="mgb-chat-composer relative z-20 shrink-0 border-t border-[#D5E5D9] bg-[var(--erp-panel-tone-f1eff2)] px-2.5 py-2.5 pb-[calc(.625rem+env(safe-area-inset-bottom))] sm:px-3">
                {showEmojiPicker && (
                  <div className="mb-2 rounded-2xl border border-[#D1E3D6] bg-card p-3 shadow-[0_8px_25px_rgba(6,78,59,.12)]">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--erp-text)]">
                        Pilih emoji
                      </span>

                      <button
                        type="button"
                        onClick={() => setShowEmojiPicker(false)}
                        className="rounded-full p-1 text-[var(--erp-muted)] hover:bg-[#EAF3EC]"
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
                          className="flex h-8 items-center justify-center rounded-lg text-lg transition hover:bg-[var(--erp-panel-tone-ebe9ed)] active:scale-90"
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
                        ? "bg-[var(--erp-panel-tone-e1dde4)] text-[#065F46]"
                        : "text-[var(--erp-muted)] hover:bg-white/70"
                    }`}
                  >
                    <Smile className="h-[23px] w-[23px]" />
                  </button>

                  <div className="mgb-chat-field flex min-h-11 min-w-0 flex-1 items-center rounded-[24px] border border-[#D4E3D8] bg-card px-3 shadow-[0_1px_2px_rgba(0,0,0,.04)] focus-within:border-[#7DB494]">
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
                      className="min-w-0 flex-1 bg-transparent py-2.5 mgb-chat-name text-xs outline-none placeholder:text-[var(--erp-muted)]"
                    />

                    {messageInput.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setMessageInput("")}
                        aria-label="Hapus teks"
                        className="ml-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--erp-muted)] hover:bg-[#EAF3EC]"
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
                    className="mgb-chat-send mb-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-[0_4px_12px_rgba(6,78,59,.25)] transition hover:from-[#064E3B] hover:via-[#065F46] hover:to-[#047857] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {sending ? (
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    ) : (
                      <Send className="h-[18px] w-[18px]" />
                    )}
                  </button>
                </div>

                <div className="mt-1.5 flex items-center justify-between px-2 text-[9px] text-[var(--erp-muted)]">
                  <span>Enter untuk mengirim</span>
                  <span>{messageInput.length}/5000</span>
                </div>
              </footer>
            </>
          ) : launcherMode === "pesan" ? (
            <>
              <div className="flex min-h-0 flex-1 flex-col md:hidden">{conversationList}</div>
              <div className="mgb-chat-empty mgb-pesan-empty hidden min-h-0 flex-1 flex-col items-center justify-center gap-4 p-8 text-center md:flex">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#e4e9eb] text-[#667781] dark:bg-[var(--erp-tone-3d3547)] dark:text-[#c6b7cd]"><MessagesSquare className="h-9 w-9" /></div>
                <div className="text-xl font-normal mgb-chat-name">MGB ERP Messages</div>
                <p className="max-w-sm text-sm mgb-chat-muted">Pilih percakapan di sebelah kiri untuk mulai mengirim pesan.</p>
              </div>
            </>
          ) : (
            conversationList
          )}
          </div>
        </section>
      )}
    </>
  );
}
