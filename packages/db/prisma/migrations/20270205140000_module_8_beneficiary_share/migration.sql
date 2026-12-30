-- MODULE 8, LEFT FROM MODULE 7 (owner decision 241/4): «لكل مستفيد حصة بالمئة، اختيارية. إن كُتبت
-- لأحدهم كُتبت للكل، ومجموعها مئة.»
--
-- A row written before this has no share and reads as it did.

ALTER TABLE "PolicyParty" ADD COLUMN "sharePercent" DECIMAL(5,2);

-- A share belongs to a beneficiary, and it is more than nothing and at most the whole.
ALTER TABLE "PolicyParty" ADD CONSTRAINT "PolicyParty_share_is_a_beneficiarys" CHECK (
  "sharePercent" IS NULL
  OR ("role" = 'BENEFICIARY' AND "sharePercent" > 0 AND "sharePercent" <= 100)
);

-- All or none, and they come to 100 — for the beneficiaries in force together, at every day on which
-- the set of them changes. Checked when the transaction ends, because an endorsement closes the old
-- beneficiaries and writes the new ones row by row (the way `instalments_add_up` is checked).
CREATE FUNCTION beneficiary_shares_add_up() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE "forPolicy" TEXT; r RECORD;
BEGIN
  IF TG_OP = 'DELETE' THEN "forPolicy" := OLD."policyId"; ELSE "forPolicy" := NEW."policyId"; END IF;
  FOR r IN
    SELECT d.at, count(p."id") AS people, count(p."sharePercent") AS shared,
           COALESCE(sum(p."sharePercent"), 0) AS total
      FROM (
        SELECT "effectiveFrom" AS at FROM "PolicyParty"
         WHERE "policyId" = "forPolicy" AND "role" = 'BENEFICIARY'
        UNION
        SELECT "effectiveTo" FROM "PolicyParty"
         WHERE "policyId" = "forPolicy" AND "role" = 'BENEFICIARY' AND "effectiveTo" IS NOT NULL
      ) d
      JOIN "PolicyParty" p
        ON p."policyId" = "forPolicy" AND p."role" = 'BENEFICIARY'
       AND p."effectiveFrom" <= d.at AND (p."effectiveTo" IS NULL OR p."effectiveTo" > d.at)
     GROUP BY d.at
  LOOP
    IF r.shared > 0 AND (r.shared <> r.people OR r.total <> 100) THEN
      RAISE EXCEPTION 'the beneficiaries of policy % in force on %: % of % have a share, and the shares come to %',
        "forPolicy", r.at, r.shared, r.people, r.total USING ERRCODE = 'check_violation';
    END IF;
  END LOOP;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "PolicyParty_shares_add_up" AFTER INSERT OR UPDATE OR DELETE ON "PolicyParty"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION beneficiary_shares_add_up();
