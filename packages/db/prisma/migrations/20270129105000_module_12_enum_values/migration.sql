-- MODULE 12 — the three kinds of paper this module stores. In a migration of their own because
-- a value added to an enum cannot be used in the transaction that adds it.
ALTER TYPE "DocumentCategory" ADD VALUE 'TRAINING_CERTIFICATE';
ALTER TYPE "DocumentCategory" ADD VALUE 'REGULATORY_RECORD_PAPER';
ALTER TYPE "DocumentCategory" ADD VALUE 'REGULATOR_CORRESPONDENCE';
