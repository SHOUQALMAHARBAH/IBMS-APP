import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';
import {
  bestDirectoryMatch,
  canonicalCompanyName,
  canonicalEmail,
  canonicalPhone,
  canonicalReference,
  CONCLUSIVE_IDENTIFIERS,
  CORROBORATING_IDENTIFIERS,
  DIRECTORY_IDENTIFIERS,
  foldArabicOrthography,
  matchDirectoryCandidate,
  type DirectoryIdentity,
} from './insurance-company-directory-match.config';

/**
 * 🔴 OWNER DECISION 167/3 — the matcher that runs before an insurance company is registered.
 *
 * Her ruling names six identifiers and one rule about them: «الاسم وحده لا يكفي». This file
 * covers each identifier on its own, each spelling variant she named, the name-alone case
 * that must NOT be a match, and the blank-versus-blank case that must not be one either.
 */

/** A complete identity, so each test can vary exactly one field and nothing else drifts. */
const BASE: DirectoryIdentity = {
  name: 'Al Ahlia Insurance Company',
  nameAr: 'الشركة الأهلية للتأمين',
  nationalEstablishmentNo: '200012345',
  commercialRegistrationNo: '12345/2019',
  licenseNumbers: ['INS-77'],
  phone: '+962 6 500 1234',
  email: 'Info@Ahlia.example',
};

/** Shares nothing with BASE — the starting point for "only this one field agrees" tests. */
const STRANGER: DirectoryIdentity = {
  name: 'Zarqa Takaful',
  nameAr: 'الزرقاء للتكافل',
  nationalEstablishmentNo: '999888777',
  commercialRegistrationNo: '54321/2001',
  licenseNumbers: ['INS-02'],
  phone: '+962 6 400 0000',
  email: 'hello@zarqa.example',
};

describe('the identifier list is her list', () => {
  it('names all six, in her order', () => {
    expect([...DIRECTORY_IDENTIFIERS]).toEqual([
      'name',
      'nationalEstablishmentNo',
      'commercialRegistrationNo',
      'licenseNumber',
      'phone',
      'email',
    ]);
  });

  it('tiers them: three legal references decide, two contact details corroborate', () => {
    // CORRECTED after CI step 27. Was `it('treats every identifier but the name as able to
    // decide')`, asserting all five non-name identifiers were conclusive. That is what produced
    // 19 e2e failures on two different companies sharing a switchboard and a mailbox.
    expect([...CONCLUSIVE_IDENTIFIERS]).toEqual([
      'nationalEstablishmentNo',
      'commercialRegistrationNo',
      'licenseNumber',
    ]);
    expect([...CORROBORATING_IDENTIFIERS]).toEqual(['phone', 'email']);
    expect(CONCLUSIVE_IDENTIFIERS).not.toContain('name');
    expect(CONCLUSIVE_IDENTIFIERS).not.toContain('phone');
    expect(CONCLUSIVE_IDENTIFIERS).not.toContain('email');
  });

  it('every identifier is in exactly one tier, so a seventh cannot be forgotten', () => {
    const tiered = [
      'name',
      ...CONCLUSIVE_IDENTIFIERS,
      ...CORROBORATING_IDENTIFIERS,
    ];
    expect([...tiered].sort()).toEqual([...DIRECTORY_IDENTIFIERS].sort());
    expect(new Set(tiered).size).toBe(DIRECTORY_IDENTIFIERS.length);
  });
});

