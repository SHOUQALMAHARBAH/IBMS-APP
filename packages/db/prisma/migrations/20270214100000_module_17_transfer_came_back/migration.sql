-- MODULE 17 MEETS MODULE 9 — THE CHEQUE THAT PAID A TRANSFER CAME BACK FROM THE BANK (OWNER DECISIONS 244/3
-- AND 247/2). The office owes its insurer again; the insurer is told on the transfer it reads. The row of the
-- transfer is never edited: its return is a row beside it, written by the office alone, by the pattern of the
-- other gate tables.

CREATE TABLE "GateTransferReturn" (
    "id" TEXT NOT NULL,
    "officeOrganizationId" TEXT NOT NULL,
    "companyOrganizationId" TEXT NOT NULL,
    "gateTransferId" TEXT NOT NULL,
    "returnedOn" DATE NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GateTransferReturn_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "GateTransferReturn_gateTransferId_key" ON "GateTransferReturn"("gateTransferId");
CREATE INDEX "GateTransferReturn_companyOrganizationId_idx" ON "GateTransferReturn"("companyOrganizationId");
CREATE INDEX "GateTransferReturn_officeOrganizationId_idx" ON "GateTransferReturn"("officeOrganizationId");
ALTER TABLE "GateTransferReturn" ADD CONSTRAINT "GateTransferReturn_gateTransferId_fkey"
  FOREIGN KEY ("gateTransferId") REFERENCES "GateTransfer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GateTransferReturn" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GateTransferReturn" FORCE ROW LEVEL SECURITY;
CREATE POLICY "GateTransferReturn_two_party_read" ON "GateTransferReturn" FOR SELECT
  USING ("officeOrganizationId" = "gate_current_org"() OR "companyOrganizationId" = "gate_current_org"());
CREATE POLICY "GateTransferReturn_insert_by_office" ON "GateTransferReturn" FOR INSERT
  WITH CHECK ("officeOrganizationId" = "gate_current_org"());

CREATE TRIGGER "GateTransferReturn_matches_transfer" BEFORE INSERT ON "GateTransferReturn"
  FOR EACH ROW EXECUTE FUNCTION "gate_child_matches_its_transfer"();
CREATE TRIGGER "GateTransferReturn_immutable" BEFORE UPDATE OR DELETE ON "GateTransferReturn"
  FOR EACH ROW EXECUTE FUNCTION "module6_record_is_immutable"();

-- It is said only of a payment whose money did come back, on the day it did.
CREATE FUNCTION "GateTransferReturn_is_what_the_bank_did"() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "GateTransfer" t JOIN "Remittance" r ON r."voucherId" = t."officeVoucherId"
     WHERE t."id" = NEW."gateTransferId" AND r."returnsRemittanceId" IS NOT NULL
       AND r."remittedAt"::date = NEW."returnedOn") THEN
    RAISE EXCEPTION 'GateTransferReturn: the money of this transfer did not come back on that day' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "GateTransferReturn_is_what_the_bank_did" BEFORE INSERT ON "GateTransferReturn"
  FOR EACH ROW EXECUTE FUNCTION "GateTransferReturn_is_what_the_bank_did"();
