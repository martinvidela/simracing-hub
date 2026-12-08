import { z } from "zod";
import { emptyToUndefined } from "@/validators/helpers";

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
  iracingName: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .min(2, "El nombre en iRacing debe tener al menos 2 caracteres.")
      .max(50, "El nombre en iRacing no puede superar los 50 caracteres.")
      .optional(),
  ),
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
