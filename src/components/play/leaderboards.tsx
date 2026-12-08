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
    metricLabel: "Mejor tiempo",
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
    <div className="flex min-w-0 items-center gap-2">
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
            className="h-5 w-5 shrink-0 rounded-full border border-line object-cover"
          />
        </>
      ) : (
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-line bg-accent-soft font-mono text-[10px] font-bold text-fg">
          {initial}
        </span>
      )}
      <Link
        href={`/u/${encodeURIComponent(username)}`}
        className="inline-flex min-h-[40px] min-w-0 items-center truncate text-sm font-medium text-fg transition-[opacity] duration-150 hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
      >
        <span className="truncate">@{username}</span>
      </Link>
    </div>
  );
}

function GameLeaderboardCard({ board }: { board: GameLeaderboardData }) {
  const copy = GAME_COPY[board.game];

  return (
    <section className="ui-card min-w-0 rounded-xl border border-line bg-surface p-3.5 shadow-glow sm:rounded-2xl sm:p-5">
      <div className="border-b border-line pb-3">
        <h3 className="text-base font-bold tracking-tight text-fg">
          {copy.title}
        </h3>
        <p className="mt-0.5 text-xs text-muted">{copy.subtitle}</p>
      </div>

      <div className="mt-3 space-y-3">
        <div className="rounded-xl border border-line bg-surface-2 p-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-fg">
              Más rondas ganadas
            </h4>
            <span className="font-mono text-[11px] text-muted">Top 10</span>
          </div>

          {board.topWins.length === 0 ? (
            <p className="mt-2.5 text-xs text-muted">
              Todavía nadie ganó una ronda con amigos acá.
            </p>
          ) : (
            <ol className="mt-2.5 space-y-1.5">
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

        <div className="rounded-xl border border-line bg-surface-2 p-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-fg">
              Top 24 h
            </h4>
            <span className="font-mono text-[11px] text-muted">
              {copy.metricLabel}
            </span>
          </div>

          {board.top24hBest.length === 0 ? (
            <p className="mt-2.5 text-xs text-muted">
              Sin marcas en las últimas 24 h. ¡Tirate una ronda!
            </p>
          ) : (
            <ol className="mt-2.5 space-y-1.5">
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
    <section className="animate-enter min-w-0 space-y-3">
      <div className="flex flex-col items-start justify-between gap-1 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-2">
        <h2 className="text-base font-bold tracking-tight text-fg sm:text-lg">
          Rankings
        </h2>
        <p className="text-xs text-muted">
          De a 2 o más suman victorias; jugando solo igual marcás en el top
          24 h.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <GameLeaderboardCard board={data.semaforo} />
        <GameLeaderboardCard board={data.freno} />
      </div>
    </section>
  );
}
