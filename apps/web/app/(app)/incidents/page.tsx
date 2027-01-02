'use client';

import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import type { IncidentSeverity } from '../../../lib/compliance-risk/incident-api';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { Fragment } from 'react';
import { CombinedDutyOnRecord } from '../../../components/ui/CombinedDutyOnRecord';
import { WorkflowHistoryLink } from '../../../components/ui/WorkflowHistoryLink';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../../../components/ui/CombinedDutyReasonField';
import {
  getContainmentCounts,
  assessIncidentImpact,
  closeIncident,
  containIncident,
  coSignIncident,
  createIncident,
  INCIDENT_SEVERITIES,
  listIncidents,
  notifyIncidentAffectedSubjects,
  notifyIncidentRegulators,
  notifyIncidentSeniorManagement,
  recoverIncident,
  CONTAINMENT_DESCRIPTION_MIN_LENGTH,
  type IncidentRegulator,
  type IncidentReport,
} from '../../../lib/compliance-risk/incident-api';
import {
  BreachNoticesSection,
  EMPTY_BREACH_DRAFT,
  type BreachDraft,
} from '../../../components/compliance-risk/BreachNoticesSection';
import {
  IncidentCauseSection,
  IncidentClassificationSection,
  IncidentReportSection,
} from '../../../components/compliance-risk/IncidentSections';
import { MomentField } from '../../../components/compliance-risk/moment-field';
import { NoteField, TextField } from '../../../components/employee/staff-form';
import {
  ActForm,
  ActionStatus,
  Badge,
  Button,
  DetailPanel,
  DetailSection,
  ErrorState,
  Field,
  KeyValue,
  Note,
  Select,
  TextArea,
  TextInput,
  Tile,
  Tiles,
  TimelineLog,
  Form,
  FormSection,
} from '../../../components/ui';
import { ltrIsolate } from '../../../lib/i18n/bidi';
import { formatDateTime, formatNumber } from '../../../lib/i18n/format';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasAnyPermission, hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { OperationPaperButton } from '../../../components/operation-form/OperationPaperPanel';
import { RegisterFile } from '../../../components/pdpl/RegisterFile';
import { ListPage } from '../../../components/templates';

const REPORT_ROLES = ['incident.report'];
const CONTAIN_ROLES = ['incident.contain'];
const CLASSIFY_ROLES = ['incident.classify'];
const CO_SIGN_ROLES = ['incident.classification.co-sign'];
const NOTIFY_SENIOR_ROLES = ['incident.senior-management.notify'];
const NOTIFY_REGULATOR_ROLES = ['incident.notify-regulator'];

/*
 * THE SCREEN'S OWN LAYOUT CONSTANTS, and the hand-rolled table they replaced is the finding.
 *
 * `cell` and `head` were a table built by hand, and the `<table>` carried `min-width: 92rem` —
 * SEVEN columns, three of which held a whole log, a three-field assessment and the entire action
 * apparatus. That is why this screen could not be read without scrolling sideways past the
 * columns that matter, and it is the crowding the owner named: *«الشاشات الي معجقة و فيها اكثر من
 * قسم تتزبط و تتنسق عشان الموظف ما يضيع»*. The table is five narrow columns now and the record
 * opens in place underneath, which is the approved reference screen's own arrangement.
 *
 * Every value below is on the five-step spacing scale. Nothing here carries a colour literal.
 */
const incidentFormStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(14rem, 1fr))',
  gap: 'var(--space-3)',
  alignItems: 'end',
};

/** The severity bar + its word. The word is always present; the bar never carries it alone. */
const severityStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  fontSize: 'var(--text-sm)',
};

const severityBarStyle: CSSProperties = {
  width: '3px',
  height: '0.9375rem',
  borderRadius: 'var(--radius-sm)',
  display: 'inline-block',
  flex: 'none',
};

/** The expanded record's own cell — the panel supplies its ground and its padding. */

const actionStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  marginTop: 'var(--space-3)',
};

const owedLineStyle: CSSProperties = {
  display: 'block',
  marginTop: 'var(--space-1)',
};

const wholeRowStyle: CSSProperties = { gridColumn: '1 / -1' };

const checkboxRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  fontSize: 'var(--text-sm)',
};

/**
 * 🔴 CLOSURE B ITEM 6 (OWNER DECISION 190 RULING 2) — THE REGULATOR'S NAME, NOT ITS CODE.
 *
 * This screen rendered `INCIDENT_REGULATORS` AS STORED: «CBJ», «NCSC» and
 * «Personal_Data_Protection_Council» — underscores and all — as the three checkbox labels on the
 * control that notifies a regulator of a privacy or security incident, and inside each box's
 * `aria-label`, so a screen reader announced the token too.
 *
 * Decision 144 §٦ ratifies all three Arabic names, and they are sliced from her paper at test
 * time by `decision-144-regulators.strings.test.ts`.
 *
 * MODULE 11 item 10 — the Council's name stays for an incident stored before the body became the
 * Unit: the record says what it said.
 *
 * ⛔ A TOTAL `Record` over the closed union, which is the half that keeps it true: a fourth
 * regulator added to `INCIDENT_REGULATORS` is a COMPILE ERROR here rather than a raw code
 * rendered at a reader. The list gained `as const` in the same change for exactly that reason.
 */
const INCIDENT_REGULATOR_LABEL_KEY: Record<IncidentRegulator, TranslationKey> =
  {
    CBJ: 'incRegulatorCbj',
    NCSC: 'incRegulatorNcsc',
    Personal_Data_Protection_Unit: 'incRegulatorDataProtectionUnit',
    Personal_Data_Protection_Council: 'incRegulatorDataProtectionCouncil',
  };

/** PRIV-SOP-09, exception 1 — a lighter incident goes on without telling any body. */
const isLighter = (inc: IncidentReport) =>
  inc.status === 'CLASSIFIED' && inc.classification === 'NON_MATERIAL';
const canBeRecovered = (inc: IncidentReport) =>
  inc.status === 'NOTIFIED' || isLighter(inc);
/** What the recovery and the closing wait for: an answer about harm, and then the two notices. */
function owedFirst(inc: IncidentReport): TranslationKey[] {
  if (inc.seriousHarmLikely === null)
    return inc.touchesPersonalData === false ? [] : ['c1pDrHarmAnswer'];
  if (!inc.seriousHarmLikely) return [];
  return [
    ...(inc.breachClocks.people.givenAt === null
      ? (['c1pDrHarmPeople'] as const)
      : []),
    ...(inc.breachClocks.unit.givenAt === null
      ? (['c1pDrHarmNotice'] as const)
      : []),
  ];
}
const noticeStepIsOpen = (inc: IncidentReport) =>
  inc.status === 'CLASSIFIED' &&
  (!isLighter(inc) || inc.notifiedRegulators.length > 0);

const momentOrNone = (typed: string) =>
  typed === '' ? undefined : new Date(typed).toISOString();

/** What the reporter may know already and may leave empty. */
const EMPTY_IF_KNOWN = {
  occurredAt: '',
  touched: '',
  subjects: '',
  phone: '',
  officerToldAt: '',
  technicalToldAt: '',
};

