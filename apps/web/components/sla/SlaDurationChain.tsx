'use client';

import { useState } from 'react';
import { Button } from '../ui/Button';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { translatePlural, type PluralKey } from '../../lib/i18n/plurals';
import type {
  ClosedDuration,
  SlaDurationUnit,
  SlaPolicy,
} from '../../lib/sla/sla-policy-api';
import { slaProcessName } from '../../lib/sla/sla-process-names';
import { slaChainListStyle, slaMetaStyle } from './sla.styles';

/** How many closed links are read at once: the list is of durations, and a chain is under each. */
const SHOWN = 2;

/** After «كانت», so in the accusative. */
const WAS: Record<SlaDurationUnit, PluralKey> = {
  MINUTES: 'c2WasMINUTES',
  HOURS: 'c2WasHOURS',
  BUSINESS_DAYS: 'c2WasBUSINESS_DAYS',
  CALENDAR_DAYS: 'c2WasCALENDAR_DAYS',
  MONTHS: 'c2WasMONTHS',
};

/**
 * OWNER DECISION 137 rule 5 — what this duration was, until which day, and who changed it. Nothing is
 * written over, so an older deadline can still be explained from this screen.
 */
export function SlaDurationChain({ policy }: { policy: SlaPolicy }) {
  const { language, t } = useLanguage();
  const [all, setAll] = useState(false);
  const chain = policy.chain ?? [];
  if (policy.status === 'DRAFT' && chain.length === 0) return null;
  if (chain.length === 0) {
    return policy.fromTheBeginning ? (
      <div style={slaMetaStyle} data-sla-since={policy.id}>
        {t('c2DurSinceBeginning')}
      </div>
    ) : null;
  }

  const sentence = (link: ClosedDuration): string => {
    const params = {
      المدة: translatePlural(
        language,
        WAS[link.durationUnit],
        link.durationValue,
      ),
      التاريخ: formatDate(link.effectiveTo, language),
    };
    if (link.endedByName === null) return t('c2DurWasNoName', params);
    return t(link.stopped ? 'c2DurStopped' : 'c2DurWas', {
      ...params,
      الاسم: link.endedByName,
    });
  };

  return (
    <div style={slaMetaStyle}>
      {policy.status === 'ACTIVE' ? (
        <div data-sla-since={policy.id}>
          {t('c2DurSince', {
            التاريخ: formatDate(policy.effectiveFrom, language),
          })}
        </div>
      ) : null}
      <ul
        style={slaChainListStyle}
        aria-label={t('c2DurChain', {
          المدة: slaProcessName(policy.processType, t),
        })}
        data-sla-chain={policy.id}
      >
        {(all ? chain : chain.slice(0, SHOWN)).map((link) => (
          <li key={link.id}>{sentence(link)}</li>
        ))}
      </ul>
      {!all && chain.length > SHOWN ? (
        <Button variant="secondary" size="sm" onClick={() => setAll(true)}>
          {t('c2DurOlder', { العدد: String(chain.length) })}
        </Button>
      ) : null}
    </div>
  );
}
