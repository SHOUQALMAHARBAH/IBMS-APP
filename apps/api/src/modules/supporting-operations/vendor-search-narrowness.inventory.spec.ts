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
 * THE DATA-SHARING VENDOR PICKER MUST STAY NARROW — OWNER DECISION 170 RULING 3.
 *
 * `GET /vendors/search` exists because `/data-sharing-approvals` asked for a vendor uuid — the LAST
 * typed entity identifier in the product. Its gate is `vendor.read` PLUS the screen's own
 * `data-sharing.request` (ruling 1), and that second code is why this file exists rather than being
 * a copy of the claim one:
 *
 *   **FOUR OF THE NINE ROLES THAT REACH THIS ROUTE HOLD NO VENDOR READ CODE AT ALL.** Measured on
 *   the seeded grid and pinned by name in `modules/rbac/route-role-reach.spec.ts`: CLAIMS_OFFICER,
 *   FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER and SALES_RELATIONSHIP_OFFICER hold
 *   `data-sharing.request` and not `vendor.read`. For them this route is the ONLY vendor-shaped read
 *   they have, so every field it returns is a field they learn about a counterparty without being
 *   entitled to read the register.
 *
 * And a `Vendor` row carries the office's own judgements about that counterparty: `riskTier`,
 * assigned before any data is shared or access granted; `annualReviewDueAt`; `accessRevokedAt`; and
 * `terminationDataReturnConfirmedAt`. A risk tier is an assessment OF a company rather than a label
 * ON it, and it is not what tells two vendors apart.
 *
 * Ruling 3 bounds a widened route to what the picker DISPLAYS. This file is that bound, made
 * structural. Three things can widen it and each is refused below:
 *
 *   1. A FIELD OUTSIDE THE ALLOWED SET APPEARING IN A RESULT — pinned against the key set of
 *      `VendorPickerResult` itself, so a fourth field fails a test rather than arriving quietly.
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
const REPO = path.join(
  HERE,
  '..',
  '..',
  'repositories',
  'vendor.repository.ts',
);
const SERVICE = path.join(HERE, 'vendor.service.ts');
const DTO = path.join(HERE, 'dto', 'search-vendors.dto.ts');

/**
 * The only facts a holder of `data-sharing.request` may learn about a vendor WITHOUT holding
 * `vendor.read`. Each earns its place:
 *
 *   - `id` — the data-sharing approval stores it.
 *   - `name` — what the officer has in hand, and the only field the search matches on.
 *   - `vendorType` — what tells two counterparties of similar name apart: a loss adjuster from an
 *     IT supplier. It is the stored machine value; the SCREEN maps it to a word.
 *
 * ⛔ Adding to this list is a decision about what a data-sharing requester may learn about a
 *   counterparty they cannot otherwise read. It is not a convenience, and it is not the engineer's
 *   to take.
 */
const ALLOWED_RESULT_FIELDS = ['id', 'name', 'vendorType'];

/**
 * What the repository query is allowed to SELECT. The same three facts — there is no column selected
 * and then reduced away here, unlike the employee search's `terminationDate`.
 */
const ALLOWED_SELECT_COLUMNS = ['id', 'name', 'vendorType'];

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

