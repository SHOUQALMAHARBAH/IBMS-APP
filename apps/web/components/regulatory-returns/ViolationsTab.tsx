'use client';

import { useId, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { permissionRefusalAnyOf } from '../../lib/i18n/permission-refusal';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { ltrIsolateOrNull } from '../../lib/i18n/bidi';
import { formatDate, formatDateTimeToMinute } from '../../lib/i18n/format';
import { legalDisplayName } from '../../lib/i18n/names';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  downloadViolationPaper,
  getInsurerViolations,
  getViolationInsurers,
  recordInsurerViolation,
  recordViolationReport,
  type InsurerViolation,
  type InsurerViolations,
  type RenewalNoticeFault,
  type ViolationKind,
} from '../../lib/regulatory-returns/regulatory-returns-api';
import {
  Badge,
  Button,
  DateField,
  EmptyState,
  Field,
  Form,
  Note,
  PickList,
  Select,
  SidePanel,
  SkeletonList,
  TextArea,
} from '../ui';
import { FieldError } from '../ui/Field';
import { LtrOr } from '../ui/Ltr';
import { formatNumber } from '../../lib/i18n/format';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';
import {
  brLabelStyle,
  brPanelStackStyle,
  brPickFieldStyle,
  brRequiredMarkStyle,
} from '../broker-relations/broker-relations.styles';
import { PaperField } from '../broker-relations/shared';
import { rrPreStyle, rrToolbarStyle } from './regulatory-returns.styles';
import {
  LegalFigureLine,
  LoadFailed,
  OpenPaperButton,
  ShowAllButton,
  useShownRows,
  useTabData,
  type TabRefusal,
} from './shared';

/*
 * MODULE 12 item 12 — an insurer's violation the office came to know of, and the day the Central
 * Bank was told (art. 15/ص).
 *
 * ⛔ THE SYSTEM TELLS THE CENTRAL BANK NOTHING. The office records the day it told it, once, with
 * the paper; after that the act is gone from the row.
 */

const FIRST_ROWS = 25;
const KINDS: readonly ViolationKind[] = [
  'LATE_RENEWAL_NOTICE',
  'NO_RENEWAL_NOTICE',
  'OTHER',
];
const KIND_LABEL: Record<ViolationKind, TranslationKey> = {
  LATE_RENEWAL_NOTICE: 'm12cKindLateNotice',
  NO_RENEWAL_NOTICE: 'm18wViolKindNoNotice',
  OTHER: 'm12cKindOther',
};
/** Both kinds are about one contract's renewal notice, and carry that contract's end date. */
const aboutRenewalNotice = (kind: ViolationKind) =>
  kind === 'LATE_RENEWAL_NOTICE' || kind === 'NO_RENEWAL_NOTICE';

/*
 * MODULE 18 ITEM 4 — `from` is a fault the renewal records offer: the panel opens with its
 * insurer, its policy and its two dates already said, and the person writes what he knows.
 * ⛔ Opening the panel records nothing.
 */
type Panel =
  | { kind: 'new'; from?: RenewalNoticeFault }
  | { kind: 'report'; row: InsurerViolation }
  | null;
type InsurerOption = { id: string; name: string; nameAr: string | null };

interface Draft {
  insurerId: string;
  kind: ViolationKind;
  event: string;
  contractEndsOn: string;
  noticeReceivedOn: string;
  knownOn: string;
  reportedOn: string;
}
const EMPTY_DRAFT: Draft = {
  insurerId: '',
  kind: 'LATE_RENEWAL_NOTICE',
  event: '',
  contractEndsOn: '',
  noticeReceivedOn: '',
  knownOn: '',
  reportedOn: '',
};

const refusal: TabRefusal = (t) =>
  permissionRefusalAnyOf(t, 'm12cRefusalViolations', [
    'insurer-violation.read',
    'insurer-violation.manage',
  ]);

