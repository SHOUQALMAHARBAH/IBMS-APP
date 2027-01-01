import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { vi } from 'vitest';
import { prisma as rawPrisma } from '@ibms/db';

import { CustomerMessageRepository } from '../src/repositories/customer-message.repository';
import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';
import { OPEN_FILE } from './demo-open-file';
import { attempt } from './demo-seed-steps';
import {
  bearer,
  enrolMfa,
  loginActor,
  postAs,
  postCollecting,
  type Actors,
  type Tally,
} from './seed-demo-core';
import {
  DEMO_INSURER_COMPANIES,
  demoCompanyActorEmail,
} from './seed-demo-insurer-companies';
import { releaseCompanyAccounts } from './seed-demo-module-19-issuing';

/*
 * MODULE 17 — WHAT THE CUSTOMER RECEIVES, AND WHAT A COMPANY SEES OF THE TRANSFERS MADE TO IT.
 *
 * Through the real routes. The reads of the database only ask which record there is to act on.
 *
 *   transfers   on the policies the portal brought in: one waiting, one confirmed, one that differs;
 *   notices     what a company began from its side: one waiting at the office, one answered;
 *   second person   one change written at the second company that waits for a colleague. Its setting is
 *                   put back to one person afterwards, which is how every company begins;
 *   statements  prepared, handed over by hand and by post, in large type, sent and not arrived (a demo
 *               has no mailbox), cut off while leaving, with a consent to e-mail recorded.
 *
 * The automatic sending stays off: it is the office's own choice.
 *
 * A second run adds nothing: an office that holds one statement is left alone.
 */

const day = (offset: number): string =>
  new Date(todayInJordan().getTime() + offset * 86_400_000)
    .toISOString()
    .slice(0, 10);

const PAPER = Buffer.from(
  '%PDF-1.4\n% NOT A REAL DOCUMENT -- DEMO DATA\n%%EOF\n',
  'utf8',
);

interface PortalPolicy {
  gatePolicyId: string;
  companySlug: string;
  policyId: string;
}

export async function seedDemoModule17(
  app: INestApplication<App>,
  orgId: string,
  orgSlug: string,
  actors: Actors,
  tally: Tally,
): Promise<Record<string, number>> {
  const made: Record<string, number> = {};
  if (
    (await rawPrisma.customerStatement.count({
      where: { organizationId: orgId },
    })) > 0
  ) {
    return made;
  }
  const step = async <T>(key: string, act: () => Promise<T>) => {
    const done = await attempt(tally, key, act);
    if (done !== undefined) made[key] = (made[key] ?? 0) + 1;
    return done;
  };
  const lacks = (what: string) =>
    console.log(`  - [module17] ${orgSlug}: no record for «${what}»`);

  const portal = await portalPolicies(orgId);
  const slugs = [...new Set(portal.map((p) => p.companySlug))];
  const signedIn = new Map<string, string>();
  if (slugs.length > 0) {
    await releaseCompanyAccounts(slugs);
    for (const slug of slugs) {
      const token = await step('m17CompanySignIn', async () => {
        const t = await loginActor(
          app,
          demoCompanyActorEmail(slug, 'approver'),
        );
        await enrolMfa(app, t);
        return t;
      });
      if (token) signedIn.set(slug, token);
    }
    await transfers(app, orgId, actors, portal, signedIn, step, lacks);
    await notices(app, actors, portal, signedIn, step);
    await releaseCompanyAccounts(slugs);
  } else {
    lacks('a policy the portal brought in');
  }
  await statements(app, orgId, actors, step, lacks);
  return made;
}

type Step = <T>(key: string, act: () => Promise<T>) => Promise<T | undefined>;

/** The policies the companies issued through the portal and the office received, oldest first. */
async function portalPolicies(orgId: string): Promise<PortalPolicy[]> {
  const rows = await rawPrisma.policy.findMany({
    where: {
      organizationId: orgId,
      status: 'ACTIVE',
      gatePolicyId: { not: null },
    },
    select: { id: true, gatePolicyId: true },
    orderBy: { createdAt: 'asc' },
  });
  const gate = await rawPrisma.gatePolicy.findMany({
    where: { id: { in: rows.map((r) => r.gatePolicyId!) } },
    select: { id: true, companyOrganizationId: true },
  });
  return rows.map((r) => ({
    gatePolicyId: r.gatePolicyId!,
    policyId: r.id,
    companySlug: DEMO_INSURER_COMPANIES.find(
      (c) =>
        c.id ===
        gate.find((g) => g.id === r.gatePolicyId)?.companyOrganizationId,
    )!.slug,
  }));
}

