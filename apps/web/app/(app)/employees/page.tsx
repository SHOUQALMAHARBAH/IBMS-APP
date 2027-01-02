'use client';

import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { EmployeeRevealSearch } from '../../../components/employee/EmployeeRevealSearch';
import {
  createEmployee,
  listEmployees,
  type EmployeeListRow,
  type PersonInput,
} from '../../../lib/supporting-operations/employee-api';
import {
  listBranches,
  listDepartments,
  listRoles,
  provisionUser,
  type OrgUnit,
  type RoleCatalogueEntry,
} from '../../../lib/admin/user-admin-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { errorStyle, successStyle } from '../../../components/auth/auth-form.styles';
import {
  Button,
  DateInput,
  ErrorState,
  Field,
  Form,
  PageHeader,
  Select,
  TextInput,
} from '../../../components/ui';
import {
  JobTitleField,
  useJobTitles,
} from '../../../components/employee/JobTitleField';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import {
  loadIndependently,
  namedFailures,
} from '../../../lib/load-independently';
import { permissionRefusal, reducedCapability } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { orgUnitDisplayName } from '../../../lib/i18n/names';

const sectionStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  border: '1px solid var(--border-subtle)',
  padding: '0.75rem',
  margin: '0.5rem 0',
};
const hintStyle: CSSProperties = { color: 'var(--ink-secondary)', fontSize: '0.85rem', margin: 0 };
/**
 * A row whose tick box sits BESIDE its words.
 *
 * ⚠️ ONE DECLARATION FOR TWO SITES that each stated the identical three properties inline — the
 * «give them a login» box and every role in the roles fieldset. ⛔ And a tick box is not a `Field`:
 * a `Field` draws its label ABOVE the control, and a checkbox reads as its label's subject only
 * when the words are next to it.
 */
const checkboxRowStyle: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-2)',
  alignItems: 'center',
};
/** The roles fieldset's own frame — declared rather than stated inline. */
const rolesFieldsetStyle: CSSProperties = {
  border: '1px solid var(--border-subtle)',
  padding: 'var(--space-2)',
};
/** The «some lists did not load» status line. */
const listsMissingStyle: CSSProperties = { color: 'var(--ink-muted)' };

/**
 * PEOPLE — one screen, one Save, whether or not the person gets a login.
 *
 * ## What this replaces
 *
 * Registering someone who needed an account was two screens in a fixed order: record the employee
 * here, then go to Settings → Users and provision an account naming that employee in a PICKER. The
 * picker listed existing employees, so the person being registered was by definition never in it, and
 * the two org-unit fields it required had no source screen at all. Every part of that reached the owner
 * as "the button is broken".
 *
 * Now the login is a checkbox on this form. One Save writes both rows in one transaction
 * (`POST /admin/users` with an `employee` block) — never two calls from the browser, because the
 * second can fail and leave a person who half exists with no way to tell which half.
 *
 * ## Why the checkbox can be absent
 *
 * Issuing a login needs `user.manage`; recording a person needs `employee.create`. Measured against
 * the permission grid: the office administrator holds both, a Branch/Department Manager holds only the
 * second. So a Manager sees this form with no login half and a sentence saying why — the same
 * view-without-edit shape the department and branch screen uses, and the reason the two permissions are
 * separate codes at all.
 *
 * ## Department and branch appear ONCE
 *
 * They are the person's placement and the account's, filled in one pair of fields and used for both
 * rows. The API refuses a person and an account that name different departments; here there is nothing
 * to disagree — which is better than being refused.
 */
