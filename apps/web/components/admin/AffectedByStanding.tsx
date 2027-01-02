'use client';

import { useEffect, useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  getAffectedByStanding,
  type InvitableOrganizationType,
} from '../../lib/provider/administrator-invitation-api';
import { Note } from '../ui/Panels';
import { noteAboveControl } from '../ui/design-system.styles';

/** Decision 168/3 — how many people and open requests a suspension touches, before it is done. */
export function AffectedByStanding({
  organizationType,
  organizationId,
}: {
  organizationType: InvitableOrganizationType;
  organizationId: string;
}) {
  const { t } = useLanguage();
  const [counted, setCounted] = useState<
    { users: number; openPortalRequests: number } | 'failed' | null
  >(null);

  useEffect(() => {
    let live = true;
    void getAffectedByStanding(organizationType, organizationId).then(
      (answer) => {
        if (live) setCounted(answer);
      },
      () => {
        if (live) setCounted('failed');
      },
    );
    return () => {
      live = false;
    };
  }, [organizationType, organizationId]);

  if (counted === null) return <p role="status">{t('c1AffectedLoading')}</p>;
  if (counted === 'failed') {
    return <Note tone="warning">{t('c1AffectedError')}</Note>;
  }
  return (
    <div style={noteAboveControl}>
      <Note tone="warning" data-testid="affected-by-standing">
        {t('c1AffectedUsers', { count: String(counted.users) })}
        <br />
        {t('c1AffectedRequests', { count: String(counted.openPortalRequests) })}
      </Note>
    </div>
  );
}
