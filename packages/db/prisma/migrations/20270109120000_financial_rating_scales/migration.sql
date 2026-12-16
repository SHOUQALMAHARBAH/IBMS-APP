-- MESSAGE 74 ROW 7i — THE FINANCIAL-STRENGTH SCALES, ONE PER RATING AGENCY.
--
-- 🔴 AND THE SHARPER HALF IS THAT THE AGENCY WAS NEVER SETTABLE. `Insurer.ratingAgencyId` has
-- existed since module 0-ب item (e), `UpdateInsurerDto` accepts it, and NO SCREEN rendered a
-- control for it — measured 2026-12-16. So every rating in the product is a bare symbol with
-- nothing saying whose scale it is, and an «A» from AM Best is not an «A» from S&P: AM Best's A
-- is its third grade, S&P's is its sixth. A grade without its agency is not a weaker fact, it is
-- a different one.
--
-- ⚠️ THIS IS NOT ONE OF THE ELEVEN provider vocabularies and carries no `nameEn`/`nameAr` and no
-- description. A rating symbol has no Arabic — «AA-» is the agency's published notation, and
-- transliterating it would invent a second name for a value whose whole point is that it is
-- quoted exactly. What a grade MEANS is the agency's own definition in the agency's own words.
--
-- ⛔ AND NOTHING IS BACK-FILLED. Every insurer carrying a rating today keeps it exactly as typed,
-- with no agency attached, because nobody recorded one and inventing it would be a statement
-- about a named company's financial strength. Asserted below.

CREATE TABLE "FinancialRating" (
  "id"           TEXT         NOT NULL,
  "code"         TEXT         NOT NULL,
  "agencyCode"   TEXT         NOT NULL,
  "symbol"       TEXT         NOT NULL,
  "displayOrder" INTEGER      NOT NULL,
  "isActive"     BOOLEAN      NOT NULL DEFAULT true,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinancialRating_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FinancialRating_code_key" ON "FinancialRating"("code");
-- Two agencies issue grades that are SPELLED the same and are not the same grade, so the pair is
-- what is unique — `AAA` belongs to S&P and to Fitch and they are two rows.
CREATE UNIQUE INDEX "FinancialRating_agencyCode_symbol_key"
  ON "FinancialRating"("agencyCode", "symbol");
CREATE INDEX "FinancialRating_agencyCode_idx" ON "FinancialRating"("agencyCode");

-- ⛔ NO ROW-LEVEL SECURITY: no `organizationId`, so it is not tenant-scoped and a policy on it
-- would match nothing for ever. A PLATFORM catalogue, like the eleven.

DO $$
DECLARE
  idx   INTEGER;
  rated INTEGER;
BEGIN
  SELECT count(*) INTO idx
    FROM pg_indexes
   WHERE tablename = 'FinancialRating'
     AND indexname IN (
       'FinancialRating_code_key',
       'FinancialRating_agencyCode_symbol_key',
       'FinancialRating_agencyCode_idx'
     );
  IF idx <> 3 THEN
    RAISE EXCEPTION 'expected all three indexes on FinancialRating, found %', idx;
  END IF;

  -- The ratings already recorded are untouched, which is what «nothing is back-filled» means
  -- here: this migration adds no column to `Insurer` and must not have changed one.
  SELECT count(*) INTO rated
    FROM "Insurer"
   WHERE "financialStrengthRating" IS NOT NULL
     AND "ratingAgencyId" IS NOT NULL;
  IF rated <> 0 THEN
    RAISE EXCEPTION
      'an agency is attached to % rating(s) already; nobody recorded one and this migration attaches none',
      rated;
  END IF;
END $$;
