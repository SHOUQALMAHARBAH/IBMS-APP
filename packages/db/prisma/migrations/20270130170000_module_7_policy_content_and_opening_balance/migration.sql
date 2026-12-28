-- Module 7, part 3 (items 9 to 16; the Insurance Contracts Law 11/2026 art. 2, 6, 7 and 8; owner decisions
-- 126, 198 and 225).
--
-- (9)  What a contract must contain, each as its own field; what is missing is declared with a reason.
-- (10) Three persons: the insured, the insured life, the beneficiary. (11) Each from its day to its day.
-- (13) An exact duplicate is refused by the database, judged on all the fields together.
-- (15) Who placed a policy is written on every new one.
-- (16) Opening balance: an old debt entered as what it is.

-- ── (9) The minimum content of a contract ─────────────────────────────────────────────────────
CREATE TABLE "PolicyContractContent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "policyId" TEXT NOT NULL,
    "insurerAddress" TEXT,
    "subjectMatter" TEXT,
    "natureOfRisks" TEXT,
    "concludedOn" TIMESTAMP(3),
    "inceptionTime" TEXT,
    "lossReportingPeriod" INTEGER,
    "lossReportingUnit" TEXT,
    "insurerSignedOn" TIMESTAMP(3),
    "insuredSignedOn" TIMESTAMP(3),
    "otherData" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PolicyContractContent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PolicyContractContent_time_is_a_time" CHECK ("inceptionTime" IS NULL OR "inceptionTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    CONSTRAINT "PolicyContractContent_period_has_its_unit" CHECK (("lossReportingPeriod" IS NULL) = ("lossReportingUnit" IS NULL)),
    CONSTRAINT "PolicyContractContent_period_is_one" CHECK ("lossReportingPeriod" IS NULL OR "lossReportingPeriod" >= 1),
    CONSTRAINT "PolicyContractContent_unit_is_known" CHECK ("lossReportingUnit" IS NULL OR "lossReportingUnit" IN ('HOURS', 'DAYS', 'WORKING_DAYS'))
);
CREATE UNIQUE INDEX "PolicyContractContent_policyId_key" ON "PolicyContractContent"("policyId");
CREATE INDEX "PolicyContractContent_organizationId_idx" ON "PolicyContractContent"("organizationId");
ALTER TABLE "PolicyContractContent" ADD CONSTRAINT "PolicyContractContent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PolicyContractContent" ADD CONSTRAINT "PolicyContractContent_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "Policy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ── (10) and (11) The persons of the contract ─────────────────────────────────────────────────
CREATE TYPE "PolicyPartyRole" AS ENUM ('INSURED', 'LIFE_INSURED', 'BENEFICIARY');
CREATE TABLE "PolicyParty" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "policyId" TEXT NOT NULL,
    "role" "PolicyPartyRole" NOT NULL,
    "fullName" TEXT NOT NULL,
    "address" TEXT,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "effectiveTo" TIMESTAMP(3),
    "sourceEndorsementId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PolicyParty_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PolicyParty_has_a_name" CHECK (btrim("fullName") <> ''),
    CONSTRAINT "PolicyParty_days_in_order" CHECK ("effectiveTo" IS NULL OR "effectiveTo" >= "effectiveFrom")
);
CREATE INDEX "PolicyParty_organizationId_idx" ON "PolicyParty"("organizationId");
CREATE INDEX "PolicyParty_policyId_role_idx" ON "PolicyParty"("policyId", "role");
CREATE INDEX "PolicyParty_sourceEndorsementId_idx" ON "PolicyParty"("sourceEndorsementId");
ALTER TABLE "PolicyParty" ADD CONSTRAINT "PolicyParty_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PolicyParty" ADD CONSTRAINT "PolicyParty_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "Policy"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PolicyParty" ADD CONSTRAINT "PolicyParty_sourceEndorsementId_fkey" FOREIGN KEY ("sourceEndorsementId") REFERENCES "Endorsement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Who the beneficiary becomes, and the customer's written notice (art. 31/a/2 for life).
ALTER TABLE "Endorsement" ADD COLUMN "newBeneficiaries" JSONB;
ALTER TABLE "Endorsement" ADD COLUMN "noticeDocumentId" TEXT;
CREATE INDEX "Endorsement_noticeDocumentId_idx" ON "Endorsement"("noticeDocumentId");
ALTER TABLE "Endorsement" ADD CONSTRAINT "Endorsement_noticeDocumentId_fkey" FOREIGN KEY ("noticeDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── (9) and (13) What was declared at issue, in the employee's own words ──────────────────────
CREATE TYPE "PolicyDeclarationKind" AS ENUM ('MISSING_CONTENT', 'SIMILAR_POLICY');
CREATE TABLE "PolicyIssuanceDeclaration" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "policyId" TEXT NOT NULL,
    "kind" "PolicyDeclarationKind" NOT NULL,
    "missing" TEXT[],
    "otherPolicyIds" TEXT[],
    "reason" TEXT NOT NULL,
    "declaredByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PolicyIssuanceDeclaration_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PolicyIssuanceDeclaration_has_its_reason" CHECK (length(btrim("reason")) >= 10),
    CONSTRAINT "PolicyIssuanceDeclaration_says_what" CHECK (
      ("kind" = 'MISSING_CONTENT' AND cardinality("missing") > 0) OR ("kind" = 'SIMILAR_POLICY' AND cardinality("otherPolicyIds") > 0))
);
CREATE INDEX "PolicyIssuanceDeclaration_organizationId_idx" ON "PolicyIssuanceDeclaration"("organizationId");
CREATE INDEX "PolicyIssuanceDeclaration_policyId_idx" ON "PolicyIssuanceDeclaration"("policyId");
ALTER TABLE "PolicyIssuanceDeclaration" ADD CONSTRAINT "PolicyIssuanceDeclaration_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PolicyIssuanceDeclaration" ADD CONSTRAINT "PolicyIssuanceDeclaration_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "Policy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ── (13) A duplicate is judged on all the fields together, not on the number alone ─────────────
-- A second owner of the same car is a new policy with the same number on purpose. ⛔ An exact copy is not.
DROP INDEX "Policy_organizationId_policyNumber_key";
CREATE INDEX "Policy_organizationId_policyNumber_idx" ON "Policy"("organizationId", "policyNumber");
CREATE UNIQUE INDEX "Policy_exact_duplicate" ON "Policy"
  ("organizationId", "customerId", "insurerId", "insuranceLine", lower(btrim("policyNumber")), "inceptionDate", "expiryDate", "issuedPremium", "currency")
  NULLS NOT DISTINCT
  WHERE "policyNumber" IS NOT NULL AND "status" <> 'CANCELLED';

