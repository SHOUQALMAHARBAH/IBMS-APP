// Process 3-4 — Customer Acquisition/Onboarding. Talks to apps/api's
// customer module (customer.controller.ts). Mirrors lib/prospect/
// prospect-api.ts's conventions (thin typed wrappers over apiFetchBlob, apiGet/apiPost).

import type { CustomerEntityKindCode } from '@ibms/db/customer-entity-kind';
import type { Paginated } from '../api/paginated';
import {
  apiDelete,
  apiFetchBlob,
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
} from '../auth/api-client';

export type CustomerType = 'INDIVIDUAL' | 'CORPORATE';
/** Which kind of entity a CORPORATE customer is (request 185). */
export type CustomerEntityKind = CustomerEntityKindCode;
export type CustomerStatus = 'PENDING_KYC' | 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
export type LanguagePreference = 'AR' | 'EN';

// Mirrors apps/api's MaskedCustomer (customer.service.ts) — the API never
// returns the raw nationalIdEnc/contactPhoneEnc/contactEmailEnc columns,
// only a masked display value (Part 10.6).
export interface Customer {
  id: string;
  /** The customer's serial number in this office (owner decision 240/8). Optional on this type
   *  because a recorded response may predate it; the api always sends it. */
  customerNumber?: number;
  prospectId: string | null;
  customerType: CustomerType;
  /** Optional because a recorded response may predate it; without one an entity is a company. */
  entityKind?: CustomerEntityKind | null;
  foundingInstrument?: string | null;
  registrationAuthority?: string | null;
  fundingSources?: string | null;
  authorizedSignatory?: string | null;
  entityDescription?: string | null;
  legalName: string;
  // Individual only — Jordanian national-ID-convention name parts (Part F
  // item #4). Null for a CORPORATE customer, and for a historical
  // individual record created before this item shipped.
  givenName: string | null;
  fatherName: string | null;
  grandfatherName: string | null;
  familyName: string | null;
  // Part B §11 screening discriminators. The api has always returned these in
  // the clear - deliberately, so a reviewer can tell two people of the same
  // name apart - but the web type never declared them. The customer source of
  // EntitySearch is what needs exactly that, for its disambiguation line.
  dateOfBirth: string | null;
  nationality: string | null;
  /** The nationality code's Arabic country name, or null — contents §ج row ٢٠. ⚠️ NULL IS THE
   *  COMMON CASE: the provider's `Country` table holds one row, so most codes have no Arabic
   *  name and the screen shows the code it stored. See the api's `CountryRepository`. */
  nationalityNameAr: string | null;
  /**
   * OWNER DECISION 167/8 — whether a granted, un-withdrawn ONBOARDING consent (`KYC_AML`) is on
   * record. The file shows a yellow WARNING when an ACTIVE customer has none, and ⛔ warns
   * rather than blocking: that is her standing answer wherever the legal reading is in doubt.
   *
   * ⛔ A BOOLEAN and never the records — `GET /consent-records` is `consent.manage`'s, which four
   * holders of `customer.360-view.read` do not have, so a screen fetching them itself would show
   * the warning to some readers and silently not to others.
   */
  hasOnboardingConsent: boolean;
  registrationNumber: string | null;
  taxRegistrationNumber: string | null;
  registeredAddress: string | null;
  natureOfBusiness: string | null;
  languagePreference: LanguagePreference;
  status: CustomerStatus;
  classification: string;
  ownerUserId: string;
  /**
   * The responsible employee, BY NAME — owner decision 183 ruling 2, a COLUMN on the list.
   *
   * ⚠️ BESIDE the id rather than instead of it: the owner FILTER posts `ownerUserId` back, and
   * the COLUMN renders the name. `check:rendered-identifiers` is the gate that keeps them apart.
   */
  ownerName: string | null;
  createdAt: string;
  updatedAt: string;
  nationalId: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  // Module 3 (owner decision 213/1). Optional on this type because a recorded response may predate
  // them; the api always sends them.
  passportNumber?: string | null;
  placeOfBirth?: string | null;
  currentAddress?: string | null;
  permanentAddress?: string | null;
  relationshipPurpose?: string | null;
  country?: string | null;
  countryNameAr?: string | null;
  legalFormCode?: string | null;
  legalFormNameAr?: string | null;
  /** Money: a string on the wire. */
  capitalAmount?: string | null;
  registrationDate?: string | null;
  establishmentNationalNumber?: string | null;
  seniorManagementNames?: string[];
  /**
   * Module 12 leftovers (decision 234/2) — a company with no registered owner: why there is
   * none, who wrote that and when. Null when nothing was written.
   */
  noBeneficialOwner?: {
    reason: string;
    recordedBy: string | null;
    recordedAt: string | null;
  } | null;
  /** What the file still lacks before KYC approval. Empty means complete. */
  missingFields?: MissingFileField[];
  /** On the LIST only. */
  kycStatus?: string | null;
  isFileIncomplete?: boolean;
}

