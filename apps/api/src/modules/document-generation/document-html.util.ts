/** Part F item #7 — shared across every document type's HTML template.
 * Promoted here when the SECOND document type (quotation comparison)
 * landed — `complaint-acknowledgement.template.ts` (the first) used to
 * carry its own private copies of all of this; a `@code-reviewer` MINOR
 * finding on that first pass flagged exactly this as worth doing before a
 * second template forked its own slightly-different copy. */

export type DocumentLanguage = 'AR' | 'EN' | 'DUAL';

/** Load-bearing, not defensive-by-habit: every document type merges real
 * customer-supplied free text (a complaint's issue, a quotation's
 * exclusions/conditions, ...) into HTML rendered inside a REAL headless
 * browser (`PdfRendererService`) — the first time this codebase renders
 * user-influenced content inside an actual browser engine. An unescaped
 * `<script>`/`<iframe>` would not just be a cosmetic HTML-injection bug,
 * it would EXECUTE inside that page context. Every interpolated value in
 * every document template must go through this first. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** `'ar'` (bare, not `'ar-JO'`) + `'en-GB'` — the SAME locale-tag pair
 * `apps/web/lib/i18n/format.ts` uses (Part F item #5), empirically
 * verified there against Node's own ICU: a region-qualified Arabic tag
 * silently switches to Eastern Arabic-Indic numerals, an unwanted
 * surprise nothing in this app has ever asked for. This is the api-side
 * equivalent for server-rendered documents — `formatMoney`/`formatDate`
 * themselves live in `apps/web` and are not importable from `apps/api`
 * (no shared utility package spans the two apps' runtime code, only
 * `packages/db`), so this is a deliberate, minimal re-implementation. */
/** An empty place on a paper says so in words: a lone dash tells the customer nothing. */
export function notRecorded(lang: 'en' | 'ar'): string {
  return lang === 'ar' ? 'غير مسجّل' : 'Not recorded';
}

/** A list with nothing in it. */
export function noneInList(lang: 'en' | 'ar'): string {
  return lang === 'ar' ? 'لا يوجد' : 'None';
}

/**
 * `'ar-JO-u-nu-latn'` — THE LEVANTINE MONTH NAMES, WITH THIS APP'S WESTERN DIGITS.
 *
 * 🔴 ADDED 2026-11-19, decision 153 §U2: the certificate printed «18 نوفمبر 2026» while every
 * screen beside it says «تشرين الثاني». Both are Arabic for November and only one of them is
 * the word used in Jordan, so a customer reading the paper and the screen was reading two
 * calendars.
 *
 * `apps/web/lib/i18n/format.ts` already measured this and already owns the answer — its
 * `AR_MONTH_LOCALE`, used by `formatPeriodLabel`. Re-measured here before copying it:
 *
 *   `ar`                 2026-11-18 -> «18 نوفمبر 2026»          (Gregorian-Arabic, wrong dialect)
 *   `ar-JO`              2026-11-18 -> «١٨ تشرين الثاني ٢٠٢٦»    (right word, EASTERN digits)
 *   `ar-JO-u-nu-latn`    2026-11-18 -> «18 تشرين الثاني 2026»    (right word, Western digits)
 *
 * ⛔ The bare `'ar'` tag is NOT restored and ⛔ the region tag is NOT used without the extension:
 * decision 146 ruling 1 is «كل رقم مكتوب في نصوص النظام غربي», so a tag that switches every
 * numeral to Eastern Arabic-Indic prints digits the owner has ruled against. The `-u-nu-latn`
 * extension is what keeps the year in the same digits as the policy number beside it.
 *
 * ⟶ It is used for ONE job — spelling a month — and it changes every document this product
 *   generates, deliberately: there is one formatter here precisely so six templates cannot
 *   disagree about what month it is. A certificate-only date function would be a second home for
 *   one question, which is the drift `insurer-identity.ts` records the cost of.
 */
const AR_MONTH_LOCALE = 'ar-JO-u-nu-latn';

