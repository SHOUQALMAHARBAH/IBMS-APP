import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';

import {
  createCorporateCustomer,
  ensureInsurersForOrg,
  getAs,
  isHalted,
  patchAs,
  postAs,
  runFullPipeline,
  type Actors,
  type Tally,
} from './seed-demo-core';
import { attempt } from './demo-seed-steps';
import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';

/*
 * MODULE 18 — THE DEMO'S RENEWALS, IN EVERY STATE A READER MEETS.
 *
 * In its own file, beside `seed-demo-core.ts`, because both engineers edit the demo seed and a
 * separate file is the edit that cannot collide.
 *
 * ⛔ THROUGH THE REAL ROUTES, as the branch manager — the demo role that holds `renewal.manage`
 * and `renewal.notice.record`. Nothing here writes a row: the cases and their opportunities are
 * opened by the sweep (`POST /renewal-cases/detect`), which is the only writer
 * `Opportunity.isRenewal` has, and every notice, request and outcome is one the product accepted.
 * The two reads of the database below only ask «did this already run» and «is anything there».
 *
 * ⛔ NO STATE IS A DRAW. Each case is given its part by its place in the list and by what it is
 * (how near its end is, whether art. 29/ج is derived for it), so the same database gives the same
 * demo, and a part that found no case is NAMED in the run's report instead of missing in silence.
 *
 * ⚠️ A SECOND RUN ADDS NOTHING: the sweep opens no second case for a policy, and the walk below
 * runs only while the office holds no renewal notice at all.
 */

interface WorkItem {
  id: string;
  policyId: string;
  customerId: string;
  customerLegalName: string;
  insuranceLine: string;
  opportunityId: string | null;
  daysToEnd: number | null;
  request: { state: string };
  insurerNotice: { state: string };
}

interface CaseRecord {
  terms: { kind: string; old: string | null }[];
}

const day = (offset: number): string =>
  new Date(todayInJordan().getTime() + offset * 86_400_000)
    .toISOString()
    .slice(0, 10);

/** How long before the end the demo's two notices «arrived»: one well before the law's last day
 *  and one well after it. Demo offsets — the law's own figure is read by the api, never here. */
const ON_TIME_DAYS_BEFORE_END = 50;
const LATE_DAYS_BEFORE_END = 20;

/** The day a notice «arrived»: so many days before the end, and never after today. */
function arrived(daysToEnd: number, daysBeforeEnd: number): string {
  return day(Math.min(0, daysToEnd - daysBeforeEnd));
}

/** A third more: the insurer's offer is dearer, which is what «worse terms» looks like. */
function dearer(premium: string): string {
  const [whole, fraction = '000'] = premium.split('.');
  const fils = BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0'));
  const more = (fils * 13n) / 10n;
  return `${more / 1000n}.${String(more % 1000n).padStart(3, '0')}`;
}

/** One renewal per state below, and one left exactly as the sweep opened it. */
const RENEWALS_WANTED = 10;
/** Six-month policies: they end in 62, 37, 52 and 30 days. */
const BEGAN_DAYS_AGO = [120, 145, 130, 152];

export interface DemoRenewalsReport {
  open: number;
  parts: Record<string, number>;
}

