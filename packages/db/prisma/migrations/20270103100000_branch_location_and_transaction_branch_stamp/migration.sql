-- ============================================================================
-- OWNER DECISION 124 — «كل معاملة تحمل فرعها وقت ما انصدرت، ويُختَم عليها ساعتها ولا يتغيّر
-- بعدها — ولا يُستنتَج الفرع من ملف الموظف، لأنّ الموظف ينتقل والتاريخ ما يصير ينتقل معه.»
--
-- Her «ما يُبنى» items 1, 2 and 3. Owner decision 173 row 23 is the label that reads it:
-- «فرع المكتب عند الإصدار: {الاسم}».
--
-- ============================================================================
-- THE SENTENCE THE DECISION RESTS ON, AND IT IS NOT ABOUT WHERE THE VALUE COMES FROM
-- ============================================================================
-- «الإصلاح مش من وين تجي القيمة. الإصلاح إنها تبطّل تتغيّر.»
--
-- So the stamp is taken from the EMPLOYEE's own branch — her own words, «وهذا مقبول» — and what
-- makes it correct is that it FREEZES, not that it came from somewhere cleverer. Her worked example
-- is why: Layla issues 30 policies from Irbid, the CBJ suspends Irbid alone under art. 21/b/6, and
-- then Layla transfers to Amman. With the branch DERIVED from her file, those 30 policies become
-- Amman's retroactively, and an inspector asking which policies belong to Irbid is told: none.
--
-- «وهذا أخطر من ما يكون النظام عاجزاً: هو يجاوب، وجوابه غلط، وما في شي يقول إنه غلط.»
--
-- ============================================================================
-- MEASURED FIRST, ON dev, 3 DECEMBER 2026 — AND TWO OF THE FIGURES CHANGE WHAT CAN BE BUILT
-- ============================================================================
--   Branch                              5   (every one named "Head office" / «المركز الرئيسي»)
--   Employee                           41   of which carrying a branch:  0
--   User                               32   of which carrying a branch:  0
--   Policy                             62   RFQ 72   Recommendation 63   Endorsement 0
--
-- ⟶ THE STAMP SOURCE IS EMPTY. Not one employee and not one user has a branch, so every stamp
--   written today would be absent.
--
-- ⛔ WHICH SETTLES THE COLUMN AS NULLABLE, by her own criterion 3: «أنشئ معاملةً من موظفٍ بلا فرع،
--    ولازم يُرفَض أو يُسجَّل ناقصاً صريحاً — ولا يُكتَب فرعٌ افتراضيٌّ من عندِ النظام.» Of her two
--    permitted answers, REFUSING would block every policy, quote request and recommendation in the
--    product from the moment this lands, because the source holds nothing. So it is recorded
--    explicitly absent, and the screen says so in words rather than printing a branch nobody chose.
--
-- ⛔ AND NOTHING IS BACK-FILLED. 197 existing records (62 + 72 + 63) keep a NULL stamp, and that is
--    the honest value: there is nothing to back-fill FROM, and writing the employee's current branch
--    into a year of history is the exact retroactive answer this decision exists to prevent.
--
-- ============================================================================
-- ITEM 3 — `Branch` HAS TO SAY WHETHER IT IS INSIDE THE KINGDOM
-- ============================================================================
-- Measured: `Branch` holds FIVE columns — id, name, nameAr, organizationId, deactivatedAt. There is
-- no country, no city, nothing that indicates where a branch is at all. Her words: «مقيس: ما فيه
-- بلدٌ ولا ما يدلُّ على موقعِه إطلاقاً.»
--
-- It matters because three articles turn on the distinction:
--   * art. 21/b/6 reaches branches «داخلَ المملكة أم خارجها» explicitly — «فما لا يُعبَّر عنه لا
--     يُوقَف»;
--   * art. 13/b sets conditions specific to foreign branches;
--   * art. 23 gives foreign branches TWO years rather than one, and the difference between the two
--     deadlines rests on exactly this flag.
--
-- DEFAULT true, and that is measured rather than convenient: all five existing rows are the head
-- office of a Jordanian brokerage, so every one of them is inside the Kingdom and the default states
-- a fact rather than guessing one. ⛔ A nullable column would have been worse: «we do not know where
-- this branch is» is not a state any of the five is in, and a NULL would have to be resolved before
-- art. 23's deadline could be computed for anybody.
--
-- ============================================================================
-- WHAT IS *NOT* IN THIS MIGRATION, STATED SO IT IS NOT MISTAKEN FOR DONE
-- ============================================================================
-- ⛔ NO INSURANCE-CERTIFICATE COLUMN. Her item 1 names five records — «الوثيقة · طلبُ التسعير ·
--    التوصية · الملحق · الشهادة». MEASURED: there is no insurance-certificate model in this schema.
--    `CertificateOfDestruction` is the only model whose name contains "Certificate" and it is a
--    DISPOSAL record under M06, nothing to do with insurance cover. ⟶ So four of her five records
--    get the column and the fifth is REPORTED as not existing, rather than the column being hung on
--    an unrelated table whose name happens to match.
--
-- ⛔ AND NO GEOGRAPHIC SUSPENSION SCOPE. `RegulatoryActionScopeLine`'s own header says the art.
--    21/b/6 column lands «once the stamp exists, never before», and the stamp is what this migration
--    creates. So her criterion 4 — stop one branch, its work blocked while the others continue — has
--    its PRECONDITION here and its gate still owed. Writing the scope column in the same migration
--    would mean a recorded suspension that blocks nothing, which that header names as the thing to
--    refuse.
--
-- ADDITIVE ONLY: one column on `Branch`, one nullable FK column on each of four tables, four
-- triggers. No column is dropped, renamed or narrowed; no row is deleted; nothing is back-filled.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- ITEM 3
-- ---------------------------------------------------------------------------
ALTER TABLE "Branch"
  ADD COLUMN "isInsideTheKingdom" BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN "Branch"."isInsideTheKingdom" IS
  'Owner decision 124 item 3. Art. 21/b/6 reaches branches inside AND outside the Kingdom by its '
  'own words, so what cannot be expressed cannot be suspended; art. 13/b sets conditions specific '
  'to foreign branches; and art. 23 gives them two years rather than one. DEFAULT true because all '
  'five rows existing when this landed were the head office of a Jordanian brokerage.';

