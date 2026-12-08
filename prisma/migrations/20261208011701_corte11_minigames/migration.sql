-- CreateEnum
CREATE TYPE "MinigameType" AS ENUM ('SEMAFORO', 'FRENO');

-- CreateTable
CREATE TABLE "minigame_scores" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "game" "MinigameType" NOT NULL,
    "score_ms" INTEGER NOT NULL,
    "won_round" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "minigame_scores_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "minigame_scores_game_created_at_score_ms_idx" ON "minigame_scores"("game", "created_at", "score_ms");

-- CreateIndex
CREATE INDEX "minigame_scores_game_won_round_user_id_idx" ON "minigame_scores"("game", "won_round", "user_id");

-- AddForeignKey
ALTER TABLE "minigame_scores" ADD CONSTRAINT "minigame_scores_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
