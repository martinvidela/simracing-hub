"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { votePollSchema } from "@/validators/interaction";

export type VotePollResult = {
  ok: boolean;
  requiresAuth?: boolean;
  error?: string;
};

export async function votePoll(input: {
  postId: string;
  optionId: string;
}): Promise<VotePollResult> {
  const parsed = votePollSchema.safeParse(input);

  if (!parsed.success) {
    return {
      ok: false,
      error: "Datos de voto de encuesta inválidos.",
    };
  }

  const { postId, optionId } = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      requiresAuth: true,
      error: "Necesitás iniciar sesión para votar en la encuesta.",
    };
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { id: true },
  });

  if (!profile) {
    return {
      ok: false,
      error: "Completá tu perfil de piloto antes de votar.",
    };
  }

  try {
    const txResult = await prisma.$transaction(async (tx) => {
      const option = await tx.pollOption.findFirst({
        where: {
          id: optionId,
          postId,
        },
        select: { id: true },
      });

      if (!option) {
        return {
          ok: false as const,
          error: "La opción elegida no pertenece a esta encuesta.",
        };
      }

      const existingVote = await tx.pollVote.findUnique({
        where: {
          postId_userId: {
            postId,
            userId: user.id,
          },
        },
        select: {
          id: true,
          optionId: true,
        },
      });

      if (!existingVote) {
        await tx.pollVote.create({
          data: {
            postId,
            optionId,
            userId: user.id,
          },
        });

        return { ok: true as const };
      }

      if (existingVote.optionId === optionId) {
        await tx.pollVote.deleteMany({
          where: {
            id: existingVote.id,
            optionId,
          },
        });

        return { ok: true as const };
      }

      await tx.pollVote.updateMany({
        where: {
          id: existingVote.id,
          optionId: existingVote.optionId,
        },
        data: {
          optionId,
        },
      });

      return { ok: true as const };
    });

    if (!txResult.ok) {
      return txResult;
    }
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        ok: false,
        error: "Se registró un voto simultáneo en la encuesta. Intentá nuevamente.",
      };
    }

    console.error("Error voting on poll:", error);
    return {
      ok: false,
      error: "No pudimos registrar tu voto en la encuesta. Intentá nuevamente.",
    };
  }

  revalidatePath("/");
  revalidatePath(`/post/${postId}`);

  return { ok: true };
}
