-- MODULE 15 — know your customer and anti-money-laundering (AML Instructions 2/2016; owner
-- decisions 144/12, 157/12, 167/6, 224/2, 224/3).
--
-- Eight new tenant tables, each ENABLED + FORCED under one policy. Nothing is dropped and no row
-- is deleted: the rows that claimed a check that never ran are MARKED, with their count printed.

-- CreateEnum
CREATE TYPE "ScreenedOperation" AS ENUM ('POLICY_ISSUANCE', 'POLICY_MATERIAL_CHANGE', 'PAYMENT_OUT');

-- CreateEnum
CREATE TYPE "PepAnswer" AS ENUM ('YES', 'NO');

-- CreateEnum
CREATE TYPE "RiskReviewTrigger" AS ENUM ('BEFORE_MODULE_15', 'AUTOMATIC_SCREENING', 'PERIODIC', 'CHANGE');

-- CreateEnum
CREATE TYPE "AmlOfficerRole" AS ENUM ('OFFICER', 'DEPUTY');

-- CreateEnum
CREATE TYPE "SuspicionDecision" AS ENUM ('NOTIFY_UNIT', 'FILED');

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "watchlistMaxAgeDaysAutomatic" INTEGER NOT NULL DEFAULT 7,
ADD COLUMN     "watchlistMaxAgeMonthsNational" INTEGER NOT NULL DEFAULT 6;

-- AlterTable
ALTER TABLE "ScreeningResult" ADD COLUMN     "listAgeFindings" JSONB,
ADD COLUMN     "recordedWithoutACheck" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "trigger" TEXT;

-- AlterTable
ALTER TABLE "WatchlistDatasetVersion" ADD COLUMN     "importedByOrganizationId" TEXT,
ADD COLUMN     "importedByUserId" TEXT,
ADD COLUMN     "importedFileName" TEXT,
ADD COLUMN     "importedFileSha256" TEXT,
ADD COLUMN     "issuedOn" DATE;

-- ONE PUBLISHED GENERATION PER SOURCE — AND, FOR A HAND-IMPORTED LIST, PER IMPORTING OFFICE.
--
-- The index of 2026-09-24 is on "source" alone. A national list is imported by each office for
-- itself (module 15 item 4), so with that index the SECOND office to publish one would be
-- refused by the first office's row. The invariant is kept exactly where it mattered — a
-- screening still reads one complete generation of each list it may read — and widened only by
-- the office that owns a hand-imported one. An automatic list has no importing office and keeps
-- one published generation for everybody, as before.
DROP INDEX "WatchlistDatasetVersion_one_published_per_source";
CREATE UNIQUE INDEX "WatchlistDatasetVersion_one_published_per_source"
    ON "WatchlistDatasetVersion"("source", COALESCE("importedByOrganizationId", ''))
    WHERE "status" = 'PUBLISHED';


-- CreateTable
CREATE TABLE "CustomerScreeningNotDoneReason" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerScreeningNotDoneReason_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScreeningOperationWarning" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "operation" "ScreenedOperation" NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "conditions" TEXT[],
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScreeningOperationWarning_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerPepDeclaration" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "answer" "PepAnswer" NOT NULL,
    "isSelf" BOOLEAN NOT NULL DEFAULT false,
    "isFirstDegreeRelative" BOOLEAN NOT NULL DEFAULT false,
    "isCloseAssociate" BOOLEAN NOT NULL DEFAULT false,
    "inJordan" BOOLEAN NOT NULL DEFAULT false,
    "abroad" BOOLEAN NOT NULL DEFAULT false,
    "inInternationalOrganization" BOOLEAN NOT NULL DEFAULT false,
    "current" BOOLEAN,
    "position" TEXT,
    "answeredOn" DATE NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerPepDeclaration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RiskRatingReview" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kycRecordId" TEXT NOT NULL,
    "riskRatingId" TEXT NOT NULL,
    "level" "RiskLevel" NOT NULL,
    "trigger" "RiskReviewTrigger" NOT NULL,
    "reason" TEXT,
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nextReviewDueOn" DATE,

    CONSTRAINT "RiskRatingReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AmlOfficerDesignation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "role" "AmlOfficerRole" NOT NULL,
    "userId" TEXT NOT NULL,
    "startedOn" DATE NOT NULL,
    "cbjNonObjectionOn" DATE,
    "nonObjectionDocumentId" TEXT,
    "unitNotifiedOn" DATE,
    "cbjNotifiedOn" DATE,
    "endedOn" DATE,
    "endNonObjectionOn" DATE,
    "endUnitNotifiedOn" DATE,
    "endCbjNotifiedOn" DATE,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AmlOfficerDesignation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SuspicionReport" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT,
    "subjectName" TEXT,
    "description" TEXT NOT NULL,
    "reportedByUserId" TEXT NOT NULL,
    "reportedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decision" "SuspicionDecision",
    "decisionReason" TEXT,
    "decidedByUserId" TEXT,
    "decidedAt" TIMESTAMP(3),
    "unitNotifiedAt" TIMESTAMP(3),
    "unitNotifiedBy" TEXT,
    "unitFormDocumentId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SuspicionReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SuspicionReportEvent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "byUserId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SuspicionReportEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AmlRiskAssessment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "periodFrom" DATE NOT NULL,
    "periodTo" DATE NOT NULL,
    "documentId" TEXT NOT NULL,
    "approvedByName" TEXT NOT NULL,
    "approvedOn" DATE NOT NULL,
    "submittedOn" DATE,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AmlRiskAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CustomerScreeningNotDoneReason_organizationId_idx" ON "CustomerScreeningNotDoneReason"("organizationId");

