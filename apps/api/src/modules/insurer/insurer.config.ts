import {
  insurerIdentity,
  officeMayEditCompanyFacts,
  resolveInsurerCompanyFacts,
} from '../../repositories/insurer-identity';
import type { InsurerRecord } from '../../repositories/insurer.repository';
import {
  officeLineView,
  standardLineView,
  type InsuranceLineView,
} from './insurance-line.config';

/**
 * Insurer management — the pure half: what a registration body means, and what an
 * insurer record looks like on the wire.
 *
 * Kept out of the service so each rule can be tested without a database. The two
 * that matter are the identity XOR (which registration path is this?) and the
 * collision classification (WHICH uniqueness did the database refuse?), because
 * both produce a message a person has to act on.
 */

/** One of the office's own insurer records, as every caller sees it. */
export interface InsurerView {
  id: string;
  /** Resolved through `insurerIdentity` — the catalogue's name when this row links
   *  to one, the office's own otherwise. Never null; see that file. */
  name: string;
  nameAr: string | null;
  /** TRUE when this office registered the company itself, so its name is the
   *  office's to correct. FALSE for a row linked to the global catalogue, whose
   *  name is not editable here. The screen needs this to decide whether the name
   *  fields are writable at all. */
  isOfficeLocal: boolean;
  /** NULL for an office-local registration. Exposed because it is the identity of
   *  a PUBLIC company record, not a fact about any office. */
  insurerMasterId: string | null;
  isActive: boolean;
  /** What the COMPANY offers, from the managed vocabulary — standard lines in market
   *  order first, then this office's own additions. Was a free-text `string[]`; three
   *  spellings of one line were three unrelated values to every search that read
   *  them. */
  linesOffered: InsuranceLineView[];
  /** Conventional, takaful, or a takaful window. NULL on an insurer registered before
   *  the column existed — required by the registration DTO, so only for those. */
  structure: 'CONVENTIONAL' | 'TAKAFUL' | 'TAKAFUL_WINDOW' | null;
  /** COMPANY-level, and the group the cross-office directory is allowed to show:
   *  the switchboard, the general mailbox, the website, and the address formal
   *  paperwork goes to. Phone and email are required at registration; the other two
   *  are optional, so all four are nullable on a row registered before this
   *  existed. */
  companyPhone: string | null;
  companyEmail: string | null;
  companyWebsite: string | null;
  companyCorrespondenceAddress: string | null;
  /** MODULE 0-ب ITEM (e), DECISION 63 — WHERE THE FOUR FIELDS ABOVE CAME FROM.
   *
   *  `REGISTERED_COMPANY` means the company registered itself on this platform and its own record
   *  answered. `GLOBAL_CATALOGUE` means the platform catalogue named it and the office's row supplied
   *  the contact facts. `OFFICE_LOCAL` means this office typed all of it.
   *
   *  The screen LABELS this. An office looking at a phone number has to be able to tell what it typed
   *  itself from what the company published, or the two become one undifferentiated claim. */
  companyFactSource: 'REGISTERED_COMPANY' | 'GLOBAL_CATALOGUE' | 'OFFICE_LOCAL';
  /**
   * 🔴 THE DAYS THIS COMPANY IS CLOSED — owner decision 200 ruling 2, message 73 row 10.
   *
   * `Date#getUTCDay()` numbering, 0 = Sunday. **EMPTY means «not recorded»**, and the reply
   * deadline then counts on the OFFICE's week — which `WorkingCalendarService.forCounterparty`
   * does and the screen says in words, because a reader looking at an empty field needs to know
   * what is being used instead.
   *
   * ⛔ IT COMES OFF THE ROW RATHER THAN THE COMPANY-FACT RESOLVER, which is a departure from the
   * four fields above and is deliberate: `forCounterparty` reads `Insurer.restDays` to compute the
   * deadline, so the screen must show that same column. A resolved value here could differ from
   * the one the arithmetic used, which is the one thing a date explanation cannot survive.
   */
  restDays: number[];
  /** The registered company this record is linked to, or null. */
  insuranceCompanyId: string | null;
  /**
   * MODULE 19 PART 1, ITEM 1 — the registered company's own name and registration numbers, so the
   * file names WHICH company the record is linked to. Null when the record is not linked.
   */
  linkedCompany: {
    nameAr: string;
    name: string;
    commercialRegistrationNo: string | null;
    nationalEstablishmentNo: string | null;
    /** What the company wrote on its own card and the office's own columns have no place for. */
    quotationEmail: string | null;
    claimsEmail: string | null;
    restDays: number[];
  } | null;
  /** Whether this office may still EDIT the local company columns. FALSE once linked — the company's
   *  own record answers, and letting an office type over it would recreate the second source of truth
   *  the link removes. The values are not cleared: the screen shows them as what the office recorded. */
  officeMayEditCompanyFacts: boolean;
  /** What THIS OFFICE recorded, kept visible beside the resolved values when the two differ. Null
   *  when the record is not linked, because then they ARE the resolved values and showing them twice
   *  would invite a reader to think they are two facts. */
  officeRecorded: {
    companyPhone: string | null;
    companyEmail: string | null;
    companyWebsite: string | null;
    companyCorrespondenceAddress: string | null;
  } | null;
  /** RELATIONSHIP-level from here down — this office's own commercial terms and the
   *  named people who answer it. None of this may cross an office boundary. */
  financialStrengthRating: string | null;
  /** MODULE 0-ب ITEM (e) — the date the rating was as at, and the agency that published it. Shown,
   *  not merely stored: a rating with no date is a claim rather than a record of the care taken in
   *  choosing this insurer, which is why `Insurer_rating_carries_its_date` refuses either half alone. */
  financialStrengthRatingAsOf: string | null;
  ratingAgencyId: string | null;
  creditTermsDays: number | null;
  rfqContactName: string | null;
  rfqContactEmail: string | null;
  rfqContactPhone: string | null;
  claimsContactName: string | null;
  claimsContactEmail: string | null;
  underwriterContact: string | null;
  brokerRelationsName: string | null;
  brokerRelationsEmail: string | null;
  brokerRelationsPhone: string | null;
  createdAt: Date;
  /**
   * MODULE 5 PART 1 — when this office last edited its record of the company, or `null` if it
   * never has since the trail existed. ⛔ The actor's id is stored and NOT served: «never show an
   * internal id», and the audit trail already answers «who» with a name.
   */
  updatedAt: Date | null;
}

