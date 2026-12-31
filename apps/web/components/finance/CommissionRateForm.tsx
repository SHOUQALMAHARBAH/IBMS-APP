'use client';

/**
 * OPENING A COMMISSION-RATE WINDOW — `/commission`'s create form, lifted into the list's side
 * panel when the screen moved onto `ListPage` in message 70 §5.
 *
 * ⛔ THE STATE STAYS IN THE PAGE, which clears the five fields on success and owns the two
 * reference lists this form offers.
 */

import { Button } from '../ui/Button';
import { Field, Hint, Select, TextInput } from '../ui/Field';
import { Form } from '../ui/Form';
import { Note } from '../ui/Panels';
import { useLanguage } from '../../lib/i18n/language-context';
import { insurerDisplayName } from '../../lib/i18n/names';
import type { InsuranceLine } from '../../lib/insurer/insurance-line-api';
import { cfFormStyle } from '../claim/claim-follow.styles';
import { DateInput } from '../../components/ui';

/** Only what this form offers from an insurer row: its id and its name in both languages. */
export interface InsurerOption {
  id: string;
  name: string;
  nameAr?: string | null;
}

export function CommissionRateForm({
  insurers,
  lines,
  insurerId,
  onInsurerId,
  insuranceLine,
  onInsuranceLine,
  inForce,
  ratePercent,
  onRatePercent,
  vatRatePercent,
  onVatRatePercent,
  effectiveFrom,
  onEffectiveFrom,
  busy,
  onSubmit,
}: {
  insurers: readonly InsurerOption[];
  lines: readonly InsuranceLine[];
  insurerId: string;
  onInsurerId: (value: string) => void;
  insuranceLine: string;
  onInsuranceLine: (value: string) => void;
  /** The rate this one follows, once the insurer and the line are chosen. */
  inForce: string | null;
  ratePercent: string;
  onRatePercent: (value: string) => void;
  vatRatePercent: string;
  onVatRatePercent: (value: string) => void;
  effectiveFrom: string;
  onEffectiveFrom: (value: string) => void;
  busy: boolean;
  onSubmit: () => void;
}) {
  const { t, language } = useLanguage();
  return (
    <Form
      labels={{
        insurerId: t('crateInsurerLabel'),
        insuranceLine: t('crateLineLabel'),
        ratePercent: t('crateRateAria'),
        vatRatePercent: t('crateVatAria'),
        effectiveFrom: t('crateEffectiveFromLabel'),
      }}
      onValidSubmit={onSubmit}
      data-testid="commission-rate-form"
      style={cfFormStyle}
    >
      <Field label={t('crateInsurerLabel')} name="insurerId">
        {(fieldProps) => (
          <Select
            {...fieldProps}
            name="insurerId"
            value={insurerId}
            onChange={(e) => onInsurerId(e.target.value)}
            required
          >
            <option value="">{t('crateSelectInsurer')}</option>
            {insurers.map((i) => (
              <option key={i.id} value={i.id}>
                {insurerDisplayName(i, language)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t('crateLineLabel')} name="insuranceLine">
        {(fieldProps) => (
          /*
            A PICKER, not free text. This was an `<input>` with a placeholder showing a line
            name — and the Arabic placeholder was worded differently from the seeded Arabic name,
            so following it produced a rate on a line nothing could match. The server now resolves
            the line and refuses an unknown one, which would have turned that trap into a 422 for
            anyone who typed. Choosing a CODE removes the guess entirely and is
            language-independent: the label follows the reader, the value does not.
          */
          <Select
            {...fieldProps}
            name="insuranceLine"
            value={insuranceLine}
            onChange={(e) => onInsuranceLine(e.target.value)}
            required
          >
            <option value="">{t('crateLineChoose')}</option>
            {lines.map((l) => (
              <option key={l.id} value={l.code ?? ''}>
                {language === 'AR' ? l.nameAr : l.nameEn}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {inForce ? (
        <Note tone="info" data-testid="commission-rate-in-force">
          <strong>{t('m9cRateBefore')}</strong>: {inForce} {t('m9cRateKeeps')}
        </Note>
      ) : null}
      <Field label={t('crateRateAria')} name="ratePercent">
        {(fieldProps) => (
          <TextInput
            {...fieldProps}
            name="ratePercent"
            value={ratePercent}
            onChange={(e) => onRatePercent(e.target.value)}
            /* ⛔ NO NUMERIC PLACEHOLDER — walk pattern ن٥. Grey text in the box reads as the VALUE, not as a hint: the coordinator read Â«193712.000Â» as a filled figure and compared an issued policy against it. `check:numeric-placeholders` holds this at zero. */
            inputMode="decimal"
            required
          />
        )}
      </Field>
      <Field label={t('crateVatAria')} name="vatRatePercent">
        {(fieldProps) => (
          <TextInput
            {...fieldProps}
            name="vatRatePercent"
            value={vatRatePercent}
            onChange={(e) => onVatRatePercent(e.target.value)}
            /* ⛔ NO NUMERIC PLACEHOLDER — walk pattern ن٥. Grey text in the box reads as the VALUE, not as a hint: the coordinator read Â«193712.000Â» as a filled figure and compared an issued policy against it. `check:numeric-placeholders` holds this at zero. */
            inputMode="decimal"
          />
        )}
      </Field>
      {/*
       * 🔴 AND THE INPUT CARRIES NO `id` OF ITS OWN, which it did until message 70 §5 — and that
       * `id` ORPHANED THE LABEL. `Field` generates the id, puts it on its `<label htmlFor>` and
       * hands it to the control; an explicit one written after the `{...fieldProps}` spread wins,
       * so the label pointed at an id nothing carried. ⛔ And it was never needed: the
       * `aria-describedby` points at the HINT's id, not at the input's own.
       *
       * ⚠️ THE HINT AND THE DATE ECHO BOTH STAY, and `Field` is what made the pair expressible
       * without a hand-built `<div>` stack: the hint says what an empty date means (the window
       * opens today), and the echo reads the chosen day back in the reader's own shape.
       */}
      <Field label={t('crateEffectiveFromLabel')} name="effectiveFrom">
        {(fieldProps) => (
          <>
            <DateInput
              {...fieldProps}
              name="effectiveFrom"
              aria-describedby="crate-effective-from-hint"
              value={effectiveFrom}
              onChange={(e) => onEffectiveFrom(e.target.value)}
            />
            <Hint id="crate-effective-from-hint">
              {t('crateEffectiveFromHint')}
            </Hint>
          </>
        )}
      </Field>
      <div data-act-submit="">
        <Button type="submit" variant="primary" loading={busy}>
          {busy ? t('crateSavingButton') : t('crateOpenWindowButton')}
        </Button>
      </div>
    </Form>
  );
}
