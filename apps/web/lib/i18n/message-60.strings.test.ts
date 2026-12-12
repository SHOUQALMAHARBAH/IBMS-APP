import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lookupOptional } from './translations';

/*
 * EVERY WORD MESSAGE 60 SHIPS IS A SLICE OF ONE ALREADY SHIPPING — §1 AND §2.
 *
 * ## The standing rule, and why this file re-slices rather than retyping
 *
 * ⛔ No Arabic word is invented: it is sliced from a shipping key (named), or the owner's, or an
 * empty cell. A test that hard-coded the expected text would be a SECOND HOME for her words, and the
 * copy is the one that drifts — so every expectation below is COMPUTED from the source key at test
 * time, exactly as `decision-170.strings.test.ts` does. If a source is reworded, the slice must move
 * with it or this file fails BY NAME.
 *
 * ## What is sliced, and from where
 *
 *   policyQcGroupLimits      <- policyLimitsLabel,       its '(JSON)' suffix removed
 *   policyQcGroupSums        <- policySumsInsuredLabel,  its '(JSON)' suffix removed
 *   policyQcGroupPerils      <- policyNamedPerilsLabel,  IDENTICAL text
 *   policyQcGroupExtensions  <- policyExtensionsLabel,   IDENTICAL text
 *   policyQcColRequested     <- policySectionRequestedPremium, the word that is not «القسط»
 *   policyQcColIssued        <- policySectionIssuedPremium,    the word that is not «القسط»
 *   policyQcRowDiffers       <- policyStateDiscrepancy,  IDENTICAL text (the owner's own «يوجد اختلاف»)
 *   policyQcAddItem          <- rcScopeAddBranch,        its FIRST segment
 *   policyQcRemoveItem       <- rcScopeRemove,           IDENTICAL text
 *   policyQcBlockedBlankRow  <- policyRequestedCoverageNote, its FIRST segment
 *
 * ## Four shipping labels LOST a parenthetical, and that is a stated judgement
 *
 * `policyRequestedLimitsLabel` and `policyRequestedSumsLabel` said «(JSON)»; the two list labels
 * said «(مفصولة بفواصل)». Both parentheticals named a MECHANISM this section removes — there is no
 * JSON to type and no separator to parse — so leaving them would make the labels describe a form
 * that no longer exists. What remains is a strict sub-span of the owner's own value, which is the
 * same removal decision 155 ruling 4 made in the other direction. ⚠️ REVERSIBLE IN ONE LINE if she
 * wants the parentheticals back, and reported as a judgement rather than applied silently.
 *
 * ## ✅ THE ONE EMPTY ARABIC CELL IS CLOSED — OWNER DECISION 174 RULING 1, 29 November 2026
 *
 * This section used to read «ONE EMPTY ARABIC CELL, AND THE THREE CANDIDATES THAT FAIL»: a row whose
 * two sides AGREE carried no word, because no shipped Arabic for "these two agree" fitted a line
 * item. The three candidates were named with the reason each failed:
 *
 *   `policyQcVerified`        «مُتحقَّق منها»  — feminine; it agrees with «الوثيقة», not with a بند.
 *   `customerPickerNoMatches` «… مطابق …»   — its ENGLISH half is the verb "matches", not a label.
 *   `smConfirmMatch`          «تأكيد المطابقة» — the screening sense, and its English slices to a
 *                                               lower-case "match".
 *
 * ⟶ She ruled on the THIRD reason and overrode it: «‫«مطابق» شغّالة داخل `customerPickerNoMatches`؛
 * استعمالها وحدها تسمية صادقت عليها الإدارة». So `policyQcRowMatches` «مطابق» is SLICED from that
 * sentence and re-sliced below, and its English half is written fresh ("Matches") — which is what
 * the objection was actually about, the Arabic having been right all along.
 *
 * ⛔ THE REPORTING WAS STILL CORRECT AND THE THREE ASSERTIONS STAY. The cell was reported rather
 * than filled, and a ruling is what filled it; all three candidates are still asserted to read as
 * described, because the reasoning that named them is what she answered. What is corrected is only
 * the DIRECTION of the last assertion: it used to require that no matching-row word be rendered,
 * and it now requires that hers is.
 *
 * ## NON-VACUITY COMES FIRST, in every block
 *
 * A typo in either key name makes both sides `undefined`, and `undefined === undefined` passes — the
 * recorded failure `provider-standing-words.test.ts` carries. So `pair` asserts both halves are
 * non-empty strings before anything is compared.
 */