/** One missing thing. `owner` names the beneficial owner whose record lacks it. */
export interface MissingFileField {
  field: string;
  owner: string | null;
}

export interface CreateCustomerInput {
  customerType: CustomerType;
  entityKind?: CustomerEntityKind;
  foundingInstrument?: string;
  registrationAuthority?: string;
  fundingSources?: string;
  authorizedSignatory?: string;
  entityDescription?: string;
  /** Corporate only — an individual's legalName is computed server-side
   * from givenName/fatherName/grandfatherName/familyName. */
  legalName?: string;
  /** Individual only — Jordanian national-ID-convention name parts (Part F
   * item #4). givenName/familyName are required whenever customerType is
   * INDIVIDUAL; fatherName/grandfatherName are optional. */
  givenName?: string;
  fatherName?: string;
  grandfatherName?: string;
  familyName?: string;
  nationalId?: string;
  /**
   * THE TWO SCREENING DISCRIMINATORS — `YYYY-MM-DD` and ISO 3166-1 alpha-2,
   * upper case (the column's CHECK is `^[A-Z]{2}$`).
   *
   * The api's DTO has accepted both since the columns shipped and this
   * hand-copied interface never declared them, so no screen could send one
   * even by mistake. That is the same drift class `legacy-import-shape-parity`
   * exists for, in the other direction: a field the SERVER accepts and the
   * client cannot express is a capability nothing can reach, and no type sees
   * it because there is nothing to disagree with.
   *
   * Individual only. A company has no date of birth or nationality of its own;
   * those belong to its UBOs, which is what `CreateUboInput` carries them for.
   */
  dateOfBirth?: string;
  nationality?: string;
  registrationNumber?: string;
  taxRegistrationNumber?: string;
  registeredAddress?: string;
  natureOfBusiness?: string;
  contactPhone: string;
  contactEmail: string;
  languagePreference: LanguagePreference;
  passportNumber?: string;
  placeOfBirth?: string;
  currentAddress?: string;
  permanentAddress?: string;
  relationshipPurpose?: string;
  country?: string;
  legalFormCode?: string;
  capitalAmount?: string;
  registrationDate?: string;
  establishmentNationalNumber?: string;
  seniorManagementNames?: string[];
  prospectId?: string;
  /** LAYER 1 — the officer's answer to "a customer with this name already exists". Sent only when the
   * warning actually fired; a create with no warning behind it carries neither field. */
  duplicateNameSamePerson?: boolean;
  duplicateNameMatchCount?: number;
}

export interface ListCustomersFilter {
  /** 0-based. Out-of-range values are clamped server-side. */
  page?: number;

  ownerUserId?: string;
  status?: CustomerStatus;
  /** Part F item #6 — bilingual full-text search over legalName. */
  search?: string;
  // Owner decision 232: five more, each answered by the server and kept while paging.
  customerType?: CustomerType;
  entityKind?: CustomerEntityKind;
  /** A `KycStatus`, or `NONE` for a customer with no KYC file. */
  kycStatus?: string;
  incomplete?: boolean;
  nationality?: string;
  country?: string;
}

