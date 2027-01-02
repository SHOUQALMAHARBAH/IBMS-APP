-- CLOSING STAGE 1, AFTER ITS REVIEW — WHAT A LEAD'S OWN CONSENT PAPERS HOLD GOES WITH HIM.
--
-- A consent taken from a lead names no customer, so the office's paper filled on it names none either
-- and was reached by nobody: what was typed in it and its signed copy outlived the erasure of the lead,
-- and of the customer that lead became. Three things, and no table and no column changes:
--   1  the paper of a consent is reached through the consent, in both erasures
--   2  a note on a sampled share goes with the customer whose data was shared
--   3  nothing is written on the paper of a consent whose lead was erased

-- The forms of his consents come before their answers.
UPDATE "erasure_private"."reach" SET "step" = 176 WHERE "step" = 175 AND "tbl" = 'PrivacySampleItem';
UPDATE "erasure_private"."reach" SET "step" = 175 WHERE "step" = 174 AND "tbl" = 'FilledFormAnswer';
INSERT INTO "erasure_private"."reach" ("step", "tbl", "fk", "parent") VALUES
  (174, 'FilledForm', 'consentRecordId', 'ConsentRecord'),
  (177, 'DataTransferRecord', 'customerId', 'Customer'),
  (178, 'PrivacySampleItem', 'dataTransferRecordId', 'DataTransferRecord');

-- Files named by a form of his. Put into whatever text the function has today: other migrations wrote
-- sentences into it, and nothing of them is retyped here.
DO $$
DECLARE
  body text := pg_get_functiondef('"erasure_private"."overwrite_customer"(text,text)'::regprocedure);
  here text := 'UNION SELECT "documentId" FROM "OfficeDataExportPart" WHERE "organizationId" = p_org';
BEGIN
  IF (length(body) - length(replace(body, here, ''))) <> length(here) THEN
    RAISE EXCEPTION 'closing 1: overwrite_customer does not hold once: %', here;
  END IF;
  EXECUTE replace(body, here, here
    || E'\n    UNION SELECT "signedDocumentId" FROM "FilledForm" WHERE "id" IN (SELECT jsonb_array_elements_text(COALESCE(ids -> ''FilledForm'', ''[]'')))'
    || E'\n    UNION SELECT "documentId" FROM "FilledFormAnswer" WHERE "id" IN (SELECT jsonb_array_elements_text(COALESCE(ids -> ''FilledFormAnswer'', ''[]'')))');
END $$;

