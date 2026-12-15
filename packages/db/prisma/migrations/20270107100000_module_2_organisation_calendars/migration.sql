-- ============================================================================================
-- MODULE 2 — EVERY ORGANISATION SETS ITS OWN DAYS. Owner decision 200.
--
-- «كل مكتب بحدد أيام عطلهِ في الاسبوع… و منها ببلش يحسب أيام العمل و كذلك للشركات.»
--
-- Before this migration the weekly rest days were `JORDAN_WEEKEND_DAYS = [5, 6]`, a constant in
-- `apps/api/src/common/business-days.util.ts`, and NOTHING in the product could change them — no
-- screen, no column, no setting. `docs/module-2-old-assumption.md` records what that cost,
-- measured before any of this was written: 13 call sites count working days, 7 of their answers
-- change, and 24 holiday rows reached exactly ONE of the thirteen.
--
-- ## ⛔ WHAT THIS MIGRATION DOES NOT DO
--
-- It recomputes NOTHING. 408 `SlaTimer` rows carry a `dueAt` derived from the old assumption and
-- every one of them keeps it. Re-deriving a past deadline would change what the system told
-- somebody on the day it told them, which is exactly the silence module 2 §7 item 3 forbids.
-- ⟶ Decision 200 governs what is computed from now on.
--
-- ## WHAT IT MOVES, AND THE PROOF THAT IT IS A MOVE
--
-- `SlaHoliday` held 24 rows on the dev database: the FOUR fixed-date public holidays, repeated
-- across two years and three organisations — the same fact stored nine times, free to diverge.
-- Ruling 3 makes those the provider's and platform-wide, so they move to `OfficialHoliday` and the
-- DO block below RAISES if the distinct dates do not survive the move.
-- ============================================================================================

-- --------------------------------------------------------------------------------------------
-- 1. WHOSE DAYS A DEADLINE IS COUNTED ON.
-- --------------------------------------------------------------------------------------------
CREATE TYPE "SlaCalendarOwner" AS ENUM ('OFFICE', 'COUNTERPARTY', 'CALENDAR_DAYS');

-- Added NULLABLE, back-filled by DERIVATION, then made NOT NULL. ⛔ Never with a DEFAULT: the
-- column exists so that a policy nobody thought about cannot be saved, and a default is the
-- thought nobody had, applied silently.
ALTER TABLE "SlaPolicy" ADD COLUMN "calendarOwner" "SlaCalendarOwner";

-- ⚠️ DERIVED, NOT DEFAULTED. `CONTINUOUS_24_7` already MEANT «every day counts», so it becomes
-- CALENDAR_DAYS; everything else already counted on the office's week, so it becomes OFFICE.
-- ⛔ Nothing becomes COUNTERPARTY — that is a statement about whose deadline it is, and a
-- migration has no standing to make it. Those are set by a person, on the durations screen.
UPDATE "SlaPolicy"
   SET "calendarOwner" = CASE
         WHEN "calendarType" = 'CONTINUOUS_24_7' THEN 'CALENDAR_DAYS'::"SlaCalendarOwner"
         ELSE 'OFFICE'::"SlaCalendarOwner"
       END
 WHERE "calendarOwner" IS NULL;

ALTER TABLE "SlaPolicy" ALTER COLUMN "calendarOwner" SET NOT NULL;

