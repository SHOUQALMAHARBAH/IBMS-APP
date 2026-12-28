-- MODULE 12 — complaints and what the Central Bank is given (CBJ Instructions 9/2026 art. 15/ل،
-- م، س، ص, 17/أ/9, 18, 19/أ/6, 21/أ/10). Eight new tenant tables, each ENABLED + FORCED with
-- one policy; the complaint register's serial, channel, complainant and level; nothing dropped.

-- CreateEnum
CREATE TYPE "ComplaintLevel" AS ENUM ('OFFICE', 'INSURER', 'CENTRAL_BANK');

-- CreateEnum
CREATE TYPE "ComplaintChannel" AS ENUM ('IN_PERSON', 'PHONE', 'EMAIL', 'LETTER', 'WEBSITE', 'THROUGH_INSURER', 'THROUGH_CENTRAL_BANK', 'OTHER');

-- CreateEnum
CREATE TYPE "TrainingKind" AS ENUM ('PROFESSIONAL', 'AML', 'SECURITY_AWARENESS');

-- CreateEnum
CREATE TYPE "RegulatorSubmissionKind" AS ENUM ('FINAL_ACCOUNTS', 'BROKERAGE_STATEMENT', 'PI_POLICY', 'ASSOCIATION_MEMBERSHIP', 'FEES_PROOF');

-- CreateEnum
CREATE TYPE "InsurerViolationKind" AS ENUM ('LATE_RENEWAL_NOTICE', 'OTHER');

-- CreateEnum
CREATE TYPE "RegulatorCorrespondenceDirection" AS ENUM ('RECEIVED', 'SENT');

-- AlterTable
ALTER TABLE "Complaint" ADD COLUMN     "channel" "ComplaintChannel",
ADD COLUMN     "complainantContact" TEXT,
ADD COLUMN     "complainantName" TEXT,
ADD COLUMN     "complainantRelation" TEXT,
ADD COLUMN     "levelReached" "ComplaintLevel" NOT NULL DEFAULT 'OFFICE',
ADD COLUMN     "serialNumber" INTEGER,
ADD COLUMN     "serialYear" INTEGER;

-- CreateTable
CREATE TABLE "ComplaintLevelMove" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "fromLevel" "ComplaintLevel" NOT NULL,
    "toLevel" "ComplaintLevel" NOT NULL,
    "movedOn" DATE NOT NULL,
    "documentId" TEXT,
    "paperReference" TEXT,
    "note" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComplaintLevelMove_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceRequestResponsibleChange" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "serviceRequestId" TEXT NOT NULL,
    "fromUserId" TEXT,
    "toUserId" TEXT NOT NULL,
    "reason" TEXT,
    "changedByUserId" TEXT NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ServiceRequestResponsibleChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfficeRegulatorySetting" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "complaintsContactName" TEXT,
    "complaintsContactPhone" TEXT,
    "complaintsContactEmail" TEXT,
    "complaintsContactAddress" TEXT,
    "financialYearEndMonth" INTEGER,
    "financialYearEndDay" INTEGER,
    "insurerConcentrationSharePercent" DECIMAL(5,2),
    "updatedByUserId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OfficeRegulatorySetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingCourse" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "kind" "TrainingKind" NOT NULL,
    "title" TEXT NOT NULL,
    "provider" TEXT,
    "startsOn" DATE,
    "endsOn" DATE,
    "hours" DECIMAL(6,2),
    "content" TEXT,
    "certificateDocumentId" TEXT,
    "dueAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "movedFromSecurityAwarenessId" TEXT,
    "recordedByUserId" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrainingCourse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegulatorSubmission" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" "RegulatorSubmissionKind" NOT NULL,
    "year" INTEGER NOT NULL,
    "documentId" TEXT NOT NULL,
    "sentOn" DATE NOT NULL,
    "note" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RegulatorSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InsurerConcentrationReason" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "insurerCountAtWriting" INTEGER NOT NULL,
    "topSharePercentAtWriting" DECIMAL(5,2),
    "thresholdPercentAtWriting" DECIMAL(5,2),
    "writtenByUserId" TEXT NOT NULL,
    "writtenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InsurerConcentrationReason_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InsurerViolationReport" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "insurerId" TEXT NOT NULL,
    "kind" "InsurerViolationKind" NOT NULL,
    "event" TEXT NOT NULL,
    "policyId" TEXT,
    "contractEndsOn" DATE,
    "noticeReceivedOn" DATE,
    "knownOn" DATE NOT NULL,
    "reportedOn" DATE,
    "documentId" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reportRecordedByUserId" TEXT,
    "reportRecordedAt" TIMESTAMP(3),

    CONSTRAINT "InsurerViolationReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegulatorCorrespondence" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "direction" "RegulatorCorrespondenceDirection" NOT NULL,
    "letterDate" DATE NOT NULL,
    "referenceNumber" TEXT,
    "subject" TEXT NOT NULL,
    "summary" TEXT,
    "documentId" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RegulatorCorrespondence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ComplaintLevelMove_organizationId_idx" ON "ComplaintLevelMove"("organizationId");

