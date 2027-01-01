'use client';

import type { ChartSlot } from '../ui';
import {
  chartAxisTextStyle,
  donutSvgStyle,
  plotSvgStyle,
} from './chart.styles';

/**
 * THE FIVE PLOTS — owner decision 204 ruling 3.
 *
 * ## 🔴 THE FORM COMES FROM THE JOB, NEVER FROM THE MOOD
 *
 *   change over months                 -> `TrendPlot`   (a line, filled under)
 *   comparison across named things     -> `ColumnPlot`  (grouped columns)
 *   one whole split into parts         -> `DonutPlot`   (never a pie with many slices)
 *   ageing, which is parts of EACH bar -> `StackedPlot`
 *   a path that narrows                -> `FunnelPlot`
 *
 * `Figures.tsx` already carries `Ring`, `BarList` and `SegmentedBar` and they are NOT duplicated
 * here: a ring is one proportion of one whole and a bar list is a ranking, and both already have
 * a considered home. ⛔ Two implementations of one form is two places for one of them to drift.
 *
 * ## ⚠️ RTL IS A DIRECTION, NOT A MIRROR
 *
 * An SVG does not flip with `dir`. A time axis in an Arabic reading runs RIGHT to LEFT, so the
 * earliest month sits on the right — and a chart that merely reversed its labels while drawing
 * the line left-to-right would show a falling series as rising. ⟶ The plots take `rtl` and place
 * the points, never the labels alone.
 *
 * ## ⛔ AND NO SECOND Y-AXIS, EVER
 *
 * Two measures of different scale are two charts. A dual axis lets the author choose where the
 * lines cross, which is a conclusion drawn by the scaling rather than by the data.
 *
 * ## the palette is assigned in order and never cycled
 *
 * `--chart-1` … `--chart-4`, measured to pass all six colour checks against both surfaces. A
 * fifth series is not a fifth hue: fold the tail into «أخرى» or split the chart.
 */

const PAD = { top: 12, right: 44, bottom: 28, left: 44 };

/**
 * 🔴 THE WIDEST A SINGLE BAR MAY BE — walk finding M4.
 *
 * ⛔ A bar whose width is «the space available» stops being a bar when there is one category: the
 * financial dashboard's ageing plot drew 536 of 640 units and read as a solid block. 72 units of
 * a 640-unit canvas is about 11% — wide enough to carry five stacked segments legibly, narrow
 * enough that one of them is still a MARK rather than a background.
 */
const MAX_BAR = 72;

function slot(n: ChartSlot): string {
  return `var(--chart-${n})`;
}

/** Map a value to a y pixel, with the axis anchored at zero. ⛔ A truncated axis exaggerates. */
function scaleY(value: number, max: number, height: number): number {
  const usable = height - PAD.top - PAD.bottom;
  const safeMax = max <= 0 ? 1 : max;
  return PAD.top + usable - (value / safeMax) * usable;
}

/** x for the i-th of n points, respecting the reading direction. */
function scaleX(i: number, n: number, width: number, rtl: boolean): number {
  const usable = width - PAD.left - PAD.right;
  const step = n <= 1 ? 0 : usable / (n - 1);
  const fromStart = PAD.left + step * i;
  return rtl ? width - fromStart : fromStart;
}

export interface PlotPoint {
  /** The category's own word — a month, an insurer, a stage. */
  label: string;
  values: readonly number[];
}

interface PlotProps {
  points: readonly PlotPoint[];
  slots: readonly ChartSlot[];
  rtl: boolean;
  /** Each point's value as the reader should see it — money, a count, a percentage. */
  formatted: (value: number, seriesIndex: number) => string;
  height?: number;
}

/* ─────────────────────────────── trend ─────────────────────────────── */

/**
 * CHANGE OVER TIME — a 2px line with a soft fill under it.
 *
 * ⚠️ MARKERS ARE DRAWN AT EVERY POINT AND LABELLED AT NEITHER. A number on every point is noise;
 * the exact figures are in the table the frame opens underneath. The markers are what let a
 * reader see how many observations there are, which a smooth line hides.
 */
