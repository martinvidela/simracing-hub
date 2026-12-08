"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { CommentForm } from "@/components/comments/comment-form";
import type { PostCommentItem, RootPostCommentItem } from "@/types/post";
import { isSafeHttpUrl } from "@/validators/post";

type CommentThreadProps = {
  postId: string;
  comments: RootPostCommentItem[];
  isAuthenticated: boolean;
};

const commentDateFormatter = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function CommentAuthorHeader({ comment }: { comment: PostCommentItem }) {
  const safeAvatarUrl = isSafeHttpUrl(comment.author.avatarUrl)
    ? comment.author.avatarUrl
    : null;
  const initial = comment.author.username.slice(0, 2).toUpperCase();

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
        {safeAvatarUrl ? (
          <Image
            src={safeAvatarUrl}
            alt={comment.author.username}
            width={28}
            height={28}
            unoptimized
            className="h-7 w-7 shrink-0 rounded-full border border-accent/60 object-cover"
          />
        ) : (
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-accent/60 bg-surface-2 font-mono text-[11px] font-bold text-fg">
            {initial}
          </div>
        )}

        <span className="min-w-0 truncate text-sm font-semibold text-fg">
          @{comment.author.username}
        </span>

        {comment.author.iracingName && (
          <span className="hidden truncate font-mono text-[11px] text-muted sm:inline">
            {comment.author.iracingName}
          </span>
        )}
      </div>

      <time
        dateTime={new Date(comment.createdAt).toISOString()}
        className="shrink-0 font-mono text-[11px] text-muted"
      >
        {commentDateFormatter.format(new Date(comment.createdAt))}
      </time>
    </div>
  );
}

export function CommentThread({
  postId,
  comments,
  isAuthenticated,
}: CommentThreadProps) {
  const [replyingToId, setReplyingToId] = useState<string | null>(null);

  if (comments.length === 0) {
    return (
      <div className="mt-6 rounded-xl border border-line bg-surface-2 p-6 text-center">
        <p className="font-mono text-sm text-muted">
          Todavía no hay comentarios en este hilo. Sé el primero en opinar.
        </p>
      </div>
    );
  }

  return (
    <ul className="mt-6 space-y-4">
      {comments.map((comment) => {
        const isReplying = replyingToId === comment.id;

        return (
          <li
            key={comment.id}
            className="min-w-0 rounded-xl border border-line bg-surface-2 p-3.5 sm:p-5"
          >
            <CommentAuthorHeader comment={comment} />

            <p className="mt-2 min-w-0 whitespace-pre-line break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-fg sm:mt-2.5">
              {comment.content}
            </p>

            <div className="mt-2 flex items-center justify-between gap-2 sm:mt-3">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() =>
                    setReplyingToId(isReplying ? null : comment.id)
                  }
                  className="inline-flex min-h-[40px] cursor-pointer items-center font-mono text-xs font-semibold text-accent transition hover:text-fg sm:min-h-0"
                >
                  {isReplying ? "Cerrar respuesta" : "Responder"}
                </button>
              ) : (
                <Link
                  href="/login"
                  className="inline-flex min-h-[40px] items-center font-mono text-xs text-muted transition hover:text-accent sm:min-h-0"
                >
                  Iniciá sesión para responder
                </Link>
              )}

              {comment.replies.length > 0 && (
                <span className="font-mono text-[11px] text-muted">
                  {comment.replies.length}{" "}
                  {comment.replies.length === 1 ? "respuesta" : "respuestas"}
                </span>
              )}
            </div>

            {isReplying && isAuthenticated && (
              <div className="mt-3 border-l-2 border-accent pl-2.5 sm:mt-4 sm:pl-4">
                <CommentForm
                  postId={postId}
                  parentId={comment.id}
                  placeholder={`Responder a @${comment.author.username}...`}
                  submitLabel="Publicar respuesta"
                  onCancel={() => setReplyingToId(null)}
                />
              </div>
            )}

            {comment.replies.length > 0 && (
              <ul className="mt-3 space-y-2.5 border-l-2 border-accent/45 pl-2.5 sm:mt-4 sm:space-y-3 sm:pl-4">
                {comment.replies.map((reply) => (
                  <li
                    key={reply.id}
                    className="min-w-0 rounded-xl border border-line bg-surface-2 p-3 sm:p-3.5"
                  >
                    <CommentAuthorHeader comment={reply} />
                    <p className="mt-2 min-w-0 whitespace-pre-line break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-fg">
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
