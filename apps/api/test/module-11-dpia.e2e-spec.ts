import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  asAppRole,
  bearer,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import {
  DPIA_OFFICIAL_FORM,
  DPIA_SIGNATURE_ROWS,
} from '../src/modules/pdpl/dpia-official-form.config';
import { renderDpiaForm } from '../src/modules/pdpl/dpia-form.template';
import { DpiaAssessmentRepository } from '../src/repositories/dpia-assessment.repository';
import { OrgContextService } from '../src/common/org-context/org-context.service';

/**
 * MODULE 11 item 9 — the full impact assessment, over HTTP and at the database: written section by
 * section, two editors, closed, signed row by row, printed.
 */
const RUN = runTag();
const A = `zz-m11d-a-${RUN}`; // keeps the duties apart
const B = `zz-m11d-b-${RUN}`; // declared combined duties

let app: INestApplication<App>;
let writer: Actor;
let writerTwo: Actor;
let signer: Actor;
let clerk: Actor;
let alone: Actor; // office B: writes and signs, one person

interface View {
  id: string;
  stage: string;
  missing: string[];
  updatedAt: string;
  completedAt: string | null;
  controllerName: string;
  officerName: string | null;
  need: string | null;
  subject: string;
  risks: { description: string }[];
  measures: { approved: boolean }[];
  signatures: {
    row: string;
    nameShown: string;
    jobShown: string;
    notes: string | null;
    summary: string | null;
    combinedDutyAct: { reason: string; roles: string[] } | null;
  }[];
}
type Method = 'get' | 'post' | 'patch';
const call = (method: Method, path: string, as: Actor, body?: object) => {
  const req = request(app.getHttpServer())
    [method](`/dpia-assessments${path}`)
    .set(bearer(as.accessToken));
  return body === undefined ? req : req.send(body);
};
async function ok<T = View>(
  method: Method,
  path: string,
  as: Actor,
  body?: object,
): Promise<T> {
  const res = await call(method, path, as, body);
  if (res.status >= 300) {
    throw new Error(
      `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 500)}`,
    );
  }
  return res.body as T;
}
async function refused(
  method: Method,
  path: string,
  as: Actor,
  body: object | undefined,
  status: number,
  code: string,
) {
  const res = await call(method, path, as, body);
  expect([res.status, (res.body as { code?: string }).code]).toEqual([
    status,
    code,
  ]);
}
const read = async (id: string, as: Actor) =>
  (await ok<{ assessment: View }>('get', `/${id}`, as)).assessment;

const WHOLE = {
  controllerPhones: '+962790000001',
  controllerEmail: 'office@ibms.test',
  officerName: 'مراقب الاختبار',
  officerPhones: '+962790000002',
  officerEmail: 'officer@ibms.test',
  need: 'بيانات صحية لملفات التأمين الطبي',
  processingNature: 'تُجمع من العميل وتُحفظ في النظام',
  processingScope: 'بيانات شخصية حساسة لعملاء التأمين الطبي',
  processingContext: 'علاقة وساطة تأمين قائمة',
  processingPurposes: 'طلب عروض الأسعار من شركات التأمين',
  consultation: 'استُشير مسؤول أمن المعلومات في المكتب',
  complianceProcedures: 'موافقة مكتوبة ومدة حفظ معلومة',
  risks: [
    {
      description: 'اطلاع غير مصرّح به على تقرير طبي',
      likelihood: 'POSSIBLE',
      severity: 'SEVERE',
      result: 'HIGH',
    },
  ],
  measures: [
    {
      riskNature: 'اطلاع غير مصرّح به',
      measures: 'صلاحية مستقلة وسجل فتح لكل تقرير',
      effect: 'REDUCED',
      residualRisk: 'LOW',
      approved: true,
    },
  ],
};

async function whole(as: Actor, subject: string): Promise<View> {
  const made = await ok('post', '', as, { subject });
  return ok('patch', `/${made.id}`, as, {
    openedAt: made.updatedAt,
    ...WHOLE,
  });
}
async function closed(as: Actor, subject: string): Promise<View> {
  const v = await whole(as, subject);
  return ok('post', `/${v.id}/complete`, as, { openedAt: v.updatedAt });
}

