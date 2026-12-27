-- ============================================================================
-- MODULE 4 — the customer's mandate, the link that carries it, the act done without one, and the
-- privacy notice sent to a customer («قرارات ٩ تشرين الأول» ٣٩–٤٢ و٤٤، والقرار ٢١٨).
--
-- Additive: seven tables, one document category and one office duration. No existing row changes.
-- ============================================================================

-- CreateEnum
CREATE TYPE "MandateTextKind" AS ENUM ('MANDATE', 'CLAIMS_COLLECTION');

-- CreateEnum
CREATE TYPE "MandateKind" AS ENUM ('GENERAL', 'ONE_REQUEST', 'CLAIMS_COLLECTION');

-- CreateEnum
CREATE TYPE "MandateMethod" AS ENUM ('CUSTOMER_LINK', 'SIGNED_PAPER');

-- CreateEnum
CREATE TYPE "MandateEventKind" AS ENUM ('CONFIRMED_BY_CUSTOMER', 'DECLINED_BY_CUSTOMER', 'CONFIRMED_BY_SIGNED_PAPER', 'WITHDRAWN_BY_CUSTOMER', 'WITHDRAWAL_RECORDED', 'REQUEST_CANCELLED', 'REPLACED');

-- CreateEnum
CREATE TYPE "MandateLinkPurpose" AS ENUM ('CONFIRM', 'WITHDRAW');

-- CreateEnum
CREATE TYPE "MandateLinkCloseReason" AS ENUM ('ANSWERED', 'WRONG_ATTEMPTS', 'NEWER_LINK', 'NOT_NEEDED');

-- CreateEnum
CREATE TYPE "MandateWarnedOperation" AS ENUM ('REQUEST_QUOTES', 'RECORD_QUOTATION', 'ISSUE_POLICY', 'REQUEST_ENDORSEMENT', 'SEND_CLAIM', 'CLAIM_APPROVED');

-- CreateEnum
CREATE TYPE "MandateGap" AS ENUM ('NEVER_GIVEN', 'AWAITING_CUSTOMER', 'DECLINED', 'WITHDRAWN', 'ENDED', 'NOT_STARTED', 'LINE_NOT_COVERED');

-- AlterEnum
ALTER TYPE "DocumentCategory" ADD VALUE 'SIGNED_MANDATE';

