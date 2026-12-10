"use client";

import Link from "next/link";
import { useState } from "react";
import type {
  GameLeaderboardData,
  MinigameLeaderboardsData,
} from "@/types/minigame";
import { isSafeHttpUrl } from "@/validators/post";

interface PlayLeaderboardsProps {
  data: MinigameLeaderboardsData;
}

type LeaderboardPeriod = "24h" | "all";

const GAME_COPY: Record<
  GameLeaderboardData["game"],
  { title: string; subtitle: string; metricLabel: string }
> = {
  SEMAFORO: {
    title: "Largada de Semáforo",
    subtitle: "Reflejos apenas se apagan las 5 luces.",
    metricLabel: "Mejor tiempo",
  },
  FRENO: {
    title: "Clavá el Freno",
    subtitle: "Frená en la zona ciega lo más cerca de la línea.",
    metricLabel: "Menor desvío",
  },
  PIT_STOP: {
    title: "Pit Stop Express",
    subtitle: "Cambiá las 4 ruedas en orden. Cada error suma 0.50 s.",
    metricLabel: "Mejor tiempo",
  },
};

function formatBest(game: GameLeaderboardData["game"], ms: number): string {
  if (game === "PIT_STOP") {
    return `${(ms / 1000).toFixed(3)}s`;
  }
  if (game === "FRENO") {
    return `±${ms} ms`;
  }
  return `${ms} ms`;
}

function PilotCell({
  username,
  avatarUrl,
  rank,
}: {
  username: string;
  avatarUrl: string | null;
  rank: number;
}) {
  const safeAvatar = isSafeHttpUrl(avatarUrl) ? avatarUrl : null;
  const initial = username.charAt(0).toUpperCase() || "P";

  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="w-5 shrink-0 font-mono text-xs font-semibold tabular-nums text-muted">
        #{rank}
      </span>
      {safeAvatar ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={safeAvatar}
            alt={username}
            className="h-5 w-5 shrink-0 rounded-full object-cover"
          />
        </>
      ) : (
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-2 font-mono text-[10px] font-bold text-fg">
          {initial}
        </span>
      )}
      <Link
        href={`/u/${encodeURIComponent(username)}`}
        className="inline-flex min-h-[40px] min-w-0 items-center truncate text-sm font-medium text-fg transition-[color] duration-150 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
      >
        <span className="truncate">@{username}</span>
      </Link>
    </div>
  );
}

function GameLeaderboardSection({
  board,
  period,
}: {
  board: GameLeaderboardData;
  period: LeaderboardPeriod;
}) {
  const copy = GAME_COPY[board.game];
  const topWins = period === "24h" ? board.topWins24h : board.topWinsAllTime;
  const topBest = period === "24h" ? board.topBest24h : board.topBestAllTime;
  const periodLabel = period === "24h" ? "24 h" : "Histórico";

  return (
    <section className="min-w-0 space-y-4">
      <div className="space-y-0.5">
        <h3 className="text-base font-bold tracking-tight text-fg">
          {copy.title}
        </h3>
        <p className="text-xs text-muted">{copy.subtitle}</p>
      </div>

      {/* Línea fija de Récord Histórico absoluto (siempre visible) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-line py-2.5 text-xs">
        <span className="font-semibold text-fg">Récord histórico</span>
        {board.allTimeRecord ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="font-mono text-sm font-bold tabular-nums text-accent">
              {formatBest(board.game, board.allTimeRecord.bestMs)}
            </span>
            <Link
              href={`/u/${encodeURIComponent(board.allTimeRecord.username)}`}
              className="min-w-0 truncate font-medium text-fg transition-[color] duration-150 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              @{board.allTimeRecord.username}
            </Link>
          </div>
        ) : (
          <span className="text-muted">Sin marcas todavía</span>
        )}
      </div>

      <div className="space-y-5">
        <div>
          <div className="flex items-center justify-between gap-2 pb-1.5">
            <h4 className="text-xs font-semibold text-fg">Más rondas ganadas</h4>
            <span className="font-mono text-[11px] text-muted">
              {periodLabel} · Top 10
            </span>
          </div>

          {topWins.length === 0 ? (
            <p className="border-t border-line py-3 text-xs text-muted">
              {period === "24h"
                ? "Todavía nadie ganó rondas en las últimas 24 h."
                : "Todavía nadie ganó una ronda con amigos acá."}
            </p>
          ) : (
            <ol className="divide-y divide-line border-t border-b border-line">
              {topWins.map((entry, index) => (
                <li
                  key={entry.userId}
                  className="flex items-center justify-between gap-3 py-1.5"
                >
                  <PilotCell
                    username={entry.username}
                    avatarUrl={entry.avatarUrl}
                    rank={index + 1}
                  />
                  <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-live">
                    {entry.wins} {entry.wins === 1 ? "ronda" : "rondas"}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 pb-1.5">
            <h4 className="text-xs font-semibold text-fg">
              {copy.metricLabel}
            </h4>
            <span className="font-mono text-[11px] text-muted">
              {periodLabel} · Top 10
            </span>
          </div>

          {topBest.length === 0 ? (
            <p className="border-t border-line py-3 text-xs text-muted">
              {period === "24h"
                ? "Sin marcas en las últimas 24 h. ¡Tirate una ronda!"
                : "Todavía no hay marcas registradas."}
            </p>
          ) : (
            <ol className="divide-y divide-line border-t border-b border-line">
              {topBest.map((entry, index) => (
                <li
                  key={entry.userId}
                  className="flex items-center justify-between gap-3 py-1.5"
                >
                  <PilotCell
                    username={entry.username}
                    avatarUrl={entry.avatarUrl}
                    rank={index + 1}
                  />
                  <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-fg">
                    {formatBest(board.game, entry.bestMs)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}

export function PlayLeaderboards({ data }: PlayLeaderboardsProps) {
  const [period, setPeriod] = useState<LeaderboardPeriod>("24h");

  return (
    <section className="animate-enter min-w-0 space-y-4 border-t border-line pt-5">
      <div className="flex flex-col items-start justify-between gap-2.5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-bold tracking-tight text-fg sm:text-lg">
            Rankings
          </h2>
          <p className="text-xs text-muted">
            De a 2 o más suman victorias; jugando solo igual marcás tu mejor
            tiempo.
          </p>
        </div>

        <div
          role="group"
          aria-label="Período de rankings"
          className="inline-flex shrink-0 items-center gap-1"
        >
          <button
            type="button"
            aria-pressed={period === "24h"}
            onClick={() => setPeriod("24h")}
            className={`inline-flex min-h-[40px] cursor-pointer items-center rounded-full px-3 py-1.5 text-xs font-semibold transition-[transform,opacity,color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 ${
              period === "24h"
                ? "bg-accent text-on-accent"
                : "bg-surface-2 text-muted hover:text-fg"
            }`}
          >
            24 h
          </button>
          <button
            type="button"
            aria-pressed={period === "all"}
            onClick={() => setPeriod("all")}
            className={`inline-flex min-h-[40px] cursor-pointer items-center rounded-full px-3 py-1.5 text-xs font-semibold transition-[transform,opacity,color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 ${
              period === "all"
                ? "bg-accent text-on-accent"
                : "bg-surface-2 text-muted hover:text-fg"
            }`}
          >
            Histórico
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        <GameLeaderboardSection board={data.semaforo} period={period} />
        <GameLeaderboardSection board={data.freno} period={period} />
        <GameLeaderboardSection board={data.pitStop} period={period} />
      </div>
    </section>
  );
}
