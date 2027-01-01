'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { Button } from './Button';
import { Ltr } from './Ltr';
import { EmptyState, ErrorState } from './EmptyState';
import { Pagination } from './Pagination';
import { FilterBar } from './Panels';
import { SidePanel } from './SidePanel';
import { Spinner } from './Spinner';
import {
  Stepper,
  type Step,
  type StepState,
  type StepStateLabels,
} from './Stepper';
import { SkeletonList } from './Skeleton';
import { Table, Td, Th, Tr } from './Table';
import type { DataAttributes } from './data-attributes';
import {
  pipelineBusy,
  pipelineDaysCell,
  pipelineFrame,
  pipelineHead,
  pipelineLegend,
  pipelineNameLink,
  pipelineNamePlain,
  pipelineRowMeta,
  pipelinePagingAbove,
  pipelineRowActions,
  pipelineStaleMark,
  pipelineStrip,
  pipelineStripDivider,
  pipelineStripGroup,
  pipelineTableFrame,
} from './design-system.styles';

/*
 * «المسار» — ONE PIECE EVERY STAGED SCREEN WEARS. Owner decision 166 ruling 7; the code
 * session's paper `IBMS-DOC/demo/pipeline-component-screens-to-check-2026-12-01.md` §١.
 *
 * Message 65 built only the stage strip (`Stepper`). This is the rest of 166's shape, in one
 * component, so a screen adopts the whole thing rather than half of it:
 *
 *   1. a stage strip with a server count per stage and a click per stage
 *   2. ONE table that does not grow a column per stage — 25 a page, searched, filtered,
 *      oldest-in-stage first, with a days-in-stage column
 *   3. the «راكد» mark on a row past the office's own threshold (decision 167/15)
 *   4. a SIDE PANEL for the row's detail, with its next step and its stage history
 *   5. «+ جديد» at the top, opening the create form IN THAT PANEL — ⛔ never a form above the
 *      list, which is the shape the full walk found on nine screens
 *
 * ## ⛔ WHAT IT DELIBERATELY DOES NOT DO
 *
 * **It does not fetch, and it does not know a permission.** Every screen already owns its own
 * gated read; a second path through this component would be the hole decision 182 ruling 6 is
 * about. What reaches here is rows, counts and words the caller has already been allowed to see.
 *
 * **It does not decide what «راكد» means.** The threshold is an office setting and the
 * comparison is the server's — the caller passes `stale` per row. A piece that re-derived it
 * from a day count would eventually disagree with the server about which rows are stale, which
 * is the `diffCoverage` lesson from message 60 one layer out.
 *
 * **It writes no Arabic.** Every word arrives as a prop, the way `Stepper`, `PickList` and
 * `SidePanel` already take theirs. A primitive that reached into the dictionary would decide
 * wording for eleven screens at once.
 *
 * ## ⚠️ ONE PANEL, NOT TWO
 *
 * The row detail and the create form are the same slot. Two panels open at once is not a state
 * the reader can be in, and modelling it would give two things focus. The caller swaps what is
 * inside.
 *
 * ## THE TERMINAL STAGES ARE REACHABLE ONLY FROM THE STRIP
 *
 * «كل المفتوحين» is the first stage and the default. A converted or excluded record is NOT mixed
 * into the open list — that is the defect the mockup's own «before» panel draws, where 40 cards
 * in «تم التحويل» push everything a reader actually has to work on off the screen.
 */

/** A stage on the strip: a word, a count and whether it ends the path. */
export interface PipelineStage {
  /** The filter this stage selects. The caller's own key — ⛔ never an index. */
  key: string;
  /** The stage's own word, from the dictionary. ⛔ Never written in this file. */
  label: string;
  /** How many records are in it, from the SERVER — ⛔ never `rows.length`, which is one page. */
  /**
   * A count beside the word, from the SERVER.
   *
   * ⚠️ OPTIONAL SINCE MESSAGE 70 §5, FOR A MEASURED REASON. `/sla-policies`' three statuses are
   * genuinely this list's stages — the api takes the status as its filter and every row carries
   * exactly one — but the response holds only the rows for the status ASKED FOR, so there is no
   * count for the other two. ⛔ Computing one client-side would be a figure the server never
   * sent, and `Pipeline`'s own header is explicit that a figure derived here «would eventually
   * disagree with the server».
   *
   * ⚠️ And `Stepper.count`, which this maps onto, has ALWAYS been optional — so the requirement
   * made this component narrower than the primitive it renders, which is the same defect
   * `ListPage.description` carried until this message.
   */
  count?: number;
  /**
   * A stage with nothing after it (converted, excluded, closed).
   *
   * Drawn after a rule rather than in the path, because the two halves mean different things: the
   * open stages are a path a record walks, a terminal stage is where it stopped.
   */
  terminal?: boolean;
}

