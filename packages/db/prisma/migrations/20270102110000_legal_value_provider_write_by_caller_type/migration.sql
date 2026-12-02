-- OWNER DECISION 135 ITEM 4, ANSWERED PROPERLY — THE DATABASE READS THE CALLER'S ORGANIZATION TYPE.
--
-- `20270102100000`, an hour earlier, opened the provider's write with a policy keyed on the session
-- being UNSCOPED: `coalesce(current_setting('app.current_org_id', true), '') = ''`. That works, and
-- it is replaced here because it was the weaker of two answers and the stronger one costs nothing.
--
-- ## WHY THE FIRST ANSWER WAS WEAKER, IN ITS OWN TERMS
--
-- It made the right to enter an instrument figure a property of **how the request was plumbed**
-- rather than of **who the caller is**. To reach it the service had to run inside
-- `OrgContextService.runUnscoped`, and that would have cost two things:
--
--   * a THIRD member of a closed union whose whole purpose is that a bypass has to be argued for;
--   * and two declared exceptions in `unscoped-escape-hatches.inventory.spec.ts`, which today
--     asserts that no bypass block **writes anything** and that every one lives in authentication
--     or organization resolution. Both assertions are strong, both would have had to be weakened,
--     and the next person would have had the precedent.
--
-- ⟶ So the condition is moved to the fact it was always standing in for: the caller's
--   organization is the PROVIDER. Postgres can read that — `Organization.type` is one join away
--   from the session variable every other policy on every other table already depends on.
--
-- ## AND IT IS STRICTLY STRONGER, WHICH IS THE POINT
--
-- The hole the first policy was shaped to avoid is that `organizationId` carries
-- `DEFAULT current_setting('app.current_org_id', true)` but a caller is not obliged to use the
-- default: an office passing `organizationId: null` explicitly would be inserting a row that reads
-- as the instrument's own. `tenantScopeExtension.stampCreate` says in its own words that it will
-- «never overwrite an explicitly supplied org», so nothing above the database closes that.
--
--   * old policy: refused, because an office request always has `app.current_org_id` SET.
--   * new policy: refused, because the office's own `Organization.type` is `BROKERAGE_OFFICE`.
--
-- The new one also refuses a request that is unscoped for some unrelated reason, which the old one
-- permitted — and it is checked against the caller's identity rather than against a plumbing
-- detail that a future refactor of the extension could change without anybody reading this file.
--
-- ⛔ DECISION 123 CRITERION 7 IS THEREFORE ENFORCED IN THE DATABASE AND NOT ONLY IN A SERVICE:
-- «مكتب يحاول إضافة قيمة من قيم التعليمات ⟵ يُرفَض», whatever route it calls and whatever
-- permission it holds. The service's caller-type check and the PLATFORM permission code stay —
-- three layers, the same three `OrganizationStandingService` uses — but this is the one that holds
-- when the other two are wrong.
--
-- ## ⛔ THE MIGRATION-ROLE POLICY IS UNTOUCHED
--
-- `LegalValue_provider_rows_writable_by_owner` is how the SEED writes the thirteen figures, and the
-- seed runs with no `app.current_org_id` and no Organization row to join to. Dropping it would make
-- `db:seed` unable to insert an instrument figure at all.

DROP POLICY "LegalValue_provider_rows_writable_when_unscoped" ON "LegalValue";

CREATE POLICY "LegalValue_provider_rows_writable_by_the_provider" ON "LegalValue"
  FOR ALL
  USING (
    "organizationId" IS NULL
    AND EXISTS (
      SELECT 1 FROM "Organization" o
       WHERE o."id" = current_setting('app.current_org_id', true)
         AND o."type" = 'PROVIDER'
    )
  )
  WITH CHECK (
    "organizationId" IS NULL
    AND EXISTS (
      SELECT 1 FROM "Organization" o
       WHERE o."id" = current_setting('app.current_org_id', true)
         AND o."type" = 'PROVIDER'
    )
  );

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- PROVEN BY ATTEMPTING IT, in both directions, with real organizations — AND AS `ibms_app`.
--
-- 🔴 THE FIRST VERSION OF THIS PROBE REFUSED THIS MIGRATION, AND IT WAS RIGHT TO. It varied only
-- the session variable and ran as the migration role, so the office probe INSERTED the figure and
-- the block raised «AN OFFICE INSERTED AN INSTRUMENT FIGURE». The cause is not the new policy: RLS
-- policies are PERMISSIVE and therefore OR'd, and `LegalValue_provider_rows_writable_by_owner`
-- grants the migration role a blanket write to any NULL-org row — which the seed needs. So while
-- running as the owner, NO session variable can make that write fail, and the probe was measuring
-- a role whose answer is always yes.
--
-- ⟶ `SET LOCAL ROLE ibms_app` is therefore load-bearing. That is the role the api connects as, it
--   owns nothing, and it is the only role whose experience this migration is about. A proof of a
--   refusal performed by a role that is exempt from the refusal is not a proof.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  n           INTEGER;
  refused     BOOLEAN;
  provider_id TEXT;
  office_id   TEXT;
