import { randomInt } from "node:crypto";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PlayLeaderboards } from "@/components/play/leaderboards";
import { PlayRoom } from "@/components/play/play-room";
import { prisma } from "@/lib/prisma";
import { getMinigameLeaderboards } from "@/lib/queries/minigames";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Jugar | SimuHub",
  description:
    "Salas en tiempo real de Largada de Semáforo y Clavá el Freno en SimuHub.",
};

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_CODE_REGEX = /^[A-Z0-9]{4,6}$/;

function createRandomRoomCode(length = 5): string {
  let code = "";
  for (let i = 0; i < length; i += 1) {
    code += ROOM_ALPHABET[randomInt(0, ROOM_ALPHABET.length)] ?? "A";
  }
  return code;
}

function normalizeRoomParam(raw: string | string[] | undefined): string | null {
  const first = Array.isArray(raw) ? raw[0] : raw;
  if (!first) {
    return null;
  }
  const normalized = first.trim().toUpperCase();
  return ROOM_CODE_REGEX.test(normalized) ? normalized : null;
}

async function PlayContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ sala?: string | string[] }>;
}) {
  await connection();

  const resolvedParams = await searchParamsPromise;
  const roomCode = normalizeRoomParam(resolvedParams.sala);

  if (!roomCode) {
    redirect(`/play?sala=${createRandomRoomCode(5)}`);
  }

  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    leaderboards,
  ] = await Promise.all([supabase.auth.getUser(), getMinigameLeaderboards()]);

  const profile = user
    ? await prisma.profile.findUnique({
        where: { id: user.id },
        select: {
          username: true,
          avatarUrl: true,
        },
      })
    : null;

  const currentUser = profile
    ? {
        username: profile.username,
        avatarUrl: profile.avatarUrl,
      }
    : null;

  return (
    <div className="space-y-10">
      <PlayRoom
        key={roomCode}
        initialRoomCode={roomCode}
        currentUser={currentUser}
      />
      <PlayLeaderboards data={leaderboards} />
    </div>
  );
}

function PlayFallback() {
  return (
    <div className="space-y-6">
      <div className="h-32 animate-pulse rounded-2xl border border-line bg-surface" />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="h-80 animate-pulse rounded-2xl border border-line bg-surface lg:col-span-2" />
        <div className="h-80 animate-pulse rounded-2xl border border-line bg-surface" />
      </div>
    </div>
  );
}

export default function PlayPage({
  searchParams,
}: {
  searchParams: Promise<{ sala?: string | string[] }>;
}) {
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-extrabold tracking-tight text-fg sm:text-4xl">
          Pique de minijuegos
        </h1>
        <p className="max-w-2xl text-sm text-muted">
          Probá tus reflejos en{" "}
          <span className="font-semibold text-fg">Largada de Semáforo</span> o
          calculá la distancia en{" "}
          <span className="font-semibold text-fg">Clavá el Freno</span>. Armá
          una sala, compartí el link y medite contra el resto.
        </p>
      </header>

      <Suspense fallback={<PlayFallback />}>
        <PlayContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}
