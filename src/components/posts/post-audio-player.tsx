"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { isSafeHttpUrl } from "@/validators/post";

const AUDIO_PLAY_EVENT = "simuhub:audio-play";
const PLAYBACK_RATES = [1, 1.5, 2] as const;
type PlaybackRate = (typeof PLAYBACK_RATES)[number];

interface PostAudioPlayerProps {
  audioUrl: string | null;
  audioDurationSec: number | null;
  allowBlobUrl?: boolean;
  className?: string;
}

function isSafeAudioSrc(
  url: string | null,
  allowBlobUrl: boolean,
): url is string {
  if (!url) {
    return false;
  }

  if (allowBlobUrl && url.startsWith("blob:")) {
    return true;
  }

  return isSafeHttpUrl(url);
}

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "0:00";
  }

  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function PostAudioPlayer({
  audioUrl,
  audioDurationSec,
  allowBlobUrl = false,
  className = "mt-3",
}: PostAudioPlayerProps) {
  const safeSrc = isSafeAudioSrc(audioUrl, allowBlobUrl) ? audioUrl : null;
  const playerId = useId();
  const audioRef = useRef<HTMLAudioElement>(null);

  const [trackedSrc, setTrackedSrc] = useState<string | null>(safeSrc);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [resolvedDuration, setResolvedDuration] = useState<number | null>(null);
  const [playbackRate, setPlaybackRate] = useState<PlaybackRate>(1);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);

  // Reinicio de estado al cambiar de fuente (ej. nueva grabación en el compositor).
  if (safeSrc !== trackedSrc) {
    setTrackedSrc(safeSrc);
    setIsPlaying(false);
    setCurrentTime(0);
    setResolvedDuration(null);
    setIsLoading(false);
    setHasError(false);
  }

  useEffect(() => {
    if (!isPlaying) {
      return;
    }

    let frameId = 0;

    const tick = () => {
      const audio = audioRef.current;
      if (!audio) {
        return;
      }

      if (Number.isFinite(audio.currentTime)) {
        setCurrentTime(audio.currentTime);
      }

      if (!audio.paused && !audio.ended) {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    frameId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [isPlaying]);

  useEffect(() => {
    const handleOtherAudioPlay = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      if (customEvent.detail === playerId) {
        return;
      }

      const audio = audioRef.current;
      if (audio && !audio.paused) {
        audio.pause();
      }
      setIsPlaying(false);
      setIsLoading(false);
    };

    window.addEventListener(AUDIO_PLAY_EVENT, handleOtherAudioPlay);
    return () => {
      window.removeEventListener(AUDIO_PLAY_EVENT, handleOtherAudioPlay);
    };
  }, [playerId]);

  if (!safeSrc) {
    return null;
  }

  const fallbackDuration =
    typeof audioDurationSec === "number" &&
    Number.isFinite(audioDurationSec) &&
    audioDurationSec > 0
      ? audioDurationSec
      : 0;

  const effectiveDuration =
    resolvedDuration !== null &&
    Number.isFinite(resolvedDuration) &&
    resolvedDuration > 0
      ? resolvedDuration
      : fallbackDuration;

  const canSeek = effectiveDuration > 0;
  const clampedCurrentTime = canSeek
    ? Math.min(currentTime, effectiveDuration)
    : currentTime;
  const progressPercent = canSeek
    ? Math.min(100, Math.max(0, (clampedCurrentTime / effectiveDuration) * 100))
    : 0;

  const hasProgressed = isPlaying || clampedCurrentTime > 0;
  const totalTimeLabel = formatAudioTime(Math.round(effectiveDuration));
  const timeDisplay = hasProgressed
    ? `${formatAudioTime(clampedCurrentTime)} / ${totalTimeLabel}`
    : totalTimeLabel;

  function syncAudioDuration(audio: HTMLAudioElement) {
    const duration = audio.duration;
    if (Number.isFinite(duration) && duration > 0) {
      setResolvedDuration(duration);
    }
  }

  async function startPlayback(audio: HTMLAudioElement) {
    setHasError(false);
    setIsLoading(true);

    window.dispatchEvent(
      new CustomEvent<string>(AUDIO_PLAY_EVENT, { detail: playerId }),
    );

    try {
      if (audio.ended || (canSeek && audio.currentTime >= effectiveDuration)) {
        audio.currentTime = 0;
        setCurrentTime(0);
      }
      audio.playbackRate = playbackRate;
      await audio.play();
      setIsLoading(false);
      setIsPlaying(true);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setIsLoading(false);
        setIsPlaying(false);
        return;
      }
      setIsLoading(false);
      setIsPlaying(false);
      setHasError(true);
    }
  }

  function handleTogglePlay() {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      setIsLoading(false);
      return;
    }

    void startPlayback(audio);
  }

  function handleRetry() {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    setHasError(false);
    setCurrentTime(0);
    audio.load();
    void startPlayback(audio);
  }

  function handleSeek(event: ChangeEvent<HTMLInputElement>) {
    const audio = audioRef.current;
    if (!audio || !canSeek) {
      return;
    }

    const nextTime = Number(event.target.value);
    if (!Number.isFinite(nextTime)) {
      return;
    }

    const clamped = Math.min(effectiveDuration, Math.max(0, nextTime));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }

  function handleCyclePlaybackRate() {
    const currentIndex = PLAYBACK_RATES.indexOf(playbackRate);
    const nextRate =
      PLAYBACK_RATES[(currentIndex + 1) % PLAYBACK_RATES.length] ?? 1;
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  }

  return (
    <div
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      className={`relative z-10 flex w-full max-w-md min-w-0 items-center gap-2.5 py-1 sm:gap-3 sm:py-1.5 ${className}`}
    >
      <audio
        ref={audioRef}
        src={safeSrc}
        preload="metadata"
        className="hidden"
        onLoadedMetadata={(event) => syncAudioDuration(event.currentTarget)}
        onDurationChange={(event) => syncAudioDuration(event.currentTarget)}
        onTimeUpdate={(event) => {
          const audio = event.currentTarget;
          if (Number.isFinite(audio.currentTime)) {
            setCurrentTime(audio.currentTime);
          }
          syncAudioDuration(audio);
        }}
        onWaiting={() => {
          if (isPlaying) {
            setIsLoading(true);
          }
        }}
        onCanPlay={() => setIsLoading(false)}
        onPlaying={() => {
          setIsLoading(false);
          setIsPlaying(true);
        }}
        onPause={() => {
          setIsLoading(false);
          setIsPlaying(false);
        }}
        onEnded={(event) => {
          const audio = event.currentTarget;
          setIsPlaying(false);
          setIsLoading(false);
          audio.currentTime = 0;
          setCurrentTime(0);
        }}
        onError={() => {
          setIsPlaying(false);
          setIsLoading(false);
          setHasError(true);
        }}
      />

      {hasError ? (
        <div className="flex min-h-[44px] w-full items-center justify-between gap-2 text-xs text-danger sm:min-h-10">
          <span className="truncate">No se pudo reproducir el audio.</span>
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center px-1.5 font-medium text-fg underline underline-offset-4 transition-colors hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
          >
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={isPlaying ? "Pausar audio" : "Reproducir audio"}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-accent text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.96] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            {isLoading ? (
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                aria-hidden="true"
                focusable="false"
                className="animate-spin motion-reduce:animate-none"
              >
                <path d="M21 12a9 9 0 1 1-6.219-8.56" />
              </svg>
            ) : isPlaying ? (
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="currentColor"
                aria-hidden="true"
                focusable="false"
              >
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="currentColor"
                aria-hidden="true"
                focusable="false"
                className="translate-x-[1px]"
              >
                <path d="M7 5.5v13a1 1 0 0 0 1.54.84l10-6.5a1 1 0 0 0 0-1.68l-10-6.5A1 1 0 0 0 7 5.5Z" />
              </svg>
            )}
          </button>

          <div className="relative flex h-10 min-w-0 flex-1 items-center">
            <input
              type="range"
              min={0}
              max={canSeek ? effectiveDuration : 1}
              step="any"
              value={canSeek ? clampedCurrentTime : 0}
              disabled={!canSeek}
              onChange={handleSeek}
              aria-label="Posición del audio"
              aria-valuetext={timeDisplay}
              className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
            />
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2 peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-bg">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-75 motion-reduce:transition-none"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            {canSeek && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent transition-[left,transform] duration-75 motion-reduce:transition-none"
                style={{ left: `${progressPercent}%` }}
              />
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="font-mono text-xs tabular-nums text-muted">
              {timeDisplay}
            </span>

            <button
              type="button"
              onClick={handleCyclePlaybackRate}
              aria-label={`Velocidad de reproducción ${playbackRate}x`}
              className="inline-flex min-h-[40px] min-w-[2.25rem] cursor-pointer items-center justify-center rounded-md px-1 font-mono text-xs font-medium tabular-nums text-muted transition-colors hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-8"
            >
              {`${playbackRate}x`}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
