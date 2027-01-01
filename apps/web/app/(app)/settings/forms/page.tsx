'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { FormsBoard } from '../../../../components/office-form/FormsBoard';
import { FormsReader } from '../../../../components/office-form/FormsReader';
import { NewFormPanel } from '../../../../components/office-form/NewFormPanel';
import { UsesBoard } from '../../../../components/office-form/UsesBoard';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { SettingsPage } from '../../../../components/templates';
import { Button } from '../../../../components/ui';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { usePickedSinceArrival } from '../../../../lib/navigation/arrival';
import type { FormPurpose } from '../../../../lib/office-form/office-form-api';

/** OWNER DECISIONS 249 AND 252/4 — the office's own forms, and where each is used. */
export default function OfficeFormsPage() {
  return (
    <main style={pageStackStyle}>
      <Suspense fallback={null}>
        <FormsReader>
          <OfficeForms />
        </FormsReader>
      </Suspense>
    </main>
  );
}

const TABS = ['forms', 'uses', 'operations'] as const;
type Tab = (typeof TABS)[number];

function OfficeForms() {
  const { t } = useLanguage();
  const asked = useSearchParams().get('tab');
  const [picked, setPicked] = usePickedSinceArrival<Tab>();
  const tab = picked ?? TABS.find((key) => key === asked) ?? 'forms';
  const [adding, setAdding] = useState(false);
  // What the reader is looking at is what a new form is most likely for.
  const [purpose, setPurpose] = useState<FormPurpose>('APPLICATION');

  return (
    <SettingsPage
      title={t('c1fNav')}
      description={t('c1fIntro')}
      createAction={
        <Button
          variant="primary"
          onClick={() => setAdding(true)}
          data-testid="office-form-new"
        >
          {t('c1fNew')}
        </Button>
      }
      tabs={[
        { key: 'forms', label: t('c1fTabForms'), count: null },
        { key: 'uses', label: t('c1fTabLines'), count: null },
        { key: 'operations', label: t('c1fTabOperations'), count: null },
      ]}
      activeTab={tab}
      onSelectTab={(key) => setPicked(key as Tab)}
      tabStripLabel={t('c1fNav')}
      data-testid="office-forms-page"
    >
      {tab === 'forms' ? (
        <FormsBoard onPurpose={setPurpose} />
      ) : (
        <UsesBoard
          key={tab}
          purpose={tab === 'uses' ? 'APPLICATION' : 'OPERATION'}
        />
      )}
      {adding ? (
        <NewFormPanel
          open
          purpose={tab === 'operations' ? 'OPERATION' : purpose}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </SettingsPage>
  );
}
