import type { User } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { sanitizeNextPath } from "@/lib/auth-redirect";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { ensureTwitchEventSub } from "@/lib/twitch";
import {
  cleanHandle,
  getTwitchIdentity,
  type TwitchIdentity,
} from "@/lib/twitch-identity";

const callbackParamsSchema = z.object({
  code: z.string().min(1).max(4096),
});

type SyncOutcome = {
  outcome: "ready" | "onboarding";
  twitchUserId: string | null;
};

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function randomSuffix(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 4);
}

async function fillMissingProfileFields(
  existing: {
    twitchUsername: string | null;
    twitchUserId: string | null;
    avatarUrl: string | null;
  },
  userId: string,
  identity: TwitchIdentity,
): Promise<string | null> {
  const data: {
    twitchUserId?: string;
    twitchUsername?: string;
    avatarUrl?: string;
  } = {};

  // twitchUserId solo se completa si es coherente con el canal que ya figura
  // en el perfil (o si no hay ninguno): evita mapear el id de una cuenta a
  // otro canal elegido a mano.
  const channelMatches =
    !existing.twitchUsername ||
    existing.twitchUsername.toLowerCase() === identity.twitchUsername;

  if (!existing.twitchUserId && identity.twitchUserId && channelMatches) {
    data.twitchUserId = identity.twitchUserId;
  }
  if (!existing.twitchUsername && identity.twitchUsername) {
    data.twitchUsername = identity.twitchUsername;
  }
  if (!existing.avatarUrl && identity.avatarUrl) {
    data.avatarUrl = identity.avatarUrl;
  }

  let appliedTwitchUserId = existing.twitchUserId;

  if (Object.keys(data).length > 0) {
    try {
      await prisma.profile.update({ where: { id: userId }, data });
      appliedTwitchUserId = data.twitchUserId ?? appliedTwitchUserId;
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

  return appliedTwitchUserId;
}

async function createProfileFromTwitch(
  userId: string,
  identity: TwitchIdentity,
): Promise<SyncOutcome> {
  const base = identity.twitchUsername
    ? cleanHandle(identity.twitchUsername)
    : null;

  if (!base) {
    return { outcome: "onboarding", twitchUserId: null };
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
      // Profile + StreamStatus: dos tablas => una sola transacción.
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
          data: { userId, isLive: false, source: "MANUAL" },
        });
      });

      return { outcome: "ready", twitchUserId };
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error;
      }

      const alreadyCreated = await prisma.profile.findUnique({
        where: { id: userId },
        select: { id: true },
      });

      if (alreadyCreated) {
        return { outcome: "ready", twitchUserId: null };
      }
      // username ocupado: probar el siguiente candidato.
    }
  }

  return { outcome: "onboarding", twitchUserId: null };
}

async function syncProfileFromTwitch(user: User): Promise<SyncOutcome> {
  const identity = getTwitchIdentity(user);

  const existing = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { twitchUsername: true, twitchUserId: true, avatarUrl: true },
  });

  if (existing) {
    if (!identity) {
      return { outcome: "ready", twitchUserId: existing.twitchUserId };
    }

    const twitchUserId = await fillMissingProfileFields(
      existing,
      user.id,
      identity,
    );
    return { outcome: "ready", twitchUserId };
  }

  if (!identity) {
    return { outcome: "onboarding", twitchUserId: null };
  }

  return createProfileFromTwitch(user.id, identity);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams, origin } = request.nextUrl;
  const next = sanitizeNextPath(searchParams.get("next"));

  const loginError = () =>
    NextResponse.redirect(new URL("/login?error=oauth", origin));

  const parsed = callbackParamsSchema.safeParse({
    code: searchParams.get("code") ?? undefined,
  });

  if (!parsed.success) {
    return loginError();
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(
    parsed.data.code,
  );

  if (error || !data.user) {
    return loginError();
  }

  let destination = next;

  try {
    const result = await syncProfileFromTwitch(data.user);

    if (result.outcome === "onboarding") {
      destination = "/onboarding";
    }

    if (result.twitchUserId) {
      // Fail-soft: ensureTwitchEventSub nunca lanza ni frena el login.
      await ensureTwitchEventSub(result.twitchUserId);
    }
  } catch (syncError) {
    // La sesión ya es válida: si falla el perfil, el Home/onboarding lo resuelven.
    console.error("Error sincronizando perfil desde Twitch:", syncError);
  }

  return NextResponse.redirect(new URL(destination, origin));
}
