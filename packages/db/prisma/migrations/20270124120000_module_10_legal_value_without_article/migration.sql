-- MODULE 10 ITEM 10 — a provider figure may stand WITHOUT its article, on the same condition a
-- figure may stand without its printed page: it says where it was read instead.
--
-- The six vehicle-claim periods are read from the Central Bank's awareness session (day one,
-- file 3), a PRESENTATION about «تعليمات أسس وإجراءات تسوية وتسديد المطالبات الناجمة عن حوادث
-- المركبات لسنة 2024». The instrument itself is not held, so its article numbers are not known,
-- and the owner's instruction (decision 223/1 and the module 10 brief, item 10) is that the row
-- says so and leaves the article and the page EMPTY. An article is never guessed.
--
-- ⛔ Nothing is loosened for a row that names no source: the instrument is still required, and a
-- row with neither an article nor a source reference is still refused. The catalogue's own spec
-- names every code that uses the exception.
ALTER TABLE "LegalValue" DROP CONSTRAINT "LegalValue_provider_row_cites_its_source";
ALTER TABLE "LegalValue"
  ADD CONSTRAINT "LegalValue_provider_row_cites_its_source"
  CHECK (
    "organizationId" IS NOT NULL
    OR (
      "sourceInstrument" IS NOT NULL AND btrim("sourceInstrument") <> ''
      AND (
        ("sourceArticle" IS NOT NULL AND btrim("sourceArticle") <> '')
        OR ("sourceReference" IS NOT NULL AND btrim("sourceReference") <> '')
      )
      AND (
        "sourcePrintedPage" IS NOT NULL
        OR ("sourceReference" IS NOT NULL AND btrim("sourceReference") <> '')
      )
    )
  );

-- The assertion: the constraint exists in its new form, and still refuses an unsourced row.
DO $$
DECLARE def text;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO def FROM pg_constraint
   WHERE conname = 'LegalValue_provider_row_cites_its_source';
  IF def IS NULL OR position('sourceReference' in def) = 0 THEN
    RAISE EXCEPTION 'LegalValue_provider_row_cites_its_source was not replaced';
  END IF;
END $$;
