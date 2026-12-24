-- MODULE 6 — requests for quotes and quotations.
-- Owner decisions 212 (the letters), 217 (a suspended agreement warns), 218 (consent per
-- insurer, validity, the formal application and its fourteen working days), 219 (the product
-- reference number), 175 (coverage on the quotation) and 204 ruling 2 (the insurer's form).
--
-- ⛔ NOTHING IS DROPPED. `CoverNote` keeps every row it holds: `policyId` becomes optional and a
-- link to the quotation is added beside it. A request already open keeps the response time it
-- began with: its own figure is copied to each of its company lines.

-- CreateEnum
CREATE TYPE "RfqSendChannel" AS ENUM ('DOWNLOADED_BY_EMPLOYEE', 'OFFICE_MAILBOX');

-- CreateEnum
CREATE TYPE "ValidityConfirmationMethod" AS ENUM ('PHONE', 'EMAIL', 'LETTER', 'IN_PERSON');

-- CreateEnum
CREATE TYPE "InsuranceApplicationResponseKind" AS ENUM ('ACCEPTED', 'REFUSED');

-- CreateEnum
CREATE TYPE "QuotationLetterKind" AS ENUM ('ACCEPTANCE', 'APOLOGY');

-- AlterEnum
ALTER TYPE "DocumentCategory" ADD VALUE 'COVER_NOTE';

-- AlterTable
ALTER TABLE "ConsentRecord" ADD COLUMN     "insurerId" TEXT;

-- AlterTable
ALTER TABLE "CoverNote" ADD COLUMN     "coverNoteNumber" TEXT,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "documentId" TEXT,
ADD COLUMN     "expiryAlertSentAt" TIMESTAMP(3),
ADD COLUMN     "quotationId" TEXT,
ADD COLUMN     "recordedByUserId" TEXT,
ALTER COLUMN "policyId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "quotationValidityDays" INTEGER;

-- AlterTable
ALTER TABLE "Quotation" ADD COLUMN     "extensions" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "namedPerils" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "sumsInsured" JSONB,
ADD COLUMN     "validUntil" DATE;

-- AlterTable
ALTER TABLE "RFQ" ADD COLUMN     "requestNumber" TEXT;

-- AlterTable
ALTER TABLE "RFQInsurer" ADD COLUMN     "followUpThresholdDays" INTEGER,
ADD COLUMN     "formAnswers" JSONB,
ADD COLUMN     "formFilledAt" TIMESTAMP(3),
ADD COLUMN     "formFilledByUserId" TEXT,
ADD COLUMN     "formTemplateId" TEXT,
ADD COLUMN     "sendChannel" "RfqSendChannel";

-- CreateTable
CREATE TABLE "InsurerProductReference" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "insurerId" TEXT NOT NULL,
    "insurerOfferedLineId" TEXT NOT NULL,
    "referenceNumber" TEXT,
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "recordedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InsurerProductReference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrganizationCapitalSplit" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "generalAmount" DECIMAL(18,3) NOT NULL,
    "lifeAmount" DECIMAL(18,3) NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "recordedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrganizationCapitalSplit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfficeCounter" (
    "organizationId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "lastValue" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "OfficeCounter_pkey" PRIMARY KEY ("organizationId","kind","year")
);

-- CreateTable
CREATE TABLE "DataTransferRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "rfqInsurerId" TEXT NOT NULL,
    "insurerId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "purpose" "ConsentPurpose" NOT NULL,
    "consentRecordId" TEXT NOT NULL,
    "dataCategories" TEXT[],
    "channel" "RfqSendChannel" NOT NULL,
    "sentByUserId" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DataTransferRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuotationValidityConfirmation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "confirmedByName" TEXT NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL,
    "method" "ValidityConfirmationMethod" NOT NULL,
    "note" TEXT,
    "recordedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuotationValidityConfirmation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InsuranceApplication" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "insurerId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "applicationReference" TEXT,
    "receivedByInsurerOn" DATE NOT NULL,
    "recordedByUserId" TEXT,
    "deemedAcceptanceNotifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InsuranceApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InsuranceApplicationResponse" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "kind" "InsuranceApplicationResponseKind" NOT NULL,
    "respondedOn" DATE NOT NULL,
    "inWriting" BOOLEAN NOT NULL DEFAULT true,
    "note" TEXT,
    "recordedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InsuranceApplicationResponse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuotationLetter" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "kind" "QuotationLetterKind" NOT NULL,
    "bodyText" TEXT NOT NULL,
    "issuedByUserId" TEXT,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuotationLetter_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InsurerProductReference_organizationId_idx" ON "InsurerProductReference"("organizationId");

-- CreateIndex
CREATE INDEX "InsurerProductReference_insurerId_idx" ON "InsurerProductReference"("insurerId");

-- CreateIndex
CREATE INDEX "InsurerProductReference_insurerOfferedLineId_effectiveFrom_idx" ON "InsurerProductReference"("insurerOfferedLineId", "effectiveFrom");

-- CreateIndex
CREATE INDEX "OrganizationCapitalSplit_organizationId_idx" ON "OrganizationCapitalSplit"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "DataTransferRecord_rfqInsurerId_key" ON "DataTransferRecord"("rfqInsurerId");

-- CreateIndex
CREATE INDEX "DataTransferRecord_organizationId_sentAt_idx" ON "DataTransferRecord"("organizationId", "sentAt");

-- CreateIndex
CREATE INDEX "DataTransferRecord_insurerId_idx" ON "DataTransferRecord"("insurerId");

-- CreateIndex
CREATE INDEX "DataTransferRecord_customerId_idx" ON "DataTransferRecord"("customerId");

-- CreateIndex
CREATE INDEX "QuotationValidityConfirmation_organizationId_idx" ON "QuotationValidityConfirmation"("organizationId");

-- CreateIndex
CREATE INDEX "QuotationValidityConfirmation_quotationId_idx" ON "QuotationValidityConfirmation"("quotationId");

-- CreateIndex
CREATE UNIQUE INDEX "InsuranceApplication_quotationId_key" ON "InsuranceApplication"("quotationId");

-- CreateIndex
CREATE INDEX "InsuranceApplication_organizationId_idx" ON "InsuranceApplication"("organizationId");

-- CreateIndex
CREATE INDEX "InsuranceApplication_opportunityId_idx" ON "InsuranceApplication"("opportunityId");

-- CreateIndex
CREATE INDEX "InsuranceApplicationResponse_organizationId_idx" ON "InsuranceApplicationResponse"("organizationId");

-- CreateIndex
CREATE INDEX "InsuranceApplicationResponse_applicationId_idx" ON "InsuranceApplicationResponse"("applicationId");

-- CreateIndex
CREATE INDEX "QuotationLetter_organizationId_idx" ON "QuotationLetter"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "QuotationLetter_quotationId_kind_key" ON "QuotationLetter"("quotationId", "kind");

-- CreateIndex
CREATE INDEX "ConsentRecord_customerId_insurerId_idx" ON "ConsentRecord"("customerId", "insurerId");

-- CreateIndex
CREATE INDEX "CoverNote_quotationId_idx" ON "CoverNote"("quotationId");

-- CreateIndex
CREATE INDEX "CoverNote_expiresAt_idx" ON "CoverNote"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "RFQ_organizationId_requestNumber_key" ON "RFQ"("organizationId", "requestNumber");

-- AddForeignKey
ALTER TABLE "RFQInsurer" ADD CONSTRAINT "RFQInsurer_formTemplateId_fkey" FOREIGN KEY ("formTemplateId") REFERENCES "OfficeInsurerFormTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoverNote" ADD CONSTRAINT "CoverNote_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoverNote" ADD CONSTRAINT "CoverNote_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsentRecord" ADD CONSTRAINT "ConsentRecord_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsurerProductReference" ADD CONSTRAINT "InsurerProductReference_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsurerProductReference" ADD CONSTRAINT "InsurerProductReference_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsurerProductReference" ADD CONSTRAINT "InsurerProductReference_insurerOfferedLineId_fkey" FOREIGN KEY ("insurerOfferedLineId") REFERENCES "InsurerOfferedLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationCapitalSplit" ADD CONSTRAINT "OrganizationCapitalSplit_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeCounter" ADD CONSTRAINT "OfficeCounter_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataTransferRecord" ADD CONSTRAINT "DataTransferRecord_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataTransferRecord" ADD CONSTRAINT "DataTransferRecord_rfqInsurerId_fkey" FOREIGN KEY ("rfqInsurerId") REFERENCES "RFQInsurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataTransferRecord" ADD CONSTRAINT "DataTransferRecord_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataTransferRecord" ADD CONSTRAINT "DataTransferRecord_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataTransferRecord" ADD CONSTRAINT "DataTransferRecord_consentRecordId_fkey" FOREIGN KEY ("consentRecordId") REFERENCES "ConsentRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotationValidityConfirmation" ADD CONSTRAINT "QuotationValidityConfirmation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotationValidityConfirmation" ADD CONSTRAINT "QuotationValidityConfirmation_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsuranceApplication" ADD CONSTRAINT "InsuranceApplication_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsuranceApplication" ADD CONSTRAINT "InsuranceApplication_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsuranceApplication" ADD CONSTRAINT "InsuranceApplication_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsuranceApplicationResponse" ADD CONSTRAINT "InsuranceApplicationResponse_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsuranceApplicationResponse" ADD CONSTRAINT "InsuranceApplicationResponse_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "InsuranceApplication"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotationLetter" ADD CONSTRAINT "QuotationLetter_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotationLetter" ADD CONSTRAINT "QuotationLetter_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Row security: every new table carries organizationId and one tenant policy.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE "InsurerProductReference" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InsurerProductReference" FORCE ROW LEVEL SECURITY;
CREATE POLICY "InsurerProductReference_tenant_isolation" ON "InsurerProductReference"
  USING ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "OrganizationCapitalSplit" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrganizationCapitalSplit" FORCE ROW LEVEL SECURITY;
CREATE POLICY "OrganizationCapitalSplit_tenant_isolation" ON "OrganizationCapitalSplit"
  USING ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "OfficeCounter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OfficeCounter" FORCE ROW LEVEL SECURITY;
CREATE POLICY "OfficeCounter_tenant_isolation" ON "OfficeCounter"
  USING ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "DataTransferRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DataTransferRecord" FORCE ROW LEVEL SECURITY;
CREATE POLICY "DataTransferRecord_tenant_isolation" ON "DataTransferRecord"
  USING ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "QuotationValidityConfirmation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "QuotationValidityConfirmation" FORCE ROW LEVEL SECURITY;
CREATE POLICY "QuotationValidityConfirmation_tenant_isolation" ON "QuotationValidityConfirmation"
  USING ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "InsuranceApplication" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InsuranceApplication" FORCE ROW LEVEL SECURITY;
CREATE POLICY "InsuranceApplication_tenant_isolation" ON "InsuranceApplication"
  USING ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "InsuranceApplicationResponse" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InsuranceApplicationResponse" FORCE ROW LEVEL SECURITY;
CREATE POLICY "InsuranceApplicationResponse_tenant_isolation" ON "InsuranceApplicationResponse"
  USING ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "QuotationLetter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "QuotationLetter" FORCE ROW LEVEL SECURITY;
CREATE POLICY "QuotationLetter_tenant_isolation" ON "QuotationLetter"
  USING ("organizationId" = current_setting('app.current_org_id', true));

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- CHECKs
-- ─────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE "CoverNote"
  ADD CONSTRAINT "CoverNote_hangs_on_a_quotation_or_a_policy" CHECK (
    "policyId" IS NOT NULL OR "quotationId" IS NOT NULL
  ),
  ADD CONSTRAINT "CoverNote_ends_after_it_starts" CHECK ("expiresAt" > "issuedAt");

ALTER TABLE "RFQInsurer"
  ADD CONSTRAINT "RFQInsurer_followUpThresholdDays_positive" CHECK (
    "followUpThresholdDays" IS NULL OR "followUpThresholdDays" >= 1
  );

ALTER TABLE "Organization"
  ADD CONSTRAINT "Organization_quotationValidityDays_positive" CHECK (
    "quotationValidityDays" IS NULL OR "quotationValidityDays" >= 1
  );

ALTER TABLE "OrganizationCapitalSplit"
  ADD CONSTRAINT "OrganizationCapitalSplit_amounts_not_negative" CHECK (
    "generalAmount" >= 0 AND "lifeAmount" >= 0
  ),
  ADD CONSTRAINT "OrganizationCapitalSplit_period_in_order" CHECK (
    "effectiveTo" IS NULL OR "effectiveTo" >= "effectiveFrom"
  );

ALTER TABLE "InsurerProductReference"
  ADD CONSTRAINT "InsurerProductReference_period_in_order" CHECK (
    "effectiveTo" IS NULL OR "effectiveTo" >= "effectiveFrom"
  ),
  ADD CONSTRAINT "InsurerProductReference_number_not_blank" CHECK (
    "referenceNumber" IS NULL OR btrim("referenceNumber") <> ''
  );

ALTER TABLE "DataTransferRecord"
  ADD CONSTRAINT "DataTransferRecord_names_its_categories" CHECK (
    cardinality("dataCategories") >= 1
  );

-- One row in force per line of insurance, and one capital split in force per office.
CREATE UNIQUE INDEX "InsurerProductReference_one_in_force_per_line"
  ON "InsurerProductReference" ("insurerOfferedLineId") WHERE "effectiveTo" IS NULL;
CREATE UNIQUE INDEX "OrganizationCapitalSplit_one_in_force_per_office"
  ON "OrganizationCapitalSplit" ("organizationId") WHERE "effectiveTo" IS NULL;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Dated chains: the only permitted update closes the row in force; nothing is deleted.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
CREATE FUNCTION "module6_dated_row_append_only"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION '% rows are never deleted: a change adds a dated row', TG_TABLE_NAME
      USING ERRCODE = 'restrict_violation';
  END IF;
  IF OLD."effectiveTo" IS NOT NULL
     OR NEW."effectiveTo" IS NULL
     OR (to_jsonb(NEW) - 'effectiveTo') IS DISTINCT FROM (to_jsonb(OLD) - 'effectiveTo') THEN
    RAISE EXCEPTION '%: the only permitted update closes the row in force', TG_TABLE_NAME
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "InsurerProductReference_no_rewrite"
  BEFORE UPDATE OR DELETE ON "InsurerProductReference"
  FOR EACH ROW EXECUTE FUNCTION "module6_dated_row_append_only"();
CREATE TRIGGER "OrganizationCapitalSplit_no_rewrite"
  BEFORE UPDATE OR DELETE ON "OrganizationCapitalSplit"
  FOR EACH ROW EXECUTE FUNCTION "module6_dated_row_append_only"();

-- Records: written once, never edited, never deleted.
CREATE FUNCTION "module6_record_is_immutable"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% rows are a record: never edited and never deleted', TG_TABLE_NAME
    USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "DataTransferRecord_immutable"
  BEFORE UPDATE OR DELETE ON "DataTransferRecord"
  FOR EACH ROW EXECUTE FUNCTION "module6_record_is_immutable"();
CREATE TRIGGER "QuotationValidityConfirmation_immutable"
  BEFORE UPDATE OR DELETE ON "QuotationValidityConfirmation"
  FOR EACH ROW EXECUTE FUNCTION "module6_record_is_immutable"();
CREATE TRIGGER "InsuranceApplicationResponse_immutable"
  BEFORE UPDATE OR DELETE ON "InsuranceApplicationResponse"
  FOR EACH ROW EXECUTE FUNCTION "module6_record_is_immutable"();
CREATE TRIGGER "QuotationLetter_immutable"
  BEFORE UPDATE OR DELETE ON "QuotationLetter"
  FOR EACH ROW EXECUTE FUNCTION "module6_record_is_immutable"();

-- The application: only the sweep's one stamp may ever change, and only once.
CREATE FUNCTION "InsuranceApplication_only_the_notice_stamp"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'InsuranceApplication rows are never deleted' USING ERRCODE = 'restrict_violation';
  END IF;
  IF OLD."deemedAcceptanceNotifiedAt" IS NOT NULL
     OR (to_jsonb(NEW) - 'deemedAcceptanceNotifiedAt') IS DISTINCT FROM (to_jsonb(OLD) - 'deemedAcceptanceNotifiedAt') THEN
    RAISE EXCEPTION 'InsuranceApplication: the date the company received it is a record and is not edited'
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "InsuranceApplication_no_rewrite"
  BEFORE UPDATE OR DELETE ON "InsuranceApplication"
  FOR EACH ROW EXECUTE FUNCTION "InsuranceApplication_only_the_notice_stamp"();

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 «No row, no send» (item 3), held by the DATABASE. DEFERRED to commit, so the service may
-- write the two statements in either order inside one transaction — and a writer that moves a
-- line to SENT without the transfer row cannot commit at all.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
CREATE FUNCTION "RFQInsurer_send_needs_its_transfer_row"() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "DataTransferRecord" d WHERE d."rfqInsurerId" = NEW."id") THEN
    RAISE EXCEPTION 'RFQInsurer %: a request is not sent without its data-transfer row (module 6 item 3)', NEW."id"
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER "RFQInsurer_no_send_without_transfer_row"
  AFTER UPDATE OF "status" ON "RFQInsurer"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  WHEN (OLD."status" = 'READY_TO_SEND' AND NEW."status" = 'SENT')
  EXECUTE FUNCTION "RFQInsurer_send_needs_its_transfer_row"();

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Back-fills. Neither invents a fact.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- (1) Every existing company line takes its OWN request's figure — «Requests already open keep
--     the number they began with».
UPDATE "RFQInsurer" ri
   SET "followUpThresholdDays" = r."followUpThresholdDays"
  FROM "RFQ" r
 WHERE r."id" = ri."rfqId" AND ri."followUpThresholdDays" IS NULL;

