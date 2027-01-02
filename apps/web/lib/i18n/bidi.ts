/**
 * The STRING form of `components/ui/Ltr`: for a slot that takes text and not an element — a
 * table cell handed a string, an option label, a title.
 *
 * U+2066 (LEFT-TO-RIGHT ISOLATE) … U+2069 (POP DIRECTIONAL ISOLATE) do in a string what
 * `<bdi dir="ltr">` does in markup: the value keeps its own order and the Arabic around it is
 * not re-ordered by it. An empty value is returned as it came, so a caller's `??` still works.
 */
const LRI = '\u2066';
const PDI = '\u2069';

export function ltrIsolate(value: string): string {
  if (value.length === 0) return value;
  if (value.startsWith(LRI) && value.endsWith(PDI)) return value;
  return `${LRI}${value}${PDI}`;
}

/** A text a person typed, in either language, inside a sentence: its own first letter decides its order.
 * `ltrIsolate` would turn the words of an Arabic one round. */
export function textIsolate(value: string): string {
  return value.length === 0 ? value : `\u2068${value}${PDI}`;
}

/** An answer as it stands on a paper: a telephone or a number shown by its last digits keeps its own order,
 * and every other text is left as it is. */
export function numberIsolate(value: string): string {
  return /^(?=.*\d)(?=.*[+* ])[\d+* ()./-]+$/.test(value) ? ltrIsolate(value) : value;
}

/** The same, for a value that may be absent. */
export function ltrIsolateOrNull(value: string | null | undefined): string | null {
  return value === null || value === undefined ? null : ltrIsolate(value);
}

/** Every year-first date inside a sentence, so an Arabic line does not re-order its three parts. One
 * already isolated is left as it is, and so are digits inside a longer reference (`b80a3738-83ca-…`):
 * a mark put there would be copied with the reference and break it. */
export function isolateDates(text: string): string {
  return text.replace(/(?<![\dA-Za-z\u2066-])\d{4}-\d{2}(?:-\d{2})?(?![\dA-Za-z-])/g, ltrIsolate);
}
