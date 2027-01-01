-- MODULE 14, LEFT FROM MODULE 9 (owner decision 250).

-- ════════ (1) An endorsement that raised the premium has an invoice of its own ══════════════════════
ALTER TABLE "Invoice" ADD COLUMN "endorsementId" TEXT;
CREATE INDEX "Invoice_endorsementId_idx" ON "Invoice"("endorsementId");
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_endorsementId_fkey"
  FOREIGN KEY ("endorsementId") REFERENCES "Endorsement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_of_an_endorsement_names_it"
  CHECK (("invoiceType" = 'endorsement_adjustment') = ("endorsementId" IS NOT NULL));
CREATE UNIQUE INDEX "Invoice_one_per_endorsement" ON "Invoice"("endorsementId")
  WHERE "endorsementId" IS NOT NULL AND "status" <> 'CANCELLED';
CREATE FUNCTION invoice_is_of_its_own_endorsement() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE e RECORD;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'an invoice keeps the endorsement it was raised for' USING ERRCODE = 'check_violation';
  END IF;
  SELECT x."policyId", x."organizationId", x."premiumAdjustment", x."discardedAt" INTO e FROM "Endorsement" x WHERE x."id" = NEW."endorsementId";
  IF e."policyId" IS DISTINCT FROM NEW."policyId" OR e."organizationId" <> NEW."organizationId"
     OR e."premiumAdjustment" <= 0 OR e."premiumAdjustment" <> NEW."premiumAmount" OR e."discardedAt" IS NOT NULL THEN
    RAISE EXCEPTION 'the invoice of an endorsement is of its own policy and of the premium it added' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Invoice_is_of_its_own_endorsement" BEFORE INSERT ON "Invoice"
  FOR EACH ROW WHEN (NEW."endorsementId" IS NOT NULL) EXECUTE FUNCTION invoice_is_of_its_own_endorsement();
CREATE TRIGGER "Invoice_keeps_its_endorsement" BEFORE UPDATE ON "Invoice"
  FOR EACH ROW WHEN (OLD."endorsementId" IS DISTINCT FROM NEW."endorsementId") EXECUTE FUNCTION invoice_is_of_its_own_endorsement();

-- What of a policy's commission came with those invoices. Nothing has any today: no endorsement was invoiced.
ALTER TABLE "CommissionLedgerEntry"
  ADD COLUMN "increasesAmount" DECIMAL(18,3) NOT NULL DEFAULT 0,
  ADD COLUMN "increasesTax" DECIMAL(18,3) NOT NULL DEFAULT 0,
  ADD COLUMN "increasesPremium" DECIMAL(18,3) NOT NULL DEFAULT 0,
  -- What the increases came to when two people approved another figure: that figure is never written over.
  ADD COLUMN "increasesWhenApproved" DECIMAL(18,3) NOT NULL DEFAULT 0,
  -- And the endorsements they came from.
  ADD COLUMN "approvedOverEndorsementIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "CommissionLedgerEntry" ADD CONSTRAINT "CommissionLedgerEntry_increases_are_not_below_zero"
  CHECK ("increasesAmount" >= 0 AND "increasesTax" >= 0 AND "increasesPremium" >= 0);

-- ════════ (3) A settlement nothing was paid of may be withdrawn ══════════════════════════════════════
ALTER TABLE "CommissionSettlement" ADD COLUMN "withdrawnAt" TIMESTAMP(3), ADD COLUMN "withdrawnByUserId" TEXT,
  ADD COLUMN "withdrawReason" TEXT;
ALTER TABLE "CommissionSettlement" ADD CONSTRAINT "CommissionSettlement_withdrawn_by_a_person_with_a_reason"
  CHECK (("withdrawnAt" IS NULL AND "withdrawnByUserId" IS NULL AND "withdrawReason" IS NULL)
      OR ("withdrawnAt" IS NOT NULL AND "withdrawnByUserId" IS NOT NULL AND "closedAt" IS NULL
          AND "withdrawReason" IS NOT NULL AND length(btrim("withdrawReason")) >= 10));
ALTER TABLE "CommissionSettlementLine" ADD COLUMN "releasedAt" TIMESTAMP(3);
DROP INDEX "CommissionSettlementLine_movementId_key";
CREATE INDEX "CommissionSettlementLine_movementId_idx" ON "CommissionSettlementLine"("movementId");
CREATE UNIQUE INDEX "CommissionSettlementLine_movement_in_one_settlement" ON "CommissionSettlementLine"("movementId")
  WHERE "releasedAt" IS NULL;

