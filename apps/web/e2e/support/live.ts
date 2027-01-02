import {
  expect,
  request as playwrightRequest,
  type APIRequestContext,
  type Page,
} from '@playwright/test';
import { authenticator } from 'otplib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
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
  | 'dpo'
  /* MODULE 19 — the two working accounts of a DEMO INSURANCE COMPANY, written by
     `apps/api/scripts/seed-demo-insurer-companies.ts`. Pass the company's slug as `orgSlug`:
     `signInLive(page, 'underwriter', { orgSlug: LIVE_COMPANY_ONE })`. */
  | 'underwriter'
  | 'approver';

/**
 * 🔴 THE PROVIDER OPERATOR, WHICH IS NOT A `demo.` ACCOUNT AND HAS NO SEEDED PASSWORD.
 *
 * `db:seed` writes `operator@ibms.local` deliberately WITHOUT a usable one — its own line reads
 * «Sign in by requesting a password reset for that address — nothing here knows a password». So
 * the rows that need a provider screen (`/provider-legal-values`, walk findings O4 and O5) cannot
 * use `signInLive`.
 *
 * ⟶ `signInProviderLive` walks the product's OWN first-sign-in flow instead. ⚠️ That is more
 *   faithful than a seeded password, not less: it is exactly what a real operator does on day
 *   one, and `docs/first-run.md` §٧ describes it.
 */
export const PROVIDER_OPERATOR_EMAIL = 'operator@ibms.local';

/**
 * 🔴 THE SECOND DEMO OFFICE — AND AN ACT e2e SOMETIMES HAS TO SIGN IN THERE. Walk finding P1.
 *
 * ⚠️ MEASURED on the walk database: the demo seeder's halted-chain plan promises TWO opportunities
 * per office sitting at `NEEDS_CONFIRMED`, and office A has **none** while office B has exactly two
 * — office A's full pipelines consumed its run and its halt loop never produced them. ⟶ So the one
 * state walk finding P1 is about exists in office B and nowhere else on this database.
 *
 * ⛔ IT IS NOT A WORKAROUND FOR A CODE DEFECT. The scope fix is proved wherever the data is; what
 * this chooses is WHICH OFFICE a spec looks in, which is a property of the seed rather than of the
 * product. ⚠️ And a spec that uses it must SAY SO — reading office B while describing office A is
 * the kind of quiet substitution this whole message exists to stop.
 */
export const LIVE_ORG_SLUG_B = 'office-b';

/**
 * 🔴 OWNER DECISION 220 — THE THIRD DEMO OFFICE, AND IT IS THE ONE A WALK SIGNS IN TO ONCE.
 *
 * «بدل ما ادخل ع ال 9 حسابات بدخل ع حساب واحد و حساب الوفيس ادمن». Office C has exactly two
 * accounts — `manager`, holding every code a brokerage office may hold, and `officeAdmin` — and it
 * has DECLARED the combined duty-segregation mode, so that one person lawfully records AND
 * approves, with each such act recorded with its reason.
 *
 * ⚠️ A SPEC THAT USES IT MUST SAY SO, exactly as `LIVE_ORG_SLUG_B`'s note requires: offices A and
 * B are where «what each role sees» and «the separation between two people» are tried (ruling 4),
 * and reading office C while describing one of them would be the substitution that note exists to
 * stop. ⛔ Office C proves the OPPOSITE property — that one account reaches everything.
 */
export const LIVE_ORG_SLUG_C = 'office-c';

/**
 * MODULE 15, «left from module 13» item 8 — the fourth demo office, whose licence is suspended.
 * One account, `manager`, on the role derived from the catalogue.
 */
export const LIVE_ORG_SLUG_D = 'office-d';

/**
 * MODULE 19 — THE TWO FICTIONAL DEMO INSURANCE COMPANIES, linked to an insurer record in each
 * demo office so a request for quotes can reach them through the portal.
 *
 *   ONE — prices and approves with TWO persons (`underwriter` prepares, `approver` approves).
 *   TWO — one person does both: `approver` holds the prepare AND the approve code, and that
 *         company has declared that the same person may approve.
 *
 * Their accounts carry the same `DEMO_PASSWORD` as the offices', which is how `signInLive`
 * reaches them with no second credential.
 */
export const LIVE_COMPANY_ONE = 'demo-insurer-one';
export const LIVE_COMPANY_TWO = 'demo-insurer-two';
/**
 * THE THIRD — registered, with its accounts, and linked to NO office's record by the seed. An
 * office links its own record to it on the insurer's file, which is the act of «what was left»
 * item 1.
 */
export const LIVE_COMPANY_THREE = 'demo-insurer-three';

