-- CreateEnum
CREATE TYPE "RegulatedCapacity" AS ENUM ('NATURAL_BROKER', 'BUSINESS_MANAGER', 'PRACTITIONER', 'APPROVED_EMPLOYEE');

-- CreateEnum
CREATE TYPE "QualificationLevel" AS ENUM ('SECONDARY', 'BACHELOR', 'POSTGRADUATE', 'PROFESSIONAL_CERTIFICATE');

-- CreateEnum
CREATE TYPE "ExperienceKind" AS ENUM ('TECHNICAL_WORK', 'GENERAL_MANAGER', 'DEPUTY_OR_DEPARTMENT_HEAD');

-- CreateEnum
CREATE TYPE "ExamOutcome" AS ENUM ('PASSED', 'FAILED', 'EXEMPT');

-- CreateEnum
CREATE TYPE "ExamExemptionGround" AS ENUM ('FORMERLY_APPROVED_WITHIN_THREE_YEARS', 'FORMERLY_APPROVED_THREE_TO_TEN_YEARS', 'DEGREE_AND_CERTIFICATE');

-- CreateEnum
CREATE TYPE "VacantPost" AS ENUM ('BUSINESS_MANAGER', 'PRACTITIONER', 'STAFF_MEMBER');

-- CreateEnum
CREATE TYPE "DpoPlacement" AS ENUM ('INSIDE', 'OUTSIDE');

-- CreateEnum
CREATE TYPE "DpoCondition" AS ENUM ('JORDANIAN', 'GOOD_CONDUCT', 'KNOWLEDGE_OF_THE_FIELD', 'NO_CONFLICTING_DUTIES', 'REPORTS_TO_TOP_MANAGEMENT');

-- AlterTable
ALTER TABLE "EmployeeCbjApprovalBranch" ADD COLUMN     "approvedOn" DATE,
ADD COLUMN     "documentId" TEXT,
ADD COLUMN     "expiresOn" DATE;

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "jobTitleId" TEXT,
ADD COLUMN     "regulatedCapacity" "RegulatedCapacity",
ADD COLUMN     "residenceRecordedAt" TIMESTAMP(3),
ADD COLUMN     "residenceRecordedByUserId" TEXT,
ADD COLUMN     "residesInJordan" BOOLEAN,
ADD COLUMN     "worksFullTime" BOOLEAN;

-- CreateTable
CREATE TABLE "JobTitle" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "nameEn" TEXT,
    "retiredAt" TIMESTAMP(3),
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobTitle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeQualification" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "level" "QualificationLevel" NOT NULL,
    "subject" TEXT NOT NULL,
    "issuer" TEXT NOT NULL,
    "awardedOn" DATE,
    "expiresOn" DATE,
    "servesSpecialLines" BOOLEAN NOT NULL DEFAULT false,
    "documentId" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" TIMESTAMP(3),
    "withdrawnReason" TEXT,
    "withdrawnByUserId" TEXT,

    CONSTRAINT "EmployeeQualification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeExperience" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "kind" "ExperienceKind" NOT NULL,
    "employerName" TEXT NOT NULL,
    "category" "InsuranceLineCategory" NOT NULL,
    "linesNote" TEXT,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE,
    "certifiedLetterDocumentId" TEXT,
    "jobDescriptionDocumentId" TEXT,
    "socialSecurityDocumentId" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" TIMESTAMP(3),
    "withdrawnReason" TEXT,
    "withdrawnByUserId" TEXT,

    CONSTRAINT "EmployeeExperience_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeExamRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "outcome" "ExamOutcome" NOT NULL,
    "applicationOn" DATE,
    "happenedOn" DATE NOT NULL,
    "exemptionGround" "ExamExemptionGround",
    "documentId" TEXT,
    "note" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" TIMESTAMP(3),
    "withdrawnReason" TEXT,
    "withdrawnByUserId" TEXT,

    CONSTRAINT "EmployeeExamRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeYearlyDeclaration" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "declaredOn" DATE NOT NULL,
    "noExecutiveWork" BOOLEAN NOT NULL,
    "noOtherBrokerInterest" BOOLEAN NOT NULL,
    "note" TEXT,
    "textShown" TEXT NOT NULL,
    "documentId" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeYearlyDeclaration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfficeVacancy" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "post" "VacantPost" NOT NULL,
    "vacantSince" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "formerEmployeeId" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "substituteEmployeeId" TEXT,
    "substituteSince" DATE,
    "substituteDocumentId" TEXT,
    "cbjNotifiedOn" DATE,
    "cbjNoticeDocumentId" TEXT,
    "extensionApprovedOn" DATE,
    "extensionDays" INTEGER,
    "extensionDocumentId" TEXT,
    "filledOn" DATE,
    "filledByEmployeeId" TEXT,
    "filledDocumentId" TEXT,
    "withdrawnAt" TIMESTAMP(3),
    "withdrawnReason" TEXT,
    "withdrawnByUserId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OfficeVacancy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfficeVacancyLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "vacancyId" TEXT NOT NULL,
    "insuranceLineId" TEXT,
    "officeInsuranceLineId" TEXT,

    CONSTRAINT "OfficeVacancyLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataProtectionOfficer" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "placement" "DpoPlacement" NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "startedOn" DATE NOT NULL,
    "contractSignedOn" DATE,
    "contractEndsOn" DATE,
    "contractDocumentId" TEXT,
    "unitNotifiedOn" DATE,
    "unitNoticeDocumentId" TEXT,
    "endedOn" DATE,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DataProtectionOfficer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataProtectionOfficerCondition" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "officerId" TEXT NOT NULL,
    "condition" "DpoCondition" NOT NULL,
    "met" BOOLEAN NOT NULL,
    "evidence" TEXT NOT NULL,
    "documentId" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DataProtectionOfficerCondition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeHandOver" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "fromNameShown" TEXT NOT NULL,
    "toNameShown" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "moved" JSONB NOT NULL,
    "accountClosed" BOOLEAN NOT NULL DEFAULT false,
    "handedOverByUserId" TEXT NOT NULL,
    "handedOverAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeHandOver_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "JobTitle_organizationId_idx" ON "JobTitle"("organizationId");

