-- Owner decision 213/2 (closing stage, item 19) — the policies in force of the import file become policies, once a
-- second person has seen them. ⛔ No invoice and no commission for what the office collected before.

-- What was asked of the second person: every row of one file that was ready on that day.
CREATE TABLE "BroughtInPolicyRequest" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "batchId" TEXT NOT NULL,
    "policies" INTEGER NOT NULL,
    "requestedByUserId" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decision" "DebtClosureDecision",
    "decisionReason" TEXT,
    "decidedByUserId" TEXT,
    "decidedAt" TIMESTAMP(3),
    "combinedDutyActId" TEXT,

    CONSTRAINT "BroughtInPolicyRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "BroughtInPolicyRequest_organizationId_requestedAt_idx" ON "BroughtInPolicyRequest"("organizationId", "requestedAt" DESC);
CREATE INDEX "BroughtInPolicyRequest_batchId_idx" ON "BroughtInPolicyRequest"("batchId");
CREATE INDEX "BroughtInPolicyRequest_combinedDutyActId_idx" ON "BroughtInPolicyRequest"("combinedDutyActId");
ALTER TABLE "BroughtInPolicyRequest" ADD CONSTRAINT "BroughtInPolicyRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BroughtInPolicyRequest" ADD CONSTRAINT "BroughtInPolicyRequest_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "LegacyImportBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BroughtInPolicyRequest" ADD CONSTRAINT "BroughtInPolicyRequest_combinedDutyActId_fkey" FOREIGN KEY ("combinedDutyActId") REFERENCES "CombinedDutyAct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BroughtInPolicyRequest" ADD CONSTRAINT "BroughtInPolicyRequest_has_policies" CHECK ("policies" > 0);
-- A refusal says why.
ALTER TABLE "BroughtInPolicyRequest" ADD CONSTRAINT "BroughtInPolicyRequest_decided_whole"
  CHECK ((("decision" IS NULL) = ("decidedByUserId" IS NULL)) AND (("decision" IS NULL) = ("decidedAt" IS NULL))
     AND ("decision" IS DISTINCT FROM 'REFUSED' OR ("decisionReason" IS NOT NULL AND length(btrim("decisionReason")) >= 10)));
-- The twenty-fifth maker/checker pair.
ALTER TABLE "BroughtInPolicyRequest" ADD CONSTRAINT "BroughtInPolicyRequest_maker_checker_distinct"
  CHECK ("decidedByUserId" IS NULL OR "decidedByUserId" <> "requestedByUserId" OR "combinedDutyActId" IS NOT NULL);
CREATE UNIQUE INDEX "BroughtInPolicyRequest_one_open_per_file" ON "BroughtInPolicyRequest"("batchId") WHERE "decision" IS NULL;

-- One row of the sheet that was right, before it is a policy and after.
CREATE TABLE "BroughtInPolicy" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "batchId" TEXT NOT NULL,
    "lineNumber" INTEGER NOT NULL,
    "policyNumber" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "insurerId" TEXT NOT NULL,
    "insuranceLineId" TEXT,
    "officeInsuranceLineId" TEXT,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "premium" DECIMAL(18,3) NOT NULL,
    "readByUserId" TEXT NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "requestId" TEXT,
    "leftOutAt" TIMESTAMP(3),
    "leftOutByUserId" TEXT,
    "policyId" TEXT,

    CONSTRAINT "BroughtInPolicy_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BroughtInPolicy_policyId_key" ON "BroughtInPolicy"("policyId");
