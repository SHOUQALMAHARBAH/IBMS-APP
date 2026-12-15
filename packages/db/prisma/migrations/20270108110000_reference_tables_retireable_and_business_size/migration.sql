-- ---------------------------------------------------------------------------------------------
-- MESSAGE 74 ROW 7b — A REFERENCE ROW IS RETIRED, NEVER DELETED; AND THE SIZE BAND GETS ITS TABLE.
--
-- Row 7 sub-point 2: the lists are «seeded as reference data (provider-maintained, retire-able:
-- give the reference tables `isActive`, deferred-register row 13)».
--
-- 🔴 WHY RETIREMENT AND NOT DELETION. A bank that merges, a currency that is withdrawn, a legal
-- form a law retires — every one of them is still on records ALREADY WRITTEN. Deleting the row
-- leaves those records pointing at nothing, or renders blank where a value used to be. ⟶ The
-- picker stops offering it; everything already recorded keeps reading.
--
-- ⚠️ DEFAULT TRUE, so this migration retires nothing. A column added `DEFAULT false` would empty
-- every picker in the product in one statement, which is the opposite of what it is for.
-- ---------------------------------------------------------------------------------------------

ALTER TABLE "Country"            ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "City"               ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Bank"               ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Currency"           ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "LicensingAuthority" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "RatingAgency"       ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "LegalForm"          ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "BusinessModel"      ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;

-- ---------------------------------------------------------------------------------------------
-- THE SIZE BAND — and ⛔ ITS THRESHOLDS ARE DELIBERATELY NOT HERE.
--
-- `docs/legal/draft-products-and-contract-forms-2026.md` art. 2/ب defers the definition of
-- «المنشأة المتناهية الصغر» and «المنشأة الصغيرة» to **Central Bank circular No. 2513/3/28 of
-- 3/2/2026**, and that circular is not in this repository. ⟶ The table carries the tier NAMES and
-- each row's description says whose the threshold is.
--
-- ⛔ A headcount band invented here would be the over-claim message 73 recorded on the durations
-- screen, enforced this time: the product stating a classification rule no instrument we hold
-- states. The field falls back to free text while the register is empty — the `bankName`
-- precedent, where a closed list over a register nobody can verify is WORSE than the typing it
-- replaces.
--
-- ⚠️ PLATFORM-SCOPED like the other eight: no `organizationId`, not in `TENANT_SCOPED_MODELS`, no
-- RLS policy. An office adds no size band, the same way it adds no bank and no city.
-- ---------------------------------------------------------------------------------------------

CREATE TABLE "BusinessSize" (
    "id"            TEXT NOT NULL,
    "code"          TEXT NOT NULL,
    "nameEn"        TEXT NOT NULL,
    "nameAr"        TEXT NOT NULL,
    "descriptionAr" TEXT,
    "displayOrder"  INTEGER NOT NULL,
    "isActive"      BOOLEAN NOT NULL DEFAULT true,
    "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BusinessSize_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BusinessSize_code_key" ON "BusinessSize"("code");

-- The ninth list, held to the same obligation as the other eight: a value that does not say what
-- it MEANS is a word in a dropdown, and the whole reason this one exists is to carry the sentence
-- about whose the threshold is.
ALTER TABLE "BusinessSize"
  ADD CONSTRAINT "BusinessSize_description_required"
  CHECK ("descriptionAr" IS NOT NULL AND length(btrim("descriptionAr")) > 0);
