'use client';

import { useCallback, useEffect, useState } from 'react';
import { hasAnyPermission } from '../../lib/auth/permissions';
import { useAuth } from '../../lib/auth/auth-context';
import {
  officeStatedOnPolicy,
  type CompanyStatedOnPolicy,
} from '../../lib/gate/gate-policy-office-api';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  contractQuietStyle,
  contractStackStyle,
} from '../policy/contract.styles';
import { Button, ErrorState, SkeletonList } from '../ui';
import { PolicyCompanyNotices } from './OfficeCompanyNotices';
import { OfficeChangeAnswer } from './OfficeChangeAnswer';
import { OfficeReturnPanel } from './OfficeReturnPanel';
import { OfficeStatedPolicy } from './OfficeStatedPolicy';

/** What the company wrote on this policy, on the policy's own page, and the way back to the company. */
export function OfficeStatedTab({
  policyId,
  onReturned,
}: {
  policyId: string;
  onReturned: () => Promise<void> | void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [found, setFound] = useState<CompanyStatedOnPolicy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [returning, setReturning] = useState(false);
  const [said, setSaid] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setFound(await officeStatedOnPolicy(policyId));
      setError(null);
    } catch (err) {
      setError(actionErrorText(err, t, 'm19OiLoadError'));
    }
  }, [policyId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (error !== null) {
    return (
      <ErrorState
        title={error}
        action={
          <Button size="sm" onClick={() => void load()}>
            {t('m12cRetry')}
          </Button>
        }
      />
    );
  }
  if (found === null)
    return <SkeletonList rows={4} label={t('commonLoading')} />;

  const { stated, changes } = found;
  const returned = stated.arrived && stated.returnedAt !== null;
  return (
    <div style={contractStackStyle} data-testid="policy-stated">
      <p style={contractQuietStyle}>{t('m19OiStatedWhat')}</p>
      {said ? <p role="status">{said}</p> : null}
      {found.canReturn &&
      !returned &&
      hasAnyPermission(user, ['policy.issue', 'policy.check']) ? (
        <div>
          <Button onClick={() => setReturning(true)} data-testid="gate-return">
            {t('m19OiReturn')}
          </Button>
        </div>
      ) : null}
      {stated.arrived ? (
        <OfficeStatedPolicy policy={stated} coverage={found.coverage} />
      ) : null}
      <PolicyCompanyNotices
        policyId={policyId}
        policyNumber={stated.policyNumber}
        notices={found.companyNotices ?? []}
        onAnswered={async (done) => {
          setSaid(done);
          await load();
          await onReturned();
        }}
      />
      {changes.length > 0 ? (
        <section style={contractStackStyle} data-testid="policy-gate-changes">
          <h4>{t('m19OiChanges')}</h4>
          {changes.map((change) => (
            <OfficeChangeAnswer key={change.id} change={change} named />
          ))}
          <p>
            {t('m19OiDueFromChanges', {
              المبلغ: formatMoney(
                found.dueFromChanges,
                language,
                stated.arrived ? stated.currency : undefined,
              ),
            })}
          </p>
        </section>
      ) : null}
      {returning ? (
        <OfficeReturnPanel
          gatePolicyId={stated.id}
          onClose={() => setReturning(false)}
          onReturned={async () => {
            setReturning(false);
            setSaid(t('m19OiReturnSaved'));
            await load();
            await onReturned();
          }}
        />
      ) : null}
    </div>
  );
}
