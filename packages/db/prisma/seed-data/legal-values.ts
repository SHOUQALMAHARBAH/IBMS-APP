// THE LEGAL-VALUES CATALOGUE — one row per figure a legal instrument states or defers.
//
// OWNER DECISION 123 (third form): **a figure the instrument STATES is seeded by us with its
// article; only a figure the instrument DEFERS to a ruling not yet issued is supplied by the
// office.** The earlier forms of that decision rested on eight figures believed unreadable in our
// scanned copy — they are all readable, read off the page images on 10-11 November 2026 — so the
// split is no longer *can we read it* but *has the Central Bank issued it*.
//
// ## 🔴 OWNER DECISION 135 — HOW A PROVIDER FIGURE CHANGES, AND IT IS NOT THIS FILE. NOT BUILT.
//
// Decision 135 (15 November 2026) completes 123 rather than contradicting it. 123 settled WHOSE
// row a figure is; 135 settles HOW the provider's changes: **entered once from a screen of ours,
// with its article and its effective date, taking effect for every office from that date — the
// old value gaining an `effectiveTo` rather than being deleted — and every office administrator
// notified. «ولا يُلمَس الكود».**
//
// ⛔ NOT BUILT, AND THIS FILE IS WHY IT MATTERS. Measured 2026-11-15: a provider row is written
// ONLY by a migration and by this seed — the RLS policy refuses the application role any write to
// a row with no office — and there is NO screen for the legal-values table, for us or for an
// office. So until 135 is built, the Central Bank moving art. 15/d/4's ceiling means a code change
// and a migration, which is exactly the thing that decision rules out.
//
// ⚠️ AND IT IS NOT MERELY A SCREEN. Decision 135's own measurement names two things that have to
// move with it: a provider row carries the instrument, the article and the printed page but **has
// no column for the article's TEXT**, and the adviser's art. 15/d window carries «٢٠٠٠» in his own
// sentence — so changing the row alone would leave the screen saying one figure while the system
// computed another. ⛔ Do not build the screen without resolving both.
//
// ⟶ The office's three rows are untouched by 135: they stay the office's, through
//   `POST /legal-values` on `legal-value.declare`, and decision 123's criterion 7 (an office that
//   tries to write a provider figure is REFUSED) stands word for word.
//
// ## WHY A SEPARATE TABLE AND NOT `SlaPolicy`, AND NOT THE NINTH REFERENCE TABLE
//
// Recorded as a departure from the intention of 12 October («التاسع من عائلة الجداول المرجعية، لا
// نمطاً ثانياً» — the ninth of the reference-table family, not a second pattern), with the three
// measured reasons, because the paper and the schema must not disagree in silence:
//
//   1. `SlaPolicy` is TENANT-SCOPED — `organizationId String @default(dbgenerated())`, NOT NULL —
//      so a provider-owned row cannot exist in it at all. Decision 123's whole subject is WHOSE
//      row this is, and that table can only answer "the office's".
//   2. Its `@@unique([organizationId, policyCode])` stops a superseded value sitting beside its
//      replacement, which directly contradicts criterion 3 (*read an old transaction and it
//      computes at the value in force on its own day*). The uniqueness here is PARTIAL, on
//      `effectiveTo IS NULL`, so history accumulates and one row is current.
//   3. The eight reference tables are provider-owned and global, and carry NEITHER dated history
//      NOR a citation. A `Country` row has no article and no effective date; a legal value is
//      nothing without both. Extending that family would have meant adding four columns to eight
//      tables that do not want them.
//
// The four nullable-pair precedents (`BrokerLicenseScopeLine`, `EmployeeCbjApprovalBranch`,
// `RoleScopeBranch`, `RegulatoryActionScopeLine`) are why a nullable tenant column is not a second
// pattern either: this repository already expresses "either the provider's or the office's" that
// way, four times.
//
// ## THE FIGURES BELOW ARE READ OFF THE PAGE IMAGES, NOT OFF THE OCR
//
// `docs/legal/cbj-instructions-9-2026-source-text.md` is an OCR extraction and its head marker
// records that it publishes TWO WRONG figures marked «موثوق» — art. 4/a/2 as 7,000 where the
// instrument says ٧٬٥٠٠, and art. 4/a/1 as 5 branches where it says ٦ — because its stated
// reliability rule reads a Latin-digit OUTPUT as evidence of a Latin-digit INPUT. **Never take a
// figure from that file.** Every `printedPage` below is the page of the scanned instrument the
// owner read it on.
//
// ## MONEY IS A STRING HERE, DELIBERATELY
//
// `ibms-brain/meta/lex/money-decimal-jod.md` forbids a JOD figure as a JavaScript number. The
// amounts are strings and reach the database as `Decimal(18,3)`. That is also what hid art. 4/a's
// five figures from `check:legal-numbers` until 2026-11-10 — the right rule for money hiding the
// figures from the right rule for legal numbers — so the gate reads structured literals now.

/** What the figure IS, which decides which value column it occupies. */
export type LegalValueKind =
  | "MONEY_JOD"
  | "COUNT"
  | "CALENDAR_DAYS"
  // 🔴 Walk finding O5 — the units art. 15 states. See schema.prisma's own comment.
  | "WORKING_DAYS"
  | "MONTHS"
  | "HOURS"
  | "YEARS"
  | "PERCENT"
  | "DATE"
  | "TEXT_LIST";

/**
 * WHOSE ROW IT IS — decision 123's third form, and the only thing that decides whether we may
 * supply a value.
 *
 * Stored in the database as `organizationId IS NULL` (provider) or NOT NULL (an office's), never as
 * a column of its own: one fact, one home. This type exists so the CATALOGUE can say which codes
 * each side owns, which is what the parity spec pins.
 */
export type LegalValueOwner = "PROVIDER" | "OFFICE";

export interface LegalValueCatalogueEntry {
  /** Stable, quotable identifier. Named after the FACT, never after the article, because an
   *  article number can be renumbered by a later instrument while the fact survives. */
  code: string;
  owner: LegalValueOwner;
  kind: LegalValueKind;
  /** English only. No screen ships in this batch and no Arabic is invented — every string a person
   *  will read goes to the owner as a table first (message 35 §6). */
  name: string;
  /**
   * The instrument's own article designation, as printed.
   *
   * 🔴 NULLABLE SINCE OWNER DECISION 138 — and only for an OFFICE-owned code, where the absence is
   * the FACT. The three office codes that came before are figures the instrument DEFERS, so each
   * names the article that defers it; a service deadline is the office's for the opposite reason —
   * **no article states it at all** (decision 137). An invented citation there would be the
   * over-claim this whole catalogue exists to prevent.
   *
   * ⚠️ `OfficeLegalValue.sourceArticle` has always been `String?` and `legalValueNameAr` already
   * takes `string | null`, its own comment saying an article «may be absent on an office row». The
   * seed's type was the last place that still demanded one.
   */
  article: string | null;
  instrument: string | null;
  /** The printed page of the scanned instrument the figure was READ on. Null for an
   *  OFFICE-owned code, where there is no figure of ours to cite — and for the ONE provider code
   *  named in `PROVIDER_CODES_WITH_NO_RECORDED_PAGE`, which says where it was read instead. */
  printedPage: number | null;
  /**
   * Where the figure was read, in words, when the page itself was not recorded. The database
   * accepts a provider row without a page ONLY when this is filled
   * (`LegalValue_provider_row_cites_its_source`). ⛔ A page is never guessed to satisfy a check.
   */
  sourceReference?: string;
  /** `YYYY-MM-DD`. Only for a figure that is NOT from CBJ Instructions No. 9 of 2026, whose
   *  commencement (24 June 2026) is the default every other row is written with. */
  effectiveFrom?: string;
  /** The value, as the instrument states it. `null` for every OFFICE-owned code: the Central Bank
   *  has issued none of them, so the row ships with its shape and its guards and NO value, and an
   *  empty field is DORMANT (criterion 6) — never a zero, never an exemption, never an alert. */
  value: string | null;
  /** Why this code exists and what reads it. */
  note: string;
}

