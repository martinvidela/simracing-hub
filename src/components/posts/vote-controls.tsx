"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { togglePostVote } from "@/actions/vote";
import type { VoteValue } from "@/types/post";

type VoteControlsProps = {
  postId: string;
  score: number;
  currentUserVote: VoteValue;
  isAuthenticated: boolean;
};

type VoteDisplayState = {
  score: number;
  userVote: VoteValue;
};

type VoteDirection = "up" | "down";

function computeNextVoteState(
  state: VoteDisplayState,
  clicked: 1 | -1,
): VoteDisplayState {
  if (state.userVote === clicked) {
    return { score: state.score - clicked, userVote: null };
  }

  if (state.userVote === null) {
    return { score: state.score + clicked, userVote: clicked };
  }

  return { score: state.score + clicked * 2, userVote: clicked };
}

function ArrowIcon({ direction }: { direction: VoteDirection }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {direction === "up" ? (
        <path d="M12 19V5M5 12l7-7 7 7" />
      ) : (
        <path d="M12 5v14M19 12l-7 7-7-7" />
      )}
    </svg>
  );
}

export function VoteControls({
  postId,
  score,
  currentUserVote,
  isAuthenticated,
}: VoteControlsProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showAuthNotice, setShowAuthNotice] = useState(false);
  // Solo se setea al interactuar: nunca al montar ni tras recargar.
  const [animation, setAnimation] = useState<{
    direction: VoteDirection;
    nonce: number;
  } | null>(null);
  const [optimisticState, addOptimisticVote] = useOptimistic(
    { score, userVote: currentUserVote },
    computeNextVoteState,
  );

  function handleVote(value: 1 | -1) {
    setErrorMessage(null);

    if (!isAuthenticated) {
      setShowAuthNotice(true);
      return;
    }

    setShowAuthNotice(false);
    setAnimation((previous) => ({
      direction: value === 1 ? "up" : "down",
      nonce: (previous?.nonce ?? 0) + 1,
    }));

    startTransition(async () => {
      addOptimisticVote(value);
      const result = await togglePostVote({ postId, value });

      if (result.requiresAuth) {
        setShowAuthNotice(true);
        return;
      }

      if (!result.ok && result.error) {
        setErrorMessage(result.error);
      }
    });
  }

  const isUpActive = optimisticState.userVote === 1;
  const isDownActive = optimisticState.userVote === -1;

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="inline-flex items-center gap-1.5">
        <div className="inline-flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => handleVote(1)}
            disabled={isPending}
            aria-pressed={isUpActive}
            aria-label="Voto positivo"
            className={`inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-md transition-[transform,opacity,color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:min-w-0 sm:h-8 sm:w-8 ${
              isUpActive
                ? "bg-accent-soft text-accent"
                : "text-muted hover:bg-surface-2/60 hover:text-fg"
            }`}
          >
            <span
              key={`up-${animation?.direction === "up" ? animation.nonce : 0}`}
              onAnimationEnd={() => setAnimation(null)}
              className={`inline-flex ${
                animation?.direction === "up"
                  ? "animate-vote-up motion-reduce:animate-none"
                  : ""
              }`}
            >
              <ArrowIcon direction="up" />
            </span>
          </button>

          <span
            aria-label="Puntaje neto del post"
            className="min-w-6 text-center font-mono text-xs font-bold tabular-nums text-fg"
          >
            {optimisticState.score}
          </span>

          <button
            type="button"
            onClick={() => handleVote(-1)}
            disabled={isPending}
            aria-pressed={isDownActive}
            aria-label="Voto negativo"
            className={`inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-md transition-[transform,opacity,color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:min-w-0 sm:h-8 sm:w-8 ${
              isDownActive
                ? "bg-surface-2 text-fg"
                : "text-muted hover:bg-surface-2/60 hover:text-fg"
            }`}
          >
            <span
              key={`down-${animation?.direction === "down" ? animation.nonce : 0}`}
              onAnimationEnd={() => setAnimation(null)}
              className={`inline-flex ${
                animation?.direction === "down"
                  ? "animate-vote-down motion-reduce:animate-none"
                  : ""
              }`}
            >
              <ArrowIcon direction="down" />
            </span>
          </button>
        </div>
      </div>

      {showAuthNotice && (
        <div
          role="alert"
          className="rounded-lg border border-accent/50 bg-surface-2 px-3 py-2 font-mono text-[11px] text-fg"
        >
          Para votar tenés que estar registrado.{" "}
          <Link
            href="/login"
            className="font-semibold text-accent underline underline-offset-2 hover:text-fg"
          >
            Iniciar sesión / Registrarme
          </Link>
        </div>
      )}

      {errorMessage && (
        <p role="alert" className="font-mono text-[11px] text-danger">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