describe('foldArabicOrthography — the two classes she named', () => {
  it('folds ة to ه', () => {
    expect(foldArabicOrthography('الأهلية')).toBe(
      foldArabicOrthography('الأهليه'),
    );
  });

  it('folds أ and إ to ا', () => {
    expect(foldArabicOrthography('الأهلية')).toBe(
      foldArabicOrthography('الاهلية'),
    );
    expect(foldArabicOrthography('إسكان')).toBe(foldArabicOrthography('اسكان'));
  });

  it('folds آ and ٱ to ا as members of the same class (stated judgement)', () => {
    expect(foldArabicOrthography('آمنة')).toBe(foldArabicOrthography('امنة'));
    expect(foldArabicOrthography('ٱلتأمين')).toBe(
      foldArabicOrthography('التأمين'),
    );
  });

  it('removes tashkeel and tatweel, which are marks rather than variants', () => {
    expect(foldArabicOrthography('التَّأمين')).toBe(
      foldArabicOrthography('التأمين'),
    );
    expect(foldArabicOrthography('التـــأمين')).toBe(
      foldArabicOrthography('التأمين'),
    );
  });

  it('⛔ does NOT fold ى to ي — she named two classes, and this is a third', () => {
    // Pinned in the NOT-FOLDED direction so the omission stays visible. If she rules on it,
    // this is the line that fails and asks for the change — not a reader noticing months later.
    expect(foldArabicOrthography('الكبرى')).not.toBe(
      foldArabicOrthography('الكبري'),
    );
  });

  it('leaves a Latin name alone', () => {
    expect(foldArabicOrthography('Al Ahlia')).toBe('Al Ahlia');
  });
});

describe('canonicalCompanyName', () => {
  it('collapses case, punctuation and whitespace', () => {
    expect(canonicalCompanyName('  Al-Ahlia   Insurance Co. ')).toBe(
      'al ahlia insurance co',
    );
  });

  it('⛔ keeps word order — two companies are not one because their names are anagrams', () => {
    expect(canonicalCompanyName('الشرق للتأمين')).not.toBe(
      canonicalCompanyName('للتأمين الشرق'),
    );
  });

  it('is empty for a name with no usable characters', () => {
    expect(canonicalCompanyName('   ---   ')).toBe('');
  });
});

describe('canonicalReference', () => {
  it('ignores every separator a form permits', () => {
    expect(canonicalReference('12345/2019')).toBe('123452019');
    expect(canonicalReference('12345-2019')).toBe('123452019');
    expect(canonicalReference('12345 2019')).toBe('123452019');
  });

  it('maps Arabic-Indic digits to ASCII', () => {
    expect(canonicalReference('٠١٢٣٤٥')).toBe('012345');
  });

  it('maps extended Arabic-Indic digits to ASCII', () => {
    expect(canonicalReference('۰۱۲۳۴۵')).toBe('012345');
  });

  it('is empty for a reference with no digits', () => {
    expect(canonicalReference('n/a')).toBe('');
  });

  it('⛔ KEEPS LETTERS — two references differing only by a prefix must not collide', () => {
    /*
     * A latent false positive found by reading the fixture CI had just failed on. The first
     * version stripped every non-digit, so `NE1733` and `CR1733` both became `1733` and two
     * different companies compared equal. The e2e fixtures mint exactly this shape
     * (`unique('NE')`, `unique('CR')`, `unique('IL')`), and some registries issue it.
     */
    expect(canonicalReference('NE1733')).not.toBe(canonicalReference('CR1733'));
    expect(canonicalReference('IL-2019/1')).not.toBe(
      canonicalReference('NE-2019/1'),
    );
  });

  it('still ignores the separators around those letters', () => {
    expect(canonicalReference('NE-1733/2019')).toBe(
      canonicalReference('NE 1733 2019'),
    );
  });

  it('case-folds, so one typist’s lower case is not a different company', () => {
    expect(canonicalReference('ne1733')).toBe(canonicalReference('NE1733'));
  });

  it('⛔ a reference of LETTERS ONLY is unusable, so two placeholders do not agree', () => {
    // Keeping letters reopened blank-equals-blank in disguise: `n/a` and `N/A` would both fold
    // to `NA` and agree. A real reference contains a digit.
    expect(canonicalReference('N/A')).toBe('');
    expect(canonicalReference('NONE')).toBe('');
    expect(canonicalReference('TBD')).toBe('');
  });
});

