import { describe, expect, it } from 'vitest';
import {
  buildClaimSearchWhere,
  type ClaimSearchFilter,
} from './claim.repository';

/*
 * THE DISPUTED-CLAIM PICKER's `where`, PROVEN LOCALLY — decision 170.
 *
 * ## Why this file exists at all
 *
 * These clauses used to be unwritable without being unprovable. Inlined inside `searchForPicker`'s
 * `findMany` they would be reachable only through a real Prisma client — so only through an api e2e,
 * and an api e2e does not run on the authoring machine (recorded: the db-test credentials fail here).
 * Extracting the builder is what makes every branch and every COMPOSITION provable on this machine,
 * which is message 57 §29's lesson used deliberately rather than discovered.
 *
 * ## What it is defending
 *
 * Two roles reach `GET /claims/search` on `complaint.log` and hold NEITHER claim read code
 * (COMPLIANCE_OFFICER, FINANCE_COLLECTIONS_OFFICER — measured off the seeded grid in
 * `claim-search-roles.spec.ts`). For them this is the only claim-shaped read they have, so what this
 * `where` admits is the whole of the disclosure decision, and the hazard below is not theoretical.
 */

const base: ClaimSearchFilter = { term: 'acme', ownerUserId: undefined };

describe('buildClaimSearchWhere — decision 170 ruling 3', () => {
  it('always excludes a claim withdrawn as raised in error', () => {
    /*
     * The claims QUEUE shows discarded claims, because its job is to show the office its own record.
     * A CHOOSER offers a record to act ON, and a complaint must not be filed against a claim the
     * office has already said should never have existed.
     */
    expect(buildClaimSearchWhere(base).discardedAt).toBeNull();
    expect(
      buildClaimSearchWhere({ ...base, ownerUserId: 'u-1' }).discardedAt,
      'the live-rows-only clause must survive the owner filter being applied',
    ).toBeNull();
  });

  /*
   * DECISION 229, PICTURE 2 — the picker DISPLAYS the company's reference now: a claim with no
   * number of its own is named by it (`claimNumberOrReference`, one name on every screen). The
   * rule this file holds is unchanged — match only what is displayed — and what is displayed
   * grew by that one field, so the match did too.
   */
  it('matches the number the claim goes by — its own or the company’s reference — and the customer name, which is what it displays', () => {
    expect(buildClaimSearchWhere(base).OR).toEqual([
      { claimNumber: { contains: 'acme', mode: 'insensitive' } },
      { insurerClaimReference: { contains: 'acme', mode: 'insensitive' } },
      { customer: { legalName: { contains: 'acme', mode: 'insensitive' } } },
    ]);
  });

  it('matches NOTHING the picker does not display', () => {
    /*
     * The claims queue additionally matches `insurerClaimReference`, the policy number and the
     * insurance line — right there, because those columns are on that screen. Here a match on any of
     * them would return a row for a reason its reader cannot see, on a route two roles reach with no
     * claim read code at all.
     *
     * Asserted over the SERIALISED where rather than clause by clause, so a column added anywhere in
     * the tree is caught rather than only one added to `OR`.
     */
    const serialised = JSON.stringify(buildClaimSearchWhere(base));
    for (const field of [
      'policyNumber',
      'insuranceLine',
      'causeOfLoss',
      'lossLocation',
      'estimatedLoss',
      'status',
      'adjuster',
      'thirdParty',
    ]) {
      expect(
        serialised,
        `buildClaimSearchWhere matches on "${field}", which the picker does not display. ` +
          'Decision 170 ruling 3 bounds a widened route to what the picker shows — and this one ' +
          'shows the claim number and the customer name. Either display the field or do not match ' +
          'on it.',
      ).not.toContain(field);
    }
  });

  it('writes NO customer clause at top level when the caller reaches the whole book', () => {
    expect(buildClaimSearchWhere(base).customer).toBeUndefined();
  });

  it('pins the caller to claims on customers they own when they do not', () => {
    expect(
      buildClaimSearchWhere({ ...base, ownerUserId: 'u-7' }).customer,
    ).toEqual({
      ownerUserId: 'u-7',
    });
  });

  /*
   * 🔴 THE HAZARD, AND IT IS THE SAME ONE `buildInvoiceListWhere` CARRIES (message 57 §30).
   *
   * The OWNER filter and the SEARCH both want to write a `customer` key. The owner's is top-level and
   * the name match lives inside `OR` — so an edit that "simplified" the name match by hoisting it out
   * of `OR` would SILENTLY OVERWRITE the owner filter and widen the read to every customer in the
   * office. The two assertions below are the pair: the owner clause survives a name search, and the
   * name match stays inside `OR`.
   */
  it('keeps the owner filter AND the name search when both apply — neither overwrites the other', () => {
    const where = buildClaimSearchWhere({ term: 'acme', ownerUserId: 'u-7' });

    expect(
      where.customer,
      'The customer-name match was hoisted out of OR and has overwritten the owner filter. Every ' +
        'claim in the office is now readable through this picker by anyone who can reach it.',
    ).toEqual({ ownerUserId: 'u-7' });

    expect(where.OR).toEqual([
      { claimNumber: { contains: 'acme', mode: 'insensitive' } },
      { insurerClaimReference: { contains: 'acme', mode: 'insensitive' } },
      { customer: { legalName: { contains: 'acme', mode: 'insensitive' } } },
    ]);
  });

  it('is not vacuous — the term really reaches the clause it is supposed to', () => {
    // Without this, a builder that ignored `term` entirely would satisfy the shape assertions above
    // by returning the same tree for every input.
    expect(
      JSON.stringify(buildClaimSearchWhere({ ...base, term: 'zzz-unique' })),
    ).toContain('zzz-unique');
    expect(JSON.stringify(buildClaimSearchWhere(base))).not.toContain(
      'zzz-unique',
    );
  });
});
