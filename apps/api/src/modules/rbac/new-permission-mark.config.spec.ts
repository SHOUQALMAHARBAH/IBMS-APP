import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  PERMISSION_CONTROLS,
  isMarkedNew,
  noticeFor,
} from './new-permission-mark.config';

/**
 * OWNER DECISION 131 — THE MARK'S RULE, AND THE MAP THAT FILLS ITS NOTIFICATION.
 *
 * Two different kinds of test in one file, deliberately:
 *
 *   - `isMarkedNew` is a pure rule and is tested as one, each condition in BOTH directions.
 *   - `PERMISSION_CONTROLS` is a DECLARED map and is proven against the sources it was derived
 *     from, which is the only thing that stops it going stale the first time a decorator moves.
 */

const REPO = join(__dirname, '..', '..', '..', '..', '..');
const DESTINATIONS = join(
  REPO,
  'apps',
  'web',
  'components',
  'app',
  'destinations.ts',
);
const API_SRC = join(REPO, 'apps', 'api', 'src');

/**
 * Codes whose guard this spec cannot read, each with the reason it cannot.
 *
 * `declared-act.article-15-d.declare` is NOT here — it has its own `BRANCH_GUARDED` exemption,
 * which asserts something STRONGER (the declared text names the route AND marks it as a branch).
 * This set is for a code gated by an ordinary decorator in a file not listed in `CONTROLLERS`,
 * and the right answer is almost always to add the file rather than the code.
 *
 * ONE ENTRY, named with its reason where the set is declared: it is the mechanism, and the
 * mechanism is what makes the next exception a named one.
 */
/**
 * Every `.ts` source under a directory, recursively, excluding specs.
 *
 * ⚠️ SPECS ARE EXCLUDED, and that is not tidiness: a spec may legitimately declare a constant of
 * its own with a colliding name, and resolving a decorator's code out of a TEST file would make
 * this gate's answer depend on what the tests happen to be called.
 */
function sourcesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...sourcesUnder(full));
    } else if (
      entry.name.endsWith('.ts') &&
      !entry.name.includes('.spec.') &&
      !entry.name.endsWith('.e2e-spec.ts')
    ) {
      out.push(full);
    }
  }
  return out;
}

/**
 * 🔴 EVERY API SOURCE, COMMENTS STRIPPED, READ ONCE — AND THE TIMEOUT IS WHY.
 *
 * `codesIn` below resolves a decorator's CONSTANT by searching the whole api for its declaration,
 * and it did that search per identifier: 1,375 files read and stripped again for each one. That was
 * affordable while two handlers used a constant; module 19 brought more, and the test crossed
 * vitest's 5-second default and FAILED on a machine where nothing was wrong with the product.
 *
 * ⚠️ A TIMEOUT WAS NOT RAISED, and the difference matters: raising it would leave the cost in place
 * to be crossed again by the next module, and this assertion is the one whose whole purpose is that
 * the map is not authored. ⛔ The ANSWER is unchanged — same files, same stripping, same regular
 * expression — so a moved decorator still fails by name.
 */
let STRIPPED_API_SOURCES: string[] | null = null;
/** One resolution per CONSTANT name — see `codesIn`. ⛔ Not a weakening: the answer is the same. */
const RESOLVED_CONSTANTS = new Map<string, string[]>();
function strippedApiSources(): string[] {
  STRIPPED_API_SOURCES ??= sourcesUnder(API_SRC).map((file) =>
    readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/\/\/[^\n]*/g, ' '),
  );
  return STRIPPED_API_SOURCES;
}

/*
 * ONE NAMED EXCEPTION SINCE MODULE 10 (2026-12-25). `claim.medical-document.read` cannot be a
 * decorator: `GET /claims/:id/papers/:paperId/file` serves an ORDINARY paper to any holder of
 * `claim.read` and asks for this code only when the paper is medical — which is a fact of the
 * row, known after it is read. The check is in `ClaimFollowService.paperFile`
 * (`CLAIM_MEDICAL_PAPER_NEEDS_ITS_CODE`) and is proven by `module-10.e2e-spec.ts`, both sides.
 */
const UNREAD_BY_THIS_SPEC = new Set<string>(['claim.medical-document.read']);
const CATALOGUE = join(
  REPO,
  'packages',
  'db',
  'prisma',
  'seed-data',
  'permissions.ts',
);

