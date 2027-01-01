'use client';

import Link from 'next/link';

import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
} from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { legalFigureText } from '../../lib/legal-value/legal-value-unit';
import type {
  PolicyEndNoticeKind,
  RenewalCaseRecord,
  RenewalLawDate,
} from '../../lib/renewal/renewal-api';
import { noticeChannelWord } from '../../lib/renewal/renewal-record';
import {
  CUSTOMER_INTENT_WORD,
  INSURER_NOTICE_WORD,
  instrumentName,
} from '../../lib/renewal/renewal-words';
import { Badge, Button, Note } from '../ui';
import { EndNoticeList } from './EndNoticeList';
import {
  rrCardStyle,
  rrGridStyle,
  rrHeadRowStyle,
  rrHeadingStyle,
  rrLineStyle,
  rrListRowStyle,
  rrListStyle,
  rrQuietStyle,
  rrRowStyle,
  rrSubHeadingStyle,
  rrTightStackStyle,
} from './renewal-record.styles';
import { rwTextLinkStyle } from './renewal-work.styles';

/** The insurer has said it wishes to renew — only then is there an intent to pass on. */
export function insurerSaidItWishes(record: RenewalCaseRecord): boolean {
  return record.insurerNotices.some((notice) => notice.wishesToRenew);
}

/**
 * One of the law's two dates: its last day, the figure it is counted from, and the article and
 * instrument EXACTLY as the api sends them.
 *
 * ⛔ The legal text is never quoted or reworded here — a rule of the law is named by its article.
 */
