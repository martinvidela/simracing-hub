import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CommentForm } from "@/components/comments/comment-form";
import { CommentThread } from "@/components/comments/comment-thread";
import { DeletePostButton } from "@/components/posts/delete-post-button";
import { MediaPreview } from "@/components/posts/media-preview";
import { PollCard } from "@/components/posts/poll-card";
import { PostAudioPlayer } from "@/components/posts/post-audio-player";
import { PostImage } from "@/components/posts/post-image";
import { VoteControls } from "@/components/posts/vote-controls";
import { ReportPostButton } from "@/components/reports/report-post-button";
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

type PostDetailGateProps = {
  paramsPromise: Promise<{ id: string }>;
};

async function PostDetailGate({ paramsPromise }: PostDetailGateProps) {
  await connection();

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
    <div className="w-full max-w-4xl min-w-0 space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Link
          href="/"
          className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-line bg-surface px-3 py-1.5 font-mono text-xs font-semibold text-fg transition hover:border-accent hover:bg-accent-soft sm:min-h-0 sm:px-4 sm:py-2"
        >
          ← Volver al feed
        </Link>

        <span className="truncate font-mono text-[11px] uppercase tracking-widest text-muted">
          THREAD // {post.id.slice(0, 8)}
        </span>
      </div>

      <article className="min-w-0 rounded-xl border border-line bg-surface p-4 shadow-glow backdrop-blur-md sm:rounded-2xl sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-line pb-3.5 sm:items-center sm:gap-3 sm:pb-4">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            {safeAvatarUrl ? (
              <Image
                src={safeAvatarUrl}
                alt={post.author.username}
                width={40}
                height={40}
                unoptimized
                className="h-9 w-9 shrink-0 rounded-full border border-accent/60 object-cover sm:h-10 sm:w-10"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-accent/60 bg-surface-2 font-mono text-xs font-bold text-fg sm:h-10 sm:w-10">
                {initial}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <Link
                href={`/u/${post.author.username}`}
                className="block truncate text-sm font-semibold text-fg transition hover:text-accent"
              >
                @{post.author.username}
              </Link>
              {post.author.iracingName && (
                <p className="truncate font-mono text-xs text-muted">
                  {post.author.iracingName}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <span className="rounded-md border border-accent/50 bg-accent-soft px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase text-fg sm:px-3 sm:py-1 sm:text-xs">
              {POST_CATEGORY_LABELS[post.category]}
            </span>
            <time
              dateTime={post.createdAt.toISOString()}
              className="font-mono text-xs text-muted"
            >
              {detailDateFormatter.format(post.createdAt)}
            </time>
            {canDelete && (
              <DeletePostButton postId={post.id} redirectToHome />
            )}
          </div>
        </div>

        <h1 className="mt-4 min-w-0 break-words text-lg font-bold tracking-tight text-fg sm:mt-5 sm:text-2xl">
          {post.title}
        </h1>

        {post.content && (
          <p className="mt-3 min-w-0 whitespace-pre-line break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-fg sm:mt-4 sm:text-base">
            {post.content}
          </p>
        )}

        {hasPreview && (
          <div className="mt-5">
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
          className="mt-5"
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

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
          <VoteControls
            postId={post.id}
            score={post.score}
            currentUserVote={post.currentUserVote}
            isAuthenticated={isAuthenticated}
          />

          {!hasPreview && (
            <MediaPreview
              mediaUrl={post.mediaUrl}
              mediaThumbnailUrl={null}
              title={post.title}
            />
          )}
        </div>

        {!isAuthor && (
          <div className="mt-5 border-t border-line pt-4">
            <ReportPostButton
              postId={post.id}
              isAuthenticated={isAuthenticated}
              existingStatus={reportStatus}
            />
          </div>
        )}
      </article>

      <section
        aria-label="Comentarios del post"
        className="min-w-0 rounded-xl border border-line bg-surface p-4 shadow-glow backdrop-blur-md sm:rounded-2xl sm:p-8"
      >
        <div className="flex items-center justify-between border-b border-line pb-3 sm:pb-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-accent">
              Radio // Comments
            </p>
            <h2 className="mt-1 text-base font-bold text-fg sm:text-xl">
              Comentarios ({post.totalComments})
            </h2>
          </div>
        </div>

        <div className="mt-4 sm:mt-5">
          {!isAuthenticated ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 p-3.5 sm:p-4">
              <p className="text-sm text-muted">
                Iniciá sesión para votar o dejar un comentario en este post.
              </p>
              <Link
                href="/login"
                className="inline-flex min-h-[40px] items-center rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-on-accent transition hover:bg-accent/85 sm:min-h-0"
              >
                Iniciar sesión
              </Link>
            </div>
          ) : !hasProfile ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 p-3.5 sm:p-4">
              <p className="text-sm text-muted">
                Completá tu perfil de piloto para poder comentar y votar.
              </p>
              <Link
                href="/onboarding"
                className="inline-flex min-h-[40px] items-center rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-on-accent transition hover:bg-accent/85 sm:min-h-0"
              >
                Completar perfil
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
        />
      </section>
    </div>
  );
}

function PostDetailSkeleton() {
  return (
    <div className="w-full max-w-4xl space-y-6 animate-pulse">
      <div className="h-9 w-36 rounded-xl bg-surface-2" />
      <div className="rounded-2xl border border-line bg-surface p-8">
        <div className="h-6 w-48 rounded bg-accent-soft" />
        <div className="mt-4 h-8 w-3/4 rounded bg-surface-2" />
        <div className="mt-4 h-24 w-full rounded-xl bg-surface-2" />
      </div>
      <div className="rounded-2xl border border-line bg-surface p-8">
        <div className="h-6 w-40 rounded bg-accent-soft" />
        <div className="mt-4 h-24 w-full rounded-xl bg-surface-2" />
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
