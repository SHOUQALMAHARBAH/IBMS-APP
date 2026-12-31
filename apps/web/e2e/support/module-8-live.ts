import {
  expect,
  request as playwrightRequest,
  type Locator,
  type Page,
} from '@playwright/test';
import { day } from './claims-live';
import { LIVE_API_URL, providerAccessTokenLive, settleLive } from './live';
import {
  aContract,
  aPolicyToIssue,
  putInForce,
  read,
  send,
  shoot as shootInto,
  type LiveCompany,
  type PlacedPolicy,
} from './module-7-live';

/**
 * MODULE 8 — what the live acts of the money share. Every act makes the policy, the debt or the claim
 * it is about, so none uses up what the demo left for the walk. ⛔ Nothing intercepts a request.
 */

export interface MoneyInstalment {
  id: string;
  sequence: number;
  amount: string;
  outstandingAmount: string;
  collectedAt: string | null;
  remittedAt: string | null;
  insurerShare: { total: string; sent: string; left: string };
  closedUncollectedAt: string | null;
  chequesWaiting: { chequeNumber: string }[];
}
export interface MoneyInvoice {
  id: string;
  status: string;
  totalAmount: string;
  premiumAmount: string;
  collectedAmount: string;
  remittedAmount: string;
  instalments: MoneyInstalment[];
}
export interface TrustState {
  trustBalance: string;
  agrees: boolean;
  holders: { holder: string; balance: string }[];
}

export const shoot = (page: Page, name: string) => shootInto(page, name, '08');

export const fils = (amount: string): number =>
  Math.round(Number(amount) * 1000);

/** The trust account, and the rule of item 1: what is held for everybody comes to the balance. */
export async function trustAccount(): Promise<TrustState> {
  const state = await read<TrustState>('finance', '/trust-account');
  expect(state.agrees, 'the holders’ accounts come to the trust balance').toBe(
    true,
  );
  expect(state.holders.reduce((sum, h) => sum + fils(h.balance), 0)).toBe(
    fils(state.trustBalance),
  );
  return state;
}

export const invoiceOf = (id: string) =>
  read<MoneyInvoice>('finance', `/invoices/${id}`);

/** A property policy in force, for a premium of its own. */
export async function aPolicyInForce(
  customer: LiveCompany,
  site: string,
  premium: string,
): Promise<PlacedPolicy> {
  const placed = await aPolicyToIssue(customer, site, premium);
  await send(
    'placement',
    `/policies/${placed.policyId}/issuance`,
    aContract({ issuedPremium: premium }),
  );
  await putInForce(placed.policyId);
  return placed;
}

/** An old debt from the office's own books: past due today, with no policy behind it. */
export async function anOldDebt(
  customer: LiveCompany,
  amount: string,
  insurerId?: string,
): Promise<MoneyInvoice> {
  const made = await send<{ id: string }>('finance', '/opening-balances', {
    customerId: customer.id,
    amount,
    ...(insurerId ? { insurerId } : {}),
    dueDate: day(-45),
    reason: 'رصيد من دفاتر المكتب قبل النظام (تجريبي)',
  });
  return invoiceOf(made.id);
}

const CBJ_9_2026 = 'تعليمات البنك المركزي رقم 9 لسنة 2026';
const LAW = {
  REMITTANCE_TO_INSURER: {
    name: 'توريد القسط',
    article: '15/ي/1',
    kind: 'WORKING_DAYS',
    instrument: CBJ_9_2026,
  },
  CLAIM_MONEY_TO_CUSTOMER: {
    name: 'مال المطالبة',
    article: '15/ي/2',
    kind: 'WORKING_DAYS',
    instrument: CBJ_9_2026,
  },
  COMMISSION_FROM_INSURER: {
    name: 'دفع العمولة للوسيط',
    article: '19/أ/2',
    kind: 'WORKING_DAYS',
    instrument: CBJ_9_2026,
  },
} as const;

/**
 * The law's own figure, entered on the provider's side: no seed writes it. A figure already there is
 * left as it is.
 */
export async function theLawSays(
  code: keyof typeof LAW,
  days: number,
): Promise<void> {
  const law = LAW[code];
  const api = await playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    extraHTTPHeaders: {
      Authorization: `Bearer ${await providerAccessTokenLive()}`,
    },
  });
  try {
    const now = await api.get('/legal-values/instrument');
    expect(now.ok(), await now.text()).toBe(true);
    if ((await now.text()).includes(`"${code}"`)) return;
    const res = await api.post('/legal-values/instrument', {
      data: {
        code,
        name: law.name,
        kind: law.kind,
        numericValue: String(days),
        effectiveFrom: '2026-01-01',
        sourceInstrument: law.instrument,
        sourceArticle: law.article,
        sourcePrintedPage: 1,
        note: 'أُدخل على قاعدة المشية وحدها (تجريبي)',
      },
    });
    expect(res.ok(), await res.text()).toBe(true);
  } finally {
    await api.dispose();
  }
}

/** Presses the act of an open side panel and waits for it to close; one that stays says why. */
export async function saved(
  page: Page,
  panelId: string,
  submitId: string,
): Promise<void> {
  const panel = page.getByTestId(panelId);
  await panel.getByTestId(submitId).click();
  try {
    await expect(panel).toBeHidden({ timeout: 30_000 });
  } catch {
    const said = await panel.innerText({ timeout: 2_000 }).catch(() => '');
    throw new Error(`«${panelId}» stayed open: ${said.slice(0, 700)}`);
  }
}

export async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await settleLive(page);
}

/**
 * A refused form puts the cursor in its first refused box, a frame after the sentences are drawn.
 * Nothing is typed before that: what is typed meanwhile would land in the other box.
 */
export async function refused(page: Page, box: Locator): Promise<void> {
  await expect(box).toHaveAttribute('aria-invalid', 'true');
  await expect
    .poll(() =>
      page.evaluate(
        () => document.activeElement?.getAttribute('aria-invalid') ?? null,
      ),
    )
    .toBe('true');
}
