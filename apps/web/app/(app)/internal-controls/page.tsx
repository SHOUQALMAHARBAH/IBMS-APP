'use client';

import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  getCombinedDutyActs,
  getSelfApprovalAudit,
  type CombinedDutyReport,
  type InternalControlsAuditReport,
} from '../../../lib/internal-controls/internal-controls-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { SettingsPage } from '../../../components/templates';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Note,
  Pipeline,
  ReportProvenance,
  SkeletonList,
  Table,
  Td,
  Th,
  Tile,
  Tiles,
  Tr,
} from '../../../components/ui';
import { recordNameText } from '../../../lib/audit-trail/record-name';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDateTime, formatNumber } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import {
  declaredActWords,
  makerCheckerEntityLabel,
  makerCheckerPairLabel,
} from '../../../lib/audit-trail/record-entity-types';
import { roleDisplayName } from '../../../lib/admin/role-display-name';
import { actionErrorText } from '../../../lib/i18n/action-error';

/*
 * WHAT WAS HERE, AND WHY IT IS GONE.
 *
 * `cell` / `head` / `leftCell` / `leftHead` were a table built by hand, THREE times over on one
 * screen — the declared-acts register, the violations list and the by-pair breakdown — each with
 * its own `min-width`, so a governance report an auditor reads scrolled sideways in three
 * independent ways. `Table`/`Th`/`Td` is the one that already existed.
 *
 * `Stat` was a local re-implementation of `Tile`, and it carried three things this product forbids
 * in writing: `opacity: 0.7` to mute its label (globals.css: the rendered colour is one no token
 * declared, and axe measures the blend), a hard-coded `border-radius: 8`, and a `margin`-based
 * section rhythm where the page frame now supplies one gap.
 *
 * `sectionStyle` with its `1.75rem` margins is replaced by `pageStackStyle`'s single gap, which is
 * what makes this screen's four blocks land on the same lines as every other screen's.
 *
 * Every value below is on the five-step spacing scale, and not one of them carries a colour
 * literal — the `#b91c1c` that used to colour the violations heading is gone with it.
 */
const declaredHeaderStyle: CSSProperties = {
  padding: 'var(--space-4)',
  display: 'grid',
  gap: 'var(--space-3)',
};

const loadingWrapStyle: CSSProperties = {
  padding: 'var(--space-4)',
};

/** An empty state inside a card already has the card's own outline, so it drops its dashed one. */
const emptyStateStyle: CSSProperties = {
  border: 'none',
  background: 'transparent',
};

const footNoteWrapStyle: CSSProperties = {
  padding: 'var(--space-4)',
};

const accessFlagStyle: CSSProperties = {
  marginInlineEnd: 'var(--space-2)',
};

const unlabelledStyle: CSSProperties = {
  fontFamily: 'var(--font-mono, monospace)',
  color: 'var(--ink-secondary)',
};

/*
 * ⛔ `mutedNoteStyle` WAS HERE AND IS GONE -- and that is a BEHAVIOUR question rather than a
 * tidy-up, which is why it was checked rather than deleted on sight (the recorded rule, earned
 * twice in message 70 when an unused import turned out to be a dropped loading state).
 *
 * It coloured the dormant marker on the old by-pair table at `--ink-secondary`. That marker is the
 * row's `meta` line now, and `pipelineRowMeta` is `--ink-secondary` -- the IDENTICAL token, read
 * off `design-system.styles.ts` rather than assumed. So the muted dormant note still renders muted;
 * what went is a screen stating a declaration the primitive already makes.
 */

