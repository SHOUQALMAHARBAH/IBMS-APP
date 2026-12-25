-- MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣ and owner decision 223) — THE LIGHT STATES, STEP 1 OF 2: the words.
--
-- PostgreSQL refuses to USE a new enum value in the transaction that adds it, and the mapping
-- needs to write these — so the words are added here and the rows move in the next migration.
-- ⛔ Nothing is removed: the seven older words stay in the type, because `ClaimStatusHistory`
-- keeps every claim's history as it was written.
ALTER TYPE "ClaimStatus" ADD VALUE 'REPORTED';
ALTER TYPE "ClaimStatus" ADD VALUE 'SENT_TO_COMPANY';
ALTER TYPE "ClaimStatus" ADD VALUE 'COMPANY_ASKED_FOR_PAPERS';
ALTER TYPE "ClaimStatus" ADD VALUE 'COMPANY_DECIDED';
ALTER TYPE "ClaimStatus" ADD VALUE 'CUSTOMER_TOLD';

ALTER TYPE "DocumentCategory" ADD VALUE 'CLAIM_PAPER';
ALTER TYPE "DocumentCategory" ADD VALUE 'CLAIM_MEDICAL_PAPER';
