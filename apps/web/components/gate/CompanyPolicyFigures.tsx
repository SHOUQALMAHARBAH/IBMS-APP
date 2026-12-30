'use client';

import { useEffect, useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatMoney, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  companyGetPolicyFigures,
  type CompanyPolicyFigures as Figures,
} from '../../lib/gate/gate-policy-company-api';
import {
  ErrorState,
  SkeletonList,
  Table,
  Td,
  Th,
  Tile,
  Tiles,
  Tr,
} from '../ui';
import {
  cgHeadingStyle,
  cgQuietStyle,
  ciStackStyle,
} from './company-gate.styles';

/**
 * MODULE 19 PART 2 ITEM 13 — from a chosen quotation to an arrived policy, and what is still open per
 * office. Each figure says what it counts and out of how many; one with nothing to count says so.
 */
export function CompanyPolicyFigures() {
  const { t, language } = useLanguage();
  const [figures, setFigures] = useState<Figures | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setFigures(await companyGetPolicyFigures());
        setError(null);
      } catch (err) {
        setError(actionErrorText(err, t, 'm19CoFigLoadError'));
      }
    })();
  }, [t]);

  if (error) return <ErrorState title={error} />;
  if (figures === null) return <SkeletonList label={t('commonLoading')} />;

  const none = t('m19CoFigNothingYet');
  const n = (value: number) =>
    formatNumber(Math.round(value * 10) / 10, language);
  const percent = (value: number | null | undefined) =>
    value == null ? none : t('m19CoFigPercent', { العدد: n(value) });
  const open = figures.openReceivables ?? [];

  return (
    <section style={ciStackStyle} data-testid="company-policy-figures">
      <h2 style={cgHeadingStyle}>{t('m19CiFigHeading')}</h2>
      <Tiles>
        <Tile
          icon="certificate"
          value={percent(figures.quoteToPolicyPercent)}
          label={t('m19CiFigToPolicy')}
          meta={t('m19CiFigToPolicyMeta', {
            الصادر: n(figures.issued ?? 0),
            المختار: n(figures.chosen ?? 0),
          })}
          data-figure="quote-to-policy"
        />
        <Tile
          icon="clock"
          value={
            figures.averageIssueHours == null
              ? none
              : t('m19CoFigHours', { العدد: n(figures.averageIssueHours) })
          }
          label={t('m19CiFigTime')}
          meta={t('m19CiFigTimeMeta')}
          data-figure="issue-time"
        />
        <Tile
          icon="outbox-stack"
          value={percent(figures.deliveryPercent)}
          label={t('m19CiFigDelivery')}
          meta={t('m19CiFigDeliveryMeta', {
            الواصل: n(figures.delivered ?? 0),
            المرسل: n(figures.versions ?? 0),
          })}
          data-figure="delivery"
        />
        <Tile
          icon="coins"
          value={formatMoney(figures.openTotal ?? '0', language)}
          label={t('m19CiFigOpen')}
          meta={t('m19CiFigOpenMeta')}
          data-figure="open"
        />
      </Tiles>
      <h2 style={cgHeadingStyle}>{t('m19CiFigPerOffice')}</h2>
      {open.length === 0 ? (
        <p style={cgQuietStyle}>{t('m19CiFigNothingOpen')}</p>
      ) : (
        <Table data-testid="company-open-per-office">
          <thead>
            <tr>
              <Th>{t('m19CoColOffice')}</Th>
              <Th numeric>{t('m19CiOpen')}</Th>
            </tr>
          </thead>
          <tbody>
            {open.map((row) => (
              <Tr key={row.officeName}>
                <Td>
                  <bdi>{row.officeName || t('commonEmptyField')}</bdi>
                </Td>
                <Td numeric>{formatMoney(row.amount, language)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </section>
  );
}
