import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ENUM_LABEL, isDeclaredTransactionPattern } from './enum-labels';
import { LANGUAGES, lookupOptional } from './translations';

/**
 * OWNER DECISION 59 — THE DECLARED VOCABULARIES, AS A TEST.
 *
 * Group 4 found ten sites rendering a declared value AS STORED. Five turned out to be pure
 * oversight — a complete bilingual label map already shipped and the screen simply did not
 * reach for it — and one needed her word. This file holds the two properties that neither
 * the compiler nor `raw-stored-values.py` can see.
 *
 * (1) TOTALITY AGAINST THE API'S OWN VOCABULARY. `satisfies Labels<Union>` makes the web map
 *     total over the WEB union, which is a hand-copied mirror of a Prisma enum — so the
 *     compiler proves the two halves of the web agree and says nothing about whether the web
 *     union still matches the database. A seventh `ConsentPurpose` member would type-check
 *     perfectly here and render `undefined` on `/consent`. So the members are PARSED out of
 *     `schema.prisma` and the api's own DTO rather than restated: a member added there fails
 *     this spec by name on the commit that adds it, which is the only moment anybody knows
 *     which word is owed. Same argument as `record-entity-types.test.ts` one directory over.
 *
 * (2) HER WORD HAS ONE HOME AND ONE CONSUMER. Decision 59 changed the VALUE of
 *     `matchStatusPending` rather than adding a second key, on her reasoning that «مستبعد»
 *     and «مؤكَّد» are verdicts so the trio must read as one family. A second key carrying
 *     the same Arabic, or a screen carrying it as a literal, would undo that silently — the
 *     «التعديلات»/«الملحقات» divergence class, which is what her walk reported.
 *
 * WHAT THIS DOES NOT CLAIM. It does not check that a label is the RIGHT word; that is the
 * owner's, and decision 94 governs it. It checks that every member HAS one and that one
 * member has exactly one.
 */

const WEB = join(__dirname, '../..');
const SCHEMA = join(WEB, '../../packages/db/prisma/schema.prisma');
const API = join(WEB, '../api/src');

/** Her word, by decision 59. Written once here so the assertions below cannot drift apart. */
const PENDING_AR = 'لم يُبَتَّ فيه';

function schemaEnumMembers(name: string): string[] {
  const source = readFileSync(SCHEMA, 'utf8');
  const block = new RegExp(`enum ${name} \\{([^}]*)\\}`).exec(source);
  if (!block) throw new Error(`enum ${name} not found in schema.prisma`);
  return (
    block[1]
      .split('\n')
      // `///` doc comments sit between members in this schema — a member named only in
      // prose must not read as declared.
      .map((line) => line.replace(/\/\/.*$/, '').trim())
      .filter((line) => /^[A-Z][A-Z0-9_]*$/.test(line))
      .sort()
  );
}

