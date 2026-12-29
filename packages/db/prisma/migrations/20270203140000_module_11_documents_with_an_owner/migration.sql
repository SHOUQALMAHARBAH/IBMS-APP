-- MODULE 11 item 8 — a document that belongs to nothing.
--
-- A document belongs to a policy, to a customer, or to the record that names it in one of its own
-- «…DocumentId» columns. The columns are read from the catalogue and not listed here, so a table added
-- later is asked too. A newer version of a document belongs to whatever its first version belongs to.
CREATE FUNCTION "document_owner_queries"() RETURNS SETOF text
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT format('SELECT %I AS id FROM %I WHERE %I IS NOT NULL', a.attname, c.relname, a.attname)
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid AND c.relkind = 'r'
    JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
   WHERE a.attname ~ '[dD]ocumentId$' AND a.attnum > 0 AND NOT a.attisdropped
     AND c.relname NOT IN ('Document', 'DocumentContent')
   ORDER BY c.relname, a.attname
$$;

-- What nothing names, for the screen. The caller's own row security applies. A paper sent by itself is
-- given a day: the form it was chosen for may still be open.
CREATE FUNCTION "documents_without_an_owner"(p_org text)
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
        AND NOT EXISTS (SELECT 1 FROM (' || named || ') o WHERE o.id = d."id")'
    USING p_org;
END $$;

-- The guard. It looks at the end of the transaction, because a document and the record that names it are
-- written together and the document comes first. Four kinds are stored in a request of their own and named
-- by the save that follows — an employee's paper, the paper of a vacancy or of a data-protection officer,
-- a letter such as the proof that a licence renewal was filed, and a paper sent by itself before the act
-- that files it (module 7) — so they are let in here and shown on the screen for as long as nothing names them.
CREATE FUNCTION "Document_belongs_to_something"() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  q text;
  found_one boolean;
BEGIN
  IF NEW."policyId" IS NOT NULL OR NEW."customerId" IS NOT NULL OR NEW."previousVersionId" IS NOT NULL
     OR NEW."category" IN ('EMPLOYEE_FILE_PAPER', 'REGULATORY_RECORD_PAPER', 'CORRESPONDENCE', 'UNFILED_PAPER')
     OR NOT EXISTS (SELECT 1 FROM "Document" d WHERE d."id" = NEW."id"
                      AND d."policyId" IS NULL AND d."customerId" IS NULL) THEN
    RETURN NULL;
  END IF;
  FOR q IN SELECT * FROM "document_owner_queries"() LOOP
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM (' || q || ') o WHERE o.id = $1)' INTO found_one USING NEW."id";
    IF found_one THEN RETURN NULL; END IF;
  END LOOP;
  RAISE EXCEPTION 'Document_belongs_to_something: document % belongs to no policy, no customer and no record', NEW."id"
    USING ERRCODE = 'check_violation', CONSTRAINT = 'Document_belongs_to_something';
END $$;
CREATE CONSTRAINT TRIGGER "Document_belongs_to_something" AFTER INSERT ON "Document"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "Document_belongs_to_something"();
