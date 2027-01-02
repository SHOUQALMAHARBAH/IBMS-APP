'use client';

import {
  type CSSProperties,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import { FormWizard } from '../../../components/ui/FormWizard';
import { wizardControlsStyle } from '../../../components/ui/design-system.styles';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { Button, ErrorState, Form, Note, PageHeader, PickList } from '../../../components/ui';
import { FieldError } from '../../../components/ui/Field';
import { useFieldErrors } from '../../../lib/i18n/use-field-errors';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { asIdentifierCode } from '../../../lib/provider/identifier-code';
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
import { ApiError } from '../../../lib/auth/api-client';
import { Select } from '../../../components/ui/Select';
import { PaperUpload } from '../../../components/paper/PaperUpload';
import { SaveWithPaperLabel } from '../../../components/ui/save-with-paper';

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
/** ⚠️ It floats, or the browser draws a legend ACROSS the frame's own line, where the steps stand. */
const legendStyle: CSSProperties = {
  float: 'inline-start',
  width: '100%',
  boxSizing: 'border-box',
  fontWeight: 600,
  padding: 'var(--space-2) 0 var(--space-3)',
};
const fieldRow: CSSProperties = {
  clear: 'both',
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
  certificatePaperId: '',
  certificatePaperName: '',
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
  const router = useRouter();
  const [reference, setReference] = useState<ReferenceData | null>(null);
  const [lines, setLines] = useState<InsuranceLineOption[]>([]);
  const [form, setForm] = useState<FormValues>(EMPTY);
  const [selectedLines, setSelectedLines] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  /**
   * 🔴 ONE LABEL MAP, AND THIS SCREEN HAD NONE AT ALL — WALK 2 ROW 53.
   *
   * Her row is about the OFFICE wizard and ends «Apply both to the insurer wizard and every other
   * wizard». ⚠️ Measured here: `Form` was given `labels={{ }}` — an EMPTY object — and there was
   * no `useFieldErrors` at all, so a 400 naming `code` reached this screen as a banner above an
   * eight-step wizard, with no field marked and no step revealed. Worse than the office's, which
   * at least marked the box.
   *
   * ⟶ Every field this form DRAWS, taken from its own `text(name, label)` call sites, so a field
   *   added through that helper is named here or its refusal falls to the generic sentence.
   *
   * ⛔ `useMemo` rather than a module constant: every value is a `t()` call.
   */
  const fieldLabels = useMemo(
    () => ({
      code: t('regInsCode'),
      legalNameAr: t('regOfficeLegalNameAr'),
      legalName: t('regOfficeLegalNameEn'),
      shortName: t('regInsShortName'),
      commercialRegistrationNo: t('regOfficeCrNo'),
      taxNumber: t('regOfficeTaxNo'),
      insurerLicenseNumber: t('regInsLicenseNo'),
      insurerLicenseExpiresAt: t('regInsLicenseExpiry'),
      insurerLicenseIssuedAt: t('regInsLicenseIssued'),
      certificatePaperId: t('m7PaperCertificate'),
      address: t('regOfficeAddress'),
      phone: t('regOfficePhone'),
      email: t('regOfficeEmail'),
      website: t('regOfficeWebsite'),
      quotationEmail: t('regInsQuotationEmail'),
      claimsEmail: t('regInsClaimsEmail'),
      apiEndpoint: t('regInsApiEndpoint'),
      iban: t('regOfficeIban'),
      subdomain: t('regOfficeSubdomain'),
    }),
    [t],
  );

  /*
   * 🔴 THE SERVER'S REFUSALS, PER FIELD — walk 2 row 53. `submitError` STAYS: `capture` falls
   * through to `refusalSentence` for anything that names no field, which is how a duplicate
   * establishment number and an art. 3/a breach still reach the banner above the wizard.
   */
  const errors = useFieldErrors(fieldLabels);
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

  /**
   * 🔴 THE CODE IS UPPER-CASED AS IT IS TYPED — WALK 2 ROW 53.
   *
   * `code` carries `@Matches(/^[A-Z0-9][A-Z0-9_-]*$/)` on the api, whose own message says why it
   * is capitals; the screen left the rule to the server, so a reader who typed a lower-case code
   * filled every box and was refused on press. ⟶ `asIdentifierCode`, which carries the whole
   * argument for why this is a transform and not a refusal, a submit-time fixup or a key filter.
   *
   * ⛔ ONE FIELD AND NOT EVERY FIELD. A name, an address and an email are the reader's own text,
   * and upper-casing any of them would be the screen rewriting what they wrote.
   */
  const set = (key: string) => (value: string) =>
    setForm((f) => ({
      ...f,
      [key]: key === 'code' ? asIdentifierCode(value) : value,
    }));

  const text = (
    key: string,
    label: string,
    // MESSAGE 74 ROW 7j — a CLOSED union; see the office registration screen's twin.
    opts: {
      type?: 'text' | 'email' | 'number' | 'tel' | 'date';
      required?: boolean;
    } = {},
  ) => {
    /*
     * 🔴 WALK 2 ROW 53 — THE REFUSAL IS UNDER THE BOX IT IS ABOUT, and `aria-invalid` is what
     * `FormWizard` reads to reveal the step holding it and to mark the others. ⛔ Without the
     * attribute the wizard is blind: a server refusal fires no `invalid` event, so the attribute
     * is the only trace of it in the DOM.
     */
    const fieldError = errors.fieldError(key);
    return (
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
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? `${key}-error` : undefined}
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
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? `${key}-error` : undefined}
        />
      )}
      {fieldError ? (
        <FieldError id={`${key}-error`}>{fieldError}</FieldError>
      ) : null}
    </label>
    );
  };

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
  /** A paper of the registration. The form keeps its id and its name, like every other box. */
  const paper = (key: string, label: string, required = false) => (
    <PaperUpload
      key={key}
      label={label}
      name={`${key}Id`}
      required={required}
      value={
        form[`${key}Id`]
          ? { id: form[`${key}Id`], fileName: form[`${key}Name`] }
          : null
      }
      onChange={(chosen) => {
        set(`${key}Id`)(chosen?.id ?? '');
        set(`${key}Name`)(chosen?.fileName ?? '');
      }}
      error={errors.fieldError(`${key}Id`)}
      formAddress="/provider-register-insurer"
      testId={`provider-${key}`}
    />
  );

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
    /* 🔴 WALK 2 ROW 53 — the previous attempt's per-field sentences go with its banner. A stale
       mark on a box the reader has since corrected is a lie, and it would also send the wizard
       back to a step that is now fine. */
    errors.clear();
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
        certificatePaperId: form.certificatePaperId,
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
        /*
         * 🔴 WALK 2 ROW 53 — `errors.capture` DOES BOTH HALVES, which `actionErrorText` cannot.
         *
         * It fills the per-FIELD sentences the boxes render AND returns nothing for a refusal
         * that names no field, so `submitError` keeps the banner for the business refusals this
         * screen has always shown. ⛔ A 400 naming `code` used to arrive here as a banner over an
         * eight-step wizard with no field marked — so the reader was told the registration failed
         * and not which of seventy-six boxes was wrong.
         */
        errors.capture(error, 'regOfficeLoadError');
        /*
         * ⛔ AND `setSubmitError(errors.banner)` IS NOT WRITTEN HERE, which the first draft did.
         * `banner` is REACT STATE that `capture` has only just queued — reading it in the same
         * tick returns the PREVIOUS refusal, so the screen would show the last attempt's sentence
         * beside this attempt's marked fields. ⟶ The render below reads `errors.banner` directly.
         */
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
            types: result.licensedCategories.map((type) => t(ENUM_LABEL.InsuranceLineCategory[type])).join(language === 'AR' ? '، ' : ', '),
          })}
        </p>
        <div style={wizardControlsStyle}>
          <Button
            type="button"
            variant="primary"
            onClick={() => router.push(`/provider-offices?invite=${result.id}`)}
            data-testid="invite-first-administrator"
          >
            {t('providerOfficesInviteOpen')}
          </Button>
          <Button type="button" onClick={() => setResult(null)}>
            {t('regInsRegisterAnother')}
          </Button>
        </div>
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
        labels={fieldLabels}
        /* 🔴 WALK 2 ROW 53 — the server's sentence wins over the browser's, which is `Field`'s own
           precedence and had no resolver to order until now. */
        serverError={errors.fieldError}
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
        {/*
          ⚠️ TWO SOURCES, ONE ELEMENT. `submitError` carries the one refusal this screen words
          itself (a company already in the directory) and `errors.banner` carries everything
          `capture` resolved — either the summary line for two or more marked fields, or the
          business refusal for one that names none. ⛔ Never both at once: `capture` clears the
          first and the branch above sets only one of them.
        */}
        {submitError ?? errors.banner ? (
          <Note tone="warning" role="alert" data-testid="submit-error">
            {submitError ?? errors.banner}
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
            /* 🔴 WALK 2 ROW 53 — the mark on a step the server refused a field in. */
            needsCorrecting: t('errStepNeedsCorrecting'),
          }}
          review={{ title: t('c1RegReview'), labels: fieldLabels }}
          submit={(
            <Button type="submit" variant="primary" disabled={submitting}>
            <SaveWithPaperLabel busy={submitting}>
            {submitting ? t('regInsSubmitting') : t('regInsSubmit')}
            </SaveWithPaperLabel>
            </Button>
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
                {paper('certificatePaper', t('m7PaperCertificate'), true)}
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
                  <Select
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
                  </Select>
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
