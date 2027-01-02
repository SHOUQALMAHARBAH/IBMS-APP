-- OWNER DECISION 137, rules 5, أ and §6 — A CHANGED DURATION IS A LINK IN A CHAIN.
--
-- The row that is changed keeps its id and carries the new figure from this moment on. What it was
-- is written beside it as a SUPERSEDED row, with its last moment and who changed it, by the database
-- itself: no writer can forget it. The rows that exist today are the first link of their chains.

-- ── One standing row a code, and any number of closed ones ───────────────────────────────────────
DROP INDEX "SlaPolicy_organizationId_policyCode_key";
CREATE INDEX "SlaPolicy_organizationId_policyCode_idx" ON "SlaPolicy" ("organizationId", "policyCode");
CREATE UNIQUE INDEX "SlaPolicy_one_standing_per_code" ON "SlaPolicy" ("organizationId", "policyCode")
  WHERE "status" <> 'SUPERSEDED';
ALTER TABLE "SlaPolicy" ADD CONSTRAINT "SlaPolicy_closed_link_has_its_end"
  CHECK ("status" <> 'SUPERSEDED' OR "effectiveTo" IS NOT NULL);

-- ── The chain writes itself ──────────────────────────────────────────────────────────────────────
CREATE FUNCTION "sla_policy_keeps_its_chain"() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  moment timestamp(3);
  closed "SlaPolicy";
  figure_changed boolean;
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- No route deletes a duration. Only the owner of the table may, to take a fixture down.
    IF OLD."status" <> 'DRAFT'
       AND current_user <> (SELECT t.tableowner FROM pg_tables t WHERE t.schemaname = 'public' AND t.tablename = 'SlaPolicy') THEN
      RAISE EXCEPTION 'SlaPolicy %: a duration that was in force is never deleted', OLD."id" USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD."status" = 'SUPERSEDED' THEN
    RAISE EXCEPTION 'SlaPolicy %: a closed link of a duration is never rewritten', OLD."id" USING ERRCODE = '23514';
  END IF;
  IF NEW."status" = 'SUPERSEDED' OR (NEW."status" = 'DRAFT' AND OLD."status" <> 'DRAFT') THEN
    RAISE EXCEPTION 'SlaPolicy %: a duration is changed or stopped, never closed by hand', OLD."id" USING ERRCODE = '23514';
  END IF;

  moment := GREATEST((clock_timestamp() AT TIME ZONE 'UTC')::timestamp(3), OLD."effectiveFrom" + interval '1 millisecond');

  IF OLD."status" = 'DRAFT' THEN
    -- It was never in force, so there is nothing to keep. It begins on the day it is activated.
    IF NEW."status" = 'ACTIVE' AND NEW."effectiveFrom" < moment THEN
      NEW."effectiveFrom" := moment;
    END IF;
    RETURN NEW;
  END IF;

  figure_changed :=
    (NEW."durationValue", NEW."durationUnit", NEW."calendarOwner", NEW."calendarType", NEW."customWeekendDays",
     NEW."workingHoursStart", NEW."workingHoursEnd", NEW."timezone")
    IS DISTINCT FROM
    (OLD."durationValue", OLD."durationUnit", OLD."calendarOwner", OLD."calendarType", OLD."customWeekendDays",
     OLD."workingHoursStart", OLD."workingHoursEnd", OLD."timezone");

  IF figure_changed OR (OLD."status" = 'INACTIVE' AND NEW."status" = 'ACTIVE') THEN
    -- A stopped row with no last moment is one whose days nobody recorded: there is no link to keep.
    IF OLD."status" = 'ACTIVE' OR OLD."effectiveTo" IS NOT NULL THEN
      closed := OLD;
      closed."id" := gen_random_uuid()::text;
      closed."status" := 'SUPERSEDED';
      closed."effectiveTo" := LEAST(COALESCE(OLD."effectiveTo", moment), moment);
      closed."updatedByUserId" := COALESCE(NEW."updatedByUserId", OLD."updatedByUserId");
      closed."updatedAt" := moment;
      INSERT INTO "SlaPolicy" SELECT closed.*;
      INSERT INTO "SlaPolicyEscalation" ("id", "organizationId", "slaPolicyId", "stageOrder", "offsetValue", "offsetUnit", "escalateTo")
      SELECT gen_random_uuid()::text, e."organizationId", closed."id", e."stageOrder", e."offsetValue", e."offsetUnit", e."escalateTo"
        FROM "SlaPolicyEscalation" e WHERE e."slaPolicyId" = OLD."id";
      -- A deadline keeps the value it began with, and goes on naming it.
      UPDATE "SlaTimer" SET "slaPolicyId" = closed."id" WHERE "slaPolicyId" = OLD."id";
    END IF;
    IF NEW."effectiveFrom" = OLD."effectiveFrom" THEN
      NEW."effectiveFrom" := moment;
    END IF;
    IF NEW."effectiveTo" IS NOT DISTINCT FROM OLD."effectiveTo"
       AND (NEW."effectiveTo" <= NEW."effectiveFrom" OR OLD."status" = 'INACTIVE') THEN
      NEW."effectiveTo" := NULL;
    END IF;
  END IF;

  IF OLD."status" = 'ACTIVE' AND NEW."status" = 'INACTIVE'
     AND NEW."effectiveTo" IS NOT DISTINCT FROM OLD."effectiveTo"
     AND (NEW."effectiveTo" IS NULL OR NEW."effectiveTo" > moment) THEN
    NEW."effectiveTo" := GREATEST(moment, NEW."effectiveFrom" + interval '1 millisecond');
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER "SlaPolicy_keeps_its_chain" BEFORE UPDATE OR DELETE ON "SlaPolicy"
  FOR EACH ROW EXECUTE FUNCTION "sla_policy_keeps_its_chain"();

