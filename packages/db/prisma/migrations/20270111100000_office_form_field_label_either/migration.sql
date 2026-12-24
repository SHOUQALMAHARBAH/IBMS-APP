-- 🔴 WALK FINDING A9 (22 December 2026) — AN OFFICE'S FORM FIELD IS NAMED IN EITHER LANGUAGE,
-- AND THE ARABIC ONE IS NO LONGER THE OPTIONAL HALF.
--
-- ## What was wrong
--
-- `OfficeInsurerFormField.labelEn` was NOT NULL and `labelAr` was nullable. In an Arabic-first
-- product that is backwards, and the screen showed it: the office administrator's «+ نموذج جديد»
-- panel asked for «مفتاح الحقل» (a programmer's key, typed by hand) and an ENGLISH label, with no
-- Arabic box at all. The coordinator read it on 22 December as «نموذج الحقل يطلب «مفتاح الحقل»
-- (مفهوم برمجي) من مدير المكتب».
--
-- ## ⛔ WHY ARABIC IS NOT MADE MANDATORY IN ENGLISH'S PLACE
--
-- An insurer's own paper form may genuinely be English-only, and the column's own comment has
-- said so since it was written: «an absent label is honest, an invented one is not». Forcing an
-- Arabic name would make somebody type a translation of a form they are copying, which is exactly
-- the invention. ⟶ BOTH are optional and the CHECK forbids a field with NO name — which is the
-- only state that was never legitimate.
--
-- ⚠️ THE SCREEN IS STRICTER THAN THE TABLE, DELIBERATELY. The panel requires the Arabic name,
-- because an administrator typing into an Arabic UI has one; the table stays permissive because
-- the GLOBAL registry's import path (`InsurerFormTemplate`, a different table, unchanged here)
-- can carry English-only rows that an office later adopts.
--
-- ## ⚠️ NO BACKFILL, AND THAT IS THE POINT
--
-- Every existing row has a `labelEn` and satisfies the CHECK as it stands. ⛔ Copying `labelEn`
-- into `labelAr` for the rows that lack one would put English into the Arabic column, where
-- `check:hardcoded-english` would then read it as a defect — and it would be one.

ALTER TABLE "OfficeInsurerFormField" ALTER COLUMN "labelEn" DROP NOT NULL;

ALTER TABLE "OfficeInsurerFormField"
  ADD CONSTRAINT "OfficeInsurerFormField_has_a_label"
  CHECK ("labelAr" IS NOT NULL OR "labelEn" IS NOT NULL);
