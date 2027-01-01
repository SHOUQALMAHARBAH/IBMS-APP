'use client';

import type { ReactNode } from 'react';

import { PageHeader } from '../ui/Card';
import type { DataAttributes } from '../ui/data-attributes';
import {
  dashControlRow,
  dashKpiRow,
  dashSupportGrid,
} from './templates.styles';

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
  /**
   * `'hero'` (the default) is the board's own `1.4fr 1fr 1fr 1fr`: the first tile is what the
   * screen is about and the three beside it support it.
   *
   * ⚠️ `'peers'` IS NOT A STYLE CHOICE, AND IT WAS ADDED BECAUSE A MEASUREMENT DEMANDED IT.
   * Four of §5's dashboards show figures with NO hero among them — an insurer's four service
   * scores, an employee's five rates — and under `'hero'` the first of four peers is rendered
   * 40% wider than the rest, which asserts an importance nobody decided. ⟶ `dashSupportGrid`,
   * whose own comment already said it was for «a dashboard whose figures are peers» and which
   * no caller could reach.
   *
   * ⛔ It is NOT a way to avoid choosing a hero. Where one figure IS the subject, `'hero'` is
   * the shape the owner approved and the hero is the screen's own answer to «what is this about».
   */
  kpiLayout?: 'hero' | 'peers';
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
  kpiLayout = 'hero',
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

      {/*
        ⚠️ SKIPPED ENTIRELY WHEN THERE ARE NO FIGURES, for the same reason the control row is: an
        empty grid still costs its `gap`, and a page with one inexplicably larger space in it is
        what the walk complains about. A dashboard whose figures arrive after a lookup renders
        this row only once they have.
      */}
      {kpis ? (
        <div
          style={kpiLayout === 'peers' ? dashSupportGrid : dashKpiRow}
          data-dash-kpis
        >
          {kpis}
        </div>
      ) : null}

      {children}

      {provenance}
    </>
  );
}