-- ── The row in force on a day, for the functions of the database ─────────────────────────────────
-- The same rule as `SlaPolicyRepository.findActiveFor`: among the links that had not ended yet, the
-- one that ended first. What is older than the chain belongs to its first link («منذ البداية»).
CREATE FUNCTION "sla_policy_on"(p_org text, p_code text, p_at timestamp) RETURNS SETOF "SlaPolicy"
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT s.* FROM "SlaPolicy" s
   WHERE s."organizationId" = p_org
     AND s."workflowState" IS NULL
     AND s."processType" IN (SELECT c."processType" FROM "SlaPolicy" c WHERE c."organizationId" = p_org AND c."policyCode" = p_code)
     AND s."effectiveFrom" <= GREATEST(p_at, now() AT TIME ZONE 'UTC')
     AND (s."status" = 'ACTIVE' OR (s."status" IN ('INACTIVE', 'SUPERSEDED') AND s."effectiveTo" IS NOT NULL))
     AND (s."effectiveTo" IS NULL OR s."effectiveTo" > p_at)
   ORDER BY s."effectiveTo" ASC NULLS LAST, s."effectiveFrom" ASC
   LIMIT 1
$$;

-- The office's own number of days on the day the matter began, and never fewer than the decision's.
CREATE FUNCTION "erasure_private"."days_on"(p_org text, p_code text, p_least integer, p_at timestamp) RETURNS integer
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT GREATEST(p_least, COALESCE((SELECT s."durationValue" FROM "sla_policy_on"(p_org, p_code, p_at) s), p_least))
$$;

CREATE FUNCTION "erasure_private"."lead_offer_on"(p_org text, p_at timestamp) RETURNS interval
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT COALESCE((
    SELECT CASE s."durationUnit"::text
             WHEN 'MONTHS' THEN make_interval(months => s."durationValue")
             WHEN 'HOURS'  THEN make_interval(hours => s."durationValue")
             ELSE make_interval(days => s."durationValue") END
      FROM "sla_policy_on"(p_org, 'SLA-LEAD-ERASURE-OFFER', p_at) s), make_interval(months => 12))
$$;

-- The two functions that read today's figure read the one of the day the matter began. Only those
-- words of them change, so whatever else a later migration gave them stays.
DO $$
DECLARE
  def text;
  before text;
  swap text[];
  swaps text[][] := ARRAY[
    ['batch."dpoApprovedAt"', 'SLA-ERASURE-CANCELLATION-WINDOW', '7'],
    ['paper."replacedAt"',    'SLA-REPLACED-MEDICAL-REPORT',     '7'],
    ['paper."uploadedAt"',    'SLA-UNATTACHED-PAPER',            '7'],
    ['paper."uploadedAt"',    'SLA-UNSAVED-PAPER',               '7'],
    ['n."writtenAt"',         'SLA-DELETION-NOTICE-LEAD',        '2']
  ];
BEGIN
  def := pg_get_functiondef('"erase_under_rule"(text, text)'::regprocedure);
  FOREACH swap SLICE 1 IN ARRAY swaps LOOP
    before := def;
    def := replace(def,
      swap[1] || ' + make_interval(days => "erasure_private"."days"(org, ''' || swap[2] || ''', ' || swap[3] || '))',
      swap[1] || ' + make_interval(days => "erasure_private"."days_on"(org, ''' || swap[2] || ''', ' || swap[3] || ', ' || swap[1] || '))');
    IF def = before THEN RAISE EXCEPTION 'erase_under_rule does not read % as expected', swap[2]; END IF;
  END LOOP;
  IF position('"erasure_private"."days"(' in def) > 0 THEN
    RAISE EXCEPTION 'erase_under_rule still reads a duration of today';
  END IF;
  EXECUTE def;

  def := pg_get_functiondef('"lead_erasure_standing"(text, text)'::regprocedure);
  before := def;
  def := replace(def, '"erasure_private"."lead_offer_after"(p_org)', '"erasure_private"."lead_offer_on"(p_org, "lead_last_contact"(p_lead))');
  IF def = before THEN RAISE EXCEPTION 'lead_erasure_standing does not read its duration as expected'; END IF;
  EXECUTE def;
END $$;
DROP FUNCTION "erasure_private"."days"(text, text, integer);
DROP FUNCTION "erasure_private"."lead_offer_after"(text);

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA "erasure_private" FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ibms_app') THEN
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA "erasure_private" FROM "ibms_app";
  END IF;
END $$;
