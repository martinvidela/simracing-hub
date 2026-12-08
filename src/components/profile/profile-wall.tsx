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
  wallCount: number;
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
    <div className="flex shrink-0 flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleDelete}
        disabled={isPending}
        className="inline-flex min-h-[44px] cursor-pointer items-center px-1.5 text-xs font-medium text-muted transition-[transform,opacity,color] duration-150 hover:text-danger active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
      >
        {isPending ? "..." : "Borrar"}
      </button>
      {errorMessage && (
        <span role="alert" className="text-[11px] text-danger">
          {errorMessage}
        </span>
      )}
    </div>
  );
}

export function ProfileWall({
  profileId,
  comments,
  wallCount,
  currentUserId,
  viewerHasProfile,
}: ProfileWallProps) {
  const [state, formAction, isPending] = useActionState(
    createProfileComment,
    initialState,
  );

  return (
    <section
      id="muro"
      aria-labelledby="profile-wall-heading"
      className="min-w-0 scroll-mt-16 border-t border-line pt-4 sm:scroll-mt-20 sm:pt-6"
    >
      <div className="flex items-baseline gap-2">
        <h2
          id="profile-wall-heading"
          className="text-base font-bold tracking-tight text-fg"
        >
          Muro
        </h2>
        <span aria-hidden="true" className="text-muted">
          ·
        </span>
        <span className="font-mono text-xs font-medium tabular-nums text-muted">
          {wallCount}
        </span>
      </div>

      {!currentUserId ? (
        <p className="mt-2 text-xs text-muted">
          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center font-medium text-accent underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
          >
            Iniciá sesión
          </Link>{" "}
          para dejar una firma en el muro.
        </p>
      ) : !viewerHasProfile ? (
        <p className="mt-2 text-xs text-muted">
          <Link
            href="/onboarding"
            className="inline-flex min-h-[44px] items-center font-medium text-accent underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
          >
            Completá tu perfil
          </Link>{" "}
          para firmar en muros.
        </p>
      ) : (
        <form
          key={state.resetToken ?? "initial"}
          action={formAction}
          className="mt-4 space-y-2.5"
        >
          <input type="hidden" name="profileId" value={profileId} />
          <textarea
            name="body"
            rows={2}
            required
            minLength={1}
            maxLength={400}
            aria-label="Escribir firma en el muro"
            placeholder="Dejá una firma en el muro..."
            className="min-h-[44px] w-full resize-y rounded-lg border border-line bg-bg px-3.5 py-2.5 text-base text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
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
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
            >
              {isPending ? "Firmando..." : "Firmar"}
            </button>
          </div>
        </form>
      )}

      {comments.length === 0 ? (
        <p className="mt-4 text-sm text-muted">
          Todavía nadie firmó este muro.
        </p>
      ) : (
        <ul className="mt-4 border-t border-line">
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
              <li
                key={comment.id}
                className="min-w-0 border-b border-line py-3 sm:py-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    {safeAvatarUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={safeAvatarUrl}
                        alt={comment.author.username}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-6 w-6 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[10px] font-bold text-fg">
                        {initial}
                      </div>
                    )}

                    <Link
                      href={`/u/${comment.author.username}`}
                      className="min-w-0 truncate text-sm font-semibold text-fg transition-[opacity] duration-150 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      @{comment.author.username}
                    </Link>

                    <span aria-hidden="true" className="shrink-0 text-muted">
                      ·
                    </span>

                    <time
                      dateTime={new Date(comment.createdAt).toISOString()}
                      className="shrink-0 font-mono text-xs tabular-nums text-muted"
                    >
                      {wallDateFormatter.format(new Date(comment.createdAt))}
                    </time>
                  </div>

                  {canDelete && (
                    <DeleteWallCommentButton commentId={comment.id} />
                  )}
                </div>

                <p className="mt-1.5 min-w-0 whitespace-pre-line break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-fg">
                  {comment.body}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
