'use client';

import { useMemo } from 'react';

import { Button, Stepper, type Step, type TabItem } from '../ui';
import { useLanguage } from '../../lib/i18n/language-context';
import type {
  FileTab,
  FileTabKind,
  JourneyStage,
  JourneyStep,
} from '../../lib/record-file/record-file-api';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  recordOwnerStyle,
  recordOwnerLabelStyle,
  recordTabStyle,
  recordTabActiveStyle,
  recordTabCountStyle,
  recordTabLinkStyle,
  recordTabStripStyle,
  recordJourneyStyle,
} from './record-file.styles';

/*
 * THE SHAPE EVERY RECORD'S FILE TAKES — owner decision 182 ruling 4, built as reusable pieces so
 * message 66 can apply it to the needs assessment, the RFQ and the quotation without a second
 * implementation.
 *
 * Ruling 4's own list: *«رأس (الاسم، الحالة، أهم معلومتين) · شريط الرحلة … · تبويبات بأعداد تعرض
 * السجلات نفسها · سجل النشاط»*, plus ruling 5's ONE primary «الخطوة التالية».
 *
 * ## ⛔ WHAT THIS DELIBERATELY DOES NOT DO
 *
 * It does not FETCH and it does not know a permission. The file read is the screen's
 * (`getCustomerFile` / `getOpportunityFile`), already gated per tab on the api, and the records
 * behind each tab are the sections the screen already mounts — each of which does its own gated
 * read and writes its own audit row. ⟶ A second path to those rows through this component would
 * be exactly the hole 182 ruling 6 is about.
 *
 * ## ⚠️ AND THE TABS SELECT A SECTION RATHER THAN LOADING ONE
 *
 * «تعرض السجلات نفسها» is satisfied by the sections that are already there; what was missing is
 * the COUNT on the tab, which is the fact a reader opens the file to learn. A tab that fetched
 * its own rows would be a third copy of a read two components already own.
 */

/** Every tab's heading, in one total map so a new kind is a compile error rather than a blank. */
const TAB_LABEL: Record<FileTabKind, TranslationKey> = {
  opportunities: 'oppListHeading',
  needs_assessments: 'customerNeedsAssessmentHeading',
  needs_assessment: 'customerNeedsAssessmentHeading',
  rfqs: 'rfqListHeading',
  quotations: 'quoteSectionHeading',
  comparison: 'comparisonHeading',
  consents: 'consHeading',
  documents: 'customerDocumentsHeading',
  activity: 'customerCrmHeading',
  /* Walk finding M19's four. ⛔ Each is the DESTINATION screen's own shipped nav word — no
     word is written here, which decision 180 ruling 1 does not authorise for a label. */
  policies: 'navPolicies',
  claims: 'navClaims',
  invoices: 'navInvoices',
  complaints: 'navComplaints',
  /*
   * ── owner message 66 §6: the needs assessment's and the RFQ's own files ───────────────────
   *
   * 🔴 AND THE TOTAL `Record` DID ITS JOB. Adding these two kinds to `FILE_TAB_KINDS` made this
   * file stop compiling until each had a word — which is the whole reason this map is a `Record`
   * over a closed union rather than a lookup with a fallback. ⚠️ Message 65 §4 shipped the
   * fallback shape once and it rendered a raw `screening_match` on a broker's home screen.
   *
   * ⛔ Both are SHIPPING headings: `navInsurancePrograms` «برامج التأمين» and `navInsurers`
   * «شركات التأمين», byte-identical. No Arabic was written for either.
   */
  insurance_programs: 'navInsurancePrograms',
  insurers: 'navInsurers',
};

/**
 * Each journey stage's word. ⛔ The SHIPPING headings, never written here.
 *
 * ⚠️ AND THE COMPILER CAUGHT TWO GUESSES. The first version named `quotationsHeading` and
 * `consentHeading`; the real keys are `quoteSectionHeading` and `consHeading`. Both maps are
 * TOTAL `Record`s over a closed union, which is what turned two invented key names into a build
 * failure rather than two blank tabs — the same mechanism `NOTIFICATION_LABEL_KEY` relies on.
 */
