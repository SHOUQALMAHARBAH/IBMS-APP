'use client';

import { useState } from 'react';
import {
  acceptRisk,
  withdrawRiskAcceptance,
  type RiskRegisterItem,
} from '../../lib/compliance-risk/risk-register-api';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { formatWholeDay } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfHeadingStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { NoteField, PanelSubmit } from '../employee/staff-form';
import { Badge, Button, DateField, Form } from '../ui';

// CLOSING STAGE 1 — PRIV-SOP-02 exception 2: a risk the office lives with until a day, with its plan.

export function RiskStanding({ risk }: { risk: RiskRegisterItem }) {
  const { t, language } = useLanguage();
  const word = t(ENUM_LABEL.TransactionMonitoringStatus[risk.status]);
  if (risk.status === 'closed' || risk.acceptedUntil === null) return word;
  const on = { التاريخ: formatWholeDay(risk.acceptedUntil, language) };
  return (
    <span style={cfTightStackStyle} data-testid={`risk-standing-${risk.id}`}>
      <span>
        {risk.acceptance === 'ENDED' ? (
          <Badge tone="warning">{t('c1pRiskEnded', on)}</Badge>
        ) : (
          t('c1pRiskStands', on)
        )}
      </span>
      <span style={cfQuietStyle} dir="auto">
        {t('c1pRiskBy', {
          الاسم: risk.acceptedByName ?? t('commonNameNotResolved'),
          السبب: risk.acceptedReason ?? '',
        })}
      </span>
    </span>
  );
}

export function RiskAcceptanceForm({
  risk,
  busy,
  run,
}: {
  risk: RiskRegisterItem;
  busy: boolean;
  /** The screen's own act: it reads the register again and closes the panel. */
  run: (act: () => Promise<unknown>) => void;
}) {
  const { t } = useLanguage();
  const [until, setUntil] = useState('');
  const [reason, setReason] = useState('');
  const [plan, setPlan] = useState('');
  return (
    <section style={cfStackStyle}>
      <h3 style={cfHeadingStyle}>{t('c1pRiskAccept')}</h3>
      <p style={cfQuietStyle}>{t('c1pRiskAcceptHint')}</p>
      <Form
        labels={{
          acceptedUntil: t('c1pRiskUntil'),
          reason: t('c1pRiskWhy'),
          mitigationAction: t('opMitigationActionLabel'),
        }}
        onValidSubmit={() =>
          run(() =>
            acceptRisk(risk.id, {
              acceptedUntil: until,
              reason: reason.trim(),
              mitigationAction: plan.trim() || undefined,
            }),
          )
        }
        style={cfStackStyle}
        data-testid="risk-accept-form"
      >
        <DateField
          label={t('c1pRiskUntil')}
          name="acceptedUntil"
          value={until}
          onChange={setUntil}
          required
          testId="risk-accept-until"
        />
        <NoteField
          label={t('c1pRiskWhy')}
          name="reason"
          required
          minLength={10}
          value={reason}
          onChange={setReason}
          testId="risk-accept-why"
        />
        {risk.mitigationAction === null ? (
          <NoteField
            label={t('opMitigationActionLabel')}
            name="mitigationAction"
            required
            value={plan}
            onChange={setPlan}
            testId="risk-accept-plan"
          />
        ) : null}
        <PanelSubmit
          label={t('c1pRiskSave')}
          busy={busy}
          testId="risk-accept-save"
        />
      </Form>
      {risk.acceptedUntil ? (
        <div style={cfRowStyle}>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => run(() => withdrawRiskAcceptance(risk.id))}
            data-testid="risk-accept-withdraw"
          >
            {t('c1pRiskBack')}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
