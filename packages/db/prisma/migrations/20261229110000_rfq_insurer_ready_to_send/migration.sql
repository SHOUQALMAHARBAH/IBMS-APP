-- OWNER DECISION 167/11 — A QUOTE REQUEST STARTS «جاهز للإرسال», AND THE OFFICER MARKS IT SENT.
--
-- Her ruling: «حالة طلب العرض الأولى "جاهز للإرسال"، والموظف يحوّلها "أُرسل" بيده؛ الإرسال الفعلي
-- بالبريد مع مديوله».
--
-- ## WHAT WAS WRONG, AND IT WAS A CLAIM THE SYSTEM COULD NOT SUPPORT
--
-- `RFQInsurer.status` defaulted to `SENT` and `sentAt` to `now()` — so the instant an officer
-- shortlisted an insurer, the system recorded that the request had been SENT to them, at that
-- second. Nothing had been sent: email delivery is a later module, and the officer is the one who
-- actually puts the request in front of the company. Every figure built on «sent» therefore
-- started its clock at the moment of SHORTLISTING, and the follow-up sweep could alert on a
-- request that had never left the office.
--
-- ## THE TWO COLUMNS, AND WHY `sentAt` HAD TO BECOME NULLABLE
--
-- A row that is merely READY has no send time, and there is no honest value to put in the column:
-- `now()` is the shortlisting instant (the defect above), and a sentinel date is a lie a report
-- would read as a fact. So `sentAt` is NULL until the officer marks it, and every reader that
-- TIMES a send has to be able to say "not yet".
--
-- ## ⛔ EXISTING ROWS KEEP THEIR MEANING — NOTHING IS BACK-FILLED AND NOTHING IS RE-STATED
--
-- Every row written before this migration says `SENT` with a `sentAt`, and that is what the office
-- recorded under the old rule. Re-labelling them READY_TO_SEND would invent a state nobody was in,
-- and nulling their `sentAt` would destroy the only send time they have. Assertion (3) below proves
-- on the database this runs against that not one row moved.
--
-- ## ⚠️ `ALTER TYPE … ADD VALUE` CANNOT USE THE NEW VALUE IN THE SAME TRANSACTION
--
-- Postgres refuses the enum literal in the same transaction that adds it, which is why the column
-- DEFAULT moves in a SECOND migration (`20261229120000`) rather than here. The two are inseparable
-- in meaning and must be applied together; assertion (4) says so loudly if the second is missing,
-- because a database with the value and the old default would keep recording every shortlisting as
-- a send — the exact defect this pair removes, with the enum sitting there looking fixed.

ALTER TYPE "RfqInsurerStatus" ADD VALUE IF NOT EXISTS 'READY_TO_SEND' BEFORE 'SENT';

ALTER TABLE "RFQInsurer" ALTER COLUMN "sentAt" DROP NOT NULL;

-- The index the mark-sent read and the «which of these have I not sent yet» list both use. Not a
-- replacement for `@@index([status])`, which the follow-up sweep uses: this one answers "this
-- RFQ's unsent rows" in one place.
CREATE INDEX IF NOT EXISTS "RFQInsurer_rfqId_status_idx" ON "RFQInsurer"("rfqId", "status");

DO $$
DECLARE
  n   bigint;
  dflt TEXT;
BEGIN
  -- (1) The value really was added. `ADD VALUE IF NOT EXISTS` is silent when it is already there,
  --     which is right for a replay and wrong for a first run that somehow did nothing.
  SELECT count(*) INTO n
    FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
   WHERE t.typname = 'RfqInsurerStatus' AND e.enumlabel = 'READY_TO_SEND';
  IF n <> 1 THEN
    RAISE EXCEPTION 'READY_TO_SEND is not a member of RfqInsurerStatus after this migration';
  END IF;

  -- (2) `sentAt` is nullable now. A migration that silently failed here would leave the second one
  --     unable to write a READY row at all, and the failure would surface as a 500 from an insert.
  SELECT count(*) INTO n FROM information_schema.columns
   WHERE table_name = 'RFQInsurer' AND column_name = 'sentAt' AND is_nullable = 'YES';
  IF n <> 1 THEN
    RAISE EXCEPTION 'RFQInsurer.sentAt is still NOT NULL';
  END IF;

  -- (3) NOT ONE EXISTING ROW MOVED. Compared as ::text because the new enum literal cannot be
  --     used in this transaction — which the certificate migration learned, and which makes this
  --     a real assertion rather than one that could only be stated in a comment.
  SELECT count(*) INTO n FROM "RFQInsurer"
   WHERE "status"::text = 'READY_TO_SEND' OR "sentAt" IS NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION '% RFQInsurer row(s) came out of this migration READY or with no send time — nothing here back-fills', n;
  END IF;

  -- (4) THE DEFAULT IS STILL `SENT`, AND THAT IS EXPECTED HERE AND WRONG AFTER THE PAIR.
  --     Said out loud so a database left half-migrated is readable: with the value added and the
  --     default unmoved, every shortlisting is still recorded as a send.
  SELECT column_default INTO dflt FROM information_schema.columns
   WHERE table_name = 'RFQInsurer' AND column_name = 'status';
  RAISE NOTICE 'RFQInsurer.status default is still % — migration 20261229120000 moves it to READY_TO_SEND, and the two are one change', dflt;
END $$;