-- (2) Every existing request takes a number, in the order it was issued, per office and year.
WITH numbered AS (
  SELECT "id",
         "organizationId",
         EXTRACT(YEAR FROM "issuedAt")::int AS y,
         row_number() OVER (
           PARTITION BY "organizationId", EXTRACT(YEAR FROM "issuedAt")
           ORDER BY "issuedAt", "id"
         ) AS n
    FROM "RFQ"
)
UPDATE "RFQ" r
   SET "requestNumber" = 'RFQ-' || numbered.y || '-' || lpad(numbered.n::text, 6, '0')
  FROM numbered
 WHERE numbered."id" = r."id";

INSERT INTO "OfficeCounter" ("organizationId", "kind", "year", "lastValue")
SELECT "organizationId", 'RFQ', EXTRACT(YEAR FROM "issuedAt")::int, count(*)
  FROM "RFQ"
 GROUP BY "organizationId", EXTRACT(YEAR FROM "issuedAt")::int;

ALTER TABLE "RFQ" ALTER COLUMN "requestNumber" SET NOT NULL;

-- (3) And every request created from now on draws its number HERE, inside its own insert: the
--     counter row is locked by the upsert, so two inserts in flight wait for each other.
CREATE FUNCTION "RFQ_assign_request_number"() RETURNS trigger AS $$
DECLARE
  y INTEGER := EXTRACT(YEAR FROM COALESCE(NEW."issuedAt", CURRENT_TIMESTAMP))::int;
  n INTEGER;
