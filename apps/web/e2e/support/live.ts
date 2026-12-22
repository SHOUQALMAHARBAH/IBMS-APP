import { expect, request as playwrightRequest, type APIRequestContext, type Page } from '@playwright/test';
import { authenticator } from 'otplib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * 🔴 THE LIVE HARNESS — OWNER DECISION 206 CLAUSES 3 AND 4.
 *
 * ## WHY IT EXISTS, IN ONE PARAGRAPH
 *
 * Message 75 reported «65 of 65 · walk 111 done» and the coordinator then opened the product and
 * found a claims officer who cannot notify a claim, an insurer form whose save drops the page and
 * a home button linking to the page it is on. **Every one of those rows had a capture.** The
 * captures were taken by `shotAuth`, which answers `/auth/me` and every list from a
 * `page.route` fixture — so each proved that a board renders against a payload this repository
 * wrote, and none of them ever opened a browser onto a running api.
 *
 * ⟶ Decision 206: a row is «ready for the walk» when **an act e2e signs in as the role, against
 *   the real api on a from-empty + seed + demo-top-up database, clicks the real control, and
 *   asserts the result a person would see.**
 *
 * ⛔ `check:live-e2e-has-no-fixtures` refuses `page.route` anywhere under `e2e/live/`, in both
 * directions. A fixture inside a live spec is the exact substitution this file exists to end.
 *
 * ## ⚠️ WHY SIGN-IN IS TWO STEPS AND BOTH ARE REAL
 *
 * `seed:demo` leaves each demo account with `mfaEnabled = false` and no credential — the only
 * state `POST /auth/login` accepts — and the global `MfaRequiredGuard` then refuses every
 * subsequent request. So a person's first sign-in enrols an authenticator; these specs do the
 * same thing, with `otplib` standing in for the phone:
 *
 *   1. over the API: log in, `POST /auth/mfa/totp/enroll`, read the secret out of the
 *      `otpauth://` URI, `POST .../verify` with a code computed from it;
 *   2. **in the browser**: `/login`, the real email and password, then the real code box.
 *
 * ⛔ STEP 2 IS NOT SKIPPED BY INJECTING A COOKIE. The refresh token is `httpOnly` and the access
 * token lives in memory, so a forged session would mean reaching into the app's internals — and
 * «signed in as the role the row names» is part of what the row claims. ⚠️ Step 1 is an API call
 * rather than a drive of `/settings/security` because pairing an authenticator is not the act any
 * row is about, and a row's spec must fail for ITS OWN reason.
 *
 * ## ⚠️ THE STACK THIS NEEDS, AND THE REFUSAL WHEN IT IS NOT THERE
 *
 *   `LIVE_API_URL`  the running api (default `http://localhost:4000`)
 *   `LIVE_PASSWORD` the `DEMO_PASSWORD` that database was seeded with
 *
 * ⛔ A MISSING VARIABLE IS A LOUD SKIP, NEVER A PASS. `liveStackOrSkip()` is what every live spec
 * calls first: with no stack the file reports «skipped» by name, so a run with the stack down
 * cannot be read as a green run — which is the failure mode the whole of decision 206 is about.
 */

/** Where the real api answers. */
export const LIVE_API_URL = process.env.LIVE_API_URL ?? 'http://localhost:4000';

/** The demo office whose accounts these specs sign in as. */
export const LIVE_ORG_SLUG = process.env.LIVE_ORG_SLUG ?? 'office-a';

/** The demo actor keys, exactly as `apps/api/scripts/seed-demo-core.ts` writes them. */
export type LiveActor =
  | 'sales'
  | 'placement'
  | 'policyCheck'
  | 'claims'
  | 'finance'
  | 'compliance'
  | 'manager'
  | 'managerApprover'
  | 'admin'
  | 'officeAdmin'
  | 'dpo';

export function liveEmail(actor: LiveActor): string {
  return `demo.${actor}@${LIVE_ORG_SLUG}.ibms.internal`;
}

/**
 * The password that database was seeded with.
 *
 * ⛔ NO DEFAULT AND NO FALLBACK. `seed-demo-core.ts` refuses to run without `DEMO_PASSWORD` for
 * the same reason: a literal here is a credential in the repository, and a default that happens
 * to be wrong produces «sign-in failed» on every live spec, which reads as a product defect.
 */