-- CreateTable
CREATE TABLE "MandateTextVersion" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.current_org_id', true),
    "kind" "MandateTextKind" NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "bodyAr" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedByUserId" TEXT,
    "publishedByNameShown" TEXT,

    CONSTRAINT "MandateTextVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Mandate" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.current_org_id', true),
    "customerId" TEXT NOT NULL,
    "kind" "MandateKind" NOT NULL,
    "method" "MandateMethod" NOT NULL,
    "opportunityId" TEXT,
    "textVersionId" TEXT NOT NULL,
    "textShown" TEXT NOT NULL,
    "customerNameShown" TEXT NOT NULL,
    "officeNameShown" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE,
    "replacesMandateId" TEXT,
    "signedDocumentId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdByNameShown" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Mandate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MandateLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.current_org_id', true),
    "mandateId" TEXT NOT NULL,
    "insuranceLineId" TEXT,
    "officeInsuranceLineId" TEXT,
    "nameShown" TEXT NOT NULL,

    CONSTRAINT "MandateLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MandateEvent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.current_org_id', true),
    "mandateId" TEXT NOT NULL,
    "kind" "MandateEventKind" NOT NULL,
    "actorUserId" TEXT,
    "actorNameShown" TEXT,
    "note" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MandateEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MandateLink" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.current_org_id', true),
    "mandateId" TEXT NOT NULL,
    "purpose" "MandateLinkPurpose" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "wrongAttempts" INTEGER NOT NULL DEFAULT 0,
    "closedAt" TIMESTAMP(3),
    "closeReason" "MandateLinkCloseReason",
    "sendOutcome" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MandateLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MandateWarning" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.current_org_id', true),
    "customerId" TEXT NOT NULL,
    "operation" "MandateWarnedOperation" NOT NULL,
    "gap" "MandateGap" NOT NULL,
    "lineNameShown" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedByNameShown" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT,
    "reasonByNameShown" TEXT,
    "reasonAt" TIMESTAMP(3),

    CONSTRAINT "MandateWarning_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrivacyNoticeDelivery" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.current_org_id', true),
    "privacyNoticeId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'EMAIL',
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentByUserId" TEXT NOT NULL,
    "sentByNameShown" TEXT NOT NULL,

    CONSTRAINT "PrivacyNoticeDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MandateTextVersion_organizationId_kind_versionNumber_key" ON "MandateTextVersion"("organizationId", "kind", "versionNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Mandate_signedDocumentId_key" ON "Mandate"("signedDocumentId");

-- CreateIndex
CREATE INDEX "Mandate_organizationId_createdAt_idx" ON "Mandate"("organizationId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Mandate_customerId_idx" ON "Mandate"("customerId");

-- CreateIndex
CREATE INDEX "Mandate_opportunityId_idx" ON "Mandate"("opportunityId");

-- CreateIndex
CREATE INDEX "Mandate_endsOn_idx" ON "Mandate"("endsOn");

-- CreateIndex
CREATE INDEX "MandateLine_organizationId_idx" ON "MandateLine"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "MandateLine_mandateId_insuranceLineId_key" ON "MandateLine"("mandateId", "insuranceLineId");

-- CreateIndex
CREATE UNIQUE INDEX "MandateLine_mandateId_officeInsuranceLineId_key" ON "MandateLine"("mandateId", "officeInsuranceLineId");

-- CreateIndex
CREATE INDEX "MandateEvent_organizationId_at_idx" ON "MandateEvent"("organizationId", "at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "MandateEvent_mandateId_kind_key" ON "MandateEvent"("mandateId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "MandateLink_tokenHash_key" ON "MandateLink"("tokenHash");

-- CreateIndex
CREATE INDEX "MandateLink_mandateId_idx" ON "MandateLink"("mandateId");

-- CreateIndex
CREATE INDEX "MandateLink_organizationId_closeReason_idx" ON "MandateLink"("organizationId", "closeReason");

-- CreateIndex
CREATE INDEX "MandateWarning_organizationId_recordedAt_idx" ON "MandateWarning"("organizationId", "recordedAt" DESC);

-- CreateIndex
CREATE INDEX "MandateWarning_customerId_idx" ON "MandateWarning"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "MandateWarning_operation_entityId_key" ON "MandateWarning"("operation", "entityId");

-- CreateIndex
CREATE INDEX "PrivacyNoticeDelivery_organizationId_idx" ON "PrivacyNoticeDelivery"("organizationId");

-- CreateIndex
CREATE INDEX "PrivacyNoticeDelivery_customerId_idx" ON "PrivacyNoticeDelivery"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "PrivacyNoticeDelivery_privacyNoticeId_customerId_key" ON "PrivacyNoticeDelivery"("privacyNoticeId", "customerId");

-- AddForeignKey
ALTER TABLE "MandateTextVersion" ADD CONSTRAINT "MandateTextVersion_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mandate" ADD CONSTRAINT "Mandate_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mandate" ADD CONSTRAINT "Mandate_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mandate" ADD CONSTRAINT "Mandate_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "Opportunity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mandate" ADD CONSTRAINT "Mandate_textVersionId_fkey" FOREIGN KEY ("textVersionId") REFERENCES "MandateTextVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mandate" ADD CONSTRAINT "Mandate_replacesMandateId_fkey" FOREIGN KEY ("replacesMandateId") REFERENCES "Mandate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mandate" ADD CONSTRAINT "Mandate_signedDocumentId_fkey" FOREIGN KEY ("signedDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MandateLine" ADD CONSTRAINT "MandateLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MandateLine" ADD CONSTRAINT "MandateLine_mandateId_fkey" FOREIGN KEY ("mandateId") REFERENCES "Mandate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MandateLine" ADD CONSTRAINT "MandateLine_insuranceLineId_fkey" FOREIGN KEY ("insuranceLineId") REFERENCES "InsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MandateLine" ADD CONSTRAINT "MandateLine_officeInsuranceLineId_fkey" FOREIGN KEY ("officeInsuranceLineId") REFERENCES "OfficeInsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MandateEvent" ADD CONSTRAINT "MandateEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MandateEvent" ADD CONSTRAINT "MandateEvent_mandateId_fkey" FOREIGN KEY ("mandateId") REFERENCES "Mandate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MandateLink" ADD CONSTRAINT "MandateLink_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MandateLink" ADD CONSTRAINT "MandateLink_mandateId_fkey" FOREIGN KEY ("mandateId") REFERENCES "Mandate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MandateWarning" ADD CONSTRAINT "MandateWarning_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MandateWarning" ADD CONSTRAINT "MandateWarning_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivacyNoticeDelivery" ADD CONSTRAINT "PrivacyNoticeDelivery_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivacyNoticeDelivery" ADD CONSTRAINT "PrivacyNoticeDelivery_privacyNoticeId_fkey" FOREIGN KEY ("privacyNoticeId") REFERENCES "PrivacyNotice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivacyNoticeDelivery" ADD CONSTRAINT "PrivacyNoticeDelivery_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- What a row may say
-- ---------------------------------------------------------------------------
ALTER TABLE "MandateTextVersion" ADD CONSTRAINT "MandateTextVersion_says_something"
  CHECK (btrim("bodyAr") <> '' AND "versionNumber" >= 1);
ALTER TABLE "MandateTextVersion" ADD CONSTRAINT "MandateTextVersion_author_is_an_id_and_a_name"
  CHECK (("publishedByUserId" IS NULL) = ("publishedByNameShown" IS NULL));

ALTER TABLE "Mandate" ADD CONSTRAINT "Mandate_one_request_names_its_request"
  CHECK (("kind"::text = 'ONE_REQUEST') = ("opportunityId" IS NOT NULL));
-- «قرارات ٩ تشرين الأول» ٤١: a signed document, always.
ALTER TABLE "Mandate" ADD CONSTRAINT "Mandate_claims_collection_is_signed"
  CHECK ("kind"::text <> 'CLAIMS_COLLECTION' OR "method"::text = 'SIGNED_PAPER');
ALTER TABLE "Mandate" ADD CONSTRAINT "Mandate_signed_paper_has_its_file"
  CHECK (("method"::text = 'SIGNED_PAPER') = ("signedDocumentId" IS NOT NULL));
ALTER TABLE "Mandate" ADD CONSTRAINT "Mandate_ends_after_it_starts"
  CHECK ("endsOn" IS NULL OR "endsOn" >= "startsOn");

ALTER TABLE "MandateLine" ADD CONSTRAINT "MandateLine_is_one_line"
  CHECK (("insuranceLineId" IS NULL) <> ("officeInsuranceLineId" IS NULL));

-- ⛔ What the customer did carries no employee, and what an employee did carries one.
ALTER TABLE "MandateEvent" ADD CONSTRAINT "MandateEvent_customer_acts_name_no_employee"
  CHECK (
    ("kind"::text IN ('CONFIRMED_BY_CUSTOMER', 'DECLINED_BY_CUSTOMER', 'WITHDRAWN_BY_CUSTOMER'))
      = ("actorUserId" IS NULL)
    AND ("actorUserId" IS NULL) = ("actorNameShown" IS NULL)
  );

ALTER TABLE "MandateLink" ADD CONSTRAINT "MandateLink_closed_says_why"
  CHECK (("closedAt" IS NULL) = ("closeReason" IS NULL));
ALTER TABLE "MandateLink" ADD CONSTRAINT "MandateLink_five_wrong_attempts"
  CHECK ("wrongAttempts" BETWEEN 0 AND 5);
ALTER TABLE "MandateLink" ADD CONSTRAINT "MandateLink_confirmation_expires"
  CHECK ("purpose"::text <> 'CONFIRM' OR "expiresAt" IS NOT NULL);
ALTER TABLE "MandateLink" ADD CONSTRAINT "MandateLink_keeps_a_hash"
  CHECK ("tokenHash" ~ '^[0-9a-f]{64}$');
-- One open link per purpose: a newer one closes the older in the same transaction.
CREATE UNIQUE INDEX "MandateLink_one_open_per_purpose"
  ON "MandateLink"("mandateId", "purpose") WHERE "closedAt" IS NULL;

ALTER TABLE "MandateWarning" ADD CONSTRAINT "MandateWarning_reason_meets_the_shared_floor"
  CHECK ("reason" IS NULL OR length(btrim("reason")) >= 10);
ALTER TABLE "MandateWarning" ADD CONSTRAINT "MandateWarning_reason_has_a_name_and_a_date"
  CHECK (
    ("reason" IS NULL) = ("reasonAt" IS NULL)
    AND ("reason" IS NULL) = ("reasonByNameShown" IS NULL)
  );

-- ---------------------------------------------------------------------------
-- Nothing is overwritten
-- ---------------------------------------------------------------------------
CREATE FUNCTION "mandate_record_is_append_only"() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: a change is a new row', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "MandateTextVersion_is_append_only" BEFORE UPDATE OR DELETE ON "MandateTextVersion"
  FOR EACH ROW EXECUTE FUNCTION "mandate_record_is_append_only"();
CREATE TRIGGER "Mandate_is_append_only" BEFORE UPDATE OR DELETE ON "Mandate"
  FOR EACH ROW EXECUTE FUNCTION "mandate_record_is_append_only"();
CREATE TRIGGER "MandateLine_is_append_only" BEFORE UPDATE OR DELETE ON "MandateLine"
  FOR EACH ROW EXECUTE FUNCTION "mandate_record_is_append_only"();
CREATE TRIGGER "MandateEvent_is_append_only" BEFORE UPDATE OR DELETE ON "MandateEvent"
  FOR EACH ROW EXECUTE FUNCTION "mandate_record_is_append_only"();

-- ⛔ An employee can never confirm for the customer. A customer's answer is written only for a
-- mandate whose own link was answered, in the same transaction; a signed paper is a different event
-- and only a mandate that carries its paper has it.
CREATE FUNCTION "mandate_event_is_what_happened"() RETURNS TRIGGER AS $$
BEGIN
  IF NEW."kind"::text IN ('CONFIRMED_BY_CUSTOMER', 'DECLINED_BY_CUSTOMER') AND NOT EXISTS (
    SELECT 1 FROM "MandateLink" l
     WHERE l."mandateId" = NEW."mandateId" AND l."purpose"::text = 'CONFIRM'
       AND l."closeReason"::text = 'ANSWERED'
  ) THEN
    RAISE EXCEPTION 'MandateEvent: % is written only when the customer answered the link', NEW."kind";
  END IF;
  IF NEW."kind"::text = 'WITHDRAWN_BY_CUSTOMER' AND NOT EXISTS (
    SELECT 1 FROM "MandateLink" l
     WHERE l."mandateId" = NEW."mandateId" AND l."purpose"::text = 'WITHDRAW'
       AND l."closeReason"::text = 'ANSWERED'
  ) THEN
    RAISE EXCEPTION 'MandateEvent: the customer withdraws from the link, not through an employee';
  END IF;
  IF NEW."kind"::text = 'CONFIRMED_BY_SIGNED_PAPER' AND NOT EXISTS (
    SELECT 1 FROM "Mandate" m
     WHERE m."id" = NEW."mandateId" AND m."method"::text = 'SIGNED_PAPER'
  ) THEN
    RAISE EXCEPTION 'MandateEvent: only a mandate that carries its signed paper is confirmed by one';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "MandateEvent_is_what_happened" BEFORE INSERT ON "MandateEvent"
  FOR EACH ROW EXECUTE FUNCTION "mandate_event_is_what_happened"();

-- ---------------------------------------------------------------------------
-- One office never reads another's
-- ---------------------------------------------------------------------------
ALTER TABLE "MandateTextVersion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MandateTextVersion" FORCE ROW LEVEL SECURITY;
CREATE POLICY "MandateTextVersion_tenant_isolation" ON "MandateTextVersion"
  USING ("organizationId" = current_setting('app.current_org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "Mandate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Mandate" FORCE ROW LEVEL SECURITY;
CREATE POLICY "Mandate_tenant_isolation" ON "Mandate"
  USING ("organizationId" = current_setting('app.current_org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "MandateLine" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MandateLine" FORCE ROW LEVEL SECURITY;
CREATE POLICY "MandateLine_tenant_isolation" ON "MandateLine"
  USING ("organizationId" = current_setting('app.current_org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "MandateEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MandateEvent" FORCE ROW LEVEL SECURITY;
CREATE POLICY "MandateEvent_tenant_isolation" ON "MandateEvent"
  USING ("organizationId" = current_setting('app.current_org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "MandateLink" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MandateLink" FORCE ROW LEVEL SECURITY;
CREATE POLICY "MandateLink_tenant_isolation" ON "MandateLink"
  USING ("organizationId" = current_setting('app.current_org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "MandateWarning" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MandateWarning" FORCE ROW LEVEL SECURITY;
CREATE POLICY "MandateWarning_tenant_isolation" ON "MandateWarning"
  USING ("organizationId" = current_setting('app.current_org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));
ALTER TABLE "PrivacyNoticeDelivery" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PrivacyNoticeDelivery" FORCE ROW LEVEL SECURITY;
CREATE POLICY "PrivacyNoticeDelivery_tenant_isolation" ON "PrivacyNoticeDelivery"
  USING ("organizationId" = current_setting('app.current_org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));

-- ---------------------------------------------------------------------------
-- How long a link works: the office's own figure, seven days until it says otherwise
-- ---------------------------------------------------------------------------
-- Not the seeded office: `db:seed` writes its rows, and skips a code that is already there.
INSERT INTO "SlaPolicy"
  ("id", "organizationId", "policyCode", "policyName", "processType", "description",
   "durationValue", "durationUnit", "calendarOwner", "calendarType", "timezone",
   "sourceType", "status", "createdByUserId", "createdAt", "updatedAt", "effectiveFrom")
SELECT gen_random_uuid()::text, o."id", 'SLA-MANDATE-LINK-EXPIRY', 'Mandate link sent to the customer',
       'mandate_link_expiry',
       'How long the link that asks a customer to confirm a mandate works. An office default (owner decision 218 answer 1): not a legal period, and editable by the office.',
       7, 'CALENDAR_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman',
       'INTERNAL_POLICY', 'ACTIVE', 'migration:20270129100000', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM "Organization" o
 WHERE o."type" = 'BROKERAGE_OFFICE'
   AND o."id" <> '00000000-0000-0000-0000-000000000001'
   AND NOT EXISTS (
     SELECT 1 FROM "SlaPolicy" p
      WHERE p."organizationId" = o."id"
        AND (p."processType" = 'mandate_link_expiry' OR p."policyCode" = 'SLA-MANDATE-LINK-EXPIRY')
   );
