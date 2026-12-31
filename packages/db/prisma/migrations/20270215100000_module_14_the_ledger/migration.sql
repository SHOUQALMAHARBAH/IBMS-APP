-- MODULE 14 — THE FULL DOUBLE-ENTRY LEDGER (CBJ Instructions 9/2026 art. 4/أ, 17/أ/٧, 17/د, 18/أ/١, 21/أ/١٢;
-- owner decision 225). A LAYER over the movements of modules 7, 8 and 9: none of them changes its shape.
-- ⛔ No account and no posting rule is written here, at registration or by a seed: the office's are its own.

CREATE TYPE "LedgerAccountKind" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE');
CREATE TYPE "CommissionIncomeBasis" AS ENUM ('EARNED', 'RECEIVED');
CREATE TYPE "JournalEntryKind" AS ENUM ('EVENT', 'MANUAL', 'REVERSAL', 'YEAR_CLOSE');
CREATE TYPE "JournalRequestKind" AS ENUM ('MANUAL', 'REVERSAL');
CREATE TYPE "LedgerPeriodAction" AS ENUM ('CLOSE', 'REOPEN');
CREATE TYPE "LedgerEventKind" AS ENUM (
  'INVOICE_ISSUED', 'INVOICE_CANCELLED', 'OPENING_BALANCE',
  'PREMIUM_RECEIVED', 'PREMIUM_RECEIVED_CANCELLED', 'PREMIUM_PAID_DIRECT',
  'PREMIUM_SENT', 'PREMIUM_SENT_RETURNED', 'PREMIUM_CARRIED_AS_DEBT',
  'PREMIUM_SET_OFF', 'PREMIUM_SET_OFF_RELEASED',
  'PREMIUM_TAKEN_TO_OFFICE', 'PREMIUM_TAKEN_TO_OFFICE_CANCELLED', 'DEBT_CLOSED_UNCOLLECTED',
  'REFUND_OWED', 'REFUND_CREDITED', 'REFUND_CREDIT_CANCELLED', 'REFUND_PAID', 'REFUND_PAID_RETURNED',
  'CLAIM_MONEY_RECEIVED', 'CLAIM_MONEY_RECEIVED_CANCELLED', 'CLAIM_MONEY_HANDED_OVER', 'CLAIM_MONEY_HANDED_OVER_RETURNED',
  'INSURER_SURPLUS_RECEIVED', 'INSURER_SURPLUS_SENT', 'OTHER_PURPOSE_IN', 'OTHER_PURPOSE_OUT',
  'BANK_DIFFERENCE_CLOSED', 'BANK_DIFFERENCE_EXPLAINED',
  'COMMISSION_EARNED', 'COMMISSION_CORRECTED', 'COMMISSION_RECEIVED', 'COMMISSION_BEFORE_LEDGER',
  'COMMISSION_DIFFERENCE_CLOSED', 'CUSTOMER_FEE');

-- ════════ (1) The office's own chart of accounts ════════════════════════════════════════════════════
CREATE TABLE "LedgerAccount" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "code" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "nameEn" TEXT,
    "kind" "LedgerAccountKind" NOT NULL,
    "parentId" TEXT,
    "retiredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByUserId" TEXT NOT NULL,
    CONSTRAINT "LedgerAccount_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "LedgerAccount_said" CHECK (length(btrim("code")) > 0 AND length(btrim("nameAr")) > 0 AND "parentId" IS DISTINCT FROM "id")
);
CREATE UNIQUE INDEX "LedgerAccount_organizationId_code_key" ON "LedgerAccount"("organizationId", "code");
CREATE INDEX "LedgerAccount_parentId_idx" ON "LedgerAccount"("parentId");
ALTER TABLE "LedgerAccount" ADD CONSTRAINT "LedgerAccount_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- (2) Each kind of movement is mapped to its accounts once, or the office says why it has no entry.
CREATE TABLE "PostingRule" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "eventKind" "LedgerEventKind" NOT NULL,
    "part" TEXT NOT NULL,
    "debitAccountId" TEXT,
    "creditAccountId" TEXT,
    "noEntryReason" TEXT,
    "setByUserId" TEXT NOT NULL,
    "setAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PostingRule_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PostingRule_two_accounts_or_a_reason" CHECK (
      ("debitAccountId" IS NOT NULL AND "creditAccountId" IS NOT NULL AND "debitAccountId" <> "creditAccountId" AND "noEntryReason" IS NULL)
      OR ("debitAccountId" IS NULL AND "creditAccountId" IS NULL AND "noEntryReason" IS NOT NULL AND length(btrim("noEntryReason")) >= 10))
);
CREATE UNIQUE INDEX "PostingRule_organizationId_eventKind_part_key" ON "PostingRule"("organizationId", "eventKind", "part");
CREATE INDEX "PostingRule_debitAccountId_idx" ON "PostingRule"("debitAccountId");
CREATE INDEX "PostingRule_creditAccountId_idx" ON "PostingRule"("creditAccountId");
ALTER TABLE "PostingRule" ADD CONSTRAINT "PostingRule_debitAccountId_fkey" FOREIGN KEY ("debitAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PostingRule" ADD CONSTRAINT "PostingRule_creditAccountId_fkey" FOREIGN KEY ("creditAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ════════ (5) and (7) Financial years and periods ═══════════════════════════════════════════════════
CREATE TABLE "LedgerYear" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "commissionBasis" "CommissionIncomeBasis" NOT NULL,
    "declaredByUserId" TEXT NOT NULL,
    "declaredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LedgerYear_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "LedgerYear_is_a_year" CHECK ("endsOn" > "startsOn" AND "endsOn" < "startsOn" + INTERVAL '24 months')
);
CREATE UNIQUE INDEX "LedgerYear_organizationId_endsOn_key" ON "LedgerYear"("organizationId", "endsOn");
CREATE TABLE "LedgerPeriodEvent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "number" INTEGER NOT NULL,
    "action" "LedgerPeriodAction" NOT NULL,
    "month" DATE NOT NULL,
    "closedThrough" DATE NOT NULL,
    "reason" TEXT,
    "actedByUserId" TEXT NOT NULL,
    "actedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LedgerPeriodEvent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "LedgerPeriodEvent_reopened_with_a_reason" CHECK ("action" = 'CLOSE' OR ("reason" IS NOT NULL AND length(btrim("reason")) >= 10)),
    CONSTRAINT "LedgerPeriodEvent_of_a_month" CHECK ("month" = date_trunc('month', "month")::date)
);
CREATE UNIQUE INDEX "LedgerPeriodEvent_organizationId_number_key" ON "LedgerPeriodEvent"("organizationId", "number");

