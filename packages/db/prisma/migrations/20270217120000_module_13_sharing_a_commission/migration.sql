-- MODULE 13 part 2 — SHARING A COMMISSION WITH ANOTHER LICENSED BROKER (CBJ instructions 9/2026 art. 16/ط).
-- The insurer owes the whole commission to this office, as before. What the office receives of it is split by the
-- percentages the two brokers signed: the partner's share is a debt of this office to him.
-- ⛔ Every row is this office's own. A partner is words of this office and is tied to no other office (224/1).

ALTER TABLE "Cheque" ADD COLUMN "partnerId" TEXT;
ALTER TABLE "MoneyMovement" ADD COLUMN "partnerId" TEXT;
ALTER TABLE "Voucher" ADD COLUMN "partnerId" TEXT;
ALTER TABLE "CoBrokerageAgreement" ADD COLUMN "partnerId" TEXT, ADD COLUMN "signedOn" DATE;
CREATE TYPE "PartnerShareKind" AS ENUM ('DUE', 'REVERSED');

CREATE TABLE "PartnerBroker" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "licenseNumber" TEXT,
    "taxNumber" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PartnerBroker_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CommissionSplit" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "governsFrom" DATE,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "replacedAt" TIMESTAMP(3),

    CONSTRAINT "CommissionSplit_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PartnerShareMovement" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" "PartnerShareKind" NOT NULL,
    "fromSide" "MoneySide" NOT NULL DEFAULT 'OFFICE',
    "toSide" "MoneySide" NOT NULL DEFAULT 'PARTNER',
    "partnerId" TEXT NOT NULL,
    "splitId" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "series" "InvoiceSeries" NOT NULL,
    "commissionMovementId" TEXT,
    "settlementId" TEXT,
    "commissionReceiptId" TEXT,
    "originalId" TEXT,
    "commissionAmount" DECIMAL(18,3) NOT NULL,
    "sharePercent" DECIMAL(5,2) NOT NULL,
    "partnerAmount" DECIMAL(18,3) NOT NULL,
    "officeAmount" DECIMAL(18,3) NOT NULL,
    "occurredOn" DATE NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recordedByUserId" TEXT,

    CONSTRAINT "PartnerShareMovement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PartnerPayment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "voucherId" TEXT NOT NULL,
    "invoiceNumber" TEXT,
    "invoiceIssuedOn" DATE,
    "invoiceTaxAmount" DECIMAL(18,3),
    "invoiceDocumentId" TEXT,
    "invoiceRecordedAt" TIMESTAMP(3),
    "invoiceByUserId" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PartnerPayment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PartnerBroker_organizationId_name_idx" ON "PartnerBroker"("organizationId", "name");
