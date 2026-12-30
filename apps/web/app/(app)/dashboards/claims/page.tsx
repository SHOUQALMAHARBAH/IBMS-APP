'use client';

import {
  BarList,
  Button,
  Card,
  DateInput,
  EmptyState,
  ErrorState,
  Field,
  FilterBar,
  Form,
  Icon,
  Ring,
  SkeletonList,
  Table,
  Td,
  TextInput,
  Th,
  Tile,
  Tiles,
  Tr,
} from '../../../../components/ui';
import { DashboardPage } from '../../../../components/templates';
import { ChartFrame, ColumnPlot } from '../../../../components/charts';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { useCallback, useEffect, useState } from 'react';
import { ReportProvenance } from '../../../../components/ui/ReportProvenance';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  getClaimsDashboard,
  type ClaimsDashboardSummary,
  type LossRatioBreakdownRow,
} from '../../../../lib/management-reporting/claims-dashboard-api';
import { isPermissionRefused } from '../../../../lib/auth/api-client';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { groupLabelDisplayName } from '../../../../lib/i18n/names';
import { lineDisplayName } from '../../../../lib/i18n/names';
import {
  formatLossRatio,
  formatMoney,
  formatNumber,
} from '../../../../lib/i18n/format';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { EntitySearch } from '../../../../components/ui/EntitySearch';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { ageingFromWhenStyle } from '../../../../components/compliance/consent.styles';

