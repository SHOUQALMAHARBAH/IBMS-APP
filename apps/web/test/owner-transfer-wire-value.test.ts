import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { TRANSFER_REASON_MIN_LENGTH } from '../components/transfer/transfer.styles';
import { NOTIFICATION_KINDS } from '../lib/notification/notification-api';

/**
 * «نقل العميل لموظف آخر» — THE THREE THINGS THAT CROSS THE WORKSPACE BOUNDARY HERE.
 *
 * `apps/web` does not depend on `apps/api` and there is no shared package, so three facts are
 * COPIES and each fails differently if the copy drifts:
 *
 *   1. **The three record kinds.** `transfer-api.ts` types them as a union of string literals and
 *      posts them in the PATH. A renamed member compiles and then 400s on one of three paths —
 *      the quietest of the three failures, because the other two go on working.
 *   2. **The reason's floor.** The screen enables its button at 10 characters and the api refuses
 *      below 10. Raise one without the other and the reader gets a refusal the screen told them
 *      would not come, or a button that is dead for a reason it will not explain.
 *   3. **The notification kind.** The bell's `NOTIFICATION_LABEL_KEY` is a total `Record` over the
 *      web's own union, so the COMPILER catches a missing word — but it cannot see that the union
 *      still matches the api's. A kind the api sends and the web does not list reaches
 *      `NOTIFICATION_LABEL_KEY[kind]` as `undefined` and renders a BLANK line in the bell.
 *
 * ⚠️ THE api's HALVES ARE READ AS TEXT, not imported — this file runs in the web workspace, whose
 * `tsconfig` does not reach `apps/api/src`. Every matcher is asserted non-vacuous before it is
 * used: the recorded empty-dictionary lesson is that a slicer finding nothing makes both sides
 * read as empty and the comparison then passes between two absences.
 */
const API = join(__dirname, '..', '..', 'api', 'src');
const SCHEMA = join(
  __dirname,
  '..',
  '..',
  '..',
  'packages',
  'db',
  'prisma',
  'schema.prisma',
);

/** Strip comments FIRST — the recorded comment-quotes-the-pattern class, eighteen instances. */
function sourceWithoutComments(file: string): string {
  const raw = readFileSync(file, 'utf8');
  return raw.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
}

