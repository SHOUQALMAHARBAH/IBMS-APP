import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { plantOfficeForms } from '@ibms/db';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildPlainDocx } from '../src/modules/insurer/word-form/word-form-writer';
import { PdfRendererService } from '../src/modules/document-generation/pdf-renderer.service';
import { OfficeFormRepository } from '../src/repositories/office-form.repository';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  bearer,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { codeOf } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';

/**
 * CLOSING STAGE 1 — what the screens of «نماذج المكتب» ask of the api beside `closing-1-forms`: each refusal
 * of the review by its own code, where a line stands on the page, the order of a place's forms, and the grade
 * proposed for words the office writes.
 */
let app: INestApplication<App>;
const RUN = runTag();
const OFFICE = `zz-c1s-${RUN}`;
const OTHER = `zz-c1t-${RUN}`;
let manager: Actor;
let second: Actor;
let clerk: Actor;
let stranger: Actor;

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
  key: string;
  kind: string;
  label: string;
  dataType: string | null;
  options: string[];
  hidden: boolean;
  groupKey: string | null;
  grade: string | null;
  meaning: string | null;
  doubt: string | null;
  gradeFloor: string | null;
  doubtAnswered: boolean;
  places: string[];
}
type Sent = Omit<Partial<Item>, 'places' | 'doubt' | 'gradeFloor'> & {
  aboutHealth?: boolean;
};
const sent = (item: Item, over: Sent = {}): Sent => ({
  ...Object.fromEntries(SENT.map((n) => [n, item[n as keyof Item]])),
  ...over,
});
interface Version {
  id: string;
  title: string;
  stamp: string;
  state: string;
  unanswered: number;
  items: Item[];
}
interface Made {
  formId: string;
  versionId: string;
}
interface Cell {
  kind: string;
  formIds: string[];
  defaultFormId: string | null;
  untied: boolean;
}
interface Uses {
  lines: {
    insuranceLineId: string | null;
    officeInsuranceLineId: string | null;
    nameAr: string;
    kinds: Cell[];
  }[];
  operations: {
    operation: string;
    formIds: string[];
    defaultFormId: string | null;
  }[];
}

