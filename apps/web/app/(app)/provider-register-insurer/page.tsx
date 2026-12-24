'use client';

import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { FormWizard } from '../../../components/ui/FormWizard';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { ErrorState, Form, Note, PageHeader, PickList } from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  getReferenceData,
  listStandardInsuranceLines,
  registerInsuranceCompany,
  type InsuranceLineOption,
  type ReferenceData,
  type ReferenceRow,
  type RegisteredInsuranceCompany,
} from '../../../lib/provider/office-registration-api';
import { SelectedValueDescription } from '../../../components/ui/SelectedValueDescription';
import { DateInput } from '../../../components/ui';
import {
  loadIndependently,
  namedFailures,
} from '../../../lib/load-independently';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { ApiError } from '../../../lib/auth/api-client';

/**
 * 🔴 OWNER DECISION 167/3 + 179 ROW 2 — THE COMPANY IS ALREADY IN THE DIRECTORY.
 *
 * The api answers a 409 carrying this code when `bestDirectoryMatch` finds the company already
 * registered on any of her six identifiers. The screen renders HER sentence for it.
 *
 * ⛔ KEYED ON THE CODE, NEVER ON THE MESSAGE. `/settings/email` shipped the prose-matching
 * version of this once (`error.message.includes(...)`), which makes a SENTENCE a wire format — so
 * rewording the api's operator detail would silently stop the screen recognising its own case.
 * `insurance-company-directory-code.test.ts` pins this spelling against the api's, because
 * `apps/web` does not depend on `apps/api` and a shared constant is not available to import.
 */
const INSURANCE_COMPANY_ALREADY_IN_DIRECTORY =
  'INSURANCE_COMPANY_ALREADY_IN_DIRECTORY';

/**
 * MODULE 0-ب ITEM (e) — REGISTERING AN INSURANCE COMPANY, sectioned by the dictionary's own groups.
 *
 * ## WHAT THE OWNER'S YARDSTICK ASKS OF EVERY FIELD HERE
 *
 * Could the broker do this on paper today, and does the system ask for anything the paper did not?
 * Every field below is on the insurer sheet, so the answer is the sheet itself — except `subdomain`,
 * which is this platform's own addressing and is labelled as such in one sentence.
 *
 * ## WHAT IS DELIBERATELY NOT ON THIS FORM
 *
 * Thirteen of the sheet's 38, and the screen SAYS SO rather than leaving thirteen apparent gaps. The
 * financial strength rating, its agency, its as-of date and the three broker-relations fields are
 * OFFICE data — each office deals with a different named person inside the same company and records
 * its own rating — so they are typed on `/insurers/[id]`, not here. The licence status is derived.
 *
 * ## DECISION 90 — NO DATABASE CONSTRAINT IS EVER THE ERROR MESSAGE
 *
 * The server produces a sentence for every constraint reachable from this screen, and this screen
 * renders THAT SENTENCE rather than a generic one. Six distinct refusals arrive here and each names
 * what to do; replacing them with "could not register" would make a duplicate establishment number
 * indistinguishable from an API integration missing its endpoint.
 */

const sectionStyle: CSSProperties = {
  /* `--border-default` — `--border` is defined nowhere, so this section had no outline at all.
   * See the surfaces note in globals.css. */
  border: '1px solid var(--border-default)',
  borderRadius: '0.5rem',
  padding: '1rem',
  marginBottom: '1rem',
};
const legendStyle: CSSProperties = { fontWeight: 600, padding: '0 0.4rem' };
const fieldRow: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(16rem, 1fr))',
  gap: 'var(--space-3)',
  marginBottom: '0.5rem',
};
const noteStyle: CSSProperties = {
  fontSize: '0.85rem',
  color: 'var(--ink-muted)',
  margin: '0.25rem 0 0.75rem',
};

/* ⚠️ RENAMED FROM `Form` in walk 37: this screen now renders the shared `Form`
 * primitive, and a local type of the same name shadowed it. The TYPE moved, not the
 * component — the component is spelled `Form` on every other screen. */
