"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  getServerTwitchIdentity,
  syncProfileFromTwitchAuth,
  syncTwitchChannelLiveState,
} from "@/lib/twitch-sync";

export type SyncTwitchStatusResult = {
  ok: boolean;
  message?: string;
  error?: string;
};

export async function syncTwitchStatusAction(): Promise<SyncTwitchStatusResult> {
  const { user } = await getServerTwitchIdentity();

  if (!user) {
    return {
      ok: false,
      error: "Necesitás iniciar sesión para sincronizar tu Twitch.",
    };
  }

  try {
    await syncProfileFromTwitchAuth(user);
  } catch (error) {
    console.error("Error actualizando identidad de Twitch:", error);
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: {
      username: true,
      twitchUsername: true,
      twitchUserId: true,
    },
  });

  if (!profile) {
    return {
      ok: false,
      error: "Completá tu perfil de piloto antes de sincronizar Twitch.",
    };
  }

  if (!profile.twitchUsername && !profile.twitchUserId) {
    return {
      ok: false,
      error: "Tu cuenta no tiene un canal de Twitch vinculado.",
    };
  }

  const syncResult = await syncTwitchChannelLiveState({
    userId: user.id,
    twitchUsername: profile.twitchUsername,
    twitchUserId: profile.twitchUserId,
  });

  if (!syncResult.ok) {
    return {
      ok: false,
      error:
        syncResult.error ??
        "No pudimos sincronizar con Twitch en este momento.",
    };
  }

  revalidatePath("/");
  revalidatePath("/twitch");
  revalidatePath(`/u/${profile.username}`);

  return {
    ok: true,
    message: syncResult.isLive
      ? "Sincronizado: tu canal figura en vivo en Twitch."
      : "Canal sincronizado con detección automática.",
  };
}
