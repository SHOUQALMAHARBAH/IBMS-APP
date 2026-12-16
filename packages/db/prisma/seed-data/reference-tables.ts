/**
 * Module 0-ب item (c) — the eight PROVIDER-MAINTAINED reference tables.
 *
 * ## Why these eight are tables and the other four are enums
 *
 * The owner's test, and it is NOT "closed set versus open set":
 *
 *   > Does any code path branch on the value? If the code branches on it, it stays an enum,
 *   > because a new row would create a state no code path handles — and that failure is silent.
 *   > If the code only displays, stores and filters it, it becomes a seeded table, because it
 *   > will grow without us and every growth must not require a release.
 *
 * Nothing branches on a bank, a city, a country, a currency, a licensing authority, a rating
 * agency, a legal form or a business model. They are stored, displayed and filtered. A new bank
 * opens in Jordan and nobody should wait for a deploy.
 *
 * And the referential-integrity half of the field dictionary's note R17 is satisfied either way —
 * the owner's words: *"an FK to a seeded row is a stronger guarantee than a string compared
 * against an enum, not a weaker one."*
 *
 * ## PLATFORM-scoped, every one
 *
 * An office adds no bank and no city. That is the whole difference from `OfficeInsuranceLine`,
 * where an office's own vocabulary IS genuinely its own. These are maintained by the provider, so
 * they carry no `organizationId` and are not in `TENANT_SCOPED_MODELS`.
 *
 * ## The shape is `InsuranceLine`'s, deliberately
 *
 * `code @unique`, `nameEn`, `nameAr`, `displayOrder` — so module 1's legal-values table becomes the
 * ninth of the same family rather than a second pattern. Upserted on `code`, never on the uuid:
 * each database generates its own ids, so a re-seed recognises a row by the one value stable
 * across all of them. `displayOrder` comes from the array index, so reordering a list here
 * reorders every picker and nothing else.
 *
 * ## "A seed row that is a placeholder is worse than a short list"
 *
 * The owner's instruction, and it is why there is no `OTHER`, no `TBD` and no padding below. Every
 * row names a real thing. Where a list is genuinely incomplete it says so in its own comment
 * rather than inventing a filler row — and because these are tables, the cure is a row rather than
 * a release.
 */

export interface ReferenceSeed {
  code: string;
  nameEn: string;
  nameAr: string;
  /**
   * Arabic explanation of what this value MEANS. REQUIRED ON EVERY ROW OF ALL EIGHT since migration
   * `20261130100000_value_descriptions` — each list carries its own `*_description_required` CHECK,
   * enforced by the database rather than by this type, because a convention is satisfied by the seed
   * and then broken by the first row added through a screen.
   *
   * ## BOTH OF THE OWNER'S POSITIONS, BECAUSE SHE REVERSED HERSELF AND BOTH ARGUMENTS ARE GOOD
   *
   * Item (c), requiring it on `LegalForm` and `BusinessModel` alone: "a city, a bank and a country
   * are satisfied by their Arabic name — the name IS the Arabic, and a description there would only
   * restate it, which trains people to stop reading descriptions at exactly the point where one
   * matters."
   *
   * 2026-10-15, requiring it everywhere: "where a value carries no consequence, the description says
   * so. A person who believes his choice changes the system's behaviour, and later finds it does not,
   * stops trusting every list after it."
   *
   * The second does not contradict the first so much as answer it — a restatement IS the failure she
   * named, and a DISCLAIMER is not a restatement. `reference-tables.spec.ts` holds the split that
   * follows: five lists explain a rule, three must contain the clause «لا يترتّب».
   *
   * ## THE FOUR ENUMS ARE NOT HERE, AND THE FILE THIS ONCE NAMED NEVER HELD THEM
   *
   * This comment used to say their Arabic "lives in `apps/web/lib/i18n/translations/enums.ts`".
   * MEASURED FALSE — that file mentions neither `BrokerageKind` nor `IntegrationMethod`, and never
   * did. The owner's decision of 2026-10-15 gave each of the four a `<Enum>Description` table whose
   * `member` column IS the enum type, over i18n keys, on the ground that "keys nothing renders is the
   * shape the enforcement inventory exists to reject". The text is in `seed-data/enum-descriptions.ts`.
   */
  descriptionAr?: string;
}

/**
 * Countries. Jordan alone, and that is "minimal and real" rather than an oversight.
 *
 * A foreign country IS representable — art. 10/a/1/b contemplates a branch of a foreign company,
 * and an insurer may be foreign — but seeding a world list would be padding, and the provider adds
 * the one it needs as a row. That is precisely what makes this a table.
 */
/*
 * 🔴 THE COUNTRIES MOVED — `./countries.generated.ts`, message 74 row 7f.
 *
 * This list held ONE row, Jordan, and row 7f is «complete from ISO 3166-1 with Arabic names;
 * Jordan alone is not it». The 249 are DERIVED rather than typed: see
 * `generate-countries.mjs` for where CLDR's Arabic comes from and how the set is cut down
 * from ICU's 280 two-letter regions.
 *
 * ⛔ AND THE ONE-ROW LIST IS DELETED RATHER THAN LEFT HERE. `reference-tables.spec.ts`
 * reads these exports and enforces the description rules over them, so a `COUNTRIES` the
 * seed no longer uses would be a list under test that ships nowhere — a spec green about a
 * table it is not describing, which is this message's own premise.
 */

/**
 * Jordan's twelve governorates, by their capitals — the administrative division an address is
 * actually recorded against. Ordered as the Department of Statistics orders them: the three
 * northern, then central, then southern.
 */
export const CITIES: ReferenceSeed[] = [
  {
    code: "AMMAN",
    nameEn: "Amman",
    nameAr: "عمّان",
    descriptionAr: "العاصمة. بيانُ عنوانٍ يُسجَّل ولا يترتّب عليه حكم.",
  },
  {
    code: "IRBID",
    nameEn: "Irbid",
    nameAr: "إربد",
    descriptionAr:
      "إحدى محافظات الشمال. بيانُ عنوانٍ يُسجَّل ولا يترتّب عليه حكم.",
  },
  {
    code: "ZARQA",
    nameEn: "Zarqa",
    nameAr: "الزرقاء",
    descriptionAr:
      "إحدى محافظات الوسط. بيانُ عنوانٍ يُسجَّل ولا يترتّب عليه حكم.",
  },
  {
    code: "BALQA",
    nameEn: "Balqa (Salt)",
    nameAr: "البلقاء (السلط)",
    descriptionAr:
      "محافظةُ البلقاء ومركزُها السلط. بيانُ عنوانٍ يُسجَّل ولا يترتّب عليه حكم.",
  },
  {
    code: "MAFRAQ",
    nameEn: "Mafraq",
    nameAr: "المفرق",
    descriptionAr:
      "إحدى محافظات الشمال. بيانُ عنوانٍ يُسجَّل ولا يترتّب عليه حكم.",
  },
  {
    code: "JERASH",
    nameEn: "Jerash",
    nameAr: "جرش",
    descriptionAr:
      "إحدى محافظات الشمال. بيانُ عنوانٍ يُسجَّل ولا يترتّب عليه حكم.",
  },
  {
    code: "AJLOUN",
    nameEn: "Ajloun",
    nameAr: "عجلون",
    descriptionAr:
      "إحدى محافظات الشمال. بيانُ عنوانٍ يُسجَّل ولا يترتّب عليه حكم.",
  },
  {
    code: "MADABA",
    nameEn: "Madaba",
    nameAr: "مادبا",
    descriptionAr:
      "إحدى محافظات الوسط. بيانُ عنوانٍ يُسجَّل ولا يترتّب عليه حكم.",
  },
  {
    code: "KARAK",
    nameEn: "Karak",
    nameAr: "الكرك",
    descriptionAr:
      "إحدى محافظات الجنوب. بيانُ عنوانٍ يُسجَّل ولا يترتّب عليه حكم.",
  },
  {
    code: "TAFILAH",
    nameEn: "Tafilah",
    nameAr: "الطفيلة",
    descriptionAr:
      "إحدى محافظات الجنوب. بيانُ عنوانٍ يُسجَّل ولا يترتّب عليه حكم.",
  },
  {
    code: "MAAN",
    nameEn: "Ma'an",
    nameAr: "معان",
    descriptionAr:
      "إحدى محافظات الجنوب. بيانُ عنوانٍ يُسجَّل ولا يترتّب عليه حكم.",
  },
  {
    code: "AQABA",
    nameEn: "Aqaba",
    nameAr: "العقبة",
    descriptionAr:
      "محافظةُ العقبة، وهي المنفذُ البحريُّ للمملكة. بيانُ عنوانٍ يُسجَّل ولا يترتّب عليه حكم.",
  },
];

