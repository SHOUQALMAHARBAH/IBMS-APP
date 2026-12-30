-- MODULE 19, PART 2 — THE INSURER'S PORTAL: ISSUING (OWNER DECISIONS 200/2, 212, 222, 225, 241, 243/5).
--
-- Five gate tables more (what crossed between one office and one company) and two tables of the
-- company's own. The pattern is part 1's, and so is its rule: ⛔ NO EXISTING POLICY IS WIDENED. The read
-- policy of the six gate tables of part 1 is NARROWED for the office alone, see «ERASURE» below.
--
-- 🔴 AND ONE THING OF MODULE 11 IS PUT RIGHT HERE. The erasure of a customer in the OFFICE wrote over
-- the gate tables of part 1 too, which are the company's own record of what it received. The owner's
-- word is that an erasure in the office does not reach it.
-- CreateEnum
CREATE TYPE "RecordSource" AS ENUM ('RECORDED_BY_OFFICE', 'INSURER_PORTAL');

-- CreateEnum
CREATE TYPE "GateDocumentPurpose" AS ENUM ('POLICY_FILE', 'REQUESTED_PAPER', 'CHANGE_FILE');

-- CreateEnum
CREATE TYPE "GateDeliveryOutcome" AS ENUM ('DELIVERED', 'FAILED');

-- CreateEnum
CREATE TYPE "GateChangeState" AS ENUM ('SENT', 'CONFIRMED', 'REFUSED');

-- AlterEnum
ALTER TYPE "DocumentCategory" ADD VALUE 'COMPANY_PORTAL_PAPER';

-- AlterEnum
ALTER TYPE "GateRequestState" ADD VALUE 'ISSUANCE_PENDING';
ALTER TYPE "GateRequestState" ADD VALUE 'POLICY_ISSUED';
ALTER TYPE "GateRequestState" ADD VALUE 'SENT_TO_BROKER';
ALTER TYPE "GateRequestState" ADD VALUE 'COMPLETED';

-- AlterTable
ALTER TYPE "DataTransferKind" ADD VALUE 'POLICY_CHANGE';

ALTER TABLE "Policy" ADD COLUMN     "gatePolicyId" TEXT,
ADD COLUMN     "source" "RecordSource" NOT NULL DEFAULT 'RECORDED_BY_OFFICE';

-- AlterTable
ALTER TABLE "RenewalInsurerNotice" ADD COLUMN     "conditions" TEXT,
ADD COLUMN     "fees" DECIMAL(18,3),
ADD COLUMN     "gateNoticeId" TEXT,
ADD COLUMN     "sentAt" TIMESTAMP(3),
ADD COLUMN     "source" "RecordSource" NOT NULL DEFAULT 'RECORDED_BY_OFFICE',
ADD COLUMN     "taxes" DECIMAL(18,3);

-- AlterTable
ALTER TABLE "GateRequest" ADD COLUMN     "officeErasedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "GateQuotation" ADD COLUMN     "customerAgreedAt" TIMESTAMP(3),
ADD COLUMN     "customerAgreedByName" TEXT;

-- An amended quotation may change the period the office asked for (a difference is issued only after a
-- recorded amendment and a new approval).
ALTER TABLE "GateQuotation" ADD COLUMN "periodStart" DATE, ADD COLUMN "periodEnd" DATE,
  ADD CONSTRAINT "GateQuotation_period_is_whole"
  CHECK (("periodStart" IS NULL) = ("periodEnd" IS NULL) AND ("periodEnd" IS NULL OR "periodEnd" > "periodStart"));
ALTER TABLE "CompanyQuotationDraft" ADD COLUMN "periodStart" DATE, ADD COLUMN "periodEnd" DATE,
  ADD CONSTRAINT "CompanyQuotationDraft_period_is_whole"
  CHECK (("periodStart" IS NULL) = ("periodEnd" IS NULL) AND ("periodEnd" IS NULL OR "periodEnd" > "periodStart"));

-- Owner decision 200/2 — a company states its own weekly days off, and the offices linked to it count on them.
ALTER TABLE "Organization" ADD COLUMN "companyRestDays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
  ADD CONSTRAINT "Organization_company_rest_days_are_days"
  CHECK ("companyRestDays" <@ ARRAY[0,1,2,3,4,5,6] AND cardinality("companyRestDays") < 7
         AND (cardinality("companyRestDays") = 0 OR "type" = 'INSURANCE_COMPANY'));

-- AlterTable
ALTER TABLE "GateApplication" ADD COLUMN     "requestedEnd" DATE,
ADD COLUMN     "requestedStart" DATE;

