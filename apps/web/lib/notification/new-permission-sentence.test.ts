import { describe, expect, it } from 'vitest';

import { PERMISSION_CATALOGUE } from '../../e2e/fixtures/role-permissions';
import { describePermission } from '../admin/permission-descriptions';
import { permissionNameAr } from '../admin/permission-names';
import { DESTINATION_GROUPS } from '../../components/app/destinations';
import { translate, type TranslationKey } from '../i18n/translations';
import { newPermissionSentence } from './new-permission-sentence';

/**
 * 🔴 OWNER DECISION 156 RULING 2 — THE BELL DOES NOT SAY THE SAME WORDS TWICE.
 *
 * Her sentence (decision 133) has a NAME slot and a DESCRIPTION slot. 158 of the 196 ratified
 * names are sliced out of the opening of the very description that follows them, so once
 * decision 127's names shipped the bell would have read:
 *
 *   «صلاحية جديدة في النظام: يُقرّ بأن ترخيص المكتب قيد التجديد. يُقرّ بأن ترخيص المكتب قيد
 *    التجديد، وأنه لم يصله…»
 *
 * Her ruling: where the name is inside the description, print the already-ratified sentence
 * that has NO name slot. ⛔ Neither template's words change — only which is chosen.
 *
 * And its second half, «الشرح الذي ينتهي بنقطة لا تُضاف بعده نقطة ثانية»: 17 of the 234 Arabic
 * descriptions already end in a full stop and the template writes its own after the slot.
 */

const t = ((key: TranslationKey, vars?: Record<string, string>) =>
  translate('AR', key, vars)) as (
  key: TranslationKey,
  vars?: Record<string, string>,
) => string;

const tEn = ((key: TranslationKey, vars?: Record<string, string>) =>
  translate('EN', key, vars)) as (
  key: TranslationKey,
  vars?: Record<string, string>,
) => string;

const notice = (code: string) => ({ code, screen: null, routes: ['GET /x'] });

/** The same notice with a screen the nav map really has, so the clause IS rendered. */
const noticeWithScreen = (code: string, screen: string) => ({
  code,
  screen,
  routes: ['GET /x'],
});

const AR_TEMPLATES = [
  'notifNewPermissionSentence',
  'notifNewPermissionSentenceNoName',
] as const;

const CLAUSE_AR = ' تتحكّم في: {controls}.';
const CLAUSE_EN = ' It controls: {controls}.';