function pair(key: string): { ar: string; en: string } {
  const ar = lookupOptional('AR', key);
  const en = lookupOptional('EN', key);
  expect(ar, `${key} has no Arabic value — the key name is wrong`).toBeTypeOf('string');
  expect(en, `${key} has no English value — the key name is wrong`).toBeTypeOf('string');
  expect((ar as string).length, `${key}'s Arabic is empty`).toBeGreaterThan(0);
  expect((en as string).length, `${key}'s English is empty`).toBeGreaterThan(0);
  return { ar: ar as string, en: en as string };
}

/**
 * A source file read as text, so a claim about a call SITE is checked rather than described.
 *
 * Resolved from `__dirname` and never `process.cwd()` — the sibling `decision-170.strings.test.ts`
 * does the same, because the web suite is run both from the repo root and from `apps/web` and a
 * cwd-relative path reads a file that is not there in one of them.
 */
function readSource(...segments: string[]): string {
  return readFileSync(join(__dirname, '..', '..', ...segments), 'utf8');
}

/** Everything before the first « — », which is this dictionary's own sentence separator. */
function firstSegment(value: string): string {
  const [head] = value.split(' — ');
  expect(head.length, 'the value has no « — » separator to slice on').toBeLessThan(value.length);
  return head.trim();
}

describe('the four group headings are the dimension names already shipping', () => {
  it('takes «الحدود» and «المبالغ المؤمَّن عليها» from the issuance labels, without their (JSON) suffix', () => {
    for (const [target, source] of [
      ['policyQcGroupLimits', 'policyLimitsLabel'],
      ['policyQcGroupSums', 'policySumsInsuredLabel'],
    ] as const) {
      const slice = pair(target);
      const whole = pair(source);
      // NON-VACUITY: the source must still CARRY the suffix, or this comparison would silently
      // become an identity check and stop proving the slice is shorter.
      expect(whole.ar, `${source} no longer says (JSON)`).toContain('(JSON)');
      expect(whole.en, `${source} no longer says (JSON)`).toContain('(JSON)');
      expect(slice.ar).toBe(whole.ar.replace(' (JSON)', ''));
      expect(slice.en).toBe(whole.en.replace(' (JSON)', ''));
      expect(slice.ar.length).toBeLessThan(whole.ar.length);
    }
  });

  it('takes the peril and extension headings byte-for-byte — a new site, its own key, the same text (decision 157 ruling 2)', () => {
    for (const [target, source] of [
      ['policyQcGroupPerils', 'policyNamedPerilsLabel'],
      ['policyQcGroupExtensions', 'policyExtensionsLabel'],
    ] as const) {
      const slice = pair(target);
      const whole = pair(source);
      expect(slice.ar).toBe(whole.ar);
      expect(slice.en).toBe(whole.en);
    }
  });
});

describe('the result table columns are the premium rows own two words', () => {
  it('«المطلوب» and «الصادر» come from policySectionRequestedPremium / policySectionIssuedPremium', () => {
    const requestedWhole = pair('policySectionRequestedPremium');
    const issuedWhole = pair('policySectionIssuedPremium');
    // NON-VACUITY: both sources are templates and must still be, or the slice below means nothing.
    expect(requestedWhole.ar).toContain('{amount}');
    expect(issuedWhole.ar).toContain('{amount}');

    const requested = pair('policyQcColRequested');
    const issued = pair('policyQcColIssued');

    /*
     * The Arabic sources read «القسط المطلوب: {amount}» and «القسط الصادر: {amount}». The slice is
     * the word that is NOT the shared «القسط» and not the placeholder — and in Arabic that word
     * carries the source's own TRAILING COLON, which a column heading must not. Stripping a
     * punctuation mark is the same removal decision 145 made in the other direction (⛔ do not
     * APPEND a stop that is not hers); the letters are untouched.
     *
     * ⚠️ The English halves are 'Requested {amount}' / 'Issued {amount}' and carry NO colon, so the
     * two languages are sliced by their own shapes rather than by one rule asserted over both.
     */
    const arWord = (template: string): string => {
      const words = template.split(' ').filter((w) => !w.includes('{'));
      expect(words[0], 'the Arabic premium rows no longer share «القسط»').toBe('القسط');
      return words[1].replace(/:$/u, '');
    };
    expect(requested.ar).toBe(arWord(requestedWhole.ar));
    expect(issued.ar).toBe(arWord(issuedWhole.ar));
    // NON-VACUITY: the source really did carry the colon, so the strip above is doing work.
    expect(requestedWhole.ar).toContain(`${requested.ar}:`);
    expect(issuedWhole.ar).toContain(`${issued.ar}:`);

    // And each is the DISCRIMINATING word: it appears in its own source and not in the other's.
    expect(issuedWhole.ar).not.toContain(requested.ar);
    expect(requestedWhole.ar).not.toContain(issued.ar);

    // The English sources are 'Requested {amount}' / 'Issued {amount}' — a bare word split.
    expect(requestedWhole.en.split(' ')).toContain(requested.en);
    expect(issuedWhole.en.split(' ')).toContain(issued.en);
    expect(issuedWhole.en).not.toContain(requested.en);
    expect(requestedWhole.en).not.toContain(issued.en);
  });
});

