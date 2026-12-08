import { z } from "zod";
import type { MinigameType } from "@/generated/prisma/client";

export const MINIGAME_TYPES = [
  "SEMAFORO",
  "FRENO",
] as const satisfies readonly MinigameType[];

export type MinigameTypeValue = (typeof MINIGAME_TYPES)[number];

export const recordMinigameScoreSchema = z
  .object({
    game: z.enum(MINIGAME_TYPES, {
      error: "Elegí un minijuego válido.",
    }),
    scoreMs: z
      .number({
        error: "El tiempo tiene que ser un número.",
      })
      .int("El tiempo debe estar en milisegundos enteros."),
    wonRound: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    const minScore = data.game === "SEMAFORO" ? 50 : 0;
    const maxScore = 10000;

    if (data.scoreMs < minScore || data.scoreMs > maxScore) {
      ctx.addIssue({
        code: "custom",
        path: ["scoreMs"],
        message:
          data.game === "SEMAFORO"
            ? "En Largada de Semáforo el tiempo debe estar entre 50 y 10000 ms."
            : "En Clavá el Freno el error debe estar entre 0 y 10000 ms.",
      });
    }
  });

export type RecordMinigameScoreInput = z.input<
  typeof recordMinigameScoreSchema
>;