function LossRatioTable({
  title,
  rows,
}: {
  title: string;
  rows: LossRatioBreakdownRow[];
}) {
  const { t, language } = useLanguage();
  return (
    <section>
      <h3 style={{ marginBottom: 'var(--space-2)' }}>{title}</h3>
      {rows.length === 0 ? (
        <EmptyState title={t('dashNoData')} />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>{t('dashColGroup')}</Th>
              <Th numeric>{t('dclmColClaims')}</Th>
              <Th numeric>{t('dclmColPremium')}</Th>
              <Th numeric>{t('dclmColRatio')}</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Tr key={r.key}>
                <Td>
                  {/* Contents §أ row ١١ — the insurer and the line in the reader's language.
                      This printed «Public Liability» and «Middle East Insurance Company
                      (demo)» to an Arabic reader while the Arabic names sat on the records.
                      `labelAr` is populated for the insurer and line groupings only, so the
                      by-client and by-policy tables are unchanged. */}
                  <bdi>{groupLabelDisplayName(r, language)}</bdi>
                </Td>
                {/* Money through the money formatter — this table sat under a tile reading
                    `JOD 37,500.000` while printing `40000.000` itself. */}
                <Td numeric>{formatMoney(r.periodClaims, language)}</Td>
                <Td numeric>{formatMoney(r.periodPremium, language)}</Td>
                <Td numeric>
                  {/* `/claims-analytics` has read this as a percentage all along; this cell printed
                      the raw `0.5000`. One home now — `formatLossRatio`. */}
                  {formatLossRatio(r.ratio)}
                  {/* Owner decision 55 — the displayed ratio is the CEILING, not the ratio. See
                      `statusRatioCapped`. */}
                  {r.ratioCapped ? ` ${t('statusRatioCapped')}` : ''}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </section>
  );
}

export default function ClaimsDashboardPage() {
  const { t, tPlural, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [summary, setSummary] = useState<ClaimsDashboardSummary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [branchId, setBranchId] = useState('');
  const [insuranceLine, setInsuranceLine] = useState('');
  const [insurerId, setInsurerId] = useState('');
  const [asOf, setAsOf] = useState('');

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  const load = useCallback(async () => {
    try {
      setSummary(
        await getClaimsDashboard({
          branchId: branchId.trim() || undefined,
          insuranceLine: insuranceLine.trim() || undefined,
          insurerId: insurerId.trim() || undefined,
          asOf: asOf.trim() || undefined,
        }),
      );
      setLoadError(null);
    } catch (err) {
      setSummary(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'dclmRefusalAct', 'dashboard.claims.view')
          : actionErrorText(err, t, 'dclmLoadError'),
      );
    }
  }, [branchId, insuranceLine, insurerId, asOf, t]);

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
      {/*
        * `DashboardPage` — owner decision 195 ruling 1. ⚠️ This screen's control row was ALREADY a
        * grid, so what the template adds is the one slot that was missing: the controls go in
        * `filters`, where the board puts them, rather than in a `Card` of their own above the
        * content.
        *
        * ⚠️ AND THE `<form>` BECOMES `Form`, which is the defect worth naming: a bare `<form>` with
        * a `required` control hands the reader «Please fill out this field» in ENGLISH, and that is
        * the exact string decision 172 #3 exists to replace. ⛔ `Form` writes no Arabic of its own
        * and declares no rules — the constraints stay in the markup.
        */}
      <DashboardPage
        title={t('dclmHeading')}
        description={t('dclmIntro')}
        periodControl={null}
        kpis={null}
        filters={
          <Form labels={{}} onValidSubmit={applyFilters}>
          <FilterBar
            actions={
              <Button type="submit">
                <Icon name="search" size={14} />
                {t('dashApplyFilters')}
              </Button>
            }
          >
            <EntitySearch
              kind="branch"
              value={branchId}
              onChange={setBranchId}
              label={t('dashBranchPlacingOfficerLabel')}
            />
            <Field label={t('dashInsuranceLineLabel')}>
              {(props) => (
                <TextInput
                  {...props}
                  dir="auto"
                  value={insuranceLine}
                  onChange={(e) => setInsuranceLine(e.target.value)}
                />
              )}
            </Field>
            <EntitySearch
              kind="insurer"
              value={insurerId}
              onChange={setInsurerId}
              label={t('dashInsurerIdLabel')}
            />
            <Field label={t('dashAsOf')}>
              {(props) => (
                <DateInput
                  {...props}
                  value={asOf}
                  onChange={(e) => setAsOf(e.target.value)}
                />
              )}
            </Field>
          </FilterBar>
          </Form>
        }
      >

      {loadError ? <ErrorState title={loadError} /> : null}

      {summary ? (
        <>
          <ReportProvenance kind="asOf" at={summary.asOf} />

          {/* OPEN VERSUS CLOSED IS A PROPORTION, AND IT HAS A RING NOW.
              My own note here said there was no ring because `Ring` REQUIRES a caption carrying
              the raw count and no such string shipped — the nearest, `providerOfficesUsersValue`,
              reads *{active} active of {total}* and carries the word ACTIVE, a different claim
              about a claim. The owner wrote the caption (answer 4): *{open} open claims of
              {total}*, which is `dclmOpenClaimsOfTotal` in `plurals.ts`.

              THE RULE THAT COMES WITH IT IS HERS: a ring is permitted wherever a caption of this
              shape can be written from words that ship. Where it cannot, there is still no ring
              and two tiles remain the honest answer — so the other six dashboards are NOT fitted
              with rings in this batch. One dashboard, one caption, measured.

              The count word goes through the plural machinery rather than being written beside the
              figure: Arabic has six forms and a hand-written «مطالبة» is wrong for four of them.
              The denominator is open + closed, which is what the proportion is of; `label` is
              `dclmOpenVsClosed`, already this section's own heading. */}
          <Ring
            value={summary.openClaimsCount}
            total={summary.openClaimsCount + summary.closedClaimsCount}
            percentText={`${formatNumber(
              summary.openClaimsCount + summary.closedClaimsCount > 0
                ? Math.round(
                    (summary.openClaimsCount * 100) /
                      (summary.openClaimsCount + summary.closedClaimsCount),
                  )
                : 0,
              language,
            )}%`}
            caption={tPlural(
              'dclmOpenClaimsOfTotal',
              summary.openClaimsCount,
              {
                total: formatNumber(
                  summary.openClaimsCount + summary.closedClaimsCount,
                  language,
                ),
              },
            )}
            label={t('dclmOpenVsClosed')}
            ariaLabel={tPlural(
              'dclmOpenClaimsOfTotal',
              summary.openClaimsCount,
              {
                total: formatNumber(
                  summary.openClaimsCount + summary.closedClaimsCount,
                  language,
                ),
              },
            )}
            data-testid="claims-open-ring"
          />

          {/* THE REMAINING HEADLINE FIGURES. Open and closed moved into the ring above, which is
              where a proportion belongs; what is left is a money figure, which is not one. */}
          <Tiles>
              {/*
                🔴 OWNER WALK FINDING 3 — *«الكاردز الي فيها ما بتفتح هي بس شكل وفيها رقم لما اضغط
                عليها ما بصير شي»*. Measured, `Tile` had no `onOpen` at all, so this was a primitive gap
                and not a per-screen one — five screens drew unpressable figures.

                ⚠️ IT OPENS THE PLAIN LIST, AND THE NARROWER THING IS REPORTED RATHER THAN FAKED:
                neither `/policies` nor `/claims` reads a query parameter today (measured — no
                `useSearchParams` in either), so a tile claiming to open «the expiring ones» would
                land on an unfiltered list and quietly mean something it does not. Preselecting a
                stage needs the LIST side to accept one, which is §5's work on those routes.
              */}
            <Tile
              icon="coins"
              value={formatMoney(summary.outstandingClaimsValueJod, language)}
              label={t('dclmOutstandingValue')}
              onOpen={() => router.push('/claims')}
              openLabel={t('dclmOutstandingValue')}
              data-dclm-tile="outstanding"
            />
          </Tiles>

          {/* THE AGEING IS ONE DISTRIBUTION, so it reads as one. Four numbers side by side
              do not say which is the big one, and on a claims desk *which bucket holds the
              money* is the whole question. The bar is a second carrier: every row still prints
              its count and its value, so a reader who cannot compare the bars reads exactly what
              they read before. Same four fields, same formatting. */}
          <Card title={t('dclmAgeing')}>
            {/*
              🔴 OWNER DECISION 146 RULING 7 — «وجملة تحت جدول أعمار المطالبات (من يوم تسجيل
              المطالبة)», her words sliced from the annex §٨.
              ⚠️ And her two sentences are DIFFERENT: receivables age from the invoice DUE DATE and
              claims from the day the claim was REGISTERED. ⛔ So they are two keys, not one
              parameterised sentence — a shared template would invite the next reader to assume the
              two tables measure the same thing, which is exactly what her ruling exists to say they
              do not.
            */}
            <p style={ageingFromWhenStyle} data-ageing-from-when="">
              {t('dclmAgeingFromWhen')}
            </p>
            <BarList
              rows={[
                {
                  name: t('dclmAgeing0To30'),
                  value: summary.ageing.d0_30.count,
                  valueText: `${formatNumber(summary.ageing.d0_30.count, language)} · ${formatMoney(summary.ageing.d0_30.valueJod, language)}`,
                },
                {
                  name: t('dclmAgeing31To60'),
                  value: summary.ageing.d31_60.count,
                  valueText: `${formatNumber(summary.ageing.d31_60.count, language)} · ${formatMoney(summary.ageing.d31_60.valueJod, language)}`,
                },
                {
                  name: t('dclmAgeing61To90'),
                  value: summary.ageing.d61_90.count,
                  valueText: `${formatNumber(summary.ageing.d61_90.count, language)} · ${formatMoney(summary.ageing.d61_90.valueJod, language)}`,
                },
                {
                  name: t('dclmAgeing90Plus'),
                  value: summary.ageing.d90_plus.count,
                  valueText: `${formatNumber(summary.ageing.d90_plus.count, language)} · ${formatMoney(summary.ageing.d90_plus.valueJod, language)}`,
                },
              ]}
            />
          </Card>

          {/*
            🔴 OWNER DECISION 204 RULING 3 — the third chart, and it answers the one question the
            three tables below could not.

            ⚠️ A LOSS RATIO IS A COMPARISON, and a table of them is a column of numbers a reader
            has to rank by eye. Which lines cost more than they earn is the question a claims
            dashboard exists for, and it is visible in one mark.
            ⛔ By LINE and not all three cuts: a chart per cut would be three charts answering
            one question, and the client and insurer cuts are already a table away.
            ⚠️ AND THE RATIO IS PLOTTED AS A PERCENTAGE — one unit, one axis. The premium and
            claim AMOUNTS stay in the table: a JOD figure beside a percentage is the dual-scale
            mistake.
          */}
          <ChartFrame
            testId="dclm-chart-loss-ratio"
            title={t('dclmChartLossRatioQuestion')}
            caption={t('dclmByLine')}
            state={summary.lossRatioByLine.length === 0 ? 'empty' : 'data'}
            emptyText={t('dclmChartNoLossRatio')}
            table={{
              columns: [
                t('dashColKey'),
                t('dclmColRatio'),
                t('dclmColClaims'),
                t('dclmColPremium'),
              ],
              rows: summary.lossRatioByLine.map((row) => [
                lineDisplayName(
                  { insuranceLine: row.label, insuranceLineAr: row.labelAr },
                  language,
                ),
                formatLossRatio(row.ratio),
                formatMoney(row.periodClaims, language),
                formatMoney(row.periodPremium, language),
              ]),
            }}
          >
            <ColumnPlot
              points={summary.lossRatioByLine.map((row) => ({
                label: lineDisplayName(
                  { insuranceLine: row.label, insuranceLineAr: row.labelAr },
                  language,
                ),
                /* ⚠️ × 100, because `ratio` is the stored fraction and `formatLossRatio` is what
                   turns it into the percentage a reader sees. The bar must be the same number. */
                values: [(Number(row.ratio) || 0) * 100],
              }))}
              slots={[4]}
              rtl={language === 'AR'}
            />
          </ChartFrame>

          {/* THREE CUTS OF ONE THING, in one card — by client, by line, by insurer. Three
              separate sections read as three screens. */}
          <Card
            title={t('dclmLossRatio')}
            contentStyle={{ display: 'grid', gap: 'var(--space-4)' }}
          >
            <LossRatioTable
              title={t('dclmByClient')}
              rows={summary.lossRatioByClient}
            />
            <LossRatioTable
              title={t('dclmByLine')}
              rows={summary.lossRatioByLine}
            />
            <LossRatioTable
              title={t('dclmByInsurer')}
              rows={summary.lossRatioByInsurer}
            />
          </Card>
        </>
      ) : loadError ? null : (
        <SkeletonList rows={3} label={t('dashLoading')} />
      )}
      </DashboardPage>
    </main>
  );
}