export async function seedDemoModule18(
  app: INestApplication<App>,
  orgId: string,
  orgSlug: string,
  actors: Actors,
  tally: Tally,
): Promise<DemoRenewalsReport> {
  const report: DemoRenewalsReport = { open: 0, parts: {} };
  const actor = actors.manager;
  if (!actor) {
    tally.errors.push(
      '[module18] no manager actor — `renewal.manage` and `renewal.notice.record` are his in the demo, so no renewal was walked',
    );
    return report;
  }
  const token = actor.token;

  // The sweep: opens what is due, and gives its opportunity to a case opened before module 18.
  await attempt(tally, 'm18Sweep', () =>
    postAs(app, token, '/renewal-cases/detect', {}),
  );

  const [insurerNotices, endNotices] = await Promise.all([
    rawPrisma.renewalInsurerNotice.count({ where: { organizationId: orgId } }),
    rawPrisma.policyEndNotice.count({ where: { organizationId: orgId } }),
  ]);
  if (insurerNotices + endNotices > 0) return report;

  const readPool = async () => {
    const page = await attempt(tally, 'm18WorkList', () =>
      getAs<{ items: WorkItem[] }>(
        app,
        token,
        '/renewal-cases/work?view=open&pageSize=200',
      ),
    );
    return (page?.items ?? []).filter(
      (item): item is WorkItem & { daysToEnd: number } =>
        item.daysToEnd !== null && item.daysToEnd > 0,
    );
  };
  const insurers = await ensureInsurersForOrg(orgId, tally);
  let pool = await readPool();
  /*
   * An office whose book is small (the third one has three policies) has fewer renewals than there
   * are states to show. It gets short policies of its own through the real pipeline, on customers
   * who have none — the last days spread, so one insurer's notice is late and another's is not.
   */
  const writers = (line: string) =>
    insurers.filter((insurer) => insurer.lines.includes(line)).length;
  /*
   * The second demo office's licence is past its date and awaits a declaration ON PURPOSE
   * (`expireOfficeLicenceAwaitingDeclaration`): it issues nothing until the presenter declares. So it
   * gets no new policy here and no renewal recorded as renewed, and a state its own book cannot
   * show is said and is not a failure of the run.
   */
  const lastTerm = await rawPrisma.brokerLicense.findFirst({
    where: { organizationId: orgId },
    orderBy: { expiresAt: 'desc' },
    select: { expiresAt: true },
  });
  const issues = lastTerm !== null && lastTerm.expiresAt.getTime() > Date.now();
  if (issues && pool.length < RENEWALS_WANTED) {
    const customers = (
      await rawPrisma.customer.findMany({
        where: {
          organizationId: orgId,
          blockedOn: null,
          identityErasedAt: null,
          // An individual is designed a private car; with fewer than three companies writing it his
          // request for quotations is refused by art. 15/د.
          ...(writers('Motor Comprehensive') >= 3
            ? {}
            : { customerType: 'CORPORATE' as const }),
        },
        select: {
          id: true,
          legalName: true,
          _count: { select: { policies: true } },
        },
        orderBy: { createdAt: 'asc' },
      })
    )
      .sort((x, y) => x._count.policies - y._count.policies)
      .slice(0, RENEWALS_WANTED - pool.length);
    const place = async (
      customer: { id: string; legalName: string },
      i: number,
    ) => {
      await runFullPipeline(
        app,
        actors,
        orgSlug,
        insurers,
        customer.id,
        tally,
        undefined,
        customer.legalName,
        {
          shortTerm: {
            beganDaysAgo: BEGAN_DAYS_AGO[i % BEGAN_DAYS_AGO.length],
          },
        },
      );
    };
    const sweepAgain = async () => {
      await attempt(tally, 'm18SweepAgain', () =>
        postAs(app, token, '/renewal-cases/detect', {}),
      );
      pool = await readPool();
    };
    for (const [i, customer] of customers.entries()) await place(customer, i);
    await sweepAgain();
    // The third office has five companies in all: what is still short comes from new ones.
    const short = RENEWALS_WANTED - pool.length;
    for (let i = 0; i < short; i += 1) {
      const customer = await attempt(tally, 'm18NewCompany', () =>
        createCorporateCustomer(app, actors),
      );
      if (customer) await place(customer, i);
    }
    if (short > 0) await sweepAgain();
  }
  report.open = pool.length;
  if (pool.length === 0) {
    tally.errors.push(
      `[module18] ${orgSlug}: the sweep opened no renewal — no demo policy ends inside the office's window, so the renewal screens are empty`,
    );
    return report;
  }

  const taken = new Set<string>();
  const take = (
    part: string,
    fits: (item: WorkItem & { daysToEnd: number }) => boolean = () => true,
  ) => {
    const found = pool.find((item) => !taken.has(item.id) && fits(item));
    if (!found) {
      // Named, never silent: the run says which state the demo lacks, and why.
      const lacks = `[module18] ${orgSlug}: no open renewal fits the part «${part}» (${pool.length} open, ${taken.size} already given a part)`;
      if (issues) tally.errors.push(lacks);
      else console.log(`  - ${lacks}; its licence awaits a declaration`);
      return undefined;
    }
    taken.add(found.id);
    report.parts[part] = (report.parts[part] ?? 0) + 1;
    return found;
  };

  const tellEndDate = (item: WorkItem, key: string) =>
    attempt(tally, key, () =>
      postAs(app, token, `/policies/${item.policyId}/end-notices`, {
        kind: 'END_DATE',
        toldOn: day(-1),
        channel: 'PHONE',
      }),
    );
  const premiumOf = async (item: WorkItem): Promise<string | undefined> => {
    const record = await attempt(tally, 'm18ReadRecord', () =>
      getAs<CaseRecord>(app, token, `/renewal-cases/${item.id}`),
    );
    return (
      record?.terms.find((row) => row.kind === 'PREMIUM')?.old ?? undefined
    );
  };
  const insurerNotice = (
    item: WorkItem,
    key: string,
    body: Record<string, unknown>,
  ) =>
    attempt(tally, key, () =>
      postAs(app, token, `/renewal-cases/${item.id}/insurer-notices`, body),
    );

  // Chosen FIRST, before a part that would take any renewal: the law's last day has passed with no
  // notice (the api says so), so one arriving now is late.
  const late = take(
    'insurer notice late, terms worse',
    (item) => item.insurerNotice.state === 'NEVER_CAME',
  );

  /*
   * ── ART. 29/ج — only where the article is derived: the contract is younger than the law and
   * the line is not compulsory motor. The six-month policies `runFullPipeline` places are these.
   */
  const derived = (item: WorkItem) => item.request.state === 'NO_REQUEST';

  // Requested twenty days ago, with the insurer the day after, and no refusal since: deemed accepted.
  const deemed = take(
    'renewal request deemed accepted (art. 29/ج)',
    (item) => derived(item) && item.daysToEnd >= 12,
  );
  if (deemed) {
    await attempt(tally, 'm18RequestDeemed', () =>
      patchAs(app, token, `/renewal-cases/${deemed.id}/renewal-request`, {
        requestedOn: day(-20),
        reachedInsurerOn: day(-19),
      }),
    );
    await tellEndDate(deemed, 'm18EndDateDeemed');
  }

  // Requested four days ago: the insurer still has days in which to refuse.
  const awaiting = take(
    'renewal request awaiting the insurer (art. 29/ج)',
    (item) => derived(item) && item.daysToEnd >= 27,
  );
  if (awaiting) {
    await attempt(tally, 'm18RequestAwaiting', () =>
      patchAs(app, token, `/renewal-cases/${awaiting.id}/renewal-request`, {
        requestedOn: day(-4),
        reachedInsurerOn: day(-3),
      }),
    );
  }

  /*
   * ── RENEWED: the notice came on time with the same terms, the customer was told, and the
   * renewal opportunity was carried to an issued policy that begins the day the old one ends.
   */
  // On a line three demo insurers write, or its request for quotations is refused by art. 15/د.
  const renewed = issues
    ? take(
        'renewed',
        (item) =>
          item.opportunityId !== null && writers(item.insuranceLine) >= 3,
      )
    : undefined;
  if (renewed?.opportunityId) {
    await tellEndDate(renewed, 'm18EndDateRenewed');
    const premium = await premiumOf(renewed);
    await insurerNotice(renewed, 'm18NoticeRenewed', {
      receivedOn: arrived(renewed.daysToEnd, ON_TIME_DAYS_BEFORE_END),
      wishesToRenew: true,
      ...(premium ? { premium } : {}),
    });
    await attempt(tally, 'm18IntentRenewed', () =>
      postAs(app, token, `/policies/${renewed.policyId}/end-notices`, {
        kind: 'INSURER_WISHES_TO_RENEW',
        toldOn: day(0),
        channel: 'EMAIL',
      }),
    );
    const issued = await runFullPipeline(
      app,
      actors,
      orgSlug,
      insurers,
      renewed.customerId,
      tally,
      undefined,
      renewed.customerLegalName,
      {
        resumeOpportunity: {
          opportunityId: renewed.opportunityId,
          designedLines: [renewed.insuranceLine],
        },
        renewsPolicyEndingInDays: renewed.daysToEnd,
      },
    );
    if (issued && !isHalted(issued)) {
      await attempt(tally, 'm18OutcomeRenewed', () =>
        postAs(app, token, `/renewal-cases/${renewed.id}/outcome`, {
          outcome: 'RENEWED',
        }),
      );
    } else {
      tally.errors.push(
        `[module18] ${orgSlug}: the renewal opportunity of «${renewed.customerLegalName}» did not reach an issued policy, so the demo has no renewal recorded as renewed`,
      );
    }
  }

  // ── THE NOTICE CAME LATE AND DEARER: worse terms, so new quotations are asked for. Left open.
  if (late) {
    const premium = await premiumOf(late);
    await insurerNotice(late, 'm18NoticeLate', {
      receivedOn: arrived(late.daysToEnd, LATE_DAYS_BEFORE_END),
      wishesToRenew: true,
      ...(premium ? { premium: dearer(premium) } : {}),
      exclusions: 'استثناء جديد أضافته الشركة عند التجديد (بيان تجريبي)',
    });
    await attempt(tally, 'm18TermsWorse', () =>
      patchAs(app, token, `/renewal-cases/${late.id}/flags`, {
        insurerTermsWorsened: true,
      }),
    );
  }

  // ── LOST ON PRICE: goes to the retention screen that exists.
  const lost = take('lost, with its reason');
  if (lost) {
    await tellEndDate(lost, 'm18EndDateLost');
    await attempt(tally, 'm18OutcomeLost', () =>
      postAs(app, token, `/renewal-cases/${lost.id}/outcome`, {
        outcome: 'LOST',
        reason: 'PRICE',
        note: 'وجد العميل سعراً أقل لدى وسيط آخر (بيان تجريبي)',
      }),
    );
  }

  // ── ON TIME, SAME TERMS, CUSTOMER TOLD — and still open: the next step is the opportunity.
  const told = take('notice on time, customer told of the wish to renew');
  if (told) {
    await tellEndDate(told, 'm18EndDateTold');
    const premium = await premiumOf(told);
    await insurerNotice(told, 'm18NoticeOnTime', {
      receivedOn: arrived(told.daysToEnd, ON_TIME_DAYS_BEFORE_END),
      wishesToRenew: true,
      ...(premium ? { premium } : {}),
    });
    await attempt(tally, 'm18IntentTold', () =>
      postAs(app, token, `/policies/${told.policyId}/end-notices`, {
        kind: 'INSURER_WISHES_TO_RENEW',
        toldOn: day(0),
        channel: 'TEXT_MESSAGE',
      }),
    );
  }

  // ── THE CUSTOMER DOES NOT WANT TO RENEW.
  const notWanted = take('customer does not want to renew');
  if (notWanted) {
    await tellEndDate(notWanted, 'm18EndDateNotWanted');
    await attempt(tally, 'm18OutcomeNotWanted', () =>
      postAs(app, token, `/renewal-cases/${notWanted.id}/outcome`, {
        outcome: 'NOT_WANTED',
        note: 'باع العميل المركبة ولم يعد بحاجة إلى التأمين (بيان تجريبي)',
      }),
    );
  }

  // ── THE INSURER SAID IT DOES NOT WISH TO RENEW: nothing to tell the customer of a wish.
  const declined = take('insurer does not wish to renew');
  if (declined) {
    await insurerNotice(declined, 'm18NoticeDeclined', {
      receivedOn: arrived(declined.daysToEnd, ON_TIME_DAYS_BEFORE_END),
      wishesToRenew: false,
    });
  }

  // ── ONLY THE END DATE TOLD. Whatever is left stays as the sweep opened it, on purpose: a list
  // whose every row has moved shows a reader no first step.
  const endOnly = take('only the end date told');
  if (endOnly) await tellEndDate(endOnly, 'm18EndDateOnly');

  return report;
}
