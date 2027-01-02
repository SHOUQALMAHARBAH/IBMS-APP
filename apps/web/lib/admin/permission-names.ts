import { familyOf, verbOf } from './permission-matrix';
import {
  type Language,
  translate,
  type TranslationKey,
} from '../i18n/translations';
import { companyWording } from '../i18n/company-wording';

/**
 * 🔴 OWNER DECISION 127 — THE ONE HOME FOR A PERMISSION'S NAME.
 *
 * «ما في رمز صلاحية يظهر للمستخدم في أي شاشة أو رسالة: لكل صلاحية اسم عربي قصير صريح مقتطَع من
 * شرحها.» No permission CODE is ever shown to a user; every permission carries a short plain
 * Arabic name, and the code stays inside the system as a reference — on `data-code` for the
 * tests, matched by search, never rendered.
 *
 * ## 196 names, and every one of them is HERS
 *
 *   * **21 family names** — `docs/decision-144-ratified-strings.md` §٢. A family is rendered
 *     «الاسم · الفعل», which that section's own heading states.
 *   * **172 single names** — the same annex §٣, rows as written.
 *   * **2 single names** come from `docs/decision-146-ratified-strings.md` INSTEAD of annex §٣
 *     rows 4 and 5: decision 146 corrected the descriptions those two names are sliced from, and
 *     146 says in its own words that the two names follow the corrected text.
 *   * **1 single name** is in no annex-144 row at all —
 *     `docs/decision-145-renewal-permission-words-and-attach-failure.md` ratified
 *     `license-renewal.declare`'s name BEFORE the code shipped.
 *
 * 175 singles + 21 families = 196, and 175 + the 59 codes a family row covers = the 234
 * catalogue codes. `permission-names.test.ts` re-slices all 196 from those three papers AT TEST
 * TIME and compares byte for byte, so this file is a copy that cannot drift rather than a second
 * home: a test holding its own copy of her Arabic would be the second home.
 *
 * ## ⛔ ENGLISH IS NOT RULED, AND NO ENGLISH NAME IS WRITTEN HERE
 *
 * Every paper above is Arabic. Decision 127 is about the Arabic reader, and nothing says what an
 * English reader should see — so English renders exactly what it rendered before: the code. That
 * is `permissionDisplayName`'s `language !== 'AR'` branch, and it is an EMPTY CELL reported to
 * the owner, not a decision taken here.
 *
 * ⚠️ A row here is a row she gave. This is not a place to add a name you derived.
 */

/** The 21 family names (annex 144 §٢). A family is its code minus the final segment. */
export const PERMISSION_FAMILY_NAMES: Readonly<Record<string, string>> = {
  branch: 'فروع المكتب',
  claim: 'المطالبات',
  customer: 'عميل',
  department: 'أقسام المكتب',
  document: 'سجل المستندات',
  'email.integration': 'بريد المكتب الرسمي',
  employee: 'سجلات الموظفين',
  endorsement: 'تعديلات الوثائق',
  'insurance-line': 'نوع تأمين',
  insurer: 'شركة تأمين',
  'needs-assessment': 'تقييم حاجات العميل',
  opportunity: 'الفرص',
  'payment-channel': 'وسائل الدفع المعتمَدة',
  policy: 'الوثائق',
  renewal: 'حالات التجديد',
  rfq: 'طلبات عروض الأسعار',
  'risk-profile': 'ملف الخطر',
  role: 'أدوار المكتب',
  'security-config': 'إعدادات الأمان',
  'sla.policy': 'مهلة خدمة',
  vendor: 'سجل المورّدين',
};