export interface Ubo {
  id: string;
  customerId: string;
  fullName: string;
  givenName: string | null;
  fatherName: string | null;
  grandfatherName: string | null;
  familyName: string | null;
  ownershipPercent: string | null;
  isAuthorizedSignatory: boolean;
  isPep: boolean;
  createdAt: string;
  nationalId: string | null;
  passportNumber?: string | null;
  address?: string | null;
  dateOfBirth?: string | null;
  nationality?: string | null;
  nationalityNameAr?: string | null;
}

export interface CreateUboInput {
  /** Jordanian national-ID-convention name parts (Part F item #4) — a UBO
   * is always a real individual. `fullName` is computed server-side from
   * these, not accepted directly. */
  givenName: string;
  fatherName?: string;
  grandfatherName?: string;
  familyName: string;
  /** A Jordanian owner's; a non-Jordanian gives `passportNumber` instead. */
  nationalId?: string;
  passportNumber?: string;
  address?: string;
  /** As on `CreateCustomerInput`. A UBO is always a natural person, so these
   *  are the discriminators a CORPORATE customer's screening has to rely on —
   *  and measured, 2 of 2 UBOs carried neither. */
  dateOfBirth?: string;
  nationality?: string;
  ownershipPercent?: number;
  isAuthorizedSignatory?: boolean;
  isPep: boolean;
}

export type DocumentClassification = 'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL';

/** What a paper of the file is (module 8, owner decision 241/6). */
export const CUSTOMER_PAPER_KINDS = [
  'IDENTITY_CARD',
  'PASSPORT',
  'COMMERCIAL_REGISTER',
  'FOUNDING_INSTRUMENT',
  'REGISTRATION_CERTIFICATE',
  'SIGNATORY_AUTHORISATION',
  'PROOF_OF_EXISTENCE',
  'OTHER',
] as const;
export type CustomerPaperKind = (typeof CUSTOMER_PAPER_KINDS)[number];

export interface CustomerDocument {
  id: string;
  category: string;
  classification: DocumentClassification;
  fileName: string;
  storageRef: string;
  createdAt: string;
  /** Null where nobody has said what the paper is. */
  customerPaperKind: CustomerPaperKind | null;
  /**
   * The api's own answer to «does this picture show the national number»: an identity card, a
   * passport, or a paper nobody has said the kind of. Such a paper opens with the code and the
   * written reason the number itself asks for.
   */
  opensWithReason: boolean;
}

export interface CreateCustomerDocumentInput {
  classification: DocumentClassification;
  /** The answer of `uploadPaper`. */
  paperId: string;
  /** Absent only for a row of a draft kept before the kind was asked. */
  kind?: CustomerPaperKind;
}

export type RevealableField =
  'nationalId' | 'passportNumber' | 'contactPhone' | 'contactEmail';

export function createCustomer(input: CreateCustomerInput): Promise<Customer> {
  return apiPost('/customers', input);
}

/** One same-name customer the officer is shown, so they can recognise the person rather than a count. */
export interface DuplicateNameMatch {
  id: string;
  legalName: string;
  /* `CustomerStatus`, not `string` — this is a CUSTOMER's status, and `Customer.status`
   * in this same file already declares the union. Two declarations of one field, one of
   * them loose, is how a label map ends up indexed with a type it cannot take.
   *
   * AND IT IS NOT A SCREENING-MATCH STATUS, which decision 59 is about: I read this site
   * as one and the compiler refused it. `raw-stored-values.py` calls `status` AMBIGUOUS
   * BY TYPE for exactly this reason. */
  status: CustomerStatus;
}

export interface DuplicateNameCheck {
  canonicalKey: string;
  matches: DuplicateNameMatch[];
}

