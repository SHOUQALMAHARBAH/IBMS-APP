-- MODULE 9, LEFT FROM MODULE 8 (OWNER DECISION 244, POINTS 2 TO 4).

-- ════════ (1) The money of a claim may come in parts ═════════════════════════════════════════════
-- Each part is its own row, with its own paper and its own working days from the day it arrived.
DROP INDEX "ClaimMoney_claimId_key";
CREATE INDEX "ClaimMoney_claimId_idx" ON "ClaimMoney"("claimId");

-- ════════ (2) A part of an instalment paid straight to the insurer ═══════════════════════════════
-- Until now it was all of the instalment or nothing, so an old one is of the whole instalment.
ALTER TABLE "DirectPremiumPayment" ADD COLUMN "amount" DECIMAL(18,3);
UPDATE "DirectPremiumPayment" d SET "amount" = n."amount" FROM "InvoiceInstalment" n WHERE n."id" = d."instalmentId";
ALTER TABLE "DirectPremiumPayment" ALTER COLUMN "amount" SET NOT NULL;
ALTER TABLE "DirectPremiumPayment" ADD CONSTRAINT "DirectPremiumPayment_figures" CHECK ("amount" > 0);
DROP INDEX "DirectPremiumPayment_instalmentId_key";
CREATE INDEX "DirectPremiumPayment_instalmentId_idx" ON "DirectPremiumPayment"("instalmentId");

-- What he paid the insurer himself of an instalment, as at a day.
CREATE FUNCTION "instalment_paid_direct"(p_instalment text, p_before timestamp)
RETURNS numeric LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT COALESCE(SUM(d."amount"), 0) FROM "DirectPremiumPayment" d
   WHERE d."instalmentId" = p_instalment AND d."paidOn" < p_before
$$;
-- Nothing is owed on it any more: what he paid the insurer, with what the office received, is all of it;
-- or two people closed it as never to be collected.
CREATE OR REPLACE FUNCTION "instalment_owed_no_more"(p_instalment text, p_before timestamp)
RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM "UncollectedDebtClosure" c
                  WHERE c."instalmentId" = p_instalment AND c."decision" = 'APPROVED' AND c."decidedAt" < p_before)
      OR EXISTS (SELECT 1 FROM "InvoiceInstalment" n
                  WHERE n."id" = p_instalment
                    AND "instalment_paid_direct"(p_instalment, p_before) > 0
                    AND "instalment_paid_direct"(p_instalment, p_before)
                      + COALESCE((SELECT SUM(r."amount") FROM "Receipt" r
                                   WHERE r."instalmentId" = p_instalment AND r."receivedAt" < p_before), 0) >= n."amount")
$$;

-- ════════ (3) A cheque the office wrote that the bank returned ═══════════════════════════════════
-- It was handed over for a payment on a numbered paper, and it says why it came back.
ALTER TABLE "Cheque" DROP CONSTRAINT "Cheque_states_of_its_direction";
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_states_of_its_direction"
  CHECK (("direction" = 'INCOMING' AND "status" IN ('RECEIVED', 'DEPOSITED', 'COLLECTED', 'RETURNED') AND "customerId" IS NOT NULL)
      OR ("direction" = 'OUTGOING' AND "status" IN ('WRITTEN', 'HANDED_OVER', 'CASHED', 'VOIDED', 'RETURNED')));
ALTER TABLE "Cheque" DROP CONSTRAINT "Cheque_outgoing_pays_on_a_paper";
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_outgoing_pays_on_a_paper"
  CHECK (("status" <> 'CASHED' OR "voucherId" IS NOT NULL) AND ("status" <> 'VOIDED' OR "voucherId" IS NULL)
     AND ("direction" <> 'OUTGOING' OR "status" <> 'RETURNED' OR ("voucherId" IS NOT NULL AND length(btrim("returnReason")) > 0)));

