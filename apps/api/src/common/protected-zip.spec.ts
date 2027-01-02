import { describe, expect, it } from 'vitest';
import {
  readProtectedZip,
  WrongPassword,
} from '../../test/utils/protected-zip-reader';
import {
  handPackage,
  newPackagePassword,
  plainFileName,
  writeProtectedZip,
} from './protected-zip';

/** Made by `pyzipper` 0.3 (AES-256, AE-2), which also opened an archive this writer made. */
const BY_ANOTHER_TOOL = Buffer.from(
  'UEsDBBQAAQhjAARpIl4AAAAAUQAAAKAFAAAOAAsA2YjYsdmC2KkgMS50eHQBmQcAAgBBRQMIACicC2jBxkitHNzcWmFEChfzw38jidSWAUWoKTlnFBxeckgwedkut0CFBlvRRHfIpVd3rgxOBNxZr7A2btGcrYCgEJ3Mm98bcuYGQ+h2GRbOH1BLAQIUAxQAAQhjAARpIl4AAAAAUQAAAKAFAAAOAAsAAAAAAAAAAACAAQAAAADZiNix2YLYqSAxLnR4dAGZBwACAEFFAwgAUEsFBgAAAAABAAEARwAAAIgAAAAAAA==',
  'base64',
);

const files = new Map([
  ['طلب 2026-5 - الشرق.docx', Buffer.from('محتوى الورقة '.repeat(5000))],
  ['ورقة 1.pdf', Buffer.alloc(0)],
  ['ب.bin', Buffer.from([0, 255, 7])],
]);

describe('ط٢٠٢ — a zip locked with AES-256', () => {
  it('the reader these tests use opens what another tool locked', () => {
    const open = readProtectedZip(BY_ANOTHER_TOOL, 'known-word-2345');
    expect([...open.keys()]).toEqual(['ورقة 1.txt']);
    expect(open.get('ورقة 1.txt')?.toString('utf8')).toBe(
      'نصّ كتبته أداة أخرى '.repeat(40),
    );
  });

  it('what this writes opens with its password, byte for byte and with its Arabic names', () => {
    const open = readProtectedZip(
      writeProtectedZip(files, 'abcd-efgh'),
      'abcd-efgh',
    );
    expect([...open.keys()]).toEqual([...files.keys()]);
    for (const [name, bytes] of files)
      expect(open.get(name)?.equals(bytes)).toBe(true);
  });

  it('⛔ another password opens nothing, and neither does a changed byte', () => {
    const zip = writeProtectedZip(files, 'abcd-efgh');
    for (const wrong of ['abcd-efgi', '', 'ABCD-EFGH']) {
      expect(() => readProtectedZip(zip, wrong)).toThrow(WrongPassword);
    }
    const touched = Buffer.from(zip);
    // Inside the first file's locked bytes.
    touched[120] ^= 1;
    expect(() => readProtectedZip(touched, 'abcd-efgh')).toThrow(WrongPassword);
  });

  it('⛔ nothing of the file is readable, and two archives of one file differ', () => {
    const one = writeProtectedZip(files, 'abcd-efgh');
    expect(one.includes(Buffer.from('محتوى'))).toBe(false);
    expect(one.equals(writeProtectedZip(files, 'abcd-efgh'))).toBe(false);
  });

  it('the password is long, readable on the telephone, and new every time', () => {
    const made = new Set(Array.from({ length: 200 }, newPackagePassword));
    expect(made.size).toBe(200);
    for (const word of made) {
      expect(word).toMatch(/^([a-z2-9]{4}-){4}[a-z2-9]{4}$/);
      expect(word).not.toMatch(/[ilo01]/);
    }
  });

  it('a package carries its password beside it and never inside it', () => {
    const handed = handPackage('طلب.zip', files);
    const zip = Buffer.from(handed.contentBase64, 'base64');
    expect(zip.includes(Buffer.from(handed.password))).toBe(false);
    expect(readProtectedZip(zip, handed.password).size).toBe(3);
  });

  it('a stroke in a name makes no folder', () => {
    expect(plainFileName('2026/5 - شركة\\ب.docx')).toBe('2026-5 - شركة-ب.docx');
  });
});
