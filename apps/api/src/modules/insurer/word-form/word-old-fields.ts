import { elementsOf, firstChild, type XmlElement } from './word-xml';

/**
 * THE BOXES OF WORD'S OLDER FORMS: «begin … instruction … separate … result … end», spread over the runs
 * of one line. The box is where it begins; what follows, up to its end, is what stands in it now.
 */
export interface OldField {
  kind: 'text' | 'tick' | 'list';
  mark: XmlElement;
  data: XmlElement;
  run: XmlElement;
  /** From the beginning to the end. Empty when it ends on another line. */
  parts: { run: XmlElement; element: XmlElement }[];
}

/** What a line is read through, by whoever reads it and whoever writes on it. */
export const INLINE_HOLDERS: ReadonlySet<string> = new Set([
  'w:hyperlink',
  'w:smartTag',
  'w:ins',
  'w:fldSimple',
]);

function kindOf(data: XmlElement): OldField['kind'] | null {
  if (firstChild(data, 'w:checkBox')) return 'tick';
  if (firstChild(data, 'w:textInput')) return 'text';
  return firstChild(data, 'w:ddList') ? 'list' : null;
}

export function oldFieldsOf(line: XmlElement): OldField[] {
  const found: OldField[] = [];
  let open: OldField | null = null;
  let depth = 0;
  const inRun = (run: XmlElement): void => {
    for (const element of elementsOf(run)) {
      if (element.name === 'w:rPr') continue;
      const mark =
        element.name === 'w:fldChar'
          ? element.attributes['w:fldCharType']
          : undefined;
      const data = mark === 'begin' ? firstChild(element, 'w:ffData') : null;
      const kind = data ? kindOf(data) : null;
      if (open === null && data && kind) {
        open = { kind, mark: element, data, run, parts: [] };
        found.push(open);
      }
      if (open === null) continue;
      open.parts.push({ run, element });
      if (mark === 'begin') depth += 1;
      if (mark === 'end') depth -= 1;
      if (depth === 0) open = null;
    }
  };
  const walk = (parent: XmlElement): void => {
    for (const child of elementsOf(parent)) {
      if (child.name === 'w:r') inRun(child);
      else if (
        INLINE_HOLDERS.has(child.name) ||
        child.name === 'w:sdt' ||
        child.name === 'w:sdtContent'
      )
        walk(child);
    }
  };
  walk(line);
  if (open !== null) (open as OldField).parts = [];
  return found;
}

/** What stands inside the boxes now: an answer or a hint, never the name of the next one. */
export const insideOldFields = (
  fields: readonly OldField[],
): ReadonlySet<XmlElement> =>
  new Set(
    fields.flatMap((f) =>
      f.parts.map((p) => p.element).filter((e) => e !== f.mark),
    ),
  );

const isOn = (element: XmlElement | undefined): boolean =>
  element !== undefined &&
  !['0', 'false', 'off'].includes(element.attributes['w:val'] ?? '1');

/** A box of an older form as it prints; null for the two others, whose words stand in the line. */
export function oldTick(mark: XmlElement): '☒' | '☐' | null {
  const data = firstChild(mark, 'w:ffData');
  const box = data ? firstChild(data, 'w:checkBox') : undefined;
  if (!box) return null;
  return isOn(firstChild(box, 'w:checked') ?? firstChild(box, 'w:default'))
    ? '☒'
    : '☐';
}

export function writeInOldField(field: OldField, value: string): void {
  if (field.kind === 'tick') {
    const box = firstChild(field.data, 'w:checkBox') as XmlElement;
    box.children = [
      ...box.children.filter(
        (c) => typeof c === 'string' || c.name !== 'w:checked',
      ),
      { name: 'w:checked', attributes: { 'w:val': '1' }, children: [] },
    ];
    return;
  }
  field.run.children.splice(field.run.children.indexOf(field.mark), 0, {
    name: 'w:t',
    attributes: { 'xml:space': 'preserve' },
    children: [value],
  });
  removeOldField(field);
}

export function removeOldField(field: OldField): void {
  const gone = new Set<XmlElement | string>(field.parts.map((p) => p.element));
  for (const run of new Set(field.parts.map((p) => p.run)))
    run.children = run.children.filter((c) => !gone.has(c));
}
