-- MODULE 17, LEFT FROM MODULE 19 PART 2 (OWNER DECISION 247/2) — THE COMPANY SEES THE TRANSFER MADE TO IT,
-- confirms that it arrived or says what differs, and sees nothing else of the office's money.
--
-- Three two-party tables more, by the pattern of module 19: both read, each writes its own part, and
-- ⛔ NO EXISTING POLICY IS WIDENED. Nothing of module 8's computation is touched: these rows are written
-- FROM its numbered papers after they stand.

ALTER TYPE "MoneyDifferenceKind" ADD VALUE 'INSURER_SAYS_IT_DIFFERS';
CREATE TYPE "GateTransferState" AS ENUM ('SENT', 'CONFIRMED', 'DIFFERS');
CREATE TYPE "GateTransferAnswerKind" AS ENUM ('ARRIVED', 'DIFFERS');

ALTER TABLE "MoneyDifference" ADD COLUMN "gateTransferAnswerId" TEXT, ADD COLUMN "theirWords" TEXT;
ALTER TABLE "CompanyReceipt" ADD COLUMN "gateTransferLineId" TEXT;

CREATE TABLE "GateTransfer" (
    "id" TEXT NOT NULL,
    "officeOrganizationId" TEXT NOT NULL,
    "companyOrganizationId" TEXT NOT NULL,
    "officeVoucherId" TEXT NOT NULL,
    "officeNameAr" TEXT,
    "officeNameEn" TEXT,
    "reference" TEXT NOT NULL,
    "transferredOn" DATE NOT NULL,
    "premium" DECIMAL(18,3) NOT NULL,
    "taxes" DECIMAL(18,3) NOT NULL,
    "fees" DECIMAL(18,3) NOT NULL,
    "total" DECIMAL(18,3) NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "state" "GateTransferState" NOT NULL DEFAULT 'SENT',
    CONSTRAINT "GateTransfer_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "GateTransferLine" (
    "id" TEXT NOT NULL,
    "officeOrganizationId" TEXT NOT NULL,
    "companyOrganizationId" TEXT NOT NULL,
    "gateTransferId" TEXT NOT NULL,
    "policyNumber" TEXT,
    "gatePolicyId" TEXT,
    "insuranceLineNameAr" TEXT,
    "insuranceLineNameEn" TEXT,
    "instalmentNumber" INTEGER NOT NULL,
    "instalmentCount" INTEGER NOT NULL,
    "premium" DECIMAL(18,3) NOT NULL,
    "taxes" DECIMAL(18,3) NOT NULL,
    "fees" DECIMAL(18,3) NOT NULL,
    "total" DECIMAL(18,3) NOT NULL,
    CONSTRAINT "GateTransferLine_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "GateTransferAnswer" (
    "id" TEXT NOT NULL,
    "officeOrganizationId" TEXT NOT NULL,
    "companyOrganizationId" TEXT NOT NULL,
    "gateTransferId" TEXT NOT NULL,
    "kind" "GateTransferAnswerKind" NOT NULL,
    "arrivedOn" DATE,
    "arrivedAmount" DECIMAL(18,3),
    "note" TEXT,
    "answeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answeredByUserId" TEXT NOT NULL,
    "answeredByName" TEXT,
    "landedAt" TIMESTAMP(3),
    CONSTRAINT "GateTransferAnswer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GateTransfer_officeVoucherId_key" ON "GateTransfer"("officeVoucherId");
CREATE INDEX "GateTransfer_companyOrganizationId_state_idx" ON "GateTransfer"("companyOrganizationId", "state");
CREATE INDEX "GateTransfer_officeOrganizationId_idx" ON "GateTransfer"("officeOrganizationId");
CREATE INDEX "GateTransferLine_gateTransferId_idx" ON "GateTransferLine"("gateTransferId");
CREATE INDEX "GateTransferLine_companyOrganizationId_idx" ON "GateTransferLine"("companyOrganizationId");
CREATE INDEX "GateTransferLine_officeOrganizationId_idx" ON "GateTransferLine"("officeOrganizationId");
CREATE INDEX "GateTransferAnswer_gateTransferId_answeredAt_idx" ON "GateTransferAnswer"("gateTransferId", "answeredAt");
CREATE INDEX "GateTransferAnswer_companyOrganizationId_idx" ON "GateTransferAnswer"("companyOrganizationId");
CREATE INDEX "GateTransferAnswer_officeOrganizationId_idx" ON "GateTransferAnswer"("officeOrganizationId");
CREATE UNIQUE INDEX "MoneyDifference_gateTransferAnswerId_key" ON "MoneyDifference"("gateTransferAnswerId");
CREATE INDEX "CompanyReceipt_gateTransferLineId_idx" ON "CompanyReceipt"("gateTransferLineId");
-- One standing receipt for one line of a transfer, however often it is pressed.
CREATE UNIQUE INDEX "CompanyReceipt_one_for_a_transfer_line" ON "CompanyReceipt"("gateTransferLineId")
  WHERE "gateTransferLineId" IS NOT NULL AND "withdrawnAt" IS NULL;

ALTER TABLE "GateTransferLine" ADD CONSTRAINT "GateTransferLine_gateTransferId_fkey" FOREIGN KEY ("gateTransferId") REFERENCES "GateTransfer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GateTransferAnswer" ADD CONSTRAINT "GateTransferAnswer_gateTransferId_fkey" FOREIGN KEY ("gateTransferId") REFERENCES "GateTransfer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GateTransfer"
  ADD CONSTRAINT "GateTransfer_adds_up" CHECK ("total" = "premium" + "taxes" + "fees" AND "total" > 0),
  ADD CONSTRAINT "GateTransfer_has_a_reference" CHECK (btrim("reference") <> '');
ALTER TABLE "GateTransferLine"
  ADD CONSTRAINT "GateTransferLine_adds_up" CHECK ("total" = "premium" + "taxes" + "fees" AND "total" > 0),
  ADD CONSTRAINT "GateTransferLine_is_an_instalment" CHECK ("instalmentNumber" BETWEEN 1 AND "instalmentCount");
ALTER TABLE "GateTransferAnswer"
  ADD CONSTRAINT "GateTransferAnswer_is_whole" CHECK (
    ("kind" = 'ARRIVED' AND "arrivedOn" IS NOT NULL AND "arrivedAmount" IS NULL AND "note" IS NULL)
    OR ("kind" = 'DIFFERS' AND "arrivedOn" IS NULL AND "arrivedAmount" IS NOT NULL AND "arrivedAmount" >= 0
        AND char_length(btrim(COALESCE("note", ''))) >= 10));

-- A difference in money has a figure, except where the company says the amount is right and something
-- else is not (a policy that is not its own, an instalment it had already).
ALTER TABLE "MoneyDifference" DROP CONSTRAINT "MoneyDifference_figures";
ALTER TABLE "MoneyDifference" ADD CONSTRAINT "MoneyDifference_figures" CHECK (
  "difference" = "theirAmount" - "ourAmount"
  AND ("difference" <> 0 OR "kind"::text = 'INSURER_SAYS_IT_DIFFERS')
  AND (("kind"::text = 'INSURER_SAYS_IT_DIFFERS')
       = ("gateTransferAnswerId" IS NOT NULL AND "theirWords" IS NOT NULL AND "voucherId" IS NOT NULL)));

-- ── Row security ─────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  spec text[];
  -- table, who may INSERT, who may UPDATE
  specs text[][] := ARRAY[
    ARRAY['GateTransfer',       'office',  'company'],
    ARRAY['GateTransferLine',   'office',  'nobody'],
    ARRAY['GateTransferAnswer', 'company', 'office']];
  office text := '("officeOrganizationId" = "gate_current_org"())';
  company text := '("companyOrganizationId" = "gate_current_org"())';
BEGIN
  FOREACH spec SLICE 1 IN ARRAY specs LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', spec[1]);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', spec[1]);
    EXECUTE format('CREATE POLICY %I ON %I FOR SELECT USING (%s OR %s)', spec[1] || '_two_party_read', spec[1], office, company);
    EXECUTE format('CREATE POLICY %I ON %I FOR INSERT WITH CHECK %s', spec[1] || '_insert_by_' || spec[2], spec[1],
                   CASE spec[2] WHEN 'office' THEN office ELSE company END);
    IF spec[3] <> 'nobody' THEN
      EXECUTE format('CREATE POLICY %I ON %I FOR UPDATE USING %s WITH CHECK %s', spec[1] || '_update_by_' || spec[3], spec[1],
                     CASE spec[3] WHEN 'office' THEN office ELSE company END, CASE spec[3] WHEN 'office' THEN office ELSE company END);
    END IF;
  END LOOP;
