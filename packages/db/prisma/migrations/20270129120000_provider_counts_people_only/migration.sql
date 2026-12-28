-- MODULE 4 — the provider's screen counts people. Every office has a system account since the
-- migration before this one, and counting it would read as «one account, never used» on an office
-- nobody was invited to yet. The view is otherwise word for word what it was; no column changes, so
-- `CREATE OR REPLACE` keeps its grant.
CREATE OR REPLACE VIEW "ProviderOfficeState" WITH (security_invoker = false) AS
WITH current_term AS (
  SELECT DISTINCT ON (bl."organizationId")
    bl."organizationId",
    bl."id"                 AS "termId",
    bl."licenseNumber",
    bl."issuedAt",
    bl."expiresAt",
    bl."renewalRequestedAt",
    -- The renewal bits, as BITS. The document id and the Central Bank's reference number are read
    -- here and never selected: what leaves this CTE is whether each is present.
    (bl."renewalProofDocumentId" IS NOT NULL)                       AS "renewalProofOnRecord",
    (COALESCE(TRIM(bl."renewalReferenceNumber"), '') <> '')         AS "renewalReferenceOnRecord"
  FROM "BrokerLicense" bl
  ORDER BY bl."organizationId", bl."expiresAt" DESC, bl."id" DESC
),
-- Whether anybody declared, and nothing about who. `actorNameShown` and `declaredAt` are
-- deliberately not selected — they name an employee of another office.
renewal_declaration AS (
  SELECT ct."organizationId", TRUE AS "renewalDeclarationOnRecord"
  FROM current_term ct
  JOIN "LicenseRenewalDeclaration" d ON d."brokerLicenseId" = ct."termId"
),
-- THE STANDING ACT PER OFFICE, by the same total order the api folds on. UNCHANGED.
standing_act AS (
  SELECT DISTINCT ON (ra."organizationId")
    ra."organizationId",
    ra."kind"
  FROM "RegulatoryAction" ra
  WHERE ra."effectiveFrom" <= CURRENT_DATE
  ORDER BY
    ra."organizationId",
    ra."effectiveFrom" DESC,
    ra."recordedAt" DESC,
    ra."id" DESC
),
scope_counts AS (
  SELECT
    ct."organizationId",
    count(*)::int AS "licensedBranches",
    count(*) FILTER (
      WHERE NOT EXISTS (
        SELECT 1 FROM "Policy" p
         WHERE p."organizationId" = ct."organizationId"
           AND (
             (sl."insuranceLineId" IS NOT NULL AND p."insuranceLineId" = sl."insuranceLineId")
             OR (sl."officeInsuranceLineId" IS NOT NULL AND p."officeInsuranceLineId" = sl."officeInsuranceLineId")
           )
      )
    )::int AS "dormantLicensedBranches"
  FROM current_term ct
  JOIN "BrokerLicenseScopeLine" sl ON sl."brokerLicenseId" = ct."termId"
  GROUP BY ct."organizationId"
),
user_counts AS (
  SELECT
    u."organizationId",
    count(*)::int AS "users",
    count(*) FILTER (WHERE u."isActive")::int AS "activeUsers",
    -- The SAME predicate `resolveInvitationTarget` uses, written out here because
    -- SQL cannot import it — and a test walks a never-entered office through both so the copy
    -- cannot drift into disagreeing with the route the screen's control calls.
    count(*) FILTER (
      WHERE u."lastLoginAt" IS NOT NULL OR u."passwordUpdatedAt" IS NOT NULL
    )::int AS "enteredUsers"
  FROM "User" u
  -- The office's own service account is nobody's account.
  WHERE u."email" <> 'system@ibms.internal'
  GROUP BY u."organizationId"
),
last_activity AS (
  SELECT s."organizationId", max(s."lastActivityAt") AS "lastActivityAt"
  FROM "UserSession" s
  GROUP BY s."organizationId"
)
SELECT
  o."id"                                         AS "organizationId",
  o."legalName",
  o."legalNameAr",
  o."subdomain",
  o."type"::text                                 AS "organizationType",
  o."brokerKind"::text                           AS "brokerKind",
  o."status"::text                               AS "organizationStatus",
  o."createdAt"                                  AS "onboardedAt",
  ct."licenseNumber",
  ct."issuedAt"                                  AS "licenseIssuedAt",
  ct."expiresAt"                                 AS "licenseExpiresAt",
  ct."renewalRequestedAt",
  COALESCE(ct."renewalProofOnRecord", FALSE)     AS "renewalProofOnRecord",
  COALESCE(ct."renewalReferenceOnRecord", FALSE) AS "renewalReferenceOnRecord",
  COALESCE(rd."renewalDeclarationOnRecord", FALSE) AS "renewalDeclarationOnRecord",
  ((sa."kind" IN ('SUSPENSION', 'CANCELLATION')) IS TRUE) AS "mayNotIssue",
  COALESCE(sc."licensedBranches", 0)             AS "licensedBranches",
  COALESCE(sc."dormantLicensedBranches", 0)      AS "dormantLicensedBranches",
  COALESCE(uc."users", 0)                        AS "users",
  COALESCE(uc."activeUsers", 0)                  AS "activeUsers",
  COALESCE(uc."enteredUsers", 0)                 AS "enteredUsers",
  la."lastActivityAt"
FROM "Organization" o
LEFT JOIN current_term ct ON ct."organizationId" = o."id"
LEFT JOIN renewal_declaration rd ON rd."organizationId" = o."id"
LEFT JOIN standing_act sa ON sa."organizationId" = o."id"
LEFT JOIN scope_counts sc ON sc."organizationId" = o."id"
LEFT JOIN user_counts uc ON uc."organizationId" = o."id"
LEFT JOIN last_activity la ON la."organizationId" = o."id"
WHERE o."type" IN ('BROKERAGE_OFFICE', 'INSURANCE_COMPANY');