/**
 * LAYER 1 of duplicate prevention: does a customer with this person's name already exist?
 *
 * Keyed on the ORDERED canonical person key, which is a different key from the one behind the insurer
 * directory: that one SORTS its tokens so two spellings of one company merge, and sorting merges two
 * cousins who share three of four name parts. Measured on dev before the keys were built — the sorted
 * key folded 15 individuals into collisions including 8 genuine cousin pairs, the ordered key folded 7
 * and no cousins.
 *
 * INDIVIDUAL only. A company is keyed on its public registration number by a hard unique index, so
 * there is nothing to ask about — the write is simply refused.
 */
export function checkDuplicateCustomerName(
  legalName: string,
): Promise<DuplicateNameCheck> {
  return apiGet(
    `/customers/duplicate-name-check?legalName=${encodeURIComponent(legalName)}`,
  );
}

/**
 * Records that the warning WORKED — the officer recognised the person and did not create a second row.
 *
 * Called instead of `createCustomer`, never beside it. This is the outcome a flag on the customer could
 * not record, because there is no customer; without it the measurement behind the deferred layer-2
 * decision would count only the times the warning was ignored.
 */
export function recordAbandonedDuplicate(input: {
  legalName: string;
  matchCount: number;
}): Promise<{ recorded: true }> {
  return apiPost('/customers/duplicate-name-abandoned', input);
}

/**
 * What `GET /customers/search` returns — narrower than a list row, on purpose.
 *
 * No contact fields: a picker needs enough to tell two entries apart and nothing more, and this
 * endpoint is reachable by every holder of `customer.read`. The birth year and the masked identity
 * (owner decision 239) come only to a reader who may open the customer's file; the server decides.
 */
export interface CustomerSearchResult {
  id: string;
  /** Optional because a recorded response may predate it; the api always sends it. */
  customerNumber?: number;
  birthYear?: number | null;
  maskedIdentity?: string | null;
  legalName: string;
  customerType: 'INDIVIDUAL' | 'CORPORATE';
  status: Customer['status'];
  registrationNumber: string | null;
  taxRegistrationNumber: string | null;
}

/**
 * The one field that finds a named customer — NOT the list route with a filter.
 *
 * `q` is mandatory: a customer number, or three characters of a name, server-side; the result is bounded at ten, and every
 * call writes an audit row. Those are the owner's four anti-browsing conditions and they are enforced by
 * the SERVER: this function exists so a screen cannot accidentally reach the unfiltered list instead.
 *
 * It matches a name, a commercial registration number or a tax registration number. It CANNOT match an
 * individual's national ID or a phone number — both are encrypted with a random IV per value, so there
 * is no equality to test. See `customer.repository.ts#searchForPicker`.
 */
export function searchCustomers(
  term: string,
  /** The screens that answer a customer's rights over his data: a blocked file is found too. */
  purpose?: 'data-rights',
): Promise<CustomerSearchResult[]> {
  const query = `q=${encodeURIComponent(term)}`;
  return apiGet(
    `/customers/search?${query}${purpose ? `&purpose=${purpose}` : ''}`,
  );
}

export function listCustomers(
  filter: ListCustomersFilter = {},
): Promise<Paginated<Customer>> {
  const params = new URLSearchParams();
  if (filter.ownerUserId) params.set('ownerUserId', filter.ownerUserId);
  if (filter.status) params.set('status', filter.status);
  if (filter.search) params.set('search', filter.search);
  if (filter.customerType) params.set('customerType', filter.customerType);
  if (filter.entityKind) params.set('entityKind', filter.entityKind);
  if (filter.kycStatus) params.set('kycStatus', filter.kycStatus);
  if (filter.incomplete !== undefined) {
    params.set('incomplete', String(filter.incomplete));
  }
  if (filter.nationality) params.set('nationality', filter.nationality);
  if (filter.country) params.set('country', filter.country);
  // Sent only when past the first page, so the common request keeps the URL
  // it always had and the server's own default decides the size.
  if (filter.page) params.set('page', String(filter.page));
  const qs = params.toString();
  return apiGet(`/customers${qs ? `?${qs}` : ''}`);
}

export function getCustomer(id: string): Promise<Customer> {
  return apiGet(`/customers/${id}`);
}

