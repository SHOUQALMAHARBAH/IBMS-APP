import { beforeEach, describe, expect, it } from 'vitest';
import { openedFor, rowOfPress } from './opened-by';

const press = (selector: string) => {
  const button = document.querySelector(selector)!;
  return rowOfPress(button);
};

describe('the row a panel was opened for', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('two rows of a table are two records, and the same row is the same one', () => {
    document.body.innerHTML = `<main><table><tbody>
      <tr><td>عام 2026/1</td><td><button id="a">سجّل</button></td></tr>
      <tr><td>عام 2026/2</td><td><button id="b">سجّل</button></td></tr></tbody></table></main>`;
    expect(press('#a')).not.toBe(press('#b'));
    expect(press('#a')).toContain('2026/1');
  });

  it('cards with no marks are told apart by what they say', () => {
    document.body.innerHTML = `<main><div>
      <div><p>دفعة أولى</p><div><button id="a">سجّل</button></div></div>
      <div><p>دفعة ثانية</p><div><button id="b">سجّل</button></div></div></div></main>`;
    expect(press('#a')).toBe('دفعة أولىسجّل');
    expect(press('#b')).toBe('دفعة ثانيةسجّل');
  });

  it('an id on the row is the record, whatever the row says today', () => {
    const id = '3f2b1c00-0000-4000-8000-000000000001';
    document.body.innerHTML = `<main><div data-claim="${id}"><p>قبل ٣ أيام</p><button id="a">سجّل</button></div><div><button>سجّل</button></div></main>`;
    expect(press('#a')).toBe(id);
  });

  it('a list of one row is still that row', () => {
    document.body.innerHTML = `<main><div><div><p>أحمد</p><button id="a">سجّل</button></div></div></main>`;
    expect(press('#a')).toContain('أحمد');
  });

  it('the button of the page itself is the same button while its list changes', () => {
    const page = (rows: string) =>
      `<main><div><header><h1>العملاء</h1><div><button id="new">عميل جديد</button></div></header>
        <section><div><button id="in">أضف</button></div><table><tbody>${rows}</tbody></table></section></div></main>`;
    document.body.innerHTML = page('<tr><td>سامي</td></tr>');
    const before = [press('#new'), press('#in')];
    document.body.innerHTML = page('<tr><td>رنا</td></tr>');
    expect([press('#new'), press('#in')]).toEqual(before);
    expect(before).toEqual(['عميل جديد', 'أضف']);
  });

  it('only a panel asks, and one the address opened says nothing', () => {
    document.body.innerHTML = `<main><ul><li>سامي <button id="a">سجّل</button></li></ul></main>
      <div role="dialog"><form id="panel"></form></div><form id="page"></form>`;
    document.querySelector<HTMLButtonElement>('#a')!.click();
    const form = (id: string) => document.querySelector<HTMLFormElement>(id)!;
    expect(openedFor(form('#panel'))).toContain('سامي');
    expect(openedFor(form('#page'))).toBe('');
    window.history.pushState(null, '', '?open=1');
    expect(openedFor(form('#panel'))).toBe('');
  });
});
