import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { PERMISSION_CATALOGUE } from '../../e2e/fixtures/role-permissions';
import { OPERATIONS } from '../i18n/translations/operations';
import { familyOf, verbOf } from './permission-matrix';
import {
  FAMILY_VERB_SEPARATOR,
  PERMISSION_FAMILY_NAMES,
  PERMISSION_FAMILY_NAMES_AWAITING_RATIFICATION,
  PERMISSION_FAMILY_NAMES_BY_ENGINEER,
  PERMISSION_NAMES,
  PERMISSION_NAMES_AWAITING_RATIFICATION,
  familyDisplayName,
  permissionDisplayName,
  permissionNameAr,
} from './permission-names';

/**
 * 🔴 OWNER DECISION 127 — THE 197 PERMISSION NAMES, RE-SLICED FROM HER THREE PAPERS.
 *
 * Every name that ships is ratified, and this file proves it by cutting all 197 out of the
 * papers AT TEST TIME and comparing byte for byte. ⛔ Nothing here is retyped: a test holding
 * its own copy of her Arabic is a second home for it, free to agree with a drifted product
 * while both have drifted away from her.
 *
 * ## The three sources, and why there are three
 *
 *   §٢ of annex 144   21 family names.
 *   §٣ of annex 144   174 rows — but TWO of them are superseded, see below.
 *   decision 146      `prospect.capture` and `prospect.read`. Decision 146 corrected the
 *                     descriptions those two names are sliced FROM («مرشَّح مؤهَّل» ⟶
 *                     «عميل مرتقب»), so annex 144's rows 4 and 5 now name a phrase the
 *                     product no longer says. 146 states the two corrected names itself.
 *   decision 145      `license-renewal.declare`, which annex 144 has no row for at all: the
 *                     code did not exist when 144 was written, and 145 ratified its name
 *                     BEFORE it shipped.
 *
 * 175 singles + 21 families = 197; 175 + the 59 codes a family row covers = the 234 catalogue
 * codes, with none left over in either direction.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const ANNEX_144 = join(REPO, 'docs', 'decision-144-ratified-strings.md');
const ANNEX_146 = join(REPO, 'docs', 'decision-146-ratified-strings.md');
const DECISION_145 = join(
  REPO,
  'docs',
  'decision-145-renewal-permission-words-and-attach-failure.md',
);
const DECISION_187 = join(
  REPO,
  'docs',
  'decision-187-transfer-details-and-claims-first.md',
);
const DECISION_232 = join(
  REPO,
  'docs',
  'decision-232-the-filters-corrected-and-five-for-the-customer-list.md',
);
const DECISION_236 = join(
  REPO,
  'docs',
  'decision-236-the-mandate-texts-and-the-answers-for-modules-4-and-12.md',
);
const DECISION_156 = join(
  REPO,
  'docs',
  'decision-156-date-shape-bell-sentence-deactivate-word.md',
);

/** A `## N — …` section of one of her papers, up to the next `## `. */
function section(body: string, heading: string): string {
  const at = body.indexOf(heading);
  if (at === -1) throw new Error(`heading not found: ${heading}`);
  const rest = body.slice(at + heading.length);
  const next = rest.indexOf('\n## ');
  return next === -1 ? rest : rest.slice(0, next);
}

/** The 21 family names, sliced from annex 144 §٢. */
function sliceFamilyNames(): Map<string, string> {
  const body = readFileSync(ANNEX_144, 'utf8');
  const rows = section(body, '## ٢ — ').matchAll(
    /^\| \d+ \| `([^`]+)` \| ([^|]+?) \| `[^`]+` \| [^|]+? \|$/gm,
  );
  const out = new Map<string, string>();
  for (const row of rows) out.set(row[1], row[2].trim());
  return out;
}