CREATE OR REPLACE FUNCTION commission_settlement_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."closedAt" IS NULL AND NEW."closedAt" IS NOT NULL AND OLD."withdrawnAt" IS NULL
     AND to_jsonb(NEW) - 'closedAt' - 'closedByUserId' - 'closeReason' - 'differenceClosed'
       = to_jsonb(OLD) - 'closedAt' - 'closedByUserId' - 'closeReason' - 'differenceClosed' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD."closedAt" IS NULL AND OLD."withdrawnAt" IS NULL AND NEW."withdrawnAt" IS NOT NULL
     AND to_jsonb(NEW) - 'withdrawnAt' - 'withdrawnByUserId' - 'withdrawReason'
       = to_jsonb(OLD) - 'withdrawnAt' - 'withdrawnByUserId' - 'withdrawReason'
     AND NOT EXISTS (SELECT 1 FROM "CommissionReceipt" r WHERE r."settlementId" = OLD."id")
     AND NOT EXISTS (SELECT 1 FROM "CommissionTaxDocument" d WHERE d."settlementId" = OLD."id") THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'a commission settlement keeps its figures; it is closed once, or withdrawn while nothing was paid or invoiced of it, by a person, with a reason' USING ERRCODE = 'check_violation';
END $$;

CREATE FUNCTION commission_settlement_line_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."releasedAt" IS NULL AND NEW."releasedAt" IS NOT NULL
     AND to_jsonb(NEW) - 'releasedAt' = to_jsonb(OLD) - 'releasedAt'
     AND EXISTS (SELECT 1 FROM "CommissionSettlement" s WHERE s."id" = OLD."settlementId" AND s."withdrawnAt" IS NOT NULL) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'a line of a commission settlement is released only with its settlement, and never changed otherwise' USING ERRCODE = 'check_violation';
END $$;
DROP TRIGGER "CommissionSettlementLine_is_kept" ON "CommissionSettlementLine";
CREATE TRIGGER "CommissionSettlementLine_is_kept" BEFORE UPDATE OR DELETE ON "CommissionSettlementLine"
  FOR EACH ROW EXECUTE FUNCTION commission_settlement_line_is_kept();

-- Nothing is recorded on a withdrawn one, and a withdrawn one has no line left: both are asked when the transaction ends.
CREATE FUNCTION withdrawn_settlement_holds_nothing() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s TEXT := CASE WHEN TG_TABLE_NAME = 'CommissionSettlement' THEN to_jsonb(NEW)->>'id' ELSE to_jsonb(NEW)->>'settlementId' END;
BEGIN
  IF EXISTS (SELECT 1 FROM "CommissionSettlement" x WHERE x."id" = s AND x."withdrawnAt" IS NOT NULL)
     AND (EXISTS (SELECT 1 FROM "CommissionReceipt" r WHERE r."settlementId" = s)
       OR EXISTS (SELECT 1 FROM "CommissionTaxDocument" d WHERE d."settlementId" = s)
       OR EXISTS (SELECT 1 FROM "CommissionSettlementLine" l WHERE l."settlementId" = s AND l."releasedAt" IS NULL)) THEN
    RAISE EXCEPTION 'a withdrawn commission settlement holds no line, no payment and no tax document' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "CommissionSettlement_withdrawn_holds_nothing" AFTER UPDATE ON "CommissionSettlement"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION withdrawn_settlement_holds_nothing();
CREATE CONSTRAINT TRIGGER "CommissionReceipt_not_of_a_withdrawn_settlement" AFTER INSERT ON "CommissionReceipt"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION withdrawn_settlement_holds_nothing();
CREATE CONSTRAINT TRIGGER "CommissionTaxDocument_not_of_a_withdrawn_settlement" AFTER INSERT ON "CommissionTaxDocument"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION withdrawn_settlement_holds_nothing();

