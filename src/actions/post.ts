"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { extractTwitchClipSlug, getTwitchClipThumbnail } from "@/lib/twitch";
import { isValidUuid } from "@/validators/interaction";
import {
  ALLOWED_AUDIO_MIME_TO_EXT,
  ALLOWED_POST_IMAGE_MIME_TO_EXT,
  createPostSchema,
  isSafeHttpUrl,
  normalizeAudioMime,
  normalizePostImageMime,
  postAudioFileSchema,
  postImageFileSchema,
  type AllowedAudioMime,
  type AllowedPostImageMime,
} from "@/validators/post";

const POST_AUDIO_BUCKET = "post-audio";
const POST_IMAGE_BUCKET = "post-images";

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
    audio?: string[];
    image?: string[];
  };
};

export type DeletePostResult = {
  ok: boolean;
  error?: string;
};

type ValidatedAudioUpload = {
  file: File;
  mime: AllowedAudioMime;
  ext: (typeof ALLOWED_AUDIO_MIME_TO_EXT)[AllowedAudioMime];
  durationSec: number;
};

type ValidatedImageUpload = {
  file: File;
  mime: AllowedPostImageMime;
  ext: (typeof ALLOWED_POST_IMAGE_MIME_TO_EXT)[AllowedPostImageMime];
};

async function removeStorageObjectQuietly(
  client: SupabaseClient,
  bucket: string,
  path: string | null,
): Promise<void> {
  if (!path) {
    return;
  }

  try {
    const { error } = await client.storage.from(bucket).remove([path]);
    if (error) {
      console.error(`Error removing object from ${bucket}:`, error);
    }
  } catch (error) {
    console.error(`Unexpected error removing object from ${bucket}:`, error);
  }
}

function extractStorageObjectPath(
  publicUrl: string | null,
  bucket: string,
  ownerId: string,
): string | null {
  if (!publicUrl) {
    return null;
  }

  try {
    const parsedUrl = new URL(publicUrl);
    const marker = `/storage/v1/object/public/${bucket}/`;
    const markerIndex = parsedUrl.pathname.indexOf(marker);
    if (markerIndex === -1) {
      return null;
    }

    const rawPath = decodeURIComponent(
      parsedUrl.pathname.slice(markerIndex + marker.length),
    );
    return rawPath.startsWith(`${ownerId}/`) ? rawPath : null;
  } catch {
    return null;
  }
}