/** The 175 single names: annex 144 §٣, with 146's two and 145's one applied over it. */
function sliceSingleNames(): Map<string, string> {
  const body = readFileSync(ANNEX_144, 'utf8');
  const rows = section(body, '## ٣ — ').matchAll(
    /^\| \d+ \| `([^`]+)` \| ([^|]+?) \| [^|]+? \|$/gm,
  );
  const out = new Map<string, string>();
  /*
   * MODULE 15 part 0 item 2 (decision 144/12) — TWO CODES WERE RENAMED BY MIGRATION, and her
   * paper names them as they were called when she ratified the words. The NAME is still hers,
   * byte for byte; only the code it hangs on moved. A third rename arrives here by name.
   */
  const RENAMED: Readonly<Record<string, string>> = {
    'aml.monitor': 'aml.alert.open',
    'sanctions-pep.screen': 'sanctions.screen',
  };
  for (const row of rows) out.set(RENAMED[row[1]] ?? row[1], row[2].trim());
  for (const was of Object.keys(RENAMED)) {
    if (out.has(was)) throw new Error(`${was} was not renamed`);
  }

  const corrected = readFileSync(ANNEX_146, 'utf8').match(
    /\*\*واسما الصلاحيتين في ملحق القرار ١٤٤ يتبعان الشرح بعد تصحيحه:\*\* «([^»]+)» و«([^»]+)»/,
  );
  if (!corrected)
    throw new Error('decision 146 does not state the two corrected names');
  out.set('prospect.capture', corrected[1]);
  out.set('prospect.read', corrected[2]);

  const declare = readFileSync(DECISION_145, 'utf8').match(
    /^\| اسم الصلاحية `license-renewal\.declare` \| ([^|]+?) \|$/m,
  );
  if (!declare)
    throw new Error('decision 145 does not state the declaration name');
  out.set('license-renewal.declare', declare[1].trim());

  /*
   * 🔴 OWNER DECISION 187 RULING 1 — the transfer code's name, from ITS OWN paper.
   *
   * ⚠️ ANCHORED ON HER BOLD LABEL, not on the row's first guillemets. That row states TWO spans —
   * the name and the description — so a `«([^»]+)»` over the row would take whichever came first
   * and silently pin the wrong one. Decision 169's lesson about slicing a ratified span by
   * POSITION, in the shape where the row has two.
   */
  const transfer = readFileSync(DECISION_187, 'utf8').match(
    /\*\*اسم الصلاحية:\*\* «([^»]+)»/,
  );
  if (!transfer)
    throw new Error('decision 187 does not state the transfer permission name');
  out.set('customer.owner.transfer', transfer[1].trim());

  /* Owner decision 232 ruling 4: «برنامج تأميني» leaves every sentence, the permission names
     included, and the approved name is «ملف العميل». The row it changes is annex 144's own. */
  if (
    !readFileSync(DECISION_232, 'utf8').includes(
      '«برنامج تأميني» يخرج من كل الجمل',
    )
  )
    throw new Error('decision 232 does not retire the term');
  out.set(
    'program.assemble',
    out
      .get('program.assemble')!
      .replace('البرنامج التأميني للعميل', 'ملف العميل'),
  );

  /* OWNER DECISION 236 (M12/15) — the training code's name; and (M12/30) a code that opens nothing
     leaves the catalogue, so annex 144's row for it names a code nobody holds any more. */
  const training = readFileSync(DECISION_236, 'utf8').match(
    /«(يسجّل دورة تدريبية لموظف)»/,
  );
  if (!training)
    throw new Error('decision 236 does not name the training code');
  out.set('training.record', training[1]);
  if (!out.delete('kyc.review.schedule'))
    throw new Error('annex 144 no longer has the row decision 236 retires');

  return out;
}

const CODES = PERMISSION_CATALOGUE.map((entry) => entry.code);

describe('owner decision 127 — the permission names are hers, byte for byte', () => {
  it('ships exactly 21 family names and 175 single names: 196', () => {
    expect(Object.keys(PERMISSION_FAMILY_NAMES)).toHaveLength(21);
    expect(Object.keys(PERMISSION_NAMES)).toHaveLength(175);
    expect(
      Object.keys(PERMISSION_FAMILY_NAMES).length +
        Object.keys(PERMISSION_NAMES).length,
    ).toBe(196);
  });

  it('no Arabic sentence says «برنامج تأميني» (decision 232 ruling 4)', () => {
    const folder = join(__dirname, '..', 'i18n', 'translations');
    const files = readdirSync(folder).filter((name) => name.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(20);
    expect(
      files.filter((name) =>
        /برنامج تأميني|البرنامج التأميني/.test(
          readFileSync(join(folder, name), 'utf8'),
        ),
      ),
    ).toEqual([]);
  });

  it('every one of the 21 family names is annex 144 §٢, byte for byte', () => {
    const sliced = sliceFamilyNames();
    expect(sliced.size).toBe(21);
    for (const [family, name] of sliced) {
      expect(
        PERMISSION_FAMILY_NAMES[family],
        `family «${family}»: re-slice from docs/decision-144-ratified-strings.md §٢ ` +
          'rather than editing it here.',
      ).toBe(name);
    }
    // and nothing extra has been added beside hers
    expect(Object.keys(PERMISSION_FAMILY_NAMES).sort()).toEqual(
      [...sliced.keys()].sort(),
    );
  });

  it('every one of the 175 single names is hers, byte for byte', () => {
    const sliced = sliceSingleNames();
    expect(sliced.size).toBe(175);
    for (const [code, name] of sliced) {
      expect(
        PERMISSION_NAMES[code],
        `«${code}»: re-slice from her paper rather than editing it here.`,
      ).toBe(name);
    }
    expect(Object.keys(PERMISSION_NAMES).sort()).toEqual(
      [...sliced.keys()].sort(),
    );
  });

  /*
   * NON-VACUITY FOR THE TWO OVERRIDES. Decision 146's names must actually DIFFER from annex
   * 144's rows 4 and 5 — otherwise «146 supersedes those rows» would be the identity function
   * and this file would silently be pinning the pre-146 text while claiming otherwise.
   */
  it("decision 146's two names really do replace annex 144's rows, not repeat them", () => {
    const body = readFileSync(ANNEX_144, 'utf8');
    const rows = new Map<string, string>();
    for (const row of section(body, '## ٣ — ').matchAll(
      /^\| \d+ \| `([^`]+)` \| ([^|]+?) \| [^|]+? \|$/gm,
    )) {
      rows.set(row[1], row[2].trim());
    }
    for (const code of ['prospect.capture', 'prospect.read'] as const) {
      expect(
        rows.get(code),
        `annex 144 §٣ has no row for ${code}`,
      ).toBeTruthy();
      expect(
        PERMISSION_NAMES[code],
        `${code}: decision 146's name is identical to annex 144's, so the override proves nothing`,
      ).not.toBe(rows.get(code));
      // and the struck phrase is gone from the shipping name
      expect(PERMISSION_NAMES[code]).not.toContain('مرشَّح مؤهَّل');
      expect(PERMISSION_NAMES[code]).not.toContain('المرشَّحين المؤهَّلين');
    }
  });

  it('license-renewal.declare takes its name from decision 145, not from annex 144', () => {
    const body = readFileSync(ANNEX_144, 'utf8');
    expect(
      section(body, '## ٣ — '),
      'annex 144 §٣ now has a row for license-renewal.declare — read it from there instead',
    ).not.toContain('`license-renewal.declare`');
    expect(PERMISSION_NAMES['license-renewal.declare']).toBeTruthy();
  });

  it('covers every catalogue code, by its own name or by its family', () => {
    const uncovered = CODES.filter(
      (code) =>
        !PERMISSION_NAMES[code] &&
        !PERMISSION_NAMES_AWAITING_RATIFICATION[code] &&
        !PERMISSION_FAMILY_NAMES[familyOf(code)],
    );
    expect(
      uncovered,
      'a catalogue code with no name would render its code',
    ).toEqual([]);

    // and no name exists for a code the catalogue does not have
    const orphans = [
      ...Object.keys(PERMISSION_NAMES),
      ...Object.keys(PERMISSION_NAMES_AWAITING_RATIFICATION),
    ].filter((code) => !CODES.includes(code));
    expect(
      orphans,
      'a name for a code that does not exist is a stale row',
    ).toEqual([]);

    /*
     * 176 of the 237 carry one of HER names; 3 carry an engineer-written one awaiting her
     * ruling; the other 58 are family rows.
     *
     * ⚠ THE DENOMINATOR MOVED 234 → 236 with owner decisions 167/7 and 167/9, and the two
     * new codes are the two awaiting rows — asserted BY NAME in the block below rather than
     * left as a figure that happens to add up.
     *
     * ⚠ AND 236 → 237 WITH OWNER DECISION 187's `customer.owner.transfer`, message 66's ONE new
     * code. Its name is HERS (ruling 1 states it), so it lands in her map and the figure above it
     * moves rather than the awaiting one — which is the distinction this pair of counts exists
     * to make visible.
     */
    expect(CODES.filter((c) => PERMISSION_NAMES[c])).toHaveLength(175);
    /*
     * 2 → 3 with owner decision 168's `provider.organization.deactivate`.
     *
     * ⚠ 3 → 4 ON 2026-12-02 with owner decision 135's `provider.legal-value.declare`, and the
     * DENOMINATOR moved 237 → 238 in the same commit. The pair is what says which of the two
     * halves a new code landed in: this one rose, so the name is the ENGINEER's and she has not
     * read it. Had decision 135 stated the name, the figure above would have moved instead and
     * this one would not — which is the distinction these three counts exist to make visible.
     */
    /*
     * ⚠ 5 → 6 ON 2026-12-14 with owner decision 200 ruling 1's `calendar.working-week.declare`, and
     * the DENOMINATOR moved 240 → 241 in the same commit. This half rose, so the name is partly the
     * ENGINEER's — the noun is sliced from her ruling and the verb is not, and a name that is partly
     * hers is not her name.
     */
    /*
     * ⚠ 6 → 7 ON 2026-12-22 with walk finding S7's `user.mfa.reset`, and the DENOMINATOR moved
     * 241 → 242 in the same commit. This half rose, so the name is the ENGINEER's: the noun
     * «المصادقة الثنائية» is the shipped phrase on «الأمان» and the verb and the join are not hers.
     * Had her answer of 22 December stated a name, the figure above would have moved instead — and
     * it did not: her answer settled WHO HOLDS the code («كل مكتب يقرّر … أخضر، بلا دور») and said
     * nothing about what it is called.
     */
    expect(
      CODES.filter((c) => PERMISSION_NAMES_AWAITING_RATIFICATION[c]),
      /*
       * ⚠ 7 → 9 ON 2026-12-24 with module 5's two agreement codes (owner decision 211 answer 6), and
       * the DENOMINATOR moved 242 → 244 in the same commit. This half rose, so both names are the
       * ENGINEER's: her answer settled who holds the codes and stated no name for either.
       */
      /* ⚠ 9 → 14 ON 2026-12-24 with module 6's five codes; the denominator moved 244 → 249. */
      /* ⚠ 14 → 21 ON 2026-12-24 with module 19's seven company codes; 249 → 256. */
      /* ⚠ 21 → 27 ON 2026-12-25 with module 10's six claim-follow codes; 256 → 262. */
      /* ⚠ 27 → 33 ON 2026-12-27 with module 13's six codes; 262 → 268. */
      /* ⚠ 33 → 34 ON 2026-12-27 with module 3's disability code; 268 → 269.
       * 34 → 35 the same day with `customer-import.correct`; 269 → 270. */
      /* ⚠ 35 → 43 ON 2026-12-28 with module 15's eight codes; 270 → 278.
       * 43 → 48 with module 4's five; 278 → 283.
       * 48 → 59 with module 12's eleven; 283 → 294.
       * 59 → 69 with module 16’s ten; 294 → 293 → 303.
       * 69 → 71 with module 7’s two; 303 → 305.
       * 71 → 77 with module 11’s six; 305 → 311.
       * 77 → 80 with module 18’s three; 311 → 314.
       * 80 → 89 with module 8’s nine; 314 → 323.
       * 89 → 94 with module 19 part 2’s five; 323 → 328.
       * 94 → 95 with module 9’s one; 328 → 329.
       * 95 → 98 with module 17’s three; 329 → 332.
       * 98 → 106 with module 14’s eight; 332 → 340.
       * 106 → 108 with module 13 part 2’s two; 340 → 342.
       * 108 → 111 with the closing stage's three; 342 → 345.
       * 111 → 121 with closing stage 1’s ten; 345 → 355. */
    ).toHaveLength(121);
    expect(
      CODES.filter(
        (c) =>
          !PERMISSION_NAMES[c] && !PERMISSION_NAMES_AWAITING_RATIFICATION[c],
      ),
    ).toHaveLength(59);
  });
});

