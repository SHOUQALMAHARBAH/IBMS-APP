'use client';

import type { ReactNode } from 'react';

import { PageHeader } from '../ui/Card';
import type { DataAttributes } from '../ui/data-attributes';
import { dashControlRow, dashKpiRow } from './templates.styles';

/*
 * TEMPLATE 3 OF 4 — «قالب اللوحة». Owner decision 195 ruling 1; the board is
 * `docs/design-system/templates/Dashboard.dc.html`.
 *
 * ## THE DEFECT IT EXISTS TO CLOSE, IN HER OWN WORDS
 *
 * The dashboards drew the harshest lines in the whole walk, and they name a shape rather than a
 * taste: *«لوحة مؤشرات الأداء شكلها عرة … اغلبها فاضي بس المعلومات ع طرف واحد من الشاشة و مش
 * متسقات يعني فش مسافة موحدة معهم كل وحدة تصميم ومش ع قريد واحد»* — the figures crowd one edge,
 * each is laid out its own way, and none of them is on a grid. And on the financial report:
 * *«لازم انزل لاخر الشاشة 9 متر عشان اعرف شو البيانات الي فيها»*.
 *
 * ⟶ Three properties close that, and this template is only those three:
 *
 *   1. **One control row, on one grid line** — the period beside the filters, never wrapping
 *      against each other.
 *   2. **The figures in a declared row with a HERO** — `1.4fr 1fr 1fr 1fr`. A dashboard whose
 *      every tile is identical has no subject; the hero is what the screen is about.
 *   3. **The charts in cards of DIFFERENT widths**, from `dashChartRow` / `dashHalfRow`, so the
 *      page reads as composed rather than as a grid of boxes.
 *
 * ## ⚠️ «كما في …» IS A PROP, AND PER FIGURE RATHER THAN PER PAGE
 *
 * Message 66 §25 measured this and `dashboard-period-honesty.py` enforces it: the executive
 * dashboard printed ONE as-of line over eleven figures, *«which reads as a statement about all of
 * them and was true of three»*. ⟶ So this template takes `provenance` as a node the caller has
 * already composed per figure (`FigurePeriod` / `ReportProvenance`), and deliberately offers no
 * single page-level date of its own — a convenience field here would invite exactly the claim
 * that gate exists to refuse.
 *
 * ## ⛔ EVERY FIGURE IS CLICKABLE, AND THAT IS THE CALLER'S TO WIRE
 *
 * Decision 195 ruling 2: «كل مرحلة وكل بطاقة تُضغَط». The walk found the opposite —
 * *«الكاردز الي فيها ما بتفتح هي بس شكل وفيها رقم لما اضغط عليها ما بصير شي»*. A tile's
 * destination is its own list and only the screen knows it, so `KpiTile` takes the href; what
 * this template guarantees is that there is somewhere for it to go, not what it is.
 */

export interface DashboardPageProps extends DataAttributes {
  title: ReactNode;
  /** One line saying what the dashboard answers. */
  description: ReactNode;
  /**
   * The period control — a segmented «هذا الشهر · الربع · السنة», from `PeriodPicker`.
   *
   * `null` for a dashboard whose figures are all as-of-now and have no period to choose, which
   * is three of the shipped ones (measured: only two configs declare a `metricScope`).
   */
  periodControl: ReactNode;
  /** The filter row, on the same grid line as the period. `null` where there is nothing to filter. */
  filters: ReactNode;
  /**
   * The figure tiles — the hero first, then the three supporting it.
   *
   * ⚠️ A NODE RATHER THAN A LIST OF TILE PROPS. `KpiTile` already has a wide and well-argued
   * API (spark points, a delta line, provenance, an href); re-describing it here would be a
   * second declaration of the same thing, and the two would disagree the first time one gained
   * a field.
   */
  kpis: ReactNode;
  /** The chart cards, laid out by the caller with `dashChartRow` / `dashHalfRow`. */
  children?: ReactNode;
  /** Where the figures came from and as of when, composed per figure. */
  provenance?: ReactNode;
}

export function DashboardPage({
  title,
  description,
  periodControl,
  filters,
  kpis,
  children,
  provenance,
  ...dataAttributes
}: DashboardPageProps) {
  return (
    <>
      <PageHeader title={title} description={description} {...dataAttributes} />

      {/*
        ⚠️ THE ROW IS SKIPPED ENTIRELY WHEN THERE IS NEITHER CONTROL, rather than rendered empty.
        An empty grid row still costs its `gap` from `pageStackStyle`, which is how a page ends up
        with one inexplicably larger space in it — and the walk complains about exactly that kind
        of gap («فش مسافة موحدة معهم»).
      */}
      {periodControl || filters ? (
        <div style={dashControlRow} data-dash-controls>
          <div>{periodControl}</div>
          <div>{filters}</div>
        </div>
      ) : null}

      <div style={dashKpiRow} data-dash-kpis>
        {kpis}
      </div>

      {children}

      {provenance}
    </>
  );
}
