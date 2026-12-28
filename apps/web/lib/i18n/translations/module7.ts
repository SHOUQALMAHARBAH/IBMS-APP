/**
 * MODULE 7 — issuance and the invoice, and what was left from module 4 (owner decision 236).
 *
 * Written by the engineer under decisions 180 and 191, registered in
 * `docs/arabic-written-by-engineer.md`. ⛔ No sentence here says a commission is taken off an invoice
 * or a remittance: the premium is gross everywhere (owner decision 225, and «قرارات ٩ تشرين الأول» رقم ١).
 */
export const MODULE7 = {
  AR: {
    slaProcMandateEndingSoon: 'التفويض يقترب من الانتهاء',
    m7EndingUntil: 'التفويضات التي تنتهي حتى {التاريخ}. المدة من جدول المدد في الإعدادات.',
    m7EndingNoFigure: 'مدة «التفويض يقترب من الانتهاء» موقوفة في جدول المدد، فلا يظهر شيء هنا.',
    m7CollectionTextLaw: 'للعلم: المادة 15/ي/2 من التعليمات تحدّد ثلاثة أيام عمل لتسليم المبلغ للعميل. النصّ نصّ مكتبك، وتحفظ ما تكتبه.',
    m7DisabilityKindAndDuration: '{النوع} ({المدة})',
    m7DisabilityDurationOf: '{النوع}: دائمة أو مؤقتة',
    m7PnToldElse: 'سجّل أنه أُبلِغ بطريقة أخرى',
    m7PnToldElsePanel: 'إبلاغ {العميل} بطريقة أخرى',
    m7PnToldElseIntro: 'يُسجَّل باسمك أنك أبلغت العميل بإشعار الخصوصية الجديد، ولا يُرسَل إليه بعدها.',
    m7PnHow: 'كيف أُبلِغ',
    m7PnWhen: 'يوم الإبلاغ',
    m7PnRecordSave: 'سجّل الإبلاغ',
    m7PnRecorded: 'سُجِّل إبلاغ {العميل}.',
    m7PnToldRow: 'أُبلِغ في {التاريخ} ({الطريقة})، سجّله {الاسم}',
    m7PnRowSending: 'يُرسَل إليه الآن',
    m7PnRowInterrupted: 'انقطع الإرسال ولا يُعرَف إن وصله، فأبلغه بطريقة أخرى وسجّلها',
    m7PnRowFailed: 'لم يصله البريد. أعد الإرسال أو أبلغه بطريقة أخرى',
    m7ChannelEmail: 'بالبريد الإلكتروني',
    m7ChannelPhone: 'مكالمة هاتفية',
    m7ChannelInPerson: 'لقاء مباشر',
    m7ChannelText: 'رسالة نصية',
    m7ChannelLetter: 'رسالة ورقية',
    // AR-END
  },
  EN: {
    slaProcMandateEndingSoon: 'A mandate is about to end',
    m7EndingUntil: 'Mandates that end by {التاريخ}. The period comes from the durations table in the settings.',
    m7EndingNoFigure: 'The «about to end» period is switched off in the durations table, so nothing is listed here.',
    m7CollectionTextLaw: 'For information: article 15/ي/2 of the Instructions sets three working days for handing the money to the customer. The text is your office\'s own, and what you write is saved.',
    m7DisabilityKindAndDuration: '{النوع} ({المدة})',
    m7DisabilityDurationOf: '{النوع}: permanent or temporary',
    m7PnToldElse: 'Record that he was told another way',
    m7PnToldElsePanel: 'Telling {العميل} another way',
    m7PnToldElseIntro: 'It is recorded under your name that you told the customer of the new privacy notice, and nothing is sent to him afterwards.',
    m7PnHow: 'How he was told',
    m7PnWhen: 'The day he was told',
    m7PnRecordSave: 'Record it',
    m7PnRecorded: '{العميل} is recorded as told.',
    m7PnToldRow: 'Told on {التاريخ} ({الطريقة}), recorded by {الاسم}',
    m7PnRowSending: 'Being sent to him now',
    m7PnRowInterrupted: 'Sending was cut off and nobody knows whether it arrived: tell him another way and record it',
    m7PnRowFailed: 'The e-mail did not reach him. Send again, or tell him another way',
    m7ChannelEmail: 'by e-mail',
    m7ChannelPhone: 'a phone call',
    m7ChannelInPerson: 'in person',
    m7ChannelText: 'a text message',
    m7ChannelLetter: 'a letter',
    // EN-END
  },
} as const;
