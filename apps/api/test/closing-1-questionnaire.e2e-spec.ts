import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  bearer,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
  was201,
  type Actor,
} from './utils/gate-fixture';
import { codeOf } from './utils/money-fixture';

/**
 * CLOSING, FIRST MESSAGE, ITEM 7 (owner decision 252 items 1 and 10) — the office's own questions beside the
 * system's: written in versions, asked, kept, shown and printed, and never a reason for a cover.
 *
 * ⚠️ Two offices of its own, because a question added to the seeded office would be asked of every other test.
 */
interface Question {
  id: string;
  source: 'SYSTEM' | 'OFFICE';
  promptAr: string;
  prompt: string;
  type: string;
  options?: { value: string; labelAr: string; label: string }[];
  partOf?: string;
  stopped: boolean;
}
interface Questionnaire {
  current: { id: string; number: number; bySystem: boolean };
  questions: Question[];
  versions: {
    number: number;
    publishedByName: string | null;
    assessments: number;
  }[];
}
type Kind = 'INDIVIDUAL' | 'CORPORATE';

describe("closing 1 · item 7 — the office's own questions in the needs assessment (e2e)", () => {
  let app: INestApplication<App>;
  let manager: Actor;
  let clerk: Actor;
  let stranger: Actor;
  const office = `c1q-${runTag()}`;
  const other = `c1q-${runTag()}`;

  beforeAll(async () => {
    app = await createTestApp();
    for (const id of [office, other]) await standUpOffice(id, id);
    const codes = ['needs-questionnaire.manage', 'needs-assessment.read'];
    manager = await userIn(
      app,
      office,
      await roleWith(office, 'M', codes),
      'm',
    );
    stranger = await userIn(app, other, await roleWith(other, 'M', codes), 's');
    clerk = await userIn(
      app,
      office,
      await roleWith(office, 'C', [
        'needs-assessment.create',
        'needs-assessment.read',
      ]),
      'c',
    );
  });
  afterAll(async () => {
    await removeGateFixture([office, other]);
    await app?.close();
  }, 120_000);

  const get = (who: Actor, path: string) =>
    request(app.getHttpServer()).get(path).set(bearer(who.accessToken));
  const post = (who: Actor, path: string, body: object = {}) =>
    request(app.getHttpServer())
      .post(path)
      .set(bearer(who.accessToken))
      .send(body);
  const read = async (kind: Kind, who = manager) =>
    (await get(who, `/needs-questionnaires/${kind}`).expect(200))
      .body as Questionnaire;
  const publish = (kind: Kind, basedOn: number, questions: object[]) =>
    post(manager, `/needs-questionnaires/${kind}/versions`, {
      basedOn,
      questions,
    });
  const sent = (q: Question) => ({
    id: q.id,
    source: q.source,
    promptAr: q.promptAr,
    prompt: q.prompt,
    ...(q.source === 'OFFICE'
      ? { type: q.type, options: q.options, stopped: q.stopped }
      : {}),
  });
  async function customerOf(kind: Kind) {
    const customer = await rawPrisma.customer.create({
      data: {
        organizationId: office,
        customerType: kind,
        legalName: 'عميل أسئلة المكتب',
        ownerUserId: clerk.userId,
      },
    });
    const profile = await rawPrisma.riskProfile.create({
      data: { organizationId: office, customerId: customer.id, siteLabel: '' },
    });
    return profile.id;
  }
  async function asked(riskProfileId: string, who = clerk) {
    const res = await get(
      who,
      `/needs-assessments/questionnaire?riskProfileId=${riskProfileId}`,
    ).expect(200);
    return res.body as { versionId: string; questions: Question[] };
  }
  const noTo = (questions: Question[]) =>
    Object.fromEntries(
      questions
        .filter((q) => !q.partOf && q.source === 'SYSTEM')
        .map((q) => [q.id, q.type === 'number' ? 0 : false]),
    ) as Record<string, unknown>;

  it('an office that wrote nothing asks the system’s questions, and the screen names them as the system’s', async () => {
    const q = await read('CORPORATE');
    expect(q.current).toMatchObject({ number: 0, bySystem: true });
    expect(q.questions).toHaveLength(13);
    expect(q.questions.every((x) => x.source === 'SYSTEM')).toBe(true);
  });

  it('🔴 a question the office adds is asked, kept, shown and printed — and suggests no cover', async () => {
    const before = await read('CORPORATE');
    const saved = await publish('CORPORATE', 0, [
      {
        source: 'OFFICE',
        promptAr: 'كيف وصل إلى مكتبنا؟',
        type: 'choice',
        options: [{ labelAr: 'إعلان' }, { labelAr: 'صديق' }],
      },
      ...before.questions.map(sent),
    ]).expect(was201);
    const now = saved.body as Questionnaire;
    expect(now.current).toMatchObject({ number: 1, bySystem: false });
    const mine = now.questions[0];
    expect(mine).toMatchObject({
      source: 'OFFICE',
      promptAr: 'كيف وصل إلى مكتبنا؟',
    });

    const riskProfileId = await customerOf('CORPORATE');
    const { questions, versionId } = await asked(riskProfileId);
    expect(questions[0].promptAr).toBe('كيف وصل إلى مكتبنا؟');
    // It has no answer until somebody gives one.
    const missing = await post(clerk, '/needs-assessments', {
      riskProfileId,
      questionnaireVersionId: versionId,
      questionnaireAnswers: noTo(questions),
    }).expect(400);
    expect(codeOf(missing)).toBe('ANSWER_IS_MISSING');
    const made = await post(clerk, '/needs-assessments', {
      riskProfileId,
      questionnaireVersionId: versionId,
      questionnaireAnswers: {
        ...noTo(questions),
        [mine.id]: mine.options![1].value,
      },
    }).expect(was201);
    const assessment = made.body as {
      id: string;
      recommendedCoverageLines: string[];
      questionnaireAnswers: Record<string, unknown>;
    };
    expect(assessment.questionnaireAnswers[mine.id]).toBe(
      mine.options![1].value,
    );
    expect(assessment.recommendedCoverageLines).toEqual([]);
    const paper = await get(
      clerk,
      `/needs-assessments/${assessment.id}/paper`,
    ).expect(200);
    expect((paper.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    expect((await read('CORPORATE')).versions[0]).toMatchObject({
      number: 1,
      assessments: 1,
    });
  });

  it('🔴 an assessment keeps the questions it was asked when the office changes them after it', async () => {
    const now = await read('CORPORATE');
    const mine = now.questions[0];
    const riskProfileId = await customerOf('CORPORATE');
    const open = await asked(riskProfileId);
    // While the employee has the form open, the office stops the question and rewords another.
    await publish('CORPORATE', now.current.number, [
      ...now.questions.slice(1).map((q, at) => ({
        ...sent(q),
        ...(at === 0 ? { promptAr: 'هل للعميل محلّ يعمل فيه؟' } : {}),
      })),
      { ...sent(mine), stopped: true },
    ]).expect(was201);
    const made = await post(clerk, '/needs-assessments', {
      riskProfileId,
      questionnaireVersionId: open.versionId,
      questionnaireAnswers: {
        ...noTo(open.questions),
        [mine.id]: mine.options![0].value,
      },
    }).expect(was201);
    const id = (made.body as { id: string }).id;
    const shown = (
      await get(
        clerk,
        `/needs-assessments/questionnaire?needsAssessmentId=${id}`,
      )
    ).body as { questions: Question[] };
    expect(shown.questions.map((q) => q.id)).toContain(mine.id);
    const fresh = await asked(await customerOf('CORPORATE'));
    expect(fresh.questions.map((q) => q.id)).not.toContain(mine.id);
    expect(fresh.questions[0].promptAr).toBe('هل للعميل محلّ يعمل فيه؟');
    // And the database itself does not let an assessment change what it was asked.
    await expect(
      rawPrisma.needsAssessment.update({
        where: { id },
        data: { questionnaireVersionId: fresh.versionId },
      }),
    ).rejects.toThrow();
    await expect(
      rawPrisma.needsQuestionnaireVersion.update({
        where: { id: open.versionId },
        data: { questions: [] },
      }),
    ).rejects.toThrow();
  });

  it('⛔ a question of the system cannot be taken out, and two people saving at once are not one over the other', async () => {
    const now = await read('CORPORATE');
    expect(
      codeOf(
        await publish(
          'CORPORATE',
          now.current.number,
          now.questions.filter((q) => q.id !== 'employeeCount').map(sent),
        ).expect(400),
      ),
    ).toBe('SYSTEM_QUESTION_CANNOT_BE_REMOVED');
    expect(
      codeOf(
        await publish('CORPORATE', 0, now.questions.map(sent)).expect(409),
      ),
    ).toBe('QUESTIONNAIRE_CHANGED_MEANWHILE');
    const both = await Promise.all(
      [1, 2].map((n) =>
        publish('CORPORATE', now.current.number, [
          ...now.questions.map(sent),
          { source: 'OFFICE', promptAr: `سؤال ${n}`, type: 'text' },
        ]),
      ),
    );
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('⛔ only whoever holds the code changes them, and no office reads another’s', async () => {
    await get(clerk, '/needs-questionnaires/CORPORATE').expect(403);
    const mine = await read('CORPORATE');
    const theirs = await read('CORPORATE', stranger);
    expect(theirs.current.number).toBe(0);
    await get(
      stranger,
      `/needs-questionnaires/versions/${mine.current.id}`,
    ).expect(404);
  });

  it('an individual is asked about a regular income later, and «yes» leads to a life annuity', async () => {
    const riskProfileId = await customerOf('INDIVIDUAL');
    const { questions, versionId } = await asked(riskProfileId);
    expect(questions.map((q) => q.id)).toContain('wantsRegularIncome');
    const made = await post(clerk, '/needs-assessments', {
      riskProfileId,
      questionnaireVersionId: versionId,
      questionnaireAnswers: {
        wantsToInsure: ['travel'],
        whoIsCovered: ['customer'],
        hasCurrentInsurance: false,
        claimedInLastThreeYears: false,
        travelsRegularly: false,
        wantsRegularIncome: true,
      },
    }).expect(was201);
    expect(made.body).toMatchObject({
      recommendedCoverageLines: expect.arrayContaining([
        'Pension / Annuity',
      ]) as string[],
    });
  });
});