const call = (
  method: 'get' | 'post' | 'put' | 'patch' | 'delete',
  path: string,
  as: Actor = manager,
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
const send = (path: string, fields: Record<string, string>, from?: string) => {
  const req = request(app.getHttpServer())
    .post(path)
    .set(bearer(manager.accessToken));
  for (const [name, value] of Object.entries(fields)) req.field(name, value);
  return from === undefined
    ? req
    : req.attach(
        'file',
        readFileSync(join(__dirname, 'fixtures/invented-forms', from)),
        from,
      );
};
const upload = async (name: string, from: string) =>
  ok<Made>(
    await send('/office-forms/upload', { name, purpose: 'APPLICATION' }, from),
  );
const open = async (versionId: string) =>
  ok<Version>(await call('get', `/office-forms/versions/${versionId}`));
const review = (
  v: Version,
  items: Sent[],
  as: Actor = manager,
  stamp = v.stamp,
) =>
  call('put', `/office-forms/versions/${v.id}`, as, {
    title: v.title,
    stamp,
    items,
  });
/** Switched on, or thrown away, as it was opened. */
const activate = async (versionId: string, stamp?: string) =>
  call('post', `/office-forms/versions/${versionId}/activate`, manager, {
    stamp: stamp ?? (await open(versionId)).stamp,
  });
const discard = async (versionId: string, stamp?: string) =>
  call(
    'delete',
    `/office-forms/versions/${versionId}?stamp=${stamp ?? (await open(versionId)).stamp}`,
  );
const field = (over: Sent = {}): Sent => ({
  key: 'a001',
  kind: 'FIELD',
  label: 'اسم المشروع',
  dataType: 'TEXT',
  grade: 'INTERNAL',
  ...over,
});
const built = (name: string, items: Sent[]) =>
  call('post', '/office-forms/built', manager, {
    name,
    purpose: 'APPLICATION',
    title: name,
    items,
  });
/** A form the office wrote and switched on, to be tied. */
async function switchedOn(name: string): Promise<string> {
  const made = ok<Made>(await built(name, [field()]));
  ok(await activate(made.versionId));
  return made.formId;
}
const uses = async () => ok<Uses>(await call('get', '/office-forms/uses'));
const cellOf = (all: Uses, lineId: string, kind = 'NEW') =>
  all.lines
    .find(
      (l) => l.insuranceLineId === lineId || l.officeInsuranceLineId === lineId,
    )!
    .kinds.find((k) => k.kind === kind)!;
const lineId = async (code: string) =>
  (await rawPrisma.insuranceLine.findFirstOrThrow({ where: { code } })).id;

beforeAll(async () => {
  app = await createTestApp();
  for (const id of [OFFICE, OTHER]) {
    await standUpOffice(id, id.toUpperCase());
    await plantOfficeForms(rawPrisma, id);
  }
  const person = async (office: string, codes: readonly string[], n: string) =>
    userIn(app, office, await roleWith(office, 'C1S', codes), n);
  manager = await person(OFFICE, ['office-form.manage'], 'manager');
  second = await person(OFFICE, ['office-form.manage'], 'second');
  clerk = await person(OFFICE, ['office-application.fill'], 'clerk');
  stranger = await person(OTHER, ['office-form.manage'], 'stranger');
}, 120_000);

afterAll(async () => {
  await removeGateFixture([OFFICE, OTHER]);
  await app.close();
}, 120_000);

describe('the review of a paper', () => {
  it('says where each line stands, in the words the page itself carries', async () => {
    const { versionId } = await upload(`معدات ${RUN}`, 'badly-formatted.docx');
    const v = await open(versionId);
    const { html } = ok<{ html: string }>(
      await call('get', `/office-forms/versions/${versionId}/page`),
    );
    const places = v.items.flatMap((i) => i.places);
    expect(places.length).toBeGreaterThan(8);
    for (const place of places)
      expect(html, place).toContain(`data-at="${place}"`);
    expect(html).not.toContain('<script');
  });

  it('keeps a draft with its marks open, and refuses to switch it on by how many are left', async () => {
    const { versionId } = await upload(`جداول ${RUN}`, 'badly-formatted.docx');
    const v = await open(versionId);
    const [first] = v.items.filter((i) => i.doubt !== null);
    const saved = ok<Version>(
      await review(
        v,
        v.items.map((i) => sent(i, i === first ? { doubtAnswered: true } : {})),
      ),
    );
    expect(saved.unanswered).toBe(v.unanswered - 1);
    const res = await activate(versionId);
    expect(refused(res)).toEqual([409, 'OFFICE_FORM_HAS_OPEN_MARKS']);
    expect((res.body as { params: object }).params).toEqual({
      العدد: saved.unanswered,
    });
  });

  it('refuses the second of two people who save at once, and keeps what the first wrote', async () => {
    const { versionId } = await upload(`اثنان ${RUN}`, 'many-choices.docx');
    const v = await open(versionId);
    const renamed = (label: string) =>
      v.items.map((i, at) => sent(i, at === 0 ? { label } : {}));
    ok(await review(v, renamed('كتب الأول'), manager));
    expect(refused(await review(v, renamed('كتب الثاني'), second))).toEqual([
      409,
      'OFFICE_FORM_CHANGED_MEANWHILE',
    ]);
    expect((await open(versionId)).items[0].label).toBe('كتب الأول');
  });

  it('switches on and throws away only what was on the screen, and not what a colleague saved since', async () => {
    const { versionId } = ok<Made>(await built(`قبل وبعد ${RUN}`, [field()]));
    const v = await open(versionId);
    const renamed = (label: string) => v.items.map((i) => sent(i, { label }));
    ok(await review(v, renamed('كتب الزميل'), second));
    const changed = [409, 'OFFICE_FORM_CHANGED_MEANWHILE'];
    expect(refused(await activate(versionId, v.stamp))).toEqual(changed);
    expect(refused(await discard(versionId, v.stamp))).toEqual(changed);
    const bare = `/office-forms/versions/${versionId}`;
    expect((await call('post', `${bare}/activate`)).status).toBe(400);
    expect((await call('delete', bare)).status).toBe(400);

    // And one saved between the check and the write is a refusal, never a fault of the system.
    const repository = app.get(OfficeFormRepository);
    for (const act of ['activate', 'discard'] as const) {
      const now = await open(versionId);
      const real = repository[act].bind(repository) as (
        ...args: unknown[]
      ) => Promise<boolean>;
      const spy = vi
        .spyOn(repository, act)
        .mockImplementationOnce(async (...args: unknown[]) => {
          ok(await review(now, renamed(`في الأثناء ${act}`), second));
          return real(...args);
        });
      const res = await (act === 'activate' ? activate : discard)(
        versionId,
        now.stamp,
      );
      spy.mockRestore();
      expect(refused(res), act).toEqual(changed);
    }
    const left = await open(versionId);
    expect([left.state, left.items[0].label]).toEqual([
      'REVIEW',
      'في الأثناء discard',
    ]);
    ok(await activate(versionId));
  });

  it('refuses each thing that is wrong in a form by a code of its own', async () => {
    const choice = { dataType: 'CHOICE', options: ['نعم', ' نعم '] };
    for (const [code, items] of [
      ['OFFICE_FORM_ITEM_TWICE', [field(), field()]],
      ['OFFICE_FORM_ITEM_HAS_NO_NAME', [field({ label: ' ' })]],
      ['OFFICE_FORM_CHOICE_NEEDS_OPTIONS', [field(choice)]],
      ['OFFICE_FORM_COLUMN_HAS_NO_TABLE', [field({ groupKey: 'a009' })]],
      ['OFFICE_FORM_MEANING_UNKNOWN', [field({ meaning: 'subject.name' })]],
      [
        'OFFICE_FORM_MEANING_TWICE',
        [
          field({ meaning: 'customer.name' }),
          field({ key: 'a002', meaning: 'customer.name' }),
        ],
      ],
      ['OFFICE_FORM_FIELD_HAS_NO_GRADE', [field({ grade: null })]],
      [
        'OFFICE_FORM_GRADE_TOO_LOOSE',
        [field({ label: 'هل تعاني من مرض مزمن' })],
      ],
      [
        'OFFICE_FORM_TOO_LONG',
        Array.from({ length: 401 }, (_, n) => field({ key: `a${n + 100}` })),
      ],
    ] as const)
      expect(refused(await built(`خطأ ${RUN}`, items as Sent[])), code).toEqual(
        [422, code],
      );
  });

  it('switches on nothing that nobody could fill, and changes nothing that is switched on', async () => {
    const empty = ok<Made>(
      await built(`فارغ ${RUN}`, [
        { key: 'a001', kind: 'SECTION', label: 'القسم الأول' },
      ]),
    );
    expect(refused(await activate(empty.versionId))).toEqual([
      409,
      'OFFICE_FORM_HAS_NO_FIELD',
    ]);

    const made = ok<Made>(await built(`مشغَّل ${RUN}`, [field()]));
    const v = await open(made.versionId);
    ok(await activate(v.id));
    for (const res of [
      await review(
        v,
        v.items.map((i) => sent(i)),
      ),
      await activate(v.id),
      await discard(v.id),
    ])
      expect(refused(res)).toEqual([409, 'OFFICE_FORM_VERSION_IN_USE']);
  });
});

describe('a new version', () => {
  it('starts from the one in use, one at a time, and is discarded without touching it', async () => {
    const formId = await switchedOn(`نسخ ${RUN}`);
    const path = `/office-forms/${formId}/versions`;
    const made = ok<Made>(await send(path, {}));
    expect((await open(made.versionId)).items[0].label).toBe('اسم المشروع');
    expect(refused(await send(path, {}))).toEqual([
      409,
      'OFFICE_FORM_REVIEW_ALREADY_OPEN',
    ]);
    ok(await discard(made.versionId));
    const now = ok<{ versions: { version: number; state: string }[] }>(
      await call('get', `/office-forms/${formId}`),
    );
    expect(now.versions.map((v) => v.state)).toEqual(['ACTIVE']);
  });

  it('has nothing to start from while nothing was ever switched on', async () => {
    const made = ok<Made>(await built(`بلا نسخة ${RUN}`, [field()]));
    expect(
      refused(await send(`/office-forms/${made.formId}/versions`, {})),
    ).toEqual([409, 'OFFICE_FORM_NOTHING_TO_COPY']);
  });

  it('asks for the file again when none arrived', async () => {
    expect(
      refused(
        await send('/office-forms/upload', {
          name: `بلا ملف ${RUN}`,
          purpose: 'APPLICATION',
        }),
      ),
    ).toEqual([422, 'OFFICE_FORM_FILE_MISSING']);
  });
});

describe('where a form is used', () => {
  it('keeps the order that was chosen, and names the form the system gave', async () => {
    const id = await lineId('PROPERTY_ALL_RISKS');
    const original = cellOf(await uses(), id).defaultFormId!;
    expect(original).toEqual(expect.any(String));
    const [a, b] = [await switchedOn(`أ ${RUN}`), await switchedOn(`ب ${RUN}`)];
    const place = { insuranceLineId: id, applicationKind: 'NEW' };
    for (const formIds of [
      [original, a, b],
      [b, original, a],
      [a, b],
      [original],
    ]) {
      const after = ok<Uses>(
        await call('put', '/office-forms/uses', manager, {
          ...place,
          formIds,
        }),
      );
      expect(cellOf(after, id)).toMatchObject({
        formIds,
        defaultFormId: original,
      });
      expect(cellOf(await uses(), id).formIds).toEqual(formIds);
    }
    // No paper came with the system for a cancellation.
    expect(cellOf(await uses(), id, 'CANCELLATION')).toMatchObject({
      formIds: [],
      defaultFormId: null,
    });
  });

  it('leaves no operation without a form, and ties none that is not switched on', async () => {
    const consent = (await uses()).operations.find(
      (o) => o.operation === 'CONSENT',
    )!;
    expect(consent.formIds).toEqual([consent.defaultFormId]);
    expect(
      refused(
        await call('put', '/office-forms/uses', manager, {
          operation: 'CONSENT',
          formIds: [],
        }),
      ),
    ).toEqual([422, 'OFFICE_FORM_OPERATION_NEEDS_ONE']);
    const draft = ok<Made>(await built(`مسودة ${RUN}`, [field()]));
    expect(
      refused(
        await call('put', '/office-forms/uses', manager, {
          insuranceLineId: await lineId('PROPERTY_ALL_RISKS'),
          applicationKind: 'NEW',
          formIds: [draft.formId],
        }),
      ),
    ).toEqual([409, 'OFFICE_FORM_NOT_SWITCHED_ON']);
  });

  it('🔴 ties no scan to an operation, whose paper is filled from its record', async () => {
    const consent = (await uses()).operations.find(
      (o) => o.operation === 'CONSENT',
    )!;
    const scan = ok<Made>(
      await send(
        '/office-forms/upload',
        { name: `مسح ${RUN}`, purpose: 'OPERATION' },
        'scanned-form.pdf',
      ),
    );
    ok(await activate(scan.versionId));
    expect(
      refused(
        await call('put', '/office-forms/uses', manager, {
          operation: 'CONSENT',
          formIds: [...consent.formIds, scan.formId],
        }),
      ),
    ).toEqual([422, 'OFFICE_FORM_OPERATION_NEEDS_BOXES']);
  });
});

describe('a question nobody can tell is about health', () => {
  const ASKS = { label: 'هل راجعت جهة أخرى قبل الطلب؟' };
  const marksOf = (v: Version) =>
    v.items.filter((i) => i.doubt === 'HEALTH_QUESTION').map((i) => i.key);
  const switchOn = async (v: Version, items: Sent[]) => {
    const saved = ok<Version>(await review(v, items));
    ok(
      await call('post', `/office-forms/versions/${v.id}/activate`, manager, {
        stamp: saved.stamp,
      }),
    );
  };

  it('waits for an answer on a form that is about health by its name', async () => {
    const made = ok<Made>(
      await built(`طلب تأمين صحي ${RUN}`, [
        field(ASKS),
        field({ key: 'a002', label: 'مدة التغطية المطلوبة' }),
      ]),
    );
    const v = await open(made.versionId);
    expect(marksOf(v)).toEqual(['a001']);
    expect(v.unanswered).toBe(1);
    // What is written afterwards is asked about too, and only that.
    const saved = ok<Version>(
      await review(v, [
        sent(v.items[0], { doubtAnswered: true }),
        sent(v.items[1]),
        field({ key: 'a003', label: 'من رافقك في الزيارة؟' }),
      ]),
    );
    expect(marksOf(saved)).toEqual(['a001', 'a003']);
    expect(saved.unanswered).toBe(1);
  });

  it('keeps a form off a medical and a life line until somebody answered, and opens the questions for him', async () => {
    const made = ok<Made>(await built(`طلب عام ${RUN}`, [field(ASKS)]));
    const first = await open(made.versionId);
    expect(first.unanswered).toBe(0);
    await switchOn(
      first,
      first.items.map((i) => sent(i)),
    );
    const tie = async (code: string) =>
      call('put', '/office-forms/uses', manager, {
        insuranceLineId: await lineId(code),
        applicationKind: 'NEW',
        formIds: [made.formId],
      });
    ok(await tie('PROPERTY_ALL_RISKS'));
    for (const code of ['MEDICAL_HEALTH', 'LIFE_GROUP', 'MEDICAL_HEALTH']) {
      const res = await tie(code);
      expect(refused(res), code).toEqual([409, 'OFFICE_FORM_HEALTH_NOT_ASKED']);
      expect((res.body as { params: object }).params).toEqual({
        النموذج: `طلب عام ${RUN}`,
        العدد: 1,
      });
    }
    const { versions } = ok<{ versions: { id: string; state: string }[] }>(
      await call('get', `/office-forms/${made.formId}`),
    );
    expect(versions.map((v) => v.state)).toEqual(['REVIEW', 'ACTIVE']);
    const waiting = await open(versions[0].id);
    expect(marksOf(waiting)).toEqual(['a001']);
    await switchOn(
      waiting,
      waiting.items.map((i) =>
        sent(i, { doubtAnswered: true, grade: 'HIGHLY_CONFIDENTIAL' }),
      ),
    );
    const medical = await lineId('MEDICAL_HEALTH');
    expect(
      cellOf(ok<Uses>(await tie('MEDICAL_HEALTH')), medical).formIds,
    ).toEqual([made.formId]);
    // Tied now: a new version of it asks from the start about what nobody was asked about.
    const next = ok<Made>(
      await send(`/office-forms/${made.formId}/versions`, {}),
    );
    const draft = await open(next.versionId);
    const again = ok<Version>(
      await review(draft, [
        ...draft.items.map((i) => sent(i)),
        field({ key: 'a009', label: 'من رافقك في الزيارة؟' }),
      ]),
    );
    expect(marksOf(again)).toContain('a009');
  });

  describe('once somebody said it is', () => {
    const TOP = 'HIGHLY_CONFIDENTIAL';
    const YES = { doubtAnswered: true, aboutHealth: true, grade: TOP };
    const NO = { doubtAnswered: true, aboutHealth: false, grade: 'INTERNAL' };
    const LOOSE = [422, 'OFFICE_FORM_GRADE_TOO_LOOSE'];
    const other = field({ key: 'a002', label: 'مدة التغطية المطلوبة' });
    /** A form about health whose first question was answered with a yes, on its review. */
    const said = async (name: string) => {
      const made = ok<Made>(
        await built(`طلب تأمين صحي ${name} ${RUN}`, [field(ASKS), other]),
      );
      const v = await open(made.versionId);
      const answered = ok<Version>(
        await review(v, [sent(v.items[0], YES), sent(v.items[1])]),
      );
      expect(answered.items[0]).toMatchObject({
        grade: TOP,
        gradeFloor: TOP,
        doubtAnswered: true,
      });
      return { ...made, v: answered };
    };
    const over = (v: Version, first: Sent) =>
      review(v, [
        sent(v.items[0], first),
        ...v.items.slice(1).map((i) => sent(i)),
      ]);
    const activate = (v: Version) =>
      call('post', `/office-forms/versions/${v.id}/activate`, manager, {
        stamp: v.stamp,
      });

    it('no later review makes it looser', async () => {
      const { v } = await said('أ');
      for (const first of [
        { grade: 'INTERNAL' },
        { grade: 'CONFIDENTIAL' },
        { doubtAnswered: false, grade: 'INTERNAL' },
        NO,
        // A mark of punctuation is not another question.
        { label: `${ASKS.label}:`, grade: 'INTERNAL' },
      ])
        expect(refused(await over(v, first)), JSON.stringify(first)).toEqual(
          LOOSE,
        );
      // Put down as unanswered, it is still what was said of it.
      const open = ok<Version>(await over(v, { doubtAnswered: false }));
      expect(refused(await over(open, NO))).toEqual(LOOSE);
      // Turned into plain words and back.
      const words = ok<Version>(
        await over(open, { kind: 'TEXT', grade: null }),
      );
      expect(
        refused(await over(words, { kind: 'FIELD', dataType: 'TEXT', ...NO })),
      ).toEqual(LOOSE);
      // Taken out and written again.
      expect(
        refused(
          await review(words, [
            sent(words.items[1]),
            field({ ...ASKS, key: 'a005' }),
          ]),
        ),
      ).toEqual(LOOSE);
    });

    it('a new version carries it: copied, written by hand again, or read from another file', async () => {
      const { formId, v } = await said('ب');
      ok(await activate(v));
      const path = `/office-forms/${formId}/versions`;
      const copy = await open(ok<Made>(await send(path, {})).versionId);
      expect(copy.items[0].gradeFloor).toBe(TOP);
      expect(refused(await over(copy, { grade: 'INTERNAL' }))).toEqual(LOOSE);
      const without = ok<Version>(await review(copy, [sent(copy.items[1])]));
      const again = (grade: string) =>
        review(without, [
          sent(without.items[0]),
          field({ ...ASKS, key: 'a007', grade }),
        ]);
      expect(refused(await again('INTERNAL'))).toEqual(LOOSE);
      expect(ok<Version>(await again(TOP)).items[1]).toMatchObject({
        gradeFloor: TOP,
        doubt: 'HEALTH_QUESTION',
        doubtAnswered: true,
      });
      ok(await call('delete', `/office-forms/versions/${copy.id}`));

      const file = buildPlainDocx({
        title: 'طلب بشكل جديد',
        paragraphs: [`${ASKS.label} ________`, 'لون الغلاف: ________'],
      });
      const read = ok<Made>(
        await send(path, {}).attach('file', file, 'new.docx'),
      );
      const fromFile = await open(read.versionId);
      const question = fromFile.items.find((i) => i.grade === TOP);
      expect(question).toMatchObject({
        gradeFloor: TOP,
        doubt: 'HEALTH_QUESTION',
        doubtAnswered: true,
      });
      expect(
        refused(
          await review(
            fromFile,
            fromFile.items.map((i) =>
              sent(i, i === question ? { grade: 'INTERNAL' } : {}),
            ),
          ),
        ),
      ).toEqual(LOOSE);
    });

    it('tying the form elsewhere and back changes nothing of it', async () => {
      const { formId, v } = await said('ج');
      ok(await activate(v));
      for (const code of ['LIFE_GROUP', 'PROPERTY_ALL_RISKS', 'LIFE_GROUP']) {
        ok(
          await call('put', '/office-forms/uses', manager, {
            insuranceLineId: await lineId(code),
            applicationKind: 'RENEWAL',
            formIds: [formId],
          }),
        );
        expect((await open(v.id)).items[0]).toMatchObject({
          grade: TOP,
          gradeFloor: TOP,
        });
      }
      const next = ok<Made>(await send(`/office-forms/${formId}/versions`, {}));
      expect(
        refused(await over(await open(next.versionId), { grade: 'INTERNAL' })),
      ).toEqual(LOOSE);
    });

    it('other words are another question, and it is asked again', async () => {
      const { v } = await said('د');
      const reworded = ok<Version>(
        await over(v, { label: 'ما اسم أقرب محطة إليك؟' }),
      );
      expect(reworded.items[0]).toMatchObject({
        doubt: 'HEALTH_QUESTION',
        doubtAnswered: false,
        gradeFloor: null,
        grade: TOP,
      });
      expect(refused(await activate(reworded))).toEqual([
        409,
        'OFFICE_FORM_HAS_OPEN_MARKS',
      ]);
      const answered = ok<Version>(await over(reworded, NO));
      expect(answered).toMatchObject({ unanswered: 0 });
      expect(answered.items[0]).toMatchObject({
        grade: 'INTERNAL',
        gradeFloor: null,
      });
      ok(await activate(answered));
    });
  });
});

describe('a PDF of a page that holds a script', () => {
  it('runs none of it', async () => {
    const renderer = new PdfRendererService();
    try {
      const pages = (
        await renderer.renderHtmlToPdf(
          '<!DOCTYPE html><html lang="ar"><head><title>x</title></head><body><p>x</p>' +
            '<script>document.body.innerHTML = \'<div style="break-after:page">y</div>\'.repeat(6)</script></body></html>',
          'INTERNAL',
        )
      )
        .toString('latin1')
        .match(/\/Type\s*\/Page\b/gu);
      expect(pages).toHaveLength(1);
    } finally {
      await renderer.onModuleDestroy();
    }
  });
});

describe('the grade of what the office writes', () => {
  it('is proposed from its words, with the least the system allows', async () => {
    const grade = async (label: string) =>
      ok(
        await call(
          'get',
          `/office-forms/grade?kind=FIELD&label=${encodeURIComponent(label)}`,
        ),
      );
    expect(await grade('هل تعاني من مرض مزمن')).toEqual({
      grade: 'HIGHLY_CONFIDENTIAL',
      floor: 'HIGHLY_CONFIDENTIAL',
    });
    expect(await grade('لون المركبة')).toMatchObject({ floor: null });
  });
});

describe('who may, and whose', () => {
  it('refuses every address to whoever lacks the code, and answers another office with nothing', async () => {
    const made = ok<Made>(await built(`لنا ${RUN}`, [field()]));
    const { stamp } = await open(made.versionId);
    const addresses = [
      ['get', `/office-forms/${made.formId}`],
      ['patch', `/office-forms/${made.formId}`, { name: 'اسم آخر' }],
      ['get', `/office-forms/versions/${made.versionId}`],
      ['get', `/office-forms/versions/${made.versionId}/page`],
      ['get', `/office-forms/versions/${made.versionId}/file`],
      ['post', `/office-forms/versions/${made.versionId}/activate`, { stamp }],
      ['delete', `/office-forms/versions/${made.versionId}?stamp=${stamp}`],
      ['post', `/office-forms/${made.formId}/versions`],
    ] as const;
    for (const [method, path, body] of addresses) {
      expect((await call(method, path, clerk, body)).status, path).toBe(403);
      expect((await call(method, path, stranger, body)).status, path).toBe(404);
    }
    for (const path of ['/office-forms', '/office-forms/uses'])
      expect((await call('get', path, clerk)).status, path).toBe(403);
    expect(
      (await call('get', '/office-forms/grade?kind=FIELD&label=اسم', clerk))
        .status,
    ).toBe(403);
    expect((await open(made.versionId)).state).toBe('REVIEW');
  });
});
