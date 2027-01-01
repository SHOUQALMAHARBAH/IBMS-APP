'use client';

import { nullableLegalDisplayName } from '../../lib/i18n/names';
import { useCallback, useEffect, useState } from 'react';
import { isPermissionRefused } from '../../lib/auth/api-client';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  confirmQuotationValidity,
  listQuotationValidity,
  VALIDITY_CONFIRMATION_METHODS,
  type QuotationValidity,
  type ValidityConfirmationMethod,
} from '../../lib/rfq/module-6-api';
import {
  Button,
  Field,
  Note,
  Select,
  SidePanel,
  TextArea,
  TextInput,
} from '../ui';
import { ActForm } from '../ui/ActForm';
import { DateField } from '../ui/DateField';
import {
  m6CardStyle,
  m6HeadingStyle,
  m6QuietStyle,
  m6StackStyle,
} from './module6.styles';

const METHOD_KEY: Record<ValidityConfirmationMethod, TranslationKey> = {
  PHONE: 'm6ConfirmMethodPhone',
  EMAIL: 'm6ConfirmMethodEmail',
  LETTER: 'm6ConfirmMethodLetter',
  IN_PERSON: 'm6ConfirmMethodInPerson',
};

function methodWord(method: string, t: (key: TranslationKey) => string) {
  return method in METHOD_KEY
    ? t(METHOD_KEY[method as ValidityConfirmationMethod])
    : method;
}

/**
 * 🔴 OWNER DECISION 218 RULING 5 — a quotation's validity, beside the customer's decision.
 *
 * The company's date when it gave one; otherwise the office's own number. After it ends,
 * accepting the quotation WARNS and asks for the company's confirmation — who, when, how.
 * ⛔ It never blocks: nothing on this card disables the decision form below it, and the
 * confirmation can be recorded before the decision, after it, or not at all.
 */