CREATE INDEX "CommissionSplit_organizationId_idx" ON "CommissionSplit"("organizationId");
CREATE INDEX "CommissionSplit_policyId_idx" ON "CommissionSplit"("policyId");
CREATE INDEX "CommissionSplit_agreementId_idx" ON "CommissionSplit"("agreementId");
CREATE INDEX "PartnerShareMovement_organizationId_partnerId_series_occurr_idx" ON "PartnerShareMovement"("organizationId", "partnerId", "series", "occurredOn");
CREATE INDEX "PartnerShareMovement_policyId_idx" ON "PartnerShareMovement"("policyId");
CREATE INDEX "PartnerShareMovement_splitId_idx" ON "PartnerShareMovement"("splitId");
CREATE INDEX "PartnerShareMovement_commissionMovementId_idx" ON "PartnerShareMovement"("commissionMovementId");
CREATE INDEX "PartnerShareMovement_settlementId_idx" ON "PartnerShareMovement"("settlementId");
CREATE INDEX "PartnerShareMovement_commissionReceiptId_idx" ON "PartnerShareMovement"("commissionReceiptId");
CREATE INDEX "PartnerShareMovement_originalId_idx" ON "PartnerShareMovement"("originalId");
CREATE UNIQUE INDEX "PartnerPayment_voucherId_key" ON "PartnerPayment"("voucherId");
CREATE INDEX "PartnerPayment_organizationId_idx" ON "PartnerPayment"("organizationId");
CREATE INDEX "PartnerPayment_partnerId_idx" ON "PartnerPayment"("partnerId");
CREATE INDEX "PartnerPayment_invoiceDocumentId_idx" ON "PartnerPayment"("invoiceDocumentId");
CREATE INDEX "Cheque_partnerId_idx" ON "Cheque"("partnerId");
CREATE INDEX "MoneyMovement_partnerId_idx" ON "MoneyMovement"("partnerId");
CREATE INDEX "Voucher_partnerId_idx" ON "Voucher"("partnerId");
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "PartnerBroker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "PartnerBroker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "PartnerBroker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PartnerBroker" ADD CONSTRAINT "PartnerBroker_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionSplit" ADD CONSTRAINT "CommissionSplit_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionSplit" ADD CONSTRAINT "CommissionSplit_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "Policy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommissionSplit" ADD CONSTRAINT "CommissionSplit_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "CoBrokerageAgreement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PartnerShareMovement" ADD CONSTRAINT "PartnerShareMovement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PartnerShareMovement" ADD CONSTRAINT "PartnerShareMovement_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "PartnerBroker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PartnerShareMovement" ADD CONSTRAINT "PartnerShareMovement_splitId_fkey" FOREIGN KEY ("splitId") REFERENCES "CommissionSplit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PartnerShareMovement" ADD CONSTRAINT "PartnerShareMovement_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "Policy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PartnerShareMovement" ADD CONSTRAINT "PartnerShareMovement_commissionMovementId_fkey" FOREIGN KEY ("commissionMovementId") REFERENCES "CommissionMovement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PartnerShareMovement" ADD CONSTRAINT "PartnerShareMovement_settlementId_fkey" FOREIGN KEY ("settlementId") REFERENCES "CommissionSettlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PartnerShareMovement" ADD CONSTRAINT "PartnerShareMovement_commissionReceiptId_fkey" FOREIGN KEY ("commissionReceiptId") REFERENCES "CommissionReceipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PartnerShareMovement" ADD CONSTRAINT "PartnerShareMovement_originalId_fkey" FOREIGN KEY ("originalId") REFERENCES "PartnerShareMovement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PartnerPayment" ADD CONSTRAINT "PartnerPayment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PartnerPayment" ADD CONSTRAINT "PartnerPayment_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "PartnerBroker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PartnerPayment" ADD CONSTRAINT "PartnerPayment_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "Voucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PartnerPayment" ADD CONSTRAINT "PartnerPayment_invoiceDocumentId_fkey" FOREIGN KEY ("invoiceDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['PartnerBroker', 'CommissionSplit', 'PartnerShareMovement', 'PartnerPayment'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING ("organizationId" = current_setting(''app.current_org_id'', true)) WITH CHECK ("organizationId" = current_setting(''app.current_org_id'', true))',
                   t || '_tenant_isolation', t);
  END LOOP;
END $$;

-- ════════ The other brokers the office has named so far ═══════════════════════════════════════════════
-- One record for each licence number of an office; where no number was recorded, one for each name.
INSERT INTO "PartnerBroker" ("id", "organizationId", "name", "licenseNumber", "recordedByUserId", "recordedAt")
SELECT DISTINCT ON ("organizationId", COALESCE(NULLIF(btrim("otherBrokerLicenseNumber"), ''), lower(btrim("otherBrokerName"))))
       gen_random_uuid()::text, "organizationId", btrim("otherBrokerName"), NULLIF(btrim("otherBrokerLicenseNumber"), ''), "recordedByUserId", "recordedAt"
  FROM "CoBrokerageAgreement"
 ORDER BY "organizationId", COALESCE(NULLIF(btrim("otherBrokerLicenseNumber"), ''), lower(btrim("otherBrokerName"))), "recordedAt";
