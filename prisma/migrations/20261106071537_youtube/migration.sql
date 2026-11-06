-- AlterEnum
ALTER TYPE "Channel" ADD VALUE 'YOUTUBE';

-- AlterTable
ALTER TABLE "Account" ADD COLUMN     "refreshToken" TEXT,
ADD COLUMN     "tokenExpiresAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Comment" ADD COLUMN     "replyDraft" TEXT;

-- AlterTable
ALTER TABLE "Trigger" ADD COLUMN     "autoReply" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "QuotaUsage" (
    "day" TEXT NOT NULL,
    "units" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuotaUsage_pkey" PRIMARY KEY ("day")
);
