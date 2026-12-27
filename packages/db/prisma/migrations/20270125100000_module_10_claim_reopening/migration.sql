-- Decision 231 — a closed claim is opened again with a written reason. The closure, its reason
-- and the reopening all stay on record: this table keeps the closure each reopening undid.
CREATE TABLE "ClaimReopening" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "claimId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "closedReason" TEXT,
    "closedWithoutTellingCustomer" BOOLEAN NOT NULL DEFAULT false,
    "returnedToStatus" "ClaimStatus" NOT NULL,
    "reopenedByUserId" TEXT NOT NULL,
    "reopenedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClaimReopening_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ClaimReopening_has_reason" CHECK (length(btrim("reason")) >= 10)
);

CREATE INDEX "ClaimReopening_organizationId_idx" ON "ClaimReopening"("organizationId");
CREATE INDEX "ClaimReopening_claimId_reopenedAt_idx" ON "ClaimReopening"("claimId", "reopenedAt");

ALTER TABLE "ClaimReopening" ADD CONSTRAINT "ClaimReopening_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClaimReopening" ADD CONSTRAINT "ClaimReopening_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClaimReopening" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClaimReopening" FORCE ROW LEVEL SECURITY;
CREATE POLICY "ClaimReopening_tenant_isolation" ON "ClaimReopening"
  USING ("organizationId" = current_setting('app.current_org_id', true));

CREATE TRIGGER "ClaimReopening_immutable"
  BEFORE UPDATE OR DELETE ON "ClaimReopening"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();
