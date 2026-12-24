-- MODULE 5 PART 1 (migration 1) — THE OFFICE'S AGREEMENT WITH ONE INSURER. OWNER DECISION 211.
--
-- The fourth record: `CommissionAgreement` is a rate table, `DataProcessingAgreement` belongs to a
-- vendor, and `InsurerSlaAgreement` had one reader and no screen
-- (docs/module-05-opening-measurement.md §2 point 1). The model's own header in schema.prisma
-- carries the reasoning; this file carries what Prisma cannot express.
--
-- ⛔ NO COLUMN HAS A DEFAULT AND NO TERM IS NOT NULL: a default is one number for every company
--    (module paper prohibition 2) and decision 137 makes no field mandatory before an office may
--    work with a company.
-- ⛔ NO ROW IS INSERTED HERE. The next migration but one carries the three sample insurers'
--    quote-response figures over from the table it retires; this one seeds nothing, and in
--    particular seeds no remittance period («ولا تُزرَع ٣٠ يوماً», v5 agreement sheet field 9).

CREATE TYPE "PremiumCollectionBy" AS ENUM ('BROKER', 'INSURER');
CREATE TYPE "RemittanceBasis" AS ENUM ('FROM_COLLECTION_DATE', 'FROM_MONTH_END');
CREATE TYPE "CommissionSettlementCycle" AS ENUM ('MONTHLY', 'QUARTERLY', 'SEMI_ANNUAL', 'ANNUAL');

