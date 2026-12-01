import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * OWNER DECISION 167/7 AND 167/9 — TWO RULINGS THAT BOTH SPLIT A READ OUT OF A WRITE.
 *
 * 167/7: «"فتح نافذة نسبة العمولة" تُشال من الدور الجاهز للالتزام؛ الالتزام يرى النسب ولا يغيّرها».
 * 167/9: «الدور الجاهز للمدير يأخذ قراءة جدول الاحتفاظ» — her explicit, single exception to the
 * standing rule that a role is never granted a code to make a screen work.
 *
 * ## WHY THEY ARE ONE FILE
 *
 * Both rulings were unbuildable as written for the SAME reason: one code gated the reading and the
 * writing of one table, so «sees but does not change» had no expression. Each needed a read code
 * split out, and the two halves of each pair are asserted here side by side.
 *
 * ## ⚠️ AND THE GRANTS ARE ASSERTED IN BOTH DIRECTIONS, WHICH IS THE WHOLE POINT
 *
 * One of these codes is granted to a role and the other is not, by two different rules — her
 * explicit exception, and the standing no-grant rule she did not lift. A test that only checked
 * «the code exists» would pass against either of them wired the other way round.
 */

const REPO = join(__dirname, '..', '..', '..', '..', '..');
const SEED = readFileSync(
  join(REPO, 'packages', 'db', 'prisma', 'seed-data', 'permissions.ts'),
  'utf8',
);

/** Comment-free source. The notes above each row QUOTE the roles being discussed. */
function code(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/[^\n]*/g, (_m, p: string) => p);
}

/** The `roles:` array of one permission row, read off the comment-free seed. */
function rolesOf(permissionCode: string): string[] {
  const src = code(SEED);
  const at = src.indexOf(`code: "${permissionCode}"`);
  expect(at, `${permissionCode} is not a declared permission`).toBeGreaterThan(
    -1,
  );
  const m = /roles:\s*\[([^\]]*)\]/.exec(src.slice(at));
  expect(m, `${permissionCode} declares no roles array`).not.toBeNull();
  return (m as RegExpExecArray)[1]
    .split(',')
    .map((r) => r.trim())
    .filter((r) => r.length > 0);
}

function readSrc(...parts: string[]): string {
  return code(readFileSync(join(REPO, ...parts), 'utf8'));
}

const COMMISSION_CONTROLLER = [
  'apps',
  'api',
  'src',
  'modules',
  'commission',
  'commission.controller.ts',
];
const RETENTION_CONTROLLER = [
  'apps',
  'api',
  'src',
  'modules',
  'pdpl',
  'retention-schedule.controller.ts',
];

describe('owner decision 167/7 — the commission-rate window', () => {
  it('🔴 COMPLIANCE no longer holds the code that ALTERS a rate', () => {
    expect(rolesOf('commission-rate.manage')).toEqual(['MANAGER']);
  });

  it('and a READ code exists, which is what makes «يرى النسب ولا يغيّرها» expressible at all', () => {
    // Non-vacuity: the row is declared. The grant assertion below is about its contents.
    expect(code(SEED)).toContain('code: "commission-rate.read"');
  });

  it('✅ and COMPLIANCE holds the read code — decision 181 ruling 1, answering the one open word', () => {
    /*
     * 🔴 THIS TEST ASSERTED THE OPPOSITE UNTIL 2026-12-01, AND IT WAS RIGHT TO.
     *
     * It read `toEqual([])` under the title «⛔ and the read code is granted to NOBODY — the
     * standing rule, not an oversight», and its own comment said why: *«her ruling's second clause
     * says Compliance sees the rates, and they will not until an office grants this. Reported in
     * the batch report; ⛔ not quietly granted here»*.
     *
     * That report is what produced decision 181. Her ruling 1: «دور الالتزام الجاهز يحمل
     * `commission-rate.read` ولا يحمل `commission-rate.manage`» — so 167/7's «الالتزام يرى النسب
     * ولا يغيّرها» is expressible AND expressed, and the refusal this test pinned is gone.
     *
     * ⛔ COMPLIANCE ALONE, asserted as an exact set rather than a `toContain`. Message 64's own
     * note predicted `[COMPLIANCE, MANAGER]`; 181 names one role, and MANAGER reaches both GET
     * routes on the manage code already (asserted below), so a second grant would have no word
     * behind it and 181 says «لا قياس عليه».
     */
    expect(rolesOf('commission-rate.read')).toEqual(['COMPLIANCE']);
  });

  it('⛔ and COMPLIANCE still does not hold the code that ALTERS a rate — both halves of her ruling', () => {
    // The direction that makes the grant above a SPLIT rather than a restoration. 167/7 removed
    // the manage code from Compliance; 181 gives back the reading and nothing else.
    expect(rolesOf('commission-rate.manage')).not.toContain('COMPLIANCE');
  });

  it('and BOTH GET routes take either code, so no current reader lost the table', () => {
    const controller = readSrc(...COMMISSION_CONTROLLER);
    const gets = [
      ...controller.matchAll(
        /@RequirePermissions\(([^)]*)\)\s*@Get\('([a-z]+)'\)/g,
      ),
    ].map((m) => ({ codes: m[1], route: m[2] }));
    /*
     * ⚠️ THE RATE ROUTES, NOT EVERY GET ON THIS CONTROLLER. A first version compared the whole
     * list and read `['agreements', 'entries', 'insurers']` — the commission LEDGER lives here too
     * and is gated on `financial-report.view`, which is a different screen and a different
     * decision. The split is asserted below so this narrowing cannot hide a route that quietly
     * moved onto a rate code.
     */
    const rateRoutes = gets.filter((g) => g.codes.includes('commission-rate.'));
    expect(rateRoutes.map((g) => g.route).sort()).toEqual([
      'agreements',
      'insurers',
    ]);
    for (const g of rateRoutes) {
      expect(g.codes).toContain("'commission-rate.read'");
      expect(g.codes).toContain("'commission-rate.manage'");
    }
    // And the ledger read is on its own code, which is what makes the filter above honest.
    expect(gets.find((g) => g.route === 'entries')?.codes).toContain(
      "'financial-report.view'",
    );
  });

  it('⛔ and the POST still takes the MANAGE code alone', () => {
    const m = /@RequirePermissions\(([^)]*)\)\s*@Post\(/.exec(
      readSrc(...COMMISSION_CONTROLLER),
    );
    expect(m).not.toBeNull();
    expect((m as RegExpExecArray)[1]).toContain("'commission-rate.manage'");
    // The direction that matters: a read code reaching the write route would make the split a lie.
    expect((m as RegExpExecArray)[1]).not.toContain("'commission-rate.read'");
  });
});