export function liveEmail(
  actor: LiveActor,
  orgSlug: string = LIVE_ORG_SLUG,
): string {
  return `demo.${actor}@${orgSlug}.ibms.internal`;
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
    if (!res.ok())
      return `the api at ${LIVE_API_URL} answered ${res.status()} on /health.`;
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
    return JSON.parse(readFileSync(SECRET_CACHE, 'utf8')) as Record<
      string,
      string
    >;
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

/** One TOTP step, in seconds — the api's own `TOTP_STEP_SECONDS`. */
const STEP_SECONDS = 30;

/** Which step this run has already spent for each actor. Beside the secrets, same lifetime. */
const SPENT_CACHE = 'test-results/live-spent-steps.json';

function readSpent(): Record<string, number> {
  try {
    return JSON.parse(readFileSync(SPENT_CACHE, 'utf8')) as Record<
      string,
      number
    >;
  } catch {
    return {};
  }
}

/**
 * 🔴 A CODE FROM A STEP THIS RUN HAS NOT SPENT — AND THE REPLAY GUARD IS WHY.
 *
 * ## What broke, and why it is the product being RIGHT
 *
 * Walk finding A0 made the api refuse a TOTP code whose time-step has already been accepted
 * (RFC 6238 §5.2). The harness then failed on every actor: `ensureEnrolled` spends a code to
 * VERIFY the enrolment, and `signInLive` generates another one milliseconds later — the same
 * 30-second step, so the same six digits, correctly refused as a replay.
 *
 * ⛔ THE FIX IS NOT TO WEAKEN THE GUARD, and it is not a `waitForTimeout(30_000)` per sign-in
 * either (ten sign-ins would add five minutes to the run). ⟶ The harness does what a person's
 * authenticator does: it presents the code for the NEXT step it has not spent. The api's ±1
 * window accepts it, and its step is strictly greater than the last one spent.
 *
 * ⚠️ AND IT WAITS WHEN IT HAS RUN OUT OF WINDOW. Four sign-ins inside one 30-second step would
 * need steps n+1 … n+4, and the api accepts only up to n+1 — so once the next unspent step is
 * beyond the window, the harness sleeps until the wall clock reaches it. In practice that is one
 * short wait every half minute of signing in, rather than a sleep per sign-in.
 */
export async function nextUnspentCode(
  /* The CREDENTIAL's key, not the role: `demo.placement` exists once per office and each has its
     own credential and its own last-accepted step. See `ensureEnrolled`'s `cacheKey`. */
  actor: string,
  secret: string,
): Promise<string> {
  const spent = readSpent();
  const want = Math.max(
    Math.floor(Date.now() / 1000 / STEP_SECONDS),
    (spent[actor] ?? -1) + 1,
  );
  /*
   * ⚠️ THE WAIT IS HERE, AFTER `want` IS KNOWN — and the first version put it in a separate
   * function called BEFORE this one, where it could only read the PREVIOUS step. It therefore
   * waited for a window that had already opened and let the real one be presented early, which
   * the api refused; two of ten specs failed on `toHaveURL` with no explanation of why.
   *
   * The api accepts `now - 1 … now + 1`, so `want` becomes presentable once `now >= want - 1`.
   */
  for (;;) {
    if (Math.floor(Date.now() / 1000 / STEP_SECONDS) >= want - 1) break;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  mkdirSync(dirname(SPENT_CACHE), { recursive: true });
  writeFileSync(
    SPENT_CACHE,
    JSON.stringify({ ...readSpent(), [actor]: want }),
    'utf8',
  );
  return authenticator
    .clone({ step: STEP_SECONDS, epoch: want * STEP_SECONDS * 1000 })
    .generate(secret);
}

/**
 * 🔴 WHAT PASSWORD THIS ACCOUNT HAS FOR THIS RUN — the seeded one, or the one we had to set.
 *
 * `livePassword()` is what `walk-and-live.sh` generated and seeded with, and on a database this
 * run rebuilt it is always right. ⚠️ On a walk database that OUTLIVED its run it is always wrong,
 * and no amount of re-running recovers it: the value died with the process that made it.
 *
 * ⟶ A recovered password is cached under `<key>.password`, and once one exists it WINS — both for
 *   the api calls here and for the browser form in `signInLive`, which must type the same value.
 */
export async function passwordFor(cacheKey: string): Promise<string> {
  const recovered = readSecrets()[`${cacheKey}.password`];
  if (recovered) return recovered;
  const seeded = livePassword();
  if (!seeded) throw new Error('LIVE_PASSWORD is not set.');
  return seeded;
}

export async function ensureEnrolled(
  actor: LiveActor,
  orgSlug: string = LIVE_ORG_SLUG,
): Promise<string> {
  /* ⚠️ THE CACHE KEY CARRIES THE OFFICE. `demo.placement@office-a` and `demo.placement@office-b`
     are two accounts with two credentials — `User.email` is unique PER ORGANIZATION — so keying on
     the actor alone would hand office B's sign-in office A's secret and read as a wrong code. */
  const cacheKey = orgSlug === LIVE_ORG_SLUG ? actor : `${actor}@${orgSlug}`;
  const cached = readSecrets()[cacheKey];
  if (cached) return cached;

  const email = liveEmail(actor, orgSlug);
  let password = await passwordFor(cacheKey);
  const ctx = await playwrightRequest.newContext({ baseURL: LIVE_API_URL });
  try {
    let login = await ctx.post('/auth/login', { data: { email, password } });
    let body = (await login.json()) as {
      accessToken?: string;
      mfaRequired?: boolean;
      mfaChallengeToken?: string;
      code?: string;
      message?: string;
    };
    /*
     * 🔴 THE CREDENTIAL ITSELF WAS REFUSED — SO THE DATABASE OUTLIVED THE PASSWORD IT WAS SEEDED
     * WITH, AND THAT IS RECOVERABLE RATHER THAN FATAL.
     *
     * ⚠️ NARROW ON PURPOSE, AND THE SHAPE WAS READ OUT OF THE API RATHER THAN GUESSED. A first
     * draft tested `code === 'INVALID_CREDENTIALS'`, which appears NOWHERE in `apps/api/src` — so
     * the branch would never have fired and the fallback would have looked built and been dead.
     *
     * A wrong password is `UnauthorizedException('Invalid email or password')`: a 401 carrying a
     * MESSAGE and NO `code`. And that absence is the discriminator — every refusal that carries a
     * code is about something other than the credential (`ACCOUNT_TEMPORARILY_LOCKED`,
     * `ORGANIZATION_NOT_ACTIVE`, the session family). ⛔ Each of those is a real finding, and
     * resetting a password on any refusal would hide every one of them behind a harness that
     * quietly repaired itself.
     *
     * ⟶ One attempt, through the product's own reset flow, then the same login again. If the
     *   second is refused too, the error below reports what the api actually said.
     */
    if (
      !body.accessToken &&
      login.status() === 401 &&
      body.code === undefined &&
      body.message === 'Invalid email or password'
    ) {
      password = await setPasswordViaResetFlow(
        email,
        `${cacheKey}.password`,
        'The walk database was seeded by an earlier run whose throwaway password died with it — ' +
          'by design, since it is never written to a file.',
      );
      login = await ctx.post('/auth/login', { data: { email, password } });
      body = (await login.json()) as {
        accessToken?: string;
        mfaRequired?: boolean;
        mfaChallengeToken?: string;
      };
    }
    if (!body.accessToken) {
      /*
       * ⚠️ THE MESSAGE NAMES WHAT THE API ACTUALLY SAID, AND IT USED NOT TO. Its one sentence was
       * «already enrolled with a secret this run cannot recover», which is ONE cause among
       * several — and when a sibling spec deactivated an office, this reported an enrolment
       * problem for an account whose organization had been switched off. The body was in the
       * message, which is how it was diagnosed; the leading sentence was still wrong.
       */
      const refusal = (body as { code?: string }).code;
      if (refusal) {
        throw new Error(
          `${email} could not sign in: the api answered ${refusal}. ` +
            `Full body: ${JSON.stringify(body).slice(0, 200)}. ` +
            'This is NOT an enrolment problem — read the code before re-running a release script.',
        );
      }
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
    rememberSecret(cacheKey, secret);
    /* ⚠️ THROUGH `nextUnspentCode`, so the enrolment's own code is RECORDED as spent. Without
       that the first browser sign-in a moment later presents the same step and the api refuses
       it as a replay — which is walk finding A0's guard doing exactly its job. */
    const verify = await ctx.post('/auth/mfa/totp/enroll/verify', {
      headers: auth,
      data: { credentialId, code: await nextUnspentCode(cacheKey, secret) },
    });
    expect(
      verify.ok(),
      `POST /auth/mfa/totp/enroll/verify for ${email} answered ${verify.status()}`,
    ).toBe(true);
    return secret;
  } finally {
    await ctx.dispose();
  }
}

/** One sign-in serves an actor's calls for a few minutes, as one person's working session does. */
const KEPT_FOR_MS = 4 * 60_000;
const keptSessions = new Map<string, { bearer: string; at: number }>();

/**
 * 🔴 A REAL ACCESS TOKEN FOR THIS ACTOR, THROUGH THE PRODUCT'S OWN TWO-STEP SIGN-IN.
 *
 * ## WHY AN ACT e2e NEEDS ONE
 *
 * The sharpest class of defect this message has met is a control hidden on a screen in front of a
 * route that still answers — walk finding K2 was the inverse (a control missing in front of a route
 * that refused for a reason nobody had read), and the permission half of S7 is exactly the shape
 * where «the button is not there» proves nothing on its own.
 *
 * ⛔ AND `page.request` CANNOT DO IT. `api-client.ts` keeps the access token IN MEMORY — «never
 * localStorage … XSS-resistant» — and sends it as a `Bearer` header; the browser context carries
 * only the refresh cookie. So a `page.request.post` arrives with no access token at all and
 * answers **401**, which says nothing about whether the reader holds the permission. My first
 * draft asserted 403 against exactly that and read as «the route is open».
 *
 * ⟶ So this signs in the way the product does: password, then the TOTP challenge, and hands back
 *   the token the api issued. ⚠️ Through `nextUnspentCode`, because walk finding A0's replay guard
 *   refuses a step already spent — including one spent by this same harness a moment earlier.
 */
export async function liveAccessToken(
  actor: LiveActor,
  orgSlug: string = LIVE_ORG_SLUG,
): Promise<string> {
  const who = `${actor}@${orgSlug}`;
  const kept = keptSessions.get(who);
  if (kept && Date.now() - kept.at < KEPT_FOR_MS) {
    // ⚠️ ASKED BEFORE IT IS USED: an act may have ended the session, or changed the account.
    const still = await fetch(`${LIVE_API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${kept.bearer}` },
    });
    if (still.ok) return kept.bearer;
  }
  const bearer = await signInForToken(actor, orgSlug);
  keptSessions.set(who, { bearer, at: Date.now() });
  return bearer;
}

async function signInForToken(
  actor: LiveActor,
  orgSlug: string,
): Promise<string> {
  /*
   * ⚠️ ENROL FIRST, THEN READ THE PASSWORD — the same order `signInLive` keeps, and for the
   * same reason: `ensureEnrolled` is what discovers that the seeded value is refused and sets a
   * new one. 🔴 A first draft of the recovery fixed `signInLive` and left this one reading
   * `livePassword()` before it, and the live run said so by name: «demo.sales@office-a… was
   * neither issued a token nor challenged: {"message":"Invalid email or password"}» — a refusal
   * about the CREDENTIAL reported as a refusal about the CHALLENGE, one step later.
   */
  const secret = await ensureEnrolled(actor, orgSlug);
  const cacheKey = orgSlug === LIVE_ORG_SLUG ? actor : `${actor}@${orgSlug}`;
  const password = await passwordFor(cacheKey);
  const email = liveEmail(actor, orgSlug);

  const ctx = await playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    // A kept socket the api has just closed answers the next call with ECONNRESET.
    extraHTTPHeaders: { Connection: 'close' },
  });
  try {
    const login = await ctx.post('/auth/login', { data: { email, password } });
    const first = (await login.json()) as {
      accessToken?: string;
      mfaChallengeToken?: string;
    };
    /* An account with no second factor yet is issued a token outright — a real state, not a bug. */
    if (first.accessToken) return first.accessToken;
    if (!first.mfaChallengeToken) {
      throw new Error(
        `${email} was neither issued a token nor challenged: ${JSON.stringify(first).slice(0, 160)}`,
      );
    }
    const verified = await ctx.post('/auth/mfa/totp/challenge/verify', {
      data: {
        mfaChallengeToken: first.mfaChallengeToken,
        code: await nextUnspentCode(cacheKey, secret),
      },
    });
    const second = (await verified.json()) as { accessToken?: string };
    if (!second.accessToken) {
      throw new Error(
        `the TOTP challenge for ${email} answered ${verified.status()}: ${JSON.stringify(second).slice(0, 160)}`,
      );
    }
    return second.accessToken;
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
  options: {
    language?: 'AR' | 'EN';
    theme?: 'light' | 'dark';
    /**
     * Which demo office to sign in to. Defaults to office A.
     *
     * ⚠️ PASS IT ONLY WITH A REASON WRITTEN BESIDE IT — see `LIVE_ORG_SLUG_B`. Reading the second
     * office while describing the first is the quiet substitution this message exists to stop.
     */
    orgSlug?: string;
  } = {},
): Promise<void> {
  const language = options.language ?? 'AR';
  const theme = options.theme ?? 'light';

  const orgSlug = options.orgSlug ?? LIVE_ORG_SLUG;
  /* ⚠️ ENROL FIRST, THEN READ THE PASSWORD. `ensureEnrolled` is what discovers that the seeded
     value is refused and sets a new one, so reading the password before it would type the dead
     value into the form and fail on the step AFTER the one that was wrong. */
  const secret = await ensureEnrolled(actor, orgSlug);
  const cacheKey = orgSlug === LIVE_ORG_SLUG ? actor : `${actor}@${orgSlug}`;
  const password = await passwordFor(cacheKey);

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
  /*
   * 🔴 THE TYPED VALUES ARE READ BACK BEFORE THE BUTTON IS PRESSED — MEASURED, 23 December.
   *
   * This waited for «any label» and then filled. On the FIRST navigations of a run the page is
   * still settling, and the saved page of three failed specs showed a PRISTINE sign-in form:
   * both boxes empty, no error sentence, no required-field sentences — a form that had never
   * been submitted. The fill had landed on a tree that was then replaced, the click submitted
   * nothing, and the failure surfaced fifteen seconds later as «the one-time-code box never
   * appeared», which is the step AFTER the one that was wrong. ⚠️ The last spec of the run
   * passed every time, which is the shape of a warm-up race rather than of a defect.
   *
   * ⟶ Wait for the EMAIL BOX itself, fill, and assert the value is there. `toHaveValue` polls,
   *   so a remount re-fills instead of failing — and if it never settles, the failure names the
   *   sign-in form rather than a code box.
   */
  const emailBox = page
    .locator('input[name="email"], input[type="email"]')
    .first();
  const passwordBox = page.locator('input[type="password"]').first();
  const email = liveEmail(actor, orgSlug);

  const code = page.locator(
    'input[name="code"], input[autocomplete="one-time-code"]',
  );
  /*
   * ⚠️ ROLE-BEARING SENTENCES ONLY, AND A WIDER SELECTOR WAS TRIED AND REVERTED. `form p` would
   * have matched the «هل نسيت كلمة المرور؟» paragraph, which is on the form from the first
   * paint — so the race below would resolve instantly on every press and this helper would
   * report success for a button that did nothing. ⛔ A locator that is already satisfied is not
   * a wait.
   */
  /*
   * ⚠️ AND IT MUST CARRY TEXT. The sign-in page renders an EMPTY `[role="alert"]` region
   * from first paint — it is how a refusal gets announced — so an unfiltered locator is
   * satisfied before the button is even pressed, which makes the retry loop below press once
   * and call it answered. ⛔ A locator that is already satisfied is not a wait.
   */
  const anySentence = page
    .locator('[role="alert"], [role="status"]')
    .filter({ hasText: /\S/ });

  /*
   * 🔴 THE WHOLE PRESS IS RETRIED UNTIL SOMETHING ACTUALLY HAPPENS — MEASURED, 23 December.
   *
   * Four runs reported «the one-time-code box never appeared». The api was proven right by this
   * runner's own pre-flight — login, enroll, verify, and a second login answering `mfaRequired`
   * — and the saved page of every failed spec showed a PRISTINE sign-in form: both boxes EMPTY,
   * no error sentence, no required-field sentences. ⚠️ The fill had succeeded (a `toHaveValue`
   * assertion added before the click passed), and the form was empty by the time the page was
   * captured — so the app had REMOUNTED `/login` under the fill, most likely when its own auth
   * bootstrap answered 401 and navigated here again.
   *
   * ⟶ Fill, press, and then wait for one of the three things that can follow: the code step,
   *   a sentence, or the shell. If none of them arrives, the form is still sitting there and the
   *   press reached nothing — so type it again. ⛔ Bounded, and the LAST failure is reported as
   *   itself rather than as a timeout on a box that was never going to appear.
   */
  /*
   * 🔴 THE BROWSER'S OWN ERRORS ARE COLLECTED — MEASURED, 23 December.
   *
   * After `method="post"` removed the credentials from the URL, four presses still produced
   * nothing and the page sat at a plain `/login`. A press that reaches no handler at all means
   * the page never HYDRATED, and the only thing that can say why is the console the browser
   * already wrote and nobody was reading.
   *
   * ⛔ Attached before the first press and reported only on failure, so a green run stays quiet.
   */
  const browserErrors: string[] = [];
  page.on('pageerror', (e) => browserErrors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') browserErrors.push(`console: ${m.text()}`);
  });

  await emailBox.waitFor({ state: 'visible', timeout: 30_000 });
  let reached = false;
  for (let attempt = 0; attempt < 4 && !reached; attempt += 1) {
    await emailBox.fill(email);
    await passwordBox.fill(password);
    if ((await emailBox.inputValue()) !== email) continue;

    await page.locator('button[type="submit"]').first().click();
    try {
      await Promise.race([
        code.first().waitFor({ state: 'visible', timeout: 8_000 }),
        anySentence.first().waitFor({ state: 'visible', timeout: 8_000 }),
        page
          .locator('[data-app-shell]')
          .first()
          .waitFor({ state: 'visible', timeout: 8_000 }),
      ]);
      reached = true;
    } catch {
      /* Nothing followed the press. The form was replaced under it — type it again. */
    }
  }
  if (!reached) {
    /*
     * ⚠️ THE PAGE'S OWN TEXT GOES INTO THE FAILURE. Four runs were spent inferring what the
     * screen was showing from a yaml snapshot; the sentence a reader would see is the one fact
     * that ends that loop. ⛔ The email is in the message because the harness put it there —
     * ⛔ never the password, and the text below is the SCREEN's, which carries neither.
     */
    const seen = (await page.locator('main').innerText())
      .replace(/\s+/g, ' ')
      .slice(0, 400);
    /*
     * 🔴 THE QUERY STRING IS STRIPPED, AND THE REASON IS THE DEFECT THIS DIAGNOSTIC FOUND.
     *
     * The first run of this message printed `/login?email=…&password=…` — the sign-in form
     * was doing a NATIVE GET SUBMIT, so the password was in the address bar. ⛔ A test harness
     * must not then copy it into a report, a CI log and a saved artefact. The PATH is what names
     * the page; the query never is.
     */
    const url = new URL(page.url()).pathname;
    expect(
      reached,
      `pressing sign-in produced no code step, no sentence and no shell after four presses. ` +
        `The page is at ${url} and reads: «${seen}». The browser reported: ${
          browserErrors.length === 0
            ? '(nothing — the page is not throwing; it simply has no handler)'
            : browserErrors.slice(0, 4).join(' | ').slice(0, 600)
        }`,
    ).toBe(true);
  }

  /*
   * ⚠️ AND THE SHELL IS A LEGITIMATE OUTCOME. A role whose account carries no second factor
   * signs straight in, and this helper must not then wait fifteen seconds for a code box that is
   * correctly absent — which is the failure the four runs above actually reported.
   */
  /*
   * 🔴 THE BRANCH IS A RACE, NEVER `count()` — AND THAT ONE WORD COST A WHOLE RUN.
   *
   * This read `if ((await code.count()) === 0)`, and `count()` does NOT wait for anything: it
   * answers what the DOM holds at the instant it is called. The press loop above resolves as
   * soon as ANY of its three things appears, and a server sentence lands before the second
   * factor's step renders — so `count()` answered 0 while the code box was one paint away, the
   * helper concluded «this account has no second factor», and 36 acts failed waiting twenty
   * seconds for a shell that was never coming. The saved page snapshot shows the code box
   * plainly, which is what made the cause readable at all.
   *
   * ⚠️ BOTH OUTCOMES ARE LEGITIMATE and the helper cannot know which to expect: an account
   * carrying no second factor signs straight in, and one that carries it must be asked. So BOTH
   * are waited for at once and whichever arrives decides — a wait, rather than a guess taken at
   * a moment of this harness's choosing.
   */
  const outcome = await Promise.race([
    code
      .first()
      .waitFor({ state: 'visible', timeout: 20_000 })
      .then(() => 'code' as const)
      .catch(() => null),
    page
      .locator('[data-app-shell]')
      .first()
      .waitFor({ state: 'visible', timeout: 20_000 })
      .then(() => 'shell' as const)
      .catch(() => null),
  ]);
  if (outcome === 'shell') return;
  if (outcome === null) {
    const seen = (await page.locator('main').innerText())
      .replace(/\s+/g, ' ')
      .slice(0, 400);
    expect(
      false,
      `sign-in produced neither a code step nor the app shell. The page is at ` +
        `${new URL(page.url()).pathname} and reads: «${seen}»`,
    ).toBe(true);
  }

  /*
   * ⚠️ THE CODE IS GENERATED AFTER THE BOX APPEARS, not before the click. A TOTP step is 30
   * seconds wide and the password round trip can land on the far side of a boundary — a code
   * minted first is the recorded flake, and it fails as «invalid code», which reads like the
   * defect walk finding A0 is about rather than like a slow test.
   */
  await code.first().fill(await nextUnspentCode(cacheKey, secret));
  await page.locator('button[type="submit"]').first().click();

  /*
   * ⛔ THE ASSERTION IS THAT THE SHELL IS UP, not merely that the URL changed. A failed sign-in
   * leaves the reader on `/login` with a sentence, and `waitForURL('/')` would pass on a redirect
   * that happened for a different reason.
   */
  /*
   * ⛔ `[data-app-shell]` ALONE, NEVER `, main`. The sign-in page has a `main` of its own, so
   * the old selector was satisfied by the very page this helper is supposed to have LEFT — the
   * same hole as the race above, one assertion later.
   */
  await expect(
    page.locator('[data-app-shell]').first(),
    'the app shell is up, which is the only thing that proves the sign-in landed',
  ).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveURL(/\/(\?.*)?$/);
}

