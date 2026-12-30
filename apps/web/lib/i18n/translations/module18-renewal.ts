// MODULE 18 — THE RENEWAL OF POLICIES: the words every renewal screen shares.
//
// The next step, the outcome, why a renewal was lost, the standing of the insurer's notice, of
// telling the customer and of art. 29/ج's request, the kinds of term and how each changed, what
// stops a chain of years, the row on the day home, and one sentence per refusal of the api.
// The work list, the rate and the window have their own file (`module18-renewal-work.ts`), and
// so has one renewal's record (`module18-renewal-record.ts`).
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER (owner decisions 180 and 191) and is
// registered for the owner to read and change in `docs/arabic-written-by-engineer.md` §٧١.
// ⛔ None of them quotes a legal text: a rule of the law is named by its article.
// ⛔ «تجديد» here is the renewal of a CUSTOMER'S POLICY. The renewal of the office's own licence
// (owner decision 128) has its own words on its own screen, and the two are never mixed.
export const MODULE18_RENEWAL = {
  AR: {
    // ── the next step ──
    m18rStepTellEndDate: 'أبلِغ العميل بتاريخ انتهاء وثيقته',
    m18rStepTellIntent: 'أبلِغ العميل برغبة الشركة في التجديد',
    m18rStepRecordInsurerNotice: 'سجّل إشعار التجديد من الشركة',
    m18rStepRequestQuotations: 'اطلب عروضاً جديدة',
    m18rStepFollowOpportunity: 'تابِع فرصة التجديد',
    m18rStepRecordOutcome: 'سجّل نتيجة التجديد',
    m18rStepNone: 'لا خطوة باقية',

    // ── the outcome ──
    m18rOutcomeRenewedSame: 'جُدّدت مع الشركة نفسها',
    m18rOutcomeRenewedOther: 'جُدّدت مع شركة أخرى',
    m18rOutcomeLost: 'لم تُجدَّد عبر المكتب',
    m18rOutcomeNotWanted: 'العميل لا يريد التجديد',
    m18rOutcomeNone: 'انتهت بلا نتيجة مسجَّلة',

    // ── why it was lost ──
    m18rLostPrice: 'السعر',
    m18rLostCover: 'التغطية',
    m18rLostService: 'الخدمة',
    m18rLostMovedBroker: 'انتقل العميل إلى وسيط آخر',
    m18rLostWentDirect: 'تعامل العميل مع الشركة مباشرة',
    m18rLostInsurerRefused: 'رفضت الشركة التجديد',
    m18rLostRiskEnded: 'انتهى ما كان مؤمَّناً عليه',
    m18rLostUnreachable: 'تعذّر الوصول إلى العميل',
    m18rLostOther: 'سبب آخر',

    // ── the insurer's renewal notice ──
    m18rInsurerNoticeNoFigure: 'المدّة غير مسجَّلة في القيم القانونية',
    m18rInsurerNoticeNotYetDue: 'لم يحِن موعده بعد',
    m18rInsurerNoticeOnTime: 'وصل في موعده',
    m18rInsurerNoticeLate: 'وصل متأخراً',
    m18rInsurerNoticeNeverCame: 'لم يصل',

    // ── telling the customer that the insurer wishes to renew ──
    m18rIntentNoFigure: 'المدّة غير مسجَّلة في القيم القانونية',
    m18rIntentNothingToTell: 'لم تُبدِ الشركة رغبتها في التجديد بعد',
    m18rIntentDue: 'يجب إبلاغ العميل',
    m18rIntentOverdue: 'فات موعد إبلاغ العميل',
    m18rIntentToldOnTime: 'أُبلِغ العميل في الموعد',
    m18rIntentToldLate: 'أُبلِغ العميل بعد الموعد',

    // ── the renewal request (Law 11 of 2026, art. 29/ج) ──
    m18rRequestNoFigure: 'المدد غير مسجَّلة في القيم القانونية',
    m18rRequestNotDerivedCompulsory:
      'تأمين المركبات الإلزامي: لا يُستنتَج هنا شيء',
    m18rRequestBeforeTheLaw: 'عقد أُبرم قبل سريان القانون: لا يُحكَم عليه هنا',
    m18rRequestNone: 'لم يُسجَّل طلب تجديد',
    m18rRequestAgreedOtherwise: 'اتُّفق على غير ذلك',
    m18rRequestLate: 'قُدّم الطلب بعد موعده',
    m18rRequestNotYetWithInsurer: 'لم يصل الطلب إلى الشركة بعد',
    m18rRequestAwaiting: 'بانتظار ردّ الشركة',
    m18rRequestAccepted: 'قبلت الشركة الطلب',
    m18rRequestRefused: 'رفضت الشركة الطلب ضمن المدّة',
    // OWNER DECISION 243/1 — the law's own word (Law 11 of 2026, art. 29/ج).
    m18rRequestDeemedAccepted: 'يُعتبر الطلب مقبولاً حكماً',

    // ── what changed ──
    m18rTermPremium: 'القسط',
    m18rTermDeductible: 'التحمّل',
    m18rTermSumInsured: 'مبلغ التأمين',
    m18rTermLimit: 'حدّ التغطية',
    m18rTermPeril: 'خطر مغطّى',
    m18rTermExtension: 'تغطية إضافية',
    m18rTermExclusions: 'الاستثناءات',
    m18rChangeSame: 'كما هي',
    m18rChangeBetter: 'أفضل للعميل',
    m18rChangeWorse: 'أسوأ للعميل',
    m18rChangeChanged: 'تغيّرت',
    m18rChangeUnknown: 'لا يُعرَف',

    // ── what stops a chain of consecutive years ──
    m18rChainNoRecordBefore: 'لا تجديد مسجَّل قبلها',
    m18rChainAnotherInsurer: 'كانت قبلها مع شركة أخرى',
    m18rChainGapInCover: 'انقطعت التغطية بين السنتين',
    m18rChainDateNotRecorded: 'تاريخ غير مسجَّل',

    // ── which notice the customer was given ──
    m18rNoticeKindEndDate: 'تاريخ انتهاء الوثيقة',
    m18rNoticeKindInsurerIntent: 'رغبة الشركة في التجديد',

    // ── the day home ──
    m18rKindPolicyEndNotice: 'إبلاغ العميل بانتهاء وثيقته',
    m18rKindRenewalInsurerNotice: 'إشعار شركة التأمين بالتجديد',
    m18rKindRenewalWindowLine: 'موعد بدء التجديد لفرع تأمين',
    m18rHomeOpen: 'تجديدات وثائق مفتوحة',
    m18rHomeActOpen: 'افتح قائمة التجديد',
    m18rHomeRecordLine:
      '{الخطوة} · تنتهي في {التاريخ} · بقي {الأيام} من أيام العمل',
    m18rHomeRecordEnded: '{الخطوة} · انتهت في {التاريخ}',
    m18rHomeRecordNoDate: '{الخطوة}',

    // ── what the api refuses ──
    drRenewalDateInFuture:
      'هذا التاريخ بعد اليوم. يُسجَّل ما حدث فعلاً: صحّح التاريخ ثم احفظ.',
    drRenewalNoticeChannelNotApproved:
      'الواتساب غير معتمد وسيلةً لإبلاغ العميل. اختر وسيلة أخرى.',
    drPolicyEndNoticeAlreadySentToday:
      'أُرسلت إليه هذه الرسالة بالبريد اليوم وسُجّل إبلاغه. لا تُرسَل مرتين في يوم واحد.',
    drPolicyEndNoticeNeedsMailbox:
      'لم تُرسَل الرسالة: بريد المكتب غير متصل. اربطه من إعدادات البريد، ثم أرسل.',
    drPolicyEndNoticeNeedsAddress:
      'لم تُرسَل الرسالة: لا بريد إلكتروني مسجَّل لهذا العميل. أضف بريده في ملفه، ثم أرسل.',
    drPolicyEndNoticeNotSent:
      'لم تُرسَل الرسالة إلى العميل، ولم يُسجَّل إبلاغه. حاول مرة أخرى بعد قليل.',
    drRenewalStatementIsWithdrawnWithAReason:
      'لا يُلغى هذا الإقرار بلا سبب. اسحبه من «اسحب هذا الإقرار» واكتب السبب.',
    drRenewalStatementNotStanding:
      'هذا الإقرار غير قائم الآن: لم يُسجَّل، أو سُحب من قبل. حدّث الصفحة واقرأ ما في السجل.',
    drRenewalIntentNotReceivedYet:
      'لم يُسجَّل بعد أن الشركة راغبة في التجديد. سجّل إشعار الشركة أولاً، ثم أبلِغ العميل.',
    drPolicyHasNoEndDateToTell:
      'هذه الوثيقة بلا تاريخ انتهاء مسجَّل. سجّل تاريخ انتهائها في ملفها أولاً.',
    drRenewalRequestChangedMeanwhile:
      'سجّل شخص آخر على هذا التجديد في اللحظة نفسها، فلم يُحفَظ ما كتبته. أعد فتح التجديد، واقرأ ما سُجِّل، ثم سجّل من جديد.',
    m18rInstrumentCbj9: 'تعليمات البنك المركزي الأردني رقم 9 لسنة 2026',
    drRenewalRequestOutOfOrder:
      'التواريخ ليست بترتيبها: يُقدَّم الطلب، ثم يصل إلى الشركة، ثم تردّ. صحّح التواريخ ثم احفظ.',
    drRenewalEndsByItsOutcome:
      'التجديد ينتهي بتسجيل نتيجته. سجّل النتيجة من «سجّل نتيجة التجديد».',
    drRenewalOutcomeAlreadyRecorded:
      'سُجّلت نتيجة هذا التجديد من قبل، والنتيجة لا تُسجَّل مرتين.',
    drRenewalHasNoNewPolicy:
      'لم تصدر وثيقة جديدة من فرصة التجديد بعد. أصدر الوثيقة أولاً، ثم سجّل أنها جُدّدت.',
    drRenewalHasANewPolicy:
      'صدرت لهذا التجديد وثيقة جديدة. سجّل أنها جُدّدت.',
    drRenewalNoticeTermsNotReadable:
      'الشروط المعروضة غير مقروءة. اكتب لكل حدّ أو مبلغ تأمين اسماً قصيراً ومبلغه بالأرقام، ولا تكتب رقماً طويلاً في اسم أو في خطر.',
    drRenewalLostNeedsAReason: 'اختر لماذا لم تُجدَّد الوثيقة.',
    drRenewalLostOtherNeedsANote:
      'اكتب السبب في عشرة أحرف على الأقل حين تختار «سبب آخر».',
    drRenewalNeedsReasonForNoNewQuotations:
      'ساءت الشروط أو تغيّر الخطر، ووصل طلب العروض إلى {asked} من الشركات والمطلوب {min}. اكتب لماذا لم تُطلَب عروض جديدة في عشرة أحرف على الأقل، أو اطلب العروض أولاً.',
    drInsurerViolationAlreadyRecordedForPolicy:
      'سُجّلت مخالفة عن إشعار تجديد هذه الوثيقة من قبل. المخالفة الواحدة لا تُسجَّل مرتين.',
    drInsurerViolationPolicyNotThisInsurers:
      'الوثيقة المختارة ليست وثيقة للمكتب مع هذه الشركة. اختر وثيقة من وثائق الشركة نفسها.',
    drInsurerViolationNoticeNotDueYet:
      'ما زال أمام الشركة وقت لإرسال إشعارها: آخر موعد له قبل {min} يوماً من انتهاء العقد، ولم يمضِ بعد.',
    drLineNotOnTheRenewal:
      'هذه الفرصة تجديد لوثيقة واحدة، والطلب على فرع آخر. اطلب العروض على فرع الوثيقة التي تُجدَّد.',
    drA15dGroupMedicalYearsUsedUp:
      'جُدّدت هذه الوثيقة بإعفاء التأمين الطبي الجماعي عدد السنوات المتتالية التي تسمح بها المادة 15/د، بحسب سجلّات التجديد في المكتب. اطلب عروضاً من الشركات هذه السنة.',
  },
  EN: {
    m18rStepTellEndDate: 'Tell the customer when the policy ends',
    m18rStepTellIntent: 'Tell the customer that the insurer wishes to renew',
    m18rStepRecordInsurerNotice: 'Record the insurer’s renewal notice',
    m18rStepRequestQuotations: 'Ask for new quotations',
    m18rStepFollowOpportunity: 'Follow the renewal opportunity',
    m18rStepRecordOutcome: 'Record the outcome of the renewal',
    m18rStepNone: 'No step left',

    m18rOutcomeRenewedSame: 'Renewed with the same insurer',
    m18rOutcomeRenewedOther: 'Renewed with another insurer',
    m18rOutcomeLost: 'Not renewed through the office',
    m18rOutcomeNotWanted: 'The customer does not want to renew',
    m18rOutcomeNone: 'Ended with no recorded outcome',

    m18rLostPrice: 'Price',
    m18rLostCover: 'Cover',
    m18rLostService: 'Service',
    m18rLostMovedBroker: 'The customer moved to another broker',
    m18rLostWentDirect: 'The customer went to the insurer directly',
    m18rLostInsurerRefused: 'The insurer refused to renew',
    m18rLostRiskEnded: 'What was insured no longer exists',
    m18rLostUnreachable: 'The customer could not be reached',
    m18rLostOther: 'Another reason',

    m18rInsurerNoticeNoFigure: 'The period is not in the legal values',
    m18rInsurerNoticeNotYetDue: 'Not due yet',
    m18rInsurerNoticeOnTime: 'Arrived on time',
    m18rInsurerNoticeLate: 'Arrived late',
    m18rInsurerNoticeNeverCame: 'Did not arrive',

    m18rIntentNoFigure: 'The period is not in the legal values',
    m18rIntentNothingToTell: 'The insurer has not said it wishes to renew yet',
    m18rIntentDue: 'The customer must be told',
    m18rIntentOverdue: 'The day for telling the customer has passed',
    m18rIntentToldOnTime: 'The customer was told on time',
    m18rIntentToldLate: 'The customer was told after the day',

    m18rRequestNoFigure: 'The periods are not in the legal values',
    m18rRequestNotDerivedCompulsory:
      'Compulsory motor insurance: nothing is derived here',
    m18rRequestBeforeTheLaw:
      'A contract made before the law took effect: not judged here',
    m18rRequestNone: 'No renewal request is recorded',
    m18rRequestAgreedOtherwise: 'Agreed otherwise',
    m18rRequestLate: 'The request was made after its day',
    m18rRequestNotYetWithInsurer: 'The request has not reached the insurer yet',
    m18rRequestAwaiting: 'Waiting for the insurer’s answer',
    m18rRequestAccepted: 'The insurer accepted the request',
    m18rRequestRefused: 'The insurer refused the request within the period',
    m18rRequestDeemedAccepted: 'The request is deemed accepted',

    m18rTermPremium: 'Premium',
    m18rTermDeductible: 'Deductible',
    m18rTermSumInsured: 'Sum insured',
    m18rTermLimit: 'Limit of cover',
    m18rTermPeril: 'Covered peril',
    m18rTermExtension: 'Extension of cover',
    m18rTermExclusions: 'Exclusions',
    m18rChangeSame: 'Unchanged',
    m18rChangeBetter: 'Better for the customer',
    m18rChangeWorse: 'Worse for the customer',
    m18rChangeChanged: 'Changed',
    m18rChangeUnknown: 'Not known',

    m18rChainNoRecordBefore: 'No renewal is recorded before it',
    m18rChainAnotherInsurer: 'It was with another insurer before',
    m18rChainGapInCover: 'Cover was interrupted between the two years',
    m18rChainDateNotRecorded: 'A date is not recorded',

    m18rNoticeKindEndDate: 'The policy’s end date',
    m18rNoticeKindInsurerIntent: 'The insurer’s wish to renew',

    m18rKindPolicyEndNotice: 'Telling the customer his policy ends',
    m18rKindRenewalInsurerNotice: 'Insurer’s renewal notice',
    m18rKindRenewalWindowLine: 'Renewal window for an insurance line',
    m18rHomeOpen: 'Open policy renewals',
    m18rHomeActOpen: 'Open the renewal list',
    m18rHomeRecordLine:
      '{الخطوة} · ends on {التاريخ} · {الأيام} working days left',
    m18rHomeRecordEnded: '{الخطوة} · ended on {التاريخ}',
    m18rHomeRecordNoDate: '{الخطوة}',

    drRenewalDateInFuture:
      'This date is after today. Record what happened: correct the date and save.',
    drRenewalNoticeChannelNotApproved:
      'WhatsApp is not an approved way of telling the customer. Choose another.',
    drPolicyEndNoticeAlreadySentToday:
      'This message was sent to him by e-mail today and telling him is recorded. It is not sent twice in one day.',
    drPolicyEndNoticeNeedsMailbox:
      'The message was not sent: the office’s mailbox is not connected. Connect it in the e-mail settings, then send.',
    drPolicyEndNoticeNeedsAddress:
      'The message was not sent: no e-mail address is recorded for this customer. Add his address on his file, then send.',
    drPolicyEndNoticeNotSent:
      'The message was not sent to the customer, and telling him was not recorded. Try again shortly.',
    drRenewalStatementIsWithdrawnWithAReason:
      'This statement is not undone without a reason. Withdraw it with «Withdraw this statement» and write the reason.',
    drRenewalStatementNotStanding:
      'This statement does not stand now: it was not recorded, or it was withdrawn before. Refresh the page and read the record.',
    drRenewalIntentNotReceivedYet:
      'It is not recorded yet that the insurer wishes to renew. Record the insurer’s notice first, then tell the customer.',
    drPolicyHasNoEndDateToTell:
      'This policy has no recorded end date. Record its end date in its file first.',
    drRenewalRequestChangedMeanwhile:
      'Somebody else recorded something on this renewal at the same moment, so what you wrote was not saved. Open the renewal again, read what was recorded, then record it anew.',
    m18rInstrumentCbj9: 'Central Bank of Jordan Instructions No. 9 of 2026',
    drRenewalRequestOutOfOrder:
      'The dates are out of order: the request is made, then reaches the insurer, then is answered. Correct the dates and save.',
    drRenewalEndsByItsOutcome:
      'A renewal ends by recording its outcome. Record it from “Record the outcome of the renewal”.',
    drRenewalOutcomeAlreadyRecorded:
      'The outcome of this renewal was recorded before, and it is not recorded twice.',
    drRenewalHasNoNewPolicy:
      'No new policy has been issued from the renewal opportunity yet. Issue the policy first, then record that it was renewed.',
    drRenewalHasANewPolicy:
      'A new policy is already issued for this renewal. Record it as renewed.',
    drRenewalNoticeTermsNotReadable:
      'The offered terms cannot be read. Give each limit or sum insured a short name and its amount in figures, and write no long number in a name or a peril.',
    drRenewalLostNeedsAReason: 'Choose why the policy was not renewed.',
    drRenewalLostOtherNeedsANote:
      'Write the reason in at least ten characters when you choose “Another reason”.',
    drRenewalNeedsReasonForNoNewQuotations:
      'The terms got worse or the risk changed, and the request reached {asked} insurers where {min} are asked for. Write why new quotations were not gathered in at least ten characters, or ask for quotations first.',
    drInsurerViolationAlreadyRecordedForPolicy:
      'A violation about this policy’s renewal notice was recorded before. One violation is not recorded twice.',
    drInsurerViolationPolicyNotThisInsurers:
      'The chosen policy is not a policy of this office with this insurer. Choose one of the insurer’s own policies.',
    drInsurerViolationNoticeNotDueYet:
      'The insurer still has time to send its notice: its last day is {min} days before the contract ends, and that day has not passed.',
    drLineNotOnTheRenewal:
      'This opportunity is the renewal of one policy, and the request is on another line. Ask for quotations on the line of the policy being renewed.',
    drA15dGroupMedicalYearsUsedUp:
      'This policy has been renewed under the group medical exemption for as many consecutive years as art. 15/د allows, by this office’s own renewal records. Ask insurers for quotations this year.',
  },
} as const;
