'use client';

import type { ReactNode } from 'react';

import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type {
  RenewalCaseRecord,
  RenewalRequestState,
} from '../../lib/renewal/renewal-api';
import {
  RENEWAL_REQUEST_WORD,
  instrumentName,
} from '../../lib/renewal/renewal-words';
import { Badge, Button, KeyValue, Note } from '../ui';
import type { BadgeTone } from '../ui';
import {
  rrCardStyle,
  rrHeadRowStyle,
  rrHeadingStyle,
  rrQuietStyle,
  rrRowStyle,
} from './renewal-record.styles';

/** The states in which the article judges nothing — the days are kept, and nothing is derived. */
const NOT_JUDGED: readonly RenewalRequestState[] = [
  'NO_FIGURE',
  'NOT_DERIVED_COMPULSORY',
  'BEFORE_THE_LAW',
];

const TONE: Record<RenewalRequestState, BadgeTone> = {
  NO_FIGURE: 'neutral',
  NOT_DERIVED_COMPULSORY: 'neutral',
  BEFORE_THE_LAW: 'neutral',
  NO_REQUEST: 'neutral',
  AGREED_OTHERWISE: 'neutral',
  REQUEST_LATE: 'warning',
  NOT_YET_WITH_INSURER: 'info',
  AWAITING_INSURER: 'info',
  ACCEPTED: 'success',
  REFUSED: 'warning',
  DEEMED_ACCEPTED: 'info',
};

/**
 * MODULE 18 ITEM 6 — LAW 11 OF 2026 ART. 29/ج, SHOWN WITH ITS ARTICLE.
 *
 * The state is the api's, in words, beside the article and the instrument exactly as they are
 * sent. A refusal that arrived after the last day is shown as LATE, beside the state it could not
 * undo.
 *
 * ⛔ The screen says in so many words that the system issues nothing by itself: «يُعتبر الطلب
 * مقبولاً حكماً» is a state to read, never a policy.
 */
export function RenewalRequestSection({
  record,
  canManage,
  onRecord,
}: {
  record: RenewalCaseRecord;
  canManage: boolean;
  onRecord: () => void;
}) {
  const { language, t } = useLanguage();
  const request = record.request;
  const day = (value: string | null): ReactNode =>
    value !== null ? formatDate(value, language) : t('m18kNotRecorded');

  const answer =
    request.answer === 'ACCEPTED' && request.answeredOn !== null
      ? t('m18kReqAnswerAccepted', {
          التاريخ: formatDate(request.answeredOn, language),
        })
      : request.answer === 'REFUSED' && request.answeredOn !== null
        ? t('m18kReqAnswerRefused', {
            التاريخ: formatDate(request.answeredOn, language),
          })
        : t('m18kReqAnswerNone');

  return (
    <section
      style={rrCardStyle}
      aria-labelledby="renewal-request-heading"
      data-testid="renewal-request"
    >
      <div style={rrHeadRowStyle}>
        <h2 id="renewal-request-heading" style={rrHeadingStyle}>
          {t('m18kRequestHeading')}
        </h2>
        {canManage && record.open ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={onRecord}
            data-testid="renewal-request-record"
          >
            {t('m18kActRequest')}
          </Button>
        ) : null}
      </div>

      <div style={rrRowStyle}>
        <Badge
          tone={TONE[request.state]}
          data-renewal-request-state={t(RENEWAL_REQUEST_WORD[request.state])}
        >
          {t(RENEWAL_REQUEST_WORD[request.state])}
        </Badge>
      </div>
      {request.article !== null || request.instrument !== null ? (
        <p
          style={rrQuietStyle}
          data-testid="renewal-request-article"
          data-law-article={request.article ?? ''}
        >
          {request.article !== null ? <bdi>{request.article}</bdi> : null}
          {request.article !== null && request.instrument !== null
            ? ' — '
            : null}
          {request.instrument !== null ? (
            <bdi>{instrumentName(t, request.instrument)}</bdi>
          ) : null}
        </p>
      ) : null}

      {request.lateRefusalOn !== null ? (
        <Note tone="warning" data-testid="renewal-request-late-refusal">
          {t('m18kReqLateRefusal', {
            التاريخ: formatDate(request.lateRefusalOn, language),
          })}
        </Note>
      ) : null}

      {NOT_JUDGED.includes(request.state) ? (
        <Note tone="neutral" data-testid="renewal-request-not-judged">
          {t('m18kRequestNothingJudged')}
          {request.state === 'BEFORE_THE_LAW' && request.lawAppliesFrom !== null
            ? ` ${t('m18kRequestLawFrom', {
                التاريخ: formatDate(request.lawAppliesFrom, language),
              })}`
            : null}
        </Note>
      ) : null}

      <KeyValue
        data-testid="renewal-request-days"
        rows={[
          {
            term: t('m18kReqLastDayToRequest'),
            value: day(request.lastDayToRequest),
          },
          { term: t('m18kReqRequestedOn'), value: day(request.requestedOn) },
          {
            term: t('m18kReqReachedOn'),
            value: day(request.reachedInsurerOn),
          },
          {
            term: t('m18kReqLastDayToRefuse'),
            value: day(request.lastDayToRefuse),
          },
          { term: t('m18kReqAnswer'), value: answer },
          {
            term: t('m18rRequestAgreedOtherwise'),
            value:
              request.agreedOtherwise === true
                ? t('m18kReqAgreedYes')
                : t('m18kReqAgreedNo'),
          },
        ]}
      />

      <Note tone="info" data-testid="renewal-request-issues-nothing">
        {t('m18kRequestIssuesNothing')}
      </Note>
    </section>
  );
}
