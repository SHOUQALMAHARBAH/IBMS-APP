'use client';

import { useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import {
  permissionRefusal,
  permissionRefusalAnyOf,
} from '../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../lib/i18n/translations';
import {
  getOfficeStaff,
  type OfficeStaffView,
} from '../../../lib/staff/office-staff-api';
import { ErrorState, SkeletonList } from '../../../components/ui';
import { SettingsPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  LoadFailed,
  useTabData,
  type TabRefusal,
} from '../../../components/regulatory-returns/shared';
import { StaffTab } from '../../../components/staff/StaffTab';
import { VacanciesTab } from '../../../components/staff/VacanciesTab';
import { ExpiryTab } from '../../../components/staff/ExpiryTab';
import { OfficerTab } from '../../../components/staff/OfficerTab';

/*
 * MODULE 16 items 8, 9, 11, 12 and 13 — «الكادر والشغور» (CBJ Instructions 9/2026 art. 22/ج,
 * 22/د, 7/أ/3 and 14/و; PDPL art. 11).
 *
 * ⛔ THE SYSTEM DECLARES AND RECORDS; IT DOES NOT CLOSE AN OFFICE. Nothing on this screen holds
 * an act: a shortfall is said in words.
 *
 * Two families of codes: `office-vacancy.read` opens the staff, the vacancies and what is ending;
 * `dpo-officer.read` opens the officer. A tab a reader cannot use does not exist on his screen.
 * `?tab=` is read first and written back without a history entry.
 */

const TAB_KEYS = ['staff', 'vacancies', 'expiry', 'officer'] as const;
type TabKey = (typeof TAB_KEYS)[number];

const TAB_LABEL: Record<TabKey, TranslationKey> = {
  staff: 'm16oTabStaff',
  vacancies: 'm16oTabVacancies',
  expiry: 'm16oTabExpiry',
  officer: 'm16oTabOfficer',
};

const refusal: TabRefusal = (t) =>
  permissionRefusal(t, 'm16oRefusalStaff', 'office-vacancy.read');

/** The three staff tabs read one route: moving between them asks for nothing again. */
function StaffPane({
  tab,
  canManage,
  canOpenEmployees,
}: {
  tab: Exclude<TabKey, 'officer'>;
  canManage: boolean;
  canOpenEmployees: boolean;
}) {
  const { t } = useLanguage();
  const { data, setData, error, reload } = useTabData<OfficeStaffView>(
    getOfficeStaff,
    refusal,
  );
  if (error) {
    return (
      <LoadFailed
        message={error}
        onRetry={() => void reload()}
        testId="os-error"
      />
    );
  }
  if (data === null) {
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  }
  if (tab === 'staff') {
    return <StaffTab view={data} canOpenEmployees={canOpenEmployees} />;
  }
  if (tab === 'expiry') {
    return (
      <ExpiryTab
        items={data.expiring ?? []}
        canOpenEmployees={canOpenEmployees}
      />
    );
  }
  return (
    <VacanciesTab view={data} canManage={canManage} onChanged={setData} />
  );
}

export default function OfficeStaffPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const searchParams = useSearchParams();

  if (!user) return null;

  const readStaff = hasPermission(user, 'office-vacancy.read');
  const readOfficer = hasPermission(user, 'dpo-officer.read');
  const visible = TAB_KEYS.filter((key) =>
    key === 'officer' ? readOfficer : readStaff,
  );

  if (visible.length === 0) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm16oRefusalAct', [
            'office-vacancy.read',
            'dpo-officer.read',
          ])}
          data-testid="office-staff-refused"
        />
      </main>
    );
  }

  /* The address alone says which tab is open (`replaceState` reaches `useSearchParams`): the bell
   * and the compliance screen link to a tab of this screen and may be pressed while it is open. */
  const asked = searchParams.get('tab');
  const tab: TabKey =
    visible.find((key) => key === asked) ?? (visible[0] as TabKey);

  function select(key: string) {
    const url = new URL(window.location.href);
    url.searchParams.set('tab', key);
    window.history.replaceState(null, '', url);
  }

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m16oHeading')}
        description={t('m16oIntro')}
        tabs={visible.map((key) => ({
          key,
          label: t(TAB_LABEL[key]),
          count: null,
        }))}
        activeTab={tab}
        onSelectTab={select}
        tabStripLabel={t('m16oHeading')}
        data-testid="office-staff"
      >
        <div data-testid="office-staff-body" data-open-tab={tab}>
          {tab === 'officer' ? (
            <OfficerTab canManage={hasPermission(user, 'dpo-officer.manage')} />
          ) : (
            <StaffPane
              tab={tab}
              canManage={hasPermission(user, 'office-vacancy.manage')}
              canOpenEmployees={hasPermission(user, 'employee.read')}
            />
          )}
        </div>
      </SettingsPage>
    </main>
  );
}