export function ViolationsTab({ canManage }: { canManage: boolean }) {
  const { t, tPlural, language } = useLanguage();
  const { data, setData, error, reload } = useTabData<InsurerViolations>(
    getInsurerViolations,
    refusal,
  );

  // A link from one renewal opens the register on its policy alone, until «اعرض الكل».
  const searchParams = useSearchParams();
  const [onePolicy, setOnePolicy] = useState(() => searchParams.get('policy'));
  const [panel, setPanel] = useState<Panel>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [file, setFile] = useState<File | null>(null);
  const [insurers, setInsurers] = useState<InsurerOption[] | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const pickId = useId();

  const inView = (row: { policyId?: string | null }) =>
    onePolicy === null || row.policyId === onePolicy;
  const listed = (data?.violations ?? []).filter(inView);
  const rows = useShownRows(listed, FIRST_ROWS);

  if (error) {
    return (
      <LoadFailed
        message={error}
        onRetry={() => void reload()}
        testId="rr-violations-error"
      />
    );
  }
  if (data === null) {
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  }

  const view = data;
  const date = (iso: string) => formatDate(iso, language);
  const set = (part: Partial<Draft>) => setDraft((d) => ({ ...d, ...part }));
  const nameOf = (row: { insurerName: string; insurerNameAr: string | null }) =>
    legalDisplayName(
      { legalName: row.insurerName, legalNameAr: row.insurerNameAr },
      language,
    );

  function showEveryPolicy() {
    setOnePolicy(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('policy');
    window.history.replaceState(null, '', url);
  }

  function open(next: Exclude<Panel, null>) {
    const from = next.kind === 'new' ? next.from : undefined;
    setPanel(next);
    setDraft(
      from === undefined
        ? EMPTY_DRAFT
        : {
            ...EMPTY_DRAFT,
            insurerId: from.insurerId,
            kind: from.kind,
            contractEndsOn: from.contractEndsOn,
            noticeReceivedOn: from.noticeReceivedOn ?? '',
          },
    );
    setFile(null);
    setAttempted(false);
    setPanelError(null);
    setMessage(null);
    // The company of an offered fault is already named: the list of companies is not asked for.
    if (next.kind === 'new' && from === undefined && insurers === null) {
      getViolationInsurers()
        .then(setInsurers)
        .catch((err: unknown) =>
          setPanelError(actionErrorText(err, t, 'm12cLoadError')),
        );
    }
  }

  async function save() {
    if (panel === null) return;
    // The company is a pick-list and not a native box: its own refusal is drawn under it.
    if (panel.kind === 'new' && draft.insurerId === '') return;
    setBusy(true);
    setPanelError(null);
    try {
      if (panel.kind === 'new') {
        setData(
          await recordInsurerViolation(
            {
              insurerId: draft.insurerId,
              kind: draft.kind,
              event: draft.event.trim(),
              contractEndsOn: aboutRenewalNotice(draft.kind)
                ? draft.contractEndsOn
                : undefined,
              // A notice that never came has no day it arrived.
              noticeReceivedOn:
                draft.kind === 'LATE_RENEWAL_NOTICE'
                  ? draft.noticeReceivedOn
                  : undefined,
              knownOn: draft.knownOn,
              reportedOn: draft.reportedOn || undefined,
              policyId: panel.from?.policyId,
            },
            file,
          ),
        );
      } else {
        setData(
          await recordViolationReport(panel.row.id, draft.reportedOn, file),
        );
      }
      setPanel(null);
      setMessage(t('m12cSaved'));
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm12cActionError'));
    } finally {
      setBusy(false);
    }
  }

  function noticeLine(row: InsurerViolation) {
    if (row.noticeDaysBeforeEnd === null) return null;
    const asked = view.noticeFigure?.value ?? null;
    const before = row.noticeDaysBeforeEnd >= 0;
    const days = (count: number) => tPlural('m7PeriodDays', count);
    return (
      <p style={cfLineStyle} data-notice-days={row.noticeDaysBeforeEnd}>
        {before
          ? t('m12cNoticeDaysBefore', { الأيام: days(row.noticeDaysBeforeEnd) })
          : t('m12cNoticeDaysAfter', {
              الأيام: days(-row.noticeDaysBeforeEnd),
            })}
        {asked === null ? null : (
          <> {t('m12cNoticeDaysAsked', { الأيام: days(asked) })}</>
        )}
      </p>
    );
  }

  function card(row: InsurerViolation) {
    return (
      <li key={row.id} style={cfCardStyle} data-violation={row.id}>
        <div style={cfRowStyle}>
          <h3 style={cfHeadingStyle}>
            <bdi>{nameOf(row)}</bdi>
          </h3>
          <Badge tone="neutral" data-violation-kind={row.kind}>
            {t(KIND_LABEL[row.kind])}
          </Badge>
          {row.reportedOn === null ? (
            <Badge tone="warning" data-reported="no">
              {t('m12cNotReportedBadge')}
            </Badge>
          ) : (
            <Badge tone="success" data-reported="yes">
              {t('m12cReportedBadge')}
            </Badge>
          )}
        </div>
        <p style={rrPreStyle}>
          <bdi>{row.event}</bdi>
        </p>
        {aboutRenewalNotice(row.kind) ? (
          <>
            <p style={cfQuietStyle}>
              {row.contractEndsOn
                ? t('m12cContractEnds', { التاريخ: date(row.contractEndsOn) })
                : null}
              {row.contractEndsOn && row.noticeReceivedOn ? ' · ' : null}
              {row.noticeReceivedOn
                ? t('m12cNoticeReceived', {
                    التاريخ: date(row.noticeReceivedOn),
                  })
                : null}
            </p>
            {noticeLine(row)}
          </>
        ) : null}
        <p style={cfQuietStyle}>
          {t('m12cKnownOn', { التاريخ: date(row.knownOn) })}
        </p>
        <p style={cfLineStyle} data-report-line={row.id}>
          {row.reportedOn !== null
            ? t('m12cReportedOn', { التاريخ: date(row.reportedOn) })
            : t('m12cNotReportedSince', {
                الأيام: row.daysKnownUnreported ?? 0,
              })}
          {row.reportedOn !== null && row.reportRecordedByName ? (
            <>
              {' — '}
              {t('m12cReportRecordedBy', { الاسم: row.reportRecordedByName })}
            </>
          ) : null}
        </p>
        <p style={cfQuietStyle}>
          {t('m12cRecordedBy', {
            الاسم: row.recordedByName ?? t('m12cUnknownPerson'),
            الوقت: formatDateTimeToMinute(row.recordedAt, language),
          })}
        </p>
        <div style={cfRowStyle}>
          {row.hasPaper ? (
            <OpenPaperButton
              label={t('m12cOpenPaper')}
              fileName={null}
              fallbackName={t('m12cViolationPaperName')}
              fetchPaper={() => downloadViolationPaper(row.id)}
              testId={`rr-violation-paper-${row.id}`}
            />
          ) : null}
          {canManage && row.reportedOn === null ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => open({ kind: 'report', row })}
              data-testid={`rr-violation-report-${row.id}`}
            >
              {t('m12cRecordReport')}
            </Button>
          ) : null}
        </div>
      </li>
    );
  }

  /* How late, in days: the law's figure less the days before the end the notice did arrive. Said
     only where the figure is held — without it «late» is still a fact and the number is not. */
  function faultLine(fault: RenewalNoticeFault) {
    if (fault.kind === 'NO_RENEWAL_NOTICE') return t('m18wViolNever');
    const asked = view.noticeFigure?.value ?? null;
    if (asked === null || fault.noticeDaysBeforeEnd === null) {
      return t('m18wViolLateNoFigure');
    }
    return t('m18wViolLate', {
      الأيام: tPlural('m7PeriodDays', asked - fault.noticeDaysBeforeEnd),
    });
  }

  function faultFacts(fault: RenewalNoticeFault) {
    return (
      <>
        <p style={cfQuietStyle}>
          {t('m18wViolPolicy')}
          {': '}
          <LtrOr
            value={fault.policyNumber}
            fallback={t('m18wNoPolicyNumber')}
          />
        </p>
        <p style={cfQuietStyle}>
          {t('m12cContractEnds', { التاريخ: date(fault.contractEndsOn) })}
          {fault.noticeReceivedOn ? (
            <>
              {' · '}
              {t('m12cNoticeReceived', {
                التاريخ: date(fault.noticeReceivedOn),
              })}
            </>
          ) : null}
        </p>
      </>
    );
  }

  function faultCard(fault: RenewalNoticeFault) {
    return (
      <li
        key={fault.policyId}
        style={cfCardStyle}
        data-renewal-fault={fault.policyId}
        data-renewal-fault-kind={fault.kind}
      >
        <div style={cfRowStyle}>
          <h3 style={cfHeadingStyle}>
            <bdi>{nameOf(fault)}</bdi>
          </h3>
        </div>
        {faultFacts(fault)}
        <p style={cfLineStyle} data-renewal-fault-line="">
          {faultLine(fault)}
        </p>
        {canManage ? (
          <div style={cfRowStyle}>
            <Button
              variant="secondary"
              size="sm"
              aria-label={t('m18wViolRecordAria', {
                الشركة: nameOf(fault),
                الرقم:
                  ltrIsolateOrNull(fault.policyNumber) ??
                  t('m18wNoPolicyNumber'),
              })}
              onClick={() => open({ kind: 'new', from: fault })}
              data-testid={`rr-renewal-fault-record-${fault.policyId}`}
            >
              {t('m18wViolRecord')}
            </Button>
          </div>
        ) : null}
      </li>
    );
  }

  const offered = (view.fromRenewals ?? []).filter(inView);
  const from = panel?.kind === 'new' ? panel.from : undefined;

  const labels: Record<string, string> = {
    kind: t('m12cViolationKind'),
    event: t('m12cEvent'),
    contractEndsOn: t('m12cContractEndsOn'),
    noticeReceivedOn: t('m12cNoticeReceivedOn'),
    knownOn: t('m12cKnownOnLabel'),
    reportedOn: t('m12cReportedOnLabel'),
    file: t('m12cReportPaper'),
  };

  const submit = (
    <div data-act-submit="">
      <Button
        type="submit"
        variant="primary"
        loading={busy}
        onClick={() => setAttempted(true)}
        data-testid="rr-violation-save"
      >
        {t('commonSave')}
      </Button>
    </div>
  );

  const paperBox = (
    <PaperField
      label={t('m12cReportPaper')}
      hint={t('m12cReportPaperHint')}
      name="file"
      file={file}
      onChoose={setFile}
      testId="rr-field-paper"
    />
  );

  const insurerRefused = attempted && draft.insurerId === '';

  const panelBody =
    panel === null ? null : panel.kind === 'new' ? (
      <Form
        labels={labels}
        style={cfFormStyle}
        onValidSubmit={() => void save()}
      >
        {from !== undefined ? (
          /* An offered fault: its company, its policy and its dates are SAID, not asked for —
             they are the renewal record's own, and the api checks the policy is that company's. */
          <div style={cfCardStyle} data-testid="rr-violation-from-renewal">
            <div style={cfRowStyle}>
              <h3 style={cfHeadingStyle}>
                <bdi>{nameOf(from)}</bdi>
              </h3>
              <Badge tone="neutral" data-violation-kind={from.kind}>
                {t(KIND_LABEL[from.kind])}
              </Badge>
            </div>
            {faultFacts(from)}
            <p style={cfQuietStyle}>{t('m18wViolFromRenewal')}</p>
          </div>
        ) : (
          <>
            <div style={brPickFieldStyle} data-testid="rr-field-insurer-box">
              {/* A drawn label: the list's own `label` names it for a screen reader only. */}
              <span>
                <span style={brLabelStyle}>{t('m12cColInsurer')}</span>
                <span aria-hidden="true" style={brRequiredMarkStyle}>
                  *
                </span>
              </span>
              {insurers === null ? (
                <SkeletonList rows={2} label={t('commonLoading')} />
              ) : (
                <PickList
                  label={t('m12cColInsurer')}
                  searchLabel={t('m12cInsurerSearch')}
                  noMatchesLabel={t('commonNoMatches')}
                  // The api resolves each company's name (office-local or from the registry) and
                  // sends the pair; nothing here reads an insurer row's own name column.
                  options={insurers.map((choice) => ({
                    value: choice.id,
                    label: legalDisplayName(
                      { legalName: choice.name, legalNameAr: choice.nameAr },
                      language,
                    ),
                  }))}
                  selected={draft.insurerId === '' ? [] : [draft.insurerId]}
                  onChange={(next) => set({ insurerId: next[0] ?? '' })}
                  testId="rr-field-insurer"
                  invalid={insurerRefused}
                  describedBy={insurerRefused ? `${pickId}-error` : undefined}
                />
              )}
              {insurerRefused ? (
                <FieldError id={`${pickId}-error`}>
                  {t('m12cInsurerRequired')}
                </FieldError>
              ) : null}
            </div>
            <Field label={t('m12cViolationKind')} name="kind" required>
              {(props) => (
                <Select
                  {...props}
                  name="kind"
                  required
                  value={draft.kind}
                  onChange={(e) =>
                    set({ kind: e.target.value as ViolationKind })
                  }
                  data-testid="rr-field-kind"
                >
                  {KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {t(KIND_LABEL[kind])}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </>
        )}
        <Field
          label={t('m12cEvent')}
          name="event"
          required
          hint={t('m12cEventHint')}
        >
          {(props) => (
            <TextArea
              {...props}
              name="event"
              dir="auto"
              required
              minLength={10}
              maxLength={2000}
              value={draft.event}
              onChange={(e) => set({ event: e.target.value })}
              data-testid="rr-field-event"
            />
          )}
        </Field>
        {from === undefined && aboutRenewalNotice(draft.kind) ? (
          <>
            <DateField
              label={t('m12cContractEndsOn')}
              name="contractEndsOn"
              value={draft.contractEndsOn}
              onChange={(next) => set({ contractEndsOn: next })}
              required
              testId="rr-field-contractEndsOn"
            />
            {draft.kind === 'LATE_RENEWAL_NOTICE' ? (
              <DateField
                label={t('m12cNoticeReceivedOn')}
                name="noticeReceivedOn"
                value={draft.noticeReceivedOn}
                onChange={(next) => set({ noticeReceivedOn: next })}
                notFuture
                required
                testId="rr-field-noticeReceivedOn"
              />
            ) : null}
          </>
        ) : null}
        <DateField
          label={t('m12cKnownOnLabel')}
          name="knownOn"
          value={draft.knownOn}
          onChange={(next) => set({ knownOn: next })}
          notFuture
          required
          testId="rr-field-knownOn"
        />
        <DateField
          label={t('m12cReportedOnLabel')}
          name="reportedOn"
          value={draft.reportedOn}
          onChange={(next) => set({ reportedOn: next })}
          notFuture
          min={draft.knownOn || undefined}
          hint={t('m12cReportedOnHint')}
          testId="rr-field-reportedOn"
        />
        {paperBox}
        {submit}
      </Form>
    ) : (
      <Form
        labels={labels}
        style={cfFormStyle}
        onValidSubmit={() => void save()}
      >
        <p style={cfLineStyle}>
          <bdi>{nameOf(panel.row)}</bdi>
          {' — '}
          {t('m12cKnownOn', { التاريخ: date(panel.row.knownOn) })}
        </p>
        <Note tone="info">{t('m12cReportOnce')}</Note>
        <DateField
          label={t('m12cReportedOnLabel')}
          name="reportedOn"
          value={draft.reportedOn}
          onChange={(next) => set({ reportedOn: next })}
          notFuture
          min={panel.row.knownOn}
          required
          testId="rr-field-reportedOn"
        />
        {paperBox}
        {submit}
      </Form>
    );

  return (
    <div style={brPanelStackStyle} data-testid="rr-violations">
      <div style={rrToolbarStyle}>
        <LegalFigureLine figure={view.noticeFigure} testId="rr-notice-figure" />
        {canManage ? (
          <Button
            variant="primary"
            onClick={() => open({ kind: 'new' })}
            data-testid="rr-violation-new"
          >
            {t('m12cNewViolation')}
          </Button>
        ) : null}
      </div>
      <Note tone="info" data-testid="rr-violations-notice">
        {t('m12cViolationsNotice')}
      </Note>
      {message ? (
        <Note tone="info" role="status" data-testid="rr-violations-message">
          {message}
        </Note>
      ) : null}
      {onePolicy !== null ? (
        <Note tone="neutral" data-testid="rr-violations-one-policy">
          {t('m18wViolOnePolicy')}{' '}
          {offered.length === 0 && listed.length === 0
            ? t('m18wViolOnePolicyNone')
            : null}{' '}
          <Button
            variant="secondary"
            size="sm"
            onClick={showEveryPolicy}
            data-testid="rr-violations-every-policy"
          >
            {t('m18wViolShowAll')}
          </Button>
        </Note>
      ) : null}
      {onePolicy === null && view.unreported > 0 ? (
        <Note tone="warning" data-testid="rr-violations-unreported">
          {t('m12cUnreportedCount', { العدد: view.unreported })}
        </Note>
      ) : null}

      {offered.length > 0 ? (
        <section
          style={brPanelStackStyle}
          aria-labelledby={`${pickId}-from-renewals`}
          data-testid="rr-renewal-faults"
        >
          <h2 id={`${pickId}-from-renewals`} style={cfHeadingStyle}>
            {t('m18wViolHeading')}
          </h2>
          <p style={cfQuietStyle}>{t('m18wViolIntro')}</p>
          <ul style={cfListStyle}>{offered.map(faultCard)}</ul>
        </section>
      ) : null}

      {listed.length === 0 ? (
        onePolicy !== null ? null : (
          <EmptyState
            title={t('m12cViolationsEmpty')}
            description={
              canManage
                ? t('m12cViolationsEmptyNext')
                : t('m12cViolationsEmptyNextReader')
            }
            data-testid="rr-violations-empty"
          />
        )
      ) : (
        <>
          <ul style={cfListStyle} data-testid="rr-violations-list">
            {rows.shown.map(card)}
          </ul>
          <ShowAllButton
            total={listed.length}
            all={rows.all}
            hidden={rows.hidden}
            onToggle={() => rows.setAll(!rows.all)}
            testId="rr-violations-all"
          />
        </>
      )}

      <SidePanel
        open={panel !== null}
        heading={t(
          panel?.kind === 'report'
            ? 'm12cRecordReport'
            : 'm12cNewViolationHeading',
        )}
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        testId="rr-violation-panel"
        error={panelError}
      >
        {panelBody}
      </SidePanel>
    </div>
  );
}