-- ════════ (4) A numbered paper is cancelled, never deleted ═══════════════════════════════════════════
ALTER TABLE "Voucher" ADD COLUMN "cancelledOn" DATE;
CREATE TABLE "VoucherCancellation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "voucherId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "requestedByUserId" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decision" "DebtClosureDecision",
    "decisionReason" TEXT,
    "decidedByUserId" TEXT,
    "decidedAt" TIMESTAMP(3),
    "combinedDutyActId" TEXT,

    CONSTRAINT "VoucherCancellation_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "VoucherCancellation_organizationId_requestedAt_idx" ON "VoucherCancellation"("organizationId", "requestedAt" DESC);
CREATE INDEX "VoucherCancellation_voucherId_idx" ON "VoucherCancellation"("voucherId");
CREATE INDEX "VoucherCancellation_combinedDutyActId_idx" ON "VoucherCancellation"("combinedDutyActId");
ALTER TABLE "VoucherCancellation" ADD CONSTRAINT "VoucherCancellation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "VoucherCancellation" ADD CONSTRAINT "VoucherCancellation_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "Voucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "VoucherCancellation" ADD CONSTRAINT "VoucherCancellation_combinedDutyActId_fkey" FOREIGN KEY ("combinedDutyActId") REFERENCES "CombinedDutyAct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "VoucherCancellation" ADD CONSTRAINT "VoucherCancellation_reason_said" CHECK (length(btrim("reason")) >= 10);
ALTER TABLE "VoucherCancellation" ADD CONSTRAINT "VoucherCancellation_decided_whole"
  CHECK ((("decision" IS NULL) = ("decidedByUserId" IS NULL)) AND (("decision" IS NULL) = ("decidedAt" IS NULL))
     AND ("decision" IS DISTINCT FROM 'REFUSED' OR ("decisionReason" IS NOT NULL AND length(btrim("decisionReason")) >= 10)));
-- The twenty-first maker/checker pair.
ALTER TABLE "VoucherCancellation" ADD CONSTRAINT "VoucherCancellation_maker_checker_distinct"
  CHECK ("decidedByUserId" IS NULL OR "decidedByUserId" <> "requestedByUserId" OR "combinedDutyActId" IS NOT NULL);
CREATE UNIQUE INDEX "VoucherCancellation_one_waiting_per_paper" ON "VoucherCancellation"("voucherId") WHERE "decision" IS NULL;
CREATE UNIQUE INDEX "VoucherCancellation_one_approved_per_paper" ON "VoucherCancellation"("voucherId") WHERE "decision" = 'APPROVED';
ALTER TABLE "VoucherCancellation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "VoucherCancellation" FORCE ROW LEVEL SECURITY;
CREATE POLICY "VoucherCancellation_tenant_isolation" ON "VoucherCancellation"
  USING ("organizationId" = current_setting('app.current_org_id', true)) WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));

CREATE FUNCTION voucher_cancellation_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Module 11 (owner decision 240/4): the one erasure, and nothing else, may pass.
  IF TG_OP = 'UPDATE' THEN
    IF "erasure_permits"(TG_TABLE_NAME, to_jsonb(OLD), to_jsonb(NEW)) THEN RETURN NEW; END IF;
    IF OLD."decision" IS NULL AND NEW."decision" IS NOT NULL
       AND to_jsonb(NEW) - 'decision' - 'decisionReason' - 'decidedByUserId' - 'decidedAt' - 'combinedDutyActId'
         = to_jsonb(OLD) - 'decision' - 'decisionReason' - 'decidedByUserId' - 'decidedAt' - 'combinedDutyActId' THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'a request to cancel a paper is decided once and never changed or deleted' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "VoucherCancellation_is_kept" BEFORE UPDATE OR DELETE ON "VoucherCancellation"
  FOR EACH ROW EXECUTE FUNCTION voucher_cancellation_is_kept();

-- The paper itself takes one mark, once: the day it was cancelled.
CREATE OR REPLACE FUNCTION voucher_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Module 11 (owner decision 240/4): the one erasure, and nothing else, may pass.
  IF TG_OP = 'UPDATE' THEN
    IF "erasure_permits"(TG_TABLE_NAME, to_jsonb(OLD), to_jsonb(NEW)) THEN RETURN NEW; END IF;
    IF OLD."cancelledOn" IS NULL AND NEW."cancelledOn" IS NOT NULL
       AND to_jsonb(NEW) - 'cancelledOn' = to_jsonb(OLD) - 'cancelledOn' THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'a numbered receipt or payment paper is never changed or deleted; another one corrects it'
    USING ERRCODE = 'check_violation';
END $$;

