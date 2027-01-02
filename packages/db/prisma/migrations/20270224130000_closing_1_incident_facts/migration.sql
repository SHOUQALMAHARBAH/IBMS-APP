-- PRIV-FRM-06: how to reach whoever reported the incident, when each side inside the office was told,
-- and why an incident was classified as not material.
ALTER TABLE "IncidentReport"
  ADD COLUMN "reporterPhone" TEXT,
  ADD COLUMN "officerToldAt" TIMESTAMP(3),
  ADD COLUMN "technicalToldAt" TIMESTAMP(3),
  ADD COLUMN "classificationReason" TEXT;

-- PRIV-SOP-05 step 1: a request may arrive by e-mail.
ALTER TYPE "DsrIntakeChannel" ADD VALUE IF NOT EXISTS 'EMAIL' AFTER 'POST';
