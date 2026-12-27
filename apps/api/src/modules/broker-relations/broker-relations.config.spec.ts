import { describe, expect, it } from 'vitest';
import { relationshipEnd, windDownServiceEnd } from './broker-relations.config';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe('module 13 — art. 22/ي: until the contract ends or six months, whichever is first', () => {
  it('a contract ending BEFORE the six months is served until it ends', () => {
    expect(
      windDownServiceEnd({
        since: day('2027-01-10'),
        maxMonths: 6,
        policyEndsOn: day('2027-03-01'),
      }),
    ).toEqual({ servedUntil: day('2027-03-01'), endsBy: 'POLICY_END' });
  });

  it('a contract ending AFTER the six months is served for six months only', () => {
    expect(
      windDownServiceEnd({
        since: day('2027-01-10'),
        maxMonths: 6,
        policyEndsOn: day('2027-12-31'),
      }),
    ).toEqual({ servedUntil: day('2027-07-10'), endsBy: 'LEGAL_MAXIMUM' });
  });

  it('the boundary: a contract ending ON the six-month day is the legal maximum, and one day earlier is its own end', () => {
    expect(
      windDownServiceEnd({
        since: day('2027-01-10'),
        maxMonths: 6,
        policyEndsOn: day('2027-07-10'),
      }).endsBy,
    ).toBe('LEGAL_MAXIMUM');
    expect(
      windDownServiceEnd({
        since: day('2027-01-10'),
        maxMonths: 6,
        policyEndsOn: day('2027-07-09'),
      }).endsBy,
    ).toBe('POLICY_END');
  });

  it('a contract with no end date on record is served for the legal maximum', () => {
    expect(
      windDownServiceEnd({
        since: day('2027-01-10'),
        maxMonths: 6,
        policyEndsOn: null,
      }),
    ).toEqual({ servedUntil: day('2027-07-10'), endsBy: 'LEGAL_MAXIMUM' });
  });
});

describe('module 13 item 5 — the relationship ends when the last served policy ends, not at the leaving note', () => {
  it('ends on the latest served policy end, which is AFTER the day he left', () => {
    expect(
      relationshipEnd({
        leftOn: day('2027-02-01'),
        servedPolicyEnds: [day('2027-06-30'), day('2027-09-15')],
        remainingPolicies: 0,
      }),
    ).toEqual({ state: 'ENDS', on: day('2027-09-15') });
  });

  it('with no policy in force it ends the day he left', () => {
    expect(
      relationshipEnd({
        leftOn: day('2027-02-01'),
        servedPolicyEnds: [],
        remainingPolicies: 0,
      }),
    ).toEqual({ state: 'ENDS', on: day('2027-02-01') });
  });

  it('has NOT ended while he holds a policy on a line he did not leave', () => {
    expect(
      relationshipEnd({
        leftOn: day('2027-02-01'),
        servedPolicyEnds: [day('2027-06-30')],
        remainingPolicies: 1,
      }),
    ).toEqual({ state: 'CONTINUES' });
  });

  it('says it does not know when a served policy has no end date — never a guessed day', () => {
    expect(
      relationshipEnd({
        leftOn: day('2027-02-01'),
        servedPolicyEnds: [null],
        remainingPolicies: 0,
      }),
    ).toEqual({ state: 'UNKNOWN_POLICY_END' });
  });
});