/**
 * The lines an insurer offers, in picker order.
 *
 * Standard lines first, by the market order `displayOrder` carries, then the office's
 * own additions by name. Sorted HERE rather than in SQL because each row points at
 * either a standard line or an office addition, and there is no single joined column
 * to order by — the same reason `INSURER_RECORD_SELECT` does not try.
 *
 * A row pointing at neither is impossible (`InsurerOfferedLine_exactly_one_line`), so
 * the filter at the end is unreachable and exists only because TypeScript cannot see
 * the CHECK.
 */
function offeredLineViews(row: InsurerRecord): InsuranceLineView[] {
  const standard = row.offeredLines
    .filter((l) => l.insuranceLine !== null)
    .sort(
      (a, b) =>
        a.insuranceLine!.category.localeCompare(b.insuranceLine!.category) ||
        a.insuranceLine!.displayOrder - b.insuranceLine!.displayOrder,
    )
    .map((l) => standardLineView(l.insuranceLine!));
  const office = row.offeredLines
    .filter((l) => l.officeInsuranceLine !== null)
    .sort((a, b) =>
      a.officeInsuranceLine!.nameEn.localeCompare(
        b.officeInsuranceLine!.nameEn,
      ),
    )
    .map((l) => officeLineView(l.officeInsuranceLine!));
  return [...standard, ...office];
}

