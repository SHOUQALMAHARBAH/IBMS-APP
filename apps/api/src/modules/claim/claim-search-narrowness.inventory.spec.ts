import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/*
 * AN EXPLICIT PER-FILE TIMEOUT, AND IT IS NOT A MITIGATION FOR A FLAKE.
 *
 * This spec READS THE API SOURCE from disk, and the cost of that under a parallel run is already
 * measured in `common/role-scope.inventory.spec.ts`: 6915ms for one such pass against vitest's
 * 5000ms default. Source-reading guards therefore pass alone and fail under load, which looks exactly
 * like flakiness and is I/O. Nothing is hidden by raising it — the assertions are correct and the
 * work really is file I/O. FILE-SCOPED, never global: `apps/api` sets no `testTimeout`, and raising
 * it there would also raise the budget for thousands of ordinary unit tests where 5s IS a signal.
 */
vi.setConfig({ testTimeout: 30_000 });

/*
 * THE DISPUTED-CLAIM PICKER MUST STAY NARROW — OWNER DECISION 170 RULING 3.
 *
 * `GET /claims/search` exists because `/complaints` asked for a claim uuid, which nobody knows. Its
 * gate is the claim read codes PLUS `complaint.log` (ruling 1), and that last code is why this file
 * exists rather than being a copy of the employee one:
 *
 *   **TWO OF THE ROLES THAT REACH THIS ROUTE HOLD NO CLAIM READ CODE AT ALL.** Measured on the
 *   seeded grid and pinned by name in `modules/rbac/route-role-reach.spec.ts`: COMPLIANCE_OFFICER
 *   and FINANCE_COLLECTIONS_OFFICER hold neither `claim.read` nor `claim.all-owners.read`. For them
 *   this route is the ONLY claim-shaped read they have, so every field it returns is a field they
 *   learn about a claim without being entitled to read one.
 *
 * And a `Claim` is the most sensitive record in this product. The row carries `causeOfLoss`, the
 * adjuster's survey and investigation findings, the settlement figures, and a third party's encrypted
 * contact details — and on a medical line the loss description IS medical detail, which is the case
 * decision 170 ruling 3 was written for.
 *
 * Ruling 3 bounds a widened route to what the picker DISPLAYS. This file is that bound, made
 * structural. Three things can widen it and each is refused below:
 *
 *   1. A FIELD OUTSIDE THE ALLOWED SET APPEARING IN A RESULT — pinned against the key set of
 *      `ClaimPickerResult` itself, so a fourth field fails a test rather than arriving quietly.
 *
 *   2. A COLUMN OUTSIDE THE ALLOWED SET BEING SELECTED. This is the one a request test cannot catch:
 *      a `select` can grow a column that happens to be null in the fixture, and every request
 *      assertion still passes. So the repository's `select` is read as source.
 *
 *   3. AN EMPTY SEARCH RETURNING ROWS — the owner's own condition 1, "an empty search that returns
 *      everyone is browsing with extra steps". `@Transform(trimIfString)` must be declared BEFORE
 *      `@MinLength`, because class-validator applies them in declaration order: reversed, `'   '`
 *      passes the floor and reaches the repository as a match-everything pattern. The ORDER is the
 *      whole mechanism and no request test that sends `''` would notice it being swapped.
 */

const HERE = __dirname;
const REPO = path.join(HERE, '..', '..', 'repositories', 'claim.repository.ts');
const SERVICE = path.join(HERE, 'claim.service.ts');
const DTO = path.join(HERE, 'dto', 'search-claims.dto.ts');

