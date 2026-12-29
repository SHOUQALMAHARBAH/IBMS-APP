-- MODULE 11 — ONE FUNCTION ERASES, AND NOTHING ELSE CAN (owner decision 240/4).
--
-- «دالة واحدة في قاعدة البيانات، ولا طريق غيرها.» The append-only triggers stay on and refuse
-- everything they refused before. `erase_under_rule` is the only door:
--
--   * it re-checks the rule itself, inside the same transaction, and believes no flag of its caller;
--   * it opens a TICKET for each row it is about to write over, in a schema the api's role cannot see;
--   * the triggers let through an UPDATE only of a ticketed row, and only of its identity columns;
--   * DELETE is let through for nobody.
--
-- ⛔ `AuditLogEntry` is not here at all: its triggers and its old rows are not touched (decision 240/1).
-- ⛔ A session setting is not a guard, because the api could write one by hand. A ticket is a row in a
--    table the api holds no right on, written by a function that runs as its owner.

CREATE SCHEMA "erasure_private";
REVOKE ALL ON SCHEMA "erasure_private" FROM PUBLIC;

CREATE TABLE "erasure_private"."ticket" (
  "txid"  bigint NOT NULL,
  "tbl"   text   NOT NULL,
  "rowId" text   NOT NULL,
  PRIMARY KEY ("txid", "tbl", "rowId")
);

-- How a customer's rows are reached: child.fk = parent.id, in this order.
CREATE TABLE "erasure_private"."reach" (
  "step"   int  PRIMARY KEY,
  "tbl"    text NOT NULL,
  "fk"     text NOT NULL,
  "parent" text NOT NULL
);

-- What identifies him, column by column. The list is compared with the schema by
-- `erasure-map.guard.spec.ts`: a new text column on a table reached from a customer is either here or
-- named there as staying, with its reason.
--   NULL   set to null            NAME  the sentence that replaces a name
--   TEXT   the sentence that replaces a text (a null stays null)
--   LIST   an empty array         JSON  an empty object or array
--   ENC    a sealed value that opens to nothing      KEY  a value unique to the row
CREATE TABLE "erasure_private"."identity_column" (
  "tbl"  text NOT NULL,
  "col"  text NOT NULL,
  "mode" text NOT NULL CHECK ("mode" IN ('NULL', 'NAME', 'TEXT', 'LIST', 'JSON', 'ENC', 'KEY')),
  PRIMARY KEY ("tbl", "col")
);

INSERT INTO "erasure_private"."reach" ("step", "tbl", "fk", "parent") VALUES
  (10,  'CustomerIdentifierCorrection',   'customerId',       'Customer'),
  (11,  'UltimateBeneficialOwner',        'customerId',       'Customer'),
  (12,  'InsuredPerson',                  'customerId',       'Customer'),
  (13,  'CustomerDisability',             'customerId',       'Customer'),
  (14,  'KYCRecord',                      'customerId',       'Customer'),
  (15,  'Interaction',                    'customerId',       'Customer'),
  (16,  'CrossSellOpportunity',           'customerId',       'Customer'),
  (17,  'UpSellRecommendation',           'customerId',       'Customer'),
  (18,  'RiskProfile',                    'customerId',       'Customer'),
  (19,  'Opportunity',                    'customerId',       'Customer'),
  (20,  'Policy',                         'customerId',       'Customer'),
  (21,  'Claim',                          'customerId',       'Customer'),
  (22,  'PaymentChannel',                 'customerId',       'Customer'),
  (23,  'ServiceRequest',                 'customerId',       'Customer'),
  (24,  'Complaint',                      'customerId',       'Customer'),
  (25,  'CommunicationLog',               'customerId',       'Customer'),
  (26,  'CustomerFeedback',               'customerId',       'Customer'),
  (27,  'RetentionCase',                  'customerId',       'Customer'),
  (28,  'TransactionMonitoringAlert',     'customerId',       'Customer'),
  (29,  'ConsentRecord',                  'customerId',       'Customer'),
  (30,  'DataSubjectRequest',             'customerId',       'Customer'),
  (31,  'LegalHold',                      'customerId',       'Customer'),
  (32,  'LegacyImportIssue',              'customerId',       'Customer'),
  (33,  'LegacyImportIssue',              'collidedWithCustomerId', 'Customer'),
  (34,  'DuplicateNameWarning',           'createdCustomerId', 'Customer'),
  (35,  'BrokerArrival',                  'customerId',       'Customer'),
  (36,  'PolicyHeldThroughAnotherBroker', 'customerId',       'Customer'),
  (37,  'CustomerDeparture',              'customerId',       'Customer'),
  (38,  'SoleBrokerAppointment',          'customerId',       'Customer'),
  (39,  'CoBrokerageAgreement',           'customerId',       'Customer'),
  (40,  'CustomerScreeningNotDoneReason', 'customerId',       'Customer'),
  (41,  'ScreeningOperationWarning',      'customerId',       'Customer'),
  (42,  'CustomerPepDeclaration',         'customerId',       'Customer'),
  (43,  'SuspicionReport',                'customerId',       'Customer'),
  (44,  'Mandate',                        'customerId',       'Customer'),
  (45,  'MandateWarning',                 'customerId',       'Customer'),
  (46,  'CustomerReturn',                 'customerId',       'Customer'),
  (47,  'DisposalBatchItem',              'customerId',       'Customer'),
  (48,  'CoBrokeragePaper',               'customerId',       'Customer'),
  (49,  'ReplacedMedicalReport',          'customerId',       'Customer'),
  (50,  'RecordHistoryText',              'customerId',       'Customer'),
  (51,  'Invoice',                        'customerId',       'Customer'),
  -- An insured person's own requests, holds and consents hang on him, not on the customer.
  (60,  'DataSubjectRequest',             'insuredPersonId',  'InsuredPerson'),
  (61,  'LegalHold',                      'insuredPersonId',  'InsuredPerson'),
  (62,  'ConsentRecord',                  'insuredPersonId',  'InsuredPerson'),
  -- Before he was a customer. `Prospect` and `Lead` are reached upwards, by the function itself.
  (63,  'ConsentRecord',                  'leadId',           'Lead'),
  (70,  'ScreeningHoldRelease',           'kycRecordId',      'KYCRecord'),
  (71,  'ScreeningRequest',               'kycRecordId',      'KYCRecord'),
  (72,  'RiskRating',                     'kycRecordId',      'KYCRecord'),
  (73,  'RiskRatingReview',               'kycRecordId',      'KYCRecord'),
  (74,  'ScreeningMatch',                 'kycRecordId',      'KYCRecord'),
  (75,  'ScreeningCaseNote',              'screeningMatchId', 'ScreeningMatch'),
  (76,  'Asset',                          'riskProfileId',    'RiskProfile'),
  (77,  'NeedsAssessment',                'riskProfileId',    'RiskProfile'),
  (78,  'Recommendation',                 'opportunityId',    'Opportunity'),
  (79,  'ClientDecision',                 'opportunityId',    'Opportunity'),
  (80,  'ConflictOfInterestDisclosure',   'recommendationId', 'Recommendation'),
  (81,  'PolicyChecking',                 'policyId',         'Policy'),
  (82,  'DeliveryRecord',                 'policyId',         'Policy'),
  (83,  'CoverNote',                      'policyId',         'Policy'),
  (84,  'Endorsement',                    'policyId',         'Policy'),
  (85,  'Cancellation',                   'endorsementId',    'Endorsement'),
  (86,  'Refund',                         'endorsementId',    'Endorsement'),
  (87,  'LicenseWindDownArrangement',     'policyId',         'Policy'),
  (88,  'RenewalCase',                    'policyId',         'Policy'),
  (89,  'RenewalRecommendation',          'renewalCaseId',    'RenewalCase'),
  (90,  'ReconciliationException',        'invoiceId',        'Invoice'),
  (91,  'CommissionLedgerEntry',          'policyId',         'Policy'),
  (92,  'InsurerViolationReport',         'policyId',         'Policy'),
  (93,  'PolicyContractContent',          'policyId',         'Policy'),
  (94,  'PolicyParty',                    'policyId',         'Policy'),
  (95,  'PolicyIssuanceDeclaration',      'policyId',         'Policy'),
  (96,  'OpeningBalance',                 'invoiceId',        'Invoice'),
  (100, 'ClaimCompanyDecision',           'claimId',          'Claim'),
  (101, 'ClaimCustomerNotice',            'claimId',          'Claim'),
  (102, 'ClaimResponsibleChange',         'claimId',          'Claim'),
  (103, 'ClaimReopening',                 'claimId',          'Claim'),
  (104, 'ClaimPapersEvent',               'claimId',          'Claim'),
  (105, 'ClaimDocument',                  'claimId',          'Claim'),
  (106, 'ThirdPartyClaimant',             'claimId',          'Claim'),
  (110, 'ServiceRequestResponsibleChange','serviceRequestId', 'ServiceRequest'),
  (111, 'ComplaintAction',                'complaintId',      'Complaint'),
  (112, 'EscalationRecord',               'complaintId',      'Complaint'),
  (113, 'ComplaintLevelMove',             'complaintId',      'Complaint'),
  (114, 'DataSubjectRequestOutcome',      'dsrId',            'DataSubjectRequest'),
  (115, 'MandateEvent',                   'mandateId',        'Mandate'),
  (120, 'RFQ',                            'opportunityId',    'Opportunity'),
  (121, 'RFQInsurer',                     'rfqId',            'RFQ'),
  (122, 'Quotation',                      'rfqId',            'RFQ'),
  (123, 'QuotationValidityConfirmation',  'quotationId',      'Quotation'),
  (124, 'QuotationLetter',                'quotationId',      'Quotation'),
  (125, 'InsuranceApplication',           'quotationId',      'Quotation'),
  (126, 'InsuranceApplicationResponse',   'applicationId',    'InsuranceApplication'),
  (127, 'InsuranceApplicationCorrection', 'applicationId',    'InsuranceApplication'),
  (130, 'GateRequest',                    'rfqInsurerId',     'RFQInsurer'),
  (131, 'GateRequestEvent',               'gateRequestId',    'GateRequest'),
  (132, 'GateInformationRequest',         'gateRequestId',    'GateRequest'),
  (133, 'GateQuotation',                  'gateRequestId',    'GateRequest'),
  (134, 'GateApplication',                'gateRequestId',    'GateRequest'),
  (135, 'GateApplicationResponse',        'gateApplicationId','GateApplication'),
  (140, 'Document',                       'customerId',       'Customer'),
  (141, 'Document',                       'policyId',         'Policy');

