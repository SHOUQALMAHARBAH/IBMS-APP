import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import type { OperationFormTemplate } from '../src/modules/operation-form/operation-form.service';
import { AGREEMENT_CLAUSES } from '../src/modules/supporting-operations/vendor.config';
import { rawPrisma } from './tenant-prisma';
import { PAPER_PDF } from './paper-fixture';
import { removeGateFixture } from './utils/gate-fixture';
import { RecordsOffice, type Actor } from './utils/records-office';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';

/** CLOSING STAGE 1, TASK H item 1 — PRIV-SOP-10, PRIV-STD-04 and PRIV-FRM-07, over HTTP and the database. */
let app: INestApplication<App>;
let o: RecordsOffice;
let other: RecordsOffice;
let owner: Actor;
let officer: Actor;
let reader: Actor;
let nobody: Actor;
let otherOwner: Actor;

const WHY = 'سبب مكتوب يكفي للاختبار';

interface Relationship {
  suggestedTiers: string[];
  contractStartedOn: string | null;
  crossBorderTransfer: boolean | null;
  usesSubProcessors: boolean | null;
  returnProof: { fileName: string } | null;
  form: OperationFormTemplate;
  assessments: {
    id: string;
    serialNumber: number;
    waiting: boolean;
    decision: string | null;
    note: string | null;
    decidedByName: string | null;
    answers: { meaning: string | null; value: string | null }[];
  }[];
  reviews: {
    reviewedOn: string;
    result: string;
    refusedUpdatedAgreement: boolean;
    note: string | null;
  }[];
  subProcessors: { id: string; name: string; state: string }[];
}
interface Readiness {
  ready: boolean;
  reasons: string[];
}

beforeAll(async () => {
  app = await createTestApp();
  o = await new RecordsOffice(app, 'h1a').open();
  other = await new RecordsOffice(app, 'h1b').open();
  const WRITES = [
    'vendor.read',
    'vendor.create',
    'vendor.update',
    'vendor.deactivate',
  ];
  owner = await o.person('owner', WRITES);
  officer = await o.person('officer', ['vendor.read', 'dpa.approve']);
  reader = await o.person('reader', ['vendor.read']);
  nobody = await o.person('nobody', ['policy.read']);
  otherOwner = await other.person('owner', WRITES);
}, 180_000);
afterAll(async () => {
  await removeGateFixture([o.id, other.id]);
  await app?.close();
}, 120_000);

const vendor = async (
  vendorType = 'it_cloud',
  over: { riskTier?: string } = {},
): Promise<string> => {
  const { id } = await o.done<{ id: string }>('post', '/vendors', owner, {
    name: `مورّد ${o.tag()}`,
    vendorType,
  });
  if (over.riskTier)
    await o.done('patch', `/vendors/${id}/risk-tier`, owner, {
      riskTier: over.riskTier,
    });
  return id;
};
const fileOf = (id: string, who = reader) =>
  o.done<Relationship>('get', `/vendors/${id}/relationship`, who);
const readiness = (id: string) =>
  o.done<Readiness>('get', `/vendors/${id}/data-share-readiness`, reader);

/** Every box of the paper, answered the way its own kind is answered. */
function answers(
  form: OperationFormTemplate,
  over: Record<string, string> = {},
) {
  return form.boxes.map((b) => ({
    key: b.key,
    value:
      over[b.meaning ?? ''] ??
      (b.options.length > 0 ? b.options[0] : `نصّ ${b.key}`),
  }));
}
async function assessment(id: string, over: object = {}) {
  const { form } = await fileOf(id);
  return {
    answers: answers(form),
    crossBorderTransfer: false,
    usesSubProcessors: false,
    riskTier: 'high',
    ...over,
  };
}
async function approved(id: string): Promise<void> {
  const { id: a } = await o.done<{ id: string }>(
    'post',
    `/vendors/${id}/assessments`,
    owner,
    await assessment(id),
  );
  await o.done('post', `/vendors/${id}/assessments/${a}/decision`, officer, {
    decision: 'APPROVED',
  });
}
const SIX = AGREEMENT_CLAUSES.filter((c) => c !== 'CROSS_BORDER_TERMS');
async function agreement(id: string): Promise<string> {
  return (
    await o.done<{ id: string }>(
      'post',
      `/vendors/${id}/data-processing-agreements`,
      owner,
    )
  ).id;
}
const sign = async (over: object = {}) => ({
  paperId: await o.paper(owner, 'agreement.pdf'),
  signedOn: jordanDay(),
  clauses: [...AGREEMENT_CLAUSES],
  ...over,
});
async function signedAndApproved(id: string): Promise<void> {
  const dpa = await agreement(id);
  await o.done(
    'post',
    `/data-processing-agreements/${dpa}/sign`,
    owner,
    await sign(),
  );
  await o.done(
    'post',
    `/data-processing-agreements/${dpa}/dpo-approve`,
    officer,
    {},
  );
}

