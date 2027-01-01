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
  /* 🔴 WALK FINDING S7 — clear a lost authenticator, on its own permission code. */
  resetSecondFactor,
  revokeRole,
  setUserActive,
  type AdminUser,
  type OrgUnit,
  type RoleCatalogueEntry,
} from '../../lib/admin/user-admin-api';
import { isPermissionRefused } from '../../lib/auth/api-client';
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
import {
  Ltr,
  Button,
  Field,
  Select,
  SidePanel,
  TextArea,
  TextInput,
  Toast,
} from '../ui';
import { RoleCreateForm } from './RoleCreateForm';
import {
  listPermissionCatalogue,
  type PermissionCatalogueEntry,
  type RoleAdminEntry,
} from '../../lib/admin/role-admin-api';
import {
  heldRoleRowStyle,
  roleChoiceStyle,
  roleCreateOpenStyle,
  roleFieldsetStyle,
  roleLegendStyle,
  userCreateFormStyle,
  managePanelActionsStyle,
  managePanelResetStyle,
  managePanelBodyStyle,
  managePanelSubtitleStyle,
} from './admin.styles';
import { useLanguage } from '../../lib/i18n/language-context';
import { hasPermission } from '../../lib/auth/permissions';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import { loadIndependently, namedFailures } from '../../lib/load-independently';
import { actionErrorText } from '../../lib/i18n/action-error';
import { orgUnitDisplayName } from '../../lib/i18n/names';
import { ActForm, Form } from '../../components/ui';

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
/**
 * The shortest reason a second-factor reset accepts — walk finding S7.
 *
 * ⛔ THE SAME TEN AS THE SERVER'S `ResetSecondFactorDto`, and decision 188 ruling 1's own floor for
 * a customer-owner transfer, reused rather than re-argued. ⚠️ Two floors for one rule is how a
 * screen comes to refuse what the server accepts, or to submit what it rejects.
 */
