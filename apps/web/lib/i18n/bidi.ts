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