/**
 * Wait for the screen to stop moving: no in-flight request, no skeleton, no pending transition.
 *
 * ⚠️ A LIVE SCREEN IS SLOWER THAN A ROUTED ONE and a fixture harness's timings do not carry.
 * ⛔ Not `waitForTimeout`: a sleep that is long enough today is a flake on a busier machine, and
 * one that is too short fails as a missing element.
 */
/** Ten digits no other run used: a second customer of the office with the same national number is
 * refused (decision 234, question 1), and this database is walked more than once. */
export function liveNationalNumber(): string {
  return `9${String(Date.now()).slice(-6)}${100 + Math.floor(Math.random() * 900)}`;
}

export async function settleLive(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await expect(page.locator('[data-skeleton], [aria-busy="true"]')).toHaveCount(
    0,
    {
      timeout: 20_000,
    },
  );
}

/**
 * 🔴 SIGN IN AS THE PLATFORM OPERATOR — walk findings O4 and O5, which live on a provider screen.
 *
 * ## ⛔ WHY IT CANNOT BE `signInLive`
 *
 * `operator@ibms.local` is seeded with NO usable password, on purpose. A test cannot be handed
 * one, and inventing a seeded password for it would change what the seed does for every
 * deployment in order to suit a spec.
 *
 * ## ⟶ SO IT WALKS THE PRODUCT'S OWN FIRST-SIGN-IN FLOW
 *
 *   1. `POST /auth/forgot-password`, which returns `devResetToken` only while
 *      `ENABLE_DEV_RESET_TOKEN` is on — and `NODE_ENV=production` hard-blocks that regardless;
 *   2. `POST /auth/reset-password` with a password THIS RUN generates and never prints;
 *   3. pair an authenticator, because `PLATFORM_OPERATOR` carries `requiresMfaAlways`;
 *   4. the real `/login`, both steps.
 *
 * ⛔ AND IT RUNS ONLY AGAINST THE WALK DATABASE. `scripts/live-e2e.sh` refuses an env file whose
 * `DATABASE_URL` names the dev database before Playwright starts, which is what keeps this away
 * from the owner's own operator account. ⚠️ The password is a per-run random value, held in this
 * process and in `test-results/`, which Playwright clears at the start of every run.
 */
