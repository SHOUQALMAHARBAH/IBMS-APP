import { INSURANCE_COMPANY_ADMINISTRATOR_GRANTS } from '../provider/insurance-company-administrator-grants';

/**
 * MODULE 19 — «قرارات ٩ تشرين الأول» رقم ٣٣: «ولكل نوع منظّمة مجموعة صلاحيات خاصة».
 *
 * THE ONE RULE for which catalogue codes belong to an insurance company, read by the matrix
 * (`GET /rbac/permissions`) and by the grant (`RoleAdminService.setPermissions`) so the two
 * cannot disagree:
 *
 *   1. a code whose stored scope is INSURANCE_COMPANY — the portal's own; and
 *   2. the eight administration codes a company's administrator is born with («قرارات ٩ تشرين الأول» رقم ٣٣'s
 *      «يبني أدوارها ومستخدميها بنفسه»). They are OFFICE-scoped because a brokerage uses the same
 *      eight, and re-scoping them would take them from every office.
 *
 * ⛔ Nothing else. A new company capability is a new INSURANCE_COMPANY-scoped code, never a
 * broker's code added to this list.
 */
const ADMINISTRATION: ReadonlySet<string> = new Set(
  INSURANCE_COMPANY_ADMINISTRATOR_GRANTS,
);

export function isCodeOfAnInsuranceCompany(row: {
  code: string;
  scope: string;
}): boolean {
  return row.scope === 'INSURANCE_COMPANY' || ADMINISTRATION.has(row.code);
}

/** What an organization of its own needs, whoever it is: its roles, its users and its mailbox. */
const PROVIDER_ADMINISTRATION: ReadonlySet<string> = new Set([
  'user.manage',
  'role.read',
  'role.create',
  'role.update',
  'role.deactivate',
  'permission.read',
  'email.integration.read',
  'email.integration.manage',
]);

/**
 * The provider's own set, by the same rule: the codes that reach across offices, and the eight it
 * administers itself with (the ones `PLATFORM_OPERATOR` is seeded with). A brokerage's work is none of it — its matrix used to offer all of that
 * and hide the seven codes that are the provider's.
 */
export function isCodeOfTheProvider(row: {
  code: string;
  scope: string;
}): boolean {
  return row.scope === 'PLATFORM' || PROVIDER_ADMINISTRATION.has(row.code);
}
