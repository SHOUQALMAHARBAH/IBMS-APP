'use client';

import { formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { AgreementCoverage } from '../../lib/supporting-operations/vendor-relationship-api';
import {
  cfCardStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';
import { moneyFigureStyle } from '../finance/money.styles';
import { Button } from '../ui';

/** PRIV-STD-04, section 10: how many medium and high parties have no agreement in force, and which. */
export function AgreementCoverageCard({
  coverage,
  showingThem,
  onShow,
}: {
  coverage: AgreementCoverage;
  showingThem: boolean;
  onShow: (only: boolean) => void;
}) {
  const { t, language } = useLanguage();
  return (
    <section style={cfCardStyle} data-testid="agreement-coverage">
      <span style={cfQuietStyle}>{t('c1vCoverageTitle')}</span>
      <div style={cfRowStyle}>
        <span style={moneyFigureStyle}>
          {formatNumber(coverage.withoutAgreement, language)}
        </span>
        <span style={cfQuietStyle}>
          {t('c1vCoverageOf', {
            العدد: formatNumber(coverage.mediumAndHigh, language),
          })}
        </span>
        {coverage.withoutAgreement > 0 ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onShow(!showingThem)}
            data-testid="agreement-coverage-show"
          >
            {t(showingThem ? 'c1vCoverageAll' : 'c1vCoverageShow')}
          </Button>
        ) : null}
      </div>
      {showingThem ? (
        <p style={cfQuietStyle}>{t('c1vCoverageFiltered')}</p>
      ) : null}
    </section>
  );
}
