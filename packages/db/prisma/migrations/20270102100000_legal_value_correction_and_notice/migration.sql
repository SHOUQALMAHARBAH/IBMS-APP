-- OWNER DECISION 135 — THE PROVIDER ENTERS AN INSTRUMENT FIGURE FROM A SCREEN, AND CORRECTS ONE.
--
-- Decision 123 built `LegalValue` and left two things to this migration, both named in decision
-- 135's own «ما يلزم قبل البناء» table:
--
--   * item 5, which the owner CLOSED the same day: «لو إحنا دخّلنا رقم غلط، في عملية تعديل للقيمة
--     عادي … لا شخص ثانٍ يعتمد» — so a correction is one press, with no second approver. And
--     decision 123's third condition is OLDER and therefore governs HOW: «التغييرُ يُضاف ولا
--     يُمحى». ⟶ The wrong row stays, MARKED, and the right one takes its place from the SAME
--     `effectiveFrom`.
--
--   * item 4, left to the engineer: *«حساب التطبيق مرفوض على صفّ المزوّد. ما أصغر تغيير يفتحه
--     لمشغّل المنصّة وحده، ويبقيه مرفوضاً لكل مكتب؟»* — answered below by a FOURTH policy keyed on
--     the session being UNSCOPED, which is a state no office request can ever be in.
--
-- ## 🔴 WHY A CORRECTION IS NOT `effectiveTo`, WHICH IS THE WHOLE DISTINCTION
--
-- `effectiveTo` means *the instrument changed and this figure stopped being the law that day*. A
-- corrected row never WAS the law for one minute — we typed it wrong. Closing it with `effectiveTo`
-- would put a figure nobody ever owed into the dated history that criterion 3 reads an old
-- transaction against, and that read is the one thing this table exists for. Two states, two
-- columns, and `inForceOn` excludes a corrected row by `correctedAt IS NULL`.
--
-- ## AND BOTH PARTIAL UNIQUES HAD TO LEARN ABOUT IT
--
-- The right row and the wrong row both carry `effectiveTo IS NULL` by construction — they share an
-- `effectiveFrom` and neither has been superseded. So without `AND "correctedAt" IS NULL` on both
-- indexes the correction this migration exists for is unINSERTable. Proven in the DO block.
--
-- ## ⛔ NOTHING IS BACK-FILLED AND NOTHING IS NARROWED
--
-- Three nullable columns, one nullable self-reference, one new table. Measured before writing:
-- every existing row has `correctedAt IS NULL` by definition of a new column, so every existing
-- row stays exactly as in force as it was. No column is dropped, renamed or narrowed.

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 1. THE CORRECTION MARK — decision 173 row 4 renders exactly these three columns
--    («صُحِّح في {التاريخ}، صحّحه {الاسم}»), which is why the NAME is stored and not only the id:
--    a corrector who left the office is unrecoverable from a uuid, the same reasoning as
--    `DeclaredAct.actorNameShown`.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE "LegalValue"
  ADD COLUMN "correctedAt"          TIMESTAMP(3),
  ADD COLUMN "correctedByUserId"    TEXT,
  ADD COLUMN "correctedByNameShown" TEXT,
  ADD COLUMN "correctsLegalValueId" TEXT;

ALTER TABLE "LegalValue"
  ADD CONSTRAINT "LegalValue_corrects_fkey"
  FOREIGN KEY ("correctsLegalValueId") REFERENCES "LegalValue"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- A row may be corrected ONCE. A second correction corrects the CORRECTION, which is a chain and
-- reads correctly; two rows claiming to replace the same row is a history with two answers.
CREATE UNIQUE INDEX "LegalValue_correctsLegalValueId_key"
  ON "LegalValue" ("correctsLegalValueId");

-- ALL THREE MOVE TOGETHER. A mark with no author is a correction nobody can be asked about, and
-- decision 173 row 4's sentence names both the date and the name — so a half-filled mark is a
-- sentence that cannot be rendered.
ALTER TABLE "LegalValue"
  ADD CONSTRAINT "LegalValue_correction_mark_is_whole"
  CHECK (
    (
      "correctedAt" IS NULL
      AND "correctedByUserId" IS NULL
      AND "correctedByNameShown" IS NULL
    )
    OR (
      "correctedAt" IS NOT NULL
      AND "correctedByUserId" IS NOT NULL
      AND "correctedByNameShown" IS NOT NULL
      AND length(btrim("correctedByNameShown")) > 0
    )
  );

