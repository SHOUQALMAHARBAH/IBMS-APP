-- MODULE 17 — THE STATEMENT OF ACCOUNT, ITS LINK, ITS HANDING OVER AND THE CUSTOMER'S CONSENT TO THE CHANNEL.
--
-- Four tenant tables under the one policy every tenant table has. A statement is what stood in the
-- movements of money the day it was prepared, kept encrypted; it is never rewritten.

-- CreateEnum
CREATE TYPE "CustomerStatementLinkCloseReason" AS ENUM ('OPENED', 'REPLACED', 'WRONG_ATTEMPTS');

-- CreateEnum
CREATE TYPE "StatementSchedule" AS ENUM ('OFF', 'MONTHLY', 'QUARTERLY');

-- AlterTable
ALTER TABLE "OfficeRegulatorySetting" ADD COLUMN     "statementSchedule" "StatementSchedule" NOT NULL DEFAULT 'OFF',
ADD COLUMN     "statementScheduleSetAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "CustomerStatement" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "periodFrom" DATE NOT NULL,
    "periodTo" DATE NOT NULL,
    "language" "LanguagePreference" NOT NULL,
    "largeType" BOOLEAN NOT NULL DEFAULT false,
    "contentEnc" TEXT,
    "scheduled" BOOLEAN NOT NULL DEFAULT false,
    "preparedByUserId" TEXT NOT NULL,
    "preparedByNameShown" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerStatement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerStatementLink" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "statementId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "wrongAttempts" INTEGER NOT NULL DEFAULT 0,
    "closedAt" TIMESTAMP(3),
    "closeReason" "CustomerStatementLinkCloseReason",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerStatementLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerStatementHandOver" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "statementId" TEXT NOT NULL,
    "handedOn" DATE NOT NULL,
    "channel" "ClaimNoticeChannel" NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedByNameShown" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerStatementHandOver_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerChannelConsent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "channel" "ClaimNoticeChannel" NOT NULL,
    "givenOn" DATE NOT NULL,
    "takenBy" "ConsentChannel" NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedByNameShown" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnOn" DATE,
    "withdrawnByUserId" TEXT,
    "withdrawnByNameShown" TEXT,

    CONSTRAINT "CustomerChannelConsent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CustomerStatement_organizationId_createdAt_idx" ON "CustomerStatement"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "CustomerStatement_customerId_idx" ON "CustomerStatement"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerStatementLink_tokenHash_key" ON "CustomerStatementLink"("tokenHash");

-- CreateIndex
CREATE INDEX "CustomerStatementLink_organizationId_idx" ON "CustomerStatementLink"("organizationId");

-- CreateIndex
CREATE INDEX "CustomerStatementLink_statementId_idx" ON "CustomerStatementLink"("statementId");

-- CreateIndex
CREATE INDEX "CustomerStatementHandOver_organizationId_recordedAt_idx" ON "CustomerStatementHandOver"("organizationId", "recordedAt");

-- CreateIndex
CREATE INDEX "CustomerStatementHandOver_statementId_idx" ON "CustomerStatementHandOver"("statementId");

-- CreateIndex
CREATE INDEX "CustomerChannelConsent_organizationId_idx" ON "CustomerChannelConsent"("organizationId");

-- CreateIndex
CREATE INDEX "CustomerChannelConsent_customerId_channel_idx" ON "CustomerChannelConsent"("customerId", "channel");

-- AddForeignKey
ALTER TABLE "CustomerStatement" ADD CONSTRAINT "CustomerStatement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerStatement" ADD CONSTRAINT "CustomerStatement_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerStatementLink" ADD CONSTRAINT "CustomerStatementLink_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerStatementLink" ADD CONSTRAINT "CustomerStatementLink_statementId_fkey" FOREIGN KEY ("statementId") REFERENCES "CustomerStatement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerStatementHandOver" ADD CONSTRAINT "CustomerStatementHandOver_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerStatementHandOver" ADD CONSTRAINT "CustomerStatementHandOver_statementId_fkey" FOREIGN KEY ("statementId") REFERENCES "CustomerStatement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerChannelConsent" ADD CONSTRAINT "CustomerChannelConsent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerChannelConsent" ADD CONSTRAINT "CustomerChannelConsent_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "CustomerStatement" ADD CONSTRAINT "CustomerStatement_period" CHECK ("periodTo" >= "periodFrom");
-- The office's schedule prepares one statement for one customer and one period, whoever runs it twice.
CREATE UNIQUE INDEX "CustomerStatement_one_scheduled" ON "CustomerStatement"("organizationId", "customerId", "periodFrom", "periodTo")
  WHERE "scheduled";
CREATE TRIGGER "CustomerStatement_record" BEFORE UPDATE OR DELETE ON "CustomerStatement"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"('{}', '{}');

ALTER TABLE "CustomerStatementLink"
  ADD CONSTRAINT "CustomerStatementLink_closed_with_its_reason" CHECK (("closedAt" IS NULL) = ("closeReason" IS NULL)),
  ADD CONSTRAINT "CustomerStatementLink_attempts" CHECK ("wrongAttempts" >= 0);
-- 🔴 One link of a statement is open at a time: the last one sent.
CREATE UNIQUE INDEX "CustomerStatementLink_one_open" ON "CustomerStatementLink"("statementId") WHERE "closedAt" IS NULL;
CREATE TRIGGER "CustomerStatementLink_record" BEFORE UPDATE OR DELETE ON "CustomerStatementLink"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"('{wrongAttempts,closedAt,closeReason}', '{closedAt,closeReason}');

