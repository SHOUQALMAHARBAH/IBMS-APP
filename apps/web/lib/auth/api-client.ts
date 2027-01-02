// Part 10.1 — talks to apps/api's auth module. The refresh token lives in an
// httpOnly cookie (never touched here); the access token is held in memory
// only (never localStorage — see ibms-brain meta/designs, XSS-resistant
// token strategy) and re-issued transparently via a single silent-refresh
// retry on a 401.

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    /**
     * The per-FIELD complaints, when this came from the validation pipe.
     *
     * Kept on the error so a developer still has them in the console and the network tab, and
     * deliberately NOT part of `message` for a screen to render — see `isFieldValidationError`.
     */
    public readonly fieldMessages?: readonly string[],
    /**
     * The refusal body as the server sent it.
     *
     * A domain refusal may carry facts beside its `code` — DECISION 157 ruling 1 sends the
     * opportunity's status with `OPPORTUNITY_NOT_OPEN_FOR_RFQ`, so a screen can name the stage
     * in Arabic rather than parsing the server's English sentence. The whole body is carried
     * rather than a named field per refusal: this client knows nothing about any one domain,
     * and the alternative is a new parameter every time a refusal learns to say more.
     *
     * ⛔ A screen reads a FIELD of this, never the `message`. Matching on prose makes a
     * sentence a wire format.
     */
    public readonly details?: Readonly<Record<string, unknown>>,
  ) {
    super(message);
  }
}

/**
 * True when a 4xx is the validation pipe complaining about a FIELD, not the domain refusing an act.
 *
 * ## Why this can be answered exactly rather than guessed
 *
 * Nest's `ValidationPipe` is the only thing in this api that returns `message` as an ARRAY —
 * `["customerId must be a UUID"]`. Every domain refusal is a `throw new
 * UnprocessableEntityException('…')` and so a STRING. So the shape of the body IS the
 * discriminator, and no message text has to be pattern-matched.
 *
 * ## Why it matters
 *
 * The owner's walk, on `/complaints`: «وبتطلع هاي الرسالة customerId must be a UUID». That text
 * is framework output naming OUR OWN COLUMN, in English, on an Arabic-first screen — it breaks the
 * standing rule that a label never names a column (owner decision 21) and her rule that no raw
 * validator text may surface as UI copy. It also only ever appears when the WEB sent something
 * invalid, so for a broker it is never actionable: the honest line is the screen's own.
 *
 * ⚠️ AND IT HAS NO CALL SITE TODAY — OWNER DECISION 172, message 62. `actionErrorText` was its one
 * caller and now delegates to `refusalSentence`, which discriminates on the error CODE instead, so
 * nothing needs to ask this question in order to withhold the text. It is KEPT rather than deleted
 * because the LIVE half of the same fact is the `Array.isArray` parse below, which three comments
 * in this file explain by naming this predicate — deleting it would leave those pointing at
 * nothing. ⛔ A screen must not start calling it: a screen that can see the field messages is a
 * screen one edit away from rendering them.
 */
export function isFieldValidationError(err: unknown): boolean {
  return err instanceof ApiError && (err.fieldMessages?.length ?? 0) > 0;
}

/**
 * True when a 403 came from the forced-MFA-enrolment guard rather than from a missing permission.
 *
 * Both arrive as a bare 403 and a screen that guesses picks wrong roughly half the time: a measured
 * first sign-in showed every insurer screen reporting "you do not hold insurer.read" to an
 * administrator who held it and simply had no authenticator paired yet. The API has always said
 * which is which in its `code` field; nothing on the web side was reading it.
 */
export function isMfaEnrolmentError(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    err.status === 403 &&
    err.code === 'MFA_ENROLLMENT_REQUIRED'
  );
}

/**
 * The api's codes that mean «this person may not», as opposed to «not until he does something first».
 *
 * ⛔ A 403 ALONE NEVER MEANS IT. `STEP_UP_REQUIRED` and `MFA_ENROLLMENT_REQUIRED` are 403s too, and
 * reading them as a missing permission told an account that held `planning-export.generate` that it
 * did not. `permission-refusal-by-code.test.ts` fails on a screen that compares the number.
 */