describe('owner decision 59: every declared vocabulary the screens render has a word', () => {
  /*
   * THE NON-VACUITY FLOOR FIRST. Every totality assertion below compares a map's keys against
   * a PARSED set, and an empty parsed set makes "every member is worded" vacuously true — the
   * clean-nothing shape this repository has paid for repeatedly. A parser that stops matching
   * must fail here rather than report four clean results.
   */
  it('parses a real member set out of the schema for each enum under test', () => {
    for (const [name, expected] of [
      // 6 -> 7: KEEPING_RECORDS_LONGER, module 11 (longer keeping needs the customer's consent).
      ['ConsentPurpose', 7],
      ['CustomerStatus', 4],
      ['SlaDurationUnit', 5],
      ['SlaSourceType', 5],
      /*
       * 🔴 ADDED 2026-11-14, AND IT WAS A REAL HOLE RATHER THAN AN OVERSIGHT WORTH A SHRUG.
       *
       * `ENUM_LABEL.InteractionChannel` was not under test, and `satisfies Labels<string>` keys
       * it on `string` — so it enforces nothing about COVERAGE. OWNER DECISION 133 §3 ruling 2
       * adds a thirteenth member, `WRITTEN_NOTICE`, and without this the member would have
       * shipped with NO label: `/crm`'s channel select would have rendered a blank option, and
       * `t()` on a missing key returns the key itself.
       *
       * Measured before adding it: the map had 12 keys for 12 members, so the parity held today
       * and this is not a ratchet on a broken state.
       */
      ['InteractionChannel', 13],
      /*
       * 🔴 ADDED 2026-11-16, AND IT WAS A LIVE DEFECT RATHER THAN A PRECAUTION.
       *
       * `ENUM_LABEL.DocumentCategory` was `satisfies Labels<string>` — keyed on `string`, so it
       * enforced NOTHING about coverage, the identical hole `InteractionChannel` had. Measured
       * before adding it: **13 keys for 16 members**, and `translate()` returns `undefined` for a
       * missing key, so React rendered NOTHING. **7 of 15 `Document` rows on dev showed a BLANK
       * category cell** — on `/documents`, `/audit-trail`, `PolicySection` and `EntitySearch`.
       *
       * ⚠️ So this is NOT a ratchet on a healthy parity: it goes in together with OWNER DECISION
       * 148's three words, which are what make it passable at all.
       */
      /* 16 -> 17: OWNER DECISION 142 stores an issued certificate, so `DocumentCategory`
       * gains `CERTIFICATE_OF_INSURANCE`, and OWNER DECISION 148 gives it its word. The
       * floor follows the schema; the totality assertion below is what proves coverage. */
      /* 17 -> 19: OWNER DECISION 215 stores an insurer's Word form and an agreement's signed
       * copy in the same store, each under its own category. */
      /* 19 -> 20: MODULE 6 stores an insurer's stamped cover note in the same store, under its
       * own category (`COVER_NOTE`), served by its own route. */
      /* 20 -> 22: MODULE 10 item 11 — a claim's uploaded paper and its medical paper, each read
       * through the claim's own routes. */
      /* 22 -> 25: MODULE 13 — the papers of a customer's relationship with a broker, of a
       * co-brokerage agreement, and the consent to hand a contract over, each read through its
       * own routes. */
      /* 25 -> 26: MODULE 3 item 5 — a customer's medical report, read through its own route. */
      /* 26 -> 29: MODULE 15 part 3 — the notification officer's non-objection paper, the yearly
       * risk assessment report, and the filled copy of the Unit's form, each read through its
       * own routes. */
      /* 29 -> 30: MODULE 4 — the customer's signed mandate.
         30 -> 33: MODULE 12 — a training certificate, a paper of the regulatory records, and a
         letter to or from the Central Bank. */
      // 33 -> 34: MODULE 16 — a paper of an employee's file.
      /* 34 -> 35: WALK 3, PART 2 — an uploaded paper no record has named yet. */
      /* 35 -> 36: A PAPER FILED IN A CUSTOMER'S FILE, READ THROUGH THAT FILE ONLY. */
      // 36 -> 37: MODULE 11 — a part of an office's copy of its own data.
      // 37 -> 39: MODULE 8 — a trust account's bank statement, and the paper of a movement of money.
      // 39 -> 40: MODULE 19 PART 2 — a paper of a company's own draft in its portal.
      // 40 -> 44: CLOSING STAGE 1 — an office form's own paper, a signed form, a paper asked for
      // with an application, and a paper of a privacy record.
      ['DocumentCategory', 44],
      /*
       * 🔴 ADDED 2026-11-22 WITH MESSAGE 51 §1, AND IT IS NOT A PRECAUTION.
       *
       * `insurance-programs/[id]` printed `ctx.needsAssessmentStatus` AS STORED -- `APPROVED`
       * at an Arabic reader -- and DECISION 157 table ج row ٨ renders it through
       * `ENUM_LABEL.NeedsAssessmentStatus` instead. A raw token is ugly; a MISSING label is
       * worse, because `translate()` returns undefined and React renders NOTHING, so the
       * control would read «تقييم الاحتياجات ()». Measured before adding: 5 keys for 5 members.
       */
      ['NeedsAssessmentStatus', 5],
      /*
       * 🔴 ADDED 2026-11-24 WITH MESSAGE 52 §1 ITEM 8.
       *
       * `/financial-report`'s segment column printed `CORPORATE` / `INDIVIDUAL` AS STORED (the
       * final walk, §ب-٨) and now renders `ENUM_LABEL.CustomerType`. That map is
       * `satisfies Labels<'INDIVIDUAL' | 'CORPORATE'>` — a UNION, so unlike the `Labels<string>`
       * maps above the compiler really does enforce coverage of those two. What it CANNOT see
       * is the schema: a third member added to the enum would widen nothing here and the union
       * would still be satisfied by two keys. The floor below is what catches that.
       */
      ['CustomerType', 2],
    ] as const) {
      const members = schemaEnumMembers(name);
      expect(members.length, `${name} parsed ${members.length} member(s)`).toBe(
        expected,
      );
    }
  });

  it.each([
    ['ConsentPurpose', 'ConsentPurpose'],
    ['CustomerStatus', 'CustomerStatus'],
    ['SlaDurationUnit', 'SlaDurationUnit'],
    ['SlaSourceType', 'SlaSourceType'],
    ['InteractionChannel', 'InteractionChannel'],
    ['DocumentCategory', 'DocumentCategory'],
    ['NeedsAssessmentStatus', 'NeedsAssessmentStatus'],
    ['CustomerType', 'CustomerType'],
  ])(
    'ENUM_LABEL.%s is total over the database enum, and every key resolves in both languages',
    (mapName, enumName) => {
      const map = ENUM_LABEL[mapName as keyof typeof ENUM_LABEL] as Record<
        string,
        string
      >;
      expect(Object.keys(map).sort()).toEqual(schemaEnumMembers(enumName));
      for (const key of Object.values(map)) {
        for (const language of LANGUAGES) {
          expect(
            lookupOptional(language, key),
            `${key} has no ${language} value`,
          ).toBeTruthy();
        }
      }
    },
  );

  /*
   * `ScreeningMatchStatus` is NOT a Prisma enum — the column is a `String` whose vocabulary is
   * declared by the api's own DTO (`@IsIn([...])`, which is what refuses a fourth value over
   * HTTP). So that `@IsIn` is the source of truth, and it is parsed rather than restated for
   * exactly the same reason.
   */
  it('ENUM_LABEL.ScreeningMatchStatus is total over the api DTO that refuses a fourth value', () => {
    const dto = readFileSync(
      join(API, 'modules/customer/dto/review-screening-match.dto.ts'),
      'utf8',
    );
    const found = /@IsIn\(\[('pending'[^\]]*)\]/.exec(dto);
    expect(
      found,
      'the status @IsIn vocabulary was not found in the DTO',
    ).toBeTruthy();
    const members = [...found![1].matchAll(/'([a-z_]+)'/g)]
      .map((m) => m[1])
      .sort();
    expect(members.length, 'parsed no members out of the DTO').toBe(3);
    expect(Object.keys(ENUM_LABEL.ScreeningMatchStatus).sort()).toEqual(
      members,
    );
  });

  /*
   * 🔴 `ClaimDocType` IS NOT A PRISMA ENUM -- the column is a `String` and the vocabulary is the
   * api's own `CLAIM_DOC_TYPES` const. Same argument as `ScreeningMatchStatus` above: the
   * declaring source is parsed, never restated.
   *
   * ADDED 2026-11-22 WITH MESSAGE 51 §1. `ClaimCard` printed `i.docType` AS STORED
   * (`claim_form`) on the claim's document checklist; OWNER DECISION 153 §٢ row ١٣ renders it
   * through this map. Until now a missing key cost nothing, because nothing read the map for
   * this list; from here a missing key renders a BLANK document name beside a «(إلزامي)» mark,
   * which is strictly worse than the code it replaced. Measured before adding: 8 keys for 8
   * types.
   */
  it('ENUM_LABEL.ClaimDocType is total over the api const that declares the vocabulary', () => {
    const config = readFileSync(
      join(API, 'modules/claim/claim.config.ts'),
      'utf8',
    );
    const found = /export const CLAIM_DOC_TYPES = \[([^\]]*)\]/.exec(config);
    expect(
      found,
      'CLAIM_DOC_TYPES was not found in claim.config.ts',
    ).toBeTruthy();
    const members = [...found![1].matchAll(/'([a-z_]+)'/g)]
      .map((m) => m[1])
      .sort();
    expect(members.length, 'parsed no members out of claim.config.ts').toBe(8);
    expect(Object.keys(ENUM_LABEL.ClaimDocType).sort()).toEqual(members);
    for (const key of Object.values(ENUM_LABEL.ClaimDocType)) {
      for (const language of LANGUAGES) {
        expect(
          lookupOptional(language, key),
          `${key} has no ${language} value`,
        ).toBeTruthy();
      }
    }
  });

  describe("decision 59's word has ONE home and ONE consumer", () => {
    it('`matchStatusPending` carries it, and it is the label the map points at', () => {
      expect(ENUM_LABEL.ScreeningMatchStatus.pending).toBe(
        'matchStatusPending',
      );
      expect(lookupOptional('AR', 'matchStatusPending')).toBe(PENDING_AR);
    });

    it('no OTHER dictionary key carries the same Arabic', () => {
      const dir = join(__dirname, 'translations');
      const carriers: string[] = [];
      for (const file of readdirSync(dir)) {
        if (!file.endsWith('.ts') || file.endsWith('.test.ts')) continue;
        const source = readFileSync(join(dir, file), 'utf8');
        for (const line of source.split('\n')) {
          // The comment recording her reasoning quotes the word; a comment is not a key.
          const code = line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
          if (!code.includes(PENDING_AR)) continue;
          const key = /^\s*([A-Za-z0-9_]+)\s*:/.exec(code);
          carriers.push(`${file}:${key ? key[1] : code.trim()}`);
        }
      }
      // A second key with the same value is a second answer to one question, free to stop
      // agreeing the next time either is reworded.
      expect(carriers).toEqual(['enums.ts:matchStatusPending']);
    });

    it('no screen or component carries it as a literal', () => {
      const offenders: string[] = [];
      const walk = (dir: string) => {
        for (const entry of readdirSync(dir)) {
          const full = join(dir, entry);
          if (statSync(full).isDirectory()) {
            if (entry === 'node_modules' || entry === '.next') continue;
            walk(full);
            continue;
          }
          if (!/\.tsx?$/.test(entry)) continue;
          // COMMENTS STRIPPED, and this is not a nicety: `/screening-matches` records her
          // reasoning in a `{/* … */}` block that QUOTES all three words, and the first run
          // of this test reported that screen as an offender. A word named only in a comment
          // is not a second home — reading one as a render is the recorded class that once
          // made `check:seed-sweeps` call a commented-out model "cleared".
          const code = readFileSync(full, 'utf8')
            .replace(/\/\*[\s\S]*?\*\//g, ' ')
            .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
          if (code.includes(PENDING_AR)) {
            offenders.push(full.slice(WEB.length + 1).replace(/\\/g, '/'));
          }
        }
      };
      walk(join(WEB, 'app'));
      walk(join(WEB, 'components'));
      expect(offenders).toEqual([]);
    });
  });

  /*
   * `patternType` is the one of the six that is NOT closed by the database: a free `String`
   * whose five values live only in a schema doc comment, so a sixth is representable and
   * `/transaction-monitoring` renders it through decision 49's declared fallback. Two
   * properties, and the second is the one that matters.
   */
  describe('transaction-monitoring patterns: five declared, and an unlisted sixth falls back', () => {
    it('the five declared keys are exactly the schema comment vocabulary', () => {
      const line = /patternType\s+String \/\/ (.+)/.exec(
        readFileSync(SCHEMA, 'utf8'),
      );
      expect(
        line,
        'the patternType vocabulary comment was not found',
      ).toBeTruthy();
      const documented = line![1]
        .split('|')
        .map((v) => v.trim())
        .filter((v) => /^[a-z_]+$/.test(v))
        .sort();
      expect(documented.length, 'parsed no values out of the comment').toBe(5);
      expect(
        Object.keys(ENUM_LABEL.TransactionMonitoringPattern).sort(),
      ).toEqual(documented);
    });

    /*
     * THE HOLE THIS CLOSES IS ONE I SHIPPED. `raw-stored-values.py` reports `{r.patternType}`
     * as a shape-A render whether it sits inside the fallback branch or in a bare cell with
     * no branch at all — a text scanner cannot tell those apart. So when my edit to this
     * screen silently failed to apply, the DECLARATION I wrote blessed a defect in exactly
     * the owner's own words, an instrument that looked like it was watching. The screen's
     * source is the only thing that can see the difference.
     *
     * It also refuses the dead-helper class, which this predicate genuinely was for a few
     * hours: a type predicate and a tooltip key both shipped with ZERO consumers while the
     * cell they exist for rendered raw.
     */
    it('the screen actually REACHES for the predicate and the tooltip key', () => {
      const screen = readFileSync(
        join(WEB, 'app/(app)/transaction-monitoring/page.tsx'),
        'utf8',
      )
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
      expect(
        screen.includes('isDeclaredTransactionPattern(r.patternType)'),
        'the pattern cell does not narrow — it renders the stored value unconditionally',
      ).toBe(true);
      expect(
        screen.includes("t('tmPatternUnlabelled')"),
        'the fallback renders no tooltip, so the stored value is dressed up as a name',
      ).toBe(true);
      expect(
        screen.includes(
          'ENUM_LABEL.TransactionMonitoringPattern[r.patternType]',
        ),
        'the declared branch does not reach the label map',
      ).toBe(true);
    });

    it('the predicate is DERIVED from the map rather than a second list of five', () => {
      for (const key of Object.keys(ENUM_LABEL.TransactionMonitoringPattern)) {
        expect(isDeclaredTransactionPattern(key), `${key} is declared`).toBe(
          true,
        );
      }
      // The whole point of the fallback: a value nobody has decided a word for must be
      // recognised as undecided, never handed to `t()` as `undefined`.
      expect(isDeclaredTransactionPattern('structuring_deposits')).toBe(false);
      expect(isDeclaredTransactionPattern('')).toBe(false);
    });
  });
});

