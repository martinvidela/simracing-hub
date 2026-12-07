import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { StreamStatusForm } from "@/components/streams/stream-status-form";
import { SyncTwitchButton } from "@/components/streams/sync-twitch-button";
import { prisma } from "@/lib/prisma";
import { formatStreamSource } from "@/lib/stream-source";
import { createClient } from "@/lib/supabase/server";

async function TwitchGate() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <section className="w-full max-w-3xl rounded-2xl border border-line bg-surface p-6 shadow-glow sm:p-8">
        <p className="font-mono text-xs uppercase tracking-widest text-accent">
          Twitch // Acceso requerido
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-fg">
          Iniciá sesión para configurar tu stream
        </h1>
        <p className="mt-2 text-sm text-muted">
          Necesitás una cuenta de SimuHub para avisar cuando salís en vivo o
          sincronizar tu canal de Twitch.
        </p>
        <Link
          href="/login"
          className="mt-5 inline-flex items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent transition hover:bg-accent/85 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg"
        >
          Ir a Login / Registro
        </Link>
      </section>
    );
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: {
      username: true,
      twitchUsername: true,
      streamStatus: {
        select: {
          isLive: true,
          streamTitle: true,
          gameName: true,
          source: true,
        },
      },
    },
  });

  if (!profile) {
    redirect("/onboarding");
  }

  const status = profile.streamStatus;
  const isLive = status?.isLive ?? false;

  return (
    <section className="w-full max-w-3xl rounded-2xl border border-line bg-surface p-6 shadow-glow sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-accent">
            Twitch // Configuración de stream
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-fg">
            @{profile.username}
          </h1>
        </div>

        <div className="flex flex-col items-start gap-1 sm:items-end">
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1 font-mono text-xs text-fg">
            <span
              className={`h-2 w-2 rounded-full ${isLive ? "bg-live" : "bg-muted"}`}
            />
            {isLive ? "EN VIVO" : "OFFLINE"} ·{" "}
            {formatStreamSource(status?.source)}
          </span>
          <span className="font-mono text-[11px] text-muted">
            {profile.twitchUsername
              ? `Canal: @${profile.twitchUsername}`
              : "Sin canal de Twitch vinculado"}
          </span>
        </div>
      </div>

      <StreamStatusForm
        initialIsLive={isLive}
        initialStreamTitle={status?.streamTitle ?? null}
        initialGameName={status?.gameName ?? "iRacing"}
      />

      <SyncTwitchButton hasTwitchUsername={Boolean(profile.twitchUsername)} />
    </section>
  );
}

function TwitchSkeleton() {
  return (
    <div className="w-full max-w-3xl animate-pulse rounded-2xl border border-line bg-surface p-8">
      <div className="h-6 w-56 rounded bg-surface-2" />
      <div className="mt-6 h-40 w-full rounded-xl bg-surface-2" />
      <div className="mt-4 h-14 w-full rounded-xl bg-surface-2" />
    </div>
  );
}

export default function TwitchPage() {
  return (
    <main className="flex flex-1 flex-col items-center px-4 py-8">
      <Suspense fallback={<TwitchSkeleton />}>
        <TwitchGate />
      </Suspense>
    </main>
  );
}