const STAGE_LABEL: Record<JourneyStage, TranslationKey> = {
  /*
   * 🔴 OWNER DECISION 204 RULING 4 — «عميل محتمل». ⛔ `navLeads` is the SHIPPING heading, as
   * every other row here is: the stage's word is the word the screen it opens already carries,
   * so the bar and the destination cannot disagree.
   */
  lead: 'navLeads',
  customer: 'navCustomers',
  needs_assessment: 'customerNeedsAssessmentHeading',
  opportunity: 'oppListHeading',
  rfq: 'rfqListHeading',
  quotations: 'quoteSectionHeading',
  comparison: 'comparisonHeading',
  recommendation: 'recSectionHeading',
  decision: 'cdSectionHeading',
  /* Walk finding M19's three, all shipped: «الوثائق», «المطالبات» and — measured, because
     there is no `navRenewals` key — `/renewal-cases`' own «حالات التجديد». */
  policy: 'navPolicies',
  claim: 'navClaims',
  renewal: 'renRenewalCases',
};

/**
 * THE TWO LABEL MAPS, REACHABLE BY A SCREEN AND NOT ONLY BY THE PIECES IN THIS FILE.
 *
 * ## ⚠️ WHY THEY ARE HOOKS RATHER THAN EXPORTED CONSTANTS
 *
 * `TAB_LABEL` and `STAGE_LABEL` hold translation KEYS, so turning one into a word needs `t`, and
 * `t` comes from a hook. Exporting the maps instead would put `t(STAGE_LABEL[step.stage])` in
 * every caller — and message 70 §5 has already paid for that shape SIX times, once per screen
 * that had declared its own `Stat` box. The maps stay private; what crosses the boundary is the
 * finished array.
 *
 * ⟶ `useJourneySteps` is what `JourneyBar` itself calls now, so a screen wearing `RecordPage` and
 * a screen still wearing the bar cannot disagree about a stage's word.
 */
export function useJourneySteps(journey: readonly JourneyStep[]): Step[] {
  const { t } = useLanguage();
  return useMemo<Step[]>(
    () =>
      journey.map((step) => ({
        label: t(STAGE_LABEL[step.stage]),
        state: step.state,
        /*
         * 🔴 «ومكتوب فيها «أُضيف مباشرة»» — OWNER DECISION 204 RULING 4.
         *
         * ⛔ ON THE SKIPPED STAGE ONLY. A note on every box would be decoration; this one is the
         * answer to «why is this stage grey and why can I not do anything about it».
         */
        note:
          step.state === 'skipped' ? t('journeyAddedDirectly') : undefined,
        // ⛔ `undefined`, not `''`: `Stepper` branches on the href being ABSENT to decide whether
        // the stage is a control at all, and an empty string is present.
        href: step.href ?? undefined,
        testId: `journey-${step.stage}`,
      })),
    [journey, t],
  );
}

/**
 * The counted tabs as `Tabs` wants them — for a screen wearing `RecordPage`.
 *
 * ⚠️ THE COUNT IS A NUMBER AND NEVER `null` HERE, which is the one difference from a settings tab:
 * `CountedTabs`' own header argues that a zero IS the information on a record file («this customer
 * has no needs assessment» is a fact a reader opened the file to learn), where a `SettingsPage`
 * tab holding a FORM passes `null` because a `0` beside it would read as «nothing ever happened».
 * Every `FileTab` carries a real count, so the distinction costs nothing here.
 */
export function useFileTabs(tabs: readonly FileTab[]): TabItem[] {
  const { t } = useLanguage();
  return useMemo<TabItem[]>(
    () =>
      tabs.map((tab) => ({
        key: tab.kind,
        label: t(TAB_LABEL[tab.kind]),
        count: tab.count,
      })),
    [tabs, t],
  );
}

/**
 * «الموظف المسؤول» — owner decision 183 rulings 2 and 4.
 *
 * ⛔ NOTHING RENDERS WHEN THE NAME IS ABSENT, and that is a real state rather than an edge case: a
 * `User` can be deactivated while the customers they signed up keep their `ownerUserId`. An id
 * would be noise, and a placeholder would have the system assert something untrue about who is
 * responsible for a named person's file.
 */