-- ════════ (4) What a person asks to write, or to reverse ════════════════════════════════════════════
CREATE TABLE "JournalRequest" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "kind" "JournalRequestKind" NOT NULL,
    "series" "InvoiceSeries" NOT NULL,
    "entryDate" DATE NOT NULL,
    "reversesEntryId" TEXT,
    "description" TEXT NOT NULL,
    "requestedByUserId" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decision" "DebtClosureDecision",
    "decisionReason" TEXT,
    "decidedByUserId" TEXT,
    "decidedAt" TIMESTAMP(3),
    "combinedDutyActId" TEXT,
    CONSTRAINT "JournalRequest_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "JournalRequest_said" CHECK (length(btrim("description")) >= 10 AND ("kind" = 'REVERSAL') = ("reversesEntryId" IS NOT NULL)),
    CONSTRAINT "JournalRequest_decided_whole"
      CHECK ((("decision" IS NULL) = ("decidedByUserId" IS NULL)) AND (("decision" IS NULL) = ("decidedAt" IS NULL))
         AND ("decision" IS DISTINCT FROM 'REFUSED' OR ("decisionReason" IS NOT NULL AND length(btrim("decisionReason")) >= 10))),
    -- The twenty-second maker/checker pair.
    CONSTRAINT "JournalRequest_maker_checker_distinct"
      CHECK ("decidedByUserId" IS NULL OR "decidedByUserId" <> "requestedByUserId" OR "combinedDutyActId" IS NOT NULL)
);
CREATE INDEX "JournalRequest_organizationId_requestedAt_idx" ON "JournalRequest"("organizationId", "requestedAt" DESC);
CREATE INDEX "JournalRequest_reversesEntryId_idx" ON "JournalRequest"("reversesEntryId");
CREATE INDEX "JournalRequest_combinedDutyActId_idx" ON "JournalRequest"("combinedDutyActId");
CREATE UNIQUE INDEX "JournalRequest_one_waiting_per_entry" ON "JournalRequest"("reversesEntryId") WHERE "decision" IS NULL;
CREATE TABLE "JournalRequestLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "requestId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "accountId" TEXT NOT NULL,
    "debit" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "credit" DECIMAL(18,3) NOT NULL DEFAULT 0,
    CONSTRAINT "JournalRequestLine_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "JournalRequestLine_one_side" CHECK ("debit" >= 0 AND "credit" >= 0 AND ("debit" > 0) <> ("credit" > 0))
);
CREATE UNIQUE INDEX "JournalRequestLine_requestId_position_key" ON "JournalRequestLine"("requestId", "position");
CREATE INDEX "JournalRequestLine_accountId_idx" ON "JournalRequestLine"("accountId");

-- ════════ (3) Entries ═══════════════════════════════════════════════════════════════════════════════
CREATE TABLE "JournalCounter" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "series" "InvoiceSeries" NOT NULL,
    "year" INTEGER NOT NULL,
    "lastNumber" INTEGER NOT NULL,
    CONSTRAINT "JournalCounter_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "JournalCounter_organizationId_series_year_key" ON "JournalCounter"("organizationId", "series", "year");
CREATE TABLE "JournalEntry" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "series" "InvoiceSeries" NOT NULL,
    "year" INTEGER NOT NULL,
    "number" INTEGER NOT NULL,
    "kind" "JournalEntryKind" NOT NULL,
    "entryDate" DATE NOT NULL,
    "occurredOn" DATE NOT NULL,
    "eventKind" "LedgerEventKind",
    "sourceId" TEXT,
    "round" INTEGER,
    "reversesEntryId" TEXT,
    "requestId" TEXT,
    "ledgerYearId" TEXT,
    "customerId" TEXT,
    "insurerId" TEXT,
    "policyId" TEXT,
    "recordedByUserId" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JournalEntry_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "JournalEntry_says_where_it_came_from" CHECK (
      ("kind" = 'EVENT' AND "eventKind" IS NOT NULL AND "sourceId" IS NOT NULL AND "round" >= 1 AND "reversesEntryId" IS NULL AND "requestId" IS NULL AND "ledgerYearId" IS NULL)
      OR ("kind" = 'MANUAL' AND "requestId" IS NOT NULL AND "eventKind" IS NULL AND "sourceId" IS NULL AND "round" IS NULL AND "reversesEntryId" IS NULL AND "ledgerYearId" IS NULL)
      OR ("kind" = 'REVERSAL' AND "reversesEntryId" IS NOT NULL AND "eventKind" IS NULL AND "sourceId" IS NULL AND "round" IS NULL AND ("requestId" IS NOT NULL) <> ("ledgerYearId" IS NOT NULL))
      OR ("kind" = 'YEAR_CLOSE' AND "ledgerYearId" IS NOT NULL AND "eventKind" IS NULL AND "sourceId" IS NULL AND "round" IS NULL AND "reversesEntryId" IS NULL AND "requestId" IS NULL))
);
CREATE UNIQUE INDEX "JournalEntry_organizationId_series_year_number_key" ON "JournalEntry"("organizationId", "series", "year", "number");
CREATE UNIQUE INDEX "JournalEntry_organizationId_eventKind_sourceId_round_key" ON "JournalEntry"("organizationId", "eventKind", "sourceId", "round");
CREATE UNIQUE INDEX "JournalEntry_reversesEntryId_key" ON "JournalEntry"("reversesEntryId");
CREATE INDEX "JournalEntry_organizationId_entryDate_idx" ON "JournalEntry"("organizationId", "entryDate");
CREATE INDEX "JournalEntry_requestId_idx" ON "JournalEntry"("requestId");
CREATE INDEX "JournalEntry_ledgerYearId_idx" ON "JournalEntry"("ledgerYearId");
CREATE INDEX "JournalEntry_customerId_idx" ON "JournalEntry"("customerId");
CREATE INDEX "JournalEntry_insurerId_idx" ON "JournalEntry"("insurerId");
CREATE INDEX "JournalEntry_policyId_idx" ON "JournalEntry"("policyId");
CREATE TABLE "JournalLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "entryId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "accountId" TEXT NOT NULL,
    "part" TEXT,
    "debit" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "credit" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "currency" TEXT,
    "foreignAmount" DECIMAL(18,3),
    "exchangeRate" DECIMAL(18,6),
    CONSTRAINT "JournalLine_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "JournalLine_one_side" CHECK ("debit" >= 0 AND "credit" >= 0 AND ("debit" > 0) <> ("credit" > 0)),
    CONSTRAINT "JournalLine_foreign_money_whole" CHECK (("currency" IS NULL) = ("foreignAmount" IS NULL) AND ("currency" IS NULL) = ("exchangeRate" IS NULL))
);
CREATE UNIQUE INDEX "JournalLine_entryId_position_key" ON "JournalLine"("entryId", "position");
CREATE INDEX "JournalLine_accountId_idx" ON "JournalLine"("accountId");

-- (8) The figure of the required capital is the office's own (owner decision 20 is unresolved).
CREATE TABLE "RequiredCapital" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "amount" DECIMAL(18,3) NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RequiredCapital_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RequiredCapital_is_above_zero" CHECK ("amount" > 0)
);
CREATE INDEX "RequiredCapital_organizationId_recordedAt_idx" ON "RequiredCapital"("organizationId", "recordedAt" DESC);

