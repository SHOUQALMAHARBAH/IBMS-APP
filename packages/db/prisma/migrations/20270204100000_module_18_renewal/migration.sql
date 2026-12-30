-- MODULE 18 — RENEWAL, AND WHAT WAS LEFT OF MODULE 11 (OWNER DECISION 242).
--
--   1. the renewal's own facts: whose case it is, how it ended, the customer's request to renew and
--      what the insurer did with it (Law 11/2026 art. 29/ج), the insurer's notice as it arrived
--      (CBJ 9/2026 art. 19/أ/6) and what the customer was told, per policy (arts. 15/ن and 16/م);
--   2. the office's own window, per insurance line;
--   3. `Opportunity.isRenewal`, set where the link is PROVABLE and nowhere else;
--   4. a lead who never became a customer is erased by the one function, under the same approval;
--   5. the office's own copy: its file is deleted the night its period ends, by the same function;
--   6. the signed consent paper, the officer's account or his signed paper, a copied assessment,
--      and how a copy of his data was handed over.

CREATE TYPE "RenewalOutcome" AS ENUM ('RENEWED_SAME_INSURER', 'RENEWED_OTHER_INSURER', 'LOST', 'NOT_WANTED');

CREATE TYPE "RenewalLostReason" AS ENUM ('PRICE', 'COVER', 'SERVICE', 'MOVED_TO_ANOTHER_BROKER', 'WENT_DIRECT_TO_INSURER', 'INSURER_REFUSED', 'RISK_ENDED', 'CUSTOMER_UNREACHABLE', 'OTHER');

CREATE TYPE "RenewalRequestAnswer" AS ENUM ('ACCEPTED', 'REFUSED');

CREATE TYPE "PolicyEndNoticeKind" AS ENUM ('INSURER_WISHES_TO_RENEW', 'END_DATE');

ALTER TYPE "InsurerViolationKind" ADD VALUE 'NO_RENEWAL_NOTICE';

ALTER TABLE "ConsentRecord" ADD COLUMN     "signedPaperDocumentId" TEXT;

ALTER TABLE "DataProtectionOfficer" ADD COLUMN     "userId" TEXT;

ALTER TABLE "DataSubjectRequest" ADD COLUMN     "copyHandedOverNote" TEXT;

ALTER TABLE "DisposalBatchItem" ADD COLUMN     "leadId" TEXT,
ALTER COLUMN "customerId" DROP NOT NULL;

ALTER TABLE "DpiaAssessment" ADD COLUMN     "copiedFromId" TEXT,
ADD COLUMN     "screeningId" TEXT;

ALTER TABLE "DpiaSignature" ADD COLUMN     "paperDocumentId" TEXT;

ALTER TABLE "Lead" ADD COLUMN     "identityErasedAt" TIMESTAMP(3);

ALTER TABLE "OfficeDataExport" ADD COLUMN     "fileDeletedAt" TIMESTAMP(3);

ALTER TABLE "RenewalCase" ADD COLUMN     "agreedOtherwise" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "insurerAnswer" "RenewalRequestAnswer",
ADD COLUMN     "insurerAnsweredOn" DATE,
ADD COLUMN     "notRemarketedReason" TEXT,
ADD COLUMN     "outcome" "RenewalOutcome",
ADD COLUMN     "outcomeAt" TIMESTAMP(3),
ADD COLUMN     "outcomeByUserId" TEXT,
ADD COLUMN     "outcomeNote" TEXT,
ADD COLUMN     "outcomeReason" "RenewalLostReason",
ADD COLUMN     "renewalRequestedOn" DATE,
ADD COLUMN     "renewedPolicyId" TEXT,
ADD COLUMN     "requestReachedInsurerOn" DATE,
ADD COLUMN     "responsibleUserId" TEXT;

CREATE TABLE "RenewalWindowLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "insuranceLineId" TEXT NOT NULL,
    "daysBeforeEnd" INTEGER NOT NULL,
    "setByUserId" TEXT NOT NULL,
    "setAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RenewalWindowLine_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RenewalInsurerNotice" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "renewalCaseId" TEXT NOT NULL,
    "receivedOn" DATE NOT NULL,
    "wishesToRenew" BOOLEAN NOT NULL,
    "premium" DECIMAL(18,3),
    "deductible" DECIMAL(18,3),
    "sumsInsured" JSONB,
    "limits" JSONB,
    "namedPerils" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "extensions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "exclusions" TEXT,
    "documentId" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RenewalInsurerNotice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PolicyEndNotice" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "kind" "PolicyEndNoticeKind" NOT NULL,
    "toldOn" DATE NOT NULL,
    "channel" "ClaimNoticeChannel" NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PolicyEndNotice_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RenewalWindowLine_organizationId_idx" ON "RenewalWindowLine"("organizationId");

CREATE UNIQUE INDEX "RenewalWindowLine_organizationId_insuranceLineId_key" ON "RenewalWindowLine"("organizationId", "insuranceLineId");

CREATE INDEX "RenewalInsurerNotice_organizationId_idx" ON "RenewalInsurerNotice"("organizationId");

CREATE INDEX "RenewalInsurerNotice_renewalCaseId_recordedAt_idx" ON "RenewalInsurerNotice"("renewalCaseId", "recordedAt");

CREATE INDEX "PolicyEndNotice_organizationId_idx" ON "PolicyEndNotice"("organizationId");

CREATE INDEX "PolicyEndNotice_policyId_kind_idx" ON "PolicyEndNotice"("policyId", "kind");

CREATE INDEX "DisposalBatchItem_leadId_idx" ON "DisposalBatchItem"("leadId");

CREATE UNIQUE INDEX "DisposalBatchItem_disposalBatchId_leadId_key" ON "DisposalBatchItem"("disposalBatchId", "leadId");

CREATE UNIQUE INDEX "RenewalCase_renewedPolicyId_key" ON "RenewalCase"("renewedPolicyId");

