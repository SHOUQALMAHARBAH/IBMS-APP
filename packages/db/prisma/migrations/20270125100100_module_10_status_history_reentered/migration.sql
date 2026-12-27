-- Decision 231 — a closed claim is opened again, so EVERY light state can be entered twice:
-- «closed» a second time after the reopening, and «reported» when a claim closed before it was
-- ever sent is opened again. The partial unique index module 10 wrote excepted four of the six
-- light states; with it in place the second closure's history row was refused and the history
-- of a reopened claim read as though it had been closed once.
--
-- The eight older words keep the rule: a claim enters each of them once, and no claim enters
-- one now at all.
DROP INDEX "ClaimStatusHistory_claimId_toStatus_once_key";
CREATE UNIQUE INDEX "ClaimStatusHistory_claimId_toStatus_once_key"
  ON "ClaimStatusHistory"("claimId", "toStatus")
  WHERE "toStatus" NOT IN (
    'REPORTED', 'SENT_TO_COMPANY', 'COMPANY_ASKED_FOR_PAPERS',
    'COMPANY_DECIDED', 'CUSTOMER_TOLD', 'CLOSED'
  );