const MFA_RESET_REASON_MIN = 10;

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
  /*
   * 🔴 WALK FINDING S7 — and ⛔ this is a SECOND code on top of `user.manage`, not an alternative
   * to it. The pane itself is the administrator's; clearing somebody's second factor is its own
   * decision, and `user.mfa.reset` is held by no role until an office grants it (decision 131).
   */
  const canResetMfa = hasPermission(user, 'user.mfa.reset');
  /*
   * 🔴 WALK 22 — «أنشأ دور من نفس الصفحة … و اسنده للمستخدم».
   *
   * ⛔ TWO CODES AND NOT ONE, because creating a role here is the SAME act as creating one on
   * the roles pane and must be gated the same way: `role.create` writes it, `permission.read`
   * is what makes the grant matrix readable. A holder of `user.manage` alone sees no such
   * control — the frontend directive's rule that a control a role cannot use does not exist
   * on their screen, and here it is also the honest one: the POST would 403.
   */
  const canCreateRole =
    hasPermission(user, 'role.create') &&
    hasPermission(user, 'permission.read');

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
  /* Per row, like `grantChoice` — the panel is addressed by id and two rows must not share a
     half-typed reason. Walk finding S7. */
  const [resetReason, setResetReason] = useState<Record<string, string>>({});
  /* Which row's panel is open. ⛔ The ID, not the row: see `managed` below. */
  const [managing, setManaging] = useState<string | null>(null);
  /*
   * WALK 22's SECOND STEP, INSIDE THE SAME PANEL.
   *
   * ⛔ NOT A SECOND `SidePanel` STACKED OVER THIS ONE. Two open panels both listen for Escape
   * on `document` and both draw a scrim, so one keystroke would close both and the reader
   * would lose the account they had half-typed. ⛔ And NOT a nested `<form>` either: the HTML
   * parser drops an inner form outright, so the server-rendered pass and the client pass
   * would disagree about what is on the page.
   *
   * ⟶ ONE PANEL, TWO STEPS. The user form's state lives in this component, so it is all still
   *   there when the reader comes back — which is what «و انا بنفس الصفحة» asks for.
   */
  const [creatingRole, setCreatingRole] = useState(false);
  const [permissionCatalogue, setPermissionCatalogue] = useState<
    PermissionCatalogueEntry[]
  >([]);
  const [roleToast, setRoleToast] = useState<string | null>(null);
  const [roleToastToken, setRoleToastToken] = useState(0);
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
        isPermissionRefused(err)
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
      if (values.roles) setRoleCatalogue(values.roles as RoleCatalogueEntry[]);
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

  /*
   * THE PERMISSION CATALOGUE, LOADED WHEN THE ROLE FORM IS ASKED FOR AND NOT BEFORE.
   *
   * ⚠️ 234 rows arrive with it, and the users pane exists to list people. Fetching it on every
   * visit would make the common case pay for the rare one. ⛔ And the failure is not silent: the
   * form itself renders `roleMatrixNeedsCatalogue` when the list is empty, which is the sentence
   * the roles pane already shows for exactly this state.
   */
  useEffect(() => {
    if (!creatingRole || !canCreateRole || permissionCatalogue.length > 0)
      return;
    void (async () => {
      try {
        setPermissionCatalogue(await listPermissionCatalogue());
      } catch {
        setPermissionCatalogue([]);
      }
    })();
  }, [creatingRole, canCreateRole, permissionCatalogue.length]);

  /**
   * 🔴 `okMsg` — WALK 2 ROW 44: «صفِّر المصادقة» ينجح بلا أي رسالة؛ ضغطتُه ثلاث مرّات
   * أظنّه لا يعمل.»
   *
   * She pressed it three times. The server answered 201 every time and the only thing that
   * changed on screen was `disabled`, for as long as the request was in flight — which is
   * `ActionStatus`'s own subject («a screen which says nothing is indistinguishable from a screen
   * that is broken, and the reasonable conclusion is the wrong one»).
   *
   * ⚠️ ON `run` AND NOT AT THE CALL SITE, which is `/invoices`' own shape and for the same reason:
   * every act on this screen goes through here, and a message written at each call site is a
   * chance for the next act to ship without one. ⛔ OPTIONAL, because an act whose outcome is
   * visible on the row it changed needs no sentence and must not say «تمّ».
   */
  async function run(fn: () => Promise<unknown>, okMsg?: string) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await load();
      if (okMsg) {
        setRoleToast(okMsg);
        setRoleToastToken((n) => n + 1);
      }
    } catch (err) {
      setActionError(actionErrorText(err, t, 'usrThatActionFailedTryAgain'));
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
      /*
       * 🔴 THE PANEL CLOSES AND SAYS SO — module 5, found 24 December by creating a user as an
       * insurance company's administrator.
       *
       * This cleared the six boxes and stopped: the panel stayed open on an EMPTY form, over the
       * list the new person had just been added to, with nothing anywhere saying it had worked.
       * A reader's only evidence of success was that their typing had vanished — which is also
       * what a failure that reset the form would look like. Message 77 found exactly this on
       * `/employees` («THE PANEL CLOSES. It stayed open with an empty form») and fixed it there;
       * this is the next caller.
       *
       * ⚠️ REACHED ONLY ON SUCCESS: `run` catches a refusal, so nothing after `provisionUser`
       * executes when the api says no, and the panel stays open on what the reader typed.
       */
      onCloseCreate?.();
      setRoleToast(t('usrCreatedToast'));
      setRoleToastToken((n) => n + 1);
    });
  }

  /*
   * 🔴 WALK 22's POINT, IN ONE FUNCTION: the role that has just been created is TICKED for the
   * account being provisioned.
   *
   * ⚠️ IT IS ADDED TO THE CATALOGUE FROM THE RESPONSE rather than re-fetched. `listRoles` needs
   * `role.read`, which a holder of `user.manage` + `role.create` need not have — and a reader who
   * could create a role and then could not see it in the list would be looking at a screen that
   * had thrown their work away. The POST's own answer is the authority on what was written.
   *
   * ⛔ AND IT IS TICKED, NOT SELECTED ALONE. The reader may have ticked others before opening this
   * form, and replacing their choice would be the screen deciding for them.
   */
  function onRoleCreated(role: RoleAdminEntry) {
    setRoleCatalogue((current) =>
      current.some((entry) => entry.id === role.id)
        ? current
        : [
            ...current,
            {
              id: role.id,
              name: role.name,
              nameEn: role.nameEn,
              nameAr: role.nameAr,
              description: role.description,
              status: role.status,
            },
          ],
    );
    setRoleIds((current) =>
      current.includes(role.id) ? current : [...current, role.id],
    );
    setCreatingRole(false);
    /* ⛔ NO NEW ARABIC. «تم إنشاء الدور بنجاح» is owner decision 164 ruling 1's own sentence and
     * it already ships — the roles pane shows the same one for the same act. */
    setRoleToast(t('roleCreatedToast'));
    setRoleToastToken((n) => n + 1);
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
          /* ⚠️ CLOSING FROM THE ROLE STEP GOES BACK, IT DOES NOT THROW THE ACCOUNT AWAY. Escape
             and the scrim both land here, and a reader who opened the role form by mistake must
             not lose the name, the e-mail and the password they have already typed. */
          onClose={() =>
            creatingRole ? setCreatingRole(false) : onCloseCreate?.()
          }
          heading={
            creatingRole ? t('roleCreateHeading') : t('usrProvisionUser')
          }
          closeLabel={creatingRole ? t('commonBack') : t('commonClose')}
          testId="user-create-panel"
        >
          {creatingRole ? (
            /*
             * STEP TWO — THE SAME FORM THE ROLES PANE RENDERS, in the same panel the account is
             * being typed into. ⛔ Not a copy of it: see `RoleCreateForm`.
             */
            <div data-user-pane-role-create="">
              <RoleCreateForm
                catalogue={permissionCatalogue}
                onCreated={onRoleCreated}
                onError={setActionError}
              />
            </div>
          ) : (
            /*
             * WALK 37 — `Form`, not `<form>`: a bare form with a `required` control hands the reader
             * the browser's own «Please fill out this field» before `submit` ever runs. ⚠️ Each
             * control carries its `name`, which is what the sentence is keyed on.
             */
            <Form
              labels={{
                fullName: t('usrFullName'),
                email: t('usrEmail'),
                password: t('usrPasswordMin12CharsWith'),
                departmentId: t('usrDepartment'),
                branchId: t('usrBranch'),
              }}
              onValidSubmit={submit}
              style={userCreateFormStyle}
            >
              {/*
            🔴 `Field` + THE PRIMITIVES, AND THE CAPTURE IS WHAT ASKED FOR IT. Walk 22's own
            picture shows this panel beside a converted shell: five hand-drawn `<label>` stacks
            with browser-default boxes, square-cornered and full-bleed, on a screen whose every
            other control is the design system's. ⛔ Nothing about the form's BEHAVIOUR changes.

            ⚠️ AND IT IS NOT COSMETIC EITHER: `Field` with a `name` renders the sentence `Form`
            collected for that control UNDER the box. Without it, walk 37's conversion would put
            «الاسم الكامل مطلوبة.» in the form's catch-all note instead of beside the field it is
            about — which is decision 172 question أ.1's own answer أ.
          */}
              <Field label={t('usrFullName')} name="fullName" required>
                {(fp) => (
                  <TextInput
                    {...fp}
                    name="fullName"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                )}
              </Field>
              <Field label={t('usrEmail')} name="email" required>
                {(fp) => (
                  <TextInput
                    {...fp}
                    name="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                )}
              </Field>
              <Field
                label={t('usrPasswordMin12CharsWith')}
                name="password"
                required
              >
                {(fp) => (
                  <TextInput
                    {...fp}
                    type="password"
                    name="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={12}
                    required
                  />
                )}
              </Field>
              <Field label={t('usrDepartment')} name="departmentId" required>
                {(fp) => (
                  <Select
                    {...fp}
                    name="departmentId"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    required
                  >
                    <option value="">{t('usrSelect')}</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {orgUnitDisplayName(d, language) ??
                          t('commonNameNotResolved')}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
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
              <Field label={t('usrBranch')} name="branchId" required>
                {(fp) => (
                  <Select
                    {...fp}
                    name="branchId"
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    required
                  >
                    <option value="">{t('usrSelect2')}</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {orgUnitDisplayName(b, language) ??
                          t('commonNameNotResolved')}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <fieldset style={roleFieldsetStyle}>
                <legend style={roleLegendStyle}>{t('usrRoles')}</legend>
                {/* ACTIVE only here too: provisioning a new account with a retired role would create a
                person whose access is empty on their first sign-in. */}
                {grantableRoles.map((entry) => (
                  <label key={entry.id} style={roleChoiceStyle}>
                    <input
                      type="checkbox"
                      checked={roleIds.includes(entry.id)}
                      onChange={() => toggleRole(entry.id)}
                    />{' '}
                    {roleLabel(entry)}
                  </label>
                ))}
                {/*
              🔴 WALK 22 — «أنشأ دور من نفس الصفحة اضغط انشاء جديد ع الادوار و انشأه و انا بنفس
              الصفحة و اسنده للمستخدم». The control sits INSIDE the roles fieldset, beside the
              list it extends, rather than in the panel head: the head already carries one
              create action and it creates the USER.

              ⛔ `type="button"`, because it is inside the account form and a bare button in a
              form submits it.

              ⛔ AND IT IS ABSENT, NOT DISABLED, where the reader may not create a role.
            */}
                {canCreateRole ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setCreatingRole(true)}
                    style={roleCreateOpenStyle}
                    data-create-role-from-users=""
                  >
                    {t('roleCreateHeading')}
                  </Button>
                ) : null}
              </fieldset>
              {orgUnitsReady ? null : (
                // Not a silent disable: the refusal names the way forward and links to it — the
                // /employees treatment, copied rather than reinvented.
                <p role="alert" style={errorStyle} data-account-blocked>
                  {t('empAccountNeedsOrgUnits')}{' '}
                  <Link href="/settings/org-units">{t('empOrgUnitsLink')}</Link>
                </p>
              )}
              {/*
            🔴 WALK 2 ROW 14 — AND BOTH HALVES OF HER RULE ARE HERE, ALREADY HALF BUILT.

            `departmentId` and `branchId` are `Field … required` with `required` on the `Select`
            inside this very `Form` — so the sentence and the focus move were built and the
            `disabled` reached the reader first. ⟶ Those two leave `disabled` entirely.

            ⛔ THE ROLES DO NOT, and they cannot: «at least one role» is a checkbox GROUP, which
            `required` cannot express (it would demand one specific box; the group semantics exist
            for radio buttons only). ⟶ It keeps `disabled` and SAYS why — with
            `usrPickAtLeastOneRole`, the sentence this screen ALREADY printed below the button for
            exactly that state. ⚠️ So the reader now reads it ON the control they pressed rather
            than under it.
          */}
              <Button
                type="submit"
                variant="primary"
                loading={busy}
                disabled={busy || roleIds.length === 0}
                disabledReason={
                  roleIds.length === 0 ? t('usrPickAtLeastOneRole') : undefined
                }
              >
                {busy ? t('usrSaving') : t('usrProvisionUser')}
              </Button>
              {roleIds.length === 0 ? (
                <p
                  style={{ color: 'var(--ink-secondary)', fontSize: '0.85rem' }}
                >
                  {t('usrPickAtLeastOneRole')}
                </p>
              ) : null}
              {/*
            🔴 THE REFUSAL IS DRAWN WHERE THE READER IS. The page-level error below this panel is
            BEHIND its scrim, so a refused create — a duplicate e-mail, a password the policy
            rejects — left the panel open and apparently idle. ⛔ Not a second sentence: the same
            `actionError`, in the one place it can be read while the panel is open.
          */}
              {actionError ? (
                <p role="alert" style={errorStyle} data-user-create-error="">
                  {actionError}
                </p>
              ) : null}
            </Form>
          )}
        </SidePanel>
      ) : null}
      {/* Owner decision 164 ruling 1's sentence, for the same act in its second home. */}
      <Toast
        message={roleToast}
        token={roleToastToken}
        onDismiss={() => setRoleToast(null)}
        testId="role-created-from-users-toast"
      />

      {/* 🔴 WALK 2 ROW 19 — ONE REFUSAL, IN ONE PLACE. While the panel is open the
          sentence is INSIDE it (see its `error` prop) and this copy stands down: the page
          is behind the scrim, and two copies also make every locator naming it ambiguous. */}
      {actionError && !managed ? <ErrorState title={actionError} /> : null}
      {listsMissing ? (
        <p
          role="status"
          data-lists-missing
          style={{ color: 'var(--ink-muted)' }}
        >
          {listsMissing}
        </p>
      ) : null}
      {loadError ? <ErrorState title={loadError} /> : null}

      {rows ? (
        rows.length === 0 ? (
          <p style={{ color: 'var(--ink-secondary)' }}>{t('usrNoUsers')}</p>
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
                      <Td>
                        <Ltr>{u.email}</Ltr>
                      </Td>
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
                            <span key={held.id} style={heldRoleRowStyle}>
                              {roleLabelForHeld(held)}
                              {isAdmin ? (
                                /* OWNER MESSAGE 65 §2 — taking a role off somebody changes
                                   what they can do on their next request, and the grid gives no
                                   way back except granting it again. */
                                <ConfirmButton
                                  variant="secondary"
                                  size="sm"
                                  disabled={busy}
                                  onConfirm={() =>
                                    run(() => revokeRole(u.id, held.id))
                                  }
                                  triggerLabel={t('usrRevoke')}
                                  confirmLabel={t('usrRevoke')}
                                  cancelLabel={t('commonCancel')}
                                  heading={t('commonConfirmHeading')}
                                  /*
                                   * 🔴 WALK 2 ROW 43 — the act, the role and the employee.
                                   * This was `roleLabelForHeld(held)` alone: a role's name under
                                   * the word «تأكيد», naming no act and no person, on a screen
                                   * that lists every account in the office.
                                   */
                                  body={t('usrRevokeRoleFromPerson', {
                                    الدور: roleLabelForHeld(held),
                                    الموظف: u.fullName,
                                  })}
                                  irreversibleNote={t('commonIrreversible')}
                                  testId="user-role-revoke"
                                />
                              ) : null}
                            </span>
                          ))
                        )}
                      </Td>
                      <Td>{u.isActive ? t('usrYes') : t('usrNo')}</Td>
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
          /* 🔴 WALK 2 ROW 19 — every act in this panel (grant, revoke, reset the second factor)
             put its refusal in `actionError`, which renders at the top of the page behind the
             scrim. The panel is where the reader is. */
          error={actionError}
          testId="user-manage-panel"
        >
          <div style={managePanelBodyStyle}>
            <div>
              <p style={managePanelSubtitleStyle}>
                <Ltr>{managed.email}</Ltr>
              </p>
            </div>

            {/*
              🔴 THE ROLES THIS PERSON ALREADY HOLDS — WALK FINDING S7's FIRST CLAUSE: *«لا تُعرَض
              أدواره الحالية»*. The panel offered a role to GRANT and never said what was already
              granted, so an administrator deciding what to add was deciding blind — and the most
              likely mistake is granting a second role that carries what the first already did.

              ⚠️ AND THE TABLE BEHIND IT DOES CARRY A ROLES COLUMN, which makes this look like
              decision 153 ruling 1's two copies in one viewport. MEASURED: `panelScrim` lays
              `rgba(16, 24, 36, 0.35)` over the whole viewport while the panel is open, so the
              column behind is dimmed and is not a copy anybody is reading. ⟶ The two answer
              different questions — the column is for SCANNING a list, this is for DECIDING on one
              person — which is also why `roleLabelForHeld` exists separately from `roleLabel`.

              ⛔ AND IT USES `roleLabelForHeld`, the resolver the roles column already uses, so one
              role cannot read as two different things on one screen. `tsc` named the difference:
              `roleLabel` takes a full `RoleCatalogueEntry` and a held role is `{ id, name }`.
              ⚠️ `AdminUser.roles` was already on the wire; nothing new is fetched.

              ⚠️ AND «لا دور» IS A SENTENCE, NOT AN EMPTY LINE. An account with no role is exactly
              what the `user_without_role` work row is about, and a blank here would read as «the
              panel did not load» rather than as the state it is.
            */}
            <div data-held-roles={managed.id}>
              <p style={managePanelSubtitleStyle}>{t('usrHeldRoles')}</p>
              <p>
                {managed.roles.length === 0
                  ? t('usrHoldsNoRole')
                  : managed.roles
                      .map((held) => roleLabelForHeld(held))
                      .join('، ')}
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
                onClick={() =>
                  void run(() => setUserActive(managed.id, !managed.isActive))
                }
              >
                {managed.isActive ? t('usrDeactivate') : t('usrActivate')}
              </Button>
            </div>

            {/*
              🔴 CLEAR A LOST AUTHENTICATOR — WALK FINDING S7. *«فمن فقد تطبيقه لا طريق له»*.

              ⛔ RENDERED ONLY FOR A HOLDER OF `user.mfa.reset`, which is decision 182 ruling 1's
              rule in the owner's own words: «ما لا يملكه لا يظهر أبداً، لا رمادي ولا مقفول». ⚠️ And
              NOBODY holds it on the day it ships — her answer is «كل مكتب يقرّر … أخضر، بلا دور» —
              so this block is absent from every office's panel until one grants the code. That is
              decision 131 working, and `check:guards` pins the zero.

              ⚠️ IT IS BELOW THE OTHER TWO AND SEPARATED, because it is the one act here that cannot
              be undone by repeating it: a granted role is revoked, a disabled account is enabled,
              and a deleted credential is gone until the person pairs a new one.
            */}
            {canResetMfa ? (
              /*
               * 🔴 WALK 2 ROW 14 — `Field … required` WAS ALREADY HERE AND REACHED NOBODY.
               * There was no form around it, so the mark was drawn and nothing enforced it, and
               * the button carried the ten-character floor instead. ⟶ `ActForm`, with the floor as
               * `minLength` on the box.
               */
              <ActForm
                labels={{ mfaResetReason: t('usrMfaResetReason') }}
                onValidSubmit={() =>
                  void run(
                    async () => {
                      await resetSecondFactor(
                        managed.id,
                        (resetReason[managed.id] ?? '').trim(),
                      );
                      /* ⚠️ The reason box empties with the act it justified. */
                      setResetReason((current) => ({
                        ...current,
                        [managed.id]: '',
                      }));
                    },
                    /*
                     * 🔴 WALK 2 ROW 44 — AND THE SENTENCE IS THE STATE THE ACCOUNT IS NOW IN.
                     * ⛔ Never «تمّ»: `ActionStatus`'s own rule forbids it by name, and after a
                     * reset there is no authenticator paired — which `usrMfaResetNotPaired` says,
                     * on this very panel, two elements up.
                     */
                    t('usrMfaResetNotPaired'),
                  )
                }
                submitLabel={t('usrResetMfa')}
                busy={busy}
                variant="secondary"
                style={managePanelResetStyle}
                data-mfa-reset={managed.id}
                submitTestId={`mfa-reset-${managed.id}`}
              >
                <p style={managePanelSubtitleStyle}>
                  {t('usrMfaResetHeading')}
                </p>
                {/*
                  ⚠️ WHAT THE ACCOUNT'S SECOND FACTOR CURRENTLY IS, so the reader is not resetting
                  blind. ⛔ Two different true states, and «لم يقترن بعد» is NOT «a reset would do
                  nothing»: `docs/first-run.md` §٧ records an account with the flag ON and zero
                  credentials, which demands a code nobody can produce — the exact case this repairs.
                */}
                <p>
                  {managed.mfaEnabled
                    ? t('usrMfaResetPaired')
                    : t('usrMfaResetNotPaired')}
                </p>
                <Field
                  label={t('usrMfaResetReason')}
                  name="mfaResetReason"
                  hint={t('usrMfaResetReasonHint')}
                  required
                >
                  {(fieldProps) => (
                    <TextArea
                      {...fieldProps}
                      name="mfaResetReason"
                      required
                      /* ⚠️ THE SAME FLOOR THE BUTTON USED, measured the way the server measures it
                         — trimmed, at ten characters. ⛔ Not a different number here: two floors
                         for one rule is how a screen comes to refuse what the server accepts. */
                      minLength={MFA_RESET_REASON_MIN}
                      value={resetReason[managed.id] ?? ''}
                      onChange={(e) =>
                        setResetReason((current) => ({
                          ...current,
                          [managed.id]: e.target.value,
                        }))
                      }
                    />
                  )}
                </Field>
              </ActForm>
            ) : null}
          </div>
        </SidePanel>
      ) : null}
    </>
  );
}