export async function signInProviderLive(
  page: Page,
  options: { language?: 'AR' | 'EN' } = {},
): Promise<void> {
  const language = options.language ?? 'AR';
  const password = await ensureProviderPassword();
  const secret = await ensureProviderEnrolled(password);

  await page.addInitScript(
    ([lang]) => {
      try {
        window.localStorage.setItem('ibms.language', lang);
        window.localStorage.setItem('ibms.theme', 'light');
      } catch {
        /* a context with no storage still gets the emulated scheme */
      }
    },
    [language] as const,
  );
  await page.emulateMedia({ colorScheme: 'light' });

  await page.goto('/login');
  await page
    .locator('input[name="email"], input[type="email"]')
    .first()
    .fill(PROVIDER_OPERATOR_EMAIL);
  await page.locator('input[type="password"]').first().fill(password);
  await page.locator('button[type="submit"]').first().click();

  const code = page
    .locator('input[name="code"], input[autocomplete="one-time-code"]')
    .first();
  await code.waitFor({ state: 'visible', timeout: 15_000 });
  await code.fill(await nextUnspentCode(PROVIDER_ACTOR, secret));
  await page.locator('button[type="submit"]').first().click();

  /*
   * 🔴 IT LANDED IN THE APP, AND «`main` IS VISIBLE» DOES NOT SAY SO — which cost an afternoon.
   * `/login` has a `main` too, so a refused code left the reader on the sign-in screen with an
   * error and this helper reported success; the spec then navigated, was bounced back for having
   * no session, and failed on «no rows» — a sentence about the screen under test rather than
   * about the sign-in that never happened.
   */
  await expect(
    page,
    'the provider sign-in did not land in the app — it is still on /login',
  ).toHaveURL(/\/(\?.*)?$/, { timeout: 20_000 });
  await expect(
    page.locator('[data-app-shell]').first(),
    'the provider sign-in landed in the app, not back on /login',
  ).toBeVisible({ timeout: 20_000 });
}