INSERT INTO "erasure_private"."identity_column" ("tbl", "col", "mode") VALUES
  ('Customer', 'legalName', 'NAME'),
  ('Customer', 'givenName', 'NULL'), ('Customer', 'fatherName', 'NULL'),
  ('Customer', 'grandfatherName', 'NULL'), ('Customer', 'familyName', 'NULL'),
  ('Customer', 'registrationNumber', 'NULL'), ('Customer', 'nationalIdEnc', 'NULL'),
  ('Customer', 'nationalIdKey', 'NULL'), ('Customer', 'dateOfBirth', 'NULL'),
  ('Customer', 'nationality', 'NULL'), ('Customer', 'taxRegistrationNumber', 'NULL'),
  ('Customer', 'registeredAddress', 'NULL'), ('Customer', 'natureOfBusiness', 'NULL'),
  ('Customer', 'placeOfBirth', 'NULL'), ('Customer', 'passportNumberEnc', 'NULL'),
  ('Customer', 'passportNumberKey', 'NULL'), ('Customer', 'currentAddress', 'NULL'),
  ('Customer', 'permanentAddress', 'NULL'), ('Customer', 'relationshipPurpose', 'NULL'),
  ('Customer', 'country', 'NULL'), ('Customer', 'registrationDate', 'NULL'),
  ('Customer', 'establishmentNationalNumber', 'NULL'), ('Customer', 'seniorManagementNames', 'LIST'),
  ('Customer', 'noBeneficialOwnerReason', 'TEXT'), ('Customer', 'contactPhoneEnc', 'NULL'),
  ('Customer', 'contactEmailEnc', 'NULL'),
  ('Prospect', 'companyName', 'NAME'), ('Prospect', 'activity', 'NULL'),
  ('Prospect', 'location', 'NULL'), ('Prospect', 'locationArea', 'NULL'),
  ('Prospect', 'contactPerson', 'NULL'),
  ('Lead', 'fullName', 'NAME'), ('Lead', 'contactPhone', 'NULL'), ('Lead', 'contactEmail', 'NULL'),
  ('CustomerIdentifierCorrection', 'beforeValueEnc', 'NULL'),
  ('CustomerIdentifierCorrection', 'afterValueEnc', 'NULL'),
  ('CustomerIdentifierCorrection', 'reason', 'TEXT'),
  ('CustomerIdentifierCorrection', 'clericalRetentionEvidence', 'TEXT'),
  ('UltimateBeneficialOwner', 'fullName', 'NAME'), ('UltimateBeneficialOwner', 'givenName', 'NULL'),
  ('UltimateBeneficialOwner', 'fatherName', 'NULL'), ('UltimateBeneficialOwner', 'grandfatherName', 'NULL'),
  ('UltimateBeneficialOwner', 'familyName', 'NULL'), ('UltimateBeneficialOwner', 'nationalIdEnc', 'NULL'),
  ('UltimateBeneficialOwner', 'passportNumberEnc', 'NULL'), ('UltimateBeneficialOwner', 'passportNumberKey', 'NULL'),
  ('UltimateBeneficialOwner', 'address', 'NULL'), ('UltimateBeneficialOwner', 'dateOfBirth', 'NULL'),
  ('UltimateBeneficialOwner', 'nationality', 'NULL'),
  ('InsuredPerson', 'fullName', 'NAME'), ('InsuredPerson', 'nationalIdEnc', 'NULL'),
  ('InsuredPerson', 'dateOfBirth', 'NULL'), ('InsuredPerson', 'nationality', 'NULL'),
  ('InsuredPerson', 'passportNumberEnc', 'NULL'), ('InsuredPerson', 'passportNumberKey', 'NULL'),
  ('CustomerDisability', 'payloadEnc', 'ENC'),
  ('KYCRecord', 'rejectionReason', 'TEXT'),
  ('Interaction', 'summary', 'TEXT'),
  ('CrossSellOpportunity', 'dismissReason', 'TEXT'), ('UpSellRecommendation', 'dismissReason', 'TEXT'),
  ('RiskProfile', 'siteLabel', 'TEXT'), ('RiskProfile', 'priorClaimsHistorySummary', 'TEXT'),
  ('Policy', 'discardedReason', 'TEXT'),
  ('Claim', 'lossLocation', 'TEXT'), ('Claim', 'causeOfLoss', 'TEXT'),
  ('Claim', 'discardedReason', 'TEXT'), ('Claim', 'closedReason', 'TEXT'),
  ('PaymentChannel', 'label', 'TEXT'), ('PaymentChannel', 'accountLast4', 'NULL'),
  ('ServiceRequest', 'detail', 'TEXT'), ('ServiceRequest', 'outcomeNote', 'TEXT'),
  ('Complaint', 'issue', 'TEXT'), ('Complaint', 'resolution', 'TEXT'),
  ('Complaint', 'complainantName', 'NULL'), ('Complaint', 'complainantRelation', 'NULL'),
  ('Complaint', 'complainantContact', 'NULL'),
  ('CommunicationLog', 'subject', 'TEXT'), ('CommunicationLog', 'body', 'TEXT'),
  ('CustomerFeedback', 'comments', 'TEXT'),
  ('RetentionCase', 'reason', 'TEXT'),
  ('TransactionMonitoringAlert', 'detailText', 'TEXT'),
  ('ConsentRecord', 'statedPurpose', 'TEXT'),
  ('DataSubjectRequest', 'requestText', 'TEXT'), ('DataSubjectRequest', 'extensionReason', 'TEXT'),
  ('DataSubjectRequest', 'partialFulfilmentJustification', 'TEXT'),
  ('DataSubjectRequest', 'rejectionReason', 'TEXT'),
  ('DataSubjectRequestOutcome', 'reason', 'TEXT'),
  ('LegalHold', 'scope', 'TEXT'), ('LegalHold', 'reason', 'TEXT'),
  ('LegacyImportIssue', 'detail', 'TEXT'), ('LegacyImportIssue', 'rowName', 'NULL'),
  ('LegacyImportIssue', 'reasons', 'JSON'), ('LegacyImportIssue', 'rowDataEnc', 'NULL'),
  ('DuplicateNameWarning', 'canonicalKey', 'KEY'),
  ('BrokerArrival', 'companyAnswerNote', 'TEXT'),
  ('PolicyHeldThroughAnotherBroker', 'policyNumber', 'TEXT'),
  ('CustomerDeparture', 'note', 'TEXT'),
  ('CoBrokerageAgreement', 'subject', 'TEXT'), ('CoBrokerageAgreement', 'duties', 'TEXT'),
  ('CoBrokerageAgreement', 'licenseMissingReason', 'TEXT'),
  ('CoBrokerageAgreement', 'customerConsentMissingReason', 'TEXT'),
  ('CoBrokerageAgreement', 'insurerConsentMissingReason', 'TEXT'),
  ('CoBrokerageAgreement', 'agreementMissingReason', 'TEXT'),
  ('CustomerScreeningNotDoneReason', 'reason', 'TEXT'),
  ('ScreeningOperationWarning', 'reason', 'TEXT'),
  ('CustomerPepDeclaration', 'position', 'TEXT'),
  ('SuspicionReport', 'subjectName', 'NAME'), ('SuspicionReport', 'description', 'TEXT'),
  ('SuspicionReport', 'decisionReason', 'TEXT'),
  ('Mandate', 'textShown', 'TEXT'), ('Mandate', 'customerNameShown', 'NAME'),
  ('MandateEvent', 'note', 'TEXT'), ('MandateWarning', 'reason', 'TEXT'),
  ('CustomerReturn', 'reason', 'TEXT'), ('DisposalBatchItem', 'cancelReason', 'TEXT'),
  ('RecordHistoryText', 'textEnc', 'NULL'),
  ('ScreeningHoldRelease', 'reason', 'TEXT'), ('ScreeningHoldRelease', 'detail', 'TEXT'),
  ('ScreeningRequest', 'subjectFingerprint', 'KEY'), ('ScreeningRequest', 'idempotencyKey', 'KEY'),
  ('ScreeningRequest', 'failureReason', 'TEXT'),
  ('RiskRating', 'reason', 'TEXT'), ('RiskRatingReview', 'reason', 'TEXT'),
  ('ScreeningMatch', 'subjectName', 'NAME'), ('ScreeningMatch', 'subjectCanonical', 'KEY'),
  ('ScreeningMatch', 'entryFullName', 'NAME'), ('ScreeningMatch', 'matchedAttributes', 'LIST'),
  ('ScreeningMatch', 'escalationReason', 'TEXT'), ('ScreeningMatch', 'clearanceProposalReason', 'TEXT'),
  ('ScreeningMatch', 'reviewReason', 'TEXT'), ('ScreeningMatch', 'pepPosition', 'TEXT'),
  ('ScreeningCaseNote', 'note', 'TEXT'),
  ('Asset', 'description', 'TEXT'), ('NeedsAssessment', 'questionnaireAnswers', 'JSON'),
  ('Recommendation', 'rationale', 'TEXT'), ('Recommendation', 'discardedReason', 'TEXT'),
  ('ClientDecision', 'evidenceRef', 'TEXT'), ('ClientDecision', 'notes', 'TEXT'),
  ('ConflictOfInterestDisclosure', 'disclosureText', 'TEXT'),
  ('PolicyChecking', 'discrepancyDetail', 'TEXT'), ('DeliveryRecord', 'recipient', 'TEXT'),
  ('Endorsement', 'discardedReason', 'TEXT'), ('Cancellation', 'reason', 'TEXT'),
  ('Endorsement', 'newBeneficiaries', 'JSON'),
  ('Invoice', 'cancelReason', 'TEXT'), ('Invoice', 'splitReason', 'TEXT'),
  ('PolicyContractContent', 'subjectMatter', 'TEXT'), ('PolicyContractContent', 'natureOfRisks', 'TEXT'),
  ('PolicyContractContent', 'otherData', 'TEXT'),
  ('PolicyParty', 'fullName', 'NAME'), ('PolicyParty', 'address', 'NULL'),
  ('PolicyIssuanceDeclaration', 'reason', 'TEXT'), ('OpeningBalance', 'reason', 'TEXT'),
  ('Refund', 'reason', 'TEXT'), ('LicenseWindDownArrangement', 'note', 'TEXT'),
  ('RenewalRecommendation', 'rationale', 'TEXT'),
  ('ReconciliationException', 'resolutionNote', 'TEXT'),
  ('CommissionLedgerEntry', 'overrideReason', 'TEXT'), ('CommissionLedgerEntry', 'reversalReason', 'TEXT'),
  ('ClaimCompanyDecision', 'companyReason', 'TEXT'), ('ClaimCompanyDecision', 'correctionReason', 'TEXT'),
  ('ClaimCustomerNotice', 'whatWasTold', 'TEXT'), ('ClaimResponsibleChange', 'reason', 'TEXT'),
  ('ClaimReopening', 'reason', 'TEXT'), ('ClaimReopening', 'closedReason', 'TEXT'),
  ('ClaimPapersEvent', 'note', 'TEXT'),
  ('ThirdPartyClaimant', 'fullName', 'NAME'), ('ThirdPartyClaimant', 'contactDetailsEnc', 'NULL'),
  ('ServiceRequestResponsibleChange', 'reason', 'TEXT'),
  ('ComplaintAction', 'actionText', 'TEXT'), ('EscalationRecord', 'reason', 'TEXT'),
  ('ComplaintLevelMove', 'note', 'TEXT'),
  ('RFQInsurer', 'declineNote', 'TEXT'), ('RFQInsurer', 'formAnswers', 'JSON'),
  ('Quotation', 'negotiationNotes', 'TEXT'),
  ('Quotation', 'exclusions', 'TEXT'), ('Quotation', 'conditions', 'TEXT'),
  ('Recommendation', 'rationaleFactors', 'JSON'), ('SlaTimer', 'pauseReason', 'TEXT'),
  ('QuotationValidityConfirmation', 'confirmedByName', 'NAME'), ('QuotationValidityConfirmation', 'note', 'TEXT'),
  ('QuotationLetter', 'bodyText', 'TEXT'),
  ('InsuranceApplicationResponse', 'note', 'TEXT'), ('InsuranceApplicationCorrection', 'reason', 'TEXT'),
  ('GateRequest', 'customerName', 'NAME'), ('GateRequest', 'formBoxes', 'JSON'),
  ('GateRequest', 'declineReason', 'TEXT'),
  ('GateRequestEvent', 'reason', 'TEXT'), ('GateRequestEvent', 'message', 'TEXT'),
  ('GateInformationRequest', 'items', 'JSON'), ('GateInformationRequest', 'note', 'TEXT'),
  ('GateInformationRequest', 'answerBoxes', 'JSON'), ('GateInformationRequest', 'answerNote', 'TEXT'),
  ('GateQuotation', 'amendmentReason', 'TEXT'),
  ('GateQuotation', 'exclusions', 'TEXT'), ('GateQuotation', 'conditions', 'TEXT'),
  ('GateApplicationResponse', 'note', 'TEXT'),
  ('Document', 'fileName', 'TEXT'), ('InsurerViolationReport', 'event', 'TEXT'),
  -- Reached by the id of the record they speak about, whatever its kind.
  ('OwnerTransfer', 'reason', 'TEXT'), ('CombinedDutyAct', 'reason', 'TEXT'),
  ('DeclaredAct', 'reason', 'TEXT'), ('DeclaredAct', 'transactionRef', 'TEXT'),
  ('RetentionArchiveRetrieval', 'note', 'TEXT'), ('RetentionExtension', 'note', 'TEXT'),
  ('RetentionExtension', 'consentPurpose', 'TEXT');

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- WHAT THE TRIGGERS ASK
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- True only for a row this very transaction holds a ticket for, and only when nothing but its
-- identity columns differ. It says nothing and changes nothing, so anybody may call it.
CREATE FUNCTION "erasure_permits"(p_tbl text, p_old jsonb, p_new jsonb) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  cols text[];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "erasure_private"."ticket" t
                  WHERE t."txid" = txid_current() AND t."tbl" = p_tbl
                    AND t."rowId" = COALESCE(p_old ->> 'id', p_old ->> 'documentId')) THEN
    RETURN false;
  END IF;
  SELECT COALESCE(array_agg(c."col"), '{}') INTO cols
    FROM "erasure_private"."identity_column" c WHERE c."tbl" = p_tbl;
  IF p_tbl = 'DocumentContent' THEN
    cols := ARRAY['bytes', 'erasedAt'];
  END IF;
  RETURN (p_new - cols - 'updatedAt' - 'searchVector') = (p_old - cols - 'updatedAt' - 'searchVector');