export function TrendPlot({
  points,
  slots,
  rtl,
  height = 220,
}: Omit<PlotProps, 'formatted'>) {
  const width = 640;
  const max = Math.max(
    1,
    ...points.flatMap((p) => p.values.map((v) => (Number.isFinite(v) ? v : 0))),
  );
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      role="presentation"
      data-plot="trend"
      style={plotSvgStyle(height)}
    >
      <Baseline width={width} height={height} />
      {slots.map((s, si) => {
        const d = points
          .map(
            (p, i) =>
              `${i === 0 ? 'M' : 'L'} ${scaleX(i, points.length, width, rtl)} ${scaleY(p.values[si] ?? 0, max, height)}`,
          )
          .join(' ');
        const area =
          `${d} L ${scaleX(points.length - 1, points.length, width, rtl)} ${height - PAD.bottom}` +
          ` L ${scaleX(0, points.length, width, rtl)} ${height - PAD.bottom} Z`;
        return (
          <g key={s}>
            {/* ⚠️ The fill is the series colour at low alpha rather than a second token: it must
                track the line's hue, and a separate token would drift from it. */}
            <path d={area} fill={slot(s)} opacity={0.12} />
            <path
              d={d}
              fill="none"
              stroke={slot(s)}
              strokeWidth={2}
              strokeLinejoin="round"
            />
            {points.map((p, i) => (
              <circle
                key={p.label}
                cx={scaleX(i, points.length, width, rtl)}
                cy={scaleY(p.values[si] ?? 0, max, height)}
                r={4}
                fill={slot(s)}
                /* A 2px surface ring, so overlapping markers stay countable. */
                stroke="var(--surface-card)"
                strokeWidth={2}
              />
            ))}
          </g>
        );
      })}
      <CategoryLabels points={points} width={width} height={height} rtl={rtl} />
    </svg>
  );
}

/* ─────────────────────────────── columns ─────────────────────────────── */

/** COMPARISON ACROSS NAMED THINGS — grouped columns, 2px apart so the fills never touch. */
export function ColumnPlot({
  points,
  slots,
  rtl,
  height = 220,
}: Omit<PlotProps, 'formatted'>) {
  const width = 640;
  const max = Math.max(1, ...points.flatMap((p) => p.values));
  const usable = width - PAD.left - PAD.right;
  const groupWidth = usable / Math.max(1, points.length);
  const barWidth = Math.max(
    6,
    (groupWidth - 10) / Math.max(1, slots.length) - 2,
  );
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      role="presentation"
      data-plot="column"
      style={plotSvgStyle(height)}
    >
      <Baseline width={width} height={height} />
      {points.map((p, i) =>
        slots.map((s, si) => {
          const value = p.values[si] ?? 0;
          const y = scaleY(value, max, height);
          const groupStart = PAD.left + groupWidth * i + 5;
          const offset = groupStart + si * (barWidth + 2);
          const x = rtl ? width - offset - barWidth : offset;
          return (
            <rect
              key={`${p.label}-${s}`}
              x={x}
              y={y}
              width={barWidth}
              height={Math.max(0, height - PAD.bottom - y)}
              fill={slot(s)}
              /* 4px rounded data-end, anchored to the baseline. */
              rx={4}
            />
          );
        }),
      )}
      <CategoryLabels points={points} width={width} height={height} rtl={rtl} />
    </svg>
  );
}

/* ─────────────────────────────── donut ─────────────────────────────── */

/**
 * ONE WHOLE SPLIT INTO PARTS.
 *
 * ⛔ THE ARC IS COMPUTED FROM THE CIRCUMFERENCE, never from a hand-tuned dash — a dash somebody
 * eyeballed is a figure that is wrong by a few per cent forever, on a screen whose job is to be
 * checkable. The same reasoning `Ring` already carries.
 */
export function DonutPlot({
  points,
  slots,
  height = 220,
}: Omit<PlotProps, 'formatted' | 'rtl'> & { rtl?: boolean }) {
  const size = height;
  const r = size / 2 - 18;
  const c = 2 * Math.PI * r;
  const total = points.reduce((sum, p) => sum + (p.values[0] ?? 0), 0) || 1;
  /*
   * ⚠️ THE OFFSETS ARE COMPUTED BEFORE THE RENDER, NOT ACCUMULATED DURING IT.
   *
   * A `let offset` mutated inside `points.map` is a variable reassigned after render completes —
   * `react-hooks/immutability` names it, and it is right to: under a re-render that resumes a
   * partially-rendered tree the running total would start from wherever it was left, and the
   * ring would be drawn with its segments rotated. ⟶ A prefix sum, which is the same arithmetic
   * with no state.
   */
  const offsets = points.reduce<number[]>((acc, p, i) => {
    acc.push((acc[i - 1] ?? 0) + ((p.values[0] ?? 0) / total) * c);
    return acc;
  }, []);
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      width={size}
      height={size}
      role="presentation"
      data-plot="donut"
      /* ⚠️ ITS OWN STYLE, because `plotSvgStyle`'s `width: 100%` would give a 220px ring a
         thousand-pixel box. See `donutSvgStyle`'s own note. */
      style={donutSvgStyle(height)}
    >
      <g transform={`translate(${size / 2} ${size / 2}) rotate(-90)`}>
        {points.map((p, i) => {
          const value = p.values[0] ?? 0;
          const len = (value / total) * c;
          const dash = `${Math.max(0, len - 2)} ${c - Math.max(0, len - 2)}`;
          const el = (
            <circle
              key={p.label}
              r={r}
              fill="none"
              stroke={slot(slots[i % slots.length] ?? 1)}
              strokeWidth={18}
              strokeDasharray={dash}
              strokeDashoffset={-(offsets[i - 1] ?? 0)}
            />
          );
          return el;
        })}
      </g>
    </svg>
  );
}

