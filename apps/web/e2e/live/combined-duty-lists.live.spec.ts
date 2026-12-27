import { expect, request as playwrightRequest, test } from '@playwright/test';
import {
  LIVE_API_URL,
  LIVE_ORG_SLUG_C,
  liveAccessToken,
  liveStackReason,
} from '../support/live';

/**
 * 🔴 ACT e2e — NO LIST SENDS A COMBINED-DUTY ACT RAW.
 *
 * `GET /kyc-records` did: the act reached the screen with the database's own field names, and the
 * whole queue page died for a reader who lifted «بدها شغل فقط». The other nineteen relations to a
 * combined-duty act go through `combinedDutyActView`, and this reads every LIST route that carries
 * one — from the office that works on the combined mode, where such acts really exist.
 *
 * ⚠️ READ FROM THE WIRE. The type said the row had no act at all, so the compiler could not see
 * it, and a fixture answers with the shape its author expected.
 */

/** The columns `combinedDutyActView` renames or drops — any of them on the wire is a raw row. */
const RAW_COLUMNS = ['grantingRoleNames', 'multipleGrantingRoles', 'actedAt'];

/** Every list route that includes the relation. `{parent}` is filled from the parent's own list. */
const LISTS: readonly string[] = [
  '/needs-assessments',
  '/kyc-records',
  '/policies',
  '/claims',
  '/commission/entries',
  '/complaints',
  '/screening/matches',
  '/incidents',
  '/dsr',
  '/retention-schedule',
  '/disposal-batches',
  '/data-sharing-approvals',
  '/access-recertification/items',
];

const NESTED: readonly { parents: string; child: (id: string) => string }[] = [
  {
    parents: '/customers',
    child: (id) => `/recommendations?customerId=${id}`,
  },
  { parents: '/policies', child: (id) => `/policies/${id}/endorsements` },
  {
    parents: '/vendors',
    child: (id) => `/vendors/${id}/data-processing-agreements`,
  },
  {
    parents: '/access-recertification/cycles',
    child: (id) => `/access-recertification/cycles/${id}/admin-items`,
  },
];

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

function rowsOf(body: Json): Json[] {
  if (Array.isArray(body)) return body;
  if (body && typeof body === 'object' && Array.isArray(body.items)) {
    return body.items;
  }
  return [];
}

/** Every key on the wire, and how many projected acts were met on the way. */
function walk(value: Json, raw: Set<string>, acts: { n: number }): void {
  if (Array.isArray(value)) {
    for (const v of value) walk(v, raw, acts);
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, v] of Object.entries(value)) {
    if (RAW_COLUMNS.includes(key)) raw.add(key);
    if (/combinedDutyAct$/i.test(key) && v !== null) acts.n += 1;
    walk(v, raw, acts);
  }
}

test.describe('live — every list that carries a combined-duty act', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 no list route sends the act raw, and the office really holds such acts', async () => {
    const api = await playwrightRequest.newContext({
      baseURL: LIVE_API_URL,
      extraHTTPHeaders: {
        Authorization: `Bearer ${await liveAccessToken('manager', LIVE_ORG_SLUG_C)}`,
      },
    });
    const findings: string[] = [];
    /* A route that refuses is a finding too, and the rest are still read. */
    const read = async (path: string): Promise<Json> => {
      const res = await api.get(path);
      if (res.ok()) return (await res.json()) as Json;
      findings.push(
        `GET ${path} answered ${res.status()}: ${(await res.text()).slice(0, 200)}`,
      );
      return null;
    };

    const carrying: string[] = [];
    const check = async (path: string): Promise<void> => {
      const raw = new Set<string>();
      const acts = { n: 0 };
      walk(await read(path), raw, acts);
      if (raw.size > 0) findings.push(`${path}: ${[...raw].join(', ')}`);
      if (acts.n > 0) carrying.push(`${path} (${acts.n})`);
    };

    try {
      for (const path of LISTS) await check(path);
      for (const { parents, child } of NESTED) {
        for (const parent of rowsOf(await read(parents))) {
          const id = (parent as { id?: string }).id;
          if (id) await check(child(id));
        }
      }
    } finally {
      await api.dispose();
    }

    console.log(`lists carrying an act: ${carrying.join(' · ')}`);
    expect(findings, 'a list refused, or sends the database row instead of the view').toEqual([]);
    /* ⛔ Non-vacuity: an office with no such act would pass every line above. */
    expect(
      carrying.length,
      'no list carried a combined-duty act, so nothing was checked',
    ).toBeGreaterThan(0);
  });
});
