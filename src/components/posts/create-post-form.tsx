"use client";

import {
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPost, type CreatePostActionState } from "@/actions/post";
import {
  ALLOWED_AUDIO_MIME_TO_EXT,
  MAX_POST_AUDIO_BYTES,
  MAX_POST_AUDIO_SECONDS,
  MIN_POST_AUDIO_SECONDS,
  normalizeAudioMime,
  POST_CATEGORIES,
  POST_CATEGORY_LABELS,
} from "@/validators/post";

const initialState: CreatePostActionState = {};
const MAX_POLL_OPTIONS = 4;
const MIN_POLL_OPTIONS = 2;

const RECORDER_MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/ogg",
  "audio/mp4",
] as const;

type AudioAttachment = {
  file: File;
  previewUrl: string;
  durationSec: number;
  durationKnown: boolean;
  label: string;
};

function pickRecorderMimeType(): string | undefined {
  if (
    typeof MediaRecorder === "undefined" ||
    typeof MediaRecorder.isTypeSupported !== "function"
  ) {
    return undefined;
  }
  return RECORDER_MIME_CANDIDATES.find((candidate) =>
    MediaRecorder.isTypeSupported(candidate),
  );
}

export function CreatePostForm() {
  const [state, formAction, isPending] = useActionState(
    createPost,
    initialState,
  );
  const [open, setOpen] = useState(false);
  const [pollOptions, setPollOptions] = useState<string[] | null>(null);
  const [handledResetToken, setHandledResetToken] = useState<string | undefined>(
    undefined,
  );
  const [dismissedState, setDismissedState] =
    useState<CreatePostActionState | null>(null);

  const [audioAttachment, setAudioAttachment] =
    useState<AudioAttachment | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedRecordingSec, setElapsedRecordingSec] = useState(0);
  const [isReadingAudioMeta, setIsReadingAudioMeta] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordingStartedAtRef = useRef<number>(0);
  const recordingTimerRef = useRef<number | null>(null);
  const autoStopTimerRef = useRef<number | null>(null);
  const metaCheckCleanupRef = useRef<(() => void) | null>(null);
  const unmountedRef = useRef(false);

  // Ajuste de estado durante el render: al publicar con éxito, plegar y limpiar extras.
  if (state.resetToken && state.resetToken !== handledResetToken) {
    setHandledResetToken(state.resetToken);
    setOpen(false);
    setPollOptions(null);
    setAudioAttachment(null);
    setAudioError(null);
    setIsRecording(false);
    setElapsedRecordingSec(0);
    setIsReadingAudioMeta(false);
  }

  const clearRecordingTimers = useCallback(() => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (autoStopTimerRef.current !== null) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
  }, []);

  const stopStreamTracks = useCallback(() => {
    const stream = mediaStreamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
  }, []);

  const stopActiveRecording = useCallback(() => {
    clearRecordingTimers();
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        stopStreamTracks();
      }
    } else {
      stopStreamTracks();
    }
    setIsRecording(false);
  }, [clearRecordingTimers, stopStreamTracks]);

  const previewUrl = audioAttachment?.previewUrl ?? null;
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      metaCheckCleanupRef.current?.();
      metaCheckCleanupRef.current = null;
      clearRecordingTimers();
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          // Ignorar errores si ya se detuvo al desmontar.
        }
      }
      mediaRecorderRef.current = null;
      stopStreamTracks();
    };
  }, [clearRecordingTimers, stopStreamTracks]);

  // Con error de validación el formulario queda abierto para no perder lo escrito.
  // Si el usuario lo cierra a mano, solo se reabre ante un nuevo envío con error.
  const showForm = open || (Boolean(state.error) && dismissedState !== state);

  function clearAudioAttachment() {
    metaCheckCleanupRef.current?.();
    metaCheckCleanupRef.current = null;
    setAudioAttachment(null);
    setAudioError(null);
    setIsReadingAudioMeta(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleClose() {
    stopActiveRecording();
    setOpen(false);
    setDismissedState(state);
  }

  function handleEnablePoll() {
    setPollOptions(["", ""]);
  }

  function handleRemovePoll() {
    setPollOptions(null);
  }

  function handleAddOption() {
    setPollOptions((prev) => {
      if (!prev || prev.length >= MAX_POLL_OPTIONS) {
        return prev;
      }
      return [...prev, ""];
    });
  }

  function handleRemoveOption(index: number) {
    setPollOptions((prev) => {
      if (!prev || prev.length <= MIN_POLL_OPTIONS) {
        return prev;
      }
      return prev.filter((_, i) => i !== index);
    });
  }

  function handleOptionChange(index: number, value: string) {
    setPollOptions((prev) => {
      if (!prev) {
        return prev;
      }
      return prev.map((item, i) => (i === index ? value : item));
    });
  }

  async function handleStartRecording() {
    setAudioError(null);

    if (
      typeof window === "undefined" ||
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setAudioError(
        "Este navegador no deja grabar audio. Igual podés subir un archivo.",
      );
      return;
    }

    metaCheckCleanupRef.current?.();
    metaCheckCleanupRef.current = null;
    setAudioAttachment(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setAudioError(
        "No pudimos acceder al micrófono. Revisá los permisos o subí un archivo.",
      );
      return;
    }

    if (unmountedRef.current) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      return;
    }

    const preferredMime = pickRecorderMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
    } catch {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      setAudioError(
        "No se pudo arrancar la grabación en este navegador. Probá subiendo un archivo.",
      );
      return;
    }

    mediaStreamRef.current = stream;
    mediaRecorderRef.current = recorder;

    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    recorder.onerror = () => {
      clearRecordingTimers();
      stopStreamTracks();
      mediaRecorderRef.current = null;
      if (!unmountedRef.current) {
        setIsRecording(false);
        setAudioError(
          "Falló la grabación de audio. Probá de nuevo o subí un archivo.",
        );
      }
    };

    recorder.onstop = () => {
      clearRecordingTimers();
      stopStreamTracks();
      mediaRecorderRef.current = null;

      if (unmountedRef.current) {
        return;
      }

      setIsRecording(false);

      const elapsedMs = Math.max(0, Date.now() - recordingStartedAtRef.current);
      if (chunks.length === 0 || elapsedMs < 500) {
        setAudioError("Grabá al menos 1 segundo para adjuntar el audio.");
        return;
      }

      const measuredSec = Math.min(
        MAX_POST_AUDIO_SECONDS,
        Math.max(MIN_POST_AUDIO_SECONDS, Math.round(elapsedMs / 1000)),
      );
      const rawMime = recorder.mimeType || preferredMime || "audio/webm";
      const cleanMime = normalizeAudioMime(rawMime) ?? "audio/webm";
      const ext = ALLOWED_AUDIO_MIME_TO_EXT[cleanMime];
      const blob = new Blob(chunks, { type: cleanMime });

      if (blob.size > MAX_POST_AUDIO_BYTES) {
        setAudioError(
          "La grabación pasó los 2 MB. Probá con un audio más corto.",
        );
        return;
      }

      const recordedFile = new File([blob], `nota-voz.${ext}`, {
        type: cleanMime,
      });

      setAudioAttachment({
        file: recordedFile,
        previewUrl: URL.createObjectURL(recordedFile),
        durationSec: measuredSec,
        durationKnown: true,
        label: "Grabación lista",
      });
    };

    recordingStartedAtRef.current = Date.now();
    setElapsedRecordingSec(0);
    setIsRecording(true);
    recorder.start(250);

    recordingTimerRef.current = window.setInterval(() => {
      const elapsedSec = Math.min(
        MAX_POST_AUDIO_SECONDS,
        Math.floor((Date.now() - recordingStartedAtRef.current) / 1000),
      );
      setElapsedRecordingSec(elapsedSec);
    }, 200);

    autoStopTimerRef.current = window.setTimeout(() => {
      setElapsedRecordingSec(MAX_POST_AUDIO_SECONDS);
      stopActiveRecording();
    }, MAX_POST_AUDIO_SECONDS * 1000);
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    metaCheckCleanupRef.current?.();
    metaCheckCleanupRef.current = null;
    setAudioError(null);
    setAudioAttachment(null);

    const file = event.target.files?.[0];
    if (!file) {
      setIsReadingAudioMeta(false);
      return;
    }

    if (file.size === 0) {
      setAudioError("El archivo elegido está vacío.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_POST_AUDIO_BYTES) {
      setAudioError("El archivo supera el límite de 2 MB.");
      event.target.value = "";
      return;
    }

    const normalizedMime = normalizeAudioMime(file.type);
    if (!normalizedMime) {
      setAudioError(
        "Formato no compatible. Usá WebM, OGG, M4A, MP3 o WAV.",
      );
      event.target.value = "";
      return;
    }

    setIsReadingAudioMeta(true);
    const probeUrl = URL.createObjectURL(file);
    const probeAudio = document.createElement("audio");
    probeAudio.preload = "metadata";

    let settled = false;
    const cleanupProbe = () => {
      probeAudio.removeEventListener("loadedmetadata", onLoadedMetadata);
      probeAudio.removeEventListener("error", onError);
      probeAudio.src = "";
      URL.revokeObjectURL(probeUrl);
    };

    const finishWithFallback = () => {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(fallbackTimer);
      cleanupProbe();
      metaCheckCleanupRef.current = null;
      if (unmountedRef.current) {
        return;
      }
      setIsReadingAudioMeta(false);
      setAudioAttachment({
        file,
        previewUrl: URL.createObjectURL(file),
        durationSec: 1,
        durationKnown: false,
        label: file.name,
      });
    };

    const onLoadedMetadata = () => {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(fallbackTimer);
      const rawDuration = probeAudio.duration;
      cleanupProbe();
      metaCheckCleanupRef.current = null;
      if (unmountedRef.current) {
        return;
      }
      setIsReadingAudioMeta(false);

      if (Number.isFinite(rawDuration)) {
        const rounded = Math.round(rawDuration);
        if (rounded < MIN_POST_AUDIO_SECONDS) {
          setAudioError("El audio tiene que durar al menos 1 segundo.");
          if (fileInputRef.current) {
            fileInputRef.current.value = "";
          }
          return;
        }
        if (rounded > MAX_POST_AUDIO_SECONDS) {
          setAudioError(
            "El audio pasa los 20 segundos. Recortalo o elegí otro.",
          );
          if (fileInputRef.current) {
            fileInputRef.current.value = "";
          }
          return;
        }

        setAudioAttachment({
          file,
          previewUrl: URL.createObjectURL(file),
          durationSec: rounded,
          durationKnown: true,
          label: file.name,
        });
        return;
      }

      setAudioAttachment({
        file,
        previewUrl: URL.createObjectURL(file),
        durationSec: 1,
        durationKnown: false,
        label: file.name,
      });
    };

    const onError = () => {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(fallbackTimer);
      cleanupProbe();
      metaCheckCleanupRef.current = null;
      if (unmountedRef.current) {
        return;
      }
      setIsReadingAudioMeta(false);
      setAudioError("No pudimos leer ese audio. Probá con otro archivo.");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    };

    const fallbackTimer = window.setTimeout(finishWithFallback, 2500);
    metaCheckCleanupRef.current = () => {
      settled = true;
      window.clearTimeout(fallbackTimer);
      cleanupProbe();
    };

    probeAudio.addEventListener("loadedmetadata", onLoadedMetadata);
    probeAudio.addEventListener("error", onError);
    probeAudio.src = probeUrl;
  }

  function handleFormAction(formData: FormData) {
    if (isRecording || isReadingAudioMeta) {
      return;
    }
    if (audioAttachment) {
      formData.set("audio", audioAttachment.file);
      formData.set("audioDurationSec", String(audioAttachment.durationSec));
    } else {
      formData.delete("audio");
      formData.delete("audioDurationSec");
    }
    formAction(formData);
  }

  const displayedAudioError = audioError ?? state.fieldErrors?.audio?.[0] ?? null;

  return (
    <section
      aria-label="Publicar en el feed"
      className="rounded-2xl border border-line bg-surface"
    >
      {!showForm && (
        <div className="p-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={false}
            aria-controls="create-post-panel"
            className="flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-xl border border-line bg-bg px-4 py-3 text-left text-sm text-muted transition-[transform,opacity,border-color,background-color] duration-150 hover:bg-surface-2 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
              className="shrink-0 text-accent"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            Publicar clip, incidente o setup...
          </button>

          {state.successMessage && !state.error && (
            <p role="status" className="mt-2 px-1 font-mono text-xs text-live">
              {state.successMessage}
            </p>
          )}
        </div>
      )}

      <div
        id="create-post-panel"
        hidden={!showForm}
        className="animate-enter p-4 sm:p-5"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-muted">
              Paddock Feed // New Entry
            </p>
            <h2 className="mt-0.5 text-base font-semibold text-fg">
              Publicar en el feed
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar formulario de publicación"
            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-line bg-surface-2 text-muted transition-[transform,opacity,background-color] duration-150 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:min-w-0 sm:h-8 sm:w-8 sm:rounded-lg"
          >
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <form
          key={state.resetToken ?? "initial"}
          action={handleFormAction}
          className="mt-4 space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="post-title"
                className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
              >
                Título <span className="text-accent">*</span>
              </label>
              <input
                id="post-title"
                name="title"
                type="text"
                required
                minLength={3}
                maxLength={140}
                placeholder="Ej: Vuelta rápida en Spa con Porsche 992 GT3 R"
                className="w-full rounded-xl border border-line bg-bg px-4 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
              {state.fieldErrors?.title?.[0] && (
                <p className="mt-1.5 text-xs text-danger">
                  {state.fieldErrors.title[0]}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="post-category"
                className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
              >
                Categoría <span className="text-accent">*</span>
              </label>
              <select
                id="post-category"
                name="category"
                defaultValue="CLIP"
                className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
              >
                {POST_CATEGORIES.map((category) => (
                  <option key={category} value={category} className="bg-bg">
                    {POST_CATEGORY_LABELS[category]}
                  </option>
                ))}
              </select>
              {state.fieldErrors?.category?.[0] && (
                <p className="mt-1.5 text-xs text-danger">
                  {state.fieldErrors.category[0]}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="post-media-url"
              className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
            >
              Link de clip o captura{" "}
              <span className="font-sans text-[11px] normal-case text-muted">
                (opcional, http:// o https://)
              </span>
            </label>
            <input
              id="post-media-url"
              name="mediaUrl"
              type="text"
              inputMode="url"
              maxLength={2048}
              placeholder="https://clips.twitch.tv/..."
              className="w-full rounded-xl border border-line bg-bg px-4 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
            {state.fieldErrors?.mediaUrl?.[0] && (
              <p className="mt-1.5 text-xs text-danger">
                {state.fieldErrors.mediaUrl[0]}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="post-content"
              className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
            >
              Descripción o contexto{" "}
              <span className="font-sans text-[11px] normal-case text-muted">
                (opcional, máx. 2000 caracteres)
              </span>
            </label>
            <textarea
              id="post-content"
              name="content"
              rows={3}
              maxLength={2000}
              placeholder="Contá la maniobra, detalles del setup o abrí debate..."
              className="w-full resize-y rounded-xl border border-line bg-bg px-4 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
            {state.fieldErrors?.content?.[0] && (
              <p className="mt-1.5 text-xs text-danger">
                {state.fieldErrors.content[0]}
              </p>
            )}
          </div>

          {/* Audio corto opcional (hasta 20 s, máx. 2 MB) */}
          <div className="space-y-2.5 border-t border-line pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-fg">
                Audio corto{" "}
                <span className="text-muted">(opcional, hasta 20 s · máx. 2 MB)</span>
              </span>

              {isRecording && (
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums text-danger">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-danger" />
                  {elapsedRecordingSec} s / {MAX_POST_AUDIO_SECONDS} s
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!isRecording ? (
                <button
                  type="button"
                  onClick={() => void handleStartRecording()}
                  disabled={isPending || isReadingAudioMeta}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-xs font-semibold text-fg transition-[transform,opacity,background-color] duration-150 hover:bg-bg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
                >
                  Grabar audio
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopActiveRecording}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-danger/60 bg-danger/15 px-3.5 py-2 text-xs font-semibold text-danger transition-[transform,opacity,background-color] duration-150 hover:bg-danger/25 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
                >
                  Frenar grabación
                </button>
              )}

              <label className="inline-flex min-h-[44px] cursor-pointer items-center rounded-xl border border-line bg-bg px-3.5 py-2 text-xs font-medium text-muted transition-[transform,opacity,color,background-color] duration-150 hover:bg-surface-2 hover:text-fg active:scale-[0.98] focus-within:ring-2 focus-within:ring-accent sm:min-h-0">
                <span>
                  {isReadingAudioMeta ? "Leyendo audio..." : "Subir archivo"}
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  disabled={isRecording || isPending}
                  accept="audio/webm,audio/ogg,audio/mp4,audio/mpeg,audio/wav,audio/x-m4a,.webm,.ogg,.m4a,.mp3,.wav"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            {audioAttachment && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate text-muted">
                    {audioAttachment.label}
                  </span>
                  <button
                    type="button"
                    onClick={clearAudioAttachment}
                    className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center rounded-md px-2 py-1 text-xs font-medium text-muted transition-[transform,opacity,color] duration-150 hover:text-danger active:scale-[0.98] sm:min-h-0"
                  >
                    Quitar audio
                  </button>
                </div>

                <div className="flex min-w-0 items-center gap-2.5">
                  <audio
                    controls
                    preload="metadata"
                    src={audioAttachment.previewUrl}
                    className="h-10 min-w-0 flex-1"
                  />
                  {audioAttachment.durationKnown && (
                    <span className="shrink-0 font-mono text-xs tabular-nums text-muted">
                      {`${audioAttachment.durationSec}s`}
                    </span>
                  )}
                </div>
              </div>
            )}

            {displayedAudioError && (
              <p role="alert" className="text-xs text-danger">
                {displayedAudioError}
              </p>
            )}
          </div>

          {pollOptions === null ? (
            <div>
              <button
                type="button"
                onClick={handleEnablePoll}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface-2 px-3.5 py-2 font-mono text-xs font-semibold text-fg transition-[transform,opacity,background-color] duration-150 hover:bg-surface active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
              >
                + Agregar encuesta
              </button>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-line bg-surface-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
                  Encuesta opcional (2 a 4 opciones)
                </p>
                <button
                  type="button"
                  onClick={handleRemovePoll}
                  className="font-mono text-xs text-muted transition hover:text-danger"
                >
                  Quitar encuesta
                </button>
              </div>

              <div className="space-y-2">
                {pollOptions.map((optionValue, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <input
                      name="pollOptions"
                      type="text"
                      maxLength={80}
                      value={optionValue}
                      onChange={(event) =>
                        handleOptionChange(index, event.target.value)
                      }
                      placeholder={`Opción ${index + 1}`}
                      aria-label={`Opción ${index + 1} de la encuesta`}
                      className="w-full rounded-xl border border-line bg-bg px-3.5 py-2 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
                    />

                    {pollOptions.length > MIN_POLL_OPTIONS && (
                      <button
                        type="button"
                        onClick={() => handleRemoveOption(index)}
                        aria-label={`Quitar opción ${index + 1}`}
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line bg-bg font-mono text-xs text-muted transition-[transform,opacity,border-color] duration-150 hover:border-danger/60 hover:text-danger active:scale-[0.98] sm:min-h-0 sm:min-w-0 sm:h-9 sm:w-9 sm:rounded-lg"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {state.fieldErrors?.pollOptions?.[0] && (
                <p className="text-xs text-danger">
                  {state.fieldErrors.pollOptions[0]}
                </p>
              )}

              {pollOptions.length < MAX_POLL_OPTIONS && (
                <button
                  type="button"
                  onClick={handleAddOption}
                  className="inline-flex min-h-[44px] cursor-pointer items-center rounded-xl border border-line bg-bg px-3.5 py-1.5 font-mono text-xs font-semibold text-fg transition-[transform,opacity,background-color] duration-150 hover:bg-surface active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:rounded-lg sm:px-3"
                >
                  + Agregar opción
                </button>
              )}
            </div>
          )}

          {state.error && (
            <div
              role="alert"
              className="rounded-xl border border-danger/50 bg-danger/10 px-4 py-3 text-sm text-danger"
            >
              {state.error}
            </div>
          )}

          {state.successMessage && !state.error && (
            <div
              role="status"
              className="rounded-xl border border-accent bg-accent-soft px-4 py-3 text-sm text-fg"
            >
              {state.successMessage}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isPending || isRecording || isReadingAudioMeta}
              className="min-h-[44px] w-full cursor-pointer rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {isPending
                ? "Publicando..."
                : isRecording
                  ? "Frená el audio para publicar"
                  : "Publicar post"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
