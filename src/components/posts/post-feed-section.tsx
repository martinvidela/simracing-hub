import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { DeletePostButton } from "@/components/posts/delete-post-button";
import { MediaPreview } from "@/components/posts/media-preview";
import { PollCard } from "@/components/posts/poll-card";
import { VoteControls } from "@/components/posts/vote-controls";
import { ReportPostButton } from "@/components/reports/report-post-button";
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

const dateFormatter = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export async function PostFeedSection({
  searchParamsPromise,
}: PostFeedSectionProps) {
  await connection();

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
          select: { role: true },
        })
      : Promise.resolve(null),
  ]);
  const reportStatusByPostId = await getReportStatusByPostIds(
    posts.map((post) => post.id),
  );
  const isAuthenticated = Boolean(user);
  const isAdmin = currentProfile?.role === "ADMIN";

  return (
    <section
      aria-label="Feed del Paddock"
      className="w-full max-w-4xl rounded-2xl border border-line bg-surface p-6 shadow-glow backdrop-blur-md sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-accent">
            Telemetry // Community Feed
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-fg">
            Feed del Paddock
          </h2>
        </div>

        <span className="rounded-full border border-line bg-surface-2 px-3 py-1 font-mono text-xs text-fg">
          {posts.length}{" "}
          {posts.length === 1 ? "publicación" : "publicaciones"}
        </span>
      </div>

      <nav
        aria-label="Filtrar feed por categoría"
        className="mt-4 flex flex-wrap items-center gap-2"
      >
        <Link
          href="/"
          scroll={false}
          className={`rounded-full border px-3.5 py-1.5 font-mono text-xs font-semibold transition ${
            activeCategory === undefined
              ? "border-accent bg-accent text-on-accent"
              : "border-line bg-surface-2 text-muted hover:border-accent hover:text-fg"
          }`}
        >
          Todos
        </Link>

        {POST_CATEGORIES.map((category) => {
          const isActive = activeCategory === category;
          return (
            <Link
              key={category}
              href={`/?category=${category}`}
              scroll={false}
              className={`rounded-full border px-3.5 py-1.5 font-mono text-xs font-semibold transition ${
                isActive
                  ? "border-accent bg-accent text-on-accent"
                  : "border-line bg-surface-2 text-muted hover:border-accent hover:text-fg"
              }`}
            >
              {POST_CATEGORY_LABELS[category]}
            </Link>
          );
        })}
      </nav>

      {posts.length === 0 ? (
        <div className="mt-6 rounded-xl border border-line bg-surface-2 p-6 text-center">
          <p className="font-mono text-sm text-muted">
            {activeCategory
              ? `No hay publicaciones en la categoría ${POST_CATEGORY_LABELS[activeCategory]}.`
              : "Todavía no hay publicaciones en el paddock."}
          </p>
        </div>
      ) : (
        <ul className="mt-6 space-y-4">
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
              <li
                key={post.id}
                className="rounded-xl border border-line bg-surface-2 p-5 transition hover:border-accent"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {safeAvatarUrl ? (
                      <Image
                        src={safeAvatarUrl}
                        alt={post.author.username}
                        width={34}
                        height={34}
                        unoptimized
                        className="h-8.5 w-8.5 shrink-0 rounded-full border border-accent/60 object-cover"
                      />
                    ) : (
                      <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full border border-accent/60 bg-surface-2 font-mono text-xs font-bold text-fg">
                        {initial}
                      </div>
                    )}

                    <div className="min-w-0">
                      <Link
                        href={`/u/${post.author.username}`}
                        className="text-sm font-semibold text-fg transition hover:text-accent"
                      >
                        @{post.author.username}
                      </Link>
                      {post.author.iracingName && (
                        <p className="font-mono text-[11px] text-muted">
                          {post.author.iracingName}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="rounded-md border border-accent/50 bg-accent-soft px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase text-fg">
                      {POST_CATEGORY_LABELS[post.category]}
                    </span>
                    <time
                      dateTime={post.createdAt.toISOString()}
                      className="font-mono text-[11px] text-muted"
                    >
                      {dateFormatter.format(post.createdAt)}
                    </time>
                    {canDelete && <DeletePostButton postId={post.id} />}
                  </div>
                </div>

                <h3 className="mt-3 text-lg font-semibold leading-snug text-fg">
                  <Link
                    href={`/post/${post.id}`}
                    className="transition hover:text-accent"
                  >
                    {post.title}
                  </Link>
                </h3>

                {post.content && (
                  <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-fg">
                    {post.content}
                  </p>
                )}

                {hasPreview && (
                  <div className="mt-4">
                    <MediaPreview
                      mediaUrl={post.mediaUrl}
                      mediaThumbnailUrl={post.mediaThumbnailUrl}
                      title={post.title}
                    />
                  </div>
                )}

                {post.poll && (
                  <PollCard
                    postId={post.id}
                    poll={post.poll}
                    isAuthenticated={isAuthenticated}
                  />
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                  <div className="flex flex-wrap items-center gap-3">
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

                  <Link
                    href={`/post/${post.id}`}
                    className="rounded-lg border border-line bg-surface-2 px-3 py-1.5 font-mono text-xs font-semibold text-fg transition hover:border-accent hover:text-fg"
                  >
                    {post._count.comments}{" "}
                    {post._count.comments === 1 ? "comentario" : "comentarios"}{" "}
                    →
                  </Link>
                </div>

                {!isAuthor && (
                  <div className="mt-3 border-t border-line pt-3">
                    <ReportPostButton
                      postId={post.id}
                      isAuthenticated={isAuthenticated}
                      existingStatus={reportStatus}
                    />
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