CREATE INDEX "RenewalCase_organizationId_status_idx" ON "RenewalCase"("organizationId", "status");

CREATE INDEX "RenewalCase_responsibleUserId_idx" ON "RenewalCase"("responsibleUserId");

ALTER TABLE "RenewalWindowLine" ADD CONSTRAINT "RenewalWindowLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RenewalWindowLine" ADD CONSTRAINT "RenewalWindowLine_insuranceLineId_fkey" FOREIGN KEY ("insuranceLineId") REFERENCES "InsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RenewalInsurerNotice" ADD CONSTRAINT "RenewalInsurerNotice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RenewalInsurerNotice" ADD CONSTRAINT "RenewalInsurerNotice_renewalCaseId_fkey" FOREIGN KEY ("renewalCaseId") REFERENCES "RenewalCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PolicyEndNotice" ADD CONSTRAINT "PolicyEndNotice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PolicyEndNotice" ADD CONSTRAINT "PolicyEndNotice_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "Policy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DisposalBatchItem" ADD CONSTRAINT "DisposalBatchItem_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- WHAT THE DATABASE ITSELF REFUSES
-- ─────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE "DisposalBatchItem" ADD CONSTRAINT "DisposalBatchItem_one_subject"
  CHECK (("customerId" IS NULL) <> ("leadId" IS NULL));

ALTER TABLE "RenewalWindowLine" ADD CONSTRAINT "RenewalWindowLine_days"
  CHECK ("daysBeforeEnd" BETWEEN 1 AND 365);

-- An outcome is whole or absent: who and when with it, the reason of a lost one, the policy of a
-- renewed one.
ALTER TABLE "RenewalCase" ADD CONSTRAINT "RenewalCase_outcome_is_whole"
  CHECK (("outcome" IS NULL AND "outcomeAt" IS NULL AND "outcomeByUserId" IS NULL
          AND "outcomeReason" IS NULL AND "renewedPolicyId" IS NULL)
      OR ("outcome" IS NOT NULL AND "outcomeAt" IS NOT NULL AND "outcomeByUserId" IS NOT NULL
          AND ("outcome" <> 'LOST' OR "outcomeReason" IS NOT NULL)
          AND (("outcome" IN ('RENEWED_SAME_INSURER', 'RENEWED_OTHER_INSURER')) = ("renewedPolicyId" IS NOT NULL))));
ALTER TABLE "RenewalCase" ADD CONSTRAINT "RenewalCase_renewed_policy_is_another"
  CHECK ("renewedPolicyId" IS NULL OR "renewedPolicyId" <> "policyId");
ALTER TABLE "RenewalCase" ADD CONSTRAINT "RenewalCase_renewedPolicyId_fkey"
  FOREIGN KEY ("renewedPolicyId") REFERENCES "Policy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- The request first, then the day it reached the insurer, then the answer with its day.
ALTER TABLE "RenewalCase" ADD CONSTRAINT "RenewalCase_request_in_order"
  CHECK (("requestReachedInsurerOn" IS NULL OR ("renewalRequestedOn" IS NOT NULL AND "requestReachedInsurerOn" >= "renewalRequestedOn"))
     AND (("insurerAnswer" IS NULL) = ("insurerAnsweredOn" IS NULL))
     AND ("insurerAnswer" IS NULL OR "requestReachedInsurerOn" IS NOT NULL));

-- A notice is what arrived and what was said: neither is edited, and a correction is a new row.
CREATE TRIGGER "RenewalInsurerNotice_immutable" BEFORE UPDATE OR DELETE ON "RenewalInsurerNotice"
  FOR EACH ROW EXECUTE FUNCTION "module11_record_is_immutable"();
CREATE TRIGGER "PolicyEndNotice_immutable" BEFORE UPDATE OR DELETE ON "PolicyEndNotice"
  FOR EACH ROW EXECUTE FUNCTION "module11_record_is_immutable"();

-- A paper signature of the officer's row names its paper; an ordinary one names none.
ALTER TABLE "DpiaSignature" ADD CONSTRAINT "DpiaSignature_paper_is_the_officers"
  CHECK ("paperDocumentId" IS NULL OR "row" = 'OFFICER_RECOMMENDATION');
-- An account is named only for an officer from inside the office.
ALTER TABLE "DataProtectionOfficer" ADD CONSTRAINT "DataProtectionOfficer_account_is_inside"
  CHECK ("userId" IS NULL OR "placement" = 'INSIDE');

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- TENANT ISOLATION
-- ─────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['RenewalWindowLine', 'RenewalInsurerNotice', 'PolicyEndNotice']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING ("organizationId" = current_setting(''app.current_org_id'', true))', t || '_tenant_isolation', t);
  END LOOP;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- THE ROWS EVERY EXISTING OFFICE GETS. A new office gets the same at registration.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
INSERT INTO "SlaPolicy"
  ("id", "organizationId", "policyCode", "policyName", "processType", "description",
   "durationValue", "durationUnit", "calendarOwner", "calendarType", "timezone",
   "sourceType", "status", "createdByUserId", "createdAt", "updatedAt", "effectiveFrom")
SELECT gen_random_uuid()::text, o."id", v.code, v.name, v.process, v.descr, v.days,
       v.unit::"SlaDurationUnit", v.owner::"SlaCalendarOwner", v.cal::"SlaCalendarType", v.tz,
       v.src::"SlaSourceType", 'ACTIVE', 'migration:20270204100000', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM "Organization" o
 CROSS JOIN (VALUES
  ('SLA-RENEWAL-IDLE', 'A renewal nobody moved', 'renewal_idle', 'After how many working days an open renewal that nobody moved goes to customer retention. An office default (module 18): not a legal period, and editable by the office.', 30, 'BUSINESS_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-LEAD-ERASURE-OFFER', 'A lead who never became a customer', 'lead_erasure_offer', 'How long after the last contact with a lead who never became a customer his data is offered for erasure. An office default (owner decision 242): not a legal period, and editable by the office.', 12, 'MONTHS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY')
 ) AS v (code, name, process, descr, days, unit, owner, cal, tz, src)
 WHERE o."type" = 'BROKERAGE_OFFICE'
   AND o."id" <> '00000000-0000-0000-0000-000000000001'
   AND NOT EXISTS (
     SELECT 1 FROM "SlaPolicy" p
      WHERE p."organizationId" = o."id" AND (p."processType" = v.process OR p."policyCode" = v.code)
   );

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- `Opportunity.isRenewal` — SET ONLY WHERE THE LINK IS STORED
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Two stored links say that an opportunity is a renewal: its own `renewalCaseId`, and a policy held
-- through another broker that names it. Nothing is inferred from dates, lines or customers. A row
-- that says «renewal» with neither link is counted and left as it is.
DO $$
DECLARE
  by_case integer;
  by_held integer;
  unlinked integer;