-- The mark, the approval of two people and the opposite movement are one fact: none stands without the others.
CREATE FUNCTION cancelled_voucher_comes_to_nothing() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v TEXT := CASE WHEN TG_TABLE_NAME = 'Voucher' THEN to_jsonb(NEW)->>'id' ELSE to_jsonb(NEW)->>'voucherId' END;
        marked BOOLEAN; approved BOOLEAN; left_of NUMERIC;
BEGIN
  SELECT x."cancelledOn" IS NOT NULL INTO marked FROM "Voucher" x WHERE x."id" = v;
  IF NOT FOUND THEN RETURN NULL; END IF;
  approved := EXISTS (SELECT 1 FROM "VoucherCancellation" c WHERE c."voucherId" = v AND c."decision" = 'APPROVED');
  IF marked <> approved THEN
    RAISE EXCEPTION 'paper % is cancelled only by an approved request, and an approved request cancels it', v USING ERRCODE = 'check_violation';
  END IF;
  IF marked THEN
    SELECT COALESCE(sum(CASE WHEN m."toSide" = 'TRUST_ACCOUNT' OR (m."toSide" = 'OFFICE' AND m."fromSide" <> 'TRUST_ACCOUNT') THEN m."amount" ELSE -m."amount" END), 0)
      INTO left_of FROM "MoneyMovement" m WHERE m."voucherId" = v;
    IF left_of <> 0 THEN
      RAISE EXCEPTION 'the movements of the cancelled paper % come to %, not to nothing', v, left_of USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "Voucher_cancelled_comes_to_nothing" AFTER UPDATE ON "Voucher"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cancelled_voucher_comes_to_nothing();
CREATE CONSTRAINT TRIGGER "VoucherCancellation_marks_its_paper" AFTER INSERT OR UPDATE ON "VoucherCancellation"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cancelled_voucher_comes_to_nothing();
CREATE CONSTRAINT TRIGGER "MoneyMovement_not_on_a_cancelled_paper" AFTER INSERT ON "MoneyMovement"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cancelled_voucher_comes_to_nothing();

-- The transfer written in its place may carry the bank's reference again.
DROP INDEX "Voucher_one_transfer_per_insurer_reference";
CREATE UNIQUE INDEX "Voucher_one_transfer_per_insurer_reference" ON "Voucher"("organizationId", "insurerId", "reference")
  WHERE "purpose" = 'INSURER_TRANSFER' AND NOT "writtenForOldMovement" AND "reference" IS NOT NULL AND "cancelledOn" IS NULL;

-- A receipt whose paper was cancelled: a second row, below zero, on its own day.
ALTER TABLE "Receipt" ADD COLUMN "cancelledAt" TIMESTAMP(3), ADD COLUMN "cancelsReceiptId" TEXT;
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_cancelsReceiptId_fkey" FOREIGN KEY ("cancelsReceiptId") REFERENCES "Receipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "Receipt_cancelsReceiptId_key" ON "Receipt"("cancelsReceiptId");
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_cancelling_is_below_zero"
  CHECK (("cancelsReceiptId" IS NULL OR ("amount" < 0 AND "cancelledAt" IS NULL AND "reference" IS NULL)));
CREATE FUNCTION cancelling_receipt_is_the_same_money() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE was "Receipt";
BEGIN
  SELECT * INTO was FROM "Receipt" WHERE "id" = NEW."cancelsReceiptId";
  IF was."cancelsReceiptId" IS NOT NULL OR was."instalmentId" <> NEW."instalmentId" OR was."amount" <> -NEW."amount"
     OR was."voucherId" IS DISTINCT FROM NEW."voucherId" OR was."cancelledAt" IS NULL THEN
    RAISE EXCEPTION 'a cancelled receipt is taken back whole, on its own paper' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Receipt_cancelling_is_the_same_money" BEFORE INSERT OR UPDATE ON "Receipt"
  FOR EACH ROW WHEN (NEW."cancelsReceiptId" IS NOT NULL) EXECUTE FUNCTION cancelling_receipt_is_the_same_money();
DROP INDEX "Receipt_instalmentId_reference_key";
CREATE UNIQUE INDEX "Receipt_instalmentId_reference_key" ON "Receipt"("instalmentId", "reference")
  WHERE "reference" IS NOT NULL AND "cancelledAt" IS NULL;

