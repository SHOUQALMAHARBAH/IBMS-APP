'use client';

import type { ReactNode } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { EmptyState, ErrorState, SkeletonList, Table, Td, Th, Tr } from '../ui';
import type { ChartSlot } from '../ui';
import {
  chartCaptionStyle,
  chartFrameStyle,
  chartLegendItemStyle,
  chartLegendStyle,
  chartPlotStyle,
  chartSwatch,
  chartTableToggleStyle,
  chartTitleStyle,
} from './chart.styles';

/**
 * 🔴 EVERY CHART IN THIS PRODUCT WEARS THIS FRAME — OWNER DECISION 204 RULING 3.
 *
 * «اللوحات بدي رسمات و تحليلات وأعمدة بتوضح كلشي لانو من اسمهم لوحات مش وثائق بدنا اشي ابداعي.»
 *
 * The frame is what makes a drawing an ANSWER rather than a decoration, and it holds the four
 * things a chart in this product may not be shipped without:
 *
 * 1. **A title that says what it answers.** ⛔ Not what it plots. «الأقساط بالشهر» names the axes;
 *    «هل الأقساط تنمو؟» is the question the reader opened the dashboard with.
 * 2. **The four states.** Loading, EMPTY SAID IN WORDS, an error with a way forward, and data —
 *    the frontend directive's own requirement, and a chart is the easiest place to forget it
 *    because an empty plot still draws axes and looks like a working screen with no business.
 * 3. **The exact numbers underneath, collapsed.** Her ruling: «والجدول يبقى تحت الرسم لمن يريد
 *    الرقم». ⚠️ It is also the accessible alternative — a `<svg>` is not readable by a screen
 *    reader however well it is labelled, and a `<table>` is.
 * 4. **A legend whenever there are two or more series.** Identity is never colour alone (WCAG
 *    1.4.1), and the four chart tokens' worst adjacent pair separates well for protan and deutan
 *    but poorly for tritan — measured — so the words do the work the hues cannot.
 *
 * ⛔ AND THE TABLE IS NOT OPTIONAL. A caller that cannot produce rows for its own chart is a
 * caller that cannot say what it drew.
 */
export interface ChartSeries {
  /** The series' own word, from the dictionary. ⛔ Never written here. */
  name: string;
  slot: ChartSlot;
}

export interface ChartTable {
  /** Column headings, the first naming the category axis. */
  columns: readonly string[];
  /** One row per category: its name, then one formatted value per series. */
  rows: readonly (readonly string[])[];
}

export function ChartFrame({
  title,
  caption,
  series,
  table,
  state,
  loadError,
  emptyText,
  children,
  testId,
}: {
  title: string;
  caption?: string;
  /** Two or more means a legend; one means the title already names it. */
  series?: readonly ChartSeries[];
  table: ChartTable;
  state: 'loading' | 'error' | 'empty' | 'data';
  /** ⛔ Must carry a way forward, which is what `check:load-error-way-forward` holds. */
  loadError?: string;
  /**
   * ⛔ REQUIRED, AND SAID IN WORDS. «لا توجد بيانات» is not a sentence a reader can act on,
   * and a default supplied here would be this file writing a screen's words. A caller that
   * cannot say what an empty chart means has not decided what the chart is for.
   */
  emptyText: string;
  children: ReactNode;
  testId: string;
}) {
  const { t } = useLanguage();

  return (
    <section style={chartFrameStyle} data-testid={testId} data-chart="">
      <div>
        <h3 style={chartTitleStyle}>{title}</h3>
        {caption ? <p style={chartCaptionStyle}>{caption}</p> : null}
      </div>

      {state === 'loading' ? (
        /* ⚠️ `SkeletonList`, not a bare `Skeleton`: it carries the accessible label, and a
           silent grey block is a loading state a screen reader cannot report. */
        <SkeletonList rows={5} label={t('commonLoading')} />
      ) : state === 'error' ? (
        <ErrorState
          title={loadError ?? t('commonTryAgain')}
          data-testid={`${testId}-error`}
        />
      ) : state === 'empty' ? (
        <EmptyState title={emptyText} data-testid={`${testId}-empty`} />
      ) : (
        <>
          {/* ⚠️ THE SCROLL BOX. A wide chart scrolls inside itself — the document body never
              scrolls sideways. ⛔ The HEIGHT is bounded by each plot's own `<svg>` and NOT here:
              a wrapper's `maxHeight` does not constrain a child that sizes itself, which is the
              first attempt at walk finding M4 and it measured 340px against a 240px ceiling. */}
          <div style={chartPlotStyle}>{children}</div>

          {/*
            ⚠️ THE LEGEND IS ABSENT FOR ONE SERIES, DELIBERATELY. A legend box naming the only
            thing on the chart repeats the title, and decision 153 ruling 1 is about exactly that:
            one fact twice under two labels.
          */}
          {series && series.length > 1 ? (
            <ul style={chartLegendStyle} data-testid={`${testId}-legend`}>
              {series.map((s) => (
                <li key={s.name} style={chartLegendItemStyle}>
                  <span aria-hidden="true" style={chartSwatch(s.slot)} />
                  {s.name}
                </li>
              ))}
            </ul>
          ) : null}

          {/*
            🔴 «والجدول يبقى تحت الرسم لمن يريد الرقم» — her ruling, and the accessible
            alternative in the same element. ⛔ Collapsed rather than absent: a chart answers
            «which way is this going», and the exact figure is a different question that must
            still have an answer on the same screen.
          */}
          <details data-testid={`${testId}-table`}>
            <summary style={chartTableToggleStyle}>
              {t('chartShowNumbers')}
            </summary>
            <Table>
              <thead>
                <Tr>
                  {table.columns.map((c) => (
                    <Th key={c}>{c}</Th>
                  ))}
                </Tr>
              </thead>
              <tbody>
                {table.rows.map((row) => (
                  <Tr key={row[0]}>
                    {row.map((cell, i) => (
                      <Td key={`${row[0]}-${i}`}>{cell}</Td>
                    ))}
                  </Tr>
                ))}
              </tbody>
            </Table>
          </details>
        </>
      )}
    </section>
  );
}
