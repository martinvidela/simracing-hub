import Link from "next/link";
import type {
  GameLeaderboardData,
  MinigameLeaderboardsData,
} from "@/types/minigame";
import { isSafeHttpUrl } from "@/validators/post";

interface PlayLeaderboardsProps {
  data: MinigameLeaderboardsData;
}

const GAME_COPY: Record<
  GameLeaderboardData["game"],
  { title: string; subtitle: string; metricLabel: string }
> = {
  SEMAFORO: {
    title: "Largada de Semáforo",
    subtitle: "Reflejos apenas se apagan las 5 luces.",
    metricLabel: "Mejor reacción",
  },
  FRENO: {
    title: "Clavá el Freno",
    subtitle: "Frená a ojo lo más cerca del objetivo.",
    metricLabel: "Menor error",
  },
};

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
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="w-5 shrink-0 font-mono text-xs font-semibold tabular-nums text-muted">
        #{rank}
      </span>
      {safeAvatar ? (
        <>
          {/* <img> intencional: los avatares pueden venir de distintos hosts externos sin remotePatterns. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={safeAvatar}
            alt={username}
            className="h-6 w-6 shrink-0 rounded-full border border-line object-cover"
          />
        </>
      ) : (
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line bg-accent-soft font-mono text-[11px] font-bold text-fg">
          {initial}
        </span>
      )}
      <Link
        href={`/u/${encodeURIComponent(username)}`}
        className="truncate text-sm font-medium text-fg transition hover:text-accent"
      >
        @{username}
      </Link>
    </div>
  );
}

function GameLeaderboardCard({ board }: { board: GameLeaderboardData }) {
  const copy = GAME_COPY[board.game];

  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-glow sm:p-6">
      <div className="border-b border-line pb-4">
        <h2 className="text-lg font-bold tracking-tight text-fg">
          {copy.title}
        </h2>
        <p className="mt-1 text-xs text-muted">{copy.subtitle}</p>
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-fg">
              Top 10 Rondas ganadas
            </h3>
            <span className="font-mono text-[11px] text-muted">Histórico</span>
          </div>

          {board.topWins.length === 0 ? (
            <p className="mt-4 text-xs text-muted">
              Todavía no hay ganadores en rondas contra otros pilotos.
            </p>
          ) : (
            <ol className="mt-3 space-y-2">
              {board.topWins.map((entry, index) => (
                <li
                  key={entry.userId}
                  className="flex items-center justify-between gap-3 rounded-lg bg-surface px-2.5 py-1.5"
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

        <div className="rounded-xl border border-line bg-surface-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-fg">
              Top 10 Últimas 24 h
            </h3>
            <span className="font-mono text-[11px] text-muted">
              {copy.metricLabel}
            </span>
          </div>

          {board.top24hBest.length === 0 ? (
            <p className="mt-4 text-xs text-muted">
              Sin marcas en las últimas 24 h. ¡Tirate una ronda!
            </p>
          ) : (
            <ol className="mt-3 space-y-2">
              {board.top24hBest.map((entry, index) => (
                <li
                  key={entry.userId}
                  className="flex items-center justify-between gap-3 rounded-lg bg-surface px-2.5 py-1.5"
                >
                  <PilotCell
                    username={entry.username}
                    avatarUrl={entry.avatarUrl}
                    rank={index + 1}
                  />
                  <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-fg">
                    {board.game === "FRENO" ? "±" : ""}
                    {entry.bestMs} ms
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
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold tracking-tight text-fg">
          Rankings de la pista
        </h2>
        <p className="text-xs text-muted">
          Los duelos de 2 o más pilotos suman rondas ganadas; jugando solo
          también marcás para las últimas 24 h.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <GameLeaderboardCard board={data.semaforo} />
        <GameLeaderboardCard board={data.freno} />
      </div>
    </div>
  );
}
