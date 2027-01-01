-- Where module 14 meets module 17.

-- ════════ A change that added tax or fees alone ═════════════════════════════════════════════════════
-- An insurance company may confirm a change, or send a notice of one, that adds no premium and adds tax or fees. Its
-- own book says they are due, so the customer is billed them: the invoice is of the company's own figures.
CREATE OR REPLACE FUNCTION invoice_is_of_its_own_endorsement() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE e RECORD;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'an invoice keeps the endorsement it was raised for' USING ERRCODE = 'check_violation';
  END IF;
  SELECT x."policyId", x."organizationId", x."premiumAdjustment", x."discardedAt" INTO e FROM "Endorsement" x WHERE x."id" = NEW."endorsementId";
  IF e."policyId" IS DISTINCT FROM NEW."policyId" OR e."organizationId" <> NEW."organizationId"
     OR e."premiumAdjustment" < 0 OR e."premiumAdjustment" <> NEW."premiumAmount" OR e."discardedAt" IS NOT NULL
     OR (e."premiumAdjustment" = 0 AND NOT EXISTS (
           SELECT 1 FROM "GateChange" g WHERE g."officeEndorsementId" = NEW."endorsementId" AND g."state" = 'CONFIRMED'
              AND g."direction" = 'POSITIVE' AND g."total" > 0 AND g."total" = NEW."totalAmount")) THEN
    RAISE EXCEPTION 'the invoice of an endorsement is of its own policy and of what it added' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

-- ════════ A line of a transfer says that it is of an endorsement ════════════════════════════════════
-- Until now a policy had one invoice, and «instalment 1 of 1» named it. An endorsement has its own.
ALTER TABLE "GateTransferLine"
  ADD COLUMN "ofEndorsement" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "endorsementNumber" TEXT;

-- ════════ When a customer's file stops being in use ══════════════════════════════════════════════════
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
       -- The refund of an endorsement that was withdrawn is owed to nobody, and keeps no file open.
       AND e."discardedAt" IS NULL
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
