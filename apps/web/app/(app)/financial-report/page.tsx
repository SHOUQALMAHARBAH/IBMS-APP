'use client';

import {
  Card,
  DateField,
  EmptyState,
  ErrorState,
  KpiTile,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
import { todayForDateInput } from '../../../components/ui/Field';
import { DashboardPage } from '../../../components/templates';
import { dashHalfRow } from '../../../components/templates/templates.styles';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  getFinancialReportSummary,
  type FinancialReportSummary,
} from '../../../lib/finance/financial-report-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  ClosedUncollectedLine,
  OpeningBalanceLine,
} from '../../../components/finance/OpeningBalances';
import { useLanguage } from '../../../lib/i18n/language-context';
import { groupLabelDisplayName, insurerDisplayName } from '../../../lib/i18n/names';
import { formatMoney } from '../../../lib/i18n/format';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';


function Figure({ label, value }: { label: string; value: string }) {
  const { language } = useLanguage();
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: '2rem',
        padding: '0.3rem 0',
        borderBottom: '1px solid var(--border-subtle)',
        maxWidth: '28rem',
      }}
    >
      <span style={{ opacity: 0.75 }}>{label}</span>
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>
        {formatMoney(value, language)}
      </span>
    </div>
  );
}

/*
 * 🔴 §5 — THIS SCREEN IS A لوحة, AND BEFORE MESSAGE 74 ROW 9c IT WORE NO BOARD AT ALL.
 *
 * ⚠️ AND NOTHING WENT RED ABOUT IT. `check:section-5-worklist` carried a DECLARED list of 76
 * routes that did not include this one, so «76 of 76» was true while thirty-five screens wore no
 * board and were absent from the list that would have said so. That gate reads the FILESYSTEM now.
 */
