-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- MODULE 19, PART 1 — THE INSURER'S PORTAL: PRICING. And module 6's five corrections.
--
-- 🔴 OWNER DECISION 212 RULING 3: the same system and the same database, and the first delivery
-- is the proof that a company sees only the requests sent to it. This migration is where that
-- proof starts: the gate tables carry BOTH organizations and their own FORCED policies, and
-- ⛔ NO EXISTING TABLE'S POLICY IS TOUCHED — the assertion block at the end counts them.
--
-- Hand-written, like every migration here. The first part is what Prisma would generate for the
-- schema change; everything from «Row security» down is what Prisma cannot express.
-- ═════════════════════════════════════════════════════════════════════════════════════════════

-- CreateEnum
CREATE TYPE "DataTransferKind" AS ENUM ('REQUEST_PACKAGE', 'INFORMATION_ANSWER');

-- CreateEnum
CREATE TYPE "GateRequestState" AS ENUM ('NEW', 'UNDER_REVIEW', 'INFORMATION_REQUIRED', 'UNDERWRITING', 'QUOTATION_PREPARED', 'QUOTATION_SENT', 'SELECTED', 'NOT_SELECTED', 'DECLINED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "GateActorSide" AS ENUM ('OFFICE', 'COMPANY', 'SYSTEM');

-- CreateEnum
CREATE TYPE "GateQuotationKind" AS ENUM ('ORIGINAL', 'REVISION', 'EXTENSION', 'AMENDMENT');

-- CreateEnum
CREATE TYPE "CompanyQuotationDraftStatus" AS ENUM ('DRAFT', 'AWAITING_APPROVAL', 'RETURNED', 'APPROVED');

-- CreateEnum
CREATE TYPE "QuotationSource" AS ENUM ('CAPTURED_BY_OFFICE', 'INSURER_PORTAL');

-- AlterEnum
ALTER TYPE "PermissionScope" ADD VALUE 'INSURANCE_COMPANY';

-- AlterEnum
ALTER TYPE "RfqSendChannel" ADD VALUE 'PORTAL';

-- DropIndex
DROP INDEX "DataTransferRecord_rfqInsurerId_key";

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "coverNoteAlertHours" INTEGER NOT NULL DEFAULT 48,
ADD COLUMN     "pricingApprovalMode" "DutySegregationMode" NOT NULL DEFAULT 'SEGREGATED',
ADD COLUMN     "pricingApprovalModeDeclaredAt" TIMESTAMP(3),
ADD COLUMN     "pricingApprovalModeDeclaredByUserId" TEXT,
ALTER COLUMN "showCommissionOnCustomerPaper" SET DEFAULT false;

-- AlterTable
ALTER TABLE "Quotation" ADD COLUMN     "fees" DECIMAL(18,3),
ADD COLUMN     "gateQuotationId" TEXT,
ADD COLUMN     "quotationNumber" TEXT,
ADD COLUMN     "source" "QuotationSource" NOT NULL DEFAULT 'CAPTURED_BY_OFFICE',
ADD COLUMN     "taxes" DECIMAL(18,3),
ADD COLUMN     "totalPremium" DECIMAL(18,3);

-- AlterTable
ALTER TABLE "DataTransferRecord" ADD COLUMN     "kind" "DataTransferKind" NOT NULL DEFAULT 'REQUEST_PACKAGE',
ADD COLUMN     "sentBoxLabels" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "InsuranceApplication" ADD COLUMN     "gateApplicationId" TEXT;

-- AlterTable
ALTER TABLE "InsuranceApplicationResponse" ADD COLUMN     "throughPortal" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "GateRequest" (
    "id" TEXT NOT NULL,
    "officeOrganizationId" TEXT NOT NULL,
    "companyOrganizationId" TEXT NOT NULL,
    "rfqInsurerId" TEXT NOT NULL,
    "requestNumber" TEXT NOT NULL,
    "officeNameAr" TEXT,
    "officeNameEn" TEXT,
    "customerName" TEXT NOT NULL,
    "insuranceLineCode" TEXT,
    "insuranceLineNameAr" TEXT,
    "insuranceLineNameEn" TEXT,
    "formTitle" TEXT,
    "formBoxes" JSONB NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL,
    "sentByUserId" TEXT NOT NULL,
    "sentByName" TEXT,
    "state" "GateRequestState" NOT NULL DEFAULT 'NEW',
    "stateChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "firstOpenedAt" TIMESTAMP(3),
    "declineReason" TEXT,
    "officeAttentionAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GateRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GateRequestEvent" (
    "id" TEXT NOT NULL,
    "officeOrganizationId" TEXT NOT NULL,
    "companyOrganizationId" TEXT NOT NULL,
    "gateRequestId" TEXT NOT NULL,
    "fromState" "GateRequestState",
    "toState" "GateRequestState" NOT NULL,
    "actorSide" "GateActorSide" NOT NULL,
    "actorUserId" TEXT,
    "actorName" TEXT,
    "reason" TEXT,
    "message" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GateRequestEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GateInformationRequest" (
    "id" TEXT NOT NULL,
    "officeOrganizationId" TEXT NOT NULL,
    "companyOrganizationId" TEXT NOT NULL,
    "gateRequestId" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "note" TEXT,
    "askedByUserId" TEXT NOT NULL,
    "askedByName" TEXT,
    "askedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answeredAt" TIMESTAMP(3),
    "answeredByUserId" TEXT,
    "answeredByName" TEXT,
    "answerBoxes" JSONB,
    "answerNote" TEXT,

    CONSTRAINT "GateInformationRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GateQuotation" (
    "id" TEXT NOT NULL,
    "officeOrganizationId" TEXT NOT NULL,
    "companyOrganizationId" TEXT NOT NULL,
    "gateRequestId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "kind" "GateQuotationKind" NOT NULL,
    "quotationNumber" TEXT NOT NULL,
    "premium" DECIMAL(18,3) NOT NULL,
    "fees" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "taxes" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "total" DECIMAL(18,3) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'JOD',
    "sumsInsured" JSONB,
    "namedPerils" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "extensions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "limits" JSONB,
    "deductible" DECIMAL(18,3),
    "exclusions" TEXT,
    "conditions" TEXT,
    "validUntil" DATE NOT NULL,
    "amendmentReason" TEXT,
    "approvedByName" TEXT,
    "approvedAt" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "officeQuotationId" TEXT,
    "landedAt" TIMESTAMP(3),

    CONSTRAINT "GateQuotation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GateApplication" (
    "id" TEXT NOT NULL,
    "officeOrganizationId" TEXT NOT NULL,
    "companyOrganizationId" TEXT NOT NULL,
    "gateRequestId" TEXT NOT NULL,
    "gateQuotationId" TEXT NOT NULL,
    "applicationReference" TEXT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentByUserId" TEXT NOT NULL,
    "sentByName" TEXT,
    "openedAt" TIMESTAMP(3),
    "openedByUserId" TEXT,
    "openedByName" TEXT,
    "officeApplicationId" TEXT,
    "landedAt" TIMESTAMP(3),

    CONSTRAINT "GateApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GateApplicationResponse" (
    "id" TEXT NOT NULL,
    "officeOrganizationId" TEXT NOT NULL,
    "companyOrganizationId" TEXT NOT NULL,
    "gateApplicationId" TEXT NOT NULL,
    "kind" "InsuranceApplicationResponseKind" NOT NULL,
    "note" TEXT,
    "respondedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedByUserId" TEXT NOT NULL,
    "respondedByName" TEXT,
    "officeResponseId" TEXT,
    "landedAt" TIMESTAMP(3),

    CONSTRAINT "GateApplicationResponse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyQuotationDraft" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "gateRequestId" TEXT NOT NULL,
    "kind" "GateQuotationKind" NOT NULL,
    "quotationNumber" TEXT NOT NULL,
    "premium" DECIMAL(18,3) NOT NULL,
    "fees" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "taxes" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "total" DECIMAL(18,3) NOT NULL,
    "sumsInsured" JSONB,
    "namedPerils" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "extensions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "limits" JSONB,
    "deductible" DECIMAL(18,3),
    "exclusions" TEXT,
    "conditions" TEXT,
    "validUntil" DATE NOT NULL,
    "amendmentReason" TEXT,
    "status" "CompanyQuotationDraftStatus" NOT NULL DEFAULT 'DRAFT',
    "preparedByUserId" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "decidedByUserId" TEXT,
    "decidedAt" TIMESTAMP(3),
    "returnReason" TEXT,
    "gateQuotationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyQuotationDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyRequestNote" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "gateRequestId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "authorUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyRequestNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InsuranceApplicationCorrection" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "responseId" TEXT,
    "previousReceivedOn" DATE,
    "correctedReceivedOn" DATE,
    "reason" TEXT NOT NULL,
    "correctedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InsuranceApplicationCorrection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GateRequest_rfqInsurerId_key" ON "GateRequest"("rfqInsurerId");

-- CreateIndex
CREATE INDEX "GateRequest_companyOrganizationId_state_idx" ON "GateRequest"("companyOrganizationId", "state");

-- CreateIndex
CREATE INDEX "GateRequest_officeOrganizationId_idx" ON "GateRequest"("officeOrganizationId");

-- CreateIndex
CREATE INDEX "GateRequest_sentByUserId_idx" ON "GateRequest"("sentByUserId");

-- CreateIndex
CREATE INDEX "GateRequestEvent_gateRequestId_occurredAt_idx" ON "GateRequestEvent"("gateRequestId", "occurredAt");

-- CreateIndex
CREATE INDEX "GateRequestEvent_companyOrganizationId_idx" ON "GateRequestEvent"("companyOrganizationId");

-- CreateIndex
CREATE INDEX "GateRequestEvent_officeOrganizationId_idx" ON "GateRequestEvent"("officeOrganizationId");

-- CreateIndex
CREATE INDEX "GateInformationRequest_gateRequestId_idx" ON "GateInformationRequest"("gateRequestId");

-- CreateIndex
CREATE INDEX "GateInformationRequest_companyOrganizationId_idx" ON "GateInformationRequest"("companyOrganizationId");

-- CreateIndex
CREATE INDEX "GateInformationRequest_officeOrganizationId_idx" ON "GateInformationRequest"("officeOrganizationId");

-- CreateIndex
CREATE UNIQUE INDEX "GateQuotation_officeQuotationId_key" ON "GateQuotation"("officeQuotationId");

-- CreateIndex
CREATE INDEX "GateQuotation_officeOrganizationId_idx" ON "GateQuotation"("officeOrganizationId");

-- CreateIndex
CREATE UNIQUE INDEX "GateQuotation_gateRequestId_versionNumber_key" ON "GateQuotation"("gateRequestId", "versionNumber");

-- CreateIndex
CREATE UNIQUE INDEX "GateQuotation_companyOrganizationId_quotationNumber_version_key" ON "GateQuotation"("companyOrganizationId", "quotationNumber", "versionNumber");

-- CreateIndex
CREATE UNIQUE INDEX "GateApplication_gateRequestId_key" ON "GateApplication"("gateRequestId");

-- CreateIndex
CREATE UNIQUE INDEX "GateApplication_officeApplicationId_key" ON "GateApplication"("officeApplicationId");

-- CreateIndex
CREATE INDEX "GateApplication_companyOrganizationId_idx" ON "GateApplication"("companyOrganizationId");

-- CreateIndex
CREATE INDEX "GateApplication_officeOrganizationId_idx" ON "GateApplication"("officeOrganizationId");

-- CreateIndex
CREATE UNIQUE INDEX "GateApplicationResponse_officeResponseId_key" ON "GateApplicationResponse"("officeResponseId");

-- CreateIndex
CREATE INDEX "GateApplicationResponse_gateApplicationId_idx" ON "GateApplicationResponse"("gateApplicationId");

-- CreateIndex
CREATE INDEX "GateApplicationResponse_companyOrganizationId_idx" ON "GateApplicationResponse"("companyOrganizationId");

-- CreateIndex
CREATE INDEX "GateApplicationResponse_officeOrganizationId_idx" ON "GateApplicationResponse"("officeOrganizationId");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyQuotationDraft_gateQuotationId_key" ON "CompanyQuotationDraft"("gateQuotationId");

-- CreateIndex
CREATE INDEX "CompanyQuotationDraft_organizationId_idx" ON "CompanyQuotationDraft"("organizationId");

-- CreateIndex
CREATE INDEX "CompanyQuotationDraft_gateRequestId_idx" ON "CompanyQuotationDraft"("gateRequestId");

-- CreateIndex
CREATE INDEX "CompanyRequestNote_organizationId_idx" ON "CompanyRequestNote"("organizationId");

-- CreateIndex
CREATE INDEX "CompanyRequestNote_gateRequestId_idx" ON "CompanyRequestNote"("gateRequestId");

-- CreateIndex
CREATE UNIQUE INDEX "InsuranceApplicationCorrection_responseId_key" ON "InsuranceApplicationCorrection"("responseId");

-- CreateIndex
CREATE INDEX "InsuranceApplicationCorrection_organizationId_idx" ON "InsuranceApplicationCorrection"("organizationId");

-- CreateIndex
CREATE INDEX "InsuranceApplicationCorrection_applicationId_createdAt_idx" ON "InsuranceApplicationCorrection"("applicationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Quotation_gateQuotationId_key" ON "Quotation"("gateQuotationId");

-- CreateIndex
CREATE INDEX "DataTransferRecord_rfqInsurerId_idx" ON "DataTransferRecord"("rfqInsurerId");

-- CreateIndex
CREATE UNIQUE INDEX "InsuranceApplication_gateApplicationId_key" ON "InsuranceApplication"("gateApplicationId");

-- AddForeignKey
ALTER TABLE "GateRequest" ADD CONSTRAINT "GateRequest_officeOrganizationId_fkey" FOREIGN KEY ("officeOrganizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GateRequest" ADD CONSTRAINT "GateRequest_companyOrganizationId_fkey" FOREIGN KEY ("companyOrganizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GateRequest" ADD CONSTRAINT "GateRequest_rfqInsurerId_fkey" FOREIGN KEY ("rfqInsurerId") REFERENCES "RFQInsurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GateRequestEvent" ADD CONSTRAINT "GateRequestEvent_gateRequestId_fkey" FOREIGN KEY ("gateRequestId") REFERENCES "GateRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GateInformationRequest" ADD CONSTRAINT "GateInformationRequest_gateRequestId_fkey" FOREIGN KEY ("gateRequestId") REFERENCES "GateRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GateQuotation" ADD CONSTRAINT "GateQuotation_gateRequestId_fkey" FOREIGN KEY ("gateRequestId") REFERENCES "GateRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GateApplication" ADD CONSTRAINT "GateApplication_gateRequestId_fkey" FOREIGN KEY ("gateRequestId") REFERENCES "GateRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GateApplication" ADD CONSTRAINT "GateApplication_gateQuotationId_fkey" FOREIGN KEY ("gateQuotationId") REFERENCES "GateQuotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GateApplicationResponse" ADD CONSTRAINT "GateApplicationResponse_gateApplicationId_fkey" FOREIGN KEY ("gateApplicationId") REFERENCES "GateApplication"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyQuotationDraft" ADD CONSTRAINT "CompanyQuotationDraft_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyRequestNote" ADD CONSTRAINT "CompanyRequestNote_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsuranceApplicationCorrection" ADD CONSTRAINT "InsuranceApplicationCorrection_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsuranceApplicationCorrection" ADD CONSTRAINT "InsuranceApplicationCorrection_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "InsuranceApplication"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- OWNER DECISION 221 RULING 1 — the commission switch STARTS OFF.
-- No route ever let an office set this column, so no office can have CHOSEN `true`: every row
-- that reads true reads the old default. They are set to false with the default.
-- ⛔ Nothing about how a commission is CALCULATED is touched.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
UPDATE "Organization" SET "showCommissionOnCustomerPaper" = false
 WHERE "showCommissionOnCustomerPaper" = true;

ALTER TABLE "Organization"
  ADD CONSTRAINT "Organization_coverNoteAlertHours_range"
  CHECK ("coverNoteAlertHours" BETWEEN 1 AND 720);

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- PART 0 ITEM 2 — one PACKAGE row per company per request, as before; answers to «information
-- required» are further rows of their own kind.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
CREATE UNIQUE INDEX "DataTransferRecord_one_package_per_line"
  ON "DataTransferRecord"("rfqInsurerId") WHERE "kind" = 'REQUEST_PACKAGE';

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- PART 0 ITEM 4 — a provider figure may stand WITHOUT its printed page only when it says where it
-- was read instead. The fourteen working days of the Insurance Contracts Law are cited by Gazette
-- issue and the page the law BEGINS on; the page of article 4 itself was not recorded, and a page
-- is never guessed. Every other provider row still carries its page (the catalogue's own spec
-- names the one exception).
-- ─────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE "LegalValue" DROP CONSTRAINT "LegalValue_provider_row_cites_its_source";
ALTER TABLE "LegalValue"
  ADD CONSTRAINT "LegalValue_provider_row_cites_its_source"
  CHECK (
    "organizationId" IS NOT NULL
    OR (
      "sourceInstrument" IS NOT NULL AND btrim("sourceInstrument") <> ''
      AND "sourceArticle" IS NOT NULL AND btrim("sourceArticle") <> ''
      AND (
        "sourcePrintedPage" IS NOT NULL
        OR ("sourceReference" IS NOT NULL AND btrim("sourceReference") <> '')
      )
    )
  );

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Row security.
--
-- COMPANY tables and the correction table are ordinary tenant tables: one policy on organizationId.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE "CompanyQuotationDraft" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CompanyQuotationDraft" FORCE ROW LEVEL SECURITY;
CREATE POLICY "CompanyQuotationDraft_tenant_isolation" ON "CompanyQuotationDraft"
  USING ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "CompanyRequestNote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CompanyRequestNote" FORCE ROW LEVEL SECURITY;
CREATE POLICY "CompanyRequestNote_tenant_isolation" ON "CompanyRequestNote"
  USING ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "InsuranceApplicationCorrection" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InsuranceApplicationCorrection" FORCE ROW LEVEL SECURITY;
CREATE POLICY "InsuranceApplicationCorrection_tenant_isolation" ON "InsuranceApplicationCorrection"
  USING ("organizationId" = current_setting('app.current_org_id', true));

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 THE GATE TABLES — TWO PARTIES, AND WHICH PARTY MAY WRITE IS PART OF THE POLICY.
--
-- READ:   a session sees a row only when its organization is one of the row's two.
-- INSERT: only the side that originates that kind of row — an office cannot write a company's
--         quotation, a company cannot write itself a request.
-- UPDATE: only the side that may stamp it; which COLUMNS may move is held by triggers below.
-- DELETE: no policy at all, so nothing can be deleted through the application's role.
--
-- A session with no organization set sees nothing: `current_setting(..., true)` is NULL and
-- `column = NULL` is not true.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
CREATE FUNCTION "gate_current_org"() RETURNS text AS $$
  SELECT current_setting('app.current_org_id', true)
$$ LANGUAGE sql STABLE;

DO $$
DECLARE
  t text;
  spec text[];
  -- table, who may INSERT, who may UPDATE
  specs text[][] := ARRAY[
    ARRAY['GateRequest',             'office',  'either'],
    ARRAY['GateRequestEvent',        'either',  'nobody'],
    ARRAY['GateInformationRequest',  'company', 'office'],
    ARRAY['GateQuotation',           'company', 'office'],
    ARRAY['GateApplication',         'office',  'either'],
    ARRAY['GateApplicationResponse', 'company', 'office']
  ];
  either text := '("officeOrganizationId" = "gate_current_org"() OR "companyOrganizationId" = "gate_current_org"())';
  office text := '("officeOrganizationId" = "gate_current_org"())';
  company text := '("companyOrganizationId" = "gate_current_org"())';
  ins text;
  upd text;
BEGIN
  FOREACH spec SLICE 1 IN ARRAY specs LOOP
    t := spec[1];
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR SELECT USING %s', t || '_two_party_read', t, either);
    ins := CASE spec[2] WHEN 'office' THEN office WHEN 'company' THEN company ELSE either END;
    EXECUTE format('CREATE POLICY %I ON %I FOR INSERT WITH CHECK %s', t || '_insert_by_' || spec[2], t, ins);
    IF spec[3] <> 'nobody' THEN
      upd := CASE spec[3] WHEN 'office' THEN office WHEN 'company' THEN company ELSE either END;
      EXECUTE format('CREATE POLICY %I ON %I FOR UPDATE USING %s WITH CHECK %s',
                     t || '_update_by_' || spec[3], t, upd, upd);
    END IF;
  END LOOP;
END $$;

-- An event says which side acted, and that side must be the session's.
ALTER TABLE "GateRequestEvent"
  ADD CONSTRAINT "GateRequestEvent_decline_has_reason"
  CHECK ("toState" <> 'DECLINED' OR ("reason" IS NOT NULL AND btrim("reason") <> ''));

CREATE FUNCTION "GateRequestEvent_side_is_the_sessions"() RETURNS trigger AS $$
BEGIN
  IF NEW."actorSide" = 'OFFICE' AND NEW."officeOrganizationId" IS DISTINCT FROM "gate_current_org"() THEN
    RAISE EXCEPTION 'GateRequestEvent: an OFFICE event is written by the office' USING ERRCODE = 'restrict_violation';
  END IF;
  IF NEW."actorSide" = 'COMPANY' AND NEW."companyOrganizationId" IS DISTINCT FROM "gate_current_org"() THEN
    RAISE EXCEPTION 'GateRequestEvent: a COMPANY event is written by the company' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "GateRequestEvent_side_check"
  BEFORE INSERT ON "GateRequestEvent"
  FOR EACH ROW EXECUTE FUNCTION "GateRequestEvent_side_is_the_sessions"();

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 A GATE REQUEST IS WRITTEN ONLY FOR THE COMPANY THE OFFICE'S OWN LINE NAMES.
-- The office's row decides who the company is — `Insurer.insuranceCompanyId` — and not the caller.
-- So a request cannot be addressed to a company the line is not for, and a company registered
-- locally by an office (no portal organization) cannot receive through the portal at all.
-- Runs as the caller, so it reads the line under the office's own policy.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
CREATE FUNCTION "GateRequest_names_the_lines_own_company"() RETURNS trigger AS $$
DECLARE
  line_org text;
  company text;
BEGIN
  SELECT ri."organizationId", i."insuranceCompanyId" INTO line_org, company
    FROM "RFQInsurer" ri JOIN "Insurer" i ON i."id" = ri."insurerId"
   WHERE ri."id" = NEW."rfqInsurerId";
  IF line_org IS NULL OR line_org <> NEW."officeOrganizationId" THEN
    RAISE EXCEPTION 'GateRequest: the line is not this office''s' USING ERRCODE = 'restrict_violation';
  END IF;
  IF company IS NULL OR company <> NEW."companyOrganizationId" THEN
    RAISE EXCEPTION 'GateRequest: the line''s company is not linked to this portal organization'
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "GateRequest_company_is_the_lines"
  BEFORE INSERT ON "GateRequest"
  FOR EACH ROW EXECUTE FUNCTION "GateRequest_names_the_lines_own_company"();

-- A child row belongs to the SAME two organizations as its request. Without this a company could
-- write a row carrying its own pair against another company's request id, which it cannot see but
-- a foreign key would still accept.
CREATE FUNCTION "gate_child_matches_its_request"() RETURNS trigger AS $$
DECLARE
  o text;
  c text;
BEGIN
  IF TG_TABLE_NAME = 'GateApplicationResponse' THEN
    SELECT a."officeOrganizationId", a."companyOrganizationId" INTO o, c
      FROM "GateApplication" a WHERE a."id" = NEW."gateApplicationId";
  ELSE
    SELECT r."officeOrganizationId", r."companyOrganizationId" INTO o, c
      FROM "GateRequest" r WHERE r."id" = NEW."gateRequestId";
  END IF;
  IF o IS NULL OR o <> NEW."officeOrganizationId" OR c <> NEW."companyOrganizationId" THEN
    RAISE EXCEPTION '%: the row does not belong to the two organizations of its request', TG_TABLE_NAME
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "GateRequestEvent_matches_request" BEFORE INSERT ON "GateRequestEvent"
  FOR EACH ROW EXECUTE FUNCTION "gate_child_matches_its_request"();
CREATE TRIGGER "GateInformationRequest_matches_request" BEFORE INSERT ON "GateInformationRequest"
  FOR EACH ROW EXECUTE FUNCTION "gate_child_matches_its_request"();
CREATE TRIGGER "GateQuotation_matches_request" BEFORE INSERT ON "GateQuotation"
  FOR EACH ROW EXECUTE FUNCTION "gate_child_matches_its_request"();
CREATE TRIGGER "GateApplication_matches_request" BEFORE INSERT ON "GateApplication"
  FOR EACH ROW EXECUTE FUNCTION "gate_child_matches_its_request"();
CREATE TRIGGER "GateApplicationResponse_matches_application" BEFORE INSERT ON "GateApplicationResponse"
  FOR EACH ROW EXECUTE FUNCTION "gate_child_matches_its_request"();

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- What may change after a row is written. Everything else is a record.
-- `allowed` is the list of columns that may move; `once` columns may only move from NULL.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
CREATE FUNCTION "gate_only_these_columns_move"() RETURNS trigger AS $$
DECLARE
  allowed text[] := TG_ARGV[0]::text[];
  once text[] := TG_ARGV[1]::text[];
  col text;
  old_j jsonb := to_jsonb(OLD);
  new_j jsonb := to_jsonb(NEW);
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION '% rows are never deleted', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
  END IF;
  IF (new_j - allowed) IS DISTINCT FROM (old_j - allowed) THEN
    RAISE EXCEPTION '%: what was sent is a record and is not edited', TG_TABLE_NAME
      USING ERRCODE = 'restrict_violation';
  END IF;
  FOREACH col IN ARRAY once LOOP
    IF old_j -> col <> 'null'::jsonb AND (new_j -> col) IS DISTINCT FROM (old_j -> col) THEN
      RAISE EXCEPTION '%: "%" is stamped once', TG_TABLE_NAME, col USING ERRCODE = 'restrict_violation';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "GateRequest_record" BEFORE UPDATE OR DELETE ON "GateRequest"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"(
    '{state,stateChangedAt,firstOpenedAt,declineReason,officeAttentionAt}', '{firstOpenedAt}');
CREATE TRIGGER "GateInformationRequest_record" BEFORE UPDATE OR DELETE ON "GateInformationRequest"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"(
    '{answeredAt,answeredByUserId,answeredByName,answerBoxes,answerNote}',
    '{answeredAt,answeredByUserId,answeredByName,answerBoxes,answerNote}');
CREATE TRIGGER "GateQuotation_record" BEFORE UPDATE OR DELETE ON "GateQuotation"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"(
    '{officeQuotationId,landedAt}', '{officeQuotationId,landedAt}');
CREATE TRIGGER "GateApplication_record" BEFORE UPDATE OR DELETE ON "GateApplication"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"(
    '{openedAt,openedByUserId,openedByName,officeApplicationId,landedAt}',
    '{openedAt,openedByUserId,openedByName,officeApplicationId,landedAt}');
CREATE TRIGGER "GateApplicationResponse_record" BEFORE UPDATE OR DELETE ON "GateApplicationResponse"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"(
    '{officeResponseId,landedAt}', '{officeResponseId,landedAt}');

CREATE TRIGGER "GateRequestEvent_immutable" BEFORE UPDATE OR DELETE ON "GateRequestEvent"
  FOR EACH ROW EXECUTE FUNCTION "module6_record_is_immutable"();
CREATE TRIGGER "CompanyRequestNote_immutable" BEFORE UPDATE OR DELETE ON "CompanyRequestNote"
  FOR EACH ROW EXECUTE FUNCTION "module6_record_is_immutable"();
CREATE TRIGGER "InsuranceApplicationCorrection_immutable" BEFORE UPDATE OR DELETE ON "InsuranceApplicationCorrection"
  FOR EACH ROW EXECUTE FUNCTION "module6_record_is_immutable"();

-- A price that was approved is a record: only its «sent as» stamp may still be written, once.
CREATE FUNCTION "CompanyQuotationDraft_approved_is_a_record"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'CompanyQuotationDraft rows are never deleted' USING ERRCODE = 'restrict_violation';
  END IF;
  IF OLD."status" = 'APPROVED'
     AND (OLD."gateQuotationId" IS NOT NULL
          OR (to_jsonb(NEW) - '{gateQuotationId,updatedAt}'::text[])
             IS DISTINCT FROM (to_jsonb(OLD) - '{gateQuotationId,updatedAt}'::text[])) THEN
    RAISE EXCEPTION 'CompanyQuotationDraft: an approved price is a record; a change is a new version'
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "CompanyQuotationDraft_record" BEFORE UPDATE OR DELETE ON "CompanyQuotationDraft"
  FOR EACH ROW EXECUTE FUNCTION "CompanyQuotationDraft_approved_is_a_record"();

ALTER TABLE "InsuranceApplicationCorrection"
  ADD CONSTRAINT "InsuranceApplicationCorrection_states_its_reason"
  CHECK (char_length(btrim("reason")) >= 10);
ALTER TABLE "InsuranceApplicationCorrection"
  ADD CONSTRAINT "InsuranceApplicationCorrection_is_one_kind"
  CHECK (
    ("responseId" IS NULL AND "previousReceivedOn" IS NOT NULL AND "correctedReceivedOn" IS NOT NULL
       AND "correctedReceivedOn" <> "previousReceivedOn")
    OR ("responseId" IS NOT NULL AND "previousReceivedOn" IS NULL AND "correctedReceivedOn" IS NULL)
  );
ALTER TABLE "GateQuotation"
  ADD CONSTRAINT "GateQuotation_total_adds_up"
  CHECK ("total" = "premium" + "fees" + "taxes");
ALTER TABLE "GateQuotation"
  ADD CONSTRAINT "GateQuotation_amendment_states_its_reason"
  CHECK ("kind" <> 'AMENDMENT' OR ("amendmentReason" IS NOT NULL AND btrim("amendmentReason") <> ''));

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- ASSERTIONS. `db:divergence` cannot see a policy or a trigger, so they are checked here.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  n int;
  t text;
BEGIN
  -- 1. Every gate table is FORCED and has a read policy naming both columns.
  FOREACH t IN ARRAY ARRAY['GateRequest','GateRequestEvent','GateInformationRequest','GateQuotation',
                           'GateApplication','GateApplicationResponse'] LOOP
    SELECT count(*) INTO n FROM pg_class c
     WHERE c.relname = t AND c.relrowsecurity AND c.relforcerowsecurity;
    IF n <> 1 THEN RAISE EXCEPTION 'module 19: % is not under FORCED row security', t; END IF;
    SELECT count(*) INTO n FROM pg_policies p
     WHERE p.tablename = t AND p.cmd = 'SELECT'
       AND p.qual LIKE '%officeOrganizationId%' AND p.qual LIKE '%companyOrganizationId%';
    IF n <> 1 THEN RAISE EXCEPTION 'module 19: % has no two-party read policy', t; END IF;
    -- 2. And NO policy on a gate table applies to DELETE or to ALL.
    SELECT count(*) INTO n FROM pg_policies p WHERE p.tablename = t AND p.cmd IN ('DELETE', 'ALL');
    IF n <> 0 THEN RAISE EXCEPTION 'module 19: % has a policy that permits DELETE', t; END IF;
  END LOOP;

  -- 3. ⛔ NO EXISTING TABLE'S POLICY WAS WIDENED: outside the gate tables, no policy in this
  --    database mentions either gate column.
  SELECT count(*) INTO n FROM pg_policies p
   WHERE p.tablename NOT LIKE 'Gate%'
     AND (coalesce(p.qual, '') || coalesce(p.with_check, '')) ~ '(officeOrganizationId|companyOrganizationId|gate_current_org)';
  IF n <> 0 THEN RAISE EXCEPTION 'module 19: % policies outside the gate tables read a gate column', n; END IF;

  -- 4. The commission switch: off by default, and off in every row.
  SELECT count(*) INTO n FROM "Organization" WHERE "showCommissionOnCustomerPaper";
  IF n <> 0 THEN RAISE EXCEPTION 'decision 221: % organizations still print the commission by default', n; END IF;

  RAISE NOTICE 'module 19 part 1: 6 gate tables under forced two-party policies; 3 tenant tables; no existing policy touched';
END $$;
