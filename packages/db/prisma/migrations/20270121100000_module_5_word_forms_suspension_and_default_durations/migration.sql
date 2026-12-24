-- MODULE 5, LAST PART — owner decisions 215 (Word forms, the signed copy), 217 («موقوفة») and
-- 137 §9 (every registered office starts on the default durations).
--
-- Four things, none of which rewrites a row that exists:
--   1. two document categories, and the two links from a form version / an agreement row to the
--      stored file they were read from;
--   2. the agreement's suspension flag and its written reason;
--   3. the default duration rows for every brokerage office that lacks them — ONLY the missing
--      ones, never a row an office already has, and none of them marked legal;
--   4. assertions that each of the above is true before this migration is allowed to finish.

-- 1 — categories. Not used in this migration (a new enum value cannot be, in the transaction
-- that adds it), only made available to the code that stores the files.
ALTER TYPE "DocumentCategory" ADD VALUE IF NOT EXISTS 'INSURER_FORM_SOURCE';
ALTER TYPE "DocumentCategory" ADD VALUE IF NOT EXISTS 'INSURER_AGREEMENT_SIGNED_COPY';

ALTER TABLE "OfficeInsurerFormTemplate" ADD COLUMN "sourceDocumentId" TEXT;
ALTER TABLE "OfficeInsurerFormTemplate"
  ADD CONSTRAINT "OfficeInsurerFormTemplate_sourceDocumentId_fkey"
  FOREIGN KEY ("sourceDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 2 — the agreement. Both new columns are covered by `InsurerAgreement_append_only` as it stands:
-- that trigger compares the WHOLE row (`to_jsonb(NEW) - 'effectiveTo'`), so a closed row's
-- suspension can no more be rewritten than its dates can.
ALTER TABLE "InsurerAgreement" ADD COLUMN "signedCopyDocumentId" TEXT;
ALTER TABLE "InsurerAgreement" ADD COLUMN "suspended" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "InsurerAgreement" ADD COLUMN "suspensionNote" TEXT;
ALTER TABLE "InsurerAgreement"
  ADD CONSTRAINT "InsurerAgreement_signedCopyDocumentId_fkey"
  FOREIGN KEY ("signedCopyDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- «بسبب مكتوب»: a suspended row with no reason is the half of the decision that cannot be read back.
ALTER TABLE "InsurerAgreement" ADD CONSTRAINT "InsurerAgreement_suspended_states_its_reason"
  CHECK (NOT "suspended" OR btrim(coalesce("suspensionNote", '')) <> '');

-- 3 — the default durations (decision 137 §9). GENERATED from `officeDefaultDurationRows()` in
-- apps/api/src/modules/sla/rfq-quote-response-baseline.ts, which is what a registration writes;
-- `office-default-durations.migration.spec.ts` asserts the two still agree.
CREATE TEMP TABLE "_default_duration" (
  "policyCode" TEXT, "policyName" TEXT, "processType" TEXT, "description" TEXT,
  "durationValue" INT, "durationUnit" TEXT, "calendarOwner" TEXT, "calendarType" TEXT,
  "sourceType" TEXT, "sourceReference" TEXT, "sourceDocument" TEXT, "sourceSection" TEXT
) ON COMMIT DROP;
INSERT INTO "_default_duration" VALUES
  ('SLA-CONSENT-WITHDRAWAL', 'Consent withdrawal reflected in register', 'consent_withdrawal', 'A default set by the system (owner decision 137 §9). Not a legal requirement: the office may change it to suit its work, or leave it.', 2, 'BUSINESS_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-DSR-ACCESS-DELETION', 'DSR — Access / Deletion', 'dsr_access_deletion', 'A default set by the system (owner decision 137 §9). Not a legal requirement: the office may change it to suit its work, or leave it.', 15, 'BUSINESS_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-DSR-CORRECTION-OBJECTION', 'DSR — Correction / Objection', 'dsr_correction_objection', 'A default set by the system (owner decision 137 §9). Not a legal requirement: the office may change it to suit its work, or leave it.', 10, 'BUSINESS_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-TERMINATION-ACCESS-REVOCATION', 'Termination access revocation', 'termination_access_revocation', 'A default set by the system (owner decision 137 §9). Not a legal requirement: the office may change it to suit its work, or leave it.', 0, 'HOURS', 'CALENDAR_DAYS', 'CONTINUOUS_24_7', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-QUARTERLY-ACCESS-REVIEW', 'Quarterly access review', 'quarterly_access_review', 'A default set by the system (owner decision 137 §9). Not a legal requirement: the office may change it to suit its work, or leave it.', 15, 'BUSINESS_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-DISPOSAL-BATCH-EXECUTION', 'Disposal batch execution', 'disposal_batch_execution', 'A default set by the system (owner decision 137 §9). Not a legal requirement: the office may change it to suit its work, or leave it.', 30, 'CALENDAR_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-LEGAL-HOLD-NECESSITY-REVIEW', 'Legal Hold necessity review', 'legal_hold_necessity_review', 'A default set by the system (owner decision 137 §9). Not a legal requirement: the office may change it to suit its work, or leave it.', 6, 'MONTHS', 'OFFICE', 'JORDAN_STANDARD', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-VENDOR-ANNUAL-REVIEW', 'Vendor annual review (Medium/High tier)', 'vendor_annual_review', 'A default set by the system (owner decision 137 §9). Not a legal requirement: the office may change it to suit its work, or leave it.', 12, 'MONTHS', 'OFFICE', 'JORDAN_STANDARD', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-VENDOR-TERMINATION-ACCESS-REVOCATION', 'Vendor access revocation on termination', 'vendor_termination_access_revocation', 'Deliberately NOT classified REGULATORY. The M07 obligation to revoke vendor access is real, but this entry''s own citation states that "no independent PRIV-SOP figure [was] identified beyond the backlog" — so the DURATION has no governing-document source, and only the duration is what an SLA asserts. Classified down rather than up.', 2, 'BUSINESS_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'OPERATIONAL', NULL, NULL, NULL),
  ('SLA-DATA-SHARING-DECISION', 'Data sharing decision', 'data_sharing_decision', 'A default set by the system (owner decision 137 §9). Not a legal requirement: the office may change it to suit its work, or leave it.', 3, 'BUSINESS_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-INCIDENT-CONTAINMENT', 'Incident containment (critical severity)', 'incident_containment', 'A default set by the system (owner decision 137 §9). Not a legal requirement: the office may change it to suit its work, or leave it.', 4, 'HOURS', 'CALENDAR_DAYS', 'CONTINUOUS_24_7', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-INCIDENT-SENIOR-MANAGEMENT-NOTIFICATION', 'Material incident — Senior Management notification', 'incident_senior_management_notification', 'A default set by the system (owner decision 137 §9). Not a legal requirement: the office may change it to suit its work, or leave it.', 1, 'HOURS', 'CALENDAR_DAYS', 'CONTINUOUS_24_7', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-DPIA-REVIEW', 'DPIA screening review', 'dpia_review', 'A default set by the system (owner decision 137 §9). Not a legal requirement: the office may change it to suit its work, or leave it.', 5, 'BUSINESS_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-RENEWAL-WORKFLOW-START', 'Renewal workflow start', 'renewal_workflow_start', 'A brokerage operating-model target from the business context document, not privacy regulation. Tracked in the same registry for convenience; that does not make it law.', 90, 'CALENDAR_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'OPERATIONAL', NULL, NULL, NULL),
  ('SLA-CLAIM-FOLLOWUP-INSURER-RESPONSE', 'Claim follow-up (insurer non-response)', 'claim_followup_insurer_response', 'A claims-handling operating target from the business context document. No regulator sets this figure.', 9, 'CALENDAR_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'OPERATIONAL', NULL, NULL, NULL),
  ('SLA-KYC-STANDARD-REVIEW', 'KYC compliance review (standard)', 'kyc_standard_review', 'DRAFT, UNSOURCED. No PRIV-SOP/PRIV-STD or pdpl-sla-timers.md row covers KYC compliance-review turnaround — see ibms-brain/meta/lex/kyc-aml-sla-timers.md. A CBJ AML/CFT instruction or the broker''s own AML policy should supply the real figure.', 5, 'BUSINESS_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-KYC-EDD-REVIEW', 'KYC compliance review (enhanced due diligence)', 'kyc_edd_review', 'DRAFT, UNSOURCED. No governing document covers EDD review turnaround — see ibms-brain/meta/lex/kyc-aml-sla-timers.md.', 15, 'BUSINESS_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-SANCTIONS-MATCH-REVIEW', 'Sanctions match review (Compliance adjudication)', 'sanctions_match_review', 'DRAFT, UNSOURCED. Nothing covers turnaround for adjudicating a sanctions-list match. Drafted tighter than the standard KYC review because an unadjudicated match on a live customer is a live exposure — that reasoning is the broker''s, not a regulator''s.', 3, 'BUSINESS_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-SERVICE-REQUEST-FULFILMENT', 'Customer service request fulfilment', 'service_request_fulfilment', 'DRAFT, UNSOURCED. A published service-standard / contractual courtesy target, not a statutory SLA.', 5, 'BUSINESS_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-COMPLAINT-RESOLUTION', 'Customer complaint resolution', 'complaint_resolution', 'DRAFT, UNSOURCED. CBJ conduct-of-business territory; a CBJ complaint-handling instruction should supply the real figure. Until one is cited this is the broker''s own target.', 10, 'BUSINESS_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'INTERNAL_POLICY', NULL, NULL, NULL),
  ('SLA-RFQ-QUOTE-RESPONSE', 'Insurer response to a request for quotes', 'rfq_quote_response', 'The office''s general figure for how long an insurer takes to answer a request for quotes, after which a follow-up alert is raised. An office default (owner decision 211 answer 5): not a legal period, and editable by the office. A company with its own agreed figure carries it on its agreement record.', 9, 'BUSINESS_DAYS', 'COUNTERPARTY', 'JORDAN_STANDARD', 'INTERNAL_POLICY', NULL, NULL, NULL);

-- The policy code is the LAST column on purpose. Written first, the data-sharing row's code is
-- followed directly by its stage number, and the citation gate reads a code that ends in that
-- word followed by a number as an owner ruling being cited.
CREATE TEMP TABLE "_default_escalation" (
  "stageOrder" INT, "offsetValue" INT, "offsetUnit" TEXT, "escalateTo" TEXT, "policyCode" TEXT
) ON COMMIT DROP;
INSERT INTO "_default_escalation" VALUES
  (0, 0, 'BUSINESS_DAYS', NULL, 'SLA-CONSENT-WITHDRAWAL'),
  (0, -3, 'BUSINESS_DAYS', 'DATA_PROTECTION_OFFICER', 'SLA-DSR-ACCESS-DELETION'),
  (1, 0, 'BUSINESS_DAYS', 'GENERAL_MANAGER', 'SLA-DSR-ACCESS-DELETION'),
  (0, -3, 'BUSINESS_DAYS', 'DATA_PROTECTION_OFFICER', 'SLA-DSR-CORRECTION-OBJECTION'),
  (1, 0, 'BUSINESS_DAYS', 'GENERAL_MANAGER', 'SLA-DSR-CORRECTION-OBJECTION'),
  (0, 24, 'HOURS', 'IT_MANAGEMENT', 'SLA-TERMINATION-ACCESS-REVOCATION'),
  (0, 0, 'BUSINESS_DAYS', NULL, 'SLA-QUARTERLY-ACCESS-REVIEW'),
  (0, 0, 'CALENDAR_DAYS', NULL, 'SLA-DISPOSAL-BATCH-EXECUTION'),
  (0, 0, 'MONTHS', 'DPO_AND_LEGAL_COUNSEL', 'SLA-LEGAL-HOLD-NECESSITY-REVIEW'),
  (0, 0, 'MONTHS', NULL, 'SLA-VENDOR-ANNUAL-REVIEW'),
  (0, 0, 'BUSINESS_DAYS', NULL, 'SLA-VENDOR-TERMINATION-ACCESS-REVOCATION'),
  (0, 0, 'BUSINESS_DAYS', NULL, 'SLA-DATA-SHARING-DECISION'),
  (0, 0, 'HOURS', NULL, 'SLA-INCIDENT-CONTAINMENT'),
  (0, 0, 'HOURS', NULL, 'SLA-INCIDENT-SENIOR-MANAGEMENT-NOTIFICATION'),
  (0, 0, 'BUSINESS_DAYS', NULL, 'SLA-DPIA-REVIEW'),
  (0, 0, 'CALENDAR_DAYS', 'CUSTOMER_RETENTION', 'SLA-RENEWAL-WORKFLOW-START'),
  (0, 0, 'CALENDAR_DAYS', 'CLAIMS_OFFICER', 'SLA-CLAIM-FOLLOWUP-INSURER-RESPONSE'),
  (0, 0, 'BUSINESS_DAYS', NULL, 'SLA-KYC-STANDARD-REVIEW'),
  (0, 0, 'BUSINESS_DAYS', 'COMPLIANCE_OFFICER', 'SLA-KYC-EDD-REVIEW'),
  (0, 0, 'BUSINESS_DAYS', 'COMPLIANCE_OFFICER', 'SLA-SANCTIONS-MATCH-REVIEW'),
  (0, 0, 'BUSINESS_DAYS', 'BRANCH_DEPARTMENT_MANAGER', 'SLA-SERVICE-REQUEST-FULFILMENT'),
  (0, 0, 'BUSINESS_DAYS', 'BRANCH_DEPARTMENT_MANAGER', 'SLA-COMPLAINT-RESOLUTION');

-- The rows this migration is about to write, remembered so the escalation ladder goes ONLY onto
-- them — never onto a row an office already had under the same code.
CREATE TEMP TABLE "_written" ("id" TEXT, "organizationId" TEXT, "policyCode" TEXT) ON COMMIT DROP;

WITH ins AS (
  INSERT INTO "SlaPolicy"
    ("id", "organizationId", "policyCode", "policyName", "processType", "description",
     "durationValue", "durationUnit", "calendarOwner", "calendarType", "timezone",
     "sourceType", "sourceReference", "sourceDocument", "sourceSection",
     "status", "createdByUserId", "createdAt", "updatedAt", "effectiveFrom")
  SELECT gen_random_uuid()::text, o."id", d."policyCode", d."policyName", d."processType", d."description",
         d."durationValue", d."durationUnit"::"SlaDurationUnit", d."calendarOwner"::"SlaCalendarOwner",
         d."calendarType"::"SlaCalendarType", 'Asia/Amman',
         d."sourceType"::"SlaSourceType", d."sourceReference", d."sourceDocument", d."sourceSection",
         'ACTIVE', 'migration:20270121100000', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
    FROM "Organization" o
   CROSS JOIN "_default_duration" d
   WHERE o."type" = 'BROKERAGE_OFFICE'
     -- ⛔ NOT THE SEEDED OFFICE. Its rows are the SEED's: `db:seed` writes it the baseline with
     -- each row's real provenance, twelve of them REGULATORY, and SKIPS a code that already
     -- exists. On a database built from nothing this migration runs BEFORE the seed, so writing
     -- that office a default here pre-empted the seed and left it with no regulatory row at all
     -- — found by CI on the first push, where the test database is built that way. On a database
     -- that was seeded long ago the office already holds every row and this changes nothing.
     AND o."id" <> '00000000-0000-0000-0000-000000000001'
     -- «only the missing ones»: missing means the office has NO row for that process at all, in
     -- any status — an office that retired its own row made a decision, and is not overruled.
     AND NOT EXISTS (
       SELECT 1 FROM "SlaPolicy" p
        WHERE p."organizationId" = o."id"
          AND (p."processType" = d."processType" OR p."policyCode" = d."policyCode")
     )
  RETURNING "id", "organizationId", "policyCode"
)
INSERT INTO "_written" SELECT "id", "organizationId", "policyCode" FROM ins;

INSERT INTO "SlaPolicyEscalation"
  ("id", "organizationId", "slaPolicyId", "stageOrder", "offsetValue", "offsetUnit", "escalateTo")
SELECT gen_random_uuid()::text, w."organizationId", w."id", e."stageOrder", e."offsetValue",
       e."offsetUnit"::"SlaDurationUnit", e."escalateTo"
  FROM "_written" w
  JOIN "_default_escalation" e ON e."policyCode" = w."policyCode";

-- 4 — assertions.
DO $$
DECLARE
  n INTEGER;
  written INTEGER;
BEGIN
  SELECT count(*) INTO written FROM "_written";

  -- every brokerage office holds a row for every default process
  SELECT count(*) INTO n
    FROM "Organization" o CROSS JOIN "_default_duration" d
   WHERE o."type" = 'BROKERAGE_OFFICE'
     AND o."id" <> '00000000-0000-0000-0000-000000000001'  -- the seeded office: the seed's
     -- the SAME test the insert used: an office that holds this default's CODE under another
     -- process was skipped there, and must not then be reported here as missing a row.
     AND NOT EXISTS (SELECT 1 FROM "SlaPolicy" p
                      WHERE p."organizationId" = o."id"
                        AND (p."processType" = d."processType" OR p."policyCode" = d."policyCode"));
  IF n <> 0 THEN
    RAISE EXCEPTION 'default durations: % office/process pair(s) still have no duration row', n;
  END IF;

  -- none of the rows written here is marked legal
  SELECT count(*) INTO n FROM "SlaPolicy" p JOIN "_written" w ON w."id" = p."id"
   WHERE p."sourceType" = 'REGULATORY' OR p."sourceReference" IS NOT NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION 'default durations: % written row(s) are marked legal or cite a source', n;
  END IF;

  -- and nothing was written for an organization that is not a brokerage office
  SELECT count(*) INTO n FROM "_written" w JOIN "Organization" o ON o."id" = w."organizationId"
   WHERE o."type" <> 'BROKERAGE_OFFICE';
  IF n <> 0 THEN
    RAISE EXCEPTION 'default durations: % row(s) written outside a brokerage office', n;
  END IF;

  SELECT count(*) INTO n FROM "InsurerAgreement" WHERE "suspended";
  IF n <> 0 THEN
    RAISE EXCEPTION 'suspension: % agreement row(s) are suspended before anybody could suspend one', n;
  END IF;

  RAISE NOTICE 'module 5 last part: % default duration row(s) written; no agreement suspended; two file links added', written;
END $$;
