export type MinigameKind = "SEMAFORO" | "FRENO" | "PIT_STOP";

export type RoomGameMode = MinigameKind | "ALEATORIO";

export type PersonalBest24h = Record<MinigameKind, number | null>;

export interface LeaderboardWinsEntry {
  userId: string;
  username: string;
  avatarUrl: string | null;
  wins: number;
}

export interface LeaderboardBestTimeEntry {
  userId: string;
  username: string;
  avatarUrl: string | null;
  bestMs: number;
}

export interface AllTimeRecordEntry {
  userId: string;
  username: string;
  avatarUrl: string | null;
  bestMs: number;
}

export interface GameLeaderboardData {
  game: MinigameKind;
  allTimeRecord: AllTimeRecordEntry | null;
  topWins24h: LeaderboardWinsEntry[];
  topWinsAllTime: LeaderboardWinsEntry[];
  topBest24h: LeaderboardBestTimeEntry[];
  topBestAllTime: LeaderboardBestTimeEntry[];
}

export interface MinigameLeaderboardsData {
  semaforo: GameLeaderboardData;
  freno: GameLeaderboardData;
  pitStop: GameLeaderboardData;
}