ALTER TABLE "CoBrokerageAgreement" DISABLE TRIGGER USER;
UPDATE "CoBrokerageAgreement" a SET "partnerId" = p."id" FROM "PartnerBroker" p
 WHERE p."organizationId" = a."organizationId"
   AND COALESCE(p."licenseNumber", lower(p."name")) = COALESCE(NULLIF(btrim(a."otherBrokerLicenseNumber"), ''), lower(btrim(a."otherBrokerName")));
ALTER TABLE "CoBrokerageAgreement" ENABLE TRIGGER USER;
ALTER TABLE "CoBrokerageAgreement" ALTER COLUMN "partnerId" SET NOT NULL;
CREATE INDEX "CoBrokerageAgreement_partnerId_idx" ON "CoBrokerageAgreement"("partnerId");
ALTER TABLE "CoBrokerageAgreement" ADD CONSTRAINT "CoBrokerageAgreement_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "PartnerBroker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "PartnerBroker_one_per_licence" ON "PartnerBroker"("organizationId", "licenseNumber") WHERE "licenseNumber" IS NOT NULL;
ALTER TABLE "PartnerBroker" ADD CONSTRAINT "PartnerBroker_is_named"
  CHECK (length(btrim("name")) > 0 AND ("licenseNumber" IS NULL OR length(btrim("licenseNumber")) > 0) AND ("taxNumber" IS NULL OR length(btrim("taxNumber")) > 0));

-- ════════ The signed split (items 1 and 4) ══════════════════════════════════════════════════════════
CREATE FUNCTION policy_is_issued(p_policy TEXT) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM "Policy" p WHERE p."id" = p_policy AND (p."issuedOn" IS NOT NULL OR p."status" <> 'PLACEMENT_CONFIRMED'))
$$;

CREATE UNIQUE INDEX "CommissionSplit_once_per_agreement" ON "CommissionSplit"("policyId", "agreementId") WHERE "replacedAt" IS NULL;

CREATE FUNCTION commission_split_is_sound() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a RECORD; p RECORD; before RECORD; issued BOOLEAN;
BEGIN
  SELECT * INTO p FROM "Policy" WHERE "id" = NEW."policyId" FOR UPDATE;
  SELECT * INTO a FROM "CoBrokerageAgreement" WHERE "id" = NEW."agreementId" FOR SHARE;
  IF a."organizationId" IS DISTINCT FROM NEW."organizationId" OR p."organizationId" IS DISTINCT FROM NEW."organizationId"
     OR a."customerId" <> p."customerId" OR a."insurerId" <> p."insurerId" THEN
    RAISE EXCEPTION 'an agreement shares the commission of a policy of its own customer and insurer' USING ERRCODE = 'check_violation';
  END IF;
  IF a."signedOn" IS NULL OR a."agreementDocumentId" IS NULL OR a."ourSharePercent" IS NULL OR a."otherSharePercent" IS NULL
     OR a."ourSharePercent" <= 0 OR a."otherSharePercent" <= 0 OR a."ourSharePercent" + a."otherSharePercent" <> 100 THEN
    RAISE EXCEPTION 'a commission is split by a signed agreement with its day, whose two percentages come to 100' USING ERRCODE = 'check_violation';
  END IF;
  issued := policy_is_issued(NEW."policyId");
  SELECT s."id", x."signedOn" INTO before FROM "CommissionSplit" s JOIN "CoBrokerageAgreement" x ON x."id" = s."agreementId"
   WHERE s."policyId" = NEW."policyId" AND s."replacedAt" IS NULL ORDER BY x."signedOn" DESC, s."recordedAt" DESC LIMIT 1;
  IF before."id" IS NOT NULL THEN
    IF NOT issued THEN
      RAISE EXCEPTION 'a policy has one split at a time: the one before it is replaced first' USING ERRCODE = 'check_violation';
    ELSIF a."signedOn" <= before."signedOn" THEN
      RAISE EXCEPTION 'after the policy is issued its split changes only by a new agreement signed on a later day' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  NEW."governsFrom" := CASE
    WHEN issued AND (before."id" IS NOT NULL OR a."signedOn" > COALESCE(p."issuedOn", ledger_jordan_day(p."createdAt"))) THEN a."signedOn" END;
  NEW."replacedAt" := NULL;
  RETURN NEW;
