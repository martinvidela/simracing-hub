"use client";

import {
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPost, type CreatePostActionState } from "@/actions/post";
import { PostAudioPlayer } from "@/components/posts/post-audio-player";
import {
  ALLOWED_AUDIO_MIME_TO_EXT,
  MAX_POST_AUDIO_BYTES,
  MAX_POST_AUDIO_SECONDS,
  MAX_POST_IMAGE_BYTES,
  MAX_POST_IMAGE_MB,
  MIN_POST_AUDIO_SECONDS,
  normalizeAudioMime,
  normalizePostImageMime,
  POST_CATEGORIES,
  POST_CATEGORY_LABELS,
} from "@/validators/post";

const initialState: CreatePostActionState = {};
const MAX_POLL_OPTIONS = 4;
const MIN_POLL_OPTIONS = 2;
type PostCategoryValue = (typeof POST_CATEGORIES)[number];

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

type ImageAttachment = {
  file: File;
  previewUrl: string;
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

function hasTwitchOrClipLink(url: string): boolean {
  const normalized = url.toLowerCase();
  return normalized.includes("twitch.tv") || normalized.includes("clip");
}

function inferAutoCategory({
  mediaUrl,
  hasPoll,
  hasImage,
}: {
  mediaUrl: string;
  hasPoll: boolean;
  hasImage: boolean;
}): PostCategoryValue | null {
  if (hasTwitchOrClipLink(mediaUrl)) {
    return "CLIP";
  }
  if (hasPoll) {
    return "DEBATE";
  }
  if (hasImage) {
    return "MEME";
  }
  return null;
}

export function CreatePostForm() {
  const [state, formAction, isPending] = useActionState(
    createPost,
    initialState,
  );
  const [open, setOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] =
    useState<PostCategoryValue | null>(null);
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [categoryClientError, setCategoryClientError] = useState<string | null>(
    null,
  );
  const [mediaUrlValue, setMediaUrlValue] = useState("");
  const [pollOptions, setPollOptions] = useState<string[] | null>(null);
  const [handledResetToken, setHandledResetToken] = useState<string | undefined>(
    undefined,
  );
  const [dismissedState, setDismissedState] =
    useState<CreatePostActionState | null>(null);

  const [audioAttachment, setAudioAttachment] =
    useState<AudioAttachment | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [imageAttachment, setImageAttachment] =
    useState<ImageAttachment | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedRecordingSec, setElapsedRecordingSec] = useState(0);
  const [isReadingAudioMeta, setIsReadingAudioMeta] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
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
    setSelectedCategory(null);
    setCategoryTouched(false);
    setCategoryClientError(null);
    setMediaUrlValue("");
    setPollOptions(null);
    setAudioAttachment(null);
    setAudioError(null);
    setImageAttachment(null);
    setImageError(null);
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

  const imagePreviewUrl = imageAttachment?.previewUrl ?? null;
  useEffect(() => {
    return () => {
      if (imagePreviewUrl) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl]);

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

  function syncAutoCategory({
    mediaUrl = mediaUrlValue,
    hasPoll = pollOptions !== null,
    hasImage = imageAttachment !== null,
  }: {
    mediaUrl?: string;
    hasPoll?: boolean;
    hasImage?: boolean;
  }) {
    if (categoryTouched) {
      return;
    }

    const nextCategory = inferAutoCategory({ mediaUrl, hasPoll, hasImage });
    setSelectedCategory(nextCategory);
    if (nextCategory) {
      setCategoryClientError(null);
    }
  }

  function clearImageAttachment() {
    setImageAttachment(null);
    setImageError(null);
    if (imageInputRef.current) {
      imageInputRef.current.value = "";
    }
    syncAutoCategory({ hasImage: false });
  }

  function attachImageFile(file: File) {
    setImageError(null);

    if (file.size === 0) {
      setImageError("La imagen elegida está vacía.");
      if (imageInputRef.current) {
        imageInputRef.current.value = "";
      }
      return;
    }

    if (file.size > MAX_POST_IMAGE_BYTES) {
      setImageError(`La imagen supera el límite de ${MAX_POST_IMAGE_MB} MB.`);
      if (imageInputRef.current) {
        imageInputRef.current.value = "";
      }
      return;
    }

    const normalizedMime = normalizePostImageMime(file.type);
    if (!normalizedMime) {
      setImageError("Formato no compatible. Usá JPG, PNG, WEBP o GIF.");
      if (imageInputRef.current) {
        imageInputRef.current.value = "";
      }
      return;
    }

    setImageAttachment({
      file,
      previewUrl: URL.createObjectURL(file),
      label: file.name || "Imagen pegada",
    });
    syncAutoCategory({ hasImage: true });
  }

  function handleImageFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    attachImageFile(file);
  }

  function handleFormPaste(event: React.ClipboardEvent<HTMLFormElement>) {
    const items = event.clipboardData?.items;
    let imageFile: File | null = null;

    if (items) {
      for (const item of Array.from(items)) {
        if (item.kind === "file" && item.type.startsWith("image/")) {
          imageFile = item.getAsFile();
          if (imageFile) {
            break;
          }
        }
      }
    }

    if (!imageFile && event.clipboardData?.files) {
      for (const file of Array.from(event.clipboardData.files)) {
        if (file.type.startsWith("image/")) {
          imageFile = file;
          break;
        }
      }
    }

    if (!imageFile) {
      return;
    }

    event.preventDefault();
    attachImageFile(imageFile);
  }

  function handleClose() {
    stopActiveRecording();
    setOpen(false);
    setDismissedState(state);
    setSelectedCategory(null);
    setCategoryTouched(false);
    setCategoryClientError(null);
  }

  function handleMediaUrlChange(nextValue: string) {
    setMediaUrlValue(nextValue);
    syncAutoCategory({ mediaUrl: nextValue });
  }

  function handleSelectCategory(category: PostCategoryValue) {
    setSelectedCategory(category);
    setCategoryTouched(true);
    setCategoryClientError(null);
  }

  function handleEnablePoll() {
    setPollOptions(["", ""]);
    syncAutoCategory({ hasPoll: true });
  }

  function handleRemovePoll() {
    setPollOptions(null);
    syncAutoCategory({ hasPoll: false });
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
          "La grabación pasó los 5 MB. Probá con un audio más corto.",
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
      setAudioError("El archivo supera el límite de 5 MB.");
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

  function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (isRecording || isReadingAudioMeta) {
      event.preventDefault();
      return;
    }

    if (!selectedCategory) {
      event.preventDefault();
      setCategoryClientError("Elegí una categoría antes de publicar");
      return;
    }

    setCategoryClientError(null);
  }

  function handleFormAction(formData: FormData) {
    if (isRecording || isReadingAudioMeta) {
      return;
    }
    if (!selectedCategory) {
      setCategoryClientError("Elegí una categoría antes de publicar");
      return;
    }
    if (imageAttachment) {
      formData.set("image", imageAttachment.file);
    } else {
      formData.delete("image");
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

  const displayedCategoryError =
    categoryClientError ?? state.fieldErrors?.category?.[0] ?? null;
  const displayedAudioError = audioError ?? state.fieldErrors?.audio?.[0] ?? null;
  const displayedImageError = imageError ?? state.fieldErrors?.image?.[0] ?? null;

  return (
    <section
      aria-label="Publicar en el feed"
      className="rounded-xl border border-line bg-surface"
    >
      {!showForm && (
        <div className="p-2.5 sm:p-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={false}
            aria-controls="create-post-panel"
            className="flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-lg border border-line bg-bg px-3.5 py-2.5 text-left text-sm text-muted transition-[transform,opacity,border-color,background-color] duration-150 hover:bg-surface-2 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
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
            <p role="status" className="mt-2 px-1 text-xs text-live">
              {state.successMessage}
            </p>
          )}
        </div>
      )}

      <div
        id="create-post-panel"
        hidden={!showForm}
        className="animate-enter max-h-[90dvh] overflow-y-auto p-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-5 sm:pb-5"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
          <h2 className="text-base font-bold tracking-tight text-fg">
            Nuevo post
          </h2>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar formulario de publicación"
            className="-mr-2 inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition-[transform,opacity,color,background-color] duration-150 hover:bg-surface-2 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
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
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <form
          key={state.resetToken ?? "initial"}
          action={handleFormAction}
          onSubmit={handleFormSubmit}
          onPaste={handleFormPaste}
          className="mt-4 space-y-4"
        >
          <input
            type="hidden"
            name="category"
            value={selectedCategory ?? ""}
          />

          <div>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs font-medium text-muted">
                Categoría
              </span>
              {displayedCategoryError && (
                <span role="alert" className="text-xs font-medium text-danger">
                  {displayedCategoryError}
                </span>
              )}
            </div>
            <div
              role="group"
              aria-label="Categoría del post"
              className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:gap-2"
            >
              {POST_CATEGORIES.map((category) => {
                const isSelected = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectCategory(category)}
                    className={`inline-flex min-h-[38px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-[transform,opacity,color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:px-3.5 ${
                      isSelected
                        ? "bg-accent text-on-accent"
                        : "bg-surface-2 text-muted hover:text-fg"
                    }`}
                  >
                    {POST_CATEGORY_LABELS[category]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="post-title"
              className="mb-1.5 block text-xs font-medium text-fg"
            >
              Título
            </label>
            <input
              id="post-title"
              name="title"
              type="text"
              required
              minLength={3}
              maxLength={140}
              placeholder="¿Qué pasó en pista?"
              className="min-h-[44px] w-full rounded-lg border border-line bg-bg px-3.5 py-2 text-base text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
            />
            {state.fieldErrors?.title?.[0] && (
              <p className="mt-1.5 text-xs text-danger">
                {state.fieldErrors.title[0]}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="post-content"
              className="mb-1.5 block text-xs font-medium text-fg"
            >
              Descripción
            </label>
            <textarea
              id="post-content"
              name="content"
              rows={3}
              maxLength={2000}
              placeholder="Contá el contexto, tirá el setup o abrí debate... (opcional)"
              className="w-full resize-y rounded-lg border border-line bg-bg px-3.5 py-2.5 text-base text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
            />
            {state.fieldErrors?.content?.[0] && (
              <p className="mt-1.5 text-xs text-danger">
                {state.fieldErrors.content[0]}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="post-media-url"
              className="mb-1.5 block text-xs font-medium text-fg"
            >
              Link de clip o captura
            </label>
            <input
              id="post-media-url"
              name="mediaUrl"
              type="text"
              inputMode="url"
              maxLength={2048}
              value={mediaUrlValue}
              onChange={(event) => handleMediaUrlChange(event.target.value)}
              placeholder="https://clips.twitch.tv/... (opcional)"
              className="min-h-[44px] w-full rounded-lg border border-line bg-bg px-3.5 py-2 text-base text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
            />
            {state.fieldErrors?.mediaUrl?.[0] && (
              <p className="mt-1.5 text-xs text-danger">
                {state.fieldErrors.mediaUrl[0]}
              </p>
            )}
          </div>

          {/* Barra compacta de adjuntos (audio + encuesta) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {!isRecording ? (
                <button
                  type="button"
                  onClick={() => void handleStartRecording()}
                  disabled={isPending || isReadingAudioMeta}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-xs font-medium text-fg transition-[transform,opacity,background-color] duration-150 hover:bg-surface-2 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
                >
                  Grabar audio
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopActiveRecording}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-danger/60 bg-danger/15 px-3 py-2 text-xs font-semibold text-danger transition-[transform,opacity,background-color] duration-150 hover:bg-danger/25 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
                >
                  Frenar grabación
                </button>
              )}

              <label className="inline-flex min-h-[44px] cursor-pointer items-center rounded-lg border border-line bg-bg px-3 py-2 text-xs font-medium text-muted transition-[transform,opacity,color,background-color] duration-150 hover:bg-surface-2 hover:text-fg active:scale-[0.98] focus-within:ring-2 focus-within:ring-accent sm:min-h-0">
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

              <input
                ref={imageInputRef}
                type="file"
                disabled={isPending}
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleImageFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={isPending}
                onClick={() => imageInputRef.current?.click()}
                className={`inline-flex min-h-[40px] cursor-pointer items-center rounded-lg border px-3 py-1.5 text-xs font-medium transition-[transform,opacity,color,background-color,border-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:py-2 ${
                  imageAttachment
                    ? "border-accent/60 bg-accent-soft text-fg"
                    : "border-line bg-bg text-muted hover:bg-surface-2 hover:text-fg"
                }`}
              >
                Imagen
              </button>

              <button
                type="button"
                aria-expanded={pollOptions !== null}
                onClick={
                  pollOptions === null ? handleEnablePoll : handleRemovePoll
                }
                className={`inline-flex min-h-[44px] cursor-pointer items-center rounded-lg border px-3 py-2 text-xs font-medium transition-[transform,opacity,color,background-color,border-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 ${
                  pollOptions !== null
                    ? "border-accent/60 bg-accent-soft text-fg"
                    : "border-line bg-bg text-muted hover:bg-surface-2 hover:text-fg"
                }`}
              >
                Encuesta
              </button>

              {isRecording && (
                <span className="ml-auto inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums text-danger">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-danger motion-reduce:animate-none" />
                  {elapsedRecordingSec} s / {MAX_POST_AUDIO_SECONDS} s
                </span>
              )}
            </div>

            <p className="text-[11px] text-muted">
              Imagen hasta {MAX_POST_IMAGE_MB} MB · Audio hasta{" "}
              {MAX_POST_AUDIO_SECONDS}s
            </p>

            {imageAttachment && (
              <div className="space-y-1.5 border-t border-line pt-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate text-muted">
                    {imageAttachment.label}
                  </span>
                  <button
                    type="button"
                    onClick={clearImageAttachment}
                    aria-label="Quitar imagen"
                    title="Quitar imagen"
                    className="inline-flex min-h-[40px] min-w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-sm text-muted transition-[transform,opacity,color,background-color] duration-150 hover:bg-surface-2 hover:text-danger active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:min-w-0 sm:h-7 sm:w-7"
                  >
                    ×
                  </button>
                </div>

                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageAttachment.previewUrl}
                  alt="Vista previa de imagen adjunta"
                  className="max-h-48 w-auto max-w-full rounded-lg border border-line object-contain"
                />
              </div>
            )}

            {displayedImageError && (
              <p role="alert" className="text-xs text-danger">
                {displayedImageError}
              </p>
            )}

            {audioAttachment && (
              <div className="space-y-1.5 border-t border-line pt-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate text-muted">
                    {audioAttachment.label}
                  </span>
                  <button
                    type="button"
                    onClick={clearAudioAttachment}
                    className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center rounded-lg px-2 py-1 text-xs font-medium text-muted transition-[transform,opacity,color] duration-150 hover:text-danger active:scale-[0.98] sm:min-h-0"
                  >
                    Quitar audio
                  </button>
                </div>

                <PostAudioPlayer
                  key={audioAttachment.previewUrl}
                  audioUrl={audioAttachment.previewUrl}
                  audioDurationSec={
                    audioAttachment.durationKnown
                      ? audioAttachment.durationSec
                      : null
                  }
                  allowBlobUrl
                  className="mt-0"
                />
              </div>
            )}

            {displayedAudioError && (
              <p role="alert" className="text-xs text-danger">
                {displayedAudioError}
              </p>
            )}
          </div>

          {pollOptions !== null && (
            <div className="space-y-2.5 border-t border-line pt-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-fg">
                  Encuesta (2 a 4 opciones)
                </p>
                <button
                  type="button"
                  onClick={handleRemovePoll}
                  className="inline-flex min-h-[44px] cursor-pointer items-center px-1 text-xs text-muted transition-colors hover:text-danger sm:min-h-0"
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
                      className="min-h-[44px] w-full rounded-lg border border-line bg-bg px-3.5 py-2 text-base text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40 sm:min-h-0 sm:text-sm"
                    />

                    {pollOptions.length > MIN_POLL_OPTIONS && (
                      <button
                        type="button"
                        onClick={() => handleRemoveOption(index)}
                        aria-label={`Quitar opción ${index + 1}`}
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-sm text-muted transition-[transform,opacity,color,background-color] duration-150 hover:bg-surface-2 hover:text-danger active:scale-[0.98] sm:min-h-0 sm:min-w-0 sm:h-9 sm:w-9"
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
                  className="inline-flex min-h-[44px] cursor-pointer items-center rounded-lg border border-line bg-bg px-3 py-1.5 text-xs font-medium text-fg transition-[transform,opacity,background-color] duration-150 hover:bg-surface-2 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
                >
                  + Agregar opción
                </button>
              )}
            </div>
          )}

          {state.error && (
            <div
              role="alert"
              className="rounded-lg border border-danger/50 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
            >
              {state.error}
            </div>
          )}

          {state.successMessage && !state.error && (
            <div
              role="status"
              className="rounded-lg border border-accent bg-accent-soft px-3.5 py-2.5 text-sm text-fg"
            >
              {state.successMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
            <button
              type="button"
              onClick={handleClose}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg px-3.5 py-2 text-sm font-medium text-muted transition-[transform,opacity,color] duration-150 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending || isRecording || isReadingAudioMeta}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending
                ? "Publicando..."
                : isRecording
                  ? "Frená el audio para publicar"
                  : "Publicar"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