-- CreateIndex
CREATE INDEX "CustomerScreeningNotDoneReason_customerId_recordedAt_idx" ON "CustomerScreeningNotDoneReason"("customerId", "recordedAt");

-- CreateIndex
CREATE INDEX "ScreeningOperationWarning_organizationId_idx" ON "ScreeningOperationWarning"("organizationId");

-- CreateIndex
CREATE INDEX "ScreeningOperationWarning_customerId_recordedAt_idx" ON "ScreeningOperationWarning"("customerId", "recordedAt");

-- CreateIndex
CREATE INDEX "CustomerPepDeclaration_organizationId_idx" ON "CustomerPepDeclaration"("organizationId");

-- CreateIndex
CREATE INDEX "CustomerPepDeclaration_customerId_recordedAt_idx" ON "CustomerPepDeclaration"("customerId", "recordedAt");

-- CreateIndex
CREATE INDEX "RiskRatingReview_organizationId_idx" ON "RiskRatingReview"("organizationId");

-- CreateIndex
CREATE INDEX "RiskRatingReview_kycRecordId_reviewedAt_idx" ON "RiskRatingReview"("kycRecordId", "reviewedAt");

-- CreateIndex
CREATE INDEX "RiskRatingReview_organizationId_nextReviewDueOn_idx" ON "RiskRatingReview"("organizationId", "nextReviewDueOn");

-- CreateIndex
CREATE INDEX "AmlOfficerDesignation_organizationId_role_endedOn_idx" ON "AmlOfficerDesignation"("organizationId", "role", "endedOn");

-- CreateIndex
CREATE INDEX "SuspicionReport_organizationId_reportedAt_idx" ON "SuspicionReport"("organizationId", "reportedAt");

-- CreateIndex
CREATE INDEX "SuspicionReportEvent_organizationId_idx" ON "SuspicionReportEvent"("organizationId");

-- CreateIndex
CREATE INDEX "SuspicionReportEvent_reportId_at_idx" ON "SuspicionReportEvent"("reportId", "at");

-- CreateIndex
CREATE INDEX "AmlRiskAssessment_organizationId_periodTo_idx" ON "AmlRiskAssessment"("organizationId", "periodTo");

-- AddForeignKey
ALTER TABLE "CustomerScreeningNotDoneReason" ADD CONSTRAINT "CustomerScreeningNotDoneReason_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerScreeningNotDoneReason" ADD CONSTRAINT "CustomerScreeningNotDoneReason_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScreeningOperationWarning" ADD CONSTRAINT "ScreeningOperationWarning_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScreeningOperationWarning" ADD CONSTRAINT "ScreeningOperationWarning_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPepDeclaration" ADD CONSTRAINT "CustomerPepDeclaration_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPepDeclaration" ADD CONSTRAINT "CustomerPepDeclaration_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskRatingReview" ADD CONSTRAINT "RiskRatingReview_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskRatingReview" ADD CONSTRAINT "RiskRatingReview_kycRecordId_fkey" FOREIGN KEY ("kycRecordId") REFERENCES "KYCRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskRatingReview" ADD CONSTRAINT "RiskRatingReview_riskRatingId_fkey" FOREIGN KEY ("riskRatingId") REFERENCES "RiskRating"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AmlOfficerDesignation" ADD CONSTRAINT "AmlOfficerDesignation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SuspicionReport" ADD CONSTRAINT "SuspicionReport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SuspicionReport" ADD CONSTRAINT "SuspicionReport_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SuspicionReportEvent" ADD CONSTRAINT "SuspicionReportEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SuspicionReportEvent" ADD CONSTRAINT "SuspicionReportEvent_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "SuspicionReport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AmlRiskAssessment" ADD CONSTRAINT "AmlRiskAssessment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ── Checks the schema cannot say ─────────────────────────────────────────────────────────────

