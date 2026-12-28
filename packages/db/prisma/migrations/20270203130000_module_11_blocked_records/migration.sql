-- MODULE 11 ITEM 4 — A BLOCKED RECORD LEAVES DAILY WORK, WHICHEVER OF ITS IDS IS ASKED FOR.
--
-- «الحجب يشمل السجلات التسعة في المادة 17/أ، لا خمس فئات» (owner decision 240). The block is on the
-- customer's file, and every record of the nine hangs on it: a policy, a claim, a receipt, a complaint
-- or a paper reached by its own id is the same blocked file. This is the one place that says which.
-- Every record of `PATH_TO_CUSTOMER` (`blocked-record-scope.ts`) is here; its spec compares the two.
CREATE FUNCTION "blocked_customers_behind"(p_ids text[])
RETURNS TABLE ("customerId" text, "customerNumber" integer, "erased" boolean)
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  WITH pol AS (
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
    UNION SELECT r."opportunityId" FROM "Quotation" q JOIN "RFQ" r ON r."id" = q."rfqId" WHERE q."id" = ANY (p_ids)
    UNION SELECT r."opportunityId" FROM "ComparisonMatrix" m JOIN "RFQ" r ON r."id" = m."rfqId" WHERE m."id" = ANY (p_ids)
    UNION SELECT "opportunityId" FROM "Recommendation" WHERE "id" = ANY (p_ids)
    UNION SELECT "opportunityId" FROM "ClientDecision" WHERE "id" = ANY (p_ids)
  ), claims AS (
    SELECT "id" FROM "Claim" WHERE "id" = ANY (p_ids)
    UNION SELECT "claimId" FROM "Settlement" WHERE "id" = ANY (p_ids)
  ), inv AS (
    SELECT "id" FROM "Invoice" WHERE "id" = ANY (p_ids)
    UNION SELECT "invoiceId" FROM "Receipt" WHERE "id" = ANY (p_ids)
    UNION SELECT r."invoiceId" FROM "Remittance" m JOIN "Receipt" r ON r."id" = m."receiptId" WHERE m."id" = ANY (p_ids)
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
    UNION SELECT "customerId" FROM "RetentionCase" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "ScreeningOperationWarning" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "SoleBrokerAppointment" WHERE "id" = ANY (p_ids)
    UNION SELECT "customerId" FROM "Document" WHERE "id" = ANY (p_ids)
  )
  SELECT c."id", c."customerNumber", c."identityErasedAt" IS NOT NULL
    FROM "Customer" c
   WHERE c."id" IN (SELECT cid FROM who) AND (c."blockedOn" IS NOT NULL OR c."identityErasedAt" IS NOT NULL)
$$;

-- Work that arrives for a former customer opens his file the moment it is recorded, not the next
-- night: a claim on an ended policy, a complaint, a request, or the office writing that he came back.
CREATE FUNCTION "module11_new_work_opens_the_file"() RETURNS trigger AS $$
BEGIN
  UPDATE "Customer" SET "blockedOn" = NULL
   WHERE "id" = NEW."customerId" AND "blockedOn" IS NOT NULL AND "identityErasedAt" IS NULL;
  RETURN NULL;
END $$ LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp;
CREATE TRIGGER "Claim_opens_the_file" AFTER INSERT ON "Claim"
  FOR EACH ROW EXECUTE FUNCTION "module11_new_work_opens_the_file"();
CREATE TRIGGER "Complaint_opens_the_file" AFTER INSERT ON "Complaint"
  FOR EACH ROW EXECUTE FUNCTION "module11_new_work_opens_the_file"();
CREATE TRIGGER "ServiceRequest_opens_the_file" AFTER INSERT ON "ServiceRequest"
  FOR EACH ROW EXECUTE FUNCTION "module11_new_work_opens_the_file"();
CREATE TRIGGER "Opportunity_opens_the_file" AFTER INSERT ON "Opportunity"
  FOR EACH ROW EXECUTE FUNCTION "module11_new_work_opens_the_file"();
CREATE TRIGGER "Policy_opens_the_file" AFTER INSERT ON "Policy"
  FOR EACH ROW EXECUTE FUNCTION "module11_new_work_opens_the_file"();
CREATE TRIGGER "CustomerReturn_opens_the_file" AFTER INSERT ON "CustomerReturn"
  FOR EACH ROW EXECUTE FUNCTION "module11_new_work_opens_the_file"();