END $$;
CREATE TRIGGER "CommissionSplit_is_sound" BEFORE INSERT ON "CommissionSplit" FOR EACH ROW EXECUTE FUNCTION commission_split_is_sound();

CREATE FUNCTION commission_split_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."replacedAt" IS NULL AND NEW."replacedAt" IS NOT NULL
     AND to_jsonb(NEW) - 'replacedAt' = to_jsonb(OLD) - 'replacedAt' AND NOT policy_is_issued(OLD."policyId") THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'the split of a policy is never changed or deleted: until it is issued another takes its place, and after it a new signed agreement does'
    USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "CommissionSplit_is_kept" BEFORE UPDATE OR DELETE ON "CommissionSplit" FOR EACH ROW EXECUTE FUNCTION commission_split_is_kept();

CREATE FUNCTION co_brokerage_split_is_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "CommissionSplit" s WHERE s."agreementId" = OLD."id" AND s."replacedAt" IS NULL) THEN
    IF NEW."signedOn" IS NULL OR NEW."agreementDocumentId" IS NULL OR NEW."ourSharePercent" IS NULL OR NEW."otherSharePercent" IS NULL
       OR NEW."ourSharePercent" <= 0 OR NEW."otherSharePercent" <= 0 OR NEW."ourSharePercent" + NEW."otherSharePercent" <> 100
       OR NEW."customerId" <> OLD."customerId" OR NEW."insurerId" <> OLD."insurerId" THEN
      RAISE EXCEPTION 'an agreement that shares the commission of a policy keeps its signed paper, its day and two percentages that come to 100' USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM "CommissionSplit" s WHERE s."agreementId" = OLD."id" AND s."replacedAt" IS NULL AND policy_is_issued(s."policyId")) THEN
      RAISE EXCEPTION 'a policy is issued under this split: it changes only by a new signed agreement' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "CoBrokerageAgreement_split_is_frozen" BEFORE UPDATE ON "CoBrokerageAgreement" FOR EACH ROW
  WHEN (ROW(OLD."ourSharePercent", OLD."otherSharePercent", OLD."signedOn", OLD."partnerId", OLD."agreementDocumentId", OLD."customerId", OLD."insurerId")
        IS DISTINCT FROM ROW(NEW."ourSharePercent", NEW."otherSharePercent", NEW."signedOn", NEW."partnerId", NEW."agreementDocumentId", NEW."customerId", NEW."insurerId"))
  EXECUTE FUNCTION co_brokerage_split_is_frozen();

-- ════════ What is owed to the partner (items 1 and 2) ════════════════════════════════════════════════
ALTER TABLE "PartnerShareMovement" ADD CONSTRAINT "PartnerShareMovement_figures"
  CHECK ("fromSide" = 'OFFICE' AND "toSide" = 'PARTNER'
     AND "partnerAmount" + "officeAmount" = "commissionAmount" AND "sharePercent" > 0 AND "sharePercent" < 100
     AND (("kind" = 'DUE' AND "commissionAmount" > 0 AND "partnerAmount" >= 0 AND "officeAmount" >= 0 AND "originalId" IS NULL)
       OR ("kind" = 'REVERSED' AND "commissionAmount" <= 0 AND "partnerAmount" <= 0 AND "officeAmount" <= 0 AND "originalId" IS NOT NULL)));

