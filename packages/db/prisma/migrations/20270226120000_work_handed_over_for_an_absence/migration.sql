-- ط١٧٨ (owner decision 253) — an employee's work handed to a colleague from one day to another: all of it, or records he
-- chooses. ⛔ Nothing moves: the owner of a record stays its owner, so the work is his again when the last day passes, with
-- nothing to run. No permission is written here and none is read from here.

CREATE TABLE "WorkHandOver" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "everything" BOOLEAN NOT NULL,
    "note" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "endedByUserId" TEXT,

    CONSTRAINT "WorkHandOver_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "WorkHandOver_to_somebody_else" CHECK ("fromUserId" <> "toUserId"),
    CONSTRAINT "WorkHandOver_from_a_day_to_a_day" CHECK ("endsOn" >= "startsOn" AND "endsOn" - "startsOn" <= 366),
    CONSTRAINT "WorkHandOver_ended_by_a_person" CHECK (("endedAt" IS NULL) = ("endedByUserId" IS NULL))
);
CREATE TABLE "WorkHandOverRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "handOverId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,

    CONSTRAINT "WorkHandOverRecord_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "WorkHandOverRecord_a_kind_of_work" CHECK ("kind" IN ('customers', 'leads', 'claims', 'complaints', 'serviceRequests'))
);

CREATE INDEX "WorkHandOver_organizationId_createdAt_idx" ON "WorkHandOver"("organizationId", "createdAt" DESC);
CREATE INDEX "WorkHandOver_toUserId_endsOn_idx" ON "WorkHandOver"("toUserId", "endsOn");
CREATE INDEX "WorkHandOver_fromUserId_endsOn_idx" ON "WorkHandOver"("fromUserId", "endsOn");
CREATE UNIQUE INDEX "WorkHandOverRecord_handOverId_kind_recordId_key" ON "WorkHandOverRecord"("handOverId", "kind", "recordId");
CREATE INDEX "WorkHandOverRecord_organizationId_idx" ON "WorkHandOverRecord"("organizationId");

ALTER TABLE "WorkHandOver" ADD CONSTRAINT "WorkHandOver_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkHandOverRecord" ADD CONSTRAINT "WorkHandOverRecord_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkHandOverRecord" ADD CONSTRAINT "WorkHandOverRecord_handOverId_fkey" FOREIGN KEY ("handOverId") REFERENCES "WorkHandOver"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['WorkHandOver', 'WorkHandOverRecord'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING ("organizationId" = current_setting(''app.current_org_id'', true)) WITH CHECK ("organizationId" = current_setting(''app.current_org_id'', true))', t || '_tenant_isolation', t);
  END LOOP;
END $$;

-- Who had what in hand, and when, is what explains an act on somebody else's record later. It is ended, never rewritten.
CREATE FUNCTION work_hand_over_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'WorkHandOver' THEN
    IF to_jsonb(OLD) ->> 'endedAt' IS NULL
       AND to_jsonb(NEW) - ARRAY['endedAt', 'endedByUserId'] = to_jsonb(OLD) - ARRAY['endedAt', 'endedByUserId'] THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'work handed over for an absence is ended, and never changed or deleted' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "WorkHandOver_is_kept" BEFORE UPDATE OR DELETE ON "WorkHandOver" FOR EACH ROW EXECUTE FUNCTION work_hand_over_is_kept();
CREATE TRIGGER "WorkHandOverRecord_is_kept" BEFORE UPDATE OR DELETE ON "WorkHandOverRecord" FOR EACH ROW EXECUTE FUNCTION work_hand_over_is_kept();
