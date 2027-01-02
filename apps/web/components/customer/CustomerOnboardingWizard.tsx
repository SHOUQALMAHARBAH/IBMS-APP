'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { flushSync } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  addCustomerDocument,
  addUbo,
  checkDuplicateCustomerName,
  createCustomer,
  discardOnboardingDraft,
  readOnboardingDraft,
  recordAbandonedDuplicate,
  saveOnboardingDraft,
  type DuplicateNameCheck,
  type DuplicateNameMatch,
  type CustomerPaperKind,
  type CustomerType,
  type OnboardingDraftDocument,
  type OnboardingDraftUbo,
  type DocumentClassification,
  type LanguagePreference,
} from '../../lib/customer/customer-api';
import {
  ENTITY_KIND_RULES,
  fileKindOf,
  kindHoldsField,
  type CustomerFileKind,
  type EntityField,
} from '@ibms/db/customer-entity-kind';
import {
  fieldLabelOfKind,
  fileKindLabel,
  paperKindsOf,
} from '../../lib/customer/customer-kind';
import { CustomerPaperKindField } from './CustomerPaperKindField';
import { getProspect } from '../../lib/prospect/prospect-api';
import { startKyc, submitKyc } from '../../lib/kyc/kyc-api';
import { assertNoPresetSensitiveDefaults } from '../../lib/forms/privacy-by-default';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  asksForPassport,
  CountryField,
  EMPTY_FILE_DETAILS,
  FileDetailsFields,
  fileDetailsForKind,
  namesFromLines,
  useCustomerFormLists,
  type FileDetailsValues,
} from './CustomerFileInputs';
/* ⛔ `formatDateTimeToMinute`, not `formatDateTime`: a draft's save time to the SECOND is noise
   on a line whose only job is «it is saved», and decision 191 already struck the seconds from
   the one place they were read. */
import { formatDateTimeToMinute } from '../../lib/i18n/format';
import { actionErrorText } from '../../lib/i18n/action-error';
import {
  useFieldErrors,
  type FormErrors,
} from '../../lib/i18n/use-field-errors';
import { FieldError, Hint, RequiredMark, todayForDateInput } from '../ui/Field';
import { PhoneInput } from '../ui/PhoneInput';
import { useNationalNumber } from './use-national-number';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  buttonStyle,
  errorStyle,
  inputStyle,
  labelStyle,
} from '../auth/auth-form.styles';
import { fieldStyle, formRowStyle, sectionStyle } from '../lead/lead.styles';
import {
  draftSavedLineStyle,
  repeatableRowStyle,
  stepIndicatorStyle,
  stepPillStyle,
  wizardDiscardStyle,
  wizardNavStyle,
  beforeKycStyle,
  cardIntroStyle,
  kindCardContentStyle,
  kindCardStyle,
  kindCardsStyle,
  kindChosenStyle,
  countryBesideLabelsStyle,
  identityRowStyle,
} from './customer.styles';
import {
  Button,
  Card,
  DateInput,
  Form,
  FormCell,
  FormSection,
  IconBadge,
  Note,
  OpenableCard,
  type IconName,
} from '../ui';
import { bringIntoView } from '../ui/bring-into-view';
import { Select } from '../ui/Select';
import { OfferedPapers } from '../paper/OfferedPapers';
import { PaperUpload } from '../paper/PaperUpload';
import { SaveWithPaperLabel } from '../ui/save-with-paper';
import { discardPaper, type UploadedPaper } from '../../lib/paper/paper-api';
import { TypedDraft } from '../drafts/TypedDraft';

// Part 10.6 — "no pre-filled or pre-selected sensitive fields"
// (ibms-brain/meta/lex/sensitive-data-handling.md). The three national-ID/
// contact fields below are the sensitive ones on this form; every one of
// them starts as '' in useState below, and this assertion is the same
// check the backend's own encryption layer is documented as waiting for its
// first real caller (apps/web/lib/forms/privacy-by-default.ts) — this
// wizard is that caller.
const SENSITIVE_FIELD_NAMES = [
  'nationalId',
  'passportNumber',
  'contactPhone',
  'contactEmail',
] as const;

type Step = 'type' | 'profile' | 'ubos' | 'documents' | 'review';

const INDIVIDUAL_STEPS: Step[] = ['type', 'profile', 'documents', 'review'];
const CORPORATE_STEPS: Step[] = [
  'type',
  'profile',
  'ubos',
  'documents',
  'review',
];

const STEP_LABEL_KEY: Record<Step, TranslationKey> = {
  type: 'customerWizardStepType',
  profile: 'customerWizardStepProfile',
  ubos: 'customerWizardStepUbos',
  documents: 'customerWizardStepDocuments',
  review: 'customerWizardStepReview',
};

const KINDS: readonly {
  kind: CustomerFileKind;
  icon: IconName;
  hint: TranslationKey;
}[] = [
  { kind: 'INDIVIDUAL', icon: 'users', hint: 'm7WizardKindPersonHint' },
  { kind: 'COMPANY', icon: 'building', hint: 'm7WizardKindCompanyHint' },
  { kind: 'GOVERNMENT', icon: 'building', hint: 'c2KindGovernmentHint' },
  { kind: 'NON_PROFIT', icon: 'building', hint: 'c2KindNonProfitHint' },
  { kind: 'OTHER', icon: 'building', hint: 'c2KindOtherHint' },
];

const PROFILE_HEADING: Record<CustomerFileKind, TranslationKey> = {
  INDIVIDUAL: 'customerWizardProfileHeadingIndividual',
  COMPANY: 'customerWizardProfileHeadingCorporate',
  GOVERNMENT: 'c2KindProfileOfBody',
  NON_PROFIT: 'c2KindProfileOfBody',
  OTHER: 'c2KindProfileOfBody',
};

/** An owners step only where the kind may have owners. */
const stepsOf = (kind: CustomerFileKind | null): Step[] =>
  kind !== null &&
  kind !== 'INDIVIDUAL' &&
  ENTITY_KIND_RULES[kind].owners !== 'NONE'
    ? CORPORATE_STEPS
    : INDIVIDUAL_STEPS;

/** The kind a saved draft was left on; an entity saved before the kinds were asked is a company. */
const draftKindOf = (draft: {
  customerType: CustomerType | null;
  profile?: { entityKind?: string };
}): CustomerFileKind | null =>
  draft.customerType === null
    ? null
    : fileKindOf({
        customerType: draft.customerType,
        entityKind: draft.profile?.entityKind,
      });

const CLASSIFICATION_LABEL_KEY: Record<DocumentClassification, TranslationKey> =
  {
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
  { nationalId: '', passportNumber: '', contactPhone: '', contactEmail: '' },
  SENSITIVE_FIELD_NAMES,
);

/** The one number that identifies a person: national for a Jordanian, a passport for anybody else. */
function IdentityNumberField({
  idPrefix,
  passport,
  nationalId,
  onNationalId,
  passportNumber,
  onPassportNumber,
  errors,
}: {
  idPrefix: 'cust' | 'ubo';
  passport: boolean;
  nationalId: string;
  onNationalId: (next: string) => void;
  passportNumber: string;
  onPassportNumber: (next: string) => void;
  errors: FormErrors;
}) {
  const { t } = useLanguage();
  const field = passport ? 'passportNumber' : 'nationalId';
  const id = `${idPrefix}-${passport ? 'passport' : 'national-id'}`;
  const number = useNationalNumber(nationalId, !passport);
  const error = errors.fieldError(field) ?? number.error;
  return (
    <>
      <label htmlFor={id} style={labelStyle}>
        {t(passport ? 'm3PassportNumber' : 'customerFieldNationalId')}
        {passport ? null : <RequiredMark />}
      </label>
      <input
        {...number.inputProps}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        name={idPrefix === 'cust' ? field : id}
        required={!passport}
        value={passport ? passportNumber : nationalId}
        onChange={(e) =>
          passport
            ? onPassportNumber(e.target.value)
            : onNationalId(e.target.value)
        }
        style={inputStyle}
      />
      {passport ? <Hint id={`${id}-hint`}>{t('m3PassportHint')}</Hint> : null}
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </>
  );
}

