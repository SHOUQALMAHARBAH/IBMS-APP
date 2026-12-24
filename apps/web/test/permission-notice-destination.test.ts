import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { newPermissionNoticeHref } from '../lib/notification/notice-destination';

/**
 * 🔴 WALK 2 ROWS 46 AND 47 — TWO CONTROLS THAT OPENED SOMETHING THE READER COULD NOT FIND.
 *
 *   > «الصلاحيات» في صف الدور يفتح المحرّر ١٦٥٠ نقطة أسفل الشاشة بلا انتقال إليه»
 *   > «وزِّع الصلاحية» يفتح شاشة الأدوار ولا يقول أي صلاحية جديدة ولا أين»
 *
 * ⚠️ READ FROM THE SOURCE, because one of the two is a line in the wrong LIFECYCLE PHASE —
 * `requestAnimationFrame` ran before the commit that rendered the element it looked for — and no
 * rendered test can tell that from a scroll that simply did not happen.
 */

const ROLES = join(__dirname, '..', 'components', 'admin', 'RoleAdminScreen.tsx');
const MATRIX = join(__dirname, '..', 'components', 'admin', 'PermissionMatrix.tsx');

function code(path: string): string {
  return readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(?<![:'"\\])\/\/[^\n]*/g, '');
}

describe('the permissions editor is brought into view', () => {
  it('🔴 scrolls from an EFFECT, after the commit that renders it', () => {
    const source = code(ROLES);
    /*
     * ⛔ `requestAnimationFrame` RAN BEFORE THE ELEMENT EXISTED. `setEditing` queues a render and
     * the callback reached the DOM while `[data-matrix-for]` was still absent, so `querySelector`
     * answered `null` and the optional chain swallowed it. A scroll to a missing element is a
     * scroll nobody can see failing — which is why the comment beside it read as a description of
     * working behaviour for a month.
     */
    expect(source).not.toContain('requestAnimationFrame');
    expect(source).toMatch(
      /useEffect\(\(\) => \{[\s\S]{0,200}?data-matrix-for[\s\S]{0,120}?\}, \[editingId\]\)/,
    );
  });

  it('⚠️ and it is keyed on the ROLE, not on every render of the editor', () => {
    /*
     * A reader ticking permissions must not be scrolled on each tick. ⛔ `editingId` and not
     * `editing`: the object is rebuilt on every fetch and would fire the effect again.
     */
    expect(code(ROLES)).toContain('const editingId = editing?.id ?? null;');
  });
});

describe('the new-permission notice lands on its own permission', () => {
  const reader = (codes: string[]) =>
    ({ permissions: codes }) as unknown as Parameters<
      typeof newPermissionNoticeHref
    >[0];

  it('🔴 carries the code on the url', () => {
    expect(newPermissionNoticeHref(reader(['role.read']), 'claim.notify')).toBe(
      '/settings/roles?permission=claim.notify',
    );
  });

  it('⚠️ and still answers the bare screen where no single code is in hand', () => {
    /* A notice about ONE code names it; a home row counting four opens the matrix plain. */
    expect(newPermissionNoticeHref(reader(['role.read']))).toBe(
      '/settings/roles',
    );
  });

  it('⛔ answers null for a reader who cannot read roles, code or no code', () => {
    /*
     * ⚠️ `role.read` AND NOT `user.manage`, unchanged: the notice asks «who should hold this»,
     * and that is decided on the role matrix. An administrator who can provision accounts but
     * cannot read roles would be sent to a screen that refuses them.
     */
    expect(
      newPermissionNoticeHref(reader(['user.manage']), 'claim.notify'),
    ).toBeNull();
    expect(newPermissionNoticeHref(null, 'claim.notify')).toBeNull();
  });

  it('⚠️ and the code is encoded, because a permission code carries dots and hyphens', () => {
    expect(
      newPermissionNoticeHref(reader(['role.read']), 'policy.all-owners.read'),
    ).toBe('/settings/roles?permission=policy.all-owners.read');
  });

  it('🔴 the matrix opens SEARCHED to it, which reveals its Arabic name', () => {
    const source = code(MATRIX);
    expect(source).toContain('findCode');
    /*
     * The matrix's own mechanism: a query forces its module open «because a result must reveal
     * what it matched», and the revealed row carries the permission's NAME rather than its code.
     * ⛔ A search and not a selection — nothing is ticked and nothing is granted, which is the
     * whole of decision 131.
     */
    expect(source).toMatch(/useState\(findCode \?\? ''\)/);
    expect(source).not.toMatch(/onChange\(new Set\(\[[^\]]*findCode/);
  });

  it('⚠️ and the roles screen reads it from the url', () => {
    const source = code(ROLES);
    expect(source).toContain("searchParams.get('permission')");
    expect(source).toContain('findCode={arrivingPermission}');
  });
});
