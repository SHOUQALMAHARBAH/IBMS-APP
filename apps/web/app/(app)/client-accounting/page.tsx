'use client';

import {
  DateInput,
  Field,
  FilterBar,
  SidePanel,
} from '../../../components/ui';
import { CustomerMoney } from '../../../components/customer/CustomerMoney';
import { todayForDateInput } from '../../../components/ui/Field';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  AR_AGEING_BUCKET_KEYS,
  AR_AGEING_BUCKET_LABEL_KEY,
  getReceivablesAgeing,
  type ReceivablesAgeingReport,
} from '../../../lib/client-accounting/ageing-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  ClosedUncollectedLine,
  OpeningBalancesCard,
} from '../../../components/finance/OpeningBalances';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate, formatMoney } from '../../../lib/i18n/format';
import type { Language, TranslationKey } from '../../../lib/i18n/translations';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { ageingFromWhenStyle } from '../../../components/compliance/consent.styles';
import { translatePlural } from '../../../lib/i18n/plurals';

/**
 * THE OLDEST OUTSTANDING INVOICE, IN THE SIBLING SCREEN'S OWN TREATMENT.
 *
 * This read `${daysOverdue}d overdue` and `due ${date}` — two English runs on the screen that says
 * what clients owe the office, on an Arabic-first product. `hardcoded-ui-english.py` reports 0 for
 * them because its template-literal pattern needs TWO words and each of these has one.
 *
 * `/sla-dashboard` renders the same concept as `${overdueDays}d` with the meaning in its column
 * heading, so the figure stays a figure and the meaning comes from `statusOverdue` — owner
 * decision 55's marker, already serving three screens, whose job is exactly to sit beside a date
 * or a figure and say the deadline has passed.
 *
 * The not-yet-due case renders the DATE ALONE: `caColOldest` («الأقدم») already says what the
 * column is, and the English `due ` prefix carried nothing on top of it. The third case keeps its
 * em dash — *nothing is outstanding* is not one of owner decision 60's three cases, and her
 * instruction with those words was that a site which does not fit one of them keeps the dash.
 */
function oldest(
  daysOverdue: number,
  dueDate: string | null,
  language: Language,
  t: (key: TranslationKey) => string,
): string {
  if (daysOverdue > 0) {
    /*
     * 🔴 CLOSURE B ITEM 27 — THE BARE `d` WAS ENGLISH, AND IT IS THE ONE `hardcoded-ui-english.py`
     * CANNOT SEE.
     *
     * The comment above this function says so in its own words: «its template-literal pattern needs
     * TWO words and each of these has one». So a single Latin letter stood for «day» on an
     * Arabic-first screen, and no gate reported it.
     *
     * ⟶ `translatePlural` with `secCfgUnitDays`, which ships ALL SIX CLDR forms — Arabic selects
     *   between «يوم واحد / يومان / ٥ أيام / ٢٠ يوماً» and a `{n} يوم` template is wrong for most
     *   counts. That key is the recorded house answer and is already rendered by `/leads`.
     *
     * ⛔ AND `statusOverdue` STAYS BESIDE IT: the unit says «days» and her decision-55 marker says
     * the deadline has passed. Replacing the pair with one sentence would need a new ratified
     * string for a meaning two shipped ones already carry between them.
     */
    return `${translatePlural(language, 'secCfgUnitDays', daysOverdue)} ${t('statusOverdue')}`;
  }
  if (dueDate) return formatDate(dueDate, language);
  return '—';
}

