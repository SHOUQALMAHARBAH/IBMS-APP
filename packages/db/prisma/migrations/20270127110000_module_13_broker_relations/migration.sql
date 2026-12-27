-- MODULE 13 part 1 — customers moving between brokers, and co-brokerage.
--
-- Owner decision 224/1: no data moves between two offices inside the system. Every table here is
-- an ordinary tenant table of ONE office under its own forced policy; none names another office
-- of this system, and no existing policy is widened.

-- CreateEnum
CREATE TYPE "BrokerArrivalCompanyAnswer" AS ENUM ('NOT_YET', 'ACCEPTED', 'REFUSED');

-- CreateEnum
CREATE TYPE "LicenseWindDownArrangementKind" AS ENUM ('OTHER_LICENSED_BROKER', 'INSURER');

-- CreateTable
CREATE TABLE "BrokerArrival" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "insurerId" TEXT NOT NULL,
    "authorizationSignedOn" DATE NOT NULL,
    "authorizationDocumentId" TEXT NOT NULL,
    "customerToldCompanyOn" DATE,
    "companyAnswer" "BrokerArrivalCompanyAnswer" NOT NULL DEFAULT 'NOT_YET',
    "companyAnsweredOn" DATE,
    "companyAnswerNote" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BrokerArrival_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PolicyHeldThroughAnotherBroker" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "arrivalId" TEXT,
    "insurerId" TEXT NOT NULL,
    "insuranceLineId" TEXT,
    "officeInsuranceLineId" TEXT,
    "policyNumber" TEXT,
    "endsOn" DATE NOT NULL,
    "renewalOpportunityId" TEXT,
    "renewalRaisedAt" TIMESTAMP(3),
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PolicyHeldThroughAnotherBroker_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerDeparture" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "leftOn" DATE NOT NULL,
    "documentId" TEXT,
    "note" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerDeparture_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SoleBrokerAppointment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "signedOn" DATE NOT NULL,
    "validFrom" DATE NOT NULL,
    "validTo" DATE,
    "documentId" TEXT NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SoleBrokerAppointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BrokerRelationLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "arrivalId" TEXT,
    "departureId" TEXT,
    "appointmentId" TEXT,
    "insuranceLineId" TEXT,
    "officeInsuranceLineId" TEXT,

    CONSTRAINT "BrokerRelationLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoBrokerageAgreement" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "insurerId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "otherBrokerName" TEXT NOT NULL,
    "otherBrokerLicenseNumber" TEXT,
    "otherBrokerLicenseExpiresOn" DATE,
    "licenseMissingReason" TEXT,
    "customerConsentDocumentId" TEXT,
    "customerConsentMissingReason" TEXT,
    "insurerConsentDocumentId" TEXT,
    "insurerConsentMissingReason" TEXT,
    "agreementDocumentId" TEXT,
    "agreementMissingReason" TEXT,
    "duties" TEXT,
    "ourSharePercent" DECIMAL(5,2),
    "otherSharePercent" DECIMAL(5,2),
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoBrokerageAgreement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LicenseWindDownArrangement" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "kind" "LicenseWindDownArrangementKind" NOT NULL,
    "otherBrokerName" TEXT,
    "otherBrokerLicenseNumber" TEXT,
    "customerConsentDocumentId" TEXT,
    "insurerToldOn" DATE,
    "note" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LicenseWindDownArrangement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BrokerArrival_organizationId_idx" ON "BrokerArrival"("organizationId");

-- CreateIndex
CREATE INDEX "BrokerArrival_customerId_idx" ON "BrokerArrival"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "PolicyHeldThroughAnotherBroker_renewalOpportunityId_key" ON "PolicyHeldThroughAnotherBroker"("renewalOpportunityId");

-- CreateIndex
CREATE INDEX "PolicyHeldThroughAnotherBroker_organizationId_idx" ON "PolicyHeldThroughAnotherBroker"("organizationId");

-- CreateIndex
CREATE INDEX "PolicyHeldThroughAnotherBroker_customerId_idx" ON "PolicyHeldThroughAnotherBroker"("customerId");

-- CreateIndex
CREATE INDEX "PolicyHeldThroughAnotherBroker_endsOn_idx" ON "PolicyHeldThroughAnotherBroker"("endsOn");

-- CreateIndex
CREATE INDEX "CustomerDeparture_organizationId_idx" ON "CustomerDeparture"("organizationId");