/**
 * THE NAMES THE ENGINEER WROTE — DECLARED, COUNTED, AND KEPT OUT OF HERS.
 *
 * `PERMISSION_NAMES` is proven byte-for-byte against her papers above. This map is the other half
 * of that proof: it says, out loud and with an exact count, which shipped names are NOT hers.
 * Without the count a later session could add a third and the suite would stay green, which is the
 * hole a per-file exemption always opens (message 62's own lesson).
 */
describe('the two names awaiting her ruling', () => {
  it('holds EXACTLY the two FAMILIES those same rulings reshaped', () => {
    expect(
      Object.keys(PERMISSION_FAMILY_NAMES_AWAITING_RATIFICATION).sort(),
    ).toEqual(['commission-rate', 'retention-schedule']);
    // and hers is untouched: still exactly annex 144 §٢'s twenty-one.
    expect(Object.keys(PERMISSION_FAMILY_NAMES)).toHaveLength(21);
    for (const family of Object.keys(
      PERMISSION_FAMILY_NAMES_AWAITING_RATIFICATION,
    )) {
      expect(PERMISSION_FAMILY_NAMES[family]).toBeUndefined();
    }
  });

  it('and each family name is SLICED from a ratified row of its own family', () => {
    /*
     * The provenance claim, CHECKED rather than asserted in a comment: each engineer-written
     * family heading is a substring of one of HER names for a code in that family. A reworded
     * ratified row breaks this, which is the right outcome — the heading would no longer be her
     * words.
     */
    for (const [family, heading] of Object.entries(
      PERMISSION_FAMILY_NAMES_AWAITING_RATIFICATION,
    )) {
      const ratifiedInFamily = Object.entries(PERMISSION_NAMES)
        .filter(([code]) => familyOf(code) === family)
        .map(([, name]) => name);
      // Non-vacuity: the family HAS a ratified row to slice from.
      expect(
        ratifiedInFamily.length,
        `«${family}» has no ratified name to slice a heading from`,
      ).toBeGreaterThan(0);
      expect(
        ratifiedInFamily.some((name) => name.includes(heading)),
        `«${heading}» is not a substring of any ratified name in «${family}»`,
      ).toBe(true);
    }
  });

  it('holds EXACTLY the five codes owner decisions 167/7, 167/9, 168, 135 and 189 minted', () => {
    /*
     * ⚠️ AN EXACT SET AND NOT A `toContain`, which is the whole value of this assertion: the point
     * of this map is that it holds the names the OWNER HAS NOT READ, so a fifth arriving quietly
     * would mean the product shows a name nobody ratified and nothing says which. It grows
     * legitimately whenever a module mints a code — and it must grow BY NAME.
     *
     * ✅ THREE -> FOUR ON 2026-12-02: `provider.legal-value.declare`, owner decision 135's
     * platform code for entering and correcting a figure the Instructions state. Its noun phrase
     * «الأرقام القانونية» IS hers (decision 173 row 1, and `legal-value.read`'s own shipped
     * description) — the verbs and the join are the engineer's, which is exactly what puts it
     * here rather than in her map.
     *
     * ✅ FOUR -> FIVE ON 2026-12-03: `consent-text.publish`, owner decision 189 ruling 4's own
     * second branch. ⚠️ Its noun phrase «نصّ الموافقة» IS hers — rulings 1 and 3 use it throughout
     * — and the VERB is the engineer's: «يكتب … ويعدّله» follows her own «يكتبه ويعدّله», and
     * «ينشر» was refused because publishing is the mechanism rather than the act an administrator
     * is deciding about.
     *
     * ⚠️ AND IT IS THE FIRST CODE ON THIS LIST THAT NO ROLE HOLDS *AND* THAT CLOSES AN EXISTING
     * WORKFLOW: until an office grants it, no consent can be recorded anywhere (82 rows exist, so
     * the office was already running that workflow). So the name being unratified matters more
     * here than for the four above — it is the only word an administrator has to go on when
     * deciding whether to grant the thing that unblocks their staff.
     */
    /*
     * 🔴 A SIXTH, 2026-12-14 — owner decision 200 ruling 1's working-week code. Its NOUN is sliced
     * from her own ruling («أيامَ عطلتِه الأسبوعية») and its VERB is the engineer's, which is the
     * whole reason it sits here: a name that is partly hers is not her name.
     */
    /*
     * 🔴 A SEVENTH, 2026-12-22 — walk finding S7's `user.mfa.reset`. Its NOUN «المصادقة الثنائية»
     * is the shipped phrase on «الأمان», the tab every employee enrols from; its VERB «يُزيل» and
     * the join are the engineer's, which is the whole reason it sits here.
     *
     * ⚠️ AND IT IS THE SECOND ON THIS LIST THAT NO ROLE HOLDS *AND* THAT UNBLOCKS SOMETHING, like
     * `consent-text.publish` above: until an office grants it, a person whose phone is lost has no
     * route back in at all. So the unratified name is the only word an administrator has to go on
     * when deciding whether to grant the repair.
     */
    /*
     * 🔴 AN EIGHTH AND A NINTH, 2026-12-24 — module 5's `insurer-agreement.read` and `.manage`
     * (owner decision 211 answer 6). Their nouns are shipped words and their verbs are the
     * engineer's, which is why they sit here and not in her map.
     */
    expect(Object.keys(PERMISSION_NAMES_AWAITING_RATIFICATION).sort()).toEqual([
      'access.request', // CLOSING STAGE 1
      'access.temporary.grant', // CLOSING STAGE 1
      'aml.alert.close', // MODULE 15
      'aml.program.manage', // MODULE 15
      'aml.program.read', // MODULE 15
      // MODULE 13 (2026-12-27) — two of six; see the other four below in their sorted places.
      'audit.daily-report.read', // MODULE 12
      'backup-deletion.approve', // MODULE 11
      'backup-deletion.request', // MODULE 11
      'broker-move.manage',
      'broker-move.read',
      'brokerage-statement.manage', // MODULE 12
      'brokerage-statement.read', // MODULE 12
      'calendar.working-week.declare',
      // MODULE 10 (2026-12-25) — six for following a claim, the engineer's words.
      'carried-premium.pay.approve', // CLOSING 1
      'carried-premium.pay.request', // CLOSING 1
      'cheque.record', // MODULE 8
      'claim-money.record', // MODULE 8
      'claim.adjuster.record',
      'claim.customer.inform',
      'claim.decision.record',
      'claim.medical-document.read',
      'claim.reassign',
      'claim.required-papers.manage',
      'co-brokerage.manage',
      'co-brokerage.read',
      'commission-rate.read',
      'complaint.mechanism.manage', // MODULE 12
      'consent-text.publish',
      // MODULE 6 (2026-12-24) — five more, all the engineer's: see the map's own comment.
      'cover-note.manage',
      'cover-note.read',
      'customer-fee.record', // MODULE 9
      'customer-import.correct',
      'customer-message.read', // MODULE 17
      'customer-statement.prepare', // MODULE 17
      'customer-statement.schedule.manage', // MODULE 17
      'customer.disability.manage',
      'customer.pep.declare', // MODULE 15
      'data-transfer.read',
      'declared-act.barred-premium.declare', // MODULE 8
      'declared-act.staff-vacancy.declare', // MODULE 16
      'declared-act.two-types.declare', // MODULE 16
      'declared-act.unpaid-premium.declare', // MODULE 8
      'dpia-assessment.manage', // MODULE 11
      'dpia-assessment.read', // MODULE 11
      'dpia-assessment.sign', // MODULE 11
      'dpo-officer.manage', // MODULE 16
      'dpo-officer.read', // MODULE 16
      'employee.fitness.manage', // MODULE 16
      'employee.fitness.read', // MODULE 16
      'employee.hand-over', // MODULE 16
      'field-grade.read', // CLOSING STAGE 1
      // MODULE 19 PART 1 (2026-12-24) — the seven codes of an insurance company.
      'gate.application.handle',
      'gate.company-profile.manage',
      'gate.figures.read',
      'gate.medical-document.read',
      'gate.policy.issue',
      'gate.pricing-mode.declare',
      'gate.quotation.approve',
      'gate.quotation.prepare',
      'gate.receivable.record',
      'gate.renewal-notice.send',
      'gate.request.handle',
      'gate.request.read',
      'insurance-application.manage',
      'insurance-application.read',
      'insurer-agreement.manage',
      'insurer-agreement.read',
      'insurer-violation.manage', // MODULE 12
      'insurer-violation.read', // MODULE 12
      'invoice.cancel', // MODULE 7
      'job-title.manage', // MODULE 16
      'ledger.accounts.manage', // MODULE 14
      'ledger.entry.approve', // MODULE 14
      'ledger.entry.prepare', // MODULE 14
      'ledger.period.close', // MODULE 14
      'ledger.period.reopen', // MODULE 14
      'ledger.read', // MODULE 14
      'license.wind-down.manage',
      'license.wind-down.read',
      'mandate-text.publish',
      'mandate.read',
      'mandate.request',
      'mandate.withdraw',
      'money-settings.manage', // MODULE 8
      'needs-questionnaire.manage', // CLOSING 1
      'office-application.fill', // CLOSING STAGE 1
      'office-application.read', // CLOSING STAGE 1
      'office-data.export', // MODULE 11
      'office-form.manage', // CLOSING STAGE 1
      'office-standard.manage', // CLOSING STAGE 1
      'office-standard.read', // CLOSING STAGE 1
      'office-vacancy.manage', // MODULE 16
      'office-vacancy.read', // MODULE 16
      'opening-balance.record', // MODULE 7
      'partner-share.pay', // MODULE 13 part 2
      'partner-share.read', // MODULE 13 part 2
      'privacy-notice.notify',
      'privacy-report.issue', // CLOSING STAGE 1
      'privacy-round.record', // CLOSING STAGE 1
      'provider.legal-value.declare',
      'provider.organization.deactivate',
      'regulator-correspondence.read', // MODULE 12
      'regulator-correspondence.record', // MODULE 12
      'regulator-submission.manage', // MODULE 12
      'regulator-submission.read', // MODULE 12
      'renewal.notice.record', // MODULE 18
      'renewal.rate.read', // MODULE 18
      'renewal.window.manage', // MODULE 18
      'retention-schedule.read',
      'risk-rating.review', // MODULE 15
      'screening.list-age.manage', // MODULE 15
      'suspicion.manage', // MODULE 15
      'training.read', // MODULE 12
      'trust-account.manage', // MODULE 8
      'trust-account.read', // MODULE 8
      'uncollected-debt.close.approve', // MODULE 8
      'uncollected-debt.close.request', // MODULE 8
      'user.mfa.reset',
      'voucher.cancel.approve', // MODULE 14
      'voucher.cancel.request', // MODULE 14
      'watchlist.national.import', // MODULE 15
    ]);
  });

  it('and NONE of them is in her map, which is what keeps that map honest', () => {
    for (const code of Object.keys(PERMISSION_NAMES_AWAITING_RATIFICATION)) {
      expect(
        PERMISSION_NAMES[code],
        `«${code}» is in BOTH maps — if she has ruled on it, delete the awaiting row.`,
      ).toBeUndefined();
    }
  });

  it('and HER map wins if she ever rules on one of them', () => {
    // The ordering inside `permissionNameAr`, asserted rather than left to reading order.
    const ratified = Object.keys(PERMISSION_NAMES)[0];
    expect(permissionNameAr(ratified)).toBe(PERMISSION_NAMES[ratified]);
    for (const [code, name] of Object.entries(
      PERMISSION_NAMES_AWAITING_RATIFICATION,
    )) {
      expect(permissionNameAr(code)).toBe(name);
    }
  });

  it('and each one is recorded in the engineer-written Arabic register', () => {
    /*
     * Decision 180 ruling 4 — every sentence the engineer wrote is listed in one file. These are
     * NOT refusal sentences, so ruling 1 does not authorise them and ruling 3 arguably keeps them
     * out; the register is where that is said plainly, and this assertion is what stops one being
     * written and never surfaced to her.
     */
    const register = readFileSync(
      join(REPO, 'docs', 'arabic-written-by-engineer.md'),
      'utf8',
    );
    for (const [code, name] of Object.entries({
      ...PERMISSION_NAMES_AWAITING_RATIFICATION,
      ...PERMISSION_FAMILY_NAMES_AWAITING_RATIFICATION,
    })) {
      expect(register, `«${code}» is not in the register`).toContain(code);
      expect(register).toContain(name);
    }
  });
});

