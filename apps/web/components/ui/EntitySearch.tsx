'use client';

import { policyStatusToday } from '../../lib/policy/policy-status';
import { claimEscape } from './escape-claim';
import { Button } from './Button';
import { dateFieldLabel } from './design-system.styles';
import { Ltr } from './Ltr';
import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { CONTROL, FieldError } from './Field';
import { useClearFieldError, useFieldError } from './form-errors';
import { withWesternDigits } from './normalize-for-search';
import { useDraftControl } from '../../lib/drafts/use-draft-control';
import { announceEdited } from '../../lib/i18n/edited-field';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatDate } from '../../lib/i18n/format';
import type { Language, TranslationKey } from '../../lib/i18n/translations';
import { searchCustomers } from '../../lib/customer/customer-api';
import { listAuditActors } from '../../lib/audit-trail/audit-trail-api';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { LEAD_STATUS_LABEL_KEY } from '../../lib/lead/lead-api';
import { searchEmployees } from '../../lib/supporting-operations/employee-api';
import {
  searchBranches,
  searchClaims,
  searchDocuments,
  searchInsurers,
  searchPolicies,
  searchUsers,
  searchInsuredPersons,
  searchLeads,
  searchVendors,
} from '../../lib/pickers/picker-api';

/**
 * FIND A NAMED THING. ONE FIELD, every screen.
 *
 * ## What this replaces, and why one field rather than two
 *
 * Ten forms asked for a raw `customerId`. Nobody knows a uuid, so the only way to fill one in was to
 * open another screen and copy it out of the address bar. `CustomerPicker` fixed that, this component
 * generalised it to a SOURCE per entity — and both of those offered a search box AND a separate select
 * below it. The owner's verdict on running the system herself: *"this is right but it is not
 * practical."* Two controls for one decision, and the second only usable after remembering to use the
 * first.
 *
 * So it is one field now: type a name, matching names appear, pick one. The chosen customer displays as
 * a NAME — never as an identifier, which is the rule a picker echoing an id back into the field would
 * break while fixing the usability.
 *
 * ## The four anti-browsing conditions
 *
 * The owner set these for the narrow employee search and applied them here, on the reasoning that a
 * field which COMPLETES names is closer to a directory by nature than one that waits to be submitted:
 *
 *   1. nothing before three characters
 *   2. a bounded number of results, never the whole set
 *   3. nothing at all on an empty query
 *   4. every search recorded
 *
 * **All four are enforced by the SERVER** (`GET /customers/search` — a mandatory `q` with a floor, a
 * hard result bound, and an audit row whose failure fails the request). What is here is the matching
 * client behaviour, so the field does not send a request it knows will be refused. A condition a client
 * enforces alone is a condition the next client forgets.
 *
 * THE PREVIOUS VERSION MET NONE OF THEM FOR CUSTOMERS: it searched once on mount with an empty term,
 * which returns the first page of the whole book, and nothing recorded the search. Opening `/complaints`
 * put a list of customers on screen before anybody typed anything.
 *
 * ## Why a custom combobox rather than the native `<select>` this used to be
 *
 * The native select was chosen BECAUSE it carries the ARIA roles, focus management and keyboard
 * handling for free, in both reading directions — and that argument was right. Merging the two controls
 * gives that up, so the behaviour it provided is now implemented explicitly and asserted: arrow keys
 * move through the options, Enter picks the active one, Escape closes without choosing, Tab leaves, and
 * the input carries `role="combobox"` with `aria-expanded`/`aria-controls`/`aria-activedescendant` so a
 * screen reader announces the list and the active option. A combobox is the easiest control in a UI to
 * make unreachable, which is why `entity-search.spec.ts` drives it by keyboard alone and the a11y suite
 * covers a screen carrying one.
 *
 * ## What a SOURCE decides
 *
 * How to search, what to call the thing, and what to show beside a name so two of them can be told
 * apart. Nothing else.
 */
/**
 * One piece of the disambiguation line: either literal text from the record, or a key to translate.
 *
 * The split exists because of a bug the first draft had. A source that returned an already-translated
 * string had to be handed `t` at FETCH time, and the fetch runs on keystrokes — so the line was
 * localised in whatever language was active when the request went out. On this Arabic-first platform
 * that meant an English reader saw `Ahmad Al-Test — نشط · REG-1`: the status label in Arabic, because
 * the language had not resolved from `/auth/me` yet. Measured, not reasoned about.
 *
 * Translating at RENDER instead makes the option data language-free, so switching language re-renders
 * the line correctly without re-fetching and without discarding a selection already made.
 *
 * ## `{ date }` — A THIRD VARIANT, AND IT EXISTS FOR THE SAME MEASURED REASON
 *
 * A date is not language-free either: `formatDate` renders through the reader's own locale (decision
 * 156 ruling 1 — every date on a screen goes through it, and `components/ui/` is inside that gate's
 * scope). So an ISO string passed as a LITERAL would print `2026-09-05` on an Arabic screen, and a
 * date formatted inside a source's `search()` would be pinned to whatever language was in force when
 * the keystroke went out — exactly what the two variants above were built to avoid.
 *
 * ⟶ So the source carries the ISO value and the RENDER formats it. It was added for the claim
 *   picker, where it is load-bearing rather than decoration: measured on the dev database, 0 of 22
 *   live claims carry a `claimNumber`, so a row's whole visible text was the unnumbered marker plus
 *   the customer's name — and one customer there has TWO live claims, which rendered as two
 *   IDENTICAL options. Choosing between them is a coin toss whose cost is a complaint filed against
 *   the wrong loss. Re-run `scripts/measurements/claim-picker-population.ts` rather than trusting
 *   this paragraph.
 */
export type DetailPart =
  | string
  | { key: TranslationKey; params?: Record<string, string> }
  | { date: string }
  /** A name the record carries in two scripts, chosen by the reader's language. */
  | { en: string; ar: string | null }
  /** A registration number, a reference: literal text that reads LEFT TO RIGHT (decision 233/3). */
  | { ltr: string };

/**
 * An option's NAME, in one or both languages.
 *
 * A plain string is the common case: a customer's legal name and a person's name are one string on the
 * record, with no second form to choose between. An insurer and a branch each carry two, and which one
 * a reader should see follows THEIR language — so the choice is made at RENDER, exactly as `DetailPart`
 * forces for the detail line and for the same measured reason: a source resolving it at fetch time
 * would pin the label to whatever language was active when the keystroke went out, which on this
 * Arabic-first platform showed Arabic to an English reader.
 *
 * `ar` is nullable because an office may register an insurer or a branch with an English name alone;
 * the English form is what every record has, so it is the fallback and never the other way round.
 */
export type EntityName = string | { en: string; ar: string | null };

export interface EntityOption {
  id: string;
  name: EntityName;
  /**
   * The name is a NUMBER — a policy number, a claim number — and reads left to right, in the
   * list and in the box once it is chosen (owner decision 233/3).
   */
  ltr?: boolean;
  /** What tells two entries of the same name apart. Optional: some entities have nothing to add. */
  detail?: DetailPart[];
}

