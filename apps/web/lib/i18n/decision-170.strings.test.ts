import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lookupOptional } from './translations';

/*
 * EVERY ARABIC SPAN THIS BATCH SHIPS IS A SLICE OF ONE ALREADY SHIPPING — OWNER DECISION 170.
 *
 * ## The standing rule, and why this file re-slices rather than retyping
 *
 * ⛔ No Arabic word is invented: it is sliced from a shipping key (named), or the owner's, or an
 * empty cell. A test that hard-coded the expected text would be a SECOND HOME for her words, and the
 * copy is the one that drifts — so every expectation below is COMPUTED from the source key at test
 * time, exactly as `decision-169.strings.test.ts` does. If a source is reworded, the slice must move
 * with it or this file fails BY NAME.
 *
 * ## What is sliced, and from where
 *
 *   THE DISPUTED-CLAIM PICKER's five words  <- the CLAIMS QUEUE's own (`claimsQueue*`)
 *   THE FOUR PER-ACTION LABELS              <- `complaintsTextPlaceholder`'s own four segments
 *   THE ACTION LABEL                        <- `complaintsColAction`
 *   THE CLAIM PICKER's field label          <- `complaintsClaimIdLabel`, identifier word removed
 *
 * ## Two slices are SUB-SPANS, and both are shorter on purpose
 *
 * The picker's placeholder takes the queue's FIRST SEGMENT only, because the queue's full value
 * promises the insurer reference and the policy number and this picker matches NEITHER — ruling 3
 * bounds it to what it displays. And `noMatches` takes the queue's FIRST SENTENCE only, because the
 * second tells the reader to try another STATUS and a picker has no status control.
 *
 * ## NON-VACUITY COMES FIRST, in every block
 *
 * A typo in either key name makes both sides `undefined`, and `undefined === undefined` passes — the
 * recorded failure that `provider-standing-words.test.ts` carries. So each block asserts both values
 * are non-empty strings before comparing them.
 */

/**
 * Both halves of a key, with the NON-VACUITY floor applied.
 *
 * `lookupOptional` rather than `translate`, deliberately: it returns `undefined` for a key the
 * dictionary does not hold, where a typed lookup would not compile and a cast would claim a `string`
 * that is not there. That is what makes the floor below real — a mistyped key name here fails with
 * "the key name is wrong" instead of comparing `undefined` to `undefined` and passing.
 */
function pair(key: string): { ar: string; en: string } {
  const ar = lookupOptional('AR', key);
  const en = lookupOptional('EN', key);
  expect(ar, `${key} has no Arabic value — the key name is wrong`).toBeTypeOf(
    'string',
  );
  expect(en, `${key} has no English value — the key name is wrong`).toBeTypeOf(
    'string',
  );
  expect((ar as string).length, `${key}'s Arabic is empty`).toBeGreaterThan(0);
  expect((en as string).length, `${key}'s English is empty`).toBeGreaterThan(0);
  return { ar: ar as string, en: en as string };
}

