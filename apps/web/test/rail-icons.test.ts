import { describe, expect, it } from 'vitest';

import {
  DESTINATION_GROUPS,
  HOME,
  type Destination,
} from '../components/app/destinations';

/*
 * EVERY DESTINATION IN THE COLLAPSED RAIL HAS ITS OWN GLYPH — message 73 row 5, owner §0d.
 *
 * ## 🔴 WHY A GUARD AND NOT JUST A FIX
 *
 * Message 72 item 2 reported «16 new glyphs; all 91 destinations carry their own icon», and that
 * sentence is true of what it measured: each destination resolves to AN icon. **The count of
 * DISTINCT ones was never read.** Measured on 14 December: 90 destinations on 34 glyphs, with 70
 * of them sharing one — the owner's «one icon used for three destinations».
 *
 * ⚠️ IT ONLY MATTERS BECAUSE THE RAIL COLLAPSES. In the open rail the word is beside the icon, so
 * a shared glyph costs nothing — which is exactly why `DestinationGroup.icon`'s own comment argues
 * for one glyph per GROUP, and that argument was sound when it was written. The collapse control
 * is what turned the glyph into the only identifier a destination has.
 *
 * ⛔ AND THE GROUP FALLBACK IS NOT REMOVED. Making `icon` required on `Destination` would turn
 * every future addition into a compile error about a glyph nobody has drawn yet, which is a worse
 * trade than this test failing with the destination's name in it.
 */

/** Every destination a reader can reach, home included — the collapsed rail's own population. */
function allDestinations(): { href: string; icon: string }[] {
  const out: { href: string; icon: string }[] = [];
  const push = (item: Destination, groupIcon: string) =>
    out.push({ href: item.href, icon: item.icon ?? groupIcon });
  push(HOME, HOME.icon ?? 'layout');
  for (const group of DESTINATION_GROUPS) {
    for (const item of group.items) push(item, group.icon);
  }
  return out;
}

describe('the collapsed rail', () => {
  /*
   * NON-VACUITY FIRST. Every assertion below reports an empty list on success, so a reader that
   * silently stopped resolving destinations would print a clean sweep — which is what «all 91
   * carry their own icon» looked like.
   */
  it('reads a destination list that is actually there', () => {
    const all = allDestinations();
    expect(
      all.length,
      'the destination list collapsed to nothing — fix the reader, not the expectation',
    ).toBeGreaterThan(80);
    expect(all.every((d) => d.icon.length > 0)).toBe(true);
  });

  it('gives every destination a glyph no other destination has', () => {
    const all = allDestinations();
    const byIcon = new Map<string, string[]>();
    for (const d of all) {
      byIcon.set(d.icon, [...(byIcon.get(d.icon) ?? []), d.href]);
    }
    const shared = [...byIcon.entries()]
      .filter(([, hrefs]) => hrefs.length > 1)
      .map(([icon, hrefs]) => `${icon}: ${hrefs.join(', ')}`);

    expect(
      shared,
      'Collapsed, the rail is icons ALONE — two destinations with one glyph are ' +
        'indistinguishable. Draw a glyph in components/ui/Icon.tsx and name it on the ' +
        'destination; do NOT relax this to «most are distinct».',
    ).toEqual([]);
  });

  it('counts the same number of glyphs as destinations', () => {
    /*
     * ⚠️ THE SAME CLAIM BY A DIFFERENT ARITHMETIC, deliberately. The test above compares a derived
     * list against `[]` and would pass if the grouping broke; this one compares two counts taken
     * independently. The pair is what message 72's figure lacked.
     */
    const all = allDestinations();
    expect(new Set(all.map((d) => d.icon)).size).toBe(all.length);
  });
});
