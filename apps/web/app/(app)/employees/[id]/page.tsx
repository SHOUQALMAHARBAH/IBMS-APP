'use client';

import {
  dateFieldCellStyle,
  revocationChecklistRowStyle,
  revocationChecklistStateStyle,
  revocationChecklistStyle,
} from '../../../../components/ui/field.styles';
import {
  type CSSProperties,
  type FormEvent,
  useCallback,
  useEffect,
  useState,
} from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  completeDeprovisioningChecklist,
  completeTraining,
  getEmployee,
  recordTraining,
  revealEmployeeField,
  terminateEmployee,
  updateDeprovisioningChecklist,
  type EmployeeDetail,
} from '../../../../lib/supporting-operations/employee-api';
import {
  listBranches,
  listDepartments,
  listRoles,
  provisionUser,
  type OrgUnit,
  type RoleCatalogueEntry,
} from '../../../../lib/admin/user-admin-api';
import { ApiError, isPermissionRefused } from '../../../../lib/auth/api-client';
import { CorrectEmployeeRecord } from '../../../../components/supporting-operations/CorrectEmployeeRecord';
import Link from 'next/link';
import {
  hasAnyPermission,
  hasPermission,
} from '../../../../lib/auth/permissions';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import {
  successStyle,
} from '../../../../components/auth/auth-form.styles';
import {
  Button,
  Card,
  ConfirmButton,
  DateInput,
  ErrorState,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
  Form,
  Ltr,
} from '../../../../components/ui';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { RecordPage } from '../../../../components/templates';
import { usePublishRecordTrail } from '../../../../components/app/record-trail';
import { initialsFrom } from '../../../../lib/i18n/initials';
import {
  deprovisioningNoteStyle,
  listsMissingStyle,
} from '../../../../components/employee/employee.styles';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { formatDate, formatDateTime } from '../../../../lib/i18n/format';
import {
  loadIndependently,
  namedFailures,
} from '../../../../lib/load-independently';
import { FitnessTab } from '../../../../components/employee/FitnessTab';
import { LeavingTab } from '../../../../components/employee/LeavingTab';
import { CbjApprovalPanel } from '../../../../components/supporting-operations/CbjApprovalPanel';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { orgUnitDisplayName } from '../../../../lib/i18n/names';
import { Select } from '../../../../components/ui/Select';

const formStyle: CSSProperties = {
  margin: '1rem 0',
  display: 'grid',
  gap: 'var(--space-2)',
  maxWidth: '26rem',
};
const labelStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-1)',
};

/** MODULE 12 item 6 — a course's kind in words; one register holds the three. */
const TRAINING_KIND_KEY: Record<
  'PROFESSIONAL' | 'AML' | 'SECURITY_AWARENESS',
  TranslationKey
> = {
  PROFESSIONAL: 'm12TrainingKindProfessional',
  AML: 'm12TrainingKindAml',
  SECURITY_AWARENESS: 'm12TrainingKindSecurity',
};

