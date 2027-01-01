import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';
import { attempt } from './demo-seed-steps';
import { getAs, postAs, type Actors, type Tally } from './seed-demo-core';

/*
 * THE CLOSING STAGE, FIRST MESSAGE — the demo's own examples of what decision 252 added. Through the real routes,
 * as the person who holds the code; a second run adds nothing.
 */

interface OfficeQuestion {
  source: 'OFFICE';
  promptAr: string;
  prompt: string;
  type: string;
  optional: boolean;
  options?: { labelAr: string; label: string }[];
}

/** ⚠️ Every one may be left unanswered: other seeds and the live acts fill assessments in these offices. */
const OFFICE_QUESTIONS: Record<'INDIVIDUAL' | 'CORPORATE', OfficeQuestion[]> = {
  INDIVIDUAL: [
    {
      source: 'OFFICE',
      promptAr: 'كيف عرفت عن مكتبنا؟',
      prompt: 'How did you hear about our office?',
      type: 'choice',
      optional: true,
      options: [
        { labelAr: 'من صديق أو قريب', label: 'From a friend or relative' },
        { labelAr: 'من إعلان', label: 'From an advertisement' },
        { labelAr: 'من موقعنا على الإنترنت', label: 'From our website' },
      ],
    },
    {
      source: 'OFFICE',
      promptAr: 'ما أنسب وقت لنتصل بك؟',
      prompt: 'When is the best time to call you?',
      type: 'text',
      optional: true,
    },
  ],
  CORPORATE: [
    {
      source: 'OFFICE',
      promptAr: 'كم فرعاً للشركة داخل الأردن؟',
      prompt: 'How many branches does the company have in Jordan?',
      type: 'number',
      optional: true,
    },
  ],
};

export async function seedDemoClosing1(
  app: INestApplication<App>,
  orgId: string,
  { manager }: Actors,
  tally: Tally,
): Promise<Record<string, number>> {
  const made: Record<string, number> = {};
  for (const kind of ['INDIVIDUAL', 'CORPORATE'] as const) {
    const written = await rawPrisma.needsQuestionnaireVersion.count({
      where: {
        organizationId: orgId,
        customerKind: kind,
        publishedByUserId: { not: null },
      },
    });
    if (written > 0) continue;
    await attempt(tally, 'closing1Questionnaire', async () => {
      const now = await getAs<{
        current: { number: number };
        questions: Record<string, unknown>[];
      }>(app, manager.token, `/needs-questionnaires/${kind}`);
      const saved = await postAs(
        app,
        manager.token,
        `/needs-questionnaires/${kind}/versions`,
        {
          basedOn: now.current.number,
          questions: [
            ...now.questions.map((q) => ({
              id: q.id,
              source: q.source,
              promptAr: q.promptAr,
              prompt: q.prompt,
            })),
            ...OFFICE_QUESTIONS[kind],
          ],
        },
      );
      made.questionnaires = (made.questionnaires ?? 0) + 1;
      return saved;
    });
  }
  return made;
}