CREATE INDEX "BroughtInPolicy_organizationId_idx" ON "BroughtInPolicy"("organizationId");
CREATE INDEX "BroughtInPolicy_batchId_idx" ON "BroughtInPolicy"("batchId");
CREATE INDEX "BroughtInPolicy_customerId_idx" ON "BroughtInPolicy"("customerId");
CREATE INDEX "BroughtInPolicy_insurerId_idx" ON "BroughtInPolicy"("insurerId");
CREATE INDEX "BroughtInPolicy_insuranceLineId_idx" ON "BroughtInPolicy"("insuranceLineId");
CREATE INDEX "BroughtInPolicy_officeInsuranceLineId_idx" ON "BroughtInPolicy"("officeInsuranceLineId");
CREATE INDEX "BroughtInPolicy_requestId_idx" ON "BroughtInPolicy"("requestId");
ALTER TABLE "BroughtInPolicy" ADD CONSTRAINT "BroughtInPolicy_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BroughtInPolicy" ADD CONSTRAINT "BroughtInPolicy_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "LegacyImportBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BroughtInPolicy" ADD CONSTRAINT "BroughtInPolicy_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BroughtInPolicy" ADD CONSTRAINT "BroughtInPolicy_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BroughtInPolicy" ADD CONSTRAINT "BroughtInPolicy_insuranceLineId_fkey" FOREIGN KEY ("insuranceLineId") REFERENCES "InsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BroughtInPolicy" ADD CONSTRAINT "BroughtInPolicy_officeInsuranceLineId_fkey" FOREIGN KEY ("officeInsuranceLineId") REFERENCES "OfficeInsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BroughtInPolicy" ADD CONSTRAINT "BroughtInPolicy_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "BroughtInPolicyRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BroughtInPolicy" ADD CONSTRAINT "BroughtInPolicy_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "Policy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BroughtInPolicy" ADD CONSTRAINT "BroughtInPolicy_is_whole"
  CHECK ("premium" > 0 AND "endsOn" > "startsOn" AND btrim("policyNumber") <> ''
     AND (("insuranceLineId" IS NULL) <> ("officeInsuranceLineId" IS NULL)));
ALTER TABLE "BroughtInPolicy" ADD CONSTRAINT "BroughtInPolicy_left_out_or_created"
  CHECK ((("leftOutAt" IS NULL) = ("leftOutByUserId" IS NULL)) AND ("leftOutAt" IS NULL OR "policyId" IS NULL)
     AND ("policyId" IS NULL OR "requestId" IS NOT NULL));
-- One number waits once, whichever file brought it.
CREATE UNIQUE INDEX "BroughtInPolicy_one_waiting_per_number" ON "BroughtInPolicy"("organizationId", "policyNumber")
  WHERE "policyId" IS NULL AND "leftOutAt" IS NULL;

ALTER TABLE "BroughtInPolicyRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BroughtInPolicyRequest" FORCE ROW LEVEL SECURITY;
CREATE POLICY "BroughtInPolicyRequest_tenant_isolation" ON "BroughtInPolicyRequest"
  USING ("organizationId" = current_setting('app.current_org_id', true)) WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "BroughtInPolicy" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BroughtInPolicy" FORCE ROW LEVEL SECURITY;
CREATE POLICY "BroughtInPolicy_tenant_isolation" ON "BroughtInPolicy"
  USING ("organizationId" = current_setting('app.current_org_id', true)) WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));

CREATE FUNCTION brought_in_policy_request_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."decision" IS NULL AND NEW."decision" IS NOT NULL
     AND to_jsonb(NEW) - 'decision' - 'decisionReason' - 'decidedByUserId' - 'decidedAt' - 'combinedDutyActId'
       = to_jsonb(OLD) - 'decision' - 'decisionReason' - 'decidedByUserId' - 'decidedAt' - 'combinedDutyActId' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'a request to bring policies in is answered once, and never changed or deleted' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "BroughtInPolicyRequest_is_kept" BEFORE UPDATE OR DELETE ON "BroughtInPolicyRequest"
  FOR EACH ROW EXECUTE FUNCTION brought_in_policy_request_is_kept();

