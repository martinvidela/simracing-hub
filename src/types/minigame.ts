export type MinigameKind = "SEMAFORO" | "FRENO";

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

export interface GameLeaderboardData {
  game: MinigameKind;
  topWins: LeaderboardWinsEntry[];
  top24hBest: LeaderboardBestTimeEntry[];
}

export interface MinigameLeaderboardsData {
  semaforo: GameLeaderboardData;
  freno: GameLeaderboardData;
}
