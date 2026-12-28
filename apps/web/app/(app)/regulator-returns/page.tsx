'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { ErrorState } from '../../../components/ui';
import { SettingsPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { SubmissionsTab } from '../../../components/regulatory-returns/SubmissionsTab';
import { StatementTab } from '../../../components/regulatory-returns/StatementTab';
import { ConcentrationTab } from '../../../components/regulatory-returns/ConcentrationTab';
import { IdleLinesTab } from '../../../components/regulatory-returns/IdleLinesTab';
import { ViolationsTab } from '../../../components/regulatory-returns/ViolationsTab';

/*
 * MODULE 12 part 3, items 8 to 12 — «ما يُقدَّم للبنك المركزي» (CBJ Instructions 9/2026 art. 18,
 * 15/م, 15/ص and 21/أ/10).
 *
 * ⛔ THE SYSTEM SENDS NOTHING TO THE CENTRAL BANK. Every tab is the office's own record of what
 * it sent, counted or came to know.
 *
 * A TAB A READER CANNOT USE DOES NOT EXIST ON THEIR SCREEN: each of the five belongs to one pair
 * of codes, and `.manage` reads its own tab. Each tab is a component that reads its own route
 * when it is opened, so one refused or failed read never empties another.
 *
 * ⚠️ `?tab=` IS READ AS THE FIRST VALUE AND WRITTEN BACK WITHOUT A HISTORY ENTRY
 * (`replaceState`): a link lands on its tab and a reload stays on it, and Back still leaves the
 * screen instead of walking the tabs. An unknown or unheld value falls back to the first tab the
 * reader holds.
 */

const TAB_KEYS = [
  'submissions',
  'statement',
  'concentration',
  'idle-lines',
  'violations',
] as const;
type TabKey = (typeof TAB_KEYS)[number];

const TAB_LABEL: Record<TabKey, TranslationKey> = {
  submissions: 'm12cTabSubmissions',
  statement: 'm12cTabStatement',
  concentration: 'm12cTabConcentration',
  'idle-lines': 'm12cTabIdleLines',
  violations: 'm12cTabViolations',
};

export default function RegulatorReturnsPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const [chosen, setChosen] = useState<string | null>(() =>
    searchParams.get('tab'),
  );

  if (!user) return null;

  const manageSubmissions = hasPermission(user, 'regulator-submission.manage');
  const readSubmissions =
    manageSubmissions || hasPermission(user, 'regulator-submission.read');
  const manageStatement = hasPermission(user, 'brokerage-statement.manage');
  const readStatement =
    manageStatement || hasPermission(user, 'brokerage-statement.read');
  const manageViolations = hasPermission(user, 'insurer-violation.manage');
  const readViolations =
    manageViolations || hasPermission(user, 'insurer-violation.read');

  const held: Record<TabKey, boolean> = {
    submissions: readSubmissions,
    statement: readStatement,
    concentration: readStatement,
    'idle-lines': readSubmissions,
    violations: readViolations,
  };
  const visible = TAB_KEYS.filter((key) => held[key]);

  if (visible.length === 0) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm12cRefusalAct', [
            'regulator-submission.read',
            'regulator-submission.manage',
            'brokerage-statement.read',
            'brokerage-statement.manage',
            'insurer-violation.read',
            'insurer-violation.manage',
          ])}
          data-testid="regulator-returns-refused"
        />
      </main>
    );
  }

  const tab: TabKey =
    visible.find((key) => key === chosen) ?? (visible[0] as TabKey);

  function select(key: string) {
    setChosen(key);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', key);
    window.history.replaceState(null, '', url);
  }

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m12cHeading')}
        description={t('m12cIntro')}
        tabs={visible.map((key) => ({
          key,
          label: t(TAB_LABEL[key]),
          count: null,
        }))}
        activeTab={tab}
        onSelectTab={select}
        tabStripLabel={t('m12cHeading')}
        data-testid="regulator-returns"
      >
        <div data-testid="regulator-returns-body" data-open-tab={tab}>
          {tab === 'submissions' ? (
            <SubmissionsTab canManage={manageSubmissions} />
          ) : tab === 'statement' ? (
            <StatementTab />
          ) : tab === 'concentration' ? (
            <ConcentrationTab canManage={manageStatement} />
          ) : tab === 'idle-lines' ? (
            <IdleLinesTab />
          ) : (
            <ViolationsTab canManage={manageViolations} />
          )}
        </div>
      </SettingsPage>
    </main>
  );
}