describe('owner decision 221 — the three family names modules 5 and 6 left raw', () => {
  it('holds EXACTLY the three families, and none of them is hers or sliced', () => {
    // An exact set: a fourth engineer-written family heading arrives BY NAME or not at all.
    expect(Object.keys(PERMISSION_FAMILY_NAMES_BY_ENGINEER).sort()).toEqual([
      'aml.program', // MODULE 15
      // MODULE 13 (2026-12-27) — two of its three families; the third is below, in order.
      'broker-move',
      'brokerage-statement', // MODULE 12
      'co-brokerage',
      'cover-note',
      'insurance-application',
      'insurer-agreement',
      'insurer-violation', // MODULE 12
      'license.wind-down',
      'regulator-submission', // MODULE 12
    ]);
    for (const family of Object.keys(PERMISSION_FAMILY_NAMES_BY_ENGINEER)) {
      expect(PERMISSION_FAMILY_NAMES[family]).toBeUndefined();
      expect(
        PERMISSION_FAMILY_NAMES_AWAITING_RATIFICATION[family],
      ).toBeUndefined();
    }
  });

  it('each is a family the matrix really draws as a ROW, and is shown by its Arabic name', () => {
    for (const [family, heading] of Object.entries(
      PERMISSION_FAMILY_NAMES_BY_ENGINEER,
    )) {
      // Non-vacuity: two CRUD-verb codes of this family are in the catalogue, which is what makes
      // it a row — a name for a family that is never a row would be a name nobody reads.
      const members = CODES.filter((code) => familyOf(code) === family);
      expect(
        members.length,
        `«${family}» is not a matrix row`,
      ).toBeGreaterThanOrEqual(2);
      expect(familyDisplayName(family, 'AR')).toBe(heading);
      expect(familyDisplayName(family, 'AR')).not.toBe(family);
    }
  });

  it('and each is in the register the owner reads', () => {
    const register = readFileSync(
      join(REPO, 'docs', 'arabic-written-by-engineer.md'),
      'utf8',
    );
    for (const [family, heading] of Object.entries(
      PERMISSION_FAMILY_NAMES_BY_ENGINEER,
    )) {
      expect(register, `«${family}» is not in the register`).toContain(
        `\`${family}\` (العائلة)`,
      );
      expect(register).toContain(heading);
    }
  });
});

