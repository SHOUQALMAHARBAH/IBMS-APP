import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  bearer,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';

/** WALK 3 ROW 1 — a session older than the limit is asked for the password, not told it may not. */
const RUN = runTag();
const FIXTURE = `ZZ-STEP-${RUN}`;
const OFFICE = `zz-step-${RUN}`;
const NOBODY = randomUUID();

const ROUTES = [
  ['post', '/planning-export', 'planning-export.generate'],
  ['get', '/privacy-registers/processing', 'ropa.manage'],
  ['get', '/privacy-registers/consents', 'ropa.manage'],
  ['get', '/privacy-registers/requests', 'ropa.manage'],
  [
    'post',
    `/disposal-batches/${NOBODY}/dpo-approve`,
    'retention.dispose.approve',
  ],
  ['post', `/refunds/${NOBODY}/approve`, 'refund.approve'],
  ['patch', `/rbac/roles/${NOBODY}/security-attributes`, 'role.update'],
  // Module 11: the copy of one person's data, and a part of the office's own copy.
  ['get', `/dsr/${NOBODY}/copy`, 'dsr.handle'],
  [
    'get',
    `/office-data-exports/${NOBODY}/parts/${NOBODY}`,
    'office-data.export',
  ],
] as const;

let app: INestApplication<App>;
let holder: Actor;
let outsider: Actor;

const send = (verb: 'get' | 'post' | 'patch', path: string, as: Actor) =>
  request(app.getHttpServer())
    [verb](path)
    .set(bearer(as.accessToken))
    .send(
      path.endsWith('attributes')
        ? { requiresMfaAlways: true, requiresHardwareToken: true }
        : {},
    );
const codeOf = (res: { body: unknown }) => (res.body as { code?: string }).code;

/** The last confirmation of every session of this person, two hours ago. */
const age = (as: Actor) =>
  rawPrisma.userSession.updateMany({
    where: { userId: as.userId },
    data: { lastStepUpAt: new Date(Date.now() - 2 * 3_600_000) },
  });

beforeAll(async () => {
  app = await createTestApp();
  const office = (await standUpOffice(OFFICE, FIXTURE)).id;
  const role = await roleWith(office, FIXTURE, [
    ...new Set(ROUTES.map(([, , code]) => code)),
  ]);
  const empty = await roleWith(office, `${FIXTURE}-NONE`, ['customer.read']);
  holder = await userIn(app, office, role, 'step-holder');
  outsider = await userIn(app, office, empty, 'step-outsider');
}, 120_000);

afterAll(async () => {
  await removeGateFixture([OFFICE]);
  await app.close();
});

describe('an act that needs a fresh password', () => {
  it.each(ROUTES)('%s %s', async (verb, path) => {
    await age(outsider);
    expect(codeOf(await send(verb, path, outsider))).toBe(
      'PERMISSION_IS_NOT_HELD',
    );

    await age(holder);
    const stale = await send(verb, path, holder);
    expect([stale.status, codeOf(stale)]).toEqual([403, 'STEP_UP_REQUIRED']);

    await rawPrisma.userSession.updateMany({
      where: { userId: holder.userId },
      data: { lastStepUpAt: new Date() },
    });
    const fresh = await send(verb, path, holder);
    expect(codeOf(fresh)).not.toBe('STEP_UP_REQUIRED');
    expect(fresh.status).not.toBe(403);
  });

  it('a role is limited to some insurance lines without it', async () => {
    await age(holder);
    const res = await request(app.getHttpServer())
      .patch(`/rbac/roles/${NOBODY}/scope`)
      .set(bearer(holder.accessToken))
      .send({ insuranceLineIds: [] });
    expect(codeOf(res)).not.toBe('STEP_UP_REQUIRED');
  });

  it('is every route the source marks, and no other', () => {
    const marked = (dir: string): number =>
      readdirSync(dir).reduce((sum, name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return sum + marked(path);
        if (!name.endsWith('.controller.ts')) return sum;
        return (
          sum +
          (readFileSync(path, 'utf8').match(/^ {2}@RequireStepUp\(\)$/gm) ?? [])
            .length
        );
      }, 0);
    expect(marked(join(__dirname, '../src/modules'))).toBe(ROUTES.length);
  });
});
