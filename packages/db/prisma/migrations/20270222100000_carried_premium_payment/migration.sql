-- OWNER DECISION 252/8 — the office pays the insurer a premium it carried (art. 19/أ/٣, declared when it was carried):
-- out of its own money, never the trust account, by two people, on a numbered paper.

ALTER TABLE "UnpaidPremiumCarriedByOffice" ADD COLUMN "paidToInsurer" DECIMAL(18,3) NOT NULL DEFAULT 0;
-- A premium the insurer took off the commission is with it already, so nothing of that one is ever paid.
ALTER TABLE "UnpaidPremiumCarriedByOffice" ADD CONSTRAINT "UnpaidPremiumCarriedByOffice_paid_is_its_own"
  CHECK ("paidToInsurer" >= 0 AND ("paidToInsurer" = 0 OR "way" = 'OFFICE_DEBT'));

CREATE TABLE "CarriedPremiumPayment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "carriedId" TEXT NOT NULL,
    "amount" DECIMAL(18,3) NOT NULL,
    "reason" TEXT NOT NULL,
    "requestedByUserId" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decision" "DebtClosureDecision",
    "decisionReason" TEXT,
    "decidedByUserId" TEXT,
    "decidedAt" TIMESTAMP(3),
    "combinedDutyActId" TEXT,
    "voucherId" TEXT,

    CONSTRAINT "CarriedPremiumPayment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CarriedPremiumPayment_voucherId_key" ON "CarriedPremiumPayment"("voucherId");
CREATE INDEX "CarriedPremiumPayment_organizationId_requestedAt_idx" ON "CarriedPremiumPayment"("organizationId", "requestedAt" DESC);
CREATE INDEX "CarriedPremiumPayment_carriedId_idx" ON "CarriedPremiumPayment"("carriedId");
CREATE INDEX "CarriedPremiumPayment_combinedDutyActId_idx" ON "CarriedPremiumPayment"("combinedDutyActId");
ALTER TABLE "CarriedPremiumPayment" ADD CONSTRAINT "CarriedPremiumPayment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CarriedPremiumPayment" ADD CONSTRAINT "CarriedPremiumPayment_carriedId_fkey" FOREIGN KEY ("carriedId") REFERENCES "UnpaidPremiumCarriedByOffice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CarriedPremiumPayment" ADD CONSTRAINT "CarriedPremiumPayment_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "Voucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CarriedPremiumPayment" ADD CONSTRAINT "CarriedPremiumPayment_combinedDutyActId_fkey" FOREIGN KEY ("combinedDutyActId") REFERENCES "CombinedDutyAct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CarriedPremiumPayment" ADD CONSTRAINT "CarriedPremiumPayment_amount_is_positive" CHECK ("amount" > 0);
ALTER TABLE "CarriedPremiumPayment" ADD CONSTRAINT "CarriedPremiumPayment_reason_is_said" CHECK (length(btrim("reason")) >= 10);
ALTER TABLE "CarriedPremiumPayment" ADD CONSTRAINT "CarriedPremiumPayment_decided_whole"
  CHECK ((("decision" IS NULL) = ("decidedByUserId" IS NULL)) AND (("decision" IS NULL) = ("decidedAt" IS NULL))
     AND ("decision" IS DISTINCT FROM 'REFUSED' OR ("decisionReason" IS NOT NULL AND length(btrim("decisionReason")) >= 10)));
-- ⛔ No money leaves before two people said so.
ALTER TABLE "CarriedPremiumPayment" ADD CONSTRAINT "CarriedPremiumPayment_paid_after_approval"
  CHECK ("voucherId" IS NULL OR ("decision" IS NOT NULL AND "decision" = 'APPROVED'));
-- The twenty-third maker/checker pair.
ALTER TABLE "CarriedPremiumPayment" ADD CONSTRAINT "CarriedPremiumPayment_maker_checker_distinct"
  CHECK ("decidedByUserId" IS NULL OR "decidedByUserId" <> "requestedByUserId" OR "combinedDutyActId" IS NOT NULL);
