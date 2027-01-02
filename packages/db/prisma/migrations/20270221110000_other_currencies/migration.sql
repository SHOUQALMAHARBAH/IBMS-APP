-- Owner decision 252/3 — MORE THAN ONE CURRENCY in a cheque, a transfer to an insurer and a refund, as a receipt
-- already had: the amount in its currency, the rate, its day and its source, and what it came to in dinars.
-- ⛔ No rate is fetched and none is guessed.

-- The paper says what really moved. `totalAmount` stays what it settled, in dinars.
ALTER TABLE "Voucher" ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'JOD',
  ADD COLUMN "currencyAmount" DECIMAL(18,3), ADD COLUMN "exchangeRate" DECIMAL(18,6), ADD COLUMN "rateDate" TIMESTAMP(3), ADD COLUMN "rateSource" TEXT,
  ADD COLUMN "fromDinars" BOOLEAN NOT NULL DEFAULT false;
-- A receipt in another currency had all of it on its movement.
ALTER TABLE "Voucher" DISABLE TRIGGER "Voucher_is_kept";
UPDATE "Voucher" v SET "currency" = m."currency", "currencyAmount" = m."amount", "exchangeRate" = m."exchangeRate", "rateDate" = m."rateDate", "rateSource" = m."rateSource"
  FROM "MoneyMovement" m WHERE m."voucherId" = v."id" AND m."kind" = 'RECEIPT' AND m."currency" <> 'JOD' AND m."exchangeRate" IS NOT NULL;
-- A paper has checks that wait for the end of the transaction, and a table is not altered while they wait.
SET CONSTRAINTS ALL IMMEDIATE;
SET CONSTRAINTS ALL DEFERRED;
ALTER TABLE "Voucher" ENABLE TRIGGER "Voucher_is_kept";
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_keeps_its_rate" CHECK (
  CASE WHEN "currency" = 'JOD' THEN "currencyAmount" IS NULL AND "exchangeRate" IS NULL AND "rateDate" IS NULL AND "rateSource" IS NULL AND NOT "fromDinars"
       ELSE "currencyAmount" IS NOT NULL AND "currencyAmount" > 0 AND "exchangeRate" IS NOT NULL AND "exchangeRate" > 0 AND "rateDate" IS NOT NULL AND length(btrim(coalesce("rateSource", ''))) > 0 END
  AND ("purpose" <> 'CURRENCY_EXCHANGE' OR "currency" <> 'JOD'));

-- A cheque: its `amount` is what it stands for in dinars, at the rate of the day it was taken or written.
ALTER TABLE "Cheque" ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'JOD',
  ADD COLUMN "currencyAmount" DECIMAL(18,3), ADD COLUMN "exchangeRate" DECIMAL(18,6), ADD COLUMN "rateDate" TIMESTAMP(3), ADD COLUMN "rateSource" TEXT;
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_keeps_its_rate" CHECK (
  CASE WHEN "currency" = 'JOD' THEN "currencyAmount" IS NULL AND "exchangeRate" IS NULL AND "rateDate" IS NULL AND "rateSource" IS NULL
       ELSE "currencyAmount" IS NOT NULL AND "currencyAmount" > 0 AND "exchangeRate" IS NOT NULL AND "exchangeRate" > 0 AND "rateDate" IS NOT NULL AND length(btrim(coalesce("rateSource", ''))) > 0
            AND "amount" = round("currencyAmount" * "exchangeRate", 3) END);

-- What the insurer is shown of a transfer that reached it in another currency.
ALTER TABLE "GateTransfer" ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'JOD', ADD COLUMN "currencyAmount" DECIMAL(18,3), ADD COLUMN "exchangeRate" DECIMAL(18,6);

