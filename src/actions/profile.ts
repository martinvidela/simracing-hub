"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { ensureTwitchEventSub, getTwitchUserByLogin } from "@/lib/twitch";
import { getTwitchIdentity } from "@/lib/twitch-identity";
import { isValidUuid } from "@/validators/interaction";
import { isSafeHttpUrl } from "@/validators/post";
import {
  createProfileCommentSchema,
  onboardingProfileSchema,
  updateProfileCustomizationSchema,
} from "@/validators/profile";

export type OnboardingActionState = {
  error?: string;
  fieldErrors?: {
    username?: string[];
    twitchUsername?: string[];
    iracingName?: string[];
  };
};

export type UpdateProfileAppearanceResult = {
  ok: boolean;
  message?: string;
  error?: string;
};

export type ProfileCommentActionState = {
  error?: string;
  successMessage?: string;
  resetToken?: string;
  fieldErrors?: {
    body?: string[];
  };
};

export type DeleteProfileCommentResult = {
  ok: boolean;
  error?: string;
};

const PROFILE_MEDIA_BUCKET = "profile-media";
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

const ALLOWED_IMAGE_MIME_TO_EXT = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

type AllowedImageMime = keyof typeof ALLOWED_IMAGE_MIME_TO_EXT;

function isAllowedImageMime(mime: string): mime is AllowedImageMime {
  return mime in ALLOWED_IMAGE_MIME_TO_EXT;
}