/**
 * OWNER DECISION 60 — THREE WORDS FOR THE EM DASH, AND ONLY THREE.
 *
 * A bare em dash leaves a reader asking *was this forgotten, or does it not apply?* Her ruling
 * gives a word to exactly three cases and leaves every other em dash alone, and her instruction
 * with the words was explicit: do not substitute a different word, do not widen these three into a
 * general vocabulary, and a site that does not fall cleanly into one of them keeps its dash and is
 * RECORDED. 16 sites of 107 converted on that basis; the other 91 are in
 * `docs/design-pass-register.md` and `scripts/measurements/em-dash-sites.py` re-derives them.
 */
describe('owner decision 60: three words for the em dash, and only three', () => {
  /*
   * ⚠️ 2026-11-10 — DECISION 60 IS STRUCK AND DECISION 125 REPLACES IT. The dash does not appear
   * anywhere: every empty value and every list option carries a word fitted to its own screen,
   * measured module by module.
   *
   * THESE ASSERTIONS STILL HOLD AND ARE DELIBERATELY NOT CHANGED, because no string moved in the
   * batch that recorded the strike: three words ship, and a fourth key carrying one of them is
   * still the drift this guard exists to stop. What changes is what a FAILURE here means. When
   * module 1 writes the fourth word, this `describe` must be RE-POINTED at decision 125 — one word
   * per field by its own screen, so the "only three" property goes and the "no word is invented"
   * property stays. It must not be deleted: decision 125 carries decision 60's guard forward
   * verbatim («الكلمةُ لا تُخترَع») and this is the only place it is mechanically checked.
   */
  /** Hers, verbatim. Written once here so the assertions below cannot drift apart. */
  const DECISION_60: Record<string, string> = {
    commonNotAssessedYet: 'لم يُقيَّم بعد',
    commonNotApplicable: 'لا ينطبق',
    commonNameNotResolved: 'غير متوفّر',
  };

  it('ships all three in BOTH languages, and the Arabic is hers verbatim', () => {
    for (const language of LANGUAGES) {
      for (const key of Object.keys(DECISION_60)) {
        expect(
          lookupOptional(language, key),
          `${key} is missing in ${language}`,
        ).toBeTruthy();
      }
    }
    for (const [key, word] of Object.entries(DECISION_60)) {
      expect(lookupOptional('AR', key), `${key}'s Arabic is not hers`).toBe(
        word,
      );
    }
  });

  it('has no FOURTH key carrying one of the three words', () => {
    // A fourth key type-checks perfectly, which is why the compiler cannot see this. Her
    // instruction was not to widen the three into a general vocabulary; a second key is how a
    // vocabulary of three quietly becomes one of six, each free to be reworded alone.
    const dir = join(__dirname, 'translations');
    for (const [owner, word] of Object.entries(DECISION_60)) {
      const carriers: string[] = [];
      for (const file of readdirSync(dir)) {
        if (!file.endsWith('.ts') || file.endsWith('.test.ts')) continue;
        for (const line of readFileSync(join(dir, file), 'utf8').split('\n')) {
          const code = line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
          // EQUALITY, NOT CONTAINMENT, and the first run is why. A `includes` check reported two
          // offenders and BOTH were legitimate: `providerOfficesLicenceNotApplicable` reads
          // «لا ينطبق — ليست مكتب وساطة», which is the richer string the OWNER herself named as
          // where this word already ships, and a dashboard paragraph uses «ولا ينطبق» as ordinary
          // prose. The hazard is a second key whose value IS the word — a duplicate free to be
          // reworded alone — not a longer sentence built from it or a sentence that mentions it.
          const entry = /^\s*([A-Za-z0-9_]+)\s*:\s*'([^']*)'/.exec(code);
          if (!entry || entry[2] !== word) continue;
          carriers.push(entry[1]);
        }
      }
      expect(carriers, `«${word}» belongs to ${owner} alone`).toEqual([owner]);
    }
  });

  it('is never spelled as a literal on a screen', () => {
    // A literal is a second home for the word — the «التعديلات»/«الملحقات» divergence class.
    // Comments are stripped for the reason decision 59's own version records: `common.ts`'s
    // header quotes all three while explaining which case each is for, and screens quote them
    // too; a word named only in a comment is not a second home.
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) {
          if (entry === 'node_modules' || entry === '.next') continue;
          walk(full);
          continue;
        }
        if (!/\.tsx?$/.test(entry)) continue;
        const code = readFileSync(full, 'utf8')
          .replace(/\/\*[\s\S]*?\*\//g, ' ')
          .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
        for (const word of Object.values(DECISION_60)) {
          if (code.includes(word)) {
            offenders.push(
              `${full.slice(WEB.length + 1).replace(/\\/g, '/')} spells «${word}»`,
            );
          }
        }
      }
    };
    walk(join(WEB, 'app'));
    walk(join(WEB, 'components'));
    expect(offenders, offenders.join('\n')).toEqual([]);
  });
});

