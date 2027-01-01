import {
  lookupOptional,
  type Language,
  type TranslationKey,
} from '../i18n/translations';
import type {
  AnswerType,
  ApplicationKind,
  FormGrade,
  FormOperation,
  FormOrigin,
  FormPurpose,
  FormUse,
  ItemKind,
  OfferedMeaning,
  VersionState,
} from './office-form-api';
import type { Problem } from './review-model';

/** The words of the office's forms: one key for each value the api sends. */
export const ORIGIN_WORD: Record<FormOrigin, TranslationKey> = {
  DEFAULT: 'c1fOriginDefault',
  UPLOADED: 'c1fOriginUploaded',
  BUILT: 'c1fOriginBuilt',
};
export const PURPOSE_WORD: Record<FormPurpose, TranslationKey> = {
  APPLICATION: 'c1fPurposeApplication',
  OPERATION: 'c1fPurposeOperation',
};
export const STATE_WORD: Record<VersionState, TranslationKey> = {
  ACTIVE: 'c1fStateActive',
  REVIEW: 'c1fStateReview',
  RETIRED: 'c1fStateRetired',
};
export const APPLICATION_KIND_WORD: Record<ApplicationKind, TranslationKey> = {
  NEW: 'c1fKindNew',
  RENEWAL: 'c1fKindRenewal',
  CHANGE: 'c1fKindChange',
  CANCELLATION: 'c1fKindCancellation',
};
export const OPERATION_WORD: Record<FormOperation, TranslationKey> = {
  ACCESS_REQUEST: 'c1fOpAccess',
  CORRECTION_REQUEST: 'c1fOpCorrection',
  ERASURE_REQUEST: 'c1fOpErasure',
  CONSENT: 'c1fOpConsent',
  CONSENT_WITHDRAWAL: 'c1fOpWithdrawal',
  INCIDENT: 'c1fOpIncident',
  THIRD_PARTY: 'c1fOpVendor',
  IMPACT_ASSESSMENT: 'c1fOpAssessment',
  DATA_SHARING: 'c1fOpSharing',
  DESTRUCTION: 'c1fOpDestruction',
};
export const ITEM_KIND_WORD: Record<ItemKind, TranslationKey> = {
  SECTION: 'c1fKindSection',
  FIELD: 'c1fKindField',
  GROUP: 'c1fKindGroup',
  ATTACHMENT: 'c1fKindAttachment',
  SIGNATURE: 'c1fKindSignature',
  TEXT: 'c1fKindText',
  DECLARATION: 'c1fKindDeclaration',
  NOT_READ: 'c1fKindNotRead',
};
export const ANSWER_WORD: Record<AnswerType, TranslationKey> = {
  TEXT: 'c1fTypeText',
  LONG_TEXT: 'c1fTypeLong',
  NUMBER: 'c1fTypeNumber',
  DATE: 'c1fTypeDate',
  YES_NO: 'c1fTypeYesNo',
  CHOICE: 'c1fTypeChoice',
  CHOICES: 'c1fTypeChoices',
  TICK: 'c1fTypeTick',
};
export const GRADE_WORD: Record<FormGrade, TranslationKey> = {
  PUBLIC: 'dataClassPublic',
  INTERNAL: 'dataClassInternal',
  CONFIDENTIAL: 'dataClassConfidential',
  HIGHLY_CONFIDENTIAL: 'c1fGradeTop',
};
export const PROBLEM_WORD: Record<Problem, TranslationKey> = {
  NO_NAME: 'c1fProblemNoName',
  TOO_FEW_CHOICES: 'c1fProblemChoices',
  NO_GRADE: 'c1fProblemGrade',
  TABLE_WITHOUT_COLUMNS: 'c1fProblemColumns',
  SAME_MEANING: 'c1fProblemMeaning',
};

/** One place a form is used in, as a reader says it: the kind of insurance, or the operation. */
export const placeName = (
  t: (key: TranslationKey) => string,
  use: FormUse,
): string =>
  use.operation === null
    ? (use.lineNameAr ?? '')
    : t(OPERATION_WORD[use.operation]);

const SIGNERS = /\.(name|date)$/;
const MEANING_GROUP: Record<string, TranslationKey> = {
  application: 'c1fgApplication',
  office: 'c1fgApplication',
  signed: 'c1fgApplication',
  customer: 'c1fgCustomer',
  licence: 'c1fgLicence',
  vehicle: 'c1fgVehicle',
  risk: 'c1fgRisk',
  cover: 'c1fgCover',
  previous: 'c1fgPrevious',
  health: 'c1fgHealth',
  driver: 'c1fgDriver',
  insured: 'c1fgInsured',
  beneficiary: 'c1fgBeneficiary',
  subject: 'c1fgSubject',
  request: 'c1fgRequest',
  correction: 'c1fgCorrection',
  erasure: 'c1fgErasure',
  consent: 'c1fgConsent',
  withdrawal: 'c1fgWithdrawal',
  incident: 'c1fgIncident',
  vendor: 'c1fgVendor',
  assessment: 'c1fgAssessment',
  sharing: 'c1fgSharing',
  destruction: 'c1fgDestruction',
};
/** `consent.taker.name` is somebody who signs; `consent.purpose` is a thing of the consent itself. */
export function meaningGroup(meaning: string): TranslationKey | undefined {
  const parts = meaning.split('.');
  const signs =
    SIGNERS.test(meaning) &&
    (parts.length === 3 || parts[0] === 'officer' || parts[0] === 'executor');
  return signs ? 'c1fgSigners' : MEANING_GROUP[parts[0]];
}
/** The name this screen gives it; the words of the system's own paper where it has none. */
export const meaningName = (
  language: Language,
  offered: Pick<OfferedMeaning, 'meaning' | 'label'>,
): string =>
  lookupOptional(language, `c1fm:${offered.meaning}`) ?? offered.label;
