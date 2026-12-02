-- OWNER DECISIONS 185 AND 187 — «نقل العميل لموظف آخر».
--
-- One row per transfer of a record's responsible employee: who moved it, from whom, to whom,
-- when, and the mandatory written reason (her ruling 3).
--
-- ## 🔴 WHY A TABLE AND NOT ONLY AN AUDIT ROW
--
-- The audit row is written too and carries the same facts. What it cannot do is reach the BELL.
-- `notification.service.ts`'s own header states the position plainly: there is no `Notification`
-- table, every bell item is a LIVE COUNT over rows that record outstanding work, and «status
-- CHANGES are not recorded as notifiable events anywhere in this system». Decision 187 ruling 3
-- asks for a notification to the new owner — so something has to say «this transfer has not been
-- seen yet», and `acknowledgedAt` is the column that says it.
--
-- ⛔ AND READING THE AUDIT TRAIL WOULD NOT SERVE EITHER: that read is `audit-log.read` /
-- `workflow-history.read`, which the new owner does not hold. The same measurement that put
-- `LeadStageTransition` beside the audit log rather than inside it.
--
-- ## ⛔ NOTHING IS COPIED AND NOTHING IS DELETED (her ruling 4)
--
-- The transfer changes ONE column on the record — `Customer.ownerUserId`, `Lead.ownerUserId` or
-- `Prospect.salesOwnerUserId` — and everything beneath it follows, because every visibility rule
-- in `rbac-visibility.util.ts` already walks the chain to that column (decision 183 ruling 1).
-- No opportunity, assessment, RFQ or quotation row is touched.
--
-- ## APPEND ONLY EXCEPT THE ACKNOWLEDGEMENT
--
-- A trigger refuses any UPDATE that changes a column other than `acknowledgedAt`, and refuses
-- DELETE outright. A permission cannot express this: any model that can grant "edit" can be
-- configured to grant it.

CREATE TYPE "OwnerTransferRecordKind" AS ENUM ('CUSTOMER', 'LEAD', 'PROSPECT');

CREATE TABLE "OwnerTransfer" (
  "id"                  TEXT NOT NULL,
  "organizationId"      TEXT NOT NULL DEFAULT current_setting('app.current_org_id', true),
  "recordKind"          "OwnerTransferRecordKind" NOT NULL,
  "recordId"            TEXT NOT NULL,
  "fromUserId"          TEXT NOT NULL,
  "toUserId"            TEXT NOT NULL,
  "transferredByUserId" TEXT NOT NULL,
  "reason"              TEXT NOT NULL,
  "at"                  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "acknowledgedAt"      TIMESTAMP(3),

  CONSTRAINT "OwnerTransfer_pkey" PRIMARY KEY ("id")
);

-- The bell's own read: «transfers to me that I have not seen». The pair, in that order.
CREATE INDEX "OwnerTransfer_toUserId_acknowledgedAt_idx" ON "OwnerTransfer"("toUserId", "acknowledgedAt");
-- A record's own transfer history.
CREATE INDEX "OwnerTransfer_recordKind_recordId_idx" ON "OwnerTransfer"("recordKind", "recordId");
CREATE INDEX "OwnerTransfer_organizationId_idx" ON "OwnerTransfer"("organizationId");