BEGIN
  IF NEW."requestNumber" IS NOT NULL AND btrim(NEW."requestNumber") <> '' THEN
    RETURN NEW;
  END IF;
  INSERT INTO "OfficeCounter" ("organizationId", "kind", "year", "lastValue")
  VALUES (NEW."organizationId", 'RFQ', y, 1)
  ON CONFLICT ("organizationId", "kind", "year")
  DO UPDATE SET "lastValue" = "OfficeCounter"."lastValue" + 1
  RETURNING "lastValue" INTO n;
  NEW."requestNumber" := 'RFQ-' || y || '-' || lpad(n::text, 6, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "RFQ_assign_request_number"
  BEFORE INSERT ON "RFQ"
  FOR EACH ROW EXECUTE FUNCTION "RFQ_assign_request_number"();

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Assertions: the migration refuses to finish on a shape it did not intend.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  n INTEGER;
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['InsurerProductReference', 'OrganizationCapitalSplit', 'OfficeCounter', 'DataTransferRecord', 'QuotationValidityConfirmation', 'InsuranceApplication', 'InsuranceApplicationResponse', 'QuotationLetter'] LOOP
    SELECT count(*) INTO n FROM pg_class
     WHERE relname = t AND relrowsecurity AND relforcerowsecurity;
    IF n <> 1 THEN RAISE EXCEPTION 'module 6: RLS is not both ENABLED and FORCED on %', t; END IF;
    SELECT count(*) INTO n FROM pg_policies WHERE tablename = t;
    IF n <> 1 THEN RAISE EXCEPTION 'module 6: expected exactly 1 RLS policy on %, found %', t, n; END IF;
  END LOOP;
  SELECT count(*) INTO n FROM "RFQ" WHERE "requestNumber" IS NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'module 6: % requests have no number', n; END IF;
  SELECT count(*) INTO n FROM "RFQInsurer" WHERE "followUpThresholdDays" IS NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'module 6: % company lines have no response time', n; END IF;
  SELECT count(*) INTO n FROM "CoverNote" WHERE "policyId" IS NULL AND "quotationId" IS NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'module 6: % cover notes hang on nothing', n; END IF;
END $$;
