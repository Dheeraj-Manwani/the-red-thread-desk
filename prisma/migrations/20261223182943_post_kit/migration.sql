-- CreateEnum
CREATE TYPE "PostPlatform" AS ENUM ('INSTAGRAM', 'YOUTUBE', 'FACEBOOK', 'PINTEREST', 'WHATSAPP_STATUS');

-- CreateTable
CREATE TABLE "PostKit" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "about" TEXT NOT NULL,
    "offer" TEXT NOT NULL DEFAULT '',
    "videoUrl" TEXT,
    "videoName" TEXT,
    "creativeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PostKit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KitPost" (
    "id" TEXT NOT NULL,
    "kitId" TEXT NOT NULL,
    "platform" "PostPlatform" NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "caption" TEXT NOT NULL,
    "codeId" TEXT NOT NULL,
    "postedAt" TIMESTAMP(3),
    "url" TEXT,
    "postId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KitPost_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PostKit_createdAt_idx" ON "PostKit"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "KitPost_codeId_key" ON "KitPost"("codeId");

-- CreateIndex
CREATE INDEX "KitPost_postId_idx" ON "KitPost"("postId");

-- CreateIndex
CREATE UNIQUE INDEX "KitPost_kitId_platform_key" ON "KitPost"("kitId", "platform");

-- AddForeignKey
ALTER TABLE "PostKit" ADD CONSTRAINT "PostKit_creativeId_fkey" FOREIGN KEY ("creativeId") REFERENCES "Creative"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitPost" ADD CONSTRAINT "KitPost_kitId_fkey" FOREIGN KEY ("kitId") REFERENCES "PostKit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitPost" ADD CONSTRAINT "KitPost_codeId_fkey" FOREIGN KEY ("codeId") REFERENCES "SourceCode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitPost" ADD CONSTRAINT "KitPost_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;
