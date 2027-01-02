import { describe, expect, it } from 'vitest';
import { UnprocessableEntityException } from '@nestjs/common';
import { refuseStopped } from './stopped-reference';
import {
  REFERENCE_LISTS,
  referenceListOf,
  theSystemRestsOn,
} from '../modules/provider/reference-list.config';

const BANK = { value: 'b-1', nameAr: 'بنك قديم' };
const CITY = { value: 'c-1', nameAr: 'مدينة قديمة' };

function refused(run: () => void) {
  try {
    run();
  } catch (err) {
    expect(err).toBeInstanceOf(UnprocessableEntityException);
    return (err as UnprocessableEntityException).getResponse();
  }
  return null;
}

describe('a stopped row is chosen nowhere, and kept where it stands', () => {
  it('refuses a new choice and names the row', () => {
    expect(refused(() => refuseStopped([BANK]))).toMatchObject({
      code: 'REFERENCE_ROW_IS_STOPPED',
      params: { الاسم: 'بنك قديم' },
    });
  });

  it('lets through what the record held before', () => {
    expect(refused(() => refuseStopped([BANK], [null, 'b-1']))).toBeNull();
    expect(refused(() => refuseStopped([]))).toBeNull();
  });

  it('refuses the new one beside an old one', () => {
    expect(refused(() => refuseStopped([BANK, CITY], ['b-1']))).toMatchObject({
      params: { الاسم: 'مدينة قديمة' },
    });
  });
});

describe('the lists', () => {
  it('thirteen, each once, and nothing else answers', () => {
    const lists = Object.values(REFERENCE_LISTS);
    expect(lists).toHaveLength(13);
    expect(new Set(lists).size).toBe(13);
    expect(referenceListOf('banks')).toBe('Bank');
    for (const other of ['Bank', 'toString', '__proto__', 'users', ''])
      expect(referenceListOf(other)).toBeNull();
  });

  it('the dinar and Jordan are the system’s own', () => {
    expect(theSystemRestsOn('Currency', 'JOD')).toBe(true);
    expect(theSystemRestsOn('Country', 'JO')).toBe(true);
    expect(theSystemRestsOn('Currency', 'USD')).toBe(false);
    expect(theSystemRestsOn('City', 'JO')).toBe(false);
  });
});
