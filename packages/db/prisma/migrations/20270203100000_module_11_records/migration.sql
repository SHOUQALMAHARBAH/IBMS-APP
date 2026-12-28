-- MODULE 11 — RECORDS, RETENTION AND DATA PROTECTION: the tables.
-- Owner decisions 224/5, 233/2, 234, 239 and 240. Every table below is a tenant table, enabled and
-- forced. No existing table loses a row, a column or a trigger here.

-- CreateEnum
CREATE TYPE "HistoryTextSide" AS ENUM ('BEFORE', 'AFTER');

-- CreateEnum
CREATE TYPE "DeletionNoticeKind" AS ENUM ('CO_BROKERAGE_PAPER', 'IMPORT_ROW');

-- CreateEnum
CREATE TYPE "BackupDeletionDecision" AS ENUM ('APPROVED', 'REFUSED');

-- CreateEnum
CREATE TYPE "DpiaLikelihood" AS ENUM ('LOW', 'POSSIBLE', 'LIKELY');

-- CreateEnum
CREATE TYPE "DpiaSeverity" AS ENUM ('MINOR', 'MAJOR', 'SEVERE');

-- CreateEnum
CREATE TYPE "DpiaLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "DpiaMeasureEffect" AS ENUM ('ELIMINATED', 'REDUCED', 'ACCEPTED');

-- CreateEnum
CREATE TYPE "DpiaSignatureRow" AS ENUM ('MEASURES_APPROVED', 'RESIDUAL_RISKS_APPROVED', 'OFFICER_RECOMMENDATION', 'RECOMMENDATION_ADOPTED', 'RESULTS_REVIEWED', 'KEPT_UNDER_REVIEW');

-- CreateEnum
CREATE TYPE "IncidentNoticeParty" AS ENUM ('PEOPLE_CONCERNED', 'DATA_PROTECTION_UNIT', 'CBJ', 'NCSC');

-- CreateEnum
CREATE TYPE "OfficeExportFormat" AS ENUM ('EXCEL', 'CSV');

-- AlterEnum
ALTER TYPE "ConsentPurpose" ADD VALUE 'KEEPING_RECORDS_LONGER';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DsrType" ADD VALUE 'RESTRICTION';
ALTER TYPE "DsrType" ADD VALUE 'CONSENT_WITHDRAWAL';

-- AlterEnum
ALTER TYPE "DocumentCategory" ADD VALUE 'OFFICE_DATA_EXPORT';

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "blockedOn" DATE,
ADD COLUMN     "customerNumber" INTEGER,
ADD COLUMN     "identityErasedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "IncidentReport" ADD COLUMN     "discoveredAt" TIMESTAMP(3),
ADD COLUMN     "seriousHarmLikely" BOOLEAN,
ADD COLUMN     "seriousHarmReason" TEXT;

-- AlterTable
ALTER TABLE "ConsentRecord" ADD COLUMN     "statedPurpose" TEXT,
ADD COLUMN     "validUntil" DATE;

-- AlterTable
ALTER TABLE "DisposalBatch" ADD COLUMN     "managerApprovedByUserId" TEXT;

-- AlterTable
ALTER TABLE "DocumentContent" ADD COLUMN     "erasedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "LegacyImportIssue" ADD COLUMN     "cellsDeletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "OfficeRegulatorySetting" ADD COLUMN     "dataExportAvailableDays" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "dataExportFormat" "OfficeExportFormat" NOT NULL DEFAULT 'EXCEL';