const INSTR = "CBJ Instructions No. 9 of 2026";

/**
 * The Insurance Contracts Law. Its NAME was wrong in this repository until module 19 part 0 —
 * «قانون التأمين رقم (11) لسنة 2026» — and the owner corrected it: it is the law of insurance
 * CONTRACTS. Written in Arabic because it is printed on an Arabic screen beside the figure.
 */
const CONTRACTS_LAW = "قانون عقود التأمين رقم (11) لسنة 2026";

/**
 * ⚠️ THE ONE PROVIDER CODE WITH NO PRINTED PAGE, BY NAME. The owner supplied the Gazette issue and
 * the page the law BEGINS on; the page of article 4 itself was not recorded, and it is left empty
 * and said so rather than guessed. `legal-values-parity.spec.ts` asserts this list is exactly the
 * provider entries with no page, in both directions — so a second page cannot go missing quietly.
 */
export const PROVIDER_CODES_WITH_NO_RECORDED_PAGE: readonly string[] = [
  "INSURANCE_APPLICATION_DEEMED_ACCEPTANCE_WORKING_DAYS",
  // MODULE 18 — art. 29/ج of the same law, read the same way: the Gazette issue and the page the
  // law begins on are recorded, the page of the article itself is not.
  "RENEWAL_REQUEST_MIN_DAYS_BEFORE_END",
  "RENEWAL_DEEMED_ACCEPTANCE_CALENDAR_DAYS",
  // MODULE 18 — arts. 15/ن and 15/د/2 of Instructions 9/2026: article held, printed page not read.
  "RENEWAL_INTENT_NOTICE_TO_CUSTOMER",
  "GROUP_MEDICAL_RENEWAL_EXEMPTION_MAX_YEARS",
  // MODULE 10 item 10 — the six vehicle-claim figures. We hold a Central Bank PRESENTATION about
  // the instrument and not the instrument, so there is no article and no page of it to cite.
  "MOTOR_CLAIM_INSPECTION_WORKING_DAYS",
  "MOTOR_CLAIM_MISSING_PAPERS_NOTICE_WORKING_DAYS",
  "MOTOR_CLAIM_COMPANY_DECISION_CALENDAR_DAYS",
  "MOTOR_CLAIM_PAYMENT_WORKING_DAYS_UP_TO_THRESHOLD",
  "MOTOR_CLAIM_PAYMENT_WORKING_DAYS_ABOVE_THRESHOLD",
  "MOTOR_CLAIM_PAYMENT_THRESHOLD_JOD",
  // MODULE 11 item 10 — the two breach clocks, read from a Central Bank presentation.
  "BREACH_NOTICE_PEOPLE_HOURS",
  "BREACH_NOTICE_UNIT_HOURS",
  // MODULE 13 item 6 — art. 22/ي's six months. The article's text is held (transcribed in
  // `docs/legal/cbj-instructions-9-2026-source-text.md`); the page it is PRINTED on was not read
  // off the page image, so it is left empty and said so rather than guessed.
  "LICENSE_END_CONTRACT_SERVICE_MAX_MONTHS",
  // MODULE 16 — the same instrument and the same reading: article held, printed page not read.
  "VACANCY_CBJ_NOTICE_MAX_DAYS",
  "VACANCY_FILL_MAX_DAYS",
  "VACANCY_EXTENSION_MAX_DAYS",
  "FITNESS_MANAGER_TECHNICAL_YEARS_DEGREE",
  "FITNESS_MANAGER_DEPUTY_YEARS_DEGREE",
  "FITNESS_MANAGER_TECHNICAL_YEARS_POSTGRADUATE",
  "FITNESS_MANAGER_TECHNICAL_YEARS_SECONDARY",
  "FITNESS_MANAGER_DEPUTY_YEARS_SECONDARY",
  "FITNESS_PRACTITIONER_TECHNICAL_YEARS_DEGREE",
  "FITNESS_PRACTITIONER_TECHNICAL_YEARS_POSTGRADUATE",
  "FITNESS_PRACTITIONER_TECHNICAL_YEARS_SECONDARY",
  "FITNESS_INTERRUPTION_YEARS",
  "FITNESS_RETRAINING_HOURS_MIN",
  "EXAM_RETAKES_MAX",
  "EXAM_RETAKE_WINDOW_MONTHS",
  "EXAM_REAPPLY_WAIT_MONTHS",
  "EXAM_REAPPLY_COURSE_HOURS_MIN",
  // MODULE 15 item 9 — the five figures of the AML instructions (2/2016 as amended 2018). Their
  // text is held as a transcription of an optical extraction
  // (`docs/legal/aml-instructions-2-2016.md`), which records LINE numbers of the extraction and
  // not the Gazette's printed pages — so the page is left empty and each row says so.
  "AML_CDD_TRIGGER_CASES_COUNT",
  "AML_SIMPLIFIED_CDD_LIFE_ANNUAL_PREMIUM_MAX_JOD",
  "AML_SIMPLIFIED_CDD_LIFE_SINGLE_PREMIUM_MAX_JOD",
  "AML_SIMPLIFIED_CDD_GENERAL_PREMIUM_MAX_JOD",
  "AML_RISK_RATING_REVIEW_MAX_YEARS",
  // MODULE 12 — four figures of Instructions 9/2026 read from the transcribed text
  // (`docs/legal/cbj-instructions-9-2026-source-text.md`), which carries the extraction's LINE
  // numbers and not the printed pages. Each page is left empty and each row says so.
  "ANNUAL_TRAINING_HOURS_MIN",
  "FINAL_ACCOUNTS_DUE_MONTHS_AFTER_YEAR_END",
  "INSURER_RENEWAL_NOTICE_MIN_DAYS",
  "LICENSED_LINE_IDLE_MONTHS",
  "MIN_INSURERS_PER_YEAR",
];

/**
 * The provider codes that carry NO ARTICLE, by name (module 10 item 10). The instrument is named
 * and the row says where the figure was read; the article is left empty because the instrument's
 * own text is not held. Checked in both directions by `legal-values-parity.spec.ts`.
 */
export const PROVIDER_CODES_WITH_NO_RECORDED_ARTICLE: readonly string[] = [
  "MOTOR_CLAIM_INSPECTION_WORKING_DAYS",
  "MOTOR_CLAIM_MISSING_PAPERS_NOTICE_WORKING_DAYS",
  "MOTOR_CLAIM_COMPANY_DECISION_CALENDAR_DAYS",
  "MOTOR_CLAIM_PAYMENT_WORKING_DAYS_UP_TO_THRESHOLD",
  "MOTOR_CLAIM_PAYMENT_WORKING_DAYS_ABOVE_THRESHOLD",
  "MOTOR_CLAIM_PAYMENT_THRESHOLD_JOD",
  // MODULE 11 item 10 — the presentation names the period and not the article.
  "BREACH_NOTICE_PEOPLE_HOURS",
  "BREACH_NOTICE_UNIT_HOURS",
];

