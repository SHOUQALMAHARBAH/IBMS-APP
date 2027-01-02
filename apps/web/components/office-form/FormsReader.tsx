'use client';

import type { ReactNode } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { useLanguage } from '../../lib/i18n/language-context';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import { ErrorState } from '../ui';

/** The screens of the office's forms, or the sentence for whoever may not manage them. */
export function FormsReader({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { t } = useLanguage();
  if (!user) return null;
  if (!hasPermission(user, 'office-form.manage')) {
    return (
      <ErrorState
        title={permissionRefusal(t, 'c1fAct', 'office-form.manage')}
        data-testid="office-forms-refused"
      />
    );
  }
  return <>{children}</>;
}
