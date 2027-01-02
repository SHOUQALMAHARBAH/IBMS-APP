import { describe, expect, it, vi } from 'vitest';
import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConsentService } from './consent.service';
import type { ConsentRecordRepository } from '../../repositories/consent-record.repository';
import type { SlaTimerService } from '../sla/sla-timer.service';
import type { AuditService } from '../audit/audit.service';
import type { ConsentTextRepository } from '../../repositories/consent-text.repository';
import type { PaperService } from '../paper/paper.service';

/** Owner decision 242/4 — the papers store is read only when a signed paper is OPENED; no test here opens one. */
const NO_PAPERS = {} as unknown as PaperService;

const consentRow = (over: Record<string, unknown> = {}) => ({
  id: 'consent-1',
  customerId: 'cust-1',
  insuredPersonId: null,
  leadId: null,
  purpose: 'MARKETING',
  isMarketing: true,
  granted: true,
  /*
   * ⚠️ THIS IS A ROW FIXTURE, NOT A DTO — so `consentTextVersion` STAYS: the column is untouched by
   * owner decision 189 (narrowing it is not additive, and 82 rows carry it). What changed is where
   * its value comes from on a NEW capture, which the assertions below check.
   *
   * ⚠️ AND IT WAS CLOBBERED ONCE BY A REGEX OF MINE that converted «every `consentTextVersion:`
   * line» into a channel — including the one line I had deliberately just kept. A sweep run
   * immediately after deciding to keep one case is a sweep that undoes the decision.
   */
  consentTextVersion: 'v3',
  consentTextVersionId: 'ctv-1',
  channel: 'IN_PERSON',
  capturedByUserId: 'u-sales',
  grantedAt: new Date('2026-09-04T09:00:00.000Z'),
  withdrawnAt: null,
  createdAt: new Date('2026-09-04T09:00:00.000Z'),
  ...over,
});