export function revealCustomerField(
  id: string,
  field: RevealableField,
  reason: string,
): Promise<{ field: RevealableField; value: string }> {
  return apiPost(`/customers/${id}/reveal-field`, { field, reason });
}

export function addUbo(
  customerId: string,
  input: CreateUboInput,
): Promise<Ubo> {
  return apiPost(`/customers/${customerId}/ubos`, input);
}

export function listUbos(customerId: string): Promise<Ubo[]> {
  return apiGet(`/customers/${customerId}/ubos`);
}

export function addCustomerDocument(
  customerId: string,
  input: CreateCustomerDocumentInput,
): Promise<CustomerDocument> {
  return apiPost(`/customers/${customerId}/documents`, input);
}

export function listCustomerDocuments(
  customerId: string,
): Promise<CustomerDocument[]> {
  return apiGet(`/customers/${customerId}/documents`);
}

export function openCustomerDocument(
  customerId: string,
  documentId: string,
): Promise<Blob> {
  return apiFetchBlob(
    `/customers/${encodeURIComponent(customerId)}/documents/${encodeURIComponent(documentId)}/content`,
  );
}

/** The picture of an identity card or a passport: opened with a written reason, which is recorded. */
export function revealCustomerDocument(
  customerId: string,
  documentId: string,
  reason: string,
): Promise<Blob> {
  return apiPost(
    `/customers/${encodeURIComponent(customerId)}/documents/${encodeURIComponent(documentId)}/reveal`,
    { reason },
    { answer: 'file' },
  );
}

/** Says what a paper is, where nobody has. Said once. */
export function sayCustomerDocumentKind(
  customerId: string,
  documentId: string,
  kind: CustomerPaperKind,
): Promise<CustomerDocument> {
  return apiPost(
    `/customers/${encodeURIComponent(customerId)}/documents/${encodeURIComponent(documentId)}/kind`,
    { kind },
  );
}

/*
 * CORRECTING A CUSTOMER'S CONTACT DETAILS — `PATCH /customers/:id`.
 *
 * WHY THIS EXISTS AND WHY ITS ABSENCE MATTERED
 * -------------------------------------------
 * The route shipped without a web caller, which made two capabilities unreachable
 * at once (IMPROVEMENTS § 1.65). The first is the owner's own requirement: phone,
 * address and email correctable unconditionally. The second is worse, because it is
 * a gate whose precondition became unreachable — `DsrService.fulfil` refuses to
 * close a CORRECTION request until a correction has actually been RECORDED against
 * it, and this route is the only thing that records one. So a customer exercising a
 * statutory right to have their data corrected could have the request neither
 * answered nor closed.
 *
 * THE FORM MUST NOT PREFILL, AND THAT IS NOT A STYLE CHOICE
 * -------------------------------------------------------
 * `contactPhone` and `contactEmail` arrive MASKED on the detail read — they are
 * encrypted at rest and revealed through their own audited endpoint. Prefilling a
 * correction form from the displayed value would write the mask back into the
 * record as the customer's phone number. So every field starts empty, and an
 * untouched field is omitted rather than sent: the DTO's `emptyStringToUndefined`
 * makes that the same thing server-side.
 */
export interface CustomerContactCorrection {
  contactPhone?: string;
  contactEmail?: string;
  registeredAddress?: string;
  /** Why the change was made. Stored on every correction row; the service supplies
   * a neutral default when absent, which is a worse record than a real sentence. */
  reason?: string;
  /** Present only when this correction ANSWERS a statutory request. `answersRequestId`
   * is what `DsrService.fulfil` then looks for before it will close that request. */
  answersRequestType?: 'dsr';
  answersRequestId?: string;
}

export function updateCustomerContactDetails(
  customerId: string,
  input: CustomerContactCorrection,
): Promise<Customer> {
  // Only the fields actually typed. An empty string would be an instruction to
  // store an empty string, which is not what a blank box means.
  const body: Record<string, string> = {};
  for (const [k, v] of Object.entries(input)) {
    if (typeof v === 'string' && v.trim() !== '') body[k] = v.trim();
  }
  return apiPatch(`/customers/${encodeURIComponent(customerId)}`, body);
}

