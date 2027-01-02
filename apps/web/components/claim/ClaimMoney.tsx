'use client';

import type { Claim } from '../../lib/claim/claim-api';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatMoney } from '../../lib/i18n/format';
import { Badge } from '../ui/Badge';
import { claimMoneyQuietStyle } from './claim-follow.styles';

/**
 * What was claimed, beside what the insurance company paid and what is left of its decision. The
 * amount reported with a claim used to be drawn nowhere after it was typed, so nobody could see
 * that more had come than was claimed.
 */
export function ClaimMoney({
  claim,
  quiet,
}: {
  claim: Claim;
  /** Under a name in a list, where the sums are beside the matter. */
  quiet?: boolean;
}) {
  const { t, language } = useLanguage();
  const money = claim.money;
  const claimed = money?.claimed ?? claim.estimatedLoss;
  return (
    <span
      style={quiet ? claimMoneyQuietStyle : undefined}
      data-testid={`claim-money-${claim.id}`}
    >
      {t('c1ClaimMoneyClaimed', { amount: formatMoney(claimed, language) })}
      {money ? (
        <>
          <br />
          {t('c1ClaimMoneyReceived', {
            amount: formatMoney(money.received, language),
          })}
        </>
      ) : null}
      {money?.left != null ? (
        <>
          <br />
          {t('c1ClaimMoneyLeft', { amount: formatMoney(money.left, language) })}
        </>
      ) : null}
      {money?.aboveClaimed ? (
        <>
          <br />
          <Badge tone="warning">{t('c1ClaimMoneyAbove')}</Badge>
        </>
      ) : null}
    </span>
  );
}
