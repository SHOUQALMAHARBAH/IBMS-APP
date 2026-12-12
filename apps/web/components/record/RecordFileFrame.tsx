'use client';

import { useMemo } from 'react';
import type { ReactNode } from 'react';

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
  customer: 'navCustomers',
  needs_assessment: 'customerNeedsAssessmentHeading',
  opportunity: 'oppListHeading',
  rfq: 'rfqListHeading',
  quotations: 'quoteSectionHeading',
  comparison: 'comparisonHeading',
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
          done: t('commonStageDone'),
          current: t('commonStageCurrent'),
          todo: t('commonStageTodo'),
        }}
      />
    </div>
  );
}

/**
 * The counted tabs.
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
}: {
  tabs: readonly FileTab[];
  active: FileTabKind | null;
  onSelect: (kind: FileTabKind) => void;
}) {
  const { t } = useLanguage();
  if (tabs.length === 0) return null;
  return (
    <div role="tablist" style={recordTabStripStyle} data-record-tabs>
      {tabs.map((tab) => {
        const isActive = tab.kind === active;
        return (
          <Button
            key={tab.kind}
            role="tab"
            aria-selected={isActive}
            variant={isActive ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => onSelect(tab.kind)}
            style={isActive ? recordTabActiveStyle : recordTabStyle}
            data-record-tab={tab.kind}
            data-record-tab-count={String(tab.count)}
          >
            {t(TAB_LABEL[tab.kind])}
            {/* The count beside the heading, in DIGITS — the figure is the point of the tab. */}
            <span style={recordTabCountStyle}>{tab.count}</span>
          </Button>
        );
      })}
    </div>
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

/** The frame, for a screen that wants all four at once. */
export function RecordFileFrame({
  ownerName,
  journey,
  tabs,
  active,
  onSelect,
  nextStep,
  onStart,
  children,
}: {
  ownerName: string | null;
  journey: readonly JourneyStep[];
  tabs: readonly FileTab[];
  active: FileTabKind | null;
  onSelect: (kind: FileTabKind) => void;
  nextStep: JourneyStage | null;
  onStart: (stage: JourneyStage) => void;
  children?: ReactNode;
}) {
  return (
    <>
      <ResponsibleEmployee name={ownerName} />
      <JourneyBar journey={journey} />
      <NextStepButton stage={nextStep} onStart={onStart} />
      <CountedTabs tabs={tabs} active={active} onSelect={onSelect} />
      {children}
    </>
  );
}