-- CreateTable
CREATE TABLE "GatePolicy" (
    "id" TEXT NOT NULL,
    "officeOrganizationId" TEXT NOT NULL,
    "companyOrganizationId" TEXT NOT NULL,
    "gateRequestId" TEXT NOT NULL,
    "gateQuotationId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "policyNumber" TEXT NOT NULL,
    "issuedOn" DATE NOT NULL,
    "inceptionDate" DATE NOT NULL,
    "expiryDate" DATE NOT NULL,
    "premium" DECIMAL(18,3) NOT NULL,
    "taxes" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "fees" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "total" DECIMAL(18,3) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'JOD',
    "sumsInsured" JSONB,
    "namedPerils" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "extensions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "limits" JSONB,
    "deductible" DECIMAL(18,3),
    "exclusions" TEXT,
    "conditions" TEXT,
    "content" JSONB NOT NULL,
    "parties" JSONB NOT NULL,
    "instalments" JSONB NOT NULL,
    "splitReason" TEXT,
    "correctionNote" TEXT,
    "issuedByUserId" TEXT NOT NULL,
    "issuedByName" TEXT,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deliveredAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "acceptedByName" TEXT,
    "officePolicyId" TEXT,
    "returnedAt" TIMESTAMP(3),
    "returnedByName" TEXT,
    "returnReason" TEXT,

    CONSTRAINT "GatePolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GateDelivery" (
    "id" TEXT NOT NULL,
    "officeOrganizationId" TEXT NOT NULL,
    "companyOrganizationId" TEXT NOT NULL,
    "gateRequestId" TEXT NOT NULL,
    "gatePolicyId" TEXT NOT NULL,
    "gateDocumentId" TEXT,
    "outcome" "GateDeliveryOutcome" NOT NULL,
    "failureKind" TEXT,
    "attemptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GateDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GateDocument" (
    "id" TEXT NOT NULL,
    "officeOrganizationId" TEXT NOT NULL,
    "companyOrganizationId" TEXT NOT NULL,
    "gateRequestId" TEXT NOT NULL,
    "uploadedBySide" "GateActorSide" NOT NULL,
    "purpose" "GateDocumentPurpose" NOT NULL,
    "label" TEXT NOT NULL,
    "isMedical" BOOLEAN NOT NULL DEFAULT false,
    "gatePolicyId" TEXT,
    "gateInformationRequestId" TEXT,
    "gateChangeId" TEXT,
    "fileName" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "encryptionKeyId" TEXT NOT NULL,
    "uploadedByUserId" TEXT NOT NULL,
    "uploadedByName" TEXT,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GateDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GateChange" (
    "id" TEXT NOT NULL,
    "officeOrganizationId" TEXT NOT NULL,
    "companyOrganizationId" TEXT NOT NULL,
    "gateRequestId" TEXT NOT NULL,
    "gatePolicyId" TEXT NOT NULL,
    "officeEndorsementId" TEXT NOT NULL,
    "isCancellation" BOOLEAN NOT NULL,
    "direction" "EndorsementType" NOT NULL,
    "changeType" TEXT NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "requestedCoverage" JSONB,
    "newBeneficiaries" JSONB,
    "reason" TEXT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentByUserId" TEXT NOT NULL,
    "sentByName" TEXT,
    "state" "GateChangeState" NOT NULL DEFAULT 'SENT',
    "endorsementNumber" TEXT,
    "issuedOn" DATE,
    "premium" DECIMAL(18,3),
    "taxes" DECIMAL(18,3),
    "fees" DECIMAL(18,3),
    "total" DECIMAL(18,3),
    "refusalReason" TEXT,
    "answeredAt" TIMESTAMP(3),
    "answeredByUserId" TEXT,
    "answeredByName" TEXT,
    "landedAt" TIMESTAMP(3),

    CONSTRAINT "GateChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GateRenewalNotice" (
    "id" TEXT NOT NULL,
    "officeOrganizationId" TEXT NOT NULL,
    "companyOrganizationId" TEXT NOT NULL,
    "gateRequestId" TEXT NOT NULL,
    "gatePolicyId" TEXT NOT NULL,
    "wishesToRenew" BOOLEAN NOT NULL,
    "premium" DECIMAL(18,3),
    "taxes" DECIMAL(18,3),
    "fees" DECIMAL(18,3),
    "total" DECIMAL(18,3),
    "sumsInsured" JSONB,
    "namedPerils" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "extensions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "limits" JSONB,
    "deductible" DECIMAL(18,3),
    "exclusions" TEXT,
    "conditions" TEXT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentByUserId" TEXT NOT NULL,
    "sentByName" TEXT,

    CONSTRAINT "GateRenewalNotice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyPolicyDraft" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "gateRequestId" TEXT NOT NULL,
    "form" JSONB NOT NULL,
    "fileDocumentId" TEXT,
    "startedByUserId" TEXT NOT NULL,
    "updatedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyPolicyDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyReceipt" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "gatePolicyId" TEXT NOT NULL,
    "amount" DECIMAL(18,3) NOT NULL,
    "receivedOn" DATE NOT NULL,
    "reference" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" TIMESTAMP(3),
    "withdrawnByUserId" TEXT,
    "withdrawnReason" TEXT,

    CONSTRAINT "CompanyReceipt_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "GatePolicy_companyOrganizationId_policyNumber_idx" ON "GatePolicy"("companyOrganizationId", "policyNumber");
CREATE INDEX "GatePolicy_officeOrganizationId_idx" ON "GatePolicy"("officeOrganizationId");
CREATE UNIQUE INDEX "GatePolicy_gateRequestId_versionNumber_key" ON "GatePolicy"("gateRequestId", "versionNumber");
CREATE INDEX "GateDelivery_gatePolicyId_attemptedAt_idx" ON "GateDelivery"("gatePolicyId", "attemptedAt");
CREATE INDEX "GateDelivery_companyOrganizationId_idx" ON "GateDelivery"("companyOrganizationId");
CREATE INDEX "GateDelivery_officeOrganizationId_idx" ON "GateDelivery"("officeOrganizationId");
CREATE INDEX "GateDocument_gateRequestId_idx" ON "GateDocument"("gateRequestId");
CREATE INDEX "GateDocument_gatePolicyId_idx" ON "GateDocument"("gatePolicyId");
CREATE INDEX "GateDocument_companyOrganizationId_idx" ON "GateDocument"("companyOrganizationId");
CREATE INDEX "GateDocument_officeOrganizationId_idx" ON "GateDocument"("officeOrganizationId");
CREATE UNIQUE INDEX "GateChange_officeEndorsementId_key" ON "GateChange"("officeEndorsementId");
CREATE INDEX "GateChange_gateRequestId_idx" ON "GateChange"("gateRequestId");
CREATE INDEX "GateChange_companyOrganizationId_state_idx" ON "GateChange"("companyOrganizationId", "state");
CREATE INDEX "GateChange_officeOrganizationId_idx" ON "GateChange"("officeOrganizationId");
CREATE INDEX "GateRenewalNotice_gatePolicyId_sentAt_idx" ON "GateRenewalNotice"("gatePolicyId", "sentAt");
CREATE INDEX "GateRenewalNotice_companyOrganizationId_idx" ON "GateRenewalNotice"("companyOrganizationId");
CREATE INDEX "GateRenewalNotice_officeOrganizationId_idx" ON "GateRenewalNotice"("officeOrganizationId");
CREATE UNIQUE INDEX "CompanyPolicyDraft_gateRequestId_key" ON "CompanyPolicyDraft"("gateRequestId");
CREATE INDEX "CompanyPolicyDraft_organizationId_idx" ON "CompanyPolicyDraft"("organizationId");
CREATE INDEX "CompanyReceipt_organizationId_idx" ON "CompanyReceipt"("organizationId");
CREATE INDEX "CompanyReceipt_gatePolicyId_idx" ON "CompanyReceipt"("gatePolicyId");
CREATE UNIQUE INDEX "Policy_gatePolicyId_key" ON "Policy"("gatePolicyId");
CREATE UNIQUE INDEX "RenewalInsurerNotice_gateNoticeId_key" ON "RenewalInsurerNotice"("gateNoticeId");

ALTER TABLE "GatePolicy" ADD CONSTRAINT "GatePolicy_gateRequestId_fkey" FOREIGN KEY ("gateRequestId") REFERENCES "GateRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GatePolicy" ADD CONSTRAINT "GatePolicy_gateQuotationId_fkey" FOREIGN KEY ("gateQuotationId") REFERENCES "GateQuotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GateDelivery" ADD CONSTRAINT "GateDelivery_gatePolicyId_fkey" FOREIGN KEY ("gatePolicyId") REFERENCES "GatePolicy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GateDocument" ADD CONSTRAINT "GateDocument_gateRequestId_fkey" FOREIGN KEY ("gateRequestId") REFERENCES "GateRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GateDocument" ADD CONSTRAINT "GateDocument_gatePolicyId_fkey" FOREIGN KEY ("gatePolicyId") REFERENCES "GatePolicy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GateDocument" ADD CONSTRAINT "GateDocument_gateInformationRequestId_fkey" FOREIGN KEY ("gateInformationRequestId") REFERENCES "GateInformationRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GateDocument" ADD CONSTRAINT "GateDocument_gateChangeId_fkey" FOREIGN KEY ("gateChangeId") REFERENCES "GateChange"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GateChange" ADD CONSTRAINT "GateChange_gateRequestId_fkey" FOREIGN KEY ("gateRequestId") REFERENCES "GateRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GateChange" ADD CONSTRAINT "GateChange_gatePolicyId_fkey" FOREIGN KEY ("gatePolicyId") REFERENCES "GatePolicy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GateRenewalNotice" ADD CONSTRAINT "GateRenewalNotice_gateRequestId_fkey" FOREIGN KEY ("gateRequestId") REFERENCES "GateRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GateRenewalNotice" ADD CONSTRAINT "GateRenewalNotice_gatePolicyId_fkey" FOREIGN KEY ("gatePolicyId") REFERENCES "GatePolicy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CompanyPolicyDraft" ADD CONSTRAINT "CompanyPolicyDraft_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CompanyReceipt" ADD CONSTRAINT "CompanyReceipt_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Row security: the two company tables, then the five gate tables.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE "CompanyPolicyDraft" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CompanyPolicyDraft" FORCE ROW LEVEL SECURITY;
CREATE POLICY "CompanyPolicyDraft_tenant_isolation" ON "CompanyPolicyDraft"
  USING ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "CompanyReceipt" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CompanyReceipt" FORCE ROW LEVEL SECURITY;
CREATE POLICY "CompanyReceipt_tenant_isolation" ON "CompanyReceipt"
  USING ("organizationId" = current_setting('app.current_org_id', true));

-- ERASURE. The office stops seeing a request, and everything on it, from the moment it erased the
-- customer; the company goes on seeing its own record. One column on the request decides it, and a child
-- row asks whether its request can be seen at all.
DROP POLICY "GateRequest_two_party_read" ON "GateRequest";
CREATE POLICY "GateRequest_two_party_read" ON "GateRequest" FOR SELECT USING (
  "companyOrganizationId" = "gate_current_org"()
  OR ("officeOrganizationId" = "gate_current_org"()
      -- The erasure itself must see the row it is stamping.
      AND ("officeErasedAt" IS NULL OR "erasure_is_running"('GateRequest', "id"))));

DO $$
DECLARE
  t text;
  spec text[];
  specs text[][] := ARRAY[
    ARRAY['GateRequestEvent',        'kept', 'kept'],
    ARRAY['GateInformationRequest',  'kept', 'kept'],
    ARRAY['GateQuotation',           'kept', 'kept'],
    ARRAY['GateApplication',         'kept', 'kept'],
    ARRAY['GateApplicationResponse', 'kept', 'kept'],
    -- table, who may INSERT, who may UPDATE
    ARRAY['GatePolicy',              'company', 'office'],
    ARRAY['GateDelivery',            'office',  'nobody'],
    ARRAY['GateDocument',            'either',  'nobody'],
    ARRAY['GateChange',              'office',  'either'],
    ARRAY['GateRenewalNotice',       'company', 'nobody']
  ];
  either text := '("officeOrganizationId" = "gate_current_org"() OR "companyOrganizationId" = "gate_current_org"())';
  office text := '("officeOrganizationId" = "gate_current_org"())';
  company text := '("companyOrganizationId" = "gate_current_org"())';
  parent text;
  ins text;
  upd text;
BEGIN
  FOREACH spec SLICE 1 IN ARRAY specs LOOP
    t := spec[1];
    IF spec[2] = 'kept' THEN
      EXECUTE format('DROP POLICY %I ON %I', t || '_two_party_read', t);
    ELSE
      EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    END IF;
    parent := CASE t WHEN 'GateApplicationResponse'
      THEN format('EXISTS (SELECT 1 FROM "GateApplication" p WHERE p."id" = %I."gateApplicationId")', t)
      ELSE format('EXISTS (SELECT 1 FROM "GateRequest" p WHERE p."id" = %I."gateRequestId")', t) END;
    EXECUTE format('CREATE POLICY %I ON %I FOR SELECT USING (%s OR (%s AND %s))',
                   t || '_two_party_read', t, company, office, parent);
    IF spec[2] <> 'kept' THEN
      ins := CASE spec[2] WHEN 'office' THEN office WHEN 'company' THEN company ELSE either END;
      EXECUTE format('CREATE POLICY %I ON %I FOR INSERT WITH CHECK %s', t || '_insert_by_' || spec[2], t, ins);
      IF spec[3] <> 'nobody' THEN
        upd := CASE spec[3] WHEN 'office' THEN office WHEN 'company' THEN company ELSE either END;
        EXECUTE format('CREATE POLICY %I ON %I FOR UPDATE USING %s WITH CHECK %s',
                       t || '_update_by_' || spec[3], t, upd, upd);
      END IF;
      EXECUTE format('CREATE TRIGGER %I BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION "gate_child_matches_its_request"()',
                     t || '_matches_request', t);
    END IF;
  END LOOP;
END $$;

-- What a row names besides its request belongs to the same request.
CREATE FUNCTION "gate_names_one_request"() RETURNS trigger AS $$
DECLARE
  j jsonb := to_jsonb(NEW);
  pair text[];
  id text;
  ok boolean;
BEGIN
  FOREACH pair SLICE 1 IN ARRAY ARRAY[
    ARRAY['gatePolicyId', 'GatePolicy'], ARRAY['gateQuotationId', 'GateQuotation'],
    ARRAY['gateInformationRequestId', 'GateInformationRequest'], ARRAY['gateChangeId', 'GateChange'],
    ARRAY['gateDocumentId', 'GateDocument']] LOOP
    id := j ->> pair[1];
    CONTINUE WHEN id IS NULL;
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I x WHERE x."id" = $1 AND x."gateRequestId" = $2)', pair[2])
      INTO ok USING id, j ->> 'gateRequestId';
    IF NOT ok THEN
      RAISE EXCEPTION '%: "%" names a row of another request', TG_TABLE_NAME, pair[1] USING ERRCODE = 'restrict_violation';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "GatePolicy_names_one_request" BEFORE INSERT ON "GatePolicy"
  FOR EACH ROW EXECUTE FUNCTION "gate_names_one_request"();
CREATE TRIGGER "GateDelivery_names_one_request" BEFORE INSERT ON "GateDelivery"
  FOR EACH ROW EXECUTE FUNCTION "gate_names_one_request"();
CREATE TRIGGER "GateDocument_names_one_request" BEFORE INSERT ON "GateDocument"
  FOR EACH ROW EXECUTE FUNCTION "gate_names_one_request"();
CREATE TRIGGER "GateChange_names_one_request" BEFORE INSERT ON "GateChange"
  FOR EACH ROW EXECUTE FUNCTION "gate_names_one_request"();
CREATE TRIGGER "GateRenewalNotice_names_one_request" BEFORE INSERT ON "GateRenewalNotice"
  FOR EACH ROW EXECUTE FUNCTION "gate_names_one_request"();

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- ⛔ «NO POLICY WITHOUT A LINKED REQUEST, A VALID QUOTATION AND THE CUSTOMER'S CHOICE»
-- The api answers each of these by name first; this is what stands when two things happen at once.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
CREATE FUNCTION "GatePolicy_may_be_issued"() RETURNS trigger AS $$
DECLARE
  st text;
  q record;
  agreed timestamp;
BEGIN
  -- Two policies issued at one moment with one number: the second waits here and then sees the first.
  PERFORM pg_advisory_xact_lock(hashtextextended('gate-policy-number:' || NEW."companyOrganizationId", 0));
  IF EXISTS (SELECT 1 FROM "GatePolicy" p
              WHERE p."companyOrganizationId" = NEW."companyOrganizationId" AND p."gateRequestId" <> NEW."gateRequestId"
                AND lower(btrim(p."policyNumber")) = lower(btrim(NEW."policyNumber"))) THEN
    RAISE EXCEPTION 'GatePolicy_number_already_used: %', NEW."policyNumber" USING ERRCODE = 'unique_violation';
  END IF;
  -- The request is held: the office's return and the company's issue do not pass each other.
  SELECT r."state"::text INTO st FROM "GateRequest" r WHERE r."id" = NEW."gateRequestId" FOR UPDATE;
  IF st IS DISTINCT FROM 'ISSUANCE_PENDING' THEN
    RAISE EXCEPTION 'GatePolicy: a policy is issued on a request the customer chose and the company has begun to issue, not on %', st
      USING ERRCODE = 'restrict_violation';
  END IF;
  SELECT * INTO q FROM "GateQuotation" x WHERE x."gateRequestId" = NEW."gateRequestId" ORDER BY x."versionNumber" DESC LIMIT 1;
  IF q."id" IS DISTINCT FROM NEW."gateQuotationId" THEN
    RAISE EXCEPTION 'GatePolicy: a policy is issued on the last approved quotation' USING ERRCODE = 'restrict_violation';
  END IF;
  IF q."validUntil" < "today_in_jordan"() THEN
    RAISE EXCEPTION 'GatePolicy: the quotation ended on %', q."validUntil" USING ERRCODE = 'restrict_violation';
  END IF;
  -- The price in force, whatever extended it since, is one the customer chose or agreed to afterwards.
  SELECT x."customerAgreedAt" INTO agreed FROM "GateQuotation" x
   WHERE x."gateRequestId" = NEW."gateRequestId" AND x."kind"::text <> 'EXTENSION' ORDER BY x."versionNumber" DESC LIMIT 1;
  IF agreed IS NULL THEN
    RAISE EXCEPTION 'GatePolicy: the customer has not agreed to the price in force' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "GatePolicy_may_be_issued" BEFORE INSERT ON "GatePolicy"
  FOR EACH ROW EXECUTE FUNCTION "GatePolicy_may_be_issued"();

-- After the customer's choice a price is an amendment or a longer validity, never a silent new version. The
-- request is held, so a choice and an approval at one moment do not pass each other.
CREATE FUNCTION "GateQuotation_after_the_choice"() RETURNS trigger AS $$
DECLARE
  st text;
BEGIN
  SELECT r."state"::text INTO st FROM "GateRequest" r WHERE r."id" = NEW."gateRequestId" FOR UPDATE;
  IF st IN ('SELECTED', 'ISSUANCE_PENDING') AND NEW."kind"::text NOT IN ('AMENDMENT', 'EXTENSION') THEN
    RAISE EXCEPTION 'GateQuotation: the customer chose already, so another price is an amendment' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "GateQuotation_after_the_choice" BEFORE INSERT ON "GateQuotation"
  FOR EACH ROW EXECUTE FUNCTION "GateQuotation_after_the_choice"();

-- A policy that went back to the company waits for the corrected version: nobody's check moves it meanwhile.
CREATE FUNCTION "Policy_back_with_the_company_waits"() RETURNS trigger AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "GatePolicy" p WHERE p."id" = NEW."gatePolicyId" AND p."returnedAt" IS NOT NULL) THEN
    RAISE EXCEPTION 'Policy: it went back to the company' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "Policy_back_with_the_company_waits" BEFORE UPDATE OF "status" ON "Policy"
  FOR EACH ROW WHEN (NEW."gatePolicyId" IS NOT NULL AND NEW."status" IS DISTINCT FROM OLD."status")
  EXECUTE FUNCTION "Policy_back_with_the_company_waits"();

ALTER TABLE "GatePolicy"
  ADD CONSTRAINT "GatePolicy_total_adds_up" CHECK ("total" = "premium" + "taxes" + "fees"),
  ADD CONSTRAINT "GatePolicy_has_a_premium" CHECK ("premium" > 0 AND "taxes" >= 0 AND "fees" >= 0),
  ADD CONSTRAINT "GatePolicy_ends_after_it_begins" CHECK ("expiryDate" > "inceptionDate"),
  ADD CONSTRAINT "GatePolicy_has_a_number" CHECK (btrim("policyNumber") <> ''),
  ADD CONSTRAINT "GatePolicy_received_after_it_arrived" CHECK ("acceptedAt" IS NULL OR ("deliveredAt" IS NOT NULL AND "officePolicyId" IS NOT NULL)),
  ADD CONSTRAINT "GatePolicy_return_states_its_reason"
  CHECK (("returnedAt" IS NULL) = ("returnReason" IS NULL) AND char_length(btrim(COALESCE("returnReason", '0123456789'))) >= 10);
ALTER TABLE "GateDelivery"
  ADD CONSTRAINT "GateDelivery_failure_says_which"
  CHECK (("outcome" = 'FAILED') = ("failureKind" IS NOT NULL) AND ("outcome" = 'FAILED' OR "gateDocumentId" IS NOT NULL));
ALTER TABLE "GateChange"
  ADD CONSTRAINT "GateChange_answer_is_whole"
  CHECK (
    ("state" = 'SENT' AND "answeredAt" IS NULL)
    OR ("state" = 'CONFIRMED' AND "answeredAt" IS NOT NULL AND btrim(COALESCE("endorsementNumber", '')) <> ''
        AND "premium" IS NOT NULL AND "taxes" IS NOT NULL AND "fees" IS NOT NULL
        AND "premium" >= 0 AND "taxes" >= 0 AND "fees" >= 0 AND "total" = "premium" + "taxes" + "fees")
    OR ("state" = 'REFUSED' AND "answeredAt" IS NOT NULL AND char_length(btrim(COALESCE("refusalReason", ''))) >= 10)
  );
ALTER TABLE "GateRenewalNotice"
  ADD CONSTRAINT "GateRenewalNotice_total_adds_up"
  CHECK (("premium" IS NULL AND "total" IS NULL)
         OR ("total" = "premium" + COALESCE("taxes", 0) + COALESCE("fees", 0) AND "premium" > 0));
ALTER TABLE "GateApplication"
  ADD CONSTRAINT "GateApplication_period_is_whole"
  CHECK (("requestedStart" IS NULL) = ("requestedEnd" IS NULL) AND ("requestedEnd" IS NULL OR "requestedEnd" > "requestedStart"));
ALTER TABLE "CompanyReceipt"
  ADD CONSTRAINT "CompanyReceipt_is_an_amount" CHECK ("amount" > 0),
  ADD CONSTRAINT "CompanyReceipt_withdrawal_states_its_reason"
  CHECK (("withdrawnAt" IS NULL) = ("withdrawnReason" IS NULL) AND ("withdrawnAt" IS NULL) = ("withdrawnByUserId" IS NULL)
         AND char_length(btrim(COALESCE("withdrawnReason", '0123456789'))) >= 10);

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- What may change after a row is written.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
CREATE TRIGGER "GatePolicy_record" BEFORE UPDATE OR DELETE ON "GatePolicy"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"(
    '{deliveredAt,acceptedAt,acceptedByName,officePolicyId,returnedAt,returnedByName,returnReason}',
    '{deliveredAt,acceptedAt,acceptedByName,officePolicyId,returnedAt,returnedByName,returnReason}');
DROP TRIGGER "GateQuotation_record" ON "GateQuotation";
-- Requests chosen before this migration: the price in force when he chose is the one he agreed to, unless it
-- is an amendment, which still waits for him.
UPDATE "GateQuotation" q SET "customerAgreedAt" = c."at"
  FROM (SELECT DISTINCT ON (e."gateRequestId") e."gateRequestId" AS id, e."occurredAt" AS at
          FROM "GateRequestEvent" e WHERE e."toState"::text = 'SELECTED' ORDER BY e."gateRequestId", e."occurredAt") c
 WHERE q."id" = (SELECT x."id" FROM "GateQuotation" x
                  WHERE x."gateRequestId" = c.id AND x."kind"::text NOT IN ('EXTENSION', 'AMENDMENT') AND x."approvedAt" <= c."at"
                  ORDER BY x."versionNumber" DESC LIMIT 1);
CREATE TRIGGER "GateQuotation_record" BEFORE UPDATE OR DELETE ON "GateQuotation"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"(
    '{officeQuotationId,landedAt,customerAgreedAt,customerAgreedByName}',
    '{officeQuotationId,landedAt,customerAgreedAt,customerAgreedByName}');
