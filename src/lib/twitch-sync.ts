import type { User } from "@supabase/supabase-js";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import {
  ensureTwitchEventSub,
  getTwitchLiveStream,
  getTwitchUserByLogin,
} from "@/lib/twitch";
import {
  cleanHandle,
  getTwitchIdentity,
  type TwitchIdentity,
} from "@/lib/twitch-identity";

export type ServerTwitchIdentityResult = {
  user: User | null;
  identity: TwitchIdentity | null;
};

export type SyncTwitchOutcome = {
  outcome: "ready" | "onboarding";
  twitchUserId: string | null;
  twitchUsername: string | null;
};

export type SyncTwitchChannelResult = {
  ok: boolean;
  isLive: boolean;
  resolvedTwitchUserId: string | null;
  error?: string;
};

const USERNAME_METADATA_REGEX = /^[a-zA-Z0-9_-]{3,24}$/;

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function randomSuffix(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 4);
}

export function hasOtherAuthIdentity(user: User): boolean {
  if (user.identities?.some((candidate) => candidate.provider !== "twitch")) {
    return true;
  }

  const providers = user.app_metadata?.providers;
  return (
    Array.isArray(providers) &&
    providers.some((provider) => provider !== "twitch")
  );
}

// Helper de servidor: autentica con supabase.auth.getUser(), busca la identidad
// con provider === "twitch" (con fallback a user_metadata) y extrae login e ID.
export async function getServerTwitchIdentity(): Promise<ServerTwitchIdentityResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { user: null, identity: null };
  }

  return {
    user,
    identity: getTwitchIdentity(user),
  };
}

async function syncExistingProfileTwitch(
  existing: {
    twitchUsername: string | null;
    twitchUserId: string | null;
    avatarUrl: string | null;
  },
  userId: string,
  identity: TwitchIdentity,
): Promise<{ twitchUsername: string | null; twitchUserId: string | null }> {
  const data: {
    twitchUsername?: string;
    twitchUserId?: string | null;
    avatarUrl?: string;
  } = {};

  const channelChanged =
    Boolean(identity.twitchUsername) &&
    existing.twitchUsername !== identity.twitchUsername;

  if (channelChanged && identity.twitchUsername) {
    data.twitchUsername = identity.twitchUsername;
  }

  if (identity.twitchUserId) {
    const canUpdateUserId =
      Boolean(identity.twitchUsername) || !existing.twitchUsername;
    if (canUpdateUserId && existing.twitchUserId !== identity.twitchUserId) {
      data.twitchUserId = identity.twitchUserId;
    }
  } else if (channelChanged && existing.twitchUserId !== null) {
    // Limpia el ID anterior si cambió el canal y el OAuth no trajo provider_id.
    data.twitchUserId = null;
  }

  if (!existing.avatarUrl && identity.avatarUrl) {
    data.avatarUrl = identity.avatarUrl;
  }

  let appliedTwitchUsername = existing.twitchUsername;
  let appliedTwitchUserId = existing.twitchUserId;

  if (Object.keys(data).length > 0) {
    try {
      await prisma.profile.update({ where: { id: userId }, data });
      appliedTwitchUsername = data.twitchUsername ?? appliedTwitchUsername;
      appliedTwitchUserId =
        data.twitchUserId !== undefined
          ? data.twitchUserId
          : appliedTwitchUserId;
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error;
      }

      // El canal ya pertenece a otro perfil: no vincular ni id ni username.
      if (data.avatarUrl) {
        await prisma.profile.update({
          where: { id: userId },
          data: { avatarUrl: data.avatarUrl },
        });
      }
    }
  }

  return {
    twitchUsername: appliedTwitchUsername,
    twitchUserId: appliedTwitchUserId,
  };
}

async function createProfileFromTwitch(
  userId: string,
  identity: TwitchIdentity,
): Promise<SyncTwitchOutcome> {
  const base = identity.twitchUsername
    ? cleanHandle(identity.twitchUsername)
    : null;

  if (!base) {
    return {
      outcome: "onboarding",
      twitchUserId: null,
      twitchUsername: null,
    };
  }

  let twitchUsername = identity.twitchUsername;
  let twitchUserId = identity.twitchUserId;

  if (twitchUsername) {
    const owner = await prisma.profile.findUnique({
      where: { twitchUsername },
      select: { id: true },
    });

    if (owner) {
      // Canal ya reclamado por otro perfil: crear sin vincularlo.
      twitchUsername = null;
      twitchUserId = null;
    }
  }

  const candidates = [
    base,
    `${base.slice(0, 15)}_${randomSuffix()}`,
    `${base.slice(0, 15)}_${randomSuffix()}`,
  ];

  for (const username of candidates) {
    try {
      await prisma.$transaction(async (tx) => {
        await tx.profile.create({
          data: {
            id: userId,
            username,
            twitchUsername,
            twitchUserId,
            avatarUrl: identity.avatarUrl,
          },
        });

        await tx.streamStatus.create({
          data: { userId, isLive: false, source: "TWITCH_WEBHOOK" },
        });
      });

      return { outcome: "ready", twitchUserId, twitchUsername };
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error;
      }

      const alreadyCreated = await prisma.profile.findUnique({
        where: { id: userId },
        select: { twitchUserId: true, twitchUsername: true },
      });

      if (alreadyCreated) {
        return {
          outcome: "ready",
          twitchUserId: alreadyCreated.twitchUserId,
          twitchUsername: alreadyCreated.twitchUsername,
        };
      }
      // username ocupado: probar el siguiente candidato.
    }
  }

  return { outcome: "onboarding", twitchUserId: null, twitchUsername: null };
}

