-- CLOSING STAGE 1 — the office's forms, and its standards and procedures (owner decisions 245, 249, 252).
-- Sixteen tables, every row an office's own; the columns the ten privacy papers and the office's registers ask for;
-- and the owner's fourteen forms, which every office has from its first day.

CREATE TYPE "OfficeFormOrigin" AS ENUM ('DEFAULT', 'UPLOADED', 'BUILT');

CREATE TYPE "OfficeFormPurpose" AS ENUM ('APPLICATION', 'OPERATION');

CREATE TYPE "ApplicationKind" AS ENUM ('NEW', 'RENEWAL', 'CHANGE', 'CANCELLATION');

CREATE TYPE "FormOperation" AS ENUM ('ACCESS_REQUEST', 'CORRECTION_REQUEST', 'ERASURE_REQUEST', 'CONSENT', 'CONSENT_WITHDRAWAL', 'INCIDENT', 'THIRD_PARTY', 'IMPACT_ASSESSMENT', 'DATA_SHARING', 'DESTRUCTION');

CREATE TYPE "OfficeFormVersionState" AS ENUM ('REVIEW', 'ACTIVE', 'RETIRED');

CREATE TYPE "OfficeFormItemKind" AS ENUM ('SECTION', 'TEXT', 'DECLARATION', 'FIELD', 'GROUP', 'ATTACHMENT', 'SIGNATURE', 'NOT_READ');

CREATE TYPE "OfficeFormFieldType" AS ENUM ('TEXT', 'LONG_TEXT', 'NUMBER', 'DATE', 'CHOICE', 'CHOICES', 'YES_NO', 'TICK');

CREATE TYPE "FilledFormState" AS ENUM ('DRAFT', 'COMPLETE', 'SIGNED', 'CANCELLED');

CREATE TYPE "FilledAnswerSource" AS ENUM ('FILE', 'TYPED');

CREATE TYPE "PrivacyRoundKind" AS ENUM ('CABINET_INSPECTION', 'PAPER_RECORDS_REVIEW', 'ELECTRONIC_RECORDS_REVIEW', 'RETENTION_SCHEDULE_REVIEW', 'NOTICES_REVIEW', 'DATA_INVENTORY_REVIEW', 'PROCESSING_REGISTER_REVIEW', 'STANDARDS_REVIEW');

CREATE TYPE "PrivacyRoundResult" AS ENUM ('IN_ORDER', 'FAULT_FOUND');

CREATE TYPE "PrivacySampleKind" AS ENUM ('APPLICATION_FORMS', 'DATA_SHARES');

CREATE TYPE "AccessRequestState" AS ENUM ('WAITING', 'GRANTED', 'REFUSED');

CREATE TYPE "VendorReviewResult" AS ENUM ('CONTINUE', 'CONTINUE_WITH_CONDITIONS', 'END');

CREATE TYPE "DsrRequesterCapacity" AS ENUM ('SELF', 'GUARDIAN', 'AGENT', 'HEIR');

CREATE TYPE "DsrOtherSubjectKind" AS ENUM ('BENEFICIARY', 'EMPLOYEE', 'FORMER_EMPLOYEE', 'OTHER');

ALTER TABLE "AccessRecertificationCycle" ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "approvedByUserId" TEXT,
ADD COLUMN     "summary" TEXT;

ALTER TABLE "RFQInsurer" ADD COLUMN     "filledFormId" TEXT;

ALTER TABLE "RiskRegisterItem" ADD COLUMN     "acceptedByUserId" TEXT,
ADD COLUMN     "acceptedReason" TEXT,
ADD COLUMN     "acceptedUntil" DATE;

ALTER TABLE "InformationAsset" ADD COLUMN     "approximateSize" TEXT,
ADD COLUMN     "holdsPersonalData" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lastReviewedByUserId" TEXT,
ADD COLUMN     "lastReviewedOn" DATE,
ADD COLUMN     "ownerDepartmentId" TEXT,
ADD COLUMN     "storageLocation" TEXT;

ALTER TABLE "IncidentReport" ADD COLUMN     "classifiedInDoubt" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "correctiveActions" TEXT,
ADD COLUMN     "eradicationNote" TEXT,
ADD COLUMN     "serialNumber" INTEGER,
ADD COLUMN     "serialYear" INTEGER;

ALTER TABLE "ConsentRecord" ADD COLUMN     "withdrawalReason" TEXT,
ADD COLUMN     "withdrawalToldByUserId" TEXT,
ADD COLUMN     "withdrawalToldChannel" "ConsentChannel",
ADD COLUMN     "withdrawalToldOn" DATE,
ADD COLUMN     "withdrawnByUserId" TEXT;

ALTER TABLE "DataSubjectRequest" ADD COLUMN     "answeredByUserId" TEXT,
ADD COLUMN     "answeredChannel" "DsrIntakeChannel",
ADD COLUMN     "answeredOn" DATE,
ADD COLUMN     "authorityDocumentId" TEXT,
ADD COLUMN     "extensionNoticeChannel" "DsrIntakeChannel",
ADD COLUMN     "extensionNoticeSentOn" DATE,
ADD COLUMN     "legalAdviceNote" TEXT,
ADD COLUMN     "otherSubjectKind" "DsrOtherSubjectKind",
ADD COLUMN     "otherSubjectName" TEXT,
ADD COLUMN     "referredToDpoAt" TIMESTAMP(3),
ADD COLUMN     "requesterCapacity" "DsrRequesterCapacity" NOT NULL DEFAULT 'SELF',
ADD COLUMN     "requesterName" TEXT,
ADD COLUMN     "serialNumber" INTEGER,
ADD COLUMN     "serialYear" INTEGER,
ADD COLUMN     "verificationMeans" TEXT,
ADD COLUMN     "verifiedByUserId" TEXT;

ALTER TABLE "RetentionScheduleItem" ADD COLUMN     "ownerDepartmentId" TEXT;

ALTER TABLE "DisposalBatch" ADD COLUMN     "vendorCertificateDocumentId" TEXT;

ALTER TABLE "CertificateOfDestruction" ADD COLUMN     "secondSignedAt" TIMESTAMP(3),
ADD COLUMN     "secondSignerUserId" TEXT;

ALTER TABLE "Vendor" ADD COLUMN     "contractStartedOn" DATE,
ADD COLUMN     "crossBorderTransfer" BOOLEAN,
ADD COLUMN     "disposalChecks" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "returnProofDocumentId" TEXT,
ADD COLUMN     "usesSubProcessors" BOOLEAN;

ALTER TABLE "DataProcessingAgreement" ADD COLUMN     "clauses" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "documentId" TEXT,
ADD COLUMN     "missingClausesReason" TEXT;

ALTER TABLE "DataSharingApproval" ADD COLUMN     "noSecureChannelReason" TEXT,
ADD COLUMN     "regulatorVerifiedHow" TEXT;

ALTER TABLE "PrivacyNotice" ADD COLUMN     "contents" TEXT[] DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "RopaEntry" ADD COLUMN     "crossBorderTransfer" BOOLEAN,
ADD COLUMN     "lastReviewedByUserId" TEXT,
ADD COLUMN     "lastReviewedOn" DATE,
ADD COLUMN     "legalBasis" TEXT,
ADD COLUMN     "ownerDepartmentId" TEXT,
ADD COLUMN     "securityControls" TEXT,
ADD COLUMN     "subjectCategories" TEXT[] DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "OfficeInsurerFormTemplate" ADD COLUMN     "applicationKind" "ApplicationKind";

ALTER TABLE "DataTransferRecord" ADD COLUMN     "filledFormId" TEXT,
ALTER COLUMN "rfqInsurerId" DROP NOT NULL;

CREATE TABLE "OfficeForm" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "origin" "OfficeFormOrigin" NOT NULL,
    "defaultKey" TEXT,
    "purpose" "OfficeFormPurpose" NOT NULL,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfficeForm_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OfficeFormVersion" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "state" "OfficeFormVersionState" NOT NULL DEFAULT 'REVIEW',
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "headerText" TEXT,
    "footerText" TEXT,
    "builtInPaper" TEXT,
    "sourceDocumentId" TEXT,
    "paperOnly" BOOLEAN NOT NULL DEFAULT false,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activatedByUserId" TEXT,
    "activatedAt" TIMESTAMP(3),

    CONSTRAINT "OfficeFormVersion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OfficeFormItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "kind" "OfficeFormItemKind" NOT NULL,
    "label" TEXT NOT NULL,
    "hint" TEXT,
    "dataType" "OfficeFormFieldType",
    "options" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "required" BOOLEAN NOT NULL DEFAULT false,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "groupKey" TEXT,
    "grade" "DataClassification",
    "gradeFloor" "DataClassification",
    "meaning" TEXT,
    "doubt" TEXT,
    "doubtAnsweredByUserId" TEXT,
    "doubtAnsweredAt" TIMESTAMP(3),
    "anchor" JSONB,

    CONSTRAINT "OfficeFormItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OfficeFormUse" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "applicationKind" "ApplicationKind",
    "insuranceLineId" TEXT,
    "officeInsuranceLineId" TEXT,
    "operation" "FormOperation",
    "active" BOOLEAN NOT NULL DEFAULT true,
    "changedByUserId" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfficeFormUse_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FilledForm" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "serialYear" INTEGER NOT NULL DEFAULT 0,
    "serialNumber" INTEGER NOT NULL DEFAULT 0,
    "formId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "applicationKind" "ApplicationKind",
    "insuranceLineId" TEXT,
    "officeInsuranceLineId" TEXT,
    "operation" "FormOperation",
    "state" "FilledFormState" NOT NULL DEFAULT 'DRAFT',
    "customerId" TEXT,
    "opportunityId" TEXT,
    "policyId" TEXT,
    "endorsementId" TEXT,
    "renewalCaseId" TEXT,
    "dataSubjectRequestId" TEXT,
    "consentRecordId" TEXT,
    "incidentReportId" TEXT,
    "vendorId" TEXT,
    "dpiaScreeningId" TEXT,
    "dataSharingApprovalId" TEXT,
    "disposalBatchId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedByUserId" TEXT,
    "completedAt" TIMESTAMP(3),
    "signedDocumentId" TEXT,
    "signedRecordedByUserId" TEXT,
    "signedRecordedAt" TIMESTAMP(3),
    "cancelledByUserId" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,

    CONSTRAINT "FilledForm_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FilledFormAnswer" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "filledFormId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "rowIndex" INTEGER NOT NULL DEFAULT 0,
    "grade" "DataClassification" NOT NULL,
    "value" TEXT,
    "valueEnc" TEXT,
    "documentId" TEXT,
    "source" "FilledAnswerSource" NOT NULL,
    "filledByUserId" TEXT NOT NULL,
    "filledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FilledFormAnswer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PrivacyRound" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" "PrivacyRoundKind" NOT NULL,
    "doneOn" DATE NOT NULL,
    "departmentId" TEXT,
    "place" TEXT,
    "result" "PrivacyRoundResult" NOT NULL,
    "findings" TEXT,
    "actionTaken" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrivacyRound_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PrivacySample" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" "PrivacySampleKind" NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "outOf" INTEGER NOT NULL,
    "drawnAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrivacySample_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PrivacySampleItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sampleId" TEXT NOT NULL,
    "filledFormId" TEXT,
    "dataTransferRecordId" TEXT,
    "dataSharingApprovalId" TEXT,
    "result" "PrivacyRoundResult",
    "note" TEXT,
    "checkedByUserId" TEXT,
    "checkedAt" TIMESTAMP(3),

    CONSTRAINT "PrivacySampleItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AccessRequest" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "roleIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "permissionCodes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "untilDay" DATE,
    "reason" TEXT NOT NULL,
    "state" "AccessRequestState" NOT NULL DEFAULT 'WAITING',
    "requestedByUserId" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedByUserId" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionReason" TEXT,

    CONSTRAINT "AccessRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TemporaryPermission" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "permissionId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "grantedByUserId" TEXT NOT NULL,
    "accessRequestId" TEXT,
    "endedAt" TIMESTAMP(3),
    "endedByUserId" TEXT,

    CONSTRAINT "TemporaryPermission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "VendorReview" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "reviewedOn" DATE NOT NULL,
    "result" "VendorReviewResult" NOT NULL,
    "refusedUpdatedAgreement" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorReview_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "VendorSubProcessor" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "outsideJordan" BOOLEAN NOT NULL DEFAULT false,
    "approvedOn" DATE,
    "approvedByUserId" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedOn" DATE,

    CONSTRAINT "VendorSubProcessor_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PrivacyStatusReport" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "figures" JSONB NOT NULL,
    "note" TEXT,
    "issuedByUserId" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrivacyStatusReport_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OfficeStandard" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "paperKey" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "issuedOn" DATE NOT NULL,
    "nextReviewOn" DATE,
    "approvers" JSONB NOT NULL,
    "publishedByUserId" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfficeStandard_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OfficeStandardAcknowledgement" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "standardId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "acknowledgedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfficeStandardAcknowledgement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OfficeForm_organizationId_idx" ON "OfficeForm"("organizationId");

CREATE UNIQUE INDEX "OfficeForm_organizationId_defaultKey_key" ON "OfficeForm"("organizationId", "defaultKey");

CREATE UNIQUE INDEX "OfficeForm_id_organizationId_key" ON "OfficeForm"("id", "organizationId");

CREATE INDEX "OfficeFormVersion_organizationId_idx" ON "OfficeFormVersion"("organizationId");

CREATE INDEX "OfficeFormVersion_sourceDocumentId_idx" ON "OfficeFormVersion"("sourceDocumentId");

CREATE UNIQUE INDEX "OfficeFormVersion_formId_version_key" ON "OfficeFormVersion"("formId", "version");

CREATE UNIQUE INDEX "OfficeFormVersion_id_organizationId_key" ON "OfficeFormVersion"("id", "organizationId");

CREATE INDEX "OfficeFormItem_organizationId_idx" ON "OfficeFormItem"("organizationId");

CREATE UNIQUE INDEX "OfficeFormItem_versionId_key_key" ON "OfficeFormItem"("versionId", "key");

CREATE INDEX "OfficeFormUse_organizationId_applicationKind_idx" ON "OfficeFormUse"("organizationId", "applicationKind");

CREATE INDEX "OfficeFormUse_insuranceLineId_idx" ON "OfficeFormUse"("insuranceLineId");

CREATE INDEX "OfficeFormUse_officeInsuranceLineId_idx" ON "OfficeFormUse"("officeInsuranceLineId");

CREATE UNIQUE INDEX "OfficeFormUse_formId_applicationKind_insuranceLineId_key" ON "OfficeFormUse"("formId", "applicationKind", "insuranceLineId");

CREATE UNIQUE INDEX "OfficeFormUse_formId_applicationKind_officeInsuranceLineId_key" ON "OfficeFormUse"("formId", "applicationKind", "officeInsuranceLineId");

CREATE UNIQUE INDEX "OfficeFormUse_formId_operation_key" ON "OfficeFormUse"("formId", "operation");

CREATE UNIQUE INDEX "FilledForm_dataSubjectRequestId_key" ON "FilledForm"("dataSubjectRequestId");

CREATE UNIQUE INDEX "FilledForm_incidentReportId_key" ON "FilledForm"("incidentReportId");

CREATE UNIQUE INDEX "FilledForm_dpiaScreeningId_key" ON "FilledForm"("dpiaScreeningId");

CREATE UNIQUE INDEX "FilledForm_dataSharingApprovalId_key" ON "FilledForm"("dataSharingApprovalId");

CREATE UNIQUE INDEX "FilledForm_disposalBatchId_key" ON "FilledForm"("disposalBatchId");

CREATE INDEX "FilledForm_organizationId_state_idx" ON "FilledForm"("organizationId", "state");

CREATE INDEX "FilledForm_customerId_idx" ON "FilledForm"("customerId");

CREATE INDEX "FilledForm_opportunityId_idx" ON "FilledForm"("opportunityId");

CREATE INDEX "FilledForm_policyId_idx" ON "FilledForm"("policyId");

CREATE INDEX "FilledForm_endorsementId_idx" ON "FilledForm"("endorsementId");

CREATE INDEX "FilledForm_renewalCaseId_idx" ON "FilledForm"("renewalCaseId");

CREATE INDEX "FilledForm_vendorId_idx" ON "FilledForm"("vendorId");

CREATE INDEX "FilledForm_versionId_idx" ON "FilledForm"("versionId");

CREATE UNIQUE INDEX "FilledForm_organizationId_serialYear_serialNumber_key" ON "FilledForm"("organizationId", "serialYear", "serialNumber");

CREATE UNIQUE INDEX "FilledForm_consentRecordId_operation_key" ON "FilledForm"("consentRecordId", "operation");

CREATE UNIQUE INDEX "FilledForm_id_organizationId_key" ON "FilledForm"("id", "organizationId");

CREATE INDEX "FilledFormAnswer_organizationId_idx" ON "FilledFormAnswer"("organizationId");

CREATE INDEX "FilledFormAnswer_documentId_idx" ON "FilledFormAnswer"("documentId");

CREATE UNIQUE INDEX "FilledFormAnswer_filledFormId_itemId_rowIndex_key" ON "FilledFormAnswer"("filledFormId", "itemId", "rowIndex");

CREATE INDEX "PrivacyRound_organizationId_kind_doneOn_idx" ON "PrivacyRound"("organizationId", "kind", "doneOn" DESC);

CREATE INDEX "PrivacyRound_departmentId_idx" ON "PrivacyRound"("departmentId");

CREATE INDEX "PrivacySample_organizationId_idx" ON "PrivacySample"("organizationId");

CREATE UNIQUE INDEX "PrivacySample_organizationId_kind_periodStart_key" ON "PrivacySample"("organizationId", "kind", "periodStart");

CREATE INDEX "PrivacySampleItem_organizationId_idx" ON "PrivacySampleItem"("organizationId");

CREATE INDEX "PrivacySampleItem_sampleId_idx" ON "PrivacySampleItem"("sampleId");

CREATE INDEX "PrivacySampleItem_filledFormId_idx" ON "PrivacySampleItem"("filledFormId");

CREATE INDEX "AccessRequest_organizationId_state_idx" ON "AccessRequest"("organizationId", "state");

CREATE INDEX "AccessRequest_employeeId_idx" ON "AccessRequest"("employeeId");

CREATE INDEX "TemporaryPermission_organizationId_idx" ON "TemporaryPermission"("organizationId");

CREATE INDEX "TemporaryPermission_userId_endsAt_idx" ON "TemporaryPermission"("userId", "endsAt");

CREATE INDEX "TemporaryPermission_permissionId_idx" ON "TemporaryPermission"("permissionId");

CREATE INDEX "VendorReview_organizationId_idx" ON "VendorReview"("organizationId");

CREATE INDEX "VendorReview_vendorId_reviewedOn_idx" ON "VendorReview"("vendorId", "reviewedOn" DESC);

CREATE INDEX "VendorSubProcessor_organizationId_idx" ON "VendorSubProcessor"("organizationId");

CREATE INDEX "VendorSubProcessor_vendorId_idx" ON "VendorSubProcessor"("vendorId");

CREATE INDEX "PrivacyStatusReport_organizationId_idx" ON "PrivacyStatusReport"("organizationId");

CREATE UNIQUE INDEX "PrivacyStatusReport_organizationId_periodStart_periodEnd_key" ON "PrivacyStatusReport"("organizationId", "periodStart", "periodEnd");

CREATE INDEX "OfficeStandard_organizationId_idx" ON "OfficeStandard"("organizationId");

CREATE UNIQUE INDEX "OfficeStandard_organizationId_paperKey_version_key" ON "OfficeStandard"("organizationId", "paperKey", "version");

CREATE INDEX "OfficeStandardAcknowledgement_organizationId_idx" ON "OfficeStandardAcknowledgement"("organizationId");

CREATE INDEX "OfficeStandardAcknowledgement_userId_idx" ON "OfficeStandardAcknowledgement"("userId");

CREATE UNIQUE INDEX "OfficeStandardAcknowledgement_standardId_userId_key" ON "OfficeStandardAcknowledgement"("standardId", "userId");

CREATE UNIQUE INDEX "IncidentReport_organizationId_serialYear_serialNumber_key" ON "IncidentReport"("organizationId", "serialYear", "serialNumber");

CREATE UNIQUE INDEX "DataSubjectRequest_organizationId_serialYear_serialNumber_key" ON "DataSubjectRequest"("organizationId", "serialYear", "serialNumber");

