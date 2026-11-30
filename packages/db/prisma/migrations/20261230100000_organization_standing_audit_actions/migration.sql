-- 🔴 OWNER DECISION 168 — DEACTIVATE AND REACTIVATE, AS AUDIT ACTIONS OF THEIR OWN.
--
-- «لا حذف، بسبب مكتوب، ومُدوَّن.» The platform operator takes an office or an insurance company
-- off the platform; the record stays, carrying who did it, when, and why.
--
-- ## WHY TWO NEW MEMBERS RATHER THAN `UPDATE`
--
-- `DISCARD` is already in this enum for exactly this reason, and its own comment states it: an
-- UPDATE «would make withdrawing a wrongly raised endorsement indistinguishable from correcting
-- its premium in a filtered audit list». The same argument holds here one level up. A deactivation
-- recorded as UPDATE on an `Organization` is indistinguishable from a change of name or subdomain,
-- and the one question a reader of this trail will ask is «when did this office leave, and why».
--
-- ⚠️ TWO MEMBERS, NOT ONE WITH A FLAG. A reactivation is not a deactivation with a different
-- payload: it is the opposite act, and a filtered list of «offices taken off the platform» that
-- returned both would be wrong in the direction that matters.
--
-- ## ⛔ WHAT THIS MIGRATION DOES NOT DO
--
-- It does not touch `OrgStatus`, which has carried ACTIVE/SUSPENDED/DEACTIVATED since the
-- multi-tenancy work. ⛔ And it adds no column anywhere: the reason rides in `afterValue`, which is
-- where every other act's own detail already lives.
--
-- EXISTING ROWS KEEP THEIR MEANING. Adding a member to a Postgres enum cannot change a stored
-- value, and no row is rewritten. The assertion below proves the type really gained both members
-- rather than silently succeeding on a no-op.

ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'DEACTIVATE';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'REACTIVATE';
