-- OWNER DECISION 167/2, WITH DECISION 179 ROW ٣'s OWN WORDS — THE COMBINED DPO ARRANGEMENT NOW
-- CARRIES A WRITTEN REASON.
--
-- Her sentence, ratified verbatim: «مسؤول حماية البيانات هو مدير المكتب نفسه. يُسمح بذلك، واكتب
-- السبب.»
--
-- ## 🔴 THE LAST THREE WORDS REVERSE A JUDGEMENT THIS SCHEMA RECORDED, AND THAT IS WHY THIS EXISTS
--
-- `Organization`'s own docblock says, in full:
--
--     NO WRITTEN REASON, deliberately lighter than decision 28: the reason here is the same every
--     time ("I am one person"), so a reason box would be answered identically and become wallpaper.
--
-- That was the ENGINEER's reasoning and it was a good argument. «واكتب السبب» is the owner's
-- answer to it, and hers decides. The comment is corrected in the same change rather than left to
-- contradict the column beside it — a schema that argues against its own field is worse than one
-- that simply has the field.
--
-- ⚠️ AND HER REASONING IS VISIBLE IN HER OWN RULING. 167/2 reads «مسموح بتنبيه أصفر وسبب يُسجَّل»
-- — a yellow WARNING and a reason that is RECORDED. The acknowledgement alone records that somebody
-- read a notice; it cannot record WHY this office is in this position, and «I am one person» and
-- «our DPO resigned last month and the manager is covering» are different facts about the same
-- arrangement. The one the adviser would want to read is the second.
--
-- ## THE COLUMN JOINS THE ALL-OR-NONE RULE, SO IT IS FIVE OR NONE NOW
--
-- Both existing CHECKs are REPLACED rather than supplemented: a second constraint naming only the
-- new column would let a declaration exist with four parts and no reason, which is precisely the
-- state her ruling removes. And the not-blank CHECK gains the reason too, with a real floor — a
-- reason of one character satisfies "not null" and records nothing.
--
-- ## MEASURED BEFORE IT WAS WRITTEN: NOTHING TO EXEMPT
--
-- Dev holds 5 Organizations and **0** with a declaration (read 30 November 2026). So no office has
-- acknowledged this arrangement under the old rule, nothing needs a back-filled reason, and the
-- constraint binds every row as well as every future one. ⛔ VALID rather than NOT VALID, and that
-- is the measurement rather than optimism: inventing a reason for a compliance declaration is the
-- lie the column exists to prevent, so if this ever refuses on another database the answer is to
-- read the offending row, never to weaken the predicate.

ALTER TABLE "Organization"
  ADD COLUMN "dpoManagerCombinedReason" TEXT;

ALTER TABLE "Organization"
  DROP CONSTRAINT "Organization_dpo_manager_combined_declaration_complete";

ALTER TABLE "Organization"
  ADD CONSTRAINT "Organization_dpo_manager_combined_declaration_complete"
  CHECK (
    ("dpoManagerCombinedNoticeShown" IS NULL
      AND "dpoManagerCombinedAcknowledgedAt" IS NULL
      AND "dpoManagerCombinedAcknowledgedByUserId" IS NULL
      AND "dpoManagerCombinedAcknowledgedPerson" IS NULL
      AND "dpoManagerCombinedReason" IS NULL)
    OR ("dpoManagerCombinedNoticeShown" IS NOT NULL
      AND "dpoManagerCombinedAcknowledgedAt" IS NOT NULL
      AND "dpoManagerCombinedAcknowledgedByUserId" IS NOT NULL
      AND "dpoManagerCombinedAcknowledgedPerson" IS NOT NULL
      AND "dpoManagerCombinedReason" IS NOT NULL)
  );

ALTER TABLE "Organization"
  DROP CONSTRAINT "Organization_dpo_manager_combined_declaration_not_blank";

ALTER TABLE "Organization"
  ADD CONSTRAINT "Organization_dpo_manager_combined_declaration_not_blank"
  CHECK (
    "dpoManagerCombinedNoticeShown" IS NULL
    OR (length(btrim("dpoManagerCombinedNoticeShown")) > 0
      AND length(btrim("dpoManagerCombinedAcknowledgedPerson")) > 0
      AND length(btrim("dpoManagerCombinedReason")) >= 10)
  );

