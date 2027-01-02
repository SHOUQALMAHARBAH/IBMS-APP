import { afterAll, beforeAll, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { removeGateFixture } from './utils/gate-fixture';
import { MoneyOffice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';

/** ط١٥ — the key of what somebody typed: his own, the same each time he asks, and never anybody else's. */
let app: INestApplication<App>;
let o: MoneyOffice;

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'c2k').open();
}, 180_000);
afterAll(async () => {
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

it('🔴 two people have two keys, each his own every time, and nobody has one without a session', async () => {
  const keyOf = async (who = o.finance) => {
    const res = await o.get('/auth/draft-key', who).expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    return (res.body as { key: string }).key;
  };
  const his = await keyOf();
  expect(Buffer.from(his, 'base64')).toHaveLength(32);
  expect(await keyOf()).toBe(his);
  expect(await keyOf(o.manager)).not.toBe(his);
  await request(app.getHttpServer()).get('/auth/draft-key').expect(401);
});
