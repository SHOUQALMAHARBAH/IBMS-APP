-- 🔴 OWNER DECISION 168 — THE ASSERTION FOR THE TWO AUDIT ACTIONS, IN ITS OWN MIGRATION.
--
-- ⚠️ A SEPARATE MIGRATION BECAUSE POSTGRES REFUSES TO USE A NEW ENUM VALUE IN THE SAME
-- TRANSACTION THAT ADDED IT — «unsafe use of new value of enum type». `ALTER TYPE ... ADD VALUE`
-- commits the label, but any statement that MENTIONS it inside the same transaction block fails.
-- So the previous migration adds the two members and this one checks them, which is also why the
-- check reads `pg_enum` rather than casting a literal.
--
-- ⛔ AND IT IS AN ASSERTION, not a comment claiming one. A migration that adds an enum value
-- succeeds whether or not the value is the one intended, and `IF NOT EXISTS` makes it succeed when
-- nothing happened at all — so «the member is there» is only worth as much as the thing checking.

DO $$
DECLARE
  missing text;
BEGIN
  SELECT string_agg(wanted, ', ')
    INTO missing
    FROM (VALUES ('DEACTIVATE'), ('REACTIVATE')) AS v(wanted)
   WHERE NOT EXISTS (
     SELECT 1
       FROM pg_enum e
       JOIN pg_type t ON t.oid = e.enumtypid
      WHERE t.typname = 'AuditAction'
        AND e.enumlabel = v.wanted
   );

  IF missing IS NOT NULL THEN
    RAISE EXCEPTION
      'owner decision 168: AuditAction is missing %, so a deactivation could not be recorded as itself',
      missing;
  END IF;
END $$;