describe('canonicalPhone', () => {
  it('treats +962 6 500 1234 and 06 500 1234 as the same subscriber', () => {
    expect(canonicalPhone('+962 6 500 1234')).toBe(
      canonicalPhone('06 500 1234'),
    );
  });

  it('treats the 00-prefixed international form the same way', () => {
    expect(canonicalPhone('00962 6 500 1234')).toBe(
      canonicalPhone('06 500 1234'),
    );
  });

  it('aligns a mobile in both forms too (a nine-digit NSN, not eight)', () => {
    // The case that proves the rule is not a fixed window: landline NSNs are 8 digits and
    // mobile 9, so one `slice(-n)` cannot serve both.
    expect(canonicalPhone('+962 79 123 4567')).toBe(
      canonicalPhone('079 123 4567'),
    );
  });

  it('keeps a short number whole rather than slicing it', () => {
    expect(canonicalPhone('12345')).toBe('12345');
  });

  it('⛔ does not strip a local number that merely begins 962', () => {
    // Nine digits or fewer is an NSN already, so the leading 962 is subscriber digits.
    expect(canonicalPhone('962123456')).toBe('962123456');
  });

  it('⛔ two different subscribers do not collide', () => {
    expect(canonicalPhone('+962 6 500 1234')).not.toBe(
      canonicalPhone('+962 6 500 4321'),
    );
  });
});

describe('canonicalEmail', () => {
  it('case-folds the whole address', () => {
    expect(canonicalEmail(' Info@Ahlia.example ')).toBe('info@ahlia.example');
  });
});

describe('matchDirectoryCandidate — each identifier alone', () => {
  it('🔴 the NAME alone is NOT a match (her rule, made structural)', () => {
    const verdict = matchDirectoryCandidate(
      { ...STRANGER, name: BASE.name, nameAr: BASE.nameAr },
      BASE,
    );
    expect(verdict.nameAgrees).toBe(true);
    expect(verdict.agreeing).toEqual(['name']);
    // The whole point: the name agreed, and it is still not the same company.
    expect(verdict.isMatch).toBe(false);
  });

  it('the name alone is not a match even through a folded spelling variant', () => {
    const verdict = matchDirectoryCandidate(
      { ...STRANGER, name: null, nameAr: 'الشركة الاهليه للتامين' },
      { ...BASE, nameAr: 'الشركة الأهلية للتأمين' },
    );
    // ⚠️ «للتأمين» vs «للتامين» differ by a hamza on the alef, which IS her أ/ا class.
    expect(verdict.nameAgrees).toBe(true);
    expect(verdict.isMatch).toBe(false);
  });

  for (const [label, field, value] of [
    [
      'the national establishment number',
      'nationalEstablishmentNo',
      '200012345',
    ],
    ['the commercial register', 'commercialRegistrationNo', '12345/2019'],
  ] as const) {
    it(`${label} alone IS a match`, () => {
      const verdict = matchDirectoryCandidate(
        { ...STRANGER, [field]: value },
        BASE,
      );
      expect(verdict.isMatch).toBe(true);
      expect(verdict.nameAgrees).toBe(false);
      expect(verdict.agreeing).toEqual([
        field === 'nationalEstablishmentNo'
          ? 'nationalEstablishmentNo'
          : field === 'commercialRegistrationNo'
            ? 'commercialRegistrationNo'
            : field,
      ]);
    });
  }

  it('the licence number alone IS a match', () => {
    const verdict = matchDirectoryCandidate(
      { ...STRANGER, licenseNumbers: ['INS-77'] },
      BASE,
    );
    expect(verdict.isMatch).toBe(true);
    expect(verdict.agreeing).toEqual(['licenseNumber']);
  });

  it('matches on ANY shared licence term, not only the first', () => {
    const verdict = matchDirectoryCandidate(
      { ...STRANGER, licenseNumbers: ['INS-99', 'INS-77'] },
      { ...BASE, licenseNumbers: ['INS-77', 'INS-12'] },
    );
    expect(verdict.agreeing).toEqual(['licenseNumber']);
  });

  it('matches a reference written with a different separator', () => {
    const verdict = matchDirectoryCandidate(
      { ...STRANGER, commercialRegistrationNo: '12345-2019' },
      BASE,
    );
    expect(verdict.isMatch).toBe(true);
  });
});