END $$;

-- True while `erase_under_rule` is working on this row in this transaction.
CREATE FUNCTION "erasure_is_running"(p_tbl text, p_row text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM "erasure_private"."ticket" t
                  WHERE t."txid" = txid_current() AND t."tbl" = p_tbl AND t."rowId" = p_row)
$$;

-- Each append-only trigger function on a table above gets ONE first sentence and keeps every word it
-- had. Written over its own stored text, so nothing of the guard is retyped here; a function that is
-- not found, or that has no BEGIN to stand after, stops the migration.
DO $$
DECLARE
  f record;
  body text;
  patched text[] := '{}';
BEGIN
  FOR f IN
    SELECT DISTINCT p.oid, p.proname::text AS proname, p.prosrc, p.prosecdef, p.proconfig
      FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_proc p ON p.oid = t.tgfoid
     WHERE NOT t.tgisinternal AND (t.tgtype & 2) > 0 AND (t.tgtype & 16) > 0
       AND c.relname <> 'AuditLogEntry'
       -- These hold one column that is not his: a branch, who placed it, a number, a category.
       AND p.proname NOT IN ('transaction_branch_stamp_is_frozen', 'policy_says_who_placed_it',
                             'invoice_number_is_kept', 'refuse_unfiling_a_document')
       AND (c.relname IN (SELECT "tbl" FROM "erasure_private"."identity_column") OR c.relname = 'DocumentContent')
  LOOP
    IF f.prosrc !~ '\mBEGIN\M' OR f.prosecdef OR f.proconfig IS NOT NULL THEN
      RAISE EXCEPTION 'module 11: % is not the plain trigger function this expects', f.proname;
    END IF;
    body := regexp_replace(f.prosrc, '\mBEGIN\M',
      E'BEGIN\n  -- Module 11 (owner decision 240/4): the one erasure, and nothing else, may pass.\n'
      || E'  IF TG_OP = ''UPDATE'' THEN\n'
      || E'    IF "erasure_permits"(TG_TABLE_NAME, to_jsonb(OLD), to_jsonb(NEW)) THEN RETURN NEW; END IF;\n'
      || E'  END IF;');
    EXECUTE format('CREATE OR REPLACE FUNCTION %I() RETURNS trigger LANGUAGE plpgsql AS %L', f.proname, body);
    patched := patched || f.proname;
  END LOOP;
  IF (SELECT array_agg(x ORDER BY x COLLATE "C") FROM unnest(patched) x) IS DISTINCT FROM ARRAY[
       'gate_only_these_columns_move', 'mandate_record_is_append_only', 'module10_record_is_immutable',
       'module6_record_is_immutable', 'prevent_declared_act_mutation', 'prevent_document_content_mutation',
       'prevent_owner_transfer_rewrite', 'prevent_quotation_version_mutation',
       'prevent_retention_archive_retrieval_mutation'] THEN
    RAISE EXCEPTION 'module 11: the append-only functions reached are not the nine this was written for: %', patched;
  END IF;
  RAISE NOTICE 'module 11: the one erasure passes %', patched;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- THE CLOCK
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- «اليوم» in Jordan, not on the server.
CREATE FUNCTION "today_in_jordan"() RETURNS date LANGUAGE sql STABLE SET search_path = pg_catalog AS $$
  SELECT (now() AT TIME ZONE 'Asia/Amman')::date
$$;