/** A row in the one table. */
export interface PipelineRow {
  id: string;
  /** What a person recognises the record by. The design system's Table rule for column one. */
  name: string;
  /**
   * The name is a NUMBER or a REFERENCE — a policy number, a request number — and reads left to
   * right in an Arabic row (owner decision 233/3). False while the name is the sentence that
   * stands in for a missing number.
   */
  ltr?: boolean;
  /**
   * Where the name goes. **Absent = this reader cannot open it**, so it renders as plain text
   * rather than as a control that refuses — decision 182 ruling 6.
   *
   * ⚠️ IGNORED WHEN `onOpen` IS GIVEN. See `onOpen`.
   */
  href?: string;
  /**
   * Opening the row's detail IN THE PANEL instead of navigating — decision 166's own shape:
   * «كبسة على السجل بتفتح تفاصيله بنافذة جانبية».
   *
   * ⟶ So the name has THREE renderings, and each says something different to the reader:
   *     `onOpen`  → a button, because pressing it changes this page rather than leaving it
   *     `href`    → a link, because it navigates
   *     neither   → plain text: this reader cannot open the record at all (182 ruling 6)
   *
   * ⛔ A link that was really a panel-opener would lie to a middle-click and to a screen reader
   * announcing «link», and a button that navigated would lose the reader their place in the list.
   */
  onOpen?: () => void;
  /** The caller's own middle columns, in the order `columns` declares them. */
  /**
   * A second, quieter line under the name: the record's machine identifier, or any short fact
   * that identifies the row rather than describing it.
   *
   * ⚠️ ADDED IN MESSAGE 70 §5 ON A MEASUREMENT, NOT A PREFERENCE. Twelve screens under
   * `app/(app)/` already draw exactly this — a `metaStyle`/`cardMetaStyle` line beneath a record's
   * name — and SIX of them are §5 list rows still to convert (`/customers`, `/opportunities`,
   * `/policies`, `/rfqs`, `/insurance-programs`, `/needs-assessments`). Without a slot each of
   * those would declare its own muted style, which is precisely the private-`Stat` class this
   * message closed on six dashboards.
   *
   * ⛔ It is NOT a second name. `/sla-policies` is the clearest case: the policy CODE is what an
   * inspector cites and the api filters by, so it is machine text that reads as such (decision
   * 49) — while the process NAME is what the reader looks for. Rendering the code as the name was
   * §3 finding 12.
   */
  meta?: ReactNode;
  cells: readonly ReactNode[];
  /**
   * The record's stage word, as the caller renders it (usually a `Badge`).
   *
   * ⚠️ OPTIONAL SINCE MESSAGE 70 §5, AND THE REASON IS A MEASUREMENT OF THIS PRIMITIVE'S OWN
   * REACH. Thirty-four of §5's rows are declared for the list template, and this component is what
   * that template renders — but it REQUIRED a stage and a days-in-stage figure on every row, and
   * many of those endpoints provide neither. `/prospects` is the clearest: its api returns a plain
   * array with no stage-entry timestamp anywhere, so a «days in stage» column could only be filled
   * by inventing one.
   *
   * ⟶ So the two columns switch off the way `labels.stale` already does — by the LABEL being
   * absent — which is the mechanism this file's own header argues for: *«a caller that omits
   * `labels.stale` turns the whole mechanism off, so the decision is made ONCE, in the labels,
   * instead of per row where half a list could carry it»*.
   *
   * ⛔ A stage-less list is NOT a second list layout, which decision 166 ruling 7 forbids: it is
   * this list with two fewer columns, and every other property — the paging line above the table,
   * the row opening its panel, the empty state, the create button in the header — is unchanged.
   */
  stage?: ReactNode;
  /**
   * Whole days in the CURRENT stage, already formatted by the caller.
   *
   * ⚠️ A STRING RATHER THAN A NUMBER, because «3 أيام» and «يومان» are Arabic morphology and
   * `translatePlural` is where this product keeps it. A primitive formatting a day count would
   * be inventing the one thing decision 125 forbids.
   */
  daysInStage?: string;
  /**
   * Past the office's threshold. The SERVER decides; this only marks.
   *
   * ⚠️ OPTIONAL, AND THAT IS NOT A CONVENIENCE. Owner message 66 §4: a screen whose office has no
   * threshold for this **shows no mark at all** rather than inventing one. ⟶ A caller that omits
   * `labels.stale` turns the whole mechanism off, and this field is then ignored — so the
   * decision is made ONCE, in the labels, instead of per row where half a list could carry it.
   */
  stale?: boolean;
  /** The row's one primary step, and at most one secondary beside it. */
  action?: ReactNode;
}

