-- WALK 3 ROW 2 — the office's system account is not a person: it holds no role and is never on.
--
-- The users screen listed it with every other account, so an administrator could give it a role and
-- switch it on. Both are undone here and counted; a role grant is marked revoked, never deleted.
DO $$
DECLARE grants integer; accounts integer;
BEGIN
  UPDATE "UserRoleAssignment" a SET "revokedAt" = CURRENT_TIMESTAMP
    FROM "User" u
   WHERE u."id" = a."userId" AND u."email" = 'system@ibms.internal' AND a."revokedAt" IS NULL;
  GET DIAGNOSTICS grants = ROW_COUNT;
  UPDATE "User" SET "isActive" = false
   WHERE "email" = 'system@ibms.internal' AND "isActive";
  GET DIAGNOSTICS accounts = ROW_COUNT;
  RAISE NOTICE 'system accounts: % role grant(s) withdrawn, % account(s) switched off', grants, accounts;
END $$;

ALTER TABLE "User" ADD CONSTRAINT "User_system_account_is_never_active"
  CHECK ("email" <> 'system@ibms.internal' OR NOT "isActive");
