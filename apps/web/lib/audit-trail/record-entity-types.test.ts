import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AUDIT_ENTITY_LABEL,
  DECLARED_ACT_OUTSIDE_PAIRS_LABEL,
  declaredActWords,
  MAKER_CHECKER_ENTITY_LABEL,
  SLA_ENTITY_LABEL,
  auditEntityLabel,
  makerCheckerEntityLabel,
  makerCheckerPairLabel,
  slaEntityLabel,
} from './record-entity-types';
import { WORKFLOW_ENTITY_LABEL } from './workflow-entity-types';
import { LANGUAGES, lookupOptional } from '../i18n/translations';
import { roleDisplayName } from '../admin/role-display-name';
import { translate } from '../i18n/translations';

/**
 * OWNER DECISION 53's SEQUENCING RULE, AS A TEST.
 *
 * Her rule was *do not switch either screen to names until its set is COMPLETE* — because a map
 * naming twelve of fifteen and rendering a member name for the other three is the same defect
 * batch eight refused to build. Both sets came out complete by derivation, so both screens DID
 * switch; this is what keeps that true.
 *
 * TOTALITY IS READ FROM THE API, NEVER RESTATED HERE. A hand-written list of fifteen members in
 * this file would be a second home for one fact, and the copy is the one that drifts — so the
 * members are parsed out of `maker-checker-pairs.config.ts` and `sla-registry.config.ts`
 * themselves. A sixteenth maker/checker pair or a seventeenth SLA workflow therefore fails this
 * spec by name on the commit that adds it, which is the only moment anybody will know which word
 * is owed.
 *
 * THIS IS THE ONLY PLACE THAT CAN SEE BOTH SIDES. No TypeScript type connects an api config to a
 * web label map, which is the same reason `workflow-entity-type-parity.spec.ts` exists one level
 * over.
 */

const API = join(__dirname, '../../../api/src');

function entityTypesIn(relative: string): string[] {
  const source = readFileSync(join(API, relative), 'utf8')
    // Comments stripped: both files discuss entity types in prose at length, and a type named
    // only in a comment must not read as declared.
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
  return [
    ...new Set(
      [...source.matchAll(/entityType:\s*'([^']+)'/g)].map((m) => m[1]),
    ),
  ].sort();
}

