import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { plantOfficeForms } from '@ibms/db';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { inspectWordForm } from '../src/modules/insurer/word-form/word-form-reader';
import { RfqService } from '../src/modules/rfq/rfq.service';
import { FilledFormRepository } from '../src/repositories/filled-form.repository';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  asAppRole,
  bearer,
  consentFor,
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpCompany,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { codeOf, PNG } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';

/**
 * CLOSING STAGE 1 — THE OFFICE'S FORMS AND WHAT IS FILLED IN THEM, OVER HTTP AND THE DATABASE
 * (OWNER DECISIONS 245, 249, 252).
 *
 * Two offices stand beside each other: one has its fourteen forms and works with them, the other holds the
 * same codes and is refused at every address of the first.
 */
const MANAGE = ['office-form.manage'] as const;
const FILL = [
  'office-application.read',
  'office-application.fill',
  'customer.update',
  'customer.all-owners.read',
] as const;
const TOP = 'customer.disability.manage';
const REASON = 'طلبت الشركة التأكد من الإقرار الصحي';
const HEALTH_WORDS = 'يتابع في عيادة القلب منذ عام 2019';

/** What the review screen sends back of each line of a form. */
const SENT = [
  'key',
  'kind',
  'label',
  'hint',
  'dataType',
  'options',
  'required',
  'hidden',
  'groupKey',
  'grade',
  'meaning',
  'doubtAnswered',
] as const;
interface Item {
  id: string;
  key: string;
  kind: string;
  label: string;
  hint: string | null;
  dataType: string | null;
  options: string[];
  required: boolean;
  hidden: boolean;
  groupKey: string | null;
  grade: string | null;
  gradeFloor: string | null;
  meaning: string | null;
  doubt: string | null;
  doubtAnswered: boolean;
}
type Sent = Pick<Item, (typeof SENT)[number]>;
const sent = (item: Item, over: Partial<Sent> = {}): Sent =>
  ({
    ...Object.fromEntries(SENT.map((name) => [name, item[name]])),
    ...over,
  }) as Sent;

interface Version {
  id: string;
  title: string;
  stamp: string;
  paperOnly: boolean;
  items: Item[];
}
interface Answer {
  value: string | null;
  masked: boolean;
  sealed: boolean;
  source: string;
  filledByName: string | null;
}
interface Filled {
  id: string;
  number: string;
  state: string;
  updatedAt: string;
  version: { id: string; version: number; isInUse: boolean };
  signedCopyNeedsReason: boolean;
  items: (Item & { answers: Answer[] })[];
  missing: { section: string | null; boxes: { id: string; label: string }[] }[];
  corrections: { itemId: string; meaning: string; needsReason: boolean }[];
  shares: { boxes: string[]; kind: string }[];
}
interface Use {
  insuranceLineId: string | null;
  officeInsuranceLineId: string | null;
  kinds: { kind: string; forms: { id: string; origin: string }[] }[];
}

let app: INestApplication<App>;
const RUN = runTag();
const OFFICE = `zz-c1f-${RUN}`;
const OTHER = `zz-c1g-${RUN}`;
const COMPANY = `zz-c1h-${RUN}`;
let manager: Actor;
let clerk: Actor;
/** Fills like the clerk and holds no code for what is medical. */
let plain: Actor;
let reader: Actor;
/** Reads the customer's file, and may not open what shows his number. */
let fileReader: Actor;
let stranger: Actor;
let customerId: string;
let otherCustomerId: string;
let insurerId: string;

const call = (
  method: 'get' | 'post' | 'put' | 'delete',
  path: string,
  as: Actor,
  body?: object,
) => {
  const req = request(app.getHttpServer())
    [method](path)
    .set(bearer(as.accessToken));
  return body === undefined ? req : req.send(body);
};
function ok<T>(res: { status: number; body: unknown }): T {
  expect(
    [200, 201],
    `${res.status} ${JSON.stringify(res.body).slice(0, 600)}`,
  ).toContain(res.status);
  return res.body as T;
}
const refused = (res: { status: number; body: unknown }) => [
  res.status,
  codeOf(res),
];
const file = (as: Actor, path: string, body: object) =>
  call('post', path, as, body)
    .buffer(true)
    .parse((res, done) => {
      const parts: Buffer[] = [];
      res.on('data', (c: Buffer) => parts.push(c));
      res.on('end', () => done(null, Buffer.concat(parts)));
    });
async function printed(as: Actor, id: string, body: object = {}) {
  const res = await file(as, `/application-forms/${id}/print`, {
    format: 'docx',
    ...body,
  });
  expect(res.status).toBe(200);
  return inspectWordForm(res.body as Buffer);
}
const text = (parts: Map<string, Buffer>, part = 'word/document.xml') =>
  parts.get(part)!.toString('utf8');

const lineId = async (code: string) =>
  (
    await rawPrisma.insuranceLine.findFirstOrThrow({
      where: { code },
      select: { id: true },
    })
  ).id;
const choices = async (as: Actor = clerk) =>
  ok<Use[]>(await call('get', '/application-forms/choices', as));
const offered = async (code: string, kind: string, as: Actor = clerk) => {
  const id = await lineId(code);
  return (
    (await choices(as))
      .find((l) => l.insuranceLineId === id)
      ?.kinds.find((k) => k.kind === kind)?.forms ?? []
  );
};
async function application(code: string, over: object = {}): Promise<Filled> {
  const [form] = await offered(code, 'NEW');
  return ok<Filled>(
    await call('post', '/application-forms', clerk, {
      customerId,
      insuranceLineId: await lineId(code),
      applicationKind: 'NEW',
      formId: form.id,
      another: true,
      ...over,
    }),
  );
}
const box = (form: Filled, meaning: string) => {
  const found = form.items.find((i) => i.meaning === meaning);
  if (!found)
    throw new Error(
      `no box means ${meaning}: ${form.items.map((i) => i.meaning).join(' ')}`,
    );
  return found;
};
const answer = (form: Filled, meaning: string) =>
  box(form, meaning).answers[0]?.value ?? null;
const save = (form: Filled, answers: object[], as: Actor = clerk) =>
  call('put', `/application-forms/${form.id}/answers`, as, {
    openedAt: form.updatedAt,
    answers,
  });
/** What a person would type into a box of this kind. */
function typed(i: Pick<Item, 'dataType' | 'options' | 'meaning'>): string {
  if (i.options.length > 0) return i.options[0];
  if (i.dataType === 'DATE') return '2026-05-01';
  if (i.dataType === 'TICK') return 'true';
  if (i.meaning === 'beneficiary.share') return '100';
  return i.dataType === 'NUMBER' ? '12' : 'إجابة';
}
async function fillWhatIsMissing(form: Filled): Promise<Filled> {
  const wanted = new Set(form.missing.flatMap((s) => s.boxes.map((b) => b.id)));
  if (wanted.size === 0) return form;
  return ok<Filled>(
    await save(
      form,
      form.items
        .filter((i) => wanted.has(i.id))
        .map((i) => ({ itemId: i.id, rows: [{ value: typed(i) }] })),
    ),
  );
}
/** The draft an upload or a copy left, as the review screen opens it. */
const draftOf = async (res: { status: number; body: unknown }) =>
  ok<Version>(
    await call(
      'get',
      `/office-forms/versions/${ok<{ versionId: string }>(res).versionId}`,
      manager,
    ),
  );
