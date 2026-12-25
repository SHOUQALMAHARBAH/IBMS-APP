-- MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤١ ورقم ٤٣، owner decisions 188 and 223) — CLAIMS, SHRUNK: STEP 2 OF 2.
--
-- «المطالبات مش شغل الوسيط. الوسيط إله بس يعرف إنه لهذا العميل مطالبة ويتبع إيش صار فيها».
--
-- ⛔ NO TABLE, COLUMN OR ROW IS DELETED. `Settlement`, `Adjuster` and every status-history row
-- stay exactly as they were; old settlements are read on the claim as history.
--
-- What this does, in order:
--   1. the new types, columns and tables;
--   2. row security and immutability on the new tables;
--   3. the status-history unique index becomes PARTIAL (four light states can be entered twice);
--   4. EVERY existing claim is mapped to a light state, its old word kept in
--      `statusBeforeModule10`, and the count per old state is printed;
--   5. assertions: nothing lost, nothing left on an old word.

-- CreateEnum
CREATE TYPE "ClaimCompanyDecisionKind" AS ENUM ('APPROVED', 'PARTIALLY_APPROVED', 'REFUSED');
CREATE TYPE "ClaimNoticeChannel" AS ENUM ('PHONE', 'IN_PERSON', 'EMAIL', 'TEXT_MESSAGE', 'WHATSAPP', 'LETTER');
CREATE TYPE "ClaimPapersEventKind" AS ENUM ('COMPANY_ASKED', 'COMPLETE');

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN "claimStaleDays" INTEGER;
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_claimStaleDays_positive"
  CHECK ("claimStaleDays" IS NULL OR "claimStaleDays" >= 1);

ALTER TABLE "InsurerAgreement" ADD COLUMN "claimResponseDays" INTEGER;
ALTER TABLE "InsurerAgreement" ADD CONSTRAINT "InsurerAgreement_claimResponseDays_positive"
  CHECK ("claimResponseDays" IS NULL OR "claimResponseDays" >= 1);

ALTER TABLE "Adjuster" ADD COLUMN "licenceNumber" TEXT,
  ADD COLUMN "licenceExpiresOn" DATE;

ALTER TABLE "ClaimDocument" ADD COLUMN "requiredPaperId" TEXT;

ALTER TABLE "Claim" ADD COLUMN "statusBeforeModule10" "ClaimStatus",
  ADD COLUMN "responsibleUserId" TEXT,
  ADD COLUMN "sentToCompanyOn" DATE,
  ADD COLUMN "papersCompleteOn" DATE,
  ADD COLUMN "responsePeriodSource" TEXT,
  ADD COLUMN "closedReason" TEXT,
  ADD COLUMN "lateSince" TIMESTAMP(3);
ALTER TABLE "Claim" ADD CONSTRAINT "Claim_responsePeriodSource_known"
  CHECK ("responsePeriodSource" IS NULL OR "responsePeriodSource" IN ('AGREEMENT', 'OFFICE'));

-- CreateTable
CREATE TABLE "ClaimCompanyDecision" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "claimId" TEXT NOT NULL,
    "decision" "ClaimCompanyDecisionKind" NOT NULL,
    "decidedOn" DATE NOT NULL,
    "approvedAmount" DECIMAL(18,3),
    "companyReason" TEXT,
    "documentId" TEXT,
    "correctsDecisionId" TEXT,
    "correctionReason" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClaimCompanyDecision_pkey" PRIMARY KEY ("id"),
    -- A refusal or a partial approval is recorded WITH the company's reason.
    CONSTRAINT "ClaimCompanyDecision_reason_when_not_full" CHECK (
      "decision" = 'APPROVED' OR ("companyReason" IS NOT NULL AND length(btrim("companyReason")) > 0)
    ),
    -- An approval names what was approved; a refusal names no amount.
    CONSTRAINT "ClaimCompanyDecision_amount_matches_decision" CHECK (
      ("decision" = 'REFUSED' AND "approvedAmount" IS NULL)
      OR ("decision" <> 'REFUSED' AND "approvedAmount" IS NOT NULL AND "approvedAmount" > 0)
    ),
    -- A correction says why.
    CONSTRAINT "ClaimCompanyDecision_correction_has_reason" CHECK (
      "correctsDecisionId" IS NULL
      OR ("correctionReason" IS NOT NULL AND length(btrim("correctionReason")) >= 10)
    )
);