export async function createPost(
  _prevState: CreatePostActionState,
  formData: FormData,
): Promise<CreatePostActionState> {
  const rawInput = {
    title: formData.get("title"),
    content: formData.get("content"),
    category: formData.get("category"),
    mediaUrl: formData.get("mediaUrl"),
    audioDurationSec: formData.get("audioDurationSec"),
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
        audio: flattened.fieldErrors.audioDurationSec,
      },
    };
  }

  let validatedAudio: ValidatedAudioUpload | null = null;
  const audioEntry = formData.get("audio");

  if (
    audioEntry instanceof File &&
    (audioEntry.size > 0 || audioEntry.name !== "")
  ) {
    const normalizedMime = normalizeAudioMime(audioEntry.type);
    const audioValidation = postAudioFileSchema.safeParse({
      size: audioEntry.size,
      mime: normalizedMime,
    });

    if (!audioValidation.success) {
      const firstAudioIssue =
        audioValidation.error.issues[0]?.message ??
        "El audio adjunto no es válido.";
      return {
        error: firstAudioIssue,
        fieldErrors: {
          audio: [firstAudioIssue],
        },
      };
    }

    if (typeof parsed.data.audioDurationSec !== "number") {
      const msg = "Indicá la duración del audio (1 a 20 segundos).";
      return {
        error: msg,
        fieldErrors: {
          audio: [msg],
        },
      };
    }

    validatedAudio = {
      file: audioEntry,
      mime: audioValidation.data.mime,
      ext: ALLOWED_AUDIO_MIME_TO_EXT[audioValidation.data.mime],
      durationSec: parsed.data.audioDurationSec,
    };
  }

  let validatedImage: ValidatedImageUpload | null = null;
  const imageEntry = formData.get("image");

  if (
    imageEntry instanceof File &&
    (imageEntry.size > 0 || imageEntry.name !== "")
  ) {
    const normalizedMime = normalizePostImageMime(imageEntry.type);
    const imageValidation = postImageFileSchema.safeParse({
      size: imageEntry.size,
      mime: normalizedMime,
    });

    if (!imageValidation.success) {
      const firstImageIssue =
        imageValidation.error.issues[0]?.message ??
        "La imagen adjunta no es válida.";
      return {
        error: firstImageIssue,
        fieldErrors: {
          image: [firstImageIssue],
        },
      };
    }

    validatedImage = {
      file: imageEntry,
      mime: imageValidation.data.mime,
      ext: ALLOWED_POST_IMAGE_MIME_TO_EXT[imageValidation.data.mime],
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

  let uploadedImagePath: string | null = null;
  let imageUrl: string | null = null;

  if (validatedImage) {
    const imagePath = `${user.id}/${Date.now()}-${crypto.randomUUID()}.${validatedImage.ext}`;
    const imageBuffer = Buffer.from(await validatedImage.file.arrayBuffer());

    const { error: uploadError } = await supabase.storage
      .from(POST_IMAGE_BUCKET)
      .upload(imagePath, imageBuffer, {
        contentType: validatedImage.mime,
        upsert: false,
      });

    if (uploadError) {
      console.error("Error uploading post image:", uploadError);
      return {
        error: `No pudimos subir la imagen. Verificá el bucket "${POST_IMAGE_BUCKET}" en Supabase Storage.`,
      };
    }

    const { data: urlData } = supabase.storage
      .from(POST_IMAGE_BUCKET)
      .getPublicUrl(imagePath);

    if (!isSafeHttpUrl(urlData.publicUrl)) {
      await removeStorageObjectQuietly(supabase, POST_IMAGE_BUCKET, imagePath);
      return {
        error: "La URL pública devuelta para la imagen no es válida.",
      };
    }

    uploadedImagePath = imagePath;
    imageUrl = urlData.publicUrl;
  }

  let uploadedAudioPath: string | null = null;
  let audioUrl: string | null = null;
  let audioDurationSec: number | null = null;

  if (validatedAudio) {
    const audioPath = `${user.id}/${Date.now()}-${crypto.randomUUID()}.${validatedAudio.ext}`;
    const audioBuffer = Buffer.from(await validatedAudio.file.arrayBuffer());

    const { error: uploadError } = await supabase.storage
      .from(POST_AUDIO_BUCKET)
      .upload(audioPath, audioBuffer, {
        contentType: validatedAudio.mime,
        upsert: false,
      });

    if (uploadError) {
      console.error("Error uploading post audio:", uploadError);
      await removeStorageObjectQuietly(
        supabase,
        POST_IMAGE_BUCKET,
        uploadedImagePath,
      );
      return {
        error: `No pudimos subir el audio. Verificá el bucket "${POST_AUDIO_BUCKET}" en Supabase Storage.`,
      };
    }

    const { data: urlData } = supabase.storage
      .from(POST_AUDIO_BUCKET)
      .getPublicUrl(audioPath);

    if (!isSafeHttpUrl(urlData.publicUrl)) {
      await Promise.all([
        removeStorageObjectQuietly(supabase, POST_AUDIO_BUCKET, audioPath),
        removeStorageObjectQuietly(
          supabase,
          POST_IMAGE_BUCKET,
          uploadedImagePath,
        ),
      ]);
      return {
        error: "La URL pública devuelta para el audio no es válida.",
      };
    }

    uploadedAudioPath = audioPath;
    audioUrl = urlData.publicUrl;
    audioDurationSec = validatedAudio.durationSec;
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
          imageUrl,
          audioUrl,
          audioDurationSec,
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
    await Promise.all([
      removeStorageObjectQuietly(supabase, POST_AUDIO_BUCKET, uploadedAudioPath),
      removeStorageObjectQuietly(supabase, POST_IMAGE_BUCKET, uploadedImagePath),
    ]);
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
      select: { id: true, authorId: true, audioUrl: true, imageUrl: true },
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

  // Limpieza best-effort en Storage después de confirmar el borrado en Postgres.
  const audioObjectPath = extractStorageObjectPath(
    post.audioUrl,
    POST_AUDIO_BUCKET,
    post.authorId,
  );
  const imageObjectPath = extractStorageObjectPath(
    post.imageUrl,
    POST_IMAGE_BUCKET,
    post.authorId,
  );

  if (audioObjectPath || imageObjectPath) {
    const adminResult = createAdminClient();
    const storageClient = adminResult.ok ? adminResult.client : supabase;
    await Promise.all([
      removeStorageObjectQuietly(
        storageClient,
        POST_AUDIO_BUCKET,
        audioObjectPath,
      ),
      removeStorageObjectQuietly(
        storageClient,
        POST_IMAGE_BUCKET,
        imageObjectPath,
      ),
    ]);
  }

  revalidatePath("/");
  revalidatePath(`/post/${postId}`);

  return { ok: true };
}
