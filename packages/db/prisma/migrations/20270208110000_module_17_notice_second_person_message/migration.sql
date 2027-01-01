-- MODULE 17, LEFT FROM MODULE 19 PART 2 (OWNER DECISION 247/1, 247/3 AND 247/5).
--
--   1. the company begins a cancellation or a change from its portal. It lands as a notice: nothing of the
--      office changes until an employee records it, and what he records is the company's own figures.
--   3. every message to a customer is written «being sent» before it leaves, so one whose result was never
--      written is asked about before it is sent again.
--   5. a second person at the company confirms an endorsement or a cancellation, where it chose so.
--
-- ⛔ NO EXISTING POLICY IS WIDENED. One two-party table more, by the pattern of module 19, and two tenant
-- tables under the one policy every tenant table has.

CREATE TYPE "GateCompanyNoticeState" AS ENUM ('SENT', 'RECORDED', 'DECLINED');
CREATE TYPE "CompanyChangeDraftState" AS ENUM ('WAITING', 'SENT', 'RETURNED');
CREATE TYPE "CustomerMessageState" AS ENUM ('SENDING', 'SENT', 'FAILED');
ALTER TYPE "GateDocumentPurpose" ADD VALUE 'COMPANY_NOTICE';
ALTER TABLE "Endorsement" ADD COLUMN "gateCompanyNoticeId" TEXT;
ALTER TABLE "GateChange" ADD COLUMN "gateCompanyNoticeId" TEXT;
ALTER TABLE "GateDocument" ADD COLUMN "gateCompanyNoticeId" TEXT;
ALTER TABLE "Organization" ADD COLUMN "changeApprovalMode" "DutySegregationMode" NOT NULL DEFAULT 'COMBINED',
ADD COLUMN "changeApprovalModeDeclaredAt" TIMESTAMP(3),
ADD COLUMN "changeApprovalModeDeclaredByUserId" TEXT;
CREATE TABLE "GateCompanyNotice" (
    "id" TEXT NOT NULL,
    "officeOrganizationId" TEXT NOT NULL,
    "companyOrganizationId" TEXT NOT NULL,
    "gateRequestId" TEXT NOT NULL,
    "gatePolicyId" TEXT NOT NULL,
    "isCancellation" BOOLEAN NOT NULL,
    "direction" "EndorsementType" NOT NULL,
    "changeType" TEXT NOT NULL,
    "basis" TEXT,
    "effectiveFrom" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "endorsementNumber" TEXT,
    "premium" DECIMAL(18,3) NOT NULL,
    "taxes" DECIMAL(18,3) NOT NULL,
    "fees" DECIMAL(18,3) NOT NULL,
    "total" DECIMAL(18,3) NOT NULL,
    "newCoverage" JSONB,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentByUserId" TEXT NOT NULL,
    "sentByName" TEXT,
    "state" "GateCompanyNoticeState" NOT NULL DEFAULT 'SENT',
    "answeredAt" TIMESTAMP(3),
    "answeredByName" TEXT,
    "declineReason" TEXT,

    CONSTRAINT "GateCompanyNotice_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "CompanyChangeDraft" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "gatePolicyId" TEXT NOT NULL,
    "gateChangeId" TEXT,
    "form" JSONB NOT NULL,
    "paperDocumentId" TEXT,
    "preparedByUserId" TEXT NOT NULL,
    "preparedByName" TEXT,
    "preparedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "state" "CompanyChangeDraftState" NOT NULL DEFAULT 'WAITING',
    "decidedAt" TIMESTAMP(3),
    "decidedByUserId" TEXT,
    "decidedByName" TEXT,
    "returnReason" TEXT,
    "returnSeenAt" TIMESTAMP(3),

    CONSTRAINT "CompanyChangeDraft_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "CustomerMessage" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "customerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "aboutEntityType" TEXT NOT NULL,
    "aboutEntityId" TEXT NOT NULL,
    "state" "CustomerMessageState" NOT NULL DEFAULT 'SENDING',
    "claimedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settledAt" TIMESTAMP(3),
    "answeredAt" TIMESTAMP(3),
    "sentByUserId" TEXT NOT NULL,
    "sentByNameShown" TEXT NOT NULL,

    CONSTRAINT "CustomerMessage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "GateCompanyNotice_gateRequestId_idx" ON "GateCompanyNotice"("gateRequestId");
CREATE INDEX "GateCompanyNotice_companyOrganizationId_state_idx" ON "GateCompanyNotice"("companyOrganizationId", "state");
CREATE INDEX "GateCompanyNotice_officeOrganizationId_state_idx" ON "GateCompanyNotice"("officeOrganizationId", "state");
CREATE INDEX "CompanyChangeDraft_organizationId_state_idx" ON "CompanyChangeDraft"("organizationId", "state");
CREATE INDEX "CompanyChangeDraft_gatePolicyId_idx" ON "CompanyChangeDraft"("gatePolicyId");
CREATE INDEX "CustomerMessage_organizationId_claimedAt_idx" ON "CustomerMessage"("organizationId", "claimedAt");
CREATE INDEX "CustomerMessage_customerId_idx" ON "CustomerMessage"("customerId");
CREATE INDEX "CustomerMessage_aboutEntityId_kind_idx" ON "CustomerMessage"("aboutEntityId", "kind");
CREATE UNIQUE INDEX "Endorsement_gateCompanyNoticeId_key" ON "Endorsement"("gateCompanyNoticeId");
CREATE UNIQUE INDEX "GateChange_gateCompanyNoticeId_key" ON "GateChange"("gateCompanyNoticeId");
ALTER TABLE "GateDocument" ADD CONSTRAINT "GateDocument_gateCompanyNoticeId_fkey" FOREIGN KEY ("gateCompanyNoticeId") REFERENCES "GateCompanyNotice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GateChange" ADD CONSTRAINT "GateChange_gateCompanyNoticeId_fkey" FOREIGN KEY ("gateCompanyNoticeId") REFERENCES "GateCompanyNotice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GateCompanyNotice" ADD CONSTRAINT "GateCompanyNotice_gateRequestId_fkey" FOREIGN KEY ("gateRequestId") REFERENCES "GateRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GateCompanyNotice" ADD CONSTRAINT "GateCompanyNotice_gatePolicyId_fkey" FOREIGN KEY ("gatePolicyId") REFERENCES "GatePolicy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CompanyChangeDraft" ADD CONSTRAINT "CompanyChangeDraft_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerMessage" ADD CONSTRAINT "CustomerMessage_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerMessage" ADD CONSTRAINT "CustomerMessage_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 1. THE COMPANY'S NOTICE
-- ─────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE "GateCompanyNotice"
  ADD CONSTRAINT "GateCompanyNotice_adds_up"
  CHECK ("premium" >= 0 AND "taxes" >= 0 AND "fees" >= 0 AND "total" = "premium" + "taxes" + "fees"),
  ADD CONSTRAINT "GateCompanyNotice_says_why" CHECK (char_length(btrim("reason")) >= 10),
  ADD CONSTRAINT "GateCompanyNotice_cancellation_is_one"
  CHECK ("isCancellation" = ("changeType" = 'cancellation') AND "isCancellation" = ("basis" IS NOT NULL)
         AND (NOT "isCancellation" OR ("direction" = 'NEGATIVE' AND "newCoverage" IS NULL))),
  ADD CONSTRAINT "GateCompanyNotice_answer_is_whole"
  CHECK (("state" = 'SENT' AND "answeredAt" IS NULL AND "declineReason" IS NULL)
      OR ("state" = 'RECORDED' AND "answeredAt" IS NOT NULL AND "declineReason" IS NULL)
      OR ("state" = 'DECLINED' AND "answeredAt" IS NOT NULL AND char_length(btrim(COALESCE("declineReason", ''))) >= 10));
-- One cancellation of one policy waits at a time.
CREATE UNIQUE INDEX "GateCompanyNotice_one_waiting_cancellation" ON "GateCompanyNotice"("gateRequestId")
  WHERE "isCancellation" AND "state" = 'SENT';

ALTER TABLE "GateCompanyNotice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GateCompanyNotice" FORCE ROW LEVEL SECURITY;
CREATE POLICY "GateCompanyNotice_two_party_read" ON "GateCompanyNotice" FOR SELECT USING (
  ("companyOrganizationId" = "gate_current_org"())
  OR (("officeOrganizationId" = "gate_current_org"())
      AND EXISTS (SELECT 1 FROM "GateRequest" p WHERE p."id" = "GateCompanyNotice"."gateRequestId")));
CREATE POLICY "GateCompanyNotice_insert_by_company" ON "GateCompanyNotice" FOR INSERT
  WITH CHECK ("companyOrganizationId" = "gate_current_org"());
CREATE POLICY "GateCompanyNotice_update_by_office" ON "GateCompanyNotice" FOR UPDATE
  USING ("officeOrganizationId" = "gate_current_org"()) WITH CHECK ("officeOrganizationId" = "gate_current_org"());
CREATE TRIGGER "GateCompanyNotice_matches_request" BEFORE INSERT ON "GateCompanyNotice"
  FOR EACH ROW EXECUTE FUNCTION "gate_child_matches_its_request"();
CREATE TRIGGER "GateCompanyNotice_names_one_request" BEFORE INSERT ON "GateCompanyNotice"
  FOR EACH ROW EXECUTE FUNCTION "gate_names_one_request"();
CREATE TRIGGER "GateCompanyNotice_record" BEFORE UPDATE OR DELETE ON "GateCompanyNotice"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"(
    '{state,answeredAt,answeredByName,declineReason}', '{answeredAt,answeredByName,declineReason}');

