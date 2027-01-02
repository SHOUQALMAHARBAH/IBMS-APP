import {
  documentPage,
  escapeHtml,
  formatDocumentBiPeriod,
  formatDocumentDate,
  formatDocumentMoney,
  formatDocumentPercent,
  notRecorded,
  preferLanguage,
  type DocumentLanguage,
} from '../document-generation/document-html.util';

/** Part F item #7 — quotation comparison, the second of the 6 named
 * document types (after complaint acknowledgement). The comparison table's
 * columns mirror `apps/web/components/comparison/ComparisonSection.tsx`'s
 * own existing columns exactly (Insurer / Premium / Deductible / Liability
 * limit / BI period / Commission % / Quality / Service / Exclusions &
 * conditions) — that screen already established which dimensions matter
 * for THIS app's "never price alone" rule
 * (ibms-brain/meta/context/policy-lifecycle.md); this document is a
 * PRINTABLE rendering of the same data, not a second, independently
 * chosen column set. `limits` (a free-form JSON field) is deliberately
 * NOT rendered here either, for the same reason the web screen omits it —
 * no established convention anywhere in this app for displaying it. */

export interface QuotationComparisonRow {
  insurerName: string;
  /** The insurer's Arabic name, or null where none is recorded. Already resolved by
   *  `insurerIdentity()` in the comparison VIEW — one source, both names — so the document
   *  service reads it off the row rather than resolving it a second time. */
  insurerNameAr: string | null;
  isCurrentVersion: boolean;
  premium: { toString(): string };
  currency: string;
  deductible: { toString(): string } | null;
  liabilityLimit: { toString(): string } | null;
  biPeriodMonths: number | null;
  commissionRatePercent: { toString(): string } | null;
  insurerQualityScore: { toString(): string } | null;
  serviceScore: { toString(): string } | null;
  exclusions: string | null;
  conditions: string | null;
  /**
   * 🔴 MODULE 6 ITEM 10 (owner decision 175, and the module paper's rule that the comparison is its own document) — the coverage and the validity, which the
   * comparison did not carry. Coverage arrives AS WORDS in each language (the quotation stores
   * codes); `validUntil` is `YYYY-MM-DD` or null when neither the company nor the office stated
   * an end.
   */
  coverageEn: string[];
  coverageAr: string[];
  validUntil: string | null;
}

/**
 * ⚠️ REPORTED, NOT FIXED — this type carries ONE name where the rest of the table carries two.
 *
 * `QuotationComparisonRow` holds `insurerName` AND `insurerNameAr`, and the template resolves
 * the pair by language. This does not: `comparison.service.ts` fills it through `insurerName()`,
 * the single-name resolver, so an insurer that never responded and one that declined print in
 * LATIN on the Arabic comparison while every insurer in the table above prints in Arabic. One
 * paper, two rules about the same company's name.
 *
 * ⛔ Not fixed here. Message 51 §3 item 5 says report it, and the fix is the same shape as the
 * Arabic LINE name the message defers: the resolver and the service both move to the bilingual
 * pair (`resolveInsurerNamePair`), which is a query-and-view change on two more call sites.
 * Doing half of it — widening the type without filling it — would put a field on the wire that
 * is always null and read as done.
 */
export interface FlaggedInsurerData {
  name: string;
  status: string | null;
}

export interface QuotationComparisonData {
  insuranceLine: string;
  /** The line's Arabic name, or null — contents §أ row ١١. The debt the comment below recorded
   *  is paid: `COMPARISON_INCLUDE` now names the two catalogue relations. */
  insuranceLineAr: string | null;
  customerLegalName: string;
  builtAt: Date;
  rows: QuotationComparisonRow[];
  missingInsurers: FlaggedInsurerData[];
  declinedInsurers: FlaggedInsurerData[];
  /** From `DocumentTemplate` when a `quotation_comparison` row exists; a
   * built-in fallback otherwise (see
   * `quotation-comparison-document.service.ts`). */
  bodyEn: string;
  bodyAr: string;
}

const COLUMN_HEADERS: Record<'en' | 'ar', string[]> = {
  en: [
    'Insurer',
    'Premium',
    'Deductible',
    'Liability Limit',
    'BI Period',
    'Commission %',
    'Quality',
    'Service',
    'Coverage',
    'Exclusions / Conditions',
    'Valid until',
  ],
  ar: [
    'شركة التأمين',
    'القسط',
    'التحمل',
    'حد المسؤولية',
    'فترة توقف الأعمال',
    'نسبة العمولة',
    'تقييم الجودة',
    'تقييم الخدمة',
    'التغطية',
    'الاستثناءات / الشروط',
    'صالح حتى',
  ],
};

/**
 * OWNER DECISION 167/4 — the index of the commission column, in both header arrays.
 *
 * ⚠️ DERIVED FROM THE HEADER rather than written as a number. The two arrays are parallel and a
 * literal `5` would be right until somebody inserted a column, at which point the document would
 * drop the WRONG cell — silently, on a paper a customer receives. `quotation-comparison.template.spec.ts`
 * asserts both arrays agree on it.
 */
