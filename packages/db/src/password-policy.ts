/**
 * Part 10.1 password policy — length + character-class complexity.
 *
 * Lives in `@ibms/db` rather than in `apps/api` because it has TWO consumers
 * that cannot import from each other: the runtime auth path
 * (`apps/api/src/modules/auth/services/password.service.ts`, which re-exports
 * this so its own callers and tests are unaffected) and the database seed
 * (`packages/db/prisma/seed.ts`, which validates `BOOTSTRAP_ADMIN_PASSWORD`
 * before hashing it). Duplicating it would let a seeded credential drift
 * below the policy the login path enforces.
 */
export const PASSWORD_MIN_LENGTH = 12;

/**
 * bcrypt hashes at most 72 BYTES and silently discards the rest, so anything
 * past that is decorative: two passwords sharing a 72-byte prefix are the same
 * password as far as authentication is concerned. Rejecting is honest;
 * accepting a 200-character password and quietly using 72 bytes of it is not.
 *
 * BYTES, not characters, and that distinction is load-bearing in a bilingual
 * app: Arabic code points are 2-3 bytes in UTF-8, so a 40-character Arabic
 * passphrase already exceeds the limit while a 40-character ASCII one does
 * not. A character-count cap would silently truncate exactly the users this
 * system is built for.
 */
export const PASSWORD_MAX_BYTES = 72;

export function passwordByteLength(password: string): number {
  // Buffer is not available in every consumer (browser bundles), TextEncoder
  // is. Both are UTF-8.
  return new TextEncoder().encode(password).length;
}

/**
 * The rule ids, so a consumer that cannot use the English strings below can
 * still say WHICH rule failed.
 *
 * `validatePasswordPolicy` returns prose, which is right for the API (it goes
 * straight into the 422 body) and wrong for the web, which renders in Arabic
 * or English depending on the signed-in user. The web therefore evaluates
 * these same predicates and looks the wording up in its own dictionary —
 * one set of RULES, two sets of words, and no second copy of the logic.
 */
/**
 * 🔴 OWNER DECISION 146 RULING 3 — `lowercase` AND `uppercase` ARE ONE RULE NOW, AND IT ACCEPTS AN
 * ARABIC LETTER.
 *
 * Her ruling: «حرف كبير وحرف صغير، أو حرف عربي واحد على الأقل» — and it CORRECTS her own earlier
 * decision of 4 November («أي حرف كبير أو صغير بأي أبجدية»), because that wording did not let a
 * purely Arabic password through: **an Arabic letter has no case at all**, so a rule asking for
 * «an upper or lower case letter in any alphabet» is unsatisfiable in Arabic.
 *
 * ⟶ ONE rule rather than two, because the two halves are now alternatives rather than both
 *   required: a Latin password still needs BOTH cases, and an Arabic one needs a single letter.
 *   Two separate rules cannot express an either/or — each would fail on its own for a password the
 *   other accepts, and the reader would be shown a requirement they had already met.
 *
 * ⛔ `lowercase` AND `uppercase` ARE REMOVED FROM THIS UNION, which is a breaking type change made
 * deliberately: every consumer that rendered one of those two ids has to decide what it now says,
 * and `tsc` names each one. Leaving them as dead members would let a screen keep showing «Password
 * must include an uppercase letter» to somebody typing Arabic.
 */
export type PasswordRuleId =
  | "minLength"
  | "maxBytes"
  | "letterCase"
  | "digit"
  | "symbol";

export interface PasswordRule {
  id: PasswordRuleId;
  /** True when the password satisfies this rule. */
  satisfiedBy(password: string): boolean;
  /** The API-facing wording. Consumers that render to a person in their own
   *  language should use `id` and translate it instead. */
  message(password: string): string;
}

export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: "minLength",
    satisfiedBy: (p) => p.length >= PASSWORD_MIN_LENGTH,
    message: () =>
      `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
  },
  {
    id: "maxBytes",
    satisfiedBy: (p) => passwordByteLength(p) <= PASSWORD_MAX_BYTES,
    message: (p) =>
      `Password must be at most ${PASSWORD_MAX_BYTES} bytes (it is ${passwordByteLength(p)}); bcrypt ignores anything beyond that, so the extra characters would not protect the account`,
  },
  {
    /*
     * 🔴 OWNER DECISION 146 RULING 3 — «حرف كبير وحرف صغير، أو حرف عربي واحد على الأقل».
     *
     * ⚠️ THE ARABIC RANGE IS THE ARABIC *LETTER* BLOCK AND NOT THE WHOLE SCRIPT BLOCK.
     * U+0621–U+064A is alef through yeh; it deliberately excludes U+064B–U+065F (the diacritics)
     * and U+0660–U+0669 (the Arabic-Indic DIGITS). A password of three fatHas would otherwise
     * satisfy «an Arabic letter», and a password of Arabic-Indic digits would satisfy BOTH this
     * rule and `digit` with no letter in it at all.
     *
     * ⚠️ AND U+0671–U+06D3 IS INCLUDED for the extended letters (alef wasla, the Persian/Urdu
     * letters a Jordanian keyboard can still produce), on the same reasoning: they are letters.
     */
    id: "letterCase",
    satisfiedBy: (p) =>
      (/[a-z]/.test(p) && /[A-Z]/.test(p)) ||
      /[ء-يٱ-ۓ]/.test(p),
    message: () =>
      "Password must include both an uppercase and a lowercase letter, or at least one Arabic letter",
  },
  {
    id: "digit",
    satisfiedBy: (p) => /[0-9]/.test(p),
    message: () => "Password must include a digit",
  },
  {
    id: "symbol",
    satisfiedBy: (p) => /[^A-Za-z0-9]/.test(p),
    message: () => "Password must include a symbol",
  },
];

/** The ids of every rule this password currently fails, in declaration order. */
export function failedPasswordRules(password: string): PasswordRuleId[] {
  return PASSWORD_RULES.filter((rule) => !rule.satisfiedBy(password)).map(
    (rule) => rule.id,
  );
}

export function validatePasswordPolicy(password: string): string[] {
  return PASSWORD_RULES.filter((rule) => !rule.satisfiedBy(password)).map(
    (rule) => rule.message(password),
  );
}
