-- 🔴 ART. 21/b/6 — SUSPENSION BY GEOGRAPHIC BRANCH. Message 74 row 9b.
--
-- The instrument, verbatim: «6- وقف أو إلغاء ترخيص وسيط التأمين في فرع أو أكثر داخل المملكة أو
-- خارجها للمدة التي يراها مناسبة».
--
-- ⚠️ A SIBLING OF `RegulatoryActionScopeLine`, NOT A SECOND USE OF IT. Art. 21/b carries BOTH
-- partial sanctions: (5) is partial by INSURANCE branch and (6) by GEOGRAPHIC branch. Both say
-- «فرع» and they are not the same «فرع» — one table with a `kind` column would be one row
-- meaning two sanctions, with the column as the only thing keeping them apart.
--
-- ⛔ AND AN ACT MAY CARRY BOTH: «واحد أو أكثر من الإجراءات» is the paragraph's own opening, so a
-- decision stopping motor in Irbid is two scope rows on one act rather than a contradiction.

CREATE TABLE "RegulatoryActionScopeBranch" (
  "id"                 TEXT         NOT NULL,
  "organizationId"     TEXT         NOT NULL,
  "regulatoryActionId" TEXT         NOT NULL,
  "branchId"           TEXT         NOT NULL,
  "createdAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RegulatoryActionScopeBranch_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "RegulatoryActionScopeBranch"
  ADD CONSTRAINT "RegulatoryActionScopeBranch_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RegulatoryActionScopeBranch"
  ADD CONSTRAINT "RegulatoryActionScopeBranch_regulatoryActionId_fkey"
  FOREIGN KEY ("regulatoryActionId") REFERENCES "RegulatoryAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ⛔ RESTRICT: a branch named by a regulator's decision cannot be deleted out from under the
-- record of that decision.
ALTER TABLE "RegulatoryActionScopeBranch"
  ADD CONSTRAINT "RegulatoryActionScopeBranch_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 🔴 AND `Branch` NEEDS THE COMPOSITE UNIQUE FIRST, which is how this gap was found: the first
-- run of this migration failed with «there is no unique constraint matching given keys for
-- referenced table "Branch"». ⛔ It adds no new rule — `id` is already the primary key, so
-- `(id, organizationId)` is unique by construction — it exists so the database can be ASKED.
CREATE UNIQUE INDEX "Branch_id_organizationId_key" ON "Branch" ("id", "organizationId");

-- 🔴 THE SAME-ORG FOREIGN KEY, which is the constraint class message 73 measured as fifteen of
-- the sixteen `migrate dev` would silently offer to drop: without it one office's act could name
-- another office's branch, and RLS would not see it because both rows pass their own policy.
ALTER TABLE "RegulatoryActionScopeBranch"
  ADD CONSTRAINT "RegulatoryActionScopeBranch_branch_same_org_fkey"
  FOREIGN KEY ("branchId", "organizationId")
  REFERENCES "Branch"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ⚠️ A PLAIN COMPOUND UNIQUE, unlike the line scope's two PARTIAL ones: `branchId` is NOT NULL,
-- so there is no § 1.25 trap where Postgres treats NULLs as distinct and admits unlimited rows.
CREATE UNIQUE INDEX "RegulatoryActionScopeBranch_one_branch_per_act"
  ON "RegulatoryActionScopeBranch" ("regulatoryActionId", "branchId");

CREATE INDEX "RegulatoryActionScopeBranch_regulatoryActionId_idx"
  ON "RegulatoryActionScopeBranch" ("regulatoryActionId");
CREATE INDEX "RegulatoryActionScopeBranch_organizationId_idx"
  ON "RegulatoryActionScopeBranch" ("organizationId");

-- 🔴 ROW-LEVEL SECURITY, IN THE MIGRATION THAT CREATES THE TABLE — message 73-b row 20's own
-- lesson: `OrganizationWorkingWeek` shipped with none, and a spec running as ONE office cannot
-- see the gap. This table carries `organizationId`, so it is tenant-scoped and gets both.
ALTER TABLE "RegulatoryActionScopeBranch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RegulatoryActionScopeBranch" FORCE ROW LEVEL SECURITY;

CREATE POLICY "RegulatoryActionScopeBranch_tenant_isolation" ON "RegulatoryActionScopeBranch"
  USING ("organizationId" = current_setting('app.current_org_id', true));

-- ============================================================================================
-- ASSERTIONS — `db:divergence` cannot see a policy, so they are asserted here.
-- ============================================================================================
DO $$
DECLARE
  n INTEGER;
BEGIN
  SELECT count(*) INTO n FROM pg_class
   WHERE oid = '"RegulatoryActionScopeBranch"'::regclass
     AND relrowsecurity AND relforcerowsecurity;
  IF n <> 1 THEN
    RAISE EXCEPTION 'geographic branch scope: RLS is not both ENABLED and FORCED';
  END IF;

  SELECT count(*) INTO n FROM pg_policies
   WHERE tablename = 'RegulatoryActionScopeBranch';
  IF n <> 1 THEN
    RAISE EXCEPTION 'geographic branch scope: expected exactly 1 RLS policy, found %', n;
  END IF;

  SELECT count(*) INTO n FROM pg_constraint
   WHERE conname = 'RegulatoryActionScopeBranch_branch_same_org_fkey';
  IF n <> 1 THEN
    RAISE EXCEPTION 'geographic branch scope: the same-org foreign key did not land';
  END IF;

  -- ⛔ AND THE TABLE STARTS EMPTY, asserted rather than assumed: a sanction row invented by a
  -- migration is a regulator's decision nobody made.
  SELECT count(*) INTO n FROM "RegulatoryActionScopeBranch";
  IF n <> 0 THEN
    RAISE EXCEPTION 'geographic branch scope: % row(s) exist; this migration creates none', n;
  END IF;
END $$;
