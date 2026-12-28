-- Module 7. An invoice raised net and paid net was COLLECTED or RECONCILED before it was recomputed
-- gross: 880 received, 1,000 owed. Left there, its whole premium could be sent to the insurer out of
-- other customers' money, and the 120 that are missing could be received nowhere. It is open again for
-- what is left. What was sent already is not touched, and nothing is received or written off here.
DO $$
DECLARE parts INT; reopened INT;
BEGIN
  UPDATE "InvoiceInstalment" n SET "collectedAt" = NULL, "reconciledAt" = NULL
   WHERE n."remittedAt" IS NULL AND n."collectedAt" IS NOT NULL
     AND (SELECT COALESCE(sum(x."amount"), 0) FROM "Receipt" x WHERE x."instalmentId" = n."id") < n."amount";
  GET DIAGNOSTICS parts = ROW_COUNT;
  UPDATE "Invoice" i SET "status" = 'INVOICED'
   WHERE i."status" IN ('COLLECTED', 'RECONCILED', 'EXCEPTION_RAISED', 'EXCEPTION_RESOLVED')
     AND EXISTS (SELECT 1 FROM "InvoiceInstalment" n WHERE n."invoiceId" = i."id" AND n."collectedAt" IS NULL);
  GET DIAGNOSTICS reopened = ROW_COUNT;
  RAISE NOTICE 'module 7: % invoices are open again because what was received no longer covers them (% instalments)', reopened, parts;
END $$;