DROP TRIGGER "GateRequest_record" ON "GateRequest";
CREATE TRIGGER "GateRequest_record" BEFORE UPDATE OR DELETE ON "GateRequest"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"(
    '{state,stateChangedAt,firstOpenedAt,declineReason,officeAttentionAt,officeErasedAt}',
    '{firstOpenedAt,officeErasedAt}');
CREATE TRIGGER "GateChange_record" BEFORE UPDATE OR DELETE ON "GateChange"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"(
    '{state,endorsementNumber,issuedOn,premium,taxes,fees,total,refusalReason,answeredAt,answeredByUserId,answeredByName,landedAt}',
    '{endorsementNumber,issuedOn,premium,taxes,fees,total,refusalReason,answeredAt,answeredByUserId,answeredByName,landedAt}');
CREATE TRIGGER "GateDelivery_immutable" BEFORE UPDATE OR DELETE ON "GateDelivery"
  FOR EACH ROW EXECUTE FUNCTION "module6_record_is_immutable"();
CREATE TRIGGER "GateDocument_immutable" BEFORE UPDATE OR DELETE ON "GateDocument"
  FOR EACH ROW EXECUTE FUNCTION "module6_record_is_immutable"();
CREATE TRIGGER "GateRenewalNotice_immutable" BEFORE UPDATE OR DELETE ON "GateRenewalNotice"
  FOR EACH ROW EXECUTE FUNCTION "module6_record_is_immutable"();

