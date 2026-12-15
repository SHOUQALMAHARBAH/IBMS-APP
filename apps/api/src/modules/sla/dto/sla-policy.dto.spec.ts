/*
 * ⚠️ FIRST, AND ON ITS OWN LINE. `class-transformer` reads the DTO's design-time types through
 * `Reflect.getMetadata`, which does not exist until this polyfill has run — without it the file
 * dies at COLLECTION with «Reflect.getMetadata is not a function» and no test runs at all, which
 * reads like a broken suite rather than a missing import. `legacy-import.validation.spec.ts` is
 * the precedent; the Nest runtime loads it in `main.ts`.
 */
import 'reflect-metadata';

import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';

import { DOMAIN_REFUSAL_CODES } from '../../../common/domain-refusal-codes';
import {
  CreateSlaPolicyDto,
  SLA_CALENDAR_OWNERS,
  UpdateSlaPolicyDto,
} from './sla-policy.dto';

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * ROW 12 — A DEADLINE THAT DOES NOT SAY WHOSE DAYS IT COUNTS ON DOES NOT SAVE
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 *
 * Owner decision 200. Her ruling 4 is that each deadline is counted on SOMEBODY'S days — the
 * office's, the counterparty's, or nobody's (plain calendar days) — and the thing that made the
 * old system wrong was not a bad answer but an unasked question: twelve call sites computed on a
 * hard-coded Friday+Saturday because nothing ever required them to choose.
 *
 * ⟶ So the column has NO DEFAULT in the schema and NO `@IsOptional()` in the DTO. A default would
 * answer the question on the office's behalf, which is the state being fixed; and
 * `docs/module-2-old-assumption.md` records that the existing rows were back-filled explicitly
 * (17 OFFICE, 3 CALENDAR_DAYS) rather than by a column default, for the same reason.
 *
 * ⚠️ AND IT RUNS class-validator ITSELF rather than asserting the decorator is present — the house
 * pattern from `validation-failures.spec.ts`: *«a hand-built `ValidationError` proves what I think
 * the library does»*. A missing field here is refused by the real validator or it is not refused.
 */
describe('SLA policy — whose days does this deadline count on (decision 200)', () => {
  function failuresFor(payload: Record<string, unknown>) {
    const dto = plainToInstance(CreateSlaPolicyDto, payload);
    return validateSync(dto, { whitelist: true }).flatMap((error) =>
      Object.values(error.constraints ?? {}).map((message) => ({
        property: error.property,
        message,
      })),
    );
  }

  /** Everything a policy needs EXCEPT the one field under test. */
  const COMPLETE: Record<string, unknown> = {
    workflowName: 'dsr_access_deletion',
    durationValue: 15,
    durationUnit: 'BUSINESS_DAYS',
    calendarOwner: 'OFFICE',
    source: 'INTERNAL_STANDARD',
  };

  it('🔴 REFUSES a deadline with no calendar owner, by a NAMED code', () => {
    const withoutOwner = { ...COMPLETE };
    delete withoutOwner.calendarOwner;
    const failures = failuresFor(withoutOwner);

    const owner = failures.filter((f) => f.property === 'calendarOwner');
    expect(owner).toHaveLength(1);
    /*
     * ⛔ THE CODE, NOT class-validator's SENTENCE. «calendarOwner must be one of the following
     * values: OFFICE, COUNTERPARTY, CALENDAR_DAYS» is accurate and useless to a compliance officer
     * reading an Arabic screen — decision 172 #3's whole subject. The web resolves this code to
     * «اختر أيّام مَن تُعَدُّ عليها هذه المهلة…» through `domain-refusal.ts`.
     */
    expect(owner[0]?.message).toBe('CALENDAR_OWNER_REQUIRED');
  });

  it('and that code is DECLARED, so the web can word it', () => {
    // A refusal whose code is not in the census renders as the generic «حدث خطأ ما», which is the
    // defect the census exists to remove. This is the half a spec about the DTO alone would miss.
    expect(DOMAIN_REFUSAL_CODES).toContain('CALENDAR_OWNER_REQUIRED');
  });

  it('accepts each of the three owners and nothing else', () => {
    for (const owner of SLA_CALENDAR_OWNERS) {
      const failures = failuresFor({ ...COMPLETE, calendarOwner: owner });
      expect(
        failures.filter((f) => f.property === 'calendarOwner'),
      ).toHaveLength(0);
    }
    // ⚠️ NON-VACUITY: without this, a validator that accepted anything would pass the loop above.
    const nonsense = failuresFor({ ...COMPLETE, calendarOwner: 'MONDAYS' });
    expect(nonsense.filter((f) => f.property === 'calendarOwner')).toHaveLength(
      1,
    );
  });

  it('and the three are exactly OFFICE, COUNTERPARTY and CALENDAR_DAYS', () => {
    /*
     * Pinned as a SET. A fourth owner is a decision about whose rest days a deadline may follow,
     * and decision 200 names three — ⛔ an insurer's branch, a customer, or a regulator's own
     * calendar are each a ruling nobody has made.
     */
    expect([...SLA_CALENDAR_OWNERS].sort()).toEqual([
      'CALENDAR_DAYS',
      'COUNTERPARTY',
      'OFFICE',
    ]);
  });

  /*
   * ⚠️ AND AN UPDATE MAY OMIT IT, WHICH IS NOT A LOOSENING.
   *
   * `UpdateSlaPolicyDto` is a partial: every field on it is optional, because an update that had
   * to restate the duration in order to change the description would make a narrow edit into a
   * re-declaration. What it may NOT do is set it to nothing — an update carrying
   * `calendarOwner: null` is refused on the same code.
   */
  it('lets an UPDATE leave the owner alone, and still refuses a blank one', () => {
    const untouched = validateSync(
      plainToInstance(UpdateSlaPolicyDto, { description: 'a word' }),
      { whitelist: true },
    );
    expect(
      untouched.filter((e) => e.property === 'calendarOwner'),
    ).toHaveLength(0);

    const blanked = validateSync(
      plainToInstance(UpdateSlaPolicyDto, { calendarOwner: null }),
      { whitelist: true },
    );
    expect(blanked.filter((e) => e.property === 'calendarOwner')).toHaveLength(
      1,
    );
  });
});
