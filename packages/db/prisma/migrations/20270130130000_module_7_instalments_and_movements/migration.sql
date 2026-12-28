-- Module 7, part 2 (items 5 to 8; owner decision 225 and her rulings 2 to 4 of 9 October).
--
-- (5) The line is the instalment. Every invoice has at least one, and every receipt and remittance
--     hangs on one. What exists is moved and nothing is lost.
-- (6) The instalments of an invoice add up to it, to the fils.
-- (7) A movement of money has two sides from its first line. A one-sided row is refused.
-- (8) A foreign movement keeps its currency, the rate, the rate's day and its source.

-- ── (5) Instalments ───────────────────────────────────────────────────────────────────────────
CREATE TABLE "InvoiceInstalment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "invoiceId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "amount" DECIMAL(18,3) NOT NULL,
    "premiumAmount" DECIMAL(18,3) NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "collectedAt" TIMESTAMP(3),
    "reconciledAt" TIMESTAMP(3),
    "remittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InvoiceInstalment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "InvoiceInstalment_invoiceId_sequence_key" ON "InvoiceInstalment"("invoiceId", "sequence");
CREATE INDEX "InvoiceInstalment_organizationId_idx" ON "InvoiceInstalment"("organizationId");
CREATE INDEX "InvoiceInstalment_dueDate_idx" ON "InvoiceInstalment"("dueDate");
ALTER TABLE "InvoiceInstalment" ADD CONSTRAINT "InvoiceInstalment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InvoiceInstalment" ADD CONSTRAINT "InvoiceInstalment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InvoiceInstalment" ADD CONSTRAINT "InvoiceInstalment_figures"
  CHECK ("sequence" >= 1 AND "amount" >= 0 AND "premiumAmount" >= 0);
-- One step after another: nothing is remitted before it is reconciled, or reconciled before it is collected.
ALTER TABLE "InvoiceInstalment" ADD CONSTRAINT "InvoiceInstalment_steps_in_order"
  CHECK (("reconciledAt" IS NULL OR "collectedAt" IS NOT NULL) AND ("remittedAt" IS NULL OR "reconciledAt" IS NOT NULL));

ALTER TABLE "Invoice" ADD COLUMN "splitReason" TEXT;
ALTER TABLE "Receipt" ADD COLUMN "instalmentId" TEXT;
ALTER TABLE "Remittance" ADD COLUMN "instalmentId" TEXT;
ALTER TABLE "ReconciliationException" ADD COLUMN "instalmentId" TEXT;

DO $$
DECLARE invoices INT; receipts INT; remittances INT; lost INT;
BEGIN
  -- One instalment for each invoice there is, with the dates the invoice already had. Where the state
  -- moved on, the day it was collected is its last receipt, and the day it was reconciled is the day the
  -- audit trail says so.
  INSERT INTO "InvoiceInstalment" ("id", "organizationId", "invoiceId", "sequence", "amount", "premiumAmount", "dueDate", "collectedAt", "reconciledAt", "remittedAt", "createdAt")
  SELECT gen_random_uuid()::text, i."organizationId", i."id", 1, i."totalAmount", i."premiumAmount", i."dueDate",
         CASE WHEN i."status"::text NOT IN ('INVOICED', 'CANCELLED') THEN COALESCE(r.last_at, a.reconciled_at, i."createdAt") END,
         CASE WHEN i."status"::text IN ('RECONCILED', 'REMITTED') OR m."id" IS NOT NULL
              THEN COALESCE(a.reconciled_at, m."remittedAt", r.last_at, i."createdAt") END,
         CASE WHEN m."id" IS NOT NULL OR i."status"::text = 'REMITTED' THEN COALESCE(m."remittedAt", a.reconciled_at, r.last_at, i."createdAt") END,
         i."createdAt"
    FROM "Invoice" i
    LEFT JOIN LATERAL (SELECT max("receivedAt") AS last_at FROM "Receipt" x WHERE x."invoiceId" = i."id") r ON true
    LEFT JOIN LATERAL (SELECT y."id", y."remittedAt" FROM "Remittance" y JOIN "Receipt" x ON x."id" = y."receiptId"
                        WHERE x."invoiceId" = i."id" ORDER BY y."remittedAt" LIMIT 1) m ON true
    LEFT JOIN LATERAL (SELECT min(e."occurredAt") AS reconciled_at FROM "AuditLogEntry" e
                        WHERE e."entityType" = 'Invoice' AND e."entityId" = i."id"
                          AND e."afterValue"->>'status' = 'RECONCILED') a ON true;
  GET DIAGNOSTICS invoices = ROW_COUNT;

  UPDATE "Receipt" x SET "instalmentId" = n."id" FROM "InvoiceInstalment" n WHERE n."invoiceId" = x."invoiceId";
  GET DIAGNOSTICS receipts = ROW_COUNT;
  UPDATE "Remittance" y SET "instalmentId" = x."instalmentId" FROM "Receipt" x WHERE x."id" = y."receiptId";
  GET DIAGNOSTICS remittances = ROW_COUNT;

  SELECT (SELECT count(*) FROM "Receipt" WHERE "instalmentId" IS NULL)
       + (SELECT count(*) FROM "Remittance" WHERE "instalmentId" IS NULL) INTO lost;
  IF lost > 0 THEN
    RAISE EXCEPTION 'module 7: % receipts or remittances found no instalment', lost;
  END IF;
  RAISE NOTICE 'module 7: % invoices given one instalment each, % receipts and % remittances hung on theirs', invoices, receipts, remittances;
