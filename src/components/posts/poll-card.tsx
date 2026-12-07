"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { votePoll } from "@/actions/poll";
import type { PostPoll } from "@/types/post";

type PollCardProps = {
  postId: string;
  poll: PostPoll;
  isAuthenticated: boolean;
};

function applyOptimisticPollVote(poll: PostPoll, clickedOptionId: string): PostPoll {
  const previousOptionId = poll.userVotedOptionId;

  if (previousOptionId === clickedOptionId) {
    return {
      totalVotes: Math.max(0, poll.totalVotes - 1),
      userVotedOptionId: null,
      options: poll.options.map((option) =>
        option.id === clickedOptionId
          ? { ...option, votesCount: Math.max(0, option.votesCount - 1) }
          : option,
      ),
    };
  }

  if (previousOptionId === null) {
    return {
      totalVotes: poll.totalVotes + 1,
      userVotedOptionId: clickedOptionId,
      options: poll.options.map((option) =>
        option.id === clickedOptionId
          ? { ...option, votesCount: option.votesCount + 1 }
          : option,
      ),
    };
  }

  return {
    totalVotes: poll.totalVotes,
    userVotedOptionId: clickedOptionId,
    options: poll.options.map((option) => {
      if (option.id === previousOptionId) {
        return { ...option, votesCount: Math.max(0, option.votesCount - 1) };
      }
      if (option.id === clickedOptionId) {
        return { ...option, votesCount: option.votesCount + 1 };
      }
      return option;
    }),
  };
}

export function PollCard({ postId, poll, isAuthenticated }: PollCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [optimisticPoll, addOptimisticPollVote] = useOptimistic(
    poll,
    applyOptimisticPollVote,
  );

  const hasVoted = optimisticPoll.userVotedOptionId !== null;

  function handleOptionClick(optionId: string) {
    setErrorMessage(null);

    if (!isAuthenticated) {
      router.push("/login");
      return;
    }

    startTransition(async () => {
      addOptimisticPollVote(optionId);
      const result = await votePoll({ postId, optionId });

      if (result.requiresAuth) {
        router.push("/login");
        return;
      }

      if (!result.ok && result.error) {
        setErrorMessage(result.error);
      }
    });
  }

  return (
    <div
      aria-label="Encuesta"
      className="mt-4 rounded-xl border border-line bg-surface p-4"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
          Encuesta
        </span>

        {hasVoted && (
          <span className="font-mono text-xs tabular-nums text-muted">
            {optimisticPoll.totalVotes}{" "}
            {optimisticPoll.totalVotes === 1 ? "voto" : "votos"}
          </span>
        )}
      </div>

      <ul className="space-y-2">
        {optimisticPoll.options.map((option) => {
          const isSelected = optimisticPoll.userVotedOptionId === option.id;
          const percentage =
            hasVoted && optimisticPoll.totalVotes > 0
              ? Math.round((option.votesCount / optimisticPoll.totalVotes) * 100)
              : 0;

          return (
            <li key={option.id}>
              <button
                type="button"
                onClick={() => handleOptionClick(option.id)}
                disabled={isPending}
                aria-pressed={isSelected}
                className={`relative w-full overflow-hidden rounded-lg border px-3.5 py-2.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-75 ${
                  isSelected
                    ? "border-accent bg-surface-2"
                    : "border-line bg-bg hover:border-accent/70"
                }`}
              >
                {hasVoted && (
                  <span
                    aria-hidden="true"
                    style={{ width: `${percentage}%` }}
                    className={`pointer-events-none absolute inset-y-0 left-0 transition-all duration-300 ${
                      isSelected ? "bg-accent/25" : "bg-accent-soft"
                    }`}
                  />
                )}

                <span className="relative z-10 flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        isSelected ? "bg-accent" : "border border-muted/70"
                      }`}
                    />
                    <span className="truncate text-sm font-medium text-fg">
                      {option.label}
                    </span>
                  </span>

                  {hasVoted && (
                    <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-fg">
                      {percentage}%{" "}
                      <span className="text-muted">({option.votesCount})</span>
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <p className="mt-2.5 font-mono text-[11px] text-muted">
        {!isAuthenticated
          ? "Iniciá sesión para votar en esta encuesta."
          : hasVoted
            ? "Tocá una opción para cambiar o quitar tu voto."
            : "Votá una opción para ver los resultados."}
      </p>

      {errorMessage && (
        <p role="alert" className="mt-2 font-mono text-xs text-danger">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
