-- MODULE 4 — every brokerage office has its own system account.
--
-- Only `db:seed` ever wrote one, and only for the seeded office. An office registered through the
-- provider's screen had none, so `PerOrganizationRunner` skipped it: no nightly job ran for it. The
-- customer's own page also signs what a customer does with this account. Registration writes it from
-- now on; this fills in the offices that exist. The account cannot sign in and holds no role.
INSERT INTO "User"
  ("id", "organizationId", "fullName", "email", "passwordHash", "isActive", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, o."id", 'حساب النظام (المهام التلقائية)', 'system@ibms.internal',
       'disabled-service-account-no-password-login', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM "Organization" o
 WHERE o."type" = 'BROKERAGE_OFFICE'
   AND NOT EXISTS (
     SELECT 1 FROM "User" u
      WHERE u."organizationId" = o."id" AND u."email" = 'system@ibms.internal'
   );
