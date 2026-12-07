-- AlterTable
ALTER TABLE "posts" ADD COLUMN     "media_thumbnail_url" TEXT;

-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "twitch_user_id" TEXT;

-- CreateIndex
CREATE INDEX "profiles_twitch_user_id_idx" ON "profiles"("twitch_user_id");
