'use client';

import { useParams } from 'next/navigation';
import { ApplicationRecord } from '../../../../../components/application-form/ApplicationRecord';
import {
  CHECK_CODE,
  mayReadApplications,
} from '../../../../../components/application-form/words';
import { pageStackStyle } from '../../../../../components/lead/lead.styles';
import { ErrorState } from '../../../../../components/ui';
import { useAuth } from '../../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../../lib/auth/permissions';
import { useLanguage } from '../../../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../../../lib/i18n/permission-refusal';

/** CLOSING STAGE 1 — one insurance application: filled, finished, printed, signed and handed over. */
export default function ApplicationFormPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { t } = useLanguage();
  if (!user) return null;
  return (
    <main style={pageStackStyle}>
      {mayReadApplications(user) || hasPermission(user, CHECK_CODE) ? (
        <ApplicationRecord id={id} />
      ) : (
        <ErrorState
          title={permissionRefusal(t, 'c1aReadAct', 'office-application.read')}
          data-testid="application-refused"
        />
      )}
    </main>
  );
}