ALTER TABLE "JournalRequest" ADD CONSTRAINT "JournalRequest_reversesEntryId_fkey" FOREIGN KEY ("reversesEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "JournalRequest" ADD CONSTRAINT "JournalRequest_combinedDutyActId_fkey" FOREIGN KEY ("combinedDutyActId") REFERENCES "CombinedDutyAct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "JournalRequestLine" ADD CONSTRAINT "JournalRequestLine_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "JournalRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "JournalRequestLine" ADD CONSTRAINT "JournalRequestLine_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_reversesEntryId_fkey" FOREIGN KEY ("reversesEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "JournalRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_ledgerYearId_fkey" FOREIGN KEY ("ledgerYearId") REFERENCES "LedgerYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "Policy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['LedgerAccount', 'PostingRule', 'LedgerYear', 'LedgerPeriodEvent', 'JournalRequest', 'JournalRequestLine',
                           'JournalCounter', 'JournalEntry', 'JournalLine', 'RequiredCapital'] LOOP
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE', t, t || '_organizationId_fkey');
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING ("organizationId" = current_setting(''app.current_org_id'', true)) WITH CHECK ("organizationId" = current_setting(''app.current_org_id'', true))',
                   t || '_tenant_isolation', t);
  END LOOP;
END $$;

-- ════════ What the database itself refuses ══════════════════════════════════════════════════════════
-- One writer of an office's ledger at a time: an entry and the closing of its month can never cross.
CREATE FUNCTION ledger_one_at_a_time(p_org TEXT) RETURNS void LANGUAGE sql AS $$
  SELECT pg_advisory_xact_lock(hashtext(p_org), hashtext('the office ledger'))
$$;

-- The last day that is closed, or nothing. Closing a month closes everything before it.
CREATE FUNCTION ledger_closed_through(p_org TEXT) RETURNS DATE LANGUAGE sql STABLE AS $$
  SELECT "closedThrough" FROM "LedgerPeriodEvent" WHERE "organizationId" = p_org ORDER BY "number" DESC LIMIT 1
$$;

CREATE FUNCTION ledger_account_is_in_use(p_id TEXT) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM "JournalLine" WHERE "accountId" = p_id)
      OR EXISTS (SELECT 1 FROM "JournalRequestLine" WHERE "accountId" = p_id)
      OR EXISTS (SELECT 1 FROM "PostingRule" WHERE "debitAccountId" = p_id OR "creditAccountId" = p_id)
$$;

CREATE FUNCTION ledger_account_is_sound() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE up "LedgerAccount"; at TEXT := NEW."parentId"; steps INT := 0;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW."kind" <> OLD."kind" OR NEW."code" <> OLD."code" OR NEW."parentId" IS DISTINCT FROM OLD."parentId")
     AND ledger_account_is_in_use(OLD."id") THEN
    RAISE EXCEPTION 'an account that is in use keeps its code, its kind and its place' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW."kind" <> OLD."kind" AND EXISTS (SELECT 1 FROM "LedgerAccount" c WHERE c."parentId" = NEW."id") THEN
    RAISE EXCEPTION 'an account with accounts under it keeps its kind' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."parentId" IS NOT NULL AND (TG_OP = 'INSERT' OR NEW."parentId" IS DISTINCT FROM OLD."parentId" OR NEW."kind" <> OLD."kind") THEN
    SELECT * INTO up FROM "LedgerAccount" WHERE "id" = NEW."parentId" FOR UPDATE;
    IF up."organizationId" IS DISTINCT FROM NEW."organizationId" OR up."kind" <> NEW."kind" OR up."retiredAt" IS NOT NULL THEN
      RAISE EXCEPTION 'an account stands under one of its own kind that is in force' USING ERRCODE = 'check_violation';
    END IF;
    IF ledger_account_is_in_use(up."id") THEN
      RAISE EXCEPTION 'an account that has entries or a rule takes no account under it' USING ERRCODE = 'check_violation';
    END IF;
    WHILE at IS NOT NULL LOOP
      steps := steps + 1;
      IF at = NEW."id" OR steps > 20 THEN
        RAISE EXCEPTION 'an account does not stand under itself' USING ERRCODE = 'check_violation';
      END IF;
      SELECT "parentId" INTO at FROM "LedgerAccount" WHERE "id" = at;
    END LOOP;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW."retiredAt" IS NOT NULL AND OLD."retiredAt" IS NULL
     AND (EXISTS (SELECT 1 FROM "LedgerAccount" c WHERE c."parentId" = NEW."id" AND c."retiredAt" IS NULL)
          OR EXISTS (SELECT 1 FROM "PostingRule" r WHERE r."debitAccountId" = NEW."id" OR r."creditAccountId" = NEW."id")) THEN
    RAISE EXCEPTION 'an account a rule names, or with accounts in force under it, is not retired' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "LedgerAccount_is_sound" BEFORE INSERT OR UPDATE ON "LedgerAccount" FOR EACH ROW EXECUTE FUNCTION ledger_account_is_sound();

-- An entry, a rule and a request name an account of this office that takes entries: in force, nothing under it.
CREATE FUNCTION ledger_takes_entries(p_account TEXT, p_org TEXT, p_retired_too BOOLEAN) RETURNS void LANGUAGE plpgsql AS $$
DECLARE a "LedgerAccount";
BEGIN
  SELECT * INTO a FROM "LedgerAccount" WHERE "id" = p_account FOR SHARE;
  IF a."organizationId" IS DISTINCT FROM p_org OR (a."retiredAt" IS NOT NULL AND NOT p_retired_too)
     OR EXISTS (SELECT 1 FROM "LedgerAccount" c WHERE c."parentId" = p_account) THEN
    RAISE EXCEPTION 'this account takes no entries: it is retired, or it only gathers the accounts under it' USING ERRCODE = 'check_violation';
  END IF;
END $$;
CREATE FUNCTION posting_rule_is_sound() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."debitAccountId" IS NOT NULL THEN
    PERFORM ledger_takes_entries(NEW."debitAccountId", NEW."organizationId", FALSE);
    PERFORM ledger_takes_entries(NEW."creditAccountId", NEW."organizationId", FALSE);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PostingRule_is_sound" BEFORE INSERT OR UPDATE ON "PostingRule" FOR EACH ROW EXECUTE FUNCTION posting_rule_is_sound();

CREATE FUNCTION ledger_year_is_sound() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'a financial year keeps its days and its basis' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN
    PERFORM ledger_one_at_a_time(OLD."organizationId");
    IF EXISTS (SELECT 1 FROM "JournalEntry" e WHERE e."organizationId" = OLD."organizationId"
                AND (e."occurredOn" BETWEEN OLD."startsOn" AND OLD."endsOn" OR e."entryDate" BETWEEN OLD."startsOn" AND OLD."endsOn")) THEN
      RAISE EXCEPTION 'a financial year with entries keeps its basis' USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;
  PERFORM ledger_one_at_a_time(NEW."organizationId");
  IF EXISTS (SELECT 1 FROM "LedgerYear" y WHERE y."organizationId" = NEW."organizationId"
              AND y."startsOn" <= NEW."endsOn" AND y."endsOn" >= NEW."startsOn") THEN
    RAISE EXCEPTION 'two financial years do not share a day' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "LedgerYear_is_sound" BEFORE INSERT OR UPDATE OR DELETE ON "LedgerYear" FOR EACH ROW EXECUTE FUNCTION ledger_year_is_sound();

