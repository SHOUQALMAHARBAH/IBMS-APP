-- Owner decision 200 ruling 5: «المهلة امتدّت بعطلة أعلنها المكتب» beside each deadline a holiday of the
-- office moved, and only there.
--
-- Until now a period counted in hours, in calendar days or in months was written down as extended when a
-- declared holiday fell inside it, though nothing had moved it. Those marks are false and are taken off;
-- the deadline itself is untouched. A period counted in working days keeps its mark.
UPDATE "SlaTimer" t
   SET "extendedByOfficeHolidays" = '{}',
       "dueAtWithoutOfficeHolidays" = t."dueAt"
  FROM "SlaPolicy" p
 WHERE p."id" = t."slaPolicyId"
   AND (p."durationUnit" <> 'BUSINESS_DAYS' OR p."calendarType" = 'CONTINUOUS_24_7')
   AND t."extendedByOfficeHolidays" <> '{}';
