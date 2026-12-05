import type { Language } from '../i18n/translations';
import { translate } from '../i18n/translations';
import { formatNumber } from '../i18n/format';

/**
 * 🔴 OWNER DECISION 173 ROW 21 — «في هذه الفترة: {العدد} إقراراً على {العدد} إجراء.»
 *
 * ## WHY THIS IS NOT A `translate(key, params)` CALL
 *
 * Her sentence carries the SAME placeholder twice, and `translate` is
 * `Object.entries(params).reduce((acc, [name, value]) => acc.replaceAll(...))`. One token name
 * means one value, so both slots would print the same number — a report line reading «٤ إقراراً
 * على ٤ إجراء» whatever the second figure actually is. That is not a rendering nit: the whole
 * information in her sentence is that the two numbers can differ.
 *
 * ## AND THE TOKEN WAS NOT RENAMED, WHICH WAS THE OBVIOUS FIX
 *
 * `{العدد ١}` / `{العدد ٢}` would make the sentence work through `translate` in one line. ⛔ It
 * would also EDIT RATIFIED TEXT — decision 180 ruling 3 puts anything ratified outside what the
 * engineer may write, and a placeholder inside her sentence is part of the sentence. The same
 * reasoning decision 172 records about her Arabic placeholder names surviving into the English
 * halves.
 *
 * ⟶ So the dictionary holds her sentence byte-for-byte and this function fills the occurrences
 *   POSITIONALLY: the first is the declarations, the second the acts, in the order her sentence
 *   names them («{العدد} إقراراً على {العدد} إجراء» — declarations, then acts).
 *
 * ## IT REFUSES RATHER THAN GUESSING
 *
 * If the sentence does not hold exactly two occurrences, this throws. The alternative is to fill
 * what it finds and return a line with a literal `{العدد}` in it, or with one figure silently
 * dropped — and a compliance report that prints one number where it promised two is worse than a
 * screen that fails. It is also the only way the ratification test below can be non-vacuous.
 */
export function declaredActReportLine(
  language: Language,
  declarations: number,
  acts: number,
): string {
  const sentence = translate(language, 'declaredActsReportLine');
  const token = '{العدد}';

  const first = sentence.indexOf(token);
  const second = sentence.indexOf(token, first + token.length);
  if (first === -1 || second === -1) {
    throw new Error(
      `declaredActsReportLine must contain «${token}» exactly twice — owner decision 173 row 21 is ` +
        '«في هذه الفترة: {العدد} إقراراً على {العدد} إجراء.», whose whole point is that the two ' +
        `figures differ. Found ${first === -1 ? 0 : second === -1 ? 1 : 2} in [${sentence}].`,
    );
  }
  // And a THIRD occurrence means the sentence changed shape and this function no longer knows
  // which slot is which. Refusing is the only honest answer.
  if (sentence.indexOf(token, second + token.length) !== -1) {
    throw new Error(
      `declaredActsReportLine contains «${token}» more than twice, so positional filling cannot ` +
        `say which figure belongs where: [${sentence}].`,
    );
  }

  return (
    sentence.slice(0, first) +
    formatNumber(declarations, language) +
    sentence.slice(first + token.length, second) +
    formatNumber(acts, language) +
    sentence.slice(second + token.length)
  );
}
