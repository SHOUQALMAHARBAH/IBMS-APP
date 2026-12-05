-- ============================================================================
-- OWNER DECISION 173 ROW 22 — «رقم مجمّع من كل المكاتب، بلا أسماء ولا تفاصيل.»
--
-- The provider's view of decision 126's declarations: ONE aggregate figure across every office,
-- with no names and no details. Decision 126 element 8 states the same split in its own words —
-- «يظهر في تقريرِ امتثالِ المكتبِ مفصَّلاً، وعند المزوّدِ رقماً مجمَّعاً فقط».
--
-- ============================================================================
-- WHY A VIEW AND NOT A FILTERED QUERY
-- ============================================================================
-- `DeclaredActRepository.countBySite()` already exists and its own header records that the provider
-- surface was deliberately deferred. MEASURED 2 December 2026: that method goes through
-- `this.prisma.client`, so `tenantScopeExtension` scopes it to the CALLER's office — which for a
-- platform operator is the provider organization, holding zero declarations. So the existing method
-- answers the OFFICE's aggregate and cannot answer hers.
--
-- Crossing the boundary in the application would mean either a third `UnscopedReason` — refused,
-- see below — or a hand-written `organizationId IS NOT NULL`-style read. Both put the boundary in a
-- code path. This is the SAME MECHANISM `InsurerDirectory` already uses, and that view's header
-- makes the argument in full:
--
--   * A filtered query needs a `select` clause to stay correct forever. Someone adds a column to a
--     shared select and a detail crosses an office boundary with every test still green.
--   * A view has no detail columns to leak. The boundary is a property of the schema, not of a
--     code path.
--
-- `security_invoker = false` (the default, stated because it IS the mechanism): the view executes
-- with its OWNER's privileges, and the owner is the table owner, who is exempt from the RLS policy
-- on `DeclaredAct`. So this view — and only this view — sees every office's rows, and it discards
-- everything but the counts before returning anything.
--
-- ============================================================================
-- WHY NOT A THIRD `UnscopedReason`
-- ============================================================================
-- `UnscopedReason` holds exactly two members, both about authentication before an office is known
-- (`auth-bootstrap`, `subdomain-resolution`), and `unscoped-escape-hatches.inventory.spec.ts`
-- asserts the union. A third for «the provider reads an aggregate» would hand the application a
-- client that can read EVERY column of EVERY office's declarations — the reason, the employee's
-- name, the transaction reference — and then rely on the service to select only counts. That is the
-- shape her «بلا أسماء ولا تفاصيل» rules out.
--
-- The same reasoning as migration `20270102110000`, one section earlier in this message: the
-- condition goes in the DATABASE, so what the application CAN ask for is already narrow.
--
-- ============================================================================
-- WHAT IT RETURNS, AND WHAT IT STRUCTURALLY CANNOT
-- ============================================================================
--   declarations  — how many declarations exist across the whole platform.
--   acts          — how many distinct acts they attach to, the same pair as row 21's second figure.
--   offices       — how many DISTINCT OFFICES have declared at all.
--
-- ⛔ NO `organizationId`, NO actor, NO reason, NO article, NO entity id, NO date. Not «omitted from
--    a select» — ABSENT FROM THE RELATION. A future caller cannot ask this view for a name, because
--    there is no column to ask for.
--
-- ⚠️ `offices` IS A COUNT AND NOT A LIST, and that distinction is the one worth guarding: a list of
--    which offices have declared under art. 15/d would tell a platform operator which competing
--    brokerages place quote requests with fewer than three insurers. A count cannot.
--
-- ⚠️ AND THE THREE FIGURES ARE PLATFORM-WIDE WITH NO PERIOD. Her row 22 asks for «رقم مجمّع» —
--    one aggregate figure — and a period would need the provider screen to choose one, which is a
--    filter on other offices' activity. The office's own report (row 21) is where the period lives.
--
-- ⚠️ A SINGLE-ROW VIEW, deliberately: no GROUP BY, so there is no per-office row to expose even by
--    accident, and the relation holds exactly one tuple whatever the data.
--
-- ⛔ NOT AUTO-UPDATABLE, AND SELECT IS THE ONLY PRIVILEGE LEFT ON IT. Two separate things, and the
--    first version of this migration asserted the first and relied on it for the second, which was
--    half right:
--
--      * Postgres refuses a write against a view whose target list is entirely aggregates
--        («Views that return aggregate functions are not automatically updatable») — VERIFIED by
--        attempting an UPDATE as `ibms_app`, and proven again in the DO block below so that an
--        `INSTEAD OF` trigger cannot quietly make it writable later.
--      * But MEASURED after the first apply, `ibms_app` held INSERT, UPDATE and DELETE on it
--        anyway, from this database's default privileges on new relations. Harmless today — the
--        refusal above is structural — and still wrong to leave: a grant that says «you may write
--        here» on a relation nobody may write is a privilege a reader has to go and disprove.
--
--    ⟶ They are REVOKED explicitly, so the catalogue says what is true.
--
-- ADDITIVE ONLY: creates one view, grants SELECT on it. No table, column, constraint or row is
-- touched, and nothing is back-filled — there is nothing to back-fill, because the view stores
-- nothing.
-- ============================================================================

