"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  getServerTwitchIdentity,
  syncTwitchChannelLiveState,
} from "@/lib/twitch-sync";
import { isValidUuid } from "@/validators/interaction";
import { isSafeHttpUrl } from "@/validators/post";
import {
  createProfileCommentSchema,
  deleteOwnAccountSchema,
  onboardingProfileSchema,
  updateProfileCustomizationSchema,
} from "@/validators/profile";

export type OnboardingActionState = {
  error?: string;
  fieldErrors?: {
    username?: string[];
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

export type UnlinkTwitchResult = {
  ok: boolean;
  error?: string;
};

export type SignupProfileResult = {
  ok: boolean;
  error?: string;
};

export type DeleteOwnAccountResult = {
  ok: boolean;
  error?: string;
};

const ACCOUNT_STORAGE_BUCKETS = [
  "post-audio",
  "post-images",
  "profile-media",
] as const;

async function purgeUserStorageBucket(
  adminClient: SupabaseClient,
  bucket: string,
  prefix: string,
): Promise<void> {
  const pathsToDelete: string[] = [];
  let offset = 0;
  const pageSize = 100;

  while (true) {
    const { data, error } = await adminClient.storage
      .from(bucket)
      .list(prefix, { limit: pageSize, offset });

    if (error || !data || data.length === 0) {
      break;
    }

    for (const entry of data) {
      if (!entry.name) {
        continue;
      }

      const fullPath = `${prefix}/${entry.name}`;
      if (entry.id === null && !entry.metadata) {
        await purgeUserStorageBucket(adminClient, bucket, fullPath);
      } else {
        pathsToDelete.push(fullPath);
      }
    }

    if (data.length < pageSize) {
      break;
    }
    offset += pageSize;
  }

  if (pathsToDelete.length > 0) {
    await adminClient.storage.from(bucket).remove(pathsToDelete);
  }
}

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
      error: `La imagen de ${kind === "avatar" ? "avatar" : "banner"} supera el límite de 5 MB.`,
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
  // Cualquier valor de Twitch enviado desde el cliente se ignora: solo cuenta la identidad OAuth.
  const rawInput = {
    username: formData.get("username"),
    iracingName: formData.get("iracingName"),
  };

  const parsed = onboardingProfileSchema.safeParse(rawInput);

  if (!parsed.success) {
    const flattened = z.flattenError(parsed.error);
    return {
      error: "Revisá los datos ingresados antes de continuar.",
      fieldErrors: {
        username: flattened.fieldErrors.username,
        iracingName: flattened.fieldErrors.iracingName,
      },
    };
  }

  const { user, identity } = await getServerTwitchIdentity();

  if (!user) {
    return {
      error: "Necesitás iniciar sesión para completar tu perfil de piloto.",
    };
  }

  let twitchUsername = identity?.twitchUsername ?? null;
  let twitchUserId = identity?.twitchUserId ?? null;

  if (twitchUsername) {
    const owner = await prisma.profile.findUnique({
      where: { twitchUsername },
      select: { id: true },
    });

    if (owner && owner.id !== user.id) {
      twitchUsername = null;
      twitchUserId = null;
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.profile.create({
        data: {
          id: user.id,
          username: parsed.data.username,
          twitchUsername,
          twitchUserId,
          iracingName: parsed.data.iracingName,
          avatarUrl: identity?.avatarUrl ?? undefined,
        },
      });

      await tx.streamStatus.create({
        data: {
          userId: user.id,
          isLive: false,
          source: "TWITCH_WEBHOOK",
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

  if (twitchUserId || twitchUsername) {
    // Fail-soft: sincroniza EventSub y estado en vivo sin bloquear el alta.
    try {
      await syncTwitchChannelLiveState({
        userId: user.id,
        twitchUsername,
        twitchUserId,
      });
    } catch (syncError) {
      console.error("Error sincronizando Twitch tras onboarding:", syncError);
    }
  }

  revalidatePath("/");
  redirect("/");
}

export async function checkSignupUsernameAvailability(
  rawUsername: string,
): Promise<SignupProfileResult> {
  const parsed = onboardingProfileSchema.shape.username.safeParse(rawUsername);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "El nombre de usuario no es válido.",
    };
  }

  const existing = await prisma.profile.findFirst({
    where: {
      username: {
        equals: parsed.data,
        mode: "insensitive",
      },
    },
    select: { id: true },
  });

  if (existing) {
    return {
      ok: false,
      error: "Ese nombre de usuario ya está en uso. Probá con otro.",
    };
  }

  return { ok: true };
}

export async function completeEmailSignupProfile(
  rawUsername: string,
): Promise<SignupProfileResult> {
  const parsed = onboardingProfileSchema.shape.username.safeParse(rawUsername);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "El nombre de usuario no es válido.",
    };
  }

  const { user } = await getServerTwitchIdentity();
  if (!user) {
    return {
      ok: false,
      error: "Necesitás una sesión activa para finalizar el registro.",
    };
  }

  const existingProfile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { id: true },
  });

  if (existingProfile) {
    revalidatePath("/");
    return { ok: true };
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.profile.create({
        data: {
          id: user.id,
          username: parsed.data,
        },
      });

      await tx.streamStatus.create({
        data: {
          userId: user.id,
          isLive: false,
          source: "TWITCH_WEBHOOK",
        },
      });
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        ok: false,
        error: getUniqueConstraintMessage(error),
      };
    }

    console.error("Error creating profile on registration:", error);
    return {
      ok: false,
      error: "No pudimos crear tu perfil. Intentá de nuevo.",
    };
  }

  revalidatePath("/");
  return { ok: true };
}