BEGIN
  UPDATE "Opportunity" SET "isRenewal" = true WHERE "renewalCaseId" IS NOT NULL AND NOT "isRenewal";
  GET DIAGNOSTICS by_case = ROW_COUNT;
  UPDATE "Opportunity" o SET "isRenewal" = true
    FROM "PolicyHeldThroughAnotherBroker" h
   WHERE h."renewalOpportunityId" = o."id" AND NOT o."isRenewal";
  GET DIAGNOSTICS by_held = ROW_COUNT;
  SELECT count(*) INTO unlinked FROM "Opportunity" o
   WHERE o."isRenewal" AND o."renewalCaseId" IS NULL
     AND NOT EXISTS (SELECT 1 FROM "PolicyHeldThroughAnotherBroker" h WHERE h."renewalOpportunityId" = o."id");
  RAISE NOTICE 'module 18: isRenewal set on % by a renewal case and on % by a policy held elsewhere; % say renewal with no stored link and are left',
    by_case, by_held, unlinked;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- THE ERASURE: WHAT IS NEW IN ITS MAP
-- ─────────────────────────────────────────────────────────────────────────────────────────────
INSERT INTO "erasure_private"."reach" ("step", "tbl", "fk", "parent") VALUES
  (150, 'RenewalInsurerNotice', 'renewalCaseId', 'RenewalCase'),
  (151, 'PolicyEndNotice',      'policyId',      'Policy');

INSERT INTO "erasure_private"."identity_column" ("tbl", "col", "mode") VALUES
  ('RenewalCase', 'outcomeNote', 'TEXT'), ('RenewalCase', 'notRemarketedReason', 'TEXT'),
  ('RenewalInsurerNotice', 'exclusions', 'TEXT'),
  ('DataSubjectRequest', 'copyHandedOverNote', 'TEXT');

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- A LEAD WHO NEVER BECAME A CUSTOMER (OWNER DECISION 242/1)
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- The last contact with him: the latest of the day he was recorded, the day of the first contact,
-- every move of his stage, every consent taken from him, and the day his prospect file was opened
-- or last written on. No table records a call or a meeting with a lead, so nothing else can count.
CREATE FUNCTION "lead_last_contact"(p_lead text) RETURNS timestamp
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT GREATEST(
           l."createdAt", l."firstContactAt",
           (SELECT max(t."at") FROM "LeadStageTransition" t WHERE t."leadId" = l."id"),
           (SELECT max(c."createdAt") FROM "ConsentRecord" c WHERE c."leadId" = l."id"),
           (SELECT GREATEST(max(p."createdAt"), max(p."updatedAt")) FROM "Prospect" p WHERE p."leadId" = l."id"))
    FROM "Lead" l WHERE l."id" = p_lead
$$;

-- The office's own period before a lead is offered, in the unit the office wrote it in. A year where
-- the office has no row in force (the decision's own figure).
CREATE FUNCTION "erasure_private"."lead_offer_after"(p_org text) RETURNS interval
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT COALESCE((
    SELECT CASE s."durationUnit"::text
             WHEN 'MONTHS' THEN make_interval(months => s."durationValue")
             WHEN 'HOURS'  THEN make_interval(hours => s."durationValue")
             ELSE make_interval(days => s."durationValue") END
      FROM "SlaPolicy" s
     WHERE s."organizationId" = p_org AND s."policyCode" = 'SLA-LEAD-ERASURE-OFFER' AND s."status" = 'ACTIVE'
     LIMIT 1), make_interval(months => 12))
$$;

-- Whether a lead may be erased today.
--   NOT_FOUND       no such lead here, or already erased
--   BECAME_CUSTOMER he is a customer: his file follows the customer's own rule, not this one
--   COURT_HOLD      an order of a court that names nobody and stops every erasure of the office
--   OPEN            something is still running in his name: a deadline being counted, or a hand-over
--                   his new employee has not yet acknowledged
--   NOT_DUE         the office's period since the last contact has not passed
--   DUE
CREATE FUNCTION "lead_erasure_standing"(p_org text, p_lead text)
RETURNS TABLE ("standing" text)
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  his text[];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "Lead" l WHERE l."id" = p_lead AND l."organizationId" = p_org AND l."identityErasedAt" IS NULL) THEN
    RETURN QUERY SELECT 'NOT_FOUND'::text; RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM "Prospect" p JOIN "Customer" c ON c."prospectId" = p."id" WHERE p."leadId" = p_lead) THEN
    RETURN QUERY SELECT 'BECAME_CUSTOMER'::text; RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM "LegalHold" h
               LEFT JOIN "RetentionScheduleItem" s ON s."id" = h."retentionScheduleItemId"
              WHERE h."organizationId" = p_org AND h."releasedAt" IS NULL
                AND h."customerId" IS NULL AND h."insuredPersonId" IS NULL
                AND "hold_covers"(s."recordCategory") = 'EVERYONE') THEN
    RETURN QUERY SELECT 'COURT_HOLD'::text; RETURN;
  END IF;
  his := ARRAY[p_lead]
      || ARRAY(SELECT p."id" FROM "Prospect" p WHERE p."leadId" = p_lead)
      || ARRAY(SELECT c."id" FROM "ConsentRecord" c WHERE c."leadId" = p_lead);
  IF EXISTS (SELECT 1 FROM "SlaTimer" t WHERE t."organizationId" = p_org AND t."entityId" = ANY (his) AND t."resolvedAt" IS NULL)
     OR EXISTS (SELECT 1 FROM "OwnerTransfer" o WHERE o."organizationId" = p_org AND o."recordId" = ANY (his) AND o."acknowledgedAt" IS NULL) THEN
    RETURN QUERY SELECT 'OPEN'::text; RETURN;
  END IF;
  IF "lead_last_contact"(p_lead) + "erasure_private"."lead_offer_after"(p_org) > (now() AT TIME ZONE 'UTC') THEN
    RETURN QUERY SELECT 'NOT_DUE'::text; RETURN;
  END IF;
  RETURN QUERY SELECT 'DUE'::text;
