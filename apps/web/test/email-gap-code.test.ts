import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * THE DEPLOYMENT-GAP CODE IS ONE STRING IN TWO WORKSPACES, AND THIS IS WHAT KEEPS THEM AGREEING.
 * OWNER DECISION 172, message 62.
 *
 * ## What was wrong
 *
 * `/settings/email` recognised «this deployment has no OAuth application» by a PROSE MATCH on the
 * api's message — which makes a SENTENCE a wire format. Reword that message for clarity and the
 * screen silently stops recognising its own case: a System/Security Administrator would get a
 * generic action error on the one screen whose entire subject is a deployment gap, with the
 * environment variables they need to set nowhere on it.
 *
 * `field-error.ts` states the rule for the validation pipe in as many words — «matching on prose
 * makes a sentence a wire format» — and this was the same defect one layer out, on a DOMAIN refusal.
 *
 * ## Why it is a copied literal rather than an import
 *
 * ⛔ `apps/web` does not depend on `apps/api` and must not start: they are separate workspaces with
 * separate build graphs. So the literal is the most the two can share — exactly the constraint the
 * document templates live under, where message 51 pinned a word copied from the web dictionary into
 * an api template by reading both files at test time.
 *
 * ⟶ This reads BOTH SOURCES and compares. A code renamed on one side fails here BY NAME instead of
 * reaching a deployment where the screen quietly stops recognising the gap.
 *
 * ## AND NON-VACUITY COMES FIRST
 *
 * A path that stops resolving makes both slices `undefined`, and `undefined === undefined` passes —
 * the recorded failure `provider-standing-words.test.ts` carries. So each side is asserted to have
 * been FOUND before the two are compared.
 */
const API = join(
  __dirname,
  '..',
  '..',
  'api',
  'src',
  'modules',
  'email',
  'organization-email-integration.service.ts',
);
const WEB = join(__dirname, '..', 'app', '(app)', 'settings', 'email', 'page.tsx');

const NEWLINE = '\n';
const BACKSLASH = '\\';

/**
 * `source` with its comments blanked and every newline kept.
 *
 * 🔴 AND THIS EXISTS BECAUSE THE ASSERTION BELOW FAILED ON ITS OWN AUTHOR'S COMMENT. The screen's
 * new comment QUOTES the pattern being removed, so a whole-file search for that text found it and
 * reported a removal that had in fact happened. The comment-quotes-the-pattern class, for the
 * SIXTEENTH time in this repo, found again inside the test written to prove a removal — message 53
 * item 37 is the same shape, in the assertion written to prove the multer acknowledgement was gone.
 *
 * ⚠️ STRING BODIES ARE KEPT, deliberately. Blanking them would also remove the api's own
 * `'No OAuth application is configured…'` literal, which the test above asserts is still there, and
 * that assertion would then pass vacuously. The quote state exists only so that a `//` inside a URL
 * is not mistaken for a comment — the recorded hazard that truncates the rest of a real line.
 */
function commentFree(source: string): string {
  let out = '';
  let i = 0;
  let quote: string | null = null;
  while (i < source.length) {
    const ch = source[i];
    if (quote) {
      out += ch;
      if (ch === BACKSLASH && i + 1 < source.length) {
        out += source[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      out += ch;
      i += 1;
      continue;
    }
    const two = source.slice(i, i + 2);
    if (two === '//') {
      const end = source.indexOf(NEWLINE, i);
      const stop = end < 0 ? source.length : end;
      out += ' '.repeat(stop - i);
      i = stop;
      continue;
    }
    if (two === '/*') {
      const end = source.indexOf('*/', i + 2);
      const stop = end < 0 ? source.length : end + 2;
      for (const c of source.slice(i, stop)) out += c === NEWLINE ? NEWLINE : ' ';
      i = stop;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

/** The value assigned to a `const <NAME> = '…'` declaration in `source`. */
function declared(source: string, name: string): string | undefined {
  const match = new RegExp(`(?:export )?const ${name}\\s*=\\s*'([A-Z0-9_]+)'`).exec(source);
  return match?.[1];
}

/** The prose the screen used to match on, built rather than written, so this file never holds it. */
const OLD_PROSE_MATCH = ["message.includes('No OAuth", "application is configured')"].join(' ');

describe('the deployment-gap code agrees across the workspace boundary', () => {
  const api = readFileSync(API, 'utf8');
  const web = readFileSync(WEB, 'utf8');

  it('⛔ AND BOTH SIDES ARE REALLY FOUND — otherwise the comparison below is vacuous', () => {
    expect(declared(api, 'EMAIL_OAUTH_APP_NOT_CONFIGURED'), 'the api constant').toBeTypeOf('string');
    expect(declared(web, 'EMAIL_OAUTH_APP_NOT_CONFIGURED'), 'the web constant').toBeTypeOf('string');
  });

  it('the api and the web spell the code identically', () => {
    expect(declared(web, 'EMAIL_OAUTH_APP_NOT_CONFIGURED')).toBe(
      declared(api, 'EMAIL_OAUTH_APP_NOT_CONFIGURED'),
    );
  });

  it('the api SENDS it on the refusal, rather than declaring it and not using it', () => {
    /*
     * A constant nothing throws is a constant the screen can match forever and never see. Asserted
     * against the throw site itself, so deleting the `code:` property fails here.
     */
    expect(api).toMatch(/code:\s*EMAIL_OAUTH_APP_NOT_CONFIGURED/);
    expect(api).toContain('No OAuth application is configured on this deployment for');
  });

  it('⛔ AND THE SCREEN NO LONGER MATCHES ON THE PROSE', () => {
    /*
     * THE DIRECTION THAT CATCHES THE TEMPTING REGRESSION. A presence-only test on `error.code` would
     * stay green if somebody re-added the prose match beside it «to be safe», which would reinstate
     * the dependency on the api's wording.
     *
     * ⚠️ READ COMMENT-FREE, and `commentFree`'s own header records why.
     */
    expect(commentFree(web)).not.toContain(OLD_PROSE_MATCH);
    expect(commentFree(web)).toMatch(/error\.code === EMAIL_OAUTH_APP_NOT_CONFIGURED/);
  });

  it('⛔ AND `commentFree` IS NOT VACUOUS — it blanks a comment, keeps the code, and spares a URL', () => {
    /*
     * The self-test. A stripper that has never been shown to work in both directions is a stripper
     * whose green means nothing — and this one exists precisely because a naive search was wrong.
     */
    const commented = `// x.${OLD_PROSE_MATCH}${NEWLINE}const y = 1;`;
    expect(commentFree(commented)).not.toContain('includes');
    expect(commentFree(commented)).toContain('const y = 1;');

    expect(commentFree('/* a */ const y = 1;')).toContain('const y = 1;');

    // The recorded hazard: the `//` inside a URL is not a comment, so the rest of the line survives.
    expect(commentFree("const u = 'https://x/y'; const z = 2;")).toContain('const z = 2;');

    // And a REAL match still survives, which is what lets the assertion above ever fail.
    expect(commentFree(`if (e.${OLD_PROSE_MATCH}) {}`)).toContain(OLD_PROSE_MATCH);
  });

  it('⛔ AND THE 422 IS STILL CHECKED BESIDE THE CODE', () => {
    // So a future refusal reusing the code at another status cannot quietly take this branch.
    expect(commentFree(web)).toMatch(/error\.status === 422/);
  });
});
