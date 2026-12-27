-- MODULE 3, ITEMS 7-12 (owner decisions 208 and 213): one Excel template with four data sheets, a
-- refused row that can be corrected on screen, and a report that names each row.
--
-- Nothing is removed and no old row is rewritten: a batch loaded before this change keeps its counts
-- and its issues, with `sheet` empty.
--
-- THE FILE IS NOT STORED. Only a REFUSED row's own cells are kept, encrypted, until somebody corrects
-- the row or drops it; the check below makes the ciphertext disappear with the decision.

CREATE TYPE "ImportSheet" AS ENUM ('INDIVIDUALS', 'COMPANIES', 'OWNERS', 'POLICIES');
CREATE TYPE "ImportRowResolution" AS ENUM ('CORRECTED', 'REUPLOADED', 'DROPPED');

ALTER TYPE "LegacyImportIssueKind" ADD VALUE 'INCOMPLETE_FILE';
ALTER TYPE "LegacyImportIssueKind" ADD VALUE 'NEEDS_RESPONSIBLE_EMPLOYEE';

ALTER TABLE "LegacyImportBatch"
  ADD COLUMN "incomplete" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "needsEmployee" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "policiesRead" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "LegacyImportIssue"
  ADD COLUMN "sheet" "ImportSheet",
  ADD COLUMN "rowName" TEXT,
  ADD COLUMN "reasons" JSONB,
  ADD COLUMN "rowDataEnc" TEXT,
  ADD COLUMN "customerId" TEXT,
  ADD COLUMN "resolution" "ImportRowResolution",
  ADD COLUMN "resolvedAt" TIMESTAMP(3),
  ADD COLUMN "resolvedByUserId" TEXT;

ALTER TABLE "LegacyImportIssue"
  ADD CONSTRAINT "LegacyImportIssue_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A decision is whole or absent.
ALTER TABLE "LegacyImportIssue"
  ADD CONSTRAINT "LegacyImportIssue_resolution_is_whole"
  CHECK (("resolution" IS NULL) = ("resolvedAt" IS NULL)
     AND ("resolution" IS NULL) = ("resolvedByUserId" IS NULL));

-- Once a row is decided, the cells it was refused with are gone.
ALTER TABLE "LegacyImportIssue"
  ADD CONSTRAINT "LegacyImportIssue_decided_row_keeps_no_cells"
  CHECK ("resolution" IS NULL OR "rowDataEnc" IS NULL);

CREATE INDEX "LegacyImportIssue_organizationId_kind_resolvedAt_idx"
  ON "LegacyImportIssue" ("organizationId", "kind", "resolvedAt");
CREATE INDEX "LegacyImportIssue_customerId_idx" ON "LegacyImportIssue" ("customerId");