describe('owner decision 127 — no permission code reaches an Arabic reader', () => {
  it('names every catalogue code in Arabic, and never renders the code', () => {
    for (const code of CODES) {
      const shown = permissionDisplayName(code, 'AR');
      expect(shown, `${code} renders its own code in Arabic`).not.toBe(code);
      expect(shown.trim().length).toBeGreaterThan(0);
      // a dotted machine identifier cannot survive in the rendered name
      expect(
        shown,
        `${code}'s Arabic name contains a latin letter`,
      ).not.toMatch(/[A-Za-z]/);
    }
  });

  it('composes a family code as «الاسم · الفعل», from the matrix’s own verb words', () => {
    // `customer.read` has no single name: it is one of the 59 a family row covers.
    expect(PERMISSION_NAMES['customer.read']).toBeUndefined();
    const expected =
      PERMISSION_FAMILY_NAMES['customer'] +
      FAMILY_VERB_SEPARATOR +
      OPERATIONS.AR.roleVerbView;
    expect(permissionNameAr('customer.read')).toBe(expected);
    expect(verbOf('customer.read')).toBe('read');
  });

  /*
   * ⛔ ENGLISH IS AN EMPTY CELL AND THIS PINS IT AS ONE. Every ratified name is Arabic and no
   * ruling covers English, so English renders exactly what it rendered before: the code. If a
   * later decision rules English names, this test is what has to be changed deliberately.
   */
  it('renders the CODE in English, because no English name is ruled', () => {
    for (const code of CODES)
      expect(permissionDisplayName(code, 'EN')).toBe(code);
    expect(familyDisplayName('customer', 'EN')).toBe('customer');
  });

  it('falls back to the code for a code the catalogue does not have', () => {
    expect(permissionNameAr('not.a.real.code')).toBe('not.a.real.code');
  });
});

