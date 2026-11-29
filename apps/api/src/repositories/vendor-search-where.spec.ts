import { describe, expect, it } from 'vitest';
import { buildVendorSearchWhere } from './vendor.repository';

/**
 * THE VENDOR PICKER'S `where`, PROVED LOCALLY — message 60 §2.
 *
 * Inlined inside `searchForPicker`'s `findMany`, this clause would be reachable only through a real
 * Prisma client, which means only through an api e2e — and an api e2e does not run on the authoring
 * machine (recorded: the db-test credentials fail here). Extracted, it is provable here. The same
 * move `buildClaimSearchWhere` and `buildInvoiceListWhere` made, for the same reason, and message
 * 57 §29's lesson pointed the useful way round: when a change makes something locally provable that
 * was not, prove it locally.
 */
describe('buildVendorSearchWhere', () => {
  it('matches the term against the name, case-insensitively', () => {
    expect(buildVendorSearchWhere({ term: 'aramex' })).toEqual({
      name: { contains: 'aramex', mode: 'insensitive' },
    });
  });

  it('passes an Arabic term through unchanged', () => {
    // `contains` is a substring match, so it works on Arabic text directly. ⚠️ What it does NOT do
    // is the cross-script transliteration `VendorRepository.searchIds` performs for the `/vendors`
    // list — so "Ahmad" will not find «أحمد» here, which is exactly why the picker's placeholder
    // drops that half of `venSearchPlaceholder`'s promise. Reported, not hidden.
    expect(buildVendorSearchWhere({ term: 'أرامكس' })).toEqual({
      name: { contains: 'أرامكس', mode: 'insensitive' },
    });
  });

  it('⛔ writes NO status, type or risk-tier clause, so nothing silently narrows the register', () => {
    /*
     * The opposite direction from the narrowness guard, and it is worth having separately: that one
     * stops the SELECT growing, and this one stops the WHERE growing. A `riskTier` clause here would
     * hide a counterparty from a picker for a reason its reader cannot see — a data share requested
     * against the wrong processor because the right one was filtered out of the list.
     */
    const where = buildVendorSearchWhere({ term: 'ab' });
    expect(Object.keys(where)).toEqual(['name']);
  });

  it('⛔ writes NO owner clause, because a Vendor has no owner to scope to', () => {
    /*
     * `Vendor` carries `organizationId` and NO `ownerUserId` — a vendor is a counterparty of the
     * OFFICE, not of an employee. So unlike the claim, customer and policy pickers there is no
     * second predicate here that could admit a caller at the gate and then hand them an empty list
     * («مش انه يكون اله بس صلاحية و بعدها تطلعله فاضية»). Tenant isolation is
     * `tenantScopeExtension`'s.
     *
     * Pinned so that adding one becomes a deliberate act with a test to change, rather than a line
     * somebody copies across from the claim builder because the two look alike.
     */
    const where = buildVendorSearchWhere({ term: 'ab' }) as Record<
      string,
      unknown
    >;
    expect(where.ownerUserId).toBeUndefined();
    expect(where.organization).toBeUndefined();
    expect(where.organizationId).toBeUndefined();
  });

  it('does not interpret the term — a value with SQL or wildcard characters stays literal', () => {
    // Prisma parameterises `contains`, so these are matched as text. Asserted rather than assumed,
    // because the one thing a search builder must never do is build a pattern out of user input.
    for (const term of [
      "O'Brien & Co",
      '100% Logistics',
      'a_b',
      "x'; DROP TABLE",
    ]) {
      expect(buildVendorSearchWhere({ term })).toEqual({
        name: { contains: term, mode: 'insensitive' },
      });
    }
  });
});