-- One request at a time of one premium, from the asking to the payment.
CREATE UNIQUE INDEX "CarriedPremiumPayment_one_open_per_premium" ON "CarriedPremiumPayment"("carriedId")
  WHERE "voucherId" IS NULL AND "decision" IS DISTINCT FROM 'REFUSED';

ALTER TABLE "CarriedPremiumPayment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CarriedPremiumPayment" FORCE ROW LEVEL SECURITY;
CREATE POLICY "CarriedPremiumPayment_tenant_isolation" ON "CarriedPremiumPayment"
  USING ("organizationId" = current_setting('app.current_org_id', true)) WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));

CREATE FUNCTION carried_premium_payment_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Module 11 (owner decision 240/4): the one erasure, and nothing else, may pass.
  IF TG_OP = 'UPDATE' THEN
    IF "erasure_permits"(TG_TABLE_NAME, to_jsonb(OLD), to_jsonb(NEW)) THEN RETURN NEW; END IF;
    IF OLD."decision" IS NULL AND NEW."decision" IS NOT NULL AND NEW."voucherId" IS NULL
       AND to_jsonb(NEW) - 'decision' - 'decisionReason' - 'decidedByUserId' - 'decidedAt' - 'combinedDutyActId'
         = to_jsonb(OLD) - 'decision' - 'decisionReason' - 'decidedByUserId' - 'decidedAt' - 'combinedDutyActId' THEN
      RETURN NEW;
    END IF;
    IF OLD."voucherId" IS NULL AND NEW."voucherId" IS NOT NULL
       AND to_jsonb(NEW) - 'voucherId' = to_jsonb(OLD) - 'voucherId' THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'a request to pay a carried premium is answered once, paid once, and never changed or deleted' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "CarriedPremiumPayment_is_kept" BEFORE UPDATE OR DELETE ON "CarriedPremiumPayment"
  FOR EACH ROW EXECUTE FUNCTION carried_premium_payment_is_kept();

-- 🔴 What the office paid of it is what its own papers say, never a figure typed beside them: the remittances of this
-- instalment that no receipt stands behind. Asked when the transaction ends.
CREATE FUNCTION carried_premium_paid_is_its_papers() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE said NUMERIC; went NUMERIC;
BEGIN
  SELECT "paidToInsurer" INTO said FROM "UnpaidPremiumCarriedByOffice" WHERE "instalmentId" = NEW."instalmentId";
  SELECT COALESCE(SUM("amount"), 0) INTO went FROM "Remittance" WHERE "instalmentId" = NEW."instalmentId" AND "receiptId" IS NULL;
  IF COALESCE(said, 0) <> went THEN
    RAISE EXCEPTION 'the office paid % of this premium out of its own money, and its papers say %', COALESCE(said, 0), went USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "UnpaidPremiumCarriedByOffice_paid_is_its_papers" AFTER INSERT OR UPDATE ON "UnpaidPremiumCarriedByOffice"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION carried_premium_paid_is_its_papers();
CREATE CONSTRAINT TRIGGER "Remittance_from_the_office_is_counted" AFTER INSERT ON "Remittance"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW."receiptId" IS NULL) EXECUTE FUNCTION carried_premium_paid_is_its_papers();

-- ════════ What goes with the customer when he is erased (module 11, owner decision 239): the two reasons a person typed ════
INSERT INTO "erasure_private"."reach" ("step", "tbl", "fk", "parent")
SELECT MAX("step") + 1, 'UnpaidPremiumCarriedByOffice', 'instalmentId', 'InvoiceInstalment' FROM "erasure_private"."reach";
INSERT INTO "erasure_private"."reach" ("step", "tbl", "fk", "parent")
SELECT MAX("step") + 1, 'CarriedPremiumPayment', 'carriedId', 'UnpaidPremiumCarriedByOffice' FROM "erasure_private"."reach";
INSERT INTO "erasure_private"."identity_column" ("tbl", "col", "mode") VALUES
  ('CarriedPremiumPayment', 'reason', 'TEXT'), ('CarriedPremiumPayment', 'decisionReason', 'TEXT');