export default function FinancialReportPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t, tPlural } = useLanguage();

  const [asOf, setAsOf] = useState('');
  const [data, setData] = useState<FinancialReportSummary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async (on: string) => {
    try {
      setData(await getFinancialReportSummary(on ? { asOf: on } : {}));
      setLoadError(null);
    } catch (err) {
      setData(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'frRefusalAct', 'financial-report.view')
          : actionErrorText(err, t, 'frLoadError'),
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
  const shared = Number(data?.commission.partnerShare ?? 0) !== 0;

  return (
    <main style={pageStackStyle}>
      <DashboardPage
        title={t('frHeading')}
        description={t('frIntro')}
        periodControl={
          /*
           * ⚠️ THE AS-OF DATE IS THE BOARD'S PERIOD CONTROL — it was an `inline-flex` div with a
           * bare `<label>` beside the control, margined off the page above everything.
           *
           * ⛔ AND `todayForDateInput()` RATHER THAN `new Date().toISOString().slice(0, 10)`,
           * which is the UTC day: east of Greenwich after midnight local that names YESTERDAY, so
           * the reader could not ask for today's position on the office's own money.
           */
          <DateField
            label={t('frAsOf')}
            name="asOf"
            value={asOf}
            max={todayForDateInput()}
            onChange={setAsOf}
          />
        }
        filters={null}
        /*
         * 🔴 THE THREE FIGURES THE SCREEN IS ABOUT, AT THE TOP — WHICH IS HER NOTE.
         * «لازم انزل لتحتتتتت عشان اكتشف ايش بهاي الشاشة» was written about the dashboard next
         * door and is true of this one: four stacked cards, each opening with its own figures, so
         * what the office is owed and what it owes were both below the fold.
         *
         * ⚠️ `'peers'` RATHER THAN THE DEFAULT HERO. These three are what the office owes, what
         * it is owed and what it has earned — no one of them is the screen's subject, and under
         * `'hero'` the first would be rendered 40% wider than the others, asserting an importance
         * nobody decided. That slot's own docblock argues exactly this case.
         *
         * ⛔ AND NO FIGURE IS COMPUTED HERE. Each is read straight off the payload the cards
         * below already render, so the tile and the card can never disagree.
         */
        kpiLayout="peers"
        kpis={
          data ? (
            <>
              <KpiTile
                label={t('frOutstandingTotal')}
                value={formatMoney(data.receivables.outstandingTotal, language)}
                data-kpi-receivables=""
              />
              <KpiTile
                label={t('frOutstandingCollectedNotRemitted')}
                value={formatMoney(data.payables.outstandingAmount, language)}
                data-kpi-payables=""
              />
              <KpiTile
                label={t('frNetEarnedAfterClawbacks')}
                value={formatMoney(data.commission.netEarned, language)}
                data-kpi-commission=""
              />
            </>
          ) : null
        }
      >
        {loadError ? <ErrorState title={loadError} /> : null}

        {!data ? (
          loadError ? null : (
            <SkeletonList rows={4} label={t('frLoading')} />
          )
        ) : (
          <>
            {/*
              ⚠️ TWO CARDS TO A ROW RATHER THAN FOUR STACKED. `dashHalfRow` is the approved
              board's own track pair; the receivables and payables answer the same question from
              the two sides, so they belong beside each other.
            */}
            <div style={dashHalfRow} data-dash-row>
              <Card title={t('frClientReceivables')}>
                {/*
                  ⛔ THE OUTSTANDING TOTAL IS NOT REPEATED HERE — IT IS THE TILE ABOVE.
                  Decision 153 ruling 1 forbids two copies of one fact in a viewport, and the
                  first draft of this board drew all three headline figures twice: once as a
                  `KpiTile` and again as the first `Figure` of its own card. ⚠️ Playwright is
                  what said so, by name — «strict mode violation: getByText('JOD 1,750.000')
                  resolved to 2 elements» — which is a spec catching a LAYOUT defect, and the
                  reason the tiles read figures straight off the payload the cards render.
                */}
                <Figure label={t('frCurrent')} value={data.receivables.current} />
                <Figure label={t('frAgeing1To30')} value={data.receivables.d1_30} />
                <Figure label={t('frAgeing31To60')} value={data.receivables.d31_60} />
                <Figure label={t('frAgeing61To90')} value={data.receivables.d61_90} />
                <Figure label={t('frAgeing90Plus')} value={data.receivables.d90_plus} />
                <p style={frCardNoteStyle}>
                  {t('frInvoicesAcrossCustomers', {
                    invoices: tPlural('frInvoiceCount', data.receivables.invoiceCount),
                    customers: tPlural(
                      'frCustomerCount',
                      data.receivables.customerCount,
                    ),
                  })}
                </p>
                <OpeningBalanceLine
                  amount={data.openingBalances?.outstandingTotal}
                />
                <ClosedUncollectedLine amount={data.closedUncollectedAmount} />
              </Card>

              <Card title={t('frInsurerPayables')}>
                {/* ⛔ The outstanding payable is the tile above — see the receivables card. */}
                <Figure
                  label={t('frRemittedToDate')}
                  value={data.payables.remittedAmount}
                />
                <p style={frCardNoteStyle}>
                  {t('frAcrossInsurers', {
                    insurers: tPlural('frInsurerCount', data.payables.insurerCount),
                  })}
                </p>
              </Card>
            </div>

            <Card title={t('frCommissionIncome')}>
              <Figure label={t('frEarnedGross')} value={data.commission.earned} />
              <Figure label={t('frVat')} value={data.commission.vat} />
              <Figure label={t('frGrossInclVat')} value={data.commission.gross} />
              <Figure
                label={t('frReversedClawedBack')}
                value={data.commission.reversed}
              />
              {/* ⛔ Net earned is the third tile above — see the receivables card. */}
              <Figure label={t('frPaidReconciled')} value={data.commission.paid} />
              <Figure
                label={t('frOutstandingStillToCollect')}
                value={data.commission.outstanding}
              />
              {shared ? (
                <>
                  <Figure
                    label={t('c1ShPartner')}
                    value={data.commission.partnerShare}
                  />
                  <Figure
                    label={t('c1ShOffice')}
                    value={data.commission.officeNet}
                  />
                </>
              ) : null}
              {data.commission.byInsurer.length > 0 ? (
                <div style={frScrollerStyle}>
                  <Table>
                    <thead>
                      <tr>
                        <Th>{t('frColInsurer')}</Th>
                        <Th>{t('frEarned')}</Th>
                        <Th>{t('frPaid')}</Th>
                        <Th>{t('frOutstanding')}</Th>
                        <Th>{t('frReversed')}</Th>
                        {shared ? (
                          <>
                            <Th>{t('c1ShPartner')}</Th>
                            <Th>{t('c1ShOffice')}</Th>
                          </>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {data.commission.byInsurer.map((r) => (
                        <Tr key={r.insurerId}>
                          <Td>
                            {/*
                              Contents §أ row ١١ — the insurer in the reader's language. This
                              printed «Middle East Insurance Company (demo)» to an Arabic reader.
                              `insurerNameAr` comes from `resolveInsurerNamePair`, so it is the
                              SAME source the Latin name came from.
                            */}
                            <bdi>
                              {insurerDisplayName(
                                { name: r.insurerName, nameAr: r.insurerNameAr },
                                language,
                              )}
                            </bdi>
                          </Td>
                          <Td>{formatMoney(r.earned, language)}</Td>
                          <Td>{formatMoney(r.paid, language)}</Td>
                          <Td>{formatMoney(r.outstanding, language)}</Td>
                          <Td>{formatMoney(r.reversed, language)}</Td>
                          {shared ? (
                            <>
                              <Td>{formatMoney(r.partnerShare, language)}</Td>
                              <Td>{formatMoney(r.officeNet, language)}</Td>
                            </>
                          ) : null}
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
              ) : null}
            </Card>

            <Card title={t('frBookResultByLine')}>
              <p style={frNoteStyle}>{t('frNetPositionNote')}</p>
              <ProfitTable rows={data.profitability.byLine} />
              <h2 style={frSubHeadingStyle}>{t('frBookResultBySegment')}</h2>
              {/*
                🔴 THE FINAL WALK §ب-٨ — THE SEGMENT COLUMN PRINTED «CORPORATE» / «INDIVIDUAL».
                The row's `label` is the stored `CustomerType` member, and this table renders it
                as text. `ENUM_LABEL.CustomerType` already ships both words — the onboarding
                wizard has rendered them since it was built — so this cost no Arabic.

                ⛔ `byLine` ABOVE IS STILL NOT GIVEN A MAP, AND THE REASON HAS CHANGED.
                It used to be that the payload sent no `insuranceLineAr`, so a map would have had
                nothing to map — the `LINE_DECLARED` api debt of message 47 §3. That debt is PAID
                (contents §أ row ١١): the line's Arabic name travels with the group now, from the
                line FK. So `byLine` takes `labelAr` inside `ProfitTable` rather than a map here,
                because the name is DATA and not a vocabulary — which is the whole difference
                between the two tables.
              */}
              <ProfitTable
                rows={data.profitability.bySegment}
                labelOf={(key) =>
                  key in ENUM_LABEL.CustomerType
                    ? t(
                        ENUM_LABEL.CustomerType[
                          key as keyof typeof ENUM_LABEL.CustomerType
                        ],
                      )
                    : /*
                        OWNER DECISION 49 — a value with no label renders AS STORED, never blank.
                        `CustomerType` has exactly two members and the compiler proves the map
                        covers both, so this branch is unreachable today; it stays because the
                        alternative when a third member lands is an empty cell.
                      */
                      key
                }
              />
            </Card>
          </>
        )}
      </DashboardPage>
    </main>
  );
}

/** The card notes' own colours and the one scroller — four private declarations before row 9c. */
const frCardNoteStyle = {
  color: 'var(--ink-secondary)',
  fontSize: 'var(--text-sm)',
} as const;
const frNoteStyle = { ...frCardNoteStyle, maxWidth: '44rem' } as const;
const frScrollerStyle = { overflowX: 'auto', marginTop: 'var(--space-3)' } as const;
const frSubHeadingStyle = { marginTop: 'var(--space-5)' } as const;

function ProfitTable({
  rows,
  /** How a row's `key` becomes the word in the first column — for a label that is a fixed
   *  VOCABULARY the screen owns (`bySegment`'s `customerType`).
   *
   *  Omitted means «the api sent the name», and the name is then read BY LANGUAGE through
   *  `labelAr` — which is what `byLine` needs now that the line's Arabic name travels with the
   *  group (contents §أ row ١١). This used to say «until its payload carries Arabic»; it does. */
  labelOf,
}: {
  rows: FinancialReportSummary['profitability']['byLine'];
  labelOf?: (key: string) => string;
}) {
  const { language, t } = useLanguage();
  if (rows.length === 0)
    return <EmptyState title={t('frNoPolicies')} />;
  return (
    <Table>
      <thead>
        <tr>
          <Th>{t('frColGroup')}</Th>
          <Th>{t('frColPremiumWritten')}</Th>
          <Th>{t('frColClaimsPaid')}</Th>
          <Th>{t('frColCommission')}</Th>
          <Th>{t('frColNetPosition')}</Th>
          <Th>{t('frColPolicies')}</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <Tr key={r.key}>
            <Td>
              <bdi>
                {labelOf ? labelOf(r.key) : groupLabelDisplayName(r, language)}
              </bdi>
            </Td>
            <Td>{formatMoney(r.premiumWritten, language)}</Td>
            <Td>{formatMoney(r.claimsPaid, language)}</Td>
            <Td>{formatMoney(r.commissionEarned, language)}</Td>
            <Td>{formatMoney(r.netPosition, language)}</Td>
            <Td>{r.policyCount}</Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}
