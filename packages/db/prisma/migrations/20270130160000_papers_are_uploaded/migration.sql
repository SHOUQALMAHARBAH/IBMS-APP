-- WALK 3, PART 2, ROW 1 — a paper is uploaded, never described by a typed reference.
--
-- A file is stored first and named by its id in the act that files it (a customer who does not
-- exist until the wizard's last button, a policy being issued, a licence term). Between the two it
-- is UNFILED_PAPER: listed nowhere, readable by no route, and usable once by the person who sent it.
ALTER TYPE "DocumentCategory" ADD VALUE IF NOT EXISTS 'UNFILED_PAPER';

-- A stored file is never changed and never deleted. The one exception is a paper nobody filed:
-- somebody's identity card must not stay for good because an onboarding was abandoned.
CREATE OR REPLACE FUNCTION prevent_document_content_mutation() RETURNS trigger AS $fn$
BEGIN
  IF TG_OP = 'DELETE' AND EXISTS (
    SELECT 1 FROM "Document" d
     WHERE d.id = OLD."documentId" AND d.category::text = 'UNFILED_PAPER'
  ) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'DocumentContent rows are append-only — a stored certificate is read back exactly as it was issued, so % is not permitted by any permission (OWNER DECISION 142)', TG_OP;
END;
$fn$ LANGUAGE plpgsql;

-- And no filed document can be turned back into an unfiled one to pass through that exception.
CREATE FUNCTION refuse_unfiling_a_document() RETURNS trigger AS $fn$
BEGIN
  IF NEW.category::text = 'UNFILED_PAPER' AND OLD.category::text <> 'UNFILED_PAPER' THEN
    RAISE EXCEPTION 'A filed document cannot become an unfiled paper again (%).', OLD.id;
  END IF;
  RETURN NEW;
END;
$fn$ LANGUAGE plpgsql;

CREATE TRIGGER document_never_unfiled
  BEFORE UPDATE OF category ON "Document"
  FOR EACH ROW EXECUTE FUNCTION refuse_unfiling_a_document();
