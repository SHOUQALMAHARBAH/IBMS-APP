-- MODULE 5 — OWNER DECISION 211 ANSWER 5: THE DEFAULT OF NINE LEAVES THE SCHEMA.
--
-- «يبقى ٩، ويخرج من الكود إلى جدول المُدد، ولا يُسمّى قانونياً.»
--
-- `RFQ.followUpThresholdDays` was `INTEGER NOT NULL DEFAULT 9`: one number for every company and
-- every office, with no source, applied by the database when a request named none. The general
-- figure is a row of the durations table now — `SlaPolicy`, process `rfq_quote_response`, 9
-- BUSINESS_DAYS, `INTERNAL_POLICY` — which the office edits on `/sla-policies` and which no
-- screen can call legal, because legal figures live in `LegalValue` and not there.
--
-- ⛔ NO EXISTING RFQ CHANGES. The column keeps the figure each request started on («والمعاملة تمشي
--    على الرقم الذي بدأت عليه», decision 137); only the DEFAULT is dropped.
--
-- ## WHY THIS MIGRATION ALSO WRITES A ROW, WHEN THE OTHER TWENTY DURATIONS ARE WRITTEN BY THE SEED
--
-- MEASURED 2026-12-24: `SlaPolicy` has exactly two writers — `db:seed`, for the DEFAULT office
-- only, and the durations screen. An office REGISTERED through the application, and the second
-- demo office, hold no durations rows at all. For the twenty that existed before today that is
-- module 2's to answer and is reported, not changed, here. But for THIS row the decision's own
-- sentence is «الرقم العام الذي يبدأ عليه كل مكتب», and `RfqService.create` now REFUSES when no
-- row is in force rather than fall back to a number in the code — so dropping the default without
-- giving every existing office its row would turn a missing default into a refused request for
-- quotes in every office but one.
--
-- ⟶ Every BROKERAGE office that has no `rfq_quote_response` row gets one. Registration writes the
--   same row for a new office (`office-registration.service.ts`), from the same seed constant.
--
-- `calendarOwner` is COUNTERPARTY: decision 200 ruling 2, «ولكلِّ شركةِ تأمينٍ أيامُها، ومهلةُ ردِّها
-- تُعَدُّ على أيامِها هي لا أيامِ المكتب» — and the enum's own comment names «an insurer answering
-- an RFQ» as the case it exists for. That is not this migration deciding whose deadline it is; the
-- RFQ follow-up has counted on the insurer's week since module 2 (`rfq.service.ts`), and the row
-- states what the code already does.

ALTER TABLE "RFQ" ALTER COLUMN "followUpThresholdDays" DROP DEFAULT;

INSERT INTO "SlaPolicy"
  ("id", "organizationId", "policyCode", "policyName", "processType", "description",
   "durationValue", "durationUnit", "calendarOwner", "calendarType", "timezone",
   "sourceType", "status", "createdByUserId", "createdAt", "updatedAt", "effectiveFrom")
SELECT gen_random_uuid()::text, o."id", 'SLA-RFQ-QUOTE-RESPONSE', 'Insurer response to a request for quotes',
       'rfq_quote_response',
       'The office''s general figure for how long an insurer takes to answer a request for quotes, after which a follow-up alert is raised. An office default (owner decision 211 answer 5): not a legal period, and editable by the office. A company with its own agreed figure carries it on its agreement record.',
       9, 'BUSINESS_DAYS', 'COUNTERPARTY', 'JORDAN_STANDARD', 'Asia/Amman',
       'INTERNAL_POLICY', 'ACTIVE', 'migration:20270120130000', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM "Organization" o
 WHERE o."type" = 'BROKERAGE_OFFICE'
   AND NOT EXISTS (
     SELECT 1 FROM "SlaPolicy" p
      WHERE p."organizationId" = o."id" AND p."processType" = 'rfq_quote_response'
   );

DO $$
DECLARE
  n INTEGER;
BEGIN
  SELECT count(*) INTO n FROM information_schema.columns
   WHERE table_name = 'RFQ' AND column_name = 'followUpThresholdDays' AND column_default IS NOT NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION 'RFQ.followUpThresholdDays still carries a default';
  END IF;
  SELECT count(*) INTO n FROM "Organization" o
   WHERE o."type" = 'BROKERAGE_OFFICE'
     AND NOT EXISTS (SELECT 1 FROM "SlaPolicy" p
                      WHERE p."organizationId" = o."id" AND p."processType" = 'rfq_quote_response');
  IF n <> 0 THEN
    RAISE EXCEPTION '% brokerage office(s) have no rfq_quote_response duration row', n;
  END IF;
  RAISE NOTICE 'rfq default: the schema default is gone; every brokerage office holds its own rfq_quote_response row';
END $$;
