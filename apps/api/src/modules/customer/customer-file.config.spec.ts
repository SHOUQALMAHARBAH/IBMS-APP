import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  buildJourney,
  CUSTOMER_FILE_TABS,
  JOURNEY_CREATE_PERMISSION,
  JOURNEY_STAGES,
  nextStep,
  OPPORTUNITY_FILE_TABS,
  type JourneyStage,
} from './customer-file.config';

/**
 * A RECORD'S FILE — owner decisions 182 and 183, owner message 65 §5.
 *
 * Three things are proved here and nowhere else:
 *
 *   1. **THE JOURNEY ARITHMETIC**, whose obvious implementation is wrong in this product: a
 *      journey can SKIP a stage, so «everything before the current one is done» would paint a gap
 *      green.
 *   2. **THE NEXT STEP**, which must be null rather than a button that refuses.
 *   3. **EVERY PERMISSION CODE THESE MAPS NAME EXISTS**, read off the seed. ⛔ That is the one
 *      that cannot be caught any other way: `holdsAny` is false for a code nobody holds, so a
 *      misspelled code produces a MISSING CONTROL rather than an error — and the first version of
 *      `JOURNEY_CREATE_PERMISSION` named `quotation.create`, which does not exist.
 */

const SEED = readFileSync(
  join(
    __dirname,
    '..',
    '..',
    '..',
    '..',
    '..',
    'packages',
    'db',
    'prisma',
    'seed-data',
    'permissions.ts',
  ),
  'utf8',
);

/** Every permission code the seed declares. Comment-free, so a note quoting a code is not one. */
const DECLARED = new Set(
  [
    ...SEED.replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/[^\n]*/g, (_m, p: string) => p)
      .matchAll(/code: "([^"]+)"/g),
  ].map((m) => m[1]),
);

describe('every code a record file names is a code the seed declares', () => {
  it('non-vacuity: the seed really was parsed', () => {
    // Without this, an empty set would make every assertion below pass by finding nothing.
    expect(DECLARED.size).toBeGreaterThan(200);
    expect(DECLARED.has('customer.360-view.read')).toBe(true);
  });

  it("🔴 every tab's permission exists — the check that caught `quotation.create`", () => {
    /*
     * A MISSING CONTROL IS THE QUIETEST WAY THIS FILE COULD BE WRONG. `holdsAny` is false for a
     * code nobody holds, so a misspelled code means a tab simply never appears — no error, no
     * refusal, nothing in a log. The first version of `JOURNEY_CREATE_PERMISSION` named
     * `quotation.create`; the three codes in the catalogue are `capture`, `negotiate` and `read`.
     */
    for (const tab of [...CUSTOMER_FILE_TABS, ...OPPORTUNITY_FILE_TABS]) {
      for (const code of tab.permission) {
        expect(
          DECLARED.has(code),
          `${tab.kind} names an undeclared code: ${code}`,
        ).toBe(true);
      }
    }
  });

  it('and every next-step create permission exists', () => {
    for (const [stage, codes] of Object.entries(JOURNEY_CREATE_PERMISSION)) {
      for (const code of codes) {
        expect(
          DECLARED.has(code),
          `${stage} names an undeclared code: ${code}`,
        ).toBe(true);
      }
    }
  });

  it('⛔ and no tab is left ungated — an empty list would reach every reader', () => {
    for (const tab of [...CUSTOMER_FILE_TABS, ...OPPORTUNITY_FILE_TABS]) {
      expect(
        tab.permission.length,
        `${tab.kind} names no permission`,
      ).toBeGreaterThan(0);
    }
  });

  it('⚠️ and the consent tab is on `consent.manage`, NOT the customer-file code', () => {
    /*
     * The opposite of owner decision 167/8's WARNING, and right for the opposite reason. That
     * warning is a BOOLEAN about one customer and travels with the record, because four holders
     * of the customer file cannot read `GET /consent-records`. This tab is the RECORDS that route
     * returns, so it is gated on what that route enforces — a reader without it gets no tab,
     * which is honest, and still gets the warning.
     */
    const consents = CUSTOMER_FILE_TABS.find((t) => t.kind === 'consents');
    expect(consents?.permission).toEqual(['consent.manage']);
  });
});

