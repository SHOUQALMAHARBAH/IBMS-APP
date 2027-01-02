import { describe, expect, it } from 'vitest';
import {
  linkOn,
  momentBegan,
  type DurationLink,
} from './duration-chain.config';

const at = (s: string) => new Date(s);
const NOW = at('2026-07-10T09:00:00.000Z');
const link = (
  days: number,
  from: string,
  to: string | null,
  status: DurationLink['status'] = to === null ? 'ACTIVE' : 'SUPERSEDED',
) => ({
  days,
  status,
  workflowState: null,
  effectiveFrom: at(from),
  effectiveTo: to === null ? null : at(to),
});
const CHAIN = [
  link(7, '2026-07-01T08:00:00.000Z', null),
  link(9, '2026-02-01T00:00:00.000Z', '2026-05-01T10:00:00.000Z'),
  link(5, '2026-05-01T10:00:00.000Z', '2026-07-01T08:00:00.000Z'),
];
const days = (chain: typeof CHAIN, when: string) =>
  linkOn(chain, at(when), NOW)?.days ?? null;

describe('owner decision 137 rule أ — the old with the old and the new with the new', () => {
  it('gives a matter the figure of the moment it began', () => {
    expect(days(CHAIN, '2026-03-01T12:30:00.000Z')).toBe(9);
    expect(days(CHAIN, '2026-05-01T09:59:59.999Z')).toBe(9);
    expect(days(CHAIN, '2026-05-01T10:00:00.000Z')).toBe(5);
    expect(days(CHAIN, '2026-07-01T07:59:59.000Z')).toBe(5);
    expect(days(CHAIN, '2026-07-09T12:30:00.000Z')).toBe(7);
  });

  it('gives a matter older than the chain its first link, which stands from the beginning', () => {
    expect(days(CHAIN, '2019-01-01T12:30:00.000Z')).toBe(9);
  });

  it('a matter dated by a day alone goes by the figure at the end of that day in Amman', () => {
    expect(momentBegan(at('2026-07-01'), NOW).toISOString()).toBe(
      '2026-07-01T20:59:59.999Z',
    );
    expect(momentBegan(at('2026-07-10'), NOW)).toEqual(NOW);
    expect(days(CHAIN, '2026-07-01')).toBe(7);
    expect(days(CHAIN, '2026-06-30')).toBe(5);
  });

  it('a stopped duration still answers for what began before it stopped, and for nothing after', () => {
    const stopped = [
      link(
        9,
        '2026-02-01T00:00:00.000Z',
        '2026-05-01T10:00:00.000Z',
        'INACTIVE',
      ),
    ];
    expect(days(stopped, '2026-04-30T12:30:00.000Z')).toBe(9);
    expect(days(stopped, '2026-05-02T12:30:00.000Z')).toBeNull();
  });

  it('a draft, and a stopped one whose last day nobody recorded, answer for nothing', () => {
    expect(
      days([link(3, '2026-01-01', null, 'DRAFT')], '2026-06-01T12:30:00.000Z'),
    ).toBeNull();
    expect(
      days(
        [link(3, '2026-01-01', null, 'INACTIVE')],
        '2026-06-01T12:30:00.000Z',
      ),
    ).toBeNull();
  });

  it('one that begins next month is not in force today', () => {
    expect(
      days([link(3, '2026-08-01', null)], '2026-07-10T08:00:00.000Z'),
    ).toBeNull();
  });
});