describe('the disputed-claim picker borrows the claims queue own words', () => {
  it('the label is the queue search label, byte for byte', () => {
    const source = pair('claimsQueueSearchLabel');
    const slice = pair('entitySearchClaimLabel');
    expect(slice.ar).toBe(source.ar);
    expect(slice.en).toBe(source.en);
  });

  it('the placeholder is the FIRST segment of the queue placeholder, and nothing more', () => {
    const source = pair('claimsQueueSearchPlaceholder');
    const slice = pair('entitySearchClaimPlaceholder');

    expect(slice.ar).toBe(source.ar.split(' أو ')[0]);
    expect(slice.en).toBe(source.en.split(', ')[0]);

    /*
     * THE REASON IT IS A SUB-SPAN, ASSERTED RATHER THAN LEFT IN A COMMENT.
     *
     * The queue's full placeholder promises the insurer reference and the policy number. This picker
     * matches NEITHER (decision 170 ruling 3 — it matches what it displays), so shipping the whole
     * value would be a false promise. The slice must therefore be strictly SHORTER, and the dropped
     * half must really be the part that names the fields the picker does not match.
     */
    expect(
      slice.ar.length,
      'the picker placeholder is no longer a strict sub-span of the queue placeholder — if the ' +
        'queue was reworded, re-slice; if the PICKER gained the insurer reference and the policy ' +
        'number as match fields, that is a ruling-3 decision and not a slice',
    ).toBeLessThan(source.ar.length);
    expect(source.ar).toContain(slice.ar);
    expect(source.en).toContain(slice.en);
  });

  it('noMatches is the FIRST SENTENCE of the queue no-match sentence', () => {
    const source = pair('claimsQueueNoneMatch');
    const slice = pair('entitySearchClaimNoMatches');

    expect(slice.ar).toBe(source.ar.slice(0, source.ar.indexOf('.') + 1));
    expect(slice.en).toBe(source.en.slice(0, source.en.indexOf('.') + 1));

    /*
     * AND THE DROPPED SENTENCE IS THE ONE ABOUT A STATUS FILTER, which a picker does not have. If the
     * queue's second sentence ever stops mentioning a status, this slice is no longer justified by
     * that reason and somebody should re-read the decision rather than re-run the regex.
     */
    expect(source.ar.slice(slice.ar.length)).toContain('حالة');
    expect(source.en.slice(slice.en.length).toLowerCase()).toContain('status');
  });

  it('the error and the unnumbered state are the queue own, byte for byte', () => {
    const err = pair('claimsQueueLoadError');
    const errSlice = pair('entitySearchClaimError');
    expect(errSlice.ar).toBe(err.ar);
    expect(errSlice.en).toBe(err.en);

    const num = pair('claimsQueueNoNumberYet');
    const numSlice = pair('entitySearchClaimUnnumbered');
    expect(numSlice.ar).toBe(num.ar);
    expect(numSlice.en).toBe(num.en);
  });

  it('⛔ says «مطالبة» and never «وثيقة», which in this product is the POLICY', () => {
    /*
     * The same noun-collision care the DOCUMENT source's own comment records. «وثيقة» is the policy
     * here — `entitySearchPolicyLabel` is «ابحث عن وثيقة» and `/policies` is «الوثائق» — so a claim
     * picker that reused it would read as "find a policy" on the one screen whose question is which
     * CLAIM a complaint disputes.
     */
    const ar = pair('entitySearchClaimPlaceholder').ar;
    expect(ar).toContain('مطالبة');
    expect(ar).not.toContain('وثيقة');
    expect(pair('entitySearchClaimNoMatches').ar).not.toContain('وثيقة');
  });
});

describe('each complaint action label is a slice of the box they all used to share', () => {
  /** The four purposes the one shared placeholder listed, in its own order. */
  function segments(): { ar: string[]; en: string[] } {
    const source = pair('complaintsTextPlaceholder');
    const ar = source.ar.split('/').map((s) => s.trim());
    const en = source.en.split('/').map((s) => s.trim());
    // NON-VACUITY for the split itself: a reworded placeholder with no slashes would yield ONE
    // segment and every comparison below would silently compare the whole string.
    expect(
      ar.length,
      'complaintsTextPlaceholder no longer lists four purposes separated by "/" — the four labels ' +
        'below are sliced from it, so re-read it before changing them',
    ).toBe(4);
    expect(en.length).toBe(4);
    return { ar, en };
  }

  it('⛔ the shared placeholder is STILL IN THE DICTIONARY, because it is what these are pinned to', () => {
    /*
     * NOTHING RENDERS IT any more — the single box it labelled is gone. It is kept for the same
     * reason `oppListCustomerLabel` is: the Arabic is the owner's. Here there is a second reason, and
     * it is this file — delete the key and every expectation above becomes a retyped copy of her
     * words, which is the second home the slicing discipline exists to prevent.
     */
    expect(pair('complaintsTextPlaceholder').ar.length).toBeGreaterThan(0);
  });

  it('the assignee label is segment 1 with the IDENTIFIER word removed', () => {
    const seg = segments();
    const slice = pair('complaintsAssigneeLabel');

    // Arabic puts «معرّف» FIRST, so the removal is the first word.
    expect(slice.ar).toBe(seg.ar[0].split(' ').slice(1).join(' '));
    // English puts it LAST ('assignee id'), so the removal is that word, and the label is
    // capitalised as an opening word — orthography, the stated judgement decision 152 set.
    expect(slice.en.toLowerCase()).toBe(seg.en[0].replace(' id', ''));

    /*
     * ⚠️ AND THE REMOVAL IS THE POINT, ASSERTED IN BOTH DIRECTIONS.
     *
     * The control is a NAME picker now. A label still carrying «معرّف» would announce a name chooser
     * as an id field, which is the whole defect this batch fixes — so the absence is pinned, not
     * only the presence.
     */
    expect(slice.ar).not.toContain('معرّف');
    expect(slice.en.toLowerCase()).not.toContain(' id');
    expect(seg.ar[0], 'the source segment must still carry the word being removed').toContain(
      'معرّف',
    );
  });

  it('the column header carries the SAME text in its OWN key (decision 157 ruling 2)', () => {
    const field = pair('complaintsAssigneeLabel');
    const column = pair('complaintsColAssignee');
    expect(column.ar).toBe(field.ar);
    expect(column.en).toBe(field.en);
    /*
     * TWO KEYS, ONE TEXT, deliberately. A column header and a form label are two SITES, and a reword
     * of one must not move the other — which is what a single shared key would do.
     */
  });

  it('the action label is the Action column own word', () => {
    const source = pair('complaintsColAction');
    const slice = pair('complaintsActionLabel');
    expect(slice.ar).toBe(source.ar);
    expect(slice.en).toBe(source.en);
    // And it agrees with the placeholder's own second segment, which is the other thing it could
    // have been sliced from — so the two possible provenances do not disagree.
    expect(slice.ar).toBe(segments().ar[1]);
  });

  it('the resolution and escalation-reason labels are segments 3 and 4', () => {
    const seg = segments();
    expect(pair('complaintsResolutionLabel').ar).toBe(seg.ar[2]);
    expect(pair('complaintsEscalationReasonLabel').ar).toBe(seg.ar[3]);
    expect(pair('complaintsResolutionLabel').en.toLowerCase()).toBe(seg.en[2]);
    expect(pair('complaintsEscalationReasonLabel').en.toLowerCase()).toBe(
      seg.en[3],
    );
  });

  it('the claim picker label is the old field label with the identifier word removed', () => {
    const source = pair('complaintsClaimIdLabel');
    const slice = pair('complaintsClaimPickerLabel');

    // Arabic: «معرّف المطالبة محل النزاع (اختياري)» -> drop the first word.
    expect(slice.ar).toBe(source.ar.split(' ').slice(1).join(' '));

    /*
     * ⚠️ THE ENGLISH IS NOT «without its first word», AND THAT IS REPORTED RATHER THAN FUDGED.
     *
     * The instruction said the label is `complaintsClaimIdLabel` without its first word. That is
     * exactly right for the Arabic, where the identifier word leads. The English reads 'Disputed
     * claim ID (optional)' — its first word is the DISAMBIGUATOR, and the identifier word sits in
     * the middle. Dropping the first word there would yield 'claim ID (optional)': it keeps the ID
     * and loses the only word that says WHICH claim. So the English drops ' ID', which is the same
     * removal the Arabic performs.
     */
    expect(slice.en).toBe(source.en.replace(' ID', ''));
    expect(slice.en).toContain('Disputed');
    expect(slice.en).not.toContain('ID');
    expect(slice.ar).not.toContain('معرّف');

    // The optional marker SURVIVES in both halves — the field is still optional, and a label that
    // lost it would misreport the route.
    expect(slice.ar).toContain('اختياري');
    expect(slice.en).toContain('optional');
  });
});

