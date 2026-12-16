'use client';

import type { CSSProperties, ReactNode } from 'react';

import type { DataAttributes } from './data-attributes';
import { openableCardControl } from './design-system.styles';

/*
 * A CARD THAT IS ONE CONTROL — OWNER DECISION 195 RULING 2: «every stage and every card is
 * pressable».
 *
 * ## 🔴 WHY THIS IS A PRIMITIVE AND NOT MARKUP ON THE ONE SCREEN THAT NEEDED IT FIRST
 *
 * Message 74 row 5 made the insurer directory's cards open a detail panel — her walk: *«كل كارت
 * لشركة صح بس لما اضغط ع وحدة منهم تظهرلي شاشة أكبر»*. Written on that screen it was a bare
 * `<button>`, and `check:raw-controls` refused the branch at 261 against 260, correctly: a control
 * improvised on a screen is how a product ends up with eleven slightly different pressable cards.
 *
 * ⚠️ AND `Tile` IS NOT THIS. That primitive is a FIGURE tile — icon, value, label, meta — built for
 * the walk's «الكاردز الي فيها رقم». A company card carries a name, a structure and a row of line
 * chips, so rendering it through `Tile` would mean passing a whole card body as `value`.
 *
 * ⛔ AND `Button` IS NOT THIS EITHER. `Button` owns its fill, padding, height and radius; a card
 * already has its own surface from the screen's `cardStyle`, so every one of those would have to be
 * overridden — which is `Tabs.tsx`'s own recorded reason for being declared rather than composed.
 *
 * ## ⚠️ WHAT IT DOES, AND THE TWO THINGS THAT ARE EASY TO GET WRONG
 *
 *   1. The CONTROL is inside the card, not around it. A `<button>` wrapping an `<article>` would
 *      put a region inside a button, which is invalid and which screen readers flatten.
 *   2. A `<button>` CENTRES its content and shrink-wraps. Without `text-align: start` and
 *      `width: 100%` every card re-lays-out the moment it becomes pressable — the content moving
 *      is how a «make it clickable» change turns into a visual regression nobody attributes to it.
 *
 * ⛔ IT DRAWS NO BUTTON CHROME. The card's surface is the screen's; this strips the user agent's
 * so the control IS the card rather than a button drawn inside one. The cursor is the affordance.
 */
export function OpenableCard({
  onOpen,
  /**
   * What a screen reader announces for the control.
   *
   * ⚠️ REQUIRED. The children are a card body — a heading, some meta, a row of chips — and a
   * control whose accessible name is «Jordan Insurance Company تقليدي المركبات الطبي» is one nobody
   * can act on from a list of them.
   */
  label,
  children,
  style,
  ...dataAttributes
}: {
  onOpen: () => void;
  label: string;
  children: ReactNode;
  style?: CSSProperties;
} & DataAttributes) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onOpen}
      style={style ? { ...openableCardControl, ...style } : openableCardControl}
      {...dataAttributes}
    >
      {children}
    </button>
  );
}