CREATE FUNCTION partner_share_is_sound() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s RECORD; root RECORD; taken NUMERIC;
BEGIN
  SELECT x."policyId", x."organizationId", x."replacedAt", a."partnerId", a."otherSharePercent" INTO s
    FROM "CommissionSplit" x JOIN "CoBrokerageAgreement" a ON a."id" = x."agreementId" WHERE x."id" = NEW."splitId";
  IF s."policyId" IS DISTINCT FROM NEW."policyId" OR s."organizationId" IS DISTINCT FROM NEW."organizationId" OR s."replacedAt" IS NOT NULL
     OR s."partnerId" <> NEW."partnerId" OR s."otherSharePercent" <> NEW."sharePercent" THEN
    RAISE EXCEPTION 'a share names the policy, the partner and the percentage of its own split' USING ERRCODE = 'check_violation';
  END IF;
  NEW."series" := invoice_series_of(NEW."policyId");
  IF NEW."originalId" IS NOT NULL THEN
    SELECT m.* INTO root FROM "PartnerShareMovement" m WHERE m."id" = NEW."originalId" FOR UPDATE;
    SELECT COALESCE(sum(m."commissionAmount"), 0) INTO taken FROM "PartnerShareMovement" m WHERE m."originalId" = NEW."originalId";
    IF root."kind" IS DISTINCT FROM 'DUE' OR root."splitId" <> NEW."splitId" OR root."commissionAmount" + taken + NEW."commissionAmount" < 0 THEN
      RAISE EXCEPTION 'a share is taken back from the line it was owed by, and never more than that line' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PartnerShareMovement_is_sound" BEFORE INSERT ON "PartnerShareMovement" FOR EACH ROW EXECUTE FUNCTION partner_share_is_sound();
CREATE FUNCTION partner_share_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'what a partner is owed is never changed or deleted: another line corrects it' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "PartnerShareMovement_is_kept" BEFORE UPDATE OR DELETE ON "PartnerShareMovement" FOR EACH ROW EXECUTE FUNCTION partner_share_is_kept();

