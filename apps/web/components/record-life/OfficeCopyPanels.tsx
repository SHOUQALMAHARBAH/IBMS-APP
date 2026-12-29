'use client';

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { withWesternDigits } from '../ui/normalize-for-search';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  requestOfficeCopy,
  saveOfficeCopySettings,
  type OfficeCopies,
  type OfficeCopyArea,
  type OfficeCopyFormat,
  type OfficeCopySettings,
} from '../../lib/record-life/office-copy-api';
import { Form, SidePanel } from '../ui';
import { cfStackStyle } from '../claim/claim-follow.styles';
import {
  ChoiceField,
  NoteField,
  PanelSubmit,
  TextField,
  useAct,
} from '../employee/staff-form';

export const FORMAT_WORD = {
  EXCEL: 'drOcFormatExcel',
  CSV: 'drOcFormatCsv',
} satisfies Record<OfficeCopyFormat, TranslationKey>;

/** The same names the copy's own contents page gives them. */
export const AREA_WORD = {
  OFFICE: 'drAreaOffice',
  STAFF: 'drAreaStaff',
  LICENCES: 'drAreaLicences',
  CUSTOMERS: 'drAreaCustomers',
  LEADS: 'drAreaLeads',
  KYC: 'drAreaKyc',
  NEEDS: 'drAreaNeeds',
  INSURERS: 'drAreaInsurers',
  QUOTES: 'drAreaQuotes',
  POLICIES: 'drAreaPolicies',
  CLAIMS: 'drAreaClaims',
  MONEY: 'drAreaMoney',
  COMPLAINTS: 'drAreaComplaints',
  MANDATES: 'drAreaMandates',
  PRIVACY: 'drAreaPrivacy',
  RETENTION: 'drAreaRetention',
  COMPLIANCE: 'drAreaCompliance',
  HISTORY: 'drAreaHistory',
} satisfies Record<OfficeCopyArea, TranslationKey>;

const REASON_MIN = 10;

export function NewCopyPanel({
  onClose,
  onStarted,
}: {
  onClose: () => void;
  onStarted: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const act = useAct('drOcActError');
  const [reason, setReason] = useState('');
  return (
    <SidePanel
      open
      heading={t('drOcNew')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={act.error}
      testId="office-copy-new-panel"
    >
      <Form
        labels={{ reason: t('drOcReason') }}
        onValidSubmit={() =>
          void act.run(async () => {
            await requestOfficeCopy(reason.trim());
            await onStarted();
          })
        }
        style={cfStackStyle}
        data-testid="office-copy-new-form"
      >
        <NoteField
          label={t('drOcReason')}
          hint={t('drOcReasonHint')}
          name="reason"
          required
          minLength={REASON_MIN}
          value={reason}
          onChange={setReason}
          testId="office-copy-reason"
        />
        <p>{t('drOcRecorded')}</p>
        <PanelSubmit
          label={t('drOcStart')}
          busy={act.busy}
          testId="office-copy-start"
        />
      </Form>
    </SidePanel>
  );
}

export function CopySettingsPanel({
  settings,
  onClose,
  onSaved,
}: {
  settings: OfficeCopySettings;
  onClose: () => void;
  onSaved: (next: OfficeCopies) => void;
}) {
  const { t } = useLanguage();
  const act = useAct('drOcActError');
  const [format, setFormat] = useState<OfficeCopyFormat | ''>(settings.format);
  const [days, setDays] = useState(String(settings.availableDays));
  return (
    <SidePanel
      open
      heading={t('drOcSettingsHeading')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={act.error}
      testId="office-copy-settings-panel"
    >
      <Form
        labels={{ format: t('drOcFormat'), days: t('drOcDays') }}
        onValidSubmit={() =>
          void act.run(async () => {
            if (format === '') return;
            onSaved(
              await saveOfficeCopySettings({
                format,
                availableDays: Number(days),
              }),
            );
          })
        }
        style={cfStackStyle}
        data-testid="office-copy-settings-form"
      >
        <ChoiceField
          label={t('drOcFormat')}
          name="format"
          required
          value={format}
          onChange={setFormat}
          emptyLabel={t('drOcFormat')}
          options={(['EXCEL', 'CSV'] as const).map((value) => ({
            value,
            label: t(FORMAT_WORD[value]),
          }))}
          testId="office-copy-format"
        />
        <TextField
          label={t('drOcDays')}
          hint={t('drOcDaysHint')}
          name="days"
          required
          maxLength={3}
          value={days}
          onChange={(v) => setDays(withWesternDigits(v).replace(/\D/g, ''))}
          testId="office-copy-days"
          dir="ltr"
        />
        <PanelSubmit
          label={t('drOcSettingsSave')}
          busy={act.busy}
          testId="office-copy-settings-save"
        />
      </Form>
    </SidePanel>
  );
}