-- Both sides may write on a change, each its own part: the company its answer, the office its stamp.
CREATE FUNCTION "GateChange_each_side_its_own"() RETURNS trigger AS $$
DECLARE
  me text := "gate_current_org"();
BEGIN
  IF NEW."landedAt" IS DISTINCT FROM OLD."landedAt" THEN
    IF me = NEW."companyOrganizationId" THEN
      RAISE EXCEPTION 'GateChange: the office says when the answer reached its own record' USING ERRCODE = 'restrict_violation';
    END IF;
    IF OLD."state" = 'SENT' THEN
      RAISE EXCEPTION 'GateChange: nothing has been answered' USING ERRCODE = 'restrict_violation';
    END IF;
  END IF;
  IF (to_jsonb(NEW) - 'landedAt') IS DISTINCT FROM (to_jsonb(OLD) - 'landedAt') THEN
    IF me = NEW."officeOrganizationId" THEN
      RAISE EXCEPTION 'GateChange: the answer is the company''s' USING ERRCODE = 'restrict_violation';
    END IF;
    IF OLD."state" <> 'SENT' THEN
      RAISE EXCEPTION 'GateChange: it is answered once' USING ERRCODE = 'restrict_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "GateChange_each_side_its_own" BEFORE UPDATE ON "GateChange"
  FOR EACH ROW EXECUTE FUNCTION "GateChange_each_side_its_own"();