CREATE VIEW "DeclaredActPlatformTotal"
  WITH (security_invoker = false) AS
SELECT
  COUNT(*)::bigint                                        AS "declarations",
  COUNT(DISTINCT ("entity", "entityId"))::bigint          AS "acts",
  COUNT(DISTINCT "organizationId")::bigint                AS "offices"
FROM "DeclaredAct";

COMMENT ON VIEW "DeclaredActPlatformTotal" IS
  'Owner decision 173 row 22 / decision 126 element 8 — the provider''s aggregate of declared acts '
  'across every office. SECURITY DEFINER by security_invoker = false, so it is exempt from '
  'DeclaredAct_tenant_isolation. Counts only: there is no organizationId, actor, reason or entity '
  'column on this relation, so no caller can ask it for one. Read by '
  'GET /provider-offices/declared-act-total on provider.office-state.read.';

-- SELECT only, and the three write privileges this database's default privileges hand out on a new
-- relation are taken back. Order matters: REVOKE ALL first, then grant the one that is intended, so
-- the end state does not depend on what the defaults happened to include.
REVOKE ALL ON "DeclaredActPlatformTotal" FROM "ibms_app";
GRANT SELECT ON "DeclaredActPlatformTotal" TO "ibms_app";

-- ============================================================================
-- AND IT IS PROVEN HERE, NOT ASSERTED IN A COMMENT
--
-- Four properties, each a way the boundary could be wrong in a direction no test above the database
-- would notice:
--
--   1. the view returns exactly ONE row, whatever is in the table;
--   2. its columns are exactly the three counts — so a later `ALTER VIEW` adding a detail column
--      has to break this assertion to land;
--   3. `ibms_app` can SELECT it — without which the feature is a 500 in production and green here;
--   4. `ibms_app` CANNOT select the underlying rows it aggregates across. This is the one that
--      matters: it proves the view is doing the crossing, and that the app role has not been handed
--      a way to read another office's declarations directly.
--   5. `ibms_app` holds SELECT and nothing else, and a write is refused even if it did — the two
--      halves of the paragraph above, each asserted separately because either could change without
--      the other.
-- ============================================================================
DO $$
DECLARE
  cols text;
  rowcount bigint;
  leaked bigint;