describe('owner decision 53: every record type on both screens has a word', () => {
  /*
   * THE NON-VACUITY FLOOR FIRST. Every assertion below compares against a parsed set, and an
   * empty parsed set makes "every member is worded" vacuously true — the clean-nothing failure
   * this repository has paid for repeatedly. The floors are the counts batch eight measured by
   * hand, so a parser that stops working disagrees with a figure rather than reporting agreement
   * with nothing.
   */
  it('parses both source-of-truth lists — a clean nothing here is a broken parser', () => {
    const makerChecker = entityTypesIn('common/maker-checker-pairs.config.ts');
    const sla = entityTypesIn('modules/sla/sla-registry.config.ts');
    expect(
      makerChecker.length,
      'No entityType parsed out of maker-checker-pairs.config.ts. That is this parser breaking, ' +
        'not the pairs going away — there are twenty-three pairs across twenty-one entity types ' +
        '(NeedsAssessment carries three).',
    ).toBe(21);
    expect(
      sla.length,
      /* 16 → 17 ON 2026-12-24: module 5's `rfq_quote_response` tracks an `RFQ` (owner decision
         211 answer 5 — the nine working days live in the durations table now).
         17 → 18 ON 2026-12-27: module 4's link to the customer, `Mandate`.
         18 → 24 ON 2026-12-28: module 11's six waits.
         24 → 25 ON 2026-12-29: module 18's `lead_erasure_offer` tracks a `Lead` (decision 242/1);
         `renewal_idle` tracks a `RenewalCase`, which was already counted.
         25 → 26 ON 2026-12-29: a paper uploaded in a form and not saved (decision 241/5).
         26 → 27 ON 2026-12-30: a cheque and the day it is due.
         28 → 32 ON 2027-01-01: a privacy round, a sample, a temporary permission and the yearly report. */
      'No entityType parsed out of sla-registry.config.ts. Thirty-two entity types are tracked.',
    ).toBe(32);
  });

  it('the maker/checker map is TOTAL over the registry — nothing renders a member name', () => {
    const members = entityTypesIn('common/maker-checker-pairs.config.ts');
    const unworded = members.filter((m) => makerCheckerEntityLabel(m) === null);
    expect(
      unworded,
      'A maker/checker entity type has no word, so `/internal-controls` would render its MEMBER ' +
        'NAME — raw machine text where a reader expects a record type. That is the defect owner ' +
        'decision 53 sequenced against: derive the word from a string already in the product ' +
        '(the screen heading for that entity is the first place to look — decision 41 points at ' +
        'fifteen of them), add it to MAKER_CHECKER_ENTITY_LABEL, and if it is BROADER than the ' +
        'member then ship it and say so in a comment rather than narrowing it, because narrowing ' +
        "means writing Arabic and that is the owner's.",
    ).toEqual([]);
    // And the other direction: a map entry for a pair that no longer exists is a stale row, which
    // would quietly stop being checked.
    expect(
      Object.keys(MAKER_CHECKER_ENTITY_LABEL).filter(
        (k) => !members.includes(k),
      ),
      'MAKER_CHECKER_ENTITY_LABEL names an entity type the registry no longer has — remove the ' +
        'row rather than leaving it, or the map stops describing the set it claims to cover.',
    ).toEqual([]);
  });

  it('the SLA map is TOTAL over the registry — nothing renders a member name', () => {
    const members = entityTypesIn('modules/sla/sla-registry.config.ts');
    expect(
      members.filter((m) => slaEntityLabel(m) === null),
      'An SLA-tracked entity type has no word, so `/sla-dashboard` would render its MEMBER NAME. ' +
        'See the maker/checker message above — the procedure is the same.',
    ).toEqual([]);
    expect(
      Object.keys(SLA_ENTITY_LABEL).filter((k) => !members.includes(k)),
      'SLA_ENTITY_LABEL names an entity type the registry no longer tracks — remove the row.',
    ).toEqual([]);
  });

  it('every key both maps point at resolves in BOTH languages', () => {
    /*
     * The maps are `satisfies Record<string, TranslationKey>`, so a TYPO is already a compile
     * error. What the type cannot see is a key that exists in the union but is missing from one
     * language's dictionary — which renders the key name to an Arabic reader and nothing to an
     * English one. Fifteen of these sixteen entries point at a key some OTHER screen owns, so the
     * risk is somebody deleting that screen's heading without knowing this map reads it.
     */
    const keys = [
      ...new Set([
        ...Object.values(MAKER_CHECKER_ENTITY_LABEL),
        ...Object.values(SLA_ENTITY_LABEL),
      ]),
    ];
    expect(keys.length).toBeGreaterThan(0);
    for (const lang of LANGUAGES) {
      // `lookupOptional`, not the dictionary object — `translations` is deliberately NOT exported,
      // so a key is resolved through the one accessor every screen uses rather than by reaching
      // past it. It takes a `string`, which is what lets this loop check a key the type system
      // already accepts.
      const missing = keys.filter((k) => {
        const value = lookupOptional(lang, k);
        return typeof value !== 'string' || value === '';
      });
      expect(
        missing,
        `These keys are missing from the ${lang} dictionary. Fifteen of the sixteen ` +
          "entries POINT AT another screen's heading rather than owning their own string, which " +
          "is decision 41's mechanism — so deleting that heading breaks a record label here. " +
          'Either restore the key or re-point the map row at a string that still exists.',
      ).toEqual([]);
    }
  });

  it('the two maps never give one entity two different words', () => {
    /*
     * The sets overlap without either containing the other — six entity types are in both — and
     * two words for one entity across two screens is the «التعديلات»/«الملحقات» divergence
     * (decision 42) waiting to happen. Pinned here rather than trusted, because the maps are
     * deliberately separate.
     */
    const disagreements: string[] = [];
    for (const [member, key] of Object.entries(MAKER_CHECKER_ENTITY_LABEL)) {
      const other = slaEntityLabel(member);
      if (other !== null && other !== key) {
        disagreements.push(`${member}: ${key} vs ${other}`);
      }
    }
    expect(
      disagreements,
      'An entity type is worded one way on `/internal-controls` and another on `/sla-dashboard`. ' +
        'A reader who sees both screens sees two names for one kind of record — decision 42 ' +
        'settled that exact divergence for endorsements. Point both rows at the same key.',
    ).toEqual([]);
  });
});