/** The 175 single names, in catalogue order (annex 144 §٣, plus decisions 146 and 145). */
export const PERMISSION_NAMES: Readonly<Record<string, string>> = {
  'lead.create': 'يسجّل عميلاً محتملاً جديداً',
  'lead.list.read': 'يرى قائمة العملاء المحتملين ويصنّفها',
  'lead.transition': 'ينقل العميل المحتمل من حالة إلى حالة',
  'prospect.capture': 'يحوّل عميلاً محتملاً إلى عميل مرتقب',
  'prospect.read': 'يقرأ ملفات العملاء المرتقبين',
  'customer.bulk-import': 'يُدخل ملف عملاء المكتب القديم دفعةً واحدة',
  'kyc.capture': 'يجمع بيانات اعرف-عميلك ومستنداتها',
  'ubo.record': 'يسجّل المالكين المستفيدين الحقيقيين',
  'screening.run': 'يشغّل فحص العقوبات ومكافحة غسل الأموال',
  'kyc.edd.trigger': 'يفتح مسار التحقّق المعزَّز',
  'kyc.approve': 'يعتمد ملف اعرف-عميلك ويُنشّط العميل',
  'needs-assessment.approve': 'يعتمد تقييم حاجات العميل',
  'program.assemble': 'يبني ملف العميل',
  'program.read': 'يقرأ البرامج التأمينية للعملاء',
  'cross-sell.read': 'يرى فرص البيع المتقاطع المرشَّحة',
  'cross-sell.detect': 'اكتشاف البيع المتقاطع للعميل',
  'cross-sell.convert': 'يحوّل فرصة بيع متقاطع',
  'up-sell.read': 'قراءة توصيات البيع الإضافي للعميل',
  'up-sell.detect': 'اكتشاف البيع الإضافي للعميل',
  'up-sell.convert': 'يحوّل توصية بيع إضافي',
  'interaction.log': 'يسجّل تواصلاً مع عميل',
  'customer.national-id.reveal': 'يكشف الرقم الوطني كاملاً للعميل',
  'customer.360-view.read': 'يفتح سجل العميل الكامل',
  'opportunity.set-target-threshold': 'يضبط الحدّ المالي للفرصة',
  'insurer.directory.read': 'يبحث في دليل الشركات عبر المكاتب',
  'insurer.master.read': 'يقرأ السجل العام لشركات التأمين',
  'insurer.form.map': 'يربط نموذج شركة التأمين الرسمي',
  'insurer.office-form.map': 'يربط نسخة هذا المكتب وحده من نموذج شركة',
  // Module 5, owner decision 211 — the office's agreement with an insurer.
  'insurer.company.link': 'تسجيل العمل مع شركة تأمين',
  'insurer.company.unlink': 'إنهاء العمل مع شركة تأمين',
  'rfq.insurer.update': 'يحدّث حالة رد شركة تأمين على طلب عرض الأسعار',
  'rfq.communication.log': 'يسجّل سؤالاً وارداً من شركة تأمين أو رداً صادراً',
  'quotation.capture': 'يسجّل عرض سعر وصل من شركة تأمين',
  'quotation.negotiate': 'يسجّل جولة تفاوض كنسخة جديدة من العرض',
  'quotation.read': 'يقرأ عروض شركات التأمين وتاريخ نسخها',
  'comparison.build': 'يبني مصفوفة مقارنة العروض',
  'comparison.read': 'يقرأ مصفوفة مقارنة عروض شركات التأمين',
  'recommendation.discard': 'يلغي توصية كُتبت بالخطأ قبل إرسالها للعميل',
  'recommendation.draft': 'يكتب توصية الوسيط',
  'recommendation.read': 'يقرأ التوصيات وحالة اعتمادها',
  'recommendation.approve': 'يعتمد توصية فوق الحدّ المالي',
  'recommendation.send': 'يرسل التوصية المعتمَدة للعميل',
  'conflict-of-interest.disclose': 'يسجّل إفصاح تضارب المصالح الإلزامي',
  'client-decision.capture': 'يسجّل قرار العميل على التوصية المرسلة',
  'client-decision.read': 'يقرأ قرار العميل ووجهة الفرصة بعده',
  'policy.discard': 'يلغي وثيقة أُنشئت بالخطأ قبل إصدارها',
  'policy.issue': 'يسجّل ما أصدرته شركة التأمين فعلاً',
  'policy.check': 'يفحص الوثيقة الصادرة بندًا بندًا',
  'policy.deliver': 'يسجّل تسليم الوثيقة',
  'endorsement.discard': 'يلغي تعديلاً طُلب بالخطأ قبل تنفيذه',
  'endorsement.apply': 'ينفّذ تعديل الوثيقة المؤكَّد',
  'cancellation.create': 'يطلب إلغاء وثيقة',
  'refund.raise': 'طلب استرداد',
  'refund.approve': 'يعتمد استرداد مبلغ عند الحدّ المقرَّر أو فوقه',
  'refund.disburse': 'يصرف الاسترداد المعتمَد',
  'commission-reversal.create': 'ارتجاع العمولة',
  'claim.discard': 'يلغي مطالبة سُجّلت بالخطأ',
  'claim.notify': 'يسجّل إشعار مطالبة جديدة',
  'claim.register': 'يسجّل المطالبة عند شركة التأمين',
  'claim.document': 'يرفق مستندات المطالبة المطلوبة',
  'claim.assess': 'يتابع المعاينة والتحقيق على المطالبة',
  'claim.followup.manage': 'يضبط تنبيهات متابعة المطالبة ومواعيدها',
  'claim.settle.approve': 'المعتمِد الأول لتسوية مطالبة',
  'claim.settle.second-approve': 'المعتمِد الثاني لتسوية كبيرة',
  'claim.close': 'يُغلق المطالبة بعد تأكيد استلام العميل للمبلغ',
  'claims-analytics.view': 'يرى معدّل الخسارة وتحليلات المطالبات',
  'invoice.create': 'يُصدر فاتورة قسط على عميل',
  'receipt.record': 'يسجّل قبض مبلغ من عميل',
  'remittance.record': 'يسجّل توريد مبلغ إلى شركة تأمين',
  'client-accounting.read': 'يرى ما لم يُقبَض من العملاء وأعماره',
  'insurer-accounting.read': 'يرى ما يستحقّ على المكتب لشركات التأمين',
  'commission.calculate': 'يطبّق نسبة العمولة من الجدول المعتمَد',
  'commission-rate.manage': 'يعدّل اتفاقية نسب العمولة نفسها أو جدولها',
  'commission-override.raise': 'يطلب تعديلاً يدوياً على عمولة',
  'commission-override.approve': 'يعتمد تعديلاً يدوياً على عمولة',
  'commission.reconcile': 'يطابق قيد عمولة مع كشف شركة التأمين',
  'reconciliation-exception.investigate':
    'يحقّق في فرق بين كشف البنك وسجلات النظام',
  'reconciliation-exception.resolve': 'يُغلق فرق مطابقة بعد معالجته',
  'financial-report.view': 'عرض التقرير المالي',
  'service-request.manage': 'ينفّذ طلب خدمة',
  'complaint.log': 'يسجّل شكوى عميل',
  'complaint.close': 'يُغلق شكوى',
  'complaint.escalate': 'يحوّل الشكوى إلى لجنة تسوية النزاعات التأمينية',
  'sla-dashboard.view': 'يرى تأخّر المكتب عن مواعيده',
  'communication.send': 'يرسل رسالة للعميل',
  'feedback.log': 'يسجّل ملاحظة أو رأي عميل',
  'retention-case.manage': 'يدير حالة محافظة على عميل',
  'aml.alert.open': 'يتابع تنبيهات مراقبة الحركات المالية المشتبه بها',
  'aml.escalate': 'يرفع تنبيه نشاط مشتبه به إلى الجهة المختصة',
  'sanctions.screen': 'فحص العقوبات',
  'license.manage': 'يدير سجل رخصة الوسيط التنظيمية وتواريخها',
  'legal-value.read': 'يقرأ الأرقام القانونية التي يحسب بها النظام',
  'legal-value.declare':
    'يُدخل للمكتب رقماً أحالته التعليمات إلى قرار لم يصدر بعد',
  'declared-act.article-15-d.declare':
    'يُقرّ بإرسال طلب عرض أسعار لأقل من ثلاث شركات تأمين',
  'license-renewal.declare': 'يُقرّ بأن ترخيص المكتب قيد التجديد',
  'compliance-calendar.manage': 'يدير تقويم الالتزام التنظيمي',
  'risk-register.manage': 'يدير سجل مخاطر المكتب',
  'pi-policy.manage': 'يدير سجل وثيقة المسؤولية المهنية للمكتب نفسه',
  'incident.report': 'يُبلّغ عن حادثة أمنية أو حادثة خصوصية',
  'incident.contain': 'ينفّذ إجراءات احتواء الحادثة فوراً',
  'incident.classify': 'يصنّف الحادثة جوهرية أو غير جوهرية',
  'incident.classification.co-sign':
    'يوقّع ثانياً على تصنيف حادثة بأنها جوهرية',
  'incident.senior-management.notify':
    'يسجّل أن الإدارة العليا أُبلغت بحادثة جوهرية',
  'incident.notify-regulator': 'يرسل إشعار الحادثة إلى الجهات الرقابية',
  'duty-segregation.mode.declare':
    'يعلن هل المكتب يفصل طرفَي العمليات التي تحتاج شخصين',
  'conflict-of-interest.register.read': 'قراءة سجل الإفصاح عن تضارب المصالح',
  'internal-controls.view': 'يرى تقرير الاعتمادات الذاتية',
  'internal-audit.record': 'يسجّل ملاحظة تدقيق داخلي على المكتب',
  'internal-audit.close': 'يُغلق ملاحظة تدقيق داخلي بعد معالجتها',
  'audit-log.read': 'يقرأ سجل التدقيق غير القابل للتعديل',
  'document-history.read': 'يقرأ تاريخ نسخ المستند ومسار اعتماده',
  'workflow-history.read': 'يقرأ تاريخ انتقال حالات سجلّ معيّن',
  'kpi-dashboard.view': 'يرى رقماً واحداً عن كل مجال في المكتب',
  'dashboard.sales.view': 'يرى خطّ المبيعات',
  'sales-target.manage': 'يضع أهداف المبيعات لكل موظف أو فريق ويعدّلها',
  'dashboard.policy.view': 'يرى حجم الدفتر',
  'dashboard.claims.view': 'يرى مطالبات المكتب المفتوحة وقيمتها المستحقة',
  'dashboard.financial.view': 'يرى الموقف التجاري للمكتب',
  'dashboard.compliance.view': 'يرى إخفاقات المكتب في الالتزام',
  'insurer-performance.view': 'يرى تقييم شركات التأمين على أربعة محاور',
  'employee-performance.view': 'يرى إنتاجية موظف باسمه',
  'dashboard.executive.view': 'عرض لوحة الإدارة التنفيذية',
  'portfolio-analysis.view': 'يرى أين يقع دفتر المكتب',
  'profitability-analysis.view': 'يرى ما يربح المكتب فعلاً',
  'planning-export.generate': 'يُصدِّر بيانات المحفظة والسوق إلى ملف للتخطيط',
  'employee.national-id.reveal':
    'يكشف الرقم الوطني كاملاً للموظف بتبريرٍ مكتوب',
  'training.record': 'يسجّل دورة تدريبية لموظف',
  'deprovisioning.execute': 'ينفّذ قائمة سحب الوصول عند تغيّر حالة موظف',
  'information-asset.manage': 'يدير جرد أصول المعلومات بحسب المعيار الدولي',
  'dpa.approve': 'يعتمد اتفاقية معالجة بيانات من الدرجة العالية',
  'bcp-dr.manage': 'يدير خطط استمرارية العمل والتعافي من الكوارث',
  'kb.publish': 'ينشر مقالاً في قاعدة المعرفة لموظفي المكتب',
  'document.delete-override': 'تجاوز مُسجَّل لحذف مستند',
  'consent.manage': 'يسجّل موافقة العميل أو سحبها',
  'dsr.log': 'يسجّل طلب صاحب بيانات',
  'dsr.handle': 'يعمل على طلب صاحب البيانات كمسؤول مُسنَد إليه',
  'dsr.close': 'يُغلق طلب صاحب بيانات',
  'retention-schedule.update': 'تحديث جدول مدد الاحتفاظ',
  'retention-schedule.confirm': 'تأكيد المدد في جدول الاحتفاظ',
  'retention.extend': 'تمديدُ مدّةِ الاحتفاظِ بسجلّاتٍ بعينِها',
  'retention.archive.retrieve': 'استخراج سجل مؤرشف/محجوب',
  'retention.dispose.nominate': 'يرشّح دفعة إتلاف',
  'retention.dispose.approve': 'يعتمد دفعة إتلاف نهائياً',
  'legal-hold.manage': 'يضع حفظاً قانونياً على سجلات فلا تُتلَف',
  'cross-border-transfer.approve': 'يعتمد نقل بيانات شخصية خارج المملكة',
  'data-sharing.request': 'يطلب مشاركة بيانات مع طرف ثالث لحالة واحدة',
  'data-sharing.approve': 'يعتمد مشاركة بيانات مع طرف ثالث',
  'dpia.review': 'يراجع نتيجة تقييم أثر على حماية البيانات',
  'privacy-notice.read': 'يقرأ إشعار الخصوصية المنطبق على نقطة تواصل',
  'privacy-notice.publish': 'ينشر إشعار خصوصية بنسخة مُرقَّمة بلغتين',
  'ropa.manage': 'يدير سجل أنشطة المعالجة',
  'dpo-workspace.view': 'يرى مساحة عمل مسؤول حماية البيانات مجتمعة',
  'permission.read': 'يرى قائمة الصلاحيات التي يمكن إسنادها إلى دور',
  'user.manage': 'يُنشئ حسابات الدخول ويلغيها',
  'diagnostics.view': 'يرى نصّ الخطأ التقني الذي يرسله الخادم',
  'provider.office-state.read': 'قراءة حالة مكاتب الوساطة المسجَّلة',
  'provider.office.register': 'تسجيل مكتب وساطةٍ جديد',
  'provider.office.administrator.invite': 'دعوة المسؤول الأول لمكتب وساطة',
  'provider.insurance-company.administrator.invite':
    'دعوة المسؤول الأول لشركة تأمين',
  'provider.insurer.register': 'تسجيل شركة تأمين على المنصة',
  'access-recertification.cycle.start': 'يبدأ دورة مراجعة الصلاحيات',
  'access-recertification.review': 'يقرّر في بند مراجعة',
  'access-recertification.review.routine':
    'يجعل بنود المراجعة تُوزَّع على هذا الشخص أولاً',
  'encryption-key.read': 'يرى بيانات مفاتيح التشفير',
  'lead.all-owners.read': 'يرى العملاء المحتملين الذين يملكهم موظفون آخرون',
  /*
   * 🔴 OWNER DECISION 187 RULING 1 — her own name for message 66's one new code.
   *
   * ⚠️ IT IS IN **HER** MAP RATHER THAN THE AWAITING ONE, because she wrote it: ruling 1 states
   * «اسم الصلاحية: «نقل العميل لموظف آخر»». `permission-names.test.ts` SLICES it from
   * `docs/decision-187-transfer-details-and-claims-first.md` at test time, the same way
   * `license-renewal.declare` is sliced from decision 145 rather than from annex 144 — so this
   * line cannot be edited here without the test failing.
   */
  'customer.owner.transfer': 'نقل العميل لموظف آخر',
  'customer.all-owners.read': 'يفتح ملف أي عميل في المكتب ولو كان لموظف آخر',
  'customer-file.all-owners.read': 'يفتح الملف التجاري لأي عميل في المكتب',
  'policy.all-owners.read': 'يقرأ أي وثيقة في المكتب ولو لم تكن لعميله',
  'claim.all-owners.read': 'يرى كل مطالبات المكتب لا مطالبات عملائه وحدهم',
  'endorsement.all-owners.read':
    'يقرأ أي تعديل وثيقة في المكتب ولو لم يكن لعميله',
  'recommendation.all-owners.read':
    'يقرأ أي توصية وسيط في المكتب ولو لم يكتبها',
  'sla.holiday.create': 'يضيف عطلة رسمية إلى التقويم',
  'sla.policy.regulatory': 'يغيّر ادّعاء النظام بأن المهلة مطلوبة قانوناً',
  'sla.timer.pause': 'يوقف عدّاد مهلة مؤقتاً ويعيده',
};