const PERMISSION_REFUSAL_CODES: ReadonlySet<string> = new Set([
  'PERMISSION_IS_NOT_HELD',
  'A15D_DECLARATION_NEEDS_PERMISSION',
  'CLAIM_MEDICAL_PAPER_NEEDS_ITS_CODE',
  'COMPANY_INVITE_IS_THE_OPERATORS',
  'COMPANY_RECORD_IS_FOR_AN_INSURER',
  'GATE_ONLY_FOR_AN_INSURANCE_COMPANY',
  'IMPORT_CORRECTION_NEEDS_CUSTOMER_PERMISSION',
  'NATIONAL_ID_REVEAL_NEEDS_PERMISSION',
  'OFFICE_INVITE_IS_THE_OPERATORS',
  'PERSON_RECORD_NEEDS_ITS_OWN_PERMISSION',
  'PROVIDER_DASHBOARD_IS_THE_OPERATORS',
  'PROVIDER_ONLY_ACT',
  'REGISTERING_AN_ORGANIZATION_IS_THE_OPERATORS',
  'ROLE_SCOPE_EXCLUDES_THIS_LINE',
  'TEAM_PERFORMANCE_IS_A_MANAGERS',
]);

/** True when the api refused for want of a permission — read from its code, never from the number. */
export function isPermissionRefused(err: unknown): boolean {
  return err instanceof ApiError && PERMISSION_REFUSAL_CODES.has(err.code ?? '');
}

/** The code of an act that needs the password again. */
export const STEP_UP_REQUIRED = 'STEP_UP_REQUIRED';

/**
 * Asks the reader for his password and answers whether he confirmed. `StepUpHost` is the one that
 * registers it, so every act behind `@RequireStepUp()` gets the same panel without its screen knowing.
 */
let askForStepUp: (() => Promise<boolean>) | null = null;
let stepUpInFlight: Promise<boolean> | null = null;

export function registerStepUp(ask: (() => Promise<boolean>) | null): void {
  askForStepUp = ask;
}

/** Two acts refused at once are answered by one confirmation. */
async function confirmStepUp(): Promise<boolean> {
  if (!askForStepUp) return false;
  stepUpInFlight ??= askForStepUp();
  try {
    return await stepUpInFlight;
  } finally {
    stepUpInFlight = null;
  }
}

async function rawFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  // NOT for a FormData body. The browser has to set `multipart/form-data` ITSELF, because only it
  // knows the boundary token it generated — stamping `application/json` here makes the server read
  // a multipart payload as JSON and reject it, and the failure looks like a bad file rather than a
  // bad header. This is the first multipart upload the app makes; `apiFetchBlob` above is the same
  // moment for the first binary download.
  if (
    init.body &&
    !(init.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });
}

/**
 * Owner decision 253, ط١٥ — the two things whoever keeps unsaved typing has to hear: the session is over,
 * and a write was accepted. Said from here because every request passes here.
 */
type SessionSignal = 'over' | 'written';
const signalListeners = new Set<(signal: SessionSignal) => void>();

export function onSessionSignal(
  listener: (signal: SessionSignal) => void,
): () => void {
  signalListeners.add(listener);
  return () => signalListeners.delete(listener);
}

function say(signal: SessionSignal): void {
  for (const listener of [...signalListeners]) listener(signal);
}

/** The session is over though nobody pressed «sign out»: an idle screen, or the hard ceiling. */
export function sessionIsOver(): void {
  say('over');
}

/** Requests that save nothing the reader typed. */
const SAVES_NOTHING = /^\/auth\/|^\/papers|search|\/preview/;

// Multiple concurrent 401s should trigger exactly one refresh call, not one
// per failed request — every caller awaits the same in-flight promise.
let refreshInFlight: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  refreshInFlight ??= (async () => {
    try {
      const res = await rawFetch('/auth/refresh', { method: 'POST' });
      if (!res.ok) {
        setAccessToken(null);
        // Said after the caller has had its refusal, so the screen is still there to be read.
        if (res.status === 401) setTimeout(sessionIsOver, 0);
        return false;
      }
      const body = (await res.json()) as { accessToken: string };
      setAccessToken(body.accessToken);
      return true;
    } catch {
      setAccessToken(null);
      return false;
    }
  })();
  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}

async function parseErrorBody(
  res: Response,
): Promise<{ message?: string; code?: string } & Record<string, unknown>> {
  try {
    return (await res.json()) as { message?: string; code?: string } & Record<
      string,
      unknown
    >;
  } catch {
    return {};
  }
}

// Shared by apiFetch and apiFetchBlob: issues the request, retries exactly
// once via a silent refresh on a 401, and throws ApiError on any other
// non-OK response — everything both callers need before they diverge on
// how to parse a successful body (.json() vs. .blob()).
async function fetchWithRetry(
  path: string,
  init: RequestInit,
  options: { skipAuthRetry?: boolean },
): Promise<Response> {
  try {
    return await fetchOnce(path, init, options);
  } catch (err) {
    // The act stopped for a declaration: the shell asks for it, and the SAME request goes again.
    // Once — a second refusal of the retried request is the caller's to show.
    if (await declaredAndMayRetry(err)) return fetchOnce(path, init, options);
    throw err;
  }
}