export function QuotationValiditySection({
  opportunityId,
  canConfirm,
}: {
  opportunityId: string;
  canConfirm: boolean;
}) {
  const { t, language } = useLanguage();
  const [rows, setRows] = useState<QuotationValidity[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [openFor, setOpenFor] = useState<QuotationValidity | null>(null);
  const [who, setWho] = useState('');
  const [when, setWhen] = useState('');
  const [how, setHow] = useState<ValidityConfirmationMethod | ''>('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await listQuotationValidity(opportunityId));
      setLoadError(null);
    } catch (err) {
      if (isPermissionRefused(err)) {
        setRows([]);
        return;
      }
      setLoadError(actionErrorText(err, t, 'm6ValidityLoadError'));
    }
  }, [opportunityId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  function nameOf(row: QuotationValidity): string {
    // ⛔ Never the id: a company with no name on the wire reads as an empty field.
    return (
      nullableLegalDisplayName(
        { legalName: row.insurerName, legalNameAr: row.insurerNameAr },
        language,
      ) || t('commonEmptyField')
    );
  }

  async function confirm() {
    if (openFor === null || how === '') return;
    setBusy(true);
    setError(null);
    try {
      await confirmQuotationValidity({
        quotationId: openFor.quotationId,
        confirmedByName: who.trim(),
        confirmedAt: when,
        method: how,
        note: note.trim() || undefined,
      });
      setOpenFor(null);
      setWho('');
      setWhen('');
      setHow('');
      setNote('');
      await load();
    } catch (err) {
      setError(actionErrorText(err, t, 'm6ConfirmError'));
    } finally {
      setBusy(false);
    }
  }

  if (loadError) return <p role="alert">{loadError}</p>;
  if (rows === null || rows.length === 0) return null;

  return (
    <section style={m6StackStyle} data-testid="quotation-validity">
      <h3 style={m6HeadingStyle}>{t('m6ValidityHeading')}</h3>
      {rows.map((row) => {
        const date = row.validUntil ? formatDate(row.validUntil, language) : '';
        return (
          <div
            key={row.quotationId}
            style={m6CardStyle}
            data-testid={`validity-${row.quotationId}`}
            data-validity-ended={row.ended ? 'true' : 'false'}
            data-validity-source={row.source}
          >
            <strong>{nameOf(row)}</strong>
            <p style={m6QuietStyle}>
              {row.source === 'NOT_STATED'
                ? t('m6ValidityNone')
                : t(
                    row.source === 'INSURER_DATE'
                      ? 'm6ValidityInsurer'
                      : 'm6ValidityOffice',
                    { التاريخ: date },
                  )}
            </p>
            {row.ended ? (
              <Note
                tone="warning"
                data-testid={`validity-warning-${row.quotationId}`}
              >
                {t('m6ValidityWarn', { التاريخ: date })}
              </Note>
            ) : null}
            {(row.confirmations ?? []).map((confirmation) => (
              <p
                key={confirmation.id}
                style={m6QuietStyle}
                data-testid={`validity-confirmed-${row.quotationId}`}
              >
                {t('m6ConfirmDone', {
                  الاسم: confirmation.confirmedByName,
                  التاريخ: formatDate(confirmation.confirmedAt, language),
                  الطريقة: methodWord(confirmation.method, t),
                })}
              </p>
            ))}
            {row.ended && canConfirm ? (
              <div>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setError(null);
                    setOpenFor(row);
                  }}
                  data-testid={`validity-confirm-open-${row.quotationId}`}
                >
                  {t('m6ConfirmOpen')}
                </Button>
              </div>
            ) : null}
          </div>
        );
      })}
      <SidePanel
        open={openFor !== null}
        heading={t('m6ConfirmHeading', {
          الشركة: openFor ? nameOf(openFor) : '',
        })}
        closeLabel={t('commonClose')}
        onClose={() => setOpenFor(null)}
        testId="validity-confirm-panel"
      >
        {/*
          🔴 WALK 2 ROW 14 — THE CONFIRMATION IS A FORM AND THE BUTTON WORKS.
          `disabled={who.trim().length < 2 || when === '' || how === ''}` was three field checks
          in one inert control. ⚠️ AND THE TWO IS KEPT AS A TWO: `minLength={2}` is what the
          browser now enforces on the name, so a test that fills one character still measures the
          floor rather than a non-empty check.
        */}
        <ActForm
          labels={{
            confirmedByName: t('m6ConfirmWho'),
            confirmedAt: t('m6ConfirmWhen'),
            method: t('m6ConfirmHow'),
          }}
          onValidSubmit={() => void confirm()}
          submitLabel={t('m6ConfirmOpen')}
          busy={busy}
          style={m6StackStyle}
          submitTestId="validity-confirm-save"
        >
          {error ? <p role="alert">{error}</p> : null}
          <Field label={t('m6ConfirmWho')} name="confirmedByName" required>
            {(props) => (
              <TextInput
                {...props}
                name="confirmedByName"
                required
                minLength={2}
                value={who}
                maxLength={200}
                onChange={(e) => setWho(e.target.value)}
                data-testid="validity-confirm-who"
              />
            )}
          </Field>
          <DateField
            label={t('m6ConfirmWhen')}
            name="confirmedAt"
            value={when}
            onChange={setWhen}
            notFuture
            required
            testId="validity-confirm-when"
          />
          <Field label={t('m6ConfirmHow')} name="method" required>
            {(props) => (
              <Select
                {...props}
                name="method"
                required
                value={how}
                onChange={(e) =>
                  setHow(e.target.value as ValidityConfirmationMethod | '')
                }
                data-testid="validity-confirm-how"
              >
                <option value="">{t('m6FormChoose')}</option>
                {VALIDITY_CONFIRMATION_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {t(METHOD_KEY[method])}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t('m6ConfirmNote')}>
            {(props) => (
              <TextArea
                {...props}
                value={note}
                rows={2}
                maxLength={1000}
                onChange={(e) => setNote(e.target.value)}
              />
            )}
          </Field>
        </ActForm>
      </SidePanel>
    </section>
  );
}
