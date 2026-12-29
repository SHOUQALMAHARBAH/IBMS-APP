/**
 * What a demo run did, step by step, and how it ends.
 *
 * One bad row must not stop a run that is creating hundreds of good ones, so a step that fails is
 * kept and the run goes on. Module 11: it is no longer kept quietly. Every step that failed is
 * named when the run ends and the run ends with an error, because a demo that is missing a screen's
 * data looks the same as one that has it until somebody opens that screen.
 *
 * A refusal the product is RIGHT to give is declared where the step is written, by its code. It is
 * counted under its own name and does not fail the run; any other refusal of the same step does.
 */
export interface Tally {
  created: Record<string, number>;
  failed: Record<string, number>;
  /** Refusals that were declared beforehand, by step and code. */
  expected: Record<string, number>;
  errors: string[];
}

export function newTally(): Tally {
  return { created: {}, failed: {}, expected: {}, errors: [] };
}

export function bump(
  tally: Tally,
  bucket: 'created' | 'failed' | 'expected',
  key: string,
): void {
  tally[bucket][key] = (tally[bucket][key] ?? 0) + 1;
}

/** A refusal the step may meet and why that is right. */
export interface ExpectedRefusal {
  code: string;
  why: string;
}

/** Runs one step. It never throws: a failure is kept, named, and fails the run at its end. */
export async function attempt<T>(
  tally: Tally,
  key: string,
  fn: () => Promise<T>,
  expected: readonly ExpectedRefusal[] = [],
): Promise<T | undefined> {
  try {
    const result = await fn();
    bump(tally, 'created', key);
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // The code as the api sends it, so a sentence that only mentions the word is not a match.
    const met = expected.find((e) => message.includes(`"code":"${e.code}"`));
    if (met) {
      bump(tally, 'expected', `${key}: ${met.code}`);
      return undefined;
    }
    bump(tally, 'failed', key);
    tally.errors.push(`[${key}] ${message}`);
    return undefined;
  }
}

export interface FailedStep {
  step: string;
  times: number;
  /** The first one in full; the rest are in the run's report. */
  first: string;
}

const STEP_NAME = /^\[([^\]]+)\] /;

/** Each step that failed, once, with how often and what it said first. */
export function failedSteps(tally: Tally): FailedStep[] {
  const steps = new Map<string, FailedStep>();
  for (const line of tally.errors) {
    const step = STEP_NAME.exec(line)?.[1] ?? line.slice(0, 80);
    const seen = steps.get(step);
    if (seen) seen.times += 1;
    else {
      steps.set(step, {
        step,
        times: 1,
        first: line.replace(STEP_NAME, '').slice(0, 600),
      });
    }
  }
  // A step counted as failed and never worded is still named.
  for (const [step, times] of Object.entries(tally.failed)) {
    if (!steps.has(step)) steps.set(step, { step, times, first: '' });
  }
  return [...steps.values()];
}

/** Ends the run with an error that names every failed step. The runner prints it in full. */
export function assertEveryStepWorked(tally: Tally): void {
  const failed = failedSteps(tally);
  if (failed.length === 0) return;
  throw new Error(
    `The demo data is in place except for ${failed.length} step(s) that FAILED:\n` +
      failed
        .map((f) => `  - ${f.step} (${f.times} time(s)): ${f.first}`)
        .join('\n'),
  );
}