/** At least one of the three fields carries a value — the service refuses an empty
 * correction with a 422, and a screen should not send one. */
export function hasSomethingToCorrect(
  input: CustomerContactCorrection,
): boolean {
  return [input.contactPhone, input.contactEmail, input.registeredAddress].some(
    (v) => (v ?? '').trim() !== '',
  );
}

/**
 * CORRECTING A DATE OF BIRTH OR A NATIONALITY — `PATCH /customers/:id/identifiers`.
 *
 * A SEPARATE call rather than two more fields on the one above, mirroring the api, where the
 * separation is what keeps the other six identifiers refused: `UpdateCustomerContactDto` being a
 * three-field class IS the first of the three layers the 2026-09-28 deferral's safety condition 1
 * rests on, and the owner struck that deferral for these two fields only.
 *
 * ## THIS FORM *MAY* PREFILL, UNLIKE THE CONTACT ONE — AND THE REASON IS WORTH KNOWING
 *
 * The contact form must not, because `contactPhone` and `contactEmail` arrive MASKED and prefilling
 * would write the mask back as the customer's phone number. These two arrive IN THE CLEAR and
 * deliberately so — the detail view's own comment says they *"exist to be compared against a
 * sanctions/PEP list entry, and a reviewer working a match needs to see them"*. So the displayed
 * value IS the stored value and a prefill is honest.
 *
 * It is still not prefilled here. The service refuses a correction whose every value already matches
 * the row (*"nothing to correct and nothing to re-screen"*), so a prefilled form that somebody opens
 * and submits unchanged would be a 422 rather than a no-op — and a form that starts empty cannot be
 * submitted by accident at all. That is a decision about THIS form rather than a property of the
 * data, which is the opposite of the contact case and is why it is written down.
 */
export interface CustomerIdentifierCorrection {
  /** `YYYY-MM-DD`. */
  dateOfBirth?: string;
  /** ISO 3166-1 alpha-2, upper case. */
  nationality?: string;
  passportNumber?: string;
  /** MANDATORY here, unlike the contact correction's. Part of the record the AMLU requires retained,
   *  and the server refuses below ten characters. */
  reason: string;
  answersRequestType?: 'dsr';
  answersRequestId?: string;
}

export interface CustomerIdentifierCorrectionResult extends Customer {
  /**
   * Whether the re-screen that this correction triggers actually completed.
   *
   * FALSE is reachable: the correction row is written BEFORE the re-screen, so a screening failure
   * leaves the record intact and the check owed. It is reported rather than swallowed because a
   * screen claiming a corrected identifier was re-checked when it was not would be the overclaiming
   * shape. Nothing on the screen words it yet — the sentence for that case is one item on the
   * owner's list, and the backstop meanwhile is the screening hold, which raises
   * IDENTITY_CHANGED_SINCE_SCREENING and refuses the next decision on that file.
   */
  rescreened: boolean;
}

export function correctCustomerIdentifiers(
  customerId: string,
  input: CustomerIdentifierCorrection,
): Promise<CustomerIdentifierCorrectionResult> {
  const body: Record<string, string> = {};
  for (const [k, v] of Object.entries(input)) {
    if (typeof v === 'string' && v.trim() !== '') body[k] = v.trim();
  }
  return apiPatch(
    `/customers/${encodeURIComponent(customerId)}/identifiers`,
    body,
  );
}

/** At least one identifier AND a reason long enough for the server to accept — a screen must not send
 *  a request it already knows will be refused. The floor is the api's
 *  `DECLARATION_REASON_MIN_LENGTH`; a copy, because the web cannot import from the api, and the e2e
 *  asserts the refusal so the two cannot drift silently. */
export const IDENTIFIER_CORRECTION_REASON_MIN_LENGTH = 10;

