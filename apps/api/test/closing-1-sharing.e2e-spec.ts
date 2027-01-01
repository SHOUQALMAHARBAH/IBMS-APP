import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import type { OperationFormTemplate } from '../src/modules/operation-form/operation-form.service';
import { removeGateFixture } from './utils/gate-fixture';
import { RecordsOffice, type Actor } from './utils/records-office';
import {
  sharingAnswers,
  sharingAnswersToVendor,
} from './utils/sharing-answers';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';

/** CLOSING STAGE 1, TASK H item 2 — PRIV-SOP-06 and PRIV-FRM-09, over HTTP and the database. */
let app: INestApplication<App>;
let o: RecordsOffice;
let other: RecordsOffice;
let alone: RecordsOffice;
let sales: Actor;
let claims: Actor;
let officer: Actor;
let nobody: Actor;
let otherOfficer: Actor;
let both: Actor;

const PATH = '/data-sharing-approvals';
const WHY = 'سبب مكتوب يكفي للاختبار';

interface Share {
  id: string;
  serialNumber: number | null;
  description: string;
  channel: string;
  recipient: string | null;
  note: string | null;
  isPending: boolean;
  isApproved: boolean;
  isDeclined: boolean;
  waitsForInformation: boolean;
  requestedByMe: boolean;
  requestedByName: string | null;
  decidedByName: string | null;
  noSecureChannelReason: string | null;
  regulatorVerifiedHow: string | null;
  answers: { meaning: string | null; value: string | null }[];
}
const says = (share: Share, meaning: string) =>
  share.answers.find((a) => a.meaning === meaning)?.value ?? null;

const request = (over: object = {}) => ({
  answers: sharingAnswers(),
  classification: 'CONFIDENTIAL',
  channel: 'ENCRYPTED_EMAIL',
  ...over,
});
const made = (over: object = {}, who = sales) =>
  o.done<Share>('post', PATH, who, request(over));
const open = (id: string, who = officer) =>
  o.done<Share>('get', `${PATH}/${id}`, who);

beforeAll(async () => {
  app = await createTestApp();
  o = await new RecordsOffice(app, 'h2a').open();
  other = await new RecordsOffice(app, 'h2b').open();
  alone = await new RecordsOffice(app, 'h2c').open('COMBINED');
  sales = await o.person('sales', ['data-sharing.request']);
  claims = await o.person('claims', ['data-sharing.request']);
  officer = await o.person('officer', ['data-sharing.approve']);
  nobody = await o.person('nobody', ['policy.read']);
  otherOfficer = await other.person('officer', [
    'data-sharing.request',
    'data-sharing.approve',
  ]);
  both = await alone.person('both', [
    'data-sharing.request',
    'data-sharing.approve',
  ]);
}, 180_000);
afterAll(async () => {
  await removeGateFixture([o.id, other.id, alone.id]);
  await app?.close();
}, 120_000);

