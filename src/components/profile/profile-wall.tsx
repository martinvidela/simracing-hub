"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import {
  createProfileComment,
  deleteProfileComment,
  type ProfileCommentActionState,
} from "@/actions/profile";
import { isSafeHttpUrl } from "@/validators/post";

export type WallCommentItem = {
  id: string;
  profileId: string;
  authorId: string;
  body: string;
  createdAt: Date | string;
  author: {
    username: string;
    iracingName: string | null;
    avatarUrl: string | null;
  };
};

type ProfileWallProps = {
  profileId: string;
  comments: WallCommentItem[];
  currentUserId: string | null;
  viewerHasProfile: boolean;
};

const initialState: ProfileCommentActionState = {};

const wallDateFormatter = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function DeleteWallCommentButton({ commentId }: { commentId: string }) {
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleDelete() {
    setErrorMessage(null);
    startTransition(async () => {
      const result = await deleteProfileComment(commentId);
      if (!result.ok) {
        setErrorMessage(result.error ?? "No se pudo borrar el mensaje.");
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleDelete}
        disabled={isPending}
        className="inline-flex min-h-[44px] cursor-pointer items-center rounded-xl border border-line bg-surface px-3 py-1 font-mono text-[11px] text-muted transition-[transform,opacity,border-color] duration-150 hover:border-danger/60 hover:text-danger active:scale-[0.98] disabled:opacity-60 sm:min-h-0 sm:rounded-lg sm:px-2 sm:py-0.5"
      >
        {isPending ? "..." : "Borrar"}
      </button>
      {errorMessage && (
        <span role="alert" className="font-mono text-[11px] text-danger">
          {errorMessage}
        </span>
      )}
    </div>
  );
}

export function ProfileWall({
  profileId,
  comments,
  currentUserId,
  viewerHasProfile,
}: ProfileWallProps) {
  const [state, formAction, isPending] = useActionState(
    createProfileComment,
    initialState,
  );

  return (
    <div className="min-w-0">
      <div className="border-b border-line py-4">
        {!currentUserId ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              Iniciá sesión para escribirle en el muro.
            </p>
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] sm:min-h-0"
            >
              Iniciar sesión
            </Link>
          </div>
        ) : !viewerHasProfile ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              Completá tu perfil para escribir en muros.
            </p>
            <Link
              href="/onboarding"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] sm:min-h-0"
            >
              Completar perfil
            </Link>
          </div>
        ) : (
          <form
            key={state.resetToken ?? "initial"}
            action={formAction}
            className="space-y-2.5"
          >
            <input type="hidden" name="profileId" value={profileId} />
            <textarea
              name="body"
              rows={2}
              required
              minLength={1}
              maxLength={400}
              placeholder="Tirale algo en el muro..."
              className="w-full resize-y rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
            />

            {state.fieldErrors?.body?.[0] && (
              <p className="text-xs text-danger">{state.fieldErrors.body[0]}</p>
            )}

            {state.error && !state.fieldErrors?.body?.[0] && (
              <p role="alert" className="text-xs text-danger">
                {state.error}
              </p>
            )}

            {state.successMessage && !state.error && (
              <p role="status" className="text-xs text-live">
                {state.successMessage}
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
              >
                {isPending ? "Enviando..." : "Publicar en muro"}
              </button>
            </div>
          </form>
        )}
      </div>

      {comments.length === 0 ? (
        <div className="border-b border-line py-8 text-center">
          <p className="text-sm text-muted">
            Todavía nadie escribió en este muro.
          </p>
        </div>
      ) : (
        <ul>
          {comments.map((comment) => {
            const safeAvatarUrl = isSafeHttpUrl(comment.author.avatarUrl)
              ? comment.author.avatarUrl
              : null;
            const initial = comment.author.username.slice(0, 2).toUpperCase();
            const canDelete = Boolean(
              currentUserId &&
                (currentUserId === comment.authorId ||
                  currentUserId === comment.profileId),
            );

            return (
              <li key={comment.id} className="min-w-0 border-b border-line py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {safeAvatarUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={safeAvatarUrl}
                        alt={comment.author.username}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-7 w-7 shrink-0 rounded-full border border-line object-cover"
                      />
                    ) : (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 font-mono text-[11px] font-bold text-fg">
                        {initial}
                      </div>
                    )}

                    <Link
                      href={`/u/${comment.author.username}`}
                      className="min-w-0 truncate text-sm font-semibold text-fg transition-[opacity] duration-150 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      @{comment.author.username}
                    </Link>

                    {comment.author.iracingName && (
                      <span className="truncate text-xs text-muted">
                        {comment.author.iracingName}
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    <time
                      dateTime={new Date(comment.createdAt).toISOString()}
                      className="font-mono text-xs tabular-nums text-muted"
                    >
                      {wallDateFormatter.format(new Date(comment.createdAt))}
                    </time>
                    {canDelete && (
                      <DeleteWallCommentButton commentId={comment.id} />
                    )}
                  </div>
                </div>

                <p className="mt-2 min-w-0 whitespace-pre-line break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-fg">
                  {comment.body}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