describe('the assessment before the contract (steps 1–4, PRIV-FRM-07)', () => {
  it('proposes the tier of annex B and gives the boxes of the office’s own form', async () => {
    const file = await fileOf(await vendor('printing_archiving'));
    expect(file.suggestedTiers).toEqual(['medium']);
    const meanings = file.form.boxes.map((b) => b.meaning);
    expect(meanings).toEqual(
      expect.arrayContaining([
        'vendor.service',
        'vendor.dataCategories',
        'vendor.volume',
        'vendor.encrypts',
        'vendor.securityContact',
        'vendor.pastIncident',
        'vendor.recommendation',
      ]),
    );
    // What the system fills is not asked twice.
    expect(meanings).not.toContain('vendor.name');
    expect(meanings).not.toContain('vendor.decision');
    expect(meanings).not.toContain('officer.name');
  });

  it('is written by the relationship owner, decided by the officer, and carries its tier to the vendor', async () => {
    const id = await vendor();
    const { id: a } = await o.done<{ id: string }>(
      'post',
      `/vendors/${id}/assessments`,
      owner,
      await assessment(id, {
        crossBorderTransfer: true,
        usesSubProcessors: true,
        subProcessorDetails: 'مركز بيانات احتياطي',
      }),
    );
    const waiting = (await fileOf(id)).assessments[0];
    expect(waiting).toMatchObject({ id: a, waiting: true, decision: null });
    expect(waiting.serialNumber).toBeGreaterThan(0);

    await o.done('post', `/vendors/${id}/assessments/${a}/decision`, officer, {
      decision: 'APPROVED',
    });
    const file = await fileOf(id);
    expect(file.assessments[0]).toMatchObject({
      waiting: false,
      decision: 'APPROVED',
    });
    expect(file.assessments[0].decidedByName).not.toBeNull();
    expect(file).toMatchObject({
      crossBorderTransfer: true,
      usesSubProcessors: true,
    });
    const said = (m: string) =>
      file.assessments[0].answers.find((x) => x.meaning === m)?.value;
    expect(said('vendor.riskTier')).toBe('مرتفعة');
    expect(said('vendor.agreementNeeded')).toBe('نعم');
    expect(said('vendor.subProcessors')).toBe('نعم — مركز بيانات احتياطي');
    expect(said('officer.date')).toBe(jordanDay());
    expect(
      await o.done<{ riskTier: string }>('get', `/vendors/${id}`, reader),
    ).toMatchObject({ riskTier: 'high' });
  });

  it('keeps what is confidential encrypted, and nothing of it in the audit trail', async () => {
    const id = await vendor();
    const secret = `توصية سرية ${o.tag()}`;
    const { form } = await fileOf(id);
    const { id: a } = await o.done<{ id: string }>(
      'post',
      `/vendors/${id}/assessments`,
      owner,
      {
        ...(await assessment(id)),
        answers: answers(form, { 'vendor.recommendation': secret }),
      },
    );
    const rows = await rawPrisma.filledFormAnswer.findMany({
      where: { filledFormId: a },
    });
    expect(rows.some((r) => r.value === secret)).toBe(false);
    expect(rows.some((r) => r.valueEnc !== null)).toBe(true);
    const trail = await rawPrisma.auditLogEntry.findMany({
      where: { organizationId: o.id, entityId: a },
    });
    expect(trail.length).toBeGreaterThan(0);
    expect(JSON.stringify(trail)).not.toContain(secret);
    expect(
      (await fileOf(id)).assessments[0].answers.find(
        (x) => x.meaning === 'vendor.recommendation',
      )?.value,
    ).toBe(secret);
  });

  it('goes back for more with what is asked, and waits for its answer before it is decided', async () => {
    const id = await vendor();
    const body = await assessment(id);
    const { id: a } = await o.done<{ id: string }>(
      'post',
      `/vendors/${id}/assessments`,
      owner,
      body,
    );
    const decide = `/vendors/${id}/assessments/${a}/decision`;
    await o.done('post', decide, officer, {
      decision: 'MORE_INFORMATION',
      note: 'أين تُحفَظ النسخ الاحتياطية؟',
    });
    expect((await fileOf(id)).assessments[0]).toMatchObject({
      waiting: true,
      decision: 'MORE_INFORMATION',
      note: 'أين تُحفَظ النسخ الاحتياطية؟',
    });
    expect(
      await o.refused('post', decide, officer, { decision: 'APPROVED' }),
    ).toBe('409 VENDOR_ASSESSMENT_WAITS_FOR_ITS_ANSWER');
    const again = await o.done<{ id: string }>(
      'post',
      `/vendors/${id}/assessments`,
      owner,
      body,
    );
    expect(again.id).toBe(a);
    await o.done('post', decide, officer, { decision: 'APPROVED' });
    expect((await fileOf(id)).assessments).toHaveLength(1);
  });

  it('is refused by name: an empty box, an answer that is no choice, a box of another form, no reason', async () => {
    const id = await vendor();
    const { form } = await fileOf(id);
    const path = `/vendors/${id}/assessments`;
    expect(
      await o.refused('post', path, owner, {
        ...(await assessment(id)),
        answers: answers(form, { 'vendor.service': '' }),
      }),
    ).toBe('422 OPERATION_FORM_BOX_IS_EMPTY');
    expect(
      await o.refused('post', path, owner, {
        ...(await assessment(id)),
        answers: answers(form, { 'vendor.encrypts': 'ربما' }),
      }),
    ).toBe('422 OPERATION_FORM_ANSWER_NOT_TAKEN');
    expect(
      await o.refused('post', path, owner, {
        ...(await assessment(id)),
        answers: [{ key: 'f999', value: 'x' }],
      }),
    ).toBe('422 OPERATION_FORM_CHANGED_MEANWHILE');
    const { id: a } = await o.done<{ id: string }>(
      'post',
      path,
      owner,
      await assessment(id),
    );
    expect(
      await o.refused('post', `${path}/${a}/decision`, officer, {
        decision: 'REFUSED',
      }),
    ).toBe('400 VALIDATION_FAILED');
  });

  it('is never decided by whoever wrote it, unless the office declared combined duties', async () => {
    const both = await o.person('both', [
      'vendor.read',
      'vendor.create',
      'vendor.update',
      'dpa.approve',
    ]);
    const id = await vendor();
    const { id: a } = await o.done<{ id: string }>(
      'post',
      `/vendors/${id}/assessments`,
      both,
      await assessment(id),
    );
    const decide = `/vendors/${id}/assessments/${a}/decision`;
    expect(
      await o.refused('post', decide, both, { decision: 'APPROVED' }),
    ).toBe('422 VENDOR_ASSESSMENT_NEEDS_ANOTHER_PERSON');

    await rawPrisma.organization.update({
      where: { id: o.id },
      data: { dutySegregationMode: 'COMBINED' },
    });
    try {
      expect(
        await o.refused('post', decide, both, { decision: 'APPROVED' }),
      ).toBe('422 COMBINED_DUTY_ACT_REASON_TOO_SHORT');
      await o.done('post', decide, both, {
        decision: 'APPROVED',
        combinedDutyReason: WHY,
      });
    } finally {
      await rawPrisma.organization.update({
        where: { id: o.id },
        data: { dutySegregationMode: 'SEGREGATED' },
      });
    }
    expect(
      await rawPrisma.combinedDutyAct.count({
        where: { organizationId: o.id, entityId: id },
      }),
    ).toBe(1);
  });

  it('of two people deciding at once, one decides', async () => {
    const second = await o.person('officer2', ['vendor.read', 'dpa.approve']);
    const id = await vendor();
    const { id: a } = await o.done<{ id: string }>(
      'post',
      `/vendors/${id}/assessments`,
      owner,
      await assessment(id),
    );
    const decide = `/vendors/${id}/assessments/${a}/decision`;
    const statuses = (
      await Promise.all([
        o.send('post', decide, officer, { decision: 'APPROVED' }),
        o.send('post', decide, second, { decision: 'REFUSED', note: WHY }),
      ])
    ).map((r) => r.status);
    expect(statuses.sort()).toEqual([201, 409]);
  });

  it('🔴 its signed copy never stands for the officer’s decision, and lifts no refusal', async () => {
    const id = await vendor();
    const body = await assessment(id);
    const { id: first } = await o.done<{ id: string }>(
      'post',
      `/vendors/${id}/assessments`,
      owner,
      body,
    );
    const paper = `/operation-papers/THIRD_PARTY/${id}`;
    const file = async () =>
      o.refused('post', `${paper}/signed`, owner, {
        paperId: await o.paper(owner, 'signed.pdf'),
      });
    const shown = () =>
      o.done<{ maySign: boolean }>('get', paper, owner).then((p) => p.maySign);
    expect(await shown()).toBe(false);
    expect(await file()).toBe('409 OPERATION_PAPER_IS_NOT_FINISHED');
    await o.done(
      'post',
      `/vendors/${id}/assessments/${first}/decision`,
      officer,
      { decision: 'REFUSED', note: WHY },
    );
    // Written again after the refusal, and not decided yet: the refusal still counts.
    await o.done('post', `/vendors/${id}/assessments`, owner, body);
    expect(await file()).toBe('409 OPERATION_PAPER_IS_NOT_FINISHED');
    expect((await readiness(id)).reasons).toContain(
      'VENDOR_ASSESSMENT_REFUSED',
    );
    const other = await vendor();
    expect(
      await o.refused(
        'post',
        `/operation-papers/THIRD_PARTY/${other}/signed`,
        owner,
        { paperId: await o.paper(owner, 'signed.pdf') },
      ),
    ).toBe('409 OPERATION_PAPER_IS_NOT_FINISHED');
  });

  it('🔴 is not written over by its owner at the moment the officer decides it', async () => {
    for (let round = 0; round < 4; round += 1) {
      const id = await vendor();
      const body = await assessment(id);
      const { id: a } = await o.done<{ id: string }>(
        'post',
        `/vendors/${id}/assessments`,
        owner,
        body,
      );
      const changed = `غُيِّر ${o.tag()}`;
      const { form } = await fileOf(id);
      const [written, decided] = await Promise.all([
        o.send('post', `/vendors/${id}/assessments`, owner, {
          ...body,
          answers: answers(form, { 'vendor.service': changed }),
        }),
        o.send('post', `/vendors/${id}/assessments/${a}/decision`, officer, {
          decision: 'APPROVED',
        }),
      ]);
      const all = (await fileOf(id)).assessments;
      const first = all.find((x) => x.id === a)!;
      const says = first.answers.find((x) => x.meaning === 'vendor.service');
      // What was approved is what the officer read: changed after it, the answers open another paper.
      if (decided.status < 300 && first.decision === 'APPROVED')
        expect(says?.value).not.toBe(changed);
      expect([written.status, decided.status]).not.toEqual([500, 500]);
      expect(written.status).toBeLessThan(500);
      expect(decided.status).toBeLessThan(500);
    }
  });

  it('a refused vendor starts no contract and is shared nothing', async () => {
    const id = await vendor();
    const { id: a } = await o.done<{ id: string }>(
      'post',
      `/vendors/${id}/assessments`,
      owner,
      await assessment(id),
    );
    await o.done('post', `/vendors/${id}/assessments/${a}/decision`, officer, {
      decision: 'REFUSED',
      note: WHY,
    });
    await signedAndApproved(id);
    expect(
      await o.refused('patch', `/vendors/${id}/contract`, owner, {
        contractStartedOn: jordanDay(),
      }),
    ).toBe('422 VENDOR_CONTRACT_AFTER_A_REFUSAL');
    expect((await readiness(id)).reasons).toContain(
      'VENDOR_ASSESSMENT_REFUSED',
    );
  });
});