-- It is about a policy the office holds, and it is born waiting; it is answered once.
CREATE FUNCTION "GateCompanyNotice_is_answered_once"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."state" <> 'SENT' THEN
      RAISE EXCEPTION 'GateCompanyNotice: the answer is the office''s' USING ERRCODE = 'restrict_violation';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM "GatePolicy" p WHERE p."id" = NEW."gatePolicyId"
                    AND p."acceptedAt" IS NOT NULL AND p."returnedAt" IS NULL
                    AND NEW."effectiveFrom" BETWEEN p."inceptionDate" AND p."expiryDate") THEN
      RAISE EXCEPTION 'GateCompanyNotice: the office does not hold this policy on that day' USING ERRCODE = 'restrict_violation';
    END IF;
  ELSIF OLD."state" <> 'SENT' THEN
    RAISE EXCEPTION 'GateCompanyNotice: it is answered once' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "GateCompanyNotice_is_answered_once" BEFORE INSERT OR UPDATE ON "GateCompanyNotice"
  FOR EACH ROW EXECUTE FUNCTION "GateCompanyNotice_is_answered_once"();

-- 🔴 A CHANGE THE OFFICE ASKS FOR IS BORN UNANSWERED. Until now nothing at the database said so: an office's
-- own session could have written a change already «confirmed by the company». The one that is born answered
-- is recorded from the company's notice, and carries its very figures, its day and its sender.
CREATE FUNCTION "GateChange_is_born_as_it_says"() RETURNS trigger AS $$
BEGIN
  IF NEW."gateCompanyNoticeId" IS NULL THEN
    IF NEW."state" <> 'SENT' OR NEW."answeredAt" IS NOT NULL OR NEW."landedAt" IS NOT NULL THEN
      RAISE EXCEPTION 'GateChange: the answer is the company''s' USING ERRCODE = 'restrict_violation';
    END IF;
  ELSIF NEW."state" <> 'CONFIRMED' OR NOT EXISTS (
      SELECT 1 FROM "GateCompanyNotice" n
       WHERE n."id" = NEW."gateCompanyNoticeId" AND n."gateRequestId" = NEW."gateRequestId" AND n."state" = 'SENT'
         AND (n."isCancellation", n."direction", n."changeType", n."effectiveFrom", n."premium", n."taxes", n."fees",
              n."total", n."reason", n."sentAt", n."sentByUserId")
             IS NOT DISTINCT FROM
             (NEW."isCancellation", NEW."direction", NEW."changeType", NEW."effectiveFrom", NEW."premium", NEW."taxes", NEW."fees",
              NEW."total", NEW."reason", NEW."answeredAt", NEW."answeredByUserId")) THEN
    RAISE EXCEPTION 'GateChange: it does not say what the company''s notice says' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "GateChange_is_born_as_it_says" BEFORE INSERT ON "GateChange"
  FOR EACH ROW EXECUTE FUNCTION "GateChange_is_born_as_it_says"();
