import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CommentForm } from "@/components/comments/comment-form";
import { CommentThread } from "@/components/comments/comment-thread";
import { VoteControls } from "@/components/posts/vote-controls";
import { MediaPreview } from "@/components/posts/media-preview";
import { prisma } from "@/lib/prisma";
import { getPostDetail } from "@/lib/queries/posts";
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

  const [post, profile] = await Promise.all([
    getPostDetail(id, user?.id),
    user
      ? prisma.profile.findUnique({
          where: { id: user.id },
          select: { id: true },
        })
      : Promise.resolve(null),
  ]);

  if (!post) {
    notFound();
  }

  const isAuthenticated = Boolean(user);
  const hasProfile = Boolean(profile);
  const hasPreview =
    isSafeHttpUrl(post.mediaUrl) && isSafeHttpUrl(post.mediaThumbnailUrl);
  const safeAvatarUrl = isSafeHttpUrl(post.author.avatarUrl)
    ? post.author.avatarUrl
    : null;
  const initial = post.author.username.slice(0, 2).toUpperCase();

  return (
    <div className="w-full max-w-4xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-xl border border-[#7B2FFF]/40 bg-[#2A0F4F]/60 px-4 py-2 font-mono text-xs font-semibold text-white transition hover:border-[#7B2FFF] hover:bg-[#7B2FFF]/30"
        >
          ← Volver al feed
        </Link>

        <span className="font-mono text-[11px] uppercase tracking-widest text-white/50">
          THREAD // {post.id.slice(0, 8)}
        </span>
      </div>

      <article className="rounded-2xl border border-[#7B2FFF]/40 bg-[#2A0F4F]/60 p-6 shadow-[0_0_60px_-15px_rgba(123,47,255,0.5)] backdrop-blur-md sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#7B2FFF]/30 pb-4">
          <div className="flex items-center gap-3">
            {safeAvatarUrl ? (
              <Image
                src={safeAvatarUrl}
                alt={post.author.username}
                width={40}
                height={40}
                unoptimized
                className="h-10 w-10 shrink-0 rounded-full border border-[#7B2FFF]/60 object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#7B2FFF]/60 bg-black/80 font-mono text-xs font-bold text-white">
                {initial}
              </div>
            )}

            <div>
              <p className="text-sm font-semibold text-white">
                @{post.author.username}
              </p>
              {post.author.iracingName && (
                <p className="font-mono text-xs text-white/60">
                  {post.author.iracingName}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="rounded-md border border-[#7B2FFF]/50 bg-[#7B2FFF]/25 px-3 py-1 font-mono text-xs font-semibold uppercase text-white">
              {POST_CATEGORY_LABELS[post.category]}
            </span>
            <time
              dateTime={post.createdAt.toISOString()}
              className="font-mono text-xs text-white/60"
            >
              {detailDateFormatter.format(post.createdAt)}
            </time>
          </div>
        </div>

        <h1 className="mt-5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
          {post.title}
        </h1>

        {post.content && (
          <p className="mt-4 whitespace-pre-line break-words text-base leading-relaxed text-white/85">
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

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#7B2FFF]/25 pt-5">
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
      </article>

      <section
        aria-label="Comentarios del post"
        className="rounded-2xl border border-[#7B2FFF]/40 bg-[#2A0F4F]/60 p-6 shadow-[0_0_50px_-15px_rgba(123,47,255,0.4)] backdrop-blur-md sm:p-8"
      >
        <div className="flex items-center justify-between border-b border-[#7B2FFF]/30 pb-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-[#7B2FFF]">
              Radio // Comments
            </p>
            <h2 className="mt-1 text-xl font-bold text-white">
              Comentarios ({post.totalComments})
            </h2>
          </div>
        </div>

        <div className="mt-5">
          {!isAuthenticated ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#7B2FFF]/30 bg-black/70 p-4">
              <p className="text-sm text-white/75">
                Iniciá sesión para votar o dejar un comentario en este post.
              </p>
              <Link
                href="/login"
                className="rounded-xl bg-[#7B2FFF] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#8E4DFF]"
              >
                Iniciar sesión
              </Link>
            </div>
          ) : !hasProfile ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#7B2FFF]/30 bg-black/70 p-4">
              <p className="text-sm text-white/75">
                Completá tu perfil de piloto para poder comentar y votar.
              </p>
              <Link
                href="/onboarding"
                className="rounded-xl bg-[#7B2FFF] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#8E4DFF]"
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
      <div className="h-9 w-36 rounded-xl bg-[#2A0F4F]/50" />
      <div className="rounded-2xl border border-[#7B2FFF]/30 bg-[#2A0F4F]/40 p-8">
        <div className="h-6 w-48 rounded bg-[#7B2FFF]/30" />
        <div className="mt-4 h-8 w-3/4 rounded bg-black/50" />
        <div className="mt-4 h-24 w-full rounded-xl bg-black/50" />
      </div>
      <div className="rounded-2xl border border-[#7B2FFF]/30 bg-[#2A0F4F]/40 p-8">
        <div className="h-6 w-40 rounded bg-[#7B2FFF]/30" />
        <div className="mt-4 h-24 w-full rounded-xl bg-black/50" />
      </div>
    </div>
  );
}

export default function PostDetailPage(props: PageProps<"/post/[id]">) {
  return (
    <main className="flex flex-1 flex-col items-center px-4 py-10">
      <Suspense fallback={<PostDetailSkeleton />}>
        <PostDetailGate paramsPromise={props.params} />
      </Suspense>
    </main>
  );
}