/**
 * 🔴 CLOSURE B ITEM 17 (decision 191) — THE PAIR LABEL, WHICH IS A DIFFERENT SET FROM THE ENTITY.
 *
 * The entity map above is total over SIXTEEN entity types. The pair map is total over EIGHTEEN
 * PAIRS, and the difference is `NeedsAssessment`, which carries THREE since owner decision 193
 * ruling 1. So a spec written over entity types cannot see a missing pair word — which is exactly how `pairLabel` went on rendering a
 * database column pair while the screen beside it had a word for everything else.
 *
 * ⚠️ THE KEY IS PARSED AS A (entityType, pairLabel) COUPLE, from the api, for the same reason the
 * entity list is: a hand-written list of eighteen couples here would be the second home, and the
 * copy is the one that drifts.
 */
describe('closure B item 17: every maker/checker PAIR has a word', () => {
  function pairsIn(): { entityType: string; pairLabel: string }[] {
    const source = readFileSync(
      join(API, 'common/maker-checker-pairs.config.ts'),
      'utf8',
    )
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
    return [
      ...source.matchAll(
        /entityType:\s*'([^']+)'\s*,\s*pairLabel:\s*'([^']+)'/g,
      ),
    ].map((m) => ({ entityType: m[1], pairLabel: m[2] }));
  }

  it('parses the twenty-three pairs — a clean nothing here is a broken parser', () => {
    const pairs = pairsIn();
    expect(
      pairs.length,
      'No (entityType, pairLabel) couple parsed out of maker-checker-pairs.config.ts. That is ' +
        'this parser breaking, not the pairs going away — there are TWENTY-THREE (owner decision 252/8: a carried premium the office pays).',
    ).toBe(23);
    // And the couple really is the identity: two pairs share an entity.
    expect(
      new Set(pairs.map((p) => p.entityType)).size,
      'Twenty-one DISTINCT entity types across twenty-three pairs — NeedsAssessment carries THREE. If ' +
        'this is 23, the duplicates went away and the key could have been the entity alone.',
    ).toBe(21);
  });

  it('the pair map is TOTAL over the registry — nothing renders a column pair', () => {
    const unworded = pairsIn().filter(
      (p) => makerCheckerPairLabel(p.entityType, p.pairLabel) === null,
    );
    expect(
      unworded,
      'A maker/checker PAIR has no word, so `/internal-controls` would render its DATABASE ' +
        'COLUMN PAIR — `createdByUserId / approvedByUserId` — at a compliance officer and an ' +
        'external auditor. Add a key to MAKER_CHECKER_PAIR_LABEL and a line to ' +
        'docs/arabic-written-by-engineer.md.',
    ).toEqual([]);
  });

  it('every pair word resolves in BOTH languages', () => {
    for (const pair of pairsIn()) {
      const key = makerCheckerPairLabel(pair.entityType, pair.pairLabel);
      expect(key, `${pair.entityType} has no key`).not.toBeNull();
      for (const language of LANGUAGES) {
        expect(
          lookupOptional(language, key!),
          `${key!} is missing its ${language} half`,
        ).toBeTruthy();
      }
    }
  });

  it('⛔ no pair word IS or CONTAINS a column name — that is the defect it replaced', () => {
    for (const pair of pairsIn()) {
      const key = makerCheckerPairLabel(pair.entityType, pair.pairLabel)!;
      for (const language of LANGUAGES) {
        const value = String(lookupOptional(language, key));
        expect(
          value,
          `${key}'s ${language} half still carries the stored column pair`,
        ).not.toContain(pair.pairLabel);
        // `UserId` is the tell: every maker and checker field in the registry ends in it.
        expect(value, `${key}'s ${language} half names a column`).not.toMatch(
          /UserId/,
        );
      }
    }
  });

  it('the two NeedsAssessment pairs get DIFFERENT words', () => {
    /*
     * The registry's own rule: «a declared combined REVIEW must not excuse a self-APPROVAL». One
     * word for both would be the collapse that makes those two indistinguishable on the screen an
     * inspector reads.
     */
    const review = makerCheckerPairLabel(
      'NeedsAssessment',
      'createdByUserId / reviewedByUserId',
    );
    const approval = makerCheckerPairLabel(
      'NeedsAssessment',
      'createdByUserId / approvedByUserId',
    );
    expect(review).not.toBeNull();
    expect(approval).not.toBeNull();
    expect(review).not.toBe(approval);
    for (const language of LANGUAGES) {
      expect(lookupOptional(language, review!)).not.toBe(
        lookupOptional(language, approval!),
      );
    }
  });
});

