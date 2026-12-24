import { describe, expect, it } from 'vitest';
import {
  attachmentDisposition,
  storedFileName,
  uploadedName,
} from './content-disposition.util';

describe('attachmentDisposition', () => {
  it('carries an Arabic name in filename* and an ASCII fallback beside it', () => {
    const header = attachmentDisposition('نموذج طلب تأمين.docx');
    expect(header).toMatch(
      /^attachment; filename="file\.docx"; filename\*=UTF-8''/,
    );
    expect(decodeURIComponent(header.split("UTF-8''")[1])).toBe(
      'نموذج طلب تأمين.docx',
    );
    // A header is ASCII, or node refuses to send it.
    expect(/^[\x20-\x7e]+$/.test(header)).toBe(true);
  });

  it('⛔ lets nothing an uploader typed close the quoted string or start a new header', () => {
    const header = attachmentDisposition('a"; evil=1\r\nSet-Cookie: x=1.pdf');
    expect(header).not.toContain('\r');
    expect(header).not.toContain('\n');
    expect(header.match(/"/g)).toHaveLength(2);
  });
});

describe('storedFileName', () => {
  it('🔴 cuts by CHARACTER, so a long name never ends in half an emoji', () => {
    // 199 letters, then an emoji whose two UTF-16 halves straddle position 200.
    const stored = storedFileName(`${'a'.repeat(199)}😀.docx`, 'file');
    expect([...stored]).toHaveLength(200);
    expect(stored.endsWith('😀')).toBe(true);
    // …and the header for it can be built: `encodeURIComponent` THROWS on a lone surrogate.
    expect(() => attachmentDisposition(stored)).not.toThrow();
    // A name that already holds one (stored before this fix) is served, not answered with a 500.
    expect(() => attachmentDisposition('a\uD83D.docx')).not.toThrow();
  });

  it('keeps the last segment only, and falls back when nothing is left', () => {
    expect(storedFileName('..\\..\\secret\\form.docx', 'x')).toBe('form.docx');
    expect(storedFileName('/etc/passwd', 'x')).toBe('passwd');
    expect(storedFileName('   ', 'form.docx')).toBe('form.docx');
    expect(storedFileName('a'.repeat(300), 'x')).toHaveLength(200);
  });
});

describe('uploadedName', () => {
  it('reads a UTF-8 name the parser handed over as Latin-1', () => {
    const asParsed = Buffer.from('نموذج طلب.docx', 'utf8').toString('latin1');
    expect(uploadedName(asParsed)).toBe('نموذج طلب.docx');
    expect(storedFileName(asParsed, 'x')).toBe('نموذج طلب.docx');
  });

  it('leaves alone a name that is already right, plain ASCII, or genuinely Latin-1', () => {
    expect(uploadedName('نموذج.docx')).toBe('نموذج.docx');
    expect(uploadedName('form.docx')).toBe('form.docx');
    expect(uploadedName('r\u00e9sum\u00e9.docx')).toBe('r\u00e9sum\u00e9.docx');
  });
});
