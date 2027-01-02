-- The next migration asks every invoice of an endorsement to name its endorsement, and stops on a database that
-- holds an older one with none. Those wait here under a word of their own; `20270218100000` gives them their
-- endorsement back wherever there is one answer. Where the next migration has already run there is nothing to do.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = current_schema() AND table_name = 'Invoice' AND column_name = 'endorsementId') THEN
    UPDATE "Invoice" SET "invoiceType" = 'endorsement_unnamed' WHERE "invoiceType" = 'endorsement_adjustment';
  END IF;
END $$;
