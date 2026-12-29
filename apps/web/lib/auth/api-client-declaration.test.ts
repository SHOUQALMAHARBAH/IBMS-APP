import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  apiFetchBlob,
  apiPost,
  apiPostFormData,
  registerDeclarationAsker,
  registerStepUp,
} from './api-client';

/*
 * MODULE 16 item 10 — the act stopped for a declaration is sent again, ONCE, and only when the
 * window says a declaration was recorded. The window itself is `e2e/module-16-office.spec.ts`.
 */

const SUBJECT = { act: 'policy.issue', entity: 'Policy', entityId: 'p-1' };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const stopped = (params: unknown = SUBJECT) =>
  json(409, {
    statusCode: 409,
    code: 'VACANCY_ACT_NEEDS_DECLARATION',
    message: 'x',
    params,
  });

const fetchMock = vi.fn<typeof fetch>();
let unregister: (() => void) | null = null;

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  unregister?.();
  unregister = null;
  vi.unstubAllGlobals();
});

describe('an act stopped while a post is vacant', () => {
  it('asks once with the subject of the refusal, repeats the same request, and answers it', async () => {
    const asker = vi.fn().mockResolvedValue(true);
    unregister = registerDeclarationAsker(asker);
    fetchMock
      .mockResolvedValueOnce(stopped())
      .mockResolvedValueOnce(json(200, { id: 'done' }));

    await expect(apiPost('/policies/p-1/issue', { a: 1 })).resolves.toEqual({
      id: 'done',
    });
    expect(asker).toHaveBeenCalledExactlyOnceWith(SUBJECT);
    const [first, second] = fetchMock.mock.calls;
    expect(second[0]).toBe(first[0]);
    expect(second[1]?.method).toBe('POST');
    expect(second[1]?.body).toBe(first[1]?.body);
  });

  it('turned back: the original refusal, and nothing is sent again', async () => {
    unregister = registerDeclarationAsker(() => Promise.resolve(false));
    fetchMock.mockResolvedValueOnce(stopped());
    await expect(apiPost('/x', {})).rejects.toMatchObject({
      status: 409,
      code: 'VACANCY_ACT_NEEDS_DECLARATION',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('never asks twice for one request: a second stop reaches the caller', async () => {
    const asker = vi.fn().mockResolvedValue(true);
    unregister = registerDeclarationAsker(asker);
    fetchMock.mockImplementation(() => Promise.resolve(stopped()));
    await expect(apiPost('/x', {})).rejects.toBeInstanceOf(ApiError);
    expect(asker).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['another refusal', () => json(409, { code: 'SOMETHING_ELSE', params: SUBJECT })],
    ['a stop that names no record', () => stopped({ act: 'policy.issue' })],
    ['a stop with no params', () => stopped(null)],
  ])('does not ask for %s', async (_name, answer) => {
    const asker = vi.fn().mockResolvedValue(true);
    unregister = registerDeclarationAsker(asker);
    fetchMock.mockResolvedValueOnce(answer());
    await expect(apiPost('/x', {})).rejects.toBeInstanceOf(ApiError);
    expect(asker).not.toHaveBeenCalled();
  });

  it('with no window mounted the refusal is the caller’s, as before', async () => {
    fetchMock.mockResolvedValueOnce(stopped());
    await expect(apiPost('/x', {})).rejects.toMatchObject({ status: 409 });
  });

  it('repeats an upload with its file, and a paper that is downloaded', async () => {
    unregister = registerDeclarationAsker(() => Promise.resolve(true));
    const form = new FormData();
    form.append('file', new Blob(['x']), 'a.pdf');
    fetchMock
      .mockResolvedValueOnce(stopped())
      .mockResolvedValueOnce(json(200, { ok: true }));
    await expect(apiPostFormData('/x', form)).resolves.toEqual({ ok: true });
    expect(fetchMock.mock.calls[1][1]?.body).toBe(form);

    fetchMock
      .mockResolvedValueOnce(stopped())
      .mockResolvedValueOnce(new Response('pdf', { status: 200 }));
    await expect(apiFetchBlob('/paper')).resolves.toBeDefined();
  });

  it('an expired session renewed for the retried act is still today’s one renewal', async () => {
    unregister = registerDeclarationAsker(() => Promise.resolve(true));
    fetchMock
      .mockResolvedValueOnce(stopped())
      .mockResolvedValueOnce(json(401, {}))
      .mockResolvedValueOnce(json(200, { accessToken: 't' }))
      .mockResolvedValueOnce(json(200, { id: 'done' }));
    await expect(apiPost('/x', {})).resolves.toEqual({ id: 'done' });
    expect(fetchMock.mock.calls[2][0]).toContain('/auth/refresh');
  });
});

/*
 * MODULE 11 — an approval of an erasure from a session older than the office's limit was refused with
 * no way on. The proof is asked for in one place; the window is `e2e/module-11-rights.spec.ts`.
 */
describe('an act stopped because the proof of who is asking is old', () => {
  const old = () =>
    json(403, { statusCode: 403, code: 'STEP_UP_REQUIRED', message: 'x' });

  it('asks once, repeats the same request, and answers it', async () => {
    const asker = vi.fn().mockResolvedValue(true);
    registerStepUp(asker);
    unregister = () => registerStepUp(null);
    fetchMock
      .mockResolvedValueOnce(old())
      .mockResolvedValueOnce(json(200, { id: 'done' }));
    await expect(apiPost('/x', { a: 1 })).resolves.toEqual({ id: 'done' });
    expect(asker).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[1][1]?.body).toBe(
      fetchMock.mock.calls[0][1]?.body,
    );
  });

  it('turned back: the refusal is the screen’s, and nothing is sent again', async () => {
    registerStepUp(() => Promise.resolve(false));
    unregister = () => registerStepUp(null);
    fetchMock.mockResolvedValueOnce(old());
    await expect(apiPost('/x', {})).rejects.toMatchObject({
      status: 403,
      code: 'STEP_UP_REQUIRED',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('a missing permission is not a missing proof', async () => {
    const asker = vi.fn().mockResolvedValue(true);
    registerStepUp(asker);
    unregister = () => registerStepUp(null);
    fetchMock.mockResolvedValueOnce(json(403, { code: 'FORBIDDEN' }));
    await expect(apiPost('/x', {})).rejects.toMatchObject({ status: 403 });
    expect(asker).not.toHaveBeenCalled();
  });
});