export function CustomerOnboardingWizard({
  prospectId = null,
}: {
  /** The prospective customer this file is opened from: what is known about it is not typed again. */
  prospectId?: string | null;
}) {
  const router = useRouter();
  const { t, language } = useLanguage();
  const [fileKind, setFileKind] = useState<CustomerFileKind | null>(null);
  const entity = fileKind === 'INDIVIDUAL' ? null : fileKind;
  const customerType: CustomerType | null =
    fileKind === null || fileKind === 'INDIVIDUAL' ? fileKind : 'CORPORATE';
  const steps = useMemo(() => stepsOf(fileKind), [fileKind]);
  const named = (field: string, usual: TranslationKey) =>
    t(fieldLabelOfKind(fileKind ?? undefined, field, usual));
  const numberLabel = named(
    'registrationNumber',
    'customerWizardRegistrationNumberLabel',
  );
  const natureLabel = named(
    'natureOfBusiness',
    'customerFieldNatureOfBusiness',
  );
  const neededToSave = (field: EntityField) =>
    entity !== null && ENTITY_KIND_RULES[entity].toSave.includes(field);
  const [stepIndex, setStepIndex] = useState(0);
  const profileForm = useRef<HTMLFormElement>(null);
  const refusal = useRef<HTMLParagraphElement>(null);
  const step = steps[stepIndex];

  /*
   * ⛔ `customer` AND `kyc` STATE ARE GONE, AND ESLINT IS WHAT NAMED THEM.
   *
   * They existed because step 2 created the row and steps 3-5 then read it — `customer.id` to POST
   * a UBO against, `customer.legalName` to print, `kyc.id` to submit. With the create at the last
   * button `finishOnboarding` holds both as locals and then navigates away, so the state was
   * WRITTEN and never READ: two setters called into nothing.
   *
   * ⚠️ Removed rather than left: dead state that still compiles is the `RecordFileFrame` class this
   * repository already paid for once — a thing nothing uses, quietly kept, asking for more props.
   */
  /*
   * 🔴 MESSAGE 74 ROW 1 — THESE HOLD WHAT WAS TYPED, NOT WHAT A SERVER RETURNED.
   *
   * They were `Ubo[]` and `CustomerDocument[]`, filled by a POST per row against a customer that
   * already existed — which is WHY free navigation was impossible: step 2 had already committed, so
   * there was nothing to go back to. «the last button is the only one that creates the customer and
   * starts KYC» is not a label change; it is this.
   */
  const [ubos, setUbos] = useState<OnboardingDraftUbo[]>([]);
  const [documents, setDocuments] = useState<OnboardingDraftDocument[]>([]);
  /** What this kind is asked for before approval and is not in the list yet. */
  const papersToBring = (entity ? ENTITY_KIND_RULES[entity].papers : []).filter(
    (paper) => !documents.some((d) => d.kind === paper),
  );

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

  // Module 3 — the passport a non-Jordanian gives instead of a national number, and the fields
  // asked for before KYC approval (owner decision 213/1).
  const [passportNumber, setPassportNumber] = useState('');
  const [details, setDetails] = useState<FileDetailsValues>(EMPTY_FILE_DETAILS);
  const lists = useCustomerFormLists();
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [taxRegistrationNumber, setTaxRegistrationNumber] = useState('');
  const [registeredAddress, setRegisteredAddress] = useState('');
  const [natureOfBusiness, setNatureOfBusiness] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [languagePreference, setLanguagePreference] =
    useState<LanguagePreference>('AR');

  // UBO mini-form — always an individual, so always the 4-part split.
  const [uboGivenName, setUboGivenName] = useState('');
  const [uboFatherName, setUboFatherName] = useState('');
  const [uboGrandfatherName, setUboGrandfatherName] = useState('');
  const [uboFamilyName, setUboFamilyName] = useState('');
  const [uboNationalId, setUboNationalId] = useState('');
  const [uboPassportNumber, setUboPassportNumber] = useState('');
  const [uboAddress, setUboAddress] = useState('');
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
  const [docPaper, setDocPaper] = useState<UploadedPaper | null>(null);
  const [docPaperBusy, setDocPaperBusy] = useState(false);
  const [docClassification, setDocClassification] =
    useState<DocumentClassification>('CONFIDENTIAL');
  // Nothing chosen until she chooses: an identity card and a passport open differently afterwards.
  const [docKind, setDocKind] = useState<CustomerPaperKind | ''>('');

  const [error, setError] = useState<string | null>(null);

  /*
   * ═══════════════════════════════════════════════════════════════════════════════════════════
   * THE DRAFT. «each step saved as she goes».
   *
   * `draftLoaded` gates the AUTOSAVE, not the render: saving before the first read has answered
   * would write an empty draft over a real one, which is the one way an autosave can destroy work.
   * The form renders immediately and fills in when the read lands, because a wizard that waits for
   * a network round trip to show its first question is a worse screen than one that fills in.
   */
  /*
   * 🔴 THE CUSTOMER THIS WIZARD HAS ALREADY CREATED, AND IT EXISTS TO MAKE A SECOND ONE IMPOSSIBLE.
   *
   * The last button does five things in order: create, attach the UBOs, attach the documents, start
   * KYC, submit it. There is no transaction across five routes — so a failure at step 3 leaves a
   * REAL customer behind, and the obvious handling («could not create the customer — try again»)
   * would be false AND would invite the one press that creates a duplicate.
   *
   * ⟶ Once this is set the finish button is GONE, replaced by the way on to the customer's own
   *   file. ⛔ Not merely disabled while submitting: a disabled control comes back, and what must
   *   not come back is the create.
   */
  const [createdCustomerId, setCreatedCustomerId] = useState<string | null>(
    null,
  );
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  /** A failed SAVE is said out loud; a failed READ is not — see the load effect. */
  const [draftError, setDraftError] = useState<string | null>(null);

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
    registrationNumber: numberLabel,
    dateOfBirth: t('customerFieldDateOfBirth'),
    nationality: t('impFieldNationality'),
    registeredAddress: t('customerFieldRegisteredAddress'),
    natureOfBusiness: natureLabel,
    taxRegistrationNumber: t('customerWizardTaxRegLabel'),
    languagePreference: t('customerFieldLanguagePreference'),
    contactPhone: t('customerFieldContactPhone'),
    contactEmail: t('customerFieldContactEmail'),
    passportNumber: t('m3PassportNumber'),
    placeOfBirth: t('m3PlaceOfBirth'),
    currentAddress: t('m3CurrentAddress'),
    permanentAddress: t('m3PermanentAddress'),
    relationshipPurpose: t('m3RelationshipPurpose'),
    country: t('m3Country'),
    legalFormCode: t('m3LegalForm'),
    capitalAmount: t('m3CapitalAmount'),
    registrationDate: named('registrationDate', 'm3RegistrationDate'),
    establishmentNationalNumber: t('m3EstablishmentNumber'),
    seniorManagementNames: named('seniorManagementNames', 'm3SeniorManagement'),
    foundingInstrument: named('foundingInstrument', 'c2KindProof'),
    registrationAuthority: t('c2KindRegisteredBy'),
    fundingSources: t('c2KindFunding'),
    authorizedSignatory: t('c2KindSignatory'),
    entityDescription: t('c2KindWhatIsIt'),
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
    passportNumber: t('m3PassportNumber'),
    address: t('m3OwnerAddress'),
  });
  const docErrors = useFieldErrors({
    paperId: t('m7PaperFile'),
    kind: t('customerPaperKindLabel'),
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

  /*
   * ═══════════════════════════════════════════════════════════════════════════════════════════
   * BACK IS ALWAYS FREE; FORWARD CHECKS THE STEP FIRST (walk 3, part 2, row 3).
   *
   * Messages 70 and 74 let every step be opened in any order and left all refusing to the last
   * button. Her third walk reversed the forward half: «التالي» passed with every required box empty,
   * up to the review. The button, Enter and the strip all go through `moveTo`.
   */
  function goTo(target: Step) {
    const idx = steps.indexOf(target);
    if (idx >= 0) {
      setStepIndex(idx);
      void persistDraft(target);
    }
  }

  /**
   * What stops a move forward, on the step that holds it, or null. `flushSync` puts that step on the
   * screen before its boxes are read, so a jump over the profile is checked like a step out of it.
   */
  function moveTo(target: Step) {
    const to = steps.indexOf(target);
    setError(null);
    if (to <= stepIndex) {
      goTo(target);
      return;
    }
    if (customerType === null) {
      setError(t('m7WizardChooseKindFirst'));
      return;
    }
    const profileAt = steps.indexOf('profile');
    if (to > profileAt) {
      flushSync(() => setStepIndex(profileAt));
      const form = profileForm.current;
      if (form && !profileErrors.check(form)) return;
    }
    const halfTyped: readonly [Step, boolean, TranslationKey][] = [
      [
        'ubos',
        customerType === 'CORPORATE' &&
          [
            uboGivenName,
            uboFatherName,
            uboGrandfatherName,
            uboFamilyName,
            uboNationalId,
            uboPassportNumber,
          ].some((typed) => typed.trim() !== ''),
        'm7WizardOwnerNotAdded',
      ],
      ['documents', docPaperBusy, 'm7PaperStillUploading'],
      ['documents', docPaper !== null, 'm7WizardPaperNotAttached'],
    ];
    for (const [at, waiting, sentence] of halfTyped) {
      const index = steps.indexOf(at);
      if (!waiting || index < 0 || to <= index) continue;
      flushSync(() => {
        setStepIndex(index);
        setError(t(sentence));
      });
      bringIntoView(refusal.current);
      return;
    }
    goTo(target);
  }

  /** Set once the prospective customer's data is in the form; only then does the save name it. */
  const [carriedFrom, setCarriedFrom] = useState<string | null>(null);

  /** The whole form, as the one document the api stores. Built in one place so a field added to the
   *  wizard and forgotten here is a field that visibly fails to survive a reload. */
  const draftBody = useCallback(
    (step: Step) => ({
      customerType,
      step,
      profile: {
        legalName,
        givenName,
        fatherName,
        grandfatherName,
        familyName,
        nationalId,
        dateOfBirth,
        nationality,
        registrationNumber,
        taxRegistrationNumber,
        registeredAddress,
        natureOfBusiness,
        contactPhone,
        contactEmail,
        languagePreference,
        passportNumber,
        ...(carriedFrom ? { prospectId: carriedFrom } : {}),
        ...(entity ? { entityKind: entity } : {}),
        ...details,
      },
      ubos,
      documents,
    }),
    [
      customerType,
      entity,
      legalName,
      givenName,
      fatherName,
      grandfatherName,
      familyName,
      nationalId,
      dateOfBirth,
      nationality,
      registrationNumber,
      taxRegistrationNumber,
      registeredAddress,
      natureOfBusiness,
      contactPhone,
      contactEmail,
      languagePreference,
      passportNumber,
      details,
      ubos,
      documents,
      carriedFrom,
    ],
  );

  /*
   * ⚠️ THE SAVE IS GUARDED BY `draftLoaded`, AND THAT GUARD IS LOAD-BEARING.
   *
   * Every field starts as `''`. A save that fired before the first read answered would write
   * fifteen empty strings over a real draft — the one way an autosave can destroy the work it
   * exists to protect. ⛔ So nothing is written until the read has returned, whatever it returned.
   */
  const persistDraft = useCallback(
    async (step: Step) => {
      if (!draftLoaded) return;
      try {
        const saved = await saveOnboardingDraft(draftBody(step));
        setDraftSavedAt(saved.updatedAt);
        setDraftError(null);
      } catch (err) {
        /*
         * ⛔ A FAILED SAVE IS SAID OUT LOUD AND DOES NOT BLOCK THE MOVE. She is mid-form; refusing
         * to let her reach step 4 because a background write failed would make the wizard WORSE
         * than the one with no draft at all. The sentence tells her what is at risk, which is the
         * only thing she can act on.
         */
        setDraftError(actionErrorText(err, t, 'customerWizardDraftSaveError'));
      }
    },
    [draftLoaded, draftBody, t],
  );

  /*
   * ⚠️ THE SAME SAVE, TAKING THE VALUES THAT HAVE NOT REACHED STATE YET.
   *
   * `setUbos(next)` does not change `ubos` until the next render, so an autosave fired from the
   * same handler would send the list WITHOUT the row just added. The symptom is the worst kind: the
   * row appears on screen, and is gone after a reload — so the feature looks built and silently is
   * not. ⟶ The caller hands in what it just computed, and that is what is sent.
   */
  const saveDraftWith = useCallback(
    async (override: {
      ubos?: OnboardingDraftUbo[];
      documents?: OnboardingDraftDocument[];
      customerType?: CustomerType | null;
    }) => {
      if (!draftLoaded) return;
      try {
        const saved = await saveOnboardingDraft({
          ...draftBody(steps[stepIndex] ?? 'type'),
          ...override,
        });
        setDraftSavedAt(saved.updatedAt);
        setDraftError(null);
      } catch (err) {
        setDraftError(actionErrorText(err, t, 'customerWizardDraftSaveError'));
      }
    },
    [draftLoaded, draftBody, steps, stepIndex, t],
  );

  /*
   * ═══════════════════════════════════════════════════════════════════════════════════════════
   * RESUMING. Runs once, and `draftLoaded` is set WHATEVER happens.
   *
   * ⛔ A FAILED READ IS NOT REPORTED TO HER. «We could not load your draft» on a screen she opened
   * to create a new customer is a sentence about a thing she may never have had — and the four of
   * five readers who have no draft would be told a read failed that found nothing to find. What it
   * must not do is leave `draftLoaded` false, because the autosave would then be dead for the whole
   * session and «saved as she goes» would silently stop being true.
   */
  /*
   * THE NAME TO SHOW BEFORE THERE IS A CUSTOMER.
   *
   * The UBO and document steps printed `customer.legalName` — which only existed because step 2 had
   * already created the row. ⚠️ For an INDIVIDUAL the server composes the four parts
   * (`composeFullName`, Part F item #4), so this is a LOCAL rendering of the same parts and not a
   * second source of truth: nothing is stored from it, and the review step says so by showing the
   * parts she typed rather than claiming a composed legal name.
   */
  const draftDisplayName = useMemo(() => {
    if (customerType === 'CORPORATE') return legalName.trim();
    return [givenName, fatherName, grandfatherName, familyName]
      .map((part) => part.trim())
      .filter((part) => part !== '')
      .join(' ');
  }, [
    customerType,
    legalName,
    givenName,
    fatherName,
    grandfatherName,
    familyName,
  ]);

  const [carryNote, setCarryNote] = useState<TranslationKey | null>(null);
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current) return;
    resumed.current = true;
    void (async () => {
      let unfinishedFor: string | null = null;
      try {
        const draft = await readOnboardingDraft();
        /*
         * ⚠️ `Array.isArray` AS WELL AS A TRUTH TEST, AND IT IS NOT DEFENSIVE NOISE.
         *
         * `every-route-both-themes.spec.ts` answers every api call with a bare `[]` — a catch-all
         * this repository added on purpose, and the recorded trap is that a screen handed an array
         * where it expects an envelope reads `[].profile` as `undefined` and carries on with
         * garbage. `[]` is TRUTHY, so a bare `if (draft)` admits it. ⟶ An array is not a draft.
         */
        if (draft && !Array.isArray(draft)) {
          if (draft.customerType) {
            unfinishedFor = draft.profile?.legalName ?? '';
          }
          setFileKind(draftKindOf(draft));
          const pr = draft.profile ?? {};
          setLegalName(pr.legalName ?? '');
          setGivenName(pr.givenName ?? '');
          setFatherName(pr.fatherName ?? '');
          setGrandfatherName(pr.grandfatherName ?? '');
          setFamilyName(pr.familyName ?? '');
          setNationalId(pr.nationalId ?? '');
          setDateOfBirth(pr.dateOfBirth ?? '');
          setNationality(pr.nationality ?? '');
          setPassportNumber(pr.passportNumber ?? '');
          setDetails({
            placeOfBirth: pr.placeOfBirth ?? '',
            currentAddress: pr.currentAddress ?? '',
            permanentAddress: pr.permanentAddress ?? '',
            relationshipPurpose: pr.relationshipPurpose ?? '',
            country: pr.country ?? '',
            legalFormCode: pr.legalFormCode ?? '',
            capitalAmount: pr.capitalAmount ?? '',
            registrationDate: pr.registrationDate ?? '',
            establishmentNationalNumber: pr.establishmentNationalNumber ?? '',
            seniorManagementNames: pr.seniorManagementNames ?? '',
            foundingInstrument: pr.foundingInstrument ?? '',
            registrationAuthority: pr.registrationAuthority ?? '',
            fundingSources: pr.fundingSources ?? '',
            authorizedSignatory: pr.authorizedSignatory ?? '',
            entityDescription: pr.entityDescription ?? '',
          });
          setRegistrationNumber(pr.registrationNumber ?? '');
          setTaxRegistrationNumber(pr.taxRegistrationNumber ?? '');
          setRegisteredAddress(pr.registeredAddress ?? '');
          setNatureOfBusiness(pr.natureOfBusiness ?? '');
          setContactPhone(pr.contactPhone ?? '');
          setContactEmail(pr.contactEmail ?? '');
          if (
            pr.languagePreference === 'AR' ||
            pr.languagePreference === 'EN'
          ) {
            setLanguagePreference(pr.languagePreference);
          }
          // Left half way and opened again from the menu: it is still that prospective customer's file.
          if (pr.prospectId) {
            setCarriedFrom(pr.prospectId);
            setCarryNote('c1ProspectCarried');
          }
          setUbos(draft.ubos ?? []);
          setDocuments(draft.documents ?? []);
          setDraftSavedAt(draft.updatedAt);
          /*
           * ⚠️ THE STEP IS RESTORED AGAINST THE STEP LIST THE RESTORED TYPE PRODUCES, not against
           * the one on screen a moment ago. An individual's list has no `ubos`, so a corporate
           * draft resumed on that step would otherwise land on `indexOf(...) === -1` and render
           * nothing at all.
           */
          const restoredSteps = stepsOf(draftKindOf(draft));
          const at = restoredSteps.indexOf(draft.step as Step);
          if (at >= 0) setStepIndex(at);
        }
      } catch {
        // Deliberately silent -- see the block comment above.
      } finally {
        setDraftLoaded(true);
      }
      if (prospectId === null) return;
      try {
        const prospect = await getProspect(prospectId);
        // Somebody else's unfinished form is never mixed with this one's name.
        if (
          unfinishedFor !== null &&
          unfinishedFor.trim() !== prospect.companyName.trim()
        ) {
          setCarryNote('c1ProspectDraftWaiting');
          return;
        }
        if (unfinishedFor === null) {
          setFileKind('COMPANY');
          setLegalName(prospect.companyName);
          setNatureOfBusiness(prospect.activity ?? prospect.sector ?? '');
          setRegisteredAddress(
            prospect.location ?? prospect.locationArea ?? '',
          );
          setStepIndex(CORPORATE_STEPS.indexOf('profile'));
        }
        setCarriedFrom(prospectId);
        setCarryNote('c1ProspectCarried');
      } catch {
        setCarryNote('c1ProspectNotRead');
      }
    })();
  }, [prospectId]);

  /**
   * LAYER 1 — the write, with the officer's answer attached when there was a question.
   *
   * Split out of `handleProfileSubmit` so the duplicate warning's "a different person" button and an
   * ordinary submit reach the SAME code: two copies would be two places for the answer to stop being
   * sent, and the answer not being sent is indistinguishable from no warning having fired.
   */
  async function finishOnboarding(answer?: {
    samePerson: boolean;
    matchCount: number;
  }) {
    if (!customerType || !fileKind) return;
    setError(null);
    profileErrors.clear();
    setIsSubmitting(true);
    /*
     * ⚠️ A LOCAL, NOT THE STATE, AND THE DIFFERENCE IS WHETHER THE BRANCH BELOW EVER FIRES.
     *
     * `setCreatedCustomerId` does not change `createdCustomerId` until the next render, so a
     * `catch` in this same invocation reads the value from BEFORE the create — `null` — and the
     * «the customer is real» branch would be unreachable. The state still exists, for the RENDER;
     * this is what the error path reads. Same stale-closure shape as the autosave in
     * `handleAddUbo`, which is why both carry the note.
     */
    let created: string | null = null;
    try {
      const createdCustomer = await createCustomer({
        customerType,
        prospectId: carriedFrom ?? undefined,
        duplicateNameSamePerson: answer?.samePerson,
        duplicateNameMatchCount: answer?.matchCount,
        legalName: customerType === 'CORPORATE' ? legalName : undefined,
        givenName: customerType === 'INDIVIDUAL' ? givenName : undefined,
        fatherName:
          customerType === 'INDIVIDUAL' ? fatherName || undefined : undefined,
        grandfatherName:
          customerType === 'INDIVIDUAL'
            ? grandfatherName || undefined
            : undefined,
        familyName: customerType === 'INDIVIDUAL' ? familyName : undefined,
        // A Jordanian gives a national number and anybody else a passport, never both from here.
        nationalId:
          customerType === 'INDIVIDUAL' && !asksForPassport(nationality)
            ? nationalId
            : undefined,
        passportNumber:
          customerType === 'INDIVIDUAL' && asksForPassport(nationality)
            ? passportNumber || undefined
            : undefined,
        dateOfBirth:
          customerType === 'INDIVIDUAL' && dateOfBirth
            ? dateOfBirth
            : undefined,
        // Both kinds: a company has a nationality too (owner decision 213/1).
        nationality: nationality || undefined,
        entityKind: entity ?? undefined,
        registrationNumber:
          entity && kindHoldsField(entity, 'registrationNumber')
            ? registrationNumber.trim() || undefined
            : undefined,
        taxRegistrationNumber: taxRegistrationNumber || undefined,
        registeredAddress:
          customerType === 'CORPORATE' ? registeredAddress : undefined,
        natureOfBusiness:
          customerType === 'CORPORATE' ? natureOfBusiness : undefined,
        contactPhone,
        contactEmail,
        languagePreference,
        ...fileDetailsForKind(fileKind, details),
        ...(entity && kindHoldsField(entity, 'seniorManagementNames')
          ? {
              seniorManagementNames: namesFromLines(
                details.seniorManagementNames,
              ),
            }
          : {}),
      });
      created = createdCustomer.id;
      setCreatedCustomerId(createdCustomer.id);

      /*
       * ═══════════════════════════════════════════════════════════════════════════════════════
       * THE ROWS SHE TYPED, ATTACHED NOW RATHER THAN AS SHE TYPED THEM.
       *
       * ⚠️ SEQUENTIAL AND NOT `Promise.all`. Each of these writes an audit row and, for a UBO, an
       * `ENCRYPTION_KEY_USED` row — and the api's own rate limiter is per-caller. Firing twenty at
       * once makes the order they land in undefined, which for a trail a compliance officer reads
       * as «what was attached to this file, in what order» is a worse answer than being slower.
       *
       * ⛔ AND A FAILURE HERE DOES NOT ROLL THE CUSTOMER BACK. There is no transaction across three
       * routes, and inventing one by deleting the customer would be worse: the customer is real,
       * KYC has not started yet, and what she needs is to be told which row did not attach — not to
       * find the whole afternoon gone. The catch below says exactly that.
       */
      // What was typed under another kind stays in the draft and is not sent.
      for (const u of steps.includes('ubos') ? ubos : []) {
        await addUbo(createdCustomer.id, {
          givenName: u.givenName ?? '',
          fatherName: u.fatherName || undefined,
          grandfatherName: u.grandfatherName || undefined,
          familyName: u.familyName ?? '',
          nationalId: asksForPassport(u.nationality)
            ? undefined
            : (u.nationalId ?? ''),
          passportNumber: u.passportNumber || undefined,
          address: u.address || undefined,
          dateOfBirth: u.dateOfBirth || undefined,
          nationality: u.nationality || undefined,
          ownershipPercent: u.ownershipPercent
            ? Number(u.ownershipPercent)
            : undefined,
          isPep: u.isPep ?? false,
        });
      }

      for (const d of documents) {
        // A row an older draft kept has no file behind it; its row says so and is not sent.
        if (!d.paperId) continue;
        // A row kept before the kind was asked has none: the api files it as a paper whose kind
        // nobody has said, which opens as an identity paper until somebody says.
        await addCustomerDocument(createdCustomer.id, {
          classification: d.classification ?? 'CONFIDENTIAL',
          paperId: d.paperId,
          kind: d.kind,
        });
      }

      const createdKyc = await startKyc(createdCustomer.id);
      setDuplicateMatches(null);

      /*
       * SUBMITTING THE FILE IS PART OF THE SAME ACT. The wizard used to create at step 2 and submit
       * at step 5, so «create» and «submit» were two presses with three screens between them. One
       * button now does what those two did, in the order they did it, and the END STATE is
       * unchanged — which is what makes this a navigation fix rather than a behaviour change.
       */
      await submitKyc(createdKyc.id);

      /*
       * ⛔ THE DRAFT IS DISCARDED ONLY AFTER THE CUSTOMER IS REAL AND ITS FILE IS IN. A discard
       * placed before any of the above would delete the typing on the very failure it needs to
       * survive. ⚠️ And a failed discard is SWALLOWED: the customer exists, and refusing to
       * navigate because a cleanup did not land would strand her on a wizard whose work is done.
       */
      try {
        await discardOnboardingDraft();
      } catch {
        // See above. A stale draft is resumed and overwritten; a lost customer is not.
      }

      router.push(`/customers/${createdCustomer.id}`);
    } catch (err) {
      /*
       * OWNER DECISION 172 — her sentences, under the fields, never the server's English.
       *
       * This read `err instanceof ApiError ? err.message : t('customerWizardCreateError')`, so a
       * two-letter nationality typed in lower case printed `nationality must match /^[A-Z]{2}$/`
       * — a regular expression, at a broker. ⛔ And the banner is NOT set here: `capture` decides
       * between decision 176's line, a business refusal and nothing, from the fields it actually
       * found, so the two cannot disagree.
       *
       * ⚠️ AND IT SENDS HER TO THE PROFILE STEP, because that is where the fields it marks are. A
       * refusal naming «الاسم الأول» read on the review step marks a control that is not on screen
       * — the recorded «a marked control the reader never sees» defect, which this wizard already
       * carries three copies of the field maps to avoid.
       */
      /*
       * 🔴 TWO FAILURES WEAR ONE `catch`, AND THEY ARE NOT THE SAME EVENT.
       *
       * If `createCustomer` was refused there is no customer and the fields it named are the fix —
       * `capture` words them and the reader goes back to the step that holds them.
       *
       * ⛔ IF ANYTHING AFTER IT FAILED, THE CUSTOMER IS REAL. Saying «could not create the customer
       * — try again» there is false twice over: it did create, and the retry it invites is what
       * makes a duplicate. Layer 1 of duplicate prevention is a whole feature on this very screen;
       * handing it a second create from the error path would be the defect it exists to stop.
       */
      if (created) {
        setError(t('customerWizardPartlyAttachedError'));
        return;
      }
      profileErrors.capture(err, 'customerWizardCreateError');
      setStepIndex(steps.indexOf('profile'));
    } finally {
      setIsSubmitting(false);
    }
  }

  /*
   * ═══════════════════════════════════════════════════════════════════════════════════════════
   * THE LAST BUTTON. «the last button is the only one that creates the customer and starts KYC».
   *
   * 🔴 THE DUPLICATE CHECK MOVED HERE WITH THE CREATE, AND IT HAD TO. Layer 1 asks «is this person
   * already on your book» and its whole purpose is to be answered BEFORE a row is written. While
   * the create lived on step 2 the check lived there too; moving the create and leaving the check
   * behind would have asked the question three screens before the act it governs, so an officer
   * could answer «a different person», walk forward, and create on a judgement she made about a
   * form she has since edited.
   */
  async function handleFinish() {
    if (!customerType) return;

    // CORPORATE goes straight through: a company is keyed on its registration number by a hard unique
    // index, so there is no judgement to ask for — a collision is refused by the database and surfaces
    // as the create's own error. Only a PERSON gets a warning, because only a person can legitimately
    // share a name with somebody else.
    if (customerType !== 'INDIVIDUAL') {
      await finishOnboarding();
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
      setError(actionErrorText(err, t, 'customerDuplicateCheckFailed'));
      await finishOnboarding();
      return;
    }
    setIsSubmitting(false);

    if (check.matches.length === 0) {
      await finishOnboarding();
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
      setError(actionErrorText(err, t, 'customerDuplicateCheckFailed'));
    } finally {
      setIsSubmitting(false);
    }
  }

  /*
   * ⚠️ NOT `async`, AND NOT A POST. A UBO row is added to the draft and travels to the server with
   * every other field on the next save — because there is no customer yet to attach it to, which is
   * the whole of row 1. `addUbo` is still the call that writes it, once, from `finishOnboarding`.
   */
  function handleAddUbo(e: FormEvent) {
    e.preventDefault();
    setError(null);
    uboErrors.clear();
    const row: OnboardingDraftUbo = {
      givenName: uboGivenName,
      fatherName: uboFatherName || undefined,
      grandfatherName: uboGrandfatherName || undefined,
      familyName: uboFamilyName,
      nationalId: asksForPassport(uboNationality) ? undefined : uboNationalId,
      passportNumber: asksForPassport(uboNationality)
        ? uboPassportNumber || undefined
        : undefined,
      address: uboAddress || undefined,
      dateOfBirth: uboDateOfBirth || undefined,
      nationality: uboNationality || undefined,
      ownershipPercent: uboOwnershipPercent || undefined,
      isPep: uboIsPep,
    };
    const next = [...ubos, row];
    setUbos(next);
    setUboGivenName('');
    setUboFatherName('');
    setUboGrandfatherName('');
    setUboFamilyName('');
    setUboNationalId('');
    setUboPassportNumber('');
    setUboAddress('');
    setUboDateOfBirth('');
    setUboNationality('');
    setUboOwnershipPercent('');
    setUboIsPep(false);
    /*
     * ⚠️ SAVED FROM `next`, NOT FROM A RE-READ OF STATE. `setUbos` does not update `ubos` until the
     * next render, so a `persistDraft` call here would send the list WITHOUT the row just added —
     * which is the classic stale-closure autosave, and it would look like the row saved and then
     * vanished on reload.
     */
    void saveDraftWith({ ubos: next });
  }

  /*
   * «ابدأ جديد» — discard the draft and empty the form.
   *
   * 🔴 THIS IS WHAT A RESUMABLE DRAFT COSTS. One draft per person means an abandoned half-filled
   * form is resumed every time the wizard opens, so without this there is no way to begin a
   * DIFFERENT customer — the feature would have made the screen unusable for its second use.
   *
   * ⚠️ THE SERVER ROW GOES FIRST. Clearing the fields and then failing to delete would leave an
   * empty form over a live draft, and the next autosave would overwrite the draft with blanks —
   * destroying the work she was trying to set aside, which is the opposite of what she pressed.
   */
  async function handleStartNew() {
    setError(null);
    setIsSubmitting(true);
    try {
      await discardOnboardingDraft();
      setFileKind(null);
      setLegalName('');
      setGivenName('');
      setFatherName('');
      setGrandfatherName('');
      setFamilyName('');
      setNationalId('');
      setDateOfBirth('');
      setNationality('');
      setPassportNumber('');
      setDetails(EMPTY_FILE_DETAILS);
      setRegistrationNumber('');
      setTaxRegistrationNumber('');
      setRegisteredAddress('');
      setNatureOfBusiness('');
      setContactPhone('');
      setContactEmail('');
      setLanguagePreference('AR');
      setUbos([]);
      setDocuments([]);
      setDuplicateMatches(null);
      setDuplicateAbandoned(false);
      setDraftSavedAt(null);
      setDraftError(null);
      setStepIndex(0);
    } catch (err) {
      setError(actionErrorText(err, t, 'customerWizardDraftSaveError'));
    } finally {
      setIsSubmitting(false);
    }
  }

  /** Removing a row she typed by mistake. The draft is the only copy, so this is a real act. */
  function handleRemoveUbo(index: number) {
    const next = ubos.filter((_, i) => i !== index);
    setUbos(next);
    void saveDraftWith({ ubos: next });
  }

  /** Same as `handleAddUbo`: a row in the draft, written once by `finishOnboarding`. */
  function handleAddDocument(e: FormEvent) {
    e.preventDefault();
    if (docPaper === null || docKind === '') return;
    setError(null);
    docErrors.clear();
    const row: OnboardingDraftDocument = {
      classification: docClassification,
      fileName: docPaper.fileName,
      paperId: docPaper.id,
      kind: docKind,
    };
    const next = [...documents, row];
    setDocuments(next);
    setDocPaper(null);
    setDocKind('');
    setDocClassification('CONFIDENTIAL');
    void saveDraftWith({ documents: next });
  }

  function handleRemoveDocument(index: number) {
    const paperId = documents[index]?.paperId;
    // The draft forgets the row either way; a file left behind is removed with the draft.
    if (paperId) void discardPaper(paperId).catch(() => undefined);
    const next = documents.filter((_, i) => i !== index);
    setDocuments(next);
    void saveDraftWith({ documents: next });
  }

  return (
    <section style={sectionStyle}>
      {/*
        OWNER DECISION 241/5 — the bell opens this form for a paper left behind in its papers step.
        That step is not the first, so the paper is offered here until the reader reaches it; taken
        here, it stands in its box there.
      */}
      {step !== 'documents' ? (
        <OfferedPapers
          boxName="paperId"
          empty={docPaper === null}
          onUse={setDocPaper}
          testId="wizard-paper"
        />
      ) : null}
      {/*
        THE STEP LIST, EACH ONE A BUTTON. None is disabled: a press forward over an unfinished step
        opens that step and says what is missing (`moveTo`).

        `aria-current` rather than `aria-selected`, because this is a `<nav>` of destinations within
        one form and not a `tablist` — the distinction message 71 paid for on the record screens.
      */}
      {/* ⛔ NO NEW ARABIC FOR THE NAV'S NAME: `commonNextStep` is the key `RecordFileFrame`
          already passes as a step strip's `pathLabel`, so this is the word the product already
          uses to name a strip of steps rather than a fifth phrase for the same thing. */}
      <nav style={stepIndicatorStyle} aria-label={t('commonNextStep')}>
        {steps.map((s, i) => (
          <button
            key={s}
            type="button"
            data-step={s}
            aria-current={i === stepIndex ? 'step' : undefined}
            style={stepPillStyle(i === stepIndex, i < stepIndex)}
            onClick={() => moveTo(s)}
          >
            {i + 1}. {t(STEP_LABEL_KEY[s])}
          </button>
        ))}
      </nav>

      {/*
        ⚠️ THE DRAFT'S OWN LINE, AND IT IS NOT AN ALERT. «each step saved as she goes» is invisible
        unless the screen says so — a save she can only verify by reloading is a feature she has to
        take on trust. The failure sentence IS `role="alert"`, because that one is about something
        at risk.
      */}
      {carryNote ? (
        <Note
          tone={carryNote === 'c1ProspectCarried' ? 'info' : 'warning'}
          role="status"
          data-testid="prospect-carried"
        >
          {t(carryNote)}
        </Note>
      ) : null}
      {draftError ? (
        <p role="alert" style={errorStyle}>
          {draftError}
        </p>
      ) : draftSavedAt ? (
        <p data-testid="draft-saved-at" style={draftSavedLineStyle}>
          {t('customerWizardDraftSavedLabel')}:{' '}
          {formatDateTimeToMinute(draftSavedAt, language)}
        </p>
      ) : null}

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
      {(error ??
      profileErrors.banner ??
      uboErrors.banner ??
      docErrors.banner) ? (
        <p ref={refusal} role="alert" tabIndex={-1} style={errorStyle}>
          {error ??
            profileErrors.banner ??
            uboErrors.banner ??
            docErrors.banner}
        </p>
      ) : null}

      {step === 'type' ? (
        <div>
          <h2 style={{ marginTop: 0 }}>{t('customerWizardTypeQuestion')}</h2>
          {/* One press on a card chooses and goes on, so this step has no «التالي». */}
          <div style={kindCardsStyle}>
            {KINDS.map(({ kind, icon, hint }) => (
              <OpenableCard
                key={kind}
                label={t(fileKindLabel(kind))}
                data-kind-card={kind}
                data-chosen={fileKind === kind ? '' : undefined}
                onOpen={() => {
                  setFileKind(kind);
                  setError(null);
                  setStepIndex(1);
                }}
              >
                <Card
                  style={fileKind === kind ? kindChosenStyle : kindCardStyle}
                  contentStyle={kindCardContentStyle}
                >
                  <IconBadge name={icon} />
                  <strong data-kind-name="">{t(fileKindLabel(kind))}</strong>
                  <span data-kind-hint="" style={cardIntroStyle}>
                    {t(hint)}
                  </span>
                </Card>
              </OpenableCard>
            ))}
          </div>
        </div>
      ) : null}

      {step === 'profile' ? (
        /* `noValidate`: the refusals are ours (`profileErrors.check`), never the browser's English. */
        <form
          ref={profileForm}
          method="post"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            moveTo(steps[stepIndex + 1] ?? 'review');
          }}
        >
          <TypedDraft />
          <h2 style={{ marginTop: 0 }}>
            {t(PROFILE_HEADING[fileKind ?? 'INDIVIDUAL'])}
          </h2>
          {customerType === 'INDIVIDUAL' ? (
            <div style={identityRowStyle}>
              <div style={fieldStyle}>
                <label htmlFor="cust-given-name" style={labelStyle}>
                  {t('customerFieldGivenName')}
                  <RequiredMark />
                </label>
                <input
                  {...profileErrors.fieldProps(
                    'givenName',
                    'cust-given-name-error',
                  )}
                  name="givenName"
                  id="cust-given-name"
                  required
                  dir="auto"
                  value={givenName}
                  onChange={(e) => setGivenName(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('givenName') ? (
                  <FieldError id="cust-given-name-error">
                    {profileErrors.fieldError('givenName')}
                  </FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="cust-father-name" style={labelStyle}>
                  {t('customerWizardFatherNameOptionalLabel')}
                </label>
                <input
                  {...profileErrors.fieldProps(
                    'fatherName',
                    'cust-father-name-error',
                  )}
                  name="fatherName"
                  id="cust-father-name"
                  dir="auto"
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('fatherName') ? (
                  <FieldError id="cust-father-name-error">
                    {profileErrors.fieldError('fatherName')}
                  </FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="cust-grandfather-name" style={labelStyle}>
                  {t('customerWizardGrandfatherNameOptionalLabel')}
                </label>
                <input
                  {...profileErrors.fieldProps(
                    'grandfatherName',
                    'cust-grandfather-name-error',
                  )}
                  name="grandfatherName"
                  id="cust-grandfather-name"
                  dir="auto"
                  value={grandfatherName}
                  onChange={(e) => setGrandfatherName(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('grandfatherName') ? (
                  <FieldError id="cust-grandfather-name-error">
                    {profileErrors.fieldError('grandfatherName')}
                  </FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="cust-family-name" style={labelStyle}>
                  {t('customerFieldFamilyName')}
                  <RequiredMark />
                </label>
                <input
                  {...profileErrors.fieldProps(
                    'familyName',
                    'cust-family-name-error',
                  )}
                  name="familyName"
                  id="cust-family-name"
                  required
                  dir="auto"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('familyName') ? (
                  <FieldError id="cust-family-name-error">
                    {profileErrors.fieldError('familyName')}
                  </FieldError>
                ) : null}
              </div>
            </div>
          ) : null}
          <div style={identityRowStyle}>
            {customerType === 'CORPORATE' ? (
              <div style={fieldStyle}>
                <label htmlFor="cust-legal-name" style={labelStyle}>
                  {t('customerWizardLegalNameLabel')}
                  <RequiredMark />
                </label>
                <input
                  {...profileErrors.fieldProps(
                    'legalName',
                    'cust-legal-name-error',
                  )}
                  name="legalName"
                  id="cust-legal-name"
                  required
                  dir="auto"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('legalName') ? (
                  <FieldError id="cust-legal-name-error">
                    {profileErrors.fieldError('legalName')}
                  </FieldError>
                ) : null}
              </div>
            ) : null}
            {entity && kindHoldsField(entity, 'registrationNumber') ? (
              <div style={fieldStyle}>
                <label htmlFor="cust-registration-number" style={labelStyle}>
                  {numberLabel}
                  {neededToSave('registrationNumber') ? <RequiredMark /> : null}
                </label>
                <input
                  {...profileErrors.fieldProps(
                    'registrationNumber',
                    'cust-registration-number-error',
                  )}
                  name="registrationNumber"
                  id="cust-registration-number"
                  required={neededToSave('registrationNumber')}
                  dir="auto"
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('registrationNumber') ? (
                  <FieldError id="cust-registration-number-error">
                    {profileErrors.fieldError('registrationNumber')}
                  </FieldError>
                ) : null}
              </div>
            ) : null}
          </div>

          {neededToSave('entityDescription') ? (
            <div style={identityRowStyle}>
              <div style={fieldStyle}>
                <label htmlFor="cust-what-is-it" style={labelStyle}>
                  {t('c2KindWhatIsIt')}
                  <RequiredMark />
                </label>
                <input
                  {...profileErrors.fieldProps(
                    'entityDescription',
                    'cust-what-is-it-error',
                  )}
                  name="entityDescription"
                  id="cust-what-is-it"
                  required
                  dir="auto"
                  value={details.entityDescription}
                  onChange={(e) =>
                    setDetails((prev) => ({
                      ...prev,
                      entityDescription: e.target.value,
                    }))
                  }
                  style={inputStyle}
                />
                <Hint id="cust-what-is-it-hint">{t('c2KindWhatIsItHint')}</Hint>
                {profileErrors.fieldError('entityDescription') ? (
                  <FieldError id="cust-what-is-it-error">
                    {profileErrors.fieldError('entityDescription')}
                  </FieldError>
                ) : null}
              </div>
            </div>
          ) : null}

          {/*
            WHO THE CUSTOMER IS — module 3, owner decision 213/1. The nationality comes first because
            it decides which number is asked for: a national number for a Jordanian, a passport for
            anybody else. Both kinds give a nationality; a birth date belongs to a person.
          */}
          <div style={identityRowStyle}>
            <div style={countryBesideLabelsStyle}>
              <CountryField
                label={t('impFieldNationality')}
                lists={lists}
                value={nationality}
                onChange={setNationality}
                name="nationality"
                error={profileErrors.fieldError('nationality')}
                required
                testId="cust-nationality-picker"
              />
            </div>
            {customerType === 'INDIVIDUAL' ? (
              <>
                <div style={fieldStyle}>
                  <label htmlFor="cust-date-of-birth" style={labelStyle}>
                    {t('customerFieldDateOfBirth')}
                    <RequiredMark />
                  </label>
                  <DateInput
                    {...profileErrors.fieldProps(
                      'dateOfBirth',
                      'cust-date-of-birth-error',
                    )}
                    name="dateOfBirth"
                    id="cust-date-of-birth"
                    required
                    max={todayForDateInput()}
                    boundsLabel={t('customerFieldDateOfBirth')}
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    style={inputStyle}
                  />
                  {profileErrors.fieldError('dateOfBirth') ? (
                    <FieldError id="cust-date-of-birth-error">
                      {profileErrors.fieldError('dateOfBirth')}
                    </FieldError>
                  ) : null}
                </div>
                <div style={fieldStyle}>
                  <IdentityNumberField
                    idPrefix="cust"
                    passport={asksForPassport(nationality)}
                    nationalId={nationalId}
                    onNationalId={setNationalId}
                    passportNumber={passportNumber}
                    onPassportNumber={setPassportNumber}
                    errors={profileErrors}
                  />
                </div>
              </>
            ) : null}
          </div>

          {customerType === 'CORPORATE' ? (
            <div style={identityRowStyle}>
              <div style={fieldStyle}>
                <label htmlFor="cust-address" style={labelStyle}>
                  {t('customerFieldRegisteredAddress')}
                  <RequiredMark />
                </label>
                <input
                  {...profileErrors.fieldProps(
                    'registeredAddress',
                    'cust-address-error',
                  )}
                  name="registeredAddress"
                  id="cust-address"
                  required
                  dir="auto"
                  value={registeredAddress}
                  onChange={(e) => setRegisteredAddress(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('registeredAddress') ? (
                  <FieldError id="cust-address-error">
                    {profileErrors.fieldError('registeredAddress')}
                  </FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="cust-nature" style={labelStyle}>
                  {natureLabel}
                  <RequiredMark />
                </label>
                <input
                  {...profileErrors.fieldProps(
                    'natureOfBusiness',
                    'cust-nature-error',
                  )}
                  name="natureOfBusiness"
                  id="cust-nature"
                  required
                  dir="auto"
                  value={natureOfBusiness}
                  onChange={(e) => setNatureOfBusiness(e.target.value)}
                  style={inputStyle}
                />
                {profileErrors.fieldError('natureOfBusiness') ? (
                  <FieldError id="cust-nature-error">
                    {profileErrors.fieldError('natureOfBusiness')}
                  </FieldError>
                ) : null}
              </div>
            </div>
          ) : null}

          <div style={identityRowStyle}>
            <div style={fieldStyle}>
              <label htmlFor="cust-tax-reg" style={labelStyle}>
                {t('customerWizardTaxRegLabel')}
              </label>
              <input
                {...profileErrors.fieldProps(
                  'taxRegistrationNumber',
                  'cust-tax-reg-error',
                )}
                name="taxRegistrationNumber"
                id="cust-tax-reg"
                dir="auto"
                value={taxRegistrationNumber}
                onChange={(e) => setTaxRegistrationNumber(e.target.value)}
                style={inputStyle}
              />
              {profileErrors.fieldError('taxRegistrationNumber') ? (
                <FieldError id="cust-tax-reg-error">
                  {profileErrors.fieldError('taxRegistrationNumber')}
                </FieldError>
              ) : null}
            </div>
            <div style={fieldStyle}>
              <label htmlFor="cust-language" style={labelStyle}>
                {t('customerFieldLanguagePreference')}
              </label>
              <Select
                {...profileErrors.fieldProps(
                  'languagePreference',
                  'cust-language-error',
                )}
                name="languagePreference"
                id="cust-language"
                value={languagePreference}
                onChange={(e) =>
                  setLanguagePreference(e.target.value as LanguagePreference)
                }
                style={inputStyle}
              >
                <option value="AR">
                  {t('customerWizardLanguageArabicOption')}
                </option>
                <option value="EN">
                  {t('customerWizardLanguageEnglishOption')}
                </option>
              </Select>
              {profileErrors.fieldError('languagePreference') ? (
                <FieldError id="cust-language-error">
                  {profileErrors.fieldError('languagePreference')}
                </FieldError>
              ) : null}
            </div>
          </div>

          <div style={identityRowStyle}>
            <div style={fieldStyle}>
              <label htmlFor="cust-phone" style={labelStyle}>
                {t('customerFieldContactPhone')}
                <RequiredMark />
              </label>
              <PhoneInput
                {...profileErrors.fieldProps(
                  'contactPhone',
                  'cust-phone-error',
                )}
                name="contactPhone"
                id="cust-phone"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                style={inputStyle}
              />
              {profileErrors.fieldError('contactPhone') ? (
                <FieldError id="cust-phone-error">
                  {profileErrors.fieldError('contactPhone')}
                </FieldError>
              ) : null}
            </div>
            <div style={fieldStyle}>
              <label htmlFor="cust-email" style={labelStyle}>
                {t('customerFieldContactEmail')}
                <RequiredMark />
              </label>
              <input
                {...profileErrors.fieldProps(
                  'contactEmail',
                  'cust-email-error',
                )}
                name="contactEmail"
                id="cust-email"
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                style={inputStyle}
              />
              {profileErrors.fieldError('contactEmail') ? (
                <FieldError id="cust-email-error">
                  {profileErrors.fieldError('contactEmail')}
                </FieldError>
              ) : null}
            </div>
          </div>

          {fileKind ? (
            <div style={beforeKycStyle}>
              <FormSection
                title={t('m3BeforeKycHeading')}
                description={t('m3BeforeKycBlurb')}
                data-testid="wizard-before-kyc"
              >
                <FormCell span={12}>
                  <FileDetailsFields
                    kind={fileKind}
                    asksWhatItIs={false}
                    values={details}
                    onChange={(field, value) =>
                      setDetails((prev) => ({ ...prev, [field]: value }))
                    }
                    lists={lists}
                    fieldError={profileErrors.fieldError}
                  />
                </FormCell>
              </FormSection>
            </div>
          ) : null}
        </form>
      ) : null}

      {step === 'ubos' ? (
        <div>
          <h2 style={{ marginTop: 0 }}>{t('customerUbosHeading')}</h2>
          <p style={{ opacity: 0.8 }}>
            {t('customerWizardUbosIntroPrefix')} <bdi>{draftDisplayName}</bdi>
            {t('customerWizardUbosIntroSuffix')}
          </p>
          {entity && ENTITY_KIND_RULES[entity].owners === 'MAY_BE_RECORDED' ? (
            <Note tone="info">{t('c2KindOwnersMayBe')}</Note>
          ) : null}
          {/*
            ⚠️ KEYED BY INDEX, AND THAT IS CORRECT HERE RATHER THAN A SHORTCUT. These rows have no
            id because they have never been to the server — the id used to come from `addUbo`'s
            response, which is the POST that row 1 removed. The list is append-and-remove only,
            never reordered, so the index IS the row's identity until it is written.

            ⛔ And the name is the PARTS she typed, not a composed `fullName`: that string is
            `composeFullName`'s to make, server-side, and inventing it here would put a second
            composition rule in the product for the sake of one line of display.
          */}
          {ubos.map((u, i) => (
            <div key={i} style={repeatableRowStyle}>
              <strong>
                <bdi>
                  {[u.givenName, u.fatherName, u.grandfatherName, u.familyName]
                    .filter((part) => (part ?? '').trim() !== '')
                    .join(' ')}
                </bdi>
              </strong>
              {u.ownershipPercent ? (
                <span> — {u.ownershipPercent}%</span>
              ) : null}
              {u.isPep ? <span> — {t('customerUboPep')}</span> : null}{' '}
              <Button
                variant="ghost"
                size="sm"
                data-testid="draft-remove-ubo"
                onClick={() => handleRemoveUbo(i)}
              >
                {t('customerWizardRemoveRowButton')}
              </Button>
            </div>
          ))}
          <Form
            labels={{
              'ubo-given-name': t('customerFieldGivenName'),
              'ubo-family-name': t('customerFieldFamilyName'),
              'ubo-national-id': t('customerFieldNationalId'),
            }}

            onValidSubmit={(e) => void handleAddUbo(e)}
            style={repeatableRowStyle}
          >
            <div style={identityRowStyle}>
              <div style={fieldStyle}>
                <label htmlFor="ubo-given-name" style={labelStyle}>
                  {t('customerFieldGivenName')}
                  <RequiredMark />
                </label>
                <input
                  {...uboErrors.fieldProps('givenName', 'ubo-given-name-error')}
                  id="ubo-given-name"
                  name="ubo-given-name"
                  required
                  dir="auto"
                  value={uboGivenName}
                  onChange={(e) => setUboGivenName(e.target.value)}
                  style={inputStyle}
                />
                {uboErrors.fieldError('givenName') ? (
                  <FieldError id="ubo-given-name-error">
                    {uboErrors.fieldError('givenName')}
                  </FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="ubo-father-name" style={labelStyle}>
                  {t('customerWizardFatherNameOptionalLabel')}
                </label>
                <input
                  {...uboErrors.fieldProps(
                    'fatherName',
                    'ubo-father-name-error',
                  )}
                  id="ubo-father-name"
                  dir="auto"
                  value={uboFatherName}
                  onChange={(e) => setUboFatherName(e.target.value)}
                  style={inputStyle}
                />
                {uboErrors.fieldError('fatherName') ? (
                  <FieldError id="ubo-father-name-error">
                    {uboErrors.fieldError('fatherName')}
                  </FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="ubo-grandfather-name" style={labelStyle}>
                  {t('customerWizardGrandfatherNameOptionalLabel')}
                </label>
                <input
                  {...uboErrors.fieldProps(
                    'grandfatherName',
                    'ubo-grandfather-name-error',
                  )}
                  id="ubo-grandfather-name"
                  dir="auto"
                  value={uboGrandfatherName}
                  onChange={(e) => setUboGrandfatherName(e.target.value)}
                  style={inputStyle}
                />
                {uboErrors.fieldError('grandfatherName') ? (
                  <FieldError id="ubo-grandfather-name-error">
                    {uboErrors.fieldError('grandfatherName')}
                  </FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="ubo-family-name" style={labelStyle}>
                  {t('customerFieldFamilyName')}
                  <RequiredMark />
                </label>
                <input
                  {...uboErrors.fieldProps(
                    'familyName',
                    'ubo-family-name-error',
                  )}
                  id="ubo-family-name"
                  name="ubo-family-name"
                  required
                  dir="auto"
                  value={uboFamilyName}
                  onChange={(e) => setUboFamilyName(e.target.value)}
                  style={inputStyle}
                />
                {uboErrors.fieldError('familyName') ? (
                  <FieldError id="ubo-family-name-error">
                    {uboErrors.fieldError('familyName')}
                  </FieldError>
                ) : null}
              </div>
            </div>
            <div style={identityRowStyle}>
              <div style={countryBesideLabelsStyle}>
                <CountryField
                  label={t('impFieldNationality')}
                  lists={lists}
                  value={uboNationality}
                  onChange={setUboNationality}
                  error={uboErrors.fieldError('nationality')}
                  testId="ubo-nationality"
                />
              </div>
              <div style={fieldStyle}>
                <IdentityNumberField
                  idPrefix="ubo"
                  passport={asksForPassport(uboNationality)}
                  nationalId={uboNationalId}
                  onNationalId={setUboNationalId}
                  passportNumber={uboPassportNumber}
                  onPassportNumber={setUboPassportNumber}
                  errors={uboErrors}
                />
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
                <DateInput
                  {...uboErrors.fieldProps(
                    'dateOfBirth',
                    'ubo-date-of-birth-error',
                  )}
                  id="ubo-date-of-birth"
                  max={todayForDateInput()}
                  boundsLabel={t('customerFieldDateOfBirth')}
                  value={uboDateOfBirth}
                  onChange={(e) => setUboDateOfBirth(e.target.value)}
                  style={inputStyle}
                />
                {uboErrors.fieldError('dateOfBirth') ? (
                  <FieldError id="ubo-date-of-birth-error">
                    {uboErrors.fieldError('dateOfBirth')}
                  </FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="ubo-address" style={labelStyle}>
                  {t('m3OwnerAddress')}
                </label>
                <input
                  {...uboErrors.fieldProps('address', 'ubo-address-error')}
                  id="ubo-address"
                  dir="auto"
                  value={uboAddress}
                  onChange={(e) => setUboAddress(e.target.value)}
                  style={inputStyle}
                />
                {uboErrors.fieldError('address') ? (
                  <FieldError id="ubo-address-error">
                    {uboErrors.fieldError('address')}
                  </FieldError>
                ) : null}
              </div>
              <div style={fieldStyle}>
                <label htmlFor="ubo-ownership" style={labelStyle}>
                  {t('customerWizardOwnershipPercentLabel')}
                </label>
                <input
                  {...uboErrors.fieldProps(
                    'ownershipPercent',
                    'ubo-ownership-error',
                  )}
                  id="ubo-ownership"
                  type="number"
                  min={0}
                  max={100}
                  value={uboOwnershipPercent}
                  onChange={(e) => setUboOwnershipPercent(e.target.value)}
                  style={inputStyle}
                />
                {uboErrors.fieldError('ownershipPercent') ? (
                  <FieldError id="ubo-ownership-error">
                    {uboErrors.fieldError('ownershipPercent')}
                  </FieldError>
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
            <button
              type="submit"
              disabled={isSubmitting}
              style={{ ...buttonStyle, width: 'auto' }}
            >
              {t('customerWizardAddOwnerButton')}
            </button>
          </Form>
        </div>
      ) : null}

      {step === 'documents' ? (
        <div>
          <h2 style={{ marginTop: 0 }}>
            {t('customerWizardDocumentsHeading')}
          </h2>
          <p style={{ opacity: 0.8 }}>
            {t('customerWizardDocumentsIntroPrefix')}{' '}
            <bdi>{draftDisplayName}</bdi>
            {t(
              entity === null || entity === 'COMPANY'
                ? 'customerWizardDocumentsIntroSuffix'
                : 'c2KindPapersIntroSuffix',
            )}
          </p>
          {papersToBring.length > 0 ? (
            <Note tone="info" data-testid="wizard-papers-of-kind">
              {t('c2KindPapersNeeded', {
                الأوراق: papersToBring
                  .map((paper) => t(ENUM_LABEL.CustomerPaperKind[paper]))
                  .join(t('m3ListSeparator')),
              })}
            </Note>
          ) : null}
          {documents.map((d, i) => (
            <div key={i} style={repeatableRowStyle}>
              <strong>
                <bdi>{d.fileName}</bdi>
              </strong>{' '}
              —{' '}
              {t(CLASSIFICATION_LABEL_KEY[d.classification ?? 'CONFIDENTIAL'])}
              {' — '}
              <span data-draft-paper-kind={i}>
                {d.kind
                  ? t(ENUM_LABEL.CustomerPaperKind[d.kind])
                  : t('customerPaperKindNotSaid')}
              </span>{' '}
              {d.paperId ? null : (
                <span role="note" data-draft-paper-lost={i}>
                  {t('m7PaperDraftLost')}{' '}
                </span>
              )}
              <Button
                variant="ghost"
                size="sm"
                data-testid="draft-remove-document"
                onClick={() => handleRemoveDocument(i)}
              >
                {t('customerWizardRemoveRowButton')}
              </Button>
            </div>
          ))}
          <Form
            labels={{
              paperId: t('m7PaperFile'),
              kind: t('customerPaperKindLabel'),
            }}

            onValidSubmit={(e) => void handleAddDocument(e)}
            style={repeatableRowStyle}
          >
            <div style={identityRowStyle}>
              <div style={fieldStyle}>
                <PaperUpload
                  label={t('m7PaperFile')}
                  name="paperId"
                  required
                  value={docPaper}
                  onChange={setDocPaper}
                  onBusyChange={setDocPaperBusy}
                  error={docErrors.fieldError('paperId')}
                  formAddress="/customers/new"
                  testId="wizard-paper"
                />
              </div>
              <div style={fieldStyle}>
                <CustomerPaperKindField
                  value={docKind}
                  onChange={setDocKind}
                  hint={t('customerPaperKindHint')}
                  error={docErrors.fieldError('kind')}
                  kinds={paperKindsOf(
                    customerType ? { customerType, entityKind: entity } : null,
                  )}
                  testId="wizard-paper-kind"
                />
              </div>
              <div style={fieldStyle}>
                <label htmlFor="doc-classification" style={labelStyle}>
                  {t('customerWizardClassificationLabel')}
                </label>
                <Select
                  {...docErrors.fieldProps(
                    'classification',
                    'doc-classification-error',
                  )}
                  id="doc-classification"
                  value={docClassification}
                  onChange={(e) =>
                    setDocClassification(
                      e.target.value as DocumentClassification,
                    )
                  }
                  style={inputStyle}
                >
                  <option value="CONFIDENTIAL">
                    {t('customerWizardClassificationConfidentialOption')}
                  </option>
                  <option value="HIGHLY_CONFIDENTIAL">
                    {t('customerWizardClassificationHighlyConfidentialOption')}
                  </option>
                </Select>
                {docErrors.fieldError('classification') ? (
                  <FieldError id="doc-classification-error">
                    {docErrors.fieldError('classification')}
                  </FieldError>
                ) : null}
              </div>
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              style={{ ...buttonStyle, width: 'auto' }}
            >
              <SaveWithPaperLabel busy={isSubmitting}>
                {t('customerWizardAttachDocumentButton')}
              </SaveWithPaperLabel>
            </button>
          </Form>
        </div>
      ) : null}

      {step === 'review' ? (
        <div>
          <h2 style={{ marginTop: 0 }}>{t('customerWizardStepReview')}</h2>
          {/*
            🔴 THIS READS THE DRAFT, NOT A CREATED CUSTOMER.
            It used to read `customer.legalName` off the create() response — which is why the step
            was gated on `customer && kyc` and therefore unreachable until step 2 had committed. The
            whole of row 1 is that the customer does not exist yet when she gets here.

            ⛔ For an INDIVIDUAL this shows the PARTS she typed rather than a composed legal name:
            `composeFullName` is the server's, and a second composition here would be a second rule
            that could disagree with the one that actually writes the row.

            ⚠️ And the contact pair is read from local state on purpose — the api returns both
            MASKED, so after creation a typo in either would be impossible to catch. This is the one
            screen where they can still be read back, which is what makes a review step worth having.
          */}
          <ul>
            <li>
              <strong>
                <bdi>{draftDisplayName}</bdi>
              </strong>{' '}
              ({fileKind ? t(fileKindLabel(fileKind)) : ''})
            </li>
            <li>
              {t('customerWizardReviewContactLine', {
                phone: contactPhone,
                email: contactEmail,
              })}
            </li>
            {steps.includes('ubos') ? (
              <li>
                {t('customerWizardReviewUbosLine', { count: ubos.length })}
              </li>
            ) : null}
            <li>
              {t('customerWizardReviewDocumentsLine', {
                count: documents.filter((d) => d.paperId).length,
              })}
            </li>
          </ul>
          <p>{t('customerWizardReviewSubmitIntro')}</p>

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
                <p
                  data-testid="duplicate-name-abandoned"
                  style={{ marginTop: '0.6rem' }}
                >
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
                      void finishOnboarding({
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
          ) : null}
          {/*
            🔴 THE LAST BUTTON, AND THE ONLY ONE THAT CREATES THE CUSTOMER AND STARTS KYC.
            Message 70, row 1, verbatim. It is hidden while layer 1's question is open, for that
            block's own recorded reason: leaving it live beside «is this the same person?» lets the
            question be clicked past, which is the one way a warning fails while appearing to work.
          */}
          {createdCustomerId ? (
            /*
             * 🔴 THE CREATE IS GONE FROM THE SCREEN, NOT DISABLED.
             *
             * The customer is real and something after it did not land. A disabled button comes
             * back; what must never come back is the create — pressing it again would make a second
             * record for the same person, which is the defect layer 1 on this very screen exists to
             * prevent. ⟶ The only control left is the way on to the file where the rest is finished.
             */
            <a
              href={`/customers/${createdCustomerId}`}
              data-testid="wizard-open-created"
              style={buttonStyle}
            >
              {t('customerWizardOpenCreatedButton')}
            </a>
          ) : duplicateMatches && duplicateMatches.length > 0 ? null : (
            <button
              type="button"
              data-testid="wizard-finish"
              disabled={isSubmitting}
              style={buttonStyle}
              onClick={() => void handleFinish()}
            >
              {isSubmitting
                ? t('customerWizardCreatingButton')
                : t('customerWizardCreateButton')}
            </button>
          )}
        </div>
      ) : null}

      {/*
        ═══════════════════════════════════════════════════════════════════════════════════════
        «السابق» / «التالي» — ONE NAV FOR THE WHOLE WIZARD, NOT ONE PER STEP.

        It was per step, and three of the five had no «السابق» at all — which is her walk's
        «فما بسمح اله يروح ع السابق ولا اللاحق». One nav outside the step blocks cannot develop that
        asymmetry again: every step gets both, derived from `stepIndex`, and the only thing that
        varies is which ends are absent.

        ⛔ The LAST step has no «التالي», because there is nowhere after review — the finish button
        above is what comes next, and a «التالي» beside it would be a control that does nothing.
      */}
      {/*
        🔴 THE `Button` PRIMITIVE, AND THE FIRST CAPTURE IS WHY.
        Row 1's proof shot came back with THREE FULL-WIDTH BLUE BARS across the foot of the panel —
        `buttonStyle` is the SIGN-IN form's style and it carries `width: 100%`, which is right for
        the one control on a login card and wrong for a row of three. Decision 199 working: the
        tests were green and the screen was not.

        ⚠️ AND THE THREE ARE NOT PEERS. «التالي» is what a reader presses next, «السابق» is the way
        back, and «ابدأ جديد» DISCARDS an afternoon's typing — so it is a `danger` pushed to the far
        end rather than a third blue bar of equal weight beside the other two.
      */}
      <div style={wizardNavStyle} data-testid="wizard-nav">
        {stepIndex > 0 ? (
          <Button
            variant="secondary"
            data-testid="wizard-previous"
            onClick={() => goTo(steps[stepIndex - 1])}
          >
            {t('commonPrevious')}
          </Button>
        ) : null}
        {stepIndex > 0 && stepIndex < steps.length - 1 ? (
          <Button
            variant="primary"
            data-testid="wizard-next"
            onClick={() => moveTo(steps[stepIndex + 1])}
          >
            {t('commonNext')}
          </Button>
        ) : null}
        {/*
          «ابدأ جديد» — decision 182 ruling 1's own words, already in `commonStartNew`.

          🔴 REQUIRED BY THE DRAFT, NOT AN EXTRA. One draft per person means an abandoned
          half-filled form is resumed for ever; without this there is no way to start a DIFFERENT
          customer. ⛔ It is not shown on the first step with nothing typed, because there would be
          nothing to discard and a control whose press does nothing is the dead control the
          frontend directive rules out.
        */}
        {draftSavedAt ? (
          <Button
            variant="danger"
            size="sm"
            data-testid="wizard-start-new"
            disabled={isSubmitting}
            style={wizardDiscardStyle}
            onClick={() => void handleStartNew()}
          >
            {t('commonStartNew')}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