export function ResponsibleEmployee({ name }: { name: string | null }) {
  const { t } = useLanguage();
  if (!name) return null;
  return (
    <p style={recordOwnerStyle} data-responsible-employee={name}>
      <span style={recordOwnerLabelStyle}>
        {t('commonResponsibleEmployee')}
      </span>
      {/* `<bdi>` because an Arabic name beside a Latin label is a bidi boundary. */}
      <bdi>{name}</bdi>
    </p>
  );
}

/**
 * The journey bar — owner decision 182 ruling 4.
 *
 * ⚠️ IT IS `Stepper`, THE PIECE OWNER DECISION 166 RULING 7 MADE ONE. That ruling says «المسار» is
 * ONE component every staged screen reuses, so a second bar built here would be exactly what it
 * forbids — and `Stepper` already does the half that matters: a step with no `href` renders as a
 * `<span>` rather than a link, which is 182 ruling 6 for a path.
 */
export function JourneyBar({ journey }: { journey: readonly JourneyStep[] }) {
  const { t } = useLanguage();
  const steps = useJourneySteps(journey);
  return (
    <div style={recordJourneyStyle} data-record-journey>
      <Stepper
        steps={steps}
        pathLabel={t('commonNextStep')}
        stateLabels={{
          skipped: t('commonStageSkipped'),
          done: t('commonStageDone'),
          current: t('commonStageCurrent'),
          todo: t('commonStageTodo'),
        }}
      />
    </div>
  );
}

/**
 * The path part of an href, so a tab can tell «another screen» from «this one».
 *
 * ⚠️ THE QUERY IS WHAT MAKES THIS NECESSARY RATHER THAN A STRING COMPARE. Six of the customer
 * file's seven tabs carry `?customerId=…`, and the one that stays here carries nothing — so an
 * equality test against the whole href answers «elsewhere» for every tab including the one that
 * is not. ⛔ And not `new URL()`, which needs an origin these relative hrefs do not have.
 */