describe('the journey — a stage answers for ITSELF', () => {
  const hrefAll = (stage: JourneyStage) => `/x/${stage}`;
  /*
   * 🔴 OWNER DECISION 204 RULING 4 — a customer entered straight into the book. The lead stage
   * did not happen and CANNOT, so it is SKIPPED rather than `todo`: with `lead` first in the
   * chain, `todo` would make «find the lead» the next step of every directly added customer.
   */
  const DIRECT = new Set<JourneyStage>(['lead']);
  const none = {
    lead: false,
    customer: false,
    needs_assessment: false,
    opportunity: false,
    rfq: false,
    quotations: false,
    comparison: false,
    recommendation: false,
    decision: false,
    /* Walk finding M19's three — the chain's new tail. */
    policy: false,
    claim: false,
    renewal: false,
  } as const;

  it('a brand-new customer is done at `customer` and current at the next stage', () => {
    const journey = buildJourney({ ...none, customer: true }, hrefAll, DIRECT);
    expect(journey.map((s) => s.state)).toEqual([
      // ⛔ The lead is SKIPPED, not `todo` — this fixture is a customer added directly.
      'skipped',
      'done',
      'current',
      'todo',
      'todo',
      'todo',
      'todo',
      // The recommendation and the customer's decision, before the policy.
      'todo',
      'todo',
      // Walk finding M19's tail — three more `todo`s, which is the same claim about the same
      // chain: one `current` and everything after it not yet reached.
      'todo',
      'todo',
      'todo',
    ]);
  });

  it('🔴 A SKIPPED STAGE IS NOT PAINTED GREEN, which is the whole point', () => {
    /*
     * A customer with an OPPORTUNITY and no NEEDS ASSESSMENT is real and ordinary in this
     * product. The obvious implementation — «done if it is before the current stage» — would
     * report the assessment as done because something later exists, which is a false statement
     * about a record on the screen a reader opened to learn exactly that.
     *
     * ⟶ Each stage answers for itself: the gap reads `current` (it is the first thing missing)
     *   and the later stage reads `done`.
     */
    const journey = buildJourney(
      { ...none, customer: true, opportunity: true },
      hrefAll,
      DIRECT,
    );
    const byStage = Object.fromEntries(journey.map((s) => [s.stage, s.state]));
    expect(byStage.needs_assessment).toBe('current');
    expect(byStage.opportunity).toBe('done');
    // ⛔ And exactly ONE stage is current, or the bar has two «you are here» marks.
    expect(journey.filter((s) => s.state === 'current')).toHaveLength(1);
  });

  it('a complete journey has no current stage at all', () => {
    const all = Object.fromEntries(
      JOURNEY_STAGES.map((s) => [s, true]),
    ) as Record<JourneyStage, boolean>;
    const journey = buildJourney(all, hrefAll);
    expect(journey.every((s) => s.state === 'done')).toBe(true);
    expect(journey.some((s) => s.state === 'current')).toBe(false);
  });

  it('⛔ a stage the reader cannot open carries a NULL href, not a missing one', () => {
    /*
     * Owner decision 182 ruling 6: a thing the reader cannot open renders as PLAIN TEXT so they
     * never press it and get refused. `Stepper` branches on the href being ABSENT, so `null` here
     * is what produces a `<span>` — and this asserts the null reaches it rather than an empty
     * string, which is present and would make the stage a link to nowhere.
     */
    const journey = buildJourney(
      { ...none, customer: true },
      (stage) => (stage === 'rfq' ? null : `/x/${stage}`),
      DIRECT,
    );
    const rfq = journey.find((s) => s.stage === 'rfq');
    expect(rfq?.href).toBeNull();
    expect(rfq?.href).not.toBe('');
  });

  it('🔴 a customer that CAME from a lead has the lead stage done', () => {
    // Owner decision 204 ruling 4. ⚠️ Nothing is skipped here, which is the half that tells
    // «the chain starts at the lead» from «the lead is always greyed».
    const journey = buildJourney(
      { ...none, lead: true, customer: true },
      hrefAll,
    );
    const byStage = Object.fromEntries(journey.map((s) => [s.stage, s.state]));
    expect(byStage.lead).toBe('done');
    expect(byStage.customer).toBe('done');
    expect(byStage.needs_assessment).toBe('current');
  });

  it('🔴 a customer added DIRECTLY has the lead skipped, and it is never current', () => {
    /*
     * ⛔ THE ASSERTION THAT MATTERS IS THE SECOND ONE. `lead` is the FIRST stage and it is
     * empty, so the obvious implementation makes it `current` — and «your next step is: find the
     * lead» is the one step a directly added customer can never take. A test that only checked
     * `state === 'skipped'` would pass against an implementation that also called it current.
     */
    const journey = buildJourney({ ...none, customer: true }, hrefAll, DIRECT);
    const byStage = Object.fromEntries(journey.map((s) => [s.stage, s.state]));
    expect(byStage.lead).toBe('skipped');
    expect(journey.filter((s) => s.state === 'current')).toHaveLength(1);
    expect(byStage.needs_assessment).toBe('current');
  });

  it('⛔ and a skipped stage is not done either, however complete the rest is', () => {
    // A directly added customer who has been all the way to a comparison still has no lead.
    const all = Object.fromEntries(
      JOURNEY_STAGES.map((s) => [s, true]),
    ) as Record<JourneyStage, boolean>;
    const journey = buildJourney({ ...all, lead: false }, hrefAll, DIRECT);
    const byStage = Object.fromEntries(journey.map((s) => [s.stage, s.state]));
    expect(byStage.lead).toBe('skipped');
    expect(byStage.lead).not.toBe('done');
    expect(journey.filter((s) => s.state === 'current')).toHaveLength(0);
  });

  it('⚠️ and the stages are in HER order', () => {
    // Owner decision 182 ruling 4 listed them «عميل ← تقييم احتياج ← فرصة ← طلب عروض ← عروض ←
    // مقارنة», and owner decision 204 ruling 4 AMENDS it to start at the lead: «السلسلة: عميل
    // محتمل ← عميل ← تقييم ← … كما هي بعد ذلك». ⛔ The five behind it are untouched — an
    // amendment that reordered them would be a new ruling wearing an amendment's clothes.
    //
    // 🔴 EXTENDED BY WALK FINDING M19, AND THE CLAIM IS UNCHANGED. The chain gained a tail
    // — policy · claim · renewal — because it used to stop at the comparison, which is before
    // anything the office is paid for. ⛔ The SEVEN BEFORE THEM ARE IN THE SAME ORDER, which is
    // what this test is for and what it still asserts.
    expect([...JOURNEY_STAGES]).toEqual([
      'lead',
      'customer',
      'needs_assessment',
      'opportunity',
      'rfq',
      'quotations',
      'comparison',
      'recommendation',
      'decision',
      'policy',
      'claim',
      'renewal',
    ]);
  });
});