-- ── (15) Who placed it ────────────────────────────────────────────────────────────────────────
DO $$
DECLARE filled INT; without_one INT; r RECORD;
BEGIN
  UPDATE "Policy" p SET "placedByUserId" = a."userId"
    FROM (SELECT DISTINCT ON ("entityId") "entityId", "userId" FROM "AuditLogEntry"
           WHERE "entityType" = 'Policy' AND "action" = 'CREATE' AND "userId" IS NOT NULL
           ORDER BY "entityId", "occurredAt") a
   WHERE a."entityId" = p."id" AND p."placedByUserId" IS NULL;
  GET DIAGNOSTICS filled = ROW_COUNT;
  SELECT count(*) INTO without_one FROM "Policy" WHERE "placedByUserId" IS NULL;
  RAISE NOTICE 'module 7: % policies were given who placed them from the audit trail; % have nobody recorded', filled, without_one;
  FOR r IN SELECT "id", "policyNumber", "createdAt" FROM "Policy" WHERE "placedByUserId" IS NULL ORDER BY "createdAt" LIMIT 200 LOOP
    RAISE NOTICE 'module 7: nobody recorded on policy % (%), made on %', COALESCE(r."policyNumber", '-'), r."id", r."createdAt"::date;
  END LOOP;
END $$;
-- ⚠️ On insert, and when somebody recorded would be taken away. An old row with nobody stays as it is.
CREATE FUNCTION policy_says_who_placed_it() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a policy says who placed it' USING ERRCODE = 'not_null_violation';
END $$;
CREATE TRIGGER "Policy_says_who_placed_it" BEFORE INSERT ON "Policy"
  FOR EACH ROW WHEN (NEW."placedByUserId" IS NULL) EXECUTE FUNCTION policy_says_who_placed_it();
CREATE TRIGGER "Policy_keeps_who_placed_it" BEFORE UPDATE OF "placedByUserId" ON "Policy"
  FOR EACH ROW WHEN (OLD."placedByUserId" IS NOT NULL AND NEW."placedByUserId" IS NULL) EXECUTE FUNCTION policy_says_who_placed_it();

-- ── (16) Opening balance ──────────────────────────────────────────────────────────────────────
CREATE TABLE "OpeningBalance" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "invoiceId" TEXT NOT NULL,
    "insurerId" TEXT,
    "oldReference" TEXT,
    "reason" TEXT NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OpeningBalance_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "OpeningBalance_has_its_reason" CHECK (length(btrim("reason")) >= 10)
);
CREATE UNIQUE INDEX "OpeningBalance_invoiceId_key" ON "OpeningBalance"("invoiceId");
CREATE INDEX "OpeningBalance_organizationId_idx" ON "OpeningBalance"("organizationId");
ALTER TABLE "OpeningBalance" ADD CONSTRAINT "OpeningBalance_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OpeningBalance" ADD CONSTRAINT "OpeningBalance_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OpeningBalance" ADD CONSTRAINT "OpeningBalance_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OpeningBalance" ADD CONSTRAINT "OpeningBalance_recordedByUserId_fkey" FOREIGN KEY ("recordedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── Tenant isolation ──────────────────────────────────────────────────────────────────────────
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['PolicyContractContent', 'PolicyParty', 'PolicyIssuanceDeclaration', 'OpeningBalance'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING ("organizationId" = current_setting(''app.current_org_id'', true)) WITH CHECK ("organizationId" = current_setting(''app.current_org_id'', true))', t || '_tenant_isolation', t);
  END LOOP;
END $$;
