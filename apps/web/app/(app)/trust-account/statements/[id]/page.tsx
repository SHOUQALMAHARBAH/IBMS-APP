'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { StatementRecord } from '../../../../../components/trust-account/StatementRecord';
import { pageStackStyle } from '../../../../../components/lead/lead.styles';
import { ErrorState } from '../../../../../components/ui';
import { useAuth } from '../../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../../lib/auth/permissions';
import { useLanguage } from '../../../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../../../lib/i18n/permission-refusal';

/** MODULE 8 item 14 — one bank statement, reached from «كشوف البنك» on the trust account. */
export default function TrustStatementPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { t } = useLanguage();
  if (!user) return null;
  return (
    <main style={pageStackStyle}>
      {hasPermission(user, 'trust-account.read') ? (
        <>
          <Link href="/trust-account?tab=statements">{t('m8StBack')}</Link>
          <StatementRecord
            id={id}
            canManage={hasPermission(user, 'trust-account.manage')}
          />
        </>
      ) : (
        <ErrorState
          title={permissionRefusal(t, 'm8TaAct', 'trust-account.read')}
          data-testid="trust-statement-refused"
        />
      )}
    </main>
  );
}
