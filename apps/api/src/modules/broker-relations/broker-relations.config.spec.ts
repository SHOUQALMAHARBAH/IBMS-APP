import { describe, expect, it } from 'vitest';
import {
  customerOwnerScope,
  relationshipEnd,
  windDownServiceEnd,
} from './broker-relations.config';
import { isCustomerVisibleTo } from '../../common/rbac-visibility.util';
import {
  buildBrokerListWhere,
  buildCoBrokerageWhere,
} from '../../repositories/broker-relations.repository';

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

/*
 * MODULE 13 LEFTOVER 4 — THE READER'S VISIBILITY MOVED FROM MEMORY INTO THE QUERY, AND IT IS THE
 * SAME SET. Every list of the module used to read up to 500 rows and then drop the ones whose
 * customer this reader may not see; a page cannot be cut or counted that way, so the rule is a
 * `where` now. These tests hold the `where` to `isCustomerVisibleTo`, row by row.
 */
describe('module 13 — the list filter sees exactly the customers `isCustomerVisibleTo` does', () => {
  const ROWS = [
    { id: 'r1', customer: { ownerUserId: 'sales-1', legalName: 'شركة النور' } },
    {
      id: 'r2',
      customer: { ownerUserId: 'sales-2', legalName: 'مؤسسة الأمل' },
    },
    {
      id: 'r3',
      customer: { ownerUserId: 'sales-1', legalName: 'Al Noor LLC' },
    },
    { id: 'r4', customer: { ownerUserId: 'sales-3', legalName: 'شركة النور' } },
  ];
  const actor = (id: string, codes: string[] = []) => ({
    id,
    permissions: new Set(codes),
  });
  const ACTORS = [
    actor('sales-1'),
    actor('sales-2'),
    actor('nobody-here'),
    actor('manager-1', ['customer.all-owners.read']),
    // Holding another all-owners code is not holding this one.
    actor('claims-1', ['claim.all-owners.read', 'policy.all-owners.read']),
  ];

  /** What the database would answer for the `customer` part of the filter. */
  const matches = (
    where: ReturnType<typeof buildBrokerListWhere>,
    row: (typeof ROWS)[number],
  ): boolean => {
    const owner = where.customer?.ownerUserId;
    return owner === undefined || owner === row.customer.ownerUserId;
  };

  it.each(ACTORS)(
    'reader $id: the rows the query keeps are the rows the in-memory rule kept',
    (reader) => {
      const where = buildBrokerListWhere({
        ownerUserId: customerOwnerScope(reader),
      });
      expect(
        ROWS.filter((row) => matches(where, row)).map((r) => r.id),
      ).toEqual(
        ROWS.filter((row) =>
          isCustomerVisibleTo({ ...row.customer, id: row.id }, reader),
        ).map((r) => r.id),
      );
    },
  );

  it('a reader of every customer is given NO owner condition, and anybody else exactly their own id', () => {
    expect(customerOwnerScope(ACTORS[3])).toBeNull();
    expect(buildBrokerListWhere({ ownerUserId: null })).toEqual({});
    expect(customerOwnerScope(ACTORS[0])).toBe('sales-1');
    expect(buildBrokerListWhere({ ownerUserId: 'sales-1' })).toEqual({
      customer: { ownerUserId: 'sales-1' },
    });
  });

  it('the search is the customer name, case-insensitive, and NARROWS the visible set — it never replaces the owner condition', () => {
    expect(
      buildBrokerListWhere({
        ownerUserId: 'sales-1',
        customerId: 'c-1',
        search: 'النور',
      }),
    ).toEqual({
      customerId: 'c-1',
      customer: {
        ownerUserId: 'sales-1',
        legalName: { contains: 'النور', mode: 'insensitive' },
      },
    });
  });

  it('«complete» and «incomplete» are one condition and its negation, on top of the same filter', () => {
    const filter = { ownerUserId: 'sales-1', search: 'النور' };
    const base = buildBrokerListWhere(filter);
    const complete = buildCoBrokerageWhere(filter, 'complete');
    const incomplete = buildCoBrokerageWhere(filter, 'incomplete');
    expect(buildCoBrokerageWhere(filter)).toEqual(base);
    expect(complete).toMatchObject(base);
    expect(incomplete).toMatchObject(base);
    expect(incomplete.NOT).toEqual({ AND: complete.AND });
    expect(complete.AND).toHaveLength(6);
  });
});
