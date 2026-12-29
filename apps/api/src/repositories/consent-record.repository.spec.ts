import { describe, expect, it, vi } from 'vitest';
import { ConsentRecordRepository } from './consent-record.repository';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * 🔴 WHY THIS FILE EXISTS: THE REPOSITORY DECLARED THREE REQUIRED FIELDS AND WROTE NONE OF THEM.
 *
 * Owner decision 189 ruling 1 lists five facts a consent records, and §3 added three columns for
 * the ones that were missing — `consentTextVersionId`, `channel`, `capturedByUserId`.
 * `ConsentRecordRepository.create`'s input type required all three, with a paragraph arguing for
 * why they are required in the input while NULLABLE on the column. And its `data` object named
 * none of them, so every new consent stored all three as NULL: the exact facts the build exists to
 * capture, absent, on a row indistinguishable from the 82 that predate it.
 *
 * ⚠️ AND NOT ONE LOCAL CHECK COULD SEE IT.
 *
 *   * `tsc` is silent — an input property nothing reads is not an error;
 *   * `consent.service.spec.ts` MOCKS this repository, so it asserts what the SERVICE passed,
 *     which was correct throughout;
 *   * Prisma accepts a `data` object that omits nullable columns without complaint;
 *   * and the e2e that caught it cannot run on the authoring machine.
 *
 * ⛔ THE SAME DEFECT CLASS AS `endorsement.repository.ts`'s `toColumns`, which had never written
 * `issuedUnderStudyLicenseId` — found earlier in this same batch. TWICE in one batch is what makes
 * this a pattern rather than a slip, and the pattern has one shape: a required input field and a
 * hand-written `data` object that must list it again.
 *
 * ⟶ SO THIS ASSERTS THE `data` OBJECT ITSELF, which is the only layer where the two can disagree.
 * It is deliberately NOT a source-reading test: a test that greps for the field name would pass on
 * `consentTextVersionId: undefined`.
 */

const CHANNEL = 'PHONE' as never;

function repositoryWithSpy() {
  const create = vi.fn<
    (args: { data: Record<string, unknown> }) => Promise<unknown>
  >(() => Promise.resolve({ id: 'consent-1' }));
  const prisma = {
    client: { consentRecord: { create } },
  } as unknown as PrismaService;
  return { repo: new ConsentRecordRepository(prisma), create };
}

/** Every field of `create`'s input, with a value distinguishable per key. */
const INPUT = {
  customerId: 'cust-1',
  insuredPersonId: null,
  leadId: null,
  // Module 6 item 1 (owner decision 218 ruling 1): the company the disclosure consent names.
  insurerId: 'insurer-1',
  purpose: 'KYC_AML',
  isMarketing: false,
  granted: true,
  consentTextVersion: 'v7',
  consentTextVersionId: 'ctv-7',
  channel: CHANNEL,
  capturedByUserId: 'user-7',
  grantedAt: new Date('2026-12-03T09:00:00.000Z'),
  statedPurpose: null,
  validUntil: null,
};

describe('ConsentRecordRepository.create — the data object carries every declared field', () => {
  it('🔴 writes owner decision 189 ruling 1s three new facts', async () => {
    const { repo, create } = repositoryWithSpy();
    await repo.create(INPUT);

    const data = create.mock.calls[0]?.[0].data;
    expect(data).toBeDefined();
    /*
     * THE THREE THAT WERE DROPPED, each named individually rather than as part of a whole-object
     * match: a `toMatchObject` over eleven keys fails as one assertion and does not say which key
     * is missing, and this file exists because of a missing key.
     */
    expect(data?.consentTextVersionId).toBe('ctv-7');
    expect(data?.channel).toBe('PHONE');
    expect(data?.capturedByUserId).toBe('user-7');
  });

  it('⛔ and EVERY other field too, so a future addition cannot be dropped the same way', async () => {
    const { repo, create } = repositoryWithSpy();
    await repo.create(INPUT);
    const data = create.mock.calls[0]?.[0].data;

    /*
     * ⚠️ DERIVED FROM `INPUT` RATHER THAN LISTED AGAIN. A hand-written expectation list is a THIRD
     * place the field set lives, and it would go stale exactly as the `data` object did — the
     * defect this file is about, one layer out. Driving the loop from the input object means a new
     * required field that the `data` block forgets fails here the moment somebody adds it to
     * `INPUT`, and ⛔ a field added to the input type and NOT to `INPUT` is caught by `tsc`,
     * because `create` takes the whole shape.
     */
    for (const [key, value] of Object.entries(INPUT)) {
      expect(data, `data is missing "${key}"`).toHaveProperty(key);
      expect(data?.[key], `data.${key} does not carry the input value`).toEqual(
        value,
      );
    }

    // Non-vacuity: the loop really did compare something, and over every key.
    expect(Object.keys(INPUT).length).toBe(14);
  });

  it('⛔ and it does not invent a field the input never carried', async () => {
    const { repo, create } = repositoryWithSpy();
    await repo.create(INPUT);
    const data = create.mock.calls[0]?.[0].data ?? {};

    /*
     * The other direction, which matters for a tenant-scoped model: `organizationId` is supplied by
     * `tenantScopeExtension` from the session, never by a caller, so a repository writing one here
     * would be a second home for the office a row belongs to.
     */
    expect(Object.keys(data)).not.toContain('organizationId');
    expect(Object.keys(data).sort()).toEqual(Object.keys(INPUT).sort());
  });
});