-- CreateTable
CREATE TABLE "RecordHistoryText" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "auditLogEntryId" TEXT NOT NULL,
    "customerId" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "aboutIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "field" TEXT NOT NULL,
    "side" "HistoryTextSide" NOT NULL,
    "textEnc" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecordHistoryText_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerReturn" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerReturn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DisposalBatchItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "disposalBatchId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelledAt" TIMESTAMP(3),
    "cancelledByUserId" TEXT,
    "cancelReason" TEXT,
    "executedAt" TIMESTAMP(3),
    "executedSummary" JSONB,
    "oldAuditRowsRemaining" INTEGER,

    CONSTRAINT "DisposalBatchItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecordDeletionNotice" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" "DeletionNoticeKind" NOT NULL,
    "coBrokeragePaperId" TEXT,
    "importIssueId" TEXT,
    "notifiedUserId" TEXT,
    "writtenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecordDeletionNotice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoBrokeragePaper" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "uploadedByUserId" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "CoBrokeragePaper_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReplacedMedicalReport" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "replacedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "replacedByUserId" TEXT NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ReplacedMedicalReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ErasedRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "erasedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ledgeredAt" TIMESTAMP(3),

    CONSTRAINT "ErasedRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BackupDeletionRequest" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "backupReference" TEXT NOT NULL,
    "backupTakenOn" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "requestedByUserId" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decision" "BackupDeletionDecision",
    "decisionReason" TEXT,
    "decidedByUserId" TEXT,
    "decidedAt" TIMESTAMP(3),
    "combinedDutyActId" TEXT,

    CONSTRAINT "BackupDeletionRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DpiaAssessment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "controllerName" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "controllerPhones" TEXT,
    "controllerEmail" TEXT,
    "officerName" TEXT,
    "officerPhones" TEXT,
    "officerEmail" TEXT,
    "need" TEXT,
    "processingNature" TEXT,
    "processingScope" TEXT,
    "processingContext" TEXT,
    "processingPurposes" TEXT,
    "consultation" TEXT,
    "complianceProcedures" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DpiaAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DpiaRisk" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "likelihood" "DpiaLikelihood" NOT NULL,
    "severity" "DpiaSeverity" NOT NULL,
    "result" "DpiaLevel" NOT NULL,

    CONSTRAINT "DpiaRisk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DpiaMeasure" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "riskNature" TEXT NOT NULL,
    "measures" TEXT NOT NULL,
    "effect" "DpiaMeasureEffect" NOT NULL,
    "residualRisk" "DpiaLevel" NOT NULL,
    "approved" BOOLEAN NOT NULL,

    CONSTRAINT "DpiaMeasure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DpiaSignature" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "row" "DpiaSignatureRow" NOT NULL,
    "signedByUserId" TEXT NOT NULL,
    "nameShown" TEXT NOT NULL,
    "jobShown" TEXT NOT NULL,
    "notes" TEXT,
    "summary" TEXT,
    "signedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "combinedDutyActId" TEXT,

    CONSTRAINT "DpiaSignature_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IncidentNotice" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "incidentReportId" TEXT NOT NULL,
    "party" "IncidentNoticeParty" NOT NULL,
    "givenAt" TIMESTAMP(3) NOT NULL,
    "channel" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IncidentNotice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfficeDataExport" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "format" "OfficeExportFormat" NOT NULL,
    "reason" TEXT NOT NULL,
    "contents" JSONB NOT NULL,
    "availableUntil" DATE NOT NULL,
    "requestedByUserId" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),

    CONSTRAINT "OfficeDataExport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfficeDataExportPart" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "exportId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,

    CONSTRAINT "OfficeDataExportPart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataSubjectRequestOutcome" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "dsrId" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "touched" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DataSubjectRequestOutcome_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RecordHistoryText_organizationId_idx" ON "RecordHistoryText"("organizationId");

-- CreateIndex
CREATE INDEX "RecordHistoryText_aboutIds_idx" ON "RecordHistoryText" USING GIN ("aboutIds");

-- CreateIndex
CREATE INDEX "RecordHistoryText_auditLogEntryId_idx" ON "RecordHistoryText"("auditLogEntryId");

-- CreateIndex
CREATE INDEX "RecordHistoryText_entityType_entityId_idx" ON "RecordHistoryText"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "RecordHistoryText_customerId_idx" ON "RecordHistoryText"("customerId");

-- CreateIndex
CREATE INDEX "CustomerReturn_organizationId_idx" ON "CustomerReturn"("organizationId");

-- CreateIndex
CREATE INDEX "CustomerReturn_customerId_recordedAt_idx" ON "CustomerReturn"("customerId", "recordedAt" DESC);

-- CreateIndex
CREATE INDEX "DisposalBatchItem_organizationId_idx" ON "DisposalBatchItem"("organizationId");

-- CreateIndex
CREATE INDEX "DisposalBatchItem_customerId_idx" ON "DisposalBatchItem"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "DisposalBatchItem_disposalBatchId_customerId_key" ON "DisposalBatchItem"("disposalBatchId", "customerId");

-- CreateIndex
CREATE UNIQUE INDEX "RecordDeletionNotice_coBrokeragePaperId_key" ON "RecordDeletionNotice"("coBrokeragePaperId");

-- CreateIndex
CREATE UNIQUE INDEX "RecordDeletionNotice_importIssueId_key" ON "RecordDeletionNotice"("importIssueId");

-- CreateIndex
CREATE INDEX "RecordDeletionNotice_organizationId_idx" ON "RecordDeletionNotice"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "CoBrokeragePaper_documentId_key" ON "CoBrokeragePaper"("documentId");

-- CreateIndex
CREATE INDEX "CoBrokeragePaper_organizationId_idx" ON "CoBrokeragePaper"("organizationId");

