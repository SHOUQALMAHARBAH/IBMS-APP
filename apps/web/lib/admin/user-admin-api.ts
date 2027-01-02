import { apiGet, apiPatch, apiPost } from '../auth/api-client';
import type { PersonInput } from '../supporting-operations/employee-api';

// Backlog A.2 — user provisioning and role assignment. `POST /auth/signup`
// creates an account with NO roles (and therefore no permissions); every real
// account is provisioned here, by an administrator, with the roles it needs.

/**
 * A role name is FREE TEXT chosen by the office, not one of a fixed eleven.
 *
 * This used to be a hard-coded union of the legacy catalogue, which meant the
 * provisioning screen could only ever offer those eleven — an office's own roles
 * would have been invisible here however they were granted. The list now comes
 * from `GET /rbac/roles`, and the alias is kept only so the call sites that
 * describe their intent with it keep reading clearly.
 */
export type RoleName = string;

/** One role as the catalogue returns it, with the display names an office edits.
 *  `GET /rbac/roles` needs `role.read`. */
export interface RoleCatalogueEntry {
  id: string;
  name: string;
  nameEn: string;
  nameAr: string;
  description: string | null;
  /**
   * The endpoint has always returned this and this type has always dropped it, which is why the
   * grant dropdown offered RETIRED roles. A retired role grants nothing — `findCodesForRoles`
   * filters on `role.status = 'ACTIVE'` — so granting one hands someone a row that does nothing.
   */
  status: 'ACTIVE' | 'INACTIVE';
}

export function listRoles(): Promise<RoleCatalogueEntry[]> {
  return apiGet<RoleCatalogueEntry[]>('/rbac/roles');
}

export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  isActive: boolean;
  mfaEnabled: boolean;
  languagePreference: string;
  lastLoginAt: string | null;
  accessValidFrom: string | null;
  accessValidUntil: string | null;
  createdAt: string;
  /** Id AND name. The id is what a revoke addresses; the name is what the table
   *  shows. Matching a displayed name back to an id in the browser is exactly
   *  the habit the id-addressed API removes. */
  roles: { id: string; name: RoleName }[];
  /** The HR record this account is linked to, when there is one. What lets the
   *  unified screen show one row per PERSON — and show which half of the pair a
   *  row is still missing. */
  employeeId: string | null;
}

/** Part II §4.2.2 — a Branch or a Department, as the provisioning form's two
 * org-structure dropdowns see them. */
export interface OrgUnit {
  id: string;
  /**
   * 🔴 NULLABLE since owner decision 151/3 (closure B item 12) — «العربي إجباري والإنجليزي
   * اختياري», so a unit may carry an Arabic name and no English one. Mirrors `OrgUnitView.name`
   * on the api; ⛔ this file is hand-copied over HTTP and nothing type-checks it against the api,
   * so a `string` here is how a screen comes to render `undefined` at a reader.
   */
  name: string | null;
  nameAr: string | null;
  /**
   * When this unit was retired, or null while it is live.
   *
   * REQUIRED on this interface rather than optional, even though both list reads default to
   * live-only: this file's interfaces are hand-copied over HTTP and nothing type-checks them against
   * the api, so an optional field is how a screen comes to render a retired unit as live.
   */
  retiredAt: string | null;
}

export interface ProvisionUserInput {
  /** Required for an account with NO person, and REFUSED when `employee` is present: with a person
   *  the display name is composed from the four name parts, and two spellings of one person leave
   *  nothing to say which is right. */
  fullName?: string;
  email: string;
  password: string;
  languagePreference?: 'AR' | 'EN';
  /** Part II §4.2.2 — REQUIRED, and three separate axes: Department is what
   * the person does, Branch is where they sit, Role is what the system lets
   * them do. The form must not present any two of them as one field. */
  departmentId?: string;
  branchId?: string;
  /** The HR record this account belongs to, when one exists. Link-only — an
   *  Employee is never created here, because it needs a national ID. Once
   *  linked, that record's four-part official name becomes the display name
   *  everywhere, and this free-text `fullName` stops being shown. */
  employeeId?: string;
  /** Role IDS. A name is unique only within an office and an office can edit it,
   *  so it is not an identity — see the API's `RoleAssignmentDto`. */
  roleIds: string[];
  /**
   * Create the person and the account in ONE request, in one transaction.
   *
   * The alternative was two calls from the browser, where the second can fail and leave a person who
   * half exists with nothing on screen to say which half. Requires `employee.create` in addition to
   * the `user.manage` this route is gated on — a Manager holds the first and not the second.
   */
  employee?: PersonInput;
  /** Recorded only; no authentication path reads it yet. */
  registrationType?: 'DEFAULT' | 'WINDOWS';
  /** Part 5.1 — the EXTERNAL_AUDITOR role's time-boxed access window. */
  accessValidFrom?: string;
  accessValidUntil?: string;
}

