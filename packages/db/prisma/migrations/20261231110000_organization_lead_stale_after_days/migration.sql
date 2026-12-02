-- 🔴 OWNER DECISION 167/15 — «حدّ "راكد" في مسار العملاء إعداد للمكتب، الافتراضي ١٠ أيام».
--
-- How many whole days a lead may sit in one pipeline stage before the list marks it «راكد».
--
-- ## IT TRAVELS WITH THE LIST, WHICH IS WHY IT IS A COLUMN AND NOT A CLIENT CONSTANT
--
-- `GET /leads` returns this number in the same envelope as the rows and the stage counts, and the
-- server decides `stale` per row from it. A threshold the CLIENT held would let the mark and the
-- list disagree the moment one of them was changed — the message-60 lesson about re-deriving a
-- verdict in JavaScript that the server already reached.
--
-- ## NOT NULLABLE, DEFAULT 10, WHICH IS HER OWN FIGURE
--
-- A three-state column (a number / zero / nobody has decided) would make every reader ask what
-- the third state means, and the honest answer would be «ten» — which is what the default already
-- says. Same reasoning as `showCommissionOnCustomerPaper` one column up, and the same direction:
-- every existing office comes out on her default rather than on a surprise.
--
-- ## ⚠️ AND IT IS THE LEADS PIPELINE'S OWN NUMBER, DELIBERATELY NOT SHARED
--
-- 167/15 names «مسار العملاء». Message 66 §4 says a claims threshold is the office's own and must
-- not be invented. One «staleAfterDays» serving both screens would silently apply a sales-nudge
-- number to a claim, which is a different kind of lateness with a different consequence — and the
-- claims screen would then be marking rows against a figure nobody chose for it.
--
-- ## ⚠️ WHERE THE CONTROL LIVES, AND WHY NOT WHERE MESSAGE 66 §2 FIRST POINTED
--
-- §2 says to put it on decision 138's office-values screen «if that screen can hold it». It
-- cannot: that screen IS NOT BUILT. Measured — `LegalValue` and `POST /legal-values` exist, and
-- `legal-value.declare` / `legal-value.read` hold **0 grants each** across all 12 seeded roles.
-- So a control placed there would be one nobody in any office could reach, and §3's own test
-- («stale appears … after the office changes the value») could not run without a grant this
-- message forbids.
--
-- ⟶ It goes on `/settings/duty-segregation`, this office's own declarations screen, behind
--   `duty-segregation.mode.declare` — OFFICE_ADMINISTRATOR's alone, and held in the seed. That
--   screen already carries a SECOND unrelated office-wide setting behind that same code (the DPO
--   designation), with its own controller comment saying the reuse «widens what the code does and
--   is reported rather than slipped in». This is the same reuse, reported the same way.

ALTER TABLE "Organization"
  ADD COLUMN "leadStaleAfterDays" INTEGER NOT NULL DEFAULT 10;

-- A threshold of zero marks every row stale, including one moved a minute ago, which makes the
-- mark meaningless rather than strict. A negative one is not a duration at all. The upper bound
-- is a year: past that the mark can never fire and the office has effectively turned it off by
-- typing a number, which is a worse way to express that than a setting that refuses.
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_leadStaleAfterDays_is_a_duration"
  CHECK ("leadStaleAfterDays" BETWEEN 1 AND 365);

DO $$
DECLARE
  n     bigint;
  total bigint;
  dflt  TEXT;
BEGIN
  SELECT column_default INTO dflt FROM information_schema.columns
   WHERE table_name = 'Organization' AND column_name = 'leadStaleAfterDays';
  IF dflt IS NULL OR dflt NOT LIKE '%10%' THEN
    RAISE EXCEPTION 'the default did not land as 10 - it reads %', dflt;
  END IF;

  -- EVERY EXISTING OFFICE COMES OUT ON HER TEN.
  SELECT count(*) INTO total FROM "Organization";
  SELECT count(*) INTO n FROM "Organization" WHERE "leadStaleAfterDays" = 10;
  IF n <> total THEN
    RAISE EXCEPTION '% of % offices came out on a threshold that is not her ten', total - n, total;
  END IF;

  SELECT count(*) INTO n FROM information_schema.columns
   WHERE table_name = 'Organization'
     AND column_name = 'leadStaleAfterDays'
     AND is_nullable = 'NO';
  IF n <> 1 THEN
    RAISE EXCEPTION 'the column is nullable - a three-state threshold makes every reader ask what the third state means';
  END IF;

  RAISE NOTICE 'the «راكد» threshold is an office setting; % offices, all on her default of 10 days', total;
END $$;