-- The money is back in the trust account, on the paper it left by, the day the bank returned it.
ALTER TABLE "MoneyMovement" DROP CONSTRAINT "MoneyMovement_sides_of_its_kind";
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_sides_of_its_kind"
  CHECK (("kind" = 'RECEIPT' AND "fromSide" = 'CUSTOMER' AND "toSide" IN ('TRUST_ACCOUNT', 'OFFICE'))
      OR ("kind" = 'REMITTANCE' AND "fromSide" IN ('TRUST_ACCOUNT', 'OFFICE') AND "toSide" = 'INSURER')
      OR ("kind" = 'REMITTANCE_RETURNED' AND "fromSide" = 'INSURER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'REFUND' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'CUSTOMER')
      OR ("kind" = 'REFUND_RETURNED' AND "fromSide" = 'CUSTOMER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'REFUND_FROM_INSURER' AND "fromSide" = 'INSURER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'CLAIM_MONEY_IN' AND "fromSide" = 'INSURER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'CLAIM_MONEY_OUT' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'CUSTOMER')
      OR ("kind" = 'CLAIM_MONEY_OUT_RETURNED' AND "fromSide" = 'CUSTOMER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'INSURER_SURPLUS_IN' AND "fromSide" = 'INSURER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'INSURER_SURPLUS_OUT' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'INSURER')
      OR ("kind" = 'OTHER_PURPOSE_IN' AND "fromSide" = 'OFFICE' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'OTHER_PURPOSE_OUT' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'OFFICE'));
ALTER TABLE "MoneyMovement" DROP CONSTRAINT "MoneyMovement_says_whose_money";
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_says_whose_money"
  CHECK ((("fromSide" = 'TRUST_ACCOUNT' OR "toSide" = 'TRUST_ACCOUNT') = ("heldFor" IS NOT NULL))
     AND ("heldFor" IS DISTINCT FROM 'INSURER' OR ("insurerId" IS NOT NULL AND "kind" IN ('INSURER_SURPLUS_IN', 'INSURER_SURPLUS_OUT')))
     AND (("heldFor" IS NOT DISTINCT FROM 'OFFICE') = ("kind" IN ('OTHER_PURPOSE_IN', 'OTHER_PURPOSE_OUT')))
     AND ("kind" IN ('INSURER_SURPLUS_IN', 'INSURER_SURPLUS_OUT', 'OTHER_PURPOSE_IN', 'OTHER_PURPOSE_OUT') OR "customerId" IS NOT NULL)
     AND ("kind" NOT IN ('CLAIM_MONEY_IN', 'CLAIM_MONEY_OUT', 'CLAIM_MONEY_OUT_RETURNED') OR "claimId" IS NOT NULL)
     AND ("kind" <> 'REFUND_RETURNED' OR "refundId" IS NOT NULL)
     AND "voucherId" IS NOT NULL);

-- A remittance that came back is a second row, below zero, that names the first. So what has gone to an
-- insurer is the sum of its rows as at any day, in every report, and the first row is never touched.
ALTER TABLE "Remittance" ADD COLUMN "returnsRemittanceId" TEXT;
ALTER TABLE "Remittance" ADD CONSTRAINT "Remittance_returnsRemittanceId_fkey"
  FOREIGN KEY ("returnsRemittanceId") REFERENCES "Remittance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "Remittance_returnsRemittanceId_key" ON "Remittance"("returnsRemittanceId");
ALTER TABLE "Remittance" DROP CONSTRAINT "Remittance_is_its_three_parts";
ALTER TABLE "Remittance" ADD CONSTRAINT "Remittance_is_its_three_parts"
  CHECK ("amount" = "premiumPart" + "taxPart" + "feesPart"
     AND CASE WHEN "returnsRemittanceId" IS NULL
              THEN "amount" > 0 AND "premiumPart" >= 0 AND "taxPart" >= 0 AND "feesPart" >= 0
              ELSE "amount" < 0 AND "premiumPart" <= 0 AND "taxPart" <= 0 AND "feesPart" <= 0 END);
DROP INDEX "Remittance_voucherId_instalmentId_key";
CREATE INDEX "Remittance_voucherId_instalmentId_idx" ON "Remittance"("voucherId", "instalmentId");
CREATE UNIQUE INDEX "Remittance_once_per_transfer" ON "Remittance"("voucherId", "instalmentId") WHERE "returnsRemittanceId" IS NULL;
-- What comes back is what went, to the fils.
CREATE FUNCTION "returned_remittance_is_the_same_money"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE was "Remittance";
BEGIN
  IF NEW."returnsRemittanceId" IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO was FROM "Remittance" WHERE "id" = NEW."returnsRemittanceId";
  IF was."returnsRemittanceId" IS NOT NULL OR was."instalmentId" <> NEW."instalmentId" OR was."insurerId" <> NEW."insurerId"
     OR was."voucherId" IS DISTINCT FROM NEW."voucherId" OR was."premiumPart" <> -NEW."premiumPart"
     OR was."taxPart" <> -NEW."taxPart" OR was."feesPart" <> -NEW."feesPart" THEN
    RAISE EXCEPTION 'a returned remittance is the money of the remittance it names, and all of it' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Remittance_returned_is_the_same_money" BEFORE INSERT OR UPDATE ON "Remittance"
  FOR EACH ROW EXECUTE FUNCTION "returned_remittance_is_the_same_money"();

-- A refund whose cheque came back is owed again, with the same amount. Nothing else reopens a paid one but
-- the insurer's larger credit, as before.
CREATE OR REPLACE FUNCTION "paid_refund_keeps_its_amount"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."paidAt" IS NOT NULL AND (NEW."amount" <> OLD."amount" OR NEW."paidAt" IS DISTINCT FROM OLD."paidAt")
     AND NOT (NEW."paidAt" IS NULL AND NEW."amount" > OLD."amount" AND OLD."creditPremium" IS NULL AND NEW."creditPremium" IS NOT NULL)
     AND NOT (NEW."paidAt" IS NULL AND NEW."amount" = OLD."amount"
              AND EXISTS (SELECT 1 FROM "MoneyMovement" m WHERE m."refundId" = OLD."id" AND m."kind" = 'REFUND_RETURNED')) THEN
    RAISE EXCEPTION 'a refund that was paid out keeps its amount and its day' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

-- The bank shows such a cheque twice: the money going out and the money coming back. Both lines are the
-- one paper's, so neither is a difference.
ALTER TABLE "TrustStatementMatch" ADD COLUMN "isReturn" BOOLEAN NOT NULL DEFAULT false;
DROP INDEX "TrustStatementMatch_voucherId_key";
CREATE UNIQUE INDEX "TrustStatementMatch_voucherId_isReturn_key" ON "TrustStatementMatch"("voucherId", "isReturn");
