-- CreateEnum
CREATE TYPE "CodeKind" AS ENUM ('POST', 'BIO', 'CUSTOM');

-- CreateEnum
CREATE TYPE "ClickTarget" AS ENUM ('WHATSAPP', 'SITE');

-- CreateEnum
CREATE TYPE "TouchKind" AS ENUM ('COMMENT', 'CODE', 'AD');

-- AlterTable
ALTER TABLE "Contact" ADD COLUMN     "personId" TEXT;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "postId" TEXT,
ADD COLUMN     "touchId" TEXT;

-- CreateTable
CREATE TABLE "Creative" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Creative_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Post" (
    "id" TEXT NOT NULL,
    "channel" "Channel" NOT NULL,
    "externalId" TEXT NOT NULL,
    "label" TEXT,
    "caption" TEXT,
    "url" TEXT,
    "thumbnail" TEXT,
    "postedAt" TIMESTAMP(3),
    "creativeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Post_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SourceCode" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" "CodeKind" NOT NULL,
    "label" TEXT NOT NULL DEFAULT '',
    "postId" TEXT,
    "flowId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SourceCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CodeClick" (
    "id" TEXT NOT NULL,
    "codeId" TEXT NOT NULL,
    "target" "ClickTarget" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CodeClick_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Person" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Person_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Touch" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "channel" "Channel" NOT NULL,
    "kind" "TouchKind" NOT NULL,
    "postId" TEXT,
    "codeId" TEXT,
    "commentId" TEXT,
    "adId" TEXT,
    "detail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Touch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "Post_creativeId_idx" ON "Post"("creativeId");

-- CreateIndex
CREATE UNIQUE INDEX "Post_channel_externalId_key" ON "Post"("channel", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "SourceCode_code_key" ON "SourceCode"("code");

-- CreateIndex
CREATE UNIQUE INDEX "SourceCode_postId_key" ON "SourceCode"("postId");

-- CreateIndex
CREATE INDEX "CodeClick_codeId_createdAt_idx" ON "CodeClick"("codeId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Touch_commentId_key" ON "Touch"("commentId");

-- CreateIndex
CREATE INDEX "Touch_personId_createdAt_idx" ON "Touch"("personId", "createdAt");

-- CreateIndex
CREATE INDEX "Touch_postId_createdAt_idx" ON "Touch"("postId", "createdAt");

-- CreateIndex
CREATE INDEX "Touch_codeId_idx" ON "Touch"("codeId");

-- CreateIndex
CREATE INDEX "Contact_personId_idx" ON "Contact"("personId");

-- CreateIndex
CREATE INDEX "Order_postId_idx" ON "Order"("postId");

-- AddForeignKey
ALTER TABLE "Contact" ADD CONSTRAINT "Contact_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_touchId_fkey" FOREIGN KEY ("touchId") REFERENCES "Touch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Post" ADD CONSTRAINT "Post_creativeId_fkey" FOREIGN KEY ("creativeId") REFERENCES "Creative"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceCode" ADD CONSTRAINT "SourceCode_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceCode" ADD CONSTRAINT "SourceCode_flowId_fkey" FOREIGN KEY ("flowId") REFERENCES "Flow"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CodeClick" ADD CONSTRAINT "CodeClick_codeId_fkey" FOREIGN KEY ("codeId") REFERENCES "SourceCode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Touch" ADD CONSTRAINT "Touch_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Touch" ADD CONSTRAINT "Touch_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Touch" ADD CONSTRAINT "Touch_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Touch" ADD CONSTRAINT "Touch_codeId_fkey" FOREIGN KEY ("codeId") REFERENCES "SourceCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Touch" ADD CONSTRAINT "Touch_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "Comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill (phase 9) ---------------------------------------------------------------------------

-- One person per phone number (contacts sharing it are the same human), one per contact without one.
INSERT INTO "Person" ("id", "createdAt", "updatedAt")
SELECT 'pp_' || md5("phone"), MIN("createdAt"), now() FROM "Contact" WHERE "phone" IS NOT NULL GROUP BY "phone";
UPDATE "Contact" SET "personId" = 'pp_' || md5("phone") WHERE "phone" IS NOT NULL;
INSERT INTO "Person" ("id", "createdAt", "updatedAt")
SELECT 'pc_' || "id", "createdAt", now() FROM "Contact" WHERE "phone" IS NULL;
UPDATE "Contact" SET "personId" = 'pc_' || "id" WHERE "phone" IS NULL;

-- A post for every post or reel that has comments.
INSERT INTO "Post" ("id", "channel", "externalId", "createdAt", "updatedAt")
SELECT 'po_' || md5("channel"::text || ':' || "mediaId"), "channel", "mediaId", MIN("createdAt"), now()
FROM "Comment" GROUP BY "channel", "mediaId";

-- Their codes: IG1, IG2… and FB1, FB2… in the order the posts first got comments.
INSERT INTO "SourceCode" ("id", "code", "kind", "label", "postId", "createdAt")
SELECT 'sc_' || "id",
       (CASE "channel" WHEN 'INSTAGRAM' THEN 'IG' WHEN 'FACEBOOK' THEN 'FB' ELSE 'WA' END)
         || row_number() OVER (PARTITION BY "channel" ORDER BY "createdAt", "id"),
       'POST'::"CodeKind", '', "id", now()
FROM "Post";

-- The link-in-bio page's code.
INSERT INTO "SourceCode" ("id", "code", "kind", "label", "createdAt")
VALUES ('sc_bio', 'BIO', 'BIO'::"CodeKind", 'Link-in-bio page', now())
ON CONFLICT ("code") DO NOTHING;

-- Every past comment is a touch on its post.
INSERT INTO "Touch" ("id", "personId", "contactId", "channel", "kind", "postId", "commentId", "detail", "createdAt")
SELECT 'tc_' || c."id", ct."personId", c."contactId", c."channel", 'COMMENT'::"TouchKind",
       'po_' || md5(c."channel"::text || ':' || c."mediaId"), c."id", left(c."text", 120), c."createdAt"
FROM "Comment" c
JOIN "Contact" ct ON ct."id" = c."contactId"
WHERE ct."personId" IS NOT NULL;
