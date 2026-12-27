-- Owner decision 234, question 1: the national number is compared by exact match, as the passport is.
--
-- The fingerprint needs the encryption key, which the database does not hold, so existing rows are
-- filled by the api (`NationalNumberBackfillService`) and not here.
ALTER TABLE "Customer"
  ADD COLUMN "nationalIdKey" TEXT,
  ADD COLUMN "nationalNumberSharedBefore" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Customer" ADD CONSTRAINT "Customer_national_number_key_needs_number"
  CHECK ("nationalIdKey" IS NULL OR "nationalIdEnc" IS NOT NULL);

CREATE UNIQUE INDEX "Customer_one_per_national_number"
  ON "Customer" ("organizationId", "nationalIdKey")
  WHERE "nationalIdKey" IS NOT NULL AND NOT "nationalNumberSharedBefore";
