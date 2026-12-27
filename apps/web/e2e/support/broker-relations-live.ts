import {
  expect,
  request as playwrightRequest,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test';
import { dateBox } from './claims-live';
import {
  LIVE_API_URL,
  liveAccessToken,
  settleLive,
  type LiveActor,
} from './live';

/*
 * MODULE 13 — what the live acts share. ⛔ Nothing here intercepts a request: the api is asked
 * directly only to FIND a demo row (a customer, an arrival) or to prove what a route answers.
 */

export const A_PDF = {
  name: 'ورقة-تجريبية.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from(
    '%PDF-1.4\n% ورقة تجريبية (وهمية)\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n',
    'utf8',
  ),
};

/*
 * ⚠️ ONE TOKEN PER ACTOR, KEPT FOR FOUR MINUTES. Every token is a real sign-in with a real
 * second factor, and the replay guard makes each one wait for a 30-second step nobody has spent:
 * the first draft of these acts asked for nine tokens in one test and ran out of its two minutes
 * WAITING, with the product having done everything asked of it.
 */
const tokens = new Map<string, { token: string; at: number }>();

export async function apiFor(actor: LiveActor): Promise<APIRequestContext> {
  const held = tokens.get(actor);
  let token = held?.token;
  if (!held || Date.now() - held.at > 240_000) {
    token = await liveAccessToken(actor);
    tokens.set(actor, { token, at: Date.now() });
  }
  return playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
}

export interface LiveCustomer {
  id: string;
  legalName: string;
}

export interface MovesBody {
  mayManage: boolean;
  renewalLeadDays: number;
  ownPoliciesInForce: { id: string; insuranceLineAr?: string | null }[];
  arrivals: {
    id: string;
    customer: { id: string; name: string };
    companyAnswer: string;
  }[];
  heldPolicies: {
    id: string;
    customer: { id: string; name: string };
    renewalOpportunityId: string | null;
    daysLeft: number;
  }[];
  departures: {
    id: string;
    customer: { id: string; name: string };
    relationship: { state: string };
  }[];
  appointments: { id: string; customer: { id: string; name: string } }[];
}

export async function getJson<T>(
  actor: LiveActor,
  path: string,
): Promise<{ status: number; body: T }> {
  const api = await apiFor(actor);
  try {
    const res = await api.get(path);
    const text = await res.text();
    return {
      status: res.status(),
      body: (text === '' ? null : JSON.parse(text)) as T,
    };
  } finally {
    await api.dispose();
  }
}

export async function moves(
  actor: LiveActor,
  customerId?: string,
): Promise<MovesBody> {
  const { status, body } = await getJson<MovesBody>(
    actor,
    `/broker-moves${customerId ? `?customerId=${customerId}` : ''}`,
  );
  expect(status, 'GET /broker-moves').toBe(200);
  return body;
}

/** Customers of the demo office this module's demo rows do not already name. */
export async function freshCustomers(count: number): Promise<LiveCustomer[]> {
  const taken = new Set<string>();
  const now = await moves('manager');
  for (const list of [
    now.arrivals,
    now.heldPolicies,
    now.departures,
    now.appointments,
  ]) {
    for (const row of list) taken.add(row.customer.id);
  }
  const { status, body } = await getJson<{ items: LiveCustomer[] }>(
    'manager',
    '/customers',
  );
  expect(status, 'GET /customers').toBe(200);
  const free = body.items.filter(
    (c) => !taken.has(c.id) && c.legalName.trim().length >= 3,
  );
  expect(
    free.length,
    'the demo office has too few customers without a broker-move record',
  ).toBeGreaterThanOrEqual(count);
  return free.slice(0, count);
}

/** Chooses a customer in a panel's picker by typing his name and pressing his own row. */
export async function pickCustomer(
  page: Page,
  scope: Locator,
  customer: LiveCustomer,
): Promise<void> {
  const box = scope.locator('[data-entity-search-term="customer"]');
  await expect(box).toBeVisible();
  await box.fill(customer.legalName.trim());
  const option = page.locator(`[data-entity-search-option="${customer.id}"]`);
  await expect(option).toBeVisible({ timeout: 20_000 });
  await option.click();
  await expect(
    scope.locator('[data-entity-search-clear="customer"]'),
  ).toBeVisible();
}

export async function fillDate(
  scope: Page | Locator,
  testId: string,
  iso: string,
): Promise<void> {
  const box = dateBox(scope, testId);
  await box.fill(iso);
  await box.blur();
}

export async function openMoves(
  page: Page,
  tab: 'arrivals' | 'held' | 'departures' | 'appointments',
  customerId?: string,
): Promise<void> {
  await page.goto(
    `/broker-moves${customerId ? `?customerId=${customerId}` : ''}`,
  );
  await settleLive(page);
  await expect(page.getByTestId('broker-moves')).toBeVisible();
  if (tab !== 'arrivals') {
    await page.locator(`[role="tab"][data-tab="${tab}"]`).click();
  }
}

/** Opens the screen's create panel for the tab that is showing. */
export async function openCreatePanel(page: Page): Promise<Locator> {
  await page.getByTestId('broker-moves-new').click();
  const panel = page.getByTestId('broker-moves-panel');
  await expect(panel).toBeVisible();
  return panel;
}

/** Saves a panel and waits for it to close and the screen to say so. */
export async function saveAndClose(
  page: Page,
  panel: Locator,
  saveTestId: string,
  messageTestId: string,
): Promise<void> {
  await panel.getByTestId(saveTestId).click();
  await expect(panel).toBeHidden({ timeout: 30_000 });
  await expect(page.getByTestId(messageTestId)).toBeVisible();
}
