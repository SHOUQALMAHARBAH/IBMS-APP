-- MODULE 16 — who follows a quote request once the person who issued it has left (item 15), and
-- the category an employee's own papers are stored under (items 2-7).
ALTER TABLE "RFQ" ADD COLUMN "responsibleUserId" TEXT;
CREATE INDEX "RFQ_responsibleUserId_idx" ON "RFQ"("responsibleUserId");
ALTER TYPE "DocumentCategory" ADD VALUE 'EMPLOYEE_FILE_PAPER';