export default function EmployeeDetailPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const params = useParams<{ id: string }>();
  const employeeId = params.id;

  const [employee, setEmployee] = useState<EmployeeDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [revealReason, setRevealReason] = useState('');
  const [revealedValue, setRevealedValue] = useState<string | null>(null);
  // Part 10.2. The national-ID reveal stopped riding on the permission that lets
  // you read an employee record: it is `employee.national-id.reveal`, held by
  // Compliance alone. Rendering the form to every reader would offer a control
  // that 403s on submit.
  const canRevealNationalId = hasPermission(
    user,
    'employee.national-id.reveal',
  );

  const [trainingName, setTrainingName] = useState('');
  const [trainingDueAt, setTrainingDueAt] = useState('');

  /**
   * GIVING A LOGIN TO SOMEONE ALREADY RECORDED.
   *
   * The account screen used to carry an employee PICKER for this. It is gone — a picker of existing
   * people could never contain the person being registered, which is the defect the unified form on
   * /employees fixes — so the second case, a person recorded weeks ago who now needs access, lives
   * here, on that person's own page. Same endpoint, employeeId instead of a person block.
   */
  const canIssueLogin = hasPermission(user, 'user.manage');
  const [showLoginForm, setShowLoginForm] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [departments, setDepartments] = useState<OrgUnit[]>([]);
  const [branches, setBranches] = useState<OrgUnit[]>([]);
  /* ITEM 8 — its own state. A refused picker list must not hide what the rest of the screen
   * has: this page is mostly a record somebody came to read. */
  const [listsMissing, setListsMissing] = useState<string | null>(null);
  const [departmentId, setDepartmentId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [roles, setRoles] = useState<RoleCatalogueEntry[]>([]);
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [loginMessage, setLoginMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /* MODULE 16 — a link names the tab it means (`?tab=leaving`); an unknown one opens the first. */
  const searchParams = useSearchParams();
  const [tab, setTab] = useState(searchParams.get('tab') ?? 'identity');
  /** The one refusal whose way forward is another tab of this very file. */
  const [workStillOpen, setWorkStillOpen] = useState(false);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  const load = useCallback(async () => {
    try {
      setEmployee(await getEmployee(employeeId));
      setLoadError(null);
    } catch (err) {
      setEmployee(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'empdRefusalAct', 'employee.read')
          : actionErrorText(err, t, 'empdLoadError'),
      );
    }
  }, [employeeId, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  // Only fetched once someone opens the login form: three requests nobody needs on a page that is
  // mostly read.
  //
  // ITEM 8 — three lists where one refusal used to empty all three. The role list is the one that
  // matters most here: with it gone the form cannot be submitted at all (a login needs a role), so
  // naming it is the difference between "ask for `role.read`" and a form that refuses silently.
  useEffect(() => {
    if (!user || !canIssueLogin || !showLoginForm) return;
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
        { key: 'roles', label: t('commonListRoles'), load: listRoles },
      ]);
      setDepartments((values.departments as OrgUnit[] | undefined) ?? []);
      setBranches((values.branches as OrgUnit[] | undefined) ?? []);
      // ACTIVE only: a retired role grants nothing, so offering one would hand the account a row
      // that reads as access and confers none.
      setRoles(
        ((values.roles as RoleCatalogueEntry[] | undefined) ?? []).filter(
          (entry) => entry.status === 'ACTIVE',
        ),
      );
      setListsMissing(
        failures.length === 0
          ? null
          : `${t('commonListsMissing')} ${namedFailures(failures)}`,
      );
    })();
  }, [user, canIssueLogin, showLoginForm, t]);

  async function onCreateLogin(e: FormEvent) {
    e.preventDefault();
    setActionError(null);
    setLoginMessage(null);
    if (roleIds.length === 0) {
      setActionError(t('empRoleRequired'));
      return;
    }
    setBusy(true);
    try {
      await provisionUser({
        email,
        password,
        departmentId,
        branchId,
        roleIds,
        // Links the account to THIS person. The display name comes from their record, so no fullName
        // is sent — and the API refuses one that disagrees with it.
        employeeId,
      });
      setLoginMessage(t('empdLoginCreated'));
      setShowLoginForm(false);
      setEmail('');
      setPassword('');
      setRoleIds([]);
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'empdLoginError'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function onReveal(e: FormEvent) {
    e.preventDefault();
    setActionError(null);
    try {
      const result = await revealEmployeeField(employeeId, revealReason);
      setRevealedValue(result.value);
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'empdRevealError'),
      );
    }
  }

  async function onRecordTraining(e: FormEvent) {
    e.preventDefault();
    setActionError(null);
    try {
      await recordTraining(employeeId, {
        trainingName,
        dueAt: trainingDueAt || undefined,
      });
      setTrainingName('');
      setTrainingDueAt('');
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'empdRecordTrainingError'),
      );
    }
  }

  async function onCompleteTraining(trainingId: string) {
    setActionError(null);
    try {
      await completeTraining(employeeId, trainingId);
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'empdCompleteTrainingError'),
      );
    }
  }

  async function onTerminate() {
    setActionError(null);
    try {
      await terminateEmployee(employeeId);
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'empdTerminateError'),
      );
    }
  }

  async function onTickChecklistItem(
    field:
      | 'systemAccessRevoked'
      | 'physicalAccessRevoked'
      | 'deviceReturned'
      | 'knowledgeTransferDone',
  ) {
    setActionError(null);
    setWorkStillOpen(false);
    try {
      await updateDeprovisioningChecklist(employeeId, { [field]: true });
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'empdChecklistUpdateError'),
      );
      setWorkStillOpen(
        err instanceof ApiError && err.code === 'LEAVING_WORK_STILL_OPEN',
      );
    }
  }

  async function onCompleteChecklist() {
    setActionError(null);
    try {
      await completeDeprovisioningChecklist(employeeId);
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'empdChecklistCompleteError'),
      );
    }
  }

  /*
   * 🔴 THE BACK AFFORDANCE IS THE SHELL'S BREADCRUMB — the `/rfqs/[id]` precedent. ⚠️ The trail
   * ENDS with this person, because `Breadcrumb` links a crumb only while it is not the last one:
   * the last crumb is the page the reader is on (182/6).
   */
  usePublishRecordTrail(
    employee
      ? [
          { label: t('navEmployees'), href: '/employees' },
          { label: employee.fullName },
        ]
      : [],
  );

  /*
   * THE FOUR PANES, AND ONE IS GATED.
   *
   * ⚠️ THE LOGIN AND TRAINING TABS ARE NOT GATED HERE, and that is deliberate: every control
   * inside them already gates ITSELF on the code its own act carries, and both panes show a
   * READ as well — whether this person has a login at all, and what training they have done.
   * Hiding the tab would hide the fact along with the act.
   *
   * ⛔ The de-provisioning tab IS gated, because it holds nothing but the checklist a reader
   * without `employee.deprovision` may not see — an empty tab beneath its own gate is decision
   * 170's defect.
   *
   * ⛔ `count: null` on three; the training tab carries its own length, being the one collection.
   */
  const canHandOver = hasPermission(user, 'employee.hand-over');
  const tabs = [
    { key: 'identity', label: t('empdIdentityTab'), count: null },
    { key: 'login', label: t('empdLoginHeading'), count: null },
    {
      key: 'training',
      label: t('empdTrainingHeading'),
      count: employee?.trainings.length ?? null,
    },
    /* MODULE 16 — two tabs, each only for who may read it (decision 182 ruling 6). */
    ...(hasPermission(user, 'employee.fitness.read')
      ? [{ key: 'fitness', label: t('m16eFitTab'), count: null }]
      : []),
    ...(canHandOver
      ? [{ key: 'leaving', label: t('m16eLvTab'), count: null }]
      : []),
    ...(employee?.deprovisioningChecklist
      ? [
          {
            key: 'deprovisioning',
            label: t('empdDeprovisioningHeading'),
            count: null,
          },
        ]
      : []),
  ];
  const activeTab = tabs.some((item) => item.key === tab) ? tab : tabs[0].key;

  /* On a phone the strip slides: a tab opened by a link is brought into it, never left outside. */
  useEffect(() => {
    if (!employee) return;
    document
      .querySelector(`[role="tab"][data-tab="${activeTab}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeTab, employee]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/* ITEM 8 — A REFUSED PICKER LIST MUST NOT HIDE WHAT THE REST OF THE SCREEN HAS.
          This page is mostly a record somebody came to READ, so a 403 on the department or
          branch list says so and leaves everything else standing.
          ⚠️ Restored after the `RecordPage` conversion dropped it — eslint named
          `listsMissing` as assigned-and-never-read, which is how a load-error sentence goes
          missing in a layout change. An unused helper after a move is a behaviour question. */}
      {listsMissing ? (
        <p role="status" data-lists-missing style={listsMissingStyle}>
          {listsMissing}
        </p>
      ) : null}
      {loadError ? <ErrorState title={loadError} /> : null}
      {actionError ? (
        <ErrorState
          title={actionError}
          action={
            workStillOpen && canHandOver ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setActionError(null);
                  setTab('leaving');
                }}
                data-testid="open-leaving-tab"
              >
                {t('m16eLvGoTo')}
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {employee ? (
        /*
         * `RecordPage` — owner decision 195 ruling 1. This was a `PageHeader` carrying the
         * SCREEN's name over FOUR stacked `<section>`s: the person, their login, their training
         * and their de-provisioning checklist — so an administrator answering one question
         * scrolled past three others on a 725-line page.
         *
         * 🔴 AND THE PAGE HEADER NAMED THE SCREEN, NOT THE PERSON — `empdHeading` is the register's
         * own word, so a reader on one employee's file read it above the record while the person's
         * name was an `<h2>` further down. The name is the head now.
         *
         * ⛔ THE NATIONAL ID STAYS IN THE PANE, which is a PDPL call rather than a layout one: it
         * is the most sensitive field on the screen and the head is what a reader lands on, so it
         * belongs beside the reveal control that governs it — not three facts along from a name.
         *
         * ⛔ AND THE STATUS BADGE IS `neutral` FOR BOTH STATES. A terminated employee is not an
         * alarm and an active one is not a success; the WORD is the fact, and a tone would assert
         * a judgement about somebody's employment that nobody has made.
         *
         * ⛔ AND NO JOURNEY: an employee has no path anybody walks them along.
         */
        <RecordPage
          monogram={initialsFrom(employee.fullName)}
          name={<bdi>{employee.fullName}</bdi>}
          status={{
            label: employee.terminationDate
              ? t('empdTerminatedOn', {
                  date: formatDate(employee.terminationDate, language),
                })
              : t('empdActive'),
            tone: 'neutral',
          }}
          facts={[
            { label: t('empdPositionLabel'), value: employee.position ?? '—' },
            {
              label: t('empdLicensedRoleLabel'),
              value: employee.licensedRole ?? '—',
            },
            {
              label: t('empdHireDateLabel'),
              value: employee.hireDate
                ? formatDate(employee.hireDate, language)
                : '—',
            },
          ]}
          primaryAction={
            hasPermission(user, 'access.request') &&
            employee.terminationDate === null ? (
              <Button
                variant="secondary"
                onClick={() => router.push(`/access-requests?ask=${employee.id}`)}
                data-testid="employee-ask-access"
              >
                {t('c1rAskForHim')}
              </Button>
            ) : null
          }
          moreActions={null}
          journey={[]}
          journeyLabels={null}
          tabs={tabs}
          activeTab={activeTab}
          onSelectTab={setTab}
          tabStripLabel={employee.fullName}
        >
          {activeTab === 'identity' ? (
            <div data-testid="employee-identity">
            {employee.givenName ? (
              <p>
                {t('empdGivenName')} <bdi>{employee.givenName}</bdi>
                {employee.fatherName ? (
                  <>
                    {' '}
                    — {t('empdFatherName')} <bdi>{employee.fatherName}</bdi>
                  </>
                ) : null}
                {employee.grandfatherName ? (
                  <>
                    {' '}
                    — {t('empdGrandfatherName')}{' '}
                    <bdi>{employee.grandfatherName}</bdi>
                  </>
                ) : null}{' '}
                — {t('empdFamilyName')} <bdi>{employee.familyName}</bdi>
              </p>
            ) : null}
            <p>
              {t('empdNationalIdLabel')} <Ltr>{employee.nationalId}</Ltr>
            </p>

            {/*
              Immediately under the fields it corrects. Gated internally on `employee.update`;
              a reader without it sees the record and no control, which is what this page already
              does with the reveal and the de-provisioning checklist.
            */}
            <CorrectEmployeeRecord
              employee={employee}
              onCorrected={() => void load()}
            />

            {/* Module 0 item (g). Beside the record it describes, and gated internally on
                `employee.update` the same way the correction form is: a reader without it sees the
                approval and no controls. */}
            <CbjApprovalPanel
              employeeId={employee.id}
              approval={employee.cbjApproval}
              onChanged={() => void load()}
            />

            {canRevealNationalId ? (
              <Form
                labels={{  }}
                onValidSubmit={onReveal} style={formStyle}>
                <h3>{t('empdRevealNationalId')}</h3>
                <label style={labelStyle}>
                  {t('empdRevealReason')}
                  <input
                    value={revealReason}
                    onChange={(e) => setRevealReason(e.target.value)}
                    required
                  />
                </label>
                <button type="submit">{t('empdReveal')}</button>
                {revealedValue ? (
                  <p>
                    {t('empdFullValue')} {revealedValue}
                  </p>
                ) : null}
              </Form>
            ) : null}

            {/*
              * OWNER MESSAGE 65 §2 — AN IRREVERSIBLE ACT ASKS FIRST.
              *
              * This was a bare `<button onClick={onTerminate}>`: one press ended somebody's
              * employment, revoked their system access and killed their sessions, with nothing
              * in between. ⚠️ The screen HAS a reason field — which is why a reason-based
              * matcher over this file reads «covered» — but it belongs to the de-provisioning
              * checklist further down, not to this control.
              */}
            {!employee.terminationDate ? (
              <ConfirmButton
                variant="secondary"
                onConfirm={onTerminate}
                triggerLabel={t('empdTerminateButton')}
                confirmLabel={t('empdTerminateButton')}
                cancelLabel={t('commonCancel')}
                heading={t('commonConfirmHeading')}
                body={t('empdTerminateButton')}
                irreversibleNote={t('commonIrreversible')}
                testId="employee-terminate"
              />
            ) : null}
            </div>
          ) : null}

          {activeTab === 'fitness' ? (
            <FitnessTab
              employeeId={employee.id}
              onOpenApproval={() => setTab('identity')}
            />
          ) : null}

          {activeTab === 'leaving' ? (
            <LeavingTab
              employeeId={employee.id}
              onChanged={() => void load()}
            />
          ) : null}

          {activeTab === 'login' ? (
            <div data-testid="employee-login" data-login-section>
            <h2>{t('empdLoginHeading')}</h2>
            {employee.account ? (
              // Names the account rather than offering another. User.employeeId is unique, so a
              // second login for the same person is not a thing to attempt and then be refused.
              <p data-existing-account={employee.account.id}>
                {t('empdLoginExists')}{' '}
                <Ltr>{employee.account.email}</Ltr>
              </p>
            ) : !canIssueLogin ? (
              <p
                style={{ color: 'var(--ink-secondary)' }}
                data-login-not-permitted
              >
                {permissionRefusal(t, 'empdLoginRefusalAct', 'user.manage')}
              </p>
            ) : !showLoginForm ? (
              <>
                <p style={{ color: 'var(--ink-secondary)' }}>
                  {t('empdLoginNone')}
                </p>
                <button
                  type="button"
                  onClick={() => setShowLoginForm(true)}
                  data-open-login-form
                >
                  {t('empdLoginButton')}
                </button>
              </>
            ) : (
              <Form
                labels={{  }}
                onValidSubmit={onCreateLogin} style={formStyle}>
                <label style={labelStyle}>
                  {t('empAccountEmail')}
                  <input
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    data-account-field="email"
                  />
                </label>
                <label style={labelStyle}>
                  {t('empTempPassword')}
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={12}
                    data-account-field="password"
                  />
                </label>
                <label style={labelStyle}>
                  {t('empDepartment')}
                  <Select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    required
                    data-account-field="departmentId"
                  >
                    <option value="">{t('empUnset')}</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {orgUnitDisplayName(d, language) ?? t('commonNameNotResolved')}
                      </option>
                    ))}
                  </Select>
                </label>
                <label style={labelStyle}>
                  {t('empBranch')}
                  <Select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    required
                    data-account-field="branchId"
                  >
                    <option value="">{t('empUnset')}</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {orgUnitDisplayName(b, language) ?? t('commonNameNotResolved')}
                      </option>
                    ))}
                  </Select>
                </label>
                <fieldset
                  style={{
                    border: '1px solid var(--border-subtle)',
                    padding: '0.5rem',
                  }}
                >
                  <legend>{t('empRolesHeading')}</legend>
                  {roles.length === 0 ? (
                    <p style={{ color: 'var(--ink-secondary)', margin: 0 }}>
                      {t('empRolesNone')}
                    </p>
                  ) : (
                    roles.map((r) => (
                      <label
                        key={r.id}
                        style={{
                          display: 'flex',
                          gap: 'var(--space-2)',
                          alignItems: 'center',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={roleIds.includes(r.id)}
                          onChange={(ev) =>
                            setRoleIds((prev) =>
                              ev.target.checked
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
                <button type="submit" disabled={busy} data-submit-login>
                  {t('empdLoginSubmit')}
                </button>
              </Form>
            )}
            {loginMessage ? (
              <p role="status" style={successStyle}>
                {loginMessage}
              </p>
            ) : null}
            </div>
          ) : null}

          {activeTab === 'training' ? (
            <div data-testid="employee-training">
            <h2>{t('empdTrainingHeading')}</h2>
            {hasAnyPermission(user, ['training.read', 'training.record']) ? (
              <p>
                <Link href="/training">{t('m12TrainingRegisterLink')}</Link>
              </p>
            ) : null}
            <Form
              labels={{  }}
              onValidSubmit={onRecordTraining} style={formStyle}>
              <h3>{t('empdAssignTrainingHeading')}</h3>
              <label style={labelStyle}>
                {t('empdTrainingName')}
                <input
                  value={trainingName}
                  onChange={(e) => setTrainingName(e.target.value)}
                  required
                />
              </label>
              {/* Walk finding A17 — a ten-character date does not need 26rem. */}
              <label style={dateFieldCellStyle}>
                {t('empdTrainingDueDate')}
                <DateInput
                  value={trainingDueAt}
                  onChange={(e) => setTrainingDueAt(e.target.value)}
                />
              </label>
              <button type="submit">{t('empdAssignButton')}</button>
            </Form>

            {employee.trainings.length === 0 ? (
              <p style={{ color: 'var(--ink-secondary)' }}>
                {t('empdNoTraining')}
              </p>
            ) : (
              <Card padded={false}>
            <Table>
                <thead>
                  <tr>
                    <Th>{t('empdColTraining')}</Th>
                    {/* MODULE 12 item 6 — one register: every course says its kind and hours. */}
                    <Th>{t('m12TrainingKindCol')}</Th>
                    <Th>{t('m12TrainingHoursCol')}</Th>
                    <Th>{t('empdColDue')}</Th>
                    <Th>{t('empdColCompleted')}</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {employee.trainings.map((training) => (
                    <Tr key={training.id}>
                      <Td>{training.trainingName}</Td>
                      <Td data-training-kind={training.kind ?? 'SECURITY_AWARENESS'}>
                        {t(TRAINING_KIND_KEY[training.kind ?? 'SECURITY_AWARENESS'])}
                      </Td>
                      <Td>
                        {training.hours ? (
                          <Ltr>{training.hours}</Ltr>
                        ) : (
                          t('m12TrainingHoursNotRecorded')
                        )}
                      </Td>
                      <Td>
                        {training.dueAt ? formatDate(training.dueAt, language) : '—'}
                      </Td>
                      <Td>
                        {training.completedAt ? formatDate(training.completedAt, language) : '—'}
                      </Td>
                      <Td>
                        {!training.completedAt ? (
                          <button
                            type="button"
                            onClick={() => onCompleteTraining(training.id)}
                          >
                            {t('empdMarkComplete')}
                          </button>
                        ) : null}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
          </Card>
            )}
            </div>
          ) : null}

          {activeTab === 'deprovisioning' && employee.deprovisioningChecklist ? (
            <div data-testid="employee-deprovisioning">
              <h2>{t('empdDeprovisioningHeading')}</h2>
              <p style={deprovisioningNoteStyle}>
                {t('empdDeprovisioningTriggered', {
                  at: formatDateTime(
                    employee.deprovisioningChecklist.triggeredAt,
                    language,
                  ),
                })}
              </p>
              {/*
                🔴 WALK FINDING S5 — NOT BARE DOTS, AND «تم» NO LONGER TRAILS AN ITEM THAT IS
                NOT DONE.
                ══════════════════════════════════════════════════════════════════════════

                This was a `<ul>` of `<li>`s with the browser's own bullets, each reading
                «{the item} {«نعم» or a «علّم كمنجَز» button}». Two things were wrong at once:
                a revocation checklist is a record an auditor reads, drawn as a bulleted
                paragraph; and the state word sat AFTER the item's name, so a reader scanning
                the column met a word at the end of every line whether or not the thing had
                happened.

                ⟶ The STATE comes first, in its own cell, and it is the shipped state word —
                  «تمّت» where the item carries a timestamp and «لم تبدأ» where it does not.
                  The ACT is a named button in its own cell, so a row that still needs work
                  says so twice: once as a state, once as something to press.

                ⛔ NO NEW WORD. `commonStageDone` and `commonStageTodo` are what every journey
                bar in this product already uses for this exact distinction, and `empdMarkDone`
                is this screen's own act.

                ⚠️ AND `at` IS THE TIMESTAMP, NOT A BOOLEAN: the columns are nullable, and a
                `Boolean(…)` here would be a second reading of a fact the row already holds.
              */}
              <ul style={revocationChecklistStyle} data-revocation-checklist="">
                {(
                  [
                  {
                    name: t('empdSystemAccessRevoked'),
                    at: employee.deprovisioningChecklist.systemAccessRevokedAt,
                    field: 'systemAccessRevoked' as const,
                  },
                  {
                    name: t('empdPhysicalAccessRevoked'),
                    at: employee.deprovisioningChecklist.physicalAccessRevokedAt,
                    field: 'physicalAccessRevoked' as const,
                  },
                  {
                    name: t('empdDeviceReturned'),
                    at: employee.deprovisioningChecklist.deviceReturnedAt,
                    field: 'deviceReturned' as const,
                  },
                  {
                    name: t('empdKnowledgeTransferDone'),
                    at: employee.deprovisioningChecklist.knowledgeTransferDoneAt,
                    field: 'knowledgeTransferDone' as const,
                  },
                  ] as const
                ).map((item) => (
                  <li key={item.field} style={revocationChecklistRowStyle}>
                    <span
                      style={revocationChecklistStateStyle}
                      data-revocation-state={item.at ? "done" : "todo"}
                    >
                      {item.at ? t('commonStageDone') : t('commonStageTodo')}
                    </span>
                    <span>{item.name}</span>
                    {item.at ? null : (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => onTickChecklistItem(item.field)}
                      >
                        {t('empdMarkDone')}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
              {employee.deprovisioningChecklist.completedAt ? (
                <p>
                  {t('m16eChecklistCompleted', {
                    التاريخ: formatDateTime(
                      employee.deprovisioningChecklist.completedAt,
                      language,
                    ),
                  })}
                </p>
              ) : (
                <button type="button" onClick={onCompleteChecklist}>
                  {t('empdCompleteChecklist')}
                </button>
              )}
            </div>
          ) : null}
        </RecordPage>
      ) : loadError ? null : (
        /* ONE OF THE FOUR STATES the frontend directive requires, and it was dropped by the
           first draft of this conversion — eslint named `SkeletonList` as an unused import,
           which is the only reason it was noticed. Guarded on `loadError` so a refusal and a
           «loading» line never appear together. */
        <SkeletonList rows={4} label={t('empdLoading')} />
      )}
    </main>
  );
}
