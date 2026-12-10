import type { MinigameType } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type {
  GameLeaderboardData,
  LeaderboardBestTimeEntry,
  LeaderboardWinsEntry,
  MinigameLeaderboardsData,
  PersonalBest24h,
} from "@/types/minigame";

interface ProfileSummary {
  username: string;
  avatarUrl: string | null;
}

const LEADERBOARD_LIMIT = 10;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

async function fetchTopWinsByGame(game: MinigameType, since?: Date) {
  return prisma.minigameScore.groupBy({
    by: ["userId"],
    where: {
      game,
      wonRound: true,
      ...(since
        ? {
            createdAt: {
              gte: since,
            },
          }
        : {}),
    },
    _count: {
      id: true,
    },
    _min: {
      scoreMs: true,
    },
    orderBy: [
      {
        _count: {
          id: "desc",
        },
      },
      {
        _min: {
          scoreMs: "asc",
        },
      },
    ],
    take: LEADERBOARD_LIMIT,
  });
}

async function fetchTopBestByGame(game: MinigameType, since?: Date) {
  return prisma.minigameScore.groupBy({
    by: ["userId"],
    where: {
      game,
      ...(since
        ? {
            createdAt: {
              gte: since,
            },
          }
        : {}),
    },
    _min: {
      scoreMs: true,
      createdAt: true,
    },
    orderBy: [
      {
        _min: {
          scoreMs: "asc",
        },
      },
      {
        _min: {
          createdAt: "asc",
        },
      },
    ],
    take: LEADERBOARD_LIMIT,
  });
}

type WinsRows = Awaited<ReturnType<typeof fetchTopWinsByGame>>;
type BestRows = Awaited<ReturnType<typeof fetchTopBestByGame>>;

interface RawGameBoards {
  game: MinigameType;
  wins24h: WinsRows;
  winsAllTime: WinsRows;
  best24h: BestRows;
  bestAllTime: BestRows;
}

async function fetchRawGameBoards(
  game: MinigameType,
  since: Date,
): Promise<RawGameBoards> {
  const [wins24h, winsAllTime, best24h, bestAllTime] = await Promise.all([
    fetchTopWinsByGame(game, since),
    fetchTopWinsByGame(game),
    fetchTopBestByGame(game, since),
    fetchTopBestByGame(game),
  ]);

  return { game, wins24h, winsAllTime, best24h, bestAllTime };
}

function hydrateWins(
  rows: WinsRows,
  profilesById: Map<string, ProfileSummary>,
): LeaderboardWinsEntry[] {
  return rows.map((row) => {
    const profile = profilesById.get(row.userId);
    return {
      userId: row.userId,
      username: profile?.username ?? "Piloto",
      avatarUrl: profile?.avatarUrl ?? null,
      wins: row._count.id,
    };
  });
}

function hydrateBest(
  rows: BestRows,
  profilesById: Map<string, ProfileSummary>,
): LeaderboardBestTimeEntry[] {
  return rows
    .filter(
      (row): row is typeof row & { _min: { scoreMs: number } } =>
        typeof row._min.scoreMs === "number",
    )
    .map((row) => {
      const profile = profilesById.get(row.userId);
      return {
        userId: row.userId,
        username: profile?.username ?? "Piloto",
        avatarUrl: profile?.avatarUrl ?? null,
        bestMs: row._min.scoreMs,
      };
    });
}

function collectUserIds(boards: RawGameBoards[]): string[] {
  const ids = new Set<string>();
  for (const board of boards) {
    for (const row of board.wins24h) ids.add(row.userId);
    for (const row of board.winsAllTime) ids.add(row.userId);
    for (const row of board.best24h) ids.add(row.userId);
    for (const row of board.bestAllTime) ids.add(row.userId);
  }
  return Array.from(ids);
}

function buildGameBoard(
  raw: RawGameBoards,
  profilesById: Map<string, ProfileSummary>,
  game: GameLeaderboardData["game"],
): GameLeaderboardData {
  const bestAllTime = hydrateBest(raw.bestAllTime, profilesById);

  return {
    game,
    allTimeRecord: bestAllTime[0] ?? null,
    topWins24h: hydrateWins(raw.wins24h, profilesById),
    topWinsAllTime: hydrateWins(raw.winsAllTime, profilesById),
    topBest24h: hydrateBest(raw.best24h, profilesById),
    topBestAllTime: bestAllTime,
  };
}

export async function getUserMinigameBest24h(
  userId: string,
): Promise<PersonalBest24h> {
  const since = new Date(Date.now() - TWENTY_FOUR_HOURS_MS);
  const rows = await prisma.minigameScore.groupBy({
    by: ["game"],
    where: {
      userId,
      createdAt: {
        gte: since,
      },
    },
    _min: {
      scoreMs: true,
    },
  });

  const best: PersonalBest24h = {
    SEMAFORO: null,
    FRENO: null,
    PIT_STOP: null,
  };

  for (const row of rows) {
    const score = row._min.scoreMs;
    if (typeof score !== "number") {
      continue;
    }
    if (
      row.game === "SEMAFORO" ||
      row.game === "FRENO" ||
      row.game === "PIT_STOP"
    ) {
      best[row.game] = score;
    }
  }

  return best;
}

export async function getMinigameLeaderboards(): Promise<MinigameLeaderboardsData> {
  const since = new Date(Date.now() - TWENTY_FOUR_HOURS_MS);

  const [semaforoRaw, frenoRaw, pitStopRaw] = await Promise.all([
    fetchRawGameBoards("SEMAFORO", since),
    fetchRawGameBoards("FRENO", since),
    fetchRawGameBoards("PIT_STOP", since),
  ]);

  const userIds = collectUserIds([semaforoRaw, frenoRaw, pitStopRaw]);

  const profiles =
    userIds.length > 0
      ? await prisma.profile.findMany({
          where: { id: { in: userIds } },
          select: {
            id: true,
            username: true,
            avatarUrl: true,
          },
        })
      : [];

  const profilesById = new Map<string, ProfileSummary>(
    profiles.map((profile) => [
      profile.id,
      { username: profile.username, avatarUrl: profile.avatarUrl },
    ]),
  );

  return {
    semaforo: buildGameBoard(semaforoRaw, profilesById, "SEMAFORO"),
    freno: buildGameBoard(frenoRaw, profilesById, "FRENO"),
    pitStop: buildGameBoard(pitStopRaw, profilesById, "PIT_STOP"),
  };
}