BEGIN
  -- 1 — exactly one row.
  SELECT COUNT(*) INTO rowcount FROM "DeclaredActPlatformTotal";
  IF rowcount <> 1 THEN
    RAISE EXCEPTION
      'DeclaredActPlatformTotal returned % rows, expected exactly 1. An aggregate with no GROUP BY '
      'is one tuple; more than one means a grouping was introduced, which is a per-office row.',
      rowcount;
  END IF;

  -- 2 — exactly the three counts, in order, and nothing else.
  SELECT string_agg(column_name, ',' ORDER BY ordinal_position) INTO cols
    FROM information_schema.columns
   WHERE table_name = 'DeclaredActPlatformTotal';
  IF cols <> 'declarations,acts,offices' THEN
    RAISE EXCEPTION
      'DeclaredActPlatformTotal exposes columns [%], expected [declarations,acts,offices]. Owner '
      'decision 173 row 22 is «بلا أسماء ولا تفاصيل» — a detail column here crosses an office '
      'boundary for every platform operator, and no application test can see it.',
      cols;
  END IF;

  -- 3 and 4 — as the app role, which is what actually runs in production.
  SET LOCAL ROLE ibms_app;

  BEGIN
    SELECT "declarations" INTO rowcount FROM "DeclaredActPlatformTotal";
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE EXCEPTION
      'ibms_app cannot SELECT DeclaredActPlatformTotal — the GRANT above did not take. The '
      'provider read would be a 500 in production while every test above the database passed.';
  END;

  -- 4 — and the rows themselves stay unreachable. With no `app.current_org_id` set, the tenant
  -- policy matches nothing, so this must read ZERO even though the view above counts the same
  -- table. If it ever reads more, the app role has direct cross-office access to the detail and
  -- the view is no longer the boundary.
  SELECT COUNT(*) INTO leaked FROM "DeclaredAct";
  IF leaked <> 0 THEN
    RAISE EXCEPTION
      'ibms_app read % DeclaredAct rows directly with no org context set. '
      'DeclaredAct_tenant_isolation is not holding, so the view is not the boundary it claims to '
      'be and a detail read is one query away.',
      leaked;
  END IF;

  -- 5a — a write is refused structurally, whatever the grants say.
  BEGIN
    UPDATE "DeclaredActPlatformTotal" SET "declarations" = 99;
    RAISE EXCEPTION
      'An UPDATE against DeclaredActPlatformTotal SUCCEEDED. An aggregate view is not auto-updatable '
      'in Postgres, so something has given this view an INSTEAD OF trigger or a DO INSTEAD rule — '
      'which makes a provider-readable, RLS-exempt relation writable.';
  EXCEPTION
    /*
     * ⚠️ THE EXPECTED PATH, AND THE CONDITION NAME WAS MEASURED AFTER A GUESS GOT IT WRONG.
     *
     * The first version caught `feature_not_supported` (0A000), reasoning that «not automatically
     * updatable» is a missing feature. Postgres raises **55000**
     * (`object_not_in_prerequisite_state`) from `error_view_not_updatable` — so the handler did
     * not match, the UPDATE's own error escaped, and `prisma migrate deploy` failed with P3018
     * naming line 54 of this block.
     *
     * ⟶ Which is the proof working in the one direction that matters: the view really is not
     *   writable, and what was wrong was this file's claim about HOW it refuses. A guard built on a
     *   guessed error code is a guard that passes for the wrong reason the day the guess is right.
     *
     * `insufficient_privilege` is kept beside it: once the REVOKE above has run, a database that
     * checked privileges before rewriting the view would refuse for that reason instead, and
     * either refusal satisfies the property being asserted.
     */
    WHEN object_not_in_prerequisite_state THEN NULL;
    WHEN insufficient_privilege THEN NULL;
  END;

  RESET ROLE;

  -- 5b — and the catalogue agrees: SELECT, and nothing else.
  SELECT string_agg(privilege_type, ',' ORDER BY privilege_type) INTO cols
    FROM information_schema.role_table_grants
   WHERE table_name = 'DeclaredActPlatformTotal' AND grantee = 'ibms_app';
  IF cols IS DISTINCT FROM 'SELECT' THEN
    RAISE EXCEPTION
      'ibms_app holds [%] on DeclaredActPlatformTotal, expected SELECT alone. The REVOKE above did '
      'not take, or a default privilege was re-applied.',
      cols;
  END IF;

  RAISE NOTICE
    'DeclaredActPlatformTotal: one row, exactly three count columns, SELECT granted to ibms_app, '
    'ibms_app holds SELECT alone, a write is refused structurally, and ibms_app reads 0 '
    'DeclaredAct rows directly. The boundary is the view.';
END $$;
