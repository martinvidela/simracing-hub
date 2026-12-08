"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import {
  recordMinigameScoreSchema,
  type RecordMinigameScoreInput,
} from "@/validators/minigame";

export type RecordMinigameScoreResult =
  | {
      ok: true;
      id: string;
    }
  | {
      ok: false;
      requiresAuth?: boolean;
      error: string;
    };

export async function recordMinigameScore(
  input: RecordMinigameScoreInput
): Promise<RecordMinigameScoreResult> {
  const parsed = recordMinigameScoreSchema.safeParse(input);

  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "No pudimos validar el resultado de la ronda.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      requiresAuth: true,
      error: "Iniciá sesión para guardar tus marcas en el ranking.",
    };
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { id: true },
  });

  if (!profile) {
    return {
      ok: false,
      error: "Necesitás un perfil activo para guardar marcas en el ranking.",
    };
  }

  const { game, scoreMs, wonRound } = parsed.data;

  try {
    const created = await prisma.minigameScore.create({
      data: {
        userId: profile.id,
        game,
        scoreMs,
        wonRound,
      },
      select: { id: true },
    });

    revalidatePath("/play");

    return {
      ok: true,
      id: created.id,
    };
  } catch (error) {
    console.error("[minigame] recordMinigameScore failed:", error);
    return {
      ok: false,
      error: "No pudimos guardar el tiempo en este momento.",
    };
  }
}
