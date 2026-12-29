import { ENUM_LABEL } from '../i18n/enum-labels';
import type { Language, TranslationKey } from '../i18n/translations';

/**
 * OWNER DECISION 242 — A ROLE IS SHOWN BY THE NAME THE OFFICE GAVE IT, NEVER BY ITS MACHINE NAME.
 *
 * The same order `/settings/roles` and `/settings/users` already use, in one place a screen that is
 * not an administrator's can read: the eleven original roles keep their translated word, and a role
 * the office defined is shown by its own stored name in the reader's language.
 *
 * ⛔ AND THERE IS NO THIRD STEP. On the two administration screens the last fallback is the machine
 * name, which is right there: the administrator created it. On a register a compliance officer or
 * an external auditor reads, `CLAIMS_TRIAGE_DESK` is our own identifier
 * (`docs/frontend-ux-directive.md` keeps implementation detail to the system administrator's own
 * tools). So this answers `null` where no name is held, and the caller says so in a sentence.
 */
export interface NamedRole {
  /** The role's machine name, as stored. */
  name: string;
  nameAr?: string | null;
  nameEn?: string | null;
}

type LegacyRoleName = keyof typeof ENUM_LABEL.RoleName;

export function roleDisplayName(
  role: NamedRole,
  t: (key: TranslationKey) => string,
  language: Language,
): string | null {
  const key = Object.prototype.hasOwnProperty.call(
    ENUM_LABEL.RoleName,
    role.name,
  )
    ? ENUM_LABEL.RoleName[role.name as LegacyRoleName]
    : null;
  if (key) return t(key);
  const own = (language === 'AR' ? role.nameAr : role.nameEn)?.trim();
  if (own) return own;
  // The office wrote one of the two names and not the other: its own word in the other language
  // is still its own word.
  const other = (language === 'AR' ? role.nameEn : role.nameAr)?.trim();
  return other || null;
}