ALTER TABLE "CustomerScreeningNotDoneReason" ADD CONSTRAINT "CustomerScreeningNotDoneReason_reason_written"
  CHECK (length(btrim("reason")) >= 10);

ALTER TABLE "Organization" ADD CONSTRAINT "Organization_watchlist_age_positive"
  CHECK ("watchlistMaxAgeDaysAutomatic" >= 1 AND "watchlistMaxAgeMonthsNational" >= 1);

-- «Yes» names who and where; «no» names nothing.
ALTER TABLE "CustomerPepDeclaration" ADD CONSTRAINT "CustomerPepDeclaration_yes_names_who_and_where"
  CHECK (
    ("answer" = 'NO' AND NOT ("isSelf" OR "isFirstDegreeRelative" OR "isCloseAssociate"
       OR "inJordan" OR "abroad" OR "inInternationalOrganization") AND "current" IS NULL)
    OR ("answer" = 'YES' AND ("isSelf" OR "isFirstDegreeRelative" OR "isCloseAssociate")
       AND ("inJordan" OR "abroad" OR "inInternationalOrganization") AND "current" IS NOT NULL)
  );

-- A review by a person states why and when the next one is due; art. 13/أ/2: two years at most.
ALTER TABLE "RiskRatingReview" ADD CONSTRAINT "RiskRatingReview_person_states_reason_and_next"
  CHECK ("trigger" NOT IN ('PERIODIC', 'CHANGE')
    OR ("reviewedByUserId" IS NOT NULL AND length(btrim(coalesce("reason", ''))) >= 10
        AND "nextReviewDueOn" IS NOT NULL));
ALTER TABLE "RiskRatingReview" ADD CONSTRAINT "RiskRatingReview_next_within_two_years"
  CHECK ("nextReviewDueOn" IS NULL
    OR "nextReviewDueOn" <= (("reviewedAt")::date + INTERVAL '2 years')::date);

-- One officer and one deputy in post at a time.
CREATE UNIQUE INDEX "AmlOfficerDesignation_one_in_post" ON "AmlOfficerDesignation"("organizationId", "role")
  WHERE "endedOn" IS NULL;
ALTER TABLE "AmlOfficerDesignation" ADD CONSTRAINT "AmlOfficerDesignation_end_after_start"
  CHECK ("endedOn" IS NULL OR "endedOn" >= "startedOn");

-- A filed report states why (art. 15/ب/1: «على أن يكون قرار الحفظ مبرراً»); a decision has its
-- maker and time; the Unit is recorded as notified only on a decision to notify.
ALTER TABLE "SuspicionReport" ADD CONSTRAINT "SuspicionReport_description_written"
  CHECK (length(btrim("description")) >= 10);
ALTER TABLE "SuspicionReport" ADD CONSTRAINT "SuspicionReport_decision_is_whole"
  CHECK (("decision" IS NULL AND "decidedByUserId" IS NULL AND "decidedAt" IS NULL)
    OR ("decision" IS NOT NULL AND "decidedByUserId" IS NOT NULL AND "decidedAt" IS NOT NULL));
ALTER TABLE "SuspicionReport" ADD CONSTRAINT "SuspicionReport_filed_is_justified"
  CHECK ("decision" IS DISTINCT FROM 'FILED' OR length(btrim(coalesce("decisionReason", ''))) >= 10);
ALTER TABLE "SuspicionReport" ADD CONSTRAINT "SuspicionReport_notified_only_when_decided"
  CHECK ("unitNotifiedAt" IS NULL OR ("decision" = 'NOTIFY_UNIT' AND length(btrim(coalesce("unitNotifiedBy", ''))) > 0));

ALTER TABLE "AmlRiskAssessment" ADD CONSTRAINT "AmlRiskAssessment_period_in_order"
  CHECK ("periodTo" >= "periodFrom");

-- ── Tenant isolation: ENABLE + FORCE + one policy, on every table ────────────────────────────

