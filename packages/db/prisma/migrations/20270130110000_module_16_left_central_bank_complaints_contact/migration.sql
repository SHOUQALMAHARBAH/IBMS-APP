-- MODULE 16, LEFT FROM MODULE 12, ITEM 2 — OWNER DECISION 236 (M12/4).
--
-- The Central Bank's complaints contact: one text for every office, written by the platform
-- provider with its source and the date it was read. ⛔ This migration writes no row and no seed
-- does: while the table is empty nothing is printed on the complaints mechanism.
--
-- It carries no "organizationId", so it is not a tenant table and no office's data is in it. Who
-- may write is held by the provider-only permission and by the service's caller check.

CREATE TABLE "CentralBankComplaintsContact" (
    "id" TEXT NOT NULL,
    "text" TEXT,
    "source" TEXT NOT NULL,
    "sourceDate" DATE NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedByNameShown" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CentralBankComplaintsContact_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CentralBankComplaintsContact_text_not_blank" CHECK ("text" IS NULL OR btrim("text") <> ''),
    CONSTRAINT "CentralBankComplaintsContact_source_given" CHECK (btrim("source") <> '')
);

CREATE INDEX "CentralBankComplaintsContact_recordedAt_idx" ON "CentralBankComplaintsContact"("recordedAt");

-- The history is the point: a row is added, never changed and never removed.
CREATE FUNCTION "CentralBankComplaintsContact_append_only"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'The Central Bank complaints contact is only ever added to: write a new row instead of changing or deleting one.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "CentralBankComplaintsContact_append_only"
  BEFORE UPDATE OR DELETE ON "CentralBankComplaintsContact"
  FOR EACH ROW EXECUTE FUNCTION "CentralBankComplaintsContact_append_only"();