const review = (v: Version, items: Sent[], stamp = v.stamp) =>
  call('put', `/office-forms/versions/${v.id}`, manager, {
    title: v.title,
    stamp,
    items,
  });
const activated = (v: Pick<Version, 'id' | 'stamp'>, as: Actor = manager) =>
  call('post', `/office-forms/versions/${v.id}/activate`, as, {
    stamp: v.stamp,
  });
/** A file as the employee sends it, before the act that files it. */
const paperOf = async (name = 'paper.png', as: Actor = clerk) =>
  ok<{ id: string }>(
    await request(app.getHttpServer())
      .post('/papers')
      .set(bearer(as.accessToken))
      .attach('file', PNG, { filename: name, contentType: 'image/png' }),
  ).id;
/** A colleague's act lands between the check and the write of the next one. */
function meanwhile(
  method: 'move' | 'recordTransfer' | 'sign',
  act: () => Promise<void>,
): void {
  const rows = FilledFormRepository.prototype as unknown as Record<
    string,
    (...args: unknown[]) => Promise<unknown>
  >;
  const real = rows[method];
  const spy = vi.spyOn(rows, method).mockImplementationOnce(async function (
    this: unknown,
    ...args
  ) {
    spy.mockRestore();
    await act();
    return real.apply(this, args) as Promise<unknown>;
  });
}

/** A form of the office's beside the one that stands for this line, until it is put back. */
async function alsoOffered(code: string, versionId: string) {
  const { formId } = await rawPrisma.officeFormVersion.findUniqueOrThrow({
    where: { id: versionId },
  });
  const insuranceLineId = await lineId(code);
  const standing = (await offered(code, 'NEW')).map((f) => f.id);
  const use = async (formIds: string[]) => {
    ok(
      await call('put', '/office-forms/uses', manager, {
        insuranceLineId,
        applicationKind: 'NEW',
        formIds,
      }),
    );
  };
  await use([...standing, formId]);
  return { formId, restore: () => use(standing) };
}
const upload = (name: string, from: string) =>
  request(app.getHttpServer())
    .post('/office-forms/upload')
    .set(bearer(manager.accessToken))
    .field('name', name)
    .field('purpose', 'APPLICATION')
    .attach(
      'file',
      readFileSync(join(__dirname, 'fixtures/invented-forms', from)),
      from,
    );

beforeAll(async () => {
  app = await createTestApp();
  for (const id of [OFFICE, OTHER]) {
    await standUpOffice(id, id.toUpperCase());
    await plantOfficeForms(rawPrisma, id);
  }
  const person = async (office: string, codes: readonly string[], n: string) =>
    userIn(app, office, await roleWith(office, 'C1F', codes), n);
  manager = await person(OFFICE, MANAGE, 'manager');
  clerk = await person(
    OFFICE,
    [...FILL, TOP, 'rfq.read', 'rfq.insurer.update', 'needs-assessment.read'],
    'clerk',
  );
  plain = await person(OFFICE, FILL, 'plain');
  reader = await person(
    OFFICE,
    ['office-application.read', 'customer.all-owners.read'],
    'reader',
  );
  fileReader = await person(
    OFFICE,
    ['customer.360-view.read', 'customer.all-owners.read'],
    'file-reader',
  );
  stranger = await person(OTHER, [...MANAGE, ...FILL, TOP], 'stranger');
  const him = await rawPrisma.customer.create({
    data: {
      organizationId: OFFICE,
      customerType: 'INDIVIDUAL',
      legalName: `سامر الاختبار ${RUN}`,
      ownerUserId: clerk.userId,
      dateOfBirth: new Date('1985-03-14'),
      nationality: 'JO',
      currentAddress: 'عمّان، شارع الاختبار',
    },
  });
  customerId = him.id;
  const theirs = await rawPrisma.customer.create({
    data: {
      organizationId: OTHER,
      customerType: 'INDIVIDUAL',
      legalName: 'زبون مكتب آخر',
      ownerUserId: stranger.userId,
    },
  });
  otherCustomerId = theirs.id;
  insurerId = await insurerIn(OFFICE, `C1F insurer ${RUN}`, null);
}, 120_000);

afterAll(async () => {
  await removeGateFixture([OFFICE, OTHER, COMPANY]);
  await app.close();
});

describe('the four forms, each to its kind of insurance', () => {
  it('ties motor to motor, health to medical, life to life, and the rest to the general form', async () => {
    const forms = ok<
      { id: string; defaultKey: string | null; origin: string }[]
    >(await call('get', '/office-forms', manager));
    expect(forms.filter((f) => f.origin === 'DEFAULT')).toHaveLength(14);
    const nameOf = (id: string) => forms.find((f) => f.id === id)?.defaultKey;
    for (const [code, expected] of [
      ['MOTOR_COMPREHENSIVE', 'MOTOR'],
      ['MEDICAL_HEALTH', 'HEALTH'],
      ['LIFE_GROUP', 'LIFE'],
      ['PROPERTY_ALL_RISKS', 'GENERAL'],
    ] as const)
      for (const kind of ['NEW', 'RENEWAL', 'CHANGE'])
        expect(
          (await offered(code, kind)).map((f) => nameOf(f.id)),
          `${code} ${kind}`,
        ).toEqual([expected]);
    // The owner gave no paper for a cancellation: nothing is offered until the office adds its own.
    expect(await offered('MOTOR_COMPREHENSIVE', 'CANCELLATION')).toEqual([]);
  });

  it('gives a line the office added the general form until it is tied', async () => {
    const own = await rawPrisma.officeInsuranceLine.create({
      data: {
        organizationId: OFFICE,
        nameAr: `تأمين مخصّص ${RUN}`,
        nameEn: `Own ${RUN}`,
        canonicalAr: `تأمين مخصّص ${RUN}`,
        canonicalEn: `own ${RUN}`,
        category: 'GENERAL',
        createdByUserId: manager.userId,
      },
    });
    const line = (await choices()).find(
      (l) => l.officeInsuranceLineId === own.id,
    );
    const [general] = await offered('PROPERTY_ALL_RISKS', 'NEW');
    expect(line?.kinds.find((k) => k.kind === 'NEW')?.forms[0]?.id).toBe(
      general.id,
    );
  });
});

