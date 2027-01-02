import { OPEN_FILE } from './demo-open-file';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';
import { moneyDay } from './seed-demo-trend-dates';

import {
  attempt,
  getAs,
  isoDateDaysAgo,
  isoDateDaysFromNow,
  postAs,
  type Actors,
  type Tally,
} from './seed-demo-core';

/**
 * PART C — THE MONEY THE ACCOUNTING SCREENS READ, AND THE ROWS HER WALK ASKED FOR.
 *
 * Owner decision 197 rulings 4 and 5; message 71 items 10, 11 and 12.
 *
 * ## 🔴 WHY THIS IS A SEPARATE FILE AND NOT MORE OF `seed-demo-topup.script.ts`
 *
 * That script is a vitest harness around two parts, and importing a vitest file RUNS it — which is
 * the recorded reason `seed-demo-core.ts` exists at all. These steps are ordinary async functions
 * over the real api, so they belong where a test can import them without starting a seeder.
 *
 * ## ⚠️ EVERY STEP READS BEFORE IT WRITES — RULING 5, AND IT IS WHAT MAKES THE REST REACHABLE
 *
 * The owner ran the top-up on 7 December. It refused a second run (keyed on `PaymentChannel`), and
 * `DEMO_TOPUP_AGAIN=yes` would have written a SECOND set of channels and findings. So a step that
 * only works on a fresh database reaches her **never** — which is the whole of ruling 5: «ما كان
 * موجودًا يُترَك، وما كان ناقصًا يُضاف».
 *
 * ⟶ Each function below counts what exists and adds only the difference, and the shape is the one
 * `seedSampleTexts` already used: read, compare, skip with a printed reason. ⛔ There is no
 * `delete` and no `deleteMany` in this file, and nothing resets or empties anything.
 *
 * ## ⛔ AND EVERY WRITE GOES THROUGH THE REAL API AS A REAL EMPLOYEE
 *
 * Measured before writing a line: every code these steps need is held by a seeded actor, so ⛔ NO
 * GRANT and no permission code was minted (decision 131). The measurement is in the checklist row.
 */

/* ───────────────────────────────────────────────────────────────────────────────────────────────
 * ENGINEER-WRITTEN DEMO CONTENT — decision 191, registered in
 * `docs/arabic-written-by-engineer.md` §٢٥.
 *
 * ⚠️ TEST DATA, NOT SYSTEM TEXT, which is the same class as this seeder's existing
 * `AUDIT_FINDINGS`, its `priorClaimsHistorySummary` and its `siteLabel` — all engineer-written
 * Arabic demo content that has shipped for messages. Decision 194 ruling 2 states the principle in
 * as many words: «بيانات تجربة لا نصّ قانوني». They are registered all the same, because the
 * register is the mechanism that keeps the words hers to change.
 *
 * Each names something somebody in a Jordanian brokerage would actually write, so the screens read
 * as a real office's book rather than as filler.
 * ─────────────────────────────────────────────────────────────────────────────────────────────── */

/** Data-subject requests — the four PDPL rights, one request each. */
const DSR_REQUESTS = [
  {
    type: 'ACCESS',
    intakeChannel: 'WEBSITE_FORM',
    requestText:
      'أطلب نسخة من كل البيانات الشخصية المحفوظة عنّي وعن وثائق التأمين المسجّلة باسمي.',
  },
  {
    type: 'CORRECTION',
    intakeChannel: 'TELEPHONE',
    requestText:
      'رقم هاتفي المسجّل عندكم قديم، وأطلب تصحيحه إلى الرقم الذي زوّدت به الموظّف.',
  },
  {
    type: 'OBJECTION',
    intakeChannel: 'IN_PERSON',
    requestText:
      'أعترض على استخدام بياناتي لأي غرض تسويقي، وأطلب الاكتفاء بما تتطلّبه وثيقتي القائمة.',
  },
  {
    type: 'DELETION',
    intakeChannel: 'POST',
    requestText:
      'أطلب إتلاف بياناتي بعد انتهاء وثيقتي، في حدود ما لا يخالف مدد الحفظ النظامية.',
  },
] as const;