-- The company may not have given its endorsement a number yet when it sends its notice.
ALTER TABLE "GateChange" DROP CONSTRAINT "GateChange_answer_is_whole";
ALTER TABLE "GateChange" ADD CONSTRAINT "GateChange_answer_is_whole" CHECK (
  ("state" = 'SENT' AND "answeredAt" IS NULL)
  OR ("state" = 'CONFIRMED' AND "answeredAt" IS NOT NULL
      AND ("gateCompanyNoticeId" IS NOT NULL OR btrim(COALESCE("endorsementNumber", '')) <> '')
      AND "premium" IS NOT NULL AND "taxes" IS NOT NULL AND "fees" IS NOT NULL
      AND "premium" >= 0 AND "taxes" >= 0 AND "fees" >= 0 AND "total" = "premium" + "taxes" + "fees")
  OR ("state" = 'REFUSED' AND "answeredAt" IS NOT NULL AND char_length(btrim(COALESCE("refusalReason", ''))) >= 10));

-- Three functions of module 19 learn the new table where they stand, so what another migration gave them stays.
DO $$
DECLARE
  spec text[];
  body text;
BEGIN
  FOREACH spec SLICE 1 IN ARRAY ARRAY[
    ARRAY['"gate_names_one_request"()',
          'ARRAY[''gateDocumentId'', ''GateDocument'']]',
          'ARRAY[''gateDocumentId'', ''GateDocument''],' || E'\n    ' || 'ARRAY[''gateCompanyNoticeId'', ''GateCompanyNotice'']]'],
    ARRAY['"GateDocument_side_is_the_sessions"()',
          'OR (NEW."purpose" = ''CHANGE_FILE'' AND NEW."gateChangeId" IS NULL)',
          'OR (NEW."purpose" = ''CHANGE_FILE'' AND NEW."gateChangeId" IS NULL)' || E'\n     '
          || 'OR (NEW."purpose"::text = ''COMPANY_NOTICE'' AND (NEW."uploadedBySide" <> ''COMPANY'' OR NEW."gateCompanyNoticeId" IS NULL))'],
    ARRAY['"erasure_private"."hide_gate_requests"(text,jsonb)',
          'UNION SELECT "id" FROM "GateRenewalNotice" WHERE "gateRequestId" = ANY (requests)',
          'UNION SELECT "id" FROM "GateRenewalNotice" WHERE "gateRequestId" = ANY (requests)' || E'\n    '
          || 'UNION SELECT "id" FROM "GateCompanyNotice" WHERE "gateRequestId" = ANY (requests)'],
    ARRAY['"blocked_customers_behind"(text[])',
          'UNION SELECT "gateRequestId" FROM "GateRenewalNotice" WHERE "id" = ANY (p_ids)',
          'UNION SELECT "gateRequestId" FROM "GateRenewalNotice" WHERE "id" = ANY (p_ids)' || E'\n    '
          || 'UNION SELECT "gateRequestId" FROM "GateCompanyNotice" WHERE "id" = ANY (p_ids)'],
    ARRAY['"blocked_customers_behind"(text[])',
          'UNION SELECT "customerId" FROM "PrivacyNoticeDelivery" WHERE "id" = ANY (p_ids)',
          'UNION SELECT "customerId" FROM "PrivacyNoticeDelivery" WHERE "id" = ANY (p_ids)' || E'\n    '
          || 'UNION SELECT "customerId" FROM "CustomerMessage" WHERE "id" = ANY (p_ids)']] LOOP
    body := pg_get_functiondef(spec[1]::regprocedure);
    IF (length(body) - length(replace(body, spec[2], ''))) <> length(spec[2]) THEN
      RAISE EXCEPTION 'module 17: % does not hold once: %', spec[1], spec[2];
    END IF;
    EXECUTE replace(body, spec[2], spec[3]);
  END LOOP;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 5. THE SECOND PERSON AT THE COMPANY