interface EntitySource {
  /**
   * Called only with a term past the floor — there is no unfiltered mode. See condition 3.
   */
  search(term: string): Promise<EntityOption[]>;
  /** The label on the field. The caller's `label` prop wins when given; this is the fallback. */
  searchLabel: TranslationKey;
  placeholder: TranslationKey;
  noMatches: TranslationKey;
  error: TranslationKey;
  /**
   * The floor, in characters. Three for customers, by the owner's decision.
   *
   * Per SOURCE rather than one constant, because the number is a judgement about how much of THAT set
   * one keystroke may return: an office's staff list is tens of people, its customer book is the whole
   * of its business. It must match the server's floor for that entity or the field either sends a
   * request it knows will 400 or withholds one the server would have answered.
   */
  minChars: number;
  /** A term that is whole below the floor: a customer NUMBER names one customer at one digit. */
  wholeBelowFloor?(term: string): boolean;
  /**
   * What to say when somebody has TYPED a term and chosen nothing, and the field is `required`.
   *
   * `required` sits on the visible input (see the note at its call site), and the input displays
   * the search TERM while nothing is selected — so the browser saw a non-empty required field and
   * let the form submit with the id still EMPTY. On `/complaints` that is a create carrying
   * `customerId: ''`, which is where the owner's «customerId must be a UUID» came from. This
   * message is handed to `setCustomValidity`, so the browser refuses the submit and anchors its
   * own bubble on the control she is looking at — the property the visible-input decision bought.
   *
   * OPTIONAL because only the customer source has a sentence for it that is already written.
   * A source without one keeps the plain `required` behaviour (which still refuses an EMPTY box)
   * and is listed for the owner rather than given a sentence nobody decided.
   */
  chooseOne?: TranslationKey;
  /**
   * What to type, said in a line UNDER the box that wraps — never in the placeholder.
   *
   * MODULE 13 LEFTOVER 5: the customer box said «الاسم أو رقم السجل التجاري — ثلاثة أحرف على الأقل»
   * as its placeholder, and a placeholder is one line that cannot wrap: at 390px the sentence was
   * cut in the middle, and it vanished with the first keystroke — exactly when «three characters
   * at least» is what the reader needs. The placeholder is a short word now and the sentence is a
   * hint, described to the box by `aria-describedby`.
   */
  hint?: TranslationKey;
}

export type EntityKind =
  | 'customer'
  | 'dataSubject'
  | 'auditActor'
  | 'employee'
  | 'insurer'
  | 'policy'
  | 'user'
  | 'branch'
  | 'document'
  | 'claim'
  | 'vendor'
  | 'insuredPerson'
  | 'lead';

/**
 * `ENUM_LABEL.VendorType`, WIDENED TO A FREE-STRING LOOKUP — and the widening is the honest shape
 * rather than a convenience.
 *
 * `Vendor.vendorType` is a `String` column in `schema.prisma`, not an enum, so the seven values the
 * map covers are a convention and not a guarantee. Indexing the narrow map with a wire value is a
 * compile error for exactly that reason — the compiler caught this the first time it was written —
 * and casting the VALUE to silence it would have produced `undefined` at runtime and rendered a
 * BLANK detail line, which reads as a data fault rather than as a type nobody has a word for.
 *
 * So the lookup is explicitly partial and the call site falls back to the STORED value, which is
 * decision 49: a value with no label renders as stored. The `Receipt.method` treatment
 * (message 51 §3), for the same reason one entity over.
 */
const VENDOR_TYPE_LABEL_KEY: Record<string, TranslationKey | undefined> =
  ENUM_LABEL.VendorType;

async function findCustomers(
  term: string,
  purpose?: 'data-rights',
): Promise<EntityOption[]> {
  const rows = await searchCustomers(withWesternDigits(term), purpose);
  return rows.map((c) => {
    // The status is a KEY (translated at render); the rest is literal text off the record.
    const literals = [c.registrationNumber, c.taxRegistrationNumber].filter(
      (bit): bit is string => Boolean(bit),
    );
    const detail: DetailPart[] = [
      ...(c.customerNumber === undefined
        ? []
        : [
            {
              key: 'm11sCustomerNumbered' as const,
              params: { الرقم: String(c.customerNumber) },
            },
          ]),
      ...(c.birthYear
        ? [
            {
              key: 'm11sBornIn' as const,
              params: { السنة: String(c.birthYear) },
            },
          ]
        : []),
      ...(c.maskedIdentity ? [{ ltr: c.maskedIdentity }] : []),
      { key: ENUM_LABEL.CustomerStatus[c.status] },
      ...literals.map((number) => ({ ltr: number })),
    ];
    return { id: c.id, name: c.legalName, detail };
  });
}