-- --------------------------------------------------------------------------------------------
-- 2. THE WORKING WEEK, AS A CHAIN — ruling 1, and decision 137 ruling 3's «سلسلة لا محو».
-- --------------------------------------------------------------------------------------------
CREATE TABLE "OrganizationWorkingWeek" (
    "id"               TEXT NOT NULL,
    "organizationId"   TEXT NOT NULL,
    "restDays"         INTEGER[] NOT NULL,
    "effectiveFrom"    TIMESTAMP(3) NOT NULL,
    "declaredByUserId" TEXT NOT NULL,
    "declaredAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason"           TEXT,
    CONSTRAINT "OrganizationWorkingWeek_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "OrganizationWorkingWeek"
  ADD CONSTRAINT "OrganizationWorkingWeek_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "OrganizationWorkingWeek_organizationId_effectiveFrom_idx"
  ON "OrganizationWorkingWeek"("organizationId", "effectiveFrom");
CREATE INDEX "OrganizationWorkingWeek_organizationId_idx"
  ON "OrganizationWorkingWeek"("organizationId");

-- 🔴 AN ORGANISATION THAT NEVER WORKS CANNOT MEET A DEADLINE, and `addBusinessDays` would spin
-- looking for a working day that does not exist. ⛔ So seven rest days is refused by the
-- DATABASE, not by a service — the same reasoning `race-safe-invariants.md` gives for every other
-- «this cannot be true» in this schema.
--
-- ⚠️ AND EVERY MEMBER MUST BE A WEEKDAY NUMBER. `Date#getUTCDay()` is 0-6, and a stray 7 would be
-- a rest day that never matches — an office that believes it rests on a day the arithmetic never
-- sees.
ALTER TABLE "OrganizationWorkingWeek"
  ADD CONSTRAINT "OrganizationWorkingWeek_rest_days_leave_a_working_day"
  CHECK (
    array_length("restDays", 1) IS NULL
    OR (
      array_length("restDays", 1) <= 6
      -- ⚠️ `<@` (array containment), NOT a subquery. Postgres refuses `SELECT` inside a CHECK —
      -- «cannot use subquery in check constraint» — and the containment operator says the same
      -- thing in one token: every member is one of the seven weekday numbers.
      AND "restDays" <@ ARRAY[0, 1, 2, 3, 4, 5, 6]
    )
  );

-- --------------------------------------------------------------------------------------------
-- 3. THE OFFICIAL CALENDAR — ruling 3. Platform-wide, no `organizationId`.
-- --------------------------------------------------------------------------------------------
CREATE TABLE "OfficialHoliday" (
    "id"              TEXT NOT NULL,
    "observedOn"      DATE NOT NULL,
    "nameAr"          TEXT NOT NULL,
    "nameEn"          TEXT NOT NULL,
    "createdByUserId" TEXT,
    "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OfficialHoliday_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OfficialHoliday_observedOn_key" ON "OfficialHoliday"("observedOn");
CREATE INDEX "OfficialHoliday_observedOn_idx" ON "OfficialHoliday"("observedOn");

-- --------------------------------------------------------------------------------------------
-- 4. `SlaHoliday` BECOMES THE OFFICE'S OWN HOLIDAYS — rulings 4 and 5.
-- --------------------------------------------------------------------------------------------
ALTER TABLE "SlaHoliday" ADD COLUMN "nameAr"           TEXT;
ALTER TABLE "SlaHoliday" ADD COLUMN "endsOn"           DATE;
ALTER TABLE "SlaHoliday" ADD COLUMN "declaredByUserId" TEXT;
ALTER TABLE "SlaHoliday" ADD COLUMN "endedAt"          TIMESTAMP(3);
ALTER TABLE "SlaHoliday" ADD COLUMN "endedByUserId"    TEXT;

-- ⛔ A RANGE THAT RUNS BACKWARDS COVERS NO DAYS AT ALL and would read as a holiday that did
-- nothing — which, on a screen whose subject is «why is this deadline later than I expected», is
-- worse than a refusal.
ALTER TABLE "SlaHoliday"
  ADD CONSTRAINT "SlaHoliday_range_ends_on_or_after_it_starts"
  CHECK ("endsOn" IS NULL OR "endsOn" >= "observedOn");

-- --------------------------------------------------------------------------------------------
-- 5. THE MOVE, WITH ITS OWN PROOF.
-- --------------------------------------------------------------------------------------------
DO $$
DECLARE
  fixed_before   INTEGER;
  distinct_dates INTEGER;
  moved          INTEGER;
  left_behind    INTEGER;
BEGIN
  -- The four fixed-date public holidays, by the names the seeder writes. ⛔ By NAME and not by
  -- month/day: an office that entered its own 1 January for some other reason keeps it, because
  -- the thing being moved is «the row the PROVIDER's calendar put here», not «any row on a date
  -- that happens to be fixed».
  SELECT count(*), count(DISTINCT "observedOn")
    INTO fixed_before, distinct_dates
    FROM "SlaHoliday"
   WHERE "name" IN ('New Year''s Day', 'Labour Day', 'Independence Day', 'Christmas');

  IF fixed_before = 0 THEN
    RAISE NOTICE 'No provider-seeded fixed holidays found; nothing to move.';
  ELSE
    INSERT INTO "OfficialHoliday" ("id", "observedOn", "nameAr", "nameEn", "createdAt")
    SELECT gen_random_uuid(),
           h."observedOn",
           -- ⚠️ THE ARABIC NAMES ARE `jordan-public-holidays.config.ts`'s OWN, byte for byte.
           -- ⛔ Not written here: a holiday's name is a word, and decision 125 reserves those.
           CASE h."name"
             WHEN 'New Year''s Day'   THEN 'رأس السنة الميلادية'
             WHEN 'Labour Day'        THEN 'عيد العمال'
             WHEN 'Independence Day'  THEN 'عيد الاستقلال'
             WHEN 'Christmas'         THEN 'عيد الميلاد المجيد'
           END,
           h."name",
           CURRENT_TIMESTAMP
      FROM (
        SELECT DISTINCT ON ("observedOn") "observedOn", "name"
          FROM "SlaHoliday"
         WHERE "name" IN ('New Year''s Day', 'Labour Day', 'Independence Day', 'Christmas')
         ORDER BY "observedOn", "name"
      ) AS h
    ON CONFLICT ("observedOn") DO NOTHING;

    GET DIAGNOSTICS moved = ROW_COUNT;

    -- 🔴 THE PROOF. Every distinct date that was in `SlaHoliday` must now be in
    -- `OfficialHoliday`. A move that lost a date would leave an office counting a public holiday
    -- as a working day, which is the defect this whole module is about — in the other direction.
    IF (SELECT count(*) FROM "OfficialHoliday") < distinct_dates THEN
      RAISE EXCEPTION
        'REFUSED: % distinct fixed-holiday dates were in SlaHoliday and only % are in OfficialHoliday. This is a move, not a copy, so a lost date is a public holiday that silently becomes a working day.',
        distinct_dates, (SELECT count(*) FROM "OfficialHoliday");
    END IF;

    DELETE FROM "SlaHoliday"
     WHERE "name" IN ('New Year''s Day', 'Labour Day', 'Independence Day', 'Christmas');

    SELECT count(*) INTO left_behind
      FROM "SlaHoliday"
     WHERE "name" IN ('New Year''s Day', 'Labour Day', 'Independence Day', 'Christmas');

    IF left_behind <> 0 THEN
      RAISE EXCEPTION 'REFUSED: % provider-seeded rows remain in SlaHoliday after the move.',
        left_behind;
    END IF;

    RAISE NOTICE 'Moved % office rows into % platform-wide official holidays.',
      fixed_before, moved;
  END IF;
END $$;

-- --------------------------------------------------------------------------------------------
-- 6. EVERY OFFICE GETS THE WEEK IT ALREADY HAD — ruling 1, applied without moving a date.
--
-- 🔴 THE BACK-FILL IS Fri+Sat AND THAT IS THE WHOLE POINT. `JORDAN_WEEKEND_DAYS = [5, 6]` is what
-- every deadline in the database was computed with, so seeding that exact week means NOT ONE
-- EXISTING DATE MOVES when the code starts reading this table. An office changes it when it
-- chooses to; until then the product behaves precisely as it did.
--
-- ⛔ And `effectiveFrom` is the EPOCH rather than now: a deadline computed last year must resolve
-- to a week that was in force then, and a chain whose earliest link starts today would answer
-- «there was no week» for every historical read.
-- --------------------------------------------------------------------------------------------
INSERT INTO "OrganizationWorkingWeek"
  ("id", "organizationId", "restDays", "effectiveFrom", "declaredByUserId", "declaredAt", "reason")
SELECT gen_random_uuid(),
       o."id",
       ARRAY[5, 6],
       TIMESTAMP '1970-01-01 00:00:00',
       'system',
       CURRENT_TIMESTAMP,
       'The week every deadline in this database was already computed with (JORDAN_WEEKEND_DAYS), recorded so that nothing moves until this office chooses otherwise.'
  FROM "Organization" o
 WHERE NOT EXISTS (
   SELECT 1 FROM "OrganizationWorkingWeek" w WHERE w."organizationId" = o."id"
 );

-- --------------------------------------------------------------------------------------------
-- 7. THE INSURER'S OWN WEEK — ruling 2.
--
-- ⚠️ DEFAULT EMPTY, WHICH MEANS «NOT RECORDED» AND NOT «WORKS EVERY DAY». A company whose week
-- nobody has entered falls back to the office's, which is exactly what the product did for all of
-- them until today — so an un-filled row behaves as it always has rather than suddenly counting
-- Fridays as working days.
-- --------------------------------------------------------------------------------------------
ALTER TABLE "Insurer"       ADD COLUMN "restDays" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];
ALTER TABLE "InsurerMaster" ADD COLUMN "restDays" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];