async function createProfileFromSignupMetadata(
  user: User,
): Promise<SyncTwitchOutcome | null> {
  const rawUsername = user.user_metadata?.simuhub_username;
  if (typeof rawUsername !== "string") {
    return null;
  }

  const username = rawUsername.trim();
  if (!USERNAME_METADATA_REGEX.test(username)) {
    return null;
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.profile.create({
        data: {
          id: user.id,
          username,
        },
      });

      await tx.streamStatus.create({
        data: { userId: user.id, isLive: false, source: "TWITCH_WEBHOOK" },
      });
    });

    return { outcome: "ready", twitchUserId: null, twitchUsername: null };
  } catch (error) {
    if (!isUniqueViolation(error)) {
      throw error;
    }
    return null;
  }
}

export async function syncProfileFromTwitchAuth(
  fallbackUser?: User,
): Promise<SyncTwitchOutcome> {
  const { user: authUser, identity: authIdentity } =
    await getServerTwitchIdentity();

  const targetUser = authUser ?? fallbackUser ?? null;
  if (!targetUser) {
    return { outcome: "onboarding", twitchUserId: null, twitchUsername: null };
  }

  const identity = authUser ? authIdentity : getTwitchIdentity(targetUser);

  const existing = await prisma.profile.findUnique({
    where: { id: targetUser.id },
    select: {
      twitchUsername: true,
      twitchUserId: true,
      avatarUrl: true,
    },
  });

  if (existing) {
    if (!identity) {
      return {
        outcome: "ready",
        twitchUserId: existing.twitchUserId,
        twitchUsername: existing.twitchUsername,
      };
    }

    const synced = await syncExistingProfileTwitch(
      existing,
      targetUser.id,
      identity,
    );
    return {
      outcome: "ready",
      twitchUserId: synced.twitchUserId,
      twitchUsername: synced.twitchUsername,
    };
  }

  if (!identity) {
    const fromSignup = await createProfileFromSignupMetadata(targetUser);
    if (fromSignup) {
      return fromSignup;
    }
    return { outcome: "onboarding", twitchUserId: null, twitchUsername: null };
  }

  return createProfileFromTwitch(targetUser.id, identity);
}

// Reutiliza los helpers de src/lib/twitch.ts (solo servidor) para registrar
// EventSub y sincronizar el estado en vivo, título y categoría reales de Twitch.
export async function syncTwitchChannelLiveState(params: {
  userId: string;
  twitchUsername: string | null;
  twitchUserId: string | null;
}): Promise<SyncTwitchChannelResult> {
  const { userId, twitchUsername, twitchUserId } = params;

  if (!twitchUsername && !twitchUserId) {
    return {
      ok: false,
      isLive: false,
      resolvedTwitchUserId: null,
      error: "Tu perfil no tiene un canal de Twitch vinculado.",
    };
  }

  let resolvedUserId = twitchUserId;
  let live: { title: string; gameName: string } | null = null;

  try {
    if (!resolvedUserId && twitchUsername) {
      const twitchUser = await getTwitchUserByLogin(twitchUsername);
      if (!twitchUser) {
        return {
          ok: false,
          isLive: false,
          resolvedTwitchUserId: null,
          error: `No encontramos el canal de Twitch "${twitchUsername}".`,
        };
      }
      resolvedUserId = twitchUser.id;
    }

    if (!resolvedUserId) {
      return {
        ok: false,
        isLive: false,
        resolvedTwitchUserId: null,
        error: "No pudimos resolver el ID de Twitch del canal.",
      };
    }

    // Fail-soft: registra stream.online / stream.offline si está configurado.
    await ensureTwitchEventSub(resolvedUserId);
    live = await getTwitchLiveStream(resolvedUserId);
  } catch (error) {
    console.error("Error sincronizando canal con Twitch:", error);
    return {
      ok: false,
      isLive: false,
      resolvedTwitchUserId: resolvedUserId,
      error: "No pudimos consultar Twitch en este momento. Intentá de nuevo.",
    };
  }

  const trimmedTitle = live?.title.trim() ?? "";
  const trimmedGame = live?.gameName.trim() ?? "";
  const streamTitle = live && trimmedTitle.length > 0 ? trimmedTitle : null;
  const gameName = live && trimmedGame.length > 0 ? trimmedGame : null;

  await prisma.$transaction(async (tx) => {
    if (resolvedUserId && resolvedUserId !== twitchUserId) {
      await tx.profile.update({
        where: { id: userId },
        data: { twitchUserId: resolvedUserId },
      });
    }

    await tx.streamStatus.upsert({
      where: { userId },
      create: {
        userId,
        isLive: Boolean(live),
        streamTitle,
        gameName,
        source: "TWITCH_WEBHOOK",
      },
      update: {
        isLive: Boolean(live),
        streamTitle,
        gameName,
        source: "TWITCH_WEBHOOK",
      },
    });
  });

  return {
    ok: true,
    isLive: Boolean(live),
    resolvedTwitchUserId: resolvedUserId,
  };
}