/**
 * The key the operator's secret and spent step are cached under.
 *
 * ⛔ NOT A `LiveActor`: that union is the demo office's eleven, and widening it would make
 * `liveEmail('operator')` compile into `demo.operator@office-a…`, which is not an account.
 */
const PROVIDER_ACTOR = 'operator' as LiveActor;

/**
 * 🔴 SET ONE ACCOUNT'S PASSWORD THROUGH THE PRODUCT'S OWN FIRST-SIGN-IN FLOW.
 *
 * ⚠️ EXTRACTED FROM `ensureProviderPassword`, WHICH WAS WRITTEN FOR ONE ACCOUNT AND ANSWERS TWO
 * QUESTIONS. The operator needs it because `db:seed` gives that account NO usable password on
 * purpose. ⟶ The second question is the one this extraction serves: a WALK DATABASE CAN OUTLIVE
 * THE PASSWORD IT WAS SEEDED WITH.
 *
 * Measured 24 December: `ibms_walk` held a complete seeded office — 35 users, 512 customers, 32
 * policies — and not one live act could run, because `walk-and-live.sh` generates the throwaway
 * inside one process and lets it die there, which is exactly what the brief asks of it. The only
 * route back was an 18-minute reseed, refused by the host's own memory floor.
 *
 * ⛔ IT IS NOT A BYPASS. It is the product's documented reset path (`docs/first-run.md` §٧), it
 * needs `ENABLE_DEV_RESET_TOKEN`, which `NODE_ENV=production` hard-blocks regardless, and
 * `scripts/live-e2e.sh` refuses any database but `ibms_walk` before it starts an api at all.
 *
 * ⚠️ GENERATED, NEVER A LITERAL — a password written into this repository is what
 * `check:seed-password-in-docs` exists to refuse. It satisfies the Part 10.1 policy the reset
 * endpoint enforces: twelve characters or more, upper and lower, a digit and a symbol.
 */
async function setPasswordViaResetFlow(
  email: string,
  cacheKey: string,
  whyThisAccountNeedsIt: string,
): Promise<string> {
  const cached = readSecrets()[cacheKey];
  if (cached) return cached;
  const chosen = `Walk!${randomBytes(9).toString('base64url')}aZ9`;
  const ctx = await playwrightRequest.newContext({ baseURL: LIVE_API_URL });
  try {
    const forgot = await ctx.post('/auth/forgot-password', { data: { email } });
    expect(
      forgot.ok(),
      `POST /auth/forgot-password answered ${forgot.status()}`,
    ).toBe(true);
    const { devResetToken } = (await forgot.json()) as {
      devResetToken?: string;
    };
    if (!devResetToken) {
      throw new Error(
        'POST /auth/forgot-password returned no devResetToken. The walk database must run with ' +
          `ENABLE_DEV_RESET_TOKEN=true: there is no mailbox, so this is the only way a test can ` +
          `reach ${email}. ${whyThisAccountNeedsIt}`,
      );
    }
    const reset = await ctx.post('/auth/reset-password', {
      data: { token: devResetToken, newPassword: chosen },
    });
    expect(
      reset.ok(),
      `POST /auth/reset-password answered ${reset.status()}`,
    ).toBe(true);
  } finally {
    await ctx.dispose();
  }
  rememberSecret(cacheKey, chosen);
  return chosen;
}

/** The operator's password for this run, set through the product's own reset flow. */
async function ensureProviderPassword(): Promise<string> {
  return setPasswordViaResetFlow(
    PROVIDER_OPERATOR_EMAIL,
    'operator.password',
    'That account is seeded with NO password on purpose.',
  );
}

/** Pair an authenticator for the operator — `PLATFORM_OPERATOR` carries `requiresMfaAlways`. */
async function ensureProviderEnrolled(password: string): Promise<string> {
  const cached = readSecrets()['operator'];
  if (cached) return cached;
  const ctx = await playwrightRequest.newContext({ baseURL: LIVE_API_URL });
  try {
    const login = await ctx.post('/auth/login', {
      data: { email: PROVIDER_OPERATOR_EMAIL, password },
    });
    const body = (await login.json()) as { accessToken?: string };
    if (!body.accessToken) {
      throw new Error(
        `${PROVIDER_OPERATOR_EMAIL} is already enrolled with a secret this run cannot recover ` +
          '(it is encrypted at rest). Run `npm run operator:release -w api` against the walk ' +
          'database and run the live specs again.',
      );
    }
    const auth = { Authorization: `Bearer ${body.accessToken}` };
    const enrol = await ctx.post('/auth/mfa/totp/enroll', { headers: auth });
    expect(enrol.ok(), `enrol answered ${enrol.status()}`).toBe(true);
    const { credentialId, otpAuthUri } = (await enrol.json()) as {
      credentialId: string;
      otpAuthUri: string;
    };
    const secret = secretFromUri(otpAuthUri);
    rememberSecret('operator', secret);
    const verify = await ctx.post('/auth/mfa/totp/enroll/verify', {
      headers: auth,
      data: {
        credentialId,
        code: await nextUnspentCode(PROVIDER_ACTOR, secret),
      },
    });
    expect(verify.ok(), `verify answered ${verify.status()}`).toBe(true);
    return secret;
  } finally {
    await ctx.dispose();
  }
}

