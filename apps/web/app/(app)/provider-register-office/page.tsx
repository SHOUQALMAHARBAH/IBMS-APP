'use client';

import { type CSSProperties, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FormWizard } from '../../../components/ui/FormWizard';
import { wizardControlsStyle } from '../../../components/ui/design-system.styles';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatMoney } from '../../../lib/i18n/format';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { Button, ErrorState, Form, Note, PageHeader } from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { asIdentifierCode } from '../../../lib/provider/identifier-code';
import { SelectedValueDescription } from '../../../components/ui/SelectedValueDescription';
import { DateInput } from '../../../components/ui';
import {
  loadIndependently,
  namedFailures,
} from '../../../lib/load-independently';
import {
  getReferenceData,
  listStandardInsuranceLines,
  registerBrokerageOffice,
  type InsuranceLineOption,
  type ReferenceData,
  type ReferenceRow,
  type RegisteredOffice,
} from '../../../lib/provider/office-registration-api';
import { useFieldErrors } from '../../../lib/i18n/use-field-errors';
import {
  listInsurerMasters,
  type InsurerMaster,
} from '../../../lib/insurer/insurer-master-api';
import { legalDisplayName } from '../../../lib/i18n/names';
import { Select } from '../../../components/ui/Select';
import { PaperUpload } from '../../../components/paper/PaperUpload';
import { SaveWithPaperLabel } from '../../../components/ui/save-with-paper';

/**
 * MODULE 0-ب ITEM (d) — THE REGISTRATION SCREEN, SECTIONED BY THE DICTIONARY'S OWN GROUPS.
 *
 * Seven sections in the broker sheet's own order: basic identity, licence, address and contact, key
 * people, regulatory guarantees, banking, and the platform's own addressing. Following the
 * dictionary rather than regrouping by what is convenient to render is deliberate — the person
 * filling this in has the sheet or the certificate in front of them, and a form that reorders the
 * fields makes them hunt.
 *
 * ## THREE THINGS THIS SCREEN DOES NOT ASK FOR, AND SAYS SO
 *
 * Licence STATUS, the licensed TYPES, and who created the record. Each has a one-line note where the
 * field would have been, because an absent field reads as an oversight and a stated absence reads as
 * a decision — and all three are decisions (71, 67, and "a caller who could set created_by could
 * attribute the registration of a tenant to somebody else").
 *
 * ## WHAT IT WARNS ABOUT AND NEVER BLOCKS
 *
 * Capital below art. 4/a's summed requirement, and an expiry that is not a 31 December. Both appear
 * AFTER a successful registration, on the result panel, because both are facts about the office that
 * was just created rather than reasons to refuse it. The office arrives holding a licence the CBJ has
 * already granted; refusing it on our own arithmetic would leave a licensed brokerage unable to exist
 * on the platform at all.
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
/*
 * THE THREE SHAPES EVERY FIELD ON THIS FORM REPEATS, hoisted 2026-12-05.
 *
 * Each was written inline FIVE times — `fieldBlockStyle` on every label, `fieldLabelStyle` on
 * every label's caption, `fieldControlStyle` on every input and select. `check:inline-styles`
 * counts object literals in JSX and this file carried 18 of them; closure B item 22 added four
 * more (the field-error line and the new insurer picker) and the ratchet refused the batch.
 *
 * ⛔ THE BUDGET WAS NOT RAISED. Hoisting is the repair that gate's own text names, and it takes
 * the file DOWN rather than back to level: one home for three shapes the form states fifteen
 * times, so the next field added here costs nothing.
 */
const fieldBlockStyle: CSSProperties = { display: 'block' };
const fieldLabelStyle: CSSProperties = { display: 'block', fontSize: '0.9rem' };
const fieldControlStyle: CSSProperties = { width: '100%' };
/** The sentence under a field that the server refused — closure B item 22. */
const fieldErrorStyle: CSSProperties = {
  display: 'block',
  fontSize: '0.85rem',
  color: 'var(--danger-ink)',
};

const noteStyle: CSSProperties = {
  fontSize: '0.85rem',
  color: 'var(--ink-muted)',
  margin: '0.25rem 0 0.75rem',
};

type Form = Record<string, string>;

