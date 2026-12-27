import { describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { ScreeningService } from './screening.service';
import type { EncryptionService } from '../security/encryption.service';
import type { WatchlistPassportService } from './watchlist-passport.service';
import type { KycRecordRepository } from '../../repositories/kyc-record.repository';
import type { CustomerRepository } from '../../repositories/customer.repository';
import type { WatchlistEntryRepository } from '../../repositories/watchlist-entry.repository';
import type { ScreeningMatchRepository } from '../../repositories/screening-match.repository';
import type { SlaTimerService } from '../sla/sla-timer.service';
import type { ProviderScreeningService } from './provider-screening.service';
import type { AuditService } from '../audit/audit.service';

interface ScreeningResultInput {
  kycRecordId: string;
  screeningType: 'SANCTIONS' | 'PEP' | 'AML';
  result: 'CLEAR' | 'HIT' | 'PENDING_INVESTIGATION';
  listSource?: string;
  escalatedToComplianceAt?: Date;
  /** The attempt behind the result — which provider, and the five-value
   * outcome that PENDING_INVESTIGATION alone cannot express. */
  screeningRequestId?: string;
  provider?: string;
  attemptOutcome?: string;
  datasetVersion?: string;
}

function makeDeps() {
  const findById = vi.fn();
  const createScreeningResult = vi
    .fn()
    .mockImplementation((input: ScreeningResultInput) =>
      Promise.resolve({ id: `sr-${input.screeningType}`, ...input }),
    );
  const createRiskRatingReview = vi.fn().mockResolvedValue({ id: 'rev-1' });
  const upsertRiskRating = vi
    .fn()
    .mockImplementation((input: { kycRecordId: string; level: string }) =>
      Promise.resolve({ id: 'rr-1', ...input }),
    );
  const findRiskRatingByKycRecordId = vi.fn().mockResolvedValue(null);
  const update = vi.fn().mockResolvedValue({});
  const findLatestByCustomerId = vi
    .fn()
    .mockResolvedValue({ id: 'kyc-x', status: 'APPROVED' });
  const kycRecords = {
    findById,
    createScreeningResult,
    createRiskRatingReview,
    upsertRiskRating,
    findRiskRatingByKycRecordId,
    update,
    findLatestByCustomerId,
  } as unknown as KycRecordRepository;

  const findCustomerById = vi.fn();
  const findUbosByCustomerId = vi.fn().mockResolvedValue([]);
  const findInsuredPersons = vi.fn().mockResolvedValue([]);
  const findByDocumentKey = vi.fn().mockResolvedValue([]);
  const decrypt = vi.fn().mockResolvedValue('N1234567');
  const findActive = vi.fn().mockResolvedValue([]);
  const customers = {
    findById: findCustomerById,
    findUbosByCustomerId,
    findInsuredPersons,
    findActive,
  } as unknown as CustomerRepository;

  const findByNormalizedName = vi.fn().mockResolvedValue(null);
  // Process 49 fuzzy matching: screening now asks for CONTAINMENT candidates
  // (entry tokens ⊆ subject tokens), not one exact normalized-name row.
  const findMatchCandidates = vi
    .fn()
    .mockResolvedValue({ entries: [], truncated: false });
  // Default TRUE: the synced cache has data, so a CLEAR is a real CLEAR.
  const hasUsableEntries = vi.fn().mockResolvedValue(true);
  const watchlistEntries = {
    findByNormalizedName,
    findMatchCandidates,
    hasUsableEntries,
  } as unknown as WatchlistEntryRepository;

  const recordCandidate = vi
    .fn()
    .mockResolvedValue({ id: 'sm-1', created: true });
  const screeningMatches = {
    recordCandidate,
  } as unknown as ScreeningMatchRepository;

  // The provider seam. Default: a real check that found nothing — the CLEAR
  // path. Tests that need a candidate override `execute`.
  const execute = vi.fn().mockResolvedValue({
    requestId: 'req-1',
    correlationId: 'corr-1',
    outcome: 'NO_MATCH',
    provider: 'built_in',
    providerName: 'Built-in watchlist cache',
    datasetVersion: 'local-test',
    failureReason: null,
    candidates: [],
    idempotentResume: false,
  });
  const recordCasesOpened = vi.fn().mockResolvedValue(undefined);
  const providerScreening = {
    // Part B §13 — the review band a match is stamped with.
    reviewThreshold: () => 0.7,
    execute,
    recordCasesOpened,
  } as unknown as ProviderScreeningService;

  const startTimer = vi.fn().mockResolvedValue([]);
  const computeDueAt = vi
    .fn()
    .mockReturnValue(new Date('2026-09-14T00:00:00Z'));
  const sla = { startTimer, computeDueAt } as unknown as SlaTimerService;

  const record = vi.fn().mockResolvedValue(undefined);
  const audit = { record } as unknown as AuditService;

  return {
    service: new ScreeningService(
      kycRecords,
      customers,
      watchlistEntries,
      screeningMatches,
      sla,
      providerScreening,
      audit,
      { findByDocumentKey } as unknown as WatchlistPassportService,
      { decrypt } as unknown as EncryptionService,
    ),
    mocks: {
      findById,
      findMatchCandidates,
      hasUsableEntries,
      recordCandidate,
      startTimer,
      execute,
      recordCasesOpened,
      createScreeningResult,
      createRiskRatingReview,
      upsertRiskRating,
      findRiskRatingByKycRecordId,
      update,
      findLatestByCustomerId,
      findCustomerById,
      findUbosByCustomerId,
      findInsuredPersons,
      findByDocumentKey,
      decrypt,
      findActive,
      findByNormalizedName,
      record,
    },
  };
}

describe('ScreeningService', () => {
  describe('run', () => {
    it('throws NotFoundException for a missing KYCRecord', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue(null);

      await expect(service.run('kyc-1', 'compliance-1')).rejects.toThrow(
        NotFoundException,
      );
    });

    /*
     * MODULE 15 PART 0 ITEM 1. This test used to assert THREE rows — SANCTIONS, PEP, AML — for
     * one comparison against sanctions lists. Two of the three claimed a check that never ran.
     */
    it('writes ONE ScreeningResult — the sanctions check, and claims no other — and rates STANDARD when every name is clear', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({ id: 'kyc-1', customerId: 'cust-1' });
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        legalName: 'Perfectly Ordinary Trading Co.',
      });

      const outcome = await service.run('kyc-1', 'compliance-1');

      const calls = mocks.createScreeningResult.mock.calls as [
        ScreeningResultInput,
      ][];
      expect(calls).toHaveLength(1);
      expect(calls.map(([input]) => input.screeningType)).toEqual([
        'SANCTIONS',
      ]);
      for (const [input] of calls) {
        expect(input.result).toBe('CLEAR');
        expect(input.escalatedToComplianceAt).toBeUndefined();
      }
      expect(mocks.upsertRiskRating).toHaveBeenCalledWith(
        expect.objectContaining({ kycRecordId: 'kyc-1', level: 'STANDARD' }),
      );
      // isEdd was already false and stays false — no write, no audit churn.
      expect(mocks.update).not.toHaveBeenCalled();
      expect(outcome.riskLevel).toBe('STANDARD');
      expect(outcome.isEdd).toBe(false);
      expect(outcome.newHit).toBe(false);
    });

    it('flags a HIT and rates HIGH when the Customer legalName matches the sample watchlist', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({ id: 'kyc-1', customerId: 'cust-1' });
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        legalName: 'Sample Sanctioned Trading Co.',
      });

      const outcome = await service.run('kyc-1', 'compliance-1');

      const calls = mocks.createScreeningResult.mock.calls as [
        ScreeningResultInput,
      ][];
      for (const [input] of calls) {
        expect(input.result).toBe('HIT');
        expect(input.escalatedToComplianceAt).toBeInstanceOf(Date);
        expect(input.listSource).toMatch(/OFAC SDN List \(fixture\)/);
      }
      expect(mocks.upsertRiskRating).toHaveBeenCalledWith(
        expect.objectContaining({ kycRecordId: 'kyc-1', level: 'HIGH' }),
      );
      expect(mocks.update).toHaveBeenCalledWith('kyc-1', { isEdd: true });
      expect(outcome.riskLevel).toBe('HIGH');
      expect(outcome.isEdd).toBe(true);
      expect(outcome.newHit).toBe(true);
    });

    it('does not downgrade a prior HIGH rating (or clear isEdd) on a CLEAR re-scan, and audits nothing changed', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'kyc-1',
        customerId: 'cust-1',
        isEdd: true,
      });
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        legalName: 'Perfectly Ordinary Trading Co.',
      });
      mocks.findRiskRatingByKycRecordId.mockResolvedValue({
        id: 'rr-1',
        level: 'HIGH',
      });

      const outcome = await service.run('kyc-1', 'compliance-1');

      // HIGH retained, isEdd retained — a re-scan CLEAR never rolls back a
      // prior escalation. The existing RiskRating row is left untouched: no
      // upsert (which would bump ratedAt / rewrite reason with nothing in
      // the audit trail), no isEdd write.
      expect(mocks.upsertRiskRating).not.toHaveBeenCalled();
      expect(mocks.update).not.toHaveBeenCalled();
      expect(outcome.riskLevel).toBe('HIGH');
      expect(outcome.isEdd).toBe(true);
      expect(outcome.newHit).toBe(false);
      // Nothing changed -> no RiskRating audit row (only the 3
      // ScreeningResult CREATE rows).
      const ratingAudits = (
        mocks.record.mock.calls as [{ entityType: string }][]
      )
        .map(([c]) => c.entityType)
        .filter((t) => t === 'RiskRating');
      expect(ratingAudits).toHaveLength(0);
    });

    it('audits a RiskRating escalation (STANDARD -> HIGH) on a re-scan that newly HITs', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'kyc-1',
        customerId: 'cust-1',
        isEdd: false,
      });
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        legalName: 'Sample Sanctioned Trading Co.',
      });
      mocks.findRiskRatingByKycRecordId.mockResolvedValue({
        id: 'rr-1',
        level: 'STANDARD',
      });

      await service.run('kyc-1', 'compliance-1');

      const ratingUpdate = (
        mocks.record.mock.calls as [
          {
            action: string;
            entityType: string;
            beforeValue?: { level?: string };
            afterValue?: { level?: string };
          },
        ][]
      )
        .map(([c]) => c)
        .find((c) => c.entityType === 'RiskRating' && c.action === 'UPDATE');
      expect(ratingUpdate?.beforeValue?.level).toBe('STANDARD');
      expect(ratingUpdate?.afterValue?.level).toBe('HIGH');
    });

    it('flags a HIT when a UBO name matches, even if the Customer legalName is clear', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({ id: 'kyc-1', customerId: 'cust-1' });
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        legalName: 'Perfectly Ordinary Trading Co.',
      });
      mocks.findUbosByCustomerId.mockResolvedValue([
        { id: 'ubo-1', fullName: 'Zayd Al-Muraqib' },
      ]);

      const outcome = await service.run('kyc-1', 'compliance-1');

      expect(outcome.riskLevel).toBe('HIGH');
      expect(outcome.isEdd).toBe(true);
    });

    it('never logs the matched subject name itself, only the list source', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({ id: 'kyc-1', customerId: 'cust-1' });
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        legalName: 'Sample Sanctioned Trading Co.',
      });

      await service.run('kyc-1', 'compliance-1');

      const auditCalls = mocks.record.mock.calls as [
        { afterValue?: unknown },
      ][];
      for (const [input] of auditCalls) {
        expect(JSON.stringify(input.afterValue)).not.toContain(
          'Sample Sanctioned Trading Co.',
        );
      }
    });

    it('flags a HIT from the real synced watchlist even when the fixture is clear', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({ id: 'kyc-1', customerId: 'cust-1' });
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        legalName: 'Perfectly Ordinary Trading Co.',
      });
      mocks.findMatchCandidates.mockResolvedValue({
        truncated: false,
        entries: [
          {
            id: 'wl-1',
            source: 'OFAC_SDN',
            sourceRecordId: '2674',
            fullName: 'Perfectly Ordinary Trading Co.',
            listProgram: 'SDGT',
          },
        ],
      });

      const outcome = await service.run('kyc-1', 'compliance-1');

      const calls = mocks.createScreeningResult.mock.calls as [
        ScreeningResultInput,
      ][];
      for (const [input] of calls) {
        expect(input.result).toBe('HIT');
        expect(input.listSource).toBe('OFAC_SDN (SDGT)');
      }
      expect(outcome.riskLevel).toBe('HIGH');
      expect(outcome.isEdd).toBe(true);
    });

    it('a real hit with no listProgram falls back to the bare source name', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({ id: 'kyc-1', customerId: 'cust-1' });
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        legalName: 'Perfectly Ordinary Trading Co.',
      });
      mocks.findMatchCandidates.mockResolvedValue({
        truncated: false,
        entries: [
          {
            id: 'wl-2',
            source: 'UN_CONSOLIDATED',
            sourceRecordId: '6907993',
            fullName: 'Perfectly Ordinary Trading Co.',
            listProgram: null,
          },
        ],
      });

      const outcome = await service.run('kyc-1', 'compliance-1');

      const calls = mocks.createScreeningResult.mock.calls as [
        ScreeningResultInput,
      ][];
      expect(calls[0][0].listSource).toBe('UN_CONSOLIDATED');
      expect(outcome.newHit).toBe(true);
    });

    it('checks the real watchlist for every subject name, not just the customer', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({ id: 'kyc-1', customerId: 'cust-1' });
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        legalName: 'Perfectly Ordinary Trading Co.',
      });
      mocks.findUbosByCustomerId.mockResolvedValue([
        { id: 'ubo-1', fullName: 'Some Ordinary Person' },
      ]);

      await service.run('kyc-1', 'compliance-1');

      expect(mocks.findMatchCandidates).toHaveBeenCalledTimes(2);
    });

    // A @code-reviewer BLOCKER on the first pass: a name that normalizes to
    // "" (e.g. pure punctuation, or historically an all-non-Latin-script
    // name before normalizeWatchlistName went Unicode-aware) must never
    // become a live lookup key — a synced entry that also normalized to ""
    // would otherwise match EVERY such customer. Skipped outright, not just
    // relying on the repository's own belt-and-suspenders guard.
    it('never queries the real watchlist for a subject name that normalizes to ""', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({ id: 'kyc-1', customerId: 'cust-1' });
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        legalName: '...---...',
      });

      const outcome = await service.run('kyc-1', 'compliance-1');

      expect(mocks.findMatchCandidates).not.toHaveBeenCalled();
      expect(outcome.newHit).toBe(false);
    });
  });

  describe('runRecurringBatch (Process 49)', () => {
    it('re-screens every eligible customer even when one throws (per-customer isolation)', async () => {
      const { service, mocks } = makeDeps();
      mocks.findActive.mockResolvedValue([
        { id: 'cust-1' },
        { id: 'cust-2' },
        { id: 'cust-3' },
      ]);
      // The 2nd customer resolves to a KYC id whose screening throws.
      mocks.findLatestByCustomerId
        .mockResolvedValueOnce({ id: 'kyc-1', status: 'APPROVED' })
        .mockResolvedValueOnce({ id: 'kyc-boom', status: 'APPROVED' })
        .mockResolvedValueOnce({ id: 'kyc-3', status: 'APPROVED' });
      mocks.findById.mockImplementation((id: string) =>
        id === 'kyc-boom'
          ? Promise.reject(new Error('provider timeout'))
          : Promise.resolve({ id, customerId: 'cust-1' }),
      );
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        legalName: 'Perfectly Ordinary Trading Co.',
      });

      const result = await service.runRecurringBatch('system-1');

      expect(mocks.findLatestByCustomerId).toHaveBeenCalledTimes(3);
      expect(result.screened).toBe(2);
      expect(result.failed).toBe(1);
    });

    it('skips a customer whose latest KYC file is still mid-onboarding (SCREENING)', async () => {
      const { service, mocks } = makeDeps();
      mocks.findActive.mockResolvedValue([{ id: 'cust-1' }]);
      mocks.findLatestByCustomerId.mockResolvedValue({
        id: 'kyc-x',
        status: 'SCREENING',
      });

      const result = await service.runRecurringBatch('system-1');

      expect(result.screened).toBe(0);
      expect(result.failed).toBe(0);
      expect(mocks.findById).not.toHaveBeenCalled();
    });

    it('re-screens a customer whose latest KYC file is PERIODIC_REVIEW_DUE (re-KYC pending, still ACTIVE)', async () => {
      const { service, mocks } = makeDeps();
      mocks.findActive.mockResolvedValue([{ id: 'cust-1' }]);
      mocks.findLatestByCustomerId.mockResolvedValue({
        id: 'kyc-due',
        status: 'PERIODIC_REVIEW_DUE',
      });
      mocks.findById.mockResolvedValue({ id: 'kyc-due', customerId: 'cust-1' });
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        legalName: 'Perfectly Ordinary Trading Co.',
      });

      const result = await service.runRecurringBatch('system-1');

      expect(result.screened).toBe(1);
      expect(mocks.findById).toHaveBeenCalledWith('kyc-due');
    });

    it('propagates a batch-level failure (loading active customers) to the caller', async () => {
      const { service, mocks } = makeDeps();
      mocks.findActive.mockRejectedValue(new Error('db down'));

      await expect(service.runRecurringBatch('system-1')).rejects.toThrow(
        'db down',
      );
    });
  });
});

