import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PERMISSION_NAMES } from '../admin/permission-names';
import { lookupOptional } from './translations';

/**
 * 🔴 DECISION 169 — THE INVOICE SCREEN'S THREE LINES, RE-SLICED FROM HER PAPER AT TEST TIME.
 *
 * «جملة الرفض في شاشة «الفواتير» تقول «عرض الفواتير» بدل اسم الشاشة الأخرى، والشاشة بلا فقرة
 * تعريف، واسم صلاحية `client-accounting.read` يبقى كما هو وإن صار يفتح شاشتين.»
 *
 * ⛔ NOTHING HERE IS RETYPED. The phrase she ratified is read out of her paper at test time,
 * because a test holding its own copy of her Arabic is a second home for it — free to agree with a
 * dictionary that drifted the same way.
 *
 * AND THE ANCHOR IS HER OWN BOLD, NOT A POSITIONAL INDEX. Row ١ quotes FIVE spans inside
 * guillemets — the screen, the sibling screen's act phrase, the ruling, and the ruling's two
 * halves — and only one of them carries her `**`. Message 46 recorded that an anchor may carry her
 * inner bold and decision 157 that a row number alone is not enough; slicing on
 * `**«…»**` inside the ruling row is both rules at once, and it survives a reflow that would move
 * every index. The five-span list is asserted too, so a reworded row fails BY NAME rather than
 * silently re-pointing the anchor.
 *
 * Two of the three rulings are things that must NOT change, so they are pinned in that direction:
 * a test that only asserts the new phrase would pass against a version that reworded
 * `caRefusalAct` or the permission's name to match it.
 */

const AR = (key: string): string | undefined => lookupOptional('AR', key);
const EN = (key: string): string | undefined => lookupOptional('EN', key);

const DECISION = join(
  __dirname,
  '..',
  '..',
  '..',
  '..',
  'docs',
  'decision-169-invoices-screen-words.md',
);

function paper(): string {
  return readFileSync(DECISION, 'utf8');
}

/** Every span inside guillemets in ruling row ١, in her order. */
function rowOneQuotes(): string[] {
  const rows = paper()
    .split('\n')
    .filter((l) => l.startsWith('| ١ |'));
  expect(rows, 'ruling row ١ was not found in her paper').toHaveLength(1);
  return [...rows[0].matchAll(/«([^»]+)»/g)].map((m) => m[1]);
}

/** The ONE span she put in bold in ruling row ١ — the phrase she ratified. */
function herRatifiedAct(): string {
  const rows = paper()
    .split('\n')
    .filter((l) => l.startsWith('| ١ |'));
  expect(rows, 'ruling row ١ was not found in her paper').toHaveLength(1);
  const bold = [...rows[0].matchAll(/\*\*«([^»]+)»\*\*/g)].map((m) => m[1]);
  expect(
    bold,
    'ruling row ١ must carry exactly ONE bold-wrapped span — the phrase she ratified',
  ).toHaveLength(1);
  return bold[0];
}

describe('decision 169 ruling 1 — the refusal act is hers, byte for byte', () => {
  it('ruling row ١ quotes exactly these five spans, in this order', () => {
    /*
     * NON-VACUITY FIRST. Every assertion below reads her paper, so a reworded or reflowed row
     * that happened to quote nothing would compare the dictionary against `undefined` — and
     * `undefined === undefined` passes. This is the half that makes the rest mean something.
     */
    expect(rowOneQuotes()).toEqual([
      'الفواتير',
      'عرض تقرير حسابات العملاء',
      'عرض الفواتير',
      'عرض',
      'الفواتير',
    ]);
  });

  it('the screen has its OWN act key, carrying her «عرض الفواتير»', () => {
    expect(AR('invRefusalAct')).toBe(herRatifiedAct());
  });

  it('her ratified act is the two halves her ruling names, joined by one space', () => {
    /* Her own reasoning in row ١: «عرض» من النصوص الشغّالة و«الفواتير» كلمة الإدارة في ١٦٧/١٣.
     * ⛔ This does not COMPOSE the phrase — it proves the phrase she gave is the composition she
     * described, so a typo in either half of her paper cannot pass as a ratified word. */
    const quotes = rowOneQuotes();
    const verb = quotes[3];
    const noun = quotes[4];
    expect(herRatifiedAct()).toBe(`${verb} ${noun}`);
  });

  it('her «الفواتير» here is the same word decision 167/13 gave for the title', () => {
    /* One word, three sites, none of them a second render of another: `invHeading` (the title),
     * `navInvoices` (the nav label, decision 157 ruling 2) and the noun inside this act phrase. */
    expect(rowOneQuotes()[4]).toBe(AR('invHeading'));
  });

  it('the English half is decision 169\'s own engineer note — "view invoices"', () => {
    expect(EN('invRefusalAct')).toBe('view invoices');
  });

  it('⛔ `caRefusalAct` IS NOT CHANGED, in either language', () => {
    /*
     * THE OTHER DIRECTION, and it is the one that catches the tempting fix. Ruling 1 says
     * `caRefusalAct` keeps serving `/client-accounting`; decision 157 ruling 2 says one key
     * serving two screens cannot move. A version that simply REWORDED `caRefusalAct` to
     * «عرض الفواتير» would satisfy every assertion above and would break the ageing report's own
     * refusal sentence.
     */
    expect(AR('caRefusalAct')).toBe('عرض تقرير حسابات العملاء');
    expect(EN('caRefusalAct')).toBe('view the client accounting report');
  });

  it('⛔ the two act phrases are DIFFERENT keys with different words', () => {
    expect(AR('invRefusalAct')).not.toBe(AR('caRefusalAct'));
    expect(EN('invRefusalAct')).not.toBe(EN('caRefusalAct'));
  });

  it('her paper names `caRefusalAct` as the borrowed key, so this pin is about the right one', () => {
    /* A pin on `caRefusalAct` is only the right pin if HER ruling is about that key. It is, by
     * name, in the question column — so this assertion keeps the two in step. */
    expect(paper()).toContain('`caRefusalAct`');
    expect(rowOneQuotes()[1]).toBe(AR('caRefusalAct'));
  });
});