export function hasAnIdentifierToCorrect(
  input: CustomerIdentifierCorrection,
): boolean {
  const hasField = [
    input.dateOfBirth,
    input.nationality,
    input.passportNumber,
  ].some((v) => (v ?? '').trim() !== '');
  return (
    hasField &&
    input.reason.trim().length >= IDENTIFIER_CORRECTION_REASON_MIN_LENGTH
  );
}

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * MESSAGE 74 ROW 1 — THE ONBOARDING WIZARD'S DRAFT. «each step saved as she goes».
 *
 * 🔴 WHY THE DRAFT IS ON THE SERVER AND NOT IN `localStorage`. This form collects `nationalId`, the
 * contact pair and every UBO's national ID — Highly Confidential by name in
 * `ibms-brain/meta/lex/sensitive-data-handling.md`, whose rationale refuses «an unencrypted,
 * wide-retention, wide-access channel». Browser storage is all three at once.
 *
 * ⛔ AND `sessionStorage` WOULD HAVE PASSED THE RELOAD TEST AND FAILED THE SENTENCE THAT ASKED FOR
 * IT. Her walk says «بعدها ع رواق بعبي الملف الشخصي» — later, at leisure — which is across sessions
 * and across machines. A store that dies with the tab cannot serve that.
 */

/** Every field is a string because a draft holds what was TYPED, including a half-typed date. */
export interface OnboardingDraftProfile {
  /** Which kind of entity was chosen; none is a company. */
  entityKind?: string;
  foundingInstrument?: string;
  registrationAuthority?: string;
  fundingSources?: string;
  authorizedSignatory?: string;
  entityDescription?: string;
  /** The prospective customer this file is opened from. */
  prospectId?: string;
  passportNumber?: string;
  placeOfBirth?: string;
  currentAddress?: string;
  permanentAddress?: string;
  relationshipPurpose?: string;
  country?: string;
  legalFormCode?: string;
  capitalAmount?: string;
  registrationDate?: string;
  establishmentNationalNumber?: string;
  /** One typed box, a name a line. */
  seniorManagementNames?: string;
  legalName?: string;
  givenName?: string;
  fatherName?: string;
  grandfatherName?: string;
  familyName?: string;
  nationalId?: string;
  dateOfBirth?: string;
  nationality?: string;
  registrationNumber?: string;
  taxRegistrationNumber?: string;
  registeredAddress?: string;
  natureOfBusiness?: string;
  contactPhone?: string;
  contactEmail?: string;
  languagePreference?: string;
}

export interface OnboardingDraftUbo {
  passportNumber?: string;
  address?: string;
  givenName?: string;
  fatherName?: string;
  grandfatherName?: string;
  familyName?: string;
  nationalId?: string;
  dateOfBirth?: string;
  nationality?: string;
  ownershipPercent?: string;
  isPep?: boolean;
}

export interface OnboardingDraftDocument {
  fileName?: string;
  paperId?: string;
  classification?: DocumentClassification;
  kind?: CustomerPaperKind;
}

export interface OnboardingDraftBody {
  customerType?: CustomerType | null;
  step?: string;
  profile?: OnboardingDraftProfile;
  ubos?: OnboardingDraftUbo[];
  documents?: OnboardingDraftDocument[];
}

export interface OnboardingDraft {
  customerType: CustomerType | null;
  step: string | null;
  profile: OnboardingDraftProfile;
  ubos: OnboardingDraftUbo[];
  documents: OnboardingDraftDocument[];
  updatedAt: string;
}

/** `null` when there is no draft — a different answer from an empty one, which is a form she
 *  opened and cleared. */
export function readOnboardingDraft(): Promise<OnboardingDraft | null> {
  return apiGet<OnboardingDraft | null>('/customers/onboarding-draft');
}

export function saveOnboardingDraft(
  body: OnboardingDraftBody,
): Promise<OnboardingDraft> {
  return apiPut<OnboardingDraft>('/customers/onboarding-draft', body);
}

export function discardOnboardingDraft(): Promise<{ discarded: boolean }> {
  return apiDelete<{ discarded: boolean }>('/customers/onboarding-draft');
}