-- A row that REPLACES another is itself not a corrected row, and a corrected row does not replace
-- anything. Without this one row could be both halves of its own correction.
ALTER TABLE "LegalValue"
  ADD CONSTRAINT "LegalValue_correction_is_not_self_referential"
  CHECK ("correctsLegalValueId" IS NULL OR "correctsLegalValueId" <> "id");

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 2. BOTH PARTIAL UNIQUES EXCLUDE A CORRECTED ROW.
--
--    Dropped and recreated rather than altered: Postgres has no `ALTER INDEX ... SET WHERE`.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
DROP INDEX "LegalValue_one_current_provider_row_per_code";
DROP INDEX "LegalValue_one_current_office_row_per_code";

CREATE UNIQUE INDEX "LegalValue_one_current_provider_row_per_code"
  ON "LegalValue" ("code")
  WHERE "organizationId" IS NULL AND "effectiveTo" IS NULL AND "correctedAt" IS NULL;
CREATE UNIQUE INDEX "LegalValue_one_current_office_row_per_code"
  ON "LegalValue" ("organizationId", "code")
  WHERE "organizationId" IS NOT NULL AND "effectiveTo" IS NULL AND "correctedAt" IS NULL;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 3. 🔴 DECISION 135 ITEM 4 — THE WRITE PATH FOR THE PLATFORM OPERATOR, AND ONLY THEM.
