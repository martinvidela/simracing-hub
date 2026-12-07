"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import {
  ensureTwitchEventSub,
  getTwitchLiveStream,
  getTwitchUserByLogin,
} from "@/lib/twitch";
import { streamStatusSchema } from "@/validators/stream";

export type StreamActionState = {
  error?: string;
  successMessage?: string;
  fieldErrors?: {
    isLive?: string[];
    streamTitle?: string[];
    gameName?: string[];
  };
};

function parseBooleanFormValue(raw: FormDataEntryValue | null): unknown {
  if (raw === "true" || raw === "on") {
    return true;
  }
  if (raw === "false" || raw === "off") {
    return false;
  }
  return raw;
}

export async function updateStreamStatus(
  _prevState: StreamActionState,
  formData: FormData,
): Promise<StreamActionState> {
  const rawInput = {
    isLive: parseBooleanFormValue(formData.get("isLive")),
    streamTitle: formData.get("streamTitle"),
    gameName: formData.get("gameName"),
  };

  const parsed = streamStatusSchema.safeParse(rawInput);

  if (!parsed.success) {
    const flattened = z.flattenError(parsed.error);
    return {
      error: "Revisá los datos del radar antes de guardar.",
      fieldErrors: {
        isLive: flattened.fieldErrors.isLive,
        streamTitle: flattened.fieldErrors.streamTitle,
        gameName: flattened.fieldErrors.gameName,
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
      error: "Necesitás iniciar sesión para actualizar tu radar en vivo.",
    };
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { id: true },
  });

  if (!profile) {
    return {
      error: "Completá tu perfil de piloto antes de actualizar tu estado en vivo.",
    };
  }

  const resolvedTitle = parsed.data.streamTitle ?? null;
  const resolvedGameName = parsed.data.gameName ?? "iRacing";

  try {
    await prisma.streamStatus.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        isLive: parsed.data.isLive,
        streamTitle: resolvedTitle,
        gameName: resolvedGameName,
        source: "MANUAL",
      },
      update: {
        isLive: parsed.data.isLive,
        streamTitle: resolvedTitle,
        gameName: resolvedGameName,
        source: "MANUAL",
      },
    });
  } catch (error) {
    console.error("Error updating stream status:", error);
    return {
      error: "No pudimos actualizar tu estado en vivo. Intentá de nuevo.",
    };
  }

  revalidatePath("/");
  revalidatePath("/twitch");

  return {
    successMessage: parsed.data.isLive
      ? "Radar activado: figurás EN VIVO en el paddock."
      : "Radar actualizado: pasaste a OFFLINE.",
  };
}

export type SyncTwitchActionState = {
  error?: string;
  successMessage?: string;
};

export async function syncMyTwitchStatus(
  _prevState: SyncTwitchActionState,
  _formData: FormData,
): Promise<SyncTwitchActionState> {
  void _formData;

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Necesit�s iniciar sesi�n para sincronizar Twitch." };
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { id: true, twitchUsername: true, twitchUserId: true },
  });

  if (!profile) {
    return {
      error: "Complet� tu perfil de piloto antes de sincronizar Twitch.",
    };
  }

  if (!profile.twitchUsername) {
    return {
      error: "Tu perfil no tiene un usuario de Twitch configurado.",
    };
  }

  // Llamadas de red a Twitch fuera de la transacci�n de base de datos.
  let twitchUserId: string;
  let live: { title: string; gameName: string } | null;

  try {
    const twitchUser = await getTwitchUserByLogin(profile.twitchUsername);

    if (!twitchUser) {
      return {
        error: `No encontramos el canal de Twitch "${profile.twitchUsername}".`,
      };
    }

    twitchUserId = twitchUser.id;
    await ensureTwitchEventSub(twitchUserId);
    live = await getTwitchLiveStream(twitchUserId);
  } catch (error) {
    console.error("Error sincronizando con Twitch:", error);
    return {
      error: "No pudimos consultar Twitch en este momento. Intent� de nuevo.",
    };
  }

  try {
    // Profile + StreamStatus: dos tablas => una sola transacci�n.
    await prisma.$transaction(async (tx) => {
      if (profile.twitchUserId !== twitchUserId) {
        await tx.profile.update({
          where: { id: user.id },
          data: { twitchUserId },
        });
      }

      if (live) {
        await tx.streamStatus.upsert({
          where: { userId: user.id },
          create: {
            userId: user.id,
            isLive: true,
            streamTitle: live.title,
            gameName: live.gameName || "iRacing",
            source: "TWITCH_WEBHOOK",
          },
          update: {
            isLive: true,
            streamTitle: live.title,
            gameName: live.gameName || "iRacing",
            source: "TWITCH_WEBHOOK",
          },
        });
      } else {
        await tx.streamStatus.upsert({
          where: { userId: user.id },
          create: {
            userId: user.id,
            isLive: false,
            gameName: "iRacing",
            source: "TWITCH_WEBHOOK",
          },
          update: {
            isLive: false,
            source: "TWITCH_WEBHOOK",
          },
        });
      }
    });
  } catch (error) {
    console.error("Error guardando estado sincronizado de Twitch:", error);
    return { error: "No pudimos guardar el estado sincronizado." };
  }

  revalidatePath("/");
  revalidatePath("/twitch");

  return {
    successMessage: live
      ? "Sincronizado: Twitch indica que est�s EN VIVO."
      : "Sincronizado: Twitch indica que est�s OFFLINE.",
  };
}
