import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { lookupOptional } from './translations';

/**
 * 🔴 OWNER DECISION 151 — RULINGS 1-أ, 2-أ, 4-أ AND 5-أ, RE-SLICED FROM HER ANNEX.
 *
 * Four rulings, nineteen spans, and one table that states the finished text of all twenty-one
 * keys the decision touches:
 *
 *   §١  ruling 1-أ — a DEAD SENTENCE on the users screen. `usrSelfServiceSignupCreatesAn`
 *                    opened by describing what self-service signup creates, on a platform
 *                    where `POST /auth/signup` has been closed in production since message 41.
 *   §٢  ruling 2-أ — SEVEN strings citing one of OUR OWN documents by clause: «(الجزء 5.1)»,
 *                    «(البند 10.6، يُسجَّل)», «وفق الجزء 4.2 —». A reader has nowhere to look
 *                    those up. ⛔ `iassetIntro` KEEPS «البند 8.1 من معيار ISO 27001», because
 *                    ISO 27001 is a document the reader CAN look up — that is the whole
 *                    discriminator, and `check:process-prefix` now carries it as its one
 *                    declared exemption rather than as a habit.
 *   §٤  ruling 4-أ — NINE strings: «الامتثال» ⟶ «الالتزام».
 *   §٥  ruling 5-أ — TWO spans on the licence screen that talk about the CODE rather than
 *                    about the licence.
 *
 * ## ⛔ NOTHING HERE IS RETYPED
 *
 * Every expected string is read out of `docs/decision-151-ratified-strings.md` §٧ AT TEST TIME.
 * A test holding its own copy of her Arabic is a second home for it, free to agree with a
 * dictionary that drifted the same way — which is how a hand-spelled anchor drifted by one
 * shadda on 2026-11-17 and reported zero occurrences of a span plainly in the file.
 *
 * ## ✅ §٣ IS BUILT — WALK 2 ROW 51, 24 DECEMBER 2026
 *
 * Two of §٧'s twenty-one rows — `orgUnitNameEn` and `orgUnitNameAr` — belong to ruling 3-أ,
 * which her own annex deferred in terms: **«يُبنى بعد نسخة العرض»**, built after the demo
 * version. They were pinned in the NOT-YET-BUILT direction, with this file's own instruction
 * that *«whoever builds §٣ must come here and move them deliberately»*.
 *
 * ⟶ THEY ARE MOVED, IN THE COMMIT THAT BUILT IT, and the pin fired exactly as designed — the
 *   deferral test failed on the new strings and is what brought a session reading a WALK row to
 *   her annex. The coordinator's row is the trigger:
 *
 *     > «إضافة قسم (البند ٣٣): العربي «اختياري» والإنجليزي هو الإلزامي، عكس القرار ١٥١/٣.
 *     >  والبند معلَّم «جاهزاً».»
 *
 * ⚠️ AND THE MARKUP HAD ALREADY MOVED WITHOUT THE WORDS. Closure B item 12 put `required` on the
 * Arabic box and took it off the English one; «(اختياري)» stayed on the Arabic label. So the form
 * behaved under ruling 3-أ and READ as its opposite, which is why the item was reported ready.
 *
 * ## ⚠️ AND NOTHING HERE NEEDED COMPOSING WITH 146 OR 150, WHICH WAS MEASURED, NOT ASSUMED
 *
 * §٧ warns that it is decision 151's output ALONE, and that whatever decisions 146 and 150
 * change in the same strings is applied by their own spans. Measured 2026-11-19: the
 * intersection of §٧'s twenty-one keys with decision 146 annex §٣'s fifty-three and with
 * decision 150's forty-eight is EMPTY in both directions. So §٧'s text is the shipping text,
 * and a `toBe` is honest here. ⛔ If a later ruling touches one of these keys, that stops being
 * true and this comment is where to start.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const ANNEX = join(REPO, 'docs', 'decision-151-ratified-strings.md');

/**
 * §٧'s two-column table — `| المفتاح | النصّ بعد القرار ١٥١ |` — as a map.
 *
 * ⚠️ SLICED BY SECTION AND COLUMN COUNT, never by line number. The owner appended
 * «## تكملة القرار ١٥١» BELOW the rulings table of the parent paper, so every line under it has
 * already moved once; she appends addenda routinely. The two-cell filter also keeps §١/§٢/§٤/§٥
 * out, which are five-column tables carrying some of the same keys — keying on the key alone
 * would pick whichever came first and compare against a «was» rather than a «became».
 */
