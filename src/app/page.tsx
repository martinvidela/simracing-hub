import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CreatePostForm } from "@/components/posts/create-post-form";
import { PostFeedSection } from "@/components/posts/post-feed-section";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

async function HomeGate() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <section className="animate-enter w-full max-w-4xl min-w-0 rounded-xl border border-line bg-surface p-4 shadow-glow sm:rounded-2xl sm:p-8">
        <p className="font-mono text-xs uppercase tracking-widest text-muted">
          Telemetry // Community
        </p>
        <h1 className="mt-1.5 text-xl font-bold tracking-tight text-fg sm:mt-2 sm:text-3xl">
          SimuHub
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted sm:mt-3 sm:text-base">
          Clips, incidentes y setups de la comunidad simracing. Iniciá sesión o
          registrate para publicar, votar y conectar tu Twitch.
        </p>

        <div className="mt-4 sm:mt-6">
          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg sm:px-6 sm:py-3"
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
    },
  });

  if (!profile) {
    redirect("/onboarding");
  }

  return (
    <section className="animate-enter w-full max-w-2xl min-w-0 space-y-2.5 sm:space-y-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2 px-0.5">
        <span className="truncate text-sm font-semibold text-fg sm:text-base">
          @{profile.username}
        </span>
        <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-muted">
          {profile.role}
        </span>
      </div>

      <CreatePostForm />
    </section>
  );
}

function HomeSkeleton() {
  return (
    <div className="w-full max-w-2xl animate-pulse space-y-3">
      <div className="h-5 w-36 rounded bg-surface" />
      <div className="h-24 w-full rounded-2xl bg-surface" />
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
    <main className="flex flex-1 flex-col items-center gap-3.5 px-3.5 py-3.5 sm:gap-5 sm:px-6 sm:py-8">
      <Suspense fallback={<HomeSkeleton />}>
        <HomeGate />
      </Suspense>

      <Suspense fallback={<PostFeedSkeleton />}>
        <PostFeedSection searchParamsPromise={props.searchParams} />
      </Suspense>
    </main>
  );
}
