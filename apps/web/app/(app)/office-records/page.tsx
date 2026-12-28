'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasAnyPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { SettingsPage } from '../../../components/templates';
import { ErrorState } from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { AmlRecordsPanel } from '../../../components/record-life/AmlRecordsPanel';
import { BackupDeletionsPanel } from '../../../components/record-life/BackupDeletionsPanel';
import { KeptLongerPanel } from '../../../components/record-life/KeptLongerPanel';
import { NineRecordsPanel } from '../../../components/record-life/NineRecordsPanel';
import { OwnerlessDocumentsPanel } from '../../../components/record-life/OwnerlessDocumentsPanel';

/*
 * MODULE 11 items 1, 3 and 8 — «سجلات المكتب». Four tabs belong to whoever reads the retention table;
 * the fifth to whoever asks for, or answers, the deletion of a backup.
 */

const TAB_KEYS = ['nine', 'aml', 'kept', 'ownerless', 'backups'] as const;
type TabKey = (typeof TAB_KEYS)[number];
const TAB_LABEL: Record<TabKey, TranslationKey> = {
  nine: 'm11rTabNine',
  aml: 'm11rTabAml',
  kept: 'm11rTabKept',
  ownerless: 'm11rTabOwnerless',
  backups: 'm11rTabBackups',
};
const RECORD_CODES = [
  'retention-schedule.read',
  'retention-schedule.update',
  'retention-schedule.confirm',
] as const;
const BACKUP_CODES = [
  'backup-deletion.request',
  'backup-deletion.approve',
] as const;

export default function OfficeRecordsPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const [chosen, setChosen] = useState<string | null>(() =>
    searchParams.get('tab'),
  );

  if (!user) return null;
  const reads = hasAnyPermission(user, [...RECORD_CODES]);
  const backups = hasAnyPermission(user, [...BACKUP_CODES]);
  const visible = TAB_KEYS.filter((key) =>
    key === 'backups' ? backups : reads,
  );

  if (visible.length === 0) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm11rRefusalAct', [
            'retention-schedule.read',
            'retention-schedule.update',
            'retention-schedule.confirm',
            'backup-deletion.request',
            'backup-deletion.approve',
          ])}
          data-testid="office-records-refused"
        />
      </main>
    );
  }

  const tab = visible.find((key) => key === chosen) ?? visible[0];

  function select(key: string) {
    setChosen(key);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', key);
    window.history.replaceState(null, '', url);
  }

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m11rHeading')}
        description={t('m11rIntro')}
        tabs={visible.map((key) => ({
          key,
          label: t(TAB_LABEL[key]),
          count: null,
        }))}
        activeTab={tab}
        onSelectTab={select}
        tabStripLabel={t('m11rHeading')}
        data-testid="office-records"
      >
        {tab === 'nine' ? (
          <NineRecordsPanel />
        ) : tab === 'aml' ? (
          <AmlRecordsPanel />
        ) : tab === 'kept' ? (
          <KeptLongerPanel />
        ) : tab === 'ownerless' ? (
          <OwnerlessDocumentsPanel />
        ) : (
          <BackupDeletionsPanel />
        )}
      </SettingsPage>
    </main>
  );
}