export default function InternalControlsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  const [report, setReport] = useState<InternalControlsAuditReport | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /*
   * 🔴 THE DEFAULT TAB IS THE CONTROLS NOW (owner decision 197 ruling 1, message 71 item 5).
   *
   * Message 70 argued for `declared` first, and its argument was about a different screen: it
   * said the declared acts are «acts somebody actually performed, where the scan's own two panes
   * should normally find nothing». That was true when the other two panes were a list of
   * violations and a by-pair breakdown -- two tables of mostly zeroes.
   *
   * ⟶ There is ONE other pane now and it is not a table of zeroes: it is the REGISTER OF CONTROLS,
   * which answers «what does this office check, and is each one holding» whatever the scan found.
   * That is the question «مش مفهومة هاي الصفحة» is really asking, so it is what a reader lands on.
   * ⚠️ The declared acts keep their tab and their COUNT, so a reader sees «اعتمادات ذاتية معلنة ٣»
   * on the strip without opening it -- which is more than the old first position gave them.
   */
  const [tab, setTab] = useState('controls');
  /*
   * WHICH CONTROL'S DETAIL IS OPEN. ⛔ The KEY rather than the row, so a re-run of the audit
   * refreshes the open panel's contents instead of leaving a stale copy of a row on screen --
   * which is what holding the object would do, the scan being re-fetched by `runAudit`.
   */
  const [openControl, setOpenControl] = useState<string | null>(null);
  // Part 4 step 6 — the DECLARED acts, beside the scan for silent ones. Its own state and its own error,
  // because one failing must not blank the other: they answer different questions and a reviewer needs
  // whichever half still works.
  const [declared, setDeclared] = useState<CombinedDutyReport | null>(null);
  const [declaredError, setDeclaredError] = useState<string | null>(null);

  // Deliberately does not touch `busy` — a `useEffect` below calls this
  // directly on mount, and setting state synchronously at the top of an
  // effect-invoked function trips react-hooks/set-state-in-effect. The
  // "Run audit now" button manages `busy` itself around this call instead.
  const loadDeclared = useCallback(async () => {
    try {
      setDeclared(await getCombinedDutyActs());
      setDeclaredError(null);
    } catch (err) {
      setDeclared(null);
      setDeclaredError(
        actionErrorText(err, t, 'icDeclaredLoadError'),
      );
    }
  }, [t]);

  const load = useCallback(async () => {
    try {
      setReport(await getSelfApprovalAudit());
      setLoadError(null);
    } catch (err) {
      setReport(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'icRefusalAct', 'internal-controls.view')
          : actionErrorText(err, t, 'icRunError'),
      );
    }
  }, [t]);

  async function runAudit() {
    setBusy(true);
    try {
      await load();
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await loadDeclared();
    })();
  }, [user, loadDeclared]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  if (isLoading || !user) return null;

  const violationCount = report?.violations.length ?? 0;

  /*
   * ## 🔴 THE TWO PANES -- OWNER DECISION 197 RULING 1, MESSAGE 71 ITEM 5
   *
   * Her note on this screen is the harshest kind: «مش مفهومة هاي الصفحة بدها تصميم جديد كامل».
   * Message 70 put the screen on `SettingsPage` with THREE tabs, and recorded that a tab strip
   * over three tables is not a substitute for understanding it. It was right.
   *
   * ## WHAT MADE IT UNREADABLE, MEASURED RATHER THAN GUESSED
   *
   * The three tabs were the declared acts, a list of VIOLATIONS, and a by-pair BREAKDOWN -- and
   * the last two are the same subject split in half. A violation row named a record and a pair;
   * the breakdown row named the pair and its figures. So a reader asking the only question this
   * screen exists to answer — «is this control holding?» — had to read one table, hold a pair
   * label in their head, and find it in another.
   *
   * ## ⟶ SO THERE IS ONE REGISTER OF CONTROLS, AND A VIOLATION LIVES INSIDE THE CONTROL IT
   * ##   VIOLATES
   *
   * `report.byPair` IS the list of this office's controls: one row per maker/checker pair, each
   * carrying a STATE derived from facts the api already sends — `dormant`, `violationCount`, and
   * whether a database CHECK stands behind it. Pressing one opens its detail IN THE SIDE PANEL,
   * where its own violations are listed. ⛔ Nothing is computed that the server did not send.
   *
   * ## ⛔ AND TWO COLUMNS THE DESIGN ASKED FOR DO NOT EXIST IN THE DATA, WHICH IS REPORTED HERE
   * ##   RATHER THAN INVENTED
   *
   * An "owner" per control: measured, there is NONE. A maker/checker pair is a rule in the
   * schema, not an assignment — `MAKER_CHECKER_REGISTRY` carries no `ownerUserId` and no
   * responsible role, and the web's own `MAKER_CHECKER_PAIR_CODES` mirror is keyed by permission
   * couple with no entity on it, so it cannot even be joined to these rows. ⟶ What the data DOES
   * carry about «where does this control live» is the database CHECK constraint, and that is the
   * column shown. Naming a person would be asserting a fact nobody recorded.
   *
   * A "last test" per control: the scan is ONE run over every pair, so `generatedAt` is a single
   * value. ⟶ It is shown ONCE, through `ReportProvenance`, above the list. ⛔ A per-row date would
   * imply each control was tested separately, which is a false claim about how the scan works.
   *
   * ## ⚠️ AND THE DECLARED ACTS KEEP THEIR OWN TAB
   *
   * They are a REGISTER an auditor reads whole, not a property of one control — and though every
   * row names the CHECK constraint it excuses, a pair with no constraint (`dbCheckConstraint:
   * null`, app-enforced only) could not be joined, so folding them in would hide exactly those.
   * ⚠️ Their COUNT is on the strip, so a reader sees how many there are without opening it.
   */
  const tabs = [
    {
      key: 'controls',
      label: t('icControlsTab'),
      count: report === null ? null : report.byPair.length,
    },
    {
      key: 'declared',
      label: t('icDeclaredHeading'),
      /* ⚠️ The report's ROWS, not the report: the payload carries an office block beside them,
         and `tsc` named the difference. */
      count: declared?.rows.length ?? null,
    },
  ];

  /**
   * One control's state, from what the api actually sent.
   *
   * ⚠️ THE ORDER OF THE BRANCHES IS THE WHOLE OF IT. `dormant` is tested FIRST, because a pair
   * nothing writes to has `violationCount: 0` and would otherwise read «سليم» — a clean result on
   * a control that has never been exercised, which is the most flattering wrong answer this screen
   * could give. Its own `icNoWriter` sentence says why: «لا توجد شيفرة تطبيق تكتب في هذا النموذج
   * بعد».
   */
  function controlState(pair: {
    dormant: boolean;
    violationCount: number;
  }): { label: string; tone: 'neutral' | 'success' | 'danger' } {
    if (pair.dormant) return { label: t('icStateDormant'), tone: 'neutral' };
    if (pair.violationCount > 0)
      return { label: t('icStateBreached'), tone: 'danger' };
    return { label: t('icStateHolding'), tone: 'success' };
  }

  /*
   * Violations whose `(entityType, pairLabel)` matches NO control row -- see the guard in the
   * pane below. ⚠️ BOTH halves of the key, because `NeedsAssessment` carries three pairs on one
   * table and an entity-only match would file a reviewer/approver violation under the
   * creator/approver control.
   */
  const orphanViolations = (report?.violations ?? []).filter(
    (v) =>
      !(report?.byPair ?? []).some(
        (x) => x.entityType === v.entityType && x.pairLabel === v.pairLabel,
      ),
  );

  /* The control whose panel is open, re-read from the CURRENT report rather than held. */
  const openPair =
    openControl === null
      ? null
      : (report?.byPair.find(
          (x) => `${x.entityType}-${x.pairLabel}` === openControl,
        ) ?? null);

  return (
    <main style={pageStackStyle}>
      {/*
        * `SettingsPage` — owner decision 195 ruling 1. This was a `PageHeader` over THREE stacked
        * `Card`s and a row of figure tiles: the declared self-approval report, the scan's figures,
        * the violations table and the by-pair breakdown, one under the next on a 508-line page.
        *
        * ⚠️ The run-audit control stays in the header's actions, where it already was — it belongs
        * to the whole screen rather than to one pane, which is exactly what
        * `SettingsPage.createAction` is for.
        */}
      <SettingsPage
        title={t('icHeading')}
        description={t('icIntro')}
        createAction={
          <Button type="button" variant="primary" loading={busy} onClick={() => void runAudit()}>
            {busy ? t('icRunningButton') : t('icRunButton')}
          </Button>
        }
        tabs={tabs}
        activeTab={tab}
        onSelectTab={setTab}
        tabStripLabel={t('icHeading')}
      >
        {loadError ? <ErrorState title={loadError} /> : null}

        {tab === 'declared' ? (
          /*
            THE SELF-APPROVAL REPORT — the shipping gate for COMBINED mode, and the reason a
            control could be weakened at all. It is the FIRST tab: the silent-self-approval scan
            should always find nothing (the CHECK constraints refuse silent ones), whereas anything
            here is a real act somebody performed, and the more important half should not be behind
            a tab of zeroes.
          */
      <Card
        title={t('icDeclaredHeading')}
        description={t('icDeclaredIntro')}
        padded={false}
        style={{ overflow: 'visible' }}
      >
        <div style={declaredHeaderStyle} data-testid="declared-acts">
          {declaredError ? <ErrorState title={declaredError} /> : null}
          {/*
            THE HOOK IS ON THE SPAN, NOT ON `Note` — and the first version had it on BOTH, which is
            worth a line because nothing would have told me.

            `Note` declares its own props and does not take `data-testid`, so the one on the
            component was SILENTLY DROPPED: TypeScript exempts hyphen-containing JSX attributes
            from excess-property checking, so `data-anything` on any custom component type-checks
            and goes nowhere. The spec passed either way, which is exactly the problem — it passed
            because the span's hook was the only one in the DOM, so a reader of this file would
            have seen two and believed the wrong one was load-bearing.
          */}
          {declared ? (
            <Note tone="neutral" icon="users">
              <span data-testid="declared-office-mode">
                {declared.office.mode === 'COMBINED'
                  ? t('icDeclaredOfficeCombined')
                  : t('icDeclaredOfficeSegregated')}{' '}
                {declared.office.declaredAt
                  ? t('icDeclaredOfficeDeclaredBy', {
                      // `?? declaredByUserId` stood here and rendered A UUID when the
                      // name could not be resolved — the `?? id` fallback decision 48
                      // forbids by name, on the self-approval report. The api already
                      // sends the resolved name; a missing one reports NO NAME.
                      who: declared.office.declaredByName ?? t('commonNameNotResolved'),
                    })
                  : t('icDeclaredOfficeNeverDeclared')}
              </span>
            </Note>
          ) : null}
        </div>

        {declaredError ? null : declared === null ? (
          <div style={loadingWrapStyle}>
            <SkeletonList rows={2} label={t('icLoading')} />
          </div>
        ) : declared.rows.length === 0 ? (
          // "Nobody has done this" is a different claim from "the report could not be read", and the two
          // must not share a blank space.
          <div style={loadingWrapStyle}>
            <EmptyState
              title={t('icDeclaredEmpty')}
              style={emptyStateStyle}
              data-testid="declared-empty"
            />
          </div>
        ) : (
          <>
            <Table>
              <thead>
                <Tr>
                  <Th>{t('icDeclaredColWhen')}</Th>
                  <Th>{t('icDeclaredColWho')}</Th>
                  <Th>{t('icDeclaredColPair')}</Th>
                  <Th>{t('icDeclaredColRoles')}</Th>
                  <Th>{t('icDeclaredColReason')}</Th>
                </Tr>
              </thead>
              <tbody>
                {declared.rows.map((row) => (
                  <Tr
                    key={row.id}
                    data-testid={row.accessSelfReview ? 'declared-row-access' : 'declared-row'}
                  >
                    <Td>
                      {/* FLAGGED, not merely first: a position is something a reader re-sorts away.
                          A warning pill rather than a `<strong>`, because weight alone is the one
                          cue a reader scanning a column does not pick up — and this is the row the
                          whole report exists to put at the top. */}
                      {row.accessSelfReview ? (
                        <Badge tone="warning" style={accessFlagStyle}>
                          <span data-testid="access-flag">{t('icDeclaredAccessFlag')}</span>
                        </Badge>
                      ) : null}
                      {formatDateTime(row.at, language)}
                    </Td>
                    <Td>
                      {/*
                        No `?? id` fallback. `CombinedDutyAct.actor` is a REQUIRED relation, so
                        Prisma's default `onDelete: Restrict` applies and the actor cannot be deleted
                        out from under an act — and the single path that builds this row resolves every
                        distinct actor on the page. So the null branch is structurally impossible, and
                        a fallback for it would be dead code that displays a uuid: it never renders, so
                        nobody reads it, so nobody notices what it shows. Third instance of that class
                        — see `scripts/measurements/rendered-identifiers.py`.
                      */}
                      {row.actorName}
                    </Td>
                    {/*
                      🔴 OWNER DECISION 242 — THIS CELL READ «KYCRecord · KYCRecord_maker_checker_distinct»
                      AND THE NEXT ONE «COMPLIANCE_OFFICER»: an entity's member name, a database
                      constraint's name and a role's machine name, at a compliance officer and an
                      external auditor.

                      ⟶ The entity's own word and the two acts of the pair, which are the words the
                        controls tab already shows for the same pair; and each role by the name the
                        office gave it.

                      ⛔ AND NOTHING TECHNICAL IS KEPT ON A `title`. `docs/frontend-ux-directive.md`
                      keeps implementation detail to the system administrator's own tools, and this
                      screen's readers are whoever holds `internal-controls.view`. The constraint's
                      name stays on the wire, where the act and the rule are tied together.
                    */}
                    <Td data-declared-act="">
                      {(() => {
                        const words = declaredActWords(row);
                        return words === null
                          ? t('m18cDeclaredActUnnamed')
                          : `${t(words.entity)} · ${t(words.act)}`;
                      })()}
                    </Td>
                    <Td data-declared-roles="">
                      {row.roleNames.length === 0
                        ? '—'
                        : row.roleNames
                            .map(
                              (role) =>
                                roleDisplayName(role, t, language) ??
                                t('m18cRoleNameNotKept'),
                            )
                            .join(language === 'AR' ? '، ' : ', ')}
                      {row.hatAmbiguous ? ` — ${t('icDeclaredHatAmbiguous')}` : ''}
                    </Td>
                    <Td>{row.reason}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            {declared.truncated ? (
              <div style={footNoteWrapStyle}>
                <Note tone="warning" icon="alert">
                  {t('icDeclaredTruncated')}
                </Note>
              </div>
            ) : null}
          </>
        )}
      </Card>
        ) : null}

        {/*
          🔴 ONE REGISTER OF CONTROLS -- owner decision 197 ruling 1, message 71 item 5.

          This replaces TWO panes: a list of violations and a by-pair breakdown, which were the
          same subject split in half. A violation row named a record and a pair; a breakdown row
          named the pair and its figures -- so answering «is this control holding?» meant reading
          one table, holding a pair label in your head, and finding it in the other.

          ⟶ `report.byPair` IS the register. One row per control, a STATE on each, and its own
          violations in the panel behind it.

          ⛔ `stages: []`, `page/pageSize/total` fixed: this is the WHOLE registry, 18 rows,
          delivered in one payload. A paging line over a list the server never paginates would
          promise a page two that does not exist, and a stage strip over a registry would invent a
          progression through rules that have none.
        */}
        {tab === 'controls' ? (
          loadError ? null : report === null ? (
            <div style={loadingWrapStyle}>
              <SkeletonList rows={4} label={t('icLoading')} />
            </div>
          ) : (
            <>
              {/*
                WHAT THE SCAN DID, ONCE, ABOVE THE LIST -- and `generatedAt` with it. ⛔ NOT a
                per-row «last test» column: the scan is ONE run over every pair, so a date on each
                row would imply each was tested separately, which is a false claim about how this
                works. The figures are the scan's own, never recomputed here.
              */}
              {/* ⚠️ THE THREE ICONS AND THE TONE ARE THE ONES THESE TILES ALREADY SHIPPED WITH,
                  byte for byte -- nothing chosen here. The tiles moved pane; they did not change. */}
              <Tiles>
                <Tile
                  icon="layout"
                  value={formatNumber(report.pairsScanned, language)}
                  label={t('icPairsScanned')}
                />
                <Tile
                  icon="checklist"
                  value={formatNumber(report.totalRowsChecked, language)}
                  label={t('icColRowsChecked')}
                />
                <Tile
                  icon={violationCount === 0 ? 'check' : 'alert'}
                  tone={violationCount === 0 ? undefined : 'alarm'}
                  value={formatNumber(violationCount, language)}
                  label={t('icColViolations')}
                />
              </Tiles>
              <ReportProvenance kind="generatedAt" at={report.generatedAt} />

              {/*
                ⚠️ THE CLEAN SENTENCE IS NOT OPTIONAL, and it came back here with the pane it was
                in. Its own dictionary comment says why: «Zero violations is the EXPECTED result,
                not an absence of data: every pair is backed by a DB constraint. The copy has to
                read as a pass.» A register of rows all saying «سليم» with no sentence over it
                leaves a reader to add that up for themselves.
              */}
              {violationCount === 0 ? (
                <Note tone="info" icon="check" role="status">
                  {t('icClean')}
                </Note>
              ) : null}

              {/*
                🔴 THE ONE WAY THIS LAYOUT COULD LOSE A ROW, GUARDED.

                A violation is rendered inside the control it violates, matched on its entity AND
                its pair label. So a violation whose pair appears in no `byPair` row would render
                NOWHERE -- on a governance report an auditor reads -- and the separate table this
                design replaces could not lose one.

                The api builds both halves from ONE scan over ONE registry, so this should never
                fire. ⛔ But «cannot happen» relied on across a wire is exactly what this
                repository guards, and a compliance screen is the worst place to find out.
                ⟶ It SAYS SO, with a count and a next step. Nothing renders when the invariant holds.
              */}
              {orphanViolations.length > 0 ? (
                <Note tone="warning" icon="alert" role="alert">
                  {t('icOrphanViolations', {
                    count: formatNumber(orphanViolations.length, language),
                  })}
                </Note>
              ) : null}

              <Pipeline
                testId="ic-controls"
                stages={[]}
                selected=""
                onSelectStage={() => undefined}
                columns={[t('icColPair'), t('icColRowsChecked'), t('icColDbCheck')]}
                page={1}
                pageSize={report.byPair.length || 1}
                total={report.byPair.length}
                onPageChange={() => undefined}
                rows={report.byPair.map((pair) => {
                  const state = controlState(pair);
                  return {
                    id: `${pair.entityType}-${pair.pairLabel}`,
                    /*
                      THE CONTROL'S NAME IS THE ENTITY'S WORD. ⚠️ `PipelineRow.name` is a `string`,
                      so the dormant marker cannot ride in it -- it is the row's `meta` line, which
                      is a `ReactNode`. ⛔ And the raw `entityType` is the declared fallback for an
                      unlabelled one rather than a blank: `record-entity-types.test.ts` keeps the
                      map total, and a sixteenth pair would otherwise render an empty first column
                      between a green test and a deploy.
                    */
                    name:
                      makerCheckerEntityLabel(pair.entityType)
                        ? t(makerCheckerEntityLabel(pair.entityType)!)
                        : pair.entityType,
                    meta: pair.dormant ? (
                      <span title={t('icNoWriter')}>{t('icDormantNote')}</span>
                    ) : undefined,
                    onOpen: () => setOpenControl(`${pair.entityType}-${pair.pairLabel}`),
                    /* The STATE -- the column this screen did not have, and the reason it was
                       unreadable: it was derivable from two tables and stated in neither. */
                    stage: <Badge tone={state.tone}>{state.label}</Badge>,
                    cells: [
                      makerCheckerPairLabel(pair.entityType, pair.pairLabel) ? (
                        t(makerCheckerPairLabel(pair.entityType, pair.pairLabel)!)
                      ) : (
                        /*
                          🔴 WALK FINDING ن٦ — AN UNLABELLED PAIR PRINTED ITS FIELD NAMES.
                          This cell read «issuedByUserId (Policy) / checkedByUserId» to an Arabic
                          officer. ⚠️ Measured: eighteen of the nineteen pairs are labelled; the
                          unlabelled one is `PolicyChecking`'s SECOND control — the ISSUER against
                          the checker, beside «من أبرم الوثيقة / من دقّقها» which is the PLACER.

                          ⛔ ITS NAME IS NOT THE ENGINEER'S TO WRITE. «من أصدر الوثيقة / من دقّقها»
                          is one word away from the shipped sentence, and that one word is a label
                          — decision 180 ruling 1 gives refusals and errors, and decision 125
                          forbids composing a phrase out of two shipped halves. ⟶ Recorded in
                          `docs/questions-for-owner-after-77.md`.

                          ⟶ So the cell falls back to the ENTITY's own shipped Arabic name, and the
                            exact pair stays on the `title` for whoever is reading the schema. The
                            reader learns which control this is about; nobody invents a word.
                        */
                        <span title={pair.pairLabel} style={unlabelledStyle}>
                          {makerCheckerEntityLabel(pair.entityType)
                            ? t(makerCheckerEntityLabel(pair.entityType)!)
                            : t('atEntityTypeUnlabelled')}
                        </span>
                      ),
                      <>
                        {formatNumber(pair.rowsChecked, language)}
                        {/* OWNER DECISION 54 -- the one marker that can make an INCOMPLETE scan
                            read as a clean one, so it is a real sentence in both languages. */}
                        {pair.truncated ? ` ${t('icTruncatedNote')}` : ''}
                      </>,
                      /*
                        ⚠️ THIS COLUMN IS WHAT THE DATA HAS INSTEAD OF AN OWNER. A maker/checker
                        pair is a rule in the schema and carries no responsible person -- so what
                        it can honestly say is WHERE the control lives: a database CHECK that makes
                        the violation impossible, or the application alone.

                        🔴 AND IT USED TO ANSWER THAT WITH THE CONSTRAINT'S OWN NAME — WALK
                        FINDING Q3, PATTERN ن٦: «عمود «قيد قاعدة البيانات» يعرض أسماء برمجية
                        (`KYCRecord_maker_checker_distinct` · `PolicyChecking_maker_checker_distinct`…)».

                        ⟶ The column asks a YES/NO question — its own heading is «قيد قاعدة
                          البيانات» — and «نعم» / «لا» answers it exactly. ⛔ Both words are
                          SHIPPED (`commonYes` / `commonNo`); nothing is written here.

                        ⛔ AND «لا» REPLACES A DASH, which is the stronger half. A dash reads as
                        «no value»; this is a definite NO — the control exists in the application
                        and NOT in the database — and that is a fact a compliance officer needs
                        stated, not left blank (message 74 row 8's rule, met from the other side).

                        ⛔ THE CONSTRAINT'S NAME IS NOT SHOWN AT ALL. A database object's
                        identifier is implementation detail, which `docs/frontend-ux-directive.md`
                        reserves to the System/Security Administrator — ⚠️ and putting it behind a
                        role test here would be a NEW capability on a screen, which is the owner's
                        call rather than this row's.
                      */
                      pair.dbCheckConstraint ? t('commonYes') : t('commonNo'),
                    ],
                  };
                })}
                labels={{
                  name: t('icColEntity'),
                  /* The STATE column's heading. ⚠️ `labels.stage` present is what turns the
                     column ON -- `Pipeline`'s own mechanism, decided once in the labels. */
                  stage: t('icColRecord'),
                  empty: t('icNone'),
                  stripLabel: t('icControlsTab'),
                  terminalStripLabel: t('icControlsTab'),
                  stageStates: {
                    done: t('commonStageDone'),
                    current: t('commonStageCurrent'),
                    todo: t('commonStageTodo'),
                  },
                  busy: t('icLoading'),
                }}
                panel={{
                  open: openPair !== null,
                  heading:
                    openPair === null
                      ? ''
                      : makerCheckerEntityLabel(openPair.entityType)
                        ? t(makerCheckerEntityLabel(openPair.entityType)!)
                        : openPair.entityType,
                  closeLabel: t('commonClose'),
                  onClose: () => setOpenControl(null),
                  children:
                    openPair === null ? null : (
                      <>
                        {/*
                          THE CONTROL'S OWN VIOLATIONS -- which is the whole point of folding the
                          two panes into one: a violation is always a violation OF something, and
                          it used to be in a different table from the thing.

                          ⚠️ FILTERED BY BOTH halves of the key. `entityType` alone is not enough:
                          `NeedsAssessment` carries THREE pairs on one table (the registry forbids
                          treating them as interchangeable), so a filter on the entity would show a
                          reviewer/approver violation under the creator/approver control.
                        */}
                        <h3>{t('icControlViolationsInPanel')}</h3>
                        {report.violations.filter(
                          (v) =>
                            v.entityType === openPair.entityType &&
                            v.pairLabel === openPair.pairLabel,
                        ).length === 0 ? (
                          <Note tone="info" icon="check" role="status">
                            {t('icControlNoViolationsInPanel')}
                          </Note>
                        ) : (
                          <Table>
                            <thead>
                              <Tr>
                                <Th>{t('icColRecord')}</Th>
                                <Th>{t('icColUser')}</Th>
                              </Tr>
                            </thead>
                            <tbody>
                              {report.violations
                                .filter(
                                  (v) =>
                                    v.entityType === openPair.entityType &&
                                    v.pairLabel === openPair.pairLabel,
                                )
                                .map((v) => (
                                  <Tr key={`${v.entityId}-${v.makerField}`}>
                                    <Td>
                                      {recordNameText(
                                        t(
                                          makerCheckerEntityLabel(v.entityType) ??
                                            'atEntityTypeUnlabelled',
                                        ),
                                        v.recordName,
                                        t,
                                        language,
                                      )}
                                    </Td>
                                    {/* ⛔ THE NAME, never the uuid (item 1). `null` means the
                                        account is gone, and nothing renders rather than an id. */}
                                    <Td>{v.userName ?? '—'}</Td>
                                  </Tr>
                                ))}
                            </tbody>
                          </Table>
                        )}
                      </>
                    ),
                }}
              />
            </>
          )
        ) : null}
      </SettingsPage>
    </main>
  );
}