// ── Module 3: the complete customer file (owner decision 213) ──────────────────────────────────

export interface NamedCode {
  code: string;
  nameAr: string;
  nameEn: string;
  /** Stopped by the provider: it names what a file holds already. */
  stopped?: true;
}

/** The countries and the legal forms every customer form chooses from. */
export function getCustomerFormLists(): Promise<{
  countries: NamedCode[];
  legalForms: NamedCode[];
}> {
  return apiGet('/customers/form-lists');
}

/** An empty text clears the field; an absent one leaves it alone. */
export interface CustomerFileDetailsInput {
  entityKind?: CustomerEntityKind;
  foundingInstrument?: string;
  registrationAuthority?: string;
  fundingSources?: string;
  authorizedSignatory?: string;
  entityDescription?: string;
  placeOfBirth?: string;
  currentAddress?: string;
  permanentAddress?: string;
  relationshipPurpose?: string;
  country?: string;
  legalFormCode?: string;
  capitalAmount?: string;
  registrationDate?: string;
  establishmentNationalNumber?: string;
  seniorManagementNames?: string[];
  natureOfBusiness?: string;
  nationalId?: string;
  registrationNumber?: string;
  /** The file's `updatedAt` when the form opened, so a second person's save is not overwritten. */
  openedAt?: string;
}

export function updateCustomerFileDetails(
  customerId: string,
  input: CustomerFileDetailsInput,
): Promise<Customer> {
  return apiPatch(
    `/customers/${encodeURIComponent(customerId)}/file-details`,
    input,
  );
}

export interface UpdateUboInput {
  address?: string;
  nationality?: string;
  dateOfBirth?: string;
  nationalId?: string;
  passportNumber?: string;
}

export function updateUbo(
  customerId: string,
  uboId: string,
  input: UpdateUboInput,
): Promise<Ubo & { rescreened: boolean }> {
  return apiPatch(
    `/customers/${encodeURIComponent(customerId)}/ubos/${encodeURIComponent(uboId)}`,
    input,
  );
}

export type InsuredPersonRole =
  | 'employee_group_medical'
  | 'driver_motor_fleet'
  | 'beneficiary_life'
  | 'other';

export interface InsuredPerson {
  id: string;
  role: string;
  fullName: string;
  dateOfBirth: string | null;
  nationality: string | null;
  nationalityNameAr: string | null;
  nationalId: string | null;
  passportNumber: string | null;
  createdAt: string;
}

export interface CreateInsuredPersonInput {
  fullName: string;
  role: InsuredPersonRole;
  dateOfBirth: string;
  nationality: string;
  nationalId?: string;
  passportNumber?: string;
}

export function listInsuredPersons(
  customerId: string,
): Promise<InsuredPerson[]> {
  return apiGet(`/customers/${encodeURIComponent(customerId)}/insured-persons`);
}

export function addInsuredPerson(
  customerId: string,
  input: CreateInsuredPersonInput,
): Promise<InsuredPerson & { rescreened: boolean }> {
  return apiPost(
    `/customers/${encodeURIComponent(customerId)}/insured-persons`,
    input,
  );
}

/** An open correction request of this customer, for the correction that answers it. */
export interface OpenCorrectionRequest {
  id: string;
  receivedAt: string;
  status: 'RECEIVED' | 'IDENTITY_VERIFIED' | 'IN_PROGRESS';
}

export function listCorrectionRequests(
  customerId: string,
): Promise<OpenCorrectionRequest[]> {
  return apiGet(
    `/customers/${encodeURIComponent(customerId)}/correction-requests`,
  );
}

/**
 * Module 12 leftovers (decision 234/2) — the written reason a company has no registered owner.
 * Refused for a company that HAS one (`CUSTOMER_HAS_A_BENEFICIAL_OWNER`).
 */
export function recordNoBeneficialOwnerReason(
  customerId: string,
  reason: string,
): Promise<Customer> {
  return apiPost(
    `/customers/${encodeURIComponent(customerId)}/no-beneficial-owner-reason`,
    { reason },
  );
}
