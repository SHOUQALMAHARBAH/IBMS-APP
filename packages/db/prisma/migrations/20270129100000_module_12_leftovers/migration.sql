-- MODULE 12 — what was left from modules 15 and 3 (owner decisions 235 and 234).
--
-- Three additions, each nullable, none touching a row's status, a policy or a constraint.

-- (1) Decision 235/3 — the employee writes why the operation went on. Null when no reason was
--     sent: the warning is still recorded and the operation is never refused.
ALTER TABLE "ScreeningOperationWarning" ADD COLUMN "reason" TEXT;

-- (2) Decision 234/25 — a rejection stays on the file it rejected: who, when and why.
ALTER TABLE "KYCRecord"
  ADD COLUMN "rejectedByUserId" TEXT,
  ADD COLUMN "rejectedAt" TIMESTAMP(3),
  ADD COLUMN "rejectionReason" TEXT;

--     Files rejected before this change kept the reason in the audit trail only. It is copied
--     from the LATEST rejection row of each file; the audit rows themselves are not touched.
UPDATE "KYCRecord" AS k
SET "rejectedByUserId" = a."userId",
    "rejectedAt" = a."occurredAt",
    "rejectionReason" = NULLIF(BTRIM(a."afterValue" ->> 'reason'), '')
FROM (
  SELECT DISTINCT ON ("entityId") "entityId", "userId", "occurredAt", "afterValue"
  FROM "AuditLogEntry"
  WHERE "entityType" = 'KYCRecord' AND "action" = 'REJECT'
  ORDER BY "entityId", "occurredAt" DESC
) AS a
WHERE k."id" = a."entityId" AND k."status" = 'REJECTED';

-- (3) Decision 234/2 — a company with no recorded beneficial owner says why there is none.
ALTER TABLE "Customer"
  ADD COLUMN "noBeneficialOwnerReason" TEXT,
  ADD COLUMN "noBeneficialOwnerReasonByUserId" TEXT,
  ADD COLUMN "noBeneficialOwnerReasonAt" TIMESTAMP(3);
