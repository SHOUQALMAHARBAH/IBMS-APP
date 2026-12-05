'use client';

import {
  DateEcho,
  ErrorState,
  PageHeader,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  getInsurerPayables,
  type InsurerPayablesReport,
} from '../../../lib/insurer-accounting/payables-api';
import { ApiError } from '../../../lib/auth/api-client';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { insurerDisplayName } from '../../../lib/i18n/names';
import { formatDate, formatMoney } from '../../../lib/i18n/format';
import type { Language, TranslationKey } from '../../../lib/i18n/translations';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { translatePlural } from '../../../lib/i18n/plurals';

function oldest(
  daysOutstanding: number,
  collectedAt: string | null,
  language: Language,
  /*
   * ⚠️ `t` IS A PARAMETER because this helper is module-level and `useLanguage` is a hook — the
   * same threading `audit-trail/page.tsx`'s `messageFor` does, and for the same reason: a plain
   * function can still answer in her words if the caller hands it the dictionary.
   */
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
): string {
  if (daysOutstanding >= 0 && collectedAt)
    /*
     * 🔴 CLOSURE B ITEM 27 — TWO ENGLISH RUNS IN ONE LINE: the bare `d` and the word `since`.
     *
     * ⟶ `translatePlural` with `secCfgUnitDays` for the unit (Arabic selects between six forms),
     *   and the parenthetical becomes `insacSinceCollected`, whose slot takes the date through
     *   `formatDate` — ⛔ never a slice, which prints a UTC day.
     */
    return `${translatePlural(language, 'secCfgUnitDays', daysOutstanding)} ${t(
      'insacSinceCollected',
      { التاريخ: formatDate(collectedAt, language) },
    )}`;
  return '—';
}


export default function InsurerAccountingPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t } = useLanguage();
  const { language } = useLanguage();

  const [asOf, setAsOf] = useState('');
  const [data, setData] = useState<InsurerPayablesReport | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async (on: string) => {
    try {
      setData(await getInsurerPayables(on ? { asOf: on } : {}));
      setLoadError(null);
    } catch (err) {
      setData(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'iaRefusalAct', 'insurer-accounting.read')
          : actionErrorText(err, t, 'iaLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load(asOf);
    })();
  }, [user, asOf, load, t]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <PageHeader
        title={t('iaHeading')}
        description={t('iaIntro')}
      />

      <div
        style={{ display: 'inline-flex', gap: '0.5rem', margin: '0.75rem 0', alignItems: 'baseline' }}
      >
        <label htmlFor="ia-as-of">{t('iaAsOf')}</label>
        <input
          id="ia-as-of"
          type="date"
          value={asOf}
          max={new Date().toISOString().slice(0, 10)}
          onChange={(ev) => setAsOf(ev.target.value)}
        />
        <DateEcho value={asOf} />
      </div>

      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {data ? (
        data.rows.length === 0 ? (
          <p style={{ color: 'var(--ink-secondary)' }}>
            {t('iaNone')}
          </p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t('iaColInsurer')}</Th>
                <Th>{t('iaColOutstanding')}</Th>
                <Th>{t('iaColInvoices')}</Th>
                <Th>{t('iaColOldest')}</Th>
                <Th>{t('iaColRemittedToDate')}</Th>
                <Th>{t('iaColRemittances')}</Th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <Tr key={r.insurerId}>
                  <Td>
                    {/* Contents §أ row ١١ — the insurer in the reader's language. The
                        Arabic name comes from the SAME chosen source as the Latin one
                        (`resolveInsurerNamePair`), never coalesced field by field. */}
                    <bdi>
                      {insurerDisplayName(
                        { name: r.insurerName, nameAr: r.insurerNameAr },
                        language,
                      )}
                    </bdi>
                  </Td>
                  <Td>{formatMoney(r.outstandingAmount, language)}</Td>
                  <Td>{r.outstandingCount}</Td>
                  <Td>
                    {oldest(r.oldestDaysOutstanding, r.oldestCollectedAt, language, t)}
                  </Td>
                  <Td>{formatMoney(r.remittedAmount, language)}</Td>
                  <Td>{r.remittedCount}</Td>
                </Tr>
              ))}
              {/* THE TOTALS ROW IS A ROW — see the same note on `/client-accounting`. */}
              <Tr variant="total">
                <Td>{t('iaColTotal')}</Td>
                <Td numeric>
                  {formatMoney(data.totals.outstandingAmount, language)}
                </Td>
                <Td numeric>
                  {data.totals.outstandingCount}
                </Td>
                <Td />
                <Td numeric>
                  {formatMoney(data.totals.remittedAmount, language)}
                </Td>
                <Td numeric>
                  {data.totals.remittedCount}
                </Td>
              </Tr>
            </tbody>
          </Table>
        )
      ) : loadError ? null : (
        <SkeletonList rows={4} label={t('iaLoading')} />
      )}
    </main>
  );
}