/**
 * MODULE 16 item 10 — AN ACT STOPPED BECAUSE A POST IS VACANT (CBJ Instructions 9/2026 art. 22/د).
 *
 * Six acts of the office, on a dozen screens, can answer 409 `VACANCY_ACT_NEEDS_DECLARATION`. The
 * window that takes the written reason is one, in the app shell, and it is asked from HERE — the
 * one chokepoint of every request — so no screen knows about it: the screen that pressed «issue»
 * receives the answer of its own request, a moment later than usual.
 *
 * The asker resolves `true` when the declaration was recorded, `false` when the reader turned back
 * or may not declare; then the original refusal reaches the screen, which words it.
 */
export interface ActNeedingDeclaration {
  act: string;
  entity: string;
  entityId: string;
}
type DeclarationAsker = (subject: ActNeedingDeclaration) => Promise<boolean>;

let askForDeclaration: DeclarationAsker | null = null;

/** Mounted once by the shell. Returns the function that takes it down again. */
export function registerDeclarationAsker(asker: DeclarationAsker): () => void {
  askForDeclaration = asker;
  return () => {
    if (askForDeclaration === asker) askForDeclaration = null;
  };
}

async function declaredAndMayRetry(err: unknown): Promise<boolean> {
  if (
    askForDeclaration === null ||
    !(err instanceof ApiError) ||
    err.status !== 409 ||
    err.code !== 'VACANCY_ACT_NEEDS_DECLARATION'
  ) {
    return false;
  }
  const params = err.details?.params as
    | Partial<Record<keyof ActNeedingDeclaration, unknown>>
    | undefined;
  const { act, entity, entityId } = params ?? {};
  if (
    typeof act !== 'string' ||
    typeof entity !== 'string' ||
    typeof entityId !== 'string'
  ) {
    return false;
  }
  return askForDeclaration({ act, entity, entityId });
}

async function fetchOnce(
  path: string,
  init: RequestInit,
  options: { skipAuthRetry?: boolean },
): Promise<Response> {
  let res = await rawFetch(path, init);

  if (
    res.status === 401 &&
    !options.skipAuthRetry &&
    path !== '/auth/refresh'
  ) {
    const refreshed = await tryRefresh();
    if (refreshed) res = await rawFetch(path, init);
  }

  if (!res.ok) {
    let body = await parseErrorBody(res);
    // The act is sent again as it was, so nothing is typed twice.
    if (body.code === STEP_UP_REQUIRED && (await confirmStepUp())) {
      res = await rawFetch(path, init);
      if (res.ok) return res;
      body = await parseErrorBody(res);
    }
    // An ARRAY means the validation pipe; a string means the domain refused. The array is carried
    // separately rather than only joined into `message`, so a screen can decline to render
    // framework text about our own column names at a broker. See `isFieldValidationError`.
    const fieldMessages = Array.isArray(body.message)
      ? body.message.filter((m): m is string => typeof m === 'string')
      : undefined;
    const message = fieldMessages
      ? fieldMessages.join(', ')
      : (body.message ?? res.statusText);
    throw new ApiError(message, res.status, body.code, fieldMessages, body);
  }
  if (init.method && init.method !== 'GET' && !SAVES_NOTHING.test(path))
    say('written');
  return res;
}

/**
 * 🔴 WHAT AN EMPTY RESPONSE BODY MEANS HERE — AND WHY IT IS `null` RATHER THAN `undefined`.
 *
 * ## THE DEFECT THIS LINE IS, measured 2026-12-22 (walk finding A8)
 *
 * NestJS writes NO BODY when a handler returns `null`. On the wire that is indistinguishable
 * from a `Promise<void>` handler, so this function cannot tell them apart and has to pick one
 * value for both. It picked `undefined`.
 *
 * `GET /insurers/:id/form-templates/resolved` legitimately answers `null` — «no form is mapped
 * for this line», which the type `ResolvedOfficeForm` states. The screen then read:
 *
 *     resolved.answer === null ? «none» : resolved.answer.source === 'OFFICE' ? … : …
 *
 * `undefined === null` is **false**, so it fell through to `.source` on `undefined` and
 * `InsurerFormTemplatesPane.tsx:380` threw **Cannot read properties of undefined (reading
 * 'source')** — which React turns into a blank page. The office administrator's form was not
 * saved and the whole screen went down, on the one screen owner decision 204 ruling 2 ordered.
 *
 * ## ⚠️ AND IT IS A CLASS, NOT ONE SCREEN
 *
 * Every endpoint whose contract includes `null` has the same hole, and the correct-looking
 * `x === null` is the spelling that breaks. ⟶ One value, at the one chokepoint: **an absent body
 * resolves to `null`**, so `=== null` is true wherever the contract says it should be.
 *
 * ⛔ NOT FIXED PER CALLER with `?? null`, which leaves the next nullable endpoint to find the
 * same crash, and ⛔ not fixed in the api by making handlers send a JSON `null` — that would
 * change what all 154 `Promise<void>` handlers put on the wire, for the sake of a handful that
 * answer `null`.
 *
 * ⚠️ AND A `void` CALLER IS UNAFFECTED, measured before the change: `apps/web` holds no
 * comparison of an api result against `undefined`. A caller typed `Promise<void>` ignores the
 * value; one typed `Promise<T | null>` is now right for the first time.
 */
