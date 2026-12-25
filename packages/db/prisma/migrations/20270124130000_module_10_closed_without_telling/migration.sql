-- Module 10, decision 229 answer 5. Telling the customer stays the normal way to close a
-- claim. When he cannot be reached, the claim closes with a written reason and says so:
-- «أُغلقت بلا تبليغ العميل». A fact on the claim, false for every row that exists today.
ALTER TABLE "Claim" ADD COLUMN "closedWithoutTellingCustomer" BOOLEAN NOT NULL DEFAULT false;

-- Never without its written reason.
ALTER TABLE "Claim" ADD CONSTRAINT "Claim_closed_without_telling_has_reason"
  CHECK (NOT "closedWithoutTellingCustomer" OR ("closedReason" IS NOT NULL AND length(btrim("closedReason")) >= 10));