BEGIN
  SELECT count(*) INTO n FROM pg_policies WHERE tablename = 'LegalValue';
  IF n <> 4 THEN
    RAISE EXCEPTION 'legal values: expected 4 RLS policies after replacing one, found %', n;
  END IF;

  SELECT count(*) INTO n FROM pg_policies
   WHERE tablename = 'LegalValue'
     AND policyname = 'LegalValue_provider_rows_writable_by_the_provider'
     AND qual LIKE '%PROVIDER%' AND with_check LIKE '%PROVIDER%';
  IF n <> 1 THEN
    RAISE EXCEPTION 'legal values: the provider-write policy does not test the caller organization TYPE in BOTH directions';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ibms_app') THEN
    RAISE EXCEPTION
      'Role "ibms_app" does not exist, so this migration cannot prove what it claims: the policy it adds is about the role the api connects as, and the migration role is exempt from it. Create it with "npm run db:provision-app-role" and re-run.';
  END IF;

  SELECT "id" INTO provider_id FROM "Organization" WHERE "type" = 'PROVIDER' LIMIT 1;
  SELECT "id" INTO office_id   FROM "Organization" WHERE "type" = 'BROKERAGE_OFFICE' LIMIT 1;

  IF provider_id IS NOT NULL AND office_id IS NOT NULL THEN
    -- 1 — AN OFFICE SESSION CANNOT INSERT AN INSTRUMENT FIGURE, even naming `organizationId` NULL
    --     explicitly, which is the hole this policy exists to close.
    SET LOCAL ROLE ibms_app;
    PERFORM set_config('app.current_org_id', office_id, true);
    refused := false;
    BEGIN
      INSERT INTO "LegalValue"
        ("id","organizationId","code","name","kind","numericValue","sourceType",
         "sourceInstrument","sourceArticle","sourcePrintedPage","effectiveFrom","updatedAt")
      VALUES
        ('probe-office-write', NULL, 'probe.caller.type', 'probe', 'MONEY_JOD', 1, 'INSTRUMENT',
         'probe instrument', '1', 1, DATE '2026-01-01', now());
    EXCEPTION WHEN others THEN refused := true;
    END;
    IF NOT refused THEN
      RAISE EXCEPTION 'AN OFFICE INSERTED AN INSTRUMENT FIGURE -- decision 123 criterion 7 is not enforced, and an office can speak with the instrument''s authority';
    END IF;

    -- 2 — AND THE PROVIDER'S OWN SESSION CAN, or decision 135 is unbuildable.
    PERFORM set_config('app.current_org_id', provider_id, true);
    INSERT INTO "LegalValue"
      ("id","organizationId","code","name","kind","numericValue","sourceType",
       "sourceInstrument","sourceArticle","sourcePrintedPage","effectiveFrom","updatedAt")
    VALUES
      ('probe-provider-write', NULL, 'probe.caller.type', 'probe', 'MONEY_JOD', 1, 'INSTRUMENT',
       'probe instrument', '1', 1, DATE '2026-01-01', now());

    SELECT count(*) INTO n FROM "LegalValue" WHERE "id" = 'probe-provider-write';
    IF n <> 1 THEN
      RAISE EXCEPTION 'the provider could not insert an instrument figure -- decision 135 has no write path';
    END IF;

    DELETE FROM "LegalValue" WHERE "id" = 'probe-provider-write';
    PERFORM set_config('app.current_org_id', '', true);
    RESET ROLE;

    IF (SELECT count(*) FROM "LegalValue" WHERE "code" = 'probe.caller.type') <> 0 THEN
      RAISE EXCEPTION 'a probe row survived its own cleanup';
    END IF;

    RAISE NOTICE 'LegalValue provider write proven: an office session is refused even naming organizationId NULL, and the provider session succeeds';
  ELSE
    RAISE NOTICE 'LegalValue provider write: both organization types were not present, so the pair of probes did not run (shape still asserted)';
  END IF;
END $$;
