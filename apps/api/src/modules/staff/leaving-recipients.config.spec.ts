import { describe, expect, it } from 'vitest';
import {
  CODED_WORK_KINDS,
  LEAVING_KIND_CODE,
  codedWork,
  movable,
} from './leaving-recipients.config';

const SARA = { id: 'sara', fullName: 'سارة' };
const OMAR = { id: 'omar', fullName: 'عمر' };
const about = (id: string, aboutUserId: string | null = null) => ({
  id,
  aboutUserId,
});

describe('who takes each of the four kinds', () => {
  it('names one code for each kind, and no code twice', () => {
    expect(CODED_WORK_KINDS).toHaveLength(4);
    expect(new Set(Object.values(LEAVING_KIND_CODE)).size).toBe(4);
  });

  it('nothing open asks for nobody, even where nobody holds the code', () => {
    const work = codedWork('screeningCases', [], []);
    expect([work.staysBecause, movable(work)]).toEqual([null, 0]);
  });

  it('nobody holds the code: the kind stays and says so', () => {
    const work = codedWork('calendarItems', [about('1')], []);
    expect([work.staysBecause, movable(work)]).toEqual(['NOBODY_HOLDS_IT', 0]);
  });

  it('the only reviewer is the person reviewed: it stays, for that reason', () => {
    const work = codedWork('accessReviews', [about('1', 'sara')], [SARA]);
    expect([work.staysBecause, work.recipients, movable(work)]).toEqual([
      'ONLY_THE_PERSON_REVIEWED',
      [],
      0,
    ]);
  });

  it('a second reviewer takes what is about the first', () => {
    const work = codedWork(
      'accessReviews',
      [about('1', 'sara'), about('2', 'someone')],
      [SARA, OMAR],
    );
    expect(work.staysBecause).toBeNull();
    expect(work.recipients).toEqual([SARA, OMAR]);
    expect(movable(work)).toBe(2);
  });
});
