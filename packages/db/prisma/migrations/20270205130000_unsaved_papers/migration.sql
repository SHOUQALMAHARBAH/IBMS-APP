-- OWNER DECISION 241/5 — A PAPER UPLOADED FOR A FORM AND NOT SAVED WITH IT.
--
-- «إن لم يحفظها خلال سبعة أيام تُحذف، ويصله تنبيه قبل الحذف بيومين، كما في القرار ٢٣٣.»
--
-- One row for each such paper says where it came from: who sent it, from which form of the app and in
-- which box. The deletion is a sixth case of the one function that may empty a file, and of the one
-- nightly sweep; there is no second way. A paper that was filed, that any record names, or that a kept
-- draft names is refused by the case itself.

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- THE ROW
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- ⛔ "paperId" is the Document's id, and it is neither a foreign key nor named «…documentId»: a column
-- of that name is read by "document_owner_queries"() as the paper's OWNER, and a foreign key to
-- "Document" is read by "co_brokerage_paper_is_attached" as a record the paper is attached to.
CREATE TABLE "UnsavedPaper" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "paperId" TEXT NOT NULL,
    "uploadedByUserId" TEXT NOT NULL,
    "formPath" TEXT,
    "boxName" TEXT,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "keptByDraftId" TEXT,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "UnsavedPaper_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "UnsavedPaper_paperId_key" ON "UnsavedPaper"("paperId");
CREATE INDEX "UnsavedPaper_organizationId_idx" ON "UnsavedPaper"("organizationId");
CREATE INDEX "UnsavedPaper_uploadedByUserId_idx" ON "UnsavedPaper"("uploadedByUserId");
CREATE INDEX "UnsavedPaper_keptByDraftId_idx" ON "UnsavedPaper"("keptByDraftId");
ALTER TABLE "UnsavedPaper" ADD CONSTRAINT "UnsavedPaper_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- A draft that goes, by whatever way a draft goes, stops naming its papers.
ALTER TABLE "UnsavedPaper" ADD CONSTRAINT "UnsavedPaper_keptByDraftId_fkey" FOREIGN KEY ("keptByDraftId") REFERENCES "CustomerOnboardingDraft"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The address is the app's own: a path, and nothing a person typed. The api checks its shape in full.
ALTER TABLE "UnsavedPaper" ADD CONSTRAINT "UnsavedPaper_formPath_is_in_app"
  CHECK ("formPath" IS NULL OR ("formPath" ~ '^/[A-Za-z0-9/?&=_-]*$' AND length("formPath") <= 400));
ALTER TABLE "UnsavedPaper" ADD CONSTRAINT "UnsavedPaper_boxName_is_a_name"
  CHECK ("boxName" IS NULL OR "boxName" ~ '^[A-Za-z][A-Za-z0-9_.-]{0,79}$');

ALTER TABLE "RecordDeletionNotice" ADD COLUMN "unsavedPaperId" TEXT;
CREATE UNIQUE INDEX "RecordDeletionNotice_unsavedPaperId_key" ON "RecordDeletionNotice"("unsavedPaperId");
-- A paper its uploader removes himself takes its notice with it: there is nothing left to be told about.
ALTER TABLE "RecordDeletionNotice" ADD CONSTRAINT "RecordDeletionNotice_unsavedPaperId_fkey" FOREIGN KEY ("unsavedPaperId") REFERENCES "UnsavedPaper"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RecordDeletionNotice" DROP CONSTRAINT "RecordDeletionNotice_names_one_record";
ALTER TABLE "RecordDeletionNotice" ADD CONSTRAINT "RecordDeletionNotice_names_one_record"
  CHECK (("kind" = 'CO_BROKERAGE_PAPER' AND "coBrokeragePaperId" IS NOT NULL AND "importIssueId" IS NULL AND "unsavedPaperId" IS NULL)
      OR ("kind" = 'IMPORT_ROW' AND "importIssueId" IS NOT NULL AND "coBrokeragePaperId" IS NULL AND "unsavedPaperId" IS NULL)
      OR ("kind" = 'UNSAVED_PAPER' AND "unsavedPaperId" IS NOT NULL AND "coBrokeragePaperId" IS NULL AND "importIssueId" IS NULL));
