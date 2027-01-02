/**
 * WHAT IS NEVER KEPT OF UNSAVED TYPING (owner decision 253, ط١٥): a password, a code, and a box that holds a
 * top-secret value. He types those again; the sentence above the form says so.
 */
const NEVER_KEPT_NAMES =
  /password|otp|totp|secret|^code$|digits|national-?id|nationalNumber|identity|passport|iban|account(Last4|Number)|socialSecurity|disab|medical|health|screening|suspicio|^pep/i;

/** Screens whose every box is top secret, that are about the account itself, or that nobody is signed in on. */
const NEVER_KEPT_SCREENS =
  /^\/(login|signup|forgot-password|reset-password|change-password|customer-page|suspicion-reports|settings\/security|settings\/email|watchlist|screening)/;

export function screenIsNeverKept(path: string): boolean {
  return NEVER_KEPT_SCREENS.test(path);
}

export function isNeverKept(control: {
  name: string;
  type?: string;
  autoComplete?: string;
  marked?: boolean;
}): boolean {
  return (
    control.marked === true ||
    control.type === 'password' ||
    control.type === 'file' ||
    /password|one-time-code/.test(control.autoComplete ?? '') ||
    NEVER_KEPT_NAMES.test(control.name)
  );
}
