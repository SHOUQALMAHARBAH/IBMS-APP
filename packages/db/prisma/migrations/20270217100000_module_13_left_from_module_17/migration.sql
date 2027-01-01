-- MODULE 13, PART 2 — LEFT FROM MODULE 17

-- 1. OWNER DECISION 251: the link of a statement opens again for three days from its first opening.
ALTER TABLE "CustomerStatementLink" ADD COLUMN "openedAt" TIMESTAMP(3), ADD COLUMN "readableUntil" TIMESTAMP(3);

-- The links opened before this closed as they were opened, and stay closed.
ALTER TABLE "CustomerStatementLink" DISABLE TRIGGER "CustomerStatementLink_record";
UPDATE "CustomerStatementLink" SET "openedAt" = "closedAt", "readableUntil" = "closedAt" WHERE "closeReason" = 'OPENED';
ALTER TABLE "CustomerStatementLink" ENABLE TRIGGER "CustomerStatementLink_record";

ALTER TABLE "CustomerStatementLink" ADD CONSTRAINT "CustomerStatementLink_opened_until"
  CHECK (("openedAt" IS NULL) = ("readableUntil" IS NULL) AND ("openedAt" IS NULL OR "readableUntil" >= "openedAt"));
DROP TRIGGER "CustomerStatementLink_record" ON "CustomerStatementLink";
CREATE TRIGGER "CustomerStatementLink_record" BEFORE UPDATE OR DELETE ON "CustomerStatementLink"
  FOR EACH ROW EXECUTE FUNCTION "gate_only_these_columns_move"(
    '{wrongAttempts,openedAt,readableUntil,closedAt,closeReason}', '{openedAt,readableUntil,closedAt,closeReason}');

-- The three days are the office's own. Not the seeded office: `db:seed` writes its rows, and skips a code that is there.
INSERT INTO "SlaPolicy"
  ("id", "organizationId", "policyCode", "policyName", "processType", "description",
   "durationValue", "durationUnit", "calendarOwner", "calendarType", "timezone",
   "sourceType", "status", "createdByUserId", "createdAt", "updatedAt", "effectiveFrom")
SELECT gen_random_uuid()::text, o."id", 'SLA-STATEMENT-LINK-REOPENING', 'Statement link, after its first opening',
       'statement_link_reopening',
       'How long the link of a statement of account opens again after the customer first opened it. An office default (owner decision 251): not a legal period, and editable by the office.',
       3, 'CALENDAR_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman',
       'INTERNAL_POLICY', 'ACTIVE', 'migration:20270217100000', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM "Organization" o
 WHERE o."type" = 'BROKERAGE_OFFICE'
   AND o."id" <> '00000000-0000-0000-0000-000000000001'
   AND NOT EXISTS (
     SELECT 1 FROM "SlaPolicy" p
      WHERE p."organizationId" = o."id"
        AND (p."processType" = 'statement_link_reopening' OR p."policyCode" = 'SLA-STATEMENT-LINK-REOPENING')
   );

-- 2. A REQUEST FOR QUOTES TAKES THE YEAR OF THE OFFICE'S OWN DAY, as an invoice, a paper and a settlement do: from
-- midnight to three on the first of January it took the year that had ended.
CREATE OR REPLACE FUNCTION "RFQ_assign_request_number"() RETURNS trigger AS $$
DECLARE
  y INTEGER := EXTRACT(YEAR FROM (COALESCE(NEW."issuedAt", CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Amman')::int;
  n INTEGER;
BEGIN
  IF NEW."requestNumber" IS NOT NULL AND btrim(NEW."requestNumber") <> '' THEN
    RETURN NEW;
  END IF;
  INSERT INTO "OfficeCounter" ("organizationId", "kind", "year", "lastValue")
  VALUES (NEW."organizationId", 'RFQ', y, 1)
  ON CONFLICT ("organizationId", "kind", "year")
  DO UPDATE SET "lastValue" = "OfficeCounter"."lastValue" + 1
  RETURNING "lastValue" INTO n;
  NEW."requestNumber" := 'RFQ-' || y || '-' || lpad(n::text, 6, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
