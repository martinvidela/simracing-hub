"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { votePostSchema } from "@/validators/interaction";

export type ToggleVoteResult = {
  ok: boolean;
  requiresAuth?: boolean;
  error?: string;
};

export async function togglePostVote(input: {
  postId: string;
  value: 1 | -1;
}): Promise<ToggleVoteResult> {
  const parsed = votePostSchema.safeParse(input);

  if (!parsed.success) {
    return {
      ok: false,
      error: "Datos de voto inválidos.",
    };
  }

  const { postId, value } = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      requiresAuth: true,
      error: "Necesitás iniciar sesión para votar.",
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
      const post = await tx.post.findUnique({
        where: { id: postId },
        select: { id: true },
      });

      if (!post) {
        return {
          ok: false as const,
          error: "La publicación no existe o fue eliminada.",
        };
      }

      const existingVote = await tx.vote.findUnique({
        where: {
          userId_postId: {
            userId: user.id,
            postId,
          },
        },
        select: {
          id: true,
          value: true,
        },
      });

      if (!existingVote) {
        await tx.vote.create({
          data: {
            userId: user.id,
            postId,
            value,
          },
        });

        await tx.post.update({
          where: { id: postId },
          data: {
            score: {
              increment: value,
            },
          },
        });

        return { ok: true as const };
      }

      if (existingVote.value === value) {
        const deleted = await tx.vote.deleteMany({
          where: {
            id: existingVote.id,
            value,
          },
        });

        if (deleted.count === 1) {
          await tx.post.update({
            where: { id: postId },
            data: {
              score: {
                decrement: value,
              },
            },
          });
        }

        return { ok: true as const };
      }

      const previousValue = existingVote.value;
      const updated = await tx.vote.updateMany({
        where: {
          id: existingVote.id,
          value: previousValue,
        },
        data: {
          value,
        },
      });

      if (updated.count === 1) {
        await tx.post.update({
          where: { id: postId },
          data: {
            score: {
              increment: value * 2,
            },
          },
        });
      }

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
        error: "Se registró un voto simultáneo sobre este post. Intentá nuevamente.",
      };
    }

    console.error("Error toggling vote:", error);
    return {
      ok: false,
      error: "No pudimos registrar tu voto. Intentá nuevamente.",
    };
  }

  revalidatePath("/");
  revalidatePath(`/post/${postId}`);

  return { ok: true };
}
