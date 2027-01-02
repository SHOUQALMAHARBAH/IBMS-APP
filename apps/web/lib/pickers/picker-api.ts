import type { LeadStatus } from '../lead/lead-api';
import { apiGet } from '../auth/api-client';
import type { DocumentCategory } from '../audit-trail/audit-trail-api';

/**
 * THE FOUR PICKER SEARCHES added 2026-10-02 — insurer, policy, user, branch.
 *
 * Each closes a measured defect: 32 identifiers across 20 screens had to be TYPED IN, nine of them into
 * a required field, which means those screens could not be used at all without pasting a uuid from
 * somewhere else (`docs/identifier-columns-measured.md`). The fix was already in the tree — the one
 * field built for customers the day before — pointed at a different entity.
 *
 * ## Every route is gated on ANY OF the permissions of the screens that use it
 *
 * The owner's rule, and the API is where it is enforced (`common/picker-search.config.ts`). It exists
 * because the opposite shipped twice: `GET /employees/search` was gated on the national-ID reveal, so
 * an Executive could not find an employee; and `GET /customers/search` was gated on `customer.read`, so
 * the DPO could not find a customer on the DSR screen. Both are measured, both are fixed, and
 * `scripts/measurements/picker-route-reachability.mjs` is what re-checks it.
 *
 * ## The floors differ per entity, deliberately
 *
 * Three characters for a customer or a policy (each set is the whole business), two for an employee,
 * one for an insurer, a user or a branch. The number is a judgement about how much of THAT set one
 * keystroke may return, and it must match the server's or the field either sends a request it knows
 * will 400 or withholds one the server would have answered. The authority is `PICKER_MIN_CHARS` in the
 * API; `ENTITY_SOURCES` carries the matching value per source.
 */

/** `GET /insurers/search` — both name forms, so the component can translate at render. */
export interface InsurerPickerResult {
  id: string;
  name: string;
  nameAr: string | null;
}

export function searchInsurers(term: string): Promise<InsurerPickerResult[]> {
  return apiGet(`/insurers/search?q=${encodeURIComponent(term)}`);
}

/**
 * `GET /policies/search`.
 *
 * `policyNumber` is NULLABLE and that is a real state: a policy is placed before it is issued, and the
 * number arrives with issuance. Such a row is findable by its customer's name, and the picker says the
 * number is not yet assigned rather than rendering a blank that reads like a data fault.
 */
export interface PolicyPickerResult {
  id: string;
  policyNumber: string | null;
  customerLegalName: string;
  insuranceLine: string;
  insuranceLineAr: string | null;
  status: string;
  /** The cover's last day, as an ISO day — decision 209, Q9. `null` when the policy carries
   *  none, which the option renders as nothing rather than as a dash. */
  expiryDate: string | null;
}

export function searchPolicies(term: string): Promise<PolicyPickerResult[]> {
  return apiGet(`/policies/search?q=${encodeURIComponent(term)}`);
}

/**
 * `GET /admin/users/search` — an id and the name a colleague would recognise, and nothing else.
 *
 * No email and no role list, following `GET /audit-trail/actors`: an email beside every name puts a
 * contact list in front of readers whose question was only "who owns this record".
 */
export interface UserPickerResult {
  id: string;
  name: string;
}

export function searchUsers(term: string): Promise<UserPickerResult[]> {
  return apiGet(`/admin/users/search?q=${encodeURIComponent(term)}`);
}

/**
 * `GET /admin/branches/search` — live branches only.
 *
 * Its own route rather than a widened `GET /admin/branches`: that one is an administrative register
 * returning deactivated branches too, and widening its gate to the ten codes these eleven screens carry
 * would hand nine roles an administration screen's data to serve a dropdown.
 */
export interface BranchPickerResult {
  id: string;
  name: string;
  nameAr: string | null;
}

export function searchBranches(term: string): Promise<BranchPickerResult[]> {
  return apiGet(`/admin/branches/search?q=${encodeURIComponent(term)}`);
}

/**
 * `GET /documents/search` — owner decision 41, the fifth picker.
 *
 * Gated on `document.read` ALONE, which is a DELIBERATE departure from the rule above and is argued in
 * the api's `common/picker-search.config.ts`. The consequence is visible on the screen rather than
 * hidden: the EXTERNAL_AUDITOR holds `document-history.read` and NOT `document.read`, so that role gets
 * no chooser and keeps the typed field — not an inbound link, since `/documents` needs
 * `document.read` too; the ids reach that role through the audit-log table on the same screen.
 * Widening this would hand a read-only
 * auditor a name search over every document in the office. That narrowness is held by
 * `picker-search-gates.e2e-spec.ts` and by `audit-trail.spec.ts`, and NOT by
 * `picker-route-reachability.mjs`, which does not see this picker at all (its screen-side map has no
 * `documentId` entry) — measured, after this file first claimed the reverse.
 *
 * `category` and `versionNumber` are the disambiguation line and are not decoration: file names repeat
 * heavily by nature, so a list of names alone cannot tell two matches apart.
 */
export interface DocumentPickerResult {
  id: string;
  fileName: string;
  /**
   * The web's single declaration of that vocabulary, reused rather than copied a second time.
   *
   * 🔴 CORRECTED 2026-11-16. This went on to say «`ENUM_LABEL.DocumentCategory` is total over
   * it, so a category with no label is a TYPE ERROR». It was not, and never had been: that map
   * is `satisfies Labels<string>`, and keying on `string` enforces nothing whatever about
   * coverage. Measured: 13 keys for 16 members, three of which rendered a BLANK CELL on four
   * screens.
   *
   * ⟶ The map IS total now, and what makes it so is a TEST rather than the type:
   *   `declared-vocabulary.test.ts` parses the members out of `schema.prisma` and compares. A
   *   claim that the compiler is checking something it is not is worse than no claim, because
   *   it is exactly what a reader consults before adding the next member.
   */
  category: DocumentCategory;
  versionNumber: number;
}

