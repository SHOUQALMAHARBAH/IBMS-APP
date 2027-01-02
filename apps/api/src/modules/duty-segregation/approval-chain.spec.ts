import { describe, expect, it } from 'vitest';
import { MAKER_CHECKER_REGISTRY } from '../../common/maker-checker-pairs.config';
import {
  APPROVAL_KINDS,
  NO_CHAIN_ON,
  requestKey,
  stageThatWaits,
  versionInForce,
} from './approval-chain.config';
import { differentPeople } from './approval-chain.service';

describe('ط١٢١ — the chain of approvals', () => {
  it('🔴 every maker/checker pair takes a chain, or is named with why not', () => {
    const offered = APPROVAL_KINDS.map((k) => k.constraint as string);
    const named = Object.keys(NO_CHAIN_ON);
    expect([...offered, ...named].sort()).toEqual(
      MAKER_CHECKER_REGISTRY.map((p) => p.dbCheckConstraint as string).sort(),
    );
  });

  it('the chain of a request is the one that stood when it was asked', () => {
    const at = (day: number) => ({
      createdAt: new Date(Date.UTC(2027, 0, day)),
    });
    const versions = [at(20), at(10), at(1)];
    expect(versionInForce(versions, at(15).createdAt)).toBe(versions[1]);
    expect(versionInForce(versions, at(20).createdAt)).toBe(versions[0]);
    expect(versionInForce([at(10)], at(5).createdAt)).toBeNull();
    // A row from before the system wrote the moment: as it was.
    expect(versionInForce(versions, null)).toBeNull();
  });

  it('the stage that waits is the first one nobody approved', () => {
    expect(stageThatWaits(1, [])).toBe(1);
    expect(stageThatWaits(3, [])).toBe(1);
    expect(stageThatWaits(3, [{ position: 1 }])).toBe(2);
    expect(stageThatWaits(3, [{ position: 1 }, { position: 2 }])).toBe(3);
  });

  it('a request asked again, or with other figures, is another request', () => {
    const kind = APPROVAL_KINDS.find((k) => k.figures.includes('amount'));
    if (!kind) throw new Error('no kind has an amount');
    const row = (day: number, amount: string) => ({
      id: 'r',
      [kind.askedAt]: new Date(Date.UTC(2027, 0, day)),
      amount,
    });
    const key = requestKey(kind, row(1, '5000.000'));
    expect(requestKey(kind, row(1, '5000.000'))).toBe(key);
    expect(requestKey(kind, row(2, '5000.000'))).not.toBe(key);
    expect(requestKey(kind, row(1, '5001.000'))).not.toBe(key);
  });

  it('⛔ a chain is refused where the office has no different person for each stage', () => {
    const holds = (roleId: string, ...people: string[]) =>
      people.map((userId) => ({ roleId, userId }));
    const office = [...holds('a', 'x', 'y'), ...holds('b', 'x')];
    expect(differentPeople(['a', 'b'], office)).toBe(true);
    expect(differentPeople(['b', 'a'], office)).toBe(true);
    expect(differentPeople(['a', 'a', 'b'], office)).toBe(false);
    expect(differentPeople(['c'], office)).toBe(false);
    expect(differentPeople([], office)).toBe(true);
  });
});
