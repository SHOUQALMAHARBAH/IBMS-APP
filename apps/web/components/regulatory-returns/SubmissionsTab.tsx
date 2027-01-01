'use client';

import { useCallback, useState } from 'react';
import { permissionRefusalAnyOf } from '../../lib/i18n/permission-refusal';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate, formatDateTimeToMinute } from '../../lib/i18n/format';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  downloadSubmissionPaper,
  getSubmissions,
  recordSubmission,
  saveFinancialYearEnd,
  type SubmissionItem,
  type SubmissionKind,
  type SubmissionOverview,
  type SubmissionStatus,
} from '../../lib/regulatory-returns/regulatory-returns-api';
import {
  Badge,
  Button,
  DateField,
  Field,
  Form,
  Note,
  Select,
  SidePanel,
  SkeletonList,
  TextArea,
  type BadgeTone,
} from '../ui';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';
import { brPanelStackStyle } from '../broker-relations/broker-relations.styles';
import { PaperField } from '../broker-relations/shared';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { FinalAccounts } from '../ledger/FinalAccounts';
import {
  rrInlineFormStyle,
  rrPreStyle,
  rrToolbarStyle,
  rrYearFieldStyle,
} from './regulatory-returns.styles';
import {
  LegalFigureLine,
  LoadFailed,
  OpenPaperButton,
  YearSelect,
  useTabData,
  type TabRefusal,
} from './shared';

/*
 * MODULE 12 item 8 — what the office gives the Central Bank each year (art. 18).
 *
 * ⛔ THE SYSTEM SENDS NOTHING. A line here is the office's own record of what it sent, with the
 * paper it sent. Only the final accounts have a date in the text; the other four say so.
 */

const KIND_LABEL: Record<SubmissionKind, TranslationKey> = {
  FINAL_ACCOUNTS: 'm12cKindFinalAccounts',
  BROKERAGE_STATEMENT: 'm12cKindBrokerageStatement',
  PI_POLICY: 'm12cKindPiPolicy',
  ASSOCIATION_MEMBERSHIP: 'm12cKindAssociation',
  FEES_PROOF: 'm12cKindFees',
};
const STATUS_LABEL: Record<SubmissionStatus, TranslationKey> = {
  SENT: 'm12cStatusSent',
  SENT_LATE: 'm12cStatusSentLate',
  NOT_SENT: 'm12cStatusNotSent',
  OVERDUE: 'm12cStatusOverdue',
};
const STATUS_TONE: Record<SubmissionStatus, BadgeTone> = {
  SENT: 'success',
  SENT_LATE: 'warning',
  NOT_SENT: 'neutral',
  OVERDUE: 'danger',
};

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
/** The longest each month can be; the api refuses a day the month does not have. */
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
const MONTH_LABEL: Record<number, TranslationKey> = {
  1: 'm12cMonth1',
  2: 'm12cMonth2',
  3: 'm12cMonth3',
  4: 'm12cMonth4',
  5: 'm12cMonth5',
  6: 'm12cMonth6',
  7: 'm12cMonth7',
  8: 'm12cMonth8',
  9: 'm12cMonth9',
  10: 'm12cMonth10',
  11: 'm12cMonth11',
  12: 'm12cMonth12',
};

/** The years offered: this one and the six before it. */
function yearsUpTo(today: string): number[] {
  const thisYear = Number(today.slice(0, 4));
  return [0, 1, 2, 3, 4, 5, 6].map((back) => thisYear - back);
}

const refusal: TabRefusal = (t) =>
  permissionRefusalAnyOf(t, 'm12cRefusalSubmissions', [
    'regulator-submission.read',
    'regulator-submission.manage',
  ]);

