import { apiDelete, apiGet, apiPatch, apiPost } from '../auth/api-client';
import type { InsuranceLine } from './insurance-line-api';

/**
 * The office's own insurer records — its RELATIONSHIP with each company, not the company.
 *
 * ## The one thing to keep straight in this file
 *
 * An insurer row is two kinds of fact stitched together, and they have different audiences:
 *
 *  - **COMPANY-level** — name, structure, switchboard, general mailbox, website, correspondence
 *    address, and the lines it writes. Public knowledge, and exactly the group the cross-office
 *    directory is allowed to show.
 *  - **RELATIONSHIP-level** — credit terms, financial-strength rating, and the named people who
 *    answer this office. Commercially sensitive, and it must never cross an office boundary.
 *
 * The API keeps them apart structurally (the directory reads a `SECURITY DEFINER` view that has no
 * relationship column in it), so nothing here has to filter. But a screen that mixed them in one
 * "details" block would teach the next person that they are the same kind of thing, so the two are
 * kept visibly separate in the types below and on the detail page.
 */

export type InsurerStructure = 'CONVENTIONAL' | 'TAKAFUL' | 'TAKAFUL_WINDOW';

/**
 * The translation key for each structure, as a TOTAL map.
 *
 * A `Record` over the union rather than a `t(\`insStructure${value}\`)` template: the template
 * compiles whatever it is given, so a new structure or a renamed key would fail at runtime as a
 * missing translation. This way adding a member to the union is a compile error until its label
 * exists — which is what caught the labels being absent altogether.
 */
export const STRUCTURE_LABEL_KEY = {
  CONVENTIONAL: 'insStructureConventional',
  TAKAFUL: 'insStructureTakaful',
  TAKAFUL_WINDOW: 'insStructureTakafulWindow',
} as const satisfies Record<InsurerStructure, string>;

export interface Insurer {
  id: string;
  /** Resolved server-side: the catalogue's name for a linked row, the office's own otherwise.
   *  Never null, so no caller needs a fallback. */
  name: string;
  nameAr: string | null;
  /** TRUE when this office registered the company itself, so the name is the office's to
   *  correct. FALSE for a catalogue-linked row, whose name is NOT editable here — the detail
   *  screen reads this to decide whether the name fields are writable at all. */
  isOfficeLocal: boolean;
  insurerMasterId: string | null;
  isActive: boolean;
  linesOffered: InsuranceLine[];
  structure: InsurerStructure | null;

  /**
   * MODULE 19 PART 1, ITEM 1 — the registered company this office linked the record to, with
   * the numbers that say WHICH company it is. Optional on the wire: a fixture written before
   * the field, and an api one deploy behind this web, send neither — read as `?? null`.
   */
  insuranceCompanyId?: string | null;
  linkedCompany?:
    | (RegisteredCompany & {
        /** What the company wrote on its own card (module 19, part 2). */
        quotationEmail?: string | null;
        claimsEmail?: string | null;
        restDays?: number[];
      })
    | null;

  companyPhone: string | null;
  companyEmail: string | null;
  companyWebsite: string | null;
  companyCorrespondenceAddress: string | null;
  /**
   * 🔴 THE DAYS THIS COMPANY IS CLOSED — owner decision 200 ruling 2.
   *
   * `Date#getUTCDay()` numbering, 0 = Sunday, the same as the office's own week so nothing
   * translates on the way to the arithmetic. **EMPTY means «not recorded»**, and a reply deadline
   * then counts on the OFFICE's week — which the screen says in words, because an empty field
   * leaves a reader guessing what is being used instead.
   */
  restDays: number[];

  /** Row 7i — WHOSE scale the grade above is on. A `RatingAgency.id`. */
  ratingAgencyId: string | null;
  financialStrengthRating: string | null;
  /**
   * WHEN that rating was formed. The api has always sent it and this interface DROPPED it, so the
   * screen showed a solvency judgement with no date on it — which is the exact state decision 93
   * exists to prevent, one layer up from the clear. Hand-copied over HTTP, so nothing could see it.
   */
  financialStrengthRatingAsOf: string | null;
  creditTermsDays: number | null;
  rfqContactName: string | null;
  rfqContactEmail: string | null;
  rfqContactPhone: string | null;
  claimsContactName: string | null;
  claimsContactEmail: string | null;
  underwriterContact: string | null;
  /** Module 5 Part 1 — the office's named contact in the company's broker-relations department. */
  brokerRelationsName: string | null;
  brokerRelationsEmail: string | null;
  brokerRelationsPhone: string | null;
  createdAt: string;
  /** Module 5 Part 1 — when this office last edited the record; `null` if it never has. */
  updatedAt: string | null;
}

