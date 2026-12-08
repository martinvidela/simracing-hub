"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { recordMinigameScore } from "@/actions/minigame";
import { createClient } from "@/lib/supabase/client";
import type { MinigameKind } from "@/types/minigame";

interface PlayRoomProps {
  initialRoomCode: string;
  currentUser: {
    username: string;
    avatarUrl: string | null;
  } | null;
}

type PresenceMeta = {
  presenceKey: string;
  displayName: string;
  isGuest: boolean;
  ready: boolean;
};

type RoomPlayer = PresenceMeta;

type RoundStartPayload = {
  roundId: string;
  game: MinigameKind;
  lightsDelayMs: number;
  targetMs: number;
  startedBy: string;
  participantKeys: string[];
};

type RoundResultStatus = "finished" | "false_start" | "timeout";

type RoundResultPayload = {
  roundId: string;
  presenceKey: string;
  displayName: string;
  isGuest: boolean;
  game: MinigameKind;
  status: RoundResultStatus;
  scoreMs: number | null;
  rawElapsedMs: number | null;
};

type ActiveRound = RoundStartPayload & {
  joinedMidRound: boolean;
};

type SemaforoStage = "sequence" | "go" | "done" | "false_start" | "timeout";
type FrenoStage =
  | "prep"
  | "running_visible"
  | "running_hidden"
  | "done"
  | "timeout";

type RoundSummary = {
  roundId: string;
  game: MinigameKind;
  targetMs: number;
  results: RoundResultPayload[];
  winnerKeys: string[];
  bestValidScore: number | null;
  participantsCount: number;
  playedWithOthers: boolean;
  didLocalWin: boolean;
  localStatus: RoundResultStatus | null;
  localScoreMs: number | null;
};

type SaveStatus =
  | { state: "idle" }
  | { state: "saving" }
  | { state: "saved"; wonRound: boolean; scoreMs: number }
  | { state: "skipped"; message: string }
  | { state: "error"; message: string };

type RealtimeChannelInstance = ReturnType<
  ReturnType<typeof createClient>["channel"]
>;

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_CODE_PATTERN = /^[A-Z0-9]{4,6}$/;
const GUEST_STORAGE_KEY = "simuhub-play-guest-alias";

const SEMAFORO_LIGHTS_COUNT = 5;
const SEMAFORO_STEP_MS = 450;
const SEMAFORO_HOLD_MIN_MS = 1200;
const SEMAFORO_HOLD_MAX_MS = 3800;
const SEMAFORO_MAX_WAIT_AFTER_GO_MS = 7500;

const FRENO_PREP_MS = 750;
const FRENO_TARGET_MIN_MS = 2500;
const FRENO_TARGET_MAX_MS = 4500;
const FRENO_VISIBLE_WINDOW_MS = 1000;
const FRENO_GRACE_AFTER_TARGET_MS = 6500;

const subscribeNoop = () => () => {};

function randomIntInclusive(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateRoomCode(length = 5): string {
  let code = "";
  for (let i = 0; i < length; i += 1) {
    const idx = Math.floor(Math.random() * ROOM_ALPHABET.length);
    code += ROOM_ALPHABET[idx] ?? "A";
  }
  return code;
}

let memoryFallbackGuestKey: string | null = null;

function getOrCreateGuestKey(): string {
  try {
    const existing = window.sessionStorage.getItem(GUEST_STORAGE_KEY);
    if (existing && /^invitado-[A-Z0-9]{4}$/.test(existing)) {
      return existing;
    }
    const created = `invitado-${generateRoomCode(4)}`;
    window.sessionStorage.setItem(GUEST_STORAGE_KEY, created);
    return created;
  } catch {
    if (!memoryFallbackGuestKey) {
      memoryFallbackGuestKey = `invitado-${generateRoomCode(4)}`;
    }
    return memoryFallbackGuestKey;
  }
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  return target.isContentEditable;
}

function isValidScoreForGame(game: MinigameKind, scoreMs: number): boolean {
  if (!Number.isInteger(scoreMs)) {
    return false;
  }
  if (game === "SEMAFORO") {
    return scoreMs >= 50 && scoreMs <= 10000;
  }
  return scoreMs >= 0 && scoreMs <= 10000;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isMinigameKind(value: unknown): value is MinigameKind {
  return value === "SEMAFORO" || value === "FRENO";
}

function isRoundStartPayload(value: unknown): value is RoundStartPayload {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.roundId === "string" &&
    isMinigameKind(value.game) &&
    typeof value.lightsDelayMs === "number" &&
    Number.isFinite(value.lightsDelayMs) &&
    typeof value.targetMs === "number" &&
    Number.isFinite(value.targetMs) &&
    typeof value.startedBy === "string" &&
    Array.isArray(value.participantKeys) &&
    value.participantKeys.every((item) => typeof item === "string")
  );
}

function isRoundResultPayload(value: unknown): value is RoundResultPayload {
  if (!isRecord(value)) {
    return false;
  }
  const validStatus =
    value.status === "finished" ||
    value.status === "false_start" ||
    value.status === "timeout";
  const validScore =
    value.scoreMs === null ||
    (typeof value.scoreMs === "number" && Number.isFinite(value.scoreMs));
  const validElapsed =
    value.rawElapsedMs === null ||
    (typeof value.rawElapsedMs === "number" &&
      Number.isFinite(value.rawElapsedMs));

  return (
    typeof value.roundId === "string" &&
    typeof value.presenceKey === "string" &&
    typeof value.displayName === "string" &&
    typeof value.isGuest === "boolean" &&
    isMinigameKind(value.game) &&
    validStatus &&
    validScore &&
    validElapsed
  );
}

function parsePresencePlayers(
  state: Record<string, PresenceMeta[]>
): RoomPlayer[] {
  const list: RoomPlayer[] = [];

  for (const [key, entries] of Object.entries(state)) {
    if (!Array.isArray(entries) || entries.length === 0) {
      continue;
    }
    const latest = entries[entries.length - 1];
    const displayName =
      latest && typeof latest.displayName === "string"
        ? latest.displayName
        : key;
    const isGuest = latest ? Boolean(latest.isGuest) : key.startsWith("invitado-");
    const ready = entries.some((entry) => Boolean(entry.ready));

    list.push({
      presenceKey: key,
      displayName,
      isGuest,
      ready,
    });
  }

  return list.sort((a, b) =>
    a.presenceKey < b.presenceKey ? -1 : a.presenceKey > b.presenceKey ? 1 : 0
  );
}

function createRoundId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `r-${Date.now()}-${generateRoomCode(6)}`;
}