export function formatDocumentDate(d: Date, lang: 'en' | 'ar'): string {
  const locale = lang === 'ar' ? AR_MONTH_LOCALE : 'en-GB';
  return d.toLocaleDateString(locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/**
 * A NAME THAT EXISTS IN BOTH SCRIPTS, PRINTED IN THE READER'S — the api-side mirror of
 * `apps/web/lib/i18n/names.ts`, for documents.
 *
 * 🔴 Decision 153 §U2: the certificate printed `Al-Manara Insurance (demo)` and `Group Life`
 * beside an Arabic insured name, while the screen the walk came from showed «شركة المنارة
 * للتأمين» and «تأمين الحياة الجماعي». The Arabic was already on the record and the document was
 * not reading it.
 *
 * The web's `insurerDisplayName` / `lineDisplayName` / `referenceDisplayName` are four copies of
 * ONE rule, and that rule is all this is. They are not importable from here — no shared utility
 * package spans the two apps' runtime code, only `packages/db` — which is the same reason
 * `formatDocumentDate` and `formatDocumentMoney` above exist as api-side equivalents.
 *
 * ⛔ NO ARABIC IS WRITTEN HERE AND NONE CAN BE. Every string this returns came out of the
 * database; an insurer with no Arabic name renders its Latin one, because inventing an Arabic
 * name for a real company is what decision 125 forbids.
 *
 * ⚠️ THE FALLBACK IS ONE-WAY, exactly as the web's is. Arabic missing -> the Latin name. English
 * requested -> the Latin name, NEVER the Arabic one: a reader who chose English and is handed
 * Arabic has been handed a string they may not be able to read, while a reader who chose Arabic
 * and is handed a Latin company name has been handed the name on that company's own licence.
 *
 * ⚠️ AND `arabic` IS CHECKED FOR CONTENT, NOT PRESENCE. A whitespace-only value renders as
 * nothing at all, which is the silent blank-cell shape this repository keeps meeting — decision
 * 148's own defect, where a missing label printed an empty category cell on four screens.
 */
export function preferLanguage(
  latin: string,
  arabic: string | null | undefined,
  lang: 'en' | 'ar',
): string {
  if (lang === 'ar') {
    const ar = arabic?.trim();
    if (ar) return ar;
  }
  return latin;
}

/**
 * MODULE 17 item 8 — a telephone or an address of e-mail keeps its own direction inside an Arabic line.
 * Without it «+962 6 555 0100» is printed with its groups turned round, and nobody can dial it.
 */
export const ltrIsolate = (value: string): string => `\u2066${value}\u2069`;

/** Mirrors `apps/web/lib/i18n/format.ts#formatMoney()`'s exact contract
 * (null → em dash, a non-finite value passed through raw with the
 * currency prefix, `'ar'`/`'en-GB'` locale tags) — the api-side
 * equivalent for server-rendered documents. Accepts anything
 * `Decimal`-shaped (a real `Prisma.Decimal` instance server-side never
 * round-trips through JSON here, unlike the web client) via a minimal
 * structural type rather than importing `@ibms/db`'s `Prisma` namespace
 * into this shared, document-type-agnostic file.
 *
 * Every real caller so far (`Quotation.premium`/`deductible`/
 * `liabilityLimit`) is regex-validated (`MONEY_STRING`,
 * `apps/api/src/common/dto.util.ts`) before ever becoming a
 * `Prisma.Decimal`, so `.toString()` can only ever produce digits/a
 * decimal point today — the non-finite branch below is currently
 * unreachable with HTML-shaped content. Escaped anyway: this is now
 * SHARED infrastructure, and `money-decimal-jod.md` itself flags
 * insurer-statement/webhook/upload-sourced amounts as a future case that
 * may arrive as strings with no such upstream guarantee. */
export function formatDocumentMoney(
  value: { toString(): string } | null,
  lang: 'en' | 'ar',
  currency = 'JOD',
): string {
  if (value === null) return notRecorded(lang);
  const raw = value.toString();
  const n = Number(raw);
  const locale = lang === 'ar' ? 'ar' : 'en-GB';
  const amount = Number.isFinite(n)
    ? n.toLocaleString(locale, {
        minimumFractionDigits: 3,
        maximumFractionDigits: 3,
      })
    : escapeHtml(raw);
  // MODULE 17 item 8 — an Arabic paper says its currency in Arabic, after the figure.
  const word = lang === 'ar' ? CURRENCY_AR[currency] : undefined;
  return word ? `${amount} ${word}` : `${escapeHtml(currency)} ${amount}`;
}

/** The names of the shared list of currencies (`reference-tables.ts`). One that is not here keeps its
 * code, which is what the paper always printed. */
const CURRENCY_AR: Record<string, string> = {
  JOD: 'دينار',
  USD: 'دولار أمريكي',
  EUR: 'يورو',
};

/** Promoted out of `quotation-comparison.template.ts` (the second
 * document type) once the THIRD (recommendation report) needed the exact
 * same "N months" bilingual rendering — the same "promote before a third
 * template forks its own copy" discipline this file's own header already
 * established for the first→second promotion. */
export function formatDocumentBiPeriod(
  months: number | null,
  lang: 'en' | 'ar',
): string {
  if (months === null) return notRecorded(lang);
  return lang === 'ar' ? `${months} شهر` : `${months} mo`;
}

/** Promoted alongside `formatDocumentBiPeriod` above, for the same
 * reason. Escapes ONCE, internally — a caller must place its result
 * directly into HTML, never re-escape it (re-escaping a percent sign or
 * digit is harmless, but re-escaping this function's own `&lt;`-shaped
 * output from a pathological value would double-encode it). */
export function formatDocumentPercent(
  value: { toString(): string } | null,
  lang: 'en' | 'ar',
): string {
  if (value === null) return notRecorded(lang);
  const pct = escapeHtml(value.toString());
  return lang === 'ar' ? `%${pct}` : `${pct}%`;
}

/** Base rules every document shares (fonts, table borders, page-break
 * marker). A template may append its own additional rules after this.
 *
 * MODULE 17 item 6 — every size is relative to the page's own (`rem`), so one rule makes a paper large;
 * ⛔ a size in `px` would stay small in it. */
export const DOCUMENT_BASE_CSS = `
  @page { margin: 1.25cm 0; }
  body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; margin: 0; padding: 2.5rem 2.5rem 0; color: #1a1a1a; }
  main > :last-child { margin-bottom: 0; }
  h1 { font-size: 1.25rem; margin-bottom: 0.25rem; }
  .meta { color: #555; font-size: 0.8125rem; margin-bottom: 1.5rem; }
  table { width: 100%; border-collapse: collapse; margin: 1.25rem 0; }
  td, th { border: 1px solid #999; padding: 0.5rem; text-align: start; font-size: 0.875rem; }
  p { line-height: 1.6; font-size: 0.875rem; }
  .page-break { page-break-before: always; }
`;

/** Eighteen points for the text of a paper, which is what large print means. */
const LARGE_TYPE_CSS = 'html { font-size: 27.5px; }';

/** The words of a piece of a paper without its tags. It is cut at every «<», so none can be left in it. */
const textOf = (html: string) =>
  html
    .split('<')
    .map((piece, i) => (i === 0 ? piece : piece.slice(piece.indexOf('>') + 1)))
    .join('')
    .trim();

/**
 * MODULE 17 items 6 and 8 — THE ONE FRAME OF EVERY PAPER THE CUSTOMER RECEIVES (Instructions 12/2018,
 * art. 7). It says its language and its direction, carries a title, and holds its text in one main part:
 * what a screen reader needs before it reads a word. `customer-papers-accessibility.e2e-spec.ts` checks
 * every one of them.
 */
export function documentPage(input: {
  language: DocumentLanguage;
  /** The paper's name. Left out, it is the paper's own first heading. */
  title?: string;
  body: string;
  /** Rules after the shared ones. */
  css?: string;
  largeType?: boolean;
}): string {
  const lang = input.language === 'EN' ? 'en' : 'ar';
  const heading = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(input.body)?.[1] ?? '';
  const title = input.title ? escapeHtml(input.title) : textOf(heading);
  return `<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>${DOCUMENT_BASE_CSS}${input.css ?? ''}${input.largeType ? LARGE_TYPE_CSS : ''}</style>
</head>
<body><main>${input.body}</main></body>
</html>`;
}
