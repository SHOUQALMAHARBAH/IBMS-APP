-- MODULE 3 PART 1 — the customer file is complete (owner decision 213/1).
--
-- Additive: no column is dropped, no row is rewritten. A customer recorded before this migration
-- simply lacks the new values, which is what «ملفه ناقص» says about it.

ALTER TABLE "Customer"
  ADD COLUMN "placeOfBirth" TEXT,
  ADD COLUMN "passportNumberEnc" TEXT,
  ADD COLUMN "passportNumberKey" TEXT,
  ADD COLUMN "currentAddress" TEXT,
  ADD COLUMN "permanentAddress" TEXT,
  ADD COLUMN "relationshipPurpose" TEXT,
  ADD COLUMN "country" TEXT,
  ADD COLUMN "legalFormCode" TEXT,
  ADD COLUMN "capitalAmount" DECIMAL(18,3),
  ADD COLUMN "registrationDate" DATE,
  ADD COLUMN "establishmentNationalNumber" TEXT,
  ADD COLUMN "seniorManagementNames" TEXT[] DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "Customer" ADD CONSTRAINT "Customer_legalFormCode_fkey"
  FOREIGN KEY ("legalFormCode") REFERENCES "LegalForm"("code") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_country_iso3166"
  CHECK ("country" IS NULL OR "country" ~ '^[A-Z]{2}$');
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_capitalAmount_not_negative"
  CHECK ("capitalAmount" IS NULL OR "capitalAmount" >= 0);
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_registrationDate_not_future"
  CHECK ("registrationDate" IS NULL OR "registrationDate" <= CURRENT_DATE);
-- The fingerprint and the ciphertext travel together: a number nobody can recognise as a duplicate,
-- or a fingerprint of a number nobody can read, is a half-written document.
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_passport_key_with_number"
  CHECK (("passportNumberEnc" IS NULL) = ("passportNumberKey" IS NULL));

ALTER TABLE "UltimateBeneficialOwner"
  ALTER COLUMN "nationalIdEnc" DROP NOT NULL,
  ADD COLUMN "passportNumberEnc" TEXT,
  ADD COLUMN "passportNumberKey" TEXT,
  ADD COLUMN "address" TEXT;
ALTER TABLE "UltimateBeneficialOwner" ADD CONSTRAINT "UltimateBeneficialOwner_passport_key_with_number"
  CHECK (("passportNumberEnc" IS NULL) = ("passportNumberKey" IS NULL));

ALTER TABLE "InsuredPerson"
  ADD COLUMN "nationality" TEXT,
  ADD COLUMN "passportNumberEnc" TEXT,
  ADD COLUMN "passportNumberKey" TEXT;
ALTER TABLE "InsuredPerson" ADD CONSTRAINT "InsuredPerson_nationality_iso3166"
  CHECK ("nationality" IS NULL OR "nationality" ~ '^[A-Z]{2}$');
ALTER TABLE "InsuredPerson" ADD CONSTRAINT "InsuredPerson_passport_key_with_number"
  CHECK (("passportNumberEnc" IS NULL) = ("passportNumberKey" IS NULL));

-- ONE PASSPORT, ONE CUSTOMER, per office. The nationality is part of the key because a passport
-- number is unique only inside the country that issued it: two countries may print the same number,
-- and refusing the second person would refuse a real customer.
CREATE UNIQUE INDEX "Customer_one_person_per_passport"
  ON "Customer" ("organizationId", "nationality", "passportNumberKey")
  WHERE "passportNumberKey" IS NOT NULL AND "nationality" IS NOT NULL;
CREATE UNIQUE INDEX "UltimateBeneficialOwner_one_passport_per_customer"
  ON "UltimateBeneficialOwner" ("customerId", "nationality", "passportNumberKey")
  WHERE "passportNumberKey" IS NOT NULL AND "nationality" IS NOT NULL;

-- The customer list filters on these three (owner decision 232/3).
CREATE INDEX "Customer_organizationId_nationality_idx" ON "Customer" ("organizationId", "nationality");
CREATE INDEX "Customer_organizationId_country_idx" ON "Customer" ("organizationId", "country");

-- A passport number is an identity document, so completing or correcting one is recorded exactly as
-- a corrected date of birth is.
ALTER TABLE "CustomerIdentifierCorrection" DROP CONSTRAINT "CustomerIdentifierCorrection_field_known";
ALTER TABLE "CustomerIdentifierCorrection"
  ADD CONSTRAINT "CustomerIdentifierCorrection_field_known"
  CHECK ("field" IN (
    'legalName', 'givenName', 'fatherName', 'grandfatherName', 'familyName',
    'dateOfBirth', 'nationality', 'nationalId', 'registrationNumber',
    'contactPhone', 'contactEmail', 'registeredAddress',
    'passportNumber'
  ));

DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM pg_indexes
   WHERE indexname IN ('Customer_one_person_per_passport', 'UltimateBeneficialOwner_one_passport_per_customer')
     AND indexdef ILIKE '%WHERE%';
  IF n <> 2 THEN
    RAISE EXCEPTION 'module 3: expected the two PARTIAL passport uniques, found %. Without the WHERE every customer with no passport would collide.', n;
  END IF;
END $$;