const PDPL = "قانون حماية البيانات الشخصية رقم (24) لسنة 2023";
/** Module 11 item 10. The law's own article was not named on the page, so it is left empty. */
const PDPL_SESSION_SOURCE =
  "جلسة البنك المركزي الأردني، اليوم الثاني، الصفحة 29 من العرض (docs/legal/pdpl-24-2023-and-cancer-policy.md). العرض يذكر المدّة ولا يذكر رقم المادة، فتُرِكت المادة وصفحتها فارغتين ولم تُخمَّنا. وتاريخ السريان المكتوب هو نفاذ القانون في 17/3/2024 (الصفحة 6 من العرض).";

/**
 * MODULE 10 item 10 (owner decision 223/1) — where the six vehicle-claim figures were read.
 *
 * ⛔ THE INSTRUMENT ITSELF IS NOT HELD. What is held is the Central Bank's awareness session,
 * day one, file 3 — a presentation of «تعليمات أسس وإجراءات تسوية وتسديد المطالبات الناجمة عن
 * حوادث المركبات لسنة 2024». So each row names that presentation and its page, says the
 * instrument's own text is not held, and leaves the article and the printed page EMPTY.
 */
const MOTOR_CLAIMS_INSTRUCTIONS =
  "تعليمات أسس وإجراءات تسوية وتسديد المطالبات الناجمة عن حوادث المركبات لسنة 2024";
const motorClaimSource = (page: number): string =>
  `جلسة البنك المركزي الأردني، اليوم الأول، الملف 3، الصفحة ${page} (عرض توعوي عن التعليمات). ` +
  "نصّ التعليمات نفسه ليس عندنا، فالمادة والصفحة المطبوعة غير مسجَّلتين.";
/**
 * MODULE 15 item 9 — the AML instructions, named as their own title reads in the extraction.
 */
const AML_INSTR =
  "تعليمات مكافحة غسل الأموال وتمويل الإرهاب في أنشطة التأمين وتعديلاتها رقم 2 لسنة 2016";
const AML_SOURCE_BASE =
  "نصّ المادة منقول في docs/legal/aml-instructions-2-2016.md عن استخلاصٍ ضوئيّ يذكر أرقام السطور لا صفحات الجريدة، " +
  "فالصفحة المطبوعة غير مسجَّلة ولم تُخمَّن. ";
const AML_SOURCE_2016 =
  AML_SOURCE_BASE +
  "التاريخ المسجَّل هو تاريخ النشر في الجريدة الرسمية (العدد 5410، 2016/7/17)؛ عبارة بدء العمل مقطوعة في الاستخلاص.";
const AML_SOURCE_2018 =
  AML_SOURCE_BASE +
  "التاريخ المسجَّل هو تاريخ نشر التعليمات المعدِّلة لسنة 2018 (2018/7/16)؛ عبارة بدء العمل مقطوعة في الاستخلاص.";

/** The presentation's own margin note on its page 2: «نافذة من 2025/1/1». */
const MOTOR_CLAIMS_EFFECTIVE_FROM = "2025-01-01";

/**
 * SEEDED IN THIS BATCH: the instrument's own figures only, each read from the page image.
 *
 * **Every figure below is stated by CBJ Instructions No. 9 of 2026** — arts. 1, 4/a, 11, 13/b/2,
 * 14/c, 15/d, 15/d/4, 21/a/12 and 22/m — and each entry carries its own article and the printed page
 * it was read on. The citation is HERE, on the declaration, and not only in the file header: a
 * reader who opens this array must meet the instrument's name without scrolling, and
 * `check:legal-numbers` reads a declaration's OWN comment block, so a citation two declarations up
 * is a citation the gate cannot attribute. That exact defect is what hid art. 4/a's five figures
 * from it until 2026-11-10.
 *
 * Deliberately NOT here — the contract-law deadlines, the motor reference values and the rest of
 * the module paper's §4.2 list. Each arrives with the module that reads it: **a row nothing reads
 * is a row nobody tests.**
 */