ALTER TABLE "CustomerScreeningNotDoneReason" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CustomerScreeningNotDoneReason" FORCE ROW LEVEL SECURITY;
CREATE POLICY "CustomerScreeningNotDoneReason_tenant_isolation" ON "CustomerScreeningNotDoneReason"
  USING ("organizationId" = current_setting('app.current_org_id', true));

ALTER TABLE "ScreeningOperationWarning" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ScreeningOperationWarning" FORCE ROW LEVEL SECURITY;
CREATE POLICY "ScreeningOperationWarning_tenant_isolation" ON "ScreeningOperationWarning"
  USING ("organizationId" = current_setting('app.current_org_id', true));

ALTER TABLE "CustomerPepDeclaration" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CustomerPepDeclaration" FORCE ROW LEVEL SECURITY;
CREATE POLICY "CustomerPepDeclaration_tenant_isolation" ON "CustomerPepDeclaration"
  USING ("organizationId" = current_setting('app.current_org_id', true));

ALTER TABLE "RiskRatingReview" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RiskRatingReview" FORCE ROW LEVEL SECURITY;
CREATE POLICY "RiskRatingReview_tenant_isolation" ON "RiskRatingReview"
  USING ("organizationId" = current_setting('app.current_org_id', true));

ALTER TABLE "AmlOfficerDesignation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AmlOfficerDesignation" FORCE ROW LEVEL SECURITY;
CREATE POLICY "AmlOfficerDesignation_tenant_isolation" ON "AmlOfficerDesignation"
  USING ("organizationId" = current_setting('app.current_org_id', true));

ALTER TABLE "SuspicionReport" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SuspicionReport" FORCE ROW LEVEL SECURITY;
CREATE POLICY "SuspicionReport_tenant_isolation" ON "SuspicionReport"
  USING ("organizationId" = current_setting('app.current_org_id', true));

ALTER TABLE "SuspicionReportEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SuspicionReportEvent" FORCE ROW LEVEL SECURITY;
CREATE POLICY "SuspicionReportEvent_tenant_isolation" ON "SuspicionReportEvent"
  USING ("organizationId" = current_setting('app.current_org_id', true));

ALTER TABLE "AmlRiskAssessment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AmlRiskAssessment" FORCE ROW LEVEL SECURITY;
CREATE POLICY "AmlRiskAssessment_tenant_isolation" ON "AmlRiskAssessment"
  USING ("organizationId" = current_setting('app.current_org_id', true));

-- ── Written once ─────────────────────────────────────────────────────────────────────────────

CREATE TRIGGER "CustomerScreeningNotDoneReason_immutable"
  BEFORE UPDATE OR DELETE ON "CustomerScreeningNotDoneReason"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();

CREATE TRIGGER "ScreeningOperationWarning_immutable"
  BEFORE UPDATE OR DELETE ON "ScreeningOperationWarning"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();

CREATE TRIGGER "CustomerPepDeclaration_immutable"
  BEFORE UPDATE OR DELETE ON "CustomerPepDeclaration"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();

CREATE TRIGGER "RiskRatingReview_immutable"
  BEFORE UPDATE OR DELETE ON "RiskRatingReview"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();

CREATE TRIGGER "SuspicionReportEvent_immutable"
  BEFORE UPDATE OR DELETE ON "SuspicionReportEvent"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();

-- ── Part 0 item 1: the rows that claim a check that never ran are marked, never deleted ──────

DO $$
DECLARE n INT; total INT;
BEGIN
  SELECT count(*) INTO total FROM "ScreeningResult";
  UPDATE "ScreeningResult" SET "recordedWithoutACheck" = true
   WHERE "screeningType" IN ('PEP', 'AML');
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'module 15: % screening result rows; % of them (PEP, AML) marked as recorded without a check; 0 deleted', total, n;
END $$;

-- A screening result is never rewritten: what was found, on which list generation, stays.
CREATE FUNCTION "module15_screening_result_keeps_its_finding"() RETURNS trigger AS $$
BEGIN
  IF NEW."result" IS DISTINCT FROM OLD."result"
     OR NEW."screeningType" IS DISTINCT FROM OLD."screeningType"
     OR NEW."kycRecordId" IS DISTINCT FROM OLD."kycRecordId"
     OR NEW."screenedAt" IS DISTINCT FROM OLD."screenedAt"
     OR NEW."listSource" IS DISTINCT FROM OLD."listSource"
     OR NEW."attemptOutcome" IS DISTINCT FROM OLD."attemptOutcome"
     OR NEW."datasetVersion" IS DISTINCT FROM OLD."datasetVersion"
     OR NEW."listAgeFindings" IS DISTINCT FROM OLD."listAgeFindings"
     OR NEW."recordedWithoutACheck" IS DISTINCT FROM OLD."recordedWithoutACheck" THEN
    RAISE EXCEPTION 'ScreeningResult % is a record of what a check found and is never rewritten', OLD."id"
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER "ScreeningResult_keeps_its_finding"
  BEFORE UPDATE ON "ScreeningResult"
  FOR EACH ROW EXECUTE FUNCTION "module15_screening_result_keeps_its_finding"();

