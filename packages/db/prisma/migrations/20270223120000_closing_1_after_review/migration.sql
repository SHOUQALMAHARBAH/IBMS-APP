-- What an independent review of the closing stage found.

-- 🔴 WHOEVER PUT THE ISSUED COVER RIGHT IS NOT THE ONE WHO CHECKS IT. The check reads that cover, so the person who
-- wrote it last is on the other side of it, as the placer and the issuer are.
ALTER TABLE "Policy" ADD COLUMN "coverCorrectedByUserId" TEXT, ADD COLUMN "coverCorrectedAt" TIMESTAMP(3);
ALTER TABLE "Policy" ADD CONSTRAINT "Policy_cover_corrected_whole" CHECK (("coverCorrectedByUserId" IS NULL) = ("coverCorrectedAt" IS NULL));

-- A remittance the office paid out of its own money (owner decision 252/8) has no receipt behind it: its customer is
-- reached through its instalment, so his period counts it and his blocked file hides it. And an exemption of art. 15/د
-- reaches its customer through its request. Nothing else changed in the two.
CREATE OR REPLACE FUNCTION public.customer_erasure_standing(p_org text, p_customer text)
 RETURNS TABLE(standing text)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  ended date;
  st text;
  worst date;
  missing boolean;
BEGIN
  SELECT r."state", r."endedOn" INTO st, ended FROM "customer_relationship"(p_org) r WHERE r."customerId" = p_customer;
  IF st IS NULL THEN
    RETURN QUERY SELECT 'NOT_FOUND'::text; RETURN;
  END IF;
  IF "customer_is_under_hold"(p_org, p_customer) THEN
    RETURN QUERY SELECT 'COURT_HOLD'::text; RETURN;
  END IF;
  IF st <> 'ENDED' THEN
    RETURN QUERY SELECT 'NOT_DUE'::text; RETURN;
  END IF;

  WITH held AS (
    -- One line per kind of record he really has, and the day its own period starts.
    SELECT 'CustomerFile'::text AS category, ended AS starts
    UNION ALL SELECT 'KYCRecord', ended WHERE EXISTS (SELECT 1 FROM "KYCRecord" k WHERE k."customerId" = p_customer)
    UNION ALL SELECT 'AmlOperation', ended WHERE EXISTS (SELECT 1 FROM "Policy" p WHERE p."customerId" = p_customer)
    UNION ALL SELECT 'InsuranceContract', ended WHERE EXISTS (SELECT 1 FROM "Policy" p WHERE p."customerId" = p_customer)
    UNION ALL SELECT 'Mandate', ended WHERE EXISTS (SELECT 1 FROM "Mandate" m WHERE m."customerId" = p_customer)
    UNION ALL SELECT 'Correspondence', ended WHERE EXISTS (SELECT 1 FROM "CommunicationLog" l WHERE l."customerId" = p_customer)
    UNION ALL SELECT 'InsuranceApplication', ended
      WHERE EXISTS (SELECT 1 FROM "RFQ" r JOIN "Opportunity" o ON o."id" = r."opportunityId" WHERE o."customerId" = p_customer)
    UNION ALL SELECT 'Complaint', GREATEST(ended, max(c."closedAt")::date) FROM "Complaint" c
      WHERE c."customerId" = p_customer HAVING count(*) > 0
    UNION ALL SELECT 'Receipt', GREATEST(ended, max(r."receivedAt")::date) FROM "Receipt" r
      JOIN "Invoice" i ON i."id" = r."invoiceId" WHERE i."customerId" = p_customer HAVING count(*) > 0
    UNION ALL SELECT 'Remittance', GREATEST(ended, max(m."remittedAt")::date) FROM "Remittance" m
      JOIN "InvoiceInstalment" n ON n."id" = m."instalmentId" JOIN "Invoice" i ON i."id" = n."invoiceId"
      WHERE i."customerId" = p_customer HAVING count(*) > 0
    UNION ALL SELECT 'Settlement', GREATEST(ended, max(s."clientPaymentConfirmedAt")::date) FROM "Settlement" s
      JOIN "Claim" c ON c."id" = s."claimId" WHERE c."customerId" = p_customer HAVING count(*) > 0
    UNION ALL SELECT 'CommissionLedgerEntry', GREATEST(ended, max(e."paidAt")::date) FROM "CommissionLedgerEntry" e
      JOIN "Policy" p ON p."id" = e."policyId" WHERE p."customerId" = p_customer HAVING count(*) > 0
  ), clocks AS (
    SELECT h.category, h.starts,
           CASE WHEN s."confirmedByLegalCounselAt" IS NULL THEN NULL
                -- «خمس سنوات على الأقل»: no row can bring these below five years.
                WHEN h.category IN ('CustomerFile', 'KYCRecord', 'AmlOperation') THEN GREATEST(s."retentionPeriodMonths", 60)
                ELSE s."retentionPeriodMonths" END AS months
      FROM held h
      LEFT JOIN "RetentionScheduleItem" s ON s."organizationId" = p_org AND s."recordCategory" = h.category
  )
  SELECT bool_or(k.months IS NULL), max((k.starts + make_interval(months => k.months))::date)
    INTO missing, worst FROM clocks k;

  -- What the officer sent to the Unit is kept five years from its own day; so is what he filed. An
  -- undecided report ends never. The answer is the same NOT_DUE as every other.
  -- An aggregate without GROUP BY always answers one row, so a customer nobody reported keeps the clock
  -- he has: GREATEST passes over a null, and COALESCE makes «no report» a plain false.
  SELECT GREATEST(worst, max((COALESCE(r."unitNotifiedAt", r."decidedAt") + interval '60 months')::date)),
         missing OR COALESCE(bool_or(r."decision" IS NULL OR (r."decision" = 'NOTIFY_UNIT' AND r."unitNotifiedAt" IS NULL)), false)
    INTO worst, missing
    FROM "SuspicionReport" r WHERE r."customerId" = p_customer;

  IF missing OR worst IS NULL OR worst > "today_in_jordan"()
     OR EXISTS (
       SELECT 1 FROM "RetentionExtension" x
         LEFT JOIN "ConsentRecord" cr ON cr."id" = x."consentRecordId"
        WHERE x."organizationId" = p_org AND x."extendedUntil" > now()
          AND (x."basis" <> 'CUSTOMER_EXPLICIT_CONSENT'
               OR (cr."granted" AND cr."withdrawnAt" IS NULL AND (cr."validUntil" IS NULL OR cr."validUntil" >= "today_in_jordan"())))
          AND (x."recordId" = p_customer
               OR x."recordId" IN (SELECT k."id" FROM "KYCRecord" k WHERE k."customerId" = p_customer
                             UNION SELECT p."id" FROM "Policy" p WHERE p."customerId" = p_customer
                             UNION SELECT c."id" FROM "Complaint" c WHERE c."customerId" = p_customer
                             UNION SELECT r."id" FROM "Receipt" r JOIN "Invoice" i ON i."id" = r."invoiceId" WHERE i."customerId" = p_customer
                             UNION SELECT m."id" FROM "Remittance" m JOIN "InvoiceInstalment" n ON n."id" = m."instalmentId" JOIN "Invoice" i ON i."id" = n."invoiceId" WHERE i."customerId" = p_customer
                             UNION SELECT s."id" FROM "Settlement" s JOIN "Claim" c ON c."id" = s."claimId" WHERE c."customerId" = p_customer
                             UNION SELECT e."id" FROM "CommissionLedgerEntry" e JOIN "Policy" p ON p."id" = e."policyId" WHERE p."customerId" = p_customer))
     ) THEN
    RETURN QUERY SELECT 'NOT_DUE'::text; RETURN;
  END IF;
  RETURN QUERY SELECT 'DUE'::text;