-- When a customer's relationship ended: the later of the day he left and the end of his last policy.
--   IN_USE   a policy in force, work still open, or he came back
--   NO_END   nothing recorded that could end it, or a policy whose end nobody recorded: no clock
--   ENDED    with its day
CREATE FUNCTION "customer_relationship"(p_org text)
RETURNS TABLE ("customerId" text, "state" text, "endedOn" date)
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  WITH policies AS (
    SELECT p."customerId" AS cid,
           bool_or(p."status" NOT IN ('CANCELLED', 'EXPIRED')
                   AND (p."expiryDate" IS NULL OR p."expiryDate"::date >= "today_in_jordan"())) AS live,
           bool_or(p."expiryDate" IS NULL AND p."status" IN ('CANCELLED', 'EXPIRED')) AS unknown_end,
           max(p."expiryDate"::date) AS last_end
      FROM "Policy" p
     WHERE p."organizationId" = p_org AND p."discardedAt" IS NULL
     GROUP BY 1
  ), departures AS (
    SELECT d."customerId" AS cid, max(d."leftOn") AS left_on
      FROM "CustomerDeparture" d WHERE d."organizationId" = p_org GROUP BY 1
  ), returns AS (
    SELECT r."customerId" AS cid, max((r."recordedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Amman')::date) AS back_on
      FROM "CustomerReturn" r WHERE r."organizationId" = p_org GROUP BY 1
  ), open_work AS (
    SELECT cl."customerId" AS cid FROM "Claim" cl
     WHERE cl."organizationId" = p_org AND cl."status" NOT IN ('CLOSED', 'SETTLED', 'DECLINED') AND cl."discardedAt" IS NULL
    UNION SELECT co."customerId" FROM "Complaint" co WHERE co."organizationId" = p_org AND co."closedAt" IS NULL
    UNION SELECT s."customerId" FROM "ServiceRequest" s WHERE s."organizationId" = p_org AND s."closedAt" IS NULL
    -- Money still to come in, or taken and not yet passed to the company, or owed back to him.
    UNION SELECT i."customerId" FROM "Invoice" i WHERE i."organizationId" = p_org AND i."status" NOT IN ('REMITTED', 'CANCELLED')
       -- An opening balance names no company, so it is never passed on: it is finished once reconciled.
       AND NOT (i."invoiceType" = 'opening_balance' AND i."status" = 'RECONCILED')
    UNION SELECT p."customerId" FROM "Refund" f JOIN "Endorsement" e ON e."id" = f."endorsementId" JOIN "Policy" p ON p."id" = e."policyId"
     WHERE f."organizationId" = p_org AND f."paidAt" IS NULL
    UNION SELECT p."customerId" FROM "CommissionLedgerEntry" e JOIN "Policy" p ON p."id" = e."policyId"
     WHERE e."organizationId" = p_org AND e."status" = 'outstanding'
    UNION SELECT i."customerId" FROM "ReconciliationException" x JOIN "Invoice" i ON i."id" = x."invoiceId"
     WHERE x."organizationId" = p_org AND x."status" <> 'resolved'
  ), open_offers AS (
    SELECT o."customerId" AS cid FROM "Opportunity" o
     WHERE o."organizationId" = p_org AND o."status" <> 'CLOSED_LOST'
       AND NOT EXISTS (SELECT 1 FROM "Policy" p WHERE p."opportunityId" = o."id")
    UNION SELECT p."customerId" FROM "RenewalCase" rc JOIN "Policy" p ON p."id" = rc."policyId"
     WHERE rc."organizationId" = p_org AND rc."status" NOT IN ('RENEWED', 'LAPSED', 'CANCELLED')
  ), ends AS (
    SELECT c."id" AS cid,
           COALESCE(p.live, false) AS live,
           COALESCE(p.unknown_end, false) AS unknown_end,
           GREATEST(p.last_end, d.left_on) AS ended_on,
           d.left_on IS NOT NULL AS left_us,
           r.back_on,
           EXISTS (SELECT 1 FROM open_work w WHERE w.cid = c."id") AS working,
           EXISTS (SELECT 1 FROM open_offers w WHERE w.cid = c."id") AS offered
      FROM "Customer" c
      LEFT JOIN policies p ON p.cid = c."id"
      LEFT JOIN departures d ON d.cid = c."id"
      LEFT JOIN returns r ON r.cid = c."id"
     WHERE c."organizationId" = p_org AND c."identityErasedAt" IS NULL
  )
  SELECT e.cid,
         CASE WHEN e.live OR e.working THEN 'IN_USE'
              WHEN e.offered AND NOT e.left_us THEN 'IN_USE'
              WHEN e.unknown_end OR e.ended_on IS NULL THEN 'NO_END'
              WHEN e.ended_on > "today_in_jordan"() THEN 'IN_USE'
              WHEN e.back_on IS NOT NULL AND e.back_on >= e.ended_on THEN 'IN_USE'
              ELSE 'ENDED' END,
         CASE WHEN NOT e.live AND NOT e.working AND NOT (e.offered AND NOT e.left_us)
                   AND NOT e.unknown_end AND e.ended_on <= "today_in_jordan"()
                   AND (e.back_on IS NULL OR e.back_on < e.ended_on)
              THEN e.ended_on END
    FROM ends e
$$;

-- The blocked stage of every customer of one office, written down so that a list can ask one column.
-- Returns how many changed.
CREATE FUNCTION "refresh_customer_blocks"(p_org text) RETURNS integer
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE n integer;
BEGIN
  UPDATE "Customer" c SET "blockedOn" = r."endedOn"
    FROM "customer_relationship"(p_org) r
   WHERE r."customerId" = c."id" AND c."organizationId" = p_org
     AND c."blockedOn" IS DISTINCT FROM r."endedOn";
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- The kinds of record this customer has, by the names of the office's retention table.
CREATE FUNCTION "customer_record_kinds"(p_customer text) RETURNS text[]
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT array_agg(k.kind) FROM (
    SELECT 'CustomerFile'::text AS kind UNION ALL SELECT 'KYCRecord'
    UNION ALL SELECT unnest(ARRAY['InsuranceContract', 'AmlOperation']) WHERE EXISTS (SELECT 1 FROM "Policy" WHERE "customerId" = p_customer)
    UNION ALL SELECT 'Mandate' WHERE EXISTS (SELECT 1 FROM "Mandate" WHERE "customerId" = p_customer)
    UNION ALL SELECT 'Correspondence' WHERE EXISTS (SELECT 1 FROM "CommunicationLog" WHERE "customerId" = p_customer)
    UNION ALL SELECT 'Complaint' WHERE EXISTS (SELECT 1 FROM "Complaint" WHERE "customerId" = p_customer)
    UNION ALL SELECT unnest(ARRAY['InsuranceApplication', 'Quotation']) WHERE EXISTS (
      SELECT 1 FROM "RFQ" r JOIN "Opportunity" o ON o."id" = r."opportunityId" WHERE o."customerId" = p_customer)
    UNION ALL SELECT unnest(ARRAY['Invoice', 'Receipt', 'Remittance']) WHERE EXISTS (SELECT 1 FROM "Invoice" WHERE "customerId" = p_customer)
    UNION ALL SELECT 'Settlement' WHERE EXISTS (SELECT 1 FROM "Claim" WHERE "customerId" = p_customer)
    UNION ALL SELECT 'CommissionLedgerEntry' WHERE EXISTS (
      SELECT 1 FROM "CommissionLedgerEntry" e JOIN "Policy" p ON p."id" = e."policyId" WHERE p."customerId" = p_customer)
  ) k
$$;

-- What an order of a court that names no customer covers, by the category it names.
--   NOBODY    a kind of record no erasure writes on: the trail, the bank's papers, the office's own
--   HOLDERS   one of the kinds above: whoever has a record of it
--   EVERYONE  no category at all, or one the system cannot place. ⛔ When it is not known whom the
--             court meant, nobody is erased. The reports to the Unit are here too: an order on them
--             that stopped only whoever has one would say who has one.
CREATE FUNCTION "hold_covers"(p_category text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$
  SELECT CASE
    WHEN p_category IN ('AuditLogEntry', 'BankStatement', 'InsurerAgreement', 'AmlTraining') THEN 'NOBODY'
    WHEN p_category IN ('CustomerFile', 'KYCRecord', 'InsuranceContract', 'AmlOperation', 'Mandate', 'Correspondence',
                        'Complaint', 'InsuranceApplication', 'Quotation', 'Invoice', 'Receipt', 'Remittance',
                        'Settlement', 'CommissionLedgerEntry') THEN 'HOLDERS'
    ELSE 'EVERYONE' END
$$;

-- «الحجز القضائي يمنعه دائماً» (owner decision 240/5): an order on him, on somebody insured under him, on a
-- kind of record he has, or on nobody by name.
CREATE FUNCTION "customer_is_under_hold"(p_org text, p_customer text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM "LegalHold" h
      LEFT JOIN "InsuredPerson" i ON i."id" = h."insuredPersonId"
      LEFT JOIN "RetentionScheduleItem" s ON s."id" = h."retentionScheduleItemId"
     WHERE h."organizationId" = p_org AND h."releasedAt" IS NULL
       AND (h."customerId" = p_customer OR i."customerId" = p_customer
            OR (h."customerId" IS NULL AND h."insuredPersonId" IS NULL
                AND ("hold_covers"(s."recordCategory") = 'EVERYONE'
                     OR ("hold_covers"(s."recordCategory") = 'HOLDERS'
                         AND s."recordCategory" = ANY ("customer_record_kinds"(p_customer)))))))
$$;

-- How many orders stop every erasure of the office, so that a screen with nobody on it can say why.
CREATE FUNCTION "holds_that_stop_everyone"(p_org text) RETURNS integer
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT count(*)::integer FROM "LegalHold" h
    LEFT JOIN "RetentionScheduleItem" s ON s."id" = h."retentionScheduleItemId"
   WHERE h."organizationId" = p_org AND h."releasedAt" IS NULL
     AND h."customerId" IS NULL AND h."insuredPersonId" IS NULL
     AND ("hold_covers"(s."recordCategory") = 'EVERYONE' OR s."recordCategory" IN ('CustomerFile', 'KYCRecord'))
$$;

-- Whether a customer's identity may be erased today, and why not when it may not.
--   ⛔ No day is answered: a day later than his own records explain would say that a report exists.
--   A period the office never set, or never had confirmed, is no period: it ends never.
--   ⛔ `NOT_DUE` is one answer for every reason, a suspicion report among them. The reader of this
--   function learns that the file is not due and nothing else (owner decision 240/6).
CREATE FUNCTION "customer_erasure_standing"(p_org text, p_customer text)
RETURNS TABLE ("standing" text)
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  ended date;
  st text;
  worst date;
  missing boolean;
BEGIN
  SELECT r."state", r."endedOn" INTO st, ended FROM "customer_relationship"(p_org) r WHERE r."customerId" = p_customer;
  IF st IS NULL THEN
    RETURN QUERY SELECT 'NOT_FOUND'::text; RETURN;
  END IF;
  IF "customer_is_under_hold"(p_org, p_customer) THEN
    RETURN QUERY SELECT 'COURT_HOLD'::text; RETURN;
  END IF;
  IF st <> 'ENDED' THEN
    RETURN QUERY SELECT 'NOT_DUE'::text; RETURN;
  END IF;

  WITH held AS (
    -- One line per kind of record he really has, and the day its own period starts.
    SELECT 'CustomerFile'::text AS category, ended AS starts
    UNION ALL SELECT 'KYCRecord', ended WHERE EXISTS (SELECT 1 FROM "KYCRecord" k WHERE k."customerId" = p_customer)
    UNION ALL SELECT 'AmlOperation', ended WHERE EXISTS (SELECT 1 FROM "Policy" p WHERE p."customerId" = p_customer)
    UNION ALL SELECT 'InsuranceContract', ended WHERE EXISTS (SELECT 1 FROM "Policy" p WHERE p."customerId" = p_customer)
    UNION ALL SELECT 'Mandate', ended WHERE EXISTS (SELECT 1 FROM "Mandate" m WHERE m."customerId" = p_customer)
    UNION ALL SELECT 'Correspondence', ended WHERE EXISTS (SELECT 1 FROM "CommunicationLog" l WHERE l."customerId" = p_customer)
    UNION ALL SELECT 'InsuranceApplication', ended
      WHERE EXISTS (SELECT 1 FROM "RFQ" r JOIN "Opportunity" o ON o."id" = r."opportunityId" WHERE o."customerId" = p_customer)
    UNION ALL SELECT 'Complaint', GREATEST(ended, max(c."closedAt")::date) FROM "Complaint" c
      WHERE c."customerId" = p_customer HAVING count(*) > 0
    UNION ALL SELECT 'Receipt', GREATEST(ended, max(r."receivedAt")::date) FROM "Receipt" r
      JOIN "Invoice" i ON i."id" = r."invoiceId" WHERE i."customerId" = p_customer HAVING count(*) > 0
    UNION ALL SELECT 'Remittance', GREATEST(ended, max(m."remittedAt")::date) FROM "Remittance" m
      JOIN "Receipt" r ON r."id" = m."receiptId" JOIN "Invoice" i ON i."id" = r."invoiceId"
      WHERE i."customerId" = p_customer HAVING count(*) > 0
    UNION ALL SELECT 'Settlement', GREATEST(ended, max(s."clientPaymentConfirmedAt")::date) FROM "Settlement" s
      JOIN "Claim" c ON c."id" = s."claimId" WHERE c."customerId" = p_customer HAVING count(*) > 0
    UNION ALL SELECT 'CommissionLedgerEntry', GREATEST(ended, max(e."paidAt")::date) FROM "CommissionLedgerEntry" e
      JOIN "Policy" p ON p."id" = e."policyId" WHERE p."customerId" = p_customer HAVING count(*) > 0
  ), clocks AS (
    SELECT h.category, h.starts,
           CASE WHEN s."confirmedByLegalCounselAt" IS NULL THEN NULL
                -- «خمس سنوات على الأقل»: no row can bring these below five years.
                WHEN h.category IN ('CustomerFile', 'KYCRecord', 'AmlOperation') THEN GREATEST(s."retentionPeriodMonths", 60)
                ELSE s."retentionPeriodMonths" END AS months
      FROM held h
      LEFT JOIN "RetentionScheduleItem" s ON s."organizationId" = p_org AND s."recordCategory" = h.category
  )
  SELECT bool_or(k.months IS NULL), max((k.starts + make_interval(months => k.months))::date)
    INTO missing, worst FROM clocks k;

  -- What the officer sent to the Unit is kept five years from its own day; so is what he filed. An
  -- undecided report ends never. The answer is the same NOT_DUE as every other.
  -- An aggregate without GROUP BY always answers one row, so a customer nobody reported keeps the clock
  -- he has: GREATEST passes over a null, and COALESCE makes «no report» a plain false.
  SELECT GREATEST(worst, max((COALESCE(r."unitNotifiedAt", r."decidedAt") + interval '60 months')::date)),
         missing OR COALESCE(bool_or(r."decision" IS NULL OR (r."decision" = 'NOTIFY_UNIT' AND r."unitNotifiedAt" IS NULL)), false)
    INTO worst, missing
    FROM "SuspicionReport" r WHERE r."customerId" = p_customer;

  IF missing OR worst IS NULL OR worst > "today_in_jordan"()
     OR EXISTS (
       SELECT 1 FROM "RetentionExtension" x
         LEFT JOIN "ConsentRecord" cr ON cr."id" = x."consentRecordId"
        WHERE x."organizationId" = p_org AND x."extendedUntil" > now()
          AND (x."basis" <> 'CUSTOMER_EXPLICIT_CONSENT'
               OR (cr."granted" AND cr."withdrawnAt" IS NULL AND (cr."validUntil" IS NULL OR cr."validUntil" >= "today_in_jordan"())))
          AND (x."recordId" = p_customer
               OR x."recordId" IN (SELECT k."id" FROM "KYCRecord" k WHERE k."customerId" = p_customer
                             UNION SELECT p."id" FROM "Policy" p WHERE p."customerId" = p_customer
                             UNION SELECT c."id" FROM "Complaint" c WHERE c."customerId" = p_customer
                             UNION SELECT r."id" FROM "Receipt" r JOIN "Invoice" i ON i."id" = r."invoiceId" WHERE i."customerId" = p_customer
                             UNION SELECT m."id" FROM "Remittance" m JOIN "Receipt" r ON r."id" = m."receiptId" JOIN "Invoice" i ON i."id" = r."invoiceId" WHERE i."customerId" = p_customer
                             UNION SELECT s."id" FROM "Settlement" s JOIN "Claim" c ON c."id" = s."claimId" WHERE c."customerId" = p_customer
                             UNION SELECT e."id" FROM "CommissionLedgerEntry" e JOIN "Policy" p ON p."id" = e."policyId" WHERE p."customerId" = p_customer))
     ) THEN
    RETURN QUERY SELECT 'NOT_DUE'::text; RETURN;
  END IF;
  RETURN QUERY SELECT 'DUE'::text;
END $$;

-- Every customer whose file is due, for the screen that nominates. Those that are not due are not
-- listed and not counted, and no reason is given for any of them.
CREATE FUNCTION "customers_due_for_erasure"(p_org text)
RETURNS TABLE ("customerId" text, "endedOn" date)
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT r."customerId", r."endedOn"
    FROM "customer_relationship"(p_org) r
    CROSS JOIN LATERAL "customer_erasure_standing"(p_org, r."customerId") s
   WHERE r."state" = 'ENDED' AND s."standing" = 'DUE'
$$;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- STAMPS THE DATABASE WRITES ITSELF
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Every wait below is measured from one of these. A caller who could write the moment could shorten
-- the wait, so the moment is the database's own and is not moved afterwards.
CREATE FUNCTION "module11_stamp_is_the_databases_own"() RETURNS trigger AS $$
DECLARE
  stamp text := TG_ARGV[0];
  new_j jsonb;
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW := jsonb_populate_record(NEW, jsonb_build_object(stamp, (now() AT TIME ZONE 'UTC')));
    RETURN NEW;
  END IF;
  new_j := to_jsonb(NEW);
  IF (new_j -> stamp) IS DISTINCT FROM (to_jsonb(OLD) -> stamp) THEN
    RAISE EXCEPTION '%: "%" is the database''s own moment and is not moved', TG_TABLE_NAME, stamp USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "CoBrokeragePaper_stamp" BEFORE INSERT OR UPDATE ON "CoBrokeragePaper"
  FOR EACH ROW EXECUTE FUNCTION "module11_stamp_is_the_databases_own"('uploadedAt');
CREATE TRIGGER "ReplacedMedicalReport_stamp" BEFORE INSERT OR UPDATE ON "ReplacedMedicalReport"
  FOR EACH ROW EXECUTE FUNCTION "module11_stamp_is_the_databases_own"('replacedAt');
CREATE TRIGGER "RecordDeletionNotice_stamp" BEFORE INSERT OR UPDATE ON "RecordDeletionNotice"
  FOR EACH ROW EXECUTE FUNCTION "module11_stamp_is_the_databases_own"('writtenAt');
CREATE TRIGGER "CustomerReturn_stamp" BEFORE INSERT OR UPDATE ON "CustomerReturn"
  FOR EACH ROW EXECUTE FUNCTION "module11_stamp_is_the_databases_own"('recordedAt');

-- The approval of a batch: stamped when a name is written, and frozen with it.
CREATE FUNCTION "DisposalBatch_approval_is_stamped"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."dpoApprovedByUserId" IS NOT NULL THEN NEW."dpoApprovedAt" := (now() AT TIME ZONE 'UTC'); END IF;
    RETURN NEW;
  END IF;
  IF OLD."dpoApprovedByUserId" IS NOT NULL THEN
    IF NEW."dpoApprovedByUserId" IS DISTINCT FROM OLD."dpoApprovedByUserId"
       OR NEW."dpoApprovedAt" IS DISTINCT FROM OLD."dpoApprovedAt"
       OR NEW."nominatedByUserId" IS DISTINCT FROM OLD."nominatedByUserId" THEN
      RAISE EXCEPTION 'DisposalBatch %: an approval is a record and is not edited', OLD."id" USING ERRCODE = 'restrict_violation';
    END IF;
  ELSIF NEW."dpoApprovedByUserId" IS NOT NULL THEN
    NEW."dpoApprovedAt" := (now() AT TIME ZONE 'UTC');
  ELSE
    NEW."dpoApprovedAt" := NULL;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "DisposalBatch_approval_is_stamped" BEFORE INSERT OR UPDATE ON "DisposalBatch"
  FOR EACH ROW EXECUTE FUNCTION "DisposalBatch_approval_is_stamped"();

-- What a batch names, once approved, is what was approved. And only the erasure says «erased».
CREATE FUNCTION "DisposalBatchItem_guard"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'DisposalBatchItem rows are never deleted' USING ERRCODE = 'restrict_violation';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW."executedAt" IS NOT NULL OR NEW."executedSummary" IS NOT NULL OR NEW."cancelledAt" IS NOT NULL THEN
      RAISE EXCEPTION 'DisposalBatchItem is born neither erased nor cancelled' USING ERRCODE = 'restrict_violation';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM "DisposalBatch" b WHERE b."id" = NEW."disposalBatchId" AND b."status" = 'NOMINATED') THEN
      RAISE EXCEPTION 'A record is added to a batch before anybody approved it' USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF "erasure_is_running"('DisposalBatchItem', OLD."id") THEN RETURN NEW; END IF;
  IF (to_jsonb(NEW) - ARRAY['cancelledAt', 'cancelledByUserId', 'cancelReason'])
     IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['cancelledAt', 'cancelledByUserId', 'cancelReason'])
     OR OLD."cancelledAt" IS NOT NULL OR OLD."executedAt" IS NOT NULL THEN
    RAISE EXCEPTION 'DisposalBatchItem %: a named record may be cancelled once, before it is erased, and nothing else', OLD."id" USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "DisposalBatchItem_guard" BEFORE INSERT OR UPDATE OR DELETE ON "DisposalBatchItem"
  FOR EACH ROW EXECUTE FUNCTION "DisposalBatchItem_guard"();

-- A customer's number is his for good, and an erased file is not written on again.
CREATE FUNCTION "Customer_number_and_erasure_are_final"() RETURNS trigger AS $$
BEGIN
  IF NEW."customerNumber" IS DISTINCT FROM OLD."customerNumber" THEN
    RAISE EXCEPTION 'Customer %: the number is given once and never changed', OLD."id" USING ERRCODE = 'restrict_violation';
  END IF;
  IF "erasure_is_running"('Customer', OLD."id") THEN RETURN NEW; END IF;
  IF OLD."identityErasedAt" IS NOT NULL THEN
    RAISE EXCEPTION 'Customer %: the identity was erased and nothing is written on this file again', OLD."id" USING ERRCODE = 'restrict_violation';
  END IF;
  IF NEW."identityErasedAt" IS NOT NULL THEN
    RAISE EXCEPTION 'Customer %: only the erasure says that an identity was erased', OLD."id" USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "Customer_number_and_erasure_are_final" BEFORE UPDATE ON "Customer"
  FOR EACH ROW EXECUTE FUNCTION "Customer_number_and_erasure_are_final"();

-- «deletedAt» on these two, and every row of the list of erased records, is the erasure's to write.
CREATE FUNCTION "module11_only_the_erasure_says_deleted"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION '% rows are never deleted', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
  END IF;
  IF "erasure_is_running"(TG_TABLE_NAME, NEW."id") THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF to_jsonb(NEW) ->> 'deletedAt' IS NOT NULL THEN
      RAISE EXCEPTION '%: a record is not born deleted', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
    END IF;
  ELSE
    RAISE EXCEPTION '%: this row is written once', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "CoBrokeragePaper_guard" BEFORE INSERT OR UPDATE OR DELETE ON "CoBrokeragePaper"
  FOR EACH ROW EXECUTE FUNCTION "module11_only_the_erasure_says_deleted"();
CREATE TRIGGER "ReplacedMedicalReport_guard" BEFORE INSERT OR UPDATE OR DELETE ON "ReplacedMedicalReport"
  FOR EACH ROW EXECUTE FUNCTION "module11_only_the_erasure_says_deleted"();

CREATE FUNCTION "ErasedRecord_guard"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'ErasedRecord rows are never deleted' USING ERRCODE = 'restrict_violation';
  END IF;
  -- Applied again after a restore, so a row nobody erased would erase somebody.
  IF TG_OP = 'INSERT' AND NOT "erasure_is_running"('ErasedRecord', NEW."recordId") THEN
    RAISE EXCEPTION 'ErasedRecord is written by the erasure alone' USING ERRCODE = 'restrict_violation';
  END IF;
  IF TG_OP = 'UPDATE' AND (to_jsonb(NEW) - 'ledgeredAt') IS DISTINCT FROM (to_jsonb(OLD) - 'ledgeredAt') THEN
    RAISE EXCEPTION 'ErasedRecord: only the ledger stamp moves' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "ErasedRecord_guard" BEFORE INSERT OR UPDATE OR DELETE ON "ErasedRecord"
  FOR EACH ROW EXECUTE FUNCTION "ErasedRecord_guard"();

-- These are written once. The history text and the reason he came back pass for the erasure alone.
CREATE FUNCTION "module11_record_is_immutable"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF "erasure_permits"(TG_TABLE_NAME, to_jsonb(OLD), to_jsonb(NEW)) THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION '%: this is a record of what happened and is not changed', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "RecordHistoryText_immutable" BEFORE UPDATE OR DELETE ON "RecordHistoryText"
  FOR EACH ROW EXECUTE FUNCTION "module11_record_is_immutable"();
CREATE TRIGGER "CustomerReturn_immutable" BEFORE UPDATE OR DELETE ON "CustomerReturn"
  FOR EACH ROW EXECUTE FUNCTION "module11_record_is_immutable"();
CREATE TRIGGER "IncidentNotice_immutable" BEFORE UPDATE OR DELETE ON "IncidentNotice"
  FOR EACH ROW EXECUTE FUNCTION "module11_record_is_immutable"();
CREATE TRIGGER "DpiaSignature_immutable" BEFORE UPDATE OR DELETE ON "DpiaSignature"
  FOR EACH ROW EXECUTE FUNCTION "module11_record_is_immutable"();
CREATE TRIGGER "DataSubjectRequestOutcome_immutable" BEFORE UPDATE OR DELETE ON "DataSubjectRequestOutcome"
  FOR EACH ROW EXECUTE FUNCTION "module11_record_is_immutable"();
CREATE TRIGGER "RecordDeletionNotice_immutable" BEFORE UPDATE ON "RecordDeletionNotice"
  FOR EACH ROW EXECUTE FUNCTION "module11_record_is_immutable"();

-- A completed assessment is what was signed: its text and its two tables stop moving.
CREATE FUNCTION "Dpia_signed_text_is_a_record"() RETURNS trigger AS $$
DECLARE
  aid text := COALESCE(to_jsonb(COALESCE(NEW, OLD)) ->> 'assessmentId', to_jsonb(COALESCE(NEW, OLD)) ->> 'id');
BEGIN
  -- The column is read inside its own IF: a risk and a measure have none, and plpgsql reads the whole
  -- expression before it decides.
  IF TG_TABLE_NAME = 'DpiaAssessment' THEN
    IF TG_OP = 'UPDATE' AND OLD."completedAt" IS NULL THEN RETURN NEW; END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM "DpiaAssessment" a WHERE a."id" = aid AND a."completedAt" IS NOT NULL) THEN
    RAISE EXCEPTION 'DpiaAssessment %: a completed assessment is a record', aid USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "DpiaAssessment_is_a_record" BEFORE UPDATE OR DELETE ON "DpiaAssessment"
  FOR EACH ROW EXECUTE FUNCTION "Dpia_signed_text_is_a_record"();
