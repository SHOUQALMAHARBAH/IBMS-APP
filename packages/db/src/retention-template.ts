/**
 * MODULE 0-ب — THE SHIPPED RETENTION TEMPLATE. Decisions 32 and 33.
 *
 * WALK 3, ROW 1 (28 December 2026): it lives in `src/` and not in `prisma/seed-data/`, because an
 * office registered through the API is given these rows IN ITS OWN REGISTRATION now. Before that
 * only `db:seed` wrote them, so a new office had no complaints period and could delete no complaint.
 *
 * THE DATABASE PACKAGE'S COPY of `apps/api/src/modules/pdpl/retention-template.config.ts`, and the duplication
 * is deliberate rather than an oversight: `packages/db` cannot import from `apps/api` (the seed is
 * typechecked by its own `tsconfig.seed.json` and the docker prune keeps only db's own workspace
 * dependencies — a cross-import typechecks on a laptop and fails inside the image, which this
 * repository has already paid for once).
 *
 * SO THE TWO ARE PINNED AGAINST EACH OTHER. `retention-template.config.spec.ts` asserts this file's
 * category names and periods equal the api's, by reading this file's own exported array — one fact,
 * two homes, and a test that fails the moment they disagree. That is the `NOTIFICATION_KINDS`
 * precedent: a list declared twice in two packages with nothing checking they agree is how a kind
 * added in one renders blank in the other.
 *
 * ## WHAT SHIPS, AND WHY THE PERIODS LOOK INCONSISTENT
 *
 * They are not inconsistent; they are one rule. A category governed by one of the two statutory
 * floors ships with NO PERIOD, because **a period shipped beside an article number reads as a legal
 * opinion from us and we do not have one.** A category with no floor ships with a DEFAULT, because
 * there a number claims nothing. We supply a number exactly where supplying one asserts nothing.
 *
 * ## A ROW WITH NO PERIOD IS INERT, NOT BROKEN
 *
 * Never measured, never alerted on, never proposed for disposal — `periodIsActionable` in the api,
 * read by the notice AND the disposal nomination. The office sets its period above the floor on its
 * own legal advice, a lawyer confirms it, and the row comes alive. Until then the screen shows the
 * ARTICLE and the FLOOR where the number would be.
 *
 * ## THIS FILE ADDS NO FLOOR
 *
 * Every floored row below is a name one of the two DECIDED floors already governs, in
 * `retention-floors.config.ts`'s own category list. The fourteen unsourced names from batch 5
 * group 5 are a question for the owner's lawyer, and a floor added on an engineer's reading is this
 * product telling a broker the law says something it does not.
 *
 * ## AND IT IS NOT A LOCK
 *
 * Decision 80: the office grants, edits and revokes freely. Nothing refuses a category this file
 * does not name, and nothing stops an office deleting one it does.
 *
 * ## 🔴 22 DECEMBER 2026 — WALK FINDING M16. `legalBasis` IS A SENTENCE A BROKER READS
 *
 * The coordinator opened `/retention-disposal` as the branch manager and read, in the first row
 * of the schedule table, this file's own `legalBasis` for `AuditLogEntry`:
 *
 *   > DRAFT, UNCONFIRMED — no specific figure is cited anywhere in ibms-brain/meta… 120 months
 *   > (10 years) is the longer-side candidate… not a figure any article supports…
 *
 * **That is an engineer's working note, in English, rendered to a manager as a retention rule.**
 * Every one of the nine rows carried one. ⟶ `legalBasis` is now a short ARABIC sentence stating
 * the floor and its article, and the reasoning that used to travel inside it lives here, in a
 * comment, where markers and English are what the repository's own gates expect.
 *
 * ⛔ AND `AuditLogEntry`'s 120 MONTHS IS GONE. The owner's rule is that no unsourced figure
 * stands, and her answer on 22 December was «لا مصدر معتمَد. تبقى غير محدَّدة». The row seeds with
 * NO period and says «لم تُحدَّد — يضعها المكتب»; with no period and no decided floor it is inert,
 * which `inertReason` already guaranteed and nothing had to change to keep.
 *
 * ⚠️ THE ONE ENGINEER CAVEAT WORTH KEEPING, which must NOT be on a broker's screen: the AML/CTF
 * citation (Law No. 20 of 2021, art. 17/أ) is PROVISIONAL pending verification against the
 * Official Gazette (No. 5743, 16 September 2021). It is stated here and nowhere a reader sees it.
 *
 * ⚠️ AND TWO ROWS CAN NEVER RAISE AN ELAPSED NOTICE, for reasons that ARE in the Arabic because a
 * reader needs them: `KYCRecord`/`CustomerFile` (this system records no date for a relationship
 * ENDING, so art. 17/أ's longer-of-two trigger cannot be computed) and `Invoice` (a due date is
 * not a closing; the Receipt is what closes it, and that is its own watched category).
 */
