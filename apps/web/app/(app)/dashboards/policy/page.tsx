'use client';

import { LtrOr } from '../../../../components/ui/Ltr';
import {
  Button,
  Card,
  DateInput,
  EmptyState,
  ErrorState,
  Field,
  FilterBar,
  Form,
  SkeletonList,
  Table,
  Td,
  TextInput,
  Th,
  Tile,
  Tr,
} from '../../../../components/ui';
import { DashboardPage } from '../../../../components/templates';
import {
  ChartFrame,
  ColumnPlot,
  DonutPlot,
  FunnelPlot,
} from '../../../../components/charts';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import {
  formatDate,
  formatNumber,
  formatPeriodEndInclusive,
  formatPeriodLabel,
} from '../../../../lib/i18n/format';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  getPolicyDashboard,
  type CancelledPolicyRow,
  type PolicyDashboardSummary,
} from '../../../../lib/management-reporting/policy-dashboard-api';
import { ApiError } from '../../../../lib/auth/api-client';
import { FigurePeriod } from '../../../../components/ui';
import type { Language } from '../../../../lib/i18n/translations';
import { lineDisplayName } from '../../../../lib/i18n/names';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { EntitySearch } from '../../../../components/ui/EntitySearch';
import { actionErrorText } from '../../../../lib/i18n/action-error';


/**
 * HOW MANY CANCELLATIONS PER REASON, and per line.
 *
 * ⚠️ COUNTED IN THE SCREEN because the api sends ROWS and not a breakdown — and the alternative
 * is a reader counting by eye down a table, which is the work this chart exists to do. ⛔ It is a
 * count of what the wire actually carries, never a derived figure: no total is invented and no
 * row is dropped, so the chart and the table underneath cannot disagree.
 *
 * ⚠️ SORTED BY COUNT, because the question is «which reason dominates» and an unsorted bar chart
 * makes a reader scan for the tallest.
 */
