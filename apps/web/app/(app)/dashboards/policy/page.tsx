'use client';

import {
  Card,
  EmptyState,
  ErrorState,
  SkeletonList,
  Table,
  Td,
  Th,
  Tile,
  Tiles,
  Tr,
} from '../../../../components/ui';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import {
  formatDate,
  formatNumber,
  formatPeriodEndInclusive,
  formatPeriodLabel,
} from '../../../../lib/i18n/format';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  getPolicyDashboard,
  type PolicyDashboardSummary,
} from '../../../../lib/management-reporting/policy-dashboard-api';
import { ApiError } from '../../../../lib/auth/api-client';
import { FigurePeriod } from '../../../../components/ui';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { EntitySearch } from '../../../../components/ui/EntitySearch';
import { actionErrorText } from '../../../../lib/i18n/action-error';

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
      <h1>{t('dpolHeading')}</h1>
      <p style={{ opacity: 0.75, maxWidth: '46rem' }}>{t('dpolIntro')}</p>

      <form
        onSubmit={applyFilters}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.5rem',
          alignItems: 'flex-end',
          margin: '0.75rem 0',
        }}
      >
        <EntitySearch
          kind="branch"
          value={branchId}
          onChange={setBranchId}
          label={t('dashBranchPlacingOfficerLabel')}
        />
        <label
          style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}
        >
          {t('dashInsuranceLineLabel')}
          <input
            dir="auto"
            value={insuranceLine}
            onChange={(e) => setInsuranceLine(e.target.value)}
          />
        </label>
        <EntitySearch
          kind="insurer"
          value={insurerId}
          onChange={setInsurerId}
          label={t('dashInsurerIdLabel')}
        />
        <label
          style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}
        >
          {t('dashPeriodLabel')}
          <input
            aria-label={t('dashPeriodLabel')}
            placeholder={t('dashPeriodLabelPlaceholder')}
            value={periodLabel}
            onChange={(e) => setPeriodLabel(e.target.value)}
          />
        </label>
        <label
          style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}
        >
          {t('dashPeriodStart')}
          <input
            aria-label={t('dashPeriodStart')}
            placeholder={t('dashDatePlaceholder')}
            value={periodStart}
            onChange={(e) => setPeriodStart(e.target.value)}
          />
        </label>
        <label
          style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}
        >
          {t('dashPeriodEnd')}
          <input
            aria-label={t('dashPeriodEnd')}
            placeholder={t('dashDatePlaceholder')}
            value={periodEnd}
            onChange={(e) => setPeriodEnd(e.target.value)}
          />
        </label>
        <label
          style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}
        >
          {t('dpolRenewalWindowLabel')}
          <input
            placeholder="90"
            value={renewalWindowDays}
            onChange={(e) => setRenewalWindowDays(e.target.value)}
          />
        </label>
        <button type="submit">{t('dashApplyFilters')}</button>
      </form>

      {loadError ? <ErrorState title={loadError} /> : null}

      {summary ? (
        <>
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
              unchanged. Nothing about WHICH figure is shown or what it is scoped to has moved. */}
          <Tiles>
            <Tile
              icon="file"
              value={formatNumber(summary.activePoliciesCount, language)}
              label={t('dpolActivePolicies')}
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
              meta={
                <FigurePeriod
                  scope={summary.metricScope.newPoliciesIssuedCount}
                  periodLabel={summary.periodLabel}
                  generatedAt={summary.generatedAt}
                  testId="dpol-new-issued"
                />
              }
            />
          </Tiles>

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
                        <bdi>
                          {c.policyNumber ??
                            t('dpolBeforeIssuance', {
                              customer: c.customerName,
                            })}
                        </bdi>
                      </Td>
                      <Td>
                        <bdi>{c.insuranceLine}</bdi>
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
    </main>
  );
}