/**
 * Jordanian licensed banks.
 *
 * ## THE LIMIT OF THIS LIST, STATED RATHER THAN IMPLIED
 *
 * These are the Jordanian banks operating in the Kingdom as known at the time of writing. It is
 * NOT transcribed from a CBJ register that this repository holds — no such file is in the repo —
 * so treat it as a working list to be checked against the Central Bank's published register, not
 * as an authority.
 *
 * That is survivable precisely because this is a table: a bank missing here is a row the provider
 * adds, and a bank that merges or closes is a row the provider edits. Had this been an enum, every
 * one of those would be a release, which is the whole argument for the shape.
 *
 * Branches of foreign banks operating in Jordan are deliberately omitted rather than half-listed.
 */
export const BANKS: ReferenceSeed[] = [
  {
    code: "ARAB_BANK",
    nameEn: "Arab Bank",
    nameAr: "البنك العربي",
    descriptionAr:
      "بنكٌ عاملٌ في المملكة. يُختار في بيانات حساب المكتب أو في الكفالة البنكية، ولا يترتّب على اختياره حكم.",
  },
  {
    code: "HOUSING_BANK",
    nameEn: "Housing Bank for Trade and Finance",
    nameAr: "بنك الإسكان للتجارة والتمويل",
    descriptionAr:
      "بنكٌ عاملٌ في المملكة. يُختار في بيانات حساب المكتب أو في الكفالة البنكية، ولا يترتّب على اختياره حكم.",
  },
  {
    code: "BANK_OF_JORDAN",
    nameEn: "Bank of Jordan",
    nameAr: "بنك الأردن",
    descriptionAr:
      "بنكٌ عاملٌ في المملكة. يُختار في بيانات حساب المكتب أو في الكفالة البنكية، ولا يترتّب على اختياره حكم.",
  },
  {
    code: "JORDAN_AHLI_BANK",
    nameEn: "Jordan Ahli Bank",
    nameAr: "البنك الأهلي الأردني",
    descriptionAr:
      "بنكٌ عاملٌ في المملكة. يُختار في بيانات حساب المكتب أو في الكفالة البنكية، ولا يترتّب على اختياره حكم.",
  },
  {
    code: "CAIRO_AMMAN_BANK",
    nameEn: "Cairo Amman Bank",
    nameAr: "بنك القاهرة عمّان",
    descriptionAr:
      "بنكٌ عاملٌ في المملكة. يُختار في بيانات حساب المكتب أو في الكفالة البنكية، ولا يترتّب على اختياره حكم.",
  },
  {
    code: "JORDAN_KUWAIT_BANK",
    nameEn: "Jordan Kuwait Bank",
    nameAr: "البنك الأردني الكويتي",
    descriptionAr:
      "بنكٌ عاملٌ في المملكة. يُختار في بيانات حساب المكتب أو في الكفالة البنكية، ولا يترتّب على اختياره حكم.",
  },
  {
    code: "BANK_AL_ETIHAD",
    nameEn: "Bank al Etihad",
    nameAr: "بنك الاتحاد",
    descriptionAr:
      "بنكٌ عاملٌ في المملكة. يُختار في بيانات حساب المكتب أو في الكفالة البنكية، ولا يترتّب على اختياره حكم.",
  },
  {
    code: "CAPITAL_BANK",
    nameEn: "Capital Bank of Jordan",
    nameAr: "كابيتال بنك",
    descriptionAr:
      "بنكٌ عاملٌ في المملكة. يُختار في بيانات حساب المكتب أو في الكفالة البنكية، ولا يترتّب على اختياره حكم.",
  },
  {
    code: "ARAB_JORDAN_INVESTMENT_BANK",
    nameEn: "Arab Jordan Investment Bank",
    nameAr: "بنك الاستثمار العربي الأردني",
    descriptionAr:
      "بنكٌ عاملٌ في المملكة. يُختار في بيانات حساب المكتب أو في الكفالة البنكية، ولا يترتّب على اختياره حكم.",
  },
  {
    code: "INVEST_BANK",
    nameEn: "InvestBank",
    nameAr: "بنك الاستثمار",
    descriptionAr:
      "بنكٌ عاملٌ في المملكة. يُختار في بيانات حساب المكتب أو في الكفالة البنكية، ولا يترتّب على اختياره حكم.",
  },
  {
    code: "ABC_BANK_JORDAN",
    nameEn: "Arab Banking Corporation (Jordan)",
    nameAr: "بنك المؤسسة العربية المصرفية (الأردن)",
    descriptionAr:
      "بنكٌ عاملٌ في المملكة. يُختار في بيانات حساب المكتب أو في الكفالة البنكية، ولا يترتّب على اختياره حكم.",
  },
  // Islamic banks — a separate licence category at the CBJ, and the distinction matters to a
  // takaful-writing office, so they are named rather than folded in.
  {
    code: "JORDAN_ISLAMIC_BANK",
    nameEn: "Jordan Islamic Bank",
    nameAr: "البنك الإسلامي الأردني",
    descriptionAr:
      "بنكٌ عاملٌ في المملكة يعمل وفق أحكام الشريعة. يُختار في بيانات حساب المكتب أو في الكفالة البنكية، ولا يترتّب على اختياره حكم.",
  },
  {
    code: "ISLAMIC_INTERNATIONAL_ARAB_BANK",
    nameEn: "Islamic International Arab Bank",
    nameAr: "البنك العربي الإسلامي الدولي",
    descriptionAr:
      "بنكٌ عاملٌ في المملكة يعمل وفق أحكام الشريعة. يُختار في بيانات حساب المكتب أو في الكفالة البنكية، ولا يترتّب على اختياره حكم.",
  },
  {
    code: "SAFWA_ISLAMIC_BANK",
    nameEn: "Safwa Islamic Bank",
    nameAr: "بنك صفوة الإسلامي",
    descriptionAr:
      "بنكٌ عاملٌ في المملكة يعمل وفق أحكام الشريعة. يُختار في بيانات حساب المكتب أو في الكفالة البنكية، ولا يترتّب على اختياره حكم.",
  },
];

