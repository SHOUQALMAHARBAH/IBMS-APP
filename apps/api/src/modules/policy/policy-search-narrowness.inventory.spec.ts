import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/*
 * AN EXPLICIT PER-FILE TIMEOUT, AND IT IS NOT A MITIGATION FOR A FLAKE.
 *
 * This spec READS THE API SOURCE from disk, and the cost of that under a parallel run is already
 * measured in `common/role-scope.inventory.spec.ts`: 6915ms for one such pass against vitest's
 * 5000ms default. Source-reading guards therefore pass alone and fail under load, which looks
 * exactly like flakiness and is I/O. FILE-SCOPED, never global.
 */
vi.setConfig({ testTimeout: 30_000 });

/*
 * THE POLICY PICKER MUST STAY NARROW — OWNER DECISION 170 RULING 3.
 *
 * ## WHY THIS FILE DID NOT EXIST UNTIL MESSAGE 71 ITEM 6, AND NOW HAS TO
 *
 * `GET /policies/search` had three sibling guards — the employee, vendor and claim pickers each
 * carry one — and no guard of its own, because until now every role that reached it already held
 * a policy read code or `document.read`, i.e. was already entitled to read a policy directly.
 *
 * Owner decision 197 (message 71 item 6) adds `workflow-history.read`, so that stops being true.
 * **MEASURED off the fixture generated from a database seeded from nothing: the one role the
 * widening admits is EXTERNAL_AUDITOR, which holds NEITHER `policy.read` NOR `document.read`.**
 * For that reader this route is the only policy-shaped read they have, so every field it returns
 * is a field they learn about a policy without being entitled to read one — which is exactly the
 * condition ruling 3 was written for, and exactly the condition
 * `claim-search-narrowness.inventory.spec.ts` already guards for `complaint.log`.
 *
 * ⟶ So the bound is made structural here rather than left as a sentence in a comment. Two things
 * can widen it and each is refused below:
 *
 *   1. A FIELD OUTSIDE THE ALLOWED SET APPEARING IN A RESULT — pinned against the key set of
 *      `PolicyPickerResult`, so a sixth field fails a test rather than arriving quietly.
 *
 *   2. A COLUMN OUTSIDE THE ALLOWED SET BEING SELECTED. This is the one a request test cannot
 *      catch: a `select` can grow a column that happens to be null in the fixture, and every
 *      request assertion still passes. So the repository's `select` is read AS SOURCE.
 *
 * ⚠️ WHAT THIS DELIBERATELY DOES NOT ASSERT: the empty-search floor. `claim-search-narrowness`
 * carries that case because its DTO's `@Transform(trimIfString)`/`@MinLength` ORDER is the whole
 * mechanism; this spec's subject is the SHAPE of what comes back, and duplicating a neighbour's
 * assertion here would put one rule in two homes. `search-policies.dto.ts` is governed by the
 * same shared validator, and `picker-search-gates.e2e-spec.ts` drives the route.
 */

const HERE = __dirname;
const REPO = path.join(
  HERE,
  '..',
  '..',
  'repositories',
  'policy.repository.ts',
);
const SERVICE = path.join(HERE, 'policy.service.ts');

/**
 * The only facts a holder of `workflow-history.read` may learn about a policy WITHOUT holding a
 * policy read code. Each earns its place:
 *
 *   - `id` — what the audit-trail field stores and sends back as `entityId`.
 *   - `policyNumber` — what a reader has in hand off the audit log's own Entity column, and what
 *     the picker exists to turn into a name.
 *   - `customerLegalName` — what tells two policies apart. ⚠️ An auditor ALREADY reads customer
 *     names: the audit log's Entity column renders them, and `GET /customers/search` is reachable
 *     on `customer.read`, which both readers of that screen hold.
 *   - `insuranceLine` — which cover it is, so two policies for one customer are distinguishable.
 *   - `status` — whether the policy is live, which is what decides whether its history is the
 *     history a reader is looking for.
 *
 * ⛔ AND WHAT IS ABSENT IS THE POINT: no premium, no commission, no inception or expiry date, no
 *   insurer, no schedule, no document. A policy's MONEY is the sensitive half of it, and none of
 *   it is here.
 *
 * ⛔ Adding to this list is a decision about what a read-only auditor may learn about a policy
 *   without being entitled to read one. It is not a convenience, and it is not the engineer's.
 */
const ALLOWED_RESULT_FIELDS = [
  'customerLegalName',
  /*
   * 🔴 ADDED BY OWNER DECISION 209, Q9 — «keep every issued policy including expired ones; show
   * the status and the end date beside each».
   *
   * ⚠️ THIS SPEC REFUSED THE WIDENING FIRST, which is it working: a sixth column is exactly what
   * it exists to stop, and the only thing that may add one is a ruling. Hers is recorded here
   * and in `docs/questions-for-owner-after-77.md`.
   *
   * ⛔ AND IT IS STILL NARROW. A cover's last day is what tells a claims officer whether a policy
   * had lapsed when the loss happened — the question the picker is opened to answer. ⛔ A
   * premium, a commission figure or an insurer still does NOT belong here.
   */
  'expiryDate',
  'id',
  'insuranceLine',
  // The same line by its Arabic name: the list printed an English word on an Arabic screen.
  'insuranceLineAr',
  'policyNumber',
  'status',
];

