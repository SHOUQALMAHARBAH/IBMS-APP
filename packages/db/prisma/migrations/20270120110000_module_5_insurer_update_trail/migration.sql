-- MODULE 5 PART 1 (migration 4) — THE OFFICE'S RECORD OF A COMPANY GETS AN UPDATE TRAIL.
--
-- docs/field-report-v5.md §2, fields 34–36: v5 asks for `updated_at` / `updated_by` on the insurer
-- sheet and `Insurer` carried `createdAt` alone.
--
-- ⛔ NOT BACK-FILLED. A row nobody has edited since these columns existed has no «last edited»
--    fact; copying `createdAt` into it would state an edit that never happened, on a record a
--    reader may one day rely on. NULL is the true value and the screen says nothing for it.
-- ⛔ NO FOREIGN KEY on `updatedByUserId`, on the pattern `SlaPolicy.updatedByUserId` already has:
--    the actor is recorded as a fact about the edit, and a user row is never deleted here anyway.

ALTER TABLE "Insurer"
  ADD COLUMN "updatedAt"       TIMESTAMP(3),
  ADD COLUMN "updatedByUserId" TEXT;
