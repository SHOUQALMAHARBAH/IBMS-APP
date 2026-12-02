-- OWNER DECISION 166 — «سجلّ التنقّلات» AND «سبب الاستبعاد»: THE TWO THINGS THE LEADS PIPELINE
-- NEEDS FROM THE SERVER AND THE SCHEMA DID NOT HAVE.
--
-- Decision 184 ruling 1 brings 166 forward to message 66. Two of its requirements are facts
-- nothing in this database recorded:
--
--   * a TRANSITIONS RECORD — who moved a lead, from where, to where, when. The days-in-stage
--     figure and the side panel's log are both read from it.
--   * the EXCLUSION REASON as a closed list of five, required when a lead is disqualified.
--
-- ## 🔴 WHY THE TRANSITIONS RECORD IS NOT THE AUDIT LOG, WHICH ALREADY HOLDS THE SAME FOUR FACTS
--
-- `WorkflowTransitionService` already writes an `AuditLogEntry` with `action = 'TRANSITION'`,
-- `beforeValue = {status}`, `afterValue = {status}` and the actor, inside the same transaction as
-- the status change. So the facts exist, and a second table needs a reason beyond convenience.
-- Two measurements:
--
--   1. READING THEM IS `workflow-history.read`, held by COMPLIANCE_OFFICER and EXTERNAL_AUDITOR
--      alone — measured off `apps/web/e2e/fixtures/role-permissions.ts`, which is generated from
--      the seeded database. The officer the mockup's side panel is FOR holds `lead.list.read` and
--      never that code. Serving «سجلّ التنقّلات» from the audit trail therefore means either
--      refusing the reader the panel exists for, or opening a second path around a permission —
--      and the second is exactly the hole decision 182 ruling 6 is about.
--   2. THE DAYS-IN-STAGE FIGURE IS READ FOR 25 ROWS ON EVERY PAGE LOAD. `AuditLogEntry` is the
--      largest table here (5,934,528 rows at migration 20261017100000, which is why that one
--      added columns with a DEFAULT rather than rewriting it). A per-row stage-start derived from
--      it, per page, is a query nobody should write.
--
-- ⟶ So this is the RECORD'S OWN history, shown to the officer who owns the record, and the audit
--   log stays the compliance trail it is. Both are written, neither is derived from the other.
--
-- ## APPEND ONLY, BECAUSE «ما بيتعدّل» IS HER OWN WORD FOR IT
--
-- The approved mockup's panel reads «مين نقله، لوين، ومتى. ما بيتعدّل.» A trigger refuses UPDATE
-- and DELETE under every permission, because a permission cannot express this: any model that can
-- grant "edit" can be configured to grant it. Same shape as `DocumentContent`'s.
--
-- ## ⛔ AND NOTHING IS BACK-FILLED, IN EITHER HALF
--
-- Existing leads get NO history rows, so their stage start falls back to `Lead.updatedAt` — which
-- is what message 66 §3 instructs and is honest: it is the last time anything about the row
-- changed, which for a lead nobody has touched since is the right answer and for one edited for
-- another reason is an over-estimate of freshness, never an under-estimate. Writing invented
-- transitions would put moves nobody made into an append-only log.
--
-- Existing DISQUALIFIED leads keep a NULL reason and the screen shows «—». Choosing one for them
-- would put a reason nobody gave on somebody's record.

-- ── the closed list of five ──────────────────────────────────────────────────────────────────
--
-- Her five, in the approved mockup's own order: «لا يحتاج تأميناً حالياً» · «اختار وسيطاً آخر» ·
-- «لم نتمكّن من التواصل معه» · «خارج نطاق ترخيص المكتب» · «أخرى».
--
-- A BRAND-NEW TYPE, so the column below may use it in this same transaction. `ALTER TYPE … ADD
-- VALUE` is the statement Postgres forbids using in the transaction that adds it — recorded in
-- migration 20261229110000, which had to split in two for exactly that. `CREATE TYPE` has no such
-- restriction.
CREATE TYPE "LeadDisqualificationReason" AS ENUM (
  'NO_INSURANCE_NEED_NOW',
  'CHOSE_ANOTHER_BROKER',
  'COULD_NOT_REACH',
  'OUTSIDE_OFFICE_LICENCE',
  'OTHER'
);

ALTER TABLE "Lead" ADD COLUMN "disqualificationReason" "LeadDisqualificationReason";

-- ── the transitions record ───────────────────────────────────────────────────────────────────

CREATE TABLE "LeadStageTransition" (
  "id"             TEXT NOT NULL,
  "organizationId" TEXT NOT NULL DEFAULT current_setting('app.current_org_id', true),
  "leadId"         TEXT NOT NULL,
  -- NULL on the row that records the lead being CREATED: there was no previous stage. A real
  -- state rather than an edge case — the panel's first entry is «أضافه», not «نقله».
  "fromStatus"     "LeadStatus",
  "toStatus"       "LeadStatus" NOT NULL,
  "movedByUserId"  TEXT NOT NULL,
  "at"             TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "LeadStageTransition_pkey" PRIMARY KEY ("id")
);

-- The pipeline reads the LATEST row per lead, so the index is that pair in that order.
CREATE INDEX "LeadStageTransition_leadId_at_idx" ON "LeadStageTransition"("leadId", "at");
CREATE INDEX "LeadStageTransition_organizationId_idx" ON "LeadStageTransition"("organizationId");

ALTER TABLE "LeadStageTransition" ADD CONSTRAINT "LeadStageTransition_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadStageTransition" ADD CONSTRAINT "LeadStageTransition_leadId_fkey"
  FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- RESTRICT rather than CASCADE on both: an append-only log that a delete elsewhere can empty is