END $$;
-- The standing reads the private schema, which the api's role may not: it runs as its owner.
ALTER FUNCTION "lead_erasure_standing"(text, text) SECURITY DEFINER;

-- Every lead that may be offered today, with the day of the last contact. A lead that is not due is
-- not listed and no reason is given for him.
CREATE FUNCTION "leads_due_for_erasure"(p_org text)
RETURNS TABLE ("leadId" text, "lastContactOn" date)
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT l."id", ("lead_last_contact"(l."id") AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Amman')::date
    FROM "Lead" l
    CROSS JOIN LATERAL "lead_erasure_standing"(p_org, l."id") s
   WHERE l."organizationId" = p_org AND l."identityErasedAt" IS NULL AND s."standing" = 'DUE'
$$;

-- An erased lead is not written on again, and only the erasure says that he was erased.
CREATE FUNCTION "Lead_erasure_is_final"() RETURNS trigger AS $$
BEGIN
  IF "erasure_is_running"('Lead', OLD."id") THEN RETURN NEW; END IF;
  IF OLD."identityErasedAt" IS NOT NULL THEN
    RAISE EXCEPTION 'Lead %: the identity was erased and nothing is written on this record again', OLD."id" USING ERRCODE = 'restrict_violation';
  END IF;
  IF NEW."identityErasedAt" IS NOT NULL THEN
    RAISE EXCEPTION 'Lead %: only the erasure says that an identity was erased', OLD."id" USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp;
CREATE TRIGGER "Lead_erasure_is_final" BEFORE UPDATE ON "Lead"
  FOR EACH ROW EXECUTE FUNCTION "Lead_erasure_is_final"();
CREATE FUNCTION "Lead_is_not_born_erased"() RETURNS trigger AS $$
BEGIN
  IF NEW."identityErasedAt" IS NOT NULL THEN
    RAISE EXCEPTION 'Lead: a record is not born erased' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp;
CREATE TRIGGER "Lead_is_not_born_erased" BEFORE INSERT ON "Lead"
  FOR EACH ROW EXECUTE FUNCTION "Lead_is_not_born_erased"();

-- The day an office's copy was deleted is the erasure's to write, and nothing else on the row moves
-- once the copy is finished.
CREATE FUNCTION "OfficeDataExport_file_deletion_is_the_erasures"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."fileDeletedAt" IS NOT NULL THEN
      RAISE EXCEPTION 'OfficeDataExport: a copy is not born deleted' USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW."fileDeletedAt" IS DISTINCT FROM OLD."fileDeletedAt" AND NOT "erasure_is_running"('OfficeDataExport', OLD."id") THEN
    RAISE EXCEPTION 'OfficeDataExport %: only the erasure says that the file was deleted', OLD."id" USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp;
CREATE TRIGGER "OfficeDataExport_file_deletion_is_the_erasures" BEFORE INSERT OR UPDATE ON "OfficeDataExport"
  FOR EACH ROW EXECUTE FUNCTION "OfficeDataExport_file_deletion_is_the_erasures"();

-- Everything that carries one lead: himself, his prospect file, the consents taken from him and the
-- papers signed with them, and whatever names any of these by id. Owner-only.
CREATE FUNCTION "erasure_private"."overwrite_lead"(p_org text, p_lead text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  ids jsonb;
  every_id text[];
  docs text[];
  summary jsonb := '{}';
  t text;
  n integer;
BEGIN
  ids := jsonb_build_object(
    'Prospect', COALESCE((SELECT jsonb_agg(p."id") FROM "Prospect" p WHERE p."leadId" = p_lead), '[]'),
    'ConsentRecord', COALESCE((SELECT jsonb_agg(c."id") FROM "ConsentRecord" c WHERE c."leadId" = p_lead), '[]'));
  SELECT array_agg(DISTINCT c."signedPaperDocumentId") INTO docs
    FROM "ConsentRecord" c WHERE c."leadId" = p_lead AND c."signedPaperDocumentId" IS NOT NULL;
  ids := ids || jsonb_build_object('Document', to_jsonb(COALESCE(docs, '{}')));
  SELECT array_agg(DISTINCT v) INTO every_id
    FROM (SELECT p_lead AS v UNION SELECT jsonb_array_elements_text(e.value) FROM jsonb_each(ids) e) u;
  ids := ids
    || jsonb_build_object('OwnerTransfer', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "OwnerTransfer" WHERE "recordId" = ANY (every_id)))
    || jsonb_build_object('CombinedDutyAct', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "CombinedDutyAct" WHERE "entityId" = ANY (every_id)))
    || jsonb_build_object('DeclaredAct', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "DeclaredAct" WHERE "entityId" = ANY (every_id)))
    || jsonb_build_object('SlaTimer', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "SlaTimer" WHERE "entityId" = ANY (every_id)))
    || jsonb_build_object('RecordHistoryText', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "RecordHistoryText"
                                                 WHERE "entityId" = ANY (every_id) OR "aboutIds" && every_id));
  FOR t IN SELECT k FROM jsonb_object_keys(ids) k ORDER BY 1 LOOP
    n := "erasure_private"."overwrite"(t, ARRAY(SELECT jsonb_array_elements_text(ids -> t)));
    IF n > 0 THEN summary := summary || jsonb_build_object(t, n); END IF;
  END LOOP;
  n := "erasure_private"."empty_files"(COALESCE(docs, '{}'));
  summary := summary || jsonb_build_object('files', n);
  PERFORM "erasure_private"."overwrite"('Lead', ARRAY[p_lead]);
  UPDATE "Lead" SET "identityErasedAt" = (now() AT TIME ZONE 'UTC') WHERE "id" = p_lead;
  RETURN jsonb_build_object('summary', summary, 'ids', to_jsonb(every_id));
