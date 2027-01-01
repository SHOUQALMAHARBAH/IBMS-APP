-- MODULE 13 part 2 — one transfer to a partner is one paper: the same reference in one ledger is the same
-- transfer, as it is for an insurer. A cheque the office writes is tied to its own paper once; one that
-- the partner gives back is not. A cancelled paper lets its reference be used again.
CREATE UNIQUE INDEX "Voucher_one_paper_per_partner_reference" ON "Voucher"("organizationId", "partnerId", "series", "book", "reference")
  WHERE "purpose" = 'PARTNER_SHARE' AND "reference" IS NOT NULL AND ("means" <> 'cheque' OR "book" = 'RECEIPT') AND "cancelledOn" IS NULL;
