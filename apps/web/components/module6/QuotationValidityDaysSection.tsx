'use client';

import { useEffect, useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import { getOfficeSettings } from '../../lib/admin/office-settings-api';
import { setQuotationValidityDays } from '../../lib/rfq/module-6-api';
import { Button, Card, Field, TextInput } from '../ui';

/**
 * 🔴 OWNER DECISION 218 RULING 5 — «the office's own number», used when a company gives no end
 * date for its quotation. It has NO default: an office that has not set one has no period, and
 * such a quotation then reads «لم تُذكر مدة صلاحية» rather than ending on a figure nobody chose.
 */
export function QuotationValidityDaysSection({
  canDeclare,
}: {
  canDeclare: boolean;
}) {
  const { t } = useLanguage();
  const [days, setDays] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!canDeclare) return;
    void (async () => {
      try {
        const view = await getOfficeSettings();
        const current = view.quotationValidityDays ?? null;
        setDays(current === null ? '' : String(current));
      } catch (err) {
        setError(actionErrorText(err, t, 'commonTryAgain'));
      } finally {
        setLoaded(true);
      }
    })();
  }, [canDeclare, t]);

  if (!canDeclare || !loaded) return null;

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const trimmed = days.trim();
      const view = await setQuotationValidityDays(
        trimmed === '' ? null : Number(trimmed),
      );
      const current = view.quotationValidityDays ?? null;
      setDays(current === null ? '' : String(current));
      setSaved(true);
    } catch (err) {
      setError(actionErrorText(err, t, 'm6OvdError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t('m6OvdLabel')} data-testid="quotation-validity-days">
      <Field label={t('m6OvdLabel')} hint={t('m6OvdHint')}>
        {(props) => (
          <TextInput
            {...props}
            type="number"
            inputMode="numeric"
            min={1}
            max={365}
            value={days}
            onChange={(e) => setDays(e.target.value)}
            data-testid="quotation-validity-days-input"
          />
        )}
      </Field>
      <Button
        variant="primary"
        loading={busy}
        onClick={() => void save()}
        data-testid="quotation-validity-days-save"
      >
        {t('commonSave')}
      </Button>
      {saved ? (
        <p role="status" data-testid="quotation-validity-days-saved">
          {t('m6OvdSaved')}
        </p>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
    </Card>
  );
}