CREATE FUNCTION ledger_period_moves_one_step() RETURNS trigger LANGUAGE plpgsql AS $$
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
    NEW."closedThrough" := NEW."month" - 1;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "LedgerPeriodEvent_moves_one_step" BEFORE INSERT ON "LedgerPeriodEvent" FOR EACH ROW EXECUTE FUNCTION ledger_period_moves_one_step();

-- Issued by the database inside the transaction, like an invoice's number: general and life apart, one after
-- the other with none missing, from one every year (art. 17/د and 17/أ/٧).
CREATE FUNCTION journal_entry_is_sound() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE until DATE; was "JournalEntry"; before_it INT;
BEGIN
  PERFORM ledger_one_at_a_time(NEW."organizationId");
  -- The moment of the transaction: a line is added to an entry in the transaction that wrote it, never after.
  NEW."recordedAt" := (now() AT TIME ZONE 'UTC')::timestamp(3);
  IF NEW."entryDate" > "today_in_jordan"() THEN
    RAISE EXCEPTION 'an entry is not dated on a day still to come' USING ERRCODE = 'check_violation';
  END IF;
  until := ledger_closed_through(NEW."organizationId");
  IF until IS NOT NULL AND NEW."entryDate" <= until THEN
    RAISE EXCEPTION 'nothing is posted into a closed period (closed through %)', until USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."kind" = 'EVENT' THEN
    SELECT count(*) INTO before_it FROM "JournalEntry" e
     WHERE e."organizationId" = NEW."organizationId" AND e."eventKind" = NEW."eventKind" AND e."sourceId" = NEW."sourceId";
    IF NEW."round" <> before_it + 1 OR EXISTS (
         SELECT 1 FROM "JournalEntry" e WHERE e."organizationId" = NEW."organizationId" AND e."eventKind" = NEW."eventKind" AND e."sourceId" = NEW."sourceId"
            AND NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."reversesEntryId" = e."id")) THEN
      RAISE EXCEPTION 'a movement is posted once; again only after its entry was reversed' USING ERRCODE = 'check_violation';
    END IF;
  ELSIF NEW."kind" = 'REVERSAL' THEN
    SELECT * INTO was FROM "JournalEntry" WHERE "id" = NEW."reversesEntryId";
    IF was."organizationId" IS DISTINCT FROM NEW."organizationId" OR was."kind" = 'REVERSAL' OR was."series" <> NEW."series"
       OR (was."kind" = 'YEAR_CLOSE') <> (NEW."ledgerYearId" IS NOT NULL) OR was."entryDate" > NEW."entryDate" THEN
      RAISE EXCEPTION 'a reversal names an entry of its own series, on its day or after it' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  NEW."year" := extract(year FROM NEW."entryDate")::int;
  INSERT INTO "JournalCounter" ("id", "organizationId", "series", "year", "lastNumber")
    VALUES (gen_random_uuid()::text, NEW."organizationId", NEW."series", NEW."year", 1)
    ON CONFLICT ("organizationId", "series", "year") DO UPDATE SET "lastNumber" = "JournalCounter"."lastNumber" + 1
    RETURNING "lastNumber" INTO NEW."number";
  RETURN NEW;
END $$;
CREATE TRIGGER "JournalEntry_is_sound" BEFORE INSERT ON "JournalEntry" FOR EACH ROW EXECUTE FUNCTION journal_entry_is_sound();

CREATE FUNCTION journal_counter_only_rises() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the counter of an office''s journal only goes up' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "JournalCounter_only_rises" BEFORE UPDATE ON "JournalCounter"
  FOR EACH ROW WHEN (NEW."lastNumber" <> OLD."lastNumber" + 1) EXECUTE FUNCTION journal_counter_only_rises();
CREATE TRIGGER "JournalCounter_is_kept" BEFORE DELETE ON "JournalCounter" FOR EACH ROW EXECUTE FUNCTION journal_counter_only_rises();

CREATE FUNCTION journal_line_is_sound() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE e "JournalEntry";
BEGIN
  SELECT * INTO e FROM "JournalEntry" WHERE "id" = NEW."entryId";
  IF e."organizationId" IS DISTINCT FROM NEW."organizationId" OR e."recordedAt" <> (now() AT TIME ZONE 'UTC')::timestamp(3) THEN
    RAISE EXCEPTION 'no line is added to an entry that was posted' USING ERRCODE = 'check_violation';
  END IF;
  -- Only what a person writes by hand is kept from an account that was retired: a reversal, the closing of a year and
  -- the opposite of a movement reach the account the first entry went to.
  PERFORM ledger_takes_entries(NEW."accountId", NEW."organizationId", e."kind" <> 'MANUAL');
  RETURN NEW;
END $$;
CREATE TRIGGER "JournalLine_is_sound" BEFORE INSERT ON "JournalLine" FOR EACH ROW EXECUTE FUNCTION journal_line_is_sound();

-- 🔴 IT BALANCES TO THE FILS OR IT IS NOT WRITTEN. Checked when the transaction ends; a reversal is its entry,
-- line for line, the other way round.
CREATE FUNCTION journal_entry_balances() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_id TEXT := CASE WHEN TG_TABLE_NAME = 'JournalEntry' THEN to_jsonb(NEW)->>'id' ELSE to_jsonb(NEW)->>'entryId' END;
        e "JournalEntry"; d NUMERIC; c NUMERIC; n INT; approved BOOLEAN;
BEGIN
  SELECT * INTO e FROM "JournalEntry" WHERE "id" = v_id;
  SELECT COALESCE(sum("debit"), 0), COALESCE(sum("credit"), 0), count(*) INTO d, c, n FROM "JournalLine" WHERE "entryId" = v_id;
  IF d <> c OR n < 2 THEN
    RAISE EXCEPTION 'the journal entry does not balance: debit %, credit %, over % lines', d, c, n USING ERRCODE = 'check_violation';
  END IF;
  IF TG_TABLE_NAME = 'JournalEntry' THEN
    IF e."reversesEntryId" IS NOT NULL AND EXISTS (
         SELECT 1 FROM (SELECT "accountId", "debit", "credit" FROM "JournalLine" WHERE "entryId" = e."reversesEntryId") a
           FULL JOIN (SELECT "accountId", "credit" AS "debit", "debit" AS "credit" FROM "JournalLine" WHERE "entryId" = v_id) b USING ("accountId")
          GROUP BY "accountId" HAVING COALESCE(sum(a."debit" - a."credit"), 0) <> COALESCE(sum(b."debit" - b."credit"), 0)) THEN
      RAISE EXCEPTION 'a reversal is the entry it reverses, the other way round' USING ERRCODE = 'check_violation';
    END IF;
    IF e."requestId" IS NOT NULL THEN
      SELECT r."decision" = 'APPROVED' INTO approved FROM "JournalRequest" r WHERE r."id" = e."requestId";
      IF approved IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'an entry a person asked for is written when it is approved' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "JournalEntry_balances" AFTER INSERT ON "JournalEntry"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION journal_entry_balances();
