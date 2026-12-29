'use client';

import { useCallback, useEffect, useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { withWesternDigits } from '../ui/normalize-for-search';
import {
  extendRetention,
  listKeepingConsents,
  type KeepingConsent,
} from '../../lib/pdpl/retention-disposal-api';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Form,
  Select,
  SidePanel,
  SkeletonList,
} from '../ui';
import {
  cfHeadingStyle,
  cfLineStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import {
  NoteField,
  PanelSubmit,
  TextField,
  useAct,
} from '../employee/staff-form';

/*
 * MODULE 11 — «Longer keeping needs the customer's consent for a stated purpose and period.»
 *
 * Two places use the recorded agreement: the ordinary extension, for the records of one category that
 * belong to him, and the card below it, for his whole file.
 */

/** Which customer's agreement an extension stands on. Only those who own a record of the category. */
export function KeepingConsentChoice({
  recordCategory,
  value,
  onChange,
}: {
  recordCategory: string;
  value: KeepingConsent | null;
  onChange: (consent: KeepingConsent | null) => void;
}) {
  const { t, language } = useLanguage();
  const [rows, setRows] = useState<KeepingConsent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const all = await listKeepingConsents(recordCategory);
        setRows(all.filter((c) => c.recordIds.length > 0));
      } catch (err) {
        setError(actionErrorText(err, t, 'drKeepLoadError'));
      }
    })();
  }, [recordCategory, t]);

  if (error) return <ErrorState title={error} />;
  return (
    <div style={cfTightStackStyle}>
      <Field
        label={t('drKeepWhich')}
        name="consentRecordId"
        hint={rows?.length === 0 ? t('drKeepWhichNone') : undefined}
        required
      >
        {(props) => (
          <Select
            {...props}
            name="consentRecordId"
            required
            value={value?.id ?? ''}
            onChange={(e) =>
              onChange(rows?.find((c) => c.id === e.target.value) ?? null)
            }
            data-testid="retention-extend-consent"
          >
            <option value="">{t('drKeepWhichChoose')}</option>
            {(rows ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {`${c.customerName} · ${t('drConsUntilLine', {
                  التاريخ: formatDate(c.validUntil, language),
                })}`}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {value ? (
        <p style={cfQuietStyle} dir="auto">
          {value.statedPurpose}
        </p>
      ) : null}
      <p style={cfQuietStyle} data-testid="retention-consent-why">
        {t('rdNoticeConsentWhy')}
      </p>
    </div>
  );
}

/** Every customer who agreed, and the one act that keeps his whole file longer. */
export function KeepingConsentsCard() {
  const { t, language } = useLanguage();
  const [rows, setRows] = useState<KeepingConsent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asked, setAsked] = useState<KeepingConsent | null>(null);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await listKeepingConsents());
      setError(null);
    } catch (err) {
      setError(actionErrorText(err, t, 'drKeepLoadError'));
    }
  }, [t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  return (
    <Card data-testid="keeping-consents">
      <div style={cfStackStyle}>
        <h2 style={cfHeadingStyle}>{t('drKeepHeading')}</h2>
        <p style={cfLineStyle}>{t('drKeepIntro')}</p>
        {saved ? (
          <p role="status" data-testid="keeping-consents-saved">
            {t('drKeepSaved')}
          </p>
        ) : null}
        {error ? (
          <ErrorState title={error} data-testid="keeping-consents-error" />
        ) : rows === null ? (
          <SkeletonList rows={2} label={t('commonLoading')} />
        ) : rows.length === 0 ? (
          <EmptyState
            title={t('drKeepNone')}
            description={t('drKeepNoneNext')}
            data-testid="keeping-consents-none"
          />
        ) : (
          <ul style={cfListStyle}>
            {rows.map((c) => (
              <li key={c.id} style={cfListRowStyle} data-keeping-consent={c.id}>
                <span style={cfTightStackStyle}>
                  <bdi>{c.customerName}</bdi>
                  <span style={cfQuietStyle} dir="auto">
                    {c.statedPurpose}
                  </span>
                  <span style={cfQuietStyle}>
                    {`${t('drKeepColUntil')} ${formatDate(c.validUntil, language)}`}
                  </span>
                </span>
                {c.fileKeptLonger ? (
                  <Badge tone="success">{t('drKeepAlready')}</Badge>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setSaved(false);
                      setAsked(c);
                    }}
                    data-testid={`keep-longer-${c.id}`}
                  >
                    {t('drKeepButton')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {asked ? (
        <KeepFilePanel
          key={asked.id}
          consent={asked}
          onClose={() => setAsked(null)}
          onSaved={async () => {
            setAsked(null);
            setSaved(true);
            await load();
          }}
        />
      ) : null}
    </Card>
  );
}

function KeepFilePanel({
  consent,
  onClose,
  onSaved,
}: {
  consent: KeepingConsent;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const act = useAct('drKeepError');
  const [months, setMonths] = useState('');
  const [note, setNote] = useState('');

  return (
    <SidePanel
      open
      heading={t('drKeepButton')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={act.error}
      testId="keep-longer-panel"
    >
      <Form
        labels={{ months: t('drKeepMonths'), note: t('drKeepNote') }}
        onValidSubmit={() =>
          void act.run(async () => {
            await extendRetention({
              recordCategory: 'CustomerFile',
              recordIds: [consent.customerId],
              basis: 'CUSTOMER_EXPLICIT_CONSENT',
              consentRecordId: consent.id,
              months: months.trim() ? Number(months) : undefined,
              note: note.trim(),
            });
            await onSaved();
          })
        }
        style={cfStackStyle}
        data-testid="keep-longer-form"
      >
        <p>
          <bdi>{consent.customerName}</bdi>
          {' — '}
          {`${t('drKeepColUntil')} ${formatDate(consent.validUntil, language)}`}
        </p>
        <p style={cfQuietStyle}>{t('rdNoticeConsentWhy')}</p>
        <TextField
          label={t('drKeepMonths')}
          hint={t('drKeepMonthsHint')}
          name="months"
          maxLength={3}
          value={months}
          onChange={(v) => setMonths(withWesternDigits(v).replace(/\D/g, ''))}
          testId="keep-longer-months"
          dir="ltr"
        />
        <NoteField
          label={t('drKeepNote')}
          name="note"
          required
          minLength={10}
          value={note}
          onChange={setNote}
          testId="keep-longer-note"
        />
        <PanelSubmit
          label={t('drKeepButton')}
          busy={act.busy}
          testId="keep-longer-save"
        />
      </Form>
    </SidePanel>
  );
}