describe('the ONE next step — owner decision 182 ruling 5', () => {
  const hrefAll = (stage: JourneyStage) => `/x/${stage}`;
  /*
   * 🔴 OWNER DECISION 204 RULING 4 — a customer entered straight into the book. The lead stage
   * did not happen and CANNOT, so it is SKIPPED rather than `todo`: with `lead` first in the
   * chain, `todo` would make «find the lead» the next step of every directly added customer.
   */
  const DIRECT = new Set<JourneyStage>(['lead']);
  const none = {
    lead: false,
    customer: false,
    needs_assessment: false,
    opportunity: false,
    rfq: false,
    quotations: false,
    comparison: false,
    recommendation: false,
    decision: false,
    /* Walk finding M19's three — the chain's new tail. */
    policy: false,
    claim: false,
    renewal: false,
  } as const;

  it('is the first stage that has not happened', () => {
    const journey = buildJourney({ ...none, customer: true }, hrefAll, DIRECT);
    expect(nextStep(journey, () => true)).toBe('needs_assessment');
  });

  it('⛔ is NULL when the reader lacks the permission for it', () => {
    /*
     * A primary button that refuses is worse than none — decision 170's own lesson about a
     * control over a list its holder cannot read, and owner message 65 §5 says it in as many
     * words: *«If no next step applies or the user lacks its permission, no primary button»*.
     */
    const journey = buildJourney({ ...none, customer: true }, hrefAll, DIRECT);
    expect(nextStep(journey, () => false)).toBeNull();
  });

  it('⛔ and NULL when the journey is complete — nothing to do is not a button', () => {
    const all = Object.fromEntries(
      JOURNEY_STAGES.map((s) => [s, true]),
    ) as Record<JourneyStage, boolean>;
    expect(nextStep(buildJourney(all, hrefAll), () => true)).toBeNull();
  });

  it('⚠️ and it follows the GAP rather than the furthest stage reached', () => {
    // A customer with an opportunity and no assessment: the next step is the ASSESSMENT, not the
    // RFQ. The journey is a path, and the first thing missing is what is actually next.
    const journey = buildJourney(
      { ...none, customer: true, opportunity: true },
      hrefAll,
      DIRECT,
    );
    expect(nextStep(journey, () => true)).toBe('needs_assessment');
  });

  it('every stage has a create permission, so the button can never be undecidable', () => {
    for (const stage of JOURNEY_STAGES) {
      expect(JOURNEY_CREATE_PERMISSION[stage]?.length ?? 0).toBeGreaterThan(0);
    }
  });
});
