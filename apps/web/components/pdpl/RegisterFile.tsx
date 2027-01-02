'use client';

import { apiFetchBlob } from '../../lib/auth/api-client';
import { useAuth } from '../../lib/auth/auth-context';
import { hasAnyPermission } from '../../lib/auth/permissions';
import type { TranslationKey } from '../../lib/i18n/translations';
import { useLanguage } from '../../lib/i18n/language-context';
import { ConfirmedDownloadButton } from '../auth/ConfirmedDownload';

type RegisterName =
  | 'processing'
  | 'data-inventory'
  | 'consents'
  | 'requests'
  | 'breaches'
  | 'vendors'
  | 'retention';

/** The registers of the office's workbook, their names, and who beside their owner may take each away. */
const REGISTERS: Record<
  RegisterName,
  { word: TranslationKey; keeper?: string }
> = {
  processing: { word: 'c1vRegister_processing' },
  'data-inventory': {
    word: 'c1vRegister_dataInventory',
    keeper: 'information-asset.manage',
  },
  consents: { word: 'c1vRegister_consents' },
  requests: { word: 'c1vRegister_requests' },
  breaches: {
    word: 'c1vRegister_breaches',
    keeper: 'incident.notify-regulator',
  },
  vendors: { word: 'c1vRegister_vendors', keeper: 'vendor.read' },
  retention: { word: 'c1vRegister_retention' },
};

export function RegisterFile({ name }: { name: RegisterName }) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const { word, keeper } = REGISTERS[name];
  if (!hasAnyPermission(user, ['ropa.manage', ...(keeper ? [keeper] : [])]))
    return null;
  return (
    <div>
      <ConfirmedDownloadButton
        label={t('c1vRegisterFile')}
        fileName={`${t(word)}.xlsx`}
        fetchFile={() => apiFetchBlob(`/privacy-registers/${name}`)}
        testId={`register-file-${name}`}
      />
    </div>
  );
}
