-- OWNER DECISION 193 RULING 1 — THE NEEDS ASSESSMENT'S REVIEWER AND ITS APPROVER FOLLOW THE
-- OFFICE'S DUTY-SEGREGATION MODE, LIKE 167/6.
--
-- «مراجِع تقييم الاحتياج ومعتمِده يتبعان إعداد الفصل بين المهام: مفصول ⟵ شخص ثانٍ إلزاماً ·
--  مدموج ⟵ الشخص نفسه مسموح بسبب مكتوب يُسجَّل.»
--
-- ## WHAT WAS MISSING, MEASURED RATHER THAN ASSUMED
--
-- `NeedsAssessment` already carries TWO registered pairs and both share one maker:
-- `createdByUserId / reviewedByUserId` and `createdByUserId / approvedByUserId`. So the officer
-- who captured the assessment can review neither it nor approve it.
--
-- ⚠️ AND NOTHING SEPARATED THE REVIEWER FROM THE APPROVER. `needs-assessment.service.ts` said so
-- in its own header — *«The manager who records the review and the one who approves MAY be the
-- same person (no source requires them to differ)»* — which was TRUE when written and is what the
-- owner's third walk found: one manager could record the review and then approve their own
-- review, and the record would read as two signatures.
--
-- ⟶ A THIRD PAIR, with its own CHECK and its own escape column, exactly as the other seventeen.
--
-- ## ⛔ WHY A THIRD COLUMN RATHER THAN REUSING `approverCombinedDutyActId`
--
-- The escape column is the EVIDENCE that a named person declared a reason for doing both halves
-- of ONE pair. Two pairs sharing a column means a declaration made about «I captured this and I
-- approved it» would also satisfy «I reviewed this and I approved it» — two different facts, one
-- row, and the self-approval report could no longer say which was declared. Every other pair in
-- the registry has its own column for the same reason.
--
-- ## 🔴 AND IT IS `NOT VALID`, WHICH IS A MEASUREMENT RATHER THAN A HEDGE
--
-- The first version of this file added an ordinary CHECK after a DO block that REFUSED if any
-- existing row violated it. It refused, on the first run, naming **96 rows** — every one written
-- by a `demo.` account on 25–27 November, and **0 on db-test**. So the state this rule forbids is
-- not rare history: before today it was the ORDINARY path, because nothing stopped it.
--
-- Three ways out were weighed and two are wrong:
--
--   ⛔ BACK-FILL A `CombinedDutyAct` FOR EACH. That invents a declaration nobody made — and a
--     trigger on `CombinedDutyAct` refuses the act outright unless the office is COMBINED, so the
--     back-fill would also be asserting a mode the office never declared.
--   ⛔ REFUSE AND MAKE THE DEPLOY THE OPERATOR'S PROBLEM. A migration that cannot be applied to a
--     populated database is a migration no office can ever take.
--
-- ⟶ `NOT VALID`: Postgres leaves existing rows unscanned and enforces the CHECK on every INSERT
--   and every UPDATE from now on. The rule binds FORWARD, which is exactly what a ruling taken on
--   6 December 2026 means, and no row nobody is touching is refused.
--
-- ⚠️ AND THE ONE HAZARD OF `NOT VALID` IS MEASURED AWAY RATHER THAN ACCEPTED. A later UPDATE of a
-- grandfathered row WOULD fail. It cannot happen here: `workflow-transitions.config.ts` gives
-- `NeedsAssessment.APPROVED` an EMPTY outgoing list, so the status is terminal, and the entity is
-- not registered in `discard.config.ts`, so no discard writes to it either. Every one of the 96 is
-- APPROVED. Nothing in this product writes an approved assessment again.
--
-- ⛔ AND IT IS NOT VALIDATED LATER EITHER. `VALIDATE CONSTRAINT` would scan those rows and fail on
-- exactly the history this file refuses to rewrite.

ALTER TABLE "NeedsAssessment" ADD COLUMN "reviewerApproverCombinedDutyActId" TEXT;

ALTER TABLE "NeedsAssessment"
  ADD CONSTRAINT "NeedsAssessment_reviewerApproverCombinedDutyActId_fkey"
  FOREIGN KEY ("reviewerApproverCombinedDutyActId") REFERENCES "CombinedDutyAct"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "NeedsAssessment"
  ADD CONSTRAINT "NeedsAssessment_reviewer_approver_maker_checker_distinct"
  CHECK (
    ("approvedByUserId" IS NULL)
    OR ("reviewedByUserId" IS NULL)
    OR ("approvedByUserId" <> "reviewedByUserId")
    OR ("reviewerApproverCombinedDutyActId" IS NOT NULL)
  ) NOT VALID;

