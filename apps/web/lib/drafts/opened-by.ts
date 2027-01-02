/**
 * Which record a side panel was opened for. A panel's name is the same for every row of its list, so what was
 * typed for one row would be offered on the next. The press that opened it says which row it was.
 */
const ROW = 'tr,li,article,[role="row"],[role="listitem"]';
const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

const textOf = (node: Element): string =>
  node.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const marksOf = (node: Element): string[] =>
  Object.values((node as HTMLElement).dataset ?? {}).map((v) => v ?? '');

/** The ids an element's own marks carry, never its text. */
const idsOf = (node: Element): string =>
  marksOf(node)
    .flatMap((value) => value.match(ID) ?? [])
    .join(',');

export function rowOfPress(target: Element): string {
  const button = target.closest('button,a,[role="button"]') ?? target;
  const label = textOf(button);
  const top = button.closest('[role="dialog"],main') ?? document.body;
  const same = (within: Element) =>
    [...within.querySelectorAll('button,a,[role="button"]')].filter(
      (other) => textOf(other) === label,
    ).length;
  const row = button.closest(ROW);
  if (row && top.contains(row))
    return (
      idsOf(row) || idsOf(button) || [...marksOf(button), textOf(row)].join(' ')
    );
  // The largest box that holds this button and no other like it, short of the page's own heading and its rows.
  let at = button;
  for (
    let above = at.parentElement;
    above && above !== top && same(above) === 1;
    above = above.parentElement
  ) {
    if (above.querySelector(`h1,${ROW}`)) break;
    at = above;
  }
  return (same(top) > 1 && (idsOf(at) || idsOf(button))) || textOf(at);
}

let last: { href: string; row: string } | null = null;
if (typeof document !== 'undefined')
  document.addEventListener(
    'click',
    (event) => {
      if (event.target instanceof Element)
        last = { href: window.location.href, row: rowOfPress(event.target) };
    },
    true,
  );

/** Empty where the address itself opened the panel: the record is in it. */
export function openedFor(form: HTMLFormElement): string {
  if (!form.closest('[role="dialog"]')) return '';
  return last && last.href === window.location.href ? last.row : '';
}
