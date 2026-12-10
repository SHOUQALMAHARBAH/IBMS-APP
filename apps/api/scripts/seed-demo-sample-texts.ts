/*
 * THE TWO «تجريبي» TEXTS — owner decision 195 ruling 3, unblocked by decision 196.
 *
 * ## WHAT SHE ASKED FOR, AND THE BOUND ON IT
 *
 * 195/3 amends 194/4 **for the two demo offices alone**: a sample consent text and a sample
 * privacy notice, **marked «تجريبي»**, so consent capture and the notices screen show real content
 * instead of the empty states her walk reports («مشاركة البيانات و الاشعارات بدهم بيانات عشان نشوف
 * شكلهم مش يضلوا فاضيين هيك»).
 *
 * ⛔ AND 195/6 STILL STOPS AT LEGAL TEXT, WHICH IS WHY EVERY STRING HERE OPENS WITH «نصّ تجريبي».
 * A privacy notice is a legal instrument an office publishes under its own name; writing one for a
 * real office is not the engineer's to do. What these are is the opposite of that — obviously
 * SAMPLE content that says so in its first two words, so nobody can mistake it for the office's
 * own notice, which is precisely what the «تجريبي» mark her ruling requires is for.
 *
 * ⛔ AND THEY REACH THE DEMO OFFICES ONLY. The caller is the top-up, which iterates `DEMO_ORGS`;
 * nothing here can be written into a real office, and decision 194 ruling 4's rule — that a
 * consent text is each office's own and «لا يوجد نصّ منشور» is the honest day-one state — is
 * unchanged everywhere else.
 *
 * ## THE ARABIC IS THE ENGINEER'S, UNDER DECISION 191, AND IT IS REGISTERED
 *
 * Every sentence below has a row in `docs/arabic-written-by-engineer.md` §١٢. ⛔ None of it is
 * ratified text and none of it may be copied into a real office's notice.
 */

/** The mark her ruling requires, written once so no string can carry a different spelling. */
export const SAMPLE_MARK = 'نصّ تجريبي';

/**
 * The consent text's three sections — `PublishConsentTextDto`'s own fields.
 *
 * ⚠️ THE THREE ARE SEPARATE BECAUSE THE DTO AND THE STANDARD MAKE THEM SO. Decision 189 follows
 * the privacy standard's §6.3: a consent statement must say what the data is FOR, WHICH data it
 * covers, and WHO it may be shared with. One blob would satisfy the column and not the rule.
 */
export const SAMPLE_CONSENT_TEXT = {
  purposeAr:
    `${SAMPLE_MARK} — للعرض فقط. يستخدم المكتب بياناتك لدراسة احتياجك التأميني، ` +
    'وطلب عروض الأسعار من شركات التأمين، وإصدار الوثيقة ومتابعة المطالبات والتجديد. ' +
    'يكتب كل مكتب نصّه الخاص، ويحلّ محلّ هذا النصّ.',
  dataCategoriesAr:
    `${SAMPLE_MARK} — للعرض فقط. الاسم ورقم الهوية الوطنية وبيانات الاتصال، ` +
    'وتفاصيل الموجودات المطلوب تأمينها، وسجلّ الوثائق والمطالبات السابقة.',
  sharingPartiesAr:
    `${SAMPLE_MARK} — للعرض فقط. شركات التأمين التي يُطلب منها العرض، ` +
    'وخبير تسوية الخسائر عند وقوع مطالبة، والجهات الرقابية حين يُلزم القانون بذلك.',
  purposeEn:
    'SAMPLE TEXT — for demonstration only. The office uses your data to assess your insurance ' +
    'need, request quotations from insurers, issue the policy, and handle claims and renewal. ' +
    'Each office writes its own text, which replaces this one.',
  dataCategoriesEn:
    'SAMPLE TEXT — for demonstration only. Name, national identity number and contact details; ' +
    'details of the assets to be insured; and the record of previous policies and claims.',
  sharingPartiesEn:
    'SAMPLE TEXT — for demonstration only. The insurers asked to quote, the loss adjuster when a ' +
    'claim occurs, and the regulators where the law requires it.',
} as const;

/**
 * One sample notice per touchpoint.
 *
 * ⚠️ ALL SEVEN RATHER THAN ONE, and the screen is why: `GET /privacy-notices/current` is asked
 * PER TOUCHPOINT, so a single notice would leave six of the seven empty — which is the state her
 * walk is complaining about, fixed for one row and left standing for the rest.
 *
 * ⛔ The touchpoint keys are NOT written here: the caller passes them from
 * `PRIVACY_NOTICE_TOUCHPOINTS`, which is the api's own closed set. A hand-typed list would be a
 * second home for it, free to drift the day an eighth touchpoint lands.
 */
export function sampleNoticeFor(touchpoint: string): {
  textAr: string;
  textEn: string;
} {
  return {
    textAr:
      `${SAMPLE_MARK} — للعرض فقط. يوضّح هذا الإشعار أيّ بياناتٍ يجمعها المكتب في هذه المرحلة، ` +
      'ولأيّ غرض، ومدّة الاحتفاظ بها، وحقّك في الوصول إليها أو تصحيحها أو طلب حذفها. ' +
      'يكتب كل مكتب إشعاره الخاص، ويحلّ محلّ هذا النصّ.',
    textEn:
      'SAMPLE TEXT — for demonstration only. This notice explains which data the office collects ' +
      `at the "${touchpoint}" stage, for what purpose, how long it is kept, and your right to ` +
      'access, correct or ask for its deletion. Each office writes its own notice, which replaces ' +
      'this one.',
  };
}