describe('matchDirectoryCandidate — what must not match', () => {
  it('two strangers do not match on anything', () => {
    const verdict = matchDirectoryCandidate(STRANGER, BASE);
    expect(verdict.agreeing).toEqual([]);
    expect(verdict.isMatch).toBe(false);
    expect(verdict.nameAgrees).toBe(false);
  });

  it('⛔ a blank never agrees with a blank, on any identifier', () => {
    const empty: DirectoryIdentity = {
      name: null,
      nameAr: null,
      nationalEstablishmentNo: null,
      commercialRegistrationNo: null,
      licenseNumbers: [],
      phone: null,
      email: null,
    };
    const verdict = matchDirectoryCandidate(empty, { ...empty });
    expect(verdict.agreeing).toEqual([]);
    expect(verdict.isMatch).toBe(false);
  });

  it('⛔ a reference with no digits does not agree with another one like it', () => {
    // Both canonicalise to '', which must not read as agreement.
    const verdict = matchDirectoryCandidate(
      { ...STRANGER, commercialRegistrationNo: 'n/a' },
      { ...BASE, commercialRegistrationNo: 'N/A' },
    );
    expect(verdict.agreeing).toEqual([]);
  });

  it('⛔ an unusable name does not agree with another unusable name', () => {
    const verdict = matchDirectoryCandidate(
      { name: '--', nameAr: null },
      { name: '**', nameAr: null },
    );
    expect(verdict.nameAgrees).toBe(false);
    expect(verdict.isMatch).toBe(false);
  });
});

describe('matchDirectoryCandidate — the name plus another identifier', () => {
  it('reports both, and is a match while the registry is silent', () => {
    /*
     * CORRECTED after CI step 27's second run. This spread `STRANGER`, which carries its own
     * establishment number, register and licence — all three DIFFERING from `BASE`. Under the
     * refutation rule that is three refutations against one name and one phone, and correctly
     * NOT a match. The case the corroborating tier exists for is the one where the registry says
     * nothing: a company known only by its name and a phone number.
     */
    const verdict = matchDirectoryCandidate(
      { name: BASE.name, phone: BASE.phone },
      BASE,
    );
    expect(verdict.agreeing).toEqual(['name', 'phone']);
    expect(verdict.refuting).toEqual([]);
    expect(verdict.isMatch).toBe(true);
  });

  it('⛔ and the SAME pair is refused once the registry disagrees', () => {
    // The other direction of the correction above, so the refutation cannot be lost again.
    const verdict = matchDirectoryCandidate(
      { ...STRANGER, name: BASE.name, phone: BASE.phone },
      BASE,
    );
    expect(verdict.agreeing).toEqual(['name', 'phone']);
    expect(verdict.refuting.length).toBeGreaterThan(0);
    expect(verdict.isMatch).toBe(false);
  });

  it('cross-compares the Latin and Arabic name fields', () => {
    // An office typing the Arabic name into `legalName` is ordinary, not an error.
    const verdict = matchDirectoryCandidate(
      { name: 'الشركة الأهلية للتأمين', phone: BASE.phone },
      BASE,
    );
    expect(verdict.nameAgrees).toBe(true);
  });
});