--
--    The three existing policies are: the office's own rows (read+write), the provider's rows
--    READABLE by every office, and the provider's rows writable BY THE MIGRATION ROLE ALONE. So
--    the application account cannot insert an instrument figure at all, which is why decision 135
--    could not be built when `LegalValue` landed.
--
--    ⛔ THE OBVIOUS POLICY IS A HOLE, and it is worth writing down. A policy saying merely
--    `WITH CHECK ("organizationId" IS NULL)` for the application role would let ANY office insert
--    a provider row, by passing `organizationId: null` explicitly — the column default fills the
--    caller's own office, but a caller is not obliged to use the default. That is criterion 7
--    («مكتب يحاول إضافة قيمة من قيم التعليمات ⟵ يُرفَض») reopened by the fix for item 4.
--
--    ⟶ SO THE POLICY IS KEYED ON THE SESSION BEING UNSCOPED. An office request ALWAYS has
--      `app.current_org_id` set — `tenantScopeExtension` opens a transaction and `SET LOCAL`s it
--      around every single query, and RLS on every other table depends on that being true. A
--      request with it unset is one that went through `OrgContextService.runUnscoped`, whose
--      reason union is CLOSED and whose third member exists for this route.
--
--    THREE LAYERS, none of which is this policy alone: the route carries a PLATFORM permission
--    code, the service checks the caller's organization TYPE is PROVIDER, and this policy refuses
--    the write from any scoped session. The same three `OrganizationStandingService` uses.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
CREATE POLICY "LegalValue_provider_rows_writable_when_unscoped" ON "LegalValue"
  FOR ALL
  USING (
    "organizationId" IS NULL
    AND coalesce(current_setting('app.current_org_id', true), '') = ''
  )
  WITH CHECK (
    "organizationId" IS NULL
    AND coalesce(current_setting('app.current_org_id', true), '') = ''
  );

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 4. ONE OFFICE HAS BEEN TOLD ABOUT ONE FIGURE — criterion 5, «مرّة واحدة».
--
--    Shaped exactly like `OfficePermissionDismissal`, which answers the same question for
--    decision 131's «جديدة» mark. The bell has no table because every other source is a live
--    count of work still waiting; a changed instrument figure is not work (decision 135's own
--    «ولا يُلمَس الكود»), so it is an EVENT and an event needs something to say it was seen.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE "OfficeLegalValueNotice" (
  "id"                      TEXT NOT NULL,
  "organizationId"          TEXT NOT NULL DEFAULT current_setting('app.current_org_id', true),
  "legalValueId"            TEXT NOT NULL,
  "acknowledgedByUserId"    TEXT NOT NULL,
  "acknowledgedByNameShown" TEXT NOT NULL,
  "acknowledgedAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OfficeLegalValueNotice_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "OfficeLegalValueNotice"
  ADD CONSTRAINT "OfficeLegalValueNotice_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OfficeLegalValueNotice"
  ADD CONSTRAINT "OfficeLegalValueNotice_legalValueId_fkey"
  FOREIGN KEY ("legalValueId") REFERENCES "LegalValue"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OfficeLegalValueNotice"
  ADD CONSTRAINT "OfficeLegalValueNotice_acknowledgedByUserId_fkey"
  FOREIGN KEY ("acknowledgedByUserId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "OfficeLegalValueNotice_organizationId_legalValueId_key"
  ON "OfficeLegalValueNotice" ("organizationId", "legalValueId");
CREATE INDEX "OfficeLegalValueNotice_organizationId_idx"
  ON "OfficeLegalValueNotice" ("organizationId");

ALTER TABLE "OfficeLegalValueNotice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OfficeLegalValueNotice" FORCE ROW LEVEL SECURITY;

CREATE POLICY "OfficeLegalValueNotice_tenant_isolation" ON "OfficeLegalValueNotice"
  USING ("organizationId" = current_setting('app.current_org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 5. ASSERTIONS AND PROOFS. `db:divergence` cannot see a partial index, a policy or a CHECK, so
--    each is asserted here — and the two properties this migration EXISTS for are PROVEN by
--    attempting them, not asserted by shape.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  n       INTEGER;
  refused BOOLEAN;
  org     TEXT;
BEGIN
  -- 5.1 — RLS enabled AND forced on the new table, with exactly one policy.
  SELECT count(*) INTO n FROM pg_class
   WHERE oid = '"OfficeLegalValueNotice"'::regclass
     AND relrowsecurity AND relforcerowsecurity;
  IF n <> 1 THEN
    RAISE EXCEPTION 'legal-value notices: RLS is not both ENABLED and FORCED';
  END IF;

  SELECT count(*) INTO n FROM pg_policies WHERE tablename = 'OfficeLegalValueNotice';
  IF n <> 1 THEN
    RAISE EXCEPTION 'legal-value notices: expected exactly 1 RLS policy, found %', n;
  END IF;

  -- 5.2 — `LegalValue` now carries FOUR policies, and the new one is NOT role-restricted (it is
  --       for the application account) while still naming the unscoped condition. A policy
  --       missing that condition would hand every office the provider's write.
  SELECT count(*) INTO n FROM pg_policies WHERE tablename = 'LegalValue';
  IF n <> 4 THEN
    RAISE EXCEPTION 'legal values: expected exactly 4 RLS policies after this migration, found %', n;
  END IF;

  SELECT count(*) INTO n FROM pg_policies
   WHERE tablename = 'LegalValue'
     AND policyname = 'LegalValue_provider_rows_writable_when_unscoped'
     AND qual LIKE '%app.current_org_id%'
     AND with_check LIKE '%app.current_org_id%';
  IF n <> 1 THEN
    RAISE EXCEPTION 'legal values: the unscoped-write policy does not test app.current_org_id in BOTH directions -- an office could insert an instrument figure';
  END IF;

  -- 5.3 — BOTH partial uniques exist and BOTH now exclude a corrected row.
  --
  --       ⚠️ THE PATTERN CARRIES THE QUOTES, AND THE FIRST VERSION DID NOT — this assertion
  --       refused its own migration reading «0 of 2», because Postgres normalises an index
  --       definition with every identifier quoted: the stored text is `("correctedAt" IS NULL)`,
  --       never the bare column name this was first written against. The guard worked against
  --       its author, which is the argument for proving a property in the migration rather than
  --       trusting its shape.
  SELECT count(*) INTO n FROM pg_indexes
   WHERE tablename = 'LegalValue'
     AND indexname IN ('LegalValue_one_current_provider_row_per_code',
                       'LegalValue_one_current_office_row_per_code')
     AND indexdef LIKE '%"correctedAt" IS NULL%';
  IF n <> 2 THEN
    RAISE EXCEPTION 'legal values: % of 2 current-row uniques exclude a corrected row -- the correction this migration exists for would be unINSERTable', n;
  END IF;

  -- 5.4 — PROVEN, NOT ASSERTED: a correction sits beside the row it replaces, with the SAME
  --       `effectiveFrom` and both `effectiveTo IS NULL`, and the half-filled mark is refused.
  SELECT "id" INTO org FROM "Organization" LIMIT 1;
  IF org IS NOT NULL THEN
    INSERT INTO "LegalValue"
      ("id","organizationId","code","name","kind","numericValue","sourceType",
       "sourceInstrument","sourceArticle","sourcePrintedPage","effectiveFrom","updatedAt")
    VALUES
      ('probe-wrong', NULL, 'probe.correction', 'probe', 'MONEY_JOD', 2000, 'INSTRUMENT',
       'probe instrument', '1', 1, DATE '2026-01-01', now());

    -- 🔴 THE ORDER IS LOAD-BEARING, AND THIS PROBE'S FIRST VERSION HAD IT WRONG — the unique
    --    above refused it with `P2002 on (code)`. Both rows carry `effectiveTo IS NULL` and the
    --    same `effectiveFrom` by construction, so until the wrong one is MARKED there are two
    --    rows claiming to be in force and the partial unique is doing exactly its job.
    --
    -- ⟶ A CORRECTION IS THEREFORE **UPDATE-THEN-INSERT**, IN ONE TRANSACTION, never the other way
    --   round. `LegalValueService.correctProviderValue` does it in that order and says so; this
    --   block is what proves the order is not a preference.
    UPDATE "LegalValue"
       SET "correctedAt" = now(), "correctedByUserId" = 'probe-user',
           "correctedByNameShown" = 'probe corrector'
     WHERE "id" = 'probe-wrong';

    INSERT INTO "LegalValue"
      ("id","organizationId","code","name","kind","numericValue","sourceType",
       "sourceInstrument","sourceArticle","sourcePrintedPage","effectiveFrom",
       "correctsLegalValueId","updatedAt")
    VALUES
      ('probe-right', NULL, 'probe.correction', 'probe', 'MONEY_JOD', 2400, 'INSTRUMENT',
       'probe instrument', '1', 1, DATE '2026-01-01', 'probe-wrong', now());

    -- AND THE REVERSE ORDER IS REFUSED, which is what makes the sentence above a fact.
    refused := false;
    BEGIN
      INSERT INTO "LegalValue"
        ("id","organizationId","code","name","kind","numericValue","sourceType",
         "sourceInstrument","sourceArticle","sourcePrintedPage","effectiveFrom","updatedAt")
      VALUES
        ('probe-third', NULL, 'probe.correction', 'probe', 'MONEY_JOD', 9999, 'INSTRUMENT',
         'probe instrument', '1', 1, DATE '2026-01-01', now());
    EXCEPTION WHEN others THEN refused := true;
    END;
    IF NOT refused THEN
      RAISE EXCEPTION 'a SECOND uncorrected current provider row was accepted for one code -- the partial unique is not doing its job';
    END IF;

    SELECT count(*) INTO n FROM "LegalValue"
     WHERE "code" = 'probe.correction' AND "effectiveTo" IS NULL;
    IF n <> 2 THEN
      RAISE EXCEPTION 'a correction could not sit beside the row it replaces: found % current rows, expected 2', n;
    END IF;

    SELECT count(*) INTO n FROM "LegalValue"
     WHERE "code" = 'probe.correction' AND "effectiveTo" IS NULL AND "correctedAt" IS NULL;
    IF n <> 1 THEN
      RAISE EXCEPTION 'exactly one row must read as in force after a correction, found %', n;
    END IF;

    -- A HALF-FILLED MARK IS REFUSED — decision 173 row 4 names both the date and the name.
    refused := false;
    BEGIN
      UPDATE "LegalValue" SET "correctedAt" = now(), "correctedByUserId" = NULL,
             "correctedByNameShown" = NULL
       WHERE "id" = 'probe-right';
    EXCEPTION WHEN others THEN refused := true;
    END;
    IF NOT refused THEN
      RAISE EXCEPTION 'a correction mark with no author was accepted -- «صحّحه {الاسم}» would render blank';
    END IF;

    -- AND A ROW CANNOT CORRECT ITSELF.
    refused := false;
    BEGIN
      UPDATE "LegalValue" SET "correctsLegalValueId" = 'probe-right' WHERE "id" = 'probe-right';
    EXCEPTION WHEN others THEN refused := true;
    END;
    IF NOT refused THEN
      RAISE EXCEPTION 'a row was allowed to correct itself';
    END IF;

    DELETE FROM "LegalValue" WHERE "id" IN ('probe-right','probe-wrong','probe-third');
    IF (SELECT count(*) FROM "LegalValue" WHERE "code" = 'probe.correction') <> 0 THEN
      RAISE EXCEPTION 'a probe row survived its own cleanup';
    END IF;

    RAISE NOTICE 'LegalValue correction proven: the pair coexists, one reads as in force, a half-filled mark is refused, self-correction is refused';
  END IF;
END $$;
