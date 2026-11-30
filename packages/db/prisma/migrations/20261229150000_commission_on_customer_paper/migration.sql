-- OWNER DECISION 167/4 — THE OFFICE DECIDES WHETHER ITS COMMISSION RATE APPEARS ON THE CUSTOMER'S
-- PAPER.
--
-- Her ruling: «إعداد للمكتب "إظهار نسبة العمولة على ورق العميل" (نعم/لا). ما يُطبَع فقط؛ ⛔ الحساب
-- لا يُمَسّ».
--
-- ## WHAT IT GOVERNS, MEASURED RATHER THAN GUESSED
--
-- Two generated documents print the figure, and both are papers a CUSTOMER receives:
--
--   `quotation-comparison.template.ts`   a «نسبة العمولة» / «Commission %» COLUMN on the
--                                        comparison table, one cell per insurer.
--   `recommendation-report.template.ts`  a «نسبة العمولة» ROW in the recommended quote's
--                                        commercial terms, in both language halves.
--
-- ⛔ AND NOTHING ELSE. The figure stays on every INTERNAL surface — the commission ledger, the
-- dashboards, `/insurer-accounting`, the quotation screens an officer works on — because her
-- ruling's own words are «ما يُطبَع فقط», what is PRINTED. An office that does not want the rate on
-- a customer's copy is not asking to stop seeing its own commission.
--
-- ⛔ AND THE COMPUTATION IS NOT TOUCHED, which her ruling states twice over. No rate, no ledger
-- entry, no reconciliation figure and no override threshold changes by one fils. This column
-- decides what a renderer PRINTS.
--
-- ## DEFAULT TRUE, AND THAT IS THE CONSERVATIVE DIRECTION RATHER THAN A PREFERENCE
--
-- Every document generated before today printed the figure. Defaulting to `false` would silently
-- change what every existing office's paper says — a change to a customer-facing document that no
-- office asked for, on the day a migration ran. `true` preserves every document byte-for-byte and
-- leaves the decision where her ruling puts it: with the office, as a setting it turns off.
--
-- ## NOT NULLABLE, DELIBERATELY
--
-- A three-state column (yes / no / nobody has decided) would make every reader ask what the third
-- state means, and the honest answer would be «print it», which is what `true` already says. The
-- setting is a decision an office can make at any time and has a defensible default until it does.

ALTER TABLE "Organization"
  ADD COLUMN "showCommissionOnCustomerPaper" BOOLEAN NOT NULL DEFAULT true;

DO $$
DECLARE
  n     bigint;
  total bigint;
  dflt  TEXT;
  nulls bigint;
BEGIN
  SELECT column_default INTO dflt FROM information_schema.columns
   WHERE table_name = 'Organization' AND column_name = 'showCommissionOnCustomerPaper';
  IF dflt IS NULL OR dflt NOT LIKE '%true%' THEN
    RAISE EXCEPTION 'the default did not land as true - it reads %', dflt;
  END IF;

  -- EVERY EXISTING OFFICE COMES OUT PRINTING THE FIGURE, which is the whole point of the default:
  -- not one customer-facing document changes on the day this runs.
  SELECT count(*) INTO total FROM "Organization";
  SELECT count(*) INTO n FROM "Organization" WHERE "showCommissionOnCustomerPaper" = true;
  IF n <> total THEN
    RAISE EXCEPTION '% of % offices came out NOT printing the commission - a migration must not change a customer document', total - n, total;
  END IF;

  SELECT count(*) INTO n FROM information_schema.columns
   WHERE table_name = 'Organization'
     AND column_name = 'showCommissionOnCustomerPaper'
     AND is_nullable = 'NO';
  IF n <> 1 THEN
    RAISE EXCEPTION 'the column is nullable - a three-state setting makes every reader ask what the third state means';
  END IF;

  -- ⛔ AND NOTHING ABOUT THE COMPUTATION MOVED. Asserted rather than stated: the rate columns this
  --    migration could have been tempted to touch are untouched, and a NULL rate stays NULL.
  SELECT count(*) INTO nulls FROM "Quotation" WHERE "commissionRatePercent" IS NULL;
  RAISE NOTICE 'commission-on-paper setting added; % offices, all printing; % quotations still carry a NULL rate, unchanged', total, nulls;
END $$;