CREATE TABLE "ClaimCustomerNotice" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "claimId" TEXT NOT NULL,
    "decisionId" TEXT NOT NULL,
    "toldByUserId" TEXT NOT NULL,
    "toldAt" TIMESTAMP(3) NOT NULL,
    "channel" "ClaimNoticeChannel" NOT NULL,
    "whatWasTold" TEXT NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClaimCustomerNotice_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ClaimCustomerNotice_says_what_was_told" CHECK (length(btrim("whatWasTold")) > 0)
);

CREATE TABLE "ClaimResponsibleChange" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "claimId" TEXT NOT NULL,
    "fromUserId" TEXT,
    "toUserId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "changedByUserId" TEXT NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClaimResponsibleChange_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ClaimResponsibleChange_has_reason" CHECK (length(btrim("reason")) >= 10)
);

CREATE TABLE "ClaimPapersEvent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "claimId" TEXT NOT NULL,
    "kind" "ClaimPapersEventKind" NOT NULL,
    "onDate" DATE NOT NULL,
    "note" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClaimPapersEvent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ClaimPapersEvent_asked_says_what" CHECK (
      "kind" <> 'COMPANY_ASKED' OR ("note" IS NOT NULL AND length(btrim("note")) > 0)
    )
);

CREATE TABLE "ClaimRequiredPaper" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "lineFamily" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "isMedical" BOOLEAN NOT NULL DEFAULT false,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "retiredAt" TIMESTAMP(3),
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClaimRequiredPaper_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ClaimRequiredPaper_lineFamily_known" CHECK (
      "lineFamily" IN ('motor', 'property', 'medical', 'liability', 'marine', 'other')
    ),
    CONSTRAINT "ClaimRequiredPaper_has_title" CHECK (length(btrim("title")) > 0)
);

-- CreateIndex
CREATE INDEX "Claim_responsibleUserId_idx" ON "Claim"("responsibleUserId");
CREATE INDEX "ClaimDocument_claimId_idx" ON "ClaimDocument"("claimId");
CREATE INDEX "ClaimCompanyDecision_organizationId_idx" ON "ClaimCompanyDecision"("organizationId");
CREATE INDEX "ClaimCompanyDecision_claimId_recordedAt_idx" ON "ClaimCompanyDecision"("claimId", "recordedAt");
CREATE UNIQUE INDEX "ClaimCompanyDecision_correctsDecisionId_key" ON "ClaimCompanyDecision"("correctsDecisionId");
CREATE INDEX "ClaimCustomerNotice_organizationId_idx" ON "ClaimCustomerNotice"("organizationId");
CREATE INDEX "ClaimCustomerNotice_claimId_toldAt_idx" ON "ClaimCustomerNotice"("claimId", "toldAt");
CREATE INDEX "ClaimCustomerNotice_decisionId_idx" ON "ClaimCustomerNotice"("decisionId");
CREATE INDEX "ClaimResponsibleChange_organizationId_idx" ON "ClaimResponsibleChange"("organizationId");
CREATE INDEX "ClaimResponsibleChange_claimId_changedAt_idx" ON "ClaimResponsibleChange"("claimId", "changedAt");
CREATE INDEX "ClaimPapersEvent_organizationId_idx" ON "ClaimPapersEvent"("organizationId");
CREATE INDEX "ClaimPapersEvent_claimId_recordedAt_idx" ON "ClaimPapersEvent"("claimId", "recordedAt");
CREATE INDEX "ClaimRequiredPaper_organizationId_lineFamily_idx" ON "ClaimRequiredPaper"("organizationId", "lineFamily");

