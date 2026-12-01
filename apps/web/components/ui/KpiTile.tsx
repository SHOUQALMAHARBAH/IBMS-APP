'use client';

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';

import { VISUALLY_HIDDEN } from './a11y.styles';
import type { DataAttributes } from './data-attributes';
import {
  kpiChip,
  kpiLabel,
  kpiProvenance,
  kpiShell,
  kpiSpark,
  kpiSparkLine,
  kpiUnit,
  kpiValue,
} from './design-system.styles';

/*
 * THE HERO FIGURE. Owner decision 183 ruling 5; the design system's own `KpiTile`.
 *
 * Its README: *«One figure that matters, its change, and its shape over time: label, the figure
 * (display-figure, tabular), a delta chip (▲ success / ▼ danger — the arrow carries the meaning,
 * not only the colour), a sparkline with an area fill and the amber end-point, and the provenance
 * line «كما في …»»*.
 *
 * ## THIS IS NOT `Tile`, AND THE DIFFERENCE IS THE POINT
 *
 * `Tiles.tsx` holds the SUMMARY ROW — four small facts above a list, which is what the owner asked
 * for on a working screen («زي مختصر للمعلومات»). A `KpiTile` is one figure with its trend, and the
 * design system's own «Don't» is explicit about mixing them up: *«Don't … make every number a
 * tile (the executive dashboard today has a wall of equal tiles). Lead with ONE hero tile.»*
 *
 * ⟶ So both exist and neither replaces the other. A screen with four equal facts uses `Tiles`; a
 *   dashboard with one figure that matters opens with ONE of these.
 *
 * ## ⛔ THE DELTA IS NOT COLOUR ALONE
 *
 * `▲` and `▼` carry the direction, and the chip carries a screen-reader sentence naming it. A
 * green pill and a red pill that differ only in hue say nothing to a reader who cannot tell them
 * apart — which is the same rule `fieldErrorStyle` learned in message 62 when its border bar was
 * added beside its colour.
 *
 * ## ⛔ AND IT DOES NOT COMPUTE A PERCENTAGE OF ZERO
 *
 * A previous period of 0 makes every change infinite. The chip is simply not rendered in that
 * case, which is honest: there is no percentage to show, and showing «+∞%» or «+100%» would both
 * be inventions. `deltaPercent` returns null and the tile renders the figure alone.
 *
 * ## ⚠️ AND THE MOTION RUNS ONCE PER MOUNT, NOT ONCE PER RENDER
 *
 * The design system says the figure counts up «the first time the tile appears» and that neither
 * animation repeats on revisit. A count-up keyed on the VALUE would re-run every time a filter
 * changed the figure, which turns a one-time reveal into a flicker on every keystroke. So the
 * count-up is keyed on mount and the rendered value is the real one from the first frame
 * onwards — under `prefers-reduced-motion` the global block in `globals.css` makes the whole
 * thing instant anyway.
 */

/** A point on the sparkline. The consumer supplies the series; this draws it. */
export type SparkPoint = number;

/**
 * The change between two periods, as a percentage, or null when there is nothing to say.
 *
 * ⛔ A previous value of 0 yields null rather than a number: every change from zero is infinite,
 * and both «+100%» and «+∞%» would be inventions. Exported so a test can pin the zero case
 * without rendering anything.
 */