-- ---------------------------------------------------------------------------
-- ITEMS 1 AND 2 — the stamp, on the four records that exist
--
-- `ON DELETE RESTRICT` on every one: the stamp is the evidence an inspector reads, so a branch row
-- may not be removed from under a year of transactions. ⚠️ And `Branch` already carries
-- `deactivatedAt`, which is how an office retires a branch WITHOUT deleting it — so RESTRICT costs
-- the office nothing it needs.
--
-- ⚠️ NO `NOT NULL`, by her criterion 3 and the measurement above. ⛔ And no DEFAULT: a default is
-- precisely «فرعٌ افتراضيٌّ من عندِ النظام».
-- ---------------------------------------------------------------------------
ALTER TABLE "Policy"         ADD COLUMN "branchId" TEXT;
ALTER TABLE "RFQ"            ADD COLUMN "branchId" TEXT;
ALTER TABLE "Recommendation" ADD COLUMN "branchId" TEXT;
ALTER TABLE "Endorsement"    ADD COLUMN "branchId" TEXT;

ALTER TABLE "Policy"
  ADD CONSTRAINT "Policy_branchId_fkey" FOREIGN KEY ("branchId")
  REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RFQ"
  ADD CONSTRAINT "RFQ_branchId_fkey" FOREIGN KEY ("branchId")
  REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Recommendation"
  ADD CONSTRAINT "Recommendation_branchId_fkey" FOREIGN KEY ("branchId")
  REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Endorsement"
  ADD CONSTRAINT "Endorsement_branchId_fkey" FOREIGN KEY ("branchId")
  REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- «أي معاملاتٍ تبع فرعِ كذا» is her criterion 5's question, asked of 197 rows and growing.
CREATE INDEX "Policy_branchId_idx"         ON "Policy"("branchId");
CREATE INDEX "RFQ_branchId_idx"            ON "RFQ"("branchId");
CREATE INDEX "Recommendation_branchId_idx" ON "Recommendation"("branchId");
CREATE INDEX "Endorsement_branchId_idx"    ON "Endorsement"("branchId");

