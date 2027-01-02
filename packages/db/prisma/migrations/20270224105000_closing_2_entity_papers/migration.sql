-- Request 185 — the papers of a government body, a non-profit and any other entity. Alone in its
-- migration: a new value of a type cannot be used in the transaction that adds it.
ALTER TYPE "CustomerPaperKind" ADD VALUE IF NOT EXISTS 'FOUNDING_INSTRUMENT' BEFORE 'OTHER';
ALTER TYPE "CustomerPaperKind" ADD VALUE IF NOT EXISTS 'REGISTRATION_CERTIFICATE' BEFORE 'OTHER';
ALTER TYPE "CustomerPaperKind" ADD VALUE IF NOT EXISTS 'SIGNATORY_AUTHORISATION' BEFORE 'OTHER';
ALTER TYPE "CustomerPaperKind" ADD VALUE IF NOT EXISTS 'PROOF_OF_EXISTENCE' BEFORE 'OTHER';
