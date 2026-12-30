import { expect, type Locator, type Page } from '@playwright/test';

/** The answer the api gives for every upload here. */
export const STORED_PAPER_ID = '7a1f0c0d-0000-4000-8000-000000000001';

export interface PaperCalls {
  /** The name of each file that arrived, in order. */
  uploads: string[];
  /** Where each was chosen, as the box sent it: the form's address and the box's name. */
  origins: { formPath: string | null; boxName: string | null }[];
  /** The ids the screen asked to remove. */
  removed: string[];
}

/** A paper of this reader's that waits in a form, as `GET /papers/unsaved` answers it. */
export interface WaitingPaperFixture {
  id: string;
  fileName: string;
  boxName: string | null;
}

const fieldOf = (body: string, name: string): string | null =>
  new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)`).exec(body)?.[1] ?? null;

/**
 * The paper routes. Each upload is answered with its own id, the first `STORED_PAPER_ID`; a removal
 * is counted; and the papers that wait are the ones in `waiting`, less the ones removed since.
 */
export async function mockPapers(
  page: Page,
  answer?: (n: number) => { status: number; json: unknown } | undefined,
  waiting: readonly WaitingPaperFixture[] = [],
): Promise<PaperCalls> {
  const calls: PaperCalls = { uploads: [], origins: [], removed: [] };
  await page.route('http://localhost:4000/papers**', (route) => {
    const request = route.request();
    if (request.method() === 'DELETE') {
      calls.removed.push(new URL(request.url()).pathname.split('/')[2]);
      return route.fulfill({ status: 200, json: { removed: 1 } });
    }
    if (request.method() === 'GET') {
      const asked = new URL(request.url()).searchParams.getAll('ids');
      const still = waiting.filter(
        (paper) => asked.includes(paper.id) && !calls.removed.includes(paper.id),
      );
      return route.fulfill({
        json: {
          waiting: still,
          gone: asked.filter((id) => !still.some((paper) => paper.id === id)),
        },
      });
    }
    const n = calls.uploads.length + 1;
    const body = request.postDataBuffer()?.toString('utf8') ?? '';
    const fileName = /filename="([^"]*)"/.exec(body)?.[1] ?? '';
    calls.uploads.push(fileName);
    calls.origins.push({
      formPath: fieldOf(body, 'formPath'),
      boxName: fieldOf(body, 'boxName'),
    });
    return route.fulfill(
      answer?.(n) ?? {
        status: 201,
        json: {
          id: STORED_PAPER_ID.replace(/1$/, String(n)),
          fileName,
        },
      },
    );
  });
  return calls;
}

/** Uploads that end when the test says so, by the name of the file. */
export async function mockSlowPapers(
  page: Page,
): Promise<(fileName: string) => Promise<void>> {
  const arrived = new Map<string, () => Promise<void>>();
  let n = 0;
  await page.route('http://localhost:4000/papers**', (route) => {
    const body = route.request().postDataBuffer()?.toString('utf8') ?? '';
    const fileName = /filename="([^"]*)"/.exec(body)?.[1] ?? '';
    const id = STORED_PAPER_ID.replace(/1$/, String(++n));
    arrived.set(fileName, () =>
      route.fulfill({ status: 201, json: { id, fileName } }),
    );
  });
  return async (fileName) => {
    await expect.poll(() => arrived.has(fileName)).toBe(true);
    await arrived.get(fileName)!();
  };
}

export const pdf = (name: string) => ({
  name,
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
});

/** Chooses a file in one paper box. The box itself says when it is stored. */
export async function choosePaper(
  scope: Page | Locator,
  testId: string,
  name = 'paper.pdf',
): Promise<void> {
  await scope.getByTestId(testId).setInputFiles(pdf(name));
}
