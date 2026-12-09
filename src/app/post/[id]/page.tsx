import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CommentForm } from "@/components/comments/comment-form";
import { CommentIcon } from "@/components/comments/comment-icon";
import { CommentThread } from "@/components/comments/comment-thread";
import { DeletePostButton } from "@/components/posts/delete-post-button";
import { MediaPreview } from "@/components/posts/media-preview";
import { PollCard } from "@/components/posts/poll-card";
import { PostAudioPlayer } from "@/components/posts/post-audio-player";
import { PostImage } from "@/components/posts/post-image";
import { VoteControls } from "@/components/posts/vote-controls";
import { ReportPostButton } from "@/components/reports/report-post-button";
import { formatCompactDate } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { getPostDetail } from "@/lib/queries/posts";
import { getReportStatusByPostIds } from "@/lib/queries/reports";
import { createClient } from "@/lib/supabase/server";
import { isValidUuid } from "@/validators/interaction";
import { isSafeHttpUrl, POST_CATEGORY_LABELS } from "@/validators/post";

const detailDateFormatter = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeStyle: "short",
});

function readServerNowMs(): number {
  return Date.now();
}

type PostDetailGateProps = {
  paramsPromise: Promise<{ id: string }>;
};

async function PostDetailGate({ paramsPromise }: PostDetailGateProps) {
  await connection();
  const nowMs = readServerNowMs();

  const { id } = await paramsPromise;

  if (!isValidUuid(id)) {
    notFound();
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [post, profile, reportStatusMap] = await Promise.all([
    getPostDetail(id, user?.id),
    user
      ? prisma.profile.findUnique({
          where: { id: user.id },
          select: { id: true, role: true },
        })
      : Promise.resolve(null),
    getReportStatusByPostIds([id]),
  ]);

  if (!post) {
    notFound();
  }

  const isAuthenticated = Boolean(user);
  const hasProfile = Boolean(profile);
  const isAuthor = Boolean(user && post.authorId === user.id);
  const reportStatus = reportStatusMap.get(post.id) ?? null;
  const canDelete = Boolean(
    user && (post.authorId === user.id || profile?.role === "ADMIN"),
  );
  const hasPreview =
    isSafeHttpUrl(post.mediaUrl) && isSafeHttpUrl(post.mediaThumbnailUrl);
  const safeAvatarUrl = isSafeHttpUrl(post.author.avatarUrl)
    ? post.author.avatarUrl
    : null;
  const initial = post.author.username.slice(0, 2).toUpperCase();

  return (
    <div className="animate-enter w-full max-w-2xl min-w-0">
      <div className="pb-1.5">
        <Link
          href="/"
          className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-medium text-muted transition-[color,transform] duration-150 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
        >
          ← Volver al feed
        </Link>
      </div>

      <article className="min-w-0 border-b border-line pb-4 pt-1.5 sm:pb-5">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-xs text-muted">
            {safeAvatarUrl ? (
              <Image
                src={safeAvatarUrl}
                alt={post.author.username}
                width={24}
                height={24}
                unoptimized
                className="h-6 w-6 shrink-0 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-2 font-mono text-[10px] font-bold text-fg">
                {initial}
              </div>
            )}

            <Link
              href={`/u/${post.author.username}`}
              className="min-w-0 truncate font-semibold text-fg transition-[color] duration-150 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              @{post.author.username}
            </Link>

            {post.author.iracingName && (
              <span className="hidden truncate font-mono text-[11px] text-muted sm:inline">
                ({post.author.iracingName})
              </span>
            )}

            <span aria-hidden="true" className="shrink-0">
              ·
            </span>

            <time
              dateTime={post.createdAt.toISOString()}
              title={detailDateFormatter.format(post.createdAt)}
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
              <DeletePostButton postId={post.id} redirectToHome />
            </div>
          )}
        </div>

        <h1 className="mt-2.5 min-w-0 break-words text-lg font-bold leading-snug tracking-tight text-fg sm:mt-3 sm:text-2xl">
          {post.title}
        </h1>

        {post.content && (
          <p className="mt-2.5 min-w-0 whitespace-pre-line break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-fg/95 sm:mt-3 sm:text-[15px]">
            {post.content}
          </p>
        )}

        {hasPreview && (
          <div className="mt-3 min-w-0 sm:mt-4">
            <MediaPreview
              mediaUrl={post.mediaUrl}
              mediaThumbnailUrl={post.mediaThumbnailUrl}
              title={post.title}
            />
          </div>
        )}

        <PostImage
          imageUrl={post.imageUrl}
          alt={post.title}
          className="mt-3 sm:mt-4"
        />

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

        <div className="mt-3.5 flex min-w-0 flex-wrap items-center justify-between gap-2 pt-1 sm:mt-4">
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
            <VoteControls
              postId={post.id}
              score={post.score}
              currentUserVote={post.currentUserVote}
              isAuthenticated={isAuthenticated}
            />

            <a
              href="#comentarios"
              className={`inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium transition-[transform,color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 ${
                post.totalComments > 0
                  ? "bg-accent-soft/80 text-fg hover:bg-accent-soft"
                  : "text-muted hover:bg-surface-2/60 hover:text-fg"
              }`}
            >
              <CommentIcon
                className={post.totalComments > 0 ? "text-accent" : undefined}
              />
              <span className="font-mono font-semibold tabular-nums">
                {post.totalComments}
              </span>
              <span>
                {post.totalComments === 1 ? "comentario" : "comentarios"}
              </span>
            </a>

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
      </article>

      <section
        id="comentarios"
        aria-label="Comentarios del post"
        className="min-w-0 pt-4 sm:pt-5"
      >
        <div className="flex items-baseline gap-2 pb-3">
          <h2 className="text-base font-bold tracking-tight text-fg sm:text-lg">
            Comentarios
          </h2>
          <span className="font-mono text-xs font-semibold tabular-nums text-muted">
            {post.totalComments}
          </span>
        </div>

        <div>
          {!isAuthenticated ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3.5 text-sm text-muted">
              <p>Iniciá sesión para votar o dejar un comentario.</p>
              <Link
                href="/login"
                className="inline-flex min-h-[40px] shrink-0 items-center text-xs font-semibold text-accent transition-[color,transform] duration-150 hover:underline active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
              >
                Iniciar sesión →
              </Link>
            </div>
          ) : !hasProfile ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3.5 text-sm text-muted">
              <p>Completá tu perfil de piloto para poder comentar y votar.</p>
              <Link
                href="/onboarding"
                className="inline-flex min-h-[40px] shrink-0 items-center text-xs font-semibold text-accent transition-[color,transform] duration-150 hover:underline active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
              >
                Completar perfil →
              </Link>
            </div>
          ) : (
            <CommentForm postId={post.id} />
          )}
        </div>

        <CommentThread
          postId={post.id}
          comments={post.comments}
          isAuthenticated={isAuthenticated && hasProfile}
          nowMs={nowMs}
        />
      </section>
    </div>
  );
}

function PostDetailSkeleton() {
  return (
    <div className="w-full max-w-2xl min-w-0 animate-pulse space-y-4">
      <div className="h-5 w-28 rounded bg-surface-2" />
      <div className="space-y-3 border-b border-line pb-5">
        <div className="h-4 w-44 rounded bg-surface-2" />
        <div className="h-7 w-3/4 rounded bg-surface-2" />
        <div className="h-20 w-full rounded-lg bg-surface-2" />
      </div>
      <div className="space-y-3 pt-1">
        <div className="h-5 w-32 rounded bg-surface-2" />
        <div className="h-16 w-full rounded-lg bg-surface-2" />
      </div>
    </div>
  );
}

export default function PostDetailPage(props: PageProps<"/post/[id]">) {
  return (
    <main className="flex flex-1 flex-col items-center px-3.5 py-3.5 sm:px-6 sm:py-8">
      <Suspense fallback={<PostDetailSkeleton />}>
        <PostDetailGate paramsPromise={props.params} />
      </Suspense>
    </main>
  );
}
