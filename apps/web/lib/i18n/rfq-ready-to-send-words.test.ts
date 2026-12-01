import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { lookupOptional } from './translations';

/**
 * OWNER DECISION 167/11 AND DECISION 179 ROW ١ — THE TWO WORDS, RE-SLICED FROM HER OWN PAPERS.
 *
 * «جاهز للإرسال» is in her ruling's own text and «وضع علامة أُرسل» is decision 179's ratified
 * button. ⛔ NEITHER IS ENGINEER ARABIC, and neither appears in
 * `docs/arabic-written-by-engineer.md`: decision 180's amendment covers REFUSAL and ERROR
 * sentences, and a state name and a control label are neither.
 *
 * ## WHY THE SLICE RATHER THAN A COMPARISON AGAINST A TYPED COPY
 *
 * A retyped copy of her Arabic is a second source of truth that goes stale silently — and these
 * two are the kind that would: both are short, both contain a hamza-carrying letter, and a
 * mis-typed «أُرسل» looks identical at a glance. Re-slicing is what makes a reflow of either
 * paper fail BY NAME rather than leaving the shipped string quietly different from the ruling.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const D167 = join(REPO, 'docs', 'decision-167-walk-answers-17.md');
const D179 = join(REPO, 'docs', 'decision-179-rules-words.md');

/** The guillemet spans on one ruling row, identified by the row's own number. */
function spansOnRow(paper: string, rowLabel: string, bold = false): string[] {
  const rows = readFileSync(paper, 'utf8')
    .split('\n')
    .filter((line) => line.startsWith(`| ${rowLabel} |`));
  expect(
    rows,
    `${paper} must carry exactly one row labelled ${rowLabel}`,
  ).toHaveLength(1);
  const re = bold ? /\*\*«([^»]*)»\*\*/g : /«([^»]*)»/g;
  const found = [...rows[0].matchAll(re)].map((m) => m[1]);
  // Non-vacuity: a reflow that dropped the guillemets would otherwise leave every assertion below
  // comparing a shipped string to `undefined`, which reads as a different failure entirely.
  expect(
    found.length,
    `row ${rowLabel} quotes no span${bold ? ' in bold' : ''} any more`,
  ).toBeGreaterThan(0);
  return found;
}

describe('owner decision 167/11 — «جاهز للإرسال» is hers', () => {
  it('the shipped status label is the span in her own ruling row', () => {
    // ⚠️ Her row quotes TWO spans — the new state and «أُرسل», the one the officer moves it to —
    // so the state is identified by being the one that is NOT the existing shipped status label.
    // Decision 169's lesson: a positional index silently re-points when a row gains a span.
    const spans = spansOnRow(D167, '١٦٧/١١');
    const sent = lookupOptional('AR', 'rfqInsurerStatusSent');
    const ready = spans.filter((x) => x !== sent);
    expect(
      ready,
      'ruling 167/11 must quote exactly one span that is not the existing «أُرسل» label',
    ).toHaveLength(1);
    expect(lookupOptional('AR', 'rfqInsurerStatusReadyToSend')).toBe(ready[0]);
  });

  it('and «أُرسل» — the other span on that row — is UNCHANGED', () => {
    // The direction that catches a well-meant edit: her ruling names the existing label too, so a
    // batch "aligning" the two would be editing a string that shipped before this decision.
    const spans = spansOnRow(D167, '١٦٧/١١');
    expect(spans).toContain(lookupOptional('AR', 'rfqInsurerStatusSent'));
  });
});

describe('decision 179 row ١ — «وضع علامة أُرسل» is the button', () => {
  it('the shipped button label is her BOLD-WRAPPED span', () => {
    // Her row quotes the span in bold and the engineer note beside it does not, which is the
    // anchor decision 169 established: `**«…»**`, never a position.
    const [button] = spansOnRow(D179, '١', true);
    expect(lookupOptional('AR', 'rfqInsurerMarkSent')).toBe(button);
  });

  it('⛔ and it is NOT the status label — the button and the state are different strings', () => {
    // Both contain «أُرسل». A test that only checked the button contained it would pass against a
    // screen whose button read «أُرسل» — the STATE's word on a CONTROL.
    const button = lookupOptional('AR', 'rfqInsurerMarkSent');
    const state = lookupOptional('AR', 'rfqInsurerStatusSent');
    expect(button).not.toBe(state);
    expect(button).toContain(state);
  });

  it('both English halves are the engineer’s and neither is empty', () => {
    // Decision 179's own engineer note: «English halves are yours». Asserted so a half-translated
    // key cannot ship — an empty English value renders as nothing at all on an EN screen.
    expect(lookupOptional('EN', 'rfqInsurerStatusReadyToSend')).toBeTruthy();
    expect(lookupOptional('EN', 'rfqInsurerMarkSent')).toBeTruthy();
    expect(lookupOptional('EN', 'rfqInsurerStatusReadyToSend')).not.toBe(
      lookupOptional('AR', 'rfqInsurerStatusReadyToSend'),
    );
  });
});
