import { describe, expect, it } from 'vitest';
import {
  officeEvents,
  officeState,
  officeStateChangedAt,
} from './gate-office-view';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 25, 9, minute));
const sentAt = at(0);

describe('decision 222 ruling 1 — the office never sees «العرض جاهز»', () => {
  it('reads a prepared price as underwriting, and every other state as itself', () => {
    expect(officeState('QUOTATION_PREPARED')).toBe('UNDERWRITING');
    for (const state of [
      'NEW',
      'UNDER_REVIEW',
      'INFORMATION_REQUIRED',
      'UNDERWRITING',
      'QUOTATION_SENT',
      'SELECTED',
      'NOT_SELECTED',
      'DECLINED',
      'EXPIRED',
      'CANCELLED',
    ] as const) {
      expect(officeState(state)).toBe(state);
    }
  });

  it('a price prepared from underwriting leaves no event and does not move the time', () => {
    const events = [
      {
        fromState: 'NEW' as const,
        toState: 'UNDER_REVIEW' as const,
        occurredAt: at(1),
      },
      {
        fromState: 'UNDER_REVIEW' as const,
        toState: 'UNDERWRITING' as const,
        occurredAt: at(2),
      },
      {
        fromState: 'UNDERWRITING' as const,
        toState: 'QUOTATION_PREPARED' as const,
        occurredAt: at(30),
      },
    ];
    expect(officeEvents(events).map((e) => e.toState)).toEqual([
      'UNDER_REVIEW',
      'UNDERWRITING',
    ]);
    expect(officeStateChangedAt(events, sentAt)).toEqual(at(2));
  });

  it('a return for rework leaves no event and does not move the time either', () => {
    const events = [
      {
        fromState: 'NEW' as const,
        toState: 'UNDERWRITING' as const,
        occurredAt: at(2),
      },
      {
        fromState: 'UNDERWRITING' as const,
        toState: 'QUOTATION_PREPARED' as const,
        occurredAt: at(30),
      },
      {
        fromState: 'QUOTATION_PREPARED' as const,
        toState: 'UNDERWRITING' as const,
        occurredAt: at(40),
      },
    ];
    expect(officeEvents(events)).toHaveLength(1);
    expect(officeStateChangedAt(events, sentAt)).toEqual(at(2));
  });

  it('a price prepared straight from review reads as a move into underwriting', () => {
    const events = [
      {
        fromState: 'NEW' as const,
        toState: 'UNDER_REVIEW' as const,
        occurredAt: at(1),
      },
      {
        fromState: 'UNDER_REVIEW' as const,
        toState: 'QUOTATION_PREPARED' as const,
        occurredAt: at(30),
      },
    ];
    const shown = officeEvents(events);
    expect(shown[1]).toMatchObject({
      fromState: 'UNDER_REVIEW',
      toState: 'UNDERWRITING',
    });
    expect(shown.some((e) => e.toState === 'QUOTATION_PREPARED')).toBe(false);
  });

  it('the approved price arrives as a move out of underwriting, at its own time', () => {
    const events = [
      {
        fromState: 'NEW' as const,
        toState: 'UNDERWRITING' as const,
        occurredAt: at(2),
      },
      {
        fromState: 'UNDERWRITING' as const,
        toState: 'QUOTATION_PREPARED' as const,
        occurredAt: at(30),
      },
      {
        fromState: 'QUOTATION_PREPARED' as const,
        toState: 'QUOTATION_SENT' as const,
        occurredAt: at(50),
      },
    ];
    const shown = officeEvents(events);
    expect(shown[shown.length - 1]).toMatchObject({
      fromState: 'UNDERWRITING',
      toState: 'QUOTATION_SENT',
    });
    expect(officeStateChangedAt(events, sentAt)).toEqual(at(50));
  });

  it('with no move at all the time is the send', () => {
    expect(officeStateChangedAt([], sentAt)).toEqual(sentAt);
  });
});
