-- MODULE 5 PART 2 (migration 3) — THE DATA-PROCESSING AGREEMENT REACHES AN INSURER.
--
-- Module paper §٤.١: a data-processing agreement per insurer, «لأنّ إرسالَ بياناتِ عميلٍ لشركةٍ نقلُ
-- بياناتٍ بمعنى القانون». `DataProcessingAgreement.vendorId` is required and `Vendor.vendorType`
-- already lists `insurer`; nothing said WHICH insurer a vendor row is.
--
-- ⟶ A nullable link on `Vendor`, so the existing assess → DPO-approve flow is REUSED and not
--   rebuilt. ⛔ No row is linked by this migration: matching a vendor to an insurer by NAME would
--   be a guess stored as a fact.

ALTER TABLE "Vendor" ADD COLUMN "insurerId" TEXT;

ALTER TABLE "Vendor"
  ADD CONSTRAINT "Vendor_insurerId_fkey"
  FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Same office, or one office's vendor could name another office's insurer with RLS blind to it.
ALTER TABLE "Vendor"
  ADD CONSTRAINT "Vendor_insurer_same_org_fkey"
  FOREIGN KEY ("insurerId", "organizationId")
  REFERENCES "Insurer"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- At most one vendor row per insurer, so «this company's data-processing agreement» has one answer.
CREATE UNIQUE INDEX "Vendor_one_per_insurer" ON "Vendor" ("insurerId") WHERE "insurerId" IS NOT NULL;
CREATE INDEX "Vendor_insurerId_idx" ON "Vendor" ("insurerId");