export async function clearUnlinkedTwitchAction(): Promise<UnlinkTwitchResult> {
  const { user, identity } = await getServerTwitchIdentity();

  if (!user) {
    return {
      ok: false,
      error: "Necesitás iniciar sesión para desvincular tu Twitch.",
    };
  }

  // Solo limpia la base si Supabase confirma que la identidad de Twitch ya fue removida.
  if (identity) {
    return {
      ok: false,
      error: "La cuenta de Twitch sigue vinculada en tu sesión.",
    };
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { username: true },
  });

  if (!profile) {
    return {
      ok: false,
      error: "No encontramos tu perfil.",
    };
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.profile.update({
        where: { id: user.id },
        data: {
          twitchUsername: null,
          twitchUserId: null,
        },
      });

      await tx.streamStatus.updateMany({
        where: { userId: user.id },
        data: {
          isLive: false,
          streamTitle: null,
          gameName: null,
          source: "TWITCH_WEBHOOK",
        },
      });
    });
  } catch (error) {
    console.error("Error clearing unlinked Twitch profile:", error);
    return {
      ok: false,
      error: "No pudimos limpiar el vínculo de Twitch.",
    };
  }

  revalidatePath("/");
  revalidatePath("/twitch");
  revalidatePath(`/u/${profile.username}`);

  return { ok: true };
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

export async function deleteOwnAccount(
  confirmation: string,
): Promise<DeleteOwnAccountResult> {
  const parsedInput = deleteOwnAccountSchema.safeParse({ confirmation });
  if (!parsedInput.success) {
    return {
      ok: false,
      error:
        parsedInput.error.issues[0]?.message ??
        "Escribí tu username para confirmar.",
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
      error: "Necesitás iniciar sesión para eliminar tu cuenta.",
    };
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { id: true, username: true },
  });

  if (!profile) {
    return {
      ok: false,
      error: "No encontramos un perfil asociado a tu cuenta.",
    };
  }

  const exactUsernameSchema = z
    .string()
    .transform((value) => value.trim().replace(/^@/, ""))
    .refine((value) => value === profile.username, {
      message: `Escribí "${profile.username}" exactamente para confirmar.`,
    });

  const confirmed = exactUsernameSchema.safeParse(parsedInput.data.confirmation);
  if (!confirmed.success) {
    return {
      ok: false,
      error:
        confirmed.error.issues[0]?.message ??
        "El username ingresado no coincide con tu perfil.",
    };
  }

  const adminResult = createAdminClient();
  if (!adminResult.ok) {
    return {
      ok: false,
      error: adminResult.error,
    };
  }

  const adminClient = adminResult.client;

  // Limpieza best-effort en Storage bajo la carpeta ${user.id}.
  try {
    await Promise.all(
      ACCOUNT_STORAGE_BUCKETS.map((bucket) =>
        purgeUserStorageBucket(adminClient, bucket, user.id),
      ),
    );
  } catch (storageError) {
    console.error("Error cleaning user storage objects:", storageError);
  }

  // En prisma/schema.prisma todas las relaciones apuntando a Profile tienen onDelete: Cascade.
  try {
    await prisma.$transaction(async (tx) => {
      await tx.profile.delete({
        where: { id: user.id },
      });
    });
  } catch (dbError) {
    if (
      !(
        dbError instanceof Prisma.PrismaClientKnownRequestError &&
        dbError.code === "P2025"
      )
    ) {
      console.error("Error deleting user profile:", dbError);
      return {
        ok: false,
        error: "No pudimos eliminar tus datos de la base de datos.",
      };
    }
  }

  const { error: deleteAuthError } = await adminClient.auth.admin.deleteUser(
    user.id,
  );

  if (deleteAuthError && deleteAuthError.status !== 404) {
    console.error("Error deleting auth user:", deleteAuthError);
    return {
      ok: false,
      error: "No pudimos eliminar tu usuario de autenticación.",
    };
  }

  try {
    await supabase.auth.signOut();
  } catch (signOutError) {
    console.error("Error signing out deleted user:", signOutError);
  }

  revalidatePath("/", "layout");
  redirect("/");
}
