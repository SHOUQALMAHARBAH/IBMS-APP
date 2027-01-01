-- Owner decision 252/9, 252/11 and 252/14-أ: the balances an office begins with (once for each type of insurance
-- unless reversed), one expense shared between life and general written as two entries, and a closed month that
-- opens again only when a second person agrees.

ALTER TABLE "JournalRequest" ALTER COLUMN "series" DROP NOT NULL;
ALTER TABLE "JournalRequest" ADD COLUMN "lifePercent" DECIMAL(5,2);
-- One type of insurance; or both, by a percentage; or neither, where a month is opened again.
ALTER TABLE "JournalRequest" ADD CONSTRAINT "JournalRequest_of_which_type" CHECK (
  CASE WHEN "kind" = 'REOPEN' THEN "series" IS NULL AND "lifePercent" IS NULL
       WHEN "lifePercent" IS NOT NULL THEN "kind" = 'MANUAL' AND "series" IS NULL AND "lifePercent" > 0 AND "lifePercent" < 100
       ELSE "series" IS NOT NULL END);
CREATE UNIQUE INDEX "JournalRequest_one_reopening_waits" ON "JournalRequest"("organizationId") WHERE "kind" = 'REOPEN' AND "decision" IS NULL;

ALTER TABLE "LedgerPeriodEvent" ADD COLUMN "requestId" TEXT;
CREATE UNIQUE INDEX "LedgerPeriodEvent_requestId_key" ON "LedgerPeriodEvent"("requestId");
ALTER TABLE "LedgerPeriodEvent" ADD CONSTRAINT "LedgerPeriodEvent_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "JournalRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The balances an office begins with stand once for each type of insurance: another is asked for only after the
-- first was refused, or its entry reversed.
CREATE FUNCTION journal_opening_stands_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM ledger_one_at_a_time(NEW."organizationId");
  IF EXISTS (SELECT 1 FROM "JournalRequest" r
              WHERE r."organizationId" = NEW."organizationId" AND r."kind" = 'OPENING' AND r."series" = NEW."series"
                AND (r."decision" IS NULL OR EXISTS (
                      SELECT 1 FROM "JournalEntry" e WHERE e."requestId" = r."id"
                         AND NOT EXISTS (SELECT 1 FROM "JournalEntry" b WHERE b."reversesEntryId" = e."id")))) THEN
    RAISE EXCEPTION 'the opening balances of this type of insurance stand already' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "JournalRequest_opening_stands_once" BEFORE INSERT ON "JournalRequest"
  FOR EACH ROW WHEN (NEW."kind" = 'OPENING') EXECUTE FUNCTION journal_opening_stands_once();

CREATE OR REPLACE FUNCTION journal_request_is_whole() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_id TEXT := CASE WHEN TG_TABLE_NAME = 'JournalRequest' THEN to_jsonb(NEW)->>'id' ELSE to_jsonb(NEW)->>'requestId' END;
        r "JournalRequest"; d NUMERIC; c NUMERIC; n INT; written BOOLEAN;
BEGIN
  SELECT * INTO r FROM "JournalRequest" WHERE "id" = v_id;
  SELECT COALESCE(sum("debit"), 0), COALESCE(sum("credit"), 0), count(*) INTO d, c, n FROM "JournalRequestLine" WHERE "requestId" = v_id;
  IF (r."kind" IN ('MANUAL', 'OPENING') AND (d <> c OR n < 2)) OR (r."kind" IN ('REVERSAL', 'REOPEN') AND n > 0) THEN
    RAISE EXCEPTION 'the entry asked for does not balance: debit %, credit %, over % lines', d, c, n USING ERRCODE = 'check_violation';
  END IF;
  IF r."decision" = 'APPROVED' THEN
    IF r."kind" = 'REOPEN' THEN
      written := EXISTS (SELECT 1 FROM "LedgerPeriodEvent" p WHERE p."requestId" = v_id);
    ELSIF r."lifePercent" IS NOT NULL THEN
      -- Two entries, one of each type, and together they are what was asked for.
      SELECT count(DISTINCT e."series") = 2 AND COALESCE(sum(l."debit"), 0) = d INTO written
        FROM "JournalEntry" e JOIN "JournalLine" l ON l."entryId" = e."id" WHERE e."requestId" = v_id;
    ELSE
      written := EXISTS (SELECT 1 FROM "JournalEntry" e WHERE e."requestId" = v_id);
    END IF;
    IF NOT written THEN
      RAISE EXCEPTION 'what was approved is written, in the same transaction' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NULL;
END $$;

-- As it was, and a month opens again only by a request that a second person approved.
CREATE OR REPLACE FUNCTION ledger_period_moves_one_step() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE until DATE;
BEGIN
  PERFORM ledger_one_at_a_time(NEW."organizationId");
  until := ledger_closed_through(NEW."organizationId");
  NEW."number" := COALESCE((SELECT max("number") FROM "LedgerPeriodEvent" WHERE "organizationId" = NEW."organizationId"), 0) + 1;
  IF NEW."action" = 'CLOSE' THEN
    NEW."closedThrough" := (NEW."month" + INTERVAL '1 month')::date - 1;
    IF NEW."closedThrough" >= "today_in_jordan"() THEN
      RAISE EXCEPTION 'a month is closed once it has ended' USING ERRCODE = 'check_violation';
    END IF;
    IF until IS NOT NULL AND NEW."month" <> until + 1 THEN
      RAISE EXCEPTION 'months are closed one after the other' USING ERRCODE = 'check_violation';
    END IF;
  ELSE
    IF until IS NULL OR (NEW."month" + INTERVAL '1 month')::date - 1 <> until THEN
      RAISE EXCEPTION 'the last closed month is the one that is reopened' USING ERRCODE = 'check_violation';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM "JournalRequest" r WHERE r."id" = NEW."requestId" AND r."kind" = 'REOPEN'
                      AND r."decision" = 'APPROVED' AND r."entryDate" = until) THEN
      RAISE EXCEPTION 'a closed month opens again when a second person agreed to it' USING ERRCODE = 'check_violation';
    END IF;
    NEW."closedThrough" := NEW."month" - 1;
  END IF;
  RETURN NEW;
END $$;
