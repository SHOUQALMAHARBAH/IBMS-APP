/**
 * OWNER DECISION 241/5 — where an uploaded paper came from, so that the bell can open the same form.
 *
 * ⛔ NOTHING PERSONAL IS KEPT IN THE ADDRESS. It is stored for as long as the paper stays unsaved and
 * it is written into a notice, so it holds what the app's own code builds and nothing a person typed:
 * the path of a screen, and query values that are either an id or one fixed lowercase word (the name
 * of a tab or of a panel). A digit cannot open a value, so a national number or a telephone is refused;
 * an Arabic name, an address with «@» and anything with a space are refused by the same shape.
 */
const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const WORD = '[a-z][a-z0-9-]{0,39}';
const PART = `(?:${ID}|${WORD})`;
const KEY = '[A-Za-z][A-Za-z0-9]{0,39}';

export const FORM_PATH_MAX_LENGTH = 400;
export const FORM_PATH_PATTERN = new RegExp(
  `^(?:/${PART})+(?:\\?${KEY}=${PART}(?:&${KEY}=${PART})*)?$`,
);

/** The `name` of the box the paper was chosen in. */
export const BOX_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]{0,79}$/;

/** The key the bell adds to a form's address, once for each paper waiting in it. */
export const UNSAVED_PAPER_QUERY_KEY = 'unsavedPaper';

/**
 * A form that is still open does not ring. A paper counts as left behind once it has waited this long;
 * an api constant and not an office's duration, because it is about the bell and deletes nothing.
 */
export const UNSAVED_PAPER_RINGS_AFTER_MINUTES = 30;

/** The form's address with the papers that wait in it. */
export function formAddressWithPapers(
  formPath: string,
  unsavedPaperIds: readonly string[],
): string {
  const papers = unsavedPaperIds
    .map((id) => `${UNSAVED_PAPER_QUERY_KEY}=${encodeURIComponent(id)}`)
    .join('&');
  return `${formPath}${formPath.includes('?') ? '&' : '?'}${papers}`;
}