-- CreateIndex
CREATE INDEX "EmployeeQualification_organizationId_expiresOn_idx" ON "EmployeeQualification"("organizationId", "expiresOn");

-- CreateIndex
CREATE INDEX "EmployeeQualification_employeeId_idx" ON "EmployeeQualification"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeeExperience_organizationId_idx" ON "EmployeeExperience"("organizationId");

-- CreateIndex
CREATE INDEX "EmployeeExperience_employeeId_idx" ON "EmployeeExperience"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeeExamRecord_organizationId_idx" ON "EmployeeExamRecord"("organizationId");

-- CreateIndex
CREATE INDEX "EmployeeExamRecord_employeeId_happenedOn_idx" ON "EmployeeExamRecord"("employeeId", "happenedOn");

-- CreateIndex
CREATE INDEX "EmployeeYearlyDeclaration_organizationId_year_idx" ON "EmployeeYearlyDeclaration"("organizationId", "year");

-- CreateIndex
CREATE INDEX "EmployeeYearlyDeclaration_employeeId_year_idx" ON "EmployeeYearlyDeclaration"("employeeId", "year");

-- CreateIndex
CREATE INDEX "OfficeVacancy_organizationId_filledOn_idx" ON "OfficeVacancy"("organizationId", "filledOn");

-- CreateIndex
CREATE INDEX "OfficeVacancyLine_organizationId_idx" ON "OfficeVacancyLine"("organizationId");

-- CreateIndex
CREATE INDEX "OfficeVacancyLine_vacancyId_idx" ON "OfficeVacancyLine"("vacancyId");

-- CreateIndex
CREATE INDEX "DataProtectionOfficer_organizationId_endedOn_idx" ON "DataProtectionOfficer"("organizationId", "endedOn");

-- CreateIndex
CREATE INDEX "DataProtectionOfficerCondition_organizationId_idx" ON "DataProtectionOfficerCondition"("organizationId");

-- CreateIndex
CREATE INDEX "DataProtectionOfficerCondition_officerId_condition_idx" ON "DataProtectionOfficerCondition"("officerId", "condition");

-- CreateIndex
CREATE INDEX "EmployeeHandOver_organizationId_handedOverAt_idx" ON "EmployeeHandOver"("organizationId", "handedOverAt");