-- 🔴 THE DIFFERENCE IS A MOVEMENT OF ITS OWN, never hidden in rounding. It is the office's: a gain stands for it in the
-- trust account, and a loss is what it owes there.
ALTER TABLE "MoneyMovement" DROP CONSTRAINT "MoneyMovement_sides_of_its_kind";
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_sides_of_its_kind" CHECK ((((kind = 'RECEIPT'::"MoneyMovementKind") AND ("fromSide" = 'CUSTOMER'::"MoneySide") AND ("toSide" = ANY (ARRAY['TRUST_ACCOUNT'::"MoneySide", 'OFFICE'::"MoneySide"]))) OR ((kind = 'RECEIPT_CANCELLED'::"MoneyMovementKind") AND ("fromSide" = ANY (ARRAY['TRUST_ACCOUNT'::"MoneySide", 'OFFICE'::"MoneySide"])) AND ("toSide" = 'CUSTOMER'::"MoneySide")) OR ((kind = 'REMITTANCE'::"MoneyMovementKind") AND ("fromSide" = ANY (ARRAY['TRUST_ACCOUNT'::"MoneySide", 'OFFICE'::"MoneySide"])) AND ("toSide" = 'INSURER'::"MoneySide")) OR ((kind = 'REMITTANCE_RETURNED'::"MoneyMovementKind") AND ("fromSide" = 'INSURER'::"MoneySide") AND ("toSide" = ANY (ARRAY['TRUST_ACCOUNT'::"MoneySide", 'OFFICE'::"MoneySide"]))) OR ((kind = 'REFUND'::"MoneyMovementKind") AND ("fromSide" = 'TRUST_ACCOUNT'::"MoneySide") AND ("toSide" = 'CUSTOMER'::"MoneySide")) OR ((kind = 'REFUND_RETURNED'::"MoneyMovementKind") AND ("fromSide" = 'CUSTOMER'::"MoneySide") AND ("toSide" = 'TRUST_ACCOUNT'::"MoneySide")) OR ((kind = 'REFUND_FROM_INSURER'::"MoneyMovementKind") AND ("fromSide" = 'INSURER'::"MoneySide") AND ("toSide" = 'TRUST_ACCOUNT'::"MoneySide")) OR ((kind = 'REFUND_FROM_INSURER_CANCELLED'::"MoneyMovementKind") AND ("fromSide" = 'TRUST_ACCOUNT'::"MoneySide") AND ("toSide" = 'INSURER'::"MoneySide")) OR ((kind = 'CLAIM_MONEY_IN'::"MoneyMovementKind") AND ("fromSide" = 'INSURER'::"MoneySide") AND ("toSide" = 'TRUST_ACCOUNT'::"MoneySide")) OR ((kind = 'CLAIM_MONEY_IN_CANCELLED'::"MoneyMovementKind") AND ("fromSide" = 'TRUST_ACCOUNT'::"MoneySide") AND ("toSide" = 'INSURER'::"MoneySide")) OR ((kind = 'CLAIM_MONEY_OUT'::"MoneyMovementKind") AND ("fromSide" = 'TRUST_ACCOUNT'::"MoneySide") AND ("toSide" = 'CUSTOMER'::"MoneySide")) OR ((kind = 'CLAIM_MONEY_OUT_RETURNED'::"MoneyMovementKind") AND ("fromSide" = 'CUSTOMER'::"MoneySide") AND ("toSide" = 'TRUST_ACCOUNT'::"MoneySide")) OR ((kind = 'INSURER_SURPLUS_IN'::"MoneyMovementKind") AND ("fromSide" = 'INSURER'::"MoneySide") AND ("toSide" = 'TRUST_ACCOUNT'::"MoneySide")) OR ((kind = 'INSURER_SURPLUS_OUT'::"MoneyMovementKind") AND ("fromSide" = 'TRUST_ACCOUNT'::"MoneySide") AND ("toSide" = 'INSURER'::"MoneySide")) OR ((kind = 'OTHER_PURPOSE_IN'::"MoneyMovementKind") AND ("fromSide" = 'OFFICE'::"MoneySide") AND ("toSide" = 'TRUST_ACCOUNT'::"MoneySide")) OR ((kind = 'OTHER_PURPOSE_OUT'::"MoneyMovementKind") AND ("fromSide" = 'TRUST_ACCOUNT'::"MoneySide") AND ("toSide" = 'OFFICE'::"MoneySide")) OR ((kind = 'PREMIUM_TAKEN_TO_OFFICE'::"MoneyMovementKind") AND ("fromSide" = 'TRUST_ACCOUNT'::"MoneySide") AND ("toSide" = 'OFFICE'::"MoneySide") AND ("instalmentId" IS NOT NULL)) OR ((kind = 'PREMIUM_TAKEN_TO_OFFICE_CANCELLED'::"MoneyMovementKind") AND ("fromSide" = 'OFFICE'::"MoneySide") AND ("toSide" = 'TRUST_ACCOUNT'::"MoneySide") AND ("instalmentId" IS NOT NULL)) OR ((kind = ANY (ARRAY['PARTNER_SHARE_PAID'::"MoneyMovementKind", 'PARTNER_SHARE_GIVEN_BACK_CANCELLED'::"MoneyMovementKind"])) AND ("fromSide" = 'OFFICE'::"MoneySide") AND ("toSide" = 'PARTNER'::"MoneySide")) OR ((kind = ANY (ARRAY['PARTNER_SHARE_PAID_RETURNED'::"MoneyMovementKind", 'PARTNER_SHARE_GIVEN_BACK'::"MoneyMovementKind"])) AND ("fromSide" = 'PARTNER'::"MoneySide") AND ("toSide" = 'OFFICE'::"MoneySide")) OR ((kind IN ('EXCHANGE_DIFFERENCE', 'EXCHANGE_DIFFERENCE_CANCELLED')) AND "instalmentId" IS NULL
    AND (("fromSide" = 'EXCHANGE' AND "toSide" = 'TRUST_ACCOUNT') OR ("fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'EXCHANGE')))));
ALTER TABLE "MoneyMovement" DROP CONSTRAINT "MoneyMovement_says_whose_money";
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_says_whose_money" CHECK ((((("fromSide" = 'TRUST_ACCOUNT'::"MoneySide") OR ("toSide" = 'TRUST_ACCOUNT'::"MoneySide")) = ("heldFor" IS NOT NULL)) AND (("heldFor" IS DISTINCT FROM 'INSURER'::"MoneyHolder") OR (("insurerId" IS NOT NULL) AND (kind = ANY (ARRAY['INSURER_SURPLUS_IN'::"MoneyMovementKind", 'INSURER_SURPLUS_OUT'::"MoneyMovementKind"])))) AND ((NOT ("heldFor" IS DISTINCT FROM 'OFFICE'::"MoneyHolder")) = (kind = ANY (ARRAY['OTHER_PURPOSE_IN'::"MoneyMovementKind", 'OTHER_PURPOSE_OUT'::"MoneyMovementKind", 'EXCHANGE_DIFFERENCE'::"MoneyMovementKind", 'EXCHANGE_DIFFERENCE_CANCELLED'::"MoneyMovementKind"]))) AND ((kind = ANY (ARRAY['EXCHANGE_DIFFERENCE'::"MoneyMovementKind", 'EXCHANGE_DIFFERENCE_CANCELLED'::"MoneyMovementKind", 'INSURER_SURPLUS_IN'::"MoneyMovementKind", 'INSURER_SURPLUS_OUT'::"MoneyMovementKind", 'OTHER_PURPOSE_IN'::"MoneyMovementKind", 'OTHER_PURPOSE_OUT'::"MoneyMovementKind", 'PARTNER_SHARE_PAID'::"MoneyMovementKind", 'PARTNER_SHARE_PAID_RETURNED'::"MoneyMovementKind", 'PARTNER_SHARE_GIVEN_BACK'::"MoneyMovementKind", 'PARTNER_SHARE_GIVEN_BACK_CANCELLED'::"MoneyMovementKind"])) OR ("customerId" IS NOT NULL)) AND (("partnerId" IS NOT NULL) = (kind = ANY (ARRAY['PARTNER_SHARE_PAID'::"MoneyMovementKind", 'PARTNER_SHARE_PAID_RETURNED'::"MoneyMovementKind", 'PARTNER_SHARE_GIVEN_BACK'::"MoneyMovementKind", 'PARTNER_SHARE_GIVEN_BACK_CANCELLED'::"MoneyMovementKind"]))) AND (("partnerId" IS NULL) OR (("customerId" IS NULL) AND ("insurerId" IS NULL))) AND ((kind <> ALL (ARRAY['CLAIM_MONEY_IN'::"MoneyMovementKind", 'CLAIM_MONEY_IN_CANCELLED'::"MoneyMovementKind", 'CLAIM_MONEY_OUT'::"MoneyMovementKind", 'CLAIM_MONEY_OUT_RETURNED'::"MoneyMovementKind"])) OR ("claimId" IS NOT NULL)) AND ((kind <> ALL (ARRAY['REFUND_RETURNED'::"MoneyMovementKind", 'REFUND_FROM_INSURER_CANCELLED'::"MoneyMovementKind"])) OR ("refundId" IS NOT NULL)) AND ("voucherId" IS NOT NULL)));
CREATE UNIQUE INDEX "MoneyMovement_one_exchange_difference_per_paper" ON "MoneyMovement"("voucherId", "kind") WHERE "kind" IN ('EXCHANGE_DIFFERENCE', 'EXCHANGE_DIFFERENCE_CANCELLED');

CREATE OR REPLACE FUNCTION public.ledger_parts()
 RETURNS TABLE(kind "LedgerEventKind", "sourceId" text, part text, "ruleKind" "LedgerEventKind", "rulePart" text, amount numeric, currency text, "foreignAmount" numeric, "exchangeRate" numeric, "occurredOn" date, "recordedAt" timestamp without time zone, series "InvoiceSeries", "customerId" text, "insurerId" text, "policyId" text, "followsKind" "LedgerEventKind", "followsSourceId" text, waits text)
 LANGUAGE sql
 STABLE
AS $function$
  SELECT * FROM ledger_parts_of_the_office()
  UNION ALL
  SELECT CASE WHEN s."kind" = 'DUE' THEN 'PARTNER_SHARE_OWED' ELSE 'PARTNER_SHARE_CORRECTED' END::"LedgerEventKind", s."id", 'AMOUNT', 'PARTNER_SHARE_OWED', 'AMOUNT',
         s."partnerAmount", NULL, NULL, NULL, s."occurredOn", s."recordedAt", s."series", NULL, NULL, s."policyId",
         CASE WHEN s."originalId" IS NOT NULL THEN 'PARTNER_SHARE_OWED'::"LedgerEventKind" END, s."originalId", NULL
    FROM "PartnerShareMovement" s WHERE s."partnerAmount" <> 0
  UNION ALL
  SELECT k.kind::"LedgerEventKind", m."id", 'AMOUNT', k.rule::"LedgerEventKind", 'AMOUNT', k.sign * m."amount", NULL, NULL, NULL,
         ledger_jordan_day(m."occurredAt"), m."recordedAt", w."series", NULL, NULL, NULL,
         CASE WHEN o."id" IS NOT NULL THEN k.rule::"LedgerEventKind" END, o."id", NULL
    FROM "MoneyMovement" m JOIN "Voucher" w ON w."id" = m."voucherId"
    JOIN (VALUES ('PARTNER_SHARE_PAID', 'PARTNER_SHARE_PAID', 1, NULL), ('PARTNER_SHARE_PAID_RETURNED', 'PARTNER_SHARE_PAID', -1, 'PARTNER_SHARE_PAID'),
                 ('PARTNER_SHARE_GIVEN_BACK', 'PARTNER_SHARE_GIVEN_BACK', 1, NULL),
                 ('PARTNER_SHARE_GIVEN_BACK_CANCELLED', 'PARTNER_SHARE_GIVEN_BACK', -1, 'PARTNER_SHARE_GIVEN_BACK')) AS k(kind, rule, sign, opposes) ON k.kind = m."kind"::text
    LEFT JOIN LATERAL (SELECT x."id" FROM "MoneyMovement" x WHERE x."voucherId" = m."voucherId" AND x."kind"::text = k.opposes LIMIT 1) o ON TRUE
  UNION ALL
  -- Owner decision 252/3 — what a payment in another currency came to above or below what it settled.
  SELECT m."kind"::text::"LedgerEventKind", m."id", v.part, 'EXCHANGE_DIFFERENCE', v.part, CASE WHEN o."id" IS NULL THEN 1 ELSE -1 END * m."amount", NULL, NULL, NULL,
         ledger_jordan_day(m."occurredAt"), m."recordedAt", w."series", NULL, NULL, NULL,
         CASE WHEN o."id" IS NOT NULL THEN 'EXCHANGE_DIFFERENCE'::"LedgerEventKind" END, o."id", NULL
    FROM "MoneyMovement" m JOIN "Voucher" w ON w."id" = m."voucherId"
    LEFT JOIN LATERAL (SELECT x."id" FROM "MoneyMovement" x WHERE m."kind" = 'EXCHANGE_DIFFERENCE_CANCELLED' AND x."voucherId" = m."voucherId" AND x."kind" = 'EXCHANGE_DIFFERENCE' LIMIT 1) o ON TRUE
    CROSS JOIN LATERAL (SELECT CASE WHEN (m."toSide" = 'TRUST_ACCOUNT') = (o."id" IS NULL) THEN 'GAIN' ELSE 'LOSS' END AS part) v
   WHERE m."kind" IN ('EXCHANGE_DIFFERENCE', 'EXCHANGE_DIFFERENCE_CANCELLED')
$function$;