export interface PipelineLabels {
  /** Column one's heading — what the record is called. */
  name: string;
  /** The stage column's heading. */
  /** ⛔ ABSENT turns the stage COLUMN off — see `PipelineRow.stage`. */
  stage?: string;
  /** «في هذه المرحلة منذ» — ratified in the approved mockup (decision 167/15). */
  /** ⛔ ABSENT turns the days-in-stage column off, and with it the stale mark it carries. */
  daysInStage?: string;
  /**
   * The heading over the row's own acts.
   *
   * ⚠️ OPTIONAL SINCE MESSAGE 70 §5, FOR THE SAME REASON AS `stage` AND `daysInStage`.
   * `/settings/insurance-lines` renders its actions column only for a reader holding
   * `insurance-line.update` — and it is right to: a column headed «الإجراء» whose every cell is
   * empty tells a reader their controls failed to draw, where no column tells them the truth,
   * which is that this list is a reference they read.
   *
   * ⛔ ABSENT IS NOT «no row has an action». A row may still carry one — the gate is per reader,
   * not per row, so a caller that drops the label while rows carry actions is hiding working
   * controls. Pass the label whenever any reader of this screen can act.
   */
  action?: string;
  /**
   * «راكد» — decision 167/15.
   *
   * ⛔ ABSENT = NO MARK AT ALL, which is owner message 66 §4's instruction for a screen whose
   * office has no threshold: *«do not show a stale mark … and do not invent a threshold»*. The
   * legend's stale sentence goes with it, because a legend explaining a mark nothing carries is
   * worse than no legend.
   */
  stale?: string;
  /** What «راكد» means, under the table. Names the office's own number. */
  staleLegend?: string;
  /** That the list is oldest-in-stage first. */
  /**
   * How the list is ordered, in words.
   *
   * ⚠️ OPTIONAL SINCE MESSAGE 70 §5, FOR THE SAME REASON THE STAGE COLUMN IS. Every shipped legend
   * says «longest in stage first» — which is only true of a list that HAS stages. A stage-less
   * list given that sentence would be making a false statement about its own order, and a list
   * whose order nobody has decided must not claim one. ⛔ Absent means the legend line is not
   * drawn, not that an empty one is.
   */
  orderLegend?: string;
  /** Nothing in this stage. */
  empty: string;
  /** Names the whole strip for a screen reader. */
  stripLabel: string;
  /** Names the terminal half of the strip. */
  terminalStripLabel: string;
  /** The three `Stepper` states, in words. */
  stageStates: StepStateLabels;
  /** Announced while a page is in flight. */
  busy: string;
}

export interface PipelinePanel {
  open: boolean;
  heading: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** A refusal of what the panel sent. Said inside it: the page behind is covered. */
  error?: string | null;
}

export interface PipelineProps extends DataAttributes {
  stages: readonly PipelineStage[];
  /**
   * The selected stage's `key`.
   *
   * ⚠️ OPTIONAL, AND ONLY BECAUSE `stages: []` IS A SHIPPED SHAPE. The strip below is the
   * one reader of this prop and of `onSelectStage`, and it is guarded by `stages.length === 0` —
   * so a stage-less list was required to pass a SELECTED STAGE and a handler for choosing one,
   * on a screen that draws no stages. `/sla-policies` is the case that surfaced it: its four
   * statuses are filters rather than a path, so they moved to `Tabs` in the `filters` slot and
   * the strip went empty.
   *
   * ⛔ This is the same widening `PipelineStage.count` and `ListPage.description` already took,
   * for the same reason each time: **a wrapper that cannot express what it renders is a wrapper
   * people work around.** A caller WITH stages still passes both — there is no sensible default
   * for «which stage is selected», and omitting them there leaves the strip with nothing current.
   */
  selected?: string;
  onSelectStage?: (key: string) => void;

