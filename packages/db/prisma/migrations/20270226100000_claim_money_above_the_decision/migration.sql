-- ط٢٣٥ (owner decision 253) — money of a claim above what the insurer decided stops for a second person, who sees both
-- figures and writes why. Until he does, nothing of it is written: no voucher, no movement, no part.

CREATE TABLE "ClaimMoneyAboveDecision" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "claimId" TEXT NOT NULL,
    "throughOffice" BOOLEAN NOT NULL,
    "amount" DECIMAL(18,3) NOT NULL,
    "movedOn" DATE NOT NULL,
    "means" TEXT,
    "meansParty" TEXT,
    "reference" TEXT,
    "decidedAmount" DECIMAL(18,3) NOT NULL,
    "cameBefore" DECIMAL(18,3) NOT NULL,
    "requestedByUserId" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decision" "DebtClosureDecision",
    "decisionReason" TEXT,
    "decidedByUserId" TEXT,
    "decidedAt" TIMESTAMP(3),
    "combinedDutyActId" TEXT,

    CONSTRAINT "ClaimMoneyAboveDecision_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ClaimMoneyAboveDecision_organizationId_requestedAt_idx" ON "ClaimMoneyAboveDecision"("organizationId", "requestedAt" DESC);
CREATE INDEX "ClaimMoneyAboveDecision_claimId_idx" ON "ClaimMoneyAboveDecision"("claimId");
CREATE INDEX "ClaimMoneyAboveDecision_combinedDutyActId_idx" ON "ClaimMoneyAboveDecision"("combinedDutyActId");
ALTER TABLE "ClaimMoneyAboveDecision" ADD CONSTRAINT "ClaimMoneyAboveDecision_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClaimMoneyAboveDecision" ADD CONSTRAINT "ClaimMoneyAboveDecision_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClaimMoneyAboveDecision" ADD CONSTRAINT "ClaimMoneyAboveDecision_combinedDutyActId_fkey" FOREIGN KEY ("combinedDutyActId") REFERENCES "CombinedDutyAct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClaimMoneyAboveDecision" ADD CONSTRAINT "ClaimMoneyAboveDecision_is_above"
  CHECK ("amount" > 0 AND "cameBefore" >= 0 AND "cameBefore" + "amount" > "decidedAmount");
ALTER TABLE "ClaimMoneyAboveDecision" ADD CONSTRAINT "ClaimMoneyAboveDecision_means_of_its_way"
  CHECK ("throughOffice" = ("means" IS NOT NULL));
-- ⛔ Either answer says why.
ALTER TABLE "ClaimMoneyAboveDecision" ADD CONSTRAINT "ClaimMoneyAboveDecision_decided_whole"
  CHECK ((("decision" IS NULL) = ("decidedByUserId" IS NULL)) AND (("decision" IS NULL) = ("decidedAt" IS NULL))
     AND ("decision" IS NULL OR ("decisionReason" IS NOT NULL AND length(btrim("decisionReason")) >= 10)));
-- The twenty-fourth maker/checker pair.
ALTER TABLE "ClaimMoneyAboveDecision" ADD CONSTRAINT "ClaimMoneyAboveDecision_maker_checker_distinct"
  CHECK ("decidedByUserId" IS NULL OR "decidedByUserId" <> "requestedByUserId" OR "combinedDutyActId" IS NOT NULL);
CREATE UNIQUE INDEX "ClaimMoneyAboveDecision_one_open_per_claim" ON "ClaimMoneyAboveDecision"("claimId") WHERE "decision" IS NULL;

ALTER TABLE "ClaimMoneyAboveDecision" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClaimMoneyAboveDecision" FORCE ROW LEVEL SECURITY;
CREATE POLICY "ClaimMoneyAboveDecision_tenant_isolation" ON "ClaimMoneyAboveDecision"
  USING ("organizationId" = current_setting('app.current_org_id', true)) WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));

CREATE FUNCTION claim_money_above_decision_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    -- Module 11 (owner decision 240/4): the one erasure, and nothing else, may pass.
    IF "erasure_permits"(TG_TABLE_NAME, to_jsonb(OLD), to_jsonb(NEW)) THEN RETURN NEW; END IF;
    IF OLD."decision" IS NULL AND NEW."decision" IS NOT NULL
       AND to_jsonb(NEW) - 'decision' - 'decisionReason' - 'decidedByUserId' - 'decidedAt' - 'combinedDutyActId'
         = to_jsonb(OLD) - 'decision' - 'decisionReason' - 'decidedByUserId' - 'decidedAt' - 'combinedDutyActId' THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'money above the decision of a claim is answered once, and never changed or deleted' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "ClaimMoneyAboveDecision_is_kept" BEFORE UPDATE OR DELETE ON "ClaimMoneyAboveDecision"
  FOR EACH ROW EXECUTE FUNCTION claim_money_above_decision_is_kept();

INSERT INTO "erasure_private"."reach" ("step", "tbl", "fk", "parent")
SELECT MAX("step") + 1, 'ClaimMoneyAboveDecision', 'claimId', 'Claim' FROM "erasure_private"."reach";
INSERT INTO "erasure_private"."identity_column" ("tbl", "col", "mode") VALUES
  ('ClaimMoneyAboveDecision', 'decisionReason', 'TEXT'), ('ClaimMoneyAboveDecision', 'meansParty', 'NULL');