-- ── Part 0 item 2: two codes renamed to what they do, one split; nobody gains or loses ───────

DO $$
DECLARE before_s INT; before_a INT; after_s INT; after_open INT; after_close INT; old_id TEXT; new_id TEXT;
BEGIN
  SELECT count(*) INTO before_s FROM "RolePermission" rp JOIN "Permission" p ON p."id" = rp."permissionId" WHERE p."code" = 'sanctions-pep.screen';
  SELECT count(*) INTO before_a FROM "RolePermission" rp JOIN "Permission" p ON p."id" = rp."permissionId" WHERE p."code" = 'aml.monitor';

  UPDATE "Permission" SET "code" = 'sanctions.screen' WHERE "code" = 'sanctions-pep.screen';
  UPDATE "Permission" SET "code" = 'aml.alert.open' WHERE "code" = 'aml.monitor';

  SELECT "id" INTO old_id FROM "Permission" WHERE "code" = 'aml.alert.open';
  IF old_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Permission" WHERE "code" = 'aml.alert.close') THEN
    new_id := gen_random_uuid()::text;
    INSERT INTO "Permission" ("id", "code", "module", "description")
      SELECT new_id, 'aml.alert.close', "module", 'Close a transaction-monitoring alert' FROM "Permission" WHERE "id" = old_id;
    -- Whoever held the one code holds both halves.
    INSERT INTO "RolePermission" ("id", "organizationId", "roleId", "permissionId")
      SELECT gen_random_uuid()::text, rp."organizationId", rp."roleId", new_id
        FROM "RolePermission" rp WHERE rp."permissionId" = old_id;
  END IF;

  SELECT count(*) INTO after_s FROM "RolePermission" rp JOIN "Permission" p ON p."id" = rp."permissionId" WHERE p."code" = 'sanctions.screen';
  SELECT count(*) INTO after_open FROM "RolePermission" rp JOIN "Permission" p ON p."id" = rp."permissionId" WHERE p."code" = 'aml.alert.open';
  SELECT count(*) INTO after_close FROM "RolePermission" rp JOIN "Permission" p ON p."id" = rp."permissionId" WHERE p."code" = 'aml.alert.close';
  RAISE NOTICE 'module 15: sanctions-pep.screen -> sanctions.screen, % grants before, % after; aml.monitor -> aml.alert.open (% before, % after) + aml.alert.close (%)', before_s, after_s, before_a, after_open, after_close;
  IF before_s <> after_s OR before_a <> after_open OR before_a <> after_close THEN
    RAISE EXCEPTION 'module 15: a grant was gained or lost by the rename';
  END IF;
END $$;

-- ── Item 10: the single rating row becomes the first line of its history ─────────────────────

INSERT INTO "RiskRatingReview" ("id", "organizationId", "kycRecordId", "riskRatingId", "level", "trigger", "reason", "reviewedAt")
  SELECT gen_random_uuid()::text, r."organizationId", r."kycRecordId", r."id", r."level", 'BEFORE_MODULE_15', r."reason", r."ratedAt"
    FROM "RiskRating" r;

-- Asserted here so a table added without its policy fails the migration rather than a later test.
DO $$
DECLARE t TEXT; n INT;
BEGIN
  FOREACH t IN ARRAY ARRAY['CustomerScreeningNotDoneReason','ScreeningOperationWarning','CustomerPepDeclaration','RiskRatingReview','AmlOfficerDesignation','SuspicionReport','SuspicionReportEvent','AmlRiskAssessment']
  LOOP
    SELECT count(*) INTO n FROM pg_policies WHERE tablename = t;
    IF n <> 1 THEN RAISE EXCEPTION 'module 15: table % has % policies, expected 1', t, n; END IF;
    IF NOT (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE relname = t) THEN
      RAISE EXCEPTION 'module 15: table % is not under forced row-level security', t;
    END IF;
  END LOOP;
END $$;
