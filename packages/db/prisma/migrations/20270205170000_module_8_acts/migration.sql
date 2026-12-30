-- MODULE 8 — what its acts need beside the tables of `20270205110000_module_8_money`.

-- ════════ The twentieth maker/checker pair (owner decision 242/2) ════════
-- Whoever asks for a debt to be closed does not approve it, unless the office declared combined duties
-- and the act is written down.
ALTER TABLE "UncollectedDebtClosure" ADD COLUMN "combinedDutyActId" TEXT;
CREATE INDEX "UncollectedDebtClosure_combinedDutyActId_idx" ON "UncollectedDebtClosure"("combinedDutyActId");
ALTER TABLE "UncollectedDebtClosure" ADD CONSTRAINT "UncollectedDebtClosure_combinedDutyActId_fkey"
  FOREIGN KEY ("combinedDutyActId") REFERENCES "CombinedDutyAct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UncollectedDebtClosure" ADD CONSTRAINT "UncollectedDebtClosure_maker_checker_distinct"
  CHECK ("decidedByUserId" IS NULL OR "decidedByUserId" <> "requestedByUserId" OR "combinedDutyActId" IS NOT NULL);

-- An approved closing and the instalment's own mark are one fact: neither stands without the other.
CREATE FUNCTION "debt_closure_marks_its_instalment"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE "forInstalment" TEXT; marked BOOLEAN; approved BOOLEAN;
BEGIN
  IF TG_TABLE_NAME = 'InvoiceInstalment' THEN "forInstalment" := NEW."id"; ELSE "forInstalment" := NEW."instalmentId"; END IF;
  SELECT n."closedUncollectedAt" IS NOT NULL INTO marked FROM "InvoiceInstalment" n WHERE n."id" = "forInstalment";
  IF NOT FOUND THEN RETURN NULL; END IF;
  approved := EXISTS (SELECT 1 FROM "UncollectedDebtClosure" c WHERE c."instalmentId" = "forInstalment" AND c."decision" = 'APPROVED');
  IF marked <> approved THEN
    RAISE EXCEPTION 'instalment % is closed uncollected only by an approved request, and an approved request closes it', "forInstalment"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "UncollectedDebtClosure_marks_its_instalment"
  AFTER INSERT OR UPDATE ON "UncollectedDebtClosure"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "debt_closure_marks_its_instalment"();
CREATE CONSTRAINT TRIGGER "InvoiceInstalment_closed_only_by_an_approval"
  AFTER INSERT OR UPDATE OF "closedUncollectedAt" ON "InvoiceInstalment"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "debt_closure_marks_its_instalment"();

-- ════════ When a customer's file stops being in use ════════
-- The one function module 11 reads, from its latest text, with what this module adds.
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
                             > n."remittedPremium" + n."remittedTax" + n."remittedFees"))
    UNION SELECT d."customerId" FROM (
      -- Module 8: money of his that still stands in the trust account (a refund, claim money, a kept balance).
      SELECT m."customerId", sum(CASE WHEN m."toSide" = 'TRUST_ACCOUNT' THEN COALESCE(m."amountInJod", m."amount")
                                      ELSE -COALESCE(m."amountInJod", m."amount") END) AS held
        FROM "MoneyMovement" m
       WHERE m."organizationId" = p_org AND m."heldFor" = 'CUSTOMER'
         AND m."kind" IN ('REFUND_FROM_INSURER', 'REFUND', 'CLAIM_MONEY_IN', 'CLAIM_MONEY_OUT')
       GROUP BY 1) d WHERE d.held > 0
    UNION SELECT c."customerId" FROM "Cheque" c
     WHERE c."organizationId" = p_org AND c."direction" = 'INCOMING' AND c."status" IN ('RECEIVED', 'DEPOSITED')
    UNION SELECT p."customerId" FROM "Refund" f JOIN "Endorsement" e ON e."id" = f."endorsementId" JOIN "Policy" p ON p."id" = e."policyId"
     WHERE f."organizationId" = p_org AND f."paidAt" IS NULL
    UNION SELECT p."customerId" FROM "CommissionLedgerEntry" e JOIN "Policy" p ON p."id" = e."policyId"
     WHERE e."organizationId" = p_org AND e."status" = 'outstanding'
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

-- ════════ How many days before a cheque's date the finance page says it ════════
INSERT INTO "SlaPolicy"
  ("id", "organizationId", "policyCode", "policyName", "processType", "description",
   "durationValue", "durationUnit", "calendarOwner", "calendarType", "timezone",
   "sourceType", "status", "createdByUserId", "createdAt", "updatedAt", "effectiveFrom")
SELECT gen_random_uuid()::text, o."id", 'SLA-CHEQUE-DUE-ALERT', 'Alert before the date of a cheque', 'cheque_due_alert',
       'How many days before the date written on a cheque the finance page starts to say it. An office default (module 8 item 6), at least one.',
       3, 'CALENDAR_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY', 'ACTIVE',
       'migration:20270205170000', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM "Organization" o
 WHERE o."type" = 'BROKERAGE_OFFICE' AND o."id" <> '00000000-0000-0000-0000-000000000001'
   AND NOT EXISTS (SELECT 1 FROM "SlaPolicy" p WHERE p."organizationId" = o."id"
                    AND (p."processType" = 'cheque_due_alert' OR p."policyCode" = 'SLA-CHEQUE-DUE-ALERT'));

-- ════════ What a customer no longer owes, though nothing was received for it ════════
-- He paid the insurer himself (item 2), or two people closed it as never to be collected (item 15).
-- Every list of what is owed asks this one question, as at a day.
CREATE FUNCTION "instalment_owed_no_more"(p_instalment text, p_before timestamp)
RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM "DirectPremiumPayment" d WHERE d."instalmentId" = p_instalment AND d."paidOn" < p_before)
      OR EXISTS (SELECT 1 FROM "UncollectedDebtClosure" c
                  WHERE c."instalmentId" = p_instalment AND c."decision" = 'APPROVED' AND c."decidedAt" < p_before)
$$;

-- ════════ The insurer's credit may bring a refund's own amount to what it states ════════
-- An amount already approved is asked about again (the service clears the approval). A paid one stays,
-- save where the insurer then gives back more than was paid: it is open again for the rest.
CREATE FUNCTION "paid_refund_keeps_its_amount"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."paidAt" IS NOT NULL AND (NEW."amount" <> OLD."amount" OR NEW."paidAt" IS DISTINCT FROM OLD."paidAt")
     AND NOT (NEW."paidAt" IS NULL AND NEW."amount" > OLD."amount" AND OLD."creditPremium" IS NULL AND NEW."creditPremium" IS NOT NULL) THEN
    RAISE EXCEPTION 'a refund that was paid out keeps its amount and its day' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Refund_paid_keeps_its_amount" BEFORE UPDATE ON "Refund"
  FOR EACH ROW EXECUTE FUNCTION "paid_refund_keeps_its_amount"();