/**
 * What stopping work with an insurer would affect, as at now.
 *
 * FIVE numbers, and the first two are deliberately not summed. `policiesInForce` is cover that is
 * running and needs nothing further from the insurer; `policiesInIssuance` is where the INSURER
 * STILL OWES AN ACTION. One combined figure would hide exactly the half that should give an
 * administrator pause, which is why the API reports them separately and why the screen must too.
 */
export interface InsurerStatusImpact {
  policiesInForce: number;
  policiesInIssuance: number;
  openRenewalCases: number;
  pendingRfqSubmissions: number;
  unsettledInvoices: number;
}

/** A deactivation or reactivation returns the row AND the impact as at the moment of the change —
 *  the same counts written to the audit trail, so the screen and the record cannot drift. */
export interface InsurerStatusChange {
  insurer: Insurer;
  impact: InsurerStatusImpact;
}

export interface InsurerPage {
  items: Insurer[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * Registering a company, by EITHER path through one endpoint.
 *
 * `insurerMasterId` links to the global catalogue; `legalName` + `legalNameAr` registers a company
 * no catalogue lists. Exactly one path, enforced server-side — sending both, or neither, is a 422
 * that says which. Typed as a union here so the form cannot express the invalid combination in the
 * first place.
 */
export type RegisterInsurerInput = {
  structure: InsurerStructure;
  companyPhone: string;
  companyEmail: string;
  companyWebsite?: string;
  companyCorrespondenceAddress?: string;
  /** Owner decision 200 ruling 2. `[]` records «open every day»; an absent key changes nothing. */
  restDays?: number[];
  lineIds?: string[];
  rfqContactName?: string;
  rfqContactEmail?: string;
  rfqContactPhone?: string;
  claimsContactName?: string;
  claimsContactEmail?: string;
  underwriterContact?: string;
  creditTermsDays?: number;
  /** Row 7i — sent with the grade, because a grade without its agency is a different fact. */
  ratingAgencyId?: string;
  financialStrengthRating?: string;
  /**
   * REQUIRED BY THE DATABASE WHENEVER THE RATING IS PRESENT, and absent from this type until now.
   *
   * `Insurer_rating_carries_its_date` is a CHECK — both fields or neither — and
   * `InsurerService.assertRatingCarriesItsDate` is its form-level twin, whose message tells the
   * caller to "Enter the as-of date beside the rating". There was no such field to enter it in, and
   * no field in this type to carry it, so every rating typed on /insurers/new was answered 422 and
   * the instruction in that answer named something that did not exist.
   *
   * Nor was it recoverable later: `updateInsurer` has no caller anywhere in `apps/web`, so the
   * rating could be CLEARED from /insurers/[id] and never set — a one-way door. The api has
   * accepted this field on both routes the whole time.
   */
  financialStrengthRatingAsOf?: string;
} & (
  | { insurerMasterId: string; legalName?: never; legalNameAr?: never }
  | { insurerMasterId?: never; legalName: string; legalNameAr: string }
);

export type UpdateInsurerInput = Partial<{
  legalName: string;
  legalNameAr: string;
  structure: InsurerStructure;
  lineIds: string[];
  companyPhone: string;
  companyEmail: string;
  companyWebsite: string;
  companyCorrespondenceAddress: string;
  rfqContactName: string;
  rfqContactEmail: string;
  rfqContactPhone: string;
  claimsContactName: string;
  claimsContactEmail: string;
  underwriterContact: string;
  brokerRelationsName: string;
  brokerRelationsEmail: string;
  brokerRelationsPhone: string;
  /** Weekday numbers, 0 = Sunday — the company's own weekly closing days. */
  restDays: number[];
  creditTermsDays: number;
  financialStrengthRating: string;
  /**
   * MISSING FROM THIS TYPE UNTIL 2026-11-05, and the api has accepted it on PATCH all along.
   *
   * `UpdateInsurerDto` declares it with `@IsCalendarDate()`, and `Insurer_rating_carries_its_date`
   * is a CHECK over the MERGED row — both columns or neither. So a PATCH carrying only
   * `financialStrengthRating` is refused on a record that has no date, and without this field there
   * was no way to send one. The same omission was closed on `RegisterInsurerInput` in module 0-c
   * batch 1; the update half was not, because nothing called `updateInsurer` at all, so no
   * typechecking error and no test could point at it.
   *
   * ✅ `ratingAgencyId` IS HERE NOW, and the paragraph that said otherwise has expired. It read
   * «DELIBERATELY still absent … `apps/web` references it NOWHERE — no picker, no list of
   * agencies, no label in either language — so adding a bare uuid field would be a control
   * nobody can fill in. Counted, not built.» That was true until message 74 row 7i built the
   * agency picker on the edit panel; `/insurers/new` kept a free text box until walk 37's own
   * conversion made the module B census able to SEE that field and report it undecided.
   *
   * ⛔ Kept rather than deleted, because it records why the gap existed and what closed it.
   */
  ratingAgencyId: string;
  financialStrengthRatingAsOf: string;
}>;

export function listInsurers(
  opts: { search?: string; isActive?: boolean; page?: number } = {},
): Promise<InsurerPage> {
  const params = new URLSearchParams();
  if (opts.search) params.set('search', opts.search);
  // Sent only when set: the API treats an ABSENT filter as "both", and `String(false)` would
  // silently mean "inactive only". The distinction matters because the default view is both.
  if (opts.isActive !== undefined)
    params.set('isActive', String(opts.isActive));
  if (opts.page !== undefined) params.set('page', String(opts.page));
  const query = params.toString();
  return apiGet(`/insurers${query ? `?${query}` : ''}`);
}

export function getInsurer(id: string): Promise<Insurer> {
  return apiGet(`/insurers/${encodeURIComponent(id)}`);
}

export function registerInsurer(body: RegisterInsurerInput): Promise<Insurer> {
  return apiPost('/insurers', body);
}

export function updateInsurer(
  id: string,
  body: UpdateInsurerInput,
): Promise<Insurer> {
  return apiPatch(`/insurers/${encodeURIComponent(id)}`, body);
}

/**
 * DECISION 93 — clear the rating and its as-of date TOGETHER, owner decision 43.
 *
 * The screen RENDERED the rating and could not clear it, so this route had no caller at all. Its
 * whole point is that the two fields move together: a rating with a stale date is a judgement about
 * an insurer's solvency attributed to a month that has passed.
 *
 * `insurer.update` and no new code — this is a correction to the office's own relationship record,
 * which is what that permission is for, and the controller records the argument: a code per action
 * would be a checkbox on the Role screen for something nobody administers separately.
 *
 * NO CONFIRMATION STEP, and that is a decision with a cost attached. The act is a correction rather
 * than a disposal, and the audit row carries BOTH halves of what was there as `beforeValue`, so the
 * old rating is recoverable by a person reading the trail. What is NOT recoverable from the product
 * is re-ENTERING it: measured, `updateInsurer` below has no caller anywhere in `apps/web`, so no
 * screen sets a rating either. That is an adjacent gap rather than this one, and it is reported
 * rather than closed here.
 */
export function clearFinancialStrengthRating(id: string): Promise<Insurer> {
  return apiDelete(
    `/insurers/${encodeURIComponent(id)}/financial-strength-rating`,
  );
}

/** The impact BEFORE deciding — a GET that changes nothing, so the confirmation step can show
 *  the same numbers the act will record. */
export function getInsurerStatusImpact(
  id: string,
): Promise<InsurerStatusImpact> {
  return apiGet(`/insurers/${encodeURIComponent(id)}/status-impact`);
}

/** ALLOW AND RECORD: this never refuses on account of an existing obligation, because refusing
 *  would not settle one. The reason is required — the act is a recorded decision. */
export function deactivateInsurer(
  id: string,
  reason: string,
): Promise<InsurerStatusChange> {
  return apiPost(`/insurers/${encodeURIComponent(id)}/deactivate`, { reason });
}

/** A reason is OPTIONAL here: refusing to let an office undo a deactivation for want of a
 *  sentence would be worse than an unexplained reactivation. */
export function reactivateInsurer(
  id: string,
  reason?: string,
): Promise<InsurerStatusChange> {
  return apiPost(
    `/insurers/${encodeURIComponent(id)}/reactivate`,
    reason ? { reason } : {},
  );
}

/** A company registered on the platform, as much of it as an office needs to pick the right one. */
export interface RegisteredCompany {
  id?: string;
  nameAr: string;
  name: string;
  commercialRegistrationNo: string | null;
  nationalEstablishmentNo: string | null;
}

/**
 * MODULE 19 PART 1, ITEM 1 — the companies a record may be linked to. Held by
 * `insurer.company.link` alone, so it is asked only on behalf of a reader who holds it.
 */
export function listRegisteredCompanies(): Promise<
  (RegisteredCompany & { id: string })[]
> {
  return apiGet('/insurers/registered-companies');
}

/** Link this office's record to a registered company. The company then answers for its own
 *  details, and new requests to it go through the portal. */
export function linkInsurerCompany(
  id: string,
  insuranceCompanyId: string,
): Promise<Insurer> {
  // The route answers with the two ids only; the FILE is what the screen shows, so it is read
  // again — the linked company's name and number come from there.
  return apiPost(`/insurers/${encodeURIComponent(id)}/company-link`, {
    insuranceCompanyId,
  }).then(() => getInsurer(id));
}

/** Unlink, with the reason in writing — it is recorded in the audit trail with the act. */
export function unlinkInsurerCompany(
  id: string,
  reason: string,
): Promise<Insurer> {
  return apiDelete(`/insurers/${encodeURIComponent(id)}/company-link`, {
    reason,
  }).then(() => getInsurer(id));
}
