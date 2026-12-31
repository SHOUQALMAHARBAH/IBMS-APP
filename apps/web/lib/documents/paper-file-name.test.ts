import { describe, expect, it } from 'vitest';
import { ltrIsolate } from '../i18n/bidi';
import { paperFileName, savedPaperName } from './paper-file-name';

describe('the name a paper is saved under', () => {
  it('is its own name and number, with nothing a file name may not hold', () => {
    expect(paperFileName('فاتورة', `عام ${ltrIsolate('2026/14')}`)).toBe(
      'فاتورة عام 2026-14.pdf',
    );
    expect(paperFileName('شهادة تأمين', 'P: 7<1>')).toBe(
      'شهادة تأمين P- 7-1-.pdf',
    );
  });

  it('is its name alone while it has no number', () => {
    expect(paperFileName('فاتورة', null)).toBe('فاتورة.pdf');
    expect(paperFileName('مقارنة العروض')).toBe('مقارنة العروض.pdf');
  });

  it('leaves the extension to the kind that arrives, where the caller asks for that', () => {
    expect(savedPaperName('سند', '2026/4')).toBe('سند 2026-4');
  });
});
