import type { MeResponse } from '../../lib/auth/auth-api';
import type { VendorRelationship } from '../../lib/supporting-operations/vendor-relationship-api';
import type {
  DataProcessingAgreement,
  RiskTier,
  Vendor,
} from '../../lib/supporting-operations/vendor-api';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import type { TranslationKey } from '../../lib/i18n/translations';
import { useMoneyAct } from '../finance/money-act';
import { useState } from 'react';

/** What every tab of a vendor's file is given. */
export interface VendorPaneProps {
  vendor: Vendor;
  relationship: VendorRelationship;
  agreements: DataProcessingAgreement[];
  user: MeResponse;
  /** After an act: the whole file is read again, its warnings with it. */
  reload: () => Promise<void>;
}

/** One panel at a time: what is open, its act, and what is said when it ends. */
export function useVendorPanel<P>(
  reload: () => Promise<void>,
  failKey: TranslationKey = 'c1vActFailed',
) {
  const act = useMoneyAct(failKey);
  const [panel, setPanel] = useState<P | null>(null);
  return {
    panel,
    busy: act.busy,
    error: act.error,
    toast: act.toast,
    open: (next: P) => {
      act.start();
      setPanel(next);
    },
    close: () => setPanel(null),
    send: (step: () => Promise<unknown>, said: string) =>
      void act.run(async () => {
        await step();
        setPanel(null);
        act.say(said);
        await reload();
      }),
  };
}

export const tierKey = (tier: RiskTier): TranslationKey =>
  ENUM_LABEL.RiskTier[tier];