END $$;

ALTER TABLE "Receipt" ALTER COLUMN "instalmentId" SET NOT NULL;
ALTER TABLE "Remittance" ALTER COLUMN "instalmentId" SET NOT NULL;
CREATE INDEX "Receipt_instalmentId_idx" ON "Receipt"("instalmentId");
CREATE UNIQUE INDEX "Remittance_instalmentId_key" ON "Remittance"("instalmentId");
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_instalmentId_fkey" FOREIGN KEY ("instalmentId") REFERENCES "InvoiceInstalment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Remittance" ADD CONSTRAINT "Remittance_instalmentId_fkey" FOREIGN KEY ("instalmentId") REFERENCES "InvoiceInstalment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReconciliationException" ADD CONSTRAINT "ReconciliationException_instalmentId_fkey" FOREIGN KEY ("instalmentId") REFERENCES "InvoiceInstalment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- One transfer may pay two instalments, so its reference is unique on the instalment.
DROP INDEX "Receipt_invoiceId_reference_key";
CREATE UNIQUE INDEX "Receipt_instalmentId_reference_key" ON "Receipt"("instalmentId", "reference") WHERE "reference" IS NOT NULL;

-- One open difference per invoice, or per instalment where the line is about one of several.
DROP INDEX "ReconciliationException_one_open_per_invoice";
CREATE UNIQUE INDEX "ReconciliationException_one_open_per_invoice" ON "ReconciliationException"("invoiceId", COALESCE("instalmentId", ''))
  WHERE "status" <> 'resolved' AND "invoiceId" IS NOT NULL;

-- A receipt is on an instalment of its own invoice, and a remittance on the instalment its receipt paid.
CREATE FUNCTION money_is_on_its_own_instalment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE right_one BOOLEAN;
BEGIN
  IF TG_TABLE_NAME = 'Receipt' THEN
    SELECT EXISTS (SELECT 1 FROM "InvoiceInstalment" n WHERE n."id" = NEW."instalmentId" AND n."invoiceId" = NEW."invoiceId") INTO right_one;
  ELSE
    SELECT EXISTS (SELECT 1 FROM "Receipt" x WHERE x."id" = NEW."receiptId" AND x."instalmentId" = NEW."instalmentId") INTO right_one;
  END IF;
  IF NOT right_one THEN
    RAISE EXCEPTION 'a % is on an instalment of its own invoice', lower(TG_TABLE_NAME) USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Receipt_on_its_own_instalment" BEFORE INSERT OR UPDATE ON "Receipt"
  FOR EACH ROW EXECUTE FUNCTION money_is_on_its_own_instalment();
CREATE TRIGGER "Remittance_on_its_own_instalment" BEFORE INSERT OR UPDATE ON "Remittance"
  FOR EACH ROW EXECUTE FUNCTION money_is_on_its_own_instalment();

