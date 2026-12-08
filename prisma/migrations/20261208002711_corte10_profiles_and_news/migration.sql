-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "banner_url" TEXT,
ADD COLUMN     "bio" VARCHAR(280);

-- CreateTable
CREATE TABLE "profile_comments" (
    "id" UUID NOT NULL,
    "profile_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" VARCHAR(400) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "profile_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "profile_comments_profile_id_created_at_idx" ON "profile_comments"("profile_id", "created_at");

-- CreateIndex
CREATE INDEX "profile_comments_author_id_idx" ON "profile_comments"("author_id");

-- AddForeignKey
ALTER TABLE "profile_comments" ADD CONSTRAINT "profile_comments_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_comments" ADD CONSTRAINT "profile_comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