function LawDate({
  term,
  date,
  figure,
  testId,
}: {
  term: string;
  date: RenewalLawDate;
  /** The figure the day is counted from, already in words; null where the law's row is not held. */
  figure: string | null;
  testId: string;
}) {
  const { language, t } = useLanguage();
  return (
    <div style={rrTightStackStyle} data-testid={testId}>
      <h3 style={rrSubHeadingStyle}>{term}</h3>
      {date.lastDay !== null ? (
        <p style={rrLineStyle} data-law-last-day={date.lastDay}>
          <strong>{formatDate(date.lastDay, language)}</strong>
        </p>
      ) : (
        <p style={rrLineStyle} data-law-last-day="">
          {date.figure === null ? t('m18kLawNoFigure') : t('m18kLawNoEndDate')}
        </p>
      )}
      {figure !== null ? <p style={rrQuietStyle}>{figure}</p> : null}
      {date.article !== null || date.instrument !== null ? (
        <p style={rrQuietStyle} data-law-article={date.article ?? ''}>
          {date.article !== null ? <bdi>{date.article}</bdi> : null}
          {date.article !== null && date.instrument !== null ? ' — ' : null}
          {date.instrument !== null ? (
            <bdi>{instrumentName(t, date.instrument)}</bdi>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

/**
 * MODULE 18 ITEMS 3, 4 AND 5 — the law's two dates, the insurer's renewal notice, and what the
 * customer was told.
 *
 * Everything here is READ from the record; the two acts it offers (for a holder of
 * `renewal.notice.record`, on an open renewal) only ask the page to open their panel.
 */
export function RenewalDatesTab({
  record,
  canRecordNotices,
  canOpenViolations,
  onInsurerNotice,
  onEndNotice,
}: {
  record: RenewalCaseRecord;
  canRecordNotices: boolean;
  canOpenViolations: boolean;
  onInsurerNotice: () => void;
  onEndNotice: (kind: PolicyEndNoticeKind) => void;
}) {
  const { language, t, tPlural } = useLanguage();
  const mayAct = canRecordNotices && record.open;
  const insurer = record.insurerNotice;
  const intent = record.customerIntent;
  const insurerFigure = record.lawDates.insurerNotice.figure;
  const customerFigure = record.lawDates.customerNotice.figure;
  const told = record.endDateTold;
  const toldChannel = told ? noticeChannelWord(told.channel) : null;
  const intentChannel =
    intent.channel !== null ? noticeChannelWord(intent.channel) : null;
  const insurerIsLate =
    insurer.state === 'LATE' || insurer.state === 'NEVER_CAME';
  const intentIsLate =
    intent.state === 'OVERDUE' || intent.state === 'TOLD_LATE';

  return (
    <div style={rrGridStyle}>
      <section
        style={rrCardStyle}
        aria-labelledby="renewal-law-heading"
        data-testid="renewal-law-dates"
      >
        <h2 id="renewal-law-heading" style={rrHeadingStyle}>
          {t('m18kLawHeading')}
        </h2>
        <LawDate
          term={t('m18kLawInsurerTerm')}
          date={record.lawDates.insurerNotice}
          figure={
            insurerFigure !== null
              ? t('m18kLawBefore', {
                  المدة: legalFigureText(
                    insurerFigure,
                    'CALENDAR_DAYS',
                    language,
                  ),
                })
              : null
          }
          testId="renewal-law-insurer"
        />
        <LawDate
          term={t('m18kLawCustomerTerm')}
          date={record.lawDates.customerNotice}
          figure={
            customerFigure !== null
              ? t('m18kLawBefore', {
                  المدة: legalFigureText(customerFigure, 'MONTHS', language),
                })
              : null
          }
          testId="renewal-law-customer"
        />
        <Note tone="neutral" data-testid="renewal-law-window-note">
          {t('m18kLawIntro')}
        </Note>
      </section>

      <section
        style={rrCardStyle}
        aria-labelledby="renewal-insurer-heading"
        data-testid="renewal-insurer-notice"
      >
        <div style={rrHeadRowStyle}>
          <h2 id="renewal-insurer-heading" style={rrHeadingStyle}>
            {t('m18kInsurerHeading')}
          </h2>
          {mayAct ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={onInsurerNotice}
              data-testid="renewal-insurer-notice-record"
            >
              {t('m18kActInsurerNotice')}
            </Button>
          ) : null}
        </div>
        <div style={rrRowStyle}>
          <Badge
            tone={insurerIsLate ? 'warning' : 'neutral'}
            data-insurer-notice-state={t(INSURER_NOTICE_WORD[insurer.state])}
          >
            {t(INSURER_NOTICE_WORD[insurer.state])}
          </Badge>
          {insurer.wishesToRenew !== null ? (
            <Badge tone={insurer.wishesToRenew ? 'info' : 'neutral'}>
              {insurer.wishesToRenew
                ? t('m18kInsurerWishes')
                : t('m18kInsurerDoesNotWish')}
            </Badge>
          ) : null}
        </div>
        {insurer.daysLate !== null && insurer.state === 'LATE' ? (
          <p style={rrLineStyle} data-testid="renewal-insurer-late-by">
            {t('m18kInsurerLateBy', {
              المدّة: tPlural('m7PeriodDays', insurer.daysLate),
            })}
          </p>
        ) : null}
        {insurer.daysLate !== null && insurer.state === 'NEVER_CAME' ? (
          <p style={rrLineStyle} data-testid="renewal-insurer-late-by">
            {t('m18kInsurerNeverCameFor', {
              المدّة: tPlural('m7PeriodDays', insurer.daysLate),
            })}
          </p>
        ) : null}

        {record.insurerNotices.length === 0 ? (
          <p style={rrQuietStyle} data-testid="renewal-insurer-notices-none">
            {t('m18kInsurerNone')}
          </p>
        ) : (
          <ul style={rrListStyle} data-testid="renewal-insurer-notices">
            {record.insurerNotices.map((notice) => (
              <li
                key={notice.id}
                style={rrListRowStyle}
                data-insurer-notice={notice.id}
              >
                <p style={rrLineStyle}>
                  <strong>
                    {t('m18kInsurerRowArrived', {
                      التاريخ: formatDate(notice.receivedOn, language),
                    })}
                  </strong>
                  {' — '}
                  {notice.wishesToRenew
                    ? t('m18kWishesYes')
                    : t('m18kWishesNo')}
                </p>
                <p style={rrQuietStyle}>
                  {notice.premium !== null
                    ? t('m18kInsurerRowPremium', {
                        المبلغ: formatMoney(notice.premium, language),
                      })
                    : t('m18kInsurerRowNoTerms')}
                  {notice.taxes
                    ? ` · ${t('m19OiNoticeTaxes', {
                        المبلغ: formatMoney(notice.taxes, language),
                      })}`
                    : null}
                  {notice.fees
                    ? ` · ${t('m19OiNoticeFees', {
                        المبلغ: formatMoney(notice.fees, language),
                      })}`
                    : null}
                  {notice.fromCompany
                    ? null
                    : ` · ${t(
                        notice.hasPaper
                          ? 'm18kInsurerRowPaper'
                          : 'm18kInsurerRowNoPaper',
                      )}`}
                </p>
                {notice.conditions ? (
                  <p style={rrQuietStyle}>
                    {t('m19OiNoticeConditions', { الشروط: notice.conditions })}
                  </p>
                ) : null}
                <p style={rrQuietStyle}>
                  {notice.fromCompany ? (
                    <span data-notice-from-company="">
                      {t('m19OiNoticeFromCompany', {
                        الوقت: formatDateTime(
                          notice.sentAt ?? notice.recordedAt,
                          language,
                        ),
                      })}
                    </span>
                  ) : (
                    t('m10RecordedBy', {
                      الاسم:
                        notice.recordedByName ?? t('commonNameNotResolved'),
                      الوقت: formatDateTime(notice.recordedAt, language),
                    })
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
        {insurerIsLate && canOpenViolations ? (
          <p style={rrLineStyle}>
            <Link
              href={`/regulator-returns?tab=violations&policy=${record.policyId}`}
              style={rwTextLinkStyle}
              data-testid="renewal-open-violations"
            >
              {t('m18kOpenViolations')}
            </Link>
          </p>
        ) : null}
        <p style={rrQuietStyle}>{t('m18kInsurerNeverRewritten')}</p>
      </section>

      <section
        style={rrCardStyle}
        aria-labelledby="renewal-tell-heading"
        data-testid="renewal-tell"
      >
        <div style={rrHeadRowStyle}>
          <h2 id="renewal-tell-heading" style={rrHeadingStyle}>
            {t('m18kTellHeading')}
          </h2>
          {mayAct ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onEndNotice('END_DATE')}
              data-testid="renewal-end-notice-record"
            >
              {t('m18kActTell')}
            </Button>
          ) : null}
        </div>

        <div style={rrTightStackStyle} data-testid="renewal-end-date-told">
          <h3 style={rrSubHeadingStyle}>{t('m18rNoticeKindEndDate')}</h3>
          {told ? (
            <p style={rrLineStyle}>
              {t('m18kToldOnBy', {
                التاريخ: formatDate(told.toldOn, language),
                الوسيلة: toldChannel ? t(toldChannel) : t('m18kNotRecorded'),
              })}
            </p>
          ) : (
            <p style={rrLineStyle}>{t('m18kEndDateNotTold')}</p>
          )}
        </div>

        <div style={rrTightStackStyle} data-testid="renewal-customer-intent">
          <h3 style={rrSubHeadingStyle}>{t('m18rNoticeKindInsurerIntent')}</h3>
          <div style={rrRowStyle}>
            <Badge
              tone={intentIsLate ? 'warning' : 'neutral'}
              data-customer-intent-state={t(CUSTOMER_INTENT_WORD[intent.state])}
            >
              {t(CUSTOMER_INTENT_WORD[intent.state])}
            </Badge>
          </div>
          {intent.toldOn !== null ? (
            <p style={rrLineStyle}>
              {t('m18kToldOnBy', {
                التاريخ: formatDate(intent.toldOn, language),
                الوسيلة: intentChannel
                  ? t(intentChannel)
                  : t('m18kNotRecorded'),
              })}
            </p>
          ) : null}
          {intent.state === 'DUE' && intent.daysLeft !== null ? (
            <p style={rrLineStyle} data-testid="renewal-intent-days-left">
              {intent.daysLeft > 0
                ? t('m18kIntentDaysLeft', {
                    المدّة: tPlural('m7PeriodDays', intent.daysLeft),
                  })
                : t('m18kIntentLastDayToday')}
            </p>
          ) : null}
          {intent.insurerNoticeCameAfterLastDay ? (
            <Note tone="neutral" data-testid="renewal-intent-insurer-late">
              {t('m18kIntentInsurerCameLate')}
            </Note>
          ) : null}
        </div>

        <div style={rrTightStackStyle}>
          <h3 style={rrSubHeadingStyle}>{t('m18kNoticesHeading')}</h3>
          <EndNoticeList
            notices={record.endNotices}
            emptyLine={t('m18kNoticesNone')}
            testId="renewal-end-notices"
          />
        </div>
      </section>
    </div>
  );
}
