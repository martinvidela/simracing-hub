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
        setErrorMessage(result.error ?? "No se pudo borrar el comentario.");
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleDelete}
        disabled={isPending}
        className="rounded-lg border border-line bg-surface px-2 py-0.5 font-mono text-[11px] text-muted transition hover:border-danger/60 hover:text-danger disabled:opacity-60"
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
    <section
      aria-label="Muro de firmas"
      className="rounded-2xl border border-line bg-surface p-6 shadow-glow"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-accent">
            Paddock Wall // Firmas
          </p>
          <h2 className="mt-1 text-xl font-bold text-fg">
            Muro del piloto ({comments.length})
          </h2>
        </div>
      </div>

      <div className="mt-5">
        {!currentUserId ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 p-4">
            <p className="text-sm text-muted">
              Iniciá sesión para dejar una firma en este muro.
            </p>
            <Link
              href="/login"
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-on-accent transition hover:bg-accent/85"
            >
              Iniciar sesión
            </Link>
          </div>
        ) : !viewerHasProfile ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 p-4">
            <p className="text-sm text-muted">
              Completá tu perfil de piloto para firmar muros.
            </p>
            <Link
              href="/onboarding"
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-on-accent transition hover:bg-accent/85"
            >
              Completar perfil
            </Link>
          </div>
        ) : (
          <form
            key={state.resetToken ?? "initial"}
            action={formAction}
            className="space-y-3"
          >
            <input type="hidden" name="profileId" value={profileId} />
            <textarea
              name="body"
              rows={2}
              required
              minLength={1}
              maxLength={400}
              placeholder="Dejá una firma, felicitación o desafío en pista..."
              className="w-full resize-y rounded-xl border border-line bg-bg px-4 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
            />

            {state.fieldErrors?.body?.[0] && (
              <p className="text-xs text-danger">{state.fieldErrors.body[0]}</p>
            )}

            {state.error && !state.fieldErrors?.body?.[0] && (
              <div
                role="alert"
                className="rounded-xl border border-danger/50 bg-danger/10 px-3.5 py-2.5 text-xs text-danger"
              >
                {state.error}
              </div>
            )}

            {state.successMessage && !state.error && (
              <div
                role="status"
                className="rounded-xl border border-accent bg-accent-soft px-3.5 py-2 text-xs text-fg"
              >
                {state.successMessage}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isPending}
                className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-on-accent transition hover:bg-accent/85 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isPending ? "Firmando..." : "Firmar muro"}
              </button>
            </div>
          </form>
        )}
      </div>

      {comments.length === 0 ? (
        <div className="mt-5 rounded-xl border border-line bg-surface-2 p-6 text-center">
          <p className="font-mono text-sm text-muted">
            Este muro todavía no tiene firmas.
          </p>
        </div>
      ) : (
        <ul className="mt-5 space-y-3">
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
                className="rounded-xl border border-line bg-surface-2 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {safeAvatarUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={safeAvatarUrl}
                        alt={comment.author.username}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-7 w-7 shrink-0 rounded-full border border-accent/60 object-cover"
                      />
                    ) : (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-accent/60 bg-surface font-mono text-[11px] font-bold text-fg">
                        {initial}
                      </div>
                    )}

                    <Link
                      href={`/u/${comment.author.username}`}
                      className="text-sm font-semibold text-fg transition hover:text-accent"
                    >
                      @{comment.author.username}
                    </Link>

                    {comment.author.iracingName && (
                      <span className="font-mono text-[11px] text-muted">
                        {comment.author.iracingName}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <time
                      dateTime={new Date(comment.createdAt).toISOString()}
                      className="font-mono text-[11px] text-muted"
                    >
                      {wallDateFormatter.format(new Date(comment.createdAt))}
                    </time>
                    {canDelete && (
                      <DeleteWallCommentButton commentId={comment.id} />
                    )}
                  </div>
                </div>

                <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-fg">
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
