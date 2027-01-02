-- THE CLOSING STAGE, SECOND MESSAGE, ITEM 2 (ط٥٩) — a request for quotes leaves from the office's own
-- mailbox, through the outbox of module 17. "customerId" stays the customer whose request it is, so a
-- blocked file closes it and an erasure reaches it; these two say that it went to a company, and where.
-- Neither is in the list of columns that move ("CustomerMessage_record"), so neither is ever rewritten.
ALTER TABLE "CustomerMessage" ADD COLUMN "insurerId" TEXT, ADD COLUMN "toAddress" TEXT;
ALTER TABLE "CustomerMessage" ADD CONSTRAINT "CustomerMessage_insurerId_fkey"
  FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- ⛔ A customer's own address is stored encrypted and never stands here: an address means a company.
ALTER TABLE "CustomerMessage" ADD CONSTRAINT "CustomerMessage_address_is_a_company"
  CHECK (("insurerId" IS NULL) = ("toAddress" IS NULL));
ALTER TABLE "CustomerMessage" ADD CONSTRAINT "CustomerMessage_request_names_its_company"
  CHECK (("kind" = 'rfq_package') = ("insurerId" IS NOT NULL));
CREATE INDEX "CustomerMessage_insurerId_idx" ON "CustomerMessage"("insurerId");
