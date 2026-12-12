import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * OWNER WALK FINDING 1 — THE IDLE LOCK COULD NEVER BE UNLOCKED, AND THIS PINS THE REPAIR.
 *
 * Her sentence: *«لما تنتهي الجلسة و بدي ادخل بكلمة السر و الكود كمان مرة ما بتقبل الكود و ما
 * بخليني ادخل الا اعمل تسجيل خروج و اسجل كمان مرة. فاهم كيف يعني مش شغالة.»*
 *
 * `resume-locked-session.decorator.ts` carries the measurement and the argument. What THIS file
 * exists for is the one property a comment cannot hold: **exactly one handler is marked**. The
 * marker lets a request through on a session whose idle ceiling has passed, so a second one is a
 * widening of the api boundary and must be a decision rather than an edit.
 *
 * ⛔ The set is pinned EXACTLY, not by a prefix and not by a count — the `BROKER_*` lesson from
 * message 68 §8: a shared prefix makes an exact-set assertion satisfiable by the wrong members.
 */

const AUTH_DIR = path.join(__dirname);

/**
 * The complete set of handlers that may run on a locked session, each with the reason it is here.
 *
 * ⛔ ADDING A ROW IS A DECISION. Every route in this set can be reached by a caller holding only
 * a bearer token on a session the office's own idle policy has already closed, so each one must
 * re-prove a credential before it does anything — which `POST /auth/step-up` does by reading the
 * password AND the TOTP code before `SessionService.stepUp` is reached at all.
 */
const MAY_RESUME_A_LOCKED_SESSION: ReadonlyArray<{
  route: string;
  reason: string;
}> = [
  {
    route: 'POST /auth/step-up',
    reason:
      'Its whole job is re-proving the password and the TOTP code, which is what unlocking IS.',
  },
];

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts'))
      out.push(full);
  }
  return out;
}

/** Comments are stripped FIRST: this very repository's own decorator file quotes the marker. */
function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

describe('the set of handlers reachable on a locked session', () => {
  const files = sourceFiles(AUTH_DIR);

  it('reads a plausible number of auth source files, so an empty sweep cannot pass', () => {
    // NON-VACUITY FIRST. Every assertion below reports an empty list as success, so a glob that
    // matched nothing would read as «no route is marked» — which is the state this file exists to
    // detect a change away from.
    expect(files.length).toBeGreaterThan(10);
    expect(
      files.some((f) => f.endsWith('auth.controller.ts')),
      'the controller every marked route lives in must be in the population',
    ).toBe(true);
  });

  it('marks exactly the declared handlers and no others', () => {
    const marked: string[] = [];
    for (const file of files) {
      const body = stripComments(fs.readFileSync(file, 'utf8'));
      // Every occurrence of the decorator being APPLIED — not its declaration, which is an
      // arrow function assigned to a const and carries no `@`.
      const hits = body.match(/@ResumeLockedSession\(\)/g);
      if (!hits) continue;
      // The HTTP method and path of the handler each one sits above.
      const lines = body.split('\n');
      lines.forEach((line, i) => {
        if (!line.includes('@ResumeLockedSession()')) return;
        const next = lines
          .slice(i + 1, i + 6)
          .join('\n')
          .match(/@(Get|Post|Put|Patch|Delete)\('([^']*)'\)/);
        marked.push(
          next ? `${next[1].toUpperCase()} /auth/${next[2]}` : `${file}:??`,
        );
      });
    }

    expect(marked.sort()).toEqual(
      MAY_RESUME_A_LOCKED_SESSION.map((r) => r.route).sort(),
    );
  });

  it('every declared row carries a reason naming the credential it re-proves', () => {
    for (const row of MAY_RESUME_A_LOCKED_SESSION) {
      expect(row.reason.length, row.route).toBeGreaterThan(30);
    }
  });

  it('the guard stashes the marker and the strategy reads it — both halves present', () => {
    // The marker is useless unless BOTH sides are wired: the guard is the only thing with an
    // ExecutionContext, and the strategy is the only thing that calls validateAndTouch. A fix
    // that moved one and not the other compiles and silently does nothing.
    const guard = fs.readFileSync(
      path.join(AUTH_DIR, 'guards', 'jwt-auth.guard.ts'),
      'utf8',
    );
    const strategy = fs.readFileSync(
      path.join(AUTH_DIR, 'strategies', 'jwt.strategy.ts'),
      'utf8',
    );
    expect(stripComments(guard)).toContain('RESUME_LOCKED_SESSION_KEY');
    expect(stripComments(guard)).toContain(
      'RESUME_LOCKED_SESSION_REQUEST_FLAG',
    );
    expect(stripComments(strategy)).toContain(
      'RESUME_LOCKED_SESSION_REQUEST_FLAG',
    );
    expect(
      stripComments(strategy),
      'the strategy cannot read the request without this option',
    ).toContain('passReqToCallback: true');
  });
});
