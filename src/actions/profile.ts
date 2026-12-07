"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { ensureTwitchEventSub, getTwitchUserByLogin } from "@/lib/twitch";
import { getTwitchIdentity } from "@/lib/twitch-identity";
import { onboardingProfileSchema } from "@/validators/profile";

export type OnboardingActionState = {
  error?: string;
  fieldErrors?: {
    username?: string[];
    twitchUsername?: string[];
    iracingName?: string[];
  };
};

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
