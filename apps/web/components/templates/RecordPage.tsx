'use client';

import type { ReactNode } from 'react';

import { Badge, type BadgeTone } from '../ui/Badge';
import {
  Stepper,
  type Step,
  type StepState,
  type StepStateLabels,
} from '../ui/Stepper';
import { Tabs, type TabItem } from '../ui/Tabs';
import type { DataAttributes } from '../ui/data-attributes';
import {
  recordFactValue,
  recordFacts,
  recordHeadActions,
  recordHeadCard,
  recordMonogram,
  recordTitle,
  recordTitleRow,
  tabPanel,
} from './templates.styles';

/*
 * TEMPLATE 2 OF 4 — «قالب ملف السجل». Owner decision 195 ruling 1; the board is
 * `docs/design-system/templates/Record.dc.html`.
 *
 * ## THE DEFECT IT EXISTS TO CLOSE
 *
 * The walk's complaint about every record screen is one sentence, said four times about four
 * different screens: *«لما تضغط ع فرصة بتفتحلك شاشة فيها كثير اقسام و بتضلك تنزل لتحت حتى تشوف
 * ايش في بهاي الصفحة»* — sections stacked until she scrolls. Her closing summary gives the rule:
 * *«الصفحة الطويلة تبويبات، ولا صفحة أطول من شاشة ونص»*.
 *
 * ⟶ **So the records a file holds are TABS, and nothing is stacked below anything.** What is
 *   above the tabs is fixed and small: who this is, what state it is in, and the one next step.
 *
 * ## ⚠️ IT IS NOT `RecordFileFrame`, AND BOTH ARE KEPT
 *
 * `components/record/RecordFileFrame.tsx` is the CUSTOMER-AND-OPPORTUNITY file: its tabs are a
 * closed `FileTabKind` union with a total `Record` of words, which is what makes a new tab a
 * compile error there (message 66 §36). That is right for four screens that share one journey and
 * wrong for the twelve record kinds decision 195 names — an employee file, a vendor file and an
 * incident file have nothing to do with a customer's journey, and widening that union would put
 * `quotations` and `comparison` in an employee's type.
 *
 * ⟶ This template takes its tabs as DATA. The caller keeps its own closed union where it has one.
 *
 * ## ⛔ THE JOURNEY IS `Stepper`, NOT A SECOND BAR
 *
 * Decision 166 ruling 7 made «المسار» one piece. `JourneyBar` in `RecordFileFrame` already wraps
 * `Stepper` for the customer journey; this does the same for any record's own path, so a stage
 * with no `href` renders as text rather than a control that refuses (182 ruling 6).
 *
 * ## WHAT IT WRITES: NOTHING
 *
 * Every word is a prop. The tab labels, the status word, the fact labels, the next step's
 * sentence and the «⋯» control's accessible name all arrive from the caller's dictionary.
 */

/** One fact on the header card's single line — «الموظف المسؤول: رامي الخوالدة». */
export interface RecordFact {
  /** The fact's own label, or `null` for a bare value like «شركة · المقاولات». */
  label: string | null;
  value: ReactNode;
}

/**
 * One tab — re-exported from the `Tabs` primitive rather than re-declared.
 *
 * ⛔ A second interface with the same three fields is a second thing to keep in step, and the
 * compiler would not say a word when they drifted.
 */
export type RecordTab = TabItem;

export interface RecordPageProps extends DataAttributes {
  /**
   * The monogram — one or two letters the caller derives from the name.
   *
   * ⚠️ The CALLER derives it. An initial from an Arabic name is not `name[0]` in every case, and
   * this product already has `initialsFrom` for the navbar; a template re-deriving it would be a
   * second answer.
   */
  monogram: ReactNode;
  /** What a person calls this record. */
  name: ReactNode;
  /** Its state, as a word. `null` where the record kind has no status. */
  status: { label: string; tone: BadgeTone } | null;
  /**
   * The key facts, on ONE line. Three or four — the board draws three.
   *
   * ⛔ Not a dumping ground: decision 182 ruling 4 asks a head to carry «the two most important
   * facts», and a sixth fact here is a row the reader scans past to reach the tabs.
   */
  facts: readonly RecordFact[];
  /**
   * The ONE primary act — decision 182 ruling 5.
   *
   * `null` when the api says there is no next step or this reader lacks its permission. ⛔ A
   * primary button that refuses is worse than none.
   */
  primaryAction: ReactNode;
  /** Everything else the reader may do, already inside an «⋯» control, or `null`. */
  moreActions: ReactNode;
  /**
   * The record's path. `[]` draws no bar — an employee has no journey, and an empty bar would
   * claim one with no stage reached.
   */
  journey: readonly Step[];
  /** The three `Stepper` state words, and the bar's own accessible name. */
  journeyLabels: { pathLabel: string; stageStates: StepStateLabels } | null;
  /**
   * A banner that belongs to the WHOLE record rather than to one pane — rendered between the head
   * and the tab strip, so it is on screen whichever pane is open.
   *
   * ## 🔴 WHY THE SLOT EXISTS, MEASURED ON ONE CALLER
   *
   * `/customers/[id]` carries two: the KYC stage line, and owner-walk defect 1's
   * «لا توجد موافقة» warning for a customer onboarded without consent. Both are statutory facts
   * about the customer, and the conversion to panes would otherwise have put them inside the
   * identity pane — which means a PDPL warning a reader only meets if they happen to be on the
   * first tab. ⛔ A warning behind a tab is a warning nobody reads.
   *
   * ⚠️ It is the `ListPage.above` slot's twin and takes the same rule: it is NOT a second place
   * to put content that belongs in a pane, and it is NOT a create form — `check:form-first-viewport`
   * exists to refuse that.
   */
  alerts?: ReactNode;
  /** The tabs. `[]` renders no strip — a record with one pane needs no navigation. */
  tabs: readonly RecordTab[];
  activeTab: string | null;
  onSelectTab: (key: string) => void;
  /** Names the tab strip for a screen reader. */
  tabStripLabel: string;
  /** Names the row of groups a phone shows, where the tabs have groups. */
  tabGroupsLabel?: string;
  /** The active tab's content. The caller renders its own card, title and named create button. */
  children?: ReactNode;
}

