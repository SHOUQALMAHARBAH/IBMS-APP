-- OWNER DECISION 241/5 — a paper uploaded for a form and never saved with it is told about and then
-- deleted, like a loose co-brokerage paper. The value stands alone: Postgres does not let a new enum
-- value be used in the transaction that adds it.
ALTER TYPE "DeletionNoticeKind" ADD VALUE 'UNSAVED_PAPER';
