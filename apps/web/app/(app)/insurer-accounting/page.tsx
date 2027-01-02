'use client';

import { DateField, ErrorState } from '../../../components/ui';
import { todayForDateInput } from '../../../components/ui/Field';
import { PIPELINE_ALL_OPEN } from '../../../components/ui/Pipeline';
import { ListPage } from '../../../components/templates';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  getInsurerPayables,
  type InsurerPayablesReport,
} from '../../../lib/insurer-accounting/payables-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { InsurerDifferences } from '../../../components/insurer/InsurerDifferences';
import { OpeningBalancesCard } from '../../../components/finance/OpeningBalances';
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


/*
 * 🔴 §5 — THIS SCREEN IS A قائمة, AND BEFORE MESSAGE 74 ROW 9c IT WORE NO BOARD AT ALL.
 *
 * ⚠️ AND NOTHING WENT RED ABOUT IT. `check:section-5-worklist` carried a DECLARED list of 76
 * routes that did not include this one, so «76 of 76» was true while thirty-five screens wore no
 * board and were absent from the list that would have said so. That gate reads the FILESYSTEM now.
 */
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
        isPermissionRefused(err)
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
      <ListPage
        title={t('iaHeading')}
        description={t('iaIntro')}
        /*
         * ⛔ NO CREATE CONTROL, AND THAT IS WHAT THE DATA SAYS. Nothing on this screen creates
         * anything: it is a reading of what every insurer is owed and what has been remitted, and
         * the acts that move those figures live on the invoice and remittance screens. A named
         * create button here would have to name an object this screen does not make.
         */
        createAction={null}
        list={{
          stages: [],
          selected: PIPELINE_ALL_OPEN,
          onSelectStage: () => undefined,
          columns: [
            t('iaColOutstanding'),
            t('iaColInvoices'),
            t('iaColOldest'),
            t('iaColRemittedToDate'),
            t('iaColRemittances'),
          ],
          rows:
            data?.rows.map((r) => ({
              id: r.insurerId,
              /*
               * Contents §أ row ١١ — the insurer in the reader's language. The Arabic name comes
               * from the SAME chosen source as the Latin one (`resolveInsurerNamePair`), never
               * coalesced field by field.
               */
              name: insurerDisplayName(
                { name: r.insurerName, nameAr: r.insurerNameAr },
                language,
              ),
              cells: [
                formatMoney(r.outstandingAmount, language),
                r.outstandingCount,
                oldest(r.oldestDaysOutstanding, r.oldestCollectedAt, language, t),
                formatMoney(r.remittedAmount, language),
                r.remittedCount,
              ],
            })) ?? null,
          loadError,
          page: 0,
          pageSize: data?.rows.length ?? 0,
          total: data?.rows.length ?? 0,
          onPageChange: () => undefined,
          /*
           * ⚠️ THE TOTALS ROW IS THE PRIMITIVE'S OWN SLOT, not a row appended to the list.
           * `Pipeline` renders it under the body in its own `variant="total"` row — so it cannot
           * be paged away from its own figures, and the list's count above the table still means
           * the number of insurers rather than the number of insurers plus one.
           */
          totals: data
            ? {
                label: t('iaColTotal'),
                cells: [
                  formatMoney(data.totals.outstandingAmount, language),
                  data.totals.outstandingCount,
                  '',
                  formatMoney(data.totals.remittedAmount, language),
                  data.totals.remittedCount,
                ],
              }
            : null,
          filters: (
            /*
             * ⚠️ THE AS-OF DATE IS A FILTER ON THE LIST'S OWN GRID LINE — 195/2's «filters on one
             * grid line at one level». It was an `inline-flex` div with a bare `<label>` beside
             * the control, margined off the page.
             *
             * ⛔ AND `todayForDateInput()` RATHER THAN `new Date().toISOString().slice(0, 10)`,
             * which is the UTC day: east of Greenwich after midnight local it names YESTERDAY, so
             * a reader could not ask for today's position on the one screen about what is owed.
             */
            <DateField
              label={t('iaAsOf')}
              name="asOf"
              value={asOf}
              max={todayForDateInput()}
              onChange={setAsOf}
            />
          ),
          labels: {
            name: t('iaColInsurer'),
            empty: t('iaNone'),
            stripLabel: t('iaHeading'),
            terminalStripLabel: t('iaHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('iaLoading'),
          },
          testId: 'insurer-accounting',
        }}
      />
      {data ? <InsurerDifferences on="LIST" asOf={asOf || undefined} /> : null}
      {data?.openingBalances ? (
        <OpeningBalancesCard
          nameLabel={t('iaColInsurer')}
          columns={[
            t('iaColOutstanding'),
            t('m7ObColCount'),
            t('iaColRemittedToDate'),
          ]}
          rows={data.openingBalances.rows.map((r) => ({
            id: r.insurerId,
            name: insurerDisplayName(
              { name: r.insurerName, nameAr: r.insurerNameAr },
              language,
            ),
            cells: [
              formatMoney(r.outstandingAmount, language),
              r.outstandingCount,
              formatMoney(r.remittedAmount, language),
            ],
          }))}
          totals={[
            formatMoney(data.openingBalances.totals.outstandingAmount, language),
            data.openingBalances.totals.outstandingCount,
            formatMoney(data.openingBalances.totals.remittedAmount, language),
          ]}
        />
      ) : null}
    </main>
  );
}