/**
 * Currencies.
 *
 * JOD is the base — `money-decimal-jod` and every `Decimal(18,3)` in this schema exist because the
 * dinar divides into 1000 fils. USD and EUR are seeded beside it because reinsurance placements and
 * some marine and aviation covers are denominated in them, so an office that cannot name them
 * cannot record the business it actually writes.
 *
 * Nothing in this module converts between them, and no rate table exists. The currency is RECORDED,
 * not arithmetic — stated here so nobody reads three rows as a multi-currency capability.
 *
 * ## A NON-JOD VALUE HAS NO CONVERSION PATH, AND NO AMOUNT IN ONE MAY BE COMPARED TO A THRESHOLD
 *
 * Read this before writing any comparison between a stored amount and a legal threshold.
 *
 * EVERY threshold in Instructions No. 9 of 2026 is denominated in Jordanian dinars — the art. 4/a
 * capital slabs (5,000 / 7,500 / 10,000 per type), the 50,000 in art. 13/b/2, and the 2,000 in
 * art. 15/d that exempts a placement from the three-insurer minimum.
 *
 * So an amount recorded in USD or EUR CANNOT be tested against any of them. Comparing 3,000 dollars
 * to 2,000 dinars as bare numbers would have the system reach a REGULATORY CONCLUSION from an
 * invalid comparison — granting the art. 15/d exemption where it does not apply, or refusing it
 * where it does. That is the same class as the provider being reported an unlicensed office: a
 * true-sounding statement produced by comparing the wrong things.
 *
 * Conversion needs two things this system does not hold: a RATE, and the DATE the rate was taken.
 * A rate without its date is useless to an audit two years later.
 *
 * NOT BUILT — module 14. See `docs/deferred-register.md`, which also carries the question that
 * SIZES that work and must be asked at module 14's OPENING rather than during it: whether
 * offices write policies in foreign currency at all. If they do not, this shrinks to a
 * reinsurance reference; either way the answer shapes the build instead of correcting it.
 */
export const CURRENCIES: ReferenceSeed[] = [
  {
    code: "JOD",
    nameEn: "Jordanian Dinar",
    nameAr: "دينار أردني",
    descriptionAr:
      "عملةُ الحدود القانونية كلِّها في تعليمات رقم (٩) لسنة ٢٠٢٦: رأسُ المال والضماناتُ وحدودُ الإعفاء. والمبلغُ بالدينار هو وحدَه ما يصحّ قياسُه بتلك الحدود، فغيرُه يحتاج تحويلاً لا يملكه النظام. وما يُقارِنه النظامُ اليومَ حدٌّ واحدٌ فقط: رأسُ المال المطلوب في المادة (٤/أ). أمّا مبلغُ الكفالة البنكية فيُسجَّل ولا يُفحَص، وحدّا المادتين (١٣/ب/٢) و(١٥/د) غيرُ مُدخَلَين في النظام.",
  },
  {
    code: "USD",
    nameEn: "US Dollar",
    nameAr: "دولار أمريكي",
    descriptionAr:
      "تُسجَّل في الاتفاقيات والمراجع بالعملة الأجنبية. ولا يحمل النظامُ سعرَ صرفٍ بتاريخه، فمبلغٌ بها لا يُقارَن بحدٍّ قانونيٍّ بالدينار ما لم يُحوَّل خارجَ النظام.",
  },
  {
    code: "EUR",
    nameEn: "Euro",
    nameAr: "يورو",
    descriptionAr:
      "تُسجَّل في الاتفاقيات والمراجع بالعملة الأجنبية. وكما في الدولار، لا مسارَ تحويلٍ في النظام، فلا تُقاس بها الحدودُ القانونية.",
  },
];

/**
 * Licensing authorities. One row, because for insurance brokerage in Jordan there is one.
 *
 * The Central Bank of Jordan took over insurance supervision; the field dictionary's own example
 * names it, and Instructions No. 9 of 2026 are issued by it under arts. 82/a and 109/b of Law No.
 * 12 of 2021. A foreign regulator would be a row, added when a foreign-licensed entity is first
 * registered.
 */
export const LICENSING_AUTHORITIES: ReferenceSeed[] = [
  {
    code: "CBJ",
    nameEn: "Central Bank of Jordan",
    nameAr: "البنك المركزي الأردني",
    descriptionAr:
      "الجهةُ التي تُصدر رخصةَ وساطة التأمين في المملكة، وتعليماتُها هي التي يعمل بها هذا النظام. ورخصةٌ صادرةٌ عن جهةٍ أخرى لا تحكمها هذه التعليمات.",
  },
];

/**
 * Credit rating agencies — the four whose ratings an insurer actually quotes. The field
 * dictionary's example is AM Best.
 *
 * Only ever read beside `Insurer.financialStrengthRating`, which stays OFFICE-SCOPED: what it holds
 * is the rating THIS office recorded in discharging its duty of care when selecting an insurer, not
 * a fact about the company. See `docs/decision-insurer-field-split.md`.
 */
export const RATING_AGENCIES: ReferenceSeed[] = [
  {
    code: "AM_BEST",
    nameEn: "AM Best",
    nameAr: "إيه إم بست",
    descriptionAr:
      "وكالةُ تصنيفٍ عالميةٌ متخصّصةٌ في قطاع التأمين. تُذكَر مع تصنيف الملاءة وتاريخِه، فتصنيفٌ بلا جهةٍ أصدرته وبلا تاريخٍ لا يستطيع أحدٌ الرجوعَ إليه.",
  },
  {
    code: "SP_GLOBAL",
    nameEn: "S&P Global Ratings",
    nameAr: "إس آند بي جلوبال للتصنيف",
    descriptionAr:
      "وكالةُ تصنيفٍ عالميةٌ تُصنّف شركاتِ التأمين ضمن ما تُصنّفه. تُذكَر مع التصنيف وتاريخِه، ولا يُقبَل تصنيفٌ بلا جهةٍ وتاريخ.",
  },
  {
    code: "MOODYS",
    nameEn: "Moody's",
    nameAr: "موديز",
    descriptionAr:
      "وكالةُ تصنيفٍ عالمية. تُذكَر مع التصنيف وتاريخِه، لأنّ قراءةَ التصنيف بعد سنتين تحتاج أن تُعرَف جهتُه وزمنُه.",
  },
  {
    code: "FITCH",
    nameEn: "Fitch Ratings",
    nameAr: "فيتش للتصنيف",
    descriptionAr:
      "وكالةُ تصنيفٍ عالمية. تُذكَر مع التصنيف وتاريخِه، فالتصنيفُ وتاريخُه يُسجَّلان معاً ويُمحَيان معاً.",
  },
];

/**
 * Legal forms, from the field dictionary's reference tab — PLUS ONE THE SHEET DOES NOT HAVE.
 *
 * ## `SOLE_ESTABLISHMENT` is added, with its citation, and that is a finding
 *
 * The sheet lists five: public shareholding, private shareholding, limited liability, general
 * partnership, limited partnership. All five are companies.
 *
 * But art. 10/a/1/a of Instructions No. 9 of 2026 requires an applicant licensed as a NATURAL
 * PERSON broker to be registered as a sole establishment (مؤسسة فردية), and `BrokerKind` already
 * has `NATURAL_PERSON` as one of its two values. Seeding the sheet's five alone would make a
 * natural-person broker — half of the kinds this system models — unregisterable, which is the
 * unreachable-precondition shape this project has shipped once already.
 *
 * So it is seeded with the article named. Flagged here rather than slipped in, because it is the
 * one row below that the owner's source document does not contain.
 */
