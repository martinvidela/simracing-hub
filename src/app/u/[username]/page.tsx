import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  ProfileActivityTabs,
  type ProfileCommentItem,
  type ProfilePostItem,
} from "@/components/profile/profile-activity-tabs";
import { ProfileHeader } from "@/components/profile/profile-header";
import { ProfileWall } from "@/components/profile/profile-wall";
import { prisma } from "@/lib/prisma";
import { getPublicProfileByUsername } from "@/lib/queries/profile";
import {
  getServerTwitchIdentity,
  hasOtherAuthIdentity,
} from "@/lib/twitch-sync";
import { isSafeHttpUrl } from "@/validators/post";

const TWITCH_USERNAME_REGEX = /^[a-zA-Z0-9_]{3,25}$/;

const memberSinceFormatter = new Intl.DateTimeFormat("es-AR", {
  month: "short",
  year: "numeric",
});

type PublicProfileGateProps = {
  paramsPromise: Promise<{ username: string }>;
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
};

async function PublicProfileGate({
  paramsPromise,
  searchParamsPromise,
}: PublicProfileGateProps) {
  await connection();

  const [{ username }, resolvedSearchParams] = await Promise.all([
    paramsPromise,
    searchParamsPromise,
  ]);
  const rawTab = Array.isArray(resolvedSearchParams.tab)
    ? resolvedSearchParams.tab[0]
    : resolvedSearchParams.tab;
  const rawEdit = Array.isArray(resolvedSearchParams.edit)
    ? resolvedSearchParams.edit[0]
    : resolvedSearchParams.edit;
  let decodedUsername: string;
  try {
    decodedUsername = decodeURIComponent(username);
  } catch {
    notFound();
  }

  const [profileData, { user, identity: twitchIdentity }] = await Promise.all([
    getPublicProfileByUsername(decodedUsername),
    getServerTwitchIdentity(),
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
  const hasLinkedTwitchIdentity = Boolean(isOwner && twitchIdentity);
  const canUnlinkTwitch = Boolean(isOwner && user && hasOtherAuthIdentity(user));
  const safeBannerUrl = isSafeHttpUrl(profile.bannerUrl)
    ? profile.bannerUrl
    : null;
  const safeAvatarUrl = isSafeHttpUrl(profile.avatarUrl)
    ? profile.avatarUrl
    : null;
  const validTwitchUsername =
    profile.twitchUsername !== null &&
    TWITCH_USERNAME_REGEX.test(profile.twitchUsername)
      ? profile.twitchUsername
      : null;
  const isLive = Boolean(
    validTwitchUsername &&
      profile.streamStatus?.isLive &&
      profile.streamStatus.source === "TWITCH_WEBHOOK",
  );

  const serializedPosts: ProfilePostItem[] = recentPosts.map((post) => ({
    id: post.id,
    title: post.title,
    category: post.category,
    score: post.score,
    createdAt: post.createdAt.toISOString(),
    commentsCount: post._count.comments,
  }));

  const serializedComments: ProfileCommentItem[] = recentComments.map(
    (comment) => ({
      id: comment.id,
      content: comment.content,
      createdAt: comment.createdAt.toISOString(),
      post: {
        id: comment.post.id,
        title: comment.post.title,
        category: comment.post.category,
      },
    }),
  );

  const counts = {
    posts: profile._count.posts,
    comments: profile._count.comments,
    wall: profile._count.wallComments,
  };

  return (
    <div className="w-full max-w-4xl min-w-0 space-y-4 sm:space-y-6">
      <ProfileHeader
        username={profile.username}
        role={profile.role}
        bio={profile.bio}
        iracingName={profile.iracingName}
        twitchUsername={validTwitchUsername}
        safeAvatarUrl={safeAvatarUrl}
        safeBannerUrl={safeBannerUrl}
        isOwner={isOwner}
        initialOpenEditor={isOwner && rawEdit === "1"}
        hasLinkedTwitchIdentity={hasLinkedTwitchIdentity}
        canUnlinkTwitch={canUnlinkTwitch}
        isLive={isLive}
        streamTitle={profile.streamStatus?.streamTitle ?? null}
        streamGameName={profile.streamStatus?.gameName ?? null}
        counts={counts}
      />

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-6 sm:space-y-8">
          <ProfileActivityTabs
            posts={serializedPosts}
            comments={serializedComments}
            initialTab={rawTab}
          />

          <ProfileWall
            profileId={profile.id}
            comments={wallComments}
            wallCount={counts.wall}
            currentUserId={user?.id ?? null}
            viewerHasProfile={Boolean(viewerProfile)}
          />
        </div>

        {/* Ficha lateral compacta solo en desktop para no duplicar bloques en mobile */}
        <aside className="hidden space-y-3 rounded-2xl border border-line bg-surface p-4 lg:block">
          <div className="border-b border-line pb-3">
            <h2 className="text-sm font-semibold text-fg">
              @{profile.username}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              En SimuHub desde{" "}
              <time
                dateTime={profile.createdAt.toISOString()}
                className="font-mono tabular-nums text-fg"
              >
                {memberSinceFormatter.format(profile.createdAt)}
              </time>
            </p>
          </div>

          <dl className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted">Posts</dt>
              <dd className="font-mono font-semibold tabular-nums text-fg">
                {counts.posts}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted">Comentarios</dt>
              <dd className="font-mono font-semibold tabular-nums text-fg">
                {counts.comments}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted">Mensajes en muro</dt>
              <dd className="font-mono font-semibold tabular-nums text-fg">
                {counts.wall}
              </dd>
            </div>
            {profile.iracingName && (
              <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
                <dt className="text-muted">iRacing</dt>
                <dd className="truncate font-medium text-fg">
                  {profile.iracingName}
                </dd>
              </div>
            )}
          </dl>

          {validTwitchUsername && (
            <div className="border-t border-line pt-3">
              <a
                href={`https://twitch.tv/${validTwitchUsername}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-between rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs font-medium text-fg transition-[transform,opacity,border-color,background-color] duration-150 hover:bg-bg active:scale-[0.98]"
              >
                <span className="truncate">twitch.tv/{validTwitchUsername}</span>
                <span aria-hidden="true">↗</span>
              </a>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function PublicProfileSkeleton() {
  return (
    <div className="w-full max-w-4xl space-y-5 animate-pulse">
      <div className="h-28 w-full rounded-2xl bg-surface-2 sm:h-36" />
      <div className="space-y-2 px-2">
        <div className="h-7 w-44 rounded bg-surface" />
        <div className="h-4 w-72 rounded bg-surface" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-3 border-t border-line pt-4">
          <div className="h-14 rounded bg-surface" />
          <div className="h-14 rounded bg-surface" />
        </div>
        <div className="hidden h-44 rounded-2xl bg-surface lg:block" />
      </div>
    </div>
  );
}

export default function PublicProfilePage(props: PageProps<"/u/[username]">) {
  return (
    <main className="flex flex-1 flex-col items-center px-3.5 py-3.5 sm:px-6 sm:py-8">
      <Suspense fallback={<PublicProfileSkeleton />}>
        <PublicProfileGate
          paramsPromise={props.params}
          searchParamsPromise={props.searchParams}
        />
      </Suspense>
    </main>
  );
}
