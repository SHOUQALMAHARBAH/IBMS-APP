import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { SYSTEM_ACCOUNT_EMAIL } from '../src/common/org-context/system-account';
import { ensureSystemAccount } from '../scripts/system-account';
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

/** WALK 3 ROWS 2 AND 3 — the office's system account: nobody's to manage, and every office has one. */
const RUN = runTag();
const OFFICE = `zz-sys-${RUN}`;
const BARE = `zz-sys-bare-${RUN}`;
const NAME = 'حساب النظام';

let app: INestApplication<App>;
let admin: Actor;
let systemId = '';
let roleId = '';

const http = () => request(app.getHttpServer());
const post = (path: string, body: object = {}) =>
  http().post(path).set(bearer(admin.accessToken)).send(body);
const get = (path: string) => http().get(path).set(bearer(admin.accessToken));

beforeAll(async () => {
  app = await createTestApp();
  const office = (await standUpOffice(OFFICE, 'ZZ-SYS')).id;
  roleId = await roleWith(office, 'ZZ-SYS', [
    'user.manage',
    'user.mfa.reset',
    'employee.create',
    'claim.reassign',
    'claim.read',
  ]);
  admin = await userIn(app, office, roleId, 'sys-admin');
  systemId = (
    await rawPrisma.user.findFirstOrThrow({
      where: { organizationId: office, email: SYSTEM_ACCOUNT_EMAIL },
    })
  ).id;
}, 120_000);

afterAll(async () => {
  await removeGateFixture([OFFICE, BARE]);
  await app.close();
});

describe('the system account is not a person', () => {
  it('is on no list of people and in no count', async () => {
    const list = await get('/admin/users').expect(200);
    const { users, total } = list.body as {
      users: { id: string }[];
      total: number;
    };
    expect(users.map((u) => u.id)).toEqual([admin.userId]);
    expect(total).toBe(1);
    // Switched on behind the api's back it would still not be offered; the database refuses even that.
    await expect(
      rawPrisma.user.update({
        where: { id: systemId },
        data: { isActive: true },
      }),
    ).rejects.toThrow(/User_system_account_is_never_active/);
    const found = await get(
      `/admin/users/search?q=${encodeURIComponent(NAME)}`,
    );
    expect(JSON.stringify(found.body)).not.toContain(systemId);
  });

  it('takes no role, is not switched on or off, and has no authenticator to reset', async () => {
    const acts: [string, () => request.Test][] = [
      ['grant', () => post(`/admin/users/${systemId}/roles`, { roleId })],
      [
        'revoke',
        () => post(`/admin/users/${systemId}/roles/revoke`, { roleId }),
      ],
      ['on', () => post(`/admin/users/${systemId}/activate`)],
      ['off', () => post(`/admin/users/${systemId}/deactivate`)],
      [
        'authenticator',
        () =>
          post(`/admin/users/${systemId}/mfa/reset`, {
            reason: 'محاولة على حساب النظام',
          }),
      ],
    ];
    for (const [act, send] of acts) {
      const res = await send();
      expect([act, res.status, (res.body as { code?: string }).code]).toEqual([
        act,
        422,
        'SYSTEM_ACCOUNT_IS_NOT_A_PERSON',
      ]);
    }
    expect(
      await rawPrisma.userRoleAssignment.count({ where: { userId: systemId } }),
    ).toBe(0);
  });
});

describe('every demo office has one', () => {
  it('gets it on a re-run, and only one', async () => {
    await rawPrisma.organization.create({
      data: {
        id: BARE,
        legalName: 'ZZ-SYS bare',
        legalNameAr: 'مكتب بلا حساب نظام',
        subdomain: BARE,
        type: 'BROKERAGE_OFFICE',
        brokerKind: 'CORPORATE',
      },
    });
    await ensureSystemAccount(BARE);
    await ensureSystemAccount(BARE);
    expect(
      await rawPrisma.user.findMany({
        where: { organizationId: BARE },
        select: { email: true, isActive: true },
      }),
    ).toEqual([{ email: SYSTEM_ACCOUNT_EMAIL, isActive: false }]);
  });

  it('is written by every seed that creates a brokerage office', () => {
    const dir = join(__dirname, '../scripts');
    const makers = readdirSync(dir)
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))
      .map((f) => [f, readFileSync(join(dir, f), 'utf8')] as const)
      .filter(
        ([, text]) =>
          /organization\.(create|upsert)\(/.test(text) &&
          text.includes("type: 'BROKERAGE_OFFICE'"),
      );
    expect(makers.length).toBeGreaterThan(2);
    expect(
      makers.filter(([, text]) => !text.includes('ensureSystemAccount(')),
    ).toEqual([]);
  });
});