-- CreateIndex
CREATE INDEX "ComplaintLevelMove_complaintId_recordedAt_idx" ON "ComplaintLevelMove"("complaintId", "recordedAt");

-- CreateIndex
CREATE INDEX "ServiceRequestResponsibleChange_organizationId_idx" ON "ServiceRequestResponsibleChange"("organizationId");

-- CreateIndex
CREATE INDEX "ServiceRequestResponsibleChange_serviceRequestId_changedAt_idx" ON "ServiceRequestResponsibleChange"("serviceRequestId", "changedAt");

-- CreateIndex
CREATE UNIQUE INDEX "OfficeRegulatorySetting_organizationId_key" ON "OfficeRegulatorySetting"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "TrainingCourse_movedFromSecurityAwarenessId_key" ON "TrainingCourse"("movedFromSecurityAwarenessId");

-- CreateIndex
CREATE INDEX "TrainingCourse_organizationId_idx" ON "TrainingCourse"("organizationId");

-- CreateIndex
CREATE INDEX "TrainingCourse_employeeId_endsOn_idx" ON "TrainingCourse"("employeeId", "endsOn");

-- CreateIndex
CREATE INDEX "RegulatorSubmission_organizationId_year_idx" ON "RegulatorSubmission"("organizationId", "year");

-- CreateIndex
CREATE INDEX "InsurerConcentrationReason_organizationId_year_idx" ON "InsurerConcentrationReason"("organizationId", "year");

-- CreateIndex
CREATE INDEX "InsurerViolationReport_organizationId_knownOn_idx" ON "InsurerViolationReport"("organizationId", "knownOn");

-- CreateIndex
CREATE INDEX "InsurerViolationReport_insurerId_idx" ON "InsurerViolationReport"("insurerId");

-- CreateIndex
CREATE INDEX "RegulatorCorrespondence_organizationId_letterDate_idx" ON "RegulatorCorrespondence"("organizationId", "letterDate");

-- CreateIndex
CREATE UNIQUE INDEX "Complaint_organizationId_serialYear_serialNumber_key" ON "Complaint"("organizationId", "serialYear", "serialNumber");

-- AddForeignKey
ALTER TABLE "ComplaintLevelMove" ADD CONSTRAINT "ComplaintLevelMove_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintLevelMove" ADD CONSTRAINT "ComplaintLevelMove_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceRequestResponsibleChange" ADD CONSTRAINT "ServiceRequestResponsibleChange_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceRequestResponsibleChange" ADD CONSTRAINT "ServiceRequestResponsibleChange_serviceRequestId_fkey" FOREIGN KEY ("serviceRequestId") REFERENCES "ServiceRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeRegulatorySetting" ADD CONSTRAINT "OfficeRegulatorySetting_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingCourse" ADD CONSTRAINT "TrainingCourse_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingCourse" ADD CONSTRAINT "TrainingCourse_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegulatorSubmission" ADD CONSTRAINT "RegulatorSubmission_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsurerConcentrationReason" ADD CONSTRAINT "InsurerConcentrationReason_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsurerViolationReport" ADD CONSTRAINT "InsurerViolationReport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegulatorCorrespondence" ADD CONSTRAINT "RegulatorCorrespondence_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── What a row must be ───────────────────────────────────────────────────────────────────────

ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_serial_is_whole"
  CHECK (("serialYear" IS NULL) = ("serialNumber" IS NULL));
ALTER TABLE "ComplaintLevelMove" ADD CONSTRAINT "ComplaintLevelMove_goes_up"
  CHECK ("toLevel" > "fromLevel");