-- ── (6) They add up, to the fils ──────────────────────────────────────────────────────────────
-- Checked when the transaction ends, because an invoice and its instalments are written one by one.
CREATE FUNCTION instalments_add_up() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE "forInvoice" TEXT; r RECORD;
BEGIN
  IF TG_TABLE_NAME = 'Invoice' THEN "forInvoice" := NEW."id";
  ELSIF TG_OP = 'DELETE' THEN "forInvoice" := OLD."invoiceId";
  ELSE "forInvoice" := NEW."invoiceId"; END IF;
  SELECT i."totalAmount", i."premiumAmount",
         COALESCE(sum(n."amount"), 0) AS amounts, COALESCE(sum(n."premiumAmount"), 0) AS premiums, count(n."id") AS n
    INTO r
    FROM "Invoice" i LEFT JOIN "InvoiceInstalment" n ON n."invoiceId" = i."id"
   WHERE i."id" = "forInvoice" GROUP BY i."id";
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF r.n = 0 OR r.amounts <> r."totalAmount" OR r.premiums <> r."premiumAmount" THEN
    RAISE EXCEPTION 'the instalments of invoice % come to % (premium %), and the invoice is % (premium %)',
      "forInvoice", r.amounts, r.premiums, r."totalAmount", r."premiumAmount" USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "InvoiceInstalment_adds_up" AFTER INSERT OR UPDATE OR DELETE ON "InvoiceInstalment"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION instalments_add_up();
CREATE CONSTRAINT TRIGGER "Invoice_has_instalments_that_add_up" AFTER INSERT OR UPDATE OF "totalAmount", "premiumAmount" ON "Invoice"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION instalments_add_up();

-- ── (7) and (8) Movements with two sides ──────────────────────────────────────────────────────
CREATE TYPE "MoneySide" AS ENUM ('CUSTOMER', 'INSURER', 'TRUST_ACCOUNT', 'OFFICE');
CREATE TYPE "MoneyMovementKind" AS ENUM ('RECEIPT', 'REMITTANCE', 'REFUND');

CREATE TABLE "MoneyMovement" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "kind" "MoneyMovementKind" NOT NULL,
    "fromSide" "MoneySide" NOT NULL,
    "toSide" "MoneySide" NOT NULL,
    "amount" DECIMAL(18,3) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'JOD',
    "amountInJod" DECIMAL(18,3),
    "exchangeRate" DECIMAL(18,6),
    "rateDate" TIMESTAMP(3),
    "rateSource" TEXT,
    "customerId" TEXT NOT NULL,
    "insurerId" TEXT,
    "policyId" TEXT,
    "instalmentId" TEXT,
    "receiptId" TEXT,
    "remittanceId" TEXT,
    "refundId" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recordedByUserId" TEXT,
    "carriedFromLedgerEntryId" TEXT,
    CONSTRAINT "MoneyMovement_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "MoneyMovement_receiptId_key" ON "MoneyMovement"("receiptId");
