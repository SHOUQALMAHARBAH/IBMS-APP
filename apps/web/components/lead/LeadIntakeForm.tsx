'use client';

import { useState, type FormEvent } from 'react';
import {
  createLead,
  LEAD_SOURCES,
  type Lead,
  type LeadSource,
} from '../../lib/lead/lead-api';
import { useAuth } from '../../lib/auth/auth-context';
import { errorStyle, inputStyle, labelStyle, successStyle } from '../auth/auth-form.styles';
import { checkboxRowStyle, fieldStyle, sectionStyle } from './lead.styles';
import { PrivacyNoticeDisplay } from '../pdpl/PrivacyNoticeDisplay';
import { useLanguage } from '../../lib/i18n/language-context';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import { FieldError, RequiredMark } from '../ui/Field';
import { PhoneInput } from '../ui/PhoneInput';
import { Button, FormCell, FormGrid } from '../ui';
import type { TranslationKey } from '../../lib/i18n/translations';
import { hasPermission } from '../../lib/auth/permissions';
import { Form } from '../../components/ui';
import { Select } from '../ui/Select';

const SOURCE_LABEL_KEY: Record<LeadSource, TranslationKey> = {
  referral: 'leadSourceReferral',
  website: 'leadSourceWebsite',
  social_media: 'leadSourceSocialMedia',
  campaign: 'leadSourceCampaign',
  tender: 'leadSourceTender',
  bank_partner: 'leadSourceBankPartner',
  strategic_partner: 'leadSourceStrategicPartner',
  ex_customer: 'leadSourceExCustomer',
  renewal: 'leadSourceRenewal',
};

interface LeadIntakeFormProps {
  onLeadCreated: (lead: Lead) => void;
  /**
   * Rendered INSIDE owner decision 166's side panel, which supplies its own heading.
   *
   * ⚠️ A FLAG RATHER THAN A SECOND FORM. This form carries four things nothing else does — the
   * privacy notice (Part D §5.1 touchpoint #1), decision 172's per-field sentences, decision 176's
   * line above two or more wrong fields, and the consent-text-version field the standing rule says
   * is not touched until module 11. A panel-shaped copy would lose all four and would drift from
   * this one the first time a rule changed.
   *
   * ⛔ It suppresses the outer `<section>` and the `<h2>` ONLY. Every control, every id and every
   * error hook is identical, which is what keeps `leads.spec.ts`'s decision-172 and -176 tests
   * meaningful after the move.
   */
  embedded?: boolean;
}