ALTER TABLE "ComplaintLevelMove" ADD CONSTRAINT "ComplaintLevelMove_names_its_paper"
  CHECK ("documentId" IS NOT NULL OR length(btrim(coalesce("paperReference", ''))) > 0);
ALTER TABLE "OfficeRegulatorySetting" ADD CONSTRAINT "OfficeRegulatorySetting_year_end_is_a_day"
  CHECK (("financialYearEndMonth" IS NULL) = ("financialYearEndDay" IS NULL)
     AND ("financialYearEndMonth" IS NULL OR "financialYearEndMonth" BETWEEN 1 AND 12)
     AND ("financialYearEndDay" IS NULL OR "financialYearEndDay" BETWEEN 1 AND 31));
ALTER TABLE "OfficeRegulatorySetting" ADD CONSTRAINT "OfficeRegulatorySetting_share_is_a_percent"
  CHECK ("insurerConcentrationSharePercent" IS NULL
      OR ("insurerConcentrationSharePercent" > 0 AND "insurerConcentrationSharePercent" <= 100));
ALTER TABLE "TrainingCourse" ADD CONSTRAINT "TrainingCourse_hours_not_negative"
  CHECK ("hours" IS NULL OR "hours" >= 0);
ALTER TABLE "TrainingCourse" ADD CONSTRAINT "TrainingCourse_dates_in_order"
  CHECK ("startsOn" IS NULL OR "endsOn" IS NULL OR "endsOn" >= "startsOn");
ALTER TABLE "InsurerViolationReport" ADD CONSTRAINT "InsurerViolationReport_late_notice_has_its_dates"
  CHECK ("kind" <> 'LATE_RENEWAL_NOTICE' OR ("contractEndsOn" IS NOT NULL AND "noticeReceivedOn" IS NOT NULL));
ALTER TABLE "InsurerViolationReport" ADD CONSTRAINT "InsurerViolationReport_reported_after_known"
  CHECK ("reportedOn" IS NULL OR "reportedOn" >= "knownOn");
ALTER TABLE "InsurerViolationReport" ADD CONSTRAINT "InsurerViolationReport_insurerId_fkey"
  FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── Tenant isolation: ENABLED + FORCED, one policy each ──────────────────────────────────────

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['ComplaintLevelMove','ServiceRequestResponsibleChange','OfficeRegulatorySetting','TrainingCourse','RegulatorSubmission','InsurerConcentrationReason','InsurerViolationReport','RegulatorCorrespondence']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING ("organizationId" = current_setting(''app.current_org_id'', true))', t || '_tenant_isolation', t);
  END LOOP;
END $$;

-- ── Written once ─────────────────────────────────────────────────────────────────────────────

CREATE TRIGGER "ComplaintLevelMove_immutable"
  BEFORE UPDATE OR DELETE ON "ComplaintLevelMove"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();
CREATE TRIGGER "ServiceRequestResponsibleChange_immutable"
  BEFORE UPDATE OR DELETE ON "ServiceRequestResponsibleChange"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();
CREATE TRIGGER "RegulatorSubmission_immutable"
  BEFORE UPDATE OR DELETE ON "RegulatorSubmission"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();
CREATE TRIGGER "InsurerConcentrationReason_immutable"
  BEFORE UPDATE OR DELETE ON "InsurerConcentrationReason"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();
CREATE TRIGGER "RegulatorCorrespondence_immutable"
  BEFORE UPDATE OR DELETE ON "RegulatorCorrespondence"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();

-- ── Item 4: nobody deletes a complaint before its period, and the period is the TABLE's ──────
--
-- The months are read from the office's own retention schedule row for complaints at the moment
-- of the delete. No row, or a row with no period, means the complaint cannot be deleted at all:
-- a period nobody set is not a period that has passed.

CREATE FUNCTION "module12_complaint_kept_for_its_period"() RETURNS trigger AS $$
DECLARE months INT;
BEGIN
  SELECT "retentionPeriodMonths" INTO months
    FROM "RetentionScheduleItem"
   WHERE "organizationId" = OLD."organizationId" AND "recordCategory" = 'Complaint';
  IF months IS NULL THEN
    RAISE EXCEPTION 'COMPLAINT_RETENTION_PERIOD_NOT_SET: a complaint is not deleted while its office has set no period for complaints';
  END IF;
  IF COALESCE(OLD."closedAt", OLD."createdAt") + make_interval(months => months) > now() THEN
    RAISE EXCEPTION 'COMPLAINT_KEPT_FOR_ITS_PERIOD: a complaint is kept % months from its closing, and that has not passed', months;
  END IF;
  RETURN OLD;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER "Complaint_kept_for_its_period"
  BEFORE DELETE ON "Complaint"
  FOR EACH ROW EXECUTE FUNCTION "module12_complaint_kept_for_its_period"();

