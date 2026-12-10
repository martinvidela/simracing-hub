import { randomInt } from "node:crypto";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PlayLeaderboards } from "@/components/play/leaderboards";
import { PlayRoom } from "@/components/play/play-room";
import { prisma } from "@/lib/prisma";
import {
  getMinigameLeaderboards,
  getUserMinigameBest24h,
} from "@/lib/queries/minigames";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Jugar",
  description:
    "Salas en tiempo real de Largada de Semáforo, Clavá el Freno y Pit Stop Express en SimuHub.",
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

  const [profile, initialPersonalBest24h] = user
    ? await Promise.all([
        prisma.profile.findUnique({
          where: { id: user.id },
          select: {
            username: true,
            avatarUrl: true,
          },
        }),
        getUserMinigameBest24h(user.id),
      ])
    : [null, { SEMAFORO: null, FRENO: null, PIT_STOP: null }];

  const currentUser = profile
    ? {
        id: user!.id,
        username: profile.username,
        avatarUrl: profile.avatarUrl,
      }
    : null;

  return (
    <div className="space-y-6">
      <PlayRoom
        key={roomCode}
        initialRoomCode={roomCode}
        currentUser={currentUser}
        initialPersonalBest24h={initialPersonalBest24h}
      />
      <PlayLeaderboards data={leaderboards} />
    </div>
  );
}

function PlayFallback() {
  return (
    <div className="space-y-5">
      <div className="h-12 animate-pulse border-b border-line pb-3">
        <div className="h-6 w-56 rounded bg-surface-2" />
      </div>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="h-64 animate-pulse border-b border-line pb-4">
          <div className="h-full w-full rounded-lg bg-surface-2/60" />
        </div>
        <div className="h-44 animate-pulse border-t border-line pt-4 lg:border-t-0 lg:border-l lg:pl-5 lg:pt-0">
          <div className="h-full w-full rounded-lg bg-surface-2/60" />
        </div>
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
    <main className="flex flex-1 flex-col items-center gap-3.5 px-3.5 py-3.5 sm:gap-5 sm:px-6 sm:py-8">
      <header className="animate-enter w-full max-w-4xl min-w-0 space-y-1">
        <h1 className="text-lg font-extrabold tracking-tight text-fg sm:text-2xl">
          Jugá con amigos
        </h1>
        <p className="text-sm text-muted">
          <span className="font-semibold text-fg">Largada de Semáforo</span>,{" "}
          <span className="font-semibold text-fg">Clavá el Freno</span> y{" "}
          <span className="font-semibold text-fg">Pit Stop Express</span> en la
          misma sala. Pasá el link o tirate unas rondas solo.
        </p>
      </header>

      <div className="w-full max-w-4xl min-w-0">
        <Suspense fallback={<PlayFallback />}>
          <PlayContent searchParamsPromise={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
