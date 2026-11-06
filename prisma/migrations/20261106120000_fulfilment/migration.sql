-- CreateEnum
CREATE TYPE "ProofStatus" AS ENUM ('SENT', 'APPROVED', 'CHANGES');

-- AlterEnum
ALTER TYPE "SequenceStart" ADD VALUE 'DETAILS_PENDING';

-- AlterTable
ALTER TABLE "Broadcast" ADD COLUMN     "eventMonth" TEXT,
ADD COLUMN     "notOrdered" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Contact" ADD COLUMN     "eventDate" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "deliveredAt" TIMESTAMP(3),
ADD COLUMN     "deliveryDays" INTEGER,
ADD COLUMN     "detailsAt" TIMESTAMP(3),
ADD COLUMN     "dueAt" TIMESTAMP(3),
ADD COLUMN     "finalUrl" TEXT,
ADD COLUMN     "formSentAt" TIMESTAMP(3),
ADD COLUMN     "formToken" TEXT,
ADD COLUMN     "scope" TEXT;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "orderId" TEXT;

-- CreateTable
CREATE TABLE "Proof" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "note" TEXT,
    "token" TEXT NOT NULL,
    "status" "ProofStatus" NOT NULL DEFAULT 'SENT',
    "comment" TEXT,
    "sentAt" TIMESTAMP(3),
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Proof_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderFile" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "name" TEXT,
    "contentType" TEXT,
    "size" INTEGER,
    "source" TEXT NOT NULL DEFAULT 'form',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Proof_token_key" ON "Proof"("token");

-- CreateIndex
CREATE UNIQUE INDEX "Proof_orderId_version_key" ON "Proof"("orderId", "version");

-- CreateIndex
CREATE INDEX "OrderFile_orderId_idx" ON "OrderFile"("orderId");

-- CreateIndex
CREATE INDEX "Contact_eventDate_idx" ON "Contact"("eventDate");

-- CreateIndex
CREATE UNIQUE INDEX "Order_formToken_key" ON "Order"("formToken");

-- CreateIndex
CREATE INDEX "Order_dueAt_idx" ON "Order"("dueAt");

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proof" ADD CONSTRAINT "Proof_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderFile" ADD CONSTRAINT "OrderFile_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill each person's event date: from their orders first, else from a typed answer (dd/mm/yyyy or yyyy-mm-dd).
UPDATE "Contact" c SET "eventDate" = o.d
FROM (SELECT "contactId", MAX("eventDate") AS d FROM "Order" WHERE "eventDate" IS NOT NULL GROUP BY "contactId") o
WHERE o."contactId" = c."id";

DO $$
DECLARE
  r RECORD;
  m TEXT[];
BEGIN
  FOR r IN SELECT "id", trim("fields"->>'event_date') AS t FROM "Contact" WHERE "eventDate" IS NULL AND "fields" ? 'event_date' LOOP
    BEGIN
      m := regexp_match(r.t, '^(\d{4})-(\d{1,2})-(\d{1,2})');
      IF m IS NOT NULL THEN
        UPDATE "Contact" SET "eventDate" = make_date(m[1]::int, m[2]::int, m[3]::int) WHERE "id" = r."id";
      ELSE
        m := regexp_match(r.t, '^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$');
        IF m IS NOT NULL THEN
          UPDATE "Contact"
          SET "eventDate" = make_date(CASE WHEN length(m[3]) = 2 THEN 2000 + m[3]::int ELSE m[3]::int END, m[2]::int, m[1]::int)
          WHERE "id" = r."id";
        END IF;
      END IF;
    EXCEPTION WHEN others THEN
      -- Not a real date (31/02/2027): leave it empty.
      NULL;
    END;
  END LOOP;
END $$;
