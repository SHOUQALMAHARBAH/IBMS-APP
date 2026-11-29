'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  addCustomerDocument,
  addUbo,
  checkDuplicateCustomerName,
  createCustomer,
  recordAbandonedDuplicate,
  type Customer,
  type DuplicateNameCheck,
  type DuplicateNameMatch,
  type CustomerDocument,
  type CustomerType,
  type DocumentClassification,
  type LanguagePreference,
  type Ubo,
} from '../../lib/customer/customer-api';
import { startKyc, submitKyc, type KycRecord } from '../../lib/kyc/kyc-api';
import { assertNoPresetSensitiveDefaults } from '../../lib/forms/privacy-by-default';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import { FieldError } from '../ui/Field';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  buttonStyle,
  errorStyle,
  inputStyle,
  labelStyle,
} from '../auth/auth-form.styles';
import {
  fieldStyle,
  formRowStyle,
  sectionStyle,
} from '../lead/lead.styles';
import {
  repeatableRowStyle,
  stepIndicatorStyle,
  stepPillStyle,
  wizardNavStyle,
} from './customer.styles';

// Part 10.6 — "no pre-filled or pre-selected sensitive fields"
// (ibms-brain/meta/lex/sensitive-data-handling.md). The three national-ID/
// contact fields below are the sensitive ones on this form; every one of
// them starts as '' in useState below, and this assertion is the same
// check the backend's own encryption layer is documented as waiting for its
// first real caller (apps/web/lib/forms/privacy-by-default.ts) — this
// wizard is that caller.
/**
 * Today, as `YYYY-MM-DD`, for the two date-of-birth fields' `max`.
 *
 * A module constant rather than a call per render: the database already refuses a
 * future date of birth by CHECK (`Customer_dateOfBirth_not_future`), and the
 * browser refusing it first turns a typo into a correction rather than a 500. One
 * value for the life of the page is right for a `max` on a birth date — nobody
 * fills this form across midnight and needs the bound to move.
 */
const TODAY_ISO = new Date().toISOString().slice(0, 10);

const SENSITIVE_FIELD_NAMES = ['nationalId', 'contactPhone', 'contactEmail'] as const;

type Step = 'type' | 'profile' | 'ubos' | 'documents' | 'review';

const INDIVIDUAL_STEPS: Step[] = ['type', 'profile', 'documents', 'review'];
const CORPORATE_STEPS: Step[] = ['type', 'profile', 'ubos', 'documents', 'review'];

const STEP_LABEL_KEY: Record<Step, TranslationKey> = {
  type: 'customerWizardStepType',
  profile: 'customerWizardStepProfile',
  ubos: 'customerWizardStepUbos',
  documents: 'customerWizardStepDocuments',
  review: 'customerWizardStepReview',
};

const TYPE_LABEL_KEY: Record<CustomerType, TranslationKey> = {
  INDIVIDUAL: 'customerTypeIndividual',
  CORPORATE: 'customerTypeCorporate',
};

const CLASSIFICATION_LABEL_KEY: Record<DocumentClassification, TranslationKey> = {
  CONFIDENTIAL: 'customerWizardClassificationConfidentialOption',
  HIGHLY_CONFIDENTIAL: 'customerWizardClassificationHighlyConfidentialOption',
};

// Runs once per module load against the LITERAL initial-values object this
// form actually starts every field from — never against live state. The
// whole point of "privacy by default" is that the form's OWN starting point
// has nothing pre-filled; checking it here (not inside the submit handler)
// means a real user typing a real national ID before submitting can never
// trip this assertion — only an initial-values object that itself arrives
// pre-populated would.
assertNoPresetSensitiveDefaults(
  { nationalId: '', contactPhone: '', contactEmail: '' },
  SENSITIVE_FIELD_NAMES,
);

