-- ---------------------------------------------------------------------------
-- 🔴 `OrganizationWorkingWeek` CARRIES `organizationId` AND HAD NO RLS AT ALL.
--
-- Message 73 row 9 created the table and migration `20270107100000` gave it every column, its
-- foreign keys and its indexes -- and no row-level security. `ibms_app`, the role every ordinary
-- request runs as, already held SELECT/INSERT/UPDATE/DELETE on it through the blanket grant.
--
-- ⟶ SO ONE OFFICE COULD READ AND WRITE ANOTHER OFFICE'S WORKING WEEK. And the working week is not
--   an ordinary row: every BUSINESS_DAYS deadline in the system is computed from it, so a write
--   across the boundary would silently re-date another office's deadlines -- which is the one
--   thing decision 200 ruling 1's chain was built to make impossible.
--
-- ## ⚠️ WHAT CAUGHT IT, AND WHAT DID NOT
--
-- Not a test and not a review: `scripts/from-empty.sh`'s pin «tenant-scoped tables WITHOUT RLS and
-- a policy» expected 0 and measured 1. Every spec passed, because a spec runs as one office and a
-- missing tenant filter is invisible from inside it -- the gap only shows when you ask the
-- DATABASE which tenant-scoped tables have no policy.
--
-- ⚠️ And `ibms-brain`'s own RBAC constraint 2 states the rule this breaks: a policy is only
--    enforceable on a model carrying `organizationId`, which is exactly what this table carries.
--
-- ## ⛔ WHY A NEW MIGRATION RATHER THAN AN EDIT
--
-- `20270107100000` has been applied -- to dev here, and to db-test on every CI run since. Editing
-- an applied migration changes its checksum and makes `migrate dev` refuse the whole history,
-- which is the drift this repository has already paid for once.
-- ---------------------------------------------------------------------------

ALTER TABLE "OrganizationWorkingWeek" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrganizationWorkingWeek" FORCE ROW LEVEL SECURITY;

-- The same policy shape every tenant-scoped table here carries. FORCE as well as ENABLE, which is
-- the convention the newer tables follow: without it the table's OWNER bypasses the policy, and
-- the seed and the migrations run as the owner.
CREATE POLICY "OrganizationWorkingWeek_tenant_isolation" ON "OrganizationWorkingWeek"
  USING ("organizationId" = current_setting('app.current_org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));