/* ─────────────────────────────── stacked ─────────────────────────────── */

/** AGEING — each bar is one whole split into buckets, with a 2px surface gap between fills. */
export function StackedPlot({
  points,
  slots,
  rtl,
  height = 220,
}: Omit<PlotProps, 'formatted'>) {
  const width = 640;
  const totals = points.map((p) => p.values.reduce((a, b) => a + b, 0));
  const max = Math.max(1, ...totals);
  const usable = width - PAD.left - PAD.right;
  const groupWidth = usable / Math.max(1, points.length);
  /*
   * 🔴 A BAR IS NEVER WIDER THAN `MAX_BAR` — WALK FINDING M4's second half.
   *
   * With ONE point `groupWidth` is the whole usable canvas, so `groupWidth - 16` drew a bar 536
   * of 640 units across: a block, not a bar. ⛔ And an ageing chart has exactly one point by
   * design — `/dashboards/financial` passes a single «receivables» row split into five buckets —
   * so this was not an edge case, it was the ONLY case that screen ever rendered.
   *
   * ⚠️ AND THE CAP IS ON THE BAR, NOT ON THE CANVAS. Narrowing the viewBox would make every
   * category label collide; the bar is centred in its own group instead and the axis keeps its
   * room.
   */
  const barWidth = Math.min(MAX_BAR, Math.max(10, groupWidth - 16));
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      role="presentation"
      data-plot="stacked"
      style={plotSvgStyle(height)}
    >
      <Baseline width={width} height={height} />
      {points.map((p, i) => {
        let run = 0;
        /* ⚠️ CENTRED IN ITS GROUP, which only matters once the bar is capped: at the old full
           width «centred» and «at the left edge» were the same pixel. */
        const groupStart =
          PAD.left + groupWidth * i + (groupWidth - barWidth) / 2;
        const x = rtl ? width - groupStart - barWidth : groupStart;
        return (
          <g key={p.label}>
            {p.values.map((value, si) => {
              const yTop = scaleY(run + value, max, height);
              const yBottom = scaleY(run, max, height);
              run += value;
              return (
                <rect
                  key={`${p.label}-${si}`}
                  x={x}
                  y={yTop}
                  width={barWidth}
                  /* ⚠️ MINUS 2 — the surface gap between segments. Without it two adjacent
                     fills of similar lightness read as one block. */
                  height={Math.max(0, yBottom - yTop - 2)}
                  fill={slot(slots[si % slots.length] ?? 1)}
                />
              );
            })}
          </g>
        );
      })}
      <CategoryLabels points={points} width={width} height={height} rtl={rtl} />
    </svg>
  );
}

/* ─────────────────────────────── funnel ─────────────────────────────── */

/**
 * A PATH THAT NARROWS — the sales stages.
 *
 * ⚠️ HORIZONTAL BARS RATHER THAN A TAPERED POLYGON, and it is an accuracy choice: a tapered
 * funnel encodes its value as an AREA, which people read badly and which exaggerates the top.
 * A bar whose length is the count is read exactly.
 */
