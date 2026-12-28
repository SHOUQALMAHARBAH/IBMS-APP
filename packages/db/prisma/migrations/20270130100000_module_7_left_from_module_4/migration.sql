-- MODULE 7, LEFT FROM MODULE 4 (owner decision 236).

-- ---------------------------------------------------------------------------
-- 1 · The approved claims-collection text, for every office still on the shipped one
-- ---------------------------------------------------------------------------
-- A NEW version: whoever signed the earlier one keeps the text he saw. An office whose version in force
-- was written by somebody in it is not touched, and one with no version yet starts from the new text.
INSERT INTO "MandateTextVersion"
  ("id", "organizationId", "kind", "versionNumber", "bodyAr", "publishedAt")
SELECT gen_random_uuid()::text, v."organizationId", v."kind", v."versionNumber" + 1,
       'أفوّض مكتب الوساطة المذكور في هذا المستند بأن يقبض نيابةً عنّي من شركة التأمين المبالغ التي تُستحقّ لي عن مطالباتي في فروع التأمين المذكورة، وأن يسلّمها لي خلال ثلاثة أيام عمل من استلامها.' || E'\n\n' ||
       'هذا التفويض خاصّ بقبض مبالغ المطالبات وحده، ولا يُغني عنه أي تفويض آخر أعطيته للمكتب.' || E'\n\n' ||
       'لا يمنعني هذا التفويض من أن أقبض هذه المبالغ بنفسي من شركة التأمين.' || E'\n\n' ||
       'يحقّ لي أن أسحب هذا التفويض في أي وقت، بلا شرط وبلا مقابل.',
       CURRENT_TIMESTAMP
  FROM "MandateTextVersion" v
 WHERE v."kind" = 'CLAIMS_COLLECTION'
   AND v."publishedByUserId" IS NULL
   AND NOT EXISTS (
     SELECT 1 FROM "MandateTextVersion" n
      WHERE n."organizationId" = v."organizationId" AND n."kind" = v."kind"
        AND n."versionNumber" > v."versionNumber"
   );

-- ---------------------------------------------------------------------------
-- 2 · «يقترب من الانتهاء» is the office's own figure
-- ---------------------------------------------------------------------------
-- Not the seeded office: `db:seed` writes its rows, and skips a code that is already there.
INSERT INTO "SlaPolicy"
  ("id", "organizationId", "policyCode", "policyName", "processType", "description",
   "durationValue", "durationUnit", "calendarOwner", "calendarType", "timezone",
   "sourceType", "status", "createdByUserId", "createdAt", "updatedAt", "effectiveFrom")
SELECT gen_random_uuid()::text, o."id", 'SLA-MANDATE-ENDING-SOON', 'A mandate is about to end',
       'mandate_ending_soon',
       'How long before its end a mandate is listed as about to end. An office default (owner decision 236): not a legal period, and editable by the office.',
       30, 'CALENDAR_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman',
       'INTERNAL_POLICY', 'ACTIVE', 'migration:20270130100000', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM "Organization" o
 WHERE o."type" = 'BROKERAGE_OFFICE'
   AND o."id" <> '00000000-0000-0000-0000-000000000001'
   AND NOT EXISTS (
     SELECT 1 FROM "SlaPolicy" p
      WHERE p."organizationId" = o."id"
        AND (p."processType" = 'mandate_ending_soon' OR p."policyCode" = 'SLA-MANDATE-ENDING-SOON')
   );

-- ---------------------------------------------------------------------------
-- 3 and 4 · A customer is told once: the row is claimed before anything is sent
-- ---------------------------------------------------------------------------
CREATE TYPE "PrivacyNoticeDeliveryState" AS ENUM ('SENDING', 'FAILED', 'TOLD');
CREATE TYPE "PrivacyNoticeChannel" AS ENUM ('EMAIL', 'PHONE', 'IN_PERSON', 'TEXT_MESSAGE', 'LETTER');
ALTER TABLE "PrivacyNoticeDelivery"
  ADD COLUMN "state" "PrivacyNoticeDeliveryState" NOT NULL DEFAULT 'TOLD',
  ADD COLUMN "claimedAt" TIMESTAMP(3);
UPDATE "PrivacyNoticeDelivery" SET "claimedAt" = "sentAt";
ALTER TABLE "PrivacyNoticeDelivery"
  ALTER COLUMN "state" DROP DEFAULT,
  ALTER COLUMN "claimedAt" SET NOT NULL,
  ALTER COLUMN "claimedAt" SET DEFAULT CURRENT_TIMESTAMP,
  ALTER COLUMN "sentAt" DROP NOT NULL,
  ALTER COLUMN "sentAt" DROP DEFAULT,
  ALTER COLUMN "channel" DROP DEFAULT,
  ALTER COLUMN "channel" TYPE "PrivacyNoticeChannel" USING "channel"::"PrivacyNoticeChannel",
  ADD CONSTRAINT "PrivacyNoticeDelivery_told_has_its_day"
    CHECK (("state" = 'TOLD') = ("sentAt" IS NOT NULL));
