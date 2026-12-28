import 'reflect-metadata';
import type { INestApplication, Type } from '@nestjs/common';
import {
  INTERCEPTORS_METADATA,
  ROUTE_ARGS_METADATA,
} from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';
import { ModulesContainer } from '@nestjs/core';
import * as transformerStorage from 'class-transformer/cjs/storage';
import { getMetadataStorage } from 'class-validator';

/** class-transformer ships no types for its own storage. */
const nestedTypes = (
  transformerStorage as {
    defaultMetadataStorage: {
      findTypeMetadata(
        of: Type<unknown>,
        field: string,
      ): { typeFunction(): Type<unknown> } | undefined;
    };
  }
).defaultMetadataStorage;

/**
 * Every write route of the running application, and a body for each made of what its own DTO asks for,
 * with a different typed-looking text in every box. A route added next month is in it without being named.
 */
export interface WriteRoute {
  verb: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  controller: string;
  body: Type<unknown> | null;
  takesFile: boolean;
}

const VERBS: Record<number, WriteRoute['verb']> = {
  1: 'POST',
  2: 'PUT',
  3: 'DELETE',
  4: 'PATCH',
};

const joined = (a: string, b: string): string =>
  `/${[a, b]
    .flatMap((p) => p.split('/'))
    .filter(Boolean)
    .join('/')}`;

export function writeRoutesOf(app: INestApplication): WriteRoute[] {
  const out: WriteRoute[] = [];
  const read = <T>(key: string, of: object): T | undefined =>
    Reflect.getMetadata(key, of) as T | undefined;
  for (const module of app.get(ModulesContainer).values()) {
    for (const { metatype } of module.controllers.values()) {
      if (typeof metatype !== 'function') continue;
      const controller = metatype as Type<unknown>;
      const proto = controller.prototype as Record<string, object>;
      for (const name of Object.getOwnPropertyNames(proto)) {
        if (name === 'constructor') continue;
        const handler = proto[name];
        const verb = VERBS[read<number>('method', handler) ?? 0];
        if (!verb) continue;
        const args =
          (Reflect.getMetadata(ROUTE_ARGS_METADATA, controller, name) as
            Record<string, { index: number }> | undefined) ?? {};
        const types = (Reflect.getMetadata('design:paramtypes', proto, name) ??
          []) as Type<unknown>[];
        const at = Object.entries(args).find(([key]) =>
          key.startsWith(`${RouteParamtypes.BODY}:`),
        )?.[1].index;
        const type = at === undefined ? undefined : types[at];
        for (const prefix of [read<string>('path', controller) ?? ''].flat()) {
          for (const path of [read<string>('path', handler) ?? ''].flat()) {
            out.push({
              verb,
              path: joined(prefix, path),
              controller: controller.name,
              body: type && type !== Object ? type : null,
              takesFile: read(INTERCEPTORS_METADATA, handler) !== undefined,
            });
          }
        }
      }
    }
  }
  return out.sort((a, b) =>
    `${a.path} ${a.verb}`.localeCompare(`${b.path} ${b.verb}`),
  );
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const letters = (n: number): string =>
  Array.from(
    { length: n },
    () => LETTERS[Math.floor(Math.random() * LETTERS.length)],
  ).join('');
const digits = (n: number): string =>
  Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 9)).join('');

/** What was sent, by the box it was sent in. */
export interface Plant {
  text: string;
  field: string;
}

export type Boxes = 'ALL' | 'REQUIRED' | 'REQUIRED_AND_WHOSE';

export class Planter {
  readonly plants: Plant[] = [];
  private turn = 0;

  constructor(private readonly idOf: (field: string) => string) {}

  /** A sentence, one Latin word shaped like a name, or digits alone: the three that pass for a code. */
  text(field: string, max = 200, min = 0): string {
    const kinds = [
      `سامر ${letters(9)} عمّان`,
      letters(1).toUpperCase() + letters(10),
      digits(11),
    ];
    let text = kinds[this.turn++ % kinds.length].slice(0, max);
    if (text.length < min) text = `سامر ${letters(min)}`.slice(0, max);
    return this.sent(field, text);
  }