-- CreateIndex
CREATE INDEX "CustomerDeparture_customerId_idx" ON "CustomerDeparture"("customerId");

-- CreateIndex
CREATE INDEX "SoleBrokerAppointment_organizationId_idx" ON "SoleBrokerAppointment"("organizationId");

-- CreateIndex
CREATE INDEX "SoleBrokerAppointment_customerId_idx" ON "SoleBrokerAppointment"("customerId");

-- CreateIndex
CREATE INDEX "BrokerRelationLine_organizationId_idx" ON "BrokerRelationLine"("organizationId");

-- CreateIndex
CREATE INDEX "BrokerRelationLine_arrivalId_idx" ON "BrokerRelationLine"("arrivalId");

-- CreateIndex
CREATE INDEX "BrokerRelationLine_departureId_idx" ON "BrokerRelationLine"("departureId");

-- CreateIndex
CREATE INDEX "BrokerRelationLine_appointmentId_idx" ON "BrokerRelationLine"("appointmentId");

-- CreateIndex
CREATE INDEX "CoBrokerageAgreement_organizationId_idx" ON "CoBrokerageAgreement"("organizationId");

-- CreateIndex
CREATE INDEX "CoBrokerageAgreement_customerId_idx" ON "CoBrokerageAgreement"("customerId");

-- CreateIndex
CREATE INDEX "LicenseWindDownArrangement_organizationId_idx" ON "LicenseWindDownArrangement"("organizationId");

-- CreateIndex
CREATE INDEX "LicenseWindDownArrangement_policyId_recordedAt_idx" ON "LicenseWindDownArrangement"("policyId", "recordedAt");