export interface RetentionTemplateSeed {
  recordCategory: string;
  /** NULL where a statutory floor governs the category — see the header. */
  retentionPeriodMonths: number | null;
  legalBasis: string;
}

export const RETENTION_TEMPLATE_SEED: RetentionTemplateSeed[] = [
  {
    recordCategory: "KYCRecord",
    retentionPeriodMonths: null,
    legalBasis:
      "يحكم هذه الفئة حدٌّ قانونيٌّ أدنى، فلا تُشحَن معها مدّة: قانون مكافحة غسل الأموال وتمويل الإرهاب رقم ٢٠ لسنة ٢٠٢١، المادة ١٧/أ — تُحفَظ سجلّات العناية الواجبة بالعميل خمس سنوات على الأقلّ. يضع المكتب مدّته عند ستّين شهراً أو فوقها بمشورة محاميه، والنظام يرفض ما دونها.",
  },
  {
    recordCategory: "CustomerFile",
    retentionPeriodMonths: null,
    legalBasis:
      "يحكم هذه الفئة حدٌّ قانونيٌّ أدنى، فلا تُشحَن معها مدّة: قانون مكافحة غسل الأموال وتمويل الإرهاب رقم ٢٠ لسنة ٢٠٢١، المادة ١٧/أ — تُحفَظ ملفّات الحسابات خمس سنوات على الأقلّ. يضع المكتب مدّته عند ستّين شهراً أو فوقها بمشورة محاميه.",
  },
  {
    recordCategory: "Receipt",
    retentionPeriodMonths: null,
    legalBasis:
      "يحكم هذه الفئة حدٌّ قانونيٌّ أدنى، فلا تُشحَن معها مدّة: قانون التجارة رقم ١٢ لسنة ١٩٦٦، المادة ١٩ — تُحفَظ الدفاتر والسجلّات التجارية عشر سنوات من إقفال المعاملة. يضع المكتب مدّته عند مئة وعشرين شهراً أو فوقها، وتُحسَب من تاريخ قبض دفعة العميل.",
  },
  {
    recordCategory: "Remittance",
    retentionPeriodMonths: null,
    legalBasis:
      "يحكم هذه الفئة حدٌّ قانونيٌّ أدنى، فلا تُشحَن معها مدّة: قانون التجارة رقم ١٢ لسنة ١٩٦٦، المادة ١٩ — عشر سنوات من إقفال المعاملة. وتُحسَب من تاريخ توريد القسط إلى شركة التأمين؛ وقسطٌ لم يُورَّد لم تُقفَل معاملته ولا يُحسَب.",
  },
  {
    recordCategory: "CommissionLedgerEntry",
    retentionPeriodMonths: null,
    legalBasis:
      "يحكم هذه الفئة حدٌّ قانونيٌّ أدنى، فلا تُشحَن معها مدّة: قانون التجارة رقم ١٢ لسنة ١٩٦٦، المادة ١٩ — عشر سنوات من إقفال المعاملة. وتُحسَب من تاريخ دفع العمولة؛ وعمولةٌ لم تُدفَع لم تُقفَل ولا تُحسَب.",
  },
  {
    recordCategory: "Settlement",
    retentionPeriodMonths: null,
    legalBasis:
      "يحكم هذه الفئة حدٌّ قانونيٌّ أدنى، فلا تُشحَن معها مدّة: قانون التجارة رقم ١٢ لسنة ١٩٦٦، المادة ١٩ — عشر سنوات من إقفال المعاملة. وتُحسَب من تاريخ تأكيد دفعة التسوية للعميل.",
  },
  {
    recordCategory: "Invoice",
    retentionPeriodMonths: null,
    legalBasis:
      "يحكم هذه الفئة حدٌّ قانونيٌّ أدنى، فلا تُشحَن معها مدّة: قانون التجارة رقم ١٢ لسنة ١٩٦٦، المادة ١٩ — عشر سنوات من إقفال المعاملة. ولا يُحسَب على الفاتورة إشعارٌ بانقضاء مدّة: تاريخ الاستحقاق ليس إقفالاً، والذي يُقفِل الفاتورة هو سند قبضها، وله فئته الخاصّة.",
  },
  {
    recordCategory: "Quotation",
    retentionPeriodMonths: 1,
    legalBasis:
      "لا حدَّ قانونيّاً مقرَّراً لهذه الفئة، فهذا الشهر مدّةُ المكتب الافتراضية لا حدٌّ أدنى — يطيلها أو يقصّرها كما يشاء. عرضٌ طُلب ولم يُشترَ. وتُحسَب المدّة من تاريخ رفض العميل لا من تاريخ وصول العرض، فعرضٌ قبله العميل أو لم يُجب عليه بعدُ لا بدايةَ لمهلته ولا يُحسَب.",
  },
  {
    // MODULE 12 item 4 — the complaints register is kept five years, and the five is THIS row,
    // read by the database's own delete guard; no code carries the number.
    recordCategory: "Complaint",
    retentionPeriodMonths: 60,
    legalBasis:
      "خمسُ سنواتٍ من إغلاق الشكوى، وهي المدّةُ التي قرّرتها صاحبةُ النظام لسجلّ الشكاوى (مديول ١٢) منسوبةً إلى تعليمات التعامل مع عملاء شركات التأمين بعدالةٍ وشفافيةٍ رقم (١) لسنة ٢٠٢٢. نصُّ تلك التعليمات ليس عندنا، فلا مادّةَ ولا صفحةَ تُذكَر هنا. للمكتب أن يطيلها، ولا تُحذَف شكوى قبل انقضائها.",
  },
  {
    recordCategory: "InsurerAgreement",
    retentionPeriodMonths: null,
    legalBasis:
      "السجل 1 من المادة 17/أ من تعليمات البنك المركزي رقم 9 لسنة 2026: الاتفاقيات مع شركات التأمين. لم تذكر المادة مدّة بالسنوات بل أحالت إلى التشريعات ذات العلاقة (17/ج)، فيضع المكتب مدّته بمشورة محاميه، وتُحسَب من انتهاء الاتفاقية.",
  },
  {
    recordCategory: "Mandate",
    retentionPeriodMonths: null,
    legalBasis:
      "السجل 3 من المادة 17/أ من تعليمات البنك المركزي رقم 9 لسنة 2026: التفويض أو الاتفاق مع العميل. يضع المكتب مدّته بمشورة محاميه، وتُحسَب من انتهاء العلاقة مع العميل أو آخر وثيقة له، أيهما أبعد.",
  },
  {
    recordCategory: "Correspondence",
    retentionPeriodMonths: null,
    legalBasis:
      "السجل 4 من المادة 17/أ من تعليمات البنك المركزي رقم 9 لسنة 2026: المذكرات والمراسلات. يضع المكتب مدّته بمشورة محاميه، وتُحسَب من انتهاء العلاقة مع العميل أو آخر وثيقة له، أيهما أبعد.",
  },
  {
    recordCategory: "InsuranceApplication",
    retentionPeriodMonths: null,
    legalBasis:
      "السجل 5 من المادة 17/أ من تعليمات البنك المركزي رقم 9 لسنة 2026: طلبات التأمين والوثائق المستلمة. يضع المكتب مدّته بمشورة محاميه، وتُحسَب من انتهاء العلاقة مع العميل أو آخر وثيقة له، أيهما أبعد.",
  },
  {
    recordCategory: "InsuranceContract",
    retentionPeriodMonths: null,
    legalBasis:
      "السجل 6 من المادة 17/أ من تعليمات البنك المركزي رقم 9 لسنة 2026: نسخ عقود التأمين وملاحقها، ومعها شهادات التأمين لأن الشهادة تتبع وثيقتها. يضع المكتب مدّته بمشورة محاميه، وتُحسَب من انتهاء العلاقة مع العميل أو آخر وثيقة له، أيهما أبعد.",
  },
  {
    recordCategory: "BankStatement",
    retentionPeriodMonths: null,
    legalBasis:
      "السجل 8 من المادة 17/أ من تعليمات البنك المركزي رقم 9 لسنة 2026: كشوف الحسابات البنكية. لا مكان لها في النظام بعد، فيحفظها المكتب عنده، والصف خامل حتى تُدخَل مدّته.",
  },
  {
    recordCategory: "AmlOperation",
    retentionPeriodMonths: null,
    legalBasis:
      "يحكم هذه الفئة حدّ أدنى، فلا تُشحَن معها مدّة: تعليمات مكافحة غسل الأموال وتمويل الإرهاب رقم 2 لسنة 2016، المادة 17/أ — سجلات العمليات خمس سنوات على الأقل من انتهاء الوثيقة أو العلاقة، أيهما أبعد. يضع المكتب مدّته عند 60 شهراً أو فوقها.",
  },
  {
    recordCategory: "AmlUnitReport",
    retentionPeriodMonths: null,
    legalBasis:
      "يحكم هذه الفئة حدّ أدنى، فلا تُشحَن معها مدّة: تعليمات مكافحة غسل الأموال وتمويل الإرهاب رقم 2 لسنة 2016، المادة 17/أ — الإخطارات المرسلة إلى الوحدة خمس سنوات على الأقل من إرسالها أو حتى الحكم النهائي، أيهما أبعد. يضع المكتب مدّته عند 60 شهراً أو فوقها.",
  },
  {
    recordCategory: "AmlTraining",
    retentionPeriodMonths: null,
    legalBasis:
      "يحكم هذه الفئة حدّ أدنى، فلا تُشحَن معها مدّة: تعليمات مكافحة غسل الأموال وتمويل الإرهاب رقم 2 لسنة 2016، المادة 17/أ — سجلات التدريب خمس سنوات على الأقل من انتهاء البرنامج التدريبي. يضع المكتب مدّته عند 60 شهراً أو فوقها.",
  },
  // PRIV-STD-03, 6.1 names these three and leaves their period open, so each ships with the paper's own
  // blank: no number until the office's counsel gives one.
  {
    recordCategory: "SettledClaimFile",
    retentionPeriodMonths: null,
    legalBasis:
      "معيار الحفظ والإتلاف الآمن للبيانات، البند 6.1: ملف مطالبة (مُسوّاة)، وتُحسَب من إغلاق المطالبة. مدّتها في المعيار: [يُحدَّد مع المستشار القانوني، بما يتوافق مع مدة التقادم]. والصف خامل حتى تُدخَل مدّته.",
  },
  {
    recordCategory: "ConsentRecord",
    retentionPeriodMonths: null,
    legalBasis:
      "معيار الحفظ والإتلاف الآمن للبيانات، البند 6.1: سجلات الموافقة، تُحفظ طوال مدة المعالجة ذات العلاقة إضافة إلى [مدة تُحدَّد] لإثبات الامتثال. والصف خامل حتى تُدخَل مدّته.",
  },
  {
    recordCategory: "EmployeeFile",
    retentionPeriodMonths: null,
    legalBasis:
      "معيار الحفظ والإتلاف الآمن للبيانات، البند 6.1: ملف الموارد البشرية للموظف، وتُحسَب من انتهاء التوظيف. مدّتها في المعيار: [يُحدَّد مع المستشار القانوني، وفق قانون العمل]. والصف خامل حتى تُدخَل مدّته.",
  },
  {
    recordCategory: "AuditLogEntry",
    retentionPeriodMonths: null,
    legalBasis:
      "لم تُحدَّد — يضعها المكتب. لا مصدرَ معتمَداً لمدّة الاحتفاظ بسجلّ التدقيق: لا تنصُّ تعليماتٌ ولا مادّةٌ على رقمٍ لهذه الفئة، ولا حدَّ قانونيّاً مقرَّراً يحكمها. والصفّ خاملٌ حتى تُدخَل مدّته: لا يُقاس عليه شيء ولا يُقترَح منه سجلٌّ للإتلاف.",
  },
];

