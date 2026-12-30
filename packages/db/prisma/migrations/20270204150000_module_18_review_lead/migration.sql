-- MODULE 18, LEFT FROM MODULE 11 (OWNER DECISIONS 242/1 AND 242/3) — WHAT AN INDEPENDENT REVIEW FOUND
-- IN THE ERASURE OF A LEAD AND IN THE OFFICE'S OWN COPY. FOUR THINGS, EACH AT ITS ROOT:
--
--   S5  an erased lead stayed in the copies of the office's data taken before his erasure: a copy
--       holds its leads, their stages and their prospect files. Writing over a lead empties every
--       copy's files now, as writing over a customer always did.
--   S6  the LEAD case wrote «0 rows of the old trail still say his name» without counting. It counts,
--       as the CUSTOMER case does, over the lead himself, his prospect files and his consents.
--   S8  a lead could become a customer while he was being erased, or after: only his own row was
--       held, and «became a customer» was a plain read. His prospect files are held before the
--       standing is read, and the database refuses a customer made from the file of an erased lead.
--   N4  the last day of an office's copy — the only thing the OFFICE_COPY case reads — could be
--       rewritten by the api's role. The product writes it once, when the copy is asked for, and
--       never extends it; the trigger refuses any later change.
--
-- No table and no column changes: functions and one trigger only. The CUSTOMER, MEDICAL_REPORT,
-- CO_BROKERAGE_PAPER and OFFICE_COPY cases of "erase_under_rule" are word for word what they were.

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- N4 — WHAT THE TRIGGER ON AN OFFICE'S COPY REALLY GUARDS
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Two columns, and no other:
--   "fileDeletedAt"   a copy is not born deleted, and only the erasure writes the day its file went
--   "availableUntil"  written once, when the copy is asked for (the office's own number of days from
--                     the office's day), never moved afterwards in either direction — nothing in the
--                     product extends or shortens a copy — and never born already past
-- Everything else on the row (the reason, who asked, what the copy holds, when it finished or
-- stopped) is NOT guarded here.
CREATE OR REPLACE FUNCTION "OfficeDataExport_file_deletion_is_the_erasures"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."fileDeletedAt" IS NOT NULL THEN
      RAISE EXCEPTION 'OfficeDataExport: a copy is not born deleted' USING ERRCODE = 'restrict_violation';
    END IF;
    IF NEW."availableUntil" < "today_in_jordan"() THEN
      RAISE EXCEPTION 'OfficeDataExport: a copy is not born past its last day' USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW."fileDeletedAt" IS DISTINCT FROM OLD."fileDeletedAt" AND NOT "erasure_is_running"('OfficeDataExport', OLD."id") THEN
    RAISE EXCEPTION 'OfficeDataExport %: only the erasure says that the file was deleted', OLD."id" USING ERRCODE = 'restrict_violation';
  END IF;
  IF NEW."availableUntil" IS DISTINCT FROM OLD."availableUntil" THEN
    RAISE EXCEPTION 'OfficeDataExport %: the last day of a copy is written once, when it is asked for', OLD."id" USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- S8 — NO CUSTOMER IS MADE FROM THE FILE OF AN ERASED LEAD
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- The prospect file is held first: an erasure that is running holds it too (see the LEAD case below),
-- so this waits for it and then reads what it left. The api reads the same thing before it writes and
-- answers by a named refusal; this is what stands when the two happen at once.
CREATE FUNCTION "Customer_is_not_made_from_an_erased_lead"() RETURNS trigger AS $$
BEGIN
  IF NEW."prospectId" IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW."prospectId" IS NOT DISTINCT FROM OLD."prospectId" THEN RETURN NEW; END IF;
  PERFORM 1 FROM "Prospect" p WHERE p."id" = NEW."prospectId" FOR KEY SHARE;
  IF EXISTS (SELECT 1 FROM "Prospect" p JOIN "Lead" l ON l."id" = p."leadId"
              WHERE p."id" = NEW."prospectId" AND l."identityErasedAt" IS NOT NULL) THEN
    RAISE EXCEPTION 'Customer: the lead of prospect file % was erased and no customer is made from it', NEW."prospectId"
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp;
CREATE TRIGGER "Customer_is_not_made_from_an_erased_lead" BEFORE INSERT OR UPDATE OF "prospectId" ON "Customer"
  FOR EACH ROW EXECUTE FUNCTION "Customer_is_not_made_from_an_erased_lead"();

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- S5 — WRITING OVER A LEAD EMPTIES THE OFFICE'S COPIES TOO
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Everything that carries one lead: himself, his prospect file, the consents taken from him and the
-- papers signed with them, every copy of the office's data, and whatever names any of these by id.
-- Owner-only.
CREATE OR REPLACE FUNCTION "erasure_private"."overwrite_lead"(p_org text, p_lead text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  ids jsonb;
  every_id text[];
  docs text[];
  summary jsonb := '{}';
  t text;
  n integer;
BEGIN
  ids := jsonb_build_object(
    'Prospect', COALESCE((SELECT jsonb_agg(p."id") FROM "Prospect" p WHERE p."leadId" = p_lead), '[]'),
    'ConsentRecord', COALESCE((SELECT jsonb_agg(c."id") FROM "ConsentRecord" c WHERE c."leadId" = p_lead), '[]'));
  SELECT array_agg(DISTINCT x) INTO docs FROM (
    SELECT c."signedPaperDocumentId" AS x FROM "ConsentRecord" c WHERE c."leadId" = p_lead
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

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- S6 AND S8 — THE ONE DOOR, ITS LEAD CASE ALONE
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--   CUSTOMER           p_id is the DisposalBatchItem that names him
--   MEDICAL_REPORT     p_id is the ReplacedMedicalReport
--   CO_BROKERAGE_PAPER p_id is the CoBrokeragePaper
--   LEAD               p_id is the DisposalBatchItem that names him (owner decision 242/1)
--   OFFICE_COPY        p_id is the OfficeDataExport whose period ended (owner decision 242/3)
CREATE OR REPLACE FUNCTION "erase_under_rule"(p_case text, p_id text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  org text := current_setting('app.current_org_id', true);
  item record;
  batch record;
  st record;
  paper record;
  done jsonb;
  old_rows integer;
  the_name text;
  his_ids text[];
BEGIN
  IF COALESCE(org, '') = '' THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
  -- An order of a court written while this runs waits, whomever it names, and one being written is
  -- waited for. One erasure at a time takes it, so that two never wait for each other.
  LOCK TABLE "LegalHold" IN SHARE ROW EXCLUSIVE MODE;

  IF p_case = 'CUSTOMER' THEN
    SELECT * INTO item FROM "DisposalBatchItem" i WHERE i."id" = p_id AND i."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    IF item."executedAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF item."cancelledAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'CANCELLED'); END IF;
    SELECT * INTO batch FROM "DisposalBatch" b WHERE b."id" = item."disposalBatchId" AND b."organizationId" = org FOR UPDATE;
    IF NOT FOUND OR batch."status" <> 'DPO_APPROVED' OR batch."managerApprovedAt" IS NULL OR batch."dpoApprovedByUserId" IS NULL
       OR batch."dpoApprovedAt" IS NULL THEN
      RETURN jsonb_build_object('refused', 'NOT_APPROVED');
    END IF;
    IF batch."dpoApprovedByUserId" = batch."nominatedByUserId" AND NOT EXISTS (
         SELECT 1 FROM "CombinedDutyAct" a
          WHERE a."id" = batch."combinedDutyActId" AND a."organizationId" = org
            AND a."entityId" = batch."id" AND a."constraintName" = 'DisposalBatch_maker_checker_distinct'
            AND a."actorUserId" = batch."dpoApprovedByUserId") THEN
      RETURN jsonb_build_object('refused', 'SAME_PERSON');
    END IF;
    -- A line that names a lead is the LEAD case's, and is answered here as a line that is not there.
    IF item."customerId" IS NULL THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    PERFORM 1 FROM "Customer" c WHERE c."id" = item."customerId" AND c."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    SELECT * INTO st FROM "customer_erasure_standing"(org, item."customerId");
    IF st."standing" = 'NOT_FOUND' THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF st."standing" <> 'DUE' THEN RETURN jsonb_build_object('refused', st."standing"); END IF;
    IF batch."dpoApprovedAt" + make_interval(days => "erasure_private"."days"(org, 'SLA-ERASURE-CANCELLATION-WINDOW', 7))
       > (now() AT TIME ZONE 'UTC') THEN
      RETURN jsonb_build_object('refused', 'WAITING_PERIOD');
    END IF;

    SELECT "legalName" INTO the_name FROM "Customer" WHERE "id" = item."customerId";
    done := "erasure_private"."overwrite_customer"(org, item."customerId");
    -- Rows of the old trail that still say his name. Counted, never listed: they are not touched.
    SELECT count(*) INTO old_rows FROM "AuditLogEntry" a
     WHERE a."organizationId" = org
       AND a."entityId" IN (SELECT jsonb_array_elements_text(done -> 'ids'))
       AND position(the_name IN COALESCE(a."beforeValue"::text, '') || COALESCE(a."afterValue"::text, '')) > 0;
    INSERT INTO "erasure_private"."ticket" VALUES (txid_current(), 'DisposalBatchItem', item."id") ON CONFLICT DO NOTHING;
    UPDATE "DisposalBatchItem"
       SET "executedAt" = (now() AT TIME ZONE 'UTC'), "executedSummary" = done -> 'summary', "oldAuditRowsRemaining" = old_rows
     WHERE "id" = item."id";
    PERFORM "erasure_private"."remember"(org, 'CUSTOMER', item."customerId");
    DELETE FROM "erasure_private"."ticket" WHERE "txid" = txid_current();
    RETURN jsonb_build_object('erased', true, 'customerId', item."customerId", 'summary', done -> 'summary');

  ELSIF p_case = 'MEDICAL_REPORT' THEN
    SELECT * INTO paper FROM "ReplacedMedicalReport" r WHERE r."id" = p_id AND r."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    IF paper."deletedAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF EXISTS (SELECT 1 FROM "CustomerDisability" d WHERE d."reportDocumentId" = paper."documentId") THEN
      RETURN jsonb_build_object('refused', 'IN_FORCE');
    END IF;
    IF "customer_is_under_hold"(org, paper."customerId") THEN
      RETURN jsonb_build_object('refused', 'COURT_HOLD');
    END IF;
    IF paper."replacedAt" + make_interval(days => "erasure_private"."days"(org, 'SLA-REPLACED-MEDICAL-REPORT', 7))
       > (now() AT TIME ZONE 'UTC') THEN
      RETURN jsonb_build_object('refused', 'NOT_DUE');
    END IF;
    PERFORM "erasure_private"."empty_files"(ARRAY[paper."documentId"]);
    PERFORM "erasure_private"."overwrite"('Document', ARRAY[paper."documentId"]);
    INSERT INTO "erasure_private"."ticket" VALUES (txid_current(), 'ReplacedMedicalReport', paper."id") ON CONFLICT DO NOTHING;
    UPDATE "ReplacedMedicalReport" SET "deletedAt" = (now() AT TIME ZONE 'UTC') WHERE "id" = paper."id";
    PERFORM "erasure_private"."remember"(org, 'MEDICAL_REPORT', paper."documentId");
    DELETE FROM "erasure_private"."ticket" WHERE "txid" = txid_current();
    RETURN jsonb_build_object('erased', true, 'documentId', paper."documentId");

  ELSIF p_case = 'CO_BROKERAGE_PAPER' THEN
    SELECT * INTO paper FROM "CoBrokeragePaper" r WHERE r."id" = p_id AND r."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    IF paper."deletedAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF "co_brokerage_paper_is_attached"(paper."documentId") THEN
      RETURN jsonb_build_object('refused', 'ATTACHED');
    END IF;
    IF "customer_is_under_hold"(org, paper."customerId") THEN
      RETURN jsonb_build_object('refused', 'COURT_HOLD');
    END IF;
    IF paper."uploadedAt" + make_interval(days => "erasure_private"."days"(org, 'SLA-UNATTACHED-PAPER', 7))
       > (now() AT TIME ZONE 'UTC') THEN
      RETURN jsonb_build_object('refused', 'NOT_DUE');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM "RecordDeletionNotice" n WHERE n."coBrokeragePaperId" = paper."id") THEN
      RETURN jsonb_build_object('refused', 'NO_NOTICE');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM "RecordDeletionNotice" n WHERE n."coBrokeragePaperId" = paper."id"
                    AND n."writtenAt" + make_interval(days => "erasure_private"."days"(org, 'SLA-DELETION-NOTICE-LEAD', 2))
                        <= (now() AT TIME ZONE 'UTC')) THEN
      RETURN jsonb_build_object('refused', 'NOTICE_TOO_RECENT');
    END IF;
    PERFORM "erasure_private"."empty_files"(ARRAY[paper."documentId"]);
    PERFORM "erasure_private"."overwrite"('Document', ARRAY[paper."documentId"]);
    INSERT INTO "erasure_private"."ticket" VALUES (txid_current(), 'CoBrokeragePaper', paper."id") ON CONFLICT DO NOTHING;
    UPDATE "CoBrokeragePaper" SET "deletedAt" = (now() AT TIME ZONE 'UTC') WHERE "id" = paper."id";
    PERFORM "erasure_private"."remember"(org, 'CO_BROKERAGE_PAPER', paper."documentId");
    DELETE FROM "erasure_private"."ticket" WHERE "txid" = txid_current();
    RETURN jsonb_build_object('erased', true, 'documentId', paper."documentId");

  ELSIF p_case = 'LEAD' THEN
    -- Owner decision 242/1. The same line of the same batch, the same two people, the same seven days,
    -- and the same count of what the old trail still says of him.
    SELECT * INTO item FROM "DisposalBatchItem" i WHERE i."id" = p_id AND i."organizationId" = org FOR UPDATE;
    IF NOT FOUND OR item."leadId" IS NULL THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    IF item."executedAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF item."cancelledAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'CANCELLED'); END IF;
    SELECT * INTO batch FROM "DisposalBatch" b WHERE b."id" = item."disposalBatchId" AND b."organizationId" = org FOR UPDATE;
    IF NOT FOUND OR batch."status" <> 'DPO_APPROVED' OR batch."managerApprovedAt" IS NULL OR batch."dpoApprovedByUserId" IS NULL
       OR batch."dpoApprovedAt" IS NULL THEN
      RETURN jsonb_build_object('refused', 'NOT_APPROVED');
    END IF;
    IF batch."dpoApprovedByUserId" = batch."nominatedByUserId" AND NOT EXISTS (
         SELECT 1 FROM "CombinedDutyAct" a
          WHERE a."id" = batch."combinedDutyActId" AND a."organizationId" = org
            AND a."entityId" = batch."id" AND a."constraintName" = 'DisposalBatch_maker_checker_distinct'
            AND a."actorUserId" = batch."dpoApprovedByUserId") THEN
      RETURN jsonb_build_object('refused', 'SAME_PERSON');
    END IF;
    PERFORM 1 FROM "Lead" l WHERE l."id" = item."leadId" AND l."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    -- His prospect files are held BEFORE the standing is read. A customer being made from one of
    -- them takes a key lock on the file, so it either is committed first, and the standing read
    -- after this line says BECAME_CUSTOMER, or waits here until the erasure is over and is then
    -- refused by "Customer_is_not_made_from_an_erased_lead".
    PERFORM 1 FROM "Prospect" p WHERE p."leadId" = item."leadId" ORDER BY p."id" FOR UPDATE;
    SELECT * INTO st FROM "lead_erasure_standing"(org, item."leadId");
    IF st."standing" = 'NOT_FOUND' THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF st."standing" <> 'DUE' THEN RETURN jsonb_build_object('refused', st."standing"); END IF;
    IF batch."dpoApprovedAt" + make_interval(days => "erasure_private"."days"(org, 'SLA-ERASURE-CANCELLATION-WINDOW', 7))
       > (now() AT TIME ZONE 'UTC') THEN
      RETURN jsonb_build_object('refused', 'WAITING_PERIOD');
    END IF;

    -- Read before anything is written over: his name, and the records that are his own.
    SELECT "fullName" INTO the_name FROM "Lead" WHERE "id" = item."leadId";
    SELECT array_agg(x) INTO his_ids FROM (
      SELECT item."leadId" AS x
      UNION SELECT p."id" FROM "Prospect" p WHERE p."leadId" = item."leadId"
      UNION SELECT c."id" FROM "ConsentRecord" c WHERE c."leadId" = item."leadId") u;
    done := "erasure_private"."overwrite_lead"(org, item."leadId");
    -- Rows of the old trail that still say his name. Counted, never listed: they are not touched.
    SELECT count(*) INTO old_rows FROM "AuditLogEntry" a
     WHERE a."organizationId" = org
       AND a."entityId" = ANY (his_ids)
       AND COALESCE(the_name, '') <> ''
       AND position(the_name IN COALESCE(a."beforeValue"::text, '') || COALESCE(a."afterValue"::text, '')) > 0;
    INSERT INTO "erasure_private"."ticket" VALUES (txid_current(), 'DisposalBatchItem', item."id") ON CONFLICT DO NOTHING;
    UPDATE "DisposalBatchItem"
       SET "executedAt" = (now() AT TIME ZONE 'UTC'), "executedSummary" = done -> 'summary', "oldAuditRowsRemaining" = old_rows
     WHERE "id" = item."id";
    PERFORM "erasure_private"."remember"(org, 'LEAD', item."leadId");
    DELETE FROM "erasure_private"."ticket" WHERE "txid" = txid_current();
    RETURN jsonb_build_object('erased', true, 'leadId', item."leadId", 'summary', done -> 'summary');

  ELSIF p_case = 'OFFICE_COPY' THEN
    -- Owner decision 242/3. p_id is the OfficeDataExport. Its file goes the night its period ends;
    -- the row stays and says the copy was taken and deleted. Nothing is approved and nothing waits:
    -- the office chose the period itself when it asked for the copy.
    SELECT * INTO paper FROM "OfficeDataExport" x WHERE x."id" = p_id AND x."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    IF paper."fileDeletedAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF paper."availableUntil" >= "today_in_jordan"() THEN RETURN jsonb_build_object('refused', 'NOT_DUE'); END IF;
    PERFORM "erasure_private"."empty_files"(ARRAY(SELECT p."documentId" FROM "OfficeDataExportPart" p WHERE p."exportId" = paper."id"));
    INSERT INTO "erasure_private"."ticket" VALUES (txid_current(), 'OfficeDataExport', paper."id") ON CONFLICT DO NOTHING;
    UPDATE "OfficeDataExport" SET "fileDeletedAt" = (now() AT TIME ZONE 'UTC') WHERE "id" = paper."id";
    DELETE FROM "erasure_private"."ticket" WHERE "txid" = txid_current();
    RETURN jsonb_build_object('erased', true, 'exportId', paper."id");
  END IF;
  RETURN jsonb_build_object('refused', 'UNKNOWN_CASE');
END $$;

-- The api's role holds nothing inside the schema, whatever the default grants say.
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA "erasure_private" FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ibms_app') THEN
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA "erasure_private" FROM "ibms_app";
  END IF;
END $$;
