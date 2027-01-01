import { describe, expect, it } from 'vitest';
import { inspectWordForm } from '../insurer/word-form/word-form-reader';
import { textNodes, textOfNode } from '../insurer/word-form/word-form-writer';
import { parseXml } from '../insurer/word-form/word-xml';
import { builtInPaper } from '../office-form/default-forms.config';
import {
  standardPage,
  standardParts,
  type IssuedStandard,
} from './standard-paper';
import { OFFICE_STANDARDS, STANDARD_KEYS } from './standards.config';

const OFFICE = 'مكتب الاختبار لوساطة التأمين';
const APPROVERS = [
  { name: 'سامر العبادي', title: 'مدير الالتزام' },
  { name: 'هبة السعدي', title: 'مسؤولة حماية البيانات' },
  { name: 'ناصر الخطيب', title: 'المدير العام' },
];
const FIRST: IssuedStandard = {
  version: 1,
  issuedOn: new Date('2027-01-10'),
  approvers: APPROVERS,
};
const SECOND: IssuedStandard = {
  version: 2,
  issuedOn: new Date('2028-01-09'),
  approvers: APPROVERS,
};

const wordsOf = (parts: Map<string, Buffer>): string[] =>
  textNodes(parseXml(parts.get('word/document.xml')!.toString()))
    .map(textOfNode)
    .filter((words) => words.trim() !== '');

/** What the paper leaves open that is not the office's name, its day, its version or who approved it. */
const LEFT_TO_THE_PAPER: Partial<Record<string, RegExp>> = {
  // The model notices of its annex, which the office replaces by the one it publishes.
  'PRIV-STD-01': /^\[(أقواس|بيانات التواصل)\]$/,
  // «في تسمية الملف (مثل "[سري]" أو "[حساس]")».
  'PRIV-STD-02': /^\[(سري|حساس)\]$/,
  // The periods, which the office sets on the retention screen.
  'PRIV-STD-03':
    /^\[(يُحدَّد|يُحدَّد مع المستشار القانوني.*|مدة تُحدَّد|المستشار القانوني|التاريخ)\]$/,
};

describe.each(STANDARD_KEYS)('%s, printed in the name of the office', (key) => {
  const before = wordsOf(inspectWordForm(builtInPaper(key)));
  const after = wordsOf(standardParts(key, OFFICE, [FIRST]));

  it('leaves no place for a name, a day, a version or an approver', () => {
    const whole = after.join('\n');
    const open = (whole.match(/\[[^\]]+\]/g) ?? []).filter(
      (place) => !LEFT_TO_THE_PAPER[key]?.test(place),
    );
    expect(open).toEqual([]);
    expect(whole).not.toContain('____ /');
    // The three places to sign by hand stay open.
    expect(after.filter((w) => /^_+$/.test(w.trim()))).toHaveLength(3);
    for (const { name } of APPROVERS) expect(whole).toContain(name);
    expect(whole).toContain(OFFICE);
  });

  it('changes not one other word', () => {
    const PLACE =
      /\[الاسم القانوني لوسيط التأمين\]|^\[يُدرج التاريخ( عند الاعتماد)?\]$|^1\.0$|^_+$|^_+ \/ _+ \/ _+$/;
    const paper = before.filter((_, i) => {
      // The stored page numbers of the table of contents leave the print.
      return !(/^\d+$/.test(before[i]) && !after.includes(before[i]));
    });
    const kept = paper.filter((words) => !PLACE.test(words.trim()));
    const left = [...after];
    const missing = kept.filter((words) => {
      const at = left.indexOf(words);
      if (at < 0) return !/^\d+$/.test(words.trim());
      left.splice(at, 1);
      return false;
    });
    expect(missing).toEqual([]);
    const written = [OFFICE, '1.0', '10 كانون الثاني 2027', '____'];
    const unexpected = left.filter(
      (words) =>
        !written.some((value) => words.includes(value)) &&
        !APPROVERS.some((a) => words === `${a.name}، ${a.title}`),
    );
    expect(unexpected).toEqual([]);
  });

  it('carries its own title and says what differs', () => {
    const { title, differs } = OFFICE_STANDARDS[key];
    expect(before).toContain(title);
    const page = standardPage(key, OFFICE, [FIRST], { withCover: true });
    for (const line of differs) expect(page).toContain(line.slice(0, 20));
    if (before.join(' ').includes('للغاية'))
      expect(differs.some((line: string) => line.includes('للغاية'))).toBe(
        true,
      );
  });
});

it('lists each time the office issued it again', () => {
  const words = wordsOf(standardParts('PRIV-SOP-09', OFFICE, [FIRST, SECOND]));
  expect(words.filter((w) => w === '2.0')).toHaveLength(2);
  expect(words.filter((w) => w === '1.0')).toHaveLength(1);
  expect(words).toContain('تجديد الاعتماد');
});

it('before it is issued, only the name of the office is written in', () => {
  const words = wordsOf(standardParts('PRIV-STD-01', OFFICE, []));
  expect(words).toContain('[يُدرج التاريخ عند الاعتماد]');
  expect(words.join(' ')).not.toContain('[الاسم القانوني');
});