describe('the screen really renders these keys', () => {
  /*
   * 🔴 A DICTIONARY PIN CANNOT SEE A CALL SITE — message 58 §1's own sharpest finding, applied here
   * before it has to be learned again. Nothing rendered `/invoices`' refusal in that batch, so
   * swapping the page back to the wrong key left every suite green.
   *
   * These assertions are the cheap half of the answer: the screen's SOURCE must name each new key, so
   * a label that exists in the dictionary and is rendered nowhere fails here. The expensive half is in
   * `complaints.spec.ts`, which renders the controls and reads the words off the page.
   */
  const SCREEN = readFileSync(
    join(__dirname, '..', '..', 'app', '(app)', 'complaints', 'page.tsx'),
    'utf8',
  );

  it('names every per-action label, and no longer renders the shared box', () => {
    for (const key of [
      'complaintsAssigneeLabel',
      'complaintsColAssignee',
      'complaintsActionLabel',
      'complaintsResolutionLabel',
      'complaintsEscalationReasonLabel',
      'complaintsClaimPickerLabel',
    ]) {
      expect(SCREEN, `/complaints does not render ${key}`).toContain(key);
    }

    /*
     * AND THE OLD ONE-BOX-FOR-FOUR-ROUTES CONTROL IS GONE FROM THE SCREEN.
     *
     * Asserted as an ABSENCE because that is the half a presence check cannot cover: a screen
     * carrying BOTH the new per-action labels and the old shared box would pass every assertion
     * above. ⚠️ The key stays in the DICTIONARY (see its own test above) — what must not exist is a
     * render of it.
     */
    expect(
      SCREEN,
      'the shared four-purpose text box is still rendered on /complaints — the whole of this batch ' +
        'is that each action has its own input',
    ).not.toContain('complaintsTextPlaceholder');
    expect(SCREEN).not.toContain('complaintsTextAria');
  });

  it('picks the assignee and the disputed claim rather than typing either', () => {
    expect(SCREEN).toContain('kind="user"');
    expect(SCREEN).toContain('kind="claim"');
  });
});
