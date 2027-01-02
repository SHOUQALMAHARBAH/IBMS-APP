-- Request 185 — a government body, a non-profit and any other entity beside the company.
-- "customerType" still says «a person or not»; "entityKind" says which kind of entity.

CREATE TYPE "CustomerEntityKind" AS ENUM ('COMPANY', 'GOVERNMENT', 'NON_PROFIT', 'OTHER');

ALTER TABLE "Customer"
  ADD COLUMN "entityKind" "CustomerEntityKind",
  ADD COLUMN "foundingInstrument" TEXT,
  ADD COLUMN "registrationAuthority" TEXT,
  ADD COLUMN "fundingSources" TEXT,
  ADD COLUMN "authorizedSignatory" TEXT,
  ADD COLUMN "entityDescription" TEXT;

-- Every entity recorded until today was recorded as a company, and stays one. A file whose customer
-- was erased is refused an ordinary change, so the column is filled with the triggers off.
ALTER TABLE "Customer" DISABLE TRIGGER USER;
UPDATE "Customer" SET "entityKind" = 'COMPANY' WHERE "customerType" = 'CORPORATE';
ALTER TABLE "Customer" ENABLE TRIGGER USER;

CREATE FUNCTION "Customer_entity_kind"() RETURNS trigger LANGUAGE plpgsql
SET search_path = public, pg_catalog, pg_temp AS $$
BEGIN
  IF NEW."customerType" = 'INDIVIDUAL' THEN
    NEW."entityKind" := NULL;
  ELSIF NEW."entityKind" IS NULL THEN
    NEW."entityKind" := 'COMPANY';
  END IF;
  -- A government body has no beneficial owner; one already recorded is not hidden by a change of kind.
  IF TG_OP = 'UPDATE' AND NEW."entityKind" = 'GOVERNMENT'
     AND OLD."entityKind" IS DISTINCT FROM NEW."entityKind"
     AND EXISTS (SELECT 1 FROM "UltimateBeneficialOwner" u WHERE u."customerId" = NEW."id") THEN
    RAISE EXCEPTION 'Customer_government_body_has_no_owner: customer % has a recorded beneficial owner', NEW."id"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Customer_entity_kind" BEFORE INSERT OR UPDATE OF "entityKind", "customerType" ON "Customer"
  FOR EACH ROW EXECUTE FUNCTION "Customer_entity_kind"();

ALTER TABLE "Customer" ADD CONSTRAINT "Customer_entity_kind_is_an_entitys"
  CHECK (("customerType" = 'INDIVIDUAL') = ("entityKind" IS NULL));

CREATE FUNCTION "UltimateBeneficialOwner_of_no_government_body"() RETURNS trigger LANGUAGE plpgsql
SET search_path = public, pg_catalog, pg_temp AS $$
DECLARE kind "CustomerEntityKind";
BEGIN
  -- The customer's row is held, so his kind cannot change between this read and the end.
  SELECT c."entityKind" INTO kind FROM "Customer" c WHERE c."id" = NEW."customerId" FOR SHARE;
  IF kind = 'GOVERNMENT' THEN
    RAISE EXCEPTION 'Customer_government_body_has_no_owner: customer % is a government body', NEW."customerId"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "UltimateBeneficialOwner_of_no_government_body" BEFORE INSERT ON "UltimateBeneficialOwner"
  FOR EACH ROW EXECUTE FUNCTION "UltimateBeneficialOwner_of_no_government_body"();

-- A society's number at its ministry and a company's number may be the same digits and are two
-- customers: one number per kind.
DROP INDEX "Customer_one_company_per_registration_number";
CREATE UNIQUE INDEX "Customer_one_company_per_registration_number"
  ON "Customer" ("organizationId", "entityKind", (canonical_name_key("registrationNumber")))
  WHERE "customerType" = 'CORPORATE' AND "registrationNumber" IS NOT NULL;

INSERT INTO "erasure_private"."identity_column" ("tbl", "col", "mode") VALUES
  ('Customer', 'foundingInstrument', 'NULL'),
  ('Customer', 'registrationAuthority', 'NULL'),
  ('Customer', 'fundingSources', 'NULL'),
  ('Customer', 'authorizedSignatory', 'NULL'),
  ('Customer', 'entityDescription', 'NULL');