describe('an application', () => {
  let motor: Filled;

  it('opens with what the file holds, and asks only for the rest', async () => {
    motor = await application('MOTOR_COMPREHENSIVE', { another: undefined });
    expect(motor.number).toMatch(/^\d{4}\/\d+$/);
    expect(answer(motor, 'customer.name')).toBe(`سامر الاختبار ${RUN}`);
    expect(answer(motor, 'application.number')).toBe(motor.number);
    expect(box(motor, 'customer.name').answers[0].source).toBe('FILE');
    expect(motor.missing.length).toBeGreaterThan(0);
    const again = await call('post', '/application-forms', clerk, {
      customerId,
      insuranceLineId: await lineId('MOTOR_COMPREHENSIVE'),
      applicationKind: 'NEW',
      formId: (await offered('MOTOR_COMPREHENSIVE', 'NEW'))[0].id,
    });
    expect(refused(again)).toEqual([409, 'APPLICATION_DRAFT_ALREADY_OPEN']);
  });

  it('keeps a draft with boxes missing, says who wrote what, and stops only the sending', async () => {
    const { id: itemId } = box(motor, 'vehicle.chassis');
    const saved = ok<Filled>(
      await save(motor, [{ itemId, rows: [{ value: 'JTDBR32E720123456' }] }]),
    );
    const [written] = box(saved, 'vehicle.chassis').answers;
    expect(written).toMatchObject({
      value: 'JTDBR32E720123456',
      source: 'TYPED',
    });
    expect(written.filledByName).toBeTruthy();
    const path = `/application-forms/${motor.id}/complete`;
    expect(refused(await call('post', path, clerk))).toEqual([
      422,
      'APPLICATION_NOT_WHOLE',
    ]);
    // The draft as it was first opened: another save came in between.
    expect(
      refused(await save(motor, [{ itemId, rows: [{ value: 'X' }] }])),
    ).toEqual([409, 'APPLICATION_CHANGED_MEANWHILE']);
    motor = saved;
  });

  it('refuses an answer its box cannot hold', async () => {
    const date = motor.items.find(
      (i) => i.dataType === 'DATE' && i.groupKey === null,
    )!;
    expect(
      refused(
        await save(motor, [
          { itemId: date.id, rows: [{ value: '31/02/2026' }] },
        ]),
      ),
    ).toEqual([422, 'FORM_ANSWER_NOT_A_DAY']);
  });

  it('offers to correct the file, and corrects it through the file’s own rules', async () => {
    const birth = box(motor, 'customer.birthDate').id;
    const mobile = box(motor, 'customer.mobile').id;
    motor = ok<Filled>(
      await save(motor, [
        { itemId: birth, rows: [{ value: '1985-04-14' }] },
        { itemId: mobile, rows: [{ value: '0791234567' }] },
      ]),
    );
    expect(motor.corrections.map((c) => c.meaning).sort()).toEqual([
      'customer.birthDate',
      'customer.mobile',
    ]);
    const path = `/application-forms/${motor.id}/file-corrections`;
    expect(
      refused(await call('post', path, clerk, { itemIds: [birth] })),
    ).toEqual([422, 'APPLICATION_FILE_CORRECTION_NEEDS_REASON']);
    motor = ok<Filled>(
      await call('post', path, clerk, {
        itemIds: [birth, mobile],
        reason: 'الهوية الأصلية تحمل هذا التاريخ',
      }),
    );
    expect(motor.corrections).toEqual([]);
    const row = await rawPrisma.customer.findUniqueOrThrow({
      where: { id: customerId },
    });
    expect(row.dateOfBirth?.toISOString().slice(0, 10)).toBe('1985-04-14');
    expect(row.contactPhoneEnc).not.toBeNull();
  });

  it('corrects the whole of the file or nothing of it', async () => {
    const mobile = box(motor, 'customer.mobile').id;
    const national = box(motor, 'customer.nationalNumber').id;
    motor = ok<Filled>(
      await save(motor, [
        { itemId: mobile, rows: [{ value: '0799999999' }] },
        { itemId: national, rows: [{ value: '12345' }] },
      ]),
    );
    const held = () =>
      rawPrisma.customer.findUniqueOrThrow({
        where: { id: customerId },
        select: { contactPhoneEnc: true, nationalIdEnc: true },
      });
    const before = await held();
    const res = await call(
      'post',
      `/application-forms/${motor.id}/file-corrections`,
      clerk,
      { itemIds: [mobile, national] },
    );
    expect(res.status).toBe(422);
    expect(await held()).toEqual(before);
    motor = ok<Filled>(
      await save(motor, [
        { itemId: mobile, rows: [{ value: '0791234567' }] },
        { itemId: national, rows: [{ value: '9851012345' }] },
      ]),
    );
  });

  it('is finished, printed on its paper, signed, and then closed to every change', async () => {
    motor = await fillWhatIsMissing(motor);
    expect(motor.missing).toEqual([]);
    const path = `/application-forms/${motor.id}`;
    motor = ok<Filled>(await call('post', `${path}/complete`, clerk));
    expect(motor.state).toBe('COMPLETE');
    const paper = text(await printed(clerk, motor.id));
    expect(paper).toContain('JTDBR32E720123456');
    expect(paper).toContain(`سامر الاختبار ${RUN}`);
    const pdf = await file(clerk, `${path}/print`, {});
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');

    const scan = await request(app.getHttpServer())
      .post('/papers')
      .set(bearer(clerk.accessToken))
      .attach('file', PNG, {
        filename: 'signed.png',
        contentType: 'image/png',
      });
    motor = ok<Filled>(
      await call('post', `${path}/signed`, clerk, {
        paperId: ok<{ id: string }>(scan).id,
      }),
    );
    expect(motor.state).toBe('SIGNED');
    const { id: itemId } = box(motor, 'vehicle.chassis');
    expect(
      refused(await save(motor, [{ itemId, rows: [{ value: 'Z' }] }])),
    ).toEqual([409, 'APPLICATION_IS_NOT_A_DRAFT']);
    // The signature on the paper is no consent in the system.
    expect(await rawPrisma.consentRecord.count({ where: { customerId } })).toBe(
      0,
    );
  });

  it('goes to a company only with his consent for that company, and the list marks it', async () => {
    const path = `/application-forms/${motor.id}/share`;
    expect(refused(await call('post', path, clerk, { insurerId }))).toEqual([
      409,
      'APPLICATION_SHARE_NEEDS_CONSENT',
    ]);
    await consentFor(OFFICE, customerId, insurerId);
    expect((await file(clerk, path, { insurerId })).status).toBe(200);
    const open = ok<Filled>(
      await call('get', `/application-forms/${motor.id}`, reader),
    );
    expect(open.shares).toHaveLength(1);
    expect(open.shares[0].kind).toBe('APPLICATION_FORM');
    expect(open.shares[0].boxes.length).toBeGreaterThan(5);
    const list = async (q: string) =>
      ok<{ items: { id: string; shared: boolean }[]; total: number }>(
        await call('get', `/application-forms?${q}`, reader),
      );
    expect((await list('shared=yes')).items).toEqual([
      expect.objectContaining({ id: motor.id, shared: true }),
    ]);
    expect((await list('shared=no')).items.map((i) => i.id)).not.toContain(
      motor.id,
    );
    expect((await list('applicationKind=RENEWAL')).total).toBe(0);
  });
});