export function listUsers(
  page = 0,
): Promise<{ users: AdminUser[]; total: number }> {
  return apiGet(`/admin/users?page=${page}`);
}

export function provisionUser(input: ProvisionUserInput): Promise<AdminUser> {
  return apiPost('/admin/users', input);
}

export function listDepartments(): Promise<OrgUnit[]> {
  return apiGet('/admin/departments');
}

/**
 * `nameAr` is REQUIRED — owner decision, 2026-10-28. It was optional, and the consequence was a
 * unit with no Arabic name on an Arabic-first platform, rendering as its Latin name to a reader who
 * does not read it. The api refuses a body without it, so the type is what stops that arriving as a
 * 400 the screen has to explain.
 *
 * 🔴 AND `name` IS OPTIONAL since owner decision 151/3 (closure B item 12) — the two halves of
 * «العربي إجباري والإنجليزي اختياري» now read the way she wrote them, where both used to be
 * required.
 */
export function createDepartment(input: {
  /** 🔴 OPTIONAL since decision 151/3 — ⛔ OMIT it rather than sending `''`, which the api's
   *  `@Length(1, 100)` refuses with a 400 the screen would have to explain. */
  name?: string;
  nameAr: string;
}): Promise<OrgUnit> {
  return apiPost('/admin/departments', input);
}

export function listBranches(): Promise<OrgUnit[]> {
  return apiGet('/admin/branches');
}

/** `nameAr` is REQUIRED — see `createDepartment`. */
export function createBranch(input: {
  /** Optional since decision 151/3 — see `createDepartment`. */
  name?: string;
  nameAr: string;
}): Promise<OrgUnit> {
  return apiPost('/admin/branches', input);
}

export function grantRole(
  userId: string,
  roleId: string,
): Promise<{ userId: string; roles: RoleName[] }> {
  return apiPost(`/admin/users/${encodeURIComponent(userId)}/roles`, {
    roleId,
  });
}

/** A POST, not a DELETE — the grant row is never deleted, only stamped
 * `revokedAt`, so the audit record of when access was withdrawn survives. */
export function revokeRole(
  userId: string,
  roleId: string,
): Promise<{ userId: string; roles: RoleName[] }> {
  return apiPost(`/admin/users/${encodeURIComponent(userId)}/roles/revoke`, {
    roleId,
  });
}

export function setUserActive(
  userId: string,
  isActive: boolean,
): Promise<{ userId: string; isActive: boolean }> {
  return apiPost(
    `/admin/users/${encodeURIComponent(userId)}/${isActive ? 'activate' : 'deactivate'}`,
  );
}

/**
 * 🔴 CLEAR THIS PERSON'S PAIRED AUTHENTICATOR — WALK FINDING S7.
 *
 * *«ولا «إعادة ضبط المصادقة» … فمن فقد تطبيقه لا طريق له»*. Until this landed, the only repair was
 * a command-line script that reaches seeded accounts only.
 *
 * ⛔ `user.mfa.reset`, A SEPARATE CODE FROM `user.manage` — whoever may provision an account is not
 * thereby able to take a second factor off one. And it is held by NO role on the day it ships: the
 * owner's answer is *«كل مكتب يقرّر (القاعدة ١٣١). أخضر، بلا دور.»*
 *
 * ⚠️ THE REASON IS REQUIRED BY THE SERVER, at ten characters after trimming — decision 188 ruling
 * 1's floor, reused rather than re-argued. The screen asks for it rather than letting the submit
 * fail: a refusal the reader could have been spared is one this product tries not to show.
 */
export function resetSecondFactor(
  userId: string,
  reason: string,
): Promise<{
  userId: string;
  credentialsRemoved: number;
  sessionsEnded: number;
}> {
  return apiPost(`/admin/users/${encodeURIComponent(userId)}/mfa/reset`, {
    reason,
  });
}

/**
 * Rename and retire, the other half of the four-action scheme.
 *
 * `.update` and `.deactivate` are separate codes from `.create`, so a role can be given one without
 * the others — which is the whole reason these are four codes rather than one `.manage`.
 */