export function livePassword(): string | undefined {
  const value = process.env.LIVE_PASSWORD?.trim();
  return value ? value : undefined;
}

/**
 * Is the live stack up and configured? Call it in a `test.beforeAll` and SKIP by name if not.
 *
 * ⚠️ IT PINGS THE API rather than trusting the variable. A stale `LIVE_API_URL` pointing at
 * nothing produces a connection error inside the first click, and «ECONNREFUSED» in the middle of
 * an assertion about a side panel is a message nobody reads as «the stack is down».
 */
export async function liveStackReason(): Promise<string | null> {
  if (!livePassword()) {
    return 'LIVE_PASSWORD is not set — the live act e2es need the DEMO_PASSWORD the walk database was seeded with.';
  }
  let ctx: APIRequestContext | undefined;
  try {
    ctx = await playwrightRequest.newContext({ baseURL: LIVE_API_URL });
    const res = await ctx.get('/health', { timeout: 5_000 });
    if (!res.ok()) return `the api at ${LIVE_API_URL} answered ${res.status()} on /health.`;
    return null;
  } catch (err) {
    return `the api at ${LIVE_API_URL} is not answering (${String(err).slice(0, 120)}).`;
  } finally {
    await ctx?.dispose();
  }
}

/** The TOTP secret out of an `otpauth://totp/...?secret=XXXX&...` URI. */
function secretFromUri(otpAuthUri: string): string {
  const secret = new URL(otpAuthUri).searchParams.get('secret');
  if (!secret) {
    throw new Error(
      `the enrolment response's otpauth URI carries no secret: ${otpAuthUri}`,
    );
  }
  return secret;
}

/**
 * Make sure this account has a paired authenticator, and hand back its secret.
 *
 * ⚠️ IDEMPOTENT ACROSS SPECS. Several live specs sign in as the same actor, and the second one
 * meets an account that is already enrolled — `POST /auth/login` then answers `mfaRequired`
 * instead of a session, and there is no way to recover the secret from the server (it is
 * encrypted at rest). ⟶ So the secret this run created is cached, per actor, where every spec
 * file can read it:
 *
 * ## THE CACHE
 * 🔴 ON DISK, NOT IN MEMORY — AND THE IN-MEMORY VERSION FAILED ON ITS FIRST MULTI-FILE RUN.
 *
 * A module-level `Map` looks right and is not: **Playwright gives each SPEC FILE its own module
 * registry**, even with `--workers=1`. So `financial-dashboard.live.spec.ts` enrolled
 * `demo.manager`, `retention-disposal.live.spec.ts` started with an empty map, asked again, and
 * met its own error message — «already enrolled with a secret this run cannot recover».
 *
 * ⟶ One JSON file for the run. ⚠️ Under `test-results/`, and that is the LIFETIME argument rather
 *   than a convenience: Playwright clears that directory at the start of every run, and
 *   `scripts/live-e2e.sh` runs `demo:release` immediately before — so the cache is empty exactly
 *   when every account's second factor has just been cleared, and never stale.
 *
 * ⛔ IT IS NOT A CREDENTIAL STORE. The value is a TOTP secret this test created, for a demo
 * account on a throwaway database, which `demo:release` deletes on the next run.
 */
const SECRET_CACHE = 'test-results/live-secrets.json';

function readSecrets(): Record<string, string> {
  try {
    return JSON.parse(readFileSync(SECRET_CACHE, 'utf8')) as Record<string, string>;
  } catch {
    /* No file yet, or a half-written one from a killed run — either way, enrol again. */
    return {};
  }
}

function rememberSecret(actor: string, secret: string): void {
  const all = { ...readSecrets(), [actor]: secret };
  mkdirSync(dirname(SECRET_CACHE), { recursive: true });
  writeFileSync(SECRET_CACHE, JSON.stringify(all), 'utf8');
}