describe('two people at one application', () => {
  it('is not finished over what a colleague wrote after it was checked', async () => {
    const mine = await fillWhatIsMissing(
      await application('MOTOR_COMPREHENSIVE'),
    );
    const required = mine.items.find(
      (i) =>
        i.required && i.dataType === 'TEXT' && i.answers[0]?.source === 'TYPED',
    )!;
    meanwhile('move', async () => {
      ok(await save(mine, [{ itemId: required.id, rows: [] }], plain));
    });
    const path = `/application-forms/${mine.id}`;
    expect(refused(await call('post', `${path}/complete`, clerk))).toEqual([
      409,
      'APPLICATION_CHANGED_MEANWHILE',
    ]);
    expect(ok<Filled>(await call('get', path, clerk)).state).toBe('DRAFT');
  });

  it('is handed to no company once it was opened for correction, nor opened once it was handed over', async () => {
    const mine = await fillWhatIsMissing(
      await application('MOTOR_COMPREHENSIVE'),
    );
    const path = `/application-forms/${mine.id}`;
    const finish = () => call('post', `${path}/complete`, clerk);
    const reopen = () => call('post', `${path}/reopen`, clerk);
    ok(await finish());
    meanwhile('recordTransfer', async () => {
      ok(await reopen());
    });
    const share = () => call('post', `${path}/share`, clerk, { insurerId });
    expect(refused(await share())).toEqual([
      409,
      'APPLICATION_CHANGED_MEANWHILE',
    ]);
    const open = ok<Filled>(await call('get', path, clerk));
    expect([open.state, open.shares]).toEqual(['DRAFT', []]);
    ok(await finish());
    expect((await share()).status).toBe(200);
    expect(refused(await reopen())).toEqual([
      409,
      'APPLICATION_WAS_SENT_TO_A_COMPANY',
    ]);
    expect(ok<Filled>(await call('get', path, clerk)).state).toBe('COMPLETE');
  });
});

describe('a paper attached to his application', () => {
  it('is no name on his file, and once taken off is one of his own papers, except a medical one', async () => {
    const line = (key: string, kind: string, label: string) => ({
      key,
      kind,
      label,
      grade: 'HIGHLY_CONFIDENTIAL',
      ...(kind === 'FIELD' ? { dataType: 'TEXT' } : {}),
    });
    const made = await draftOf(
      await call('post', '/office-forms/built', manager, {
        name: `بأوراق ${RUN}`,
        purpose: 'APPLICATION',
        title: `بأوراق ${RUN}`,
        items: [
          line('a001', 'ATTACHMENT', 'صورة الهوية'),
          line('a002', 'ATTACHMENT', 'تقرير طبي'),
          line('a003', 'FIELD', 'هل تعاني من مرض مزمن'),
        ],
      }),
    );
    ok(await activated(made));
    const code = 'PROPERTY_ALL_RISKS';
    const { formId, restore } = await alsoOffered(code, made.id);
    const mine = await application(code, { formId });
    await restore();
    const at = `/application-forms/${mine.id}`;
    const takenOff = async (label: string, name: string) => {
      const paperId = await paperOf(name);
      const { id: itemId } = mine.items.find((i) => i.label === label)!;
      ok(await call('post', `${at}/attachments`, clerk, { itemId, paperId }));
      expect(await onHisFile()).not.toContain(name);
      const { id } = await rawPrisma.filledFormAnswer.findFirstOrThrow({
        where: { documentId: paperId },
      });
      ok(await call('delete', `${at}/attachments/${id}`, clerk));
      return paperId;
    };
    const onHisFile = async () =>
      ok<{ fileName: string }[]>(
        await call('get', `/customers/${customerId}/documents`, fileReader),
      ).map((d) => d.fileName);
    const card = await takenOff('صورة الهوية', `هوية ${RUN}.png`);
    expect(await onHisFile()).toContain(`هوية ${RUN}.png`);
    // Nobody has said yet what it is, so it opens as an identity paper does.
    const his = `/customers/${customerId}/documents/${card}`;
    expect((await call('get', `${his}/content`, fileReader)).status).toBe(403);
    await takenOff('تقرير طبي', `تقرير القلب ${RUN}.png`);
    expect(await onHisFile()).not.toContain(`تقرير القلب ${RUN}.png`);

    // Nothing is answered here, and the print may still be filled by hand before he signs it.
    ok(await call('post', `${at}/complete`, clerk));
    ok(
      await call('post', `${at}/signed`, clerk, {
        paperId: await paperOf(`موقّع ${RUN}.png`),
      }),
    );
    const { signedDocument } = await rawPrisma.filledForm.findUniqueOrThrow({
      where: { id: mine.id },
      include: { signedDocument: true },
    });
    expect(signedDocument?.classification).toBe('HIGHLY_CONFIDENTIAL');
    expect(refused(await call('post', `${at}/signed/open`, plain, {}))).toEqual(
      [403, 'FORM_TOP_GRADE_NEEDS_PERMISSION'],
    );
    expect(await onHisFile()).not.toContain(`موقّع ${RUN}.png`);
  });
});

describe('the application of a customer whose file is blocked', () => {
  it('is read, printed and opened by whoever opened his file today, and by nobody before that', async () => {
    const keeper = await userIn(
      app,
      OFFICE,
      await roleWith(OFFICE, 'C1F_KEEPER', [
        ...FILL,
        TOP,
        'retention.archive.retrieve',
      ]),
      'keeper',
    );
    const gone = await rawPrisma.customer.create({
      data: {
        organizationId: OFFICE,
        customerType: 'INDIVIDUAL',
        legalName: `انتهت علاقته ${RUN}`,
        ownerUserId: clerk.userId,
      },
    });
    const draft = await application('MEDICAL_HEALTH', { customerId: gone.id });
    const top = draft.items.find(
      (i) => i.grade === 'HIGHLY_CONFIDENTIAL' && i.dataType === 'LONG_TEXT',
    )!;
    ok(
      await save(draft, [{ itemId: top.id, rows: [{ value: HEALTH_WORDS }] }]),
    );
    const card = draft.items.find((i) => i.kind === 'ATTACHMENT')!;
    const at = `/application-forms/${draft.id}`;
    ok(
      await call('post', `${at}/attachments`, clerk, {
        itemId: card.id,
        paperId: await paperOf(),
      }),
    );
    const { id: answerId } = await rawPrisma.filledFormAnswer.findFirstOrThrow({
      where: { filledFormId: draft.id, documentId: { not: null } },
    });
    const opportunity = await rawPrisma.opportunity.create({
      data: {
        organizationId: OFFICE,
        customerId: gone.id,
        status: 'CLOSED_LOST',
      },
    });
    await rawPrisma.policy.create({
      data: {
        organizationId: OFFICE,
        customerId: gone.id,
        opportunityId: opportunity.id,
        insurerId,
        insuranceLine: 'Medical',
        policyNumber: `C1F-OLD-${RUN}`,
        requestedPremium: '100.000',
        placedByUserId: clerk.userId,
        status: 'EXPIRED',
        expiryDate: new Date(Date.now() - 365 * 86_400_000),
      },
    });
    await rawPrisma.$queryRawUnsafe(
      `SELECT "refresh_customer_blocks"($1)`,
      OFFICE,
    );
    const readings = [
      [`${at}/print`, { reason: REASON }],
      [`${at}/open`, { reason: REASON }],
      [`${at}/attachments/${answerId}/open`, { reason: REASON }],
    ] as const;
    for (const [path, body] of readings)
      expect(refused(await call('post', path, keeper, body)), path).toEqual([
        409,
        'RECORD_IS_BLOCKED',
      ]);
    ok(
      await call('post', `/blocked-records/${gone.id}/open`, keeper, {
        basis: 'JUDICIAL_REQUEST',
        reason: REASON,
      }),
    );
    for (const [path, body] of readings) {
      expect((await call('post', path, keeper, body)).status, path).toBe(200);
      // Opened for whoever opened it, and for nobody else.
      expect(refused(await call('post', path, clerk, body)), path).toEqual([
        409,
        'RECORD_IS_BLOCKED',
      ]);
    }
    // And it is still written on by nobody, and handed to no company.
    for (const [path, body] of [
      [`${at}/share`, { insurerId }],
      [`${at}/complete`, undefined],
    ] as const)
      expect(refused(await call('post', path, keeper, body)), path).toEqual([
        409,
        'BLOCKED_RECORD_IS_NOT_CHANGED',
      ]);
  });
});

