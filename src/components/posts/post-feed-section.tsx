import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { VoteControls } from "@/components/posts/vote-controls";
import { MediaPreview } from "@/components/posts/media-preview";
import { getFeedPosts } from "@/lib/queries/posts";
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

  const posts = await getFeedPosts(activeCategory, user?.id);
  const isAuthenticated = Boolean(user);

  return (
    <section
      aria-label="Feed del Paddock"
      className="w-full max-w-4xl rounded-2xl border border-[#7B2FFF]/40 bg-[#2A0F4F]/60 p-6 shadow-[0_0_60px_-15px_rgba(123,47,255,0.45)] backdrop-blur-md sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#7B2FFF]/30 pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#7B2FFF]">
            Telemetry // Community Feed
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-white">
            Feed del Paddock
          </h2>
        </div>

        <span className="rounded-full border border-[#7B2FFF]/40 bg-black/70 px-3 py-1 font-mono text-xs text-white/80">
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
              ? "border-[#7B2FFF] bg-[#7B2FFF] text-white"
              : "border-[#7B2FFF]/35 bg-black/70 text-white/75 hover:border-[#7B2FFF] hover:text-white"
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
                  ? "border-[#7B2FFF] bg-[#7B2FFF] text-white"
                  : "border-[#7B2FFF]/35 bg-black/70 text-white/75 hover:border-[#7B2FFF] hover:text-white"
              }`}
            >
              {POST_CATEGORY_LABELS[category]}
            </Link>
          );
        })}
      </nav>

      {posts.length === 0 ? (
        <div className="mt-6 rounded-xl border border-[#7B2FFF]/25 bg-black/60 p-6 text-center">
          <p className="font-mono text-sm text-white/75">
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

            return (
              <li
                key={post.id}
                className="rounded-xl border border-[#7B2FFF]/35 bg-black/75 p-5 transition hover:border-[#7B2FFF]"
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
                        className="h-8.5 w-8.5 shrink-0 rounded-full border border-[#7B2FFF]/60 object-cover"
                      />
                    ) : (
                      <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full border border-[#7B2FFF]/60 bg-[#2A0F4F] font-mono text-xs font-bold text-white">
                        {initial}
                      </div>
                    )}

                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">
                        @{post.author.username}
                      </p>
                      {post.author.iracingName && (
                        <p className="font-mono text-[11px] text-white/55">
                          {post.author.iracingName}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="rounded-md border border-[#7B2FFF]/50 bg-[#7B2FFF]/20 px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase text-white">
                      {POST_CATEGORY_LABELS[post.category]}
                    </span>
                    <time
                      dateTime={post.createdAt.toISOString()}
                      className="font-mono text-[11px] text-white/55"
                    >
                      {dateFormatter.format(post.createdAt)}
                    </time>
                  </div>
                </div>

                <h3 className="mt-3 text-lg font-semibold leading-snug text-white">
                  <Link
                    href={`/post/${post.id}`}
                    className="transition hover:text-[#7B2FFF]"
                  >
                    {post.title}
                  </Link>
                </h3>

                {post.content && (
                  <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-white/80">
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

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#7B2FFF]/20 pt-3">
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
                    className="rounded-lg border border-[#7B2FFF]/35 bg-[#2A0F4F]/50 px-3 py-1.5 font-mono text-xs font-semibold text-white/85 transition hover:border-[#7B2FFF] hover:text-white"
                  >
                    {post._count.comments}{" "}
                    {post._count.comments === 1 ? "comentario" : "comentarios"}{" "}
                    →
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