  sent(field: string, text: string): string {
    this.plants.push({ field, text });
    return text;
  }

  /** `boxes`: every one, the required alone, or the required and whose record it is. */
  body(type: Type<unknown>, boxes: Boxes = 'ALL'): Record<string, unknown> {
    const rules = getMetadataStorage().getTargetValidationMetadatas(
      type,
      '',
      false,
      false,
    );
    const byField = new Map<string, typeof rules>();
    for (const rule of rules) {
      byField.set(rule.propertyName, [
        ...(byField.get(rule.propertyName) ?? []),
        rule,
      ]);
    }
    const out: Record<string, unknown> = {};
    for (const [field, of] of byField) {
      const optional = of.some((r) => r.type === 'conditionalValidation');
      if (optional && boxes !== 'ALL') {
        if (boxes === 'REQUIRED' || field !== 'customerId') continue;
      }
      const value = this.value(type, field, of);
      if (value !== undefined) out[field] = value;
    }
    return out;
  }

  private value(
    type: Type<unknown>,
    field: string,
    rules: ReturnType<
      ReturnType<typeof getMetadataStorage>['getTargetValidationMetadatas']
    >,
  ): unknown {
    const rule = (name: string) => rules.find((r) => r.name === name);
    const arrayed =
      rule('isArray') !== undefined || rules.some((r) => r.each === true);
    const one = (value: unknown): unknown => (arrayed ? [value] : value);
    if (rules.some((r) => r.type === 'nestedValidation')) {
      const nested = nestedTypes.findTypeMetadata(type, field)?.typeFunction();
      return nested ? one(this.body(nested)) : undefined;
    }
    const allowed = rule('isIn') ?? rule('isEnum');
    if (allowed) {
      const from = (allowed.constraints as unknown[])[0];
      return one(
        Array.isArray(from)
          ? (from as unknown[])[0]
          : Object.values(from as object)[0],
      );
    }
    if (rule('isUuid')) return one(this.idOf(field));
    if (rule('isBoolean')) return one(true);
    if (rule('isInt') || rule('isNumber')) {
      const least = (rule('min')?.constraints as number[] | undefined)?.[0];
      return one(Math.max(least ?? 1, 1));
    }
    if (rule('isObject')) return { [letters(6)]: this.text(field) };
    if (/national(Id|Number)/i.test(field)) return this.sent(field, digits(10));
    if (rule('isEmail') || /email$/i.test(field))
      return this.sent(field, `${letters(8)}@${letters(6)}.test`);
    if (rule('isIso8601') && /At$/.test(field))
      return '2026-08-03T09:30:00.000Z';
    if (
      rule('isIso8601') ||
      rule('isDateString') ||
      /(On|At|Date|day)$/.test(field)
    )
      return one('2026-02-03');
    const [min, max] = (rule('isLength')?.constraints as number[]) ?? [
      (rule('minLength')?.constraints as number[] | undefined)?.[0] ?? 0,
      (rule('maxLength')?.constraints as number[] | undefined)?.[0] ?? 200,
    ];
    const shape = (rule('matches')?.constraints as RegExp[] | undefined)?.[0];
    if (shape) {
      const id = this.idOf(field);
      if (/Ids?$/.test(field) && new RegExp(shape.source, shape.flags).test(id))
        return one(id);
      const fits = ['10', '10.000', '2026-02-03', '08:30', 'ab', 'abc'].find(
        (v) => new RegExp(shape.source, shape.flags).test(v),
      );
      const text = this.text(field, max, min);
      if (new RegExp(shape.source, shape.flags).test(text)) return one(text);
      this.plants.pop();
      return one(fits);
    }
    return one(this.text(field, max ?? 200, min));
  }
}
