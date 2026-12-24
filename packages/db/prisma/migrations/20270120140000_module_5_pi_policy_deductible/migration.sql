-- MODULE 5 PART 2 (migration 2) — THE PROFESSIONAL-INDEMNITY POLICY'S DEDUCTIBLE.
--
-- Module paper §٤.٤ lists three things the record accepts: «مبلغَ التغطيةِ الإجماليَّ · ومبلغَ
-- التحمّلِ المقتطَع · واسمَ الشركةِ المحليةِ المُصدِرة». Two had a column. This is the third.
--
-- ⛔ NULLABLE, NO DEFAULT, **NO CHECK CONSTRAINT**. Prohibition 1 of the paper: «ولا حدٌّ أدنى
--    يُخترَع لوثيقةِ المسؤوليةِ المهنية». Not even `>= 0` is written here: the api's DTO checks the
--    FORMAT of an amount (the same check `coverageLimit` has) and that is the whole of it. The
--    block below ASSERTS the absence, so a constraint added to this table later fails this
--    migration's own claim in `from-empty.sh` rather than passing unnoticed.

ALTER TABLE "ProfessionalIndemnityPolicy" ADD COLUMN "deductible" DECIMAL(18,3);

DO $$
DECLARE
  n INTEGER;
BEGIN
  SELECT count(*) INTO n FROM pg_constraint
   WHERE conrelid = '"ProfessionalIndemnityPolicy"'::regclass AND contype = 'c';
  IF n <> 0 THEN
    RAISE EXCEPTION 'ProfessionalIndemnityPolicy carries % CHECK constraint(s) — no minimum is imposed on this record (module 5 paper, prohibition 1)', n;
  END IF;
  RAISE NOTICE 'pi policy deductible: column added; the table carries 0 CHECK constraints';
END $$;
