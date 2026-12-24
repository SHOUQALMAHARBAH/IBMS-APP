-- 🔴 THE THREE UNITS art. 15 ACTUALLY USES — WALK FINDING O5, 22 December 2026.
--
-- `LegalValueKind` carried MONEY_JOD · COUNT · CALENDAR_DAYS · YEARS · PERCENT · DATE · TEXT_LIST.
-- The coordinator's words: «الأنواع بلا «أيام عمل/شهر/ساعة»» — and that is not a cosmetic gap. The
-- four deadlines of Instructions No. 9 of 2026, art. 15 are stated in units NONE of which this
-- enum could express:
--
--   art. 15/ي/١  «سبعة أيام عمل»      -> WORKING_DAYS
--   art. 15/ي/٢  «ثلاثة أيام عمل»      -> WORKING_DAYS
--   art. 15/ن    «قبل شهر على الأقل»   -> MONTHS
--   art. 15/ل    «خمس عشرة ساعة سنوياً» -> HOURS
--
-- ⛔ WITHOUT THEM THE OWNER CANNOT ENTER THE FIGURES CORRECTLY. The only near-fit was
-- CALENDAR_DAYS, and «seven working days» recorded as seven CALENDAR days is a Thursday against a
-- Sunday on a Jordanian week — the exact confusion module 2 §٤.٥ warns about, stored as fact.
--
-- ⚠️ `ADD VALUE` IS NOT TRANSACTIONAL BEFORE PostgreSQL 12 and is safe from 12 onward, which is
-- what this deployment targets; `IF NOT EXISTS` keeps the statement idempotent so a partially
-- applied migration can be re-run.
--
-- ⛔ AND NO EXISTING ROW IS RE-KINDED. Every figure already entered was entered under a unit
-- somebody chose; silently moving a CALENDAR_DAYS row to WORKING_DAYS would change what a stored
-- legal figure MEANS, which is the one thing this table exists to keep stable.

ALTER TYPE "LegalValueKind" ADD VALUE IF NOT EXISTS 'WORKING_DAYS';
ALTER TYPE "LegalValueKind" ADD VALUE IF NOT EXISTS 'MONTHS';
ALTER TYPE "LegalValueKind" ADD VALUE IF NOT EXISTS 'HOURS';
