'use client';

import { useState } from 'react';

import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import {
  recordNoBeneficialOwnerReason,
  type Customer,
} from '../../lib/customer/customer-api';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { Button, Field, Form, Note, SidePanel, TextArea } from '../ui';
import { cardIntroStyle, fileActionRowStyle } from './customer.styles';

/**
 * MODULE 12 leftovers (owner decision 234, question 2) — A COMPANY WITH NO REGISTERED OWNER.
 *
 * Its «اعرف عميلك» file is not approved until an owner is recorded, or somebody writes why there
 * is none. This is where that reason is written and read: in the owners card, the place the
 * owners themselves are listed. It is drawn only while the company HAS no owner — once one is
 * recorded the question is answered by the owner.
 *
 * The api keeps who wrote the reason and when; the card says both.
 */

const REASON_MIN_LENGTH = 10;
const formStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.9rem',
} as const;
const lineStyle = { margin: 0, fontWeight: 600 } as const;

export function NoBeneficialOwnerReason({
  customer,
  onSaved,
}: {
  customer: Customer;
  onSaved: () => void | Promise<void>;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onRecord = customer.noBeneficialOwner ?? null;
  const canWrite = hasPermission(user, 'ubo.record');

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await recordNoBeneficialOwnerReason(customer.id, reason.trim());
      setOpen(false);
      await onSaved();
    } catch (err) {
      setError(actionErrorText(err, t, 'm12lNoOwnerReasonSaveError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-testid="no-owner-reason">
      {onRecord ? (
        <>
          <p data-no-owner-reason-on-record="">
            {t('m12lNoOwnerReasonOnRecord', { السبب: onRecord.reason })}
          </p>
          {onRecord.recordedAt ? (
            <p style={cardIntroStyle} data-no-owner-reason-by="">
              {onRecord.recordedBy
                ? t('m12lNoOwnerReasonBy', {
                    الاسم: onRecord.recordedBy,
                    التاريخ: formatDate(onRecord.recordedAt, language),
                  })
                : t('m12lNoOwnerReasonByNoName', {
                    التاريخ: formatDate(onRecord.recordedAt, language),
                  })}
            </p>
          ) : null}
        </>
      ) : (
        <Note tone="warning" data-no-owner-needed="">
          {t('m12lNoOwnerNeeded')}
        </Note>
      )}
      {canWrite ? (
        <div style={fileActionRowStyle}>
          <Button
            size="sm"
            variant="secondary"
            data-testid="no-owner-reason-open"
            onClick={() => {
              setReason(onRecord?.reason ?? '');
              setError(null);
              setOpen(true);
            }}
          >
            {t('m12lNoOwnerReasonButton')}
          </Button>
        </div>
      ) : null}
      <SidePanel
        open={open}
        heading={t('m12lNoOwnerReasonLabel')}
        closeLabel={t('commonClose')}
        onClose={() => setOpen(false)}
        testId="no-owner-reason-panel"
        error={error}
      >
        {open ? (
          <Form
            labels={{ reason: t('m12lNoOwnerReasonLabel') }}
            style={formStyle}
            onValidSubmit={() => void save()}
          >
            <p style={lineStyle}>
              <bdi>{customer.legalName}</bdi>
            </p>
            <Field
              label={t('m12lNoOwnerReasonLabel')}
              name="reason"
              hint={t('m12lOpWarnReasonHint')}
              required
            >
              {(props) => (
                <TextArea
                  {...props}
                  name="reason"
                  dir="auto"
                  rows={4}
                  required
                  minLength={REASON_MIN_LENGTH}
                  maxLength={2000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  data-testid="no-owner-reason-box"
                />
              )}
            </Field>
            <div>
              <Button
                type="submit"
                variant="primary"
                loading={busy}
                data-testid="no-owner-reason-save"
              >
                {t('commonSave')}
              </Button>
            </div>
          </Form>
        ) : null}
      </SidePanel>
    </div>
  );
}
