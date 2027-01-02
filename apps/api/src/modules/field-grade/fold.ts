/** What `apps/web/lib/i18n/fold.ts` does to a search, so that one word finds the same thing in both. */
export const foldForSearch = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[آأإٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