describe('opened from his policy', () => {
  it('offers only the forms of the policy’s own insurance, and takes its customer and its insurance', async () => {
    const opportunity = await rawPrisma.opportunity.create({
      data: { organizationId: OFFICE, customerId },
    });
    const motor = await lineId('MOTOR_COMPREHENSIVE');
    const policy = await rawPrisma.policy.create({
      data: {
        organizationId: OFFICE,
        customerId,
        opportunityId: opportunity.id,
        insurerId,
        insuranceLine: 'Motor Comprehensive',
        insuranceLineId: motor,
        policyNumber: `C1F-${RUN}`,
        requestedPremium: '100.000',
        placedByUserId: clerk.userId,
        expiryDate: new Date('2099-01-01'),
      },
    });
    const from = `/application-forms/choices?policyId=${policy.id}`;
    const uses = ok<Use[]>(await call('get', from, clerk));
    expect(uses.map((u) => u.insuranceLineId)).toEqual([motor]);
    expect((await call('get', from, stranger)).status).toBe(404);
    const change = uses[0].kinds.find((k) => k.kind === 'CHANGE')!;
    const made = ok<
      Filled & { customer: { id: string }; policy: { policyNumber: string } }
    >(
      await call('post', '/application-forms', clerk, {
        policyId: policy.id,
        applicationKind: 'CHANGE',
        formId: change.forms[0].id,
      }),
    );
    expect(made.customer.id).toBe(customerId);
    expect(made.policy.policyNumber).toBe(`C1F-${RUN}`);
  });
});

describe('what a form says of his health', () => {
  let health: Filled;
  let sealedId: string;

  it('is sealed in the database, and never on a screen, a list or the audit trail', async () => {
    health = await application('MEDICAL_HEALTH');
    sealedId = health.items.find(
      (i) => i.grade === 'HIGHLY_CONFIDENTIAL' && i.dataType === 'LONG_TEXT',
    )!.id;
    health = ok<Filled>(
      await save(health, [
        { itemId: sealedId, rows: [{ value: HEALTH_WORDS }] },
      ]),
    );
    expect(
      health.items.find((i) => i.id === sealedId)!.answers[0],
    ).toMatchObject({ value: null, sealed: true });
    const row = await rawPrisma.filledFormAnswer.findFirstOrThrow({
      where: { filledFormId: health.id, itemId: sealedId },
    });
    expect(row.value).toBeNull();
    expect(row.valueEnc).not.toContain('عيادة');
    const everywhere = JSON.stringify([
      ok(await call('get', `/application-forms/${health.id}`, clerk)),
      ok(await call('get', '/application-forms', clerk)),
      await rawPrisma.auditLogEntry.findMany({
        where: { organizationId: OFFICE },
      }),
    ]);
    expect(everywhere).not.toContain('يتابع في عيادة');
  });

  it('is opened by module 3’s code and a written reason, and the opening is recorded', async () => {
    const path = `/application-forms/${health.id}/open`;
    expect(
      refused(await call('post', path, plain, { reason: REASON })),
    ).toEqual([403, 'FORM_TOP_GRADE_NEEDS_PERMISSION']);
    expect((await call('post', path, clerk, { reason: 'قصير' })).status).toBe(
      400,
    );
    const opened = ok<{ answers: object[] }>(
      await call('post', path, clerk, { reason: REASON }),
    );
    expect(opened.answers).toEqual([
      { itemId: sealedId, rowIndex: 0, value: HEALTH_WORDS },
    ]);
    const trace = await rawPrisma.auditLogEntry.findFirstOrThrow({
      where: { entityId: health.id, isSensitiveDataAccess: true },
    });
    expect(trace.userId).toBe(clerk.userId);
  });

  it('is left empty on a print without the reason, and stands on one with it', async () => {
    expect(text(await printed(clerk, health.id))).not.toContain(HEALTH_WORDS);
    expect(text(await printed(clerk, health.id, { reason: REASON }))).toContain(
      HEALTH_WORDS,
    );
  });

  it('keeps what is sealed when the rest is saved by somebody who may not open it', async () => {
    health = ok<Filled>(
      await save(
        health,
        [
          { itemId: sealedId, rows: [{ keepFrom: 0 }] },
          {
            itemId: box(health, 'customer.name').id,
            rows: [{ value: 'اسم آخر' }],
          },
        ],
        plain,
      ),
    );
    const opened = ok<{ answers: { value: string }[] }>(
      await call('post', `/application-forms/${health.id}/open`, clerk, {
        reason: REASON,
      }),
    );
    expect(opened.answers[0].value).toBe(HEALTH_WORDS);
  });
});

