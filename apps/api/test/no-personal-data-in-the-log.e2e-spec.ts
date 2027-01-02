import { Writable } from 'node:stream';
import {
  Controller,
  Get,
  type INestApplication,
  Logger as NestLogger,
  Module,
  Query,
  RequestMethod,
} from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { DiscoveryModule, DiscoveryService, NestFactory } from '@nestjs/core';
import { Logger, LoggerModule } from 'nestjs-pino';
import type { Options } from 'pino-http';
import { getMetadataStorage } from 'class-validator';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { buildLoggerParams } from '../src/common/logging/logger.options';
import { rawPrisma } from './tenant-prisma';

/**
 * WALK 3 PART 2 ROW 2 — every address the api serves is asked for with a customer's name, number,
 * e-mail and phone in it, and what the log wrote is read. ⛔ The list of addresses is read off the
 * running application, never written here: a new search route is covered the day it is added.
 */
const PLANTED = {
  name: 'ناصر عبدالرحمن الخطيب',
  number: '9871234560',
  email: 'nasser.khatib@example.com',
  phone: '0791234567',
};
/** What the address of a search calls the thing it looks for. */
const PERSONAL =
  /name|email|phone|mobile|national|passport|search|term|^q$|query|number|reference|identifier/i;

let written = '';
const stream = new Writable({
  write(chunk: Buffer, _encoding, done) {
    written += chunk.toString();
    done();
  },
});

/** The real configuration, writing where this test can read it instead of to a file. */
function params() {
  const built = buildLoggerParams({
    NODE_ENV: 'production',
    LOG_LEVEL: 'trace',
  });
  const options: Options = { ...(built.pinoHttp as Options) };
  delete options.transport;
  return { pinoHttp: [options, stream] as [Options, Writable] };
}

@Controller('zz-log')
class FailingController {
  private readonly logger = new NestLogger('ZZ');

  @Get('check')
  async check(@Query('name') name: string): Promise<void> {
    // A real refusal by the database, whose message quotes the row it refused.
    await rawPrisma.$executeRawUnsafe(
      `DO $$ BEGIN RAISE EXCEPTION 'refused' USING ERRCODE = '23514',
        DETAIL = 'Failing row contains (${name}, ${PLANTED.number}, ${PLANTED.email}).'; END $$`,
    );
  }

  @Get('hand')
  hand(): void {
    this.logger.error(
      `Key (email, nationalId)=(${PLANTED.email}, ${PLANTED.number}) for ${PLANTED.phone}`,
    );
  }
}

@Module({
  imports: [LoggerModule.forRoot(params()), DiscoveryModule],
  controllers: [FailingController],
})
class LogModule {}

const nothingPlanted = () => {
  for (const value of Object.values(PLANTED)) {
    expect(written).not.toContain(value);
    expect(written).not.toContain(encodeURIComponent(value));
  }
};

interface Route {
  method: RequestMethod;
  path: string;
  query: string[];
}

let logApp: INestApplication<App>;
const routes: Route[] = [];

beforeAll(async () => {
  const { Test } = await import('@nestjs/testing');
  const real = await Test.createTestingModule({
    imports: [AppModule, DiscoveryModule],
  }).compile();
  for (const { instance, metatype } of real
    .get(DiscoveryService)
    .getControllers()) {
    if (!metatype || !instance) continue;
    const base = String(Reflect.getMetadata(PATH_METADATA, metatype) ?? '');
    const proto = Object.getPrototypeOf(instance) as object;
    for (const key of Object.getOwnPropertyNames(proto)) {
      const handler = (proto as Record<string, unknown>)[key];
      if (typeof handler !== 'function' || key === 'constructor') continue;
      const path = Reflect.getMetadata(PATH_METADATA, handler) as
        string | undefined;
      if (path === undefined) continue;
      const args = (Reflect.getMetadata(ROUTE_ARGS_METADATA, metatype, key) ??
        {}) as Record<string, { data?: unknown; index: number }>;
      const types = (Reflect.getMetadata('design:paramtypes', proto, key) ??
        []) as (new () => object)[];
      const query = Object.entries(args).flatMap(([kind, arg]) => {
        // 4 is `RouteParamtypes.QUERY`.
        if (!kind.startsWith('4:')) return [];
        if (typeof arg.data === 'string') return [arg.data];
        return fieldsOf(types[arg.index]);
      });
      routes.push({
        method: Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod,
        path: `/${base}/${path}`.replace(/\/+/g, '/'),
        query,
      });
    }
  }
  await real.close();

  // Last: whichever application is built last is the one Nest's own logger writes through.
  logApp = await NestFactory.create(LogModule);
  logApp.useLogger(logApp.get(Logger));
  await logApp.init();
}, 120_000);

afterAll(async () => {
  await logApp.close();
});

/** The properties class-validator knows on a query's class. */
function fieldsOf(type: new () => object): string[] {
  return [
    ...new Set(
      getMetadataStorage()
        .getTargetValidationMetadatas(type, '', false, false)
        .map((m) => m.propertyName),
    ),
  ];
}

describe('nothing about a customer reaches the api’s log', () => {
  it('no address does, on any route that searches for a person', async () => {
    const personal = routes
      .map((r) => ({ ...r, query: r.query.filter((q) => PERSONAL.test(q)) }))
      .filter((r) => r.query.length > 0);
    expect(personal.map((r) => r.path)).toContain(
      '/customers/duplicate-name-check',
    );
    expect(personal.length).toBeGreaterThan(20);
    for (const route of personal) {
      for (const field of route.query) {
        for (const value of Object.values(PLANTED)) {
          await request(logApp.getHttpServer()).get(
            `${route.path.replace(/:\w+/g, 'x')}?${field}=${encodeURIComponent(value)}`,
          );
        }
      }
    }
    // The log did run: the address, and the names of what was asked for without a value.
    expect(written).toContain(
      '"url":"/customers/duplicate-name-check?legalName"',
    );
    nothingPlanted();
  });

  it('and no part of an address before the question mark is a person’s value', () => {
    const parts = new Set(
      routes.flatMap((r) => [...r.path.matchAll(/:(\w+)/g)].map((m) => m[1])),
    );
    expect(
      [...parts]
        .filter((p) => !/^(id|\w+Id|year|code|kind|provider)$/.test(p))
        .sort(),
      // `directoryKey` names an insurance company, not a customer; `eventKind` and `part` are a rule of the
      // ledger; `key` is one of the office's fourteen papers and `operation` one of the ten privacy forms.
    ).toEqual(['directoryKey', 'eventKind', 'key', 'operation', 'part']);
  });

  it('an error does not either, whoever writes it', async () => {
    written = '';
    const name = encodeURIComponent(PLANTED.name);
    await request(logApp.getHttpServer())
      .get(`/zz-log/check?name=${name}`)
      .expect(500);
    await request(logApp.getHttpServer()).get('/zz-log/hand').expect(200);
    expect(written).toContain('refused');
    expect(written).toContain('Key (email, nationalId)=[removed]');
    nothingPlanted();
  });
});