END $$;

-- 🔴 A TRANSFER IS SHOWN TO THE COMPANY IT WENT TO, AND TO NO OTHER. The paper it is written from must be
-- the office's own payment to an insurer that is linked to THIS company, of this day, reference and amount.
CREATE FUNCTION "GateTransfer_is_the_offices_paper"() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "Voucher" v JOIN "Insurer" i ON i."id" = v."insurerId"
     WHERE v."id" = NEW."officeVoucherId" AND v."organizationId" = NEW."officeOrganizationId"
       AND v."book" = 'PAYMENT' AND v."purpose" = 'INSURER_TRANSFER'
       AND i."insuranceCompanyId" = NEW."companyOrganizationId"
       AND v."occurredOn" = NEW."transferredOn" AND v."reference" = NEW."reference" AND v."totalAmount" = NEW."total") THEN
    RAISE EXCEPTION 'GateTransfer: it is not a payment of this office to this company' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "GateTransfer_is_the_offices_paper" BEFORE INSERT ON "GateTransfer"
  FOR EACH ROW EXECUTE FUNCTION "GateTransfer_is_the_offices_paper"();

CREATE FUNCTION "gate_child_matches_its_transfer"() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "GateTransfer" t WHERE t."id" = NEW."gateTransferId"
                  AND t."officeOrganizationId" = NEW."officeOrganizationId"
                  AND t."companyOrganizationId" = NEW."companyOrganizationId") THEN
    RAISE EXCEPTION '%: the row does not belong to the two organizations of its transfer', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "GateTransferLine_matches_transfer" BEFORE INSERT ON "GateTransferLine"
  FOR EACH ROW EXECUTE FUNCTION "gate_child_matches_its_transfer"();