-- ---------------------------------------------------------------------------
-- ITEM 2 — «يُكتَب مرّةً عند الإنشاء ولا يُعدَّل بعدها»
--
-- ## WHY A TRIGGER AND NOT A SERVICE RULE
--
-- Her criterion 2 is «حاول تعدّل فرعَ معاملةٍ بعد إنشائِها، ولازم يُرفَض», and a service rule is
-- refusable only on the paths that call it. There are three ways a branch could move after the fact
-- and only the first goes through a service: an `update` written in a new feature, a repository
-- method that spreads a whole DTO over the row, and a migration or script correcting something else.
-- The freeze belongs where all three meet.
--
-- ## AND IT FREEZES ONLY THE TRANSITION THAT LOSES THE FACT
--
-- NULL → a branch is PERMITTED, and that is deliberate: it is how the 197 existing rows could ever
-- be stamped, and how a record created by an employee with no branch is stamped the day the office
-- fills that employee's file. ⛔ What is refused is branch → DIFFERENT branch and branch → NULL,
-- which are the two ways a stamped record stops saying what it said.
--
-- ⚠️ ONE FUNCTION FOR ALL FOUR TABLES. `TG_TABLE_NAME` names the table in the message, so a reader
-- gets told which record refused. Four copies of this logic would be four chances for one of them
-- to be relaxed while the others stayed strict, and the one that mattered would be whichever table
-- the next feature touched.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "transaction_branch_stamp_is_frozen"()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD."branchId" IS NOT NULL AND NEW."branchId" IS DISTINCT FROM OLD."branchId" THEN
    RAISE EXCEPTION
      'Owner decision 124: %.branchId is stamped at creation and never changes. Row % carries '
      'branch %, and this UPDATE sets it to %. The branch a transaction was issued from is what an '
      'inspector reads under art. 21/b/6 — a branch that moves after the fact makes the system '
      'answer, answer wrongly, and say nothing about it. If an employee has transferred, change '
      'THEIR file: it is meant to change, and it does not reach a transaction that is finished.',
      TG_TABLE_NAME, OLD."id", OLD."branchId", coalesce(NEW."branchId", 'NULL');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Policy_branch_stamp_is_frozen"
  BEFORE UPDATE ON "Policy"
  FOR EACH ROW EXECUTE FUNCTION "transaction_branch_stamp_is_frozen"();
CREATE TRIGGER "RFQ_branch_stamp_is_frozen"
  BEFORE UPDATE ON "RFQ"
  FOR EACH ROW EXECUTE FUNCTION "transaction_branch_stamp_is_frozen"();
CREATE TRIGGER "Recommendation_branch_stamp_is_frozen"
  BEFORE UPDATE ON "Recommendation"
  FOR EACH ROW EXECUTE FUNCTION "transaction_branch_stamp_is_frozen"();
CREATE TRIGGER "Endorsement_branch_stamp_is_frozen"
  BEFORE UPDATE ON "Endorsement"
  FOR EACH ROW EXECUTE FUNCTION "transaction_branch_stamp_is_frozen"();

-- ============================================================================
-- AND THE FREEZE IS PROVEN HERE, ON A REAL ROW, NOT ASSERTED IN A COMMENT
--
-- Her criterion 2's own words: «ومعيارُ هذا البند: اختبارٌ يثبت...» — and a trigger trusted to a
-- comment is what §7 of message 66 learned about the hard way, when an append-only trigger proved in
-- its own migration then refused its author's teardown and turned 65 spec files red. The guard
-- worked, and it worked because it had been proven rather than described.
--
-- FOUR THINGS, each a distinct way the freeze could be wrong:
--   1. NULL → branch is PERMITTED (without which nothing could ever be stamped);
--   2. branch → DIFFERENT branch is REFUSED (the decision itself);
--   3. branch → NULL is REFUSED (erasing the fact, which a naive «only changes» check would allow);
--   4. an UPDATE that touches OTHER columns while leaving the branch alone is PERMITTED — the one
--      that would break every existing write path if the trigger were too eager.
-- ============================================================================
DO $$
DECLARE
  org_id   text;
  branch_a text;
  branch_b text;
  probe_id text := 'branch-stamp-probe-20270103';
  cust_id  text;
  refused  boolean;