/**
 * The verb word beside a family name — PROMOTED from `PermissionMatrix.tsx`, never copied.
 *
 * Annex 144 §٤ says a family permission written inside a text becomes «اسم العائلة · الفعل»
 * **«كما تُعرَض في المصفوفة»** — as the matrix displays it. So the matrix's own verb words are
 * the source, and a second map here would be a second home for that agreement.
 */
export const VERB_LABEL: Record<
  string,
  | 'roleVerbView'
  | 'roleVerbCreate'
  | 'roleVerbEdit'
  | 'roleVerbDelete'
  | 'roleVerbDeactivate'
  | 'roleVerbManage'
> = {
  read: 'roleVerbView',
  view: 'roleVerbView',
  create: 'roleVerbCreate',
  update: 'roleVerbEdit',
  delete: 'roleVerbDelete',
  deactivate: 'roleVerbDeactivate',
  manage: 'roleVerbManage',
};

/**
 * 🔴 NAMES THE ENGINEER WROTE, FOR CODES HER PAPERS HAVE NO ROW FOR — AND A SEPARATE MAP BECAUSE
 * THEY ARE NOT HERS.
 *
 * ## Why these are not in `PERMISSION_NAMES`
 *
 * That map is decision 127: 175 rows, every one RE-SLICED from her own papers at test time and
 * compared byte for byte. Putting a sentence of mine in it would make that proof a lie about one
 * row while still passing for the other 174 — the worst of both, because the file's whole claim is
 * «every name that ships is ratified».
 *
 * ## And why they ship at all rather than being left blank
 *
 * `permissionNameAr`'s last fallback is the CODE, which on the roles screen puts a Latin
 * identifier in an Arabic column — decision 160 ruling 2's own defect, one level over. A code is a
 * true answer and a poor one, and these two codes were minted by rulings that give a role a
 * screen: the reader she is granting it TO is the one who would meet the Latin.
 *
 * ⚠️ SO EACH ROW IS A REQUEST, NOT A DECISION. Both are on her answer sheet in
 * `docs/arabic-written-by-engineer.md`; when she rules on one, it moves into `PERMISSION_NAMES`
 * and out of here, and `permission-names.test.ts` asserts this map holds EXACTLY these two so a
 * third cannot arrive quietly.
 *
 * ⛔ And decision 180 ruling 1 does NOT cover these. It gives the engineer refusal and error
 * sentences; a permission name is a ratified table row (127, 144 §٣, 145, 146), which ruling 3
 * keeps out. That is precisely why they are declared here instead of simply written.
 */
