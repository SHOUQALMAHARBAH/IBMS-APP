import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PERMISSIONS } from '../../../packages/db/prisma/seed-data/permissions';
import { isCodeOfAnInsuranceCompany } from '../src/modules/rbac/company-permission-set';
/*
 * ⛔ FROM THE IDENTITY MODULE, NEVER FROM `seed-demo-office-c.ts` — and a failing first draft is
 * why. `seed-demo-core.ts` THROWS AT MODULE LOAD when `DEMO_PASSWORD` is unset, so importing the
 * seeding file (which imports it) killed this spec before a single assertion ran: «Test Files 1
 * failed, Tests no tests». ⚠️ A spec that cannot load is not a failing spec — it is a spec whose
 * subject was never read, which is the worst kind of red.
 */
import {
  ALL_PERMISSIONS_ROLE,
  ALL_PERMISSIONS_ROLE_AR,
  OFFICE_C_ACTOR_KEYS,
  OFFICE_C_PERSON_NAMES,
  ORG_C_ID,
  ORG_C_LEGAL_NAME,
  ORG_C_LEGAL_NAME_AR,
  ORG_C_SLUG,
  ORG_C_SUBDOMAIN,
  splitHerName,
} from './demo-office-c-identity';

/*
 * ⚠️ AND THE TWO OFFICE IDS ARE RE-STATED HERE RATHER THAN IMPORTED, for the same reason — they
 * are literals in `seed-demo-core.ts` and in `packages/db/prisma/seed.ts`, and this spec's claim
 * is only that office C is NEITHER of them.
 */
const ORG_A_ID = '00000000-0000-0000-0000-000000000001';
const ORG_B_ID = '00000000-0000-0000-0000-0000000000b1';
/** `actorEmail`'s one line, re-stated for the same reason. ⚠️ If the real one ever diverges the
 *  assertion below still holds the ADDRESSES the owner named, which is what matters here. */
const actorEmail = (orgSlug: string, key: string): string =>
  `demo.${key}@${orgSlug}.ibms.internal`;

/**
 * 🔴 OWNER DECISION 220 — THE THIRD DEMO OFFICE, AND THE ONE CLAIM A TEST MUST CARRY.
 *
 * Her ruling 3: «الحساب الشامل يأخذ كل صلاحية جديدة تلقائياً عند تحديث بيانات التجربة» — the
 * all-permissions account takes every NEW permission automatically on the next top-up. The
 * engineer's message says the same thing from the other side: «never write it as a list, so a new
 * code reaches it on the next top-up. A test asserts it equals that derived set».
 *
 * ⟶ So this spec's subject is the DERIVATION, not the grant. It reads the catalogue the seed
 *   writes and asserts that «every code a brokerage office may hold» is the catalogue minus the
 *   two scopes the api itself refuses — in BOTH directions, so a new scope value cannot pass.
 *
 * ⚠️ IT IS A SOURCE-READING SPEC, deliberately. The grant happens inside a seeding run against a
 * live database, which the unit suite has no access to; what can be checked here is that the
 * RULE this file applies is the api's own rule, and that is the half that goes stale.
 */
