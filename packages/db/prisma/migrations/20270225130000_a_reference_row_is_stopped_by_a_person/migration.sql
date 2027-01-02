-- The provider stops a row of a reference list and starts it again. The row is never deleted: what
-- already carries it keeps reading. Who stopped it and when stand on the row; every stop and every
-- restart is in the provider's audit trail.

ALTER TABLE "InsuranceLine" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;

DO $$
DECLARE
  list text;
BEGIN
  FOREACH list IN ARRAY ARRAY[
    'Country', 'City', 'Bank', 'Currency', 'LicensingAuthority', 'BusinessSize', 'FinancialRating',
    'DeclineReason', 'LossCause', 'RatingAgency', 'LegalForm', 'BusinessModel', 'InsuranceLine'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ADD COLUMN "stoppedAt" TIMESTAMP(3)', list);
    EXECUTE format('ALTER TABLE %I ADD COLUMN "stoppedByUserId" TEXT', list);
    EXECUTE format('ALTER TABLE %I ADD COLUMN "stoppedByNameShown" TEXT', list);
    -- A row in use carries no stop, and a stop names its day and its person together.
    EXECUTE format(
      'ALTER TABLE %I ADD CONSTRAINT %I CHECK ('
      '("isActive" = false OR "stoppedAt" IS NULL) '
      'AND (("stoppedAt" IS NULL) = ("stoppedByUserId" IS NULL)) '
      'AND (("stoppedAt" IS NULL) = ("stoppedByNameShown" IS NULL)))',
      list, list || '_stop_is_whole');
  END LOOP;
END $$;

-- The money every figure is kept in and the office's own country are read by the system itself.
ALTER TABLE "Currency" ADD CONSTRAINT "Currency_the_dinar_is_never_stopped"
  CHECK ("code" <> 'JOD' OR "isActive");
ALTER TABLE "Country" ADD CONSTRAINT "Country_jordan_is_never_stopped"
  CHECK ("code" <> 'JO' OR "isActive");

-- How many records of every office carry one row, for the sentence the provider reads before he stops
-- it. SECURITY DEFINER because the records are the offices' and the provider may read none of them:
-- the answer is one number, with no office, no record and no name in it.
CREATE FUNCTION "reference_row_use"(p_list text, p_id text)
RETURNS bigint
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  kept jsonb;
  place record;
  found bigint;
  total bigint := 0;
BEGIN
  IF p_list NOT IN (
    'Country', 'City', 'Bank', 'Currency', 'LicensingAuthority', 'BusinessSize', 'FinancialRating',
    'DeclineReason', 'LossCause', 'RatingAgency', 'LegalForm', 'BusinessModel', 'InsuranceLine'
  ) THEN
    RAISE EXCEPTION 'REFERENCE_LIST_UNKNOWN';
  END IF;

  EXECUTE format('SELECT to_jsonb(r) FROM %I r WHERE r."id" = $1', p_list) INTO kept USING p_id;
  IF kept IS NULL THEN
    RETURN 0;
  END IF;

  -- A grade is kept on an insurer as its symbol, beside the agency whose scale it is on.
  IF p_list = 'FinancialRating' THEN
    SELECT count(*) INTO total
      FROM "Insurer" i JOIN "RatingAgency" a ON a."id" = i."ratingAgencyId"
     WHERE i."financialStrengthRating" = kept ->> 'symbol' AND a."code" = kept ->> 'agencyCode';
    RETURN total;
  END IF;

  FOR place IN
    SELECT p.tbl, string_agg(format('%I = ANY($1)', p.col), ' OR ') AS carries
      FROM (
        -- every foreign key to the list
        SELECT c.relname::text AS tbl, a.attname::text AS col
          FROM pg_constraint k
          JOIN pg_class c ON c.oid = k.conrelid
          JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
         WHERE k.contype = 'f' AND k.confrelid = format('%I', p_list)::regclass
        UNION
        -- and the columns that keep the row's code or its name as a word
        SELECT w.tbl, w.col
          FROM (VALUES
            ('Country', 'Customer', 'nationality'),
            ('Country', 'Customer', 'country'),
            ('Country', 'UltimateBeneficialOwner', 'nationality'),
            ('Country', 'InsuredPerson', 'nationality'),
            ('Country', 'CrossBorderTransferRecord', 'destinationCountry'),
            ('BusinessSize', 'Prospect', 'businessSize'),
            ('DeclineReason', 'RFQInsurer', 'declineReasonCode'),
            ('LossCause', 'Claim', 'causeOfLossCode'),
            ('Bank', 'PaymentChannel', 'bankName'),
            ('Bank', 'TrustAccount', 'bankName'),
            ('Bank', 'Cheque', 'bankName')
          ) AS w(list, tbl, col)
         WHERE w.list = p_list
        UNION
        SELECT c.table_name::text, c.column_name::text
          FROM information_schema.columns c
          JOIN information_schema.tables t
            ON t.table_schema = c.table_schema AND t.table_name = c.table_name
         WHERE p_list = 'Currency' AND c.table_schema = 'public'
           AND t.table_type = 'BASE TABLE' AND c.column_name = 'currency' AND c.data_type = 'text'
      ) p
     GROUP BY p.tbl
  LOOP
    EXECUTE format('SELECT count(*) FROM %I WHERE %s', place.tbl, place.carries)
      INTO found
      USING ARRAY[kept ->> 'id', kept ->> 'code', kept ->> 'nameAr', kept ->> 'nameEn'];
    total := total + found;
  END LOOP;
  RETURN total;
END $$;

REVOKE ALL ON FUNCTION "reference_row_use"(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION "reference_row_use"(text, text) TO "ibms_app";

DO $$
DECLARE
  list text;
  one text;
BEGIN
  -- Every list answers, and a row nobody has reads as none.
  FOREACH list IN ARRAY ARRAY[
    'Country', 'City', 'Bank', 'Currency', 'LicensingAuthority', 'BusinessSize', 'FinancialRating',
    'DeclineReason', 'LossCause', 'RatingAgency', 'LegalForm', 'BusinessModel', 'InsuranceLine'
  ] LOOP
    IF "reference_row_use"(list, 'no-such-row') <> 0 THEN
      RAISE EXCEPTION 'reference_row_use counted a row of % that does not exist', list;
    END IF;
    EXECUTE format('SELECT "id" FROM %I LIMIT 1', list) INTO one;
    IF one IS NOT NULL THEN
      PERFORM "reference_row_use"(list, one);
    END IF;
  END LOOP;
END $$;