/**
 * 🔴 CLOSURE B ITEM 35 (decision 191) — «`User · uuid` و`PolicySearch`».
 *
 * Two halves and they have DIFFERENT answers, which is the whole point of this block.
 */
describe('closure B item 35: the audit trail words `User`, and deliberately does not word a search', () => {
  it('`User` has a word — it is not an open-set accident', () => {
    const key = auditEntityLabel('User');
    expect(
      key,
      '`User` is among the most frequent types written through audit.record and has a word ' +
        'shipping one screen away. Leaving it to the monospace fallback was not decision 49 ' +
        'working; it was a type nobody had looked at.',
    ).not.toBeNull();
    for (const language of LANGUAGES) {
      expect(lookupOptional(language, key!)).toBeTruthy();
    }
  });

  it('⛔ NOT ONE of the seven SEARCH types is worded, and the reason is the id', () => {
    /*
     * Every search stores `entityId: actor.id` — `policy.service.ts` says so itself: «The actor,
     * not a policy: this row is about a person SEARCHING and there is no single policy it happened
     * to». The cell renders `atEntityRef`, a RECORD REFERENCE, so a word would print
     * «<the search> <uuid of the searcher>» and assert that the uuid identifies the thing named
     * beside it.
     *
     * ⟶ Pinned in the NEGATIVE direction, because the tempting fix is exactly the wrong one. What
     *   that class needs is a different RENDERING, which is a screen decision.
     */
    for (const type of [
      'ClaimSearch',
      'CustomerSearch',
      'DocumentSearch',
      'EmployeeSearch',
      'InsuredPersonSearch',
      'LeadSearch',
      'OfficeSearch',
      'PolicySearch',
      'UserSearch',
      'VendorSearch',
    ]) {
      expect(
        auditEntityLabel(type),
        `${type} must NOT have a word: its entityId is the ACTOR, so the record-reference cell ` +
          'would make a false statement. Give the class its own rendering instead.',
      ).toBeNull();
    }
  });

  it('⛔ and no audit word collides with a WORKFLOW word — the workflow map wins', () => {
    /*
     * The same property the two maps above are held to: one entity, one word. The audit map is
     * consulted AFTER the workflow map, so an overlap would be unreachable rather than wrong — but
     * an unreachable entry is a second answer waiting for somebody to reorder the branches.
     */
    const workflow = new Set(Object.keys(WORKFLOW_ENTITY_LABEL));
    const overlap = Object.keys(AUDIT_ENTITY_LABEL).filter((k) =>
      workflow.has(k),
    );
    expect(
      overlap,
      'An audit word exists for a type the workflow map already names. Remove it: the workflow ' +
        'map is consulted first, so this entry is dead and would become a disagreement the day ' +
        'somebody reorders the branches.',
    ).toEqual([]);
  });

  it('every audit word resolves in both languages', () => {
    for (const [type, key] of Object.entries(AUDIT_ENTITY_LABEL)) {
      for (const language of LANGUAGES) {
        expect(
          lookupOptional(language, key),
          `${type} -> ${key} is missing its ${language} half`,
        ).toBeTruthy();
      }
    }
  });
});