-- A paper says which side sent it, and that side is the session's. The policy's own file is the company's.
CREATE FUNCTION "GateDocument_side_is_the_sessions"() RETURNS trigger AS $$
BEGIN
  IF NEW."uploadedBySide" = 'SYSTEM'
     OR (NEW."uploadedBySide" = 'OFFICE' AND NEW."officeOrganizationId" IS DISTINCT FROM "gate_current_org"())
     OR (NEW."uploadedBySide" = 'COMPANY' AND NEW."companyOrganizationId" IS DISTINCT FROM "gate_current_org"()) THEN
    RAISE EXCEPTION 'GateDocument: a paper is sent by the side that is signed in' USING ERRCODE = 'restrict_violation';
  END IF;
  IF (NEW."purpose" = 'POLICY_FILE' AND (NEW."uploadedBySide" <> 'COMPANY' OR NEW."gatePolicyId" IS NULL))
     OR (NEW."purpose" = 'REQUESTED_PAPER' AND (NEW."uploadedBySide" <> 'OFFICE' OR NEW."gateInformationRequestId" IS NULL))
     OR (NEW."purpose" = 'CHANGE_FILE' AND NEW."gateChangeId" IS NULL) THEN
    RAISE EXCEPTION 'GateDocument: % does not say what it belongs to', NEW."purpose" USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "GateDocument_side_check" BEFORE INSERT ON "GateDocument"
  FOR EACH ROW EXECUTE FUNCTION "GateDocument_side_is_the_sessions"();