function tally(values: readonly string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

function cancelCounts(
  rows: readonly CancelledPolicyRow[],
): [string, number][] {
  return tally(rows.map((r) => r.reason));
}

function cancelByLine(
  rows: readonly CancelledPolicyRow[],
  language: Language,
): [string, number][] {
  return tally(rows.map((r) => lineDisplayName(r, language)));
}

export default function PolicyDashboardPage() {
  const { language, t, tPlural } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [summary, setSummary] = useState<PolicyDashboardSummary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [branchId, setBranchId] = useState('');
  const [insuranceLine, setInsuranceLine] = useState('');
  const [insurerId, setInsurerId] = useState('');
  const [periodLabel, setPeriodLabel] = useState('');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [renewalWindowDays, setRenewalWindowDays] = useState('');

  /* The seven filter names in the reader's own words, for decision 172 #3's sentence. */
  const labels = useMemo(
    () => ({
      branchId: t('dashBranchPlacingOfficerLabel'),
      insuranceLine: t('dashInsuranceLineLabel'),
      insurerId: t('dashInsurerIdLabel'),
      periodLabel: t('dashPeriodLabel'),
      periodStart: t('dashPeriodStart'),
      periodEnd: t('dashPeriodEnd'),
      renewalWindowDays: t('dpolRenewalWindowLabel'),
    }),
    [t],
  );

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  const load = useCallback(async () => {
    try {
      setSummary(
        await getPolicyDashboard({
          branchId: branchId.trim() || undefined,
          insuranceLine: insuranceLine.trim() || undefined,
          insurerId: insurerId.trim() || undefined,
          periodLabel: periodLabel.trim() || undefined,
          periodStart: periodStart.trim() || undefined,
          periodEnd: periodEnd.trim() || undefined,
          renewalWindowDays: renewalWindowDays.trim()
            ? Number(renewalWindowDays.trim())
            : undefined,
        }),
      );
      setLoadError(null);
    } catch (err) {
      setSummary(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'dpolRefusalAct', 'dashboard.policy.view')
          : actionErrorText(err, t, 'dpolLoadError'),
      );
    }
  }, [
    branchId,
    insuranceLine,
    insurerId,
    periodLabel,
    periodStart,
    periodEnd,
    renewalWindowDays,
    t,
  ]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
    // Filters apply on explicit "Apply filters" submit only — see below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, t]);

  function applyFilters(ev: React.FormEvent) {
    ev.preventDefault();
    void load();
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <DashboardPage
        title={t('dpolHeading')}
        /*
         * ⚠️ A BARE `<h1>` WITH A FADED `<p style={{ maxWidth: '46rem' }}>` BESIDE IT. Two
         * dashboards did this — this one and `/sla-dashboard` — so neither head agreed with any
         * other screen's. `PageHeader` inside the template owns both.
         */
        description={t('dpolIntro')}
        periodControl={null}
        filters={
          /*
           * 🔴 THE ARCHETYPAL CASE FOR `FilterBar`, AND HER NOTE ON THIS SCREEN NAMES IT
           * EXACTLY: *«بدها تمشي ع قريد واحد و مستوى واحد»*.
           *
           * SEVEN controls in a `flex-wrap` row, and **five of them declared their own
           * `flexDirection: 'column'` label stack** — so each sized itself, a two-line label made
           * its neighbour ride high, and wrapping broke the row into ragged lines. `FilterBar`'s
           * own header records why that cannot be fixed with a flex row: it cannot hold a level.
           * ⟶ A grid with `align-items: end`, three tracks wide, so the seven controls land on
           * three lines at ONE level instead of wherever their content put them.
           *
           * 🔴 AND THE TWO PERIOD BOUNDS ARE `DateInput` NOW — THE COMMENT THAT STOOD HERE WAS
           * WRONG AND IS CORRECTED RATHER THAN DELETED. It read: *«still text inputs, REPORTED and
           * not changed … switching them would change what the api receives and what
           * `formatPeriodEndInclusive` is given. That is a wire question, not a layout one.»*
           *
           * ⟶ Measured: `dashDatePlaceholder`'s own English value IS `YYYY-MM-DD`, and that is
           *   exactly what `<input type="date">` produces. **The wire is byte-identical**, so there
           *   was no wire question — there was a reader typing a date into a box with no calendar,
           *   no ceiling and no echo, which is the defect decision 199 ruling 2 item 12 names in a
           *   worse form than the `mm/dd/yyyy` it quotes.
           *
           * ⛔ And the placeholder went with the box: a native date control draws its own, in the
           *   browser's order, and a second one written by us would claim a shape we do not
           *   control.
           */
          <Form labels={labels} onValidSubmit={applyFilters} data-dpol-filters="">
            <FilterBar columns="repeat(3, minmax(12rem, 1fr)) auto">
              <EntitySearch
                kind="branch"
                name="branchId"
                value={branchId}
                onChange={setBranchId}
                label={t('dashBranchPlacingOfficerLabel')}
              />
              <Field label={t('dashInsuranceLineLabel')} name="insuranceLine">
                {(fieldProps) => (
                  <TextInput
                    {...fieldProps}
                    name="insuranceLine"
                    dir="auto"
                    value={insuranceLine}
                    onChange={(e) => setInsuranceLine(e.target.value)}
                  />
                )}
              </Field>
              <EntitySearch
                kind="insurer"
                name="insurerId"
                value={insurerId}
                onChange={setInsurerId}
                label={t('dashInsurerIdLabel')}
              />
              <Field label={t('dashPeriodLabel')} name="periodLabel">
                {(fieldProps) => (
                  <TextInput
                    {...fieldProps}
                    name="periodLabel"
                    placeholder={t('dashPeriodLabelPlaceholder')}
                    value={periodLabel}
                    onChange={(e) => setPeriodLabel(e.target.value)}
                  />
                )}
              </Field>
              <Field label={t('dashPeriodStart')} name="periodStart">
                {(fieldProps) => (
                  <DateInput
                    {...fieldProps}
                    name="periodStart"
                    value={periodStart}
                    onChange={(e) => setPeriodStart(e.target.value)}
                  />
                )}
              </Field>
              <Field label={t('dashPeriodEnd')} name="periodEnd">
                {(fieldProps) => (
                  <DateInput
                    {...fieldProps}
                    name="periodEnd"
                    value={periodEnd}
                    onChange={(e) => setPeriodEnd(e.target.value)}
                  />
                )}
              </Field>
              <Field label={t('dpolRenewalWindowLabel')} name="renewalWindowDays">
                {(fieldProps) => (
                  <TextInput
                    {...fieldProps}
                    name="renewalWindowDays"
                    /* ⛔ NO NUMERIC PLACEHOLDER — walk pattern ن٥. Grey text in the box reads as the VALUE, not as a hint: the coordinator read Â«193712.000Â» as a filled figure and compared an issued policy against it. `check:numeric-placeholders` holds this at zero. */
                    value={renewalWindowDays}
                    onChange={(e) => setRenewalWindowDays(e.target.value)}
                  />
                )}
              </Field>
              <Button type="submit">{t('dashApplyFilters')}</Button>
            </FilterBar>
          </Form>
        }
        /*
         * ⚠️ `peers`, AND `Tiles` IS WHAT PROVES IT IS THE RIGHT CALL: this screen's own figure
         * wrapper is already an `auto-fit` grid with a floor — the same shape as `dashSupportGrid`
         * — so the board's peer row reproduces exactly what shipped. ⛔ `Tile` is KEPT rather than
         * swapped for `KpiTile`: the expiring-policies tile carries `tone="alarm"`, a signal
         * `KpiTile` has no equivalent for, and dropping it to adopt a component would have cost
         * the screen a warning colour to gain nothing.
         */
        kpiLayout="peers"
        kpis={
          /*
           * 🔴 OWNER WALK FINDING 3 — *«الكاردز الي فيها ما بتفتح هي بس شكل وفيها رقم لما اضغط عليها
           * ما بصير شي»*. `Tile` had no `onOpen` at all, so every figure on five screens was
           * unpressable — a primitive gap, not a per-screen one.
           *
           * ⚠️ ALL THREE OPEN THE PLAIN LIST, and the narrower thing is REPORTED rather than
           * faked: `/policies` reads no query parameter today (measured — no `useSearchParams`),
           * so a tile claiming to open «the expiring ones» would land on an unfiltered list and
           * mean something it does not. Preselecting a stage is §5's work on that route.
           */
          summary ? (
            <>
              <Tile
                icon="file"
                value={formatNumber(summary.activePoliciesCount, language)}
                label={t('dpolActivePolicies')}
                onOpen={() => router.push('/policies')}
                openLabel={t('dpolActivePolicies')}
                data-dpol-tile="active"
                meta={
                  <FigurePeriod
                    scope={summary.metricScope.activePoliciesCount}
                    periodLabel={summary.periodLabel}
                    generatedAt={summary.generatedAt}
                    testId="dpol-active"
                  />
                }
              />
              <Tile
                icon="clock"
                tone="alarm"
                value={formatNumber(summary.expiringPoliciesCount, language)}
                label={t('dpolExpiringPolicies')}
                onOpen={() => router.push('/policies')}
                openLabel={t('dpolExpiringPolicies')}
                data-dpol-tile="expiring"
                meta={
                  <FigurePeriod
                    scope={summary.metricScope.expiringPoliciesCount}
                    periodLabel={summary.periodLabel}
                    generatedAt={summary.generatedAt}
                    testId="dpol-expiring"
                  />
                }
              />
              <Tile
                icon="plus"
                value={formatNumber(summary.newPoliciesIssuedCount, language)}
                label={t('dpolNewIssued')}
                onOpen={() => router.push('/policies')}
                openLabel={t('dpolNewIssued')}
                data-dpol-tile="new-issued"
                meta={
                  <FigurePeriod
                    scope={summary.metricScope.newPoliciesIssuedCount}
                    periodLabel={summary.periodLabel}
                    generatedAt={summary.generatedAt}
                    testId="dpol-new-issued"
                  />
                }
              />
            </>
          ) : null
        }
      >
        {loadError ? <ErrorState title={loadError} /> : null}

        {summary ? (
          <>
          {/*
            🔴 OWNER DECISION 204 RULING 3 — «اللوحات بدي رسمات و تحليلات وأعمدة بتوضح كلشي لانو
            من اسمهم لوحات مش وثائق بدنا اشي ابداعي».

            ⚠️ THE THREE COUNTS ARE A FUNNEL, not three columns, because each is a SUBSET of the
            one before it in the life of a book: what is in force, what of that expires inside
            the renewal window, and what was issued new in the period. ⛔ Columns side by side
            would read as three unrelated piles.
          */}
          <ChartFrame
            testId="dpol-chart-book"
            title={t('dpolChartBookQuestion')}
            caption={t('dpolChartBookCaption', {
              days: summary.renewalWindowDays,
            })}
            state={summary.activePoliciesCount === 0 ? 'empty' : 'data'}
            emptyText={t('dpolChartNoPolicies')}
            series={[
              { name: t('dpolActivePolicies'), slot: 1 },
              { name: t('dpolExpiringPolicies'), slot: 3 },
              { name: t('dpolNewIssued'), slot: 2 },
            ]}
            table={{
              columns: [t('dashColKey'), t('dcmpChartCountColumn')],
              rows: [
                [
                  t('dpolActivePolicies'),
                  formatNumber(summary.activePoliciesCount, language),
                ],
                [
                  t('dpolExpiringPolicies'),
                  formatNumber(summary.expiringPoliciesCount, language),
                ],
                [
                  t('dpolNewIssued'),
                  formatNumber(summary.newPoliciesIssuedCount, language),
                ],
              ],
            }}
          >
            <FunnelPlot
              points={[
                {
                  label: t('dpolActivePolicies'),
                  values: [summary.activePoliciesCount],
                },
                {
                  label: t('dpolExpiringPolicies'),
                  values: [summary.expiringPoliciesCount],
                },
                {
                  label: t('dpolNewIssued'),
                  values: [summary.newPoliciesIssuedCount],
                },
              ]}
              slots={[1, 3, 2]}
              rtl={language === 'AR'}
            />
          </ChartFrame>

          {/*
            ⚠️ WHY POLICIES LEAVE, which is the one question the cancellation TABLE could not
            answer: it lists rows, and a reader counting reasons by eye down thirty of them is
            doing the chart's work. ⛔ The rows stay — they are the table under this chart.
          */}
          <ChartFrame
            testId="dpol-chart-cancel-reason"
            title={t('dpolChartCancelReasonQuestion')}
            caption={t('dpolCancelled')}
            state={summary.cancelledPolicies.length === 0 ? 'empty' : 'data'}
            emptyText={t('dpolChartNoCancellations')}
            table={{
              columns: [t('dashColKey'), t('dcmpChartCountColumn')],
              rows: cancelCounts(summary.cancelledPolicies).map(([reason, n]) => [
                reason,
                formatNumber(n, language),
              ]),
            }}
          >
            <ColumnPlot
              points={cancelCounts(summary.cancelledPolicies).map(
                ([reason, n]) => ({ label: reason, values: [n] }),
              )}
              slots={[4]}
              rtl={language === 'AR'}
            />
          </ChartFrame>

          {/*
            ⚠️ AND WHICH LINES THOSE CANCELLATIONS CAME FROM — a different question from «why»,
            and a share rather than a comparison: a reader is asking how concentrated the loss
            is, not which line is biggest in the book.
          */}
          <ChartFrame
            testId="dpol-chart-cancel-line"
            title={t('dpolChartCancelLineQuestion')}
            caption={t('dpolCancelled')}
            state={summary.cancelledPolicies.length === 0 ? 'empty' : 'data'}
            emptyText={t('dpolChartNoCancellations')}
            series={cancelByLine(summary.cancelledPolicies, language)
              .slice(0, 4)
              .map(([line], i) => ({
                name: line,
                slot: ((i % 4) + 1) as 1 | 2 | 3 | 4,
              }))}
            table={{
              columns: [t('dashColKey'), t('dcmpChartCountColumn')],
              rows: cancelByLine(summary.cancelledPolicies, language).map(([line, n]) => [
                line,
                formatNumber(n, language),
              ]),
            }}
          >
            <DonutPlot
              points={cancelByLine(summary.cancelledPolicies, language).map(
                ([line, n]) => ({ label: line, values: [n] }),
              )}
              slots={[1, 2, 3, 4]}
            />
          </ChartFrame>

          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.85rem' }}>
            {t('dpolPeriodRange', {
              label: formatPeriodLabel(summary.periodLabel, language),
              from: formatDate(summary.periodStart, language),
              /* THE FINAL WALK §ب-١٠ — the last day INSIDE the period. `periodEnd` is the
                 exclusive bound every query behind these figures uses; printing it beside
                 «إلى» told a reader November ran to 1 December. */
              to: formatPeriodEndInclusive(summary.periodEnd, language),
            })}{' '}
            {tPlural('dpolRenewalWindowDays', summary.renewalWindowDays)}
          </p>

          {/* THREE FIGURES IN ONE ROW, each keeping its own period clause.
              `Tile`'s `meta` slot is where that clause belongs — owner decision 58 says a figure
              carries its own period because two of this screen's four metrics ignore the filter,
              and every `scope`, `periodLabel`, `generatedAt` and `testId` is passed through
              unchanged. Nothing about WHICH figure is shown or what it is scoped to has moved.

              ⟶ They are the template's figure row now (`kpis` above), which is the same
              `auto-fit` grid `Tiles` drew. */}

          <Card title={t('dpolCancelled')} padded={false}>
            {summary.cancelledPolicies.length === 0 ? (
              <EmptyState
                title={t('dpolNoCancellations')}
                style={{ margin: 'var(--space-4)' }}
              />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>{t('dpolColPolicy')}</Th>
                    <Th>{t('dpolColLine')}</Th>
                    <Th>{t('dpolColReason')}</Th>
                    <Th>{t('dpolColCancelledAt')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {summary.cancelledPolicies.map((c) => (
                    <Tr key={c.policyId}>
                      <Td>
                        {/*
                         * OWNER DECISION 50 — a policy with no number yet is named by its
                         * CUSTOMER plus a state word, never by its internal id. This was the one
                         * `?? <uuid>` fallback in the product whose condition is genuinely
                         * REACHABLE: a policy has no number until issuance records one.
                         *
                         * THE EM DASH AND THE ORDER LIVE IN THE ARABIC, not here: the key takes
                         * `{customer}` so the sentence reads correctly right-to-left instead of
                         * the screen concatenating around a separator.
                         */}
                        <LtrOr
                          value={c.policyNumber}
                          fallback={t('dpolBeforeIssuance', {
                            customer: c.customerName,
                          })}
                        />
                      </Td>
                      <Td>
                        <bdi>{lineDisplayName(c, language)}</bdi>
                      </Td>
                      <Td>
                        <bdi>{c.reason}</bdi>
                      </Td>
                      <Td>{formatDate(c.cancelledAt, language)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </>
        ) : loadError ? null : (
          <SkeletonList rows={3} label={t('dashLoading')} />
        )}
      </DashboardPage>
    </main>
  );
}