/**
 * The only facts a holder of `complaint.log` may learn about a claim WITHOUT holding a claim read
 * code. Each earns its place:
 *
 *   - `id` — the complaint stores it.
 *   - `claimNumber` — what the officer has in hand. ⚠️ And measured on dev it is NULL on 0 of 22
 *     live claims... which is to say on ALL of them: see `lossDate` below.
 *   - `customerLegalName` — what tells two claims apart when searching by customer, and what the
 *     customer picker on the SAME SCREEN already shows the same reader under
 *     `canReadAllCustomerOwners`.
 *   - `lossDate` — ⚠️ A DEPARTURE FROM THE INSTRUCTION, which said number and customer name «and
 *     nothing more», and it is reported as one. `scripts/measurements/claim-picker-population.ts`
 *     measured 0 of 22 live dev claims carrying a number AND one customer holding TWO of them — so
 *     number-plus-name rendered two IDENTICAL options, and the cost of guessing between them is a
 *     complaint filed against the wrong loss. It stays inside ruling 3 because the ruling bounds the
 *     result to what the picker DISPLAYS and this is displayed; and a loss DATE is the mildest fact
 *     a claim carries — not the cause, not the narrative, not the figures, never medical detail.
 *
 * ⛔ Adding to this list is a decision about what a complaints officer may learn about a claim. It is
 *   not a convenience, and it is not the engineer's to take.
 */
const ALLOWED_RESULT_FIELDS = [
  'claimNumber',
  'customerLegalName',
  'id',
  'lossDate',
];

/**
 * What the repository query is allowed to SELECT. The same four facts — there is no column selected
 * and then reduced away here, unlike the employee search's `terminationDate`.
 *
 * `customer` is the join the legal name comes through; `legalName` is the column inside it.
 */
