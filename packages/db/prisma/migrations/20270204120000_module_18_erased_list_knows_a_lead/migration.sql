-- MODULE 18, LEFT FROM MODULE 11 — the list of erased records knows a lead (OWNER DECISION 242/1).
--
-- `erase_under_rule('LEAD', …)` ends by writing the lead into "ErasedRecord" under the kind 'LEAD', so
-- that `npm run db:erasures:reapply` erases him again after a backup is restored. The table's own
-- CHECK, written in module 11, names three kinds and 'LEAD' is not one of them: the insert was refused
-- and the whole erasure rolled back with it, so no lead could be erased at all. Found by the first run
-- of `apps/api/test/module-18-left-a.e2e-spec.ts` on a real database.
--
-- The kind is added and nothing else changes. No row is rewritten: no row of the kind exists, since
-- none could be written. 'OFFICE_COPY' is NOT added on purpose — deleting the file of the office's own
-- copy at the end of its period erases no person and writes no row here (owner decision 242/3).
ALTER TABLE "ErasedRecord" DROP CONSTRAINT "ErasedRecord_kind_known";
ALTER TABLE "ErasedRecord" ADD CONSTRAINT "ErasedRecord_kind_known"
  CHECK ("kind" IN ('CUSTOMER', 'MEDICAL_REPORT', 'CO_BROKERAGE_PAPER', 'LEAD'));
