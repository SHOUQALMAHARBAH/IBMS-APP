import { isNeverKept } from './never-kept';
import type { DraftValue } from './draft-store';

/** A control that is not a native box (a list, a person picker) says here how it is read and written. */
export interface DraftControl {
  read: () => unknown;
  /** False when the value cannot be given back yet, so it is asked again. */
  write: (value: unknown) => boolean;
}
const controls = new WeakMap<HTMLElement, DraftControl>();

export function registerDraftControl(
  element: HTMLElement,
  control: DraftControl,
): () => void {
  controls.set(element, control);
  return () => controls.delete(element);
}

type NativeBox = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const isNative = (node: unknown): node is NativeBox =>
  node instanceof HTMLInputElement ||
  node instanceof HTMLTextAreaElement ||
  node instanceof HTMLSelectElement;

/** The box an edit was made in, as the reader sees boxes. */
export function boxOfEdit(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof HTMLElement)) return null;
  for (let at: HTMLElement | null = target; at; at = at.parentElement) {
    if (controls.has(at)) return at;
    if (at instanceof HTMLFormElement) break;
  }
  if (target.dataset.datePickerFor !== undefined)
    return (
      target.parentElement?.querySelector<HTMLElement>(
        'input[data-date-order]',
      ) ?? null
    );
  return isNative(target) ? target : null;
}

export function boxKey(box: HTMLElement): string {
  const native = isNative(box)
    ? box
    : box.querySelector<HTMLInputElement>('input[name]');
  const name = native?.name || box.dataset.draftBox;
  const label = isNative(box)
    ? (box.labels?.[0]?.textContent ?? box.getAttribute('aria-label'))
    : box.getAttribute('aria-label');
  const key = name || label?.replace(/\s+/g, ' ').trim() || '';
  // Several ticks share one name, each with its own value.
  return box instanceof HTMLInputElement &&
    key !== '' &&
    (box.type === 'checkbox' || box.type === 'radio')
    ? `${key}=${box.value}`
    : key;
}

export function boxIsNeverKept(box: HTMLElement): boolean {
  const input = isNative(box)
    ? box
    : box.querySelector<HTMLInputElement>('input[name]');
  return isNeverKept({
    name: boxKey(box),
    type: input instanceof HTMLInputElement ? input.type : undefined,
    autoComplete: input?.autocomplete,
    marked: box.closest('[data-never-kept]') !== null,
  });
}

export function readBox(box: HTMLElement): unknown {
  const control = controls.get(box);
  if (control) return control.read();
  if (box instanceof HTMLInputElement && /checkbox|radio/.test(box.type))
    return box.checked;
  return isNative(box) ? box.value : undefined;
}

/** Writes as a hand would, so the screen's own state follows. False when the box cannot take it yet. */
export function writeBox(box: HTMLElement, value: unknown): boolean {
  const control = controls.get(box);
  if (control) return control.write(value);
  if (!isNative(box) || box.disabled) return false;
  if (box instanceof HTMLInputElement && /checkbox|radio/.test(box.type)) {
    if (box.checked !== value) box.click();
    return true;
  }
  if (typeof value !== 'string') return true;
  const proto =
    box instanceof HTMLInputElement
      ? HTMLInputElement.prototype
      : box instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLSelectElement.prototype;
  if (
    box instanceof HTMLSelectElement &&
    !Array.from(box.options).some((o) => o.value === value)
  )
    return false;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(box, value);
  box.dispatchEvent(new Event('input', { bubbles: true }));
  box.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

export function boxesOf(form: HTMLFormElement): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (const node of form.querySelectorAll<HTMLElement>('*')) {
    if (controls.has(node)) found.push(node);
    else if (isNative(node) && boxOfEdit(node) === node) found.push(node);
  }
  return found;
}

/** Gives back what it can, and answers what is still waiting for its box to appear. */
export function giveBack(
  form: HTMLFormElement,
  values: readonly DraftValue[],
): DraftValue[] {
  const waiting: DraftValue[] = [];
  for (const entry of values) {
    const box = boxesOf(form).find((b) => boxKey(b) === entry.box);
    if (!box || !writeBox(box, entry.value)) waiting.push(entry);
  }
  return waiting;
}
