"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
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
  };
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

  try {
    await prisma.post.create({
      data: {
        authorId: user.id,
        title: parsed.data.title,
        content: parsed.data.content ?? null,
        category: parsed.data.category,
        mediaUrl: parsed.data.mediaUrl ?? null,
      },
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