const EMPTY_BODY = null;

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  options: { skipAuthRetry?: boolean } = {},
): Promise<T> {
  const res = await fetchWithRetry(path, init, options);
  if (res.status === 204) return EMPTY_BODY as T;
  // An empty body is NOT always a 204. A NestJS handler typed `Promise<void>`
  // under `@HttpCode(200)` answers 200 with nothing in the body — this API has
  // 154 such service methods — and `res.json()` on an empty body throws a
  // SyntaxError. That is not an `ApiError`, so every caller written as
  // `err instanceof ApiError ? err.message : <fallback>` reported its FALLBACK
  // for what was actually a success.
  //
  // On MFA enrolment that fallback is "Invalid code — try again", shown to a
  // user whose correct code had already enabled MFA server-side. Reading the
  // body as text first fixes the whole class at the one chokepoint every
  // request goes through, rather than endpoint by endpoint.
  const text = await res.text();
  if (text.trim().length === 0) return EMPTY_BODY as T;
  return JSON.parse(text) as T;
}

// Part F item #7 — the first binary (non-JSON) download this app makes.
// Same 401-retry-once shape as apiFetch, resolving a Blob instead of a
// JSON body — a generated PDF is never JSON.
export async function apiFetchBlob(
  path: string,
  options: { skipAuthRetry?: boolean } = {},
): Promise<Blob> {
  const res = await fetchWithRetry(path, { method: 'GET' }, options);
  return res.blob();
}

/**
 * `answer: 'file'` — a file that is handed over only with something said first: a written reason,
 * which belongs in a body and never in an address (the address is what a log keeps). It is this
 * helper and not a new one so that the two route measurements, which know a call by its helper's
 * name, read it as the POST it is.
 */
export function apiPost(
  path: string,
  body: unknown,
  options: { answer: 'file' },
): Promise<Blob>;
export function apiPost<T>(
  path: string,
  body?: unknown,
  options?: { skipAuthRetry?: boolean },
): Promise<T>;
export function apiPost<T>(
  path: string,
  body?: unknown,
  options: { skipAuthRetry?: boolean; answer?: 'file' } = {},
): Promise<T | Blob> {
  const init = {
    method: 'POST',
    body: body ? JSON.stringify(body) : undefined,
  };
  if (options.answer === 'file') {
    return fetchWithRetry(path, init, options).then((res) => res.blob());
  }
  return apiFetch<T>(path, init, options);
}

/**
 * A multipart POST — a file plus ordinary form fields.
 *
 * Separate from `apiPost` rather than a branch inside it: the two differ in what they may not do.
 * `apiPost` serialises its body, which would turn a `File` into `{}`, and this one must leave the
 * body untouched so the browser can set the boundary.
 */
export function apiPostFormData<T>(path: string, form: FormData): Promise<T> {
  return apiFetch<T>(path, { method: 'POST', body: form });
}

export function apiGet<T>(
  path: string,
  options?: { skipAuthRetry?: boolean },
): Promise<T> {
  return apiFetch<T>(path, { method: 'GET' }, options);
}

export function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return apiFetch<T>(path, {
    method: 'PUT',
    body: body ? JSON.stringify(body) : undefined,
  });
}

export function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return apiFetch<T>(path, {
    method: 'PATCH',
    body: body ? JSON.stringify(body) : undefined,
  });
}

/**
 * `body` is optional and almost never sent. It exists for a removal that must state its reason
 * in writing — unlinking an insurer's record from its registered company — where the reason is
 * part of the act and belongs in the same request as the act.
 */
export function apiDelete<T>(path: string, body?: unknown): Promise<T> {
  return apiFetch<T>(path, {
    method: 'DELETE',
    body: body ? JSON.stringify(body) : undefined,
  });
}