ALTER TABLE "RFQInsurer" ADD CONSTRAINT "RFQInsurer_filledFormId_fkey" FOREIGN KEY ("filledFormId") REFERENCES "FilledForm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InformationAsset" ADD CONSTRAINT "InformationAsset_ownerDepartmentId_fkey" FOREIGN KEY ("ownerDepartmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DataSubjectRequest" ADD CONSTRAINT "DataSubjectRequest_authorityDocumentId_fkey" FOREIGN KEY ("authorityDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RetentionScheduleItem" ADD CONSTRAINT "RetentionScheduleItem_ownerDepartmentId_fkey" FOREIGN KEY ("ownerDepartmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DisposalBatch" ADD CONSTRAINT "DisposalBatch_vendorCertificateDocumentId_fkey" FOREIGN KEY ("vendorCertificateDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Vendor" ADD CONSTRAINT "Vendor_returnProofDocumentId_fkey" FOREIGN KEY ("returnProofDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DataProcessingAgreement" ADD CONSTRAINT "DataProcessingAgreement_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RopaEntry" ADD CONSTRAINT "RopaEntry_ownerDepartmentId_fkey" FOREIGN KEY ("ownerDepartmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DataTransferRecord" ADD CONSTRAINT "DataTransferRecord_filledFormId_fkey" FOREIGN KEY ("filledFormId") REFERENCES "FilledForm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OfficeForm" ADD CONSTRAINT "OfficeForm_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OfficeFormVersion" ADD CONSTRAINT "OfficeFormVersion_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OfficeFormVersion" ADD CONSTRAINT "OfficeFormVersion_formId_fkey" FOREIGN KEY ("formId") REFERENCES "OfficeForm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OfficeFormVersion" ADD CONSTRAINT "OfficeFormVersion_sourceDocumentId_fkey" FOREIGN KEY ("sourceDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OfficeFormItem" ADD CONSTRAINT "OfficeFormItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OfficeFormItem" ADD CONSTRAINT "OfficeFormItem_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "OfficeFormVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OfficeFormUse" ADD CONSTRAINT "OfficeFormUse_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OfficeFormUse" ADD CONSTRAINT "OfficeFormUse_formId_fkey" FOREIGN KEY ("formId") REFERENCES "OfficeForm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OfficeFormUse" ADD CONSTRAINT "OfficeFormUse_insuranceLineId_fkey" FOREIGN KEY ("insuranceLineId") REFERENCES "InsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OfficeFormUse" ADD CONSTRAINT "OfficeFormUse_officeInsuranceLineId_fkey" FOREIGN KEY ("officeInsuranceLineId") REFERENCES "OfficeInsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_formId_fkey" FOREIGN KEY ("formId") REFERENCES "OfficeForm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "OfficeFormVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_insuranceLineId_fkey" FOREIGN KEY ("insuranceLineId") REFERENCES "InsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_officeInsuranceLineId_fkey" FOREIGN KEY ("officeInsuranceLineId") REFERENCES "OfficeInsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "Opportunity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "Policy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_endorsementId_fkey" FOREIGN KEY ("endorsementId") REFERENCES "Endorsement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_renewalCaseId_fkey" FOREIGN KEY ("renewalCaseId") REFERENCES "RenewalCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_dataSubjectRequestId_fkey" FOREIGN KEY ("dataSubjectRequestId") REFERENCES "DataSubjectRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_consentRecordId_fkey" FOREIGN KEY ("consentRecordId") REFERENCES "ConsentRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_incidentReportId_fkey" FOREIGN KEY ("incidentReportId") REFERENCES "IncidentReport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_dpiaScreeningId_fkey" FOREIGN KEY ("dpiaScreeningId") REFERENCES "DpiaScreening"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_dataSharingApprovalId_fkey" FOREIGN KEY ("dataSharingApprovalId") REFERENCES "DataSharingApproval"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_disposalBatchId_fkey" FOREIGN KEY ("disposalBatchId") REFERENCES "DisposalBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_signedDocumentId_fkey" FOREIGN KEY ("signedDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledFormAnswer" ADD CONSTRAINT "FilledFormAnswer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledFormAnswer" ADD CONSTRAINT "FilledFormAnswer_filledFormId_fkey" FOREIGN KEY ("filledFormId") REFERENCES "FilledForm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledFormAnswer" ADD CONSTRAINT "FilledFormAnswer_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "OfficeFormItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FilledFormAnswer" ADD CONSTRAINT "FilledFormAnswer_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PrivacyRound" ADD CONSTRAINT "PrivacyRound_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PrivacyRound" ADD CONSTRAINT "PrivacyRound_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PrivacySample" ADD CONSTRAINT "PrivacySample_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PrivacySampleItem" ADD CONSTRAINT "PrivacySampleItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PrivacySampleItem" ADD CONSTRAINT "PrivacySampleItem_sampleId_fkey" FOREIGN KEY ("sampleId") REFERENCES "PrivacySample"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PrivacySampleItem" ADD CONSTRAINT "PrivacySampleItem_filledFormId_fkey" FOREIGN KEY ("filledFormId") REFERENCES "FilledForm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AccessRequest" ADD CONSTRAINT "AccessRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AccessRequest" ADD CONSTRAINT "AccessRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TemporaryPermission" ADD CONSTRAINT "TemporaryPermission_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TemporaryPermission" ADD CONSTRAINT "TemporaryPermission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TemporaryPermission" ADD CONSTRAINT "TemporaryPermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TemporaryPermission" ADD CONSTRAINT "TemporaryPermission_accessRequestId_fkey" FOREIGN KEY ("accessRequestId") REFERENCES "AccessRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "VendorReview" ADD CONSTRAINT "VendorReview_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "VendorReview" ADD CONSTRAINT "VendorReview_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "VendorSubProcessor" ADD CONSTRAINT "VendorSubProcessor_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "VendorSubProcessor" ADD CONSTRAINT "VendorSubProcessor_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PrivacyStatusReport" ADD CONSTRAINT "PrivacyStatusReport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OfficeStandard" ADD CONSTRAINT "OfficeStandard_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OfficeStandardAcknowledgement" ADD CONSTRAINT "OfficeStandardAcknowledgement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OfficeStandardAcknowledgement" ADD CONSTRAINT "OfficeStandardAcknowledgement_standardId_fkey" FOREIGN KEY ("standardId") REFERENCES "OfficeStandard"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OfficeStandardAcknowledgement" ADD CONSTRAINT "OfficeStandardAcknowledgement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['OfficeForm', 'OfficeFormVersion', 'OfficeFormItem', 'OfficeFormUse', 'FilledForm', 'FilledFormAnswer', 'PrivacyRound', 'PrivacySample', 'PrivacySampleItem', 'TemporaryPermission', 'AccessRequest', 'VendorReview', 'VendorSubProcessor', 'PrivacyStatusReport', 'OfficeStandard', 'OfficeStandardAcknowledgement'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING ("organizationId" = current_setting(''app.current_org_id'', true)) WITH CHECK ("organizationId" = current_setting(''app.current_org_id'', true))',
                   t || '_tenant_isolation', t);
  END LOOP;
END $$;

-- ════════ The forms ══════════════════════════════════════════════════════════════════════════════════
CREATE UNIQUE INDEX "OfficeFormVersion_one_active" ON "OfficeFormVersion"("formId") WHERE "state" = 'ACTIVE';
CREATE UNIQUE INDEX "OfficeFormVersion_one_in_review" ON "OfficeFormVersion"("formId") WHERE "state" = 'REVIEW';
ALTER TABLE "OfficeForm" ADD CONSTRAINT "OfficeForm_default_has_a_key" CHECK (("origin" = 'DEFAULT') = ("defaultKey" IS NOT NULL) AND length(btrim("name")) > 0);

-- Owner decision 252/6: no field without a grade, and none below what the system fixes for what it is.
ALTER TABLE "OfficeFormItem" ADD CONSTRAINT "OfficeFormItem_has_a_grade"
  CHECK ("kind" NOT IN ('FIELD', 'ATTACHMENT', 'SIGNATURE') OR "grade" IS NOT NULL);
ALTER TABLE "OfficeFormItem" ADD CONSTRAINT "OfficeFormItem_grade_floor"
  CHECK ("gradeFloor" IS NULL OR "grade" >= "gradeFloor");
ALTER TABLE "OfficeFormItem" ADD CONSTRAINT "OfficeFormItem_field_has_a_type"
  CHECK ("kind" <> 'FIELD' OR "dataType" IS NOT NULL);
ALTER TABLE "OfficeFormItem" ADD CONSTRAINT "OfficeFormItem_doubt_is_answered_whole"
  CHECK (("doubtAnsweredAt" IS NULL) = ("doubtAnsweredByUserId" IS NULL));

ALTER TABLE "OfficeFormUse" ADD CONSTRAINT "OfficeFormUse_one_place"
  CHECK (("operation" IS NOT NULL AND "applicationKind" IS NULL AND "insuranceLineId" IS NULL AND "officeInsuranceLineId" IS NULL)
      OR ("operation" IS NULL AND "applicationKind" IS NOT NULL AND (("insuranceLineId" IS NULL) <> ("officeInsuranceLineId" IS NULL))));

CREATE FUNCTION "office_form_version_moves"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."state" <> 'REVIEW' THEN
      RAISE EXCEPTION 'a version of a form that was in use is kept' USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD."state" <> 'REVIEW' AND (to_jsonb(NEW) - 'state') IS DISTINCT FROM (to_jsonb(OLD) - 'state') THEN
    RAISE EXCEPTION 'a version of a form that is in use is never changed: a change is a new version' USING ERRCODE = 'restrict_violation';
  END IF;
  IF OLD."state" = 'RETIRED' AND NEW."state" <> 'RETIRED' OR OLD."state" = 'ACTIVE' AND NEW."state" = 'REVIEW' THEN
    RAISE EXCEPTION 'a version of a form does not go back' USING ERRCODE = 'restrict_violation';
  END IF;
  IF NEW."state" = 'ACTIVE' AND OLD."state" <> 'ACTIVE' THEN
    IF EXISTS (SELECT 1 FROM "OfficeFormItem" i WHERE i."versionId" = NEW."id" AND i."doubt" IS NOT NULL AND i."doubtAnsweredAt" IS NULL) THEN
      RAISE EXCEPTION 'a form is not switched on while one mark of its reading is unanswered' USING ERRCODE = 'check_violation';
    END IF;
    IF NOT NEW."paperOnly" AND NOT EXISTS (SELECT 1 FROM "OfficeFormItem" i WHERE i."versionId" = NEW."id" AND i."kind" = 'FIELD' AND NOT i."hidden") THEN
      RAISE EXCEPTION 'a form with no field is not switched on' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "OfficeFormVersion_moves" BEFORE UPDATE OR DELETE ON "OfficeFormVersion" FOR EACH ROW EXECUTE FUNCTION "office_form_version_moves"();

CREATE FUNCTION "office_form_item_follows_its_version"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v text := CASE WHEN TG_OP = 'DELETE' THEN OLD."versionId" ELSE NEW."versionId" END; s text;
BEGIN
  SELECT "state"::text INTO s FROM "OfficeFormVersion" WHERE "id" = v;
  -- No version: it is being discarded whole, and its items go with it.
  IF s IS NOT NULL AND s <> 'REVIEW' OR TG_OP = 'UPDATE' AND NEW."versionId" <> OLD."versionId" THEN
    RAISE EXCEPTION 'a version of a form that is in use is never changed: a change is a new version' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER "OfficeFormItem_follows_its_version" BEFORE INSERT OR UPDATE OR DELETE ON "OfficeFormItem" FOR EACH ROW EXECUTE FUNCTION "office_form_item_follows_its_version"();

-- ════════ What is filled ═════════════════════════════════════════════════════════════════════════════
CREATE FUNCTION "takes_the_next_serial_of_its_year"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
  IF COALESCE(NEW."serialNumber", 0) <> 0 THEN RETURN NEW; END IF;
  NEW."serialYear" := extract(year FROM (now() AT TIME ZONE 'Asia/Amman'))::int;
  PERFORM pg_advisory_xact_lock(hashtextextended(TG_TABLE_NAME || NEW."organizationId" || NEW."serialYear", 0));
  EXECUTE format('SELECT COALESCE(max("serialNumber"), 0) + 1 FROM %I WHERE "organizationId" = $1 AND "serialYear" = $2', TG_TABLE_NAME)
     INTO n USING NEW."organizationId", NEW."serialYear";
  NEW."serialNumber" := n;
  RETURN NEW;
END $$;
CREATE TRIGGER "FilledForm_serial" BEFORE INSERT ON "FilledForm" FOR EACH ROW EXECUTE FUNCTION "takes_the_next_serial_of_its_year"();
CREATE TRIGGER "DataSubjectRequest_serial" BEFORE INSERT ON "DataSubjectRequest" FOR EACH ROW EXECUTE FUNCTION "takes_the_next_serial_of_its_year"();
CREATE TRIGGER "IncidentReport_serial" BEFORE INSERT ON "IncidentReport" FOR EACH ROW EXECUTE FUNCTION "takes_the_next_serial_of_its_year"();

ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_one_purpose"
  CHECK (("operation" IS NULL AND "applicationKind" IS NOT NULL AND (("insuranceLineId" IS NULL) <> ("officeInsuranceLineId" IS NULL)) AND "customerId" IS NOT NULL
          AND num_nonnulls("dataSubjectRequestId", "consentRecordId", "incidentReportId", "vendorId", "dpiaScreeningId", "dataSharingApprovalId", "disposalBatchId") = 0)
      OR ("operation" IS NOT NULL AND "applicationKind" IS NULL AND "insuranceLineId" IS NULL AND "officeInsuranceLineId" IS NULL
          AND num_nonnulls("dataSubjectRequestId", "consentRecordId", "incidentReportId", "vendorId", "dpiaScreeningId", "dataSharingApprovalId", "disposalBatchId") = 1));
ALTER TABLE "FilledForm" ADD CONSTRAINT "FilledForm_states_are_whole"
  CHECK (("state" NOT IN ('COMPLETE', 'SIGNED') OR ("completedAt" IS NOT NULL AND "completedByUserId" IS NOT NULL))
     AND (("state" = 'SIGNED') <= ("signedDocumentId" IS NOT NULL AND "signedRecordedAt" IS NOT NULL AND "signedRecordedByUserId" IS NOT NULL))
     AND (("state" = 'CANCELLED') = ("cancelledAt" IS NOT NULL AND "cancelledByUserId" IS NOT NULL AND "cancelReason" IS NOT NULL)));

CREATE FUNCTION "filled_form_keeps_its_version"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'a filled form is cancelled with a reason, never deleted' USING ERRCODE = 'restrict_violation';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (SELECT 1 FROM "OfficeFormVersion" v WHERE v."id" = NEW."versionId" AND v."formId" = NEW."formId" AND v."state" = 'ACTIVE') THEN
      RAISE EXCEPTION 'a form is filled on the version in use' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF "erasure_permits"(TG_TABLE_NAME, to_jsonb(OLD), to_jsonb(NEW)) THEN RETURN NEW; END IF;
  IF ROW(NEW."formId", NEW."versionId", NEW."applicationKind", NEW."insuranceLineId", NEW."officeInsuranceLineId", NEW."operation", NEW."customerId", NEW."serialYear", NEW."serialNumber", NEW."createdByUserId", NEW."createdAt")
     IS DISTINCT FROM ROW(OLD."formId", OLD."versionId", OLD."applicationKind", OLD."insuranceLineId", OLD."officeInsuranceLineId", OLD."operation", OLD."customerId", OLD."serialYear", OLD."serialNumber", OLD."createdByUserId", OLD."createdAt") THEN
    RAISE EXCEPTION 'a filled form keeps the form, the version and the customer it was made for' USING ERRCODE = 'restrict_violation';
  END IF;
  IF OLD."state" IN ('SIGNED', 'CANCELLED') THEN
    RAISE EXCEPTION 'a signed or a cancelled form is not changed' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "FilledForm_keeps_its_version" BEFORE INSERT OR UPDATE OR DELETE ON "FilledForm" FOR EACH ROW EXECUTE FUNCTION "filled_form_keeps_its_version"();

-- What is confidential or above is never kept in clear.
ALTER TABLE "FilledFormAnswer" ADD CONSTRAINT "FilledFormAnswer_confidential_is_encrypted"
  CHECK (("grade" < 'CONFIDENTIAL' AND "valueEnc" IS NULL) OR ("grade" >= 'CONFIDENTIAL' AND "value" IS NULL));

CREATE FUNCTION "filled_answer_follows_its_form"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE f record; i record;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF "erasure_permits"(TG_TABLE_NAME, to_jsonb(OLD), to_jsonb(NEW)) THEN RETURN NEW; END IF;
  END IF;
  SELECT "state", "versionId" INTO f FROM "FilledForm" WHERE "id" = CASE WHEN TG_OP = 'DELETE' THEN OLD."filledFormId" ELSE NEW."filledFormId" END;
  IF f."state" <> 'DRAFT' THEN
    RAISE EXCEPTION 'a form that is finished, signed or cancelled takes no other answer' USING ERRCODE = 'restrict_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  SELECT "versionId", "grade" INTO i FROM "OfficeFormItem" WHERE "id" = NEW."itemId";
  IF i."versionId" IS DISTINCT FROM f."versionId" OR i."grade" IS DISTINCT FROM NEW."grade" THEN
    RAISE EXCEPTION 'an answer belongs to a field of its own form, with that field''s grade' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "FilledFormAnswer_follows_its_form" BEFORE INSERT OR UPDATE OR DELETE ON "FilledFormAnswer" FOR EACH ROW EXECUTE FUNCTION "filled_answer_follows_its_form"();

ALTER TABLE "DataTransferRecord" ADD CONSTRAINT "DataTransferRecord_names_what_went" CHECK (num_nonnulls("rfqInsurerId", "filledFormId") >= 1);

-- ════════ Requests, incidents, and who asks for another ══════════════════════════════════════════════
DO $$
DECLARE n int;
BEGIN
  WITH numbered AS (SELECT "id", extract(year FROM ("receivedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Amman'))::int AS y,
                           row_number() OVER (PARTITION BY "organizationId", extract(year FROM ("receivedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Amman')) ORDER BY "receivedAt", "id") AS r FROM "DataSubjectRequest")
  UPDATE "DataSubjectRequest" d SET "serialYear" = x.y, "serialNumber" = x.r FROM numbered x WHERE x."id" = d."id";
  GET DIAGNOSTICS n = ROW_COUNT; RAISE NOTICE 'closing 1: % requests of data subjects numbered', n;
  WITH numbered AS (SELECT "id", extract(year FROM ("reportedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Amman'))::int AS y,
                           row_number() OVER (PARTITION BY "organizationId", extract(year FROM ("reportedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Amman')) ORDER BY "reportedAt", "id") AS r FROM "IncidentReport")
  UPDATE "IncidentReport" d SET "serialYear" = x.y, "serialNumber" = x.r FROM numbered x WHERE x."id" = d."id";
  GET DIAGNOSTICS n = ROW_COUNT; RAISE NOTICE 'closing 1: % incidents numbered', n;
END $$;
ALTER TABLE "DataSubjectRequest" ADD CONSTRAINT "DataSubjectRequest_another_proves_it"
  CHECK ("requesterCapacity" = 'SELF' OR ("requesterName" IS NOT NULL AND "authorityDocumentId" IS NOT NULL));
ALTER TABLE "DataSubjectRequest" ADD CONSTRAINT "DataSubjectRequest_other_subject_is_named"
  CHECK (("otherSubjectKind" IS NULL) = ("otherSubjectName" IS NULL));
ALTER TABLE "RiskRegisterItem" ADD CONSTRAINT "RiskRegisterItem_acceptance_is_whole"
  CHECK (num_nonnulls("acceptedUntil", "acceptedReason", "acceptedByUserId") IN (0, 3));
ALTER TABLE "CertificateOfDestruction" ADD CONSTRAINT "CertificateOfDestruction_second_signer"
  CHECK (("secondSignerUserId" IS NULL) = ("secondSignedAt" IS NULL) AND "secondSignerUserId" IS DISTINCT FROM "issuedByUserId");

-- ════════ What is done again and again ═══════════════════════════════════════════════════════════════
ALTER TABLE "PrivacyRound" ADD CONSTRAINT "PrivacyRound_a_fault_is_described"
  CHECK ("result" = 'IN_ORDER' OR length(btrim("findings")) > 0);
ALTER TABLE "PrivacySampleItem" ADD CONSTRAINT "PrivacySampleItem_one_thing"
  CHECK (num_nonnulls("filledFormId", "dataTransferRecordId", "dataSharingApprovalId") = 1);
ALTER TABLE "PrivacySampleItem" ADD CONSTRAINT "PrivacySampleItem_result_is_whole"
  CHECK (num_nonnulls("result", "checkedByUserId", "checkedAt") IN (0, 3) AND ("result" IS DISTINCT FROM 'FAULT_FOUND' OR "note" IS NOT NULL));
CREATE FUNCTION "kept_as_it_was_written"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% rows are a record: never edited and never deleted', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END $$;
CREATE TRIGGER "PrivacyRound_is_kept" BEFORE UPDATE OR DELETE ON "PrivacyRound" FOR EACH ROW EXECUTE FUNCTION "kept_as_it_was_written"();
CREATE TRIGGER "PrivacySample_is_kept" BEFORE UPDATE OR DELETE ON "PrivacySample" FOR EACH ROW EXECUTE FUNCTION "kept_as_it_was_written"();
CREATE TRIGGER "VendorReview_is_kept" BEFORE UPDATE OR DELETE ON "VendorReview" FOR EACH ROW EXECUTE FUNCTION "kept_as_it_was_written"();
CREATE TRIGGER "PrivacyStatusReport_is_kept" BEFORE UPDATE OR DELETE ON "PrivacyStatusReport" FOR EACH ROW EXECUTE FUNCTION "kept_as_it_was_written"();
CREATE TRIGGER "OfficeStandard_is_kept" BEFORE UPDATE OR DELETE ON "OfficeStandard" FOR EACH ROW EXECUTE FUNCTION "kept_as_it_was_written"();
CREATE TRIGGER "OfficeStandardAcknowledgement_is_kept" BEFORE UPDATE OR DELETE ON "OfficeStandardAcknowledgement" FOR EACH ROW EXECUTE FUNCTION "kept_as_it_was_written"();
CREATE FUNCTION "a_sample_is_answered_once"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF "erasure_permits"(TG_TABLE_NAME, to_jsonb(OLD), to_jsonb(NEW)) THEN RETURN NEW; END IF;
    IF OLD."result" IS NULL AND (to_jsonb(NEW) - ARRAY['result', 'note', 'checkedByUserId', 'checkedAt']) = (to_jsonb(OLD) - ARRAY['result', 'note', 'checkedByUserId', 'checkedAt']) THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'what the system picked is never changed, and its result is written once' USING ERRCODE = 'restrict_violation';
END $$;
CREATE TRIGGER "PrivacySampleItem_answered_once" BEFORE UPDATE OR DELETE ON "PrivacySampleItem" FOR EACH ROW EXECUTE FUNCTION "a_sample_is_answered_once"();

-- ════════ A temporary permission ends by itself, and never lasts more than ninety days ═══════════════
ALTER TABLE "TemporaryPermission" ADD CONSTRAINT "TemporaryPermission_ninety_days"
  CHECK ("endsAt" > "startsAt" AND "endsAt" <= "startsAt" + interval '90 days');
ALTER TABLE "TemporaryPermission" ADD CONSTRAINT "TemporaryPermission_end_is_whole" CHECK (("endedAt" IS NULL) = ("endedByUserId" IS NULL));
CREATE FUNCTION "temporary_permission_only_ends"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."endedAt" IS NULL AND NEW."endedAt" IS NOT NULL
     AND (to_jsonb(NEW) - ARRAY['endedAt', 'endedByUserId']) = (to_jsonb(OLD) - ARRAY['endedAt', 'endedByUserId']) THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'a temporary permission is ended, never changed or lengthened: another is given instead' USING ERRCODE = 'restrict_violation';
END $$;
CREATE TRIGGER "TemporaryPermission_only_ends" BEFORE UPDATE OR DELETE ON "TemporaryPermission" FOR EACH ROW EXECUTE FUNCTION "temporary_permission_only_ends"();
ALTER TABLE "AccessRequest" ADD CONSTRAINT "AccessRequest_asks_for_something"
  CHECK (cardinality("roleIds") + cardinality("permissionCodes") > 0 AND (cardinality("permissionCodes") = 0 OR "untilDay" IS NOT NULL));
ALTER TABLE "AccessRequest" ADD CONSTRAINT "AccessRequest_decision_is_whole"
  CHECK (("state" = 'WAITING') = ("decidedAt" IS NULL) AND ("decidedAt" IS NULL) = ("decidedByUserId" IS NULL) AND ("state" <> 'REFUSED' OR "decisionReason" IS NOT NULL));
CREATE FUNCTION "an_access_request_is_decided_once"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."state" = 'WAITING'
     AND (to_jsonb(NEW) - ARRAY['state', 'decidedByUserId', 'decidedAt', 'decisionReason']) = (to_jsonb(OLD) - ARRAY['state', 'decidedByUserId', 'decidedAt', 'decisionReason']) THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'a request for access is decided once and kept as it was asked' USING ERRCODE = 'restrict_violation';
END $$;
CREATE TRIGGER "AccessRequest_decided_once" BEFORE UPDATE OR DELETE ON "AccessRequest" FOR EACH ROW EXECUTE FUNCTION "an_access_request_is_decided_once"();

-- ════════ Nothing of a customer outlives his erasure (module 11) ═════════════════════════════════════
INSERT INTO "erasure_private"."reach" ("step", "tbl", "fk", "parent") VALUES
  (171, 'FilledForm', 'customerId', 'Customer'),
  (172, 'FilledFormAnswer', 'filledFormId', 'FilledForm'),
  (173, 'PrivacySampleItem', 'filledFormId', 'FilledForm');
INSERT INTO "erasure_private"."identity_column" ("tbl", "col", "mode") VALUES
  ('FilledForm', 'cancelReason', 'TEXT'),
  ('FilledFormAnswer', 'value', 'NULL'), ('FilledFormAnswer', 'valueEnc', 'NULL'),
  ('PrivacySampleItem', 'note', 'TEXT'),
  ('DataSubjectRequest', 'requesterName', 'NAME'), ('DataSubjectRequest', 'otherSubjectName', 'NAME'),
  ('DataSubjectRequest', 'verificationMeans', 'TEXT'), ('DataSubjectRequest', 'legalAdviceNote', 'TEXT'),
  ('ConsentRecord', 'withdrawalReason', 'TEXT');
DO $$
DECLARE
  body text := pg_get_functiondef('"blocked_customers_behind"(text[])'::regprocedure);
  here text := 'UNION SELECT "customerId" FROM "CustomerStatement" WHERE "id" = ANY (p_ids)';
BEGIN
  IF (length(body) - length(replace(body, here, ''))) <> length(here) THEN
    RAISE EXCEPTION 'closing 1: blocked_customers_behind does not hold once: %', here;
  END IF;
  EXECUTE replace(body, here, here || E'\n    ' || 'UNION SELECT "customerId" FROM "FilledForm" WHERE "id" = ANY (p_ids) AND "customerId" IS NOT NULL');
END $$;

-- ════════ The durations of the office's own standards, as rows of its durations table ═════════════════
-- Each is an internal standard, never a legal period. A new office gets the same at registration.
INSERT INTO "SlaPolicy"
  ("id", "organizationId", "policyCode", "policyName", "processType", "description",
   "durationValue", "durationUnit", "calendarOwner", "calendarType", "timezone",
   "sourceType", "status", "createdByUserId", "createdAt", "updatedAt", "effectiveFrom")
SELECT gen_random_uuid()::text, o."id", v.code, v.name, v.process, v.descr, v.days,
       v.unit::"SlaDurationUnit", v.owner::"SlaCalendarOwner", v.cal::"SlaCalendarType", v.tz,
       v.src::"SlaSourceType", 'ACTIVE', 'migration:20270218110000', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM "Organization" o
 CROSS JOIN (VALUES
  ('SLA-CABINET-INSPECTION', 'The round of the locked cabinets', 'cabinet_inspection', 'How long after the last round of the cabinets where papers are kept the next one is due. An internal standard of the office (PRIV-SOP-02, step 8): not a legal period, and editable by the office.', 1, 'MONTHS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-ELECTRONIC-RECORDS-REVIEW', 'The review of electronic records', 'electronic_records_review', 'How long after the last review of the electronic records by their department the next one is due. An internal standard of the office (PRIV-SOP-07, step 1): not a legal period, and editable by the office.', 3, 'MONTHS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-PAPER-RECORDS-REVIEW', 'The review of the paper archive', 'paper_records_review', 'How long after the last review of the paper archive by its department the next one is due. An internal standard of the office (PRIV-SOP-07, step 1): not a legal period, and editable by the office.', 12, 'MONTHS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-RETENTION-SCHEDULE-REVIEW', 'The review of the retention table', 'retention_schedule_review', 'How long after the last review of the retention table the next one is due. An internal standard of the office (PRIV-STD-03, 11.1): not a legal period, and editable by the office.', 12, 'MONTHS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-PRIVACY-NOTICE-REVIEW', 'The review of the privacy notices', 'privacy_notice_review', 'How long after the last review of the privacy notices the next one is due. An internal standard of the office (PRIV-STD-01, indicator 2): not a legal period, and editable by the office.', 12, 'MONTHS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-DATA-INVENTORY-REVIEW', 'The review of the data inventory', 'data_inventory_review', 'How long after the last review of the data inventory the next one is due. An internal standard of the office (PRIV-STD-02, 6.6): not a legal period, and editable by the office.', 12, 'MONTHS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-PROCESSING-REGISTER-REVIEW', 'The review of the processing register', 'processing_register_review', 'How long after the last review of the register of processing the next one is due. An internal standard of the office (PRIV-SOP-02, step 9): not a legal period, and editable by the office.', 12, 'MONTHS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-STANDARDS-REVIEW', 'The review of the standards and procedures', 'standards_review', 'How long after the last review of the standards and procedures the next one is due. An internal standard of the office (PRIV-STD-01, 11): not a legal period, and editable by the office.', 12, 'MONTHS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-APPLICATION-FORM-SAMPLE', 'The sample of application forms', 'application_form_sample', 'How often the system picks application forms at random for a person to check. An internal standard of the office (PRIV-SOP-01, step 8): not a legal period, and editable by the office.', 7, 'CALENDAR_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-DATA-SHARE-SAMPLE', 'The sample of data shares', 'data_share_sample', 'How often the system picks shares of data at random for a person to check. An internal standard of the office (PRIV-SOP-06, step 8): not a legal period, and editable by the office.', 3, 'MONTHS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-TEMPORARY-PERMISSION-LONGEST', 'The longest temporary permission', 'temporary_permission_longest', 'The longest a temporary permission may last. The system refuses more than ninety days whatever is written here. An internal standard of the office (PRIV-SOP-03, exception 1): not a legal period, and editable by the office.', 90, 'CALENDAR_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-PRIVACY-STATUS-REPORT', 'The privacy status report', 'privacy_status_report', 'How long after the last privacy status report the next one is due. An internal standard of the office (PRIV-STD-01, 6.7): not a legal period, and editable by the office.', 6, 'MONTHS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY')
 ) AS v (code, name, process, descr, days, unit, owner, cal, tz, src)
 WHERE o."type" = 'BROKERAGE_OFFICE'
   AND o."id" <> '00000000-0000-0000-0000-000000000001'
   AND NOT EXISTS (
     SELECT 1 FROM "SlaPolicy" p
      WHERE p."organizationId" = o."id" AND (p."processType" = v.process OR p."policyCode" = v.code)
   );

-- ════════ The owner's fourteen forms (decision 249) ═══════════════════════════════════════════════════
-- Read from the papers by `default-forms.config.ts`, which a test holds to these words.
CREATE FUNCTION "office_form_defaults"() RETURNS jsonb LANGUAGE sql IMMUTABLE AS $fn$ SELECT $forms$
[{"defaultKey":"MOTOR","name":"نموذج طلب تأمين مركبات","purpose":"APPLICATION","operations":[],"title":"نموذج طلب تأمين مركبات","subtitle":"Motor Insurance Application Form","headerText":null,"footerText":null,"items":[{"key":"f001","kind":"FIELD","label":"رقم الطلب","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"application.number","doubt":null,"anchor":{"label":[2,2,0],"cell":[2,2,1]}},
{"key":"f002","kind":"FIELD","label":"تاريخ الطلب","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"application.date","doubt":null,"anchor":{"label":[2,3,0],"cell":[2,3,1]}},
{"key":"f003","kind":"FIELD","label":"اسم الوسيط المعتمد","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"PUBLIC","gradeFloor":null,"meaning":"office.name","doubt":null,"anchor":{"label":[2,4,0],"cell":[2,4,1]}},
{"key":"f004","kind":"FIELD","label":"رقم ترخيص الوسيط","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"PUBLIC","gradeFloor":null,"meaning":"office.licence","doubt":null,"anchor":{"label":[2,5,0],"cell":[2,5,1]}},
{"key":"f005","kind":"SECTION","label":"أولاً: بيانات مقدّم الطلب (المؤمَّن له)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[4]}},
{"key":"f006","kind":"FIELD","label":"الاسم الرباعي (كما في الهوية)","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.name","doubt":null,"anchor":{"label":[5,2,0],"cell":[5,2,1]}},
{"key":"f007","kind":"FIELD","label":"الرقم الوطني","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":"CONFIDENTIAL","meaning":"customer.nationalNumber","doubt":null,"anchor":{"label":[5,3,0],"cell":[5,3,1]}},
{"key":"f008","kind":"FIELD","label":"تاريخ الميلاد","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.birthDate","doubt":null,"anchor":{"label":[5,4,0],"cell":[5,4,1]}},
{"key":"f009","kind":"FIELD","label":"الجنسية","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.nationality","doubt":null,"anchor":{"label":[5,5,0],"cell":[5,5,1]}},
{"key":"f010","kind":"FIELD","label":"الجنس / الحالة الاجتماعية","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.genderAndMaritalStatus","doubt":null,"anchor":{"label":[5,6,0],"cell":[5,6,1]}},
{"key":"f011","kind":"FIELD","label":"العنوان الكامل (المحافظة / اللواء / الحي / الشارع)","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.address","doubt":null,"anchor":{"label":[5,7,0],"cell":[5,7,1]}},
{"key":"f012","kind":"FIELD","label":"رقم الهاتف المتحرك","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.mobile","doubt":null,"anchor":{"label":[5,8,0],"cell":[5,8,1]}},
{"key":"f013","kind":"FIELD","label":"رقم الهاتف الثابت","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.landline","doubt":null,"anchor":{"label":[5,9,0],"cell":[5,9,1]}},
{"key":"f014","kind":"FIELD","label":"البريد الإلكتروني","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.email","doubt":null,"anchor":{"label":[5,10,0],"cell":[5,10,1]}},
{"key":"f015","kind":"FIELD","label":"المهنة / جهة العمل","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.occupation","doubt":null,"anchor":{"label":[5,11,0],"cell":[5,11,1]}},
{"key":"f016","kind":"FIELD","label":"رقم رخصة القيادة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"licence.number","doubt":null,"anchor":{"label":[5,12,0],"cell":[5,12,1]}},
{"key":"f017","kind":"FIELD","label":"تاريخ إصدار رخصة القيادة","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"licence.issuedOn","doubt":null,"anchor":{"label":[5,13,0],"cell":[5,13,1]}},
{"key":"f018","kind":"FIELD","label":"درجة/فئة الرخصة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"licence.class","doubt":null,"anchor":{"label":[5,14,0],"cell":[5,14,1]}},
{"key":"f019","kind":"SECTION","label":"ثانياً: بيانات المركبة","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[7]}},
{"key":"f020","kind":"FIELD","label":"نوع/طراز المركبة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vehicle.make","doubt":null,"anchor":{"label":[8,2,0],"cell":[8,2,1]}},
{"key":"f021","kind":"FIELD","label":"الموديل (سنة الصنع)","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vehicle.year","doubt":null,"anchor":{"label":[8,3,0],"cell":[8,3,1]}},
{"key":"f022","kind":"FIELD","label":"رقم اللوحة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"vehicle.plate","doubt":null,"anchor":{"label":[8,4,0],"cell":[8,4,1]}},
{"key":"f023","kind":"FIELD","label":"رقم الشاصي (VIN)","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"vehicle.chassis","doubt":null,"anchor":{"label":[8,5,0],"cell":[8,5,1]}},
{"key":"f024","kind":"FIELD","label":"اللون","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vehicle.colour","doubt":null,"anchor":{"label":[8,6,0],"cell":[8,6,1]}},
{"key":"f025","kind":"FIELD","label":"عدد الركاب/الحمولة","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vehicle.capacity","doubt":null,"anchor":{"label":[8,7,0],"cell":[8,7,1]}},
{"key":"f026","kind":"FIELD","label":"سعة المحرك","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vehicle.engine","doubt":null,"anchor":{"label":[8,8,0],"cell":[8,8,1]}},
{"key":"f027","kind":"FIELD","label":"نوع الوقود","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vehicle.fuel","doubt":null,"anchor":{"label":[8,9,0],"cell":[8,9,1]}},
{"key":"f028","kind":"FIELD","label":"استخدام المركبة","hint":null,"dataType":"CHOICE","options":["خصوصي","عمومي/أجرة","نقل بضائع","أخرى"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vehicle.use","doubt":null,"anchor":{"label":[8,10,0],"boxes":[{"at":[8,10,1,1],"nth":0},{"at":[8,10,1,1],"nth":1},{"at":[8,10,1,1],"nth":2},{"at":[8,10,1,1],"nth":3}]}},
{"key":"f029","kind":"FIELD","label":"القيمة التأمينية المطلوبة (السعر السوقي بالدينار الأردني)","hint":null,"dataType":"NUMBER","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.sumInsured","doubt":null,"anchor":{"label":[8,11,0],"cell":[8,11,1]}},
{"key":"f030","kind":"FIELD","label":"مكان تسجيل المركبة (المحافظة)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vehicle.registeredAt","doubt":null,"anchor":{"label":[8,12,0],"cell":[8,12,1]}},
{"key":"f031","kind":"SECTION","label":"ثالثاً: نوع التغطية التأمينية المطلوبة","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[10]}},
{"key":"f032","kind":"FIELD","label":"نوع الوثيقة","hint":null,"dataType":"CHOICE","options":["تأمين إلزامي (ضد الغير)","تأمين شامل (Comprehensive)"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.type","doubt":null,"anchor":{"label":[11,2,0],"boxes":[{"at":[11,2,1,1],"nth":0},{"at":[11,2,1,1],"nth":1}]}},
{"key":"f033","kind":"FIELD","label":"تغطيات إضافية مطلوبة","hint":null,"dataType":"CHOICES","options":["سرقة","حريق","كوارث طبيعية","حوادث السائق الشخصية","مساعدة على الطريق"],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.extras","doubt":null,"anchor":{"label":[11,3,0],"boxes":[{"at":[11,3,1,1],"nth":0},{"at":[11,3,1,1],"nth":1},{"at":[11,3,1,1],"nth":2},{"at":[11,3,1,1],"nth":3},{"at":[11,3,1,1],"nth":4}]}},
{"key":"f034","kind":"FIELD","label":"مدة التغطية المطلوبة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.period","doubt":null,"anchor":{"label":[11,4,0],"cell":[11,4,1]}},
{"key":"f035","kind":"FIELD","label":"تاريخ بدء السريان المطلوب","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.start","doubt":null,"anchor":{"label":[11,5,0],"cell":[11,5,1]}},
{"key":"f036","kind":"SECTION","label":"رابعاً: السجل التأميني السابق","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[13]}},
{"key":"f037","kind":"FIELD","label":"هل سبق تأمين هذه المركبة؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"previous.insured","doubt":null,"anchor":{"label":[14,2,0],"boxes":[{"at":[14,2,1,1],"nth":0},{"at":[14,2,1,1],"nth":1}]}},
{"key":"f038","kind":"FIELD","label":"اسم شركة التأمين السابقة","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"previous.insurer","doubt":null,"anchor":{"label":[14,3,0],"cell":[14,3,1]}},
{"key":"f039","kind":"FIELD","label":"تاريخ انتهاء الوثيقة السابقة","hint":null,"dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"previous.endedOn","doubt":null,"anchor":{"label":[14,4,0],"cell":[14,4,1]}},
{"key":"f040","kind":"FIELD","label":"عدد سنوات التأمين بدون مطالبات","hint":null,"dataType":"NUMBER","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"previous.yearsWithoutClaims","doubt":null,"anchor":{"label":[14,5,0],"cell":[14,5,1]}},
{"key":"f041","kind":"FIELD","label":"عدد المطالبات خلال آخر 3 سنوات","hint":null,"dataType":"NUMBER","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"previous.claimsCount","doubt":null,"anchor":{"label":[14,6,0],"cell":[14,6,1]}},
{"key":"f042","kind":"FIELD","label":"هل سبق رفض التأمين أو إلغاء وثيقة سابقة؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"previous.refused","doubt":null,"anchor":{"label":[14,7,0],"boxes":[{"at":[14,7,1,1],"nth":0},{"at":[14,7,1,1],"nth":1}]}},
{"key":"f043","kind":"FIELD","label":"في حال الإجابة بنعم، يرجى بيان التفاصيل","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"previous.refusedDetails","doubt":null,"anchor":{"label":[14,8,0],"cell":[14,8,1]}},
{"key":"f044","kind":"SECTION","label":"خامساً: بيانات السائقين الإضافيين (إن وجد)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[16]}},
{"key":"f045","kind":"GROUP","label":"بيانات السائقين الإضافيين (إن وجد)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"table":{"at":[17],"firstRow":1,"rows":3}}},
{"key":"f046","kind":"FIELD","label":"الاسم","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":"f045","grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"driver.name","doubt":null,"anchor":{"label":[17,2,1],"column":0}},
{"key":"f047","kind":"FIELD","label":"الرقم الوطني","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":"f045","grade":"CONFIDENTIAL","gradeFloor":"CONFIDENTIAL","meaning":"driver.nationalNumber","doubt":null,"anchor":{"label":[17,2,2],"column":1}},
{"key":"f048","kind":"FIELD","label":"تاريخ الميلاد","hint":null,"dataType":"DATE","options":[],"required":false,"groupKey":"f045","grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"driver.birthDate","doubt":null,"anchor":{"label":[17,2,3],"column":2}},
{"key":"f049","kind":"FIELD","label":"رقم رخصة القيادة","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":"f045","grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"driver.licenceNumber","doubt":null,"anchor":{"label":[17,2,4],"column":3}},
{"key":"f050","kind":"FIELD","label":"صلة القرابة بمقدم الطلب","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":"f045","grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"driver.relation","doubt":null,"anchor":{"label":[17,2,5],"column":4}},
{"key":"f051","kind":"SECTION","label":"إقرار وموافقة صريحة على جمع ومعالجة البيانات الشخصية","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[19]}},
{"key":"f052","kind":"DECLARATION","label":"وفقاً لأحكام قانون حماية البيانات الشخصية الأردني رقم (24) لسنة 2023 وتعليمات البنك المركزي الأردني الناظمة لقطاع التأمين","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[20]}},
{"key":"f053","kind":"DECLARATION","label":"١. أقرّ أنا الموقّع أدناه بأنني اطّلعت على الغرض من جمع بياناتي الشخصية الواردة في هذا الطلب، وأوافق موافقة صريحة وحرّة ومحدّدة وغير مشروطة على قيام الوسيط المذكور أعلاه وشركة التأمين المعنية بجمع ومعالجة وتخزين ومشاركة هذه البيانات مع الجهات ذات العلاقة (شركة التأمين، شركات إعادة التأمين، الجهات الرقابية والرسمية بما فيها البنك المركزي الأردني، ومقدّمو الخدمات المرتبطة بتنفيذ هذه الوثيقة)، وذلك حصراً للأغراض التالية: دراسة وتسعير طلب التأمين، إصدار وثيقة التأمين وإدارتها وتجديدها، تسوية المطالبات، الامتثال للمتطلبات القانونية والرقابية، ومنع الاحتيال والتحقق من الهوية.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[21]}},
{"key":"f054","kind":"DECLARATION","label":"٢. تسري هذه الموافقة طوال مدة سريان وثيقة التأمين، وللمدة اللاحقة التي يقتضيها القانون أو تعليمات الجهات الرقابية لأغراض الأرشفة والتقادم القانوني، بحيث لا تُحفظ البيانات لمدة تزيد عن الحاجة الفعلية لتلك الأغراض.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[22]}},
{"key":"f055","kind":"DECLARATION","label":"3. أدرك أنّ لي الحق في الاطلاع على بياناتي الشخصية والوصول إليها، وتصحيحها أو تعديلها، وسحب موافقتي في أي وقت، وطلب حذفها أو إخفائها، والاعتراض على معالجتها، ونقل نسخة عنها إلى مسؤول آخر، وذلك وفق الأحكام والاستثناءات الواردة في القانون، على أن سحب الموافقة لا يؤثر في مشروعية المعالجة التي تمّت قبل تاريخ السحب. ويمكنني ممارسة هذه الحقوق من خلال التواصل مع الوسيط على بيانات الاتصال الموضحة أعلاه.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[23]}},
{"key":"f056","kind":"DECLARATION","label":"4. أقرّ بأن جميع البيانات والمعلومات الواردة في هذا الطلب صحيحة وكاملة وحديثة على حدّ علمي، وأتحمّل كامل المسؤولية القانونية عن أي معلومات غير صحيحة أو ناقصة قد تؤثر على قرار شركة التأمين أو تُستخدم كسبب لرفض مطالبة مستقبلية، وأقرّ بأن الوسيط زوّدني بهذا النموذج ونقل بياناتي إلى شركة التأمين نيابة عني بصفته وسيطاً مرخصاً من قبل البنك المركزي الأردني/دائرة إدارة قطاع التأمين.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[24]}},
{"key":"f057","kind":"SECTION","label":"المرفقات المطلوبة","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[26]}},
{"key":"f058","kind":"ATTACHMENT","label":"صورة عن الهوية الشخصية/جواز السفر","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"CONFIDENTIAL","meaning":null,"doubt":null,"anchor":{"label":[27],"boxes":[{"at":[27],"nth":0}]}},
{"key":"f059","kind":"ATTACHMENT","label":"صورة عن رخصة القيادة سارية المفعول","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[27],"boxes":[{"at":[27],"nth":1}]}},
{"key":"f060","kind":"ATTACHMENT","label":"صورة عن رخصة السير/الفحص الفني للمركبة","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[27],"boxes":[{"at":[27],"nth":2}]}},
{"key":"f061","kind":"ATTACHMENT","label":"تقرير كشف حالة المركبة (للتأمين الشامل عند الاقتضاء)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[27],"boxes":[{"at":[27],"nth":3}]}},
{"key":"f062","kind":"SIGNATURE","label":"توقيع مقدم الطلب","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[29,2,0],"cell":[29,2,1]}},
{"key":"f063","kind":"FIELD","label":"التاريخ","hint":null,"dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"signed.date","doubt":null,"anchor":{"label":[29,3,0],"cell":[29,3,1]}},
{"key":"f064","kind":"FIELD","label":"اسم واعتماد الوسيط","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"office.approver","doubt":null,"anchor":{"label":[29,4,0],"cell":[29,4,1]}},
{"key":"f065","kind":"SIGNATURE","label":"توقيع وختم الوسيط","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[29,5,0],"cell":[29,5,1]}}]},
{"defaultKey":"GENERAL","name":"نموذج طلب التأمين العام","purpose":"APPLICATION","operations":[],"title":"نموذج طلب التأمين العام","subtitle":"General Insurance Application Form","headerText":null,"footerText":null,"items":[{"key":"f001","kind":"FIELD","label":"رقم الطلب","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"application.number","doubt":null,"anchor":{"label":[2,2,0],"cell":[2,2,1]}},
{"key":"f002","kind":"FIELD","label":"تاريخ الطلب","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"application.date","doubt":null,"anchor":{"label":[2,3,0],"cell":[2,3,1]}},
{"key":"f003","kind":"FIELD","label":"اسم الوسيط المعتمد","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"PUBLIC","gradeFloor":null,"meaning":"office.name","doubt":null,"anchor":{"label":[2,4,0],"cell":[2,4,1]}},
{"key":"f004","kind":"FIELD","label":"رقم ترخيص الوسيط","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"PUBLIC","gradeFloor":null,"meaning":"office.licence","doubt":null,"anchor":{"label":[2,5,0],"cell":[2,5,1]}},
{"key":"f005","kind":"SECTION","label":"أولاً: بيانات مقدّم الطلب / المؤمَّن له","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[4]}},
{"key":"f006","kind":"FIELD","label":"صفة مقدم الطلب","hint":null,"dataType":"CHOICE","options":["فرد","شركة/مؤسسة"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"customer.kind","doubt":null,"anchor":{"label":[5,2,0],"boxes":[{"at":[5,2,1,1],"nth":0},{"at":[5,2,1,1],"nth":1}]}},
{"key":"f007","kind":"FIELD","label":"الاسم الرباعي / الاسم القانوني للشركة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.name","doubt":null,"anchor":{"label":[5,3,0],"cell":[5,3,1]}},
{"key":"f008","kind":"FIELD","label":"الرقم الوطني (للفرد)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":"CONFIDENTIAL","meaning":"customer.nationalNumber","doubt":null,"anchor":{"label":[5,4,0],"cell":[5,4,1]}},
{"key":"f009","kind":"FIELD","label":"رقم السجل التجاري / الرقم الضريبي (للشركة)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.registrationNumber","doubt":null,"anchor":{"label":[5,5,0],"cell":[5,5,1]}},
{"key":"f010","kind":"FIELD","label":"العنوان الكامل (المحافظة / اللواء / الحي / الشارع)","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.address","doubt":null,"anchor":{"label":[5,6,0],"cell":[5,6,1]}},
{"key":"f011","kind":"FIELD","label":"رقم الهاتف المتحرك","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.mobile","doubt":null,"anchor":{"label":[5,7,0],"cell":[5,7,1]}},
{"key":"f012","kind":"FIELD","label":"رقم الهاتف الثابت","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.landline","doubt":null,"anchor":{"label":[5,8,0],"cell":[5,8,1]}},
{"key":"f013","kind":"FIELD","label":"البريد الإلكتروني","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.email","doubt":null,"anchor":{"label":[5,9,0],"cell":[5,9,1]}},
{"key":"f014","kind":"FIELD","label":"اسم المفوّض بالتوقيع (للشركات)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.signatory","doubt":null,"anchor":{"label":[5,10,0],"cell":[5,10,1]}},
{"key":"f015","kind":"FIELD","label":"صفته/منصبه","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"customer.signatoryPosition","doubt":null,"anchor":{"label":[5,11,0],"cell":[5,11,1]}},
{"key":"f016","kind":"SECTION","label":"ثانياً: نوع التأمين العام المطلوب","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[7]}},
{"key":"f017","kind":"FIELD","label":"نوع التغطية","hint":null,"dataType":"CHOICES","options":["حريق وأخطار إضافية","سطو وسرقة","مسؤولية مدنية (عامة/مهنية)","تأمين بحري/شحن بضائع","تأمين هندسي (مقاولين/تركيب آلات)","تأمين أموال في خزائن أو أثناء النقل"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.type","doubt":null,"anchor":{"label":[8,2,0],"boxes":[{"at":[8,2,1,1],"nth":0},{"at":[8,2,1,1],"nth":1},{"at":[8,2,1,1],"nth":2},{"at":[8,3,1,1],"nth":0},{"at":[8,3,1,1],"nth":1},{"at":[8,3,1,1],"nth":2}]}},
{"key":"f018","kind":"FIELD","label":"أنواع تغطية أخرى (يرجى التحديد)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.otherTypes","doubt":null,"anchor":{"label":[8,4,0],"cell":[8,4,1]}},
{"key":"f019","kind":"SECTION","label":"ثالثاً: موضوع التأمين وموقعه","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[10]}},
{"key":"f020","kind":"FIELD","label":"وصف الممتلكات/البضاعة/النشاط المطلوب تأمينه","hint":null,"dataType":"LONG_TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"risk.description","doubt":null,"anchor":{"label":[11,2,0],"cell":[11,2,1]}},
{"key":"f021","kind":"FIELD","label":"عنوان موقع الخطر المؤمَّن عليه بالكامل","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"risk.location","doubt":null,"anchor":{"label":[11,3,0],"cell":[11,3,1]}},
{"key":"f022","kind":"FIELD","label":"مبلغ التأمين المطلوب (قيمة التغطية بالدينار الأردني)","hint":null,"dataType":"NUMBER","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.sumInsured","doubt":null,"anchor":{"label":[11,4,0],"cell":[11,4,1]}},
{"key":"f023","kind":"FIELD","label":"طريقة إنشاء المبنى","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"risk.construction","doubt":null,"anchor":{"label":[11,5,0],"cell":[11,5,1]}},
{"key":"f024","kind":"FIELD","label":"استخدام المبنى/الموقع","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"risk.use","doubt":null,"anchor":{"label":[11,6,0],"cell":[11,6,1]}},
{"key":"f025","kind":"FIELD","label":"مدة التغطية المطلوبة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.period","doubt":null,"anchor":{"label":[11,7,0],"cell":[11,7,1]}},
{"key":"f026","kind":"FIELD","label":"تاريخ بدء السريان المطلوب","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.start","doubt":null,"anchor":{"label":[11,8,0],"cell":[11,8,1]}},
{"key":"f027","kind":"SECTION","label":"رابعاً: معلومات عن المخاطر وإجراءات الوقاية","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[13]}},
{"key":"f028","kind":"FIELD","label":"هل يتوفر نظام إنذار وإطفاء حريق؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"risk.fireAlarm","doubt":null,"anchor":{"label":[14,2,0],"boxes":[{"at":[14,2,1,1],"nth":0},{"at":[14,2,1,1],"nth":1}]}},
{"key":"f029","kind":"FIELD","label":"هل يتوفر نظام حراسة/أمن؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"risk.guard","doubt":null,"anchor":{"label":[14,3,0],"boxes":[{"at":[14,3,1,1],"nth":0},{"at":[14,3,1,1],"nth":1}]}},
{"key":"f030","kind":"FIELD","label":"هل وقعت حوادث أو خسائر مماثلة خلال آخر 5 سنوات؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"risk.pastLosses","doubt":null,"anchor":{"label":[14,4,0],"boxes":[{"at":[14,4,1,1],"nth":0},{"at":[14,4,1,1],"nth":1}]}},
{"key":"f031","kind":"FIELD","label":"في حال الإجابة بنعم، يرجى بيان التفاصيل والتاريخ والقيمة","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"risk.pastLossesDetails","doubt":null,"anchor":{"label":[14,5,0],"cell":[14,5,1]}},
{"key":"f032","kind":"SECTION","label":"خامساً: السجل التأميني السابق","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[16]}},
{"key":"f033","kind":"FIELD","label":"هل سبق التأمين على نفس الخطر؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"previous.insured","doubt":null,"anchor":{"label":[17,2,0],"boxes":[{"at":[17,2,1,1],"nth":0},{"at":[17,2,1,1],"nth":1}]}},
{"key":"f034","kind":"FIELD","label":"اسم شركة التأمين السابقة","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"previous.insurer","doubt":null,"anchor":{"label":[17,3,0],"cell":[17,3,1]}},
{"key":"f035","kind":"FIELD","label":"تاريخ انتهاء الوثيقة السابقة","hint":null,"dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"previous.endedOn","doubt":null,"anchor":{"label":[17,4,0],"cell":[17,4,1]}},
{"key":"f036","kind":"FIELD","label":"هل سبق رفض التأمين أو عدم التجديد من قبل شركة تأمين؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"previous.refused","doubt":null,"anchor":{"label":[17,5,0],"boxes":[{"at":[17,5,1,1],"nth":0},{"at":[17,5,1,1],"nth":1}]}},
{"key":"f037","kind":"FIELD","label":"في حال الإجابة بنعم، يرجى بيان التفاصيل","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"previous.refusedDetails","doubt":null,"anchor":{"label":[17,6,0],"cell":[17,6,1]}},
{"key":"f038","kind":"SECTION","label":"إقرار وموافقة صريحة على جمع ومعالجة البيانات الشخصية","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[19]}},
{"key":"f039","kind":"DECLARATION","label":"وفقاً لأحكام قانون حماية البيانات الشخصية الأردني رقم (24) لسنة 2023 وتعليمات البنك المركزي الأردني الناظمة لقطاع التأمين","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[20]}},
{"key":"f040","kind":"DECLARATION","label":"١. أقرّ أنا الموقّع أدناه بأنني اطّلعت على الغرض من جمع بياناتي الشخصية الواردة في هذا الطلب، وأوافق موافقة صريحة وحرّة ومحدّدة وغير مشروطة على قيام الوسيط المذكور أعلاه وشركة التأمين المعنية بجمع ومعالجة وتخزين ومشاركة هذه البيانات مع الجهات ذات العلاقة (شركة التأمين، شركات إعادة التأمين، الجهات الرقابية والرسمية بما فيها البنك المركزي الأردني، ومقدّمو الخدمات المرتبطة بتنفيذ هذه الوثيقة)، وذلك حصراً للأغراض التالية: دراسة وتسعير طلب التأمين، إصدار وثيقة التأمين وإدارتها وتجديدها، تسوية المطالبات، الامتثال للمتطلبات القانونية والرقابية، ومنع الاحتيال والتحقق من الهوية.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[21]}},
{"key":"f041","kind":"DECLARATION","label":"٢. تسري هذه الموافقة طوال مدة سريان وثيقة التأمين، وللمدة اللاحقة التي يقتضيها القانون أو تعليمات الجهات الرقابية لأغراض الأرشفة والتقادم القانوني، بحيث لا تُحفظ البيانات لمدة تزيد عن الحاجة الفعلية لتلك الأغراض.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[22]}},
{"key":"f042","kind":"DECLARATION","label":"3. أدرك أنّ لي الحق في الاطلاع على بياناتي الشخصية والوصول إليها، وتصحيحها أو تعديلها، وسحب موافقتي في أي وقت، وطلب حذفها أو إخفائها، والاعتراض على معالجتها، ونقل نسخة عنها إلى مسؤول آخر، وذلك وفق الأحكام والاستثناءات الواردة في القانون، على أن سحب الموافقة لا يؤثر في مشروعية المعالجة التي تمّت قبل تاريخ السحب. ويمكنني ممارسة هذه الحقوق من خلال التواصل مع الوسيط على بيانات الاتصال الموضحة أعلاه.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[23]}},
{"key":"f043","kind":"DECLARATION","label":"4. أقرّ بأن جميع البيانات والمعلومات الواردة في هذا الطلب صحيحة وكاملة وحديثة على حدّ علمي، وأتحمّل كامل المسؤولية القانونية عن أي معلومات غير صحيحة أو ناقصة قد تؤثر على قرار شركة التأمين أو تُستخدم كسبب لرفض مطالبة مستقبلية، وأقرّ بأن الوسيط زوّدني بهذا النموذج ونقل بياناتي إلى شركة التأمين نيابة عني بصفته وسيطاً مرخصاً من قبل البنك المركزي الأردني/دائرة إدارة قطاع التأمين.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[24]}},
{"key":"f044","kind":"SECTION","label":"المرفقات المطلوبة","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[26]}},
{"key":"f045","kind":"ATTACHMENT","label":"صورة عن الهوية الشخصية / السجل التجاري ونسخة عن التفويض بالتوقيع (للشركات)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"CONFIDENTIAL","meaning":null,"doubt":null,"anchor":{"label":[27],"boxes":[{"at":[27],"nth":0}]}},
{"key":"f046","kind":"ATTACHMENT","label":"صور توضّح موقع/طبيعة الخطر المؤمَّن عليه","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[27],"boxes":[{"at":[27],"nth":1}]}},
{"key":"f047","kind":"ATTACHMENT","label":"تقرير تثمين أو فاتورة شراء (إن وجد)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[27],"boxes":[{"at":[27],"nth":2}]}},
{"key":"f048","kind":"ATTACHMENT","label":"وثيقة التأمين السابقة (إن وجدت)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[27],"boxes":[{"at":[27],"nth":3}]}},
{"key":"f049","kind":"SIGNATURE","label":"توقيع مقدم الطلب","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[29,2,0],"cell":[29,2,1]}},
{"key":"f050","kind":"FIELD","label":"التاريخ","hint":null,"dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"signed.date","doubt":null,"anchor":{"label":[29,3,0],"cell":[29,3,1]}},
{"key":"f051","kind":"FIELD","label":"اسم واعتماد الوسيط","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"office.approver","doubt":null,"anchor":{"label":[29,4,0],"cell":[29,4,1]}},
{"key":"f052","kind":"SIGNATURE","label":"توقيع وختم الوسيط","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[29,5,0],"cell":[29,5,1]}}]},
{"defaultKey":"HEALTH","name":"نموذج طلب التأمين الصحي","purpose":"APPLICATION","operations":[],"title":"نموذج طلب التأمين الصحي","subtitle":"Health Insurance Application Form","headerText":null,"footerText":null,"items":[{"key":"f001","kind":"FIELD","label":"رقم الطلب","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"application.number","doubt":null,"anchor":{"label":[2,2,0],"cell":[2,2,1]}},
{"key":"f002","kind":"FIELD","label":"تاريخ الطلب","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"application.date","doubt":null,"anchor":{"label":[2,3,0],"cell":[2,3,1]}},
{"key":"f003","kind":"FIELD","label":"اسم الوسيط المعتمد","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"PUBLIC","gradeFloor":null,"meaning":"office.name","doubt":null,"anchor":{"label":[2,4,0],"cell":[2,4,1]}},
{"key":"f004","kind":"FIELD","label":"رقم ترخيص الوسيط","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"PUBLIC","gradeFloor":null,"meaning":"office.licence","doubt":null,"anchor":{"label":[2,5,0],"cell":[2,5,1]}},
{"key":"f005","kind":"SECTION","label":"أولاً: بيانات مقدّم الطلب (صاحب الوثيقة الرئيسي)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[4]}},
{"key":"f006","kind":"FIELD","label":"الاسم الرباعي (كما في الهوية)","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.name","doubt":null,"anchor":{"label":[5,2,0],"cell":[5,2,1]}},
{"key":"f007","kind":"FIELD","label":"الرقم الوطني","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":"CONFIDENTIAL","meaning":"customer.nationalNumber","doubt":null,"anchor":{"label":[5,3,0],"cell":[5,3,1]}},
{"key":"f008","kind":"FIELD","label":"تاريخ الميلاد","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.birthDate","doubt":null,"anchor":{"label":[5,4,0],"cell":[5,4,1]}},
{"key":"f009","kind":"FIELD","label":"الجنسية","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.nationality","doubt":null,"anchor":{"label":[5,5,0],"cell":[5,5,1]}},
{"key":"f010","kind":"FIELD","label":"الجنس / الحالة الاجتماعية","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.genderAndMaritalStatus","doubt":null,"anchor":{"label":[5,6,0],"cell":[5,6,1]}},
{"key":"f011","kind":"FIELD","label":"العنوان الكامل (المحافظة / اللواء / الحي / الشارع)","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.address","doubt":null,"anchor":{"label":[5,7,0],"cell":[5,7,1]}},
{"key":"f012","kind":"FIELD","label":"رقم الهاتف المتحرك","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.mobile","doubt":null,"anchor":{"label":[5,8,0],"cell":[5,8,1]}},
{"key":"f013","kind":"FIELD","label":"البريد الإلكتروني","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.email","doubt":null,"anchor":{"label":[5,9,0],"cell":[5,9,1]}},
{"key":"f014","kind":"FIELD","label":"المهنة / جهة العمل","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.occupation","doubt":null,"anchor":{"label":[5,10,0],"cell":[5,10,1]}},
{"key":"f015","kind":"FIELD","label":"الطول / الوزن","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":"health.heightAndWeight","doubt":null,"anchor":{"label":[5,11,0],"cell":[5,11,1]}},
{"key":"f016","kind":"SECTION","label":"ثانياً: الأفراد المشمولين بالتغطية (أفراد الأسرة)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[7]}},
{"key":"f017","kind":"GROUP","label":"الأفراد المشمولين بالتغطية (أفراد الأسرة)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"table":{"at":[8],"firstRow":1,"rows":4}}},
{"key":"f018","kind":"FIELD","label":"الاسم","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":"f017","grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"insured.name","doubt":null,"anchor":{"label":[8,2,1],"column":0}},
{"key":"f019","kind":"FIELD","label":"الرقم الوطني","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":"f017","grade":"CONFIDENTIAL","gradeFloor":"CONFIDENTIAL","meaning":"insured.nationalNumber","doubt":null,"anchor":{"label":[8,2,2],"column":1}},
{"key":"f020","kind":"FIELD","label":"تاريخ الميلاد","hint":null,"dataType":"DATE","options":[],"required":false,"groupKey":"f017","grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"insured.birthDate","doubt":null,"anchor":{"label":[8,2,3],"column":2}},
{"key":"f021","kind":"FIELD","label":"صلة القرابة","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":"f017","grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"insured.relation","doubt":null,"anchor":{"label":[8,2,4],"column":3}},
{"key":"f022","kind":"FIELD","label":"الجنس","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":"f017","grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"insured.gender","doubt":null,"anchor":{"label":[8,2,5],"column":4}},
{"key":"f023","kind":"SECTION","label":"ثالثاً: نوع التغطية الصحية المطلوبة","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[10]}},
{"key":"f024","kind":"FIELD","label":"نوع الوثيقة","hint":null,"dataType":"CHOICE","options":["فردي","عائلي","جماعي (لجهة عمل)"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.type","doubt":null,"anchor":{"label":[11,2,0],"boxes":[{"at":[11,2,1,1],"nth":0},{"at":[11,2,1,1],"nth":1},{"at":[11,2,1,1],"nth":2}]}},
{"key":"f025","kind":"FIELD","label":"فئة/شريحة التغطية المطلوبة (VIP / الأولى / الثانية...)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.class","doubt":null,"anchor":{"label":[11,3,0],"cell":[11,3,1]}},
{"key":"f026","kind":"FIELD","label":"تغطيات إضافية مطلوبة","hint":null,"dataType":"CHOICES","options":["أسنان","نظر","ولادة وأمومة","أدوية الأمراض المزمنة","علاج خارج الأردن"],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.extras","doubt":null,"anchor":{"label":[11,4,0],"boxes":[{"at":[11,4,1,1],"nth":0},{"at":[11,4,1,1],"nth":1},{"at":[11,4,1,1],"nth":2},{"at":[11,4,1,1],"nth":3},{"at":[11,4,1,1],"nth":4}]}},
{"key":"f027","kind":"FIELD","label":"مدة التغطية المطلوبة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.period","doubt":null,"anchor":{"label":[11,5,0],"cell":[11,5,1]}},
{"key":"f028","kind":"FIELD","label":"تاريخ بدء السريان المطلوب","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.start","doubt":null,"anchor":{"label":[11,6,0],"cell":[11,6,1]}},
{"key":"f029","kind":"SECTION","label":"رابعاً: الإقرار الصحي (لمقدم الطلب ولكل فرد مشمول بالتغطية)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[13]}},
{"key":"f030","kind":"TEXT","label":"يرجى الإجابة بدقة عن الأسئلة التالية لكل فرد مشمول بالتغطية؛ في حال الإجابة بنعم يُرجى إرفاق كشف تفصيلي منفصل","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[14]}},
{"key":"f031","kind":"FIELD","label":"هل تعاني أو عانى أحد أفراد العائلة المشمولين من أمراض مزمنة (سكري، ضغط دم، قلب، ربو، أمراض كلى...)؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":"health.chronic","doubt":null,"anchor":{"label":[15,2,0],"boxes":[{"at":[15,2,1,1],"nth":0},{"at":[15,2,1,1],"nth":1}]}},
{"key":"f032","kind":"FIELD","label":"هل خضعت أو خضع أحد أفراد العائلة المشمولين لعمليات جراحية سابقة؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":"health.surgery","doubt":null,"anchor":{"label":[15,3,0],"boxes":[{"at":[15,3,1,1],"nth":0},{"at":[15,3,1,1],"nth":1}]}},
{"key":"f033","kind":"FIELD","label":"هل تتناول أو يتناول أحد أفراد العائلة المشمولين أدوية بشكل منتظم؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":"health.medication","doubt":null,"anchor":{"label":[15,4,0],"boxes":[{"at":[15,4,1,1],"nth":0},{"at":[15,4,1,1],"nth":1}]}},
{"key":"f034","kind":"FIELD","label":"هل يوجد إعاقة جسدية أو عقلية لدى أي من المشمولين بالتغطية؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":"health.disability","doubt":null,"anchor":{"label":[15,5,0],"boxes":[{"at":[15,5,1,1],"nth":0},{"at":[15,5,1,1],"nth":1}]}},
{"key":"f035","kind":"FIELD","label":"هل مقدم الطلب أو أي من المشمولين مدخّن؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":"health.smoker","doubt":null,"anchor":{"label":[15,6,0],"boxes":[{"at":[15,6,1,1],"nth":0},{"at":[15,6,1,1],"nth":1}]}},
{"key":"f036","kind":"FIELD","label":"في حال الإجابة بنعم على أي مما سبق، يرجى ذكر التفاصيل (اسم المصاب/الحالة/تاريخ التشخيص أو العملية)","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":"health.details","doubt":null,"anchor":{"label":[15,7,0],"cell":[15,7,1]}},
{"key":"f037","kind":"SECTION","label":"خامساً: السجل التأميني الصحي السابق","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[17]}},
{"key":"f038","kind":"FIELD","label":"هل يوجد تأمين صحي حالي أو سابق؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"previous.insured","doubt":null,"anchor":{"label":[18,2,0],"boxes":[{"at":[18,2,1,1],"nth":0},{"at":[18,2,1,1],"nth":1}]}},
{"key":"f039","kind":"FIELD","label":"اسم شركة التأمين السابقة","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"previous.insurer","doubt":null,"anchor":{"label":[18,3,0],"cell":[18,3,1]}},
{"key":"f040","kind":"FIELD","label":"تاريخ انتهاء/إلغاء التغطية السابقة","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"previous.endedOn","doubt":null,"anchor":{"label":[18,4,0],"cell":[18,4,1]}},
{"key":"f041","kind":"FIELD","label":"هل سبق رفض طلب تأمين صحي أو استثناء أي حالة مرضية؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":"previous.refused","doubt":null,"anchor":{"label":[18,5,0],"boxes":[{"at":[18,5,1,1],"nth":0},{"at":[18,5,1,1],"nth":1}]}},
{"key":"f042","kind":"FIELD","label":"في حال الإجابة بنعم، يرجى بيان التفاصيل","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":null,"meaning":"previous.refusedDetails","doubt":null,"anchor":{"label":[18,6,0],"cell":[18,6,1]}},
{"key":"f043","kind":"SECTION","label":"إقرار وموافقة صريحة على جمع ومعالجة البيانات الشخصية","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[20]}},
{"key":"f044","kind":"DECLARATION","label":"وفقاً لأحكام قانون حماية البيانات الشخصية الأردني رقم (24) لسنة 2023 وتعليمات البنك المركزي الأردني الناظمة لقطاع التأمين","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[21]}},
{"key":"f045","kind":"DECLARATION","label":"١. أقرّ أنا الموقّع أدناه بأنني اطّلعت على الغرض من جمع بياناتي الشخصية الواردة في هذا الطلب، وأوافق موافقة صريحة وحرّة ومحدّدة وغير مشروطة على قيام الوسيط المذكور أعلاه وشركة التأمين المعنية بجمع ومعالجة وتخزين ومشاركة هذه البيانات مع الجهات ذات العلاقة (شركة التأمين، شركات إعادة التأمين، الجهات الرقابية والرسمية بما فيها البنك المركزي الأردني، ومقدّمو الخدمات المرتبطة بتنفيذ هذه الوثيقة)، وذلك حصراً للأغراض التالية: دراسة وتسعير طلب التأمين، إصدار وثيقة التأمين وإدارتها وتجديدها، تسوية المطالبات، الامتثال للمتطلبات القانونية والرقابية، ومنع الاحتيال والتحقق من الهوية.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[22]}},
{"key":"f046","kind":"DECLARATION","label":"٢. تسري هذه الموافقة طوال مدة سريان وثيقة التأمين، وللمدة اللاحقة التي يقتضيها القانون أو تعليمات الجهات الرقابية لأغراض الأرشفة والتقادم القانوني، بحيث لا تُحفظ البيانات لمدة تزيد عن الحاجة الفعلية لتلك الأغراض.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[23]}},
{"key":"f047","kind":"DECLARATION","label":"٣. أوافق بشكل صريح ومحدّد على معالجة بياناتي الصحية والحساسة الواردة في هذا الطلب (بما في ذلك الحالة الصحية والجسدية والتاريخ المرضي والعمليات والعلاجات)، وأُخوّل الأطباء والمستشفيات والمراكز الطبية والمخابر التي عالجتني أو تعالجني بالإفصاح عن أي معلومات أو تقارير طبية تخصّني لشركة التأمين ومعيد التأمين والجهات المفوّضة منها، كلّما اقتضت الحاجة ذلك للنظر في هذا الطلب أو في أي مطالبة تأمينية حالية أو مستقبلية.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[24]}},
{"key":"f048","kind":"DECLARATION","label":"4. أدرك أنّ لي الحق في الاطلاع على بياناتي الشخصية والوصول إليها، وتصحيحها أو تعديلها، وسحب موافقتي في أي وقت، وطلب حذفها أو إخفائها، والاعتراض على معالجتها، ونقل نسخة عنها إلى مسؤول آخر، وذلك وفق الأحكام والاستثناءات الواردة في القانون، على أن سحب الموافقة لا يؤثر في مشروعية المعالجة التي تمّت قبل تاريخ السحب. ويمكنني ممارسة هذه الحقوق من خلال التواصل مع الوسيط على بيانات الاتصال الموضحة أعلاه.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[25]}},
{"key":"f049","kind":"DECLARATION","label":"5. أقرّ بأن جميع البيانات والمعلومات الواردة في هذا الطلب صحيحة وكاملة وحديثة على حدّ علمي، وأتحمّل كامل المسؤولية القانونية عن أي معلومات غير صحيحة أو ناقصة قد تؤثر على قرار شركة التأمين أو تُستخدم كسبب لرفض مطالبة مستقبلية، وأقرّ بأن الوسيط زوّدني بهذا النموذج ونقل بياناتي إلى شركة التأمين نيابة عني بصفته وسيطاً مرخصاً من قبل البنك المركزي الأردني/دائرة إدارة قطاع التأمين.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[26]}},
{"key":"f050","kind":"SECTION","label":"المرفقات المطلوبة","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[28]}},
{"key":"f051","kind":"ATTACHMENT","label":"صورة عن الهوية الشخصية لجميع المشمولين بالتغطية","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"CONFIDENTIAL","meaning":null,"doubt":null,"anchor":{"label":[29],"boxes":[{"at":[29],"nth":0}]}},
{"key":"f052","kind":"ATTACHMENT","label":"صورة عن دفتر العائلة (عند شمول أفراد الأسرة)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[29],"boxes":[{"at":[29],"nth":1}]}},
{"key":"f053","kind":"ATTACHMENT","label":"تقارير طبية سابقة أو نتائج فحوصات (إن وجدت)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":null,"doubt":null,"anchor":{"label":[29],"boxes":[{"at":[29],"nth":2}]}},
{"key":"f054","kind":"ATTACHMENT","label":"نموذج إقرار صحي إضافي موقّع من الطبيب (عند الطلب)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":null,"doubt":null,"anchor":{"label":[29],"boxes":[{"at":[29],"nth":3}]}},
{"key":"f055","kind":"SIGNATURE","label":"توقيع مقدم الطلب","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[31,2,0],"cell":[31,2,1]}},
{"key":"f056","kind":"FIELD","label":"التاريخ","hint":null,"dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"signed.date","doubt":null,"anchor":{"label":[31,3,0],"cell":[31,3,1]}},
{"key":"f057","kind":"FIELD","label":"اسم واعتماد الوسيط","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"office.approver","doubt":null,"anchor":{"label":[31,4,0],"cell":[31,4,1]}},
{"key":"f058","kind":"SIGNATURE","label":"توقيع وختم الوسيط","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[31,5,0],"cell":[31,5,1]}}]},
{"defaultKey":"LIFE","name":"نموذج طلب تأمين الحياة","purpose":"APPLICATION","operations":[],"title":"نموذج طلب تأمين الحياة","subtitle":"Life Insurance Application Form","headerText":null,"footerText":null,"items":[{"key":"f001","kind":"FIELD","label":"رقم الطلب","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"application.number","doubt":null,"anchor":{"label":[2,2,0],"cell":[2,2,1]}},
{"key":"f002","kind":"FIELD","label":"تاريخ الطلب","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"application.date","doubt":null,"anchor":{"label":[2,3,0],"cell":[2,3,1]}},
{"key":"f003","kind":"FIELD","label":"اسم الوسيط المعتمد","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"PUBLIC","gradeFloor":null,"meaning":"office.name","doubt":null,"anchor":{"label":[2,4,0],"cell":[2,4,1]}},
{"key":"f004","kind":"FIELD","label":"رقم ترخيص الوسيط","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"PUBLIC","gradeFloor":null,"meaning":"office.licence","doubt":null,"anchor":{"label":[2,5,0],"cell":[2,5,1]}},
{"key":"f005","kind":"SECTION","label":"أولاً: بيانات مقدّم الطلب (المؤمَّن عليه)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[4]}},
{"key":"f006","kind":"FIELD","label":"الاسم الرباعي (كما في الهوية)","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.name","doubt":null,"anchor":{"label":[5,2,0],"cell":[5,2,1]}},
{"key":"f007","kind":"FIELD","label":"الرقم الوطني","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":"CONFIDENTIAL","meaning":"customer.nationalNumber","doubt":null,"anchor":{"label":[5,3,0],"cell":[5,3,1]}},
{"key":"f008","kind":"FIELD","label":"تاريخ الميلاد","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.birthDate","doubt":null,"anchor":{"label":[5,4,0],"cell":[5,4,1]}},
{"key":"f009","kind":"FIELD","label":"الجنسية","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.nationality","doubt":null,"anchor":{"label":[5,5,0],"cell":[5,5,1]}},
{"key":"f010","kind":"FIELD","label":"الجنس / الحالة الاجتماعية","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.genderAndMaritalStatus","doubt":null,"anchor":{"label":[5,6,0],"cell":[5,6,1]}},
{"key":"f011","kind":"FIELD","label":"العنوان الكامل (المحافظة / اللواء / الحي / الشارع)","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.address","doubt":null,"anchor":{"label":[5,7,0],"cell":[5,7,1]}},
{"key":"f012","kind":"FIELD","label":"رقم الهاتف المتحرك","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.mobile","doubt":null,"anchor":{"label":[5,8,0],"cell":[5,8,1]}},
{"key":"f013","kind":"FIELD","label":"البريد الإلكتروني","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.email","doubt":null,"anchor":{"label":[5,9,0],"cell":[5,9,1]}},
{"key":"f014","kind":"FIELD","label":"المهنة / جهة العمل","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.occupation","doubt":null,"anchor":{"label":[5,10,0],"cell":[5,10,1]}},
{"key":"f015","kind":"FIELD","label":"طبيعة العمل (مكتبي/ميداني/خطر)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"customer.natureOfWork","doubt":null,"anchor":{"label":[5,11,0],"cell":[5,11,1]}},
{"key":"f016","kind":"FIELD","label":"الدخل الشهري التقريبي (بالدينار الأردني)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":null,"meaning":"customer.income","doubt":null,"anchor":{"label":[5,12,0],"cell":[5,12,1]}},
{"key":"f017","kind":"SECTION","label":"ثانياً: بيانات المستفيدين من مبلغ التأمين","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[7]}},
{"key":"f018","kind":"GROUP","label":"بيانات المستفيدين من مبلغ التأمين","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"table":{"at":[8],"firstRow":1,"rows":4}}},
{"key":"f019","kind":"FIELD","label":"الاسم","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":"f018","grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"beneficiary.name","doubt":null,"anchor":{"label":[8,2,1],"column":0}},
{"key":"f020","kind":"FIELD","label":"الرقم الوطني","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":"f018","grade":"CONFIDENTIAL","gradeFloor":"CONFIDENTIAL","meaning":"beneficiary.nationalNumber","doubt":null,"anchor":{"label":[8,2,2],"column":1}},
{"key":"f021","kind":"FIELD","label":"صلة القرابة","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":"f018","grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"beneficiary.relation","doubt":null,"anchor":{"label":[8,2,3],"column":2}},
{"key":"f022","kind":"FIELD","label":"تاريخ الميلاد","hint":null,"dataType":"DATE","options":[],"required":false,"groupKey":"f018","grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"beneficiary.birthDate","doubt":null,"anchor":{"label":[8,2,4],"column":3}},
{"key":"f023","kind":"FIELD","label":"نسبة الاستحقاق %","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":"f018","grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"beneficiary.share","doubt":null,"anchor":{"label":[8,2,5],"column":4}},
{"key":"f024","kind":"SECTION","label":"ثالثاً: تفاصيل التغطية التأمينية المطلوبة","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[10]}},
{"key":"f025","kind":"FIELD","label":"نوع الوثيقة","hint":null,"dataType":"CHOICE","options":["تأمين مؤقت (Term)","تأمين مدى الحياة","تأمين ادخاري/تعليمي","تأمين مرتبط بوحدات استثمارية"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.type","doubt":null,"anchor":{"label":[11,2,0],"boxes":[{"at":[11,2,1,1],"nth":0},{"at":[11,2,1,1],"nth":1},{"at":[11,2,1,1],"nth":2},{"at":[11,2,1,1],"nth":3}]}},
{"key":"f026","kind":"FIELD","label":"مبلغ التأمين (رأس المال) المطلوب بالدينار الأردني","hint":null,"dataType":"NUMBER","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.sumInsured","doubt":null,"anchor":{"label":[11,3,0],"cell":[11,3,1]}},
{"key":"f027","kind":"FIELD","label":"مدة الوثيقة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.period","doubt":null,"anchor":{"label":[11,4,0],"cell":[11,4,1]}},
{"key":"f028","kind":"FIELD","label":"طريقة سداد الأقساط (شهري/ربع سنوي/سنوي)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.paymentFrequency","doubt":null,"anchor":{"label":[11,5,0],"cell":[11,5,1]}},
{"key":"f029","kind":"FIELD","label":"قيمة القسط المتوقع","hint":null,"dataType":"NUMBER","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.expectedPremium","doubt":null,"anchor":{"label":[11,6,0],"cell":[11,6,1]}},
{"key":"f030","kind":"FIELD","label":"تاريخ بدء السريان المطلوب","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"cover.start","doubt":null,"anchor":{"label":[11,7,0],"cell":[11,7,1]}},
{"key":"f031","kind":"SECTION","label":"رابعاً: الإقرار الصحي والطبي","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[13]}},
{"key":"f032","kind":"FIELD","label":"الطول (سم)","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":"health.height","doubt":null,"anchor":{"label":[14,2,0],"cell":[14,2,1]}},
{"key":"f033","kind":"FIELD","label":"الوزن (كغم)","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":"health.weight","doubt":null,"anchor":{"label":[14,3,0],"cell":[14,3,1]}},
{"key":"f034","kind":"FIELD","label":"هل تعاني من أمراض مزمنة (سكري، ضغط دم، قلب، أمراض كلى/كبد، سرطان...)؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":"health.chronic","doubt":null,"anchor":{"label":[14,4,0],"boxes":[{"at":[14,4,1,1],"nth":0},{"at":[14,4,1,1],"nth":1}]}},
{"key":"f035","kind":"FIELD","label":"هل خضعت لعمليات جراحية أو دخلت المستشفى خلال آخر 5 سنوات؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":"health.surgery","doubt":null,"anchor":{"label":[14,5,0],"boxes":[{"at":[14,5,1,1],"nth":0},{"at":[14,5,1,1],"nth":1}]}},
{"key":"f036","kind":"FIELD","label":"هل تدخّن أو تتعاطى الكحول؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":"health.smoker","doubt":null,"anchor":{"label":[14,6,0],"boxes":[{"at":[14,6,1,1],"nth":0},{"at":[14,6,1,1],"nth":1}]}},
{"key":"f037","kind":"FIELD","label":"هل يوجد تاريخ عائلي لأمراض وراثية (قلب، سكري، سرطان) لدى الوالدين أو الأشقاء؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":"health.familyHistory","doubt":null,"anchor":{"label":[14,7,0],"boxes":[{"at":[14,7,1,1],"nth":0},{"at":[14,7,1,1],"nth":1}]}},
{"key":"f038","kind":"FIELD","label":"هل لديك وثائق تأمين على الحياة سارية المفعول حالياً لدى شركات أخرى؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":"previous.otherLifePolicies","doubt":null,"anchor":{"label":[14,8,0],"boxes":[{"at":[14,8,1,1],"nth":0},{"at":[14,8,1,1],"nth":1}]}},
{"key":"f039","kind":"FIELD","label":"في حال الإجابة بنعم على أي مما سبق، يرجى ذكر التفاصيل","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":"health.details","doubt":null,"anchor":{"label":[14,9,0],"cell":[14,9,1]}},
{"key":"f040","kind":"SECTION","label":"خامساً: بيانات مالية (لأغراض الامتثال ومكافحة غسل الأموال وتمويل الإرهاب)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[16]}},
{"key":"f041","kind":"FIELD","label":"مصدر الأموال المستخدمة لسداد الأقساط","hint":null,"dataType":"CHOICES","options":["راتب/دخل عمل","أعمال تجارية/استثمارات","ميراث/هبة","أخرى"],"required":true,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":null,"meaning":"customer.sourceOfFunds","doubt":null,"anchor":{"label":[17,2,0],"boxes":[{"at":[17,2,1,1],"nth":0},{"at":[17,2,1,1],"nth":1},{"at":[17,2,1,1],"nth":2},{"at":[17,2,1,1],"nth":3}]}},
{"key":"f042","kind":"FIELD","label":"هل مقدم الطلب أو أحد المستفيدين من الأشخاص المعرّضين سياسياً (PEP) أو أحد أقاربهم؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.pep","doubt":null,"anchor":{"label":[17,3,0],"boxes":[{"at":[17,3,1,1],"nth":0},{"at":[17,3,1,1],"nth":1}]}},
{"key":"f043","kind":"FIELD","label":"في حال الإجابة بنعم، يرجى بيان التفاصيل (المنصب/الجهة)","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"customer.pepDetails","doubt":null,"anchor":{"label":[17,4,0],"cell":[17,4,1]}},
{"key":"f044","kind":"SECTION","label":"إقرار وموافقة صريحة على جمع ومعالجة البيانات الشخصية","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[19]}},
{"key":"f045","kind":"DECLARATION","label":"وفقاً لأحكام قانون حماية البيانات الشخصية الأردني رقم (24) لسنة 2023 وتعليمات البنك المركزي الأردني الناظمة لقطاع التأمين","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[20]}},
{"key":"f046","kind":"DECLARATION","label":"١. أقرّ أنا الموقّع أدناه بأنني اطّلعت على الغرض من جمع بياناتي الشخصية الواردة في هذا الطلب، وأوافق موافقة صريحة وحرّة ومحدّدة وغير مشروطة على قيام الوسيط المذكور أعلاه وشركة التأمين المعنية بجمع ومعالجة وتخزين ومشاركة هذه البيانات مع الجهات ذات العلاقة (شركة التأمين، شركات إعادة التأمين، الجهات الرقابية والرسمية بما فيها البنك المركزي الأردني، ومقدّمو الخدمات المرتبطة بتنفيذ هذه الوثيقة)، وذلك حصراً للأغراض التالية: دراسة وتسعير طلب التأمين، إصدار وثيقة التأمين وإدارتها وتجديدها، تسوية المطالبات، الامتثال للمتطلبات القانونية والرقابية، ومنع الاحتيال والتحقق من الهوية.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[21]}},
{"key":"f047","kind":"DECLARATION","label":"٢. تسري هذه الموافقة طوال مدة سريان وثيقة التأمين، وللمدة اللاحقة التي يقتضيها القانون أو تعليمات الجهات الرقابية لأغراض الأرشفة والتقادم القانوني، بحيث لا تُحفظ البيانات لمدة تزيد عن الحاجة الفعلية لتلك الأغراض.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[22]}},
{"key":"f048","kind":"DECLARATION","label":"٣. أوافق بشكل صريح ومحدّد على معالجة بياناتي الصحية والحساسة الواردة في هذا الطلب (بما في ذلك الحالة الصحية والجسدية والتاريخ المرضي والعمليات والعلاجات)، وأُخوّل الأطباء والمستشفيات والمراكز الطبية والمخابر التي عالجتني أو تعالجني بالإفصاح عن أي معلومات أو تقارير طبية تخصّني لشركة التأمين ومعيد التأمين والجهات المفوّضة منها، كلّما اقتضت الحاجة ذلك للنظر في هذا الطلب أو في أي مطالبة تأمينية حالية أو مستقبلية.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[23]}},
{"key":"f049","kind":"DECLARATION","label":"٤. لأغراض الامتثال لتعليمات مكافحة غسل الأموال وتمويل الإرهاب الصادرة عن البنك المركزي الأردني، أقرّ بصحة البيانات المالية ومصدر الأموال/الدخل الواردة في هذا الطلب، وأوافق على قيام الوسيط وشركة التأمين بالتحقق من هذه البيانات ومشاركتها مع الجهات الرقابية المختصة عند الطلب.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[24]}},
{"key":"f050","kind":"DECLARATION","label":"5. أدرك أنّ لي الحق في الاطلاع على بياناتي الشخصية والوصول إليها، وتصحيحها أو تعديلها، وسحب موافقتي في أي وقت، وطلب حذفها أو إخفائها، والاعتراض على معالجتها، ونقل نسخة عنها إلى مسؤول آخر، وذلك وفق الأحكام والاستثناءات الواردة في القانون، على أن سحب الموافقة لا يؤثر في مشروعية المعالجة التي تمّت قبل تاريخ السحب. ويمكنني ممارسة هذه الحقوق من خلال التواصل مع الوسيط على بيانات الاتصال الموضحة أعلاه.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[25]}},
{"key":"f051","kind":"DECLARATION","label":"6. أقرّ بأن جميع البيانات والمعلومات الواردة في هذا الطلب صحيحة وكاملة وحديثة على حدّ علمي، وأتحمّل كامل المسؤولية القانونية عن أي معلومات غير صحيحة أو ناقصة قد تؤثر على قرار شركة التأمين أو تُستخدم كسبب لرفض مطالبة مستقبلية، وأقرّ بأن الوسيط زوّدني بهذا النموذج ونقل بياناتي إلى شركة التأمين نيابة عني بصفته وسيطاً مرخصاً من قبل البنك المركزي الأردني/دائرة إدارة قطاع التأمين.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[26]}},
{"key":"f052","kind":"SECTION","label":"المرفقات المطلوبة","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[28]}},
{"key":"f053","kind":"ATTACHMENT","label":"صورة عن الهوية الشخصية/جواز السفر لمقدم الطلب وللمستفيدين","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"CONFIDENTIAL","meaning":null,"doubt":null,"anchor":{"label":[29],"boxes":[{"at":[29],"nth":0}]}},
{"key":"f054","kind":"ATTACHMENT","label":"ما يثبت صلة القرابة بالمستفيدين (دفتر عائلة عند الاقتضاء)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[29],"boxes":[{"at":[29],"nth":1}]}},
{"key":"f055","kind":"ATTACHMENT","label":"ما يثبت الدخل/مصدر الأموال (كشف راتب أو ما يماثله)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[29],"boxes":[{"at":[29],"nth":2}]}},
{"key":"f056","kind":"ATTACHMENT","label":"تقارير طبية أو نتائج فحوصات سابقة (إن وجدت)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"HIGHLY_CONFIDENTIAL","gradeFloor":"HIGHLY_CONFIDENTIAL","meaning":null,"doubt":null,"anchor":{"label":[29],"boxes":[{"at":[29],"nth":3}]}},
{"key":"f057","kind":"SIGNATURE","label":"توقيع مقدم الطلب","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[31,2,0],"cell":[31,2,1]}},
{"key":"f058","kind":"FIELD","label":"التاريخ","hint":null,"dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"signed.date","doubt":null,"anchor":{"label":[31,3,0],"cell":[31,3,1]}},
{"key":"f059","kind":"FIELD","label":"اسم واعتماد الوسيط","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"office.approver","doubt":null,"anchor":{"label":[31,4,0],"cell":[31,4,1]}},
{"key":"f060","kind":"SIGNATURE","label":"توقيع وختم الوسيط","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[31,5,0],"cell":[31,5,1]}}]},
{"defaultKey":"PRIV-FRM-01","name":"نموذج طلب الاطلاع على البيانات","purpose":"OPERATION","operations":["ACCESS_REQUEST"],"title":"نموذج طلب الاطلاع على البيانات","subtitle":"يُعبَّأ هذا النموذج من قبل الموظف المستلِم لطلب اطلاع صاحب بيانات على بياناته الشخصية المحفوظة لدى الشركة، ويُحال فوراً لمسؤول حماية البيانات.","headerText":"حزمة أدوات الامتثال للخصوصية — الحزمة 4 (النماذج)","footerText":"تصنيف الوثيقة: داخلي – سري","items":[{"key":"f001","kind":"SECTION","label":"أولاً: بيانات مقدّم الطلب","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[3]}},
{"key":"f002","kind":"FIELD","label":"الاسم الكامل","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.name","doubt":null,"anchor":{"label":[4,2,2],"cell":[4,2,3]}},
{"key":"f003","kind":"FIELD","label":"رقم الهوية الوطنية","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":"CONFIDENTIAL","meaning":"subject.nationalNumber","doubt":null,"anchor":{"label":[4,3,2],"cell":[4,3,3]}},
{"key":"f004","kind":"FIELD","label":"رقم الوثيقة / العميل (إن وجد)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"subject.policyOrNumber","doubt":null,"anchor":{"label":[4,3,4],"cell":[4,3,5]}},
{"key":"f005","kind":"FIELD","label":"رقم الهاتف","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.phone","doubt":null,"anchor":{"label":[4,4,2],"cell":[4,4,3]}},
{"key":"f006","kind":"FIELD","label":"البريد الإلكتروني","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.email","doubt":null,"anchor":{"label":[4,4,4],"cell":[4,4,5]}},
{"key":"f007","kind":"FIELD","label":"صفة مقدّم الطلب","hint":null,"dataType":"CHOICE","options":["عميل حالي","عميل سابق","موظف حالي","موظف سابق","أخرى (يُذكر أدناه)"],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"request.capacity","doubt":null,"anchor":{"label":[5],"boxes":[{"at":[6],"nth":0},{"at":[6],"nth":1},{"at":[6],"nth":2},{"at":[6],"nth":3},{"at":[6],"nth":4}]}},
{"key":"f008","kind":"FIELD","label":"في حال \"أخرى\", يُرجى التوضيح","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"request.capacityOther","doubt":null,"anchor":{"label":[7,2,2],"cell":[7,2,3]}},
{"key":"f009","kind":"SECTION","label":"ثانياً: تفاصيل الطلب","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[8]}},
{"key":"f010","kind":"FIELD","label":"وصف البيانات المطلوب الاطلاع عليها","hint":null,"dataType":"LONG_TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"request.text","doubt":null,"anchor":{"label":[9,2,2],"cell":[9,2,3]}},
{"key":"f011","kind":"FIELD","label":"الفترة الزمنية المعنية (إن وُجدت)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"request.period","doubt":null,"anchor":{"label":[9,3,2],"cell":[9,3,3]}},
{"key":"f012","kind":"SECTION","label":"ثالثاً: التحقق من الهوية (يُعبَّأ من قبل الموظف)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[10]}},
{"key":"f013","kind":"FIELD","label":"وسيلة التحقق المستخدمة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"request.verificationMeans","doubt":null,"anchor":{"label":[11,2,2],"cell":[11,2,3]}},
{"key":"f014","kind":"FIELD","label":"تاريخ التحقق","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"request.verifiedOn","doubt":null,"anchor":{"label":[11,2,4],"cell":[11,2,5]}},
{"key":"f015","kind":"FIELD","label":"اسم الموظف المتحقق","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"request.verifiedBy","doubt":null,"anchor":{"label":[11,3,2],"cell":[11,3,3]}},
{"key":"f016","kind":"SECTION","label":"رابعاً: قرار الشركة والتنفيذ (يُعبَّأ من قبل مسؤول حماية البيانات)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[12]}},
{"key":"f017","kind":"FIELD","label":"قرار الشركة والتنفيذ (يُعبَّأ من قبل مسؤول حماية البيانات)","hint":null,"dataType":"CHOICE","options":["مُنفَّذ بالكامل","مُنفَّذ جزئياً","مرفوض"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"request.decision","doubt":null,"anchor":{"label":[13],"boxes":[{"at":[13],"nth":0},{"at":[13],"nth":1},{"at":[13],"nth":2}]}},
{"key":"f018","kind":"FIELD","label":"في حال التنفيذ الجزئي أو الرفض — السبب","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"request.decisionReason","doubt":null,"anchor":{"label":[14,2,2],"cell":[14,2,3]}},
{"key":"f019","kind":"FIELD","label":"تاريخ الرد على مقدّم الطلب","hint":null,"dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"request.answeredOn","doubt":null,"anchor":{"label":[14,3,2],"cell":[14,3,3]}},
{"key":"f020","kind":"FIELD","label":"هل تم التمديد؟ (نعم/لا وتاريخه)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"request.extension","doubt":null,"anchor":{"label":[14,3,4],"cell":[14,3,5]}},
{"key":"f021","kind":"SECTION","label":"التوقيعات","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[15]}},
{"key":"f022","kind":"TEXT","label":"مسؤول حماية البيانات — مقدّم الطلب (عند الاستلام الشخصي، اختياري)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[16,2,1]}},
{"key":"f023","kind":"FIELD","label":"الاسم","hint":"مسؤول حماية البيانات","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"officer.name","doubt":null,"anchor":{"label":[16,3,2,1],"blank":{"at":[16,3,2,1],"nth":0}}},
{"key":"f024","kind":"SIGNATURE","label":"التوقيع","hint":"مسؤول حماية البيانات","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[16,3,2,1],"blank":{"at":[16,3,2,1],"nth":1}}},
{"key":"f025","kind":"FIELD","label":"التاريخ","hint":"مسؤول حماية البيانات","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"officer.date","doubt":null,"anchor":{"label":[16,3,2,1],"blank":{"at":[16,3,2,1],"nth":2}}},
{"key":"f026","kind":"FIELD","label":"الاسم","hint":"مقدّم الطلب (عند الاستلام الشخصي، اختياري)","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.signer.name","doubt":null,"anchor":{"label":[16,3,3,1],"blank":{"at":[16,3,3,1],"nth":0}}},
{"key":"f027","kind":"SIGNATURE","label":"التوقيع","hint":"مقدّم الطلب (عند الاستلام الشخصي، اختياري)","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[16,3,3,1],"blank":{"at":[16,3,3,1],"nth":1}}},
{"key":"f028","kind":"FIELD","label":"التاريخ","hint":"مقدّم الطلب (عند الاستلام الشخصي، اختياري)","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"subject.signer.date","doubt":null,"anchor":{"label":[16,3,3,1],"blank":{"at":[16,3,3,1],"nth":2}}},
{"key":"f029","kind":"TEXT","label":"مرجع الإجراء ذي العلاقة: إجراء طلبات أصحاب البيانات (PRIV-SOP-05)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[17]}}]},
{"defaultKey":"PRIV-FRM-02","name":"نموذج طلب تصحيح البيانات","purpose":"OPERATION","operations":["CORRECTION_REQUEST"],"title":"نموذج طلب تصحيح البيانات","subtitle":"يُعبَّأ هذا النموذج من قبل الموظف المستلِم لطلب صاحب بيانات بتصحيح أو تحديث بياناته الشخصية المحفوظة لدى الشركة.","headerText":"حزمة أدوات الامتثال للخصوصية — الحزمة 4 (النماذج)","footerText":"تصنيف الوثيقة: داخلي – سري","items":[{"key":"f001","kind":"SECTION","label":"أولاً: بيانات مقدّم الطلب","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[3]}},
{"key":"f002","kind":"FIELD","label":"الاسم الكامل","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.name","doubt":null,"anchor":{"label":[4,2,2],"cell":[4,2,3]}},
{"key":"f003","kind":"FIELD","label":"رقم الهوية الوطنية","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":"CONFIDENTIAL","meaning":"subject.nationalNumber","doubt":null,"anchor":{"label":[4,3,2],"cell":[4,3,3]}},
{"key":"f004","kind":"FIELD","label":"رقم الوثيقة / العميل (إن وجد)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"subject.policyOrNumber","doubt":null,"anchor":{"label":[4,3,4],"cell":[4,3,5]}},
{"key":"f005","kind":"FIELD","label":"رقم الهاتف","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.phone","doubt":null,"anchor":{"label":[4,4,2],"cell":[4,4,3]}},
{"key":"f006","kind":"FIELD","label":"البريد الإلكتروني","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.email","doubt":null,"anchor":{"label":[4,4,4],"cell":[4,4,5]}},
{"key":"f007","kind":"SECTION","label":"ثانياً: تفاصيل التصحيح المطلوب","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[5]}},
{"key":"f008","kind":"FIELD","label":"الحقل / البيانات المطلوب تصحيحها","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"correction.field","doubt":null,"anchor":{"label":[6,2,2],"cell":[6,2,3]}},
{"key":"f009","kind":"FIELD","label":"القيمة الحالية (غير الصحيحة)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"correction.before","doubt":null,"anchor":{"label":[6,3,2],"cell":[6,3,3]}},
{"key":"f010","kind":"FIELD","label":"القيمة الصحيحة المطلوب تحديثها إليها","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"correction.after","doubt":null,"anchor":{"label":[6,4,2],"cell":[6,4,3]}},
{"key":"f011","kind":"FIELD","label":"سبب طلب التصحيح (اختياري)","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"correction.reason","doubt":null,"anchor":{"label":[6,5,2],"cell":[6,5,3]}},
{"key":"f012","kind":"SECTION","label":"ثالثاً: التحقق من الهوية (يُعبَّأ من قبل الموظف)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[7]}},
{"key":"f013","kind":"FIELD","label":"وسيلة التحقق المستخدمة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"request.verificationMeans","doubt":null,"anchor":{"label":[8,2,2],"cell":[8,2,3]}},
{"key":"f014","kind":"FIELD","label":"تاريخ التحقق","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"request.verifiedOn","doubt":null,"anchor":{"label":[8,2,4],"cell":[8,2,5]}},
{"key":"f015","kind":"FIELD","label":"اسم الموظف المتحقق","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"request.verifiedBy","doubt":null,"anchor":{"label":[8,3,2],"cell":[8,3,3]}},
{"key":"f016","kind":"SECTION","label":"رابعاً: التنفيذ (يُعبَّأ من قبل مسؤول حماية البيانات)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[9]}},
{"key":"f017","kind":"FIELD","label":"الأنظمة التي جرى تحديثها","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"correction.systems","doubt":null,"anchor":{"label":[10,2,2],"cell":[10,2,3]}},
{"key":"f018","kind":"FIELD","label":"تاريخ التنفيذ","hint":null,"dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"correction.doneOn","doubt":null,"anchor":{"label":[10,3,2],"cell":[10,3,3]}},
{"key":"f019","kind":"FIELD","label":"تاريخ الرد على مقدّم الطلب","hint":null,"dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"request.answeredOn","doubt":null,"anchor":{"label":[10,3,4],"cell":[10,3,5]}},
{"key":"f020","kind":"SECTION","label":"التوقيعات","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[11]}},
{"key":"f021","kind":"TEXT","label":"مسؤول حماية البيانات — الموظف المنفِّذ للتصحيح","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[12,2,1]}},
{"key":"f022","kind":"FIELD","label":"الاسم","hint":"مسؤول حماية البيانات","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"officer.name","doubt":null,"anchor":{"label":[12,3,2,1],"blank":{"at":[12,3,2,1],"nth":0}}},
{"key":"f023","kind":"SIGNATURE","label":"التوقيع","hint":"مسؤول حماية البيانات","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[12,3,2,1],"blank":{"at":[12,3,2,1],"nth":1}}},
{"key":"f024","kind":"FIELD","label":"التاريخ","hint":"مسؤول حماية البيانات","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"officer.date","doubt":null,"anchor":{"label":[12,3,2,1],"blank":{"at":[12,3,2,1],"nth":2}}},
{"key":"f025","kind":"FIELD","label":"الاسم","hint":"الموظف المنفِّذ للتصحيح","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"executor.name","doubt":null,"anchor":{"label":[12,3,3,1],"blank":{"at":[12,3,3,1],"nth":0}}},
{"key":"f026","kind":"SIGNATURE","label":"التوقيع","hint":"الموظف المنفِّذ للتصحيح","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[12,3,3,1],"blank":{"at":[12,3,3,1],"nth":1}}},
{"key":"f027","kind":"FIELD","label":"التاريخ","hint":"الموظف المنفِّذ للتصحيح","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"executor.date","doubt":null,"anchor":{"label":[12,3,3,1],"blank":{"at":[12,3,3,1],"nth":2}}},
{"key":"f028","kind":"TEXT","label":"مرجع الإجراء ذي العلاقة: إجراء طلبات أصحاب البيانات (PRIV-SOP-05)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[13]}}]},
{"defaultKey":"PRIV-FRM-03","name":"نموذج طلب حذف البيانات","purpose":"OPERATION","operations":["ERASURE_REQUEST"],"title":"نموذج طلب حذف البيانات","subtitle":"يُعبَّأ هذا النموذج من قبل الموظف المستلِم لطلب صاحب بيانات بحذف بياناته الشخصية المحفوظة لدى الشركة.","headerText":"حزمة أدوات الامتثال للخصوصية — الحزمة 4 (النماذج)","footerText":"تصنيف الوثيقة: داخلي – سري","items":[{"key":"f001","kind":"SECTION","label":"أولاً: بيانات مقدّم الطلب","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[3]}},
{"key":"f002","kind":"FIELD","label":"الاسم الكامل","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.name","doubt":null,"anchor":{"label":[4,2,2],"cell":[4,2,3]}},
{"key":"f003","kind":"FIELD","label":"رقم الهوية الوطنية","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":"CONFIDENTIAL","meaning":"subject.nationalNumber","doubt":null,"anchor":{"label":[4,3,2],"cell":[4,3,3]}},
{"key":"f004","kind":"FIELD","label":"رقم الوثيقة / العميل (إن وجد)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"subject.policyOrNumber","doubt":null,"anchor":{"label":[4,3,4],"cell":[4,3,5]}},
{"key":"f005","kind":"FIELD","label":"رقم الهاتف","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.phone","doubt":null,"anchor":{"label":[4,4,2],"cell":[4,4,3]}},
{"key":"f006","kind":"FIELD","label":"البريد الإلكتروني","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.email","doubt":null,"anchor":{"label":[4,4,4],"cell":[4,4,5]}},
{"key":"f007","kind":"SECTION","label":"ثانياً: نطاق طلب الحذف","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[5]}},
{"key":"f008","kind":"FIELD","label":"نطاق طلب الحذف","hint":null,"dataType":"CHOICE","options":["حذف كامل لجميع البيانات","حذف جزئي (يُحدَّد أدناه)"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"erasure.scope","doubt":null,"anchor":{"label":[6],"boxes":[{"at":[6],"nth":0},{"at":[6],"nth":1}]}},
{"key":"f009","kind":"FIELD","label":"في حال الحذف الجزئي — يُحدَّد نطاق البيانات","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"erasure.scopeDetails","doubt":null,"anchor":{"label":[7,2,2],"cell":[7,2,3]}},
{"key":"f010","kind":"SECTION","label":"ثالثاً: التحقق من الهوية (يُعبَّأ من قبل الموظف)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[8]}},
{"key":"f011","kind":"FIELD","label":"وسيلة التحقق المستخدمة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"request.verificationMeans","doubt":null,"anchor":{"label":[9,2,2],"cell":[9,2,3]}},
{"key":"f012","kind":"FIELD","label":"تاريخ التحقق","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"request.verifiedOn","doubt":null,"anchor":{"label":[9,2,4],"cell":[9,2,5]}},
{"key":"f013","kind":"FIELD","label":"اسم الموظف المتحقق","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"request.verifiedBy","doubt":null,"anchor":{"label":[9,3,2],"cell":[9,3,3]}},
{"key":"f014","kind":"SECTION","label":"رابعاً: فحص جدول الاحتفاظ (يُعبَّأ من قبل مسؤول حماية البيانات)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[10]}},
{"key":"f015","kind":"FIELD","label":"فحص جدول الاحتفاظ (يُعبَّأ من قبل مسؤول حماية البيانات)","hint":null,"dataType":"CHOICE","options":["لا توجد فترة احتفاظ قانونية سارية — يمكن التنفيذ فوراً","توجد فترة احتفاظ قانونية سارية (تُفصَّل أدناه)"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"erasure.retentionCheck","doubt":null,"anchor":{"label":[11],"boxes":[{"at":[11],"nth":0},{"at":[11],"nth":1}]}},
{"key":"f016","kind":"FIELD","label":"تفاصيل فترة الاحتفاظ السارية وأساسها القانوني (إن وُجدت)","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"erasure.retentionDetails","doubt":null,"anchor":{"label":[12,2,2],"cell":[12,2,3]}},
{"key":"f017","kind":"SECTION","label":"خامساً: قرار الشركة والتنفيذ","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[13]}},
{"key":"f018","kind":"FIELD","label":"قرار الشركة والتنفيذ","hint":null,"dataType":"CHOICE","options":["تنفيذ الحذف بالكامل","تنفيذ جزئي فوري + تأجيل الباقي","تأجيل كامل لحين انتهاء فترة الاحتفاظ"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"erasure.decision","doubt":null,"anchor":{"label":[14],"boxes":[{"at":[14],"nth":0},{"at":[14],"nth":1},{"at":[14],"nth":2}]}},
{"key":"f019","kind":"FIELD","label":"تاريخ التنفيذ (الفوري إن وُجد)","hint":null,"dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"erasure.doneOn","doubt":null,"anchor":{"label":[15,2,2],"cell":[15,2,3]}},
{"key":"f020","kind":"FIELD","label":"تاريخ الاستحقاق للجزء المؤجَّل (إن وُجد)","hint":null,"dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"erasure.deferredUntil","doubt":null,"anchor":{"label":[15,2,4],"cell":[15,2,5]}},
{"key":"f021","kind":"FIELD","label":"تاريخ الرد على مقدّم الطلب","hint":null,"dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"request.answeredOn","doubt":null,"anchor":{"label":[15,3,2],"cell":[15,3,3]}},
{"key":"f022","kind":"SECTION","label":"التوقيعات","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[16]}},
{"key":"f023","kind":"TEXT","label":"مسؤول حماية البيانات — الموظف المنفِّذ للحذف","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[17,2,1]}},
{"key":"f024","kind":"FIELD","label":"الاسم","hint":"مسؤول حماية البيانات","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"officer.name","doubt":null,"anchor":{"label":[17,3,2,1],"blank":{"at":[17,3,2,1],"nth":0}}},
{"key":"f025","kind":"SIGNATURE","label":"التوقيع","hint":"مسؤول حماية البيانات","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[17,3,2,1],"blank":{"at":[17,3,2,1],"nth":1}}},
{"key":"f026","kind":"FIELD","label":"التاريخ","hint":"مسؤول حماية البيانات","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"officer.date","doubt":null,"anchor":{"label":[17,3,2,1],"blank":{"at":[17,3,2,1],"nth":2}}},
{"key":"f027","kind":"FIELD","label":"الاسم","hint":"الموظف المنفِّذ للحذف","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"executor.name","doubt":null,"anchor":{"label":[17,3,3,1],"blank":{"at":[17,3,3,1],"nth":0}}},
{"key":"f028","kind":"SIGNATURE","label":"التوقيع","hint":"الموظف المنفِّذ للحذف","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[17,3,3,1],"blank":{"at":[17,3,3,1],"nth":1}}},
{"key":"f029","kind":"FIELD","label":"التاريخ","hint":"الموظف المنفِّذ للحذف","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"executor.date","doubt":null,"anchor":{"label":[17,3,3,1],"blank":{"at":[17,3,3,1],"nth":2}}},
{"key":"f030","kind":"TEXT","label":"مرجع الإجراء ذي العلاقة: إجراء طلبات أصحاب البيانات (PRIV-SOP-05) ومعيار الحفظ والإتلاف الآمن للبيانات (PRIV-STD-03)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[18]}}]},
{"defaultKey":"PRIV-FRM-04","name":"نموذج الموافقة","purpose":"OPERATION","operations":["CONSENT"],"title":"نموذج الموافقة","subtitle":"يُستخدم هذا النموذج لالتقاط موافقة صريحة من صاحب البيانات عندما تكون الموافقة هي الأساس القانوني المطبّق للمعالجة (وليس عند وجود ضرورة تعاقدية).","headerText":"حزمة أدوات الامتثال للخصوصية — الحزمة 4 (النماذج)","footerText":"تصنيف الوثيقة: داخلي – سري","items":[{"key":"f001","kind":"SECTION","label":"أولاً: بيانات صاحب البيانات","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[3]}},
{"key":"f002","kind":"FIELD","label":"الاسم الكامل","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.name","doubt":null,"anchor":{"label":[4,2,2],"cell":[4,2,3]}},
{"key":"f003","kind":"FIELD","label":"رقم الهوية الوطنية","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":"CONFIDENTIAL","meaning":"subject.nationalNumber","doubt":null,"anchor":{"label":[4,3,2],"cell":[4,3,3]}},
{"key":"f004","kind":"FIELD","label":"رقم الوثيقة / العميل (إن وجد)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"subject.policyOrNumber","doubt":null,"anchor":{"label":[4,3,4],"cell":[4,3,5]}},
{"key":"f005","kind":"FIELD","label":"رقم الهاتف","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.phone","doubt":null,"anchor":{"label":[4,4,2],"cell":[4,4,3]}},
{"key":"f006","kind":"FIELD","label":"البريد الإلكتروني","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.email","doubt":null,"anchor":{"label":[4,4,4],"cell":[4,4,5]}},
{"key":"f007","kind":"SECTION","label":"ثانياً: تفاصيل المعالجة موضوع الموافقة","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[5]}},
{"key":"f008","kind":"FIELD","label":"الغرض من المعالجة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"consent.purpose","doubt":null,"anchor":{"label":[6,2,2],"cell":[6,2,3]}},
{"key":"f009","kind":"FIELD","label":"فئات البيانات المشمولة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"consent.dataCategories","doubt":null,"anchor":{"label":[6,3,2],"cell":[6,3,3]}},
{"key":"f010","kind":"FIELD","label":"الجهات التي قد تُشارَك معها البيانات (إن وُجدت)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"consent.recipients","doubt":null,"anchor":{"label":[6,4,2],"cell":[6,4,3]}},
{"key":"f011","kind":"SECTION","label":"ثالثاً: إقرار الموافقة","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[7]}},
{"key":"f012","kind":"FIELD","label":"أوافق على قيام الشركة بمعالجة بياناتي الشخصية للغرض المحدد أعلاه","hint":null,"dataType":"TICK","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"consent.granted","doubt":null,"anchor":{"label":[8],"boxes":[{"at":[8],"nth":0}]}},
{"key":"f013","kind":"DECLARATION","label":"(هذا المربع منفصل تماماً عن أي موافقة تسويقية، ولا يجوز دمجهما)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[9]}},
{"key":"f014","kind":"FIELD","label":"أوافق (اختياري ومنفصل) على تلقي عروض وتحديثات تسويقية عبر الرسائل النصية/البريد الإلكتروني","hint":null,"dataType":"TICK","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"consent.marketing","doubt":null,"anchor":{"label":[10],"boxes":[{"at":[10],"nth":0}]}},
{"key":"f015","kind":"DECLARATION","label":"يحق لصاحب البيانات سحب هذه الموافقة في أي وقت دون التأثير على أي وثيقة تأمينية سارية، باستخدام نموذج سحب الموافقة (PRIV-FRM-05).","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[11]}},
{"key":"f016","kind":"SECTION","label":"التوقيعات","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[12]}},
{"key":"f017","kind":"TEXT","label":"صاحب البيانات — الموظف الملتقِط للموافقة","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[13,2,1]}},
{"key":"f018","kind":"FIELD","label":"الاسم","hint":"صاحب البيانات","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.signer.name","doubt":null,"anchor":{"label":[13,3,2,1],"blank":{"at":[13,3,2,1],"nth":0}}},
{"key":"f019","kind":"SIGNATURE","label":"التوقيع","hint":"صاحب البيانات","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[13,3,2,1],"blank":{"at":[13,3,2,1],"nth":1}}},
{"key":"f020","kind":"FIELD","label":"التاريخ","hint":"صاحب البيانات","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"subject.signer.date","doubt":null,"anchor":{"label":[13,3,2,1],"blank":{"at":[13,3,2,1],"nth":2}}},
{"key":"f021","kind":"FIELD","label":"الاسم","hint":"الموظف الملتقِط للموافقة","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"consent.taker.name","doubt":null,"anchor":{"label":[13,3,3,1],"blank":{"at":[13,3,3,1],"nth":0}}},
{"key":"f022","kind":"SIGNATURE","label":"التوقيع","hint":"الموظف الملتقِط للموافقة","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[13,3,3,1],"blank":{"at":[13,3,3,1],"nth":1}}},
{"key":"f023","kind":"FIELD","label":"التاريخ","hint":"الموظف الملتقِط للموافقة","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"consent.taker.date","doubt":null,"anchor":{"label":[13,3,3,1],"blank":{"at":[13,3,3,1],"nth":2}}},
{"key":"f024","kind":"TEXT","label":"مرجع الإجراء ذي العلاقة: إجراء إدارة الموافقة (PRIV-SOP-04)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[14]}}]},
{"defaultKey":"PRIV-FRM-05","name":"نموذج سحب الموافقة","purpose":"OPERATION","operations":["CONSENT_WITHDRAWAL"],"title":"نموذج سحب الموافقة","subtitle":"يُستخدم هذا النموذج لتوثيق طلب صاحب بيانات بسحب موافقة سبق منحها للشركة.","headerText":"حزمة أدوات الامتثال للخصوصية — الحزمة 4 (النماذج)","footerText":"تصنيف الوثيقة: داخلي – سري","items":[{"key":"f001","kind":"SECTION","label":"أولاً: بيانات صاحب البيانات","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[3]}},
{"key":"f002","kind":"FIELD","label":"الاسم الكامل","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.name","doubt":null,"anchor":{"label":[4,2,2],"cell":[4,2,3]}},
{"key":"f003","kind":"FIELD","label":"رقم الهوية الوطنية","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":"CONFIDENTIAL","meaning":"subject.nationalNumber","doubt":null,"anchor":{"label":[4,3,2],"cell":[4,3,3]}},
{"key":"f004","kind":"FIELD","label":"رقم الوثيقة / العميل (إن وجد)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"subject.policyOrNumber","doubt":null,"anchor":{"label":[4,3,4],"cell":[4,3,5]}},
{"key":"f005","kind":"FIELD","label":"رقم الهاتف","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.phone","doubt":null,"anchor":{"label":[4,4,2],"cell":[4,4,3]}},
{"key":"f006","kind":"FIELD","label":"البريد الإلكتروني","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.email","doubt":null,"anchor":{"label":[4,4,4],"cell":[4,4,5]}},
{"key":"f007","kind":"SECTION","label":"ثانياً: الموافقة المطلوب سحبها","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[5]}},
{"key":"f008","kind":"FIELD","label":"الغرض / الموافقة الأصلية (إن عُرفت)","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"consent.purpose","doubt":null,"anchor":{"label":[6,2,2],"cell":[6,2,3]}},
{"key":"f009","kind":"FIELD","label":"تاريخ الموافقة الأصلية (إن عُرف)","hint":null,"dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"consent.grantedOn","doubt":null,"anchor":{"label":[6,3,2],"cell":[6,3,3]}},
{"key":"f010","kind":"FIELD","label":"نطاق السحب","hint":null,"dataType":"CHOICE","options":["سحب كامل لكل الموافقات غير التعاقدية","سحب جزئي لغرض محدد (يُذكر أدناه)"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"withdrawal.scope","doubt":null,"anchor":{"label":[7],"boxes":[{"at":[8],"nth":0},{"at":[8],"nth":1}]}},
{"key":"f011","kind":"FIELD","label":"في حال السحب الجزئي — الغرض المحدد","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"withdrawal.scopePurpose","doubt":null,"anchor":{"label":[9,2,2],"cell":[9,2,3]}},
{"key":"f012","kind":"FIELD","label":"سبب السحب (اختياري)","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"withdrawal.reason","doubt":null,"anchor":{"label":[9,3,2],"cell":[9,3,3]}},
{"key":"f013","kind":"SECTION","label":"ثالثاً: التنفيذ (يُعبَّأ من قبل الشركة)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[10]}},
{"key":"f014","kind":"FIELD","label":"تاريخ استلام الطلب","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"withdrawal.receivedOn","doubt":null,"anchor":{"label":[11,2,2],"cell":[11,2,3]}},
{"key":"f015","kind":"FIELD","label":"تاريخ تنفيذ السحب في سجل الموافقات","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"withdrawal.doneOn","doubt":null,"anchor":{"label":[11,2,4],"cell":[11,2,5]}},
{"key":"f016","kind":"FIELD","label":"اسم الموظف المنفِّذ","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"withdrawal.doneBy","doubt":null,"anchor":{"label":[11,3,2],"cell":[11,3,3]}},
{"key":"f017","kind":"TEXT","label":"تنبيه: سحب الموافقة التسويقية لا يؤثر على أي وثيقة تأمينية سارية أو معالجة قائمة على أساس تعاقدي.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[12]}},
{"key":"f018","kind":"SECTION","label":"التوقيعات","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[13]}},
{"key":"f019","kind":"TEXT","label":"صاحب البيانات (عند التوفر) — الموظف المستلِم","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[14,2,1]}},
{"key":"f020","kind":"FIELD","label":"الاسم","hint":"صاحب البيانات (عند التوفر)","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"subject.signer.name","doubt":null,"anchor":{"label":[14,3,2,1],"blank":{"at":[14,3,2,1],"nth":0}}},
{"key":"f021","kind":"SIGNATURE","label":"التوقيع","hint":"صاحب البيانات (عند التوفر)","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[14,3,2,1],"blank":{"at":[14,3,2,1],"nth":1}}},
{"key":"f022","kind":"FIELD","label":"التاريخ","hint":"صاحب البيانات (عند التوفر)","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"subject.signer.date","doubt":null,"anchor":{"label":[14,3,2,1],"blank":{"at":[14,3,2,1],"nth":2}}},
{"key":"f023","kind":"FIELD","label":"الاسم","hint":"الموظف المستلِم","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"withdrawal.receiver.name","doubt":null,"anchor":{"label":[14,3,3,1],"blank":{"at":[14,3,3,1],"nth":0}}},
{"key":"f024","kind":"SIGNATURE","label":"التوقيع","hint":"الموظف المستلِم","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[14,3,3,1],"blank":{"at":[14,3,3,1],"nth":1}}},
{"key":"f025","kind":"FIELD","label":"التاريخ","hint":"الموظف المستلِم","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"withdrawal.receiver.date","doubt":null,"anchor":{"label":[14,3,3,1],"blank":{"at":[14,3,3,1],"nth":2}}},
{"key":"f026","kind":"TEXT","label":"مرجع الإجراء ذي العلاقة: إجراء إدارة الموافقة (PRIV-SOP-04)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[15]}}]},
{"defaultKey":"PRIV-FRM-06","name":"نموذج تقرير الحادث","purpose":"OPERATION","operations":["INCIDENT"],"title":"نموذج تقرير الحادث","subtitle":"يُعبَّأ هذا النموذج من قبل أي موظف يكتشف أو يشتبه بحادث أمن معلومات، ويُرسل فوراً لدائرة تقنية المعلومات ومسؤول حماية البيانات دون تأخير.","headerText":"حزمة أدوات الامتثال للخصوصية — الحزمة 4 (النماذج)","footerText":"تصنيف الوثيقة: داخلي – سري","items":[{"key":"f001","kind":"SECTION","label":"أولاً: بيانات المُبلِّغ","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[3]}},
{"key":"f002","kind":"FIELD","label":"الاسم","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"incident.reporterName","doubt":null,"anchor":{"label":[4,2,2],"cell":[4,2,3]}},
{"key":"f003","kind":"FIELD","label":"الدائرة","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"incident.reporterDepartment","doubt":null,"anchor":{"label":[4,2,4],"cell":[4,2,5]}},
{"key":"f004","kind":"FIELD","label":"رقم الهاتف","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"incident.reporterPhone","doubt":null,"anchor":{"label":[4,3,2],"cell":[4,3,3]}},
{"key":"f005","kind":"FIELD","label":"تاريخ ووقت الإبلاغ","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"incident.reportedAt","doubt":null,"anchor":{"label":[4,3,4],"cell":[4,3,5]}},
{"key":"f006","kind":"SECTION","label":"ثانياً: تفاصيل الحادث","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[5]}},
{"key":"f007","kind":"FIELD","label":"تاريخ ووقت الاكتشاف","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"incident.discoveredAt","doubt":null,"anchor":{"label":[6,2,2],"cell":[6,2,3]}},
{"key":"f008","kind":"FIELD","label":"تاريخ ووقت الوقوع (إن عُرف)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"incident.occurredAt","doubt":null,"anchor":{"label":[6,2,4],"cell":[6,2,5]}},
{"key":"f009","kind":"FIELD","label":"وصف الحادث","hint":null,"dataType":"LONG_TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"incident.description","doubt":null,"anchor":{"label":[6,3,2],"cell":[6,3,3]}},
{"key":"f010","kind":"FIELD","label":"الأنظمة / البيانات المتأثرة (وتصنيفها إن عُرف)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"incident.affected","doubt":null,"anchor":{"label":[6,4,2],"cell":[6,4,3]}},
{"key":"f011","kind":"FIELD","label":"عدد أصحاب البيانات المتأثرين تقريباً (إن أمكن تقديره)","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"incident.subjectsCount","doubt":null,"anchor":{"label":[6,5,2],"cell":[6,5,3]}},
{"key":"f012","kind":"SECTION","label":"ثالثاً: الإجراءات الفورية المتخذة","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[7]}},
{"key":"f013","kind":"FIELD","label":"وصف أي إجراء احتواء فوري (كعزل نظام أو تعطيل حساب)","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"incident.containment","doubt":null,"anchor":{"label":[8,2,2],"cell":[8,2,3]}},
{"key":"f014","kind":"SECTION","label":"رابعاً: التقييم الأولي","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[9]}},
{"key":"f015","kind":"FIELD","label":"مستوى الخطورة الأولي المقدَّر","hint":null,"dataType":"CHOICE","options":["منخفض","متوسط","مرتفع"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"incident.severity","doubt":null,"anchor":{"label":[10],"boxes":[{"at":[11],"nth":0},{"at":[11],"nth":1},{"at":[11],"nth":2}]}},
{"key":"f016","kind":"FIELD","label":"تم إبلاغ مسؤول حماية البيانات / تم إبلاغ دائرة تقنية المعلومات","hint":null,"dataType":"CHOICES","options":["تم إبلاغ مسؤول حماية البيانات","تم إبلاغ دائرة تقنية المعلومات"],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"incident.told","doubt":null,"anchor":{"label":[12],"boxes":[{"at":[12],"nth":0},{"at":[12],"nth":1}]}},
{"key":"f017","kind":"FIELD","label":"تاريخ ووقت إبلاغ مسؤول حماية البيانات","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"incident.officerToldAt","doubt":null,"anchor":{"label":[13,2,2],"cell":[13,2,3]}},
{"key":"f018","kind":"FIELD","label":"تاريخ ووقت إبلاغ تقنية المعلومات","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"incident.itToldAt","doubt":null,"anchor":{"label":[13,2,4],"cell":[13,2,5]}},
{"key":"f019","kind":"SECTION","label":"التوقيعات","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[14]}},
{"key":"f020","kind":"TEXT","label":"المُبلِّغ — مسؤول حماية البيانات (عند الاستلام)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[15,2,1]}},
{"key":"f021","kind":"FIELD","label":"الاسم","hint":"المُبلِّغ","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"incident.reporter.name","doubt":null,"anchor":{"label":[15,3,2,1],"blank":{"at":[15,3,2,1],"nth":0}}},
{"key":"f022","kind":"SIGNATURE","label":"التوقيع","hint":"المُبلِّغ","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[15,3,2,1],"blank":{"at":[15,3,2,1],"nth":1}}},
{"key":"f023","kind":"FIELD","label":"التاريخ","hint":"المُبلِّغ","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"incident.reporter.date","doubt":null,"anchor":{"label":[15,3,2,1],"blank":{"at":[15,3,2,1],"nth":2}}},
{"key":"f024","kind":"FIELD","label":"الاسم","hint":"مسؤول حماية البيانات (عند الاستلام)","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"officer.name","doubt":null,"anchor":{"label":[15,3,3,1],"blank":{"at":[15,3,3,1],"nth":0}}},
{"key":"f025","kind":"SIGNATURE","label":"التوقيع","hint":"مسؤول حماية البيانات (عند الاستلام)","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[15,3,3,1],"blank":{"at":[15,3,3,1],"nth":1}}},
{"key":"f026","kind":"FIELD","label":"التاريخ","hint":"مسؤول حماية البيانات (عند الاستلام)","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"officer.date","doubt":null,"anchor":{"label":[15,3,3,1],"blank":{"at":[15,3,3,1],"nth":2}}},
{"key":"f027","kind":"TEXT","label":"مرجع الإجراء ذي العلاقة: إجراء الاستجابة للحوادث (PRIV-SOP-09)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[16]}}]},
{"defaultKey":"PRIV-FRM-07","name":"نموذج تقييم الطرف الثالث","purpose":"OPERATION","operations":["THIRD_PARTY"],"title":"نموذج تقييم الطرف الثالث","subtitle":"يُعبَّأ هذا النموذج من قبل صاحب العلاقة قبل التعاقد مع أي مورد أو طرف ثالث جديد سيصل إلى بيانات شخصية للشركة أو يعالجها.","headerText":"حزمة أدوات الامتثال للخصوصية — الحزمة 4 (النماذج)","footerText":"تصنيف الوثيقة: داخلي – سري","items":[{"key":"f001","kind":"SECTION","label":"أولاً: بيانات الطرف الثالث","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[3]}},
{"key":"f002","kind":"FIELD","label":"اسم الطرف الثالث","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"vendor.name","doubt":null,"anchor":{"label":[4,2,2],"cell":[4,2,3]}},
{"key":"f003","kind":"FIELD","label":"نوع الخدمة المقدَّمة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vendor.service","doubt":null,"anchor":{"label":[4,3,2],"cell":[4,3,3]}},
{"key":"f004","kind":"FIELD","label":"جهة الاتصال لدى المورد","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vendor.contact","doubt":null,"anchor":{"label":[4,3,4],"cell":[4,3,5]}},
{"key":"f005","kind":"SECTION","label":"ثانياً: نطاق الوصول للبيانات","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[5]}},
{"key":"f006","kind":"FIELD","label":"فئات البيانات التي سيصل إليها الطرف الثالث","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vendor.dataCategories","doubt":null,"anchor":{"label":[6,2,2],"cell":[6,2,3]}},
{"key":"f007","kind":"FIELD","label":"الحجم التقريبي للبيانات","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vendor.volume","doubt":null,"anchor":{"label":[6,3,2],"cell":[6,3,3]}},
{"key":"f008","kind":"FIELD","label":"سيُعالِج بيانات خارج الأردن (نقل عابر للحدود) / لن يُعالِج بيانات خارج الأردن","hint":null,"dataType":"CHOICE","options":["سيُعالِج بيانات خارج الأردن (نقل عابر للحدود)","لن يُعالِج بيانات خارج الأردن"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vendor.crossBorder","doubt":null,"anchor":{"label":[7],"boxes":[{"at":[7],"nth":0},{"at":[7],"nth":1}]}},
{"key":"f009","kind":"SECTION","label":"ثالثاً: الفحص الأمني الأساسي","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[8]}},
{"key":"f010","kind":"FIELD","label":"يُشفِّر البيانات أثناء التخزين والنقل","hint":null,"dataType":"CHOICE","options":["نعم","لا","غير معروف"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vendor.encrypts","doubt":null,"anchor":{"label":[9],"boxes":[{"at":[9],"nth":0},{"at":[9],"nth":1},{"at":[9],"nth":2}]}},
{"key":"f011","kind":"FIELD","label":"لديه جهة اتصال أمنية معيَّنة","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vendor.securityContact","doubt":null,"anchor":{"label":[10],"boxes":[{"at":[10],"nth":0},{"at":[10],"nth":1}]}},
{"key":"f012","kind":"FIELD","label":"تعرَّض لحادث أمني معروف سابقاً","hint":null,"dataType":"YES_NO","options":["نعم (يُفصَّل أدناه)","لا"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vendor.pastIncident","doubt":null,"anchor":{"label":[11],"boxes":[{"at":[11],"nth":0},{"at":[11],"nth":1}]}},
{"key":"f013","kind":"FIELD","label":"تفاصيل أي حادث أمني سابق (إن وُجد)","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"vendor.pastIncidentDetails","doubt":null,"anchor":{"label":[12,2,2],"cell":[12,2,3]}},
{"key":"f014","kind":"FIELD","label":"هل يستعين بمعالجين فرعيين؟ (نعم/لا والتفاصيل)","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vendor.subProcessors","doubt":null,"anchor":{"label":[12,3,2],"cell":[12,3,3]}},
{"key":"f015","kind":"SECTION","label":"رابعاً: نتيجة التقييم","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[13]}},
{"key":"f016","kind":"FIELD","label":"فئة المخاطر المحددة","hint":null,"dataType":"CHOICE","options":["منخفضة","متوسطة","مرتفعة"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vendor.riskTier","doubt":null,"anchor":{"label":[14],"boxes":[{"at":[15],"nth":0},{"at":[15],"nth":1},{"at":[15],"nth":2}]}},
{"key":"f017","kind":"FIELD","label":"اتفاقية معالجة بيانات مطلوبة","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vendor.agreementNeeded","doubt":null,"anchor":{"label":[16],"boxes":[{"at":[16],"nth":0},{"at":[16],"nth":1}]}},
{"key":"f018","kind":"FIELD","label":"التوصية / ملاحظات إضافية","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"vendor.recommendation","doubt":null,"anchor":{"label":[17,2,2],"cell":[17,2,3]}},
{"key":"f019","kind":"SECTION","label":"خامساً: الاعتماد","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[18]}},
{"key":"f020","kind":"FIELD","label":"الاعتماد","hint":null,"dataType":"CHOICE","options":["مُعتمَد للتعامل","مرفوض","يتطلب معلومات إضافية"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vendor.decision","doubt":null,"anchor":{"label":[19],"boxes":[{"at":[19],"nth":0},{"at":[19],"nth":1},{"at":[19],"nth":2}]}},
{"key":"f021","kind":"SECTION","label":"التوقيعات","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[20]}},
{"key":"f022","kind":"TEXT","label":"صاحب العلاقة — مسؤول حماية البيانات","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[21,2,1]}},
{"key":"f023","kind":"FIELD","label":"الاسم","hint":"صاحب العلاقة","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"vendor.owner.name","doubt":null,"anchor":{"label":[21,3,2,1],"blank":{"at":[21,3,2,1],"nth":0}}},
{"key":"f024","kind":"SIGNATURE","label":"التوقيع","hint":"صاحب العلاقة","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[21,3,2,1],"blank":{"at":[21,3,2,1],"nth":1}}},
{"key":"f025","kind":"FIELD","label":"التاريخ","hint":"صاحب العلاقة","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"vendor.owner.date","doubt":null,"anchor":{"label":[21,3,2,1],"blank":{"at":[21,3,2,1],"nth":2}}},
{"key":"f026","kind":"FIELD","label":"الاسم","hint":"مسؤول حماية البيانات","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"officer.name","doubt":null,"anchor":{"label":[21,3,3,1],"blank":{"at":[21,3,3,1],"nth":0}}},
{"key":"f027","kind":"SIGNATURE","label":"التوقيع","hint":"مسؤول حماية البيانات","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[21,3,3,1],"blank":{"at":[21,3,3,1],"nth":1}}},
{"key":"f028","kind":"FIELD","label":"التاريخ","hint":"مسؤول حماية البيانات","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"officer.date","doubt":null,"anchor":{"label":[21,3,3,1],"blank":{"at":[21,3,3,1],"nth":2}}},
{"key":"f029","kind":"TEXT","label":"مرجع الإجراء ذي العلاقة: إجراء إدارة الأطراف الثالثة (PRIV-SOP-10)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[22]}}]},
{"defaultKey":"PRIV-FRM-08","name":"نموذج تقييم أثر حماية البيانات (المبسّط)","purpose":"OPERATION","operations":["IMPACT_ASSESSMENT"],"title":"نموذج تقييم أثر حماية البيانات (المبسّط)","subtitle":"يُعبَّأ هذا النموذج من قبل الدائرة الراعية قبل إطلاق أي منتج أو حملة تسويقية أو نظام تقني جديد يتضمن معالجة بيانات شخصية، ويُقدَّم لمسؤول حماية البيانات للاعتماد قبل الإطلاق.","headerText":"حزمة أدوات الامتثال للخصوصية — الحزمة 4 (النماذج)","footerText":"تصنيف الوثيقة: داخلي – سري","items":[{"key":"f001","kind":"SECTION","label":"أولاً: وصف النشاط الجديد","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[3]}},
{"key":"f002","kind":"FIELD","label":"اسم المنتج / النظام / الحملة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"assessment.name","doubt":null,"anchor":{"label":[4,2,2],"cell":[4,2,3]}},
{"key":"f003","kind":"FIELD","label":"وصف موجز للنشاط والغرض منه","hint":null,"dataType":"LONG_TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"assessment.description","doubt":null,"anchor":{"label":[4,3,2],"cell":[4,3,3]}},
{"key":"f004","kind":"FIELD","label":"الدائرة الراعية","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"assessment.department","doubt":null,"anchor":{"label":[4,4,2],"cell":[4,4,3]}},
{"key":"f005","kind":"SECTION","label":"ثانياً: أسئلة الفرز","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[5]}},
{"key":"f006","kind":"TEXT","label":"يُرجى الإجابة بـ(نعم) أو (لا) على كل سؤال:","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[6]}},
{"key":"f007","kind":"FIELD","label":"١. هل يشمل النشاط بيانات سرية للغاية / حساسة (صحية، مالية تفصيلية، جنائية)؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"assessment.sensitive","doubt":null,"anchor":{"label":[7],"boxes":[{"at":[7],"nth":0},{"at":[7],"nth":1}]}},
{"key":"f008","kind":"FIELD","label":"٢. هل يشمل معالجة واسعة النطاق (أعداد كبيرة من أصحاب البيانات)؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"assessment.largeScale","doubt":null,"anchor":{"label":[8],"boxes":[{"at":[8],"nth":0},{"at":[8],"nth":1}]}},
{"key":"f009","kind":"FIELD","label":"٣. هل يشمل نقل بيانات عابر للحدود؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"assessment.crossBorder","doubt":null,"anchor":{"label":[9],"boxes":[{"at":[9],"nth":0},{"at":[9],"nth":1}]}},
{"key":"f010","kind":"FIELD","label":"٤. هل يشمل تقنية جديدة على الشركة أو مراقبة منهجية للأفراد؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"assessment.newTechnology","doubt":null,"anchor":{"label":[10],"boxes":[{"at":[10],"nth":0},{"at":[10],"nth":1}]}},
{"key":"f011","kind":"FIELD","label":"٥. هل يشمل قناة رقمية جديدة للتواصل مع العملاء؟","hint":null,"dataType":"YES_NO","options":["نعم","لا"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"assessment.newChannel","doubt":null,"anchor":{"label":[11],"boxes":[{"at":[11],"nth":0},{"at":[11],"nth":1}]}},
{"key":"f012","kind":"FIELD","label":"في حال الإجابة بـ(نعم) على أي سؤال — يُرجى التفصيل","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"assessment.details","doubt":null,"anchor":{"label":[12,2,2],"cell":[12,2,3]}},
{"key":"f013","kind":"SECTION","label":"ثالثاً: نتيجة الفرز (يُعبَّأ من قبل مسؤول حماية البيانات)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[13]}},
{"key":"f014","kind":"FIELD","label":"نتيجة الفرز (يُعبَّأ من قبل مسؤول حماية البيانات)","hint":null,"dataType":"CHOICE","options":["مخاطر منخفضة — يُعتمَد النشاط مباشرة","مخاطر مرتفعة — يتطلب تقييم أثر كامل قبل الإطلاق"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"assessment.result","doubt":null,"anchor":{"label":[14],"boxes":[{"at":[14],"nth":0},{"at":[14],"nth":1}]}},
{"key":"f015","kind":"FIELD","label":"ملاحظات وشروط الاعتماد (إن وُجدت)","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"assessment.conditions","doubt":null,"anchor":{"label":[15,2,2],"cell":[15,2,3]}},
{"key":"f016","kind":"SECTION","label":"التوقيعات","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[16]}},
{"key":"f017","kind":"TEXT","label":"مسؤول الدائرة الراعية — مسؤول حماية البيانات","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[17,2,1]}},
{"key":"f018","kind":"FIELD","label":"الاسم","hint":"مسؤول الدائرة الراعية","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"assessment.sponsor.name","doubt":null,"anchor":{"label":[17,3,2,1],"blank":{"at":[17,3,2,1],"nth":0}}},
{"key":"f019","kind":"SIGNATURE","label":"التوقيع","hint":"مسؤول الدائرة الراعية","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[17,3,2,1],"blank":{"at":[17,3,2,1],"nth":1}}},
{"key":"f020","kind":"FIELD","label":"التاريخ","hint":"مسؤول الدائرة الراعية","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"assessment.sponsor.date","doubt":null,"anchor":{"label":[17,3,2,1],"blank":{"at":[17,3,2,1],"nth":2}}},
{"key":"f021","kind":"FIELD","label":"الاسم","hint":"مسؤول حماية البيانات","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"officer.name","doubt":null,"anchor":{"label":[17,3,3,1],"blank":{"at":[17,3,3,1],"nth":0}}},
{"key":"f022","kind":"SIGNATURE","label":"التوقيع","hint":"مسؤول حماية البيانات","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[17,3,3,1],"blank":{"at":[17,3,3,1],"nth":1}}},
{"key":"f023","kind":"FIELD","label":"التاريخ","hint":"مسؤول حماية البيانات","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"officer.date","doubt":null,"anchor":{"label":[17,3,3,1],"blank":{"at":[17,3,3,1],"nth":2}}},
{"key":"f024","kind":"TEXT","label":"مرجع الإجراء ذي العلاقة: معيار الخصوصية (PRIV-STD-01)، البند 6.6","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[18]}}]},
{"defaultKey":"PRIV-FRM-09","name":"نموذج موافقة مشاركة البيانات","purpose":"OPERATION","operations":["DATA_SHARING"],"title":"نموذج موافقة مشاركة البيانات","subtitle":"يُعبَّأ هذا النموذج قبل أي مشاركة بيانات شخصية لمرة واحدة أو غير متكررة خارج علاقات الموردين القياسية المسجَّلة في سجل الأطراف الثالثة.","headerText":"حزمة أدوات الامتثال للخصوصية — الحزمة 4 (النماذج)","footerText":"تصنيف الوثيقة: داخلي – سري","items":[{"key":"f001","kind":"SECTION","label":"أولاً: تفاصيل المشاركة المطلوبة","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[3]}},
{"key":"f002","kind":"FIELD","label":"الجهة المستقبِلة للبيانات","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"sharing.recipient","doubt":null,"anchor":{"label":[4,2,2],"cell":[4,2,3]}},
{"key":"f003","kind":"FIELD","label":"الغرض من المشاركة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"sharing.purpose","doubt":null,"anchor":{"label":[4,3,2],"cell":[4,3,3]}},
{"key":"f004","kind":"FIELD","label":"فئات البيانات المطلوب مشاركتها","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"sharing.dataCategories","doubt":null,"anchor":{"label":[4,4,2],"cell":[4,4,3]}},
{"key":"f005","kind":"FIELD","label":"الجهة المستقبِلة داخل الأردن / الجهة المستقبِلة خارج الأردن (نقل عابر للحدود)","hint":null,"dataType":"CHOICE","options":["الجهة المستقبِلة داخل الأردن","الجهة المستقبِلة خارج الأردن (نقل عابر للحدود)"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"sharing.place","doubt":null,"anchor":{"label":[5],"boxes":[{"at":[5],"nth":0},{"at":[5],"nth":1}]}},
{"key":"f006","kind":"SECTION","label":"ثانياً: الأساس القانوني","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[6]}},
{"key":"f007","kind":"FIELD","label":"الأساس القانوني","hint":null,"dataType":"CHOICE","options":["ضرورة تعاقدية","موافقة صريحة من صاحب البيانات","التزام قانوني"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"sharing.legalBasis","doubt":null,"anchor":{"label":[7],"boxes":[{"at":[7],"nth":0},{"at":[7],"nth":1},{"at":[7],"nth":2}]}},
{"key":"f008","kind":"FIELD","label":"في حال الاعتماد على الموافقة — تاريخ الحصول عليها ورقم القيد في سجل الموافقات","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"sharing.consentReference","doubt":null,"anchor":{"label":[8,2,2],"cell":[8,2,3]}},
{"key":"f009","kind":"SECTION","label":"ثالثاً: القناة الآمنة المستخدمة","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[9]}},
{"key":"f010","kind":"FIELD","label":"القناة الآمنة المستخدمة","hint":null,"dataType":"CHOICE","options":["بوابة آمنة","بريد إلكتروني مشفّر","SFTP","أخرى (تُذكر أدناه)"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"sharing.channel","doubt":null,"anchor":{"label":[10],"boxes":[{"at":[10],"nth":0},{"at":[10],"nth":1},{"at":[10],"nth":2},{"at":[10],"nth":3}]}},
{"key":"f011","kind":"FIELD","label":"تفاصيل القناة (إن كانت \"أخرى\")","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"sharing.channelOther","doubt":null,"anchor":{"label":[11,2,2],"cell":[11,2,3]}},
{"key":"f012","kind":"SECTION","label":"رابعاً: الاعتماد (يُعبَّأ من قبل مسؤول حماية البيانات)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[12]}},
{"key":"f013","kind":"FIELD","label":"الاعتماد (يُعبَّأ من قبل مسؤول حماية البيانات)","hint":null,"dataType":"CHOICE","options":["مُعتمَد","مرفوض","يتطلب معلومات إضافية"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"sharing.decision","doubt":null,"anchor":{"label":[13],"boxes":[{"at":[13],"nth":0},{"at":[13],"nth":1},{"at":[13],"nth":2}]}},
{"key":"f014","kind":"FIELD","label":"ملاحظات","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"sharing.notes","doubt":null,"anchor":{"label":[14,2,2],"cell":[14,2,3]}},
{"key":"f015","kind":"SECTION","label":"التوقيعات","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[15]}},
{"key":"f016","kind":"TEXT","label":"مقدّم الطلب — مسؤول حماية البيانات","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[16,2,1]}},
{"key":"f017","kind":"FIELD","label":"الاسم","hint":"مقدّم الطلب","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"sharing.requester.name","doubt":null,"anchor":{"label":[16,3,2,1],"blank":{"at":[16,3,2,1],"nth":0}}},
{"key":"f018","kind":"SIGNATURE","label":"التوقيع","hint":"مقدّم الطلب","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[16,3,2,1],"blank":{"at":[16,3,2,1],"nth":1}}},
{"key":"f019","kind":"FIELD","label":"التاريخ","hint":"مقدّم الطلب","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"sharing.requester.date","doubt":null,"anchor":{"label":[16,3,2,1],"blank":{"at":[16,3,2,1],"nth":2}}},
{"key":"f020","kind":"FIELD","label":"الاسم","hint":"مسؤول حماية البيانات","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"officer.name","doubt":null,"anchor":{"label":[16,3,3,1],"blank":{"at":[16,3,3,1],"nth":0}}},
{"key":"f021","kind":"SIGNATURE","label":"التوقيع","hint":"مسؤول حماية البيانات","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[16,3,3,1],"blank":{"at":[16,3,3,1],"nth":1}}},
{"key":"f022","kind":"FIELD","label":"التاريخ","hint":"مسؤول حماية البيانات","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"officer.date","doubt":null,"anchor":{"label":[16,3,3,1],"blank":{"at":[16,3,3,1],"nth":2}}},
{"key":"f023","kind":"TEXT","label":"مرجع الإجراء ذي العلاقة: إجراء مشاركة البيانات (PRIV-SOP-06)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[17]}}]},
{"defaultKey":"PRIV-FRM-10","name":"شهادة إتلاف البيانات","purpose":"OPERATION","operations":["DESTRUCTION"],"title":"شهادة إتلاف البيانات","subtitle":"تُصدَر هذه الشهادة عند إتمام إتلاف دفعة سجلات معتمدة، وتُحفظ مع القيد المطابق في سجل الاحتفاظ بالبيانات كدليل امتثال.","headerText":"حزمة أدوات الامتثال للخصوصية — الحزمة 4 (النماذج)","footerText":"تصنيف الوثيقة: داخلي – سري","items":[{"key":"f001","kind":"SECTION","label":"أولاً: تفاصيل الدفعة المُتلَفة","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[3]}},
{"key":"f002","kind":"FIELD","label":"فئة السجلات المُتلَفة","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"destruction.category","doubt":null,"anchor":{"label":[4,2,2],"cell":[4,2,3]}},
{"key":"f003","kind":"FIELD","label":"الكمية التقريبية (عدد الملفات / السجلات)","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"destruction.quantity","doubt":null,"anchor":{"label":[4,3,2],"cell":[4,3,3]}},
{"key":"f004","kind":"FIELD","label":"تصنيف البيانات","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"destruction.classification","doubt":null,"anchor":{"label":[4,4,2],"cell":[4,4,3]}},
{"key":"f005","kind":"FIELD","label":"رقم القيد في سجل الاحتفاظ بالبيانات","hint":null,"dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"destruction.registerReference","doubt":null,"anchor":{"label":[4,4,4],"cell":[4,4,5]}},
{"key":"f006","kind":"SECTION","label":"ثانياً: طريقة الإتلاف","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[5]}},
{"key":"f007","kind":"FIELD","label":"طريقة الإتلاف","hint":null,"dataType":"CHOICE","options":["تمزيق ورقي","مسح إلكتروني آمن","إتلاف مادي للوسيط","أخرى (تُذكر أدناه)"],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"destruction.method","doubt":null,"anchor":{"label":[6],"boxes":[{"at":[6],"nth":0},{"at":[6],"nth":1},{"at":[6],"nth":2},{"at":[6],"nth":3}]}},
{"key":"f008","kind":"FIELD","label":"تفاصيل إضافية عن الطريقة (إن لزم)","hint":null,"dataType":"LONG_TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"destruction.methodDetails","doubt":null,"anchor":{"label":[7,2,2],"cell":[7,2,3]}},
{"key":"f009","kind":"SECTION","label":"ثالثاً: تفاصيل التنفيذ","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[8]}},
{"key":"f010","kind":"FIELD","label":"تاريخ الإتلاف","hint":null,"dataType":"DATE","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"destruction.doneOn","doubt":null,"anchor":{"label":[9,2,2],"cell":[9,2,3]}},
{"key":"f011","kind":"FIELD","label":"موقع الإتلاف","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"destruction.place","doubt":null,"anchor":{"label":[9,2,4],"cell":[9,2,5]}},
{"key":"f012","kind":"FIELD","label":"الجهة المنفِّذة (داخلية أو اسم المورد الخارجي)","hint":null,"dataType":"TEXT","options":[],"required":true,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"destruction.executor","doubt":null,"anchor":{"label":[9,3,2],"cell":[9,3,3]}},
{"key":"f013","kind":"SECTION","label":"رابعاً: الإقرار","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[10]}},
{"key":"f014","kind":"DECLARATION","label":"نُقِرّ نحن الموقّعون أدناه بأن الدفعة الموصوفة أعلاه قد أُتلِفت بأمان بما يتوافق مع معيار الحفظ والإتلاف الآمن للبيانات، وأنه يتعذر استرجاع أو إعادة بناء البيانات المُتلَفة.","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[11]}},
{"key":"f015","kind":"SECTION","label":"التوقيعات","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[12]}},
{"key":"f016","kind":"TEXT","label":"الموظف / المورد المنفِّذ — مدير الدائرة (مُصادِق) — مسؤول حماية البيانات (اعتماد نهائي)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[13,2,1]}},
{"key":"f017","kind":"FIELD","label":"الاسم","hint":"الموظف / المورد المنفِّذ","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"destruction.executorSigner.name","doubt":null,"anchor":{"label":[13,3,2,1],"blank":{"at":[13,3,2,1],"nth":0}}},
{"key":"f018","kind":"SIGNATURE","label":"التوقيع","hint":"الموظف / المورد المنفِّذ","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[13,3,2,1],"blank":{"at":[13,3,2,1],"nth":1}}},
{"key":"f019","kind":"FIELD","label":"التاريخ","hint":"الموظف / المورد المنفِّذ","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"destruction.executorSigner.date","doubt":null,"anchor":{"label":[13,3,2,1],"blank":{"at":[13,3,2,1],"nth":2}}},
{"key":"f020","kind":"FIELD","label":"الاسم","hint":"مدير الدائرة (مُصادِق)","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"destruction.manager.name","doubt":null,"anchor":{"label":[13,3,3,1],"blank":{"at":[13,3,3,1],"nth":0}}},
{"key":"f021","kind":"SIGNATURE","label":"التوقيع","hint":"مدير الدائرة (مُصادِق)","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[13,3,3,1],"blank":{"at":[13,3,3,1],"nth":1}}},
{"key":"f022","kind":"FIELD","label":"التاريخ","hint":"مدير الدائرة (مُصادِق)","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"destruction.manager.date","doubt":null,"anchor":{"label":[13,3,3,1],"blank":{"at":[13,3,3,1],"nth":2}}},
{"key":"f023","kind":"FIELD","label":"الاسم","hint":"مسؤول حماية البيانات (اعتماد نهائي)","dataType":"TEXT","options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":"officer.name","doubt":null,"anchor":{"label":[13,3,4,1],"blank":{"at":[13,3,4,1],"nth":0}}},
{"key":"f024","kind":"SIGNATURE","label":"التوقيع","hint":"مسؤول حماية البيانات (اعتماد نهائي)","dataType":null,"options":[],"required":false,"groupKey":null,"grade":"CONFIDENTIAL","gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[13,3,4,1],"blank":{"at":[13,3,4,1],"nth":1}}},
{"key":"f025","kind":"FIELD","label":"التاريخ","hint":"مسؤول حماية البيانات (اعتماد نهائي)","dataType":"DATE","options":[],"required":false,"groupKey":null,"grade":"INTERNAL","gradeFloor":null,"meaning":"officer.date","doubt":null,"anchor":{"label":[13,3,4,1],"blank":{"at":[13,3,4,1],"nth":2}}},
{"key":"f026","kind":"TEXT","label":"مرجع الإجراء ذي العلاقة: إجراء الإتلاف الآمن (PRIV-SOP-08)","hint":null,"dataType":null,"options":[],"required":false,"groupKey":null,"grade":null,"gradeFloor":null,"meaning":null,"doubt":null,"anchor":{"label":[14]}}]}]
$forms$::jsonb $fn$;

-- Motor to the motor lines, health to the medical line, life to the life lines, general to the others.
CREATE FUNCTION "office_form_of_line"(p_code text, p_category text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p_code LIKE 'MOTOR\_%' THEN 'MOTOR' WHEN p_code = 'MEDICAL_HEALTH' THEN 'HEALTH'
              WHEN p_category = 'LIFE' THEN 'LIFE' ELSE 'GENERAL' END
$$;

-- Gives one office the fourteen, and ties the four to the lines that have no tie yet. It may run again at
-- any time: what the office changed, hid, switched off or tied otherwise is left as it is.
CREATE FUNCTION "plant_office_forms"(p_org text) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE def jsonb; v_form text; v_version text; planted integer := 0;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "Organization" WHERE "id" = p_org AND "type" = 'BROKERAGE_OFFICE') THEN RETURN 0; END IF;
  FOR def IN SELECT value FROM jsonb_array_elements("office_form_defaults"()) LOOP
    v_form := NULL;
    INSERT INTO "OfficeForm" ("id", "organizationId", "name", "origin", "defaultKey", "purpose")
    VALUES (gen_random_uuid()::text, p_org, def ->> 'name', 'DEFAULT', def ->> 'defaultKey', (def ->> 'purpose')::"OfficeFormPurpose")
    ON CONFLICT ("organizationId", "defaultKey") DO NOTHING RETURNING "id" INTO v_form;
    IF v_form IS NOT NULL THEN
      planted := planted + 1;
      INSERT INTO "OfficeFormVersion" ("id", "organizationId", "formId", "version", "title", "subtitle", "headerText", "footerText", "builtInPaper")
      VALUES (gen_random_uuid()::text, p_org, v_form, 1, def ->> 'title', def ->> 'subtitle', def ->> 'headerText', def ->> 'footerText', def ->> 'defaultKey')
      RETURNING "id" INTO v_version;
      INSERT INTO "OfficeFormItem" ("id", "organizationId", "versionId", "key", "position", "kind", "label", "hint", "dataType", "options",
                                    "required", "groupKey", "grade", "gradeFloor", "meaning", "anchor")
      SELECT gen_random_uuid()::text, p_org, v_version, i.value ->> 'key', i.ordinality, (i.value ->> 'kind')::"OfficeFormItemKind",
             i.value ->> 'label', i.value ->> 'hint', (i.value ->> 'dataType')::"OfficeFormFieldType",
             ARRAY(SELECT jsonb_array_elements_text(i.value -> 'options')), (i.value ->> 'required')::boolean, i.value ->> 'groupKey',
             (i.value ->> 'grade')::"DataClassification", (i.value ->> 'gradeFloor')::"DataClassification", i.value ->> 'meaning', i.value -> 'anchor'
        FROM jsonb_array_elements(def -> 'items') WITH ORDINALITY AS i;
      UPDATE "OfficeFormVersion" SET "state" = 'ACTIVE', "activatedAt" = CURRENT_TIMESTAMP WHERE "id" = v_version;
      INSERT INTO "OfficeFormUse" ("id", "organizationId", "formId", "operation")
      SELECT gen_random_uuid()::text, p_org, v_form, o.value::"FormOperation" FROM jsonb_array_elements_text(def -> 'operations') AS o;
    ELSE
      SELECT "id" INTO v_form FROM "OfficeForm" WHERE "organizationId" = p_org AND "defaultKey" = def ->> 'defaultKey';
    END IF;
    IF def ->> 'purpose' = 'APPLICATION' THEN
      INSERT INTO "OfficeFormUse" ("id", "organizationId", "formId", "applicationKind", "insuranceLineId")
      SELECT gen_random_uuid()::text, p_org, v_form, k.kind, l."id"
        FROM "InsuranceLine" l CROSS JOIN (VALUES ('NEW'::"ApplicationKind"), ('RENEWAL'), ('CHANGE')) AS k (kind)
       WHERE "office_form_of_line"(l."code", l."category"::text) = def ->> 'defaultKey'
      ON CONFLICT ("formId", "applicationKind", "insuranceLineId") DO NOTHING;
    END IF;
  END LOOP;
  RETURN planted;
END $$;

DO $$
DECLARE o record; n integer := 0;
BEGIN
  FOR o IN SELECT "id" FROM "Organization" WHERE "type" = 'BROKERAGE_OFFICE' LOOP
    PERFORM set_config('app.current_org_id', o."id", true);
    n := n + "plant_office_forms"(o."id");
  END LOOP;
  PERFORM set_config('app.current_org_id', '', true);
  RAISE NOTICE 'closing 1: % forms given to the offices that existed', n;
END $$;
