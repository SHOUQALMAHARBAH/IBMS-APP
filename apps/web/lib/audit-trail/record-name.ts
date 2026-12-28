import { ltrIsolate } from '../i18n/bidi';
import { formatDate } from '../i18n/format';
import type { Language, TranslationKey } from '../i18n/translations';

/** What the api knows a record by: its own number or name, else its day. */
export interface RecordName {
  reference: string | null;
  at: string | null;
}

/** «المطالبات: JI-77», «تقييم الاحتياجات بتاريخ 2/4/2026»: never an id (module 7 item 17). */
export function recordNameText(
  type: string,
  name: RecordName | undefined,
  t: (key: TranslationKey, values?: Record<string, string>) => string,
  language: Language,
): string {
  if (name?.reference) {
    const latin = /^[\x20-\x7e]+$/.test(name.reference);
    return t('m7RecordNamed', {
      type,
      ref: latin ? ltrIsolate(name.reference) : name.reference,
    });
  }
  return name?.at
    ? t('m7RecordOfDate', { type, ref: formatDate(name.at, language) })
    : t('m7RecordGone', { type });
}