/** DECISION 245, PART 1 ITEM 4. */
describe('what he answered goes on with the work', () => {
  const HIS_PILLS = 'حبوب يومية للضغط';
  let nth = 0;

  /** A request for this line, with one company on it: with a form of its own, or with none. */
  async function asked(
    code: string,
    boxes: { fieldKey: string; labelAr: string; dataType: string }[] | null,
    onThePortal: string | null = null,
  ) {
    const insuranceLineId = await lineId(code);
    nth += 1;
    const company = await insurerIn(
      OFFICE,
      `C1F ${code} ${nth} ${RUN}`,
      onThePortal,
    );
    await consentFor(OFFICE, customerId, company);
    const template =
      boxes === null
        ? null
        : await rawPrisma.officeInsurerFormTemplate.create({
            data: {
              organizationId: OFFICE,
              insurerId: company,
              insuranceLineId,
              createdByUserId: clerk.userId,
              fields: {
                create: boxes.map((b, i) => ({
                  organizationId: OFFICE,
                  displayOrder: i,
                  fieldKey: b.fieldKey,
                  labelAr: b.labelAr,
                  dataType: b.dataType as 'TEXT',
                })),
              },
            },
          });
    const opportunity = await rawPrisma.opportunity.create({
      data: { organizationId: OFFICE, customerId },
    });
    const rfq = await rawPrisma.rFQ.create({
      data: {
        organizationId: OFFICE,
        opportunityId: opportunity.id,
        insuranceLine: code,
        insuranceLineId,
        followUpThresholdDays: 5,
        issuedByUserId: clerk.userId,
        insurerSubmissions: {
          create: {
            organizationId: OFFICE,
            insurerId: company,
            formTemplateId: template?.id ?? null,
          },
        },
      },
      include: { insurerSubmissions: true },
    });
    return {
      opportunityId: opportunity.id,
      path: `/rfq-insurers/${rfq.insurerSubmissions[0].id}`,
    };
  }
  const rfqOf = async (path: string) =>
    (
      await rawPrisma.rFQInsurer.findUniqueOrThrow({
        where: { id: path.split('/')[2] },
      })
    ).rfqId;
  interface LineForm {
    source: string;
    prefilled: Record<string, string>;
    answers: Record<string, string>;
    sealed: string[];
    application: { id: string; number: string; state: string } | null;
  }
  const lineForm = async (path: string, as = clerk) =>
    ok<LineForm>(await call('get', `${path}/form`, as));
  const wordOf = async (path: string, reason?: string) => {
    const res =
      reason === undefined
        ? await call('get', `${path}/package`, clerk)
            .buffer(true)
            .parse((r, done) => {
              const parts: Buffer[] = [];
              r.on('data', (c: Buffer) => parts.push(c));
              r.on('end', () => done(null, Buffer.concat(parts)));
            })
        : await file(clerk, `${path}/package`, { reason });
    expect(res.status).toBe(200);
    return text(inspectWordForm(res.body as Buffer));
  };

  it('into the company’s own form, by the same words or the same meaning, and never what is medical', async () => {
    let health = await application('MEDICAL_HEALTH');
    const medication = box(health, 'health.medication');
    health = ok<Filled>(
      await save(health, [
        {
          itemId: box(health, 'cover.start').id,
          rows: [{ value: '2027-02-01' }],
        },
        { itemId: medication.id, rows: [{ value: medication.options[0] }] },
      ]),
    );
    const { path } = await asked('MEDICAL_HEALTH', [
      { fieldKey: 'his_name', labelAr: 'اسم المؤمن له', dataType: 'TEXT' },
      {
        fieldKey: 'from',
        labelAr: box(health, 'cover.start').label,
        dataType: 'DATE',
      },
      { fieldKey: 'pills', labelAr: medication.label, dataType: 'TEXT' },
      { fieldKey: 'unknown', labelAr: 'سؤال لا يسأله الطلب', dataType: 'TEXT' },
    ]);
    const open = await lineForm(path);
    expect(open.source).toBe('INSURER_FORM');
    expect(open.application).toMatchObject({
      id: health.id,
      number: health.number,
      state: 'DRAFT',
    });
    // What is not finished goes to no company, on its own form either.
    expect(open.prefilled).not.toHaveProperty('from');
    expect(open.sealed).toEqual([]);
    expect(await wordOf(path, REASON)).not.toContain(medication.options[0]);

    health = await fillWhatIsMissing(health);
    ok(await call('post', `/application-forms/${health.id}/complete`, clerk));
    const finished = await lineForm(path);
    expect(finished.application?.state).toBe('COMPLETE');
    expect(finished.prefilled).toMatchObject({ from: '2027-02-01' });
    expect(Object.keys(finished.prefilled)).not.toContain('unknown');
    expect(finished.sealed).toEqual(['pills']);
    expect(await wordOf(path)).not.toContain(medication.options[0]);
    expect(await wordOf(path, REASON)).toContain(medication.options[0]);
  });

  it('and a medical answer typed straight into the company’s form is kept as closed', async () => {
    const { path } = await asked('LIFE_INDIVIDUAL', [
      { fieldKey: 'pills', labelAr: 'هل يتناول أدوية؟', dataType: 'TEXT' },
      { fieldKey: 'work', labelAr: 'مكان العمل', dataType: 'TEXT' },
    ]);
    const put = (answers: object) =>
      call('put', `${path}/form`, clerk, { answers });
    const saved = ok<LineForm>(await put({ pills: HIS_PILLS, work: 'مصنع' }));
    expect(saved.answers).toEqual({ work: 'مصنع' });
    expect(saved.sealed).toEqual(['pills']);
    const row = await rawPrisma.rFQInsurer.findUniqueOrThrow({
      where: { id: path.split('/')[2] },
    });
    expect(JSON.stringify(row.formAnswers)).not.toContain('حبوب');
    // Saved again without it: what was not on the screen is not taken away.
    ok(await put({ work: 'مكتب' }));
    expect(await wordOf(path)).not.toContain(HIS_PILLS);
    expect(await wordOf(path, REASON)).toContain(HIS_PILLS);
    expect(
      refused(
        await call('post', `${path}/package`, plain, { reason: REASON }),
      )[0],
    ).toBe(403);
    expect(ok<LineForm>(await put({ pills: '' })).sealed).toEqual([]);
  });

  it('a company with no form of its own receives the office’s, once it is finished', async () => {
    const { path, opportunityId } = await asked('MOTOR_COMPREHENSIVE', null);
    let mine = await application('MOTOR_COMPREHENSIVE', { opportunityId });
    mine = ok<Filled>(
      await save(mine, [
        {
          itemId: box(mine, 'vehicle.chassis').id,
          rows: [{ value: 'JT-TEST-0001' }],
        },
        { itemId: box(mine, 'vehicle.make').id, rows: [{ value: 'تويوتا' }] },
      ]),
    );
    const before = await lineForm(path);
    expect(before.source).toBe('OFFICE_FORM');
    expect(before.application).toMatchObject({ id: mine.id, state: 'DRAFT' });
    expect(JSON.stringify(before.prefilled)).not.toContain('تويوتا');

    mine = await fillWhatIsMissing(mine);
    mine = ok<Filled>(
      await call('post', `/application-forms/${mine.id}/complete`, clerk),
    );
    const after = await lineForm(path);
    expect(after.source).toBe('OFFICE_APPLICATION');
    const word = await wordOf(path);
    expect(word).toContain('JT-TEST-0001');
    expect(word).toContain(mine.number);

    ok(await call('post', `${path}/mark-sent`, clerk, {}));
    const open = ok<Filled & { shares: { boxes: string[] }[] }>(
      await call('get', `/application-forms/${mine.id}`, reader),
    );
    expect(open.shares).toHaveLength(1);
    expect(open.shares[0].boxes).toContain(box(mine, 'vehicle.chassis').label);
    // A newer application of his does not change what was sent.
    await application('MOTOR_COMPREHENSIVE', { opportunityId });
    expect((await lineForm(path)).application?.id).toBe(mine.id);

    // And what went is not opened for correction: a correction is a new application.
    expect(
      refused(
        await call('post', `/application-forms/${mine.id}/reopen`, clerk),
      ),
    ).toEqual([409, 'APPLICATION_WAS_SENT_TO_A_COMPANY']);
  });

  it('a request opened for correction while it is being sent stays unsent', async () => {
    const { path, opportunityId } = await asked('MOTOR_COMPREHENSIVE', null);
    const mine = await fillWhatIsMissing(
      await application('MOTOR_COMPREHENSIVE', { opportunityId }),
    );
    const at = `/application-forms/${mine.id}`;
    ok(await call('post', `${at}/complete`, clerk));
    const rfqs = app.get(RfqService);
    const real = rfqs.markInsurerSent.bind(
      rfqs,
    ) as RfqService['markInsurerSent'];
    vi.spyOn(rfqs, 'markInsurerSent').mockImplementationOnce(
      async (...args) => {
        ok(await call('post', `${at}/reopen`, clerk));
        return real(...args);
      },
    );
    expect(refused(await call('post', `${path}/mark-sent`, clerk, {}))).toEqual(
      [409, 'RFQ_APPLICATION_REOPENED_MEANWHILE'],
    );
    const row = await rawPrisma.rFQInsurer.findUniqueOrThrow({
      where: { id: path.split('/')[2] },
    });
    expect(row.status).toBe('READY_TO_SEND');
  });

  it('a request for a price takes no application for a change, nor one of another opportunity', async () => {
    const line = 'MARINE_CARGO';
    const { path, opportunityId } = await asked(line, null);
    const shown = async () => (await lineForm(path)).application?.id ?? null;
    const other = await rawPrisma.opportunity.create({
      data: { organizationId: OFFICE, customerId },
    });
    await application(line, { opportunityId: other.id });
    expect(await shown()).toBeNull();
    const [change] = await offered(line, 'CHANGE');
    await application(line, {
      opportunityId,
      applicationKind: 'CHANGE',
      formId: change.id,
    });
    expect(await shown()).toBeNull();
    const loose = await application(line);
    expect(await shown()).toBe(loose.id);
    const his = await application(line, { opportunityId });
    await application(line);
    expect(await shown()).toBe(his.id);
  });

  it('a form filled by hand goes as its signed copy, and never as the empty paper', async () => {
    const scan = await draftOf(await upload(`ورقة ${RUN}`, 'scanned-form.pdf'));
    ok(await activated(scan));
    const line = 'PROPERTY_ALL_RISKS';
    const { formId, restore } = await alsoOffered(line, scan.id);
    const { path, opportunityId } = await asked(line, null);
    const paper = await application(line, {
      opportunityId,
      formId,
    });
    const at = `/application-forms/${paper.id}`;
    const share = (body: object, as = clerk) =>
      file(as, `${at}/share`, { insurerId, ...body });
    const none = await call('post', `${at}/share`, clerk, {
      insurerId,
      reason: REASON,
    });
    expect(refused(none)).toEqual([409, 'APPLICATION_HAS_NO_SIGNED_COPY']);
    expect((await lineForm(path)).source).toBe('OFFICE_FORM');

    // Signed by a colleague while it was open: a refusal by its name, and the paper stays free.
    meanwhile('sign', async () => {
      ok(
        await call('post', `${at}/signed`, clerk, {
          paperId: await paperOf('الموقّع.png'),
        }),
      );
    });
    const late = await paperOf('متأخر.png', plain);
    expect(
      refused(await call('post', `${at}/signed`, plain, { paperId: late })),
    ).toEqual([409, 'APPLICATION_CHANGED_MEANWHILE']);
    expect(
      await rawPrisma.document.findUniqueOrThrow({ where: { id: late } }),
    ).toMatchObject({ customerId: null });

    // It may say anything about him, so it is kept and opened as the strictest.
    const signed = ok<Filled>(await call('get', at, clerk));
    expect(signed.signedCopyNeedsReason).toBe(true);
    const row = await rawPrisma.filledForm.findUniqueOrThrow({
      where: { id: paper.id },
      include: { signedDocument: true },
    });
    expect(row.signedDocument?.classification).toBe('HIGHLY_CONFIDENTIAL');
    expect(refused(await call('post', `${at}/signed/open`, plain, {}))).toEqual(
      [403, 'FORM_TOP_GRADE_NEEDS_PERMISSION'],
    );
    expect((await call('post', `${at}/signed/open`, clerk, {})).status).toBe(
      400,
    );

    expect(
      (await call('post', `${at}/share`, clerk, { insurerId })).status,
    ).toBe(400);
    expect((await share({ reason: REASON }, plain)).status).toBe(403);
    const handed = await share({ reason: REASON });
    expect(handed.status).toBe(200);
    expect(handed.headers['content-type']).toContain('image/png');
    expect(PNG.equals(handed.body as Buffer)).toBe(true);
    const { shares } = ok<Filled>(await call('get', at, clerk));
    expect(shares.map((s) => s.boxes)).toEqual([[`ورقة ${RUN}`]]);

    // With a request for quotes the same: one file, with its own kind, and only with the reason.
    const [ready] = ok<{ lines: { signedPaper: boolean }[] }>(
      await call('get', `/rfqs/${await rfqOf(path)}/send-readiness`, clerk),
    ).lines;
    expect(ready.signedPaper).toBe(true);
    expect((await call('get', `${path}/package`, clerk)).status).toBe(400);
    const packed = await file(clerk, `${path}/package`, { reason: REASON });
    expect(packed.status).toBe(200);
    expect(packed.headers['content-type']).toContain('image/png');
    expect(packed.headers['content-disposition']).toContain('.png');
    expect(PNG.equals(packed.body as Buffer)).toBe(true);

    // The portal carries answers and no papers: it says so, and nothing is sent empty.
    await standUpCompany(COMPANY, `شركة البوابة ${RUN}`, `Portal ${RUN}`);
    const portal = await asked(line, null, COMPANY);
    const another = await application(line, {
      opportunityId: portal.opportunityId,
      formId,
    });
    ok(
      await call('post', `/application-forms/${another.id}/signed`, clerk, {
        paperId: await paperOf(),
      }),
    );
    expect(
      refused(await call('post', `/rfq-gate${portal.path}/send`, clerk)),
    ).toEqual([409, 'GATE_TAKES_NO_SIGNED_PAPER']);
    await restore();
  });

  it('into the needs assessment, and only what has not ended counts as insured now', async () => {
    const profile = await rawPrisma.riskProfile.create({
      data: { organizationId: OFFICE, customerId, siteLabel: 'المنزل' },
    });
    const mine = await application('MOTOR_COMPREHENSIVE');
    const ends = jordanDay(30);
    ok(
      await save(mine, [
        { itemId: box(mine, 'vehicle.make').id, rows: [{ value: 'كيا' }] },
        { itemId: box(mine, 'vehicle.year').id, rows: [{ value: '2021' }] },
        { itemId: box(mine, 'previous.endedOn').id, rows: [{ value: ends }] },
        {
          itemId: box(mine, 'previous.insurer').id,
          rows: [{ value: 'شركة سابقة' }],
        },
        {
          itemId: box(mine, 'previous.claimsCount').id,
          rows: [{ value: '0' }],
        },
      ]),
    );
    const read = async (as: Actor) =>
      (
        await call(
          'get',
          `/needs-assessments/questionnaire?riskProfileId=${profile.id}`,
          as,
        )
      ).body as { fromApplication: { number: string; answers: object } | null };
    expect((await read(clerk)).fromApplication).toMatchObject({
      number: mine.number,
      answers: {
        wantsToInsure: ['vehicle'],
        vehicleTypeAndYear: 'كيا، 2021',
        hasCurrentInsurance: true,
        currentInsurerName: 'شركة سابقة',
        currentInsuranceEndsOn: ends,
        claimedInLastThreeYears: false,
      },
    });
  });
});