/**
 * FAMILY names the engineer wrote — the same arrangement as the single names below, one level up.
 *
 * ## Why two codes forced two FAMILY names
 *
 * `buildMatrix` makes a five-state row out of any family with TWO or more CRUD-verb members.
 * `commission-rate` had one (`manage`) and `retention-schedule` had one (`update`); owner decisions
 * 167/7 and 167/9 gave each of them a `read`, so both families crossed that threshold and became
 * matrix ROWS — and a row's heading comes from `familyDisplayName`, whose fallback is the raw
 * family string. «commission-rate» in an Arabic column is decision 160 ruling 2's own defect.
 *
 * ⚠️ SO THIS IS A CONSEQUENCE OF HER TWO RULINGS RATHER THAN A CHOICE, and it is worth saying
 * plainly: splitting a read out of a write can reshape the roles screen, because the screen's shape
 * is DERIVED from the catalogue. Nothing was hard-coded into a new shape.
 *
 * ⛔ And annex 144 §٢'s twenty-one families are untouched — `PERMISSION_FAMILY_NAMES` still holds
 * exactly hers, proven byte-for-byte, and `permission-names.test.ts` asserts this map holds exactly
 * these two.
 */
export const PERMISSION_FAMILY_NAMES_AWAITING_RATIFICATION: Readonly<
  Record<string, string>
> = {
  /*
   * Both are SLICED from a ratified row of the same family rather than composed, which is the
   * nearest thing to her own words available: «اتفاقية نسب العمولة» is the opening noun phrase of
   * `commission-rate.manage`'s ratified name, and «جدول مدد الاحتفاظ» is the whole of the noun
   * phrase inside `retention-schedule.update`'s. Both slices are asserted at test time.
   */
  'commission-rate': 'اتفاقية نسب العمولة',
  'retention-schedule': 'جدول مدد الاحتفاظ',
};