export function LeadIntakeForm({ onLeadCreated, embedded = false }: LeadIntakeFormProps) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [fullName, setFullName] = useState('');
  const [source, setSource] = useState<LeadSource>('referral');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  // Marketing consent is unticked by default and captured distinctly from
  // KYC consent (Part 6.3) — never pre-check this box.
  const [marketingConsentGranted, setMarketingConsentGranted] = useState(false);
  // Part D §5.1 — which approved privacy-notice wording was shown at
  // intake (`PRIV-FRM-04/05`). Pre-filled with the current default so this
  // checkbox stays low-friction for the common case, but stays editable —
  // the same free-text-with-a-default shape every other touchpoint's
  // consent-text-version field uses.
  const [consentTextVersion, setConsentTextVersion] = useState('privacy-notice-v1.2');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  /*
   * OWNER DECISION 172 — her sentences, UNDER the field that is wrong. And 176 ruling 2 — the line
   * above the form when two or more are.
   *
   * ⛔ «{الخانة}» IS THIS FORM'S OWN WORD for each field: every value is the key printed over that
   * input, and ⛔ never the DTO property humanised.
   *
   * ⛔ AND `consentTextVersion` IS DELIBERATELY ABSENT. The standing instruction is that the
   * consent-text-version field and the consent card are not touched until module 11 — decision 163
   * ruling 2 was amended to «تضل زي ما هي» the morning it was written, and decision 154 stands. A
   * refusal naming it therefore falls to a sentence that names no field, which is the honest answer
   * for a control nobody has ruled on. ⚠️ REPORTED rather than quietly wired.
   *
   * ⛔ And `marketingConsentGranted` is absent for a different reason: it is a checkbox, so the only
   * refusal it can draw is `isBoolean` — which `field-error.ts` declares a programming fault with a
   * written reason, because a checkbox sends a boolean or nothing.
   */
  const errors = useFieldErrors({
    fullName: t('leadsFullNameLabel'),
    source: t('leadsSourceLabel'),
    /*
     * ⚠️ AND THIS LABEL CARRIES A PARENTHETICAL, WHICH TRAVELS INTO HER SENTENCE. «رقم الهاتف
     * (اختياري)» renders #17 as «صيغة رقم الهاتف (اختياري) غير صحيحة.» — grammatical, and it reads
     * oddly, because the sentence is about the FORMAT and the parenthetical is about whether the
     * box had to be filled at all.
     *
     * ⛔ IT IS PASSED AS WRITTEN AND NOT TRIMMED. Her ruling is that «{الخانة}» is «that field's own
     * Arabic label on that screen», and stripping a span out of a shipped label to make a sentence
     * read better is composing — decision 125. The same shape message 59 reported for
     * `complaintsClaimIdLabel`. ⚠️ REPORTED: the fix is either her word for the field or a ruling
     * that a parenthetical is dropped, and both are hers.
     */
    contactPhone: t('leadsPhoneLabel'),
    contactEmail: t('leadsEmailLabel'),
  });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    errors.clear();
    setIsSubmitting(true);
    try {
      const lead = await createLead({
        fullName,
        source,
        contactPhone: contactPhone || undefined,
        contactEmail: contactEmail || undefined,
        marketingConsentGranted,
        consentTextVersion,
      });
      setMessage(t('leadsAddedMessage', { name: lead.fullName }));
      setFullName('');
      setSource('referral');
      setContactPhone('');
      setContactEmail('');
      setMarketingConsentGranted(false);
      setConsentTextVersion('privacy-notice-v1.2');
      onLeadCreated(lead);
    } catch (err) {
      /*
       * OWNER DECISION 172. This read `err instanceof ApiError ? err.message : t('leadsCreateError')`,
       * so a mistyped telephone printed `contactPhone must match /^[+0-9()\s-]{7,20}$/` on an
       * Arabic screen — a regular expression, at a broker. ⛔ The banner is not set here: `capture`
       * chooses between her line, a business refusal and nothing, from the fields it found.
       */
      errors.capture(err, 'leadsCreateError');
    } finally {
      setIsSubmitting(false);
    }
  }

  const body = (
    <>
      <PrivacyNoticeDisplay
        touchpoint="lead_capture"
        canRead={hasPermission(user, 'privacy-notice.read')}
      />
      <Form
        labels={{ 'lead-full-name': t('leadsFullNameLabel'), 'lead-consent-text-version': t('leadsConsentTextVersionLabel') }}
        onValidSubmit={(e) => void handleSubmit(e)}>
        {/*
          OWNER MESSAGE 66 §9 — the create form sits on the design system's twelve-column grid
          rather than on this component's own two-column flex rows. `FormCell span={6}` is the
          same two-up layout the rows gave, expressed once in the primitive set so every form in
          the product lands on the same lines (`FormGrid`'s own header: boxes look composed
          because their padding is the same number).
        */}
        <FormGrid>
          <FormCell span={6}>
            <label htmlFor="lead-full-name" style={labelStyle}>
              {t('leadsFullNameLabel')}
              <RequiredMark />
            </label>
            <input
              {...errors.fieldProps('fullName', 'lead-full-name-error')}
              id="lead-full-name"
              name="lead-full-name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              style={inputStyle}
              dir="auto"
              placeholder={t('leadsFullNamePlaceholder')}
            />
            {errors.fieldError('fullName') ? (
              <FieldError id="lead-full-name-error">{errors.fieldError('fullName')}</FieldError>
            ) : null}
          </FormCell>
          <FormCell span={6}>
            <label htmlFor="lead-source" style={labelStyle}>
              {t('leadsSourceLabel')}
            </label>
            <Select
              {...errors.fieldProps('source', 'lead-source-error')}
              id="lead-source"
              value={source}
              onChange={(e) => setSource(e.target.value as LeadSource)}
              style={inputStyle}
            >
              {LEAD_SOURCES.map((s) => (
                <option key={s} value={s}>
                  {t(SOURCE_LABEL_KEY[s])}
                </option>
              ))}
            </Select>
            {errors.fieldError('source') ? (
              <FieldError id="lead-source-error">{errors.fieldError('source')}</FieldError>
            ) : null}
          </FormCell>
          <FormCell span={6}>
            <label htmlFor="lead-phone" style={labelStyle}>
              {t('leadsPhoneLabel')}
            </label>
            <PhoneInput
              {...errors.fieldProps('contactPhone', 'lead-phone-error')}
              id="lead-phone"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              style={inputStyle}
            />
            {errors.fieldError('contactPhone') ? (
              <FieldError id="lead-phone-error">{errors.fieldError('contactPhone')}</FieldError>
            ) : null}
          </FormCell>
          <FormCell span={6}>
            <label htmlFor="lead-email" style={labelStyle}>
              {t('leadsEmailLabel')}
            </label>
            <input
              {...errors.fieldProps('contactEmail', 'lead-email-error')}
              id="lead-email"
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              style={inputStyle}
            />
            {errors.fieldError('contactEmail') ? (
              <FieldError id="lead-email-error">{errors.fieldError('contactEmail')}</FieldError>
            ) : null}
          </FormCell>
        </FormGrid>
        <div style={checkboxRowStyle}>
          <input
            id="lead-marketing-consent"
            type="checkbox"
            checked={marketingConsentGranted}
            onChange={(e) => setMarketingConsentGranted(e.target.checked)}
          />
          <label htmlFor="lead-marketing-consent">{t('leadsMarketingConsentLabel')}</label>
        </div>
        <div style={fieldStyle}>
          <label htmlFor="lead-consent-text-version" style={labelStyle}>
            {t('leadsConsentTextVersionLabel')}
            <RequiredMark />
          </label>
          <input
            id="lead-consent-text-version"
            name="lead-consent-text-version"
            required
            value={consentTextVersion}
            onChange={(e) => setConsentTextVersion(e.target.value)}
            style={inputStyle}
            placeholder={t('consTextVersionPlaceholder')}
          />
        </div>
        {/* ⛔ `Button`, not a raw `<button style={buttonStyle}>` — owner message 66's standing rule
            that every action on a touched screen is the primitive. */}
        <Button type="submit" variant="primary" disabled={isSubmitting}>
          {isSubmitting ? t('leadsAddingButton') : t('leadsAddButton')}
        </Button>
        {message ? <p style={successStyle}>{message}</p> : null}
        {/*
          OWNER DECISION 176 RULING 2 — the line above a form with two or more wrong fields, a
          business refusal where the server named no field, and nothing where exactly one field is
          wrong, because that field's sentence is already under it. `errors.banner` is the one
          place that chooses; ⛔ nothing here decides which of the three it is.
        */}
        {error ?? errors.banner ? (
          <p role="alert" style={errorStyle}>
            {error ?? errors.banner}
          </p>
        ) : null}
      </Form>
    </>
  );

  /*
   * ⛔ THE HEADING IS THE PANEL'S WHEN EMBEDDED. `SidePanel` renders its own `<h2>` from
   * `heading`, so keeping this one would put «عميل محتمل جديد» on the screen twice under two
   * elements — which is decision 153 ruling 1's defect, and which `navbar.spec.ts` already
   * taught this repository to assert as a COUNT rather than with `toBeVisible`.
   */
  if (embedded) return body;
  return (
    <section style={sectionStyle}>
      <h2 style={{ marginTop: 0 }}>{t('leadsNewLeadHeading')}</h2>
      {body}
    </section>
  );
}
