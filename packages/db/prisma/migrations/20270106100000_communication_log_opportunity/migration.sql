-- 🔴 §3 FINDING 5, SECOND HALF — A CORRESPONDENCE COULD NOT BE FILED AGAINST AN OPPORTUNITY,
-- BECAUSE THE COLUMN DID NOT EXIST.
--
-- The owner's walk of 10 December: «المراسلات لما اسجل مراسلة ما بتنحفظ باسم العميل يعني بسجل
-- مراسلة و لما اروح بدي اسندها عند الفرص ما بلاقيها اصلا في مشكلة ولا ايش؟»
--
-- ⟶ MEASURED BEFORE ANYTHING WAS WRITTEN: `CommunicationLog` carried `customerId`, `rfqId` and
-- `rfqInsurerId` and nothing for an Opportunity. So a correspondence could be filed against the
-- RFQ that came OUT of an opportunity and never against the opportunity itself — there was no
-- «assign it at the opportunities» for her to find, and the screen offering one would have been
-- the half-built state this repository forbids.
--
-- ⛔ ADDITIVE ONLY. One nullable column and one foreign key. Nothing is dropped, nothing is
-- renamed, nothing is narrowed, and NOTHING IS BACK-FILLED: a log written before today names no
-- opportunity, and deriving one from its customer would invent a link nobody made.
--
-- ⚠️ ON DELETE SET NULL, matching `customerId` and `consentRecordId` on the same table and for
-- the reason their own comments give — the log row OUTLIVES what it referenced. CASCADE would
-- destroy PDPL send evidence when an opportunity is tidied away; RESTRICT would block a
-- legitimate deletion because somebody once sent an e-mail about it.

ALTER TABLE "CommunicationLog" ADD COLUMN "opportunityId" TEXT;

ALTER TABLE "CommunicationLog"
  ADD CONSTRAINT "CommunicationLog_opportunityId_fkey"
  FOREIGN KEY ("opportunityId") REFERENCES "Opportunity"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- The column is a filter on a list, so it is indexed: «show me this opportunity's
-- correspondence» is the read the screen makes.
CREATE INDEX "CommunicationLog_opportunityId_idx" ON "CommunicationLog"("opportunityId");

-- ⚠️ AND THE THREE PROPERTIES ARE PROVEN HERE RATHER THAN ASSERTED IN A COMMENT. A migration
-- that claims a behaviour and does not demonstrate it is a claim; this repository's recorded rule
-- is that the DO block is where a trigger or a key earns its description.
DO $$
DECLARE
  v_org     TEXT;
  v_cust    TEXT;
  v_opp     TEXT;
  v_log     TEXT;
  v_after   TEXT;
BEGIN
  -- 1. EVERY EXISTING ROW IS UNTOUCHED AND NAMES NO OPPORTUNITY.
  IF EXISTS (SELECT 1 FROM "CommunicationLog" WHERE "opportunityId" IS NOT NULL) THEN
    RAISE EXCEPTION
      'A correspondence row already names an opportunity, which this migration has not written. '
      'Nothing is back-filled by design: a log written before this column existed names no '
      'opportunity, and deriving one from its customer would invent a link nobody made.';
  END IF;

  -- 2. THE KEY REFUSES AN OPPORTUNITY THAT DOES NOT EXIST — which is the whole reason the column
  --    is a relation rather than the bare `String?` that `customerId` used to be. Register entry
  --    125 records what that cost: a row could name a customer that does not exist and the
  --    database had nothing to refuse it with, and it became urgent when the column became the
  --    source of a NAME ON SCREEN.
  SELECT "id" INTO v_org FROM "Organization" LIMIT 1;
  IF v_org IS NULL THEN
    RAISE NOTICE 'No Organization on this database, so the key probe is skipped. The constraint '
                 'is still created above; it is the PROOF that is skipped, not the key.';
  ELSE
    BEGIN
      INSERT INTO "CommunicationLog" ("id", "organizationId", "channel", "opportunityId")
      VALUES ('probe-fk-' || gen_random_uuid()::text, v_org, 'EMAIL',
              'no-such-opportunity-' || gen_random_uuid()::text);
      RAISE EXCEPTION
        'A correspondence naming a non-existent opportunity was ACCEPTED. The foreign key is '
        'missing or not enforced, which is the defect register entry 125 records for the '
        'customer column: the database would have nothing to refuse a dangling reference with.';
    EXCEPTION
      WHEN foreign_key_violation THEN
        NULL;  -- refused, which is the property
    END;

    -- 3. SET NULL ON DELETE — the log survives its opportunity. Proven on real rows and then
    --    cleaned up, so this block leaves the database exactly as it found it.
    SELECT "id" INTO v_cust FROM "Customer" WHERE "organizationId" = v_org LIMIT 1;
    IF v_cust IS NOT NULL THEN
      v_opp := 'probe-opp-' || gen_random_uuid()::text;
      v_log := 'probe-log-' || gen_random_uuid()::text;

      INSERT INTO "Opportunity" ("id", "organizationId", "customerId")
      VALUES (v_opp, v_org, v_cust);
      INSERT INTO "CommunicationLog" ("id", "organizationId", "channel", "opportunityId")
      VALUES (v_log, v_org, 'EMAIL', v_opp);

      DELETE FROM "Opportunity" WHERE "id" = v_opp;

      SELECT "opportunityId" INTO v_after FROM "CommunicationLog" WHERE "id" = v_log;
      IF v_after IS NOT NULL THEN
        RAISE EXCEPTION
          'Deleting the opportunity did not clear the correspondence reference. ON DELETE is not '
          'SET NULL, so either the log was destroyed with it (PDPL send evidence lost) or the '
          'deletion was refused (an opportunity nobody can tidy away because somebody e-mailed '
          'about it).';
      END IF;

      IF NOT EXISTS (SELECT 1 FROM "CommunicationLog" WHERE "id" = v_log) THEN
        RAISE EXCEPTION
          'The correspondence row went with its opportunity. That is CASCADE, and it destroys '
          'the PDPL evidence that a message was sent.';
      END IF;

      DELETE FROM "CommunicationLog" WHERE "id" = v_log;
    ELSE
      RAISE NOTICE 'No Customer on this database, so the SET NULL probe is skipped — an '
                   'Opportunity requires one.';
    END IF;
  END IF;
END $$;