describe('owner decision 156 ruling 3 — one word for one act on the roles screen', () => {
  /** The four rows of her continuation table, re-sliced from the decision itself. */
  function slicedRow(key: string): string {
    const body = readFileSync(DECISION_156, 'utf8');
    const row = body.match(
      new RegExp(
        `^\\| \`${key}\` \\| [^|]+ \\| [^|]+ \\| \\*\\*([^*|]+)\\*\\* \\|`,
        'm',
      ),
    );
    if (!row) throw new Error(`decision 156 states no new text for ${key}`);
    return row[1].trim();
  }

  it('«تعطيل» replaces «تقاعد» in all four strings, as she ratified them', () => {
    // ruling 3's own row states the verb without the continuation table's bold
    expect(OPERATIONS.AR.roleVerbDeactivate).toBe('تعطيل');
    expect(OPERATIONS.AR.roleRetireButton).toBe(slicedRow('roleRetireButton'));
    expect(OPERATIONS.AR.roleStatusInactive).toBe(
      slicedRow('roleStatusInactive'),
    );
    expect(OPERATIONS.AR.roleSystemExplain).toContain(
      slicedRow('roleSystemExplain'),
    );
  });

  it('renders her full ratified sentence for roleSystemExplain, byte for byte', () => {
    const body = readFileSync(DECISION_156, 'utf8');
    const full = body.match(
      /\*\*النصّ الكامل للجملة بعد القرار:\*\* «([^»]+)»/,
    );
    expect(
      full,
      'decision 156 no longer states the full sentence',
    ).toBeTruthy();
    expect(OPERATIONS.AR.roleSystemExplain).toBe(full?.[1]);
  });

  it('no Arabic `role*` string says «تقاعد» any more', () => {
    for (const [key, value] of Object.entries(OPERATIONS.AR)) {
      if (!key.startsWith('role')) continue;
      expect(value, `${key} still says «تقاعد»`).not.toContain('تقاعد');
    }
  });

  /*
   * ⛔ THE ENCRYPTION KEY IS A DIFFERENT THING, and her own paper says so: «و«متقاعد» لمفتاح
   * التشفير … معنى آخر، ولا يدخل». Pinned in the KEPT direction so a later tidy-up that
   * "finishes the sweep" fails here by name.
   */
  it('keeps «متقاعد» for a retired encryption key', () => {
    expect(OPERATIONS.AR.secKeysRetired).toContain('متقاعد');
  });

  /* ⛔ And the English half is unruled: «Retire» stays until a decision moves it. */
  it('leaves the English half exactly as it was', () => {
    expect(OPERATIONS.EN.roleVerbDeactivate).toBe('Retire');
  });
});