-- AddForeignKey
ALTER TABLE "BrokerArrival" ADD CONSTRAINT "BrokerArrival_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerArrival" ADD CONSTRAINT "BrokerArrival_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerArrival" ADD CONSTRAINT "BrokerArrival_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerArrival" ADD CONSTRAINT "BrokerArrival_authorizationDocumentId_fkey" FOREIGN KEY ("authorizationDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolicyHeldThroughAnotherBroker" ADD CONSTRAINT "PolicyHeldThroughAnotherBroker_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolicyHeldThroughAnotherBroker" ADD CONSTRAINT "PolicyHeldThroughAnotherBroker_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolicyHeldThroughAnotherBroker" ADD CONSTRAINT "PolicyHeldThroughAnotherBroker_arrivalId_fkey" FOREIGN KEY ("arrivalId") REFERENCES "BrokerArrival"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolicyHeldThroughAnotherBroker" ADD CONSTRAINT "PolicyHeldThroughAnotherBroker_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolicyHeldThroughAnotherBroker" ADD CONSTRAINT "PolicyHeldThroughAnotherBroker_insuranceLineId_fkey" FOREIGN KEY ("insuranceLineId") REFERENCES "InsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolicyHeldThroughAnotherBroker" ADD CONSTRAINT "PolicyHeldThroughAnotherBroker_officeInsuranceLineId_fkey" FOREIGN KEY ("officeInsuranceLineId") REFERENCES "OfficeInsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolicyHeldThroughAnotherBroker" ADD CONSTRAINT "PolicyHeldThroughAnotherBroker_renewalOpportunityId_fkey" FOREIGN KEY ("renewalOpportunityId") REFERENCES "Opportunity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerDeparture" ADD CONSTRAINT "CustomerDeparture_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerDeparture" ADD CONSTRAINT "CustomerDeparture_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerDeparture" ADD CONSTRAINT "CustomerDeparture_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SoleBrokerAppointment" ADD CONSTRAINT "SoleBrokerAppointment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SoleBrokerAppointment" ADD CONSTRAINT "SoleBrokerAppointment_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SoleBrokerAppointment" ADD CONSTRAINT "SoleBrokerAppointment_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerRelationLine" ADD CONSTRAINT "BrokerRelationLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerRelationLine" ADD CONSTRAINT "BrokerRelationLine_arrivalId_fkey" FOREIGN KEY ("arrivalId") REFERENCES "BrokerArrival"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerRelationLine" ADD CONSTRAINT "BrokerRelationLine_departureId_fkey" FOREIGN KEY ("departureId") REFERENCES "CustomerDeparture"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerRelationLine" ADD CONSTRAINT "BrokerRelationLine_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "SoleBrokerAppointment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerRelationLine" ADD CONSTRAINT "BrokerRelationLine_insuranceLineId_fkey" FOREIGN KEY ("insuranceLineId") REFERENCES "InsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerRelationLine" ADD CONSTRAINT "BrokerRelationLine_officeInsuranceLineId_fkey" FOREIGN KEY ("officeInsuranceLineId") REFERENCES "OfficeInsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoBrokerageAgreement" ADD CONSTRAINT "CoBrokerageAgreement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoBrokerageAgreement" ADD CONSTRAINT "CoBrokerageAgreement_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoBrokerageAgreement" ADD CONSTRAINT "CoBrokerageAgreement_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoBrokerageAgreement" ADD CONSTRAINT "CoBrokerageAgreement_customerConsentDocumentId_fkey" FOREIGN KEY ("customerConsentDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoBrokerageAgreement" ADD CONSTRAINT "CoBrokerageAgreement_insurerConsentDocumentId_fkey" FOREIGN KEY ("insurerConsentDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoBrokerageAgreement" ADD CONSTRAINT "CoBrokerageAgreement_agreementDocumentId_fkey" FOREIGN KEY ("agreementDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LicenseWindDownArrangement" ADD CONSTRAINT "LicenseWindDownArrangement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LicenseWindDownArrangement" ADD CONSTRAINT "LicenseWindDownArrangement_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "Policy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LicenseWindDownArrangement" ADD CONSTRAINT "LicenseWindDownArrangement_customerConsentDocumentId_fkey" FOREIGN KEY ("customerConsentDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── What the rows must always say ────────────────────────────────────────────────────────────

-- A line row has exactly one parent and exactly one line.
ALTER TABLE "BrokerRelationLine" ADD CONSTRAINT "BrokerRelationLine_one_parent"
  CHECK (num_nonnulls("arrivalId", "departureId", "appointmentId") = 1);
ALTER TABLE "BrokerRelationLine" ADD CONSTRAINT "BrokerRelationLine_one_line"
  CHECK (num_nonnulls("insuranceLineId", "officeInsuranceLineId") = 1);
ALTER TABLE "PolicyHeldThroughAnotherBroker" ADD CONSTRAINT "PolicyHeldThroughAnotherBroker_one_line"
  CHECK (num_nonnulls("insuranceLineId", "officeInsuranceLineId") = 1);

-- The company's answer has its date, and no date stands without an answer.
ALTER TABLE "BrokerArrival" ADD CONSTRAINT "BrokerArrival_answer_has_date"
  CHECK (("companyAnswer" = 'NOT_YET') = ("companyAnsweredOn" IS NULL));

-- An appointment letter does not end before it begins.
ALTER TABLE "SoleBrokerAppointment" ADD CONSTRAINT "SoleBrokerAppointment_dates_in_order"
  CHECK ("validTo" IS NULL OR "validTo" >= "validFrom");

-- Art. 16/ط — each of the four conditions has its evidence, or a written reason it is missing.
ALTER TABLE "CoBrokerageAgreement" ADD CONSTRAINT "CoBrokerageAgreement_license_or_reason"
  CHECK (
    ("otherBrokerLicenseNumber" IS NOT NULL AND length(btrim("otherBrokerLicenseNumber")) > 0
       AND "otherBrokerLicenseExpiresOn" IS NOT NULL)
    OR length(btrim(coalesce("licenseMissingReason", ''))) >= 10
  );
ALTER TABLE "CoBrokerageAgreement" ADD CONSTRAINT "CoBrokerageAgreement_customer_consent_or_reason"
  CHECK ("customerConsentDocumentId" IS NOT NULL
    OR length(btrim(coalesce("customerConsentMissingReason", ''))) >= 10);
ALTER TABLE "CoBrokerageAgreement" ADD CONSTRAINT "CoBrokerageAgreement_insurer_consent_or_reason"
  CHECK ("insurerConsentDocumentId" IS NOT NULL
    OR length(btrim(coalesce("insurerConsentMissingReason", ''))) >= 10);
ALTER TABLE "CoBrokerageAgreement" ADD CONSTRAINT "CoBrokerageAgreement_agreement_or_reason"
  CHECK ("agreementDocumentId" IS NOT NULL
    OR length(btrim(coalesce("agreementMissingReason", ''))) >= 10);
-- The split is stored, and it cannot say more than the whole.
ALTER TABLE "CoBrokerageAgreement" ADD CONSTRAINT "CoBrokerageAgreement_split_within_whole"
  CHECK (
    ("ourSharePercent" IS NULL OR ("ourSharePercent" >= 0 AND "ourSharePercent" <= 100))
    AND ("otherSharePercent" IS NULL OR ("otherSharePercent" >= 0 AND "otherSharePercent" <= 100))
    AND (coalesce("ourSharePercent", 0) + coalesce("otherSharePercent", 0) <= 100)
  );

-- An arrangement with another broker names that broker.
ALTER TABLE "LicenseWindDownArrangement" ADD CONSTRAINT "LicenseWindDownArrangement_broker_named"
  CHECK ("kind" <> 'OTHER_LICENSED_BROKER'
    OR length(btrim(coalesce("otherBrokerName", ''))) > 0);

-- ── Tenant isolation: ENABLE + FORCE + one policy, on every table ────────────────────────────

ALTER TABLE "BrokerArrival" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BrokerArrival" FORCE ROW LEVEL SECURITY;
CREATE POLICY "BrokerArrival_tenant_isolation" ON "BrokerArrival"
  USING ("organizationId" = current_setting('app.current_org_id', true));

ALTER TABLE "PolicyHeldThroughAnotherBroker" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PolicyHeldThroughAnotherBroker" FORCE ROW LEVEL SECURITY;
CREATE POLICY "PolicyHeldThroughAnotherBroker_tenant_isolation" ON "PolicyHeldThroughAnotherBroker"
  USING ("organizationId" = current_setting('app.current_org_id', true));

ALTER TABLE "CustomerDeparture" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CustomerDeparture" FORCE ROW LEVEL SECURITY;
CREATE POLICY "CustomerDeparture_tenant_isolation" ON "CustomerDeparture"
  USING ("organizationId" = current_setting('app.current_org_id', true));

ALTER TABLE "SoleBrokerAppointment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SoleBrokerAppointment" FORCE ROW LEVEL SECURITY;
CREATE POLICY "SoleBrokerAppointment_tenant_isolation" ON "SoleBrokerAppointment"
  USING ("organizationId" = current_setting('app.current_org_id', true));

ALTER TABLE "BrokerRelationLine" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BrokerRelationLine" FORCE ROW LEVEL SECURITY;
CREATE POLICY "BrokerRelationLine_tenant_isolation" ON "BrokerRelationLine"
  USING ("organizationId" = current_setting('app.current_org_id', true));

ALTER TABLE "CoBrokerageAgreement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CoBrokerageAgreement" FORCE ROW LEVEL SECURITY;
CREATE POLICY "CoBrokerageAgreement_tenant_isolation" ON "CoBrokerageAgreement"
  USING ("organizationId" = current_setting('app.current_org_id', true));

ALTER TABLE "LicenseWindDownArrangement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LicenseWindDownArrangement" FORCE ROW LEVEL SECURITY;
CREATE POLICY "LicenseWindDownArrangement_tenant_isolation" ON "LicenseWindDownArrangement"
  USING ("organizationId" = current_setting('app.current_org_id', true));

-- ── Written once: a departure, an appointment letter, a wind-down arrangement and every line ──

CREATE TRIGGER "CustomerDeparture_immutable"
  BEFORE UPDATE OR DELETE ON "CustomerDeparture"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();

CREATE TRIGGER "SoleBrokerAppointment_immutable"
  BEFORE UPDATE OR DELETE ON "SoleBrokerAppointment"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();

CREATE TRIGGER "BrokerRelationLine_immutable"
  BEFORE UPDATE OR DELETE ON "BrokerRelationLine"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();

CREATE TRIGGER "LicenseWindDownArrangement_immutable"
  BEFORE UPDATE OR DELETE ON "LicenseWindDownArrangement"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();

-- Asserted here so a table added without its policy fails the migration rather than a later test.
DO $$
DECLARE t TEXT; n INT;
BEGIN
  FOREACH t IN ARRAY ARRAY['BrokerArrival','PolicyHeldThroughAnotherBroker','CustomerDeparture',
    'SoleBrokerAppointment','BrokerRelationLine','CoBrokerageAgreement','LicenseWindDownArrangement']
  LOOP
    SELECT count(*) INTO n FROM pg_policies WHERE tablename = t;
    IF n <> 1 THEN RAISE EXCEPTION 'module 13: table % has % policies, expected 1', t, n; END IF;
    IF NOT (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE relname = t) THEN
      RAISE EXCEPTION 'module 13: table % is not under forced row-level security', t;
    END IF;
  END LOOP;
END $$;
