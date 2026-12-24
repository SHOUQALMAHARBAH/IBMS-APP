-- MODULE 5 PART 1 (migration 5) — ONE HOME FOR A COMPANY'S AGREED DURATIONS, AND THE OTHER IS
-- DELETED. Owner's instruction for this migration: «choose one home and delete the other».
--
-- `InsurerSlaAgreement` (2026-08-25) holds `(insurerId, slaType, targetDays)`. MEASURED 2026-12-24:
--
--   * WRITERS: the seed, for the three SAMPLE insurers of the default office, and nothing else —
--     no route, no screen, no service.
--   * READERS: exactly one — `InsurerPerformanceRepository.findSlaTargetDays(insurerId,
--     'quote_response')`, the target of the performance score's response component.
--   * `slaType` is free text with four documented values. Three of the four
--     (`response_time`, `claim_handling`, `policy_issuance`) have NEVER been read by anything.
--
-- `InsurerAgreement` is the home (owner decision 211 answer 1), so:
--
--   1. Every `quote_response` row is CARRIED into an `InsurerAgreement` row for the same insurer
--      and office, so the one figure that is read today reads the same tomorrow. The LATEST row per
--      insurer wins, which is the old reader's own rule (`ORDER BY effectiveFrom DESC`).
--   2. The reader moves to `InsurerAgreement.quoteResponseDays` in the same commit.
--   3. The table is dropped.
--
-- ⚠️ WHAT IS LOST, STATED RATHER THAN DISCOVERED: the rows of the three types nothing reads. The
--    new record has no column for a claim-handling or policy-issuance target because no decision
--    asks for one, and a column nobody reads or fills is the «جدولٌ لا يملؤه أحدٌ» decision 90
--    refuses. This migration PRINTS how many rows of each type it found, so the number that left
--    is in the deploy log of every database it runs on.

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT "slaType", count(*) AS n FROM "InsurerSlaAgreement" GROUP BY 1 ORDER BY 1 LOOP
    RAISE NOTICE 'retire InsurerSlaAgreement: found % row(s) of type %', r.n, r."slaType";
  END LOOP;
END $$;

-- Carry the quote-response figure. Only where the insurer has NO agreement row yet — an office
-- that has already recorded an agreement has said what the figure is, and an old sample row does
-- not overrule it.
INSERT INTO "InsurerAgreement"
  ("id", "organizationId", "insurerId", "quoteResponseDays", "changeNote", "effectiveFrom", "createdAt")
SELECT gen_random_uuid()::text, latest."organizationId", latest."insurerId", latest."targetDays",
       'Carried from the retired InsurerSlaAgreement table (quote_response) by migration 20270120120000.',
       latest."effectiveFrom", CURRENT_TIMESTAMP
  FROM (
    SELECT DISTINCT ON (s."insurerId")
           s."insurerId", s."organizationId", s."targetDays", s."effectiveFrom"
      FROM "InsurerSlaAgreement" s
     WHERE s."slaType" = 'quote_response' AND s."targetDays" >= 0
     ORDER BY s."insurerId", s."effectiveFrom" DESC
  ) latest
 WHERE NOT EXISTS (SELECT 1 FROM "InsurerAgreement" a WHERE a."insurerId" = latest."insurerId");

DO $$
DECLARE
  owed    INTEGER;
  carried INTEGER;
BEGIN
  -- Compared against what was OWED, not against what was found after the fact.
  SELECT count(DISTINCT "insurerId") INTO owed
    FROM "InsurerSlaAgreement" WHERE "slaType" = 'quote_response' AND "targetDays" >= 0;
  SELECT count(*) INTO carried FROM "InsurerAgreement" a
   WHERE a."effectiveTo" IS NULL
     AND EXISTS (SELECT 1 FROM "InsurerSlaAgreement" s
                  WHERE s."insurerId" = a."insurerId" AND s."slaType" = 'quote_response');
  IF carried <> owed THEN
    RAISE EXCEPTION 'retire InsurerSlaAgreement: % insurer(s) had a quote_response figure and % have an agreement in force — nothing is dropped', owed, carried;
  END IF;
  RAISE NOTICE 'retire InsurerSlaAgreement: % quote_response figure(s) carried into InsurerAgreement', owed;
END $$;

DROP TABLE "InsurerSlaAgreement";
