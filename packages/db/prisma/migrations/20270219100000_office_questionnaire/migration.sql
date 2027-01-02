-- Owner decision 252 item 1 — the office's own questionnaire in the needs assessment, by versions.
CREATE TABLE "NeedsQuestionnaireVersion" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "customerKind" "CustomerType" NOT NULL,
  "number" INTEGER NOT NULL,
  "questions" JSONB NOT NULL,
  "publishedByUserId" TEXT,
  "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NeedsQuestionnaireVersion_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "NeedsQuestionnaireVersion_has_questions" CHECK (jsonb_typeof("questions") = 'array' AND jsonb_array_length("questions") > 0 AND "number" >= 0),
  CONSTRAINT "NeedsQuestionnaireVersion_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "NeedsQuestionnaireVersion_organizationId_customerKind_numbe_key" ON "NeedsQuestionnaireVersion"("organizationId", "customerKind", "number");
ALTER TABLE "NeedsQuestionnaireVersion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "NeedsQuestionnaireVersion" FORCE ROW LEVEL SECURITY;
CREATE POLICY "NeedsQuestionnaireVersion_tenant_isolation" ON "NeedsQuestionnaireVersion" USING ("organizationId" = current_setting('app.current_org_id', true));
CREATE TRIGGER "NeedsQuestionnaireVersion_immutable"
  BEFORE UPDATE OR DELETE ON "NeedsQuestionnaireVersion"
  FOR EACH ROW EXECUTE FUNCTION "module10_record_is_immutable"();

ALTER TABLE "NeedsAssessment" ADD COLUMN "questionnaireVersionId" TEXT;
ALTER TABLE "NeedsAssessment" ADD CONSTRAINT "NeedsAssessment_questionnaireVersionId_fkey"
  FOREIGN KEY ("questionnaireVersionId") REFERENCES "NeedsQuestionnaireVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "NeedsAssessment_questionnaireVersionId_idx" ON "NeedsAssessment"("questionnaireVersionId");
-- An assessment stays on the questions it was asked.
CREATE FUNCTION needs_assessment_keeps_its_questions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'an assessment stays on the questions it was asked' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "NeedsAssessment_keeps_its_questions" BEFORE UPDATE OF "questionnaireVersionId" ON "NeedsAssessment"
  FOR EACH ROW WHEN (OLD."questionnaireVersionId" IS DISTINCT FROM NEW."questionnaireVersionId")
  EXECUTE FUNCTION needs_assessment_keeps_its_questions();