describe('the request and its paper', () => {
  it('asks for the boxes of PRIV-FRM-09 that the system does not know', async () => {
    const form = await o.done<OperationFormTemplate>(
      'get',
      `${PATH}/form`,
      sales,
    );
    expect(form.boxes.map((b) => b.meaning)).toEqual([
      'sharing.recipient',
      'sharing.purpose',
      'sharing.dataCategories',
      'sharing.place',
      'sharing.legalBasis',
      'sharing.consentReference',
    ]);
  });

  it('keeps every field of the paper, and the approval finishes it', async () => {
    const share = await made();
    expect(share).toMatchObject({
      description: 'تقدير خسارة مطالبة حريق — تقرير الحادث وصوره',
      recipient: 'مكتب تسوية الخسائر (وهمي)',
      isPending: true,
      requestedByMe: true,
    });
    expect(says(share, 'sharing.channel')).toBe('بريد إلكتروني مشفّر');
    expect(says(share, 'sharing.place')).toBe('الجهة المستقبِلة داخل الأردن');

    const approved = await o.done<Share>(
      'post',
      `${PATH}/${share.id}/approve`,
      officer,
      { note: 'يُرسَل التقرير وحده دون ملف العميل' },
    );
    expect(approved).toMatchObject({
      isApproved: true,
      note: 'يُرسَل التقرير وحده دون ملف العميل',
    });
    expect(approved.decidedByName).not.toBeNull();
    expect(approved.serialNumber).not.toBeNull();
    expect(says(approved, 'sharing.decision')).toBe('مُعتمَد');
    const filled = await rawPrisma.filledForm.findFirstOrThrow({
      where: { dataSharingApprovalId: share.id },
      include: { answers: true },
    });
    expect(filled.state).toBe('COMPLETE');
    // The notes are graded confidential on the paper: never in clear in the table.
    expect(JSON.stringify(filled.answers)).not.toContain('دون ملف العميل');
  });

  it('refuses an empty box by its name, and a share on consent that names no consent', async () => {
    expect(await o.refused('post', PATH, sales, request({ answers: [] }))).toBe(
      '422 OPERATION_FORM_BOX_IS_EMPTY',
    );
    const onConsent = { f007: 'موافقة صريحة من صاحب البيانات' };
    expect(
      await o.refused(
        'post',
        PATH,
        sales,
        request({ answers: sharingAnswers(onConsent) }),
      ),
    ).toBe('422 DATA_SHARING_NEEDS_ITS_CONSENT');
    await made({
      answers: sharingAnswers({ ...onConsent, f008: 'قيد 12 في 3/1/2026' }),
    });
  });

  it('names a party of the register by the register', async () => {
    const { id: userId } = await rawPrisma.user.findFirstOrThrow({
      where: { organizationId: o.id },
    });
    const vendor = await rawPrisma.vendor.create({
      data: {
        organizationId: o.id,
        name: `مطبعة ${o.tag()}`,
        vendorType: 'printing_archiving',
        riskTier: 'low',
      },
    });
    await rawPrisma.dataProcessingAgreement.create({
      data: {
        organizationId: o.id,
        vendorId: vendor.id,
        signedAt: new Date('2026-01-01'),
        expiresAt: new Date('2099-01-01'),
        assessedByUserId: userId,
        dpoApprovedByUserId: officer.userId,
      },
    });
    const body = request({
      vendorId: vendor.id,
      answers: sharingAnswersToVendor(),
    });
    expect((await o.done<Share>('post', PATH, sales, body)).recipient).toBe(
      vendor.name,
    );
    await rawPrisma.vendor.update({
      where: { id: vendor.id },
      data: { terminationDataReturnConfirmedAt: new Date() },
    });
    expect(await o.refused('post', PATH, sales, body)).toBe(
      '422 VENDOR_NOT_READY_FOR_A_DATA_SHARE',
    );
  });
});

describe('exception 1 — no secure channel with the recipient', () => {
  it('still refuses the insecure channel itself', async () => {
    expect(
      await o.refused(
        'post',
        PATH,
        sales,
        request({ channel: 'UNENCRYPTED_EMAIL' }),
      ),
    ).toBe('400 CHANNEL_IS_NOT_SECURE_ENOUGH');
  });

  it('goes to the officer with its reason, and is approved only over a safe way he names', async () => {
    const share = await made({
      channel: undefined,
      noSecureChannelReason: WHY,
    });
    expect(share).toMatchObject({
      isPending: true,
      noSecureChannelReason: WHY,
    });
    expect(says(share, 'sharing.channelOther')).toContain(WHY);
    const approve = `${PATH}/${share.id}/approve`;
    for (const body of [{}, { channel: 'POSTAL_MAIL' }])
      expect(await o.refused('post', approve, officer, body)).toBe(
        '422 DATA_SHARING_NEEDS_A_SAFE_WAY',
      );
    const approved = await o.done<Share>('post', approve, officer, {
      channel: 'IN_PERSON_ENCRYPTED_MEDIA',
    });
    expect(approved).toMatchObject({
      isApproved: true,
      channel: 'IN_PERSON_ENCRYPTED_MEDIA',
      noSecureChannelReason: WHY,
    });
    expect(says(approved, 'sharing.channelOther')).toBe(
      'تسليم شخصي بوسيط مُشفَّر',
    );
  });
});

describe('exception 2 — a request that says it comes from a regulator', () => {
  it('is refused until it is written how it was verified, and keeps it', async () => {
    expect(
      await o.refused(
        'post',
        PATH,
        sales,
        request({ isRegulatoryChannel: true }),
      ),
    ).toBe('422 REGULATOR_REQUEST_IS_NOT_VERIFIED');
    const share = await made({
      isRegulatoryChannel: true,
      regulatorVerifiedHow: 'كتاب رسمي واتصال بالديوان، مع المستشار القانوني',
    });
    expect((await open(share.id)).regulatorVerifiedHow).toContain('الديوان');
  });

  it('exception 3: the office’s own filing through the Central Bank’s portal needs none', async () => {
    const share = await made({
      isRegulatoryChannel: true,
      channel: 'CBJ_REGULATORY_PORTAL',
    });
    expect(share.isPending).toBe(true);
  });
});

