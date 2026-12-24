import {
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
} from '../auth/api-client';

/**
 * Office-scoped custom RBAC, PHASE 3 — the Role screen's client.
 *
 * Separate from `user-admin-api.ts` on purpose. That file provisions PEOPLE and
 * needs a role catalogue only to fill a dropdown, which is why its
 * `RoleCatalogueEntry` is deliberately the five display fields and nothing else.
 * This file is about the roles themselves: their status, their protection flag,
 * their security attributes, their grants, and who holds them.
 *
 * Two permissions, and the names matter. `role.read` reads the catalogue;
 * the write codes change it. They were one badly-named code until the Phase 3 prep
 * step split them, precisely so this screen could offer a read-only view to a
 * caller who may look but not edit.
 */

/** A role as the admin catalogue returns it — every role the office has,
 *  RETIRED ONES INCLUDED. A screen that hid retired roles would leave an office
 *  unable to reactivate one, which is the only way back. */
export interface RoleAdminEntry {
  id: string;
  /** The stable machine name. An office can rename the display names freely; this
   *  is what grants and audit rows are written against. */
  name: string;
  nameEn: string;
  nameAr: string;
  description: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  /** A role the PLATFORM defines. GRANTS NOTHING — it makes this screen refuse to
   *  rename, retire or re-grant the row, and is read nowhere else. */
  isSystem: boolean;
  requiresMfaAlways: boolean;
  requiresHardwareToken: boolean;
  /** Live grants only. What makes retiring a role an informed decision rather
   *  than a guess. */
  holderCount: number;
  permissionCount: number;
  /**
   * MODULE 0 ITEM (h) — the insurance-line scope. `null` is UNRESTRICTED, never "scoped to
   * nothing": every role that existed before item (h) carries none.
   *
   * ⚠️ HAND-COPIED OVER AN HTTP RESPONSE, AND TYPESCRIPT CANNOT CHECK IT — the drift class that
   * broke the customer-import result panel. When `RoleAdminView` changes in apps/api, this changes
   * in the same commit, and `role-scope.e2e-spec.ts` asserts the fields on the response body.
   */
  insuranceLineCategory: 'GENERAL' | 'LIFE' | null;
  scopeBranchCount: number;
}

export interface RoleWithGrants extends RoleAdminEntry {
  permissionCodes: string[];
  /** Module 0 item (h) — the branch ids already in scope, so the matrix can pre-tick them.
   *  On the DETAIL read only; the list carries `scopeBranchCount`. */
  scopeLineIds: string[];
  scopeOfficeLineIds: string[];
}

/** One code from the global catalogue. The catalogue describes the software, not
 *  any office's configuration, so it carries no organization and every office
 *  sees all of it. */
export interface PermissionCatalogueEntry {
  code: string;
  module: string;
  description: string;
  /**
   * MODULE 0 ITEM (j)'s GAP CLOSURE — how far this code's effect reaches.
   *
   * Optional because ~80 spec files build a catalogue entry and a required field would fail every
   * one of them over a value none of them are about. Absent is read as OFFICE, which is the
   * non-widening reading: a caller that does not know must not treat a code as platform-wide.
   */
  scope?: 'OFFICE' | 'PLATFORM' | 'INSURANCE_COMPANY';
  /**
   * 🔴 OWNER DECISION 131 — «جديدة»: this office has not decided on this code yet.
   *
   * PER OFFICE and computed by the api, never stored on the catalogue row: it arrived after this
   * office was created, no role here holds it, and nobody here has ruled on it. The same row is
   * marked for one office and not for another, which is the decision — «احنا ما النا دخل».
   *
   * Optional for the same reason `scope` is: ~80 spec files build a catalogue entry and a
   * required field would fail every one of them over a value none of them are about. Absent
   * reads as NOT new, which is the non-noisy direction.
   */
  isNew?: boolean;
}

export function listRolesForAdmin(): Promise<RoleAdminEntry[]> {
  return apiGet<RoleAdminEntry[]>('/rbac/roles');
}

export function getRoleWithGrants(roleId: string): Promise<RoleWithGrants> {
  return apiGet<RoleWithGrants>(`/rbac/roles/${encodeURIComponent(roleId)}`);
}

export function listPermissionCatalogue(): Promise<PermissionCatalogueEntry[]> {
  return apiGet<PermissionCatalogueEntry[]>('/rbac/permissions');
}

/**
 * OWNER DECISION 131's second way of deciding, given its control by OWNER DECISION 134.
 *
 * «يعطيها لدور، أو يقرّر فيها» — the office decides either by granting the code to a role, or by
 * ruling on it without granting. The first half needs no call: the grant is the matrix checkbox.
 * This is the second, and it clears the «جديدة» mark in THIS office and nowhere else.
 *
 * Gated server-side on `role.update` — the same code that gates saving the matrix, deliberately
 * not one of its own, so an office cannot be configured where somebody may grant a code but not
 * decline it.
 */
export function dismissNewPermissionMark(
  code: string,
): Promise<{ code: string; dismissed: boolean }> {
  return apiPost<{ code: string; dismissed: boolean }>(
    `/rbac/permissions/${encodeURIComponent(code)}/dismiss`,
  );
}

export interface CreateRoleInput {
  name: string;
  nameEn: string;
  nameAr: string;
  description?: string;
  permissionCodes?: string[];
}