export function FunnelPlot({
  points,
  slots,
  rtl,
}: Omit<PlotProps, 'formatted' | 'height'>) {
  const width = 640;
  /*
   * 🔴 EACH ROW CARRIES ITS NAME AND ITS NUMBER — FOUND BY READING ROW 3's
   * `/dashboards/sales` CAPTURE, and nothing in a test could have said it.
   *
   * The first version drew bars and nothing else: two coloured blocks a reader had to decode
   * through the legend, on a chart whose whole job is to say «this many became that many». ⛔ A
   * mark a reader cannot name is decoration.
   *
   * ⚠️ AND THE ROW IS TALLER NOW, not shorter — 44px rather than 34 — because the label and the
   * figure sit ABOVE the bar. The bar itself is thinner (10px), which is the «thin marks» rule:
   * the ink belongs to the reading, not to the block.
   */
  const rowHeight = 44;
  const height = points.length * rowHeight + 8;
  const max = Math.max(1, ...points.map((p) => p.values[0] ?? 0));
  const usable = width - PAD.left - PAD.right;
  const textX = rtl ? width - PAD.left : PAD.left;
  const valueX = rtl ? PAD.left : width - PAD.right;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      role="presentation"
      data-plot="funnel"
      style={plotSvgStyle(height)}
    >
      {points.map((p, i) => {
        const value = p.values[0] ?? 0;
        const len = (value / max) * usable;
        const x = rtl ? width - PAD.left - len : PAD.left;
        const top = i * rowHeight + 4;
        return (
          <g key={p.label}>
            {/*
              ⚠️ `start` IN BOTH DIRECTIONS, and the first attempt is why. In SVG, `text-anchor`
              is about the TEXT's own inline direction, not the page's: an Arabic string's START
              edge is its RIGHT one, so `end` at the right margin grew the label off the canvas
              and «عملاء محتملون جدد» rendered as «علون جدد». ⛔ Found by reading the capture —
              the string was complete in the DOM and only the DRAWING was wrong, which is the
              same class as message 74 row 7i's «A++» rendering as «++A».
            */}
            <text
              x={textX}
              y={top + 12}
              textAnchor="start"
              style={chartAxisTextStyle}
            >
              {p.label}
            </text>
            {/* ⚠️ THE FIGURE AT THE FAR END, so the eye reads name → bar → number along one line
                rather than hunting for it. */}
            <text
              x={valueX}
              y={top + 12}
              textAnchor={rtl ? 'start' : 'end'}
              style={chartAxisTextStyle}
            >
              {value}
            </text>
            <rect
              x={x}
              y={top + 20}
              width={Math.max(2, len)}
              height={10}
              rx={4}
              fill={slot(slots[i % slots.length] ?? 1)}
            />
          </g>
        );
      })}
    </svg>
  );
}

/* ─────────────────────────────── shared parts ─────────────────────────────── */

/** The zero line. ⛔ Recessive — it is scaffolding, not the reading. */
function Baseline({ width, height }: { width: number; height: number }) {
  return (
    <line
      x1={PAD.left}
      x2={width - PAD.right}
      y1={height - PAD.bottom}
      y2={height - PAD.bottom}
      stroke="var(--border-subtle)"
      strokeWidth={1}
    />
  );
}

/**
 * The category words along the axis.
 *
 * ⚠️ EVERY OTHER ONE WHEN THERE ARE MANY. Twelve month names at `--text-xs` collide; dropping
 * alternates keeps the axis readable and the table underneath still carries all twelve.
 */
function CategoryLabels({
  points,
  width,
  height,
  rtl,
}: {
  points: readonly PlotPoint[];
  width: number;
  height: number;
  rtl: boolean;
}) {
  const every = points.length > 8 ? 2 : 1;
  /*
   * 🔴 A LONG NAME IS SHORTENED RATHER THAN CLIPPED — found by reading row 3's
   * `/portfolio-analysis` capture, where «شركة البحر الأبيض» ran off the left edge of the
   * canvas and read as a different company.
   *
   * ⚠️ AN SVG DOES NOT WRAP OR ELLIPSIS ITS OWN TEXT: a `<text>` longer than the space simply
   * draws past the viewBox, so the browser gives no sign and the capture is the only place it
   * shows. ⛔ And a clipped name is worse than a shortened one — «شركة البحر» tells a reader
   * the name continues; a hard cut at the canvas edge tells them nothing.
   *
   * ⚠️ The budget is the per-category width in characters, and the FULL name is always in the
   * table the frame opens underneath, so nothing is lost.
   */
  const perLabel = Math.max(
    6,
    Math.floor((width - PAD.left - PAD.right) / Math.max(1, points.length) / 7),
  );
  const short = (text: string) =>
    text.length <= perLabel ? text : `${text.slice(0, perLabel - 1)}…`;
  return (
    <g>
      {points.map((p, i) =>
        i % every === 0 ? (
          <text
            key={p.label}
            x={scaleX(i, points.length, width, rtl)}
            y={height - 8}
            textAnchor="middle"
            style={chartAxisTextStyle}
          >
            {short(p.label)}
          </text>
        ) : null,
      )}
    </g>
  );
}