const COMMISSION_COLUMN = {
  en: COLUMN_HEADERS.en.indexOf('Commission %'),
  ar: COLUMN_HEADERS.ar.indexOf('نسبة العمولة'),
};

function scoreCell(
  value: { toString(): string } | null,
  lang: 'en' | 'ar',
): string {
  return value === null ? notRecorded(lang) : escapeHtml(value.toString());
}

function supersededTag(lang: 'en' | 'ar'): string {
  return lang === 'ar'
    ? ' <span class="superseded">(نسخة سابقة)</span>'
    : ' <span class="superseded">(superseded)</span>';
}

function renderRow(
  row: QuotationComparisonRow,
  lang: 'en' | 'ar',
  showCommission: boolean,
): string {
  // THE INSURER IN THE READER'S LANGUAGE — decision 153 §U2, applied to this document.
  const insurer = preferLanguage(row.insurerName, row.insurerNameAr, lang);
  const cells = [
    `${escapeHtml(insurer)}${row.isCurrentVersion ? '' : supersededTag(lang)}`,
    formatDocumentMoney(row.premium, lang, row.currency),
    formatDocumentMoney(row.deductible, lang, row.currency),
    formatDocumentMoney(row.liabilityLimit, lang, row.currency),
    formatDocumentBiPeriod(row.biPeriodMonths, lang),
    formatDocumentPercent(row.commissionRatePercent, lang),
    scoreCell(row.insurerQualityScore, lang),
    scoreCell(row.serviceScore, lang),
    escapeHtml(
      (lang === 'ar' ? row.coverageAr : row.coverageEn).join(
        lang === 'ar' ? '، ' : ', ',
      ) || notRecorded(lang),
    ),
    escapeHtml(
      [row.exclusions, row.conditions].filter(Boolean).join(' / ') ||
        notRecorded(lang),
    ),
    // An ISO date reads the same in both languages and in Western digits (decision 146).
    row.validUntil === null ? notRecorded(lang) : escapeHtml(row.validUntil),
  ];
  // insurerName's own cell is already escaped/tag-wrapped above — every
  // OTHER cell is escaped by its own formatter/scoreCell/commissionCell,
  // so no cell here re-escapes an already-safe value.
  //
  // OWNER DECISION 167/4 — the commission cell is REMOVED rather than blanked when the office has
  // turned it off. A «—» in a column headed «نسبة العمولة» tells a customer there is no
  // commission, which is a different and false statement; and the header goes with it, so the
  // table has no column the office chose not to fill.
  const printed = showCommission
    ? cells
    : cells.filter((_, i) => i !== COMMISSION_COLUMN[lang]);
  // The company is the row's own name, so every figure is read with whose it is.
  return `<tr>${printed
    .map((c, i) => (i === 0 ? `<th scope="row">${c}</th>` : `<td>${c}</td>`))
    .join('')}</tr>`;
}

/**
 * 🔴 OWNER DECISION 155 RULING 3 — the insurer's response state, in words.
 *
 * This printed `submission.status` AS STORED, so an Arabic comparison handed to a customer said
 * «شركة الشرق الأوسط (NO_RESPONSE)». It is a database token, in English, inside a sentence the
 * customer is meant to read — decision 49's subject exactly.
 *
 * ⚠️ COPIED, not imported. An api template cannot read `apps/web`'s dictionary — they are
 * separate builds — and every other label in this file is copied the same way. What stops the
 * two drifting is `quotation-comparison.template.spec.ts`, which reads
 * `apps/web/lib/i18n/translations/rfq.ts` and asserts these ten strings are byte-equal to
 * `rfqInsurerStatus*`. ⛔ Do not reword one half.
 *
 * TOTAL over `RfqInsurerStatus`, so a sixth member is a TYPE ERROR here rather than a raw token
 * on a customer's paper.
 */
const INSURER_STATUS_LABEL: Record<
  'en' | 'ar',
  Record<'SENT' | 'VIEWED' | 'QUOTED' | 'DECLINED' | 'NO_RESPONSE', string>
> = {
  ar: {
    SENT: 'أُرسل',
    VIEWED: 'اطُّلع عليه',
    QUOTED: 'قدَّم عرضاً',
    DECLINED: 'رفض',
    NO_RESPONSE: 'لا استجابة',
  },
  en: {
    SENT: 'Sent',
    VIEWED: 'Viewed',
    QUOTED: 'Quoted',
    DECLINED: 'Declined',
    NO_RESPONSE: 'No response',
  },
};