const EMPTY: Form = {
  code: '',
  legalNameAr: '',
  legalName: '',
  tradeName: '',
  legalFormId: '',
  nationalEstablishmentNo: '',
  commercialRegistrationNo: '',
  commercialRegistrationDate: '',
  taxNumber: '',
  brokerageKind: 'DIRECT',
  brokerKind: 'CORPORATE',
  licenseNumber: '',
  licensingAuthorityId: '',
  licenseIssuedAt: '',
  licenseExpiresAt: '',
  certificatePaperId: '',
  certificatePaperName: '',
  premisesTenurePaperId: '',
  premisesTenurePaperName: '',
  associationMembershipPaperId: '',
  associationMembershipPaperName: '',
  countryId: '',
  cityId: '',
  address: '',
  phone: '',
  email: '',
  website: '',
  generalManagerName: '',
  complianceOfficerName: '',
  complianceOfficerEmail: '',
  complianceOfficerPhone: '',
  bankGuaranteeNo: '',
  bankGuaranteeBankId: '',
  bankGuaranteeAmount: '',
  bankGuaranteeExpiry: '',
  piPolicyNumber: '',
  piInsurerName: '',
  piCoverageLimit: '',
  piExpiresAt: '',
  paidUpCapital: '',
  bankId: '',
  iban: '',
  currencyId: '',
  subdomain: '',
};