ALTER TABLE "Insurer"
  ADD CONSTRAINT "Insurer_rest_days_leave_a_working_day"
  CHECK (
    array_length("restDays", 1) IS NULL
    OR (
      array_length("restDays", 1) <= 6
      -- ⚠️ `<@` (array containment), NOT a subquery. Postgres refuses `SELECT` inside a CHECK —
      -- «cannot use subquery in check constraint» — and the containment operator says the same
      -- thing in one token: every member is one of the seven weekday numbers.
      AND "restDays" <@ ARRAY[0, 1, 2, 3, 4, 5, 6]
    )
  );

ALTER TABLE "InsurerMaster"
  ADD CONSTRAINT "InsurerMaster_rest_days_leave_a_working_day"
  CHECK (
    array_length("restDays", 1) IS NULL
    OR (
      array_length("restDays", 1) <= 6
      -- ⚠️ `<@` (array containment), NOT a subquery. Postgres refuses `SELECT` inside a CHECK —
      -- «cannot use subquery in check constraint» — and the containment operator says the same
      -- thing in one token: every member is one of the seven weekday numbers.
      AND "restDays" <@ ARRAY[0, 1, 2, 3, 4, 5, 6]
    )
  );

-- --------------------------------------------------------------------------------------------
-- 8. THE CONSTRAINTS ARE PROVEN TO REFUSE, HERE, IN THE MIGRATION ITSELF.
--
-- 🔴 WITHOUT THE THIRD INSERT THE TWO REFUSALS PROVE NOTHING. A constraint that refused
-- EVERYTHING would satisfy both — which is the non-vacuity floor this repository has paid for
-- repeatedly, and a CHECK is exactly the kind of thing that is wrong in that direction.
-- --------------------------------------------------------------------------------------------
DO $$
DECLARE
  org_id TEXT;