/**
 * 🔴 OWNER DECISION 221 (MODULE 6's Q4 AND Q5) — «your names and titles stand (decision 191); name
 * the three permission families too».
 *
 * Modules 5 and 6 each minted a `read` + `manage` pair, and `buildMatrix` makes a five-state ROW
 * out of any family with two CRUD-verb members — so `insurer-agreement`, `insurance-application`
 * and `cover-note` became matrix rows whose heading fell through `familyDisplayName` to the raw
 * family string: three Latin identifiers in an Arabic column, decision 160 ruling 2's own defect.
 *
 * ## Why a THIRD map and not a row in either of the two above
 *
 * `PERMISSION_FAMILY_NAMES` is annex 144 §٢'s twenty-one, re-sliced from her paper at test time.
 * `PERMISSION_FAMILY_NAMES_AWAITING_RATIFICATION` holds names SLICED FROM A RATIFIED ROW of the
 * same family, and its test proves that slice — these three families have no ratified row to
 * slice from, so adding them there would make that proof fail or, worse, be loosened to pass.
 *
 * These are the engineer's words under decision 191, which the owner said stand. Each is the
 * noun its own screen is already headed by — «طلب التأمين» and «مذكرة التغطية» are module 6's
 * tab words, «اتفاقية شركة التأمين» is module 5's tab — and each is in the register
 * (`docs/arabic-written-by-engineer.md` §٥٧), which `permission-names.test.ts` asserts.
 *
 * ⚠️ `data-transfer` IS NOT HERE, and that is measured rather than forgotten: it has ONE code
 * (`data-transfer.read`), so it never becomes a row and is shown by its own name as a toggle.
 */
export const PERMISSION_FAMILY_NAMES_BY_ENGINEER: Readonly<
  Record<string, string>
> = {
  'insurer-agreement': 'اتفاقية شركة التأمين',
  'insurance-application': 'طلب التأمين',
  'cover-note': 'مذكرة التغطية',
  // MODULE 13 (2026-12-27) — three more, each the heading of its own screen; register §٦٣.
  'broker-move': 'تنقّل العملاء بين الوسطاء',
  'co-brokerage': 'الوساطة المشتركة',
  'license.wind-down': 'العقود بعد وقف الترخيص',
  // MODULE 15 (2026-12-28) — one more; register §٦٥.
  'aml.program': 'مدير الإخطار وتقييم المخاطر السنوي',
  // MODULE 12 (2026-12-29) — three more; register §٦٧.
  'regulator-submission': 'ما يُقدَّم إلى البنك المركزي كل سنة',
  'brokerage-statement': 'كشف أعمال الوساطة السنوي',
  'insurer-violation': 'مخالفات شركات التأمين',
};

export const PERMISSION_NAMES_AWAITING_RATIFICATION: Readonly<
  Record<string, string>