describe('bestDirectoryMatch', () => {
  it('is null when nothing matches', () => {
    expect(bestDirectoryMatch(STRANGER, [BASE])).toBeNull();
  });

  it('is null when only the name matches, however many candidates share it', () => {
    const sameName = { ...STRANGER, name: BASE.name };
    expect(bestDirectoryMatch(sameName, [BASE, { ...BASE }])).toBeNull();
  });

  it('prefers the candidate agreeing on more identifiers', () => {
    const weak = { ...STRANGER, phone: BASE.phone };
    const strong = {
      ...STRANGER,
      nationalEstablishmentNo: BASE.nationalEstablishmentNo,
      email: BASE.email,
      name: BASE.name,
    };
    const best = bestDirectoryMatch(BASE, [weak, strong]);
    expect(best?.candidate).toBe(strong);
    expect(best?.verdict.agreeing.length).toBe(3);
  });

  it('keeps the FIRST candidate on a tie, leaving the ordering to the query', () => {
    /*
     * CORRECTED after CI step 27 tiered the identifiers. This tied two candidates on `phone` and
     * on `email` — and neither is a match any more, so `bestDirectoryMatch` returned null and the
     * test was asserting a tie-break that never happened. It ties on two CONCLUSIVE references
     * now, which is a tie that can actually occur.
     */
    const a = {
      ...STRANGER,
      nationalEstablishmentNo: BASE.nationalEstablishmentNo,
      tag: 'a',
    };
    const b = {
      ...STRANGER,
      commercialRegistrationNo: BASE.commercialRegistrationNo,
      tag: 'b',
    };
    const best = bestDirectoryMatch(BASE, [a, b]);
    // Both really are matches of equal strength — otherwise there is no tie to break.
    expect(matchDirectoryCandidate(BASE, a).agreeing).toHaveLength(1);
    expect(matchDirectoryCandidate(BASE, b).agreeing).toHaveLength(1);
    expect(best?.candidate.tag).toBe('a');
  });

  it('is non-vacuous — it really does find a match when one exists', () => {
    const best = bestDirectoryMatch(BASE, [STRANGER, BASE]);
    expect(best).not.toBeNull();
    expect(best?.candidate).toBe(BASE);
  });
});

describe('🔴 the case CI step 27 refuted — contact details are not identity', () => {
  /*
   * REPRODUCED FROM THE REAL FAILURE, verbatim in shape. `insurance-company-registration.e2e-spec.ts`
   * and `company-administrator-invitation.e2e-spec.ts` register several companies whose fixtures
   * reuse one switchboard number and one contact mailbox. Nineteen tests failed with
   *
   *     agreeingIdentifiers: ["phone", "email"]   expected 409 to be 201
   *
   * and they were RIGHT: different legal names, different establishment numbers, different
   * commercial registers, different licence numbers. Two companies. A real corporate group does
   * this too.
   */
  const SHARED_CONTACT = {
    phone: '+962 6 500 1234',
    email: 'info@group.example',
  };

  it('two different companies sharing a phone AND an email are NOT a match', () => {
    const verdict = matchDirectoryCandidate(
      {
        name: 'Alpha Insurance',
        nationalEstablishmentNo: '111111111',
        commercialRegistrationNo: '111/2019',
        licenseNumbers: ['INS-11'],
        ...SHARED_CONTACT,
      },
      {
        name: 'Beta Insurance',
        nationalEstablishmentNo: '222222222',
        commercialRegistrationNo: '222/2019',
        licenseNumbers: ['INS-22'],
        ...SHARED_CONTACT,
      },
    );
    // Both contact details really did agree — this is not vacuous.
    expect(verdict.agreeing).toEqual(['phone', 'email']);
    expect(verdict.nameAgrees).toBe(false);
    expect(verdict.conclusive).toEqual([]);
    expect(verdict.isMatch).toBe(false);
  });

  it('the SAME company typed twice IS a match on its name plus one contact detail', () => {
    // The case her ruling is actually about, and the reason the corroborating tier exists at all
    // rather than contact details being dropped from the comparison.
    const verdict = matchDirectoryCandidate(
      { name: 'Al Ahlia Insurance Company', phone: SHARED_CONTACT.phone },
      { name: 'Al Ahlia Insurance Company', phone: SHARED_CONTACT.phone },
    );
    expect(verdict.nameAgrees).toBe(true);
    expect(verdict.conclusive).toEqual([]);
    expect(verdict.isMatch).toBe(true);
  });

  it('⛔ the name plus NO corroboration is still not a match', () => {
    const verdict = matchDirectoryCandidate(
      { name: 'Al Ahlia Insurance Company' },
      { name: 'Al Ahlia Insurance Company', phone: SHARED_CONTACT.phone },
    );
    expect(verdict.nameAgrees).toBe(true);
    expect(verdict.isMatch).toBe(false);
  });

  for (const [label, field, value] of [
    ['the establishment number', 'nationalEstablishmentNo', '111111111'],
    ['the commercial register', 'commercialRegistrationNo', '111/2019'],
  ] as const) {
    it(`${label} alone still decides, even with nothing else agreeing`, () => {
      const verdict = matchDirectoryCandidate(
        { name: 'Alpha Insurance', [field]: value },
        { name: 'Beta Insurance', [field]: value },
      );
      expect(verdict.nameAgrees).toBe(false);
      expect(verdict.conclusive).toEqual([field]);
      expect(verdict.isMatch).toBe(true);
    });
  }

  it('the licence number alone still decides', () => {
    const verdict = matchDirectoryCandidate(
      { name: 'Alpha Insurance', licenseNumbers: ['INS-11'] },
      { name: 'Beta Insurance', licenseNumbers: ['INS-11'] },
    );
    expect(verdict.conclusive).toEqual(['licenseNumber']);
    expect(verdict.isMatch).toBe(true);
  });
});

