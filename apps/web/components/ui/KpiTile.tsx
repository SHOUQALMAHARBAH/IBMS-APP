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
 * `docs/design-system/components/KpiTile/README.md` is explicit: *«The figure counts up once
 * (700ms) the first time the tile appears; the line draws in (900ms). Neither repeats on revisit
 * within the session.»* A count-up keyed on the VALUE would re-run every time a filter changed
 * the figure, which turns a one-time reveal into a flicker on every keystroke. ⟶ So it is keyed
 * on MOUNT, and under `prefers-reduced-motion` the first frame is already the final figure.
 *
 * ## 🔴 AND IT WAS DESCRIBED HERE AND NEVER BUILT, WHICH IS WHY THIS SECTION IS REWRITTEN
 *
 * This header used to end «the count-up is keyed on mount and the rendered value is the real one
 * from the first frame onwards» — a sentence that reads like a decision and is in fact
 * self-contradictory: if the rendered value is final at frame one, nothing counts. ⟶ Measured,
 * `{value}` was interpolated plain and **there was no count-up at all**, with the 700ms, the
 * «once per session» rule and the reduced-motion behaviour all described above it. The same class
 * as `SidePanel`'s transition, which was declared and could never fire.
 *
 * ## ⚠️ AND IT TAKES A NUMBER AND A FORMATTER, BECAUSE `value` IS ALREADY A STRING
 *
 * `value` arrives formatted — money through `formatMoney`, dates through `formatDate` — which is
 * deliberate: this component does not know a currency or a language and must not learn one.
 * ⟶ So a count-up cannot interpolate `value`; it needs the NUMBER and the caller's own formatter.
 * Both are optional, and a tile without them renders its figure plain — a stated state, exactly
 * like `onOpen`. ⛔ Not a default formatter here: `String(n)` on a money figure would print
 * `1234.5` where the screen says «JOD 1,234.500», so a tile would animate to a shape its own
 * final frame does not have.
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
   * The figure as a NUMBER, for the 700ms count-up the design system specifies.
   *
   * ⚠️ BOTH THIS AND `formatValue` OR NEITHER. `value` is already a formatted string and this
   * component must not learn how to format one, so the count-up needs the number to interpolate
   * and the caller's own formatter to render each step. Given one without the other, the tile
   * renders `value` plain rather than guessing — which is what it does with neither.
   */
  countTo?: number;
  /** Renders an intermediate step of the count-up. The caller's own `formatMoney`/`formatNumber`. */
  formatValue?: (n: number) => string;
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
  countTo,
  formatValue,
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
  /*
   * THE 700ms COUNT-UP, ONCE PER MOUNT.
   *
   * ⚠️ `requestAnimationFrame` AND NOT A CSS KEYFRAME, because what changes is TEXT CONTENT and
   * CSS cannot interpolate a number into a string. ⛔ And not `setInterval`: a fixed tick drifts
   * against the frame clock and leaves the last step landing early or late, so the figure can
   * settle on a value that is not the real one.
   *
   * ⚠️ THE LAST FRAME IS ASSIGNED EXACTLY, not computed from elapsed time. A figure that ends at
   * 99.97% of itself is a wrong figure on a screen whose subject is figures — so the loop exits
   * by setting `null`, which makes the render fall back to the real `value` string.
   *
   * ⚠️ AND IT RESPECTS `prefers-reduced-motion` ITSELF rather than relying on `globals.css`: that
   * block zeroes CSS durations and cannot reach a JavaScript loop. This is the one piece of
   * motion in the system that has to ask.
   */
  const [counting, setCounting] = useState<number | null>(null);
  useEffect(() => {
    if (countTo === undefined || formatValue === undefined) return;
    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const DURATION = 700;
    let frame = 0;
    let start: number | null = null;

    const step = (now: number) => {
      if (start === null) start = now;
      const t = Math.min(1, (now - start) / DURATION);
      if (t >= 1) {
        // The real value, from `value`, rather than an arithmetic approximation of it.
        setCounting(null);
        return;
      }
      // `--ease-out`'s shape, so the figure and the things around it decelerate together.
      const eased = 1 - Math.pow(1 - t, 3);
      setCounting(countTo * eased);
      frame = window.requestAnimationFrame(step);
    };

    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
    // ⛔ Keyed on MOUNT: `countTo` is deliberately NOT a dependency, because a filter changing
    // the figure must not restart the reveal. The design system says «neither repeats on revisit».
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      <span style={kpiValue} data-kpi-counting={counting === null ? undefined : ''}>
        {counting === null || formatValue === undefined
          ? value
          : formatValue(counting)}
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