/** Data-sharing approvals — each a real reason a broker shares a file outside the office. */
const DATA_SHARING = [
  {
    classification: 'CONFIDENTIAL',
    channel: 'SECURE_SFTP',
    answers: {
      'sharing.recipient': 'شركة التأمين المكتتبة (وهمية)',
      'sharing.purpose': 'إصدار وثيقة أسطول المركبات',
      'sharing.dataCategories': 'ملف الاكتتاب وبيانات المركبات وسجلّ المطالبات',
      'sharing.place': 'الجهة المستقبِلة داخل الأردن',
      'sharing.legalBasis': 'ضرورة تعاقدية',
    },
  },
  {
    classification: 'CONFIDENTIAL',
    channel: 'VENDOR_SECURE_PORTAL',
    answers: {
      'sharing.recipient': 'مكتب معاينة وتسوية الخسائر (وهمي)',
      'sharing.purpose': 'تقدير خسارة حادث مركبة',
      'sharing.dataCategories': 'تقرير الحادث وصوره وبيانات المطالبة',
      'sharing.place': 'الجهة المستقبِلة داخل الأردن',
      'sharing.legalBasis': 'ضرورة تعاقدية',
    },
  },
  {
    classification: 'INTERNAL',
    channel: 'CBJ_REGULATORY_PORTAL',
    isRegulatoryChannel: true,
    answers: {
      'sharing.recipient': 'البنك المركزي الأردني',
      'sharing.purpose': 'رفع بيان العمولات الشهري',
      'sharing.dataCategories': 'مبالغ العمولات، ولا بيانات صحّية فيها',
      'sharing.place': 'الجهة المستقبِلة داخل الأردن',
      'sharing.legalBasis': 'التزام قانوني',
    },
  },
] as const;

/** The office's own risk register — five entries, one per category the config declares. */
const RISK_REGISTER = [
  {
    riskType: 'operational',
    description:
      'اعتماد إصدار الوثائق على موظّف واحد في فرع واحد، فغيابه يوقف الإصدار في ذلك الفرع.',
    mitigationAction:
      'تدريب موظّف ثانٍ على الإصدار في كل فرع، ومراجعة التغطية كل ربع سنة.',
  },
  {
    riskType: 'cyber',
    description:
      'وصول بيانات العملاء من أجهزة شخصية خارج المكتب دون تشفير القرص.',
    mitigationAction:
      'منع الوصول من جهاز غير مُدار، وتفعيل المصادقة الثنائية على كل حساب.',
  },
  {
    riskType: 'financial',
    description:
      'تأخّر تحويل الأقساط المحصَّلة إلى المؤمِّنين عن المدّة المتّفق عليها في بعض الحالات.',
    mitigationAction:
      'تقرير أسبوعي بالأقساط المستحقّة التحويل، ومتابعة من مدير الفرع.',
  },
  {
    riskType: 'compliance',
    description:
      'تجديد تراخيص الموظّفين لا يُتابَع مركزياً، فقد يعمل موظّف برخصة منتهية.',
    mitigationAction:
      'ربط تنبيه التجديد بتاريخ انتهاء كل رخصة، ومراجعة شهرية من الالتزام.',
  },
  {
    riskType: 'reputational',
    description:
      'تأخّر الردّ على شكاوى العملاء عن المدّة المعلنة في بعض الحالات، دون سبب مسجّل.',
    mitigationAction:
      'لوحة متابعة لمدد الاستجابة، وتصعيد آليّ عند تجاوز المدّة.',
  },
] as const;

/** Service requests — the three named types plus one other. */
const SERVICE_REQUESTS = [
  {
    requestType: 'certificate',
    detail: 'يطلب العميل شهادة تأمين لتقديمها إلى الجهة المستأجرة للعقار.',
  },
  {
    requestType: 'copy',
    detail: 'يطلب العميل نسخة من وثيقته وجدول التغطية للاحتفاظ بها.',
  },
  {
    requestType: 'change',
    detail: 'يطلب العميل تعديل عنوان المراسلة ورقم الهاتف على ملفّه.',
  },
] as const;

/** One PI risk event — a near-miss, which is what a PI register exists to record. */
/** The outcome of the request the seed fulfils. Engineer Arabic (191), registered. */
const SERVICE_REQUEST_OUTCOME =
  'أُرسلت نسخة الوثيقة وجدول التغطية إلى بريد العميل المسجّل، وأُثبت الإرسال في ملفّه.';

const PI_RISK_EVENT =
  'خطأ في نقل حدّ التغطية من عرض المؤمِّن إلى طلب الإصدار، اكتُشف قبل الإصدار وصُحِّح، ولم يصل إلى العميل.';

/* ───────────────────────────────────────────────────────────────────────────────────────────────
 * ITEM 10 — THE MONEY
 * ─────────────────────────────────────────────────────────────────────────────────────────────── */

/**
 * 🔴 `/insurer-accounting`'s REMITTANCE COLUMNS READ ZERO BECAUSE NOTHING EVER REMITTED — message
 * 71 item 10.
 *
 * Measured before writing this: the `Remittance` table holds ZERO rows on her database, and
 * `collectInvoice` drives an invoice to `RECONCILED` and stops there. `RECONCILED` is exactly the
 * state `POST /invoices/:id/remittance` needs, and `remittance.record` is FINANCE's — held by a
 * seeded actor, so ⛔ no grant.
 *
 * ⚠️ IDEMPOTENT BY READ. It asks for instalments reconciled and not sent, so a second run finds
 * nothing to do and says so. ⛔ No key is invented and nothing is deleted.
 *
 * ⛔ AND THE AMOUNT IS NOT SENT. `RecordRemittanceDto` takes `remittedAt` and an optional channel
 * and nothing else — the premium and the insurer are both derived server-side. A seeder that
 * passed a figure would be a second arithmetic for money the service owns.
 */
