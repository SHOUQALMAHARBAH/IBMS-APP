-- Owner decision 252. The older invoices of an endorsement that `20270216105000` set aside take their endorsement
-- when there is exactly one it can be: of the same policy, applied, of the same premium, and not invoiced already.
-- One that could be two stays 'endorsement_unnamed', whole, and its own page says so. No row is lost and no figure moves.
ALTER TABLE "Invoice" DISABLE TRIGGER "Invoice_keeps_its_endorsement";
WITH pairs AS (
  SELECT i."id" AS invoice, e."id" AS endorsement,
         count(*) OVER (PARTITION BY i."id") AS of_invoice, count(*) OVER (PARTITION BY e."id") AS of_endorsement
    FROM "Invoice" i
    JOIN "Endorsement" e ON e."policyId" = i."policyId" AND e."organizationId" = i."organizationId"
     AND e."premiumAdjustment" = i."premiumAmount" AND e."premiumAdjustment" > 0
     AND e."status" = 'APPLIED' AND e."discardedAt" IS NULL
   WHERE i."invoiceType" = 'endorsement_unnamed' AND i."status" <> 'CANCELLED'
     AND NOT EXISTS (SELECT 1 FROM "Invoice" x WHERE x."endorsementId" = e."id" AND x."status" <> 'CANCELLED')
)
UPDATE "Invoice" i SET "invoiceType" = 'endorsement_adjustment', "endorsementId" = p.endorsement
  FROM pairs p WHERE p.invoice = i."id" AND p.of_invoice = 1 AND p.of_endorsement = 1;
ALTER TABLE "Invoice" ENABLE TRIGGER "Invoice_keeps_its_endorsement";
