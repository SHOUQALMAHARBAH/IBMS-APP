import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  INCIDENT_REGULATORS,
  RETIRED_INCIDENT_REGULATOR,
} from '../compliance-risk/incident-api';
import { lookupOptional } from './translations';

/**
 * 🔴 CLOSURE B ITEM 6 (OWNER DECISION 190 RULING 2) — THE THREE REGULATOR NAMES, FROM DECISION
 * 144 §٦.
 *
 * ## The defect
 *
 * `/incidents` rendered `INCIDENT_REGULATORS` AS STORED — «CBJ», «NCSC» and
 * «Personal_Data_Protection_Council», underscores and all — as the three checkbox labels on the
 * control that notifies a regulator of a privacy or security incident, AND inside each box's
 * `aria-label`, so a screen reader announced the token too.
 *
 * ## ⛔ Nothing here is retyped, and two of the three are not from a page image
 *
 * Her §٦ table names each name's source, and says so in its own closing line: «والاسمان الأخيران
 * من موقعين رسميين، لا من صورة صفحة في مجلدات الإدارة. صادقت عليهما الإدارة وهي تعلم ذلك.» So
 * `CBJ` is sliced from what already ships in this product, and the other two are from `ncsc.jo`
 * and the Ministry of Digital Economy's own site — ratified by her in full knowledge of that.
 *
 * ⟶ All three are read out of `docs/decision-144-ratified-strings.md` at test time, because a
 *   test holding its own copy of her Arabic is a second home for it.
 *
 * MODULE 11 item 10 — the body told is the UNIT now, not the Council (Central Bank session, day two,
 * page 29). Her paper names the Council, so the Council's name is still held to it byte for byte: an
 * incident stored before keeps reading as it was written. The Unit's name is module 16's own.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const PAPER = join(REPO, 'docs', 'decision-144-ratified-strings.md');
const SCREEN = join(REPO, 'apps', 'web', 'app', '(app)', 'incidents', 'page.tsx');

/** §٦'s own three-column table, keyed on the stored code. */
function ratifiedNames(): Record<string, string> {
  const body = readFileSync(PAPER, 'utf8');
  const after = body.split('## ٦ —');
  expect(
    after,
    'decision 144 must still have a §٦ heading — if it does not, every expectation below would ' +
      'be reading the wrong table',
  ).toHaveLength(2);

  const out: Record<string, string> = {};
  for (const m of after[1].matchAll(
    /^\|\s*`?([A-Za-z_]+)`?\s*\|\s*([^|\n]+?)\s*\|\s*([^|\n]+?)\s*\|\s*$/gm,
  )) {
    if (m[1].includes('---')) continue;
    out[m[1]] = m[2].trim();
  }

  // NON-VACUITY FIRST: a matcher that read zero rows would make every comparison below pass.
  expect(Object.keys(out).sort()).toEqual(
    ['CBJ', 'NCSC', 'Personal_Data_Protection_Council'].sort(),
  );
  for (const [code, name] of Object.entries(out)) {
    expect(name.length, `${code} must carry a real name`).toBeGreaterThan(5);
    // ⛔ And her name must not BE the code, which is the defect being repaired.
    expect(name).not.toBe(code);
  }
  return out;
}

const KEY = {
  CBJ: 'incRegulatorCbj',
  NCSC: 'incRegulatorNcsc',
  Personal_Data_Protection_Unit: 'incRegulatorDataProtectionUnit',
  Personal_Data_Protection_Council: 'incRegulatorDataProtectionCouncil',
} as const;

/** Every name the screen can show: the ones chosen today, and the one only an old row holds. */
const SHOWN = [...INCIDENT_REGULATORS, RETIRED_INCIDENT_REGULATOR] as const;
const IN_HER_PAPER = ['CBJ', 'NCSC', RETIRED_INCIDENT_REGULATOR] as const;

describe('closure B item 6 — a regulator is named, not coded', () => {
  it('all three carry her ratified Arabic, byte for byte', () => {
    const names = ratifiedNames();
    for (const code of IN_HER_PAPER) {
      expect(lookupOptional('AR', KEY[code]), code).toBe(names[code]);
    }
  });

  it('the body told is the Unit, by the name module 16 ships, and the Council is no longer chosen', () => {
    const unit = lookupOptional('AR', KEY.Personal_Data_Protection_Unit);
    expect(unit).toBe('وحدة حماية البيانات');
    expect(unit).not.toBe(
      lookupOptional('AR', KEY.Personal_Data_Protection_Council),
    );
    expect(INCIDENT_REGULATORS).toContain('Personal_Data_Protection_Unit');
    expect(INCIDENT_REGULATORS).not.toContain(RETIRED_INCIDENT_REGULATOR);
  });

  it('and each has an English half, so no reader meets a blank', () => {
    for (const code of SHOWN) {
      const en = lookupOptional('EN', KEY[code]);
      expect(en, code).toBeTruthy();
      expect(en, `${code} must not fall back to its own code`).not.toBe(code);
    }
  });

  it('the list is CLOSED, which is what makes the screen map checkable', () => {
    /*
     * ⚠️ THE `as const` IS LOAD-BEARING AND NOT TIDINESS. As `string[]` the screen's label map
     * could only be `Record<string, …>`, which the compiler cannot check for coverage — so a
     * FOURTH regulator would render its raw code again with nothing failing anywhere. This pins
     * the count so adding one is a decision somebody makes on purpose.
     */
    expect(INCIDENT_REGULATORS).toHaveLength(3);
    expect(Object.keys(KEY).sort()).toEqual([...SHOWN].sort());
  });

  /**
   * ⚠️ READ AS TEXT, which is the only thing that can say the SITE moved. Three keys can be
   * present and correct while the screen still renders `{r}` beside them.
   */
  it('the screen renders the NAME of every body told, and has no box to tick one', () => {
    const src = readFileSync(SCREEN, 'utf8');
    expect(src.length).toBeGreaterThan(1000);

    // The visible label.
    expect(src).toContain('{t(INCIDENT_REGULATOR_LABEL_KEY[r])}');
    // MODULE 11 item 10 — a body is told by a recorded notice, so the boxes that carried the
    // `aria-label` are gone with it. A tick said «told» with no time, no channel and no text.
    expect(src).not.toContain('incNotifyRoleAria');
    expect(src).not.toMatch(/INCIDENT_REGULATORS\.map/);

    // ⛔ And the bare render is GONE, which an updated expectation alone would not prove.
    expect(src).not.toMatch(/\n\s*\{r\}\n/);
    expect(src).not.toMatch(/role: r,/);
  });
});
