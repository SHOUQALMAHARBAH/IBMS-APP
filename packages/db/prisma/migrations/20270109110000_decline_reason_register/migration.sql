-- MESSAGE 74 ROW 7h — WHY AN INSURER DECLINED A QUOTE REQUEST.
--
-- 🔴 THE PRODUCT RECORDED THE DECLINE AND NOT THE REASON. `RFQInsurer` carried `status: DECLINED`
-- and no column for why — so a broker chasing the market could see that four companies had said
-- no, and nothing about whether they say no to THIS risk, to this CUSTOMER, or to everything this
-- quarter. That is the one question a placement officer asks of a declined submission.
--
-- ⛔ BOTH COLUMNS ARE NULLABLE WITH NO DEFAULT, and nothing is back-filled. A reason invented for
-- a decline that was recorded before today would be a statement about a named company that nobody
-- made. Every existing row comes out of this migration with NULL in both, asserted below.

CREATE TABLE "DeclineReason" (
  "id"            TEXT         NOT NULL,
  "code"          TEXT         NOT NULL,
  "nameEn"        TEXT         NOT NULL,
  "nameAr"        TEXT         NOT NULL,
  "descriptionAr" TEXT,
  "displayOrder"  INTEGER      NOT NULL,
  "isActive"      BOOLEAN      NOT NULL DEFAULT true,
  "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DeclineReason_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DeclineReason_code_key" ON "DeclineReason"("code");

ALTER TABLE "DeclineReason" ADD CONSTRAINT "DeclineReason_description_required"
  CHECK ("descriptionAr" IS NOT NULL AND btrim("descriptionAr") <> '');

-- ⛔ NO ROW-LEVEL SECURITY: `DeclineReason` carries no `organizationId`, so it is not
-- tenant-scoped and a policy on it would match nothing for ever. It is a PLATFORM catalogue.

ALTER TABLE "RFQInsurer" ADD COLUMN "declineReasonCode" TEXT;
ALTER TABLE "RFQInsurer" ADD COLUMN "declineNote"       TEXT;

-- 🔴 AND A REASON CANNOT EXIST WITHOUT A DECLINE, which the DATABASE enforces rather than a
-- service. A reason on a `SENT` submission is a record saying a company refused something it is
-- still being asked — and a service-level check is true of one route, where this is true of every
-- writer. ⚠️ The converse is NOT enforced: a decline with no reason is the ordinary state of
-- every row written before today, and of every company that declines without saying why.
ALTER TABLE "RFQInsurer" ADD CONSTRAINT "RFQInsurer_decline_reason_needs_a_decline"
  CHECK (
    ("declineReasonCode" IS NULL AND "declineNote" IS NULL)
    OR "status" = 'DECLINED'
  );

DO $$
DECLARE
  checks INTEGER;
  cols   INTEGER;
  rows_s INTEGER;
BEGIN
  SELECT count(*) INTO checks
    FROM pg_constraint
   WHERE conname IN (
     'DeclineReason_description_required',
     'RFQInsurer_decline_reason_needs_a_decline'
   );
  IF checks <> 2 THEN
    RAISE EXCEPTION 'expected both CHECKs, found %', checks;
  END IF;

  SELECT count(*) INTO cols
    FROM information_schema.columns
   WHERE table_name = 'RFQInsurer'
     AND column_name IN ('declineReasonCode', 'declineNote');
  IF cols <> 2 THEN
    RAISE EXCEPTION 'expected both columns on RFQInsurer, found %', cols;
  END IF;

  SELECT count(*) INTO rows_s
    FROM "RFQInsurer"
   WHERE "declineReasonCode" IS NOT NULL OR "declineNote" IS NOT NULL;
  IF rows_s <> 0 THEN
    RAISE EXCEPTION 'a reason is set on % submission(s); this migration back-fills nothing', rows_s;
  END IF;
END $$;