describe('«نقل العميل لموظف آخر» agrees across the workspace boundary', () => {
  it('the three record kinds are the Prisma enum’s own members', () => {
    const schema = readFileSync(SCHEMA, 'utf8');
    const block = /enum OwnerTransferRecordKind \{([^}]+)\}/.exec(schema);
    expect(
      block,
      'OwnerTransferRecordKind is not in schema.prisma — the matcher is stale',
    ).not.toBeNull();

    const members = (block as RegExpExecArray)[1]
      .split('\n')
      .map((l) => l.replace(/\/\/.*/, '').trim())
      .filter((l) => /^[A-Z_]+$/.test(l));
    expect(members.length).toBe(3);

    // The web's own union, read from its source rather than from a value — a TYPE has no runtime
    // form to compare, so the declaration itself is the evidence.
    const web = sourceWithoutComments(
      join(__dirname, '..', 'lib', 'transfer', 'transfer-api.ts'),
    );
    const union = /export type OwnerTransferRecordKind =([^;]+);/.exec(web);
    expect(union, 'the web union is not where the matcher looks').not.toBeNull();

    const webMembers = [...(union as RegExpExecArray)[1].matchAll(/'([A-Z_]+)'/g)].map(
      (m) => m[1],
    );
    expect(webMembers.length).toBe(3);
    expect([...webMembers].sort()).toEqual([...members].sort());
  });

  it('and the api maps a column for every one of them', () => {
    const cfg = sourceWithoutComments(
      join(API, 'modules', 'transfer', 'transfer.config.ts'),
    );
    // ⚠️ `OWNER_COLUMN` is a TOTAL `Record` in TypeScript, so a missing kind is already a compile
    // error. What this adds is that the PROSPECT's column is the odd one — a copy-paste that gave
    // it `ownerUserId` would compile and then fail at runtime on one of three paths.
    expect(cfg).toMatch(/CUSTOMER\]:\s*'ownerUserId'/);
    expect(cfg).toMatch(/LEAD\]:\s*'ownerUserId'/);
    expect(cfg).toMatch(/PROSPECT\]:\s*'salesOwnerUserId'/);
  });

  it('the reason floor is the same number on both sides, and in the database CHECK', () => {
    /*
     * 🔴 THE api's FLOOR IS NOT A LITERAL, AND THIS ASSERTION'S OWN NON-VACUITY GUARD IS WHAT
     * FOUND THAT OUT. The first version matched `TRANSFER_REASON_MIN_LENGTH\s*=\s*(\d+)` in
     * `transfer.config.ts` and read `null` — because `check:declaration-floor` had meanwhile
     * refused the literal there and the constant is now a RE-EXPORT of
     * `DECLARATION_REASON_MIN_LENGTH`, whose one home is `common/declaration-reason.ts`.
     *
     * ⟶ So the matcher follows the value to that home, and asserts the re-export BY SHAPE on the
     *   way past. ⚠️ Without the `expect(...).not.toBeNull()` this would have compared the web's
     *   10 against a `NaN` and passed or failed for the wrong reason — the recorded
     *   empty-dictionary lesson, in its smallest possible form.
     */
    const cfg = sourceWithoutComments(
      join(API, 'modules', 'transfer', 'transfer.config.ts'),
    );
    expect(
      cfg,
      'the api no longer re-exports the shared declaration floor — it may have grown a literal of its own again',
    ).toMatch(
      /TRANSFER_REASON_MIN_LENGTH\s*=\s*DECLARATION_REASON_MIN_LENGTH/,
    );

    const home = sourceWithoutComments(
      join(API, 'common', 'declaration-reason.ts'),
    );
    const m = /DECLARATION_REASON_MIN_LENGTH\s*=\s*(\d+)/.exec(home);
    expect(m, 'the shared declaration floor is not where the matcher looks').not.toBeNull();
    expect(Number((m as RegExpExecArray)[1])).toBe(TRANSFER_REASON_MIN_LENGTH);

    /*
     * AND THE THIRD COPY IS THE CONSTRAINT, which is the one that cannot be got past. A DTO more
     * lenient than the CHECK moves the refusal to a 500 with no code — message 61's recorded
     * lesson — and one more lenient the other way refuses rows the DTO accepted.
     */
    const migration = readFileSync(
      join(
        __dirname,
        '..',
        '..',
        '..',
        'packages',
        'db',
        'prisma',
        'migrations',
        '20261231120000_owner_transfer',
        'migration.sql',
      ),
      'utf8',
    );
    expect(migration).toContain(
      `length(btrim("reason")) >= ${TRANSFER_REASON_MIN_LENGTH}`,
    );
  });

  it('the bell kind exists on both sides', () => {
    const api = sourceWithoutComments(
      join(API, 'modules', 'notification', 'notification.config.ts'),
    );
    const block = /NOTIFICATION_KINDS = \[([\s\S]*?)\] as const;/.exec(api);
    expect(block, 'NOTIFICATION_KINDS is not where the matcher looks').not.toBeNull();

    const apiKinds = [...(block as RegExpExecArray)[1].matchAll(/'([a-z_]+)'/g)].map(
      (m) => m[1],
    );
    expect(apiKinds.length).toBeGreaterThan(8);
    expect(apiKinds).toContain('owner_transfer_received');
    // Both directions: a kind on either side alone is a blank bell line or a dead label.
    expect([...apiKinds].sort()).toEqual([...NOTIFICATION_KINDS].sort());
  });

  it('and the acknowledgement route is the one the bell posts to', () => {
    const controller = sourceWithoutComments(
      join(API, 'modules', 'transfer', 'transfer.controller.ts'),
    );
    expect(controller).toMatch(/@Controller\('owner-transfers'\)/);
    expect(controller).toMatch(/@Post\('acknowledge'\)/);

    const web = sourceWithoutComments(
      join(__dirname, '..', 'lib', 'notification', 'notification-api.ts'),
    );
    expect(web).toContain("apiPost('/owner-transfers/acknowledge'");
  });
});