async function transfers(
  app: INestApplication<App>,
  orgId: string,
  actors: Actors,
  portal: PortalPolicy[],
  signedIn: Map<string, string>,
  step: Step,
  lacks: (what: string) => void,
): Promise<void> {
  const finance = actors.finance.token;
  const answers = [null, 'ARRIVED', 'DIFFERS'] as const;
  for (const [i, answer] of answers.entries()) {
    const policy = portal[i];
    if (!policy) {
      lacks(`a transfer to a company, ${answer ?? 'waiting'}`);
      continue;
    }
    const owed = await rawPrisma.invoiceInstalment.findFirst({
      where: {
        invoice: { policyId: policy.policyId, status: { not: 'CANCELLED' } },
        collectedAt: null,
      },
      select: { id: true, invoiceId: true, amount: true },
      orderBy: { sequence: 'asc' },
    });
    if (!owed) {
      lacks('an instalment of a portal policy still to collect');
      continue;
    }
    const reference = `TRF-${policy.policyId.slice(0, 6).toUpperCase()}`;
    const sent = await step('m17Transfer', async () => {
      const at = `/invoices/${owed.invoiceId}`;
      await postCollecting(app, finance, `${at}/receipt`, {
        instalmentId: owed.id,
        amount: owed.amount.toFixed(3),
        method: 'bank_transfer',
        reference: `DEMO-${reference}`,
        receivedAt: `${day(0)}T00:30:00.000+03:00`,
      });
      await postAs(app, finance, `${at}/reconcile`, { instalmentId: owed.id });
      await postAs(app, finance, '/insurer-transfers', {
        instalmentIds: [owed.id],
        transferredOn: day(0),
        reference,
      });
      return true;
    });
    const token = signedIn.get(policy.companySlug);
    if (!sent || answer === null || !token) continue;
    const row = await rawPrisma.gateTransfer.findFirst({
      where: { reference, officeOrganizationId: orgId },
      select: { id: true },
    });
    if (!row) {
      lacks('the transfer, at its company');
      continue;
    }
    await step(`m17TransferAnswer:${answer}`, async () => {
      await postAs(
        app,
        token,
        `/company-gate/transfers/${row.id}/answer`,
        answer === 'ARRIVED'
          ? { answer, arrivedOn: day(0) }
          : {
              answer,
              arrivedAmount: owed.amount.sub(20).toFixed(3),
              note: 'وصل المبلغ ناقصاً عشرين ديناراً، وهي رسوم الإصدار (بيان تجريبي)',
            },
      );
      return true;
    });
  }
}

async function notices(
  app: INestApplication<App>,
  actors: Actors,
  portal: PortalPolicy[],
  signedIn: Map<string, string>,
  step: Step,
): Promise<void> {
  const paper = async (token: string) => {
    const res = await request(app.getHttpServer())
      .post('/papers')
      .set(bearer(token))
      .attach('file', PAPER, {
        filename: 'إشعار-تجريبي.pdf',
        contentType: 'application/pdf',
      });
    if (res.status !== 201) throw new Error(`POST /papers -> ${res.status}`);
    return (res.body as { id: string }).id;
  };
  const begin = async (
    policy: PortalPolicy,
    token: string,
    reason: string,
  ): Promise<true> => {
    await postAs(
      app,
      token,
      `/company-gate/policies/${policy.gatePolicyId}/change-notices`,
      {
        changeType: 'cancellation',
        basis: 'pro_rata',
        effectiveFrom: day(30),
        reason,
        premium: '100.000',
        taxes: '16.000',
        fees: '0.000',
        paperId: await paper(token),
      },
    );
    return true;
  };
  const [first, second] = portal.filter((p) => signedIn.has(p.companySlug));
  if (first && second) {
    const token = signedIn.get(first.companySlug)!;
    await step('m17CompanyNotice:waiting', () =>
      begin(
        first,
        token,
        'لم تُنفَّذ توصيات معاينة المستودع خلال المهلة المتفق عليها (بيان تجريبي)',
      ),
    );
    const answered = await step('m17CompanyNotice:declined', async () => {
      await begin(
        second,
        signedIn.get(second.companySlug)!,
        'أُبلغت الشركة بتغيّر نشاط العميل (بيان تجريبي)',
      );
      const notice = await rawPrisma.gateCompanyNotice.findFirstOrThrow({
        where: { gatePolicyId: second.gatePolicyId },
        select: { id: true },
      });
      await postAs(
        app,
        actors.placement.token,
        `/rfq-gate/company-notices/${notice.id}/decline`,
        {
          reason:
            'لم يتغيّر نشاط العميل، وأُرفق سجلّه التجاري الساري (بيان تجريبي)',
        },
      );
      return true;
    });
    if (!answered) return;
  }
  const last = portal.find((p) => p.companySlug === 'demo-insurer-two');
  const token = last && signedIn.get(last.companySlug);
  if (!last || !token) return;
  await step('m17SecondPersonDraft', async () => {
    await postAs(app, token, '/company-gate/change-mode', {
      mode: 'SEGREGATED',
    });
    try {
      return await begin(
        last,
        token,
        'طلب المؤمَّن له إلغاء الوثيقة بكتاب إلى الشركة (بيان تجريبي)',
      );
    } finally {
      await postAs(app, token, '/company-gate/change-mode', {
        mode: 'COMBINED',
      });
    }
  });
}