function matchesImageSignature(bytes: Uint8Array, mime: AllowedImageMime): boolean {
  if (mime === "image/jpeg") {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }

  if (mime === "image/png") {
    return (
      bytes.length >= 4 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  }

  // RIFF....WEBP
  return (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  );
}

type ValidatedImageUpload = {
  kind: "avatar" | "banner";
  ext: (typeof ALLOWED_IMAGE_MIME_TO_EXT)[AllowedImageMime];
  mime: AllowedImageMime;
  buffer: Buffer;
};

async function validateProfileImageFile(
  kind: "avatar" | "banner",
  entry: FormDataEntryValue | null,
): Promise<{ upload?: ValidatedImageUpload; error?: string }> {
  if (!entry || !(entry instanceof File)) {
    return {};
  }

  if (entry.size === 0) {
    if (entry.name === "") {
      return {};
    }
    return {
      error: `El archivo de ${kind === "avatar" ? "avatar" : "banner"} está vacío.`,
    };
  }

  if (entry.size > MAX_IMAGE_BYTES) {
    return {
      error: `La imagen de ${kind === "avatar" ? "avatar" : "banner"} supera el límite de 2 MB.`,
    };
  }

  if (!isAllowedImageMime(entry.type)) {
    return {
      error: `Formato no soportado en ${kind === "avatar" ? "avatar" : "banner"}. Usá JPG, PNG o WEBP.`,
    };
  }

  const arrayBuffer = await entry.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  if (!matchesImageSignature(bytes, entry.type)) {
    return {
      error: `El archivo de ${kind === "avatar" ? "avatar" : "banner"} no coincide con una imagen válida.`,
    };
  }

  return {
    upload: {
      kind,
      ext: ALLOWED_IMAGE_MIME_TO_EXT[entry.type],
      mime: entry.type,
      buffer: Buffer.from(arrayBuffer),
    },
  };
}

function extractUniqueTargets(meta: Record<string, unknown> | undefined): string[] {
  if (!meta) {
    return [];
  }

  if (Array.isArray(meta.target)) {
    return meta.target.filter((item): item is string => typeof item === "string");
  }

  if (typeof meta.target === "string") {
    return [meta.target];
  }

  const driverAdapterError = meta.driverAdapterError;
  if (driverAdapterError && typeof driverAdapterError === "object") {
    const cause = (driverAdapterError as Record<string, unknown>).cause;
    if (cause && typeof cause === "object") {
      const constraint = (cause as Record<string, unknown>).constraint;
      if (constraint && typeof constraint === "object") {
        const fields = (constraint as Record<string, unknown>).fields;
        if (Array.isArray(fields)) {
          return fields.filter((item): item is string => typeof item === "string");
        }
      }
    }
  }

  return [];
}

function getUniqueConstraintMessage(
  error: Prisma.PrismaClientKnownRequestError,
): string {
  const targets = extractUniqueTargets(error.meta);

  if (targets.some((t) => t.includes("twitch_username") || t.includes("twitchUsername"))) {
    return "Ese usuario de Twitch ya está vinculado a otro piloto.";
  }

  if (targets.some((t) => t.includes("username"))) {
    return "Ese nombre de usuario ya está en uso. Probá con otro.";
  }

  if (targets.some((t) => t === "id")) {
    return "Tu cuenta ya tiene un perfil creado.";
  }

  return "Ya existe un piloto registrado con ese username o usuario de Twitch.";
}

export async function completeOnboarding(
  _prevState: OnboardingActionState,
  formData: FormData,
): Promise<OnboardingActionState> {
  const rawInput = {
    username: formData.get("username"),
    twitchUsername: formData.get("twitchUsername"),
    iracingName: formData.get("iracingName"),
  };

  const parsed = onboardingProfileSchema.safeParse(rawInput);

  if (!parsed.success) {
    const flattened = z.flattenError(parsed.error);
    return {
      error: "Revisá los datos ingresados antes de continuar.",
      fieldErrors: {
        username: flattened.fieldErrors.username,
        twitchUsername: flattened.fieldErrors.twitchUsername,
        iracingName: flattened.fieldErrors.iracingName,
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
      error: "Necesitás iniciar sesión para completar tu perfil de piloto.",
    };
  }

  const identity = getTwitchIdentity(user);

  // Resolver twitchUserId vía identidad OAuth o Helix (fail-soft: no bloquea el guardado del perfil).
  let twitchUserId: string | null = null;
  if (parsed.data.twitchUsername) {
    if (
      identity?.twitchUserId &&
      identity.twitchUsername === parsed.data.twitchUsername.toLowerCase()
    ) {
      twitchUserId = identity.twitchUserId;
    } else {
      try {
        const twitchUser = await getTwitchUserByLogin(parsed.data.twitchUsername);
        twitchUserId = twitchUser?.id ?? null;
      } catch (error) {
        console.error("No se pudo resolver twitchUserId:", error);
      }
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.profile.create({
        data: {
          id: user.id,
          username: parsed.data.username,
          twitchUsername: parsed.data.twitchUsername,
          twitchUserId,
          iracingName: parsed.data.iracingName,
          avatarUrl: identity?.avatarUrl ?? undefined,
        },
      });

      await tx.streamStatus.create({
        data: {
          userId: user.id,
          isLive: false,
          source: "MANUAL",
        },
      });
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        error: getUniqueConstraintMessage(error),
      };
    }

    console.error("Error completing onboarding:", error);
    return {
      error: "Ocurrió un error al crear tu perfil. Intentá de nuevo.",
    };
  }

  if (twitchUserId) {
    // Fail-soft: ensureTwitchEventSub nunca lanza.
    await ensureTwitchEventSub(twitchUserId);
  }

  revalidatePath("/");
  redirect("/");
}

export async function updateProfileAppearance(
  formData: FormData,
): Promise<UpdateProfileAppearanceResult> {
  const parsed = updateProfileCustomizationSchema.safeParse({
    bio: formData.get("bio"),
  });

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message;
    return {
      ok: false,
      error: firstIssue ?? "La bio ingresada no es válida.",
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
      error: "Necesitás iniciar sesión para editar tu perfil.",
    };
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { id: true, username: true },
  });

  if (!profile) {
    return {
      ok: false,
      error: "Completá tu perfil de piloto antes de editarlo.",
    };
  }

  const [avatarValidation, bannerValidation] = await Promise.all([
    validateProfileImageFile("avatar", formData.get("avatar")),
    validateProfileImageFile("banner", formData.get("banner")),
  ]);

  if (avatarValidation.error) {
    return { ok: false, error: avatarValidation.error };
  }
  if (bannerValidation.error) {
    return { ok: false, error: bannerValidation.error };
  }

  async function uploadValidatedImage(
    upload: ValidatedImageUpload | undefined,
  ): Promise<{ url?: string; error?: string }> {
    if (!upload) {
      return {};
    }

    const timestamp = Date.now();
    const path = `${user!.id}/${upload.kind}-${timestamp}.${upload.ext}`;

    const { error: uploadError } = await supabase.storage
      .from(PROFILE_MEDIA_BUCKET)
      .upload(path, upload.buffer, {
        contentType: upload.mime,
        upsert: true,
      });

    if (uploadError) {
      console.error(`Error uploading ${upload.kind}:`, uploadError);
      return {
        error: `No pudimos subir el ${upload.kind === "avatar" ? "avatar" : "banner"}. Verificá el bucket "${PROFILE_MEDIA_BUCKET}" en Supabase Storage.`,
      };
    }

    const { data: urlData } = supabase.storage
      .from(PROFILE_MEDIA_BUCKET)
      .getPublicUrl(path);

    if (!isSafeHttpUrl(urlData.publicUrl)) {
      return {
        error: `La URL pública devuelta para el ${upload.kind === "avatar" ? "avatar" : "banner"} no es válida.`,
      };
    }

    return { url: urlData.publicUrl };
  }

  const [avatarUpload, bannerUpload] = await Promise.all([
    uploadValidatedImage(avatarValidation.upload),
    uploadValidatedImage(bannerValidation.upload),
  ]);

  if (avatarUpload.error) {
    return { ok: false, error: avatarUpload.error };
  }
  if (bannerUpload.error) {
    return { ok: false, error: bannerUpload.error };
  }

  try {
    await prisma.profile.update({
      where: { id: user.id },
      data: {
        bio: parsed.data.bio ?? null,
        ...(avatarUpload.url ? { avatarUrl: avatarUpload.url } : {}),
        ...(bannerUpload.url ? { bannerUrl: bannerUpload.url } : {}),
      },
    });
  } catch (error) {
    console.error("Error updating profile appearance:", error);
    return {
      ok: false,
      error: "No pudimos guardar los cambios de tu perfil.",
    };
  }

  revalidatePath("/");
  revalidatePath(`/u/${profile.username}`);
  revalidatePath("/twitch");

  return {
    ok: true,
    message: "Perfil actualizado correctamente.",
  };
}

