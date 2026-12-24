import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * A 200 OF THE WRONG SHAPE IS NOT AN ERROR — and the record file's frame crashed on one.
 *
 * ## What happened
 *
 * CI step 25 (`playwright test --grep @a11y`, which selects a different set from the full run and
 * therefore a different order) failed on `/opportunities/opp-1` reporting only that the heading was
 * ABSENT. The cause was twenty lines away: `rfq.spec.ts`'s fixture routes
 * `http://localhost:4000/opportunities**`, and `/opportunities/opp-1/file` matches that glob while
 * NOT matching its detail branch — so the file read was answered with the paginated LIST page.
 *
 * `apiGet<RecordFile>` is a CAST. The generic is erased at runtime, so that body arrived typed as
 * `RecordFile`, `journey` was `undefined`, `JourneyBar` mapped over nothing and the page threw
 * during render. ⚠️ **The screen's `catch` never ran, because there was no rejection** — which is
 * exactly what made the symptom a blank screen rather than the profile-without-a-frame that owner
 * message 65 §5 promised and that `record-file.spec.ts` asserts.
 *
 * ## Why this guard is in the unit suite
 *
 * The Playwright test that covers the behaviour («the customer profile still renders when the file
 * read fails») mocks a REJECTION. Nothing proved the other half: a RESOLVED promise carrying the
 * wrong object. These four cases are that half, and they run in seconds.
 */

const SOURCE = readFileSync(
  join(__dirname, '..', 'lib', 'record-file', 'record-file-api.ts'),
  'utf8',
);

type RecordFileModule = typeof import('../lib/record-file/record-file-api');

/** The valid payload, as the api sends it — the control for every rejection below. */
const VALID = {
  ownerName: 'Lina Haddad',
  tabs: [{ kind: 'rfqs', count: 0, href: '/rfqs?customerId=c1' }],
  journey: [{ stage: 'customer', state: 'done', href: '/customers/c1' }],
  nextStep: null,
};

/** Loads the module with `apiGet` stubbed to resolve the given body. */
async function withBody(body: unknown): Promise<RecordFileModule> {
  vi.resetModules();
  vi.doMock('../lib/auth/api-client', () => ({
    apiGet: () => Promise.resolve(body),
  }));
  return import('../lib/record-file/record-file-api');
}

afterEach(() => {
  vi.doUnmock('../lib/auth/api-client');
  vi.resetModules();
});

describe('the record-file read refuses a body that is not a record file', () => {
  it('⚠️ non-vacuity: the VALID payload still resolves, on both routes', async () => {
    // Without this every assertion below could pass against a function that rejects everything,
    // which would take the frame off both screens permanently.
    const mod = await withBody(VALID);
    await expect(mod.getCustomerFile('c1')).resolves.toMatchObject({
      ownerName: 'Lina Haddad',
    });
    await expect(mod.getOpportunityFile('o1')).resolves.toMatchObject({
      ownerName: 'Lina Haddad',
    });
  });

  it('🔴 rejects the paginated LIST page — the exact body CI was served', async () => {
    /*
     * `{ items: [...], total, page, pageSize }` — a perfectly good 200 for a different route. It
     * has no `journey` and no `tabs`, which is what `JourneyBar` and `CountedTabs` map over.
     */
    const mod = await withBody({ items: [{ id: 'opp-1' }], total: 1, page: 1 });
    await expect(mod.getOpportunityFile('opp-1')).rejects.toThrow(
      /not a record file/,
    );
  });

  it('rejects a HALF payload — tabs present, journey missing', async () => {
    // The shape a partial server change produces, and the one a coercing parser would paper over
    // by rendering an empty journey bar: every stage silently reported as not started.
    const mod = await withBody({ ...VALID, journey: undefined });
    await expect(mod.getCustomerFile('c1')).rejects.toThrow(/not a record file/);
  });

  it('rejects a nextStep that is not one of her stages', async () => {
    /*
     * `nextStep` indexes a total `Record<JourneyStage, string>` on both screens, so an unknown
     * value is a button whose press navigates to `undefined`. ⛔ Checked here rather than guarded
     * at the call site, because there are two call sites and there will be more.
     *
     * 🔴 THE EXAMPLE CHANGED AND THE CLAIM DID NOT — WALK FINDING M19. This read
     * `nextStep: 'renewal'`, which was a fine example of «not a stage» until the journey gained
     * its policy/claim/renewal tail; leaving it would have turned a test that refuses an unknown
     * value into a test asserting that a REAL stage is refused. ⚠️ `placement` is an act this
     * product performs and has never been a stage, so it cannot become one by accident the way
     * `renewal` did. And the title says «her stages» rather than a count, because the count is
     * the thing that moved.
     */
    const mod = await withBody({ ...VALID, nextStep: 'placement' });
    await expect(mod.getCustomerFile('c1')).rejects.toThrow(/not a record file/);
  });

  it('rejects an ownerName that is neither a string nor null', async () => {
    // `ownerName: { id: 'u-1' }` is the shape a server that stopped flattening would send, and it
    // would render as «[object Object]» in «الموظف المسؤول» — decision 183 ruling 2's own field.
    const mod = await withBody({ ...VALID, ownerName: { id: 'u-1' } });
    await expect(mod.getCustomerFile('c1')).rejects.toThrow(/not a record file/);
  });

  it('⛔ and it does not COERCE — no default journey, no empty tab list', async () => {
    /*
     * The assertion that keeps the repair honest. A parser that returned
     * `{ ...body, journey: body.journey ?? [] }` would make every test above pass and would put a
     * frame on the screen stating things about the record that nobody sent: an empty journey bar
     * says «no stage has happened», which is a claim.
     *
     * Read off the SOURCE, comment-free, because the behaviour is an ABSENCE and no input can
     * demonstrate it.
     */
    const code = SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(
      /(^|[^:])\/\/[^\n]*/g,
      (_m, p: string) => p,
    );
    expect(code).toContain('throw new Error');
    expect(code).not.toMatch(/journey:\s*[^,\n]*\?\?/);
    expect(code).not.toMatch(/tabs:\s*[^,\n]*\?\?/);
  });
});