beforeAll(async () => {
  app = await createTestApp();
  for (const org of [A, B]) await standUpOffice(org, org);
  const manage = ['dpia-assessment.manage'] as const;
  const sign = ['dpia-assessment.sign'] as const;
  const manageRole = await roleWith(A, 'M11D_WRITER', manage);
  writer = await userIn(app, A, manageRole, 'm11dw');
  writerTwo = await userIn(app, A, manageRole, 'm11dw2');
  signer = await userIn(app, A, await roleWith(A, 'M11D_SIGN', sign), 'm11ds');
  clerk = await userIn(
    app,
    A,
    await roleWith(A, 'M11D_CLERK', ['customer.read']),
    'm11dc',
  );
  alone = await userIn(
    app,
    B,
    await roleWith(B, 'M11D_ALONE', [...manage, ...sign]),
    'm11db',
  );
  await rawPrisma.organization.update({
    where: { id: B },
    data: { dutySegregationMode: 'COMBINED' },
  });
  // OWNER DECISION 242/5 — the officer's row is signed by the recorded officer alone, so each
  // office's officer is the person these tests sign that row as. Who else is refused, and the
  // officer from outside, are `module-18-left-b.e2e-spec.ts`.
  await rawPrisma.dataProtectionOfficer.create({
    data: {
      organizationId: A,
      placement: 'INSIDE',
      fullName: 'سميرة المراقبة',
      phone: '+962790000009',
      email: 'dpo@ibms.test',
      startedOn: new Date('2026-01-01'),
      recordedByUserId: writer.userId,
      userId: signer.userId,
    },
  });
  await rawPrisma.dataProtectionOfficer.create({
    data: {
      organizationId: B,
      placement: 'INSIDE',
      fullName: 'مراقب المكتب الثاني',
      startedOn: new Date('2026-01-01'),
      recordedByUserId: alone.userId,
      userId: alone.userId,
    },
  });
}, 180_000);

afterAll(async () => {
  await removeGateFixture([A, B]);
  await app?.close();
}, 180_000);

describe('the form', () => {
  it('is served as the directorate prints it, to whoever may read, fill or sign', async () => {
    const form = await ok<
      typeof DPIA_OFFICIAL_FORM & { signatureRows: string[] }
    >('get', '/official-form', signer);
    expect(form.title).toBe(DPIA_OFFICIAL_FORM.title);
    expect(form.documentation.rows).toEqual(
      DPIA_OFFICIAL_FORM.documentation.rows,
    );
    expect(form.signatureRows).toEqual([...DPIA_SIGNATURE_ROWS]);
  });

  it('each act asks for its own code', async () => {
    const v = await ok('post', '', writer, { subject: 'صلاحيات' });
    expect((await call('get', '', clerk)).status).toBe(403);
    expect((await call('post', '', signer, { subject: 'x' })).status).toBe(403);
    const body = { openedAt: v.updatedAt };
    expect((await call('patch', `/${v.id}`, signer, body)).status).toBe(403);
    expect((await call('post', `/${v.id}/complete`, signer, body)).status).toBe(
      403,
    );
    expect(
      (
        await call('post', `/${v.id}/signatures`, writer, {
          row: 'RESULTS_REVIEWED',
          jobShown: 'مدير',
        })
      ).status,
    ).toBe(403);
  });
});

