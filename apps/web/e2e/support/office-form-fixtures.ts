import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import type {
  FormItem,
  FormRecord,
  FormRow,
  FormUses,
  FormVersion,
  SentItem,
} from '../../lib/office-form/office-form-api';
import { API } from './money-fixtures';
import { mockSignedIn } from './signed-in';

/**
 * CLOSING STAGE 1 — what the api itself answered for the invented paper `badly-formatted.docx`, for a paper with
 * choices, for a scan, and for the forms that come with the system. Read, never typed by hand.
 */
const read = <T>(name: string): T =>
  JSON.parse(
    readFileSync(
      join(__dirname, `../fixtures/office-forms/${name}.json`),
      'utf8',
    ),
  ) as T;

export const MANAGE = ['office-form.manage'];
export const bad = () => read<FormVersion>('bad-version');
export const many = () => read<FormVersion>('many-version');
export const scan = () => read<FormVersion>('scan-version');
export const motor = () => read<FormVersion>('motor-version');
export const badForm = () => read<FormRecord>('bad-form');
export const uses = () => read<FormUses>('uses');
export const pageOf = (name: 'bad' | 'motor') =>
  read<{ html: string }>(`${name}-page`);

/** The office after some weeks of work: forms filled, and two of its own waiting. */
export function list(): FormRow[] {
  const filled: Record<string, number> = {
    MOTOR: 46,
    GENERAL: 18,
    HEALTH: 9,
    LIFE: 4,
    'PRIV-FRM-04': 31,
    'PRIV-FRM-01': 2,
  };
  return read<FormRow[]>('list')
    .filter((r) => !['نموذج الجداول', 'نموذج ممسوح'].includes(r.name))
    .map((r) => ({ ...r, filled: filled[r.defaultKey ?? ''] ?? 0 }));
}
/** The motor form after one rewording: two versions, filled on both. */
export function motorForm(): FormRecord {
  const form = read<FormRecord>('motor-form');
  const [first] = form.versions;
  return {
    ...form,
    versions: [
      {
        ...first,
        version: 2,
        createdAt: '2026-11-15T08:00:00.000Z',
        createdByName: 'ليان الخطيب',
        activatedAt: '2026-11-16T08:00:00.000Z',
        activatedByName: 'ليان الخطيب',
        filled: 12,
      },
      {
        ...first,
        id: 'motor-v1',
        state: 'RETIRED',
        createdAt: '2026-09-01T08:00:00.000Z',
        activatedAt: '2026-09-01T08:00:00.000Z',
        createdByName: null,
        activatedByName: null,
        filled: 34,
      },
    ],
  };
}
/** What the api answers to a save: the same lines as they were sent, under another stamp. */
export function afterSave(
  version: FormVersion,
  sent: { title: string; subtitle?: string; items: SentItem[] },
): FormVersion {
  const before = new Map(version.items.map((i) => [i.key, i]));
  const items = sent.items.map((item): FormItem => ({
    id: `item-${item.key}`,
    gradeFloor: null,
    doubt: null,
    onPaper: false,
    optionsOnPaper: false,
    hasPlace: false,
    places: [],
    ...before.get(item.key),
    ...item,
  }));
  return {
    ...version,
    title: sent.title,
    subtitle: sent.subtitle ?? null,
    items,
    unanswered: items.filter((i) => i.doubt && !i.doubtAnswered).length,
    stamp: `${version.stamp.slice(0, 63)}+`,
  };
}

export interface FormWrite {
  method: string;
  path: string;
  body: Record<string, unknown>;
}
type Answer = object | ((body: never) => object);
/** The reads of these screens, and each write with what it is answered: a `statusCode` in an answer refuses. */
export async function serveForms(
  page: Page,
  reads: Record<string, object>,
  answers: Record<string, Answer> = {},
  codes: readonly string[] = MANAGE,
): Promise<FormWrite[]> {
  await mockSignedIn(page, codes);
  const sent: FormWrite[] = [];
  await page.route(
    (url) => url.origin === API && url.pathname.startsWith('/office-forms'),
    (route) => {
      const asked = route.request();
      const path = new URL(asked.url()).pathname;
      if (asked.method() === 'GET') {
        const found = reads[path];
        return found === undefined
          ? route.fulfill({ status: 404, json: { message: 'Not found' } })
          : route.fulfill({ json: found });
      }
      const isJson =
        asked.headers()['content-type']?.includes('json') &&
        asked.postData() !== null;
      const body = (isJson ? asked.postDataJSON() : {}) as Record<
        string,
        unknown
      >;
      sent.push({ method: asked.method(), path, body });
      const answer = answers[`${asked.method()} ${path}`] ?? {};
      const json: object =
        typeof answer === 'function' ? answer(body as never) : answer;
      const status = (json as { statusCode?: number }).statusCode ?? 200;
      return route.fulfill({ status, json });
    },
  );
  return sent;
}
