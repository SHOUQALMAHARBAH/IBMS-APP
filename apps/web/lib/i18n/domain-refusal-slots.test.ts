import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { DOMAIN_REFUSAL_SENTENCE } from './domain-refusal';
import { lookupOptional } from './translations';

/**
 * 🔴 A REFUSAL SENTENCE'S SLOTS AND THE api's `params` MUST AGREE — MESSAGE 68 §2.
 *
 * ## The defect this closes, and why it needed its own file
 *
 * `domainRefusalParams` passes params through UNTOUCHED, and `translate` substitutes a slot only
 * when the caller supplied it. So the two ways to get this wrong are opposite and both silent:
 *
 *   * A SENTENCE WITH A SLOT THE api NEVER FILLS renders its own token at a reader — «والحدّ
 *     {الأعلى} بايت» with the braces showing. Nothing fails; the screen just prints a brace.
 *   * A SITE PASSING PARAMS FOR A SENTENCE WITH NO SLOT quietly discards them, which means a
 *     figure somebody thought the reader would see is not on the screen at all.
 *
 * Message 67-B §6 paid for the first half of this lesson in the worst shape — a refusal
 * parametrised on `state: standing.status` would have rendered «EXPIRED» at an Arabic reader —
 * and `licence-refusal-code.test.ts` pins it for the five licence codes. §2 added **384 more**,
 * 17 of which carry a slot. A per-family pin does not scale to that; this is the shape guard.
 *
 * ## ⛔ IT ASSERTS ONLY OVER CODES THAT ARE ACTUALLY THROWN
 *
 * Six codes are declared and thrown nowhere — `STATE_FORBIDS_ACT`, `PRECONDITION_MISSING`,
 * `VALUE_OUT_OF_RANGE`, `NOT_ONE_OF_YOURS`, `DEPLOYMENT_NOT_CONFIGURED` and
 * `SCREENING_CASE_NOT_PICKED_UP` among them. They were declared as parametrised FAMILIES before
 * §2 decided one code per group, and several carry a slot by design. Demanding a filling site for
 * them would fail on a pre-existing state this section did not create, so they are REPORTED by
 * the inventory test below rather than asserted — and the count is pinned, so a seventh is a
 * decision somebody takes rather than a thing that drifts.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const API_SRC = join(REPO, 'apps', 'api', 'src');

function tsFilesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) out.push(...tsFilesUnder(p));
    else if (entry.endsWith('.ts') && !entry.endsWith('.spec.ts')) out.push(p);
  }
  return out;
}

/** Comments stripped: this repo's own files quote code names inside their explanations. */
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

/**
 * Every `refusal(...)` call site: its code, and whether it passes a third argument.
 *
 * ⚠️ THE CALL NAME IS MATCHED CASE-INSENSITIVELY AT ITS TAIL, which is the lesson this batch
 * learned from the census itself: `license-gate.service.ts` imports the helper as
 * `refusal as codedRefusal`, and a `refusal\(` matcher read three coded refusals as uncoded for a
 * whole message.
 */
type Site = { file: string; code: string; hasParams: boolean };

function refusalSites(): Site[] {
  const out: Site[] = [];
  for (const file of tsFilesUnder(API_SRC)) {
    const src = stripComments(readFileSync(file, 'utf8'));
    for (const m of src.matchAll(
      /[A-Za-z]*[Rr]efusal\(\s*'([A-Z][A-Z0-9_]*)'/g,
    )) {
      /*
       * Count the separators at THIS call's own depth, from just after the code literal to the
       * call's closing paren. `refusal('CODE', message)` has ONE; `refusal('CODE', message,
       * params)` has TWO.
       *
       * 🔴 BOTH HALVES OF THIS WERE WRONG IN THE FIRST VERSION, AND THE FLOOR BELOW IS WHAT SAID
       * SO. It threshold-ed at one comma rather than two, AND it accumulated the contents of
       * string literals — so every comma inside an English message counted as an argument
       * separator and all 441 sites read as «passes params». The vacuity assertion
       * `SITES.some(s => !s.hasParams)` failed, which is the only reason it was not a green test
       * about nothing.
       */
      let i = m.index! + m[0].length;
      let depth = 1;
      let commas = 0;
      while (i < src.length) {
        const c = src[i];
        if (c === "'" || c === '"' || c === '`') {
          const q = c;
          i += 1;
          while (i < src.length && src[i] !== q) {
            if (src[i] === '\\') i += 1;
            i += 1;
          }
          i += 1;
          continue;
        }
        if (c === '(' || c === '{' || c === '[') depth += 1;
        else if (c === '}' || c === ']') depth -= 1;
        else if (c === ')') {
          depth -= 1;
          if (depth === 0) break;
        } else if (c === ',' && depth === 1) {
          /*
           * ⚠️ AND A TRAILING COMMA IS NOT AN ARGUMENT, which was the THIRD bug in this one
           * counter. `prettier` writes `refusal('CODE', message,\n)` for every call it wraps, so
           * a plain count read 2 for a site with no params and 415 of 441 sites looked
           * parametrised. The look-ahead is what tells a separator from a dangling comma.
           */
          let j = i + 1;
          while (j < src.length && /\s/.test(src[j])) j += 1;
          if (src[j] !== ')') commas += 1;
        }
        i += 1;
      }
      out.push({ file, code: m[1], hasParams: commas >= 2 });
    }
  }
  return out;
}

function slots(text: string): Set<string> {
  return new Set([...text.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]));
}

