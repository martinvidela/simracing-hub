"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { CommentForm } from "@/components/comments/comment-form";
import { formatCompactDate } from "@/lib/date";
import type { PostCommentItem, RootPostCommentItem } from "@/types/post";
import { isSafeHttpUrl } from "@/validators/post";

type CommentThreadProps = {
  postId: string;
  comments: RootPostCommentItem[];
  isAuthenticated: boolean;
  nowMs: number;
};

const commentDateFormatter = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function CommentAuthorHeader({
  comment,
  nowMs,
}: {
  comment: PostCommentItem;
  nowMs: number;
}) {
  const safeAvatarUrl = isSafeHttpUrl(comment.author.avatarUrl)
    ? comment.author.avatarUrl
    : null;
  const initial = comment.author.username.slice(0, 2).toUpperCase();
  const createdDate = new Date(comment.createdAt);

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-muted">
      {safeAvatarUrl ? (
        <Image
          src={safeAvatarUrl}
          alt={comment.author.username}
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
        href={`/u/${comment.author.username}`}
        className="min-w-0 truncate font-semibold text-fg transition-[color] duration-150 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        @{comment.author.username}
      </Link>

      {comment.author.iracingName && (
        <span className="hidden truncate font-mono text-[11px] text-muted sm:inline">
          ({comment.author.iracingName})
        </span>
      )}

      <span aria-hidden="true" className="shrink-0">
        ·
      </span>

      <time
        dateTime={createdDate.toISOString()}
        title={commentDateFormatter.format(createdDate)}
        className="shrink-0 font-mono text-[11px] tabular-nums text-muted"
      >
        {formatCompactDate(createdDate, nowMs)}
      </time>
    </div>
  );
}

export function CommentThread({
  postId,
  comments,
  isAuthenticated,
  nowMs,
}: CommentThreadProps) {
  const [replyingToId, setReplyingToId] = useState<string | null>(null);

  if (comments.length === 0) {
    return (
      <p className="py-5 text-sm text-muted">
        Todavía no hay comentarios. Sé el primero en opinar.
      </p>
    );
  }

  return (
    <ul className="mt-4 border-t border-line">
      {comments.map((comment) => {
        const isReplying = replyingToId === comment.id;

        return (
          <li
            key={comment.id}
            className="min-w-0 border-b border-line py-3.5 sm:py-4"
          >
            <CommentAuthorHeader comment={comment} nowMs={nowMs} />

            <p className="mt-1.5 min-w-0 whitespace-pre-line break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-fg/95">
              {comment.content}
            </p>

            <div className="mt-1.5 flex flex-wrap items-center gap-3">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() =>
                    setReplyingToId(isReplying ? null : comment.id)
                  }
                  className="inline-flex min-h-[40px] cursor-pointer items-center text-xs font-medium text-muted transition-[transform,color] duration-150 hover:text-accent active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
                >
                  {isReplying ? "Cerrar" : "Responder"}
                </button>
              ) : (
                <Link
                  href="/login"
                  className="inline-flex min-h-[40px] items-center text-xs text-muted transition-[color] duration-150 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
                >
                  Iniciá sesión para responder
                </Link>
              )}

              {comment.replies.length > 0 && (
                <span className="font-mono text-[11px] tabular-nums text-muted">
                  {comment.replies.length}{" "}
                  {comment.replies.length === 1 ? "respuesta" : "respuestas"}
                </span>
              )}
            </div>

            {isReplying && isAuthenticated && (
              <div className="mt-2.5 border-l-2 border-accent pl-3 sm:mt-3 sm:pl-4">
                <CommentForm
                  postId={postId}
                  parentId={comment.id}
                  placeholder={`Responder a @${comment.author.username}...`}
                  submitLabel="Responder"
                  onCancel={() => setReplyingToId(null)}
                />
              </div>
            )}

            {comment.replies.length > 0 && (
              <ul className="mt-3 space-y-3 border-l-2 border-line pl-3 sm:pl-4">
                {comment.replies.map((reply) => (
                  <li key={reply.id} className="min-w-0">
                    <CommentAuthorHeader comment={reply} nowMs={nowMs} />
                    <p className="mt-1.5 min-w-0 whitespace-pre-line break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-fg/95">
                      {reply.content}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
