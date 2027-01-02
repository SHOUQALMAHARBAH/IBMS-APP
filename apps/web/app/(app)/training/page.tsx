'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { useLanguage } from '../../../lib/i18n/language-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { legalFigureText } from '../../../lib/legal-value/legal-value-unit';
import { formatDate, formatNumber } from '../../../lib/i18n/format';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../lib/i18n/translations';
import {
  TRAINING_KINDS,
  downloadTrainingCertificate,
  getTrainingRegister,
  recordTrainingCourse,
  withdrawTrainingCourse,
  type TrainingCourse,
  type TrainingKind,
  type TrainingPerson,
  type TrainingRegister,
} from '../../../lib/regulatory-returns/regulatory-returns-api';
import {
  Badge,
  Button,
  DateField,
  EmptyState,
  ErrorState,
  Field,
  Form,
  Note,
  PickList,
  Select,
  SidePanel,
  SkeletonList,
  TextArea,
  TextInput,
  type BadgeTone,
} from '../../../components/ui';
import { FieldError } from '../../../components/ui/Field';
import { SettingsPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  cfCardStyle,
  cfFormStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../../../components/claim/claim-follow.styles';
import { brPanelStackStyle } from '../../../components/broker-relations/broker-relations.styles';
import {
  PaperField,
  withoutPlusSign,
} from '../../../components/broker-relations/shared';
import { StoredFileButton } from '../../../components/module12/Module12bShared';
import {
  m12bHeadStyle,
  m12bNameStyle,
  m12bNarrowFieldStyle,
  m12bPickFieldStyle,
  m12bPickLabelRowStyle,
  m12bPickLabelStyle,
  m12bRequiredMarkStyle,
  m12bWithdrawnTitleStyle,
} from '../../../components/module12/module12b.styles';

/*
 * MODULE 12 part 2 — the ONE training register: professional training, anti-money-laundering and
 * security awareness, with each person's hours of the calendar year against the figure the
 * instructions state (CBJ Instructions 9/2026 art. 15/ل).
 *
 * ⛔ NOTHING HERE BLOCKS. A year that ended short is DECLARED on the person's row and every
 * other screen goes on working.
 *
 * The figure and its article are the api's (the legal-values register): this screen states
 * neither. Where no figure was in force for the year, it says so and counts nobody short.
 */

const YEARS_SHOWN = 5;

const KIND_LABEL: Record<TrainingKind, TranslationKey> = {
  PROFESSIONAL: 'm12bTrKindProfessional',
  AML: 'm12bTrKindAml',
  SECURITY_AWARENESS: 'm12bTrKindSecurity',
};

type PersonState =
  'NOT_ASKED' | 'NO_FIGURE' | 'ENDED' | 'ALERT' | 'SHORT' | 'COMPLETE';

const STATE_LABEL: Record<PersonState, TranslationKey> = {
  NOT_ASKED: 'm12bTrStateNotAsked',
  NO_FIGURE: 'm12bTrStateNoFigure',
  ENDED: 'm12bTrStateEnded',
  ALERT: 'm12bTrStateAlert',
  SHORT: 'm12bTrStateShort',
  COMPLETE: 'm12bTrStateComplete',
};
const STATE_TONE: Record<PersonState, BadgeTone> = {
  NOT_ASKED: 'neutral',
  NO_FIGURE: 'neutral',
  ENDED: 'danger',
  ALERT: 'warning',
  SHORT: 'warning',
  COMPLETE: 'success',
};

function stateOf(person: TrainingPerson): PersonState {
  if (!person.asked) return 'NOT_ASKED';
  const standing = person.standing;
  if (standing === null) return 'NO_FIGURE';
  if (standing.yearEndedShort) return 'ENDED';
  if (standing.alert) return 'ALERT';
  if (standing.short) return 'SHORT';
  return 'COMPLETE';
}

type Panel = { kind: 'create' } | { kind: 'person'; employeeId: string } | null;

interface Draft {
  employeeId: string;
  kind: TrainingKind;
  title: string;
  provider: string;
  startsOn: string;
  endsOn: string;
  hours: string;
  content: string;
}
const EMPTY_DRAFT: Draft = {
  employeeId: '',
  kind: 'PROFESSIONAL',
  title: '',
  provider: '',
  startsOn: '',
  endsOn: '',
  hours: '',
  content: '',
};

export default function TrainingPage() {
  const { user } = useAuth();
  const { t, language } = useLanguage();

  const canRecord = hasPermission(user, 'training.record');
  const canRead = canRecord || hasPermission(user, 'training.read');

  const [thisYear] = useState(() => new Date().getFullYear());
  const [year, setYear] = useState(thisYear);
  const [register, setRegister] = useState<TrainingRegister | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [file, setFile] = useState<File | null>(null);
  const [askedToSave, setAskedToSave] = useState(false);
  const [withdrawing, setWithdrawing] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [panelError, setPanelError] = useState<string | null>(null);
  const [panelMessage, setPanelMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  /* A slow answer for a year the reader has already left must not replace the year on screen. */
  const asked = useRef(0);

  const load = useCallback(
    async (forYear: number) => {
      const mine = (asked.current += 1);
      try {
        const answer = await getTrainingRegister(forYear);
        if (mine !== asked.current) return;
        setRegister(answer);
        setLoadError(null);
      } catch (err) {
        if (mine !== asked.current) return;
        setLoadError(
          isPermissionRefused(err)
            ? permissionRefusalAnyOf(t, 'm12bTrRefusalAct', [
                'training.read',
                'training.record',
              ])
            : actionErrorText(err, t, 'm12bLoadError'),
        );
      }
    },
    [t],
  );

  useEffect(() => {
    if (!canRead) return;
    void (async () => {
      await load(year);
    })();
  }, [canRead, year, load]);

  if (!user) return null;

  if (!canRead) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm12bTrRefusalAct', [
            'training.read',
            'training.record',
          ])}
        />
      </main>
    );
  }

  const set = (part: Partial<Draft>) => setDraft((d) => ({ ...d, ...part }));
  const day = (iso: string) => formatDate(iso, language);
  const figureOf = (value: number) => formatNumber(value, language);
  const who = (name: string | null) => name ?? t('m12bUnknownPerson');

  function chooseYear(next: number) {
    if (next === year) return;
    setMessage(null);
    setLoadError(null);
    setRegister(null);
    setYear(next);
  }

  function open(next: Exclude<Panel, null>) {
    setPanelError(null);
    setPanelMessage(null);
    setMessage(null);
    setWithdrawing(null);
    setReason('');
    if (next.kind === 'create') {
      setDraft(EMPTY_DRAFT);
      setFile(null);
      setAskedToSave(false);
    }
    setPanel(next);
  }

  async function saveCourse() {
    setBusy(true);
    setPanelError(null);
    try {
      await recordTrainingCourse(
        {
          employeeId: draft.employeeId,
          kind: draft.kind,
          title: draft.title.trim(),
          provider: draft.provider.trim() || undefined,
          startsOn: draft.startsOn || undefined,
          endsOn: draft.endsOn,
          hours: draft.hours,
          content: draft.content.trim() || undefined,
        },
        file,
      );
      setPanel(null);
      setMessage(t('m12bTrSaved'));
      await load(year);
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm12bActionError'));
    } finally {
      setBusy(false);
    }
  }

  async function withdraw(course: TrainingCourse) {
    setBusy(true);
    setPanelError(null);
    setPanelMessage(null);
    try {
      await withdrawTrainingCourse(course.id, reason.trim());
      setWithdrawing(null);
      setReason('');
      setPanelMessage(t('m12bTrWithdrawDone'));
      await load(year);
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm12bActionError'));
    } finally {
      setBusy(false);
    }
  }

  // ── the register ──────────────────────────────────────────────────────────────────────────

  function hoursLine(person: TrainingPerson) {
    const standing = person.standing;
    if (standing === null) {
      return t('m12bTrCoursesCount', { العدد: person.courses.length });
    }
    if (!person.asked) {
      return t('m12bTrHoursDoneOnly', { المنجز: figureOf(standing.done) });
    }
    return t('m12bTrHours', {
      المنجز: figureOf(standing.done),
      المطلوب: figureOf(standing.required),
      الباقي: figureOf(standing.left),
    });
  }

  function stateLine(person: TrainingPerson, state: PersonState) {
    const standing = person.standing;
    if (standing === null) return null;
    const left = figureOf(standing.left);
    if (state === 'ENDED') return t('m12bTrEndedLine', { الباقي: left });
    if (state === 'ALERT') {
      return t('m12bTrAlertLine', {
        الباقي: left,
        الأيام: standing.daysLeftInYear,
      });
    }
    if (state === 'SHORT') return t('m12bTrShortLine', { الباقي: left });
    return null;
  }

  function personCard(person: TrainingPerson) {
    const state = stateOf(person);
    const detail = stateLine(person, state);
    return (
      <li
        key={person.employeeId}
        style={cfCardStyle}
        data-training-person={person.employeeId}
        data-state={state}
      >
        <div style={m12bHeadStyle}>
          <h3 style={m12bNameStyle}>
            <bdi>{person.fullName}</bdi>
          </h3>
          <Badge tone={STATE_TONE[state]} data-training-state={state}>
            {t(STATE_LABEL[state])}
          </Badge>
        </div>
        <p style={cfQuietStyle}>
          <bdi>{person.position ?? t('m12bTrNoPosition')}</bdi>
          {person.leftBeforeThisYear ? ` · ${t('m12bTrLeftBefore')}` : null}
        </p>
        <p style={cfLineStyle} data-training-hours="">
          {hoursLine(person)}
        </p>
        {detail ? (
          <p style={cfQuietStyle} data-training-detail="">
            {detail}
          </p>
        ) : null}
        <div style={cfRowStyle}>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              open({ kind: 'person', employeeId: person.employeeId })
            }
            data-testid={`training-open-${person.employeeId}`}
          >
            {t('m12bTrOpenCourses', { العدد: person.courses.length })}
          </Button>
        </div>
      </li>
    );
  }

  const summary =
    register === null ? null : register.figure === null ? (
      <Note tone="warning" data-testid="training-no-figure">
        {t('m12bTrNoFigure', { السنة: register.year })}
      </Note>
    ) : (
      <Note tone="info" data-testid="training-summary">
        <span data-training-figure="">
          {register.figure.article === null
            ? t('m12bTrFigureNoArticle', {
                الساعات: legalFigureText(register.figure.value, register.figure.kind, language),
              })
            : t('m12bTrFigure', {
                الساعات: legalFigureText(register.figure.value, register.figure.kind, language),
                المادة: register.figure.article,
              })}
        </span>
        <br />
        <span data-training-counts="">
          {t('m12bTrSummary', {
            المطلوب: register.summary.asked,
            الناقص: register.summary.short,
            التنبيه: register.summary.alerting,
          })}
          {register.summary.yearEndedShort > 0
            ? ` · ${t('m12bTrSummaryEnded', {
                العدد: register.summary.yearEndedShort,
              })}`
            : null}
        </span>
      </Note>
    );

  const body = loadError ? (
    <ErrorState title={loadError} data-testid="training-error" />
  ) : register === null ? (
    <SkeletonList rows={4} label={t('commonLoading')} />
  ) : register.people.length === 0 ? (
    <EmptyState
      title={t('m12bTrEmpty')}
      description={t(canRecord ? 'm12bTrEmptyNext' : 'm12bTrEmptyNextReader')}
      data-testid="training-empty"
    />
  ) : (
    <ul style={cfListStyle} data-testid="training-list">
      {register.people.map(personCard)}
    </ul>
  );

  // ── one person's courses ──────────────────────────────────────────────────────────────────

  function datesLine(course: TrainingCourse) {
    if (course.endsOn === null) return t('m12bTrEndMissing');
    if (course.startsOn === null) {
      return t('m12bTrEndedOn', { التاريخ: day(course.endsOn) });
    }
    return t('m12bTrDatesRange', {
      من: day(course.startsOn),
      إلى: day(course.endsOn),
    });
  }

  function courseCard(course: TrainingCourse) {
    const withdrawn = course.withdrawn;
    return (
      <li
        key={course.id}
        style={cfCardStyle}
        data-course={course.id}
        data-withdrawn={withdrawn ? 'true' : 'false'}
      >
        <div style={m12bHeadStyle}>
          <h3 style={withdrawn ? m12bWithdrawnTitleStyle : m12bNameStyle}>
            <bdi>{course.title}</bdi>
          </h3>
          <span style={cfRowStyle}>
            <Badge tone="brand" data-course-kind={course.kind}>
              {t(KIND_LABEL[course.kind])}
            </Badge>
            {withdrawn ? (
              <Badge tone="danger" data-course-withdrawn="">
                {t('m12bTrWithdrawn')}
              </Badge>
            ) : null}
          </span>
        </div>
        {course.movedFromOldRegister ? (
          <p style={cfQuietStyle} data-course-moved="">
            {t('m12bTrMoved')}
          </p>
        ) : null}
        <p style={cfLineStyle} data-course-dates="">
          {datesLine(course)}
        </p>
        <p style={cfLineStyle} data-course-hours="">
          {course.hours === null
            ? t('m12bTrHoursMissing')
            : t('m12bTrCourseHours', {
                الساعات: figureOf(Number(course.hours)),
              })}
        </p>
        <p style={cfQuietStyle} dir="auto">
          {course.provider === null
            ? t('m12bTrProviderMissing')
            : t('m12bTrProviderLine', { الجهة: course.provider })}
        </p>
        {course.content ? (
          <p style={cfQuietStyle} dir="auto">
            {t('m12bTrContentLine', { المحتوى: course.content })}
          </p>
        ) : null}
        <p style={cfQuietStyle}>
          {t('m12bTrRecordedBy', {
            الاسم: who(course.recordedByName),
            التاريخ: day(course.recordedAt),
          })}
        </p>
        {withdrawn ? (
          <p style={cfQuietStyle} dir="auto" data-course-withdrawal="">
            {t('m12bTrWithdrawnLine', {
              الاسم: who(withdrawn.byName),
              التاريخ: day(withdrawn.at),
              السبب: withdrawn.reason,
            })}
          </p>
        ) : null}
        <div style={cfRowStyle}>
          {course.hasCertificate ? (
            <StoredFileButton
              label={t('m12bTrCertificate')}
              fileName={t('m12bTrCertificateFile')}
              fetchFile={() => downloadTrainingCertificate(course.id)}
              testId={`course-certificate-${course.id}`}
            />
          ) : null}
          {canRecord && !withdrawn && withdrawing !== course.id ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setPanelError(null);
                setPanelMessage(null);
                setReason('');
                setWithdrawing(course.id);
              }}
              data-testid={`course-withdraw-${course.id}`}
            >
              {t('m12bTrWithdraw')}
            </Button>
          ) : null}
        </div>
        {canRecord && !withdrawn && withdrawing === course.id ? (
          <Form
            labels={{ reason: t('m12bTrWithdrawReason') }}
            style={cfFormStyle}
            onValidSubmit={() => void withdraw(course)}
            data-testid="course-withdraw-form"
          >
            <Field
              label={t('m12bTrWithdrawReason')}
              name="reason"
              hint={t('m12bTrWithdrawReasonHint')}
              required
            >
              {(props) => (
                <TextArea
                  {...props}
                  name="reason"
                  dir="auto"
                  rows={3}
                  required
                  minLength={10}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  data-testid="course-withdraw-reason"
                />
              )}
            </Field>
            <div style={cfRowStyle}>
              <Button
                type="submit"
                variant="primary"
                loading={busy}
                data-testid="course-withdraw-confirm"
              >
                {t('m12bTrWithdrawConfirm')}
              </Button>
              <Button
                variant="ghost"
                onClick={() => setWithdrawing(null)}
                data-testid="course-withdraw-cancel"
              >
                {t('m12bTrWithdrawCancel')}
              </Button>
            </div>
          </Form>
        ) : null}
      </li>
    );
  }

  const openPerson =
    panel?.kind === 'person'
      ? (register?.people.find((p) => p.employeeId === panel.employeeId) ??
        null)
      : null;

  const personBody =
    openPerson === null ? (
      <SkeletonList rows={3} label={t('commonLoading')} />
    ) : (
      <div style={cfStackStyle} data-testid="training-person">
        <p style={cfLineStyle}>{hoursLine(openPerson)}</p>
        {panelMessage ? (
          <Note tone="info" role="status" data-testid="training-panel-message">
            {panelMessage}
          </Note>
        ) : null}
        {openPerson.courses.length === 0 ? (
          <EmptyState
            title={t('m12bTrNoCourses')}
            description={canRecord ? t('m12bTrNoCoursesNext') : undefined}
            data-testid="training-person-empty"
          />
        ) : (
          <ul style={cfListStyle} data-testid="training-courses">
            {openPerson.courses.map(courseCard)}
          </ul>
        )}
      </div>
    );

  // ── recording a course ────────────────────────────────────────────────────────────────────

  const personMissing = askedToSave && draft.employeeId === '';

  const createBody = (
    <Form
      labels={{
        kind: t('m12bTrKind'),
        title: t('m12bTrTitle'),
        provider: t('m12bTrProvider'),
        startsOn: t('m12bTrStartsOn'),
        endsOn: t('m12bTrEndsOn'),
        hours: t('m12bTrHoursField'),
        content: t('m12bTrContent'),
        file: t('m12bTrCertificateField'),
      }}
      style={cfFormStyle}
      onValidSubmit={() => {
        // A list of names has no `required` the browser can enforce: an empty choice is said
        // under the list, and nothing is sent.
        if (draft.employeeId === '') return;
        void saveCourse();
      }}
    >
      <div style={m12bPickFieldStyle} data-training-person-field="">
        <span style={m12bPickLabelRowStyle}>
          <span style={m12bPickLabelStyle}>{t('m12bTrPerson')}</span>
          <span aria-hidden="true" style={m12bRequiredMarkStyle}>
            *
          </span>
        </span>
        <PickList
          label={t('m12bTrPerson')}
          searchLabel={t('m12bTrPersonSearch')}
          noMatchesLabel={t('commonNoMatches')}
          options={(register?.people ?? []).map((person) => ({
            value: person.employeeId,
            label: person.fullName,
            detail: person.position ?? undefined,
          }))}
          selected={draft.employeeId ? [draft.employeeId] : []}
          onChange={(next) => set({ employeeId: next[0] ?? '' })}
          testId="training-field-person"
          invalid={personMissing}
          describedBy={personMissing ? 'training-person-error' : undefined}
        />
        {personMissing ? (
          <FieldError id="training-person-error">
            {t('m12bTrPersonRequired')}
          </FieldError>
        ) : null}
      </div>
      <Field label={t('m12bTrKind')} name="kind" required>
        {(props) => (
          <Select
            {...props}
            name="kind"
            required
            value={draft.kind}
            onChange={(e) => set({ kind: e.target.value as TrainingKind })}
            data-testid="training-field-kind"
          >
            {TRAINING_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(KIND_LABEL[kind])}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t('m12bTrTitle')} name="title" required>
        {(props) => (
          <TextInput
            {...props}
            name="title"
            dir="auto"
            required
            minLength={2}
            maxLength={200}
            value={draft.title}
            onChange={(e) => set({ title: e.target.value })}
            data-testid="training-field-title"
          />
        )}
      </Field>
      <Field label={t('m12bTrProvider')} name="provider">
        {(props) => (
          <TextInput
            {...props}
            name="provider"
            dir="auto"
            maxLength={200}
            value={draft.provider}
            onChange={(e) => set({ provider: e.target.value })}
            data-testid="training-field-provider"
          />
        )}
      </Field>
      <DateField
        label={t('m12bTrStartsOn')}
        name="startsOn"
        value={draft.startsOn}
        onChange={(next) => set({ startsOn: next })}
        notFuture
        max={draft.endsOn || undefined}
        testId="training-field-startsOn"
      />
      <DateField
        label={t('m12bTrEndsOn')}
        name="endsOn"
        value={draft.endsOn}
        onChange={(next) => set({ endsOn: next })}
        notFuture
        min={draft.startsOn || undefined}
        required
        hint={t('m12bTrEndsOnHint')}
        testId="training-field-endsOn"
      />
      <Field
        label={t('m12bTrHoursField')}
        name="hours"
        hint={t('m12bTrHoursFieldHint')}
        required
      >
        {(props) => (
          <TextInput
            {...props}
            name="hours"
            type="number"
            inputMode="decimal"
            dir="ltr"
            required
            min={0.01}
            step={0.01}
            value={draft.hours}
            onChange={(e) => set({ hours: e.target.value })}
            data-testid="training-field-hours"
          />
        )}
      </Field>
      <Field label={t('m12bTrContent')} name="content">
        {(props) => (
          <TextArea
            {...props}
            name="content"
            dir="auto"
            rows={3}
            maxLength={2000}
            value={draft.content}
            onChange={(e) => set({ content: e.target.value })}
            data-testid="training-field-content"
          />
        )}
      </Field>
      <PaperField
        label={t('m12bTrCertificateField')}
        hint={t('m12bFileHint')}
        name="file"
        file={file}
        onChoose={setFile}
        testId="training-field-file"
      />
      <div data-act-submit="">
        <Button
          type="submit"
          variant="primary"
          loading={busy}
          onClick={() => setAskedToSave(true)}
          data-testid="training-save"
        >
          {t('m12bTrSave')}
        </Button>
      </div>
    </Form>
  );

  const years = Array.from({ length: YEARS_SHOWN }, (_, i) => thisYear - i);

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m12bTrHeading')}
        description={t('m12bTrIntro')}
        createAction={
          canRecord && register !== null ? (
            <Button
              variant="primary"
              onClick={() => open({ kind: 'create' })}
              data-testid="training-new"
            >
              {t('m12bTrNew')}
            </Button>
          ) : undefined
        }
        tabs={[]}
        activeTab=""
        onSelectTab={() => undefined}
        tabStripLabel={t('m12bTrHeading')}
        data-testid="training"
      >
        <div style={brPanelStackStyle} data-testid="training-body">
          <Field label={t('m12bTrYear')} style={m12bNarrowFieldStyle}>
            {(props) => (
              <Select
                {...props}
                value={String(year)}
                onChange={(e) => chooseYear(Number(e.target.value))}
                data-testid="training-year"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {message ? (
            <Note tone="info" role="status" data-testid="training-message">
              {message}
            </Note>
          ) : null}
          {loadError ? null : summary}
          {body}
        </div>
      </SettingsPage>

      <SidePanel
        open={panel !== null}
        heading={
          panel?.kind === 'person' && openPerson !== null
            ? t('m12bTrPersonHeading', {
                الاسم: openPerson.fullName,
                السنة: year,
              })
            : withoutPlusSign(t('m12bTrNew'))
        }
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        testId="training-panel"
        error={panelError}
      >
        {panel === null
          ? null
          : panel.kind === 'create'
            ? createBody
            : personBody}
      </SidePanel>
    </main>
  );
}