ALTER TABLE "ErasedRecord" DROP CONSTRAINT "ErasedRecord_kind_known";
ALTER TABLE "ErasedRecord" ADD CONSTRAINT "ErasedRecord_kind_known"
  CHECK ("kind" IN ('CUSTOMER', 'MEDICAL_REPORT', 'CO_BROKERAGE_PAPER', 'LEAD', 'UNSAVED_PAPER'));

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- TENANT ISOLATION
-- ─────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE "UnsavedPaper" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "UnsavedPaper" FORCE ROW LEVEL SECURITY;
CREATE POLICY "UnsavedPaper_tenant_isolation" ON "UnsavedPaper"
  USING ("organizationId" = current_setting('app.current_org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- WHAT IS TRUE OF THESE ROWS WHOEVER WRITES THEM
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- The seven days are measured from the database's own moment, which no caller moves.
CREATE TRIGGER "UnsavedPaper_stamp" BEFORE INSERT OR UPDATE ON "UnsavedPaper"
  FOR EACH ROW EXECUTE FUNCTION "module11_stamp_is_the_databases_own"('uploadedAt');

-- Only the erasure says «deleted»; a row it wrote on stays; and nothing else of a row moves but
-- whether a kept draft names it. A row is removed with its paper: when the paper is filed, or when
-- its uploader takes it back.
CREATE FUNCTION "UnsavedPaper_guard"() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."deletedAt" IS NOT NULL THEN
      RAISE EXCEPTION 'UnsavedPaper %: a paper the rule deleted stays on the record', OLD."id" USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW."deletedAt" IS NOT NULL THEN
      RAISE EXCEPTION 'UnsavedPaper: a paper is not born deleted' USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF "erasure_is_running"('UnsavedPaper', OLD."id") THEN RETURN NEW; END IF;
  IF (to_jsonb(NEW) - 'keptByDraftId') IS DISTINCT FROM (to_jsonb(OLD) - 'keptByDraftId') THEN
    RAISE EXCEPTION 'UnsavedPaper %: only whether a kept draft names it may change', OLD."id" USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "UnsavedPaper_guard" BEFORE INSERT OR UPDATE OR DELETE ON "UnsavedPaper"
  FOR EACH ROW EXECUTE FUNCTION "UnsavedPaper_guard"();

-- A paper the rule emptied is filed by nobody afterwards: its row still says UNFILED_PAPER, and an act
-- that named it would put an empty file on a customer or a policy.
CREATE FUNCTION "Document_deleted_paper_is_not_filed"() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF OLD."category" = 'UNFILED_PAPER' AND NEW."category" <> 'UNFILED_PAPER'
     AND EXISTS (SELECT 1 FROM "UnsavedPaper" u WHERE u."paperId" = OLD."id" AND u."deletedAt" IS NOT NULL) THEN
    RAISE EXCEPTION 'Document %: this paper was deleted for having stayed unsaved, and is not filed', OLD."id"
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Document_deleted_paper_is_not_filed" BEFORE UPDATE ON "Document"
  FOR EACH ROW EXECUTE FUNCTION "Document_deleted_paper_is_not_filed"();

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- WHAT THE CASE ASKS
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- «A paper any record names is never touched.» Every foreign key to a document, the loose paper of a
-- co-brokerage case, and every «…DocumentId» column, read from the catalogue so that a table added
-- later is asked too.
CREATE FUNCTION "unsaved_paper_is_named"(p_document text) RETURNS boolean
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  q text;
  hit boolean;
BEGIN
  IF "co_brokerage_paper_is_attached"(p_document) THEN RETURN true; END IF;
  FOR q IN SELECT * FROM "document_owner_queries"() LOOP
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM (' || q || ') o WHERE o.id = $1)' INTO hit USING p_document;
    IF hit THEN RETURN true; END IF;
  END LOOP;
  RETURN false;
END $$;

-- Nobody knows yet whose paper this is: it has no customer until it is saved. So while an order of a
-- court stands in the office that could cover a customer's paper — on a person, on a kind of record a
-- customer has, or on nobody by name — no unsaved paper is deleted. An order on a kind that holds no
-- customer's paper (the audit trail, bank statements, agreements with insurers, training) stops none.
CREATE FUNCTION "unsaved_papers_are_under_hold"(p_org text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM "LegalHold" h
      LEFT JOIN "RetentionScheduleItem" s ON s."id" = h."retentionScheduleItemId"
     WHERE h."organizationId" = p_org AND h."releasedAt" IS NULL
       AND (h."customerId" IS NOT NULL OR h."insuredPersonId" IS NOT NULL
            OR "hold_covers"(s."recordCategory") <> 'NOBODY'))
$$;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- THE ONE DOOR, WITH ITS SIXTH CASE
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- The five cases before it are word for word what 20270204150000_module_18_review_lead left.
--   UNSAVED_PAPER     p_id is the UnsavedPaper
CREATE OR REPLACE FUNCTION "erase_under_rule"(p_case text, p_id text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  org text := current_setting('app.current_org_id', true);
  item record;
  batch record;
  st record;
  paper record;
  doc record;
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

  ELSIF p_case = 'UNSAVED_PAPER' THEN
    SELECT * INTO paper FROM "UnsavedPaper" r WHERE r."id" = p_id AND r."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    IF paper."deletedAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    -- Locked: an act that files this paper at this moment either went first, or waits and is refused.
    SELECT d."category"::text AS "category", d."policyId", d."customerId" INTO doc
      FROM "Document" d WHERE d."id" = paper."paperId" AND d."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    -- Filed, named by a record, or named by a kept draft: never touched.
    IF doc."category" <> 'UNFILED_PAPER' OR doc."policyId" IS NOT NULL OR doc."customerId" IS NOT NULL
       OR paper."keptByDraftId" IS NOT NULL OR "unsaved_paper_is_named"(paper."paperId") THEN
      RETURN jsonb_build_object('refused', 'ATTACHED');
    END IF;
    IF "unsaved_papers_are_under_hold"(org) THEN
      RETURN jsonb_build_object('refused', 'COURT_HOLD');
    END IF;
    IF paper."uploadedAt" + make_interval(days => "erasure_private"."days"(org, 'SLA-UNSAVED-PAPER', 7))
       > (now() AT TIME ZONE 'UTC') THEN
      RETURN jsonb_build_object('refused', 'NOT_DUE');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM "RecordDeletionNotice" n WHERE n."unsavedPaperId" = paper."id") THEN
      RETURN jsonb_build_object('refused', 'NO_NOTICE');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM "RecordDeletionNotice" n WHERE n."unsavedPaperId" = paper."id"
                    AND n."writtenAt" + make_interval(days => "erasure_private"."days"(org, 'SLA-DELETION-NOTICE-LEAD', 2))
                        <= (now() AT TIME ZONE 'UTC')) THEN
      RETURN jsonb_build_object('refused', 'NOTICE_TOO_RECENT');
    END IF;
    PERFORM "erasure_private"."empty_files"(ARRAY[paper."paperId"]);
    PERFORM "erasure_private"."overwrite"('Document', ARRAY[paper."paperId"]);
    INSERT INTO "erasure_private"."ticket" VALUES (txid_current(), 'UnsavedPaper', paper."id") ON CONFLICT DO NOTHING;
    UPDATE "UnsavedPaper" SET "deletedAt" = (now() AT TIME ZONE 'UTC') WHERE "id" = paper."id";
    PERFORM "erasure_private"."remember"(org, 'UNSAVED_PAPER', paper."paperId");
    DELETE FROM "erasure_private"."ticket" WHERE "txid" = txid_current();
    RETURN jsonb_build_object('erased', true, 'documentId', paper."paperId");
  END IF;
  RETURN jsonb_build_object('refused', 'UNKNOWN_CASE');