-- ── Item 1: every complaint already on record takes its serial, in the order it was recorded ─

DO $$
DECLARE n INT; unnumbered INT;
BEGIN
  WITH numbered AS (
    SELECT "id",
           EXTRACT(YEAR FROM ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Amman'))::int AS y,
           row_number() OVER (
             PARTITION BY "organizationId", EXTRACT(YEAR FROM ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Amman'))
             ORDER BY "createdAt", "id") AS r
      FROM "Complaint")
  UPDATE "Complaint" c SET "serialYear" = numbered.y, "serialNumber" = numbered.r
    FROM numbered WHERE numbered."id" = c."id";
  GET DIAGNOSTICS n = ROW_COUNT;
  SELECT count(*) INTO unnumbered FROM "Complaint" WHERE "serialNumber" IS NULL;
  RAISE NOTICE 'module 12: % complaints numbered, % left without a serial', n, unnumbered;
  IF unnumbered <> 0 THEN RAISE EXCEPTION 'module 12: a complaint was left without a serial'; END IF;
END $$;

-- Item 2: a complaint the office had escalated «to the regulator» has reached the Central Bank.
-- The old row says so in its own word; no paper is invented for it.
DO $$
DECLARE n INT;
BEGIN
  UPDATE "Complaint" c SET "levelReached" = 'CENTRAL_BANK'
   WHERE EXISTS (SELECT 1 FROM "EscalationRecord" e WHERE e."complaintId" = c."id" AND e."escalatedTo" = 'regulator');
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'module 12: % complaints already escalated to the regulator read as reached the Central Bank', n;
END $$;

-- ── Item 5: a service request with nobody on it is its raiser's ──────────────────────────────

DO $$
DECLARE n INT;
BEGIN
  UPDATE "ServiceRequest" SET "assignedToUserId" = "raisedByUserId"
   WHERE "assignedToUserId" IS NULL AND "raisedByUserId" IS NOT NULL
     AND "status" IN ('open', 'in_progress');
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'module 12: % open service requests given to the employee who raised them', n;
END $$;

-- ── Item 6: the security-awareness rows move into the one register, and none is lost ─────────

DO $$
DECLARE before_n INT; moved INT;
BEGIN
  SELECT count(*) INTO before_n FROM "SecurityAwarenessTraining";
  INSERT INTO "TrainingCourse" ("id", "organizationId", "employeeId", "kind", "title", "dueAt", "completedAt", "movedFromSecurityAwarenessId", "recordedAt")
    SELECT gen_random_uuid()::text, s."organizationId", s."employeeId", 'SECURITY_AWARENESS', s."trainingName", s."dueAt", s."completedAt", s."id", CURRENT_TIMESTAMP
      FROM "SecurityAwarenessTraining" s;
  GET DIAGNOSTICS moved = ROW_COUNT;
  RAISE NOTICE 'module 12: % security-awareness rows before, % moved into the training register', before_n, moved;
  IF before_n <> moved THEN RAISE EXCEPTION 'module 12: a training row was lost in the move'; END IF;
END $$;

-- Asserted here so a table added without its policy fails the migration rather than a later test.
DO $$
DECLARE t TEXT; n INT;
BEGIN
  FOREACH t IN ARRAY ARRAY['ComplaintLevelMove','ServiceRequestResponsibleChange','OfficeRegulatorySetting','TrainingCourse','RegulatorSubmission','InsurerConcentrationReason','InsurerViolationReport','RegulatorCorrespondence']
  LOOP
    SELECT count(*) INTO n FROM pg_policies WHERE tablename = t;
    IF n <> 1 THEN RAISE EXCEPTION 'module 12: table % has % policies, expected 1', t, n; END IF;
    IF NOT (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE relname = t) THEN
      RAISE EXCEPTION 'module 12: table % is not under forced row-level security', t;
    END IF;
  END LOOP;
END $$;