describe('the office’s own copy', () => {
  it('is reworded as a new version, and what was filled keeps the version it was made on', async () => {
    const before = await application('PROPERTY_ALL_RISKS');
    const [general] = await offered('PROPERTY_ALL_RISKS', 'NEW');
    const draft = await draftOf(
      await call('post', `/office-forms/${general.id}/versions`, manager),
    );
    const items = draft.items.map((i) => sent(i));
    const field = items.find((i) => i.kind === 'FIELD')!;
    field.label = 'سؤال بصيغة المكتب';
    items.push({
      ...field,
      key: 'a001',
      label: 'سؤال أضافه المكتب',
      dataType: 'TEXT',
      options: [],
      meaning: null,
      grade: 'INTERNAL',
    });
    const saved = ok<Version>(await review(draft, items));
    expect(saved.items.at(-1)?.label).toBe('سؤال أضافه المكتب');
    // A line of the paper may be hidden, and is never dropped in silence.
    expect(
      refused(await review(draft, items.toSpliced(2, 1), saved.stamp)),
    ).toEqual([422, 'OFFICE_FORM_ITEM_DROPPED']);
    ok(await activated(saved));
    const added = (form: Filled) =>
      form.items.some((i) => i.label === 'سؤال أضافه المكتب');
    const after = await application('PROPERTY_ALL_RISKS');
    expect(added(after)).toBe(true);
    const still = ok<Filled>(
      await call('get', `/application-forms/${before.id}`, clerk),
    );
    expect(still.version).toMatchObject({
      id: before.version.id,
      isInUse: false,
    });
    expect(added(still)).toBe(false);
  });

  it('cannot grade a health question lower than the system does, nor leave a box without a grade', async () => {
    const [health] = await offered('MEDICAL_HEALTH', 'NEW');
    const draft = await draftOf(
      await call('post', `/office-forms/${health.id}/versions`, manager),
    );
    const top = draft.items.find(
      (i) => i.gradeFloor === 'HIGHLY_CONFIDENTIAL',
    )!;
    for (const [grade, code] of [
      ['CONFIDENTIAL', 'OFFICE_FORM_GRADE_TOO_LOOSE'],
      [null, 'OFFICE_FORM_FIELD_HAS_NO_GRADE'],
    ] as const)
      expect(
        refused(
          await review(
            draft,
            draft.items.map((i) => sent(i, i === top ? { grade } : {})),
          ),
        ),
      ).toEqual([422, code]);
    ok(
      await call(
        'delete',
        `/office-forms/versions/${draft.id}?stamp=${draft.stamp}`,
        manager,
      ),
    );
  });
});

