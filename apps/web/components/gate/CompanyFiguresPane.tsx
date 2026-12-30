'use client';

import { useEffect, useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  companyGetFigures,
  type CompanyFigures,
} from '../../lib/gate/gate-api';
import { ErrorState, SkeletonList, Tile, Tiles } from '../ui';
import { cgQuietStyle, cgStackStyle } from './company-gate.styles';

/**
 * MODULE 19 ITEM 18 — the company's four figures, each counting ONLY that company's own rows
 * (the api computes them from `GateRequest` rows its policy admits to this organization).
 *
 * ⚠️ MOUNTED ONLY FOR A HOLDER OF `gate.figures.read` — the page does not render this pane for
 * anybody else, so the request is never made on their behalf.
 *
 * ⛔ A RATE WITH NOTHING TO DIVIDE BY IS `null` ON THE WIRE AND «لا يوجد ما يُحسب بعد» HERE —
 * never «0%», which would say the company declined nothing rather than received nothing.
 */
export function CompanyFiguresPane() {
  const { t, language } = useLanguage();
  const [figures, setFigures] = useState<CompanyFigures | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setFigures(await companyGetFigures());
        setError(null);
      } catch (err) {
        setError(actionErrorText(err, t, 'm19CoFigLoadError'));
      }
    })();
  }, [t]);

  if (error) return <ErrorState title={error} />;
  if (figures === null) return <SkeletonList label={t('commonLoading')} />;

  const none = t('m19CoFigNothingYet');
  const percent = (value: number | null | undefined): string =>
    value == null
      ? none
      : t('m19CoFigPercent', { العدد: formatNumber(value, language) });
  const hours = figures?.responseTimeHours ?? null;

  return (
    <section style={cgStackStyle} data-testid="company-gate-figures">
      <p style={cgQuietStyle}>{t('m19CoFigIntro')}</p>
      <Tiles>
        <Tile
          icon="inbox"
          value={formatNumber(figures?.received ?? 0, language)}
          label={t('m19CoFigReceived')}
          data-figure="received"
        />
        <Tile
          icon="clock"
          value={
            hours === null
              ? none
              : t('m19CoFigHours', {
                  العدد: formatNumber(Math.round(hours * 10) / 10, language),
                })
          }
          label={t('m19CoFigResponseTime')}
          data-figure="response-time"
        />
        <Tile
          icon="trend"
          value={percent(figures?.responseRatePercent)}
          label={t('m19CoFigResponseRate')}
          data-figure="response-rate"
        />
        <Tile
          icon="info"
          value={percent(figures?.informationRequestRatePercent)}
          label={t('m19CoFigInformationRate')}
          data-figure="information-rate"
        />
        <Tile
          icon="flag"
          value={percent(figures?.declineRatePercent)}
          label={t('m19CoFigDeclineRate')}
          data-figure="decline-rate"
        />
      </Tiles>
    </section>
  );
}
