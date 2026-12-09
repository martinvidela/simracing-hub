"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { createCommentSchema } from "@/validators/interaction";

export type CreateCommentActionState = {
  error?: string;
  successMessage?: string;
  resetToken?: string;
  fieldErrors?: {
    content?: string[];
  };
};

export async function createComment(
  _prevState: CreateCommentActionState,
  formData: FormData,
): Promise<CreateCommentActionState> {
  const rawInput = {
    postId: formData.get("postId"),
    parentId: formData.get("parentId"),
    content: formData.get("content"),
  };

  const parsed = createCommentSchema.safeParse(rawInput);

  if (!parsed.success) {
    const flattened = z.flattenError(parsed.error);
    return {
      error:
        flattened.fieldErrors.content?.[0] ??
        "Revisá el comentario antes de enviarlo.",
      fieldErrors: {
        content: flattened.fieldErrors.content,
      },
    };
  }

  const { postId, parentId, content } = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      error: "Necesitás iniciar sesión para comentar.",
    };
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { id: true },
  });

  if (!profile) {
    return {
      error: "Completá tu perfil de piloto antes de comentar.",
    };
  }

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true },
  });

  if (!post) {
    return {
      error: "La publicación no existe o fue eliminada.",
    };
  }

  if (parentId) {
    const parent = await prisma.comment.findUnique({
      where: { id: parentId },
      select: {
        id: true,
        postId: true,
        parentId: true,
      },
    });

    if (!parent) {
      return {
        error: "El comentario al que intentás responder no existe.",
      };
    }

    if (parent.postId !== postId) {
      return {
        error: "El comentario padre no pertenece a esta publicación.",
      };
    }

    if (parent.parentId !== null) {
      return {
        error: "Solo se permiten respuestas de 1 nivel sobre comentarios raíz.",
      };
    }
  }

  try {
    await prisma.comment.create({
      data: {
        postId,
        authorId: user.id,
        parentId: parentId ?? null,
        content,
      },
    });
  } catch (error) {
    console.error("Error creating comment:", error);
    return {
      error: "No pudimos publicar tu comentario. Intentá nuevamente.",
    };
  }

  if (post.authorId !== user.id) {
    try {
      await prisma.notification.create({
        data: {
          recipientId: post.authorId,
          actorId: user.id,
          type: "POST_COMMENT",
          postId: post.id,
        },
      });
    } catch (notificationError) {
      console.error(
        "Error creating post comment notification:",
        notificationError,
      );
    }
  }

  revalidatePath("/");
  revalidatePath(`/post/${postId}`);

  return {
    successMessage: parentId
      ? "Respuesta publicada."
      : "Comentario publicado.",
    resetToken: crypto.randomUUID(),
  };
}