describe('a differing row says the owner own «يوجد اختلاف»', () => {
  it('is policyStateDiscrepancy byte-for-byte, in its own key', () => {
    const row = pair('policyQcRowDiffers');
    const status = pair('policyStateDiscrepancy');
    expect(row.ar).toBe(status.ar);
    expect(row.en).toBe(status.en);
  });

  it('⛔ and policyStateDiscrepancy is NOT re-rendered in its place — one key cannot name a status and a row', () => {
    /*
     * Decision 157 ruling 2: a shipping word in a NEW SITE gets its OWN key with the same text,
     * never a second render of the existing one. The status label heads a policy's own state on
     * `/policies`; this names one line of one check. They read alike today and either may move.
     */
    const source = readSource('components', 'policy', 'PolicyCheckResult.tsx');
    expect(source).toContain("t('policyQcRowDiffers')");
    expect(source).not.toContain('policyStateDiscrepancy');
  });
});

describe('the add and remove controls, and the blocked reason', () => {
  it('«إضافة» is rcScopeAddBranch first segment and «إزالة» is rcScopeRemove entire', () => {
    const add = pair('policyQcAddItem');
    const addSource = pair('rcScopeAddBranch');
    // NON-VACUITY: the source must still be TWO words, or «إضافة» would already be the whole value
    // and the slice would prove nothing.
    expect(addSource.ar.split(' ').length).toBeGreaterThan(1);
    expect(add.ar).toBe(addSource.ar.split(' ')[0]);
    expect(add.en).toBe(addSource.en.split(' ')[0]);

    const remove = pair('policyQcRemoveItem');
    const removeSource = pair('rcScopeRemove');
    expect(remove.ar).toBe(removeSource.ar);
    expect(remove.en).toBe(removeSource.en);
  });

  it('the blocked reason is this form own intro sentence, first segment only', () => {
    const blocked = pair('policyQcBlockedBlankRow');
    const note = pair('policyRequestedCoverageNote');
    expect(blocked.ar).toBe(firstSegment(note.ar));
    expect(blocked.en).toBe(firstSegment(note.en));
    /*
     * ⚠️ THE DROPPED HALF IS DROPPED ON PURPOSE. The note's second clause promises that the system
     * «يقارنها … بنداً بنداً مع الجدول الصادر» — it compares line by line against the issued
     * schedule — which is a description of the RESULT and not a reason the button is inert. The
     * first segment is the instruction, and the instruction is the reason.
     */
    expect(note.ar).toContain('بنداً بنداً');
    expect(blocked.ar).not.toContain('بنداً بنداً');
  });
});