BEGIN
  SELECT "id" INTO org_id FROM "Organization" WHERE "type" = 'BROKERAGE_OFFICE' LIMIT 1;
  IF org_id IS NULL THEN
    RAISE NOTICE
      'No brokerage office on this database, so the freeze cannot be probed on a real row. The '
      'triggers are created; `branch-stamp.spec.ts` and the api e2e assert them where rows exist.';
    RETURN;
  END IF;

  -- TWO branches in ONE office, which is the shape her worked example needs. Created here and
  -- removed at the end: this probe must leave the office exactly as it found it.
  INSERT INTO "Branch" ("id", "organizationId", "name", "nameAr", "isInsideTheKingdom")
  VALUES (probe_id || '-a', org_id, 'Probe branch A', 'فرع الفحص أ', true),
         (probe_id || '-b', org_id, 'Probe branch B', 'فرع الفحص ب', true);
  branch_a := probe_id || '-a';
  branch_b := probe_id || '-b';

  -- A row to stamp. `Recommendation` is the cheapest of the four to stand up: it needs an
  -- opportunity, and one already exists on any seeded office.
  SELECT "id" INTO cust_id FROM "Recommendation" WHERE "organizationId" = org_id LIMIT 1;
  IF cust_id IS NULL THEN
    RAISE NOTICE
      'This office holds no Recommendation row, so the freeze is probed by the test suite rather '
      'than here. The triggers are created.';
    DELETE FROM "Branch" WHERE "id" IN (branch_a, branch_b);
    RETURN;
  END IF;

  -- 1 — NULL → a branch is permitted. Without this, nothing could ever be stamped at all.
  UPDATE "Recommendation" SET "branchId" = branch_a WHERE "id" = cust_id;

  -- 2 — branch → a DIFFERENT branch is refused. This is the decision.
  refused := false;
  BEGIN
    UPDATE "Recommendation" SET "branchId" = branch_b WHERE "id" = cust_id;
  EXCEPTION WHEN raise_exception THEN
    refused := true;
  END;
  IF NOT refused THEN
    RAISE EXCEPTION
      'A stamped branch was MOVED to another branch. Owner decision 124 is that it never changes — '
      'without this the 30 policies of her worked example become another branch''s the moment an '
      'employee transfers, and an inspector asking about the first branch is told there are none.';
  END IF;

  -- 3 — branch → NULL is refused. A check written as «only when the new value is a branch» would
  --     permit this, and erasing the stamp loses the same fact that moving it does.
  refused := false;
  BEGIN
    UPDATE "Recommendation" SET "branchId" = NULL WHERE "id" = cust_id;
  EXCEPTION WHEN raise_exception THEN
    refused := true;
  END;
  IF NOT refused THEN
    RAISE EXCEPTION
      'A stamped branch was ERASED. That loses exactly what moving it loses, and a freeze that '
      'guards only against a different value is a freeze with a hole in the shape of NULL.';
  END IF;

  -- 4 — and an ordinary UPDATE that leaves the branch alone still works. Without this assertion the
  --     trigger could be too eager and every existing write path to these four tables would fail —
  --     which is the kind of thing that turns 65 spec files red twenty minutes into CI.
  --
  -- ⚠️ `rationale`, NOT `updatedAt`. The first version of this line set `updatedAt` and the
  -- migration failed with «column "updatedAt" of relation "Recommendation" does not exist» —
  -- measured after the fact: `Recommendation` carries `createdAt` and no `updatedAt` at all. An
  -- assumed column in a probe is the probe asserting something about a schema it did not read.
  --
  -- ⛔ AND THE VALUE IS PUT BACK, because unlike the branch this column is real content: a probe
  -- that left its own string in an office's recommendation would be a probe that changed the
  -- product to test itself.
  DECLARE
    kept text;
  BEGIN
    SELECT "rationale" INTO kept FROM "Recommendation" WHERE "id" = cust_id;
    UPDATE "Recommendation" SET "rationale" = kept WHERE "id" = cust_id;
  END;

  -- Leave the office as it was found. The stamp has to go first: the FK is RESTRICT, which is
  -- itself the behaviour being relied on, so a branch cannot be removed while a row points at it.
  --
  -- ⚠️ AND THE TRIGGER REFUSES THIS CLEANUP, exactly as message 66 §76's append-only trigger refused
  -- its author's teardown. ⟶ So it is DISABLED around the one statement that needs it — the pattern
  -- `lead-pipeline.e2e-spec.ts` already uses — rather than the trigger being weakened to make a
  -- probe tidy up after itself.
  ALTER TABLE "Recommendation" DISABLE TRIGGER "Recommendation_branch_stamp_is_frozen";
  UPDATE "Recommendation" SET "branchId" = NULL WHERE "id" = cust_id;
  ALTER TABLE "Recommendation" ENABLE TRIGGER "Recommendation_branch_stamp_is_frozen";

  DELETE FROM "Branch" WHERE "id" IN (branch_a, branch_b);

  RAISE NOTICE
    'Branch stamp: NULL to a branch permitted, a move REFUSED, an erase REFUSED, and an unrelated '
    'UPDATE still permitted. Owner decision 124 item 2 is enforced by the database.';
END $$;