describe('🔴 a conclusive reference REFUTES — the case CI step 27 refuted twice', () => {
  /*
   * `insurance-company-registration.e2e-spec.ts`'s `validCompany()` holds the legal NAME, the
   * PHONE and the EMAIL constant across every registration and varies only the three registry
   * references. Seven tests failed on the tiered rule because the name and both contacts agreed.
   * They were right: all three registry references DISAGREED, which is evidence of ABSENCE.
   */
  const FIXTURE_SHAPE = {
    name: 'Test Insurance Company',
    nameAr: 'شركة تأمين للاختبار',
    phone: '+962790000001',
    email: 'company-RUN@example.test',
  };

  it('two registrations of that fixture shape are NOT a match', () => {
    const verdict = matchDirectoryCandidate(
      {
        ...FIXTURE_SHAPE,
        nationalEstablishmentNo: 'INAT1',
        commercialRegistrationNo: 'ICR1',
        licenseNumbers: ['CBJ-INS1'],
      },
      {
        ...FIXTURE_SHAPE,
        nationalEstablishmentNo: 'INAT2',
        commercialRegistrationNo: 'ICR2',
        licenseNumbers: ['CBJ-INS2'],
      },
    );
    // Non-vacuous: the name AND both contact details really did agree.
    expect(verdict.nameAgrees).toBe(true);
    expect(verdict.agreeing).toEqual(['name', 'phone', 'email']);
    // And all three registry references refute it.
    expect(verdict.refuting).toEqual([
      'nationalEstablishmentNo',
      'commercialRegistrationNo',
      'licenseNumber',
    ]);
    expect(verdict.isMatch).toBe(false);
  });

  it('ONE refuting reference is enough to veto a name-plus-contact match', () => {
    const verdict = matchDirectoryCandidate(
      { ...FIXTURE_SHAPE, nationalEstablishmentNo: 'INAT1' },
      { ...FIXTURE_SHAPE, nationalEstablishmentNo: 'INAT2' },
    );
    expect(verdict.nameAgrees).toBe(true);
    expect(verdict.refuting).toEqual(['nationalEstablishmentNo']);
    expect(verdict.isMatch).toBe(false);
  });

  it('⚠️ AGREEMENT BEATS REFUTATION — one company with a new register entry', () => {
    // A company re-registered in a new commercial register, or holding a later licence term, is
    // still one company. `licenseNumbers` is already an any-shared-number test for that reason.
    const verdict = matchDirectoryCandidate(
      {
        ...FIXTURE_SHAPE,
        nationalEstablishmentNo: 'INAT1',
        commercialRegistrationNo: 'ICR-OLD-1',
      },
      {
        ...FIXTURE_SHAPE,
        nationalEstablishmentNo: 'INAT1',
        commercialRegistrationNo: 'ICR-NEW-2',
      },
    );
    expect(verdict.conclusive).toEqual(['nationalEstablishmentNo']);
    expect(verdict.refuting).toEqual(['commercialRegistrationNo']);
    expect(verdict.isMatch).toBe(true);
  });

  it('⛔ A BLANK REFUTES NOTHING, exactly as it agrees with nothing', () => {
    const verdict = matchDirectoryCandidate(
      { ...FIXTURE_SHAPE, nationalEstablishmentNo: 'INAT1' },
      { ...FIXTURE_SHAPE },
    );
    expect(verdict.refuting).toEqual([]);
    // Nothing in the registry speaks, so the name plus a contact detail decides.
    expect(verdict.isMatch).toBe(true);
  });

  it('a refuting reference does NOT veto a conclusive AGREEMENT on another', () => {
    const verdict = matchDirectoryCandidate(
      { name: 'Alpha', licenseNumbers: ['L1'], commercialRegistrationNo: 'R1' },
      { name: 'Beta', licenseNumbers: ['L1'], commercialRegistrationNo: 'R2' },
    );
    expect(verdict.conclusive).toEqual(['licenseNumber']);
    expect(verdict.refuting).toEqual(['commercialRegistrationNo']);
    expect(verdict.isMatch).toBe(true);
  });
});