function makeService(
  over: {
    repo?: Record<string, unknown>;
    /**
     * 🔴 OWNER DECISION 189 — the office's published consent text, or `null` for an office that has
     * published none. Defaults to a version in force, because almost every test here is about what
     * a capture RECORDS and a refusal would fail them all for the wrong reason.
     */
    inForce?: unknown;
  } = {},
) {
  const repo = {
    customerExists: vi.fn().mockResolvedValue(true),
    insuredPersonExists: vi.fn().mockResolvedValue(true),
    leadExists: vi.fn().mockResolvedValue(true),
    // Module 11: his file is not blocked, so a consent may be recorded on it.
    blockedCustomerNumber: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockResolvedValue(consentRow()),
    findById: vi.fn().mockResolvedValue(consentRow()),
    findMany: vi.fn().mockResolvedValue([]),
    recordWithdrawal: vi.fn().mockResolvedValue({ count: 1 }),
    ...over.repo,
  };
  const slaTimer = {
    computeDueAt: vi.fn().mockReturnValue(new Date('2026-09-08T00:00:00.000Z')),
    startTimer: vi
      .fn()
      .mockResolvedValue([
        { id: 'sla-1', dueAt: new Date('2026-09-08T00:00:00.000Z') },
      ]),
    resolve: vi.fn().mockResolvedValue({ count: 1 }),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  /*
   * 🔴 OWNER DECISION 189 — THE OFFICE'S PUBLISHED CONSENT TEXT, which every capture now resolves.
   *
   * ⚠️ A DOUBLE THAT RETURNS A VERSION BY DEFAULT, because almost every test here is about what a
   * capture RECORDS and a refusal would make all of them fail for the wrong reason. The test about
   * the refusal passes `null` explicitly.
   */
  const consentTexts = {
    findInForce: vi.fn().mockResolvedValue(
      over.inForce === undefined
        ? {
            id: 'ctv-1',
            versionNumber: 3,
            purposeAr: 'الغرض',
            purposeEn: null,
            dataCategoriesAr: 'الفئات',
            dataCategoriesEn: null,
            sharingPartiesAr: 'الجهات',
            sharingPartiesEn: null,
            publishedAt: new Date('2026-12-01T00:00:00.000Z'),
            publishedByUserId: 'u-dpo',
            publishedByNameShown: 'DPO',
            organizationId: 'org-1',
          }
        : over.inForce,
    ),
  };
  const service = new ConsentService(
    repo as unknown as ConsentRecordRepository,
    slaTimer as unknown as SlaTimerService,
    audit as unknown as AuditService,
    consentTexts as unknown as ConsentTextRepository,
    NO_PAPERS,
  );
  return { service, repo, slaTimer, audit, consentTexts };
}

describe('ConsentService.create (M03)', () => {
  it('captures a grant, deriving isMarketing from purpose and stamping grantedAt', async () => {
    const { service, repo, audit } = makeService();
    const v = await service.create(
      {
        customerId: 'cust-1',
        purpose: 'MARKETING',
        granted: true,
        channel: 'IN_PERSON',
      },
      'u-sales',
    );
    expect(v.isActive).toBe(true);
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        customerId: 'cust-1',
        insuredPersonId: null,
        purpose: 'MARKETING',
        isMarketing: true,
        granted: true,
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'CREATE',
        entityType: 'ConsentRecord',
      }),
    );
  });

  it('captures an explicit decline with no grantedAt and isMarketing false for a non-marketing purpose', async () => {
    const { service, repo } = makeService({
      repo: {
        create: vi.fn().mockResolvedValue(
          consentRow({
            purpose: 'KYC_AML',
            isMarketing: false,
            granted: false,
            grantedAt: null,
          }),
        ),
      },
    });
    const v = await service.create(
      {
        customerId: 'cust-1',
        purpose: 'KYC_AML',
        granted: false,
        channel: 'IN_PERSON',
      },
      'u-sales',
    );
    expect(v.granted).toBe(false);
    expect(v.grantedAt).toBeNull();
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        isMarketing: false,
        granted: false,
        grantedAt: null,
      }),
    );
  });

  it('422s when both customerId and insuredPersonId are given', async () => {
    const { service, repo } = makeService();
    await expect(
      service.create(
        {
          customerId: 'cust-1',
          insuredPersonId: 'ip-1',
          purpose: 'MARKETING',
          granted: true,
          channel: 'IN_PERSON',
        },
        'u-sales',
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('422s when neither customerId nor insuredPersonId is given', async () => {
    const { service, repo } = makeService();
    await expect(
      service.create(
        {
          purpose: 'MARKETING',
          granted: true,
          channel: 'IN_PERSON',
        },
        'u-sales',
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('404s an unknown customer', async () => {
    const { service } = makeService({
      repo: { customerExists: vi.fn().mockResolvedValue(false) },
    });
    await expect(
      service.create(
        {
          customerId: 'nope',
          purpose: 'MARKETING',
          granted: true,
          channel: 'IN_PERSON',
        },
        'u-sales',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('404s an unknown insured person', async () => {
    const { service } = makeService({
      repo: { insuredPersonExists: vi.fn().mockResolvedValue(false) },
    });
    await expect(
      service.create(
        {
          insuredPersonId: 'nope',
          purpose: 'MARKETING',
          granted: true,
          channel: 'IN_PERSON',
        },
        'u-sales',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('captures a lead-capture consent decision (Part D §5.1 touchpoint #1 — the one owner kind that pre-dates a Customer)', async () => {
    const { service, repo } = makeService({
      repo: {
        create: vi
          .fn()
          .mockResolvedValue(
            consentRow({ customerId: null, leadId: 'lead-1' }),
          ),
      },
    });
    const v = await service.create(
      {
        leadId: 'lead-1',
        purpose: 'MARKETING',
        granted: true,
        channel: 'IN_PERSON',
      },
      'u-sales',
    );
    expect(v.leadId).toBe('lead-1');
    expect(repo.leadExists).toHaveBeenCalledWith('lead-1');
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        customerId: null,
        insuredPersonId: null,
        leadId: 'lead-1',
      }),
    );
  });

  it('404s an unknown lead', async () => {
    const { service } = makeService({
      repo: { leadExists: vi.fn().mockResolvedValue(false) },
    });
    await expect(
      service.create(
        {
          leadId: 'nope',
          purpose: 'MARKETING',
          granted: true,
          channel: 'IN_PERSON',
        },
        'u-sales',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('422s when both customerId and leadId are given', async () => {
    const { service, repo } = makeService();
    await expect(
      service.create(
        {
          customerId: 'cust-1',
          leadId: 'lead-1',
          purpose: 'MARKETING',
          granted: true,
          channel: 'IN_PERSON',
        },
        'u-sales',
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(repo.create).not.toHaveBeenCalled();
  });
});

describe('ConsentService.requestWithdrawal', () => {
  it('starts the SLA timer and does not mutate the record', async () => {
    const { service, repo, slaTimer } = makeService();
    const res = await service.requestWithdrawal('consent-1', 'u-dpo');
    expect(slaTimer.startTimer).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: 'ConsentRecord',
        entityId: 'consent-1',
        workflowName: 'consent_withdrawal',
      }),
    );
    expect(res.dueAt).toBe('2026-09-08T00:00:00.000Z');
    expect(repo.recordWithdrawal).not.toHaveBeenCalled();
  });

  it('422s a record that was never granted', async () => {
    const { service } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(consentRow({ granted: false, grantedAt: null })),
      },
    });
    await expect(
      service.requestWithdrawal('consent-1', 'u-dpo'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('422s an already-withdrawn record', async () => {
    const { service } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(
            consentRow({ withdrawnAt: new Date('2026-09-05T00:00:00.000Z') }),
          ),
      },
    });
    await expect(
      service.requestWithdrawal('consent-1', 'u-dpo'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('does not throw when the SLA timer fails to start (best-effort)', async () => {
    const { service } = makeService({});
    const service2 = new ConsentService(
      {
        findById: vi.fn().mockResolvedValue(consentRow()),
      } as unknown as ConsentRecordRepository,
      {
        computeDueAt: vi.fn().mockReturnValue(new Date()),
        startTimer: vi.fn().mockRejectedValue(new Error('db down')),
      } as unknown as SlaTimerService,
      { record: vi.fn() } as unknown as AuditService,
      /*
       * Owner decision 189 — required by the constructor; this test is about the WITHDRAWAL path,
       * which never reads the consent text. ⛔ `null` deliberately rather than a version: if a
       * future change made withdrawal depend on the text, this test should fail rather than quietly
       * pass on a convenience.
       */
      {
        findInForce: vi.fn().mockResolvedValue(null),
      } as unknown as ConsentTextRepository,
      NO_PAPERS,
    );
    const res = await service2.requestWithdrawal('consent-1', 'u-dpo');
    expect(res.dueAt).toBeNull();
    expect(service).toBeDefined(); // keep the first fixture referenced
  });

  it('404s an unknown consent record', async () => {
    const { service } = makeService({
      repo: { findById: vi.fn().mockResolvedValue(null) },
    });
    await expect(
      service.requestWithdrawal('nope', 'u-dpo'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('ConsentService.confirmWithdrawal', () => {
  it('stamps withdrawnAt, resolves the SLA timer, and writes an UPDATE audit row', async () => {
    const { service, repo, slaTimer, audit } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(consentRow())
          .mockResolvedValueOnce(
            consentRow({ withdrawnAt: new Date('2026-09-06T00:00:00.000Z') }),
          ),
      },
    });
    const v = await service.confirmWithdrawal('consent-1', {}, 'u-dpo');
    expect(v.isActive).toBe(false);
    expect(repo.recordWithdrawal).toHaveBeenCalledWith('consent-1', {
      withdrawnAt: expect.any(Date) as Date,
      withdrawnByUserId: 'u-dpo',
      withdrawalReason: null,
    });
    expect(slaTimer.resolve).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: 'ConsentRecord',
        entityId: 'consent-1',
        workflowName: 'consent_withdrawal',
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'UPDATE',
        entityType: 'ConsentRecord',
      }),
    );
  });

  it('is idempotent on an already-withdrawn record (no second write)', async () => {
    const { service, repo } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(
            consentRow({ withdrawnAt: new Date('2026-09-05T00:00:00.000Z') }),
          ),
      },
    });
    const v = await service.confirmWithdrawal('consent-1', {}, 'u-dpo');
    expect(v.isActive).toBe(false);
    expect(repo.recordWithdrawal).not.toHaveBeenCalled();
  });

  it('422s a record that was never granted', async () => {
    const { service } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(consentRow({ granted: false, grantedAt: null })),
      },
    });
    await expect(
      service.confirmWithdrawal('consent-1', {}, 'u-dpo'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('resolves a 0-row race by reloading — idempotent if a concurrent confirm already landed', async () => {
    const { service } = makeService({
      repo: {
        recordWithdrawal: vi.fn().mockResolvedValue({ count: 0 }),
        findById: vi
          .fn()
          .mockResolvedValueOnce(consentRow())
          .mockResolvedValueOnce(
            consentRow({ withdrawnAt: new Date('2026-09-06T00:00:00.000Z') }),
          ),
      },
    });
    const v = await service.confirmWithdrawal('consent-1', {}, 'u-dpo');
    expect(v.isActive).toBe(false);
  });

  it('409s a 0-row race that is not actually resolved by a reload', async () => {
    const { service } = makeService({
      repo: {
        recordWithdrawal: vi.fn().mockResolvedValue({ count: 0 }),
        findById: vi.fn().mockResolvedValue(consentRow()),
      },
    });
    await expect(
      service.confirmWithdrawal('consent-1', {}, 'u-dpo'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('does not throw when the SLA resolve call fails (best-effort)', async () => {
    const repo = {
      findById: vi
        .fn()
        .mockResolvedValueOnce(consentRow())
        .mockResolvedValueOnce(
          consentRow({ withdrawnAt: new Date('2026-09-06T00:00:00.000Z') }),
        ),
      recordWithdrawal: vi.fn().mockResolvedValue({ count: 1 }),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new ConsentService(
      repo as unknown as ConsentRecordRepository,
      {
        resolve: vi.fn().mockRejectedValue(new Error('db down')),
      } as unknown as SlaTimerService,
      audit as unknown as AuditService,
      /*
       * Owner decision 189 — required by the constructor; this test is about the WITHDRAWAL path,
       * which never reads the consent text. ⛔ Stubbed to `null` deliberately rather than to a
       * version: if a future change made withdrawal depend on the text, this test should fail
       * rather than quietly pass on a convenience.
       */
      {
        findInForce: vi.fn().mockResolvedValue(null),
      } as unknown as ConsentTextRepository,
      NO_PAPERS,
    );
    const v = await service.confirmWithdrawal('consent-1', {}, 'u-dpo');
    expect(v.isActive).toBe(false);
    expect(repo.recordWithdrawal).toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalled();
  });
});

describe('ConsentService reads', () => {
  it('404s an unknown consent record on get', async () => {
    const { service } = makeService({
      repo: { findById: vi.fn().mockResolvedValue(null) },
    });
    await expect(service.get('nope')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lists with filters passed through', async () => {
    const { service, repo } = makeService();
    await service.list({ customerId: 'cust-1', purpose: 'MARKETING' });
    expect(repo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: 'cust-1', purpose: 'MARKETING' }),
      expect.any(Number),
    );
  });
});

/*
 * 🔴 OWNER DECISION 189 — WHAT A CAPTURE NOW RESOLVES, AND WHAT IT REFUSES.
 *
 * Her ruling 1 lists five facts every consent records («الإصدار والتاريخ والقناة والغرض
 * والموظف») and her ruling 3 says each consent «تشير إلى الإصدار الذي عُرض فعلاً». The three tests
 * below are the three ways that could be wrong.
 */
describe('ConsentService.create — owner decision 189', () => {
  it('🔴 REFUSES when the office has published no consent text', async () => {
    /*
     * Decision 173 row 28 words it for the employee. ⛔ A REFUSAL rather than a row with an empty
     * version: a consent that cannot say what the customer was shown is not evidence of anything,
     * and storing one would be worse than storing none because it still reads as evidence.
     *
     * ⚠️ AND THIS IS THE STATE EVERY OFFICE IS IN ON DAY ONE — `consent-text.publish` lands with no
     * roles (her ruling 4), so until an administrator grants it this path refuses. Rows 28 and 29
     * exist to say so.
     */
    const { service, repo } = makeService({ inForce: null });
    await expect(
      service.create(
        {
          customerId: 'cust-1',
          purpose: 'MARKETING',
          granted: true,
          channel: 'IN_PERSON',
        },
        'u-sales',
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);

    // ⛔ AND NOTHING WAS WRITTEN. A refusal that half-applied would leave a consent row behind.
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('records the version, the channel and the actor — and takes the version from the TEXT', async () => {
    /*
     * Her ruling 1: «لا كتابة يدوية لرقم الإصدار». The DTO carries no version at all, so the only
     * place these values can come from is the published text and the session.
     *
     * ⚠️ `consentTextVersion` (the string) IS ASSERTED TOO, and against the version's own number.
     * The column is NOT NULL and predates this build, so what had to change is where its value
     * comes from — and a capture that wrote the id while leaving the string a caller's would leave
     * two answers on one row.
     */
    const { service, repo } = makeService();
    await service.create(
      {
        customerId: 'cust-1',
        purpose: 'KYC_AML',
        granted: true,
        channel: 'PHONE',
      },
      'u-sales',
    );
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        consentTextVersionId: 'ctv-1',
        consentTextVersion: 'v3',
        channel: 'PHONE',
        capturedByUserId: 'u-sales',
      }),
    );
  });

  it('⛔ and PHONE records a channel and nothing else about the call', async () => {
    /*
     * Her ruling 2, in her own words: «ما النا دخل تسجيل المكالمات عندهم هما ع اجهزتهم نظامنا ما
     * اله دخل بالتسجيل».
     *
     * ⟶ ASSERTED AS THE ABSENCE OF A MECHANISM, on the arguments the repository was given: there is
     *   no recording field, no file reference and no attachment, so a future addition of one has to
     *   break this test to land. That is a stronger statement than «the column does not exist
     *   today», because this is the layer where somebody would add it.
     */
    const { service, repo } = makeService();
    await service.create(
      {
        customerId: 'cust-1',
        purpose: 'MARKETING',
        granted: true,
        channel: 'PHONE',
      },
      'u-sales',
    );
    const written = (repo.create as ReturnType<typeof vi.fn>).mock
      .calls[0]?.[0] as Record<string, unknown>;
    expect(written.channel).toBe('PHONE');
    for (const forbidden of [
      'recordingRef',
      'recordingUrl',
      'callRecordingId',
      'audioFileId',
      'attachmentId',
    ]) {
      expect(Object.keys(written)).not.toContain(forbidden);
    }
  });
});