export function CustomerOnboardingWizard() {
  const router = useRouter();
  const { t } = useLanguage();
  const [customerType, setCustomerType] = useState<CustomerType | null>(null);
  const steps = useMemo(
    () => (customerType === 'CORPORATE' ? CORPORATE_STEPS : INDIVIDUAL_STEPS),
    [customerType],
  );
  const [stepIndex, setStepIndex] = useState(0);
  const step = steps[stepIndex];

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [kyc, setKyc] = useState<KycRecord | null>(null);
  const [ubos, setUbos] = useState<Ubo[]>([]);
  const [documents, setDocuments] = useState<CustomerDocument[]>([]);

  // Profile form fields — the sensitive three start empty on purpose (see
  // SENSITIVE_FIELD_NAMES above). `legalName` is CORPORATE-only now; an
  // individual's name is captured as the 4 Jordanian national-ID-convention
  // parts below and computed server-side (Part F item #4).
  const [legalName, setLegalName] = useState('');
  const [givenName, setGivenName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [grandfatherName, setGrandfatherName] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [nationalId, setNationalId] = useState('');
  /**
   * THE TWO SCREENING DISCRIMINATORS, collected for the first time.
   *
   * The owner's walk: «مش المفروض نضيف شو الجنسية و البلد و تاريخ الميلاد عشان
   * عملية اعرف عميلك ولا ايش؟ يعني كيف رح تشتغل عملية اعرف عميلك ع الاسم بس؟»
   * — and she is right that it cannot.
   *
   * MEASURED FIRST, and the chain was already complete everywhere else: the
   * columns exist (with a comment saying name-only matching against ~19,000
   * sanctions entries is the single largest source of false positives), the DTO
   * accepts both, the service writes both, `buildScreeningSubjects` passes both,
   * the api returns both and the web's own type declares both. This form was the
   * ONE link where they never arrived — so the control was built end to end and
   * its input was never collected.
   *
   * Proven on the data rather than argued: 839 of 840 individuals carry both,
   * all of them seeded, and the one that carries neither is the record she
   * registered through this form on 2026-10-26.
   *
   * OPTIONAL, deliberately. Whether either is MANDATORY is the owner's decision
   * — a broker may genuinely not hold a date of birth at first contact — so they
   * are collected and not required, and the question is in the register.
   */
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [nationality, setNationality] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [taxRegistrationNumber, setTaxRegistrationNumber] = useState('');
  const [registeredAddress, setRegisteredAddress] = useState('');
  const [natureOfBusiness, setNatureOfBusiness] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [languagePreference, setLanguagePreference] = useState<LanguagePreference>('AR');

  // UBO mini-form — always an individual, so always the 4-part split.
  const [uboGivenName, setUboGivenName] = useState('');
  const [uboFatherName, setUboFatherName] = useState('');
  const [uboGrandfatherName, setUboGrandfatherName] = useState('');
  const [uboFamilyName, setUboFamilyName] = useState('');
  const [uboNationalId, setUboNationalId] = useState('');
  // A CORPORATE customer has no date of birth or nationality of its own —
  // `screening-subjects.util.ts` says so and names the UBO subjects as where
  // they come from. Measured: 2 of 2 UBOs carry neither, so that designed
  // fallback was structurally empty and every company was screened on its NAME
  // alone with no discriminator anywhere on the file.
  const [uboDateOfBirth, setUboDateOfBirth] = useState('');
  const [uboNationality, setUboNationality] = useState('');
  const [uboOwnershipPercent, setUboOwnershipPercent] = useState('');
  const [uboIsPep, setUboIsPep] = useState(false);

  // Document mini-form
  const [docFileName, setDocFileName] = useState('');
  const [docStorageRef, setDocStorageRef] = useState('');
  const [docClassification, setDocClassification] = useState<DocumentClassification>('CONFIDENTIAL');

  const [error, setError] = useState<string | null>(null);

  /*
   * ═══════════════════════════════════════════════════════════════════════════════════════════
   * OWNER DECISION 172 — HER SENTENCES, UNDER THE FIELDS. AND 176 RULING 2 — THE LINE ABOVE.
   *
   * THREE INSTANCES, NOT ONE, AND A SHARED PROPERTY NAME IS WHY. The profile step and the UBO
   * step both send `givenName`, `familyName`, `nationalId`, `dateOfBirth` and `nationality` —
   * so one instance would mark `cust-given-name` for a refusal about the UBO's given name. The
   * two steps are never on screen together, which makes that invisible rather than harmless:
   * the bug would be a marked control the reader never sees, and a cleared one they do.
   *
   * ⛔ «{الخانة}» IS THIS WIZARD'S OWN WORD FOR EACH FIELD. Every value below is the key this
   * form already prints over that input — read out of its own `htmlFor` / `{t(…)}` pairing —
   * and ⛔ never the DTO property humanised, which is our column in English one step prettier.
   * A property with no entry falls to a sentence that names no field, so these maps are allowed
   * to be incomplete and can never put `registeredAddress` on an Arabic screen.
   */
  const profileErrors = useFieldErrors({
    givenName: t('customerFieldGivenName'),
    fatherName: t('customerWizardFatherNameOptionalLabel'),
    grandfatherName: t('customerWizardGrandfatherNameOptionalLabel'),
    familyName: t('customerFieldFamilyName'),
    legalName: t('customerWizardLegalNameLabel'),
    nationalId: t('customerFieldNationalId'),
    registrationNumber: t('customerWizardRegistrationNumberLabel'),
    dateOfBirth: t('customerFieldDateOfBirth'),
    nationality: t('impFieldNationality'),
    registeredAddress: t('customerFieldRegisteredAddress'),
    natureOfBusiness: t('customerFieldNatureOfBusiness'),
    taxRegistrationNumber: t('customerWizardTaxRegLabel'),
    languagePreference: t('customerFieldLanguagePreference'),
    contactPhone: t('customerFieldContactPhone'),
    contactEmail: t('customerFieldContactEmail'),
  });
  const uboErrors = useFieldErrors({
    givenName: t('customerFieldGivenName'),
    fatherName: t('customerWizardFatherNameOptionalLabel'),
    grandfatherName: t('customerWizardGrandfatherNameOptionalLabel'),
    familyName: t('customerFieldFamilyName'),
    nationalId: t('customerFieldNationalId'),
    dateOfBirth: t('customerFieldDateOfBirth'),
    nationality: t('impFieldNationality'),
    ownershipPercent: t('customerWizardOwnershipPercentLabel'),
  });
  const docErrors = useFieldErrors({
    fileName: t('customerWizardFileNameLabel'),
    storageRef: t('customerWizardStorageRefLabel'),
    classification: t('customerWizardClassificationLabel'),
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // LAYER 1. `null` means no question has been asked; an empty array would mean "asked, nothing found",
  // which is a different state and is why this is not a bare array defaulting to empty.
  const [duplicateMatches, setDuplicateMatches] = useState<
    DuplicateNameMatch[] | null
  >(null);
  const [duplicateName, setDuplicateName] = useState('');
  const [duplicateAbandoned, setDuplicateAbandoned] = useState(false);

  function goTo(target: Step) {
    const idx = steps.indexOf(target);
    if (idx >= 0) setStepIndex(idx);
  }

  /**
   * LAYER 1 — the write, with the officer's answer attached when there was a question.
   *
   * Split out of `handleProfileSubmit` so the duplicate warning's "a different person" button and an
   * ordinary submit reach the SAME code: two copies would be two places for the answer to stop being
   * sent, and the answer not being sent is indistinguishable from no warning having fired.
   */
  async function createAndStartKyc(
    answer?: { samePerson: boolean; matchCount: number },
  ) {
    if (!customerType) return;
    setError(null);
    profileErrors.clear();
    setIsSubmitting(true);
    try {
      const createdCustomer = await createCustomer({
        customerType,
        duplicateNameSamePerson: answer?.samePerson,
        duplicateNameMatchCount: answer?.matchCount,
        legalName: customerType === 'CORPORATE' ? legalName : undefined,
        givenName: customerType === 'INDIVIDUAL' ? givenName : undefined,
        fatherName: customerType === 'INDIVIDUAL' ? (fatherName || undefined) : undefined,
        grandfatherName: customerType === 'INDIVIDUAL' ? (grandfatherName || undefined) : undefined,
        familyName: customerType === 'INDIVIDUAL' ? familyName : undefined,
        nationalId: customerType === 'INDIVIDUAL' ? nationalId : undefined,
        dateOfBirth:
          customerType === 'INDIVIDUAL' && dateOfBirth ? dateOfBirth : undefined,
        // Upper case because the column's CHECK is `^[A-Z]{2}$` — a lower-case
        // code is a 500 from the database rather than a refusal a person can act
        // on, and the input accepts either.
        nationality:
          customerType === 'INDIVIDUAL' && nationality
            ? nationality.toUpperCase()
            : undefined,
        registrationNumber: customerType === 'CORPORATE' ? registrationNumber : undefined,
        taxRegistrationNumber: taxRegistrationNumber || undefined,
        registeredAddress: customerType === 'CORPORATE' ? registeredAddress : undefined,
        natureOfBusiness: customerType === 'CORPORATE' ? natureOfBusiness : undefined,
        contactPhone,
        contactEmail,
        languagePreference,
      });
      const createdKyc = await startKyc(createdCustomer.id);
      setCustomer(createdCustomer);
      setKyc(createdKyc);
      setDuplicateMatches(null);
      goTo(customerType === 'CORPORATE' ? 'ubos' : 'documents');
    } catch (err) {
      /*
       * OWNER DECISION 172 — her sentences, under the fields, never the server's English.
       *
       * This read `err instanceof ApiError ? err.message : t('customerWizardCreateError')`, so a
       * two-letter nationality typed in lower case printed `nationality must match /^[A-Z]{2}$/`
       * — a regular expression, at a broker. ⛔ And the banner is NOT set here: `capture` decides
       * between decision 176's line, a business refusal and nothing, from the fields it actually
       * found, so the two cannot disagree.
       */
      profileErrors.capture(err, 'customerWizardCreateError');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleProfileSubmit(e: FormEvent) {
    e.preventDefault();
    if (!customerType) return;

    // CORPORATE goes straight through: a company is keyed on its registration number by a hard unique
    // index, so there is no judgement to ask for — a collision is refused by the database and surfaces
    // as the create's own error. Only a PERSON gets a warning, because only a person can legitimately
    // share a name with somebody else.
    if (customerType !== 'INDIVIDUAL') {
      await createAndStartKyc();
      return;
    }

    const enteredName = [givenName, fatherName, grandfatherName, familyName]
      .filter((part) => part.trim() !== '')
      .join(' ');

    setError(null);
    setIsSubmitting(true);
    let check: DuplicateNameCheck;
    try {
      check = await checkDuplicateCustomerName(enteredName);
    } catch (err) {
      // THE CHECK FAILING MUST NOT BLOCK THE CREATE. It is a warning, not a control — the hard
      // refusals live on the database indexes and on the bulk import. Refusing a real customer because
      // a warning lookup was unavailable would make layer 1 stricter when it breaks than when it works,
      // which is the wrong direction for something that cannot prevent a duplicate anyway.
      setIsSubmitting(false);
      setError(
        actionErrorText(err, t, 'customerDuplicateCheckFailed'),
      );
      await createAndStartKyc();
      return;
    }
    setIsSubmitting(false);

    if (check.matches.length === 0) {
      await createAndStartKyc();
      return;
    }
    setDuplicateName(enteredName);
    setDuplicateMatches(check.matches);
  }

  /** The officer recognised the person. Nothing is created, and that is RECORDED. */
  async function handleSamePerson() {
    const matches = duplicateMatches;
    if (!matches || matches.length === 0) return;
    setError(null);
    setIsSubmitting(true);
    try {
      await recordAbandonedDuplicate({
        legalName: duplicateName,
        matchCount: matches.length,
      });
      setDuplicateAbandoned(true);
    } catch (err) {
      setError(
        actionErrorText(err, t, 'customerDuplicateCheckFailed'),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleAddUbo(e: FormEvent) {
    e.preventDefault();
    if (!customer) return;
    setError(null);
    uboErrors.clear();
    setIsSubmitting(true);
    try {
      const ubo = await addUbo(customer.id, {
        givenName: uboGivenName,
        fatherName: uboFatherName || undefined,
        grandfatherName: uboGrandfatherName || undefined,
        familyName: uboFamilyName,
        nationalId: uboNationalId,
        dateOfBirth: uboDateOfBirth || undefined,
        nationality: uboNationality ? uboNationality.toUpperCase() : undefined,
        ownershipPercent: uboOwnershipPercent ? Number(uboOwnershipPercent) : undefined,
        isPep: uboIsPep,
      });
      setUbos((prev) => [...prev, ubo]);
      setUboGivenName('');
      setUboFatherName('');
      setUboGrandfatherName('');
      setUboFamilyName('');
      setUboNationalId('');
      setUboOwnershipPercent('');
      setUboIsPep(false);
    } catch (err) {
      uboErrors.capture(err, 'customerWizardUboError');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleAddDocument(e: FormEvent) {
    e.preventDefault();
    if (!customer) return;
    setError(null);
    docErrors.clear();
    setIsSubmitting(true);
    try {
      const document = await addCustomerDocument(customer.id, {
        classification: docClassification,
        fileName: docFileName,
        storageRef: docStorageRef,
      });
      setDocuments((prev) => [...prev, document]);
      setDocFileName('');
      setDocStorageRef('');
      setDocClassification('CONFIDENTIAL');
    } catch (err) {
      docErrors.capture(err, 'customerWizardDocError');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmitKyc() {
    if (!customer || !kyc) return;
    setError(null);
    setIsSubmitting(true);
    try {
      await submitKyc(kyc.id);
      router.push(`/customers/${customer.id}`);
    } catch (err) {
      /*
       * ⛔ `actionErrorText` AND NOT A FIELD MAP: submitting the KYC file sends no fields of its
       * own, so there is no box for «{الخانة}» to name. Her section ج answers it.
       */
      setError(actionErrorText(err, t, 'customerWizardKycError'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section style={sectionStyle}>
      <div style={stepIndicatorStyle}>
        {steps.map((s, i) => (
          <span key={s} style={stepPillStyle(i === stepIndex, i < stepIndex)}>
            {i + 1}. {t(STEP_LABEL_KEY[s])}
          </span>
        ))}
      </div>

      {/*
        ABOVE THE FORM: the step's own line, and `error` for the acts that have no fields.

        OWNER DECISION 176 RULING 2 gives `banner` three possible values and the hook chooses
        between them: «بعض الخانات تحتاج تصحيحاً.» when two or more fields are wrong, a business
        refusal when the server named no field at all, and `null` when exactly one field is wrong —
        because that field's sentence is already under it.

        ⛔ The three steps are mutually exclusive, so at most one `banner` can be set; they are
        coalesced rather than rendered as three paragraphs, which would stack an empty region above
        every step. `error` comes FIRST because the duplicate-name and KYC-submit acts set it and
        carry no fields, so nothing else could be speaking when it is set.
      */}
      {error ?? profileErrors.banner ?? uboErrors.banner ?? docErrors.banner ? (
        <p role="alert" style={errorStyle}>
          {error ?? profileErrors.banner ?? uboErrors.banner ?? docErrors.banner}
        </p>
      ) : null}

      {step === 'type' ? (
        <div>
          <h2 style={{ marginTop: 0 }}>{t('customerWizardTypeQuestion')}</h2>
          <div style={{ ...formRowStyle, marginTop: '1rem' }}>
            <button
              type="button"
              style={buttonStyle}
              onClick={() => {
                setCustomerType('INDIVIDUAL');
                setStepIndex(1);
              }}
            >
              {t(TYPE_LABEL_KEY.INDIVIDUAL)}
            </button>
            <button
              type="button"
              style={buttonStyle}
              onClick={() => {
                setCustomerType('CORPORATE');
                setStepIndex(1);
              }}
            >
              {t(TYPE_LABEL_KEY.CORPORATE)}
            </button>
          </div>
        </div>
      ) : null}

      {step === 'profile' ? (
        <form onSubmit={(e) => void handleProfileSubmit(e)}>
          <h2 style={{ marginTop: 0 }}>
            {customerType === 'CORPORATE'
              ? t('customerWizardProfileHeadingCorporate')
              : t('customerWizardProfileHeadingIndividual')}
          </h2>
          {customerType === 'INDIVIDUAL' ? (
            <div style={formRowStyle}>
              <div style={fieldStyle}>
                <label htmlFor="cust-given-name" style={labelStyle}>
                  {t('customerFieldGivenName')}
                </label>
                <input
                  {...profileErrors.fieldProps('givenName', 'cust-given-name-error')}
                  id="cust-given-name"
                  required
                  dir="auto"
                  value={givenName}
                  onChange={(e) => setGivenName(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('givenName') ? (
                  <FieldError id="cust-given-name-error">{profileErrors.fieldError('givenName')}</FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="cust-father-name" style={labelStyle}>
                  {t('customerWizardFatherNameOptionalLabel')}
                </label>
                <input
                  {...profileErrors.fieldProps('fatherName', 'cust-father-name-error')}
                  id="cust-father-name"
                  dir="auto"
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('fatherName') ? (
                  <FieldError id="cust-father-name-error">{profileErrors.fieldError('fatherName')}</FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="cust-grandfather-name" style={labelStyle}>
                  {t('customerWizardGrandfatherNameOptionalLabel')}
                </label>
                <input
                  {...profileErrors.fieldProps('grandfatherName', 'cust-grandfather-name-error')}
                  id="cust-grandfather-name"
                  dir="auto"
                  value={grandfatherName}
                  onChange={(e) => setGrandfatherName(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('grandfatherName') ? (
                  <FieldError id="cust-grandfather-name-error">{profileErrors.fieldError('grandfatherName')}</FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="cust-family-name" style={labelStyle}>
                  {t('customerFieldFamilyName')}
                </label>
                <input
                  {...profileErrors.fieldProps('familyName', 'cust-family-name-error')}
                  id="cust-family-name"
                  required
                  dir="auto"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('familyName') ? (
                  <FieldError id="cust-family-name-error">{profileErrors.fieldError('familyName')}</FieldError>
                ) : null}
              </div>
            </div>
          ) : null}
          <div style={formRowStyle}>
            {customerType === 'CORPORATE' ? (
              <div style={fieldStyle}>
                <label htmlFor="cust-legal-name" style={labelStyle}>
                  {t('customerWizardLegalNameLabel')}
                </label>
                <input
                  {...profileErrors.fieldProps('legalName', 'cust-legal-name-error')}
                  id="cust-legal-name"
                  required
                  dir="auto"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('legalName') ? (
                  <FieldError id="cust-legal-name-error">{profileErrors.fieldError('legalName')}</FieldError>
                ) : null}
              </div>
            ) : null}
            {customerType === 'INDIVIDUAL' ? (
              <div style={fieldStyle}>
                <label htmlFor="cust-national-id" style={labelStyle}>
                  {t('customerFieldNationalId')}
                </label>
                <input
                  {...profileErrors.fieldProps('nationalId', 'cust-national-id-error')}
                  id="cust-national-id"
                  required
                  value={nationalId}
                  onChange={(e) => setNationalId(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('nationalId') ? (
                  <FieldError id="cust-national-id-error">{profileErrors.fieldError('nationalId')}</FieldError>
                ) : null}
              </div>
            ) : (
              <div style={fieldStyle}>
                <label htmlFor="cust-registration-number" style={labelStyle}>
                  {t('customerWizardRegistrationNumberLabel')}
                </label>
                <input
                  {...profileErrors.fieldProps('registrationNumber', 'cust-registration-number-error')}
                  id="cust-registration-number"
                  required
                  dir="auto"
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('registrationNumber') ? (
                  <FieldError id="cust-registration-number-error">{profileErrors.fieldError('registrationNumber')}</FieldError>
                ) : null}
              </div>
            )}
          </div>

            {/* THE TWO SCREENING DISCRIMINATORS — the owner's walk: «مش المفروض
                نضيف شو الجنسية و البلد و تاريخ الميلاد عشان عملية اعرف عميلك ولا
                ايش؟» Measured, every other layer already carried them and this
                form was the only one that did not, so the control was built end
                to end with no way to feed it.

                `required` AS OF 2026-11-04, BY THE OWNER'S DECISION — this comment
                previously read *"NOT `required`: whether either is mandatory is the
                owner's decision, because a broker may genuinely not hold a date of
                birth at first contact. The question is in the walk register."* That
                was the right call while the question was open, and she has now
                answered it.

                What the optionality produced: `kyc.service.ts#submit` REFUSES an
                individual's file with 422 when either is null — so five wizard steps
                completed, and the file was rejected for two fields presented as
                optional four screens earlier, with the repair only on a different
                screen.

                And the original worry turns out to be nearly empty here, measured:
                `nationalId` on this same step is ALREADY `required`, and in Jordan a
                date of birth and nationality are printed on the very document that
                national id comes from. A broker who holds the id holds both. */}
            {customerType === 'INDIVIDUAL' ? (
              <div style={formRowStyle}>
                <div style={fieldStyle}>
                  <label htmlFor="cust-date-of-birth" style={labelStyle}>
                    {t('customerFieldDateOfBirth')}
                  </label>
                  <input
                    {...profileErrors.fieldProps('dateOfBirth', 'cust-date-of-birth-error')}
                    id="cust-date-of-birth"
                    type="date"
                    required
                    max={TODAY_ISO}
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    style={inputStyle}
                  />
                  {profileErrors.fieldError('dateOfBirth') ? (
                    <FieldError id="cust-date-of-birth-error">{profileErrors.fieldError('dateOfBirth')}</FieldError>
                  ) : null}
                </div>
                <div style={fieldStyle}>
                  <label htmlFor="cust-nationality" style={labelStyle}>
                    {t('impFieldNationality')}
                  </label>
                  <input
                    {...profileErrors.fieldProps('nationality', 'cust-nationality-error')}
                    id="cust-nationality"
                    required
                    maxLength={2}
                    pattern="[A-Za-z]{2}"
                    value={nationality}
                    onChange={(e) => setNationality(e.target.value)}
                    style={inputStyle}
                  />
                  {profileErrors.fieldError('nationality') ? (
                    <FieldError id="cust-nationality-error">{profileErrors.fieldError('nationality')}</FieldError>
                  ) : null}
                </div>
              </div>
            ) : null}

          {customerType === 'CORPORATE' ? (
            <div style={formRowStyle}>
              <div style={fieldStyle}>
                <label htmlFor="cust-address" style={labelStyle}>
                  {t('customerFieldRegisteredAddress')}
                </label>
                <input
                  {...profileErrors.fieldProps('registeredAddress', 'cust-address-error')}
                  id="cust-address"
                  required
                  dir="auto"
                  value={registeredAddress}
                  onChange={(e) => setRegisteredAddress(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('registeredAddress') ? (
                  <FieldError id="cust-address-error">{profileErrors.fieldError('registeredAddress')}</FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="cust-nature" style={labelStyle}>
                  {t('customerFieldNatureOfBusiness')}
                </label>
                <input
                  {...profileErrors.fieldProps('natureOfBusiness', 'cust-nature-error')}
                  id="cust-nature"
                  required
                  dir="auto"
                  value={natureOfBusiness}
                  onChange={(e) => setNatureOfBusiness(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('natureOfBusiness') ? (
                  <FieldError id="cust-nature-error">{profileErrors.fieldError('natureOfBusiness')}</FieldError>
                ) : null}
              </div>
            </div>
          ) : null}

          <div style={formRowStyle}>
            <div style={fieldStyle}>
              <label htmlFor="cust-tax-reg" style={labelStyle}>
                {t('customerWizardTaxRegLabel')}
              </label>
              <input
                {...profileErrors.fieldProps('taxRegistrationNumber', 'cust-tax-reg-error')}
                id="cust-tax-reg"
                dir="auto"
                value={taxRegistrationNumber}
                onChange={(e) => setTaxRegistrationNumber(e.target.value)}
                style={inputStyle}
              />
              {profileErrors.fieldError('taxRegistrationNumber') ? (
                <FieldError id="cust-tax-reg-error">{profileErrors.fieldError('taxRegistrationNumber')}</FieldError>
              ) : null}
            </div>
            <div style={fieldStyle}>
              <label htmlFor="cust-language" style={labelStyle}>
                {t('customerFieldLanguagePreference')}
              </label>
              <select
                {...profileErrors.fieldProps('languagePreference', 'cust-language-error')}
                id="cust-language"
                value={languagePreference}
                onChange={(e) => setLanguagePreference(e.target.value as LanguagePreference)}
                style={inputStyle}
              >
                <option value="AR">{t('customerWizardLanguageArabicOption')}</option>
                <option value="EN">{t('customerWizardLanguageEnglishOption')}</option>
              </select>
              {profileErrors.fieldError('languagePreference') ? (
                <FieldError id="cust-language-error">{profileErrors.fieldError('languagePreference')}</FieldError>
              ) : null}
            </div>
          </div>

          <div style={formRowStyle}>
            <div style={fieldStyle}>
              <label htmlFor="cust-phone" style={labelStyle}>
                {t('customerFieldContactPhone')}
              </label>
              <input
                {...profileErrors.fieldProps('contactPhone', 'cust-phone-error')}
                id="cust-phone"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                style={inputStyle}
                placeholder="+962-7-..."
              />
              {profileErrors.fieldError('contactPhone') ? (
                <FieldError id="cust-phone-error">{profileErrors.fieldError('contactPhone')}</FieldError>
              ) : null}
            </div>
            <div style={fieldStyle}>
              <label htmlFor="cust-email" style={labelStyle}>
                {t('customerFieldContactEmail')}
              </label>
              <input
                {...profileErrors.fieldProps('contactEmail', 'cust-email-error')}
                id="cust-email"
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                style={inputStyle}
              />
              {profileErrors.fieldError('contactEmail') ? (
                <FieldError id="cust-email-error">{profileErrors.fieldError('contactEmail')}</FieldError>
              ) : null}
            </div>
          </div>

          {/* LAYER 1's WARNING. It sits above the submit button, because a warning below the control it
              is about is a warning read after the click. It REPLACES the button rather than sitting
              beside it: leaving "Create customer" live next to "is this the same person?" lets the
              question be clicked past, which is the one way a warning fails while appearing to work. */}
          {duplicateMatches && duplicateMatches.length > 0 ? (
            <div
              data-testid="duplicate-name-warning"
              role="alert"
              style={{
                border: '1px solid var(--warning-border, var(--border-strong))',
                background: 'var(--warning-bg, var(--surface-sunken))',
                borderRadius: '0.4rem',
                padding: '0.75rem',
                marginTop: '1rem',
              }}
            >
              <strong>{t('customerDuplicateNameHeading')}</strong>
              <p style={{ marginTop: '0.4rem' }}>
                {t('customerDuplicateNameIntro')}
              </p>
              <ul style={{ marginTop: '0.4rem', paddingInlineStart: '1.2rem' }}>
                {duplicateMatches.map((match) => (
                  <li key={match.id}>
                    <a
                      href={`/customers/${match.id}`}
                      data-testid="duplicate-name-match"
                      target="_blank"
                      rel="noreferrer"
                    >
                      <bdi>{match.legalName}</bdi>
                    </a>{' '}
                    {/*
                      Decision 59 — PURE OVERSIGHT, zero Arabic. `ENUM_LABEL.CustomerStatus`
                      has shipped all four members all along and this rendered the stored
                      value, in a list an officer reads to recognise a person.

                      AND IT IS A **CUSTOMER** STATUS, NOT A SCREENING-MATCH ONE. I first
                      wired it to `ScreeningMatchStatus` on the strength of the word
                      *match* in `duplicateMatches`, and the compiler refused it: this is
                      the duplicate-NAME check. `/screening-matches` is the only screen
                      that renders a screening-match status, so decision 59's «لم يُبَتَّ
                      فيه» has one home and one consumer.
                    */}
                    — {t(ENUM_LABEL.CustomerStatus[match.status])}
                  </li>
                ))}
              </ul>

              {duplicateAbandoned ? (
                // The warning WORKED. Say so plainly and leave the officer on the open record rather
                // than silently resetting the form, which would read as the create having failed.
                <p data-testid="duplicate-name-abandoned" style={{ marginTop: '0.6rem' }}>
                  {t('customerDuplicateNameAbandoned')}
                </p>
              ) : (
                <div style={{ ...formRowStyle, marginTop: '0.75rem' }}>
                  <button
                    type="button"
                    data-testid="duplicate-same-person"
                    disabled={isSubmitting}
                    style={buttonStyle}
                    onClick={() => void handleSamePerson()}
                  >
                    {t('customerDuplicateNameSamePerson')}
                  </button>
                  <button
                    type="button"
                    data-testid="duplicate-different-person"
                    disabled={isSubmitting}
                    style={buttonStyle}
                    onClick={() =>
                      void createAndStartKyc({
                        samePerson: false,
                        matchCount: duplicateMatches.length,
                      })
                    }
                  >
                    {t('customerDuplicateNameDifferentPerson')}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button type="submit" disabled={isSubmitting} style={buttonStyle}>
              {isSubmitting ? t('customerWizardCreatingButton') : t('customerWizardCreateButton')}
            </button>
          )}
        </form>
      ) : null}

      {step === 'ubos' && customer ? (
        <div>
          <h2 style={{ marginTop: 0 }}>{t('customerUbosHeading')}</h2>
          <p style={{ opacity: 0.8 }}>
            {t('customerWizardUbosIntroPrefix')}{' '}
            <bdi>{customer.legalName}</bdi>
            {t('customerWizardUbosIntroSuffix')}
          </p>
          {ubos.map((u) => (
            <div key={u.id} style={repeatableRowStyle}>
              <strong>
                <bdi>{u.fullName}</bdi>
              </strong>
              {u.ownershipPercent ? <span> — {u.ownershipPercent}%</span> : null}
              {u.isPep ? <span> — {t('customerUboPep')}</span> : null}
            </div>
          ))}
          <form onSubmit={(e) => void handleAddUbo(e)} style={repeatableRowStyle}>
            <div style={formRowStyle}>
              <div style={fieldStyle}>
                <label htmlFor="ubo-given-name" style={labelStyle}>
                  {t('customerFieldGivenName')}
                </label>
                <input
                  {...uboErrors.fieldProps('givenName', 'ubo-given-name-error')}
                  id="ubo-given-name"
                  required
                  dir="auto"
                  value={uboGivenName}
                  onChange={(e) => setUboGivenName(e.target.value)}
                  style={inputStyle}
                />
                {uboErrors.fieldError('givenName') ? (
                  <FieldError id="ubo-given-name-error">{uboErrors.fieldError('givenName')}</FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="ubo-father-name" style={labelStyle}>
                  {t('customerWizardFatherNameOptionalLabel')}
                </label>
                <input
                  {...uboErrors.fieldProps('fatherName', 'ubo-father-name-error')}
                  id="ubo-father-name"
                  dir="auto"
                  value={uboFatherName}
                  onChange={(e) => setUboFatherName(e.target.value)}
                  style={inputStyle}
                />
                {uboErrors.fieldError('fatherName') ? (
                  <FieldError id="ubo-father-name-error">{uboErrors.fieldError('fatherName')}</FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="ubo-grandfather-name" style={labelStyle}>
                  {t('customerWizardGrandfatherNameOptionalLabel')}
                </label>
                <input
                  {...uboErrors.fieldProps('grandfatherName', 'ubo-grandfather-name-error')}
                  id="ubo-grandfather-name"
                  dir="auto"
                  value={uboGrandfatherName}
                  onChange={(e) => setUboGrandfatherName(e.target.value)}
                  style={inputStyle}
                />
                {uboErrors.fieldError('grandfatherName') ? (
                  <FieldError id="ubo-grandfather-name-error">{uboErrors.fieldError('grandfatherName')}</FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="ubo-family-name" style={labelStyle}>
                  {t('customerFieldFamilyName')}
                </label>
                <input
                  {...uboErrors.fieldProps('familyName', 'ubo-family-name-error')}
                  id="ubo-family-name"
                  required
                  dir="auto"
                  value={uboFamilyName}
                  onChange={(e) => setUboFamilyName(e.target.value)}
                  style={inputStyle}
                />
                {uboErrors.fieldError('familyName') ? (
                  <FieldError id="ubo-family-name-error">{uboErrors.fieldError('familyName')}</FieldError>
                ) : null}
              </div>
            </div>
            <div style={formRowStyle}>
              <div style={fieldStyle}>
                <label htmlFor="ubo-national-id" style={labelStyle}>
                  {t('customerFieldNationalId')}
                </label>
                <input
                  {...uboErrors.fieldProps('nationalId', 'ubo-national-id-error')}
                  id="ubo-national-id"
                  required
                  value={uboNationalId}
                  onChange={(e) => setUboNationalId(e.target.value)}
                  style={inputStyle}
                />
                {uboErrors.fieldError('nationalId') ? (
                  <FieldError id="ubo-national-id-error">{uboErrors.fieldError('nationalId')}</FieldError>
                ) : null}
              </div>
              {/* A company has no date of birth or nationality of its own —
                  `screening-subjects.util.ts` names the UBO subjects as where they
                  come from. Measured: 2 of 2 UBOs carried neither, so that designed
                  fallback was empty and every corporate file was screened on a NAME
                  with no discriminator anywhere on it. */}
              <div style={fieldStyle}>
                <label htmlFor="ubo-date-of-birth" style={labelStyle}>
                  {t('customerFieldDateOfBirth')}
                </label>
                <input
                  {...uboErrors.fieldProps('dateOfBirth', 'ubo-date-of-birth-error')}
                  id="ubo-date-of-birth"
                  type="date"
                  max={TODAY_ISO}
                  value={uboDateOfBirth}
                  onChange={(e) => setUboDateOfBirth(e.target.value)}
                  style={inputStyle}
                />
                {uboErrors.fieldError('dateOfBirth') ? (
                  <FieldError id="ubo-date-of-birth-error">{uboErrors.fieldError('dateOfBirth')}</FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="ubo-nationality" style={labelStyle}>
                  {t('impFieldNationality')}
                </label>
                <input
                  {...uboErrors.fieldProps('nationality', 'ubo-nationality-error')}
                  id="ubo-nationality"
                  maxLength={2}
                  pattern="[A-Za-z]{2}"
                  value={uboNationality}
                  onChange={(e) => setUboNationality(e.target.value)}
                  style={inputStyle}
                />
                {uboErrors.fieldError('nationality') ? (
                  <FieldError id="ubo-nationality-error">{uboErrors.fieldError('nationality')}</FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="ubo-ownership" style={labelStyle}>
                  {t('customerWizardOwnershipPercentLabel')}
                </label>
                <input
                  {...uboErrors.fieldProps('ownershipPercent', 'ubo-ownership-error')}
                  id="ubo-ownership"
                  type="number"
                  min={0}
                  max={100}
                  value={uboOwnershipPercent}
                  onChange={(e) => setUboOwnershipPercent(e.target.value)}
                  style={inputStyle}
                />
                {uboErrors.fieldError('ownershipPercent') ? (
                  <FieldError id="ubo-ownership-error">{uboErrors.fieldError('ownershipPercent')}</FieldError>
                ) : null}
              </div>
            </div>
            <div style={{ marginTop: '0.75rem' }}>
              <label htmlFor="ubo-pep">
                <input
                  id="ubo-pep"
                  type="checkbox"
                  checked={uboIsPep}
                  onChange={(e) => setUboIsPep(e.target.checked)}
                />{' '}
                {t('customerWizardPepCheckboxLabel')}
              </label>
            </div>
            <button type="submit" disabled={isSubmitting} style={{ ...buttonStyle, width: 'auto' }}>
              {t('customerWizardAddOwnerButton')}
            </button>
          </form>
          <div style={wizardNavStyle}>
            <button type="button" style={buttonStyle} onClick={() => goTo('documents')}>
              {t('customerWizardContinueButton')}
            </button>
          </div>
        </div>
      ) : null}

      {step === 'documents' && customer ? (
        <div>
          <h2 style={{ marginTop: 0 }}>{t('customerWizardDocumentsHeading')}</h2>
          <p style={{ opacity: 0.8 }}>
            {t('customerWizardDocumentsIntroPrefix')} <bdi>{customer.legalName}</bdi>
            {t('customerWizardDocumentsIntroSuffix')}
          </p>
          {documents.map((d) => (
            <div key={d.id} style={repeatableRowStyle}>
              <strong>{d.fileName}</strong> — {t(CLASSIFICATION_LABEL_KEY[d.classification])}
            </div>
          ))}
          <form onSubmit={(e) => void handleAddDocument(e)} style={repeatableRowStyle}>
            <div style={formRowStyle}>
              <div style={fieldStyle}>
                <label htmlFor="doc-file-name" style={labelStyle}>
                  {t('customerWizardFileNameLabel')}
                </label>
                <input
                  {...docErrors.fieldProps('fileName', 'doc-file-name-error')}
                  id="doc-file-name"
                  required
                  value={docFileName}
                  onChange={(e) => setDocFileName(e.target.value)}
                  style={inputStyle}
                />
                {docErrors.fieldError('fileName') ? (
                  <FieldError id="doc-file-name-error">{docErrors.fieldError('fileName')}</FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="doc-storage-ref" style={labelStyle}>
                  {t('customerWizardStorageRefLabel')}
                </label>
                <input
                  {...docErrors.fieldProps('storageRef', 'doc-storage-ref-error')}
                  id="doc-storage-ref"
                  required
                  value={docStorageRef}
                  onChange={(e) => setDocStorageRef(e.target.value)}
                  style={inputStyle}
                />
                {docErrors.fieldError('storageRef') ? (
                  <FieldError id="doc-storage-ref-error">{docErrors.fieldError('storageRef')}</FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="doc-classification" style={labelStyle}>
                  {t('customerWizardClassificationLabel')}
                </label>
                <select
                  {...docErrors.fieldProps('classification', 'doc-classification-error')}
                  id="doc-classification"
                  value={docClassification}
                  onChange={(e) => setDocClassification(e.target.value as DocumentClassification)}
                  style={inputStyle}
                >
                  <option value="CONFIDENTIAL">
                    {t('customerWizardClassificationConfidentialOption')}
                  </option>
                  <option value="HIGHLY_CONFIDENTIAL">
                    {t('customerWizardClassificationHighlyConfidentialOption')}
                  </option>
                </select>
                {docErrors.fieldError('classification') ? (
                  <FieldError id="doc-classification-error">{docErrors.fieldError('classification')}</FieldError>
                ) : null}
              </div>
            </div>
            <button type="submit" disabled={isSubmitting} style={{ ...buttonStyle, width: 'auto' }}>
              {t('customerWizardAttachDocumentButton')}
            </button>
          </form>
          <div style={wizardNavStyle}>
            {customerType === 'CORPORATE' ? (
              <button type="button" style={buttonStyle} onClick={() => goTo('ubos')}>
                {t('commonBack')}
              </button>
            ) : null}
            <button type="button" style={buttonStyle} onClick={() => goTo('review')}>
              {t('customerWizardContinueButton')}
            </button>
          </div>
        </div>
      ) : null}

      {step === 'review' && customer && kyc ? (
        <div>
          <h2 style={{ marginTop: 0 }}>{t('customerWizardStepReview')}</h2>
          {/* legalName comes from the create() response, not local state:
              for an individual it's server-computed from the 4 name parts
              (Part F item #4), and it's never masked either way, so this is
              the correct source for BOTH customer types. Contact fields
              still render from local state (still in memory, not the
              create() response), whose contactPhone/contactEmail come back
              masked, so a typo in the contact fields would be impossible to
              catch here. These stay client-side only; nothing is logged. */}
          <ul>
            <li>
              <strong>
                <bdi>{customer.legalName}</bdi>
              </strong>{' '}
              ({t(TYPE_LABEL_KEY[customer.customerType])})
            </li>
            <li>{t('customerWizardReviewContactLine', { phone: contactPhone, email: contactEmail })}</li>
            {customerType === 'CORPORATE' ? (
              <li>{t('customerWizardReviewUbosLine', { count: ubos.length })}</li>
            ) : null}
            <li>{t('customerWizardReviewDocumentsLine', { count: documents.length })}</li>
          </ul>
          <p style={{ opacity: 0.8 }}>{t('customerWizardReviewSubmitIntro')}</p>
          <div style={wizardNavStyle}>
            <button type="button" style={buttonStyle} onClick={() => goTo('documents')}>
              {t('commonBack')}
            </button>
            <button type="button" disabled={isSubmitting} style={buttonStyle} onClick={() => void handleSubmitKyc()}>
              {isSubmitting ? t('customerWizardSubmittingButton') : t('customerWizardSubmitButton')}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
