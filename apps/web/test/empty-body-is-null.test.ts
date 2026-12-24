import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

/**
 * 🔴 WALK FINDING A8 — AN ABSENT RESPONSE BODY RESOLVES TO `null`, NOT `undefined`.
 *
 * ## THE DEFECT, IN ONE LINE
 *
 * NestJS writes no body when a handler returns `null`. `apiFetch` could not tell that from a
 * `Promise<void>` handler and resolved both to `undefined` — so a screen written to the
 * contract, `answer === null ? … : answer.source`, took the **else** branch on the very case the
 * contract says is `null` and threw `Cannot read properties of undefined (reading 'source')`.
 *
 * On 22 December the office administrator met that as: open an insurer, «نماذج الشركة»,
 * «+ نموذج جديد», pick a line → **the whole page goes blank and the form is not saved.**
 *
 * ## ⚠️ WHY THIS TEST IS ABOUT THE CLIENT AND NOT ABOUT THAT SCREEN
 *
 * A test on `InsurerFormTemplatesPane` would pin one caller. The hole is in the one function
 * every request in this app goes through, and the next endpoint whose contract includes `null`
 * inherits it. ⟶ The assertion is here, where the value is decided.
 *
 * ⛔ AND THE `void` DIRECTION IS ASSERTED TOO. A fix that merely made nullable reads work while
 * breaking the 154 `Promise<void>` handlers would pass half a test; both empty-body shapes — a
 * 204 and a 200 with nothing in it — are driven.
 */

const ORIGINAL_FETCH = globalThis.fetch;

function response(status: number, body: string): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: 'OK',
    text: () => Promise.resolve(body),
  } as unknown as Response;
}

describe('apiFetch — an absent body', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    globalThis.fetch = ORIGINAL_FETCH;
    vi.unstubAllEnvs();
  });

  it('🔴 resolves a 200 with an EMPTY body to null — the A8 crash', async () => {
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(response(200, '')),
    ) as unknown as typeof fetch;
    const { apiGet } = await import('../lib/auth/api-client');

    const answer = await apiGet<{ source: string } | null>('/anything');

    // The assertion the screen actually makes.
    expect(answer === null).toBe(true);
    // ⚠️ AND THE NEGATIVE, which is what made the old behaviour pass review: `== null` was
    // always true, so only the STRICT comparison tells the two apart.
    expect(answer).not.toBeUndefined();
  });

  it('🔴 resolves a 204 to null too — the same wire shape from a different status', async () => {
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(response(204, '')),
    ) as unknown as typeof fetch;
    const { apiGet } = await import('../lib/auth/api-client');

    expect(await apiGet<unknown>('/anything') === null).toBe(true);
  });

  it('⚠️ a body of only whitespace is an absent body — a proxy may send a newline', async () => {
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(response(200, '\n  ')),
    ) as unknown as typeof fetch;
    const { apiGet } = await import('../lib/auth/api-client');

    expect(await apiGet<unknown>('/anything') === null).toBe(true);
  });

  it('⛔ a real body is still parsed — the fix must not swallow an answer', async () => {
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(response(200, '{"source":"OFFICE"}')),
    ) as unknown as typeof fetch;
    const { apiGet } = await import('../lib/auth/api-client');

    expect(await apiGet<{ source: string }>('/anything')).toEqual({
      source: 'OFFICE',
    });
  });

  it('⛔ and a JSON `null` body — the shape a correct server WOULD send — is null, not a crash', async () => {
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(response(200, 'null')),
    ) as unknown as typeof fetch;
    const { apiGet } = await import('../lib/auth/api-client');

    expect(await apiGet<unknown>('/anything')).toBeNull();
  });
});