describe('the data-sharing vendor picker stays narrow (decision 170 ruling 3)', () => {
  it('returns only the id, the name and the type', () => {
    expect(
      interfaceKeys(read(SERVICE), 'VendorPickerResult'),
      'A field was added to the vendor picker result. FOUR of the nine roles that reach this route ' +
        'hold NO vendor read code — they arrive on `data-sharing.request` — so this result is the ' +
        "whole of what they may learn about a counterparty. A Vendor row carries the office's own " +
        'risk tier for that company, its annual-review date and its termination facts. Decision ' +
        '170 ruling 3 bounds this to what the picker displays: make the addition deliberately, ' +
        'update ALLOWED_RESULT_FIELDS, and say why in the interface.',
    ).toEqual([...ALLOWED_RESULT_FIELDS].sort());
  });

  it('selects only those columns from the database', () => {
    const src = read(REPO);
    const start = src.indexOf('searchForPicker(');
    expect(
      start,
      'searchForPicker is gone from VendorRepository',
    ).toBeGreaterThan(-1);
    const selectAt = src.indexOf('select: {', start);
    expect(selectAt, 'searchForPicker has no select at all').toBeGreaterThan(
      -1,
    );
    // Up to the `orderBy` that follows the select, so a nested `x: { select: ... }` would be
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
      'The vendor picker query selects a column outside the allowed set. A request test CANNOT ' +
        'catch this — a new column can be selected and simply be null in the fixture — which is ' +
        'why the SELECT is asserted here. ⛔ And it must never become `findMany`, which returns the ' +
        'whole Vendor row to a caller who may not hold `vendor.read`.',
    ).toEqual([...ALLOWED_SELECT_COLUMNS].sort());
  });

  it('never reads the risk tier or any other internal assessment of the counterparty', () => {
    /*
     * A SECOND, INDEPENDENT STATEMENT of the assertion above, by name rather than by set equality.
     *
     * The set comparison is the stronger test, but it fails with a diff that a reader under time
     * pressure can "fix" by editing the allowed list. This one names the columns that must never be
     * here whatever the allowed list says, so the two failures read differently: one says "a field
     * was added, decide it", this one says "you are returning the office's own risk assessment".
     */
    const src = read(REPO);
    const start = src.indexOf('searchForPicker(');
    const body = src.slice(start, src.indexOf('\n  }', start));
    for (const column of [
      'riskTier',
      'annualReviewDueAt',
      'accessRevokedAt',
      'terminationDataReturnConfirmedAt',
      'dataProcessingAgreements',
      'dataSharingApprovals',
      'searchVector',
    ]) {
      expect(
        body.includes(column),
        `The vendor picker reads \`${column}\`. Decision 170 ruling 3 bounds a widened route to ` +
          'what the picker DISPLAYS, and this picker displays a name and a type.',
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

  it('has no pagination or take parameter that could walk the whole vendor register', () => {
    const src = read(DTO);
    for (const widener of [
      'page',
      'take',
      'limit',
      'offset',
      'cursor',
      'all',
      'vendorType',
      'riskTier',
    ]) {
      expect(
        new RegExp(`^\\s*${widener}[?!]?:`, 'm').test(src),
        `SearchVendorsDto gained a "${widener}" parameter. There is deliberately no second page and ` +
          'no filter beyond the term: pagination makes "walk the register twenty-five at a time" ' +
          'reachable, which is what the mandatory search term exists to prevent.',
      ).toBe(false);
    }
  });

  it('takes its floor from the shared constant rather than writing a number again', () => {
    /*
     * The client reads the same `PICKER_MIN_CHARS.vendor` through `ENTITY_SOURCES`. A floor written
     * out as a literal here would be a second home for one number, and the two would drift — after
     * which the field either sends a request it knows will 400 or withholds one the server would
     * have answered.
     */
    expect(read(DTO)).toContain('PICKER_MIN_CHARS.vendor');
  });

  it('matches on the NAME alone, which is a subset of what it displays', () => {
    /*
     * The type is shown to tell two vendors apart, not to be searched: `vendorType` is a stored
     * machine value (`it_cloud`, `marketing_call_centre`) that the SCREEN maps to a word, so
     * matching it would answer a term nobody typed in the language they typed it in. The claim
     * picker's own rule, one entity over: match on a subset of what you show, never on more.
     */
    const src = read(REPO);
    const start = src.indexOf('export function buildVendorSearchWhere');
    expect(start, 'buildVendorSearchWhere is gone').toBeGreaterThan(-1);
    const body = src.slice(start, src.indexOf('\n}', start));
    expect(body).toContain('name:');
    expect(
      body.includes('vendorType'),
      'The vendor search where-builder matches on `vendorType`. It is a STORED machine value, not ' +
        'the word the screen renders, so a term typed in either language would not match it — and ' +
        'a row returned for a reason its reader cannot see is what ruling 3 is about.',
    ).toBe(false);
  });

  it('is not vacuous — the files really do parse', () => {
    // Without this, a wrong path or a renamed symbol makes every matcher above operate on an empty
    // string, the lists have to be emptied to match, and the guard passes while asserting nothing.
    // The same non-vacuity floor the claim-search and employee-search guards carry.
    expect(read(SERVICE)).toContain('VendorPickerResult');
    expect(read(REPO)).toContain('searchForPicker');
    expect(read(REPO)).toContain('buildVendorSearchWhere');
    expect(read(DTO)).toContain('SearchVendorsDto');
  });
});