export function deriveInsurerView(row: InsurerRecord): InsurerView {
  const identity = insurerIdentity(row);
  const company = resolveInsurerCompanyFacts(row);
  const mayEdit = officeMayEditCompanyFacts(row);
  return {
    id: identity.id,
    // THE NAME ALSO COMES FROM THE RESOLVER, because a registered company outranks the catalogue and
    // `insurerIdentity` only knows the catalogue. Two precedences for one fact is what decision 63
    // exists to remove.
    name: company.name,
    nameAr: company.nameAr,
    // Derived from the LINK, not from whether a name happens to be present: a row
    // may carry both (the database does not stop it), and which one is
    // authoritative is decided by the link in exactly one place.
    isOfficeLocal: row.insurerMasterId === null,
    insurerMasterId: row.insurerMasterId,
    isActive: identity.isActive,
    linesOffered: offeredLineViews(row),
    structure: row.structure,
    // DECISION 63 — the four company facts come from the RESOLVER, never from the row directly. This
    // is the only read path for them; `resolveInsurerCompanyFacts` owns the precedence.
    companyPhone: company.phone,
    companyEmail: company.email,
    companyWebsite: company.website,
    companyCorrespondenceAddress: company.correspondenceAddress,
    companyFactSource: company.source,
    restDays: row.restDays,
    insuranceCompanyId: row.insuranceCompanyId,
    linkedCompany:
      row.insuranceCompany === null
        ? null
        : {
            nameAr: row.insuranceCompany.legalNameAr,
            name: row.insuranceCompany.legalName,
            commercialRegistrationNo:
              row.insuranceCompany.commercialRegistrationNo ?? null,
            nationalEstablishmentNo:
              row.insuranceCompany.nationalEstablishmentNo ?? null,
            quotationEmail: row.insuranceCompany.quotationEmail ?? null,
            claimsEmail: row.insuranceCompany.claimsEmail ?? null,
            restDays: row.insuranceCompany.companyRestDays ?? [],
          },
    officeMayEditCompanyFacts: mayEdit,
    officeRecorded: mayEdit
      ? null
      : {
          companyPhone: row.companyPhone,
          companyEmail: row.companyEmail,
          companyWebsite: row.companyWebsite,
          companyCorrespondenceAddress: row.companyCorrespondenceAddress,
        },
    financialStrengthRating: identity.financialStrengthRating,
    financialStrengthRatingAsOf:
      row.financialStrengthRatingAsOf?.toISOString() ?? null,
    ratingAgencyId: row.ratingAgencyId,
    creditTermsDays: row.creditTermsDays,
    rfqContactName: row.rfqContactName,
    rfqContactEmail: row.rfqContactEmail,
    rfqContactPhone: row.rfqContactPhone,
    claimsContactName: row.claimsContactName,
    claimsContactEmail: row.claimsContactEmail,
    underwriterContact: row.underwriterContact,
    brokerRelationsName: row.brokerRelationsName,
    brokerRelationsEmail: row.brokerRelationsEmail,
    brokerRelationsPhone: row.brokerRelationsPhone,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Which of the two registration paths a body asked for. */
export type IdentityPath =
  | { path: 'MASTER'; insurerMasterId: string }
  | { path: 'LOCAL'; legalName: string; legalNameAr: string }
  | { error: string };

/**
 * Decides the registration path, or says why the body does not describe one.
 *
 * ONE endpoint serves both paths rather than two, because "register an insurer" is
 * one act to whoever is doing it — whether the company already appears in the
 * shared catalogue is an implementation fact about our data, not a decision the
 * administrator should have to make by choosing a URL.
 *
 * Both scripts are required for a local registration, for the same reason Phase 1
 * made them required on `Role`: Arabic is this system's primary language, and a
 * company whose name exists only in Latin script renders untranslated mid-sentence
 * on an Arabic page. A catalogue link needs neither, because the catalogue carries
 * the names.
 */
export function resolveIdentityPath(input: {
  insurerMasterId?: string;
  legalName?: string;
  legalNameAr?: string;
}): IdentityPath {
  const hasLocalName =
    input.legalName !== undefined || input.legalNameAr !== undefined;

  if (input.insurerMasterId !== undefined) {
    if (hasLocalName) {
      return {
        error:
          'Provide either insurerMasterId or a legal name, not both. A company already in the shared catalogue takes its name from there, and a second copy here would be a competing source of truth for one fact.',
      };
    }
    return { path: 'MASTER', insurerMasterId: input.insurerMasterId };
  }

  if (!hasLocalName) {
    return {
      error:
        'Provide insurerMasterId for a company already in the shared catalogue, or legalName and legalNameAr to register one that is not.',
    };
  }
  if (input.legalName === undefined || input.legalNameAr === undefined) {
    return {
      error:
        'Both legalName and legalNameAr are required when registering a company that is not in the shared catalogue — this system renders insurer names in Arabic as well as Latin script.',
    };
  }
  return {
    path: 'LOCAL',
    legalName: input.legalName,
    legalNameAr: input.legalNameAr,
  };
}

/** Which of the two office-scoped uniqueness rules a registration ran into.
 *  Decided by the WRITE PATH rather than read out of the Prisma error, which
 *  carries no usable constraint name here — see `InsurerService.asCollision`. */
export type CollisionKind = 'LOCAL_NAME' | 'MASTER_LINK';

/**
 * What to tell somebody who hit one.
 *
 * Both constraints are scoped to the ORGANIZATION, which is what makes it safe to
 * say "already registered" at all: the answer is derived entirely from the caller's
 * own office, so the message cannot become an oracle for what other offices deal
 * with. That is the same reason `Insurer.insurerMasterId` is nullable in the first
 * place rather than auto-creating a platform-unique master row — see the schema
 * comment.
 */
export function collisionMessage(kind: CollisionKind, name: string): string {
  return kind === 'LOCAL_NAME'
    ? `This office already registers an insurer named "${name}". It may have been deactivated — reactivate that record rather than registering a second one, so its policies, claims and invoices all stay against one insurer.`
    : 'This office already has a relationship with that company. Open the existing record rather than registering a second one — an office holds one set of commercial terms per insurer.';
}

/** Every field a caller can patch on an insurer holds one of these, so the audit
 *  delta is a flat scalar map — which is also what `AuditLogEntry.beforeValue`
 *  accepts without a cast. */
type AuditScalar = string | number | boolean | null;

/**
 * What an UPDATE actually changed, for the audit row.
 *
 * Only the keys the caller sent AND whose value genuinely differs: a PATCH that
 * resends a field unchanged should not produce an audit row claiming it was
 * edited, and the audit trail is read by people reconstructing who altered a
 * commercial term.
 *
 * Values are recorded in full rather than redacted. Nothing on an insurer
 * relationship is Highly Confidential under Part 10.2 (that list is medical data,
 * financial account details, national identity numbers and UBO records) — these are
 * an insurer's business contacts and the credit terms this office negotiated, which
 * are Confidential, and the audit log is itself behind `audit-log.read`. Redacting
 * them would leave a trail that records that a credit term moved without recording
 * what it moved from, which is the one thing the trail exists to answer.
 */
export function auditDelta(
  row: object,
  patch: object,
): {
  changed: string[];
  before: Record<string, AuditScalar>;
  after: Record<string, AuditScalar>;
} {
  const current = row as Record<string, AuditScalar | undefined>;
  const changed: string[] = [];
  const before: Record<string, AuditScalar> = {};
  const after: Record<string, AuditScalar> = {};
  for (const [key, next] of Object.entries(patch) as [
    string,
    AuditScalar | undefined,
  ][]) {
    if (next === undefined) continue;
    if (current[key] === next) continue;
    changed.push(key);
    before[key] = current[key] ?? null;
    after[key] = next;
  }
  return { changed, before, after };
}