/**
 * OWNER DECISION 242 — THE REGISTER OF DECLARED ACTS: EVERY ACT THE API CAN SEND HAS WORDS, AND
 * EVERY WORD KEPT HERE IS FOR AN ACT THE API CAN SEND.
 *
 * A declared act is keyed by what it excuses. For a maker/checker pair that is the constraint, and
 * the api sends the registry's own pair key beside it; for the one kind that is no pair — a second
 * row signed on one paper — it is the act's own name. Both sets are READ FROM THE API here, the
 * way the tests above read theirs.
 */
describe('owner decision 242: every declared act has words, in both directions', () => {
  const stripped = (source: string) =>
    source
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');

  /** Every pair the registry enforces with a constraint: what a declared act can be keyed by. */
  function enforcedPairs(): {
    entityType: string;
    pairLabel: string;
    constraint: string;
  }[] {
    const source = stripped(
      readFileSync(join(API, 'common/maker-checker-pairs.config.ts'), 'utf8'),
    );
    return [
      ...source.matchAll(
        /entityType:\s*'([^']+)'\s*,\s*pairLabel:\s*'([^']+)'[\s\S]*?dbCheckConstraint:\s*(?:'([^']+)'|null)/g,
      ),
    ]
      .filter((m) => m[3] !== undefined)
      .map((m) => ({ entityType: m[1], pairLabel: m[2], constraint: m[3] }));
  }

  function apiSources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return apiSources(path);
      return entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')
        ? [path]
        : [];
    });
  }

  /** Every act recorded through `resolveSecondRow`, with the entity it is recorded on. */
  function secondRowActs(): { entity: string; act: string }[] {
    const sources = apiSources(join(API, 'modules')).map((path) =>
      stripped(readFileSync(path, 'utf8')),
    );
    const constants = new Map<string, string>();
    for (const source of sources) {
      for (const m of source.matchAll(/export const (\w+)\s*=\s*'([^']+)'/g)) {
        constants.set(m[1], m[2]);
      }
    }
    const acts: { entity: string; act: string }[] = [];
    for (const source of sources) {
      for (const m of source.matchAll(
        /\.resolveSecondRow\(\{\s*entity:\s*'([^']+)'[\s\S]*?actName:\s*(?:'([^']+)'|(\w+))/g,
      )) {
        const act = m[2] ?? constants.get(m[3]);
        expect(
          act,
          `resolveSecondRow is called with \`${m[3]}\`, and no exported string constant of that name was found`,
        ).toBeDefined();
        acts.push({ entity: m[1], act: act! });
      }
    }
    return acts;
  }

  it('parses both sets — a clean nothing here is a broken parser', () => {
    // All twenty-three registry pairs are a constraint. (The policy issuer's pair, which spans two
    // tables, is not in the registry and cannot be declared.)
    expect(enforcedPairs().length).toBe(23);
    expect(secondRowActs()).toEqual([
      { entity: 'DpiaAssessment', act: 'DpiaSignature_one_person_one_row' },
      { entity: 'Vendor', act: 'VendorAssessment_decided_by_another' },
      {
        entity: 'VendorSubProcessor',
        act: 'VendorSubProcessor_approved_by_another',
      },
    ]);
  });

  it('EVERY pair a declared act can excuse is worded, entity and act, in both languages', () => {
    for (const pair of enforcedPairs()) {
      const words = declaredActWords({
        entity: pair.entityType,
        pair: pair.constraint,
        pairLabel: pair.pairLabel,
      });
      expect(words, `${pair.constraint} has no words`).not.toBeNull();
      for (const language of LANGUAGES) {
        expect(lookupOptional(language, words!.entity)).toBeTruthy();
        expect(lookupOptional(language, words!.act)).toBeTruthy();
      }
    }
  });

  it('EVERY second-row act the api records is worded, on the entity the api records it on', () => {
    for (const { entity, act } of secondRowActs()) {
      const words = declaredActWords({ entity, pair: act, pairLabel: null });
      expect(
        words,
        `${act} is recorded as a declared act and has no words: /internal-controls would say ` +
          '«عملية لم تُسمَّ بعد». Add it to DECLARED_ACT_OUTSIDE_PAIRS_LABEL.',
      ).not.toBeNull();
      for (const language of LANGUAGES) {
        expect(lookupOptional(language, words!.entity)).toBeTruthy();
        expect(lookupOptional(language, words!.act)).toBeTruthy();
      }
    }
  });

  it('⛔ AND NO WORD IS KEPT FOR AN ACT THE API DOES NOT RECORD', () => {
    expect(Object.keys(DECLARED_ACT_OUTSIDE_PAIRS_LABEL).sort()).toEqual(
      secondRowActs()
        .map((a) => a.act)
        .sort(),
    );
  });

  it('an act nobody has worded answers null — the screen says so and never prints its name', () => {
    expect(
      declaredActWords({
        entity: 'SomethingNew',
        pair: 'SomethingNew_maker_checker_distinct',
        pairLabel: null,
      }),
    ).toBeNull();
    expect(
      declaredActWords({
        entity: 'KYCRecord',
        pair: 'KYCRecord_maker_checker_distinct',
        pairLabel: 'a pair that is not in the registry',
      }),
    ).toBeNull();
  });

  it('⛔ no Arabic word of a declared act carries a Latin identifier', () => {
    const all = [
      ...enforcedPairs().map((p) =>
        declaredActWords({
          entity: p.entityType,
          pair: p.constraint,
          pairLabel: p.pairLabel,
        }),
      ),
      ...secondRowActs().map((a) =>
        declaredActWords({ entity: a.entity, pair: a.act, pairLabel: null }),
      ),
    ];
    for (const words of all) {
      const sentence = `${lookupOptional('AR', words!.entity)} · ${lookupOptional('AR', words!.act)}`;
      expect(sentence).not.toMatch(/[A-Za-z]{2,}/);
    }
  });
});

describe('owner decision 242: a role is shown by the name the office gave it', () => {
  const t = (key: Parameters<typeof translate>[1]) => translate('AR', key);

  it('one of the eleven original roles keeps its translated word', () => {
    expect(roleDisplayName({ name: 'COMPLIANCE_OFFICER' }, t, 'AR')).toBe(
      translate('AR', 'roleNameComplianceOfficer'),
    );
  });

  it('a role the office defined is shown by its own name in the reader’s language', () => {
    const role = {
      name: 'CLAIMS_TRIAGE_DESK',
      nameAr: 'مكتب فرز المطالبات',
      nameEn: 'Claims triage desk',
    };
    expect(roleDisplayName(role, t, 'AR')).toBe('مكتب فرز المطالبات');
    expect(roleDisplayName(role, t, 'EN')).toBe('Claims triage desk');
  });

  it('⛔ and where no name is held it answers null, never the machine name', () => {
    expect(
      roleDisplayName(
        { name: 'CLAIMS_TRIAGE_DESK', nameAr: null, nameEn: null },
        t,
        'AR',
      ),
    ).toBeNull();
    // `toString` is on every object: an own-property test, not a lookup.
    expect(roleDisplayName({ name: 'toString' }, t, 'AR')).toBeNull();
  });
});
