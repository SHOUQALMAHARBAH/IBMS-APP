import { describe, expect, it } from 'vitest';
import {
  assertEveryStepWorked,
  attempt,
  failedSteps,
  newTally,
} from './demo-seed-steps';

const refusedWith = (code: string) => () =>
  Promise.reject(
    new Error(`POST /x -> 422: ${JSON.stringify({ code, message: 'no' })}`),
  );
const HOLD = [{ code: 'KYC_SCREENING_HOLD_STANDS', why: 'nobody accepted it' }];

describe('a demo step that fails, fails aloud', () => {
  it('a run whose steps all worked ends quietly', async () => {
    const tally = newTally();
    expect(await attempt(tally, 'customer', () => Promise.resolve(7))).toBe(7);
    expect(tally.created).toEqual({ customer: 1 });
    expect(() => assertEveryStepWorked(tally)).not.toThrow();
  });

  it('goes on after a failure, then names every failed step once with its count', async () => {
    const tally = newTally();
    await attempt(tally, 'training', refusedWith('FORBIDDEN'));
    await attempt(tally, 'training', refusedWith('FORBIDDEN'));
    await attempt(tally, 'customer', () => Promise.resolve(1));
    await attempt(tally, 'legalHold', refusedWith('NO_CATEGORY'));
    expect(failedSteps(tally).map((f) => [f.step, f.times])).toEqual([
      ['training', 2],
      ['legalHold', 1],
    ]);
    expect(() => assertEveryStepWorked(tally)).toThrow(
      /2 step\(s\) that FAILED[\s\S]*training \(2 time\(s\)\): .*FORBIDDEN[\s\S]*legalHold/,
    );
  });

  it('a declared refusal is counted under its own name and does not fail the run', async () => {
    const tally = newTally();
    const step = refusedWith('KYC_SCREENING_HOLD_STANDS');
    expect(await attempt(tally, 'kycApprove', step, HOLD)).toBeUndefined();
    expect(tally.expected).toEqual({
      'kycApprove: KYC_SCREENING_HOLD_STANDS': 1,
    });
    expect(tally.failed).toEqual({});
    expect(() => assertEveryStepWorked(tally)).not.toThrow();
  });

  it('another refusal of the same step still fails it', async () => {
    const tally = newTally();
    await attempt(
      tally,
      'kycApprove',
      refusedWith('KYC_FILE_INCOMPLETE'),
      HOLD,
    );
    expect(() => assertEveryStepWorked(tally)).toThrow(/kycApprove/);
  });

  it('a sentence that mentions the declared code is not the refusal', async () => {
    const tally = newTally();
    await attempt(
      tally,
      'kycApprove',
      () => Promise.reject(new Error('KYC_SCREENING_HOLD_STANDS was not sent')),
      HOLD,
    );
    expect(() => assertEveryStepWorked(tally)).toThrow(/kycApprove/);
  });

  it('a line written by hand and a count with no line are both named', () => {
    const tally = newTally();
    tally.errors.push('[remittance] no finance actor');
    tally.errors.push('could not record a licence term for office-a');
    tally.failed.silent = 3;
    expect(failedSteps(tally).map((f) => f.step)).toEqual([
      'remittance',
      'could not record a licence term for office-a',
      'silent',
    ]);
  });
});