describe('writing it', () => {
  it('starts with the office’s name and the officer it recorded, and is asked for by stage', async () => {
    const v = await ok('post', '', writer, { subject: `ملفات ${RUN}` });
    expect(v.stage).toBe('WRITING');
    expect(v.controllerName).toBe('مكتب ثانٍ للاختبار');
    expect(v.officerName).toBe('سميرة المراقبة');
    const list = await ok<{
      items: { id: string }[];
      total: number;
      stageCounts: Record<string, number>;
    }>('get', `?stage=WRITING&search=${encodeURIComponent(RUN)}`, writer);
    expect(list.items.map((i) => i.id)).toEqual([v.id]);
    expect(list.stageCounts).toEqual({ WRITING: 1, SIGNING: 0, SIGNED: 0 });
  });

  it('keeps one section at a time, clears an emptied box, and leaves the others alone', async () => {
    const made = await ok('post', '', writer, { subject: 'أقسام' });
    const one = await ok('patch', `/${made.id}`, writer, {
      openedAt: made.updatedAt,
      need: 'الحاجة كما كُتبت',
    });
    const two = await ok('patch', `/${made.id}`, writer, {
      openedAt: one.updatedAt,
      risks: WHOLE.risks,
    });
    expect(two.need).toBe('الحاجة كما كُتبت');
    expect(two.risks).toHaveLength(1);
    const three = await ok('patch', `/${made.id}`, writer, {
      openedAt: two.updatedAt,
      need: '',
      risks: [],
    });
    expect([three.need, three.risks]).toEqual([null, []]);
    expect((await read(made.id, writer)).need).toBeNull();
  });

  it('refuses a value outside the form’s closed lists, and a wrong e-mail', async () => {
    const v = await ok('post', '', writer, { subject: 'قوائم' });
    for (const bad of [
      { risks: [{ ...WHOLE.risks[0], likelihood: 'CERTAIN' }] },
      { measures: [{ ...WHOLE.measures[0], effect: 'TRANSFERRED' }] },
      { controllerEmail: 'not an address' },
    ]) {
      const res = await call('patch', `/${v.id}`, writer, {
        openedAt: v.updatedAt,
        ...bad,
      });
      expect(res.status).toBe(400);
    }
  });

  it('of two people who opened the same record one saves, and the other is told', async () => {
    const v = await ok('post', '', writer, { subject: 'اثنان' });
    await ok('patch', `/${v.id}`, writerTwo, {
      openedAt: v.updatedAt,
      need: 'كتبته الزميلة',
    });
    await refused(
      'patch',
      `/${v.id}`,
      writer,
      { openedAt: v.updatedAt, need: 'كتبته أنا' },
      409,
      'DPIA_CHANGED_SINCE_OPENED',
    );
    expect((await read(v.id, writer)).need).toBe('كتبته الزميلة');
  });

  it('is closed only when every box is filled; then nobody changes a word, the database included', async () => {
    const v = await whole(writer, 'إقفال');
    const short = await ok('patch', `/${v.id}`, writer, {
      openedAt: v.updatedAt,
      consultation: '',
    });
    expect(short.missing).toEqual(['consultation']);
    await refused(
      'post',
      `/${v.id}/complete`,
      writer,
      { openedAt: short.updatedAt },
      422,
      'DPIA_BOXES_STILL_EMPTY',
    );
    const full = await ok('patch', `/${v.id}`, writer, {
      openedAt: short.updatedAt,
      consultation: 'تمّت',
    });
    await refused(
      'post',
      `/${v.id}/complete`,
      writer,
      { openedAt: short.updatedAt },
      409,
      'DPIA_CHANGED_SINCE_OPENED',
    );
    const done = await ok('post', `/${v.id}/complete`, writer, {
      openedAt: full.updatedAt,
    });
    expect(done.stage).toBe('SIGNING');
    await refused(
      'patch',
      `/${v.id}`,
      writer,
      { openedAt: done.updatedAt, need: 'بعد الإقفال' },
      409,
      'DPIA_IS_CLOSED',
    );
    await refused(
      'post',
      `/${v.id}/complete`,
      writer,
      { openedAt: done.updatedAt },
      409,
      'DPIA_IS_CLOSED',
    );
    const direct = await asAppRole(A, [
      `UPDATE "DpiaAssessment" SET "need" = 'x' WHERE "id" = '${v.id}' RETURNING id`,
    ]);
    expect(direct.error).toContain('a completed assessment is a record');
    // Its two tables are the same record: no row is added, changed or taken away.
    const id = v.id;
    for (const sql of [
      `INSERT INTO "DpiaRisk"("id","organizationId","assessmentId","position","description","likelihood","severity","result") VALUES ('late-${RUN}','${A}','${id}',9,'x','LOW','MINOR','LOW') RETURNING id`,
      `UPDATE "DpiaRisk" SET "description" = 'x' WHERE "assessmentId" = '${id}' RETURNING id`,
      `DELETE FROM "DpiaRisk" WHERE "assessmentId" = '${id}' RETURNING id`,
      `INSERT INTO "DpiaMeasure"("id","organizationId","assessmentId","position","riskNature","measures","effect","residualRisk","approved") VALUES ('late-${RUN}','${A}','${id}',9,'x','x','REDUCED','LOW',true) RETURNING id`,
      `UPDATE "DpiaMeasure" SET "measures" = 'x' WHERE "assessmentId" = '${id}' RETURNING id`,
      `DELETE FROM "DpiaMeasure" WHERE "assessmentId" = '${id}' RETURNING id`,
    ]) {
      expect((await asAppRole(A, [sql])).error, sql).toContain(
        'a completed assessment is a record',
      );
    }
  });
});