function flaggedList(
  insurers: FlaggedInsurerData[],
  lang: 'en' | 'ar',
  withStatus: boolean,
): string {
  return insurers
    .map((i) => {
      const name = escapeHtml(i.name);
      if (!withStatus || !i.status) return name;
      /*
       * A status the map does not know renders AS STORED (decision 49) rather than blank. The
       * column is a Prisma enum, so this branch is unreachable today — and an unreachable
       * fallback that prints the token beats a reachable one that prints nothing.
       */
      const shown =
        INSURER_STATUS_LABEL[lang][
          i.status as keyof (typeof INSURER_STATUS_LABEL)['ar']
        ] ?? i.status;
      return `${name} (${escapeHtml(shown)})`;
    })
    .join(', ');
}

function renderSection(
  data: QuotationComparisonData,
  lang: 'en' | 'ar',
  showCommission: boolean,
): string {
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const title = lang === 'ar' ? 'مقارنة عروض التأمين' : 'Quotation Comparison';
  // OWNER DECISION 167/4 — the HEADER goes with the cell, so the table has no column the office
  // chose not to fill. Sliced by the derived index rather than by a literal, for the reason
  // `COMMISSION_COLUMN`'s own note gives.
  const headers = showCommission
    ? COLUMN_HEADERS[lang]
    : COLUMN_HEADERS[lang].filter((_, i) => i !== COMMISSION_COLUMN[lang]);
  const body = lang === 'ar' ? data.bodyAr : data.bodyEn;

  const metaRows: [string, string][] =
    lang === 'ar'
      ? [
          ['العميل', data.customerLegalName],
          // 🔴 «خط التأمين» -> «فرع التأمين», decision 150 ruling 5, as on the certificate.
          //
          // ✅ AND THE VALUE BESIDE IT IS NOW THE ARABIC NAME — contents §أ row ١١. This
          // comment used to record the opposite as a measured debt: `COMPARISON_INCLUDE`
          // selected the RFQ's `insuranceLine` STRING only and not the catalogue rows its two
          // line FK ids point at, so there was no Arabic name here to read. The include names
          // them now, exactly the two-relations-wide change message 52 §10 made for the
          // recommendation card, and `preferLanguage` falls back to the stored English for a
          // row that carries no FK.
          [
            'فرع التأمين',
            preferLanguage(data.insuranceLine, data.insuranceLineAr, lang),
          ],
          ['تاريخ الإعداد', formatDocumentDate(data.builtAt, 'ar')],
        ]
      : [
          ['Customer', data.customerLegalName],
          ['Insurance Line', data.insuranceLine],
          ['Prepared', formatDocumentDate(data.builtAt, 'en')],
        ];

  const missingLabel =
    lang === 'ar' ? 'لا يوجد عرض للمقارنة:' : 'No quote to compare:';
  const declinedLabel = lang === 'ar' ? 'معتذرة:' : 'Declined:';

  return `
    <section dir="${dir}" lang="${lang}">
      <h1>${title}</h1>
      <p class="meta">${formatDocumentDate(new Date(), lang)}</p>
      <table>
        ${metaRows.map(([k, v]) => `<tr><th scope="row">${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`).join('')}
      </table>
      ${body
        .split('\n')
        .filter((line) => line.trim().length > 0)
        .map((line) => `<p>${escapeHtml(line)}</p>`)
        .join('')}
      <table>
        <tr>${headers.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join('')}</tr>
        ${data.rows.map((r) => renderRow(r, lang, showCommission)).join('')}
      </table>
      ${
        data.missingInsurers.length > 0
          ? `<p><strong>${missingLabel}</strong> ${flaggedList(data.missingInsurers, lang, true)}</p>`
          : ''
      }
      ${
        data.declinedInsurers.length > 0
          ? `<p><strong>${declinedLabel}</strong> ${flaggedList(data.declinedInsurers, lang, false)}</p>`
          : ''
      }
    </section>
  `;
}

export function buildQuotationComparisonHtml(
  data: QuotationComparisonData,
  language: DocumentLanguage,
  /**
   * OWNER DECISION 167/4 — the office's own setting.
   *
   * ⚠️ A REQUIRED argument rather than an optional one with a default. A default here would mean a
   * renderer that forgot it silently printed the rate for an office that had turned it off — which
   * is a customer-facing document saying something the office decided it should not.
   */
  options: { showCommissionOnCustomerPaper: boolean },
): string {
  // OWNER DECISION 167/4 — the office's setting, passed through BOTH language halves. A DUAL
  // document whose Arabic half printed the rate and whose English half did not would be one paper
  // contradicting itself, which is why the flag reaches `renderSection` rather than being read
  // somewhere inside it.
  const showCommission = options.showCommissionOnCustomerPaper;
  const sections =
    language === 'DUAL'
      ? `${renderSection(data, 'ar', showCommission)}<div class="page-break"></div>${renderSection(data, 'en', showCommission)}`
      : renderSection(data, language === 'AR' ? 'ar' : 'en', showCommission);

  return documentPage({
    language,
    body: sections,
    css: `
  table:last-of-type th, table:last-of-type td { font-size: 0.75rem; }
  .superseded { color: #555; font-size: 0.8em; }
`,
  });
}
