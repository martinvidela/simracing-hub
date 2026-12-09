import { z } from "zod";

export const notificationIdSchema = z
  .string({
    error: "Identificador de notificación inválido.",
  })
  .trim()
  .min(1, "Identificador de notificación inválido.")
  .max(64, "Identificador de notificación inválido.")
  .regex(/^[a-zA-Z0-9_-]+$/, "Identificador de notificación inválido.");