-- ════════ Its payment, on a numbered paper, out of the office's own money ═══════════════════════════════
ALTER TABLE "MoneyMovement" DROP CONSTRAINT "MoneyMovement_sides_of_its_kind";
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_sides_of_its_kind"
  CHECK (("kind" = 'RECEIPT' AND "fromSide" = 'CUSTOMER' AND "toSide" IN ('TRUST_ACCOUNT', 'OFFICE'))
      OR ("kind" = 'RECEIPT_CANCELLED' AND "fromSide" IN ('TRUST_ACCOUNT', 'OFFICE') AND "toSide" = 'CUSTOMER')
      OR ("kind" = 'REMITTANCE' AND "fromSide" IN ('TRUST_ACCOUNT', 'OFFICE') AND "toSide" = 'INSURER')
      OR ("kind" = 'REMITTANCE_RETURNED' AND "fromSide" = 'INSURER' AND "toSide" IN ('TRUST_ACCOUNT', 'OFFICE'))
      OR ("kind" = 'REFUND' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'CUSTOMER')
      OR ("kind" = 'REFUND_RETURNED' AND "fromSide" = 'CUSTOMER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'REFUND_FROM_INSURER' AND "fromSide" = 'INSURER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'REFUND_FROM_INSURER_CANCELLED' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'INSURER')
      OR ("kind" = 'CLAIM_MONEY_IN' AND "fromSide" = 'INSURER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'CLAIM_MONEY_IN_CANCELLED' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'INSURER')
      OR ("kind" = 'CLAIM_MONEY_OUT' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'CUSTOMER')
      OR ("kind" = 'CLAIM_MONEY_OUT_RETURNED' AND "fromSide" = 'CUSTOMER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'INSURER_SURPLUS_IN' AND "fromSide" = 'INSURER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'INSURER_SURPLUS_OUT' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'INSURER')
      OR ("kind" = 'OTHER_PURPOSE_IN' AND "fromSide" = 'OFFICE' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'OTHER_PURPOSE_OUT' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'OFFICE')
      OR ("kind" = 'PREMIUM_TAKEN_TO_OFFICE' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'OFFICE' AND "instalmentId" IS NOT NULL)
      OR ("kind" = 'PREMIUM_TAKEN_TO_OFFICE_CANCELLED' AND "fromSide" = 'OFFICE' AND "toSide" = 'TRUST_ACCOUNT' AND "instalmentId" IS NOT NULL)
      OR ("kind" IN ('PARTNER_SHARE_PAID', 'PARTNER_SHARE_GIVEN_BACK_CANCELLED') AND "fromSide" = 'OFFICE' AND "toSide" = 'PARTNER')
      OR ("kind" IN ('PARTNER_SHARE_PAID_RETURNED', 'PARTNER_SHARE_GIVEN_BACK') AND "fromSide" = 'PARTNER' AND "toSide" = 'OFFICE'));
ALTER TABLE "MoneyMovement" DROP CONSTRAINT "MoneyMovement_says_whose_money";
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_says_whose_money"
  CHECK ((("fromSide" = 'TRUST_ACCOUNT' OR "toSide" = 'TRUST_ACCOUNT') = ("heldFor" IS NOT NULL))
     AND ("heldFor" IS DISTINCT FROM 'INSURER' OR ("insurerId" IS NOT NULL AND "kind" IN ('INSURER_SURPLUS_IN', 'INSURER_SURPLUS_OUT')))
     AND (("heldFor" IS NOT DISTINCT FROM 'OFFICE') = ("kind" IN ('OTHER_PURPOSE_IN', 'OTHER_PURPOSE_OUT')))
     AND ("kind" IN ('INSURER_SURPLUS_IN', 'INSURER_SURPLUS_OUT', 'OTHER_PURPOSE_IN', 'OTHER_PURPOSE_OUT',
                      'PARTNER_SHARE_PAID', 'PARTNER_SHARE_PAID_RETURNED', 'PARTNER_SHARE_GIVEN_BACK', 'PARTNER_SHARE_GIVEN_BACK_CANCELLED') OR "customerId" IS NOT NULL)
     -- The share of another broker is the office's own money: no customer's and no insurer's stands on it.
     AND (("partnerId" IS NOT NULL) = ("kind" IN ('PARTNER_SHARE_PAID', 'PARTNER_SHARE_PAID_RETURNED', 'PARTNER_SHARE_GIVEN_BACK', 'PARTNER_SHARE_GIVEN_BACK_CANCELLED')))
     AND ("partnerId" IS NULL OR ("customerId" IS NULL AND "insurerId" IS NULL))
     AND ("kind" NOT IN ('CLAIM_MONEY_IN', 'CLAIM_MONEY_IN_CANCELLED', 'CLAIM_MONEY_OUT', 'CLAIM_MONEY_OUT_RETURNED') OR "claimId" IS NOT NULL)
     AND ("kind" NOT IN ('REFUND_RETURNED', 'REFUND_FROM_INSURER_CANCELLED') OR "refundId" IS NOT NULL)
     AND "voucherId" IS NOT NULL);
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_of_a_partner_names_him"
  CHECK (("purpose" = 'PARTNER_SHARE') = ("partnerId" IS NOT NULL)
     AND ("partnerId" IS NULL OR ("customerId" IS NULL AND "insurerId" IS NULL AND "trustAccountId" IS NULL)));
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_of_a_partner_is_written_to_him"
  CHECK ("partnerId" IS NULL OR ("direction" = 'OUTGOING' AND "customerId" IS NULL AND "insurerId" IS NULL));

-- His invoice is whole or is not there.
ALTER TABLE "PartnerPayment" ADD CONSTRAINT "PartnerPayment_invoice_is_whole"
  CHECK ((("invoiceNumber" IS NULL) = ("invoiceIssuedOn" IS NULL)) AND (("invoiceNumber" IS NULL) = ("invoiceRecordedAt" IS NULL))
     AND (("invoiceNumber" IS NULL) = ("invoiceByUserId" IS NULL))
     AND ("invoiceNumber" IS NOT NULL OR ("invoiceTaxAmount" IS NULL AND "invoiceDocumentId" IS NULL))
     AND ("invoiceNumber" IS NULL OR length(btrim("invoiceNumber")) > 0) AND ("invoiceTaxAmount" IS NULL OR "invoiceTaxAmount" >= 0));
CREATE FUNCTION partner_payment_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE facts TEXT[] := ARRAY['invoiceNumber', 'invoiceIssuedOn', 'invoiceTaxAmount', 'invoiceDocumentId', 'invoiceRecordedAt', 'invoiceByUserId'];
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."invoiceNumber" IS NULL AND NEW."invoiceNumber" IS NOT NULL AND to_jsonb(NEW) - facts = to_jsonb(OLD) - facts THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'a payment to a partner is never changed or deleted, and his invoice is recorded on it once' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "PartnerPayment_is_kept" BEFORE UPDATE OR DELETE ON "PartnerPayment" FOR EACH ROW EXECUTE FUNCTION partner_payment_is_kept();

-- ════════ The office's ledger reads them (module 14) ═════════════════════════════════════════════════
-- What module 14 reads stays as it is, under a name of its own; the partner's share stands beside it. Owed: an
-- expense and a debt. Paid: the debt and the office's money. Each opposite follows its original's accounts.
ALTER FUNCTION ledger_parts() RENAME TO ledger_parts_of_the_office;
CREATE FUNCTION ledger_parts() RETURNS TABLE (
  "kind" "LedgerEventKind", "sourceId" TEXT, "part" TEXT, "ruleKind" "LedgerEventKind", "rulePart" TEXT,
  "amount" NUMERIC, "currency" TEXT, "foreignAmount" NUMERIC, "exchangeRate" NUMERIC,
  "occurredOn" DATE, "recordedAt" TIMESTAMP, "series" "InvoiceSeries",
  "customerId" TEXT, "insurerId" TEXT, "policyId" TEXT,
  "followsKind" "LedgerEventKind", "followsSourceId" TEXT, "waits" TEXT)
LANGUAGE sql STABLE AS $$
  SELECT * FROM ledger_parts_of_the_office()
  UNION ALL
  SELECT CASE WHEN s."kind" = 'DUE' THEN 'PARTNER_SHARE_OWED' ELSE 'PARTNER_SHARE_CORRECTED' END::"LedgerEventKind", s."id", 'AMOUNT', 'PARTNER_SHARE_OWED', 'AMOUNT',
         s."partnerAmount", NULL, NULL, NULL, s."occurredOn", s."recordedAt", s."series", NULL, NULL, s."policyId",
         CASE WHEN s."originalId" IS NOT NULL THEN 'PARTNER_SHARE_OWED'::"LedgerEventKind" END, s."originalId", NULL
    FROM "PartnerShareMovement" s WHERE s."partnerAmount" <> 0
  UNION ALL
  SELECT k.kind::"LedgerEventKind", m."id", 'AMOUNT', k.rule::"LedgerEventKind", 'AMOUNT', k.sign * m."amount", NULL, NULL, NULL,
         ledger_jordan_day(m."occurredAt"), m."recordedAt", w."series", NULL, NULL, NULL,
         CASE WHEN o."id" IS NOT NULL THEN k.rule::"LedgerEventKind" END, o."id", NULL
    FROM "MoneyMovement" m JOIN "Voucher" w ON w."id" = m."voucherId"
    JOIN (VALUES ('PARTNER_SHARE_PAID', 'PARTNER_SHARE_PAID', 1, NULL), ('PARTNER_SHARE_PAID_RETURNED', 'PARTNER_SHARE_PAID', -1, 'PARTNER_SHARE_PAID'),
                 ('PARTNER_SHARE_GIVEN_BACK', 'PARTNER_SHARE_GIVEN_BACK', 1, NULL),
                 ('PARTNER_SHARE_GIVEN_BACK_CANCELLED', 'PARTNER_SHARE_GIVEN_BACK', -1, 'PARTNER_SHARE_GIVEN_BACK')) AS k(kind, rule, sign, opposes) ON k.kind = m."kind"::text
    LEFT JOIN LATERAL (SELECT x."id" FROM "MoneyMovement" x WHERE x."voucherId" = m."voucherId" AND x."kind"::text = k.opposes LIMIT 1) o ON TRUE
$$;