export function SubmissionsTab({ canManage }: { canManage: boolean }) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [year, setYear] = useState<number | undefined>(undefined);
  const fetcher = useCallback(() => getSubmissions(year), [year]);
  const { data, setData, error, reload } = useTabData<SubmissionOverview>(
    fetcher,
    refusal,
  );

  const [target, setTarget] = useState<SubmissionItem | null>(null);
  const [sentOn, setSentOn] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // The year end is typed here; `null` in a box means «as the office already has it».
  const [month, setMonth] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [yearEndBusy, setYearEndBusy] = useState(false);
  const [yearEndError, setYearEndError] = useState<string | null>(null);

  if (error) {
    return (
      <LoadFailed
        message={error}
        onRetry={() => void reload()}
        testId="rr-submissions-error"
      />
    );
  }
  if (data === null) {
    return <SkeletonList rows={5} label={t('commonLoading')} />;
  }

  const view = data;
  const date = (iso: string) => formatDate(iso, language);

  function open(item: SubmissionItem) {
    setTarget(item);
    setSentOn('');
    setNote('');
    setFile(null);
    setPanelError(null);
    setMessage(null);
  }

  async function save() {
    if (target === null) return;
    setBusy(true);
    setPanelError(null);
    try {
      setData(
        await recordSubmission(
          {
            kind: target.kind,
            year: view.year,
            sentOn,
            note: note.trim() || undefined,
          },
          file,
        ),
      );
      setTarget(null);
      setMessage(t('m12cSaved'));
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm12cActionError'));
    } finally {
      setBusy(false);
    }
  }

  const monthValue = month ?? (view.yearEnd ? String(view.yearEnd.month) : '');
  const dayValue = day ?? (view.yearEnd ? String(view.yearEnd.day) : '');
  const dayCount = monthValue === '' ? 31 : DAYS_IN[Number(monthValue) - 1];

  async function saveYearEnd() {
    setYearEndBusy(true);
    setYearEndError(null);
    setMessage(null);
    try {
      await saveFinancialYearEnd({
        month: Number(monthValue),
        day: Number(dayValue),
      });
      setMonth(null);
      setDay(null);
      // The final accounts' date is computed from it: the whole tab is read again.
      await reload();
      setMessage(t('m12cYearEndSaved'));
    } catch (err) {
      setYearEndError(actionErrorText(err, t, 'm12cActionError'));
    } finally {
      setYearEndBusy(false);
    }
  }

  const yearEndBlock = (
    <section style={cfCardStyle} data-testid="rr-year-end">
      <h3 style={cfHeadingStyle}>{t('m12cYearEndHeading')}</h3>
      <p style={cfQuietStyle}>{t('m12cYearEndOwn')}</p>
      <p style={cfLineStyle} data-testid="rr-year-end-current">
        {view.yearEnd
          ? t('m12cYearEndCurrent', {
              اليوم: view.yearEnd.day,
              الشهر: t(MONTH_LABEL[view.yearEnd.month]),
            })
          : t('m12cYearEndNone')}
      </p>
      {canManage ? (
        <Form
          labels={{
            month: t('m12cYearEndMonth'),
            day: t('m12cYearEndDay'),
          }}
          style={rrInlineFormStyle}
          onValidSubmit={() => void saveYearEnd()}
        >
          <Field
            label={t('m12cYearEndMonth')}
            name="month"
            required
            style={rrYearFieldStyle}
          >
            {(props) => (
              <Select
                {...props}
                name="month"
                required
                value={monthValue}
                onChange={(e) => {
                  setMonth(e.target.value);
                  // A day the new month does not have is not kept.
                  const max =
                    e.target.value === ''
                      ? 31
                      : DAYS_IN[Number(e.target.value) - 1];
                  if (dayValue !== '' && Number(dayValue) > max) setDay('');
                }}
                data-testid="rr-year-end-month"
              >
                <option value="">{t('m12cChoose')}</option>
                {MONTHS.map((m) => (
                  <option key={m} value={String(m)}>
                    {t(MONTH_LABEL[m])}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field
            label={t('m12cYearEndDay')}
            name="day"
            required
            style={rrYearFieldStyle}
          >
            {(props) => (
              <Select
                {...props}
                name="day"
                required
                value={dayValue}
                onChange={(e) => setDay(e.target.value)}
                data-testid="rr-year-end-day"
              >
                <option value="">{t('m12cChoose')}</option>
                {Array.from({ length: dayCount }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={String(d)}>
                    {d}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Button
            type="submit"
            variant="primary"
            loading={yearEndBusy}
            data-testid="rr-year-end-save"
          >
            {t('m12cYearEndSave')}
          </Button>
        </Form>
      ) : null}
      {yearEndError ? (
        <Note tone="warning" role="alert" data-testid="rr-year-end-error">
          {yearEndError}
        </Note>
      ) : null}
    </section>
  );

  function dueLine(item: SubmissionItem) {
    if (item.dueOn !== null) {
      return (
        <p style={cfLineStyle} data-due={item.dueOn}>
          {t('m12cDueOn', { التاريخ: date(item.dueOn) })}
        </p>
      );
    }
    if (item.yearEndMissing) {
      return (
        <Note tone="warning" data-due="year-end-missing">
          {t('m12cDueNeedsYearEnd')}{' '}
          {canManage ? null : t('m12cDueNeedsYearEndReader')}
        </Note>
      );
    }
    return (
      <p style={cfQuietStyle} data-due="none">
        {t('m12cNoLegalDate')}
      </p>
    );
  }

  const yearEndInAccounts = view.items.some((item) => item.yearEndMissing);

  return (
    <div style={brPanelStackStyle} data-testid="rr-submissions">
      <Note tone="info" data-testid="rr-submissions-notice">
        {t('m12cSubNotice')}
      </Note>
      <div style={rrToolbarStyle}>
        <YearSelect
          years={yearsUpTo(view.today)}
          value={view.year}
          onChange={(next) => {
            setMessage(null);
            setYear(next);
          }}
          testId="rr-submissions-year"
        />
      </div>
      {message ? (
        <Note tone="info" role="status" data-testid="rr-submissions-message">
          {message}
        </Note>
      ) : null}
      {view.overdue > 0 ? (
        <Note tone="warning" data-testid="rr-submissions-overdue">
          {t('m12cOverdueCount', { العدد: view.overdue })}
        </Note>
      ) : null}

      <ul style={cfListStyle} data-testid="rr-submissions-list">
        {view.items.map((item) => (
          <li key={item.kind} style={cfCardStyle} data-submission={item.kind}>
            <div style={cfRowStyle}>
              <h3 style={cfHeadingStyle}>{t(KIND_LABEL[item.kind])}</h3>
              <Badge tone={STATUS_TONE[item.status]} data-status={item.status}>
                {t(STATUS_LABEL[item.status])}
              </Badge>
            </div>
            <p style={cfQuietStyle}>
              <bdi>{item.article}</bdi>
            </p>
            {item.kind === 'FINAL_ACCOUNTS' ? (
              <>
                <p style={cfQuietStyle}>{t('m12cFinalAccountsUploaded')}</p>
                <LegalFigureLine
                  figure={view.finalAccountsMonths}
                  testId="rr-final-accounts-figure"
                />
                {hasPermission(user, 'ledger.read') ? (
                  <FinalAccounts year={view.year} />
                ) : null}
              </>
            ) : null}
            {dueLine(item)}
            {item.yearEndMissing ? yearEndBlock : null}
            {item.submissions.length === 0 ? (
              <p style={cfQuietStyle} data-nothing-sent={item.kind}>
                {t('m12cNothingSent')}
              </p>
            ) : (
              <ul style={cfListStyle} data-sent={item.kind}>
                {item.submissions.map((s) => (
                  <li key={s.id} data-sent-id={s.id}>
                    <p style={cfLineStyle}>
                      {t('m12cSentOn', { التاريخ: date(s.sentOn) })}
                    </p>
                    {s.note ? (
                      <p style={rrPreStyle}>
                        <bdi>{s.note}</bdi>
                      </p>
                    ) : null}
                    <p style={cfQuietStyle}>
                      {t('m12cRecordedBy', {
                        الاسم: s.recordedByName ?? t('m12cUnknownPerson'),
                        الوقت: formatDateTimeToMinute(s.recordedAt, language),
                      })}
                    </p>
                    <div style={cfRowStyle}>
                      <OpenPaperButton
                        label={t('m12cOpenFile')}
                        fileName={s.fileName}
                        fallbackName={t('m12cFileFallbackName')}
                        fetchPaper={() => downloadSubmissionPaper(s.id)}
                        testId={`rr-submission-paper-${s.id}`}
                      />
                      {s.fileName ? (
                        <span style={cfQuietStyle}>
                          <bdi>{s.fileName}</bdi>
                        </span>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {canManage ? (
              <div style={cfRowStyle}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => open(item)}
                  data-testid={`rr-submission-record-${item.kind}`}
                >
                  {t('m12cRecordSent')}
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      {yearEndInAccounts ? null : yearEndBlock}

      <SidePanel
        open={target !== null}
        heading={
          target === null ? t('m12cRecordSent') : t(KIND_LABEL[target.kind])
        }
        closeLabel={t('commonClose')}
        onClose={() => setTarget(null)}
        testId="rr-submission-panel"
        error={panelError}
      >
        {target === null ? null : (
          <Form
            labels={{
              sentOn: t('m12cSentOnLabel'),
              file: t('m12cSentFile'),
              note: t('m12cNote'),
            }}
            style={cfFormStyle}
            onValidSubmit={() => void save()}
          >
            <p style={cfQuietStyle}>
              {t('m12cRecordSentFor', { السنة: view.year })}
            </p>
            <DateField
              label={t('m12cSentOnLabel')}
              name="sentOn"
              value={sentOn}
              onChange={setSentOn}
              notFuture
              required
              testId="rr-field-sentOn"
            />
            <PaperField
              label={t('m12cSentFile')}
              hint={t('m12cSentFileHint')}
              name="file"
              required
              file={file}
              onChoose={setFile}
              testId="rr-field-file"
            />
            <Field label={t('m12cNote')} name="note">
              {(props) => (
                <TextArea
                  {...props}
                  name="note"
                  dir="auto"
                  maxLength={1000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  data-testid="rr-field-note"
                />
              )}
            </Field>
            <div data-act-submit="">
              <Button
                type="submit"
                variant="primary"
                loading={busy}
                data-testid="rr-submission-save"
              >
                {t('commonSave')}
              </Button>
            </div>
          </Form>
        )}
      </SidePanel>
    </div>
  );
}
