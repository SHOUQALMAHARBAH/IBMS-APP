-- ================================================================================================
-- OWNER DECISION 200 RULING 5 — A DEADLINE THAT AN OFFICE HOLIDAY MOVED SAYS SO, FOR EVER
-- ================================================================================================
--
-- Her ruling, in full: «يشطب حدّ ورقة المديول «تقويم المكتب لا يطوّل ولا يقصّر مهلة قانونية»،
-- بعلم الإدارة، ويحلّ محلّه: ينبّه ويسجّل ولا يمنع — كل عطلة يضيفها المكتب تُسجَّل (من ومتى) وتظهر
-- في دفتر التفتيش، وبجانب كل موعد امتدّ بها: «المهلة امتدّت بعطلة أعلنها المكتب».»
--
-- ## 🔴 WHY THIS IS STORED AND NOT RECOMPUTED
--
-- `deadlineOn` can work out at any moment whether the office's own holidays pushed a date later.
-- It cannot work out whether they pushed THIS date later, because the calendar moves: a holiday
-- entered in error is ENDED, a week is re-declared, and a recomputation next year would answer a
-- different question from the one the deadline was produced by.
--
-- ⟶ The extension is a FACT ABOUT THE MOMENT THE DEADLINE WAS COMPUTED, so it is written down
--   then. That is what «تُسجَّل» means, and it is the difference between an inspection book and a
--   calculator.
--
-- ⛔ AND NOTHING IS REFUSED ANYWHERE IN THIS MIGRATION. There is no constraint here that can stop
-- a deadline being extended; ruling 5 replaced «لا يطوّل» with «ينبّه ويسجّل ولا يمنع», and a
-- CHECK that refused an extension would be the struck limit coming back as a database rule.

-- ------------------------------------------------------------------------------------------------
-- The two columns.
-- ------------------------------------------------------------------------------------------------

-- What the deadline would have been with the office's OWN declared holidays left out.
--
-- ⚠️ NOT «the statutory date». The official national holidays and the office's working week still
-- apply to it: one is the provider's calendar and the other is what «a working day» means for this
-- office at all. What is excluded is only the days the office itself declared.
--
-- NULL means «not known for this timer» — every row that existed before today, and any future row
-- whose deadline was not produced through the calendar. ⛔ Not back-filled: the calendar that
-- produced those dates is not recoverable, and writing today's answer into them would be inventing
-- a record rather than keeping one.
ALTER TABLE "SlaTimer" ADD COLUMN "dueAtWithoutOfficeHolidays" TIMESTAMP(3);

-- The declared occasions that moved it, by name, in the office's own words.
--
-- 🔴 THE NAMES AND NOT THE IDS, which is a departure from how this schema links everything else
-- and is the point: the sentence beside the date reads «المهلة امتدّت بعطلة أعلنها المكتب — عيد
-- الفطر», and a holiday row that is later ended or renamed must not change what an old deadline
-- says about itself. A foreign key would make this record follow the calendar; a copied name makes
-- it stay still.
--
-- ⚠️ EMPTY IS THE ORDINARY CASE and means «nothing the office declared moved this», which is true
-- of almost every deadline. It is NOT the same as NULL on the column above: empty says the
-- question was asked and the answer was none.
ALTER TABLE "SlaTimer" ADD COLUMN "extendedByOfficeHolidays" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- ------------------------------------------------------------------------------------------------
-- The inspection book reads this.
--
-- ⚠️ A PARTIAL INDEX, because the rows that matter are the few that were extended — the predicate
-- is the query. A full index on an array column would be paid for on every timer write to serve a
-- read over a handful of rows.
-- ------------------------------------------------------------------------------------------------
CREATE INDEX "SlaTimer_extended_by_office_holidays_idx"
  ON "SlaTimer"("organizationId", "dueAt")
  WHERE cardinality("extendedByOfficeHolidays") > 0;

-- ------------------------------------------------------------------------------------------------
-- PROOF, not assertion. ⛔ This block RAISES rather than reporting: a migration that prints a
-- warning nobody reads has checked nothing.
-- ------------------------------------------------------------------------------------------------
DO $$
DECLARE
  back_filled integer;
  defaulted   integer;
BEGIN
  -- 1. NOTHING WAS BACK-FILLED. Every pre-existing timer must still say «not known», because the
  --    calendar that produced its date is gone and today's answer would be a different fact.
  SELECT count(*) INTO back_filled
    FROM "SlaTimer" WHERE "dueAtWithoutOfficeHolidays" IS NOT NULL;
  IF back_filled > 0 THEN
    RAISE EXCEPTION 'REFUSED: % existing timer(s) were given a without-holidays date. The calendar that produced those deadlines is not recoverable, so a value here would be invented rather than recorded.', back_filled;
  END IF;

  -- 2. AND EVERY EXISTING ROW SAYS «nothing the office declared moved this» rather than NULL —
  --    which is the honest answer for a deadline computed before office holidays could move one.
  SELECT count(*) INTO defaulted
    FROM "SlaTimer" WHERE cardinality("extendedByOfficeHolidays") <> 0;
  IF defaulted > 0 THEN
    RAISE EXCEPTION 'REFUSED: % existing timer(s) claim an extension. Nothing in this migration writes one.', defaulted;
  END IF;

  RAISE NOTICE 'Deadline-extension record added. Nothing back-filled, nothing refused — owner decision 200 ruling 5.';
END $$;
