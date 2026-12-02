'use client';

import type { CSSProperties, ReactNode } from 'react';

import { VISUALLY_HIDDEN } from './a11y.styles';
import type { DataAttributes } from './data-attributes';
import {
  stepCell,
  stepControl,
  stepCount,
  stepHub,
  stepItem,
  stepJoin,
  stepLabel,
  stepLink,
  stepNode,
  stepperList,
} from './design-system.styles';

/*
 * WHERE A RECORD IS IN ITS LIFE. Owner decision 183 ruling 5; the design system's own `Stepper`.
 *
 * Its README: *«done steps are filled brand-600 and joined by a brand line that grows in; the
 * current step is a ringed node with the amber hub pulsing slowly; later steps are hollow»*, and
 * *«Labels are the status words from the dictionary»*.
 *
 * ## ONE COMPONENT, TWO JOBS, AND OWNER DECISION 166 RULING 7 IS WHY
 *
 * 166/7 says «المسار» is ONE piece every staged screen reuses — ⛔ not a second staged-screen
 * layout. Two things in this product are a fixed path with a position on it:
 *
 *   * A STAGE BAR over a list, where each stage carries a COUNT and is a filter (the leads
 *     pipeline, decision 166). `count` and `onSelect` are for that.
 *   * A JOURNEY on one record, where each stage is done / current / not started and opens the
 *     thing itself (owner decision 182 ruling 4). `state` and `href` are for that.
 *
 * ⟶ They are the same shape — a fixed ordered path and a position on it — so they are one
 *   component. ⛔ Building a second would be exactly what 166/7 forbids.
 *
 * ## ⛔ THE STATE IS NOT DERIVED HERE
 *
 * The caller says which step is done, current or not started. This component cannot know: a
 * journey can SKIP a stage (a customer with an opportunity and no needs assessment is real), so
 * «everything before the current one is done» is false in the product. Deriving it here would
 * paint a stage green that never happened.
 *
 * ## ⚠️ AND A STEP THE READER CANNOT OPEN IS NOT A LINK
 *
 * Owner decision 182 ruling 6: a name renders as PLAIN TEXT when the reader lacks the permission
 * to open it, so nobody presses a control and gets refused. A step with no `href` and no
 * `onSelect` renders as a `<span>` — the same rule, on a path instead of a name.
 */

export type StepState = 'done' | 'current' | 'todo';

export interface Step {
  /** The stage's own word, from the dictionary. ⛔ Never written in this file. */
  label: string;
  state: StepState;
  /** A count beside the label — the stage-bar-over-a-list use. */
  count?: number;
  /** Where the step goes. Absent = not openable by this reader, so it is not a control. */
  href?: string;
  /** Selecting the stage as a filter, instead of navigating. */
  onSelect?: () => void;
  /** Hook for a test to find this step. */
  testId?: string;
}

export interface StepperProps extends DataAttributes {
  steps: readonly Step[];
  /**
   * Sentences naming the three states, for the screen reader. Each step announces its own state
   * in words — ⛔ a filled circle and a hollow one are the same circle to a reader who cannot see
   * them, and `aria-current` alone does not distinguish «done» from «not started».
   */
  stateLabels: Record<StepState, string>;
  /** Names the whole path, e.g. «مسار الفرصة». */
  pathLabel: string;
  style?: CSSProperties;
}

export function Stepper({ steps, stateLabels, pathLabel, style, ...dataAttributes }: StepperProps) {
  const list: CSSProperties = {
    ...stepperList,
    display: 'grid',
    gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))`,
    ...style,
  };
  return (
    <ol aria-label={pathLabel} style={list} {...dataAttributes}>
      {steps.map((step, i) => {
        const reached = step.state === 'done' || step.state === 'current';
        const inner: ReactNode = (
          <>
            {/* The join to the NEXT step, drawn from this one's node outward. */}
            {i === steps.length - 1 ? null : (
              <span
                aria-hidden="true"
                style={stepJoin(step.state === 'done')}
                data-join={step.state === 'done' ? 'done' : 'pending'}
              />
            )}
            <span style={stepNode(step.state)} data-node={step.state}>
              {/*
               * ⚠️ A COUNTED STEP SHOWS ITS COUNT IN THE NODE, AND THAT IS «الأرقام» IN DECISION
               * 166's OWN PHRASE «شريط مراحل بالأرقام».
               *
               * The approved mockup (`IBMS-DOC/demo/leads-pipeline-mockup-2026-11-26.html`) draws
               * each stage as its COUNT in large type above the stage word — ⛔ not an ordinal
               * with the count in brackets beside the label, which is what this rendered before.
               * The first version put `({count})` after the word and kept the ordinal, so a
               * stage box said «2 جديد (14)»: two numbers, one of which is the position in a path
               * a reader filtering a list does not care about, and the other the fact they opened
               * the screen for.
               *
               * ⛔ AND THE PARENTHETICAL IS GONE RATHER THAN KEPT BESIDE IT. One fact twice under
               * two labels is what decision 153 ruling 1 removed from the opportunity card.
               *
               * ⚠️ It is NOT `aria-hidden`, unlike the ordinal. The ordinal is decoration a screen
               * reader can do without; the count IS the information, so the stage control's
               * accessible name has to carry it.
               *
               * The journey-bar use is untouched: a journey step carries no `count`, so it still
               * shows the ordinal and the current step still shows the amber hub.
               */}
              {step.count !== undefined ? (
                <b data-step-count={String(step.count)} style={stepCount}>
                  {step.count}
                </b>
              ) : step.state === 'current' ? (
                /* The current step shows the amber hub instead of a number — the ONE looping
                   animation in the system, named as the single exception in the principles. */
                <span aria-hidden="true" style={stepHub} />
              ) : (
                <b aria-hidden="true">{i + 1}</b>
              )}
            </span>
            <span style={stepLabel(reached)}>{step.label}</span>
            <span style={VISUALLY_HIDDEN}>{stateLabels[step.state]}</span>
          </>
        );

        const current = step.state === 'current' ? 'step' : undefined;

        return (
          <li key={`${step.label}-${i}`} style={stepItem}>
            {step.onSelect ? (
              <button
                type="button"
                onClick={step.onSelect}
                style={stepControl}
                data-testid={step.testId}
                aria-current={current}
              >
                {inner}
              </button>
            ) : step.href ? (
              <a href={step.href} style={stepLink} data-testid={step.testId} aria-current={current}>
                {inner}
              </a>
            ) : (
              /* ⛔ NOT A CONTROL. Owner decision 182 ruling 6, applied to a path: a stage this
                 reader cannot open is plain text, so they never press it and get refused. */
              <span style={stepCell} data-testid={step.testId} aria-current={current}>
                {inner}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
