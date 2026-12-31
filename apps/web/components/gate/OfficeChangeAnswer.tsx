'use client';

import type { OfficeGateChange } from '../../lib/gate/gate-policy-office-api';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { formatDate, formatDateTime, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  contractBlockStyle,
  contractQuietStyle,
} from '../policy/contract.styles';
import { GatePapers } from './GatePapers';

/** Where a change asked of the company stands, and what it answered (part 2 item 7). */
export function OfficeChangeAnswer({
  change,
  named = false,
}: {
  change: OfficeGateChange;
  /** Says which change it is, where the endorsement itself is not beside it. */
  named?: boolean;
}) {
  const { t, language } = useLanguage();
  const word = (
    ENUM_LABEL.EndorsementChangeType as Record<string, TranslationKey>
  )[change.changeType];
  const total = formatMoney(change.total ?? '0', language);

  return (
    <div
      style={contractBlockStyle}
      data-gate-change={change.id}
      data-state={change.state}
    >
      {named && word ? <strong>{t(word)}</strong> : null}
      {change.state === 'SENT' ? (
        <p style={contractQuietStyle}>
          {t('m19OiChangeSent', {
            الوقت: formatDateTime(change.sentAt, language),
          })}
        </p>
      ) : change.state === 'REFUSED' ? (
        <p>{t('m19OiChangeRefused', { السبب: change.refusalReason ?? '' })}</p>
      ) : (
        <>
          <p>
            {change.gateCompanyNoticeId
              ? t('m17CnRecordedLine', {
                  التاريخ: formatDate(change.effectiveFrom, language),
                })
              : t('m19OiChangeConfirmed', {
                  الرقم: ltrIsolate(change.endorsementNumber ?? ''),
                  التاريخ: change.issuedOn
                    ? formatDate(change.issuedOn, language)
                    : '',
                })}
          </p>
          <p style={contractQuietStyle}>
            {change.direction === 'POSITIVE'
              ? t('m19OiChangeAdds', { المبلغ: total })
              : change.direction === 'NEGATIVE'
                ? t('m19OiChangeGivesBack', { المبلغ: total })
                : t('m19OiChangeNoMoney')}
          </p>
        </>
      )}
      <GatePapers documents={change.documents} />
    </div>
  );
}