CREATE TRIGGER "DpiaRisk_is_a_record" BEFORE INSERT OR UPDATE OR DELETE ON "DpiaRisk"
  FOR EACH ROW EXECUTE FUNCTION "Dpia_signed_text_is_a_record"();
CREATE TRIGGER "DpiaMeasure_is_a_record" BEFORE INSERT OR UPDATE OR DELETE ON "DpiaMeasure"
  FOR EACH ROW EXECUTE FUNCTION "Dpia_signed_text_is_a_record"();

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- THE WRITING OVER
-- ─────────────────────────────────────────────────────────────────────────────────────────────
CREATE FUNCTION "erasure_private"."overwrite"(p_tbl text, p_ids text[]) RETURNS integer
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  sets text;
  n integer;
BEGIN
  IF COALESCE(array_length(p_ids, 1), 0) = 0 THEN RETURN 0; END IF;
  SELECT string_agg(format('%I = %s', c."col", CASE c."mode"
           WHEN 'NULL' THEN 'NULL'
           WHEN 'NAME' THEN format('CASE WHEN %I IS NULL THEN NULL ELSE %L END', c."col", 'عميل مُحيت بياناته')
           WHEN 'TEXT' THEN format('CASE WHEN %I IS NULL THEN NULL ELSE %L END', c."col", 'مُحي مع بيانات العميل')
           WHEN 'LIST' THEN '''{}'''
           WHEN 'JSON' THEN format('CASE jsonb_typeof(%1$I) WHEN ''array'' THEN ''[]''::jsonb WHEN ''object'' THEN ''{}''::jsonb ELSE NULL END', c."col")
           WHEN 'ENC'  THEN quote_literal('0:0:0:0')
           WHEN 'KEY'  THEN format('CASE WHEN %I IS NULL THEN NULL ELSE ''erased:'' || "id" END', c."col")
         END), ', ')
    INTO sets FROM "erasure_private"."identity_column" c WHERE c."tbl" = p_tbl;
  IF sets IS NULL THEN RETURN 0; END IF;
  INSERT INTO "erasure_private"."ticket" SELECT txid_current(), p_tbl, unnest(p_ids) ON CONFLICT DO NOTHING;
  EXECUTE format('UPDATE %I SET %s WHERE "id" = ANY ($1)', p_tbl, sets) USING p_ids;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