-- «قرارات ٩ تشرين الأول» رقم ٤٤ — WhatsApp is no way of telling a customer, and a telephone hands over no paper.
ALTER TABLE "CustomerStatementHandOver" ADD CONSTRAINT "CustomerStatementHandOver_channel"
  CHECK ("channel" IN ('IN_PERSON', 'EMAIL', 'LETTER'));
CREATE TRIGGER "CustomerStatementHandOver_record" BEFORE UPDATE OR DELETE ON "CustomerStatementHandOver"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"('{}', '{}');

ALTER TABLE "CustomerChannelConsent"
  ADD CONSTRAINT "CustomerChannelConsent_channel" CHECK ("channel" IN ('EMAIL', 'TEXT_MESSAGE')),
  ADD CONSTRAINT "CustomerChannelConsent_withdrawal_is_whole"
  CHECK (("withdrawnOn" IS NULL) = ("withdrawnByUserId" IS NULL) AND ("withdrawnOn" IS NULL OR "withdrawnOn" >= "givenOn"));
CREATE UNIQUE INDEX "CustomerChannelConsent_one_in_force" ON "CustomerChannelConsent"("customerId", "channel")
  WHERE "withdrawnOn" IS NULL;
CREATE TRIGGER "CustomerChannelConsent_record" BEFORE UPDATE OR DELETE ON "CustomerChannelConsent"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"('{withdrawnOn,withdrawnByUserId,withdrawnByNameShown}', '{withdrawnOn,withdrawnByUserId,withdrawnByNameShown}');

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['CustomerStatement', 'CustomerStatementLink', 'CustomerStatementHandOver', 'CustomerChannelConsent'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING ("organizationId" = current_setting(''app.current_org_id'', true)) WITH CHECK ("organizationId" = current_setting(''app.current_org_id'', true))',
                   t || '_tenant_isolation', t);
  END LOOP;
END $$;

-- An erasure reaches the statements and empties them; a blocked customer is found behind them.
INSERT INTO "erasure_private"."reach" ("step", "tbl", "fk", "parent") VALUES
  (170, 'CustomerStatement', 'customerId', 'Customer');
INSERT INTO "erasure_private"."identity_column" ("tbl", "col", "mode") VALUES
  ('CustomerStatement', 'contentEnc', 'NULL');

DO $$
DECLARE
  body text := pg_get_functiondef('"blocked_customers_behind"(text[])'::regprocedure);
  here text := 'UNION SELECT "customerId" FROM "CustomerMessage" WHERE "id" = ANY (p_ids)';
BEGIN
  IF (length(body) - length(replace(body, here, ''))) <> length(here) THEN
    RAISE EXCEPTION 'module 17: blocked_customers_behind does not hold once: %', here;
  END IF;
  EXECUTE replace(body, here, here || E'\n    '
    || 'UNION SELECT "customerId" FROM "CustomerStatement" WHERE "id" = ANY (p_ids)' || E'\n    '
    || 'UNION SELECT "customerId" FROM "CustomerChannelConsent" WHERE "id" = ANY (p_ids)');
END $$;

-- What was sent before a message had its own row, so the office's list of messages is whole from its
-- first day: the links of module 4 and the notices of the end of a policy.
INSERT INTO "CustomerMessage"
  ("id", "organizationId", "customerId", "kind", "aboutEntityType", "aboutEntityId", "state", "claimedAt",
   "settledAt", "sentByUserId", "sentByNameShown")
SELECT gen_random_uuid()::text, l."organizationId", m."customerId",
       CASE l."purpose" WHEN 'CONFIRM' THEN 'mandate_request' ELSE 'mandate_withdrawal_link' END,
       'Mandate', l."mandateId", CASE WHEN l."sendOutcome" = 'SENT' THEN 'SENT' ELSE 'FAILED' END::"CustomerMessageState",
       l."createdAt", COALESCE(l."sentAt", l."createdAt"), u."id", u."fullName"
  FROM "MandateLink" l
  JOIN "Mandate" m ON m."id" = l."mandateId"
  JOIN "User" u ON u."organizationId" = l."organizationId"
   AND u."id" = COALESCE(l."createdByUserId", (SELECT s."id" FROM "User" s
        WHERE s."organizationId" = l."organizationId" AND s."email" = 'system@ibms.internal'))
 WHERE l."sendOutcome" IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM "CustomerMessage" c WHERE c."aboutEntityId" = l."mandateId");
INSERT INTO "CustomerMessage"
  ("id", "organizationId", "customerId", "kind", "aboutEntityType", "aboutEntityId", "state", "claimedAt",
   "settledAt", "sentByUserId", "sentByNameShown")
SELECT gen_random_uuid()::text, n."organizationId", p."customerId", 'policy_end_notice', 'Policy',
       n."policyId" || ':' || n."kind", 'SENT', n."recordedAt", n."recordedAt", u."id", u."fullName"
  FROM "PolicyEndNotice" n
  JOIN "Policy" p ON p."id" = n."policyId"
  JOIN "User" u ON u."id" = n."recordedByUserId"
 WHERE n."messageText" IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM "CustomerMessage" c WHERE c."aboutEntityId" = n."policyId" || ':' || n."kind");

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
   WHERE ns.nspname = 'public' AND c.relrowsecurity AND c.relforcerowsecurity
     AND c.relname IN ('CustomerStatement', 'CustomerStatementLink', 'CustomerStatementHandOver', 'CustomerChannelConsent');
  IF n <> 4 THEN RAISE EXCEPTION 'module 17: four tables under FORCED row security were expected and there are %', n; END IF;
END $$;