describe('owner decision 167/9 — the retention schedule read', () => {
  it('🔴 the MANAGER holds it — the owner’s explicit, single exception', () => {
    expect(rolesOf('retention-schedule.read')).toEqual(['MANAGER']);
  });

  it('⛔ and the two WRITE codes did not move', () => {
    // Her ruling is about READING. Granting either write code would have let the manager set or
    // confirm a retention period, which is the sixteenth maker/checker pair's own act.
    expect(rolesOf('retention-schedule.update')).not.toContain('MANAGER');
    expect(rolesOf('retention-schedule.confirm')).not.toContain('MANAGER');
  });

  it('and BOTH reads take all three codes, so no current reader lost the screen', () => {
    /*
     * ⚠️ TWO GET ROUTES, NOT ONE — and the second is why this is a loop. `GET /:id` reads one row
     * and was gated on the same two WRITE codes; a first version of this test asserted only the
     * list route and would have left the manager able to open the screen and refused on any row
     * they clicked.
     */
    const controller = readSrc(...RETENTION_CONTROLLER);
    const gets = [
      ...controller.matchAll(/@RequirePermissions\(([^)]*)\)\s*@Get\(/g),
    ];
    expect(gets).toHaveLength(2);
    for (const m of gets) {
      expect(m[1]).toContain("'retention-schedule.read'");
      expect(m[1]).toContain("'retention-schedule.update'");
      expect(m[1]).toContain("'retention-schedule.confirm'");
    }
  });

  it('⛔ and no write route takes the read code', () => {
    const controller = readSrc(...RETENTION_CONTROLLER);
    const writes = [
      /*
       * ⚠️ `[^)]*` RATHER THAN `[\s\S]*?` — a lazy any-character class still spans from one
       * route's decorator through the next route's, so the first version of this reported the
       * read code «inside» a POST that does not name it. A decorator's argument list has no
       * nested parentheses here, so the negated class is both correct and incapable of crossing
       * a route boundary.
       */
      ...controller.matchAll(
        /@RequirePermissions\(([^)]*)\)\s*@(Post|Put|Patch|Delete)\(/g,
      ),
    ];
    // Non-vacuity first: this screen HAS write routes, or the loop below proves nothing.
    expect(writes.length).toBeGreaterThan(0);
    for (const m of writes) {
      expect(m[1]).not.toContain("'retention-schedule.read'");
    }
  });

  it('⛔ and the screen’s FORM is still gated on the write codes alone', () => {
    // The grant she authorised is a read. The page constant that gates the «set a period» form and
    // the three per-row controls must not have picked the new code up.
    const m = /const SCHEDULE_ROLES = \[([\s\S]*?)\]/.exec(
      readSrc('apps', 'web', 'app', '(app)', 'retention-disposal', 'page.tsx'),
    );
    expect(m).not.toBeNull();
    expect((m as RegExpExecArray)[1]).not.toContain('retention-schedule.read');
    expect((m as RegExpExecArray)[1]).toContain('retention-schedule.update');
  });

  it('and the sidebar link admits the read code, or the grant would do nothing', () => {
    const dest = readSrc('apps', 'web', 'components', 'app', 'destinations.ts');
    const at = dest.indexOf("href: '/retention-disposal'");
    expect(at).toBeGreaterThan(-1);
    expect(dest.slice(at, at + 900)).toContain("'retention-schedule.read'");
  });
});

describe('⚠️ the exception is recorded as one, where somebody will read it', () => {
  it('the seed row says it is the owner’s single exception and is not to be reasoned from', () => {
    // Decision 167/9 is the ONE case where a role was granted a code to make a screen work. A
    // later session finding this grant must find the reason beside it, or it becomes a precedent.
    const at = SEED.indexOf('code: "retention-schedule.read"');
    expect(at).toBeGreaterThan(-1);
    const note = SEED.slice(at, at + 2000);
    expect(note).toContain('167/9');
    expect(note).toContain('ولا يُقاس عليه');
  });
});