export async function ensureEnrolled(actor: LiveActor): Promise<string> {
  const cached = readSecrets()[actor];
  if (cached) return cached;

  const password = livePassword();
  if (!password) throw new Error('LIVE_PASSWORD is not set.');
  const email = liveEmail(actor);
  const ctx = await playwrightRequest.newContext({ baseURL: LIVE_API_URL });
  try {
    const login = await ctx.post('/auth/login', { data: { email, password } });
    const body = (await login.json()) as {
      accessToken?: string;
      mfaRequired?: boolean;
      mfaChallengeToken?: string;
    };
    if (!body.accessToken) {
      throw new Error(
        `${email} is already enrolled with a secret this run cannot recover ` +
          `(login answered ${JSON.stringify(body).slice(0, 120)}). Re-run ` +
          '`npm run demo:release -w api` against the walk database, which clears every demo ' +
          "account's second factor, and run the live specs again.",
      );
    }
    const auth = { Authorization: `Bearer ${body.accessToken}` };
    const enrol = await ctx.post('/auth/mfa/totp/enroll', { headers: auth });
    expect(
      enrol.ok(),
      `POST /auth/mfa/totp/enroll for ${email} answered ${enrol.status()}`,
    ).toBe(true);
    const { credentialId, otpAuthUri } = (await enrol.json()) as {
      credentialId: string;
      otpAuthUri: string;
    };
    const secret = secretFromUri(otpAuthUri);
    const verify = await ctx.post('/auth/mfa/totp/enroll/verify', {
      headers: auth,
      data: { credentialId, code: authenticator.generate(secret) },
    });
    expect(
      verify.ok(),
      `POST /auth/mfa/totp/enroll/verify for ${email} answered ${verify.status()}`,
    ).toBe(true);
    rememberSecret(actor, secret);
    return secret;
  } finally {
    await ctx.dispose();
  }
}

/**
 * Sign this page in as a demo actor, through the real sign-in screen, in Arabic.
 *
 * ⚠️ THE LANGUAGE IS SET BEFORE THE FIRST PAINT. Every finding this message answers was read in
 * the Arabic UI, and a spec asserting an English string would be asserting a screen nobody uses.
 */
export async function signInLive(
  page: Page,
  actor: LiveActor,
  options: { language?: 'AR' | 'EN'; theme?: 'light' | 'dark' } = {},
): Promise<void> {
  const language = options.language ?? 'AR';
  const theme = options.theme ?? 'light';
  const password = livePassword();
  if (!password) throw new Error('LIVE_PASSWORD is not set.');

  const secret = await ensureEnrolled(actor);

  await page.addInitScript(
    ([lang, stored]) => {
      try {
        window.localStorage.setItem('ibms.language', lang);
        window.localStorage.setItem('ibms.theme', stored);
      } catch {
        /* a context with no storage still gets the emulated scheme */
      }
    },
    [language, theme] as const,
  );
  await page.emulateMedia({ colorScheme: theme });

  await page.goto('/login');
  await page.getByLabel(/.*/).first().waitFor({ state: 'visible' });
  await page.locator('input[name="email"], input[type="email"]').first().fill(liveEmail(actor));
  await page.locator('input[type="password"]').first().fill(password);
  await page.locator('button[type="submit"]').first().click();

  /*
   * ⚠️ THE CODE IS GENERATED AFTER THE BOX APPEARS, not before the click. A TOTP step is 30
   * seconds wide and the password round trip can land on the far side of a boundary — a code
   * minted first is the recorded flake, and it fails as «invalid code», which reads like the
   * defect walk finding A0 is about rather than like a slow test.
   */
  const code = page.locator('input[name="code"], input[autocomplete="one-time-code"]').first();
  await code.waitFor({ state: 'visible', timeout: 15_000 });
  await code.fill(authenticator.generate(secret));
  await page.locator('button[type="submit"]').first().click();

  /*
   * ⛔ THE ASSERTION IS THAT THE SHELL IS UP, not merely that the URL changed. A failed sign-in
   * leaves the reader on `/login` with a sentence, and `waitForURL('/')` would pass on a redirect
   * that happened for a different reason.
   */
  await expect(page.locator('[data-app-shell], main').first()).toBeVisible({
    timeout: 20_000,
  });
  await expect(page).toHaveURL(/\/(\?.*)?$/);
}

/**
 * Wait for the screen to stop moving: no in-flight request, no skeleton, no pending transition.
 *
 * ⚠️ A LIVE SCREEN IS SLOWER THAN A ROUTED ONE and a fixture harness's timings do not carry.
 * ⛔ Not `waitForTimeout`: a sleep that is long enough today is a flake on a busier machine, and
 * one that is too short fails as a missing element.
 */
export async function settleLive(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await expect(page.locator('[data-skeleton], [aria-busy="true"]')).toHaveCount(0, {
    timeout: 20_000,
  });
}