/* ══════════════════════════════════════════════════════════════════════════════════════════════
 * MODULE 5 — SIGNING IN AS AN INSURANCE COMPANY.
 *
 * The brief: «sign in as an insurance company and walk its users and roles screens … because the
 * insurer portal (module 19) is built on them». No seeder writes an INSURANCE_COMPANY organization
 * with a usable account, so this builds one the way the product itself does, and by no other way:
 *
 *   1. the provider operator REGISTERS the company (`POST /provider/insurance-companies`), every
 *      reference id read from the same reference routes the registration wizard reads;
 *   2. the operator INVITES its first administrator (`POST …/administrator`) — decision 25, the
 *      invitation reuses the password reset, and the walk database returns the invitation token
 *      because it has no mailbox (`ENABLE_DEV_RESET_TOKEN`);
 *   3. that person sets a password with the token, pairs a real authenticator, and then signs in
 *      on the real `/login` page with a real code.
 *
 * ⛔ Nothing is inserted into the database and no guard is bypassed: every step is a route a
 * person reaches. ⚠️ A NEW company each run, named by the clock — the walk database outlives a
 * run, and the previous run's administrator has a secret this one cannot recover.
 * ══════════════════════════════════════════════════════════════════════════════════════════════ */

/** A bearer token for the provider operator, through its own password and second factor. */
export async function providerAccessTokenLive(): Promise<string> {
  const password = await ensureProviderPassword();
  const secret = await ensureProviderEnrolled(password);
  const ctx = await playwrightRequest.newContext({ baseURL: LIVE_API_URL });
  try {
    const login = await ctx.post('/auth/login', {
      data: { email: PROVIDER_OPERATOR_EMAIL, password },
    });
    const first = (await login.json()) as {
      accessToken?: string;
      mfaChallengeToken?: string;
    };
    if (first.accessToken) return first.accessToken;
    if (!first.mfaChallengeToken) {
      throw new Error(
        `the provider operator was neither issued a token nor challenged: ${JSON.stringify(first).slice(0, 160)}`,
      );
    }
    const verified = await ctx.post('/auth/mfa/totp/challenge/verify', {
      data: {
        mfaChallengeToken: first.mfaChallengeToken,
        code: await nextUnspentCode(PROVIDER_ACTOR, secret),
      },
    });
    const second = (await verified.json()) as { accessToken?: string };
    if (!second.accessToken) {
      throw new Error(
        `the provider operator's TOTP challenge answered ${verified.status()}: ${JSON.stringify(second).slice(0, 160)}`,
      );
    }
    return second.accessToken;
  } finally {
    await ctx.dispose();
  }
}

export interface LiveInsuranceCompany {
  companyId: string;
  legalNameAr: string;
  administratorEmail: string;
}

/**
 * Registers an insurance company and its first administrator, then signs that administrator in
 * through `/login`. Returns once the app shell is up — the only thing that proves it landed.
 */
export async function signInInsuranceCompanyAdminLive(
  page: Page,
): Promise<LiveInsuranceCompany> {
  const operatorToken = await providerAccessTokenLive();
  const run = `${Date.now().toString(36)}${randomBytes(2).toString('hex')}`;
  const upper = run.toUpperCase();
  const administratorEmail = `admin.${run}@example.test`;
  const legalNameAr = `شركة المشية للتأمين ${run}`;
  const firstPassword = `First!${randomBytes(9).toString('base64url')}aZ9`;
  const chosen = `Walk!${randomBytes(9).toString('base64url')}aZ9`;
  const actorKey = `company-admin-${run}`;

  const ctx = await playwrightRequest.newContext({ baseURL: LIVE_API_URL });
  let companyId: string;
  let secret: string;
  try {
    const auth = { Authorization: `Bearer ${operatorToken}` };
    const refs = await ctx.get('/reference-data', { headers: auth });
    expect(refs.ok(), `GET /reference-data answered ${refs.status()}`).toBe(
      true,
    );
    const ref = (await refs.json()) as Record<string, { id: string }[]>;
    const linesRes = await ctx.get('/insurance-lines', { headers: auth });
    expect(
      linesRes.ok(),
      `GET /insurance-lines answered ${linesRes.status()}`,
    ).toBe(true);
    const lines = (await linesRes.json()) as { id: string; category: string }[];
    const first = (key: string): string => {
      const id = ref[key]?.[0]?.id;
      if (!id)
        throw new Error(
          `/reference-data carries no ${key} — the walk database is not seeded`,
        );
      return id;
    };

    const certificatePaperId = await storeLivePaper(ctx, auth, 'licence.pdf');
    const registered = await ctx.post('/provider/insurance-companies', {
      headers: auth,
      data: {
        legalName: `Walk Insurance ${run}`,
        legalNameAr,
        shortName: `WALK${upper}`.slice(0, 40),
        code: `WK${upper}`.slice(0, 40),
        subdomain: `wk${run}`,
        nationalEstablishmentNo: `NE${upper}`,
        commercialRegistrationNo: `CR${upper}`,
        taxNumber: `TX${upper}`,
        legalFormId: first('legalForms'),
        insurerLicenseNumber: `IL${upper}`,
        insurerLicenseExpiresAt: '2099-12-31',
        licensingAuthorityId: first('licensingAuthorities'),
        businessModelId: first('businessModels'),
        countryId: first('countries'),
        cityId: first('cities'),
        address: 'عمّان',
        phone: '+962-6-0000000',
        email: `co.${run}@example.test`,
        quotationEmail: `q.${run}@example.test`,
        claimsEmail: `c.${run}@example.test`,
        integrationMethod: 'EMAIL',
        bankId: first('banks'),
        iban: 'JO94CBJO0010000000000131000302',
        certificatePaperId,
        licensedLineIds: lines
          .filter((l) => l.category === 'GENERAL')
          .slice(0, 2)
          .map((l) => l.id),
      },
    });
    expect(
      registered.ok(),
      `POST /provider/insurance-companies answered ${registered.status()}: ${(await registered.text()).slice(0, 300)}`,
    ).toBe(true);
    companyId = ((await registered.json()) as { id: string }).id;

    const invited = await ctx.post(
      `/provider/insurance-companies/${companyId}/administrator`,
      {
        headers: auth,
        data: {
          email: administratorEmail,
          fullName: 'مدير الشركة التجريبي',
          reason:
            'Handing the company its first account, for the module 5 walk.',
        },
      },
    );
    expect(
      invited.ok(),
      `the administrator invitation answered ${invited.status()}: ${(await invited.text()).slice(0, 300)}`,
    ).toBe(true);
    const token = (
      (await invited.json()) as {
        invitation?: { devInvitationToken?: string };
      }
    ).invitation?.devInvitationToken;
    if (!token) {
      throw new Error(
        'the invitation returned no devInvitationToken — the walk database must run with ' +
          'ENABLE_DEV_RESET_TOKEN=true, because there is no mailbox to read it from.',
      );
    }
    const reset = await ctx.post('/auth/reset-password', {
      data: { token, newPassword: firstPassword },
    });
    expect(
      reset.ok(),
      `POST /auth/reset-password answered ${reset.status()}`,
    ).toBe(true);

    /*
     * ⚠️ THE FIRST SIGN-IN IS NOT A SESSION — measured on the first run of this helper. An invited
     * administrator is created with `mustChangePassword`, «so even a reset lands on the
     * change-password step» (the invitation service's own words), and `/auth/login` answers
     * `MUST_CHANGE_PASSWORD` with an onboarding token rather than an access token. ⟶ So the
     * password set from the invitation is the FIRST one, and the one this person keeps is set on
     * the forced change. ⛔ Neither response body is ever put into an error message: both carry
     * a token.
     */
    const firstLogin = await ctx.post('/auth/login', {
      data: { email: administratorEmail, password: firstPassword },
    });
    const onboarding = (await firstLogin.json()) as {
      outcome?: string;
      onboardingToken?: string;
    };
    if (
      onboarding.outcome !== 'MUST_CHANGE_PASSWORD' ||
      !onboarding.onboardingToken
    ) {
      throw new Error(
        `an invited company administrator's first sign-in answered ${firstLogin.status()} with ` +
          `outcome «${String(onboarding.outcome)}», not the forced password change`,
      );
    }
    const changed = await ctx.post('/auth/password/force-change', {
      data: {
        onboardingToken: onboarding.onboardingToken,
        newPassword: chosen,
      },
    });
    expect(
      changed.ok(),
      `POST /auth/password/force-change answered ${changed.status()}`,
    ).toBe(true);
    const body = (await changed.json()) as { accessToken?: string };
    if (!body.accessToken) {
      throw new Error(
        `the forced password change answered ${changed.status()} and issued no session ` +
          `(keys: ${Object.keys(body).join(', ')})`,
      );
    }
    const mine = { Authorization: `Bearer ${body.accessToken}` };
    const enrol = await ctx.post('/auth/mfa/totp/enroll', { headers: mine });
    expect(enrol.ok(), `enrol answered ${enrol.status()}`).toBe(true);
    const { credentialId, otpAuthUri } = (await enrol.json()) as {
      credentialId: string;
      otpAuthUri: string;
    };
    secret = secretFromUri(otpAuthUri);
    const verify = await ctx.post('/auth/mfa/totp/enroll/verify', {
      headers: mine,
      data: { credentialId, code: await nextUnspentCode(actorKey, secret) },
    });
    expect(verify.ok(), `verify answered ${verify.status()}`).toBe(true);
  } finally {
    await ctx.dispose();
  }

  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('ibms.language', 'AR');
      window.localStorage.setItem('ibms.theme', 'light');
    } catch {
      /* storage refused — the page falls back to its defaults */
    }
  });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/login');
  await page
    .locator('input[name="email"], input[type="email"]')
    .first()
    .fill(administratorEmail);
  await page.locator('input[type="password"]').first().fill(chosen);
  await page.locator('button[type="submit"]').first().click();
  const code = page
    .locator('input[name="code"], input[autocomplete="one-time-code"]')
    .first();
  await code.waitFor({ state: 'visible', timeout: 20_000 });
  await code.fill(await nextUnspentCode(actorKey, secret));
  await page.locator('button[type="submit"]').first().click();
  await expect(
    page.locator('[data-app-shell]').first(),
    'the insurance-company administrator did not land in the app',
  ).toBeVisible({ timeout: 20_000 });

  return { companyId, legalNameAr, administratorEmail };
}

