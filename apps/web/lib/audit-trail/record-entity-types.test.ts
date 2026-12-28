import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AUDIT_ENTITY_LABEL,
  MAKER_CHECKER_ENTITY_LABEL,
  SLA_ENTITY_LABEL,
  auditEntityLabel,
  makerCheckerEntityLabel,
  makerCheckerPairLabel,
  slaEntityLabel,
} from './record-entity-types';
import { WORKFLOW_ENTITY_LABEL } from './workflow-entity-types';
import { LANGUAGES, lookupOptional } from '../i18n/translations';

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
        'not the pairs going away — there are nineteen pairs across seventeen entity types ' +
        '(NeedsAssessment carries two).',
    ).toBe(17);
    expect(
      sla.length,
      /* 16 → 17 ON 2026-12-24: module 5's `rfq_quote_response` tracks an `RFQ` (owner decision
         211 answer 5 — the nine working days live in the durations table now).
         17 → 18 ON 2026-12-27: module 4's link to the customer, `Mandate`.
         18 → 24 ON 2026-12-28: module 11's six waits. */
      'No entityType parsed out of sla-registry.config.ts. Twenty-four entity types are tracked.',
    ).toBe(24);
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

  it('parses the nineteen pairs — a clean nothing here is a broken parser', () => {
    const pairs = pairsIn();
    expect(
      pairs.length,
      'No (entityType, pairLabel) couple parsed out of maker-checker-pairs.config.ts. That is ' +
        'this parser breaking, not the pairs going away — there are NINETEEN (module 11: backup deletion).',
    ).toBe(19);
    // And the couple really is the identity: two pairs share an entity.
    expect(
      new Set(pairs.map((p) => p.entityType)).size,
      'Seventeen DISTINCT entity types across nineteen pairs — NeedsAssessment carries THREE. If ' +
        'this is 19, the duplicates went away and the key could have been the entity alone.',
    ).toBe(17);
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
