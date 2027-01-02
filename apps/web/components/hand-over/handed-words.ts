import { ltrIsolate } from '../../lib/i18n/bidi';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import type {
  HandedItem,
  HandedKind,
} from '../../lib/staff/work-hand-over-api';

export const HANDED_WORD: Record<HandedKind, TranslationKey> = {
  customers: 'm16eLvCustomers',
  leads: 'm16eLvLeads',
  claims: 'm16eLvClaims',
  complaints: 'm16eLvComplaints',
  serviceRequests: 'm16eLvServiceRequests',
};

/** A record by its own number or name, and whose it is; a blocked customer is not named. */
export function useHandedName() {
  const { t } = useLanguage();
  return (item: Omit<HandedItem, 'id'>): string => {
    const customer = item.blocked ? t('m11sLvBlockedFile') : item.customerName;
    // A number in Latin letters keeps its own direction, and does not turn the Arabic name after it.
    const label =
      item.label !== null && /^[\x20-\x7e]+$/.test(item.label)
        ? ltrIsolate(item.label)
        : item.label;
    if (label && customer) {
      return t('m16eLvItemOf', { السجل: label, العميل: customer });
    }
    return label ?? customer ?? t('m16eLvNoLabel');
  };
}