END $$;

-- The same writing over of a customer, with the two papers this module adds.
CREATE OR REPLACE FUNCTION "erasure_private"."overwrite_customer"(p_org text, p_customer text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  ids jsonb;
  step record;
  got text[];
  every_id text[];
  docs text[];
  summary jsonb := '{}';
  t text;
  n integer;
BEGIN
  ids := jsonb_build_object('Customer', jsonb_build_array(p_customer),
    'Prospect', COALESCE((SELECT jsonb_agg(c."prospectId") FROM "Customer" c WHERE c."id" = p_customer AND c."prospectId" IS NOT NULL), '[]'),
    'Lead', COALESCE((SELECT jsonb_agg(p."leadId") FROM "Customer" c JOIN "Prospect" p ON p."id" = c."prospectId"
                       WHERE c."id" = p_customer AND p."leadId" IS NOT NULL), '[]'));
  FOR step IN SELECT * FROM "erasure_private"."reach" ORDER BY "step" LOOP
    EXECUTE format('SELECT COALESCE(array_agg("id"), ''{}'') FROM %I WHERE %I = ANY ($1)', step."tbl", step."fk")
      INTO got USING ARRAY(SELECT jsonb_array_elements_text(COALESCE(ids -> step."parent", '[]')));
    ids := jsonb_set(ids, ARRAY[step."tbl"], (
      SELECT COALESCE(jsonb_agg(DISTINCT x), '[]') FROM (
        SELECT jsonb_array_elements_text(COALESCE(ids -> step."tbl", '[]')) AS x UNION SELECT unnest(got)) u));
  END LOOP;

  -- Files named by a row of his rather than by him: a claim's paper, a signed mandate, a report.
  SELECT array_agg(DISTINCT x) INTO docs FROM (
    SELECT jsonb_array_elements_text(COALESCE(ids -> 'Document', '[]')) AS x
    UNION SELECT "reportDocumentId" FROM "CustomerDisability" WHERE "customerId" = p_customer
    UNION SELECT "documentId" FROM "ReplacedMedicalReport" WHERE "customerId" = p_customer
    UNION SELECT "documentId" FROM "CoBrokeragePaper" WHERE "customerId" = p_customer
    UNION SELECT "documentId" FROM "ClaimDocument" WHERE "claimId" IN (SELECT jsonb_array_elements_text(ids -> 'Claim'))
    UNION SELECT "documentId" FROM "ClaimCompanyDecision" WHERE "claimId" IN (SELECT jsonb_array_elements_text(ids -> 'Claim'))
    UNION SELECT "documentId" FROM "CoverNote" WHERE "policyId" IN (SELECT jsonb_array_elements_text(ids -> 'Policy'))
    UNION SELECT "customerConsentDocumentId" FROM "LicenseWindDownArrangement" WHERE "policyId" IN (SELECT jsonb_array_elements_text(ids -> 'Policy'))
    UNION SELECT "authorizationDocumentId" FROM "BrokerArrival" WHERE "customerId" = p_customer
    UNION SELECT "documentId" FROM "CustomerDeparture" WHERE "customerId" = p_customer
    UNION SELECT "documentId" FROM "SoleBrokerAppointment" WHERE "customerId" = p_customer
    UNION SELECT unnest(ARRAY["customerConsentDocumentId", "insurerConsentDocumentId", "agreementDocumentId"])
            FROM "CoBrokerageAgreement" WHERE "customerId" = p_customer
    UNION SELECT "signedDocumentId" FROM "Mandate" WHERE "customerId" = p_customer
    UNION SELECT "documentId" FROM "ComplaintLevelMove" WHERE "complaintId" IN (SELECT jsonb_array_elements_text(ids -> 'Complaint'))
    UNION SELECT "unitFormDocumentId" FROM "SuspicionReport" WHERE "customerId" = p_customer
    -- Owner decision 242/4: the signed consent paper, his own or an insured person's of his.
    UNION SELECT "signedPaperDocumentId" FROM "ConsentRecord"
           WHERE "customerId" = p_customer
              OR "insuredPersonId" IN (SELECT jsonb_array_elements_text(COALESCE(ids -> 'InsuredPerson', '[]')))
              OR "leadId" IN (SELECT jsonb_array_elements_text(COALESCE(ids -> 'Lead', '[]')))
    -- Module 18: the insurer's renewal notice, as a paper.
    UNION SELECT "documentId" FROM "RenewalInsurerNotice"
           WHERE "renewalCaseId" IN (SELECT jsonb_array_elements_text(COALESCE(ids -> 'RenewalCase', '[]')))
    -- A copy of the whole office's data holds him too, so a copy taken before today goes with him.
    UNION SELECT "documentId" FROM "OfficeDataExportPart" WHERE "organizationId" = p_org
  ) u WHERE x IS NOT NULL;
  ids := jsonb_set(ids, '{Document}', to_jsonb(COALESCE(docs, '{}')));

  SELECT array_agg(DISTINCT v) INTO every_id
    FROM jsonb_each(ids) e, LATERAL jsonb_array_elements_text(e.value) v;
  -- These name a record by its id and not by a key: whatever kind it is, it is one of his.
  ids := ids
    || jsonb_build_object('OwnerTransfer', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "OwnerTransfer" WHERE "recordId" = ANY (every_id)))
    || jsonb_build_object('CombinedDutyAct', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "CombinedDutyAct" WHERE "entityId" = ANY (every_id)))
    || jsonb_build_object('DeclaredAct', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "DeclaredAct" WHERE "entityId" = ANY (every_id)))
    || jsonb_build_object('RetentionArchiveRetrieval', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "RetentionArchiveRetrieval" WHERE "recordId" = ANY (every_id)))
    || jsonb_build_object('RetentionExtension', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "RetentionExtension" WHERE "recordId" = ANY (every_id)))
    || jsonb_build_object('SlaTimer', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "SlaTimer" WHERE "entityId" = ANY (every_id)))
    || jsonb_build_object('RecordHistoryText', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "RecordHistoryText"
                                                 WHERE "customerId" = p_customer OR "entityId" = ANY (every_id) OR "aboutIds" && every_id));

  FOR t IN SELECT DISTINCT "tbl" FROM "erasure_private"."identity_column" WHERE "tbl" <> 'Customer' ORDER BY 1 LOOP
    n := "erasure_private"."overwrite"(t, ARRAY(SELECT jsonb_array_elements_text(COALESCE(ids -> t, '[]'))));
    -- ⛔ Never told: a count of these would say that a report exists.
    IF n > 0 AND t NOT IN ('SuspicionReport', 'SuspicionReportEvent', 'TransactionMonitoringAlert') THEN
      summary := summary || jsonb_build_object(t, n);
    END IF;
  END LOOP;
  n := "erasure_private"."empty_files"(COALESCE(docs, '{}'));
  summary := summary || jsonb_build_object('files', n);
  PERFORM "erasure_private"."overwrite"('Customer', ARRAY[p_customer]);
  UPDATE "Customer" SET "identityErasedAt" = (now() AT TIME ZONE 'UTC') WHERE "id" = p_customer;
  RETURN jsonb_build_object('summary', summary, 'ids', to_jsonb(every_id));
