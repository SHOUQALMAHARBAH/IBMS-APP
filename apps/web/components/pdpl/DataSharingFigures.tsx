'use client';

import { formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type {
  DataSharingApproval,
  DataSharingChannels,
} from '../../lib/pdpl/data-sharing-approval-api';
import { cfGridStyle } from '../claim/claim-follow.styles';
import { FigureCard } from './FigureCard';

/** What waits, and the two figures of PRIV-SOP-06 section 10 for the quarter of today. */
export function DataSharingFigures({
  rows,
  channels,
}: {
  rows: readonly DataSharingApproval[];
  channels: DataSharingChannels | null;
}) {
  const { t, language } = useLanguage();
  const number = (value: number) => formatNumber(value, language);
  const waiting = rows.filter((r) => r.isPending && !r.waitsForInformation);
  const late = waiting.filter(isLate).length;
  return (
    <div style={cfGridStyle}>
      <FigureCard
        title={t('c1vShWaiting')}
        figure={number(waiting.length)}
        beside={
          late > 0 ? t('c1vShWaitingLate', { العدد: number(late) }) : null
        }
        testId="dsa-waiting"
      />
      {channels && channels.approved > 0 ? (
        <FigureCard
          title={t('c1vShQuarter')}
          figure={number(channels.secure)}
          beside={t('c1vShQuarterOf', { العدد: number(channels.approved) })}
          testId="dsa-secure"
        />
      ) : null}
      {channels ? (
        <FigureCard
          title={t('c1vShPlainMail')}
          figure={number(channels.topGradeByPlainMail)}
          beside={null}
          testId="dsa-plain-mail"
        />
      ) : null}
    </div>
  );
}

export const isLate = (row: DataSharingApproval): boolean =>
  row.isPending && Date.parse(row.slaDueAt) < Date.now();