describe('the contract and the agreement (step 5, STD-04 6.4 and annex A)', () => {
  it('keeps the start of the contract', async () => {
    const id = await vendor();
    await approved(id);
    await o.done('patch', `/vendors/${id}/contract`, owner, {
      contractStartedOn: jordanDay(-30),
    });
    expect((await fileOf(id)).contractStartedOn).toContain(jordanDay(-30));
  });

  it('is signed with its paper, its last day and its clauses; a missing one is declared with a reason', async () => {
    const id = await vendor();
    await approved(id); // the data stays in Jordan
    const dpa = await agreement(id);
    const path = `/data-processing-agreements/${dpa}/sign`;
    expect(
      await o.refused(
        'post',
        path,
        owner,
        await sign({ signedOn: jordanDay(1) }),
      ),
    ).toBe('422 AGREEMENT_SIGNING_DAY_IS_AHEAD');
    expect(
      await o.refused(
        'post',
        path,
        owner,
        await sign({ expiresOn: jordanDay() }),
      ),
    ).toBe('422 AGREEMENT_ENDS_BEFORE_ITS_SIGNING');
    const five = SIX.filter((c) => c !== 'BREACH_NOTICE');
    expect(
      await o.refused('post', path, owner, await sign({ clauses: five })),
    ).toBe('422 AGREEMENT_MISSING_CLAUSES_NEED_A_REASON');
    await o.done(
      'post',
      path,
      owner,
      await sign({
        clauses: five,
        missingClausesReason: WHY,
        expiresOn: jordanDay(365),
      }),
    );
    const [row] = await o.done<
      {
        missingClauses: string[];
        missingClausesReason: string;
        expiresAt: string;
        document: { fileName: string };
      }[]
    >('get', `/vendors/${id}/data-processing-agreements`, reader);
    expect(row).toMatchObject({
      // The clause of crossing the border is not asked of a party that keeps the data in Jordan.
      missingClauses: ['BREACH_NOTICE'],
      missingClausesReason: WHY,
      document: { fileName: 'agreement.pdf' },
    });
    expect(row.expiresAt).toContain(jordanDay(365));
    expect(
      await o.download(`/data-processing-agreements/${dpa}/paper`, reader),
    ).toEqual(PAPER_PDF);
    expect(
      (await o.send('get', `/data-processing-agreements/${dpa}/paper`, nobody))
        .status,
    ).toBe(403);
  });

  it('🔴 an approval given before the signature is asked again when the paper misses a clause', async () => {
    const id = await vendor('it_cloud', { riskTier: 'high' });
    const whole = await agreement(id);
    const short = await agreement(id);
    const approve = (dpa: string) =>
      `/data-processing-agreements/${dpa}/dpo-approve`;
    const signed = async (dpa: string, over: object) =>
      o.done<{ dpoApprovedByUserId: string | null }>(
        'post',
        `/data-processing-agreements/${dpa}/sign`,
        owner,
        await sign(over),
      );
    for (const dpa of [whole, short])
      await o.done('post', approve(dpa), officer, {});
    expect((await signed(whole, {})).dpoApprovedByUserId).toBe(officer.userId);
    const missing = await signed(short, {
      clauses: SIX.slice(1),
      missingClausesReason: WHY,
    });
    expect(missing.dpoApprovedByUserId).toBeNull();
    await o.done('post', approve(short), officer, {});
  });

  it('the indicator counts the medium and high parties with no agreement in force, and names them', async () => {
    const before = await o.done<{ vendorIds: string[]; mediumAndHigh: number }>(
      'get',
      '/vendors/agreement-coverage',
      reader,
    );
    const without = await vendor('it_cloud', { riskTier: 'high' });
    const low = await vendor('other', { riskTier: 'low' });
    const withOne = await vendor('it_cloud', { riskTier: 'medium' });
    await signedAndApproved(withOne);
    const ended = await vendor('it_cloud', { riskTier: 'medium' });
    await o.done('post', `/vendors/${ended}/terminate`, owner, {
      confirmDataReturnOrDestruction: true,
    });
    const after = await o.done<{
      vendorIds: string[];
      mediumAndHigh: number;
      withoutAgreement: number;
    }>('get', '/vendors/agreement-coverage', reader);
    expect(after.mediumAndHigh).toBe(before.mediumAndHigh + 2);
    expect(after.vendorIds).toContain(without);
    for (const id of [low, withOne, ended])
      expect(after.vendorIds).not.toContain(id);
    expect(after.withoutAgreement).toBe(after.vendorIds.length);
    // An agreement whose last day passed is no agreement.
    await rawPrisma.dataProcessingAgreement.updateMany({
      where: { vendorId: withOne },
      data: { expiresAt: new Date(jordanDay(-1)) },
    });
    expect(
      (
        await o.done<{ vendorIds: string[] }>(
          'get',
          '/vendors/agreement-coverage',
          reader,
        )
      ).vendorIds,
    ).toContain(withOne);
  });
});

