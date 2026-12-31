import { describe, expect, it } from 'vitest';
import { statementContentFixture } from '../../../test/utils/statement-content';
import { statementSheet } from './statement-sheet';
import { buildStatementHtml } from './statement.template';

/** Module 17 item 3 — the words a reader sees, without the tags and the marks that only place them. */
const words = (html: string) =>
  html
    .replace(/<style>[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u2066-\u2069]/g, '');

describe('the language of a statement', () => {
  it('⛔ no English word stands in the Arabic one', () => {
    const paper = words(
      buildStatementHtml(
        statementSheet(statementContentFixture(), 'ar', false),
      ),
    );
    expect(paper).toContain('كشف حساب');
    expect(paper).toContain('مباشرةً لشركة التأمين');
    expect(paper.match(/[A-Za-z]+/g) ?? []).toEqual([]);
  });

  it('the English one is English, but for a name that is on record in Arabic alone', () => {
    const paper = words(
      buildStatementHtml(
        statementSheet(statementContentFixture(), 'en', false),
      ),
    );
    expect(paper).toContain('Statement of account');
    expect(paper).toContain('Motor Comprehensive');
    for (const arabic of ['كشف', 'الخلاصة', 'دينار', 'تأمين المركبات'])
      expect(paper).not.toContain(arabic);
  });

  it('⛔ what he paid straight to the insurer is said to be that, never money the office received', () => {
    const { sections } = statementSheet(statementContentFixture(), 'ar', false);
    const [paidToOffice, paidToInsurer] = sections[1].tables[0].rows;
    expect(paidToOffice.join(' ')).not.toContain('مباشرةً لشركة التأمين');
    expect(paidToInsurer.join(' ')).toContain('مباشرةً لشركة التأمين');
  });
});
