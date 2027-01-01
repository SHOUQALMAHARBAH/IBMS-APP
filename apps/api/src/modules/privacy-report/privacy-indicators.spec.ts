import { describe, expect, it } from 'vitest';
import { STANDARD_KEYS } from '../office-standard/standards.config';
import { standardPage } from '../office-standard/standard-paper';
import {
  figureInWords,
  INDICATOR_KEYS,
  PRIVACY_INDICATORS,
  reportFigure,
} from './privacy-indicators.config';

const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, '|')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .replace(/\|[|\s]*/g, '|');

describe('the indicators of the standards and procedures', () => {
  const papers = new Map(
    STANDARD_KEYS.map((key) => [
      key,
      plain(standardPage(key, 'مكتب', [], { withCover: false })),
    ]),
  );

  it.each(INDICATOR_KEYS)('%s stands in its paper with its target', (key) => {
    const { paper, text, target } = PRIVACY_INDICATORS[key];
    expect(papers.get(paper)).toContain(`|${text}|${target}|`);
  });

  it('leaves no indicator of a paper out', () => {
    for (const [key, text] of papers) {
      const table = text.split('|المؤشر|المستهدف|دورية المتابعة|')[1];
      const first = PRIVACY_INDICATORS;
      const ours = INDICATOR_KEYS.filter((k) => first[k].paper === key);
      const cells = table.split('|');
      const rows = ours.map((_, i) => cells[i * 3]);
      expect(rows).toEqual(ours.map((k) => first[k].text));
      expect(cells[ours.length * 3]).toMatch(/^11\. /);
    }
  });

  it('never says 0% of nothing', () => {
    const none = reportFigure('leaversSameDay', { count: 0, total: 0 });
    expect(none).toMatchObject({ value: null, met: null });
    expect(figureInWords(none)).toBe('لا توجد حالات بعد');
    const all = reportFigure('leaversSameDay', { count: 3, total: 3 });
    expect(all).toMatchObject({ value: 100, met: true });
    expect(figureInWords(all)).toBe('100% (3 من 3)');
    expect(
      reportFigure('leaversSameDay', { count: 2, total: 3 }),
    ).toMatchObject({ value: 66.7, met: false });
  });

  it('judges the exact figure, not the rounded one', () => {
    expect(
      reportFigure('leaversSameDay', { count: 9999, total: 10000 }),
    ).toMatchObject({ value: 100, met: false });
  });

  it('says why what the system cannot count is not counted', () => {
    const figure = reportFigure('encryptedStores', null);
    expect(figureInWords(figure)).toBe(
      `لا يُحسب من النظام: ${figure.notCounted}`,
    );
  });

  it('keeps an average with the number of its cases', () => {
    const figure = reportFigure('hoursToContain', { average: 5.25, of: 2 });
    expect(figure).toMatchObject({ value: 5.3, met: false });
    expect(figureInWords(figure)).toBe('5.3 ساعة (عدد الحالات 2)');
  });
});
