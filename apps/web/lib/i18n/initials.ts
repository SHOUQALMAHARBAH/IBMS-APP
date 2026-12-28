/**
 * Initials for the avatar in the navbar.
 *
 * Deliberately script-agnostic. The obvious implementation — match `[A-Z]`, or
 * uppercase the result — produces an EMPTY avatar for every Arabic name in the
 * system, which is most of them: Arabic is unicameral, so there is no
 * uppercase to find and nothing to uppercase.
 *
 * So this takes the first character of the first and last name tokens as they
 * are written. For "Branch Manager" that is BM; for "أحمد الهاشمي" it is أا —
 * the first letters of the given and family names, which is what a reader of
 * either script expects.
 */

/** Everything the Unicode standard calls a space, not just U+0020: Arabic text
 *  routinely carries no-break and zero-width joiners around names. */
const SPLIT = /[\s ​-‍⁠]+/u;

/**
 * MODULE 12 leftovers (owner decision 235) — «بيان العمري (وهمي)» drew «ب(».
 *
 * A bracketed part is a remark ABOUT the name — «(وهمي)», «(تجريبي)», «[test]» — and a bracket,
 * a quote mark or a dash is not a letter of anybody's name. So the bracketed parts come off
 * first, and each word then gives its first LETTER OR DIGIT, never its first character.
 *
 * ⛔ ONLY WHEN SOMETHING IS LEFT. A name that is nothing but a bracketed remark, or nothing but
 * signs, keeps its old answer rather than becoming an empty circle.
 */
const BRACKETED = /\([^()]*\)|\[[^[\]]*\]|\{[^{}]*\}|«[^«»]*»/gu;
const NOT_A_LETTER = /[^\p{L}\p{N}]+/gu;

function nameWords(fullName: string): string[] {
  return fullName
    .replace(BRACKETED, ' ')
    .split(SPLIT)
    .map((word) => word.replace(NOT_A_LETTER, ''))
    .filter(Boolean);
}

export function initialsFrom(fullName: string): string {
  const words = nameWords(fullName);
  const tokens =
    words.length > 0 ? words : fullName.trim().split(SPLIT).filter(Boolean);
  if (tokens.length === 0) return '';

  // Array.from, not [0], so an astral character (or a name that opens with an
  // emoji-like code point) is not sliced in half into a lone surrogate.
  const first = Array.from(tokens[0])[0] ?? '';
  if (tokens.length === 1) return first;

  const last = Array.from(tokens[tokens.length - 1])[0] ?? '';
  return `${first}${last}`;
}

/**
 * 🔴 THE GENERIC WORDS A COMPANY NAME OPENS AND CLOSES WITH.
 *
 * Found by READING message 75 row 2's capture: `/insurers/[id]` drew its monogram as the first
 * two CHARACTERS of «شركة اليرموك للتأمين» — «شر». ⚠️ Two things wrong with that, and the second
 * is the one that matters:
 *
 *  1. «شر» is a word in its own right, and not a pleasant one to stamp on a company's record.
 *  2. **Every company named «شركة …» gets the same monogram.** A mark whose whole job is to tell
 *     records apart told none of them apart — measured across the seeded directory.
 *
 * ⛔ AND `initialsFrom` WAS NOT WIDENED TO COVER THIS. It is the navbar's, where first-token +
 * last-token is exactly right for a PERSON: «أحمد الهاشمي» → «أا». For a company both ends are
 * usually generic — «شركة … للتأمين» → «شل» — so the distinguishing word is precisely the one
 * that gets skipped. Two different questions, two functions.
 *
 * ⚠️ THE LIST IS SHORT AND ONLY STRIPS WHAT IS UNAMBIGUOUSLY GENERIC. A longer list starts
 * eating real names: an office genuinely called «الوطنية» must keep it.
 */
const GENERIC_ORG_WORDS = new Set([
  'شركة',
  'الشركة',
  'مؤسسة',
  'المؤسسة',
  'مكتب',
  'المكتب',
  'مجموعة',
  'المجموعة',
  'للتأمين',
  'التأمين',
  'company',
  'co',
  'co.',
  'corp',
  'corp.',
  'inc',
  'inc.',
  'ltd',
  'ltd.',
  'llc',
  'plc',
  'the',
  'insurance',
  'group',
]);

/**
 * One or two letters for an ORGANISATION's avatar, taken from the words that distinguish it.
 *
 * ⚠️ IT FALLS BACK TO `initialsFrom` RATHER THAN TO NOTHING. A company called exactly «شركة
 * التأمين» is all generic words, and an empty monogram is a blank circle — worse than a
 * repeated one. ⛔ The fallback is the whole name, so the result is never empty for a non-empty
 * name.
 */
/**
 * 🔴 «ال» IS NOT A DISTINGUISHING LETTER — found by reading the capture AGAIN after the
 * first fix.
 *
 * Stripping the generic words turned «شركة اليرموك للتأمين» into «اليرموك» and the monogram into
 * «ال» — better than «شر» and still shared by «الشرق», «الأهلية», «الوطنية» and most Arabic
 * company names, because the definite article is how they are written. ⟶ The article comes off
 * before the letters are taken, so «اليرموك» gives «ير».
 *
 * ⛔ ONLY WHEN SOMETHING IS LEFT. A word that IS «ال» keeps itself rather than becoming empty.
 */
function stripArticle(word: string): string {
  return word.startsWith('ال') && word.length > 2 ? word.slice(2) : word;
}

export function organisationInitials(name: string): string {
  // The same reading as a person's name: «شركة الأمل (وهمية)» is «الأمل», never «أ(».
  const tokens = nameWords(name);
  const distinguishing = tokens.filter(
    (tok) => !GENERIC_ORG_WORDS.has(tok.toLocaleLowerCase()),
  );
  if (distinguishing.length === 0) return initialsFrom(name);
  if (distinguishing.length === 1) {
    /* ⚠️ TWO LETTERS FROM ONE WORD, because a single letter in a circle is barely a mark. */
    return Array.from(stripArticle(distinguishing[0])).slice(0, 2).join('');
  }
  const first = Array.from(stripArticle(distinguishing[0]))[0] ?? '';
  const second = Array.from(stripArticle(distinguishing[1]))[0] ?? '';
  return `${first}${second}`;
}