describe('the yearly review (step 9, exception 2)', () => {
  it('keeps its result and moves the next one a year on from its own day', async () => {
    const id = await vendor('it_cloud', { riskTier: 'high' });
    const path = `/vendors/${id}/annual-review`;
    expect(
      await o.refused('post', path, owner, {
        reviewedOn: jordanDay(1),
        result: 'CONTINUE',
        refusedUpdatedAgreement: false,
      }),
    ).toBe('422 VENDOR_REVIEW_DAY_IS_AHEAD');
    // A vendor that refuses the updated agreement: what the office decided about it is written.
    expect(
      await o.refused('post', path, owner, {
        reviewedOn: jordanDay(),
        result: 'CONTINUE',
        refusedUpdatedAgreement: true,
      }),
    ).toBe('400 VALIDATION_FAILED');
    await o.done('post', path, owner, {
      reviewedOn: jordanDay(-20),
      result: 'CONTINUE_WITH_CONDITIONS',
      refusedUpdatedAgreement: true,
      note: WHY,
    });
    const file = await fileOf(id);
    expect(file.reviews).toMatchObject([
      {
        result: 'CONTINUE_WITH_CONDITIONS',
        refusedUpdatedAgreement: true,
        note: WHY,
      },
    ]);
    const { annualReviewDueAt } = await o.done<{ annualReviewDueAt: string }>(
      'get',
      `/vendors/${id}`,
      reader,
    );
    const days =
      (Date.parse(annualReviewDueAt) - Date.parse(jordanDay(-20))) / 86_400_000;
    expect(Math.round(days)).toBeGreaterThanOrEqual(365);
    expect(Math.round(days)).toBeLessThanOrEqual(366);
  });

  it('a review is a record: the database changes none', async () => {
    const row = await rawPrisma.vendorReview.findFirstOrThrow({
      where: { organizationId: o.id },
    });
    await expect(
      rawPrisma.vendorReview.update({
        where: { id: row.id },
        data: { note: 'x' },
      }),
    ).rejects.toThrow();
  });
});