export const LEGAL_FORMS: ReferenceSeed[] = [
  {
    code: "SOLE_ESTABLISHMENT",
    nameEn: "Sole establishment",
    nameAr: "مؤسسة فردية",
    descriptionAr:
      "الشكل القانوني لوسيط التأمين الطبيعي. المادة 10/أ/1/أ من تعليمات رقم (9) لسنة 2026 تشترط تسجيل طالب الترخيص كوسيط تأمين طبيعي كمؤسسة فردية. ولا يجوز لهذا الشكل فتح أكثر من خمسة فروع (المادة 13/ب).",
  },
  {
    /*
     * MODULE 0-ب ITEM (e) — art. 10/a/1/b's SECOND corporate shape, and the dictionary's own list
     * does not carry it.
     *
     * The article accepts a corporate broker registered «كشركةٍ أو فرعٍ لشركةٍ أجنبيةٍ عاملةٍ حسب
     * مقتضى الحال» — as a company OR as a branch of a foreign company operating in the Kingdom. The
     * six forms the dictionary lists are all the first kind, so a foreign company's branch was
     * unregisterable: a precondition nothing could satisfy, which is the § 1.62 shape this project
     * has shipped once already.
     *
     * A SEEDED ROW AND NOT A MIGRATION, which was measured before being instructed: `legalForm` is a
     * reference TABLE (`Organization.legalFormId` -> `LegalForm`), there is no `enum LegalForm`
     * anywhere, and zero `Organization` rows named a legal form at the time. So this reaches both
     * databases through the seed, with no schema change and no `ALTER TYPE`.
     */
    code: "FOREIGN_COMPANY_BRANCH",
    nameEn: "Branch of a foreign company operating in the Kingdom",
    nameAr: "فرع لشركة أجنبية عاملة",
    descriptionAr:
      "شكلٌ قانونيٌّ للوسيط الاعتباري: فرعٌ لشركةٍ أجنبيةٍ عاملةٍ في المملكة. وسندُه المادة (١٠/أ/١/ب) من تعليمات ترخيص وسيط التأمين رقم (٩) لسنة ٢٠٢٦، التي تُوجب أن يكون مقدّمُ طلبِ الترخيص كوسيطٍ اعتباريٍّ مسجَّلاً «كشركةٍ أو فرعٍ لشركةٍ أجنبيةٍ عاملةٍ حسب مقتضى الحال». ولا يُختار هذا الشكلُ لوسيطٍ طبيعيٍّ، لأنّ المادة (١٠/أ/١/أ) تُوجب تسجيلَه مؤسسةً فردية.",
  },
  {
    code: "PUBLIC_SHAREHOLDING",
    nameEn: "Public shareholding company",
    nameAr: "شركة مساهمة عامة",
    descriptionAr:
      "شركة مساهمة عامة. أحد الأشكال الثلاثة التي تجيز لها المادة 13/ب/4 فتح أكثر من خمسة فروع داخل المملكة أو فروع خارجها، بشروط أخرى مجتمعة معها.",
  },
  {
    code: "PRIVATE_SHAREHOLDING",
    nameEn: "Private shareholding company",
    nameAr: "شركة مساهمة خاصة",
    descriptionAr:
      "شركة مساهمة خاصة. أحد الأشكال الثلاثة التي تجيز لها المادة 13/ب/4 فتح أكثر من خمسة فروع داخل المملكة أو فروع خارجها، بشروط أخرى مجتمعة معها.",
  },
  {
    code: "LIMITED_LIABILITY",
    nameEn: "Limited liability company",
    nameAr: "شركة ذات مسؤولية محدودة",
    descriptionAr:
      "شركة ذات مسؤولية محدودة. أحد الأشكال الثلاثة التي تجيز لها المادة 13/ب/4 فتح أكثر من خمسة فروع داخل المملكة أو فروع خارجها، بشروط أخرى مجتمعة معها.",
  },
  {
    code: "GENERAL_PARTNERSHIP",
    nameEn: "General partnership",
    nameAr: "شركة تضامن",
    descriptionAr:
      "شركة تضامن. شكل اعتباري لا تذكره المادة 13/ب/4 ضمن الأشكال المؤهلة لفتح أكثر من خمسة فروع، فلا ينطبق عليه ذلك التوسّع.",
  },
  {
    code: "LIMITED_PARTNERSHIP",
    nameEn: "Limited partnership",
    nameAr: "شركة توصية بسيطة",
    descriptionAr:
      "شركة توصية بسيطة. شكل اعتباري لا تذكره المادة 13/ب/4 ضمن الأشكال المؤهلة لفتح أكثر من خمسة فروع، فلا ينطبق عليه ذلك التوسّع.",
  },
];

/**
 * Business models — conventional and takaful.
 *
 * ## NOTHING MAY BRANCH ON THIS VALUE. That is the design, not an accident.
 *
 * The field dictionary says the business model "affects the wording of quotations and policies and
 * their terminology", which sounds like a branch and by the owner's own rule would make it an enum.
 * The rule is satisfied differently and deliberately here: where terminology differs, the
 * difference lives in TEMPLATE ROWS keyed to the model row — data, not an `if`. A third business
 * model is then a row plus its templates, not a release.
 *
 * If you find yourself writing `if (model === 'TAKAFUL')`, stop: that is the signal the design was
 * lost.
 */
export const BUSINESS_MODELS: ReferenceSeed[] = [
  {
    code: "CONVENTIONAL",
    nameEn: "Conventional insurance",
    nameAr: "تأمين تقليدي",
    descriptionAr:
      "نمط النشاط التقليدي. يحدّد صياغة العروض والوثائق ومصطلحاتها، وتُشتقّ هذه الصياغة من قوالب مرتبطة بهذا السطر — لا من شرط في الشيفرة، حتى يكون إدخال نمط ثالث سطراً وقوالبَ لا إصداراً جديداً.",
  },
  {
    code: "TAKAFUL",
    nameEn: "Takaful insurance",
    nameAr: "تأمين تكافلي",
    descriptionAr:
      "نمط النشاط التكافلي. يحدّد صياغة العروض والوثائق ومصطلحاتها (اشتراك بدل قسط، وفائض بدل ربح)، وتُشتقّ من قوالب مرتبطة بهذا السطر لا من شرط في الشيفرة. قوالب المصطلحات التكافلية لم تُبنَ بعد — انظر سجلّ المؤجَّل.",
  },
];

/*
 * MESSAGE 74 ROW 7b — THE SIZE BANDS A PROSPECT IS CLASSIFIED UNDER.
 *
 * 🔴 THE NAMES ARE HERE AND THE THRESHOLDS ARE NOT, WHICH IS A MEASUREMENT RATHER THAN AN OMISSION.
 *
 * `docs/legal/draft-products-and-contract-forms-2026.md` art. 2/ب:
 *   «يعتمد تعريف كل من المنشأة المتناهية الصغر والمنشأة الصغيرة وفقاً لما جاء في تعميم البنك
 *    المركزي رقم (2513/3/28) تاريخ 2026/2/3 وأي تعميم يحل محله بالخصوص.»
 *
 * The instrument DEFERS the definition to a Central Bank circular, and that circular is not in this
 * repository. ⛔ So no headcount, no turnover and no asset band is written here: a figure the
 * product states as a classification rule that no instrument we hold actually states is the
 * over-claim message 73 recorded on the durations screen, enforced this time.
 *
 * ⚠️ AND THE FOUR NAMES ARE SPANS, NOT INVENTIONS. «المتناهية الصغر» and «الصغيرة» are the
 * instruction's own words; «المتوسطة» and «الكبرى» are this screen's own shipped placeholder —
 * «مثال: المنشآت الصغيرة والمتوسطة، الشركات الكبرى» — in front of readers since the prospect form
 * was built. ⟶ Every one of the four is already text this product or its sources carry.
 *
 * ⛔ AND `Prospect.businessSize` IS A `String?` AND STAYS SO. The stored value is the NAME, for the
 * same reason `Prospect.sector` stores the section's name: the column already holds free text on
 * existing rows, and storing a code would make the old rows and the new ones two different kinds of
 * thing in one column.
 */