-- CreateIndex
CREATE INDEX "EmployeeHandOver_fromUserId_idx" ON "EmployeeHandOver"("fromUserId");

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_jobTitleId_fkey" FOREIGN KEY ("jobTitleId") REFERENCES "JobTitle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobTitle" ADD CONSTRAINT "JobTitle_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeQualification" ADD CONSTRAINT "EmployeeQualification_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeQualification" ADD CONSTRAINT "EmployeeQualification_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeExperience" ADD CONSTRAINT "EmployeeExperience_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeExperience" ADD CONSTRAINT "EmployeeExperience_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeExamRecord" ADD CONSTRAINT "EmployeeExamRecord_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeExamRecord" ADD CONSTRAINT "EmployeeExamRecord_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeYearlyDeclaration" ADD CONSTRAINT "EmployeeYearlyDeclaration_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeYearlyDeclaration" ADD CONSTRAINT "EmployeeYearlyDeclaration_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeVacancy" ADD CONSTRAINT "OfficeVacancy_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeVacancy" ADD CONSTRAINT "OfficeVacancy_formerEmployeeId_fkey" FOREIGN KEY ("formerEmployeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeVacancy" ADD CONSTRAINT "OfficeVacancy_substituteEmployeeId_fkey" FOREIGN KEY ("substituteEmployeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeVacancy" ADD CONSTRAINT "OfficeVacancy_filledByEmployeeId_fkey" FOREIGN KEY ("filledByEmployeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeVacancyLine" ADD CONSTRAINT "OfficeVacancyLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeVacancyLine" ADD CONSTRAINT "OfficeVacancyLine_vacancyId_fkey" FOREIGN KEY ("vacancyId") REFERENCES "OfficeVacancy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeVacancyLine" ADD CONSTRAINT "OfficeVacancyLine_insuranceLineId_fkey" FOREIGN KEY ("insuranceLineId") REFERENCES "InsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeVacancyLine" ADD CONSTRAINT "OfficeVacancyLine_officeInsuranceLineId_fkey" FOREIGN KEY ("officeInsuranceLineId") REFERENCES "OfficeInsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataProtectionOfficer" ADD CONSTRAINT "DataProtectionOfficer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataProtectionOfficerCondition" ADD CONSTRAINT "DataProtectionOfficerCondition_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataProtectionOfficerCondition" ADD CONSTRAINT "DataProtectionOfficerCondition_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "DataProtectionOfficer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeHandOver" ADD CONSTRAINT "EmployeeHandOver_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeHandOver" ADD CONSTRAINT "EmployeeHandOver_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ── What a row must be ───────────────────────────────────────────────────────────────────────

-- One live title of one name in one office. Retiring frees the name.
CREATE UNIQUE INDEX "JobTitle_one_live_name_per_office"
  ON "JobTitle" ("organizationId", lower(btrim("nameAr"))) WHERE "retiredAt" IS NULL;
ALTER TABLE "JobTitle" ADD CONSTRAINT "JobTitle_has_a_name" CHECK (length(btrim("nameAr")) > 0);

ALTER TABLE "EmployeeQualification" ADD CONSTRAINT "EmployeeQualification_dates_in_order"
  CHECK ("awardedOn" IS NULL OR "expiresOn" IS NULL OR "expiresOn" >= "awardedOn");
ALTER TABLE "EmployeeExperience" ADD CONSTRAINT "EmployeeExperience_dates_in_order"
  CHECK ("endsOn" IS NULL OR "endsOn" >= "startsOn");
-- An exemption names its ground and carries its paper; a sitting of the exam has neither ground.
ALTER TABLE "EmployeeExamRecord" ADD CONSTRAINT "EmployeeExamRecord_exempt_names_its_ground"
  CHECK (("outcome" = 'EXEMPT') = ("exemptionGround" IS NOT NULL));
ALTER TABLE "EmployeeExamRecord" ADD CONSTRAINT "EmployeeExamRecord_exempt_has_its_paper"
  CHECK ("outcome" <> 'EXEMPT' OR "documentId" IS NOT NULL);
ALTER TABLE "EmployeeCbjApprovalBranch" ADD CONSTRAINT "EmployeeCbjApprovalBranch_dates_in_order"
  CHECK ("approvedOn" IS NULL OR "expiresOn" IS NULL OR "expiresOn" >= "approvedOn");
-- Declaring that he DOES do one of the two is accepted, and says what.
ALTER TABLE "EmployeeYearlyDeclaration" ADD CONSTRAINT "EmployeeYearlyDeclaration_a_yes_says_what"
  CHECK (("noExecutiveWork" AND "noOtherBrokerInterest") OR length(btrim(coalesce("note", ''))) > 0);

ALTER TABLE "OfficeVacancy" ADD CONSTRAINT "OfficeVacancy_says_why"
  CHECK (length(btrim("reason")) > 0);
ALTER TABLE "OfficeVacancy" ADD CONSTRAINT "OfficeVacancy_dates_after_it_fell_vacant"
  CHECK (("cbjNotifiedOn" IS NULL OR "cbjNotifiedOn" >= "vacantSince")
     AND ("substituteSince" IS NULL OR "substituteSince" >= "vacantSince")
     AND ("filledOn" IS NULL OR "filledOn" >= "vacantSince"));
ALTER TABLE "OfficeVacancy" ADD CONSTRAINT "OfficeVacancy_extension_is_whole"
  CHECK (("extensionApprovedOn" IS NULL) = ("extensionDays" IS NULL)
     AND ("extensionDays" IS NULL OR "extensionDays" > 0));
ALTER TABLE "OfficeVacancy" ADD CONSTRAINT "OfficeVacancy_substitute_is_somebody_else"
  CHECK ("substituteEmployeeId" IS NULL OR "formerEmployeeId" IS NULL OR "substituteEmployeeId" <> "formerEmployeeId");
