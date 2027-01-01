import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { rawPrisma } from '../tenant-prisma';
import { officeDefaultDurationRows } from '../../src/modules/sla/rfq-quote-response-baseline';
import { type Actor, bearer, runTag, standUpOffice } from './gate-fixture';

const DAY_MS = 86_400_000;

/** A second office with its durations, and the three calls a test makes of it. */
export class RoundsOffice {
  readonly id: string;

  constructor(
    private readonly app: INestApplication<App>,
    slug: string,
  ) {
    this.id = `zz-${slug}-${runTag()}`;
  }

  async open(): Promise<this> {
    await standUpOffice(this.id, this.id.toUpperCase());
    return this;
  }

  /** The durations an office has from its first day, asked of it since `daysAgo`. */
  async durations(by: Actor, daysAgo: number): Promise<void> {
    const since = new Date(Date.now() - daysAgo * DAY_MS);
    await rawPrisma.slaPolicy.createMany({
      data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
        void escalations;
        return {
          ...row,
          organizationId: this.id,
          createdByUserId: by.userId,
          createdAt: since,
          effectiveFrom: since,
        };
      }),
    });
  }

  async retire(processType: string): Promise<void> {
    await rawPrisma.slaPolicy.updateMany({
      where: { organizationId: this.id, processType },
      data: { status: 'INACTIVE' },
    });
  }

  async read<T>(path: string, who: Actor): Promise<T> {
    const res = await request(this.app.getHttpServer())
      .get(path)
      .set(bearer(who.accessToken))
      .expect(200);
    return res.body as T;
  }

  get(path: string, who: Actor) {
    return request(this.app.getHttpServer())
      .get(path)
      .set(bearer(who.accessToken));
  }

  post(path: string, who: Actor, body: object = {}) {
    return request(this.app.getHttpServer())
      .post(path)
      .set(bearer(who.accessToken))
      .send(body);
  }

  patch(path: string, who: Actor, body: object) {
    return request(this.app.getHttpServer())
      .patch(path)
      .set(bearer(who.accessToken))
      .send(body);
  }

  put(path: string, who: Actor, body: object) {
    return request(this.app.getHttpServer())
      .put(path)
      .set(bearer(who.accessToken))
      .send(body);
  }
}