/** The minimum a client must offer; a `$transaction` client satisfies it, and so does the full one. */
export interface RetentionTemplateWriter {
  retentionScheduleItem: {
    findMany(args: {
      where: { organizationId: string };
      select: { recordCategory: true };
    }): Promise<{ recordCategory: string }[]>;
    createMany(args: {
      data: {
        organizationId: string;
        recordCategory: string;
        retentionPeriodMonths: number | null;
        legalBasis: string;
      }[];
    }): Promise<unknown>;
  };
}

/**
 * WALK 3, ROW 1 — the shipped template, for ONE brokerage office. MISSING ROWS ONLY: an office's
 * period is its own decision, so a category it already holds is never touched. Answers how many
 * rows it wrote. `organizationId` is explicit because a registration runs as the PROVIDER.
 */
export async function ensureRetentionTemplate(
  client: RetentionTemplateWriter,
  organizationId: string,
): Promise<number> {
  const held = new Set(
    (
      await client.retentionScheduleItem.findMany({
        where: { organizationId },
        select: { recordCategory: true },
      })
    ).map((row) => row.recordCategory),
  );
  const missing = RETENTION_TEMPLATE_SEED.filter(
    (item) => !held.has(item.recordCategory),
  );
  if (missing.length > 0) {
    await client.retentionScheduleItem.createMany({
      data: missing.map((item) => ({ organizationId, ...item })),
    });
  }
  return missing.length;
}