describe('sub-processors (STD-04 6.6)', () => {
  const add = async (id: string, who = owner) =>
    (
      await o.done<{ id: string }>(
        'post',
        `/vendors/${id}/sub-processors`,
        who,
        {
          name: `معالج فرعي ${o.tag()}`,
          service: 'نسخ احتياطي',
          outsideJordan: true,
        },
      )
    ).id;
  const states = async (id: string) =>
    Object.fromEntries(
      (await fileOf(id)).subProcessors.map((s) => [s.id, s.state]),
    );

  it('waits for the officer, who approves it; or the office objects with a reason', async () => {
    const id = await vendor();
    const [first, second] = [await add(id), await add(id)];
    const at = (s: string, act: string) =>
      `/vendors/${id}/sub-processors/${s}/${act}`;
    expect(await states(id)).toEqual({
      [first]: 'WAITING',
      [second]: 'WAITING',
    });
    await o.done('post', at(first, 'approve'), officer, {});
    await o.done('post', at(second, 'object'), officer, { reason: WHY });
    expect(await states(id)).toEqual({
      [first]: 'APPROVED',
      [second]: 'OBJECTED',
    });
    expect(await o.refused('post', at(second, 'approve'), officer, {})).toBe(
      '409 SUB_PROCESSOR_ALREADY_ANSWERED',
    );
    expect(
      await o.refused('post', at(first, 'object'), officer, { reason: WHY }),
    ).toBe('409 SUB_PROCESSOR_ALREADY_ANSWERED');
    await o.done('post', at(first, 'end'), owner, {});
    expect((await states(id))[first]).toBe('ENDED');
    expect((await fileOf(id)).usesSubProcessors).toBe(true);
  });

  it('is not approved by whoever recorded it', async () => {
    const both = await o.person('subboth', [
      'vendor.read',
      'vendor.update',
      'dpa.approve',
    ]);
    const id = await vendor();
    const sub = await add(id, both);
    expect(
      await o.refused(
        'post',
        `/vendors/${id}/sub-processors/${sub}/approve`,
        both,
        {},
      ),
    ).toBe('422 SUB_PROCESSOR_NEEDS_ANOTHER_PERSON');
  });
});

