'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { BookSwitch } from '../../../components/commission/shared';
import { cfStackStyle } from '../../../components/claim/claim-follow.styles';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { PartnerReader } from '../../../components/partner-share/PartnerReader';
import { PartnersBoard } from '../../../components/partner-share/PartnersBoard';
import { SettingsPage } from '../../../components/templates';
import type { NumberSeries } from '../../../lib/finance/money-api';
import { useLanguage } from '../../../lib/i18n/language-context';
import { usePickedSinceArrival } from '../../../lib/navigation/arrival';

/**
 * MODULE 13 part 2 — what this office owes the brokers it shares a commission with (art. 16/ط). Reached from the
 * finance menu and from the bell.
 */
export default function PartnerSharesPage() {
  return (
    <main style={pageStackStyle}>
      <Suspense fallback={null}>
        <PartnerReader>
          <PartnerShares />
        </PartnerReader>
      </Suspense>
    </main>
  );
}

function PartnerShares() {
  const { t } = useLanguage();
  const address = useSearchParams();
  const [picked, setPicked] = usePickedSinceArrival<NumberSeries>();
  const series: NumberSeries =
    picked ?? (address.get('series') === 'LIFE' ? 'LIFE' : 'GENERAL');
  return (
    <SettingsPage
      title={t('m13sNav')}
      description={t('m13sIntro')}
      createAction={null}
      tabs={[]}
      activeTab=""
      onSelectTab={() => undefined}
      tabStripLabel={t('m13sNav')}
      data-testid="partner-shares-page"
    >
      <div style={cfStackStyle}>
        <BookSwitch value={series} onChange={setPicked} />
        <PartnersBoard series={series} />
      </div>
    </SettingsPage>
  );
}
