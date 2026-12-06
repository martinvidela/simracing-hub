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
      <div className="inline-flex items-center gap-3">
        <div className="inline-flex items-center gap-0.5 rounded-xl border border-[#7B2FFF]/40 bg-[#2A0F4F] p-1">
          <button
            type="button"
            onClick={() => handleVote(1)}
            disabled={isPending}
            aria-pressed={isUpActive}
            aria-label="Voto positivo"
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2FFF] disabled:cursor-not-allowed disabled:opacity-60 ${
              isUpActive
                ? "bg-[#7B2FFF] text-white"
                : "bg-black/40 text-white/75 hover:bg-black/70 hover:text-white"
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

          <button
            type="button"
            onClick={() => handleVote(-1)}
            disabled={isPending}
            aria-pressed={isDownActive}
            aria-label="Voto negativo"
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-60 ${
              isDownActive
                ? "bg-white text-black"
                : "bg-black/40 text-white/75 hover:bg-black/70 hover:text-white"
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

        <span
          aria-label="Puntaje neto del post"
          className="min-w-8 font-mono text-sm font-bold tabular-nums text-white"
        >
          {optimisticState.score}
        </span>
      </div>

      {showAuthNotice && (
        <div
          role="alert"
          className="rounded-lg border border-[#7B2FFF]/50 bg-[#2A0F4F] px-3 py-2 font-mono text-[11px] text-white"
        >
          Para votar tenés que estar registrado.{" "}
          <Link
            href="/login"
            className="font-semibold text-[#7B2FFF] underline underline-offset-2 hover:text-white"
          >
            Iniciar sesión / Registrarme
          </Link>
        </div>
      )}

      {errorMessage && (
        <p role="alert" className="font-mono text-[11px] text-red-300">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
