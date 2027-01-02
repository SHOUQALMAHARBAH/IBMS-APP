-- ط١٢١ (owner decision 253/3) — a chain of approvals: one to four stages by role, per office and per kind of act. A chain is
-- written once as a version; a request keeps the version that stood on the moment it was asked.

CREATE TABLE "ApprovalChainVersion" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "constraintName" TEXT NOT NULL,
    "standInAfterDays" INTEGER NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApprovalChainVersion_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ApprovalChainVersion_somebody_may_stand_in" CHECK ("standInAfterDays" BETWEEN 1 AND 30)
);
CREATE TABLE "ApprovalChainStage" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "versionId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "roleId" TEXT NOT NULL,

    CONSTRAINT "ApprovalChainStage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ApprovalChainStage_one_to_four" CHECK ("position" BETWEEN 1 AND 4)
);
CREATE TABLE "ApprovalStageAct" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "constraintName" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "standInReason" TEXT,
    "actedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApprovalStageAct_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ApprovalStageAct_stand_in_says_why" CHECK ("standInReason" IS NULL OR length(btrim("standInReason")) >= 10)
);

CREATE INDEX "ApprovalChainVersion_organizationId_constraintName_createdA_idx" ON "ApprovalChainVersion"("organizationId", "constraintName", "createdAt" DESC);
CREATE UNIQUE INDEX "ApprovalChainStage_versionId_position_key" ON "ApprovalChainStage"("versionId", "position");
CREATE INDEX "ApprovalChainStage_roleId_idx" ON "ApprovalChainStage"("roleId");
-- One approval of a stage, and ⛔ nobody approves two stages of one request.
CREATE UNIQUE INDEX "ApprovalStageAct_constraintName_entityId_requestKey_positio_key" ON "ApprovalStageAct"("constraintName", "entityId", "requestKey", "position");
CREATE UNIQUE INDEX "ApprovalStageAct_constraintName_entityId_requestKey_actorUs_key" ON "ApprovalStageAct"("constraintName", "entityId", "requestKey", "actorUserId");
CREATE INDEX "ApprovalStageAct_organizationId_idx" ON "ApprovalStageAct"("organizationId");
CREATE INDEX "ApprovalStageAct_versionId_idx" ON "ApprovalStageAct"("versionId");

ALTER TABLE "ApprovalChainVersion" ADD CONSTRAINT "ApprovalChainVersion_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ApprovalChainStage" ADD CONSTRAINT "ApprovalChainStage_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ApprovalChainStage" ADD CONSTRAINT "ApprovalChainStage_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ApprovalChainVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ApprovalChainStage" ADD CONSTRAINT "ApprovalChainStage_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ApprovalStageAct" ADD CONSTRAINT "ApprovalStageAct_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ApprovalStageAct" ADD CONSTRAINT "ApprovalStageAct_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ApprovalChainVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['ApprovalChainVersion', 'ApprovalChainStage', 'ApprovalStageAct'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING ("organizationId" = current_setting(''app.current_org_id'', true)) WITH CHECK ("organizationId" = current_setting(''app.current_org_id'', true))', t || '_tenant_isolation', t);
  END LOOP;
END $$;

CREATE FUNCTION approval_chain_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a chain of approvals, and what was approved on it, is added to and never changed or deleted' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "ApprovalChainVersion_is_kept" BEFORE UPDATE OR DELETE ON "ApprovalChainVersion" FOR EACH ROW EXECUTE FUNCTION approval_chain_is_kept();
CREATE TRIGGER "ApprovalChainStage_is_kept" BEFORE UPDATE OR DELETE ON "ApprovalChainStage" FOR EACH ROW EXECUTE FUNCTION approval_chain_is_kept();
CREATE TRIGGER "ApprovalStageAct_is_kept" BEFORE UPDATE OR DELETE ON "ApprovalStageAct" FOR EACH ROW EXECUTE FUNCTION approval_chain_is_kept();

-- Four kinds of request did not say when they were asked. The moment is written here, whatever wrote the asker; a row from
-- before stays without one, and is approved as it was: by one second person.
ALTER TABLE "RetentionScheduleItem" ADD COLUMN "setAt" TIMESTAMP(3);
ALTER TABLE "DataProcessingAgreement" ADD COLUMN "assessedAt" TIMESTAMP(3);
ALTER TABLE "DataSubjectRequest" ADD COLUMN "processedAt" TIMESTAMP(3);
ALTER TABLE "CommissionLedgerEntry" ADD COLUMN "overrideRequestedAt" TIMESTAMP(3);

CREATE FUNCTION the_moment_it_was_asked() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE asker TEXT := to_jsonb(NEW) ->> TG_ARGV[0];
BEGIN
  IF asker IS NOT NULL AND (TG_OP = 'INSERT' OR asker IS DISTINCT FROM to_jsonb(OLD) ->> TG_ARGV[0]) THEN
    NEW := jsonb_populate_record(NEW, jsonb_build_object(TG_ARGV[1], (now() AT TIME ZONE 'UTC')));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "RetentionScheduleItem_moment" BEFORE INSERT OR UPDATE ON "RetentionScheduleItem" FOR EACH ROW EXECUTE FUNCTION the_moment_it_was_asked('setByUserId', 'setAt');
CREATE TRIGGER "DataProcessingAgreement_moment" BEFORE INSERT OR UPDATE ON "DataProcessingAgreement" FOR EACH ROW EXECUTE FUNCTION the_moment_it_was_asked('assessedByUserId', 'assessedAt');
CREATE TRIGGER "DataSubjectRequest_moment" BEFORE INSERT OR UPDATE ON "DataSubjectRequest" FOR EACH ROW EXECUTE FUNCTION the_moment_it_was_asked('processedByUserId', 'processedAt');
CREATE TRIGGER "CommissionLedgerEntry_moment" BEFORE INSERT OR UPDATE ON "CommissionLedgerEntry" FOR EACH ROW EXECUTE FUNCTION the_moment_it_was_asked('overrideRequestedByUserId', 'overrideRequestedAt');
