-- The general form of an insurance company, which the provider keeps for every office (ledger ط٣١٨):
-- it may be named in Arabic alone, a person stops it, and a request for quotations really uses it.

-- 1. A box is named in either language, as in an office's own form.
ALTER TABLE "InsurerFormField" ALTER COLUMN "labelEn" DROP NOT NULL;
ALTER TABLE "InsurerFormField"
  ADD CONSTRAINT "InsurerFormField_has_a_label"
  CHECK ("labelAr" IS NOT NULL OR "labelEn" IS NOT NULL);

-- 2. A version is stopped by a person on a day, and nothing else of it ever changes.
ALTER TABLE "InsurerFormTemplate"
  ADD COLUMN "retiredAt" TIMESTAMP(3),
  ADD COLUMN "retiredByUserId" TEXT;
ALTER TABLE "InsurerFormTemplate"
  ADD CONSTRAINT "InsurerFormTemplate_retirement_is_whole"
  CHECK (("retiredAt" IS NULL) = ("retiredByUserId" IS NULL));

CREATE FUNCTION "general_form_version_stays"() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF TG_TABLE_NAME = 'InsurerFormField' THEN
    RAISE EXCEPTION 'GENERAL_FORM_VERSION_IS_KEPT: a change is a new version';
  END IF;
  IF OLD."retiredAt" IS NOT NULL
    OR (to_jsonb(NEW) - 'retiredAt' - 'retiredByUserId')
       IS DISTINCT FROM (to_jsonb(OLD) - 'retiredAt' - 'retiredByUserId') THEN
    RAISE EXCEPTION 'GENERAL_FORM_VERSION_IS_KEPT: a change is a new version';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InsurerFormTemplate_stays"
  BEFORE UPDATE ON "InsurerFormTemplate"
  FOR EACH ROW EXECUTE FUNCTION "general_form_version_stays"();
CREATE TRIGGER "InsurerFormField_stays"
  BEFORE UPDATE ON "InsurerFormField"
  FOR EACH ROW EXECUTE FUNCTION "general_form_version_stays"();

-- 3. The version a company's line of a request began with, where the office has no form of its own.
-- One or the other, never both. Requests already open keep what they began with.
ALTER TABLE "RFQInsurer" ADD COLUMN "generalFormTemplateId" TEXT;
ALTER TABLE "RFQInsurer"
  ADD CONSTRAINT "RFQInsurer_generalFormTemplateId_fkey"
  FOREIGN KEY ("generalFormTemplateId") REFERENCES "InsurerFormTemplate"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RFQInsurer"
  ADD CONSTRAINT "RFQInsurer_begins_on_one_form"
  CHECK ("formTemplateId" IS NULL OR "generalFormTemplateId" IS NULL);
CREATE INDEX "RFQInsurer_generalFormTemplateId_idx" ON "RFQInsurer"("generalFormTemplateId");