function ratifiedText(): Map<string, string> {
  const body = readFileSync(ANNEX, 'utf8');
  const start = body.indexOf('## ٧ —');
  const end = body.indexOf('## ٨ —');
  expect(
    start >= 0 && end > start,
    'decision 151 annex §٧ could not be located. Without it every assertion below would ' +
      'compare against an empty map and pass on nothing.',
  ).toBe(true);
  const section = body.slice(start, end);

  const out = new Map<string, string>();
  for (const m of section.matchAll(/^\|([^\n]*)\|\s*$/gm)) {
    const cells = m[1].split('|').map((c) => c.trim());
    if (cells.length !== 2) continue;
    if (cells[0] === 'المفتاح' || /^-+:?$/.test(cells[0])) continue;
    out.set(cells[0].replace(/`/g, ''), cells[1]);
  }
  return out;
}

const RATIFIED = ratifiedText();

/**
 * Ruling 3-أ's two keys were deferred past the demo by her own annex and are BUILT now (walk 2
 * row 51) — so the list is empty and the two rows are checked by «every §٧ key that this batch
 * builds matches her text BYTE FOR BYTE» like the other nineteen.
 *
 * ⛔ THE CONSTANT IS KEPT RATHER THAN DELETED. §٧ can defer a row again, and the mechanism that
 * made this one visible — a pin asserted in the direction that is true TODAY — is the thing worth
 * keeping. ⚠️ Its emptiness is asserted below, so a row added here silently is a row nothing
 * checks.
 */
const NOT_BUILT_YET: string[] = [];

describe('owner decision 151 — the ratified strings', () => {
  it('§٧ carries exactly twenty-one keys — the floor for everything below', () => {
    /*
     * The non-vacuity floor. Every assertion below reads this map, and a parse that returned
     * four rows would let seventeen keys go unchecked while this file still printed green.
     */
    expect(
      [...RATIFIED.keys()].length,
      'decision 151 annex §٧ states the finished text of twenty-one keys. A different number ' +
        'here means this parser is reading the wrong table, not that she changed her mind.',
    ).toBe(21);
  });

  it('every §٧ key that this batch builds matches her text BYTE FOR BYTE', () => {
    const mismatched: string[] = [];
    for (const [key, want] of RATIFIED) {
      if (NOT_BUILT_YET.includes(key)) continue;
      const got = lookupOptional('AR', key);
      if (got !== want) mismatched.push(`${key}\n    ships: ${got}\n    annex: ${want}`);
    }
    expect(
      mismatched,
      'A shipped Arabic string differs from decision 151 annex §٧. Her paper is the authority: ' +
        'slice the span from it, never retype — and never edit the annex to match the code.',
    ).toEqual([]);
  });

  it('✅ ruling 3-أ is built — the parenthetical is on the field it is true of', () => {
    /*
     * 🔴 WALK 2 ROW 51. The previous version of this test asserted the OPPOSITE pair and carried
     * its own instruction: *«THIS TEST IS SUPPOSED TO FAIL THE DAY §٣ IS BUILT … the two rows
     * being moved out of NOT_BUILT_YET in the same commit, deliberately»*. This is that commit.
     *
     * ⚠️ THE EXPECTED STRINGS ARE STILL SLICED FROM HER ANNEX, not retyped here — the direction
     * flipped and the authority did not.
     */
    expect(lookupOptional('AR', 'orgUnitNameEn')).toBe(
      RATIFIED.get('orgUnitNameEn'),
    );
    expect(lookupOptional('AR', 'orgUnitNameAr')).toBe(
      RATIFIED.get('orgUnitNameAr'),
    );
    /*
     * ⚠️ AND THE DEFERRAL LIST IS EMPTY, asserted rather than assumed: a key added to it silently
     * would leave that key checked by nothing at all, which is what the list was FOR.
     */
    expect(
      NOT_BUILT_YET,
      'A deferred §٧ row is a row the byte-for-byte test skips. Adding one is a decision, and it ' +
        'belongs beside the annex span that defers it.',
    ).toEqual([]);
  });

  it('⛔ `iassetIntro` KEEPS its ISO reference — the one clause citation ruling 2-أ spares', () => {
    /*
     * The exemption, asserted here as well as declared in `check:process-prefix`. The gate
     * proves no OTHER string carries a clause reference; this proves the spared one still
     * does. Each is useless without the other: a gate at budget zero would also be satisfied
     * by somebody deleting this sentence.
     */
    const body = readFileSync(ANNEX, 'utf8');
    const spared = /`iassetIntro`\s*«([^»]+)»/.exec(body);
    expect(
      spared,
      'Annex §٢ must name the span it spares. Without it this test would assert a string ' +
        'nobody ratified.',
    ).not.toBeNull();
    expect(lookupOptional('AR', 'iassetIntro') ?? '').toContain(spared?.[1] ?? '');
  });

  it('⛔ the three §٦ strings are NOT touched — she listed them as out of scope', () => {
    /*
     * §٦ names strings that contain «امتثال» and that ruling 4-أ deliberately does not reach:
     * the sign-in headline, a vowelled licence sentence, and an SLA hint. Without this, a
     * later sweep for «الامتثال» would read ruling 4-أ as a licence to change every instance.
     */
    expect(lookupOptional('AR', 'authBrandHeadline') ?? '').toContain('بامتثال');
    expect(lookupOptional('AR', 'rcStandingMayNotPractise') ?? '').toContain('الامتثالِ');
    expect(lookupOptional('AR', 'slaDashPauseReasonHint') ?? '').toContain('امتثال');
  });

  it('⛔ rows 8 and 9 say «مسؤول الالتزام» and are NOT aligned to the role name', () => {
    /*
     * Her §٨ ratifies this knowing it differs from the role name in the system, which is
     * «موظف الالتزام»: *«الصفّان ٨ و٩ يبقيان «مسؤول الالتزام» بكلمة الإدارة، وهي تعرف أن اسم
     * الدور في النظام «موظف الالتزام»»*. Pinned so a later consistency tidy-up cannot quietly
     * align them — the same struck-exception shape `rfqNewRefusalAct` already carries.
     */
    expect(lookupOptional('AR', 'smComplianceOfficerOnly')).toBe('مسؤول الالتزام فقط');
    expect(lookupOptional('AR', 'smNamesAreCheckedAgainstThe') ?? '').toContain(
      'مسؤول الالتزام',
    );
    for (const key of ['smComplianceOfficerOnly', 'smNamesAreCheckedAgainstThe']) {
      expect(lookupOptional('AR', key) ?? '').not.toContain('موظف الالتزام');
    }
  });
});
