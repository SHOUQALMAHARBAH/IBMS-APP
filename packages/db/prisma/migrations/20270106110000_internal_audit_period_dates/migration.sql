-- 🔴 §3 FINDING 8 — AN AUDIT PERIOD WAS FREE TEXT, SO IT READ «2026-H2».
--
-- The owner's walk: «نتائج التدقيق الداخلي فترة التدقيق ما بتطلع تاريخ بكون هيك شكلها 2026-H2
-- و مش مفهوم بالزبط شو يسجل الموظف» — the audit period does not come out as a date, it looks
-- like that, and it is not clear what the employee is supposed to record.
--
-- ⟶ MEASURED BEFORE ANYTHING WAS WRITTEN: `auditPeriodLabel` is `@IsString() @Length(1, 300)`
-- on the DTO and a bare `String` here, so the screen asked for a sentence and got an identifier.
-- And on her own database all **8** rows carry the exact string `2026-H2` — her screenshot is
-- not an outlier, it is every row.
--
-- A PERIOD IS TWO DATES. Two nullable columns, and the screen collects them through the date
-- control every other period on this product uses.
--
-- ⛔ `auditPeriodLabel` IS KEPT AND STAYS NOT NULL. The eight existing rows have a label and no
-- dates, and `2026-H2` cannot be parsed into a range without GUESSING which half-year calendar
-- the office meant — their fiscal year is not recorded anywhere. ⟶ Nothing is back-filled, the
-- old rows keep reading as they always did, and the screen renders the DATES where they exist
-- and the label where they do not. A reader is never shown an invented range.
--
-- ⛔ NOTHING IS DROPPED, RENAMED OR NARROWED.

ALTER TABLE "InternalAuditFinding" ADD COLUMN "auditPeriodStart" TIMESTAMP(3);
ALTER TABLE "InternalAuditFinding" ADD COLUMN "auditPeriodEnd"   TIMESTAMP(3);

-- ⚠️ BOTH OR NEITHER, AND THE END IS NOT BEFORE THE START. A period with one bound is not a
-- period — it is the free text this migration exists to replace, wearing a date column. The
-- CHECK is what stops a later writer filling one and leaving the other, which would make the
-- screen's «dates where they exist» branch render half a range.
ALTER TABLE "InternalAuditFinding"
  ADD CONSTRAINT "InternalAuditFinding_period_both_or_neither"
  CHECK (
    ("auditPeriodStart" IS NULL) = ("auditPeriodEnd" IS NULL)
    AND ("auditPeriodStart" IS NULL OR "auditPeriodStart" <= "auditPeriodEnd")
  );

DO $$
DECLARE
  v_org TEXT;
BEGIN
  -- 1. NOTHING WAS BACK-FILLED. The eight existing rows must still carry no dates, because
  --    `2026-H2` names a half-year whose boundaries depend on a fiscal calendar nobody recorded.
  IF EXISTS (
    SELECT 1 FROM "InternalAuditFinding" WHERE "auditPeriodStart" IS NOT NULL
  ) THEN
    RAISE EXCEPTION
      'A finding already carries audit-period dates, which this migration has not written. '
      'Nothing is back-filled by design: «2026-H2» cannot be turned into a range without '
      'guessing the office''s fiscal calendar, and an invented range on an audit record is worse '
      'than the identifier it replaced.';
  END IF;

  SELECT "id" INTO v_org FROM "Organization" LIMIT 1;
  IF v_org IS NULL THEN
    RAISE NOTICE 'No Organization on this database, so the CHECK probes are skipped. The '
                 'constraint is still created above; it is the PROOF that is skipped.';
  ELSE
    -- 2. ONE BOUND ALONE IS REFUSED.
    BEGIN
      INSERT INTO "InternalAuditFinding"
        ("id", "organizationId", "auditPeriodLabel", "finding", "auditPeriodStart")
      VALUES ('probe-half-' || gen_random_uuid()::text, v_org, 'probe', 'probe',
              '2026-07-01'::timestamp);
      RAISE EXCEPTION
        'A finding with a start and no end was ACCEPTED. The both-or-neither CHECK is missing, '
        'so the screen''s «render the dates where they exist» branch can meet half a range.';
    EXCEPTION
      WHEN check_violation THEN NULL;
    END;

    -- 3. AN END BEFORE ITS START IS REFUSED.
    BEGIN
      INSERT INTO "InternalAuditFinding"
        ("id", "organizationId", "auditPeriodLabel", "finding",
         "auditPeriodStart", "auditPeriodEnd")
      VALUES ('probe-rev-' || gen_random_uuid()::text, v_org, 'probe', 'probe',
              '2026-12-31'::timestamp, '2026-07-01'::timestamp);
      RAISE EXCEPTION
        'A finding whose audit period ends before it starts was ACCEPTED. That renders as a '
        'range running backwards on a record an inspector reads.';
    EXCEPTION
      WHEN check_violation THEN NULL;
    END;

    -- 4. AND A REAL PERIOD IS ACCEPTED — the non-vacuity half. Without this the two refusals
    --    above would pass against a CHECK that refuses everything.
    INSERT INTO "InternalAuditFinding"
      ("id", "organizationId", "auditPeriodLabel", "finding",
       "auditPeriodStart", "auditPeriodEnd")
    VALUES ('probe-ok-0000-0000', v_org, 'probe', 'probe',
            '2026-07-01'::timestamp, '2026-12-31'::timestamp);
    DELETE FROM "InternalAuditFinding" WHERE "id" = 'probe-ok-0000-0000';
  END IF;
END $$;
