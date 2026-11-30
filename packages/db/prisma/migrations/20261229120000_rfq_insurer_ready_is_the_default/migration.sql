-- OWNER DECISION 167/11, SECOND HALF — «جاهز للإرسال» BECOMES THE FIRST STATE.
--
-- Separate from `20261229110000` ONLY because Postgres refuses an enum literal in the transaction
-- that added it. The two are one change: with the value added and the default unmoved, every
-- shortlisting is still recorded as a send, which is the whole defect her ruling removes.
--
-- ## AND THE `sentAt` DEFAULT GOES WITH IT
--
-- `DEFAULT now()` on a column that is only meaningful once an officer has acted is what made the
-- old behaviour invisible: an insert that named no send time still got one. Dropping the default
-- is what makes a READY row's NULL the honest answer rather than something a caller has to
-- remember to pass.

ALTER TABLE "RFQInsurer" ALTER COLUMN "status" SET DEFAULT 'READY_TO_SEND';
ALTER TABLE "RFQInsurer" ALTER COLUMN "sentAt" DROP DEFAULT;

DO $$
DECLARE
  dflt TEXT;
  n    bigint;
BEGIN
  SELECT column_default INTO dflt FROM information_schema.columns
   WHERE table_name = 'RFQInsurer' AND column_name = 'status';
  IF dflt IS NULL OR dflt NOT LIKE '%READY_TO_SEND%' THEN
    RAISE EXCEPTION 'RFQInsurer.status default did not move to READY_TO_SEND — it reads %', dflt;
  END IF;

  SELECT column_default INTO dflt FROM information_schema.columns
   WHERE table_name = 'RFQInsurer' AND column_name = 'sentAt';
  IF dflt IS NOT NULL THEN
    RAISE EXCEPTION 'RFQInsurer.sentAt still carries a default (%) — a row that has not been sent would silently acquire a send time', dflt;
  END IF;

  -- ⛔ STILL NOTHING BACK-FILLED. A default binds future inserts only, which is the point: every
  --    row the office already recorded as sent stays sent, with the time it was given.
  SELECT count(*) INTO n FROM "RFQInsurer" WHERE "status" = 'READY_TO_SEND';
  IF n <> 0 THEN
    RAISE EXCEPTION '% existing RFQInsurer row(s) read READY_TO_SEND — a default must not touch a row that exists', n;
  END IF;

  -- THE DEFAULT IS PROVEN BY USING IT, in a rolled-back probe, because a default that exists and
  -- is overridden by an ORM writing `SENT` explicitly would leave this migration looking applied
  -- while the behaviour never changed.
  DECLARE
    org TEXT;
    rfq TEXT;
    ins TEXT;
    got TEXT;
    ts  TIMESTAMP(3);
  BEGIN
    SELECT "organizationId", id INTO org, rfq FROM "RFQ" LIMIT 1;
    SELECT id INTO ins FROM "Insurer" WHERE "organizationId" = org LIMIT 1;
    IF rfq IS NULL OR ins IS NULL THEN
      RAISE NOTICE 'default NOT proven: no RFQ or no insurer in the same office exists yet (run the seed). The default is in place; this probe needs rows.';
    ELSE
      INSERT INTO "RFQInsurer" (id, "organizationId", "rfqId", "insurerId")
      VALUES (gen_random_uuid()::text, org, rfq, ins)
      RETURNING "status"::text, "sentAt" INTO got, ts;
      IF got <> 'READY_TO_SEND' THEN
        RAISE EXCEPTION 'a new RFQInsurer row came out as % rather than READY_TO_SEND', got;
      END IF;
      IF ts IS NOT NULL THEN
        RAISE EXCEPTION 'a new RFQInsurer row acquired a send time (%) without anybody sending it', ts;
      END IF;
      RAISE NOTICE 'default proven: a new shortlist row is READY_TO_SEND with no send time';
      RAISE EXCEPTION 'rolling the probe back';
    END IF;
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM <> 'rolling the probe back' THEN
        RAISE;
      END IF;
      RAISE NOTICE 'probe rolled back';
  END;
END $$;