/**
 * What the repository query is allowed to SELECT — the same five facts, with `customer` being the
 * join the legal name comes through and `legalName` the column inside it.
 */
const ALLOWED_SELECT_COLUMNS = [
  'customer',
  /* Decision 209, Q9 — see `ALLOWED_RESULT_FIELDS` above for the ruling and the reason. */
  'expiryDate',
  'id',
  'insuranceLine',
  'legalName',
  'policyNumber',
  'status',
];

function read(file: string): string {
  return fs.readFileSync(file, 'utf8');
}

/** The body of a named `interface`, so a key list can be compared rather than eyeballed. */
function interfaceKeys(src: string, name: string): string[] {
  const start = src.indexOf(`export interface ${name} {`);
  if (start === -1) throw new Error(`interface ${name} not found`);
  const open = src.indexOf('{', start);
  const close = src.indexOf('\n}', open);
  const body = src.slice(open + 1, close);
  return [...body.matchAll(/^\s*(\w+)\??:/gm)].map((m) => m[1]).sort();
}

describe('the policy picker stays narrow (decision 170 ruling 3)', () => {
  it('returns only the number, the customer, the line and the status', () => {
    expect(
      interfaceKeys(read(SERVICE), 'PolicyPickerResult'),
      'A field was added to the policy picker result. Since owner decision 197 the EXTERNAL_AUDITOR ' +
        'reaches this route on `workflow-history.read` and holds NEITHER `policy.read` NOR ' +
        '`document.read` — so this result is the whole of what that role may learn about a policy. ' +
        'Decision 170 ruling 3 bounds it to what the picker DISPLAYS: make the addition ' +
        'deliberately, update ALLOWED_RESULT_FIELDS, and say why in the interface. ⛔ A premium, a ' +
        'commission figure or an insurer does NOT belong here.',
    ).toEqual([...ALLOWED_RESULT_FIELDS].sort());
  });

  it('selects only those columns from the database', () => {
    /*
     * ⚠️ READ AS SOURCE, which is the half a request test cannot do: a `select` can grow a column
     * that is null in every fixture row, and every response assertion still passes.
     */
    const src = read(REPO);
    const start = src.indexOf('searchForPicker(');
    expect(
      start,
      'searchForPicker is gone from PolicyRepository',
    ).toBeGreaterThan(-1);
    const selectAt = src.indexOf('select: {', start);
    expect(selectAt, 'searchForPicker has no select at all').toBeGreaterThan(
      -1,
    );
    /*
     * The select block, to its matching brace. ⚠️ A FIXED WINDOW WOULD BE WRONG HERE: the nested
     * `customer: { select: { legalName: true } }` means the block is not flat, and a window that
     * stopped at the first `}` would read half of it and pass on a truncated list — the
     * non-vacuity floor below is what would catch that.
     */
    let depth = 0;
    let end = selectAt;
    for (let i = src.indexOf('{', selectAt); i < src.length; i += 1) {
      if (src[i] === '{') depth += 1;
      if (src[i] === '}') {
        depth -= 1;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    const block = src.slice(selectAt, end);

    /*
     * ⚠️ NOT LINE-ANCHORED, and the first version of this spec was -- which is why it reported
     * `legalName` MISSING from a query that selects it. `prettier` puts the whole nested join on
     * ONE line (`customer: { select: { legalName: true } },`), so a `^\s*(\w+):` matcher reads the
     * outer key and never the inner one. **THIRD RECORDED INSTANCE of prettier's line layout
     * defeating a matcher of ours**, after `dbCheckConstraint` and the four-line `.slice(`.
     */
    /*
     * 🔴 COMMENTS ARE STRIPPED FIRST — THE TWELFTH INSTANCE OF THAT CLASS HERE, and the first
     * inside a spec's own parser rather than a gate's.
     *
     * Decision 209's `expiryDate` landed with a comment naming the ruling («Decision 209, Q9»),
     * and `(\w+):/g` read **«Q9»** out of it as a selected column. The query was correct and the
     * reader was not. ⛔ Fix the reader, never the comment: a select block that records WHY a
     * column is there is a query doing the right thing.
     */
    const selected = [
      ...block
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/\/\/[^\n]*/g, ' ')
        .matchAll(/(\w+):/g),
    ]
      .map((m) => m[1])
      .filter((k) => k !== 'select')
      .sort();

    /*
     * NON-VACUITY FIRST. A matcher that stops matching reports an EMPTY list, which satisfies
     * «nothing outside the allowed set» and reads exactly like a narrow query. This repository has
     * paid for that shape repeatedly.
     */
    expect(
      selected.length,
      'the select-block matcher found NO columns, which is not a narrow query — it means this ' +
        'spec broke. Fix it before trusting it.',
    ).toBeGreaterThan(3);

    expect(
      [...new Set(selected)],
      'the policy picker query selects a column outside the allowed set. A read-only auditor ' +
        'reaches this route since decision 197 and may not learn a policy fact beyond the five ' +
        'the picker displays.',
    ).toEqual([...ALLOWED_SELECT_COLUMNS].sort());
  });
});