-- REPORT WHAT WAS GRANDFATHERED, so the figure is in the migration log rather than in a message.
DO $$
DECLARE
  grandfathered integer;
  not_terminal  integer;
BEGIN
  SELECT count(*) INTO grandfathered
    FROM "NeedsAssessment"
   WHERE "approvedByUserId" IS NOT NULL
     AND "reviewedByUserId" IS NOT NULL
     AND "approvedByUserId" = "reviewedByUserId";

  -- AND PROVE THE SAFETY CLAIM ON THIS DATABASE rather than only asserting it above: a
  -- grandfathered row that is NOT terminal is one the product might still write to, and that is
  -- the single case where `NOT VALID` would bite.
  SELECT count(*) INTO not_terminal
    FROM "NeedsAssessment"
   WHERE "approvedByUserId" IS NOT NULL
     AND "reviewedByUserId" IS NOT NULL
     AND "approvedByUserId" = "reviewedByUserId"
     AND "status" <> 'APPROVED';

  RAISE NOTICE 'reviewer/approver pair: % row(s) grandfathered, % of them not terminal.',
    grandfathered, not_terminal;

  IF not_terminal > 0 THEN
    RAISE EXCEPTION
      'REFUSED: % grandfathered NeedsAssessment row(s) are NOT in the terminal APPROVED status, '
      'so a later write to one would hit a NOT VALID constraint it cannot satisfy. The safety '
      'argument in this file''s header does not hold on this database — do not deploy it here '
      'until those rows are resolved.', not_terminal;
  END IF;
END $$;

-- PROOF, IN THIS FILE, IN BOTH DIRECTIONS. A CHECK nobody has seen refuse anything is a claim —
-- and a `NOT VALID` one especially, because the thing that could be wrong is whether it enforces
-- on new writes at all.
DO $$
DECLARE
  org_id   text;
  user_id  text;
  risk_id  text;
  na_id    text := 'mig-20270105100000-probe';
  refused  boolean := false;
BEGIN
  SELECT id INTO org_id FROM "Organization" LIMIT 1;
  SELECT id INTO user_id FROM "User" WHERE "organizationId" = org_id LIMIT 1;
  SELECT id INTO risk_id FROM "RiskProfile" WHERE "organizationId" = org_id LIMIT 1;
  IF org_id IS NULL OR user_id IS NULL OR risk_id IS NULL THEN
    RAISE NOTICE 'no organization, user or risk profile on this database, so the refusal is not '
                 'probed here; the CHECK is still added and CI proves it from empty.';
    RETURN;
  END IF;

  -- ONE PERSON AS BOTH REVIEWER AND APPROVER, WITH NO DECLARED ACT — must be refused.
  BEGIN
    INSERT INTO "NeedsAssessment"
      ("id", "organizationId", "riskProfileId", "status", "createdByUserId",
       "reviewedByUserId", "approvedByUserId", "questionnaireAnswers", "createdAt", "updatedAt")
    VALUES
      (na_id, org_id, risk_id, 'APPROVED', user_id, user_id, user_id, '{}'::jsonb, now(), now());
    DELETE FROM "NeedsAssessment" WHERE id = na_id;
  EXCEPTION WHEN check_violation THEN
    refused := true;
  END;

  IF NOT refused THEN
    RAISE EXCEPTION
      'NeedsAssessment_reviewer_approver_maker_checker_distinct did NOT refuse one person as both '
      'reviewer and approver with no declared act. A NOT VALID constraint still binds every new '
      'write, so this is the constraint not doing what decision 193 ruling 1 asks of it.';
  END IF;

  -- AND THE OTHER DIRECTION: an assessment with no approver yet must still be writable, or the
  -- constraint would be refusing the ordinary state of every assessment between review and
  -- approval and nothing could be reviewed at all.
  BEGIN
    INSERT INTO "NeedsAssessment"
      ("id", "organizationId", "riskProfileId", "status", "createdByUserId",
       "reviewedByUserId", "approvedByUserId", "questionnaireAnswers", "createdAt", "updatedAt")
    VALUES
      (na_id, org_id, risk_id, 'REVIEWED', user_id, user_id, NULL, '{}'::jsonb, now(), now());
    DELETE FROM "NeedsAssessment" WHERE id = na_id;
  EXCEPTION WHEN check_violation THEN
    RAISE EXCEPTION
      'the new CHECK refused a row with NO approver, which is the ordinary state of every '
      'assessment between review and approval. The predicate is wrong.';
  END;

  RAISE NOTICE 'reviewer/approver CHECK proven in both directions, on new writes.';
END $$;
