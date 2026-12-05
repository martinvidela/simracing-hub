import { z } from "zod";
import { emptyToUndefined } from "@/validators/helpers";

export const streamStatusSchema = z.object({
  isLive: z.boolean({
    error: "El estado en vivo debe ser verdadero o falso.",
  }),
  streamTitle: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .max(100, "El título del stream no puede superar los 100 caracteres.")
      .optional(),
  ),
  gameName: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .max(50, "El nombre del simulador no puede superar los 50 caracteres.")
      .optional(),
  ),
});

export type StreamStatusInput = z.infer<typeof streamStatusSchema>;
