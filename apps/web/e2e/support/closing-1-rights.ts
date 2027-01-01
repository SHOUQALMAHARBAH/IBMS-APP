import { type Page } from '@playwright/test';
import { API } from './module-11-rights';

export { API, ar, fits, LONG_NAME, serve, signIn } from './module-11-rights';

export interface Sent {
  path: string;
  body: Record<string, unknown>;
}

/** Every write under `prefix`, and the answer it is given. */
export async function writes(
  page: Page,
  prefix: string,
  answer: (sent: Sent) => { status: number; json: object },
): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.route(
    (url) => url.origin === API && url.pathname.startsWith(prefix),
    (route) => {
      const asked = route.request();
      if (asked.method() === 'GET') return route.fallback();
      const one = {
        path: new URL(asked.url()).pathname,
        body: (asked.postDataJSON() ?? {}) as Record<string, unknown>,
      };
      sent.push(one);
      return route.fulfill(answer(one));
    },
  );
  return sent;
}

/** Pictures for a person to look at, written only when a folder is named. */
export async function picture(page: Page, name: string) {
  const folder = process.env.CLOSING_1_PICTURES;
  if (!folder) return;
  await page.screenshot({
    path: `${folder}/${name}-${page.viewportSize()?.width}.png`,
    fullPage: true,
  });
}

export const WIDTHS = [1440, 390] as const;
