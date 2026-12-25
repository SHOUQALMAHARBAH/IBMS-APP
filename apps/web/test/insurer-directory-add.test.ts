import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 🔴 WALK 2 ROW 50 — «إضافة شركة من الدليل طريق مسدود».
 *
 *   > «البيانات تُحمَل للنموذج، ثم تقول الشاشة «الدليل العام غير متاح لك»، وخانة «الشركة في
 *   >  الدليل» فارغة وإلزامية، والحفظ يردّ «أدخل الشركة في الدليل». مدير المكتب يرى الدليل ولا
 *   >  يستطيع الإضافة منه»
 *
 * THE SEQUENCE, and every step of it was working as written:
 *
 *   1. the directory panel pushes `/insurers/new?directoryKey=…&legalName=…`;
 *   2. `listInsurerMasters()` answers `null` — the office administrator holds `insurer.create`
 *      and `insurer.directory.read` and NOT `insurer.master.read` — so the form falls to the
 *      LOCAL path and prints «الدليل العام غير متاح لك»;
 *   3. the arriving entry resolves (that route the reader CAN read) and is `catalogued`, so the
 *      form switches ITSELF back to the catalogue path;
 *   4. that path's picker is fed from the `null` list. ⟶ A `required` `<select>` with no options,
 *      beside a note saying the catalogue is unavailable, refusing a save for a field nobody
 *      could fill.
 *
 * ⟶ TWO REPAIRS, and the message names the first: *«Do it by widening the route, not by granting
 *   a code to any role.»*
 */

const MASTER_CONTROLLER = join(
  __dirname, '..', '..', 'api', 'src', 'modules', 'insurer',
  'insurer-master.controller.ts',
);
const CREATE_FORM = join(
  __dirname, '..', 'app', '(app)', 'insurers', 'new', 'page.tsx',
);

function code(path: string): string {
  return readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(?<![:'"\\])\/\/[^\n]*/g, '');
}

describe('adding an insurer from the directory', () => {
  it('🔴 is a ROUTE WIDENING — the screen’s own code joins the any-of', () => {
    const source = code(MASTER_CONTROLLER);
    const list = source.slice(
      source.indexOf('@RequirePermissions'),
      source.indexOf('@Get()'),
    );
    /*
     * ⛔ `insurer.create` IS THE SCREEN'S OWN CODE: `POST /insurers` requires it and the
     * directory's «أضف» button is gated on it. Decision 170 ruling 1's prescribed shape, and the
     * `provider.office.register` entry beside it is this file's own precedent for it.
     */
    expect(list).toContain("'insurer.master.read'");
    expect(list).toContain("'insurer.create'");
    expect(list).toContain("'provider.office.register'");
  });

  it('⛔ and nothing was granted to any role', () => {
    /*
     * The seed grid is where a grant would be. ⚠️ Asserted as an ABSENCE in the controller rather
     * than by reading the seed: a widening lives in the route's decorator, and a grant would be a
     * change to `packages/db/prisma/seed-data/permissions.ts` — this file's diff is the claim.
     */
    const source = code(MASTER_CONTROLLER);
    expect(source).not.toContain('seed');
    expect(source).not.toContain('grant');
  });

  it('🔴 the arriving company is an option even when the catalogue list is not', () => {
    const source = code(CREATE_FORM);
    /*
     * The belt-and-braces half: a reader who can read the DIRECTORY and still not the catalogue
     * gets the one company they chose rather than an empty mandatory box. ⛔ Exactly one entry —
     * the one in the url — and never a second copy of the catalogue.
     */
    expect(source).toContain('setArrivingMaster(');
    expect(source).toMatch(/arrivingMaster &&\s*\n?\s*!\(masters \?\? \[\]\)\.some/);
  });

  it('⚠️ and the «catalogue unavailable» note no longer contradicts the form', () => {
    /*
     * It was printed while the form had just switched itself to the catalogue path for an
     * arriving company. ⟶ True only when there is no arriving company to offer.
     */
    expect(code(CREATE_FORM)).toContain(
      'masters === null && arrivingMaster === null',
    );
  });
});