export function createRole(input: CreateRoleInput): Promise<RoleAdminEntry> {
  return apiPost('/rbac/roles', input);
}

/**
 * Delete a role. 204, nothing returned.
 *
 * Soft by mechanism and immediate by behaviour: the API removes the grants, revokes every live
 * assignment, and stamps the row deleted — the history of who held it survives because
 * `UserRoleAssignment.roleId` is ON DELETE RESTRICT and that history is the point.
 */
export function deleteRole(roleId: string): Promise<void> {
  return apiDelete(`/rbac/roles/${encodeURIComponent(roleId)}`);
}

export function updateRole(
  roleId: string,
  input: { nameEn?: string; nameAr?: string; description?: string },
): Promise<RoleAdminEntry> {
  return apiPatch(`/rbac/roles/${encodeURIComponent(roleId)}`, input);
}

/** The whole grant set at once, never one code per request: a partial save would
 *  leave a role half-built, and the matrix submits the state it believes. */
export function setRolePermissions(
  roleId: string,
  permissionCodes: string[],
): Promise<unknown> {
  return apiPut(`/rbac/roles/${encodeURIComponent(roleId)}/permissions`, {
    permissionCodes,
  });
}

/**
 * The two Part II §4.4 / Part 10.1 security attributes, behind a FRESH step-up
 * challenge — the endpoint carries `@RequireStepUp()` and is its first consumer
 * anywhere.
 *
 * Both default to the strict value, so relaxing one WEAKENS a control. A control
 * an administrator can weaken from a screen with no re-authentication is weaker
 * than it looks, which is why this is the one Role operation that re-prompts.
 */
export function setRoleSecurityAttributes(
  roleId: string,
  input: { requiresMfaAlways: boolean; requiresHardwareToken: boolean },
): Promise<RoleAdminEntry> {
  return apiPatch(
    `/rbac/roles/${encodeURIComponent(roleId)}/security-attributes`,
    input,
  );
}

/** A POST, not a DELETE — there is no delete. `Role.status` is the only removal
 *  there is, because the grant rows pointing at a role ARE the record of who held
 *  what and when. */
/**
 * Module 0 item (h). `insuranceLineCategory: null` makes the role UNRESTRICTED; omitting it leaves
 * the scope alone — so the screen's "every insurance type" option must send an explicit null.
 *
 * The branch lists are REPLACED wholesale, not patched: a role's scope is a setting an
 * administrator tunes on a matrix, so "these four, not those two" is one act with one audit row.
 */
export function setRoleScope(
  roleId: string,
  body: {
    insuranceLineCategory?: 'GENERAL' | 'LIFE' | null;
    insuranceLineIds?: string[];
    officeInsuranceLineIds?: string[];
  },
): Promise<RoleWithGrants> {
  return apiPatch<RoleWithGrants>(`/rbac/roles/${roleId}/scope`, body);
}

export function setRoleStatus(
  roleId: string,
  status: 'ACTIVE' | 'INACTIVE',
): Promise<RoleAdminEntry> {
  return apiPost(
    `/rbac/roles/${encodeURIComponent(roleId)}/${status === 'ACTIVE' ? 'reactivate' : 'retire'}`,
  );
}

/**
 * Part 5.1 / `checker-roles.config.ts` — the one pair in the whole catalogue
 * where BOTH halves of a maker/checker split are permissions, so both can be
 * checked on the same role from this screen.
 *
 * It WARNS and saves anyway, which was an explicit decision. A small office may
 * legitimately want one role for both, and `assertDifferentActors` still refuses
 * a co-sign by whoever recorded the classification — instance-level independence
 * holds however the roles are arranged. The warning exists because role-level
 * independence becomes a configuration choice in this phase, and a configuration
 * choice nobody was told about is not a choice.
 *
 * The other twelve checker codes pair a permission against an ordinary business
 * action, so there is no second checkbox to warn about; the segregation signal on
 * role ASSIGNMENT covers all thirteen and stays the primary detective control.
 */
export const SEGREGATION_WARNING_PAIR = [
  'incident.classify',
  'incident.classification.co-sign',
] as const;

export function violatesSegregationPair(
  selected: ReadonlySet<string>,
): boolean {
  return SEGREGATION_WARNING_PAIR.every((code) => selected.has(code));
}

/**
 * One operation that needs two people, and whether this office has them.
 *
 * `NOBODY` means the operation cannot be completed at all today; `SINGLE_HOLDER` means it can only be
 * completed when that one person is not also the one who raised it. The API deliberately does not claim
 * "and therefore you are fine" — whether a specific record can be checked depends on who raised it.
 */
export interface DutySegregationReadiness {
  entityType: string;
  pairLabel: string;
  constraint: string | null;
  checkerPermission: string;
  /** 🔴 OWNER DECISION 163 RULING 4 — the two `NeedsAssessment` pairs name one permission, and
   *  this is what they differ by. ⛔ Never `pairLabel`, which is prose. */
  checkerField: string;
  holderCount: number;
  status: 'NOBODY' | 'SINGLE_HOLDER' | 'READY';
}

export function listDutySegregationReadiness(): Promise<
  DutySegregationReadiness[]
> {
  return apiGet<DutySegregationReadiness[]>('/rbac/duty-segregation-readiness');
}