-- CreateIndex
CREATE INDEX "CoBrokeragePaper_customerId_idx" ON "CoBrokeragePaper"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "ReplacedMedicalReport_documentId_key" ON "ReplacedMedicalReport"("documentId");

-- CreateIndex
CREATE INDEX "ReplacedMedicalReport_organizationId_idx" ON "ReplacedMedicalReport"("organizationId");

-- CreateIndex
CREATE INDEX "ReplacedMedicalReport_customerId_idx" ON "ReplacedMedicalReport"("customerId");

-- CreateIndex
CREATE INDEX "ErasedRecord_organizationId_idx" ON "ErasedRecord"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "ErasedRecord_kind_recordId_key" ON "ErasedRecord"("kind", "recordId");

-- CreateIndex
CREATE INDEX "BackupDeletionRequest_organizationId_requestedAt_idx" ON "BackupDeletionRequest"("organizationId", "requestedAt" DESC);

-- CreateIndex
CREATE INDEX "BackupDeletionRequest_combinedDutyActId_idx" ON "BackupDeletionRequest"("combinedDutyActId");

-- CreateIndex
CREATE INDEX "DpiaAssessment_organizationId_createdAt_idx" ON "DpiaAssessment"("organizationId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "DpiaRisk_organizationId_idx" ON "DpiaRisk"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "DpiaRisk_assessmentId_position_key" ON "DpiaRisk"("assessmentId", "position");

-- CreateIndex
CREATE INDEX "DpiaMeasure_organizationId_idx" ON "DpiaMeasure"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "DpiaMeasure_assessmentId_position_key" ON "DpiaMeasure"("assessmentId", "position");

-- CreateIndex
CREATE INDEX "DpiaSignature_organizationId_idx" ON "DpiaSignature"("organizationId");

-- CreateIndex
CREATE INDEX "DpiaSignature_combinedDutyActId_idx" ON "DpiaSignature"("combinedDutyActId");

-- CreateIndex
CREATE UNIQUE INDEX "DpiaSignature_assessmentId_row_key" ON "DpiaSignature"("assessmentId", "row");

-- CreateIndex
CREATE INDEX "IncidentNotice_organizationId_idx" ON "IncidentNotice"("organizationId");

-- CreateIndex
CREATE INDEX "IncidentNotice_incidentReportId_idx" ON "IncidentNotice"("incidentReportId");

-- CreateIndex
CREATE INDEX "OfficeDataExport_organizationId_requestedAt_idx" ON "OfficeDataExport"("organizationId", "requestedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "OfficeDataExportPart_documentId_key" ON "OfficeDataExportPart"("documentId");

-- CreateIndex
CREATE INDEX "OfficeDataExportPart_organizationId_idx" ON "OfficeDataExportPart"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "OfficeDataExportPart_exportId_position_key" ON "OfficeDataExportPart"("exportId", "position");

-- CreateIndex
CREATE INDEX "DataSubjectRequestOutcome_organizationId_idx" ON "DataSubjectRequestOutcome"("organizationId");

-- CreateIndex
CREATE INDEX "DataSubjectRequestOutcome_dsrId_idx" ON "DataSubjectRequestOutcome"("dsrId");


-- AddForeignKey
ALTER TABLE "RecordHistoryText" ADD CONSTRAINT "RecordHistoryText_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordHistoryText" ADD CONSTRAINT "RecordHistoryText_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerReturn" ADD CONSTRAINT "CustomerReturn_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerReturn" ADD CONSTRAINT "CustomerReturn_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DisposalBatchItem" ADD CONSTRAINT "DisposalBatchItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DisposalBatchItem" ADD CONSTRAINT "DisposalBatchItem_disposalBatchId_fkey" FOREIGN KEY ("disposalBatchId") REFERENCES "DisposalBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DisposalBatchItem" ADD CONSTRAINT "DisposalBatchItem_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordDeletionNotice" ADD CONSTRAINT "RecordDeletionNotice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordDeletionNotice" ADD CONSTRAINT "RecordDeletionNotice_coBrokeragePaperId_fkey" FOREIGN KEY ("coBrokeragePaperId") REFERENCES "CoBrokeragePaper"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordDeletionNotice" ADD CONSTRAINT "RecordDeletionNotice_importIssueId_fkey" FOREIGN KEY ("importIssueId") REFERENCES "LegacyImportIssue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoBrokeragePaper" ADD CONSTRAINT "CoBrokeragePaper_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoBrokeragePaper" ADD CONSTRAINT "CoBrokeragePaper_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoBrokeragePaper" ADD CONSTRAINT "CoBrokeragePaper_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReplacedMedicalReport" ADD CONSTRAINT "ReplacedMedicalReport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReplacedMedicalReport" ADD CONSTRAINT "ReplacedMedicalReport_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReplacedMedicalReport" ADD CONSTRAINT "ReplacedMedicalReport_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ErasedRecord" ADD CONSTRAINT "ErasedRecord_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackupDeletionRequest" ADD CONSTRAINT "BackupDeletionRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackupDeletionRequest" ADD CONSTRAINT "BackupDeletionRequest_combinedDutyActId_fkey" FOREIGN KEY ("combinedDutyActId") REFERENCES "CombinedDutyAct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DpiaAssessment" ADD CONSTRAINT "DpiaAssessment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DpiaRisk" ADD CONSTRAINT "DpiaRisk_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DpiaRisk" ADD CONSTRAINT "DpiaRisk_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "DpiaAssessment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DpiaMeasure" ADD CONSTRAINT "DpiaMeasure_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DpiaMeasure" ADD CONSTRAINT "DpiaMeasure_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "DpiaAssessment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DpiaSignature" ADD CONSTRAINT "DpiaSignature_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DpiaSignature" ADD CONSTRAINT "DpiaSignature_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "DpiaAssessment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DpiaSignature" ADD CONSTRAINT "DpiaSignature_combinedDutyActId_fkey" FOREIGN KEY ("combinedDutyActId") REFERENCES "CombinedDutyAct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncidentNotice" ADD CONSTRAINT "IncidentNotice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncidentNotice" ADD CONSTRAINT "IncidentNotice_incidentReportId_fkey" FOREIGN KEY ("incidentReportId") REFERENCES "IncidentReport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeDataExport" ADD CONSTRAINT "OfficeDataExport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeDataExportPart" ADD CONSTRAINT "OfficeDataExportPart_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeDataExportPart" ADD CONSTRAINT "OfficeDataExportPart_exportId_fkey" FOREIGN KEY ("exportId") REFERENCES "OfficeDataExport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeDataExportPart" ADD CONSTRAINT "OfficeDataExportPart_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSubjectRequestOutcome" ADD CONSTRAINT "DataSubjectRequestOutcome_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSubjectRequestOutcome" ADD CONSTRAINT "DataSubjectRequestOutcome_dsrId_fkey" FOREIGN KEY ("dsrId") REFERENCES "DataSubjectRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- THE CUSTOMER'S NUMBER (owner decision 240/8): 1, 2, 3… inside one office
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Existing customers take theirs in the order they were created; the id breaks a tie so that two
-- databases built from the same rows agree.
WITH numbered AS (
  SELECT "id", row_number() OVER (PARTITION BY "organizationId" ORDER BY "createdAt", "id") AS n
    FROM "Customer"
)
UPDATE "Customer" c SET "customerNumber" = numbered.n FROM numbered WHERE numbered."id" = c."id";

INSERT INTO "OfficeCounter" ("organizationId", "kind", "year", "lastValue")
SELECT "organizationId", 'CUSTOMER', 0, max("customerNumber") FROM "Customer" GROUP BY "organizationId";

ALTER TABLE "Customer" ALTER COLUMN "customerNumber" SET NOT NULL;
-- CreateIndex
CREATE UNIQUE INDEX "Customer_organizationId_customerNumber_key" ON "Customer"("organizationId", "customerNumber");

-- Drawn inside the insert, on the office's own counter row: two people creating at once wait for
-- each other there and get two numbers. A number sent by the caller is not taken.
CREATE FUNCTION "Customer_assign_number"() RETURNS trigger AS $$
DECLARE
  n INTEGER;
BEGIN
  INSERT INTO "OfficeCounter" ("organizationId", "kind", "year", "lastValue")
  VALUES (NEW."organizationId", 'CUSTOMER', 0, 1)
  ON CONFLICT ("organizationId", "kind", "year")
  DO UPDATE SET "lastValue" = "OfficeCounter"."lastValue" + 1
  RETURNING "lastValue" INTO n;
  NEW."customerNumber" := n;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "Customer_assign_number"
  BEFORE INSERT ON "Customer"
  FOR EACH ROW EXECUTE FUNCTION "Customer_assign_number"();

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- WHAT IS TRUE OF THESE ROWS WHOEVER WRITES THEM
-- ─────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE "CustomerReturn" ADD CONSTRAINT "CustomerReturn_reason_written" CHECK (length(btrim("reason")) >= 10);
ALTER TABLE "DisposalBatchItem" ADD CONSTRAINT "DisposalBatchItem_cancel_is_whole"
  CHECK (("cancelledAt" IS NULL AND "cancelledByUserId" IS NULL AND "cancelReason" IS NULL)
      OR ("cancelledAt" IS NOT NULL AND "cancelledByUserId" IS NOT NULL AND length(btrim("cancelReason")) >= 10));
ALTER TABLE "DisposalBatchItem" ADD CONSTRAINT "DisposalBatchItem_cancelled_is_not_executed"
  CHECK ("cancelledAt" IS NULL OR "executedAt" IS NULL);
ALTER TABLE "RecordDeletionNotice" ADD CONSTRAINT "RecordDeletionNotice_names_one_record"
  CHECK (("kind" = 'CO_BROKERAGE_PAPER' AND "coBrokeragePaperId" IS NOT NULL AND "importIssueId" IS NULL)
      OR ("kind" = 'IMPORT_ROW' AND "importIssueId" IS NOT NULL AND "coBrokeragePaperId" IS NULL));
ALTER TABLE "ErasedRecord" ADD CONSTRAINT "ErasedRecord_kind_known"
  CHECK ("kind" IN ('CUSTOMER', 'MEDICAL_REPORT', 'CO_BROKERAGE_PAPER'));
ALTER TABLE "BackupDeletionRequest" ADD CONSTRAINT "BackupDeletionRequest_reason_written"
  CHECK (length(btrim("reason")) >= 10);
ALTER TABLE "BackupDeletionRequest" ADD CONSTRAINT "BackupDeletionRequest_decision_is_whole"
  CHECK (("decision" IS NULL AND "decidedByUserId" IS NULL AND "decidedAt" IS NULL)
      OR ("decision" IS NOT NULL AND "decidedByUserId" IS NOT NULL AND "decidedAt" IS NOT NULL
          AND ("decision" = 'APPROVED' OR length(btrim(COALESCE("decisionReason", ''))) >= 10)));
ALTER TABLE "BackupDeletionRequest" ADD CONSTRAINT "BackupDeletionRequest_maker_checker_distinct"
  CHECK ("decidedByUserId" IS NULL OR "decidedByUserId" <> "requestedByUserId" OR "combinedDutyActId" IS NOT NULL);
ALTER TABLE "IncidentNotice" ADD CONSTRAINT "IncidentNotice_says_what_was_told"
  CHECK (length(btrim("text")) > 0 AND length(btrim("channel")) > 0);
ALTER TABLE "IncidentReport" ADD CONSTRAINT "IncidentReport_serious_harm_has_reason"
  CHECK ("seriousHarmLikely" IS NULL OR length(btrim(COALESCE("seriousHarmReason", ''))) >= 10);
ALTER TABLE "DataSubjectRequestOutcome" ADD CONSTRAINT "DataSubjectRequestOutcome_known_and_reasoned"
  CHECK ("outcome" IN ('DONE', 'PARTLY_DONE', 'REFUSED') AND length(btrim("reason")) >= 10);
ALTER TABLE "OfficeDataExport" ADD CONSTRAINT "OfficeDataExport_reason_written"
  CHECK (length(btrim("reason")) >= 10);
ALTER TABLE "OfficeRegulatorySetting" ADD CONSTRAINT "OfficeRegulatorySetting_export_days"
  CHECK ("dataExportAvailableDays" BETWEEN 1 AND 365);

-- The bytes may go, under a rule; then the row says when, and its size and digest stay as they were.
ALTER TABLE "DocumentContent" DROP CONSTRAINT "DocumentContent_byteSize_is_the_real_length";
ALTER TABLE "DocumentContent" ADD CONSTRAINT "DocumentContent_byteSize_is_the_real_length"
  CHECK (("erasedAt" IS NULL AND "byteSize" = octet_length("bytes"))
      OR ("erasedAt" IS NOT NULL AND octet_length("bytes") = 0));

-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- TENANT ISOLATION
-- ─────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'RecordHistoryText',
    'CustomerReturn',
    'DisposalBatchItem',
    'RecordDeletionNotice',
    'CoBrokeragePaper',
    'ReplacedMedicalReport',
    'ErasedRecord',
    'BackupDeletionRequest',
    'DpiaAssessment',
    'DpiaRisk',
    'DpiaMeasure',
    'DpiaSignature',
    'IncidentNotice',
    'OfficeDataExport',
    'OfficeDataExportPart',
    'DataSubjectRequestOutcome'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING ("organizationId" = current_setting(''app.current_org_id'', true))', t || '_tenant_isolation', t);
  END LOOP;
END $$;
