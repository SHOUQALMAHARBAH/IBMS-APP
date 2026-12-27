'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { ApiError } from '../../../lib/auth/api-client';
import { useLanguage } from '../../../lib/i18n/language-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate } from '../../../lib/i18n/format';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import { AmlInstructionFigures } from '../../../components/module15/AmlInstructionFigures';
import type { TranslationKey } from '../../../lib/i18n/translations';
import {
  AML_OFFICER_ROLES,
  designateOfficer,
  downloadAssessmentPaper,
  downloadOfficerPaper,
  getAmlAssessments,
  getAmlOfficers,
  getAssignableUsers,
  recordAssessment,
  recordAssessmentSubmission,
  updateOfficer,
  type AmlAssessment,
  type AmlAssessments,
  type AmlOfficer,
  type AmlOfficerRole,
  type AmlOfficers,
  type AssignableUser,
  type OfficerEndMissingFact,
  type OfficerMissingFact,
} from '../../../lib/aml-program/aml-program-api';
import {
  Badge,
  Button,
  DateField,
  EmptyState,
  ErrorState,
  Field,
  Form,
  Note,
  Select,
  SidePanel,
  SkeletonList,
  TextInput,
} from '../../../components/ui';
import { SettingsPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../../../components/claim/claim-follow.styles';
import { brPanelStackStyle } from '../../../components/broker-relations/broker-relations.styles';
import {
  PaperButton,
  PaperField,
  withoutPlusSign,
} from '../../../components/broker-relations/shared';

/*
 * MODULE 15 items 12 and 15 — the notification officer and his deputy (AML Instructions 2/2016
 * art. 15 as amended) and the yearly risk assessment report (art. 13/د).
 *
 * ⛔ NOTHING HERE BLOCKS. An office with no officer, no deputy, no non-objection or no report
 * SAYS so, in a sentence, and every other screen goes on working.
 */

type Tab = 'officers' | 'assessments' | 'figures';
type Panel =
  | { kind: 'designate' }
  | { kind: 'facts'; row: AmlOfficer }
  | { kind: 'assessment' }
  | { kind: 'submission'; row: AmlAssessment }
  | null;

const ROLE_LABEL: Record<AmlOfficerRole, TranslationKey> = {
  OFFICER: 'm15pRoleOfficer',
  DEPUTY: 'm15pRoleDeputy',
};
const MISSING_LABEL: Record<
  OfficerMissingFact | OfficerEndMissingFact,
  TranslationKey
> = {
  NON_OBJECTION: 'm15pMissingNonObjection',
  UNIT_NOTICE: 'm15pMissingUnit',
  CENTRAL_BANK_NOTICE: 'm15pMissingCbj',
  END_NON_OBJECTION: 'm15pMissingEndNonObjection',
  END_UNIT_NOTICE: 'm15pMissingEndUnit',
  END_CENTRAL_BANK_NOTICE: 'm15pMissingEndCbj',
};

interface Draft {
  role: AmlOfficerRole;
  userId: string;
  startedOn: string;
  cbjNonObjectionOn: string;
  unitNotifiedOn: string;
  cbjNotifiedOn: string;
  endedOn: string;
  endNonObjectionOn: string;
  endUnitNotifiedOn: string;
  endCbjNotifiedOn: string;
  periodFrom: string;
  periodTo: string;
  approvedByName: string;
  approvedOn: string;
  submittedOn: string;
}
const EMPTY_DRAFT: Draft = {
  role: 'OFFICER',
  userId: '',
  startedOn: '',
  cbjNonObjectionOn: '',
  unitNotifiedOn: '',
  cbjNotifiedOn: '',
  endedOn: '',
  endNonObjectionOn: '',
  endUnitNotifiedOn: '',
  endCbjNotifiedOn: '',
  periodFrom: '',
  periodTo: '',
  approvedByName: '',
  approvedOn: '',
  submittedOn: '',
};

export default function AmlProgramPage() {
  const { user } = useAuth();
  const { t, language } = useLanguage();

  const canManage = hasPermission(user, 'aml.program.manage');
  const canRead = canManage || hasPermission(user, 'aml.program.read');

  const [tab, setTab] = useState<Tab>('officers');
  const [officers, setOfficers] = useState<AmlOfficers | null>(null);
  const [officersError, setOfficersError] = useState<string | null>(null);
  const [assessments, setAssessments] = useState<AmlAssessments | null>(null);
  const [assessmentsError, setAssessmentsError] = useState<string | null>(null);
  const [users, setUsers] = useState<AssignableUser[] | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [file, setFile] = useState<File | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refusalOr = useCallback(
    (err: unknown) =>
      err instanceof ApiError && err.status === 403
        ? permissionRefusalAnyOf(t, 'm15pRefusalAct', [
            'aml.program.read',
            'aml.program.manage',
          ])
        : actionErrorText(err, t, 'm15pLoadError'),
    [t],
  );

  /* Each tab is read on its own: one list failing never empties the other. */
  const loadOfficers = useCallback(async () => {
    try {
      setOfficers(await getAmlOfficers());
      setOfficersError(null);
    } catch (err) {
      setOfficersError(refusalOr(err));
    }
  }, [refusalOr]);
  const loadAssessments = useCallback(async () => {
    try {
      setAssessments(await getAmlAssessments());
      setAssessmentsError(null);
    } catch (err) {
      setAssessmentsError(refusalOr(err));
    }
  }, [refusalOr]);

  useEffect(() => {
    if (!canRead) return;
    void (async () => {
      if (tab === 'officers') await loadOfficers();
      else if (tab === 'assessments') await loadAssessments();
      // The third tab reads its own figures: nothing on it is the office's to save.
    })();
  }, [canRead, tab, loadOfficers, loadAssessments]);

  if (!user) return null;

  if (!canRead) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm15pRefusalAct', [
            'aml.program.read',
            'aml.program.manage',
          ])}
        />
      </main>
    );
  }

  const set = (part: Partial<Draft>) => setDraft((d) => ({ ...d, ...part }));
  const date = (iso: string | null) =>
    iso === null ? t('m15pNotRecorded') : formatDate(iso, language);
  const personName = (row: AmlOfficer) =>
    row.user.name ?? t('m15pUnknownPerson');

  function open(next: Exclude<Panel, null>) {
    setPanelError(null);
    setMessage(null);
    setFile(null);
    setDraft(EMPTY_DRAFT);
    setPanel(next);
    if (next.kind === 'designate' && users === null) {
      getAssignableUsers()
        .then(setUsers)
        .catch((err: unknown) =>
          setPanelError(actionErrorText(err, t, 'm15pLoadError')),
        );
    }
  }

  async function save() {
    if (panel === null) return;
    setBusy(true);
    setPanelError(null);
    try {
      if (panel.kind === 'designate') {
        setOfficers(
          await designateOfficer(
            {
              role: draft.role,
              userId: draft.userId,
              startedOn: draft.startedOn,
              cbjNonObjectionOn: draft.cbjNonObjectionOn || undefined,
              unitNotifiedOn: draft.unitNotifiedOn || undefined,
              cbjNotifiedOn: draft.cbjNotifiedOn || undefined,
            },
            file,
          ),
        );
      } else if (panel.kind === 'facts') {
        setOfficers(
          await updateOfficer(
            panel.row.id,
            panel.row.updatedAt,
            {
              cbjNonObjectionOn: draft.cbjNonObjectionOn || undefined,
              unitNotifiedOn: draft.unitNotifiedOn || undefined,
              cbjNotifiedOn: draft.cbjNotifiedOn || undefined,
              endedOn: draft.endedOn || undefined,
              endNonObjectionOn: draft.endNonObjectionOn || undefined,
              endUnitNotifiedOn: draft.endUnitNotifiedOn || undefined,
              endCbjNotifiedOn: draft.endCbjNotifiedOn || undefined,
            },
            file,
          ),
        );
      } else if (panel.kind === 'assessment') {
        setAssessments(
          await recordAssessment(
            {
              periodFrom: draft.periodFrom,
              periodTo: draft.periodTo,
              approvedByName: draft.approvedByName.trim(),
              approvedOn: draft.approvedOn,
              submittedOn: draft.submittedOn || undefined,
            },
            file,
          ),
        );
      } else {
        setAssessments(
          await recordAssessmentSubmission(panel.row.id, draft.submittedOn),
        );
      }
      setPanel(null);
      setMessage(t('m15pSaved'));
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm15pActionError'));
    } finally {
      setBusy(false);
    }
  }

  // ── the officers tab ──────────────────────────────────────────────────────────────────────

  function missingList(row: AmlOfficer) {
    const missing = [...row.missing, ...row.endMissing];
    if (missing.length === 0) return null;
    return (
      <div data-missing={row.id}>
        <p style={cfQuietStyle}>{t('m15pMissingHeading')}</p>
        <ul style={cfListStyle}>
          {missing.map((fact) => (
            <li key={fact} style={cfQuietStyle} data-missing-fact={fact}>
              {t(MISSING_LABEL[fact])}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  function officerCard(row: AmlOfficer) {
    return (
      <li key={row.id} style={cfCardStyle} data-officer={row.id}>
        <div style={cfRowStyle}>
          <h3 style={cfHeadingStyle}>
            <bdi>{personName(row)}</bdi>
          </h3>
          <Badge tone={row.endedOn === null ? 'brand' : 'neutral'}>
            {t(ROLE_LABEL[row.role])}
          </Badge>
        </div>
        <p style={cfLineStyle}>
          {row.endedOn === null
            ? t('m15pStartedSince', { التاريخ: date(row.startedOn) })
            : t('m15pHistoryPeriod', {
                من: date(row.startedOn),
                إلى: date(row.endedOn),
              })}
        </p>
        {row.cbjNonObjectionOn ? (
          <p style={cfQuietStyle}>
            {t('m15pFactNonObjection', {
              التاريخ: date(row.cbjNonObjectionOn),
            })}
          </p>
        ) : null}
        {row.unitNotifiedOn ? (
          <p style={cfQuietStyle}>
            {t('m15pFactUnit', { التاريخ: date(row.unitNotifiedOn) })}
          </p>
        ) : null}
        {row.cbjNotifiedOn ? (
          <p style={cfQuietStyle}>
            {t('m15pFactCbj', { التاريخ: date(row.cbjNotifiedOn) })}
          </p>
        ) : null}
        {missingList(row)}
        <div style={cfRowStyle}>
          {row.nonObjectionPaper ? (
            <PaperButton
              paper={{
                documentId: row.id,
                fileName: row.nonObjectionPaper.fileName ?? 'paper',
              }}
              label={t('m15pOpenPaper')}
              fetchPaper={downloadOfficerPaper}
              testId={`aml-officer-paper-${row.id}`}
            />
          ) : null}
          {canManage ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => open({ kind: 'facts', row })}
              data-testid={`aml-officer-facts-${row.id}`}
            >
              {t('m15pCompleteFacts')}
            </Button>
          ) : null}
        </div>
      </li>
    );
  }

  function vacancy(role: AmlOfficerRole) {
    return (
      <li key={role} data-vacant={role}>
        <Note tone="warning">
          {t(role === 'OFFICER' ? 'm15pNoOfficer' : 'm15pNoDeputy')}{' '}
          {t(canManage ? 'm15pNoOfficerNext' : 'm15pNoOfficerNextReader')}
        </Note>
      </li>
    );
  }

  const officersBody = officersError ? (
    <ErrorState title={officersError} />
  ) : officers === null ? (
    <SkeletonList rows={2} label={t('commonLoading')} />
  ) : (
    <>
      <ul style={cfListStyle} data-testid="aml-officers-in-post">
        {officers.inPost.officer
          ? officerCard(officers.inPost.officer)
          : vacancy('OFFICER')}
        {officers.inPost.deputy
          ? officerCard(officers.inPost.deputy)
          : vacancy('DEPUTY')}
      </ul>
      {officers.history.length > 0 ? (
        <section style={brPanelStackStyle} data-testid="aml-officers-history">
          <h2 style={cfHeadingStyle}>{t('m15pHistoryHeading')}</h2>
          <ul style={cfListStyle}>{officers.history.map(officerCard)}</ul>
        </section>
      ) : null}
    </>
  );

  // ── the assessments tab ───────────────────────────────────────────────────────────────────

  function nextNote(view: AmlAssessments) {
    const next = view.next;
    if (next.state === 'NEVER_RECORDED' || next.dueOn === null) {
      return (
        <Note
          tone="warning"
          data-testid="aml-assessment-next"
          data-next="never"
        >
          {t('m15pNextNever')} {canManage ? t('m15pNextNeverNext') : null}
        </Note>
      );
    }
    const params = { التاريخ: date(next.dueOn), الأيام: view.alertDays };
    return (
      <Note
        tone={next.alert ? 'warning' : 'info'}
        data-testid="aml-assessment-next"
        data-next={next.overdue ? 'overdue' : next.alert ? 'alert' : 'due'}
      >
        {t(
          next.overdue
            ? 'm15pNextOverdue'
            : next.alert
              ? 'm15pNextAlert'
              : 'm15pNextDue',
          params,
        )}{' '}
        {t('m15pNextRule')}
      </Note>
    );
  }

  const assessmentsBody = assessmentsError ? (
    <ErrorState title={assessmentsError} />
  ) : assessments === null ? (
    <SkeletonList rows={3} label={t('commonLoading')} />
  ) : (
    <>
      {nextNote(assessments)}
      {assessments.items.length === 0 ? (
        <EmptyState
          title={t('m15pNextNever')}
          description={canManage ? t('m15pNextNeverNext') : undefined}
          data-testid="aml-assessments-empty"
        />
      ) : (
        <ul style={cfListStyle} data-testid="aml-assessments-list">
          {assessments.items.map((row) => (
            <li key={row.id} style={cfCardStyle} data-assessment={row.id}>
              <div style={cfRowStyle}>
                <h3 style={cfHeadingStyle}>
                  {t('m15pPeriod', {
                    من: date(row.periodFrom),
                    إلى: date(row.periodTo),
                  })}
                </h3>
                <Badge tone={row.submittedOn ? 'success' : 'warning'}>
                  {row.submittedOn
                    ? t('m15pSubmittedLine', {
                        التاريخ: date(row.submittedOn),
                      })
                    : t('m15pNotSubmitted')}
                </Badge>
              </div>
              <p style={cfLineStyle}>
                {t('m15pApprovedLine', {
                  الاسم: row.approvedByName,
                  التاريخ: date(row.approvedOn),
                })}
              </p>
              <div style={cfRowStyle}>
                <PaperButton
                  paper={{
                    documentId: row.id,
                    fileName: row.paper.fileName ?? 'assessment',
                  }}
                  label={t('m15pOpenAssessment')}
                  fetchPaper={downloadAssessmentPaper}
                  testId={`aml-assessment-paper-${row.id}`}
                />
                {canManage && row.submittedOn === null ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => open({ kind: 'submission', row })}
                    data-testid={`aml-assessment-submit-${row.id}`}
                  >
                    {t('m15pRecordSubmission')}
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );

  // ── the panel ─────────────────────────────────────────────────────────────────────────────

  const dateBox = (
    key: keyof Draft,
    label: TranslationKey,
    options: { required?: boolean; hint?: TranslationKey; min?: string } = {},
  ) => (
    <DateField
      label={t(label)}
      name={key}
      value={draft[key]}
      onChange={(next) => set({ [key]: next } as Partial<Draft>)}
      notFuture
      required={options.required}
      min={options.min}
      hint={options.hint ? t(options.hint) : undefined}
      testId={`aml-field-${key}`}
    />
  );

  const submit = (
    <div>
      <Button
        type="submit"
        variant="primary"
        loading={busy}
        data-testid="aml-panel-save"
      >
        {t('commonSave')}
      </Button>
    </div>
  );

  const inPostFor = (role: AmlOfficerRole) =>
    role === 'OFFICER' ? officers?.inPost.officer : officers?.inPost.deputy;

  const panelLabels: Record<string, string> = {
    role: t('m15pRole'),
    userId: t('m15pPerson'),
    startedOn: t('m15pStartedOn'),
    cbjNonObjectionOn: t('m15pNonObjectionOn'),
    unitNotifiedOn: t('m15pUnitNotifiedOn'),
    cbjNotifiedOn: t('m15pCbjNotifiedOn'),
    endedOn: t('m15pEndedOn'),
    endNonObjectionOn: t('m15pEndNonObjectionOn'),
    endUnitNotifiedOn: t('m15pEndUnitNotifiedOn'),
    endCbjNotifiedOn: t('m15pEndCbjNotifiedOn'),
    periodFrom: t('m15pPeriodFrom'),
    periodTo: t('m15pPeriodTo'),
    approvedByName: t('m15pApprovedByName'),
    approvedOn: t('m15pApprovedOn'),
    submittedOn: t('m15pSubmittedOn'),
    file: t('m15pNonObjectionFile'),
  };

  const panelBody =
    panel === null ? null : panel.kind === 'designate' ? (
      <Form
        labels={panelLabels}
        style={cfFormStyle}
        onValidSubmit={() => void save()}
      >
        <Field label={t('m15pRole')} name="role" required>
          {(props) => (
            <Select
              {...props}
              name="role"
              required
              value={draft.role}
              onChange={(e) => set({ role: e.target.value as AmlOfficerRole })}
              data-testid="aml-field-role"
            >
              {AML_OFFICER_ROLES.map((role) => (
                <option key={role} value={role}>
                  {t(ROLE_LABEL[role])}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {inPostFor(draft.role) ? (
          <Note tone="warning" data-testid="aml-replace-warning">
            {t('m15pReplaceWarning')}
          </Note>
        ) : null}
        <Field label={t('m15pPerson')} name="userId" required>
          {(props) => (
            <Select
              {...props}
              name="userId"
              required
              value={draft.userId}
              onChange={(e) => set({ userId: e.target.value })}
              data-testid="aml-field-userId"
            >
              <option value="">{t('m15pPersonChoose')}</option>
              {(users ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {dateBox('startedOn', 'm15pStartedOn', { required: true })}
        <Note tone="info">{t('m15pLaterHint')}</Note>
        {dateBox('cbjNonObjectionOn', 'm15pNonObjectionOn')}
        <PaperField
          label={t('m15pNonObjectionFile')}
          hint={t('m15pNonObjectionFileHint')}
          name="file"
          file={file}
          onChoose={setFile}
          testId="aml-field-file"
        />
        {dateBox('unitNotifiedOn', 'm15pUnitNotifiedOn')}
        {dateBox('cbjNotifiedOn', 'm15pCbjNotifiedOn')}
        {submit}
      </Form>
    ) : panel.kind === 'facts' ? (
      <Form
        labels={panelLabels}
        style={cfFormStyle}
        onValidSubmit={() => void save()}
      >
        <p style={cfLineStyle}>
          <bdi>{personName(panel.row)}</bdi>
          {' — '}
          {t(ROLE_LABEL[panel.row.role])}
        </p>
        {panel.row.cbjNonObjectionOn === null
          ? dateBox('cbjNonObjectionOn', 'm15pNonObjectionOn')
          : null}
        {panel.row.nonObjectionPaper === null ? (
          <PaperField
            label={t('m15pNonObjectionFile')}
            hint={t('m15pNonObjectionFileHint')}
            name="file"
            file={file}
            onChoose={setFile}
            testId="aml-field-file"
          />
        ) : null}
        {panel.row.unitNotifiedOn === null
          ? dateBox('unitNotifiedOn', 'm15pUnitNotifiedOn')
          : null}
        {panel.row.cbjNotifiedOn === null
          ? dateBox('cbjNotifiedOn', 'm15pCbjNotifiedOn')
          : null}
        {panel.row.endedOn === null
          ? dateBox('endedOn', 'm15pEndedOn', {
              hint: 'm15pEndedOnHint',
              min: panel.row.startedOn,
            })
          : null}
        {/* The end facts belong to an appointment that ended — or is being ended in this save. */}
        {panel.row.endedOn !== null || draft.endedOn !== '' ? (
          <>
            {panel.row.endNonObjectionOn === null
              ? dateBox('endNonObjectionOn', 'm15pEndNonObjectionOn')
              : null}
            {panel.row.endUnitNotifiedOn === null
              ? dateBox('endUnitNotifiedOn', 'm15pEndUnitNotifiedOn')
              : null}
            {panel.row.endCbjNotifiedOn === null
              ? dateBox('endCbjNotifiedOn', 'm15pEndCbjNotifiedOn')
              : null}
          </>
        ) : null}
        {submit}
      </Form>
    ) : panel.kind === 'assessment' ? (
      <Form
        labels={{ ...panelLabels, file: t('m15pAssessmentFile') }}
        style={cfFormStyle}
        onValidSubmit={() => void save()}
      >
        {dateBox('periodFrom', 'm15pPeriodFrom', { required: true })}
        {dateBox('periodTo', 'm15pPeriodTo', {
          required: true,
          min: draft.periodFrom || undefined,
        })}
        <PaperField
          label={t('m15pAssessmentFile')}
          hint={t('m15pAssessmentFileHint')}
          name="file"
          required
          file={file}
          onChoose={setFile}
          testId="aml-field-file"
        />
        <Field label={t('m15pApprovedByName')} name="approvedByName" required>
          {(props) => (
            <TextInput
              {...props}
              name="approvedByName"
              dir="auto"
              required
              maxLength={200}
              value={draft.approvedByName}
              onChange={(e) => set({ approvedByName: e.target.value })}
              data-testid="aml-field-approvedByName"
            />
          )}
        </Field>
        {dateBox('approvedOn', 'm15pApprovedOn', { required: true })}
        {dateBox('submittedOn', 'm15pSubmittedOn', {
          hint: 'm15pSubmittedOnHint',
          min: draft.approvedOn || undefined,
        })}
        {submit}
      </Form>
    ) : (
      <Form
        labels={panelLabels}
        style={cfFormStyle}
        onValidSubmit={() => void save()}
      >
        <p style={cfLineStyle}>
          {t('m15pPeriod', {
            من: date(panel.row.periodFrom),
            إلى: date(panel.row.periodTo),
          })}
        </p>
        <Note tone="info">{t('m15pSubmissionOnce')}</Note>
        {dateBox('submittedOn', 'm15pSubmittedOn', {
          required: true,
          min: panel.row.approvedOn,
        })}
        {submit}
      </Form>
    );

  const PANEL_HEADING: Record<Exclude<Panel, null>['kind'], TranslationKey> = {
    designate: 'm15pDesignationHeading',
    facts: 'm15pCompleteFactsHeading',
    assessment: 'm15pAssessmentHeading',
    submission: 'm15pRecordSubmissionHeading',
  };

  // The figures tab offers no create: its rows are the instructions', read and never edited here.
  const loaded =
    tab === 'officers'
      ? officers !== null
      : tab === 'assessments'
        ? assessments !== null
        : false;

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m15pHeading')}
        description={t('m15pIntro')}
        createAction={
          canManage && loaded ? (
            <Button
              variant="primary"
              onClick={() =>
                open({ kind: tab === 'officers' ? 'designate' : 'assessment' })
              }
              data-testid="aml-program-new"
            >
              {t(
                tab === 'officers' ? 'm15pNewDesignation' : 'm15pNewAssessment',
              )}
            </Button>
          ) : undefined
        }
        tabs={[
          // The first tab is two posts, not a collection; the second counts its reports.
          { key: 'officers', label: t('m15pTabOfficers'), count: null },
          {
            key: 'assessments',
            label: t('m15pTabAssessments'),
            count: assessments?.items.length ?? null,
          },
          { key: 'figures', label: t('m15pTabFigures'), count: null },
        ]}
        activeTab={tab}
        onSelectTab={(key) => {
          setMessage(null);
          setTab(key as Tab);
        }}
        tabStripLabel={t('m15pHeading')}
        data-testid="aml-program"
      >
        <div style={brPanelStackStyle} data-testid="aml-program-body">
          {message ? (
            <Note tone="info" role="status" data-testid="aml-program-message">
              {message}
            </Note>
          ) : null}
          {tab === 'officers' ? (
            officersBody
          ) : tab === 'assessments' ? (
            assessmentsBody
          ) : (
            <AmlInstructionFigures />
          )}
        </div>
      </SettingsPage>

      <SidePanel
        open={panel !== null}
        heading={
          panel === null
            ? withoutPlusSign(t('m15pNewDesignation'))
            : t(PANEL_HEADING[panel.kind])
        }
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        testId="aml-program-panel"
        error={panelError}
      >
        {panelBody}
      </SidePanel>
    </main>
  );
}