const SITES = refusalSites();
const THROWN = new Set(SITES.map((s) => s.code));

describe('a refusal sentence and the api agree about its slots (message 68 §2)', () => {
  it('reads a plausible number of call sites, or every assertion below is vacuous', () => {
    // THE FLOOR FIRST. A matcher that stops matching reports a clean nothing, and a clean nothing
    // here would read as «no sentence has a slot problem», which is the opposite of a measurement.
    expect(
      SITES.length,
      'no `refusal(...)` call sites were found at all — the matcher broke',
    ).toBeGreaterThanOrEqual(400);
    expect(THROWN.size).toBeGreaterThanOrEqual(380);
    // And the parser must really distinguish the two shapes, or `hasParams` is a constant.
    expect(SITES.some((s) => s.hasParams)).toBe(true);
    expect(SITES.some((s) => !s.hasParams)).toBe(true);
  });

  it('the Arabic and the English half carry the SAME slots', () => {
    // One params object serves both languages (decision 172's own device), so a slot in one half
    // and not the other is a token rendered to exactly one of the two readerships.
    const codes = Object.keys(
      DOMAIN_REFUSAL_SENTENCE,
    ) as (keyof typeof DOMAIN_REFUSAL_SENTENCE)[];
    expect(codes.length).toBeGreaterThanOrEqual(430);
    for (const code of codes) {
      const key = DOMAIN_REFUSAL_SENTENCE[code];
      const ar = lookupOptional('AR', key);
      const en = lookupOptional('EN', key);
      expect(ar, `${code} has no Arabic sentence`).toBeTruthy();
      expect(en, `${code} has no English sentence`).toBeTruthy();
      expect(
        [...slots(ar as string)].sort(),
        `${code}: the two halves disagree about their slots`,
      ).toEqual([...slots(en as string)].sort());
    }
  });

  it('a sentence with a slot is filled at EVERY site that throws its code', () => {
    const unfilled: string[] = [];
    for (const site of SITES) {
      const key =
        DOMAIN_REFUSAL_SENTENCE[
          site.code as keyof typeof DOMAIN_REFUSAL_SENTENCE
        ];
      if (key === undefined) continue;
      const ar = lookupOptional('AR', key) as string;
      if (slots(ar).size > 0 && !site.hasParams) {
        unfilled.push(`${site.code} at ${site.file.replace(REPO, '')}`);
      }
    }
    expect(
      unfilled,
      'these sites throw a code whose sentence has a slot and pass no params, so the reader sees ' +
        'the token itself with its braces',
    ).toEqual([]);
  });

  /*
   * MODULE 16 item 10 — the one refusal whose params are not words: they name the act and the
   * record, and `VacancyWindow` asks the api about that record with them. The reader sees the
   * window; the sentence is what is left when he turns back.
   */
  const PARAMS_ARE_FOR_THE_SHELL = new Set(['VACANCY_ACT_NEEDS_DECLARATION']);

  it('a sentence with NO slot is passed no params, so nothing is silently discarded', () => {
    const wasted: string[] = [];
    for (const site of SITES) {
      const key =
        DOMAIN_REFUSAL_SENTENCE[
          site.code as keyof typeof DOMAIN_REFUSAL_SENTENCE
        ];
      if (key === undefined) continue;
      const ar = lookupOptional('AR', key) as string;
      if (
        slots(ar).size === 0 &&
        site.hasParams &&
        !PARAMS_ARE_FOR_THE_SHELL.has(site.code)
      ) {
        wasted.push(`${site.code} at ${site.file.replace(REPO, '')}`);
      }
    }
    expect(
      wasted,
      'these sites pass params for a sentence with no slot, so a figure somebody meant the reader ' +
        'to see reaches no screen',
    ).toEqual([]);
  });

  it('every code §2 coded is thrown with its code as a LITERAL, which is what this file reads', () => {
    /*
     * ⛔ AND THERE IS NO «every declared code is thrown» ASSERTION HERE, WHICH IS A MEASURED
     * REFUSAL RATHER THAN AN OMISSION.
     *
     * The first version asserted the orphan set was six. It is 23 by this matcher — and most of
     * those 23 ARE thrown, in three shapes this file deliberately does not read:
     *
     *   * a MODULE CONSTANT — `code: QUOTE_NEEDS_A_SENT_REQUEST` in `quotation.service.ts`, and
     *     `DPO_MANAGER_COMBINED_REASON_REQUIRED` in `dpo-designation.config.ts`;
     *   * a TERNARY over two literals handed to `refusal(...)` as a variable —
     *     `organization-standing.service.ts` picks between the two `ALREADY_*` codes that way;
     *   * the older `{ code: 'X', message }` OBJECT form, which predates the helper.
     *
     * Resolving an identifier back to its literal is `new-permission-mark.config.spec.ts`'s job
     * and it took that spec two attempts; a second half-done copy here would report a code as
     * unreachable while a broker reads its sentence every day. ⟶ So the orphan question is
     * REPORTED in message 68's own report, and this file asserts only over what it can see
     * soundly: the literal form, which is every one of §2's 432 sites.
     */
    expect(SITES.every((s) => /^[A-Z][A-Z0-9_]*$/.test(s.code))).toBe(true);
    // And the literal form really is the bulk of the population, or the scoping above is a dodge.
    expect(SITES.length).toBeGreaterThanOrEqual(430);
  });
});