-- AddForeignKey
ALTER TABLE "ClaimDocument" ADD CONSTRAINT "ClaimDocument_requiredPaperId_fkey" FOREIGN KEY ("requiredPaperId") REFERENCES "ClaimRequiredPaper"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClaimCompanyDecision" ADD CONSTRAINT "ClaimCompanyDecision_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClaimCompanyDecision" ADD CONSTRAINT "ClaimCompanyDecision_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClaimCompanyDecision" ADD CONSTRAINT "ClaimCompanyDecision_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClaimCompanyDecision" ADD CONSTRAINT "ClaimCompanyDecision_correctsDecisionId_fkey" FOREIGN KEY ("correctsDecisionId") REFERENCES "ClaimCompanyDecision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClaimCustomerNotice" ADD CONSTRAINT "ClaimCustomerNotice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClaimCustomerNotice" ADD CONSTRAINT "ClaimCustomerNotice_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClaimCustomerNotice" ADD CONSTRAINT "ClaimCustomerNotice_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "ClaimCompanyDecision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClaimResponsibleChange" ADD CONSTRAINT "ClaimResponsibleChange_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClaimResponsibleChange" ADD CONSTRAINT "ClaimResponsibleChange_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClaimPapersEvent" ADD CONSTRAINT "ClaimPapersEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClaimPapersEvent" ADD CONSTRAINT "ClaimPapersEvent_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClaimRequiredPaper" ADD CONSTRAINT "ClaimRequiredPaper_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Row security: every new table carries organizationId and one tenant policy.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE "ClaimCompanyDecision" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClaimCompanyDecision" FORCE ROW LEVEL SECURITY;
CREATE POLICY "ClaimCompanyDecision_tenant_isolation" ON "ClaimCompanyDecision"
  USING ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "ClaimCustomerNotice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClaimCustomerNotice" FORCE ROW LEVEL SECURITY;
CREATE POLICY "ClaimCustomerNotice_tenant_isolation" ON "ClaimCustomerNotice"
  USING ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "ClaimResponsibleChange" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClaimResponsibleChange" FORCE ROW LEVEL SECURITY;
CREATE POLICY "ClaimResponsibleChange_tenant_isolation" ON "ClaimResponsibleChange"
  USING ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "ClaimPapersEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClaimPapersEvent" FORCE ROW LEVEL SECURITY;
CREATE POLICY "ClaimPapersEvent_tenant_isolation" ON "ClaimPapersEvent"
  USING ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "ClaimRequiredPaper" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClaimRequiredPaper" FORCE ROW LEVEL SECURITY;
CREATE POLICY "ClaimRequiredPaper_tenant_isolation" ON "ClaimRequiredPaper"
  USING ("organizationId" = current_setting('app.current_org_id', true));

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Records: written once, never edited, never deleted.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
CREATE FUNCTION "module10_record_is_immutable"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% rows are a record: never edited and never deleted', TG_TABLE_NAME
    USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "ClaimCompanyDecision_immutable"
  BEFORE UPDATE OR DELETE ON "ClaimCompanyDecision"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();
CREATE TRIGGER "ClaimCustomerNotice_immutable"
  BEFORE UPDATE OR DELETE ON "ClaimCustomerNotice"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();
CREATE TRIGGER "ClaimResponsibleChange_immutable"
  BEFORE UPDATE OR DELETE ON "ClaimResponsibleChange"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();
CREATE TRIGGER "ClaimPapersEvent_immutable"
  BEFORE UPDATE OR DELETE ON "ClaimPapersEvent"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();