describe('✅ the matching-row word is «مطابق» (decision 174 ruling 1), and the three candidates still read as reported', () => {
  it('policyQcVerified is the feminine form that agrees with the policy, not with a line item', () => {
    const verified = pair('policyQcVerified');
    expect(verified.ar).toBe('مُتحقَّق منها');
    expect(verified.en).toBe('verified');
  });

  it('customerPickerNoMatches English half is a VERB, so its Arabic «مطابق» has no label to pair with', () => {
    const noMatches = pair('customerPickerNoMatches');
    expect(noMatches.ar).toContain('مطابق');
    // 'No customer matches what you entered.' — the English carries no noun-phrase label at all.
    expect(noMatches.en).toContain('matches what you entered');
  });

  it('smConfirmMatch is the screening sense and its English slices to a lower-case word', () => {
    const confirm = pair('smConfirmMatch');
    expect(confirm.ar).toContain('المطابقة');
    expect(confirm.en).toBe('Confirm match');
    expect(confirm.en.split(' ')[1]).toBe('match');
  });

  it('policyQcRowMatches is SLICED from customerPickerNoMatches, and its English is NOT that verb', () => {
    const matches = pair('policyQcRowMatches');
    const source = pair('customerPickerNoMatches');

    // The Arabic is a sub-span of the shipping sentence — her ruling's own authorisation.
    expect(source.ar).toContain(matches.ar);
    expect(matches.ar).toBe('مطابق');

    /*
     * ⛔ AND THE ENGLISH IS NOT SLICED, which is the half the message-60 objection was about.
     * `customerPickerNoMatches`' English is 'No customer matches what you entered.' — "matches" there
     * is a VERB with a subject and an object, and a label sliced out of it would read as a sentence
     * fragment. Decision 172's engineer note is the standing rule: her rulings give the Arabic and
     * the English halves are the engineer's.
     */
    expect(matches.en).toBe('Matches');
    expect(source.en).not.toContain(matches.en);
  });

  it('⟶ AND THE RESULT RENDERER NAMES IT — a matching row no longer renders nothing', () => {
    const source = readSource('components', 'policy', 'PolicyCheckResult.tsx');

    /*
     * The direction of this assertion is REVERSED from message 60's, where `policyQcRowMatches`
     * appearing here meant somebody had composed the owner's word for her. She has now given it, so
     * its ABSENCE is what would be wrong — and `row.match ? null :` is the exact shape that has to
     * be gone, because that is the branch that rendered the empty cell.
     */
    expect(source).toContain("t('policyQcRowMatches')");
    expect(source).not.toContain('row.match ? null :');

    // ⛔ And the differing row's own word is untouched, which her ruling says in as many words.
    expect(source).toContain("t('policyQcRowDiffers')");
  });
});

/*
 * ── §2 — THE VENDOR PICKER'S WORDS ARE THE VENDOR SCREEN'S OWN ─────────────────────────────────
 *
 *   entitySearchVendorPlaceholder  <- venSearchPlaceholder, FIRST SEGMENT only
 *   entitySearchVendorNoMatches    <- venNoneMatch,  IDENTICAL text
 *   entitySearchVendorError        <- venLoadError,  IDENTICAL text
 *   dsaVendorLabel                 <- dsaVendorIdLabel, the IDENTIFIER word removed
 *
 * The search LABEL takes the generic `commonSearch` directly — the same key `/vendors` itself uses
 * above that placeholder — so no fifth key was written for it.
 */