CREATE UNIQUE INDEX "MoneyMovement_remittanceId_key" ON "MoneyMovement"("remittanceId");
CREATE UNIQUE INDEX "MoneyMovement_refundId_key" ON "MoneyMovement"("refundId");
CREATE UNIQUE INDEX "MoneyMovement_carriedFromLedgerEntryId_key" ON "MoneyMovement"("carriedFromLedgerEntryId");
CREATE INDEX "MoneyMovement_organizationId_occurredAt_idx" ON "MoneyMovement"("organizationId", "occurredAt");
CREATE INDEX "MoneyMovement_customerId_idx" ON "MoneyMovement"("customerId");
CREATE INDEX "MoneyMovement_insurerId_idx" ON "MoneyMovement"("insurerId");
CREATE INDEX "MoneyMovement_policyId_idx" ON "MoneyMovement"("policyId");
CREATE INDEX "MoneyMovement_instalmentId_idx" ON "MoneyMovement"("instalmentId");
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "Policy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_instalmentId_fkey" FOREIGN KEY ("instalmentId") REFERENCES "InvoiceInstalment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "Receipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_remittanceId_fkey" FOREIGN KEY ("remittanceId") REFERENCES "Remittance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_refundId_fkey" FOREIGN KEY ("refundId") REFERENCES "Refund"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_recordedByUserId_fkey" FOREIGN KEY ("recordedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_carriedFromLedgerEntryId_fkey" FOREIGN KEY ("carriedFromLedgerEntryId") REFERENCES "ClientFundsLedgerEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Two sides, and two different ones.
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_has_two_sides"
  CHECK ("fromSide" <> "toSide" AND "amount" > 0);
-- Which two follows from what moved: today every one of them passes through the trust account.
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_sides_of_its_kind"
  CHECK (("kind" = 'RECEIPT' AND "fromSide" = 'CUSTOMER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'REMITTANCE' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'INSURER')
      OR ("kind" = 'REFUND' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'CUSTOMER'));
-- A dinar movement has no rate; any other has its rate, the rate's day and its source. The one
-- exception is an old row carried in, whose rate was never written down and is not made up now.
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_keeps_its_rate"
  CHECK (CASE
    WHEN "currency" = 'JOD' THEN "exchangeRate" IS NULL AND "rateDate" IS NULL AND "rateSource" IS NULL AND "amountInJod" IS NOT NULL AND "amountInJod" = "amount"
    WHEN "exchangeRate" IS NULL THEN "recordedByUserId" IS NULL AND "amountInJod" IS NULL AND "rateDate" IS NULL AND "rateSource" IS NULL
    ELSE "exchangeRate" > 0 AND "rateDate" IS NOT NULL AND "rateSource" IS NOT NULL AND length(btrim("rateSource")) > 0
         AND "amountInJod" IS NOT NULL AND "amountInJod" = round("amount" * "exchangeRate", 3)
  END);

DO $$
DECLARE before_rows INT; carried INT; from_records INT; loose INT;
BEGIN
  SELECT count(*) INTO before_rows FROM "ClientFundsLedgerEntry";

  -- Each receipt, remittance and paid refund is one movement. It is tied to the one-sided row that was
  -- written with it: same office, same direction, same reference and amount, in the order they came.
  WITH moved AS (
    SELECT 'RECEIPT' AS kind, x."organizationId", x."amount", i."currency", i."customerId", p."insurerId", i."policyId",
           x."instalmentId", x."id" AS receipt, NULL AS remittance, NULL AS refund, x."receivedAt" AS at, 'in' AS dir, 'invoice:' || i."id" AS ref
      FROM "Receipt" x JOIN "Invoice" i ON i."id" = x."invoiceId" LEFT JOIN "Policy" p ON p."id" = i."policyId"
    UNION ALL
    SELECT 'REMITTANCE', y."organizationId", y."amount", i."currency", i."customerId", y."insurerId", i."policyId",
           y."instalmentId", NULL, y."id", NULL, COALESCE(y."remittedAt", x."receivedAt"), 'out', 'invoice:' || i."id"
      FROM "Remittance" y JOIN "Receipt" x ON x."id" = y."receiptId" JOIN "Invoice" i ON i."id" = x."invoiceId"
    UNION ALL
    SELECT 'REFUND', f."organizationId", f."amount", p."currency", p."customerId", p."insurerId", p."id",
           NULL, NULL, NULL, f."id", f."paidAt", 'out', 'refund:' || f."id"
      FROM "Refund" f JOIN "Endorsement" e ON e."id" = f."endorsementId" JOIN "Policy" p ON p."id" = e."policyId"
     WHERE f."paidAt" IS NOT NULL
  ), m AS (
    SELECT *, row_number() OVER (PARTITION BY "organizationId", dir, ref, "amount" ORDER BY at, COALESCE(receipt, remittance, refund)) AS k FROM moved
  ), l AS (
    SELECT *, row_number() OVER (PARTITION BY "organizationId", "direction", "reference", "amount" ORDER BY "recordedAt", "id") AS k FROM "ClientFundsLedgerEntry"
  )
  INSERT INTO "MoneyMovement" ("id", "organizationId", "kind", "fromSide", "toSide", "amount", "currency", "amountInJod",
      "customerId", "insurerId", "policyId", "instalmentId", "receiptId", "remittanceId", "refundId", "occurredAt", "recordedAt", "carriedFromLedgerEntryId")
  SELECT gen_random_uuid()::text, m."organizationId", m.kind::"MoneyMovementKind",
         (CASE m.kind WHEN 'RECEIPT' THEN 'CUSTOMER' ELSE 'TRUST_ACCOUNT' END)::"MoneySide",
         (CASE m.kind WHEN 'RECEIPT' THEN 'TRUST_ACCOUNT' WHEN 'REMITTANCE' THEN 'INSURER' ELSE 'CUSTOMER' END)::"MoneySide",
         m."amount", m."currency", CASE WHEN m."currency" = 'JOD' THEN m."amount" END,
         m."customerId", m."insurerId", m."policyId", m."instalmentId", m.receipt, m.remittance, m.refund, m.at,
         COALESCE(l."recordedAt", m.at), l."id"
    FROM m LEFT JOIN l ON l."organizationId" = m."organizationId" AND l."direction" = m.dir AND l."reference" = m.ref AND l."amount" = m."amount" AND l.k = m.k
   WHERE m."amount" > 0;
  GET DIAGNOSTICS from_records = ROW_COUNT;

  -- A one-sided row whose record cannot be found is still money that moved.
  INSERT INTO "MoneyMovement" ("id", "organizationId", "kind", "fromSide", "toSide", "amount", "currency", "amountInJod",
      "customerId", "occurredAt", "recordedAt", "carriedFromLedgerEntryId")
  SELECT gen_random_uuid()::text, l."organizationId",
         (CASE WHEN l."direction" = 'in' THEN 'RECEIPT' WHEN l."reference" LIKE 'refund:%' THEN 'REFUND' ELSE 'REMITTANCE' END)::"MoneyMovementKind",
         (CASE WHEN l."direction" = 'in' THEN 'CUSTOMER' ELSE 'TRUST_ACCOUNT' END)::"MoneySide",
         (CASE WHEN l."direction" = 'in' THEN 'TRUST_ACCOUNT' WHEN l."reference" LIKE 'refund:%' THEN 'CUSTOMER' ELSE 'INSURER' END)::"MoneySide",
         l."amount", 'JOD', l."amount", l."customerId", l."recordedAt", l."recordedAt", l."id"
    FROM "ClientFundsLedgerEntry" l
   WHERE l."amount" > 0 AND NOT EXISTS (SELECT 1 FROM "MoneyMovement" m WHERE m."carriedFromLedgerEntryId" = l."id");
  GET DIAGNOSTICS loose = ROW_COUNT;

  SELECT count(*) INTO carried FROM "MoneyMovement" WHERE "carriedFromLedgerEntryId" IS NOT NULL;
  IF carried <> (SELECT count(*) FROM "ClientFundsLedgerEntry" WHERE "amount" > 0) THEN
    RAISE EXCEPTION 'module 7: % one-sided rows and only % carried', before_rows, carried;
  END IF;
  RAISE NOTICE 'module 7: % one-sided rows before, % movements with two sides after (% from their records, % with no record found)', before_rows, from_records + loose, from_records, loose;
END $$;

-- What moved, moved: a movement is corrected by another movement.
CREATE FUNCTION money_movement_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a movement of money is never changed or deleted; another one corrects it' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "MoneyMovement_is_kept" BEFORE UPDATE OR DELETE ON "MoneyMovement"
  FOR EACH ROW EXECUTE FUNCTION money_movement_is_kept();

CREATE FUNCTION one_sided_ledger_is_closed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the one-sided ledger is closed; a movement of money has two sides (MoneyMovement)' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "ClientFundsLedgerEntry_is_closed" BEFORE INSERT ON "ClientFundsLedgerEntry"
  FOR EACH ROW EXECUTE FUNCTION one_sided_ledger_is_closed();

-- ── Tenant isolation ──────────────────────────────────────────────────────────────────────────
ALTER TABLE "InvoiceInstalment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InvoiceInstalment" FORCE ROW LEVEL SECURITY;
CREATE POLICY "InvoiceInstalment_tenant_isolation" ON "InvoiceInstalment"
  USING ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "MoneyMovement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MoneyMovement" FORCE ROW LEVEL SECURITY;
CREATE POLICY "MoneyMovement_tenant_isolation" ON "MoneyMovement"
  USING ("organizationId" = current_setting('app.current_org_id', true));