CREATE CONSTRAINT TRIGGER "JournalLine_balances" AFTER INSERT ON "JournalLine"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION journal_entry_balances();

CREATE FUNCTION journal_request_is_whole() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_id TEXT := CASE WHEN TG_TABLE_NAME = 'JournalRequest' THEN to_jsonb(NEW)->>'id' ELSE to_jsonb(NEW)->>'requestId' END;
        r "JournalRequest"; d NUMERIC; c NUMERIC; n INT;
BEGIN
  SELECT * INTO r FROM "JournalRequest" WHERE "id" = v_id;
  SELECT COALESCE(sum("debit"), 0), COALESCE(sum("credit"), 0), count(*) INTO d, c, n FROM "JournalRequestLine" WHERE "requestId" = v_id;
  IF (r."kind" = 'MANUAL' AND (d <> c OR n < 2)) OR (r."kind" = 'REVERSAL' AND n > 0) THEN
    RAISE EXCEPTION 'the entry asked for does not balance: debit %, credit %, over % lines', d, c, n USING ERRCODE = 'check_violation';
  END IF;
  IF r."decision" = 'APPROVED' AND NOT EXISTS (SELECT 1 FROM "JournalEntry" e WHERE e."requestId" = v_id) THEN
    RAISE EXCEPTION 'what was approved is written, in the same transaction' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "JournalRequest_is_whole" AFTER INSERT OR UPDATE ON "JournalRequest"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION journal_request_is_whole();
CREATE CONSTRAINT TRIGGER "JournalRequestLine_is_whole" AFTER INSERT ON "JournalRequestLine"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION journal_request_is_whole();
CREATE FUNCTION journal_request_line_is_sound() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "JournalRequest" r WHERE r."id" = NEW."requestId" AND r."decision" IS NOT NULL) THEN
    RAISE EXCEPTION 'no line is added to a request that was answered' USING ERRCODE = 'check_violation';
  END IF;
  PERFORM ledger_takes_entries(NEW."accountId", NEW."organizationId", FALSE);
  RETURN NEW;
END $$;
CREATE TRIGGER "JournalRequestLine_is_sound" BEFORE INSERT ON "JournalRequestLine" FOR EACH ROW EXECUTE FUNCTION journal_request_line_is_sound();

CREATE FUNCTION journal_request_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Module 11 (owner decision 240/4): the one erasure, and nothing else, may pass.
  IF TG_OP = 'UPDATE' THEN
    IF "erasure_permits"(TG_TABLE_NAME, to_jsonb(OLD), to_jsonb(NEW)) THEN RETURN NEW; END IF;
    IF OLD."decision" IS NULL AND NEW."decision" IS NOT NULL
       AND to_jsonb(NEW) - 'decision' - 'decisionReason' - 'decidedByUserId' - 'decidedAt' - 'combinedDutyActId'
         = to_jsonb(OLD) - 'decision' - 'decisionReason' - 'decidedByUserId' - 'decidedAt' - 'combinedDutyActId' THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'a request for an entry is answered once and never changed or deleted' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "JournalRequest_is_kept" BEFORE UPDATE OR DELETE ON "JournalRequest" FOR EACH ROW EXECUTE FUNCTION journal_request_is_kept();

