import path from 'node:path';
import {
  expect,
  type Browser,
  type Locator,
  type Page,
} from '@playwright/test';
import { liveNationalNumber } from './live';
import { liveBoxesInside, savePicture } from './live-picture';
import { fillDay, officeDay } from './module-16-live';
import { read, send } from './module-7-live';
import {
  call,
  issueByRoute,
  readyToIssue,
  receiveByRoute,
  type GateJourney,
} from './module-19-live';

/*
 * MODULE 17 — what the live acts of the statement, of what a company is told about money, and of the
 * notices a company sends share. ⛔ Nothing here intercepts a request. Each act makes the customer, the
 * policy and the money it is about, so none uses up what the demo left for the walk.
 */

const OUT = path.resolve(__dirname, '../../../../docs/screens/module-17');

/** Nothing runs past the window at 1440 or at 390; the picture itself under `MODULE_17_PICTURES=1`. */
export async function shoot(page: Page, name: string): Promise<void> {
  await liveBoxesInside(
    page,
    name,
    async (width) => {
      if (process.env.MODULE_17_PICTURES !== '1') return;
      await savePicture(page, path.join(OUT, `${name}-${String(width)}.jpg`));
    },
    !name.startsWith('customer-page'),
  );
}

export const stamp = () => String(Date.now()).slice(-6);

export interface StatementCustomer {
  id: string;
  legalName: string;
  /** The last four characters of what he is known by, which is what his page asks for. */
  digits: string;
  phone: string;
  email: string;
}

export async function aCustomer(
  legalName: string,
  language: 'AR' | 'EN' = 'AR',
): Promise<StatementCustomer> {
  const number = liveNationalNumber();
  const phone = `+96279${String(Date.now()).slice(-7)}`;
  const email = `m17.${Date.now().toString(36)}@example.test`;
  const [givenName, ...family] = legalName.split(' ');
  const made = await send<{ id: string }>('sales', '/customers', {
    customerType: 'INDIVIDUAL',
    givenName,
    familyName: family.join(' '),
    nationalId: number,
    dateOfBirth: '1986-04-12',
    nationality: 'JO',
    contactPhone: phone,
    contactEmail: email,
    languagePreference: language,
  });
  return { id: made.id, legalName, digits: number.slice(-4), phone, email };
}

// ── Money, through finance's own routes ───────────────────────────────────────────────────────

export interface Part {
  id: string;
  sequence: number;
  amount: string;
  outstandingAmount: string;
}
interface Invoice {
  id: string;
  policyId: string;
  totalAmount: string;
  instalments: Part[];
}

export const invoicesOf = async (customerId: string): Promise<Invoice[]> => {
  const { items } = await read<{ items: { id: string }[] }>(
    'finance',
    `/invoices?customerId=${customerId}`,
  );
  return Promise.all(
    items.map(({ id }) => read<Invoice>('finance', `/invoices/${id}`)),
  );
};

export async function received(
  invoiceId: string,
  part: Part,
  reference: string,
  amount = part.amount,
): Promise<void> {
  await send('finance', `/invoices/${invoiceId}/receipt`, {
    instalmentId: part.id,
    amount,
    method: 'bank_transfer',
    reference,
    receivedAt: officeDay(),
  });
}

/** A policy the company issued, received by the office, and its whole price collected and matched. */
export async function collectedPortalPolicy(
  company: string,
  name: string,
): Promise<{
  journey: GateJourney;
  policyId: string;
  gatePolicyId: string;
  policyNumber: string;
  invoiceId: string;
  part: Part;
  customerPaid: string;
}> {
  const journey = await readyToIssue(company, name);
  const issued = await issueByRoute(journey);
  const { policyId } = await receiveByRoute(journey, issued.id);
  const [invoice] = await invoicesOf(journey.customer.id);
  expect(invoice, 'the policy that arrived has no invoice').toBeTruthy();
  const [part] = invoice.instalments;
  const customerPaid = `IN-${stamp()}-${invoice.id.slice(0, 4)}`;
  await received(invoice.id, part, customerPaid);
  await send('finance', `/invoices/${invoice.id}/reconcile`, {
    instalmentId: part.id,
  });
  return {
    journey,
    policyId,
    gatePolicyId: issued.id,
    policyNumber: issued.policyNumber,
    invoiceId: invoice.id,
    part,
    customerPaid,
  };
}

export async function transferredTo(
  part: Part,
  reference: string,
  means?: 'cheque',
): Promise<void> {
  await call(['finance'], 'post', '/insurer-transfers', {
    instalmentIds: [part.id],
    transferredOn: officeDay(),
    reference,
    means,
  });
}

/** The company's own page of transfers, at the one with this reference. */
export const transferCard = (page: Page, reference: string): Locator =>
  page.locator('[data-gate-transfer]').filter({ hasText: reference });

// ── The statement ─────────────────────────────────────────────────────────────────────────────

/** The form of a new statement, filled; the caller presses. */
export async function fillStatement(
  page: Page,
  customer: { id: string; legalName: string },
  from = officeDay(-90),
  to = officeDay(),
): Promise<Locator> {
  const panel = page.getByTestId('statement-new-panel');
  await panel
    .locator('[data-entity-search-term="customer"]')
    .fill(customer.legalName);
  await panel.locator(`[data-entity-search-option="${customer.id}"]`).click();
  await fillDay(panel, 'statement-from', from);
  await fillDay(panel, 'statement-to', to);
  return panel;
}

export async function preparedByRoute(
  customerId: string,
  over: { from?: string; to?: string; largeType?: boolean } = {},
): Promise<string> {
  const { id } = await send<{ id: string }>('finance', '/customer-statements', {
    customerId,
    from: officeDay(-90),
    to: officeDay(),
    ...over,
  });
  return id;
}

/**
 * Sent from the statement's own page. A demo has no mailbox, so nothing leaves: the screen says it, and
 * gives whoever tries the system out the link the message would have carried.
 */
export async function sendAndTakeLink(page: Page): Promise<string> {
  await page.getByTestId('statement-send-open').click();
  const panel = page.getByTestId('statement-send-panel');
  await panel.getByTestId('statement-send').click();
  await expect(panel).toBeHidden({ timeout: 30_000 });
  const link = page.getByTestId('statement-dev-link');
  await expect(link).toBeVisible();
  return (await link.getAttribute('href')) ?? '';
}

/** A phone of the customer's own: no cookie, no storage, nothing of the office in it. */
export async function customersPhone(
  browser: Browser,
  link: string,
): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    timezoneId: 'Asia/Amman',
    acceptDownloads: true,
  });
  const phone = await context.newPage();
  await phone.goto(link);
  return phone;
}

export async function giveDigits(phone: Page, digits: string): Promise<void> {
  await phone.getByTestId('customer-page-digits').fill(digits);
  await phone.getByTestId('customer-page-continue').click();
}

export const wrongFor = (digits: string) =>
  digits === '0000' ? '1111' : '0000';
