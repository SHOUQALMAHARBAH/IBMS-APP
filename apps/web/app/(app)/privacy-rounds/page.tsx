'use client';

import { useSearchParams } from 'next/navigation';
import { ErrorState } from '../../../components/ui';
import { SettingsPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { RoundsTab } from '../../../components/privacy-program/RoundsTab';
import { SamplesTab } from '../../../components/privacy-program/SamplesTab';
import { roundsRefusal } from '../../../components/privacy-program/rounds-refusal';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import type { TranslationKey } from '../../../lib/i18n/translations';

const TABS = ['rounds', 'samples', 'shares'] as const;
const TAB_LABEL: Record<(typeof TABS)[number], TranslationKey> = {
  rounds: 'c1rTabRounds',
  samples: 'c1rTabForms',
  shares: 'c1rTabShares',
};

/** What the office repeats for its privacy programme: the rounds, and the two samples. */
export default function PrivacyRoundsPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const asked = useSearchParams().get('tab');
  if (!user) return null;

  if (!hasPermission(user, 'privacy-round.record')) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={roundsRefusal(t)}
          data-testid="privacy-rounds-refused"
        />
      </main>
    );
  }

  const tab = TABS.find((key) => key === asked) ?? 'rounds';
  function select(key: string) {
    const url = new URL(window.location.href);
    url.searchParams.set('tab', key);
    window.history.replaceState(null, '', url);
  }

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('c1rNavRounds')}
        description={t('c1rRoundsIntro')}
        tabs={TABS.map((key) => ({
          key,
          label: t(TAB_LABEL[key]),
          count: null,
        }))}
        activeTab={tab}
        onSelectTab={select}
        tabStripLabel={t('c1rNavRounds')}
        data-testid="privacy-rounds"
      >
        {tab === 'rounds' ? (
          <RoundsTab />
        ) : tab === 'samples' ? (
          <SamplesTab key="forms" kind="APPLICATION_FORMS" />
        ) : (
          <SamplesTab key="shares" kind="DATA_SHARES" />
        )}
      </SettingsPage>
    </main>
  );
}