-- Everything that carries one lead: himself, his prospect file, the consents taken from him, the
-- papers filled and signed with them, every copy of the office's data, and whatever names any of
-- these by id. Owner-only.
CREATE OR REPLACE FUNCTION "erasure_private"."overwrite_lead"(p_org text, p_lead text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  ids jsonb;
  every_id text[];
  docs text[];
  forms text[];
  summary jsonb := '{}';
  t text;
  n integer;
BEGIN
  SELECT COALESCE(array_agg(f."id"), '{}') INTO forms
    FROM "FilledForm" f JOIN "ConsentRecord" c ON c."id" = f."consentRecordId" WHERE c."leadId" = p_lead;
  ids := jsonb_build_object(
    'Prospect', COALESCE((SELECT jsonb_agg(p."id") FROM "Prospect" p WHERE p."leadId" = p_lead), '[]'),
    'ConsentRecord', COALESCE((SELECT jsonb_agg(c."id") FROM "ConsentRecord" c WHERE c."leadId" = p_lead), '[]'),
    'FilledForm', to_jsonb(forms),
    'FilledFormAnswer', COALESCE((SELECT jsonb_agg(a."id") FROM "FilledFormAnswer" a WHERE a."filledFormId" = ANY (forms)), '[]'),
    'PrivacySampleItem', COALESCE((SELECT jsonb_agg(s."id") FROM "PrivacySampleItem" s WHERE s."filledFormId" = ANY (forms)), '[]'));
  SELECT array_agg(DISTINCT x) INTO docs FROM (
    SELECT c."signedPaperDocumentId" AS x FROM "ConsentRecord" c WHERE c."leadId" = p_lead
    UNION SELECT f."signedDocumentId" FROM "FilledForm" f WHERE f."id" = ANY (forms)
    UNION SELECT a."documentId" FROM "FilledFormAnswer" a WHERE a."filledFormId" = ANY (forms)
    -- A copy of the whole office's data holds him too (its leads, their stages and their prospect
    -- files are in it), so a copy taken before today goes with him, as it goes with a customer.
    UNION SELECT "documentId" FROM "OfficeDataExportPart" WHERE "organizationId" = p_org
  ) u WHERE x IS NOT NULL;
  ids := ids || jsonb_build_object('Document', to_jsonb(COALESCE(docs, '{}')));
  SELECT array_agg(DISTINCT v) INTO every_id
    FROM (SELECT p_lead AS v UNION SELECT jsonb_array_elements_text(e.value) FROM jsonb_each(ids) e) u;
  ids := ids
    || jsonb_build_object('OwnerTransfer', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "OwnerTransfer" WHERE "recordId" = ANY (every_id)))
    || jsonb_build_object('CombinedDutyAct', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "CombinedDutyAct" WHERE "entityId" = ANY (every_id)))
    || jsonb_build_object('DeclaredAct', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "DeclaredAct" WHERE "entityId" = ANY (every_id)))
    || jsonb_build_object('SlaTimer', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "SlaTimer" WHERE "entityId" = ANY (every_id)))
    || jsonb_build_object('RecordHistoryText', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "RecordHistoryText"
                                                 WHERE "entityId" = ANY (every_id) OR "aboutIds" && every_id));
  FOR t IN SELECT k FROM jsonb_object_keys(ids) k ORDER BY 1 LOOP
    n := "erasure_private"."overwrite"(t, ARRAY(SELECT jsonb_array_elements_text(ids -> t)));
    IF n > 0 THEN summary := summary || jsonb_build_object(t, n); END IF;
  END LOOP;
  n := "erasure_private"."empty_files"(COALESCE(docs, '{}'));
  summary := summary || jsonb_build_object('files', n);
  PERFORM "erasure_private"."overwrite"('Lead', ARRAY[p_lead]);
  UPDATE "Lead" SET "identityErasedAt" = (now() AT TIME ZONE 'UTC') WHERE "id" = p_lead;
  RETURN jsonb_build_object('summary', summary, 'ids', to_jsonb(every_id));
END $$;

-- The key lock waits for an erasure that is running; the read after it sees what it did.
CREATE FUNCTION "paper_of_an_erased_lead_is_closed"() RETURNS trigger AS $$
DECLARE
  consent text;
  lead text;
BEGIN
  IF TG_TABLE_NAME = 'FilledForm' THEN
    consent := to_jsonb(NEW) ->> 'consentRecordId';
  ELSE
    SELECT f."consentRecordId" INTO consent FROM "FilledForm" f WHERE f."id" = to_jsonb(NEW) ->> 'filledFormId';
  END IF;
  IF consent IS NULL THEN RETURN NEW; END IF;
  SELECT c."leadId" INTO lead FROM "ConsentRecord" c WHERE c."id" = consent;
  IF lead IS NULL THEN RETURN NEW; END IF;
  PERFORM 1 FROM "Lead" l WHERE l."id" = lead FOR KEY SHARE;
  IF EXISTS (SELECT 1 FROM "Lead" l WHERE l."id" = lead AND l."identityErasedAt" IS NOT NULL) THEN
    RAISE EXCEPTION '%: the lead % was erased and nothing new is written about him', TG_TABLE_NAME, lead
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp;
CREATE TRIGGER "FilledForm_is_not_about_an_erased_lead" BEFORE INSERT ON "FilledForm"
  FOR EACH ROW EXECUTE FUNCTION "paper_of_an_erased_lead_is_closed"();
CREATE TRIGGER "FilledFormAnswer_is_not_about_an_erased_lead" BEFORE INSERT ON "FilledFormAnswer"
  FOR EACH ROW EXECUTE FUNCTION "paper_of_an_erased_lead_is_closed"();

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA "erasure_private" FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ibms_app') THEN
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA "erasure_private" FROM "ibms_app";
  END IF;
END $$;