END $function$
;

CREATE OR REPLACE FUNCTION public.blocked_customers_behind(p_ids text[])
 RETURNS TABLE("customerId" text, "customerNumber" integer, erased boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  WITH gate AS (
    SELECT "id" FROM "GateRequest" WHERE "id" = ANY (p_ids)
    UNION SELECT "gateRequestId" FROM "GateInformationRequest" WHERE "id" = ANY (p_ids)
    UNION SELECT "gateRequestId" FROM "GateQuotation" WHERE "id" = ANY (p_ids)
    UNION SELECT "gateRequestId" FROM "GateApplication" WHERE "id" = ANY (p_ids)
    UNION SELECT "gateRequestId" FROM "GatePolicy" WHERE "id" = ANY (p_ids)
    UNION SELECT "gateRequestId" FROM "GateDocument" WHERE "id" = ANY (p_ids)
    UNION SELECT "gateRequestId" FROM "GateChange" WHERE "id" = ANY (p_ids)
    UNION SELECT "gateRequestId" FROM "GateRenewalNotice" WHERE "id" = ANY (p_ids)
    UNION SELECT "gateRequestId" FROM "GateCompanyNotice" WHERE "id" = ANY (p_ids)
  ), pol AS (
    SELECT "id" FROM "Policy" WHERE "id" = ANY (p_ids)
    UNION SELECT "policyId" FROM "Endorsement" WHERE "id" = ANY (p_ids)
    UNION SELECT "policyId" FROM "RenewalCase" WHERE "id" = ANY (p_ids)
    UNION SELECT "policyId" FROM "CoverNote" WHERE "id" = ANY (p_ids)
    UNION SELECT "policyId" FROM "CommissionLedgerEntry" WHERE "id" = ANY (p_ids)
    UNION SELECT e."policyId" FROM "Refund" f JOIN "Endorsement" e ON e."id" = f."endorsementId" WHERE f."id" = ANY (p_ids)
    UNION SELECT "policyId" FROM "Document" WHERE "id" = ANY (p_ids) AND "policyId" IS NOT NULL
  ), opp AS (
    SELECT "id" FROM "Opportunity" WHERE "id" = ANY (p_ids)
    UNION SELECT "opportunityId" FROM "RFQ" WHERE "id" = ANY (p_ids)
    UNION SELECT r."opportunityId" FROM "RfqArticle15DExemption" x JOIN "RFQ" r ON r."id" = x."rfqId" WHERE x."id" = ANY (p_ids)
    UNION SELECT r."opportunityId" FROM "Quotation" q JOIN "RFQ" r ON r."id" = q."rfqId" WHERE q."id" = ANY (p_ids)
    UNION SELECT r."opportunityId" FROM "ComparisonMatrix" m JOIN "RFQ" r ON r."id" = m."rfqId" WHERE m."id" = ANY (p_ids)
    UNION SELECT "opportunityId" FROM "Recommendation" WHERE "id" = ANY (p_ids)
    UNION SELECT "opportunityId" FROM "ClientDecision" WHERE "id" = ANY (p_ids)
    UNION SELECT r."opportunityId" FROM "RFQInsurer" l JOIN "RFQ" r ON r."id" = l."rfqId"
           WHERE l."id" = ANY (p_ids)
              OR l."id" IN (SELECT g."rfqInsurerId" FROM "GateRequest" g WHERE g."id" IN (SELECT "id" FROM gate))
  ), claims AS (
    SELECT "id" FROM "Claim" WHERE "id" = ANY (p_ids)
    UNION SELECT "claimId" FROM "Settlement" WHERE "id" = ANY (p_ids)
  ), inv AS (
    SELECT "id" FROM "Invoice" WHERE "id" = ANY (p_ids)
    UNION SELECT "invoiceId" FROM "Receipt" WHERE "id" = ANY (p_ids)
    UNION SELECT n."invoiceId" FROM "Remittance" m JOIN "InvoiceInstalment" n ON n."id" = m."instalmentId" WHERE m."id" = ANY (p_ids)
  ), risk AS (
    SELECT "id" FROM "RiskProfile" WHERE "id" = ANY (p_ids)
    UNION SELECT "riskProfileId" FROM "NeedsAssessment" WHERE "id" = ANY (p_ids)
    UNION SELECT "riskProfileId" FROM "InsuranceProgram" WHERE "id" = ANY (p_ids)
  ), kyc AS (
    SELECT "id" FROM "KYCRecord" WHERE "id" = ANY (p_ids)
    UNION SELECT "kycRecordId" FROM "RiskRatingReview" WHERE "id" = ANY (p_ids)
  ), who AS (
    SELECT "id" AS cid FROM "Customer" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "Policy" WHERE "id" IN (SELECT "id" FROM pol)
    UNION SELECT "customerId" FROM "Opportunity" WHERE "id" IN (SELECT "id" FROM opp)
    UNION SELECT "customerId" FROM "Claim" WHERE "id" IN (SELECT "id" FROM claims)
    UNION SELECT "customerId" FROM "Invoice" WHERE "id" IN (SELECT "id" FROM inv)
    UNION SELECT "customerId" FROM "RiskProfile" WHERE "id" IN (SELECT "id" FROM risk)
    UNION SELECT "customerId" FROM "KYCRecord" WHERE "id" IN (SELECT "id" FROM kyc)
    UNION SELECT "customerId" FROM "Mandate" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "MandateWarning" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "Interaction" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "CommunicationLog" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "Complaint" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "ServiceRequest" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "BrokerArrival" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "CoBrokerageAgreement" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "CrossSellOpportunity" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "UpSellRecommendation" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "CustomerDeparture" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "CustomerFeedback" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "CustomerPepDeclaration" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "CustomerScreeningNotDoneReason" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "InsuredPerson" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "UltimateBeneficialOwner" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "PolicyHeldThroughAnotherBroker" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "PrivacyNoticeDelivery" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "CustomerMessage" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "CustomerStatement" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "CustomerChannelConsent" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "RetentionCase" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "ScreeningOperationWarning" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "SoleBrokerAppointment" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "Document" WHERE "id" = ANY (p_ids)
  )
  SELECT c."id", c."customerNumber", c."identityErasedAt" IS NOT NULL
    FROM "Customer" c
   WHERE c."id" IN (SELECT cid FROM who) AND (c."blockedOn" IS NOT NULL OR c."identityErasedAt" IS NOT NULL)
$function$
;