export interface LiveNewOffice {
  officeId: string;
  legalNameAr: string;
  administratorEmail: string;
  /** The administrator's own session, for the product's HTTP routes. Never printed. */
  accessToken: string;
  administratorUserId: string;
  /** His password and a code nobody has spent, for a second proof on a screen. Never printed. */
  secondProof: () => Promise<{ password: string; code: string }>;
}

async function registerThroughTheRoute(
  ctx: APIRequestContext,
  auth: Record<string, string>,
  run: string,
  legalNameAr: string,
  registrationExtras: Record<string, unknown>,
): Promise<string> {
  const upper = run.toUpperCase();
  const refs = await ctx.get('/reference-data', { headers: auth });
  expect(refs.ok(), `GET /reference-data answered ${refs.status()}`).toBe(true);
  const ref = (await refs.json()) as Record<string, { id: string }[]>;
  const linesRes = await ctx.get('/insurance-lines', { headers: auth });
  expect(
    linesRes.ok(),
    `GET /insurance-lines answered ${linesRes.status()}`,
  ).toBe(true);
  const lines = (await linesRes.json()) as { id: string; category: string }[];
  const first = (key: string): string => {
    const id = ref[key]?.[0]?.id;
    if (!id)
      throw new Error(
        `/reference-data carries no ${key} — the walk database is not seeded`,
      );
    return id;
  };

  const certificatePaperId = await storeLivePaper(ctx, auth, 'licence.pdf');
  const registered = await ctx.post('/provider/brokerage-offices', {
    headers: auth,
    data: {
      code: `WO${upper}`.slice(0, 40),
      legalName: `Walk Brokerage ${run}`,
      legalNameAr,
      legalFormId: first('legalForms'),
      nationalEstablishmentNo: `NO${upper}`,
      commercialRegistrationNo: `CO${upper}`,
      taxNumber: `TO${upper}`,
      subdomain: `wo${run}`,
      brokerageKind: 'DIRECT',
      brokerKind: 'CORPORATE',
      licenseNumber: `LO${upper}`,
      licensingAuthorityId: first('licensingAuthorities'),
      licenseIssuedAt: '2026-03-01',
      licenseExpiresAt: '2099-12-31',
      certificatePaperId,
      licensedLineIds: lines
        .filter((l) => l.category === 'GENERAL')
        .slice(0, 2)
        .map((l) => l.id),
      countryId: first('countries'),
      cityId: first('cities'),
      address: 'عمّان',
      phone: '+962790000000',
      email: `office.${run}@example.test`,
      generalManagerName: 'مدير المكتب التجريبي',
      complianceOfficerName: 'مسؤول الامتثال التجريبي',
      complianceOfficerEmail: `compliance.${run}@example.test`,
      piPolicyNumber: `PI${upper}`,
      piInsurerName: 'شركة تأمين تجريبية',
      piCoverageLimit: '250000.000',
      piExpiresAt: '2099-12-31',
      bankId: first('banks'),
      iban: 'JO94CBJO0010000000000131000302',
      currencyId: first('currencies'),
      ...registrationExtras,
    },
  });
  expect(
    registered.ok(),
    `POST /provider/brokerage-offices answered ${registered.status()}: ${(await registered.text()).slice(0, 300)}`,
  ).toBe(true);
  return ((await registered.json()) as { id: string }).id;
}

/**
 * Registers a NEW BROKERAGE OFFICE and its first administrator through the product's own routes,
 * then signs that administrator in on the real `/login`.
 *
 * The sibling of `signInInsuranceCompanyAdminLive`, for the other kind of organization — and for
 * the same reason: no seeder writes a freshly registered office with a usable account, and
 * «every registered office starts on our default durations» (decision 137 §9) can only be shown
 * on an office that a REGISTRATION made. The demo offices are written by the seed and the demo
 * seeder, which is a different road.
 *
 * Every step is one a real provider operator and a real invited administrator take: register,
 * invite, set a password from the invitation, meet the forced password change, pair an
 * authenticator, sign in. ⛔ No credential is printed or stored; both passwords are generated
 * here and die with the process.
 */