export default function RegisterBrokerageOfficePage() {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const router = useRouter();
  const [reference, setReference] = useState<ReferenceData | null>(null);
  const [lines, setLines] = useState<InsuranceLineOption[]>([]);
  const [form, setForm] = useState<Form>(EMPTY);
  const [selectedLines, setSelectedLines] = useState<string[]>([]);
  const [insurerMasters, setInsurerMasters] = useState<InsurerMaster[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  /*
   * Closure B item 22 — the two fields her item names, and ONLY those two. Each label is HERS
   * (`regOfficePiLimit`, `regOfficeIban`) and goes into the «{الخانة}» slot of her own ratified
   * sentence: `matches` → #17 `errFormat` for the JOD amount, `isLength` → #5/#6/#7
   * `errLengthBetween` for the 15-34 character IBAN. ⛔ No new word on either side.
   */
  /**
   * 🔴 ONE LABEL MAP — WALK 2 ROW 53.
   *
   *   > «والجملة نفسها غلط: «أكمل هذه الخانة» والخانة مليانة؛ المطلوب حروف كبيرة»
   *
   * ⚠️ THE SENTENCE WAS RIGHT ABOUT THE RULE IT COULD SEE. `@Matches(/^[A-Z0-9][A-Z0-9_-]*$/)`
   * on `code` fails as `matches`, which `BY_RULE` maps to `errFormat` — «صيغة {الخانة} غير
   * صحيحة.» — and that sentence NEEDS A LABEL. `fieldSentence` has one branch for a sentence
   * whose label is missing, and it returns `errRequiredUnnamed`: «أكمل هذه الخانة.»
   *
   * 🔴 AND THE LABEL WAS MISSING BECAUSE THIS SCREEN HELD TWO MAPS. `Form` was given
   * twenty-six labels for the BROWSER's refusals, and `useFieldErrors` — which renders the
   * SERVER's — was given two: `piCoverageLimit` and `iban`. So twenty-four fields refused by
   * the api were told «complete this field» on a field they had completed.
   *
   * ⟶ ONE MAP, read by both. ⛔ `useMemo` rather than a module constant: every value is a
   *   `t()` call and the map has to follow the reader's language.
   */
  const fieldLabels = useMemo(
    () => ({
              code: t('regOfficeCode'),
              legalNameAr: t('regOfficeLegalNameAr'),
              legalName: t('regOfficeLegalNameEn'),
              tradeName: t('regOfficeTradeName'),
              commercialRegistrationNo: t('regOfficeCrNo'),
              commercialRegistrationDate: t('regOfficeCrDate'),
              taxNumber: t('regOfficeTaxNo'),
              licenseNumber: t('regOfficeLicenseNo'),
              licenseIssuedAt: t('regOfficeLicenseIssuedAt'),
              licenseExpiresAt: t('regOfficeLicenseExpiresAt'),
              certificatePaperId: t('m7PaperCertificate'),
              premisesTenurePaperId: t('m7PaperPremises'),
              associationMembershipPaperId: t('m7PaperAssociation'),
              address: t('regOfficeAddress'),
              phone: t('regOfficePhone'),
              email: t('regOfficeEmail'),
              website: t('regOfficeWebsite'),
              generalManagerName: t('regOfficeGmName'),
              bankGuaranteeNo: t('regOfficeBankGuaranteeNo'),
              bankGuaranteeAmount: t('regOfficeBankGuaranteeAmount'),
              bankGuaranteeExpiry: t('regOfficeBankGuaranteeExpiry'),
              piPolicyNumber: t('regOfficePiPolicyNo'),
              piInsurerName: t('regOfficePiInsurerName'),
              piCoverageLimit: t('regOfficePiLimit'),
              piExpiresAt: t('regOfficePiExpiry'),
              paidUpCapital: t('regOfficePaidUpCapital'),
              iban: t('regOfficeIban'),
              subdomain: t('regOfficeSubdomain'),
    }),
    [t],
  );

  /*
   * 🔴 THE SAME MAP THE BROWSER'S HALF USES — WALK 2 ROW 53. It was two entries of
   * twenty-six, so a server refusal on any other field fell to `errRequiredUnnamed` («أكمل هذه
   * الخانة.») on a field the reader had filled. See `fieldLabels` below for the whole argument.
   */
  const errors = useFieldErrors(fieldLabels);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<RegisteredOffice | null>(null);

  const canRegister = hasPermission(user, 'provider.office.register');

  /** The row's own language. A reference list carries both scripts and the reader gets theirs. */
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
        /*
         * 🔴 CLOSURE B ITEM 22 — the registered companies, for the professional-indemnity issuer.
         *
         * Through `loadIndependently` like the other two, which is the property that paragraph
         * above is about: if this one read fails the rest of the form still loads and the reader
         * is told WHICH list is missing. ⛔ A combined read would cost a whole registration for a
         * list that fills one box.
         */
        {
          key: 'insurerMasters',
          label: t('regOfficeListInsurers'),
          load: listInsurerMasters,
        },
      ]);
      if (values.reference) setReference(values.reference as ReferenceData);
      if (values.lines) setLines(values.lines as InsuranceLineOption[]);
      if (values.insurerMasters)
        setInsurerMasters(values.insurerMasters as InsurerMaster[]);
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
        <PageHeader title={t('regOfficeHeading')} />
        <p role="status">
          {permissionRefusal(
            t,
            'regOfficeRefusalAct',
            'provider.office.register',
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

  /*
   * 🔴 CLOSURE B ITEM 22 — THE FIELD SAYS WHAT IS WRONG WITH IT, IN ARABIC.
   *
   * Her item names two: «رسائل `piCoverageLimit` و`iban` إنجليزية». MEASURED first, and the state
   * was worse than English prose rather than better: `refusalSentence` sends an UNCODED 422 to
   * `default:` → her #32 «حدث خطأ ما — حاول مرة أخرى.», so the api's English never reached the
   * screen AND neither did the fact. A broker who typed a four-decimal coverage limit or a
   * 12-character IBAN was told something had gone wrong and not what.
   *
   * ⟶ Decision 172's own answer «أ»: the sentence goes under the field that is wrong, through
   * `useFieldErrors`. ⛔ AND NO ARABIC IS WRITTEN — `errFormat` and `errLengthBetween` are her
   * ratified sentences and `regOfficePiLimit` / `regOfficeIban` are her ratified labels, so both
   * come out of the dictionary with her label in the slot.
   *
   * ⚠️ ONLY THE FIELDS IN THE LABELS MAP get their own sentence; the other 45 keep the banner they
   * have today. That is safe rather than partial: `render()` refuses to name an unlabelled field
   * and returns the generic sentence, «because «قيمة customerId غير صحيحة.» would put a column
   * name on the screen, which is the one thing decision 172 forbids outright».
   */
  const text = (
    key: string,
    label: string,
    // MESSAGE 74 ROW 7j — a CLOSED union, so `tsc` is what keeps `date` out of the
    // fallback branch below rather than a comment somebody has to re-check.
    opts: {
      type?: 'text' | 'email' | 'number' | 'tel' | 'date';
      required?: boolean;
    } = {},
  ) => {
    const fieldError = errors.fieldError(key);
    return (
      <label key={key} style={fieldBlockStyle}>
        <span style={fieldLabelStyle}>{label}</span>
        {/*
            🔴 A COMPUTED `type` IS STILL A NATIVE DATE INPUT — message 74 row 7j, found in the
            CAPTURE. This helper rendered `type={opts.type ?? 'text'}`, so five date fields on
            this screen shipped as raw `<input type="date">` and drew the browser's own
            `mm/dd/yyyy` on an Arabic page. ⚠️ `check:native-date-inputs` is at budget ZERO and
            reported ZERO, because it matches a LITERAL `type="date"` and the type here is an
            expression — a gate blind to the one shape this screen uses.
          */}
        {opts.type === 'date' ? (
          <DateInput
            name={key}
            data-field={key}
            required={opts.required ?? false}
            value={form[key]}
            onChange={(e) => set(key)(e.target.value)}
            style={fieldControlStyle}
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
            style={fieldControlStyle}
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={fieldError ? `${key}-error` : undefined}
          />
        )}
        {fieldError ? (
          <span
            id={`${key}-error`}
            role="alert"
            data-field-error={key}
            style={fieldErrorStyle}
          >
            {fieldError}
          </span>
        ) : null}
      </label>
    );
  };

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
      formAddress="/provider-register-office"
      testId={`provider-${key}`}
    />
  );

  const picker = (
    key: string,
    label: string,
    rows: ReferenceRow[],
    required = true,
  ) => (
    <label key={key} style={fieldBlockStyle}>
      <span style={fieldLabelStyle}>{label}</span>
      <Select
        name={key}
        data-field={key}
        required={required}
        value={form[key]}
        onChange={(e) => set(key)(e.target.value)}
        style={fieldControlStyle}
      >
        <option value="">—</option>
        {rows.map((row) => (
          <option key={row.id} value={row.id}>
            {nameOf(row)}
          </option>
        ))}
      </Select>
      {/* The chosen value's own Arabic description. See the component for why it is here and not
          beside the label: the belief that a choice matters forms when the choice is made. */}
      <SelectedValueDescription
        rows={rows}
        selectedId={form[key]}
        field={key}
      />
    </label>
  );

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    // Clears the banner AND every per-field sentence, in one call.
    errors.clear();
    try {
      const optional = (key: string) =>
        form[key].trim() === '' ? undefined : form[key].trim();
      const registered = await registerBrokerageOffice({
        code: form.code.trim(),
        legalName: form.legalName.trim(),
        legalNameAr: form.legalNameAr.trim(),
        tradeName: optional('tradeName'),
        legalFormId: form.legalFormId,
        nationalEstablishmentNo: form.nationalEstablishmentNo.trim(),
        commercialRegistrationNo: form.commercialRegistrationNo.trim(),
        commercialRegistrationDate: optional('commercialRegistrationDate'),
        taxNumber: form.taxNumber.trim(),
        subdomain: form.subdomain.trim(),
        brokerageKind: form.brokerageKind as 'DIRECT' | 'REINSURANCE',
        brokerKind: form.brokerKind as 'NATURAL_PERSON' | 'CORPORATE',
        licenseNumber: form.licenseNumber.trim(),
        licensingAuthorityId: form.licensingAuthorityId,
        licenseIssuedAt: form.licenseIssuedAt,
        licenseExpiresAt: form.licenseExpiresAt,
        certificatePaperId: form.certificatePaperId,
        licensedLineIds: selectedLines,
        premisesTenurePaperId: optional('premisesTenurePaperId'),
        associationMembershipPaperId: optional('associationMembershipPaperId'),
        countryId: form.countryId,
        cityId: form.cityId,
        address: form.address.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        website: optional('website'),
        generalManagerName: form.generalManagerName.trim(),
        complianceOfficerName: form.complianceOfficerName.trim(),
        complianceOfficerEmail: form.complianceOfficerEmail.trim(),
        complianceOfficerPhone: optional('complianceOfficerPhone'),
        bankGuaranteeNo: optional('bankGuaranteeNo'),
        bankGuaranteeBankId: optional('bankGuaranteeBankId'),
        bankGuaranteeAmount: optional('bankGuaranteeAmount'),
        bankGuaranteeExpiry: optional('bankGuaranteeExpiry'),
        piPolicyNumber: form.piPolicyNumber.trim(),
        piInsurerName: form.piInsurerName.trim(),
        piCoverageLimit: form.piCoverageLimit.trim(),
        piExpiresAt: form.piExpiresAt,
        paidUpCapital: optional('paidUpCapital'),
        bankId: form.bankId,
        iban: form.iban.trim(),
        currencyId: form.currencyId,
      });
      setResult(registered);
      setForm(EMPTY);
      setSelectedLines([]);
    } catch (error) {
      // The SERVER'S OWN SENTENCE, never a generic one. Four different refusals reach here and each
      // names what to do about it — a screen that replaced them with "could not register" would make
      // a duplicate establishment number indistinguishable from an art. 3/a breach.
      /*
       * ⚠️ `errors.capture` RATHER THAN `actionErrorText`, AND `submitError` IS GONE WITH IT — it
       * does both halves: it fills the per-field sentences the boxes render and it sets the banner
       * from the same error, so the line above the form and the lines under the fields cannot
       * disagree about one refusal. Keeping a second piece of state for the banner would be two
       * answers to one question. The four domain refusals this screen's old comment names still
       * reach the banner, because `capture` falls through to `refusalSentence` for anything that is
       * not a field failure.
       */
      errors.capture(error, 'regOfficeLoadError');
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <main style={pageStackStyle}>
        <PageHeader title={t('regOfficeSuccessHeading')} />
        <p data-testid="registered-office">
          {result.legalNameAr} · {result.legalName} ({result.code})
        </p>
        <p data-testid="administrator-grants">
          {t('regOfficeSuccessAdministrator', {
            count: String(result.administratorGrantCount),
          })}
        </p>
        <p data-testid="licensed-types">
          {t('regOfficeSuccessTypes', {
            types: result.licensedTypes.map((type) => t(ENUM_LABEL.InsuranceLineCategory[type])).join(language === 'AR' ? '، ' : ', '),
          })}
        </p>

        {/*
         * DECISION 88 — THE MARKER. It NAMES what is missing and never counts it, and every word of
         * it states what THIS SYSTEM holds. It is forbidden to say or imply that the office fails
         * art. 10/a: an office licensed by the Central Bank has already submitted these documents to
         * the regulator, so our not holding a copy is OUR gap. A marker worded the other way would be
         * the system making a false regulatory finding against a compliant office.
         *
         * It GATES NOTHING — not sign-in, not role creation, not anything. A marker and a report.
         */}
        <section style={sectionStyle} data-testid="registration-pack">
          <h2>{t('regOfficePackHeading')}</h2>
          {result.registrationPack.complete ? (
            <p role="status" data-testid="registration-pack-complete">
              {t('regOfficePackComplete')}
            </p>
          ) : (
            <>
              <p role="status" data-testid="registration-pack-missing">
                {t('regOfficePackMissingIntro')}{' '}
                {result.registrationPack.missing
                  .map((key) =>
                    key === 'premisesTenure'
                      ? t('regOfficePackPremisesTenure')
                      : t('regOfficePackAssociation'),
                  )
                  .join(' · ')}{' '}
                — {t('regOfficePackNotHeld')}
              </p>
              <p style={noteStyle} data-testid="registration-pack-scope">
                {t('regOfficePackScope')}
              </p>
            </>
          )}
        </section>

        <section style={sectionStyle} data-testid="capital-assessment">
          <h2>{t('regOfficePaidUpCapital')}</h2>
          {/* On the RESULT panel too, where the figure is a statement about an office that now
              exists. A caveat shown only on the form would vanish at exactly the point the number
              starts being quoted. */}
          <p role="status" data-testid="capital-counting-unit-unverified">
            {t('rcCapitalCountingUnitUnverified')}
          </p>
          <p>
            {t('regOfficeCapitalRequired')}:{' '}{formatMoney(result.capital.requiredCapital, language)}
          </p>
          {/* THREE STATES, NOT TWO. "Nobody typed a figure" and "the figure is short" are different
              facts about an office, and the second is an accusation the first does not support. */}
          {result.capital.capitalIsUnrecorded ? (
            <p role="status" data-testid="capital-unrecorded">
              {t('regOfficeCapitalUnrecorded')}
            </p>
          ) : (
            <>
              <p>
                {t('regOfficeCapitalRecorded')}:{' '}{formatMoney(result.capital.paidUpCapital, language)}
              </p>
              {!result.capital.meetsRequirement && (
                <p role="status" data-testid="capital-short">
                  {t('regOfficeCapitalShort')} ({t('regOfficeCapitalShortfall')}:{' '}
                  {formatMoney(result.capital.shortfall, language)})
                </p>
              )}
            </>
          )}
        </section>

        {!result.expiryIsEndOfCalendarYear && (
          <p role="status" data-testid="expiry-not-year-end">
            {t('regOfficeExpiryNotYearEnd')}
          </p>
        )}
        {result.expiryMatchesThreeYearTerm === false && (
          <p role="status" data-testid="expiry-not-three-years">
            {t('regOfficeExpiryNotThreeYears')}
          </p>
        )}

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
            {t('regOfficeRegisterAnother')}
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main style={pageStackStyle}>
      <PageHeader title={t('regOfficeHeading')} />
      <p>{t('regOfficeIntro')}</p>
      <p role="status" data-testid="tenant-warning">
        {t('regOfficeTenantWarning')}
      </p>

      {loadError && (
        <ErrorState title={loadError} data-testid="reference-load-error" />
      )}

      {/* WALK 37 — `Form`, so an empty required box gets «{الخانة} مطلوبة.» and not the
          browser's «Please fill out this field». ⚠️ The map is every field this screen DRAWS,
          taken from the `text(name, label)` call sites it is built from, so a field added
          through that helper is named here or the sentence falls back to the generic one. */}
      <Form
        labels={fieldLabels}
        /*
         * 🔴 WALK 2 ROW 53 — THE SERVER'S SENTENCE REACHES THE FIELD THROUGH `Form` NOW.
         *
         * `Field`'s own rule is that a server refusal WINS over anything the browser could
         * know, and `useFieldError` implements it — `ctx.serverError?.(name) ?? ctx.errors[name]`.
         * ⛔ That resolver was never supplied here, so the precedence existed and had nothing
         * to order: the two stores reached the screen by two different routes and the wizard
         * could see only one of them.
         */
        serverError={errors.fieldError}
        onValidSubmit={onSubmit}
      >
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
        {errors.banner ? (
          <Note tone="warning" role="alert" data-testid="submit-error">
            {errors.banner}
          </Note>
        ) : null}
        <FormWizard
          labels={{
            pathLabel: t('regOfficeHeading'),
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
            {submitting ? t('regOfficeSubmitting') : t('regOfficeSubmit')}
            </SaveWithPaperLabel>
            </Button>
          )}
          steps={[
          {
            label: t('regOfficeSectionIdentity'),
            content: (
            <fieldset style={sectionStyle}>
              <legend style={legendStyle}>{t('regOfficeSectionIdentity')}</legend>
              <div style={fieldRow}>
                {text('code', t('regOfficeCode'), { required: true })}
                {text('legalNameAr', t('regOfficeLegalNameAr'), { required: true })}
                {text('legalName', t('regOfficeLegalNameEn'), { required: true })}
                {text('tradeName', t('regOfficeTradeName'))}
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
                {text('commercialRegistrationDate', t('regOfficeCrDate'), {
                  type: 'date',
                })}
                {text('taxNumber', t('regOfficeTaxNo'), { required: true })}
              </div>
            </fieldset>
            ),
          },
          {
            label: t('regOfficeSectionLicence'),
            content: (
            <fieldset style={sectionStyle}>
              <legend style={legendStyle}>{t('regOfficeSectionLicence')}</legend>
              <div style={fieldRow}>
                <label style={fieldBlockStyle}>
                  <span style={fieldLabelStyle}>{t('regOfficeBrokerageKind')}</span>
                  <Select
                    name="brokerageKind"
                    data-field="brokerageKind"
                    value={form.brokerageKind}
                    onChange={(e) => set('brokerageKind')(e.target.value)}
                    style={fieldControlStyle}
                  >
                    <option value="DIRECT">
                      {t(ENUM_LABEL.BrokerageKind.DIRECT)}
                    </option>
                    <option value="REINSURANCE">
                      {t(ENUM_LABEL.BrokerageKind.REINSURANCE)}
                    </option>
                  </Select>
                  {/*
                   * DECLARED ON SCREEN, because the field is collected and carries no consequence.
                   * No guard reads it, and this product holds no text for reinsurance brokerage — so
                   * a reader choosing REINSURANCE must not believe the system will treat the office
                   * differently. Saying so here is the same rule as the derived-status note above: an
                   * unstated absence reads as a feature, a stated one reads as a decision.
                   */}
                  <span
                    data-testid="brokerage-kind-note"
                    style={{ display: 'block', fontSize: '0.8rem', opacity: 0.85 }}
                  >
                    {t('regOfficeBrokerageKindNote')}
                  </span>
                </label>
                <label style={fieldBlockStyle}>
                  <span style={fieldLabelStyle}>{t('regOfficeBrokerKind')}</span>
                  <Select
                    name="brokerKind"
                    data-field="brokerKind"
                    value={form.brokerKind}
                    onChange={(e) => set('brokerKind')(e.target.value)}
                    style={fieldControlStyle}
                  >
                    <option value="CORPORATE">
                      {t(ENUM_LABEL.BrokerKind.CORPORATE)}
                    </option>
                    <option value="NATURAL_PERSON">
                      {t(ENUM_LABEL.BrokerKind.NATURAL_PERSON)}
                    </option>
                  </Select>
                </label>
                {text('licenseNumber', t('regOfficeLicenseNo'), { required: true })}
                {picker(
                  'licensingAuthorityId',
                  t('regOfficeLicensingAuthority'),
                  reference?.licensingAuthorities ?? [],
                )}
                {text('licenseIssuedAt', t('regOfficeLicenseIssuedAt'), {
                  type: 'date',
                  required: true,
                })}
                {text('licenseExpiresAt', t('regOfficeLicenseExpiresAt'), {
                  type: 'date',
                  required: true,
                })}
                {paper('certificatePaper', t('m7PaperCertificate'), true)}
              </div>

              <fieldset>
                <legend>{t('regOfficeLicensedLines')}</legend>
                <p style={noteStyle}>{t('regOfficeLicensedLinesHint')}</p>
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

              {/* A STATED ABSENCE, not a missing field. Decision 71: licence status is derived and has
                  no column, and a form that simply omitted it would read as an oversight. */}
              <p style={noteStyle} data-testid="status-derived-note">
                {t('regOfficeStatusDerivedNote')}
              </p>
            </fieldset>
            ),
          },
          {
            label: t('regOfficeSectionAddress'),
            content: (
            <fieldset style={sectionStyle}>
              <legend style={legendStyle}>{t('regOfficeSectionAddress')}</legend>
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
              </div>
            </fieldset>
            ),
          },
          {
            label: t('regOfficeSectionPeople'),
            content: (
            <fieldset style={sectionStyle}>
              <legend style={legendStyle}>{t('regOfficeSectionPeople')}</legend>
              <p style={noteStyle}>{t('regOfficePeopleNote')}</p>
              <div style={fieldRow}>
                {text('generalManagerName', t('regOfficeGmName'), {
                  required: true,
                })}
                {text(
                  'complianceOfficerName',
                  t('regOfficeComplianceOfficerName'),
                  {
                    required: true,
                  },
                )}
                {text(
                  'complianceOfficerEmail',
                  t('regOfficeComplianceOfficerEmail'),
                  { type: 'email', required: true },
                )}
                {text(
                  'complianceOfficerPhone',
                  t('regOfficeComplianceOfficerPhone'),
                )}
              </div>
            </fieldset>
            ),
          },
          {
            label: t('regOfficeSectionGuarantees'),
            content: (
            <fieldset style={sectionStyle}>
              <legend style={legendStyle}>{t('regOfficeSectionGuarantees')}</legend>
              <p style={noteStyle} data-testid="guarantee-note">
                {t('regOfficeGuaranteeNote')}
              </p>
              <div style={fieldRow}>
                {text('bankGuaranteeNo', t('regOfficeBankGuaranteeNo'))}
                {picker(
                  'bankGuaranteeBankId',
                  t('regOfficeBankGuaranteeBank'),
                  reference?.banks ?? [],
                  false,
                )}
                {text('bankGuaranteeAmount', t('regOfficeBankGuaranteeAmount'))}
                {text('bankGuaranteeExpiry', t('regOfficeBankGuaranteeExpiry'), {
                  type: 'date',
                })}
              </div>
              <p style={noteStyle} data-testid="pi-note">
                {t('regOfficePiNote')}
              </p>
              <div style={fieldRow}>
                {text('piPolicyNumber', t('regOfficePiPolicyNo'), {
                  required: true,
                })}
                {/*
                  🔴 CLOSURE B ITEM 22 — CHOSEN FROM THE REGISTERED COMPANIES, NOT TYPED.
                  «مُصدِر التأمين المهني كتابة حرّة مع وجود قائمة الشركات» — a free-text box beside a
                  list that exists. It was text, with a documented reason: «the office's PI insurer is
                  a company on the broker's own books, and at registration the office has no books».
                  ⚠️ TRUE OF THE WRONG LIST. That reasoning is about the tenant-scoped `Insurer` table,
                  which indeed does not exist yet for an office being created — and the GLOBAL
                  `InsurerMaster` registry, which the platform operator maintains and which this same
                  operator populates through `/provider-register-insurer`, does. Measured: 9 rows on
                  dev, 3 on db-test.

                  ⛔ THE STORED VALUE IS STILL THE NAME. `ProfessionalIndemnityPolicy.insurerName` is a
                  NOT NULL string that predates this module by a year; an FK would be a schema change
                  to a model whose own docblock explains why it holds text. So the OPTION's value is
                  the registry's `legalName` and nothing about the wire changed.

                  ⚠️ AND THE BOX FALLS BACK TO FREE TEXT WHEN THE REGISTRY IS EMPTY OR DID NOT LOAD.
                  A `<select>` with no options is a required field nobody can satisfy, which would
                  block every office registration behind one list read — the exact failure
                  `loadIndependently` exists upstairs to prevent.
                */}
                {insurerMasters.length === 0 ? (
                  text('piInsurerName', t('regOfficePiInsurerName'), {
                    required: true,
                  })
                ) : (
                  <label key="piInsurerName" style={fieldBlockStyle}>
                    <span style={fieldLabelStyle}>
                      {t('regOfficePiInsurerName')}
                    </span>
                    <Select
                      name="piInsurerName"
                      data-field="piInsurerName"
                      required
                      value={form.piInsurerName}
                      onChange={(e) => set('piInsurerName')(e.target.value)}
                      style={fieldControlStyle}
                    >
                      <option value="">—</option>
                      {insurerMasters.map((m) => (
                        <option key={m.id} value={m.legalName}>
                          {legalDisplayName(m, language)}
                        </option>
                      ))}
                    </Select>
                  </label>
                )}
                {text('piCoverageLimit', t('regOfficePiLimit'), { required: true })}
                {text('piExpiresAt', t('regOfficePiExpiry'), {
                  type: 'date',
                  required: true,
                })}
              </div>
              <p style={noteStyle} data-testid="capital-note">
                {t('regOfficeCapitalNote')}
              </p>
              {/* The SAME key as `/regulatory-compliance`, not a second sentence: one unsettled fact, one
                  wording. Both screens display a figure computed from the same function, so a reader
                  moving between them must not meet two different accounts of how settled it is. */}
              <p style={noteStyle} data-testid="capital-counting-unit-unverified">
                {t('rcCapitalCountingUnitUnverified')}
              </p>
              <div style={fieldRow}>
                {text('paidUpCapital', t('regOfficePaidUpCapital'))}
              </div>
            </fieldset>
            ),
          },
          {
            label: t('regOfficeSectionBanking'),
            content: (
            <fieldset style={sectionStyle}>
              <legend style={legendStyle}>{t('regOfficeSectionBanking')}</legend>
              <div style={fieldRow}>
                {picker('bankId', t('regOfficeBank'), reference?.banks ?? [])}
                {text('iban', t('regOfficeIban'), { required: true })}
                {picker(
                  'currencyId',
                  t('regOfficeCurrency'),
                  reference?.currencies ?? [],
                )}
              </div>
              <p style={noteStyle}>{t('regOfficeIbanNote')}</p>
            </fieldset>
            ),
          },
          {
            label: t('regOfficeSectionPack'),
            content: (
            <fieldset style={sectionStyle}>
              <legend style={legendStyle}>{t('regOfficeSectionPack')}</legend>
              {/* DECISION 88 — BOTH OPTIONAL. Absence does not block the save; it makes the derived
                  registration pack incomplete, and the marker on the result panel names what is missing
                  in words that state what WE hold. */}
              <p style={noteStyle} data-testid="registration-pack-note">
                {t('regOfficePackNote')}
              </p>
              <div style={fieldRow}>
                {paper('premisesTenurePaper', t('m7PaperPremises'))}
                {paper('associationMembershipPaper', t('m7PaperAssociation'))}
              </div>
            </fieldset>
            ),
          },
          {
            label: t('regOfficeSectionPlatform'),
            content: (
            <fieldset style={sectionStyle}>
              <legend style={legendStyle}>{t('regOfficeSectionPlatform')}</legend>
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
