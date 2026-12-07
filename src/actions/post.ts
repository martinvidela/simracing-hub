"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { extractTwitchClipSlug, getTwitchClipThumbnail } from "@/lib/twitch";
import { isValidUuid } from "@/validators/interaction";
import { createPostSchema } from "@/validators/post";

export type CreatePostActionState = {
  error?: string;
  successMessage?: string;
  resetToken?: string;
  fieldErrors?: {
    title?: string[];
    content?: string[];
    category?: string[];
    mediaUrl?: string[];
    pollOptions?: string[];
  };
};

export type DeletePostResult = {
  ok: boolean;
  error?: string;
};

export async function createPost(
  _prevState: CreatePostActionState,
  formData: FormData,
): Promise<CreatePostActionState> {
  const rawInput = {
    title: formData.get("title"),
    content: formData.get("content"),
    category: formData.get("category"),
    mediaUrl: formData.get("mediaUrl"),
    pollOptions: formData.getAll("pollOptions"),
  };

  const parsed = createPostSchema.safeParse(rawInput);

  if (!parsed.success) {
    const flattened = z.flattenError(parsed.error);
    return {
      error: "Revisá los campos de la publicación antes de enviar.",
      fieldErrors: {
        title: flattened.fieldErrors.title,
        content: flattened.fieldErrors.content,
        category: flattened.fieldErrors.category,
        mediaUrl: flattened.fieldErrors.mediaUrl,
        pollOptions: flattened.fieldErrors.pollOptions,
      },
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      error: "Necesitás iniciar sesión para publicar en el paddock.",
    };
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { id: true },
  });

  if (!profile) {
    return {
      error: "Completá tu perfil de piloto antes de publicar un post.",
    };
  }

  // Preview de clips de Twitch (fail-soft: si falla, el post se crea igual).
  let mediaThumbnailUrl: string | null = null;
  if (parsed.data.mediaUrl) {
    const clipSlug = extractTwitchClipSlug(parsed.data.mediaUrl);
    if (clipSlug) {
      mediaThumbnailUrl = await getTwitchClipThumbnail(clipSlug);
    }
  }

  const pollOptions = parsed.data.pollOptions;

  try {
    await prisma.$transaction(async (tx) => {
      const createdPost = await tx.post.create({
        data: {
          authorId: user.id,
          title: parsed.data.title,
          content: parsed.data.content ?? null,
          category: parsed.data.category,
          mediaUrl: parsed.data.mediaUrl ?? null,
          mediaThumbnailUrl,
        },
        select: { id: true },
      });

      if (pollOptions && pollOptions.length > 0) {
        await tx.pollOption.createMany({
          data: pollOptions.map((label, position) => ({
            postId: createdPost.id,
            label,
            position,
          })),
        });
      }
    });
  } catch (error) {
    console.error("Error creating post:", error);
    return {
      error: "No pudimos publicar tu post. Intentá de nuevo.",
    };
  }

  revalidatePath("/");

  return {
    successMessage: "Publicación enviada al feed del paddock.",
    resetToken: crypto.randomUUID(),
  };
}

export async function deletePost(postId: string): Promise<DeletePostResult> {
  if (!isValidUuid(postId)) {
    return {
      ok: false,
      error: "Identificador de publicación inválido.",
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
      error: "Necesitás iniciar sesión para borrar una publicación.",
    };
  }

  const [post, profile] = await Promise.all([
    prisma.post.findUnique({
      where: { id: postId },
      select: { id: true, authorId: true },
    }),
    prisma.profile.findUnique({
      where: { id: user.id },
      select: { role: true },
    }),
  ]);

  if (!post) {
    return {
      ok: false,
      error: "La publicación no existe o ya fue eliminada.",
    };
  }

  const isAuthorized = post.authorId === user.id || profile?.role === "ADMIN";
  if (!isAuthorized) {
    return {
      ok: false,
      error: "No tenés permiso para borrar esta publicación.",
    };
  }

  try {
    await prisma.post.delete({
      where: { id: postId },
    });
  } catch (error) {
    console.error("Error deleting post:", error);
    return {
      ok: false,
      error: "No pudimos borrar la publicación. Intentá de nuevo.",
    };
  }

  revalidatePath("/");
  revalidatePath(`/post/${postId}`);

  return { ok: true };
}
