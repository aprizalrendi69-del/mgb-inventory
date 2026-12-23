
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Camera,
  CameraOff,
  Copy,
  Mic,
  MicOff,
  MonitorUp,
  MonitorStop,
  Phone,
  Plus,
  Users,
  Video,
  X,
  Wifi,
  Maximize2,
  Minimize2,
} from "lucide-react";

type Participant = {
  userId: number;
  status: string;
  user: {
    id: number;
    fullname: string;
    username: string;
    photo?: string | null;
    role?: string;
  };
};

type Room = {
  id: number;
  roomCode: string;
  kind: string;
  mediaMode: string;
  status: string;
  hostId: number;
  host?: {
    id: number;
    fullname: string;
    photo?: string | null;
  };
  participants: Participant[];
};

type Props = {
  currentUserId: number | null;
  conversationId: number | null;
  targetUserName?: string;
  targetUserId?: number;
  hideControls?: boolean;
  hideMeetingButton?: boolean;
};

type Signal = {
  id: number;
  roomId: number;
  fromUserId: number;
  toUserId: number | null;
  type: string;
  payload: string;
};

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

function formatCallDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");

  return hours > 0
    ? `${pad(hours)}:${pad(minutes)}:${pad(remainingSeconds)}`
    : `${pad(minutes)}:${pad(remainingSeconds)}`;
}

