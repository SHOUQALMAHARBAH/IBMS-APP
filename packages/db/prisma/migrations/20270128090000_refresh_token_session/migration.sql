-- Two tabs that renew one session at the same moment must both succeed, so a session can hold more
-- than one live refresh token for a short while. Each token now names its own session.
ALTER TABLE "RefreshToken" ADD COLUMN "sessionId" TEXT;

UPDATE "RefreshToken" t SET "sessionId" = s."id" FROM "UserSession" s WHERE s."refreshTokenId" = t."id";

CREATE INDEX "RefreshToken_sessionId_idx" ON "RefreshToken"("sessionId");

ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "UserSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;
