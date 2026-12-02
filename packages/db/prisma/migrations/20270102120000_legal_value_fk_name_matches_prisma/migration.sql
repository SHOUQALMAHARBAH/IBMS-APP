-- THE CORRECTION FK TAKES THE NAME PRISMA WOULD HAVE GIVEN IT.
--
-- `20270102100000` created it by hand as `LegalValue_corrects_fkey`, named after the RELATION
-- field. Prisma names a foreign key after the SCALAR it is on — `<table>_<column>_fkey` — so for
-- `correctsLegalValueId` it expects `LegalValue_correctsLegalValueId_fkey`.
--
-- ## WHY A ONE-LINE RENAME IS WORTH ITS OWN MIGRATION
--
-- `db:divergence` named it, and its message says exactly why this direction is the one that bites:
--
--     the statement above is what the next `prisma migrate dev` will generate, so if it drops an
--     index or weakens a constraint, that is what gets committed
--
-- ⟶ So the cost of leaving it is not cosmetic. The next person to run `migrate dev` gets this
--   rename in their generated migration, mixed in with whatever they were actually doing — and a
--   reviewer reading that diff has to work out which half was intended. The gate exists to stop a
--   schema change arriving as somebody else's noise.
--
-- ⛔ AND THE EARLIER MIGRATION IS NOT EDITED. It records what was done to a database, and three
-- databases have already run it; rewriting it would make the file disagree with all three and
-- `db:checksums` would be right to refuse. The repair goes forward, which is this repository's
-- standing rule for a migration that has shipped.
--
-- ⚠️ `RENAME CONSTRAINT` carries the constraint's definition across unchanged — it is not a drop
-- and re-add — so nothing is unenforced for an instant, and no row is re-validated.

ALTER TABLE "LegalValue"
  RENAME CONSTRAINT "LegalValue_corrects_fkey" TO "LegalValue_correctsLegalValueId_fkey";

DO $$
DECLARE
  n INTEGER;
BEGIN
  -- The new name exists, is a FOREIGN KEY, and still points at this same table.
  SELECT count(*) INTO n
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_class f ON f.oid = c.confrelid
   WHERE c.conname = 'LegalValue_correctsLegalValueId_fkey'
     AND c.contype = 'f'
     AND t.relname = 'LegalValue'
     AND f.relname = 'LegalValue';
  IF n <> 1 THEN
    RAISE EXCEPTION 'the correction foreign key is not a self-referencing FK under its Prisma name';
  END IF;

  -- AND THE OLD NAME IS GONE, which is the half that makes this a rename rather than a second
  -- constraint doing the same job.
  SELECT count(*) INTO n FROM pg_constraint WHERE conname = 'LegalValue_corrects_fkey';
  IF n <> 0 THEN
    RAISE EXCEPTION 'the hand-named constraint survives the rename -- there are now two';
  END IF;

  -- ⚠️ AND `ON DELETE RESTRICT` SURVIVED. That is the property worth asserting rather than
  -- assuming: a rename that silently reset the referential action would leave a correction chain
  -- deletable, and `db:divergence` cannot see a referential action at all.
  SELECT count(*) INTO n FROM pg_constraint
   WHERE conname = 'LegalValue_correctsLegalValueId_fkey' AND confdeltype = 'r';
  IF n <> 1 THEN
    RAISE EXCEPTION 'the correction foreign key is no longer ON DELETE RESTRICT';
  END IF;

  RAISE NOTICE 'LegalValue correction FK renamed to its Prisma name, still self-referencing and still RESTRICT';
END $$;