describe('signing it', () => {
  it('refuses a row before the form is closed, and a recommendation nobody wrote', async () => {
    const open = await whole(writer, 'قبل الإقفال');
    const row = { row: 'MEASURES_APPROVED', jobShown: 'مدير' };
    await refused(
      'post',
      `/${open.id}/signatures`,
      signer,
      row,
      422,
      'DPIA_NOT_CLOSED_YET',
    );
    await ok('post', `/${open.id}/complete`, writer, {
      openedAt: open.updatedAt,
    });
    await refused(
      'post',
      `/${open.id}/signatures`,
      signer,
      { row: 'RECOMMENDATION_ADOPTED', jobShown: 'مدير' },
      422,
      'DPIA_NO_RECOMMENDATION_YET',
    );
    await refused(
      'post',
      `/${open.id}/signatures`,
      signer,
      { row: 'OFFICER_RECOMMENDATION', jobShown: 'مراقب' },
      422,
      'DPIA_RECOMMENDATION_REQUIRED',
    );
    await refused(
      'post',
      `/${open.id}/signatures`,
      signer,
      { ...row, notes: 'لا مكان لها' },
      422,
      'DPIA_ROW_TAKES_NO_TEXT',
    );
  });

  it('where duties are apart, one person signs one row and never two', async () => {
    const v = await closed(writer, 'منفصل');
    const signed = await ok('post', `/${v.id}/signatures`, signer, {
      row: 'OFFICER_RECOMMENDATION',
      jobShown: 'مراقب حماية البيانات',
      notes: 'ملاحظة',
      summary: 'أوصي بالمضي مع قصر الفتح على من يحتاجه',
    });
    expect(signed.signatures).toHaveLength(1);
    expect(signed.signatures[0]).toMatchObject({
      jobShown: 'مراقب حماية البيانات',
      notes: 'ملاحظة',
      combinedDutyAct: null,
    });
    await refused(
      'post',
      `/${v.id}/signatures`,
      signer,
      {
        row: 'RECOMMENDATION_ADOPTED',
        jobShown: 'مدير',
        combinedDutyReason: 'سبب مكتوب لا يكفي وحده هنا',
      },
      422,
      'DPIA_SIGNER_ALREADY_SIGNED',
    );
    const direct = await asAppRole(A, [
      `UPDATE "DpiaSignature" SET "nameShown" = 'x' WHERE "assessmentId" = '${v.id}' RETURNING id`,
    ]);
    expect(direct.error).not.toBeNull();
  });

  it('two windows of one person, two rows at once: one signature stands', async () => {
    const v = await closed(writer, 'معاً');
    const both = await Promise.all(
      (['MEASURES_APPROVED', 'RESULTS_REVIEWED'] as const).map((row) =>
        call('post', `/${v.id}/signatures`, signer, { row, jobShown: 'مدير' }),
      ),
    );
    expect(both.map((r) => r.status).sort()).toEqual([201, 422]);
    expect((await read(v.id, signer)).signatures).toHaveLength(1);
  });

  it('where combined duties are declared, a second row asks a written reason and says so', async () => {
    const v = await closed(alone, 'شخص واحد');
    const sign = (row: string, more: object = {}) =>
      ok('post', `/${v.id}/signatures`, alone, {
        row,
        jobShown: 'مدير المكتب',
        ...more,
      });
    const first = await sign('MEASURES_APPROVED');
    expect(first.signatures[0].combinedDutyAct).toBeNull();
    await refused(
      'post',
      `/${v.id}/signatures`,
      alone,
      { row: 'RESIDUAL_RISKS_APPROVED', jobShown: 'مدير المكتب' },
      422,
      'COMBINED_DUTY_ACT_REASON_TOO_SHORT',
    );
    const reason = { combinedDutyReason: 'المكتب شخص واحد ولا زميل فيه' };
    await refused(
      'post',
      `/${v.id}/signatures`,
      alone,
      { row: 'MEASURES_APPROVED', jobShown: 'مدير المكتب', ...reason },
      409,
      'DPIA_ROW_ALREADY_SIGNED',
    );
    await sign('RESIDUAL_RISKS_APPROVED', reason);
    await sign('OFFICER_RECOMMENDATION', { summary: 'أوصي به', ...reason });
    await sign('RECOMMENDATION_ADOPTED', reason);
    await sign('RESULTS_REVIEWED', reason);
    const last = await sign('KEPT_UNDER_REVIEW', reason);
    expect(last.stage).toBe('SIGNED');
    expect(
      last.signatures.filter((s) => s.combinedDutyAct !== null),
    ).toHaveLength(5);
    expect(last.signatures[1].combinedDutyAct?.reason).toBe(
      reason.combinedDutyReason,
    );
    const list = await ok<{ stageCounts: Record<string, number> }>(
      'get',
      '',
      alone,
    );
    expect(list.stageCounts).toEqual({ WRITING: 0, SIGNING: 0, SIGNED: 1 });

    // The printed sheet: every string of the form, and the office's own line outside its frame.
    const row = await app
      .get(OrgContextService)
      .runAs(B, async () => app.get(DpiaAssessmentRepository).findById(v.id));
    const html = renderDpiaForm(row!);
    for (const text of Object.values(DPIA_OFFICIAL_FORM.documentation.rows)) {
      expect(html).toContain(text);
    }
    const [frame, outside] = html.split('</tbody>');
    expect(frame).not.toContain('ملاحظة من المكتب');
    expect(outside).toContain('ملاحظة من المكتب');
    expect(outside).toContain(reason.combinedDutyReason);
    expect(html).not.toMatch(/[٠-٩]/);
  });

  it('prints as a PDF, and the print is in the trail', async () => {
    const v = await closed(writer, 'طباعة');
    const res = await call('get', `/${v.id}/sheet`, signer);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    const rows = await rawPrisma.auditLogEntry.findMany({
      where: { organizationId: A, entityId: v.id },
      select: { action: true, afterValue: true },
    });
    expect(rows.map((r) => r.action)).toContain('EXPORT');
    // Decision 240/1: what was typed is not in a trail nobody can erase from.
    expect(JSON.stringify(rows)).not.toContain(WHOLE.need);
  }, 60_000);
});

describe('another office', () => {
  it('neither reads nor signs what is not its own, over HTTP or at the database', async () => {
    const v = await closed(writer, 'مكتب آخر');
    expect((await call('get', `/${v.id}`, alone)).status).toBe(404);
    expect(
      (
        await call('post', `/${v.id}/signatures`, alone, {
          row: 'MEASURES_APPROVED',
          jobShown: 'x',
        })
      ).status,
    ).toBe(404);
    for (const table of [
      'DpiaAssessment',
      'DpiaRisk',
      'DpiaMeasure',
      'DpiaSignature',
    ]) {
      const { rows } = await asAppRole(B, [
        `SELECT count(*)::int AS n FROM "${table}" WHERE "organizationId" = '${A}'`,
      ]);
      expect([table, rows[0].n]).toEqual([table, 0]);
    }
  });
});