export const BUSINESS_SIZES: ReferenceSeed[] = [
  {
    code: "MICRO",
    nameEn: "Micro enterprise",
    nameAr: "منشأة متناهية الصغر",
    descriptionAr:
      "أصغر فئات المنشآت. ⛔ وحدُّها ليس هنا: المادة 2/ب من تعليمات المنتجات تُحيل تعريف المنشأة المتناهية الصغر إلى تعميم البنك المركزي رقم (2513/3/28) تاريخ 2026/2/3 وما يحل محله — فالرقم للبنك المركزي، والاسم وحده هو ما يسجّله المكتب هنا.",
  },
  {
    code: "SMALL",
    nameEn: "Small enterprise",
    nameAr: "منشأة صغيرة",
    descriptionAr:
      "الفئة التي تلي المتناهية الصغر. ⛔ وحدُّها كذلك مُحال إلى تعميم البنك المركزي رقم (2513/3/28) تاريخ 2026/2/3 بنصّ المادة 2/ب — ولا يُكتَب هنا رقمٌ لا تنصّ عليه أداةٌ بين أيدينا.",
  },
  {
    code: "MEDIUM",
    nameEn: "Medium enterprise",
    nameAr: "منشأة متوسطة",
    descriptionAr:
      "الفئة بين الصغيرة والكبرى. ⚠️ ولا تسمّيها المادة 2/ب صراحةً — فهي من النصّ الإرشادي الذي يشحن على شاشة تأهيل العميل المرتقب منذ بنائها: «مثال: المنشآت الصغيرة والمتوسطة، الشركات الكبرى» — وحدُّها، كغيرها، عند البنك المركزي.",
  },
  {
    code: "LARGE",
    nameEn: "Large enterprise",
    nameAr: "منشأة كبرى",
    descriptionAr:
      "أكبر فئات المنشآت. ⚠️ من النصّ الإرشادي نفسِه على شاشة التأهيل، لا من المادة 2/ب — وحدُّها عند البنك المركزي كغيرها.",
  },
];

/**
 * 🔴 MESSAGE 74 ROW 7g — THE CAUSE A LOSS IS REGISTERED UNDER, AS A CATEGORY.
 *
 * ## ⛔ THE NARRATIVE IS NOT REPLACED, WHICH IS THE WHOLE DESIGN
 *
 * `Claim.causeOfLoss` is free text and stays free text and stays REQUIRED. It is
 * HIGHLY_CONFIDENTIAL by classification — `claim.config.ts` records that it «may describe a
 * medical event or name an injured person», which is why the audit snapshot stores its
 * PRESENCE and never its content. A closed list cannot hold that, and replacing it would
 * throw away the sentence an adjuster actually reads.
 *
 * ⟶ So this is a CATEGORY beside it: the thing a report groups by, where the narrative is
 *   the thing a person reads. Row 7c's two levels, one record.
 *
 * ## ⚠️ AND NO INSTRUMENT IN THIS REPOSITORY STATES A CAUSE-OF-LOSS TAXONOMY
 *
 * Measured 2026-12-16 over `docs/legal/`: instructions No. (9) of 2026 and the draft products
 * paper name insurance LINES and licence scopes, and neither states the causes a claim is
 * registered under. ⛔ So no row here cites an article, exactly as the service durations
 * carry none — the absence IS the fact, and an invented citation would be the over-claim
 * message 73 recorded on the durations screen.
 *
 * ⟶ The list is the PLATFORM's starter set, written by the engineer under decision 195
 *   ruling 5 and registered in `docs/arabic-written-by-engineer.md`. Each description says
 *   in its own words that the category is for reporting and decides no coverage question —
 *   the owner's 2026-10-15 rule, that where a value carries no consequence the description
 *   says so, because a person who believes his choice changes the system's behaviour and
 *   later finds it does not stops trusting every list after it.
 *
 * ⚠️ AND A CAUSE NOBODY LISTED IS NOT LOST: it goes in the narrative, which is required
 * either way. That is what makes a closed category safe here where a closed BANK list would
 * not be — nothing becomes unrecordable.
 */
export const LOSS_CAUSES: ReferenceSeed[] = [
  {
    code: "FIRE",
    nameEn: "Fire and explosion",
    nameAr: "حريق وانفجار",
    descriptionAr:
      "اشتعالٌ أو انفجارٌ أتلف المؤمَّنَ عليه. تصنيفٌ للتقارير: لا يترتّب عليه حكمٌ، ولا يُغيّر تغطيةً، ولا يُقرّر قبولَ المطالبة ولا رفضَها. والوصفُ التفصيلي يُكتب في خانة «سبب الخسارة».",
  },
  {
    code: "THEFT",
    nameEn: "Theft and burglary",
    nameAr: "سرقة وسطو",
    descriptionAr:
      "أخذُ المؤمَّنِ عليه أو إتلافُه بفعلِ سطو. تصنيفٌ للتقارير: لا يترتّب عليه حكمٌ، ولا يُغيّر تغطيةً، ولا يُقرّر قبولَ المطالبة ولا رفضَها. والوصفُ التفصيلي يُكتب في خانة «سبب الخسارة».",
  },
  {
    code: "VEHICLE_ACCIDENT",
    nameEn: "Vehicle accident",
    nameAr: "حادث مركبة",
    descriptionAr:
      "تصادمُ مركبةٍ أو انقلابُها أو اصطدامُها. تصنيفٌ للتقارير: لا يترتّب عليه حكمٌ، ولا يُغيّر تغطيةً، ولا يُقرّر قبولَ المطالبة ولا رفضَها. والوصفُ التفصيلي يُكتب في خانة «سبب الخسارة».",
  },
  {
    code: "NATURAL_PERIL",
    nameEn: "Natural peril",
    nameAr: "خطر طبيعي",
    descriptionAr:
      "سيلٌ أو عاصفةٌ أو زلزالٌ أو ما في حكمها. تصنيفٌ للتقارير: لا يترتّب عليه حكمٌ، ولا يُغيّر تغطيةً، ولا يُقرّر قبولَ المطالبة ولا رفضَها. والوصفُ التفصيلي يُكتب في خانة «سبب الخسارة».",
  },
  {
    code: "WATER_DAMAGE",
    nameEn: "Water damage",
    nameAr: "ضرر مياه",
    descriptionAr:
      "تسرّبُ مياهٍ أو انكسارُ أنابيب. تصنيفٌ للتقارير: لا يترتّب عليه حكمٌ، ولا يُغيّر تغطيةً، ولا يُقرّر قبولَ المطالبة ولا رفضَها. والوصفُ التفصيلي يُكتب في خانة «سبب الخسارة».",
  },
  {
    code: "BREAKDOWN",
    nameEn: "Breakdown or mechanical failure",
    nameAr: "عطل أو خلل ميكانيكي",
    descriptionAr:
      "توقّفُ آلةٍ أو معدّةٍ عن العمل بخللٍ فيها. تصنيفٌ للتقارير: لا يترتّب عليه حكمٌ، ولا يُغيّر تغطيةً، ولا يُقرّر قبولَ المطالبة ولا رفضَها. والوصفُ التفصيلي يُكتب في خانة «سبب الخسارة».",
  },
  {
    code: "THIRD_PARTY_LIABILITY",
    nameEn: "Third-party liability",
    nameAr: "مسؤولية تجاه الغير",
    descriptionAr:
      "ضررٌ لحق بشخصٍ أو مالٍ لا يملكه المؤمَّنُ له. تصنيفٌ للتقارير: لا يترتّب عليه حكمٌ، ولا يُغيّر تغطيةً، ولا يُقرّر قبولَ المطالبة ولا رفضَها. والوصفُ التفصيلي يُكتب في خانة «سبب الخسارة».",
  },
  {
    code: "BODILY_INJURY",
    nameEn: "Bodily injury or illness",
    nameAr: "إصابة جسدية أو مرض",
    descriptionAr:
      "إصابةٌ أو مرضٌ أصاب شخصاً مشمولاً بالتغطية. تصنيفٌ للتقارير: لا يترتّب عليه حكمٌ، ولا يُغيّر تغطيةً، ولا يُقرّر قبولَ المطالبة ولا رفضَها. والوصفُ التفصيلي يُكتب في خانة «سبب الخسارة».",
  },
  {
    code: "DEATH",
    nameEn: "Death",
    nameAr: "وفاة",
    descriptionAr:
      "وفاةُ شخصٍ مشمولٍ بالتغطية. تصنيفٌ للتقارير: لا يترتّب عليه حكمٌ، ولا يُغيّر تغطيةً، ولا يُقرّر قبولَ المطالبة ولا رفضَها. والوصفُ التفصيلي يُكتب في خانة «سبب الخسارة».",
  },
  {
    code: "TRANSIT_LOSS",
    nameEn: "Loss in transit",
    nameAr: "خسارة أثناء النقل",
    descriptionAr:
      "فقدانُ بضاعةٍ أو تلفُها وهي في الطريق. تصنيفٌ للتقارير: لا يترتّب عليه حكمٌ، ولا يُغيّر تغطيةً، ولا يُقرّر قبولَ المطالبة ولا رفضَها. والوصفُ التفصيلي يُكتب في خانة «سبب الخسارة».",
  },
];