const ALLOWED_SELECT_COLUMNS = [
  'claimNumber',
  // Decision 229, picture 2 — read so the RESULT's `claimNumber` can be the number the claim
  // goes by (its own, else the company's reference). ⛔ It is not a result field: the reader
  // still receives the four fields above and no fifth.
  'insurerClaimReference',
  'customer',
  'id',
  'legalName',
  'lossDate',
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

describe('the disputed-claim picker stays narrow (decision 170 ruling 3)', () => {
  it('returns only the claim number, the customer name and the loss date', () => {
    expect(
      interfaceKeys(read(SERVICE), 'ClaimPickerResult'),
      'A field was added to the claim picker result. Two of the roles that reach this route hold ' +
        'NEITHER claim read code — they arrive on `complaint.log` — so this result is the whole of ' +
        'what they may learn about a claim. A Claim row carries the cause of loss, the adjuster ' +
        "findings and a third party's encrypted contact details, and on a medical line the loss " +
        'description IS medical detail. Decision 170 ruling 3 bounds this to what the picker ' +
        'displays: make the addition deliberately, update ALLOWED_RESULT_FIELDS, and say why in the ' +
        'interface.',
    ).toEqual([...ALLOWED_RESULT_FIELDS].sort());
  });

  it('selects only those columns from the database', () => {
    const src = read(REPO);
    const start = src.indexOf('searchForPicker(');
    expect(
      start,
      'searchForPicker is gone from ClaimRepository',
    ).toBeGreaterThan(-1);
    const selectAt = src.indexOf('select: {', start);
    expect(selectAt, 'searchForPicker has no select at all').toBeGreaterThan(
      -1,
    );
    // Up to the `orderBy` that follows the select, so the nested `customer: { select: ... }` is
    // included rather than cut at the first `},`.
    const columns = [
      ...src
        .slice(selectAt, src.indexOf('orderBy:', selectAt))
        .matchAll(/(\w+):\s*(?:true|\{)/g),
    ]
      .map((m) => m[1])
      .filter((name) => name !== 'select')
      .sort();
    expect(
      columns,
      'The claim picker query selects a column outside the allowed set. A request test CANNOT ' +
        'catch this — a new column can be selected and simply be null in the fixture — which is ' +
        'why the SELECT is asserted here. ⛔ And it must never become `CLAIM_INCLUDE`, which pulls ' +
        'the policy, every coverage-schedule window, the status trail and the third-party child.',
    ).toEqual([...ALLOWED_SELECT_COLUMNS].sort());
  });

  it('never reads the loss narrative or any other sensitive claim column', () => {
    /*
     * A SECOND, INDEPENDENT STATEMENT of the assertion above, by name rather than by set equality.
     *
     * The set comparison is the stronger test, but it fails with a diff that a reader under time
     * pressure can "fix" by editing the allowed list. This one names the columns that must never be
     * here whatever the allowed list says, so the two failures read differently: one says "a field
     * was added, decide it", this one says "you are selecting medical detail".
     */
    const src = read(REPO);
    const start = src.indexOf('searchForPicker(');
    const body = src.slice(start, src.indexOf('\n  }', start));
    for (const column of [
      'causeOfLoss',
      'lossLocation',
      'estimatedLoss',
      'adjuster',
      'thirdParty',
      'contactDetailsEnc',
      'settlement',
      'statusHistory',
      'CLAIM_INCLUDE',
    ]) {
      expect(
        body.includes(column),
        `The claim picker reads \`${column}\`. Decision 170 ruling 3 bounds a widened route to ` +
          'what the picker DISPLAYS, and this picker displays a number and a name.',
      ).toBe(false);
    }
  });

  it('cannot be asked for everything: the term is trimmed BEFORE its length is checked', () => {
    const src = read(DTO);
    // DECORATOR LINES ONLY, anchored at the line start. A bare `indexOf` reads the doc comment above
    // the field, which explains the mechanism and therefore NAMES both decorators — the recorded
    // comment-quotes-the-pattern fault, which made the first version of the employee sibling compare
    // two prose positions and pass against a correct DTO.
    const decoratorAt = (name: string): number => {
      const m = new RegExp(`^\\s*@${name}\\b`, 'm').exec(src);
      return m ? m.index : -1;
    };
    const transformAt = decoratorAt('Transform');
    const minLengthAt = decoratorAt('MinLength');
    expect(transformAt, '@Transform(trimIfString) is gone').toBeGreaterThan(-1);
    expect(minLengthAt, '@MinLength is gone').toBeGreaterThan(-1);
    expect(
      transformAt,
      'The trim must be declared BEFORE @MinLength, or a whitespace-only term passes the length ' +
        'floor and reaches the repository as a match-everything pattern — the owner’s "an empty ' +
        'search that returns everyone is browsing with extra steps". A test that only sends an ' +
        'empty string would not notice.',
    ).toBeLessThan(minLengthAt);
  });

  it('has no pagination or take parameter that could walk the whole claims book', () => {
    const src = read(DTO);
    for (const widener of [
      'page',
      'take',
      'limit',
      'offset',
      'cursor',
      'all',
      'status',
    ]) {
      expect(
        new RegExp(`^\\s*${widener}[?!]?:`, 'm').test(src),
        `SearchClaimsDto gained a "${widener}" parameter. There is deliberately no second page and ` +
          'no filter beyond the term: pagination makes "walk the book twenty-five at a time" ' +
          'reachable, which is what the mandatory search term exists to prevent.',
      ).toBe(false);
    }
  });

  it('takes its floor from the shared constant rather than writing a number again', () => {
    /*
     * The client reads the same `PICKER_MIN_CHARS.claim` through `ENTITY_SOURCES`. A floor written
     * out as a literal here would be a second home for one number, and the two would drift — after
     * which the field either sends a request it knows will 400 or withholds one the server would
     * have answered.
     */
    expect(read(DTO)).toContain('PICKER_MIN_CHARS.claim');
  });

  it('is not vacuous — the files really do parse', () => {
    // Without this, a wrong path or a renamed symbol makes every matcher above operate on an empty
    // string, the lists have to be emptied to match, and the guard passes while asserting nothing.
    // The same non-vacuity floor the employee-search and multer-reachability guards carry.
    expect(read(SERVICE)).toContain('ClaimPickerResult');
    expect(read(REPO)).toContain('searchForPicker');
    expect(read(REPO)).toContain('buildClaimSearchWhere');
    expect(read(DTO)).toContain('SearchClaimsDto');
  });
});
