-- MODULE 12 item 6 — a course recorded by mistake is withdrawn with its reason, never deleted.
ALTER TABLE "TrainingCourse" ADD COLUMN "withdrawnAt" TIMESTAMP(3),
ADD COLUMN "withdrawnReason" TEXT,
ADD COLUMN "withdrawnByUserId" TEXT;

ALTER TABLE "TrainingCourse" ADD CONSTRAINT "TrainingCourse_withdrawal_has_its_reason"
  CHECK (("withdrawnAt" IS NULL AND "withdrawnReason" IS NULL AND "withdrawnByUserId" IS NULL)
      OR ("withdrawnAt" IS NOT NULL AND length(btrim("withdrawnReason")) >= 10 AND "withdrawnByUserId" IS NOT NULL));
