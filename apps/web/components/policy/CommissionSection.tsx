'use client';

import { useCallback } from 'react';
import {
  listPoliciesForOpportunity,
  type Policy,
} from '../../lib/policy/policy-api';
import { useLanguage } from '../../lib/i18n/language-context';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { EmptyState, SkeletonList } from '../ui';
import { PolicyCommission } from './PolicyCommission';

/** The commission pane of `/opportunities/[id]`: the policy placed on it, once it has its premium. */
export function CommissionSection({
  opportunityId,
  ...may
}: {
  opportunityId: string;
  canCalculate: boolean;
  canApproveOverride: boolean;
}) {
  const { t } = useLanguage();
  const fetcher = useCallback(
    async (): Promise<Policy | 'none'> =>
      (await listPoliciesForOpportunity(opportunityId))[0] ?? 'none',
    [opportunityId],
  );
  const { data, failed, reload } = useMoneyData(fetcher, 'commissionLoadError');
  if (failed)
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  if (data === null)
    return <SkeletonList rows={3} label={t('commonLoading')} />;
  // A stage, not a permission: it says what makes the content appear (owner decision 197 ruling 1).
  if (data === 'none' || data.issuedPremium == null)
    return <EmptyState title={t('commissionNoIssuedPremiumYet')} />;
  return <PolicyCommission policyId={data.id} {...may} />;
}