async function statements(
  app: INestApplication<App>,
  orgId: string,
  actors: Actors,
  step: Step,
  lacks: (what: string) => void,
): Promise<void> {
  const token = actors.finance.token;
  // Those with money on their policies, so that a statement has something to say.
  const customers = await rawPrisma.customer.findMany({
    where: {
      organizationId: orgId,
      ...OPEN_FILE,
      contactEmailEnc: { not: null },
      policies: {
        some: { invoices: { some: { receipts: { some: {} } } } },
      },
    },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
    take: 6,
  });
  const plan: {
    what: string;
    largeType?: boolean;
    then?: (id: string, customerId: string) => Promise<unknown>;
  }[] = [
    { what: 'prepared' },
    {
      what: 'handed over',
      then: (id) =>
        postAs(app, token, `/customer-statements/${id}/hand-overs`, {
          handedOn: day(0),
          channel: 'IN_PERSON',
        }),
    },
    {
      what: 'large type, by post',
      largeType: true,
      then: (id) =>
        postAs(app, token, `/customer-statements/${id}/hand-overs`, {
          handedOn: day(0),
          channel: 'LETTER',
        }),
    },
    {
      what: 'consent to e-mail',
      then: (_id, customerId) =>
        postAs(
          app,
          token,
          `/customer-statements/customers/${customerId}/email-consent`,
          { givenOn: day(0), takenBy: 'SIGNED_FORM' },
        ),
    },
    {
      // A demo has no mailbox, so this is the row that says a message did not reach its customer.
      what: 'sent and not arrived',
      then: (id) => postAs(app, token, `/customer-statements/${id}/send`, {}),
    },
    {
      what: 'cut off while it was leaving',
      then: (id) => cutWhileLeaving(app, token, id),
    },
  ];
  for (const [i, { what, largeType, then }] of plan.entries()) {
    const customer = customers[i];
    if (!customer) {
      lacks(`a statement: ${what}`);
      continue;
    }
    await step('m17Statement', async () => {
      const { id } = await postAs<{ id: string }>(
        app,
        token,
        '/customer-statements',
        {
          customerId: customer.id,
          from: day(-365),
          to: day(0),
          ...(largeType ? { largeType } : {}),
        },
      );
      if (then) await then(id, customer.id);
      return true;
    });
  }
}

/**
 * The work stops before the result is written, as it would if the server went down at that moment: the
 * row stays «on its way», which every screen reads as «may have arrived».
 */
async function cutWhileLeaving(
  app: INestApplication<App>,
  token: string,
  id: string,
): Promise<void> {
  // Every instance of it, whichever module's the route is given.
  const cut = vi
    .spyOn(CustomerMessageRepository.prototype, 'settle')
    .mockRejectedValue(new Error('cut on purpose (demo)'));
  try {
    const res = await request(app.getHttpServer())
      .post(`/customer-statements/${id}/send`)
      .set(bearer(token))
      .send({});
    if (res.status < 400) throw new Error('the sending was not cut');
  } finally {
    cut.mockRestore();
  }
}