describe('an office brings a form of its own', () => {
  it('reads it, keeps it off until every mark is answered, and prints it filled on its own paper', async () => {
    const mine = await draftOf(
      await upload(`نموذج المعدات ${RUN}`, 'badly-formatted.docx'),
    );
    const marked = mine.items.filter((i) => i.doubt !== null);
    expect(marked.length).toBeGreaterThan(0);
    // The words inside the text box are shown to whoever reviews it.
    expect(marked.some((i) => i.label.includes('يُملأ من قبل الموظف'))).toBe(
      true,
    );
    expect(refused(await activated(mine))).toEqual([
      409,
      'OFFICE_FORM_HAS_OPEN_MARKS',
    ]);
    const answered = ok<Version>(
      await review(
        mine,
        mine.items.map((i) => sent(i, { doubtAnswered: true })),
      ),
    );
    ok(await activated(answered));
    const { formId } = await rawPrisma.officeFormVersion.findUniqueOrThrow({
      where: { id: mine.id },
    });
    // Beside the default, where the employee chooses; then the default alone again.
    const insuranceLineId = await lineId('PROPERTY_ALL_RISKS');
    const [standing] = await offered('PROPERTY_ALL_RISKS', 'NEW');
    const use = async (formIds: string[]) =>
      ok(
        await call('put', '/office-forms/uses', manager, {
          insuranceLineId,
          applicationKind: 'NEW',
          formIds,
        }),
      );
    await use([standing.id, formId]);
    const filled = await application('PROPERTY_ALL_RISKS', { formId });
    const owner = filled.items.find((i) => i.label === 'اسم مالك المعدة')!;
    ok(
      await save(filled, [
        { itemId: owner.id, rows: [{ value: 'شركة الرافعات' }] },
      ]),
    );
    const paper = await printed(clerk, filled.id);
    expect(text(paper)).toContain('شركة الرافعات');
    expect(text(paper, 'word/header1.xml')).toContain('شعار المكتب');
    await use([standing.id]);
    expect(
      (await offered('PROPERTY_ALL_RISKS', 'NEW')).map((f) => f.id),
    ).toEqual([standing.id]);
  });

  it('refuses a file with macros by its reason, and keeps a scan as a paper', async () => {
    expect(refused(await upload('نموذج بأوامر', 'with-macros.docx'))).toEqual([
      422,
      'WORD_FORM_HAS_MACROS',
    ]);
    const scan = await draftOf(await upload(`مسح ${RUN}`, 'scanned-form.pdf'));
    expect(scan.paperOnly).toBe(true);
    expect(scan.items).toEqual([]);
  });
});

describe('who may, and whose', () => {
  it('refuses each address to whoever lacks its code', async () => {
    const some = await application('MOTOR_COMPREHENSIVE');
    for (const [method, path, as] of [
      ['get', '/office-forms', clerk],
      ['get', '/office-forms/uses', reader],
      ['post', '/application-forms', reader],
      ['get', '/application-forms', manager],
      ['post', `/application-forms/${some.id}/complete`, reader],
      ['post', `/application-forms/${some.id}/file-corrections`, reader],
    ] as const)
      expect((await call(method, path, as)).status, path).toBe(403);
  });

  it('shows another office nothing, over HTTP and at the database', async () => {
    const mine = await application('MOTOR_COMPREHENSIVE');
    for (const [method, path, body] of [
      ['get', `/application-forms/${mine.id}`],
      ['post', `/application-forms/${mine.id}/complete`],
      ['post', `/application-forms/${mine.id}/print`],
      ['get', `/office-forms/versions/${mine.version.id}`],
      [
        'post',
        `/office-forms/versions/${mine.version.id}/activate`,
        { stamp: 'a'.repeat(64) },
      ],
    ] as const)
      expect((await call(method, path, stranger, body)).status, path).toBe(404);
    const list = ok<{ total: number }>(
      await call('get', '/application-forms', stranger),
    );
    expect(list.total).toBe(0);
    const theirs = await call('post', '/application-forms', clerk, {
      customerId: otherCustomerId,
      insuranceLineId: await lineId('MOTOR_COMPREHENSIVE'),
      applicationKind: 'NEW',
      formId: (await offered('MOTOR_COMPREHENSIVE', 'NEW'))[0].id,
    });
    expect(theirs.status).toBe(404);
    for (const table of [
      'OfficeForm',
      'OfficeFormVersion',
      'OfficeFormItem',
      'OfficeFormUse',
      'FilledForm',
      'FilledFormAnswer',
    ]) {
      const count = `SELECT count(*)::int AS n FROM "${table}"`;
      const own = await asAppRole(OFFICE, [count]);
      const seen = await asAppRole(OTHER, [
        `${count} WHERE "organizationId" = '${OFFICE}'`,
      ]);
      expect(own.rows?.[0], table).not.toEqual({ n: 0 });
      expect(seen.rows?.[0], table).toEqual({ n: 0 });
    }
  });

  it('a filled form cannot be moved to another version, by the database itself', async () => {
    const mine = await application('MOTOR_COMPREHENSIVE');
    const other = await rawPrisma.officeFormVersion.findFirstOrThrow({
      where: { organizationId: OFFICE, id: { not: mine.version.id } },
    });
    await expect(
      rawPrisma.filledForm.update({
        where: { id: mine.id },
        data: { versionId: other.id },
      }),
    ).rejects.toThrow();
  });
});
