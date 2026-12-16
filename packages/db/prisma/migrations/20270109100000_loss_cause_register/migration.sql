-- MESSAGE 74 ROW 7g — THE CAUSE A LOSS IS REGISTERED UNDER, AS A CATEGORY BESIDE THE NARRATIVE.
--
-- `Claim.causeOfLoss` is free text and stays free text and stays REQUIRED. It is
-- HIGHLY_CONFIDENTIAL by classification — `claim.config.ts` records that it «may describe a
-- medical event or name an injured person», which is why the audit snapshot stores its PRESENCE
-- and never its content. A closed list cannot hold that sentence, and replacing it would throw
-- away the thing an adjuster reads.
--
-- ⟶ `causeOfLossCode` is the thing a REPORT groups by. Row 7c's two levels, one record.
--
-- ⚠️ IT IS A CODE, NOT A FOREIGN KEY. A retired cause must go on reading correctly on every claim
-- already registered under it, and a relation would put the register in the claim's read path.
-- That is how every other reference value on a record here is stored.
--
-- ⛔ AND THE COLUMN IS NULLABLE WITH NO DEFAULT. Every claim registered before today has no
-- category and inventing one would be a judgement about somebody's loss that nobody made; the
-- narrative on those rows is unchanged and is still the whole record.

-- ---------------------------------------------------------------------------
-- 1. The register. The tenth provider-maintained list, shaped like the other nine.
-- ---------------------------------------------------------------------------
CREATE TABLE "LossCause" (
  "id"            TEXT        NOT NULL,
  "code"          TEXT        NOT NULL,
  "nameEn"        TEXT        NOT NULL,
  "nameAr"        TEXT        NOT NULL,
  "descriptionAr" TEXT,
  "displayOrder"  INTEGER     NOT NULL,
  "isActive"      BOOLEAN     NOT NULL DEFAULT true,
  "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LossCause_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LossCause_code_key" ON "LossCause"("code");

-- The same CHECK the other nine carry since `20261130100000`: where a value carries no
-- consequence the description SAYS so, and here that sentence is load-bearing — it is where each
-- row states that the category is for reporting and decides no coverage question.
ALTER TABLE "LossCause" ADD CONSTRAINT "LossCause_description_required"
  CHECK ("descriptionAr" IS NOT NULL AND btrim("descriptionAr") <> '');

-- ⛔ NO ROW-LEVEL SECURITY, and that is a measurement rather than an omission: `LossCause` carries
-- no `organizationId`, so it is not tenant-scoped — `tenantScopeExtension` decides whether to set
-- `app.current_org_id` by that column, and a policy on a table without one matches nothing for
-- ever (`ibms-brain` CLAUDE.md, constraint 2). It is a PLATFORM catalogue, like the other nine.

-- ---------------------------------------------------------------------------
-- 2. The claim's category.
-- ---------------------------------------------------------------------------
ALTER TABLE "Claim" ADD COLUMN "causeOfLossCode" TEXT;

-- ---------------------------------------------------------------------------
-- 3. Assertions. A migration that silently did nothing is the thing these catch.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  checks  INTEGER;
  cols    INTEGER;
  claims  INTEGER;
BEGIN
  SELECT count(*) INTO checks
    FROM pg_constraint
   WHERE conname = 'LossCause_description_required';
  IF checks <> 1 THEN
    RAISE EXCEPTION 'LossCause_description_required did not land (found %)', checks;
  END IF;

  SELECT count(*) INTO cols
    FROM information_schema.columns
   WHERE table_name = 'Claim' AND column_name = 'causeOfLossCode';
  IF cols <> 1 THEN
    RAISE EXCEPTION 'Claim.causeOfLossCode did not land (found %)', cols;
  END IF;

  -- ⚠️ AND NOTHING IS BACK-FILLED, asserted rather than trusted: every existing claim must come
  -- out of this migration with a NULL category. A back-fill here would be a judgement about
  -- somebody's loss that nobody made.
  SELECT count(*) INTO claims FROM "Claim" WHERE "causeOfLossCode" IS NOT NULL;
  IF claims <> 0 THEN
    RAISE EXCEPTION 'causeOfLossCode is set on % claim(s); this migration back-fills nothing', claims;
  END IF;
END $$;