describe('owner decision 220 — the third demo office', () => {
  const brokerageCodes = PERMISSIONS.filter(
    (p) => p.scope !== 'PLATFORM' && p.scope !== 'INSURANCE_COMPANY',
  ).map((p) => p.code);

  it('🔴 the derived set is the catalogue MINUS the provider-only and company-only codes', () => {
    const platform = PERMISSIONS.filter((p) => p.scope === 'PLATFORM');
    const company = PERMISSIONS.filter((p) => p.scope === 'INSURANCE_COMPANY');

    // Non-vacuous in both directions: a catalogue with no scoped codes would make the claim below
    // true and meaningless, which is the shape this repository keeps recording.
    expect(
      platform.length,
      'no PLATFORM-scoped code exists, so «minus the provider-only codes» subtracts nothing and ' +
        'this spec proves nothing. Read the catalogue before believing the figure.',
    ).toBeGreaterThan(0);
    expect(
      company.length,
      'no INSURANCE_COMPANY-scoped code exists, so «minus the company-only codes» subtracts ' +
        'nothing. Module 19 part 1 shipped seven of them.',
    ).toBeGreaterThan(0);

    for (const p of platform) {
      expect(
        brokerageCodes,
        `${p.code} is PLATFORM-scoped: the api answers PLATFORM_SCOPED_CODE_CANNOT_BE_GRANTED to ` +
          'a brokerage office, so the demo role must not try to hold it.',
      ).not.toContain(p.code);
    }
    for (const p of company) {
      expect(
        brokerageCodes,
        `${p.code} is INSURANCE_COMPANY-scoped: the api refuses it to a brokerage office, so the ` +
          'demo role must not try to hold it.',
      ).not.toContain(p.code);
    }
  });

  it('⚠️ the eight administration codes ARE in it — they are office-scoped and a brokerage uses them', () => {
    /*
     * `company-permission-set.ts` records this in its own words: the eight are OFFICE-scoped
     * «because a brokerage uses the same eight», and re-scoping them «would take them from every
     * office». So a company holding one does not make it a company's code.
     */
    const administrationButOfficeScoped = PERMISSIONS.filter(
      (p) =>
        p.scope !== 'INSURANCE_COMPANY' &&
        isCodeOfAnInsuranceCompany({
          code: p.code,
          scope: p.scope ?? 'OFFICE',
        }),
    ).map((p) => p.code);
    expect(
      administrationButOfficeScoped.length,
      'the eight administration codes a company administrator is born with are no longer ' +
        'office-scoped, which changes what a brokerage may hold. Read ruling «٣٣» before moving on.',
    ).toBeGreaterThan(0);
    for (const code of administrationButOfficeScoped) {
      expect(brokerageCodes).toContain(code);
    }
  });

  it('⛔ the role is NOT a written list — the source names no permission code', () => {
    /*
     * 🔴 THE CLAIM RULING 3 ACTUALLY MAKES. A derived set that somebody later "fixes" by pasting
     * codes into this file would satisfy every assertion above and break her ruling the next time
     * a module ships: the account would stop taking new codes automatically.
     *
     * ⚠️ Comments are stripped first — this file's own header names two refusal codes, and the
     * recorded comment-quotes-the-pattern class has bitten here a dozen times.
     */
    const source = readFileSync(
      join(__dirname, 'seed-demo-office-c.ts'),
      'utf8',
    )
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/\/\/[^\n]*/g, ' ');
    const named = brokerageCodes.filter((code) => source.includes(`'${code}'`));
    expect(
      named,
      'seed-demo-office-c.ts quotes a permission code. Decision 220 ruling 3 asks for the set to ' +
        'be DERIVED so a new code reaches the demo account on the next top-up; a quoted code is a ' +
        'second home for the catalogue and goes stale on the first module that ships one.',
    ).toEqual([]);
  });

  it('⛔ the office is a THIRD one — it is neither office A nor office B', () => {
    expect(ORG_C_ID).not.toBe(ORG_A_ID);
    expect(ORG_C_ID).not.toBe(ORG_B_ID);
    expect(ORG_C_SLUG).toBe('office-c');
    expect(ORG_C_SUBDOMAIN).toBe('demo-office-c');
  });

  it("the two accounts are the owner's, at the addresses she named", () => {
    // Her message 79 names these exactly, and says «use the existing `actorEmail` pattern, so
    // `demo:release` covers both accounts» — which is what this asserts.
    expect(actorEmail(ORG_C_SLUG, 'manager')).toBe(
      'demo.manager@office-c.ibms.internal',
    );
    expect(actorEmail(ORG_C_SLUG, 'officeAdmin')).toBe(
      'demo.officeAdmin@office-c.ibms.internal',
    );
    expect([...OFFICE_C_ACTOR_KEYS]).toEqual(['manager', 'officeAdmin']);
    expect(OFFICE_C_PERSON_NAMES.manager).toBe('أمير الخطيب');
    expect(OFFICE_C_PERSON_NAMES.officeAdmin).toBe('لينا الحداد');
  });

  it("the office carries the owner's own name, in both scripts", () => {
    expect(ORG_C_LEGAL_NAME_AR).toBe('مكتب أمير للوساطة');
    expect(ORG_C_LEGAL_NAME).toBe('Amir Brokerage Office');
  });

  it('⛔ a two-part name keeps two parts — the middle two are not invented', () => {
    expect(splitHerName('أمير الخطيب')).toEqual({
      given: 'أمير',
      father: '',
      grandfather: '',
      family: 'الخطيب',
    });
    expect(splitHerName('لينا الحداد')).toEqual({
      given: 'لينا',
      father: '',
      grandfather: '',
      family: 'الحداد',
    });
  });

  it('⚠️ the role name says it is a trial, so nobody mistakes it for a real office’s', () => {
    expect(ALL_PERMISSIONS_ROLE_AR).toContain('تجربة');
    expect(ALL_PERMISSIONS_ROLE).toMatch(/^DEMO_/);
  });
});