export default function ClientAccountingPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t } = useLanguage();
  const { language } = useLanguage();

  const [asOf, setAsOf] = useState('');
  const [data, setData] = useState<ReceivablesAgeingReport | null>(null);
  const [opened, setOpened] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(
    async (on: string) => {
      try {
        setData(await getReceivablesAgeing(on ? { asOf: on } : {}));
        setLoadError(null);
      } catch (err) {
        setData(null);
        setLoadError(
          isPermissionRefused(err)
            ? permissionRefusal(t, 'caRefusalAct', 'client-accounting.read')
            : actionErrorText(err, t, 'caLoadError'),
        );
      }
    },
    [t],
  );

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
      {/*
       * `ListPage` — owner decision 195 ruling 1, on a STAGE-LESS list with a TOTALS row.
       *
       * 🔴 THE TOTALS ROW IS WHY THIS SCREEN COULD NOT ADOPT THE TEMPLATE UNTIL NOW. Its table
       * ends with the ageing buckets summed across the book, and `Pipeline` had no slot for one —
       * so the only two answers were «drop the row», which is a figure nobody decided to stop
       * showing, or «leave this screen off its template». ⟶ `Pipeline` has a `totals` slot now,
       * and the caller supplies every figure already formatted, because the primitive does not
       * know a currency and must not sum anything the server already owns.
       *
       * ⚠️ THE «as of» DATE IS THE FILTER ROW, where it was a hand-spaced `inline-flex` with a
       * bare `<label>` and a bare `<DateInput>`.
       *
       * ⚠️ AND HER SENTENCE STAYS ABOVE THE TABLE, in `above`, with the same departure recorded
       * as before: decision 146 ruling 7 says «تحت», and an ageing column reads as «30 days» —
       * the reader needs to know from WHEN before they read the number, not after. Hers to
       * reverse.
       */}
      <ListPage
        title={t('caHeading')}
        description={t('caIntro')}
        createAction={null}
        above={
          <p style={ageingFromWhenStyle} data-ageing-from-when="">
            {t('caAgeingFromWhen')}
          </p>
        }
        list={{
          testId: 'client-accounting',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            ...AR_AGEING_BUCKET_KEYS.map((k) =>
              t(AR_AGEING_BUCKET_LABEL_KEY[k]),
            ),
            t('caColOutstanding'),
            t('caColInvoices'),
            t('caColOldest'),
          ],
          rows:
            data === null
              ? null
              : data.rows.map((r) => ({
                  id: r.customerId,
                  name: r.customerLegalName,
                  /* ط٢١٦ — his money by insurance opens beside the list. ⛔ No `href`: `/customers/[id]`
                     is gated on codes this screen's readers do not all hold. */
                  onOpen: () =>
                    setOpened({ id: r.customerId, name: r.customerLegalName }),
                  cells: [
                    ...AR_AGEING_BUCKET_KEYS.map((k) =>
                      formatMoney(r[k], language),
                    ),
                    formatMoney(r.outstandingTotal, language),
                    r.invoiceCount,
                    oldest(r.oldestDaysOverdue, r.oldestDueDate, language, t),
                  ],
                })),
          totals:
            data === null
              ? null
              : {
                  label: t('caColTotal'),
                  cells: [
                    ...AR_AGEING_BUCKET_KEYS.map((k) =>
                      formatMoney(data.totals[k], language),
                    ),
                    formatMoney(data.totals.outstandingTotal, language),
                    data.totals.invoiceCount,
                    '',
                  ],
                },
          loadError,
          /* ⚠️ ONE PAGE, STATED: this report returns the whole book as of a date. */
          page: 0,
          pageSize: data?.rows.length ?? 0,
          total: data?.rows.length ?? 0,
          onPageChange: () => undefined,
          filters: (
            <FilterBar>
              <Field label={t('caAsOf')}>
                {(fieldProps) => (
                  <>
                    <DateInput
                      {...fieldProps}
                      value={asOf}
                      max={todayForDateInput()}
                      boundsLabel={t('caAsOf')}
                      onChange={(ev) => setAsOf(ev.target.value)}
                    />
                  </>
                )}
              </Field>
            </FilterBar>
          ),
          labels: {
            name: t('caColClient'),
            /* ⛔ NO stage, days-in-stage or order legend: an ageing report has no pipeline. */
            action: t('leadsColAction'),
            empty: t('caNone'),
            stripLabel: t('caHeading'),
            terminalStripLabel: t('caHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
        }}
      />
      <SidePanel
        open={opened !== null}
        heading={opened?.name ?? ''}
        closeLabel={t('commonClose')}
        onClose={() => setOpened(null)}
        testId="customer-money-panel"
      >
        {opened ? <CustomerMoney customerId={opened.id} /> : null}
      </SidePanel>
      <ClosedUncollectedLine amount={data?.closedUncollectedAmount} />
      {data?.openingBalances ? (
        <OpeningBalancesCard
          nameLabel={t('caColClient')}
          columns={[t('caColOutstanding'), t('m7ObColCount'), t('caColOldest')]}
          rows={data.openingBalances.rows.map((r) => ({
            id: r.customerId,
            name: r.customerLegalName,
            cells: [
              formatMoney(r.outstandingTotal, language),
              r.invoiceCount,
              oldest(r.oldestDaysOverdue, r.oldestDueDate, language, t),
            ],
          }))}
          totals={[
            formatMoney(data.openingBalances.totals.outstandingTotal, language),
            data.openingBalances.totals.invoiceCount,
            '',
          ]}
        />
      ) : null}
    </main>
  );
}