export function PlayRoom({ initialRoomCode, currentUser }: PlayRoomProps) {
  const router = useRouter();
  const roomCode = initialRoomCode;
  const loggedUsername = currentUser?.username ?? null;
  const isAuthenticated = loggedUsername !== null;

  const clientGuestAlias = useSyncExternalStore(
    subscribeNoop,
    getOrCreateGuestKey,
    () => null
  );

  const identity = useMemo(() => {
    if (loggedUsername) {
      return {
        presenceKey: loggedUsername,
        displayName: loggedUsername,
        isGuest: false,
      };
    }
    if (!clientGuestAlias) {
      return null;
    }
    return {
      presenceKey: clientGuestAlias,
      displayName: clientGuestAlias,
      isGuest: true,
    };
  }, [clientGuestAlias, loggedUsername]);

  const presenceKey = identity?.presenceKey ?? null;
  const displayName = identity?.displayName ?? null;
  const isGuest = identity?.isGuest ?? true;

  const [joinInput, setJoinInput] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const [connectionState, setConnectionState] = useState<
    "connecting" | "connected" | "error"
  >("connecting");
  const [players, setPlayers] = useState<RoomPlayer[]>([]);

  const [activeRound, setActiveRound] = useState<ActiveRound | null>(null);
  const [semaforoLightsLit, setSemaforoLightsLit] = useState(0);
  const [semaforoStage, setSemaforoStage] =
    useState<SemaforoStage>("sequence");
  const [frenoStage, setFrenoStage] = useState<FrenoStage>("prep");
  const [frenoClockMs, setFrenoClockMs] = useState(0);

  const [roundResults, setRoundResults] = useState<RoundResultPayload[]>([]);
  const [roundSummary, setRoundSummary] = useState<RoundSummary | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ state: "idle" });

  const channelRef = useRef<RealtimeChannelInstance | null>(null);
  const roundTimeoutsRef = useRef<Set<number>>(new Set());
  const copyTimeoutRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const activeRoundRef = useRef<ActiveRound | null>(null);
  const playersRef = useRef<RoomPlayer[]>([]);
  const resultsByKeyRef = useRef<Map<string, RoundResultPayload>>(new Map());
  const finalizedRoundsRef = useRef<Set<string>>(new Set());
  const savedRoundsRef = useRef<Set<string>>(new Set());
  const localAttemptDoneRef = useRef(false);
  const lightsOutPerfRef = useRef<number | null>(null);
  const frenoStartPerfRef = useRef<number | null>(null);
  const autoStartSignatureRef = useRef<string | null>(null);
  const semaforoStageRef = useRef<SemaforoStage>("sequence");
  const frenoStageRef = useRef<FrenoStage>("prep");

  const clearRoundTimers = useCallback(() => {
    for (const timeoutId of roundTimeoutsRef.current) {
      window.clearTimeout(timeoutId);
    }
    roundTimeoutsRef.current.clear();

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const scheduleRoundTimeout = useCallback(
    (callback: () => void, delayMs: number) => {
      const id = window.setTimeout(() => {
        roundTimeoutsRef.current.delete(id);
        callback();
      }, delayMs);
      roundTimeoutsRef.current.add(id);
      return id;
    },
    []
  );

  useEffect(() => {
    return () => {
      clearRoundTimers();
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
        copyTimeoutRef.current = null;
      }
    };
  }, [clearRoundTimers]);

  const trackReadyState = useCallback(
    async (ready: boolean) => {
      const channel = channelRef.current;
      if (!channel || !presenceKey || !displayName) {
        return;
      }
      try {
        await channel.track({
          presenceKey,
          displayName,
          isGuest,
          ready,
        });
      } catch (error) {
        console.error("[play] presence.track failed:", error);
      }
    },
    [displayName, isGuest, presenceKey]
  );

  const persistScore = useCallback(
    async (
      roundId: string,
      game: MinigameKind,
      scoreMs: number,
      wonRound: boolean
    ) => {
      if (!isAuthenticated) {
        setSaveStatus({
          state: "skipped",
          message:
            "Jugando como invitado. Iniciá sesión para sumar marcas y victorias al ranking.",
        });
        return;
      }

      if (savedRoundsRef.current.has(roundId)) {
        return;
      }
      savedRoundsRef.current.add(roundId);
      setSaveStatus({ state: "saving" });

      const result = await recordMinigameScore({
        game,
        scoreMs,
        wonRound,
      });

      if (!result.ok) {
        setSaveStatus({
          state: "error",
          message: result.error,
        });
        return;
      }

      setSaveStatus({
        state: "saved",
        wonRound,
        scoreMs,
      });
      router.refresh();
    },
    [isAuthenticated, router]
  );

  const finalizeRound = useCallback(
    (roundId: string) => {
      const currentRound = activeRoundRef.current;
      if (!currentRound || currentRound.roundId !== roundId) {
        return;
      }
      if (finalizedRoundsRef.current.has(roundId)) {
        return;
      }
      finalizedRoundsRef.current.add(roundId);
      clearRoundTimers();

      const results = Array.from(resultsByKeyRef.current.values());
      const activeParticipants = results.filter(
        (entry) =>
          entry.status === "finished" || entry.status === "false_start"
      );

      const validEntries = activeParticipants.filter(
        (entry): entry is RoundResultPayload & { scoreMs: number } =>
          entry.status === "finished" &&
          entry.scoreMs !== null &&
          isValidScoreForGame(currentRound.game, entry.scoreMs)
      );

      let bestValidScore: number | null = null;
      for (const entry of validEntries) {
        if (bestValidScore === null || entry.scoreMs < bestValidScore) {
          bestValidScore = entry.scoreMs;
        }
      }

      const winnerKeys =
        bestValidScore !== null
          ? validEntries
              .filter((entry) => entry.scoreMs === bestValidScore)
              .map((entry) => entry.presenceKey)
          : [];

      const localResult = presenceKey
        ? (resultsByKeyRef.current.get(presenceKey) ?? null)
        : null;

      const playedWithOthers = activeParticipants.length >= 2;
      const didLocalWin =
        playedWithOthers &&
        presenceKey !== null &&
        winnerKeys.includes(presenceKey);

      setActiveRound(null);
      activeRoundRef.current = null;
      lightsOutPerfRef.current = null;
      frenoStartPerfRef.current = null;
      localAttemptDoneRef.current = true;

      setRoundSummary({
        roundId,
        game: currentRound.game,
        targetMs: currentRound.targetMs,
        results,
        winnerKeys,
        bestValidScore,
        participantsCount: activeParticipants.length,
        playedWithOthers,
        didLocalWin,
        localStatus: localResult?.status ?? null,
        localScoreMs: localResult?.scoreMs ?? null,
      });

      void trackReadyState(false);

      if (currentRound.joinedMidRound) {
        setSaveStatus({
          state: "skipped",
          message:
            "Te sumaste con la ronda empezada. Ya podés prepararte para la próxima.",
        });
        return;
      }

      if (!localResult || localResult.status === "false_start") {
        setSaveStatus({
          state: "skipped",
          message: "Salida en falso — esta marca no se guarda en el ranking.",
        });
        return;
      }

      if (localResult.status === "timeout" || localResult.scoreMs === null) {
        setSaveStatus({
          state: "skipped",
          message: "Se cerró el tiempo de la ronda sin marca registrada.",
        });
        return;
      }

      if (!isValidScoreForGame(currentRound.game, localResult.scoreMs)) {
        setSaveStatus({
          state: "skipped",
          message:
            currentRound.game === "SEMAFORO"
              ? "Marca fuera de rango (50 a 10000 ms); no se guarda."
              : "Diferencia fuera de rango (0 a 10000 ms); no se guarda.",
        });
        return;
      }

      void persistScore(
        roundId,
        currentRound.game,
        localResult.scoreMs,
        didLocalWin
      );
    },
    [clearRoundTimers, persistScore, presenceKey, trackReadyState]
  );

  const checkReadyToFinalize = useCallback(
    (roundId: string) => {
      const currentRound = activeRoundRef.current;
      if (!currentRound || currentRound.roundId !== roundId) {
        return;
      }
      const connectedKeys = new Set(
        playersRef.current.map((player) => player.presenceKey)
      );
      const pendingPlayerExists = currentRound.participantKeys.some(
        (key) => !resultsByKeyRef.current.has(key) && connectedKeys.has(key)
      );

      if (!pendingPlayerExists) {
        finalizeRound(roundId);
      }
    },
    [finalizeRound]
  );

  const broadcastLocalResult = useCallback(
    (payload: RoundResultPayload) => {
      const channel = channelRef.current;
      resultsByKeyRef.current.set(payload.presenceKey, payload);
      setRoundResults(Array.from(resultsByKeyRef.current.values()));

      if (channel) {
        void channel.send({
          type: "broadcast",
          event: "round:result",
          payload,
        });
      }

      checkReadyToFinalize(payload.roundId);
    },
    [checkReadyToFinalize]
  );

  const startLocalRound = useCallback(
    (payload: RoundStartPayload) => {
      if (!presenceKey) {
        return;
      }

      clearRoundTimers();
      resultsByKeyRef.current = new Map();
      setRoundResults([]);
      setRoundSummary(null);
      setSaveStatus({ state: "idle" });
      lightsOutPerfRef.current = null;
      frenoStartPerfRef.current = null;
      autoStartSignatureRef.current = null;

      const joinedMidRound = !payload.participantKeys.includes(presenceKey);
      localAttemptDoneRef.current = joinedMidRound;

      const nextRound: ActiveRound = {
        ...payload,
        joinedMidRound,
      };
      activeRoundRef.current = nextRound;
      setActiveRound(nextRound);

      if (typeof document !== "undefined") {
        const active = document.activeElement;
        if (active instanceof HTMLElement && !isEditableElement(active)) {
          active.blur();
        }
      }

      if (payload.game === "SEMAFORO") {
        setSemaforoLightsLit(1);
        setSemaforoStage("sequence");
        semaforoStageRef.current = "sequence";

        for (let light = 2; light <= SEMAFORO_LIGHTS_COUNT; light += 1) {
          scheduleRoundTimeout(() => {
            if (activeRoundRef.current?.roundId !== payload.roundId) {
              return;
            }
            setSemaforoLightsLit(light);
          }, (light - 1) * SEMAFORO_STEP_MS);
        }

        const totalBuildMs =
          (SEMAFORO_LIGHTS_COUNT - 1) * SEMAFORO_STEP_MS +
          payload.lightsDelayMs;

        scheduleRoundTimeout(() => {
          if (activeRoundRef.current?.roundId !== payload.roundId) {
            return;
          }
          lightsOutPerfRef.current = performance.now();
          setSemaforoLightsLit(0);
          if (!localAttemptDoneRef.current) {
            setSemaforoStage("go");
            semaforoStageRef.current = "go";
          }
        }, totalBuildMs);

        scheduleRoundTimeout(() => {
          if (activeRoundRef.current?.roundId !== payload.roundId) {
            return;
          }
          if (!localAttemptDoneRef.current && displayName) {
            localAttemptDoneRef.current = true;
            setSemaforoStage("timeout");
            semaforoStageRef.current = "timeout";
            broadcastLocalResult({
              roundId: payload.roundId,
              presenceKey,
              displayName,
              isGuest,
              game: "SEMAFORO",
              status: "timeout",
              scoreMs: null,
              rawElapsedMs: null,
            });
          }
          finalizeRound(payload.roundId);
        }, totalBuildMs + SEMAFORO_MAX_WAIT_AFTER_GO_MS);

        return;
      }

      setFrenoClockMs(0);
      setFrenoStage("prep");
      frenoStageRef.current = "prep";

      scheduleRoundTimeout(() => {
        if (activeRoundRef.current?.roundId !== payload.roundId) {
          return;
        }
        const startedAt = performance.now();
        frenoStartPerfRef.current = startedAt;
        if (!localAttemptDoneRef.current) {
          setFrenoStage("running_visible");
          frenoStageRef.current = "running_visible";
        }

        const tick = () => {
          if (
            activeRoundRef.current?.roundId !== payload.roundId ||
            localAttemptDoneRef.current
          ) {
            return;
          }
          const elapsed = performance.now() - startedAt;
          if (elapsed < FRENO_VISIBLE_WINDOW_MS) {
            setFrenoClockMs(Math.round(elapsed));
            rafRef.current = window.requestAnimationFrame(tick);
          } else {
            setFrenoClockMs(FRENO_VISIBLE_WINDOW_MS);
            setFrenoStage("running_hidden");
            frenoStageRef.current = "running_hidden";
            rafRef.current = null;
          }
        };

        rafRef.current = window.requestAnimationFrame(tick);
      }, FRENO_PREP_MS);

      scheduleRoundTimeout(() => {
        if (activeRoundRef.current?.roundId !== payload.roundId) {
          return;
        }
        if (!localAttemptDoneRef.current && displayName) {
          localAttemptDoneRef.current = true;
          setFrenoStage("timeout");
          frenoStageRef.current = "timeout";
          broadcastLocalResult({
            roundId: payload.roundId,
            presenceKey,
            displayName,
            isGuest,
            game: "FRENO",
            status: "timeout",
            scoreMs: null,
            rawElapsedMs: null,
          });
        }
        finalizeRound(payload.roundId);
      }, FRENO_PREP_MS + payload.targetMs + FRENO_GRACE_AFTER_TARGET_MS);
    },
    [
      broadcastLocalResult,
      clearRoundTimers,
      displayName,
      finalizeRound,
      isGuest,
      presenceKey,
      scheduleRoundTimeout,
    ]
  );

  const handlePlayerAction = useCallback(() => {
    const currentRound = activeRoundRef.current;
    if (
      !currentRound ||
      !presenceKey ||
      !displayName ||
      localAttemptDoneRef.current
    ) {
      return;
    }

    if (currentRound.game === "SEMAFORO") {
      localAttemptDoneRef.current = true;
      const lightsOutAt = lightsOutPerfRef.current;

      if (lightsOutAt === null) {
        setSemaforoStage("false_start");
        semaforoStageRef.current = "false_start";
        broadcastLocalResult({
          roundId: currentRound.roundId,
          presenceKey,
          displayName,
          isGuest,
          game: "SEMAFORO",
          status: "false_start",
          scoreMs: null,
          rawElapsedMs: null,
        });
        return;
      }

      const reactionMs = Math.round(performance.now() - lightsOutAt);
      if (reactionMs < 50) {
        setSemaforoStage("false_start");
        semaforoStageRef.current = "false_start";
        broadcastLocalResult({
          roundId: currentRound.roundId,
          presenceKey,
          displayName,
          isGuest,
          game: "SEMAFORO",
          status: "false_start",
          scoreMs: null,
          rawElapsedMs: reactionMs,
        });
        return;
      }

      setSemaforoStage("done");
      semaforoStageRef.current = "done";
      broadcastLocalResult({
        roundId: currentRound.roundId,
        presenceKey,
        displayName,
        isGuest,
        game: "SEMAFORO",
        status: "finished",
        scoreMs: reactionMs,
        rawElapsedMs: reactionMs,
      });
      return;
    }

    const frenoStartedAt = frenoStartPerfRef.current;
    if (frenoStartedAt === null || frenoStageRef.current === "prep") {
      return;
    }

    localAttemptDoneRef.current = true;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const elapsedMs = Math.round(performance.now() - frenoStartedAt);
    const diffMs = Math.abs(elapsedMs - currentRound.targetMs);
    setFrenoClockMs(elapsedMs);
    setFrenoStage("done");
    frenoStageRef.current = "done";

    broadcastLocalResult({
      roundId: currentRound.roundId,
      presenceKey,
      displayName,
      isGuest,
      game: "FRENO",
      status: "finished",
      scoreMs: diffMs,
      rawElapsedMs: elapsedMs,
    });
  }, [broadcastLocalResult, displayName, isGuest, presenceKey]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" && event.key !== " ") {
        return;
      }
      if (
        isEditableElement(event.target) ||
        isEditableElement(document.activeElement)
      ) {
        return;
      }
      if (!activeRoundRef.current || localAttemptDoneRef.current) {
        return;
      }
      event.preventDefault();
      if (event.repeat) {
        return;
      }
      handlePlayerAction();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [handlePlayerAction]);

  const startLocalRoundRef = useRef(startLocalRound);
  const checkReadyToFinalizeRef = useRef(checkReadyToFinalize);

  useEffect(() => {
    startLocalRoundRef.current = startLocalRound;
    checkReadyToFinalizeRef.current = checkReadyToFinalize;
  }, [checkReadyToFinalize, startLocalRound]);

  useEffect(() => {
    if (!presenceKey || !displayName) {
      return;
    }

    let disposed = false;
    const supabase = createClient();

    clearRoundTimers();
    activeRoundRef.current = null;
    resultsByKeyRef.current = new Map();
    finalizedRoundsRef.current = new Set();
    localAttemptDoneRef.current = false;
    lightsOutPerfRef.current = null;
    frenoStartPerfRef.current = null;
    autoStartSignatureRef.current = null;

    const channel = supabase.channel(`play:${roomCode}`, {
      config: {
        broadcast: { self: true },
        presence: { key: presenceKey },
      },
    });
    channelRef.current = channel;

    const syncPlayers = () => {
      if (disposed) {
        return;
      }
      const rawState = channel.presenceState<PresenceMeta>();
      const parsed = parsePresencePlayers(rawState);
      playersRef.current = parsed;
      setPlayers(parsed);

      const running = activeRoundRef.current;
      if (running) {
        checkReadyToFinalizeRef.current(running.roundId);
      }
    };

    channel
      .on("presence", { event: "sync" }, syncPlayers)
      .on("presence", { event: "join" }, syncPlayers)
      .on("presence", { event: "leave" }, syncPlayers)
      .on<RoundStartPayload>(
        "broadcast",
        { event: "round:start" },
        (message) => {
          if (disposed) {
            return;
          }
          if (!isRoundStartPayload(message.payload)) {
            return;
          }
          startLocalRoundRef.current(message.payload);
        }
      )
      .on<RoundResultPayload>(
        "broadcast",
        { event: "round:result" },
        (message) => {
          if (disposed) {
            return;
          }
          const payload = message.payload;
          if (!isRoundResultPayload(payload)) {
            return;
          }
          const running = activeRoundRef.current;
          if (!running || running.roundId !== payload.roundId) {
            return;
          }
          resultsByKeyRef.current.set(payload.presenceKey, payload);
          setRoundResults(Array.from(resultsByKeyRef.current.values()));
          checkReadyToFinalizeRef.current(payload.roundId);
        }
      )
      .subscribe(async (status) => {
        if (disposed) {
          return;
        }
        if (status === "SUBSCRIBED") {
          setConnectionState("connected");
          await channel.track({
            presenceKey,
            displayName,
            isGuest,
            ready: false,
          });
          syncPlayers();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setConnectionState("error");
        }
      });

    return () => {
      disposed = true;
      clearRoundTimers();
      channelRef.current = null;
      playersRef.current = [];
      void supabase.removeChannel(channel);
    };
  }, [clearRoundTimers, displayName, isGuest, presenceKey, roomCode]);

  const emitRoundStart = useCallback(
    async (forcedGame?: MinigameKind) => {
      const channel = channelRef.current;
      if (!channel || !presenceKey || connectionState !== "connected") {
        return;
      }

      const chosenGame: MinigameKind =
        forcedGame ?? (Math.random() < 0.5 ? "SEMAFORO" : "FRENO");

      const currentPlayers = playersRef.current;
      const participantKeys =
        currentPlayers.length > 0
          ? currentPlayers.map((player) => player.presenceKey)
          : [presenceKey];

      const payload: RoundStartPayload = {
        roundId: createRoundId(),
        game: chosenGame,
        lightsDelayMs: randomIntInclusive(
          SEMAFORO_HOLD_MIN_MS,
          SEMAFORO_HOLD_MAX_MS
        ),
        targetMs: randomIntInclusive(FRENO_TARGET_MIN_MS, FRENO_TARGET_MAX_MS),
        startedBy: presenceKey,
        participantKeys,
      };

      await channel.send({
        type: "broadcast",
        event: "round:start",
        payload,
      });
    },
    [connectionState, presenceKey]
  );

  useEffect(() => {
    if (
      connectionState !== "connected" ||
      !presenceKey ||
      activeRound !== null ||
      players.length < 2
    ) {
      autoStartSignatureRef.current = null;
      return;
    }

    const allReady = players.every((player) => player.ready);
    if (!allReady) {
      autoStartSignatureRef.current = null;
      return;
    }

    const hostKey = players[0]?.presenceKey;
    if (hostKey !== presenceKey) {
      return;
    }

    const signature = players.map((player) => player.presenceKey).join("|");
    if (autoStartSignatureRef.current === signature) {
      return;
    }
    autoStartSignatureRef.current = signature;

    void emitRoundStart();
  }, [activeRound, connectionState, emitRoundStart, players, presenceKey]);

  const myPlayer = presenceKey
    ? (players.find((player) => player.presenceKey === presenceKey) ?? null)
    : null;
  const myReady = myPlayer?.ready ?? false;
  const isMultiplayer = players.length >= 2;
  const readyCount = players.filter((player) => player.ready).length;
  const localRoundResult = presenceKey
    ? (roundResults.find((entry) => entry.presenceKey === presenceKey) ?? null)
    : null;

  const handleToggleReady = () => {
    void trackReadyState(!myReady);
  };

  const handleCopyRoomLink = async () => {
    const shareUrl = `${window.location.origin}/play?sala=${roomCode}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
      copyTimeoutRef.current = window.setTimeout(() => {
        copyTimeoutRef.current = null;
        setCopiedLink(false);
      }, 2200);
    } catch {
      setJoinError(`Copiá este enlace: ${shareUrl}`);
    }
  };

  const handleNewRoom = () => {
    const nextCode = generateRoomCode(5);
    setJoinError(null);
    router.replace(`/play?sala=${nextCode}`, { scroll: false });
  };

  const handleJoinRoomSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = joinInput.trim().toUpperCase();
    if (!ROOM_CODE_PATTERN.test(cleaned)) {
      setJoinError("El código debe tener entre 4 y 6 letras o números.");
      return;
    }
    setJoinError(null);
    setJoinInput("");
    router.replace(`/play?sala=${cleaned}`, { scroll: false });
  };

  return (
    <div className="space-y-6">
      {/* Cabecera de sala */}
      <section className="rounded-2xl border border-line bg-surface p-5 shadow-glow sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">
                Sala
              </span>
              <span className="rounded-lg border border-accent/50 bg-accent-soft px-3 py-1 font-mono text-sm font-bold tracking-widest text-fg">
                {roomCode}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-0.5 font-mono text-[11px] text-muted">
                <span
                  className={`h-2 w-2 rounded-full ${
                    connectionState === "connected"
                      ? "bg-live"
                      : connectionState === "error"
                        ? "bg-danger"
                        : "bg-accent"
                  }`}
                />
                {connectionState === "connected"
                  ? "En línea"
                  : connectionState === "error"
                    ? "Sin conexión"
                    : "Conectando..."}
              </span>
            </div>

            <p className="text-xs text-muted">
              Pasale el link a tus amigos para correr mano a mano en la misma
              sala.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyRoomLink}
              className="cursor-pointer rounded-xl border border-line bg-surface-2 px-3.5 py-2 font-mono text-xs font-semibold text-fg transition hover:border-accent"
            >
              {copiedLink ? "¡Link copiado!" : "Copiar link"}
            </button>
            <button
              type="button"
              onClick={handleNewRoom}
              className="cursor-pointer rounded-xl border border-line bg-surface-2 px-3.5 py-2 font-mono text-xs font-semibold text-fg transition hover:border-accent"
            >
              Nueva sala
            </button>

            <form
              onSubmit={handleJoinRoomSubmit}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={joinInput}
                onChange={(event) =>
                  setJoinInput(event.target.value.toUpperCase())
                }
                maxLength={6}
                placeholder="Ir a sala"
                aria-label="Código de sala"
                className="w-24 rounded-xl border border-line bg-bg px-2.5 py-1.5 font-mono text-xs uppercase text-fg placeholder:text-muted focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-accent px-3 py-1.5 font-mono text-xs font-semibold text-on-accent transition hover:bg-accent/85"
              >
                Ir
              </button>
            </form>
          </div>
        </div>

        {joinError && (
          <p className="mt-3 font-mono text-xs text-danger">{joinError}</p>
        )}

        {!isAuthenticated && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-xs">
            <span className="text-muted">
              Estás jugando como{" "}
              <span className="font-mono font-semibold text-fg">
                {displayName ?? "invitado"}
              </span>
              . Podés divertirte igual, aunque tus marcas no entran al ranking.
            </span>
            <Link
              href="/login"
              className="font-mono font-semibold text-accent hover:underline"
            >
              Iniciar sesión →
            </Link>
          </div>
        )}
      </section>

      {/* Zona principal: Pista + Jugadores */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Arena */}
        <section className="rounded-2xl border border-line bg-surface p-5 shadow-glow sm:p-6 lg:col-span-2">
          {!activeRound ? (
            <div className="flex min-h-[320px] flex-col justify-between gap-6">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-fg">
                  {roundSummary
                    ? roundSummary.game === "SEMAFORO"
                      ? "Resultado — Largada de Semáforo"
                      : "Resultado — Clavá el Freno"
                    : "¿Listos para largar?"}
                </h2>
                <p className="mt-1 text-sm text-muted">
                  {roundSummary
                    ? roundSummary.playedWithOthers
                      ? roundSummary.didLocalWin
                        ? "¡La rompiste! Te quedaste con la ronda."
                        : "Buena pasada. Tocá Listo o arrancá otra ronda."
                      : "Ronda jugada en solitario. Sumá a alguien al link para pelear victorias."
                    : isMultiplayer
                      ? `Cuando todos toquen "Listo" (${readyCount}/${players.length}), sale un minijuego al azar.`
                      : "Estás solo en la sala. Podés largar directo para practicar o sumar amigos con el link."}
                </p>
              </div>

              {roundSummary && (
                <div className="space-y-3 rounded-xl border border-line bg-surface-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider text-fg">
                      Tiempos de la ronda
                    </span>
                    {roundSummary.game === "FRENO" && (
                      <span className="font-mono text-xs tabular-nums text-muted">
                        Objetivo: {roundSummary.targetMs} ms
                      </span>
                    )}
                  </div>

                  {roundSummary.results.length === 0 ? (
                    <p className="text-xs text-muted">
                      Nadie llegó a registrar marca en esta ronda.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {[...roundSummary.results]
                        .sort((a, b) => {
                          if (a.scoreMs === null && b.scoreMs === null) {
                            return 0;
                          }
                          if (a.scoreMs === null) return 1;
                          if (b.scoreMs === null) return -1;
                          return a.scoreMs - b.scoreMs;
                        })
                        .map((entry) => {
                          const isWinner =
                            roundSummary.playedWithOthers &&
                            roundSummary.winnerKeys.includes(entry.presenceKey);
                          return (
                            <li
                              key={entry.presenceKey}
                              className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm ${
                                isWinner
                                  ? "border-live/50 bg-live/10"
                                  : "border-line bg-surface"
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <span className="truncate font-medium text-fg">
                                  {entry.isGuest
                                    ? entry.displayName
                                    : `@${entry.displayName}`}
                                </span>
                                {isWinner && (
                                  <span className="rounded bg-live/20 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-live">
                                    Ganador
                                  </span>
                                )}
                              </div>

                              <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-fg">
                                {entry.status === "false_start" ? (
                                  <span className="text-danger">
                                    Salida en falso
                                  </span>
                                ) : entry.status === "timeout" ||
                                  entry.scoreMs === null ? (
                                  <span className="text-muted">Sin tiempo</span>
                                ) : roundSummary.game === "FRENO" ? (
                                  <span>
                                    ±{entry.scoreMs} ms{" "}
                                    <span className="text-muted">
                                      ({entry.rawElapsedMs} ms)
                                    </span>
                                  </span>
                                ) : (
                                  <span>{entry.scoreMs} ms</span>
                                )}
                              </span>
                            </li>
                          );
                        })}
                    </ul>
                  )}

                  {saveStatus.state === "saving" && (
                    <p className="font-mono text-xs text-muted">
                      Guardando marca en tu perfil...
                    </p>
                  )}
                  {saveStatus.state === "saved" && (
                    <p className="font-mono text-xs tabular-nums text-live">
                      Marca guardada: {saveStatus.scoreMs} ms
                      {saveStatus.wonRound ? " (¡+1 ronda ganada!)" : ""}.
                    </p>
                  )}
                  {saveStatus.state === "skipped" && (
                    <p className="font-mono text-xs text-muted">
                      {saveStatus.message}
                    </p>
                  )}
                  {saveStatus.state === "error" && (
                    <p className="font-mono text-xs text-danger">
                      {saveStatus.message}
                    </p>
                  )}
                </div>
              )}

              {/* Controles de sala */}
              <div className="flex flex-wrap items-center gap-3">
                {isMultiplayer ? (
                  <>
                    <button
                      type="button"
                      disabled={connectionState !== "connected"}
                      onClick={handleToggleReady}
                      className={`cursor-pointer rounded-xl px-5 py-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                        myReady
                          ? "border border-live bg-live/15 text-live hover:bg-live/20"
                          : "bg-accent text-on-accent hover:bg-accent/85"
                      }`}
                    >
                      {myReady ? "Listo ✓ (tocar para cancelar)" : "Estoy listo"}
                    </button>
                    <button
                      type="button"
                      disabled={connectionState !== "connected"}
                      onClick={() => void emitRoundStart()}
                      className="cursor-pointer rounded-xl border border-line bg-surface-2 px-4 py-3 font-mono text-xs font-semibold text-fg transition hover:border-accent disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Largar igual
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={connectionState !== "connected"}
                      onClick={() => void emitRoundStart()}
                      className="cursor-pointer rounded-xl bg-accent px-5 py-3 text-sm font-bold text-on-accent transition hover:bg-accent/85 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Arrancar ronda aleatoria
                    </button>
                    <button
                      type="button"
                      disabled={connectionState !== "connected"}
                      onClick={() => void emitRoundStart("SEMAFORO")}
                      className="cursor-pointer rounded-xl border border-line bg-surface-2 px-4 py-3 font-mono text-xs font-semibold text-fg transition hover:border-accent disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Jugar Semáforo
                    </button>
                    <button
                      type="button"
                      disabled={connectionState !== "connected"}
                      onClick={() => void emitRoundStart("FRENO")}
                      className="cursor-pointer rounded-xl border border-line bg-surface-2 px-4 py-3 font-mono text-xs font-semibold text-fg transition hover:border-accent disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Jugar Clavá el Freno
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : activeRound.joinedMidRound ? (
            <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-center">
              <span className="rounded-lg border border-accent/40 bg-accent-soft px-3 py-1 font-mono text-xs font-semibold text-fg">
                Ronda en curso
              </span>
              <h2 className="text-xl font-bold text-fg">
                {activeRound.game === "SEMAFORO"
                  ? "Largada de Semáforo"
                  : "Clavá el Freno"}
              </h2>
              <p className="max-w-md text-sm text-muted">
                La ronda ya había largado cuando entraste. En unos segundos se
                termina y corrés la siguiente.
              </p>
            </div>
          ) : activeRound.game === "SEMAFORO" ? (
            <div className="flex min-h-[320px] flex-col justify-between gap-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                    Minijuego 1
                  </span>
                  <h2 className="text-xl font-bold text-fg">
                    Largada de Semáforo
                  </h2>
                </div>
                <span className="rounded-lg border border-line bg-surface-2 px-3 py-1 font-mono text-xs text-muted">
                  Clic o barra Espacio
                </span>
              </div>

              {/* Semáforo de 5 luces */}
              <div className="flex items-center justify-center gap-3 rounded-2xl border border-line bg-surface-2 py-8 sm:gap-5">
                {Array.from(
                  { length: SEMAFORO_LIGHTS_COUNT },
                  (_, index) => index + 1
                ).map((lightNumber) => {
                  const isLit = lightNumber <= semaforoLightsLit;
                  return (
                    <div
                      key={lightNumber}
                      className={`h-11 w-11 rounded-full border-2 transition-all duration-75 sm:h-14 sm:w-14 ${
                        isLit
                          ? "border-danger bg-danger shadow-[0_0_24px_var(--danger)]"
                          : "border-line bg-bg"
                      }`}
                    />
                  );
                })}
              </div>

              {/* Pad de reacción */}
              <button
                type="button"
                onPointerDown={(event) => {
                  if (event.button !== 0) {
                    return;
                  }
                  handlePlayerAction();
                }}
                disabled={
                  semaforoStage === "done" ||
                  semaforoStage === "false_start" ||
                  semaforoStage === "timeout"
                }
                className={`w-full cursor-pointer select-none rounded-2xl border px-6 py-7 text-center transition focus:outline-none ${
                  semaforoStage === "go"
                    ? "border-live bg-live/20 text-live"
                    : semaforoStage === "false_start"
                      ? "cursor-default border-danger/60 bg-danger/15 text-danger"
                      : semaforoStage === "done"
                        ? "cursor-default border-accent/60 bg-accent-soft text-fg"
                        : "border-line bg-surface-2 text-fg hover:border-accent"
                }`}
              >
                {semaforoStage === "sequence" && (
                  <span className="block text-base font-bold">
                    Esperá a que se apaguen todas las luces...
                  </span>
                )}
                {semaforoStage === "go" && (
                  <span className="block text-xl font-extrabold uppercase tracking-wide">
                    ¡YA! ¡TOCÁ O APRETÁ ESPACIO!
                  </span>
                )}
                {semaforoStage === "false_start" && (
                  <span className="block text-base font-bold">
                    ¡Salida en falso! Te adelantaste a las luces.
                  </span>
                )}
                {semaforoStage === "timeout" && (
                  <span className="block text-base font-bold text-muted">
                    Se acabó el tiempo de la ronda.
                  </span>
                )}
                {semaforoStage === "done" && (
                  <span className="block font-mono text-lg font-bold tabular-nums">
                    Tu tiempo: {localRoundResult?.scoreMs ?? 0} ms — esperando al
                    resto...
                  </span>
                )}
              </button>
            </div>
          ) : (
            <div className="flex min-h-[320px] flex-col justify-between gap-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                    Minijuego 2
                  </span>
                  <h2 className="text-xl font-bold text-fg">Clavá el Freno</h2>
                </div>
                <span className="rounded-lg border border-line bg-surface-2 px-3 py-1 font-mono text-xs text-muted">
                  Clic o barra Espacio
                </span>
              </div>

              <div className="grid gap-4 rounded-2xl border border-line bg-surface-2 p-6 text-center sm:grid-cols-2">
                <div>
                  <p className="font-mono text-xs uppercase tracking-wider text-muted">
                    Objetivo a clavar
                  </p>
                  <p className="mt-1 font-mono text-3xl font-extrabold tabular-nums text-fg">
                    {activeRound.targetMs} ms
                  </p>
                </div>

                <div>
                  <p className="font-mono text-xs uppercase tracking-wider text-muted">
                    Cronómetro
                  </p>
                  <p className="mt-1 font-mono text-3xl font-extrabold tabular-nums text-accent">
                    {frenoStage === "prep"
                      ? "Listos..."
                      : frenoStage === "running_visible"
                        ? `${frenoClockMs} ms`
                        : frenoStage === "running_hidden"
                          ? "OCULTO"
                          : frenoStage === "timeout"
                            ? "Tiempo agotado"
                            : `${frenoClockMs} ms`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onPointerDown={(event) => {
                  if (event.button !== 0) {
                    return;
                  }
                  handlePlayerAction();
                }}
                disabled={
                  frenoStage === "prep" ||
                  frenoStage === "done" ||
                  frenoStage === "timeout"
                }
                className={`w-full cursor-pointer select-none rounded-2xl border px-6 py-7 text-center transition focus:outline-none ${
                  frenoStage === "running_hidden"
                    ? "border-accent bg-accent-soft text-fg"
                    : frenoStage === "done"
                      ? "cursor-default border-live/60 bg-live/15 text-fg"
                      : frenoStage === "prep"
                        ? "cursor-wait border-line bg-surface-2 text-muted"
                        : "border-line bg-surface-2 text-fg hover:border-accent"
                }`}
              >
                {frenoStage === "prep" && (
                  <span className="block text-base font-bold">
                    Preparate que arranca el cronómetro...
                  </span>
                )}
                {frenoStage === "running_visible" && (
                  <span className="block text-base font-bold">
                    Memorizá el ritmo, ¡en 1 segundo se tapa el reloj!
                  </span>
                )}
                {frenoStage === "running_hidden" && (
                  <span className="block text-lg font-extrabold uppercase tracking-wide">
                    ¡A ojo! Tocá o apretá Espacio en {activeRound.targetMs} ms
                  </span>
                )}
                {frenoStage === "timeout" && (
                  <span className="block text-base font-bold text-muted">
                    Pasó demasiado tiempo sin frenar.
                  </span>
                )}
                {frenoStage === "done" && (
                  <span className="block font-mono text-lg font-bold tabular-nums">
                    Diferencia: ±
                    {Math.abs(frenoClockMs - activeRound.targetMs)} ms —
                    esperando al resto...
                  </span>
                )}
              </button>
            </div>
          )}
        </section>

        {/* Sidebar de jugadores en sala */}
        <aside className="rounded-2xl border border-line bg-surface p-5 shadow-glow sm:p-6">
          <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-fg">
              En esta sala ({players.length})
            </h2>
            {isMultiplayer && !activeRound && (
              <span className="font-mono text-[11px] tabular-nums text-muted">
                {readyCount}/{players.length} listos
              </span>
            )}
          </div>

          {players.length === 0 ? (
            <p className="mt-4 text-xs text-muted">
              Cargando jugadores conectados...
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {players.map((player) => {
                const isSelf = presenceKey === player.presenceKey;
                const liveResult = activeRound
                  ? roundResults.find(
                      (result) => result.presenceKey === player.presenceKey
                    )
                  : null;

                return (
                  <li
                    key={player.presenceKey}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-fg">
                        {player.isGuest
                          ? player.displayName
                          : `@${player.displayName}`}
                        {isSelf && (
                          <span className="ml-1.5 font-mono text-[11px] text-muted">
                            (vos)
                          </span>
                        )}
                      </p>
                    </div>

                    {activeRound ? (
                      liveResult ? (
                        <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-live">
                          {liveResult.status === "false_start"
                            ? "Falso"
                            : liveResult.status === "timeout"
                              ? "DNF"
                              : `${liveResult.scoreMs ?? 0} ms`}
                        </span>
                      ) : (
                        <span className="shrink-0 font-mono text-[11px] text-muted">
                          Jugando...
                        </span>
                      )
                    ) : (
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          player.ready
                            ? "bg-live/15 text-live"
                            : "bg-surface text-muted"
                        }`}
                      >
                        {player.ready ? "Listo" : "Esperando"}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {activeRound && roundResults.length > 0 && (
            <p className="mt-4 text-xs text-muted">
              Cada jugador mide el tiempo en su propio dispositivo y comparte la
              marca con la sala.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
