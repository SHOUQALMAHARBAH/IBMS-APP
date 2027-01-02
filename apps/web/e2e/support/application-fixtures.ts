import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import type {
  AnswerEdit,
  FilledFormPage,
  FilledForm,
  LineChoice,
  OpenedAnswer,
} from '../../lib/application-forms/application-forms-api';
import { API } from './money-fixtures';
import { mockSignedIn } from './signed-in';

/** CLOSING STAGE 1 — applications as the api answered them, typed with the wire types. */
interface Answers {
  choices: LineChoice[];
  list: FilledFormPage;
  motor: FilledForm;
  health: FilledForm;
  healthOpened: OpenedAnswer[];
  signed: FilledForm;
  paperOnly: FilledForm;
  twin: object;
  shareRefused: object;
}
export const wire = JSON.parse(
  readFileSync(
    join(__dirname, '../fixtures/closing-1-applications.json'),
    'utf8',
  ),
) as Answers;

export const READ = ['office-application.read'];
export const FILL = [...READ, 'office-application.fill'];
/** What the seed gives the sales role of it. */
export const SALES = [
  ...FILL,
  'customer.360-view.read',
  'customer.update',
  'customer.disability.manage',
  'consent.manage',
  'policy.read',
  'renewal.read',
  'opportunity.read',
];

export const itemOf = (form: FilledForm, name: string) => {
  const found = form.items.find((i) => i.meaning === name || i.label === name);
  if (!found) throw new Error(`no box ${name} on ${form.form.name}`);
  return found;
};

export interface Asked {
  method: string;
  path: string;
  query: Record<string, string>;
  body: Record<string, unknown>;
}
type Answer = { status?: number; json?: unknown; file?: string } | undefined;

/** The api of one application: a save is kept and given back, and `say` answers what a test means. */
export async function serveApplications(
  page: Page,
  form: FilledForm | null,
  codes: readonly string[] = SALES,
  say: (asked: Asked, now: FilledForm) => Answer = () => undefined,
): Promise<Asked[]> {
  await mockSignedIn(page, codes);
  const sent: Asked[] = [];
  let now = structuredClone(form ?? wire.motor);
  await page.route(
    (url) =>
      url.origin === API && url.pathname.startsWith('/application-forms'),
    (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const asked: Asked = {
        method: request.method(),
        path: url.pathname.replace('/application-forms', ''),
        query: Object.fromEntries(url.searchParams),
        body: (request.postDataJSON() ?? {}) as Record<string, unknown>,
      };
      sent.push(asked);
      const told = say(asked, now);
      if (told?.file)
        return route.fulfill({ contentType: told.file, body: 'x' });
      if (told) return route.fulfill(told);
      if (asked.path === '')
        return route.fulfill({
          json: asked.method === 'GET' ? wire.list : now,
        });
      if (asked.path === '/choices')
        return route.fulfill({ json: wire.choices });
      if (asked.path.endsWith('/answers'))
        now = saved(now, asked.body.answers as AnswerEdit[]);
      return route.fulfill({ json: now });
    },
  );
  return sent;
}

export function saved(form: FilledForm, edits: AnswerEdit[]): FilledForm {
  const at = new Date(Date.parse(form.updatedAt) + 60_000).toISOString();
  const written = new Map(edits.map((e) => [e.itemId, e.rows]));
  const items = form.items.map((item) => {
    const rows = written.get(item.id);
    if (!rows) return item;
    return {
      ...item,
      answers: rows.flatMap((row, rowIndex) => {
        if ('keepFrom' in row && row.keepFrom !== undefined) {
          const kept = item.answers.find((a) => a.rowIndex === row.keepFrom);
          return kept ? [{ ...kept, rowIndex }] : [];
        }
        if (row.value === null || row.value === undefined) return [];
        const sealed = item.grade === 'HIGHLY_CONFIDENTIAL';
        return [
          {
            id: `${item.id}-${rowIndex}`,
            rowIndex,
            value: sealed
              ? null
              : Array.isArray(row.value)
                ? row.value.join('\n')
                : String(row.value),
            masked: false,
            sealed,
            fileName: null,
            source: 'TYPED' as const,
            filledByName: 'سامر العبادي',
            filledAt: at,
          },
        ];
      }),
    };
  });
  const answered = new Set(
    items.filter((i) => i.answers.length > 0).map((i) => i.id),
  );
  return {
    ...form,
    updatedAt: at,
    items,
    missing: form.missing
      .map((s) => ({ ...s, boxes: s.boxes.filter((b) => !answered.has(b.id)) }))
      .filter((s) => s.boxes.length > 0),
  };
}