-- A row of the company's own names a request, or a policy, that is the company's.
CREATE FUNCTION "company_row_names_its_own"() RETURNS trigger AS $$
DECLARE
  ok boolean;
BEGIN
  IF TG_TABLE_NAME = 'CompanyReceipt' THEN
    SELECT EXISTS (SELECT 1 FROM "GatePolicy" p WHERE p."id" = NEW."gatePolicyId"
                    AND p."companyOrganizationId" = NEW."organizationId") INTO ok;
  ELSE
    SELECT EXISTS (SELECT 1 FROM "GateRequest" r WHERE r."id" = NEW."gateRequestId"
                    AND r."companyOrganizationId" = NEW."organizationId") INTO ok;
  END IF;
  IF NOT ok THEN
    RAISE EXCEPTION '%: the row names a record of another company', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "CompanyPolicyDraft_names_its_own" BEFORE INSERT OR UPDATE ON "CompanyPolicyDraft"
  FOR EACH ROW EXECUTE FUNCTION "company_row_names_its_own"();
CREATE TRIGGER "CompanyReceipt_names_its_own" BEFORE INSERT ON "CompanyReceipt"
  FOR EACH ROW EXECUTE FUNCTION "company_row_names_its_own"();
CREATE TRIGGER "CompanyReceipt_record" BEFORE UPDATE OR DELETE ON "CompanyReceipt"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"(
    '{withdrawnAt,withdrawnByUserId,withdrawnReason}', '{withdrawnAt,withdrawnByUserId,withdrawnReason}');

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- THE OFFICE'S OWN ROWS THAT CAME FROM A COMPANY
-- ─────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE "Policy"
  ADD CONSTRAINT "Policy_source_names_its_record" CHECK (("source" = 'INSURER_PORTAL') = ("gatePolicyId" IS NOT NULL));
