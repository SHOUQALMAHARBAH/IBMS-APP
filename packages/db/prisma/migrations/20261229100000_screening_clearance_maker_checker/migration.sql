-- OWNER DECISION 167/6 — CLEARING A SANCTIONS MATCH AS A FALSE POSITIVE BECOMES THE SEVENTEENTH
-- MAKER/CHECKER PAIR.
--
-- Her ruling, in full: «"مطابقة خاطئة" في العقوبات تتبع إعداد الفصل بين المهام: مفصول ⟵ شخص
-- ثانٍ؛ مدموج ⟵ الشخص نفسه بسبب». So the decision that a name matching a sanctions list is NOT
-- that person follows the office's declared duty-segregation mode, like the other sixteen.
--
-- ## WHY THE CLEARANCE AND NOT THE CONFIRMATION
--
-- Her words name «مطابقة خاطئة» — the FALSE POSITIVE — and only that half. A CONFIRMED match
-- keeps the customer escalated and sends the file to Compliance; it is the conservative outcome
-- and one person reaching it harms nobody. A CLEARED match is the one that lets a possibly
-- sanctioned party through, so it is the one that needs a second pair of eyes. Making both halves
-- a pair would have read as thoroughness and would in fact have put a second person in front of
-- the decision that needs them least.
--
-- ## WHY THE TABLE HAD NOTHING TO COMPARE, WHICH IS THE SAME FINDING AS THE SIXTEENTH PAIR
--
--   `ScreeningMatch` carried `reviewedByUserId` + `reviewedAt` + `reviewReason` — ONE actor for
--   the whole decision — and the match itself is raised by a BATCH (`watchlist-sync`), not by a
--   person. So there was no maker anywhere: no human proposed anything, and the single reviewer
--   column could not be compared with a second.
--
-- That is why this migration adds a PROPOSAL rather than renaming an existing column. The maker
-- is the reviewer who proposes the clearance and writes the basis for it; the checker is the
-- second holder of `sanctions-pep.screen` who records it.
--
-- ## WHAT THIS ADDS, AND WHY EACH COLUMN EXISTS
--
--   `clearanceProposedByUserId`  — the MAKER. Nullable, and it must be: every match on every
--                                  install was decided before this existed, and inventing a
--                                  proposer for a sanctions decision is the lie the column exists
--                                  to prevent.
--   `clearanceProposedAt`        — when. Paired with its actor by a CHECK, below.
--   `clearanceProposalReason`    — the proposer's basis. SEPARATE from `reviewReason`, which is
--                                  the CHECKER's: collapsing them would let the second person's
--                                  justification be the first person's, which is a four-eyes
--                                  control satisfied by copying the cell beside you.
--   `combinedDutyActId`          — the escape column, so a declared one-person office can do both
--                                  halves WITH THE ACT RECORDED. All sixteen existing pairs carry
--                                  one; a seventeenth without it would be the one pair a COMBINED
--                                  office could not perform at all.
--
-- ## THE CHECK IS THE SIBLING SHAPE, AND IT IS VACUOUS FOR A CONFIRMATION BY CONSTRUCTION
--
-- Read off pg_get_constraintdef for RetentionScheduleItem_maker_checker_distinct rather than
-- retyped from a template. `clearanceProposedByUserId` is written on the CLEARANCE path alone, so
-- a `confirmed` row carries NULL there and the first clause lets it through — the conditionality
-- is in which rows carry a maker, not in the predicate. A predicate that tested `status` would be
-- a second home for the rule the service already owns.

ALTER TABLE "ScreeningMatch"
  ADD COLUMN "clearanceProposedByUserId" TEXT,
  ADD COLUMN "clearanceProposedAt" TIMESTAMP(3),
  ADD COLUMN "clearanceProposalReason" TEXT,
  ADD COLUMN "combinedDutyActId" TEXT;

