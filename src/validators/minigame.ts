import { z } from "zod";
import type { MinigameType } from "@/generated/prisma/client";

export const MINIGAME_TYPES = [
  "SEMAFORO",
  "FRENO",
  "PIT_STOP",
] as const satisfies readonly MinigameType[];

export type MinigameTypeValue = (typeof MINIGAME_TYPES)[number];

const SCORE_RANGES: Record<
  MinigameTypeValue,
  { min: number; max: number; message: string }
> = {
  SEMAFORO: {
    min: 50,
    max: 10000,
    message: "En Largada de Semáforo el tiempo debe estar entre 50 y 10000 ms.",
  },
  FRENO: {
    min: 0,
    max: 10000,
    message: "En Clavá el Freno el error debe estar entre 0 y 10000 ms.",
  },
  PIT_STOP: {
    min: 400,
    max: 60000,
    message: "En Pit Stop Express el tiempo debe estar entre 400 y 60000 ms.",
  },
};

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
    const range = SCORE_RANGES[data.game];

    if (data.scoreMs < range.min || data.scoreMs > range.max) {
      ctx.addIssue({
        code: "custom",
        path: ["scoreMs"],
        message: range.message,
      });
    }
  });

export type RecordMinigameScoreInput = z.input<
  typeof recordMinigameScoreSchema
>;