describe('the end of the relationship (step 10)', () => {
  it('takes the vendor’s own confirmation beside the tick, or later; once', async () => {
    const id = await vendor('it_cloud', { riskTier: 'high' });
    await signedAndApproved(id);
    expect((await readiness(id)).ready).toBe(true);
    expect(
      await o.refused('post', `/vendors/${id}/return-proof`, owner, {
        paperId: await o.paper(owner),
      }),
    ).toBe('422 VENDOR_NOT_TERMINATED_YET');
    await o.done('post', `/vendors/${id}/terminate`, owner, {
      confirmDataReturnOrDestruction: true,
    });
    expect((await fileOf(id)).returnProof).toBeNull();
    await o.done('post', `/vendors/${id}/return-proof`, owner, {
      paperId: await o.paper(owner, 'returned.pdf'),
    });
    expect((await fileOf(id)).returnProof).toEqual({
      fileName: 'returned.pdf',
    });
    expect(await o.download(`/vendors/${id}/return-proof`, reader)).toEqual(
      PAPER_PDF,
    );
    expect(
      await o.refused('post', `/vendors/${id}/return-proof`, owner, {
        paperId: await o.paper(owner),
      }),
    ).toBe('409 VENDOR_RETURN_PROOF_IS_FILED');

    const second = await vendor();
    await o.done('post', `/vendors/${second}/terminate`, owner, {
      confirmDataReturnOrDestruction: true,
      returnProofPaperId: await o.paper(owner, 'certificate.pdf'),
    });
    expect((await fileOf(second)).returnProof).toEqual({
      fileName: 'certificate.pdf',
    });
  });

  it('🔴 a vendor that left is ready for nothing, whatever it once signed, and takes no new work', async () => {
    const id = await vendor('it_cloud', { riskTier: 'high' });
    await signedAndApproved(id);
    const dpa = await agreement(id);
    await o.done('post', `/vendors/${id}/terminate`, owner, {
      confirmDataReturnOrDestruction: true,
    });
    expect(await readiness(id)).toMatchObject({
      ready: false,
      reasons: ['VENDOR_TERMINATED'],
    });
    const ended = '422 VENDOR_RELATIONSHIP_HAS_ENDED';
    expect(
      await o.refused('post', `/vendors/${id}/annual-review`, owner, {
        reviewedOn: jordanDay(),
        result: 'CONTINUE',
        refusedUpdatedAgreement: false,
      }),
    ).toBe(ended);
    expect(
      await o.refused(
        'post',
        `/data-processing-agreements/${dpa}/sign`,
        owner,
        await sign(),
      ),
    ).toBe(ended);
    // Nobody is reminded to review a party the office no longer works with.
    expect(
      await rawPrisma.slaTimer.count({
        where: {
          organizationId: o.id,
          entityId: id,
          workflowName: { startsWith: 'vendor_annual_review' },
          resolvedAt: null,
        },
      }),
    ).toBe(0);
  });
});

describe('who reaches it', () => {
  it('a person without the code, a reader, and another office', async () => {
    const id = await vendor();
    const body = await assessment(id);
    expect(
      (await o.send('get', `/vendors/${id}/relationship`, nobody)).status,
    ).toBe(403);
    for (const [method, path, sent] of [
      ['post', 'assessments', body],
      ['patch', 'contract', { contractStartedOn: jordanDay() }],
      ['patch', 'disposal-checks', { checks: [] }],
      [
        'post',
        'sub-processors',
        { name: 'اسم', service: 'خدمة', outsideJordan: false },
      ],
    ] as const) {
      expect(
        (await o.send(method, `/vendors/${id}/${path}`, reader, sent)).status,
        path,
      ).toBe(403);
      expect(
        (await o.send(method, `/vendors/${id}/${path}`, otherOwner, sent))
          .status,
        `${path} from another office`,
      ).toBe(404);
    }
    expect(
      (await o.send('get', `/vendors/${id}/relationship`, otherOwner)).status,
    ).toBe(404);
  });
});