ALTER TABLE "OfficeVacancyLine" ADD CONSTRAINT "OfficeVacancyLine_exactly_one_line"
  CHECK (("insuranceLineId" IS NULL) <> ("officeInsuranceLineId" IS NULL));
CREATE UNIQUE INDEX "OfficeVacancyLine_one_standard_line"
  ON "OfficeVacancyLine" ("vacancyId", "insuranceLineId") WHERE "insuranceLineId" IS NOT NULL;
CREATE UNIQUE INDEX "OfficeVacancyLine_one_office_line"
  ON "OfficeVacancyLine" ("vacancyId", "officeInsuranceLineId") WHERE "officeInsuranceLineId" IS NOT NULL;

-- One officer at a time.
CREATE UNIQUE INDEX "DataProtectionOfficer_one_serving"
  ON "DataProtectionOfficer" ("organizationId") WHERE "endedOn" IS NULL;
ALTER TABLE "DataProtectionOfficer" ADD CONSTRAINT "DataProtectionOfficer_dates_in_order"
  CHECK (("endedOn" IS NULL OR "endedOn" >= "startedOn")
     AND ("contractSignedOn" IS NULL OR "contractEndsOn" IS NULL OR "contractEndsOn" >= "contractSignedOn"));
ALTER TABLE "EmployeeHandOver" ADD CONSTRAINT "EmployeeHandOver_to_somebody_else"
  CHECK ("fromUserId" <> "toUserId");

-- ── Tenant isolation: ENABLED + FORCED, one policy each ──────────────────────────────────────

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['JobTitle','EmployeeQualification','EmployeeExperience','EmployeeExamRecord','EmployeeYearlyDeclaration','OfficeVacancy','OfficeVacancyLine','DataProtectionOfficer','DataProtectionOfficerCondition','EmployeeHandOver']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING ("organizationId" = current_setting(''app.current_org_id'', true))', t || '_tenant_isolation', t);
  END LOOP;
END $$;

-- ── Written once ─────────────────────────────────────────────────────────────────────────────

CREATE TRIGGER "EmployeeYearlyDeclaration_immutable"
  BEFORE UPDATE OR DELETE ON "EmployeeYearlyDeclaration"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();
CREATE TRIGGER "DataProtectionOfficerCondition_immutable"
  BEFORE UPDATE OR DELETE ON "DataProtectionOfficerCondition"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();
CREATE TRIGGER "EmployeeHandOver_immutable"
  BEFORE UPDATE OR DELETE ON "EmployeeHandOver"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();

-- ── Item 1: every title already typed becomes a row of its office's own list ─────────────────
--
-- Nothing is reworded and nobody's `position` changes: the list starts with the words the office
-- already uses, and each person is linked to his own.
INSERT INTO "JobTitle" ("id", "organizationId", "nameAr", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, t."organizationId", t.name, now(), now()
FROM (
  SELECT "organizationId", min(btrim("position")) AS name
  FROM "Employee"
  WHERE length(btrim(coalesce("position", ''))) > 0
  GROUP BY "organizationId", lower(btrim("position"))
) t;
UPDATE "Employee" e SET "jobTitleId" = j."id"
FROM "JobTitle" j
WHERE j."organizationId" = e."organizationId"
  AND lower(btrim(j."nameAr")) = lower(btrim(coalesce(e."position", '')));

-- ── Decision 130/4: the live «manager is the officer» declarations reach the register ─────────
--
-- The four columns stay where they are and the yellow warning reads them as before; the register
-- of declared acts now holds the same declaration, so an inspection reads one place.
INSERT INTO "DeclaredAct" ("id", "organizationId", "site", "articleRef", "articleTextShown",
  "acknowledgementTextShown", "responsibilitySentence", "reason", "permissionCode", "entity",
  "entityId", "transactionRef", "actorUserId", "actorNameShown", "actedAt")
SELECT gen_random_uuid()::text, o."id", 'OFFICE_MANAGER_HOLDS_DATA_PROTECTION', 'dpo',
  o."dpoManagerCombinedNoticeShown", o."dpoManagerCombinedNoticeShown",
  'المسؤوليةُ التنظيميةُ على المكتب', o."dpoManagerCombinedReason",
  'duty-segregation.mode.declare', 'Organization', o."id", o."id",
  u."id", coalesce(e."fullName", u."fullName"), o."dpoManagerCombinedAcknowledgedAt"
FROM "Organization" o
JOIN "User" u ON u."id" = o."dpoManagerCombinedAcknowledgedByUserId"
LEFT JOIN "Employee" e ON e."id" = u."employeeId"
WHERE length(btrim(coalesce(o."dpoManagerCombinedNoticeShown", ''))) >= 20
  AND length(btrim(coalesce(o."dpoManagerCombinedReason", ''))) >= 10;