-- ─────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE "CompanyChangeDraft"
  -- 🔴 Whoever wrote it does not confirm it. He may take it back himself.
  ADD CONSTRAINT "CompanyChangeDraft_two_people" CHECK ("state" <> 'SENT' OR "decidedByUserId" <> "preparedByUserId"),
  ADD CONSTRAINT "CompanyChangeDraft_decision_is_whole"
  CHECK (("state" = 'WAITING') = ("decidedAt" IS NULL) AND ("decidedAt" IS NULL) = ("decidedByUserId" IS NULL)
         AND (("state" = 'RETURNED') = ("returnReason" IS NOT NULL))
         AND char_length(btrim(COALESCE("returnReason", '0123456789'))) >= 10);
CREATE UNIQUE INDEX "CompanyChangeDraft_one_waiting_answer" ON "CompanyChangeDraft"("gateChangeId")
  WHERE "gateChangeId" IS NOT NULL AND "state" = 'WAITING';
CREATE TRIGGER "CompanyChangeDraft_record" BEFORE UPDATE OR DELETE ON "CompanyChangeDraft"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"(
    '{state,decidedAt,decidedByUserId,decidedByName,returnReason,returnSeenAt,paperDocumentId}',
    '{decidedAt,decidedByUserId,decidedByName,returnReason,returnSeenAt}');
