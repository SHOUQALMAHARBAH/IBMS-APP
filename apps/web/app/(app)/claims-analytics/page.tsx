'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  getLossRatioBreakdown,
  LOSS_RATIO_GROUP_BY,
  type LossRatioBreakdown,
  type LossRatioGroupBy,
} from '../../../lib/claims-analytics/analytics-api';
import { ApiError } from '../../../lib/auth/api-client';
import {
  Card,
  EmptyState,
  ErrorState,
  FilterBar,
  Field,
  KpiTile,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
import { DashboardPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { groupLabelDisplayName } from '../../../lib/i18n/names';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { formatLossRatio, formatMoney } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { Select } from '../../../components/ui/Select';

// Module scope has no translator, so this maps to label KEYS and the
// component resolves them — same shape as the DPIA screening questions.
const GROUP_LABEL_KEY: Record<LossRatioGroupBy, TranslationKey> = {
  customer: 'claGroupClient',
  policy: 'claGroupPolicy',
  line: 'claInsuranceLine',
};



export default function ClaimsAnalyticsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  const [groupBy, setGroupBy] = useState<LossRatioGroupBy>('line');
  const [data, setData] = useState<LossRatioBreakdown | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async (g: LossRatioGroupBy) => {
    try {
      setData(await getLossRatioBreakdown({ groupBy: g }));
      setLoadError(null);
    } catch (err) {
      setData(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'claRefusalAct', 'claims-analytics.view')
          : actionErrorText(err, t, 'claLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load(groupBy);
    })();
  }, [user, groupBy, load, t]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <DashboardPage
        title={t('claHeading')}
        description={t('claIntro')}
        /*
         * ⛔ NO PERIOD CONTROL, and this is measured rather than an omission. Every figure here is
         * the **paid, all-time** basis — `buildLossRatioBreakdown`'s own docblock says so — so
         * there is no period to choose, and a picker offering one would make the screen claim a
         * window it does not compute. `DashboardPage` takes `null` for exactly this case.
         */
        periodControl={null}
        filters={
          /*
           * HER ONE COMPLAINT ABOUT THIS SCREEN, AND IT NAMES THE FIX: «ممتازة … بس زر الفرز
           * تاعها بده يمشي ع قريد» — the screen is good, its sort control is not on the grid. It
           * was a bare `<label>` carrying `display: inline-flex` and its own vertical margins, so
           * it sat on no line and spaced itself. `FilterBar` is a GRID with `align-items: end`
           * (message 70 §2), which is the whole of what she asked for.
           */
          <FilterBar columns="minmax(14rem, auto) 1fr" data-cla-filters="">
            <Field label={t('claGroupBy')} name="groupBy">
              {(fieldProps) => (
                <Select
                  {...fieldProps}
                  name="groupBy"
                  value={groupBy}
                  onChange={(ev) => setGroupBy(ev.target.value as LossRatioGroupBy)}
                >
                  {LOSS_RATIO_GROUP_BY.map((g) => (
                    <option key={g} value={g}>
                      {t(GROUP_LABEL_KEY[g])}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </FilterBar>
        }
        kpis={
          /*
           * THE FOUR WHOLE-SET FIGURES WERE THE LAST ROW OF THE TABLE, WHICH IS THE OTHER HALF OF
           * HER DASHBOARD COMPLAINT: «لازم انزل لاخر الشاشة ٩ متر عشان اعرف شو البيانات الي فيها».
           *
           * ⚠️ MEASURED BEFORE MOVING THEM, because a total that is a SUM OVER THE GROUPS would
           * be wrong to lift out of the table: `buildLossRatioBreakdown` computes
           * `totals: breakdownRowFor(input.policies)` over the WHOLE set rather than by adding the
           * rows up, and every policy falls in exactly one group in all three modes. ⟶ So the
           * figures are properties of the book and not of the grouping, which is what makes them
           * headline figures at all.
           *
           * ⛔ AND THE TOTALS ROW IS GONE RATHER THAN KEPT BESIDE THEM — decision 153 ruling 1:
           * one figure, one place. A reader comparing a tile with a row would be comparing a
           * number with itself.
           */
          data ? (
            <>
              <KpiTile
                label={t('claLossRatio')}
                value={
                  formatLossRatio(data.totals.ratio) +
                  (data.totals.ratioCapped ? ` ${t('statusRatioCapped')}` : '')
                }
                /*
                 * The denominator, under the figure rather than in a fifth tile: the board draws a
                 * hero and three supporting tiles and there is no fifth slot. ⛔ And the policy
                 * count is NOT dropped to make the figures fit — a figure removed from a screen to
                 * suit a layout is a figure nobody decided to stop showing.
                 */
                provenance={`${t('claColPolicies')}: ${data.totals.policyCount}`}
                data-cla-total-ratio=""
              />
              <KpiTile
                label={t('claClaimsPaid')}
                value={formatMoney(data.totals.periodClaims, language)}
              />
              <KpiTile
                label={t('claWrittenPremium')}
                value={formatMoney(data.totals.periodPremium, language)}
              />
              <KpiTile label={t('claColClaims')} value={String(data.totals.claimCount)} />
            </>
          ) : null
        }
      >
        {loadError ? <ErrorState title={loadError} /> : null}

      {data ? (
        data.rows.length === 0 ? (
          <EmptyState title={t('claNone')} />
        ) : (
          <Card padded={false}>
            <Table>
              <thead>
                <tr>
                  <Th>
                    {t(GROUP_LABEL_KEY[data.groupBy])}
                  </Th>
                  <Th>{t('claLossRatio')}</Th>
                  <Th>{t('claClaimsPaid')}</Th>
                  <Th>{t('claWrittenPremium')}</Th>
                  <Th>{t('claColClaims')}</Th>
                  <Th>{t('claColPolicies')}</Th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <Tr key={r.key}>
                    <Td>
                      {/* Contents §أ row ١١ — the SAME breakdown `/dashboards/claims` reads, so
                          `labelAr` arrives here too. ⚠️ FIXED HERE RATHER THAN LEFT: the message
                          names the dashboard, but this screen groups by the same key and the
                          Arabic name was already on its wire — sent and unrendered is the
                          half-converted state, and «a screen with some names and some codes is
                          worse than either». */}
                      <bdi>{groupLabelDisplayName(r, language)}</bdi>
                    </Td>
                    <Td>
                      {formatLossRatio(r.ratio)}
                      {/* OWNER DECISION 55 — THE MOST DANGEROUS OF THE ELEVEN. The ratio exceeded
                          `MAX_LOSS_RATIO` and was CLAMPED to fit `Decimal(7, 4)`, so the figure on
                          screen IS THE CEILING, NOT THE RATIO — and the renewal workflow depends on
                          that number. An Arabic reader was reading a clamped ratio as the true one. */}
                      {r.ratioCapped ? ` ${t('statusRatioCapped')}` : ''}
                    </Td>
                    <Td>{formatMoney(r.periodClaims, language)}</Td>
                    <Td>{formatMoney(r.periodPremium, language)}</Td>
                    <Td>{r.claimCount}</Td>
                    <Td>{r.policyCount}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Card>
        )
      ) : loadError ? null : (
        <SkeletonList rows={4} label={t('claLoading')} />
      )}
      </DashboardPage>
    </main>
  );
}
