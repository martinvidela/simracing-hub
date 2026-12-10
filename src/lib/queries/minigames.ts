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

function hydrateWins(
  rows: Awaited<ReturnType<typeof fetchTopWinsByGame>>,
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
  rows: Awaited<ReturnType<typeof fetchTopBestByGame>>,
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

  let SEMAFORO: number | null = null;
  let FRENO: number | null = null;

  for (const row of rows) {
    const score = row._min.scoreMs;
    if (typeof score !== "number") {
      continue;
    }
    if (row.game === "SEMAFORO") {
      SEMAFORO = score;
    } else if (row.game === "FRENO") {
      FRENO = score;
    }
  }

  return { SEMAFORO, FRENO };
}

export async function getMinigameLeaderboards(): Promise<MinigameLeaderboardsData> {
  const since = new Date(Date.now() - TWENTY_FOUR_HOURS_MS);

  const [
    semaforoWins24h,
    semaforoWinsAllTime,
    semaforoBest24h,
    semaforoBestAllTime,
    frenoWins24h,
    frenoWinsAllTime,
    frenoBest24h,
    frenoBestAllTime,
  ] = await Promise.all([
    fetchTopWinsByGame("SEMAFORO", since),
    fetchTopWinsByGame("SEMAFORO"),
    fetchTopBestByGame("SEMAFORO", since),
    fetchTopBestByGame("SEMAFORO"),
    fetchTopWinsByGame("FRENO", since),
    fetchTopWinsByGame("FRENO"),
    fetchTopBestByGame("FRENO", since),
    fetchTopBestByGame("FRENO"),
  ]);

  const userIds = Array.from(
    new Set([
      ...semaforoWins24h.map((row) => row.userId),
      ...semaforoWinsAllTime.map((row) => row.userId),
      ...semaforoBest24h.map((row) => row.userId),
      ...semaforoBestAllTime.map((row) => row.userId),
      ...frenoWins24h.map((row) => row.userId),
      ...frenoWinsAllTime.map((row) => row.userId),
      ...frenoBest24h.map((row) => row.userId),
      ...frenoBestAllTime.map((row) => row.userId),
    ]),
  );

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

  const semaforoBestAllHydrated = hydrateBest(semaforoBestAllTime, profilesById);
  const frenoBestAllHydrated = hydrateBest(frenoBestAllTime, profilesById);

  const semaforo: GameLeaderboardData = {
    game: "SEMAFORO",
    allTimeRecord: semaforoBestAllHydrated[0] ?? null,
    topWins24h: hydrateWins(semaforoWins24h, profilesById),
    topWinsAllTime: hydrateWins(semaforoWinsAllTime, profilesById),
    topBest24h: hydrateBest(semaforoBest24h, profilesById),
    topBestAllTime: semaforoBestAllHydrated,
  };

  const freno: GameLeaderboardData = {
    game: "FRENO",
    allTimeRecord: frenoBestAllHydrated[0] ?? null,
    topWins24h: hydrateWins(frenoWins24h, profilesById),
    topWinsAllTime: hydrateWins(frenoWinsAllTime, profilesById),
    topBest24h: hydrateBest(frenoBest24h, profilesById),
    topBestAllTime: frenoBestAllHydrated,
  };

  return { semaforo, freno };
}
