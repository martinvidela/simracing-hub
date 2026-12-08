import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ProfileAppearanceForm } from "@/components/profile/profile-appearance-form";
import { ProfileWall } from "@/components/profile/profile-wall";
import { prisma } from "@/lib/prisma";
import { getPublicProfileByUsername } from "@/lib/queries/profile";
import { createClient } from "@/lib/supabase/server";
import { isSafeHttpUrl, POST_CATEGORY_LABELS } from "@/validators/post";

const TWITCH_USERNAME_REGEX = /^[a-zA-Z0-9_]{3,25}$/;

const activityDateFormatter = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
});

type PublicProfileGateProps = {
  paramsPromise: Promise<{ username: string }>;
};

async function PublicProfileGate({ paramsPromise }: PublicProfileGateProps) {
  await connection();

  const { username } = await paramsPromise;
  let decodedUsername: string;
  try {
    decodedUsername = decodeURIComponent(username);
  } catch {
    notFound();
  }

  const supabase = await createClient();
  const [
    profileData,
    {
      data: { user },
    },
  ] = await Promise.all([
    getPublicProfileByUsername(decodedUsername),
    supabase.auth.getUser(),
  ]);

  if (!profileData) {
    notFound();
  }

  const viewerProfile = user
    ? await prisma.profile.findUnique({
        where: { id: user.id },
        select: { id: true },
      })
    : null;

  const { profile, recentPosts, recentComments, wallComments } = profileData;
  const isOwner = Boolean(user && user.id === profile.id);
  const safeBannerUrl = isSafeHttpUrl(profile.bannerUrl)
    ? profile.bannerUrl
    : null;
  const safeAvatarUrl = isSafeHttpUrl(profile.avatarUrl)
    ? profile.avatarUrl
    : null;
  const hasValidTwitch =
    profile.twitchUsername !== null &&
    TWITCH_USERNAME_REGEX.test(profile.twitchUsername);
  const isLive = profile.streamStatus?.isLive ?? false;
  const initials = profile.username.slice(0, 2).toUpperCase();

  return (
    <div className="w-full max-w-4xl space-y-6">
      <article className="overflow-hidden rounded-2xl border border-line bg-surface shadow-glow">
        <div className="relative h-40 w-full border-b border-line bg-surface-2 sm:h-52">
          {safeBannerUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={safeBannerUrl}
              alt={`Banner de ${profile.username}`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-end justify-end bg-surface-2 p-4">
              <span className="font-mono text-[11px] uppercase tracking-widest text-muted/60">
                SimuHub // Driver Card
              </span>
            </div>
          )}
        </div>

        <div className="px-6 pb-6 sm:px-8 sm:pb-8">
          <div className="-mt-10 flex flex-wrap items-end justify-between gap-4 sm:-mt-12">
            <div className="flex items-end gap-4">
              {safeAvatarUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={safeAvatarUrl}
                  alt={profile.username}
                  className="relative z-10 h-20 w-20 rounded-2xl border-4 border-surface bg-surface-2 object-cover sm:h-24 sm:w-24"
                />
              ) : (
                <div className="relative z-10 flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-surface bg-surface-2 font-mono text-2xl font-bold text-fg sm:h-24 sm:w-24">
                  {initials}
                </div>
              )}

              <div className="pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold tracking-tight text-fg sm:text-3xl">
                    @{profile.username}
                  </h1>
                  <span className="rounded-full border border-accent/50 bg-accent-soft px-2.5 py-0.5 font-mono text-[11px] font-semibold text-fg">
                    {profile.role}
                  </span>
                </div>

                {profile.iracingName && (
                  <p className="mt-0.5 font-mono text-xs text-muted">
                    iRacing: {profile.iracingName}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isLive && (
                <span className="inline-flex items-center gap-2 rounded-full border border-live/50 bg-live/15 px-3 py-1 font-mono text-xs font-semibold text-live">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-live opacity-75 motion-reduce:animate-none" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-live" />
                  </span>
                  EN VIVO
                </span>
              )}

              {hasValidTwitch && (
                <a
                  href={`https://twitch.tv/${profile.twitchUsername}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-accent/50 bg-accent-soft px-3 py-1.5 font-mono text-xs font-semibold text-fg transition hover:bg-accent hover:text-on-accent"
                >
                  twitch.tv/{profile.twitchUsername} ↗
                </a>
              )}
            </div>
          </div>

          {isLive && (
            <div className="mt-4 rounded-xl border border-live/40 bg-surface-2 px-4 py-2.5 font-mono text-xs text-fg">
              <span className="font-semibold text-live">Transmitiendo ahora:</span>{" "}
              {profile.streamStatus?.streamTitle ?? "Stream en vivo"}{" "}
              <span className="text-muted">
                · {profile.streamStatus?.gameName ?? "iRacing"}
              </span>
            </div>
          )}

          <div className="mt-5 rounded-xl border border-line bg-surface-2 p-4">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted">
              Bio
            </p>
            <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-fg">
              {profile.bio ?? "Este piloto todavía no escribió su bio."}
            </p>
          </div>
        </div>
      </article>

      {isOwner && <ProfileAppearanceForm initialBio={profile.bio} />}

      <section
        aria-label="Actividad reciente"
        className="grid gap-6 md:grid-cols-2"
      >
        <div className="rounded-2xl border border-line bg-surface p-5 shadow-glow">
          <p className="font-mono text-[11px] uppercase tracking-widest text-accent">
            Recent Posts
          </p>
          <h2 className="mt-0.5 text-lg font-bold text-fg">
            Últimos posts creados
          </h2>

          {recentPosts.length === 0 ? (
            <p className="mt-4 font-mono text-xs text-muted">
              Todavía no publicó posts en el paddock.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {recentPosts.map((post) => (
                <li
                  key={post.id}
                  className="rounded-xl border border-line bg-surface-2 p-3.5 transition hover:border-accent"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded border border-accent/50 bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-fg">
                      {POST_CATEGORY_LABELS[post.category]}
                    </span>
                    <time
                      dateTime={post.createdAt.toISOString()}
                      className="font-mono text-[11px] text-muted"
                    >
                      {activityDateFormatter.format(post.createdAt)}
                    </time>
                  </div>

                  <Link
                    href={`/post/${post.id}`}
                    className="mt-2 block text-sm font-semibold text-fg transition hover:text-accent"
                  >
                    {post.title}
                  </Link>

                  <p className="mt-1.5 font-mono text-[11px] tabular-nums text-muted">
                    Puntaje: {post.score} · {post._count.comments}{" "}
                    {post._count.comments === 1 ? "comentario" : "comentarios"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-surface p-5 shadow-glow">
          <p className="font-mono text-[11px] uppercase tracking-widest text-accent">
            Recent Comments
          </p>
          <h2 className="mt-0.5 text-lg font-bold text-fg">
            Últimos comentarios en posts
          </h2>

          {recentComments.length === 0 ? (
            <p className="mt-4 font-mono text-xs text-muted">
              Todavía no comentó en publicaciones.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {recentComments.map((comment) => (
                <li
                  key={comment.id}
                  className="rounded-xl border border-line bg-surface-2 p-3.5 transition hover:border-accent"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded border border-accent/50 bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-fg">
                      {POST_CATEGORY_LABELS[comment.post.category]}
                    </span>
                    <time
                      dateTime={comment.createdAt.toISOString()}
                      className="font-mono text-[11px] text-muted"
                    >
                      {activityDateFormatter.format(comment.createdAt)}
                    </time>
                  </div>

                  <Link
                    href={`/post/${comment.post.id}`}
                    className="mt-2 block truncate text-xs font-semibold text-accent hover:underline"
                  >
                    En: {comment.post.title}
                  </Link>

                  <p className="mt-1 line-clamp-2 text-sm text-fg">
                    {comment.content}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <ProfileWall
        profileId={profile.id}
        comments={wallComments}
        currentUserId={user?.id ?? null}
        viewerHasProfile={Boolean(viewerProfile)}
      />
    </div>
  );
}

function PublicProfileSkeleton() {
  return (
    <div className="w-full max-w-4xl space-y-6 animate-pulse">
      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="h-44 w-full bg-surface-2" />
        <div className="p-8">
          <div className="h-7 w-48 rounded bg-accent-soft" />
          <div className="mt-4 h-16 w-full rounded-xl bg-surface-2" />
        </div>
      </div>
    </div>
  );
}

export default function PublicProfilePage(props: PageProps<"/u/[username]">) {
  return (
    <main className="flex flex-1 flex-col items-center px-4 py-8">
      <Suspense fallback={<PublicProfileSkeleton />}>
        <PublicProfileGate paramsPromise={props.params} />
      </Suspense>
    </main>
  );
}
