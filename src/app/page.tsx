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
      <section className="animate-enter w-full max-w-4xl min-w-0 rounded-2xl border border-line bg-surface p-5 shadow-glow sm:p-8">
        <p className="font-mono text-xs uppercase tracking-widest text-muted">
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
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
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
    <section className="animate-enter w-full max-w-4xl min-w-0 space-y-3">
      <div className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-surface px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <span className="truncate font-semibold text-fg">
            @{profile.username}
          </span>
          <span className="rounded-full border border-line bg-surface-2 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-muted">
            {profile.role}
          </span>
        </div>

        <Link
          href="/twitch"
          className="inline-flex min-h-[44px] max-w-full flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-1.5 font-mono text-xs text-fg transition-[transform,opacity,border-color,background-color] duration-150 hover:bg-surface active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:rounded-lg"
        >
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${isLive ? "bg-live" : "bg-muted"}`}
          />
          <span>
            {isLive ? "EN VIVO" : "OFFLINE"} ·{" "}
            {formatStreamSource(profile.streamStatus?.source)}
          </span>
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
    <div className="w-full max-w-2xl min-w-0 animate-pulse space-y-4">
      <div className="h-6 w-28 rounded bg-surface" />
      <div className="flex gap-2 overflow-hidden">
        <div className="h-9 w-16 shrink-0 rounded-full bg-surface" />
        <div className="h-9 w-20 shrink-0 rounded-full bg-surface" />
        <div className="h-9 w-24 shrink-0 rounded-full bg-surface" />
      </div>
      <div className="border-t border-line">
        <div className="border-b border-line py-5">
          <div className="h-4 w-44 rounded bg-surface" />
          <div className="mt-3 h-6 w-3/4 rounded bg-surface" />
        </div>
        <div className="border-b border-line py-5">
          <div className="h-4 w-40 rounded bg-surface" />
          <div className="mt-3 h-6 w-2/3 rounded bg-surface" />
        </div>
      </div>
    </div>
  );
}

export default function HomePage(props: PageProps<"/">) {
  return (
    <main className="flex flex-1 flex-col items-center gap-5 px-3 py-6 sm:px-4 sm:py-8">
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