CREATE TABLE "InsurerAgreement" (
  "id"                        TEXT         NOT NULL,
  "organizationId"            TEXT         NOT NULL,
  "insurerId"                 TEXT         NOT NULL,
  "agreementReference"        TEXT,
  "startsOn"                  DATE,
  "endsOn"                    DATE,
  "signedFileRef"             TEXT,
  "premiumCollectionBy"       "PremiumCollectionBy",
  "remittanceDays"            INTEGER,
  "remittanceBasis"           "RemittanceBasis",
  "maxClientCreditDays"       INTEGER,
  "quoteResponseDays"         INTEGER,
  "commissionPaymentDays"     INTEGER,
  "commissionSettlementCycle" "CommissionSettlementCycle",
  "changeNote"                TEXT,
  "effectiveFrom"             TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "effectiveTo"               TIMESTAMP(3),
  "createdByUserId"           TEXT,
  "createdAt"                 TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InsurerAgreement_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "InsurerAgreement"
  ADD CONSTRAINT "InsurerAgreement_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InsurerAgreement"
  ADD CONSTRAINT "InsurerAgreement_insurerId_fkey"
  FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- THE SAME-OFFICE GUARANTEE. Without it one office's agreement could name ANOTHER office's
-- insurer record, and RLS would not see it because each row passes its own policy.
-- `Insurer` already carries `@@unique([id, organizationId])`.
ALTER TABLE "InsurerAgreement"
  ADD CONSTRAINT "InsurerAgreement_insurer_same_org_fkey"
  FOREIGN KEY ("insurerId", "organizationId")
  REFERENCES "Insurer"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- «سجل واحد لكل شركة» (decision 211 answer 1) AS A PROPERTY OF THE DATABASE: at most one row in
-- force per insurer. Two concurrent saves cannot both leave an open row; the loser gets 23505.
CREATE UNIQUE INDEX "InsurerAgreement_one_in_force_per_insurer"
  ON "InsurerAgreement" ("insurerId") WHERE "effectiveTo" IS NULL;

CREATE INDEX "InsurerAgreement_organizationId_idx" ON "InsurerAgreement" ("organizationId");
CREATE INDEX "InsurerAgreement_insurerId_effectiveFrom_idx" ON "InsurerAgreement" ("insurerId", "effectiveFrom");

-- SANITY ONLY, AND NAMED AS SUCH. These say «a count of days is not negative» and «a period does
-- not end before it starts». ⛔ None is a business minimum or a legal ceiling: zero is accepted,
-- and no upper bound exists (art. 15/ي's ceiling is the provider's legal value and is compared by
-- the module that computes remittance deadlines, not here).
ALTER TABLE "InsurerAgreement"
  ADD CONSTRAINT "InsurerAgreement_days_not_negative" CHECK (
    ("remittanceDays"        IS NULL OR "remittanceDays"        >= 0) AND
    ("maxClientCreditDays"   IS NULL OR "maxClientCreditDays"   >= 0) AND
    ("quoteResponseDays"     IS NULL OR "quoteResponseDays"     >= 0) AND
    ("commissionPaymentDays" IS NULL OR "commissionPaymentDays" >= 0)
  ),
  ADD CONSTRAINT "InsurerAgreement_contract_dates_in_order" CHECK (
    "startsOn" IS NULL OR "endsOn" IS NULL OR "endsOn" >= "startsOn"
  ),
  ADD CONSTRAINT "InsurerAgreement_row_period_in_order" CHECK (
    "effectiveTo" IS NULL OR "effectiveTo" >= "effectiveFrom"
  );

-- «وكل تعديل يُضاف بتاريخه ولا يمحو القديم» AS A PROPERTY OF THE DATABASE.
--
-- A row's TERMS never change and a row is never deleted. The ONE permitted update is closing the
-- row in force: `effectiveTo` going from NULL to a date, with every other column unchanged.
-- Enforced here rather than trusted to the service, because the next writer of this table is
-- somebody who has not read this file.
CREATE FUNCTION "InsurerAgreement_append_only"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'InsurerAgreement rows are never deleted: a change adds a dated row (owner decision 211 answer 1)'
      USING ERRCODE = 'restrict_violation';
  END IF;
  IF OLD."effectiveTo" IS NOT NULL THEN
    RAISE EXCEPTION 'InsurerAgreement: a closed row is history and is never edited (owner decision 211 answer 1)'
      USING ERRCODE = 'restrict_violation';
  END IF;
  IF NEW."effectiveTo" IS NULL
     OR (to_jsonb(NEW) - 'effectiveTo') IS DISTINCT FROM (to_jsonb(OLD) - 'effectiveTo') THEN
    RAISE EXCEPTION 'InsurerAgreement: the only permitted update closes the row in force; its terms never change (owner decision 211 answer 1)'
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "InsurerAgreement_no_rewrite"
  BEFORE UPDATE OR DELETE ON "InsurerAgreement"
  FOR EACH ROW EXECUTE FUNCTION "InsurerAgreement_append_only"();

ALTER TABLE "InsurerAgreement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InsurerAgreement" FORCE ROW LEVEL SECURITY;

CREATE POLICY "InsurerAgreement_tenant_isolation" ON "InsurerAgreement"
  USING ("organizationId" = current_setting('app.current_org_id', true));

DO $$
DECLARE
  n INTEGER;
BEGIN
  SELECT count(*) INTO n FROM pg_class
   WHERE oid = '"InsurerAgreement"'::regclass AND relrowsecurity AND relforcerowsecurity;
  IF n <> 1 THEN
    RAISE EXCEPTION 'insurer agreement: RLS is not both ENABLED and FORCED';
  END IF;
  SELECT count(*) INTO n FROM pg_policies WHERE tablename = 'InsurerAgreement';
  IF n <> 1 THEN
    RAISE EXCEPTION 'insurer agreement: expected exactly 1 RLS policy, found %', n;
  END IF;
  SELECT count(*) INTO n FROM pg_trigger
   WHERE tgrelid = '"InsurerAgreement"'::regclass AND NOT tgisinternal;
  IF n <> 1 THEN
    RAISE EXCEPTION 'insurer agreement: the append-only trigger is missing';
  END IF;
  -- ⛔ THE ABSENCE THE MODULE PAPER ASKS FOR: no term column carries a default.
  SELECT count(*) INTO n FROM information_schema.columns
   WHERE table_name = 'InsurerAgreement'
     AND column_name IN ('remittanceDays','maxClientCreditDays','quoteResponseDays',
                         'commissionPaymentDays','commissionSettlementCycle','remittanceBasis',
                         'premiumCollectionBy')
     AND column_default IS NOT NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION 'insurer agreement: % term column(s) carry a default — one number for every company is the module paper''s prohibition 2', n;
  END IF;
  RAISE NOTICE 'insurer agreement: table created, RLS enabled and forced, append-only by trigger, one row in force per insurer, no default on any term';
END $$;
