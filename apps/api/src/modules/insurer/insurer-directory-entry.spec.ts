/**
 * 🔴 WALK FINDINGS A4 · A12 — ONE DIRECTORY ENTRY, AND WHETHER ITS KEY NAMES A CATALOGUE ROW.
 *
 * Her sentence: adding from the directory links the directory record and carries its data;
 * nothing retyped.
 *
 * ## ⛔ WHAT THIS SPEC IS FOR, AND WHAT IT IS NOT FOR
 *
 * `catalogued` must be decided by LOOKING THE KEY UP and never by what the key looks like.
 * `directoryKey` is `COALESCE("insurerMasterId", "canonicalName", 'unkeyed:' || "id")`, so a
 * UUID-shaped test would pass for every catalogued company and quietly mis-file the first office
 * whose canonical name key happened to look like one — a shape match standing in for an identity
 * check, which is exactly what message 76's `operator:release` row forbids.
 *
 * ⚠️ So the two tests that matter here are the pair: a key the registry HOLDS, and a key it does
 * NOT, both run through the same code path with the same shape of value.
 */

import { describe, expect, it } from 'vitest';
import { NotFoundException } from '@nestjs/common';

import { InsurerDirectoryService } from './insurer-directory.service';
import type { InsurerDirectoryRepository } from '../../repositories/insurer-directory.repository';
import type { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import type { InsurerMasterRepository } from '../../repositories/insurer-master.repository';

const ROW = {
  directoryKey: '6f1f4a6e-0e4a-4a1e-9c2f-0b6d9a7c1234',
  name: 'Jordan Insurance Company',
  nameAr: 'الشركة الأردنية للتأمين',
  structure: 'CONVENTIONAL' as const,
  companyPhone: '+96265000000',
  companyEmail: 'info@example.com',
  companyWebsite: 'https://example.com',
  companyCorrespondenceAddress: 'Amman',
  lines: [{ code: 'MOTOR', nameEn: 'Motor', nameAr: 'المركبات' }],
};

function build(opts: {
  row?: typeof ROW | null;
  masterExists: boolean;
}): InsurerDirectoryService {
  const directory = {
    /* ⚠️ `Promise.resolve`, not `async` — `@typescript-eslint/require-await` refuses an async
       function with no `await` in it, and CI caught both of these doubles by name. */
    findByKey: () => Promise.resolve(opts.row === undefined ? ROW : opts.row),
  } as unknown as InsurerDirectoryRepository;
  const lines = {} as unknown as InsuranceLineRepository;
  const masters = {
    findMaster: (id: string) =>
      Promise.resolve(opts.masterExists ? { id, legalName: ROW.name } : null),
  } as unknown as InsurerMasterRepository;
  return new InsurerDirectoryService(directory, lines, masters);
}

describe('the directory answers for one company', () => {
  it('🔴 reports `catalogued` TRUE only because the registry holds the key', async () => {
    const entry = await build({ masterExists: true }).get(ROW.directoryKey);
    expect(entry.catalogued).toBe(true);
    expect(entry.name).toBe(ROW.name);
    /* The Arabic name travels — walk finding ن٦'s class, which this message has paid for
       repeatedly: the Arabic was already stored and was being dropped by the reader. */
    expect(entry.nameAr).toBe(ROW.nameAr);
  });

  it('⛔ reports `catalogued` FALSE for the SAME shape of key when the registry does not hold it', async () => {
    /*
     * ⚠️ THE SAME KEY, byte for byte. If this answered `true`, the implementation would be
     * reading the key's shape rather than looking it up — and nothing else in this spec would
     * have caught that, because a catalogued company's key IS a uuid.
     */
    const entry = await build({ masterExists: false }).get(ROW.directoryKey);
    expect(entry.catalogued).toBe(false);
  });

  it('⚠️ carries the lines, because «nothing retyped» includes what the company writes', async () => {
    const entry = await build({ masterExists: true }).get(ROW.directoryKey);
    expect(entry.lines).toEqual([
      { code: 'MOTOR', nameEn: 'Motor', nameAr: 'المركبات' },
    ]);
  });

  it('⛔ refuses rather than answering null for a key that matches nothing', async () => {
    /*
     * An absent entry and an entry with every field empty are different facts, and the screen
     * prefills from this: a `null` would become a form silently filled with nothing.
     */
    await expect(
      build({ row: null, masterExists: false }).get('no-such-key'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