/**
 * 🔴 MESSAGE 74 ROW 7h — WHY AN INSURER DECLINED A QUOTE REQUEST.
 *
 * ## 🔴 THE PRODUCT RECORDED THE DECLINE AND NOT THE REASON — MEASURED
 *
 * `RFQInsurer` carried `status: DECLINED` and **no column for why**, so a broker chasing the
 * market could see that four companies had said no and nothing about whether they say no to
 * THIS risk, to this CUSTOMER, or to everything this quarter. That is the one question a
 * placement officer asks of a declined submission.
 *
 * ## ⚠️ AND NO INSTRUMENT STATES A DECLINE TAXONOMY EITHER
 *
 * Measured 2026-12-16 over `docs/legal/`, the same reading row 7g made: nothing in the
 * instructions or the products paper enumerates why a company may decline. ⛔ So no row cites
 * an article, and each description says that nothing follows from the value — the owner's
 * 2026-10-15 rule, and here it carries real weight: a reason recorded against a company is
 * the kind of thing somebody could read as a judgement about that company.
 *
 * ⚠️ AND `NO_REASON_GIVEN` IS A REAL ROW, NOT A PLACEHOLDER. «The company declined and said
 * nothing» is a FACT about the market that a placement officer needs — it is not the
 * «OTHER / TBD» escape `reference-tables.spec.ts` forbids, which is a box filled in when the
 * answer is unknown. Its own description says which it is.
 */
export const DECLINE_REASONS: ReferenceSeed[] = [
  {
    code: "OUTSIDE_APPETITE",
    nameEn: "Outside appetite",
    nameAr: "خارج نطاق اكتتابها",
    descriptionAr:
      "الشركةُ لا تكتتب هذا النوعَ من الخطر أصلاً. سببٌ يُسجَّل للتقارير ومتابعة العلاقة مع الشركة: لا يترتّب عليه حكمٌ، ولا يُلزم الشركةَ بشيء، ولا يُغيّر حالةَ الطلب. والتفصيلُ يُكتب في خانة «ملاحظة».",
  },
  {
    code: "CAPACITY_EXHAUSTED",
    nameEn: "Capacity exhausted",
    nameAr: "استنفاد الطاقة الاستيعابية",
    descriptionAr:
      "الشركةُ تكتتب هذا الخطرَ ولا تملك طاقةً متاحةً له الآن. سببٌ يُسجَّل للتقارير ومتابعة العلاقة مع الشركة: لا يترتّب عليه حكمٌ، ولا يُلزم الشركةَ بشيء، ولا يُغيّر حالةَ الطلب. والتفصيلُ يُكتب في خانة «ملاحظة».",
  },
  {
    code: "LOSS_HISTORY",
    nameEn: "Loss history",
    nameAr: "سجل الخسائر",
    descriptionAr:
      "سجلُّ خسائرِ طالبِ التأمين هو سببُ الاعتذار. سببٌ يُسجَّل للتقارير ومتابعة العلاقة مع الشركة: لا يترتّب عليه حكمٌ، ولا يُلزم الشركةَ بشيء، ولا يُغيّر حالةَ الطلب. والتفصيلُ يُكتب في خانة «ملاحظة».",
  },
  {
    code: "RISK_LOCATION",
    nameEn: "Risk location",
    nameAr: "موقع الخطر",
    descriptionAr:
      "موقعُ الخطر أو تراكمُه في منطقةٍ واحدة هو سببُ الاعتذار. سببٌ يُسجَّل للتقارير ومتابعة العلاقة مع الشركة: لا يترتّب عليه حكمٌ، ولا يُلزم الشركةَ بشيء، ولا يُغيّر حالةَ الطلب. والتفصيلُ يُكتب في خانة «ملاحظة».",
  },
  {
    code: "INSUFFICIENT_INFORMATION",
    nameEn: "Insufficient information",
    nameAr: "معلومات غير كافية",
    descriptionAr:
      "الشركةُ طلبت معلوماتٍ لم تصلها، فلم تُسعّر. سببٌ يُسجَّل للتقارير ومتابعة العلاقة مع الشركة: لا يترتّب عليه حكمٌ، ولا يُلزم الشركةَ بشيء، ولا يُغيّر حالةَ الطلب. والتفصيلُ يُكتب في خانة «ملاحظة».",
  },
  {
    code: "RATE_NOT_ACCEPTABLE",
    nameEn: "Rate not acceptable",
    nameAr: "السعر المطلوب غير مقبول",
    descriptionAr:
      "الشركةُ لم تقبل السعرَ أو الشروطَ المطلوبة. سببٌ يُسجَّل للتقارير ومتابعة العلاقة مع الشركة: لا يترتّب عليه حكمٌ، ولا يُلزم الشركةَ بشيء، ولا يُغيّر حالةَ الطلب. والتفصيلُ يُكتب في خانة «ملاحظة».",
  },
  {
    code: "ALREADY_APPROACHED",
    nameEn: "Already approached by another broker",
    nameAr: "ورد إليها الطلب من وسيطٍ آخر",
    descriptionAr:
      "الطلبُ نفسُه وصل الشركةَ من وسيطٍ آخر قبلنا. سببٌ يُسجَّل للتقارير ومتابعة العلاقة مع الشركة: لا يترتّب عليه حكمٌ، ولا يُلزم الشركةَ بشيء، ولا يُغيّر حالةَ الطلب. والتفصيلُ يُكتب في خانة «ملاحظة».",
  },
  {
    code: "SCREENING_CONCERN",
    nameEn: "Screening concern",
    nameAr: "ملاحظة على نتائج الفحص",
    descriptionAr:
      "نتيجةُ فحصِ العقوبات أو مكافحةِ غسل الأموال لدى الشركة هي سببُ الاعتذار. سببٌ يُسجَّل للتقارير ومتابعة العلاقة مع الشركة: لا يترتّب عليه حكمٌ، ولا يُلزم الشركةَ بشيء، ولا يُغيّر حالةَ الطلب. والتفصيلُ يُكتب في خانة «ملاحظة».",
  },
  {
    code: "NO_REASON_GIVEN",
    nameEn: "No reason given",
    nameAr: "لم تُبدِ سبباً",
    descriptionAr:
      "اعتذرت الشركةُ ولم تذكر سبباً. ⛔ وهذا صفٌّ حقيقي وليس بديلاً عامّاً: «لم تُبدِ سبباً» واقعةٌ تُسجَّل، لا خانةٌ تُملأ حين لا يُعرف الجواب. سببٌ يُسجَّل للتقارير ومتابعة العلاقة مع الشركة: لا يترتّب عليه حكمٌ، ولا يُلزم الشركةَ بشيء، ولا يُغيّر حالةَ الطلب. والتفصيلُ يُكتب في خانة «ملاحظة».",
  },
];

