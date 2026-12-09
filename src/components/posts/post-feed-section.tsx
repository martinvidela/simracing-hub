import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CommentIcon } from "@/components/comments/comment-icon";
import { DeletePostButton } from "@/components/posts/delete-post-button";
import { IracingNudgeStrip } from "@/components/posts/iracing-nudge-strip";
import { MediaPreview } from "@/components/posts/media-preview";
import { PollCard } from "@/components/posts/poll-card";
import { PostAudioPlayer } from "@/components/posts/post-audio-player";
import { PostImage } from "@/components/posts/post-image";
import { VoteControls } from "@/components/posts/vote-controls";
import { ReportPostButton } from "@/components/reports/report-post-button";
import { LiveRadarStrip } from "@/components/streams/live-radar-strip";
import { formatCompactDate } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { getFeedPosts } from "@/lib/queries/posts";
import { getReportStatusByPostIds } from "@/lib/queries/reports";
import { createClient } from "@/lib/supabase/server";
import {
  isSafeHttpUrl,
  parsePostCategory,
  POST_CATEGORIES,
  POST_CATEGORY_LABELS,
} from "@/validators/post";

type PostFeedSectionProps = {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
};

function readServerNowMs(): number {
  return Date.now();
}

export async function PostFeedSection({
  searchParamsPromise,
}: PostFeedSectionProps) {
  await connection();
  const nowMs = readServerNowMs();

  const resolvedSearchParams = await searchParamsPromise;
  const rawCategory = Array.isArray(resolvedSearchParams.category)
    ? resolvedSearchParams.category[0]
    : resolvedSearchParams.category;
  const activeCategory = parsePostCategory(rawCategory);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [posts, currentProfile] = await Promise.all([
    getFeedPosts(activeCategory, user?.id),
    user
      ? prisma.profile.findUnique({
          where: { id: user.id },
          select: {
            role: true,
            username: true,
            iracingName: true,
          },
        })
      : Promise.resolve(null),
  ]);
  const reportStatusByPostId = await getReportStatusByPostIds(
    posts.map((post) => post.id),
  );
  const isAuthenticated = Boolean(user);
  const isAdmin = currentProfile?.role === "ADMIN";
  const shouldShowIracingNudge = Boolean(
    user && currentProfile && !currentProfile.iracingName?.trim(),
  );

  return (
    <section
      aria-label="Feed del Paddock"
      className="animate-enter w-full max-w-2xl min-w-0"
    >
      <div className="flex items-baseline justify-between gap-3 pb-2.5 sm:pb-3">
        <h2 className="text-base font-bold tracking-tight text-fg sm:text-lg">
          Feed del Paddock
        </h2>
        <span className="font-mono text-xs tabular-nums text-muted">
          {posts.length}{" "}
          {posts.length === 1 ? "post" : "posts"}
        </span>
      </div>

      <Suspense fallback={null}>
        <LiveRadarStrip />
      </Suspense>

      {shouldShowIracingNudge && currentProfile && (
        <IracingNudgeStrip username={currentProfile.username} />
      )}

      <nav
        aria-label="Filtrar feed por categoría"
        className="flex items-center gap-1.5 overflow-x-auto pb-2.5 sm:gap-2 sm:pb-3"
      >
        <Link
          href="/"
          scroll={false}
          className={`inline-flex min-h-[38px] shrink-0 items-center whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-[transform,opacity,color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:px-3.5 ${
            activeCategory === undefined
              ? "bg-accent text-on-accent"
              : "bg-surface-2 text-muted hover:bg-surface hover:text-fg"
          }`}
        >
          Todo
        </Link>

        {POST_CATEGORIES.map((category) => {
          const isActive = activeCategory === category;
          return (
            <Link
              key={category}
              href={`/?category=${category}`}
              scroll={false}
              className={`inline-flex min-h-[38px] shrink-0 items-center whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-[transform,opacity,color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:px-3.5 ${
                isActive
                  ? "bg-accent text-on-accent"
                  : "bg-surface-2 text-muted hover:bg-surface hover:text-fg"
              }`}
            >
              {POST_CATEGORY_LABELS[category]}
            </Link>
          );
        })}
      </nav>

      {posts.length === 0 ? (
        <div className="border-t border-b border-line py-10 text-center">
          <p className="text-sm text-muted">
            {activeCategory
              ? `Todavía no hay publicaciones en ${POST_CATEGORY_LABELS[activeCategory]}.`
              : "Todavía no hay publicaciones en el paddock."}
          </p>
        </div>
      ) : (
        <ul className="border-t border-line">
          {posts.map((post) => {
            const hasPreview =
              isSafeHttpUrl(post.mediaUrl) &&
              isSafeHttpUrl(post.mediaThumbnailUrl);
            const safeAvatarUrl = isSafeHttpUrl(post.author.avatarUrl)
              ? post.author.avatarUrl
              : null;
            const initial = post.author.username.slice(0, 2).toUpperCase();
            const canDelete = Boolean(
              user && (post.authorId === user.id || isAdmin),
            );
            const isAuthor = Boolean(user && post.authorId === user.id);
            const reportStatus = reportStatusByPostId.get(post.id) ?? null;

            return (
              <li key={post.id} className="min-w-0 border-b border-line py-3.5 sm:py-5">
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-muted">
                    {safeAvatarUrl ? (
                      <Image
                        src={safeAvatarUrl}
                        alt={post.author.username}
                        width={20}
                        height={20}
                        unoptimized
                        className="h-5 w-5 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-2 font-mono text-[9px] font-bold text-fg">
                        {initial}
                      </div>
                    )}

                    <Link
                      href={`/u/${post.author.username}`}
                      className="min-w-0 truncate font-medium text-fg transition-[opacity] duration-150 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      @{post.author.username}
                    </Link>

                    <span aria-hidden="true" className="shrink-0">
                      ·
                    </span>

                    <time
                      dateTime={post.createdAt.toISOString()}
                      className="shrink-0 font-mono tabular-nums text-muted"
                    >
                      {formatCompactDate(post.createdAt, nowMs)}
                    </time>

                    <span aria-hidden="true" className="shrink-0">
                      ·
                    </span>

                    <span className="shrink-0 text-xs text-muted">
                      {POST_CATEGORY_LABELS[post.category]}
                    </span>
                  </div>

                  {canDelete && (
                    <div className="shrink-0">
                      <DeletePostButton postId={post.id} />
                    </div>
                  )}
                </div>

                <h3 className="mt-1.5 min-w-0 break-words text-base font-bold leading-snug tracking-tight text-fg sm:mt-2 sm:text-lg">
                  <Link
                    href={`/post/${post.id}`}
                    className="inline-block max-w-full break-words transition-[opacity] duration-150 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {post.title}
                  </Link>
                </h3>

                {post.content && (
                  <p className="mt-1.5 min-w-0 whitespace-pre-line break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-fg/90">
                    {post.content}
                  </p>
                )}

                {hasPreview && (
                  <div className="mt-3 min-w-0">
                    <MediaPreview
                      mediaUrl={post.mediaUrl}
                      mediaThumbnailUrl={post.mediaThumbnailUrl}
                      title={post.title}
                    />
                  </div>
                )}

                <PostImage imageUrl={post.imageUrl} alt={post.title} />

                <PostAudioPlayer
                  audioUrl={post.audioUrl}
                  audioDurationSec={post.audioDurationSec}
                />

                {post.poll && (
                  <PollCard
                    postId={post.id}
                    poll={post.poll}
                    isAuthenticated={isAuthenticated}
                  />
                )}

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 sm:mt-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
                    <VoteControls
                      postId={post.id}
                      score={post.score}
                      currentUserVote={post.currentUserVote}
                      isAuthenticated={isAuthenticated}
                    />

                    <Link
                      href={`/post/${post.id}`}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium transition-[transform,opacity,color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 ${
                        post._count.comments > 0
                          ? "bg-accent-soft/80 text-fg hover:bg-accent-soft"
                          : "text-muted hover:bg-surface-2/60 hover:text-fg"
                      }`}
                    >
                      <CommentIcon
                        className={
                          post._count.comments > 0 ? "text-accent" : undefined
                        }
                      />
                      <span className="font-mono font-semibold tabular-nums">
                        {post._count.comments}
                      </span>
                      <span>
                        {post._count.comments === 1
                          ? "comentario"
                          : "comentarios"}
                      </span>
                    </Link>

                    {!hasPreview && (
                      <MediaPreview
                        mediaUrl={post.mediaUrl}
                        mediaThumbnailUrl={null}
                        title={post.title}
                      />
                    )}
                  </div>

                  {!isAuthor && (
                    <div className="shrink-0">
                      <ReportPostButton
                        postId={post.id}
                        isAuthenticated={isAuthenticated}
                        existingStatus={reportStatus}
                      />
                    </div>
                  )}
                </div>

                {post._count.comments > 0 && post.comments.length > 0 && (
                  <div className="mt-2.5 space-y-1.5 border-l-2 border-line pl-3">
                    {post.comments.map((comment) => (
                      <div
                        key={comment.id}
                        className="min-w-0 text-xs leading-relaxed"
                      >
                        <p className="line-clamp-2 break-words [overflow-wrap:anywhere] text-muted">
                          <Link
                            href={`/u/${comment.author.username}`}
                            className="mr-1.5 font-semibold text-fg transition-[color] duration-150 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          >
                            @{comment.author.username}
                          </Link>
                          {comment.content}
                        </p>
                      </div>
                    ))}

                    {post._count.comments > 2 && (
                      <Link
                        href={`/post/${post.id}`}
                        className="inline-flex min-h-[36px] items-center text-xs font-medium text-muted transition-[color] duration-150 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
                      >
                        Ver los{" "}
                        <span className="font-mono tabular-nums">
                          {post._count.comments}
                        </span>{" "}
                        comentarios →
                      </Link>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
