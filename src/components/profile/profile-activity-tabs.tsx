"use client";

import Link from "next/link";
import { useState } from "react";
import { POST_CATEGORY_LABELS } from "@/validators/post";

export type ProfilePostItem = {
  id: string;
  title: string;
  category: keyof typeof POST_CATEGORY_LABELS;
  score: number;
  createdAt: string;
  commentsCount: number;
};

export type ProfileCommentItem = {
  id: string;
  content: string;
  createdAt: string;
  post: {
    id: string;
    title: string;
    category: keyof typeof POST_CATEGORY_LABELS;
  };
};

interface ProfileActivityTabsProps {
  posts: ProfilePostItem[];
  comments: ProfileCommentItem[];
  initialTab?: string;
}

type ProfileTabKey = "posts" | "comments";

function normalizeTab(rawTab: string | undefined): ProfileTabKey {
  if (rawTab === "comments" || rawTab === "comentarios") {
    return "comments";
  }
  // Fallback limpio a Posts (incluye links viejos con tab=muro).
  return "posts";
}

const activityDateFormatter = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
});

export function ProfileActivityTabs({
  posts,
  comments,
  initialTab,
}: ProfileActivityTabsProps) {
  const [activeTab, setActiveTab] = useState<ProfileTabKey>(() =>
    normalizeTab(initialTab),
  );

  const tabs: ReadonlyArray<{ key: ProfileTabKey; label: string }> = [
    { key: "posts", label: "Posts" },
    { key: "comments", label: "Comentarios" },
  ];

  return (
    <section aria-label="Actividad del perfil" className="min-w-0">
      <div
        role="tablist"
        aria-label="Secciones del perfil"
        className="flex items-center gap-1 overflow-x-auto border-b border-line"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex min-h-[40px] shrink-0 cursor-pointer items-center border-b-2 px-3.5 py-2 text-sm whitespace-nowrap transition-[transform,opacity,color,border-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-[44px] sm:px-4 sm:py-2.5 ${
                isActive
                  ? "border-accent font-semibold text-fg"
                  : "border-transparent font-medium text-muted hover:text-fg"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "posts" && (
        <div role="tabpanel" className="animate-enter min-w-0">
          {posts.length === 0 ? (
            <div className="border-b border-line py-8 text-center">
              <p className="text-sm text-muted">
                Todavía no subió ningún post.
              </p>
            </div>
          ) : (
            <ul>
              {posts.map((post) => (
                <li key={post.id} className="min-w-0 border-b border-line py-3 sm:py-4">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    <span className="font-medium text-muted">
                      {POST_CATEGORY_LABELS[post.category]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <time
                      dateTime={post.createdAt}
                      className="font-mono tabular-nums text-muted"
                    >
                      {activityDateFormatter.format(new Date(post.createdAt))}
                    </time>
                  </div>

                  <Link
                    href={`/post/${post.id}`}
                    className="mt-1 block min-w-0 break-words text-sm font-semibold leading-snug text-fg transition-[opacity] duration-150 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:mt-1.5 sm:text-base"
                  >
                    {post.title}
                  </Link>

                  <p className="mt-1.5 font-mono text-xs tabular-nums text-muted">
                    {post.score} {post.score === 1 ? "punto" : "puntos"} ·{" "}
                    {post.commentsCount}{" "}
                    {post.commentsCount === 1 ? "comentario" : "comentarios"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activeTab === "comments" && (
        <div role="tabpanel" className="animate-enter min-w-0">
          {comments.length === 0 ? (
            <div className="border-b border-line py-8 text-center">
              <p className="text-sm text-muted">
                Todavía no dejó comentarios.
              </p>
            </div>
          ) : (
            <ul>
              {comments.map((comment) => (
                <li
                  key={comment.id}
                  className="min-w-0 border-b border-line py-3 sm:py-4"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    <span>En</span>
                    <Link
                      href={`/post/${comment.post.id}`}
                      className="min-w-0 max-w-full truncate font-medium text-fg transition-[opacity] duration-150 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {comment.post.title}
                    </Link>
                    <span aria-hidden="true">·</span>
                    <time
                      dateTime={comment.createdAt}
                      className="shrink-0 font-mono tabular-nums text-muted"
                    >
                      {activityDateFormatter.format(
                        new Date(comment.createdAt),
                      )}
                    </time>
                  </div>

                  <p className="mt-1.5 min-w-0 whitespace-pre-line break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-fg">
                    {comment.content}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
