'use client';

import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { PolicyCommission } from '../policy/PolicyCommission';

/**
 * MODULE 9 — the commission of the invoice's policy, on the invoice. Finance issues here, computes the
 * commission and raises an override, and may open neither the policies nor the opportunities.
 */
export function InvoiceCommission({ policyId }: { policyId: string }) {
  const { user } = useAuth();
  if (!hasPermission(user, 'financial-report.view')) return null;
  return (
    <PolicyCommission
      policyId={policyId}
      canCalculate={hasPermission(user, 'commission.calculate')}
      canApproveOverride={hasPermission(user, 'commission-override.approve')}
    />
  );
}