export function renameDepartment(
  id: string,
  input: { name?: string; nameAr?: string },
): Promise<OrgUnit> {
  return apiPatch(`/admin/departments/${encodeURIComponent(id)}`, input);
}

export function renameBranch(
  id: string,
  input: { name?: string; nameAr?: string },
): Promise<OrgUnit> {
  return apiPatch(`/admin/branches/${encodeURIComponent(id)}`, input);
}

/** Retires the unit. Existing assignments keep pointing at it; it stops being offered. */
export function deactivateDepartment(id: string): Promise<OrgUnit> {
  return apiPost(`/admin/departments/${encodeURIComponent(id)}/deactivate`, {});
}

export function deactivateBranch(id: string): Promise<OrgUnit> {
  return apiPost(`/admin/branches/${encodeURIComponent(id)}/deactivate`, {});
}

/**
 * Brings a retired unit back, on the same permission as retiring it.
 *
 * ## 🔴 CORRECTED IN MESSAGE 79 — THE CONTROL EXISTS NOW, AND THE PARAGRAPH BELOW IS KEPT
 *
 * The heading that stood here read **«THESE TWO HELPERS HAVE NO CALLER YET, AND THAT IS A DECLARED
 * STATE RATHER THAN AN OVERSIGHT»**, and every clause of it was true when written. It is kept below
 * because it is the record of WHY these two were written before the button, and because its last
 * line is an instruction that still binds whoever next reads a dead-helper report.
 *
 * What has changed: `/settings/org-units` grew the control, and the four helpers — these two and
 * the two `…IncludingRetired` reads beside them — are all called from it. ⟶ The two route budgets
 * fell with it, in the commit that earned the fall: **9 → 7** by path and **17 → 15** by verb, both
 * gated in both directions, so neither figure could move in silence.
 *
 * ## THE ORIGINAL PARAGRAPH, UNCHANGED
 *
 * The reactivate control is the design batch's — a screen gets opened once — so what exists here
 * today is the api, this client, and no button. Written down because it is the one arrangement that
 * keeps both halves honest, and because the alternative was worse in both directions:
 *
 *   - WITHOUT these helpers, `unreachable-routes.py` counts the two routes as addressed by nothing
 *     and FAILS (measured: 13 -> 15 by path, 7 -> 8 by controller). Its message is the right rule —
 *     *a route nothing calls is a capability nobody can exercise* — and raising the budget to get
 *     past it is forbidden.
 *   - WITH them, both route budgets stay at 13 and 7, and the gap moves to
 *     `dead-client-helpers.py`, which exists precisely to report it. That is not hiding the gap; it
 *     is putting it in the instrument built for it, which is what `CLAUDE.md` records for decision
 *     47's `getSecurityConfig()`: the route was counted reached by the helper, and the SCREEN is
 *     what later closed the dead-helper row.
 *
 * MEASURED, AND MY OWN PREDICTION WAS WRONG: that report goes **17 -> 21**, not 17 -> 19. I wrote
 * the smaller figure from the two reactivate helpers and forgot the two reads beside them — four
 * helpers, four rows (337 -> 341 route-addressing helpers in total). Corrected from the script's own
 * output rather than from the intention.
 *
 * So: when the design batch adds the control, all four stop being dead and that report drops back to
 * 17. **Do not delete them to quieten `dead-client-helpers.py`** — that re-breaks the route gate.
 *
 * ⚠️ AND THAT LAST PREDICTION WAS RIGHT: the report reads 17 again with the control in place.
 */
export function reactivateDepartment(id: string): Promise<OrgUnit> {
  return apiPost(`/admin/departments/${encodeURIComponent(id)}/reactivate`, {});
}

export function reactivateBranch(id: string): Promise<OrgUnit> {
  return apiPost(`/admin/branches/${encodeURIComponent(id)}/reactivate`, {});
}

/**
 * The administrative reads, asked for the retired units too.
 *
 * Separate functions rather than an optional argument on `listDepartments`/`listBranches`: those two
 * are called by the provisioning form and by `/settings/users`, where a retired unit must never be
 * offered, and an optional flag on the shared helper is how one of those call sites eventually
 * passes it. The server defaults to live-only for the same reason.
 */
export function listDepartmentsIncludingRetired(): Promise<OrgUnit[]> {
  return apiGet('/admin/departments?includeRetired=true');
}

export function listBranchesIncludingRetired(): Promise<OrgUnit[]> {
  return apiGet('/admin/branches?includeRetired=true');
}
