-- WALK 3 ROW 4 — by which way the company pays an approved claim (decision 225/3 names two).
-- True: through the office, on the customer's mandate. False: the company pays the customer itself.
-- NULL: a refusal, or a decision recorded before this question existed.
ALTER TABLE "ClaimCompanyDecision" ADD COLUMN "moneyThroughOffice" BOOLEAN;
ALTER TABLE "ClaimCompanyDecision" ADD CONSTRAINT "ClaimCompanyDecision_a_refusal_has_no_money_route"
  CHECK ("decision" <> 'REFUSED' OR "moneyThroughOffice" IS NULL);
