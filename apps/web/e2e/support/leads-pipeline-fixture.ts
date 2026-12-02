import type { Page } from '@playwright/test';

/**
 * 🔴 THE SHAPE `GET /leads` ANSWERS, FOR EVERY SPEC THAT ONLY NEEDS `/leads` TO RENDER.
 *
 * ## WHY THIS FILE EXISTS — A DEFECT, AND THE WAY IT PRESENTED
 *
 * Owner message 66 §3 changed `GET /leads` from a bare `Lead[]` to a PAGED ENVELOPE (items, total,
 * page, pageSize, stageCounts, staleAfterDays, canFilterByOwner), because decision 166 needs server
 * counts and a server-decided «راكد» threshold. Seven spec files went on mocking it with `[]`.
 *
 * ⟶ The screen then reads `data.items` on an array, `.stageCounts` on `undefined`, and THROWS —
 *   which unmounts the whole React tree, **including the app shell**. So the symptom was not «the
 *   leads table is empty»: it was `getByRole('navigation')` finding nothing, clicks on the theme
 *   toggle timing out, and `boundingBox()` returning null for the rail. **43 failures across ten
 *   spec files, every one of them reading as a removed landmark or a dead control, in files whose
 *   names are about the SHELL and give no hint that they load `/leads` at all.**
 *
 * ⚠️ It is the same class as this message's §6 fixture faults — an ENVELOPE where a component
 * wanted an ARRAY, whose symptom was a missing breadcrumb two components away — and it escaped
 * the same way: nothing in a shell spec's name says which screen it opens.
 *
 * ## ⛔ SO THE SHAPE HAS ONE HOME NOW
 *
 * `leads.spec.ts` keeps its own richer `mockPipeline`, because that file is ABOUT the pipeline and
 * needs to vary every field. Everything else takes this. ⟶ The next change to that read is one
 * edit here plus one there, and a spec that mocks the read inline is the thing to look for.
 *
 * ⚠️ AND IT IS NOT `{}`-SHAPED BY ACCIDENT: the five stage keys are spelled out because
 * `stageCounts[stage]` is read per stage, and an object missing a key renders `undefined` in the
 * strip rather than 0 — which is a blank where a count belongs, not a crash, and therefore worse.
 */
export const EMPTY_LEAD_PIPELINE = {
  items: [],
  total: 0,
  page: 1,
  pageSize: 25,
  stageCounts: {
    NEW: 0,
    CONTACTED: 0,
    QUALIFIED: 0,
    CONVERTED_TO_PROSPECT: 0,
    DISQUALIFIED: 0,
  },
  staleAfterDays: 10,
  canFilterByOwner: false,
} as const;

/**
 * Answer `/leads` with an empty pipeline, so the screen renders its empty state and the SHELL
 * around it is what the test can then assert on.
 *
 * ⚠️ THE ORIGIN IS NAMED. A bare `**` glob matches the PAGE navigation at port 3000 as well as the
 * api at 4000, and Playwright then serves JSON as the DOCUMENT — the recorded message 65 §5 scar.
 *
 * ⚠️ AND `/leads/:id/history` IS BRANCHED, because the side panel reads it the moment a row is
 * opened; with no rows nothing opens, but a spec that clicks around should not get the envelope
 * back for a history read.
 */
export async function mockEmptyLeadPipeline(page: Page): Promise<void> {
  await page.route('http://localhost:4000/leads**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/history')) {
      return route.fulfill({ status: 200, json: [] });
    }
    return route.fulfill({ status: 200, json: EMPTY_LEAD_PIPELINE });
  });
}