END $$;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- «مستندات بلا سجل»
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- A paper this rule emptied has nothing left to show and nobody left to file it, so it leaves the list.
-- Everything else of the function is what it was.
CREATE OR REPLACE FUNCTION "documents_without_an_owner"(p_org text)
RETURNS TABLE ("documentId" text)
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  named text;
BEGIN
  SELECT string_agg(q, ' UNION ALL ') INTO named FROM "document_owner_queries"() q;
  RETURN QUERY EXECUTE
    'SELECT d."id" FROM "Document" d
      WHERE d."organizationId" = $1 AND d."policyId" IS NULL AND d."customerId" IS NULL
        AND d."previousVersionId" IS NULL
        AND NOT (d."category" = ''UNFILED_PAPER'' AND d."createdAt" > (now() AT TIME ZONE ''UTC'') - interval ''1 day'')
        AND NOT EXISTS (SELECT 1 FROM "UnsavedPaper" u WHERE u."paperId" = d."id" AND u."deletedAt" IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM (' || named || ') o WHERE o.id = d."id")'
    USING p_org;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- THE SEVEN DAYS, FOR EVERY EXISTING OFFICE. A new office gets the same at registration.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
INSERT INTO "SlaPolicy"
  ("id", "organizationId", "policyCode", "policyName", "processType", "description",
   "durationValue", "durationUnit", "calendarOwner", "calendarType", "timezone",
   "sourceType", "status", "createdByUserId", "createdAt", "updatedAt", "effectiveFrom")
SELECT gen_random_uuid()::text, o."id", v.code, v.name, v.process, v.descr, v.days,
       v.unit::"SlaDurationUnit", v.owner::"SlaCalendarOwner", v.cal::"SlaCalendarType", v.tz,
       v.src::"SlaSourceType", 'ACTIVE', 'migration:20270205130000', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM "Organization" o
 CROSS JOIN (VALUES
  ('SLA-UNSAVED-PAPER', 'A paper uploaded for a form and not saved with it', 'unsaved_paper', 'After how many days a paper that was uploaded for a form and never saved with it is deleted. An office default (owner decision 241/5), never fewer than seven.', 7, 'CALENDAR_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY')
 ) AS v (code, name, process, descr, days, unit, owner, cal, tz, src)
 WHERE o."type" = 'BROKERAGE_OFFICE'
   AND o."id" <> '00000000-0000-0000-0000-000000000001'
   AND NOT EXISTS (
     SELECT 1 FROM "SlaPolicy" p
      WHERE p."organizationId" = o."id" AND (p."processType" = v.process OR p."policyCode" = v.code)
   );