CREATE FUNCTION "erasure_private"."empty_files"(p_ids text[]) RETURNS integer
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE n integer;
BEGIN
  INSERT INTO "erasure_private"."ticket" SELECT txid_current(), 'DocumentContent', d."id"
    FROM "DocumentContent" d WHERE d."documentId" = ANY (p_ids) ON CONFLICT DO NOTHING;
  UPDATE "DocumentContent" SET "bytes" = ''::bytea, "erasedAt" = (now() AT TIME ZONE 'UTC')
   WHERE "documentId" = ANY (p_ids) AND "erasedAt" IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- Everything that carries one customer. Owner-only: `erase_under_rule` reaches it after the checks,
-- and the command that applies the erasures again after a restore reaches it as the owner.
CREATE FUNCTION "erasure_private"."overwrite_customer"(p_org text, p_customer text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  ids jsonb;
  step record;
  got text[];
  every_id text[];
  docs text[];
  summary jsonb := '{}';
  t text;
  n integer;
BEGIN
  ids := jsonb_build_object('Customer', jsonb_build_array(p_customer),
    'Prospect', COALESCE((SELECT jsonb_agg(c."prospectId") FROM "Customer" c WHERE c."id" = p_customer AND c."prospectId" IS NOT NULL), '[]'),
    'Lead', COALESCE((SELECT jsonb_agg(p."leadId") FROM "Customer" c JOIN "Prospect" p ON p."id" = c."prospectId"
                       WHERE c."id" = p_customer AND p."leadId" IS NOT NULL), '[]'));
  FOR step IN SELECT * FROM "erasure_private"."reach" ORDER BY "step" LOOP
    EXECUTE format('SELECT COALESCE(array_agg("id"), ''{}'') FROM %I WHERE %I = ANY ($1)', step."tbl", step."fk")
      INTO got USING ARRAY(SELECT jsonb_array_elements_text(COALESCE(ids -> step."parent", '[]')));
    ids := jsonb_set(ids, ARRAY[step."tbl"], (
      SELECT COALESCE(jsonb_agg(DISTINCT x), '[]') FROM (
        SELECT jsonb_array_elements_text(COALESCE(ids -> step."tbl", '[]')) AS x UNION SELECT unnest(got)) u));
  END LOOP;

  -- Files named by a row of his rather than by him: a claim's paper, a signed mandate, a report.
  SELECT array_agg(DISTINCT x) INTO docs FROM (
    SELECT jsonb_array_elements_text(COALESCE(ids -> 'Document', '[]')) AS x
    UNION SELECT "reportDocumentId" FROM "CustomerDisability" WHERE "customerId" = p_customer
    UNION SELECT "documentId" FROM "ReplacedMedicalReport" WHERE "customerId" = p_customer
    UNION SELECT "documentId" FROM "CoBrokeragePaper" WHERE "customerId" = p_customer
    UNION SELECT "documentId" FROM "ClaimDocument" WHERE "claimId" IN (SELECT jsonb_array_elements_text(ids -> 'Claim'))
    UNION SELECT "documentId" FROM "ClaimCompanyDecision" WHERE "claimId" IN (SELECT jsonb_array_elements_text(ids -> 'Claim'))
    UNION SELECT "documentId" FROM "CoverNote" WHERE "policyId" IN (SELECT jsonb_array_elements_text(ids -> 'Policy'))
    UNION SELECT "customerConsentDocumentId" FROM "LicenseWindDownArrangement" WHERE "policyId" IN (SELECT jsonb_array_elements_text(ids -> 'Policy'))
    UNION SELECT "authorizationDocumentId" FROM "BrokerArrival" WHERE "customerId" = p_customer
    UNION SELECT "documentId" FROM "CustomerDeparture" WHERE "customerId" = p_customer
    UNION SELECT "documentId" FROM "SoleBrokerAppointment" WHERE "customerId" = p_customer
    UNION SELECT unnest(ARRAY["customerConsentDocumentId", "insurerConsentDocumentId", "agreementDocumentId"])
            FROM "CoBrokerageAgreement" WHERE "customerId" = p_customer
    UNION SELECT "signedDocumentId" FROM "Mandate" WHERE "customerId" = p_customer
    UNION SELECT "documentId" FROM "ComplaintLevelMove" WHERE "complaintId" IN (SELECT jsonb_array_elements_text(ids -> 'Complaint'))
    UNION SELECT "unitFormDocumentId" FROM "SuspicionReport" WHERE "customerId" = p_customer
    -- A copy of the whole office's data holds him too, so a copy taken before today goes with him.
    UNION SELECT "documentId" FROM "OfficeDataExportPart" WHERE "organizationId" = p_org
  ) u WHERE x IS NOT NULL;
  ids := jsonb_set(ids, '{Document}', to_jsonb(COALESCE(docs, '{}')));

  SELECT array_agg(DISTINCT v) INTO every_id
    FROM jsonb_each(ids) e, LATERAL jsonb_array_elements_text(e.value) v;
  -- These name a record by its id and not by a key: whatever kind it is, it is one of his.
  ids := ids
    || jsonb_build_object('OwnerTransfer', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "OwnerTransfer" WHERE "recordId" = ANY (every_id)))
    || jsonb_build_object('CombinedDutyAct', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "CombinedDutyAct" WHERE "entityId" = ANY (every_id)))
    || jsonb_build_object('DeclaredAct', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "DeclaredAct" WHERE "entityId" = ANY (every_id)))
    || jsonb_build_object('RetentionArchiveRetrieval', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "RetentionArchiveRetrieval" WHERE "recordId" = ANY (every_id)))
    || jsonb_build_object('RetentionExtension', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "RetentionExtension" WHERE "recordId" = ANY (every_id)))
    || jsonb_build_object('SlaTimer', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "SlaTimer" WHERE "entityId" = ANY (every_id)))
    || jsonb_build_object('RecordHistoryText', (SELECT COALESCE(jsonb_agg("id"), '[]') FROM "RecordHistoryText"
                                                 WHERE "customerId" = p_customer OR "entityId" = ANY (every_id) OR "aboutIds" && every_id));

  FOR t IN SELECT DISTINCT "tbl" FROM "erasure_private"."identity_column" WHERE "tbl" <> 'Customer' ORDER BY 1 LOOP
    n := "erasure_private"."overwrite"(t, ARRAY(SELECT jsonb_array_elements_text(COALESCE(ids -> t, '[]'))));
    -- ⛔ Never told: a count of these would say that a report exists.
    IF n > 0 AND t NOT IN ('SuspicionReport', 'SuspicionReportEvent', 'TransactionMonitoringAlert') THEN
      summary := summary || jsonb_build_object(t, n);
    END IF;
  END LOOP;
  n := "erasure_private"."empty_files"(COALESCE(docs, '{}'));
  summary := summary || jsonb_build_object('files', n);
  PERFORM "erasure_private"."overwrite"('Customer', ARRAY[p_customer]);
  UPDATE "Customer" SET "identityErasedAt" = (now() AT TIME ZONE 'UTC') WHERE "id" = p_customer;
  RETURN jsonb_build_object('summary', summary, 'ids', to_jsonb(every_id));