describe('owner decision 2026-11-04: the branch word says WHICH branch', () => {
  /*
   * «الفرع» MEANT TWO DIFFERENT THINGS ON ONE PRODUCT, and the two are not related facts.
   *
   * An INSURANCE branch is a line within a type (art. 3/a derives the type from it, art. 4/a's
   * capital bands COUNT them). An OFFICE branch is a place with staff in it, `Branch` in the
   * schema, carried by `Employee`, `User` and `SalesTarget`. A reader meeting the bare word on a
   * column header has no way to tell which one a row is about — and decision 124's whole subject is
   * a transaction being attributed to the wrong branch, so this is that confusion's visible half.
   *
   * The owner's ruling: «فرع التأمين» in full for the insurance one, never bare; «فرع المكتب» for
   * the office one. Measured 2026-11-10: six keys carried the bare word, and «فرع المكتب» shipped
   * ZERO times before this batch.
   *
   * ## WHY THIS GUARD EXISTS AT ALL, which is a finding rather than a precaution
   *
   * Of the twelve strings message 34 §3 corrected, exactly ONE had a test that pinned it (the
   * settlement input's accessible name). The other eleven could have been reverted to their old
   * values with nothing in this repository going red — proven by planting it. A standing owner
   * decision with no mechanical reader is a decision that gets undone by the next person who needs
   * a short column header, so the RULE is guarded here rather than the eleven individual strings:
   * the budget is zero in both languages, and it is the rule that scales, not the list.
   *
   * It does NOT say which kind of branch a given key is about — that is a reading of the screen,
   * and §3.1's own measurement found the owner's classification of `rcScopeBranchLabel` and
   * `rcScopeColBranch` needed correcting (they are the LICENCE SCOPE, so insurance branches). It
   * says only that no key ships the undetermined word.
   */
  const BARE = 'الفرع';

  const arabicValues = (): {
    file: string;
    line: number;
    key: string;
    value: string;
  }[] => {
    const dir = join(__dirname, 'translations');
    const out: { file: string; line: number; key: string; value: string }[] =
      [];
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
      const lines = readFileSync(join(dir, file), 'utf8').split('\n');
      lines.forEach((line, i) => {
        const m = /^\s*([a-zA-Z][a-zA-Z0-9_]*)\s*:\s*'([^']*)'\s*,?\s*$/.exec(
          line,
        );
        if (m) out.push({ file, line: i + 1, key: m[1], value: m[2] });
      });
    }
    return out;
  };

  it('reads a real set of dictionary entries — an empty parse would pass on nothing', () => {
    // The non-vacuity floor. Rule 12: this assertion is about the PRESENCE of the population, and
    // without it a regex that stopped matching would report a clean screen set.
    expect(arabicValues().length).toBeGreaterThan(500);
  });

  it('no key ships the bare word «الفرع» as its whole value', () => {
    const offenders = arabicValues()
      .filter((e) => e.value === BARE)
      .map((e) => `translations/${e.file}:${e.line}  ${e.key}`);
    expect(
      offenders,
      'A key ships «الفرع» alone, which does not say whether the row is about an INSURANCE branch ' +
        'or an OFFICE branch:\n' +
        offenders.join('\n') +
        '\n\nOwner decision 2026-11-04. Read the screen, then use «فرع التأمين» (sliced from ' +
        '`dashInsuranceLineLabel`) or «فرع المكتب». Do not shorten it back to fit a column.',
    ).toEqual([]);
  });

  it('both determined forms actually ship, so the rule is satisfiable', () => {
    const values = arabicValues().map((e) => e.value);
    expect(values).toContain('فرع التأمين');
    expect(values).toContain('فرع المكتب');
  });
});
