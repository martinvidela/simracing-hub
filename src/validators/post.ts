import { z } from "zod";
import type { PostCategory } from "@/generated/prisma/client";
import { emptyToUndefined } from "@/validators/helpers";

export const POST_CATEGORIES = [
  "CLIP",
  "INCIDENTE",
  "SETUP",
  "MEME",
  "DEBATE",
] as const satisfies readonly PostCategory[];

export const POST_CATEGORY_LABELS: Record<PostCategory, string> = {
  CLIP: "Clip",
  INCIDENTE: "Incidente",
  SETUP: "Setup",
  MEME: "Meme",
  DEBATE: "Debate",
};

export const MAX_POST_AUDIO_BYTES = 2 * 1024 * 1024;
export const MIN_POST_AUDIO_SECONDS = 1;
export const MAX_POST_AUDIO_SECONDS = 20;

export const ALLOWED_AUDIO_MIME_TO_EXT = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
} as const;

export type AllowedAudioMime = keyof typeof ALLOWED_AUDIO_MIME_TO_EXT;

const ALLOWED_AUDIO_MIMES = [
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/x-m4a",
  "audio/mpeg",
  "audio/wav",
] as const satisfies readonly AllowedAudioMime[];

export function normalizeAudioMime(rawMime: string): AllowedAudioMime | null {
  const baseMime = rawMime.split(";")[0]?.trim().toLowerCase() ?? "";
  return ALLOWED_AUDIO_MIMES.find((mime) => mime === baseMime) ?? null;
}

export const postAudioFileSchema = z.object({
  size: z
    .number({
      error: "El tamaño del archivo de audio no es válido.",
    })
    .int()
    .min(1, "El archivo de audio está vacío.")
    .max(MAX_POST_AUDIO_BYTES, "El audio no puede pesar más de 5 MB."),
  mime: z.enum(ALLOWED_AUDIO_MIMES, {
    error: "Formato de audio no compatible. Usá WebM, OGG, M4A, MP3 o WAV.",
  }),
});

export const MAX_POST_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_POST_IMAGE_MB = Math.round(
  MAX_POST_IMAGE_BYTES / (1024 * 1024),
);

export const ALLOWED_POST_IMAGE_MIME_TO_EXT = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
} as const;

export type AllowedPostImageMime = keyof typeof ALLOWED_POST_IMAGE_MIME_TO_EXT;

const ALLOWED_POST_IMAGE_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const satisfies readonly AllowedPostImageMime[];

export function normalizePostImageMime(
  rawMime: string,
): AllowedPostImageMime | null {
  const baseMime = rawMime.split(";")[0]?.trim().toLowerCase() ?? "";
  return ALLOWED_POST_IMAGE_MIMES.find((mime) => mime === baseMime) ?? null;
}

export const postImageFileSchema = z.object({
  size: z
    .number({
      error: "El tamaño de la imagen no es válido.",
    })
    .int()
    .min(1, "La imagen está vacía.")
    .max(
      MAX_POST_IMAGE_BYTES,
      `La imagen no puede pesar más de ${MAX_POST_IMAGE_MB} MB.`,
    ),
  mime: z.enum(ALLOWED_POST_IMAGE_MIMES, {
    error: "Formato no compatible. Usá JPG, PNG, WEBP o GIF.",
  }),
});

function parseOptionalAudioDuration(value: unknown): unknown {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return undefined;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : value;
  }

  return value;
}

export function isSafeHttpUrl(value: string | null | undefined): value is string {
  if (!value) {
    return false;
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function parsePostCategory(value: unknown): PostCategory | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  return POST_CATEGORIES.find((category) => category === value);
}

function cleanPollOptions(value: unknown): unknown {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (!Array.isArray(value)) {
    return value;
  }

  const cleaned: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      return value;
    }
    const trimmed = item.trim();
    if (trimmed.length > 0) {
      cleaned.push(trimmed);
    }
  }

  return cleaned.length === 0 ? undefined : cleaned;
}

export const createPostSchema = z.object({
  title: z
    .string({
      error: "El título es obligatorio.",
    })
    .trim()
    .min(3, "El título debe tener al menos 3 caracteres.")
    .max(140, "El título no puede superar los 140 caracteres."),
  content: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .max(2000, "El contenido no puede superar los 2000 caracteres.")
      .optional(),
  ),
  category: z.enum(POST_CATEGORIES, {
    error: "Seleccioná una categoría válida.",
  }),
  mediaUrl: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .max(2048, "La URL de media es demasiado larga.")
      .refine(
        (value) => isSafeHttpUrl(value),
        "La URL debe ser válida y usar protocolo http:// o https://.",
      )
      .optional(),
  ),
  audioDurationSec: z.preprocess(
    parseOptionalAudioDuration,
    z
      .number({
        error: "La duración del audio debe ser numérica.",
      })
      .int("La duración del audio debe expresarse en segundos enteros.")
      .min(
        MIN_POST_AUDIO_SECONDS,
        "El audio debe durar al menos 1 segundo.",
      )
      .max(
        MAX_POST_AUDIO_SECONDS,
        "El audio no puede durar más de 20 segundos.",
      )
      .optional(),
  ),
  pollOptions: z.preprocess(
    cleanPollOptions,
    z
      .array(
        z
          .string()
          .min(1, "Cada opción debe tener al menos 1 carácter.")
          .max(80, "Cada opción no puede superar los 80 caracteres."),
      )
      .min(2, "La encuesta debe tener al menos 2 opciones.")
      .max(4, "La encuesta puede tener hasta 4 opciones.")
      .optional(),
  ),
});

export type CreatePostInput = z.infer<typeof createPostSchema>;
