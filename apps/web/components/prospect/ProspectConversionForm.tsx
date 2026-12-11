'use client';

import { useState, type FormEvent } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { convertLeadToProspect, type Prospect } from '../../lib/prospect/prospect-api';
import { buttonStyle, errorStyle, inputStyle, labelStyle } from '../auth/auth-form.styles';
import { fieldStyle, formRowStyle, sectionStyle } from '../lead/lead.styles';
import { actionErrorText } from '../../lib/i18n/action-error';
import { PickList } from '../ui';
import { ISIC_SECTIONS } from '../../lib/reference/isic-sections';

interface ProspectConversionFormProps {
  leadId: string;
  defaultCompanyName?: string;
  onProspectCreated: (prospect: Prospect) => void;
}

/** Splits a free-text "Medical, Motor, Property" field into the string[]
 * Prospect.productsOfInterest expects — the backend deliberately leaves this
 * as free-form lines (see create-prospect.dto.ts), not a closed picklist. */
function parseProductsOfInterest(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function ProspectConversionForm({
  leadId,
  defaultCompanyName,
  onProspectCreated,
}: ProspectConversionFormProps) {
  const { t } = useLanguage();
  const [companyName, setCompanyName] = useState(defaultCompanyName ?? '');
  const [sector, setSector] = useState('');
  const [activity, setActivity] = useState('');
  const [employeeCount, setEmployeeCount] = useState('');
  const [businessSize, setBusinessSize] = useState('');
  const [location, setLocation] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [productsOfInterest, setProductsOfInterest] = useState('');
  const [expectedPremium, setExpectedPremium] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const prospect = await convertLeadToProspect({
        leadId,
        companyName,
        sector: sector || undefined,
        activity: activity || undefined,
        employeeCount: employeeCount ? Number(employeeCount) : undefined,
        businessSize: businessSize || undefined,
        location: location || undefined,
        contactPerson: contactPerson || undefined,
        productsOfInterest: productsOfInterest
          ? parseProductsOfInterest(productsOfInterest)
          : undefined,
        expectedPremium: expectedPremium || undefined,
      });
      onProspectCreated(prospect);
    } catch (err) {
      setError(
        actionErrorText(err, t, 'prosnConvertError'),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section style={sectionStyle}>
      <h2 style={{ marginTop: 0 }}>{t('prosnQualificationHeading')}</h2>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div style={formRowStyle}>
          <div style={fieldStyle}>
            <label htmlFor="prospect-company-name" style={labelStyle}>{t('prosnCompanyName')}</label>
            <input
              id="prospect-company-name"
              required
              dir="auto"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              style={inputStyle}
            />
          </div>
          <div style={fieldStyle}>
            {/*
              * 🔴 PICKED, NOT TYPED — owner decision 195 ruling 5: «every field whose value is
              * known becomes a searchable pick-list». `PickList`'s own header records that it
              * shipped deliberately migrating NO field, because decision 166 wanted each list
              * ratified first; ruling 5 is what lifts that, handing the values to the engineer
              * from an official source.
              *
              * ⚠️ AND THE FIELD NAMED ITS OWN SOURCE. Its placeholder has read «مثال: الصناعات
              * التحويلية» since the form was built, and «Manufacturing» is ISIC section C by name —
              * so the classification was not chosen here, it was already the example. The twenty-one
              * sections and the reasoning are in `lib/reference/isic-sections.ts`.
              *
              * ⛔ AND THE PLACEHOLDER GOES. It was an example of what to TYPE, and there is nothing
              * to type any more; keeping it beside a list containing that very option would be the
              * same fact twice in one viewport (decision 153 ruling 1).
              */}
            <span id="prospect-sector" style={labelStyle}>
              {t('prosnSector')}
            </span>
            <PickList
              label={t('prosnSector')}
              searchLabel={t('commonSearch')}
              noMatchesLabel={t('commonNoMatches')}
              options={ISIC_SECTIONS.map((section) => ({
                value: section.value,
                label: t(section.labelKey),
                detail: section.code,
              }))}
              selected={sector ? [sector] : []}
              onChange={(next) => setSector(next[0] ?? '')}
              visibleRows={6}
              testId="prospect-sector"
            />
          </div>
        </div>
        <div style={formRowStyle}>
          <div style={fieldStyle}>
            <label htmlFor="prospect-activity" style={labelStyle}>{t('prosnActivity')}</label>
            <input
              id="prospect-activity"
              value={activity}
              onChange={(e) => setActivity(e.target.value)}
              style={inputStyle}
            />
          </div>
          <div style={fieldStyle}>
            <label htmlFor="prospect-employee-count" style={labelStyle}>{t('prosnEmployeeCount')}</label>
            <input
              id="prospect-employee-count"
              type="number"
              min={0}
              value={employeeCount}
              onChange={(e) => setEmployeeCount(e.target.value)}
              style={inputStyle}
            />
          </div>
        </div>
        <div style={formRowStyle}>
          <div style={fieldStyle}>
            <label htmlFor="prospect-business-size" style={labelStyle}>{t('prosnBusinessSize')}</label>
            <input
              id="prospect-business-size"
              value={businessSize}
              onChange={(e) => setBusinessSize(e.target.value)}
              style={inputStyle}
              placeholder={t('prosnSegmentPlaceholder')}
            />
          </div>
          <div style={fieldStyle}>
            <label htmlFor="prospect-location" style={labelStyle}>{t('prosnLocation')}</label>
            <input
              id="prospect-location"
              dir="auto"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              style={inputStyle}
            />
          </div>
        </div>
        <div style={formRowStyle}>
          <div style={fieldStyle}>
            <label htmlFor="prospect-contact-person" style={labelStyle}>{t('prosnContactPerson')}</label>
            <input
              id="prospect-contact-person"
              dir="auto"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              style={inputStyle}
            />
          </div>
          <div style={fieldStyle}>
            <label htmlFor="prospect-expected-premium" style={labelStyle}>{t('prosnExpectedPremium')}</label>
            <input
              id="prospect-expected-premium"
              inputMode="decimal"
              value={expectedPremium}
              onChange={(e) => setExpectedPremium(e.target.value)}
              style={inputStyle}
              placeholder={t('prosnPremiumPlaceholder')}
            />
          </div>
        </div>
        <div style={formRowStyle}>
          <div style={{ ...fieldStyle, flexBasis: '100%' }}>
            <label htmlFor="prospect-products" style={labelStyle}>{t('prosnProductsOfInterest')}</label>
            <input
              id="prospect-products"
              value={productsOfInterest}
              onChange={(e) => setProductsOfInterest(e.target.value)}
              style={inputStyle}
              placeholder={t('prosnLinesPlaceholder')}
            />
          </div>
        </div>
        <button type="submit" disabled={isSubmitting} style={buttonStyle}>
          {isSubmitting ? t('prosnConverting') : t('leadMoveToConvertedToProspect')}
        </button>
        {error ? (
          <p role="alert" style={errorStyle}>
            {error}
          </p>
        ) : null}
      </form>
    </section>
  );
}
