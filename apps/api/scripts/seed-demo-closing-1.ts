import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';
import { attempt } from './demo-seed-steps';
import {
  combinedDuty,
  getAs,
  postAs,
  postCollecting,
  type Actors,
  type Tally,
} from './seed-demo-core';
import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';

const day = (offset: number): string =>
  new Date(todayInJordan().getTime() + offset * 86_400_000)
    .toISOString()
    .slice(0, 10);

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
  { manager, finance }: Actors,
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
  await otherCurrency(app, orgId, { finance }, tally, made);
  await carriedPremiums(app, orgId, { finance, manager }, tally, made);
  return made;
}

/** Instalments of ordinary invoices nobody paid anything of yet, an insurer behind each, the newest first. */
const untouched = (orgId: string, take: number, atLeast = 0) =>
  rawPrisma.invoiceInstalment.findMany({
    where: {
      organizationId: orgId,
      collectedAt: null,
      closedUncollectedAt: null,
      amount: { gte: atLeast },
      receipts: { none: {} },
      cheques: { none: {} },
      directPayments: { none: {} },
      carriedByOffice: null,
      nonPaymentNotices: { none: {} },
      debtClosures: { none: {} },
      invoice: {
        status: { not: 'CANCELLED' },
        openingBalance: null,
        endorsementId: null,
        policy: { currency: 'JOD' },
      },
    },
    select: { id: true },
    orderBy: [{ createdAt: 'desc' }, { sequence: 'asc' }],
    take,
  });

/**
 * 252/3 — a cheque in dollars collected at the rate of another day, and part of the dollars turned into dinars by the
 * bank. ⚠️ The rates are demo figures: nothing fetches one.
 */
async function otherCurrency(
  app: INestApplication<App>,
  orgId: string,
  { finance }: Pick<Actors, 'finance'>,
  tally: Tally,
  made: Record<string, number>,
): Promise<void> {
  const seen = await rawPrisma.cheque.count({
    where: { organizationId: orgId, currency: { not: 'JOD' } },
  });
  if (seen > 0) return;
  const [n] = await untouched(orgId, 1, 400);
  if (!n) {
    console.log('  - [closing 1] no instalment left for a cheque in dollars');
    return;
  }
  const rate = (exchangeRate: string, daysAgo: number) => ({
    exchangeRate,
    rateDate: day(-daysAgo),
    rateSource: 'سعر البنك (تجريبي)',
  });
  const cheque = await attempt(tally, 'closing1DollarCheque', () =>
    postCollecting<{ id: string }>(app, finance.token, '/cheques', {
      direction: 'INCOMING',
      chequeNumber: '700901',
      bankName: 'بنك تجريبي',
      dueDate: day(-3),
      occurredOn: day(-5),
      holderName: 'صاحب الشيك (تجريبي)',
      instalmentId: n.id,
      currency: 'USD',
      currencyAmount: '500.000',
      ...rate('0.710', 5),
    }),
  );
  if (!cheque) return;
  const collected = await attempt(tally, 'closing1DollarCheque', () =>
    postAs(app, finance.token, `/cheques/${cheque.id}/steps`, {
      to: 'COLLECTED',
      occurredOn: day(-2),
      exchangeDifferenceSeen: true,
      ...rate('0.708', 2),
    }),
  );
  if (!collected) return;
  made.chequesInDollars = 1;
  const turned = await attempt(tally, 'closing1CurrencyExchange', () =>
    postAs(app, finance.token, '/trust-account/currency-exchanges', {
      series: 'GENERAL',
      currency: 'USD',
      currencyAmount: '200.000',
      dinars: '141.800',
      occurredOn: day(-1),
      reference: 'FX-DEMO-1',
    }),
  );
  if (turned) made.dollarsTurnedIntoDinars = 1;
}

/** 252/8 — premiums the office carried: one waits for its second person, one for the money, and one is paid. */
async function carriedPremiums(
  app: INestApplication<App>,
  orgId: string,
  { finance, manager }: Pick<Actors, 'finance' | 'manager'>,
  tally: Tally,
  made: Record<string, number>,
): Promise<void> {
  const seen = await rawPrisma.carriedPremiumPayment.count({
    where: { organizationId: orgId },
  });
  if (seen > 0) return;
  const steps = ['ask', 'approve', 'pay'] as const;
  const rows = await untouched(orgId, steps.length);
  if (rows.length < steps.length) {
    console.log(
      `  - [closing 1] ${rows.length} of ${steps.length} instalments left for premiums the office carried`,
    );
  }
  for (const [i, n] of rows.entries()) {
    const upTo = steps[i];
    await attempt(tally, 'closing1CarriedPremium', async () => {
      await postAs(app, finance.token, `/unpaid-premiums/${n.id}/carrying`, {
        way: 'OFFICE_DEBT',
        occurredOn: day(-2),
        declarationReason:
          'تأخر العميل، والشركة تطلب القسط لتبقى التغطية سارية (تجريبي)',
        declarationAcknowledged: true,
      });
      const { carried } = await postAs<{
        carried: { payments: { id: string }[] };
      }>(app, finance.token, `/unpaid-premiums/${n.id}/insurer-payments`, {
        reason: 'طلبت الشركة القسط هذا الأسبوع (تجريبي)',
      });
      const at = `/unpaid-premiums/insurer-payments/${carried.payments[0].id}`;
      if (upTo !== 'ask') {
        await postAs(app, manager.token, `${at}/decision`, {
          decision: 'APPROVED',
          ...combinedDuty(),
        });
      }
      if (upTo === 'pay') {
        await postAs(app, finance.token, `${at}/payment`, {
          occurredOn: day(-1),
          means: 'bank_transfer',
          reference: 'OWN-DEMO-1',
        });
      }
      made.carriedPremiums = (made.carriedPremiums ?? 0) + 1;
      return true;
    });
  }
}