export const ENTITY_SOURCES: Record<EntityKind, EntitySource> = {
  /**
   * `GET /customers/search` — the narrow route, NOT `GET /customers?search=`.
   *
   * The list route keeps an unfiltered mode because `/customers` is a register somebody browses on
   * purpose; this one has no such mode at all. Bilingual full text over the legal name with
   * transliteration expansion, so "Ahmad" finds "أحمد", plus a PREFIX match on the two cleartext
   * identifier columns — because a clerk holding a document knows the number and not the spelling.
   *
   * IT CANNOT FIND AN INDIVIDUAL BY NATIONAL ID OR ANYONE BY PHONE, and that is a DECISION rather
   * than an oversight or a pending gap. Those columns are encrypted with a random IV per value, so the
   * same number stored twice is two different ciphertexts and there is nothing to match. The owner
   * asked for the identity-number search and then withdrew the requirement: making those columns
   * searchable means a guessable encoding of a Highly Confidential field, and the document in a
   * clerk's hand carries the NAME too, so nobody was blocked. A convenience does not buy a weakening
   * of that field's protection.
   *
   * The disambiguation line starts with the customer's number in this office (owner decision 240/8),
   * then what tells two people of one name apart — the birth year and the last four characters of the
   * identity (239), which the server sends only to whoever may see them. A company's registration
   * number does the same work for two companies of one name.
   */
  customer: {
    searchLabel: 'customerPickerSearchLabel',
    // «ابحث عن عميل» — the shipped search label, short enough for a phone. The long sentence
    // that used to sit here is the hint under the box; its key keeps its old name.
    placeholder: 'customerPickerSearchLabel',
    hint: 'entitySearchCustomerPlaceholder',
    noMatches: 'customerPickerNoMatches',
    error: 'customerPickerSearchError',
    minChars: 3,
    wholeBelowFloor: (term) => /^\d{1,9}$/.test(withWesternDigits(term)),
    // The two-control version's empty-option placeholder, which has been declared and rendered by
    // nothing since this field replaced it: «— اختر عميلاً —» / '— select a customer —'. Reused
    // rather than written, and the surrounding em dashes are sliced off at the call site because
    // they belong to a dropdown option and not to a validation message.
    chooseOne: 'customerPickerNonePlaceholder',
    search: (term) => findCustomers(term),
  },
  /**
   * Module 11 — a customer on the screens that answer his rights over his own data. It also finds one
   * whose file is blocked, because those rights did not end with the relationship; the server answers
   * that only to a holder of those screens' codes, and never with more than his name and number.
   */
  dataSubject: {
    searchLabel: 'customerPickerSearchLabel',
    placeholder: 'customerPickerSearchLabel',
    hint: 'entitySearchCustomerPlaceholder',
    noMatches: 'customerPickerNoMatches',
    error: 'customerPickerSearchError',
    minChars: 3,
    wholeBelowFloor: (term) => /^\d{1,9}$/.test(withWesternDigits(term)),
    chooseOne: 'customerPickerNonePlaceholder',
    search: (term) => findCustomers(term, 'data-rights'),
  },

  /**
   * `GET /audit-trail/actors?search=` — the people who actually appear in this office's audit log.
   *
   * Its own endpoint, not the admin user list, and that is measured: `audit-log.read` is held by
   * COMPLIANCE, EXTERNAL_AUDITOR and the two administrator roles, while `user.manage` is held by only
   * the administrators. Sourcing this from `/admin/users` would 403 for the compliance officer and the
   * external auditor — the audit trail's primary readers.
   *
   * `minChars: 1` rather than 3, and the difference is the point: this set is not the office's book but
   * the actors already present in its own log — typically a handful of colleagues — and it is bounded
   * by that fact rather than by a floor. The four conditions were set for a CUSTOMER field; applying a
   * three-character floor here would make a short name unreachable for no gain.
   *
   * No detail line: the endpoint returns a name and an id, and an email beside every actor would put a
   * contact list in front of a read-only external auditor for no gain to the question being asked.
   */
  /**
   * `GET /employees/search` — the route that was already there and that nobody who needed it could
   * reach.
   *
   * It was built for the national-ID reveal and gated on `employee.national-id.reveal`, held by
   * COMPLIANCE_OFFICER alone — while the two screens that type an `employeeId` are gated on codes held
   * by BRANCH_DEPARTMENT_MANAGER and EXECUTIVE_MANAGEMENT. So an Executive could not find an employee.
   * The gate is widened; the route and its five-field result are unchanged.
   *
   * `minChars: 2`, which is the server's own floor for this entity — an office's staff list is tens of
   * people, where two characters is already narrow.
   *
   * The detail line carries the position and whether they still work here. The SECOND is the one that
   * matters: a former employee of the same name is exactly the case a picker has to disambiguate, and a
   * list that omitted it would invite assigning work to somebody who has left.
   */
  employee: {
    searchLabel: 'entitySearchEmployeeLabel',
    placeholder: 'entitySearchEmployeePlaceholder',
    noMatches: 'entitySearchEmployeeNoMatches',
    error: 'entitySearchEmployeeError',
    minChars: 2,
    async search(term) {
      const rows = await searchEmployees(term);
      return rows.map((r) => ({
        id: r.id,
        // Both forms where the record has them: `fullName` is the Arabic-convention name and
        // `fullNameEn` the transliteration, which is nullable because transliterating a real person's
        // name is a judgement nobody guesses.
        name: { en: r.fullNameEn ?? r.fullName, ar: r.fullName },
        detail: [
          ...(r.position ? [r.position] : []),
          ...(r.isCurrentEmployee
            ? []
            : [{ key: 'entitySearchEmployeeFormer' as const }]),
        ],
      }));
    },
  },

  /**
   * `GET /insurers/search` — six dashboard and report screens typed a uuid into an `insurerId` filter.
   *
   * ACTIVE insurers only, which is the OPPOSITE of what `/insurers` shows and deliberate: that list
   * shows deactivated companies by default because they keep their policies and are the row an
   * administrator most needs to find, while offering one in a filter would invite a report on a company
   * the office has stopped placing with.
   *
   * `minChars: 1`. An office works with tens of insurers, so a floor on that set refuses a short name
   * for no gain; the bound on results is what keeps it from being a browse.
   *
   * No detail line: an insurer's name IS the disambiguator, and the relationship contacts — the named
   * people who answer this office — never reach this route at all. That is what makes its widened gate
   * safe.
   */
  insurer: {
    searchLabel: 'entitySearchInsurerLabel',
    placeholder: 'entitySearchInsurerPlaceholder',
    noMatches: 'entitySearchInsurerNoMatches',
    error: 'entitySearchInsurerError',
    minChars: 1,
    async search(term) {
      const rows = await searchInsurers(term);
      return rows.map((r) => ({
        id: r.id,
        name: { en: r.name, ar: r.nameAr },
      }));
    },
  },

  /**
   * `GET /policies/search` — `/documents` carries TWO required `policyId` fields, so that screen could
   * not be used at all without pasting a uuid.
   *
   * `minChars: 3`, matching the customer floor rather than the insurer one, because a policy book is
   * the one set among these four as large as the customer book.
   *
   * The detail line carries the customer's name, the line and the status — the number alone does not
   * tell two policies apart when somebody is searching by customer. A policy with NO number yet is a
   * real state (placed, not issued), and `entitySearchPolicyUnnumbered` says so rather than leaving a
   * blank that reads as a data fault.
   */
  policy: {
    searchLabel: 'entitySearchPolicyLabel',
    placeholder: 'entitySearchPolicyPlaceholder',
    noMatches: 'entitySearchPolicyNoMatches',
    error: 'entitySearchPolicyError',
    minChars: 3,
    async search(term) {
      const rows = await searchPolicies(term);
      return rows.map((r) => ({
        id: r.id,
        name: r.policyNumber ?? '',
        ltr: true,
        // The status is a KEY (translated at render); the customer name and line are literal text off
        // the record. An unnumbered policy gets a key too, so the reason is stated in the reader's own
        // language rather than as an empty first column.
        /*
         * 🔴 DECISION 209, Q9 — «show the status and the end date beside each».
         *
         * ⚠️ THE STATUS WAS ALREADY ON THE WIRE AND THIS LIST THREW IT AWAY. Her ruling keeps
         * every issued policy in the picker, expired ones included — a claims officer needs a
         * lapsed policy when the loss happened before it lapsed — so the list is UNCHANGED and
         * what changes is that a reader can tell which is which without opening each one.
         *
         * ⛔ BOTH USE SHAPES `DetailPart` ALREADY HAS — `{ key }` for a word and `{ date }` for a
         * day — so nothing new was invented to carry them. ⚠️ And both resolve at RENDER, which
         * this type's own header records the measurement for: resolving at fetch time pins the
         * label to whatever language was active when the keystroke went out, and once showed
         * Arabic to an English reader.
         */
        detail: [
          ...(r.policyNumber
            ? []
            : [{ key: 'entitySearchPolicyUnnumbered' as const }]),
          r.customerLegalName,
          { en: r.insuranceLine, ar: r.insuranceLineAr },
          /* ⚠️ GUARDED, not cast: `status` is a bare `string` on the wire, and an unmapped
             value would render NOTHING through `translate()` — the silent blank this
             repository already paid for on `/vendors`. An unknown status shows as itself. */
          (
            ENUM_LABEL.PolicyStatus as Record<
              string,
              TranslationKey | undefined
            >
          )[policyStatusToday(r)]
            ? {
                key: (
                  ENUM_LABEL.PolicyStatus as Record<string, TranslationKey>
                )[policyStatusToday(r)],
              }
            : r.status,
          ...(r.expiryDate ? [{ date: r.expiryDate }] : []),
        ],
      }));
    },
  },

  /**
   * `GET /admin/users/search` — five screens name an OWNER of something and every one typed a uuid.
   *
   * NOT the same source as `auditActor`, and the difference is the point: that one returns only people
   * who already appear in this office's audit log, so a read-only auditor cannot enumerate staff
   * through a filter control. These five screens need the office's actual people, because the question
   * is who OWNS a record rather than who touched one.
   *
   * No detail line: the route returns a name and an id by design — see `UserPickerResult`, and
   * `GET /audit-trail/actors` for the precedent on withholding the email.
   */
  user: {
    searchLabel: 'entitySearchUserLabel',
    placeholder: 'entitySearchUserPlaceholder',
    noMatches: 'entitySearchUserNoMatches',
    error: 'entitySearchUserError',
    minChars: 1,
    async search(term) {
      const rows = await searchUsers(term);
      return rows.map((r) => ({ id: r.id, name: r.name }));
    },
  },

  /**
   * `GET /admin/branches/search` — eleven screens filter by branch, the widest of the six pickers.
   *
   * LIVE branches only. A retired one keeps every existing assignment readable on a person's record and
   * simply stops being offered for new work, which is the same rule `BranchRepository.list()` applies
   * to every other picker.
   */
  branch: {
    searchLabel: 'entitySearchBranchLabel',
    placeholder: 'entitySearchBranchPlaceholder',
    noMatches: 'entitySearchBranchNoMatches',
    error: 'entitySearchBranchError',
    minChars: 1,
    async search(term) {
      const rows = await searchBranches(term);
      return rows.map((r) => ({
        id: r.id,
        name: { en: r.name, ar: r.nameAr },
      }));
    },
  },

  /**
   * `GET /documents/search` — owner decision 41, so `/audit-trail`'s document-history field can be
   * filled by naming a file instead of pasting a uuid.
   *
   * `minChars: 3`, the server's own floor for this entity: the register holds every version of every
   * file this office has ever attached, which makes it the largest of the seven sets.
   *
   * THE DETAIL LINE IS LOAD-BEARING HERE, more than on any other source. File names repeat by nature —
   * forty policies each carry a "policy.pdf" — so the category and the version are what tell two
   * matches apart, and a chooser showing names alone would be a list of identical rows. `v2` is written
   * as a literal rather than through a key because it is language-free, which is the same treatment the
   * version column on `/audit-trail` itself already gives it.
   *
   * NOT AVAILABLE TO EVERY READER OF THE SCREEN THAT USES IT, deliberately: `document.read` does not
   * reach the EXTERNAL_AUDITOR, who keeps the typed field. See the api config for why that absence is
   * the decision rather than a defect to be widened away.
   */
  document: {
    searchLabel: 'entitySearchDocumentLabel',
    placeholder: 'entitySearchDocumentPlaceholder',
    noMatches: 'entitySearchDocumentNoMatches',
    error: 'entitySearchDocumentError',
    minChars: 3,
    async search(term) {
      const rows = await searchDocuments(term);
      return rows.map((r) => ({
        id: r.id,
        name: r.fileName,
        detail: [
          { key: ENUM_LABEL.DocumentCategory[r.category] },
          { key: 'c1VersionN', params: { n: String(r.versionNumber) } },
        ],
      }));
    },
  },

  /**
   * `GET /claims/search` — OWNER DECISION 170, so `/complaints` can name the claim a complaint
   * disputes instead of asking for its uuid.
   *
   * The owner's example is the whole reason: «Laila logs a complaint about a delayed claim and must
   * assign it to Samer.» Naming that claim meant opening the claims queue and copying an id out of
   * an address bar.
   *
   * `minChars: 3`, matching the server's `PICKER_MIN_CHARS.claim` — and NOT because the set is large.
   * A claims book is a small fraction of a policy book. It is three because MEMBERSHIP is itself the
   * disclosure: a row says "this customer has made a claim", and two of the roles this route admits
   * reach it on `complaint.log` rather than on any claim read code.
   *
   * The detail line carries the CUSTOMER's name, which is also what makes a search by customer
   * explicable — the row came back for a reason the reader can see. ⛔ And it carries nothing else:
   * decision 170 ruling 3 bounds this result to what is displayed, and a `Claim` row holds the loss
   * narrative, the adjuster's findings and, on a medical line, medical detail. A claim with NO number
   * yet is a real state (notified, not registered), and `entitySearchClaimUnnumbered` says so rather
   * than leaving a blank that reads as a data fault.
   */
  claim: {
    searchLabel: 'entitySearchClaimLabel',
    placeholder: 'entitySearchClaimPlaceholder',
    noMatches: 'entitySearchClaimNoMatches',
    error: 'entitySearchClaimError',
    minChars: 3,
    async search(term) {
      const rows = await searchClaims(term);
      return rows.map((r) => ({
        id: r.id,
        name: r.claimNumber ?? '',
        ltr: true,
        // The unnumbered state is a KEY (translated at render), the customer name is literal text off
        // the record — the split `DetailPart` exists for, so switching language cannot re-pin the
        // line to whatever was active when the keystroke went out.
        detail: [
          ...(r.claimNumber
            ? []
            : [{ key: 'entitySearchClaimUnnumbered' as const }]),
          r.customerLegalName,
          // THE LOSS DATE, and it is what makes this picker able to do its job at all — see the
          // `{ date }` note on `DetailPart`. Without it two unnumbered claims on one customer
          // render as two identical options.
          { date: r.lossDate },
        ],
      }));
    },
  },

  /**
   * `GET /vendors/search` — OWNER DECISION 170, so `/data-sharing-approvals` can name the vendor a
   * data share is requested with instead of asking for its uuid. It was the LAST typed entity
   * identifier in the product.
   *
   * ## The clearest non-no-op widening of the eight pickers
   *
   * Its gate is `vendor.read` PLUS the screen's own `data-sharing.request`, and measured on the
   * seeded grid that admits FOUR roles `vendor.read` alone refuses: CLAIMS_OFFICER,
   * FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER and SALES_RELATIONSHIP_OFFICER. Those
   * are four of the five roles whose job includes requesting a data share — so they could not open
   * `/vendors` to find the id the field was asking them for.
   *
   * `minChars: 2`, matching the server's `PICKER_MIN_CHARS.vendor`. An office's vendor register is
   * tens of counterparties — smaller than its staff list — so three would refuse a short company
   * name for no gain.
   *
   * ## The detail line is the TYPE, and nothing else
   *
   * It is what tells two counterparties of similar name apart — a loss adjuster from an IT supplier.
   * ⛔ And it carries nothing beside it: decision 170 ruling 3 bounds this result to what is
   * displayed, and a `Vendor` row holds `riskTier`, the office's own risk assessment of a company,
   * which four of this route's nine roles have no business reading off a chooser.
   *
   * ⚠️ A LOOKUP WITH A FALLBACK, not a total map: `Vendor.vendorType` is a free `String` in the
   *   schema rather than an enum, so a value outside the seven renders AS STORED (decision 49) and
   *   never as a blank — the `Receipt.method` treatment, for the same reason.
   *
   * ⚠️ AND THE PLACEHOLDER IS THE VENDOR SCREEN'S OWN, SHORTENED ON PURPOSE. `venSearchPlaceholder`
   *   promises «الاسم، بالعربية أو الإنجليزية» — a name in Arabic OR English — because that screen's
   *   list search runs `VendorRepository.searchIds`, a bilingual full-text query with
   *   transliteration expansion. This picker matches `name` with a plain `contains`, so it would NOT
   *   find «أحمد» for "Ahmad"; promising that it would is the half that is dropped. The same reason
   *   the claim picker takes only the first segment of the claims queue's placeholder.
   */
  vendor: {
    searchLabel: 'commonSearch',
    placeholder: 'entitySearchVendorPlaceholder',
    noMatches: 'entitySearchVendorNoMatches',
    error: 'entitySearchVendorError',
    minChars: 2,
    async search(term) {
      const rows = await searchVendors(term);
      return rows.map((r) => {
        const labelKey = VENDOR_TYPE_LABEL_KEY[r.vendorType];
        return {
          id: r.id,
          name: r.name,
          // The type is a KEY where one exists (translated at render, so switching language cannot
          // re-pin the line to whatever was active when the keystroke went out) and the STORED
          // value otherwise, which is decision 49 rather than a blank cell.
          detail: [labelKey ? { key: labelKey } : r.vendorType],
        };
      });
    },
  },

  /** `GET /insured-persons/search`. The customer is what tells two people of one name apart. */
  insuredPerson: {
    searchLabel: 'commonSearch',
    placeholder: 'm3PickInsuredPlaceholder',
    noMatches: 'm3PickInsuredNoMatches',
    error: 'm3PickInsuredError',
    minChars: 3,
    async search(term) {
      const rows = await searchInsuredPersons(term);
      return rows.map((r) => ({
        id: r.id,
        name: r.fullName,
        detail: [r.customerName],
      }));
    },
  },

  /** `GET /leads/search`. */
  lead: {
    searchLabel: 'commonSearch',
    placeholder: 'm3PickLeadPlaceholder',
    noMatches: 'm3PickLeadNoMatches',
    error: 'm3PickLeadError',
    minChars: 3,
    async search(term) {
      const rows = await searchLeads(term);
      return rows.map((r) => ({
        id: r.id,
        name: r.fullName,
        detail: [{ key: LEAD_STATUS_LABEL_KEY[r.status] }],
      }));
    },
  },

  auditActor: {
    searchLabel: 'entitySearchActorLabel',
    placeholder: 'entitySearchActorPlaceholder',
    noMatches: 'entitySearchActorNoMatches',
    error: 'entitySearchActorError',
    minChars: 1,
    async search(term) {
      const actors = await listAuditActors(term);
      return actors.map((a) => ({ id: a.id, name: a.fullName }));
    },
  },
};

const wrapStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-1)',
  position: 'relative',
};
const hintStyle: CSSProperties = {
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};
/** With nothing to say the live region takes no room: the column's gap above an empty line lifted
 * this box four pixels over its neighbours in a row of filters. */
const silentStatusStyle: CSSProperties = { ...hintStyle, position: 'absolute' };
/** The hint under the box: it wraps inside the box's own width and adds no gap of its own. */
const belowHintStyle: CSSProperties = {
  ...hintStyle,
  margin: 0,
  overflowWrap: 'anywhere',
};
/** The star of a required field — the same drawing as `Field`'s. */
const requiredMarkStyle: CSSProperties = {
  color: 'var(--danger-ink)',
  marginInlineStart: '0.15rem',
};
/** The label and its star on one line; the label keeps its own name. */
const labelRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'baseline',
};
/** The box and the list that drops from it: the list hangs from the BOX, not from the hint. */
const boxAndListStyle: CSSProperties = { position: 'relative' };
const listStyle: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  position: 'absolute',
  insetInlineStart: 0,
  insetInlineEnd: 0,
  top: '100%',
  zIndex: 20,
  background: 'var(--surface-card)',
  /*
   * `--border-default` and `--shadow-md`, resolved by MEASUREMENT rather than by picking an
   * elevation: `--line` and `--shadow-raised` are both defined nowhere, so this dropdown rendered
   * with no edge and no shadow — floating over the page with nothing separating it from the content
   * underneath.
   *
   * The answer was already decided one component over. `NotificationBell`'s panel is the app's only
   * other floating dropdown and is the exact comparable: absolutely positioned, `--surface-card`
   * background, `border: 1px solid var(--border-default)`, `boxShadow: var(--shadow-md)`. Matching
   * it is sounder than choosing between `--shadow-sm`/`md`/`lg` on taste, and it makes the two
   * overlays in this product look like one product.
   */
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-sm)',
  maxHeight: '16rem',
  overflowY: 'auto',
  boxShadow: 'var(--shadow-md)',
};
const optionStyle = (active: boolean): CSSProperties => ({
  padding: 'var(--space-1) var(--space-2)',
  overflowWrap: 'anywhere',
  cursor: 'pointer',
  background: active ? 'var(--surface-sunken)' : 'transparent',
});
/*
 * 🔴 WALK FINDING A19, PATTERN ن٤ — «بعد اختيار المالك يظهر زرّ «مسح» فتنزل الخانات تحت المؤشّر».
 *
 * This was `flexWrap: 'wrap'` around an input carrying `CONTROL`, whose `width: '100%'` takes the
 * whole line. ⟶ The Clear button could therefore NEVER fit beside the box: it wrapped to a second
 * line EVERY time, the row grew by a control's height, and every field under it dropped — under
 * the reader's cursor, which is how she met it.
 *
 * ⚠️ AND IT WAS NOT A NARROW-SCREEN CASE. `flexWrap` reads like a responsive courtesy; with a
 * 100%-wide child it is unconditional. The measurement is the markup, not a viewport.
 *
 * ⟶ `nowrap`, with the box allowed to SHRINK (`minWidth: 0`, or a flex child refuses to go below
 *   its intrinsic width) and the button's room reserved from the first paint by `clearSlotStyle`.
 *   ⛔ Reserved ALWAYS, so the box does not change width either when a choice is made — a fix
 *   that only stopped the vertical jump would leave the horizontal one.
 */
