import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CreatePostForm } from "@/components/posts/create-post-form";
import { PostFeedSection } from "@/components/posts/post-feed-section";
import { LiveRadarStrip } from "@/components/streams/live-radar-strip";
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
      <section className="w-full max-w-4xl rounded-2xl border border-line bg-surface p-6 shadow-glow sm:p-8">
        <p className="font-mono text-xs uppercase tracking-widest text-accent">
          Telemetry // Community
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-fg sm:text-4xl">
          SimuHub
        </h1>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-muted">
          Clips, incidentes y setups de la comunidad simracing. Iniciá sesión o
          registrate para publicar, votar y avisar cuando salís en vivo.
        </p>

        <div className="mt-6">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-on-accent transition hover:bg-accent/85 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg"
          >
            Ir a Login / Registro
          </Link>
        </div>
      </section>
    );
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: {
      username: true,
      role: true,
      streamStatus: {
        select: { isLive: true, source: true },
      },
    },
  });

  if (!profile) {
    redirect("/onboarding");
  }

  const isLive = profile.streamStatus?.isLive ?? false;

  return (
    <section className="w-full max-w-4xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-fg">@{profile.username}</span>
          <span className="rounded-full border border-accent/50 bg-accent-soft px-2.5 py-0.5 font-mono text-[11px] font-semibold text-fg">
            {profile.role}
          </span>
        </div>

        <Link
          href="/twitch"
          className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-1.5 font-mono text-xs text-fg transition hover:border-accent"
        >
          <span
            className={`h-2 w-2 rounded-full ${isLive ? "bg-live" : "bg-muted"}`}
          />
          {isLive ? "EN VIVO" : "OFFLINE"} ·{" "}
          {formatStreamSource(profile.streamStatus?.source)}
          <span className="text-muted">Configurar →</span>
        </Link>
      </div>

      <CreatePostForm />
    </section>
  );
}

function LiveRadarSkeleton() {
  return (
    <div className="w-full max-w-4xl animate-pulse rounded-2xl border border-line bg-surface p-4">
      <div className="h-4 w-40 rounded bg-surface-2" />
      <div className="mt-3 flex gap-2">
        <div className="h-8 w-32 rounded-full bg-surface-2" />
        <div className="h-8 w-28 rounded-full bg-surface-2" />
      </div>
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="w-full max-w-4xl animate-pulse rounded-2xl border border-line bg-surface p-5">
      <div className="h-6 w-44 rounded bg-surface-2" />
      <div className="mt-4 h-10 w-full rounded-xl bg-surface-2" />
    </div>
  );
}

function PostFeedSkeleton() {
  return (
    <div className="w-full max-w-4xl animate-pulse rounded-2xl border border-line bg-surface p-8">
      <div className="h-6 w-48 rounded bg-surface-2" />
      <div className="mt-4 flex gap-2">
        <div className="h-8 w-20 rounded-full bg-surface-2" />
        <div className="h-8 w-20 rounded-full bg-surface-2" />
        <div className="h-8 w-24 rounded-full bg-surface-2" />
      </div>
      <div className="mt-6 space-y-4">
        <div className="h-32 rounded-xl bg-surface-2" />
        <div className="h-32 rounded-xl bg-surface-2" />
      </div>
    </div>
  );
}

export default function HomePage(props: PageProps<"/">) {
  return (
    <main className="flex flex-1 flex-col items-center gap-5 px-4 py-8">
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