describe('ScreeningService — only NO_MATCH may become CLEAR', () => {
  // The five-value attempt outcome collapses onto the three-value
  // ScreeningOutcome. Exactly one of the five may be presented as clear; the
  // rest escalate. "Can I screen at all?" is now the PROVIDER's judgement
  // (an empty cache, a stale dataset, a missing credential), which is why
  // these drive the provider rather than a repository flag.

  async function runWith(outcome: string, candidates: unknown[] = []) {
    const { service, mocks } = makeDeps();
    mocks.findById.mockResolvedValue({ id: 'kyc-1', customerId: 'cust-1' });
    mocks.findCustomerById.mockResolvedValue({
      id: 'cust-1',
      legalName: 'Perfectly Ordinary Trading Co.',
      customerType: 'CORPORATE',
    });
    mocks.execute.mockResolvedValue({
      requestId: 'req-1',
      correlationId: 'corr-1',
      outcome,
      provider: 'built_in',
      providerName: 'Built-in watchlist cache',
      datasetVersion: null,
      failureReason: outcome === 'NO_MATCH' ? null : 'reason withheld',
      candidates,
      idempotentResume: false,
    });
    vi.stubEnv('NODE_ENV', 'production');
    await service.run('kyc-1', 'compliance-1');
    vi.unstubAllEnvs();
    return mocks.createScreeningResult.mock.calls as [ScreeningResultInput][];
  }

  it.each(['UNABLE_TO_SCREEN', 'SCREENING_FAILED', 'NOT_CONFIGURED'])(
    '%s becomes PENDING_INVESTIGATION and escalates — never CLEAR',
    async (outcome) => {
      const calls = await runWith(outcome);
      expect(calls.length).toBeGreaterThan(0);
      for (const [input] of calls) {
        expect(input.result).toBe('PENDING_INVESTIGATION');
        // Somebody has to notice the customer was never actually cleared.
        expect(input.escalatedToComplianceAt).toBeInstanceOf(Date);
      }
    },
  );

  it('NO_MATCH becomes CLEAR — the one outcome that may', async () => {
    const calls = await runWith('NO_MATCH');
    for (const [input] of calls) {
      expect(input.result).toBe('CLEAR');
      expect(input.escalatedToComplianceAt).toBeUndefined();
    }
  });

  it('records the attempt outcome alongside the result, so the reason survives', async () => {
    // PENDING_INVESTIGATION alone cannot say WHY. The attempt outcome is what
    // keeps "the provider timed out" distinct from "the dataset is empty".
    const calls = await runWith('SCREENING_FAILED');
    for (const [input] of calls) {
      expect(input.attemptOutcome).toBe('SCREENING_FAILED');
      expect(input.screeningRequestId).toBe('req-1');
      expect(input.provider).toBe('built_in');
    }
  });

  it('a provider candidate produces a HIT', async () => {
    const calls = await runWith('POTENTIAL_MATCH', [
      {
        providerEntityId: 'OFAC_SDN:1',
        entityName: 'AHMAD AL HASHIMI',
        entityType: 'individual',
        listType: 'SANCTIONS',
        score: 0.95,
        matchedAttributes: ['name'],
        sourceList: 'OFAC_SDN (SDGT)',
        band: 'high',
        subject: {
          subjectRef: 'customer:cust-1',
          fullName: 'X',
          entityType: 'individual',
        },
      },
    ]);
    for (const [input] of calls) {
      expect(input.result).toBe('HIT');
      expect(input.listSource).toBe('OFAC_SDN (SDGT)');
    }
  });
});
