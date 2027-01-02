-- A holiday the office ended stays in its record (owner decision 200/5), and it no longer holds the day: the office may
-- declare one that begins on the same day again. Until now the second was refused as a fault of ours.
DROP INDEX "SlaHoliday_one_per_date_all_calendars";
CREATE UNIQUE INDEX "SlaHoliday_one_per_date_all_calendars" ON "SlaHoliday" ("organizationId", "observedOn")
  WHERE "calendarType" IS NULL AND "endedAt" IS NULL;
DROP INDEX "SlaHoliday_one_per_date_per_calendar";
CREATE UNIQUE INDEX "SlaHoliday_one_per_date_per_calendar" ON "SlaHoliday" ("organizationId", "observedOn", "calendarType")
  WHERE "calendarType" IS NOT NULL AND "endedAt" IS NULL;
