import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { expect } from 'vitest';
import { plantOfficeForms } from '@ibms/db';
import { officeDefaultDurationRows } from '../../src/modules/sla/rfq-quote-response-baseline';
import { uploadPaper } from '../paper-fixture';
import { rawPrisma } from '../tenant-prisma';
import {
  bearer,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
  type Actor,
} from './gate-fixture';

export type { Actor };

/** An office of one test alone, with its forms and its durations, as registration leaves one. */
export class RecordsOffice {
  readonly run = runTag();
  readonly id: string;
  private seq = 0;

  constructor(
    private readonly app: INestApplication<App>,
    slug: string,
  ) {
    this.id = `zz-${slug}-${this.run}`;
  }

  async open(mode: 'SEGREGATED' | 'COMBINED' = 'SEGREGATED'): Promise<this> {
    await standUpOffice(this.id, this.id.toUpperCase());
    await plantOfficeForms(rawPrisma, this.id);
    const { id: createdByUserId } = await rawPrisma.user.findFirstOrThrow({
      where: { organizationId: this.id },
      select: { id: true },
    });
    await rawPrisma.slaPolicy.createMany({
      data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
        void escalations;
        return {
          ...row,
          organizationId: this.id,
          createdByUserId,
          effectiveFrom: new Date('2020-01-01'),
        };
      }),
    });
    if (mode === 'COMBINED')
      await rawPrisma.organization.update({
        where: { id: this.id },
        data: { dutySegregationMode: mode },
      });
    return this;
  }

  async person(label: string, codes: string[]): Promise<Actor> {
    const role = await roleWith(this.id, label.toUpperCase(), codes);
    return userIn(this.app, this.id, role, label.toLowerCase());
  }

  /** His sessions as they are a moment after the password was asked again. */
  async stepUp(who: Actor): Promise<void> {
    await rawPrisma.userSession.updateMany({
      where: { userId: who.userId },
      data: { lastStepUpAt: new Date() },
    });
  }

  tag = () => `${this.run}-${++this.seq}`;

  send(
    method: 'get' | 'post' | 'patch' | 'put',
    path: string,
    who: Actor,
    body?: object,
  ) {
    return request(this.app.getHttpServer())
      [method](path)
      .set(bearer(who.accessToken))
      .send(body);
  }

  async done<T>(
    method: 'get' | 'post' | 'patch' | 'put',
    path: string,
    who: Actor,
    body?: object,
  ): Promise<T> {
    const res = await this.send(method, path, who, body);
    expect(
      [200, 201],
      `${method} ${path}: ${res.status} ${JSON.stringify(res.body).slice(0, 500)}`,
    ).toContain(res.status);
    return res.body as T;
  }

  /** The status and the code the act is refused with. */
  async refused(
    method: 'get' | 'post' | 'patch' | 'put',
    path: string,
    who: Actor,
    body?: object,
  ): Promise<string> {
    const res = await this.send(method, path, who, body);
    return `${res.status} ${(res.body as { code?: string }).code ?? ''}`.trim();
  }

  paper(who: Actor, name = 'paper.pdf'): Promise<string> {
    return uploadPaper(this.app, who.accessToken, name);
  }

  async download(path: string, who: Actor): Promise<Buffer> {
    const res = await request(this.app.getHttpServer())
      .get(path)
      .set(bearer(who.accessToken))
      .buffer(true)
      .parse((r, done) => {
        const parts: Buffer[] = [];
        r.on('data', (c: Buffer) => parts.push(c));
        r.on('end', () => done(null, Buffer.concat(parts)));
      });
    expect(res.status).toBe(200);
    return res.body as Buffer;
  }
}