CREATE FUNCTION "CompanyChangeDraft_names_its_own"() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "GatePolicy" p WHERE p."id" = NEW."gatePolicyId" AND p."companyOrganizationId" = NEW."organizationId")
     OR (NEW."gateChangeId" IS NOT NULL AND NOT EXISTS (
           SELECT 1 FROM "GateChange" c WHERE c."id" = NEW."gateChangeId" AND c."companyOrganizationId" = NEW."organizationId")) THEN
    RAISE EXCEPTION 'CompanyChangeDraft: the row names a record of another company' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "CompanyChangeDraft_names_its_own" BEFORE INSERT ON "CompanyChangeDraft"
  FOR EACH ROW EXECUTE FUNCTION "CompanyChangeDraft_names_its_own"();

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 3. A MESSAGE IS WRITTEN BEFORE IT LEAVES
-- ─────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE "CustomerMessage"
  ADD CONSTRAINT "CustomerMessage_settled_when_answered" CHECK (("state" = 'SENDING') = ("settledAt" IS NULL));
-- 🔴 Two employees who press together send one message, and one that was cut off stands until somebody
-- was asked about it.
CREATE UNIQUE INDEX "CustomerMessage_one_on_its_way" ON "CustomerMessage"("organizationId", "kind", "aboutEntityId")
  WHERE "state" = 'SENDING' AND "answeredAt" IS NULL;
CREATE TRIGGER "CustomerMessage_record" BEFORE UPDATE OR DELETE ON "CustomerMessage"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"('{state,settledAt,answeredAt}', '{settledAt,answeredAt}');

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['CompanyChangeDraft', 'CustomerMessage'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING ("organizationId" = current_setting(''app.current_org_id'', true)) WITH CHECK ("organizationId" = current_setting(''app.current_org_id'', true))',
                   t || '_tenant_isolation', t);
  END LOOP;
END $$;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
   WHERE ns.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity AND c.relforcerowsecurity
     AND (c.relname LIKE 'Gate%' OR c.relname IN ('CompanyChangeDraft', 'CustomerMessage'));
  IF n <> 17 THEN RAISE EXCEPTION 'module 17: fifteen gate tables and two of its own under FORCED row security were expected and there are %', n; END IF;
  SELECT count(*) INTO n FROM pg_policies p WHERE p.tablename LIKE 'Gate%' AND p.cmd IN ('DELETE', 'ALL');
  IF n <> 0 THEN RAISE EXCEPTION 'module 17: a gate table has a policy that permits DELETE'; END IF;
END $$;
