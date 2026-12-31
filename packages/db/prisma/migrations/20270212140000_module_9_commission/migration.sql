-- MODULE 9 — COMMISSION IS A DEBT OF THE INSURER TO THE OFFICE (CBJ Instructions 9/2026, art. 16/ي/٣ and ٧,
-- 17/د, 19/أ/٢ to ٤; rulings (4), (9) and (10) of 9 October, decisions 205, 225, 241/2, 244/6).

-- ════════ (1) The day a policy was issued ════════════════════════════════════════════════════════
-- The rate in force on THIS day governs, whatever changes afterwards. Until now the day the cover begins
-- was read, which may be weeks later. What the company stated comes first, then the day the contract was
-- concluded, then the day the office recorded the issue (its first schedule), then the row's own day.
ALTER TABLE "Policy" ADD COLUMN "issuedOn" DATE;
DO $$
DECLARE stated INT; concluded INT; recorded INT;
BEGIN
  UPDATE "Policy" p SET "issuedOn" = g."issuedOn" FROM "GatePolicy" g
   WHERE g."id" = p."gatePolicyId" AND p."issuedPremium" IS NOT NULL;
  GET DIAGNOSTICS stated = ROW_COUNT;
  UPDATE "Policy" p SET "issuedOn" = c."concludedOn"::date FROM "PolicyContractContent" c
   WHERE c."policyId" = p."id" AND c."concludedOn" IS NOT NULL AND p."issuedOn" IS NULL AND p."issuedPremium" IS NOT NULL;
  GET DIAGNOSTICS concluded = ROW_COUNT;
  UPDATE "Policy" p
     SET "issuedOn" = ((COALESCE((SELECT min(s."createdAt") FROM "PolicySchedule" s WHERE s."policyId" = p."id"), p."createdAt")
                        AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Amman')::date
   WHERE p."issuedOn" IS NULL AND p."issuedPremium" IS NOT NULL;
  GET DIAGNOSTICS recorded = ROW_COUNT;
  RAISE NOTICE 'module 9: the day of issue of % policies is the company''s, of % the day the contract was concluded, of % the day the office recorded it', stated, concluded, recorded;
END $$;

-- ════════ (2) A rate that is not recorded is not a rate of zero ══════════════════════════════════
ALTER TABLE "Invoice" ALTER COLUMN "commissionAmount" DROP NOT NULL, ALTER COLUMN "commissionAmount" DROP DEFAULT;
ALTER TABLE "CommissionReversal" ALTER COLUMN "amount" DROP NOT NULL;

-- ════════ (3) The ledger, its settlements and its papers ══════════════════════════════════════════
CREATE TYPE "CommissionEarning" AS ENUM ('WHOLE_ON_FIRST_INSTALMENT', 'PER_INSTALMENT');
CREATE TYPE "CommissionMovementKind" AS ENUM ('EARNED', 'REVERSED', 'ADJUSTED');
CREATE TYPE "CommissionBook" AS ENUM ('MOVEMENT', 'SETTLEMENT');
CREATE TYPE "CommissionTaxDocumentKind" AS ENUM ('INVOICE', 'CREDIT_NOTE');
CREATE TABLE "CommissionMovement" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "insurerId" TEXT NOT NULL,
    "kind" "CommissionMovementKind" NOT NULL,
    "series" "InvoiceSeries" NOT NULL,
    "year" INTEGER NOT NULL,
    "number" INTEGER NOT NULL,
    "amount" DECIMAL(18,3) NOT NULL,
    "taxAmount" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "instalmentId" TEXT,
    "endorsementId" TEXT,
    "originalId" TEXT,
    "occurredOn" DATE NOT NULL,
    "recordedByUserId" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommissionMovement_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "CommissionCounter" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "book" "CommissionBook" NOT NULL,
    "series" "InvoiceSeries" NOT NULL,
    "year" INTEGER NOT NULL,
    "lastNumber" INTEGER NOT NULL,
    CONSTRAINT "CommissionCounter_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "CommissionSettlement" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "insurerId" TEXT NOT NULL,
    "series" "InvoiceSeries" NOT NULL,
    "year" INTEGER NOT NULL,
    "number" INTEGER NOT NULL,
    "cycle" "CommissionSettlementCycle" NOT NULL,
    "periodFrom" DATE NOT NULL,
    "periodTo" DATE NOT NULL,
    "netAmount" DECIMAL(18,3) NOT NULL,
    "taxAmount" DECIMAL(18,3) NOT NULL,
    "setOffAmount" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "preparedByUserId" TEXT NOT NULL,
    "preparedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "closedByUserId" TEXT,
    "closeReason" TEXT,
    "differenceClosed" DECIMAL(18,3),
    CONSTRAINT "CommissionSettlement_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "CommissionSettlementLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "settlementId" TEXT NOT NULL,
    "movementId" TEXT,
    "carriedPremiumId" TEXT,
    "setOffAmount" DECIMAL(18,3),
    CONSTRAINT "CommissionSettlementLine_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "CommissionReceipt" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "settlementId" TEXT NOT NULL,
    "amount" DECIMAL(18,3) NOT NULL,
    "receivedOn" DATE NOT NULL,
    "means" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommissionReceipt_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "CommissionTaxDocument" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "settlementId" TEXT NOT NULL,
    "kind" "CommissionTaxDocumentKind" NOT NULL,
    "number" TEXT NOT NULL,
    "issuedOn" DATE NOT NULL,
    "netAmount" DECIMAL(18,3) NOT NULL,
    "taxAmount" DECIMAL(18,3) NOT NULL,
    "documentId" TEXT NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommissionTaxDocument_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "CustomerFee" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "amount" DECIMAL(18,3) NOT NULL,
    "forWhat" TEXT NOT NULL,
    "agreedOn" DATE NOT NULL,
    "declaredActId" TEXT NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CustomerFee_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CommissionMovement_entryId_idx" ON "CommissionMovement"("entryId");
CREATE INDEX "CommissionMovement_policyId_idx" ON "CommissionMovement"("policyId");
CREATE INDEX "CommissionMovement_insurerId_series_idx" ON "CommissionMovement"("insurerId", "series");
CREATE INDEX "CommissionMovement_instalmentId_idx" ON "CommissionMovement"("instalmentId");
CREATE INDEX "CommissionMovement_endorsementId_idx" ON "CommissionMovement"("endorsementId");
CREATE INDEX "CommissionMovement_originalId_idx" ON "CommissionMovement"("originalId");
CREATE UNIQUE INDEX "CommissionMovement_organizationId_series_year_number_key" ON "CommissionMovement"("organizationId", "series", "year", "number");
CREATE UNIQUE INDEX "CommissionCounter_organizationId_book_series_year_key" ON "CommissionCounter"("organizationId", "book", "series", "year");
CREATE INDEX "CommissionSettlement_insurerId_series_idx" ON "CommissionSettlement"("insurerId", "series");
CREATE UNIQUE INDEX "CommissionSettlement_organizationId_series_year_number_key" ON "CommissionSettlement"("organizationId", "series", "year", "number");
CREATE UNIQUE INDEX "CommissionSettlementLine_movementId_key" ON "CommissionSettlementLine"("movementId");
CREATE INDEX "CommissionSettlementLine_organizationId_idx" ON "CommissionSettlementLine"("organizationId");
CREATE INDEX "CommissionSettlementLine_carriedPremiumId_idx" ON "CommissionSettlementLine"("carriedPremiumId");
CREATE UNIQUE INDEX "CommissionSettlementLine_settlementId_carriedPremiumId_key" ON "CommissionSettlementLine"("settlementId", "carriedPremiumId");
CREATE INDEX "CommissionReceipt_organizationId_idx" ON "CommissionReceipt"("organizationId");
CREATE UNIQUE INDEX "CommissionReceipt_settlementId_reference_key" ON "CommissionReceipt"("settlementId", "reference");
CREATE INDEX "CommissionTaxDocument_settlementId_idx" ON "CommissionTaxDocument"("settlementId");
CREATE INDEX "CommissionTaxDocument_documentId_idx" ON "CommissionTaxDocument"("documentId");
CREATE UNIQUE INDEX "CommissionTaxDocument_organizationId_kind_number_key" ON "CommissionTaxDocument"("organizationId", "kind", "number");
CREATE UNIQUE INDEX "CustomerFee_declaredActId_key" ON "CustomerFee"("declaredActId");
CREATE INDEX "CustomerFee_organizationId_idx" ON "CustomerFee"("organizationId");
CREATE INDEX "CustomerFee_policyId_idx" ON "CustomerFee"("policyId");
CREATE INDEX "CustomerFee_customerId_idx" ON "CustomerFee"("customerId");
ALTER TABLE "CommissionMovement" ADD CONSTRAINT "CommissionMovement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionMovement" ADD CONSTRAINT "CommissionMovement_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "CommissionLedgerEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionMovement" ADD CONSTRAINT "CommissionMovement_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "Policy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionMovement" ADD CONSTRAINT "CommissionMovement_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionMovement" ADD CONSTRAINT "CommissionMovement_instalmentId_fkey" FOREIGN KEY ("instalmentId") REFERENCES "InvoiceInstalment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionMovement" ADD CONSTRAINT "CommissionMovement_endorsementId_fkey" FOREIGN KEY ("endorsementId") REFERENCES "Endorsement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionMovement" ADD CONSTRAINT "CommissionMovement_originalId_fkey" FOREIGN KEY ("originalId") REFERENCES "CommissionMovement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionCounter" ADD CONSTRAINT "CommissionCounter_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionSettlement" ADD CONSTRAINT "CommissionSettlement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionSettlement" ADD CONSTRAINT "CommissionSettlement_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionSettlementLine" ADD CONSTRAINT "CommissionSettlementLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionSettlementLine" ADD CONSTRAINT "CommissionSettlementLine_settlementId_fkey" FOREIGN KEY ("settlementId") REFERENCES "CommissionSettlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionSettlementLine" ADD CONSTRAINT "CommissionSettlementLine_movementId_fkey" FOREIGN KEY ("movementId") REFERENCES "CommissionMovement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionSettlementLine" ADD CONSTRAINT "CommissionSettlementLine_carriedPremiumId_fkey" FOREIGN KEY ("carriedPremiumId") REFERENCES "UnpaidPremiumCarriedByOffice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionReceipt" ADD CONSTRAINT "CommissionReceipt_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionReceipt" ADD CONSTRAINT "CommissionReceipt_settlementId_fkey" FOREIGN KEY ("settlementId") REFERENCES "CommissionSettlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionTaxDocument" ADD CONSTRAINT "CommissionTaxDocument_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionTaxDocument" ADD CONSTRAINT "CommissionTaxDocument_settlementId_fkey" FOREIGN KEY ("settlementId") REFERENCES "CommissionSettlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionTaxDocument" ADD CONSTRAINT "CommissionTaxDocument_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerFee" ADD CONSTRAINT "CustomerFee_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerFee" ADD CONSTRAINT "CustomerFee_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "Policy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerFee" ADD CONSTRAINT "CustomerFee_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerFee" ADD CONSTRAINT "CustomerFee_declaredActId_fkey" FOREIGN KEY ("declaredActId") REFERENCES "DeclaredAct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Insurer" ADD COLUMN "taxNumber" TEXT;
ALTER TABLE "Insurer" ADD CONSTRAINT "Insurer_tax_number_said" CHECK ("taxNumber" IS NULL OR length(btrim("taxNumber")) > 0);
ALTER TABLE "InsurerAgreement" ADD COLUMN "commissionEarning" "CommissionEarning";

-- What the entry was computed on stays with it: the rate, the premium and the first figure. ⛔ No old figure
-- is recomputed here.
ALTER TABLE "CommissionLedgerEntry"
  ADD COLUMN "calculatedAmount" DECIMAL(18,3),
  ADD COLUMN "ratePercent" DECIMAL(5,2),
  ADD COLUMN "premiumAmount" DECIMAL(18,3),
  ADD COLUMN "earning" "CommissionEarning" NOT NULL DEFAULT 'PER_INSTALMENT';
UPDATE "CommissionLedgerEntry" e
   SET "ratePercent" = (SELECT a."ratePercent" FROM "CommissionAgreement" a WHERE a."id" = e."commissionAgreementId"),
       "premiumAmount" = (SELECT p."issuedPremium" FROM "Policy" p WHERE p."id" = e."policyId");
UPDATE "CommissionLedgerEntry" e
   SET "calculatedAmount" = CASE WHEN e."overrideApprovedByUserId" IS NULL THEN e."amount"
                                 ELSE round(e."premiumAmount" * e."ratePercent" / 100, 3) END;

-- ════════ (4) What a line of the ledger must say ═════════════════════════════════════════════════
ALTER TABLE "CommissionMovement" ADD CONSTRAINT "CommissionMovement_of_its_kind"
  CHECK (("kind" = 'EARNED' AND "instalmentId" IS NOT NULL AND "endorsementId" IS NULL AND "originalId" IS NULL
            AND "amount" >= 0 AND "taxAmount" >= 0)
      OR ("kind" = 'REVERSED' AND "endorsementId" IS NOT NULL AND "originalId" IS NOT NULL AND "amount" <= 0 AND "taxAmount" <= 0)
      OR ("kind" = 'ADJUSTED' AND "originalId" IS NOT NULL));
ALTER TABLE "CommissionMovement" ADD CONSTRAINT "CommissionMovement_says_something"
  CHECK ("amount" <> 0 OR "taxAmount" <> 0);
-- One commission per instalment: two at once write it once.
CREATE UNIQUE INDEX "CommissionMovement_one_earned_per_instalment" ON "CommissionMovement"("entryId", "instalmentId")
  WHERE "kind" = 'EARNED';

-- ISSUED BY THE DATABASE, INSIDE THE TRANSACTION, like an invoice's number and a voucher's: general and
-- life apart, one after the other with none missing, from one every year (art. 17/د and 17/أ/٧).
CREATE FUNCTION commission_takes_its_number() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE of_book "CommissionBook"; written TIMESTAMP; root RECORD;
BEGIN
  IF TG_TABLE_NAME = 'CommissionMovement' THEN
    of_book := 'MOVEMENT';
    written := NEW."recordedAt";
    NEW."series" := invoice_series_of(NEW."policyId");
    IF NOT EXISTS (SELECT 1 FROM "CommissionLedgerEntry" e JOIN "Policy" p ON p."id" = e."policyId"
                    WHERE e."id" = NEW."entryId" AND p."id" = NEW."policyId" AND p."insurerId" = NEW."insurerId") THEN
      RAISE EXCEPTION 'a line of the commission ledger names the policy and the insurer of its own entry' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW."originalId" IS NOT NULL THEN
      SELECT m."entryId", m."kind" INTO root FROM "CommissionMovement" m WHERE m."id" = NEW."originalId";
      IF root."entryId" IS DISTINCT FROM NEW."entryId" OR root."kind" <> 'EARNED' THEN
        RAISE EXCEPTION 'a correction names the earned line of its own policy' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  ELSE
    of_book := 'SETTLEMENT';
    written := NEW."preparedAt";
  END IF;
  NEW."year" := extract(year FROM (written AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Amman')::int;
  INSERT INTO "CommissionCounter" ("id", "organizationId", "book", "series", "year", "lastNumber")
    VALUES (gen_random_uuid()::text, NEW."organizationId", of_book, NEW."series", NEW."year", 1)
    ON CONFLICT ("organizationId", "book", "series", "year")
    DO UPDATE SET "lastNumber" = "CommissionCounter"."lastNumber" + 1
    RETURNING "lastNumber" INTO NEW."number";
  RETURN NEW;
END $$;
CREATE TRIGGER "CommissionMovement_takes_its_number" BEFORE INSERT ON "CommissionMovement"
  FOR EACH ROW EXECUTE FUNCTION commission_takes_its_number();
CREATE TRIGGER "CommissionSettlement_takes_its_number" BEFORE INSERT ON "CommissionSettlement"
  FOR EACH ROW EXECUTE FUNCTION commission_takes_its_number();

CREATE FUNCTION commission_counter_only_rises() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the counter of an office''s commission papers only goes up' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "CommissionCounter_only_rises" BEFORE UPDATE ON "CommissionCounter"
  FOR EACH ROW WHEN (NEW."lastNumber" <> OLD."lastNumber" + 1) EXECUTE FUNCTION commission_counter_only_rises();
CREATE TRIGGER "CommissionCounter_is_kept" BEFORE DELETE ON "CommissionCounter"
  FOR EACH ROW EXECUTE FUNCTION commission_counter_only_rises();

-- Nothing in the ledger, in a settlement or in what was received of it is ever edited or deleted.
CREATE FUNCTION commission_row_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Module 11 (owner decision 240/4): the one erasure, and nothing else, may pass.
  IF TG_OP = 'UPDATE' THEN
    IF "erasure_permits"(TG_TABLE_NAME, to_jsonb(OLD), to_jsonb(NEW)) THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'a line of the commission ledger is never changed or deleted; another one corrects it' USING ERRCODE = 'check_violation';
END $$;
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['CommissionMovement', 'CommissionSettlementLine', 'CommissionReceipt', 'CommissionTaxDocument', 'CustomerFee'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION commission_row_is_kept()', t || '_is_kept', t);
  END LOOP;
END $$;

-- A settlement keeps its figures and is closed once, by a person, with a reason.
ALTER TABLE "CommissionSettlement" ADD CONSTRAINT "CommissionSettlement_figures"
  CHECK ("periodFrom" <= "periodTo" AND "setOffAmount" >= 0 AND "netAmount" + "taxAmount" >= "setOffAmount" AND "netAmount" + "taxAmount" > 0);
ALTER TABLE "CommissionSettlement" ADD CONSTRAINT "CommissionSettlement_closed_by_a_person_with_a_reason"
  CHECK (("closedAt" IS NULL AND "closedByUserId" IS NULL AND "closeReason" IS NULL AND "differenceClosed" IS NULL)
      OR ("closedAt" IS NOT NULL AND "closedByUserId" IS NOT NULL AND "differenceClosed" IS NOT NULL AND "differenceClosed" <> 0
          AND "closeReason" IS NOT NULL AND length(btrim("closeReason")) >= 10));
CREATE FUNCTION commission_settlement_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."closedAt" IS NULL AND NEW."closedAt" IS NOT NULL
     AND to_jsonb(NEW) - 'closedAt' - 'closedByUserId' - 'closeReason' - 'differenceClosed'
       = to_jsonb(OLD) - 'closedAt' - 'closedByUserId' - 'closeReason' - 'differenceClosed' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'a commission settlement keeps its figures and is closed once, by a person, with a reason' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "CommissionSettlement_is_kept" BEFORE UPDATE OR DELETE ON "CommissionSettlement"
  FOR EACH ROW EXECUTE FUNCTION commission_settlement_is_kept();

ALTER TABLE "CommissionSettlementLine" ADD CONSTRAINT "CommissionSettlementLine_names_one_thing"
  CHECK (("movementId" IS NOT NULL AND "carriedPremiumId" IS NULL AND "setOffAmount" IS NULL)
      OR ("movementId" IS NULL AND "carriedPremiumId" IS NOT NULL AND "setOffAmount" IS NOT NULL AND "setOffAmount" > 0));
ALTER TABLE "CommissionReceipt" ADD CONSTRAINT "CommissionReceipt_figures"
  CHECK ("amount" > 0 AND length(btrim("reference")) > 0 AND length(btrim("means")) > 0);
ALTER TABLE "CommissionTaxDocument" ADD CONSTRAINT "CommissionTaxDocument_figures"
  CHECK ("netAmount" >= 0 AND "taxAmount" >= 0 AND "netAmount" + "taxAmount" > 0 AND length(btrim("number")) > 0);
CREATE UNIQUE INDEX "CommissionTaxDocument_one_invoice_per_settlement" ON "CommissionTaxDocument"("settlementId") WHERE "kind" = 'INVOICE';
ALTER TABLE "CustomerFee" ADD CONSTRAINT "CustomerFee_figures" CHECK ("amount" > 0 AND length(btrim("forWhat")) > 0);

-- A settlement's figures are its lines', checked when the transaction ends.
CREATE FUNCTION commission_settlement_adds_up() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s RECORD; net NUMERIC; tax NUMERIC; carried NUMERIC; strangers INT;
BEGIN
  SELECT * INTO s FROM "CommissionSettlement"
   WHERE "id" = CASE WHEN TG_TABLE_NAME = 'CommissionSettlement' THEN to_jsonb(NEW)->>'id' ELSE to_jsonb(NEW)->>'settlementId' END;
  IF s."id" IS NULL THEN RETURN NULL; END IF;
  SELECT COALESCE(sum(m."amount"), 0), COALESCE(sum(m."taxAmount"), 0), COALESCE(sum(l."setOffAmount"), 0),
         count(*) FILTER (WHERE m."insurerId" <> s."insurerId" OR m."series" <> s."series")
    INTO net, tax, carried, strangers
    FROM "CommissionSettlementLine" l LEFT JOIN "CommissionMovement" m ON m."id" = l."movementId"
   WHERE l."settlementId" = s."id";
  IF net <> s."netAmount" OR tax <> s."taxAmount" OR carried <> s."setOffAmount" OR strangers > 0 THEN
    RAISE EXCEPTION 'a commission settlement is what its lines come to, of one insurer and one type of insurance' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "CommissionSettlement_adds_up" AFTER INSERT ON "CommissionSettlement"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION commission_settlement_adds_up();
CREATE CONSTRAINT TRIGGER "CommissionSettlementLine_adds_up" AFTER INSERT ON "CommissionSettlementLine"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION commission_settlement_adds_up();

-- ════════ (5) Each office reads its own ═══════════════════════════════════════════════════════════
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['CommissionMovement', 'CommissionCounter', 'CommissionSettlement', 'CommissionSettlementLine',
                           'CommissionReceipt', 'CommissionTaxDocument', 'CustomerFee'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING ("organizationId" = current_setting(''app.current_org_id'', true)) WITH CHECK ("organizationId" = current_setting(''app.current_org_id'', true))',
                   t || '_tenant_isolation', t);
  END LOOP;
END $$;

-- ════════ (6) What goes with the customer when he is erased (module 11, owner decision 239) ════════
INSERT INTO "erasure_private"."reach" ("step", "tbl", "fk", "parent") VALUES (165, 'CustomerFee', 'customerId', 'Customer');
INSERT INTO "erasure_private"."identity_column" ("tbl", "col", "mode") VALUES ('CustomerFee', 'forWhat', 'TEXT');

DO $$
DECLARE entries INT; settled INT;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE "status" = 'paid') INTO entries, settled FROM "CommissionLedgerEntry";
  RAISE NOTICE 'module 9: % commission entries exist, % of them settled before there was a ledger; their lines are written by the nightly run', entries, settled;
END $$;