export function deltaPercent(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return null;
  if (previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

/**
 * The sparkline path and its area, as `d` attributes over a 0..100 × 0..100 box.
 *
 * Exported because the arithmetic is the part worth pinning: a flat series must not divide by a
 * zero range, and a single point is not a line.
 */
export function sparkPaths(
  series: readonly SparkPoint[],
): { line: string; area: string; endX: number; endY: number } | null {
  const points = series.filter((n) => Number.isFinite(n));
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  // A FLAT SERIES IS NOT A DIVISION BY ZERO. Every value equal means the line sits in the middle
  // rather than at the top or the bottom, which is what a reader expects of «no change».
  const span = max - min || 1;
  const flat = max === min;
  const xy = points.map((n, i) => {
    const x = (i / (points.length - 1)) * 100;
    const y = flat ? 50 : 100 - ((n - min) / span) * 100;
    return [x, y] as const;
  });
  const line = xy.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');
  const last = xy[xy.length - 1];
  return {
    line,
    area: `${line} L100 100 L0 100 Z`,
    endX: last[0],
    endY: last[1],
  };
}

export interface KpiTileProps extends DataAttributes {
  /** What the figure is. Comes from the dictionary — never written here. */
  label: string;
  /** The figure, already formatted (money through `formatMoney`, dates through `formatDate`). */
  value: string;
  /** A unit or denominator shown small beside the figure. */
  unit?: string;
  /**
   * The raw current and previous figures, for the delta chip. Both or neither: a current with no
   * previous has no change to show.
   */
  current?: number;
  previous?: number;
  /** Screen-reader sentences for the two directions. From the dictionary. */
  roseLabel?: string;
  fellLabel?: string;
  /** The series behind the figure. Fewer than two points draws nothing. */
  series?: readonly SparkPoint[];
  /** The «كما في …» line. Built by `ReportProvenance`'s own helper at the call site. */
  provenance?: ReactNode;
  /** Makes the whole tile the control that opens the list behind the figure. */
  onOpen?: () => void;
  /** The sentence that control is announced with. Required when `onOpen` is given. */
  openLabel?: string;
  style?: CSSProperties;
}

export function KpiTile({
  label,
  value,
  unit,
  current,
  previous,
  roseLabel,
  fellLabel,
  series,
  provenance,
  onOpen,
  openLabel,
  style,
  ...dataAttributes
}: KpiTileProps) {
  const [hovered, setHovered] = useState(false);
  const paths = series ? sparkPaths(series) : null;
  const pct =
    current !== undefined && previous !== undefined ? deltaPercent(current, previous) : null;
  const rose = pct !== null && pct >= 0;

  /*
   * The path length drives `ws-draw`'s dash offset. It is measured from the DOM because an SVG
   * path's length is not something this component can compute from the `d` string without
   * reimplementing a bezier walk — and the path here is straight segments, so `getTotalLength`
   * is exact rather than approximate.
   */
  const lineRef = useRef<SVGPathElement | null>(null);
  const [len, setLen] = useState<number | null>(null);
  useEffect(() => {
    const el = lineRef.current;
    if (!el) return;
    // `getTotalLength` is unavailable in some test environments (jsdom implements it as a stub
    // that throws). A missing length simply means no draw-in, never a crash.
    try {
      setLen(el.getTotalLength());
    } catch {
      setLen(null);
    }
  }, [paths?.line]);

  const body = (
    <>
      <span style={kpiLabel}>{label}</span>
      <span style={kpiValue}>
        {value}
        {unit ? <small style={kpiUnit}> {unit}</small> : null}
      </span>
      {pct !== null ? (
        <span style={kpiChip(rose)} data-delta={rose ? 'up' : 'down'}>
          {/* ⛔ THE ARROW IS THE MEANING, NOT THE COLOUR. `aria-hidden` on the glyph and the
              direction in words beside it, so a reader who cannot distinguish the two pills
              still learns which way the figure went. */}
          <span aria-hidden="true">{rose ? '▲' : '▼'}</span>
          <span style={VISUALLY_HIDDEN}>{rose ? roseLabel : fellLabel}</span>
          {`${Math.abs(pct).toFixed(1)}%`}
        </span>
      ) : null}
      {paths ? (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          style={kpiSpark}
          // The series is decoration over a figure that is already in the text above it.
          aria-hidden="true"
          focusable="false"
          data-spark="true"
        >
          <path d={paths.area} fill="var(--brand-100)" opacity={0.8} />
          <path
            ref={lineRef}
            d={paths.line}
            fill="none"
            stroke="var(--brand-600)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            style={kpiSparkLine(len)}
          />
          {/* The one amber mark on the tile — the design system's «ONE MARK AT A TIME». */}
          <circle
            cx={paths.endX}
            cy={paths.endY}
            r={2.5}
            fill="var(--accent)"
            stroke="var(--surface-card)"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      ) : null}
      {provenance ? <span style={kpiProvenance}>{provenance}</span> : null}
    </>
  );

  const shell = kpiShell(Boolean(onOpen), hovered, style);

  /*
   * ⚠️ A TILE THAT OPENS SOMETHING IS A BUTTON; ONE THAT DOES NOT IS A `div`.
   *
   * Not a `div` with an `onClick`: owner decision 182 ruling 1 has every figure opening the list
   * behind it, and a clickable div is unreachable by keyboard and invisible to a screen reader.
   * ⛔ And it is not ALWAYS a button either — a tile with nothing behind it would then be a
   * control that focuses and does nothing, which is worse than plain text.
   */
  return onOpen ? (
    <button
      type="button"
      onClick={onOpen}
      aria-label={openLabel}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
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
