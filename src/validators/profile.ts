import { z } from "zod";

function emptyToUndefined(value: unknown): unknown {
  if (typeof value !== "string") {
    return value === null ? undefined : value;
  }

  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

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
  twitchUsername: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .min(3, "El canal de Twitch debe tener al menos 3 caracteres.")
      .max(25, "El canal de Twitch no puede superar los 25 caracteres.")
      .regex(
        /^[a-zA-Z0-9_]+$/,
        "El usuario de Twitch solo puede contener letras, números y guion bajo (_).",
      )
      .optional(),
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