export async function signInNewOfficeAdminLive(
  page: Page,
  /**
   * Further fields of the registration itself — what the operator's wizard also offers. Module 6
   * part 0 (f) registers an office WITH a paid-up capital, because that one figure is recorded
   * at registration and nowhere else, and an office without it has nothing to split.
   */
  registrationExtras: Record<string, unknown> = {},
  /**
   * Module 11: the registration itself pressed on the provider's own screen. It answers with the
   * new office's id; everything after it is the same.
   */
  registerOnTheScreen?: (office: {
    run: string;
    legalNameAr: string;
  }) => Promise<string>,
): Promise<LiveNewOffice> {
  const operatorToken = await providerAccessTokenLive();
  const run = `${Date.now().toString(36)}${randomBytes(2).toString('hex')}`;
  const administratorEmail = `office.admin.${run}@example.test`;
  const legalNameAr = `مكتب المشية للوساطة ${run}`;
  const firstPassword = `First!${randomBytes(9).toString('base64url')}aZ9`;
  const chosen = `Walk!${randomBytes(9).toString('base64url')}aZ9`;
  const actorKey = `office-admin-${run}`;

  const ctx = await playwrightRequest.newContext({ baseURL: LIVE_API_URL });
  let officeId: string;
  let secret: string;
  let accessToken: string;
  let administratorUserId: string;
  try {
    const auth = { Authorization: `Bearer ${operatorToken}` };
    officeId = registerOnTheScreen
      ? await registerOnTheScreen({ run, legalNameAr })
      : await registerThroughTheRoute(
          ctx,
          auth,
          run,
          legalNameAr,
          registrationExtras,
        );

    const invited = await ctx.post(
      `/provider/brokerage-offices/${officeId}/administrator`,
      {
        headers: auth,
        data: {
          email: administratorEmail,
          fullName: 'مدير النظام التجريبي',
          reason:
            'Handing the office its first account, for the module 5 walk.',
        },
      },
    );
    expect(
      invited.ok(),
      `the administrator invitation answered ${invited.status()}: ${(await invited.text()).slice(0, 300)}`,
    ).toBe(true);
    const token = (
      (await invited.json()) as {
        invitation?: { devInvitationToken?: string };
      }
    ).invitation?.devInvitationToken;
    if (!token) {
      throw new Error(
        'the invitation returned no devInvitationToken — the walk database must run with ' +
          'ENABLE_DEV_RESET_TOKEN=true, because there is no mailbox to read it from.',
      );
    }
    const reset = await ctx.post('/auth/reset-password', {
      data: { token, newPassword: firstPassword },
    });
    expect(
      reset.ok(),
      `POST /auth/reset-password answered ${reset.status()}`,
    ).toBe(true);

    const firstLogin = await ctx.post('/auth/login', {
      data: { email: administratorEmail, password: firstPassword },
    });
    const onboarding = (await firstLogin.json()) as {
      outcome?: string;
      onboardingToken?: string;
    };
    if (
      onboarding.outcome !== 'MUST_CHANGE_PASSWORD' ||
      !onboarding.onboardingToken
    ) {
      throw new Error(
        `an invited office administrator's first sign-in answered ${firstLogin.status()} with ` +
          `outcome «${String(onboarding.outcome)}», not the forced password change`,
      );
    }
    const changed = await ctx.post('/auth/password/force-change', {
      data: {
        onboardingToken: onboarding.onboardingToken,
        newPassword: chosen,
      },
    });
    expect(
      changed.ok(),
      `POST /auth/password/force-change answered ${changed.status()}`,
    ).toBe(true);
    const body = (await changed.json()) as {
      accessToken?: string;
      user?: { id?: string };
    };
    if (!body.accessToken) {
      throw new Error(
        `the forced password change answered ${changed.status()} and issued no session ` +
          `(keys: ${Object.keys(body).join(', ')})`,
      );
    }
    accessToken = body.accessToken;
    const mine = { Authorization: `Bearer ${accessToken}` };
    const enrol = await ctx.post('/auth/mfa/totp/enroll', { headers: mine });
    expect(enrol.ok(), `enrol answered ${enrol.status()}`).toBe(true);
    const { credentialId, otpAuthUri } = (await enrol.json()) as {
      credentialId: string;
      otpAuthUri: string;
    };
    secret = secretFromUri(otpAuthUri);
    const verify = await ctx.post('/auth/mfa/totp/enroll/verify', {
      headers: mine,
      data: { credentialId, code: await nextUnspentCode(actorKey, secret) },
    });
    expect(verify.ok(), `verify answered ${verify.status()}`).toBe(true);

    const me = await ctx.get('/auth/me', { headers: mine });
    expect(me.ok(), `GET /auth/me answered ${me.status()}`).toBe(true);
    const meBody = (await me.json()) as { id?: string; user?: { id?: string } };
    const id = meBody.id ?? meBody.user?.id ?? body.user?.id;
    if (!id) throw new Error('GET /auth/me carried no user id');
    administratorUserId = id;
  } finally {
    await ctx.dispose();
  }

  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('ibms.language', 'AR');
      window.localStorage.setItem('ibms.theme', 'light');
    } catch {
      /* storage refused — the page falls back to its defaults */
    }
  });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/login');
  await page
    .locator('input[name="email"], input[type="email"]')
    .first()
    .fill(administratorEmail);
  await page.locator('input[type="password"]').first().fill(chosen);
  await page.locator('button[type="submit"]').first().click();
  const code = page
    .locator('input[name="code"], input[autocomplete="one-time-code"]')
    .first();
  await code.waitFor({ state: 'visible', timeout: 20_000 });
  await code.fill(await nextUnspentCode(actorKey, secret));
  await page.locator('button[type="submit"]').first().click();
  await expect(
    page.locator('[data-app-shell]').first(),
    'the new office administrator did not land in the app',
  ).toBeVisible({ timeout: 20_000 });

  return {
    officeId,
    legalNameAr,
    administratorEmail,
    accessToken,
    administratorUserId,
    secondProof: async () => ({
      password: chosen,
      code: await nextUnspentCode(actorKey, secret),
    }),
  };
}

/** Uploads one paper and answers its id, for a body that names it. */
export async function storeLivePaper(
  ctx: APIRequestContext,
  headers: Record<string, string>,
  name: string,
): Promise<string> {
  const stored = await ctx.post('/papers', {
    headers,
    multipart: {
      file: {
        name,
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
      },
    },
  });
  expect(
    stored.ok(),
    `POST /papers answered ${stored.status()}: ${(await stored.text()).slice(0, 300)}`,
  ).toBe(true);
  return ((await stored.json()) as { id: string }).id;
}

/** Opens the folded group of the menu that holds a door, and waits until it has stopped sliding. */
export async function openMenuGroup(page: Page, href: string): Promise<void> {
  const group = page
    .locator('[data-app-rail] [data-nav-group]')
    .filter({ has: page.locator(`a[href="${href}"]`) });
  await group.locator('[data-nav-group-toggle]').click();
  // A press 60 ms into the slide began on one line and ended on the next (2 of 45).
  await group
    .locator('[data-nav-group-region]')
    .evaluate((region) =>
      Promise.all(region.getAnimations().map((slide) => slide.finished)),
    );
}