BEGIN
  SELECT "id" INTO org_id FROM "Organization" LIMIT 1;
  IF org_id IS NULL THEN
    RAISE NOTICE 'No organisation to probe the constraints with; skipped.';
    RETURN;
  END IF;

  -- (a) seven rest days must be refused
  BEGIN
    INSERT INTO "OrganizationWorkingWeek"
      ("id", "organizationId", "restDays", "effectiveFrom", "declaredByUserId")
    VALUES ('probe-all-week', org_id, ARRAY[0,1,2,3,4,5,6], CURRENT_TIMESTAMP, 'probe');
    RAISE EXCEPTION 'REFUSED: a seven-day rest week was accepted. An office that never works can meet no deadline, and addBusinessDays would never terminate.';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- (b) a weekday number outside 0-6 must be refused
  BEGIN
    INSERT INTO "OrganizationWorkingWeek"
      ("id", "organizationId", "restDays", "effectiveFrom", "declaredByUserId")
    VALUES ('probe-bad-day', org_id, ARRAY[7], CURRENT_TIMESTAMP, 'probe');
    RAISE EXCEPTION 'REFUSED: weekday 7 was accepted. Date#getUTCDay() is 0-6, so a 7 is a rest day the arithmetic never matches.';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- (c) 🔴 AND A REAL ONE MUST BE ACCEPTED, or (a) and (b) are satisfied by a CHECK that refuses
  --     every row — which would make this table unwritable and the whole decision unbuildable.
  INSERT INTO "OrganizationWorkingWeek"
    ("id", "organizationId", "restDays", "effectiveFrom", "declaredByUserId")
  VALUES ('probe-thu-fri', org_id, ARRAY[4, 5], CURRENT_TIMESTAMP, 'probe');
  DELETE FROM "OrganizationWorkingWeek" WHERE "id" = 'probe-thu-fri';

  -- (d) a backwards holiday range must be refused, and a forwards one accepted.
  BEGIN
    INSERT INTO "SlaHoliday" ("id", "organizationId", "observedOn", "endsOn", "name")
    VALUES ('probe-backwards', org_id, DATE '2027-03-10', DATE '2027-03-01', 'probe');
    RAISE EXCEPTION 'REFUSED: a holiday ending before it starts was accepted. It would cover no days and read as a holiday that did nothing.';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  INSERT INTO "SlaHoliday" ("id", "organizationId", "observedOn", "endsOn", "name")
  VALUES ('probe-forwards', org_id, DATE '2027-03-01', DATE '2027-03-05', 'probe');
  DELETE FROM "SlaHoliday" WHERE "id" = 'probe-forwards';

  RAISE NOTICE 'Constraints proven: two refusals and two acceptances.';
END $$;