END $$;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- THE ONE DOOR: FIVE CASES NOW, AND NO SIXTH
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--   CUSTOMER           p_id is the DisposalBatchItem that names him
--   MEDICAL_REPORT     p_id is the ReplacedMedicalReport
--   CO_BROKERAGE_PAPER p_id is the CoBrokeragePaper
--   LEAD               p_id is the DisposalBatchItem that names him (owner decision 242/1)
--   OFFICE_COPY        p_id is the OfficeDataExport whose period ended (owner decision 242/3)
-- The first three are word for word what they were.
CREATE OR REPLACE FUNCTION "erase_under_rule"(p_case text, p_id text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  org text := current_setting('app.current_org_id', true);
  item record;
  batch record;
  st record;
  paper record;
  done jsonb;
  old_rows integer;
  the_name text;
BEGIN
  IF COALESCE(org, '') = '' THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
  -- An order of a court written while this runs waits, whomever it names, and one being written is
  -- waited for. One erasure at a time takes it, so that two never wait for each other.
  LOCK TABLE "LegalHold" IN SHARE ROW EXCLUSIVE MODE;

  IF p_case = 'CUSTOMER' THEN
    SELECT * INTO item FROM "DisposalBatchItem" i WHERE i."id" = p_id AND i."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    IF item."executedAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF item."cancelledAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'CANCELLED'); END IF;
    SELECT * INTO batch FROM "DisposalBatch" b WHERE b."id" = item."disposalBatchId" AND b."organizationId" = org FOR UPDATE;
    IF NOT FOUND OR batch."status" <> 'DPO_APPROVED' OR batch."managerApprovedAt" IS NULL OR batch."dpoApprovedByUserId" IS NULL
       OR batch."dpoApprovedAt" IS NULL THEN
      RETURN jsonb_build_object('refused', 'NOT_APPROVED');
    END IF;
    IF batch."dpoApprovedByUserId" = batch."nominatedByUserId" AND NOT EXISTS (
         SELECT 1 FROM "CombinedDutyAct" a
          WHERE a."id" = batch."combinedDutyActId" AND a."organizationId" = org
            AND a."entityId" = batch."id" AND a."constraintName" = 'DisposalBatch_maker_checker_distinct'
            AND a."actorUserId" = batch."dpoApprovedByUserId") THEN
      RETURN jsonb_build_object('refused', 'SAME_PERSON');
    END IF;
    -- A line that names a lead is the LEAD case's, and is answered here as a line that is not there.
    IF item."customerId" IS NULL THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    PERFORM 1 FROM "Customer" c WHERE c."id" = item."customerId" AND c."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    SELECT * INTO st FROM "customer_erasure_standing"(org, item."customerId");
    IF st."standing" = 'NOT_FOUND' THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF st."standing" <> 'DUE' THEN RETURN jsonb_build_object('refused', st."standing"); END IF;
    IF batch."dpoApprovedAt" + make_interval(days => "erasure_private"."days"(org, 'SLA-ERASURE-CANCELLATION-WINDOW', 7))
       > (now() AT TIME ZONE 'UTC') THEN
      RETURN jsonb_build_object('refused', 'WAITING_PERIOD');
    END IF;

    SELECT "legalName" INTO the_name FROM "Customer" WHERE "id" = item."customerId";
    done := "erasure_private"."overwrite_customer"(org, item."customerId");
    -- Rows of the old trail that still say his name. Counted, never listed: they are not touched.
    SELECT count(*) INTO old_rows FROM "AuditLogEntry" a
     WHERE a."organizationId" = org
       AND a."entityId" IN (SELECT jsonb_array_elements_text(done -> 'ids'))
       AND position(the_name IN COALESCE(a."beforeValue"::text, '') || COALESCE(a."afterValue"::text, '')) > 0;
    INSERT INTO "erasure_private"."ticket" VALUES (txid_current(), 'DisposalBatchItem', item."id") ON CONFLICT DO NOTHING;
    UPDATE "DisposalBatchItem"
       SET "executedAt" = (now() AT TIME ZONE 'UTC'), "executedSummary" = done -> 'summary', "oldAuditRowsRemaining" = old_rows
     WHERE "id" = item."id";
    PERFORM "erasure_private"."remember"(org, 'CUSTOMER', item."customerId");
    DELETE FROM "erasure_private"."ticket" WHERE "txid" = txid_current();
    RETURN jsonb_build_object('erased', true, 'customerId', item."customerId", 'summary', done -> 'summary');

  ELSIF p_case = 'MEDICAL_REPORT' THEN
    SELECT * INTO paper FROM "ReplacedMedicalReport" r WHERE r."id" = p_id AND r."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    IF paper."deletedAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF EXISTS (SELECT 1 FROM "CustomerDisability" d WHERE d."reportDocumentId" = paper."documentId") THEN
      RETURN jsonb_build_object('refused', 'IN_FORCE');
    END IF;
    IF "customer_is_under_hold"(org, paper."customerId") THEN
      RETURN jsonb_build_object('refused', 'COURT_HOLD');
    END IF;
    IF paper."replacedAt" + make_interval(days => "erasure_private"."days"(org, 'SLA-REPLACED-MEDICAL-REPORT', 7))
       > (now() AT TIME ZONE 'UTC') THEN
      RETURN jsonb_build_object('refused', 'NOT_DUE');
    END IF;
    PERFORM "erasure_private"."empty_files"(ARRAY[paper."documentId"]);
    PERFORM "erasure_private"."overwrite"('Document', ARRAY[paper."documentId"]);
    INSERT INTO "erasure_private"."ticket" VALUES (txid_current(), 'ReplacedMedicalReport', paper."id") ON CONFLICT DO NOTHING;
    UPDATE "ReplacedMedicalReport" SET "deletedAt" = (now() AT TIME ZONE 'UTC') WHERE "id" = paper."id";
    PERFORM "erasure_private"."remember"(org, 'MEDICAL_REPORT', paper."documentId");
    DELETE FROM "erasure_private"."ticket" WHERE "txid" = txid_current();
    RETURN jsonb_build_object('erased', true, 'documentId', paper."documentId");

  ELSIF p_case = 'CO_BROKERAGE_PAPER' THEN
    SELECT * INTO paper FROM "CoBrokeragePaper" r WHERE r."id" = p_id AND r."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    IF paper."deletedAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF "co_brokerage_paper_is_attached"(paper."documentId") THEN
      RETURN jsonb_build_object('refused', 'ATTACHED');
    END IF;
    IF "customer_is_under_hold"(org, paper."customerId") THEN
      RETURN jsonb_build_object('refused', 'COURT_HOLD');
    END IF;
    IF paper."uploadedAt" + make_interval(days => "erasure_private"."days"(org, 'SLA-UNATTACHED-PAPER', 7))
       > (now() AT TIME ZONE 'UTC') THEN
      RETURN jsonb_build_object('refused', 'NOT_DUE');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM "RecordDeletionNotice" n WHERE n."coBrokeragePaperId" = paper."id") THEN
      RETURN jsonb_build_object('refused', 'NO_NOTICE');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM "RecordDeletionNotice" n WHERE n."coBrokeragePaperId" = paper."id"
                    AND n."writtenAt" + make_interval(days => "erasure_private"."days"(org, 'SLA-DELETION-NOTICE-LEAD', 2))
                        <= (now() AT TIME ZONE 'UTC')) THEN
      RETURN jsonb_build_object('refused', 'NOTICE_TOO_RECENT');
    END IF;
    PERFORM "erasure_private"."empty_files"(ARRAY[paper."documentId"]);
    PERFORM "erasure_private"."overwrite"('Document', ARRAY[paper."documentId"]);
    INSERT INTO "erasure_private"."ticket" VALUES (txid_current(), 'CoBrokeragePaper', paper."id") ON CONFLICT DO NOTHING;
    UPDATE "CoBrokeragePaper" SET "deletedAt" = (now() AT TIME ZONE 'UTC') WHERE "id" = paper."id";
    PERFORM "erasure_private"."remember"(org, 'CO_BROKERAGE_PAPER', paper."documentId");
    DELETE FROM "erasure_private"."ticket" WHERE "txid" = txid_current();
    RETURN jsonb_build_object('erased', true, 'documentId', paper."documentId");

  ELSIF p_case = 'LEAD' THEN
    -- Owner decision 242/1. The same line of the same batch, the same two people, the same seven days.
    SELECT * INTO item FROM "DisposalBatchItem" i WHERE i."id" = p_id AND i."organizationId" = org FOR UPDATE;
    IF NOT FOUND OR item."leadId" IS NULL THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    IF item."executedAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF item."cancelledAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'CANCELLED'); END IF;
    SELECT * INTO batch FROM "DisposalBatch" b WHERE b."id" = item."disposalBatchId" AND b."organizationId" = org FOR UPDATE;
    IF NOT FOUND OR batch."status" <> 'DPO_APPROVED' OR batch."managerApprovedAt" IS NULL OR batch."dpoApprovedByUserId" IS NULL
       OR batch."dpoApprovedAt" IS NULL THEN
      RETURN jsonb_build_object('refused', 'NOT_APPROVED');
    END IF;
    IF batch."dpoApprovedByUserId" = batch."nominatedByUserId" AND NOT EXISTS (
         SELECT 1 FROM "CombinedDutyAct" a
          WHERE a."id" = batch."combinedDutyActId" AND a."organizationId" = org
            AND a."entityId" = batch."id" AND a."constraintName" = 'DisposalBatch_maker_checker_distinct'
            AND a."actorUserId" = batch."dpoApprovedByUserId") THEN
      RETURN jsonb_build_object('refused', 'SAME_PERSON');
    END IF;
    PERFORM 1 FROM "Lead" l WHERE l."id" = item."leadId" AND l."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    SELECT * INTO st FROM "lead_erasure_standing"(org, item."leadId");
    IF st."standing" = 'NOT_FOUND' THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF st."standing" <> 'DUE' THEN RETURN jsonb_build_object('refused', st."standing"); END IF;
    IF batch."dpoApprovedAt" + make_interval(days => "erasure_private"."days"(org, 'SLA-ERASURE-CANCELLATION-WINDOW', 7))
       > (now() AT TIME ZONE 'UTC') THEN
      RETURN jsonb_build_object('refused', 'WAITING_PERIOD');
    END IF;

    done := "erasure_private"."overwrite_lead"(org, item."leadId");
    INSERT INTO "erasure_private"."ticket" VALUES (txid_current(), 'DisposalBatchItem', item."id") ON CONFLICT DO NOTHING;
    UPDATE "DisposalBatchItem"
       SET "executedAt" = (now() AT TIME ZONE 'UTC'), "executedSummary" = done -> 'summary', "oldAuditRowsRemaining" = 0
     WHERE "id" = item."id";
    PERFORM "erasure_private"."remember"(org, 'LEAD', item."leadId");
    DELETE FROM "erasure_private"."ticket" WHERE "txid" = txid_current();
    RETURN jsonb_build_object('erased', true, 'leadId', item."leadId", 'summary', done -> 'summary');

  ELSIF p_case = 'OFFICE_COPY' THEN
    -- Owner decision 242/3. p_id is the OfficeDataExport. Its file goes the night its period ends;
    -- the row stays and says the copy was taken and deleted. Nothing is approved and nothing waits:
    -- the office chose the period itself when it asked for the copy.
    SELECT * INTO paper FROM "OfficeDataExport" x WHERE x."id" = p_id AND x."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    IF paper."fileDeletedAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF paper."availableUntil" >= "today_in_jordan"() THEN RETURN jsonb_build_object('refused', 'NOT_DUE'); END IF;
    PERFORM "erasure_private"."empty_files"(ARRAY(SELECT p."documentId" FROM "OfficeDataExportPart" p WHERE p."exportId" = paper."id"));
    INSERT INTO "erasure_private"."ticket" VALUES (txid_current(), 'OfficeDataExport', paper."id") ON CONFLICT DO NOTHING;
    UPDATE "OfficeDataExport" SET "fileDeletedAt" = (now() AT TIME ZONE 'UTC') WHERE "id" = paper."id";
    DELETE FROM "erasure_private"."ticket" WHERE "txid" = txid_current();
    RETURN jsonb_build_object('erased', true, 'exportId', paper."id");
  END IF;
  RETURN jsonb_build_object('refused', 'UNKNOWN_CASE');