-- The office's list of papers: a row is retired, never deleted, and only its order and its
-- retirement may change — a renamed row would rename a paper already attached under it.
CREATE FUNCTION "ClaimRequiredPaper_retire_only"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'ClaimRequiredPaper rows are never deleted: retire the row'
      USING ERRCODE = 'restrict_violation';
  END IF;
  IF (to_jsonb(NEW) - 'retiredAt' - 'displayOrder') IS DISTINCT FROM (to_jsonb(OLD) - 'retiredAt' - 'displayOrder') THEN
    RAISE EXCEPTION 'ClaimRequiredPaper: only the order and the retirement of a row may change'
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "ClaimRequiredPaper_no_rewrite"
  BEFORE UPDATE OR DELETE ON "ClaimRequiredPaper"
  FOR EACH ROW EXECUTE FUNCTION "ClaimRequiredPaper_retire_only"();

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Status history: one row per (claim, state) — except the four light states a claim can enter
-- twice. A claim returns to «sent to the company» when the papers it was asked for are complete,
-- and to «company decided» when a decision is corrected after the customer was told.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
DROP INDEX "ClaimStatusHistory_claimId_toStatus_key";
CREATE UNIQUE INDEX "ClaimStatusHistory_claimId_toStatus_once_key"
  ON "ClaimStatusHistory"("claimId", "toStatus")
  WHERE "toStatus" NOT IN ('SENT_TO_COMPANY', 'COMPANY_ASKED_FOR_PAPERS', 'COMPANY_DECIDED', 'CUSTOMER_TOLD');
CREATE INDEX "ClaimStatusHistory_claimId_toStatus_idx" ON "ClaimStatusHistory"("claimId", "toStatus");

-- A claim reported from now on starts on the light word.
ALTER TABLE "Claim" ALTER COLUMN "status" SET DEFAULT 'REPORTED';

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- THE MAPPING. Every claim moves to a light state; its old word is kept beside it.
--
--   NOTIFIED                                  → REPORTED
--   REGISTERED · DOCUMENTATION_IN_PROGRESS ·
--     UNDER_ASSESSMENT                        → SENT_TO_COMPANY
--   APPROVED · PARTIALLY_APPROVED · DECLINED ·
--     SETTLED                                 → COMPANY_DECIDED
--   CLOSED                                    → CLOSED
--
-- ⛔ NOTHING IS GUESSED. No decision row, no «customer told» stamp, no papers-complete date and
-- no responsible employee is invented for an old claim: a SETTLED claim reads «company decided»
-- because that much is certain, and whether the customer was told is not on record. The day the
-- claim was sent IS on record — the REGISTERED history row — and is copied from there.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  r RECORD;
  before_total INTEGER;
  after_total INTEGER;
  left_on_old INTEGER;
