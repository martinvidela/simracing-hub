import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { signOutAction } from "@/actions/auth";
import { CreatePostForm } from "@/components/posts/create-post-form";
import { PostFeedSection } from "@/components/posts/post-feed-section";
import { LiveRadarStrip } from "@/components/streams/live-radar-strip";
import { StreamStatusForm } from "@/components/streams/stream-status-form";
import { SyncTwitchButton } from "@/components/streams/sync-twitch-button";
import { prisma } from "@/lib/prisma";
import { formatStreamSource } from "@/lib/stream-source";
import { createClient } from "@/lib/supabase/server";

async function HomeGate() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <section className="w-full max-w-4xl rounded-2xl border border-[#7B2FFF]/40 bg-[#2A0F4F]/60 p-8 shadow-[0_0_60px_-15px_rgba(123,47,255,0.45)] backdrop-blur-md">
        <div className="flex items-center justify-between border-b border-[#7B2FFF]/30 pb-4">
          <span className="font-mono text-xs uppercase tracking-widest text-[#7B2FFF]">
            Telemetry // Standby
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-[#7B2FFF]/40 bg-black/70 px-3 py-1 font-mono text-xs text-white/75">
            <span className="h-2 w-2 rounded-full bg-white/40" />
            GUEST
          </span>
        </div>

        <h1 className="mt-6 text-3xl font-bold tracking-tight text-white sm:text-4xl">
          SimuHub
        </h1>
        <p className="mt-3 text-base leading-relaxed text-white/75">
          Centro de telemetría y comunidad privada. Iniciá sesión o registrate
          para configurar tu perfil de piloto, publicar en el feed y avisar
          cuando salís en vivo.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-xl bg-[#7B2FFF] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#8E4DFF] focus:outline-none focus:ring-2 focus:ring-[#7B2FFF] focus:ring-offset-2 focus:ring-offset-black"
          >
            Ir a Login / Registro
          </Link>
        </div>
      </section>
    );
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    include: {
      streamStatus: true,
    },
  });

  if (!profile) {
    redirect("/onboarding");
  }

  return (
    <section className="w-full max-w-4xl rounded-2xl border border-[#7B2FFF]/40 bg-[#2A0F4F]/60 p-6 shadow-[0_0_60px_-15px_rgba(123,47,255,0.5)] backdrop-blur-md sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#7B2FFF]/30 pb-5">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#7B2FFF]">
            Telemetry // Connected
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            @{profile.username}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <span className="rounded-full border border-[#7B2FFF] bg-[#7B2FFF]/20 px-3 py-1 font-mono text-xs font-semibold text-white">
            {profile.role}
          </span>
          <form action={signOutAction}>
            <button
              type="submit"
              className="rounded-xl border border-[#7B2FFF]/50 bg-black/70 px-4 py-2 font-mono text-xs font-semibold text-white transition hover:border-[#7B2FFF] hover:bg-[#7B2FFF]/20"
            >
              Cerrar sesión
            </button>
          </form>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-[#7B2FFF]/30 bg-black/70 p-4">
          <p className="font-mono text-[11px] uppercase tracking-wider text-white/55">
            Email de sesión
          </p>
          <p className="mt-1 break-all font-mono text-sm text-white">
            {user.email}
          </p>
        </div>

        <div className="rounded-xl border border-[#7B2FFF]/30 bg-black/70 p-4">
          <p className="font-mono text-[11px] uppercase tracking-wider text-white/55">
            Nombre en iRacing
          </p>
          <p className="mt-1 text-sm font-medium text-white">
            {profile.iracingName ?? "Sin configurar"}
          </p>
        </div>

        <div className="rounded-xl border border-[#7B2FFF]/30 bg-black/70 p-4">
          <p className="font-mono text-[11px] uppercase tracking-wider text-white/55">
            Canal de Twitch
          </p>
          <p className="mt-1 font-mono text-sm text-white">
            {profile.twitchUsername ? `@${profile.twitchUsername}` : "Sin vincular"}
          </p>
        </div>

        <div className="rounded-xl border border-[#7B2FFF]/30 bg-black/70 p-4">
          <p className="font-mono text-[11px] uppercase tracking-wider text-white/55">
            Estado de Stream (Radar)
          </p>
          <div className="mt-1 flex items-center gap-2 font-mono text-sm text-white">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                profile.streamStatus?.isLive ? "bg-emerald-400" : "bg-white/35"
              }`}
            />
            <span>
              {profile.streamStatus?.isLive ? "EN VIVO" : "OFFLINE"} ·{" "}
              {formatStreamSource(profile.streamStatus?.source)}
            </span>
          </div>
        </div>
      </div>

      <StreamStatusForm
        initialIsLive={profile.streamStatus?.isLive ?? false}
        initialStreamTitle={profile.streamStatus?.streamTitle ?? null}
        initialGameName={profile.streamStatus?.gameName ?? "iRacing"}
      />

      <SyncTwitchButton hasTwitchUsername={Boolean(profile.twitchUsername)} />

      <CreatePostForm />

      <div className="mt-6 rounded-xl border border-[#7B2FFF]/25 bg-black/50 px-4 py-3 font-mono text-xs text-white/60">
        PROFILE_ID: {profile.id}
      </div>
    </section>
  );
}

function LiveRadarSkeleton() {
  return (
    <div className="w-full max-w-4xl rounded-2xl border border-[#7B2FFF]/30 bg-[#2A0F4F]/40 p-5 animate-pulse">
      <div className="h-4 w-40 rounded bg-[#7B2FFF]/30" />
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="h-24 rounded-xl bg-black/50" />
        <div className="h-24 rounded-xl bg-black/50" />
        <div className="h-24 rounded-xl bg-black/50" />
      </div>
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="w-full max-w-4xl rounded-2xl border border-[#7B2FFF]/30 bg-[#2A0F4F]/40 p-8 animate-pulse">
      <div className="h-6 w-44 rounded bg-[#7B2FFF]/30" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="h-20 rounded-xl bg-black/50" />
        <div className="h-20 rounded-xl bg-black/50" />
      </div>
    </div>
  );
}

function PostFeedSkeleton() {
  return (
    <div className="w-full max-w-4xl rounded-2xl border border-[#7B2FFF]/30 bg-[#2A0F4F]/40 p-8 animate-pulse">
      <div className="h-6 w-48 rounded bg-[#7B2FFF]/30" />
      <div className="mt-4 flex gap-2">
        <div className="h-8 w-20 rounded-full bg-black/50" />
        <div className="h-8 w-20 rounded-full bg-black/50" />
        <div className="h-8 w-24 rounded-full bg-black/50" />
      </div>
      <div className="mt-6 space-y-4">
        <div className="h-32 rounded-xl bg-black/50" />
        <div className="h-32 rounded-xl bg-black/50" />
      </div>
    </div>
  );
}

export default function HomePage(props: PageProps<"/">) {
  return (
    <main className="flex flex-1 flex-col items-center gap-6 px-4 py-10">
      <Suspense fallback={<LiveRadarSkeleton />}>
        <LiveRadarStrip />
      </Suspense>

      <Suspense fallback={<HomeSkeleton />}>
        <HomeGate />
      </Suspense>

      <Suspense fallback={<PostFeedSkeleton />}>
        <PostFeedSection searchParamsPromise={props.searchParams} />
      </Suspense>
    </main>
  );
}