ALTER TABLE "RenewalInsurerNotice"
  ADD CONSTRAINT "RenewalInsurerNotice_source_names_its_record"
  CHECK (("source" = 'INSURER_PORTAL') = ("gateNoticeId" IS NOT NULL) AND ("gateNoticeId" IS NULL) = ("sentAt" IS NULL));

-- «The office cannot edit what the company stated.» Only a later version of the company's own record may.
CREATE FUNCTION "Policy_says_what_the_company_stated"() RETURNS trigger AS $$
BEGIN
  IF OLD."source" = 'INSURER_PORTAL' AND NEW."gatePolicyId" IS NOT DISTINCT FROM OLD."gatePolicyId"
     AND (NEW."source", NEW."policyNumber", NEW."issuedPremium", NEW."inceptionDate", NEW."expiryDate", NEW."currency")
         IS DISTINCT FROM
         (OLD."source", OLD."policyNumber", OLD."issuedPremium", OLD."inceptionDate", OLD."expiryDate", OLD."currency") THEN
    RAISE EXCEPTION 'Policy %: the company stated this, and the office does not edit it', OLD."id" USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "Policy_says_what_the_company_stated" BEFORE UPDATE ON "Policy"
  FOR EACH ROW EXECUTE FUNCTION "Policy_says_what_the_company_stated"();

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- ERASURE — WHAT THE COMPANY RECEIVED IS THE COMPANY'S OWN RECORD
-- ─────────────────────────────────────────────────────────────────────────────────────────────
DELETE FROM "erasure_private"."reach" WHERE "tbl" LIKE 'Gate%';
DELETE FROM "erasure_private"."identity_column" WHERE "tbl" LIKE 'Gate%';
INSERT INTO "erasure_private"."identity_column" ("tbl", "col", "mode") VALUES ('RenewalInsurerNotice', 'conditions', 'TEXT');

CREATE FUNCTION "GateRequest_only_the_erasure_hides_it"() RETURNS trigger AS $$
BEGIN
  IF NEW."officeErasedAt" IS NOT NULL AND (TG_OP = 'INSERT' OR OLD."officeErasedAt" IS NULL)
     AND NOT "erasure_is_running"('GateRequest', NEW."id") THEN
    RAISE EXCEPTION 'GateRequest: only the erasure hides a request from its office' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "GateRequest_only_the_erasure_hides_it" BEFORE INSERT OR UPDATE ON "GateRequest"
  FOR EACH ROW EXECUTE FUNCTION "GateRequest_only_the_erasure_hides_it"();

-- What the OFFICE keeps about a request of his: hidden from it, and the texts beside its own trail
-- written over. A row of the company's trail that names the same request is not touched. Answers the ids
-- the office's trail knows the request by, for the count of old rows that still say his name.
CREATE FUNCTION "erasure_private"."hide_gate_requests"(p_org text, p_lines jsonb) RETURNS text[]
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  requests text[];
  every_id text[];
BEGIN
  SELECT array_agg(r."id") INTO requests FROM "GateRequest" r
   WHERE r."officeOrganizationId" = p_org AND r."rfqInsurerId" IN (SELECT jsonb_array_elements_text(COALESCE(p_lines, '[]')));
  IF requests IS NULL THEN RETURN '{}'; END IF;
  SELECT array_agg(DISTINCT x) INTO every_id FROM (
    SELECT unnest(requests) AS x
    UNION SELECT "id" FROM "GateInformationRequest" WHERE "gateRequestId" = ANY (requests)
    UNION SELECT "id" FROM "GateQuotation" WHERE "gateRequestId" = ANY (requests)
    UNION SELECT "id" FROM "GateApplication" WHERE "gateRequestId" = ANY (requests)
    UNION SELECT a."id" FROM "GateApplicationResponse" a JOIN "GateApplication" p ON p."id" = a."gateApplicationId"
           WHERE p."gateRequestId" = ANY (requests)
    UNION SELECT "id" FROM "GatePolicy" WHERE "gateRequestId" = ANY (requests)
    UNION SELECT "id" FROM "GateDocument" WHERE "gateRequestId" = ANY (requests)
    UNION SELECT "id" FROM "GateChange" WHERE "gateRequestId" = ANY (requests)
    UNION SELECT "id" FROM "GateRenewalNotice" WHERE "gateRequestId" = ANY (requests)) u;
  PERFORM "erasure_private"."overwrite"('RecordHistoryText', ARRAY(
    SELECT h."id" FROM "RecordHistoryText" h
     WHERE h."organizationId" = p_org AND (h."entityId" = ANY (every_id) OR h."aboutIds" && every_id)));
  INSERT INTO "erasure_private"."ticket" SELECT txid_current(), 'GateRequest', unnest(requests) ON CONFLICT DO NOTHING;
  UPDATE "GateRequest" SET "officeErasedAt" = (now() AT TIME ZONE 'UTC')
   WHERE "id" = ANY (requests) AND "officeErasedAt" IS NULL;
  RETURN every_id;
