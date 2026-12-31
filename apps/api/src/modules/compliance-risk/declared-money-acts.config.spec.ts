import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ARTICLE_16_Y_7,
  ARTICLE_16_Y_8,
  ARTICLE_19_A_3,
} from './declared-money-acts.config';
import { DEVELOPER_RELEASE_CLAUSE } from './declared-act.config';

/** The adviser's page, and nothing else, is the source of these words. */
const PAGE = readFileSync(
  join(
    __dirname,
    '../../../../../docs/answers/legal-counsel-five-items-verbatim.md',
  ),
  'utf8',
).split('\n');

function windowOf(name: string) {
  const at = PAGE.findIndex((line) => line.startsWith(`🚨 النافذة ${name}`));
  const block = PAGE.slice(at + 1, at + 9);
  const one = (start: string) =>
    block.find((line) => line.startsWith(start)) ?? '';
  return {
    windowTitle: one('عنوان التنبيه: ').slice('عنوان التنبيه: '.length),
    articleText: one('"').trim().slice(1, -1),
    reasonHint: one('• [')
      .replace(/^• \[\s*/, '')
      .replace(/\s*\]\s*$/, ''),
    acknowledgementText: one('• أقر').slice(2).trim(),
  };
}

describe('the two declared windows of the money', () => {
  it.each([
    ['الثانية', ARTICLE_19_A_3],
    ['الثالثة', ARTICLE_16_Y_8],
  ])('window %s is the adviser’s own words', (name, act) => {
    expect(act).toMatchObject(windowOf(name));
    expect(windowOf(name).articleText.length).toBeGreaterThan(100);
  });

  it('neither acknowledgement releases the developing company by itself', () => {
    for (const act of [ARTICLE_19_A_3, ARTICLE_16_Y_8]) {
      expect(act.acknowledgementText).not.toContain(DEVELOPER_RELEASE_CLAUSE);
    }
  });

  it('shows no floor for the reason other than the office’s', () => {
    for (const act of [ARTICLE_19_A_3, ARTICLE_16_Y_8]) {
      expect(Object.values(act).join(' ')).not.toMatch(/حد أدنى/);
    }
  });

  /** Module 9 item 10. The bold marks of our transcription are not part of the instrument. */
  it('the fee beside a commission shows art. 16/ي/٧ in the instrument’s own words', () => {
    const lines = readFileSync(
      join(
        __dirname,
        '../../../../../docs/legal/cbj-instructions-9-2026-source-text.md',
      ),
      'utf8',
    ).split('\n');
    const words = (line: string) =>
      /«(.*)»/.exec(line.replace(/\*\*/g, ''))![1];
    const opening = lines.findIndex((l) => l.startsWith('**ي-** «**يُحظر'));
    const seventh = lines
      .slice(opening)
      .find((l) => l.startsWith('> **7-** «'))!;
    expect(ARTICLE_16_Y_7.articleText).toBe(
      `${words(lines[opening])} ${words(seventh)}`,
    );
    expect(ARTICLE_16_Y_7.acknowledgementText).not.toContain(
      DEVELOPER_RELEASE_CLAUSE,
    );
  });
});
