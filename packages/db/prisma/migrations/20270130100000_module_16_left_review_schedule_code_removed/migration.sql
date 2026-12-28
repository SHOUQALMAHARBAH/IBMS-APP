-- MODULE 16, LEFT FROM MODULE 12, ITEM 5 — OWNER DECISION 236 (M12/30).
--
-- `kyc.review.schedule` opens nothing: its one route was removed in module 12 and the next review
-- date is written with the risk-rating review. The code leaves the catalogue with its grants.
-- Nobody loses an act: no route and no screen reads it.
--
-- Grants and dismissals first — neither foreign key to "Permission" cascades by assumption.

DO $$
DECLARE n INTEGER;
BEGIN
  SELECT count(*) INTO n FROM "RolePermission" rp
    JOIN "Permission" p ON p."id" = rp."permissionId" WHERE p."code" = 'kyc.review.schedule';
  RAISE NOTICE 'kyc.review.schedule: % grant(s) go with it', n;
END $$;

DELETE FROM "RolePermission"
 WHERE "permissionId" IN (SELECT "id" FROM "Permission" WHERE "code" = 'kyc.review.schedule');

DELETE FROM "OfficePermissionDismissal"
 WHERE "permissionId" IN (SELECT "id" FROM "Permission" WHERE "code" = 'kyc.review.schedule');

DELETE FROM "Permission" WHERE "code" = 'kyc.review.schedule';

-- The training code records a course of any of the three kinds since module 12 (decision 236 M12/15).
UPDATE "Permission"
   SET "description" = 'Record a training course for an employee — professional (the fifteen hours a year), anti-money-laundering or security awareness — with its dates, hours, provider and certificate'
 WHERE "code" = 'training.record';

DO $$
DECLARE n INTEGER;
BEGIN
  SELECT count(*) INTO n FROM "Permission" WHERE "code" = 'kyc.review.schedule';
  IF n <> 0 THEN
    RAISE EXCEPTION 'kyc.review.schedule survived its removal — the role screen would offer a permission that does nothing';
  END IF;
END $$;