ALTER TABLE "ClaimMoney" ADD COLUMN "cancelledOn" DATE;
ALTER TABLE "ClaimMoney" ADD CONSTRAINT "ClaimMoney_cancelled_was_received_and_kept"
  CHECK ("cancelledOn" IS NULL OR ("receivedVoucherId" IS NOT NULL AND "handedOverOn" IS NULL));

-- ════════ The sides of the new kinds, and whose money it is ══════════════════════════════════════════
ALTER TABLE "MoneyMovement" DROP CONSTRAINT "MoneyMovement_sides_of_its_kind";
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_sides_of_its_kind"
  CHECK (("kind" = 'RECEIPT' AND "fromSide" = 'CUSTOMER' AND "toSide" IN ('TRUST_ACCOUNT', 'OFFICE'))
      OR ("kind" = 'RECEIPT_CANCELLED' AND "fromSide" IN ('TRUST_ACCOUNT', 'OFFICE') AND "toSide" = 'CUSTOMER')
      OR ("kind" = 'REMITTANCE' AND "fromSide" IN ('TRUST_ACCOUNT', 'OFFICE') AND "toSide" = 'INSURER')
      OR ("kind" = 'REMITTANCE_RETURNED' AND "fromSide" = 'INSURER' AND "toSide" IN ('TRUST_ACCOUNT', 'OFFICE'))
      OR ("kind" = 'REFUND' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'CUSTOMER')
      OR ("kind" = 'REFUND_RETURNED' AND "fromSide" = 'CUSTOMER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'REFUND_FROM_INSURER' AND "fromSide" = 'INSURER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'REFUND_FROM_INSURER_CANCELLED' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'INSURER')
      OR ("kind" = 'CLAIM_MONEY_IN' AND "fromSide" = 'INSURER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'CLAIM_MONEY_IN_CANCELLED' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'INSURER')
      OR ("kind" = 'CLAIM_MONEY_OUT' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'CUSTOMER')
      OR ("kind" = 'CLAIM_MONEY_OUT_RETURNED' AND "fromSide" = 'CUSTOMER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'INSURER_SURPLUS_IN' AND "fromSide" = 'INSURER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'INSURER_SURPLUS_OUT' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'INSURER')
      OR ("kind" = 'OTHER_PURPOSE_IN' AND "fromSide" = 'OFFICE' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'OTHER_PURPOSE_OUT' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'OFFICE')
      OR ("kind" = 'PREMIUM_TAKEN_TO_OFFICE' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'OFFICE' AND "instalmentId" IS NOT NULL)
      OR ("kind" = 'PREMIUM_TAKEN_TO_OFFICE_CANCELLED' AND "fromSide" = 'OFFICE' AND "toSide" = 'TRUST_ACCOUNT' AND "instalmentId" IS NOT NULL));
ALTER TABLE "MoneyMovement" DROP CONSTRAINT "MoneyMovement_says_whose_money";
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_says_whose_money"
  CHECK ((("fromSide" = 'TRUST_ACCOUNT' OR "toSide" = 'TRUST_ACCOUNT') = ("heldFor" IS NOT NULL))
     AND ("heldFor" IS DISTINCT FROM 'INSURER' OR ("insurerId" IS NOT NULL AND "kind" IN ('INSURER_SURPLUS_IN', 'INSURER_SURPLUS_OUT')))
     AND (("heldFor" IS NOT DISTINCT FROM 'OFFICE') = ("kind" IN ('OTHER_PURPOSE_IN', 'OTHER_PURPOSE_OUT')))
     AND ("kind" IN ('INSURER_SURPLUS_IN', 'INSURER_SURPLUS_OUT', 'OTHER_PURPOSE_IN', 'OTHER_PURPOSE_OUT') OR "customerId" IS NOT NULL)
     AND ("kind" NOT IN ('CLAIM_MONEY_IN', 'CLAIM_MONEY_IN_CANCELLED', 'CLAIM_MONEY_OUT', 'CLAIM_MONEY_OUT_RETURNED') OR "claimId" IS NOT NULL)
     AND ("kind" NOT IN ('REFUND_RETURNED', 'REFUND_FROM_INSURER_CANCELLED') OR "refundId" IS NOT NULL)
     AND "voucherId" IS NOT NULL);

-- What is free text about a customer goes with him (module 11, owner decision 239).
INSERT INTO "erasure_private"."reach" ("step", "tbl", "fk", "parent") VALUES (166, 'VoucherCancellation', 'voucherId', 'Voucher');
INSERT INTO "erasure_private"."identity_column" ("tbl", "col", "mode") VALUES
  ('VoucherCancellation', 'reason', 'TEXT'), ('VoucherCancellation', 'decisionReason', 'TEXT');

-- ════════ When a customer's file stops being in use ══════════════════════════════════════════════════
-- Its latest text, with the premium the office took to its own money and the money of a cancelled paper.
CREATE OR REPLACE FUNCTION "customer_relationship"(p_org text)
RETURNS TABLE ("customerId" text, "state" text, "endedOn" date)
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  WITH policies AS (
    SELECT p."customerId" AS cid,
           bool_or(p."status" NOT IN ('CANCELLED', 'EXPIRED')
                   AND (p."expiryDate" IS NULL OR p."expiryDate"::date >= "today_in_jordan"())) AS live,
           bool_or(p."expiryDate" IS NULL AND p."status" IN ('CANCELLED', 'EXPIRED')) AS unknown_end,
           max(p."expiryDate"::date) AS last_end
      FROM "Policy" p
     WHERE p."organizationId" = p_org AND p."discardedAt" IS NULL
     GROUP BY 1
  ), departures AS (
    SELECT d."customerId" AS cid, max(d."leftOn") AS left_on
      FROM "CustomerDeparture" d WHERE d."organizationId" = p_org GROUP BY 1
  ), returns AS (
    SELECT r."customerId" AS cid, max((r."recordedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Amman')::date) AS back_on
      FROM "CustomerReturn" r WHERE r."organizationId" = p_org GROUP BY 1
  ), open_work AS (
    SELECT cl."customerId" AS cid FROM "Claim" cl
     WHERE cl."organizationId" = p_org AND cl."status" NOT IN ('CLOSED', 'SETTLED', 'DECLINED') AND cl."discardedAt" IS NULL
    UNION SELECT co."customerId" FROM "Complaint" co WHERE co."organizationId" = p_org AND co."closedAt" IS NULL
    UNION SELECT s."customerId" FROM "ServiceRequest" s WHERE s."organizationId" = p_org AND s."closedAt" IS NULL
    -- Money still to come in, or taken and not yet passed to the company, or owed back to him.
    UNION SELECT i."customerId" FROM "Invoice" i WHERE i."organizationId" = p_org AND i."status" NOT IN ('REMITTED', 'CANCELLED')
       -- An opening balance names no company, so it is never passed on: it is finished once reconciled.
       AND NOT (i."invoiceType" = 'opening_balance' AND i."status" = 'RECONCILED')
       -- Owner decision 242/2: a debt two people closed as never to be collected is not owed by him any
       -- more. What was taken on it and not yet passed to the company still keeps his file open.
       AND EXISTS (SELECT 1 FROM "InvoiceInstalment" n WHERE n."invoiceId" = i."id" AND n."remittedAt" IS NULL
                     AND (n."closedUncollectedAt" IS NULL
                          OR (SELECT COALESCE(sum(r."amount"), 0) FROM "Receipt" r WHERE r."instalmentId" = n."id")
                             > n."remittedPremium" + n."remittedTax" + n."remittedFees"
                             -- Module 14: what the insurer had taken off the commission is the office's, and went to it.
                             + (SELECT COALESCE(sum(CASE m."kind" WHEN 'PREMIUM_TAKEN_TO_OFFICE' THEN m."amount" ELSE -m."amount" END), 0)
                                  FROM "MoneyMovement" m WHERE m."instalmentId" = n."id"
                                   AND m."kind" IN ('PREMIUM_TAKEN_TO_OFFICE', 'PREMIUM_TAKEN_TO_OFFICE_CANCELLED'))))
    UNION SELECT d."customerId" FROM (
      -- Module 8: money of his that still stands in the trust account (a refund, claim money, a kept balance).
      SELECT m."customerId", sum(CASE WHEN m."toSide" = 'TRUST_ACCOUNT' THEN COALESCE(m."amountInJod", m."amount")
                                      ELSE -COALESCE(m."amountInJod", m."amount") END) AS held
        FROM "MoneyMovement" m
       WHERE m."organizationId" = p_org AND m."heldFor" = 'CUSTOMER'
         AND m."kind" IN ('REFUND_FROM_INSURER', 'REFUND_FROM_INSURER_CANCELLED', 'REFUND', 'REFUND_RETURNED',
                           'CLAIM_MONEY_IN', 'CLAIM_MONEY_IN_CANCELLED', 'CLAIM_MONEY_OUT', 'CLAIM_MONEY_OUT_RETURNED')
       GROUP BY 1) d WHERE d.held > 0
    UNION SELECT c."customerId" FROM "Cheque" c
     WHERE c."organizationId" = p_org AND c."direction" = 'INCOMING' AND c."status" IN ('RECEIVED', 'DEPOSITED')
    UNION SELECT p."customerId" FROM "Refund" f JOIN "Endorsement" e ON e."id" = f."endorsementId" JOIN "Policy" p ON p."id" = e."policyId"
     WHERE f."organizationId" = p_org AND f."paidAt" IS NULL
    UNION SELECT i."customerId" FROM "ReconciliationException" x JOIN "Invoice" i ON i."id" = x."invoiceId"
     WHERE x."organizationId" = p_org AND x."status" <> 'resolved'
  ), open_offers AS (
    SELECT o."customerId" AS cid FROM "Opportunity" o
     WHERE o."organizationId" = p_org AND o."status" <> 'CLOSED_LOST'
       AND NOT EXISTS (SELECT 1 FROM "Policy" p WHERE p."opportunityId" = o."id")
    UNION SELECT p."customerId" FROM "RenewalCase" rc JOIN "Policy" p ON p."id" = rc."policyId"
     WHERE rc."organizationId" = p_org AND rc."status" NOT IN ('RENEWED', 'LAPSED', 'CANCELLED')
  ), ends AS (
    SELECT c."id" AS cid,
           COALESCE(p.live, false) AS live,
           COALESCE(p.unknown_end, false) AS unknown_end,
           GREATEST(p.last_end, d.left_on) AS ended_on,
           d.left_on IS NOT NULL AS left_us,
           r.back_on,
           EXISTS (SELECT 1 FROM open_work w WHERE w.cid = c."id") AS working,
           EXISTS (SELECT 1 FROM open_offers w WHERE w.cid = c."id") AS offered
      FROM "Customer" c
      LEFT JOIN policies p ON p.cid = c."id"
      LEFT JOIN departures d ON d.cid = c."id"
      LEFT JOIN returns r ON r.cid = c."id"
     WHERE c."organizationId" = p_org AND c."identityErasedAt" IS NULL
  )
  SELECT e.cid,
         CASE WHEN e.live OR e.working THEN 'IN_USE'
              WHEN e.offered AND NOT e.left_us THEN 'IN_USE'
              WHEN e.unknown_end OR e.ended_on IS NULL THEN 'NO_END'
              WHEN e.ended_on > "today_in_jordan"() THEN 'IN_USE'
              WHEN e.back_on IS NOT NULL AND e.back_on >= e.ended_on THEN 'IN_USE'
              ELSE 'ENDED' END,
         CASE WHEN NOT e.live AND NOT e.working AND NOT (e.offered AND NOT e.left_us)
                   AND NOT e.unknown_end AND e.ended_on <= "today_in_jordan"()
                   AND (e.back_on IS NULL OR e.back_on < e.ended_on)
              THEN e.ended_on END
    FROM ends e
$$;

-- ── A cancelled transfer and its insurer (module 17's `GateTransferReturn`) ──────────────────
-- A cancelled paper takes its money back by the same opposite remittance a returned cheque does, so its insurer
-- is told the same way. What is said of it is not the same: no cheque came back.
ALTER TABLE "GateTransferReturn" ADD COLUMN "paperCancelled" BOOLEAN NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION "GateTransferReturn_is_what_the_bank_did"() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "GateTransfer" t
      JOIN "Remittance" r ON r."voucherId" = t."officeVoucherId"
      JOIN "Voucher" v ON v."id" = t."officeVoucherId"
     WHERE t."id" = NEW."gateTransferId" AND r."returnsRemittanceId" IS NOT NULL
       AND r."remittedAt"::date = NEW."returnedOn"
       AND (v."cancelledOn" IS NOT NULL) = NEW."paperCancelled") THEN
    RAISE EXCEPTION 'GateTransferReturn: the money of this transfer did not come back that way on that day' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