ALTER TABLE "ScreeningMatch"
  ADD CONSTRAINT "ScreeningMatch_clearanceProposedByUserId_fkey"
  FOREIGN KEY ("clearanceProposedByUserId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- `onDelete: Restrict` EXPLICITLY, like all sixteen siblings: Prisma's default for an optional
-- relation is `SetNull`, and a nulled escape column would silently turn a declared combined act
-- back into an unexplained self-clearance of a sanctions hit.
ALTER TABLE "ScreeningMatch"
  ADD CONSTRAINT "ScreeningMatch_combinedDutyActId_fkey"
  FOREIGN KEY ("combinedDutyActId") REFERENCES "CombinedDutyAct"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ScreeningMatch"
  ADD CONSTRAINT "ScreeningMatch_maker_checker_distinct"
  CHECK (
    ("clearanceProposedByUserId" IS NULL)
    OR ("reviewedByUserId" IS NULL)
    OR ("reviewedByUserId" <> "clearanceProposedByUserId")
    OR ("combinedDutyActId" IS NOT NULL)
  );

-- A PROPOSAL CARRIES ITS DATE AND ITS BASIS, OR IT IS NOT A PROPOSAL.
--
-- Three columns written by one service call, so this is the shape `RetentionScheduleItem` learned:
-- an actor with no date (or a date with no actor) is a half-written control event, and the three
-- move together or not at all. VALID rather than NOT VALID, and that IS measured — every existing
-- row comes out of this migration with all three NULL, which assertion (4) below proves on the
-- database this runs against rather than claiming it in a comment.
ALTER TABLE "ScreeningMatch"
  ADD CONSTRAINT "ScreeningMatch_clearance_proposal_is_whole"
  CHECK (
    (
      "clearanceProposedByUserId" IS NULL
      AND "clearanceProposedAt" IS NULL
      AND "clearanceProposalReason" IS NULL
    )
    OR (
      "clearanceProposedByUserId" IS NOT NULL
      AND "clearanceProposedAt" IS NOT NULL
      AND "clearanceProposalReason" IS NOT NULL
      AND length(btrim("clearanceProposalReason")) >= 10
    )
  );

CREATE INDEX "ScreeningMatch_combinedDutyActId_idx"
  ON "ScreeningMatch"("combinedDutyActId");

-- ============================================================================================
-- ASSERTIONS
-- ============================================================================================
DO $$
DECLARE
  n   INTEGER;
  def TEXT;
  u   TEXT;
  org TEXT;
  kyc TEXT;
BEGIN
  -- (1) The composite tenant foreign keys are all still there.
  SELECT count(*) INTO n FROM pg_constraint
   WHERE contype = 'f' AND conname LIKE '%\_same\_org\_fkey';
  IF n < 13 THEN
    RAISE EXCEPTION 'composite tenant FKs: only % remain, expected at least 13 - this migration dropped tenancy constraints', n;
  END IF;

  -- (2) THE PAIR COUNT MOVED FROM 16 TO 17, which is the whole point and is the one thing a reader
  --     would check. `maker-checker-pairs.e2e-spec.ts` derives its expected SET from
  --     `pg_constraint` in both directions, so this number and that spec cannot disagree for long
  --     - but a migration that silently failed to add the constraint would leave the proposal
  --     columns enforcing nothing, which is the "separated in appearance only" defect the
  --     sixteenth pair's migration was written about.
  SELECT count(*) INTO n FROM pg_constraint WHERE conname LIKE '%maker\_checker%';
  IF n <> 17 THEN
    RAISE EXCEPTION 'expected 17 maker/checker constraints after this migration, found %', n;
  END IF;

  -- (3) THE PREDICATE NAMES ALL THREE COLUMNS. A CHECK loosened to `TRUE OR (...)` still exists
  --     and still names its columns, which is why the sibling learned to assert the DEFINITION and
  --     then prove the refusal separately - test (5) below.
  SELECT pg_get_constraintdef(oid) INTO def FROM pg_constraint
   WHERE conname = 'ScreeningMatch_maker_checker_distinct';
  IF def IS NULL THEN
    RAISE EXCEPTION 'ScreeningMatch_maker_checker_distinct does not exist';
  END IF;
  IF def NOT LIKE '%clearanceProposedByUserId%'
     OR def NOT LIKE '%reviewedByUserId%'
     OR def NOT LIKE '%combinedDutyActId%' THEN
    RAISE EXCEPTION 'the maker/checker predicate no longer names all three columns - it reads %', def;
  END IF;

  -- (4) ZERO ROWS CHANGED, AND NO EXISTING DECISION IS RE-ATTRIBUTED. Every pre-existing match
  --     comes out with all four new columns NULL, which is the honest state: the clearance it may
  --     already carry was recorded by one person under the old rule, and that is what happened.
  SELECT count(*) INTO n FROM "ScreeningMatch"
   WHERE "clearanceProposedByUserId" IS NOT NULL
      OR "clearanceProposedAt" IS NOT NULL
      OR "clearanceProposalReason" IS NOT NULL
      OR "combinedDutyActId" IS NOT NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION '% ScreeningMatch row(s) came out of this migration carrying a proposal - nothing here writes one', n;
  END IF;

  -- (5) THE REFUSAL IS PROVEN BY ATTEMPTING IT, in a rolled-back sub-transaction, because a
  --     constraint that exists and refuses nothing is the failure mode the sibling measured. Needs
  --     a real user, a real office and a real KYC file, so it SAYS SO where the seed has not run
  --     rather than passing quietly.
  SELECT id INTO u FROM "User" LIMIT 1;
  SELECT id INTO org FROM "Organization" WHERE "type" = 'BROKERAGE_OFFICE' LIMIT 1;
  SELECT id INTO kyc FROM "KYCRecord" LIMIT 1;
  IF u IS NULL OR org IS NULL OR kyc IS NULL THEN
    RAISE NOTICE 'refusal NOT proven: no user, no brokerage office or no KYC record exists yet (run the seed). The constraint is in place; this probe needs rows.';
  ELSE
    BEGIN
      INSERT INTO "ScreeningMatch"
        (id, "organizationId", "kycRecordId", "entrySource", "entryFullName",
         "subjectName", "subjectCanonical", "matchType", "status",
         "clearanceProposedByUserId", "clearanceProposedAt", "clearanceProposalReason",
         "reviewedByUserId", "reviewedAt", "reviewReason")
      VALUES
        (gen_random_uuid()::text, org, kyc, 'probe', 'probe entry',
         'probe subject', 'probe subject ' || gen_random_uuid()::text, 'exact', 'cleared',
         u, now(), 'probe proposal basis, ten or more',
         u, now(), 'probe clearance basis, ten or more');
      RAISE EXCEPTION 'A SELF-CLEARED sanctions match was accepted - the maker/checker constraint refuses nothing';
    EXCEPTION
      WHEN check_violation THEN
        RAISE NOTICE 'refusal proven: one person cannot both propose and record a false-positive clearance';
    END;
  END IF;

  RAISE NOTICE 'screening clearance: proposal columns, escape column and CHECK added; 17 maker/checker constraints';
END $$;