describe('decision 169 ruling 2 — the intro paragraph is REMOVED, not filled', () => {
  const PAGE = join(
    __dirname,
    '..',
    '..',
    'app',
    '(app)',
    'invoices',
    'page.tsx',
  );

  it('her ruling says the cell is taken away rather than filled', () => {
    /* Non-vacuity for the two assertions below: they are only meaningful while her paper really
     * says this. «لا فقرة. الخانة تُشال، لا تُملأ» */
    const rows = paper()
      .split('\n')
      .filter((l) => l.startsWith('| ٢ |'));
    expect(rows, 'ruling row ٢ was not found in her paper').toHaveLength(1);
    expect(rows[0]).toContain('لا فقرة');
    expect(rows[0]).toContain('الخانة تُشال، لا تُملأ');
  });

  it('⛔ no `invIntro` key exists in either language', () => {
    expect(AR('invIntro')).toBeUndefined();
    expect(EN('invIntro')).toBeUndefined();
  });

  it('⛔ the screen passes NO description to its page header', () => {
    /*
     * Read off the source, because there is nothing in the rendered DOM to assert the ABSENCE of a
     * paragraph nobody wrote — and an absence satisfied by a blank page proves nothing (decision
     * 13). The element is matched as a whole tag so a `description` added on a second line is
     * still caught.
     *
     * ⚠️ IT READS `<ListPage>` SINCE MESSAGE 70 §5, AND THIS PIN IS WHAT CAUGHT THE MOVE.
     * Putting `/invoices` on its template made the header `ListPage`'s rather than `PageHeader`'s,
     * and this assertion failed by name on a screen that still obeys the ruling perfectly — which
     * is the right failure: the CLAIM is unchanged and only the component drawing the header moved.
     *
     * 🔴 AND THE MOVE REQUIRED `ListPage.description` TO BECOME OPTIONAL, which is recorded in
     * that file: a REQUIRED description made this ruled shape inexpressible, so the two ways out
     * were to compose a paragraph she ruled against or to pass an empty string — the empty cell
     * message 57 reported and she closed. The template was also narrower than the `PageHeader` it
     * wraps, whose own `description` has always been optional.
     *
     * ⛔ And it still refuses a `description` written on any line of the tag, so the ruling is
     * enforced on the new shape rather than merely re-pointed.
     */
    const src = readFileSync(PAGE, 'utf8');
    const headers = [...src.matchAll(/<ListPage[\s\S]*?^      \/>/gm)].map(
      (m) => m[0],
    );
    expect(
      headers,
      'the screen must render exactly one ListPage',
    ).toHaveLength(1);
    expect(headers[0]).toContain("title={t('invHeading')}");
    expect(headers[0]).not.toContain('description');

    /*
     * ⚠️ AND `PageHeader` IS NOT RENDERED DIRECTLY ANY MORE, asserted so that a future version
     * cannot satisfy the lines above with a `ListPage` while quietly drawing a second header of
     * its own with a paragraph in it.
     */
    expect(src).not.toContain('<PageHeader');
  });
});

describe('decision 169 ruling 3 — `client-accounting.read` keeps its name', () => {
  it('her ruling says the name stays although it now opens two screens', () => {
    const rows = paper()
      .split('\n')
      .filter((l) => l.startsWith('| ٣ |'));
    expect(rows, 'ruling row ٣ was not found in her paper').toHaveLength(1);
    expect(rows[0]).toContain('يبقى كما هو');
  });

  it("⛔ the permission's ratified name is UNCHANGED", () => {
    /*
     * Message 57 handed this back as a finding: the name describes the AGEING REPORT, and the
     * invoice screen is gated on the same code. Ruling 3 settles it — the name stays, because this
     * screen shows the collected and the uncollected too. ⛔ So this is pinned in the NOT-CHANGED
     * direction, which is the only direction a ruling of «يبقى كما هو» has.
     */
    expect(PERMISSION_NAMES['client-accounting.read']).toBe(
      'يرى ما لم يُقبَض من العملاء وأعماره',
    );
  });

  it("⛔ the permission's description is UNCHANGED, in either language", () => {
    expect(AR('perm:client-accounting.read')).toBe(
      'يرى ما لم يُقبَض من العملاء وأعماره (مستحق، 30 يوماً، 60، 90، أكثر). يكشف من يتأخّر في الدفع',
    );
    expect(EN('perm:client-accounting.read')).toBe(
      'View the client accounts-receivable/ageing report',
    );
  });

  it('the name is a PREFIX of the description, which is why one ruling settles both', () => {
    /* Not decoration: the name and the Arabic description share their opening span, so a reword of
     * either alone would make them disagree about the same code. */
    expect(AR('perm:client-accounting.read')).toContain(
      PERMISSION_NAMES['client-accounting.read'],
    );
  });
});