END $$;

CREATE FUNCTION "erasure_private"."remember"(p_org text, p_kind text, p_record text) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  INSERT INTO "erasure_private"."ticket" VALUES (txid_current(), 'ErasedRecord', p_record) ON CONFLICT DO NOTHING;
  INSERT INTO "ErasedRecord" ("id", "organizationId", "kind", "recordId")
  VALUES (gen_random_uuid()::text, p_org, p_kind, p_record) ON CONFLICT ("kind", "recordId") DO NOTHING;
END $$;

-- The office's own number of days, and never fewer than the decision's.
CREATE FUNCTION "erasure_private"."days"(p_org text, p_code text, p_least integer) RETURNS integer
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT GREATEST(p_least, COALESCE((SELECT s."durationValue" FROM "SlaPolicy" s
    WHERE s."organizationId" = p_org AND s."policyCode" = p_code AND s."status" = 'ACTIVE' LIMIT 1), p_least))
$$;

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- THE ONE DOOR
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Three cases and no fourth. Answers {"refused": CODE} and changes nothing, or {"erased": true, …}.
--   CUSTOMER          p_id is the DisposalBatchItem that names him
--   MEDICAL_REPORT    p_id is the ReplacedMedicalReport
--   CO_BROKERAGE_PAPER p_id is the CoBrokeragePaper
CREATE FUNCTION "erase_under_rule"(p_case text, p_id text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  org text := current_setting('app.current_org_id', true);
  item record;
  batch record;
  st record;
  paper record;
  done jsonb;
  old_rows integer;
  the_name text;
BEGIN
  IF COALESCE(org, '') = '' THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
  -- An order of a court written while this runs waits, whomever it names, and one being written is
  -- waited for. One erasure at a time takes it, so that two never wait for each other.
  LOCK TABLE "LegalHold" IN SHARE ROW EXCLUSIVE MODE;

  IF p_case = 'CUSTOMER' THEN
    SELECT * INTO item FROM "DisposalBatchItem" i WHERE i."id" = p_id AND i."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    IF item."executedAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF item."cancelledAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'CANCELLED'); END IF;
    SELECT * INTO batch FROM "DisposalBatch" b WHERE b."id" = item."disposalBatchId" AND b."organizationId" = org FOR UPDATE;
    IF NOT FOUND OR batch."status" <> 'DPO_APPROVED' OR batch."managerApprovedAt" IS NULL OR batch."dpoApprovedByUserId" IS NULL
       OR batch."dpoApprovedAt" IS NULL THEN
      RETURN jsonb_build_object('refused', 'NOT_APPROVED');
    END IF;
    IF batch."dpoApprovedByUserId" = batch."nominatedByUserId" AND NOT EXISTS (
         SELECT 1 FROM "CombinedDutyAct" a
          WHERE a."id" = batch."combinedDutyActId" AND a."organizationId" = org
            AND a."entityId" = batch."id" AND a."constraintName" = 'DisposalBatch_maker_checker_distinct'
            AND a."actorUserId" = batch."dpoApprovedByUserId") THEN
      RETURN jsonb_build_object('refused', 'SAME_PERSON');
    END IF;
    PERFORM 1 FROM "Customer" c WHERE c."id" = item."customerId" AND c."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    SELECT * INTO st FROM "customer_erasure_standing"(org, item."customerId");
    IF st."standing" = 'NOT_FOUND' THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF st."standing" <> 'DUE' THEN RETURN jsonb_build_object('refused', st."standing"); END IF;
    IF batch."dpoApprovedAt" + make_interval(days => "erasure_private"."days"(org, 'SLA-ERASURE-CANCELLATION-WINDOW', 7))
       > (now() AT TIME ZONE 'UTC') THEN
      RETURN jsonb_build_object('refused', 'WAITING_PERIOD');
    END IF;

    SELECT "legalName" INTO the_name FROM "Customer" WHERE "id" = item."customerId";
    done := "erasure_private"."overwrite_customer"(org, item."customerId");
    -- Rows of the old trail that still say his name. Counted, never listed: they are not touched.
    SELECT count(*) INTO old_rows FROM "AuditLogEntry" a
     WHERE a."organizationId" = org
       AND a."entityId" IN (SELECT jsonb_array_elements_text(done -> 'ids'))
       AND position(the_name IN COALESCE(a."beforeValue"::text, '') || COALESCE(a."afterValue"::text, '')) > 0;
    INSERT INTO "erasure_private"."ticket" VALUES (txid_current(), 'DisposalBatchItem', item."id") ON CONFLICT DO NOTHING;
    UPDATE "DisposalBatchItem"
       SET "executedAt" = (now() AT TIME ZONE 'UTC'), "executedSummary" = done -> 'summary', "oldAuditRowsRemaining" = old_rows
     WHERE "id" = item."id";
    PERFORM "erasure_private"."remember"(org, 'CUSTOMER', item."customerId");
    DELETE FROM "erasure_private"."ticket" WHERE "txid" = txid_current();
    RETURN jsonb_build_object('erased', true, 'customerId', item."customerId", 'summary', done -> 'summary');

  ELSIF p_case = 'MEDICAL_REPORT' THEN
    SELECT * INTO paper FROM "ReplacedMedicalReport" r WHERE r."id" = p_id AND r."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    IF paper."deletedAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF EXISTS (SELECT 1 FROM "CustomerDisability" d WHERE d."reportDocumentId" = paper."documentId") THEN
      RETURN jsonb_build_object('refused', 'IN_FORCE');
    END IF;
    IF "customer_is_under_hold"(org, paper."customerId") THEN
      RETURN jsonb_build_object('refused', 'COURT_HOLD');
    END IF;
    IF paper."replacedAt" + make_interval(days => "erasure_private"."days"(org, 'SLA-REPLACED-MEDICAL-REPORT', 7))
       > (now() AT TIME ZONE 'UTC') THEN
      RETURN jsonb_build_object('refused', 'NOT_DUE');
    END IF;
    PERFORM "erasure_private"."empty_files"(ARRAY[paper."documentId"]);
    PERFORM "erasure_private"."overwrite"('Document', ARRAY[paper."documentId"]);
    INSERT INTO "erasure_private"."ticket" VALUES (txid_current(), 'ReplacedMedicalReport', paper."id") ON CONFLICT DO NOTHING;
    UPDATE "ReplacedMedicalReport" SET "deletedAt" = (now() AT TIME ZONE 'UTC') WHERE "id" = paper."id";
    PERFORM "erasure_private"."remember"(org, 'MEDICAL_REPORT', paper."documentId");
    DELETE FROM "erasure_private"."ticket" WHERE "txid" = txid_current();
    RETURN jsonb_build_object('erased', true, 'documentId', paper."documentId");

  ELSIF p_case = 'CO_BROKERAGE_PAPER' THEN
    SELECT * INTO paper FROM "CoBrokeragePaper" r WHERE r."id" = p_id AND r."organizationId" = org FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('refused', 'NOT_FOUND'); END IF;
    IF paper."deletedAt" IS NOT NULL THEN RETURN jsonb_build_object('refused', 'ALREADY_DONE'); END IF;
    IF "co_brokerage_paper_is_attached"(paper."documentId") THEN
      RETURN jsonb_build_object('refused', 'ATTACHED');
    END IF;
    IF "customer_is_under_hold"(org, paper."customerId") THEN
      RETURN jsonb_build_object('refused', 'COURT_HOLD');
    END IF;
    IF paper."uploadedAt" + make_interval(days => "erasure_private"."days"(org, 'SLA-UNATTACHED-PAPER', 7))
       > (now() AT TIME ZONE 'UTC') THEN
      RETURN jsonb_build_object('refused', 'NOT_DUE');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM "RecordDeletionNotice" n WHERE n."coBrokeragePaperId" = paper."id") THEN
      RETURN jsonb_build_object('refused', 'NO_NOTICE');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM "RecordDeletionNotice" n WHERE n."coBrokeragePaperId" = paper."id"
                    AND n."writtenAt" + make_interval(days => "erasure_private"."days"(org, 'SLA-DELETION-NOTICE-LEAD', 2))
                        <= (now() AT TIME ZONE 'UTC')) THEN
      RETURN jsonb_build_object('refused', 'NOTICE_TOO_RECENT');
    END IF;
    PERFORM "erasure_private"."empty_files"(ARRAY[paper."documentId"]);
    PERFORM "erasure_private"."overwrite"('Document', ARRAY[paper."documentId"]);
    INSERT INTO "erasure_private"."ticket" VALUES (txid_current(), 'CoBrokeragePaper', paper."id") ON CONFLICT DO NOTHING;
    UPDATE "CoBrokeragePaper" SET "deletedAt" = (now() AT TIME ZONE 'UTC') WHERE "id" = paper."id";
    PERFORM "erasure_private"."remember"(org, 'CO_BROKERAGE_PAPER', paper."documentId");
    DELETE FROM "erasure_private"."ticket" WHERE "txid" = txid_current();
    RETURN jsonb_build_object('erased', true, 'documentId', paper."documentId");
  END IF;
  RETURN jsonb_build_object('refused', 'UNKNOWN_CASE');