function pathOf(href: string): string {
  const cut = href.search(/[?#]/);
  return cut === -1 ? href : href.slice(0, cut);
}

/**
 * The counted tabs — owner decision 182 ruling 4, made to WORK by owner decision 197 ruling 1.
 *
 * ## 🔴 THEY WERE DEAD, ON THREE SCREENS, AND THE WALK SAYS SO IN HER OWN WORDS
 *
 * «الكاردز الي فيها ما بتفتح … لما اضغط عليها ما بصير شي» (walk §3 finding 3). Measured
 * 2026-12-12: every caller passed `onSelect={setActiveTab}` and **nothing read `activeTab`** —
 * so pressing a tab recoloured a button and did nothing else, on the first screen of the demo.
 *
 * ## ⟶ A TAB DOES WHAT ITS OWN `href` SAYS, WHICH IS RULING 1's OWN TEST
 *
 * The api already sends one per tab. A tab pointing at ANOTHER route is a LINK and navigates
 * there; a tab pointing at THIS route hands its kind to `onSelect`, and the screen opens that
 * pane. ⛔ No new permission code and no grant: the api gates each tab already, and a tab the
 * reader may not open never arrives (182 ruling 6).
 *
 * ## 🔴 AND IT IS NOT A `tablist` ANY MORE, WHICH IS THE A11Y HALF
 *
 * It carried `role="tablist"` with `role="tab"` on every child. Once most children are `<a>`
 * elements that LEAVE the page, that is a lie twice over: `aria-required-children` wants every
 * child of a tablist to be a tab, and a link that navigates is not a tab under any reading.
 * ⟶ A `<nav>` of links, with `aria-current` on the one pane-switching control when its pane is
 * open. ⚠️ The REAL tablist on these screens is `RecordPage`'s own pane strip, which is `Tabs`
 * and really does switch panes — two strips, and only one of them was ever a tablist.
 *
 * ⚠️ A ZERO IS RENDERED. On the home screen an empty source is omitted, because «0 things to do»
 * is noise; here the count IS the information — «this customer has no needs assessment» is a fact
 * a reader opened the file to learn. ⟶ What disappears is the tab for a permission they lack, and
 * those are two different absences.
 */
export function CountedTabs({
  tabs,
  active,
  onSelect,
  currentPath,
  label,
}: {
  tabs: readonly FileTab[];
  active: FileTabKind | null;
  onSelect: (kind: FileTabKind) => void;
  /** The route this screen is on — `/customers/cust-1`, with no query. */
  currentPath: string;
  /** Names the strip for a screen reader. ⛔ The primitive writes no Arabic of its own. */
  label: string;
}) {
  const { t } = useLanguage();
  if (tabs.length === 0) return null;
  return (
    <nav aria-label={label} style={recordTabStripStyle} data-record-tabs>
      {tabs.map((tab) => {
        const staysHere = pathOf(tab.href) === currentPath;
        const isActive = staysHere && tab.kind === active;
        const inside = (
          <>
            {t(TAB_LABEL[tab.kind])}
            {/* The count beside the heading, in DIGITS — the figure is the point of the tab. */}
            <span style={recordTabCountStyle}>{tab.count}</span>
          </>
        );

        /*
         * ANOTHER ROUTE ⟶ A LINK. Decision 182 ruling 6's own shape, and the reason a plain `<a>`
         * is right here rather than `Button`: a control that navigates should be openable in a
         * new tab, copyable and readable as a destination by a screen reader, none of which an
         * onClick handler on a button gives. ⚠️ `check:raw-controls` matches `<button` only, so
         * this costs that ratchet nothing.
         */
        if (!staysHere) {
          return (
            <a
              key={tab.kind}
              href={tab.href}
              style={recordTabLinkStyle}
              data-record-tab={tab.kind}
              data-record-tab-count={String(tab.count)}
            >
              {inside}
            </a>
          );
        }

        return (
          <Button
            key={tab.kind}
            aria-current={isActive ? 'true' : undefined}
            variant={isActive ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => onSelect(tab.kind)}
            style={isActive ? recordTabActiveStyle : recordTabStyle}
            data-record-tab={tab.kind}
            data-record-tab-count={String(tab.count)}
          >
            {inside}
          </Button>
        );
      })}
    </nav>
  );
}

/**
 * The ONE primary act — owner decision 182 ruling 5.
 *
 * ⛔ NOTHING RENDERS when `stage` is null, which the api decides: there is no next step, or this
 * reader lacks its permission. A primary button that refuses is worse than none — decision 170's
 * own lesson about a control over a list the holder cannot read.
 */
export function NextStepButton({
  stage,
  onStart,
}: {
  stage: JourneyStage | null;
  onStart: (stage: JourneyStage) => void;
}) {
  const { t } = useLanguage();
  if (!stage) return null;
  return (
    <Button
      variant="primary"
      onClick={() => onStart(stage)}
      data-record-next-step={stage}
    >
      {/* Her «الخطوة التالية» plus the stage's own shipping heading — ⛔ not a new sentence. */}
      {`${t('commonNextStep')}: ${t(STAGE_LABEL[stage])}`}
    </Button>
  );
}

/*
 * ⛔ THE `RecordFileFrame` COMPOSITE WAS HERE AND IS GONE — measured 2026-12-12, it had NO
 * CALLER. All four record screens import the four pieces by name (`ResponsibleEmployee`,
 * `JourneyBar`, `NextStepButton`, `CountedTabs`) and arrange them inside `RecordPage`'s own
 * slots, which is what decision 195 ruling 1's template requires: the head takes the owner as a
 * FACT and the one next step as `primaryAction`, so a component rendering all four in a fixed
 * vertical order cannot be used by any of them.
 *
 * ⚠️ IT SURFACED BECAUSE OF A COMPILE ERROR, NOT A SWEEP. `CountedTabs` gained `currentPath` and
 * `label`, and `tsc` named this as the one site missing them — a dead composite asking for two
 * new props to go on doing nothing. That is the `--space-6` class this repository already
 * records: a declaration nothing can see, doing nothing.
 *
 * ⛔ The four PIECES stay exported and are each live on all four screens. The file keeps its name
 * because it is where the record file's pieces live, and renaming it would move four imports to
 * say nothing new.
 */
