-- MODULE 18, OWNER DECISION 242/1 — NOTHING NEW IS WRITTEN ABOUT A LEAD WHOSE IDENTITY WAS ERASED.
--
-- The service reads the lead and then writes the record about him. Between the two the erasure can
-- commit: a foreign key asks only that his row exists, and it does, so a prospect file with his name
-- and his address, or a consent of his, would be written after he was erased and stay for good.
-- The key lock waits for an erasure that is running; the read after it sees what it did.
CREATE FUNCTION "Lead_erased_gets_no_new_record"() RETURNS trigger AS $$
BEGIN
  IF NEW."leadId" IS NULL THEN RETURN NEW; END IF;
  PERFORM 1 FROM "Lead" l WHERE l."id" = NEW."leadId" FOR KEY SHARE;
  IF EXISTS (SELECT 1 FROM "Lead" l WHERE l."id" = NEW."leadId" AND l."identityErasedAt" IS NOT NULL) THEN
    RAISE EXCEPTION '%: the lead % was erased and nothing new is written about him', TG_TABLE_NAME, NEW."leadId"
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp;

CREATE TRIGGER "Prospect_is_not_about_an_erased_lead" BEFORE INSERT ON "Prospect"
  FOR EACH ROW EXECUTE FUNCTION "Lead_erased_gets_no_new_record"();
CREATE TRIGGER "ConsentRecord_is_not_about_an_erased_lead" BEFORE INSERT ON "ConsentRecord"
  FOR EACH ROW EXECUTE FUNCTION "Lead_erased_gets_no_new_record"();
CREATE TRIGGER "LeadStageTransition_is_not_about_an_erased_lead" BEFORE INSERT ON "LeadStageTransition"
  FOR EACH ROW EXECUTE FUNCTION "Lead_erased_gets_no_new_record"();