BEGIN
  SELECT count(*) INTO before_total FROM "Claim";
  RAISE NOTICE 'module 10: % claims before the mapping', before_total;
  FOR r IN SELECT "status"::text AS s, count(*) AS n FROM "Claim" GROUP BY 1 ORDER BY 1 LOOP
    RAISE NOTICE 'module 10:   old state % = % claims', r.s, r.n;
  END LOOP;

  UPDATE "Claim" SET "statusBeforeModule10" = "status";

  -- An alert already open is a claim already late: the list reads the column.
  UPDATE "Claim" c SET "lateSince" = a."triggeredAt"
    FROM "ClaimFollowUpAlert" a
   WHERE a."claimId" = c."id" AND a."resolvedAt" IS NULL;

  UPDATE "Claim" c SET "sentToCompanyOn" = h."changedAt"::date
    FROM "ClaimStatusHistory" h
   WHERE h."claimId" = c."id" AND h."toStatus" = 'REGISTERED';

  UPDATE "Claim" SET "status" = CASE "status"
      WHEN 'NOTIFIED' THEN 'REPORTED'::"ClaimStatus"
      WHEN 'REGISTERED' THEN 'SENT_TO_COMPANY'::"ClaimStatus"
      WHEN 'DOCUMENTATION_IN_PROGRESS' THEN 'SENT_TO_COMPANY'::"ClaimStatus"
      WHEN 'UNDER_ASSESSMENT' THEN 'SENT_TO_COMPANY'::"ClaimStatus"
      WHEN 'APPROVED' THEN 'COMPANY_DECIDED'::"ClaimStatus"
      WHEN 'PARTIALLY_APPROVED' THEN 'COMPANY_DECIDED'::"ClaimStatus"
      WHEN 'DECLINED' THEN 'COMPANY_DECIDED'::"ClaimStatus"
      WHEN 'SETTLED' THEN 'COMPANY_DECIDED'::"ClaimStatus"
      ELSE "status" END;

  FOR r IN SELECT "statusBeforeModule10"::text AS old, "status"::text AS new, count(*) AS n
             FROM "Claim" GROUP BY 1, 2 ORDER BY 1 LOOP
    RAISE NOTICE 'module 10:   % → % = % claims', r.old, r.new, r.n;
  END LOOP;

  SELECT count(*) INTO after_total FROM "Claim";
  IF after_total <> before_total THEN
    RAISE EXCEPTION 'module 10: % claims before the mapping and % after', before_total, after_total;
  END IF;
  SELECT count(*) INTO left_on_old FROM "Claim"
   WHERE "status" NOT IN ('REPORTED', 'SENT_TO_COMPANY', 'COMPANY_ASKED_FOR_PAPERS', 'COMPANY_DECIDED', 'CUSTOMER_TOLD', 'CLOSED');
  IF left_on_old <> 0 THEN
    RAISE EXCEPTION 'module 10: % claims are still on an old state', left_on_old;
  END IF;
  SELECT count(*) INTO left_on_old FROM "Claim" WHERE "statusBeforeModule10" IS NULL;
  IF left_on_old <> 0 THEN
    RAISE EXCEPTION 'module 10: % claims lost their old word', left_on_old;
  END IF;
  RAISE NOTICE 'module 10: % claims after the mapping, none lost', after_total;
END $$;


-- Created AFTER the mapping: a deferred trigger with events pending on "Claim" would refuse
-- every later ALTER TABLE in this transaction.
-- A claim cannot read «customer told» without the stamp. The screen and the service refuse it
-- first; this is what refuses a code path that forgets.
CREATE FUNCTION "Claim_customer_told_needs_stamp"() RETURNS trigger AS $$
BEGIN
  IF NEW."status" = 'CUSTOMER_TOLD' AND (TG_OP = 'INSERT' OR OLD."status" IS DISTINCT FROM NEW."status") THEN
    -- Of the decision IN FORCE: a notice of a decision since corrected is not a telling of this one.
    IF NOT EXISTS (
      SELECT 1 FROM "ClaimCustomerNotice" n
      WHERE n."claimId" = NEW."id"
        AND NOT EXISTS (
          SELECT 1 FROM "ClaimCompanyDecision" c WHERE c."correctsDecisionId" = n."decisionId"
        )
    ) THEN
      RAISE EXCEPTION 'Claim %: «customer told» needs a ClaimCustomerNotice row in the same transaction', NEW."id"
        USING ERRCODE = 'restrict_violation';
    END IF;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER "Claim_no_customer_told_without_stamp"
  AFTER INSERT OR UPDATE OF "status" ON "Claim"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION "Claim_customer_told_needs_stamp"();

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Assertions: the migration refuses to finish on a shape it did not intend.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  n INTEGER;
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['ClaimCompanyDecision', 'ClaimCustomerNotice', 'ClaimResponsibleChange', 'ClaimPapersEvent', 'ClaimRequiredPaper'] LOOP
    SELECT count(*) INTO n FROM pg_class
     WHERE relname = t AND relrowsecurity AND relforcerowsecurity;
    IF n <> 1 THEN RAISE EXCEPTION 'module 10: RLS is not both ENABLED and FORCED on %', t; END IF;
    SELECT count(*) INTO n FROM pg_policies WHERE tablename = t;
    IF n <> 1 THEN RAISE EXCEPTION 'module 10: expected exactly 1 RLS policy on %, found %', t, n; END IF;
  END LOOP;
  SELECT count(*) INTO n FROM "Settlement";
  RAISE NOTICE 'module 10: % settlement rows kept as history', n;
END $$;
