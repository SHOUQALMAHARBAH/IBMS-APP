import { describe, expect, it } from 'vitest';
import {
  buildComplaintAcknowledgementHtml,
  type ComplaintAcknowledgementData,
} from './complaint-acknowledgement.template';
import {
  complaintMechanism,
  EMPTY_COMPLAINTS_CONTACT,
} from './complaint-mechanism.config';

const BASE_DATA: ComplaintAcknowledgementData = {
  complaintId: 'complaint-123',
  customerLegalName: 'شركة الأفق للتأمين',
  issue: 'Delayed response on my claim',
  category: 'unanswered_claim',
  createdAt: new Date('2026-01-15T00:00:00Z'),
  dueAt: new Date('2026-01-29T00:00:00Z'),
  bodyEn: 'Thank you for contacting us.',
  bodyAr: 'شكراً لتواصلكم معنا.',
  serial: null,
  mechanismAr: complaintMechanism('مكتب', EMPTY_COMPLAINTS_CONTACT, 'ar', null),
  mechanismEn: complaintMechanism(
    'Office',
    EMPTY_COMPLAINTS_CONTACT,
    'en',
    null,
  ),
};

describe('buildComplaintAcknowledgementHtml', () => {
  it('renders an AR-only document with dir="rtl" and no English section', () => {
    const html = buildComplaintAcknowledgementHtml(BASE_DATA, 'AR');
    expect(html).toContain('dir="rtl"');
    expect(html).not.toContain('dir="ltr"');
    expect(html).toContain('شكراً لتواصلكم معنا.');
    expect(html).not.toContain('Thank you for contacting us.');
  });

  it('renders an EN-only document with dir="ltr" and no Arabic section', () => {
    const html = buildComplaintAcknowledgementHtml(BASE_DATA, 'EN');
    expect(html).toContain('dir="ltr"');
    expect(html).not.toContain('dir="rtl"');
    expect(html).toContain('Thank you for contacting us.');
    expect(html).not.toContain('شكراً لتواصلكم معنا.');
  });

  it("DUAL renders both sections, Arabic first (this system's primary language)", () => {
    const html = buildComplaintAcknowledgementHtml(BASE_DATA, 'DUAL');
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('dir="ltr"');
    expect(html).toContain('شكراً لتواصلكم معنا.');
    expect(html).toContain('Thank you for contacting us.');
    expect(html.indexOf('dir="rtl"')).toBeLessThan(html.indexOf('dir="ltr"'));
  });

  it('translates a known category to its bilingual label, not the raw snake_case value', () => {
    const htmlEn = buildComplaintAcknowledgementHtml(BASE_DATA, 'EN');
    expect(htmlEn).toContain('Unanswered Claim');
    expect(htmlEn).not.toContain('unanswered_claim');

    const htmlAr = buildComplaintAcknowledgementHtml(BASE_DATA, 'AR');
    expect(htmlAr).toContain('مطالبة دون رد');
  });

  it('falls back to the raw category string for an unrecognized value, rather than dropping it', () => {
    const html = buildComplaintAcknowledgementHtml(
      { ...BASE_DATA, category: 'some_future_category' },
      'EN',
    );
    expect(html).toContain('some_future_category');
  });

  it('omits the SLA due-date row entirely when no SLA timer exists', () => {
    const html = buildComplaintAcknowledgementHtml(
      { ...BASE_DATA, dueAt: null },
      'EN',
    );
    expect(html).not.toContain('Expected Response By');
  });

  it('escapes HTML-shaped customer-supplied content instead of injecting it raw', () => {
    const html = buildComplaintAcknowledgementHtml(
      { ...BASE_DATA, issue: '<script>alert(1)</script>' },
      'EN',
    );
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('escapes a single quote too, not just the other 4 HTML-special characters', () => {
    const html = buildComplaintAcknowledgementHtml(
      { ...BASE_DATA, issue: "It's been unresolved for weeks" },
      'EN',
    );
    expect(html).not.toContain("It's been unresolved for weeks");
    expect(html).toContain('It&#39;s been unresolved for weeks');
  });

  /*
   * MODULE 12 items 1 and 3 — the customer's paper carries the REGISTER's serial and the three
   * levels of art. 15/س, and an office that entered no complaints contact SAYS so on it.
   */
  it('prints the serial instead of the id, and the three levels in order', () => {
    const html = buildComplaintAcknowledgementHtml(
      { ...BASE_DATA, serial: '2026/7' },
      'AR',
    );
    expect(html).toContain('2026/7');
    expect(html).not.toContain('complaint-123');
    const office = html.indexOf('أولاً: لدى مكتب');
    const insurer = html.indexOf('ثانياً: لدى شركة التأمين');
    const bank = html.indexOf('ثالثاً: لدى البنك المركزي الأردني');
    expect(office).toBeGreaterThan(-1);
    expect(insurer).toBeGreaterThan(office);
    expect(bank).toBeGreaterThan(insurer);
    expect(html).toContain(
      'لم يُدخِل المكتب بعدُ جهة الاتصال الخاصة بالشكاوى.',
    );
  });

  it('prints the office contact when there is one, and no «missing» sentence', () => {
    const html = buildComplaintAcknowledgementHtml(
      {
        ...BASE_DATA,
        mechanismAr: complaintMechanism(
          'مكتب',
          { name: 'ريم', phone: '0790000000', email: null, address: null },
          'ar',
          null,
        ),
      },
      'AR',
    );
    expect(html).toContain('المسؤول عن الشكاوى: ريم');
    expect(html).toContain('الهاتف: \u20660790000000\u2069');
    expect(html).not.toContain('لم يُدخِل المكتب');
    expect(html).not.toContain('البريد الإلكتروني');
  });

  it('decision 236 — the Central Bank’s contact is printed as written, and nothing stands there while it is empty', () => {
    const bankLines = (text: string | null) =>
      complaintMechanism('مكتب', EMPTY_COMPLAINTS_CONTACT, 'ar', text).levels[2]
        .lines;
    expect(bankLines(null)).toHaveLength(1);
    expect(bankLines('  ')).toHaveLength(1);
    expect(bankLines('سطر أول\nسطر ثانٍ').slice(1)).toEqual([
      'سطر أول',
      'سطر ثانٍ',
    ]);
    const html = buildComplaintAcknowledgementHtml(
      {
        ...BASE_DATA,
        mechanismAr: complaintMechanism(
          'مكتب',
          EMPTY_COMPLAINTS_CONTACT,
          'ar',
          'نص تجريبي <للفحص>',
        ),
      },
      'AR',
    );
    expect(html).toContain('نص تجريبي &lt;للفحص&gt;');
  });
});
