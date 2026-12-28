'use client';

/**
 * MODULE 15 — THE CUSTOMER FILE'S «اعرف عميلك وفحص العقوبات» PANE. Three cards:
 *
 *   1. نتائج الفحص (items 1, 5, 6) — every screening row of the customer's latest KYC file.
 *      ⛔ Only «فحص العقوبات» is claimed: an old PEP or AML row marked `recordedWithoutACheck`
 *      reads «سُجِّل بلا فحص» and never as a check that happened. A row whose list was older than
 *      the office allows, or not loaded, says so ON the row. The re-screen button is drawn only
 *      for a holder of `screening.run`, and old results stay listed after it.
 *   2. سؤال العميل عن المناصب العامة (item 8, owner decision 224/2) — the customer's ANSWER.
 *      The system checks no list for this and the card says so. No row is «لم يُجَب بعد»,
 *      never «لا».
 *   3. درجة المخاطر ومراجعتها (item 10) — the rating as a history, the last review, the next
 *      one due, and the review act.
 *
 * Each card has its own read and its own failure: one refused or failed read never closes the
 * other two, which is this screen's standing rule for a read alongside the file.
 */

import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../lib/auth/api-client';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate, formatDateTime } from '../../lib/i18n/format';
import { permissionRefusalAnyOf } from '../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../lib/i18n/translations';
import { rerunScreening, type KycStatus } from '../../lib/kyc/kyc-api';
import {
  getFileScreeningResults,
  getPepDeclarations,
  getRiskReviews,
  recordPepDeclaration,
  recordRiskReview,
  type FileScreeningResult,
  type PepDeclaration,
  type PepDeclarations,
  type RiskLevel,
  type RiskReview,
  type RiskReviews,
} from '../../lib/module15/module15-api';
import {
  PEP_DEFINITION_KEYS,
  automaticReasonText,
  listAgeSentences,
  listVersionText,
  riskLevelText,
  triggerText,
} from '../../lib/module15/wording';
import {
  Badge,
  Button,
  Card,
  DateField,
  EmptyState,
  ErrorState,
  Field,
  Form,
  Hint,
  Note,
  PickList,
  Select,
  SidePanel,
  SkeletonList,
  TextArea,
  TextInput,
  type BadgeTone,
} from '../ui';
import { FieldError } from '../ui/Field';
import { Ltr } from '../ui/Ltr';
import {
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import {
  brLabelStyle,
  brPickFieldStyle,
  brRequiredMarkStyle,
} from '../broker-relations/broker-relations.styles';
import { withoutPlusSign } from '../broker-relations/shared';

/** The states `POST /kyc-records/:id/rerun-screening` runs from (`RERUN_SCREENING_STATUSES`). */
const RERUN_FROM: readonly KycStatus[] = [
  'APPROVED',
  'PERIODIC_REVIEW_DUE',
  'SCREENING',
  'EDD',
];

const RESULT: Record<
  FileScreeningResult['result'],
  { label: TranslationKey; tone: BadgeTone }
> = {
  CLEAR: { label: 'm15ResClear', tone: 'success' },
  HIT: { label: 'm15ResHit', tone: 'danger' },
  PENDING_INVESTIGATION: { label: 'm15ResPending', tone: 'warning' },
};

/**
 * What a failed read says. ⚠️ The refusal sentence is built AT THE CALL SITE and handed in,
 * because `screen-copy.test.ts` reads every refusal call and cannot follow a code held in a
 * variable — an unparsed call is an unchecked call.
 */
function loadFailure(
  err: unknown,
  t: ReturnType<typeof useLanguage>['t'],
  refusal: string,
): string {
  return err instanceof ApiError && err.status === 403
    ? refusal
    : actionErrorText(err, t, 'm15LoadError');
}

const pad = (n: number) => String(n).padStart(2, '0');
const isoDay = (d: Date) =>
  `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

/** Tomorrow, and the same day two years on — the two ends the api accepts for a next review. */
function nextReviewBounds(now: Date = new Date()): {
  min: string;
  max: string;
} {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  const lastOfMonth = new Date(Date.UTC(y + 2, m + 1, 0)).getUTCDate();
  return {
    min: isoDay(new Date(Date.UTC(y, m, d + 1))),
    max: isoDay(new Date(Date.UTC(y + 2, m, Math.min(d, lastOfMonth)))),
  };
}

export function CustomerKycAmlPane({
  customerId,
  kyc,
  canReadKyc,
}: {
  customerId: string;
  /** The customer's latest KYC file, read by the page; null when there is none. */
  kyc: { id: string; status: KycStatus } | null;
  /** `kyc.capture` or `kyc.approve`, read by the page — the codes the file's reads require. */
  canReadKyc: boolean;
}) {
  /*
   * A re-screen writes new result rows AND an automatic line in the rating's history, so both
   * cards read again when it finishes. One counter, owned here, is how they learn of it.
   */
  const [screenedTimes, setScreenedTimes] = useState(0);
  return (
    <div style={cfStackStyle} data-testid="customer-pane-kyc">
      <ScreeningResultsCard
        kyc={kyc}
        canReadKyc={canReadKyc}
        reloadKey={screenedTimes}
        onScreened={() => setScreenedTimes((n) => n + 1)}
      />
      <PepDeclarationCard customerId={customerId} />
      <RiskRatingCard
        kyc={kyc}
        canReadKyc={canReadKyc}
        reloadKey={screenedTimes}
      />
    </div>
  );
}

/* ══ 1. نتائج الفحص ══════════════════════════════════════════════════════════════════════ */

function ScreeningResultsCard({
  kyc,
  canReadKyc,
  reloadKey,
  onScreened,
}: {
  kyc: { id: string; status: KycStatus } | null;
  canReadKyc: boolean;
  reloadKey: number;
  onScreened: () => void;
}) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const canRescreen = hasPermission(user, 'screening.run');
  const kycId = kyc?.id ?? null;

  const [loaded, setLoaded] = useState<{
    kycId: string;
    results: FileScreeningResult[];
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [actError, setActError] = useState<string | null>(null);

  useEffect(() => {
    if (!canReadKyc || kycId === null) return;
    let cancelled = false;
    void (async () => {
      try {
        const answer = await getFileScreeningResults(kycId);
        if (cancelled) return;
        setLoaded({ kycId, results: answer?.results ?? [] });
        setLoadError(null);
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            loadFailure(
              err,
              t,
              permissionRefusalAnyOf(t, 'm15ResRefusalAct', [
                'kyc.capture',
                'kyc.approve',
              ]),
            ),
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [canReadKyc, kycId, reloadKey, t]);

  async function rescreen() {
    if (kycId === null) return;
    setBusy(true);
    setActError(null);
    setMessage(null);
    try {
      await rerunScreening(kycId);
      onScreened();
      setMessage(t('m15Rescreened'));
    } catch (err) {
      setActError(actionErrorText(err, t, 'm15ActionError'));
    } finally {
      setBusy(false);
    }
  }

  const results =
    loaded !== null && loaded.kycId === kycId ? loaded.results : null;

  return (
    <Card
      title={t('m15ResHeading')}
      description={t('m15ResIntro')}
      actions={
        canRescreen && kyc !== null && RERUN_FROM.includes(kyc.status) ? (
          <Button
            variant="secondary"
            size="sm"
            loading={busy}
            onClick={() => void rescreen()}
            data-testid="kyc-rescreen"
          >
            {t('m15Rescreen')}
          </Button>
        ) : undefined
      }
      data-testid="screening-results-card"
    >
      <div style={cfTightStackStyle}>
        {message ? (
          <Note tone="info" role="status" data-testid="kyc-rescreen-message">
            {message}
          </Note>
        ) : null}
        {actError ? (
          <Note tone="warning" role="alert" data-testid="kyc-rescreen-error">
            {actError}
          </Note>
        ) : null}
        {!canReadKyc ? (
          <ErrorState
            title={permissionRefusalAnyOf(t, 'm15ResRefusalAct', [
              'kyc.capture',
              'kyc.approve',
            ])}
            data-testid="screening-results-refused"
          />
        ) : kyc === null ? (
          <EmptyState
            title={t('m15ResNoFile')}
            data-testid="screening-results-no-file"
          />
        ) : loadError ? (
          <ErrorState title={loadError} data-testid="screening-results-error" />
        ) : results === null ? (
          <SkeletonList rows={3} label={t('commonLoading')} />
        ) : results.length === 0 ? (
          <EmptyState
            title={t('m15ResEmpty')}
            description={
              // Sending a file does not screen it: compliance presses «تشغيل الفحص» in the queue.
              kyc.status === 'SUBMITTED'
                ? t('m15ResEmptySubmitted')
                : kyc.status === 'DRAFT'
                  ? t('m15ResEmptyDraft')
                  : undefined
            }
            data-testid="screening-results-empty"
          />
        ) : (
          <ul style={cfListStyle} data-testid="screening-results-list">
            {results.map((row) => (
              <ScreeningResultRow key={row.id} row={row} language={language} />
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function ScreeningResultRow({
  row,
  language,
}: {
  row: FileScreeningResult;
  language: 'AR' | 'EN';
}) {
  const { t } = useLanguage();
  const sanctions = row.screeningType === 'SANCTIONS';
  /*
   * ⛔ ITEM 1. A row that is not a sanctions row is NEVER worded as a check: marked or not, it
   * carries the old row's name and — when the api marks it — «سُجِّل بلا فحص» with what it was.
   * Its copied outcome is not drawn at all, because an outcome beside it reads as a finding.
   */
  if (!sanctions) {
    return (
      <li
        style={cfListRowStyle}
        data-screening-result={row.id}
        data-screening-type={row.screeningType}
        data-recorded-without-check={row.recordedWithoutACheck ? 'yes' : 'no'}
      >
        <div style={cfTightStackStyle}>
          <div style={cfRowStyle}>
            <strong>
              {t(row.screeningType === 'PEP' ? 'm15ResOldPep' : 'm15ResOldAml')}
            </strong>
            <Badge tone="neutral">{t('m15ResRecordedWithoutCheck')}</Badge>
          </div>
          <p style={cfQuietStyle}>{t('m15ResRecordedWithoutCheckLine')}</p>
          <p style={cfQuietStyle}>
            {t('m15ResOn', {
              التاريخ: formatDateTime(row.screenedAt, language),
            })}
          </p>
        </div>
      </li>
    );
  }
  const outcome = RESULT[row.result] ?? RESULT.PENDING_INVESTIGATION;
  const ageLines = listAgeSentences(t, row.listAgeFindings);
  return (
    <li
      style={cfListRowStyle}
      data-screening-result={row.id}
      data-screening-type="SANCTIONS"
      data-screening-outcome={row.result}
    >
      <div style={cfTightStackStyle}>
        <div style={cfRowStyle}>
          <strong>{t('m15ResSanctions')}</strong>
          <Badge tone={outcome.tone}>{t(outcome.label)}</Badge>
        </div>
        <p style={cfLineStyle}>
          {t('m15ResOn', { التاريخ: formatDateTime(row.screenedAt, language) })}
          {' · '}
          {triggerText(t, row.trigger)}
        </p>
        <p style={cfQuietStyle}>
          {t('m15ResDataset')}{' '}
          {row.datasetVersion
            ? /* Module 12 leftovers — the list's name and date, never `JO_NATIONAL@2026-…`. A
               provider's own version string is no label of ours and stays as it is. */
              (listVersionText(t, language, row.datasetVersion) ?? (
                <Ltr>{row.datasetVersion}</Ltr>
              ))
            : t('m15NotRecorded')}
        </p>
        {ageLines.map((line) => (
          <Note
            key={line.source}
            tone="warning"
            data-list-age={line.state}
            data-list-source={line.source}
          >
            {line.text}
          </Note>
        ))}
      </div>
    </li>
  );
}

/* ══ 2. سؤال العميل عن المناصب العامة ════════════════════════════════════════════════════ */

const WHO = [
  { value: 'isSelf', label: 'm15PepWhoSelf' },
  { value: 'isFirstDegreeRelative', label: 'm15PepWhoRelative' },
  { value: 'isCloseAssociate', label: 'm15PepWhoAssociate' },
] as const;
const WHERE = [
  { value: 'inJordan', label: 'm15PepInJordan' },
  { value: 'abroad', label: 'm15PepAbroad' },
  { value: 'inInternationalOrganization', label: 'm15PepIntl' },
] as const;

function PepAnswer({ row, testId }: { row: PepDeclaration; testId: string }) {
  const { t, language } = useLanguage();
  const yes = row.answer === 'YES';
  const comma = language === 'AR' ? '، ' : ', ';
  /*
   * The words are this screen's own, chosen by three stored yes/no facts — drawn one by one
   * with a comma between, so nothing here reads as an array the server sent.
   */
  const named = (
    options: readonly { value: keyof PepDeclaration; label: TranslationKey }[],
  ) => {
    const chosen = options.filter((o) => row[o.value] === true);
    if (chosen.length === 0) return t('m15NotRecorded');
    return chosen.map((o, index) => (
      <span key={o.value} data-pep-fact={o.value}>
        {index > 0 ? comma : null}
        {t(o.label)}
      </span>
    ));
  };
  return (
    <div
      style={cfTightStackStyle}
      data-testid={testId}
      data-pep-answer={row.answer}
    >
      <div style={cfRowStyle}>
        <Badge tone={yes ? 'warning' : 'neutral'}>
          {t(yes ? 'm15PepAnsweredYes' : 'm15PepAnsweredNo')}
        </Badge>
      </div>
      {yes ? (
        <>
          <p style={cfLineStyle}>
            {t('m15PepWho')}
            {': '}
            {named(WHO)}
            {row.current === null
              ? null
              : ` — ${t(row.current ? 'm15PepNow' : 'm15PepBefore')}`}
          </p>
          <p style={cfLineStyle}>
            {t('m15PepWhere')}
            {': '}
            {named(WHERE)}
          </p>
          {row.position ? (
            <p style={cfLineStyle}>
              {t('m15PepPositionLine', { المنصب: row.position })}
            </p>
          ) : null}
        </>
      ) : null}
      <p style={cfQuietStyle}>
        {t('m15PepAnsweredOn', {
          التاريخ: formatDate(row.answeredOn, language),
        })}{' '}
        {t('m15PepRecordedBy', {
          الاسم: row.recordedBy ?? t('m15NotRecorded'),
          التاريخ: formatDateTime(row.recordedAt, language),
        })}
      </p>
    </div>
  );
}

/** A list of check boxes under a drawn label, refused in a sentence once the reader asked to save. */
function TickField({
  label,
  options,
  value,
  onChange,
  refusal,
  testId,
}: {
  label: string;
  options: readonly { value: string; label: TranslationKey }[];
  value: string[];
  onChange: (next: string[]) => void;
  /** The sentence to draw, or null while there is nothing to refuse. */
  refusal: string | null;
  testId: string;
}) {
  const { t } = useLanguage();
  const errorId = `${testId}-error`;
  return (
    <div style={brPickFieldStyle} data-tick-field={testId}>
      <span style={brLabelStyle}>
        {label}
        <span aria-hidden="true" style={brRequiredMarkStyle}>
          *
        </span>
      </span>
      <PickList
        multiple
        label={label}
        searchLabel={t('commonSearch')}
        noMatchesLabel={t('commonNoMatches')}
        options={options.map((o) => ({ value: o.value, label: t(o.label) }))}
        selected={value}
        onChange={onChange}
        selectionSummary={t('roleMatrixSelectedCount', {
          count: value.length,
          total: options.length,
        })}
        testId={testId}
        invalid={refusal !== null}
        describedBy={refusal !== null ? errorId : undefined}
      />
      {refusal !== null ? (
        <FieldError id={errorId}>{refusal}</FieldError>
      ) : null}
    </div>
  );
}

function PepDeclarationCard({ customerId }: { customerId: string }) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const canRead =
    hasPermission(user, 'customer.360-view.read') ||
    hasPermission(user, 'customer.pep.declare');
  const canDeclare = hasPermission(user, 'customer.pep.declare');

  const [view, setView] = useState<PepDeclarations | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState<'' | 'YES' | 'NO'>('');
  const [who, setWho] = useState<string[]>([]);
  const [where, setWhere] = useState<string[]>([]);
  const [current, setCurrent] = useState<'' | 'now' | 'before'>('');
  const [position, setPosition] = useState('');
  const [answeredOn, setAnsweredOn] = useState('');
  const [asked, setAsked] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!canRead) return;
    try {
      setView(await getPepDeclarations(customerId));
      setLoadError(null);
    } catch (err) {
      setLoadError(
        loadFailure(
          err,
          t,
          permissionRefusalAnyOf(t, 'm15PepRefusalAct', [
            'customer.360-view.read',
            'customer.pep.declare',
          ]),
        ),
      );
    }
  }, [canRead, customerId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  function openPanel() {
    setMessage(null);
    setPanelError(null);
    setAnswer('');
    setWho([]);
    setWhere([]);
    setCurrent('');
    setPosition('');
    setAnsweredOn('');
    setAsked(false);
    setOpen(true);
  }

  async function save() {
    if (answer === '') return;
    const yes = answer === 'YES';
    setAsked(true);
    // Two lists of check boxes have no `required` a browser can enforce; each says so itself.
    if (yes && (who.length === 0 || where.length === 0)) return;
    setBusy(true);
    setPanelError(null);
    try {
      setView(
        await recordPepDeclaration({
          customerId,
          answer,
          ...(yes
            ? {
                isSelf: who.includes('isSelf'),
                isFirstDegreeRelative: who.includes('isFirstDegreeRelative'),
                isCloseAssociate: who.includes('isCloseAssociate'),
                inJordan: where.includes('inJordan'),
                abroad: where.includes('abroad'),
                inInternationalOrganization: where.includes(
                  'inInternationalOrganization',
                ),
                current: current === 'now',
                position: position.trim() || undefined,
              }
            : {}),
          answeredOn,
        }),
      );
      setOpen(false);
      setMessage(t('m15Saved'));
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm15ActionError'));
    } finally {
      setBusy(false);
    }
  }

  const history = view?.history ?? [];
  const yes = answer === 'YES';

  return (
    <>
      <Card
        title={t('m15PepHeading')}
        description={t('m15PepChecksNothing')}
        actions={
          canDeclare ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={openPanel}
              data-testid="pep-declare-new"
            >
              {t('m15PepAdd')}
            </Button>
          ) : undefined
        }
        data-testid="pep-declaration-card"
      >
        <div style={cfTightStackStyle}>
          {message ? (
            <Note tone="info" role="status" data-testid="pep-message">
              {message}
            </Note>
          ) : null}
          {!canRead ? (
            <ErrorState
              title={permissionRefusalAnyOf(t, 'm15PepRefusalAct', [
                'customer.360-view.read',
                'customer.pep.declare',
              ])}
              data-testid="pep-refused"
            />
          ) : loadError ? (
            <ErrorState title={loadError} data-testid="pep-error" />
          ) : view === null ? (
            <SkeletonList rows={2} label={t('commonLoading')} />
          ) : view.current === null || view.current === undefined ? (
            /* ⛔ No answer is UNANSWERED. It is never drawn as «لا». */
            <div style={cfTightStackStyle} data-testid="pep-unanswered">
              <div style={cfRowStyle}>
                <Badge tone="warning">{t('m15PepUnanswered')}</Badge>
              </div>
              <p style={cfQuietStyle}>{t('m15PepUnansweredLine')}</p>
            </div>
          ) : (
            <>
              <PepAnswer row={view.current} testId="pep-current" />
              {history.length > 0 ? (
                <section aria-label={t('m15PepHistory')}>
                  <h4 style={cfHeadingStyle}>{t('m15PepHistory')}</h4>
                  <ul style={cfListStyle} data-testid="pep-history">
                    {history.map((row) => (
                      <li key={row.id} style={cfListRowStyle}>
                        <PepAnswer row={row} testId={`pep-history-${row.id}`} />
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </>
          )}
        </div>
      </Card>

      <SidePanel
        open={open}
        heading={withoutPlusSign(t('m15PepAdd'))}
        closeLabel={t('commonClose')}
        onClose={() => setOpen(false)}
        testId="pep-panel"
        error={panelError}
      >
        {open ? (
          <Form
            labels={{
              answer: t('m15PepAnswerLabel'),
              current: t('m15PepWhen'),
              position: t('m15PepPosition'),
              answeredOn: t('m15PepAnsweredOnLabel'),
            }}
            style={cfFormStyle}
            onValidSubmit={() => void save()}
          >
            <p style={cfLineStyle} data-testid="pep-question">
              {t('m15PepQuestion')}
            </p>
            <Note tone="info">{t('m15PepChecksNothing')}</Note>
            <section
              style={cfTightStackStyle}
              aria-label={t('m15PepDefinitionsHeading')}
              data-testid="pep-definitions"
            >
              <Hint id="pep-definitions-heading">
                {t('m15PepDefinitionsHeading')}
              </Hint>
              {PEP_DEFINITION_KEYS.map((definition) => (
                <p
                  key={definition.term}
                  style={cfQuietStyle}
                  dir="rtl"
                  lang="ar"
                  data-pep-definition={definition.term}
                >
                  <strong>{t(definition.term)}</strong>
                  {': '}
                  {t(definition.text)}
                </p>
              ))}
            </section>
            <Field label={t('m15PepAnswerLabel')} name="answer" required>
              {(props) => (
                <Select
                  {...props}
                  name="answer"
                  required
                  value={answer}
                  onChange={(e) =>
                    setAnswer(e.target.value as '' | 'YES' | 'NO')
                  }
                  data-testid="pep-answer"
                >
                  <option value="">{t('m10ChooseOne')}</option>
                  <option value="YES">{t('m15PepAnswerYes')}</option>
                  <option value="NO">{t('m15PepAnswerNo')}</option>
                </Select>
              )}
            </Field>
            {yes ? (
              <>
                <Note tone="warning" data-testid="pep-yes-means-edd">
                  {t('m15PepYesMeansEdd')}
                </Note>
                <TickField
                  label={t('m15PepWho')}
                  options={WHO}
                  value={who}
                  onChange={setWho}
                  refusal={
                    asked && who.length === 0 ? t('m15PepWhoRequired') : null
                  }
                  testId="pep-who"
                />
                <Field label={t('m15PepWhen')} name="current" required>
                  {(props) => (
                    <Select
                      {...props}
                      name="current"
                      required
                      value={current}
                      onChange={(e) =>
                        setCurrent(e.target.value as '' | 'now' | 'before')
                      }
                      data-testid="pep-current-select"
                    >
                      <option value="">{t('m10ChooseOne')}</option>
                      <option value="now">{t('m15PepNow')}</option>
                      <option value="before">{t('m15PepBefore')}</option>
                    </Select>
                  )}
                </Field>
                <TickField
                  label={t('m15PepWhere')}
                  options={WHERE}
                  value={where}
                  onChange={setWhere}
                  refusal={
                    asked && where.length === 0
                      ? t('m15PepWhereRequired')
                      : null
                  }
                  testId="pep-where"
                />
                <Field label={t('m15PepPosition')} name="position">
                  {(props) => (
                    <TextInput
                      {...props}
                      name="position"
                      dir="auto"
                      maxLength={500}
                      value={position}
                      onChange={(e) => setPosition(e.target.value)}
                      data-testid="pep-position"
                    />
                  )}
                </Field>
              </>
            ) : null}
            <DateField
              label={t('m15PepAnsweredOnLabel')}
              name="answeredOn"
              value={answeredOn}
              onChange={setAnsweredOn}
              notFuture
              required
              testId="pep-answered-on"
            />
            <div>
              <Button
                type="submit"
                variant="primary"
                loading={busy}
                data-testid="pep-save"
              >
                {t('commonSave')}
              </Button>
            </div>
          </Form>
        ) : null}
      </SidePanel>
    </>
  );
}

/* ══ 3. درجة المخاطر ومراجعتها ═══════════════════════════════════════════════════════════ */

function reviewer(
  row: RiskReview,
  t: ReturnType<typeof useLanguage>['t'],
): string {
  if (row.reviewedBy) return row.reviewedBy;
  if (row.trigger === 'AUTOMATIC_SCREENING') return t('m15RiskByAutomatic');
  if (row.trigger === 'BEFORE_MODULE_15') return t('m15RiskByBefore');
  return t('m15RiskByUnknown');
}

function RiskRatingCard({
  kyc,
  canReadKyc,
  reloadKey,
}: {
  kyc: { id: string; status: KycStatus } | null;
  canReadKyc: boolean;
  reloadKey: number;
}) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const canReview = hasPermission(user, 'risk-rating.review');
  const kycId = kyc?.id ?? null;

  const [loaded, setLoaded] = useState<RiskReviews | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState<'' | RiskLevel>('');
  const [trigger, setTrigger] = useState<'' | 'PERIODIC' | 'CHANGE'>('');
  const [reason, setReason] = useState('');
  const [nextOn, setNextOn] = useState('');
  const [panelError, setPanelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!canReadKyc || kycId === null) return;
    let cancelled = false;
    void (async () => {
      try {
        const answer = await getRiskReviews(kycId);
        if (cancelled) return;
        setLoaded(answer);
        setLoadError(null);
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            loadFailure(
              err,
              t,
              permissionRefusalAnyOf(t, 'm15RiskRefusalAct', [
                'kyc.capture',
                'kyc.approve',
                'risk-rating.review',
              ]),
            ),
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [canReadKyc, kycId, reloadKey, t]);

  const view = loaded !== null && loaded.kycRecordId === kycId ? loaded : null;
  const history = view?.history ?? [];
  const bounds = nextReviewBounds();

  function openPanel() {
    setMessage(null);
    setPanelError(null);
    setLevel(view?.level ?? '');
    setTrigger('');
    setReason('');
    setNextOn('');
    setOpen(true);
  }

  async function save() {
    if (kycId === null || level === '' || trigger === '') return;
    setBusy(true);
    setPanelError(null);
    try {
      setLoaded(
        await recordRiskReview({
          kycRecordId: kycId,
          level,
          trigger,
          reason: reason.trim(),
          nextReviewDueOn: nextOn,
        }),
      );
      setOpen(false);
      setMessage(t('m15Saved'));
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm15ActionError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card
        title={t('m15RiskHeading')}
        actions={
          canReview && view !== null && view.level !== null ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={openPanel}
              data-testid="risk-review-new"
            >
              {t('m15RiskAdd')}
            </Button>
          ) : undefined
        }
        data-testid="risk-rating-card"
      >
        <div style={cfTightStackStyle}>
          {message ? (
            <Note tone="info" role="status" data-testid="risk-message">
              {message}
            </Note>
          ) : null}
          {!canReadKyc ? (
            <ErrorState
              title={permissionRefusalAnyOf(t, 'm15RiskRefusalAct', [
                'kyc.capture',
                'kyc.approve',
              ])}
              data-testid="risk-refused"
            />
          ) : kyc === null ? (
            <EmptyState title={t('m15RiskNoFile')} data-testid="risk-no-file" />
          ) : loadError ? (
            <ErrorState title={loadError} data-testid="risk-error" />
          ) : view === null ? (
            <SkeletonList rows={3} label={t('commonLoading')} />
          ) : view.level === null ? (
            <EmptyState
              title={t('m15RiskNoRating')}
              data-testid="risk-no-rating"
            />
          ) : (
            <>
              <div style={cfRowStyle} data-testid="risk-current">
                {/* Module 12 leftovers (decision 235) — a level nobody assessed is not «عادية». */}
                <Badge
                  tone={
                    view.levelDetermined === false
                      ? 'warning'
                      : view.level === 'HIGH'
                        ? 'danger'
                        : 'neutral'
                  }
                  data-risk-level-determined={
                    view.levelDetermined === false ? 'false' : 'true'
                  }
                >
                  {t('m15RiskCurrent', {
                    الدرجة: riskLevelText(t, view.level, view.levelDetermined),
                  })}
                </Badge>
                {view.overdue ? (
                  <Badge tone="danger" data-testid="risk-overdue">
                    {t('m15RiskOverdue')}
                  </Badge>
                ) : null}
              </div>
              {view.levelDetermined === false ? (
                <Note tone="warning" data-testid="risk-no-check-ran">
                  {t('m12lRiskNoCheckRan')}
                </Note>
              ) : null}
              <p style={cfLineStyle} data-testid="risk-last-review">
                {view.lastReview
                  ? t('m15RiskLastReview', {
                      التاريخ: formatDate(view.lastReview.reviewedAt, language),
                      الاسم: reviewer(view.lastReview, t),
                    })
                  : t('m15RiskNeverReviewed')}
              </p>
              <p style={cfLineStyle} data-testid="risk-next-due">
                {view.nextReviewDueOn
                  ? t('m15RiskNextDue', {
                      التاريخ: formatDate(view.nextReviewDueOn, language),
                    })
                  : t('m15RiskNoNextDue')}
              </p>
              <section aria-label={t('m15RiskHistory')}>
                <h4 style={cfHeadingStyle}>{t('m15RiskHistory')}</h4>
                {history.length === 0 ? (
                  <p style={cfQuietStyle}>{t('m15RiskHistoryEmpty')}</p>
                ) : (
                  <ul style={cfListStyle} data-testid="risk-history">
                    {history.map((row) => (
                      <li
                        key={row.id}
                        style={cfListRowStyle}
                        data-risk-review={row.id}
                        data-risk-trigger={row.trigger}
                      >
                        <div style={cfTightStackStyle}>
                          <div style={cfRowStyle}>
                            <strong data-risk-row-level="">
                              {riskLevelText(t, row.level, row.levelDetermined)}
                            </strong>
                            <span style={cfQuietStyle}>
                              {formatDateTime(row.reviewedAt, language)}
                            </span>
                          </div>
                          <p style={cfLineStyle}>
                            <bdi>{reviewer(row, t)}</bdi>
                            {row.reviewedBy &&
                            (row.trigger === 'PERIODIC' ||
                              row.trigger === 'CHANGE')
                              ? ` — ${t(
                                  row.trigger === 'PERIODIC'
                                    ? 'm15RiskTriggerPeriodic'
                                    : 'm15RiskTriggerChange',
                                )}`
                              : null}
                          </p>
                          {/*
                            Module 12 leftovers — the system's own stored sentence
                            («Automatic: …») is drawn in Arabic from its KIND, old rows
                            included; what a person typed is drawn as typed.
                          */}
                          {(automaticReasonText(t, row.reasonKind) ??
                          row.reason) ? (
                            <p style={cfQuietStyle} data-risk-row-reason="">
                              {t('m15RiskWhy', {
                                السبب:
                                  automaticReasonText(t, row.reasonKind) ??
                                  row.reason ??
                                  '',
                              })}
                            </p>
                          ) : null}
                          {row.nextReviewDueOn ? (
                            <p style={cfQuietStyle}>
                              {t('m15RiskNextLine', {
                                التاريخ: formatDate(
                                  row.nextReviewDueOn,
                                  language,
                                ),
                              })}
                            </p>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>
      </Card>

      <SidePanel
        open={open}
        heading={withoutPlusSign(t('m15RiskAdd'))}
        closeLabel={t('commonClose')}
        onClose={() => setOpen(false)}
        testId="risk-review-panel"
        error={panelError}
      >
        {open ? (
          <Form
            labels={{
              level: t('m15RiskLevel'),
              trigger: t('m15RiskTrigger'),
              reason: t('m15RiskReason'),
              nextReviewDueOn: t('m15RiskNextReview'),
            }}
            style={cfFormStyle}
            onValidSubmit={() => void save()}
          >
            <Field label={t('m15RiskLevel')} name="level" required>
              {(props) => (
                <Select
                  {...props}
                  name="level"
                  required
                  value={level}
                  onChange={(e) => setLevel(e.target.value as '' | RiskLevel)}
                  data-testid="risk-level"
                >
                  <option value="">{t('m10ChooseOne')}</option>
                  <option value="STANDARD">{t('m15RiskLevelStandard')}</option>
                  <option value="HIGH">{t('m15RiskLevelHigh')}</option>
                </Select>
              )}
            </Field>
            <Field label={t('m15RiskTrigger')} name="trigger" required>
              {(props) => (
                <Select
                  {...props}
                  name="trigger"
                  required
                  value={trigger}
                  onChange={(e) =>
                    setTrigger(e.target.value as '' | 'PERIODIC' | 'CHANGE')
                  }
                  data-testid="risk-trigger"
                >
                  <option value="">{t('m10ChooseOne')}</option>
                  <option value="PERIODIC">
                    {t('m15RiskTriggerPeriodic')}
                  </option>
                  <option value="CHANGE">{t('m15RiskTriggerChange')}</option>
                </Select>
              )}
            </Field>
            <Field
              label={t('m15RiskReason')}
              name="reason"
              hint={t('m15RiskReasonHint')}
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
                  maxLength={2000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  data-testid="risk-reason"
                />
              )}
            </Field>
            <DateField
              label={t('m15RiskNextReview')}
              name="nextReviewDueOn"
              value={nextOn}
              onChange={setNextOn}
              min={bounds.min}
              max={bounds.max}
              required
              hint={t('m15RiskNextReviewHint')}
              testId="risk-next-review"
            />
            <div>
              <Button
                type="submit"
                variant="primary"
                loading={busy}
                data-testid="risk-save"
              >
                {t('commonSave')}
              </Button>
            </div>
          </Form>
        ) : null}
      </SidePanel>
    </>
  );
}
