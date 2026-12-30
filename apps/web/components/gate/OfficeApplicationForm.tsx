'use client';

import { useState } from 'react';
import type { ApplicationToSend } from '../../lib/gate/gate-api';
import { useLanguage } from '../../lib/i18n/language-context';
import { m6PairStyle, m6QuietStyle } from '../module6/module6.styles';
import { Button, DateField, Field, Form, TextInput } from '../ui';

/** The formal application: the period the customer asked for, which the policy is compared with. */
export function OfficeApplicationForm({
  rfqInsurerId: id,
  busy,
  onSend,
}: {
  rfqInsurerId: string;
  busy: boolean;
  onSend: (application: ApplicationToSend) => void;
}) {
  const { t } = useLanguage();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [reference, setReference] = useState('');
  const names = {
    from: `gate-application-from-${id}`,
    to: `gate-application-to-${id}`,
    reference: `gate-application-reference-${id}`,
  };

  return (
    <Form
      labels={{
        [names.from]: t('m19OiApplicationFrom'),
        [names.to]: t('m19OiApplicationTo'),
        [names.reference]: t('m19OfApplicationReference'),
      }}
      onValidSubmit={() =>
        onSend({
          requestedStart: from,
          requestedEnd: to,
          applicationReference: reference.trim() || undefined,
        })
      }
      data-testid={`rfq-gate-application-form-${id}`}
    >
      <p style={m6QuietStyle}>{t('m19OfApplicationHint')}</p>
      <div style={m6PairStyle}>
        <DateField
          label={t('m19OiApplicationFrom')}
          name={names.from}
          testId={names.from}
          value={from}
          onChange={setFrom}
          required
        />
        <DateField
          label={t('m19OiApplicationTo')}
          name={names.to}
          testId={names.to}
          value={to}
          min={from || undefined}
          onChange={setTo}
          required
        />
      </div>
      <p style={m6QuietStyle}>{t('m19OiApplicationPeriodHint')}</p>
      <Field label={t('m19OfApplicationReference')} name={names.reference}>
        {(props) => (
          <TextInput
            {...props}
            name={names.reference}
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
        )}
      </Field>
      <Button type="submit" disabled={busy}>
        {t('m19OfApplicationSend')}
      </Button>
    </Form>
  );
}