DO $$
DECLARE
  complete_def TEXT;
  blank_def    TEXT;
  n            bigint;
  org          TEXT;
  usr          TEXT;
  verdict      TEXT := 'NOT RUN';
BEGIN
  -- (1) BOTH CHECKs ARE ASSERTED BY THEIR DEFINITION, which is this migration's own precedent: a
  --     predicate loosened to `TRUE OR (…)` still exists and still names its columns.
  SELECT pg_get_constraintdef(oid) INTO complete_def FROM pg_constraint
   WHERE conname = 'Organization_dpo_manager_combined_declaration_complete';
  IF complete_def IS NULL THEN
    RAISE EXCEPTION 'the all-or-none CHECK does not exist';
  END IF;
  IF complete_def NOT LIKE '%dpoManagerCombinedReason%'
     OR complete_def NOT LIKE '%dpoManagerCombinedNoticeShown%'
     OR complete_def NOT LIKE '%dpoManagerCombinedAcknowledgedAt%'
     OR complete_def NOT LIKE '%dpoManagerCombinedAcknowledgedByUserId%'
     OR complete_def NOT LIKE '%dpoManagerCombinedAcknowledgedPerson%' THEN
    RAISE EXCEPTION 'the all-or-none CHECK no longer names all FIVE columns - it reads %', complete_def;
  END IF;

  SELECT pg_get_constraintdef(oid) INTO blank_def FROM pg_constraint
   WHERE conname = 'Organization_dpo_manager_combined_declaration_not_blank';
  IF blank_def IS NULL THEN
    RAISE EXCEPTION 'the not-blank CHECK does not exist';
  END IF;
  IF blank_def NOT LIKE '%btrim%' OR blank_def NOT LIKE '%dpoManagerCombinedReason%' THEN
    RAISE EXCEPTION 'the not-blank CHECK no longer trims the reason - it reads %', blank_def;
  END IF;

  -- (2) NOTHING WAS BACK-FILLED, and nothing needed to be: measured 0 declarations before this ran.
  SELECT count(*) INTO n FROM "Organization" WHERE "dpoManagerCombinedReason" IS NOT NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION '% Organization row(s) came out of this migration carrying a reason - nothing here writes one', n;
  END IF;

  -- (3) THE REFUSAL IS PROVEN BY ATTEMPTING IT, in a rolled-back probe, and the case probed is the
  --     REAL one: a four-part declaration with no reason, which is exactly what the old code wrote.
  SELECT id INTO org FROM "Organization" WHERE "type" = 'BROKERAGE_OFFICE' LIMIT 1;
  SELECT id INTO usr FROM "User" LIMIT 1;
  IF org IS NULL OR usr IS NULL THEN
    RAISE NOTICE 'refusal NOT proven: no brokerage office or no user exists yet (run the seed). The constraints are in place; this probe needs rows.';
  ELSE
    BEGIN
      UPDATE "Organization" SET
        "dpoManagerCombinedNoticeShown" = 'the notice, verbatim',
        "dpoManagerCombinedAcknowledgedAt" = now(),
        "dpoManagerCombinedAcknowledgedByUserId" = usr,
        "dpoManagerCombinedAcknowledgedPerson" = 'probe person'
      WHERE id = org;
      verdict := 'ACCEPTED (BAD)';
    EXCEPTION
      WHEN check_violation THEN
        verdict := 'REFUSED (GOOD)';
    END;
    IF verdict <> 'REFUSED (GOOD)' THEN
      RAISE EXCEPTION 'a declaration with no written reason was %', verdict;
    END IF;
    RAISE NOTICE 'refusal proven: a combined-assignment declaration with no reason is refused';
    -- Undo the probe's write. The UPDATE above was refused, so there is nothing to undo on the
    -- GOOD path; this is here for the day somebody loosens the constraint and the probe lands.
    UPDATE "Organization" SET
      "dpoManagerCombinedNoticeShown" = NULL,
      "dpoManagerCombinedAcknowledgedAt" = NULL,
      "dpoManagerCombinedAcknowledgedByUserId" = NULL,
      "dpoManagerCombinedAcknowledgedPerson" = NULL,
      "dpoManagerCombinedReason" = NULL
    WHERE id = org;
  END IF;

  RAISE NOTICE 'DPO combined declaration: a written reason is required, five columns or none';
END $$;
