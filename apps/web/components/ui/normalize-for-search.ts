/** Fold the differences a typist does not intend. ⛔ Filtering only — never identity. */
export function normalizeForSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '') // harakat, superscript alef, tatweel
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627') // آ أ إ ٱ -> ا
    .replace(/\u0629/g, '\u0647') // ة -> ه
    .replace(/\u0649/g, '\u064A') // ى -> ي
    .trim();
}

/** «٥٠» typed on an Arabic keyboard is the number 50. ⛔ For what is SENT, never for what is shown. */
export function withWesternDigits(value: string): string {
  return value.replace(/[\u0660-\u0669]/g, (d) =>
    String(d.charCodeAt(0) - 0x0660),
  );
}