describe('the officer asks for more', () => {
  it('waits for whoever asked, who alone answers it', async () => {
    const share = await made();
    const at = `${PATH}/${share.id}`;
    expect(await o.refused('patch', at, sales, request())).toBe(
      '422 DATA_SHARING_NOTHING_WAS_ASKED',
    );
    const asked = await o.done<Share>('post', `${at}/ask`, officer, {
      note: 'ما الحاجة إلى صور الحادث؟',
    });
    expect(asked).toMatchObject({
      waitsForInformation: true,
      note: 'ما الحاجة إلى صور الحادث؟',
    });
    expect(await o.refused('post', `${at}/approve`, officer, {})).toBe(
      '422 DATA_SHARING_WAITS_FOR_ITS_ANSWER',
    );
    expect(await o.refused('patch', at, claims, request())).toBe(
      '422 DATA_SHARING_ANSWERED_BY_WHO_ASKED',
    );
    const answered = await o.done<Share>(
      'patch',
      at,
      sales,
      request({ answers: sharingAnswers({ f004: 'تقرير الحادث وحده' }) }),
    );
    expect(answered).toMatchObject({
      waitsForInformation: false,
      note: null,
      description: 'تقدير خسارة مطالبة حريق — تقرير الحادث وحده',
    });
    await o.done('post', `${at}/approve`, officer, {});
  });
});

describe('who decides, and when', () => {
  it('a refusal says why, and nothing is decided twice — two people at once either', async () => {
    const share = await made();
    const at = `${PATH}/${share.id}`;
    expect((await o.send('post', `${at}/decline`, officer, {})).status).toBe(
      400,
    );
    const second = await o.person('officer2', ['data-sharing.approve']);
    const results = await Promise.all([
      o.send('post', `${at}/approve`, officer, {}),
      o.send('post', `${at}/decline`, second, { note: WHY }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 422]);
    const now = await open(share.id);
    expect(now.isApproved).not.toBe(now.isDeclined);
    expect(await o.refused('post', `${at}/approve`, officer, {})).toBe(
      '422 DATA_SHARING_ALREADY_DECIDED',
    );
  });

  it('one person is enough only where the office declared it, with a reason', async () => {
    const share = await alone.done<Share>('post', PATH, both, request());
    const at = `${PATH}/${share.id}/approve`;
    expect(await alone.refused('post', at, both, {})).toMatch(/^4/);
    await alone.done('post', at, both, { combinedDutyReason: WHY });
  });

  it('a request from before the form is still decided', async () => {
    const { id } = await rawPrisma.dataSharingApproval.create({
      data: {
        organizationId: o.id,
        description: 'طلب من قبل النموذج',
        classification: 'INTERNAL',
        channel: 'ENCRYPTED_EMAIL',
        requestedByUserId: sales.userId,
        slaDueAt: new Date(),
      },
    });
    expect(
      await o.refused('post', `${PATH}/${id}/ask`, officer, { note: WHY }),
    ).toBe('422 DATA_SHARING_HAS_NO_FORM');
    expect(
      await o.done<Share>('post', `${PATH}/${id}/approve`, officer, {}),
    ).toMatchObject({ isApproved: true, recipient: null, answers: [] });
  });

  it('is nobody’s without the code, and no other office’s', async () => {
    const share = await made();
    expect((await o.send('get', PATH, nobody)).status).toBe(403);
    expect(
      (await o.send('post', `${PATH}/${share.id}/approve`, sales, {})).status,
    ).toBe(403);
    expect(
      (await o.send('get', `${PATH}/${share.id}`, otherOfficer)).status,
    ).toBe(404);
    expect(await other.done<Share[]>('get', PATH, otherOfficer)).toEqual([]);
  });
});

describe('section 10 — the two figures of the quarter', () => {
  it('counts what was approved, over which way, in this office alone', async () => {
    const figures = () =>
      o.done<{ approved: number; secure: number; topGradeByPlainMail: number }>(
        'get',
        `${PATH}/channels`,
        officer,
      );
    const before = await figures();
    for (const over of [
      {},
      { classification: 'PUBLIC', channel: 'POSTAL_MAIL' },
    ]) {
      const { id } = await made(over);
      await o.done('post', `${PATH}/${id}/approve`, officer, {});
    }
    await made(); // Still waiting: not a share yet.
    expect(await figures()).toEqual({
      approved: before.approved + 2,
      secure: before.secure + 1,
      topGradeByPlainMail: 0,
    });
    expect(
      await other.done('get', `${PATH}/channels`, otherOfficer),
    ).toMatchObject({ approved: 0 });
  });
});
