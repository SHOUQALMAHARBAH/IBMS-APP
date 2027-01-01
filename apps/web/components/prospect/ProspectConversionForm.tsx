'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  listBusinessSizes,
  listCities,
  listStandardInsuranceLines,
  type InsuranceLineOption,
  type BankRow,
  type BusinessSizeRow,
} from '../../lib/provider/office-registration-api';
import {
  convertLeadToProspect,
  type Prospect,
} from '../../lib/prospect/prospect-api';
import {
  buttonStyle,
  errorStyle,
  inputStyle,
  labelStyle,
} from '../auth/auth-form.styles';
import { fieldStyle, formRowStyle, sectionStyle } from '../lead/lead.styles';
import { actionErrorText } from '../../lib/i18n/action-error';
import { PickList } from '../ui';
import { ISIC_SECTIONS } from '../../lib/reference/isic-sections';
import { Form } from '../../components/ui';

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
  const { t, language } = useLanguage();
  const [companyName, setCompanyName] = useState(defaultCompanyName ?? '');
  const [sector, setSector] = useState('');
  const [activity, setActivity] = useState('');
  const [employeeCount, setEmployeeCount] = useState('');
  const [businessSize, setBusinessSize] = useState('');

  /*
   * MESSAGE 74 ROW 7b — the office's size-band register, read through this screen's own codes.
   *
   * `null` means «not asked yet», which is a different state from «asked and empty»: the field
   * falls back to free text on BOTH, and the distinction is why this is not a bare array.
   */
  const [businessSizes, setBusinessSizes] = useState<BusinessSizeRow[] | null>(
    null,
  );

  useEffect(() => {
    void (async () => {
      try {
        setBusinessSizes(await listBusinessSizes());
      } catch {
        /*
         * ⛔ SILENT, AND THE FIELD STILL WORKS. A reader who may create a prospect and cannot read
         * the reference list gets the typing they had before — telling them a register they never
         * asked for could not be loaded is a sentence about our plumbing on a form about a company.
         */
        setBusinessSizes([]);
      }
    })();
  }, []);
  const [location, setLocation] = useState('');
  const [locationArea, setLocationArea] = useState('');

  /** MESSAGE 74 ROW 7c — the twelve governorates. `null` is «not asked yet». */
  const [cities, setCities] = useState<BankRow[] | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setCities(await listCities());
      } catch {
        // Silent, and the field still works — see the size-band read above.
        setCities([]);
      }
    })();
  }, []);
  const [contactPerson, setContactPerson] = useState('');
  const [productsOfInterest, setProductsOfInterest] = useState('');

  /** MESSAGE 74 ROW 7l — the office's own insurance lines. `null` is «not asked yet». */
  const [lines, setLines] = useState<InsuranceLineOption[] | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setLines(await listStandardInsuranceLines());
      } catch {
        // The typed box is still there — the `bankName` call.
        setLines([]);
      }
    })();
  }, []);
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
        locationArea: locationArea || undefined,
        contactPerson: contactPerson || undefined,
        productsOfInterest: productsOfInterest
          ? parseProductsOfInterest(productsOfInterest)
          : undefined,
        expectedPremium: expectedPremium || undefined,
      });
      onProspectCreated(prospect);
    } catch (err) {
      setError(actionErrorText(err, t, 'prosnConvertError'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section style={sectionStyle}>
      <h2 style={{ marginTop: 0 }}>{t('prosnQualificationHeading')}</h2>
      <Form
        labels={{ 'prospect-company-name': t('prosnCompanyName') }}
        onValidSubmit={(e) => void handleSubmit(e)}
      >
        <div style={formRowStyle}>
          <div style={fieldStyle}>
            <label htmlFor="prospect-company-name" style={labelStyle}>
              {t('prosnCompanyName')}
            </label>
            <input
              id="prospect-company-name"
              name="prospect-company-name"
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
              testId="prospect-sector"
            />
          </div>
        </div>
        <div style={formRowStyle}>
          <div style={fieldStyle}>
            <label htmlFor="prospect-activity" style={labelStyle}>
              {t('prosnActivity')}
            </label>
            <input
              id="prospect-activity"
              value={activity}
              onChange={(e) => setActivity(e.target.value)}
              style={inputStyle}
            />
          </div>
          <div style={fieldStyle}>
            <label htmlFor="prospect-employee-count" style={labelStyle}>
              {t('prosnEmployeeCount')}
            </label>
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
            {/*
              🔴 MESSAGE 74 ROW 7b — THE SIZE BAND IS A PICKER, AND ITS THRESHOLDS ARE NOT OURS.

              Decision 195 ruling 5. `GET /reference-data/business-sizes` is gated on THIS screen's
              own two codes (an any-of over `prospect.read`/`prospect.create`), which is decision
              170 ruling 1 — ⛔ no code minted and no role granted anything, and a narrow route
              rather than a wider gate on the nine-list one, because ruling 3 bounds a widened route
              to what the picker DISPLAYS.

              ⛔ AND THE FOUR BANDS CARRY NAMES WITHOUT FIGURES. The products instruction's art. 2/ب
              defers the definition of «المنشأة المتناهية الصغر» and «الصغيرة» to Central Bank
              circular 2513/3/28 of 3/2/2026, which is not in this repository — so each row's
              DESCRIPTION says whose the threshold is, and no headcount is invented here.

              ⚠️ IT FALLS BACK TO FREE TEXT ON AN EMPTY REGISTER, the `bankName` call: a closed list
              over a register nobody populated is a field a reader cannot fill at all, and the api
              accepts any string. ⛔ The stored value stays the NAME — `Prospect.businessSize` is a
              `String?` holding free text on existing rows, so a code would make the old rows and
              the new ones two different kinds of thing in one column.
            */}
            <span id="prospect-business-size" style={labelStyle}>
              {t('prosnBusinessSize')}
            </span>
            {businessSizes !== null && businessSizes.length > 0 ? (
              <PickList
                label={t('prosnBusinessSize')}
                searchLabel={t('commonSearch')}
                noMatchesLabel={t('commonNoMatches')}
                options={businessSizes.map((b) => ({
                  value: language === 'AR' ? b.nameAr : b.nameEn,
                  label: language === 'AR' ? b.nameAr : b.nameEn,
                  /* ⚠️ THE DESCRIPTION IS THE `detail` LINE, which is the one place a reader meets
                     «the threshold is the Central Bank's». A band shown as a bare word would be
                     exactly the «هاي القيمة لشو» row 5 fixed one screen over. */
                  detail: b.descriptionAr ?? undefined,
                }))}
                selected={businessSize ? [businessSize] : []}
                onChange={(next) => setBusinessSize(next[0] ?? '')}
                testId="prospect-business-size"
              />
            ) : (
              <input
                id="prospect-business-size-text"
                value={businessSize}
                onChange={(e) => setBusinessSize(e.target.value)}
                style={inputStyle}
                placeholder={t('prosnSegmentPlaceholder')}
                aria-labelledby="prospect-business-size"
              />
            )}
          </div>
          <div style={fieldStyle}>
            {/*
              🔴 MESSAGE 74 ROW 7c — TWO LEVELS, AND THE OLD OBJECTION WAS RIGHT ABOUT THE WRONG ONE.

              The reason recorded for leaving this free was «a closed governorate list would drop
              العبدلي» — and العبدلي is an AREA of Amman, not a governorate. So the objection was to
              a ONE-level answer and says nothing about picking the level that IS closed: Jordan has
              twelve governorates and `City` has held all twelve since it was seeded.

              ⟶ The governorate is picked and the area is typed. ⛔ Nothing is migrated: rows written
                before this hold a whole address in `location`, and splitting them on a separator
                nobody agreed would invent a governorate for every one of them.
            */}
            <span id="prospect-location" style={labelStyle}>
              {t('prosnLocation')}
            </span>
            {cities !== null && cities.length > 0 ? (
              <PickList
                label={t('prosnLocation')}
                searchLabel={t('commonSearch')}
                noMatchesLabel={t('commonNoMatches')}
                options={cities.map((c) => ({
                  value: language === 'AR' ? c.nameAr : c.nameEn,
                  label: language === 'AR' ? c.nameAr : c.nameEn,
                }))}
                selected={location ? [location] : []}
                onChange={(next) => setLocation(next[0] ?? '')}
                testId="prospect-location"
              />
            ) : (
              <input
                id="prospect-location-text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                dir="auto"
                style={inputStyle}
                aria-labelledby="prospect-location"
              />
            )}
          </div>
          <div style={fieldStyle}>
            {/* ⛔ THE AREA STAYS TYPED, which is the half that cannot be a list: العبدلي, الصويفية,
                a street, a building. That is the whole reason the field was free text, and it is
                kept — only the level above it moved. */}
            <label htmlFor="prospect-location-area" style={labelStyle}>
              {t('prosnLocationArea')}
            </label>
            <input
              id="prospect-location-area"
              value={locationArea}
              onChange={(e) => setLocationArea(e.target.value)}
              dir="auto"
              style={inputStyle}
            />
          </div>
        </div>
        <div style={formRowStyle}>
          <div style={fieldStyle}>
            <label htmlFor="prospect-contact-person" style={labelStyle}>
              {t('prosnContactPerson')}
            </label>
            <input
              id="prospect-contact-person"
              dir="auto"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              style={inputStyle}
            />
          </div>
          <div style={fieldStyle}>
            <label htmlFor="prospect-expected-premium" style={labelStyle}>
              {t('prosnExpectedPremium')}
            </label>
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
            {/*
              🔴 MESSAGE 74 ROW 7l — THE OFFICE'S OWN LINES, PICKED.

              This was a free box with a placeholder listing examples, so one prospect read
              «تأمين مركبات» and the next «مركبات شامل» and nothing could count either. The
              vocabulary exists: `GET /insurance-lines` is the 32-line standard catalogue plus
              whatever this office added, and `prospect.create` joined its any-of for this field.

              ⚠️ MULTIPLE, because a prospect is interested in more than one line — and the
              column is `String[]`, which the free box already fed through `parseProductsOfInterest`
              on a comma. ⛔ Nothing is migrated: a row written by typing is a list of whatever was
              typed, and it reads back exactly as it was.
            */}
            <span id="prospect-products" style={labelStyle}>
              {t('prosnProductsOfInterest')}
            </span>
            {lines !== null && lines.length > 0 ? (
              <PickList
                label={t('prosnProductsOfInterest')}
                searchLabel={t('commonSearch')}
                noMatchesLabel={t('commonNoMatches')}
                multiple
                options={lines.map((l) => ({
                  value: language === 'AR' ? l.nameAr : l.nameEn,
                  label: language === 'AR' ? l.nameAr : l.nameEn,
                }))}
                selected={parseProductsOfInterest(productsOfInterest)}
                /*
                  ⚠️ JOINED WITH THE SEPARATOR THE PARSER ALREADY SPLITS ON. The column is
                  `String[]` and `parseProductsOfInterest` splits on a COMMA, so a prettier
                  separator («·») arrived at the api as ONE array element containing both lines —
                  a list of one, spelled like a list of two. The two halves are one fact and the
                  parser is where it lives.
                */
                onChange={(next) => setProductsOfInterest(next.join(', '))}
                testId="prospect-products"
              />
            ) : (
              <input
                id="prospect-products-text"
                value={productsOfInterest}
                onChange={(e) => setProductsOfInterest(e.target.value)}
                style={inputStyle}
                placeholder={t('prosnLinesPlaceholder')}
                aria-labelledby="prospect-products"
              />
            )}
          </div>
        </div>
        <button type="submit" disabled={isSubmitting} style={buttonStyle}>
          {isSubmitting
            ? t('prosnConverting')
            : t('leadMoveToConvertedToProspect')}
        </button>
        {error ? (
          <p role="alert" style={errorStyle}>
            {error}
          </p>
        ) : null}
      </Form>
    </section>
  );
}