export function searchDocuments(term: string): Promise<DocumentPickerResult[]> {
  return apiGet(`/documents/search?q=${encodeURIComponent(term)}`);
}

/**
 * `GET /claims/search` — the disputed-claim chooser on `/complaints`, OWNER DECISION 170.
 *
 * ## The one picker whose gate widening is NOT a no-op
 *
 * Its gate is the claim read codes PLUS `complaint.log` (ruling 1), and measured on the seeded grid
 * that admits two roles the claim codes alone refuse: COMPLIANCE_OFFICER and
 * FINANCE_COLLECTIONS_OFFICER, both of which log complaints about delayed claims and hold NEITHER
 * `claim.read` nor `claim.all-owners.read`. The exact set, before and after, is pinned by name in
 * `apps/api/src/modules/rbac/route-role-reach.spec.ts`.
 *
 * ## TWO FIELDS AND AN ID, and ruling 3 is why
 *
 * A `Claim` carries the loss narrative, the adjuster's findings, the settlement figures and a third
 * party's encrypted contact details — and on a medical line the loss description IS medical detail.
 * Ruling 3 bounds a widened route to what the picker DISPLAYS, so this route reads nothing else from
 * the database at all: `claim-search-narrowness.inventory.spec.ts` fails on a fourth field AND on a
 * column added to the query, which a request test could not catch.
 *
 * `claimNumber` is NULLABLE and that is a real state: a claim is NOTIFIED before it is registered,
 * and the number arrives with registration. Such a row is findable by its customer's name, and the
 * picker says so rather than rendering a blank that reads like a data fault — the same treatment
 * `PolicyPickerResult` above gives an unissued policy.
 */
export interface ClaimPickerResult {
  id: string;
  claimNumber: string | null;
  /**
   * An ISO instant, formatted at RENDER through `formatDate` (decision 156 ruling 1) and never here
   * — a date formatted at fetch time is pinned to whatever language was active when the keystroke
   * went out, which is the measured defect `DetailPart` exists to prevent.
   *
   * It is what tells two claims apart: measured on dev, 0 of 22 live claims carry a `claimNumber`,
   * and one customer has two — so number-plus-name rendered two identical options.
   */
  lossDate: string;
  customerLegalName: string;
}

export function searchClaims(term: string): Promise<ClaimPickerResult[]> {
  return apiGet(`/claims/search?q=${encodeURIComponent(term)}`);
}

/**
 * `GET /vendors/search` — the vendor chooser on `/data-sharing-approvals`, OWNER DECISION 170.
 *
 * ## The LAST typed entity identifier in the product
 *
 * «معرّف المورّد» asked for a uuid. Message 57 §4 measured the four fields it was asked about and
 * found three already had pickers; this one had no route, no `VENDOR_SEARCH_CODES` and no `vendor`
 * member of `EntityKind` to point at.
 *
 * ## The clearest non-no-op widening of the eight
 *
 * Its gate is `vendor.read` PLUS the screen's own `data-sharing.request` (ruling 1), and measured on
 * the seeded grid that admits FOUR roles `vendor.read` alone refuses: CLAIMS_OFFICER,
 * FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER and SALES_RELATIONSHIP_OFFICER — four of
 * the five roles whose job includes requesting a data share. The exact set, before and after, is
 * pinned by name in `apps/api/src/modules/rbac/route-role-reach.spec.ts`.
 *
 * ## TWO FIELDS AND AN ID, and ruling 3 is why
 *
 * A `Vendor` carries `riskTier` — the office's own risk assessment of a counterparty — plus the
 * annual-review date and the two termination fields. Ruling 3 bounds a widened route to what the
 * picker DISPLAYS, so this route reads nothing else from the database at all:
 * `vendor-search-narrowness.inventory.spec.ts` fails on a fourth field AND on a column added to the
 * query, which a request test could not catch.
 */
export interface VendorPickerResult {
  id: string;
  name: string;
  /**
   * The STORED machine value (`it_cloud`, `loss_adjuster`, …), mapped to a word at RENDER through
   * `ENUM_LABEL.VendorType` — never here. A label resolved at fetch time is pinned to whatever
   * language was active when the keystroke went out, which is the measured defect `DetailPart`
   * exists to prevent.
   */
  vendorType: string;
}

export function searchVendors(term: string): Promise<VendorPickerResult[]> {
  return apiGet(`/vendors/search?q=${encodeURIComponent(term)}`);
}

/** `GET /insured-persons/search` — decision 232 ruling 2. A name and the covering customer. */
export interface InsuredPersonPickerResult {
  id: string;
  fullName: string;
  customerName: string;
}

export function searchInsuredPersons(
  term: string,
): Promise<InsuredPersonPickerResult[]> {
  return apiGet(`/insured-persons/search?q=${encodeURIComponent(term)}`);
}

/** `GET /leads/search` — decision 232 ruling 2. A name and the stage, no contact detail. */
export interface LeadPickerResult {
  id: string;
  fullName: string;
  status: LeadStatus;
}

export function searchLeads(term: string): Promise<LeadPickerResult[]> {
  return apiGet(`/leads/search?q=${encodeURIComponent(term)}`);
}