/*
 * The box inside the chosen row.
 *
 * ⚠️ `minWidth: 0` — a GRID child will not shrink below its intrinsic width without it, so the
 * `1fr` track would be pushed wider than its cell by a long name instead of the text ellipsing.
 *
 * ⛔ AND IT IS A NAMED CONSTANT RATHER THAN `style={{ ...CONTROL, minWidth: 0 }}` AT THE SITE,
 * which is what the first draft wrote: `check:inline-styles` counts a literal style OBJECT in the
 * primitive set and read **123 against a UI budget of 122**. Every other style in this file is
 * already a constant; the inline one was the odd member.
 */
const chosenBoxStyle: CSSProperties = { ...CONTROL, minWidth: 0 };

/**
 * The row while NOTHING is chosen: the box alone, as wide as every other box of the form.
 *
 * MODULE 13 LEFTOVER 5 — the Clear button's column was reserved from the first paint, so an
 * empty customer box was 4.5rem narrower than the boxes above and below it. The room is taken
 * only once there is a button to stand in it. ⛔ The property `chosenStyle` exists for is kept:
 * the button is shorter than the box and sits BESIDE it in its own column, so choosing adds no
 * line and nothing under the field moves.
 */
const emptyRowStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '1fr',
  alignItems: 'center',
};

const chosenStyle: CSSProperties = {
  /*
   * ⟶ A TWO-COLUMN GRID, AND THAT IS WHAT RESERVES THE ROOM. A grid COLUMN exists whether or
   * not a child occupies it, so the Clear button's space is held with no element standing in for
   * it — the box keeps one width from the first paint to the last.
   *
   * ⚠️ THE FIRST DRAFT USED A WRAPPER SPAN, and `check:inline-styles` read **123 against a
   * UI budget of 122**: a primitive had grown a styled element. The budget's own message says it
   * may only FALL and is raised only for a new primitive — which a spacer is not. ⟶ The column
   * does the same job with nothing in it.
   *
   * ⚠️ `4.5rem` RATHER THAN `auto`, because «مسح» and «Clear» are not the same length and an
   * `auto` track is zero when the button is absent — which is the jump this exists to stop.
   */
  display: 'grid',
  gridTemplateColumns: '1fr 4.5rem',
  alignItems: 'center',
  gap: 'var(--space-2)',
};

