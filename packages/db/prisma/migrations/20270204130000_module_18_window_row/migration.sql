-- MODULE 18 ITEM 2 — THE OFFICE'S OWN RENEWAL WINDOW IS A ROW, SO EVERY OFFICE HAS THE ROW.
--
-- The ninety days left the code in this module: the sweep reads the office's own durations row
-- (`renewal_workflow_start`) and opens nothing where there is none. An office registered since
-- owner decision 137 §9 was given the row at registration; one registered before it may not hold
-- it (measured on a copy of the demo data: one office of the installation did not). It is written
-- here with the figure the code used until today, so no office's renewals stop the night this lands.
-- A row an office already holds — whatever its figure — is left exactly as it is.
INSERT INTO "SlaPolicy"
  ("id", "organizationId", "policyCode", "policyName", "processType", "description",
   "durationValue", "durationUnit", "calendarOwner", "calendarType", "timezone",
   "sourceType", "status", "createdByUserId", "createdAt", "updatedAt", "effectiveFrom")
SELECT gen_random_uuid()::text, o."id", 'SLA-RENEWAL-WORKFLOW-START', 'Renewal workflow start',
       'renewal_workflow_start',
       'How many days before a policy ends the office starts working on its renewal. An office default (module 18): not a legal period, and editable by the office.',
       90, 'CALENDAR_DAYS'::"SlaDurationUnit", 'OFFICE'::"SlaCalendarOwner",
       'JORDAN_STANDARD'::"SlaCalendarType", 'Asia/Amman', 'OPERATIONAL'::"SlaSourceType", 'ACTIVE',
       'migration:20270204130000', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM "Organization" o
 WHERE o."type" = 'BROKERAGE_OFFICE'
   AND o."id" <> '00000000-0000-0000-0000-000000000001'
   AND NOT EXISTS (
     SELECT 1 FROM "SlaPolicy" p
      WHERE p."organizationId" = o."id"
        AND (p."processType" = 'renewal_workflow_start' OR p."policyCode" = 'SLA-RENEWAL-WORKFLOW-START')
   );