export async function createProfileComment(
  _prevState: ProfileCommentActionState,
  formData: FormData,
): Promise<ProfileCommentActionState> {
  const parsed = createProfileCommentSchema.safeParse({
    profileId: formData.get("profileId"),
    body: formData.get("body"),
  });

  if (!parsed.success) {
    const flattened = z.flattenError(parsed.error);
    return {
      error:
        flattened.fieldErrors.body?.[0] ??
        "Revisá el mensaje antes de enviarlo.",
      fieldErrors: {
        body: flattened.fieldErrors.body,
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
      error: "Necesitás iniciar sesión para firmar este muro.",
    };
  }

  const [authorProfile, targetProfile] = await Promise.all([
    prisma.profile.findUnique({
      where: { id: user.id },
      select: { id: true },
    }),
    prisma.profile.findUnique({
      where: { id: parsed.data.profileId },
      select: { id: true, username: true },
    }),
  ]);

  if (!authorProfile) {
    return {
      error: "Completá tu perfil de piloto antes de comentar en un muro.",
    };
  }

  if (!targetProfile) {
    return {
      error: "El perfil destino no existe.",
    };
  }

  try {
    await prisma.profileComment.create({
      data: {
        profileId: targetProfile.id,
        authorId: user.id,
        body: parsed.data.body,
      },
    });
  } catch (error) {
    console.error("Error creating profile comment:", error);
    return {
      error: "No pudimos publicar el comentario en el muro.",
    };
  }

  revalidatePath(`/u/${targetProfile.username}`);

  return {
    successMessage: "Firma publicada en el muro.",
    resetToken: crypto.randomUUID(),
  };
}

export async function deleteProfileComment(
  commentId: string,
): Promise<DeleteProfileCommentResult> {
  if (!isValidUuid(commentId)) {
    return {
      ok: false,
      error: "Identificador de comentario inválido.",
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
      error: "Necesitás iniciar sesión para borrar un comentario.",
    };
  }

  const comment = await prisma.profileComment.findUnique({
    where: { id: commentId },
    select: {
      id: true,
      authorId: true,
      profileId: true,
      profile: {
        select: {
          username: true,
        },
      },
    },
  });

  if (!comment) {
    return {
      ok: false,
      error: "El comentario no existe o ya fue eliminado.",
    };
  }

  if (comment.authorId !== user.id && comment.profileId !== user.id) {
    return {
      ok: false,
      error: "No tenés permiso para borrar este comentario.",
    };
  }

  try {
    await prisma.profileComment.delete({
      where: { id: commentId },
    });
  } catch (error) {
    console.error("Error deleting profile comment:", error);
    return {
      ok: false,
      error: "No pudimos borrar el comentario del muro.",
    };
  }

  revalidatePath(`/u/${comment.profile.username}`);

  return { ok: true };
}