export async function remitReconciledInvoices(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<{ remitted: number; alreadyRemitted: number }> {
  if (!actors.finance) {
    tally.errors.push(
      "[remittance] no finance actor — `remittance.record` is FINANCE's alone (measured), so nothing was remitted",
    );
    return { remitted: 0, alreadyRemitted: 0 };
  }

  const alreadyRemitted = await rawPrisma.invoice.count({
    where: { organizationId: orgId, status: 'REMITTED' },
  });

  // Module 7 item 5 — the insurer is paid instalment by instalment, so this asks for instalments.
  const ready = await rawPrisma.invoiceInstalment.findMany({
    where: {
      organizationId: orgId,
      reconciledAt: { not: null },
      remittedAt: null,
      invoice: { status: { in: ['INVOICED', 'COLLECTED', 'RECONCILED'] } },
      exceptions: { none: { status: { not: 'resolved' } } },
    },
    select: { id: true, invoiceId: true, collectedAt: true },
    orderBy: [{ createdAt: 'asc' }, { sequence: 'asc' }],
  });

  let remitted = 0;
  for (const instalment of ready) {
    const ok = await attempt(tally, 'remittance', () =>
      postAs(
        app,
        actors.finance.token,
        `/invoices/${instalment.invoiceId}/remittance`,
        {
          instalmentId: instalment.id,
          // A day in the past, after the money came in: a remittance reads as something that happened.
          // Module 8 (owner decision 241/3): the real day of the transfer and its own reference.
          transferredOn: moneyDay(
            instalment.collectedAt ?? new Date(),
            `rem:${instalment.id}`,
            1,
            15,
          ).slice(0, 10),
          reference: `TRF-${instalment.id.slice(0, 8).toUpperCase()}`,
          means: 'bank_transfer',
        },
      ),
    );
    if (ok) remitted += 1;
  }
  return { remitted, alreadyRemitted };
}

/**
 * 🔴 AND THE OVERDUE AGEING BUCKETS CANNOT BE FILLED THROUGH THE API, WHICH IS REPORTED RATHER
 * THAN WORKED AROUND — message 71 item 10's own instruction («if the API refuses a past due date,
 * take the honest route the API allows and say which. Never write around a guard»).
 *
 * `/client-accounting`'s ageing report buckets an invoice by `dueDate` against today, so a row in
 * the 31–60 bucket needs a due date 31–60 days in the PAST. Measured, the api refuses one:
 * `invoice.service.ts` raises «dueDate {raw} is in the past — an invoice is due today or later.»
 * at the creation route, and there is no correction path — the same file states «Invoice figures
 * are recorded once — a correction is not yet supported.»
 *
 * ⛔ SO THE OVERDUE BUCKETS STAY ZERO, and that is a true statement about a book whose invoices
 * were all raised today. The honest routes the api DOES allow are taken: the `current` bucket is
 * filled by the invoices `driveIssuedPolicies` already raises, the collected and outstanding
 * columns by its receipts, and the remittance columns by the step above.
 *
 * ⛔ AND `rawPrisma` IS NOT USED TO BACKDATE ONE. Writing a past due date straight into the table
 * is exactly «writing around a guard», and the guard is a business rule about raising an invoice
 * rather than a technical obstacle.
 *
 * ⟶ What this function does is COUNT and report, so the figure appears in the run's own output
 * instead of in a comment nobody reads.
 */
export async function reportAgeingReach(orgId: string): Promise<{
  invoices: number;
  overdue: number;
  receipts: number;
  remittances: number;
}> {
  const [invoices, overdue, receipts, remittances] = await Promise.all([
    rawPrisma.invoice.count({ where: { organizationId: orgId } }),
    rawPrisma.invoice.count({
      where: { organizationId: orgId, dueDate: { lt: new Date() } },
    }),
    rawPrisma.receipt.count({ where: { organizationId: orgId } }),
    rawPrisma.remittance.count({ where: { organizationId: orgId } }),
  ]);
  return { invoices, overdue, receipts, remittances };
}

/* ───────────────────────────────────────────────────────────────────────────────────────────────
 * ITEM 11 — THE ROWS EVERY WALK NOTE ASKED FOR
 * ─────────────────────────────────────────────────────────────────────────────────────────────── */

/**
 * `/renewal-cases` — «بيانات لكل المراحل و اليوزكيسيز».
 *
 * ⚠️ A DETECTOR RATHER THAN A WRITER, which is why this is one call: `POST /renewal/detect` opens
 * a case for every policy inside the renewal window, and message 70 §4 made the seeder place
 * policies there on purpose (the band is derived from `DEFAULT_RENEWAL_WINDOW_DAYS`). So the rows
 * this screen needs are a consequence of data that already exists.
 *
 * ⚠️ IDEMPOTENT BY ITS OWN DESIGN — a detector re-run finds the same policies and does not open a
 * second case for one that has a case. ⛔ Which is why nothing is counted first here: the api
 * already owns that question, and a count in this file would be a second answer to it.
 *
 * ⟶ AND THEN SOME CASES ARE WALKED FORWARD, because a screen whose every row sits in the first
 * stage shows a reader one stage. The transition route takes the next status, and ⛔ the seeder
 * does not choose which are legal: it sends what `allowedNextStatuses` reports for each row, so a
 * workflow change moves the seed with it rather than leaving it writing a refused transition.
 */
export async function seedRenewalCases(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<{ detected: number; advanced: number }> {
  const actor = actors.manager ?? actors.sales;
  if (!actor) {
    tally.errors.push(
      '[renewalCases] no manager or sales actor — `renewal.manage` is theirs (measured), so no case was opened',
    );
    return { detected: 0, advanced: 0 };
  }

  await attempt(tally, 'renewalDetect', () =>
    postAs(app, actor.token, '/renewal-cases/detect', {}),
  );

  const cases = await rawPrisma.renewalCase.findMany({
    where: { organizationId: orgId },
    select: { id: true, status: true },
    orderBy: { createdAt: 'asc' },
  });

  /*
   * ⚠️ EVERY THIRD CASE IS LEFT WHERE THE DETECTOR PUT IT, deliberately: a register whose every
   * row has moved on shows a reader no first stage, which is the same defect as one where nothing
   * has moved. The share is CHOSEN rather than drawn — this seeder's own halted-chain chooser
   * records that a stage depending on a draw «silently produce[s] nothing» on an unlucky run.
   */
  let advanced = 0;
  for (let i = 0; i < cases.length; i += 1) {
    if (i % 3 === 2) continue;
    /*
     * 🔴 AND ONLY A CASE STILL AT `RENEWAL_DUE` IS MOVED, which is the half a first draft of this
     * function got wrong. Without it a second run would post `IN_PROGRESS` to a case that is
     * ALREADY `IN_PROGRESS`, the workflow engine would refuse it, and every refusal would land in
     * the run's error tally -- so the script would «fail nothing» only in the sense that it kept
     * going. Owner decision 197 ruling 5 asks for a second run that adds nothing AND reports
     * nothing, and a status read is what delivers both.
     */
    if (cases[i].status !== 'RENEWAL_DUE') continue;
    const ok = await attempt(tally, 'renewalAdvance', () =>
      /*
       * 🔴 `toStatus`, NOT `status`, AND `IN_PROGRESS`, NOT A WORD I INVENTED. My first version
       * sent `{ status: 'CONTACTED' }` -- a field the DTO does not declare and a status
       * `RenewalStatus` does not have. ⚠️ `postAs` takes an untyped body, so `tsc` had nothing to
       * say and this would have been a 422 counted as one more line in the run's error tally.
       *
       * ⟶ Read off the two sources that own it: `TransitionRenewalCaseDto` declares `toStatus`,
       * and `WORKFLOW_TRANSITIONS.RenewalCase` gives `RENEWAL_DUE: ['IN_PROGRESS', 'LAPSED']` --
       * so `IN_PROGRESS` is the one forward move a freshly detected case can make.
       */
      postAs(app, actor.token, `/renewal-cases/${cases[i].id}/transition`, {
        toStatus: 'IN_PROGRESS',
      }),
    );
    if (ok) advanced += 1;
  }
  return { detected: cases.length, advanced };
}

/**
 * `/bank-reconciliation` — «تعذّر تحميل بعض القوائم» on a screen whose register was EMPTY.
 *
 * Measured on her database 2026-12-12: `ReconciliationException` holds ZERO rows, so the screen
 * her walk complains about had nothing to show at all.
 *
 * ## ⚠️ THE EXCEPTION IS RAISED BY A STATEMENT THAT DISAGREES, WHICH IS THE WHOLE POINT
 *
 * `POST /reconciliation/detect` takes the insurer's statement line by line and compares each
 * figure against the invoice. An exception exists only where the two DISAGREE — so a seed that
 * sent the invoice's own total would drive the detector and raise nothing, and the screen would
 * still be empty with the run reporting success.
 *
 * ⟶ So two lines are deliberately short by a few fils and one is over, which is what a real
 * statement looks like. ⛔ And the AMOUNT is not invented from nothing: it is the invoice's own
 * total moved by a stated step, so a reader comparing the row against the invoice sees exactly the
 * difference the exception names.
 *
 * ⚠️ IDEMPOTENT BY READ on the exception table, because the detector would raise the same
 * exceptions again on a second run -- it compares what it is given against what is stored, and
 * nothing about having run before changes that.
 */
export async function seedReconciliationExceptions(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<number> {
  if (!actors.finance) {
    tally.errors.push(
      "[reconciliation] no finance actor -- `reconciliation-exception.investigate` is FINANCE's alone (measured)",
    );
    return 0;
  }

  const already = await rawPrisma.reconciliationException.count({
    where: { organizationId: orgId },
  });
  if (already > 0) return 0;

  /*
   * ⚠️ INVOICES THAT HAVE BEEN RECEIPTED, so there is money to disagree about. An invoice nobody
   * has paid reconciles against nothing, and an exception on one would be a finding about a
   * statement line that should not exist yet.
   */
  const invoices = await rawPrisma.invoice.findMany({
    where: {
      organizationId: orgId,
      status: { in: ['RECONCILED', 'REMITTED'] },
    },
    select: {
      id: true,
      instalments: {
        select: { id: true, premiumAmount: true },
        orderBy: { sequence: 'asc' },
        take: 1,
      },
    },
    orderBy: { createdAt: 'asc' },
    take: 3,
  });
  if (invoices.length === 0) return 0;

  /* Two short and one over, in fils -- what a real statement looks like. */
  const DRIFT = ['-2.500', '-11.000', '7.250'];
  const lines = invoices.map((inv, i) => ({
    invoiceId: inv.id,
    instalmentId: inv.instalments[0].id,
    // What the insurer says it received, beside the premium the office sent on that instalment.
    insurerStatementAmount: inv.instalments[0].premiumAmount
      .plus(DRIFT[i % DRIFT.length])
      .toFixed(3),
  }));

  const ok = await attempt(tally, 'reconciliationDetect', () =>
    postAs(app, actors.finance.token, '/reconciliation-exceptions/detect', {
      lines,
    }),
  );
  if (!ok) return 0;

  return rawPrisma.reconciliationException.count({
    where: { organizationId: orgId },
  });
}

/**
 * `/dsr` — the statutory PDPL queue, which held nothing.
 *
 * ⚠️ ONE REQUEST PER RIGHT, and each on a DIFFERENT intake channel, because `DsrIntakeChannel`'s
 * four members are what a reader uses to tell a telephone request from a posted one — and a queue
 * where every row arrived through the website shows that column doing nothing.
 */
export async function seedDsrs(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<number> {
  /*
   * ⚠️ COMPLIANCE, AND THERE IS NO `dpo` ACTOR — `tsc` named my first version's `actors.dpo`.
   * `ActorKey` has ten members and the DPO is not among them: the ROLE is seeded, and no demo
   * PERSON is on it. Measured, `dsr.log` reaches compliance, claims, finance and sales, so this
   * step has an actor without inventing one. ⛔ And no account was added: a second actor is a
   * decision about the demo's cast (the `managerApprover` precedent), not a seeding convenience.
   */
  const actor = actors.compliance ?? actors.claims;
  if (!actor) {
    tally.errors.push(
      '[dsr] no compliance or claims actor — `dsr.log` is theirs (measured)',
    );
    return 0;
  }

  const already = await rawPrisma.dataSubjectRequest.count({
    where: { organizationId: orgId },
  });
  if (already >= DSR_REQUESTS.length) return 0;

  const customers = await rawPrisma.customer.findMany({
    where: { organizationId: orgId },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
    take: DSR_REQUESTS.length,
  });
  if (customers.length === 0) return 0;

  let created = 0;
  for (let i = already; i < DSR_REQUESTS.length; i += 1) {
    const row = DSR_REQUESTS[i];
    const ok = await attempt(tally, 'dsr', () =>
      postAs(app, actor.token, '/dsr', {
        customerId: customers[i % customers.length].id,
        type: row.type,
        intakeChannel: row.intakeChannel,
        requestText: row.requestText,
        referToOfficer: true,
      }),
    );
    if (ok) created += 1;
  }
  return created;
}

/**
 * `/data-sharing-approvals` — three requests, each a real reason a file leaves the office.
 *
 * ⛔ NO VENDOR IS NAMED on two of the three, deliberately: `vendorId` is optional and a share to
 * the MAINTAINER (the insurer, the regulator) is not a vendor share. Naming one would put a false
 * statement about who received the data into the record that exists to prove it.
 */
export async function seedDataSharingApprovals(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<number> {
  const actor = actors.compliance ?? actors.sales;
  if (!actor) {
    tally.errors.push(
      '[dataSharing] no compliance or sales actor — `data-sharing.request` is theirs (measured)',
    );
    return 0;
  }

  const already = await rawPrisma.dataSharingApproval.count({
    where: { organizationId: orgId },
  });
  if (already >= DATA_SHARING.length) return 0;

  const form = await attempt(tally, 'dataSharingForm', () =>
    getAs<{ boxes: { key: string; meaning: string | null }[] }>(
      app,
      actor.token,
      '/data-sharing-approvals/form',
    ),
  );
  if (!form) return 0;

  let created = 0;
  for (let i = already; i < DATA_SHARING.length; i += 1) {
    const { answers, ...row } = DATA_SHARING[i];
    const ok = await attempt(tally, 'dataSharingApproval', () =>
      postAs(app, actor.token, '/data-sharing-approvals', {
        ...row,
        answers: form.boxes.flatMap(({ key, meaning }) =>
          meaning && meaning in answers
            ? [{ key, value: answers[meaning as keyof typeof answers] }]
            : [],
        ),
      }),
    );
    if (ok) created += 1;
  }
  return created;
}

/**
 * `/operational-pi-risk` — «بدها بيانات مش تضل فاضية»: the risk register, the PI policy and a PI
 * risk event, which are its three tabs.
 *
 * ⚠️ ONE ENTRY PER CATEGORY the config declares, so the register's own filter has something to
 * filter: five rows all `operational` would make that control look broken.
 *
 * ⚠️ AND THE PI POLICY IS CREATED BEFORE THE EVENT, because an event may be tied to one — which is
 * also what gives item 7's new picker something to pick.
 */
export async function seedOperationalPiRisk(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<{ risks: number; piPolicies: number; events: number }> {
  if (!actors.compliance) {
    tally.errors.push(
      "[piRisk] no compliance actor — `risk-register.manage` and `pi-policy.manage` are COMPLIANCE's (measured)",
    );
    return { risks: 0, piPolicies: 0, events: 0 };
  }
  const token = actors.compliance.token;

  /* ── the register ─────────────────────────────────────────────────────────────────────────── */
  const haveRisks = await rawPrisma.riskRegisterItem.count({
    where: { organizationId: orgId },
  });
  let risks = 0;
  for (let i = haveRisks; i < RISK_REGISTER.length; i += 1) {
    const row = RISK_REGISTER[i];
    const ok = await attempt(tally, 'riskRegisterItem', () =>
      postAs(app, token, '/risk-register', {
        riskType: row.riskType,
        description: row.description,
        mitigationAction: row.mitigationAction,
        /* Logged over the last quarter rather than all today, so the register reads as a book. */
        loggedAt: isoDateDaysAgo(10 + i * 14),
      }),
    );
    if (ok) risks += 1;
  }

  /*
   * ⚠️ ONE RISK CLOSED, so the register is not five rows in one state. `RISK_REGISTER_STATUSES`
   * is exactly `open` and `closed` — there is no middle — so closing one is the only way the
   * screen's filter has two answers and its state column two values.
   *
   * ⛔ The reputational one, chosen rather than drawn: it is the row whose mitigation is a
   * quarterly review, so a closed one reads as a review that happened. A random pick would
   * sometimes close the cyber row, whose mitigation is a control still in force.
   *
   * ⚠️ IDEMPOTENT BY READ on the closed count, and the read is what makes a second run cost one
   * query rather than one refused act.
   */
  const alreadyClosed = await rawPrisma.riskRegisterItem.count({
    where: { organizationId: orgId, status: 'closed' },
  });
  if (alreadyClosed === 0) {
    const reputational = await rawPrisma.riskRegisterItem.findFirst({
      where: {
        organizationId: orgId,
        riskType: 'reputational',
        status: 'open',
      },
      select: { id: true },
    });
    if (reputational) {
      await attempt(tally, 'riskRegisterClose', () =>
        postAs(app, token, `/risk-register/${reputational.id}/close`, {}),
      );
    }
  }

  /* One risk the office lives with until a day, beside its plan. */
  const accepted = await rawPrisma.riskRegisterItem.findFirst({
    where: {
      organizationId: orgId,
      status: 'open',
      acceptedUntil: null,
      mitigationAction: { not: null },
    },
    orderBy: { loggedAt: 'asc' },
    select: { id: true },
  });
  const standing = await rawPrisma.riskRegisterItem.count({
    where: { organizationId: orgId, acceptedUntil: { not: null } },
  });
  if (accepted && standing === 0) {
    await attempt(tally, 'riskRegisterAccept', () =>
      postAs(app, token, `/risk-register/${accepted.id}/accept`, {
        acceptedUntil: isoDateDaysAgo(-60),
        reason: 'المعالجة تحتاج إلى مورّد جديد، والعقد قيد التفاوض',
      }),
    );
  }

  /* ── the office's own PI cover ────────────────────────────────────────────────────────────── */
  const havePolicies = await rawPrisma.professionalIndemnityPolicy.count({
    where: { organizationId: orgId },
  });
  let piPolicies = 0;
  if (havePolicies === 0) {
    /*
     * ⚠️ TWO ROWS, NOT ONE, and the reason is a property of the model: renewal makes a NEW
     * `ProfessionalIndemnityPolicy` rather than updating one, so a register holding exactly one is
     * a register nobody has renewed. The expired one is what makes the screen's lapse state
     * visible at all.
     */
    const ok1 = await attempt(tally, 'piPolicy', () =>
      postAs(app, token, '/pi-policy', {
        insurerName: 'الشركة الأردنية لإعادة التأمين',
        coverageLimit: '500000.000',
        expiresAt: isoDateDaysFromNow(300),
        claimsHistorySummary:
          'لا مطالبات مسؤولية مهنية في الثلاث سنوات الماضية.',
      }),
    );
    if (ok1) piPolicies += 1;
    const ok2 = await attempt(tally, 'piPolicyPrior', () =>
      postAs(app, token, '/pi-policy', {
        insurerName: 'شركة التأمين الأردنية',
        coverageLimit: '300000.000',
        expiresAt: isoDateDaysAgo(40),
      }),
    );
    if (ok2) piPolicies += 1;
  }

  /* ── one near-miss ────────────────────────────────────────────────────────────────────────── */
  const haveEvents = await rawPrisma.professionalIndemnityRiskEvent.count({
    where: { organizationId: orgId },
  });
  let events = 0;
  if (haveEvents === 0) {
    const current = await rawPrisma.professionalIndemnityPolicy.findFirst({
      where: { organizationId: orgId, expiresAt: { gt: new Date() } },
      select: { id: true },
    });
    const ok = await attempt(tally, 'piRiskEvent', () =>
      postAs(app, token, '/pi-risk-events', {
        description: PI_RISK_EVENT,
        ...(current ? { piPolicyId: current.id } : {}),
      }),
    );
    if (ok) events += 1;
  }

  return { risks, piPolicies, events };
}

/**
 * `/service-requests` — the queue an officer works, which held nothing.
 *
 * ⚠️ ONE PER TYPE the config declares, for the same reason the risk register gets one per
 * category: a queue whose every row is a certificate request shows its type column doing nothing.
 */
export async function seedServiceRequests(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<number> {
  const actor = actors.sales ?? actors.manager;
  if (!actor) {
    tally.errors.push(
      '[serviceRequests] no sales or manager actor — `service-request.manage` is theirs (measured)',
    );
    return 0;
  }

  const already = await rawPrisma.serviceRequest.count({
    where: { organizationId: orgId },
  });

  /*
   * ⚠️ NO EARLY RETURN HERE, and the probe is what taught it. This was `if (already >= length)
   * return 0`, which was right while creating was all this step did -- and once the step also
   * WORKS two of the requests, that return skipped the acts on every database that already had
   * the three rows, which is every database the top-up is for. Measured: the risks advanced and
   * the requests did not.
   */
  let created = 0;
  if (already < SERVICE_REQUESTS.length) {
    const customers = await rawPrisma.customer.findMany({
      where: { organizationId: orgId, ...OPEN_FILE },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
      take: SERVICE_REQUESTS.length,
    });
    for (
      let i = already;
      customers.length > 0 && i < SERVICE_REQUESTS.length;
      i += 1
    ) {
      const row = SERVICE_REQUESTS[i];
      const ok = await attempt(tally, 'serviceRequest', () =>
        postAs(app, actor.token, '/service-requests', {
          customerId: customers[i % customers.length].id,
          requestType: row.requestType,
          detail: row.detail,
        }),
      );
      if (ok) created += 1;
    }
  }

  /*
   * ⚠️ TWO OF THE THREE ARE WORKED, so the queue carries three of its four states. The officer's
   * screen sorts by its SLA and the status column is what tells them which rows are theirs to
   * pick up — with every row `open` that column says nothing.
   *
   * ⛔ `start` takes no body and `fulfil` takes an outcome note, which is a sentence the engineer
   * writes (191) and is registered: it says what was actually done, because an outcome note
   * reading «done» is the empty cell this product has been closing all message.
   *
   * ⚠️ IDEMPOTENT BY READ: a second run finds nothing left at `open` beyond the one it means to
   * leave there, so it presses nothing. ⛔ And `assign` is NOT called — it needs a user id, and
   * assigning a request to an account the office may rename is a fact about staffing the seed has
   * no business asserting.
   */
  const open = await rawPrisma.serviceRequest.findMany({
    where: { organizationId: orgId, status: 'open' },
    select: { id: true, requestType: true },
    orderBy: { createdAt: 'asc' },
  });
  if (open.length === SERVICE_REQUESTS.length) {
    await attempt(tally, 'serviceRequestStart', () =>
      postAs(app, actor.token, `/service-requests/${open[0].id}/start`, {}),
    );
    const second = open[1];
    if (second) {
      await attempt(tally, 'serviceRequestStartSecond', () =>
        postAs(app, actor.token, `/service-requests/${second.id}/start`, {}),
      );
      await attempt(tally, 'serviceRequestFulfil', () =>
        postAs(app, actor.token, `/service-requests/${second.id}/fulfil`, {
          outcomeNote: SERVICE_REQUEST_OUTCOME,
        }),
      );
    }
  }

  return created;
}

/**
 * `/consent` — the register, which read empty.
 *
 * ⚠️ AND A WITHDRAWN ONE IS INCLUDED, which is the half the screen's status column exists for: a
 * register where every consent is live shows two of its three branches never. The withdrawal goes
 * through the product's own route, so the statutory SLA timer it starts is real.
 *
 * ⛔ AND NO MARKETING CONSENT IS GRANTED FOR A CUSTOMER WHO DID NOT ASK. The privacy standard's
 * §6.3 forbids bundling contract consent with marketing consent, so the marketing rows are
 * `granted: false` — which is also the state `/communications`' lawfulness line is interesting
 * about.
 */
export async function seedConsents(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<{ created: number; withdrawn: number }> {
  /* ⚠️ No `dpo` actor exists — see `seedDsrs`. `consent.manage` reaches sales, claims and
     placement, measured. */
  const actor = actors.sales ?? actors.claims ?? actors.placement;
  if (!actor) {
    tally.errors.push(
      '[consent] no sales, claims or placement actor — `consent.manage` is theirs (measured)',
    );
    return { created: 0, withdrawn: 0 };
  }

  const customers = await rawPrisma.customer.findMany({
    where: { organizationId: orgId, ...OPEN_FILE },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
    take: 6,
  });
  if (customers.length === 0) return { created: 0, withdrawn: 0 };

  const PLAN = [
    { purpose: 'UNDERWRITING', granted: true, channel: 'SIGNED_FORM' },
    { purpose: 'KYC_AML', granted: true, channel: 'IN_PERSON' },
    { purpose: 'CLAIMS', granted: true, channel: 'PHONE' },
    { purpose: 'SHARING_WITH_INSURER', granted: true, channel: 'SIGNED_FORM' },
    { purpose: 'MARKETING', granted: false, channel: 'IN_PERSON' },
    { purpose: 'MARKETING', granted: true, channel: 'SIGNED_FORM' },
  ] as const;

  let created = 0;
  const grantedIds: string[] = [];
  for (let i = 0; i < PLAN.length && i < customers.length; i += 1) {
    const row = PLAN[i];
    /*
     * ⚠️ READ PER (customer, purpose), which is the key a second run would duplicate on. ⛔ Not a
     * table-wide count: the seeder's own consent CAPTURE at the onboarding touchpoints already
     * writes rows, so a total would skip this step on a database that has those and none of these.
     */
    const have = await rawPrisma.consentRecord.count({
      where: {
        organizationId: orgId,
        customerId: customers[i].id,
        purpose: row.purpose,
      },
    });
    if (have > 0) continue;
    const body = await attempt(tally, 'consentRecord', () =>
      postAs(app, actor.token, '/consent-records', {
        customerId: customers[i].id,
        purpose: row.purpose,
        granted: row.granted,
        channel: row.channel,
      }),
    );
    if (body) {
      created += 1;
      if (row.granted) grantedIds.push((body as { id: string }).id);
    }
  }

  /*
   * ONE WITHDRAWAL, through the product's own route. ⚠️ The LAST granted row rather than the
   * first, so the register shows a live consent above a withdrawn one and the column's two states
   * are both on the first screen of rows.
   */
  let withdrawn = 0;
  const target = grantedIds[grantedIds.length - 1];
  if (target) {
    /*
     * 🔴 TWO STEPS, NOT ONE, AND MY FIRST VERSION POSTED A ROUTE THAT DOES NOT EXIST
     * (`/consent-records/:id/withdraw`). Withdrawal is `request-withdrawal` then
     * `confirm-withdrawal` — the two-step statutory flow Part D M03 built, where the REQUEST
     * starts the PDPL SLA timer and the CONFIRMATION resolves it.
     *
     * ⟶ So the seed drives BOTH, which is what makes the register's withdrawn state real rather
     * than a status written straight into a column. ⛔ And both go through the product's own
     * routes, so the timer this starts is the one a compliance officer would see.
     */
    const asked = await attempt(tally, 'consentWithdrawalRequested', () =>
      postAs(
        app,
        actor.token,
        `/consent-records/${target}/request-withdrawal`,
        {},
      ),
    );
    if (asked) {
      const done = await attempt(tally, 'consentWithdrawalConfirmed', () =>
        postAs(
          app,
          actor.token,
          `/consent-records/${target}/confirm-withdrawal`,
          { reason: 'لا يرغب باستقبال العروض', toldChannel: 'PHONE' },
        ),
      );
      if (done) withdrawn += 1;
    }
  }

  return { created, withdrawn };
}
