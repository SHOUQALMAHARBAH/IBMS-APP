'use client';

import type { ReactNode } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { useLanguage } from '../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../lib/i18n/permission-refusal';
import { ErrorState } from '../ui';

/** The two screens of the partners' shares, or the sentence for whoever may not read them. */
export function PartnerReader({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { t } = useLanguage();
  if (!user) return null;
  if (
    !hasPermission(user, 'partner-share.read') &&
    !hasPermission(user, 'partner-share.pay')
  ) {
    return (
      <ErrorState
        title={permissionRefusalAnyOf(t, 'm13sAct', [
          'partner-share.read',
          'partner-share.pay',
        ])}
        data-testid="partner-shares-refused"
      />
    );
  }
  return <>{children}</>;
}