describe('owner decision 156 ruling 2 — the new-permission sentence', () => {
  it('prints a sliced name ONCE, not twice — license-renewal.declare', () => {
    const code = 'license-renewal.declare';
    const name = permissionNameAr(code);
    const sentence = newPermissionSentence(notice(code), t, 'AR');

    // The name IS the opening of its own description, which is why this case exists.
    expect(describePermission(code, 'AR')).toContain(name);
    // So the words appear exactly once in the rendered sentence.
    expect(sentence.split(name).length - 1).toBe(1);
  });

  it('writes no «..» after a description that already ends in a full stop', () => {
    const code = 'license-renewal.declare';
    // The precondition, asserted rather than assumed: this is one of the 17 that end in a stop.
    expect(describePermission(code, 'AR')?.trimEnd().endsWith('.')).toBe(true);
    expect(newPermissionSentence(notice(code), t, 'AR')).not.toContain('..');
  });

  it('still prints name THEN description when the name is not inside it', () => {
    // `retention.archive.retrieve` is one of the 17 names that are the owner's own words rather
    // than a slice, so it is NOT in its description and her name slot is the right one.
    const code = 'retention.archive.retrieve';
    const name = permissionNameAr(code);
    const description = describePermission(code, 'AR') ?? '';
    expect(description).not.toContain(name);

    const sentence = newPermissionSentence(notice(code), t, 'AR');
    expect(sentence).toContain(name);
    expect(sentence).toContain(description);
    expect(sentence.indexOf(name)).toBeLessThan(sentence.indexOf(description));
  });

  it('prints a family name for a code a family row covers', () => {
    // `customer.read` has no single name; «عميل · عرض» is not in its description, so it is named.
    const sentence = newPermissionSentence(notice('customer.read'), t, 'AR');
    expect(sentence).toContain(permissionNameAr('customer.read'));
  });

  /*
   * NON-VACUITY, and it is what makes the ruling checkable rather than asserted. If EVERY code
   * took the no-name branch the first three tests would still pass — so the split is measured
   * against the whole catalogue and both sides must be non-empty, at her own figures.
   */
  /*
   * ⚠️ 76 → 78 ON 2026-11-30, AND THE DIRECTION IS THE INFORMATIVE HALF. Owner decisions 167/7 and
   * 167/9 minted `commission-rate.read` and `retention-schedule.read`, and BOTH land in the
   * «named, not contained» half — because neither `commission-rate` nor `retention-schedule` is one
   * of annex 144 §٢'s 21 family rows, so each needs a name of its own. Those are the two names the
   * engineer wrote and she has not ruled on, declared in `PERMISSION_NAMES_AWAITING_RATIFICATION`.
   *
   * ⚠️ AND 79 → 80 ON 2026-12-02, IN THE SAME HALF AND FOR A DIFFERENT REASON. Owner decisions
   * 185/187 minted `customer.owner.transfer`, and its name «نقل العميل لموظف آخر» is HERS — so
   * unlike the two above it is in `PERMISSION_NAMES` proper. It lands in «named, not contained»
   * because her DESCRIPTION («يغيّر الموظف المسؤول عن العميل أو العميل المحتمل أو المرتقب…») is a
   * sentence about what the code DOES and does not quote its own name — which is the ordinary
   * shape for a code whose family (`customer.owner`) has one member.
   */
  it('splits the catalogue the way her table does: 158 contained, 82 not', () => {
    let contained = 0;
    let named = 0;
    for (const entry of PERMISSION_CATALOGUE) {
      const name = permissionNameAr(entry.code);
      const description = describePermission(entry.code, 'AR') ?? '';
      if (description.includes(name)) contained += 1;
      else named += 1;
    }
    /* ⚠️ 158 → 155 ON 2026-12-25 — module 10 marks `claim.assess`, `claim.settle.approve` and
       `claim.settle.second-approve` as no longer used («قرارات ٩ تشرين الأول» رقم ٤٣). Each description now
       opens «لا يفعل شيئاً اليوم», so it no longer CONTAINS its name and the three move to the
       NAMED half. The names are untouched: an old role still shows what it holds. */
    /* ⚠️ 155 → 154 — module 12: `kyc.review.schedule` opens nothing any more and says so, for the
       same reason as the three above. */
    expect(contained).toBe(154);
    /*
     * ⚠️ 80 → 81 ON 2026-12-02 with owner decision 135's `provider.legal-value.declare`, and the
     * side it landed on is the information this pair carries: its NAME («يُدخل الأرقام القانونية
     * لكل المكاتب ويصحّح ما أُدخل خطأً») is NOT a substring of its description, so the sentence
     * renders name-then-description rather than taking the no-name template. Had the name been
     * sliced out of its own description — which 158 of them are — `contained` would have moved
     * instead and this would not.
     *
     * ⚠️ 81 → 82 ON 2026-12-03 with owner decision 189 ruling 4's `consent-text.publish`, and it
     * lands on the SAME side for a different reason worth recording. Its name is «يكتب نصّ الموافقة
     * لمكتبه ويعدّله» and its description opens «يكتب نصّ الموافقة الخاص بمكتبه ويعدّله» — nearly
     * the same words and NOT a substring, because «الخاص بمكتبه» sits where «لمكتبه» does.
     *
     * ⟶ So this pair is also measuring something real here: a description that paraphrases its own
     *   name rather than containing it takes the name-then-description template, and a reader gets
     *   the phrase twice in slightly different words. ⛔ Reported rather than fixed by editing
     *   either string: the name is what the matrix row says and the description is what the
     *   grant decision is read from, and shortening one to make a counter move would be writing
     *   for the test.
     */
    /*
     * ⚠️ 82 → 83 AND 240 → 241 ON 2026-12-14 — owner decision 200 ruling 1's
     * `calendar.working-week.declare`, and it lands in the NAMED half, which this pair is what
     * reveals. Its description opens «يُعلن حاملُها أيامَ عطلةِ مكتبِه الأسبوعية» and its name is
     * «يُعلن أيامَ عطلةِ مكتبِه الأسبوعية» — the same phrase with the holder named, so the
     * description does not CONTAIN the name byte for byte and the sentence takes the
     * name-then-description template. ⛔ Neither string is shortened to move a counter: the name
     * is what the matrix row says and the description is what the grant decision is read from.
     */
    /*
     * ⚠️ 83 → 84 AND 241 → 242 ON 2026-12-22 — walk finding S7's `user.mfa.reset`, and it lands in
     * the NAMED half, which this pair is what reveals. Its name is «يُزيل المصادقة الثنائية عن
     * حساب شخص آخر ليقترن من جديد» and its description opens «يُزيل مُصادِق شخص آخر» — the same act
     * said two ways, so the description does not CONTAIN the name byte for byte and the sentence
     * takes the name-then-description template. ⛔ Neither string is shortened to move a counter:
     * the name is the matrix row and the description is what the grant decision is read from.
     */
    /* ⚠️ 84 → 86 AND 242 → 244 ON 2026-12-24 — module 5's two agreement codes (owner decision
       211 answer 6). Both land in the NAMED half: neither name is contained in its description. */
    /* ⚠️ 86 → 91 AND 244 → 249 ON 2026-12-24 — module 6's five codes, all in the NAMED half. */
    /* ⚠️ 91 → 98 AND 249 → 256 ON 2026-12-24 — module 19's seven company codes, NAMED half. */
    /* ⚠️ 98 → 107 AND 256 → 262 ON 2026-12-25 — module 10: six new claim codes in the NAMED
       half, and the three retired ones that moved into it (see `contained` above). */
    /* ⚠️ 107 → 113 AND 262 → 268 ON 2026-12-27 — module 13's six codes, all in the NAMED half. */
    /* ⚠️ 113 → 114 AND 268 → 269 ON 2026-12-27 — module 3's disability code. */
    /* ⚠️ 114 → 115 AND 269 → 270 the same day — correcting a refused import row. */
    /* ⚠️ 115 → 123 AND 270 → 278 ON 2026-12-28 — module 15's eight codes, all in the NAMED half. */
    /* ⚠️ 123 → 128 AND 278 → 283 — module 4's five. */
    /* ⚠️ 128 → 139 AND 283 → 294 — module 12's eleven codes, all in the NAMED half. */
    /* ⚠️ 139 → 140 — `kyc.review.schedule` moved into it (see `contained`). */
    /* ⚠️ 140 → 139 AND 294 → 293 — module 16: `kyc.review.schedule` left the catalogue (owner
       decision 236). */
    /* ⚠️ 139 → 149 AND 293 → 303 — module 16’s ten codes, all in the NAMED half. */
    /* ⚠️ 149 → 151 AND 303 → 305 — module 7’s two, both in the NAMED half.
     * ⚠️ 151 → 157 AND 305 → 311 — module 11’s six codes, all in the NAMED half. */
    /* ⚠️ 157 → 160 AND 311 → 314 — module 18’s three, all in the NAMED half. */
    /* ⚠️ 160 → 169 AND 314 → 323 — module 8’s nine, all in the NAMED half. */
    /* ⚠️ 169 → 174 AND 323 → 328 — module 19 part 2’s five, all in the NAMED half. */
    /* ⚠️ 174 → 175 AND 328 → 329 — module 9’s `customer-fee.record`, in the NAMED half. */
    /* ⚠️ 175 → 178 AND 329 → 332 — module 17’s three, all in the NAMED half. */
    /* ⚠️ 178 → 186 AND 332 → 340 — module 14’s eight, in the NAMED half. */
    /* ⚠️ 186 → 188 AND 340 → 342 — module 13 part 2’s two, in the NAMED half. */
    /* ⚠️ 188 → 198 AND 342 → 352 — closing stage 1’s ten, in the NAMED half. */
    expect(named).toBe(198);
    expect(contained + named).toBe(352);
  });

  /*
   * ⛔ ENGLISH TAKES THE NO-NAME BRANCH, which is what it rendered before: 233 of the 234 codes
   * had no name at all. Putting an Arabic name into an English sentence would be inventing an
   * English behaviour nobody has ruled.
   */
  it('puts no Arabic name into the English sentence', () => {
    const code = 'retention.archive.retrieve';
    const sentence = newPermissionSentence(notice(code), tEn, 'EN');
    expect(sentence).not.toContain(permissionNameAr(code));
    expect(sentence).toContain(describePermission(code, 'EN') ?? '');
  });
});