  /** The caller's middle column headings. The four fixed ones come from `labels`. */
  columns: readonly string[];
  /**
   * What each middle column holds, where the list is wide enough for the browser to squeeze the
   * wrong one (walk 3, row 5): `name` keeps the width of a company's name on two lines, `code`
   * keeps a number on one, `null` leaves the width to the browser. Said on a wide screen only — on
   * a phone each value has its own line.
   */
  columnKinds?: readonly ('name' | 'person' | 'code' | null)[];
  rows: readonly PipelineRow[] | null;
  /** A refusal or a failure, already turned into one of HER sentences by the caller. */
  loadError?: string | null;

  page: number;
  pageSize: number;
  /** How many rows the current stage and filters match, from the SERVER. */
  total: number;
  onPageChange: (next: number) => void;
  /** A page is in flight, with rows already on screen. */
  busy?: boolean;

  /** The search box and the filter selects. */
  filters?: ReactNode;
  /** «+ جديد». ⛔ Absent when this reader may not create — never rendered disabled. */
  newAction?: ReactNode;
  /**
   * A totals line under the rows, as the caller renders its cells.
   *
   * 🔴 ADDED BECAUSE A SCREEN COULD NOT ADOPT THE TEMPLATE WITHOUT IT, AND THE ALTERNATIVE WAS TO
   * DROP A FIGURE. `/client-accounting` and `/insurer-accounting` each end their table with a
   * `<Tr variant="total">` — the ageing buckets summed across the book — and a template with no
   * slot for it would have forced one of two bad answers: drop the row, which is «a figure nobody
   * decided to stop showing», or leave those two screens off their template for ever.
   *
   * ⚠️ IT IS A ROW OF CELLS AND NOT A FLAG. The caller supplies the label and every figure already
   * formatted, because this primitive does not know a currency — the same reason `row.cells` are
   * nodes. ⛔ And it is NOT summed here: a total computed in the component would be a second
   * arithmetic for a figure the server already owns, free to disagree with it.
   *
   * ⚠️ `Tr`'s own `total` variant draws it — a rule, a heavier weight and the sunken ground that
   * tell a reader this line is not one of the things in the list. That decision is already made
   * once, in `Table`, and this slot reuses it rather than restating it.
   */
  totals?: { label: ReactNode; cells: readonly ReactNode[] } | null;
  panel?: PipelinePanel;

  labels: PipelineLabels;
  testId?: string;
}

/**
 * The strip's two halves.
 *
 * A stage's `Stepper` state is SELECTION here rather than progress: the stage being filtered on
 * is `current`, every other is `todo`. ⛔ `done` is never used — a stage bar over a list has no
 * «this one has happened», and painting the earlier stages done would say that the office's
 * whole book had walked past them.
 */
export function stripSteps(
  stages: readonly PipelineStage[],
  selected: string,
  onSelectStage: (key: string) => void,
): Step[] {
  return stages.map((stage) => ({
    label: stage.label,
    state: (stage.key === selected ? 'current' : 'todo') as StepState,
    count: stage.count,
    onSelect: () => onSelectStage(stage.key),
    testId: `pipeline-stage-${stage.key}`,
  }));
}

/**
 * The fallback for a stage-less list, which never reaches a strip at all.
 *
 * ⛔ It is a named no-op rather than an inline arrow so the two call sites below cannot be read
 * as «this does something»: with `stages: []` the strip is not rendered and neither is this.
 */
function noSelect(): void {
  return undefined;
}

/** An Arabic letter, or a mark the date format has already placed: either says its own direction. */
const HAS_ITS_OWN_DIRECTION = /[\u0600-\u06FF\u200E\u200F\u2066-\u2069]/;

/**
 * A cell handed over as a bare string with nothing Arabic in it — a reference, a percentage, an
 * amount below zero — reads left to right on every list, at every width. A cell that is already an
 * element is the caller's, and the caller has said how it reads.
 */
