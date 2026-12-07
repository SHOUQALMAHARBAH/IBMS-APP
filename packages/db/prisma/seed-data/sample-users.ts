import { RoleName } from "@prisma/client";

/**
 * Part B — "sample user per role". One local-login demo account per role in
 * the `RoleName` enum, so RBAC/permission work can be exercised end-to-end
 * without a real onboarding flow (Part C isn't built yet — see CLAUDE.md).
 *
 * Every account shares `SAMPLE_USER_PASSWORD` (below) purely so this list
 * doesn't have to enumerate 11 secrets — it satisfies
 * `validatePasswordPolicy()` (apps/api/src/modules/auth/services/password.service.ts)
 * but is not meant to be a real credential anywhere. Seeding these is gated
 * on `NODE_ENV !== 'production'` in seed.ts — same convention as
 * `ENABLE_DEV_RESET_TOKEN` (apps/api/src/modules/auth/services/auth.service.ts)
 * and `securityHeaders()` (apps/api/src/common/security-headers.middleware.ts).
 */
export const SAMPLE_USER_PASSWORD = "SampleUser#2026!";

/**
 * 🔴 THE ARABIC NAMES — OWNER DECISION 194 RULING 2.
 *
 * These eleven accounts read «Sample Claims Officer» and the like: English, on an Arabic-first
 * product, on the `fullName` the screens render. `docs/message-68-seed-measured.md` row 5 carried
 * it as outstanding and could not close it, because decision 180 ruling 3 bounds the engineer's
 * Arabic to REFUSALS and ERRORS and a name is neither.
 *
 * Ruling 2 settles exactly that: «أسماء حسابات `sample.` العربية يكتبها المهندس بحسب الدور،
 * ويسجّلها. بيانات تجربة لا نصّ قانوني» — the engineer writes them, by role, and registers them.
 *
 * ⟶ AND ONLY ONE PHRASE HERE IS WRITTEN BY THE ENGINEER: «(حساب تجربة)». Everything before it is
 * the role's OWN ratified Arabic name, copied from `apps/web/lib/i18n/translations/enums.ts`
 * (`roleNameClaimsOfficer` and its ten siblings) — which is decision 180 ruling 1's instruction
 * applied to a name: where a ratified string fits, USE it rather than writing a second one.
 *
 * ⚠️ They are COPIED rather than imported, because a `packages/db` seed must not depend on
 * `apps/web`. That makes this a second home for eleven ratified strings, so
 * `sample-users.spec.ts` reads the dictionary and asserts both directions — a role name edited
 * there and not here fails by name instead of drifting.
 *
 * The one engineer-written phrase is registered in `docs/arabic-written-by-engineer.md`.
 */
export interface SampleUserSeed {
  email: string;
  fullName: string;
  role: RoleName;
}

export const SAMPLE_USERS: SampleUserSeed[] = [
  {
    email: "sample.sales@ibms.internal",
    fullName: "موظف المبيعات وعلاقات العملاء (حساب تجربة)",
    role: RoleName.SALES_RELATIONSHIP_OFFICER,
  },
  {
    email: "sample.placement@ibms.internal",
    fullName: "موظف الاكتتاب والتنسيب (حساب تجربة)",
    role: RoleName.PLACEMENT_TECHNICAL_OFFICER,
  },
  {
    email: "sample.policy-checking@ibms.internal",
    fullName: "موظف تدقيق الوثائق (حساب تجربة)",
    role: RoleName.POLICY_CHECKING_OFFICER,
  },
  {
    email: "sample.claims@ibms.internal",
    fullName: "موظف المطالبات (حساب تجربة)",
    role: RoleName.CLAIMS_OFFICER,
  },
  {
    email: "sample.finance@ibms.internal",
    fullName: "موظف المالية والتحصيل (حساب تجربة)",
    role: RoleName.FINANCE_COLLECTIONS_OFFICER,
  },
  {
    email: "sample.compliance@ibms.internal",
    fullName: "موظف الالتزام (حساب تجربة)",
    role: RoleName.COMPLIANCE_OFFICER,
  },
  {
    email: "sample.manager@ibms.internal",
    fullName: "مدير فرع المكتب أو القسم (حساب تجربة)",
    role: RoleName.BRANCH_DEPARTMENT_MANAGER,
  },
  {
    email: "sample.dpo@ibms.internal",
    fullName: "مسؤول حماية البيانات (حساب تجربة)",
    role: RoleName.DATA_PROTECTION_OFFICER,
  },
  {
    email: "sample.sysadmin@ibms.internal",
    fullName: "مدير النظام والأمن (حساب تجربة)",
    role: RoleName.SYSTEM_SECURITY_ADMINISTRATOR,
  },
  {
    email: "sample.exec@ibms.internal",
    fullName: "الإدارة التنفيذية (حساب تجربة)",
    role: RoleName.EXECUTIVE_MANAGEMENT,
  },
  {
    email: "sample.auditor@ibms.internal",
    fullName: "مدقق خارجي (حساب تجربة)",
    role: RoleName.EXTERNAL_AUDITOR,
  },
];
