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
