import type { CSSProperties, ReactNode } from 'react';
import type { DataAttributes } from './data-attributes';
import { IconBadge, type IconName } from './Icon';

/*
 * THE SUMMARY ROW — the thing the owner singled out on the reference screen.
 *
 * Her words for why it is there: *«أشيك للموظف في شغله و بكون عنده زي مختصر للمعلومات»* — it is
 * smarter for an employee at work, and gives them a short form of the information. So a screen
 * with figures worth a glance OPENS with them, and the list comes after: summary above detail.
 *
 * TWO RULES THAT MATTER MORE THAN THE LAYOUT.
 *
 *   1. **A TILE SHOWS SOMETHING THE SCREEN'S OWN API ALREADY RETURNS.** Never invent a figure to
 *      fill a fourth slot. A screen whose API returns nothing worth a tile opens with its content
 *      instead, and `Tiles` simply is not rendered — which is why the grid is `auto-fit` rather
 *      than a hard `repeat(4, 1fr)`: three honest tiles must not leave a hole where a fourth
 *      would have gone.
 *
 *   2. **A FIGURE CARRIES ITS OWN DENOMINATOR OR ITS OWN PERIOD.** `meta` is not decoration: the
 *      reference's own tiles read *"٣ حوادث مفتوحة · من أصل ٣٠ هذا العام"* and *"١ تجاوزت مهلة
 *      الاحتواء · أربع ساعات للخطورة الحرجة"*. A bare number is the defect owner decision 58
 *      exists to remove, and this product has paid for it before. Where the figure obeys a period
 *      filter, the period clause comes from the api's own `metricScope` through `FigurePeriod` —
 *      never decided by the screen.
 */

export function Tiles({
  children,
  style,
  ...dataAttributes
}: { children: ReactNode; style?: CSSProperties } & DataAttributes) {
  return (
    <div
      {...dataAttributes}
      style={{
        display: 'grid',
        /*
         * `auto-fit` with a floor, not `repeat(4, 1fr)`. Three tiles fill the row; five wrap; and
         * at phone width every one of them gets its own line without a media query. The floor is
         * wide enough for a five-digit figure beside its icon badge in both languages.
         */
        gridTemplateColumns: 'repeat(auto-fit, minmax(13rem, 1fr))',
        gap: 'var(--space-3)',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function Tile({
  icon,
  value,
  label,
  meta,
  tone = 'plain',
  onOpen,
  openLabel,
  style,
  ...dataAttributes
}: {
  icon: IconName;
  /** The figure itself. Already formatted — `formatNumber` decides the numerals, not this file. */
  value: ReactNode;
  /** What the figure COUNTS, in words. */
  label: ReactNode;
  /** The denominator, the period, or the rule behind the figure. See rule 2 above. */
  meta?: ReactNode;
  /**
   * `alarm` is for a tile REPORTING A PROBLEM — a passed statutory deadline, a breach. It is the
   * warning triple, which the accessibility gate already contrast-checks in both themes, and it
   * never carries the amber as a ground: `--accent` on a light surface is 1.99:1.
   */
  tone?: 'plain' | 'alarm';
  /**
   * Makes the whole tile the control that opens what the figure counts.
   *
   * ## 🔴 OWNER WALK FINDING 3 — THE TILES LOOKED PRESSABLE AND WERE NOT
   *
   * *«و زي ما احكيت الكاردز الي فيها ما بتفتح هي بس شكل وفيها رقم لما اضغط عليها ما بصير شي»* —
   * the cards do not open, they are just a shape with a number in it, and pressing one does
   * nothing. And on `/incidents`, where four of these are drawn in a row that reads as a path
   * of stages: *«السلسلة الي فيه ما بقدر اضغط عليها بس هيك شكل موجودة»*.
   *
   * ⟶ Measured, this was a PRIMITIVE-level gap and not a per-screen one: `Tile` had no `onOpen`
   * and no `href`, so **every figure tile on every screen was unpressable** — five screens, and
   * `KpiTile` beside it has carried `onOpen`/`openLabel` all along. Fixing the screens one at a
   * time would have been five answers to one question.
   *
   * ⛔ Optional, never always-on. Decision 182 ruling 6 applied to a figure: a tile with nothing
   * behind it stays a `div`, because a control that focuses and does nothing is worse than plain
   * text.
   */
  onOpen?: () => void;
  /** The sentence that control is announced with. Required when `onOpen` is given. */
  openLabel?: string;
  style?: CSSProperties;
} & DataAttributes) {
  const alarm = tone === 'alarm';
  /*
   * ⚠️ `inherit`, and it is load-bearing rather than tidy. A button element carries the user agent's
   * own font and centre alignment, so the identical markup renders as a different tile depending
   * on whether a caller passed `onOpen` — which is the «كل وحدة تصميم» defect arriving from
   * inside a shared component. `text-align: start` rather than `left`, because half of this
   * product reads right to left.
   */
  const shell: CSSProperties = {
    background: alarm ? 'var(--warning-bg)' : 'var(--surface-card)',
    border: `1px solid ${alarm ? 'var(--warning-border)' : 'var(--border-default)'}`,
    borderRadius: 'var(--radius-xl)',
    padding: 'var(--space-4)',
    display: 'flex',
    gap: 'var(--space-3)',
    alignItems: 'flex-start',
    minWidth: 0,
    font: 'inherit',
    color: 'inherit',
    textAlign: 'start',
    width: '100%',
    cursor: onOpen ? 'pointer' : undefined,
    ...style,
  };

  const body = (
    <>
      <IconBadge name={icon} tone={alarm ? 'warning' : 'brand'} />
      <span style={{ minWidth: 0 }}>
        <span
          style={{
            display: 'block',
            fontSize: 'var(--text-2xl)',
            fontWeight: 'var(--weight-bold)' as CSSProperties['fontWeight'],
            lineHeight: 1.15,
            color: alarm ? 'var(--warning-ink)' : 'var(--brand-800)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {value}
        </span>
        <span
          style={{
            display: 'block',
            fontSize: 'var(--text-sm)',
            color: alarm ? 'var(--warning-ink)' : 'var(--ink-secondary)',
          }}
        >
          {label}
        </span>
        {meta ? (
          <span
            style={{
              display: 'block',
              fontSize: 'var(--text-xs)',
              color: alarm ? 'var(--warning-ink)' : 'var(--ink-muted)',
            }}
          >
            {meta}
          </span>
        ) : null}
      </span>
    </>
  );

  /*
   * ⚠️ A TILE THAT OPENS SOMETHING IS A BUTTON, ONE THAT DOES NOT IS A `div` — the same rule
   * `KpiTile` already states, and COPIED from it rather than re-reasoned. ⛔ Not a `div` with an
   * `onClick`: that is unreachable by keyboard and invisible to a screen reader, so it would
   * answer her complaint for a mouse and leave it standing for everybody else.
   */
  return onOpen ? (
    /* `.ws-lift` — the SAME class `KpiTile` wears, which is the whole point: her «الكاردز الي
       فيها ما بتفتح» had a second half, that a surface which opens something and gives no
       feedback does not look pressable even once it is. */
    <button
      type="button"
      onClick={onOpen}
      aria-label={openLabel}
      className="ws-lift"
      style={shell}
      {...dataAttributes}
    >
      {body}
    </button>
  ) : (
    <div style={shell} {...dataAttributes}>
      {body}
    </div>
  );
}
