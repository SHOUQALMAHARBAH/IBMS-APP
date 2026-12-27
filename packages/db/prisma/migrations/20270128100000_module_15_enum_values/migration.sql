-- MODULE 15 — new enum values, in their own migration: a value added to an enum cannot be used
-- in the transaction that adds it.

ALTER TYPE "DocumentCategory" ADD VALUE 'AML_OFFICER_NON_OBJECTION';
ALTER TYPE "DocumentCategory" ADD VALUE 'AML_RISK_ASSESSMENT';
ALTER TYPE "DocumentCategory" ADD VALUE 'SUSPICION_UNIT_FORM';
ALTER TYPE "WatchlistSource" ADD VALUE 'JO_NATIONAL';
