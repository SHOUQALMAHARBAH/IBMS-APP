import { webcrypto } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  closeVault,
  DRAFT_LIFE_MS,
  forgetDraft,
  keepDraft,
  keptDrafts,
  openVault,
  sweepOldDrafts,
  type Draft,
} from './draft-store';

Object.defineProperty(globalThis, 'crypto', { value: webcrypto });

const key = (n: number) => Buffer.alloc(32, n).toString('base64');
const draft = (over: Partial<Draft> = {}): Draft => ({
  path: '/leads',
  screen: 'العملاء المحتملون',
  form: 'عميل محتمل جديد',
  savedAt: Date.now(),
  values: [{ box: 'fullName', value: 'سناء الخطيب' }],
  withheld: false,
  ...over,
});
const stored = () =>
  Object.keys(localStorage).map((k) => `${k}=${localStorage.getItem(k)}`);

describe('unsaved typing that outlives a session (decision 253, ط١٥)', () => {
  beforeEach(() => {
    localStorage.clear();
    closeVault();
  });

  it('gives the same person back what he typed, and the browser holds no word of it', async () => {
    await openVault(key(1));
    await keepDraft('form-1', draft());
    expect(stored().join()).not.toMatch(/سناء|fullName|leads|form-1/);
    closeVault();
    await openVault(key(1));
    expect((await keptDrafts())[0]?.values).toEqual(draft().values);
  });

  it('⛔ another person sees nothing of it, not even that it is there, and it stays for its owner', async () => {
    await openVault(key(1));
    await keepDraft('form-1', draft());
    await openVault(key(2));
    expect(await keptDrafts()).toEqual([]);
    await openVault(key(1));
    expect(await keptDrafts()).toHaveLength(1);
  });

  it('⛔ nothing is written before the person’s key is in hand', async () => {
    await keepDraft('form-1', draft());
    expect(stored()).toEqual([]);
  });

  it('is gone when it is saved, and after a day whoever is looking', async () => {
    await openVault(key(1));
    await keepDraft('form-1', draft());
    await forgetDraft('form-1');
    expect(stored()).toEqual([]);
    await keepDraft('form-2', draft());
    closeVault();
    sweepOldDrafts(Date.now() + DRAFT_LIFE_MS - 60_000);
    expect(stored()).toHaveLength(1);
    sweepOldDrafts(Date.now() + DRAFT_LIFE_MS + 1);
    expect(stored()).toEqual([]);
  });
});