export const LEGAL_VALUES: LegalValueCatalogueEntry[] = [
  {
    code: "INSTRUMENT_EFFECTIVE_DATE",
    owner: "PROVIDER",
    kind: "DATE",
    name: "Date Instructions No. 9 of 2026 came into force",
    article: "المادة ١",
    instrument: INSTR,
    printedPage: 3,
    value: "2026-06-24",
    note:
      "The instrument's own commencement. Called the most important missing number in the whole " +
      "instrument while the OCR could not read it; read off the page image as 24/6/2026.",
  },

  // ── ART. 4/a — THE CAPITAL BANDS. Five figures: three amounts and two branch boundaries. ──
  //
  // `CAPITAL_BANDS` in `broker-license-scope.config.ts` is rebuilt from these five rows. The band
  // boundaries are rows in their own right rather than being implied by the amounts' order,
  // because «حتى ٦ فروع» is a figure the instrument states and a reader must be able to cite it.
  {
    code: "CAPITAL_MIN_JOD_BAND_1",
    owner: "PROVIDER",
    kind: "MONEY_JOD",
    name: "Minimum paid-up capital, up to the first branch boundary",
    article: "المادة ٤/أ/١",
    instrument: INSTR,
    printedPage: 5,
    value: "5000",
    note: "Read as ٥٬٠٠٠ on the page image.",
  },
  {
    code: "CAPITAL_MAX_BRANCHES_BAND_1",
    owner: "PROVIDER",
    kind: "COUNT",
    name: "Highest branch count still inside the first capital band",
    article: "المادة ٤/أ/١",
    instrument: INSTR,
    printedPage: 5,
    value: "6",
    note:
      "SIX. The OCR extraction publishes 5 here and marks it «رقمٌ لاتينيٌّ ومن ثمّ موثوق»; the " +
      "instrument draws it in Arabic-Indic as ٦ and the transliteration changed its value.",
  },
  {
    code: "CAPITAL_MIN_JOD_BAND_2",
    owner: "PROVIDER",
    kind: "MONEY_JOD",
    name: "Minimum paid-up capital, up to the second branch boundary",
    article: "المادة ٤/أ/٢",
    instrument: INSTR,
    printedPage: 5,
    value: "7500",
    note:
      "SEVEN THOUSAND FIVE HUNDRED. The OCR extraction publishes 7,000 here on the same false " +
      "reliability rule; the instrument draws ٧٬٥٠٠.",
  },
  {
    code: "CAPITAL_MAX_BRANCHES_BAND_2",
    owner: "PROVIDER",
    kind: "COUNT",
    name: "Highest branch count still inside the second capital band",
    article: "المادة ٤/أ/٢",
    instrument: INSTR,
    printedPage: 5,
    value: "12",
    note: "Read as ١٢ on the page image.",
  },
  {
    code: "CAPITAL_MIN_JOD_BAND_3",
    owner: "PROVIDER",
    kind: "MONEY_JOD",
    name: "Minimum paid-up capital above the second branch boundary",
    article: "المادة ٤/أ/٣",
    instrument: INSTR,
    printedPage: 5,
    value: "10000",
    note: "The top band has no upper branch bound — it is «لما يزيد عن ١٢».",
  },

  {
    code: "RENEWAL_APPLICATION_DUE_DAYS_BEFORE_EXPIRY",
    owner: "PROVIDER",
    kind: "CALENDAR_DAYS",
    name: "Days before expiry by which a renewal application must be filed",
    article: "المادة ١١",
    instrument: INSTR,
    printedPage: 15,
    value: "45",
    note:
      "CALENDAR days, not business days: the deadline is a span before a fixed calendar date, and " +
      "counting it in business days would move it EARLIER and make the office late for a filing " +
      "the regulation calls timely. Art. 11's title is «تجديد الترخيص» — read 2026-11-11; our " +
      "own reference had recorded the article as untitled.",
  },
  {
    code: "MIN_CAPITAL_JOD_ABOVE_FIVE_PHYSICAL_BRANCHES",
    owner: "PROVIDER",
    kind: "MONEY_JOD",
    name: "Minimum capital for a broker with more than five physical branches",
    article: "المادة ١٣/ب/٢",
    instrument: INSTR,
    printedPage: 16,
    value: "50000",
    note:
      "«أن لا يقل رأسماله عن (٥٠) الف دينار» — read off the page image 2026-11-11. This is the " +
      "figure the OCR marked trusted on a rule that had already failed twice, and the reading " +
      "confirms it rather than inheriting its doubt.",
  },
  {
    code: "ARTICLE_14C_SUSPENSION_LIMIT_YEARS",
    owner: "PROVIDER",
    kind: "YEARS",
    name: "Years a licence suspension may stand before the licence is deemed cancelled",
    article: "المادة ١٤/ج",
    instrument: INSTR,
    printedPage: 16,
    value: "2",
    note:
      "«في حال تجاوزت مدة وقف الترخيص سنتين يعتبر الترخيص ملغى حكماً». Applied to the LICENCE, " +
      "never per insurance branch — the article's own words are the suspension of the licence.",
  },
  {
    code: "MIN_INSURERS_PER_REQUEST",
    owner: "PROVIDER",
    kind: "COUNT",
    name: "Insurance companies a quote request must reach",
    article: "المادة ١٥/د",
    instrument: INSTR,
    printedPage: 17,
    value: "3",
    note:
      "«التواصل مع ثلاث شركات» is the SENDING, not receiving three replies — the owner's reading " +
      "of 9 October — so the proof is the record of who the request was sent to.",
  },
  {
    code: "SINGLE_INSURER_EXEMPTION_PREMIUM_CEILING_JOD",
    owner: "PROVIDER",
    kind: "MONEY_JOD",
    name: "Annual premium ceiling under art. 15/d's fourth exemption",
    article: "المادة ١٥/د/٤",
    instrument: INSTR,
    printedPage: 17,
    value: "2000",
    note:
      "Read AT THE REQUEST'S OWN DATE, never at today's. The legal adviser's art. 15/d window " +
      "text carries this figure in his own sentence and is not ours to edit, so " +
      "`declared-act.spec.ts` pins the two together: the build fails the day this row moves.",
  },
  {
    /*
     * 🔴 MODULE 19 PART 0 ITEM 4 — the fourteen working days were ONE CODE CONSTANT
     * (`DEEMED_ACCEPTANCE_WORKING_DAYS`), recorded as a question in module 6 because the article's
     * page was in a file that session could not read. The owner answered: the figure moves to
     * this register, shown and not editable (decision 137), with the source as she gave it.
     *
     * Article 4/ب as our reading quotes it: «ويُعتبر طلبُ التأمين مقبولاً في حال مضي هذه المدّة دون
     * الردّ بالرفض خطياً».
     *
     * 🔴 CORRECTED, MODULE 19 PART 1 «WHAT IS LEFT» ITEM 3 — `effectiveFrom` WAS 6 May 2026, THE
     * GAZETTE'S DATE, AND THAT IS THE DAY THE LAW WAS PUBLISHED, NOT THE DAY IT APPLIES. The
     * original line, kept: «`effectiveFrom` is the GAZETTE'S DATE, 6 May 2026 — the day the law
     * was published. The law's own commencement date was not supplied; recorded as a question
     * with this default.» The coordinator's answer: article 1 — the law applies ninety days
     * after its publication, so 4 August 2026.
     *
     * ⛔ NOT A SILENT EDIT. A database that already holds the 6 May row keeps it, MARKED
     * CORRECTED, and gains this one pointing back at it (`ensureLegalValues`, by
     * `DEEMED_ACCEPTANCE_START_CORRECTION` below) — decision 135's correction, which is exactly
     * «a row that was never the law». A database built from nothing never held the wrong row and
     * gets this one alone.
     *
     * An application the company received BEFORE this date has no deemed acceptance under this
     * law: no row covers its day, and `deemedAcceptanceRuleFrom` reads that as a state to show,
     * never as a refusal.
     */
    code: "INSURANCE_APPLICATION_DEEMED_ACCEPTANCE_WORKING_DAYS",
    owner: "PROVIDER",
    kind: "WORKING_DAYS",
    name: "Working days after which an unanswered insurance application is deemed accepted",
    article: "المادة ٤/ب",
    instrument: CONTRACTS_LAW,
    printedPage: null,
    sourceReference:
      "الجريدة الرسمية، العدد 6048، بتاريخ 6/5/2026؛ يبدأ القانون في الصفحة 1878. " +
      "صفحة المادة 4 نفسها لم تُسجَّل. " +
      "يُعمل بالقانون بعد تسعين يوماً من تاريخ نشره (المادة 1)، أي من 4/8/2026.",
    effectiveFrom: "2026-08-04",
    value: "14",
    note:
      "نصّ المادة 4/ب كما في قراءتنا: «ويُعتبر طلبُ التأمين مقبولاً في حال مضي هذه المدّة دون " +
      "الردّ بالرفض خطياً». The clock starts the day the COMPANY received the application, and " +
      "the standing it produces issues nothing.",
  },
  /*
   * MODULE 10 item 10 — THE VEHICLE-CLAIM PERIODS, shown as reference beside a motor claim and
   * editable by nobody. See `MOTOR_CLAIMS_INSTRUCTIONS` above for what is and is not held.
   */
  {
    code: "MOTOR_CLAIM_INSPECTION_WORKING_DAYS",
    owner: "PROVIDER",
    kind: "WORKING_DAYS",
    name: "Working days within which the insurance company inspects the damaged vehicle",
    article: null,
    instrument: MOTOR_CLAIMS_INSTRUCTIONS,
    printedPage: null,
    sourceReference: motorClaimSource(4),
    effectiveFrom: MOTOR_CLAIMS_EFFECTIVE_FROM,
    value: "3",
    note: "Shown as reference beside a motor claim (module 10 item 10). Read by no deadline: the office follows the claim and does not police the company.",
  },
  {
    code: "MOTOR_CLAIM_MISSING_PAPERS_NOTICE_WORKING_DAYS",
    owner: "PROVIDER",
    kind: "WORKING_DAYS",
    name: "Working days within which the insurance company tells the claimant which papers are missing",
    article: null,
    instrument: MOTOR_CLAIMS_INSTRUCTIONS,
    printedPage: null,
    sourceReference: motorClaimSource(4),
    effectiveFrom: MOTOR_CLAIMS_EFFECTIVE_FROM,
    value: "3",
    note: "Shown as reference beside a motor claim (module 10 item 10). Counted by the source from the day the company received the claim.",
  },
  {
    code: "MOTOR_CLAIM_COMPANY_DECISION_CALENDAR_DAYS",
    owner: "PROVIDER",
    kind: "CALENDAR_DAYS",
    name: "Days within which the insurance company answers a claim, from the day it held the papers complete",
    article: null,
    instrument: MOTOR_CLAIMS_INSTRUCTIONS,
    printedPage: null,
    sourceReference: motorClaimSource(5),
    effectiveFrom: MOTOR_CLAIMS_EFFECTIVE_FROM,
    value: "14",
    note: "Owner decision 223/1. CALENDAR days: the source writes «يوماً» here and «يوم عمل» where it means working days. The count starts only on the recorded day the company held the papers complete; without that day nothing is counted.",
  },
  {
    code: "MOTOR_CLAIM_PAYMENT_WORKING_DAYS_UP_TO_THRESHOLD",
    owner: "PROVIDER",
    kind: "WORKING_DAYS",
    name: "Working days to pay an approved claim amount up to the threshold",
    article: null,
    instrument: MOTOR_CLAIMS_INSTRUCTIONS,
    printedPage: null,
    sourceReference: motorClaimSource(11),
    effectiveFrom: MOTOR_CLAIMS_EFFECTIVE_FROM,
    value: "5",
    note: "Shown as reference beside a motor claim (module 10 item 10). Money passing through the office is module 8 and is not built here.",
  },
  {
    code: "MOTOR_CLAIM_PAYMENT_WORKING_DAYS_ABOVE_THRESHOLD",
    owner: "PROVIDER",
    kind: "WORKING_DAYS",
    name: "Working days to pay an approved claim amount above the threshold",
    article: null,
    instrument: MOTOR_CLAIMS_INSTRUCTIONS,
    printedPage: null,
    sourceReference: motorClaimSource(11),
    effectiveFrom: MOTOR_CLAIMS_EFFECTIVE_FROM,
    value: "10",
    note: "Shown as reference beside a motor claim (module 10 item 10).",
  },
  {
    code: "MOTOR_CLAIM_PAYMENT_THRESHOLD_JOD",
    owner: "PROVIDER",
    kind: "MONEY_JOD",
    name: "The approved amount that separates the two payment periods of a vehicle claim",
    article: null,
    instrument: MOTOR_CLAIMS_INSTRUCTIONS,
    printedPage: null,
    sourceReference: motorClaimSource(11),
    effectiveFrom: MOTOR_CLAIMS_EFFECTIVE_FROM,
    value: "3000",
    note: "Shown as reference beside a motor claim (module 10 item 10): up to this amount the shorter period applies, above it the longer.",
  },
  {
    code: "NET_EQUITY_FALL_SANCTION_PERCENT",
    owner: "PROVIDER",
    kind: "PERCENT",
    name: "Fall in net equity that is a ground for administrative sanction",
    article: "المادة ٢١/أ/١٢",
    instrument: INSTR,
    printedPage: 26,
    value: "50",
    note: "Read as ٥٠٪ on the page image.",
  },
  {
    code: "LICENSE_END_CONTRACT_SERVICE_MAX_MONTHS",
    owner: "PROVIDER",
    kind: "MONTHS",
    name: "Months, at most, a broker goes on serving contracts made before its licence was suspended or cancelled",
    article: "المادة ٢٢/ي",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "6",
    note:
      "«لحين انتهاء مدة سريانها أو لمدة أقصاها ستة أشهر من تاريخ الإلغاء أو الوقف ايهما أسبق». " +
      "Read by the wind-down list of module 13 item 6, which warns and records and blocks nothing.",
  },
  /*
   * MODULE 12 — FOUR FIGURES OF INSTRUCTIONS 9/2026 THAT THIS MODULE READS. Each is read by one
   * screen, which shows the article beside it; none of them blocks anything.
   */
  {
    code: "ANNUAL_TRAINING_HOURS_MIN",
    owner: "PROVIDER",
    kind: "HOURS",
    name: "Training hours a year, at least, for the natural broker, the insurance-business manager and each practitioner",
    article: "المادة ١٥/ل",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "15",
    note:
      "«بما لا يقل عن (15) ساعة سنوياً». Read by the training register of module 12 item 7, " +
      "which counts a calendar year, declares a shortfall and blocks nothing.",
  },
  {
    code: "FINAL_ACCOUNTS_DUE_MONTHS_AFTER_YEAR_END",
    owner: "PROVIDER",
    kind: "MONTHS",
    name: "Months, at most, after the end of the financial year within which the audited final accounts are given to the Central Bank",
    article: "المادة ١٨/أ/١",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "4",
    note:
      "«خلال مدة لا تتجاوز أربع أشهر من نهاية السنة المالية». Read by the yearly submissions " +
      "screen of module 12 item 8 to show a due date from the year end the OFFICE enters.",
  },
  {
    code: "INSURER_RENEWAL_NOTICE_MIN_DAYS",
    owner: "PROVIDER",
    kind: "CALENDAR_DAYS",
    name: "Days, at least, before a contract ends by which the insurer tells the broker of the renewal notice",
    article: "المادة ١٩/أ/٦",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "45",
    note:
      "«قبل خمسة وأربعين يوم على الأقل من تاريخ انتهاء عقد التأمين». The INSURER's duty. Read by " +
      "module 12 item 12 to say how many days before the end a notice arrived.",
  },
  {
    code: "LICENSED_LINE_IDLE_MONTHS",
    owner: "PROVIDER",
    kind: "MONTHS",
    name: "Months without business in a licensed insurance line after which art. 21/أ/10 applies",
    article: "المادة ٢١/أ/١٠",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "12",
    note:
      "«لم يمارس أعماله في فروع التأمين المرخص له بها أو أي منها لمدة سنة أو أكثر». The article " +
      "says a year; stored as twelve months. Read by module 12 item 11, which alerts and blocks nothing.",
  },
  {
    code: "MIN_INSURERS_PER_YEAR",
    owner: "PROVIDER",
    kind: "COUNT",
    name: "Insurance companies dealt with in a year below which the broker states its reasons",
    article: "المادة ١٥/م",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "3",
    note:
      "«وإذا قل عدد الشركات التي يتعامل معها عن ثلاث شركات خلال العام». Read by module 12 item 10, " +
      "which asks the office for its reasons and blocks nothing. Not the three of art. 15/د, which " +
      "counts the companies ONE request reaches.",
  },
  /*
   * MODULE 18 — RENEWAL. The law's own dates, kept apart from the office's window (which is a
   * durations row and a per-line table). Changing the office's window moves none of these.
   */
  {
    /*
     * The register already had a PLACE for this figure (`STATUTORY_DEADLINE_PLACES`, since
     * 22 December) and nothing computed it. It is counted BACKWARDS from the policy's end.
     */
    code: "RENEWAL_INTENT_NOTICE_TO_CUSTOMER",
    owner: "PROVIDER",
    kind: "MONTHS",
    name: "Months, at least, before a contract ends by which the customer is told the insurer wishes to renew",
    article: "المادة ١٥/ن",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "1",
    note:
      "«قبل شهر على الأقل من تاريخ انتهاء عقد التأمين». The BROKER's duty. Read by module 18 " +
      "item 3: the last day is the policy's end less this many months, and it blocks nothing.",
  },
  {
    code: "GROUP_MEDICAL_RENEWAL_EXEMPTION_MAX_YEARS",
    owner: "PROVIDER",
    kind: "YEARS",
    name: "Consecutive years, at most, a group medical renewal is exempt from three quotations",
    article: "المادة ١٥/د/٢",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "3",
    note:
      "«ولمدة لا تزيد على ثلاث سنوات متتالية». Read by module 18 item 7, which counts the years " +
      "only along an unbroken chain of renewals and says so where the chain is broken.",
  },
  {
    code: "RENEWAL_REQUEST_MIN_DAYS_BEFORE_END",
    owner: "PROVIDER",
    kind: "CALENDAR_DAYS",
    name: "Days, at least, before a contract ends by which the renewal request is made",
    article: "المادة ٢٩/ج",
    instrument: CONTRACTS_LAW,
    printedPage: null,
    sourceReference:
      "الجريدة الرسمية، العدد 6048، بتاريخ 6/5/2026؛ يبدأ القانون في الصفحة 1878. " +
      "صفحة المادة 29 نفسها لم تُسجَّل. " +
      "يُعمل بالقانون بعد تسعين يوماً من تاريخ نشره (المادة 1)، أي من 4/8/2026.",
    effectiveFrom: "2026-08-04",
    value: "30",
    note:
      "المادة 29/ج كما في قراءتنا: الطلب «قبل (٣٠) ثلاثين يوماً من انتهاء المدّة». Calendar days. " +
      "Read by module 18 item 6; a request made later is shown as outside the article and nothing is deemed.",
  },
  {
    code: "RENEWAL_DEEMED_ACCEPTANCE_CALENDAR_DAYS",
    owner: "PROVIDER",
    kind: "CALENDAR_DAYS",
    name: "Days after the insurer receives a renewal request within which an unrefused request is deemed accepted",
    article: "المادة ٢٩/ج",
    instrument: CONTRACTS_LAW,
    printedPage: null,
    sourceReference:
      "الجريدة الرسمية، العدد 6048، بتاريخ 6/5/2026؛ يبدأ القانون في الصفحة 1878. " +
      "صفحة المادة 29 نفسها لم تُسجَّل. " +
      "يُعمل بالقانون بعد تسعين يوماً من تاريخ نشره (المادة 1)، أي من 4/8/2026.",
    effectiveFrom: "2026-08-04",
    value: "15",
    note:
      "المادة 29/ج كما في قراءتنا: «خلال مدّة (١٥) خمسةَ عشرَ يوماً من تاريخ تبلُّغه له، يُعتبر " +
      "الطلبُ مقبولاً حكماً، ما لم يتمّ الاتفاقُ على خلاف ذلك». Calendar days, counted from the day the " +
      "INSURER received the request. The state it produces is shown with its article and issues nothing.",
  },
  /*
   * MODULE 16 — STAFF. The ladders of arts. 6 and 7, the exam of art. 9/ج and the three clocks
   * of art. 22/ج. Read by `modules/staff`; ⛔ none of them blocks anything.
   */
  {
    code: "VACANCY_CBJ_NOTICE_MAX_DAYS",
    owner: "PROVIDER",
    kind: "CALENDAR_DAYS",
    name: "Days, at most, after a post falls vacant within which the Central Bank is told",
    article: "المادة ٢٢/ج",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "14",
    note: "«إعلام البنك المركزي خلال مدة لا تتجاوز أسبوعين». Read by the vacancy clocks of module 16.",
  },
  {
    code: "VACANCY_FILL_MAX_DAYS",
    owner: "PROVIDER",
    kind: "CALENDAR_DAYS",
    name: "Days, at most, within which the vacant post of the manager or a practitioner is filled",
    article: "المادة ٢٢/ج",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "60",
    note: "«خلال ستين يوماً من تاريخ شغوره». Read by the vacancy clocks of module 16.",
  },
  {
    code: "VACANCY_EXTENSION_MAX_DAYS",
    owner: "PROVIDER",
    kind: "CALENDAR_DAYS",
    name: "Days, at most, of the one extension the Central Bank may approve",
    article: "المادة ٢٢/ج",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "30",
    note: "«تمديد هذه المهلة لمدة لا تتجاوز ثلاثين يوماً ولمرة واحدة فقط».",
  },
  {
    code: "FITNESS_MANAGER_TECHNICAL_YEARS_DEGREE",
    owner: "PROVIDER",
    kind: "YEARS",
    name: "Years of technical work asked of a manager or natural broker with a first degree or a professional certificate",
    article: "المادة ٦/أ/١",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "7",
    note: "«لمدة لا تقل عن سبع سنوات».",
  },
  {
    code: "FITNESS_MANAGER_DEPUTY_YEARS_DEGREE",
    owner: "PROVIDER",
    kind: "YEARS",
    name: "Years as deputy or technical department manager asked of a manager or natural broker with a first degree or a professional certificate",
    article: "المادة ٦/أ/١",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "2",
    note: "«لمدة لا تقل عن سنتين».",
  },
  {
    code: "FITNESS_MANAGER_TECHNICAL_YEARS_POSTGRADUATE",
    owner: "PROVIDER",
    kind: "YEARS",
    name: "Years of technical work asked of a manager or natural broker with a master's degree or a doctorate",
    article: "المادة ٦/أ/٢",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "5",
    note: "«لمدة لا تقل عن خمس سنوات».",
  },
  {
    code: "FITNESS_MANAGER_TECHNICAL_YEARS_SECONDARY",
    owner: "PROVIDER",
    kind: "YEARS",
    name: "Years of technical work asked of a manager or natural broker with secondary school",
    article: "المادة ٦/أ/٣",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "10",
    note: "«لمدة لا تقل عن عشر سنوات».",
  },
  {
    code: "FITNESS_MANAGER_DEPUTY_YEARS_SECONDARY",
    owner: "PROVIDER",
    kind: "YEARS",
    name: "Years as deputy or technical department manager asked of a manager or natural broker with secondary school",
    article: "المادة ٦/أ/٣",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "5",
    note: "«لمدة لا تقل عن خمس سنوات».",
  },
  {
    code: "FITNESS_PRACTITIONER_TECHNICAL_YEARS_DEGREE",
    owner: "PROVIDER",
    kind: "YEARS",
    name: "Years of technical work asked of a practitioner with a first degree or a professional certificate",
    article: "المادة ٧/أ/١",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "3",
    note: "«لمدة لا تقل عن ثلاث سنوات».",
  },
  {
    code: "FITNESS_PRACTITIONER_TECHNICAL_YEARS_POSTGRADUATE",
    owner: "PROVIDER",
    kind: "YEARS",
    name: "Years of technical work asked of a practitioner with a master's degree or a doctorate",
    article: "المادة ٧/أ/٢",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "1",
    note: "«لمدة سنة».",
  },
  {
    code: "FITNESS_PRACTITIONER_TECHNICAL_YEARS_SECONDARY",
    owner: "PROVIDER",
    kind: "YEARS",
    name: "Years of technical work asked of a practitioner with secondary school",
    article: "المادة ٧/أ/٣",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "6",
    note: "«لمدة لا تقل عن ستة سنوات».",
  },
  {
    code: "FITNESS_INTERRUPTION_YEARS",
    owner: "PROVIDER",
    kind: "YEARS",
    name: "Years away from insurance work beyond which specialised courses are asked for",
    article: "المادة ٦/ج و٧/ج",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "2",
    note: "«في حال انقطاعه ... لمدة تزيد عن سنتين».",
  },
  {
    code: "FITNESS_RETRAINING_HOURS_MIN",
    owner: "PROVIDER",
    kind: "HOURS",
    name: "Hours of specialised courses asked for after an interruption",
    article: "المادة ٦/ج و٧/ج",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "15",
    note: "«لا تقل مدتها عن خمسة عشر ساعة» (٦/ج) و«خمس عشرة ساعة» (٧/ج).",
  },
  {
    code: "EXAM_RETAKES_MAX",
    owner: "PROVIDER",
    kind: "COUNT",
    name: "Times the exam may be sat again after a failure",
    article: "المادة ٩/ج",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "2",
    note: "«اعادة الامتحان بحد أقصى مرتين».",
  },
  {
    code: "EXAM_RETAKE_WINDOW_MONTHS",
    owner: "PROVIDER",
    kind: "MONTHS",
    name: "Months from the application within which the exam may be sat again",
    article: "المادة ٩/ج",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "6",
    note: "«خلال ستة أشهر من تاريخ تقديم الطلب».",
  },
  {
    code: "EXAM_REAPPLY_WAIT_MONTHS",
    owner: "PROVIDER",
    kind: "MONTHS",
    name: "Months before a new application after the last failure",
    article: "المادة ٩/ج",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "12",
    note: "«لا يجوز التقدم بطلب جديد إلا بعد مضي سنة». Stored as twelve months.",
  },
  {
    code: "EXAM_REAPPLY_COURSE_HOURS_MIN",
    owner: "PROVIDER",
    kind: "HOURS",
    name: "Hours of specialised courses proved with a new application after failing the exam",
    article: "المادة ٩/ج",
    instrument: INSTR,
    printedPage: null,
    sourceReference:
      "نصّ المادة منقول في docs/legal/cbj-instructions-9-2026-source-text.md. " +
      "الصفحة المطبوعة لم تُقرأ عن صورة الصفحة، فتُركت فارغة ولم تُخمَّن.",
    value: "15",
    note: "«لا تقل مدتها عن خمس عشرة ساعة».",
  },
  /*
   * MODULE 15 ITEM 9 — THE AML INSTRUCTIONS' FIGURES, SHOWN AND NEVER EDITED BY AN OFFICE.
   *
   * ⚠️ `effectiveFrom` IS THE GAZETTE'S PUBLICATION DATE, AND THE ROW SAYS SO. The sentence that
   * states when the instructions take effect is cut in the extraction («ويعمل بها» and nothing
   * after it), in the 2016 text and in the 2018 amendment alike. Module 19 corrected exactly
   * this confusion once (a law's start is not its publication), so it is recorded as a question
   * for the owner and not presented as the start of the obligation.
   *
   * ⛔ LEFT OUT, BY NAME: art. 8/و's ten per cent — its comparison sign is damaged in the
   * extraction («تزيد/تقل» cannot be told apart), and a threshold whose direction is unknown is
   * not a figure. And art. 12/ج/2 cites «البندين (6) و(7)» of a paragraph that holds five items,
   * so nothing is built on that citation.
   */
  {
    code: "AML_CDD_TRIGGER_CASES_COUNT",
    owner: "PROVIDER",
    kind: "COUNT",
    name: "Cases in which customer due diligence is taken",
    article: "المادة ٤",
    instrument: AML_INSTR,
    printedPage: null,
    sourceReference: AML_SOURCE_2016,
    effectiveFrom: "2016-07-17",
    value: "4",
    note:
      "«على الشركة اتخاذ إجراءات العناية الواجبة بشأن العميل في الحالات التالية:» " +
      "(أ) «قبل وأثناء نشوء العلاقة التأمينية.» " +
      "(ب) «الاشتباه بوجود عملية تأمينية مرتبطة بغسل أموال أو بتمويل الإرهاب بغض النظر عن قيمتها.» " +
      "(ج) «الشك في دقة أو كفاية البيانات التي تم الحصول عليها مسبقاً بخصوص تحديد هوية العملاء.» " +
      "(د) «عند إجراء تغيير جوهري على وثيقة التأمين.»",
  },
  {
    code: "AML_SIMPLIFIED_CDD_LIFE_ANNUAL_PREMIUM_MAX_JOD",
    owner: "PROVIDER",
    kind: "MONEY_JOD",
    name: "Annual premium of a life policy up to which simplified due diligence is allowed",
    article: "المادة ١٢/أ/٣",
    instrument: AML_INSTR,
    printedPage: null,
    sourceReference: AML_SOURCE_2016,
    effectiveFrom: "2016-07-17",
    value: "1000",
    note: "«وثيقة التأمين على الحياة التي لا يتجاوز قسطها السنوي مبلغ (1000) دينار»",
  },
  {
    code: "AML_SIMPLIFIED_CDD_LIFE_SINGLE_PREMIUM_MAX_JOD",
    owner: "PROVIDER",
    kind: "MONEY_JOD",
    name: "Single premium of a life policy up to which simplified due diligence is allowed",
    article: "المادة ١٢/أ/٣",
    instrument: AML_INSTR,
    printedPage: null,
    sourceReference: AML_SOURCE_2016,
    effectiveFrom: "2016-07-17",
    value: "2000",
    note: "«أو التي لا يتجاوز قسطها الواحد مبلغ (2000) دينار»",
  },
  {
    code: "AML_SIMPLIFIED_CDD_GENERAL_PREMIUM_MAX_JOD",
    owner: "PROVIDER",
    kind: "MONEY_JOD",
    name: "Premium of a general insurance policy up to which simplified due diligence is allowed",
    article: "المادة ١٢/أ/٤",
    instrument: AML_INSTR,
    printedPage: null,
    sourceReference: AML_SOURCE_2016,
    effectiveFrom: "2016-07-17",
    value: "3000",
    note: "«وثيقة التأمينات العامة التي لا يتجاوز قسطها الواحد أو مجموع قسطها السنوي مبلغ (3000) دينار»",
  },
  {
    // Added by the 2018 amendment; read by the risk-rating review of module 15 item 10. The
    // `note` is the article's own sentence and nothing else — an office is SHOWN it.
    code: "AML_RISK_RATING_REVIEW_MAX_YEARS",
    owner: "PROVIDER",
    kind: "YEARS",
    name: "Years, at most, between two reviews of a risk rating",
    article: "المادة ١٣/أ/٢",
    instrument: AML_INSTR,
    printedPage: null,
    sourceReference: AML_SOURCE_2018,
    effectiveFrom: "2018-07-16",
    value: "2",
    note:
      "«وعلى أن يتم مراجعة تصنيف درجة تلك المخاطر وتحديثها كل سنتين على الأكثر أو في حال حدوث " +
      "تغييرات تستدعي ذلك وعلى أن يتم توثيق آخر تحديث»",
  },
  {
    code: "BREACH_NOTICE_PEOPLE_HOURS",
    owner: "PROVIDER",
    kind: "HOURS",
    name: "Hours from the discovery of a breach within which the people concerned are told",
    article: null,
    instrument: PDPL,
    printedPage: null,
    sourceReference: PDPL_SESSION_SOURCE,
    effectiveFrom: "2024-03-17",
    value: "24",
    note: "«إبلاغ الأشخاص المعنيين خلال (24) ساعة من اكتشاف عملية الإخلال»",
  },
  {
    code: "BREACH_NOTICE_UNIT_HOURS",
    owner: "PROVIDER",
    kind: "HOURS",
    name: "Hours from the discovery of a breach within which the Unit is told",
    article: null,
    instrument: PDPL,
    printedPage: null,
    sourceReference: PDPL_SESSION_SOURCE,
    effectiveFrom: "2024-03-17",
    value: "72",
    note: "«إبلاغ الوحدة خلال (72) ساعة من اكتشاف عملية الإخلال»",
  },
  {
    code: "FORMER_AGENT_BAR_DAYS",
    owner: "PROVIDER",
    kind: "CALENDAR_DAYS",
    name: "Days a former agent is barred",
    article: "المادة ٢٢/م",
    instrument: INSTR,
    printedPage: 29,
    value: "30",
    note: "Read as ٣٠ يوماً on the page image.",
  },

  // ── THE THREE THE CENTRAL BANK HAS NOT ISSUED ────────────────────────────────────────────────
  //
  // 🔴 OWNER DECISION 138 — THESE THREE GET A SCREEN IN MODULE 1, AND IT IS NOT BUILT.
  //
  // «القيم الثلاث التي لم يصدرها البنك المركزي يُدخلها المكتب من شاشة واحدة في مديول ١، والنظام
  // ينبّه المكتب بكل ما عليه أن يعبّيه أو يقرّره بيده قبل أن يبدأ العمل.»
  //
  // Her ruling rests on a measurement that is still true: the table and the server door are
  // already built — this catalogue, `POST /legal-values`, and `legal-value.declare` — so what
  // is missing is one screen, not a subsystem. ⛔ COPY ONLY in this batch, by her own
  // instruction; nothing here changes.
  //
  // Its second half is the part that will be easy to forget: the screen also OWES A REMINDER
  // listing everything the office must fill or decide before it starts work — these three AND
  // the durations of decision 137. ⚠️ It «ينبّه ولا يمنع» (decision 126): the office works
  // before it has filled them, which is exactly what makes an empty value DORMANT below
  // rather than blocking.
  //
  // Decision 123's third form: the instrument DEFERS these to a ruling that does not exist, so
  // they are the office's to supply, with its own reference and date, under its own permission.
  // They ship with their SHAPE and their GUARDS and NO VALUE, and an empty field is DORMANT —
  // criterion 6: no exemption rests on it, nothing is refused because of it, and no alert is
  // built on it.
  {
    code: "COMMISSION_BASIS_AND_CEILING",
    owner: "OFFICE",
    kind: "TEXT_LIST",
    name: "Commission bases and ceilings",
    article: "المادة ٢٢/ز",
    instrument: INSTR,
    printedPage: null,
    value: null,
    note:
      "Deferred by the instrument to a Central Bank decision. Not issued as at 2026-11-11, so no " +
      "row exists and none may be invented — the commission module reads this when it is built.",
  },
  {
    code: "PROFESSIONAL_INDEMNITY_CONDITIONS",
    owner: "OFFICE",
    kind: "TEXT_LIST",
    name: "Professional indemnity cover conditions",
    article: "المادة ١٠/أ/٤",
    instrument: INSTR,
    printedPage: null,
    value: null,
    note:
      "Deferred to a Central Bank decision, not issued as at 2026-11-11. `ProfessionalIndemnityPolicy` " +
      "exists and is not a singleton (a renewal is a new row); what is missing is the required " +
      "conditions, not the record.",
  },
  {
    code: "DEFINED_BENEFIT_CONTRACT_LIST",
    owner: "OFFICE",
    kind: "TEXT_LIST",
    name: "Contracts with defined benefits and coverages",
    article: "المادة ٢/أ",
    instrument: INSTR,
    printedPage: null,
    value: null,
    note:
      "Deferred to a Central Bank decision, not issued as at 2026-11-11. It is art. 15/d's THIRD " +
      "exemption, which is why that exemption cannot be system-tagged: the list it depends on has " +
      "no value, and a dormant field tags nothing.",
  },
  /*
   * 🔴 OWNER DECISION 138 — THE SERVICE DEADLINES BELONG ON THIS LIST, message 73 row 16.
   *
   * An office looking at «أرقام يقرّرها مكتبك» is asking which numbers are ITS to decide, and
   * until now the deadlines were not among them — they lived on `/sla-policies` and nothing
   * connected the two. Decision 137 settled that a duration no article states is the office's;
   * decision 138 puts it where an office looks for exactly that.
   *
   * ⛔ NO ARTICLE AND NO INSTRUMENT, which is the entry's whole content rather than a missing
   * field: the other three are deferred BY the instrument and name the article that defers them,
   * and this one is the office's precisely because no article states it. ⚠️ Measured — of the
   * twenty shipped durations, twelve are classified regulatory and NOT ONE cites a statute.
   *
   * ⛔ AND `value` STAYS NULL. The figures live in `SlaPolicy`, one row per deadline, and copying
   * any of them here would be a second home for a number the durations screen owns — free to
   * disagree the first time somebody changes one.
   */
  {
    code: "SERVICE_DEADLINE_DURATIONS",
    owner: "OFFICE",
    kind: "TEXT_LIST",
    name: "Service deadlines your office sets",
    article: null,
    instrument: null,
    printedPage: null,
    value: null,
    note:
      "Owner decisions 137 and 138. Every deadline no legal article states is an internal " +
      "standard this office sets and changes, on /sla-policies. Listed here because that is " +
      "where an office looks for the numbers that are its own; the figures themselves stay in " +
      "SlaPolicy, one row per deadline, so there is no second home for them.",
  },
];

