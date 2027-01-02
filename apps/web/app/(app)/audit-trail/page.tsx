'use client';

import { Suspense, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter, useSearchParams } from 'next/navigation';
import { hasPermission } from '../../../lib/auth/permissions';
import Link from 'next/link';
import {
  isWorkflowEntityType,
  workflowEntityRecordHref,
  WORKFLOW_ENTITY_LABEL,
  WORKFLOW_ENTITY_TYPES,
  type WorkflowEntityType,
} from '../../../lib/audit-trail/workflow-entity-types';
import type { EntityKind } from '../../../components/ui/EntitySearch';
import type { TranslationKey } from '../../../lib/i18n/translations';
import {
  auditTypeWord,
  auditTypeWordKey,
} from '../../../lib/audit-trail/record-entity-types';
import { Pagination } from '../../../components/ui/Pagination';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  browseAuditTrail,
  getDocumentHistory,
  getWorkflowHistory,
  listAuditEntityTypes,
  type AuditAction,
  type AuditCustomer,
  type AuditLogEntry,
  type DocumentHistory,
} from '../../../lib/audit-trail/audit-trail-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Button,
  Card,
  DateInput,
  EmptyState,
  ErrorState,
  Field,
  FilterBar,
  Form,
  Note,
  Select,
  SkeletonList,
  Table,
  Td,
  TextInput,
  Th,
  Tr,
} from '../../../components/ui';
import { SettingsPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { quietLineStyle } from '../../../components/ui/design-system.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { refusalSentence } from '../../../lib/i18n/field-error';
import {
  formatDate,
  formatDateTime,
  formatList,
} from '../../../lib/i18n/format';
import { RecordChooser } from '../../../components/audit/RecordChooser';
import { AuditEntryPanel } from '../../../components/audit/AuditEntryPanel';
import { customerUnderStyle } from '../../../components/audit/audit-entry.styles';
import { CustomerLine } from '../../../components/record-life/customer-line';
import { auditFieldWord } from '../../../lib/audit-trail/audit-words';
import { ltrIsolate } from '../../../lib/i18n/bidi';
import { withWesternDigits } from '../../../components/ui/normalize-for-search';

/**
 * Every action, ordered as the label map declares them rather than alphabetically.
 *
 * That order is roughly "what happened to a record" before "what happened to a session", which is how
 * somebody scanning the list thinks about it; sorting it would interleave `LOGIN_FAILED` with `EXPORT`.
 */
const AUDIT_ACTION_OPTIONS = Object.keys(
  ENUM_LABEL.AuditAction,
) as AuditAction[];

interface BrowseFilters {
  userId?: string;
  entityType?: string;
  entityId?: string;
  action?: string;
  from?: string;
  to?: string;
  customerNumber?: string;
}

/** A row names this many of the fields it changed; the entry itself lists them all. */
const FIELDS_IN_A_ROW = 3;

/** «الاسم القانوني، البريد الإلكتروني و2 غيرها». A field with no word yet is counted, never printed. */
function ChangedFields({ fields }: { fields: string[] }) {
  const { t, language } = useLanguage();
  const words = [
    ...new Set(
      fields
        .map(auditFieldWord)
        .filter((key): key is TranslationKey => key !== null)
        .map((key) => t(key)),
    ),
  ];
  const unworded = fields.filter((f) => auditFieldWord(f) === null).length;
  const shown = words.slice(0, FIELDS_IN_A_ROW);
  const more = words.length - shown.length + unworded;
  if (shown.length === 0) return more > 0 ? <>{t('m11aOtherField')}</> : null;
  return (
    <>
      {formatList(shown, language)}
      {more > 0 ? ` ${t('m11aMoreFields', { العدد: more })}` : ''}
    </>
  );
}

/**
 * A `<DateInput>` gives `YYYY-MM-DD`; the API wants an instant.
 *
 * The END of the day matters and is easy to get wrong. A compliance officer asking for "March" types
 * 1 March to 31 March and means the whole of the 31st — but `2026-03-31` as an instant is midnight at the
 * START of it, which silently drops the last day of every range anybody enters. That is a wrong answer
 * that looks like a complete one, so `to` is stretched to the final millisecond and `from` is not.
 */
function startOfDayIso(day: string): string {
  return new Date(`${day}T00:00:00.000Z`).toISOString();
}

function endOfDayIso(day: string): string {
  return new Date(`${day}T23:59:59.999Z`).toISOString();
}

/*
 * THE THREE LOOKUPS THIS SCREEN IS, AS A CLOSED SET — owner decision 195 ruling 2, «الصفحة الطويلة
 * تتحول تابات», applied to her note: «شكله بخزي و مش مرتب و ابدا أبدا مش مقبول».
 *
 * ⚠️ MEASURED FIRST: this was three stacked `<section>`s, each with its own `<h2>`, its own BARE
 * `<form>` of hand-drawn `<label>`s and its own table — three scrolls of page for three questions a
 * reader asks one at a time. ⛔ And they are not three screens: all three read the same record from
 * the same two permissions, so splitting them would be three nav destinations and three gating
 * decisions for one subject.
 *
 * ⚠️ A UNION RATHER THAN A STRING, so the label map below is a TOTAL `Record` over it: a fourth
 * lookup cannot arrive without somebody deciding its word.
 */
type AuditTab = 'browse' | 'workflow' | 'document';

/*
 * ⛔ NO NEW ARABIC. All three of these shipped as the `<h2>` of the section each tab replaces — the
 * words are already hers and the only thing that changed is where they are drawn.
 */
const AUDIT_TAB_LABEL: Record<
  AuditTab,
  'atAuditLogHeading' | 'atWorkflowHistoryHeading' | 'atDocumentHistoryHeading'
> = {
  browse: 'atAuditLogHeading',
  workflow: 'atWorkflowHistoryHeading',
  document: 'atDocumentHistoryHeading',
};

function messageFor(
  err: unknown,
  noPermission: string,
  fallback: string,
  /*
   * ⚠️ `t` IS A PARAMETER because this helper is module-level and `useLanguage` is a hook. Threading
   * it in is what lets a plain function answer in her words; the alternative — moving the helper
   * inside a component — would put it out of reach of the three callers that are not in one.
   */
  t: Parameters<typeof refusalSentence>[1],
): string {
  return isPermissionRefused(err)
    ? noPermission
    : /*
       * OWNER DECISION 172. `fallback` is a RESOLVED STRING rather than a key, so this cannot go
       * through `actionErrorText`, which takes a `TranslationKey`. ⟶ `refusalSentence` directly with
       * the caller's own sentence as the last resort, which is the identical ordering.
       */
      (refusalSentence(err, t) ?? fallback);
}

/**
 * «This record came from the link you opened» — and a way out of it.
 *
 * ## 🔴 WHAT THIS REPLACES, AND WHY IT IS NOT A READ-ONLY BOX
 *
 * The identifier box on this screen is the owner's «ولسا بده معرفات», and it is gone. The one job
 * it was still doing is the arriving link: sixteen screens open `/audit-trail` with
 * `?entityType=&entityId=`, and that id is already correct — there is nothing to choose.
 *
 * ⛔ SO THE ID IS HELD IN STATE AND NOT PRINTED. A disabled input showing a uuid is the same
 * defect wearing the word «read-only»: the reader arrived FROM the record, so they know which one
 * it is, and a uuid shown to prove it teaches nobody anything. What they need is the two facts
 * this says — that a record is selected, and how to select a different one.
 *
 * ⚠️ AND THE CLEAR CONTROL IS WHAT MAKES THE SCREEN USABLE AFTER ARRIVING. Without it a reader who
 * followed a link could never widen the search again without editing the URL, which is the dead
 * end `check:load-error-way-forward` holds every refusal to.
 */
function RecordFromLinkNotice({
  show,
  onClear,
}: {
  show: boolean;
  onClear: () => void;
}) {
  const { t } = useLanguage();
  if (!show) return null;
  return (
    <div data-audit-record-from-link="">
      <p style={quietLineStyle}>{t('atRecordFromLink')}</p>
      <Button type="button" variant="ghost" onClick={onClear}>
        {t('atRecordFromLinkClear')}
      </Button>
    </div>
  );
}

function AuditLogTable({
  rows,
  onDocumentHistory,
  onOpen,
}: {
  rows: AuditLogEntry[];
  /** Given only to a reader who may open an entry of the log. */
  onOpen?: (entryId: string) => void;
  /** Given only to a reader who may open a document's history. */
  onDocumentHistory?: (documentId: string) => void;
}) {
  const { t, language } = useLanguage();
  return (
    <Card padded={false}>
      <Table data-pipeline-table="audit-log">
        <thead>
          <tr>
            <Th>{t('atColOccurred')}</Th>
            <Th>{t('atColAction')}</Th>
            <Th>{t('atColEntity')}</Th>
            <Th>{t('m11aColChanged')}</Th>
            <Th>{t('atColUser')}</Th>
            <Th>{t('atColSensitive')}</Th>
            {onOpen ? <Th>{t('m11aDetails')}</Th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <Tr>
              <Td colSpan={onOpen ? 7 : 6}>{t('atNone')}</Td>
            </Tr>
          ) : (
            rows.map((r) => (
              <Tr key={r.id}>
                <Td data-cell-label={t('atColOccurred')}>
                  {/*
                    🔴 CLOSURE B ITEM 35 — THE READER'S OWN TIME, NOT UTC.

                    This was `occurredAt.replace('T', ' ').slice(0, 19)`: a slice of the ISO
                    string, which is UTC. ⟶ So every row of the audit trail showed an Amman reader
                    an instant three hours earlier than the one they witnessed — and on the one
                    screen whose whole subject is «what happened and when», which is the worst
                    place for it. ⚠️ An act at 01:00 Amman also showed the PREVIOUS DAY.

                    ⛔ `formatDateTime`, which is decision 156 ruling 1's own instruction and is
                    what every other screen in this product already uses. A slice is never a date.
                  */}
                  {formatDateTime(r.occurredAt, language)}
                </Td>
                <Td data-cell-label={t('atColAction')}>
                  {t(ENUM_LABEL.AuditAction[r.action])}
                </Td>
                {/*
                 * OWNER DECISION 49 — THE TYPE IN ARABIC PLUS THE NUMBER, NEVER A NAME.
                 *
                 * `AuditLogEntry.entityType` is a bare `String` with no enum: an OPEN set that
                 * grows with the system. MEASURED — dev holds 32 distinct values and db-test 139,
                 * because this log records every model the product touches, not just the
                 * eighteen that have a workflow. So a NAME here would silently stop appearing
                 * each time a module is added, and the owner's ruling is that an honest number
                 * beats a name that quietly goes missing: the unknown is DECLARED.
                 *
                 * WHERE THE TYPE IS ONE OF THE EIGHTEEN, ITS OWN WORD IS USED — decision 41's
                 * labels — so the reader sees the same word here as in the filter dropdown above
                 * and at the top of the screen they came from. Measured coverage: 11 of dev's 32
                 * distinct types, which is 89.6% of its ROWS; on db-test it is 17 of 139 and only
                 * 14.1% of rows. Both figures are reported to the owner, because which of them
                 * describes a real office changes how often the fallback is seen.
                 *
                 * THE FALLBACK IS VISIBLY A FALLBACK and is not dressed up as a name: the stored
                 * type is rendered as machine text, in a monospace face and under its own label,
                 * so a reader can tell "this is the identifier our system stores" from "this is
                 * what the thing is called".
                 *
                 * THE ID STAYS IN FULL rather than being sliced: it is the only way a reader can
                 * look the record up, and the budget keeps counting it — which the ruling
                 * accepts. What changed is that the reader now knows WHAT KIND of record it is.
                 */}
                {/*
                 * 🔴 AND IT IS A LINK WHERE THE RECORD CAN BE OPENED — OWNER DECISION 146 §8.7,
                 * built in message 67 §2.6: «المعرّفُ في سجلِّ التدقيق يصير رابطاً حيث للنوعِ
                 * شاشة، ويبقى نصّاً آلياً معلَناً حيث لا شاشة».
                 *
                 * The second half was already true (the monospace fallback below). This is the
                 * first, and `workflowEntityRecordHref` returns `null` for the nine types whose
                 * record cannot be opened — eight with no detail screen at all, and `RFQInsurer`,
                 * whose stored id is a SUBMISSION's where `/rfqs/[id]` wants an RFQ's.
                 *
                 * ⛔ THE TEXT IS IDENTICAL EITHER WAY. The reader is not told which of two
                 * shapes the cell took: the sentence is `atEntityRef` in both branches, so a type
                 * that gains a screen tomorrow changes whether the words are pressable and not
                 * what they say. Message 66 §71's own rule, one screen over — «the reader is not
                 * told which of two shapes the press takes, because that is the screen's problem
                 * and not theirs».
                 */}
                <Td data-cell-label={t('atColEntity')}>
                  {/*
                    🔴 CLOSURE B ITEM 35 (decision 191) — `User · uuid` HAS A WORD NOW.
                    `auditEntityLabel` is consulted AFTER the workflow map and never instead of it,
                    so a type that gains a workflow screen cannot acquire a second word. ⛔ And the
                    declared monospace fallback STAYS for everything else: decision 49 ruled that an
                    open set keeps «an honest number» rather than a name that quietly goes missing.
                    ⛔ The seven SEARCH types are deliberately NOT worded — their `entityId` is the
                    ACTOR, so a word in this record-reference cell would assert that the uuid
                    identifies the thing named beside it. See the map's own header.
                  */}
                  {auditTypeWordKey(r.entityType) !== null ? (
                    (() => {
                      /* ⚠️ ONE RESOLUTION, SHARED WITH THE FILTER ABOVE. The chain used to be
                         written out here, and on 14 December the browse filter needed the same
                         answer — two copies of a precedence rule disagree the day a type joins one
                         map. `auditTypeWordKey` is that rule, with the same order. */
                      const key = auditTypeWordKey(r.entityType)!;
                      /*
                       * 🔴 WALK FINDING A15 — «رقم <uuid>» AND «رقم list» ARE GONE.
                       *
                       * `atEntityRef` is «{type} رقم {ref}», and `ref` was the row's raw
                       * `entityId`. Two shapes reached a reader through it and neither is a
                       * reference anybody can use:
                       *
                       *   · a bare uuid on a row the reader cannot open — this screen's own
                       *     comment three lines down already says a link cannot be built for
                       *     most types, so the number named a record and led nowhere;
                       *   · the literal string `list`, which three services write as the
                       *     `entityId` of a WHOLE-LIST read (`incident`, `transaction-
                       *     monitoring`, `dsr`), rendering as «سجل الحادث رقم list».
                       *
                       * ⟶ The reference is printed ONLY where it is a LINK — there the number
                       *   is what the reader is about to follow. Everywhere else the TYPE WORD
                       *   stands alone, which is the whole of what that cell can honestly say.
                       *
                       * ⛔ AND NO WORD WAS WRITTEN FOR THE LIST CASE. «the whole list» has no
                       * shipped Arabic and a name is not the engineer's to invent (decision 180
                       * ruling 1); the type word alone is true of a list read and of a record
                       * read, and the row's ACTION column already says which happened.
                       */
                      const typeWord = t(key);
                      /* ⚠️ Only a WORKFLOW type can be linked: `workflowEntityRecordHref`
                         answers for those eighteen and the new words name screens whose route
                         does not take this id. A link built from them would be message 66 §31's
                         dead link again, which reads as a MISSING RECORD. */
                      const href =
                        isWorkflowEntityType(r.entityType) &&
                        r.entityId !== 'list'
                          ? workflowEntityRecordHref(r.entityType, r.entityId)
                          : null;
                      /* ⚠️ THE LABEL IS DECIDED BY THE LINK, which is why it is computed after
                         it: the reference number is worth printing exactly where the reader is
                         about to follow it. */
                      const label =
                        href === null
                          ? typeWord
                          : t('atEntityRef', {
                              type: typeWord,
                              // A customer has a number people read (owner decision 240).
                              ref:
                                r.entityType === 'Customer' && r.customer
                                  ? ltrIsolate(
                                      String(r.customer.customerNumber),
                                    )
                                  : r.entityId,
                            });
                      return href === null ? (
                        label
                      ) : (
                        <Link href={href} data-audit-record-link={r.entityId}>
                          {label}
                        </Link>
                      );
                    })()
                  ) : (
                    <span
                      title={t('atEntityTypeUnlabelled')}
                      style={{
                        fontFamily: 'var(--font-mono, monospace)',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      {r.entityType} · {r.entityId}
                    </span>
                  )}
                  {/* Decision 232 ruling 2 with decision 41: the external auditor has no search over
                      the office's documents, so the history is opened from the entry itself and
                      nobody copies an identifier. */}
                  {r.entityType === 'Document' && onDocumentHistory ? (
                    <>
                      {' '}
                      <Button
                        size="sm"
                        data-document-history={r.entityId}
                        onClick={() => onDocumentHistory(r.entityId)}
                      >
                        {t('atDocumentHistoryHeading')}
                      </Button>
                    </>
                  ) : null}
                  {/* Owner decision 240: whose record it is, by the number that stays and the name
                      the live file holds today. */}
                  {r.customer ? (
                    <div style={customerUnderStyle}>
                      <CustomerLine
                        number={r.customer.customerNumber}
                        name={r.customer.name}
                      />
                    </div>
                  ) : null}
                </Td>
                <Td data-cell-label={t('m11aColChanged')} data-audit-changed="">
                  <ChangedFields fields={r.changedFields} />
                </Td>
                <Td
                  data-audit-actor={r.userId}
                  data-cell-label={t('atColUser')}
                >
                  {/*
                    The name, falling back to the id.

                    This column is headed "User" and rendered a raw uuid — unreadable by the person the
                    audit trail exists for, who is being asked to review who did what. The name is
                    resolved per page by the API.

                    ~~The fallback is defence, not a state reachable today~~ — THE FALLBACK IS GONE, and
                    the FK argument in it was only half the story. `userId` is NOT NULL with ON DELETE
                    RESTRICT, so an actor cannot be deleted out from under their rows — true, and it was
                    never the way `actorName` could be null. TWO of the three api paths that build this
                    view (`documentHistory`, `workflowHistory`) passed NO name map at all, so every row
                    they produced had a null name. This comment could say "unreachable" truthfully only
                    because the BROWSE path — the one this table uses — happened to resolve them.

                    All three paths now resolve through one `actorNames()` helper, so the null is
                    structurally impossible rather than accidentally absent, and a `?? id` branch here
                    would be dead code that displays a uuid. See
                    `scripts/measurements/rendered-identifiers.py` on that class.
                  */}
                  <bdi>{r.actorName}</bdi>
                </Td>
                <Td data-cell-label={t('atColSensitive')}>
                  {r.isSensitiveDataAccess ? t('commonYes') : ''}
                </Td>
                {onOpen ? (
                  <Td>
                    <Button
                      size="sm"
                      data-audit-open={r.id}
                      onClick={() => onOpen(r.id)}
                    >
                      {t('m11aDetails')}
                    </Button>
                  </Td>
                ) : null}
              </Tr>
            ))
          )}
        </tbody>
      </Table>
    </Card>
  );
}

/**
 * OWNER DECISION 41 — the two fields on this screen that a person could not fill.
 *
 * `wfEntityId` and `documentId` were both `required`, so the workflow-history and document-history
 * sections could not be used at all without pasting a uuid from somewhere else. They are no longer
 * required, and the normal way they get filled is NAVIGATION: every screen whose rows are one of the
 * eighteen workflow entities links here with `?entityType=&entityId=`, so the field arrives filled by
 * WHERE THE READER CAME FROM. Typing one by hand still works and is now optional.
 *
 * ## Why lazy `useState` and not an effect
 *
 * The URL is read ONCE, as each field's initial value, so the reader can then edit it. An effect that
 * copied the params into state would be setState-inside-an-effect — which `npm run lint` refuses here
 * and which `EntitySearch` already records paying for twice — and would also fight the reader by
 * resetting what they typed.
 *
 * `useSearchParams` forces this component to sit inside a `Suspense` boundary, which is why the default
 * export below is a wrapper. The same shape `/opportunities` and `/rfqs/new` already use.
 */
/**
 * 🔴 WHICH OF THE EIGHTEEN WORKFLOW TYPES A READER CAN CHOOSE BY NAME — owner decision 197
 * (message 71 item 6).
 *
 * THREE, measured, and the number is a DATA fact rather than a permission one. A picker needs two
 * things: a search route, and a human-readable column to search over. Of the eighteen workflow
 * entity types:
 *
 *   - `Policy`, `Claim` and `Customer` have both. Their routes are reachable by this section's own
 *     permission since `POLICY_SEARCH_CODES` and `CLAIM_SEARCH_CODES` gained
 *     `workflow-history.read` (decision 170 ruling 1), and `GET /customers/search` already was.
 *   - `Lead` has a name and NO search route, so a picker would need a route with its own codes.
 *   - The other FOURTEEN carry no human-readable column at all — an `Endorsement`, a
 *     `DisposalBatch`, an `RFQInsurer`, an `InsuranceProgram` have no name, no number and no title
 *     — so a chooser over them would search nothing. Those keep the typed field and its hint.
 *
 * ⛔ A PARTIAL `Record`, deliberately: a total one would demand a kind for all eighteen and the
 * honest answer for fifteen of them is that there is none.
 */
type WorkflowPickerKind = Extract<EntityKind, 'policy' | 'claim' | 'customer'>;

const WORKFLOW_PICKER_KIND: Partial<
  Record<WorkflowEntityType, WorkflowPickerKind>
> = {
  Policy: 'policy',
  Claim: 'claim',
  Customer: 'customer',
};

/**
 * Each picker's own accessible name. ⛔ No Arabic written: all three are keys the product already
 * renders for the same picker on another screen.
 */
/*
 * ⚠️ KEYED ON THE SAME NARROW TYPE AS THE MAP ABOVE, which is what makes the two agree by
 * construction: adding a fourth kind to one is a COMPILE error until the other has it too.
 * `Extract` rather than a hand-written union, so a kind that leaves `EntityKind` is also an error
 * here rather than a stale key.
 */
const WORKFLOW_PICKER_LABEL: Record<WorkflowPickerKind, TranslationKey> = {
  policy: 'entitySearchPolicyLabel',
  claim: 'entitySearchClaimLabel',
  customer: 'customerPickerSearchLabel',
};

function AuditTrailScreen() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const searchParams = useSearchParams();

  const [browseUserId, setBrowseUserId] = useState('');
  const [browseEntityType, setBrowseEntityType] = useState(
    () => searchParams.get('entityType') ?? '',
  );
  const [browseEntityId, setBrowseEntityId] = useState(
    () => searchParams.get('entityId') ?? '',
  );
  /*
   * 🔴 WHETHER THE IDENTIFIER THIS SCREEN HOLDS CAME FROM THE LINK, read ONCE at mount.
   *
   * The identifier box is gone (the owner's «ولسا بده معرفات»), and the one thing it was still
   * carrying is an id that ARRIVES: sixteen screens link here with `?entityType=&entityId=`. ⟶ So
   * an arriving id is kept and ANNOUNCED instead of being shown in a box.
   *
   * ⚠️ READ AT MOUNT AND NEVER RE-READ, which is the same call `?pane=` records on
   * `/customers/[id]`: it is the INITIAL value, not a controlled URL. Once the reader picks a
   * different record the query string is stale by definition, and re-reading it would put the
   * link's record back under the chooser's own answer.
   */
  const [browseIdFromLink] = useState(
    () => searchParams.get('entityId') !== null,
  );
  /**
   * The types this office's log actually holds, worded.
   *
   * ⚠️ `null` while the read is in flight, which is NOT the same as an empty list and is why this
   * is not `[]`: a `Select` with one «كل الأنواع» option reads as «this office has no records»
   * where what is true is «the list has not arrived». The four states are the loader's own.
   */
  const [browseTypes, setBrowseTypes] = useState<string[] | null>(null);
  // IMPROVEMENTS § 1.52 — the API has accepted these three all along and no control offered them, so
  // "every DELETE last March" meant asking a developer to build a URL.
  const [browseAction, setBrowseAction] = useState('');
  const [browseFrom, setBrowseFrom] = useState('');
  const [browseToDate, setBrowseToDate] = useState('');
  const [browseCustomerNumber, setBrowseCustomerNumber] = useState('');
  const [browseNumberError, setBrowseNumberError] = useState<string>();
  /** Who the searched number belongs to: `null` nobody, `undefined` no number was searched. */
  const [browseCustomer, setBrowseCustomer] = useState<AuditCustomer | null>();
  const [openEntryId, setOpenEntryId] = useState<string | null>(null);
  const [browseRows, setBrowseRows] = useState<AuditLogEntry[] | null>(null);
  // The filters that produced the rows currently on screen — NOT the live
  // input values. Paging has to re-send the query that produced the set being
  // paged, or typing a new filter and then clicking Next would ask for page 2
  // of a search that was never run.
  const [browseApplied, setBrowseApplied] = useState<BrowseFilters>({});
  const [browsePage, setBrowsePage] = useState(0);
  const [browseTotal, setBrowseTotal] = useState(0);
  const [browsePageSize, setBrowsePageSize] = useState(0);
  const [browseError, setBrowseError] = useState<string | null>(null);
  const [browseBusy, setBrowseBusy] = useState(false);

  const [wfEntityType, setWfEntityType] = useState(
    () => searchParams.get('entityType') ?? '',
  );
  /*
   * ⚠️ DERIVED, never stored in state. The picker's kind is a function of the chosen type, and a
   * second piece of state holding it could disagree with the `<select>` the reader is looking at.
   */
  const [wfEntityId, setWfEntityId] = useState(
    () => searchParams.get('entityId') ?? '',
  );
  /** Read once at mount, for the reason `browseIdFromLink` above gives in full. */
  const [wfIdFromLink] = useState(() => searchParams.get('entityId') !== null);
  const [wfRows, setWfRows] = useState<AuditLogEntry[] | null>(null);
  const [wfError, setWfError] = useState<string | null>(null);
  const [wfBusy, setWfBusy] = useState(false);
  /*
   * Which picker this type can be chosen by, or `undefined` for the fifteen that have no
   * human-readable column to search over. ⚠️ DERIVED rather than stored: a second piece of state
   * could disagree with the `<select>` the reader is looking at.
   */
  const workflowPickerKind = isWorkflowEntityType(wfEntityType)
    ? WORKFLOW_PICKER_KIND[wfEntityType]
    : undefined;

  const [documentId, setDocumentId] = useState(
    () => searchParams.get('documentId') ?? '',
  );
  const [docHistory, setDocHistory] = useState<DocumentHistory | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [docBusy, setDocBusy] = useState(false);

  /*
   * 🔴 THE ARRIVING LINK DECIDES THE TAB, AND MY FIRST VERSION OF THIS GOT IT WRONG.
   *
   * It defaulted to browse on the reasoning that `?entityType=&entityId=` is the browse filter.
   * Measured, those two params fill BOTH lookups — `browseEntityType`/`browseEntityId` AND
   * `wfEntityType`/`wfEntityId` read the same `searchParams` — so «which one did the link mean» is
   * a real question and not a formality. ⟶ Sixteen screens link here from a row carrying a
   * workflow state, and what that link PROMISES is this record's history, which is exactly what
   * the workflow lookup answers. Browse would hand the reader the whole office's log pre-filtered,
   * which is a different question.
   *
   * ⚠️ AND `documentId` HAS NO INBOUND LINK YET — `Document` is not one of the eighteen workflow
   * types — so it is read last rather than first: a URL carrying both is a workflow link, and this
   * order says so.
   *
   * ⛔ AND THERE IS NO `?tab=`. It would be a second thing in the query string deciding what the
   * first one does, and it is unnecessary: the params already name the lookup they belong to.
   */
  const [tab, setTab] = useState<AuditTab>(() => {
    if (searchParams.get('entityType') || searchParams.get('entityId')) {
      return 'workflow';
    }
    if (searchParams.get('documentId')) return 'document';
    return 'browse';
  });

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  /*
   * The browse filter's vocabulary, read once.
   *
   * ⛔ SWALLOWED ON FAILURE, and that is the right direction here for the reason `RecordChooser`
   * records about its own read: this is an AID to filtering a log that still browses without it.
   * An error banner over a filter row would report a broken screen when what failed is a list of
   * words — and the list is also the ONLY way to pick a type now, so the empty-list case is
   * handled below by keeping whatever the link supplied rather than by refusing the screen.
   */
  useEffect(() => {
    if (!user || !hasPermission(user, 'audit-log.read')) return;
    let cancelled = false;
    listAuditEntityTypes()
      .then((types) => {
        /*
         * ⚠️ `Array.isArray` AND NOT A BARE ASSIGNMENT. `new Set(someObject)` THROWS, so a reply
         * that is not a list would take the whole screen down through the error boundary — and
         * this is an AID to filtering a log that browses fine without it. Found while re-pointing
         * `message-72-items.spec.ts`, where a `**`-globbed route answered this read with a PAGED
         * ENVELOPE; the fixture is fixed there, and a screen that dies on a shape it did not
         * expect is a second defect.
         */
        if (!cancelled) setBrowseTypes(Array.isArray(types) ? types : []);
      })
      .catch(() => {
        if (!cancelled) setBrowseTypes([]);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  /*
   * The options, worded, in the reader's own collation.
   *
   * ⚠️ THE ARRIVING TYPE IS UNIONED IN. A link can name a type whose rows this reader's log no
   * longer holds, or arrive before the list does — and a `Select` whose `value` matches no option
   * renders as if nothing were chosen, which would silently drop the filter the link asked for.
   *
   * ⚠️ AND THE SORT IS ON THE WORD, NOT THE TOKEN. Sorting by `entityType` would order an Arabic
   * list by its English keys, so «وثيقة التأمين» would sit under P. `localeCompare` with the
   * reader's own language is what puts the list in the order they read.
   */
  const browseTypeOptions = (() => {
    const types = new Set(browseTypes ?? []);
    if (browseEntityType) types.add(browseEntityType);
    const locale = language === 'AR' ? 'ar' : 'en';
    return [...types]
      .map((type) => ({ type, label: auditTypeWord(type, t) }))
      .sort((a, b) => a.label.localeCompare(b.label, locale));
  })();

  async function runBrowse(ev: React.FormEvent) {
    ev.preventDefault();
    const customerNumber = withWesternDigits(browseCustomerNumber.trim());
    const isNumber = /^[1-9]\d{0,8}$/.test(customerNumber);
    setBrowseNumberError(
      customerNumber === '' || isNumber
        ? undefined
        : t('m11aCustomerNumberInvalid'),
    );
    if (customerNumber !== '' && !isNumber) return;
    const filters: BrowseFilters = {
      customerNumber: customerNumber || undefined,
      userId: browseUserId || undefined,
      entityType: browseEntityType || undefined,
      entityId: browseEntityId || undefined,
      action: browseAction || undefined,
      from: browseFrom ? startOfDayIso(browseFrom) : undefined,
      // `to` DOES DOUBLE DUTY, and the two uses are compatible rather than in conflict.
      //
      // Its original job is the pagination pin: this is the one list whose own reads APPEND to the table
      // they read — each browse records a PDPL access row, which sorts to the top and shifts every later
      // page down by one. Without a pin, clicking Next shows a row the previous page already showed and
      // hides one entirely.
      //
      // A user-supplied upper bound serves that purpose at least as well, because a date in the past
      // cannot admit new rows at all. So an explicit `to` REPLACES the pin, and the pin remains the
      // default when the field is blank. An audit browse reading "as at the moment you searched" is also
      // the more honest thing for it to mean.
      to: browseToDate ? endOfDayIso(browseToDate) : new Date().toISOString(),
    };
    setBrowseApplied(filters);
    await browseTo(0, filters);
  }

  // The audit log is the fastest-growing table here, so it is read a page at a
  // time. A new search restarts at page 0 through the submit above; paging
  // re-sends the filters that produced the set, never the live inputs.
  async function browseTo(
    nextPage: number,
    filters: BrowseFilters = browseApplied,
  ) {
    setBrowseBusy(true);
    setBrowseError(null);
    try {
      const result = await browseAuditTrail({
        ...filters,
        ...(nextPage ? { page: nextPage } : {}),
      });
      setBrowseRows(result.items);
      setBrowseTotal(result.total);
      setBrowsePageSize(result.pageSize);
      setBrowsePage(result.page);
      setBrowseCustomer(result.customer);
    } catch (err) {
      setBrowseRows(null);
      setBrowseError(
        messageFor(
          err,
          permissionRefusal(t, 'atAuditLogRefusalAct', 'audit-log.read'),
          t('atLogLoadError'),
          t,
        ),
      );
    } finally {
      setBrowseBusy(false);
    }
  }

  async function runWorkflowHistory(ev: React.FormEvent) {
    ev.preventDefault();
    setWfBusy(true);
    setWfError(null);
    try {
      setWfRows(await getWorkflowHistory(wfEntityType, wfEntityId));
    } catch (err) {
      setWfRows(null);
      setWfError(
        messageFor(
          err,
          permissionRefusal(t, 'atWorkflowRefusalAct', 'workflow-history.read'),
          t('atWorkflowLoadError'),
          t,
        ),
      );
    } finally {
      setWfBusy(false);
    }
  }

  function openDocumentHistory(id: string) {
    setDocumentId(id);
    setTab('document');
    void runDocumentHistory(id);
  }

  async function runDocumentHistory(id: string) {
    setDocBusy(true);
    setDocError(null);
    try {
      setDocHistory(await getDocumentHistory(id));
    } catch (err) {
      setDocHistory(null);
      setDocError(
        messageFor(
          err,
          permissionRefusal(t, 'atDocumentRefusalAct', 'document-history.read'),
          t('atDocumentLoadError'),
          t,
        ),
      );
    } finally {
      setDocBusy(false);
    }
  }

  if (isLoading || !user) return null;

  const canSearchDocuments = hasPermission(user, 'document.read');
  const canReadDocumentHistory = hasPermission(user, 'document-history.read');
  // The other two tabs have codes of their own; an entry of the log is opened with the log's.
  const openEntry = hasPermission(user, 'audit-log.read')
    ? setOpenEntryId
    : undefined;

  return (
    <main style={pageStackStyle}>
      {/*
       * `SettingsPage` — AND IT IS NOT THE TEMPLATE §5's TABLE PUTS THIS ROUTE ON, which is a
       * measurement rather than a liberty.
       *
       * My transcription of her table filed `/audit-trail` with the lists, and the list template
       * is a page header plus the staged-list primitive — measured, a row of that primitive
       * REQUIRES a name, a stage and a days-in-stage figure, and an audit entry has none of the
       * three. A stage and a day-count on an immutable event that already happened would be the
       * restructure asserting facts the data does not carry, which is the defect §5 keeps finding
       * rather than one to add. ⟶ This screen is three LOOKUPS, and `SettingsPage` is the
       * template whose shape that is: a page header, a tab strip and one panel. Its own docblock
       * anticipates exactly this case — *«`count` is `null` where the tab holds a FORM rather
       * than a collection»*.
       *
       * ⚠️ AND THE TWO TEMPLATE NAMES ABOVE ARE WRITTEN IN WORDS ON PURPOSE. `template-adoption.py`
       * decides which template a screen wears by searching its SOURCE for the four names, so a
       * comment naming the one that does NOT fit makes the gate report that it does — which is
       * exactly what happened on the first version of this comment, and it read «yes» against the
       * wrong template. The same comment-quotes-the-pattern class `check:raw-controls` has caught
       * in this repository five times.
       *
       * ⚠️ AND THE COUNTS ARE `null` FOR THAT REASON. A count beside a tab means «this many
       * things are waiting», and none of these three is a list of waiting things. A `0` would
       * read as «nothing ever happened», which is the exact misreading this screen's own
       * entity-type comment records paying for once already.
       */}
      <SettingsPage
        title={t('atHeading')}
        description={t('atIntro')}
        tabs={(['browse', 'workflow', 'document'] as const).map((key) => ({
          key,
          label: t(AUDIT_TAB_LABEL[key]),
          count: null,
        }))}
        activeTab={tab}
        onSelectTab={(key) => setTab(key as AuditTab)}
        tabStripLabel={t('atHeading')}
        data-audit-tabs
      >
        {tab === 'browse' ? (
          <Card>
            <Form
              labels={{
                userId: t('atActorLabel'),
                entityType: t('atEntityTypeLabel'),
                entityId: t('atEntityIdLabel'),
                customerNumber: t('m11aCustomerNumberFilter'),
                action: t('atActionLabel'),
                from: t('atFromLabel'),
                to: t('atToLabel'),
              }}
              onValidSubmit={runBrowse}
            >
              {/*
               * ⚠️ `FilterBar` AND NOT THE WRAPPING FLEX ROW THAT WAS HERE. `formStyle` was
               * `display: flex; flex-wrap: wrap`, and that cannot hold a level: each child sized
               * itself, so a two-line label made its neighbour ride high and wrapping broke the row
               * into ragged lines. That is «مش مرتب» exactly, and `FilterBar`'s own header records
               * that a grid with `align-items: end` is the only shape that fixes it.
               */}
              <FilterBar
                columns="repeat(3, minmax(0, 1fr))"
                actions={
                  <Button type="submit" variant="primary" loading={browseBusy}>
                    {t('atBrowseButton')}
                  </Button>
                }
                data-audit-filters
              >
                {/*
                "What did this person do" is the question an audit trail is read for, and there was
                no control for it — while the API has accepted a `userId` filter all along. Nobody
                knows a uuid, so the filter existed and was unusable.
              */}
                <Field
                  label={t('m11aCustomerNumberFilter')}
                  name="customerNumber"
                  error={browseNumberError}
                >
                  {(fieldProps) => (
                    <TextInput
                      {...fieldProps}
                      name="customerNumber"
                      inputMode="numeric"
                      placeholder={t('m11aCustomerNumberHint')}
                      value={browseCustomerNumber}
                      onChange={(e) => {
                        setBrowseCustomerNumber(e.target.value);
                        setBrowseNumberError(undefined);
                      }}
                    />
                  )}
                </Field>

                <EntitySearch
                  kind="auditActor"
                  name="userId"
                  value={browseUserId}
                  onChange={setBrowseUserId}
                  label={t('atActorLabel')}
                />

                {/*
                🔴 §3 FINDING 9 — «ولسا في حقول بتطلب معرفات للكيانات», AND THIS IS THE ONE OF THE
                THREE THAT CAN BE HELPED WITHOUT A ROUTE OR A PERMISSION.
                ⚠️ MEASURED FIRST, AND THE MEASUREMENT IS WHY THE OTHER TWO ARE LEFT: of the two
                roles that can read this screen, NEITHER holds `policy.read`, `claim.read` or
                `claim.all-owners.read` — so a Policy or Claim picker would be a control whose every
                search 403s, which is decision 170's empty-beneath-its-own-gate defect, and ⛔
                granting a code to make a field work is forbidden (131). `picker-search.config.ts`
                says so itself: «the audit trail's three are each a different kind of gap that must
                not be closed».
                ⟶ A `<datalist>`, NOT a `<select>`. `AuditLogEntry.entityType` is a bare `String`
                with no enum — an OPEN set, as this screen's own comment records — so a closed list
                would HIDE every type the eighteen do not cover and make the field narrower than the
                data. A datalist suggests the eighteen worded workflow types and still accepts
                anything typed, which is the only shape that is both helpful and honest.
                ⛔ No new Arabic: every word comes from `WORKFLOW_ENTITY_LABEL`, which this screen
                already renders in its Entity column.
              */}
                <Field label={t('atEntityTypeLabel')} name="entityType">
                  {(fieldProps) => (
                    <Select
                      {...fieldProps}
                      name="entityType"
                      value={browseEntityType}
                      onChange={(e) => setBrowseEntityType(e.target.value)}
                      data-audit-entity-type=""
                    >
                      <option value="">{t('atEntityTypeAny')}</option>
                      {browseTypeOptions.map((option) => (
                        <option key={option.type} value={option.type}>
                          {option.label}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>

                {/*
                🔴 THE TWO-STEP CHOOSER — OWNER DECISION 199 RULING 2, ITEM 12: «Finish it for all
                18 types with the two-step chooser (parent by name, then child from the parent's
                list described by type · date · state).»

                🔴 AND THE IDENTIFIER BOX IS GONE — CORRECTED 14 DECEMBER, AND THE COMMENT THAT
                WAS HERE IS WHY. It read «IT SITS ABOVE THE IDENTIFIER BOX AND FILLS IT rather than
                replacing it … a reader with the id types it». Both halves were true of message 71,
                where the chooser covered three of the eighteen types and the box was the only way
                to reach the other fifteen. ⟶ Message 72 built `GET /audit-trail/record-choices`
                for ALL EIGHTEEN, so the box stopped being a way through and stayed as the thing
                the owner's walk objects to by name: «ولسا بده معرفات».

                ⚠️ AND THE ARRIVING LINK STILL WORKS, which is the half the box was really holding.
                Sixteen screens link here with `?entityType=&entityId=`, and that id is already
                correct — so it is kept in state and ANNOUNCED («this record came from the link you
                opened») with a control that clears it and hands the reader the chooser. ⛔ The uuid
                itself is not printed: a reader who arrived from the record knows which record it
                is, and showing them a uuid to prove it is the defect wearing a label.
              */}
                <RecordFromLinkNotice
                  show={browseEntityId !== '' && browseIdFromLink}
                  onClear={() => setBrowseEntityId('')}
                />

                <RecordChooser
                  entityType={browseEntityType}
                  value={browseEntityId}
                  onChange={setBrowseEntityId}
                />

                {/*
                IMPROVEMENTS § 1.52 — the three filters the API accepted with nothing to drive them.
                A SELECT rather than a text box, because `action` is validated against a closed
                vocabulary server-side: typing it would make a 400 the normal way to discover the
                spelling. The options are built from `ENUM_LABEL.AuditAction`, a total map over the
                union, so a new action appears here without an edit.
              */}
                <Field label={t('atActionLabel')} name="action">
                  {(fieldProps) => (
                    <Select
                      {...fieldProps}
                      name="action"
                      value={browseAction}
                      onChange={(e) => setBrowseAction(e.target.value)}
                    >
                      <option value="">{t('atActionAny')}</option>
                      {AUDIT_ACTION_OPTIONS.map((action) => (
                        <option key={action} value={action}>
                          {t(ENUM_LABEL.AuditAction[action])}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>

                <Field label={t('atFromLabel')} name="from">
                  {(fieldProps) => (
                    <DateInput
                      {...fieldProps}
                      name="from"
                      value={browseFrom}
                      onChange={(e) => setBrowseFrom(e.target.value)}
                    />
                  )}
                </Field>

                <Field label={t('atToLabel')} name="to">
                  {(fieldProps) => (
                    <DateInput
                      {...fieldProps}
                      name="to"
                      value={browseToDate}
                      onChange={(e) => setBrowseToDate(e.target.value)}
                    />
                  )}
                </Field>
              </FilterBar>
            </Form>

            {browseError ? <ErrorState title={browseError} /> : null}
            {browseBusy && browseRows === null ? (
              <SkeletonList label={t('commonLoading')} />
            ) : null}
            {browseRows !== null && browseCustomer === null ? (
              <EmptyState
                title={t('m11aCustomerNumberUnknown', {
                  الرقم: ltrIsolate(browseApplied.customerNumber ?? ''),
                })}
                data-audit-empty="number"
              />
            ) : browseRows?.length === 0 ? (
              <EmptyState
                title={t('m11aNoneMatched')}
                data-audit-empty="none"
              />
            ) : browseRows ? (
              <>
                {browseCustomer ? (
                  <p data-audit-of-customer="">
                    <CustomerLine
                      number={browseCustomer.customerNumber}
                      name={browseCustomer.name}
                    />
                  </p>
                ) : null}
                {/*
                 * ⚠️ THE PAGING SITS ABOVE THE TABLE — decision 195 ruling 2, asked for twice in her
                 * walk by name, and ⛔ not ALSO below, which is decision 153 ruling 1's two-copies
                 * defect.
                 */}
                <Pagination
                  page={browsePage}
                  pageSize={browsePageSize}
                  total={browseTotal}
                  busy={browseBusy}
                  onPageChange={(next) => void browseTo(next)}
                />
                <AuditLogTable
                  rows={browseRows}
                  onOpen={setOpenEntryId}
                  onDocumentHistory={
                    canReadDocumentHistory ? openDocumentHistory : undefined
                  }
                />
              </>
            ) : null}
          </Card>
        ) : null}

        {tab === 'workflow' ? (
          <Card>
            <Form
              labels={{
                wfEntityType: t('atWorkflowEntityTypeLabel'),
                wfEntityId: t('atWorkflowEntityIdLabel'),
              }}
              onValidSubmit={runWorkflowHistory}
            >
              <FilterBar
                columns="1fr 1fr minmax(13rem, 1.4fr)"
                actions={
                  <Button
                    type="submit"
                    variant="primary"
                    loading={wfBusy}
                    disabled={!wfEntityType || !wfEntityId.trim()}
                    disabledReason={t('atWorkflowNeedsBothHint')}
                  >
                    {t('atLookUpButton')}
                  </Button>
                }
                data-audit-workflow-filters
              >
                {/*
                A SELECT over the eighteen, where this was a free-text box validated server-side
                against `@Length(1, 100)` and against nothing else. The vocabulary IS closed, so a
                person had to guess the exact string the writers store — `CrossSellOpportunity`, not
                "cross-sell" — and a wrong guess returned an empty history that reads exactly like
                "nothing ever happened to this record". The options come from the label map, which
                is total over the union, so a nineteenth member cannot be added without deciding its
                word.
              */}
                <Field
                  label={t('atWorkflowEntityTypeLabel')}
                  name="wfEntityType"
                >
                  {(fieldProps) => (
                    <Select
                      {...fieldProps}
                      name="wfEntityType"
                      value={wfEntityType}
                      onChange={(e) => setWfEntityType(e.target.value)}
                    >
                      <option value="">
                        {t('atWorkflowEntityTypeChoose')}
                      </option>
                      {WORKFLOW_ENTITY_TYPES.map((type) => {
                        const label = WORKFLOW_ENTITY_LABEL[type];
                        return (
                          <option key={type} value={type}>
                            {/*
                            `null` means nobody has written a word for this type, and it renders the
                            MEMBER NAME rather than a guess. NONE of the eighteen is null as of
                            2026-10-23 — three were for a day, and all three turned out to have
                            plurals already rendering elsewhere in the product, so the branch below
                            is now unreachable. It stays because a nineteenth member can arrive
                            unworded, and because an English member name in an Arabic list is
                            obviously unfinished where a plausible invented word is
                            indistinguishable from a decided one and would never be corrected.
                            `audit-trail.spec.ts` asserts that no option renders its own member
                            name, which is this branch's visible signature.
                          */}
                            {label === null ? type : t(label)}
                          </option>
                        );
                      })}
                    </Select>
                  )}
                </Field>

                {/*
                ⚠️ THE HINT IS WHAT ANSWERS «ولسا بده معرفات» FOR THIS FIELD, because the field
                itself cannot go: thirteen of the eighteen types carry NO human-readable column at
                all, so there is nothing for a picker to search over. ⟶ The reader is TOLD where the
                identifier comes from instead of being left in front of an empty box — which is the
                difference between a requirement and a dead end, and the standard
                `check:load-error-way-forward` already holds every error sentence to.
              */}
                {/*
                🔴 THE TYPED IDENTIFIER IS GONE FROM THIS TAB TOO, AND THE COMMENT THAT STOOD HERE
                IS THE REASON IT COULD GO. It read: «THE HINT IS WHAT ANSWERS «ولسا بده معرفات» FOR
                THIS FIELD, because the field itself cannot go: thirteen of the eighteen types carry
                NO human-readable column at all, so there is nothing for a picker to search over.»

                That was true while a picker meant a NAME SEARCH. Decision 199 ruling 2 item 12
                answers it with a different shape — parent by name, then child from the parent's
                list — and message 72 built `GET /audit-trail/record-choices` for all eighteen. ⟶ So
                there is now a way to every type without typing a uuid, and the box is only the
                defect the owner names.

                ⚠️ `atEntityIdSourceHint` and `atWorkflowEntityIdLabel` stay in the dictionary
                unrendered, the `oppListCustomerLabel` precedent: a ratified string is not deleted
                because a screen stopped needing it. ⛔ But `atWorkflowNeedsBothHint` SAID «الصق
                معرّفه» — paste its identifier — and a sentence that is now false is corrected rather
                than left standing.
              */}
                <RecordFromLinkNotice
                  show={wfEntityId !== '' && wfIdFromLink}
                  onClear={() => setWfEntityId('')}
                />

                {/*
                🔴 THE CHOOSER FOLLOWS THE CHOSEN TYPE — OWNER DECISION 197 (message 71 item 6),
                AND THE REASON IT USED TO BE ONE NAMED THE WRONG CODES.

                It was a single chooser on `Customer`, under a measured argument that ended: «of the
                five [types with a human-readable field], `policy.read`, `claim.read` and
                `lead.list.read` reach neither of the two roles that stand on this screen». That is
                true of those three codes, and it is the wrong question. **Decision 170 ruling 1 is
                that the SCREEN'S OWN permission opens the search the screen needs** — and this
                section's permission is `workflow-history.read`, which is now in
                `POLICY_SEARCH_CODES` and `CLAIM_SEARCH_CODES`. ⛔ A route widening, never a grant:
                no role received a code, and `route-role-reach.spec.ts` pins the exact sets BY NAME
                (each gains EXACTLY ONE role, EXTERNAL_AUDITOR).

                ⚠️ AND THE COMPLIANCE OFFICER COULD ALREADY REACH BOTH ROUTES — the policy one
                through `document.read`, the claim one through `complaint.log` — so for one of the
                two readers of this screen the picker was being withheld from somebody already
                entitled to the route behind it. That is the sharper half of the finding.

                ## 🔴 AND THE FIFTEEN NO LONGER KEEP A TYPED FIELD — CORRECTED 14 DECEMBER

                The paragraph that stood here said they did, and gave the reason: *«An `Endorsement`,
                a `DisposalBatch`, an `RFQInsurer`, a `NeedsAssessment` carry no human-readable
                column at all … so there is nothing for a picker to search OVER. Those keep the
                field.»* The DATA fact is still true and the conclusion stopped being true: decision
                199 ruling 2 item 12 asks for a chooser that does not search at all — parent by
                name, then child from the parent's list — and `RecordChooser` is that, for all
                eighteen.

                ⟶ So the two controls divide by what each is GOOD at rather than by what is
                possible: a type with a name search gets `EntitySearch`, because typing three
                letters of a policy number beats walking a customer; the other fifteen get the
                two-step chooser. Neither asks for a uuid.

                ⚠️ AND ITS TRACK IS HELD WHETHER OR NOT IT RENDERS. In the wrapping flex row this
                replaces, the chooser appearing moved every control beside it; on a grid the third
                column is simply empty while no type is chosen, so choosing a type does not re-lay
                out the row the reader is looking at.
              */}
                {wfEntityType === '' ? (
                  <span aria-hidden="true" />
                ) : workflowPickerKind === undefined ? (
                  <RecordChooser
                    entityType={wfEntityType}
                    value={wfEntityId}
                    onChange={setWfEntityId}
                  />
                ) : (
                  <EntitySearch
                    kind={workflowPickerKind}
                    /*
                    ⚠️ THE `name` AND THE `key` BOTH CARRY THE KIND. The name, because
                    `nativeFieldErrors` keys on it and a picker refusal must be able to reach the
                    reader; the KEY, because React would otherwise reuse one mounted `EntitySearch`
                    across a type change and carry the previous kind's chosen value into the new
                    one — a policy id submitted as a claim id.
                  */
                    key={workflowPickerKind}
                    name={`wf-${workflowPickerKind}`}
                    value={wfEntityId}
                    onChange={setWfEntityId}
                    label={t(WORKFLOW_PICKER_LABEL[workflowPickerKind])}
                  />
                )}
              </FilterBar>
            </Form>

            {wfError ? <ErrorState title={wfError} /> : null}
            {wfRows ? <AuditLogTable rows={wfRows} onOpen={openEntry} /> : null}
          </Card>
        ) : null}

        {tab === 'document' ? (
          <Card>
            <Form
              labels={{ documentPicker: t('entitySearchDocumentLabel') }}
              onValidSubmit={() => void runDocumentHistory(documentId)}
            >
              <FilterBar
                columns="1fr"
                actions={
                  canSearchDocuments || documentId ? (
                    <Button
                      type="submit"
                      variant="primary"
                      loading={docBusy}
                      disabled={!documentId.trim()}
                      disabledReason={t('atDocumentNeedsIdHint')}
                    >
                      {t('atLookUpButton')}
                    </Button>
                  ) : null
                }
                data-audit-document-filters
              >
                {/*
                THE SEARCH FOR WHOEVER MAY SEARCH, AND NO TYPED BOX FOR ANYBODY (decision 232 ruling 2).
                `GET /documents/search` stays on `document.read` alone: decision 41 refuses the
                external auditor a name search over every document in the office. That reader opens
                a document's history from its entry in the log, so this tab tells them where.
              */}
                {canSearchDocuments ? (
                  <EntitySearch
                    kind="document"
                    name="documentPicker"
                    value={documentId}
                    onChange={setDocumentId}
                    label={t('entitySearchDocumentLabel')}
                  />
                ) : (
                  <Note tone="info" data-testid="document-history-from-log">
                    {t('atDocumentIdFromTableHint')}
                  </Note>
                )}
              </FilterBar>
            </Form>

            {docError ? <ErrorState title={docError} /> : null}
            {docHistory ? (
              <>
                <h3>{t('atColVersions')}</h3>
                <Card padded={false}>
                  <Table data-testid="document-versions">
                    <thead>
                      <tr>
                        <Th>{t('atColVersion')}</Th>
                        <Th>{t('atColFile')}</Th>
                        <Th>{t('atColCategory')}</Th>
                        <Th>{t('atColClassification')}</Th>
                        <Th>{t('atColUploadedBy')}</Th>
                        <Th>{t('atColCreated')}</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {docHistory.versions.map((v) => (
                        <Tr key={v.id}>
                          <Td>
                            {t('c1VersionN', { n: String(v.versionNumber) })}
                            {v.isRequestedVersion
                              ? ` ${t('statusRequestedVersion')}`
                              : ''}
                          </Td>
                          <Td>{v.fileName}</Td>
                          <Td>{t(ENUM_LABEL.DocumentCategory[v.category])}</Td>
                          <Td>
                            {t(ENUM_LABEL.DataClassification[v.classification])}
                          </Td>
                          {/*
                           * RULE 2 — WHO filed this version, by name. It rendered the raw uuid,
                           * which on a document history identifies nobody: the column exists to say
                           * which colleague uploaded it. The em dash is real — that column carries
                           * no foreign key, so the account can be gone.
                           */}
                          <Td>
                            {v.uploadedByName ? (
                              <bdi>{v.uploadedByName}</bdi>
                            ) : (
                              t('commonNameNotResolved')
                            )}
                          </Td>
                          <Td>{formatDate(v.createdAt, language)}</Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                </Card>
                <h3>{t('atHeading')}</h3>
                <AuditLogTable
                  rows={docHistory.auditTrail}
                  onOpen={openEntry}
                />
              </>
            ) : null}
          </Card>
        ) : null}
      </SettingsPage>
      <AuditEntryPanel
        entryId={openEntryId}
        onClose={() => setOpenEntryId(null)}
      />
    </main>
  );
}

/**
 * `useSearchParams` requires a `Suspense` boundary above it, so the screen is a child.
 *
 * `fallback={null}` matches `/opportunities` and `/rfqs/new`: there is nothing useful to render for the
 * one frame before the params resolve, and a spinner there would flash on every visit.
 */
export default function AuditTrailPage() {
  return (
    <Suspense fallback={null}>
      <AuditTrailScreen />
    </Suspense>
  );
}