/**
 * The catalogue codes carrying an arrival date, read as TEXT rather than imported.
 *
 * ⛔ `@ibms/db` exports only `.` and `./password-policy`, so a deep import of the seed data does
 * not resolve — and a relative import out of `apps/api` is this repository's recorded way of
 * breaking the DOCKER BUILD. Reading the source is what `permission-catalogue-parity.spec.ts`
 * does for the same reason, and it is stricter besides: it sees what is WRITTEN, so a value
 * computed at runtime could not hide from it.
 */
function datedCodesFromCatalogue(): string[] {
  const src = readFileSync(CATALOGUE, 'utf8');
  const codes: string[] = [];
  // Entries are `{ code: "x", ... }`; an entry carrying `introducedAt:` before the next `code:`
  // is a dated one. Splitting on `code:` keeps each entry's own window.
  const chunks = src.split(/\bcode:\s*/).slice(1);
  for (const chunk of chunks) {
    const code = /^["']([^"']+)["']/.exec(chunk)?.[1];
    if (!code) continue;
    if (/\bintroducedAt:\s*["']/.test(chunk)) codes.push(code);
  }
  return codes;
}

/**
 * Codes that guard a BRANCH of a route rather than a route, so the decorator comparison cannot
 * read them. Declared here with the test that asserts what the declaration claims instead —
 * never a path skip, which would swallow every future entry too.
 */
const BRANCH_GUARDED = new Set([
  'declared-act.article-15-d.declare',
  'gate.medical-document.read',
]);

const OFFICE_CREATED = new Date('2026-11-09T11:03:01.399Z');
const AFTER = new Date('2026-11-11T00:00:00.000Z');
const BEFORE = new Date('2026-10-01T00:00:00.000Z');

const base = {
  introducedAt: AFTER,
  officeCreatedAt: OFFICE_CREATED,
  grantedHere: false,
  dismissedHere: false,
};

describe('decision 131 — when is a code «جديدة» for an office', () => {
  it('is marked when it arrived after the office and nobody here has dealt with it', () => {
    expect(isMarkedNew(base)).toBe(true);
  });

  it('CONDITION 1 — a code with no arrival date predates the mark and is never new', () => {
    /*
     * NULL is the 230 codes that existed when the column landed. Marking them would show every
     * office its whole catalogue, and an administrator handed 230 green marks learns to ignore
     * the mark — which is what would make it useless for the one code that closes a button.
     */
    expect(isMarkedNew({ ...base, introducedAt: null })).toBe(false);
  });

  it('CONDITION 1 — a code that arrived BEFORE the office was created is not new to it', () => {
    /*
     * The half that protects a newly-registered office. Its first login must not meet 232 marks.
     * ⚠️ AT the office's own createdAt counts as NOT new: a code that arrived in the same instant
     * the office did is part of what the office started with.
     */
    expect(isMarkedNew({ ...base, introducedAt: BEFORE })).toBe(false);
    expect(isMarkedNew({ ...base, introducedAt: OFFICE_CREATED })).toBe(false);
  });

  it('CONDITION 2 — granting it to a role clears the mark, which IS criterion 4', () => {
    // «يعطيها لدور» — the grant is already recorded as a RolePermission row, so it needs no
    // second record. Tenant-scoped, so it clears in THIS office only.
    expect(isMarkedNew({ ...base, grantedHere: true })).toBe(false);
  });

  it('CONDITION 3 — ruling on it without granting clears the mark too', () => {
    // «أو يقرّر فيها» — the administrator looked and chose not to grant it. The one state
    // nothing else in the schema can express, which is why the dismissal table exists at all.
    expect(isMarkedNew({ ...base, dismissedHere: true })).toBe(false);
  });
});

describe('decision 131 — what the notification says a code controls', () => {
  /** Every code in the seed catalogue that carries an arrival date, and so can be marked. */
  const datedCodes = datedCodesFromCatalogue();

  it('is not vacuous — the catalogue really does declare some dated codes', () => {
    // Without this, a parser that drifted would make the next test pass by comparing two empty
    // sets, which is the shape `screen-route-permission-fit.py` asserts against for the same
    // reason. Two codes today; it may only grow.
    expect(datedCodes.length).toBeGreaterThan(0);
  });

  it('covers EXACTLY the codes that can be marked, in both directions', () => {
    /*
     * A code with no arrival date is never shown in this sentence, so an entry for it is a line
     * nobody reads that still has to be maintained — and a DATED code with no entry is a
     * notification that cannot answer «تتحكّم في», which is the slot decision 131 §5 is about.
     */
    expect(
      Object.keys(PERMISSION_CONTROLS).sort(),
      'the control map and the set of markable codes disagree. A new permission needs BOTH an ' +
        '`introducedAt` in the catalogue and an entry here naming what it guards — the ' +
        'notification has a slot for it and a guess is not allowed to fill it.',
    ).toEqual([...datedCodes].sort());
  });

  it('names at least one real thing for every code — a code that controls nothing is a defect', () => {
    for (const [code, controls] of Object.entries(PERMISSION_CONTROLS)) {
      expect(
        controls.screen !== null || controls.routes.length > 0,
        `${code} declares neither a screen nor a route. A permission that guards nothing is ` +
          'either dead or mis-declared, and the notification would tell an administrator to ' +
          'decide about something with no observable effect.',
      ).toBe(true);
    }
  });

  it('DERIVED, NOT AUTHORED — every declared route really is decorated with that code', () => {
    /*
     * 🔴 THE CHECK THAT MAKES THE DECLARATION HONEST.
     *
     * The map cannot be derived at RUNTIME: the api image does not contain `apps/web`, and a
     * Nest decorator is not a route table without booting the app. So it is declared here and
     * proven against the controllers, exactly as `permission-catalogue-parity.spec.ts` proves
     * the web fixture against the seed. Move a decorator and this fails by name.
     */
    /*
     * 🔴 WIDENED 2026-11-16 — AND THE WIDENING IS THE POINT, NOT A TIDY-UP.
     *
     * This read ONE controller, and the loop below skips any code it finds no decorator for
     * («guarded somewhere this spec does not read»). That skip is right for a code genuinely
     * outside the files listed here — and it means such a code's declaration is PROVEN BY
     * NOTHING. OWNER DECISION 128's `license-renewal.declare` is gated on
     * `broker-license.controller.ts`, so its route would have been accepted on trust, in the one
     * map whose entire purpose is not being authored.
     *
     * ⚠️ So a controller joins this list the moment a declared code is gated there, and
     * `UNREAD_BY_THIS_SPEC` is what stops the skip quietly covering a third one.
     */
    /*
     * 🔴 EVERY CODE A DECORATOR NAMES, WHETHER IT IS QUOTED OR A CONSTANT.
     *
     * The first version read `/'([^']+)'/g` over the decorator's arguments — so it saw a quoted
     * code and NOTHING ELSE. Measured 2026-12-02 across the api's controllers:
     *
     *     `@RequirePermissions(CONSTANT)`      2 handlers  (owner decisions 185/187's transfer)
     *     `@RequirePermissions(...CONSTANT)`   9 handlers  (the picker searches)
     *
     * ⟶ So ELEVEN guarded handlers were invisible to this spec, and the nine had been for as long
     *   as they have existed. None of their codes is in the mark map, so nothing ever failed —
     *   which is the point: **a matcher that reads only the shape the good cases use reports a
     *   silent hole as full coverage.** The same class as message 65 §6's three dead tab hrefs,
     *   written `href: (id) => …` where the matcher expected a literal.
     *
     * ⚠️ AND THE RESOLUTION IS ASSERTED NON-VACUOUS. An identifier that resolves to nothing fails
     * BY NAME rather than contributing zero codes, because contributing zero is exactly what the
     * old matcher did and it looked like success.
     */
    function codesIn(decorator: string): string[] {
      // An apostrophe in a comment between two codes («a cheque's picture») is not a quote.
      const args = decorator.replace(/\/\/[^\n]*/g, '');
      const quoted = [...args.matchAll(/'([^']+)'/g)].map((m) => m[1]);
      if (quoted.length > 0) return quoted;

      const identifiers = [...args.matchAll(/\b([A-Z][A-Z0-9_]+)\b/g)].map(
        (m) => m[1],
      );
      const resolved: string[] = [];
      for (const name of identifiers) {
        /*
         * Searched across `apps/api/src`, because a decorator's constant may live in the module's
         * own config (`transfer.config.ts`) or in a shared one (`picker-search.config.ts`).
         * ⚠️ Comments are STRIPPED first — the recorded comment-quotes-the-pattern class, which
         * this repository's own comments trigger constantly.
         */
        /*
         * ⚠️ THREE THINGS MADE THIS AFFORDABLE AGAIN, AND NONE OF THEM CHANGES THE ANSWER:
         * the sources are read and stripped ONCE (`strippedApiSources`), the pattern is built
         * once per NAME rather than once per (name, file), and a name already resolved is not
         * resolved a second time — nine of the eleven guarded handlers share one constant.
         * ⛔ Same files, same stripping, same expression, same hits.
         */
        const hits = RESOLVED_CONSTANTS.get(name) ?? [];
        if (!RESOLVED_CONSTANTS.has(name)) {
          /*
           * 🔴 `\b` AFTER THE NAME, AND A PLANT IS WHAT ASKED FOR IT. Without it
           * `export const TRANSFER_PERMISSION[^=]*=` matches a declaration renamed to
           * `TRANSFER_PERMISSION_PLANT` — `[^=]*` eats the suffix — so a constant moved by
           * APPENDING to its name resolved as though nothing had happened, and this guard's own
           * non-vacuity plant reported success. ⚠️ Measured on 25 December: with that plant in
           * place and no `\b`, 12 of 12 passed; with `\b`, the assertion fires BY NAME.
           */
          const pattern = new RegExp(
            `export const ${name}\\b[^=]*=\\s*([^;]+);`,
          );
          for (const text of strippedApiSources()) {
            const decl = pattern.exec(text);
            if (decl) {
              hits.push(
                ...[...decl[1].matchAll(/'([^']+)'/g)].map((m) => m[1]),
              );
            }
          }
          RESOLVED_CONSTANTS.set(name, hits);
        }
        expect(
          hits.length,
          `${name} is named by a @RequirePermissions decorator and resolves to NO code — ` +
            `either the constant moved or this resolver is stale. A constant contributing zero ` +
            `codes is indistinguishable from a handler with no guard at all.`,
        ).toBeGreaterThan(0);
        resolved.push(...hits);
      }
      return resolved;
    }

    const CONTROLLERS: readonly (readonly [string, readonly string[]])[] = [
      ['legal-values', ['compliance-risk', 'legal-value.controller.ts']],
      // Closing stage 1 — the application forms the office fills with its customers.
      ['application-forms', ['office-form', 'filled-form.controller.ts']],
      // Module 17 — the statement of account, its schedule and the list of what was sent.
      [
        'customer-statements,customer-messages',
        ['customer-statement', 'customer-statement.controller.ts'],
      ],
      // Module 7 item 16.
      ['invoices', ['finance', 'invoice.controller.ts']],
      ['opening-balances', ['finance', 'opening-balance.controller.ts']],
      // Module 8.
      ['trust-account', ['finance', 'trust-account.controller.ts']],
      ['money-settings', ['finance', 'money-settings.controller.ts']],
      ['cheques', ['finance', 'cheque.controller.ts']],
      ['unpaid-premiums', ['finance', 'unpaid-premium.controller.ts']],
      ['claim-money', ['finance', 'claim-money.controller.ts']],
      // Module 14.
      ['trust-account', ['finance', 'voucher-cancellation.controller.ts']],
      ['unpaid-premiums', ['finance', 'carried-payment.controller.ts']],
      ['papers', ['paper', 'paper.controller.ts']],
      ['office-data-exports', ['office-export', 'office-export.controller.ts']],
      ['broker-license', ['compliance-risk', 'broker-license.controller.ts']],
      // 2026-11-30 — the three codes owner decisions 167/7, 167/9 and 168 minted. The spec
      // refused each of them BY NAME until its controller was listed here, which is the guard
      // doing exactly what its message says: a declared route proven by nothing is a guess.
      ['commission', ['commission', 'commission.controller.ts']],
      ['ledger', ['ledger', 'ledger.controller.ts']],
      ['field-grades', ['field-grade', 'field-grade.controller.ts']],
      [
        'office-standards',
        ['office-standard', 'office-standard.controller.ts'],
      ],
      ['privacy-report', ['privacy-report', 'privacy-report.controller.ts']],
      // Module 18 — one file, three controllers: the cases, a policy's end notices, the window.
      [
        'renewal-cases,policies,renewal-settings',
        ['renewal', 'renewal.controller.ts'],
      ],
      // 2026-12-27 — module 13's three controllers, one prefix each.
      ['broker-moves', ['broker-relations', 'broker-move.controller.ts']],
      [
        'co-brokerage-agreements',
        ['broker-relations', 'co-brokerage.controller.ts'],
      ],
      [
        'license-wind-down',
        ['broker-relations', 'license-wind-down.controller.ts'],
      ],
      // Module 3 item 5 (2026-12-27).
      ['customers', ['customer', 'customer-disability.controller.ts']],
      // Module 3 item 11 (2026-12-27).
      ['imports', ['customer', 'legacy-import.controller.ts']],
      // 2026-12-28 — module 15 parts 0–2: the split-off close code, the national list, the
      // office's list-age limits, the customer's answer about public positions, the rating's
      // review.
      [
        'transaction-monitoring-alerts',
        ['compliance-risk', 'transaction-monitoring.controller.ts'],
      ],
      [
        'watchlist-national/imports',
        ['customer', 'national-list.controller.ts'],
      ],
      ['screening-list-age', ['customer', 'screening-list-age.controller.ts']],
      ['pep-declarations', ['customer', 'pep-declaration.controller.ts']],
      ['risk-rating-reviews', ['customer', 'risk-review.controller.ts']],
      // 2026-12-28 — module 15 part 3's two controllers, one prefix each.
      ['aml-program', ['aml-program', 'aml-program.controller.ts']],
      // 2026-12-29 — module 12's seven controllers, one prefix each.
      [
        'complaint-mechanism',
        ['customer-service', 'complaint-mechanism.controller.ts'],
      ],
      ['training', ['regulatory-returns', 'training.controller.ts']],
      ['backup-deletions', ['record-life', 'backup-deletions.controller.ts']],
      [
        'regulator-submissions',
        ['regulatory-returns', 'regulator-submission.controller.ts'],
      ],
      [
        'brokerage-statement',
        ['regulatory-returns', 'brokerage-statement.controller.ts'],
      ],
      [
        'insurer-violations',
        ['regulatory-returns', 'insurer-violation.controller.ts'],
      ],
      [
        'regulator-correspondence',
        ['regulatory-returns', 'regulator-correspondence.controller.ts'],
      ],
      [
        'daily-activity-report',
        ['regulatory-returns', 'daily-report.controller.ts'],
      ],
      ['suspicion-reports', ['aml-program', 'suspicion-report.controller.ts']],
      ['retention-schedule', ['pdpl', 'retention-schedule.controller.ts']],
      /*
       * 🔴 OWNER DECISION 189 — the consent text's own controller, added in the same commit as its
       * entry above because this spec's own refusal is what asks for it: «declared routes are
       * proven by NOTHING: no decorator for it exists in any controller this spec reads».
       *
       * ⚠️ AND THE FIRST ATTEMPT GOT THE SHAPE WRONG — a bare path string where this list holds
       * `[prefix, [dir, file]]` tuples. `tsc` was happy, because a string is assignable nowhere
       * useful in a tuple array and the error surfaced as the same «proven by NOTHING» failure
       * rather than as a type error; the fix was to read a neighbouring entry.
       */
      ['consent-text', ['pdpl', 'consent-text.controller.ts']],
      /*
       * 🔴 TWO PREFIXES IN ONE FILE, which is why the entry names a LIST. `provider.controller.ts`
       * declares `ProviderOfficeRegistrationController` on `provider/brokerage-offices` and
       * `ProviderInsurerRegistrationController` on `provider/insurance-companies`, and owner
       * decision 168's four routes are split across both.
       *
       * The first version of this loop read `@Controller('…')` ONCE per file and attributed every
       * route in it to that prefix — so the four company routes would have been reported under
       * the office path, and this spec would have called four correct declarations wrong. It
       * segments by class now.
       */
      [
        'provider/brokerage-offices,provider/insurance-companies',
        ['provider', 'provider.controller.ts'],
      ],
      /*
       * 2026-12-02 — owner decisions 185/187's transfer code. The spec refused it BY NAME
       * («proven by NOTHING: no decorator for it exists in any controller this spec reads») until
       * this line landed, which is the fourth time this guard has made a declaration earn itself.
       */
      ['owner-transfers', ['transfer', 'transfer.controller.ts']],
      /*
       * 2026-12-22 — walk finding S7's `user.mfa.reset`. The spec refused it BY NAME for the fifth
       * time in this guard's life («proven by NOTHING: no decorator for it exists in any controller
       * this spec reads») until this line landed.
       */
      ['admin/users', ['rbac/controllers', 'user-admin.controller.ts']],
      /*
       * 2026-12-14 — owner decision 200 ruling 1's working-week code. The spec refused it BY NAME
       * («proven by NOTHING: no decorator for it exists in any controller this spec reads») until
       * this line landed, which is the FIFTH time this guard has made a declaration earn itself.
       */
      ['calendar/working-week', ['calendar', 'working-week.controller.ts']],
      /*
       * 2026-12-24 — module 5's two agreement codes (owner decision 211). TWO controllers,
       * because the codes are named on two: the agreement's own routes, and the insurer file's
       * two reads, which admit them so an agreement reader can open the file the tab is on.
       */
      [
        'insurers/:insurerId/agreement',
        ['insurer', 'insurer-agreement.controller.ts'],
      ],
      ['insurers', ['insurer', 'insurer.controller.ts']],
      /* 2026-12-24 — owner decision 217's mark on the insurers list, under the same two codes. */
      [
        'insurer-agreements',
        ['insurer', 'insurer-agreement-marks.controller.ts'],
      ],
      // MODULE 6 (2026-12-24) — five codes over four controllers, one prefix each.
      ['data-transfers', ['rfq', 'data-transfer.controller.ts']],
      // Module 19 part 1 — the company's side of the portal, where all seven gate codes are read.
      ['company-gate', ['insurer-gate', 'gate-company.controller.ts']],
      // Module 19 part 2 — issuing, the changes, the money and the renewal notice.
      ['company-gate', ['gate-policy', 'gate-policy-company.controller.ts']],
      [
        'insurance-applications',
        ['placement-follow-up', 'insurance-application.controller.ts'],
      ],
      [
        'quotation-letters',
        ['placement-follow-up', 'quotation-letter.controller.ts'],
      ],
      ['cover-notes', ['placement-follow-up', 'cover-note.controller.ts']],
      // MODULE 10 — the six codes for following a claim, in the claim's two new controllers.
      ['claims', ['claim', 'claim-follow.controller.ts']],
      ['claim-settings', ['claim', 'claim-settings.controller.ts']],
      // MODULE 4 — the mandate, its text, and telling customers of a changed privacy notice.
      ['mandates', ['mandate', 'mandate.controller.ts']],
      ['mandate-text', ['mandate', 'mandate-text.controller.ts']],
      [
        'privacy-notice-deliveries',
        ['pdpl', 'privacy-notice-delivery.controller.ts'],
      ],
      // MODULE 16 (2026-12-28) — staff: fitness, vacancies, the officer, leaving.
      ['job-titles', ['staff', 'job-title.controller.ts']],
      ['employees', ['staff', 'employee-fitness.controller.ts']],
      ['employees', ['staff', 'employee-leaving.controller.ts']],
      [
        'partner-shares,co-brokerage-agreements/:agreementId/policies',
        ['commission', 'partner-share.controller.ts'],
      ],
      ['employees', ['supporting-operations', 'employee.controller.ts']],
      [
        'office-staff,office-vacancies',
        ['staff', 'office-staff.controller.ts'],
      ],
      ['data-protection-officers', ['staff', 'dpo-officer.controller.ts']],
      // CLOSING STAGE 1, part 3.
      ['privacy-rounds', ['privacy-program', 'privacy-program.controller.ts']],
      [
        'access-recertification',
        ['rbac', 'controllers/access-recertification.controller.ts'],
      ],
      [
        'temporary-permissions,access-requests',
        ['access-request', 'access-request.controller.ts'],
      ],
      ['office-forms', ['office-form', 'office-form.controller.ts']],
      [
        'needs-questionnaires',
        ['needs-assessment', 'questionnaire.controller.ts'],
      ],
      // MODULE 11 item 9 — the full assessment on the directorate's own form.
      ['dpia-assessments', ['pdpl', 'dpia-assessment.controller.ts']],
    ];

    const pairs: { code: string; route: string }[] = [];
    for (const [expectedPrefix, relative] of CONTROLLERS) {
      const controllers = readFileSync(
        join(API_SRC, 'modules', ...relative),
        'utf8',
      );
      /*
       * One SEGMENT per `@Controller(…)` in the file, so a route is attributed to the class it is
       * actually in. A file with one class yields one segment and behaves exactly as before.
       */
      const starts = [...controllers.matchAll(/@Controller\('([^']+)'\)/g)];
      expect(
        starts.map((m) => m[1]).join(','),
        `the controller prefix moved on ${relative.join('/')}`,
      ).toBe(expectedPrefix);

      for (let i = 0; i < starts.length; i += 1) {
        const prefix = starts[i][1];
        const from = starts[i].index ?? 0;
        const to =
          i + 1 < starts.length ? (starts[i + 1].index ?? 0) : undefined;
        const segment = controllers.slice(from, to);

        /*
         * `@RequirePermissions(…)` and `@Get('y')` / `@Post()`, IN EITHER ORDER.
         *
         * 🔴 EITHER ORDER, AND THE FIRST VERSION READ ONLY ONE. It matched
         * `@RequirePermissions` followed by a verb — Nest does not care which comes first, so a
         * handler writing the verb first was invisible to this spec. Measured 2026-12-02: two
         * handlers in the api wrote it that way (both in `transfer.controller.ts`), and this
         * spec refused their code BY NAME rather than reporting a silent hole, which is the
         * guard working — but it named the wrong cause.
         */
        const DECORATED =
          /@RequirePermissions\(([^)]*)\)\s*@(Get|Post|Put|Patch|Delete)\(([^)]*)\)|@(Get|Post|Put|Patch|Delete)\(([^)]*)\)\s*@RequirePermissions\(([^)]*)\)/g;
        for (const m of segment.matchAll(DECORATED)) {
          const [args, verb, rawPath] =
            m[1] !== undefined ? [m[1], m[2], m[3]] : [m[6], m[4], m[5]];
          const path = rawPath.replace(/'/g, '').trim();
          const route = `${verb.toUpperCase()} /${prefix}${path ? `/${path}` : ''}`;
          for (const code of codesIn(args)) {
            pairs.push({ code, route });
          }
        }
      }
    }
    expect(
      pairs.length,
      'parsed no routes — the matcher drifted',
    ).toBeGreaterThan(0);

    for (const [code, controls] of Object.entries(PERMISSION_CONTROLS)) {
      if (BRANCH_GUARDED.has(code)) continue;
      const real = pairs.filter((p) => p.code === code).map((p) => p.route);
      if (real.length === 0) {
        /*
         * The skip, DECLARED rather than silent. A code reaching here is guarded in a file this
         * spec does not read, so its declared routes are proven by nothing — tolerable only
         * while the list names it and says why.
         */
        expect(
          UNREAD_BY_THIS_SPEC.has(code),
          `${code}'s declared routes are proven by NOTHING: no decorator for it exists in any ` +
            'controller this spec reads. Add that controller to CONTROLLERS above, or declare ' +
            'the code in UNREAD_BY_THIS_SPEC with the reason it cannot be read.',
        ).toBe(true);
        continue;
      }
      expect(
        [...controls.routes].sort(),
        `${code}'s declared routes disagree with the decorators on ` +
          CONTROLLERS.map(([, r]) => r.join('/')).join(' / '),
      ).toEqual(real.sort());
    }
  });

  it('a BRANCH-guarded code names its branch, and is exempted from the decorator check BY NAME', () => {
    /*
     * 🔴 THE ONE SHAPE THE DECORATOR COMPARISON CANNOT READ, declared rather than tolerated.
     *
     * `declared-act.article-15-d.declare` does not gate a route. It gates a BRANCH of
     * `POST /rfqs` — the declaration an employee makes when a request goes to fewer than three
     * insurers with no exemption — and that route's own decorator says `rfq.create`.
     *
     * Two wrong answers were available. Naming `POST /rfqs` flat would tell an administrator
     * this code guards the whole of quote requesting, which is false for 84.3% of requests.
     * Letting the comparison run would fail, and the only way to make it pass would be to
     * weaken the comparison for everybody.
     *
     * ⟶ So the entry is EXEMPT BY NAME and this test asserts what the exemption claims instead:
     *   the declared text names the route AND marks it as a branch, and the route it names is
     *   real. A declaration that stopped doing either fails here.
     */
    for (const code of BRANCH_GUARDED) {
      const controls = PERMISSION_CONTROLS[code];
      expect(
        controls,
        `${code} is declared branch-guarded but has no entry`,
      ).toBeDefined();
      expect(controls.routes).toHaveLength(1);
      expect(
        controls.routes[0],
        `${code} is branch-guarded, so its declared control must say so — otherwise an ` +
          'administrator reads it as gating the whole route',
      ).toMatch(
        // Module 19: a medical paper is the branch of the route that opens every paper.
        /^(POST \/rfqs|GET \/company-gate\/documents\/:id\/file) \(.*branch\)$/,
      );
    }

    // Non-vacuity, and the second direction: the exemption list must not name a code that is
    // not in the map, which is how a stale exemption hides a missing entry.
    expect(BRANCH_GUARDED.size).toBeGreaterThan(0);
    for (const code of BRANCH_GUARDED) {
      expect(Object.keys(PERMISSION_CONTROLS)).toContain(code);
    }
  });

  it('every entry names a SCREEN exactly when the nav map names its code, and a ROUTE otherwise', () => {
    /*
     * Decision 131 §5 asks for «أيّ شاشة أو زرّ», and this is the two-directional check that keeps
     * the answer true as screens arrive.
     *
     * ## ✅ ITS TITLE CHANGED ON 2026-12-02, AND THE OLD ONE IS KEPT HERE AS HISTORY
     *
     * It used to read «🔴 and both markable codes are route-only today, which is reported rather
     * than papered over», with this measurement beneath it: *MEASURED 2026-11-14: neither
     * `legal-value.read` nor `legal-value.declare` appears in the nav map at all, because module 1
     * built the legal-values API and its screen is not built. So the first two marks this product
     * will ever show both fall back to naming a ROUTE.* And it ended with its own death
     * condition: *⟶ The day `/legal-values` ships, this test fails and the map gains its screen.*
     *
     * ⟶ `/office-legal-values` shipped (OWNER DECISION 138), this test FAILED BY NAME, and both
     *   entries gained `screen: '/office-legal-values'`. ⛔ The title is corrected rather than left
     *   to rot: a name that contradicts its body is a false record where a reader looks first,
     *   which is message 62's own lesson about twenty-two reversed e2e tests.
     *
     * The property it asserts is UNCHANGED and is stronger than either title: naming a screen that
     * does not exist is a guess in the one sentence an administrator reads before deciding who may
     * do something — and naming a route when a screen DOES exist throws away the better answer.
     */
    const nav = readFileSync(DESTINATIONS, 'utf8');
    for (const [code, controls] of Object.entries(PERMISSION_CONTROLS)) {
      const namedInNav = nav.includes(`'${code}'`);
      expect(
        namedInNav,
        `${code} now appears in the nav map, so the notification can name a SCREEN instead of a ` +
          'route — set `screen` on its entry in PERMISSION_CONTROLS.',
      ).toBe(controls.screen !== null);
    }
    // Non-vacuity: the file really is the nav map and really does name codes.
    expect(nav).toContain('permissions:');
  });

  it('a code with no entry still produces a notice rather than vanishing', () => {
    /*
     * The failure mode this guards: an administrator is never told a permission exists. Decision
     * 131 grants nothing, so the notification is the ONLY way anyone learns a code is there —
     * dropping it from the bell because its controls are unknown is strictly worse than saying
     * "it arrived and we cannot say what it guards".
     */
    const notice = noticeFor('zz.not.in.the.map');
    expect(notice.code).toBe('zz.not.in.the.map');
    expect(notice.screen).toBeNull();
    expect(notice.routes).toEqual([]);
  });
});
