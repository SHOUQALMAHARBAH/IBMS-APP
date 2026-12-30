-- LEFT FROM MODULE 18 (OWNER DECISION 243/2 AND 243/3).
--
--   1. the text the customer was sent, kept on the notice that says he was told;
--   2. a statement that the terms got worse or the risk changed is a row of its own, and so is its
--      withdrawal: the flag on the case says what holds now, these rows say who said it and when.

ALTER TABLE "PolicyEndNotice" ADD COLUMN     "messageText" TEXT;

CREATE TYPE "RenewalStatementKind" AS ENUM ('TERMS_WORSENED', 'RISK_CHANGED');

CREATE TYPE "RenewalStatementAct" AS ENUM ('STATED', 'WITHDRAWN');

CREATE TABLE "RenewalStatement" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "renewalCaseId" TEXT NOT NULL,
    "kind" "RenewalStatementKind" NOT NULL,
    "act" "RenewalStatementAct" NOT NULL,
    "reason" TEXT,
    "fromNoticeId" TEXT,
    "byUserId" TEXT,
    "at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RenewalStatement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RenewalStatement_organizationId_idx" ON "RenewalStatement"("organizationId");

CREATE INDEX "RenewalStatement_renewalCaseId_at_idx" ON "RenewalStatement"("renewalCaseId", "at");

ALTER TABLE "RenewalStatement" ADD CONSTRAINT "RenewalStatement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RenewalStatement" ADD CONSTRAINT "RenewalStatement_renewalCaseId_fkey" FOREIGN KEY ("renewalCaseId") REFERENCES "RenewalCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RenewalStatement" ADD CONSTRAINT "RenewalStatement_fromNoticeId_fkey" FOREIGN KEY ("fromNoticeId") REFERENCES "RenewalInsurerNotice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- What happened before this table is copied in first, so its rows may lack who and when; the two
-- CHECKs below hold every row written from now on.
--
-- Who and when are read off the audit trail: the last entry that says the flag went up. Where the
-- trail has none, the row says neither — a name or a day that is not known is not invented. The
-- notice is named where the same person recorded one with terms in the seconds before the flag went
-- up: that is how the insurer's own notice raised it.
INSERT INTO "RenewalStatement" ("id", "organizationId", "renewalCaseId", "kind", "act", "fromNoticeId", "byUserId", "at")
SELECT gen_random_uuid()::text, c."organizationId", c."id", f.kind::"RenewalStatementKind", 'STATED', n."id", a."userId", a."occurredAt"
  FROM "RenewalCase" c
 CROSS JOIN LATERAL (VALUES
   ('TERMS_WORSENED', 'insurerTermsWorsened', c."insurerTermsWorsened"),
   ('RISK_CHANGED', 'riskChangedSinceLastRenewal', c."riskChangedSinceLastRenewal")
 ) AS f (kind, field, raised)
  LEFT JOIN LATERAL (
    SELECT e."userId", e."occurredAt" FROM "AuditLogEntry" e
     WHERE e."organizationId" = c."organizationId" AND e."entityType" = 'RenewalCase' AND e."entityId" = c."id"
       AND e."action" = 'UPDATE' AND e."beforeValue" ->> f.field = 'false' AND e."afterValue" ->> f.field = 'true'
     ORDER BY e."occurredAt" DESC LIMIT 1
  ) a ON true
  LEFT JOIN LATERAL (
    SELECT i."id" FROM "RenewalInsurerNotice" i
     WHERE f.kind = 'TERMS_WORSENED' AND i."renewalCaseId" = c."id" AND i."premium" IS NOT NULL
       AND i."recordedByUserId" = a."userId"
       AND i."recordedAt" BETWEEN a."occurredAt" - interval '5 seconds' AND a."occurredAt"
     ORDER BY i."recordedAt" DESC LIMIT 1
  ) n ON true
 WHERE f.raised;

-- A withdrawal says why, who and when. Only a statement copied from before may lack who and when.
ALTER TABLE "RenewalStatement" ADD CONSTRAINT "RenewalStatement_withdrawal_has_its_reason"
  CHECK ("act" <> 'WITHDRAWN' OR ("reason" IS NOT NULL AND char_length(btrim("reason")) >= 10));
ALTER TABLE "RenewalStatement" ADD CONSTRAINT "RenewalStatement_withdrawal_has_its_author"
  CHECK ("act" <> 'WITHDRAWN' OR ("byUserId" IS NOT NULL AND "at" IS NOT NULL));
-- Only the terms are raised by a notice.
ALTER TABLE "RenewalStatement" ADD CONSTRAINT "RenewalStatement_notice_raises_the_terms"
  CHECK ("fromNoticeId" IS NULL OR ("act" = 'STATED' AND "kind" = 'TERMS_WORSENED'));

CREATE TRIGGER "RenewalStatement_immutable" BEFORE UPDATE OR DELETE ON "RenewalStatement"
  FOR EACH ROW EXECUTE FUNCTION "module11_record_is_immutable"();

ALTER TABLE "RenewalStatement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RenewalStatement" FORCE ROW LEVEL SECURITY;
CREATE POLICY "RenewalStatement_tenant_isolation" ON "RenewalStatement"
  USING ("organizationId" = current_setting('app.current_org_id', true));

-- What a person typed about a customer is erased with him: the reason of a withdrawal, and the text
-- he was sent, which carries his name.
INSERT INTO "erasure_private"."reach" ("step", "tbl", "fk", "parent") VALUES
  (152, 'RenewalStatement', 'renewalCaseId', 'RenewalCase');

INSERT INTO "erasure_private"."identity_column" ("tbl", "col", "mode") VALUES
  ('PolicyEndNotice', 'messageText', 'TEXT'),
  ('RenewalStatement', 'reason', 'TEXT');
