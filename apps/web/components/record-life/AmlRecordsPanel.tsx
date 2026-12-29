'use client';

import { useEffect, useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  getAmlRecords,
  type AmlRecord,
  type AmlRecordKind,
} from '../../lib/record-life/office-records-api';
import {
  cfGridStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfQuietStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { Card, ErrorState, SkeletonList } from '../ui';

/*
 * MODULE 11 item 3 — the records art. 17 of the anti-money-laundering instructions keeps five years at
 * least, each from its own first day. The reports to the Unit are named and never counted here.
 */

const KIND_WORD: Record<AmlRecordKind, TranslationKey> = {
  DUE_DILIGENCE: 'm11rAmlDueDiligence',
  OPERATIONS: 'm11rAmlOperations',
  UNIT_REPORTS: 'm11rAmlUnitReports',
  TRAINING: 'm11rAmlTraining',
};
const STARTS: Record<AmlRecordKind, TranslationKey> = {
  DUE_DILIGENCE: 'm11rAmlFromRelationship',
  OPERATIONS: 'm11rAmlFromRelationship',
  UNIT_REPORTS: 'm11rAmlFromSending',
  TRAINING: 'm11rAmlFromProgramme',
};
const COUNTS = [
  ['noClock', 'm11rAmlNoClock'],
  ['keeping', 'm11rAmlKeeping'],
  ['past', 'm11rAmlPast'],
] as const;

export function AmlRecordsPanel() {
  const { t, language } = useLanguage();
  const [records, setRecords] = useState<AmlRecord[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setRecords(await getAmlRecords());
      } catch (err) {
        setFailed(actionErrorText(err, t, 'm11rAmlLoadError'));
      }
    })();
  }, [t]);

  if (failed) return <ErrorState title={failed} />;
  if (records === null) return <SkeletonList rows={4} label={t('rdLoading')} />;

  return (
    <div style={cfStackStyle} data-testid="aml-records">
      <p style={cfQuietStyle}>{t('m11rAmlIntro')}</p>
      <div style={cfGridStyle}>
        {records.map((record) => (
          <Card key={record.kind} data-aml-kind={record.kind}>
            <div style={cfTightStackStyle}>
              <h3 style={cfHeadingStyle}>{t(KIND_WORD[record.kind])}</h3>
              {record.counts === null ? (
                <p style={cfLineStyle}>{t('m11rAmlUnitReportsWhere')}</p>
              ) : (
                COUNTS.map(([name, word]) => (
                  <p key={name} style={cfLineStyle} data-count={name}>
                    {t(word, {
                      العدد: formatNumber(record.counts?.[name] ?? 0, language),
                    })}
                  </p>
                ))
              )}
              <p style={cfQuietStyle}>{t(STARTS[record.kind])}</p>
              <p style={cfQuietStyle}>
                {t(
                  record.confirmed ? 'm11rAmlPeriodOwn' : 'm11rAmlPeriodLeast',
                  {
                    الأشهر: formatNumber(record.months, language),
                  },
                )}
              </p>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
