import type { DpiaSignatureRow } from '@ibms/db';

/**
 * MODULE 11 item 9 — THE OFFICIAL FORM, WORD FOR WORD.
 *
 * This file is the ONE place the form's text lives: the screen reads it from the api and the printed
 * sheet is drawn from it. Nothing here is ours. Every string is the directorate's own, from the block
 * in `docs/forms/dpia-official-form.md`, with only the PDF extraction undone (a swapped lam-alef, a
 * mirrored bracket). Its spelling stays its own: «إسم», «الإستشارة», «ممارسه حقوقه», «خاضع».
 *
 * `dpia-official-form.config.spec.ts` counts the words of the paper against the words here, both ways.
 * A sentence of ours goes in the web dictionary, never here.
 */
export const DPIA_FORM_PAGES = 7;

export const DPIA_OFFICIAL_FORM = {
  issuer: 'مديرية حماية البيانات الشخصية',
  documentName: 'نموذج تقييم أثر حماية البيانات',
  title: 'نموذج تقييم أثر حماية البيانات (DPIA)',
  intro: [
    'إستناداً إلى أحكام قانون حماية البيانات الشخصية رقم (24) لسنة (2023)، ولما ورد النص عليه في المادة (11/ب/2)، والتي تنص على "يتولى المراقب المهام والمسؤوليات التالية":',
    'التأكد من إجراء التقييم والفحص الدوري لأنظمة قواعد البيانات وأنظمة معالجة البيانات وأنظمة المحافظة على أمن وسلامة وحماية البيانات بشكل دوري، على أن يقوم بتوثيق نتائج التقييم وإصدار التوصيات اللازمة لحماية البيانات ومتابعة تنفيذ هذه التوصيات.',
    'يتم تعبئة هذا النموذج في الحالات التالية:',
    '1. في الحالات التي ورد النص عليها في المادة (6) من تعليمات التدابير الأمنية والتقنية والتنظيمية والتي تنص على ما يلي:',
    'لتحديد مستوى خطورة البيانات محل المعالجة وتأثير مستوى الإخلال بأمن البيانات وسلامتها ونوعها وإحتماليتها إضافة إلى أثرها على حقوق الأشخاص المعنيين، يلتزم المسؤول بإعداد "تقييم أثر حماية البيانات DPIA" أثناء إجراءات المعالجة في أي من الحالتين التاليتين:',
    '1- معالجة البيانات الشخصية الحساسة أو نقلها إلى خارج المملكة.',
    '2- أي حالة أخرى يقرر المجلس إلزام المسؤول بإعداد "تقييم أثر حماية البيانات" لأجلها.',
    'ويجدر التنويه إلى أن هذا النموذج قابل للتطوير والتحديث، ويمكن استخدامه في حال عدم توفر نموذج تقييم أثر حماية البيانات (DPIA) لدى المسؤول.',
  ],
  controller: {
    heading: 'معلومات المسؤول',
    controllerName: 'إسم المسؤول',
    subject: 'موضوع تقييم أثر حماية البيانات (DPIA)',
    controllerPhones: 'أرقام التواصل',
    controllerEmail: 'البريد الإلكتروني',
  },
  officer: {
    heading: 'معلومات المراقب',
    officerName: 'إسم المراقب',
    officerPhones: 'أرقام التواصل',
    officerEmail: 'البريد الإلكتروني',
  },
  need: {
    heading: 'الحاجة إلى إجراء تقييم أثر حماية البيانات',
    guidance:
      'توضيح الحاجة إلى ضرورة إجراء تقييم أثر حماية البيانات (DPIA) – أنواع المعالجة التي سيتم إستخدامها لتحقيق الأغراض المطلوبة.',
  },
  processing: {
    heading: 'وصف المعالجة والغرض منها',
    processingNature: {
      label: 'وصف طبيعة المعالجة',
      guidance:
        'كيف سيتم جمع البيانات وإستخدامها وتخزينها وحذفها – مصدر البيانات – هل سيتم مشاركة البيانات مع جهات أخرى – كيف سيتم نقل البيانات إلى خارج المملكة – أنواع معالجة البيانات المستخدمة والتي تصنف على أنها عالية المخاطر.',
    },
    processingScope: {
      label: 'وصف نطاق المعالجة',
      guidance:
        'توضيح طبيعة البيانات ( بيانات شخصية أم بيانات شخصية حساسة – حجم البيانات التي سيتم جمعها وإستخدامها – مدة تخزين البيانات – عدد الأشخاص المعنيين بعملية المعالجة – المنطقة الجغرافية التي تغطيها عملية المعالجة)',
    },
    processingContext: {
      label: 'وصف سياق المعالجة',
      guidance:
        'توضيح طبيعة العلاقة بالشخص المعني – هل لدى الشخص المعني العلم بكيفية معالجة بياناتهم الشخصية – هل تشمل البيانات بيانات أشخاص معنيين لا يمتلكون الأهلية القانونية – هل هناك مخاوف سابقة بشأن هذا النوع من المعالجة – هل المعالجة جديدة.',
    },
    processingPurposes: {
      label: 'وصف أغراض المعالجة والهدف منها',
      guidance:
        'توضيح ما الهدف من إجراء عملية المعالجة – الأثر المنشود على الأشخاص المعنيين – ما فوائد عملية المعالجة على المستوى الداخلي والخارجي.',
    },
  },
  consultation: {
    heading: 'عملية الإستشارة',
    label: 'التشاور مع أصحاب المصلحة',
    guidance:
      'كيف ومتى سيتم طلب آراء الخبراء في مجال أمن المعلومات – تحديد الأفراد الذين سيتم إشراكهم في عملية الإستشارة – هل سيتم طلب الإستشارة من معالجي البيانات داخل الجهة.',
  },
  compliance: {
    heading: 'وصف إجراءات الإلتزام بأحكام قانون حماية البيانات الشخصية',
    guidance:
      'الأساس القانوني للمعالجة – هل تحقق المعالجة الغرض الذي جمعت البيانات من أجله – هل هناك طرق أخرى لتحقيق نفس الغرض – كيف سيتم منع تضارب المهام والأدوار الوظيفية - كيف سيتم الإلتزام بمبدأ جودة البيانات وتقليلها للحد الأدنى – مدة تخزين البيانات – المعلومات التي سيتم تقديمها للشخص المعني – كيف سيتم تمكين الشخص المعني من ممارسه حقوقه وفقاً لأحكام القانون – الإجراءات المتخذة لضمان إلتزام معالجي البيانات للقانون – كيف يتم حماية البيانات عند نقلها خارج المملكة.',
  },
  risks: {
    heading: 'تحديد وتقييم المخاطر',
    guidance: 'تقييم المخاطر وتوضيح أثرها على الشخص المعني',
    description: 'وصف مصدر الخطر وطبيعة تأثيره المحتمل على الشخص المعني',
    likelihood: {
      label: 'إحتمالية حدوث الخطر',
      values: {
        LOW: 'منخفض (قليل الحدوث)',
        POSSIBLE: 'محتمل (من قليل الى متوسط)',
        LIKELY: 'مرجح ( عالي الحدوث)',
      },
    },
    severity: {
      label: 'شدة ودرجة الخطر',
      values: { MINOR: 'طفيفة', MAJOR: 'كبيرة', SEVERE: 'شديدة' },
    },
    result: {
      label: 'نتيجة الخطر',
      values: { LOW: 'منخفضة', MEDIUM: 'متوسطة', HIGH: 'مرتفعة' },
    },
  },
  measures: {
    heading: 'التدابير المتخذة للحد من المخاطر والتقليل منها',
    guidance:
      'توضيح التدابير الأمنية والتقنية والتنظيمية المتخذة للحد من المخاطر والتقليل منها والتي تم تحديد نتيجة خطرها على أنها (منخفضة – متوسطة - مرتفعة)',
    riskNature: 'طبيعة الخطر',
    measures: 'التدابير التي تم إتخاذها للحد من الخطر والتقليل منه',
    effect: {
      label: 'تأثير إتخاذ التدابير على الخطر',
      values: {
        ELIMINATED: 'تم القضاء عليه',
        REDUCED: 'تم تقليله',
        ACCEPTED: 'تم قبوله',
      },
    },
    residualRisk: {
      label: 'المخاطر المتبقية',
      values: { LOW: 'منخفضة', MEDIUM: 'متوسطة', HIGH: 'مرتفعة' },
    },
    approved: {
      label: 'تمت الموافقة عليه',
      values: { YES: 'نعم', NO: 'لا' },
    },
  },
  documentation: {
    heading: 'توثيق عملية تقييم أثر حماية البيانات (DPIA)',
    columns: {
      item: 'العنصر',
      name: 'الإسم',
      job: 'الوظيفة',
      date: 'التاريخ',
    },
    notes: 'ملاحظات:',
    summary: 'ملخص توصية مراقب حماية البيانات الشخصية:',
    rows: {
      MEASURES_APPROVED:
        'تمت الموافقة على التدابير الأمنية والتقنية والتنظيمية من قبل:',
      RESIDUAL_RISKS_APPROVED: 'تم إعتماد المخاطر المتبقية من قبل:',
      OFFICER_RECOMMENDATION: 'توصية مراقب حماية البيانات الشخصية',
      RECOMMENDATION_ADOPTED:
        'تم إعتماد توصية مراقب حماية البيانات الشخصية من قبل:',
      RESULTS_REVIEWED: 'تم مراجعة نتائج التقييم من قبل:',
      KEPT_UNDER_REVIEW: 'سيبقى هذا التقييم خاضع للمراجعة من قبل:',
    } satisfies Record<DpiaSignatureRow, string>,
  },
} as const;

/** The rows of the last table, in the order the form prints them. */
export const DPIA_SIGNATURE_ROWS = [
  'MEASURES_APPROVED',
  'RESIDUAL_RISKS_APPROVED',
  'OFFICER_RECOMMENDATION',
  'RECOMMENDATION_ADOPTED',
  'RESULTS_REVIEWED',
  'KEPT_UNDER_REVIEW',
] as const satisfies readonly DpiaSignatureRow[];

/** The three rows under which the form prints «ملاحظات:». */
export const DPIA_ROWS_WITH_NOTES: readonly DpiaSignatureRow[] = [
  'OFFICER_RECOMMENDATION',
  'RECOMMENDATION_ADOPTED',
  'RESULTS_REVIEWED',
];

/** «(طفيفة – كبيرة – شديدة)» — how the form prints a closed list under a column's name. */
export function printedChoices(values: Readonly<Record<string, string>>) {
  return `(${Object.values(values).join(' – ')})`;
}