/**
 * ONE PIECE OF AN OPTION'S DISAMBIGUATION LINE, resolved in the READER's own language.
 *
 * A named function rather than a nested ternary, and the reason is not only legibility: the first
 * version put the `{ date }` branch's explanation in a trailing `//` comment between `?` and its
 * consequent, and `hardcoded-ui-english.py` read the comment text as rendered UI copy.
 *
 * ⚠️ THAT IS A REAL BLIND SPOT IN THAT SCANNER, REPORTED RATHER THAN WIDENED HERE. `mask_comments`
 *   blanks JSX and BLOCK comments, and a `//` comment is skipped only when it STARTS its line
 *   (`CODE_PREFIX`) — so a trailing `//` anywhere after code is examined as copy. Adding a `//` mask
 *   is a change to a gate CI runs and carries the recorded hazard of eating the `//` inside an
 *   `https://` URL, so it is a ruling rather than a build. What is fixed here is the odd formatting,
 *   which no other comment in this file uses.
 *
 * ⛔ A DATE GOES THROUGH `formatDate`, never `.slice(0, 10)` and never `toLocaleDateString` — decision
 *   156 ruling 1, and `components/ui/` is inside `check:date-formatting`'s own scope, so the gate
 *   would refuse either. And it is formatted HERE rather than in a source's `search()`, because that
 *   runs on keystrokes: a date resolved at fetch time is pinned to whatever language was active when
 *   the request went out, which is the measured defect `DetailPart` exists to prevent.
 */
function renderDetailPart(
  part: DetailPart,
  t: (key: TranslationKey, params?: Record<string, string>) => string,
  language: Language,
): string {
  if (typeof part === 'string') return part;
  if ('ltr' in part) return part.ltr;
  if ('date' in part) return formatDate(part.date, language);
  if ('en' in part) return language === 'AR' ? (part.ar ?? part.en) : part.en;
  return t(part.key, part.params);
}

/** How long after the last keystroke the search runs. */
const DEBOUNCE_MS = 250;

/**
 * Who was chosen here, by id, for as long as this page is open. A list that gives its filters back on
 * return (`useKeptOnReturn`) gives back an ID; without the name beside it the box would stand empty over
 * a list that is filtered.
 */
const chosenBefore = new Map<string, EntityOption>();

