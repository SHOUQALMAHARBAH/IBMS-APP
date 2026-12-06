-- OWNER DECISION 151/3 (closure B item 12) — THE ARABIC NAME IS THE MANDATORY ONE, AND THE
-- ENGLISH ONE IS OPTIONAL, FOR AN OFFICE'S DEPARTMENTS AND BRANCHES.
--
-- «القسم وفرع المكتب: العربي إجباري والإنجليزي اختياري.»
--
-- MEASURED BEFORE WRITING THIS, on dev: 5 branches and 6 departments, and ZERO of either missing
-- an Arabic name. So this migration changes what may be TYPED NEXT and nothing that is stored.
--
-- ## THIS WIDENS. IT DOES NOT NARROW, AND THE OTHER HALF DELIBERATELY IS NOT HERE
--
-- `name` (English) loses NOT NULL. Every row that satisfied the old column still satisfies the new
-- one, every existing read still returns what it returned, and no value is written, defaulted or
-- back-filled.
--
-- ⛔ `nameAr` IS **NOT** MADE NOT NULL, although that is the other half of her sentence. That would
-- NARROW a column, which this repository's migrations do not do, and it would REFUSE rows that
-- already exist — db-test holds e2e leftovers with no Arabic name (measured when `CreateOrgUnitDto`
-- made `nameAr` required on 2026-10-28: 25 of 47 branches and 8 of 31 departments). The mandatory
-- half is enforced where a person types: `CreateOrgUnitDto.nameAr` has been `@IsString()` and
-- required since that date, which is what «إجباري» is about. A NOT NULL here would add nothing a
-- reader can see and would make the rename control — the one route that repairs those leftovers,
-- deliberately accepting `nameAr` alone — unable to run against its own database.
--
-- ⛔ AND NOTHING IS BACK-FILLED. An office's English unit name is that office's word; copying the
-- Arabic across would put Arabic text in the column every English screen renders as the English
-- name, which is the invented-value class this repository refuses.

ALTER TABLE "Branch" ALTER COLUMN "name" DROP NOT NULL;
ALTER TABLE "Department" ALTER COLUMN "name" DROP NOT NULL;

-- Proof, in this file, that the widening is what landed and that the Arabic side is untouched.
DO $$
DECLARE
  branch_en_nullable  boolean;
  dept_en_nullable    boolean;
  branch_ar_nullable  boolean;
  dept_ar_nullable    boolean;
BEGIN
  SELECT is_nullable = 'YES' INTO branch_en_nullable
    FROM information_schema.columns WHERE table_name = 'Branch' AND column_name = 'name';
  SELECT is_nullable = 'YES' INTO dept_en_nullable
    FROM information_schema.columns WHERE table_name = 'Department' AND column_name = 'name';
  SELECT is_nullable = 'YES' INTO branch_ar_nullable
    FROM information_schema.columns WHERE table_name = 'Branch' AND column_name = 'nameAr';
  SELECT is_nullable = 'YES' INTO dept_ar_nullable
    FROM information_schema.columns WHERE table_name = 'Department' AND column_name = 'nameAr';

  IF NOT branch_en_nullable THEN
    RAISE EXCEPTION 'Branch.name is still NOT NULL: the English name was not made optional.';
  END IF;
  IF NOT dept_en_nullable THEN
    RAISE EXCEPTION 'Department.name is still NOT NULL: the English name was not made optional.';
  END IF;
  -- The guard against somebody "finishing the job" by narrowing the Arabic side in a later edit
  -- to this file. The mandatory half lives in the DTO, for the reasons in the header.
  IF NOT branch_ar_nullable OR NOT dept_ar_nullable THEN
    RAISE EXCEPTION 'nameAr was made NOT NULL. That NARROWS a column and would refuse rows that already exist — the mandatory half is CreateOrgUnitDto.nameAr. See this migration header.';
  END IF;
END $$;