describe('§2 the vendor picker borrows the vendor screen own words', () => {
  it('takes the no-match and load-error sentences byte-for-byte (decision 157 ruling 2)', () => {
    for (const [target, source] of [
      ['entitySearchVendorNoMatches', 'venNoneMatch'],
      ['entitySearchVendorError', 'venLoadError'],
    ] as const) {
      const slice = pair(target);
      const whole = pair(source);
      expect(slice.ar).toBe(whole.ar);
      expect(slice.en).toBe(whole.en);
    }
  });

  it('⚠️ takes only the FIRST SEGMENT of the placeholder, because the dropped half promises a search this picker does not do', () => {
    const slice = pair('entitySearchVendorPlaceholder');
    const whole = pair('venSearchPlaceholder');

    /*
     * `venSearchPlaceholder` promises «الاسم، بالعربية أو الإنجليزية» — a name in Arabic OR English
     * — because the `/vendors` LIST search runs `VendorRepository.searchIds`, a bilingual full-text
     * query with transliteration expansion. The picker matches `name` with a plain `contains`, so it
     * would NOT find «أحمد» for "Ahmad". Promising that it would is the half that is dropped — the
     * same reason the claim picker takes only the first segment of the claims queue's placeholder.
     */
    const arHead = whole.ar.split('،')[0].trim();
    expect(arHead.length, 'the source no longer has a «،» to slice on').toBeLessThan(whole.ar.length);
    expect(slice.ar).toBe(arHead);

    const enHead = whole.en.split(',')[0].trim();
    expect(enHead.length, 'the source no longer has a comma to slice on').toBeLessThan(whole.en.length);
    expect(slice.en).toBe(enHead);

    // NON-VACUITY, in the direction that matters: the DROPPED half must really be the bilingual
    // promise, so this test fails if that clause is reworded rather than passing over a changed one.
    expect(whole.ar).toContain('بالعربية');
    expect(whole.en).toContain('in Arabic or English');
    expect(slice.ar).not.toContain('بالعربية');

    // And it is also, independently, the vendor table's own column heading — doubly sourced.
    expect(slice.ar).toBe(pair('venColName').ar);
    expect(slice.en).toBe(pair('venColName').en);
  });

  it('⚠️ drops the identifier word from the field label — the FIRST word in Arabic, " ID" in English', () => {
    const slice = pair('dsaVendorLabel');
    const whole = pair('dsaVendorIdLabel');

    /*
     * MESSAGE 59's RECORDED RULE, APPLIED RATHER THAN RE-DERIVED. «معرّف المورّد (اختياري)» drops
     * its FIRST word and becomes «المورّد (اختياري)». The English is 'Vendor ID (optional)', whose
     * first word is the DISAMBIGUATOR and whose identifier word sits in the MIDDLE — dropping the
     * first would yield 'ID (optional)', keeping the ID and losing which thing. So the English
     * drops ' ID', which is the same removal in the place that word actually occupies.
     */
    expect(slice.ar).toBe(whole.ar.split(' ').slice(1).join(' '));
    expect(slice.en).toBe(whole.en.replace(' ID', ''));

    // NON-VACUITY: the source must still carry the identifier word in both halves, or neither
    // removal above is doing anything.
    expect(whole.ar.split(' ')[0]).toBe('معرّف');
    expect(whole.en).toContain(' ID');
    expect(slice.ar).not.toContain('معرّف');
    expect(slice.en).not.toContain(' ID');

    // ⛔ AND THE OPTIONAL MARKER SURVIVES IN BOTH. A data share may be with a one-off third party
    // that is not on the register, and the field is `vendorId?` on the DTO.
    expect(slice.ar).toContain('(اختياري)');
    expect(slice.en).toContain('(optional)');
  });

  it('⛔ and `dsaVendorIdLabel` STAYS in the dictionary though nothing renders it', () => {
    /*
     * The `oppListCustomerLabel` judgement (message 53) and `complaintsTextPlaceholder` (message 59)
     * for the third time: the Arabic is hers, and this key is what the shipped label is PINNED to —
     * deleting it would force the test above to hold a retyped copy of her words. ⚠️ A reader
     * looking for the vendor field's label will find TWO keys; this is the one nothing renders.
     */
    /*
     * ⚠️ IT READS THE CONTROL'S COMPONENT SINCE MESSAGE 70 §5, AND THIS PIN IS WHAT CAUGHT THE
     * MOVE. `/data-sharing-approvals` went onto `ListPage` and its request form moved into
     * `components/pdpl/DataSharingControls.tsx`, so a test reading the PAGE found neither key and
     * failed by name on a screen that still uses exactly the right one. The claim is unchanged;
     * only the file that renders the label moved.
     *
     * ⛔ BOTH DIRECTIONS ARE KEPT, which is the half that matters: the absence of
     * `dsaVendorIdLabel` is what stops the identifier word coming back, and asserting it against
     * the page it is no longer in would have passed for ever.
     */
    const screen = readSource(
      'components',
      'pdpl',
      'DataSharingControls.tsx',
    );
    expect(screen).toContain("t('dsaVendorLabel')");
    expect(screen).not.toContain("t('dsaVendorIdLabel')");
    // And the page that mounts it carries neither, so the label has ONE home.
    const page = readSource('app', '(app)', 'data-sharing-approvals', 'page.tsx');
    expect(page).not.toContain("t('dsaVendorIdLabel')");
    // And it is still a live dictionary entry, so the pin above is not comparing to `undefined`.
    expect(pair('dsaVendorIdLabel').ar.length).toBeGreaterThan(0);
  });

  it('the search label is the GENERIC key the vendor screen itself uses — no fifth key was written', () => {
    const source = readSource('components', 'ui', 'EntitySearch.tsx');
    const vendorBlock = source.slice(
      source.indexOf('  vendor: {'),
      source.indexOf('  auditActor: {'),
    );
    expect(vendorBlock.length, 'the vendor source block was not found').toBeGreaterThan(0);
    expect(vendorBlock).toContain("searchLabel: 'commonSearch'");
    // `/vendors` labels its own search box with the same key, which is what makes this a borrow
    // rather than a choice.
    expect(readSource('app', '(app)', 'vendors', 'page.tsx')).toContain("t('commonSearch')");
  });
});
