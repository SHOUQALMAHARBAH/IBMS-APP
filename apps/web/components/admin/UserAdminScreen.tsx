'use client';

import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../lib/auth/auth-context';
import {
  grantRole,
  listBranches,
  listDepartments,
  listRoles,
  listUsers,
  provisionUser,
  revokeRole,
  setUserActive,
  type AdminUser,
  type OrgUnit,
  type RoleCatalogueEntry,
} from '../../lib/admin/user-admin-api';
import { ApiError } from '../../lib/auth/api-client';
import Link from 'next/link';
import { errorStyle } from '../auth/auth-form.styles';
import {
  Card,
  ConfirmButton,
  ErrorState,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../ui';
import { Button, Field, Select, SidePanel } from '../ui';
import {
  managePanelActionsStyle,
  managePanelBodyStyle,
  managePanelSubtitleStyle,
} from './admin.styles';
import { useLanguage } from '../../lib/i18n/language-context';
import { hasPermission } from '../../lib/auth/permissions';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import {
  loadIndependently,
  namedFailures,
} from '../../lib/load-independently';
import { actionErrorText } from '../../lib/i18n/action-error';
import { orgUnitDisplayName } from '../../lib/i18n/names';

/** The keys `ENUM_LABEL.RoleName` actually has — the eleven seeded names. A role
 *  an office defines is deliberately NOT one of these. */
type LegacyRoleName = keyof typeof ENUM_LABEL.RoleName;

const noRolesBadgeStyle: CSSProperties = {
  display: 'inline-block',
  padding: '0.1rem 0.4rem',
  borderRadius: '0.25rem',
  border: '1px solid var(--border-default)',
  fontSize: '0.8rem',
  fontWeight: 600,
};
const linkStateStyle: CSSProperties = {
  display: 'block',
  fontSize: '0.8rem',
  color: 'var(--ink-secondary)',
};

/**
 * Backlog A.2 — the provisioning surface `user.manage` was seeded for. Without
 * it a freshly-seeded deployment has the full 11-role catalogue, the full
 * permission grid, and no way to give anyone a role.
 */
/*
 * ONE OF THE THREE PANELS OF `/settings/roles` — owner message 70 §5: «merge users + roles +
 * duty segregation on ONE page».
 *
 * ⚠️ IT MOVED HERE UNCHANGED, AND THAT IS THE POINT. This was a page of its own; what the merge
 * changed is that it no longer draws its own `<main>` or its own `PageHeader` — the merged screen
 * draws one of each, and this panel's old title is now its TAB LABEL, which is the nav's own word
 * for it. ⛔ Nothing about what it DOES moved: the same reads, the same permission checks and the
 * same refusals, which is what `AccessAdministration` relies on to gate per tab.
 *
 * ⚠️ AND ITS INTRO PARAGRAPH STAYED. A tab strip over the three subjects already names them, so a
 * second heading inside the panel would be decision 153 ruling 1's two copies — but the intro says
 * something the label does not, and that is exactly the test `Card`'s own rule applies.
 */
export function UserAdminScreen({
  creating = false,
  onCloseCreate,
}: {
  /*
   * 🔴 THE CREATE CONTROL LIVES IN THE PAGE HEADER — owner decision 199 ruling 2, item 8: «Users
   * tab: opens on the TABLE. «+ مستخدم جديد» opens the form in a panel.»
   *
   * `docs/message-72-shots/baseline-settings-users.png` is what shipped: six create fields filling
   * the viewport and the table's skeletons below the fold, so an administrator opening the screen
   * to look somebody up met the form for hiring somebody.
   *
   * ⚠️ THE FLAG COMES FROM `AccessAdministration` rather than living here, because
   * `SettingsPage.createAction` renders in the shared head and the head belongs to the page that
   * knows which TAB is open — the `/operational-pi-risk` shape, where one control's label follows
   * the open tab. ⛔ Not a second button above the table, which is two create affordances on one
   * screen.
   */
  creating?: boolean;
  onCloseCreate?: () => void;
}) {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();
  const isArabic = language === 'AR';
  const isAdmin = hasPermission(user, 'user.manage');
  const canReadRoles = hasPermission(user, 'role.read');

  /**
   * How a role is named on screen.
   *
   * The eleven seeded roles keep their translated labels — those are real Arabic
   * copy the office did not write. A role an office DEFINES has no translation
   * key and never will, so it falls back to the bilingual display names stored on
   * the role itself, and finally to the machine name. That ordering is what lets
   * a custom role appear here without making the legacy eleven suddenly render in
   * English only.
   *
   * Declared inside the component so it closes over `t` and `isArabic` rather
   * than taking them as parameters: `t` is typed to a union of every translation
   * key, which no honest parameter type can restate.
   */
  const roleLabel = (entry: RoleCatalogueEntry): string => {
    const key = ENUM_LABEL.RoleName[entry.name as LegacyRoleName];
    if (key) return t(key);
    return (isArabic ? entry.nameAr : entry.nameEn) || entry.name;
  };

  /** A role a user holds, matched by ID when the catalogue is readable
   *  (`GET /rbac/roles` needs `role.read`) and falling back to the name the API
   *  returned alongside it when it is not. Matched on the id rather than the
   *  name so a rename between the two requests cannot mislabel a row. */
  const roleLabelForHeld = (held: { id: string; name: string }): string => {
    const entry = roleCatalogue.find((e) => e.id === held.id);
    if (entry) return roleLabel(entry);
    const key = ENUM_LABEL.RoleName[held.name as LegacyRoleName];
    return key ? t(key) : held.name;
  };

  const [rows, setRows] = useState<AdminUser[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // Role IDS, not names — what the API now addresses.
  const [roleIds, setRoleIds] = useState<string[]>([]);
  /**
   * The role chosen to grant, PER USER.
   *
   * It was one shared value rendered inside every row's `<select>`: picking a role in one row
   * changed what every other row displayed. The grant itself always went to the right user, so the
   * screen was the only thing lying — which is the hardest kind of bug to trust a screenshot about.
   */
  const [grantChoice, setGrantChoice] = useState<Record<string, string>>({});
  /* Which row's panel is open. ⛔ The ID, not the row: see `managed` below. */
  const [managing, setManaging] = useState<string | null>(null);
  // The office's OWN catalogue, fetched rather than hard-coded — a custom role
  // has to be offerable here or Phase 3 could create one this screen cannot
  // grant.
  const [roleCatalogue, setRoleCatalogue] = useState<RoleCatalogueEntry[]>([]);

  /**
   * The roles a grant may actually use: ACTIVE only.
   *
   * A retired role grants nothing — permission resolution filters on `role.status = 'ACTIVE'` — so
   * an administrator who granted one would hand a person a row that reads as access and confers
   * none. Retired roles remain visible where someone ALREADY holds one, with a marker and a revoke
   * control, because hiding a live assignment would be the screen lying in the other direction.
   */
  const grantableRoles = roleCatalogue.filter((r) => r.status === 'ACTIVE');
  // Part II §4.2.2 — Department and Branch are required, and are deliberately
  // rendered as their own labelled dropdowns rather than folded in with Roles.
  const [departments, setDepartments] = useState<OrgUnit[]>([]);
  const [branches, setBranches] = useState<OrgUnit[]>([]);
  /**
   * THE BUTTON WAS PERMANENTLY GREY AND NOTHING SAID WHY.
   *
   * `disabled` has always required a department AND a branch, while the only helper line under it
   * talks about ROLES — so when either list is empty the two selects offer nothing but «اختر»,
   * the button never enables, and the real blocker is never named. `/settings/org-units` records
   * where that ends up: *"offered two empty dropdowns … the API answered 400 — which reached the
   * owner as 'the create button is broken'."* The cause was fixed there; the explanation was not.
   *
   * Same flag, same sentence and same `data-account-blocked` hook as `/employees`, which already
   * solved this for the account it creates. Nothing new is written: `empAccountNeedsOrgUnits` and
   * `empOrgUnitsLink` are reused verbatim in both languages, and the sentence is screen-agnostic
   * ("A login needs a department and a branch…") so one answer serves both screens.
   */
  const orgUnitsReady = departments.length > 0 && branches.length > 0;
  /* ITEM 8 — its OWN state, deliberately not `loadError`. That one hides the user list below
   * (`: loadError ? null :`), and a refused DEPARTMENTS list must not take the user list with
   * it: provisioning is the screen's purpose and the pickers serve one form on it. */
  const [listsMissing, setListsMissing] = useState<string | null>(null);
  const [departmentId, setDepartmentId] = useState('');
  const [branchId, setBranchId] = useState('');

  const load = useCallback(async () => {
    try {
      const result = await listUsers();
      setRows(result.users);
      setTotal(result.total);
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'usrRefusalAct', 'user.manage')
          : actionErrorText(err, t, 'usrCouldNotLoadUsersTry'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  useEffect(() => {
    if (!user || !isAdmin) return;
    void (async () => {
      /*
       * ITEM 8 — THIS LOADER'S OLD `catch` SET NOTHING, and its comment said an empty dropdown is
       * "self-explanatory". It is not: the owner met eight of them on
       * `/provider-register-office` and concluded the screen was broken. It was also the worst of
       * the nine, because `Promise.all` discarded the two lists that HAD arrived and then said
       * nothing at all — so a 403 on roles alone emptied departments and branches as well, with no
       * sentence anywhere on the screen.
       *
       * `loadIndependently` keeps what resolved and NAMES what did not. The second half is the one
       * that matters: a person can act on "the roles list did not load" and cannot act on a blank
       * select.
       */
      const { values, failures } = await loadIndependently([
        {
          key: 'departments',
          label: t('commonListDepartments'),
          load: listDepartments,
        },
        {
          key: 'branches',
          label: t('commonListBranches'),
          load: listBranches,
        },
        // GET /rbac/roles needs `role.read`, which a holder of `user.manage`
        // does not necessarily have. A caller without it is not a failure — there is nothing to
        // report, so the entry is absent rather than named as a list that did not load.
        ...(canReadRoles
          ? [{ key: 'roles', label: t('commonListRoles'), load: listRoles }]
          : []),
      ]);
      if (values.departments) setDepartments(values.departments as OrgUnit[]);
      if (values.branches) setBranches(values.branches as OrgUnit[]);
      if (values.roles)
        setRoleCatalogue(values.roles as RoleCatalogueEntry[]);
      // The grant dropdown's default is whatever the office actually has.
      // No shared default any more: each row falls back to the first ACTIVE role at render time,
      // so one row's choice cannot become another row's displayed value.
      setListsMissing(
        failures.length === 0
          ? null
          : `${t('commonListsMissing')} ${namedFailures(failures)}`,
      );
    })();
  }, [user, isAdmin, canReadRoles, t]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'usrThatActionFailedTryAgain'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    await run(async () => {
      await provisionUser({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        departmentId,
        branchId,
        roleIds,
        // No employeeId: this form is for an account with no person behind it. Linking one happens on
        // that person's own page, where the person is already on screen.
      });
      setFullName('');
      setEmail('');
      setPassword('');
      setRoleIds([]);
      setDepartmentId('');
      setBranchId('');
    });
  }

  function toggleRole(roleId: string) {
    setRoleIds((current) =>
      current.includes(roleId)
        ? current.filter((id) => id !== roleId)
        : [...current, roleId],
    );
  }

  if (isLoading || !user) return null;

  /*
   * ⚠️ RESOLVED FROM `rows` ON EVERY RENDER rather than stored when the panel opened. A grant
   * or a disable re-reads the list, and a snapshot would leave the panel showing the state the
   * reader has just changed away from. It also closes itself when the row goes.
   */
  const managed = managing ? rows?.find((r) => r.id === managing) : undefined;

  return (
    <>

      {isAdmin && creating ? (
        <SidePanel
          open
          onClose={() => onCloseCreate?.()}
          heading={t('usrProvisionUser')}
          closeLabel={t('commonClose')}
          testId="user-create-panel"
        >
        <form
          onSubmit={submit}
          style={{
            display: 'grid',
            gap: 'var(--space-2)',
          }}
        >
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {t('usrFullName')}
            <input
              aria-label={t('usrFullName')}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {t('usrEmail')}
            <input
              aria-label={t('usrEmail')}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {t('usrPasswordMin12CharsWith')}
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={12}
              required
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {t('usrDepartment')}
            <select
              aria-label={t('usrDepartment')}
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              required
            >
              <option value="">{t('usrSelect')}</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {orgUnitDisplayName(d, language) ?? t('commonNameNotResolved')}
                </option>
              ))}
            </select>
          </label>
          {/*
            THE EMPLOYEE PICKER IS GONE, DELIBERATELY.

            It listed existing HR records so a new account could name one — and the person being
            registered was, by definition, never in it. That is what made "record the person, then
            create their account" two screens in a fixed order, and it reached the owner as a broken
            button.

            Both of its cases moved to where the person is:
              - a NEW person who needs a login: one form on /employees, one Save, one transaction;
              - a person recorded EARLIER who now needs one: their own page, /employees/[id].

            What is left here is the account with NO person behind it — the external auditor — which is
            the only case this screen was ever the right place for.
          */}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {t('usrBranch')}
            <select
              aria-label={t('usrBranch')}
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              required
            >
              <option value="">{t('usrSelect2')}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {orgUnitDisplayName(b, language) ?? t('commonNameNotResolved')}
                </option>
              ))}
            </select>
          </label>
          <fieldset style={{ border: '1px solid var(--border-subtle)', padding: '0.5rem' }}>
            <legend>{t('usrRoles')}</legend>
            {/* ACTIVE only here too: provisioning a new account with a retired role would create a
                person whose access is empty on their first sign-in. */}
            {grantableRoles.map((entry) => (
              <label
                key={entry.id}
                style={{
                  display: 'block',
                  fontWeight: 400,
                  fontSize: '0.9rem',
                }}
              >
                <input
                  type="checkbox"
                  checked={roleIds.includes(entry.id)}
                  onChange={() => toggleRole(entry.id)}
                />{' '}
                {roleLabel(entry)}
              </label>
            ))}
          </fieldset>
          {orgUnitsReady ? null : (
            // Not a silent disable: the refusal names the way forward and links to it — the
            // /employees treatment, copied rather than reinvented.
            <p role="alert" style={errorStyle} data-account-blocked>
              {t('empAccountNeedsOrgUnits')}{' '}
              <Link href="/settings/org-units">{t('empOrgUnitsLink')}</Link>
            </p>
          )}
          <button
            type="submit"
            disabled={busy || roleIds.length === 0 || !departmentId || !branchId}
            style={{ marginTop: '0.3rem' }}
          >
            {busy
              ? t('usrSaving')
              : t('usrProvisionUser')}
          </button>
          {roleIds.length === 0 ? (
            <p style={{ color: 'var(--ink-secondary)', fontSize: '0.85rem' }}>
              {t('usrPickAtLeastOneRole')}
            </p>
          ) : null}
        </form>
        </SidePanel>
      ) : null}

      {actionError ? (
        <ErrorState title={actionError} />
      ) : null}
      {listsMissing ? (
        <p role="status" data-lists-missing style={{ color: 'var(--ink-muted)' }}>
          {listsMissing}
        </p>
      ) : null}
      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {rows ? (
        rows.length === 0 ? (
          <p style={{ color: 'var(--ink-secondary)' }}>
            {t('usrNoUsers')}
          </p>
        ) : (
          <>
            <p style={{ color: 'var(--ink-secondary)' }}>
              {isArabic
                ? `${rows.length} من ${total}`
                : `${rows.length} of ${total}`}
            </p>
            <Card padded={false}>
            <Table>
                <thead>
                  <tr>
                    <Th>{t('usrName')}</Th>
                    <Th>{t('usrEmail2')}</Th>
                    <Th>{t('usrHrRecordColumn')}</Th>
                    <Th>{t('usrRoles2')}</Th>
                    <Th>{t('usrActive')}</Th>
                    <Th>{t('usrAction')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((u) => (
                    <Tr key={u.id}>
                      <Td>{u.fullName}</Td>
                      <Td>{u.email}</Td>
                      {/* The link is the organising idea, not a field on a form:
                          `User.employeeId` is unique, and once linked the HR
                          record's four-part official name becomes the display
                          name everywhere. An account with no HR record is a real
                          and visible state — somebody still owes this person an
                          employee record. */}
                      <Td data-hr-link={u.employeeId ? 'linked' : 'none'}>
                        {u.employeeId ? (
                          <a href={`/employees/${u.employeeId}`}>
                            {t('usrHrRecordOpen')}
                          </a>
                        ) : (
                          <span style={linkStateStyle}>
                            {t('usrHrRecordNone')}
                          </span>
                        )}
                      </Td>
                      <Td>
                        {u.roles.length === 0 ? (
                          /* A badge, not the word "None". An account with no
                             roles can sign in and reach NOTHING, which reads as a
                             broken system rather than an unfinished setup — and
                             after Phase 3 it is a common state, because a new
                             office starts with one role and `POST /auth/signup`
                             has always created accounts with zero. */
                          <span style={noRolesBadgeStyle} data-no-roles="">
                            {t('usrNoRolesBadge')}
                          </span>
                        ) : (
                          u.roles.map((held) => (
                            <span
                              key={held.id}
                              style={{ display: 'block', fontSize: '0.85rem' }}
                            >
                              {roleLabelForHeld(held)}
                              {isAdmin ? (
                                /* OWNER MESSAGE 65 §2 — taking a role off somebody changes
                                   what they can do on their next request, and the grid gives no
                                   way back except granting it again. */
                                <ConfirmButton
                                  variant="secondary"
                                  size="sm"
                                  disabled={busy}
                                  onConfirm={() => run(() => revokeRole(u.id, held.id))}
                                  triggerLabel={t('usrRevoke')}
                                  confirmLabel={t('usrRevoke')}
                                  cancelLabel={t('commonCancel')}
                                  heading={t('commonConfirmHeading')}
                                  body={roleLabelForHeld(held)}
                                  irreversibleNote={t('commonIrreversible')}
                                  testId="user-role-revoke"
                                />
                              ) : null}
                            </span>
                          ))
                        )}
                      </Td>
                      <Td>
                        {u.isActive
                          ? t('usrYes')
                          : t('usrNo')}
                      </Td>
                      <Td>
                        {/*
                          * 🔴 ONE «إدارة» ACTION — owner decision 199 ruling 2, item 8: «one
                          * «إدارة» action that opens the row's panel (grant, revoke, disable live
                          * there). Today each row is three lines tall with a select and two
                          * buttons.»
                          *
                          * That was literal: a `<select>` of every grantable role, a grant button,
                          * a disable button, and a revoke chip per role already held — four
                          * controls in one cell, which wrapped to three lines and made a table of
                          * twenty accounts a page of its own.
                          *
                          * ⛔ The acts are NOT removed, they MOVED. Grant, revoke and
                          * enable/disable all live in the row's panel, where each has room for its
                          * own label instead of being a bare word in a crowded cell.
                          */}
                        {isAdmin ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setManaging(u.id)}
                            data-manage-user={u.id}
                          >
                            {t('usrManageRow')}
                          </Button>
                        ) : null}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          </>
        )
      ) : loadError ? null : (
        <SkeletonList rows={4} label={t('usrLoading')} />
      )}

      {/*
        🔴 THE ROW'S OWN PANEL — owner decision 199 ruling 2, item 8. Everything the action cell
        used to hold, with room for each act to carry its own label.

        ⚠️ IT READS THE ROW FROM `rows` RATHER THAN HOLDING A COPY, so a grant or a revoke that
        re-reads the list is reflected here immediately — a snapshot taken when the panel opened
        would show the reader the state they just changed away from.

        ⛔ And it closes when the row goes: `managed` resolves to `undefined` if the account is no
        longer in the list, and the panel is not rendered. A panel addressing a row that is gone is
        a form posting to an id nobody can see.
      */}
      {managed ? (
        <SidePanel
          open
          onClose={() => setManaging(null)}
          heading={managed.fullName}
          closeLabel={t('commonClose')}
          testId="user-manage-panel"
        >
          <div style={managePanelBodyStyle}>
            <div>
              <p style={managePanelSubtitleStyle}>
                {managed.email}
              </p>
            </div>

            <Field label={t('usrRoleToGrant')} name="roleToGrant">
              {(fieldProps) => (
                <Select
                  {...fieldProps}
                  data-grant-select={managed.id}
                  value={grantChoice[managed.id] ?? grantableRoles[0]?.id ?? ''}
                  onChange={(e) =>
                    setGrantChoice((current) => ({
                      ...current,
                      [managed.id]: e.target.value,
                    }))
                  }
                >
                  {/* ACTIVE only. A retired role grants nothing, so offering it here produces an
                      assignment that looks like access and is not. */}
                  {grantableRoles.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {roleLabel(entry)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            <div style={managePanelActionsStyle}>
              <Button
                disabled={busy}
                onClick={() =>
                  void run(() =>
                    grantRole(
                      managed.id,
                      grantChoice[managed.id] ?? grantableRoles[0]?.id ?? '',
                    ),
                  )
                }
              >
                {t('usrGrant')}
              </Button>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void run(() => setUserActive(managed.id, !managed.isActive))}
              >
                {managed.isActive ? t('usrDeactivate') : t('usrActivate')}
              </Button>
            </div>
          </div>
        </SidePanel>
      ) : null}
    </>
  );
}
