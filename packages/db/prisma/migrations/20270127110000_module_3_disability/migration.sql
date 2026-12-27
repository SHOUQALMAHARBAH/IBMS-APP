-- MODULE 3 ITEM 5 — a customer's disability and the medical report behind it (owner decisions 213
-- rulings 3-4, 215 and 232 ruling 6).
--
-- Additive. No customer gains a row: having none IS «لم يُسأل».

ALTER TYPE "DocumentCategory" ADD VALUE 'CUSTOMER_MEDICAL_REPORT';

-- A stored file may be ciphertext. The key id travels with it so a retired key still opens it, and
-- NULL says what every row before this one is: stored as it arrived.
ALTER TABLE "DocumentContent" ADD COLUMN "encryptionKeyId" TEXT;

-- The cap stays 2 MiB OF FILE. An encrypted row also carries its 12-byte IV and 16-byte tag.
ALTER TABLE "DocumentContent" DROP CONSTRAINT "DocumentContent_byteSize_within_cap";
ALTER TABLE "DocumentContent" ADD CONSTRAINT "DocumentContent_byteSize_within_cap"
  CHECK (
    "byteSize" > 0
    AND "byteSize" <= 2097152 + CASE WHEN "encryptionKeyId" IS NULL THEN 0 ELSE 28 END
  );

CREATE TABLE "CustomerDisability" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL DEFAULT current_setting('app.current_org_id', true),
  "customerId" TEXT NOT NULL,
  "payloadEnc" TEXT NOT NULL,
  "reportDocumentId" TEXT,
  "reportSeenByUserId" TEXT,
  "reportSeenAt" TIMESTAMP(3),
  "recordedByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CustomerDisability_pkey" PRIMARY KEY ("id"),
  -- «اطّلعت على التقرير» is a name AND a date.
  CONSTRAINT "CustomerDisability_seen_is_a_name_and_a_date"
    CHECK (("reportSeenByUserId" IS NULL) = ("reportSeenAt" IS NULL)),
  -- `keyId:iv:tag:ciphertext`, so a plain value cannot be written here by mistake.
  CONSTRAINT "CustomerDisability_payload_is_encrypted"
    CHECK ("payloadEnc" ~ '^[^:]+:[^:]+:[^:]+:[^:]+$')
);

CREATE UNIQUE INDEX "CustomerDisability_customerId_key" ON "CustomerDisability"("customerId");
CREATE UNIQUE INDEX "CustomerDisability_reportDocumentId_key" ON "CustomerDisability"("reportDocumentId");
CREATE INDEX "CustomerDisability_organizationId_idx" ON "CustomerDisability"("organizationId");

ALTER TABLE "CustomerDisability" ADD CONSTRAINT "CustomerDisability_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerDisability" ADD CONSTRAINT "CustomerDisability_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerDisability" ADD CONSTRAINT "CustomerDisability_reportDocumentId_fkey"
  FOREIGN KEY ("reportDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CustomerDisability" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CustomerDisability" FORCE ROW LEVEL SECURITY;
CREATE POLICY "CustomerDisability_tenant_isolation" ON "CustomerDisability"
  USING ("organizationId" = current_setting('app.current_org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));