> = {
  /*
   * OWNER DECISION 167/7 — the reading half of the commission-rate window.
   *
   * Modelled on `commission-rate.manage`'s ratified row beside it: the same noun phrase «اتفاقية
   * نسب العمولة», the verb «يرى» taken from her own ruling («الالتزام يرى النسب»), and «ولا
   * يعدّلها» to say what it withholds — because a reader comparing the two rows on the matrix has
   * to be able to tell them apart.
   */
  'commission-rate.read': 'يرى اتفاقية نسب العمولة وجدولها ولا يعدّلها',
  /*
   * OWNER DECISION 167/9 — the reading half of the retention schedule, and the code her one
   * explicit exception grants.
   *
   * «جدول مدد الاحتفاظ» is taken byte-for-byte from `retention-schedule.update`'s ratified row, so
   * the three rows of that family read as one family; «يرى … ولا يعدّله» matches the commission
   * pair's wording above for the same split, so the matrix says the same thing the same way twice.
   */
  'retention-schedule.read': 'يرى جدول مدد الاحتفاظ ولا يعدّله',
  /*
   * OWNER DECISION 168 — the platform operator's deactivate / reactivate pair.
   *
   * Her own two words, «تعطيل» and «إعادة تفعيل», joined to what they act on. ⚠️ The JOIN is the
   * engineer's, which is why this is here rather than in her map: the words are hers and the
   * sentence is not.
   */
  'provider.organization.deactivate':
    'يعطّل مكتب وساطة أو شركة تأمين على المنصّة ويعيد تفعيلها — بلا حذف',
  /*
   * OWNER DECISION 135, and the noun phrase is HERS — «الأرقام القانونية» is decision 173 row 1's
   * ratified screen title, which is also the opening phrase of `legal-value.read`'s own shipped
   * description («يقرأ الأرقام القانونية التي يحسب بها النظام»). Sliced, asserted at test time.
   *
   * ⚠️ THE VERBS AND THE JOIN ARE THE ENGINEER'S, which is why this sits here and not in her map:
   * «يُدخل» is the word `legal-value.declare`'s own description uses for the same act one family
   * over, and «يصحّح» is decision 173 row 3's ratified button «تصحيح» as a verb. The sentence is
   * composed; the words are not invented. Register row in `docs/arabic-written-by-engineer.md`.
   */
  'provider.legal-value.declare':
    'يُدخل الأرقام القانونية لكل المكاتب ويصحّح ما أُدخل خطأً',
  /*
   * 🔴 WALK FINDING S7's CODE, AND ITS NAME IS THE ENGINEER'S — 22 December 2026.
   *
   * ⚠️ AND THIS TEST IS WHAT STOPPED ME PUTTING IT IN HER MAP. My first attempt added a line to
   * `PERMISSION_NAMES` and eight tests went red at once: decision 127 is «the permission names are
   * HERS, byte for byte», `PERMISSION_NAMES` is SLICED from `docs/decision-144-ratified-strings.md`
   * at test time, and a 177th entry there is a name credited to her that she has never read.
   * ⛔ Decision 180 ruling 1's amendment does not reach this: it is bounded to refusals and errors.
   *
   * ⚠️ «المصادقة الثنائية» IS NOT INVENTED — it is the shipped phrase on «الأمان», the tab every
   * employee enrols from, and the heading this repair's own panel block carries. What the engineer
   * supplies is the VERB and the join: «يُزيل» against `user.manage`'s ratified «يُنشئ … ويلغيها»,
   * because the pair sits adjacent on the matrix and a reader has to tell them apart.
   *
   * ⛔ «يُزيل» RATHER THAN «يحذف», deliberately: what goes is the PAIRING, not the account, and
   * «يحذف مُصادِق» would read to an administrator as deleting something of the person's.
   *
   * ⟶ Register row in `docs/arabic-written-by-engineer.md`.
   */
  'user.mfa.reset': 'يُزيل المصادقة الثنائية عن حساب شخص آخر ليقترن من جديد',
  /*
   * 🔴 MODULE 5, OWNER DECISION 211 ANSWER 6 — the two agreement codes, AND THEIR NAMES ARE THE
   * ENGINEER'S. Her answer settled WHO HOLDS them («no role in any real office and none in the
   * new-office template») and said nothing about what they are called.
   *
   * ⚠️ «اتفاقية المكتب مع شركة تأمين» is assembled from shipped words — «الاتفاقية» is the v5
   * dictionary's own sheet name and «شركة تأمين» is `vendTypeInsurer` — and «مُددها» is the word
   * the durations screen is headed by. The verbs and the join are not hers.
   *
   * ⟶ Register rows in `docs/arabic-written-by-engineer.md` §٥٤.
   */
  'insurer-agreement.read': 'يقرأ اتفاقية المكتب مع شركة تأمين',
  'insurer-agreement.manage':
    'يسجّل اتفاقية المكتب مع شركة تأمين ويعدّل مُددها',
  /*
   * MODULE 6 (2026-12-24) — five names, the engineer's. The nouns are the screens' own words
   * («سجلّ إرسال البيانات», «طلب التأمين», «مذكرة التغطية»), registered in §٥٦.
   */
  'data-transfer.read': 'يقرأ سجلّ إرسال البيانات إلى شركات التأمين',
  'insurance-application.read': 'يقرأ طلبات التأمين المقدَّمة إلى الشركات',
  'insurance-application.manage':
    'يسجّل طلب التأمين وردّ الشركة ويُصدر كتابَي القبول والاعتذار',
  'cover-note.read': 'يقرأ مذكرات التغطية',
  'cover-note.manage': 'يسجّل مذكرة التغطية ويرفع ملفها',
  // MODULE 3 (2026-12-27) — the engineer's words, §٦٢.
  'mandate.read': 'يقرأ تفويضات العملاء',
  'mandate.request': 'يطلب التفويض من العميل',
  'mandate.withdraw': 'يسجّل سحب العميل لتفويضه',
  'mandate-text.publish': 'يكتب نصّ التفويض',
  'privacy-notice.notify': 'يبلّغ العملاء بتغيير إشعار الخصوصية',
  'customer-import.correct': 'يصحّح صفوف الاستيراد المرفوضة',
  'customer.disability.manage': 'يسجّل إعاقة العميل ويفتح تقريره الطبي',
  // MODULE 10 (2026-12-25) — six codes for following a claim; the engineer's words, §٦٠.
  'claim.decision.record': 'يسجّل قرار الشركة على المطالبة كما وصل',
  'claim.customer.inform': 'يسجّل تبليغ العميل بقرار الشركة على مطالبته',
  'claim.reassign': 'ينقل المطالبة إلى موظف مسؤول آخر',
  'claim.medical-document.read': 'يفتح التقرير الطبي المرفق بالمطالبة',
  'claim.required-papers.manage': 'يعدّل قائمة الأوراق المطلوبة للمطالبة',
  'claim.adjuster.record': 'يسجّل مسوّي الخسائر على المطالبة',
  // MODULE 13 (2026-12-27) — six codes for customers moving between brokers, co-brokerage and
  // the contracts served after the licence stops; the engineer's words, §٦٣.
  'broker-move.read': 'يقرأ سجلّات تنقّل العملاء بين الوسطاء',
  'broker-move.manage': 'يسجّل قدوم عميل من وسيط آخر أو مغادرته',
  'co-brokerage.read': 'يقرأ اتفاقيات الوساطة المشتركة',
  'co-brokerage.manage': 'يسجّل اتفاقية وساطة مشتركة ويكمل شروطها',
  'license.wind-down.read': 'يقرأ العقود المخدومة بعد وقف الترخيص',
  'license.wind-down.manage': 'يسجّل من يتابع العقد بعد وقف الترخيص',
  // MODULE 15 (2026-12-28) — eight codes of know-your-customer and anti-money-laundering; the
  // engineer's words, §٦٥. The two RENAMED codes keep the names she ratified in decision 144.
  'aml.alert.close': 'يُغلق تنبيه مراقبة الحركات المالية',
  'watchlist.national.import': 'يستورد القائمة الوطنية الأردنية وينشرها',
  'screening.list-age.manage': 'يحدّد أقصى عمر مقبول لقوائم العقوبات',
  'customer.pep.declare': 'يسجّل جواب العميل عن المناصب العامة البارزة',
  'risk-rating.review': 'يراجع تصنيف درجة مخاطر العميل',
  'aml.program.read': 'يقرأ سجلّ مدير الإخطار وتقييم المخاطر السنوي',
  'aml.program.manage': 'يسجّل مدير الإخطار ونائبه وتقييم المخاطر السنوي',
  'suspicion.manage': 'يبتّ في بلاغات الاشتباه ويسجّل إخطار الوحدة',
  // MODULE 12 (2026-12-29) — eleven codes; the engineer's words, register §٦٧.
  'complaint.mechanism.manage': 'يكتب جهة اتصال الشكاوى في المكتب',
  'training.read': 'يقرأ سجلّ التدريب وساعات كل موظف',
  'regulator-submission.read': 'يقرأ ما أُرسل إلى البنك المركزي عن كل سنة',
  'regulator-submission.manage':
    'يسجّل ما أُرسل إلى البنك المركزي ونهاية السنة المالية',
  'brokerage-statement.read': 'يقرأ كشف أعمال الوساطة السنوي ويُنزّله',
  'brokerage-statement.manage':
    'يكتب أسباب قلّة الشركات أو تركّز النشاط ونسبة المكتب',
  'insurer-violation.read': 'يقرأ سجلّ مخالفات شركات التأمين',
  'insurer-violation.manage':
    'يسجّل مخالفة شركة التأمين وتاريخ إعلام البنك المركزي',
  'regulator-correspondence.record': 'يسجّل مراسلة مع البنك المركزي',
  'opening-balance.record': 'يُدخل الأرصدة الافتتاحية', // MODULE 7, §٦٩
  'customer-fee.record': 'يسجّل أجراً من العميل بإقرار مكتوب', // MODULE 9, §٧٤
  'invoice.cancel': 'يلغي فاتورة لم يُحصَّل منها شيء', // MODULE 7, §٦٩
  'regulator-correspondence.read': 'يقرأ مراسلات البنك المركزي',
  'audit.daily-report.read': 'يقرأ تقرير ما فعله الموظفون في اليوم السابق',
  // MODULE 16 (2026-12-30) — ten codes; the engineer's words, register §٦٨.
  'job-title.manage': 'يكتب المسمّيات الوظيفية في المكتب',
  'employee.fitness.read': 'يقرأ مؤهّلات الموظف وخبرته وامتحانه',
  'employee.fitness.manage': 'يسجّل مؤهّلات الموظف وخبرته وامتحانه',
  'office-vacancy.read': 'يقرأ شغور المراكز وكفاية الكادر',
  'office-vacancy.manage': 'يسجّل شغور مركز ومن يغطّيه',
  'declared-act.staff-vacancy.declare': 'يتابع عملاً والمركز شاغر بإقرار مكتوب',
  'declared-act.two-types.declare': 'يسجّل شخصاً واحداً للحياة والعام بإقرار',
  'dpo-officer.read': 'يقرأ ملف مسؤول حماية البيانات',
  'dpo-officer.manage': 'يسجّل مسؤول حماية البيانات وأوراقه',
  'employee.hand-over': 'يسلّم أعمال موظف يترك العمل',
  // MODULE 11 (2026-12-31) — six codes; the engineer's words, register §٧٠.
  'backup-deletion.request': 'يطلب حذف نسخة احتياطية',
  'backup-deletion.approve': 'يوافق على حذف نسخة احتياطية أو يرفضه',
  'dpia-assessment.read': 'يقرأ تقييمات أثر حماية البيانات',
  'dpia-assessment.manage': 'يعبّئ تقييم أثر حماية البيانات',
  'dpia-assessment.sign': 'يوقّع تقييم أثر حماية البيانات',
  'office-data.export': 'يُخرج نسخة من بيانات المكتب كلها',
  // MODULE 17 (2027-01-04) — what the customer receives; the engineer's words, register §٧٥.
  'customer-statement.prepare': 'يُعدّ كشف حساب العميل ويرسله',
  'customer-message.read': 'يقرأ ما أُرسل للعملاء وما لم يصل',
  'customer-statement.schedule.manage': 'يختار إرسال كشوف الحساب تلقائياً',
  // MODULE 18 (2027-01-02) — three codes for renewal; the engineer's words, register §٧١.
  'renewal.window.manage': 'يحدّد متى يبدأ المكتب العمل على تجديد الوثائق',
  'renewal.notice.record': 'يسجّل إشعار التجديد من الشركة وإبلاغ العميل',
  'renewal.rate.read': 'يقرأ نسبة تجديد الوثائق',
  // MODULE 8, §٧٢
  'trust-account.read': 'يطّلع على حساب الأمانة',
  'trust-account.manage': 'يدير حساب الأمانة وكشوف البنك',
  'money-settings.manage':
    'يحدّد وسائل الدفع وأنواع الأقساط التي لا يستلمها المكتب',
  'cheque.record': 'يسجّل الشيكات وخطواتها',
  'claim-money.record': 'يسجّل كيف ذهب مال المطالبة',
  // CLOSING STAGE 1 (2027-01-08) — register §٧٩.
  'office-form.manage': 'يدير نماذج المكتب ودرجات سرّية خاناتها',
  'office-application.read': 'يطّلع على طلبات التأمين',
  'office-application.fill': 'يملأ طلبات التأمين ويرفع نسختها الموقّعة',
  'field-grade.read': 'يطّلع على جدول درجات سرّية الخانات',
  'privacy-round.record': 'يسجّل جولات الخصوصية الدورية ويفحص عيّناتها',
  'access.temporary.grant': 'يمنح صلاحية مؤقتة تنتهي وحدها',
  'access.request': 'يطلب صلاحيات لموظف في قسمه',
  'privacy-report.issue': 'يصدر تقرير حالة الخصوصية',
  'office-standard.manage': 'ينشر معايير المكتب وإجراءاته باسمه',
  'office-standard.read': 'يقرأ معايير المكتب وإجراءاته ويقرّ بقراءتها',
  // MODULE 13 part 2 (2027-01-07) — register §٧٧.
  'needs-questionnaire.manage': 'يكتب أسئلة المكتب في تقييم الاحتياجات',
  'carried-premium.pay.request': 'يطلب دفع قسط حمله المكتب للشركة ويسجّل دفعه',
  'carried-premium.pay.approve': 'يوافق على دفع قسط حمله المكتب للشركة',
  'partner-share.read': 'يطّلع على حصص الوسطاء الشركاء من العمولة وينزّل كشوفها',
  'partner-share.pay': 'يسجّل دفع حصة وسيط شريك',
  'voucher.cancel.request': 'يطلب إلغاء سند قبض أو صرف',
  'voucher.cancel.approve': 'يوافق على إلغاء سند قبض أو صرف',
  'ledger.read': 'يطّلع على الدفتر المحاسبي وقوائمه',
  'ledger.accounts.manage': 'يدير دليل الحسابات وقواعد الترحيل',
  'ledger.entry.prepare': 'يطلب قيداً يدوياً أو أرصدة البداية أو عكس قيد',
  'ledger.entry.approve': 'يوافق على القيود اليدوية وعكس القيود',
  'ledger.period.close': 'يقفل الشهور والسنة المالية',
  'ledger.period.reopen': 'يوافق على فتح شهر مقفل',
  'uncollected-debt.close.request': 'يطلب إقفال دين لن يُحصَّل',
  'uncollected-debt.close.approve': 'يوافق على إقفال دين لن يُحصَّل',
  'declared-act.barred-premium.declare':
    'يستلم قسطاً من الأنواع الممنوعة بإقرار مكتوب',
  'declared-act.unpaid-premium.declare':
    'يسجّل قسطاً غير مدفوع على المكتب بإقرار مكتوب',
  // MODULE 19 PART 1 (2026-12-24) — the seven codes of an insurance company; the engineer's words.
  'gate.request.read': 'يقرأ طلبات العروض الواردة إلى شركته',
  'gate.request.handle': 'يعالج الطلب الوارد: ينقل حالته ويطلب معلومات ويعتذر',
  'gate.quotation.prepare': 'يُعِدّ سعر العرض ويرسله للاعتماد',
  'gate.quotation.approve': 'يعتمد سعر العرض فيُرسَل إلى المكتب',
  'gate.application.handle': 'يستلم طلب التأمين ويردّ عليه كتابةً',
  'gate.figures.read': 'يقرأ مؤشرات شركته في البوابة',
  'gate.pricing-mode.declare': 'يحدّد أن التسعير والاعتماد بشخصين أو بشخص واحد',
  'gate.policy.issue':
    'يُصدر الوثيقة على العرض الذي اختاره العميل، ويردّ على تغييراتها',
  'gate.medical-document.read':
    'يفتح الأوراق الطبية التي أرسلتها المكاتب إلى شركته',
  'gate.renewal-notice.send':
    'يُخبر المكتب إن كانت شركته ترغب في تجديد الوثيقة',
  'gate.receivable.record': 'يسجّل ما وصل شركته من المكاتب عن وثائقها',
  'gate.company-profile.manage':
    'يعدّل أيام راحة شركته ومعلومات الاتصال التي تقرؤها المكاتب',
  /*
   * 🔴 OWNER DECISION 189 RULING 4's CODE, AND ITS NAME IS THE ENGINEER'S.
   *
   * ⚠️ «نصّ الموافقة» IS NOT INVENTED — it is decision 189's own phrase, used throughout her
   * paper's rulings 1 and 3 («نصّ الموافقة يكتبه كل مكتب ويعدّله»). What the engineer supplies is
   * the VERB and the join.
   *
   * ⛔ «يكتب … ويعدّله» RATHER THAN «ينشر»: her ruling 3's own verbs are «يكتبه ويعدّله», and
   * «publish» is the mechanism rather than the act — an administrator reading the matrix is
   * deciding who may WRITE the office's consent text, and «ينشر» would make the versioning sound
   * like the point.
   *
   * Register row in `docs/arabic-written-by-engineer.md`.
   */
  'consent-text.publish': 'يكتب نصّ الموافقة لمكتبه ويعدّله',
  /*
   * 🔴 OWNER DECISION 200 RULING 1's CODE, AND ITS NAME IS THE ENGINEER'S.
   *
   * ⚠️ «أيامَ عطلتِه الأسبوعية» IS HER OWN PHRASE — ruling 1 reads *«كلُّ مكتبٍ يحدّد أيامَ عطلتِه
   * الأسبوعية»*, so the noun is sliced rather than composed. What the engineer supplies is the VERB.
   *
   * ⛔ «يُعلن» RATHER THAN «يحدّد», which is a departure from her own verb and has a reason: in this
   * product the act is a DECLARATION added to a chain, and «يحدّد» reads as setting a value that
   * replaces the previous one — which is exactly what this never does. ⟶ «يُعلن» is the verb
   * `legal-value.declare` already uses for the same shape of act one family over.
   *
   * ⛔ And NOT «أسبوع العمل»: an administrator reading the matrix is deciding who may change what
   * the office RESTS on; the working week is the consequence, and naming it would read as a report.
   *
   * Register row in `docs/arabic-written-by-engineer.md`.
   */
  'calendar.working-week.declare': 'يُعلن أيامَ عطلةِ مكتبِه الأسبوعية',
};