/**
 * 🔴 MESSAGE 74 ROW 7i — THE FINANCIAL-STRENGTH SCALES, ONE PER AGENCY.
 *
 * ## 🔴 AND THE SHARPER HALF IS THAT THE AGENCY WAS NEVER SETTABLE
 *
 * `Insurer.ratingAgencyId` exists, `UpdateInsurerDto` accepts it, and **no screen rendered a
 * control for it** (measured 2026-12-16). So every rating in the product was a bare symbol
 * with nothing saying whose scale it is — and **an «A» from AM Best is not an «A» from S&P**:
 * AM Best's A is its third grade, S&P's is its sixth. A grade without its agency is not a
 * weaker fact, it is a different one.
 *
 * ⟶ So row 7i is TWO pickers: the agency, then that agency's own scale.
 *
 * ## ⚠️ WHY THIS TABLE IS NOT ONE OF THE ELEVEN
 *
 * The eleven provider vocabularies carry `nameEn` + `nameAr` and an Arabic description, and
 * `reference-tables.spec.ts` asserts the Arabic is really Arabic script. **A rating symbol has
 * no Arabic**: «AA-» is the agency's published notation and transliterating it would invent a
 * second name for a value whose whole point is that it is quoted exactly.
 *
 * ⛔ AND NO DESCRIPTION EITHER. What a grade MEANS is the agency's own definition, published
 * in the agency's own words; writing twenty of them here would be this product stating a
 * rating scale it does not own, which is the over-claim message 73 recorded on the durations
 * screen. The symbol IS the value, as a governorate's name is.
 *
 * ⚠️ ORDERED BEST TO WORST WITHIN EACH AGENCY, which is a fact about the scale rather than a
 * display preference: `displayOrder` 0 is the strongest grade the agency issues, so a picker
 * and a report both read the same way round.
 *
 * ⛔ AND THE FOUR AGENCIES ARE THE FOUR ALREADY SEEDED in `RATING_AGENCIES`. No fifth scale
 * is invented for an agency this product does not list.
 */
export interface FinancialRatingSeed {
  code: string;
  agencyCode: string;
  symbol: string;
  displayOrder: number;
}

