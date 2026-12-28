import {
  expect,
  request as playwrightRequest,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test';
import { dateBox } from './claims-live';
import { openDropdown } from './pick';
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
    // A kept socket the api has just closed answers the next call with ECONNRESET.
    extraHTTPHeaders: {
      Authorization: `Bearer ${token}`,
      Connection: 'close',
    },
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

/** One page of one of the four lists, as `GET /broker-moves` answers it. */
interface MovesPageBody<Row> {
  mayManage: boolean;
  renewalLeadDays: number;
  ownPoliciesInForce: MovesBody['ownPoliciesInForce'];
  items: Row[];
  total: number;
}

/**
 * The four lists together — the shape the acts were written against.
 *
 * The route answers ONE list a page at a time now (module 13 leftover 4), so this asks for each
 * at the largest page the api allows, with ONE token for the four requests, and refuses to go
 * on if a list is longer than that page: an act that read «the list» from a partial page would
 * report a missing row as a product defect.
 */
export async function moves(
  actor: LiveActor,
  customerId?: string,
): Promise<MovesBody> {
  const api = await apiFor(actor);
  const page = async <Row>(tab: string): Promise<MovesPageBody<Row>> => {
    const query = new URLSearchParams({ tab, pageSize: '200' });
    if (customerId) query.set('customerId', customerId);
    const res = await api.get(`/broker-moves?${query.toString()}`);
    expect(res.status(), `GET /broker-moves?tab=${tab}`).toBe(200);
    const body = (await res.json()) as MovesPageBody<Row>;
    expect(
      body.total,
      `the «${tab}» list is longer than one page of 200 — this helper reads one page`,
    ).toBeLessThanOrEqual(200);
    return body;
  };
  try {
    const arrivals = await page<MovesBody['arrivals'][number]>('arrivals');
    const held = await page<MovesBody['heldPolicies'][number]>('held');
    const departures =
      await page<MovesBody['departures'][number]>('departures');
    const appointments =
      await page<MovesBody['appointments'][number]>('appointments');
    return {
      mayManage: arrivals.mayManage,
      renewalLeadDays: arrivals.renewalLeadDays,
      ownPoliciesInForce: arrivals.ownPoliciesInForce,
      arrivals: arrivals.items,
      heldPolicies: held.items,
      departures: departures.items,
      appointments: appointments.items,
    };
  } finally {
    await api.dispose();
  }
}

/**
 * Chooses the first `count` insurance lines of a form: its drop-down is opened, then one press each.
 * A list that takes several stays open between them.
 */
export async function tickLines(
  scope: Locator,
  testId: string,
  count: number,
): Promise<void> {
  const list = await openDropdown(scope.getByTestId(testId));
  const options = list.locator('[data-pick-option]');
  for (let index = 0; index < count; index += 1) {
    const option = options.nth(index);
    await option.click();
    await expect(option).toHaveAttribute('aria-selected', 'true');
  }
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
