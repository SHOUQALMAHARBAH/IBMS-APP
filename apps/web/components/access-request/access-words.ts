import { permissionDisplayName } from '../../lib/admin/permission-names';
import { roleDisplayName } from '../../lib/admin/role-display-name';
import type {
  RequestState,
  RoleName,
} from '../../lib/access-request/access-request-api';
import type { Language, TranslationKey } from '../../lib/i18n/translations';

export const REQUEST_STATE_WORD: Record<RequestState, TranslationKey> = {
  WAITING: 'c1rStateWaiting',
  GRANTED: 'c1rStateGranted',
  REFUSED: 'c1rStateRefused',
};

export const REASON_MIN = 10;

const comma = (language: Language) => (language === 'AR' ? '، ' : ', ');

export const roleWords = (
  roles: readonly RoleName[],
  t: (key: TranslationKey) => string,
  language: Language,
) =>
  roles
    .map((role) => roleDisplayName(role, t, language))
    .filter(Boolean)
    .join(comma(language));
export const permissionWords = (codes: readonly string[], language: Language) =>
  codes
    .map((code) => permissionDisplayName(code, language))
    .join(comma(language));
/** A person of a list, with what he does, so that two of one name are told apart. */
export const personWord = (
  name: string,
  more: readonly (string | null)[],
  language: Language,
) => [name, ...more].filter(Boolean).join(comma(language));