CREATE FUNCTION ledger_row_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'what was posted is never changed or deleted: a reversal and a new entry correct it' USING ERRCODE = 'check_violation';
END $$;
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['JournalEntry', 'JournalLine', 'JournalRequestLine', 'LedgerPeriodEvent', 'RequiredCapital'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION ledger_row_is_kept()', t || '_is_kept', t);
  END LOOP;
END $$;

-- What is free text about a customer goes with him (module 11, owner decision 239): the reason of a reversal of
-- an entry of his. ⛔ The entry keeps its figures and his number, and holds no name (owner decision 240).
INSERT INTO "erasure_private"."reach" ("step", "tbl", "fk", "parent") VALUES
  (167, 'JournalEntry', 'customerId', 'Customer'),
  (168, 'JournalRequest', 'reversesEntryId', 'JournalEntry');
INSERT INTO "erasure_private"."identity_column" ("tbl", "col", "mode") VALUES
  ('JournalRequest', 'description', 'TEXT'), ('JournalRequest', 'decisionReason', 'TEXT');

-- ════════ Every movement the system writes, as the ledger reads it ══════════════════════════════════
-- One row for each PART of each movement, in dinars: what moved, on what day, for whom. Nothing is stored:
-- a movement is posted when a journal entry names it, and waits while none does.
--   "ruleKind"/"rulePart"  the posting rule it takes (a correction takes its original's);
--   "followsKind"/…        what it is the opposite or the correction of: it goes to the SAME accounts that one
--                          was posted to, so an account comes back to nothing even where the rule changed since;
--   "waits"                NO_RATE: money in another currency whose rate was never stored ⛔ and is not fetched;
--                          NO_YEAR: a commission on a day of no declared financial year, so of no known basis.
CREATE FUNCTION ledger_jordan_day(p_at TIMESTAMP) RETURNS DATE LANGUAGE sql STABLE AS $$
  SELECT ((p_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Amman')::date
$$;

-- What is still to be posted of a settlement's payments: each one's share of the commissions whose year counts
-- income as it is EARNED (they pay a debt), and of those whose year counts it as it is RECEIVED (they are the
-- income itself, its tax apart). Counted cumulatively, so the parts come to the whole to the fils.
CREATE FUNCTION ledger_settlement_payments() RETURNS TABLE (
  "what" TEXT, "sourceId" TEXT, "settlementId" TEXT, "series" "InvoiceSeries", "insurerId" TEXT, "occurredOn" DATE, "recordedAt" TIMESTAMP,
  "amount" NUMERIC, "ofDebt" NUMERIC, "ofIncome" NUMERIC, "ofTax" NUMERIC, "noYear" BOOLEAN)
LANGUAGE sql STABLE AS $$
  WITH held AS (
    SELECT l."settlementId" AS sid,
           sum(m."amount" + m."taxAmount") AS whole,
           sum(CASE WHEN y."commissionBasis" = 'RECEIVED' THEN 0 ELSE m."amount" + m."taxAmount" END) AS debt,
           sum(CASE WHEN y."commissionBasis" = 'RECEIVED' THEN m."taxAmount" ELSE 0 END) AS tax,
           bool_or(y."id" IS NULL) AS no_year
      FROM "CommissionSettlementLine" l
      JOIN "CommissionMovement" m ON m."id" = l."movementId"
      LEFT JOIN "CommissionMovement" o ON o."id" = m."originalId"
      LEFT JOIN "LedgerYear" y ON COALESCE(o."occurredOn", m."occurredOn") BETWEEN y."startsOn" AND y."endsOn"
     GROUP BY 1
  ), paid AS (
    SELECT 'SET_OFF' AS what, l."id" AS source, l."settlementId" AS sid, ledger_jordan_day(s."preparedAt") AS day, s."preparedAt" AS at, l."setOffAmount" AS amount
      FROM "CommissionSettlementLine" l JOIN "CommissionSettlement" s ON s."id" = l."settlementId" WHERE l."carriedPremiumId" IS NOT NULL
    UNION ALL
    SELECT 'RECEIPT', r."id", r."settlementId", r."receivedOn", r."recordedAt", r."amount" FROM "CommissionReceipt" r
  ), running AS (
    SELECT p.*, h.whole, h.debt, h.tax, h.no_year,
           sum(p.amount) OVER (PARTITION BY p.sid ORDER BY p.at, p.source) AS upto
      FROM paid p JOIN held h ON h.sid = p.sid
  ), shared AS (
    SELECT r.*, upto - amount AS before_it,
           CASE WHEN debt = whole THEN upto ELSE round(debt * upto / whole, 3) END AS debt_to,
           CASE WHEN debt = whole THEN upto - amount ELSE round(debt * (upto - amount) / whole, 3) END AS debt_was,
           round(tax * upto / whole, 3) AS tax_to, round(tax * (upto - amount) / whole, 3) AS tax_was
      FROM running r
  )
  SELECT what, source, sid, s."series", s."insurerId", day, at, amount,
         debt_to - debt_was, amount - (debt_to - debt_was) - (tax_to - tax_was), tax_to - tax_was, no_year
    FROM shared JOIN "CommissionSettlement" s ON s."id" = sid
  UNION ALL
  -- A settlement closed with a difference: what was never paid of the debt, or came above it. Income counted as
  -- it is received has nothing to close.
  SELECT 'CLOSED', s."id", s."id", s."series", s."insurerId", ledger_jordan_day(s."closedAt"), s."closedAt", -s."differenceClosed",
         h.debt - COALESCE((SELECT x.debt_to FROM shared x WHERE x.sid = s."id" ORDER BY x.upto DESC, x.at DESC LIMIT 1), 0), 0, 0, h.no_year
    FROM "CommissionSettlement" s JOIN held h ON h.sid = s."id" WHERE s."closedAt" IS NOT NULL
$$;

-- What the office counted a customer is owed back, before any credit of the insurer: the figure of his endorsement.
CREATE FUNCTION ledger_refund_counted(p_refund TEXT) RETURNS NUMERIC LANGUAGE sql STABLE AS $$
  SELECT COALESCE(NULLIF(abs(e."premiumAdjustment"), 0), r."amount") FROM "Refund" r JOIN "Endorsement" e ON e."id" = r."endorsementId" WHERE r."id" = p_refund
$$;

CREATE FUNCTION ledger_parts() RETURNS TABLE (
  "kind" "LedgerEventKind", "sourceId" TEXT, "part" TEXT, "ruleKind" "LedgerEventKind", "rulePart" TEXT,
  "amount" NUMERIC, "currency" TEXT, "foreignAmount" NUMERIC, "exchangeRate" NUMERIC,
  "occurredOn" DATE, "recordedAt" TIMESTAMP, "series" "InvoiceSeries",
  "customerId" TEXT, "insurerId" TEXT, "policyId" TEXT,
  "followsKind" "LedgerEventKind", "followsSourceId" TEXT, "waits" TEXT)
LANGUAGE sql STABLE AS $$
  -- Invoices. The tax and the fees are the insurer's, a debt to him from the day of issue (owner decision 241/1).
  SELECT i.kind, i."id", v.part, i.rule_kind, v.part, v.sign * v.amount, NULLIF(i."currency", 'JOD'), CASE WHEN i."currency" <> 'JOD' THEN v.sign * v.amount END, NULL::numeric,
         ledger_jordan_day(i.at), i.at, invoice_series_of(i."policyId"), i."customerId", COALESCE(p."insurerId", b."insurerId"), i."policyId",
         i.follows, CASE WHEN i.follows IS NOT NULL THEN i."id" END, CASE WHEN i."currency" <> 'JOD' THEN 'NO_RATE' END
    FROM (SELECT x.*, x."createdAt" AS at, 1 AS sign, NULL::"LedgerEventKind" AS follows,
                 (CASE WHEN x."invoiceType" = 'opening_balance' THEN 'OPENING_BALANCE' ELSE 'INVOICE_ISSUED' END)::"LedgerEventKind" AS kind,
                 (CASE WHEN x."invoiceType" = 'opening_balance' THEN 'OPENING_BALANCE' ELSE 'INVOICE_ISSUED' END)::"LedgerEventKind" AS rule_kind
            FROM "Invoice" x
          UNION ALL
          SELECT x.*, x."cancelledAt", -1,
                 (CASE WHEN x."invoiceType" = 'opening_balance' THEN 'OPENING_BALANCE' ELSE 'INVOICE_ISSUED' END)::"LedgerEventKind",
                 'INVOICE_CANCELLED',
                 (CASE WHEN x."invoiceType" = 'opening_balance' THEN 'OPENING_BALANCE' ELSE 'INVOICE_ISSUED' END)::"LedgerEventKind"
            FROM "Invoice" x WHERE x."cancelledAt" IS NOT NULL) i
    LEFT JOIN "Policy" p ON p."id" = i."policyId"
    LEFT JOIN "OpeningBalance" b ON b."invoiceId" = i."id"
    CROSS JOIN LATERAL (VALUES
      ('PREMIUM', i."premiumAmount", i.sign, i."invoiceType" <> 'opening_balance'), ('TAX', i."taxAmount", i.sign, i."invoiceType" <> 'opening_balance'),
      ('FEES', i."feesAmount", i.sign, i."invoiceType" <> 'opening_balance'),
      ('OWED_TO_INSURER', i."totalAmount", i.sign, i."invoiceType" = 'opening_balance' AND b."insurerId" IS NOT NULL),
      ('OWED_TO_OFFICE', i."totalAmount", i.sign, i."invoiceType" = 'opening_balance' AND b."insurerId" IS NULL)) AS v(part, amount, sign, stands)
   WHERE v.stands AND v.amount <> 0
  UNION ALL
  -- Money that moved (modules 7, 8, 9 and 14), at the rate stored on the movement and at no other.
  SELECT k.kind, m."id", k.part, k.rule_kind, k.part, k.sign * COALESCE(m."amountInJod", CASE WHEN m."currency" = 'JOD' THEN m."amount" END),
         NULLIF(m."currency", 'JOD'), CASE WHEN m."currency" <> 'JOD' THEN k.sign * m."amount" END, CASE WHEN m."currency" <> 'JOD' THEN m."exchangeRate" END,
         ledger_jordan_day(m."occurredAt"), m."recordedAt", COALESCE(w."series", invoice_series_of(m."policyId")), m."customerId", m."insurerId", m."policyId",
         CASE WHEN o."id" IS NOT NULL THEN k.rule_kind END, o."id",
         CASE WHEN m."currency" <> 'JOD' AND m."amountInJod" IS NULL THEN 'NO_RATE' END
    FROM "MoneyMovement" m
    LEFT JOIN "Voucher" w ON w."id" = m."voucherId"
    CROSS JOIN LATERAL (SELECT * FROM (VALUES
      ('RECEIPT', 'PREMIUM_RECEIVED', 'PREMIUM_RECEIVED', 1, NULL),
      ('RECEIPT_CANCELLED', 'PREMIUM_RECEIVED_CANCELLED', 'PREMIUM_RECEIVED', -1, 'RECEIPT'),
      ('REMITTANCE', 'PREMIUM_SENT', 'PREMIUM_SENT', 1, NULL),
      ('REMITTANCE_RETURNED', 'PREMIUM_SENT_RETURNED', 'PREMIUM_SENT', -1, 'REMITTANCE'),
      ('PREMIUM_TAKEN_TO_OFFICE', 'PREMIUM_TAKEN_TO_OFFICE', 'PREMIUM_TAKEN_TO_OFFICE', 1, NULL),
      ('PREMIUM_TAKEN_TO_OFFICE_CANCELLED', 'PREMIUM_TAKEN_TO_OFFICE_CANCELLED', 'PREMIUM_TAKEN_TO_OFFICE', -1, 'PREMIUM_TAKEN_TO_OFFICE'),
      ('REFUND_FROM_INSURER', 'REFUND_CREDITED', 'REFUND_CREDITED', 1, NULL),
      ('REFUND_FROM_INSURER_CANCELLED', 'REFUND_CREDIT_CANCELLED', 'REFUND_CREDITED', -1, 'REFUND_FROM_INSURER'),
      ('REFUND', 'REFUND_PAID', 'REFUND_PAID', 1, NULL),
      ('REFUND_RETURNED', 'REFUND_PAID_RETURNED', 'REFUND_PAID', -1, 'REFUND'),
      ('CLAIM_MONEY_IN', 'CLAIM_MONEY_RECEIVED', 'CLAIM_MONEY_RECEIVED', 1, NULL),
      ('CLAIM_MONEY_IN_CANCELLED', 'CLAIM_MONEY_RECEIVED_CANCELLED', 'CLAIM_MONEY_RECEIVED', -1, 'CLAIM_MONEY_IN'),
      ('CLAIM_MONEY_OUT', 'CLAIM_MONEY_HANDED_OVER', 'CLAIM_MONEY_HANDED_OVER', 1, NULL),
      ('CLAIM_MONEY_OUT_RETURNED', 'CLAIM_MONEY_HANDED_OVER_RETURNED', 'CLAIM_MONEY_HANDED_OVER', -1, 'CLAIM_MONEY_OUT'),
      ('INSURER_SURPLUS_IN', 'INSURER_SURPLUS_RECEIVED', 'INSURER_SURPLUS_RECEIVED', 1, NULL),
      ('INSURER_SURPLUS_OUT', 'INSURER_SURPLUS_SENT', 'INSURER_SURPLUS_SENT', 1, NULL),
      ('OTHER_PURPOSE_IN', 'OTHER_PURPOSE_IN', 'OTHER_PURPOSE_IN', 1, NULL),
      ('OTHER_PURPOSE_OUT', 'OTHER_PURPOSE_OUT', 'OTHER_PURPOSE_OUT', 1, NULL)) AS t(moved, kind_, rule_, sign, opposes)
      CROSS JOIN LATERAL (SELECT t.kind_::"LedgerEventKind" AS kind, t.rule_::"LedgerEventKind" AS rule_kind,
        CASE WHEN t.rule_ = 'PREMIUM_RECEIVED' THEN CASE WHEN 'OFFICE' IN (m."toSide"::text, m."fromSide"::text) THEN 'TO_OFFICE' ELSE 'TO_TRUST' END
             WHEN t.rule_ = 'PREMIUM_SENT' THEN CASE WHEN 'OFFICE' IN (m."toSide"::text, m."fromSide"::text) THEN 'FROM_OFFICE' ELSE 'FROM_TRUST' END
             ELSE 'AMOUNT' END AS part) named
      WHERE t.moved = m."kind"::text) k
    LEFT JOIN LATERAL (SELECT x."id" FROM "MoneyMovement" x
       WHERE k.opposes IS NOT NULL AND x."voucherId" = m."voucherId" AND x."kind"::text = k.opposes AND x."amount" = m."amount"
         AND x."instalmentId" IS NOT DISTINCT FROM m."instalmentId" AND x."refundId" IS NOT DISTINCT FROM m."refundId"
         AND x."claimId" IS NOT DISTINCT FROM m."claimId"
       ORDER BY x."recordedAt", x."id" LIMIT 1) o ON TRUE
  UNION ALL
  -- The insurer gave back more or less than the office had counted: the customer is owed what came.
  SELECT CASE WHEN m."kind" = 'REFUND_FROM_INSURER' THEN 'REFUND_CREDITED' ELSE 'REFUND_CREDIT_CANCELLED' END::"LedgerEventKind", m."id", 'DIFFERENCE', 'REFUND_OWED', 'AMOUNT',
         CASE WHEN m."kind" = 'REFUND_FROM_INSURER' THEN 1 ELSE -1 END * (COALESCE(m."amountInJod", m."amount") - ledger_refund_counted(r."id")),
         NULL, NULL, NULL, ledger_jordan_day(m."occurredAt"), m."recordedAt", COALESCE(w."series", invoice_series_of(m."policyId")), m."customerId", m."insurerId", m."policyId",
         'REFUND_OWED', r."id", CASE WHEN m."currency" <> 'JOD' AND m."amountInJod" IS NULL THEN 'NO_RATE' END
    FROM "MoneyMovement" m JOIN "Refund" r ON r."id" = m."refundId" LEFT JOIN "Voucher" w ON w."id" = m."voucherId"
   WHERE m."kind" IN ('REFUND_FROM_INSURER', 'REFUND_FROM_INSURER_CANCELLED') AND COALESCE(m."amountInJod", m."amount") <> ledger_refund_counted(r."id")
  UNION ALL
  SELECT 'REFUND_OWED', r."id", 'AMOUNT', 'REFUND_OWED', 'AMOUNT', ledger_refund_counted(r."id"), NULL, NULL, NULL,
         ledger_jordan_day(r."createdAt"), r."createdAt", invoice_series_of(p."id"), p."customerId", p."insurerId", p."id", NULL, NULL, NULL
    FROM "Refund" r JOIN "Endorsement" e ON e."id" = r."endorsementId" JOIN "Policy" p ON p."id" = e."policyId"
   WHERE ledger_refund_counted(r."id") <> 0
  UNION ALL
  -- Paid by the customer straight to the insurer · owed by the office itself · closed as never to be collected.
  SELECT x.kind, x."id", 'AMOUNT', x.kind, 'AMOUNT', x."amount", NULLIF(i."currency", 'JOD'), CASE WHEN i."currency" <> 'JOD' THEN x."amount" END, NULL,
         x.day, x.at, invoice_series_of(i."policyId"), i."customerId", COALESCE(p."insurerId", b."insurerId"), i."policyId", NULL, NULL,
         CASE WHEN i."currency" <> 'JOD' THEN 'NO_RATE' END
    FROM (SELECT 'PREMIUM_PAID_DIRECT'::"LedgerEventKind" AS kind, d."id", d."instalmentId", d."amount", d."paidOn" AS day, d."recordedAt" AS at FROM "DirectPremiumPayment" d
          UNION ALL SELECT 'PREMIUM_CARRIED_AS_DEBT', c."id", c."instalmentId", c."amount", c."occurredOn", c."recordedAt" FROM "UnpaidPremiumCarriedByOffice" c WHERE c."way" = 'OFFICE_DEBT'
          UNION ALL SELECT 'DEBT_CLOSED_UNCOLLECTED', u."id", u."instalmentId", u."amount", ledger_jordan_day(u."decidedAt"), u."decidedAt" FROM "UncollectedDebtClosure" u WHERE u."decision" = 'APPROVED') x
    JOIN "InvoiceInstalment" n ON n."id" = x."instalmentId" JOIN "Invoice" i ON i."id" = n."invoiceId"
    LEFT JOIN "Policy" p ON p."id" = i."policyId" LEFT JOIN "OpeningBalance" b ON b."invoiceId" = i."id"
   WHERE x."amount" <> 0
  UNION ALL
  -- A difference with the bank that a person closed with a reason; and what turned out to be a paper after all.
  SELECT x.kind, d."id", 'AMOUNT', 'BANK_DIFFERENCE_CLOSED', 'AMOUNT', x.sign * d."difference", NULL, NULL, NULL, ledger_jordan_day(x.at), x.at,
         COALESCE(w."series", 'GENERAL'), w."customerId", COALESCE(w."insurerId", d."insurerId"), NULL,
         CASE WHEN x.sign < 0 THEN 'BANK_DIFFERENCE_CLOSED'::"LedgerEventKind" END, CASE WHEN x.sign < 0 THEN d."id" END, NULL
    FROM "MoneyDifference" d LEFT JOIN "Voucher" w ON w."id" = d."voucherId"
    LEFT JOIN LATERAL (SELECT min(t."matchedAt") AS at FROM "TrustStatementMatch" t WHERE t."lineId" = d."statementLineId") matched ON TRUE
    CROSS JOIN LATERAL (VALUES ('BANK_DIFFERENCE_CLOSED'::"LedgerEventKind", 1, d."closedAt"), ('BANK_DIFFERENCE_EXPLAINED', -1, matched.at)) AS x(kind, sign, at)
   WHERE d."kind" IN ('BANK_LINE_WITHOUT_PAPER', 'BANK_LINE_AMOUNT_DIFFERS') AND d."closedAt" IS NOT NULL AND d."difference" <> 0
     AND x.at IS NOT NULL AND (matched.at IS NULL OR matched.at > d."closedAt")
  UNION ALL
  -- The office's commission: income on the basis the office chose for the year it was earned in; its sales tax is
  -- a debt to the state. Where the basis is what is RECEIVED, nothing is posted until money comes.
  SELECT CASE WHEN m."kind" = 'EARNED' THEN 'COMMISSION_EARNED' ELSE 'COMMISSION_CORRECTED' END::"LedgerEventKind", m."id", v.part, 'COMMISSION_EARNED', v.part, v.amount, NULL, NULL, NULL,
         m."occurredOn", m."recordedAt", m."series", NULL, m."insurerId", m."policyId",
         CASE WHEN m."originalId" IS NOT NULL THEN 'COMMISSION_EARNED'::"LedgerEventKind" END, m."originalId", CASE WHEN y."id" IS NULL THEN 'NO_YEAR' END
    FROM "CommissionMovement" m
    LEFT JOIN "CommissionMovement" o ON o."id" = m."originalId"
    LEFT JOIN "LedgerYear" y ON COALESCE(o."occurredOn", m."occurredOn") BETWEEN y."startsOn" AND y."endsOn"
    CROSS JOIN LATERAL (VALUES ('NET', m."amount"), ('TAX', m."taxAmount")) AS v(part, amount)
   WHERE v.amount <> 0 AND y."commissionBasis" IS DISTINCT FROM 'RECEIVED'
  UNION ALL
  SELECT s.kind, s."sourceId", v.part, s.rule_kind, v.part, s.sign * v.amount, NULL, NULL, NULL, s."occurredOn", s."recordedAt", s."series", NULL, s."insurerId", NULL,
         CASE WHEN s.sign < 0 THEN s.rule_kind END, CASE WHEN s.sign < 0 THEN s."sourceId" END, CASE WHEN s."noYear" THEN 'NO_YEAR' END
    FROM (SELECT CASE q."what" WHEN 'SET_OFF' THEN 'PREMIUM_SET_OFF' WHEN 'RECEIPT' THEN 'COMMISSION_RECEIVED' ELSE 'COMMISSION_DIFFERENCE_CLOSED' END::"LedgerEventKind" AS kind,
                 CASE q."what" WHEN 'SET_OFF' THEN 'PREMIUM_SET_OFF' WHEN 'RECEIPT' THEN 'COMMISSION_RECEIVED' ELSE 'COMMISSION_DIFFERENCE_CLOSED' END::"LedgerEventKind" AS rule_kind,
                 1 AS sign, q.* FROM ledger_settlement_payments() q
          UNION ALL
          SELECT 'PREMIUM_SET_OFF_RELEASED', 'PREMIUM_SET_OFF', -1, q."what", q."sourceId", q."settlementId", q."series", q."insurerId",
                 ledger_jordan_day(l."releasedAt"), l."releasedAt", q."amount", q."ofDebt", q."ofIncome", q."ofTax", q."noYear"
            FROM ledger_settlement_payments() q JOIN "CommissionSettlementLine" l ON l."id" = q."sourceId" WHERE q."what" = 'SET_OFF' AND l."releasedAt" IS NOT NULL) s
    CROSS JOIN LATERAL (VALUES ('OF_DEBT', s."ofDebt"), ('OF_INCOME', s."ofIncome"), ('OF_TAX', s."ofTax")) AS v(part, amount)
   WHERE v.amount <> 0
  UNION ALL
  -- A commission the insurer had paid before there was a ledger of commissions: income on the day it came.
  SELECT 'COMMISSION_BEFORE_LEDGER', c."id", v.part, 'COMMISSION_BEFORE_LEDGER', v.part, v.amount, NULL, NULL, NULL,
         ledger_jordan_day(COALESCE(c."paidAt", c."createdAt")), COALESCE(c."paidAt", c."createdAt"), invoice_series_of(p."id"), NULL, p."insurerId", p."id", NULL, NULL, NULL
    FROM "CommissionLedgerEntry" c JOIN "Policy" p ON p."id" = c."policyId"
    CROSS JOIN LATERAL (VALUES ('NET', c."paidAmount"), ('TAX', c."vatAmount" - c."increasesTax")) AS v(part, amount)
   WHERE c."settledBeforeLedger" AND c."paidAmount" IS NOT NULL AND v.amount <> 0
  UNION ALL
  SELECT 'CUSTOMER_FEE', f."id", 'AMOUNT', 'CUSTOMER_FEE', 'AMOUNT', f."amount", NULL, NULL, NULL, f."agreedOn", f."recordedAt",
         invoice_series_of(f."policyId"), f."customerId", p."insurerId", f."policyId", NULL, NULL, NULL
    FROM "CustomerFee" f JOIN "Policy" p ON p."id" = f."policyId"
$$;