END $$;

-- «A paper attached to any record is never touched.» Every column that can hold a document's id.
CREATE FUNCTION "co_brokerage_paper_is_attached"(p_document text) RETURNS boolean
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  k record;
  hit boolean;
BEGIN
  FOR k IN
    SELECT c.relname AS tbl, a.attname AS col
      FROM pg_constraint f
      JOIN pg_class c ON c.oid = f.conrelid
      JOIN pg_attribute a ON a.attrelid = f.conrelid AND a.attnum = f.conkey[1]
     WHERE f.contype = 'f' AND f.confrelid = 'public."Document"'::regclass
       AND c.relname NOT IN ('DocumentContent', 'CoBrokeragePaper')
  LOOP
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I WHERE %I = $1)', k.tbl, k.col) INTO hit USING p_document;
    IF hit THEN RETURN true; END IF;
  END LOOP;
  RETURN false;
END $$;

-- After a restore: the erasure again, from the list kept outside the database, by the owner alone.
CREATE FUNCTION "erasure_private"."apply_again"(p_org text, p_kind text, p_record text) RETURNS boolean
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM set_config('app.current_org_id', p_org, true);
  IF p_kind = 'CUSTOMER' THEN
    IF NOT EXISTS (SELECT 1 FROM "Customer" c WHERE c."id" = p_record AND c."organizationId" = p_org AND c."identityErasedAt" IS NULL) THEN
      RETURN false;
    END IF;
    PERFORM "erasure_private"."overwrite_customer"(p_org, p_record);
    -- The copy may be older than the erasure and newer than its approval: his line is settled here, or
    -- the batch could never be closed.
    INSERT INTO "erasure_private"."ticket"
      SELECT txid_current(), 'DisposalBatchItem', i."id" FROM "DisposalBatchItem" i
       WHERE i."customerId" = p_record AND i."executedAt" IS NULL AND i."cancelledAt" IS NULL
      ON CONFLICT DO NOTHING;
    UPDATE "DisposalBatchItem" SET "executedAt" = (now() AT TIME ZONE 'UTC'), "executedSummary" = '{"appliedAgain": true}'
     WHERE "customerId" = p_record AND "executedAt" IS NULL AND "cancelledAt" IS NULL;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM "Document" d JOIN "DocumentContent" b ON b."documentId" = d."id"
                    WHERE d."id" = p_record AND d."organizationId" = p_org AND b."erasedAt" IS NULL) THEN
      RETURN false;
    END IF;
    PERFORM "erasure_private"."empty_files"(ARRAY[p_record]);
    PERFORM "erasure_private"."overwrite"('Document', ARRAY[p_record]);
  END IF;
  PERFORM "erasure_private"."remember"(p_org, p_kind, p_record);
  DELETE FROM "erasure_private"."ticket" WHERE "txid" = txid_current();
  RETURN true;
END $$;

-- The api's role holds nothing inside the schema, whatever the default grants say.
REVOKE ALL ON ALL TABLES IN SCHEMA "erasure_private" FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA "erasure_private" FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ibms_app') THEN
    REVOKE ALL ON SCHEMA "erasure_private" FROM "ibms_app";
    REVOKE ALL ON ALL TABLES IN SCHEMA "erasure_private" FROM "ibms_app";
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA "erasure_private" FROM "ibms_app";
  END IF;
END $$;

-- ⛔ Postgres reads a session's TEMPORARY tables before all others unless the path names them last. A
-- temporary "DisposalBatch" would then be the approval these functions read. So every function above
-- names them last, the triggers' own functions too, and nobody but the owner makes a temporary table.
DO $$
DECLARE f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS fn FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname IN (
       'module11_stamp_is_the_databases_own', 'DisposalBatch_approval_is_stamped', 'DisposalBatchItem_guard',
       'Customer_number_and_erasure_are_final', 'module11_only_the_erasure_says_deleted', 'ErasedRecord_guard',
       'module11_record_is_immutable', 'Dpia_signed_text_is_a_record', 'Customer_assign_number')
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = pg_catalog, public, pg_temp', f.fn);
  END LOOP;
  EXECUTE format('REVOKE TEMPORARY ON DATABASE %I FROM PUBLIC', current_database());
END $$;
