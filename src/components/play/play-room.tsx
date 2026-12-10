"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { recordMinigameScore } from "@/actions/minigame";
import { createClient } from "@/lib/supabase/client";
import type {
  MinigameKind,
  PersonalBest24h,
  RoomGameMode,
} from "@/types/minigame";

interface PlayRoomProps {
  initialRoomCode: string;
  currentUser: {
    id: string;
    username: string;
    avatarUrl: string | null;
  } | null;
  initialPersonalBest24h: PersonalBest24h;
}

type RoundPhase = "LOBBY" | "PLAYING" | "CLOSING" | "RESULTS";
type ConnectionState = "connecting" | "connected" | "reconnecting" | "error";

type RoomModePayload = {
  mode: RoomGameMode;
  updatedBy: string;
};

type PresenceMeta = {
  presenceKey: string;
  displayName: string;
  isGuest: boolean;
  ready: boolean;
};

type RoomPlayer = PresenceMeta;

type PitWheel = "DI" | "DD" | "TI" | "TD";

type RoundStartPayload = {
  roundId: string;
  game: MinigameKind;
  lightsDelayMs: number;
  targetMs: number;
  wheelSequence: PitWheel[];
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

type RoomSyncRequestPayload = {
  requestedBy: string;
};

type RoomSyncStatePayload = {
  targetKey: string;
  mode: RoomGameMode;
  phase: RoundPhase;
  activeRound: RoundStartPayload | null;
  results: RoundResultPayload[];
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

type PitStage = "prep" | "running" | "done" | "timeout";

type SoloBestComparison =
  | { kind: "first"; previousBestMs: null }
  | { kind: "improved"; previousBestMs: number }
  | { kind: "matched"; previousBestMs: number }
  | { kind: "behind"; previousBestMs: number };

type RoundSummary = {
  roundId: string;
  game: MinigameKind;
  targetMs: number;
  results: RoundResultPayload[];
  winnerKeys: string[];
  bestValidScore: number | null;
  marginVsSecondMs: number | null;
  secondPlaceLabel: string | null;
  participantsCount: number;
  isMultiplayerRound: boolean;
  playedWithOthers: boolean;
  didLocalWin: boolean;
  localStatus: RoundResultStatus | null;
  localScoreMs: number | null;
  localRawElapsedMs: number | null;
  soloBestComparison: SoloBestComparison | null;
};

type SaveStatus =
  | { state: "idle" }
  | { state: "saving" }
  | { state: "saved"; game: MinigameKind; wonRound: boolean; scoreMs: number }
  | { state: "skipped"; message: string }
  | { state: "error"; message: string };

type SupabaseClientInstance = ReturnType<typeof createClient>;
type RealtimeChannelInstance = ReturnType<SupabaseClientInstance["channel"]>;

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
const FRENO_GRACE_AFTER_TARGET_MS = 6500;
const FRENO_BRAKE_LINE_PCT = 85;
const FRENO_BLIND_START_PCT = 50;

const PIT_PREP_MS = 1500;
const PIT_PENALTY_MS = 500;
const PIT_MAX_WAIT_MS = 30000;
const PIT_WHEELS: readonly PitWheel[] = ["DI", "DD", "TI", "TD"];

const PIT_WHEEL_META: Record<
  PitWheel,
  { name: string; key: string; position: string; keyCode: string }
> = {
  DI: {
    name: "Delantera izquierda",
    key: "Q",
    keyCode: "KeyQ",
    position: "left-0 top-[6%]",
  },
  DD: {
    name: "Delantera derecha",
    key: "E",
    keyCode: "KeyE",
    position: "right-0 top-[6%]",
  },
  TI: {
    name: "Trasera izquierda",
    key: "A",
    keyCode: "KeyA",
    position: "left-0 bottom-[6%]",
  },
  TD: {
    name: "Trasera derecha",
    key: "D",
    keyCode: "KeyD",
    position: "right-0 bottom-[6%]",
  },
};

const MULTIPLAYER_FIRST_VALID_CLOSE_MS = 5000;
const CLOSING_PHASE_DURATION_MS = 700;
const RECONNECT_BACKOFF_MS = [1000, 2000, 4000, 8000, 10000] as const;

const GAME_BAR_INFO: Record<
  MinigameKind,
  { title: string; helpLine: string }
> = {
  SEMAFORO: {
    title: "Largada de Semáforo",
    helpLine: "Esperá que se apaguen las 5 luces.",
  },
  FRENO: {
    title: "Clavá el Freno",
    helpLine:
      "Calculá el envión en la zona ciega y frená justo sobre la línea roja.",
  },
  PIT_STOP: {
    title: "Pit Stop Express",
    helpLine: "Tocá la rueda iluminada. Cada error suma 0.50 s.",
  },
};

const ROOM_MODE_OPTIONS: ReadonlyArray<{
  mode: RoomGameMode;
  label: string;
}> = [
  { mode: "SEMAFORO", label: "Largada de Semáforo" },
  { mode: "FRENO", label: "Clavá el Freno" },
  { mode: "PIT_STOP", label: "Pit Stop Express" },
  { mode: "ALEATORIO", label: "Mezclado" },
];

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

function isPitWheel(value: unknown): value is PitWheel {
  return value === "DI" || value === "DD" || value === "TI" || value === "TD";
}

function isPitSequence(value: unknown): value is PitWheel[] {
  if (!Array.isArray(value) || value.length !== PIT_WHEELS.length) {
    return false;
  }
  const seen = new Set<string>();
  for (const item of value) {
    if (!isPitWheel(item) || seen.has(item)) {
      return false;
    }
    seen.add(item);
  }
  return true;
}

function shuffleWheels(): PitWheel[] {
  const list: PitWheel[] = [...PIT_WHEELS];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const current = list[i];
    const other = list[j];
    if (current === undefined || other === undefined) {
      continue;
    }
    list[i] = other;
    list[j] = current;
  }
  return list;
}

function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(3)}s`;
}

function formatScore(game: MinigameKind, ms: number): string {
  if (game === "PIT_STOP") {
    return formatSeconds(ms);
  }
  if (game === "FRENO") {
    return `±${ms} ms`;
  }
  return `${ms} ms`;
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

function preventSpaceOnButton(event: React.KeyboardEvent<HTMLButtonElement>) {
  if (event.code === "Space" || event.key === " ") {
    event.preventDefault();
  }
}

function isValidScoreForGame(game: MinigameKind, scoreMs: number): boolean {
  if (!Number.isInteger(scoreMs)) {
    return false;
  }
  if (game === "SEMAFORO") {
    return scoreMs >= 50 && scoreMs <= 10000;
  }
  if (game === "PIT_STOP") {
    return scoreMs >= 400 && scoreMs <= 60000;
  }
  return scoreMs >= 0 && scoreMs <= 10000;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isMinigameKind(value: unknown): value is MinigameKind {
  return value === "SEMAFORO" || value === "FRENO" || value === "PIT_STOP";
}

function isRoomGameMode(value: unknown): value is RoomGameMode {
  return (
    value === "SEMAFORO" ||
    value === "FRENO" ||
    value === "PIT_STOP" ||
    value === "ALEATORIO"
  );
}

function isRoundPhase(value: unknown): value is RoundPhase {
  return (
    value === "LOBBY" ||
    value === "PLAYING" ||
    value === "CLOSING" ||
    value === "RESULTS"
  );
}

function isRoomModePayload(value: unknown): value is RoomModePayload {
  if (!isRecord(value)) {
    return false;
  }
  return isRoomGameMode(value.mode) && typeof value.updatedBy === "string";
}

function resolveGameFromMode(mode: RoomGameMode): MinigameKind {
  if (mode === "SEMAFORO") {
    return "SEMAFORO";
  }
  if (mode === "FRENO") {
    return "FRENO";
  }
  if (mode === "PIT_STOP") {
    return "PIT_STOP";
  }
  const games: MinigameKind[] = ["SEMAFORO", "FRENO", "PIT_STOP"];
  const index = Math.floor(Math.random() * games.length);
  return games[index] ?? "SEMAFORO";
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
    isPitSequence(value.wheelSequence) &&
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

function isRoomSyncRequestPayload(
  value: unknown,
): value is RoomSyncRequestPayload {
  if (!isRecord(value)) {
    return false;
  }
  return typeof value.requestedBy === "string";
}

function isRoomSyncStatePayload(value: unknown): value is RoomSyncStatePayload {
  if (!isRecord(value)) {
    return false;
  }
  const validRound =
    value.activeRound === null || isRoundStartPayload(value.activeRound);
  return (
    typeof value.targetKey === "string" &&
    isRoomGameMode(value.mode) &&
    isRoundPhase(value.phase) &&
    validRound &&
    Array.isArray(value.results) &&
    value.results.every(isRoundResultPayload)
  );
}

function parsePresencePlayers(
  state: Record<string, PresenceMeta[]>,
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
    a.presenceKey < b.presenceKey ? -1 : a.presenceKey > b.presenceKey ? 1 : 0,
  );
}

function createRoundId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `r-${Date.now()}-${generateRoomCode(6)}`;
}

function formatPlayerLabel(player: {
  displayName: string;
  isGuest: boolean;
}): string {
  return player.isGuest ? player.displayName : `@${player.displayName}`;
}

function computeFrenoPositionPct(elapsedMs: number, targetMs: number): number {
  if (targetMs <= 0) {
    return 0;
  }
  const pct = (elapsedMs / targetMs) * FRENO_BRAKE_LINE_PCT;
  return Math.min(100, Math.max(0, pct));
}

function formatFrenoFeedback(signedDiffMs: number): {
  text: string;
  tone: "live" | "accent" | "danger";
} {
  const absMs = Math.abs(signedDiffMs);
  if (absMs <= 10) {
    return {
      text: `¡Clavado! (±${absMs} ms)`,
      tone: "live",
    };
  }
  if (signedDiffMs < 0) {
    return {
      text: `Te quedaste corto (-${absMs} ms)`,
      tone: "accent",
    };
  }
  return {
    text: `Te pasaste (+${absMs} ms)`,
    tone: "danger",
  };
}

function FrenoTrack({
  stage,
  progressPct,
  signedDiffMs,
}: {
  stage: FrenoStage;
  progressPct: number;
  signedDiffMs: number | null;
}) {
  const clampedPct = Math.min(100, Math.max(0, progressPct));
  const showMarker =
    stage === "prep" || stage === "running_visible" || stage === "done";
  const isDone = stage === "done";
  const isNailed =
    isDone && signedDiffMs !== null && Math.abs(signedDiffMs) <= 10;

  const spanLeftPct = Math.min(clampedPct, FRENO_BRAKE_LINE_PCT);
  const spanWidthPct = Math.abs(clampedPct - FRENO_BRAKE_LINE_PCT);

  return (
    <div className="min-w-0 space-y-2">
      <div className="relative h-5 text-[10px] font-mono font-bold tracking-wider">
        <span className="absolute left-0 bottom-0 text-muted">LARGADA</span>
        <span
          className="absolute bottom-0 -translate-x-1/2 whitespace-nowrap text-danger"
          style={{ left: `${FRENO_BRAKE_LINE_PCT}%` }}
        >
          FRENADO
        </span>
      </div>

      <div className="relative h-14 w-full overflow-hidden rounded-lg border border-line bg-bg sm:h-16">
        {/* Tramo visible 0% a 50% */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-0 bg-surface/60"
          style={{ width: `${FRENO_BLIND_START_PCT}%` }}
        />

        {/* Zona ciega 50% a 100% */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 right-0 flex items-center justify-center border-l border-dashed border-line bg-surface-2/70"
          style={{ left: `${FRENO_BLIND_START_PCT}%` }}
        >
          {stage !== "done" && (
            <span className="pr-8 font-mono text-[10px] uppercase tracking-widest text-muted/80">
              Zona ciega
            </span>
          )}
        </div>

        {/* Rango de desvío al frenar */}
        {isDone && spanWidthPct > 0.25 && (
          <div
            aria-hidden="true"
            className={`absolute inset-y-0 ${
              isNailed ? "bg-live/25" : "bg-accent/25"
            }`}
            style={{
              left: `${spanLeftPct}%`,
              width: `${spanWidthPct}%`,
            }}
          />
        )}

        {/* Línea roja de FRENADO al 85% */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-danger shadow-[0_0_12px_var(--danger)]"
          style={{ left: `${FRENO_BRAKE_LINE_PCT}%` }}
        />

        {/* Marcador móvil (oculto en zona ciega, revelado al frenar) */}
        {showMarker && (
          <div
            aria-hidden="true"
            className="absolute inset-y-1.5 -translate-x-1/2"
            style={{ left: `${clampedPct}%` }}
          >
            <div
              className={`flex h-full w-3 flex-col items-center justify-center rounded-sm shadow-sm ${
                isDone
                  ? isNailed
                    ? "bg-live"
                    : "bg-accent"
                  : "bg-fg"
              }`}
            >
              <span className="h-3 w-0.5 rounded-full bg-on-accent/80" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function PitStopCar({
  sequence,
  index,
  enabled,
  onTap,
}: {
  sequence: PitWheel[];
  index: number;
  enabled: boolean;
  onTap: (wheel: PitWheel) => void;
}) {
  const currentWheel = enabled ? (sequence[index] ?? null) : null;
  const doneWheels = new Set<PitWheel>(sequence.slice(0, index));

  return (
    <div className="relative mx-auto h-[300px] w-full max-w-[340px] touch-manipulation select-none sm:h-[340px]">
      <svg
        viewBox="0 0 120 240"
        aria-hidden="true"
        focusable="false"
        className="absolute inset-y-0 left-1/2 h-full w-auto -translate-x-1/2"
      >
        <rect
          x="22"
          y="8"
          width="76"
          height="8"
          rx="2"
          className="fill-surface-2 stroke-line"
        />
        <rect
          x="24"
          y="216"
          width="72"
          height="10"
          rx="2"
          className="fill-surface-2 stroke-line"
        />
        <path
          d="M44 20 Q60 8 76 20 L82 74 L94 84 L94 164 L86 204 Q60 230 34 204 L26 164 L26 84 L38 74 Z"
          className="fill-surface stroke-line"
          strokeWidth="1.5"
        />
        <ellipse
          cx="60"
          cy="122"
          rx="14"
          ry="24"
          className="fill-bg stroke-line"
        />
        <path
          d="M60 28 L60 70"
          className="stroke-accent"
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.6"
        />
      </svg>

      {PIT_WHEELS.map((wheel) => {
        const meta = PIT_WHEEL_META[wheel];
        const isCurrent = currentWheel === wheel;
        const isDone = doneWheels.has(wheel);

        return (
          <button
            key={wheel}
            type="button"
            aria-label={`Rueda ${meta.name}`}
            disabled={!enabled}
            onKeyDown={preventSpaceOnButton}
            onPointerDown={(event) => {
              if (event.button !== 0) {
                return;
              }
              onTap(wheel);
            }}
            className={`absolute ${meta.position} flex h-[72px] min-h-[52px] w-[30%] touch-manipulation select-none flex-col items-center justify-center rounded-lg border-2 transition-[transform,border-color,background-color,color] duration-150 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              isCurrent
                ? "animate-light-ignite border-accent bg-accent text-on-accent"
                : isDone
                  ? "border-live/60 bg-live/10 text-live"
                  : "border-line bg-surface-2 text-muted"
            }`}
          >
            <span className="font-mono text-base font-extrabold">
              {isDone ? "✓" : wheel}
            </span>
            <span className="hidden font-mono text-[10px] opacity-70 md:block">
              {meta.key}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function PitBreakdown({
  baseMs,
  finalMs,
}: {
  baseMs: number;
  finalMs: number;
}) {
  const penaltyMs = Math.max(0, finalMs - baseMs);

  return (
    <dl className="grid grid-cols-3 gap-2 border-t border-line pt-3 font-mono text-xs tabular-nums">
      <div>
        <dt className="text-muted">Base</dt>
        <dd className="text-fg">{formatSeconds(baseMs)}</dd>
      </div>
      <div>
        <dt className="text-muted">Penalidades</dt>
        <dd className={penaltyMs > 0 ? "text-danger" : "text-fg"}>
          {penaltyMs > 0 ? `+${formatSeconds(penaltyMs)}` : "—"}
        </dd>
      </div>
      <div>
        <dt className="text-muted">Final</dt>
        <dd className="text-sm font-bold text-accent">
          {formatSeconds(finalMs)}
        </dd>
      </div>
    </dl>
  );
}

function RoomModeSelector({
  roomMode,
  compact = false,
  ariaLabel,
  onSelect,
}: {
  roomMode: RoomGameMode;
  compact?: boolean;
  ariaLabel: string;
  onSelect: (
    event: React.MouseEvent<HTMLButtonElement>,
    mode: RoomGameMode,
  ) => void;
}) {
  return (
    <div
      className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:gap-2"
      role="group"
      aria-label={ariaLabel}
    >
      {ROOM_MODE_OPTIONS.map((option) => {
        const selected = roomMode === option.mode;
        return (
          <button
            key={option.mode}
            type="button"
            aria-pressed={selected}
            onKeyDown={preventSpaceOnButton}
            onClick={(event) => onSelect(event, option.mode)}
            className={`inline-flex min-h-[40px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full text-xs font-semibold transition-[transform,opacity,color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 ${
              compact ? "px-3 py-1.5" : "px-3.5 py-1.5"
            } ${
              selected
                ? "bg-accent text-on-accent"
                : "bg-surface-2 text-muted hover:text-fg"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function compareRoundResultsForTable(
  a: RoundResultPayload,
  b: RoundResultPayload,
): number {
  const rankOf = (entry: RoundResultPayload): number => {
    if (entry.status === "finished" && entry.scoreMs !== null) {
      return 0;
    }
    if (entry.status === "timeout") {
      return 1;
    }
    return 2;
  };

  const rankDiff = rankOf(a) - rankOf(b);
  if (rankDiff !== 0) {
    return rankDiff;
  }

  if (rankOf(a) === 0 && a.scoreMs !== null && b.scoreMs !== null) {
    return a.scoreMs - b.scoreMs;
  }

  return a.displayName.localeCompare(b.displayName);
}

export function PlayRoom({
  initialRoomCode,
  currentUser,
  initialPersonalBest24h,
}: PlayRoomProps) {
  const router = useRouter();
  const roomCode = initialRoomCode;
  const isAuthenticated = currentUser !== null;

  const clientGuestAlias = useSyncExternalStore(
    subscribeNoop,
    getOrCreateGuestKey,
    () => null,
  );

  const playerId = currentUser?.id ?? clientGuestAlias ?? null;
  const displayName = currentUser?.username ?? clientGuestAlias ?? null;
  const isGuest = !currentUser;

  const [joinInput, setJoinInput] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const [connectionState, setConnectionState] =
    useState<ConnectionState>("connecting");
  const [reconnectEpoch, setReconnectEpoch] = useState(0);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [roomMode, setRoomMode] = useState<RoomGameMode>("SEMAFORO");

  const [roundPhase, setRoundPhase] = useState<RoundPhase>("LOBBY");
  const [activeRound, setActiveRound] = useState<ActiveRound | null>(null);
  const [semaforoLightsLit, setSemaforoLightsLit] = useState(0);
  const [semaforoStage, setSemaforoStage] =
    useState<SemaforoStage>("sequence");
  const [frenoStage, setFrenoStage] = useState<FrenoStage>("prep");
  const [frenoClockMs, setFrenoClockMs] = useState(0);
  const [frenoProgressPct, setFrenoProgressPct] = useState(0);
  const [frenoSignedDiffMs, setFrenoSignedDiffMs] = useState<number | null>(
    null,
  );
  const [pitStage, setPitStage] = useState<PitStage>("prep");
  const [pitIndex, setPitIndex] = useState(0);
  const [pitClockMs, setPitClockMs] = useState(0);
  const [pitPenaltyMs, setPitPenaltyMs] = useState(0);
  const [pitNotice, setPitNotice] = useState(false);

  const [roundResults, setRoundResults] = useState<RoundResultPayload[]>([]);
  const [roundSummary, setRoundSummary] = useState<RoundSummary | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ state: "idle" });

  const supabaseRef = useRef<SupabaseClientInstance | null>(null);
  const channelRef = useRef<RealtimeChannelInstance | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef(0);

  const roundTimeoutsRef = useRef<Set<number>>(new Set());
  const closingTimeoutRef = useRef<number | null>(null);
  const copyTimeoutRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const displayNameRef = useRef<string | null>(displayName);
  const isGuestRef = useRef<boolean>(isGuest);
  const localReadyRef = useRef(false);
  const connectionStateRef = useRef<ConnectionState>("connecting");
  const roundPhaseRef = useRef<RoundPhase>("LOBBY");
  const roomModeRef = useRef<RoomGameMode>("SEMAFORO");
  const activeRoundRef = useRef<ActiveRound | null>(null);
  const playersRef = useRef<RoomPlayer[]>([]);
  const knownPeerKeysRef = useRef<Set<string>>(new Set());
  const resultsByKeyRef = useRef<Map<string, RoundResultPayload>>(new Map());

  const startedRoundIdsRef = useRef<Set<string>>(new Set());
  const closingRoundIdsRef = useRef<Set<string>>(new Set());
  const savedRoundIdRef = useRef<string | null>(null);
  const savedRoundIdsRef = useRef<Set<string>>(new Set());
  const firstValidTimerScheduledRef = useRef(false);
  const modeChangedInResultsRef = useRef(false);
  const pinnedReplayGameRef = useRef<MinigameKind | null>(null);

  const localAttemptDoneRef = useRef(false);
  const lightsOutPerfRef = useRef<number | null>(null);
  const frenoStartPerfRef = useRef<number | null>(null);
  const autoStartLockedRef = useRef(false);
  const semaforoStageRef = useRef<SemaforoStage>("sequence");
  const frenoStageRef = useRef<FrenoStage>("prep");
  const pitStageRef = useRef<PitStage>("prep");
  const pitStartPerfRef = useRef<number | null>(null);
  const pitIndexRef = useRef(0);
  const pitPenaltyRef = useRef(0);
  const pitNoticeTimeoutRef = useRef<number | null>(null);

  const localBest24hRef = useRef<PersonalBest24h>({
    SEMAFORO: initialPersonalBest24h.SEMAFORO,
    FRENO: initialPersonalBest24h.FRENO,
    PIT_STOP: initialPersonalBest24h.PIT_STOP,
  });
  const roundBaselineBest24hRef = useRef<number | null>(null);

  useEffect(() => {
    displayNameRef.current = displayName;
    isGuestRef.current = isGuest;
  }, [displayName, isGuest]);

  useEffect(() => {
    const next = initialPersonalBest24h;
    const prevSemaforo = localBest24hRef.current.SEMAFORO;
    if (
      next.SEMAFORO !== null &&
      (prevSemaforo === null || next.SEMAFORO < prevSemaforo)
    ) {
      localBest24hRef.current.SEMAFORO = next.SEMAFORO;
    }
    const prevFreno = localBest24hRef.current.FRENO;
    if (next.FRENO !== null && (prevFreno === null || next.FRENO < prevFreno)) {
      localBest24hRef.current.FRENO = next.FRENO;
    }
    const prevPit = localBest24hRef.current.PIT_STOP;
    if (next.PIT_STOP !== null && (prevPit === null || next.PIT_STOP < prevPit)) {
      localBest24hRef.current.PIT_STOP = next.PIT_STOP;
    }
  }, [initialPersonalBest24h]);

  const setConnectionStateSync = useCallback((next: ConnectionState) => {
    connectionStateRef.current = next;
    setConnectionState(next);
  }, []);

  const setPhaseSync = useCallback((nextPhase: RoundPhase) => {
    roundPhaseRef.current = nextPhase;
    setRoundPhase(nextPhase);
  }, []);

  const setRoomModeSync = useCallback((nextMode: RoomGameMode) => {
    roomModeRef.current = nextMode;
    setRoomMode(nextMode);
  }, []);

  const clearRoundTimers = useCallback(() => {
    for (const timeoutId of roundTimeoutsRef.current) {
      window.clearTimeout(timeoutId);
    }
    roundTimeoutsRef.current.clear();

    if (pitNoticeTimeoutRef.current !== null) {
      window.clearTimeout(pitNoticeTimeoutRef.current);
      pitNoticeTimeoutRef.current = null;
    }
    setPitNotice(false);

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const clearAllTimers = useCallback(() => {
    clearRoundTimers();
    if (closingTimeoutRef.current !== null) {
      window.clearTimeout(closingTimeoutRef.current);
      closingTimeoutRef.current = null;
    }
  }, [clearRoundTimers]);

  const scheduleRoundTimeout = useCallback(
    (callback: () => void, delayMs: number) => {
      const id = window.setTimeout(() => {
        roundTimeoutsRef.current.delete(id);
        callback();
      }, delayMs);
      roundTimeoutsRef.current.add(id);
      return id;
    },
    [],
  );

  const trackReadyState = useCallback(
    async (ready: boolean) => {
      localReadyRef.current = ready;
      const channel = channelRef.current;
      const currentName = displayNameRef.current;
      if (!channel || !playerId || !currentName) {
        return;
      }
      try {
        await channel.track({
          presenceKey: playerId,
          displayName: currentName,
          isGuest: isGuestRef.current,
          ready,
        });
      } catch (error) {
        console.error("[play] presence.track failed:", error);
      }
    },
    [playerId],
  );

  const persistScore = useCallback(
    async (
      roundId: string,
      game: MinigameKind,
      scoreMs: number,
      wonRound: boolean,
    ) => {
      if (!isAuthenticated) {
        setSaveStatus({
          state: "skipped",
          message:
            "Jugando como invitado. Iniciá sesión para guardar marcas en el ranking.",
        });
        return;
      }

      if (
        savedRoundIdRef.current === roundId ||
        savedRoundIdsRef.current.has(roundId)
      ) {
        return;
      }

      savedRoundIdRef.current = roundId;
      savedRoundIdsRef.current.add(roundId);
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
        game,
        wonRound,
        scoreMs,
      });
      router.refresh();
    },
    [isAuthenticated, router],
  );

  const finishClosingToResults = useCallback(
    (roundId: string) => {
      const currentRound = activeRoundRef.current;
      if (!currentRound || currentRound.roundId !== roundId) {
        return;
      }
      if (roundPhaseRef.current !== "CLOSING") {
        return;
      }

      closingTimeoutRef.current = null;

      const sortedResults = Array.from(resultsByKeyRef.current.values()).sort(
        compareRoundResultsForTable,
      );

      const activeParticipants = sortedResults.filter(
        (entry) =>
          entry.status === "finished" || entry.status === "false_start",
      );

      const validEntries = sortedResults.filter(
        (entry): entry is RoundResultPayload & { scoreMs: number } =>
          entry.status === "finished" &&
          entry.scoreMs !== null &&
          isValidScoreForGame(currentRound.game, entry.scoreMs),
      );

      const bestValidScore = validEntries[0]?.scoreMs ?? null;
      const winnerKeys =
        bestValidScore !== null
          ? validEntries
              .filter((entry) => entry.scoreMs === bestValidScore)
              .map((entry) => entry.presenceKey)
          : [];

      let marginVsSecondMs: number | null = null;
      let secondPlaceLabel: string | null = null;

      if (bestValidScore !== null) {
        if (winnerKeys.length >= 2) {
          const nextDistinct = validEntries.find(
            (entry) => entry.scoreMs > bestValidScore,
          );
          if (nextDistinct) {
            marginVsSecondMs = nextDistinct.scoreMs - bestValidScore;
            secondPlaceLabel = formatPlayerLabel(nextDistinct);
          } else {
            marginVsSecondMs = 0;
          }
        } else if (validEntries.length >= 2) {
          const second = validEntries[1];
          if (second) {
            marginVsSecondMs = second.scoreMs - bestValidScore;
            secondPlaceLabel = formatPlayerLabel(second);
          }
        }
      }

      const localResult = playerId
        ? (resultsByKeyRef.current.get(playerId) ?? null)
        : null;

      const isMultiplayerRound =
        currentRound.participantKeys.length >= 2 || sortedResults.length >= 2;
      const playedWithOthers = activeParticipants.length >= 2;
      const didLocalWin =
        playedWithOthers &&
        playerId !== null &&
        winnerKeys.includes(playerId);

      const localScoreMs = localResult?.scoreMs ?? null;
      const localScoreIsValid =
        localResult?.status === "finished" &&
        localScoreMs !== null &&
        isValidScoreForGame(currentRound.game, localScoreMs);

      let soloBestComparison: SoloBestComparison | null = null;
      if (isAuthenticated && localScoreIsValid && localScoreMs !== null) {
        const baselineBest = roundBaselineBest24hRef.current;

        if (!isMultiplayerRound) {
          if (baselineBest === null) {
            soloBestComparison = { kind: "first", previousBestMs: null };
          } else if (localScoreMs < baselineBest) {
            soloBestComparison = {
              kind: "improved",
              previousBestMs: baselineBest,
            };
          } else if (localScoreMs === baselineBest) {
            soloBestComparison = {
              kind: "matched",
              previousBestMs: baselineBest,
            };
          } else {
            soloBestComparison = {
              kind: "behind",
              previousBestMs: baselineBest,
            };
          }
        }

        const currentTrackedBest = localBest24hRef.current[currentRound.game];
        if (currentTrackedBest === null || localScoreMs < currentTrackedBest) {
          localBest24hRef.current[currentRound.game] = localScoreMs;
        }
      }

      setActiveRound(null);
      activeRoundRef.current = null;
      lightsOutPerfRef.current = null;
      frenoStartPerfRef.current = null;
      pitStartPerfRef.current = null;
      localAttemptDoneRef.current = true;

      setRoundSummary({
        roundId,
        game: currentRound.game,
        targetMs: currentRound.targetMs,
        results: sortedResults,
        winnerKeys,
        bestValidScore,
        marginVsSecondMs,
        secondPlaceLabel,
        participantsCount: activeParticipants.length,
        isMultiplayerRound,
        playedWithOthers,
        didLocalWin,
        localStatus: localResult?.status ?? null,
        localScoreMs,
        localRawElapsedMs: localResult?.rawElapsedMs ?? null,
        soloBestComparison,
      });

      modeChangedInResultsRef.current = false;
      setPhaseSync("RESULTS");
      void trackReadyState(false);

      if (currentRound.joinedMidRound) {
        setSaveStatus({
          state: "skipped",
          message: "Te sumaste con la ronda empezada. Esperá la siguiente.",
        });
        return;
      }

      if (!localResult || localResult.status === "false_start") {
        setSaveStatus({
          state: "skipped",
          message: "Salida en falso — esta marca no suma al ranking.",
        });
        return;
      }

      if (localResult.status === "timeout" || localResult.scoreMs === null) {
        setSaveStatus({
          state: "skipped",
          message: "Se terminó el tiempo sin marca registrada.",
        });
        return;
      }

      if (!isValidScoreForGame(currentRound.game, localResult.scoreMs)) {
        setSaveStatus({
          state: "skipped",
          message:
            currentRound.game === "SEMAFORO"
              ? "Marca fuera de rango (50 a 10000 ms); no se guarda."
              : currentRound.game === "PIT_STOP"
                ? "Tiempo fuera de rango (0.4 a 60 s); no se guarda."
                : "Diferencia fuera de rango (0 a 10000 ms); no se guarda.",
        });
        return;
      }

      void persistScore(
        roundId,
        currentRound.game,
        localResult.scoreMs,
        didLocalWin,
      );
    },
    [isAuthenticated, persistScore, playerId, setPhaseSync, trackReadyState],
  );

  const beginClosingRound = useCallback(
    (roundId: string) => {
      const currentRound = activeRoundRef.current;
      if (!currentRound || currentRound.roundId !== roundId) {
        return;
      }
      if (
        roundPhaseRef.current !== "PLAYING" ||
        closingRoundIdsRef.current.has(roundId)
      ) {
        return;
      }

      closingRoundIdsRef.current.add(roundId);
      clearRoundTimers();
      setPhaseSync("CLOSING");

      closingTimeoutRef.current = window.setTimeout(() => {
        finishClosingToResults(roundId);
      }, CLOSING_PHASE_DURATION_MS);
    },
    [clearRoundTimers, finishClosingToResults, setPhaseSync],
  );

  const evaluateRoundCloseTriggers = useCallback(
    (roundId: string) => {
      const currentRound = activeRoundRef.current;
      if (!currentRound || currentRound.roundId !== roundId) {
        return;
      }
      if (roundPhaseRef.current !== "PLAYING") {
        return;
      }

      const isSoloRound =
        currentRound.participantKeys.length <= 1 &&
        resultsByKeyRef.current.size <= 1;

      if (isSoloRound) {
        if (playerId && resultsByKeyRef.current.has(playerId)) {
          beginClosingRound(roundId);
        }
        return;
      }

      const connectedKeys = new Set(
        playersRef.current.map((player) => player.presenceKey),
      );
      const pendingPlayerExists = currentRound.participantKeys.some(
        (key) => !resultsByKeyRef.current.has(key) && connectedKeys.has(key),
      );

      if (!pendingPlayerExists) {
        beginClosingRound(roundId);
        return;
      }

      if (!firstValidTimerScheduledRef.current) {
        const hasAnyValidResult = Array.from(
          resultsByKeyRef.current.values(),
        ).some(
          (entry) =>
            entry.status === "finished" &&
            entry.scoreMs !== null &&
            isValidScoreForGame(currentRound.game, entry.scoreMs),
        );

        if (hasAnyValidResult) {
          firstValidTimerScheduledRef.current = true;
          scheduleRoundTimeout(() => {
            beginClosingRound(roundId);
          }, MULTIPLAYER_FIRST_VALID_CLOSE_MS);
        }
      }
    },
    [beginClosingRound, playerId, scheduleRoundTimeout],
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

      evaluateRoundCloseTriggers(payload.roundId);
    },
    [evaluateRoundCloseTriggers],
  );

  const startLocalRound = useCallback(
    (payload: RoundStartPayload, forceSpectator = false) => {
      const currentName = displayNameRef.current;
      if (!playerId || !currentName) {
        return;
      }
      if (startedRoundIdsRef.current.has(payload.roundId)) {
        return;
      }
      if (roundPhaseRef.current === "CLOSING") {
        return;
      }

      startedRoundIdsRef.current.add(payload.roundId);
      clearAllTimers();

      if (!forceSpectator) {
        resultsByKeyRef.current = new Map();
        setRoundResults([]);
      }
      firstValidTimerScheduledRef.current = false;
      setRoundSummary(null);
      setSaveStatus({ state: "idle" });
      lightsOutPerfRef.current = null;
      frenoStartPerfRef.current = null;
      autoStartLockedRef.current = false;
      modeChangedInResultsRef.current = false;
      pinnedReplayGameRef.current = null;

      roundBaselineBest24hRef.current = localBest24hRef.current[payload.game];

      const joinedMidRound =
        forceSpectator || !payload.participantKeys.includes(playerId);
      localAttemptDoneRef.current = joinedMidRound;

      const nextRound: ActiveRound = {
        ...payload,
        joinedMidRound,
      };
      activeRoundRef.current = nextRound;
      setActiveRound(nextRound);
      setPhaseSync("PLAYING");
      void trackReadyState(false);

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
            if (
              activeRoundRef.current?.roundId !== payload.roundId ||
              roundPhaseRef.current !== "PLAYING"
            ) {
              return;
            }
            setSemaforoLightsLit(light);
          }, (light - 1) * SEMAFORO_STEP_MS);
        }

        const totalBuildMs =
          (SEMAFORO_LIGHTS_COUNT - 1) * SEMAFORO_STEP_MS +
          payload.lightsDelayMs;

        scheduleRoundTimeout(() => {
          if (
            activeRoundRef.current?.roundId !== payload.roundId ||
            roundPhaseRef.current !== "PLAYING"
          ) {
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
          if (
            activeRoundRef.current?.roundId !== payload.roundId ||
            roundPhaseRef.current !== "PLAYING"
          ) {
            return;
          }
          const latestName = displayNameRef.current;
          if (!localAttemptDoneRef.current && latestName) {
            localAttemptDoneRef.current = true;
            setSemaforoStage("timeout");
            semaforoStageRef.current = "timeout";
            broadcastLocalResult({
              roundId: payload.roundId,
              presenceKey: playerId,
              displayName: latestName,
              isGuest: isGuestRef.current,
              game: "SEMAFORO",
              status: "timeout",
              scoreMs: null,
              rawElapsedMs: null,
            });
          }
          beginClosingRound(payload.roundId);
        }, totalBuildMs + SEMAFORO_MAX_WAIT_AFTER_GO_MS);

        return;
      }

      if (payload.game === "PIT_STOP") {
        pitStartPerfRef.current = null;
        pitIndexRef.current = 0;
        pitPenaltyRef.current = 0;
        pitStageRef.current = "prep";
        if (pitNoticeTimeoutRef.current !== null) {
          window.clearTimeout(pitNoticeTimeoutRef.current);
          pitNoticeTimeoutRef.current = null;
        }
        setPitStage("prep");
        setPitIndex(0);
        setPitClockMs(0);
        setPitPenaltyMs(0);
        setPitNotice(false);

        scheduleRoundTimeout(() => {
          if (
            activeRoundRef.current?.roundId !== payload.roundId ||
            roundPhaseRef.current !== "PLAYING"
          ) {
            return;
          }
          const startedAt = performance.now();
          pitStartPerfRef.current = startedAt;
          if (!localAttemptDoneRef.current) {
            setPitStage("running");
            pitStageRef.current = "running";
          }

          const tick = () => {
            if (
              activeRoundRef.current?.roundId !== payload.roundId ||
              roundPhaseRef.current !== "PLAYING" ||
              localAttemptDoneRef.current
            ) {
              return;
            }
            setPitClockMs(Math.round(performance.now() - startedAt));
            rafRef.current = window.requestAnimationFrame(tick);
          };

          rafRef.current = window.requestAnimationFrame(tick);
        }, PIT_PREP_MS);

        scheduleRoundTimeout(() => {
          if (
            activeRoundRef.current?.roundId !== payload.roundId ||
            roundPhaseRef.current !== "PLAYING"
          ) {
            return;
          }
          const latestName = displayNameRef.current;
          if (!localAttemptDoneRef.current && latestName) {
            localAttemptDoneRef.current = true;
            setPitStage("timeout");
            pitStageRef.current = "timeout";
            broadcastLocalResult({
              roundId: payload.roundId,
              presenceKey: playerId,
              displayName: latestName,
              isGuest: isGuestRef.current,
              game: "PIT_STOP",
              status: "timeout",
              scoreMs: null,
              rawElapsedMs: null,
            });
          }
          beginClosingRound(payload.roundId);
        }, PIT_PREP_MS + PIT_MAX_WAIT_MS);

        return;
      }

      setFrenoClockMs(0);
      setFrenoProgressPct(0);
      setFrenoSignedDiffMs(null);
      setFrenoStage("prep");
      frenoStageRef.current = "prep";

      scheduleRoundTimeout(() => {
        if (
          activeRoundRef.current?.roundId !== payload.roundId ||
          roundPhaseRef.current !== "PLAYING"
        ) {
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
            roundPhaseRef.current !== "PLAYING" ||
            localAttemptDoneRef.current
          ) {
            return;
          }
          const elapsed = performance.now() - startedAt;
          const pct = computeFrenoPositionPct(elapsed, payload.targetMs);
          if (pct < FRENO_BLIND_START_PCT) {
            setFrenoClockMs(Math.round(elapsed));
            setFrenoProgressPct(pct);
            rafRef.current = window.requestAnimationFrame(tick);
          } else {
            setFrenoClockMs(Math.round(elapsed));
            setFrenoProgressPct(FRENO_BLIND_START_PCT);
            setFrenoStage("running_hidden");
            frenoStageRef.current = "running_hidden";
            rafRef.current = null;
          }
        };

        rafRef.current = window.requestAnimationFrame(tick);
      }, FRENO_PREP_MS);

      scheduleRoundTimeout(() => {
        if (
          activeRoundRef.current?.roundId !== payload.roundId ||
          roundPhaseRef.current !== "PLAYING"
        ) {
          return;
        }
        const latestName = displayNameRef.current;
        if (!localAttemptDoneRef.current && latestName) {
          localAttemptDoneRef.current = true;
          setFrenoStage("timeout");
          frenoStageRef.current = "timeout";
          broadcastLocalResult({
            roundId: payload.roundId,
            presenceKey: playerId,
            displayName: latestName,
            isGuest: isGuestRef.current,
            game: "FRENO",
            status: "timeout",
            scoreMs: null,
            rawElapsedMs: null,
          });
        }
        beginClosingRound(payload.roundId);
      }, FRENO_PREP_MS + payload.targetMs + FRENO_GRACE_AFTER_TARGET_MS);
    },
    [
      beginClosingRound,
      broadcastLocalResult,
      clearAllTimers,
      playerId,
      scheduleRoundTimeout,
      setPhaseSync,
      trackReadyState,
    ],
  );

  const handlePlayerAction = useCallback(() => {
    const currentRound = activeRoundRef.current;
    const currentName = displayNameRef.current;
    if (
      roundPhaseRef.current !== "PLAYING" ||
      !currentRound ||
      !playerId ||
      !currentName ||
      localAttemptDoneRef.current
    ) {
      return;
    }

    if (currentRound.game === "PIT_STOP") {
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
          presenceKey: playerId,
          displayName: currentName,
          isGuest: isGuestRef.current,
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
          presenceKey: playerId,
          displayName: currentName,
          isGuest: isGuestRef.current,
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
        presenceKey: playerId,
        displayName: currentName,
        isGuest: isGuestRef.current,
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
    const signedDiffMs = elapsedMs - currentRound.targetMs;
    const diffMs = Math.abs(signedDiffMs);
    const stoppedPct = computeFrenoPositionPct(elapsedMs, currentRound.targetMs);

    setFrenoClockMs(elapsedMs);
    setFrenoProgressPct(stoppedPct);
    setFrenoSignedDiffMs(signedDiffMs);
    setFrenoStage("done");
    frenoStageRef.current = "done";

    broadcastLocalResult({
      roundId: currentRound.roundId,
      presenceKey: playerId,
      displayName: currentName,
      isGuest: isGuestRef.current,
      game: "FRENO",
      status: "finished",
      scoreMs: diffMs,
      rawElapsedMs: elapsedMs,
    });
  }, [broadcastLocalResult, playerId]);

  const handlePitWheelTap = useCallback(
    (wheel: PitWheel) => {
      const currentRound = activeRoundRef.current;
      const currentName = displayNameRef.current;
      if (
        roundPhaseRef.current !== "PLAYING" ||
        !currentRound ||
        currentRound.game !== "PIT_STOP" ||
        !playerId ||
        !currentName ||
        localAttemptDoneRef.current
      ) {
        return;
      }

      const startedAt = pitStartPerfRef.current;
      if (startedAt === null || pitStageRef.current !== "running") {
        return;
      }

      const expected = currentRound.wheelSequence[pitIndexRef.current];
      if (!expected) {
        return;
      }

      if (wheel !== expected) {
        pitPenaltyRef.current += PIT_PENALTY_MS;
        setPitPenaltyMs(pitPenaltyRef.current);
        setPitNotice(true);
        if (pitNoticeTimeoutRef.current !== null) {
          window.clearTimeout(pitNoticeTimeoutRef.current);
        }
        pitNoticeTimeoutRef.current = window.setTimeout(() => {
          pitNoticeTimeoutRef.current = null;
          setPitNotice(false);
        }, 900);
        return;
      }

      const nextIndex = pitIndexRef.current + 1;
      pitIndexRef.current = nextIndex;
      setPitIndex(nextIndex);

      if (nextIndex < currentRound.wheelSequence.length) {
        return;
      }

      localAttemptDoneRef.current = true;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      const baseMs = Math.round(performance.now() - startedAt);
      const finalMs = baseMs + pitPenaltyRef.current;
      setPitClockMs(baseMs);
      setPitStage("done");
      pitStageRef.current = "done";

      broadcastLocalResult({
        roundId: currentRound.roundId,
        presenceKey: playerId,
        displayName: currentName,
        isGuest: isGuestRef.current,
        game: "PIT_STOP",
        status: "finished",
        scoreMs: finalMs,
        rawElapsedMs: baseMs,
      });
    },
    [broadcastLocalResult, playerId],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        isEditableElement(event.target) ||
        isEditableElement(document.activeElement)
      ) {
        return;
      }
      if (roundPhaseRef.current !== "PLAYING" || localAttemptDoneRef.current) {
        return;
      }

      if (activeRoundRef.current?.game === "PIT_STOP") {
        if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) {
          return;
        }
        const matched = PIT_WHEELS.find(
          (wheel) => PIT_WHEEL_META[wheel].keyCode === event.code,
        );
        if (matched) {
          event.preventDefault();
          handlePitWheelTap(matched);
        }
        return;
      }

      if (event.code !== "Space" && event.key !== " ") {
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
  }, [handlePitWheelTap, handlePlayerAction]);

  const startLocalRoundRef = useRef(startLocalRound);
  const evaluateRoundCloseTriggersRef = useRef(evaluateRoundCloseTriggers);
  const setRoomModeSyncRef = useRef(setRoomModeSync);
  const setPhaseSyncRef = useRef(setPhaseSync);
  const setConnectionStateSyncRef = useRef(setConnectionStateSync);
  const clearAllTimersRef = useRef(clearAllTimers);

  useEffect(() => {
    startLocalRoundRef.current = startLocalRound;
    evaluateRoundCloseTriggersRef.current = evaluateRoundCloseTriggers;
    setRoomModeSyncRef.current = setRoomModeSync;
    setPhaseSyncRef.current = setPhaseSync;
    setConnectionStateSyncRef.current = setConnectionStateSync;
    clearAllTimersRef.current = clearAllTimers;
  }, [
    clearAllTimers,
    evaluateRoundCloseTriggers,
    setConnectionStateSync,
    setPhaseSync,
    setRoomModeSync,
    startLocalRound,
  ]);

  useEffect(() => {
    return () => {
      clearAllTimersRef.current();
      if (pitNoticeTimeoutRef.current !== null) {
        window.clearTimeout(pitNoticeTimeoutRef.current);
        pitNoticeTimeoutRef.current = null;
      }
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
        copyTimeoutRef.current = null;
      }
    };
  }, []);

  const handleManualReconnect = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    reconnectAttemptRef.current = 0;
    setConnectionStateSyncRef.current("connecting");
    setReconnectEpoch((prev) => prev + 1);
  }, []);

  // El canal Realtime depende SOLO de roomCode, playerId y reconnectEpoch.
  useEffect(() => {
    if (!playerId) {
      return;
    }

    let disposed = false;
    if (!supabaseRef.current) {
      supabaseRef.current = createClient();
    }
    const supabase = supabaseRef.current;

    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

    const channel = supabase.channel(`play:${roomCode}`, {
      config: {
        broadcast: { self: true },
        presence: { key: playerId },
      },
    });
    channelRef.current = channel;

    const trackCurrentMeta = async () => {
      const currentName = displayNameRef.current ?? playerId;
      try {
        await channel.track({
          presenceKey: playerId,
          displayName: currentName,
          isGuest: isGuestRef.current,
          ready: localReadyRef.current,
        });
      } catch (error) {
        console.error("[play] presence.track failed:", error);
      }
    };

    const requestRoomSync = () => {
      void channel.send({
        type: "broadcast",
        event: "room:sync_request",
        payload: {
          requestedBy: playerId,
        } satisfies RoomSyncRequestPayload,
      });
    };

    const scheduleReconnect = () => {
      if (disposed || reconnectTimerRef.current !== null) {
        return;
      }
      const attempt = reconnectAttemptRef.current;
      if (attempt >= RECONNECT_BACKOFF_MS.length) {
        setConnectionStateSyncRef.current("error");
        return;
      }
      const delay = RECONNECT_BACKOFF_MS[attempt] ?? 10000;
      reconnectAttemptRef.current = attempt + 1;
      setConnectionStateSyncRef.current("reconnecting");
      reconnectTimerRef.current = window.setTimeout(() => {
        reconnectTimerRef.current = null;
        if (disposed) {
          return;
        }
        setConnectionStateSyncRef.current("connecting");
        setReconnectEpoch((prev) => prev + 1);
      }, delay);
    };

    const syncPlayers = () => {
      if (disposed) {
        return;
      }
      const rawState = channel.presenceState<PresenceMeta>();
      const parsed = parsePresencePlayers(rawState);
      const prevKeys = knownPeerKeysRef.current;
      const joinedOther = parsed.some(
        (player) =>
          player.presenceKey !== playerId && !prevKeys.has(player.presenceKey),
      );
      knownPeerKeysRef.current = new Set(
        parsed.map((player) => player.presenceKey),
      );

      playersRef.current = parsed;
      setPlayers(parsed);

      if (
        joinedOther &&
        parsed[0]?.presenceKey === playerId &&
        roomModeRef.current !== "SEMAFORO"
      ) {
        void channel.send({
          type: "broadcast",
          event: "room:mode",
          payload: {
            mode: roomModeRef.current,
            updatedBy: playerId,
          } satisfies RoomModePayload,
        });
      }

      const running = activeRoundRef.current;
      if (running && roundPhaseRef.current === "PLAYING") {
        evaluateRoundCloseTriggersRef.current(running.roundId);
      }
    };

    const handleResumeRecovery = () => {
      if (disposed) {
        return;
      }
      if (connectionStateRef.current === "connected") {
        void trackCurrentMeta();
        requestRoomSync();
        return;
      }
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      reconnectAttemptRef.current = 0;
      setConnectionStateSyncRef.current("connecting");
      setReconnectEpoch((prev) => prev + 1);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        handleResumeRecovery();
      }
    };

    const handleOnline = () => {
      handleResumeRecovery();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);

    channel
      .on("presence", { event: "sync" }, syncPlayers)
      .on("presence", { event: "join" }, syncPlayers)
      .on("presence", { event: "leave" }, syncPlayers)
      .on<RoomModePayload>("broadcast", { event: "room:mode" }, (message) => {
        if (disposed || !isRoomModePayload(message.payload)) {
          return;
        }
        pinnedReplayGameRef.current = null;
        if (roundPhaseRef.current === "RESULTS") {
          modeChangedInResultsRef.current = true;
        }
        setRoomModeSyncRef.current(message.payload.mode);
      })
      .on<RoundStartPayload>(
        "broadcast",
        { event: "round:start" },
        (message) => {
          if (disposed || !isRoundStartPayload(message.payload)) {
            return;
          }
          startLocalRoundRef.current(message.payload);
        },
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
          if (
            !running ||
            running.roundId !== payload.roundId ||
            roundPhaseRef.current !== "PLAYING"
          ) {
            return;
          }
          resultsByKeyRef.current.set(payload.presenceKey, payload);
          setRoundResults(Array.from(resultsByKeyRef.current.values()));
          evaluateRoundCloseTriggersRef.current(payload.roundId);
        },
      )
      .on<RoomSyncRequestPayload>(
        "broadcast",
        { event: "room:sync_request" },
        (message) => {
          if (disposed || !isRoomSyncRequestPayload(message.payload)) {
            return;
          }
          const requestedBy = message.payload.requestedBy;
          if (requestedBy === playerId) {
            return;
          }
          const hostKey = playersRef.current[0]?.presenceKey;
          if (hostKey !== playerId) {
            return;
          }
          const currentRound = activeRoundRef.current;
          const payload: RoomSyncStatePayload = {
            targetKey: requestedBy,
            mode: roomModeRef.current,
            phase: roundPhaseRef.current,
            activeRound: currentRound
              ? {
                  roundId: currentRound.roundId,
                  game: currentRound.game,
                  lightsDelayMs: currentRound.lightsDelayMs,
                  targetMs: currentRound.targetMs,
                  startedBy: currentRound.startedBy,
                  wheelSequence: currentRound.wheelSequence,
                  participantKeys: currentRound.participantKeys,
                }
              : null,
            results: Array.from(resultsByKeyRef.current.values()),
          };
          void channel.send({
            type: "broadcast",
            event: "room:sync_state",
            payload,
          });
        },
      )
      .on<RoomSyncStatePayload>(
        "broadcast",
        { event: "room:sync_state" },
        (message) => {
          if (disposed || !isRoomSyncStatePayload(message.payload)) {
            return;
          }
          const payload = message.payload;
          if (payload.targetKey !== playerId) {
            return;
          }

          if (roomModeRef.current !== payload.mode) {
            setRoomModeSyncRef.current(payload.mode);
          }

          if (payload.phase === "PLAYING" && payload.activeRound) {
            for (const entry of payload.results) {
              resultsByKeyRef.current.set(entry.presenceKey, entry);
            }
            setRoundResults(Array.from(resultsByKeyRef.current.values()));

            const currentId = activeRoundRef.current?.roundId;
            if (currentId !== payload.activeRound.roundId) {
              startLocalRoundRef.current(payload.activeRound, true);
            } else {
              evaluateRoundCloseTriggersRef.current(
                payload.activeRound.roundId,
              );
            }
          } else if (
            payload.phase === "LOBBY" &&
            roundPhaseRef.current === "PLAYING" &&
            activeRoundRef.current?.joinedMidRound
          ) {
            clearAllTimersRef.current();
            activeRoundRef.current = null;
            setActiveRound(null);
            setPhaseSyncRef.current("LOBBY");
          }
        },
      )
      .subscribe(async (status) => {
        if (disposed) {
          return;
        }
        if (status === "SUBSCRIBED") {
          reconnectAttemptRef.current = 0;
          if (reconnectTimerRef.current !== null) {
            window.clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
          }
          setConnectionStateSyncRef.current("connected");
          await trackCurrentMeta();
          syncPlayers();
          requestRoomSync();
        } else if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          scheduleReconnect();
        }
      });

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [playerId, reconnectEpoch, roomCode]);

  const emitRoundStart = useCallback(
    async (options?: {
      forcedGame?: MinigameKind;
      allowFromResults?: boolean;
      usePinnedReplay?: boolean;
    }) => {
      const channel = channelRef.current;
      if (!channel || !playerId || connectionState !== "connected") {
        return;
      }

      const currentPhase = roundPhaseRef.current;
      if (currentPhase === "PLAYING" || currentPhase === "CLOSING") {
        return;
      }
      if (currentPhase === "RESULTS" && !options?.allowFromResults) {
        return;
      }

      const pinned = options?.usePinnedReplay
        ? pinnedReplayGameRef.current
        : null;
      const chosenGame: MinigameKind =
        options?.forcedGame ??
        pinned ??
        resolveGameFromMode(roomModeRef.current);

      const currentPlayers = playersRef.current;
      const participantKeys =
        currentPlayers.length > 0
          ? currentPlayers.map((player) => player.presenceKey)
          : [playerId];

      const roundId = createRoundId();
      const payload: RoundStartPayload = {
        roundId,
        game: chosenGame,
        lightsDelayMs: randomIntInclusive(
          SEMAFORO_HOLD_MIN_MS,
          SEMAFORO_HOLD_MAX_MS,
        ),
        targetMs: randomIntInclusive(FRENO_TARGET_MIN_MS, FRENO_TARGET_MAX_MS),
        wheelSequence: shuffleWheels(),
        startedBy: playerId,
        participantKeys,
      };

      void trackReadyState(false);

      await channel.send({
        type: "broadcast",
        event: "round:start",
        payload,
      });
    },
    [connectionState, playerId, trackReadyState],
  );

  useEffect(() => {
    if (
      roundPhase !== "LOBBY" ||
      connectionState !== "connected" ||
      !playerId ||
      players.length < 2
    ) {
      autoStartLockedRef.current = false;
      return;
    }

    const allReady = players.every((player) => player.ready);
    if (!allReady) {
      autoStartLockedRef.current = false;
      return;
    }

    const hostKey = players[0]?.presenceKey;
    if (hostKey !== playerId) {
      return;
    }

    if (autoStartLockedRef.current) {
      return;
    }
    autoStartLockedRef.current = true;

    void emitRoundStart({ usePinnedReplay: true });
  }, [connectionState, emitRoundStart, playerId, players, roundPhase]);

  const myPlayer = playerId
    ? (players.find((player) => player.presenceKey === playerId) ?? null)
    : null;
  const myReady = myPlayer?.ready ?? false;
  const isMultiplayer = players.length >= 2;
  const readyCount = players.filter((player) => player.ready).length;
  const localRoundResult = playerId
    ? (roundResults.find((entry) => entry.presenceKey === playerId) ?? null)
    : null;

  const handleToggleReady = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    if (roundPhaseRef.current !== "LOBBY") {
      return;
    }
    void trackReadyState(!myReady);
  };

  const handleSelectRoomMode = (
    event: React.MouseEvent<HTMLButtonElement>,
    nextMode: RoomGameMode,
  ) => {
    event.currentTarget.blur();
    pinnedReplayGameRef.current = null;
    if (roundPhaseRef.current === "RESULTS") {
      modeChangedInResultsRef.current = true;
    }
    setRoomModeSync(nextMode);

    const channel = channelRef.current;
    if (channel && playerId && connectionState === "connected") {
      void channel.send({
        type: "broadcast",
        event: "room:mode",
        payload: {
          mode: nextMode,
          updatedBy: playerId,
        } satisfies RoomModePayload,
      });
    }
  };

  const handleReturnToLobby = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    pinnedReplayGameRef.current = null;
    modeChangedInResultsRef.current = false;
    setRoundSummary(null);
    setSaveStatus({ state: "idle" });
    setPhaseSync("LOBBY");
    void trackReadyState(false);
  };

  const handlePlayAnotherRound = (
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    event.currentTarget.blur();
    const keepLastGame = !modeChangedInResultsRef.current;
    const replayGame = keepLastGame ? (roundSummary?.game ?? null) : null;

    if (isMultiplayer) {
      pinnedReplayGameRef.current = replayGame;
      setRoundSummary(null);
      setSaveStatus({ state: "idle" });
      setPhaseSync("LOBBY");
      void trackReadyState(true);
      return;
    }
    void emitRoundStart({
      allowFromResults: true,
      forcedGame: replayGame ?? undefined,
    });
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

  const summaryWinners =
    roundSummary && roundSummary.bestValidScore !== null
      ? roundSummary.results.filter((entry) =>
          roundSummary.winnerKeys.includes(entry.presenceKey),
        )
      : [];

  const activeBannerGame: MinigameKind | null =
    roundPhase === "PLAYING" || roundPhase === "CLOSING"
      ? (activeRound?.game ?? null)
      : roundPhase === "RESULTS"
        ? (roundSummary?.game ?? null)
        : null;

  const frenoFeedback =
    frenoSignedDiffMs !== null ? formatFrenoFeedback(frenoSignedDiffMs) : null;

  const summaryFrenoFeedback =
    roundSummary?.game === "FRENO" &&
    roundSummary.localStatus === "finished" &&
    roundSummary.localRawElapsedMs !== null
      ? formatFrenoFeedback(
          roundSummary.localRawElapsedMs - roundSummary.targetMs,
        )
      : null;

  const statusLabel =
    connectionState === "connected"
      ? "En línea"
      : connectionState === "reconnecting"
        ? "Reconectando..."
        : connectionState === "error"
          ? "Sin conexión"
          : "Conectando...";

  return (
    <div className="min-w-0 space-y-5">
      {/* Franja plana de sala */}
      <section className="animate-enter min-w-0 border-b border-line pb-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">
              Sala
            </span>
            <span className="font-mono text-sm font-bold tracking-widest text-fg">
              {roomCode}
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted">
              <span
                className={`h-2 w-2 rounded-full ${
                  connectionState === "connected"
                    ? "bg-live"
                    : connectionState === "error"
                      ? "bg-danger"
                      : "bg-accent"
                }`}
              />
              {statusLabel}
            </span>

            {connectionState !== "connected" && (
              <button
                type="button"
                onClick={handleManualReconnect}
                className="inline-flex min-h-[36px] cursor-pointer items-center rounded-lg px-2 text-xs font-semibold text-accent transition-[color,background-color,transform] duration-150 hover:bg-surface-2 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
              >
                Reconectar
              </button>
            )}
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyRoomLink}
              className="inline-flex min-h-[40px] cursor-pointer items-center whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-fg transition-[transform,opacity,background-color] duration-150 hover:bg-surface-2 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
            >
              {copiedLink ? "¡Link copiado!" : "Copiar link"}
            </button>
            <button
              type="button"
              onClick={handleNewRoom}
              className="inline-flex min-h-[40px] cursor-pointer items-center whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition-[transform,opacity,color,background-color] duration-150 hover:bg-surface-2 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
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
                placeholder="Sala"
                aria-label="Código de sala"
                className="min-h-[40px] w-20 rounded-lg border border-line bg-bg px-2.5 py-1.5 font-mono text-base uppercase text-fg placeholder:text-muted focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:min-h-0 sm:text-xs"
              />
              <button
                type="submit"
                className="inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg bg-accent px-3 py-1.5 font-mono text-xs font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:min-w-0"
              >
                Ir
              </button>
            </form>
          </div>
        </div>

        {joinError && (
          <p className="mt-2 font-mono text-xs text-danger">{joinError}</p>
        )}

        {!isAuthenticated && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <span className="min-w-0 break-words text-muted">
              Jugás como{" "}
              <span className="font-mono font-semibold text-fg">
                {displayName ?? "invitado"}
              </span>{" "}
              (sin guardar en el ranking).
            </span>
            <Link
              href="/login"
              className="inline-flex min-h-[40px] items-center font-semibold text-accent transition-[opacity] duration-150 hover:underline sm:min-h-0"
            >
              Iniciar sesión →
            </Link>
          </div>
        )}
      </section>

      {/* Grilla principal: área de juego + lista plana de jugadores */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section className="min-w-0">
          {activeBannerGame && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
              <div>
                <p className="text-sm font-bold text-fg">
                  {GAME_BAR_INFO[activeBannerGame].title}
                </p>
                <p className="text-xs text-muted">
                  {GAME_BAR_INFO[activeBannerGame].helpLine}
                </p>
              </div>
              {roundPhase === "PLAYING" && !activeRound?.joinedMidRound && (
                <span className="font-mono text-xs text-muted">
                  {activeBannerGame === "PIT_STOP" ? (
                    <>
                      <span className="md:hidden">Tocá la rueda</span>
                      <span className="hidden md:inline">
                        Clic o Q / E / A / D
                      </span>
                    </>
                  ) : (
                    "Clic o Espacio"
                  )}
                </span>
              )}
              {roundPhase === "RESULTS" &&
                activeBannerGame === "FRENO" &&
                roundSummary && (
                  <span className="font-mono text-xs font-semibold tabular-nums text-muted">
                    Objetivo: {roundSummary.targetMs} ms
                  </span>
                )}
            </div>
          )}

          {roundPhase === "LOBBY" && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold tracking-tight text-fg sm:text-lg">
                  Elegí el minijuego
                </h2>
                <p className="text-sm text-muted">
                  {isMultiplayer
                    ? `Modo sincronizado para toda la sala. Tocá Listo (${readyCount}/${players.length}) cuando estén.`
                    : "Elegí qué jugar acá o pasá el link de la sala."}
                </p>
              </div>

              <RoomModeSelector
                roomMode={roomMode}
                ariaLabel="Modo de juego de la sala"
                onSelect={handleSelectRoomMode}
              />

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {isMultiplayer ? (
                  <>
                    <button
                      type="button"
                      disabled={connectionState !== "connected"}
                      onKeyDown={preventSpaceOnButton}
                      onClick={handleToggleReady}
                      className={`min-h-[44px] cursor-pointer rounded-lg px-5 py-2.5 text-sm font-bold transition-[transform,opacity,border-color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50 ${
                        myReady
                          ? "border border-live bg-live/15 text-live hover:bg-live/20"
                          : "bg-accent text-on-accent hover:bg-accent/85"
                      }`}
                    >
                      {myReady ? "Listo ✓ (cancelar)" : "Estoy listo"}
                    </button>
                    <button
                      type="button"
                      disabled={connectionState !== "connected"}
                      onKeyDown={preventSpaceOnButton}
                      onClick={(event) => {
                        event.currentTarget.blur();
                        pinnedReplayGameRef.current = null;
                        void emitRoundStart();
                      }}
                      className="min-h-[44px] cursor-pointer rounded-lg border border-line px-4 py-2.5 font-mono text-xs font-semibold text-fg transition-[transform,opacity,background-color] duration-150 hover:bg-surface-2 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Largar igual
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={connectionState !== "connected"}
                    onKeyDown={preventSpaceOnButton}
                    onClick={(event) => {
                      event.currentTarget.blur();
                      pinnedReplayGameRef.current = null;
                      void emitRoundStart();
                    }}
                    className="min-h-[44px] w-full cursor-pointer rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                  >
                    Arrancar ronda
                  </button>
                )}
              </div>
            </div>
          )}

          {roundPhase === "PLAYING" && activeRound && (
            <div className="flex min-h-[200px] flex-col justify-center gap-4 sm:min-h-[230px] sm:gap-5">
              {activeRound.joinedMidRound ? (
                <div className="space-y-2 py-6 text-center">
                  <span className="inline-block font-mono text-xs font-semibold uppercase tracking-wider text-accent">
                    Ronda en curso
                  </span>
                  <p className="mx-auto max-w-md text-sm text-muted">
                    Ya habían arrancado cuando entraste. Apenas cierre esta
                    pasada te sumás a la que viene.
                  </p>
                </div>
              ) : activeRound.game === "SEMAFORO" ? (
                <>
                  <div
                    className={`flex items-center justify-center gap-2 rounded-xl border py-5 transition-[border-color,background-color] duration-150 sm:gap-5 sm:py-6 ${
                      semaforoStage === "go"
                        ? "animate-lights-go border-live bg-live/10"
                        : "border-line bg-surface/60"
                    }`}
                  >
                    {Array.from(
                      { length: SEMAFORO_LIGHTS_COUNT },
                      (_, index) => index + 1,
                    ).map((lightNumber) => {
                      const isLit = lightNumber <= semaforoLightsLit;
                      return (
                        <div
                          key={`${lightNumber}-${isLit ? "on" : "off"}`}
                          className={`h-10 w-10 rounded-full border-2 transition-[border-color,background-color,box-shadow] duration-150 sm:h-13 sm:w-13 ${
                            isLit
                              ? "animate-light-ignite border-danger bg-danger shadow-[0_0_24px_var(--danger)]"
                              : "border-line bg-bg"
                          }`}
                        />
                      );
                    })}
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
                      semaforoStage === "done" ||
                      semaforoStage === "false_start" ||
                      semaforoStage === "timeout"
                    }
                    className={`min-h-[64px] w-full cursor-pointer select-none rounded-xl border px-5 py-5 text-center transition-[transform,opacity,border-color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      semaforoStage === "go"
                        ? "animate-lights-go border-live bg-live/20 text-live"
                        : semaforoStage === "false_start"
                          ? "cursor-default border-danger/60 bg-danger/15 text-danger"
                          : semaforoStage === "done"
                            ? "cursor-default border-accent bg-accent-soft text-fg"
                            : "border-line bg-surface-2 text-fg hover:bg-surface"
                    }`}
                  >
                    {semaforoStage === "sequence" && (
                      <span className="block text-sm font-bold sm:text-base">
                        Esperá a que se apaguen las 5 luces...
                      </span>
                    )}
                    {semaforoStage === "go" && (
                      <span className="block text-xl font-extrabold uppercase tracking-wide">
                        ¡YA! ¡TOCÁ O APRETÁ ESPACIO!
                      </span>
                    )}
                    {semaforoStage === "false_start" && (
                      <span className="block text-sm font-bold sm:text-base">
                        ¡Salida en falso! Esperando al resto...
                      </span>
                    )}
                    {semaforoStage === "timeout" && (
                      <span className="block text-sm font-bold text-muted">
                        Sin marca registrada.
                      </span>
                    )}
                    {semaforoStage === "done" && (
                      <span className="block font-mono text-base font-bold tabular-nums sm:text-lg">
                        Tu marca: {localRoundResult?.scoreMs ?? 0} ms —
                        Esperando al resto...
                      </span>
                    )}
                  </button>
                </>
              ) : activeRound.game === "PIT_STOP" ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-fg">
                      {pitStage === "prep"
                        ? "Listo..."
                        : pitStage === "running"
                          ? pitIndex === 0 && pitClockMs < 700
                            ? "¡BOX!"
                            : `Rueda ${Math.min(pitIndex + 1, 4)}/4`
                          : pitStage === "done"
                            ? "¡Listo!"
                            : "Sin tiempo"}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-fg">
                      {formatSeconds(pitClockMs + pitPenaltyMs)}
                    </span>
                  </div>

                  <p
                    aria-live="polite"
                    className="h-5 text-center font-mono text-sm font-bold text-danger"
                  >
                    {pitNotice ? "Tuerca trabada +0.50s" : ""}
                  </p>

                  <PitStopCar
                    sequence={activeRound.wheelSequence}
                    index={pitIndex}
                    enabled={pitStage === "running"}
                    onTap={handlePitWheelTap}
                  />

                  {pitStage === "done" && (
                    <div className="space-y-2">
                      <PitBreakdown
                        baseMs={pitClockMs}
                        finalMs={pitClockMs + pitPenaltyMs}
                      />
                      <p className="text-xs text-muted">Esperando al resto...</p>
                    </div>
                  )}
                  {pitStage === "timeout" && (
                    <p className="text-sm font-bold text-muted">
                      Se terminó el tiempo sin completar las ruedas.
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <span className="text-muted">
                        Meta de frenado:{" "}
                        <span className="font-mono font-bold tabular-nums text-fg">
                          {activeRound.targetMs} ms
                        </span>
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-fg">
                        {frenoStage === "prep"
                          ? "Listos..."
                          : frenoStage === "running_visible"
                            ? `${frenoClockMs} ms`
                            : frenoStage === "running_hidden"
                              ? "En zona ciega"
                              : frenoStage === "timeout"
                                ? "Sin tiempo"
                                : `${frenoClockMs} ms`}
                      </span>
                    </div>

                    <FrenoTrack
                      stage={frenoStage}
                      progressPct={frenoProgressPct}
                      signedDiffMs={frenoSignedDiffMs}
                    />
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
                    className={`min-h-[64px] w-full cursor-pointer select-none rounded-xl border px-5 py-5 text-center transition-[transform,opacity,border-color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      frenoStage === "running_hidden"
                        ? "border-accent bg-accent text-on-accent"
                        : frenoStage === "done"
                          ? "cursor-default border-accent bg-accent-soft text-fg"
                          : frenoStage === "prep"
                            ? "cursor-wait border-line bg-surface-2 text-muted"
                            : "border-line bg-surface-2 text-fg hover:bg-surface"
                    }`}
                  >
                    {frenoStage === "prep" && (
                      <span className="block text-sm font-bold sm:text-base">
                        Preparate que larga en la recta...
                      </span>
                    )}
                    {frenoStage === "running_visible" && (
                      <span className="block text-sm font-bold sm:text-base">
                        Seguí el envión antes de entrar en la zona ciega...
                      </span>
                    )}
                    {frenoStage === "running_hidden" && (
                      <span className="block text-lg font-extrabold uppercase tracking-wide">
                        ¡FRENÁ SOBRE LA LÍNEA!
                      </span>
                    )}
                    {frenoStage === "timeout" && (
                      <span className="block text-sm font-bold text-muted">
                        Se terminó el tiempo sin frenar.
                      </span>
                    )}
                    {frenoStage === "done" && (
                      <span
                        className={`block font-mono text-base font-bold tabular-nums sm:text-lg ${
                          frenoFeedback?.tone === "live"
                            ? "text-live"
                            : frenoFeedback?.tone === "danger"
                              ? "text-danger"
                              : "text-fg"
                        }`}
                      >
                        {frenoFeedback?.text ??
                          `Diferencia: ±${Math.abs(frenoClockMs - activeRound.targetMs)} ms`}
                        {" — Esperando al resto..."}
                      </span>
                    )}
                  </button>
                </>
              )}
            </div>
          )}

          {roundPhase === "CLOSING" && (
            <div className="animate-enter flex flex-col items-center justify-center gap-2 py-8 text-center">
              <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-accent" />
              <p className="font-mono text-sm font-semibold text-fg">
                Cerrando ronda...
              </p>
              <p className="text-xs text-muted">
                Juntando los tiempos de la sala.
              </p>
            </div>
          )}

          {roundPhase === "RESULTS" && roundSummary && (
            <div className="animate-enter space-y-4">
              <div
                key={roundSummary.roundId}
                className="animate-result-reveal space-y-4 border-l-2 border-accent pl-3.5 sm:pl-4"
              >
                {roundSummary.game === "FRENO" &&
                  roundSummary.localStatus === "finished" &&
                  roundSummary.localRawElapsedMs !== null && (
                    <FrenoTrack
                      stage="done"
                      progressPct={computeFrenoPositionPct(
                        roundSummary.localRawElapsedMs,
                        roundSummary.targetMs,
                      )}
                      signedDiffMs={
                        roundSummary.localRawElapsedMs - roundSummary.targetMs
                      }
                    />
                  )}

                {roundSummary.isMultiplayerRound ? (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      {summaryWinners.length === 0 ||
                      roundSummary.bestValidScore === null ? (
                        <h2 className="text-lg font-extrabold text-fg sm:text-xl">
                          Nadie clavó una marca válida esta ronda
                        </h2>
                      ) : summaryWinners.length >= 2 ? (
                        <>
                          <h2 className="text-lg font-extrabold text-fg sm:text-xl">
                            ¡Empate en la punta!{" "}
                            <span className="font-mono tabular-nums text-accent">
                              {formatScore(
                                roundSummary.game,
                                roundSummary.bestValidScore,
                              )}
                            </span>
                          </h2>
                          <p className="text-sm text-muted">
                            Comparten el primero:{" "}
                            <span className="font-semibold text-fg">
                              {summaryWinners.map(formatPlayerLabel).join(", ")}
                            </span>
                            {roundSummary.marginVsSecondMs !== null &&
                            roundSummary.marginVsSecondMs > 0 &&
                            roundSummary.secondPlaceLabel
                              ? ` · +${roundSummary.marginVsSecondMs} ms sobre ${roundSummary.secondPlaceLabel}`
                              : " · Empate exacto (0 ms de diferencia)"}
                          </p>
                        </>
                      ) : (
                        <>
                          <h2 className="text-lg font-extrabold text-fg sm:text-xl">
                            Ganó {formatPlayerLabel(summaryWinners[0]!)}{" "}
                            <span className="font-mono tabular-nums text-live">
                              {formatScore(
                                roundSummary.game,
                                roundSummary.bestValidScore,
                              )}
                            </span>
                          </h2>
                          <p className="font-mono text-xs tabular-nums text-muted">
                            {roundSummary.marginVsSecondMs !== null &&
                            roundSummary.secondPlaceLabel
                              ? `Diferencia contra el 2° (${roundSummary.secondPlaceLabel}): +${roundSummary.marginVsSecondMs} ms`
                              : "Única marca válida de la ronda"}
                          </p>
                        </>
                      )}

                      {summaryFrenoFeedback && (
                        <p
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            summaryFrenoFeedback.tone === "live"
                              ? "text-live"
                              : summaryFrenoFeedback.tone === "danger"
                                ? "text-danger"
                                : "text-accent"
                          }`}
                        >
                          Tu frenada: {summaryFrenoFeedback.text}
                        </p>
                      )}
                    </div>

                    {roundSummary.game === "PIT_STOP" &&
                      roundSummary.localStatus === "finished" &&
                      roundSummary.localScoreMs !== null &&
                      roundSummary.localRawElapsedMs !== null && (
                        <PitBreakdown
                          baseMs={roundSummary.localRawElapsedMs}
                          finalMs={roundSummary.localScoreMs}
                        />
                      )}

                    {/* Tabla plana ordenada (salidas en falso al final) */}
                    <ul className="divide-y divide-line border-t border-b border-line">
                      {roundSummary.results.map((entry) => {
                        const isWinner =
                          roundSummary.winnerKeys.includes(entry.presenceKey) &&
                          entry.status === "finished";
                        return (
                          <li
                            key={entry.presenceKey}
                            className="flex items-center justify-between gap-3 py-2 text-sm"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="truncate font-medium text-fg">
                                {formatPlayerLabel(entry)}
                              </span>
                              {isWinner && (
                                <span className="font-mono text-[10px] font-bold uppercase text-live">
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
                              ) : roundSummary.game === "PIT_STOP" ? (
                                <span>
                                  {formatSeconds(entry.scoreMs)}
                                  {entry.rawElapsedMs !== null &&
                                    entry.scoreMs > entry.rawElapsedMs && (
                                      <span className="text-danger">
                                        {" "}
                                        (+
                                        {formatSeconds(
                                          entry.scoreMs - entry.rawElapsedMs,
                                        )}
                                        )
                                      </span>
                                    )}
                                </span>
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
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {roundSummary.localStatus === "finished" &&
                    roundSummary.localScoreMs !== null ? (
                      <>
                        <div>
                          <p className="text-xs font-medium text-muted">
                            Tu marca
                          </p>
                          <p className="mt-0.5 font-mono text-3xl font-extrabold tabular-nums text-fg sm:text-4xl">
                            {formatScore(
                              roundSummary.game,
                              roundSummary.localScoreMs,
                            )}
                          </p>
                        </div>

                        {roundSummary.game === "PIT_STOP" &&
                          roundSummary.localRawElapsedMs !== null && (
                            <PitBreakdown
                              baseMs={roundSummary.localRawElapsedMs}
                              finalMs={roundSummary.localScoreMs}
                            />
                          )}

                        {summaryFrenoFeedback && (
                          <p
                            className={`font-mono text-sm font-bold tabular-nums ${
                              summaryFrenoFeedback.tone === "live"
                                ? "text-live"
                                : summaryFrenoFeedback.tone === "danger"
                                  ? "text-danger"
                                  : "text-accent"
                            }`}
                          >
                            {summaryFrenoFeedback.text}
                          </p>
                        )}

                        {roundSummary.game === "FRENO" && (
                          <p className="font-mono text-xs tabular-nums text-muted">
                            Frenaste en {roundSummary.localRawElapsedMs ?? 0} ms
                            · Línea roja: {roundSummary.targetMs} ms
                          </p>
                        )}

                        {roundSummary.soloBestComparison && (
                          <p
                            className={`font-mono text-xs font-semibold tabular-nums ${
                              roundSummary.soloBestComparison.kind ===
                                "improved" ||
                              roundSummary.soloBestComparison.kind === "first"
                                ? "text-live"
                                : roundSummary.soloBestComparison.kind ===
                                    "matched"
                                  ? "text-accent"
                                  : "text-muted"
                            }`}
                          >
                            {roundSummary.soloBestComparison.kind === "first" &&
                              "¡Primera marca tuya de las últimas 24 h!"}
                            {roundSummary.soloBestComparison.kind ===
                              "improved" &&
                              `¡Mejoraste tu mejor marca de las últimas 24 h! (antes ${formatScore(roundSummary.game, roundSummary.soloBestComparison.previousBestMs)})`}
                            {roundSummary.soloBestComparison.kind ===
                              "matched" &&
                              `¡Igualaste tu mejor marca de las últimas 24 h! (${formatScore(roundSummary.game, roundSummary.soloBestComparison.previousBestMs)})`}
                            {roundSummary.soloBestComparison.kind ===
                              "behind" &&
                              `Tu mejor marca de las últimas 24 h sigue siendo ${formatScore(roundSummary.game, roundSummary.soloBestComparison.previousBestMs)}`}
                          </p>
                        )}
                      </>
                    ) : roundSummary.localStatus === "false_start" ? (
                      <div>
                        <p className="font-mono text-xl font-extrabold text-danger sm:text-2xl">
                          Salida en falso
                        </p>
                        <p className="mt-1 text-xs text-muted">
                          Soltaste antes de que se apaguen todas las luces.
                        </p>
                      </div>
                    ) : (
                      <div>
                        <p className="font-mono text-xl font-extrabold text-muted sm:text-2xl">
                          Sin marca registrada
                        </p>
                        <p className="mt-1 text-xs text-muted">
                          Se cerró la ventana de tiempo de esta ronda.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-1">
                  {saveStatus.state === "saving" && (
                    <p className="font-mono text-xs text-muted">
                      Guardando marca...
                    </p>
                  )}
                  {saveStatus.state === "saved" && (
                    <p className="font-mono text-xs tabular-nums text-live">
                      Marca guardada (
                      {formatScore(saveStatus.game, saveStatus.scoreMs)}
                      {saveStatus.wonRound ? " · ¡+1 victoria!" : ""}).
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
              </div>

              <RoomModeSelector
                roomMode={roomMode}
                compact
                ariaLabel="Cambiar minijuego para la próxima ronda"
                onSelect={handleSelectRoomMode}
              />

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onKeyDown={preventSpaceOnButton}
                  onClick={handlePlayAnotherRound}
                  className="min-h-[44px] cursor-pointer rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Otra ronda
                </button>
                <button
                  type="button"
                  onKeyDown={preventSpaceOnButton}
                  onClick={handleReturnToLobby}
                  className="min-h-[44px] cursor-pointer rounded-lg border border-line px-4 py-2.5 font-mono text-xs font-semibold text-fg transition-[transform,opacity,background-color] duration-150 hover:bg-surface-2 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Volver a la sala
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Lista plana de jugadores en sala */}
        <aside className="min-w-0 border-t border-line pt-4 lg:border-t-0 lg:border-l lg:border-line lg:pl-5 lg:pt-0">
          <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-fg">
              En la sala ({players.length})
            </h2>
            {isMultiplayer && roundPhase === "LOBBY" && (
              <span className="font-mono text-[11px] tabular-nums text-muted">
                {readyCount}/{players.length} listos
              </span>
            )}
          </div>

          {players.length === 0 ? (
            <p className="py-3 text-xs text-muted">
              Cargando jugadores conectados...
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {players.map((player) => {
                const isSelf = playerId === player.presenceKey;
                const liveResult =
                  roundPhase === "PLAYING" || roundPhase === "CLOSING"
                    ? roundResults.find(
                        (result) => result.presenceKey === player.presenceKey,
                      )
                    : null;

                return (
                  <li
                    key={player.presenceKey}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <p className="min-w-0 truncate text-sm font-medium text-fg">
                      {formatPlayerLabel(player)}
                      {isSelf && (
                        <span className="ml-1 font-mono text-[11px] text-muted">
                          (vos)
                        </span>
                      )}
                    </p>

                    {roundPhase === "PLAYING" || roundPhase === "CLOSING" ? (
                      liveResult ? (
                        <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-live">
                          {liveResult.status === "false_start"
                            ? "Falso"
                            : liveResult.status === "timeout"
                              ? "DNF"
                              : formatScore(
                                  liveResult.game,
                                  liveResult.scoreMs ?? 0,
                                )}
                        </span>
                      ) : (
                        <span className="shrink-0 font-mono text-[11px] text-muted">
                          Jugando...
                        </span>
                      )
                    ) : (
                      <span
                        className={`shrink-0 font-mono text-[11px] font-semibold ${
                          player.ready ? "text-live" : "text-muted"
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
        </aside>
      </div>
    </div>
  );
}
