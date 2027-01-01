import { giveMandateReason } from './mandate-reason';
import {
  expect,
  request as playwrightRequest,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test';
import {
  LIVE_API_URL,
  liveAccessToken,
  settleLive,
  type LiveActor,
} from './live';

/*
 * MODULE 10 — what the two claims live specs share. A support file and not an export of one
 * spec: Playwright refuses a test file that imports another test file.
 *
 * ⛔ Nothing here intercepts a request. `waitForResponse` READS the api's own answer.
 */

export const day = (offset: number): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Amman',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.now() + offset * 86_400_000));

export async function apiAs(actor: LiveActor): Promise<APIRequestContext> {
  return playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    extraHTTPHeaders: {
      Authorization: `Bearer ${await liveAccessToken(actor)}`,
    },
  });
}

export interface PolicyRow {
  id: string;
  policyNumber: string | null;
  insuranceLine: string;
  status: string;
  inceptionDate: string | null;
}

/**
 * A motor policy of the demo, issued and numbered, whose cover began long enough ago for a loss
 * (a renewed one is issued months before its own cover begins).
 *
 * ⚠️ FOUND AS A READER OF THE WHOLE BOOK, deliberately. `GET /policies` answers a reader's OWN customers unless
 * he holds `policy.all-owners.read`, and the claims employee owns none and does not hold it
 * (decision 209: that list is not widened). He reaches a policy through the claim form's own
 * picker — which is how every act below reports — so only the FINDING of a row is somebody else's.
 */
export async function aMotorPolicy(): Promise<PolicyRow> {
  const seen: string[] = [];
  // Whoever of the demo reads the whole book; the first whose list holds a motor policy answers.
  for (const actor of ['placement', 'policyCheck', 'manager'] as const) {
    const api = await apiAs(actor);
    try {
      // Pages are counted from ZERO: `?page=1` of a sixteen-row book is an empty second page.
      for (let page = 0; page < 6; page += 1) {
        const res = await api.get(`/policies?page=${page}`);
        expect(res.ok(), `GET /policies answered ${res.status()}`).toBe(true);
        const body = (await res.json()) as { items?: PolicyRow[] };
        const items = body.items ?? [];
        seen.push(
          ...items.map((p) => `${actor}:${p.insuranceLine}/${p.status}`),
        );
        const hit = items.find(
          (p) =>
            /motor/i.test(p.insuranceLine) &&
            p.policyNumber !== null &&
            p.inceptionDate !== null &&
            p.inceptionDate.slice(0, 10) <= day(-60) &&
            ['VERIFIED', 'DELIVERED', 'ACTIVE'].includes(p.status),
        );
        if (hit) return hit;
        if (items.length === 0) break;
      }
    } finally {
      await api.dispose();
    }
  }
  throw new Error(
    `the demo holds no issued motor policy; the lists held ${seen.length}: ${[...new Set(seen)].join(' · ')}`,
  );
}

export function dateBox(scope: Page | Locator, testId: string): Locator {
  return scope
    .locator(
      `input[data-testid="${testId}"], [data-testid="${testId}"] input[data-date-order]`,
    )
    .first();
}

/** Opens an act's panel from the record, fills what the caller gives, saves, waits for it to close. */
export async function doAct(
  page: Page,
  kind: string,
  fill: (panel: Locator) => Promise<void>,
): Promise<void> {
  const button = page.getByTestId(`claim-act-${kind}`).first();
  await expect(button).toBeEnabled();
  await button.click();
  const panel = page.getByTestId('claim-act-panel');
  await expect(panel).toBeVisible();
  await fill(panel);
  await giveMandateReason(page, panel);
  await panel.getByTestId('claim-act-save').click();
  // The error is read only AFTER the panel failed to close: asking a closed panel for its error
  // text waits for an element that will never exist.
  try {
    await expect(panel).toBeHidden({ timeout: 20_000 });
  } catch {
    const said = await panel
      .getByTestId('claim-act-error')
      .textContent({ timeout: 2_000 })
      .catch(() => 'no error shown');
    throw new Error(`the «${kind}» panel stayed open: ${said}`);
  }
}

export async function openTab(page: Page, key: string): Promise<void> {
  await page.locator(`[role="tab"][data-tab="${key}"]`).click();
}

/** Reports a claim through the panel on /claims and returns its id, read from the api's own answer. */
export async function reportThroughTheScreen(
  page: Page,
  policy: PolicyRow,
  lossDaysAgo: number,
  cause: string,
): Promise<string> {
  await page.goto('/claims');
  await settleLive(page);
  await page.locator('[data-claim-new]').click();
  const panel = page.locator('[data-notify-claim-panel]');
  await expect(panel).toBeVisible();
  await panel
    .locator('[data-entity-search-term="policy"]')
    .fill(policy.policyNumber ?? '');
  await panel.locator('[role="option"]').first().click();
  const loss = panel.locator('#claim-loss-date');
  await expect(loss).toBeVisible();
  await loss.fill(day(-lossDaysAgo));
  await panel.locator('#claim-cause').fill(cause);
  await panel.locator('#claim-estimate').fill('4200');
  const answered = page.waitForResponse(
    (r) =>
      r.request().method() === 'POST' &&
      new URL(r.url()).pathname === '/claims',
  );
  await panel.getByRole('button', { name: 'الإبلاغ عن مطالبة' }).click();
  const res = await answered;
  expect(
    res.status(),
    `POST /claims answered ${res.status()}: ${(await res.text()).slice(0, 300)}`,
  ).toBe(201);
  return ((await res.json()) as { id: string }).id;
}