/**
 * The label without the colon it already carries.
 *
 * 🔴 MOVED HERE FROM `/crm` — WALK 17's CAPTURE IS WHAT ASKED FOR IT. Message 74 row 9c found
 * «Interactions:: 1» on `/crm` and fixed it THERE, with a local helper. The vendor file then
 * rendered «النوع:: processor» for the same reason: `vendTypeLabel` is «النوع:» and this
 * template writes its own «label: ». ⟶ A per-site fix leaves the next caller, which is exactly
 * what happened; the chokepoint is where the colon is written.
 *
 * ⛔ THE DICTIONARY IS NOT EDITED. Those strings are in the shipped Arabic register and changing
 * one would be writing a label, which decision 180 ruling 1 does not authorise — it covers
 * refusals and errors. ⚠️ And the trim is on the VALUE rather than per key, so a label added
 * later cannot reintroduce the doubled colon by being forgotten.
 */
function withoutTrailingColon(label: string): string {
  return label.replace(/[:؛：]\s*$/u, '');
}

export function RecordPage({
  monogram,
  name,
  status,
  facts,
  primaryAction,
  moreActions,
  journey,
  journeyLabels,
  alerts,
  tabs,
  activeTab,
  onSelectTab,
  tabStripLabel,
  tabGroupsLabel,
  children,
  ...dataAttributes
}: RecordPageProps) {
  return (
    <>
      <section style={recordHeadCard} data-record-head {...dataAttributes}>
        <span style={recordMonogram} aria-hidden="true">
          {monogram}
        </span>
        <div>
          <div style={recordTitleRow}>
            {/* `<bdi>` — an Arabic name beside a Latin badge or figure is a bidi boundary. */}
            <h1 style={recordTitle}>
              <bdi>{name}</bdi>
            </h1>
            {status ? (
              <Badge tone={status.tone} data-record-status={status.label}>
                {status.label}
              </Badge>
            ) : null}
          </div>
          {facts.length === 0 ? null : (
            <div style={recordFacts} data-record-facts>
              {facts.map((fact, i) => (
                <span key={fact.label ?? `fact-${String(i)}`}>
                  {fact.label ? `${withoutTrailingColon(fact.label)}: ` : null}
                  <span style={recordFactValue}>
                    <bdi>{fact.value}</bdi>
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
        {/*
          ⚠️ THE CELL IS ALWAYS RENDERED even when both acts are absent, and that is deliberate:
          `recordHeadCard` declares three tracks, and dropping the third would let the facts
          column widen on exactly the records a reader may not act on — so the same screen would
          be laid out differently for two readers and neither would know why.
        */}
        <div style={recordHeadActions} data-record-head-actions>
          {primaryAction}
          {moreActions}
        </div>
      </section>

      {journey.length === 0 || !journeyLabels ? null : (
        <section aria-label={journeyLabels.pathLabel} data-record-journey>
          <Stepper
            steps={journey}
            pathLabel={journeyLabels.pathLabel}
            stateLabels={journeyLabels.stageStates}
          />
        </section>
      )}

      {alerts}

      <Tabs
        tabs={tabs}
        active={activeTab}
        onSelect={onSelectTab}
        label={tabStripLabel}
        groupsLabel={tabGroupsLabel}
        data-record-tabs=""
      />

      {children ? <div style={tabPanel}>{children}</div> : null}
    </>
  );
}
