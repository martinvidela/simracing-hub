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
    <div aria-label="Encuesta" className="mt-3 min-w-0">
      <ul className="space-y-1.5">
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
                className={`relative flex min-h-[42px] w-full cursor-pointer items-center overflow-hidden rounded-md px-3 py-1.5 text-left transition-[transform,opacity,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-75 sm:h-10 sm:min-h-0 sm:py-0 ${
                  isSelected
                    ? "bg-surface-2 ring-1 ring-inset ring-accent"
                    : "bg-surface-2/70 hover:bg-surface-2"
                }`}
              >
                {hasVoted && (
                  <span
                    aria-hidden="true"
                    style={{ width: `${percentage}%` }}
                    className={`pointer-events-none absolute inset-y-0 left-0 transition-[width,background-color] duration-200 ${
                      isSelected ? "bg-accent/35" : "bg-accent/20"
                    }`}
                  />
                )}

                <span className="relative z-10 flex w-full min-w-0 items-center justify-between gap-3">
                  <span className="min-w-0 truncate text-sm font-medium text-fg">
                    {option.label}
                  </span>

                  {hasVoted && (
                    <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-fg">
                      {percentage}%
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {hasVoted && (
        <p className="mt-1.5 font-mono text-xs tabular-nums text-muted">
          {optimisticPoll.totalVotes}{" "}
          {optimisticPoll.totalVotes === 1 ? "voto" : "votos"}
        </p>
      )}

      {errorMessage && (
        <p role="alert" className="mt-1.5 text-xs text-danger">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