/**
 * 🔴 THE CALL SITE, GUARDED HERE BECAUSE ONLY AN api e2e REACHES IT AND THAT CANNOT RUN ON THIS HOST.
 *
 * Everything above tests the matcher. None of it can tell whether anything CALLS the matcher — so
 * deleting one line from `insurance-company-registration.service.ts` would leave 42 tests and the
 * cross-workspace code test all green, which is message 58's recorded shape: «a dictionary pin
 * cannot see a call site», and its twin, «a plant that fails to bite reads exactly like a guard
 * that works».
 *
 * `insurance-company-registration.e2e-spec.ts` is where the real refusal is proven, and the api e2e
 * dies here on the recorded db-test credential failure — so CI step 27 owns that half. This reads
 * SOURCE instead, so the call site is pinned on this machine and in CI step 8.
 *
 * ⚠️ COMMENT-FREE, because the service's own new comment NAMES the function it calls — the
 * comment-quotes-the-pattern class this repository has now hit seventeen times, and the reason
 * `email-gap-code.test.ts` and `transaction-form.spec.ts` both strip comments before matching.
 */
describe('the registration service actually calls the matcher', () => {
  const SERVICE = join(__dirname, 'insurance-company-registration.service.ts');
  const source = readFileSync(SERVICE, 'utf8');
  // Block and line comments blanked, newlines KEPT so a reported offset stays meaningful.
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');

  it('⛔ AND THE STRIPPER LEFT REAL CODE BEHIND — otherwise every assertion below is vacuous', () => {
    expect(code).toContain('async registerInsuranceCompany(');
    expect(code).toContain('tx.organization.create(');
  });

  it('imports the matcher', () => {
    expect(code).toMatch(
      /import \{ bestDirectoryMatch \} from '\.\/insurance-company-directory-match\.config'/,
    );
  });

  it('calls the directory check on the registration path', () => {
    expect(code).toMatch(
      /await this\.assertNotAlreadyInTheDirectory\(tx, dto\)/,
    );
    expect(code).toMatch(/bestDirectoryMatch\(/);
  });

  it('🔴 runs it BEFORE the organization is written, which is the whole point', () => {
    // A duplicate detected after the insert is a duplicate that exists.
    const check = code.indexOf('this.assertNotAlreadyInTheDirectory(tx, dto)');
    const create = code.indexOf('tx.organization.create(');
    expect(check).toBeGreaterThan(-1);
    expect(create).toBeGreaterThan(-1);
    expect(check).toBeLessThan(create);
  });

  it('runs it AFTER the three unique checks, so the better sentence wins', () => {
    /*
     * CORRECTED after CI step 27. This asserted the DIRECTORY check ran first, which was my
     * original order and my mistake: decision 90's sentence for a duplicate establishment number
     * names the number, the existing company and the remedy, and the e2e asserts the message
     * CONTAINS the number. Running mine first replaced a ratified sentence with a worse one.
     */
    const directory = code.indexOf(
      'this.assertNotAlreadyInTheDirectory(tx, dto)',
    );
    const uniques = code.indexOf('this.assertIdentifiersAreFree(tx, dto)');
    expect(directory, 'the directory check').toBeGreaterThan(-1);
    expect(uniques, 'the unique checks').toBeGreaterThan(-1);
    expect(uniques).toBeLessThan(directory);
  });
});
