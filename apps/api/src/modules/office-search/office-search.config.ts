/**
 * Owner decision 252 item 2 — the kinds one box finds, and the code each asks for: the one that opens its page,
 * so nothing is found that the reader could not then open. An application opens in its opportunity, which asks for
 * its own code beside this one.
 */
export const SEARCH_KINDS = {
  CUSTOMER: ['customer.360-view.read'],
  POLICY: ['policy.read'],
  CLAIM: ['claim.read'],
  INVOICE: ['client-accounting.read'],
  REQUEST: ['rfq.read'],
  APPLICATION: ['insurance-application.read', 'insurance-application.manage'],
} as const satisfies Record<string, readonly string[]>;
export type SearchKind = keyof typeof SEARCH_KINDS;
export const OFFICE_SEARCH_CODES = Object.values(SEARCH_KINDS).flat();

/** Of each kind: enough to choose from, and never a list to browse. */
export const MAX_PER_KIND = 5;

/** The longest thing anybody types to find a record. */
export const SEARCH_MAX = 120;

/** «٥٠» typed on an Arabic keyboard is 50. */
export const westernDigits = (text: string): string =>
  text.replace(/[\u0660-\u0669]/g, (d) =>
    String.fromCharCode(d.charCodeAt(0) - 0x0660 + 48),
  );

/**
 * Three letters at the least, so the box never lists a name nobody typed; a number of one digit is enough, because
 * a customer is found by the whole of his number.
 */
export const isEnoughToSearch = (term: string): boolean =>
  term.length >= 3 || /^\d+$/.test(term);

/** ⛔ A national number is not searched from here: it opens a file by what identifies a person. */
export const isNationalNumber = (term: string): boolean =>
  /^[29]\d{9}$/.test(term.replace(/[\s-]/g, ''));