/** The separator between a family name and its verb, as annex 144 §٢'s heading writes it. */
export const FAMILY_VERB_SEPARATOR = ' · ';

/**
 * A permission's Arabic name — the single name, or «family · verb», or the code.
 *
 * ⛔ ARABIC BY CONSTRUCTION, and the hard-coded `'AR'` is the point rather than an oversight.
 * These names are ratified in Arabic and English is unruled, so the verb half is resolved from
 * the Arabic dictionary too: a composed name is either wholly hers or it is not her name at all.
 * The callers that must respect the reader's language go through `permissionDisplayName`.
 *
 * The final fallback to the CODE is reachable: this is called with codes that arrive from the
 * API, and a code the catalogue has withdrawn between a page load and a render has no name. A
 * code is a poor answer and it is a true one; inventing a name would be neither.
 */
export function permissionNameAr(code: string): string {
  const own = PERMISSION_NAMES[code];
  if (own) return own;
  /*
   * ⚠️ HERS FIRST, ALWAYS. A ratified row wins over an engineer-written one for the same code, so
   * the day she rules on one of these the product follows her the moment the row lands — and a
   * stale entry left behind here can never shadow it.
   */
  const awaiting = PERMISSION_NAMES_AWAITING_RATIFICATION[code];
  if (awaiting) return awaiting;
  const family =
    companyWording('AR', `family:${familyOf(code)}`) ??
    PERMISSION_FAMILY_NAMES[familyOf(code)];
  if (!family) return code;
  const verbKey = VERB_LABEL[verbOf(code)];
  if (!verbKey) return family;
  return (
    family + FAMILY_VERB_SEPARATOR + translate('AR', verbKey as TranslationKey)
  );
}

