-- ---------------------------------------------------------------------------------------------
-- MESSAGE 74 ROW 1 — THE ONBOARDING WIZARD'S DRAFT, SO A STEP IS SAVED AS SHE GOES.
--
-- Message 70, verbatim: «Customer onboarding (individual or company): a wizard with free
-- navigation — «السابق» / «التالي» and a step list she can click in any order, each step saved as
-- she goes; the last button is the only one that creates the customer and starts KYC.»
--
-- 🔴 WHY THIS IS A TABLE AND NOT BROWSER STORAGE. The wizard collects `nationalId`, the contact
-- pair, and for a company every UBO's national ID — which `meta/lex/sensitive-data-handling.md`
-- puts in the Highly Confidential tier BY NAME («UBO/beneficiary data», «scanned national ID»),
-- and whose rationale refuses «an unencrypted, wide-retention, wide-access channel». Browser
-- storage is all three at once: unencrypted, persistent until something clears it, and readable by
-- any script on the origin.
--
-- ⛔ AND A TAB-SCOPED STORE COULD NOT SERVE THE REQUEST EITHER. Her own walk says
--    «بعدها ع رواق بعبي الملف الشخصي» — «later, at leisure, I fill in the profile» — which is across
--    sessions and across machines. `sessionStorage` dies with the tab and would have passed a
--    reload test while failing the sentence that asked for it.
--
-- ## THE WHOLE PAYLOAD IS ONE ENCRYPTED COLUMN
--
-- `payloadEnc` carries the entire half-filled form through `ENCRYPTED_FIELDS` (purpose `pii`,
-- AES-256-GCM) rather than mirroring `Customer`'s three `*Enc` columns beside a Json blob holding
-- the rest. ⟶ Mirroring would leave every UBO's national ID in the clear INSIDE that Json, because
-- the register encrypts COLUMNS and a nested array is not one. A draft is only ever read whole, by
-- the one person filling it, so there is nothing to query inside it and nothing traded away.
--
-- ## ⚠️ THE RLS IS IN THE SAME MIGRATION THAT CREATES THE TABLE, AND THAT IS THE POINT
--
-- `TENANT_SCOPED_MODELS` is derived from the DMMF — a model is tenant-scoped iff it carries
-- `organizationId` — so this table is tenant-scoped the moment it exists, and `ibms_app` holds
-- full DML on it through the blanket grant. Message 73 row 20 is the measured reason this is not
-- left to a follow-up: `OrganizationWorkingWeek` shipped with `organizationId` and NO policy at
-- all, one office could read and write another office's working week, and nothing but
-- `scripts/from-empty.sh` could see it — because a spec runs as ONE office and a missing tenant
-- filter is invisible from inside one.
--
-- ## ⛔ `createdByUserId` IS A PLAIN FOREIGN KEY, AND THE ALTERNATIVE WAS MEASURED
--
-- The `*_same_org_fkey` shape — `(childId, organizationId)` against a parent's `(id,
-- organizationId)` — is what stops a row naming another office's record. Measured: there is NO
-- unique index on `User("id", "organizationId")` and NOT ONE table in this schema uses User as a
-- composite FK target, so the first one would mean adding an index to a core table for a draft.
--
-- ⟶ The boundary is held by the two things that already hold it: RLS makes the row invisible and
--   unwritable outside its own office, and the service takes `createdByUserId` from the
--   AUTHENTICATED SESSION rather than from the request body, so a foreign id cannot be supplied.
-- ---------------------------------------------------------------------------------------------

CREATE TABLE "CustomerOnboardingDraft" (
    "id"              TEXT NOT NULL,
    "organizationId"  TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    -- Nullable because step 1 IS the type question: a draft may exist before it is answered, which
    -- is the state «she opened the wizard and typed a document reference first».
    "customerType"    "CustomerType",
    "payloadEnc"      TEXT NOT NULL,
    "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"       TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CustomerOnboardingDraft_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "CustomerOnboardingDraft"
  ADD CONSTRAINT "CustomerOnboardingDraft_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CustomerOnboardingDraft"
  ADD CONSTRAINT "CustomerOnboardingDraft_createdByUserId_fkey"
  FOREIGN KEY ("createdByUserId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- ONE DRAFT PER PERSON PER OFFICE. This wizard fills one customer at a time, and a LIST of drafts
-- would be a second inbox nobody asked for. Re-opening the wizard resumes the one draft.
CREATE UNIQUE INDEX "CustomerOnboardingDraft_organizationId_createdByUserId_key"
  ON "CustomerOnboardingDraft"("organizationId", "createdByUserId");

CREATE INDEX "CustomerOnboardingDraft_organizationId_idx"
  ON "CustomerOnboardingDraft"("organizationId");

ALTER TABLE "CustomerOnboardingDraft" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CustomerOnboardingDraft" FORCE ROW LEVEL SECURITY;

-- FORCE as well as ENABLE, which is the convention the newer tables follow: without it the table's
-- OWNER bypasses the policy, and the seed and the migrations run as the owner.
CREATE POLICY "CustomerOnboardingDraft_tenant_isolation" ON "CustomerOnboardingDraft"
  USING ("organizationId" = current_setting('app.current_org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));