/**
 * 🔴 OWNER DECISION 160 RULING 2 — THE ARABIC SENTENCE CARRIES NO ROUTE AND NO CODE.
 *
 * The final walk read «تتحكّم في: POST /rfqs (the art. 15/d declaration branch)» out of the
 * office administrator's bell. Her ruling: the Arabic sentence carries no api route, no
 * permission code and no Latin word, and where no screen can be named in Arabic the «تتحكّم
 * في:» clause is not rendered at all.
 */
describe('owner decision 160 ruling 2 — no route in the Arabic sentence', () => {
  /*
   * ⛔ THE NEW TEMPLATES ARE DERIVED AND CHECKED, NEVER COMPARED TO A COPY OF HER WORDS.
   *
   * Each no-screen template must be exactly its parent with her ruled clause deleted — so a
   * second word reworded beside the deletion fails here, which is «لا تتغيّر كلمة» made
   * checkable rather than promised in a comment.
   */
  it('each no-screen template is its parent minus exactly the ruled clause', () => {
    for (const key of AR_TEMPLATES) {
      for (const [language, clause] of [
        ['AR', CLAUSE_AR],
        ['EN', CLAUSE_EN],
      ] as const) {
        const parent = translate(language, key);
        const child = translate(language, `${key}NoScreen` as TranslationKey);
        // NON-VACUITY: the clause must really be in the parent, or the derivation below is the
        // identity function and this test would pass against two identical strings.
        expect(
          parent,
          `${key}/${language} no longer carries the clause`,
        ).toContain(clause);
        expect(child).toBe(parent.replace(clause, ''));
        expect(child).not.toBe(parent);
      }
    }
  });

  /*
   * ALL 234 CODES, which is the only honest denominator: the bell fires for whichever code an
   * office has not decided on yet, and «the one I checked reads well» is not a property of the
   * screen.
   */
  it('no Arabic sentence for any of the 240 codes carries a route or its own code', () => {
    // ⚠️ 237 → 238 on 2026-12-02: `customer.owner.transfer` (owner decisions 185/187).
    // ⚠️ 238 → 239 the same day: `provider.legal-value.declare` (owner decision 135).
    // ⚠️ 240 → 241 on 2026-12-14: `calendar.working-week.declare` (owner decision 200 ruling 1).
    /* ⚠️ 241 → 242 ON 2026-12-22 — walk finding S7's `user.mfa.reset`. See the pair above. */
    /* ⚠️ 242 → 244 ON 2026-12-24 — module 5's two agreement codes. See the pair above. */
    /* ⚠️ 244 → 249 ON 2026-12-24 — module 6's five codes. */
    /* ⚠️ 249 → 256 ON 2026-12-24 — module 19's seven company codes. */
    /* ⚠️ 256 → 262 ON 2026-12-25 — module 10's six claim codes. */
    /* ⚠️ 262 → 268 ON 2026-12-27 — module 13's six codes. */
    /* ⚠️ 268 → 269 ON 2026-12-27 — module 3's disability code. */
    expect(PERMISSION_CATALOGUE.length).toBe(352);
    const latinWord = /[A-Za-z]{2,}/;
    const offenders: string[] = [];
    for (const entry of PERMISSION_CATALOGUE) {
      const sentence = newPermissionSentence(notice(entry.code), t, 'AR');
      // The route the fixture supplies, the HTTP verb, and the code itself.
      if (
        sentence.includes('GET /x') ||
        sentence.includes(entry.code) ||
        latinWord.test(sentence)
      ) {
        offenders.push(`${entry.code}: ${sentence}`);
      }
    }
    expect(offenders, 'an Arabic bell sentence carries Latin text').toEqual([]);
  });

  it('and the «تتحكّم في:» clause is absent, not empty', () => {
    const sentence = newPermissionSentence(
      notice('license-renewal.declare'),
      t,
      'AR',
    );
    expect(sentence).not.toContain('تتحكّم في');
    // ⛔ And the rest of her sentence is still there — the clause went, the sentence did not.
    expect(sentence).toContain('صلاحية جديدة في النظام');
    expect(sentence).toContain('قرّر لمن تعطيها من مصفوفة الصلاحيات');
  });

  /*
   * THE OTHER DIRECTION, and without it the implementation could satisfy everything above by
   * never rendering the clause at all — which would delete a sentence of hers rather than
   * conditioning it.
   */
  it('a permission that DOES open a screen still names it, in Arabic', () => {
    const screen = DESTINATION_GROUPS.flatMap((g) => g.items)[0];
    const sentence = newPermissionSentence(
      noticeWithScreen('customer.read', screen.href),
      t,
      'AR',
    );
    expect(sentence).toContain('تتحكّم في');
    expect(sentence).toContain(translate('AR', screen.labelKey));
  });

  it('a screen the nav map does not have prints no path either', () => {
    // The href fallback is gone: an unmapped screen has no Arabic title, so printing its path
    // would be the same Latin-in-Arabic defect reached by a different branch.
    const sentence = newPermissionSentence(
      noticeWithScreen('customer.read', '/not-in-the-nav-map'),
      t,
      'AR',
    );
    expect(sentence).not.toContain('/not-in-the-nav-map');
    expect(sentence).not.toContain('تتحكّم في');
  });
});
