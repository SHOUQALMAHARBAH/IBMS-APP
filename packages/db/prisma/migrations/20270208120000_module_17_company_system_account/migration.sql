-- MODULE 17 (owner decision 247/25) — every insurance company has its own system account.
--
-- A paper a company uploaded and never saved was never told about nor deleted: the nightly work goes
-- by this account, and only brokerage offices had one. Registration writes it from now on; this fills
-- in the companies that exist. The account cannot sign in and holds no role.
INSERT INTO "User"
  ("id", "organizationId", "fullName", "email", "passwordHash", "isActive", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, o."id", 'حساب النظام (المهام التلقائية)', 'system@ibms.internal',
       'disabled-service-account-no-password-login', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM "Organization" o
 WHERE o."type" = 'INSURANCE_COMPANY'
   AND NOT EXISTS (
     SELECT 1 FROM "User" u
      WHERE u."organizationId" = o."id" AND u."email" = 'system@ibms.internal'
   );