-- ⛔ What the second person read is what becomes a policy: a row is asked for, left out or created, and never rewritten.
CREATE FUNCTION brought_in_policy_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE answered "DebtClosureDecision"; file TEXT;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF to_jsonb(NEW) - 'requestId' - 'leftOutAt' - 'leftOutByUserId' - 'policyId'
       <> to_jsonb(OLD) - 'requestId' - 'leftOutAt' - 'leftOutByUserId' - 'policyId'
       OR OLD."policyId" IS NOT NULL OR OLD."leftOutAt" IS NOT NULL THEN
      RAISE EXCEPTION 'a policy read from a file is not rewritten' USING ERRCODE = 'check_violation';
    END IF;
    IF OLD."requestId" IS NOT NULL THEN
      SELECT "decision" INTO answered FROM "BroughtInPolicyRequest" WHERE "id" = OLD."requestId";
      IF NEW."policyId" IS NOT NULL AND (answered IS DISTINCT FROM 'APPROVED' OR NEW."requestId" <> OLD."requestId") THEN
        RAISE EXCEPTION 'a policy is brought in after a second person approved it' USING ERRCODE = 'check_violation';
      END IF;
      IF NEW."policyId" IS NULL AND answered IS DISTINCT FROM 'REFUSED' THEN
        RAISE EXCEPTION 'this policy waits for the second person' USING ERRCODE = 'check_violation';
      END IF;
    ELSIF NEW."policyId" IS NOT NULL THEN
      RAISE EXCEPTION 'a policy is brought in after a second person approved it' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW."requestId" IS DISTINCT FROM OLD."requestId" THEN
      SELECT "batchId", "decision" INTO file, answered FROM "BroughtInPolicyRequest" WHERE "id" = NEW."requestId";
      IF file IS DISTINCT FROM NEW."batchId" OR answered IS NOT NULL THEN
        RAISE EXCEPTION 'a row is asked for with its own file, before the answer' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'a policy read from a file is not deleted' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "BroughtInPolicy_is_kept" BEFORE UPDATE OR DELETE ON "BroughtInPolicy"
  FOR EACH ROW EXECUTE FUNCTION brought_in_policy_is_kept();

-- Every other policy comes from an opportunity; one of these comes from the file.
ALTER TABLE "Policy" ALTER COLUMN "opportunityId" DROP NOT NULL;
ALTER TABLE "Policy" ADD CONSTRAINT "Policy_has_an_opportunity_or_was_brought_in"
  CHECK (("opportunityId" IS NULL) = ("source" = 'BROUGHT_IN'));
CREATE FUNCTION policy_brought_in_was_approved() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "BroughtInPolicy" b JOIN "BroughtInPolicyRequest" r ON r."id" = b."requestId"
                  WHERE b."policyId" = NEW."id" AND r."decision" = 'APPROVED'
                    AND b."customerId" = NEW."customerId" AND b."insurerId" = NEW."insurerId"
                    AND b."policyNumber" = NEW."policyNumber" AND b."premium" = NEW."issuedPremium"
                    AND b."startsOn" = NEW."inceptionDate"::date AND b."endsOn" = NEW."expiryDate"::date) THEN
    RAISE EXCEPTION 'a policy is brought in as a second person approved it' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "Policy_brought_in_was_approved" AFTER INSERT ON "Policy"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW."source" = 'BROUGHT_IN')
  EXECUTE FUNCTION policy_brought_in_was_approved();

-- ⛔ Its own premium was billed before the system. What a later change adds is billed like any other.
CREATE FUNCTION invoice_not_of_a_policy_brought_in() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."policyId" IS NOT NULL AND NEW."endorsementId" IS NULL
     AND EXISTS (SELECT 1 FROM "Policy" WHERE "id" = NEW."policyId" AND "source" = 'BROUGHT_IN') THEN
    RAISE EXCEPTION 'the premium of a policy brought in was billed before the system' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Invoice_not_of_a_policy_brought_in" BEFORE INSERT ON "Invoice"
  FOR EACH ROW EXECUTE FUNCTION invoice_not_of_a_policy_brought_in();