/**
 * What a reader of THIS language is shown in place of the code.
 *
 * Arabic: her name. English: the code, unchanged — see the English note in this file's header.
 */
export function permissionDisplayName(
  code: string,
  language: Language,
): string {
  return language === 'AR' ? permissionNameAr(code) : code;
}

/**
 * A FAMILY's heading on the matrix — its ratified name, with the verbs rendered beside it as the
 * checkbox labels rather than joined into the heading.
 *
 * Separate from `permissionDisplayName` because a family is not a code: `branch` is not something
 * anybody can hold, and passing it to the code path would compose «فروع المكتب · <verb>» out of
 * `verbOf('branch')`, which is the whole string.
 */
export function familyDisplayName(family: string, language: Language): string {
  if (language !== 'AR') return family;
  // Hers first, always — see the note on `permissionNameAr`. (An insurance company reads its own
  // two administration families as «فروع الشركة» / «أقسام الشركة» — module 19 item 9; for every
  // other reader `companyWording` answers `undefined`.)
  return (
    companyWording('AR', `family:${family}`) ??
    PERMISSION_FAMILY_NAMES[family] ??
    PERMISSION_FAMILY_NAMES_AWAITING_RATIFICATION[family] ??
    PERMISSION_FAMILY_NAMES_BY_ENGINEER[family] ??
    family
  );
}

/** Every code whose name a search should match — used so an Arabic query finds an Arabic row. */
export function permissionSearchHaystack(
  code: string,
  language: Language,
  description: string | null,
): string {
  return [code, permissionDisplayName(code, language), description ?? '']
    .join(' ')
    .toLowerCase();
}