/** The codes WE seed — every PROVIDER-owned entry, which is every entry carrying a value. */
export const PROVIDER_LEGAL_VALUES: LegalValueCatalogueEntry[] =
  LEGAL_VALUES.filter((v) => v.owner === "PROVIDER");

/** The codes the OFFICE supplies. Declared so the system knows the code exists and is dormant —
 *  which is a different statement from the code not existing, and the one a reader needs. */
export const OFFICE_SUPPLIED_LEGAL_VALUES: LegalValueCatalogueEntry[] =
  LEGAL_VALUES.filter((v) => v.owner === "OFFICE");

/**
 * 🔴 THE ONE RECORDED CORRECTION OF A START DATE — see the row's own comment above. The seed
 * marks a row of `code` that still starts on `wrongEffectiveFrom` as CORRECTED and writes the
 * catalogue's row in its place, pointing back. Exported so the seed, the parity spec and the api
 * test all name the same two days.
 */
export const DEEMED_ACCEPTANCE_START_CORRECTION = {
  code: "INSURANCE_APPLICATION_DEEMED_ACCEPTANCE_WORKING_DAYS",
  /** The Gazette's date — the day of publication. Never the day the law applied. */
  wrongEffectiveFrom: "2026-05-06",
  /** Article 1: ninety days after publication. */
  rightEffectiveFrom: "2026-08-04",
} as const;