END $$;

-- Two sentences are put into `overwrite_customer`, into whatever text it has today: another migration
-- may have written it again since module 11, and a copy retyped here would lose that.
DO $$
DECLARE
  body text := pg_get_functiondef('"erasure_private"."overwrite_customer"(text,text)'::regprocedure);
  pair text[];
BEGIN
  FOREACH pair SLICE 1 IN ARRAY ARRAY[
    ARRAY[E'  every_id text[];\n', E'  every_id text[];\n  gate_ids text[];\n'],
    ARRAY[E'  PERFORM "erasure_private"."overwrite"(''Customer'', ARRAY[p_customer]);\n',
          E'  gate_ids := "erasure_private"."hide_gate_requests"(p_org, ids -> ''RFQInsurer'');\n'
          || E'  PERFORM "erasure_private"."overwrite"(''Customer'', ARRAY[p_customer]);\n'],
    ARRAY[E'''ids'', to_jsonb(every_id))', E'''ids'', to_jsonb(every_id || gate_ids))']] LOOP
    IF (length(body) - length(replace(body, pair[1], ''))) <> length(pair[1]) THEN
      RAISE EXCEPTION 'module 19: overwrite_customer does not hold once: %', pair[1];
    END IF;
    body := replace(body, pair[1], pair[2]);
  END LOOP;
  EXECUTE body;
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA "erasure_private" FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ibms_app') THEN
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA "erasure_private" FROM "ibms_app";
  END IF;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- ASSERTIONS. `db:divergence` cannot see a policy or a trigger, so they are checked here.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  n int;
  t text;
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
            WHERE ns.nspname = 'public' AND c.relkind = 'r' AND c.relname LIKE 'Gate%' LOOP
    SELECT count(*) INTO n FROM pg_class c WHERE c.relname = t AND c.relrowsecurity AND c.relforcerowsecurity;
    IF n <> 1 THEN RAISE EXCEPTION 'module 19: % is not under FORCED row security', t; END IF;
    SELECT count(*) INTO n FROM pg_policies p
     WHERE p.tablename = t AND p.cmd = 'SELECT'
       AND p.qual LIKE '%officeOrganizationId%' AND p.qual LIKE '%companyOrganizationId%'
       AND p.qual ~ (CASE t WHEN 'GateRequest' THEN 'officeErasedAt' ELSE 'EXISTS' END);
    IF n <> 1 THEN RAISE EXCEPTION 'module 19: % has no two-party read policy that an erasure closes', t; END IF;
    SELECT count(*) INTO n FROM pg_policies p WHERE p.tablename = t AND p.cmd IN ('DELETE', 'ALL');
    IF n <> 0 THEN RAISE EXCEPTION 'module 19: % has a policy that permits DELETE', t; END IF;
  END LOOP;
  SELECT count(*) INTO n FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
   WHERE ns.nspname = 'public' AND c.relkind = 'r' AND c.relname LIKE 'Gate%';
  IF n <> 11 THEN RAISE EXCEPTION 'module 19: eleven gate tables were expected and there are %', n; END IF;

  -- ⛔ NO EXISTING TABLE'S POLICY WAS WIDENED.
  SELECT count(*) INTO n FROM pg_policies p
   WHERE p.tablename NOT LIKE 'Gate%'
     AND (coalesce(p.qual, '') || coalesce(p.with_check, '')) ~ '(officeOrganizationId|companyOrganizationId|gate_current_org)';
  IF n <> 0 THEN RAISE EXCEPTION 'module 19: % policies outside the gate tables read a gate column', n; END IF;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- A FORMER CUSTOMER'S REQUEST TO A COMPANY IS HIS RECORD TOO (module 11 item 4). The function that finds
-- the customer behind an id did not know the portal's rows, nor the line of a request, so an answer or a
-- paper about a blocked customer could still leave. ⚠️ It reads as the session does: a company sees no
-- `RFQInsurer`, so for a company it finds nobody and says nothing of what became of an office's customer.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION "blocked_customers_behind"(p_ids text[])
RETURNS TABLE ("customerId" text, "customerNumber" integer, "erased" boolean)
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  WITH gate AS (
    SELECT "id" FROM "GateRequest" WHERE "id" = ANY (p_ids)
    UNION SELECT "gateRequestId" FROM "GateInformationRequest" WHERE "id" = ANY (p_ids)
    UNION SELECT "gateRequestId" FROM "GateQuotation" WHERE "id" = ANY (p_ids)
    UNION SELECT "gateRequestId" FROM "GateApplication" WHERE "id" = ANY (p_ids)
    UNION SELECT "gateRequestId" FROM "GatePolicy" WHERE "id" = ANY (p_ids)
    UNION SELECT "gateRequestId" FROM "GateDocument" WHERE "id" = ANY (p_ids)
    UNION SELECT "gateRequestId" FROM "GateChange" WHERE "id" = ANY (p_ids)
    UNION SELECT "gateRequestId" FROM "GateRenewalNotice" WHERE "id" = ANY (p_ids)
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

-- A COMPANY'S OWN DRAFT FILE. What a company uploads for a policy it has not issued yet is replaced by
-- the next file it chooses, and is taken away by the issue, which seals its own copy. It is neither a
-- stored certificate nor a record of an office, so it may go; nothing else may. The function is changed
-- where it stands, so whatever another migration gave it stays.
DO $$
DECLARE
  def text := pg_get_functiondef('prevent_document_content_mutation()'::regprocedure);
  was constant text := 'd.category::text = ''UNFILED_PAPER''';
BEGIN
  IF position(was IN def) = 0 THEN
    RAISE EXCEPTION 'prevent_document_content_mutation no longer reads as this migration expects';
  END IF;
  EXECUTE replace(def, was, 'd.category::text IN (''UNFILED_PAPER'', ''COMPANY_PORTAL_PAPER'')');
END $$;