END $$;

CREATE OR REPLACE FUNCTION "erasure_private"."apply_again"(p_org text, p_kind text, p_record text) RETURNS boolean
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM set_config('app.current_org_id', p_org, true);
  IF p_kind = 'CUSTOMER' THEN
    IF NOT EXISTS (SELECT 1 FROM "Customer" c WHERE c."id" = p_record AND c."organizationId" = p_org AND c."identityErasedAt" IS NULL) THEN
      RETURN false;
    END IF;
    PERFORM "erasure_private"."overwrite_customer"(p_org, p_record);
    -- The copy may be older than the erasure and newer than its approval: his line is settled here, or
    -- the batch could never be closed.
    INSERT INTO "erasure_private"."ticket"
      SELECT txid_current(), 'DisposalBatchItem', i."id" FROM "DisposalBatchItem" i
       WHERE i."customerId" = p_record AND i."executedAt" IS NULL AND i."cancelledAt" IS NULL
      ON CONFLICT DO NOTHING;
    UPDATE "DisposalBatchItem" SET "executedAt" = (now() AT TIME ZONE 'UTC'), "executedSummary" = '{"appliedAgain": true}'
     WHERE "customerId" = p_record AND "executedAt" IS NULL AND "cancelledAt" IS NULL;
  ELSIF p_kind = 'LEAD' THEN
    IF NOT EXISTS (SELECT 1 FROM "Lead" l WHERE l."id" = p_record AND l."organizationId" = p_org AND l."identityErasedAt" IS NULL) THEN
      RETURN false;
    END IF;
    PERFORM "erasure_private"."overwrite_lead"(p_org, p_record);
    INSERT INTO "erasure_private"."ticket"
      SELECT txid_current(), 'DisposalBatchItem', i."id" FROM "DisposalBatchItem" i
       WHERE i."leadId" = p_record AND i."executedAt" IS NULL AND i."cancelledAt" IS NULL
      ON CONFLICT DO NOTHING;
    UPDATE "DisposalBatchItem" SET "executedAt" = (now() AT TIME ZONE 'UTC'), "executedSummary" = '{"appliedAgain": true}'
     WHERE "leadId" = p_record AND "executedAt" IS NULL AND "cancelledAt" IS NULL;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM "Document" d JOIN "DocumentContent" b ON b."documentId" = d."id"
                    WHERE d."id" = p_record AND d."organizationId" = p_org AND b."erasedAt" IS NULL) THEN
      RETURN false;
    END IF;
    PERFORM "erasure_private"."empty_files"(ARRAY[p_record]);
    PERFORM "erasure_private"."overwrite"('Document', ARRAY[p_record]);
  END IF;
  PERFORM "erasure_private"."remember"(p_org, p_kind, p_record);
  DELETE FROM "erasure_private"."ticket" WHERE "txid" = txid_current();
  RETURN true;
END $$;

-- The api's role holds nothing inside the schema, whatever the default grants say.
REVOKE ALL ON ALL TABLES IN SCHEMA "erasure_private" FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA "erasure_private" FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ibms_app') THEN
    REVOKE ALL ON SCHEMA "erasure_private" FROM "ibms_app";
    REVOKE ALL ON ALL TABLES IN SCHEMA "erasure_private" FROM "ibms_app";
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA "erasure_private" FROM "ibms_app";
  END IF;
END $$;