-- not append-only. Nothing in this product hard-deletes a Lead or an Organization, so this
-- constraint never fires in practice — it is here so that a future path which tried would fail
-- loudly instead of silently taking the history with it.
ALTER TABLE "LeadStageTransition" ADD CONSTRAINT "LeadStageTransition_movedByUserId_fkey"
  FOREIGN KEY ("movedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A move has to go SOMEWHERE ELSE. A row saying a lead went from NEW to NEW is not a transition,
-- and the days-in-stage figure would reset on it — so the list would call a stale lead fresh
-- because somebody wrote a no-op.
ALTER TABLE "LeadStageTransition" ADD CONSTRAINT "LeadStageTransition_moves_somewhere"
  CHECK ("fromStatus" IS NULL OR "fromStatus" <> "toStatus");

ALTER TABLE "LeadStageTransition" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LeadStageTransition" FORCE ROW LEVEL SECURITY;

-- Fail-closed: `current_setting(..., true)` is NULL when unset, and `col = NULL` is never true,
-- so a connection with no tenant context sees nothing rather than everything.
CREATE POLICY "LeadStageTransition_tenant_isolation" ON "LeadStageTransition"
  USING ("organizationId" = current_setting('app.current_org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));

CREATE FUNCTION prevent_lead_stage_transition_mutation() RETURNS TRIGGER AS $fn$
BEGIN
  RAISE EXCEPTION 'LeadStageTransition is append-only: % refused on lead stage history', TG_OP;
END;
$fn$ LANGUAGE plpgsql;

CREATE TRIGGER "LeadStageTransition_is_append_only"
  BEFORE UPDATE OR DELETE ON "LeadStageTransition"
  FOR EACH ROW EXECUTE FUNCTION prevent_lead_stage_transition_mutation();

-- ── and it is PROVEN here rather than promised ───────────────────────────────────────────────
DO $$
DECLARE
  n       bigint;
  leads   bigint;
  disq    bigint;
  refused boolean;
BEGIN
  -- ⚠️ THE OWNER OF A `FORCE ROW LEVEL SECURITY` TABLE IS NOT EXEMPT EITHER, which is the lesson
  -- migration 20261225100000 records in full: without a tenant in context the probe inserts
  -- would fail with «new row violates row-level security policy» on the DEV database while
  -- passing on db-test, where the role happens to hold BYPASSRLS. So the probe sets one.
  PERFORM set_config('app.current_org_id', (SELECT "id" FROM "Organization" ORDER BY "createdAt" LIMIT 1), true);

  SELECT count(*) INTO leads FROM "Lead";
  SELECT count(*) INTO disq FROM "Lead" WHERE "status" = 'DISQUALIFIED';

  -- ⛔ NOT ONE HISTORY ROW WAS WRITTEN. The figure is reported so the engineer's report can state
  -- how many leads fall back to `updatedAt`, which message 66 §3 asks for by name.
  SELECT count(*) INTO n FROM "LeadStageTransition";
  IF n <> 0 THEN
    RAISE EXCEPTION 'the stage history is not empty - % rows arrived from somewhere and a back-fill would be invented history', n;
  END IF;

  -- ⛔ AND NO REASON WAS CHOSEN FOR ANYBODY.
  SELECT count(*) INTO n FROM "Lead" WHERE "disqualificationReason" IS NOT NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION '% leads came out with a reason nobody gave', n;
  END IF;

  -- THE APPEND-ONLY TRIGGER FIRES, proven by trying it rather than by trusting the DDL above.
  INSERT INTO "LeadStageTransition" ("id", "leadId", "fromStatus", "toStatus", "movedByUserId")
  SELECT 'probe-append-only', l."id", NULL, 'NEW', l."ownerUserId" FROM "Lead" l LIMIT 1;

  IF (SELECT count(*) FROM "LeadStageTransition" WHERE "id" = 'probe-append-only') = 1 THEN
    refused := false;
    BEGIN
      UPDATE "LeadStageTransition" SET "toStatus" = 'CONTACTED' WHERE "id" = 'probe-append-only';
    EXCEPTION WHEN others THEN
      refused := true;
    END;
    IF NOT refused THEN
      RAISE EXCEPTION 'the stage history accepted an UPDATE - «ما بيتعدّل» is not enforced';
    END IF;

    refused := false;
    BEGIN
      DELETE FROM "LeadStageTransition" WHERE "id" = 'probe-append-only';
    EXCEPTION WHEN others THEN
      refused := true;
    END;
    IF NOT refused THEN
      RAISE EXCEPTION 'the stage history accepted a DELETE - the log can be emptied';
    END IF;

    -- The probe row cannot be removed, which is the trigger working. It is removed by disabling
    -- the trigger for this statement alone — the one place in the product permitted to, and only
    -- because the row was written by this block thirty lines ago.
    ALTER TABLE "LeadStageTransition" DISABLE TRIGGER "LeadStageTransition_is_append_only";
    DELETE FROM "LeadStageTransition" WHERE "id" = 'probe-append-only';
    ALTER TABLE "LeadStageTransition" ENABLE TRIGGER "LeadStageTransition_is_append_only";

    IF (SELECT count(*) FROM "LeadStageTransition") <> 0 THEN
      RAISE EXCEPTION 'the probe row survived its own cleanup';
    END IF;
    RAISE NOTICE 'append-only proven by attempting an UPDATE and a DELETE; both refused';
  ELSE
    -- An empty database (`from-empty.sh` runs before the seed). Nothing to probe WITH, and
    -- reporting that is better than a green line that proved nothing.
    RAISE NOTICE 'no Lead row to probe with - the append-only trigger is NOT exercised in this database';
  END IF;

  RAISE NOTICE 'lead stage history ready; % leads carry no history yet (their stage start is updatedAt), % of them disqualified with a NULL reason', leads, disq;
END $$;
