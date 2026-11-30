-- OWNER DECISION 167/11, THIRD AND LAST PART — A SENT REQUEST CARRIES ITS SEND TIME, STRUCTURALLY.
--
-- ## WHY THIS IS NOT PARANOIA, AND THE EVIDENCE IS IN THIS REPOSITORY'S OWN TEST SUITE
--
-- `20261229120000` dropped `DEFAULT now()` from `sentAt`, which is exactly right for the
-- application: `mark-sent` stamps the status and the time in one write, so the column is only ever
-- filled by somebody actually sending. But a DIRECT insert naming `status: 'SENT'` and no `sentAt`
-- used to acquire one from the default, and now gets NULL.
--
-- Measured, not imagined: THIRTEEN e2e specs create an `RFQInsurer` exactly that way
-- (`prisma.rFQInsurer.create({ data: { rfqId, insurerId, status: 'SENT' } })`). Without this
-- constraint every one of them would have produced a row reading SENT with no send time — the
-- follow-up sweep would select it on STATUS and then have no clock to run, and the
-- insurer-performance window would drop it silently. Two readers disagreeing about one row.
--
-- ## THE PREDICATE IS AN IFF, AND BOTH HALVES MATTER
--
--   READY_TO_SEND  ⟶  `sentAt` IS NULL        a request nobody has sent has no send time, and a
--                                             value there would be the shortlisting instant — the
--                                             exact defect her ruling removed.
--   anything else  ⟶  `sentAt` IS NOT NULL    SENT, VIEWED, QUOTED, DECLINED and NO_RESPONSE are
--                                             all statements about a company that WAS asked, so
--                                             every one of them has a send time by definition.
--
-- ⚠️ IT IS DELIBERATELY NOT `status = 'SENT'` ALONE. The four later states are reached FROM sent,
-- so a row in any of them that lost its send time would be a row whose whole history is
-- unreconstructible — and `WORKFLOW_TRANSITIONS.RFQInsurer` has no edge back to READY_TO_SEND, so
-- there is no legitimate path to a null there.
--
-- ## VALID, NOT `NOT VALID`, AND THAT IS MEASURED
--
-- Dev: 243 rows, 0 READY_TO_SEND, 0 with a null `sentAt` (read 30 November 2026, after
-- `20261229120000`). So there is nothing to exempt and the constraint binds every existing row as
-- well as every new one. If this migration ever refuses on a database somebody else holds, the
-- right answer is to look at the offending rows rather than to weaken it: a SENT row with no send
-- time is a row no reader can interpret.

ALTER TABLE "RFQInsurer"
  ADD CONSTRAINT "RFQInsurer_sent_carries_its_time"
  CHECK (
    ("status" = 'READY_TO_SEND' AND "sentAt" IS NULL)
    OR ("status" <> 'READY_TO_SEND' AND "sentAt" IS NOT NULL)
  );

DO $$
DECLARE
  def TEXT;
  org TEXT;
  rfq TEXT;
  ins TEXT;
  verdict TEXT := 'NOT RUN';
BEGIN
  SELECT pg_get_constraintdef(oid) INTO def FROM pg_constraint
   WHERE conname = 'RFQInsurer_sent_carries_its_time';
  IF def IS NULL THEN
    RAISE EXCEPTION 'RFQInsurer_sent_carries_its_time does not exist';
  END IF;
  IF def NOT LIKE '%READY_TO_SEND%' OR def NOT LIKE '%sentAt%' THEN
    RAISE EXCEPTION 'the predicate no longer names both halves — it reads %', def;
  END IF;

  -- THE REFUSAL IS PROVEN BY ATTEMPTING IT, in a rolled-back probe, and the case probed is the
  -- REAL one: a direct insert naming SENT and no send time, which is what thirteen e2e specs did.
  SELECT "organizationId", id INTO org, rfq FROM "RFQ" LIMIT 1;
  SELECT id INTO ins FROM "Insurer" WHERE "organizationId" = org LIMIT 1;
  IF rfq IS NULL OR ins IS NULL THEN
    RAISE NOTICE 'refusal NOT proven: no RFQ or no insurer in the same office exists yet (run the seed). The constraint is in place; this probe needs rows.';
  ELSE
    BEGIN
      INSERT INTO "RFQInsurer" (id, "organizationId", "rfqId", "insurerId", "status")
      VALUES (gen_random_uuid()::text, org, rfq, ins, 'SENT');
      verdict := 'ACCEPTED (BAD)';
    EXCEPTION
      WHEN check_violation THEN
        verdict := 'REFUSED (GOOD)';
    END;
    IF verdict <> 'REFUSED (GOOD)' THEN
      RAISE EXCEPTION 'a SENT row with no send time was %', verdict;
    END IF;
    RAISE NOTICE 'refusal proven: SENT with no send time is refused';
  END IF;
END $$;
