-- Module 7, part 1 (owner decision 225, and the owner's ruling 1 of 9 October): GROSS, NEVER NET.
--
-- (1) The commission is no longer subtracted from what the customer owes. The column says what it is.
-- (2) An invoice raised before today keeps its old figures in columns of their own, is recomputed, and
--     carries the date it was recomputed. Nothing with money on it is settled by this migration.
-- (3) One series of numbers per office, per type (general, life) and per year, issued by the database.
-- (4) A cancelled invoice keeps its number and its row.

-- ── (1) and (2) ───────────────────────────────────────────────────────────────────────────────
ALTER TABLE "Invoice" RENAME COLUMN "commissionDeducted" TO "commissionAmount";
ALTER TABLE "Invoice"
  ADD COLUMN "totalBeforeGrossCorrection" DECIMAL(18,3),
  ADD COLUMN "commissionBeforeGrossCorrection" DECIMAL(18,3),
  ADD COLUMN "grossCorrectedAt" TIMESTAMP(3);

DO $$
DECLARE changed INT; with_money INT; r RECORD;
BEGIN
  UPDATE "Invoice"
     SET "totalBeforeGrossCorrection" = "totalAmount",
         "commissionBeforeGrossCorrection" = "commissionAmount",
         "totalAmount" = "premiumAmount" + "taxAmount" + "feesAmount",
         "grossCorrectedAt" = CURRENT_TIMESTAMP
   WHERE "totalAmount" <> "premiumAmount" + "taxAmount" + "feesAmount";
  GET DIAGNOSTICS changed = ROW_COUNT;
  SELECT count(*) INTO with_money FROM "Invoice" i
   WHERE i."grossCorrectedAt" IS NOT NULL
     AND EXISTS (SELECT 1 FROM "Receipt" x WHERE x."invoiceId" = i."id");
  RAISE NOTICE 'module 7: % invoices recomputed gross, % of them already have a receipt and are listed on /invoices for a person to look at', changed, with_money;
  FOR r IN
    SELECT i."id", i."totalBeforeGrossCorrection" AS was, i."totalAmount" AS now_is,
           (SELECT COALESCE(sum(x."amount"), 0) FROM "Receipt" x WHERE x."invoiceId" = i."id") AS received
      FROM "Invoice" i
     WHERE i."grossCorrectedAt" IS NOT NULL
       AND EXISTS (SELECT 1 FROM "Receipt" x WHERE x."invoiceId" = i."id")
     ORDER BY i."createdAt"
     LIMIT 200
  LOOP
    RAISE NOTICE 'module 7: invoice % was % is now %, received %', r."id", r.was, r.now_is, r.received;
  END LOOP;
END $$;

-- The rule itself, where no service can forget it: a net total is refused by the database.
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_total_is_gross"
  CHECK ("totalAmount" = "premiumAmount" + "taxAmount" + "feesAmount");
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_gross_correction_is_whole"
  CHECK (("grossCorrectedAt" IS NULL) = ("totalBeforeGrossCorrection" IS NULL)
     AND ("grossCorrectedAt" IS NULL) = ("commissionBeforeGrossCorrection" IS NULL));

-- ── (3) The number ────────────────────────────────────────────────────────────────────────────
CREATE TYPE "InvoiceSeries" AS ENUM ('GENERAL', 'LIFE');

ALTER TABLE "Invoice"
  ADD COLUMN "numberSeries" "InvoiceSeries",
  ADD COLUMN "numberYear" INTEGER,
  ADD COLUMN "numberInSeries" INTEGER;

CREATE TABLE "InvoiceNumberCounter" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "series" "InvoiceSeries" NOT NULL,
    "year" INTEGER NOT NULL,
    "lastNumber" INTEGER NOT NULL,
    CONSTRAINT "InvoiceNumberCounter_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "InvoiceNumberCounter_organizationId_series_year_key" ON "InvoiceNumberCounter"("organizationId", "series", "year");
ALTER TABLE "InvoiceNumberCounter" ADD CONSTRAINT "InvoiceNumberCounter_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The type of the line the policy is on; an invoice with no policy, or a policy whose line was never
-- mapped to the catalogue, is general.
CREATE FUNCTION invoice_series_of("forPolicy" TEXT) RETURNS "InvoiceSeries" LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN COALESCE(l."category", o."category")::text = 'LIFE' THEN 'LIFE' ELSE 'GENERAL' END::"InvoiceSeries"
    FROM (SELECT 1) one
    LEFT JOIN "Policy" p ON p."id" = "forPolicy"
    LEFT JOIN "InsuranceLine" l ON l."id" = p."insuranceLineId"
    LEFT JOIN "OfficeInsuranceLine" o ON o."id" = p."officeInsuranceLineId"
$$;

-- Old invoices, by their dates. The year is the office's year, not the server's.
DO $$
DECLARE n INT;
BEGIN
  WITH placed AS (
    SELECT i."id", invoice_series_of(i."policyId") AS series,
           extract(year FROM (i."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Amman')::int AS yr,
           i."organizationId", i."createdAt"
      FROM "Invoice" i
  ), numbered AS (
    SELECT "id", series, yr,
           row_number() OVER (PARTITION BY "organizationId", series, yr ORDER BY "createdAt", "id") AS n
      FROM placed
  )
  UPDATE "Invoice" i SET "numberSeries" = x.series, "numberYear" = x.yr, "numberInSeries" = x.n
    FROM numbered x WHERE x."id" = i."id";
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO "InvoiceNumberCounter" ("id", "organizationId", "series", "year", "lastNumber")
    SELECT gen_random_uuid()::text, "organizationId", "numberSeries", "numberYear", max("numberInSeries")
      FROM "Invoice" GROUP BY 2, 3, 4;
  RAISE NOTICE 'module 7: % invoices numbered by their dates', n;
END $$;

CREATE UNIQUE INDEX "Invoice_organizationId_numberSeries_numberYear_numberInSeri_key"
  ON "Invoice"("organizationId", "numberSeries", "numberYear", "numberInSeries");

-- An opening balance is an old debt written down, not an invoice this office raised, so it takes no
-- number out of the series. Everything else has one.
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_has_its_number"
  CHECK (("invoiceType" = 'opening_balance') = ("numberInSeries" IS NULL)
     AND ("numberInSeries" IS NULL) = ("numberYear" IS NULL)
     AND ("numberInSeries" IS NULL) = ("numberSeries" IS NULL));

-- ISSUED BY THE DATABASE, INSIDE THE TRANSACTION THAT WRITES THE INVOICE. The counter row is locked by
-- the upsert until that transaction ends, so two at the same moment take turns; one that rolls back
-- gives its number back with it. Whatever the caller sent in these three columns is ignored.
CREATE FUNCTION invoice_takes_its_number() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."invoiceType" = 'opening_balance' THEN
    NEW."numberSeries" := NULL; NEW."numberYear" := NULL; NEW."numberInSeries" := NULL;
    RETURN NEW;
  END IF;
  NEW."numberSeries" := invoice_series_of(NEW."policyId");
  NEW."numberYear" := extract(year FROM (NEW."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Amman')::int;
  INSERT INTO "InvoiceNumberCounter" ("id", "organizationId", "series", "year", "lastNumber")
    VALUES (gen_random_uuid()::text, NEW."organizationId", NEW."numberSeries", NEW."numberYear", 1)
    ON CONFLICT ("organizationId", "series", "year")
    DO UPDATE SET "lastNumber" = "InvoiceNumberCounter"."lastNumber" + 1
    RETURNING "lastNumber" INTO NEW."numberInSeries";
  RETURN NEW;
END $$;
CREATE TRIGGER "Invoice_takes_its_number" BEFORE INSERT ON "Invoice"
  FOR EACH ROW EXECUTE FUNCTION invoice_takes_its_number();

CREATE FUNCTION invoice_number_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'an invoice keeps the number it was issued with (invoice %)', OLD."id"
    USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "Invoice_number_is_kept" BEFORE UPDATE ON "Invoice"
  FOR EACH ROW WHEN (
    OLD."numberSeries" IS DISTINCT FROM NEW."numberSeries"
    OR OLD."numberYear" IS DISTINCT FROM NEW."numberYear"
    OR OLD."numberInSeries" IS DISTINCT FROM NEW."numberInSeries"
    OR OLD."organizationId" IS DISTINCT FROM NEW."organizationId")
  EXECUTE FUNCTION invoice_number_is_kept();

-- A counter only goes up, so a number is never given twice.
CREATE FUNCTION invoice_counter_only_rises() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the invoice counter of an office only goes up' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "InvoiceNumberCounter_only_rises" BEFORE UPDATE ON "InvoiceNumberCounter"
  FOR EACH ROW WHEN (NEW."lastNumber" <> OLD."lastNumber" + 1)
  EXECUTE FUNCTION invoice_counter_only_rises();

-- ── (4) Cancelling ────────────────────────────────────────────────────────────────────────────
ALTER TABLE "Invoice"
  ADD COLUMN "cancelledAt" TIMESTAMP(3),
  ADD COLUMN "cancelledByUserId" TEXT,
  ADD COLUMN "cancelReason" TEXT;
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_cancelledByUserId_fkey" FOREIGN KEY ("cancelledByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_cancelled_says_who_when_and_why"
  CHECK (("status" = 'CANCELLED') = ("cancelledAt" IS NOT NULL)
     AND ("cancelledAt" IS NULL) = ("cancelledByUserId" IS NULL)
     AND ("cancelledAt" IS NULL) = ("cancelReason" IS NULL));

-- One LIVE new-business invoice per policy: a cancelled one no longer holds the policy's place.
DROP INDEX "Invoice_one_new_business_premium_per_policy";
CREATE UNIQUE INDEX "Invoice_one_new_business_premium_per_policy" ON "Invoice"("policyId")
  WHERE "invoiceType" = 'new_business_premium' AND "status" <> 'CANCELLED';

-- ── Tenant isolation ──────────────────────────────────────────────────────────────────────────
ALTER TABLE "InvoiceNumberCounter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InvoiceNumberCounter" FORCE ROW LEVEL SECURITY;
CREATE POLICY "InvoiceNumberCounter_tenant_isolation" ON "InvoiceNumberCounter"
  USING ("organizationId" = current_setting('app.current_org_id', true));