export default function IncidentsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canReport = hasAnyPermission(user, REPORT_ROLES);
  const canContain = hasAnyPermission(user, CONTAIN_ROLES);
  const canClassify = hasAnyPermission(user, CLASSIFY_ROLES);
  // §10.4's one documented exception in this app USED to be here: classify and
  // co-sign both required `incident.classify`, so the permission could not tell
  // them apart and these were role-name checks deliberately — the role really
  // was the finer-grained fact.
  //
  // Phase 2 split the code in two, so the premise is gone and so is the
  // exception. Every control on this screen is back to being gated by the same
  // permission the server enforces, which is what §10.4 asks for — and a role an
  // office defines now gets the buttons its grants entitle it to, instead of
  // none.
  const canCoSign = hasAnyPermission(user, CO_SIGN_ROLES);
  const canNotifySenior = hasAnyPermission(user, NOTIFY_SENIOR_ROLES);
  const canNotifyRegulators = hasAnyPermission(user, NOTIFY_REGULATOR_ROLES);
  /*
   * 🔴 HER WALK SENTENCE 12 — «جدول الاجراءات مش واضح بتحسه معجق و فش اشي»: THE ACTION COLUMN HAD
   * A HEADER AND NOTHING UNDER IT, ON EVERY ROW, FOR THE ONE ROLE THIS SCREEN IS FOR.
   *
   * The only thing this table's `action` cell renders is `WorkflowHistoryLink`, and that component
   * returns `null` without `workflow-history.read`. Measured against the seeded grid on
   * 2026-12-16, that code is held by COMPLIANCE and AUDITOR — ⛔ and NOT by the Data Protection
   * Officer, who is the only role holding `incident.classify`. So the officer whose screen this is
   * met an «الإجراء» column that was empty in every row and always would be.
   *
   * ⟶ `labels.action` is now conditional, and omitting it switches the COLUMN off — which is
   * `Pipeline`'s documented behaviour and the frontend directive's own rule: a control a role
   * cannot use does not exist on their screen. ⚠️ It is the SAME condition the cell uses, read
   * once here, because two homes for one gate disagree.
   *
   * ⚠️ FOUND BY LOOKING AT THE SCREENSHOT, which is decision 199. Nothing could fail: both the
   * header and the empty cells rendered exactly as the code said, and every assertion passed.
   */
  const canSeeRowAction = hasPermission(user, 'workflow-history.read');

  const [incidents, setIncidents] = useState<IncidentReport[] | null>(null);
  /* Walk finding A14 · Q7 and walk 2 row 26 — the office's own containment figures, or `null`
     until they arrive. BOTH, because the home screen counts one of them and this screen drew the
     other, so a reader pressing the home row met a board with no matching number on it. */
  const [containmentCounts, setContainmentCounts] = useState<{
    overdue: number;
    awaiting: number;
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  /*
   * ⚠️ ONE PANEL, TWO CONTENTS. `reportOpen` is the create form; `selectedId` is the row whose
   * detail is open. ⛔ Never both: `Pipeline` has one panel, and a create form left open while a
   * reader walks to another incident is a form that writes about the wrong one.
   */
  const [reportOpen, setReportOpen] = useState(false);
  /* `?incident=` opens one, for the officer's own page: the register is read whole, so it is here. */
  const linked = useSearchParams().get('incident');
  const [selectedId, setSelectedId] = useState<string | null>(linked);

  /*
   * ⚠️ DERIVED, never a second copy of the row. An incident the api has just re-sent (after a
   * containment action, say) must show its NEW state in the open panel, and a stored object would
   * keep the one it was selected with — which on this screen is the difference between
   * «contained» and «containment overdue».
   */
  const selected =
    selectedId === null
      ? null
      : ((incidents ?? []).find((inc) => inc.id === selectedId) ?? null);
  const [busy, setBusy] = useState(false);
  // Part 4 — the combined-duty reason, keyed by incident so two rows cannot share one box.
  const [declarations, setDeclarations] = useState<Record<string, string>>({});

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<IncidentSeverity>(
    INCIDENT_SEVERITIES[2],
  );

  // OWNER DECISION 56 — the containment description, per incident, so two rows
  // cannot share one box. Same shape as `rootCauseDrafts` below, which is the
  // established pattern on this screen for a mandatory free-text act.
  const [containDrafts, setContainDrafts] = useState<Record<string, string>>(
    {},
  );
  // PRIV-SOP-09 step 4's three outputs, per incident. `touches` starts UNDECIDED
  // rather than `false`: a pre-ticked box is an answer nobody gave, and the whole
  // point of this form is that the record stops claiming work that was not done.
  const [impactDrafts, setImpactDrafts] = useState<
    Record<
      string,
      {
        touches: boolean | null;
        categories: string;
        subjects: string;
        occurredAt: string;
      }
    >
  >({});
  // What the act DID, per row — the silent-act defect, which her walk reported on
  // this very screen. `KycQueue` is the precedent and the composition rule is its:
  // build the sentence from strings ALREADY on the screen, so the outcome names a
  // real state and not one word of it is newly written.
  const [outcomes, setOutcomes] = useState<Record<string, string>>({});
  /*
   * ⚠️ DECLARED WITH THE OTHER STATE, ABOVE THE EARLY RETURN. My first attempt put it beside
   * the filter it drives, 40 lines below `if (isLoading || !user) return null` — and
   * `react-hooks/rules-of-hooks` refused it by name: a hook after a conditional return is called
   * in a different order on the first render than on the rest.
   */
  const [tileFilter, setTileFilter] = useState<
    'reported' | 'awaiting' | 'overdue' | 'material' | 'closed' | null
  >(null);
  // Which row is in flight. `busy` is screen-level here (twelve `disabled={busy}`
  // sites) and a screen-level pending line would claim every row is working.
  const [actingId, setActingId] = useState<string | null>(null);

  const [rootCauseDrafts, setRootCauseDrafts] = useState<
    Record<string, string>
  >({});
  const [discoveredAt, setDiscoveredAt] = useState('');
  const [ifKnown, setIfKnown] = useState(EMPTY_IF_KNOWN);
  const knows = (next: Partial<typeof EMPTY_IF_KNOWN>) =>
    setIfKnown((current) => ({ ...current, ...next }));
  const [correctiveDrafts, setCorrectiveDrafts] = useState<
    Record<string, string>
  >({});
  /* MODULE 11 item 10 — per incident, and kept while the panel is closed: a notice's text is long. */
  const [breachDrafts, setBreachDrafts] = useState<Record<string, BreachDraft>>(
    {},
  );

  const load = useCallback(async () => {
    try {
      setIncidents(await listIncidents());
      /* ⚠️ SEPARATELY AND TOLERANTLY: the list is the screen's subject and this is a figure
         on it, so a count that fails leaves the tile on the loaded number rather than taking
         the whole screen down with it. */
      setContainmentCounts(await getContainmentCounts().catch(() => null));
      setLoadError(null);
    } catch (err) {
      setIncidents(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'incRefusalAct', 'incident.report')
          : actionErrorText(err, t, 'incLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  /**
   * `opts.id` names the row in flight and `opts.describe` says what the act DID.
   *
   * Both are OPTIONAL and every pre-existing call site passes neither, so nothing
   * else on this screen changes behaviour. The acts that still say nothing when they
   * finish — classify, co-sign, the three notifications, recover, close — are left
   * as they are and REPORTED rather than quietly fixed here: `incident.classify` and
   * the notifications do not necessarily move the status, so the state-label outcome
   * below would print the same sentence before and after, which is the silence it is
   * meant to replace wearing a confirmation's clothes.
   */
  async function run<T>(
    fn: () => Promise<T>,
    opts?: { id?: string; describe?: (result: T) => string },
  ) {
    setBusy(true);
    setActingId(opts?.id ?? null);
    setActionError(null);
    if (opts?.id) setOutcomes((prev) => ({ ...prev, [opts.id as string]: '' }));
    try {
      const result = await fn();
      await load();
      if (opts?.id && opts.describe) {
        const said = opts.describe(result);
        setOutcomes((prev) => ({ ...prev, [opts.id as string]: said }));
      }
    } catch (err) {
      setActionError(actionErrorText(err, t, 'incActionError'));
    } finally {
      setBusy(false);
      setActingId(null);
    }
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    await run(async () => {
      await createIncident({
        title,
        description,
        severity,
        discoveredAt: new Date(discoveredAt).toISOString(),
        occurredAt: momentOrNone(ifKnown.occurredAt),
        dataCategoriesAffected: ifKnown.touched.trim() || undefined,
        subjectsAffectedEstimate:
          ifKnown.subjects === '' ? undefined : Number(ifKnown.subjects),
        reporterPhone: ifKnown.phone.trim() || undefined,
        officerToldAt: momentOrNone(ifKnown.officerToldAt),
        technicalToldAt: momentOrNone(ifKnown.technicalToldAt),
      });
      setIfKnown(EMPTY_IF_KNOWN);
      setTitle('');
      setDescription('');
      setDiscoveredAt('');
      setReportOpen(false);
    });
  }

  if (isLoading || !user) return null;

  /*
   * THE FOUR SUMMARY TILES — the thing the owner singled out on the reference screen, in her own
   * words *«أشيك للموظف في شغله و بكون عنده زي مختصر للمعلومات»*.
   *
   * EVERY FIGURE IS A COUNT OVER THE ROWS THIS SCREEN ALREADY READ. Nothing is invented and no
   * second request was added: `listIncidents()` returns the register and these four partition it
   * by the states a DPO working the queue actually acts on.
   *
   * AND EVERY LABEL IS A STRING ALREADY SHIPPING. Three are the status and classification labels
   * the table itself renders (`incStatusReported`, `incClassMaterial`, `incStatusClosed`), so a
   * tile and the cell it counts cannot disagree about what a state is called. The fourth is
   * `statusContainmentOverdueTile`, the parenthetical marker with its brackets dropped — the same
   * run of characters, asserted as a substring of its own source. No Arabic was written.
   */
  const tiles =
    incidents === null
      ? null
      : {
          reported: incidents.filter((i) => i.status === 'REPORTED').length,
          /*
           * 🔴 WALK FINDING A14 · Q7 — THE OFFICE'S NUMBER, NOT THIS PAGE'S.
           *
           * This read `incidents.filter((i) => i.isContainmentOverdue).length` — a count over
           * the rows THIS SCREEN had loaded. `IncidentService.list` truncates at
           * `INCIDENT_READ_LIMIT` and says so only in a server log, so on an office past that
           * limit the one screen reporting overdue containments reported a number from a
           * subset: silently, and always too low.
           *
           * ⚠️ `containmentCounts === null` means the figures have not arrived; the loaded count
           * stands in until they do, rather than the tile showing a zero that is not yet known
           * to be true.
           */
          overdue:
            containmentCounts?.overdue ??
            incidents.filter((i) => i.isContainmentOverdue).length,
          /*
           * 🔴 WALK 2 ROW 26 — and it falls back the same way and for the same reason. ⚠️ The
           * fallback is a count over the LOADED rows, so it is a floor rather than the office's
           * figure; that is the whole argument for the server-side count beside it.
           */
          awaiting:
            containmentCounts?.awaiting ??
            incidents.filter((i) => i.containedAt === null).length,
          material: incidents.filter((i) => i.classification === 'MATERIAL')
            .length,
          closed: incidents.filter((i) => i.status === 'CLOSED').length,
        };

  /*
   * 🔴 OWNER WALK FINDING 3 — PRESSING A TILE SHOWS WHAT IT COUNTS.
   *
   * *«شاشة إدارة الحوادث السلسلة الي فيه ما بقدر اضغط عليها بس هيك شكل موجودة … و يكون كل جزء
   * بالسلسلة ينضغط و يتفاعل لما احط عليه اكشن و يفتحلي صفحة بهذا القسم»* — the four tiles above
   * read as a path of stages and nothing happened when she pressed one.
   *
   * ⟶ The press FILTERS THE TABLE ALREADY ON SCREEN. ⛔ Not a navigation to a fifth screen: these
   * four counts are four readings of the same list, the list is right below them, and a new
   * route would be a new nav destination and a new gating decision for a filter.
   *
   * ⚠️ AND THE FILTER IS CLIENT-SIDE BECAUSE THE COUNTS ARE. `tiles` is computed from the rows
   * already fetched, so a tile and the table it filters read the SAME array — a server filter
   * would make the figure and the rows two queries that can disagree, which is the defect
   * `Pipeline` keeps the stage counts on the server to avoid.
   */
  const visibleIncidents = (incidents ?? []).filter((i) => {
    if (tileFilter === null) return true;
    if (tileFilter === 'reported') return i.status === 'REPORTED';
    /*
     * 🔴 WALK 2 ROW 26 — TWO BRANCHES, BECAUSE THEY ARE TWO QUESTIONS.
     *
     * «Awaiting containment» is every uncontained incident; «containment overdue» is the subset
     * the four-hour clock covers and has passed. The home screen counted the first and this screen
     * drew only the second, so pressing «٤ تنتظر الاحتواء» landed on a board reading 0.
     */
    if (tileFilter === 'awaiting') return i.containedAt === null;
    if (tileFilter === 'overdue') return i.isContainmentOverdue;
    if (tileFilter === 'material') return i.classification === 'MATERIAL';
    return i.status === 'CLOSED';
  });

  /** Pressing the tile that is already open clears it, so the reader is never stuck in a subset. */
  const toggleTile = (next: typeof tileFilter) => () =>
    setTileFilter((current) => (current === next ? null : next));

  /*
   * THE SEVERITY BAR — a state read by its SHAPE before its colour, which is the reference
   * screen's own treatment and WCAG 1.4.1 besides: colour never carries the meaning alone, and the
   * word is right beside it in every case.
   */
  const SEVERITY_INK: Record<IncidentSeverity, string> = {
    critical: 'var(--danger-ink)',
    high: 'var(--warning-ink)',
    medium: 'var(--ink-brand)',
    low: 'var(--ink-muted)',
  };

  const statusTone = (status: string) =>
    status === 'CLOSED'
      ? 'success'
      : status === 'REPORTED'
        ? 'warning'
        : 'info';

  /**
   * ONE INCIDENT'S FOUR CELLS — lifted out of the `<Tr>` when this screen moved onto `ListPage`.
   *
   * ⚠️ A LOCAL FUNCTION RATHER THAN A COMPONENT, which is the `/complaints` call: it reads `t`,
   * the severity ink map and the status tone, and a component would need them threaded through to
   * say what the closure already says.
   *
   * ⛔ AND THE BODIES ARE BYTE-FOR-BYTE WHAT THE CELLS HELD, comments included. The FIFTH cell is
   * gone from here and only from here: the state-history link is the row's `action` now, which is
   * the column `labels.action` names.
   */
  const INCIDENT_CELLS = (inc: IncidentReport) => [
    /*
     * 🔴 THE TITLE IS NOT A CELL HERE, AND A SPEC CAUGHT IT. My first version kept it as both
     * `Pipeline`'s own `name` and the first cell, so `getByRole('cell', { name: … })` resolved to
     * TWO elements and nine tests failed on strict mode — the duplicate-column defect `/rfqs` and
     * `/knowledge-base` each paid for, arriving in a conversion rather than in shipped code.
     *
     * ⛔ And `incColTitle` is gone from `columns` with it: `labels.name` is what heads the name
     * column, and a fifth heading over four cells would have drawn one past the last column.
     */
    <Fragment key="severity">
      {/*
        Owner decision 55 — the LONGER marker form, because it sits beside the
        incident's SEVERITY rather than beside a date, so a reader who is not told
        WHICH clock expired cannot work it out from the row.
      */}
      <span style={severityStyle}>
        <i
          aria-hidden="true"
          style={{
            ...severityBarStyle,
            background: SEVERITY_INK[inc.severity],
          }}
        />
        {t(ENUM_LABEL.IncidentSeverity[inc.severity])}
        {inc.isContainmentOverdue ? ` ${t('statusContainmentOverdue')}` : ''}
      </span>
    </Fragment>,
    <Fragment key="status">
      <Badge tone={statusTone(inc.status)}>
        {t(ENUM_LABEL.IncidentStatus[inc.status])}
      </Badge>
    </Fragment>,
    <Fragment key="classification">
      <Badge
        tone={
          inc.classification === 'MATERIAL'
            ? 'danger'
            : inc.classification === 'NON_MATERIAL'
              ? 'neutral'
              : 'neutral'
        }
      >
        {t(ENUM_LABEL.IncidentClassification[inc.classification])}
      </Badge>
      {/*
        Part 4 step 5. The classification reads MATERIAL whether the DPO's judgement was
        co-signed by somebody else or by the DPO herself, so without this the cell cannot
        distinguish them — on the decision that starts the statutory notification clock.
      */}
      <CombinedDutyOnRecord
        act={inc.classificationCombinedDutyAct}
        testId={`combined-duty-incident-${inc.id}`}
      />
    </Fragment>,
  ];

  /**
   * ONE INCIDENT'S WHOLE APPARATUS — the containment log, the impact assessment, the
   * classification and the notifications, which were an always-rendered second `<tr>` per row.
   *
   * ⚠️ A LOCAL FUNCTION for the same reason: it reads THIRTEEN pieces of this page's working state
   * (four draft maps and their setters, the busy id, five permission answers, the declarations
   * map), and a component would need thirteen props to repeat what the closure has.
   *
   * ⛔ AND IT IS BYTE-FOR-BYTE WHAT THE DETAIL CELL HELD. Every condition, every comment and every
   * recorded defect in it was argued once; re-deriving them while moving them is how a conversion
   * quietly changes behaviour.
   */
  const INCIDENT_DETAIL = (inc: IncidentReport) => (
    <DetailPanel key={inc.id}>
      <div>
        <OperationPaperButton
          operation="INCIDENT"
          recordId={inc.id}
          address="/incidents"
          size="sm"
        />
      </div>
      <IncidentReportSection
        incident={inc}
        canRecord={canContain || canNotifyRegulators}
        onSaved={load}
      />

      {/*
                          OWNER DECISION 56 — «بس بغيّر الحالة إلى تم احتوائه».

                          WHO AND WHEN, PER ACTION. A joined string of descriptions would discard
                          exactly the two facts `PRIV-SRS-02` types the field with («Timestamped
                          containment actions»), which is why this is a child table and why the
                          section is a log rather than a line.

                          Newest first, as the api sends it — `takenAt desc` in `INCIDENT_INCLUDE`,
                          not re-sorted here, so there is one answer to what order the log is in.
                        */}
      <DetailSection icon="check" title={t('incContainmentLogHeading')}>
        <div data-testid={`inc-log-${inc.id}`}>
          {inc.containmentActions.length === 0 ? (
            '—'
          ) : (
            <TimelineLog
              entries={inc.containmentActions.map((a) => ({
                when: formatDateTime(a.takenAt, language),
                what: <bdi>{a.description}</bdi>,
                /* NULL IS NO NAME, never the uuid beside it. The owner
                                     ruled on this site by name on 2026-10-29: the id is HELD and
                                     did not resolve, which is the third of her three cases, and
                                     «غير متوفّر» is her word for it. On a containment log that
                                     matters more than it looks — the log exists to say WHO acted,
                                     so a reader needs to know the name is gone rather than that
                                     the column is decorative. */
                who: (
                  <bdi>{a.actionTakenByName ?? t('commonNameNotResolved')}</bdi>
                ),
              }))}
            />
          )}
        </div>

        {/*
                            REACHABLE WHILE CONTAINED, not only while REPORTED.

                            Containment is PLURAL — `PRIV-SRS-02` types the field as a log and the
                            api APPENDS, proven by an e2e that contains twice and reads a two-entry
                            log back. Gating this on REPORTED alone would leave the second and every
                            later action unreachable from the product while the route accepted them:
                            a capability nobody can exercise, which is the class
                            `docs/unreachable-routes-triage.md` exists for.
                          */}
        {/*
          🔴 WALK 2 ROW 14 — «زرّ معطَّل بشكل زرّ شغّال، وبلا سبب … والنمط عام».
          ⟶ `ActForm`: the button works, the empty box earns «{الخانة} مطلوبة.» and focus goes to
          it. ⚠️ The `CONTAINMENT_DESCRIPTION_MIN_LENGTH` floor moves to `minLength`, where the
          browser reads it — it was an expression only the button could see.
        */}
        {canContain &&
        (inc.status === 'REPORTED' || inc.status === 'CONTAINED') ? (
          <ActForm
            labels={{ description: t('incContainDescLabel') }}
            onValidSubmit={() =>
              void run(
                () =>
                  containIncident(inc.id, {
                    description: (containDrafts[inc.id] ?? '').trim(),
                  }),
                {
                  id: inc.id,
                  // THE FIGURE THE ACT PRODUCED, not the state it reached: a
                  // second containment leaves the status at CONTAINED, so a
                  // status line would print the same sentence before and after
                  // and say nothing. The log length is what actually moved.
                  describe: (updated) =>
                    `${t('incContainmentLogHeading')}: ${formatNumber(
                      updated.containmentActions.length,
                      language,
                    )}`,
                },
              ).then(() => setContainDrafts((d) => ({ ...d, [inc.id]: '' })))
            }
            submitLabel={t('incContainButton')}
            busyLabel={t('commonWorking')}
            busy={busy && actingId === inc.id}
            size="sm"
            variant="primary"
            style={actionStackStyle}
            submitTestId={`incident-contain-${inc.id}`}
          >
            <Field label={t('incContainDescLabel')} name="description" required>
              {(p) => (
                <TextArea
                  {...p}
                  name="description"
                  required
                  minLength={CONTAINMENT_DESCRIPTION_MIN_LENGTH}
                  // HER OWN EXAMPLE, which is why this screen needs no invented
                  // placeholder: «كعزل نظام أو تعطيل حساب» is the parenthetical
                  // from PRIV-FRM-06 § III.
                  placeholder={t('incContainDescHint')}
                  rows={2}
                  value={containDrafts[inc.id] ?? ''}
                  onChange={(e) =>
                    setContainDrafts((d) => ({
                      ...d,
                      [inc.id]: e.target.value,
                    }))
                  }
                />
              )}
            </Field>
          </ActForm>
        ) : null}
      </DetailSection>

      {/*
                          PRIV-SOP-09 step 4's three outputs — «بس بظهرلي إنه تم تقييم أثره وأنا ما
                          قيّمت ولا عملت شي».

                          `false` AND `0` ARE ANSWERS. `touchesPersonalData === false` is the DPO's
                          finding that no personal data is involved, and an estimate of `0` is the
                          finding that nobody was affected — both are what a regulator asks for. So
                          the test is `=== null` and never `??` or `||`: React renders `false` as
                          NOTHING, and `0 || '—'` is an em dash, so either shortcut turns a recorded
                          finding into a blank cell.
                        */}
      <DetailSection icon="search" title={t('incImpactAssessmentHeading')}>
        <div data-testid={`inc-impact-${inc.id}`}>
          {/* NEVER PERFORMED, said in words — owner decision 60's first
                                case, and the one her own complaint names: «بس بظهرلي إنه تم تقييم
                                أثره وأنا ما قيّمت ولا عملت شي». An em dash on a statutory impact
                                assessment is the worst place in the product for *was this
                                forgotten, or does it not apply?*, because the answer decides
                                whether somebody has to go and do it. */}
          {inc.impactAssessedAt === null ? (
            t('commonNotAssessedYet')
          ) : (
            <KeyValue
              rows={[
                {
                  term: t('incTouchesPersonalDataLabel'),
                  value: (
                    <span data-testid={`inc-touches-${inc.id}`}>
                      {inc.touchesPersonalData === null
                        ? '—'
                        : t(inc.touchesPersonalData ? 'commonYes' : 'commonNo')}
                    </span>
                  ),
                },
                {
                  term: t('incDataCategoriesLabel'),
                  value: (
                    <span data-testid={`inc-categories-${inc.id}`}>
                      <bdi>{inc.dataCategoriesAffected ?? '—'}</bdi>
                    </span>
                  ),
                },
                {
                  term: t('incSubjectsEstimateLabel'),
                  value: (
                    <span data-testid={`inc-subjects-${inc.id}`}>
                      {inc.subjectsAffectedEstimate === null
                        ? '—'
                        : formatNumber(inc.subjectsAffectedEstimate, language)}
                    </span>
                  ),
                },
              ]}
            />
          )}
        </div>

        {/* PRIV-SOP-09 step 4, all three outputs or none — the server refuses a
                              partial assessment per field, so the button gates on the same three
                              rather than sending a request it knows will 400. `touches` must be
                              DECIDED: `null` is not `false`. */}
        {canContain && inc.status === 'CONTAINED'
          ? (() => {
              const draft = impactDrafts[inc.id] ?? {
                touches: null,
                categories: inc.dataCategoriesAffected ?? '',
                subjects: inc.subjectsAffectedEstimate?.toString() ?? '',
                occurredAt: '',
              };
              const set = (next: Partial<typeof draft>) =>
                setImpactDrafts((d) => ({
                  ...d,
                  [inc.id]: { ...draft, ...next },
                }));
              const estimate = Number(draft.subjects);
              const ready =
                draft.touches !== null &&
                draft.categories.trim().length >=
                  CONTAINMENT_DESCRIPTION_MIN_LENGTH &&
                draft.subjects.trim() !== '' &&
                Number.isInteger(estimate) &&
                estimate >= 0;
              return (
                <div style={actionStackStyle}>
                  <label style={checkboxRowStyle}>
                    <input
                      type="checkbox"
                      aria-label={t('incTouchesPersonalDataLabel')}
                      // `checked` is the DECIDED value; an undecided box is
                      // unticked and the button stays disabled, so nobody can
                      // submit `false` without having chosen it.
                      checked={draft.touches === true}
                      onChange={(e) => set({ touches: e.target.checked })}
                    />
                    {t('incTouchesPersonalDataLabel')}
                  </label>
                  <Field label={t('incDataCategoriesLabel')}>
                    {(p) => (
                      <TextInput
                        {...p}
                        placeholder={t('incDataCategoriesHint')}
                        value={draft.categories}
                        onChange={(e) => set({ categories: e.target.value })}
                      />
                    )}
                  </Field>
                  <Field label={t('incSubjectsEstimateLabel')}>
                    {(p) => (
                      <TextInput
                        {...p}
                        type="number"
                        min={0}
                        step={1}
                        placeholder={t('incSubjectsEstimateHint')}
                        value={draft.subjects}
                        onChange={(e) => set({ subjects: e.target.value })}
                      />
                    )}
                  </Field>
                  {inc.occurredAt === null ? (
                    <MomentField
                      name="occurredAt"
                      label={t('c1pIncOccurredAt')}
                      hint={t('c1pIncOccurredHint')}
                      value={draft.occurredAt}
                      onChange={(occurredAt) => set({ occurredAt })}
                      testId="incident-assess-occurred-at"
                    />
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    disabled={busy || !ready}
                    onClick={() =>
                      void run(
                        () =>
                          assessIncidentImpact(inc.id, {
                            touchesPersonalData: draft.touches === true,
                            dataCategoriesAffected: draft.categories.trim(),
                            subjectsAffectedEstimate: estimate,
                            occurredAt: momentOrNone(draft.occurredAt),
                          }),
                        {
                          id: inc.id,
                          // The state the record reached — `KycQueue`'s own
                          // composition, from this table's status heading and
                          // the status badge's own label.
                          describe: (updated) =>
                            `${t('incColStatus')}: ${t(
                              ENUM_LABEL.IncidentStatus[updated.status],
                            )}`,
                        },
                      )
                    }
                  >
                    {busy && actingId === inc.id
                      ? t('commonWorking')
                      : t('incAssessButton')}
                  </Button>
                </div>
              );
            })()
          : null}
      </DetailSection>

      <IncidentCauseSection
        incident={inc}
        canRecord={canContain}
        onSaved={load}
      />

      <IncidentClassificationSection
        incident={inc}
        canRecord={canClassify}
        onSaved={load}
      />

      <BreachNoticesSection
        incident={inc}
        canRecord={canNotifyRegulators}
        draft={breachDrafts[inc.id] ?? EMPTY_BREACH_DRAFT}
        onDraft={(next) =>
          setBreachDrafts((d) => ({
            ...d,
            [inc.id]: { ...(d[inc.id] ?? EMPTY_BREACH_DRAFT), ...next },
          }))
        }
        onSaved={load}
        /*
         * ONE REGISTER: the bodies told are the ones with a recorded notice, so there is nothing to
         * tick. A tick said «told» with no time, no channel and no text.
         */
        regulatorsTold={inc.notifiedRegulators.map((r) => (
          <li key={r} data-regulator-told={r}>
            {t(INCIDENT_REGULATOR_LABEL_KEY[r])}
          </li>
        ))}
      />

      {/*
                          WHAT THIS RECORD IS WAITING FOR. Every remaining act in the chain —
                          classify, co-sign, the three notifications, recover, close — sits in one
                          section rather than stacked into the row's last cell, where they were
                          indistinguishable from the data beside them.
                        */}
      {/*
                          THE SECTION IS NOT RENDERED WHEN THERE IS NOTHING IN IT, and the
                          screenshot is what found that. A reader whose grants do not reach any act
                          on this record — a DPO looking at an incident only `incident.contain` can
                          move — was shown a titled, empty card. A heading over nothing is the
                          emptiness this batch exists to remove, and it is also the frontend
                          directive's own rule one step up: a control a role cannot use does not
                          exist on their screen, so neither does the box it would have sat in.

                          `ActionStatus` is counted in the condition rather than assumed, because
                          an act that has just finished must still be able to report what it did
                          even when the control that started it has since disappeared from the row.
                        */}
      {(() => {
        const canAct =
          (canCoSign &&
            inc.status === 'CLASSIFIED' &&
            inc.classification === 'MATERIAL' &&
            !inc.seniorManagementCoSignUserId) ||
          (canNotifySenior &&
            inc.classification === 'MATERIAL' &&
            !inc.seniorManagementNotifiedAt) ||
          (canNotifyRegulators && noticeStepIsOpen(inc)) ||
          (canNotifyRegulators &&
            inc.classification !== 'NOT_YET_CLASSIFIED' &&
            !inc.affectedDataSubjectsNotifiedAt) ||
          (canContain && canBeRecovered(inc)) ||
          (canContain && inc.status === 'RECOVERED') ||
          inc.status === 'CLOSED' ||
          Boolean(outcomes[inc.id]) ||
          (busy && actingId === inc.id);
        if (!canAct) return null;
        return (
          <DetailSection icon="alert" title={t('incColAction')}>
            <div style={actionStackStyle}>
              {canCoSign &&
              inc.status === 'CLASSIFIED' &&
              inc.classification === 'MATERIAL' &&
              !inc.seniorManagementCoSignUserId
                ? (() => {
                    // Part 4 — the DPO who classified it may also co-sign, in an office that has
                    // declared COMBINED, only by saying why. Every other case is unchanged: no field,
                    // no extra click.
                    const needs = needsCombinedDutyDeclaration({
                      mode: user.dutySegregationMode,
                      makerUserId: inc.classifiedByDpoUserId,
                      currentUserId: user.id,
                      alreadyDecided: Boolean(inc.seniorManagementCoSignUserId),
                    });
                    const declaration = declarations[inc.id] ?? '';
                    return (
                      <>
                        {needs ? (
                          <CombinedDutyReasonField
                            id={inc.id}
                            value={declaration}
                            onChange={(next) =>
                              setDeclarations((prev) => ({
                                ...prev,
                                [inc.id]: next,
                              }))
                            }
                          />
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          disabled={
                            busy || (needs && combinedDutyTooShort(declaration))
                          }
                          onClick={() =>
                            void run(() =>
                              coSignIncident(
                                inc.id,
                                needs ? declaration.trim() : undefined,
                              ),
                            )
                          }
                        >
                          {t('incCoSignButton')}
                        </Button>
                      </>
                    );
                  })()
                : null}
              {canNotifySenior &&
              inc.classification === 'MATERIAL' &&
              !inc.seniorManagementNotifiedAt ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    void run(() => notifyIncidentSeniorManagement(inc.id))
                  }
                >
                  {t('incNotifySeniorButton')}
                </Button>
              ) : null}
              {canNotifyRegulators && noticeStepIsOpen(inc) ? (
                <div style={actionStackStyle}>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy || inc.notifiedRegulators.length === 0}
                    disabledReason={
                      inc.notifiedRegulators.length === 0
                        ? t('m11dRegulatorsFirst')
                        : undefined
                    }
                    onClick={() =>
                      void run(() =>
                        notifyIncidentRegulators(
                          inc.id,
                          inc.notifiedRegulators,
                        ),
                      )
                    }
                  >
                    {t('incNotifyRegulatorsButton')}
                  </Button>
                </div>
              ) : null}
              {canNotifyRegulators &&
              inc.classification !== 'NOT_YET_CLASSIFIED' &&
              !inc.affectedDataSubjectsNotifiedAt ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={busy || inc.breachClocks.people.givenAt === null}
                  disabledReason={
                    inc.breachClocks.people.givenAt === null
                      ? t('m11dSubjectsFirst')
                      : undefined
                  }
                  onClick={() =>
                    void run(() => notifyIncidentAffectedSubjects(inc.id))
                  }
                >
                  {t('incNotifySubjectsButton')}
                </Button>
              ) : null}
              {canContain &&
              (canBeRecovered(inc) || inc.status === 'RECOVERED') &&
              owedFirst(inc).length > 0 ? (
                <Note tone="warning" data-testid={`inc-owed-${inc.id}`}>
                  <strong>
                    {t(
                      inc.status === 'RECOVERED'
                        ? 'c1pIncOwedBeforeClosing'
                        : 'c1pIncOwedBeforeRecovery',
                    )}
                  </strong>
                  {owedFirst(inc).map((key) => (
                    <span key={key} style={owedLineStyle} data-owed={key}>
                      {t(key)}
                    </span>
                  ))}
                </Note>
              ) : null}
              {canContain && canBeRecovered(inc) ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={busy || owedFirst(inc).length > 0}
                  onClick={() => void run(() => recoverIncident(inc.id))}
                >
                  {t('incRecoverButton')}
                </Button>
              ) : null}
              {canContain &&
              inc.status === 'RECOVERED' &&
              owedFirst(inc).length === 0 ? (
                /* 🔴 WALK 2 ROW 14 — the third of this screen's silent submits. */
                <ActForm
                  labels={{
                    rootCause: t('incRootCauseAria'),
                    correctiveActions: t('c1pIncCorrectiveLabel'),
                  }}
                  onValidSubmit={() =>
                    void run(() =>
                      closeIncident(inc.id, {
                        rootCauseAnalysis: (
                          rootCauseDrafts[inc.id] ?? ''
                        ).trim(),
                        correctiveActions: (
                          correctiveDrafts[inc.id] ?? ''
                        ).trim(),
                      }),
                    )
                  }
                  submitLabel={t('incCloseButton')}
                  busyLabel={t('commonWorking')}
                  busy={busy && actingId === inc.id}
                  size="sm"
                  variant="primary"
                  style={actionStackStyle}
                  submitTestId={`incident-close-${inc.id}`}
                >
                  {/*
                                  `incRootCauseAria` IS THE VISIBLE LABEL NOW and
                                  `incRootCauseLabel` is withdrawn. This input had NO visible label
                                  at all — an `aria-label` and a placeholder carrying the same
                                  words, one capitalised and one not — so a sighted reader had
                                  nothing to read once they started typing and the placeholder
                                  vanished, which is the one thing a placeholder must never be
                                  asked to do.
                                */}
                  <Field
                    label={t('incRootCauseAria')}
                    name="rootCause"
                    required
                  >
                    {(p) => (
                      <TextInput
                        {...p}
                        name="rootCause"
                        required
                        value={rootCauseDrafts[inc.id] ?? ''}
                        onChange={(e) =>
                          setRootCauseDrafts((d) => ({
                            ...d,
                            [inc.id]: e.target.value,
                          }))
                        }
                      />
                    )}
                  </Field>
                  <NoteField
                    name="correctiveActions"
                    label={t('c1pIncCorrectiveLabel')}
                    required
                    minLength={CONTAINMENT_DESCRIPTION_MIN_LENGTH}
                    value={correctiveDrafts[inc.id] ?? ''}
                    onChange={(next) =>
                      setCorrectiveDrafts((d) => ({ ...d, [inc.id]: next }))
                    }
                    testId="incident-corrective"
                  />
                </ActForm>
              ) : null}
              {inc.status === 'CLOSED' ? '—' : null}
              {/*
                              The silent-act defect, on one of the six screens the measurement
                              named. `pending` is keyed on the ROW so a screen-level busy flag
                              cannot claim every incident is working; `outcome` is what the act
                              DID and never the word "done"; `error` stays screen-level because
                              that is where this page already holds it, and the component's own
                              precedence keeps a previous error off a running act.
                            */}
              <ActionStatus
                pending={
                  busy && actingId === inc.id ? t('commonWorking') : undefined
                }
                outcome={outcomes[inc.id] || undefined}
                testId={`incident-${inc.id}`}
              />
            </div>
          </DetailSection>
        );
      })()}
    </DetailPanel>
  );

  return (
    <main style={pageStackStyle}>
      {/*
       * `ListPage` — owner decision 195 ruling 1. Her note on this row is
       * «السلسلة الي فيه ما بقدر اضغط عليها بس هيك شكل موجودة», and §3 finding 3 already answered
       * the pressability half: the four tiles FILTER the table below rather than sitting there
       * for show. What was left is the template.
       *
       * ## 🔴 AND THE PER-ROW DETAIL HAD TO MOVE, WHICH A COMMENT OF OURS FORBADE
       *
       * Every incident carried an ALWAYS-RENDERED second `<tr colSpan={5}>` holding its whole
       * apparatus — the containment log, the impact assessment, the classification, the
       * notifications — and that block's own note said so: *«IT IS ALWAYS RENDERED, not expanded
       * on a toggle, and that is a deliberate departure from the reference. An expand/collapse is
       * an INTERACTION change, which this batch does not make … Proposed in the register.»*
       *
       * ⟶ **Decision 195 ruling 1 is that proposal arriving**: «a row opens its detail beside it»
       * is ruling 2's own words, and behaviour changes where a template requires it. `Pipeline`
       * renders its own `<tbody>` from `rows`, so there is nowhere for a second `<tr>` to live —
       * the detail IS the row panel now. ⛔ And it is kept BYTE FOR BYTE: every condition and
       * every recorded defect in those 517 lines was argued once, and re-deriving them while
       * moving them is how a conversion quietly changes behaviour.
       *
       * ⚠️ ONE PANEL, TWO CONTENTS — the `/vendors` shape: the create form when nothing is
       * selected, the selected incident's detail when something is. A reader cannot have both
       * open, which is also why `report` closes any open row first.
       */}
      <ListPage
        title={t('incHeading')}
        description={t('incIntro')}
        createAction={
          canReport ? (
            <Button
              onClick={() => {
                setSelectedId(null);
                setReportOpen(true);
              }}
              data-testid="incident-new"
            >
              {t('incReportButton')}
            </Button>
          ) : null
        }
        /*
          ⚠️ THE FOUR TILES STAY, IN `above`. They are the only figures on the screen and they are
          what §3 finding 3 made pressable — each FILTERS the table below rather than opening a
          fifth route, because they are four readings of one list already on screen. ⛔ Not a
          `DashboardPage` hero row: this screen's subject is the register, and four tiles above a
          table is what her walk asked for.

          ⛔ And they still render only WITH rows, exactly as they did: four zeroes over an empty
          register are four figures restating the empty state.
        */
        above={
          <>
            {actionError && !reportOpen && selected === null ? (
              <ErrorState title={actionError} />
            ) : null}
            <RegisterFile name="breaches" />
            {tiles && incidents && incidents.length > 0 ? (
              <Tiles>
                {/*
            ⚠️ `openLabel` IS THE TILE'S OWN LABEL, not a sentence composed around it. The tile's
            whole text is already «{count} {state}», so a screen reader hearing the label hears
            what pressing it will show — and composing «open the N reported incidents» would be
            engineer Arabic written where a ratified word already says it.
          */}
                <Tile
                  icon="clock"
                  value={formatNumber(tiles.reported, language)}
                  label={t('incStatusReported')}
                  onOpen={toggleTile('reported')}
                  openLabel={t('incStatusReported')}
                  data-inc-tile="reported"
                />
                {/*
                  🔴 WALK 2 ROW 26 — THE HOME SCREEN'S OWN FIGURE, UNDER THE HOME SCREEN'S OWN
                  WORD. `homeWorkIncidentAwaitingContainment` is the key the home row prints, so
                  the two cannot be worded differently about one number. ⛔ No Arabic written.
                */}
                <Tile
                  icon="clock"
                  value={formatNumber(tiles.awaiting, language)}
                  label={t('homeWorkIncidentAwaitingContainment')}
                  onOpen={toggleTile('awaiting')}
                  openLabel={t('homeWorkIncidentAwaitingContainment')}
                  data-inc-tile="awaiting"
                />
                <Tile
                  icon="alert"
                  tone={tiles.overdue > 0 ? 'alarm' : 'plain'}
                  value={formatNumber(tiles.overdue, language)}
                  label={t('statusContainmentOverdueTile')}
                  onOpen={toggleTile('overdue')}
                  openLabel={t('statusContainmentOverdueTile')}
                  data-inc-tile="overdue"
                />
                <Tile
                  icon="check"
                  value={formatNumber(tiles.material, language)}
                  label={t('incClassMaterial')}
                  onOpen={toggleTile('material')}
                  openLabel={t('incClassMaterial')}
                  data-inc-tile="material"
                />
                <Tile
                  icon="calendar"
                  value={formatNumber(tiles.closed, language)}
                  label={t('incStatusClosed')}
                  onOpen={toggleTile('closed')}
                  openLabel={t('incStatusClosed')}
                  data-inc-tile="closed"
                />
              </Tiles>
            ) : null}
          </>
        }
        list={{
          testId: 'incidents',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('incColSeverity'),
            t('incColStatus'),
            t('incColClassification'),
          ],
          rows:
            incidents === null
              ? null
              : visibleIncidents.map((inc) => ({
                  id: inc.id,
                  /* RULE 2 — the name, never the id. ⚠️ No `<bdi>`: `Pipeline` wraps every name
                     in its own. */
                  name: inc.title,
                  ...(inc.recordNumber
                    ? { meta: ltrIsolate(inc.recordNumber) }
                    : {}),
                  cells: INCIDENT_CELLS(inc),
                  /* Owner decision 41 — this incident's state history, without a pasted uuid.
                     ⛔ Omitted entirely for a reader who cannot read one, so the COLUMN goes with
                     it; see `canSeeRowAction`. */
                  ...(canSeeRowAction
                    ? {
                        action: (
                          <WorkflowHistoryLink
                            entityType="IncidentReport"
                            entityId={inc.id}
                          />
                        ),
                      }
                    : {}),
                  onOpen: () => {
                    setReportOpen(false);
                    setSelectedId(inc.id);
                  },
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /incidents` returns the array. */
          page: 0,
          pageSize: visibleIncidents.length,
          total: visibleIncidents.length,
          onPageChange: () => undefined,
          panel: {
            open: reportOpen || selected !== null,
            heading: selected === null ? t('incReportButton') : selected.title,
            closeLabel: t('commonClose'),
            onClose: () => {
              setReportOpen(false);
              setSelectedId(null);
              setActionError(null);
            },
            error: actionError,
            children:
              selected === null ? (
                <>
                  <Form
                    labels={{
                      title: t('incTitleLabel'),
                      description: t('incDescriptionLabel'),
                      discoveredAt: t('m11dDiscoveredAtLabel'),
                      occurredAt: t('c1pIncOccurredAt'),
                      dataCategoriesAffected: t('c1pIncTouched'),
                      subjectsAffectedEstimate: t('incSubjectsEstimateLabel'),
                      reporterPhone: t('c1pIncPhone'),
                      officerToldAt: t('c1pIncOfficerTold'),
                      technicalToldAt: t('c1pIncTechnicalTold'),
                    }}
                    onValidSubmit={submit}
                    style={incidentFormStyle}
                  >
                    {/*
              `incTitleLabel` IS THE VISIBLE LABEL NOW, and `incTitleFieldLabel` is withdrawn.
              This input carried `aria-label="Incident title"` over a visible label reading
              "Title" — and an `aria-label` REPLACES the accessible name, so the two readers were
              told different things and the ARIA one was the better of the two. The informative
              string is now what both of them get.
            */}
                    <Field label={t('incTitleLabel')} name="title" required>
                      {(p) => (
                        <TextInput
                          {...p}
                          name="title"
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          required
                        />
                      )}
                    </Field>
                    <Field
                      label={t('incDescriptionLabel')}
                      name="description"
                      required
                    >
                      {(p) => (
                        <TextInput
                          {...p}
                          name="description"
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          required
                        />
                      )}
                    </Field>
                    <Field
                      label={t('m11dDiscoveredAtLabel')}
                      name="discoveredAt"
                      hint={t('m11dDiscoveredAtHint')}
                      required
                    >
                      {(p) => (
                        <TextInput
                          {...p}
                          name="discoveredAt"
                          type="datetime-local"
                          required
                          value={discoveredAt}
                          onChange={(e) => setDiscoveredAt(e.target.value)}
                          data-testid="incident-discovered-at"
                        />
                      )}
                    </Field>
                    <Field label={t('incColSeverity')}>
                      {(p) => (
                        <Select
                          {...p}
                          value={severity}
                          onChange={(e) =>
                            setSeverity(e.target.value as IncidentSeverity)
                          }
                        >
                          {INCIDENT_SEVERITIES.map((s) => (
                            <option key={s} value={s}>
                              {t(ENUM_LABEL.IncidentSeverity[s])}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                    <FormSection
                      title={t('c1pIncIfKnown')}
                      description={t('c1pIncIfKnownHint')}
                      style={wholeRowStyle}
                    >
                      <MomentField
                        name="occurredAt"
                        label={t('c1pIncOccurredAt')}
                        value={ifKnown.occurredAt}
                        onChange={(occurredAt) => knows({ occurredAt })}
                        testId="incident-occurred-at"
                      />
                      <TextField
                        name="dataCategoriesAffected"
                        label={t('c1pIncTouched')}
                        maxLength={2000}
                        value={ifKnown.touched}
                        onChange={(touched) => knows({ touched })}
                        testId="incident-touched"
                      />
                      <Field
                        label={t('incSubjectsEstimateLabel')}
                        name="subjectsAffectedEstimate"
                      >
                        {(p) => (
                          <TextInput
                            {...p}
                            name="subjectsAffectedEstimate"
                            type="number"
                            min={0}
                            step={1}
                            value={ifKnown.subjects}
                            onChange={(e) =>
                              knows({ subjects: e.target.value })
                            }
                            data-testid="incident-subjects"
                          />
                        )}
                      </Field>
                      <TextField
                        name="reporterPhone"
                        label={t('c1pIncPhone')}
                        maxLength={20}
                        dir="ltr"
                        value={ifKnown.phone}
                        onChange={(phone) => knows({ phone })}
                        testId="incident-phone"
                      />
                      <MomentField
                        name="officerToldAt"
                        label={t('c1pIncOfficerTold')}
                        value={ifKnown.officerToldAt}
                        onChange={(officerToldAt) => knows({ officerToldAt })}
                        testId="incident-officer-told"
                      />
                      <MomentField
                        name="technicalToldAt"
                        label={t('c1pIncTechnicalTold')}
                        value={ifKnown.technicalToldAt}
                        onChange={(technicalToldAt) =>
                          knows({ technicalToldAt })
                        }
                        testId="incident-technical-told"
                      />
                    </FormSection>
                    <Button type="submit" variant="primary" loading={busy}>
                      {busy ? t('incSavingButton') : t('incReportButton')}
                    </Button>
                  </Form>
                </>
              ) : (
                INCIDENT_DETAIL(selected)
              ),
          },
          labels: {
            name: t('incColTitle'),
            /* ⛔ NO `stage` AND NO `daysInStage`: an incident's `status` is where the DPO has
               walked it to, and the register has no stage-entry timestamp anywhere — a
               days-in-stage column could only have been invented. */
            ...(canSeeRowAction ? { action: t('incColAction') } : {}),
            empty: t('incNone'),
            stripLabel: t('incHeading'),
            terminalStripLabel: t('incHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
        }}
      />
    </main>
  );
}