export default function CallMeetingPanel({
  currentUserId,
  conversationId,
  targetUserName,
  hideControls = false,
  hideMeetingButton = false,
}: Props) {
  const [room, setRoom] = useState<Room | null>(null);
  const [incoming, setIncoming] = useState<Room | null>(null);
  const [showMeeting, setShowMeeting] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [copied, setCopied] = useState(false);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [sharingScreen, setSharingScreen] = useState(false);
  const [remoteSharing, setRemoteSharing] = useState<Record<number, boolean>>({});
  const [connectionHint, setConnectionHint] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [callStartedAt, setCallStartedAt] = useState<number | null>(null);
  const [callElapsed, setCallElapsed] = useState(0);

  // Portal Meeting menggunakan panel panggilan yang sama agar sinyal dan
  // undangan tetap terhubung dengan percakapan yang sudah ada.
  useEffect(() => {
    const show = (event: Event) => {
      if (!activeRoom.current) {
        const code = (event as CustomEvent<{ code?: string }>).detail?.code;
        setJoinCode(code || "");
        setError("");
        setShowMeeting(true);
      }
    };
    window.addEventListener("mgb:open-meeting", show);
    return () => window.removeEventListener("mgb:open-meeting", show);
  }, []);

  const callStartedAtRef = useRef<number | null>(null);
  const localVideo = useRef<HTMLVideoElement | null>(null);
  const localPresentationRef = useRef<HTMLDivElement | null>(null);
  const remotePresentationRef = useRef<HTMLDivElement | null>(null);

  const remoteVideos = useRef<Record<number, HTMLMediaElement | null>>({});
  const remoteRefCallbacks = useRef<
    Record<number, (element: HTMLMediaElement | null) => void>
  >({});
  const remoteStreams = useRef<Map<number, MediaStream>>(new Map());

  const localStream = useRef<MediaStream | null>(null);
  const displayStream = useRef<MediaStream | null>(null);
  const peers = useRef<Map<number, RTCPeerConnection>>(new Map());
  const cameraTrackByPeer = useRef<Map<number, MediaStreamTrack | null>>(new Map());
  const pendingIce = useRef<Map<number, RTCIceCandidateInit[]>>(new Map());

  const signalCursor = useRef(0);
  const processed = useRef<Set<number>>(new Set());
  const pollBusy = useRef(false);
  const activeRoom = useRef<Room | null>(null);
  const stopScreenRef = useRef<() => Promise<void>>(async () => undefined);

  const joinedParticipants = participants.filter(
    (participant) =>
      participant.userId !== currentUserId &&
      participant.status === "JOINED",
  );

  const presentingParticipant = joinedParticipants.find(
    (participant) => remoteSharing[participant.userId],
  );

  const isPresentationMode =
    room?.kind === "MEETING" && Boolean(presentingParticipant);

  const api = useCallback(async (url: string, init?: RequestInit) => {
    const response = await fetch(url, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
      cache: "no-store",
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || data.success === false) {
      throw new Error(data.error || data.message || "Permintaan gagal");
    }

    return data;
  }, []);

  const resetCallTimer = useCallback(() => {
    callStartedAtRef.current = null;
    setCallStartedAt(null);
    setCallElapsed(0);
  }, []);

  const attachLocalVideo = useCallback((element: HTMLVideoElement | null) => {
    localVideo.current = element;
    if (!element) return;

    const stream = displayStream.current || localStream.current;

    if (!stream) {
      element.srcObject = null;
      return;
    }

    if (element.srcObject !== stream) element.srcObject = stream;

    element.muted = true;
    element.playsInline = true;
    void element.play().catch(() => undefined);
  }, []);

  const attachRemoteElement = useCallback(
    (userId: number, element: HTMLMediaElement | null) => {
      remoteVideos.current[userId] = element;
      if (!element) return;

      const savedStream = remoteStreams.current.get(userId);

      if (savedStream) {
        if (element.srcObject !== savedStream) {
          element.srcObject = savedStream;
        }

        if (element instanceof HTMLVideoElement) {
          element.playsInline = true;
        }

        void element.play().catch(() => undefined);
        return;
      }

      const pc = peers.current.get(userId);
      if (!pc) return;

      const tracks = pc
        .getReceivers()
        .map((receiver) => receiver.track)
        .filter((track) => track.readyState === "live");

      if (tracks.length === 0) return;

      const stream = new MediaStream();

      tracks.forEach((track) => {
        if (!stream.getTracks().some((existing) => existing.id === track.id)) {
          stream.addTrack(track);
        }
      });

      remoteStreams.current.set(userId, stream);
      element.srcObject = stream;

      if (element instanceof HTMLVideoElement) {
        element.playsInline = true;
      }

      void element.play().catch(() => undefined);
    },
    [],
  );

  const toggleFullscreen = useCallback(async (target?: HTMLElement | null) => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }

      const element =
        target ||
        remotePresentationRef.current ||
        localPresentationRef.current;

      if (!element) {
        setError("Area layar yang ingin diperbesar tidak ditemukan.");
        return;
      }

      if (element.requestFullscreen) {
        await element.requestFullscreen();
      } else {
        setError("Fullscreen tidak didukung browser ini. Coba Chrome atau Edge terbaru.");
      }
    } catch {
      setError("Tidak dapat membuka fullscreen. Coba kembali.");
    }
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  // Timer dimulai ketika lawan bicara sudah bergabung.
  useEffect(() => {
    const isDirectCall = room?.kind === "DIRECT";
    const hasJoined = joinedParticipants.length > 0;

    if (!isDirectCall || !hasJoined) return;

    if (callStartedAtRef.current === null) {
      const startedAt = Date.now();
      callStartedAtRef.current = startedAt;
      setCallStartedAt(startedAt);
      setCallElapsed(0);
    }
  }, [room?.id, room?.kind, joinedParticipants.length]);

  useEffect(() => {
    if (callStartedAt === null) return;

    const updateDuration = () => {
      setCallElapsed(
        Math.max(0, Math.floor((Date.now() - callStartedAt) / 1000)),
      );
    };

    updateDuration();

    const timer = window.setInterval(updateDuration, 1000);
    return () => window.clearInterval(timer);
  }, [callStartedAt]);

  // Jembatan status panggilan agar Global Chat dapat disembunyikan.
  useEffect(() => {
    const active = room?.kind === "DIRECT";

    const detail = {
      active,
      roomId: active ? room?.id ?? null : null,
      kind: active ? room?.kind ?? null : null,
      mediaMode: active ? room?.mediaMode ?? null : null,
    };

    document.documentElement.classList.toggle(
      "mgb-call-active",
      Boolean(active),
    );

    document.body.classList.toggle(
      "mgb-call-active",
      Boolean(active),
    );

    window.dispatchEvent(
      new CustomEvent("mgb:call-state", { detail }),
    );
  }, [room?.id, room?.kind, room?.mediaMode]);

  useEffect(() => {
    return () => {
      document.documentElement.classList.remove("mgb-call-active");
      document.body.classList.remove("mgb-call-active");

      window.dispatchEvent(
        new CustomEvent("mgb:call-state", {
          detail: {
            active: false,
            roomId: null,
            kind: null,
            mediaMode: null,
          },
        }),
      );
    };
  }, []);

  const cleanupMedia = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }

    peers.current.forEach((pc) => {
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.onconnectionstatechange = null;
      pc.close();
    });

    peers.current.clear();
    cameraTrackByPeer.current.clear();
    pendingIce.current.clear();
    remoteStreams.current.clear();

    displayStream.current?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    displayStream.current = null;

    localStream.current?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    localStream.current = null;

    if (localVideo.current) {
      localVideo.current.pause();
      localVideo.current.srcObject = null;
    }

    Object.values(remoteVideos.current).forEach((element) => {
      if (element) {
        element.pause();
        element.srcObject = null;
      }
    });

    signalCursor.current = 0;
    processed.current.clear();

    setSharingScreen(false);
    setRemoteSharing({});
    setConnectionHint("");
    setIsFullscreen(false);
  }, []);

  const startMedia = useCallback(async (
    mode: "AUDIO" | "VIDEO" = "VIDEO",
  ) => {
    if (localStream.current) return localStream.current;

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        "Browser tidak mendukung kamera/mikrofon. Gunakan HTTPS atau localhost dan izinkan akses kamera.",
      );
    }

    let stream: MediaStream;

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video:
          mode === "VIDEO"
            ? {
                facingMode: { ideal: "user" },
                width: { ideal: 1280 },
                height: { ideal: 720 },
                frameRate: { ideal: 24, max: 30 },
              }
            : false,
      });
    } catch (reason) {
      if (mode !== "VIDEO") throw reason;

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: { facingMode: { ideal: "user" } },
        });
      } catch {
        throw new Error(
          "Kamera tidak dapat dibuka. Periksa izin kamera browser dan pastikan kamera tidak dipakai aplikasi lain.",
        );
      }
    }

    localStream.current = stream;

    if (localVideo.current) {
      localVideo.current.srcObject = stream;
      localVideo.current.muted = true;
      localVideo.current.playsInline = true;
      void localVideo.current.play().catch(() => undefined);
    }

    return stream;
  }, []);

  const sendSignal = useCallback(
    async (
      roomId: number,
      type: string,
      payload: unknown,
      toUserId?: number,
    ) => {
      await api("/api/calls/signals", {
        method: "POST",
        body: JSON.stringify({
          roomId,
          type,
          payload: JSON.stringify(payload),
          toUserId: toUserId ?? null,
        }),
      });
    },
    [api],
  );

  const attachPeer = useCallback(
    async (roomInfo: Room, peerUserId: number, initiator: boolean) => {
      const existing = peers.current.get(peerUserId);
      if (existing) return existing;

      const stream = await startMedia(
        roomInfo.mediaMode === "AUDIO" ? "AUDIO" : "VIDEO",
      );

      const pc = new RTCPeerConnection({
        iceServers: [...ICE_SERVERS],
      });

      peers.current.set(peerUserId, pc);

      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      const displayTrack = displayStream.current?.getVideoTracks()[0];

      if (
        displayTrack &&
        roomInfo.kind === "MEETING" &&
        roomInfo.mediaMode === "VIDEO"
      ) {
        const sender = pc.getSenders().find(
          (item) => item.track?.kind === "video",
        );

        if (sender) {
          cameraTrackByPeer.current.set(peerUserId, sender.track);
          await sender.replaceTrack(displayTrack);

          void sendSignal(
            roomInfo.id,
            "screen-state",
            { active: true },
            peerUserId,
          ).catch(() => undefined);
        }
      }

      pc.ontrack = (event) => {
        let streamForPeer = remoteStreams.current.get(peerUserId);

        if (!streamForPeer) {
          streamForPeer = new MediaStream();
          remoteStreams.current.set(peerUserId, streamForPeer);
        }

        const incomingTracks =
          event.streams.length > 0
            ? event.streams[0].getTracks()
            : [event.track];

        incomingTracks.forEach((track) => {
          if (
            !streamForPeer!.getTracks().some((item) => item.id === track.id)
          ) {
            streamForPeer!.addTrack(track);
          }
        });

        const element = remoteVideos.current[peerUserId];

        if (element && element.srcObject !== streamForPeer) {
          element.srcObject = streamForPeer;

          if (element instanceof HTMLVideoElement) {
            element.playsInline = true;
          }

          void element.play().catch(() => undefined);
        }

        event.track.onunmute = () => {
          const currentElement = remoteVideos.current[peerUserId];

          if (currentElement && currentElement.srcObject !== streamForPeer) {
            currentElement.srcObject = streamForPeer!;
          }

          if (currentElement) {
            void currentElement.play().catch(() => undefined);
          }
        };
      };

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;

        void sendSignal(
          roomInfo.id,
          "ice",
          event.candidate.toJSON(),
          peerUserId,
        ).catch((reason) => {
          setError(
            reason instanceof Error
              ? reason.message
              : "Gagal mengirim kandidat jaringan.",
          );
        });
      };

      pc.onconnectionstatechange = () => {
        if (
          pc.connectionState === "failed" ||
          pc.connectionState === "disconnected"
        ) {
          setConnectionHint(
            "Koneksi media terganggu. Periksa jaringan atau konfigurasi server TURN.",
          );
        } else if (pc.connectionState === "connected") {
          setConnectionHint("");
        }
      };

      if (initiator) {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await sendSignal(roomInfo.id, "offer", offer, peerUserId);
      }

      return pc;
    },
    [sendSignal, startMedia],
  );

  const openRoom = useCallback(
    async (nextRoom: Room) => {
      setError("");
      cleanupMedia();
      resetCallTimer();

      setMuted(false);
      setCameraOff(false);
      setRoom(nextRoom);
      activeRoom.current = nextRoom;
      setParticipants(nextRoom.participants || []);

      try {
        await startMedia(
          nextRoom.mediaMode === "AUDIO" ? "AUDIO" : "VIDEO",
        );

        const others = (nextRoom.participants || []).filter(
          (participant) =>
            participant.userId !== currentUserId &&
            participant.status === "JOINED",
        );

        for (const participant of others) {
          await attachPeer(
            nextRoom,
            participant.userId,
            Number(currentUserId) < participant.userId,
          );
        }
      } catch (reason) {
        setError(
          reason instanceof Error
            ? reason.message
            : "Tidak dapat mengakses kamera/mikrofon.",
        );
      }
    },
    [
      attachPeer,
      cleanupMedia,
      currentUserId,
      resetCallTimer,
      startMedia,
    ],
  );

  const startDirect = useCallback(
    async (
      kind: "DIRECT" | "MEETING",
      mediaMode: "AUDIO" | "VIDEO" = "VIDEO",
    ) => {
      setBusy(true);
      setError("");

      try {
        const data = await api("/api/calls", {
          method: "POST",
          body: JSON.stringify({
            action: "create",
            kind,
            mediaMode,
            conversationId:
              kind === "DIRECT" ? conversationId : undefined,
          }),
        });

        if (kind === "MEETING") {
          setShowMeeting(false);
          setCopied(false);
        }

        await openRoom(data.room as Room);
      } catch (reason) {
        setError(
          reason instanceof Error
            ? reason.message
            : "Gagal memulai panggilan.",
        );
      } finally {
        setBusy(false);
      }
    },
    [api, conversationId, openRoom],
  );

  const joinMeeting = useCallback(async () => {
    setBusy(true);
    setError("");

    try {
      const data = await api("/api/calls", {
        method: "POST",
        body: JSON.stringify({
          action: "join-code",
          roomCode: joinCode,
        }),
      });

      setShowMeeting(false);
      setJoinCode("");
      await openRoom(data.room as Room);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Gagal bergabung ke meeting.",
      );
    } finally {
      setBusy(false);
    }
  }, [api, joinCode, openRoom]);

  const accept = useCallback(
    async (next: Room) => {
      setBusy(true);
      setError("");

      try {
        const data = await api("/api/calls", {
          method: "PATCH",
          body: JSON.stringify({
            action: "accept",
            roomId: next.id,
          }),
        });

        setIncoming(null);
        await openRoom(data.room as Room);
      } catch (reason) {
        setError(
          reason instanceof Error
            ? reason.message
            : "Gagal menerima panggilan.",
        );
      } finally {
        setBusy(false);
      }
    },
    [api, openRoom],
  );

  const stopScreenShare = useCallback(async () => {
    const currentRoom = activeRoom.current;
    const display = displayStream.current;

    if (!display) return;

    displayStream.current = null;

    display.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });

    for (const [peerUserId, pc] of peers.current.entries()) {
      const sender = pc.getSenders().find(
        (item) => item.track?.kind === "video",
      );

      if (sender) {
        const cameraTrack =
          cameraTrackByPeer.current.get(peerUserId) ?? null;

        try {
          await sender.replaceTrack(cameraTrack);
        } catch {
          // Peserta mungkin sudah keluar.
        }
      }

      if (currentRoom) {
        void sendSignal(
          currentRoom.id,
          "screen-state",
          { active: false },
          peerUserId,
        ).catch(() => undefined);
      }
    }

    cameraTrackByPeer.current.clear();

    const cameraStream = localStream.current;

    if (localVideo.current && cameraStream) {
      localVideo.current.srcObject = cameraStream;
      localVideo.current.muted = true;
      localVideo.current.playsInline = true;
      void localVideo.current.play().catch(() => undefined);
    }

    setSharingScreen(false);
  }, [sendSignal]);

  const startScreenShare = useCallback(async () => {
    if (!room || room.kind !== "MEETING") return;

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError(
        "Browser tidak mendukung berbagi layar. Gunakan Chrome atau Edge melalui HTTPS atau localhost.",
      );
      return;
    }

    if (displayStream.current) {
      await stopScreenShare();
      return;
    }

    setError("");
    let display: MediaStream | null = null;

    try {
      display = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 15, max: 30 } },
        audio: false,
      });

      const displayTrack = display.getVideoTracks()[0];

      if (!displayTrack) {
        throw new Error("Browser tidak memberikan track layar.");
      }

      const videoSenders = Array.from(peers.current.entries()).map(
        ([peerId, pc]) => ({
          peerId,
          sender: pc.getSenders().find(
            (item) => item.track?.kind === "video",
          ),
        }),
      );

      if (videoSenders.some((entry) => !entry.sender)) {
        throw new Error(
          "Koneksi video belum siap. Pastikan peserta sudah terhubung, lalu coba lagi.",
        );
      }

      displayStream.current = display;

      for (const { peerId, sender } of videoSenders) {
        if (!sender) continue;

        cameraTrackByPeer.current.set(peerId, sender.track);
        await sender.replaceTrack(displayTrack);
        await sendSignal(
          room.id,
          "screen-state",
          { active: true },
          peerId,
        );
      }

      if (localVideo.current) {
        localVideo.current.srcObject = display;
        localVideo.current.muted = true;
        localVideo.current.playsInline = true;
        void localVideo.current.play().catch(() => undefined);
      }

      setSharingScreen(true);
      displayTrack.onended = () => void stopScreenRef.current();
    } catch (reason) {
      display?.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });

      displayStream.current = null;
      cameraTrackByPeer.current.clear();

      setError(
        reason instanceof Error
          ? reason.message
          : "Tidak dapat membagikan layar.",
      );
    }
  }, [room, sendSignal, stopScreenShare]);

  stopScreenRef.current = stopScreenShare;

  const finish = useCallback(
    async (action: "leave" | "end" | "decline" = "leave") => {
      const current = room || incoming;

      await stopScreenShare();
      cleanupMedia();
      resetCallTimer();

      setRoom(null);
      activeRoom.current = null;
      setIncoming(null);
      setParticipants([]);

      if (current) {
        try {
          await api("/api/calls", {
            method: "PATCH",
            body: JSON.stringify({
              action,
              roomId: current.id,
            }),
          });
        } catch (reason) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Gagal menutup panggilan.",
          );
        }
      }
    },
    [
      api,
      cleanupMedia,
      incoming,
      resetCallTimer,
      room,
      stopScreenShare,
    ],
  );

  useEffect(() => {
    if (!currentUserId) return;

    let cancelled = false;

    const poll = async () => {
      if (pollBusy.current) return;
      pollBusy.current = true;

      try {
        if (!activeRoom.current) {
          const data = await api("/api/calls");
          if (cancelled) return;

          const rooms = (data.rooms || []) as Room[];

          const ringing = rooms.find(
            (candidate) =>
              candidate.status === "RINGING" &&
              candidate.hostId !== currentUserId &&
              candidate.participants.some(
                (participant) =>
                  participant.userId === currentUserId &&
                  participant.status === "RINGING",
              ),
          );

          setIncoming((old) =>
            ringing
              ? old?.id === ringing.id
                ? old
                : ringing
              : null,
          );
        } else {
          const current = activeRoom.current;

          const data = await api(
            `/api/calls?roomId=${current.id}&after=${signalCursor.current}`,
          );

          if (cancelled) return;

          const freshRoom = data.room as Room | null;

          if (!freshRoom || freshRoom.status === "ENDED") {
            cleanupMedia();
            resetCallTimer();
            setRoom(null);
            activeRoom.current = null;
            setParticipants([]);
            setError("Panggilan telah berakhir.");
            return;
          }

          activeRoom.current = freshRoom;
          setParticipants(freshRoom.participants || []);
          setRoom(freshRoom);

          const activeIds = new Set(
            (freshRoom.participants || [])
              .filter(
                (participant) =>
                  participant.userId !== currentUserId &&
                  participant.status === "JOINED",
              )
              .map((participant) => participant.userId),
          );

          for (const [peerId, pc] of peers.current.entries()) {
            if (!activeIds.has(peerId)) {
              pc.close();
              peers.current.delete(peerId);
              cameraTrackByPeer.current.delete(peerId);
              pendingIce.current.delete(peerId);
              remoteStreams.current.delete(peerId);
              delete remoteVideos.current[peerId];
              delete remoteRefCallbacks.current[peerId];

              setRemoteSharing((old) => {
                const next = { ...old };
                delete next[peerId];
                return next;
              });
            }
          }

          for (const participant of (freshRoom.participants || []).filter(
            (item) =>
              item.userId !== currentUserId &&
              item.status === "JOINED",
          )) {
            if (!peers.current.has(participant.userId)) {
              await attachPeer(
                freshRoom,
                participant.userId,
                Number(currentUserId) < participant.userId,
              );
            }
          }

          const signals = (data.signals || []) as Signal[];

          for (const signal of signals) {
            signalCursor.current = Math.max(
              signalCursor.current,
              signal.id,
            );

            if (processed.current.has(signal.id)) continue;
            processed.current.add(signal.id);

            try {
              const payload = JSON.parse(signal.payload || "{}");

              if (signal.type === "screen-state") {
                setRemoteSharing((old) => ({
                  ...old,
                  [signal.fromUserId]: Boolean(payload.active),
                }));
                continue;
              }

              const pc = await attachPeer(
                freshRoom,
                signal.fromUserId,
                false,
              );

              if (signal.type === "offer") {
                await pc.setRemoteDescription(
                  new RTCSessionDescription(payload),
                );

                const queued =
                  pendingIce.current.get(signal.fromUserId) || [];

                for (const candidate of queued) {
                  try {
                    await pc.addIceCandidate(
                      new RTCIceCandidate(candidate),
                    );
                  } catch {
                    // Abaikan kandidat yang tidak valid.
                  }
                }

                pendingIce.current.delete(signal.fromUserId);

                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);

                await sendSignal(
                  freshRoom.id,
                  "answer",
                  answer,
                  signal.fromUserId,
                );
              } else if (signal.type === "answer") {
                if (pc.signalingState === "have-local-offer") {
                  await pc.setRemoteDescription(
                    new RTCSessionDescription(payload),
                  );

                  const queued =
                    pendingIce.current.get(signal.fromUserId) || [];

                  for (const candidate of queued) {
                    try {
                      await pc.addIceCandidate(
                        new RTCIceCandidate(candidate),
                      );
                    } catch {
                      // Abaikan kandidat kedaluwarsa.
                    }
                  }

                  pendingIce.current.delete(signal.fromUserId);
                }
              } else if (signal.type === "ice") {
                if (!pc.remoteDescription) {
                  const queued =
                    pendingIce.current.get(signal.fromUserId) || [];

                  queued.push(payload as RTCIceCandidateInit);
                  pendingIce.current.set(
                    signal.fromUserId,
                    queued,
                  );
                } else {
                  try {
                    await pc.addIceCandidate(
                      new RTCIceCandidate(payload),
                    );
                  } catch {
                    // Abaikan kandidat kedaluwarsa.
                  }
                }
              }
            } catch (reason) {
              setError(
                reason instanceof Error
                  ? reason.message
                  : "Signal panggilan gagal.",
              );
            }
          }
        }
      } catch (reason) {
        if (!cancelled && activeRoom.current) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Koneksi signaling terputus.",
          );
        }
      } finally {
        pollBusy.current = false;
      }
    };

    void poll();

    const timer = window.setInterval(() => {
      void poll();
    }, 1000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [
    api,
    attachPeer,
    cleanupMedia,
    currentUserId,
    resetCallTimer,
    sendSignal,
  ]);

  useEffect(() => {
    return () => cleanupMedia();
  }, [cleanupMedia]);

  useEffect(() => {
    const element = localVideo.current;
    const stream = displayStream.current || localStream.current;

    if (!element || !stream) return;

    if (element.srcObject !== stream) {
      element.srcObject = stream;
    }

    element.muted = true;
    element.playsInline = true;
    void element.play().catch(() => undefined);
  }, [
    room?.id,
    room?.mediaMode,
    sharingScreen,
    remoteSharing,
    participants,
  ]);

  const getRemoteMediaRef = (userId: number) => {
    if (!remoteRefCallbacks.current[userId]) {
      remoteRefCallbacks.current[userId] = (
        element: HTMLMediaElement | null,
      ) => {
        attachRemoteElement(userId, element);
      };
    }

    return remoteRefCallbacks.current[userId];
  };

  const toggleMic = () => {
    const next = !muted;
    setMuted(next);

    localStream.current?.getAudioTracks().forEach((track) => {
      track.enabled = !next;
    });
  };

  const toggleCamera = () => {
    const next = !cameraOff;
    setCameraOff(next);

    localStream.current?.getVideoTracks().forEach((track) => {
      track.enabled = !next;
    });
  };

  const copyCode = async () => {
    if (!room?.roomCode) return;

    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopied(true);
    } catch {
      setError("Tidak dapat menyalin kode. Kode meeting: " + room.roomCode);
    }
  };

  const initials = (name: string) =>
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "MGB";

  const localVideoClass = sharingScreen
    ? "h-full min-h-[180px] w-full bg-black object-contain sm:min-h-[220px]"
    : "h-full min-h-[180px] w-full object-cover sm:min-h-[220px]";

  const fullscreenButton = (
    target: HTMLDivElement | null,
    label = "Layar penuh",
  ) => (
    <button
      type="button"
      onClick={() => void toggleFullscreen(target)}
      title={isFullscreen ? "Keluar dari layar penuh" : label}
      aria-label={isFullscreen ? "Keluar dari layar penuh" : label}
      className="absolute right-3 top-3 z-20 flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-black/65 text-white shadow-lg backdrop-blur transition hover:bg-black/85 focus:outline-none focus:ring-2 focus:ring-emerald-400"
    >
      {isFullscreen ? (
        <Minimize2 className="h-5 w-5" />
      ) : (
        <Maximize2 className="h-5 w-5" />
      )}
    </button>
  );

  const remoteParticipant =
    joinedParticipants[0] ||
    participants.find(
      (participant) => participant.userId !== currentUserId,
    );

  const directName =
    remoteParticipant?.user.fullname ||
    targetUserName ||
    "Menghubungkan…";

  const directPhoto = remoteParticipant?.user.photo;

  return (
    <>
      {!hideControls && (
        <div className="flex items-center gap-1">
          {conversationId && (
            <>
              <button
                type="button"
                title="Telepon suara"
                onClick={() => void startDirect("DIRECT", "AUDIO")}
                disabled={busy || !!room}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white hover:bg-white/15 disabled:opacity-40"
              >
                <Phone className="h-4 w-4" />
              </button>

              <button
                type="button"
                title="Video call"
                onClick={() => void startDirect("DIRECT", "VIDEO")}
                disabled={busy || !!room}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white hover:bg-white/15 disabled:opacity-40"
              >
                <Video className="h-4 w-4" />
              </button>
            </>
          )}

          {!hideMeetingButton && <button
            type="button"
            title="Meeting atau gabung meeting"
            onClick={() => setShowMeeting(true)}
            disabled={!!room}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white hover:bg-white/15 disabled:opacity-40"
          >
            <Users className="h-4 w-4" />
          </button>}
        </div>
      )}

      {showMeeting && (
        <div
          className="fixed inset-0 z-[10020] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Meeting"
        >
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-card p-5 text-slate-800 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-700">
                  MGB Inventory
                </p>
                <h2 className="mt-1 text-lg font-bold">
                  Meeting internal
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowMeeting(false)}
                aria-label="Tutup"
                className="rounded-xl p-2 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mb-4 text-sm leading-6 text-slate-500">
              Buat ruang meeting baru atau gabung menggunakan kode dari rekan kerja.
            </p>

            <button
              type="button"
              disabled={busy}
              onClick={() => void startDirect("MEETING")}
              className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white shadow-lg shadow-emerald-900/15 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {busy ? "Menyiapkan…" : "Buat meeting baru"}
            </button>

            <div className="py-2 text-center text-xs text-slate-400">
              ATAU GABUNG DENGAN KODE
            </div>

            <input
              value={joinCode}
              onChange={(event) =>
                setJoinCode(
                  event.target.value
                    .toUpperCase()
                    .replace(/[^A-F0-9]/g, "")
                    .slice(0, 12),
                )
              }
              placeholder="KODE MEETING"
              autoComplete="off"
              className="my-3 w-full rounded-xl border border-slate-200 px-3 py-3 text-center font-bold tracking-[.25em] outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100"
            />

            <button
              type="button"
              disabled={busy || joinCode.trim().length < 8}
              onClick={() => void joinMeeting()}
              className="w-full rounded-xl border border-emerald-700 px-4 py-3 font-semibold text-emerald-800 disabled:opacity-40"
            >
              Gabung meeting
            </button>

            {error && (
              <p
                role="alert"
                className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700"
              >
                {error}
              </p>
            )}
          </div>
        </div>
      )}

      {incoming && !room && (() => {
        const caller = incoming.participants.find(
          (participant) => participant.userId === incoming.hostId,
        )?.user;

        const callerName =
          incoming.host?.fullname || caller?.fullname || "Pengguna MGB";

        const callerPhoto = incoming.host?.photo || caller?.photo;
        const isAudio = incoming.mediaMode === "AUDIO";
        const isMeeting = incoming.kind === "MEETING";
        const IncomingIcon = isMeeting ? Users : isAudio ? Phone : Video;
        const title = isMeeting
          ? "Undangan meeting"
          : isAudio
            ? "Telepon masuk"
            : "Video call masuk";

        return (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-live="assertive"
            aria-label={title}
            className="fixed inset-0 z-[10050] flex items-center justify-center overflow-y-auto bg-[var(--erp-tone-110d14)]/75 p-4 backdrop-blur-md sm:p-6"
          >
            <div className="relative w-full max-w-[410px] overflow-hidden rounded-[32px] border border-white/15 bg-gradient-to-b from-[var(--erp-tone-2b2034)] via-[var(--erp-tone-201826)] to-[var(--erp-tone-18111d)] text-white shadow-[0_35px_120px_rgba(0,0,0,0.48)]">
              <div className="relative px-7 pb-8 pt-7 text-center sm:px-9 sm:pb-9 sm:pt-8">
                <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.08] px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-100/90">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-300" />
                  </span>
                  {isMeeting ? "Meeting mengundang" : "Panggilan masuk"}
                </div>

                <div className="relative mx-auto mb-5 mt-8 flex h-32 w-32 items-center justify-center">
                  <span className="absolute inset-0 animate-ping rounded-full border border-emerald-200/25 [animation-duration:2.2s]" />

                  <div className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-white/25 bg-gradient-to-br from-[var(--erp-tone-e7e4e9)] to-[#86C9AC] text-3xl font-black text-[#352840] shadow-xl ring-4 ring-white/[0.07]">
                    {callerPhoto ? (
                      <img
                        src={callerPhoto}
                        alt={callerName}
                        className="h-full w-full object-cover"
                        onError={(event) => {
                          event.currentTarget.style.display = "none";
                        }}
                      />
                    ) : (
                      initials(callerName)
                    )}
                  </div>
                </div>

                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-emerald-200/75">
                  MGB Inventory
                </p>

                <h2 className="mt-2 break-words text-2xl font-bold tracking-tight sm:text-[27px]">
                  {callerName}
                </h2>

                <p className="mt-2 flex items-center justify-center gap-2 text-sm text-emerald-100/75">
                  <IncomingIcon className="h-4 w-4" />
                  {isMeeting
                    ? "Mengundang Anda bergabung meeting"
                    : isAudio
                      ? "Memanggil melalui telepon suara"
                      : "Memanggil melalui video"}
                </p>

                <div className="mt-9 grid grid-cols-2 gap-5">
                  <button
                    type="button"
                    onClick={() => void finish("decline")}
                    aria-label="Tolak panggilan"
                    className="group flex flex-col items-center gap-2.5 rounded-2xl p-2 transition hover:bg-white/[0.06] active:scale-95"
                  >
                    <span className="flex h-[62px] w-[62px] items-center justify-center rounded-full bg-gradient-to-br from-[#FF7777] to-[#D92F43] shadow-lg ring-4 ring-rose-200/10">
                      <Phone className="h-6 w-6 rotate-[135deg]" />
                    </span>
                    <span className="text-xs font-semibold text-white/85">
                      Tolak
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void accept(incoming)}
                    aria-label="Terima panggilan"
                    className="group flex flex-col items-center gap-2.5 rounded-2xl p-2 transition hover:bg-white/[0.06] active:scale-95 disabled:opacity-60"
                  >
                    <span className="flex h-[62px] w-[62px] items-center justify-center rounded-full bg-gradient-to-br from-[#42D889] to-[#11965B] shadow-lg ring-4 ring-emerald-200/10">
                      <IncomingIcon className="h-6 w-6" />
                    </span>
                    <span className="text-xs font-semibold text-white/90">
                      {busy ? "Menghubungkan…" : "Terima"}
                    </span>
                  </button>
                </div>

                {error && (
                  <p
                    role="alert"
                    className="mt-5 rounded-xl border border-rose-300/15 bg-rose-400/10 px-3 py-2 text-left text-xs text-rose-100"
                  >
                    {error}
                  </p>
                )}

                <p className="mt-6 text-[10px] text-white/35">
                  Panggilan internal • PT. Mitra Garam Bogatama
                </p>
              </div>
            </div>
          </div>
        );
      })()}

      {room && (
        <div
          className={
            room.kind === "MEETING"
              ? "fixed inset-0 z-[10010] flex flex-col overflow-hidden bg-[var(--erp-tone-0a070c)] text-white selection:bg-emerald-300/30"
              : "fixed inset-0 z-[10010] flex items-center justify-center overflow-y-auto bg-black/75 p-3 text-white backdrop-blur-md sm:p-6"
          }
        >
          <div
            className={
              room.kind === "MEETING"
                ? "flex h-full min-h-0 flex-col"
                : `relative flex w-full min-h-0 flex-col overflow-hidden rounded-3xl border border-white/10 bg-[var(--erp-tone-0d0a0f)] shadow-[0_30px_100px_rgba(0,0,0,0.55)] ${
                    room.mediaMode === "AUDIO"
                      ? "max-h-[min(82dvh,650px)] max-w-md"
                      : "h-[min(82dvh,760px)] min-h-[360px] max-w-5xl"
                  }`
            }
          >
            <header className="relative z-20 flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.08] bg-[var(--erp-tone-100d13)]/95 px-3 py-3 shadow-[0_8px_35px_rgba(0,0,0,0.18)] backdrop-blur-xl sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-300/15 bg-gradient-to-br from-emerald-400/20 to-teal-500/10 text-emerald-200 shadow-[0_8px_24px_rgba(16,185,129,0.10)]">
                  {room.kind === "MEETING" && isPresentationMode ? (
                    <MonitorUp className="h-5 w-5" />
                  ) : room.kind === "DIRECT" && room.mediaMode === "AUDIO" ? (
                    <Phone className="h-5 w-5" />
                  ) : room.kind === "DIRECT" ? (
                    <Video className="h-5 w-5" />
                  ) : (
                    <Users className="h-5 w-5" />
                  )}
                </div>

                <div className="min-w-0">
                  <p className="truncate font-bold">
                    {room.kind === "MEETING"
                      ? isPresentationMode
                        ? "Presentasi sedang berlangsung"
                        : "Meeting MGB"
                      : directName}
                  </p>

                  <p className="text-xs text-emerald-200/80">
                    {room.kind === "MEETING" && `Kode: ${room.roomCode} · `}

                    {room.kind === "DIRECT" ? (
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <span>
                          {room.mediaMode === "AUDIO"
                            ? "Telepon suara"
                            : "Video call"}
                        </span>
                        <span className="text-white/30">·</span>
                        <span className="font-mono tabular-nums text-emerald-300">
                          {callStartedAt !== null
                            ? formatCallDuration(callElapsed)
                            : joinedParticipants.length > 0
                              ? "Menghubungkan…"
                              : "Memanggil…"}
                        </span>
                      </span>
                    ) : (
                      `${participants.filter((participant) => participant.status === "JOINED").length} peserta`
                    )}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {room.kind === "MEETING" && (
                  <button
                    type="button"
                    onClick={() => void copyCode()}
                    className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-2.5 py-2 text-xs font-semibold hover:bg-white/10 sm:px-3"
                  >
                    <Copy className="h-4 w-4" />
                    <span className="hidden sm:inline">
                      {copied ? "Tersalin" : "Salin kode"}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    void finish(
                      room.hostId === currentUserId ? "end" : "leave",
                    )
                  }
                  aria-label={
                    room.kind === "MEETING"
                      ? "Keluar dari meeting"
                      : "Akhiri panggilan"
                  }
                  className="rounded-xl p-2 text-slate-300 hover:bg-rose-500/15 hover:text-rose-300"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </header>

            {(error || connectionHint) && (
              <div className="shrink-0 space-y-2 px-3 pt-3 sm:px-4">
                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-400/20 bg-rose-950/70 px-4 py-2 text-sm text-rose-200"
                  >
                    {error}
                  </div>
                )}

                {connectionHint && (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-400/20 bg-amber-950/50 px-4 py-2 text-sm text-amber-100">
                    <Wifi className="h-4 w-4 shrink-0" />
                    {connectionHint}
                  </div>
                )}
              </div>
            )}

            {room.kind === "DIRECT" ? (
              <main
                className={`relative flex min-h-0 flex-1 overflow-hidden ${
                  room.mediaMode === "VIDEO"
                    ? "bg-black"
                    : "items-center justify-center bg-gradient-to-b from-[var(--erp-tone-2b2034)] via-[var(--erp-tone-201826)] to-[var(--erp-tone-0d0a0f)]"
                }`}
              >
                {room.mediaMode === "VIDEO" ? (
                  <div className="relative min-h-0 w-full flex-1 bg-black">
                    {remoteParticipant ? (
                      <video
                        autoPlay
                        playsInline
                        ref={
                          getRemoteMediaRef(remoteParticipant.userId) as (
                            element: HTMLVideoElement | null,
                          ) => void
                        }
                        className="absolute inset-0 h-full w-full bg-black object-contain sm:object-cover"
                      />
                    ) : (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-gradient-to-b from-[var(--erp-tone-2b2034)] to-[var(--erp-tone-0d0a0f)] px-6 text-center">
                        <div className="flex h-24 w-24 items-center justify-center rounded-full border border-white/15 bg-white/10 text-3xl font-bold shadow-xl">
                          {initials(directName)}
                        </div>

                        <div>
                          <p className="text-lg font-semibold">
                            {directName}
                          </p>
                          <p className="mt-1 text-sm text-white/60">
                            Menunggu lawan bicara bergabung…
                          </p>
                        </div>
                      </div>
                    )}

                    {remoteParticipant && (
                      <div className="absolute left-4 top-4 z-10 max-w-[70%] truncate rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-sm font-medium backdrop-blur">
                        {directName}
                      </div>
                    )}

                    <div className="absolute bottom-4 right-4 z-20 h-32 w-24 overflow-hidden rounded-2xl border-2 border-white/25 bg-[var(--erp-tone-221d26)] shadow-2xl sm:bottom-5 sm:right-5 sm:h-48 sm:w-36">
                      {cameraOff ? (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[var(--erp-tone-1f1923)]">
                          <CameraOff className="h-6 w-6 text-white/60" />
                          <span className="text-[10px] text-white/60">
                            Kamera mati
                          </span>
                        </div>
                      ) : (
                        <video
                          ref={attachLocalVideo}
                          autoPlay
                          muted
                          playsInline
                          className="h-full w-full object-cover"
                        />
                      )}

                      <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/65 px-1.5 py-1 text-[10px] font-semibold">
                        Anda
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex w-full flex-col items-center justify-center px-6 py-8 text-center">
                    <div className="relative mb-6 flex h-36 w-36 items-center justify-center">
                      <span className="absolute inset-0 animate-pulse rounded-full border border-emerald-300/20" />

                      <div className="relative flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-gradient-to-br from-[var(--erp-tone-e7e4e9)] to-[#86C9AC] text-3xl font-black text-[#352840] shadow-2xl ring-8 ring-white/[0.04]">
                        {directPhoto ? (
                          <img
                            src={directPhoto}
                            alt={directName}
                            className="h-full w-full object-cover"
                            onError={(event) => {
                              event.currentTarget.style.display = "none";
                            }}
                          />
                        ) : (
                          initials(directName)
                        )}
                      </div>
                    </div>

                    <p className="max-w-full break-words text-2xl font-bold sm:text-3xl">
                      {directName}
                    </p>

                    <p className="mt-2 text-sm text-emerald-100/70">
                      {joinedParticipants.length > 0
                        ? "Terhubung melalui telepon suara"
                        : "Memanggil…"}
                    </p>

                    <div className="mt-7 flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 py-2 text-xs text-white/60">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                      Panggilan suara • MGB Inventory
                    </div>

                    {joinedParticipants.map((participant) => (
                      <audio
                        key={participant.userId}
                        autoPlay
                        ref={getRemoteMediaRef(participant.userId)}
                      />
                    ))}
                  </div>
                )}
              </main>
            ) : (
              <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.09),transparent_42%),linear-gradient(145deg,#0b1512_0%,#07100d_55%,#0b1512_100%)]">
                <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-3 pt-4 sm:px-7 sm:pt-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-300">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                        Live meeting
                      </span>
                      <span className="text-xs text-white/35">•</span>
                      <span className="text-xs font-medium text-white/55">
                        {participants.filter((participant) => participant.status === "JOINED").length} orang di ruang
                      </span>
                    </div>
                    <p className="mt-1.5 truncate text-xs text-white/40">
                      {isPresentationMode ? "Mode presentasi aktif" : "Tampilan galeri peserta"}
                      {sharingScreen ? " · Anda sedang membagikan layar" : ""}
                    </p>
                  </div>
                  <div className="hidden shrink-0 items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.035] px-3 py-2 text-[11px] text-white/45 sm:flex">
                    <Wifi className="h-3.5 w-3.5 text-emerald-300" />
                    Koneksi terenkripsi
                  </div>
                </div>

                {isPresentationMode && presentingParticipant ? (
                  <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-auto px-3 pb-4 sm:px-6 sm:pb-6 lg:grid-cols-[minmax(0,1fr)_250px]">
                    <section
                      ref={remotePresentationRef}
                      className="group relative min-h-[34vh] overflow-hidden rounded-[26px] border border-emerald-300/20 bg-black shadow-[0_24px_70px_rgba(0,0,0,0.38)] sm:min-h-[48vh] lg:min-h-0"
                    >
                      {room.mediaMode === "VIDEO" ? (
                        <video
                          autoPlay
                          playsInline
                          ref={
                            getRemoteMediaRef(presentingParticipant.userId) as (
                              element: HTMLVideoElement | null,
                            ) => void
                          }
                          className="absolute inset-0 h-full w-full bg-black object-contain"
                        />
                      ) : (
                        <div className="flex min-h-[34vh] items-center justify-center text-5xl font-bold sm:min-h-[48vh]">
                          {initials(presentingParticipant.user.fullname)}
                        </div>
                      )}
                      {fullscreenButton(remotePresentationRef.current)}
                      <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2 rounded-xl border border-emerald-300/20 bg-black/65 px-3 py-2 text-xs font-semibold text-emerald-100 backdrop-blur-xl">
                        <MonitorUp className="h-4 w-4" />
                        Presentasi · {presentingParticipant.user.fullname}
                      </div>
                      <div className="pointer-events-none absolute bottom-4 left-4 rounded-xl border border-white/10 bg-black/55 px-3 py-2 text-[11px] text-white/70 backdrop-blur-xl">
                        Konten dibagikan
                      </div>
                    </section>

                    <aside className="flex min-h-0 gap-3 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:pr-1">
                      <div className="relative min-h-[130px] min-w-[190px] flex-1 overflow-hidden rounded-[22px] border border-emerald-300/30 bg-[var(--erp-tone-1c1620)] shadow-lg lg:min-h-[150px] lg:flex-none">
                        {room.mediaMode === "VIDEO" ? (
                          <video ref={attachLocalVideo} autoPlay muted playsInline className="h-full min-h-[130px] w-full object-cover lg:min-h-[150px]" />
                        ) : (
                          <div className="flex h-full min-h-[130px] items-center justify-center text-3xl font-bold">{initials(String(currentUserId || "MGB"))}</div>
                        )}
                        <span className="absolute bottom-2.5 left-2.5 rounded-lg border border-white/10 bg-black/65 px-2.5 py-1.5 text-[11px] font-semibold text-white">Anda{muted ? " · Mic mati" : ""}</span>
                      </div>

                      {joinedParticipants
                        .filter((participant) => participant.userId !== presentingParticipant.userId)
                        .map((participant) => (
                          <div key={participant.userId} className="relative min-h-[130px] min-w-[190px] flex-1 overflow-hidden rounded-[22px] border border-white/10 bg-[var(--erp-tone-1c1620)] lg:min-h-[150px] lg:flex-none">
                            {room.mediaMode === "VIDEO" ? (
                              <video autoPlay playsInline ref={getRemoteMediaRef(participant.userId) as (element: HTMLVideoElement | null) => void} className="h-full min-h-[130px] w-full object-cover lg:min-h-[150px]" />
                            ) : (
                              <>
                                <audio autoPlay ref={getRemoteMediaRef(participant.userId)} />
                                <div className="flex h-full min-h-[130px] items-center justify-center text-3xl font-bold">{initials(participant.user.fullname)}</div>
                              </>
                            )}
                            <span className="absolute bottom-2.5 left-2.5 max-w-[85%] truncate rounded-lg border border-white/10 bg-black/65 px-2.5 py-1.5 text-[11px] font-semibold text-white">{participant.user.fullname}</span>
                          </div>
                        ))}
                    </aside>
                  </div>
                ) : (
                  <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto px-3 pb-4 sm:px-6 sm:pb-6">
                    <div
                      className={`grid w-full content-center gap-3 sm:gap-4 ${
                        joinedParticipants.length === 0
                          ? "max-w-2xl grid-cols-1"
                          : joinedParticipants.length === 1
                            ? "max-w-5xl grid-cols-1 sm:grid-cols-2"
                            : joinedParticipants.length <= 3
                              ? "max-w-6xl grid-cols-2"
                              : joinedParticipants.length <= 7
                                ? "max-w-[1400px] grid-cols-2 lg:grid-cols-3"
                                : "max-w-[1600px] grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
                      }`}
                    >
                      <div
                        ref={sharingScreen ? localPresentationRef : undefined}
                        className={`group relative aspect-video min-h-[190px] overflow-hidden rounded-[24px] border bg-[var(--erp-tone-1c1620)] shadow-[0_16px_45px_rgba(0,0,0,0.22)] transition duration-300 sm:min-h-[230px] ${
                          sharingScreen
                            ? "border-emerald-300/60 ring-2 ring-emerald-400/20"
                            : "border-white/[0.09] hover:border-white/20"
                        }`}
                      >
                        {room.mediaMode === "VIDEO" ? (
                          <video ref={attachLocalVideo} autoPlay muted playsInline className={localVideoClass} />
                        ) : (
                          <div className="flex h-full min-h-[190px] items-center justify-center bg-[radial-gradient(circle,rgba(16,185,129,0.16),transparent_65%)] text-5xl font-bold sm:min-h-[230px]">
                            <span className="flex h-24 w-24 items-center justify-center rounded-full border border-emerald-200/20 bg-emerald-300/10 text-emerald-100 shadow-2xl">{initials(String(currentUserId || "MGB"))}</span>
                          </div>
                        )}
                        {sharingScreen && (
                          <>
                            {fullscreenButton(localPresentationRef.current)}
                            <span className="absolute right-16 top-3 rounded-lg border border-emerald-300/20 bg-emerald-400 px-2.5 py-1.5 text-[10px] font-extrabold tracking-wide text-[#062417]">LAYAR ANDA</span>
                          </>
                        )}
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 to-transparent" />
                        <span className="absolute bottom-3 left-3 inline-flex max-w-[85%] items-center gap-2 truncate rounded-xl border border-white/10 bg-black/55 px-3 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-xl">
                          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                          Anda{sharingScreen ? " · Berbagi layar" : ""}{muted ? " · Mic mati" : ""}
                        </span>
                        <span className="absolute right-3 top-3 rounded-lg border border-white/10 bg-black/45 px-2 py-1 text-[10px] font-semibold text-white/65 backdrop-blur">HOST</span>
                      </div>

                      {joinedParticipants.map((participant) => (
                        <div
                          key={participant.userId}
                          ref={remoteSharing[participant.userId] ? (element) => {
                            if (element) remotePresentationRef.current = element;
                          } : undefined}
                          className={`group relative aspect-video min-h-[190px] overflow-hidden rounded-[24px] border bg-[var(--erp-tone-1c1620)] shadow-[0_16px_45px_rgba(0,0,0,0.22)] transition duration-300 sm:min-h-[230px] ${
                            remoteSharing[participant.userId]
                              ? "border-emerald-300/60 ring-2 ring-emerald-400/20"
                              : "border-white/[0.09] hover:border-white/20"
                          }`}
                        >
                          {room.mediaMode === "VIDEO" ? (
                            <video
                              autoPlay
                              playsInline
                              ref={getRemoteMediaRef(participant.userId) as (element: HTMLVideoElement | null) => void}
                              className={`h-full min-h-[190px] w-full sm:min-h-[230px] ${
                                remoteSharing[participant.userId] ? "bg-black object-contain" : "object-cover"
                              }`}
                            />
                          ) : (
                            <>
                              <audio autoPlay ref={getRemoteMediaRef(participant.userId)} />
                              <div className="flex h-full min-h-[190px] items-center justify-center bg-[radial-gradient(circle,rgba(16,185,129,0.14),transparent_65%)] sm:min-h-[230px]">
                                <span className="flex h-24 w-24 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-4xl font-bold text-white/85 shadow-xl">{initials(participant.user.fullname)}</span>
                              </div>
                            </>
                          )}
                          {remoteSharing[participant.userId] && (
                            <>
                              <button type="button" onClick={(event) => void toggleFullscreen(event.currentTarget.parentElement)} title="Layar penuh" aria-label={`Layar penuh presentasi ${participant.user.fullname}`} className="absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/65 text-white shadow-lg backdrop-blur transition hover:bg-black/85 focus:outline-none focus:ring-2 focus:ring-emerald-400">
                                <Maximize2 className="h-4 w-4" />
                              </button>
                              <span className="absolute left-3 top-3 rounded-lg border border-emerald-300/20 bg-emerald-400 px-2.5 py-1.5 text-[10px] font-extrabold tracking-wide text-[#062417]">SHARING SCREEN</span>
                            </>
                          )}
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 to-transparent" />
                          <span className="absolute bottom-3 left-3 inline-flex max-w-[85%] items-center gap-2 truncate rounded-xl border border-white/10 bg-black/55 px-3 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-xl">
                            <span className={`h-2 w-2 shrink-0 rounded-full ${remoteSharing[participant.userId] ? "bg-emerald-300" : "bg-white/45"}`} />
                            {participant.user.fullname}
                            {remoteSharing[participant.userId] ? " · Berbagi layar" : ""}
                          </span>
                        </div>
                      ))}

                      {joinedParticipants.length === 0 && (
                        <div className="col-span-1 mt-1 flex items-center justify-center gap-2 text-center text-xs text-white/40 sm:col-span-2">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300" />
                          Menunggu peserta lain bergabung…
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </main>
            )}

            <footer className="relative z-20 shrink-0 border-t border-white/[0.08] bg-[var(--erp-tone-100d13)]/95 px-3 py-3 shadow-[0_-10px_35px_rgba(0,0,0,0.18)] backdrop-blur-xl sm:px-6 sm:py-4">
              <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={toggleMic}
                  title={muted ? "Nyalakan mikrofon" : "Matikan mikrofon"}
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.07] transition duration-200 hover:-translate-y-0.5 sm:h-[52px] sm:w-[52px] ${
                    muted
                      ? "bg-rose-600 text-white"
                      : "bg-white/10 text-white hover:bg-white/15"
                  }`}
                >
                  {muted ? (
                    <MicOff className="h-5 w-5" />
                  ) : (
                    <Mic className="h-5 w-5" />
                  )}
                </button>

                {room.mediaMode === "VIDEO" && (
                  <button
                    type="button"
                    onClick={toggleCamera}
                    title={cameraOff ? "Nyalakan kamera" : "Matikan kamera"}
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.07] transition duration-200 hover:-translate-y-0.5 sm:h-[52px] sm:w-[52px] ${
                      cameraOff
                        ? "bg-rose-600 text-white"
                        : "bg-white/10 text-white hover:bg-white/15"
                    }`}
                  >
                    {cameraOff ? (
                      <CameraOff className="h-5 w-5" />
                    ) : (
                      <Camera className="h-5 w-5" />
                    )}
                  </button>
                )}

                {room.kind === "MEETING" && room.mediaMode === "VIDEO" && (
                  <button
                    type="button"
                    onClick={() => void startScreenShare()}
                    title={
                      sharingScreen
                        ? "Hentikan berbagi layar"
                        : "Bagikan layar"
                    }
                    className={`flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/[0.07] px-4 text-xs font-bold transition duration-200 hover:-translate-y-0.5 sm:h-[52px] sm:px-5 sm:text-sm ${
                      sharingScreen
                        ? "bg-emerald-400 text-[#16101A] hover:bg-emerald-300"
                        : "bg-white/10 text-white hover:bg-white/15"
                    }`}
                  >
                    {sharingScreen ? (
                      <MonitorStop className="h-5 w-5" />
                    ) : (
                      <MonitorUp className="h-5 w-5" />
                    )}
                    <span className="hidden sm:inline">
                      {sharingScreen ? "Hentikan share" : "Bagikan layar"}
                    </span>
                  </button>
                )}

                {isFullscreen && (
                  <button
                    type="button"
                    onClick={() => void toggleFullscreen()}
                    title="Keluar dari layar penuh"
                    className="flex h-11 items-center justify-center gap-2 rounded-2xl bg-white/10 px-3 text-xs font-bold text-white transition hover:bg-white/15 sm:h-12 sm:px-4 sm:text-sm"
                  >
                    <Minimize2 className="h-5 w-5" />
                    <span className="hidden sm:inline">
                      Keluar fullscreen
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    void finish(
                      room.hostId === currentUserId ? "end" : "leave",
                    )
                  }
                  title={
                    room.kind === "MEETING"
                      ? room.hostId === currentUserId
                        ? "Akhiri meeting untuk semua"
                        : "Keluar dari meeting"
                      : "Akhiri panggilan"
                  }
                  className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-rose-300/20 bg-gradient-to-br from-rose-500 to-rose-700 px-5 font-bold text-white shadow-[0_10px_28px_rgba(225,29,72,0.25)] transition duration-200 hover:-translate-y-0.5 hover:from-rose-400 hover:to-rose-600 sm:h-[52px] sm:px-6"
                >
                  <Phone className="h-5 w-5 rotate-[135deg]" />
                  <span>
                    {room.kind === "MEETING"
                      ? room.hostId === currentUserId
                        ? "Akhiri"
                        : "Keluar"
                      : "Akhiri"}
                  </span>
                </button>
              </div>

              {room.kind === "MEETING" && (
                <p className="mt-3 text-center text-[10px] text-slate-500 sm:text-[11px]">
                  Layar presentasi menggunakan mode contain agar tidak
                  terpotong. Gunakan tombol fullscreen untuk memperbesar
                  tampilan layar yang dibagikan.
                </p>
              )}
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