export function EntitySearch({
  kind,
  value,
  onChange,
  label,
  required = false,
  name,
}: {
  kind: EntityKind;
  /** The selected entity's id, or '' for none. */
  value: string;
  onChange: (id: string) => void;
  /** The label on the field, which is the caller's words — "Customer", "Actor", "Data subject". */
  label: string;
  required?: boolean;
  /**
   * The control's form field `name`, which is what makes this picker's refusal reach the reader.
   *
   * ⚠️ WITHOUT IT THE FIELD IS INVISIBLE TO `nativeFieldErrors`, which keys on `name` — so a
   * picker that the browser refuses would be skipped and the reader would see a summary line
   * above the form with no sentence under the one box that is wrong. Pass the DTO property the
   * server would name (`ownerUserId`, `customerId`), so the browser half and the 422 half agree
   * on the key.
   */
  name?: string;
}) {
  const { t, language } = useLanguage();
  const source = ENTITY_SOURCES[kind];
  const listId = useId();
  const optionId = (index: number) => `${listId}-option-${index}`;

  const [term, setTerm] = useState('');
  const [results, setResults] = useState<EntityOption[] | null>(null);
  const [chosen, setChosen] = useState<EntityOption | null>(
    () => (value ? chosenBefore.get(`${kind}|${value}`) : undefined) ?? null,
  );
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The term the last dispatched search was for, so a settling response for an older term cannot
  // overwrite a newer one. A `cancelled` flag per effect is not enough on its own: two responses can
  // both belong to live effects and still arrive out of order.
  const latest = useRef('');
  const inputRef = useRef<HTMLInputElement>(null);
  /* Its refusal is said under its own box, and goes the moment somebody is chosen: choosing is a
     press on the list and not an edit, so the form alone would keep «أدخل العميل» above a name. */
  const refusal = useFieldError(name);
  const clearRefusal = useClearFieldError();

  /**
   * The caller may clear the selection (a form reset, a submit), and the field must follow — a name
   * left in the box for an id the form no longer holds is the picker telling a reader they chose
   * somebody they did not.
   *
   * DERIVED FROM `value`, not mirrored into state by an effect. The first version did mirror it, and
   * `npm run lint` refused that too: synchronous setState inside an effect. Deriving is again the
   * better answer — `value` is the caller's truth about what is selected, so asking it directly cannot
   * disagree with it, where a copy can and would for exactly one render.
   *
   * `chosen` is still state because the NAME has to survive: the id comes back from the caller, the
   * name does not, and re-fetching it to render what somebody just clicked would be a request for an
   * answer already on screen.
   */
  /**
   * THE CALLER CLEARED THE SELECTION, SO THE FIELD FOLLOWS — all of it, not just `selected`.
   *
   * The owner's walk, on `/complaints`: «لما أبحث أول مرة عملية البحث ممتازة، بس لما أبحث كمان
   * مرة بتعلّق ما بتظهر اشي، وبتطلع هاي الرسالة customerId must be a UUID». Every clause of that
   * sentence came from ONE omission: `clear()` resets `chosen` and `term`, and `clear()` is only
   * ever called by the Clear BUTTON. When the CALLER clears `value` — which `/complaints`,
   * `/consent` and `/transaction-monitoring` all do after a successful create — `chosen` and
   * `term` were left behind, and then:
   *
   *   1. the search effect's first line is `if (chosen !== null) return`, so it NEVER SEARCHED
   *      AGAIN — «بتعلّق ما بتظهر اشي», it hangs and nothing appears;
   *   2. `shown` falls back to `term`, so the box still displayed the PREVIOUS customer's name
   *      for an id the form no longer held — which is exactly what the comment below forbids;
   *   3. that non-empty text satisfied `required`, so the browser let the form submit;
   *   4. and the submit carried `customerId: ''` → «customerId must be a UUID».
   *
   * Adjusted DURING RENDER rather than in an effect: `npm run lint` refuses synchronous setState
   * inside an effect (it refused the first version of `selected` for that reason), and React
   * supports this shape for precisely this job — no cascade, no extra commit.
   */
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    if (value === '') {
      setChosen(null);
      setTerm('');
      setResults(null);
      setOpen(false);
      setActive(-1);
    }
  }

  const selected = value === '' ? null : chosen;

  const trimmed = term.trim();
  /**
   * CONDITION 1 AND 3 — below the floor nothing is sent and nothing is shown. An empty term is below
   * every floor, so the empty case is this same branch rather than a special one.
   *
   * DERIVED, not stored, and that is not a style choice: the first version cleared `results`/`open`/
   * `busy` from inside the effect when the term fell below the floor, and `npm run lint` refused it —
   * "calling setState synchronously within an effect can trigger cascading renders". Deriving is also
   * the better answer, because a stored copy of "is this term long enough" is a second source of truth
   * for something the term already says.
   */
  const pastFloor =
    trimmed.length >= source.minChars ||
    (source.wholeBelowFloor?.(trimmed) ?? false);

  useEffect(() => {
    if (chosen !== null) return;
    if (!pastFloor) {
      // No setState here: the render reads `pastFloor` and shows nothing. Resetting the ref is what
      // stops an in-flight response for an older term from landing after the field was cleared.
      latest.current = '';
      return;
    }

    const handle = setTimeout(() => {
      latest.current = trimmed;
      setBusy(true);
      setError(null);
      source
        .search(trimmed)
        .then((options) => {
          if (latest.current !== trimmed) return;
          setResults(options);
          setActive(options.length > 0 ? 0 : -1);
          setOpen(true);
          setBusy(false);
        })
        .catch(() => {
          if (latest.current !== trimmed) return;
          // `null`, NOT `[]` — "nobody by that name" and "the search failed" are different claims, and
          // an empty array is how the first one is represented. The first version set `[]` here and my
          // own e2e caught it: the field showed the error AND "No customer matches what you entered"
          // at the same time, so a server fault read as a customer who does not exist.
          //
          // THIS IS THE ONLY GUARD, and it is one because a second one was UNPROVABLE. The first fix
          // also added `error === null` to `showNoMatches`, which read as belt and braces and was in
          // fact dead code: `setError` is non-null only in this catch, which sets `results` to null in
          // the same breath, and the dispatch clears the error before every search — so `error` and an
          // empty result set cannot coexist. The plant for this line killed NOTHING with both guards
          // in place, which is how the dead one was found. One mechanism the plant can reach beats two
          // where one is unreachable.
          setResults(null);
          setError(t(source.error));
          setOpen(false);
          setBusy(false);
        });
    }, DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [trimmed, pastFloor, chosen, source, t]);

  const choose = useCallback(
    (option: EntityOption) => {
      chosenBefore.set(`${kind}|${option.id}`, option);
      setChosen(option);
      setResults(null);
      setOpen(false);
      setActive(-1);
      if (name) clearRefusal(name);
      onChange(option.id);
      announceEdited(inputRef.current);
    },
    [kind, onChange, name, clearRefusal],
  );

  useDraftControl(
    inputRef,
    () => selected,
    (kept) => {
      if (kept !== null) choose(kept as EntityOption);
      return true;
    },
  );

  const clear = useCallback(() => {
    setChosen(null);
    setTerm('');
    setResults(null);
    setOpen(false);
    onChange('');
  }, [onChange]);

  // Gated on `pastFloor` and on nothing being chosen, so a result set left over from a longer term is
  // invisible once the term falls back below the floor — the same answer clearing it gave, without the
  // second source of truth or the cascading render.
  const options = pastFloor && selected === null ? (results ?? []) : [];
  const showBusy = busy && pastFloor && selected === null;
  const showError = pastFloor && selected === null ? error : null;
  const showNoMatches =
    pastFloor &&
    selected === null &&
    !busy &&
    results !== null &&
    results.length === 0;
  /**
   * THE CHOSEN CUSTOMER DISPLAYS AS A NAME — the owner's third requirement, and the one that would
   * quietly undo rule 2 while fixing the usability. The identifier never enters this box: it appears
   * only on an option line, where it is what tells two companies of the same name apart.
   */
  /**
   * A name resolved for THIS reader. One function, used by the input's value, the option list and the
   * selected label, so the three cannot disagree about which language form to show.
   *
   * The English form is the fallback rather than the other way round, because every record has one and
   * the Arabic form is optional on an insurer and a branch.
   */
  const nameFor = (name: EntityName): string =>
    typeof name === 'string'
      ? name
      : language === 'AR'
        ? name.ar || name.en
        : name.en;

  const shown = selected ? nameFor(selected.name) : term;

  /* Drawn piece by piece rather than joined into one string, so a number among the pieces can stand in
     its own left-to-right box; the text read is unchanged. Translated HERE, so the reader's current
     language decides — not the language in force when the request went out. */
  const detailOf = (option: EntityOption) =>
    (option.detail ?? []).map((part, at) => {
      const text = renderDetailPart(part, t, language);
      return (
        <Fragment key={`${String(at)}-${text}`}>
          {at > 0 ? ' · ' : ''}
          {typeof part !== 'string' && 'ltr' in part ? <Ltr>{text}</Ltr> : text}
        </Fragment>
      );
    });

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      // Arrow keys must not scroll the page while a list is being walked.
      event.preventDefault();
      if (options.length === 0) return;
      setOpen(true);
      setActive((current) => {
        const next =
          event.key === 'ArrowDown'
            ? (current + 1) % options.length
            : (current <= 0 ? options.length : current) - 1;
        return next;
      });
      return;
    }
    if (event.key === 'Enter') {
      // ENTER IN A SEARCH BOX MEANS SEARCH, NEVER SUBMIT.
      //
      // This used to call `preventDefault` only when an option was ACTIVE — and `active` is -1
      // until either an arrow key is pressed or a result set lands, which is 250ms of debounce
      // plus a round trip. So typing a name and pressing Enter submitted the surrounding form
      // with the id still EMPTY, and the comment here claimed the opposite. Gated on nothing
      // being SELECTED rather than on the list being open: with a customer chosen, Enter
      // submitting the form is ordinary and wanted.
      if (selected === null) event.preventDefault();
      if (open && active >= 0 && options[active]) {
        choose(options[active]);
      }
      return;
    }
    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        /* The list is MINE to close — see `escape-claim.ts` for the whole finding, and for
           the two simpler fixes that were measured and did not work. */
        claimEscape(event.nativeEvent);
        setOpen(false);
        setActive(-1);
      }
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      if (!open || options.length === 0) return;
      event.preventDefault();
      setActive(event.key === 'Home' ? 0 : options.length - 1);
    }
  }

  /**
   * `required` IS SATISFIED BY A SEARCH TERM, WHICH IS NOT A SELECTION.
   *
   * The input displays the term while nothing is chosen, so a non-empty box looked like a filled
   * required field and the browser let the form through with the id empty. Fixing the two defects
   * above closes the paths through typing and through Enter; this closes the one through the
   * submit BUTTON, which is the likelier of the three.
   *
   * An effect with no setState, so the lint rule that refused the other two shapes does not apply.
   * Cleared to '' whenever the field is in any other state — a stale custom validity would make a
   * correctly-filled form unsubmittable, which is a worse failure than the one being fixed.
   */
  const chooseOne = source.chooseOne;
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const typedButNotChosen =
      required && value === '' && term.trim() !== '' && chooseOne !== undefined;
    // The em dashes belong to the dropdown option this sentence was written for, not to a
    // validation bubble. Sliced rather than retyped — the Arabic is the owner's own.
    el.setCustomValidity(
      typedButNotChosen ? t(chooseOne).replace(/^[—\s]+|[—\s]+$/g, '') : '',
    );
  }, [required, value, term, chooseOne, t]);

  const describedBy: string[] = [];
  if (source.hint) describedBy.push(`${listId}-hint`);
  if (showBusy) describedBy.push(`${listId}-busy`);
  if (refusal) describedBy.push(`${listId}-error`);

  return (
    <div style={wrapStyle} data-entity-search={kind}>
      {/* THE LABEL WRAPS THE INPUT AND NOTHING ELSE, bound by `htmlFor` rather than by nesting.
          Nesting it put the Clear button INSIDE the label, so the field's accessible name became
          "Customer Clear" the moment somebody selected a customer — the name changing under a screen
          reader as a side effect of choosing. CI found it through a spec I had not run; it is a real
          defect and not a test detail, and a button inside a label is an anti-pattern besides (the
          label's own click handler fights the button's). */}
      {/*
        ⚠️ THE STAR IS BESIDE THE LABEL, NOT INSIDE IT. Inside, the label's text became
        «Customer*» and eight tests that find this box by its exact name — written because two
        elements once answered to «Customer» — found nothing. CI found it through a spec named
        after the picker and not after the screen. The star is decoration (`aria-hidden`); the
        box's NAME stays the word alone.
      */}
      <div style={labelRowStyle}>
        {/* Module 3: the label is drawn like every other field's (`dateFieldLabel`). */}
        <label style={dateFieldLabel} htmlFor={`${listId}-input`}>
          {label || t(source.searchLabel)}
        </label>
        {required ? (
          <span
            aria-hidden="true"
            data-required-mark=""
            style={requiredMarkStyle}
          >
            *
          </span>
        ) : null}
      </div>
      <div style={boxAndListStyle}>
        <span style={selected ? chosenStyle : emptyRowStyle}>
          <input
            ref={inputRef}
            id={`${listId}-input`}
            // ARIA 1.2 combobox. The native `<select>` this replaces carried all of it for free; having
            // merged the two controls, each piece is now explicit and asserted by keyboard in
            // `entity-search.spec.ts`.
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={
              open && active >= 0 ? optionId(active) : undefined
            }
            aria-describedby={
              describedBy.length ? describedBy.join(' ') : undefined
            }
            // `required` on the INPUT, not on a hidden mirror of the id: the browser then points its
            // own validation message at the control a person is looking at. ⚠️ A `type="hidden"`
            // mirror is barred from constraint validation entirely, so that alternative does not
            // merely read worse — it does not work.
            required={required && value === ''}
            aria-invalid={refusal ? true : undefined}
            name={name}
            // A chosen NUMBER is read left to right in its box as well; while the reader is
            // still typing a search the box keeps the page's direction.
            dir={selected?.ltr ? 'ltr' : undefined}
            value={shown}
            onChange={(e) => {
              // Typing after choosing starts a new search rather than editing the chosen name into
              // something that no longer names the selection.
              if (selected) {
                setChosen(null);
                onChange('');
              }
              setTerm(e.target.value);
            }}
            onKeyDown={onKeyDown}
            onFocus={() => {
              if (!selected && options.length > 0) setOpen(true);
            }}
            onBlur={() => {
              // A click on an option fires blur first, so the close is deferred past the mousedown that
              // chooses. `onMouseDown` on the option (rather than onClick) is the other half.
              setTimeout(() => setOpen(false), 0);
            }}
            placeholder={t(source.placeholder)}
            data-entity-search-term={kind}
            /*
             * THE PRODUCT'S OWN CONTROL APPEARANCE. This input had NO style prop, so it rendered in
             * the browser's own control chrome — and beside a `Field`-wrapped `TextInput` the two
             * looked like controls from two different applications. On a dark screen the user agent
             * paints a light box, which is how it was found: by opening a screenshot of
             * `/dashboards/claims`, whose filter row holds two pickers and two text fields.
             *
             * Nothing but the appearance changes — the combobox role, every ARIA attribute, the
             * required-on-the-visible-input decision and the keyboard handling are untouched.
             */
            style={chosenBoxStyle}
          />
          {selected ? (
            /*
             * 🔴 WALK FINDING A19'S TWO PIXELS, AND THE DESIGN SYSTEM'S OWN RULE IN ONE CHANGE.
             *
             * This was a BARE `<button>` — the browser's own chrome beside a `CONTROL`-styled box,
             * which is the very thing the input above this one was fixed for («beside a
             * `Field`-wrapped `TextInput` the two looked like controls from two different
             * applications»).
             *
             * ⚠️ AND IT WAS TALLER THAN THE BOX. The live act measured the picker rising 66 → 68 px
             * when it appeared, and its own diagnostic named the cause: `LABEL:21 · SPAN:39` with a
             * 37px input, so the user agent's default padding was lifting the row and dropping
             * every field below it — her «فتنزل الخانات تحت المؤشّر».
             *
             * ⟶ The product's own small secondary button is SHORTER than the control
             *   (`--space-1` against `--space-2`, `--text-sm` against `--text-base`), so the row's
             *   height goes back to being the box's. ⛔ And it is a PRIMITIVE, not a style written
             *   here: `check:inline-styles` counts style objects at a site and its budget may only
             *   fall.
             */
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={clear}
              data-entity-search-clear={kind}
            >
              {t('commonClear')}
            </Button>
          ) : null}
        </span>

        {/* The listbox is always in the DOM so `aria-controls` never dangles, and is emptied rather than
            unmounted when closed — a reference to a missing id is an a11y failure axe reports. */}
        <ul
          role="listbox"
          id={listId}
          // ITS OWN LABEL, not the field's. Reusing the field label put two elements called "Customer"
          // in the accessibility tree — a strict-mode violation in a test, and an ambiguity for a screen
          // reader, which then announces the input and its result list by the same name. CI caught this
          // on a spec I had not found; the fix is the right one either way.
          aria-label={t('entitySearchResultsLabel')}
          style={open && options.length > 0 ? listStyle : { display: 'none' }}
          data-entity-search-list={kind}
        >
          {open
            ? options.map((option, index) => {
                const detail =
                  (option.detail ?? []).length === 0 ? null : detailOf(option);
                return (
                  <li
                    key={option.id}
                    id={optionId(index)}
                    role="option"
                    aria-selected={index === active}
                    style={optionStyle(index === active)}
                    // mousedown, not click: blur fires before click and would close the list first.
                    onMouseDown={(e) => {
                      e.preventDefault();
                      choose(option);
                    }}
                    onMouseEnter={() => setActive(index)}
                    data-entity-search-option={option.id}
                  >
                    {option.ltr ? (
                      <Ltr>{nameFor(option.name)}</Ltr>
                    ) : (
                      <bdi>{nameFor(option.name)}</bdi>
                    )}
                    {detail ? (
                      <span style={hintStyle}>
                        {' — '}
                        <bdi>{detail}</bdi>
                      </span>
                    ) : null}
                  </li>
                );
              })
            : null}
        </ul>
      </div>

      {refusal ? (
        <FieldError id={`${listId}-error`}>{refusal}</FieldError>
      ) : null}

      {source.hint ? (
        <p
          id={`${listId}-hint`}
          style={belowHintStyle}
          data-entity-search-hint={kind}
        >
          {/* Once somebody is chosen the box holds a name alone, and two customers may share it:
              the line under it says which one, in place of a hint nobody needs any more. */}
          {selected && (selected.detail ?? []).length > 0 ? (
            <bdi data-entity-search-chosen={selected.id}>
              {detailOf(selected)}
            </bdi>
          ) : (
            t(source.hint)
          )}
        </p>
      ) : null}

      {/* `aria-live`, so a screen reader hears the result arrive rather than only seeing it. */}
      <p
        id={`${listId}-busy`}
        role="status"
        aria-live="polite"
        style={showBusy || showNoMatches ? hintStyle : silentStatusStyle}
        data-entity-search-status={kind}
      >
        {showBusy
          ? t('commonLoading')
          : showNoMatches
            ? t(source.noMatches)
            : ''}
      </p>

      {showError ? (
        <p role="alert" style={hintStyle} data-entity-search-error={kind}>
          {showError}
        </p>
      ) : null}
    </div>
  );
}