ALTER TABLE "OwnerTransfer" ADD CONSTRAINT "OwnerTransfer_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OwnerTransfer" ADD CONSTRAINT "OwnerTransfer_fromUserId_fkey"
  FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OwnerTransfer" ADD CONSTRAINT "OwnerTransfer_toUserId_fkey"
  FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OwnerTransfer" ADD CONSTRAINT "OwnerTransfer_transferredByUserId_fkey"
  FOREIGN KEY ("transferredByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- RESTRICT on all four: a log a delete elsewhere can empty is not a log. Nothing in this product
-- hard-deletes a User or an Organization, so these never fire in practice — they are here so a
-- future path that tried would fail loudly rather than take the history with it.

-- A TRANSFER HAS TO GO SOMEWHERE ELSE. A row saying a record went from one employee to the same
-- employee is not a transfer: it would write an audit line and raise a notification for an act
-- that changed nothing, which is the no-op decision 168 refuses for the same reason.
ALTER TABLE "OwnerTransfer" ADD CONSTRAINT "OwnerTransfer_moves_to_somebody_else"
  CHECK ("fromUserId" <> "toUserId");

-- THE REASON IS MANDATORY AND NOT BLANK. Her ruling 1 says «إلزامي», and a DTO alone would leave
-- every other writer — a script, a console, a future route — able to store an empty one. The
-- 10-character floor matches `MODE_DECLARATION_REASON_MIN_LENGTH`, which is the floor this
-- product already uses for a reason that stays on a record permanently.
ALTER TABLE "OwnerTransfer" ADD CONSTRAINT "OwnerTransfer_reason_is_written"
  CHECK (length(btrim("reason")) >= 10);

ALTER TABLE "OwnerTransfer" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OwnerTransfer" FORCE ROW LEVEL SECURITY;

-- Fail-closed: `current_setting(..., true)` is NULL when unset, and `col = NULL` is never true.
CREATE POLICY "OwnerTransfer_tenant_isolation" ON "OwnerTransfer"
  USING ("organizationId" = current_setting('app.current_org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));

CREATE FUNCTION prevent_owner_transfer_rewrite() RETURNS TRIGGER AS $fn$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'OwnerTransfer is append-only: a transfer record is never deleted';
  END IF;
  -- Everything but the acknowledgement is frozen. ⚠️ Written as an explicit column list rather
  -- than `NEW IS DISTINCT FROM OLD` minus one field, because the latter cannot be expressed in
  -- plpgsql without naming the columns anyway — and naming them makes the rule readable.
  IF NEW."id"                  IS DISTINCT FROM OLD."id"
  OR NEW."organizationId"      IS DISTINCT FROM OLD."organizationId"
  OR NEW."recordKind"          IS DISTINCT FROM OLD."recordKind"
  OR NEW."recordId"            IS DISTINCT FROM OLD."recordId"
  OR NEW."fromUserId"          IS DISTINCT FROM OLD."fromUserId"
  OR NEW."toUserId"            IS DISTINCT FROM OLD."toUserId"
  OR NEW."transferredByUserId" IS DISTINCT FROM OLD."transferredByUserId"
  OR NEW."reason"              IS DISTINCT FROM OLD."reason"
  OR NEW."at"                  IS DISTINCT FROM OLD."at" THEN
    RAISE EXCEPTION 'OwnerTransfer is append-only: only acknowledgedAt may change';
  END IF;
  RETURN NEW;
END;
$fn$ LANGUAGE plpgsql;

CREATE TRIGGER "OwnerTransfer_is_append_only"
  BEFORE UPDATE OR DELETE ON "OwnerTransfer"
  FOR EACH ROW EXECUTE FUNCTION prevent_owner_transfer_rewrite();

-- ── and every claim above is PROVEN by attempting it ─────────────────────────────────────────
DO $$
DECLARE
  org      TEXT;
  u1       TEXT;
  u2       TEXT;
  refused  boolean;
  n        bigint;
BEGIN
  -- ⚠️ THE OWNER OF A `FORCE ROW LEVEL SECURITY` TABLE IS NOT EXEMPT: migration 20261225100000
  -- records this failing on DEV while passing on db-test, where the role holds BYPASSRLS.
  SELECT "id" INTO org FROM "Organization" ORDER BY "createdAt" LIMIT 1;
  PERFORM set_config('app.current_org_id', org, true);

  SELECT "id" INTO u1 FROM "User" WHERE "organizationId" = org ORDER BY "createdAt" LIMIT 1;
  SELECT "id" INTO u2 FROM "User" WHERE "organizationId" = org AND "id" <> u1 ORDER BY "createdAt" LIMIT 1;

  IF u1 IS NULL OR u2 IS NULL THEN
    -- `from-empty.sh` runs before the seed, so there may be no two users to probe WITH. Saying so
    -- is better than a green line that proved nothing.
    RAISE NOTICE 'fewer than two users in % - the OwnerTransfer guards are NOT exercised here', org;
  ELSE
    -- 1 — A SELF-TRANSFER IS REFUSED.
    refused := false;
    BEGIN
      INSERT INTO "OwnerTransfer" ("id","organizationId","recordKind","recordId","fromUserId","toUserId","transferredByUserId","reason")
      VALUES ('probe-self', org, 'CUSTOMER', 'probe', u1, u1, u1, 'a reason long enough');
    EXCEPTION WHEN others THEN refused := true;
    END;
    IF NOT refused THEN
      RAISE EXCEPTION 'a self-transfer was accepted - it would write an audit line and raise a notification for an act that changed nothing';
    END IF;

    -- 2 — A BLANK OR SHORT REASON IS REFUSED.
    refused := false;
    BEGIN
      INSERT INTO "OwnerTransfer" ("id","organizationId","recordKind","recordId","fromUserId","toUserId","transferredByUserId","reason")
      VALUES ('probe-blank', org, 'CUSTOMER', 'probe', u1, u2, u1, '   ');
    EXCEPTION WHEN others THEN refused := true;
    END;
    IF NOT refused THEN
      RAISE EXCEPTION 'a blank reason was accepted - her ruling 1 says the reason is mandatory';
    END IF;

    -- 3 — A REAL ROW LANDS, AND THEN CANNOT BE REWRITTEN OR DELETED.
    INSERT INTO "OwnerTransfer" ("id","organizationId","recordKind","recordId","fromUserId","toUserId","transferredByUserId","reason")
    VALUES ('probe-real', org, 'CUSTOMER', 'probe', u1, u2, u1, 'a reason long enough');

    refused := false;
    BEGIN
      UPDATE "OwnerTransfer" SET "reason" = 'rewritten by somebody' WHERE "id" = 'probe-real';
    EXCEPTION WHEN others THEN refused := true;
    END;
    IF NOT refused THEN
      RAISE EXCEPTION 'the reason was rewritten - the record of why is not a record if it can be edited';
    END IF;

    refused := false;
    BEGIN
      DELETE FROM "OwnerTransfer" WHERE "id" = 'probe-real';
    EXCEPTION WHEN others THEN refused := true;
    END;
    IF NOT refused THEN
      RAISE EXCEPTION 'a transfer record was deleted - «لا شيء يُحذَف» is not enforced';
    END IF;

    -- 4 — AND THE ACKNOWLEDGEMENT IS THE ONE COLUMN THAT MAY MOVE, which is what the bell needs.
    UPDATE "OwnerTransfer" SET "acknowledgedAt" = now() WHERE "id" = 'probe-real';
    SELECT count(*) INTO n FROM "OwnerTransfer" WHERE "id" = 'probe-real' AND "acknowledgedAt" IS NOT NULL;
    IF n <> 1 THEN
      RAISE EXCEPTION 'the acknowledgement could not be written - the bell would never clear';
    END IF;

    -- Cleanup: the trigger is what stops this, and this block wrote the row thirty lines ago.
    ALTER TABLE "OwnerTransfer" DISABLE TRIGGER "OwnerTransfer_is_append_only";
    DELETE FROM "OwnerTransfer" WHERE "id" IN ('probe-real');
    ALTER TABLE "OwnerTransfer" ENABLE TRIGGER "OwnerTransfer_is_append_only";

    IF (SELECT count(*) FROM "OwnerTransfer") <> 0 THEN
      RAISE EXCEPTION 'a probe row survived its own cleanup';
    END IF;
    RAISE NOTICE 'OwnerTransfer guards proven: self-transfer refused, blank reason refused, rewrite refused, delete refused, acknowledgement allowed';
  END IF;
END $$;
