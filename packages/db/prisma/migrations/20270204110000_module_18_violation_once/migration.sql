-- MODULE 18 ITEM 4 — one renewal-notice violation per policy.
--
-- The renewals now offer module 12's register the notices that came late or never came, each for
-- a named policy. Two people pressing the same offer at once must not leave two records of one
-- fault, and «is there one already» read by the api is a check-then-act: the database refuses the
-- second. A violation that names no policy — every row before this module — is untouched.
CREATE UNIQUE INDEX "InsurerViolationReport_renewal_notice_once_per_policy"
  ON "InsurerViolationReport" ("policyId")
  WHERE "policyId" IS NOT NULL AND "kind" IN ('LATE_RENEWAL_NOTICE', 'NO_RENEWAL_NOTICE');