function drawnCell(cell: ReactNode): ReactNode {
  return typeof cell === 'string' &&
    /\d/.test(cell) &&
    !HAS_ITS_OWN_DIRECTION.test(cell) ? (
    <Ltr>{cell}</Ltr>
  ) : (
    cell
  );
}

export function Pipeline({
  stages,
  selected,
  onSelectStage,
  columns,
  columnKinds,
  rows,
  loadError,
  page,
  pageSize,
  total,
  onPageChange,
  busy = false,
  filters,
  newAction,
  totals,
  panel,
  labels,
  testId,
  ...dataAttributes
}: PipelineProps) {
  const open = stages.filter((s) => !s.terminal);
  const terminal = stages.filter((s) => s.terminal);
  /*
   * ⚠️ THE FIXED FOUR BECAME **ONE** (the name) PLUS WHICHEVER OPTIONAL COLUMNS THE CALLER
   * ASKED FOR, and this line is the one an optional column would have broken SILENTLY: the empty
   * state and the load-error sentence span the table with a `colSpan`, and a span wider than the
   * table draws a cell past its last column — which renders, and looks like a layout bug
   * somewhere else entirely.
   *
   * ⛔ Every `=== undefined ? 0 : 1` here has to match the head and the row exactly. Three
   * columns are optional now (stage, days-in-stage, action) and the count is the only place that
   * knows all three, so a fourth optional column added without a term here is a defect nothing
   * type-checks.
   */
  const columnCount =
    columns.length +
    1 +
    (labels.stage === undefined ? 0 : 1) +
    (labels.daysInStage === undefined ? 0 : 1) +
    (labels.action === undefined ? 0 : 1);

  return (
    <section
      style={pipelineFrame}
      data-pipeline={testId ?? ''}
      {...dataAttributes}
    >
      {newAction ? (
        <div style={pipelineHead}>
          <div />
          {newAction}
        </div>
      ) : null}

      {/*
        ⚠️ NO STAGES MEANS NO STRIP — AND THAT IS WHAT LETS ONE LIST SHAPE SERVE BOTH KINDS.
        Decision 195's `ListPage` has the strip as OPTIONAL: «leads · claims · policies» walk a
        path and show one, «employees · vendors · users» do not. Before this, `stages: []` built
        a strip containing an empty `Stepper` — a bordered band with nothing in it, above every
        plain list that adopted the piece. ⟶ An empty path is not a path, so it draws nothing.
      */}
      {stages.length === 0 ? null : (
        <div style={pipelineStrip} data-pipeline-strip>
          <div style={pipelineStripGroup(open.length)}>
            <Stepper
              steps={stripSteps(
                open,
                selected ?? '',
                onSelectStage ?? noSelect,
              )}
              stateLabels={labels.stageStates}
              /* Walk pattern n9 (L3): these are BUCKETS with counts, not a path a record
                 walks -- so no stage announces that it is done or has not started. */
              kind="filter"
              pathLabel={labels.stripLabel}
            />
          </div>
          {terminal.length === 0 ? null : (
            <>
              <span aria-hidden="true" style={pipelineStripDivider} />
              <div style={pipelineStripGroup(terminal.length)}>
                <Stepper
                  steps={stripSteps(
                    terminal,
                    selected ?? '',
                    onSelectStage ?? noSelect,
                  )}
                  stateLabels={labels.stageStates}
                  kind="filter"
                  pathLabel={labels.terminalStripLabel}
                />
              </div>
            </>
          )}
        </div>
      )}

      <div style={pipelineTableFrame}>
        {filters ? (
          <FilterBar data-pipeline-filters="">{filters}</FilterBar>
        ) : null}

        {/*
          THE RANGE SITS ABOVE THE ROWS — owner decision 195 ruling 2, and her walk asked for it
          by name: *«"عرض 1–50 من 256 السابق التالي" خليه فوق الجدول مش اخر الشاشة»*.

          ⚠️ IT IS GUARDED ON THE SAME CONDITION THE BELOW-TABLE ONE WAS, and that is load-bearing
          rather than tidy: on a first load `rows` is `null` and the skeleton stands in for the
          table, so a range reading «عرض ١–٢٥ من ٠» above it would be a measured claim about a
          list nobody has counted yet. On a load ERROR the sentence replaces the table entirely,
          and a page control above a refusal offers to page through nothing.

          ⛔ And it is NOT also left below. Two copies of one figure is decision 153 ruling 1's
          defect — the reader cannot tell whether the second is the same number or another one.
        */}
        {/* One page has no range to draw, and an empty strip above the header reads as a fault. */}
        {loadError || rows === null || !(total > pageSize) ? null : (
          <div style={pipelinePagingAbove} data-pipeline-paging="above">
            <Pagination
              page={page}
              pageSize={pageSize}
              total={total}
              onPageChange={onPageChange}
              busy={busy}
              placement="above"
            />
          </div>
        )}

        {/*
          ⚠️ THE FOUR STATES, AND THEY ARE ORDERED. A refusal or a failure replaces the table
          entirely; a FIRST load shows skeleton rows of the table's own height; a page in flight
          over rows already on screen shows the spinner and keeps the rows, because blanking a
          list the reader is reading is worse than a moment of staleness.

          AND THE SERVER'S OWN SENTENCE IS THE TITLE — owner decision 90, and the convention the
          three pilot screens set. A generic heading above it would add a word that says less than
          the sentence under it, and the caller has already chosen between a permission refusal,
          the api's own coded sentence and a fallback. ⚠️ This citation moved HERE from
          `/claims`' own error branch when that screen adopted the piece (message 66 §4): the
          property did not change, its home did, and `check:docs` caught the lost citation by
          name rather than letting that paper's own stated count quietly go stale.
        */}
        {loadError ? (
          <ErrorState title={loadError} />
        ) : rows === null ? (
          <SkeletonList rows={6} label={labels.busy} />
        ) : (
          <>
            <Table
              data-pipeline-table={testId ?? ''}
              data-pipeline-fitted={columnKinds === undefined ? undefined : ''}
            >
              <thead>
                <Tr>
                  <Th>{labels.name}</Th>
                  {columns.map((c) => (
                    <Th key={c}>{c}</Th>
                  ))}
                  {labels.stage === undefined ? null : <Th>{labels.stage}</Th>}
                  {labels.daysInStage === undefined ? null : (
                    <Th>{labels.daysInStage}</Th>
                  )}
                  {labels.action === undefined ? null : (
                    <Th>{labels.action}</Th>
                  )}
                </Tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <Tr>
                    <Td colSpan={columnCount}>
                      <EmptyState title={labels.empty} />
                    </Td>
                  </Tr>
                ) : (
                  rows.map((row) => (
                    <Tr
                      key={row.id}
                      data-pipeline-row={row.id}
                      data-pipeline-stale={
                        labels.stale && row.stale ? '' : undefined
                      }
                    >
                      <Td>
                        {/*
                         * ⛔ A NAME WITHOUT AN `href` IS NOT A LINK. Decision 182 ruling 6: the
                         * reader who cannot open the record never presses a control and gets
                         * refused. `<bdi>` because an Arabic name beside Latin columns is a bidi
                         * boundary.
                         */}
                        {row.onOpen ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={row.onOpen}
                            style={pipelineNameLink}
                            data-pipeline-name={row.id}
                          >
                            {row.ltr ? (
                              <Ltr>{row.name}</Ltr>
                            ) : (
                              <bdi>{row.name}</bdi>
                            )}
                          </Button>
                        ) : row.href ? (
                          /* The app's own link: a bare `<a>` loads the whole page again, and what
                             a screen keeps in memory (an unsaved form) goes with it. */
                          <Link
                            href={row.href}
                            prefetch={false}
                            style={pipelineNameLink}
                            data-pipeline-name={row.id}
                          >
                            {row.ltr ? (
                              <Ltr>{row.name}</Ltr>
                            ) : (
                              <bdi>{row.name}</bdi>
                            )}
                          </Link>
                        ) : (
                          <span
                            style={pipelineNamePlain}
                            data-pipeline-name={row.id}
                          >
                            {row.ltr ? (
                              <Ltr>{row.name}</Ltr>
                            ) : (
                              <bdi>{row.name}</bdi>
                            )}
                          </span>
                        )}
                        {/*
                         * ⚠️ THE QUIET LINE IS A SIBLING OF THE NAME, NOT INSIDE ITS LINK. A
                         * machine code inside the `<a>` would become part of the link's accessible
                         * name, so a row addressed by name would have to be addressed by «name +
                         * code» — which is exactly the shape five specs in this repository were
                         * found asserting a raw token through.
                         */}
                        {row.meta === undefined ? null : (
                          <span
                            style={pipelineRowMeta}
                            data-pipeline-meta={row.id}
                          >
                            <bdi>{drawnCell(row.meta)}</bdi>
                          </span>
                        )}
                      </Td>
                      {/*
                        `data-cell-label` — the column's own heading, on the cell. On a phone the
                        row is drawn as a CARD (`globals.css`) and the headings row is gone, so
                        each line of the card says what it is with the word the column already
                        carries. No second set of words.
                      */}
                      {row.cells.map((cell, i) => (
                        <Td
                          key={`${row.id}-${String(i)}`}
                          data-cell-label={columns[i] ?? ''}
                          data-cell-kind={columnKinds?.[i] ?? undefined}
                        >
                          {drawnCell(cell)}
                        </Td>
                      ))}
                      {labels.stage === undefined ? null : (
                        <Td data-cell-label={labels.stage}>{row.stage}</Td>
                      )}
                      {labels.daysInStage === undefined ? null : (
                        <Td
                          style={pipelineDaysCell}
                          data-cell-label={labels.daysInStage}
                        >
                          {row.daysInStage}
                          {/* The mark is a WORD. ⛔ Never colour alone, and ⛔ never a dot. */}
                          {labels.stale && row.stale ? (
                            <span
                              style={pipelineStaleMark}
                              data-pipeline-stale-mark=""
                            >
                              {labels.stale}
                            </span>
                          ) : null}
                        </Td>
                      )}
                      {labels.action === undefined ? null : (
                        <Td>
                          <div style={pipelineRowActions}>{row.action}</div>
                        </Td>
                      )}
                    </Tr>
                  ))
                )}
                {/* ⛔ AFTER the rows and INSIDE the same `<tbody>`: a totals line in its own
                    `<tfoot>` would be read by a screen reader as a separate table section, and it
                    is the last row of this one. */}
                {totals && rows !== null && rows.length > 0 ? (
                  <Tr variant="total" data-pipeline-totals="">
                    <Td>{totals.label}</Td>
                    {totals.cells.map((cell, i) => (
                      <Td
                        key={`totals-${String(i)}`}
                        numeric
                        data-cell-label={cell === '' ? '' : (columns[i] ?? '')}
                      >
                        {cell}
                      </Td>
                    ))}
                  </Tr>
                ) : null}
              </tbody>
            </Table>
            {busy ? (
              <div style={pipelineBusy}>
                <Spinner label={labels.busy} />
              </div>
            ) : null}
          </>
        )}
      </div>

      {/*
        THE LEGEND STAYS BELOW AND THE PAGING LEFT. A legend explains a mark the reader has just
        met in the rows, so it belongs after them; the range answers "how much is there", which
        is asked before. They were one block because they were both "the stuff under the table",
        which is a position rather than a reason.
      */}
      {/* ⚠️ AND THE WHOLE BAND GOES when neither legend has anything to say: an empty legend
          strip still costs its own `gap`, which is how a page ends up with one inexplicably
          larger space in it — the `--space-6` class this file's own header records. */}
      {loadError ||
      rows === null ||
      (!labels.staleLegend && !labels.orderLegend) ? null : (
        <div style={pipelineLegend} data-pipeline-legend>
          {labels.staleLegend ? <span>{labels.staleLegend}</span> : null}
          {labels.orderLegend ? <span>{labels.orderLegend}</span> : null}
        </div>
      )}

      {panel ? (
        <SidePanel
          open={panel.open}
          heading={panel.heading}
          closeLabel={panel.closeLabel}
          onClose={panel.onClose}
          footer={panel.footer}
          error={panel.error}
          testId={`${testId ?? 'pipeline'}-panel`}
        >
          {panel.children}
        </SidePanel>
      ) : null}
    </section>
  );
}

/** Re-exported so a screen can say «راكد» without reaching into the styles file. */
export { pipelineStaleMark as PIPELINE_STALE_MARK_STYLE };

/**
 * The stage a pipeline shows by default — «كل المفتوحين».
 *
 * A CONSTANT rather than each screen's own string, because it is the one stage key the piece
 * itself needs to be able to recognise and every staged screen will otherwise spell differently.
 */
export const PIPELINE_ALL_OPEN = 'ALL_OPEN';
