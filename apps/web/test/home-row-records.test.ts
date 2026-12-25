import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 🔴 WALK 2 ROWS 25 AND 35 — A ROW'S PRESS OPENED THE WHOLE BOOK.
 *
 *   > «بنود الرئيسية تفتح القائمة كلها لا المعدود: «١ فرصة تنتظر» تفتح ٢٠ فرصة»
 *   > «١٨٢ عميلاً نشطاً بلا موافقة ← سجِّل الموافقة» تفتح قائمة **كل** العملاء (٢٥٧) بلا ترشيح»
 *
 * ⚠️ READ FROM THE SOURCE where the defect is a missing line or a line in the wrong lifecycle
 * phase — `form-wizard.test.ts`'s own stated reason.
 */

const QUEUE = join(__dirname, '..', 'components', 'ui', 'WorkQueue.tsx');
const HOME = join(__dirname, '..', 'app', '(app)', 'page.tsx');

function code(path: string): string {
  return readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(?<![:'"\\])\/\/[^\n]*/g, '');
}

describe('a work row opens the records it counted', () => {
  it('🔴 renders them under the row, not inside its anchor', () => {
    const source = code(QUEUE);
    expect(source).toContain('data-queue-records=');
    /*
     * ⛔ A `<details>` NESTED IN AN `<a>` IS INVALID HTML and gives a keyboard reader two stops
     * for one destination — the same argument this component already makes for drawing the ACT as
     * the link's trailing element. ⟶ The disclosure must come AFTER the closing tag.
     */
    expect(source.indexOf('</Tag>')).toBeLessThan(
      source.indexOf('data-queue-records='),
    );
  });

  it('⛔ lets the DOM own `open`, because `toggle` is asynchronous', () => {
    const source = code(QUEUE);
    /*
     * Message 77 item 17: `<details open={…}>` synced from `onToggle` is a race the component
     * cannot win — any re-render landing between the browser's toggle and React's commit
     * re-applies `open={false}`. Found by BISECTION on `PermissionMatrix`.
     */
    expect(source).not.toMatch(/<details[^>]*\sopen=/);
    expect(source).toContain('onToggle=');
  });

  it('⚠️ asks for the records once, and only when a row is first opened', () => {
    const source = code(QUEUE);
    expect(source).toMatch(/row\.records === undefined/);
    expect(source).toContain('onRequestRecords(row.id)');
  });

  it('🔴 and the home screen fetches them per kind', () => {
    const source = code(HOME);
    expect(source).toContain('getHomeWorkRecords(');
    expect(source).toContain('showRecordsLabel=');
    /* ⛔ No Arabic written: `slaDashShow` «عرض» is the filter control on `/sla-dashboard`. */
    expect(source).toContain("t('slaDashShow')");
    // The records reach the row, keyed by its kind.
    expect(source).toMatch(/records: workRecords\[w\.kind\]/);
  });
});