CREATE TRIGGER "GateTransferAnswer_matches_transfer" BEFORE INSERT ON "GateTransferAnswer"
  FOR EACH ROW EXECUTE FUNCTION "gate_child_matches_its_transfer"();

-- What it covers comes to what was sent, read when the transaction ends.
CREATE FUNCTION "GateTransfer_lines_come_to_it"() RETURNS trigger AS $$
DECLARE
  transfer_id text := CASE TG_TABLE_NAME WHEN 'GateTransfer' THEN to_jsonb(NEW) ->> 'id' ELSE to_jsonb(NEW) ->> 'gateTransferId' END;
BEGIN
  IF EXISTS (
    SELECT 1 FROM "GateTransfer" t
      LEFT JOIN (SELECT l."gateTransferId" AS tid, sum(l."premium") p, sum(l."taxes") x, sum(l."fees") f
                   FROM "GateTransferLine" l GROUP BY 1) s ON s.tid = t."id"
     WHERE t."id" = transfer_id AND (t."premium", t."taxes", t."fees") IS DISTINCT FROM (s.p, s.x, s.f)) THEN
    RAISE EXCEPTION 'GateTransfer: its lines do not come to it' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER "GateTransfer_lines_come_to_it" AFTER INSERT ON "GateTransfer"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "GateTransfer_lines_come_to_it"();
CREATE CONSTRAINT TRIGGER "GateTransferLine_come_to_their_transfer" AFTER INSERT ON "GateTransferLine"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "GateTransfer_lines_come_to_it"();

CREATE TRIGGER "GateTransfer_record" BEFORE UPDATE OR DELETE ON "GateTransfer"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"('{state}', '{}');
CREATE TRIGGER "GateTransferLine_immutable" BEFORE UPDATE OR DELETE ON "GateTransferLine"
  FOR EACH ROW EXECUTE FUNCTION "module6_record_is_immutable"();
CREATE TRIGGER "GateTransferAnswer_record" BEFORE UPDATE OR DELETE ON "GateTransferAnswer"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"('{landedAt}', '{landedAt}');

-- A receipt that says it came with a transfer is of a line of a transfer to THIS company.
CREATE FUNCTION "CompanyReceipt_of_a_transfer_is_its_own"() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "GateTransferLine" l WHERE l."id" = NEW."gateTransferLineId"
                  AND l."companyOrganizationId" = NEW."organizationId" AND l."total" = NEW."amount") THEN
    RAISE EXCEPTION 'CompanyReceipt: it names a line that is not this company''s, or another amount' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "CompanyReceipt_of_a_transfer_is_its_own" BEFORE INSERT ON "CompanyReceipt"
  FOR EACH ROW WHEN (NEW."gateTransferLineId" IS NOT NULL) EXECUTE FUNCTION "CompanyReceipt_of_a_transfer_is_its_own"();

-- The office's reading of the company's words goes with the customer the transfer named (module 11); the
-- company's own row stays, as every gate row does.
INSERT INTO "erasure_private"."identity_column" ("tbl", "col", "mode") VALUES ('MoneyDifference', 'theirWords', 'TEXT');

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
   WHERE ns.nspname = 'public' AND c.relkind = 'r' AND c.relname LIKE 'GateTransfer%' AND c.relrowsecurity AND c.relforcerowsecurity;
  IF n <> 3 THEN RAISE EXCEPTION 'module 17: three transfer tables under FORCED row security were expected and there are %', n; END IF;
  SELECT count(*) INTO n FROM pg_policies p WHERE p.tablename LIKE 'Gate%' AND p.cmd IN ('DELETE', 'ALL');
  IF n <> 0 THEN RAISE EXCEPTION 'module 17: a gate table has a policy that permits DELETE'; END IF;
  SELECT count(*) INTO n FROM pg_policies p
   WHERE p.tablename NOT LIKE 'Gate%'
     AND (coalesce(p.qual, '') || coalesce(p.with_check, '')) ~ '(officeOrganizationId|companyOrganizationId|gate_current_org)';
  IF n <> 0 THEN RAISE EXCEPTION 'module 17: % policies outside the gate tables read a gate column', n; END IF;
END $$;
