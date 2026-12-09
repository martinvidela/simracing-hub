import { z } from "zod";
import { emptyToUndefined } from "@/validators/helpers";

export const MAX_PROFILE_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_PROFILE_IMAGE_MB = Math.round(
  MAX_PROFILE_IMAGE_BYTES / (1024 * 1024),
);

export const ALLOWED_PROFILE_IMAGE_MIME_TO_EXT = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
} as const;

export type AllowedProfileImageMime =
  keyof typeof ALLOWED_PROFILE_IMAGE_MIME_TO_EXT;

const ALLOWED_PROFILE_IMAGE_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const satisfies readonly AllowedProfileImageMime[];

export function normalizeProfileImageMime(
  rawMime: string,
): AllowedProfileImageMime | null {
  const baseMime = rawMime.split(";")[0]?.trim().toLowerCase() ?? "";
  return ALLOWED_PROFILE_IMAGE_MIMES.find((mime) => mime === baseMime) ?? null;
}

export const profileImageFileSchema = z.object({
  size: z
    .number({
      error: "El tamaño de la imagen no es válido.",
    })
    .int()
    .min(1)
    .max(
      MAX_PROFILE_IMAGE_BYTES,
      `La imagen supera el límite de ${MAX_PROFILE_IMAGE_MB} MB.`,
    ),
  mime: z.enum(ALLOWED_PROFILE_IMAGE_MIMES, {
    error: "Formato no soportado. Usá JPG, PNG, WEBP o GIF.",
  }),
});

const optionalIracingNameSchema = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .min(2, "El nombre en iRacing debe tener al menos 2 caracteres.")
    .max(50, "El nombre en iRacing no puede superar los 50 caracteres.")
    .optional(),
);

export const onboardingProfileSchema = z.object({
  username: z
    .string({
      error: "El nombre de usuario es obligatorio.",
    })
    .trim()
    .min(3, "El nombre de usuario debe tener al menos 3 caracteres.")
    .max(24, "El nombre de usuario no puede superar los 24 caracteres.")
    .regex(
      /^[a-zA-Z0-9_-]+$/,
      "Solo se permiten letras, números, guiones (-) y guion bajo (_).",
    ),
  iracingName: optionalIracingNameSchema,
});

export type OnboardingProfileInput = z.infer<typeof onboardingProfileSchema>;

export const updateProfileCustomizationSchema = z.object({
  bio: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .max(280, "La bio no puede superar los 280 caracteres.")
      .optional(),
  ),
  iracingName: optionalIracingNameSchema,
});

export type UpdateProfileCustomizationInput = z.infer<
  typeof updateProfileCustomizationSchema
>;

export const createProfileCommentSchema = z.object({
  profileId: z.string().uuid("Identificador de perfil inválido."),
  body: z
    .string({
      error: "Escribí un mensaje para el muro.",
    })
    .trim()
    .min(1, "El mensaje no puede estar vacío.")
    .max(400, "El mensaje no puede superar los 400 caracteres."),
});

export type CreateProfileCommentInput = z.infer<
  typeof createProfileCommentSchema
>;

export const deleteOwnAccountSchema = z.object({
  confirmation: z
    .string({
      error: "Escribí tu username para confirmar.",
    })
    .trim()
    .min(1, "Escribí tu username para confirmar.")
    .max(64, "El texto de confirmación es demasiado largo."),
});

export type DeleteOwnAccountInput = z.infer<typeof deleteOwnAccountSchema>;
