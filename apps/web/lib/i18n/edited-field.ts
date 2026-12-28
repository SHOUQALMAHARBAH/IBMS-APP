/**
 * WHICH REFUSED FIELD DID THIS EDIT TOUCH — walk 3, part 2, row 5.
 *
 * A red sentence describes the value that was refused, so it leaves when that value changes. The
 * edit is matched to the field by the control's `name`, and where the name is not the field's, by
 * the sentence the control points at (`aria-describedby`), which every refused control has.
 */

/** Dispatched by a control that is not a native box — a drop-down announces its own choice. */
export const FIELD_EDITED = 'ibms:field-edited';

export function announceEdited(control: HTMLElement | null): void {
  control?.dispatchEvent(new CustomEvent(FIELD_EDITED, { bubbles: true }));
}

function boxOf(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof HTMLElement)) return null;
  // The browser's calendar sits beside the date box a reader sees, and has no name of its own.
  if (target.dataset.datePickerFor !== undefined)
    return target.parentElement?.querySelector<HTMLElement>('input[data-date-order]') ?? null;
  return target.closest<HTMLElement>('[aria-invalid="true"]') ?? target;
}

/** The refused fields this edit answers; empty when it touched none of them. */
export function editedFields(
  target: EventTarget | null,
  sentences: Readonly<Record<string, string>>,
): string[] {
  const box = boxOf(target);
  if (!box) return [];
  const name = box.getAttribute('name');
  if (name !== null && name in sentences) return [name];
  const said = (box.getAttribute('aria-describedby') ?? '')
    .split(/\s+/)
    .map((id) => (id ? (document.getElementById(id)?.textContent ?? '') : ''));
  return Object.keys(sentences).filter((field) =>
    said.some((text) => text.includes(sentences[field])),
  );
}

export function withoutFields(
  sentences: Readonly<Record<string, string>>,
  fields: readonly string[],
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(sentences).filter(([field]) => !fields.includes(field)),
  );
}

const EDITS = ['input', 'change', FIELD_EDITED];

/**
 * Calls back for every edit under `root` that answers one of `sentences`.
 *
 * ⚠️ HEARD ON THE DOCUMENT, WHERE REACT HEARS IT, AND AFTER REACT. A listener on the form itself runs
 * first, its re-render puts the old value back in the box, and React then sees no change: the first
 * thing typed into a refused box was lost.
 */
export function onEditedField(
  root: Document | HTMLElement,
  sentences: Readonly<Record<string, string>>,
  forget: (fields: string[]) => void,
): () => void {
  const heard = (event: Event) => {
    if (!(event.target instanceof Node) || !root.contains(event.target)) return;
    const fields = editedFields(event.target, sentences);
    if (fields.length > 0) forget(fields);
  };
  for (const edit of EDITS) document.addEventListener(edit, heard);
  return () => {
    for (const edit of EDITS) document.removeEventListener(edit, heard);
  };
}
