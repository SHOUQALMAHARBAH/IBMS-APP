'use client';

import { formatDate, formatDateTime } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { PolicyEndNotice } from '../../lib/renewal/renewal-api';
import {
  endNoticeKindWord,
  noticeChannelWord,
} from '../../lib/renewal/renewal-record';
import {
  rrLineStyle,
  rrListRowStyle,
  rrListStyle,
  rrQuietStyle,
  rrTermTextStyle,
} from './renewal-record.styles';

/**
 * What the customer was told about the end of his policy — one line a notice, newest as the api
 * sends them. Read on the renewal's record and on the policy's own page; written by neither here.
 */
export function EndNoticeList({
  notices,
  emptyLine,
  testId,
}: {
  notices: readonly PolicyEndNotice[];
  /** What the list says when nothing is recorded — each page words its own. */
  emptyLine: string;
  testId: string;
}) {
  const { language, t } = useLanguage();

  if (notices.length === 0) {
    return (
      <p style={rrQuietStyle} data-testid={`${testId}-none`}>
        {emptyLine}
      </p>
    );
  }

  return (
    <ul style={rrListStyle} data-testid={testId}>
      {notices.map((notice) => {
        const channel = noticeChannelWord(notice.channel);
        return (
          <li
            key={notice.id}
            style={rrListRowStyle}
            data-end-notice={notice.id}
          >
            <p style={rrLineStyle}>
              <strong>{t(endNoticeKindWord(notice.kind))}</strong>
              {' — '}
              {t('m18kToldOnBy', {
                التاريخ: formatDate(notice.toldOn, language),
                الوسيلة: channel ? t(channel) : t('m18kNotRecorded'),
              })}
            </p>
            {notice.messageText ? (
              <details data-end-notice-text="">
                <summary>{t('m18kSentText')}</summary>
                <p dir="auto" style={rrTermTextStyle}>
                  {notice.messageText}
                </p>
              </details>
            ) : null}
            <p style={rrQuietStyle}>
              {t('m10RecordedBy', {
                الاسم: notice.recordedByName ?? t('commonNameNotResolved'),
                الوقت: formatDateTime(notice.recordedAt, language),
              })}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