export default function EmployeesPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [rows, setRows] = useState<EmployeeListRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Jordanian national-ID-convention name parts (Part F item #4) —
  // givenName/familyName are required, fatherName/grandfatherName optional;
  // fullName is computed server-side from these.
  const [givenName, setGivenName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [grandfatherName, setGrandfatherName] = useState('');
  const [familyName, setFamilyName] = useState('');
  // The same four in English. Optional as a set, and nothing fills them in from the Arabic.
  const [givenNameEn, setGivenNameEn] = useState('');
  const [fatherNameEn, setFatherNameEn] = useState('');
  const [grandfatherNameEn, setGrandfatherNameEn] = useState('');
  const [familyNameEn, setFamilyNameEn] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [position, setPosition] = useState('');
  /** MODULE 16 item 1 — chosen from the office's list; the server writes the title's words. */
  const [jobTitleId, setJobTitleId] = useState('');
  const [hireDate, setHireDate] = useState('');
  const [licensedRole, setLicensedRole] = useState('');

  const [departments, setDepartments] = useState<OrgUnit[]>([]);
  const [branches, setBranches] = useState<OrgUnit[]>([]);
  /* ITEM 8 — its own state. A refused picker list must not hide what the rest of the screen
   * has: this page is mostly a record somebody came to read. */
  const [listsMissing, setListsMissing] = useState<string | null>(null);
  const [departmentId, setDepartmentId] = useState('');
  const [branchId, setBranchId] = useState('');

  const [withLogin, setWithLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roles, setRoles] = useState<RoleCatalogueEntry[]>([]);
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [panelOpen, setPanelOpen] = useState(false);
  const [registrationType, setRegistrationType] = useState<'DEFAULT' | 'WINDOWS'>('DEFAULT');

  const canIssueLogin = hasPermission(user, 'user.manage');
  /* MESSAGE 74 ROW 3 — see the early return below. */
  const canReadEmployees = hasPermission(user, 'employee.read');
  const canRevealNationalId = hasPermission(
    user,
    'employee.national-id.reveal',
  );
  const jobTitles = useJobTitles(
    panelOpen && hasPermission(user, 'employee.create'),
  );
  const canReadOrgUnits =
    hasPermission(user, 'department.read') && hasPermission(user, 'branch.read');

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  const load = useCallback(async () => {
    try {
      setRows(await listEmployees());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'empRefusalAct', 'employee.read')
          : actionErrorText(err, t, 'empLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  // The org units and the role catalogue, each behind its own permission. A failure here must not
  // take the employee list down with it: the person half of this form works without either.
  //
  // ITEM 8 — and the old shape made that comment untrue of itself. `Promise.all` rejected on the
  // first refusal and the `catch` emptied BOTH, so a 403 on branches alone also cleared the
  // departments that had arrived, silently. `loadIndependently` keeps what resolved and names what
  // did not, in a line that does not hide the list of people.
  useEffect(() => {
    if (!user || !canReadOrgUnits) return;
    void (async () => {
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
      ]);
      setDepartments((values.departments as OrgUnit[] | undefined) ?? []);
      setBranches((values.branches as OrgUnit[] | undefined) ?? []);
      setListsMissing(
        failures.length === 0
          ? null
          : `${t('commonListsMissing')} ${namedFailures(failures)}`,
      );
    })();
  }, [user, canReadOrgUnits, t]);

  useEffect(() => {
    if (!user || !canIssueLogin) return;
    void (async () => {
      try {
        // ACTIVE only. A retired role grants nothing — `findCodesForRoles` filters on status — so
        // offering one would hand a new account a row that reads as access and confers none.
        setRoles((await listRoles()).filter((r) => r.status === 'ACTIVE'));
      } catch {
        setRoles([]);
      }
    })();
  }, [user, canIssueLogin]);

  function personFromForm(): PersonInput {
    return {
      givenName,
      fatherName: fatherName || undefined,
      grandfatherName: grandfatherName || undefined,
      familyName,
      givenNameEn: givenNameEn || undefined,
      fatherNameEn: fatherNameEn || undefined,
      grandfatherNameEn: grandfatherNameEn || undefined,
      familyNameEn: familyNameEn || undefined,
      nationalId,
      jobTitleId: jobTitleId || undefined,
      position: jobTitleId ? undefined : position || undefined,
      hireDate,
      licensedRole: licensedRole || undefined,
    };
  }

  function resetForm() {
    setGivenName('');
    setFatherName('');
    setGrandfatherName('');
    setFamilyName('');
    setGivenNameEn('');
    setFatherNameEn('');
    setGrandfatherNameEn('');
    setFamilyNameEn('');
    setNationalId('');
    setPosition('');
    setJobTitleId('');
    setHireDate('');
    setLicensedRole('');
    setEmail('');
    setPassword('');
    setRoleIds([]);
    setWithLogin(false);
  }

  /*
   * ⚠️ NO `FormEvent`: `components/ui/Form.tsx` prevents the browser's submit for every submit
   * now, so a handler taking an event only to prevent it is a handler the next caller writes
   * without one — which three shipped screens already had.
   */
  async function onCreate() {
    setCreateError(null);
    setMessage(null);
    if (withLogin && roleIds.length === 0) {
      setCreateError(t('empRoleRequired'));
      return;
    }
    setBusy(true);
    try {
      if (withLogin) {
        // ONE request. The person and the account are written in one transaction server-side; two
        // calls from here would be the half-created person this form exists to prevent.
        await provisionUser({
          email,
          password,
          departmentId,
          branchId,
          roleIds,
          registrationType,
          employee: personFromForm(),
        });
        setMessage(t('empCreatedWithLogin'));
      } else {
        await createEmployee({
          ...personFromForm(),
          departmentId: departmentId || undefined,
          branchId: branchId || undefined,
        });
        setMessage(t('empCreatedPerson'));
      }
      resetForm();
      /*
       * 🔴 THE PANEL CLOSES — WALK FINDING A16 AND PATTERN ن٢. «ونجح («تم تسجيل الشخص»). لكن
       * الرسالة لا تُرى واللوحة تبقى مفتوحة بنموذج فارغ.»
       *
       * The sentence was right, the ACT was right, and neither reached the reader: `message`
       * rendered INSIDE the panel, below the submit button, so a reader who had just pressed save
       * was looking at an empty form with a confirmation off the bottom of it. ⟶ The panel closes
       * and the sentence goes where the reader now is — above the list, with the new row in it.
       */
      setPanelOpen(false);
      await load();
    } catch (err) {
      setCreateError(actionErrorText(err, t, 'empCreateError'));
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;

  /*
   * ═══════════════════════════════════════════════════════════════════════════════════════════
   * 🔴 MESSAGE 74 ROW 3 — THE COMPLIANCE OFFICER'S DOOR, AND IT IS THIS SCREEN NOW.
   *
   * Message 70: *«national-ID reveal becomes an action inside the customer and employee files, not
   * a sidebar item.»* The reveal has always lived inside `/employees/[id]` for a reader who can
   * open it; the half that needed a sidebar item was the one reader who CANNOT —
   * `employee.national-id.reveal` is COMPLIANCE_OFFICER's alone and that role holds no
   * `employee.read`.
   *
   * ⟶ Decision 170 ruling 1: the screen's own permission opens the search the screen needs. This
   *   route is an ANY-OF in the nav now, and a reader who arrives holding ONLY the reveal code gets
   *   the narrow search instead of a register they may not read — so the capability has a door
   *   without having a destination of its own.
   *
   * ⛔ IT IS AN EARLY RETURN AND NOT A SECTION. Everything below reads `rows` from
   * `listEmployees()`, which 403s for this reader; rendering the register's frame around an empty
   * list would tell a compliance officer the office employs nobody.
   *
   * ⚠️ AND THE TEST IS `canReadEmployees === false`, NOT «is compliance». A role is not an identity
   * here — `docs/office-scoped-rbac.md` constraint 1 — and an office may define its own role holding
   * the reveal and not the read.
   */
  if (!canReadEmployees && canRevealNationalId) {
    return (
      <main style={pageStackStyle}>
        <PageHeader title={t('empRevealHeading')} />
        <EmployeeRevealSearch />
      </main>
    );
  }

  const orgUnitsReady = departments.length > 0 && branches.length > 0;

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1, on a STAGE-LESS register.
        *
        * ## 🔴 THIS IS ONE OF THE TWO SCREENS `check:form-first-viewport` STILL DECLARED
        *
        * A twenty-field create form in four sections — the person, their name in English, their
        * placement, and whether they get a login — sat ABOVE the list of employees. So an
        * administrator opening the screen to look somebody up met the form for hiring somebody
        * instead, and the people they came for were four sections down the page.
        *
        * ⟶ The register first, and «تسجيل موظف جديد» opens the form in the row panel. The gate's
        * figure falls in this commit, which is the only way a screen leaves that list.
        *
        * ⚠️ AND THE FORM'S FOUR SECTIONS AND THEIR `<h3>`s STAY — twenty fields in one unbroken
        * column is the shape her walk objects to across the product. ⛔ Its own `<h2>` is GONE: the
        * panel's heading carries that word and two copies in one viewport is decision 153 ruling 1.
        */}
      <ListPage
        title={t('empHeading')}
        description={`${t('empIntro')} ${t('c1EmployeeVersusUser')}`}
        createAction={
          <Button
            onClick={() => {
              /* ⚠️ THE PREVIOUS CONFIRMATION GOES WHEN A NEW ONE IS STARTED. Without this,
                 «تم تسجيل الشخص» sits above the list while the reader fills the next form —
                 a sentence about a record they are no longer looking at. */
              setMessage(null);
              setPanelOpen(true);
            }}
            data-testid="emp-new"
          >
            {t('empCreateHeading')}
          </Button>
        }
        above={
          /* 🔴 THE CONFIRMATION, WHERE THE READER LANDS — walk finding A16 and pattern ن٢. ⚠️ It
             is checked BEFORE `listsMissing`: a reference list that did not load is a standing
             condition of the screen, and the thing that just happened is what a reader needs
             first. */
          message ? (
            <p role="status" style={successStyle} data-testid="emp-created">
              {message}
            </p>
          ) : listsMissing ? (
            /* ⚠️ `--ink-muted` is what this already used, and it is a STATUS rather than an error:
               some reference list did not load, so the form can still be used for everything that
               does not depend on it. */
            <p role="status" data-lists-missing style={listsMissingStyle}>
              {listsMissing}
            </p>
          ) : null
        }
        list={{
          testId: 'employees',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('empColPosition'),
            t('empColLicensedRole'),
            t('empColHireDate'),
            t('empColTerminated'),
          ],
          rows:
            rows === null
              ? null
              : rows.map((row) => ({
                  id: row.id,
                  name: row.fullName,
                  /* ⟶ A LINK, not a «view» button in its own column. Decision 182 ruling 6: a name
                     with a destination IS the control, so the accessible name is the person's own
                     name rather than the word «عرض» repeated once per row. */
                  href: `/employees/${row.id}`,
                  cells: [
                    row.position ?? t('commonEmptyField'),
                    row.licensedRole ?? t('commonEmptyField'),
                    row.hireDate
                      ? formatDate(row.hireDate, language)
                      : t('commonEmptyField'),
                    row.terminationDate ? t('commonYes') : t('commonNo'),
                  ],
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /employees` returns the array. */
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          panel: {
            open: panelOpen,
            heading: t('empCreateHeading'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <Form
                /*
                 * ⚠️ `Form` AND NOT A BARE `<form>`, which is what this was — with SIX `required`
                 * controls and a `minLength={12}` on the temporary password. So an empty submit
                 * handed an administrator «Please fill out this field» in English, and a short
                 * password «Please lengthen this text to 12 characters or more»: the same defect
                 * with a number in it, on the screen that creates a colleague's account.
                 *
                 * ⛔ The constraints stay in the markup. `Form` declares no rules of its own.
                 */
                labels={{
                  givenName: t('empGivenName'),
                  fatherName: t('empFatherName'),
                  grandfatherName: t('empGrandfatherName'),
                  familyName: t('empFamilyName'),
                  nationalId: t('empNationalId'),
                  jobTitleId: t('m16eTitleField'),
                  position: t('empPosition'),
                  hireDate: t('empHireDate'),
                  licensedRole: t('empLicensedRole'),
                  givenNameEn: t('empGivenNameEn'),
                  fatherNameEn: t('empFatherNameEn'),
                  grandfatherNameEn: t('empGrandfatherNameEn'),
                  familyNameEn: t('empFamilyNameEn'),
                  departmentId: t('empDepartment'),
                  branchId: t('empBranch'),
                  email: t('empAccountEmail'),
                  password: t('empTempPassword'),
                  registrationType: t('empRegistrationType'),
                }}
                onValidSubmit={() => void onCreate()}
                data-testid="employee-create-form"
              >
                {/*
                  ⚠️ THE FOUR SECTIONS AND THEIR `<h3>`s STAY. They are not decoration: twenty
                  fields in one unbroken column is the shape her walk objects to across the
                  product, and these four say which question each group answers — the person, the
                  name as it is written in English, where they sit, and whether they get a login.
                  ⛔ The form's own `<h2>` is GONE: the panel's heading carries it, and two copies
                  in one viewport is decision 153 ruling 1.
                */}
                <section style={sectionStyle}>
                  <h3>{t('empPersonHeading')}</h3>
                  <Field label={t('empGivenName')} name="givenName">
                    {(p) => (
                      <TextInput
                        {...p}
                        name="givenName"
                        dir="auto"
                        value={givenName}
                        onChange={(e) => setGivenName(e.target.value)}
                        required
                        data-person-field="givenName"
                      />
                    )}
                  </Field>
                  <Field label={t('empFatherName')} name="fatherName">
                    {(p) => (
                      <TextInput
                        {...p}
                        name="fatherName"
                        dir="auto"
                        value={fatherName}
                        onChange={(e) => setFatherName(e.target.value)}
                      />
                    )}
                  </Field>
                  <Field label={t('empGrandfatherName')} name="grandfatherName">
                    {(p) => (
                      <TextInput
                        {...p}
                        name="grandfatherName"
                        dir="auto"
                        value={grandfatherName}
                        onChange={(e) => setGrandfatherName(e.target.value)}
                      />
                    )}
                  </Field>
                  <Field label={t('empFamilyName')} name="familyName">
                    {(p) => (
                      <TextInput
                        {...p}
                        name="familyName"
                        dir="auto"
                        value={familyName}
                        onChange={(e) => setFamilyName(e.target.value)}
                        required
                        data-person-field="familyName"
                      />
                    )}
                  </Field>
                  <Field label={t('empNationalId')} name="nationalId">
                    {(p) => (
                      <TextInput
                        {...p}
                        name="nationalId"
                        value={nationalId}
                        onChange={(e) => setNationalId(e.target.value)}
                        required
                        data-person-field="nationalId"
                      />
                    )}
                  </Field>
                  <JobTitleField
                    label={t(
                      jobTitles.titles?.some((title) => !title.retired)
                        ? 'm16eTitleField'
                        : 'empPosition',
                    )}
                    titles={jobTitles.titles}
                    failed={jobTitles.failed}
                    titleId={jobTitleId}
                    onTitle={setJobTitleId}
                    position={position}
                    onPosition={setPosition}
                    testId="employee-job-title"
                  />
                  <Field label={t('empHireDate')} name="hireDate">
                    {(p) => (
                      <DateInput
                        {...p}
                        name="hireDate"
                        value={hireDate}
                        onChange={(e) => setHireDate(e.target.value)}
                        required
                        data-person-field="hireDate"
                      />
                    )}
                  </Field>
                  <Field label={t('empLicensedRole')} name="licensedRole">
                    {(p) => (
                      <TextInput
                        {...p}
                        name="licensedRole"
                        value={licensedRole}
                        onChange={(e) => setLicensedRole(e.target.value)}
                        placeholder={t('empLicensedRolePlaceholder')}
                      />
                    )}
                  </Field>
                </section>

                <section style={sectionStyle} data-english-names>
                  <h3>{t('empEnglishNameHeading')}</h3>
                  <p style={hintStyle}>{t('empEnglishNameHint')}</p>
                  <Field label={t('empGivenNameEn')} name="givenNameEn">
                    {(p) => (
                      <TextInput
                        {...p}
                        name="givenNameEn"
                        dir="ltr"
                        value={givenNameEn}
                        onChange={(e) => setGivenNameEn(e.target.value)}
                        data-person-field="givenNameEn"
                      />
                    )}
                  </Field>
                  <Field label={t('empFatherNameEn')} name="fatherNameEn">
                    {(p) => (
                      <TextInput
                        {...p}
                        name="fatherNameEn"
                        dir="ltr"
                        value={fatherNameEn}
                        onChange={(e) => setFatherNameEn(e.target.value)}
                      />
                    )}
                  </Field>
                  <Field label={t('empGrandfatherNameEn')} name="grandfatherNameEn">
                    {(p) => (
                      <TextInput
                        {...p}
                        name="grandfatherNameEn"
                        dir="ltr"
                        value={grandfatherNameEn}
                        onChange={(e) => setGrandfatherNameEn(e.target.value)}
                      />
                    )}
                  </Field>
                  <Field label={t('empFamilyNameEn')} name="familyNameEn">
                    {(p) => (
                      <TextInput
                        {...p}
                        name="familyNameEn"
                        dir="ltr"
                        value={familyNameEn}
                        onChange={(e) => setFamilyNameEn(e.target.value)}
                        data-person-field="familyNameEn"
                      />
                    )}
                  </Field>
                </section>

                {canReadOrgUnits ? (
                  <section style={sectionStyle} data-placement>
                    <h3>{t('empPlacementHeading')}</h3>
                    {orgUnitsReady ? null : (
                      <p style={hintStyle} data-org-units-missing>
                        {t('empOrgUnitsMissing')}{' '}
                        <Link href="/settings/org-units">
                          {t('empOrgUnitsLink')}
                        </Link>
                      </p>
                    )}
                    <Field label={t('empDepartment')} name="departmentId">
                      {(p) => (
                        <Select
                          {...p}
                          name="departmentId"
                          value={departmentId}
                          onChange={(e) => setDepartmentId(e.target.value)}
                          required={withLogin}
                          data-person-field="departmentId"
                        >
                          <option value="">{t('empUnset')}</option>
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {orgUnitDisplayName(d, language) ??
                                t('commonNameNotResolved')}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                    <Field label={t('empBranch')} name="branchId">
                      {(p) => (
                        <Select
                          {...p}
                          name="branchId"
                          value={branchId}
                          onChange={(e) => setBranchId(e.target.value)}
                          required={withLogin}
                          data-person-field="branchId"
                        >
                          <option value="">{t('empUnset')}</option>
                          {branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {orgUnitDisplayName(b, language) ??
                                t('commonNameNotResolved')}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                  </section>
                ) : null}

                {canIssueLogin ? (
                  <section style={sectionStyle} data-account-section>
                    <h3>{t('empAccountHeading')}</h3>
                    {/*
                      ⚠️ THE TICK BOXES KEEP THEIR OWN `<label>` SHAPE rather than becoming
                      `Field`s: a `Field` draws its label ABOVE the control, and a tick box reads
                      as its label's subject only when the words sit beside it.
                    */}
                    <label style={checkboxRowStyle}>
                      <input
                        type="checkbox"
                        checked={withLogin}
                        onChange={(e) => setWithLogin(e.target.checked)}
                        data-give-login
                      />
                      {t('empGiveLogin')}
                    </label>
                    <p style={hintStyle}>{t('empGiveLoginHint')}</p>

                    {withLogin && !orgUnitsReady ? (
                      // Not a silent disable: an account needs both org units and the sentence says
                      // where to get them. A refusal that does not name the way forward is the shape
                      // the owner met as "the button is broken".
                      <p role="alert" style={errorStyle} data-account-blocked>
                        {t('empAccountNeedsOrgUnits')}{' '}
                        <Link href="/settings/org-units">
                          {t('empOrgUnitsLink')}
                        </Link>
                      </p>
                    ) : null}

                    {withLogin ? (
                      <>
                        <Field label={t('empAccountEmail')} name="email">
                          {(p) => (
                            <TextInput
                              {...p}
                              name="email"
                              type="email"
                              dir="ltr"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              required
                              data-account-field="email"
                            />
                          )}
                        </Field>
                        <Field label={t('empTempPassword')} name="password">
                          {(p) => (
                            <TextInput
                              {...p}
                              name="password"
                              type="password"
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              required
                              minLength={12}
                              data-account-field="password"
                            />
                          )}
                        </Field>
                        <p style={hintStyle}>{t('empTempPasswordHint')}</p>

                        <fieldset style={rolesFieldsetStyle}>
                          <legend>{t('empRolesHeading')}</legend>
                          <p style={hintStyle}>{t('empRolesHint')}</p>
                          {roles.length === 0 ? (
                            <p style={hintStyle}>{t('empRolesNone')}</p>
                          ) : (
                            roles.map((r) => (
                              <label key={r.id} style={checkboxRowStyle}>
                                <input
                                  type="checkbox"
                                  checked={roleIds.includes(r.id)}
                                  onChange={(e) =>
                                    setRoleIds((prev) =>
                                      e.target.checked
                                        ? [...prev, r.id]
                                        : prev.filter((id) => id !== r.id),
                                    )
                                  }
                                  data-account-role={r.id}
                                />
                                {r.name}
                              </label>
                            ))
                          )}
                        </fieldset>

                        <Field
                          label={t('empRegistrationType')}
                          name="registrationType"
                        >
                          {(p) => (
                            <Select
                              {...p}
                              name="registrationType"
                              value={registrationType}
                              onChange={(e) =>
                                setRegistrationType(
                                  e.target.value === 'WINDOWS'
                                    ? 'WINDOWS'
                                    : 'DEFAULT',
                                )
                              }
                              data-account-field="registrationType"
                            >
                              <option value="DEFAULT">
                                {t('empRegistrationDefault')}
                              </option>
                              <option value="WINDOWS">
                                {t('empRegistrationWindows')}
                              </option>
                            </Select>
                          )}
                        </Field>
                        <p style={hintStyle}>{t('empRegistrationHint')}</p>
                      </>
                    ) : null}
                  </section>
                ) : (
                  // Said plainly rather than left blank: recording people is this role's job,
                  // issuing logins is not, and an absent control with no explanation reads as a
                  // missing feature.
                  <p style={hintStyle} data-no-login-permission>
                    {reducedCapability(
                      t,
                      'empLoginCanAct',
                      'empLoginCannotAct',
                      'user.manage',
                    )}
                  </p>
                )}

                {createError ? <ErrorState title={createError} /> : null}
                {/* ⛔ THE SUCCESS SENTENCE IS NOT HERE ANY MORE — walk finding A16. It rendered
                    below the submit button of a panel that stayed open, which is the one place
                    the reader who pressed save was not looking. It is in the list's `above` slot
                    now. ⚠️ `createError` STAYS: a refusal belongs beside the form it refused,
                    because the reader has to correct something in it. */}
                <Button
                  type="submit"
                  variant="primary"
                  loading={busy}
                  disabled={withLogin && !orgUnitsReady}
                >
                  {withLogin ? t('empSubmitWithLogin') : t('empSubmitButton')}
                </Button>
              </Form>
            ),
          },
          labels: {
            name: t('empColName'),
            /* ⛔ NO `stage`, NO `daysInStage` AND NO `action`: an employee is serving or
               terminated, which the last column carries, and the row's own NAME is the link to
               their file. */
            empty: t('empNone'),
            stripLabel: t('empHeading'),
            terminalStripLabel: t('empHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('empLoading'),
          },
        }}
      />
    </main>
  );
}