type FormValues = Record<string, string>;

const EMPTY: FormValues = {
  code: '',
  legalNameAr: '',
  legalName: '',
  shortName: '',
  legalFormId: '',
  nationalEstablishmentNo: '',
  commercialRegistrationNo: '',
  taxNumber: '',
  insurerLicenseNumber: '',
  insurerLicenseExpiresAt: '',
  insurerLicenseIssuedAt: '',
  licensingAuthorityId: '',
  businessModelId: '',
  certificateFileName: '',
  certificateStorageRef: '',
  countryId: '',
  cityId: '',
  address: '',
  phone: '',
  email: '',
  website: '',
  quotationEmail: '',
  claimsEmail: '',
  integrationMethod: 'EMAIL',
  apiEndpoint: '',
  bankId: '',
  iban: '',
  subdomain: '',
};

/** MESSAGE 74 ROW 7j — one declaration rather than two copies: routing the date branch to
 *  `DateInput` wrote this literal a second time and `check:inline-styles` read 713 against
 *  a SCREEN budget of 712, which may only FALL. */
const fullWidthControlStyle = { width: '100%' } as const;

export default function RegisterInsuranceCompanyPage() {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const [reference, setReference] = useState<ReferenceData | null>(null);
  const [lines, setLines] = useState<InsuranceLineOption[]>([]);
  const [form, setForm] = useState<FormValues>(EMPTY);
  const [selectedLines, setSelectedLines] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<RegisteredInsuranceCompany | null>(null);

  const canRegister = hasPermission(user, 'provider.insurer.register');

  const nameOf = useCallback(
    (row: ReferenceRow) => (language === 'AR' ? row.nameAr : row.nameEn),
    [language],
  );

  useEffect(() => {
    if (!canRegister) return;
    void (async () => {
      /*
       * ONE REFUSED LIST MUST NOT DISCARD THE LISTS THAT ARRIVED.
       *
       * This was `Promise.all`, which rejects on the first rejection and throws away every value
       * that resolved. `GET /insurance-lines` was gated on `insurer.read` — an OFFICE permission the
       * platform operator does not hold — so one 403 discarded the seven reference lists that had
       * loaded perfectly, and the form rendered with nothing selectable in legal form, licensing
       * authority, country, city, bank, currency, business model or licensed branches, under one
       * sentence that named none of them.
       *
       * The route's gate is widened now, so this particular refusal is gone. The SHAPE is what is
       * fixed here, because the gate being right today does not make the next one right: a list
       * added later, or a route re-gated, puts the same eight empty pickers back.
       *
       * `loadIndependently` keeps what resolved and NAMES what did not. The naming is the half that
       * cost a session — a person can act on "the insurance-branches list did not load" and cannot
       * act on "could not load".
       */
      const { values, failures } = await loadIndependently([
        {
          key: 'reference',
          label: t('regOfficeListReference'),
          load: getReferenceData,
        },
        {
          key: 'lines',
          label: t('regOfficeListLines'),
          load: listStandardInsuranceLines,
        },
      ]);
      if (values.reference) setReference(values.reference as ReferenceData);
      if (values.lines) setLines(values.lines as InsuranceLineOption[]);
      setLoadError(
        failures.length === 0
          ? null
          : `${t('commonListsMissing')} ${namedFailures(failures)}`,
      );
    })();
  }, [canRegister, t]);

  if (!canRegister) {
    return (
      <main style={pageStackStyle}>
        <PageHeader title={t('regInsHeading')} />
        <p role="status">
          {permissionRefusal(
            t,
            'regInsRefusalAct',
            'provider.insurer.register',
          )}
        </p>
      </main>
    );
  }

  const set = (key: string) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const text = (
    key: string,
    label: string,
    // MESSAGE 74 ROW 7j — a CLOSED union; see the office registration screen's twin.
    opts: {
      type?: 'text' | 'email' | 'number' | 'tel' | 'date';
      required?: boolean;
    } = {},
  ) => (
    <label key={key} style={{ display: 'block' }}>
      <span style={{ display: 'block', fontSize: '0.9rem' }}>{label}</span>
      {/* 🔴 A COMPUTED `type` IS STILL A NATIVE DATE INPUT — message 74 row 7j. See the office
          registration screen's own note: `check:native-date-inputs` is at budget ZERO and matches
          a LITERAL `type="date"`, so an expression here shipped the browser's `mm/dd/yyyy` on an
          Arabic page and the gate reported nothing. */}
      {opts.type === 'date' ? (
        <DateInput
          name={key}
          data-field={key}
          required={opts.required ?? false}
          value={form[key]}
          onChange={(e) => set(key)(e.target.value)}
          style={fullWidthControlStyle}
        />
      ) : (
        <input
          name={key}
          data-field={key}
          type={opts.type ?? 'text'}
          required={opts.required ?? false}
          value={form[key]}
          onChange={(e) => set(key)(e.target.value)}
          style={fullWidthControlStyle}
        />
      )}
    </label>
  );

  /*
   * 🔴 A SEARCHABLE PICK-LIST, NOT A `<select>` — owner decision 195 ruling 5: «every field whose
   * value is known becomes a SEARCHABLE pick-list». These six were already PICKED, which is half of
   * it; what a native `<select>` cannot do is let a reader type «الأردن» and have the list narrow,
   * and two of these lists are long enough that scrolling them is the whole cost.
   *
   * ⚠️ `PickList` AND NOT `EntitySearch`, which is the line that primitive's own header draws:
   * these eight reference lists arrive in ONE `GET /reference-data` response and are already in
   * memory, so asking the server per keystroke would be a request for a list that never changes.
   *
   * ⚠️ AND `SelectedValueDescription` STAYS EXACTLY WHERE IT WAS — under the control the value was
   * chosen in, which is where the owner's own reason for those lines puts it.
   */
  const picker = (key: string, label: string, rows: ReferenceRow[]) => (
    <div key={key} style={{ display: 'block' }}>
      <span style={{ display: 'block', fontSize: '0.9rem' }}>{label}</span>
      <PickList
        label={label}
        searchLabel={t('commonSearch')}
        noMatchesLabel={t('commonNoMatches')}
        options={rows.map((row) => ({ value: row.id, label: nameOf(row) }))}
        selected={form[key] ? [form[key]] : []}
        onChange={(next) => set(key)(next[0] ?? '')}
        visibleRows={6}
        testId={`reference-${key}`}
        data-field={key}
      />
      {/* See SelectedValueDescription: the owner's reason for these lines decides the placement. */}
      <SelectedValueDescription
        rows={rows}
        selectedId={form[key]}
        field={key}
      />
    </div>
  );

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setSubmitError(null);
    try {
      const optional = (key: string) =>
        form[key].trim() === '' ? undefined : form[key].trim();
      const registered = await registerInsuranceCompany({
        code: form.code.trim(),
        legalNameAr: form.legalNameAr.trim(),
        legalName: form.legalName.trim(),
        shortName: form.shortName.trim(),
        legalFormId: form.legalFormId,
        nationalEstablishmentNo: form.nationalEstablishmentNo.trim(),
        commercialRegistrationNo: form.commercialRegistrationNo.trim(),
        taxNumber: form.taxNumber.trim(),
        insurerLicenseNumber: form.insurerLicenseNumber.trim(),
        insurerLicenseExpiresAt: form.insurerLicenseExpiresAt,
        // OMITTED rather than sent empty when it is blank: the DTO treats it as optional through
        // `emptyStringToUndefined`, and sending '' would reach `IsCalendarDate` as a value and be
        // refused — which is how an optional field becomes mandatory by accident.
        ...(form.insurerLicenseIssuedAt
          ? { insurerLicenseIssuedAt: form.insurerLicenseIssuedAt }
          : {}),
        licensingAuthorityId: form.licensingAuthorityId,
        businessModelId: form.businessModelId,
        licensedLineIds: selectedLines,
        certificateFileName: form.certificateFileName.trim(),
        certificateStorageRef: form.certificateStorageRef.trim(),
        countryId: form.countryId,
        cityId: form.cityId,
        address: form.address.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        website: optional('website'),
        quotationEmail: form.quotationEmail.trim(),
        claimsEmail: form.claimsEmail.trim(),
        integrationMethod: form.integrationMethod as
          'API' | 'PORTAL' | 'EMAIL' | 'MANUAL',
        apiEndpoint: optional('apiEndpoint'),
        bankId: form.bankId,
        iban: form.iban.trim(),
        subdomain: form.subdomain.trim(),
      });
      setResult(registered);
      setForm(EMPTY);
      setSelectedLines([]);
    } catch (error) {
      /*
       * ⚠️ THIS COMMENT USED TO SAY «THE SERVER'S OWN SENTENCE. Six distinct refusals reach here
       * and each names what to do». That was TRUE WHEN WRITTEN and is false now: message 62 made
       * `actionErrorText` delegate to `refusalSentence`, so what reaches a reader is one of the
       * owner's thirty-four Arabic sentences and the api's English is withheld. Kept as history
       * rather than deleted, because it records why the six refusals were written to be specific.
       *
       * ⟶ AND THAT IS WHY THIS BRANCH EXISTS. With the English withheld, a company already in
       * the directory and an API integration missing its endpoint both arrived as the same generic
       * refusal — the loss decision 178 is about. Her 179 row 2 sentence is the first of those
       * refusals to get its own words, reached by a STABLE CODE.
       */
      if (
        error instanceof ApiError &&
        error.code === INSURANCE_COMPANY_ALREADY_IN_DIRECTORY
      ) {
        setSubmitError(t('regInsAlreadyInDirectory'));
      } else {
        setSubmitError(actionErrorText(error, t, 'regOfficeLoadError'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <main style={pageStackStyle}>
        <PageHeader title={t('regInsSuccessHeading')} />
        <p data-testid="registered-company">
          {result.legalNameAr} · {result.legalName} ({result.code})
        </p>
        <p data-testid="licensed-lines">
          {t('regInsSuccessLines', { count: String(result.licensedLineCount) })}
        </p>
        <p data-testid="licensed-categories">
          {t('regInsSuccessCategories', {
            types: result.licensedCategories.join(', '),
          })}
        </p>
        <button type="button" onClick={() => setResult(null)}>
          {t('regInsRegisterAnother')}
        </button>
      </main>
    );
  }

  return (
    <main style={pageStackStyle}>
      <PageHeader title={t('regInsHeading')} />
      <p>{t('regInsIntro')}</p>
      <p role="status" data-testid="tenant-warning">
        {t('regInsTenantWarning')}
      </p>

      {loadError && (
        <ErrorState title={loadError} data-testid="reference-load-error" />
      )}

      <Form
        labels={{  }}
        onValidSubmit={onSubmit}>
        {/*
          🔴 WALK FINDINGS O9 · O12 — THIS FORM IS WALKED, NOT SCROLLED.

          Its sections are MOVED into `FormWizard` and nothing inside them is rewritten:
          every control keeps its name, every label keeps its key, and the form still
          posts ONE body. ⛔ Splitting a single POST into saved stages would invent a
          half-registered office that nothing in the api knows how to finish.

          ⛔ AND THE STEP NAMES ARE THE `<legend>` WORDS THIS FORM ALREADY SHIPPED —
          no word is written for the wizard (decision 180 ruling 1).
        */}
        {/*
          🔴 THE SERVER'S REFUSAL HAD NOWHERE TO LAND, AND TWO FIXTURE TESTS WERE THE ONLY THING
          THAT SAW IT.

          This screen captures every refusal — a duplicate establishment number, an art. 3/a
          breach, a company already in the directory — and the element that printed it was lost.
          ⚠️ The comment in the `catch` even said «it sets the banner … so the line above the form
          and the lines under the fields cannot disagree about one refusal», and there was no line
          above the form. ⟶ A registration the api refused looked to the reader like a button that
          does nothing, which is the shape this whole message is about.

          ⛔ NO WORD IS WRITTEN HERE. The sentence is the one `capture`/`actionErrorText` already
          resolve, which is `refusalSentence` for anything that is not a field failure.
        */}
        {submitError ? (
          <Note tone="warning" role="alert" data-testid="submit-error">
            {submitError}
          </Note>
        ) : null}
        <FormWizard
          labels={{
            pathLabel: t('regInsHeading'),
            back: t('commonBack'),
            next: t('commonNext'),
            stateLabels: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
          }}
          submit={(
            <>
            <button type="submit" disabled={submitting}>
            {submitting ? t('regInsSubmitting') : t('regInsSubmit')}
            </button>
            </>
          )}
          steps={[
          {
            label: t('regInsSectionIdentity'),
            content: (
            <fieldset style={sectionStyle}>
              <legend style={legendStyle}>{t('regInsSectionIdentity')}</legend>
              <div style={fieldRow}>
                {text('code', t('regInsCode'), { required: true })}
                {text('legalNameAr', t('regOfficeLegalNameAr'), { required: true })}
                {text('legalName', t('regOfficeLegalNameEn'), { required: true })}
                {text('shortName', t('regInsShortName'), { required: true })}
                {picker(
                  'legalFormId',
                  t('regOfficeLegalForm'),
                  reference?.legalForms ?? [],
                )}
                {text(
                  'nationalEstablishmentNo',
                  t('regOfficeNationalEstablishmentNo'),
                  { required: true },
                )}
                {text('commercialRegistrationNo', t('regOfficeCrNo'), {
                  required: true,
                })}
                {text('taxNumber', t('regOfficeTaxNo'), { required: true })}
              </div>
            </fieldset>
            ),
          },
          {
            label: t('regInsSectionLicence'),
            content: (
            <fieldset style={sectionStyle}>
              <legend style={legendStyle}>{t('regInsSectionLicence')}</legend>
              <div style={fieldRow}>
                {text('insurerLicenseNumber', t('regInsLicenseNo'), {
                  required: true,
                })}
                {/*
                  BATCH 5 GROUP 7d — THE TWO DATES, which is what makes the licence standing derivable.
                  Without them the term columns would be unpopulatable by any path, which is the
                  capability-nobody-can-exercise class this module has measured twice.

                  THE EXPIRY IS REQUIRED and the issue date is not: the expiry is the only date the
                  derivation cannot do without, while a certificate may not print an issue date at all —
                  the same judgement `BrokerLicense.issuedAt` already makes.
                */}
                {text('insurerLicenseExpiresAt', t('regInsLicenseExpiry'), {
                  type: 'date',
                  required: true,
                })}
                {text('insurerLicenseIssuedAt', t('regInsLicenseIssued'), {
                  type: 'date',
                })}
                {picker(
                  'licensingAuthorityId',
                  t('regOfficeLicensingAuthority'),
                  reference?.licensingAuthorities ?? [],
                )}
                {picker(
                  'businessModelId',
                  t('regInsBusinessModel'),
                  reference?.businessModels ?? [],
                )}
                {text('certificateFileName', t('regInsCertificateFileName'), {
                  required: true,
                })}
                {text('certificateStorageRef', t('regInsCertificateStorageRef'), {
                  required: true,
                })}
              </div>

              <fieldset>
                <legend>{t('regInsLicensedLines')}</legend>
                {/* THE TWO-SOURCE RULE, ON THE SCREEN. `InsurerDirectory.lines` shows what offices have
                    recorded BUYING; this is what the licence PERMITS. They render identically and
                    diverge in both directions, so each surface says which it is showing. */}
                <p style={noteStyle} data-testid="licensed-lines-hint">
                  {t('regInsLicensedLinesHint')}
                </p>
                {lines.map((line) => (
                  <label
                    key={line.id}
                    style={{ display: 'inline-block', marginInlineEnd: '1rem' }}
                  >
                    <input
                      type="checkbox"
                      data-line={line.code}
                      checked={selectedLines.includes(line.id)}
                      onChange={(e) =>
                        setSelectedLines((current) =>
                          e.target.checked
                            ? [...current, line.id]
                            : current.filter((id) => id !== line.id),
                        )
                      }
                    />{' '}
                    {language === 'AR' ? line.nameAr : line.nameEn}
                  </label>
                ))}
              </fieldset>

              <p style={noteStyle} data-testid="status-derived-note">
                {t('regOfficeStatusDerivedNote')}
              </p>
            </fieldset>
            ),
          },
          {
            label: t('regInsSectionAddress'),
            content: (
            <fieldset style={sectionStyle}>
              <legend style={legendStyle}>{t('regInsSectionAddress')}</legend>
              <div style={fieldRow}>
                {picker(
                  'countryId',
                  t('regOfficeCountry'),
                  reference?.countries ?? [],
                )}
                {picker('cityId', t('regOfficeCity'), reference?.cities ?? [])}
                {text('address', t('regOfficeAddress'), { required: true })}
                {text('phone', t('regOfficePhone'), { required: true })}
                {text('email', t('regOfficeEmail'), {
                  type: 'email',
                  required: true,
                })}
                {text('website', t('regOfficeWebsite'))}
                {text('quotationEmail', t('regInsQuotationEmail'), {
                  type: 'email',
                  required: true,
                })}
                {text('claimsEmail', t('regInsClaimsEmail'), {
                  type: 'email',
                  required: true,
                })}
              </div>
              {/* THE THIRTEEN FIELDS THAT ARE NOT HERE, SAID OUT LOUD. An absent field reads as an
                  oversight; a stated absence reads as a decision — and this one is decision 63. */}
              <p style={noteStyle} data-testid="office-scoped-note">
                {t('regInsPublishedChannelsNote')}
              </p>
            </fieldset>
            ),
          },
          {
            label: t('regInsSectionIntegration'),
            content: (
            <fieldset style={sectionStyle}>
              <legend style={legendStyle}>{t('regInsSectionIntegration')}</legend>
              <div style={fieldRow}>
                <label style={{ display: 'block' }}>
                  <span style={{ display: 'block', fontSize: '0.9rem' }}>
                    {t('regInsIntegrationMethod')}
                  </span>
                  <select
                    name="integrationMethod"
                    data-field="integrationMethod"
                    value={form.integrationMethod}
                    onChange={(e) => set('integrationMethod')(e.target.value)}
                    style={fullWidthControlStyle}
                  >
                    <option value="EMAIL">
                      {t(ENUM_LABEL.IntegrationMethod.EMAIL)}
                    </option>
                    <option value="PORTAL">
                      {t(ENUM_LABEL.IntegrationMethod.PORTAL)}
                    </option>
                    <option value="API">
                      {t(ENUM_LABEL.IntegrationMethod.API)}
                    </option>
                    <option value="MANUAL">
                      {t(ENUM_LABEL.IntegrationMethod.MANUAL)}
                    </option>
                  </select>
                </label>
                {text('apiEndpoint', t('regInsApiEndpoint'))}
              </div>
              <p style={noteStyle} data-testid="api-endpoint-hint">
                {t('regInsApiEndpointHint')}
              </p>
            </fieldset>
            ),
          },
          {
            label: t('regInsSectionBanking'),
            content: (
            <fieldset style={sectionStyle}>
              <legend style={legendStyle}>{t('regInsSectionBanking')}</legend>
              <div style={fieldRow}>
                {picker('bankId', t('regOfficeBank'), reference?.banks ?? [])}
                {text('iban', t('regOfficeIban'), { required: true })}
              </div>
              <p style={noteStyle}>{t('regOfficeIbanNote')}</p>
            </fieldset>
            ),
          },
          {
            label: t('regInsSectionPlatform'),
            content: (
            <fieldset style={sectionStyle}>
              <legend style={legendStyle}>{t('regInsSectionPlatform')}</legend>
              <div style={fieldRow}>
                {text('subdomain', t('regOfficeSubdomain'), { required: true })}
              </div>
              <p style={noteStyle}>{t('regOfficeSubdomainHint')}</p>
            </fieldset>
            ),
          },
          ]}
        />
      </Form>
    </main>
  );
}