export const FINANCIAL_RATINGS: FinancialRatingSeed[] = [
  {
    code: "AM_BEST:A++",
    agencyCode: "AM_BEST",
    symbol: "A++",
    displayOrder: 0,
  },
  {
    code: "AM_BEST:A+",
    agencyCode: "AM_BEST",
    symbol: "A+",
    displayOrder: 1,
  },
  {
    code: "AM_BEST:A",
    agencyCode: "AM_BEST",
    symbol: "A",
    displayOrder: 2,
  },
  {
    code: "AM_BEST:A-",
    agencyCode: "AM_BEST",
    symbol: "A-",
    displayOrder: 3,
  },
  {
    code: "AM_BEST:B++",
    agencyCode: "AM_BEST",
    symbol: "B++",
    displayOrder: 4,
  },
  {
    code: "AM_BEST:B+",
    agencyCode: "AM_BEST",
    symbol: "B+",
    displayOrder: 5,
  },
  {
    code: "AM_BEST:B",
    agencyCode: "AM_BEST",
    symbol: "B",
    displayOrder: 6,
  },
  {
    code: "AM_BEST:B-",
    agencyCode: "AM_BEST",
    symbol: "B-",
    displayOrder: 7,
  },
  {
    code: "AM_BEST:C++",
    agencyCode: "AM_BEST",
    symbol: "C++",
    displayOrder: 8,
  },
  {
    code: "AM_BEST:C+",
    agencyCode: "AM_BEST",
    symbol: "C+",
    displayOrder: 9,
  },
  {
    code: "AM_BEST:C",
    agencyCode: "AM_BEST",
    symbol: "C",
    displayOrder: 10,
  },
  {
    code: "AM_BEST:C-",
    agencyCode: "AM_BEST",
    symbol: "C-",
    displayOrder: 11,
  },
  {
    code: "AM_BEST:D",
    agencyCode: "AM_BEST",
    symbol: "D",
    displayOrder: 12,
  },
  {
    code: "AM_BEST:E",
    agencyCode: "AM_BEST",
    symbol: "E",
    displayOrder: 13,
  },
  {
    code: "AM_BEST:F",
    agencyCode: "AM_BEST",
    symbol: "F",
    displayOrder: 14,
  },
  {
    code: "AM_BEST:S",
    agencyCode: "AM_BEST",
    symbol: "S",
    displayOrder: 15,
  },
  {
    code: "SP_GLOBAL:AAA",
    agencyCode: "SP_GLOBAL",
    symbol: "AAA",
    displayOrder: 0,
  },
  {
    code: "SP_GLOBAL:AA+",
    agencyCode: "SP_GLOBAL",
    symbol: "AA+",
    displayOrder: 1,
  },
  {
    code: "SP_GLOBAL:AA",
    agencyCode: "SP_GLOBAL",
    symbol: "AA",
    displayOrder: 2,
  },
  {
    code: "SP_GLOBAL:AA-",
    agencyCode: "SP_GLOBAL",
    symbol: "AA-",
    displayOrder: 3,
  },
  {
    code: "SP_GLOBAL:A+",
    agencyCode: "SP_GLOBAL",
    symbol: "A+",
    displayOrder: 4,
  },
  {
    code: "SP_GLOBAL:A",
    agencyCode: "SP_GLOBAL",
    symbol: "A",
    displayOrder: 5,
  },
  {
    code: "SP_GLOBAL:A-",
    agencyCode: "SP_GLOBAL",
    symbol: "A-",
    displayOrder: 6,
  },
  {
    code: "SP_GLOBAL:BBB+",
    agencyCode: "SP_GLOBAL",
    symbol: "BBB+",
    displayOrder: 7,
  },
  {
    code: "SP_GLOBAL:BBB",
    agencyCode: "SP_GLOBAL",
    symbol: "BBB",
    displayOrder: 8,
  },
  {
    code: "SP_GLOBAL:BBB-",
    agencyCode: "SP_GLOBAL",
    symbol: "BBB-",
    displayOrder: 9,
  },
  {
    code: "SP_GLOBAL:BB+",
    agencyCode: "SP_GLOBAL",
    symbol: "BB+",
    displayOrder: 10,
  },
  {
    code: "SP_GLOBAL:BB",
    agencyCode: "SP_GLOBAL",
    symbol: "BB",
    displayOrder: 11,
  },
  {
    code: "SP_GLOBAL:BB-",
    agencyCode: "SP_GLOBAL",
    symbol: "BB-",
    displayOrder: 12,
  },
  {
    code: "SP_GLOBAL:B+",
    agencyCode: "SP_GLOBAL",
    symbol: "B+",
    displayOrder: 13,
  },
  {
    code: "SP_GLOBAL:B",
    agencyCode: "SP_GLOBAL",
    symbol: "B",
    displayOrder: 14,
  },
  {
    code: "SP_GLOBAL:B-",
    agencyCode: "SP_GLOBAL",
    symbol: "B-",
    displayOrder: 15,
  },
  {
    code: "SP_GLOBAL:CCC+",
    agencyCode: "SP_GLOBAL",
    symbol: "CCC+",
    displayOrder: 16,
  },
  {
    code: "SP_GLOBAL:CCC",
    agencyCode: "SP_GLOBAL",
    symbol: "CCC",
    displayOrder: 17,
  },
  {
    code: "SP_GLOBAL:CCC-",
    agencyCode: "SP_GLOBAL",
    symbol: "CCC-",
    displayOrder: 18,
  },
  {
    code: "SP_GLOBAL:CC",
    agencyCode: "SP_GLOBAL",
    symbol: "CC",
    displayOrder: 19,
  },
  {
    code: "SP_GLOBAL:C",
    agencyCode: "SP_GLOBAL",
    symbol: "C",
    displayOrder: 20,
  },
  {
    code: "SP_GLOBAL:R",
    agencyCode: "SP_GLOBAL",
    symbol: "R",
    displayOrder: 21,
  },
  {
    code: "SP_GLOBAL:NR",
    agencyCode: "SP_GLOBAL",
    symbol: "NR",
    displayOrder: 22,
  },
  {
    code: "MOODYS:Aaa",
    agencyCode: "MOODYS",
    symbol: "Aaa",
    displayOrder: 0,
  },
  {
    code: "MOODYS:Aa1",
    agencyCode: "MOODYS",
    symbol: "Aa1",
    displayOrder: 1,
  },
  {
    code: "MOODYS:Aa2",
    agencyCode: "MOODYS",
    symbol: "Aa2",
    displayOrder: 2,
  },
  {
    code: "MOODYS:Aa3",
    agencyCode: "MOODYS",
    symbol: "Aa3",
    displayOrder: 3,
  },
  {
    code: "MOODYS:A1",
    agencyCode: "MOODYS",
    symbol: "A1",
    displayOrder: 4,
  },
  {
    code: "MOODYS:A2",
    agencyCode: "MOODYS",
    symbol: "A2",
    displayOrder: 5,
  },
  {
    code: "MOODYS:A3",
    agencyCode: "MOODYS",
    symbol: "A3",
    displayOrder: 6,
  },
  {
    code: "MOODYS:Baa1",
    agencyCode: "MOODYS",
    symbol: "Baa1",
    displayOrder: 7,
  },
  {
    code: "MOODYS:Baa2",
    agencyCode: "MOODYS",
    symbol: "Baa2",
    displayOrder: 8,
  },
  {
    code: "MOODYS:Baa3",
    agencyCode: "MOODYS",
    symbol: "Baa3",
    displayOrder: 9,
  },
  {
    code: "MOODYS:Ba1",
    agencyCode: "MOODYS",
    symbol: "Ba1",
    displayOrder: 10,
  },
  {
    code: "MOODYS:Ba2",
    agencyCode: "MOODYS",
    symbol: "Ba2",
    displayOrder: 11,
  },
  {
    code: "MOODYS:Ba3",
    agencyCode: "MOODYS",
    symbol: "Ba3",
    displayOrder: 12,
  },
  {
    code: "MOODYS:B1",
    agencyCode: "MOODYS",
    symbol: "B1",
    displayOrder: 13,
  },
  {
    code: "MOODYS:B2",
    agencyCode: "MOODYS",
    symbol: "B2",
    displayOrder: 14,
  },
  {
    code: "MOODYS:B3",
    agencyCode: "MOODYS",
    symbol: "B3",
    displayOrder: 15,
  },
  {
    code: "MOODYS:Caa1",
    agencyCode: "MOODYS",
    symbol: "Caa1",
    displayOrder: 16,
  },
  {
    code: "MOODYS:Caa2",
    agencyCode: "MOODYS",
    symbol: "Caa2",
    displayOrder: 17,
  },
  {
    code: "MOODYS:Caa3",
    agencyCode: "MOODYS",
    symbol: "Caa3",
    displayOrder: 18,
  },
  {
    code: "MOODYS:Ca",
    agencyCode: "MOODYS",
    symbol: "Ca",
    displayOrder: 19,
  },
  {
    code: "MOODYS:C",
    agencyCode: "MOODYS",
    symbol: "C",
    displayOrder: 20,
  },
  {
    code: "FITCH:AAA",
    agencyCode: "FITCH",
    symbol: "AAA",
    displayOrder: 0,
  },
  {
    code: "FITCH:AA+",
    agencyCode: "FITCH",
    symbol: "AA+",
    displayOrder: 1,
  },
  {
    code: "FITCH:AA",
    agencyCode: "FITCH",
    symbol: "AA",
    displayOrder: 2,
  },
  {
    code: "FITCH:AA-",
    agencyCode: "FITCH",
    symbol: "AA-",
    displayOrder: 3,
  },
  {
    code: "FITCH:A+",
    agencyCode: "FITCH",
    symbol: "A+",
    displayOrder: 4,
  },
  {
    code: "FITCH:A",
    agencyCode: "FITCH",
    symbol: "A",
    displayOrder: 5,
  },
  {
    code: "FITCH:A-",
    agencyCode: "FITCH",
    symbol: "A-",
    displayOrder: 6,
  },
  {
    code: "FITCH:BBB+",
    agencyCode: "FITCH",
    symbol: "BBB+",
    displayOrder: 7,
  },
  {
    code: "FITCH:BBB",
    agencyCode: "FITCH",
    symbol: "BBB",
    displayOrder: 8,
  },
  {
    code: "FITCH:BBB-",
    agencyCode: "FITCH",
    symbol: "BBB-",
    displayOrder: 9,
  },
  {
    code: "FITCH:BB+",
    agencyCode: "FITCH",
    symbol: "BB+",
    displayOrder: 10,
  },
  {
    code: "FITCH:BB",
    agencyCode: "FITCH",
    symbol: "BB",
    displayOrder: 11,
  },
  {
    code: "FITCH:BB-",
    agencyCode: "FITCH",
    symbol: "BB-",
    displayOrder: 12,
  },
  {
    code: "FITCH:B+",
    agencyCode: "FITCH",
    symbol: "B+",
    displayOrder: 13,
  },
  {
    code: "FITCH:B",
    agencyCode: "FITCH",
    symbol: "B",
    displayOrder: 14,
  },
  {
    code: "FITCH:B-",
    agencyCode: "FITCH",
    symbol: "B-",
    displayOrder: 15,
  },
  {
    code: "FITCH:CCC",
    agencyCode: "FITCH",
    symbol: "CCC",
    displayOrder: 16,
  },
  {
    code: "FITCH:CC",
    agencyCode: "FITCH",
    symbol: "CC",
    displayOrder: 17,
  },
  {
    code: "FITCH:C",
    agencyCode: "FITCH",
    symbol: "C",
    displayOrder: 18,
  },
];
