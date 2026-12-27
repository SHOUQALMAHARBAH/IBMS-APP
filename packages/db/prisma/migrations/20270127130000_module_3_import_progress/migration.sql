-- MODULE 3, ITEMS 8 AND 10: a file of five thousand rows takes minutes, which is longer than a browser
-- waits for one answer. The import runs after the upload is accepted, and its report says how far it is.
--
-- `finishedAt` empty means the import is running, or stopped before its end. `lastProgressAt` is what
-- tells the two apart when the server went away and nobody was left to write «stopped».

ALTER TABLE "LegacyImportBatch"
  ADD COLUMN "finishedAt" TIMESTAMP(3),
  ADD COLUMN "stoppedAt" TIMESTAMP(3),
  ADD COLUMN "lastProgressAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Every batch before this one was written only once it had ended.
UPDATE "LegacyImportBatch"
   SET "finishedAt" = "startedAt", "lastProgressAt" = "startedAt";

ALTER TABLE "LegacyImportBatch"
  ADD CONSTRAINT "LegacyImportBatch_finished_or_stopped"
  CHECK ("finishedAt" IS NULL OR "stoppedAt" IS NULL);
